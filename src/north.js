import * as THREE from 'three';
import { VILLAGES } from './config.js';
import { groundY } from './terrain.js';
import { board, COLLIDERS } from './buildings.js';

// 북쪽 마을: 작은 천문대와 석판, 전망 언덕(우주 돌고래), 위성 무덤
export const NORTH = VILLAGES.find(v => v.key === 'north');
const C = { x: NORTH.x, z: NORTH.z };
export const TABLET = { x: C.x, z: C.z + 4 };
export const DECK = { x: C.x, z: C.z - 17 };
export const GATE = { x: C.x, z: C.z + NORTH.r };
export const BODIES = [['earth', '지구'], ['venus', '금성'], ['mars', '화성'], ['mercury', '수성'], ['sun', '태양'], ['jupiter', '목성'], ['saturn', '토성'], ['uranus', '천왕성'], ['neptune', '해왕성']];
// 위성 무덤: 수명을 다한 실제 위성들
export const GRAVES = [
  { name: '스푸트니크 1호', year: 1957, text: '사람이 만든 첫 인공위성이에요. 21일 동안 "삐삐" 신호를 보냈고, 1958년 1월 대기권으로 들어가 사라졌어요.' },
  { name: '익스플로러 1호', year: 1958, text: '미국의 첫 인공위성이에요. 지구를 둘러싼 방사선 띠(밴앨런대)를 처음 알아냈고, 1970년 대기권으로 돌아갔어요.' },
  { name: '뱅가드 1호', year: 1958, text: '태양전지를 처음 단 위성이에요. 1964년에 신호가 끊겼지만, 지금도 지구 둘레를 도는 가장 오래된 인공 물체예요.' },
  { name: '우리별 1호', year: 1992, text: '우리나라의 첫 인공위성이에요. 지구 사진을 찍고 여러 실험을 했어요. 지금은 연락이 끊긴 채 조용히 지구를 돌고 있어요.' },
  { name: '아리랑 1호', year: 1999, text: '우리나라의 첫 다목적 실용위성이에요. 계획한 3년보다 훨씬 오래 한반도를 찍다가 2008년에 임무를 마쳤어요.' },
  { name: '', year: 0, text: '이름이 지워진 작은 표지가 있어요. "목록에서 빠졌지만, 아직 저 멀리 있는 작은 별." 이름 대신 숫자 하나가 희미하게 남아 있어요: 2006.' },
];
const MAT = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

function satellite(i) {
  const g = new THREE.Group(), body = MAT([0xb9bcc4, 0xc9a24a, 0x9a9da6, 0xd8d6cf, 0xa8acb6, 0x6f7380][i], 0.5, 0.5);
  if (i === 0) {   // 스푸트니크: 공에 안테나 네 개
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), body));
    for (let k = 0; k < 4; k++) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.6, 4), MAT(0xdddddd, 0.4, 0.8)); a.position.set((k % 2 ? 1 : -1) * 0.1, 0, -0.75); a.rotation.x = Math.PI / 2 - 0.25; a.rotation.y = (k < 2 ? 1 : -1) * 0.2; g.add(a); }
  } else if (i === 1) {   // 익스플로러: 길쭉한 원통
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 10), body); c.rotation.z = Math.PI / 2; g.add(c);
  } else if (i === 2) {   // 뱅가드: 작은 공에 안테나 여섯 개
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), body));
    for (let k = 0; k < 6; k++) { const a = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 4), MAT(0xdddddd)); const v = new THREE.Vector3(Math.cos(k), Math.sin(k * 2.1), Math.sin(k)).normalize(); a.position.copy(v.clone().multiplyScalar(0.3)); a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.add(a); }
  } else if (i < 5) {   // 상자 몸통 + 태양전지판
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), body));
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.4), MAT(0x1d2a55, 0.3, 0.4)); p.position.x = s * 0.72; g.add(p); }
  } else {   // 이름 없는 표지
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.6, 0.12), MAT(0x8b8f98, 0.95)); st.position.y = 0.1; g.add(st);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xbfe6ff })); star.position.set(0, 0.55, 0); g.add(star); g.userData.star = star;
  }
  return g;
}

