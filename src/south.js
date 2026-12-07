import * as THREE from 'three';
import { VILLAGES } from './config.js';
import { groundY } from './terrain.js';
import { todayKey } from './economy.js';
import { COLLIDERS } from './buildings.js';

// 남쪽 마을: 우주 농장(미노타우로스·우주 젖소·쿼카), 매일 바뀌는 숨은 보석
// 하늘의 수달(보물 돌)도 여기서 만듦 — 남쪽 마을이 열린 뒤(화성 관측)에만 나타남
export const SOUTH = VILLAGES.find(v => v.key === 'south');
const C = { x: SOUTH.x, z: SOUTH.z };
export const FARM_NPC = { x: C.x + 4, z: C.z - 6 };          // 미노타우로스 자리 (농장 가게)
export const QUOKKA = { x: C.x - 9, z: C.z + 7 };            // 농장 구석 쿼카
const FUR = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const helmetMat = () => new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });

function rnd(seed) { let s = seed % 233280; return () => (s = (s * 9301 + 49297) % 233280) / 233280; }

function minotaur() {
  const g = new THREE.Group(), skin = FUR(0x6b4a35), apron = FUR(0xeee7d6), hat = FUR(0xe0c070, 1);
  const legs = []; for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.1, 4, 8), FUR(0x3a3f55)); l.position.set(s * 0.38, 0.75, 0); g.add(l); legs.push(l); }
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 1.0, 6, 12), skin); torso.position.y = 2.2; torso.scale.z = 0.8; g.add(torso);
  const ap = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 0.1), apron); ap.position.set(0, 1.85, 0.62); g.add(ap);
  for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.0, 4, 8), skin); arm.position.set(s * 1.0, 2.2, 0.1); arm.rotation.z = s * 0.25; g.add(arm); }
  const head = new THREE.Group(); head.position.y = 3.45; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), skin));
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), FUR(0xd9b29a)); snout.position.set(0, -0.18, 0.45); snout.scale.set(1.2, 0.8, 0.9); head.add(snout);
  for (const s of [-1, 1]) {
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.6, 8), FUR(0xf1e9d2, 0.5)); horn.position.set(s * 0.5, 0.35, 0); horn.rotation.z = -s * 1.1; head.add(horn);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); eye.position.set(s * 0.22, 0.12, 0.47); head.add(eye);
  }
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 20), hat); brim.position.y = 0.5; head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.42, 16), hat); crown.position.y = 0.72; head.add(crown);
  g.userData.head = head; return g;
}
function cow() {
  const g = new THREE.Group(), white = FUR(0xf4f1ea), black = FUR(0x2a2a2a);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.5, 1.1, 6, 12), white); body.rotation.z = Math.PI / 2; body.position.y = 0.95; g.add(body);
  for (let i = 0; i < 3; i++) { const sp = new THREE.Mesh(new THREE.SphereGeometry(0.22 + i * 0.05, 10, 8), black); sp.scale.y = 0.4; sp.position.set(-0.4 + i * 0.4, 1.25 + (i % 2) * 0.1, (i % 2 ? 1 : -1) * 0.25); g.add(sp); }
  for (const [x, z] of [[-0.55, -0.25], [-0.55, 0.25], [0.55, -0.25], [0.55, 0.25]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 6), white); l.position.set(x, 0.35, z); g.add(l); }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), white); head.position.set(1.05, 1.25, 0); g.add(head);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), FUR(0xf0b0b0)); nose.position.set(1.33, 1.15, 0); nose.scale.set(0.7, 0.8, 1.1); g.add(nose);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), helmetMat()); helm.position.copy(head.position); g.add(helm);
  return g;
}
export function quokkaModel(color = 0x9a7b5c) {
  const g = new THREE.Group(), fur = FUR(color), light = FUR(0xc9ab8b);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), fur); body.scale.set(1, 1.15, 0.95); body.position.y = 0.48; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), light); belly.position.set(0, 0.45, 0.2); g.add(belly);
  const head = new THREE.Group(); head.position.y = 1.0; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), fur));
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), fur); ear.position.set(s * 0.2, 0.24, -0.02); g.userData['ear' + s] = ear; head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); eye.position.set(s * 0.11, 0.07, 0.27); head.add(eye);
  }
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x222222 })); nose.position.set(0, -0.02, 0.3); head.add(nose);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 16, Math.PI), new THREE.MeshBasicMaterial({ color: 0x3a2010 })); smile.position.set(0, -0.1, 0.27); smile.rotation.z = Math.PI; head.add(smile);
  const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 4, 6), fur); tail.position.set(0, 0.2, -0.42); tail.rotation.x = 1.0; g.add(tail);
  g.userData.head = head; g.userData.smile = smile; return g;
}

