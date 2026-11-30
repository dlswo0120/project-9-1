import * as THREE from 'three';
import { VILLAGES } from './config.js';
import { groundY } from './terrain.js';

function signTexture(title, sub, color, locked) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d');
  g.fillStyle = '#2b2722'; g.fillRect(0, 0, 512, 256);
  g.strokeStyle = color; g.lineWidth = 10; g.strokeRect(10, 10, 492, 236);
  g.fillStyle = '#f3ead8'; g.textAlign = 'center';
  g.font = 'bold 64px system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; g.fillText(title, 256, 100);
  g.font = '34px system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; g.fillStyle = '#cfc5b0'; g.fillText(sub, 256, 152);
  if (locked) { g.fillStyle = color; g.font = 'bold 34px system-ui, sans-serif'; g.fillText(locked === true ? '🔒 준비 중' : locked, 256, 212); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// 마을마다 표지판과 경계 말뚝 (아직 안 만든 마을은 '준비 중')
export function buildVillageMarkers(scene) {
  const wood = new THREE.MeshStandardMaterial({ color: 0x6d5a45, roughness: 0.9 });
  for (const v of VILLAGES) {
    const g = new THREE.Group();
    // 표지판: 마을 가장자리 중 착륙 광장 쪽을 향해 세움
    const toSpawn = Math.atan2(0 - v.x, 0 - v.z);
    // 동쪽 마을 표지판은 처음 시점을 가리지 않게 착륙 광장 오른쪽 앞에 세움
    const sx = v.open ? v.x + 9 : v.x + Math.sin(toSpawn) * (v.r - 2), sz = v.open ? v.z - 5 : v.z + Math.cos(toSpawn) * (v.r - 2);
    const sign = new THREE.Group(); sign.position.set(sx, groundY(sx, sz), sz); sign.rotation.y = v.open ? Math.atan2(0 - sx, 4 - sz) : toSpawn;
    for (const dx of [-1.3, 1.3]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.4, 8), wood); p.position.set(dx, 1.2, 0); sign.add(p); }
    const board = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshStandardMaterial({ map: signTexture(v.name, v.sub, v.color, v.key === 'west' ? '입장: 청소기 + 곡괭이' : !v.open), roughness: 0.8, side: THREE.DoubleSide }));
    board.position.y = 1.9; sign.add(board);
    sign.traverse(o => { if (o.isMesh) o.castShadow = true; });
    g.add(sign);
    // 경계 말뚝
    const n = 28, post = new THREE.CylinderGeometry(0.06, 0.06, 0.6, 6), cap = new THREE.SphereGeometry(0.09, 8, 6);
    const capMat = new THREE.MeshStandardMaterial({ color: v.color, emissive: v.color, emissiveIntensity: v.open ? 0.6 : 1.4 });
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, x = v.x + Math.cos(a) * v.r, z = v.z + Math.sin(a) * v.r, y = groundY(x, z);
      const p = new THREE.Mesh(post, wood); p.position.set(x, y + 0.3, z); g.add(p);
      const c = new THREE.Mesh(cap, capMat); c.position.set(x, y + 0.64, z); g.add(c);
    }
    scene.add(g);
  }
}

// 지금 어느 마을 안인지, 아니면 가장 가까운 마을 기준으로 어디쯤인지
export function whereAmI(x, z) {
  let best = null, bd = 1e9;
  for (const v of VILLAGES) { const d = Math.hypot(x - v.x, z - v.z); if (d < bd) { bd = d; best = v; } }
  if (bd < best.r) return best.key === 'east' && bd < 12 ? '동쪽 마을 · 착륙 광장' : best.name;
  const a = Math.atan2(x - best.x, -(z - best.z)) * 180 / Math.PI;
  const dirs = ['북', '북동', '동', '남동', '남', '남서', '서', '북서'];
  return `${best.name}에서 ${dirs[Math.round(((a + 360) % 360) / 45) % 8]}쪽 ${Math.round(bd - best.r)}m`;
}
