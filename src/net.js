const AVATAR_KEYS = ['astro', 'rabbit', 'otter', 'quokka', 'dolphin'];
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_KEY, ROOM_MAX, ROOM_COUNT } from './config.js';

const LOCAL_KEY = 'p91_progress';
const safeGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } };

// 아주 기본적인 욕설 가리기 (한강 돗자리 방식)
const BAD = ['시발', '씨발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새', '좆', '존나', '미친놈', '미친년', 'fuck', 'shit', 'bitch'];
export function cleanText(t) {
  let s = String(t).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
  const flat = s.replace(/[\s.\-_*]/g, '').toLowerCase();
  for (const w of BAD) if (flat.includes(w)) s = s.split('').map((c, i) => (i % 2 ? '*' : c)).join('');
  return s;
}

export class Net {
  constructor() {
    this.sb = null; this.uid = null; this.online = false; this.authed = false;
    this.channel = null; this.room = 0; this.peers = new Map(); this.handlers = {};
    this.lastSend = 0; this.chatTimes = []; this.recvCount = new Map();
    try { this.sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, storageKey: 'p91_auth' }, realtime: { params: { eventsPerSecond: 10 } } }); } catch (e) { console.warn('[p91] supabase 초기화 실패', e); }
  }
  on(ev, fn) { this.handlers[ev] = fn; }
  emit(ev, ...a) { this.handlers[ev]?.(...a); }

  // 익명 로그인 (꺼져 있으면 이 기기에만 저장)
  async login() {
    if (!this.sb) return false;
    try {
      let { data } = await this.sb.auth.getSession();
      if (!data.session) {
        const r = await this.sb.auth.signInAnonymously();
        if (r.error) throw r.error;
        data = r.data;
      }
      this.uid = data.session?.user?.id || data.user?.id; this.authed = !!this.uid;
    } catch (e) { console.warn('[p91] 익명 로그인 실패 → 이 기기에만 저장', e?.message); this.authed = false; }
    if (!this.uid) { let id = safeGet('p91_guest'); if (!id) { id = 'g-' + Math.random().toString(36).slice(2, 12); safeSet('p91_guest', id); } this.uid = id; }
    return this.authed;
  }

  async loadProgress() {
    const local = safeGet(LOCAL_KEY);
    if (!this.authed) return local;
    try {
      const { data, error } = await this.sb.from('progress').select('*').eq('user_id', this.uid).maybeSingle();
      if (error) throw error;
      return data || local;
    } catch (e) { console.warn('[p91] 진행 불러오기 실패', e?.message); return local; }
  }

  async saveProgress(p) {
    safeSet(LOCAL_KEY, p);
    if (!this.authed) return;
    const row = { user_id: this.uid, nickname: p.nickname, suit_color: p.suit_color, money: p.money | 0, scope_level: p.scope_level | 0 || 1,
      play_seconds: p.play_seconds | 0, active_seconds: p.active_seconds | 0, lie_seconds: p.lie_seconds | 0, jumps: p.jumps | 0, milestones: p.milestones || {}, inventory: p.inventory || {} };
    try { const { error } = await this.sb.from('progress').upsert(row, { onConflict: 'user_id' }); if (error) throw error; }
    catch (e) { console.warn('[p91] 저장 실패 (다음에 다시 시도)', e?.message); }
  }

  // 빈자리가 있는 달 구역(채널)에 들어감
  async join(me) {
    if (!this.sb) return false;
    this.me = me;
    for (let i = 1; i <= ROOM_COUNT; i++) {
      const ok = await this.tryRoom(i, me);
      if (this.netDown) return false;            // 서버에 닿지 않으면 다른 구역도 시도하지 않음
      if (ok) { this.room = i; this.online = true; this.emit('room', i); return true; }
    }
    return false;
  }

  tryRoom(i, me) {
    return new Promise(resolve => {
      const ch = this.sb.channel(`p91-moon-${i}`, { config: { presence: { key: this.uid }, broadcast: { self: false } } });
      let decided = false;
      const timer = setTimeout(() => { if (!decided) { decided = true; this.sb.removeChannel(ch); resolve(false); } }, 8000);
      ch.on('presence', { event: 'sync' }, () => {
        const st = ch.presenceState();
        if (!decided) {
          decided = true; clearTimeout(timer);
          const n = Object.keys(st).length;
          if (n > ROOM_MAX) { this.sb.removeChannel(ch); resolve(false); return; }
          this.channel = ch; resolve(true);
        }
        this.syncPresence(st);
      });
      ch.on('broadcast', { event: 'm' }, ({ payload }) => this.onMove(payload));
      ch.on('broadcast', { event: 's' }, ({ payload }) => this.onSignal(payload));
      ch.on('broadcast', { event: 'c' }, ({ payload }) => this.onChat(payload));
      ch.subscribe(async status => {
        if (status === 'SUBSCRIBED') { this.meInfo = me; await ch.track({ n: me.nickname, c: me.suit_color, a: me.avatar || 'astro', t: Date.now() }); }
        else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') && !decided) { decided = true; clearTimeout(timer); this.sb.removeChannel(ch); this.netDown = true; resolve(false); }
        else if ((status === 'CLOSED' || status === 'CHANNEL_ERROR') && this.channel === ch && decided) { this.online = false; this.emit('status', 'closed'); }
      });
    });
  }

  syncPresence(st) {
    const seen = new Set();
    for (const [id, metas] of Object.entries(st)) {
      if (id === this.uid) continue; seen.add(id);
      const m = metas[0] || {};
      const a = AVATAR_KEYS.includes(m.a) ? m.a : 'astro';
      if (!this.peers.has(id)) { this.peers.set(id, { id, n: String(m.n || '???').slice(0, 12), c: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#f4f4f0', a }); this.emit('join', this.peers.get(id)); }
      else if (this.peers.get(id).a !== a) { this.peers.get(id).a = a; this.emit('avatar', this.peers.get(id)); }   // 모습을 바꿈
    }
    for (const id of [...this.peers.keys()]) if (!seen.has(id)) { const p = this.peers.get(id); this.peers.delete(id); this.emit('leave', p); }
    this.emit('count', this.peers.size + 1);
  }

  // 받은 메시지: 접속자 목록에 있는 사람 것만, 너무 많이 보내면 1분 무시
  accept(id) {
    if (!this.peers.has(id)) return false;
    const now = Date.now(); let r = this.recvCount.get(id);
    if (!r || now - r.t > 1000) r = { t: now, n: 0, mute: r?.mute || 0 };
    r.n++; if (r.n > 15) r.mute = now + 60000;
    this.recvCount.set(id, r);
    return now > r.mute;
  }
  onMove(p) { if (p && this.accept(p.i)) this.emit('move', p); }
  onSignal(p) { if (p && this.accept(p.i) && typeof p.k === 'string') this.emit('signal', p); }
  onChat(p) { if (p && this.accept(p.i)) this.emit('chat', { i: p.i, text: cleanText(p.x) }); }

  async leave() {
    const ch = this.channel; this.channel = null; this.online = false; this.room = 0;
    if (ch) { try { await ch.untrack(); } catch { /* 이미 끊김 */ } try { await this.sb.removeChannel(ch); } catch { /* 무시 */ } }
    for (const p of [...this.peers.values()]) this.emit('leave', p);
    this.peers.clear(); this.netDown = false;
  }

  // 내 모습(우주비행사·동물)을 바꾸면 다시 알림
  async setAvatar(a) { if (this.meInfo) this.meInfo.avatar = a; if (this.channel && this.online) { try { await this.channel.track({ n: this.meInfo.nickname, c: this.meInfo.suit_color, a, t: Date.now() }); } catch { /* 다음 접속 때 반영 */ } } }
  sendMove(p) { if (this.online) this.channel.send({ type: 'broadcast', event: 'm', payload: { i: this.uid, ...p } }); }
  sendSignal(k) { if (this.online) this.channel.send({ type: 'broadcast', event: 's', payload: { i: this.uid, k } }); }
  sendChat(text) {
    const now = Date.now(); this.chatTimes = this.chatTimes.filter(t => now - t < 10000);
    if (this.chatTimes.length >= 5) return false;               // 10초에 5개까지
    this.chatTimes.push(now);
    if (this.online) this.channel.send({ type: 'broadcast', event: 'c', payload: { i: this.uid, x: cleanText(text) } });
    return true;
  }
}
