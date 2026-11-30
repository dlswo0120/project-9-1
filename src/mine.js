import * as THREE from 'three';
import { ITEMS } from './economy.js';
import { VILLAGES } from './config.js';
import { groundY } from './terrain.js';

// 서쪽 마을 우주 광산: 빛나는 결정이 박힌 광맥을 곡괭이로 캠. 캔 광맥은 1분 뒤 다시 자람
const WEST = VILLAGES.find(v => v.key === 'west');
const HITS = 3, REGROW = 60;
const ORES = Object.entries(ITEMS).filter(([, d]) => d.src === 'mine');
const GLOW = { regolith: 0xd8c9a8, ilmenite: 0x9aa8ff, he3: 0x7ff6ff };

export class Mine {
  constructor(scene) {
    this.nodes = []; this.center = { x: WEST.x, z: WEST.z }; this.r = WEST.r;
    const rock = new THREE.MeshStandardMaterial({ color: 0x9a948b, roughness: 0.9, flatShading: true });
    const spots = [];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + 0.3, d = 8 + (i % 3) * 5.5; spots.push([WEST.x + Math.cos(a) * d, WEST.z + Math.sin(a) * d]); }
    for (const [x, z] of spots) {
      const g = new THREE.Group(); g.position.set(x, groundY(x, z), z);
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), rock); body.position.y = 0.55; body.scale.set(1.2, 0.85, 1); body.rotation.y = Math.random() * 6; g.add(body);
      const kind = this.roll();
      const mat = new THREE.MeshStandardMaterial({ color: GLOW[kind], emissive: GLOW[kind], emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.1 });
      const crystals = new THREE.Group();
      for (let k = 0; k < 6; k++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.18 + Math.random() * 0.12, 0), mat); const a = Math.random() * 6.283; c.position.set(Math.cos(a) * 0.75, 0.5 + Math.random() * 0.5, Math.sin(a) * 0.65); c.scale.y = 1.8; c.rotation.set(Math.random(), Math.random(), Math.random()); crystals.add(c); }
      g.add(crystals);
      g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      scene.add(g);
      this.nodes.push({ g, body, crystals, mat, x, z, hp: HITS, kind, regrow: 0, shake: 0 });
    }
  }
  roll() { let r = Math.random() * ORES.reduce((s, [, d]) => s + d.w, 0); for (const [k, d] of ORES) { r -= d.w; if (r <= 0) return k; } return ORES[0][0]; }
  inside(x, z, pad = 0) { return Math.hypot(x - this.center.x, z - this.center.z) < this.r + pad; }
  nearest(p, reach = 2.4) {
    let best = null, bd = reach;
    for (const n of this.nodes) { if (n.hp <= 0) continue; const d = Math.hypot(n.x - p.x, n.z - p.z) - 0.9; if (d < bd) { bd = d; best = n; } }
    return best;
  }
  // 한 번 내려치기. 다 캐면 광물 종류를 돌려줌
  hit(n) {
    n.hp--; n.shake = 0.25;
    if (n.hp > 0) return null;
    const got = n.kind; n.crystals.visible = false; n.body.scale.multiplyScalar(0.7); n.regrow = REGROW;
    return got;
  }
  update(dt) {
    for (const n of this.nodes) {
      if (n.shake > 0) { n.shake -= dt; n.g.position.x = n.x + Math.sin(n.shake * 90) * 0.05; } else n.g.position.x = n.x;
      if (n.regrow > 0) { n.regrow -= dt; if (n.regrow <= 0) { n.hp = HITS; n.kind = this.roll(); n.crystals.visible = true; n.body.scale.set(1.2, 0.85, 1); n.mat.color.setHex(GLOW[n.kind]); n.mat.emissive.setHex(GLOW[n.kind]); } }
    }
  }
}
