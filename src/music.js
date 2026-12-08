// 배경음악: 음원 파일 없이 브라우저가 실시간으로 연주하는 잔잔한 우주 앰비언트
// 패드 화음(8초마다 바뀜) + 낮은 베이스 + 가끔 반짝이는 높은 음 + 긴 잔향
const KEY = 'p91_music';
const midi = n => 440 * Math.pow(2, (n - 69) / 12);
// 꿈결 같은 진행: Dmaj9 → Bm9 → Gmaj7(#11) → A6/9
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 61], [45, 52, 57, 59, 64]];
const SPARK = [74, 76, 78, 81, 83, 86, 88, 90];   // D 펜타토닉 계열 높은 음

export class Music {
  constructor() {
    this.ctx = null; this.on = true; this.vol = 0.5; this.sfxOn = true; this.mood = 'ground'; this.ci = 0; this.nextChord = 0; this.nextSpark = 0;
    try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); if (typeof s.on === 'boolean') this.on = s.on; if (typeof s.vol === 'number') this.vol = s.vol; if (typeof s.sfx === 'boolean') this.sfxOn = s.sfx; } catch { /* 저장 불가 */ }
    document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) this.ctx.suspend(); else if (this.on || this.sfxOn) this.ctx.resume(); });
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ on: this.on, vol: this.vol, sfx: this.sfxOn })); } catch { /* 저장 불가 */ } }
  // 사용자가 화면을 누른 순간에 불러야 함 (휴대폰 브라우저 정책)
  start() {
    if (this.ctx) { if (this.on || this.sfxOn) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = 0;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
    this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 0.9 : 0; this.sfx.connect(comp);   // 효과음은 배경음악과 따로 켜고 끔
    this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate); { const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    // 긴 잔향 (만든 소리 꼬리)
    const len = c.sampleRate * 5, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.9; this.verb.connect(vg).connect(this.master);
    this.dry = c.createGain(); this.dry.gain.value = 0.55; this.dry.connect(this.master);
    // 반짝이 음 전용 메아리
    this.echo = c.createDelay(2); this.echo.delayTime.value = 0.42; const fb = c.createGain(); fb.gain.value = 0.38; this.echo.connect(fb).connect(this.echo); this.echo.connect(this.verb);
    // 패드 필터 (천천히 열렸다 닫힘)
    this.padF = c.createBiquadFilter(); this.padF.type = 'lowpass'; this.padF.frequency.value = 900; this.padF.Q.value = 0.6;
    this.padF.connect(this.dry); this.padF.connect(this.verb);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.05; lg.gain.value = 350; lfo.connect(lg).connect(this.padF.frequency); lfo.start();
    this.nextChord = c.currentTime + 0.1; this.nextSpark = c.currentTime + 2;
    this.timer = setInterval(() => this.tick(), 200);
    this.apply(4);
  }
  apply(fade = 1.5) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, g = this.on ? this.vol * 2.4 : 0;
    this.master.gain.cancelScheduledValues(t); this.master.gain.setValueAtTime(this.master.gain.value, t); this.master.gain.linearRampToValueAtTime(g, t + fade);
    if (this.on || this.sfxOn) this.ctx.resume(); else setTimeout(() => { if (!this.on && !this.sfxOn && this.ctx) this.ctx.suspend(); }, fade * 1000 + 100);
  }
  setOn(on) { this.on = on; this.save(); if (on) this.start(); this.apply(); }
  setSfx(on) { this.sfxOn = on; this.save(); if (on) this.start(); if (this.sfx) this.sfx.gain.value = on ? 0.9 : 0; this.apply(0.3); }
  // 달에는 공기가 없어 소리가 퍼지지 않음 → 우주복을 타고 전해지는 낮고 먹먹한 진동 소리로
  thud(power, pitch) {
    const c = this.ctx; if (!c || !this.sfxOn || c.state !== 'running') return;
    const t = c.currentTime, o = c.createOscillator(), og = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(pitch * (0.9 + Math.random() * 0.2), t); o.frequency.exponentialRampToValueAtTime(pitch * 0.45, t + 0.18 + power * 0.2);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.12 + power * 0.3, t + 0.008); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.2 + power * 0.35);
    o.connect(og).connect(this.sfx); o.start(t); o.stop(t + 0.7);
    const n = c.createBufferSource(), f = c.createBiquadFilter(), ng = c.createGain(); n.buffer = this.noise; n.playbackRate.value = 0.6 + Math.random() * 0.3;
    f.type = 'lowpass'; f.frequency.value = 260 + power * 300; ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.08 + power * 0.22, t + 0.01); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.12 + power * 0.25);
    n.connect(f).connect(ng).connect(this.sfx); n.start(t, Math.random() * 0.5, 0.6);
  }
  step(run) { this.thud(run ? 0.25 : 0.08, run ? 95 : 110); }      // 걸음: 작은 툭
  land(power) { this.thud(0.35 + power * 0.65, 70); }              // 착지: 쿵 (세게 떨어질수록 크게)
  setVolume(v) { this.vol = Math.max(0, Math.min(1, v)); this.save(); this.apply(0.3); }
  // 'ground' 걷는 중 / 'sky' 누워서 하늘·망원경: 더 밝고 반짝임이 잦아짐
  setMood(m) { if (m === this.mood || !this.ctx) { this.mood = m; return; } this.mood = m; const t = this.ctx.currentTime; this.padF.frequency.cancelScheduledValues(t); this.padF.frequency.linearRampToValueAtTime(m === 'sky' ? 1500 : 900, t + 3); }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const ahead = c.currentTime + 0.6;
    while (this.nextChord < ahead) { this.chord(CHORDS[this.ci++ % CHORDS.length], this.nextChord); this.nextChord += 8; }
    while (this.nextSpark < ahead) { this.spark(this.nextSpark); this.nextSpark += (this.mood === 'sky' ? 0.9 : 1.8) + Math.random() * 2.2; }
  }
  chord(notes, t) {
    const c = this.ctx, dur = 10.5;   // 8초마다 바뀌고 2.5초 겹쳐 이어짐
    notes.forEach((n, i) => {
      for (const det of [-6, 5]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = i === 0 ? 'triangle' : 'sawtooth'; o.frequency.value = midi(n); o.detune.value = det + (Math.random() - 0.5) * 4;
        const peak = (i === 0 ? 0.05 : 0.022);
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 3); g.gain.setValueAtTime(peak, t + dur - 4); g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(this.padF); o.start(t); o.stop(t + dur + 0.1);
      }
    });
    const b = c.createOscillator(), bg = c.createGain(); b.type = 'sine'; b.frequency.value = midi(notes[0] - 12);   // 낮은 베이스
    bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.09, t + 2.5); bg.gain.setValueAtTime(0.09, t + dur - 4); bg.gain.linearRampToValueAtTime(0.0001, t + dur);
    b.connect(bg).connect(this.dry); b.start(t); b.stop(t + dur + 0.1);
  }
  spark(t) {
    const c = this.ctx, n = SPARK[Math.floor(Math.random() * SPARK.length)];
    const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : null;
    o.type = Math.random() < 0.5 ? 'sine' : 'triangle'; o.frequency.value = midi(n);
    const v = 0.035 + Math.random() * 0.03; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
    let out = o.connect(g); if (p) { p.pan.value = Math.random() * 1.6 - 0.8; out = out.connect(p); }
    out.connect(this.echo); out.connect(this.dry); o.start(t); o.stop(t + 2.3);
  }
}
