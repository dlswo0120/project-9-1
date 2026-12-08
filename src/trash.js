import * as THREE from 'three';
import { ITEMS } from './economy.js';
import { groundY } from './terrain.js';

// 달에 굴러다니는 쓰레기. 사람마다 따로 보입니다(11월 28일 결정) — 서버에 보내지 않음
const AREA = { x: 0, z: 0, r: 75 };        // 동쪽 마을 둘레
// 12월 8일: 더미를 늘리고 빨리 다시 채움. 휴대폰은 화면이 느려지지 않게 2배만
const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const N_PILES = TOUCH ? 60 : 90;            // 늘 이만큼 더미가 있도록 다시 채움 (청소도가 오르면 40%까지 줄어듦)
const RESPAWN = 10;                         // 다 주운 더미는 10초 뒤 다른 곳에 새로 생김
const AVOID = [[-14, -14, 6], [13, -13, 5], [-6, -4, 3.5], [9, -5, 2.5], [0, 4, 3], [-33.4, 4, 18], [-49.6, 4, 10.8], [-19, -20.5, 10], [13, -15, 6]];   // + 스핑크스 토끼   // 방앗간·상점·착륙선·표지판·처음 서는 자리

function geoFor(k) {
  switch (k) {
    case 'paint': return new THREE.BoxGeometry(0.2, 0.02, 0.13);
    case 'bolt': return new THREE.CylinderGeometry(0.035, 0.035, 0.16, 6).rotateZ(Math.PI / 2);
    case 'ice': return new THREE.IcosahedronGeometry(0.08, 0);
    case 'sand': return new THREE.SphereGeometry(0.1, 8, 5).scale(1, 0.45, 1);
    case 'panel': return new THREE.BoxGeometry(0.7, 0.03, 0.45);
    default: { const g = new THREE.CylinderGeometry(0.015, 0.015, 0.9, 5).rotateZ(Math.PI / 2 - 0.25); return g; }
  }
}
function matFor(k) {
  const d = ITEMS[k];
  if (k === 'ice') return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.8, emissive: 0x335577, emissiveIntensity: 0.4 });
  if (k === 'panel') return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.25, metalness: 0.6, emissive: 0x0a1a44, emissiveIntensity: 0.6 });
  if (k === 'paint') return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.7, emissive: 0x332a10, emissiveIntensity: 0.25 });
  return new THREE.MeshStandardMaterial({ color: d.color, roughness: 0.4, metalness: k === 'sand' ? 0 : 0.8 });
}

function pickType(r, smallOnly) {
  const pool = Object.entries(ITEMS).filter(([, d]) => d.src === 'ground' && (d.small || !smallOnly));
  let x = r() * pool.reduce((s, [, d]) => s + d.w, 0);
  for (const [k, d] of pool) { x -= d.w; if (x <= 0) return k; }
  return pool[pool.length - 1][0];
}

