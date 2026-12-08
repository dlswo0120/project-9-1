import * as THREE from 'three';
import { groundY } from './terrain.js';
import { COLLIDERS } from './buildings.js';

// 달에 거꾸로 박힌 외계인의 파손된 우주선 (숨은 볼거리). 동쪽 마을 남동쪽
export const UFO = { x: 26, z: 46, r: 9 };
const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.75, ...o });

export function buildUfo(scene) {
  const g = new THREE.Group(), y0 = groundY(UFO.x, UFO.z); g.position.set(UFO.x, y0, UFO.z); scene.add(g);
  // 충돌로 패인 그을린 구덩이와 튀어 오른 흙
  const scorch = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshBasicMaterial({ color: 0x1a1a20, transparent: true, opacity: 0.55, depthWrite: false }));
  scorch.rotation.x = -Math.PI / 2; scorch.position.y = 0.04; scorch.scale.set(1.35, 1, 1); g.add(scorch);
  const rock = new THREE.MeshStandardMaterial({ color: 0x8d8f99, roughness: 1, flatShading: true });
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = 6.5 + Math.random() * 2.5, s = 0.4 + Math.random() * 0.9; const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rock); r.position.set(Math.cos(a) * d * 1.3, s * 0.3, Math.sin(a) * d); r.rotation.set(i, i * 2, 0); g.add(r); }
  // 비스듬히 박힌 원반
  const ship = new THREE.Group(); ship.position.set(0, 1.4, 0); ship.rotation.set(0.42, 0.6, -0.18); g.add(ship);
  const hull = M(0xa9b2c2), dark = M(0x3a4052, { roughness: 0.6 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(5.2, 48, 16), hull); disc.scale.y = 0.22; ship.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5.1, 0.32, 12, 64), dark); rim.rotation.x = Math.PI / 2; ship.add(rim);
  const belly = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.4, 0.7, 40), dark); belly.position.y = -0.75; ship.add(belly);
  // 깨진 유리 돔 (일부만 남음)
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 16, 0, Math.PI * 1.35, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9fffd0, transparent: true, opacity: 0.28, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }));
  dome.position.y = 0.9; dome.rotation.y = 0.8; ship.add(dome);
  for (let i = 0; i < 7; i++) { const sh = new THREE.Mesh(new THREE.TetrahedronGeometry(0.25 + Math.random() * 0.3, 0), new THREE.MeshPhysicalMaterial({ color: 0x9fffd0, transparent: true, opacity: 0.4, roughness: 0.05 })); sh.position.set(-3 + Math.random() * 3, 0.15, 3 + Math.random() * 2.5); sh.rotation.set(i, i, i); g.add(sh); }   // 흩어진 유리 조각
  // 빈 조종석과 작은 조종간
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.5, 6, 12), M(0x2f7a5a, { metalness: 0.2, roughness: 0.6 })); seat.position.set(0, 1.1, -0.3); ship.add(seat);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), dark); stick.position.set(0, 1.0, 0.7); stick.rotation.x = 0.5; ship.add(stick);
  // 둘레 불빛: 몇 개는 깜빡, 몇 개는 꺼짐
  const lights = [];
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, broken = i % 4 === 1; const l = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshStandardMaterial({ color: broken ? 0x333333 : 0x7dffb0, emissive: broken ? 0x000000 : 0x37ff8a, emissiveIntensity: 1.4 })); l.position.set(Math.cos(a) * 5.05, 0.2, Math.sin(a) * 5.05); ship.add(l); if (!broken) lights.push(l); }
  // 떨어져 나간 날개 조각과 안테나
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 1.2), hull); panel.position.set(6.2, 0.35, -2.5); panel.rotation.set(0.3, 0.9, 0.5); g.add(panel);
  const ant = new THREE.Group(); ant.position.set(-6, 0, 1.5); ant.rotation.z = 0.7; g.add(ant);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), dark); pole.position.y = 1.1; ant.add(pole);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), new THREE.MeshStandardMaterial({ color: 0xff6b6b, emissive: 0xff3b3b, emissiveIntensity: 1.2 })); tip.position.y = 2.25; ant.add(tip);
  // 북쪽으로 이어진 작은 세 발가락 발자국 (외계인은 어디로?)
  const printM = new THREE.MeshBasicMaterial({ color: 0x202027, transparent: true, opacity: 0.6, depthWrite: false });
  for (let i = 0; i < 12; i++) { const fp = new THREE.Group(); const z = -7 - i * 1.3, x = -1.5 + (i % 2 ? 0.45 : -0.45) - i * 0.25; for (const t of [-0.12, 0, 0.12]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.07, 8), printM); d.rotation.x = -Math.PI / 2; d.position.set(t, 0, -0.18 + Math.abs(t) * 0.6); fp.add(d); } const heel = new THREE.Mesh(new THREE.CircleGeometry(0.11, 10), printM); heel.rotation.x = -Math.PI / 2; fp.add(heel); fp.position.set(x, groundY(UFO.x + x, UFO.z + z) - y0 + 0.03, z); g.add(fp); }
  g.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.castShadow = true; o.receiveShadow = true; } });
  COLLIDERS.push([UFO.x, UFO.z, 5.6]);
  // 연기처럼 피어오르는 희미한 초록 빛
  const glow = new THREE.PointLight(0x5dffa0, 3, 14); glow.position.set(0, 2.5, 0); g.add(glow);
  return { update: t => { lights.forEach((l, i) => { l.material.emissiveIntensity = (Math.sin(t * 6 + i * 1.7) > 0.3 ? 1.6 : 0.15) * (i % 3 === 0 && Math.sin(t * 13 + i) > 0.6 ? 0.2 : 1); }); tip.material.emissiveIntensity = Math.sin(t * 2) > 0 ? 1.4 : 0.1; glow.intensity = 2.4 + Math.sin(t * 3.1) * 0.8 + (Math.random() < 0.03 ? 2 : 0); } };
}
