import * as THREE from 'three';
import { groundY } from './terrain.js';

// 동쪽 마을의 달토끼 방앗간(팔기)과 상점(사기)
export const PLACES = [
  { key: 'mill', name: '달토끼 방앗간', sub: '쓰레기 팔기', icon: '🐰', x: -14, z: -14, r: 5 },
  { key: 'shop', name: '상점', sub: '도구 · 가방 · 망원경', icon: '🛒', x: 13, z: -13, r: 4.5 },
];

const FONT = 'system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
function boardTex(title, sub, color) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; const g = cv.getContext('2d');
  g.fillStyle = '#2b2722'; g.fillRect(0, 0, 512, 200); g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(8, 8, 496, 184);
  g.textAlign = 'center'; g.fillStyle = '#f3ead8'; g.font = `bold 66px ${FONT}`; g.fillText(title, 256, 96);
  g.fillStyle = '#cfc5b0'; g.font = `34px ${FONT}`; g.fillText(sub, 256, 152);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function board(title, sub, color, w = 3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 200 / 512), new THREE.MeshStandardMaterial({ map: boardTex(title, sub, color), roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.08, emissiveMap: null }));
  return m;
}

// 하찮은 달토끼: 동그란 몸, 긴 귀, 작은 헬멧
function rabbit(color) {
  const g = new THREE.Group(), fur = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), fur); body.scale.set(1, 1.15, 0.95); body.position.y = 0.48; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), fur); head.position.y = 1.05; g.add(head);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.42, 4, 8), fur); ear.position.set(s * 0.12, 1.5, 0); ear.rotation.z = -s * 0.18; g.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: 0x222222 })); eye.position.set(s * 0.11, 1.1, 0.27); g.add(eye);
  }
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.4, 18, 12), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false })); helm.position.y = 1.07; g.add(helm);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff9aa8 })); nose.position.set(0, 1.03, 0.3); g.add(nose);
  // 공이(떡메): 팔 대신 몸 앞에 붙임
  const arm = new THREE.Group(); arm.position.set(0, 0.85, 0.25); g.add(arm);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.0, 6), new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 })); stick.position.set(0, 0, 0.5); stick.rotation.x = Math.PI / 2; arm.add(stick);
  const hammer = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 10), stick.material); hammer.position.set(0, 0, 1.0); arm.add(hammer);
  g.userData.arm = arm;
  return g;
}

export function buildPlaces(scene) {
  const anim = [];
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a6248, roughness: 0.85 }), stone = new THREE.MeshStandardMaterial({ color: 0x8d8a86, roughness: 0.95 });
  // ── 달토끼 방앗간 ──
  {
    const p = PLACES[0], g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z), p.z);
    g.rotation.y = Math.atan2(0 - p.x, 4 - p.z);               // 처음 서는 자리 쪽을 봄
    const hut = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.95 })); hut.position.set(0, 1.2, -1.6); g.add(hut);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 14), new THREE.MeshStandardMaterial({ color: 0x9a5a3a, roughness: 0.8 })); roof.position.set(0, 3.2, -1.6); g.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), new THREE.MeshStandardMaterial({ color: 0x3b2c20 })); door.position.set(0, 0.75, 0.62); g.add(door);
    const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.8, 16), stone); mortar.position.set(0, 0.4, 2.0); g.add(mortar);
    const rice = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 8).scale(1, 0.35, 1), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 1 })); rice.position.set(0, 0.8, 2.0); g.add(rice);
    const r1 = rabbit(0xf2efe9), r2 = rabbit(0xe8ddd0);
    r1.position.set(-1.25, 0, 2.0); r1.rotation.y = Math.PI / 2; r2.position.set(1.25, 0, 2.0); r2.rotation.y = -Math.PI / 2; g.add(r1, r2);
    const sign = board(p.name, p.sub, '#ffd27a', 3.2); sign.position.set(0, 2.55, 0.66); g.add(sign);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    // 번갈아 떡 찧기 (꼼꼼한 토끼는 박자대로, 대충 토끼는 가끔 늦음)
    anim.push(t => { const a = Math.max(0, Math.sin(t * 3.0)); r1.userData.arm.rotation.x = -0.9 + a * 1.25; const b = Math.max(0, Math.sin(t * 3.0 + Math.PI + Math.sin(t * 0.7) * 0.4)); r2.userData.arm.rotation.x = -0.9 + b * 1.25; });
  }
  // ── 상점 ──
  {
    const p = PLACES[1], g = new THREE.Group(); g.position.set(p.x, groundY(p.x, p.z), p.z);
    g.rotation.y = Math.atan2(0 - p.x, 4 - p.z);
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.9), wood); counter.position.set(0, 0.5, 0); g.add(counter);
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: 0.7, metalness: 0.3 })); back.position.set(0, 1.3, -1.2); g.add(back);
    for (const s of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8), wood); pole.position.set(s * 1.6, 1.4, 0.4); g.add(pole); }
    // 줄무늬 차양
    const stripes = document.createElement('canvas'); stripes.width = 256; stripes.height = 16; const sg = stripes.getContext('2d');
    for (let i = 0; i < 8; i++) { sg.fillStyle = i % 2 ? '#f4f0e6' : '#3d7fd9'; sg.fillRect(i * 32, 0, 32, 16); }
    const stTex = new THREE.CanvasTexture(stripes); stTex.colorSpace = THREE.SRGBColorSpace;
    const awning = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshStandardMaterial({ map: stTex, side: THREE.DoubleSide, roughness: 0.8 }));
    awning.position.set(0, 2.75, -0.35); awning.rotation.x = -Math.PI / 2 + 0.35; g.add(awning);
    // 진열: 쓰레받기, 청소기, 망원경
    const tele = new THREE.Group(); tele.position.set(0.9, 1.0, -0.1);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0xe8e8ea, metalness: 0.5, roughness: 0.3 })); tube.rotation.z = 0.9; tube.position.y = 0.45; tele.add(tube);
    for (const a of [0, 2.1, 4.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), wood); leg.position.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12); leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); tele.add(leg); }
    g.add(tele);
    const vac = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x7a5cff, roughness: 0.4 })); vac.position.set(-0.2, 1.25, -0.1); g.add(vac);
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.3), new THREE.MeshStandardMaterial({ color: 0xffb347 })); pan.position.set(-1.0, 1.04, 0); g.add(pan);
    const sign = board(p.name, p.sub, '#9fd3ff', 2.6); sign.position.set(0, 2.05, -1.08); g.add(sign);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    anim.push(t => { tele.rotation.y = Math.sin(t * 0.4) * 0.6; });
  }
  return { update: t => anim.forEach(f => f(t)) };
}

export function nearPlace(x, z) { return PLACES.find(p => Math.hypot(x - p.x, z - p.z) < p.r) || null; }
