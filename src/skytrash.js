import * as THREE from 'three';
import { ITEMS } from './economy.js';
import { groundY } from './terrain.js';

// 하늘에 떠다니는 위성 쓰레기 (낚싯대로 낚음). 사람마다 따로 보임
const N = 6, AREA_R = 60, RESPAWN = 20, REACH = 9;
const SKY = Object.entries(ITEMS).filter(([, d]) => d.src === 'sky');

function model() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), new THREE.MeshStandardMaterial({ color: 0xc9a86a, metalness: 0.8, roughness: 0.35, emissive: 0x2a1c08, emissiveIntensity: 0.5 }));
  g.add(body);
  const wingMat = new THREE.MeshStandardMaterial({ color: 0x2b4fa8, metalness: 0.5, roughness: 0.3, emissive: 0x0a1a44, emissiveIntensity: 0.8, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.35), wingMat); w.position.x = s * 0.7; w.rotation.x = 0.4; g.add(w); }
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4), new THREE.MeshStandardMaterial({ color: 0xdddddd })); ant.position.y = 0.45; g.add(ant);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export class SkyTrash {
  constructor(scene, glintTex) {
    this.scene = scene; this.list = []; this.due = []; this.glint = glintTex;
    this.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 }));
    this.line.visible = false; scene.add(this.line);
    for (let i = 0; i < N; i++) this.spawn(null);
  }
  spawn(avoid) {
    let x = 0, z = 0;
    for (let t = 0; t < 30; t++) {
      const a = Math.random() * 6.283, d = 8 + (AREA_R - 8) * Math.sqrt(Math.random());
      x = Math.cos(a) * d; z = Math.sin(a) * d;
      if (!avoid || Math.hypot(x - avoid.x, z - avoid.z) > 20) break;
    }
    const g = model(); const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glint, color: 0xbfe6ff, transparent: true, depthWrite: false }));
    sp.scale.setScalar(1.6); g.add(sp); this.scene.add(g);
    const d = { g, cx: x, cz: z, h: 6 + Math.random() * 4, a: Math.random() * 6.283, r: 2 + Math.random() * 3, w: (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.06), spin: (Math.random() - 0.5) * 0.6, state: 'free', t: 0 };
    this.place(d, 0); this.list.push(d);
  }
  place(d, time) {
    const x = d.cx + Math.cos(d.a) * d.r, z = d.cz + Math.sin(d.a) * d.r;
    d.g.position.set(x, groundY(x, z) + d.h + Math.sin(time * 0.7 + d.a) * 0.4, z);
  }
  nearest(p, reach = REACH) {
    let best = null, bd = reach;
    for (const d of this.list) { if (d.state !== 'free') continue; const k = Math.hypot(d.g.position.x - p.x, d.g.position.z - p.z); if (k < bd) { bd = k; best = d; } }
    return best;
  }
  pickItem() { let x = Math.random() * SKY.reduce((s, [, v]) => s + v.w, 0); for (const [k, v] of SKY) { x -= v.w; if (x <= 0) return k; } return SKY[0][0]; }
  hook(d) { d.state = 'hooked'; this.line.visible = true; }
  release(d, caught) { d.state = caught ? 'pull' : 'flee'; d.t = 0; this.line.visible = false; }
  update(dt, time, hand) {
    for (let i = this.due.length - 1; i >= 0; i--) { this.due[i] -= dt; if (this.due[i] <= 0) { this.due.splice(i, 1); this.spawn(hand); } }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const d = this.list[i];
      d.g.rotation.y += d.spin * dt; d.g.rotation.z = Math.sin(time * 0.5 + d.a) * 0.3;
      if (d.state === 'free') { d.a += d.w * dt; this.place(d, time); }
      else if (d.state === 'hooked') { d.g.position.x += Math.sin(time * 3) * dt * 0.6; }
      else {
        d.t += dt;
        if (d.state === 'pull') { d.g.position.lerp(new THREE.Vector3(hand.x, hand.y + 1.2, hand.z), Math.min(1, dt * 4)); d.g.scale.setScalar(Math.max(0.2, 1 - d.t)); }
        else { d.g.position.y += dt * 6; d.g.position.x += dt * 3; }
        if (d.t > 1) { this.scene.remove(d.g); this.list.splice(i, 1); this.due.push(RESPAWN); }
      }
      const sp = d.g.children[d.g.children.length - 1]; if (sp.isSprite) sp.material.opacity = 0.4 + 0.6 * Math.max(0, Math.sin(time * 1.8 + d.a)) ** 2;
    }
    const tgt = this.list.find(d => d.state === 'hooked');
    if (tgt) { const p = this.line.geometry.attributes.position; p.setXYZ(0, hand.x, hand.y + 1.3, hand.z); p.setXYZ(1, tgt.g.position.x, tgt.g.position.y, tgt.g.position.z); p.needsUpdate = true; this.line.geometry.computeBoundingSphere(); }
  }
  spots() { return this.list.filter(d => d.state === 'free').map(d => ({ x: d.g.position.x, z: d.g.position.z })); }
}
