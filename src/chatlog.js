// 채팅 기록창 · 숨기기(차단) · 모바일 한 줄 알림
// 서버에 저장하지 않습니다. 접속한 뒤에 받은 메시지만 이 기기 화면에 남습니다.
const MAX_LINES = 60;
const BLOCK_KEY = 'p91_blocked';
const FOLD_KEY = 'p91_chat_folded';

function loadBlocked() { try { const o = JSON.parse(localStorage.getItem(BLOCK_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } }
function saveBlocked(b) { try { localStorage.setItem(BLOCK_KEY, JSON.stringify(b)); } catch { /* 저장 불가 */ } }

export class ChatLog {
  constructor({ isTouch, onAskBlock }) {
    this.isTouch = isTouch; this.onAskBlock = onAskBlock;
    this.box = document.getElementById('chatLog'); this.list = document.getElementById('clList');
    this.badge = document.getElementById('chatBadge'); this.ticker = document.getElementById('chatTicker');
    this.unblockBtn = document.getElementById('clUnblock'); this.foldBtn = document.getElementById('clFold');
    this.blocked = loadBlocked(); this.unread = 0; this.tickUntil = 0; this.playing = false; this.chatOpen = false;
    this.folded = isTouch; // 추천안: PC 펼침, 모바일 접힘
    if (!isTouch) { try { const f = localStorage.getItem(FOLD_KEY); if (f !== null) this.folded = f === '1'; } catch { /* 저장 불가 */ } }
    this.foldBtn.onclick = () => this.setFolded(!this.folded);
    this.unblockBtn.onclick = () => this.onAskBlock({ all: true, count: Object.keys(this.blocked).length });
    this.list.addEventListener('click', e => {
      const nm = e.target.closest('.cn'); if (!nm || !nm.dataset.id) return;
      this.onAskBlock({ id: nm.dataset.id, name: nm.dataset.name });
    });
    this.refreshUnblock(); this.layout();
  }

  isBlocked(id) { return !!this.blocked[id]; }
  block(id, name) {
    this.blocked[id] = String(name || '').slice(0, 12); saveBlocked(this.blocked);
    this.list.querySelectorAll(`.ln[data-id="${CSS.escape(id)}"]`).forEach(n => n.remove());
    this.refreshUnblock();
  }
  unblockAll() { this.blocked = {}; saveBlocked(this.blocked); this.refreshUnblock(); }
  refreshUnblock() {
    const n = Object.keys(this.blocked).length;
    this.unblockBtn.textContent = `숨김 ${n}`; this.unblockBtn.classList.toggle('hidden', n === 0);
  }

  // 화면에 보이는지: PC는 펼쳐져 있을 때, 모바일은 채팅창을 열었을 때
  visible() { return this.playing && (this.isTouch ? this.chatOpen : (!this.folded || this.chatOpen)); }
  setPlaying(on) { this.playing = on; if (!on) this.hideTicker(); this.layout(); }
  setChatOpen(on) { this.chatOpen = on; if (on) { this.clearUnread(); this.hideTicker(); } this.layout(); }
  setFolded(f) {
    this.folded = f; if (!f) this.clearUnread();
    if (!this.isTouch) { try { localStorage.setItem(FOLD_KEY, f ? '1' : '0'); } catch { /* 저장 불가 */ } }
    this.layout();
  }
  layout() {
    document.body.classList.toggle('chatOn', this.chatOpen);
    this.box.classList.toggle('hidden', !this.playing || (this.isTouch && !this.chatOpen));
    const showList = this.isTouch ? true : (!this.folded || this.chatOpen);
    this.box.classList.toggle('folded', !showList);
    this.foldBtn.textContent = showList ? '접기 ▼' : '채팅 ▲';
    this.foldBtn.classList.toggle('hidden', this.isTouch || this.chatOpen);
    if (showList) this.list.scrollTop = this.list.scrollHeight;
  }
  clearUnread() { this.unread = 0; this.badge.classList.add('hidden'); }

  add({ id = '', name = '', text, mine = false, sys = false }) {
    if (!text) return; if (id && this.isBlocked(id)) return;
    const ln = document.createElement('div'); ln.className = 'ln' + (sys ? ' sys' : '') + (mine ? ' me' : '');
    if (id) ln.dataset.id = id;
    if (sys) ln.textContent = text;
    else {
      const nm = document.createElement('span'); nm.className = 'cn'; nm.textContent = mine ? '나' : name;
      if (!mine) { nm.dataset.id = id; nm.dataset.name = name; nm.title = '눌러서 이 사람 숨기기'; }
      const tx = document.createElement('span'); tx.textContent = text;
      ln.append(nm, tx);
    }
    const stick = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 30;
    this.list.appendChild(ln);
    while (this.list.children.length > MAX_LINES) this.list.firstChild.remove();
    if (stick || mine) this.list.scrollTop = this.list.scrollHeight;
    if (mine || sys) return;
    if (!this.visible()) {
      this.unread = Math.min(this.unread + 1, 99); this.badge.textContent = this.unread > 9 ? '9+' : String(this.unread); this.badge.classList.remove('hidden');
      if (this.isTouch && this.playing) this.tick(`${name}: ${text}`);
    }
  }
  // 모바일: 채팅창을 닫아 둔 동안 최근 메시지를 위쪽에 잠깐 띄움 (최근 2줄)
  tick(s) {
    const t = this.ticker; const d = document.createElement('div'); d.textContent = s; t.appendChild(d);
    while (t.children.length > 2) t.firstChild.remove();
    t.classList.remove('hidden'); this.tickUntil = performance.now() + 5000;
  }
  hideTicker() { this.tickUntil = 0; this.ticker.classList.add('hidden'); this.ticker.textContent = ''; }
  update() { if (this.tickUntil && performance.now() > this.tickUntil) this.hideTicker(); }   // 화면이 느려도 실제 5초 뒤 사라짐
}
