import { VILLAGES, PLAY_CENTER, PLAY_RADIUS } from './config.js';
import { CRATERS } from './terrain.js';

const FF = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif";
const LANDER = { x: -6, z: -4 };
// 화면: 위 = 북쪽(-z, 지구 쪽), 오른쪽 = 동쪽(+x)

function arrow(g, x, y, ang, size, fill) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, -size); g.lineTo(size * 0.62, size * 0.75); g.lineTo(0, size * 0.35); g.lineTo(-size * 0.62, size * 0.75); g.closePath();
  g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.6)'; g.stroke(); g.restore();
}

// world(x,z) -> 캔버스. view = { cx, cz, scale, w, h }
function drawWorld(g, view, st, opts) {
  const { cx, cz, scale, w, h } = view;
  const P = (x, z) => [w / 2 + (x - cx) * scale, h / 2 + (z - cz) * scale];
  // 바탕 (달 표면)
  g.fillStyle = '#4a4a4e'; g.fillRect(0, 0, w, h);
  // 돌아다닐 수 있는 범위 밖은 어둡게
  const [pcx, pcy] = P(PLAY_CENTER.x, PLAY_CENTER.z);
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.arc(pcx, pcy, PLAY_RADIUS * scale, 0, Math.PI * 2, true); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill('evenodd'); g.restore();
  g.setLineDash([4, 4]); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(pcx, pcy, PLAY_RADIUS * scale, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  // 크레이터
  for (const [x, z, r] of CRATERS) {
    const [sx, sy] = P(x, z), rr = r * scale; if (sx < -rr || sy < -rr || sx > w + rr || sy > h + rr) continue;
    g.beginPath(); g.arc(sx, sy, rr, 0, Math.PI * 2); g.fillStyle = 'rgba(30,30,34,.45)'; g.fill();
    g.lineWidth = Math.max(1, rr * 0.12); g.strokeStyle = 'rgba(160,160,165,.35)'; g.stroke();
  }
  const labels = [];   // 겹치지 않게 마지막에 한꺼번에 배치
  // 마을
  for (const v of VILLAGES) {
    const [sx, sy] = P(v.x, v.z), rr = v.r * scale;
    g.beginPath(); g.arc(sx, sy, rr, 0, Math.PI * 2);
    g.fillStyle = v.open ? 'rgba(255,210,122,.16)' : 'rgba(255,255,255,.06)'; g.fill();
    g.lineWidth = 2; g.setLineDash(v.open ? [] : [5, 4]); g.strokeStyle = v.color; g.stroke(); g.setLineDash([]);
    if (opts.labels) {
      const lock = v.open ? v.sub : v.key === 'west' ? (st.westOpen ? '⛏️ 광산 열림' : '🔒 청소기 + 곡괭이') : v.key === 'south' ? (st.southOpen ? '🐮 농장 열림' : '🔒 화성 관측') : v.key === 'north' ? (st.northOpen ? '🔭 천문대 열림' : '🔒 목성 관측 + 동물 모습') : '🔒 준비 중';
      labels.push({ x: sx, y: sy - rr, lines: [v.name, lock], color: v.color, pri: 3, big: true, pos: ['above', 'below'], gap: 6, r: 0 });
    }
  }
  // 착륙선
  { const [sx, sy] = P(LANDER.x, LANDER.z); g.fillStyle = '#d9b45a'; g.beginPath(); g.moveTo(sx, sy - 5); g.lineTo(sx + 4, sy + 4); g.lineTo(sx - 4, sy + 4); g.closePath(); g.fill();
    if (opts.labels) labels.push({ x: sx, y: sy, lines: ['착륙선'], color: '#d9b45a', pri: 1, pos: ['right', 'left', 'below'], gap: 8, r: 5 }); }
  // 쓰레기 더미 (노란 점)
  for (const d of st.piles || []) { const [sx, sy] = P(d.x, d.z); if (sx < 0 || sy < 0 || sx > w || sy > h) continue; g.beginPath(); g.arc(sx, sy, opts.labels ? 2.2 : 1.8, 0, Math.PI * 2); g.fillStyle = 'rgba(255,226,140,.85)'; g.fill(); }
  // 하늘 쓰레기 (하늘색 점)
  for (const d of st.sky || []) { const [sx, sy] = P(d.x, d.z); if (sx < 0 || sy < 0 || sx > w || sy > h) continue; g.beginPath(); g.arc(sx, sy, opts.labels ? 3 : 2.4, 0, Math.PI * 2); g.fillStyle = 'rgba(150,215,255,.95)'; g.fill(); }
  // 방앗간·상점
  for (const p of st.places || []) {
    const [sx, sy] = P(p.x, p.z); g.beginPath(); g.arc(sx, sy, opts.labels ? 9 : 7, 0, Math.PI * 2); g.fillStyle = 'rgba(20,24,36,.85)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#ffd27a'; g.stroke();
    g.font = `${opts.labels ? 11 : 9}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.icon, sx, sy + 0.5); g.textBaseline = 'alphabetic';
    if (opts.labels) labels.push({ x: sx, y: sy, lines: [p.name], color: '#ffd27a', pri: 2, pos: ['below', 'right', 'left', 'above'], gap: 4, r: opts.labels ? 9 : 7 });
  }
  // 다른 사람
  for (const o of st.others) {
    const [sx, sy] = P(o.x, o.z); g.beginPath(); g.arc(sx, sy, opts.dot, 0, Math.PI * 2); g.fillStyle = '#7fd4ff'; g.fill();
    if (opts.labels) labels.push({ x: sx, y: sy, lines: [o.n], color: '#7fd4ff', pri: 0, pos: ['above', 'below'], gap: 3, r: opts.dot, plain: true });
  }
  if (opts.labels) layoutLabels(g, labels, opts.font, w, h);
  // 나
  const [mx, my] = P(st.me.x, st.me.z);
  arrow(g, mx, my, Math.PI - st.me.yaw, opts.me, '#ffd27a');   // 바라보는 방향
  return P;
}


// 라벨 배치: 중요한 것부터, 이미 놓인 라벨·화면 밖과 겹치지 않는 자리를 찾아 그림 (자리가 없으면 덜 중요한 것은 생략)
function layoutLabels(g, labels, fs, w, h) {
  const placed = [], hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  labels.sort((a, b) => b.pri - a.pri);
  for (const L of labels) {
    const f1 = `${L.big ? 700 : 600} ${L.big ? fs : fs * 0.82}px ${FF}`, f2 = `500 ${fs * 0.74}px ${FF}`;
    g.font = f1; let bw = g.measureText(L.lines[0]).width; if (L.lines[1]) { g.font = f2; bw = Math.max(bw, g.measureText(L.lines[1]).width); }
    const padX = L.plain ? 3 : 7, padY = L.plain ? 1 : 4, lh1 = (L.big ? fs : fs * 0.82) * 1.25, lh2 = fs * 0.74 * 1.3;
    const bwp = bw + padX * 2, bhp = lh1 + (L.lines[1] ? lh2 : 0) + padY * 2;
    let box = null;
    for (const pos of L.pos) {
      const d = L.r + L.gap, c = { w: bwp, h: bhp };
      if (pos === 'above') { c.x = L.x - bwp / 2; c.y = L.y - d - bhp; } else if (pos === 'below') { c.x = L.x - bwp / 2; c.y = L.y + d; }
      else if (pos === 'right') { c.x = L.x + d; c.y = L.y - bhp / 2; } else { c.x = L.x - d - bwp; c.y = L.y - bhp / 2; }
      if (c.x < 2 || c.y < 2 || c.x + c.w > w - 2 || c.y + c.h > h - 2) continue;
      if (!placed.some(p => hit(p, c))) { box = c; break; }
    }
    if (!box) { if (L.pri < 3) continue; box = { x: L.x - bwp / 2, y: L.y - L.r - L.gap - bhp, w: bwp, h: bhp }; }   // 마을 이름은 항상 보이게
    placed.push(box);
    if (!L.plain) { g.beginPath(); g.roundRect ? g.roundRect(box.x, box.y, box.w, box.h, 7) : g.rect(box.x, box.y, box.w, box.h); g.fillStyle = 'rgba(10,13,26,.82)'; g.fill(); g.lineWidth = 1; g.strokeStyle = L.color; g.globalAlpha = 0.7; g.stroke(); g.globalAlpha = 1; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = f1; g.fillStyle = L.plain ? '#bfe8ff' : '#fff'; g.fillText(L.lines[0], box.x + box.w / 2, box.y + padY + lh1 / 2);
    if (L.lines[1]) { g.font = f2; g.fillStyle = L.color === '#ffd27a' ? '#ffe3a6' : '#c8d0e4'; g.fillText(L.lines[1], box.x + box.w / 2, box.y + padY + lh1 + lh2 / 2); }
    g.textBaseline = 'alphabetic';
  }
}

function edgeMarks(g, w, h, st, round) {
  // 북쪽 표시와 지구 방향
  g.textAlign = 'center'; g.font = 'bold 12px system-ui, sans-serif';
  g.fillStyle = '#fff'; g.fillText('N', w / 2, 13);
  const e = st.earth, l = Math.hypot(e.x, e.z) || 1, ex = e.x / l, ez = e.z / l;
  const R = (round ? Math.min(w, h) / 2 : Math.min(w, h) / 2) - 14;
  const x = w / 2 + ex * R, y = h / 2 + ez * R;
  g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fillStyle = '#3d7fd9'; g.fill(); g.strokeStyle = '#bfe0ff'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#bfe0ff'; g.font = '10px system-ui, sans-serif'; g.fillText('지구', x, y + 18);
}

export class MiniMap {
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.dpr = Math.min(devicePixelRatio || 1, 2); this.size = 0; }
  draw(st) {
    const css = this.c.clientWidth; if (!css) return;
    if (css !== this.size) { this.size = css; this.c.width = this.c.height = css * this.dpr; }
    const g = this.g, w = css, h = css; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2); g.clip();
    drawWorld(g, { cx: st.me.x, cz: st.me.z, scale: w / 130, w, h }, st, { labels: false, font: 10, dot: 3, me: 7 });
    edgeMarks(g, w, h, st, true);
    g.restore();
    g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke();
  }
}

export class FullMap {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.zoom = 1; this.cx = PLAY_CENTER.x; this.cz = PLAY_CENTER.z; this.st = null;
    const c = canvas, pts = new Map(); let pinch = 0;
    c.addEventListener('wheel', e => { e.preventDefault(); const r = c.getBoundingClientRect(); this.zoomAt(e.deltaY < 0 ? 1.25 : 0.8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
    c.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { this.pan(e.clientX - p[0], e.clientY - p[1]); }
      else if (pts.size === 2) {
        const [a, b] = [...pts.values()], d0 = Math.hypot(a[0] - b[0], a[1] - b[1]);
        pts.set(e.pointerId, [e.clientX, e.clientY]); const [a2, b2] = [...pts.values()], d1 = Math.hypot(a2[0] - b2[0], a2[1] - b2[1]);
        const r = c.getBoundingClientRect(); if (d0 > 0) this.zoomAt(d1 / d0, (a2[0] + b2[0]) / 2 - r.left, (a2[1] + b2[1]) / 2 - r.top); pinch = 1; return;
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
    });
    const up = e => { pts.delete(e.pointerId); if (!pts.size) pinch = 0; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    c.style.touchAction = 'none';
  }
  base() { const w = this.c.clientWidth, h = this.c.clientHeight; return Math.min(w, h) / (PLAY_RADIUS * 2 + 30); }
  clamp() { const lim = PLAY_RADIUS * (1 - 1 / this.zoom) + 10; const dx = this.cx - PLAY_CENTER.x, dz = this.cz - PLAY_CENTER.z, d = Math.hypot(dx, dz); if (d > lim) { this.cx = PLAY_CENTER.x + dx / d * lim; this.cz = PLAY_CENTER.z + dz / d * lim; } if (this.zoom <= 1) { this.cx = PLAY_CENTER.x; this.cz = PLAY_CENTER.z; } }
  zoomAt(f, px, py) {
    const w = this.c.clientWidth, h = this.c.clientHeight, s0 = this.base() * this.zoom;
    const wx = this.cx + (px - w / 2) / s0, wz = this.cz + (py - h / 2) / s0;   // 손가락·마우스 아래 지점은 그대로
    this.zoom = Math.max(1, Math.min(5, this.zoom * f)); const s1 = this.base() * this.zoom;
    this.cx = wx - (px - w / 2) / s1; this.cz = wz - (py - h / 2) / s1; this.clamp(); this.redraw();
  }
  pan(dx, dy) { const s = this.base() * this.zoom; this.cx -= dx / s; this.cz -= dy / s; this.clamp(); this.redraw(); }
  zoomBy(f) { this.zoomAt(f, this.c.clientWidth / 2, this.c.clientHeight / 2); }
  centerOn(x, z) { this.cx = x; this.cz = z; if (this.zoom < 2.2) this.zoom = 2.2; this.clamp(); this.redraw(); }
  reset() { this.zoom = 1; this.cx = PLAY_CENTER.x; this.cz = PLAY_CENTER.z; this.redraw(); }
  redraw() { if (this.st) this.draw(this.st); }
  draw(st) {
    this.st = st;
    const w = this.c.clientWidth, h = this.c.clientHeight; if (!w) return;
    if (this.c.width !== w * this.dpr || this.c.height !== h * this.dpr) { this.c.width = w * this.dpr; this.c.height = h * this.dpr; }
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const scale = this.base() * this.zoom;
    drawWorld(g, { cx: this.cx, cz: this.cz, scale, w, h }, st, { labels: true, font: Math.max(12, Math.min(15, w / 46)) * (1 + (this.zoom - 1) * 0.08), dot: 4, me: 10 });
    edgeMarks(g, w, h, st, false);
    // 축척: 확대에 맞춰 50m·20m·10m
    const unit = this.zoom >= 3 ? 10 : this.zoom >= 1.6 ? 20 : 50, m = unit * scale;
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, h - 16); g.lineTo(14 + m, h - 16); g.stroke();
    g.fillStyle = '#fff'; g.font = `600 11px ${FF}`; g.textAlign = 'left'; g.fillText(`${unit}m`, 14, h - 22);
  }
}
