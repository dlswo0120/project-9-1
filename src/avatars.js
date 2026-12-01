import * as THREE from 'three';
import { quokkaModel } from './south.js';
import { ST } from './astronaut.js';

// 동물 아바타 4종 (남쪽 마을 퀘스트로 얻음). 모두 작은 우주 헬멧을 씀 — 헬멧이 커서 걸을 때마다 흔들림
export const AVATARS = [
  { key: 'astro', name: '우주비행사', icon: '🧑‍🚀', quest: '처음부터' },
  { key: 'rabbit', name: '토끼', icon: '🐰', quest: '스핑크스 토끼의 수수께끼를 누적 7일 맞히기' },
  { key: 'otter', name: '수달', icon: '🦦', quest: '하늘을 떠다니는 수달의 보물 돌을 낚아 10번 돌려주기 (낚싯대)' },
  { key: 'quokka', name: '쿼카', icon: '🐹', quest: '농장 쿼카 옆에서 다른 사람 2~4명과 단체 사진 찍기' },
  { key: 'dolphin', name: '돌고래', icon: '🐬', quest: '누워서 돌고래자리를 찾고, 돌고래 소리를 따라 하기' },
];
const FUR = (c, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const helmet = () => new THREE.Mesh(new THREE.SphereGeometry(0.44, 18, 12), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false }));
const eyes = (head, z, y, gap, r = 0.045) => { for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: 0x111111 })); e.position.set(s * gap, y, z); head.add(e); } };

function rabbit() {
  const g = new THREE.Group(), fur = FUR(0xf2efe9), pink = FUR(0xf3b6c0);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 12), fur); body.scale.set(1, 1.15, 0.95); body.position.y = 0.48; g.add(body);
  const head = new THREE.Group(); head.position.y = 1.02; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), fur)); eyes(head, 0.26, 0.06, 0.11);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), pink); nose.position.set(0, -0.03, 0.29); head.add(nose);
  const ears = []; for (const s of [-1, 1]) { const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.4, 4, 8), fur); ear.position.set(s * 0.11, 0.42, 0); ear.rotation.z = -s * 0.15; head.add(ear); ears.push(ear); }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur); tail.position.set(0, 0.35, -0.4); g.add(tail);
  const feet = []; for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), fur); f.scale.set(0.9, 0.5, 1.4); f.position.set(s * 0.18, 0.06, 0.1); g.add(f); feet.push(f); }
  const h = helmet(); h.position.y = 1.05; g.add(h);
  return { g, head, ears, feet, hop: true };
}
function otter() {
  const g = new THREE.Group(), fur = FUR(0x6b4a33), light = FUR(0xc9b49a);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 6, 12), fur); body.position.y = 0.6; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), light); belly.scale.set(1, 1.5, 0.6); belly.position.set(0, 0.58, 0.18); g.add(belly);
  const head = new THREE.Group(); head.position.y = 1.15; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), fur));
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), light); face.position.set(0, -0.05, 0.16); head.add(face); eyes(head, 0.23, 0.07, 0.1, 0.04);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 8), fur); tail.position.set(0, 0.18, -0.35); tail.rotation.x = -1.2; g.add(tail);
  const feet = []; for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), fur); f.scale.set(1, 0.5, 1.3); f.position.set(s * 0.14, 0.05, 0.05); g.add(f); feet.push(f); }
  const paws = []; for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), fur); p.position.set(s * 0.12, 0.8, 0.27); g.add(p); paws.push(p); }   // 손 모은 수달
  const h = helmet(); h.scale.setScalar(0.9); h.position.y = 1.16; g.add(h);
  return { g, head, feet, paws };
}
function quokka() { const g = quokkaModel(0x9a7b5c); const h = helmet(); h.scale.setScalar(0.95); h.position.y = 1.0; g.add(h); return { g, head: g.userData.head, hop: true }; }
function dolphin() {
  const g = new THREE.Group(), skin = FUR(0x7aa7c7, 0.4), belly = FUR(0xe6eef4, 0.4);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.9, 8, 14), skin); body.position.y = 0.85; g.add(body);   // 꼬리로 서서 통통 뜀
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), belly); tummy.scale.set(0.9, 1.9, 0.5); tummy.position.set(0, 0.8, 0.17); g.add(tummy);
  const head = new THREE.Group(); head.position.y = 1.45; g.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 12), skin));
  const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.22, 4, 8), skin); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.06, 0.3); head.add(beak); eyes(head, 0.2, 0.06, 0.15, 0.04);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), skin); fin.position.set(0, 1.0, -0.3); fin.rotation.x = -0.6; g.add(fin);
  const flukes = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.25), skin); flukes.position.set(0, 0.1, 0.05); g.add(flukes);
  const fl = []; for (const s of [-1, 1]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.14), skin); f.position.set(s * 0.32, 0.95, 0.05); f.rotation.z = s * 0.5; g.add(f); fl.push(f); }
  const h = helmet(); h.position.y = 1.46; g.add(h);
  return { g, head, flippers: fl, hop: true, bounce: true };
}
const MAKERS = { rabbit, otter, quokka, dolphin };

// 우주비행사 묶음에 동물 모습을 끼우거나 뺌 (우주비행사 몸은 숨김)
export function setAvatar(astro, kind) {
  if (!astro.baseParts) astro.baseParts = [...astro.group.children];
  if (astro.animal) { astro.group.remove(astro.animal.g); astro.animal = null; }
  const animal = MAKERS[kind] ? MAKERS[kind]() : null;
  for (const p of astro.baseParts) p.visible = !animal;
  if (animal) { animal.g.traverse(o => { if (o.isMesh) o.castShadow = true; }); astro.group.add(animal.g); astro.animal = animal; }
  astro.kind = animal ? kind : 'astro';
}
// 동물 움직임: 걷기·달리기는 통통 뛰기, 앉기는 납작, 눕기는 옆으로
export function animateAnimal(astro, state, t) {
  const a = astro.animal; if (!a) return;
  const moving = state === ST.WALK || state === ST.RUN, air = state === ST.AIR;
  const hopH = moving ? Math.abs(Math.sin(t * (state === ST.RUN ? 9 : 6))) * (a.hop ? 0.18 : 0.06) : 0;
  const lie = state === ST.LIE;
  a.g.position.y = hopH + (air ? 0.05 : 0) + (lie ? 0.32 : 0);
  a.g.rotation.x = lie ? -1.45 : 0;   // 등을 대고 누워 하늘을 봄
  a.g.scale.y = state === ST.SIT ? 0.82 : 1;
  if (a.head) a.head.rotation.z = Math.sin(t * (moving ? 8 : 1.5)) * (moving ? 0.08 : 0.03);   // 큰 헬멧 때문에 흔들
  if (a.ears) a.ears.forEach((e, i) => { e.rotation.x = Math.sin(t * 6 + i) * (moving ? 0.25 : 0.06); });
  if (a.flippers) a.flippers.forEach((f, i) => { f.rotation.x = Math.sin(t * 7 + i * Math.PI) * 0.4; });
  if (a.paws) a.paws.forEach((p, i) => { p.position.y = 0.8 + Math.sin(t * 3 + i) * 0.02; });
}