export class TrashField {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.geo = {}; this.mat = {}; for (const k of Object.keys(ITEMS)) if (ITEMS[k].src === 'ground') { this.geo[k] = geoFor(k); this.mat[k] = matFor(k); }
    this.items = []; this.flying = []; this.due = []; this.nextId = 1; this.piles = new Map();
    this.r = Math.random;
    // 반짝이: 더미마다 하나, 멀리서도 보이게
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,250,220,1)'); grd.addColorStop(0.2, 'rgba(255,230,160,.8)'); grd.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64); this.glint = new THREE.CanvasTexture(cv);
    // 가장 가까운 쓰레기 표시 고리
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.visible = false; scene.add(this.ring);
    this.target = N_PILES;
    for (let i = 0; i < N_PILES; i++) this.spawnPile(null);
  }
  // 청소도(0~1): 많이 팔수록 내 화면의 달에 더미가 줄어듦
  setClean(c) { this.target = Math.round(N_PILES * (1 - 0.4 * Math.min(1, Math.max(0, c)))); }

  spawnPile(avoid) {
    const r = this.r; let x = 0, z = 0;
    for (let tries = 0; tries < 40; tries++) {
      const a = r() * Math.PI * 2, d = 6 + (AREA.r - 6) * Math.sqrt(r());
      x = AREA.x + Math.cos(a) * d; z = AREA.z + Math.sin(a) * d;
      if (avoid && Math.hypot(x - avoid.x, z - avoid.z) < 20) continue;
      if (AVOID.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
      break;
    }
    const pid = this.nextId++, list = [];
    if (r() < 0.18) list.push([x, z, pickType(r, false)]);                 // 큰 것 하나(가끔 작은 것)
    else { const n = 3 + Math.floor(r() * 4); for (let i = 0; i < n; i++) list.push([x + (r() - 0.5) * 3.2, z + (r() - 0.5) * 3.2, pickType(r, true)]); }
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glint, transparent: true, depthWrite: false, color: 0xfff0c8 }));
    sp.scale.setScalar(0.9); sp.position.set(x, groundY(x, z) + 0.35, z); sp.userData.ph = r() * 6.28; this.group.add(sp);
    this.piles.set(pid, { left: list.length, glint: sp });
    for (const [ix, iz, k] of list) {
      const m = new THREE.Mesh(this.geo[k], this.mat[k]); const y = groundY(ix, iz);
      m.position.set(ix, y + (k === 'ice' ? 0.05 : k === 'sand' ? 0.02 : 0.025), iz); m.rotation.y = r() * 6.28;
      if (k === 'antenna') m.position.y += 0.05;
      m.castShadow = true; this.group.add(m);
      this.items.push({ id: this.nextId++, k, x: ix, z: iz, mesh: m, pile: pid });
    }
  }

  nearest(p, maxD, smallOnly = false) {
    let best = null, bd = maxD;
    for (const it of this.items) { if (smallOnly && !ITEMS[it.k].small) continue; const d = Math.hypot(it.x - p.x, it.z - p.z); if (d < bd) { bd = d; best = it; } }
    return best;
  }
  within(p, r, smallOnly = false) { return this.items.filter(it => (!smallOnly || ITEMS[it.k].small) && Math.hypot(it.x - p.x, it.z - p.z) <= r); }

  // 가져가기: 목록에서 빼고 내 쪽으로 날아오게
  take(it, speed = 1) {
    const i = this.items.indexOf(it); if (i < 0) return; this.items.splice(i, 1);
    this.flying.push({ m: it.mesh, t: 0, dur: 0.45 / speed, from: it.mesh.position.clone() });
    const pile = this.piles.get(it.pile);
    if (pile && --pile.left <= 0) { this.group.remove(pile.glint); pile.glint.material.dispose(); this.piles.delete(it.pile); if (this.piles.size + this.due.length < this.target) this.due.push(RESPAWN); }
  }

  update(dt, me, t) {
    for (let i = this.due.length - 1; i >= 0; i--) { this.due[i] -= dt; if (this.due[i] <= 0) { this.due.splice(i, 1); this.spawnPile(me); } }
    for (const p of this.piles.values()) { const s = p.glint; s.material.opacity = 0.35 + 0.65 * Math.max(0, Math.sin(t * 2.2 + s.userData.ph)) ** 3; }
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i]; f.t += dt; const k = Math.min(1, f.t / f.dur);
      const to = new THREE.Vector3(me.x, me.y + 1.0, me.z);
      f.m.position.lerpVectors(f.from, to, k * k); f.m.position.y += Math.sin(k * Math.PI) * 0.6; f.m.scale.setScalar(1 - k * 0.7);
      if (k >= 1) { this.group.remove(f.m); this.flying.splice(i, 1); }
    }
  }
  showRing(it) {
    this.ring.visible = !!it;
    if (it) { this.ring.position.set(it.x, groundY(it.x, it.z) + 0.03, it.z); }
  }
  // 지도에 그릴 더미 위치
  pileSpots() { const out = []; for (const p of this.piles.values()) out.push({ x: p.glint.position.x, z: p.glint.position.z }); return out; }
}
