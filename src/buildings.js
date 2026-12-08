import * as THREE from 'three';
import { groundY } from './terrain.js';

// 동쪽 마을의 달토끼 방앗간(팔기)과 상점(사기)
export const PLACES = [
  { key: 'mill', name: '달토끼 방앗간', sub: '쓰레기 팔기', icon: '🐰', x: -14, z: -14, r: 5.5 },
  { key: 'shop', name: '상점', sub: '도구 · 가방 · 망원경', icon: '🛒', x: 13, z: -13, r: 4.5 },
  { key: 'sphinx', name: '스핑크스 토끼', sub: '오늘의 수수께끼', icon: '🐇', x: -13.5, z: 4, r: 5 },
  { key: 'farm', name: '우주 농장', sub: '미노타우로스 · 우유 · 당근 주스', icon: '🐮', x: -66, z: 66, r: 4 },
  { key: 'casino', name: '달빛 카지노', sub: '홀짝 · 슬롯머신', icon: '🎰', x: -144.1, z: 14.3, r: 3.5 },
  { key: 'tablet', name: '천문대 석판', sub: '아홉 칸과 빈칸 하나', icon: '🪨', x: -70, z: -67, r: 3.5 },
  { key: 'deck', name: '전망 언덕', sub: '하늘이 가장 넓게 보이는 곳', icon: '⛰️', x: -70, z: -89, r: 5 },
];
export const SPHINX = { x: -28, z: 4 };
// 걸어서 뚫고 지나가지 못하는 곳 [x, z, 반지름]
export const COLLIDERS = [[-25.3, 4.0, 6.48], [-33.4, 4.0, 8.28], [-41.5, 4.0, 8.64], [-47.8, 4.0, 7.56], [-21.52, -0.32, 2.52], [-21.52, 8.32, 2.52]];   // 스핑크스 토끼(1.8배). 방앗간·상점·카지노·천문대·헛간은 addCollider로 추가
// 건물 묶음 기준 (lx, lz) 자리에 반지름 r 충돌 원 추가 (묶음의 위치·회전 반영)
export function addCollider(g, lx, lz, r) { const c = Math.cos(g.rotation.y), s = Math.sin(g.rotation.y); COLLIDERS.push([g.position.x + lx * c + lz * s, g.position.z - lx * s + lz * c, r]); }   // 동쪽 마을 서쪽 끝, 착륙 광장을 바라봄 (입 = 서쪽 마을로 가는 터널)

const FONT = 'system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
function boardTex(title, sub, color) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; const g = cv.getContext('2d');
  g.fillStyle = '#2b2722'; g.fillRect(0, 0, 512, 200); g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(8, 8, 496, 184);
  g.textAlign = 'center'; g.fillStyle = '#f3ead8'; g.font = `bold 66px ${FONT}`; g.fillText(title, 256, 96);
  g.fillStyle = '#cfc5b0'; g.font = `34px ${FONT}`; g.fillText(sub, 256, 152);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function board(title, sub, color, w = 3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 200 / 512), new THREE.MeshStandardMaterial({ map: boardTex(title, sub, color), roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.08, emissiveMap: null }));
  return m;
}

