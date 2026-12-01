import { VILLAGES, PLAY_CENTER, PLAY_RADIUS } from './config.js';
import { CRATERS } from './terrain.js';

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
  // 마을
  for (const v of VILLAGES) {
    const [sx, sy] = P(v.x, v.z), rr = v.r * scale;
    g.beginPath(); g.arc(sx, sy, rr, 0, Math.PI * 2);
    g.fillStyle = v.open ? 'rgba(255,210,122,.16)' : 'rgba(255,255,255,.06)'; g.fill();
    g.lineWidth = 2; g.setLineDash(v.open ? [] : [5, 4]); g.strokeStyle = v.color; g.stroke(); g.setLineDash([]);
    if (opts.labels) {
      g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `bold ${opts.font}px system-ui, sans-serif`;
      g.fillText(v.name, sx, sy - 2);
      g.font = `${opts.font * 0.78}px system-ui, sans-serif`; g.fillStyle = v.open ? '#ffe3a6' : '#c8cbd6';
      g.fillText(v.open ? v.sub : v.key === 'west' ? (st.westOpen ? '⛏️ 광산 열림' : '🔒 청소기+곡괭이') : v.key === 'south' ? (st.southOpen ? '🐮 농장 열림' : '🔒 화성 관측') : v.key === 'north' ? (st.northOpen ? '🔭 천문대 열림' : '🔒 목성 관측 + 동물 모습') : '🔒 준비 중', sx, sy + opts.font);
    }
  }
  // 착륙선
  { const [sx, sy] = P(LANDER.x, LANDER.z); g.fillStyle = '#d9b45a'; g.beginPath(); g.moveTo(sx, sy - 5); g.lineTo(sx + 4, sy + 4); g.lineTo(sx - 4, sy + 4); g.closePath(); g.fill();
    if (opts.labels) { g.font = `${opts.font * 0.72}px system-ui, sans-serif`; g.fillStyle = '#e8dcc0'; g.textAlign = 'left'; g.fillText('착륙선', sx + 6, sy + 3); } }
  // 쓰레기 더미 (노란 점)
  for (const d of st.piles || []) { const [sx, sy] = P(d.x, d.z); if (sx < 0 || sy < 0 || sx > w || sy > h) continue; g.beginPath(); g.arc(sx, sy, opts.labels ? 2.2 : 1.8, 0, Math.PI * 2); g.fillStyle = 'rgba(255,226,140,.85)'; g.fill(); }
  // 하늘 쓰레기 (하늘색 점)
  for (const d of st.sky || []) { const [sx, sy] = P(d.x, d.z); if (sx < 0 || sy < 0 || sx > w || sy > h) continue; g.beginPath(); g.arc(sx, sy, opts.labels ? 3 : 2.4, 0, Math.PI * 2); g.fillStyle = 'rgba(150,215,255,.95)'; g.fill(); }
  // 방앗간·상점
  for (const p of st.places || []) {
    const [sx, sy] = P(p.x, p.z); g.beginPath(); g.arc(sx, sy, opts.labels ? 9 : 7, 0, Math.PI * 2); g.fillStyle = 'rgba(20,24,36,.85)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#ffd27a'; g.stroke();
    g.font = `${opts.labels ? 11 : 9}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.icon, sx, sy + 0.5); g.textBaseline = 'alphabetic';
    if (opts.labels) { g.font = `${opts.font * 0.78}px system-ui, sans-serif`; g.fillStyle = '#ffe3a6'; g.fillText(p.name, sx, sy + 20); }
  }
  // 다른 사람
  for (const o of st.others) {
    const [sx, sy] = P(o.x, o.z); g.beginPath(); g.arc(sx, sy, opts.dot, 0, Math.PI * 2); g.fillStyle = '#7fd4ff'; g.fill();
    if (opts.labels) { g.font = `${opts.font * 0.72}px system-ui, sans-serif`; g.fillStyle = '#bfe8ff'; g.textAlign = 'center'; g.fillText(o.n, sx, sy - opts.dot - 3); }
  }
  // 나
  const [mx, my] = P(st.me.x, st.me.z);
  arrow(g, mx, my, Math.PI - st.me.yaw, opts.me, '#ffd27a');   // 바라보는 방향
  return P;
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
  constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.dpr = Math.min(devicePixelRatio || 1, 2); }
  draw(st) {
    const w = this.c.clientWidth, h = this.c.clientHeight; if (!w) return;
    if (this.c.width !== w * this.dpr || this.c.height !== h * this.dpr) { this.c.width = w * this.dpr; this.c.height = h * this.dpr; }
    const g = this.g; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const scale = Math.min(w, h) / (PLAY_RADIUS * 2 + 30);
    drawWorld(g, { cx: PLAY_CENTER.x, cz: PLAY_CENTER.z, scale, w, h }, st, { labels: true, font: Math.max(11, Math.min(15, w / 40)), dot: 4, me: 10 });
    edgeMarks(g, w, h, st, false);
    // 축척
    const m = 50 * scale; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(14, h - 16); g.lineTo(14 + m, h - 16); g.stroke();
    g.fillStyle = '#fff'; g.font = '11px system-ui, sans-serif'; g.textAlign = 'left'; g.fillText('50m', 14, h - 22);
  }
}