export class South {
  constructor(scene) {
    this.scene = scene; this.center = C; this.r = SOUTH.r; this.open = false;
    const g = new THREE.Group(); scene.add(g); this.g = g;
    const wood = FUR(0x8a6a48);
    // 울타리
    for (let i = 0; i < 36; i++) {
      const a = i / 36 * Math.PI * 2, x = C.x + Math.cos(a) * 13, z = C.z + 2 + Math.sin(a) * 11;
      if (Math.abs(a - Math.PI * 1.5) < 0.22) continue;   // 북쪽 입구
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), wood); post.position.set(x, groundY(x, z) + 0.6, z); g.add(post);
      const a2 = (i + 1) / 36 * Math.PI * 2, x2 = C.x + Math.cos(a2) * 13, z2 = C.z + 2 + Math.sin(a2) * 11;
      if (Math.abs(a2 - Math.PI * 1.5) < 0.22) continue;
      const len = Math.hypot(x2 - x, z2 - z), rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), wood);
      rail.position.set((x + x2) / 2, groundY(x, z) + 0.9, (z + z2) / 2); rail.rotation.y = -Math.atan2(z2 - z, x2 - x); g.add(rail);
    }
    // 헛간
    const barn = new THREE.Group(); barn.position.set(C.x + 7, groundY(C.x + 7, C.z - 9), C.z - 9);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 4), FUR(0xa8402e)); wall.position.y = 1.5; barn.add(wall);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5.2, 3, 1, false), FUR(0x4a3a30)); roof.rotation.z = Math.PI / 2; roof.position.y = 3.7; roof.scale.set(1, 1, 0.9); barn.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), FUR(0xf1e9d2)); door.position.set(0, 1.1, 2.01); barn.add(door);
    barn.rotation.y = 0.5; barn.scale.setScalar(1.5); barn.position.set(C.x + 9, groundY(C.x + 9, C.z - 11), C.z - 11); g.add(barn); COLLIDERS.push([C.x + 9, C.z - 11, 4.4]);   // 캐릭터의 약 3.5배
    // 미노타우로스
    this.mino = minotaur(); this.mino.scale.setScalar(1.3); this.mino.position.set(FARM_NPC.x, groundY(FARM_NPC.x, FARM_NPC.z), FARM_NPC.z); this.mino.rotation.y = Math.atan2(C.x - FARM_NPC.x, C.z - 20 - FARM_NPC.z); g.add(this.mino);
    // 우주 젖소 셋 (살짝 떠 있음, 가끔 하늘로 떠오름)
    this.cows = [];
    for (let i = 0; i < 3; i++) { const c = cow(); const x = C.x - 4 + i * 4, z = C.z + 3 + (i % 2) * 3; c.position.set(x, groundY(x, z), z); c.rotation.y = i * 1.3; g.add(c); this.cows.push({ g: c, x, z, base: groundY(x, z), ph: i * 2, up: 0, upT: 0 }); }
    this.nextFloat = 40;
    // 쿼카
    this.quokka = quokkaModel(); this.quokka.position.set(QUOKKA.x, groundY(QUOKKA.x, QUOKKA.z), QUOKKA.z); this.quokka.rotation.y = Math.atan2(C.x - QUOKKA.x, C.z - QUOKKA.z); g.add(this.quokka);
    this.quokkaSit = 0;
    // 숨은 보석 (하루 한 번 위치가 바뀜, 7m 안에서만 보임)
    const gem = new THREE.Group();
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0xff7ad9, emissive: 0xff4fc3, emissiveIntensity: 1.2, roughness: 0.15, metalness: 0.2, transparent: true }));
    cry.scale.y = 1.5; gem.add(cry); this.gemCry = cry; g.add(gem); this.gem = gem; this.placeGem();
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // 하늘의 수달 (보물 돌을 배 위에)
    this.otter = this.makeOtter(); scene.add(this.otter.g); this.otter.g.visible = false;
  }
  placeGem() {
    this.gemKey = todayKey(); const r = rnd(Number(this.gemKey.replace(/-/g, '')));
    for (let k = 0; k < 20; k++) {
      const a = r() * Math.PI * 2, d = 4 + r() * 19, x = C.x + Math.cos(a) * d, z = C.z + Math.sin(a) * d;
      if (Math.hypot(x - FARM_NPC.x, z - FARM_NPC.z) < 4 || Math.hypot(x - (C.x + 9), z - (C.z - 11)) < 6) continue;
      this.gemPos = { x, z }; break;
    }
    this.gem.position.set(this.gemPos.x, groundY(this.gemPos.x, this.gemPos.z) + 0.25, this.gemPos.z);
  }
  inside(x, z, pad = 0) { return Math.hypot(x - C.x, z - C.z) < this.r + pad; }
  nearGem(p) { return this.gem.visible && Math.hypot(p.x - this.gemPos.x, p.z - this.gemPos.z) < 1.8; }
  nearQuokka(p, r = 2.6) { return Math.hypot(p.x - QUOKKA.x, p.z - QUOKKA.z) < r; }
  floatingCow(p) { return this.cows.find(c => c.up > 1.2 && Math.hypot(p.x - c.x, p.z - c.z) < 4); }
  catchCow(c) { c.upT = -1; }

  makeOtter() {
    const g = new THREE.Group(), fur = FUR(0x6b4a33), light = FUR(0xc9b49a);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 1.0, 6, 10), fur); body.rotation.x = Math.PI / 2; g.add(body);   // 등을 대고 누움
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), light); belly.scale.set(1, 0.4, 1.6); belly.position.y = 0.2; g.add(belly);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), fur); head.position.set(0, 0.12, 0.72); g.add(head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), light); face.position.set(0, 0.25, 0.82); g.add(face);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(s * 0.09, 0.36, 0.86); g.add(e); }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 8), fur); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.85; g.add(tail);
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), new THREE.MeshStandardMaterial({ color: 0x7ff6ff, emissive: 0x3fb6cf, emissiveIntensity: 0.9 })); stone.position.set(0, 0.42, 0.1); g.add(stone);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), helmetMat()); helm.position.copy(head.position); g.add(helm);
    return { g, stone, state: 'free', a: Math.random() * 6.28, cx: 10, cz: -20, h: 7, t: 0, cool: 0 };
  }
  // 낚싯대가 닿는지 (수평 9m 안)
  otterReach(p) { const o = this.otter; return this.open && o.state === 'free' && o.g.visible && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 9; }
  otterNear(p) { const o = this.otter; return o.state === 'follow' && Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z) < 3.5; }

  update(dt, t, me) {
    // 미노타우로스가 젖소에게 자장가 (고개를 살랑)
    this.mino.userData.head.rotation.z = Math.sin(t * 1.2) * 0.12;
    // 젖소: 살짝 떠 있다가 가끔 하나가 하늘로 둥실
    this.nextFloat -= dt;
    if (this.nextFloat <= 0) { this.nextFloat = 60 + Math.random() * 60; const c = this.cows[Math.floor(Math.random() * 3)]; if (c.upT === 0) c.upT = 1; }
    for (const c of this.cows) {
      if (c.upT > 0) { c.up = Math.min(5, c.up + dt * 0.8); c.upT += dt; if (c.upT > 40) c.upT = -1; }   // 40초 지나면 스스로 내려옴
      else if (c.upT < 0) { c.up = Math.max(0, c.up - dt * 2.5); if (c.up === 0) c.upT = 0; }
      c.g.position.y = c.base + 0.12 + Math.sin(t * 1.4 + c.ph) * 0.06 + c.up; c.g.rotation.z = c.up > 0.5 ? Math.sin(t * 2) * 0.3 : 0;
    }
    // 쿼카: 옆에 앉으면 따라 앉아 웃음
    const sit = me.mode === 'sit' && this.nearQuokka(me.pos);
    this.quokkaSit += (sit ? 1 : -1) * dt * 3; this.quokkaSit = Math.max(0, Math.min(1, this.quokkaSit));
    const q = this.quokka; q.scale.y = 1 - this.quokkaSit * 0.18; q.userData.smile.scale.setScalar(1 + this.quokkaSit * 0.8); q.userData.head.rotation.z = Math.sin(t * 2) * 0.05 * (1 + this.quokkaSit * 2);
    // 숨은 보석: 가까이 가야 보임
    if (this.gemKey !== todayKey()) this.placeGem();
    const gd = Math.hypot(me.pos.x - this.gemPos.x, me.pos.z - this.gemPos.z);
    this.gemCry.material.opacity = Math.max(0, Math.min(1, (7 - gd) / 3)); this.gemCry.rotation.y += dt * 1.5; this.gem.position.y = groundY(this.gemPos.x, this.gemPos.z) + 0.3 + Math.sin(t * 2) * 0.05;
    // 하늘의 수달
    const o = this.otter; o.g.visible = this.open && !(o.state === 'away' && o.t > 4);
    if (!this.open) return;
    if (o.state === 'free') { o.a += dt * 0.05; const x = o.cx + Math.cos(o.a) * 14, z = o.cz + Math.sin(o.a) * 14; o.g.position.set(x, groundY(x, z) + o.h + Math.sin(t * 0.8) * 0.3, z); o.g.rotation.y = -o.a; o.stone.visible = true; }
    else if (o.state === 'follow') { const to = new THREE.Vector3(me.pos.x + 1.6, me.pos.y + 1.8, me.pos.z + 0.6); o.g.position.lerp(to, Math.min(1, dt * 1.5)); o.stone.visible = false; o.g.rotation.y += dt * 0.5; }
    else if (o.state === 'away') { o.t += dt; if (o.t < 4) o.g.position.y += dt * 3; if (o.t > 120) { o.state = 'free'; o.t = 0; } }   // 2분 뒤 새 돌을 들고 다시 옴
  }
}