// 하찮은 달토끼: 동그란 몸, 긴 귀, 작은 헬멧
export function rabbit(color) {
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
    {   // 초가집: 돌 기단, 나무 기둥, 흙벽, 창호지 문, 두툼한 볏짚 지붕과 새끼줄, 툇마루, 장독대
      const H = new THREE.Group(); H.position.z = -8.2; H.scale.setScalar(1.3); g.add(H);   // 캐릭터의 약 4배 높이
      const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b30, roughness: 0.85 }), wall = new THREE.MeshStandardMaterial({ color: 0xe8dcc2, roughness: 1 });
      const W = 9, D = 5.4, BH = 0.55, WH = 2.7, top = BH + WH;
      const base = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, BH, D + 1.0), stone); base.position.y = BH / 2; H.add(base);
      for (const x of [-W / 2, -W / 6, W / 6, W / 2]) for (const z of [-D / 2, D / 2]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, WH, 10), wood); c.position.set(x, BH + WH / 2, z); H.add(c); }
      const body = new THREE.Mesh(new THREE.BoxGeometry(W - 0.1, WH, D - 0.1), wall); body.position.y = BH + WH / 2; H.add(body);
      for (const y of [BH + 0.12, BH + 1.05, top - 0.12]) { const b = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.18, 0.2), wood); b.position.set(0, y, D / 2); H.add(b); const b2 = b.clone(); b2.position.z = -D / 2; H.add(b2); }
      // 창호지 문과 창 (나무 살)
      const paper = (cols, rows) => { const c = document.createElement('canvas'); c.width = 256; c.height = 320; const x = c.getContext('2d');
        x.fillStyle = '#f6efdc'; x.fillRect(0, 0, 256, 320); x.strokeStyle = '#6e4b30'; x.lineWidth = 7;
        for (let i = 0; i <= cols; i++) { x.beginPath(); x.moveTo(i * 256 / cols, 0); x.lineTo(i * 256 / cols, 320); x.stroke(); }
        for (let j = 0; j <= rows; j++) { x.beginPath(); x.moveTo(0, j * 320 / rows); x.lineTo(256, j * 320 / rows); x.stroke(); }
        x.lineWidth = 14; x.strokeRect(0, 0, 256, 320); const t = new THREE.CanvasTexture(x.canvas); t.colorSpace = THREE.SRGBColorSpace; return t; };
      const doorMat = new THREE.MeshStandardMaterial({ map: paper(4, 7), emissive: 0xffc46b, emissiveIntensity: 0.18, roughness: 0.9 });
      for (const s of [-1, 1]) { const d = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 1.95), doorMat); d.position.set(s * 0.54, BH + 1.15, D / 2 + 0.06); H.add(d); }
      const winMat = new THREE.MeshStandardMaterial({ map: paper(3, 3), emissive: 0xffc46b, emissiveIntensity: 0.18, roughness: 0.9 });
      for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.0), winMat); w.position.set(s * 3.0, BH + 1.7, D / 2 + 0.06); H.add(w); }
      // 툇마루
      const maru = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.14, 1.0), new THREE.MeshStandardMaterial({ color: 0x9a6c44, roughness: 0.7 })); maru.position.set(0, BH + 0.25, D / 2 + 0.55); H.add(maru);
      for (let i = 0; i < 12; i++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 1.0), wood); ln.position.set(-W / 2 + 0.4 + i * (W - 0.8) / 11, BH + 0.325, D / 2 + 0.55); H.add(ln); }
      // 볏짚 지붕: 두툼하고 둥근 반타원, 짚결 무늬
      const straw = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#c8a15a'; x.fillRect(0, 0, 512, 256);
        for (let i = 0; i < 2400; i++) { const px = Math.random() * 512, py = Math.random() * 256, l = 8 + Math.random() * 22; x.strokeStyle = `rgba(${Math.random() < 0.5 ? '120,88,40' : '232,204,140'},${0.25 + Math.random() * 0.35})`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (Math.random() - 0.5) * 3, py + l); x.stroke(); }
        const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const thatch = new THREE.MeshStandardMaterial({ map: straw, color: 0xffffff, roughness: 1 });
      const RX = W / 2 + 1.35, RZ = D / 2 + 1.3, RY = 2.4;
      const roof = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, Math.PI / 2), thatch); roof.scale.set(RX, RY, RZ); roof.position.y = top + 0.05; H.add(roof);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), thatch); rim.scale.set(RX, 0.45, RZ); rim.position.y = top - 0.15; H.add(rim);   // 처마 두께
      // 새끼줄 그물: 지붕 위를 가로·세로로
      const rope = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 1 });
      const onRoof = (u, v) => new THREE.Vector3(Math.cos(u) * Math.sin(v) * RX * 1.01, top + 0.05 + Math.cos(v) * RY * 1.01, Math.sin(u) * Math.sin(v) * RZ * 1.01);
      for (let k = 0; k < 14; k++) { const u = k / 14 * Math.PI * 2; const pts = []; for (let j = 0; j <= 12; j++) pts.push(onRoof(u, j / 12 * Math.PI / 2 * 0.98)); H.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5), rope)); }
      for (const v of [0.55, 0.95, 1.3]) { const pts = []; for (let j = 0; j <= 48; j++) pts.push(onRoof(j / 48 * Math.PI * 2, v)); H.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 96, 0.035, 5), rope)); }
      const ridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, W * 0.5, 6, 12), new THREE.MeshStandardMaterial({ color: 0x9c7a40, roughness: 1 })); ridge.rotation.z = Math.PI / 2; ridge.position.y = top + RY - 0.05; H.add(ridge);   // 용마름
      const mochi = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf6f0e4, roughness: 0.9 })); mochi.scale.y = 0.75; mochi.position.set(0, top + RY + 0.25, 0); H.add(mochi);
      // 간판: 처마 아래 문 위
      const sign = board(p.name, p.sub, '#ffd27a', 3.2); sign.position.set(0, top - 0.3, D / 2 + 0.25); H.add(sign);
      // 장독대
      const jar = new THREE.MeshStandardMaterial({ color: 0x5a3220, roughness: 0.3, metalness: 0.1 });
      const plat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 1.6), stone); plat.position.set(-W / 2 - 1.9, 0.15, D / 2 - 0.4); H.add(plat);
      for (const [x, z, r] of [[-0.7, -0.3, 0.42], [0.25, -0.35, 0.36], [-0.25, 0.4, 0.3], [0.75, 0.35, 0.26]]) {
        const j = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), jar); j.scale.y = 1.2; j.position.set(-W / 2 - 1.9 + x, 0.3 + r * 1.15, D / 2 - 0.4 + z); H.add(j);
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.6, 0.08, 14), jar); lid.position.set(j.position.x, j.position.y + r * 1.15, j.position.z); H.add(lid);
      }
    }
    const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.8, 16), stone); mortar.position.set(0, 0.4, 2.0); g.add(mortar);
    const rice = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 8).scale(1, 0.35, 1), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 1 })); rice.position.set(0, 0.8, 2.0); g.add(rice);
    const r1 = rabbit(0xf2efe9), r2 = rabbit(0xe8ddd0);
    r1.scale.setScalar(1.4); r2.scale.setScalar(1.4);
    r1.position.set(-1.55, 0, 2.0); r1.rotation.y = Math.PI / 2; r2.position.set(1.55, 0, 2.0); r2.rotation.y = -Math.PI / 2; g.add(r1, r2);
    for (const lx of [-3.9, 0, 3.9]) addCollider(g, lx, -8.2, 4.3);
    {   // 등불과 쌀가마 (캐릭터 높이)
      const beam = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85 }), glass = new THREE.MeshStandardMaterial({ color: 0xffd99a, emissive: 0xffb84d, emissiveIntensity: 0.6, roughness: 0.4 });
      for (const s of [-1, 1]) {   // 절구 옆 등불 (캐릭터 높이)
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 6), beam); pole.position.set(s * 2.9, 0.8, 2.6); g.add(pole);
        const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.36, 8), glass); lamp.position.set(s * 2.9, 1.75, 2.6); g.add(lamp);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0x9a5a3a })); cap.position.set(s * 2.9, 2.02, 2.6); g.add(cap);
      }
      const sack = new THREE.MeshStandardMaterial({ color: 0xd8c8a2, roughness: 1 });
      for (const [x, z, r] of [[-2.2, 0.9, 0.3], [-2.65, 1.15, 0.26], [-2.4, 1.3, 0.22]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), sack); b.scale.y = 1.25; b.position.set(x, r * 1.1, z); g.add(b); }
    }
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
    const shell = new THREE.Group(); shell.scale.setScalar(2.2); shell.position.z = -0.9; g.add(shell);   // 가게 틀은 크게, 계산대는 캐릭터 높이 그대로
    const back = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 0.2), new THREE.MeshStandardMaterial({ color: 0x55606e, roughness: 0.7, metalness: 0.3 })); back.position.set(0, 1.3, -1.2); shell.add(back);
    for (const s of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.8, 8), wood); pole.position.set(s * 1.6, 1.4, 0.4); shell.add(pole); }
    // 줄무늬 차양
    const stripes = document.createElement('canvas'); stripes.width = 256; stripes.height = 16; const sg = stripes.getContext('2d');
    for (let i = 0; i < 8; i++) { sg.fillStyle = i % 2 ? '#f4f0e6' : '#3d7fd9'; sg.fillRect(i * 32, 0, 32, 16); }
    const stTex = new THREE.CanvasTexture(stripes); stTex.colorSpace = THREE.SRGBColorSpace;
    const awning = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.7), new THREE.MeshStandardMaterial({ map: stTex, side: THREE.DoubleSide, roughness: 0.8 }));
    awning.position.set(0, 2.75, -0.35); awning.rotation.x = -Math.PI / 2 + 0.35; shell.add(awning);
    // 진열: 쓰레받기, 청소기, 망원경
    const tele = new THREE.Group(); tele.position.set(0.9, 1.0, -0.1);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.9, 12), new THREE.MeshStandardMaterial({ color: 0xe8e8ea, metalness: 0.5, roughness: 0.3 })); tube.rotation.z = 0.9; tube.position.y = 0.45; tele.add(tube);
    for (const a of [0, 2.1, 4.2]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 5), wood); leg.position.set(Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12); leg.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); tele.add(leg); }
    g.add(tele);
    const vac = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0x7a5cff, roughness: 0.4 })); vac.position.set(-0.2, 1.25, -0.1); g.add(vac);
    const pan = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.3), new THREE.MeshStandardMaterial({ color: 0xffb347 })); pan.position.set(-1.0, 1.04, 0); g.add(pan);
    const sign = board(p.name, p.sub, '#9fd3ff', 2.6); sign.position.set(0, 2.05, -1.08); shell.add(sign);
    for (const lx of [-1.6, 0, 1.6]) addCollider(g, lx, -1.7, 1.5);
    {   // 디테일: 벽 테두리·지붕, 진열 선반과 상품, 차양 술, 계산대 상판·불빛, 상자
      const trim = new THREE.MeshStandardMaterial({ color: 0x8aa2bd, roughness: 0.5, metalness: 0.4 });
      for (const [w, h, x, y] of [[3.6, 0.14, 0, 2.62], [3.6, 0.14, 0, 0.05], [0.14, 2.7, -1.75, 1.32], [0.14, 2.7, 1.75, 1.32]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.26), trim); b.position.set(x, y, -1.2); shell.add(b); }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.7), trim); cap.position.set(0, 2.72, -1.0); shell.add(cap);
      const goods = [0xffb347, 0x7a5cff, 0x7dffa0, 0xff6b8b, 0x9fd3ff, 0xffe066];
      for (const [y, n] of [[0.75, 5], [1.25, 4]]) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.05, 0.22), wood); shelf.position.set(1.1, y, -1.02); shell.add(shelf);
        const shelf2 = shelf.clone(); shelf2.position.x = -1.1; shell.add(shelf2);
        for (let i = 0; i < n; i++) for (const sx of [-1.1, 1.1]) { const it = new THREE.Mesh(i % 2 ? new THREE.BoxGeometry(0.12, 0.16, 0.12) : new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), new THREE.MeshStandardMaterial({ color: goods[(i + (sx > 0 ? 2 : 0) + y * 2 | 0) % goods.length], roughness: 0.5 })); it.position.set(sx - 0.4 + i * (0.8 / (n - 1)), y + 0.1, -1.0); shell.add(it); }
      }
      for (let i = 0; i < 9; i++) { const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf4f0e6 : 0x3d7fd9 })); tassel.rotation.x = Math.PI; tassel.position.set(-1.6 + i * 0.4, 2.42, 0.42); shell.add(tassel); }
      const top = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.08, 1.0), new THREE.MeshStandardMaterial({ color: 0xa8865f, roughness: 0.6 })); top.position.set(0, 1.03, 0); g.add(top);
      const glow = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.05, 0.02), new THREE.MeshStandardMaterial({ color: 0x9fd3ff, emissive: 0x6fb8ff, emissiveIntensity: 1.2 })); glow.position.set(0, 0.85, 0.46); g.add(glow);
      for (const s of [-1, 1]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.95), new THREE.MeshStandardMaterial({ color: 0x5f4a34 })); leg.position.set(s * 1.62, 0.5, 0); g.add(leg); }
      const crate = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 });
      for (const [x, y, z, sz, r] of [[2.3, 0.3, 0.6, 0.6, 0.2], [2.45, 0.85, 0.6, 0.5, -0.1], [2.9, 0.25, 1.2, 0.5, 0.5]]) { const c = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), crate); c.position.set(x, y, z); c.rotation.y = r; g.add(c); }
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    anim.push(t => { tele.rotation.y = Math.sin(t * 0.4) * 0.6; });
  }
  // ── 스핑크스 토끼 (거대한 바위 토끼, 스핑크스 자세로 엎드려 입을 벌림) ──
  {
    const g = new THREE.Group(); g.position.set(SPHINX.x, groundY(SPHINX.x, SPHINX.z) - 0.3, SPHINX.z); g.rotation.y = Math.PI / 2; g.scale.setScalar(1.8);   // 얼굴이 +x(광장) 쪽, 캐릭터의 약 10배
    const rock = new THREE.MeshStandardMaterial({ color: 0xb4ab9c, roughness: 0.95, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0b0a, roughness: 1 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 12), rock); body.scale.set(1.15, 0.85, 2.0); body.position.set(0, 3.0, -5.5); g.add(body);
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 10), rock); haunch.scale.set(1.35, 0.9, 1.1); haunch.position.set(0, 2.6, -10.5); g.add(haunch);
    const tail = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), rock); tail.position.set(0, 3.4, -13.6); g.add(tail);
    for (const s of [-1, 1]) {   // 앞발 (앞으로 쭉)
      const paw = new THREE.Mesh(new THREE.CapsuleGeometry(1.0, 4.2, 6, 10), rock); paw.rotation.x = Math.PI / 2; paw.position.set(s * 2.4, 0.9, 1.6); g.add(paw);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 8), rock); toe.scale.set(1, 0.7, 1.1); toe.position.set(s * 2.4, 0.8, 4.0); g.add(toe);
    }
    const head = new THREE.Group(); head.position.set(0, 6.6, -0.6); g.add(head);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(3.3, 20, 14), rock); skull.scale.set(1.05, 0.95, 1.0); head.add(skull);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 5.2, 6, 10), rock); ear.position.set(s * 1.4, 4.6, -1.4); ear.rotation.set(-0.45, 0, -s * 0.18); head.add(ear);
      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.4, 4.2, 4, 8), new THREE.MeshStandardMaterial({ color: 0xc9a9a0, roughness: 1 })); inner.position.set(s * 1.4, 4.7, -0.85); inner.rotation.copy(ear.rotation); head.add(inner);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0x9fc9ff, emissiveIntensity: 0 })); eye.position.set(s * 1.55, 0.9, 2.75); head.add(eye); g.userData['eye' + s] = eye;
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), rock); cheek.scale.set(1, 0.85, 0.9); cheek.position.set(s * 1.5, -1.2, 2.3); head.add(cheek);
    }
    // 크게 벌린 입 (터널 입구) + 앞니 두 개가 문기둥
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(1.75, 24), dark); mouth.scale.set(1, 1.25, 1); mouth.position.set(0, -2.0, 3.32); head.add(mouth);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.32, 8, 24), rock); lip.scale.set(1, 1.25, 1); lip.position.set(0, -2.0, 3.2); head.add(lip);
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xf1ece0, roughness: 0.6 });
    for (const s of [-1, 1]) { const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, 0.35), toothMat); tooth.position.set(s * 0.42, -0.55, 3.45); head.add(tooth); }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.4, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc98f8f, roughness: 0.8 })); nose.scale.set(1.3, 0.8, 0.8); nose.position.set(0, 0.25, 3.3); head.add(nose);
    // 수수께끼 석판
    const plate = board('스핑크스 토끼', '하루 한 번 수수께끼', '#d9c7a3', 3.2); plate.position.set(0, 1.0, 6.4); plate.rotation.x = -0.25; g.add(plate);
    const post = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.4, 0.4), rock); post.position.set(0, 0.35, 6.55); g.add(post);
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(g);
    anim.push(t => { head.rotation.z = Math.sin(t * 0.25) * 0.02; for (const s of [-1, 1]) { const e = g.userData['eye' + s]; e.material.emissiveIntensity = places.night ? 1.4 + Math.sin(t * 1.3) * 0.3 : 0; } });
  }
  // ── 크기 비교용 소품: 방앗간 돌담·장승, 마을 길 등불 ──
  {
    const mill = PLACES[0], g = new THREE.Group(); g.position.set(mill.x, groundY(mill.x, mill.z), mill.z); g.rotation.y = Math.atan2(0 - mill.x, 4 - mill.z); scene.add(g);
    const rock = [0x8d8f99, 0x9fa1aa, 0x7c7e88].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
    let n = 0;
    for (const sx of [-1, 1]) for (let z = -1.5; z > -15; z -= 0.75) for (let row = 0; row < 2; row++) {   // 집 양옆 돌담 (높이 약 0.9m)
      const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), rock[n++ % 3]); st.scale.set(1.15, 0.72, 1); st.rotation.set(n, n * 0.7, 0);
      const x = sx * (10.2 + (n % 3) * 0.06); st.position.set(x, 0.26 + row * 0.44, z + (row ? 0.37 : 0)); g.add(st);
    }
    // 장승 한 쌍 (높이 약 2.8m)
    const pine = new THREE.MeshStandardMaterial({ color: 0x9b7653, roughness: 0.9 }), ink = new THREE.MeshStandardMaterial({ color: 0x2a1c14 }), red = new THREE.MeshStandardMaterial({ color: 0xb8432f, roughness: 0.8 });
    for (const sx of [-1, 1]) {
      const j = new THREE.Group(); j.position.set(sx * 5.2, 0, 4.6); j.rotation.y = -sx * 0.25; g.add(j);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.2, 12), pine); pole.position.y = 1.1; j.add(pole);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), pine); head.scale.set(1, 1.2, 0.95); head.position.y = 2.35; j.add(head);
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 0.32, 12), ink); hat.position.y = 2.86; j.add(hat);
      for (const e of [-1, 1]) { const eye = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 6, 14), ink); eye.position.set(e * 0.13, 2.42, 0.31); j.add(eye); }
      const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 16, Math.PI), ink); mouth.rotation.z = Math.PI; mouth.position.set(0, 2.2, 0.31); j.add(mouth);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.1, 0.04), red); band.position.set(0, 1.25, 0.26); j.add(band);
      addCollider(g, sx * 5.2, 4.6, 0.4);
    }
  }
  {   // 시작 광장에서 방앗간·상점으로 가는 길의 등불 (높이 약 2.6m)
    const post = new THREE.MeshStandardMaterial({ color: 0x4f3a2a, roughness: 0.8 }), lit = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb84d, emissiveIntensity: 0.9 });
    for (const [tx, tz] of [[-14, -14], [13, -13]]) for (let k = 1; k <= 3; k++) for (const side of [-1, 1]) {
      const f = k / 4, x = tx * f, z = 4 + (tz - 4) * f, len = Math.hypot(tx, tz - 4), nx = -(tz - 4) / len, nz = tx / len;
      const px = x + nx * side * 2.2, pz = z + nz * side * 2.2, y = groundY(px, pz);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 8), post); p.position.set(px, y + 1.2, pz); scene.add(p);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.05), post); arm.position.set(px, y + 2.35, pz); scene.add(arm);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.34, 8), lit); lamp.position.set(px + 0.22, y + 2.12, pz); scene.add(lamp);
    }
  }
  const places = { update: t => anim.forEach(f => f(t)), night: false };
  return places;
}

export function nearPlace(x, z) { return PLACES.find(p => Math.hypot(x - p.x, z - p.z) < p.r) || null; }
