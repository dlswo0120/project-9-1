import * as THREE from 'three';
import { groundY } from './terrain.js';
import { board, addCollider } from './buildings.js';

// 서쪽 마을 달빛 카지노 건물 (광산 옆). 게임 판정은 서버(p91_casino)
export const CASINO_POS = { x: -146, z: 21 };
export function buildCasino(scene) {
  const g = new THREE.Group(), x = CASINO_POS.x, z = CASINO_POS.z; g.position.set(x, groundY(x, z), z);
  g.rotation.y = Math.atan2(-140 - x, 0 - z);   // 정문이 광산 가운데를 봄
  const M = (c, e = 0, i = 0) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, roughness: 0.5, metalness: 0.3 });
  const sh = new THREE.Group(); sh.scale.setScalar(1.5); g.add(sh);   // 건물은 1.5배, 슬롯머신은 캐릭터 높이 그대로
  const body = new THREE.Mesh(new THREE.BoxGeometry(9, 4, 6), M(0x2a2140)); body.position.y = 2; sh.add(body);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0x3a2f5a, 0x5b3fa8, 0.35)); dome.position.y = 4; sh.add(dome);
  const moon = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.22, 10, 24, Math.PI * 1.3), M(0xffe3a6, 0xffd27a, 1.6)); moon.position.set(0, 7.9, 0); moon.rotation.z = 0.6; sh.add(moon);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.6), M(0x0d0a18, 0xff4fc3, 0.25)); door.position.set(0, 1.3, 3.01); sh.add(door);
  const sign = board('달빛 카지노', '홀짝 · 슬롯머신', '#ffd27a', 3.2); sign.position.set(0, 3.4, 3.1); sh.add(sign);
  // 디테일: 벽 띠, 창, 기둥, 레드카펫
  const gold = M(0xd9b45a, 0x7a5a10, 0.3);
  for (const y of [0.15, 3.95]) { const b = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.18, 6.2), gold); b.position.y = y; sh.add(b); }
  for (const s of [-1, 1]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.8, 12), gold); col.position.set(s * 1.4, 1.9, 3.15); sh.add(col);
    for (const x of [2.6, 3.8]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.2), M(0x1a1030, 0xb04fff, 0.5)); w.position.set(s * x, 2.0, 3.02); sh.add(w); }
  }
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4), M(0x9a1f2f)); carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.02, 5); sh.add(carpet);
  // 반짝이는 전구 줄
  const bulbs = [];
  for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd27a })); b.position.set(-4.3 + i * (8.6 / 17), 4.05, 3.05); sh.add(b); bulbs.push(b); }
  // 문 옆 슬롯머신 하나
  const slot = new THREE.Group(); slot.position.set(4.2, 0, 5.4);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1, 1.8, 0.7), M(0xa8402e)); cab.position.y = 0.9; slot.add(cab);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.35), M(0xffffff, 0xfff1c0, 0.8)); scr.position.set(0, 1.25, 0.36); slot.add(scr);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), M(0xcccccc)); lever.position.set(0.58, 1.3, 0); slot.add(lever);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M(0xff3b3b, 0xff3b3b, 0.6)); knob.position.set(0.58, 1.68, 0); slot.add(knob);
  g.add(slot);
  g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(g);
  for (const lx of [-4.4, 0, 4.4]) addCollider(g, lx, 0, 3.6);
  return { update: t => bulbs.forEach((b, i) => b.material.color.setHex(((i + Math.floor(t * 4)) % 3) ? 0xffd27a : 0xff4fc3)) };
}
