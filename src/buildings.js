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
    const shell = new THREE.Group(); shell.scale.setScalar(2.5); shell.position.z = -3.6; g.add(shell);   // 집은 크게, 떡 찧는 자리는 캐릭터 높이 그대로
    const hut = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0xd9cdb6, roughness: 0.95 })); hut.position.set(0, 1.2, -1.6); shell.add(hut);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 14), new THREE.MeshStandardMaterial({ color: 0x9a5a3a, roughness: 0.8 })); roof.position.set(0, 3.2, -1.6); shell.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), new THREE.MeshStandardMaterial({ color: 0x3b2c20 })); door.position.set(0, 0.75, 0.62); shell.add(door);
    const mortar = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.55, 0.8, 16), stone); mortar.position.set(0, 0.4, 2.0); g.add(mortar);
    const rice = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 8).scale(1, 0.35, 1), new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 1 })); rice.position.set(0, 0.8, 2.0); g.add(rice);
    const r1 = rabbit(0xf2efe9), r2 = rabbit(0xe8ddd0);
    r1.scale.setScalar(1.4); r2.scale.setScalar(1.4);
    r1.position.set(-1.55, 0, 2.0); r1.rotation.y = Math.PI / 2; r2.position.set(1.55, 0, 2.0); r2.rotation.y = -Math.PI / 2; g.add(r1, r2);
    const sign = board(p.name, p.sub, '#ffd27a', 3.2); sign.position.set(0, 2.55, 0.66); shell.add(sign);
    addCollider(g, 0, -7.6, 5.8);
    {   // 디테일: 돌 받침, 나무 띠, 둥근 창, 문틀, 지붕 테두리와 꼭대기 떡, 등불, 쌀가마
      const beam = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.85 }), glass = new THREE.MeshStandardMaterial({ color: 0xffd99a, emissive: 0xffb84d, emissiveIntensity: 0.6, roughness: 0.4 });
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.6, 0.3, 14), stone); base.position.set(0, 0.15, -1.6); shell.add(base);
      for (const y of [0.95, 2.3]) { const band = new THREE.Mesh(new THREE.TorusGeometry(2.27 - y * 0.04, 0.06, 6, 28), beam); band.rotation.x = Math.PI / 2; band.position.set(0, y, -1.6); shell.add(band); }
      for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; if (Math.abs(a) < 0.3) continue; const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.3, 0.08), beam); post.position.set(Math.sin(a) * 2.3, 1.2, -1.6 + Math.cos(a) * 2.3); post.rotation.y = a; shell.add(post); }
      for (const s of [-1, 1]) {
        const a = s * 0.75, wx = Math.sin(a) * 2.27, wz = -1.6 + Math.cos(a) * 2.27;
        const win = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), glass); win.position.set(wx, 1.55, wz); win.rotation.y = a; shell.add(win);
        const fr = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 20), beam); fr.position.set(wx, 1.55, wz); fr.rotation.y = a; shell.add(fr);
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.03), beam); cross.position.set(wx, 1.55, wz + 0.01); cross.rotation.y = a; shell.add(cross);
      }
      for (const [w, h, x, y] of [[0.12, 1.65, -0.5, 0.82], [0.12, 1.65, 0.5, 0.82], [1.12, 0.12, 0, 1.6]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), beam); f.position.set(x, y, 0.66); shell.add(f); }
      const eave = new THREE.Mesh(new THREE.TorusGeometry(2.75, 0.07, 6, 30), beam); eave.rotation.x = Math.PI / 2; eave.position.set(0, 2.42, -1.6); shell.add(eave);
      const mochi = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), new THREE.MeshStandardMaterial({ color: 0xf6f0e4, roughness: 0.9 })); mochi.scale.y = 0.75; mochi.position.set(0, 4.05, -1.6); shell.add(mochi);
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
  const places = { update: t => anim.forEach(f => f(t)), night: false };
  return places;
}

export function nearPlace(x, z) { return PLACES.find(p => Math.hypot(x - p.x, z - p.z) < p.r) || null; }