function spaceDolphin() {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x8fc4ff, emissive: 0x2a5fa8, emissiveIntensity: 0.9, roughness: 0.35, transparent: true, opacity: 0.92 }), belly = new THREE.MeshStandardMaterial({ color: 0xe6f2ff, emissive: 0x6f8fc0, emissiveIntensity: 0.6 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 3.4, 10, 18), skin); body.rotation.x = Math.PI / 2; g.add(body);
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 10), belly); tummy.scale.set(0.9, 0.5, 2.4); tummy.position.y = -0.35; g.add(tummy);
  const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.7, 6, 10), skin); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.15, 2.9); g.add(beak);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), skin); fin.position.set(0, 1.0, -0.3); fin.rotation.x = -0.5; g.add(fin);
  const tail = new THREE.Group(); tail.position.z = -2.7; g.add(tail);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.7), skin); fl.position.z = -0.5; tail.add(fl);
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.4), skin); f.position.set(s * 1.05, -0.4, 0.8); f.rotation.z = s * 0.5; g.add(f);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x0a1630 })); e.position.set(s * 0.55, 0.15, 2.2); g.add(e);
  }
  // 별가루 꼬리
  const n = 80, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 1.2; pos[i * 3 + 1] = (Math.random() - 0.5) * 1.2; pos[i * 3 + 2] = -3 - Math.random() * 6; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xbfe6ff, size: 0.12, transparent: true, opacity: 0.8, depthWrite: false })));
  g.userData.tail = tail; return g;
}

export class North {
  constructor(scene) {
    this.center = C; this.r = NORTH.r; this.open = false; this.lit = new Set();
    const g = new THREE.Group(); scene.add(g); this.g = g;
    const Y = (x, z) => groundY(x, z);
    // 별자리 자물쇠 문 (남쪽 입구)
    const gate = new THREE.Group(); gate.position.set(GATE.x, Y(GATE.x, GATE.z), GATE.z);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4, 0.5), MAT(0x6f7380)); p.position.set(s * 2.4, 2, 0); gate.add(p); }
    const top = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.22, 8, 24, Math.PI), MAT(0x6f7380)); top.position.y = 4; gate.add(top);
    this.lockStars = [];
    for (let i = 0; i < 7; i++) { const a = Math.PI * (i + 0.5) / 7, s = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), new THREE.MeshBasicMaterial({ color: 0x44506a })); s.position.set(Math.cos(a) * 2.4, 4 + Math.sin(a) * 2.4, 0.25); gate.add(s); this.lockStars.push(s); }
    const sign = board('북쪽 마을', '천문대 · 위성 무덤', '#9fc9ff', 2.6); sign.position.set(0, 2.6, 0.3); gate.add(sign); g.add(gate);
    // 작은 천문대
    const obs = new THREE.Group(); obs.position.set(C.x + 7, Y(C.x + 7, C.z - 3), C.z - 3);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.2, 3, 24), MAT(0xd8d6cf)); base.position.y = 1.5; obs.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), MAT(0xe8e8ec, 0.3, 0.6)); dome.position.y = 3; obs.add(dome);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.9, 3.05), MAT(0x1a1d26)); slit.position.set(0, 4.3, 0); slit.rotation.x = 0.35; obs.add(slit);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2), MAT(0x3a3f55)); door.position.set(0, 1, 3.21); obs.add(door);
    obs.rotation.y = -0.4; obs.scale.setScalar(1.5); g.add(obs); this.dome = dome;   // 캐릭터의 약 5배
    COLLIDERS.push([C.x + 7, C.z - 3, 4.9]);
    // 석판: 행성 9칸 + 빈칸 1
    const tab = new THREE.Group(); tab.position.set(TABLET.x, Y(TABLET.x, TABLET.z), TABLET.z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.4), MAT(0x7a7d86, 0.95)); slab.position.y = 1.4; tab.add(slab);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.3, 0.9), MAT(0x5f626b, 0.95)); foot.position.y = 0.15; tab.add(foot);
    this.slots = [];
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(i === 9 ? 0.26 : 0.18, 20), new THREE.MeshBasicMaterial({ color: 0x2a2d36 }));
      m.position.set(-1.8 + i * 0.4, 1.5 + (i === 9 ? 0 : Math.sin(i * 0.9) * 0.25), 0.21); tab.add(m); this.slots.push(m);
    }
    tab.scale.setScalar(1.5); g.add(tab);   // 앞면이 마을 입구 쪽(남쪽, +z)을 봄
    // 전망 언덕: 낮은 돌 전망대
    const deck = new THREE.Group(); deck.position.set(DECK.x, Y(DECK.x, DECK.z), DECK.z);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.2, 0.35, 28), MAT(0x9a9ca4, 0.95)); pad.position.y = 0.17; deck.add(pad);
    for (let i = 0; i < 16; i++) { if (i > 5 && i < 10) continue; const a = i / 16 * Math.PI * 2, p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 6), MAT(0x6f7380)); p.position.set(Math.cos(a) * 4.3, 0.75, Math.sin(a) * 4.3); deck.add(p); }
    const rail = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.04, 6, 48, Math.PI * 1.25), MAT(0x6f7380)); rail.rotation.x = Math.PI / 2; rail.rotation.z = Math.PI * 0.62; rail.position.y = 1.2; deck.add(rail);
    g.add(deck);
    // 위성 무덤
    this.graves = GRAVES.map((d, i) => {
      const a = Math.PI * (0.6 + i * 0.16), x = C.x - 6 + Math.cos(a) * 11, z = C.z + 2 + Math.sin(a) * 11 * 0.8;
      const s = satellite(i); s.position.set(x, Y(x, z) + (i === 5 ? 0.25 : 0.15), z); s.rotation.set(0.3 * Math.sin(i * 3), i * 1.7, 0.4 * Math.cos(i * 2)); g.add(s);
      const tag = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.04), MAT(0xcfc5b0)); tag.position.set(x + 0.8, Y(x, z) + 0.5, z); g.add(tag);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 5), MAT(0x6f7380)); post.position.set(x + 0.8, Y(x, z) + 0.25, z); g.add(post);
      return { ...d, x, z, g: s };
    });
    g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
    // 우주 돌고래 (해왕성을 본 사람에게만)
    this.dolphin = spaceDolphin(); this.dolphin.visible = false; scene.add(this.dolphin);
  }
  inside(x, z, pad = 0) { return Math.hypot(x - C.x, z - C.z) < this.r + pad; }
  nearGate(p) { return Math.hypot(p.x - GATE.x, p.z - GATE.z) < 6; }
  nearGrave(p) { return this.graves.find(g => Math.hypot(p.x - g.x, p.z - g.z) < 2); }
  // seen: 관측한 천체 키 집합, locks: 자물쇠 별 몇 개 켜졌는지(0~7), dolphin: 우주 돌고래 보이기
  setState(seen, locks, dolphin) {
    BODIES.forEach(([k], i) => { this.slots[i].material.color.set(seen.has(k) ? 0xffe3a6 : 0x2a2d36); });
    this.allSeen = seen.has('neptune');
    this.lockStars.forEach((s, i) => s.material.color.set(i < locks ? 0xbfe6ff : 0x44506a));
    this.dolphin.visible = dolphin;
  }
  update(dt, t) {
    this.slots[9].material.color.setHSL(0.58, 0.8, this.allSeen ? 0.55 + Math.sin(t * 3) * 0.2 : 0.1);
    this.dome.rotation.y += dt * 0.05;
    const star = this.graves[5].g.userData.star; star.rotation.y += dt; star.material.color.setScalar(0.7 + Math.sin(t * 1.3) * 0.3);
    if (this.dolphin.visible) {
      const a = t * 0.25, r = 7, x = DECK.x + Math.cos(a) * r, z = DECK.z + Math.sin(a) * r;
      this.dolphin.position.set(x, groundY(DECK.x, DECK.z) + 7 + Math.sin(t * 0.9) * 1.2, z);
      this.dolphin.rotation.set(Math.sin(t * 0.9) * 0.15, -a, Math.sin(t) * 0.1);
      this.dolphin.userData.tail.rotation.x = Math.sin(t * 3) * 0.35;
    }
  }
}
