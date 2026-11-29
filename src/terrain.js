import * as THREE from 'three';
import { MOON_RADIUS, VILLAGES } from './config.js';
import { groundDetailTextures } from './gfx.js';

// 결정적 난수 (모든 사람이 같은 달을 보도록)
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const R = rng(9001);
// 크레이터 목록 [x, z, 반지름, 깊이]
export const CRATERS = [];
for (let i = 0; i < 70; i++) {
  const ang = R() * Math.PI * 2, dist = 18 + R() * 520;
  const rad = 2 + Math.pow(R(), 2.2) * 26;
  CRATERS.push([Math.cos(ang) * dist, Math.sin(ang) * dist, rad, rad * (0.12 + R() * 0.1)]);
}
// 착륙 광장 근처는 평평하게

function hash(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi), b = hash(xi + 1, zi), c = hash(xi, zi + 1), d = hash(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// 크레이터·잔물결 높이 (곡률 제외)
export function localHeight(x, z) {
  let h = (vnoise(x * 0.03, z * 0.03) - 0.5) * 2.2 + (vnoise(x * 0.12, z * 0.12) - 0.5) * 0.5;
  for (const [cx, cz, r, d] of CRATERS) {
    const dx = x - cx, dz = z - cz; const q = Math.sqrt(dx * dx + dz * dz) / r;
    if (q < 1.6) {
      if (q < 1) h -= d * (1 - q * q);           // 우묵한 바닥
      else h += d * 0.35 * Math.sin((q - 1) / 0.6 * Math.PI); // 둥근 테두리
    }
  }
  // 마을 자리는 평평하게
  for (const v of VILLAGES) {
    const sd = Math.hypot(x - v.x, z - v.z), f = v.r * 0.7;
    if (sd < f * 2) { const k = Math.max(0, 1 - Math.max(0, sd - f) / f); h *= 1 - k; }
  }
  return h;
}
// 둥근 달 표면처럼 멀어질수록 내려감
export function curveDrop(x, z) { return (x * x + z * z) / (2 * MOON_RADIUS); }
export function groundY(x, z) { return localHeight(x, z) - curveDrop(x, z); }

export function buildGround() {
  const size = 1300, seg = 260;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, col = [];
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundY(x, z));
    const g = 0.46 + (vnoise(x * 0.07 + 40, z * 0.07) - 0.5) * 0.16 + (hash(x, z) - 0.5) * 0.04;
    c.setRGB(g, g * 0.985, g * 0.96); col.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  // 모래 결 타일: 약 12m마다 반복
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 110, uv.getY(i) * 110);
  const det = groundDetailTextures();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97, metalness: 0, map: det.color, normalMap: det.normal, normalScale: new THREE.Vector2(1.1, 1.1), envMapIntensity: 0.15 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildRocks() {
  const r = rng(77), n = 260;
  const geo = new THREE.IcosahedronGeometry(1, 1); { const p = geo.attributes.position, r2 = rng(5); for (let i = 0; i < p.count; i++) { const k = 0.8 + r2() * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } geo.computeVertexNormals(); }
  const mat = new THREE.MeshStandardMaterial({ color: 0x8d8a85, roughness: 0.95, flatShading: true, envMapIntensity: 0.2 });
  const inst = new THREE.InstancedMesh(geo, mat, n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = 10 + r() * 300, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.12 + Math.pow(r(), 3) * 1.4;
    if (VILLAGES.some(v => Math.hypot(x - v.x, z - v.z) < v.r)) { m.makeScale(0, 0, 0); inst.setMatrixAt(i, m); continue; }   // 마을 안에는 바위를 두지 않음
    e.set(r() * 3, r() * 3, r() * 3); q.setFromEuler(e);
    m.compose(new THREE.Vector3(x, groundY(x, z) + s * 0.3, z), q, new THREE.Vector3(s, s * (0.5 + r() * 0.5), s));
    inst.setMatrixAt(i, m);
  }
  inst.castShadow = true; inst.receiveShadow = true;
  return inst;
}

// 발자국: 최근 300개만 남김
export class Footprints {
  constructor(scene) {
    const geo = new THREE.CircleGeometry(0.11, 10); geo.rotateX(-Math.PI / 2); geo.scale(1, 1, 1.7);
    const mat = new THREE.MeshBasicMaterial({ color: 0x2c2b29, transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.n = 300; this.i = 0;
    this.mesh = new THREE.InstancedMesh(geo, mat, this.n);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  add(x, z, yaw) {
    this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.m.compose(new THREE.Vector3(x, groundY(x, z) + 0.02, z), this.q, new THREE.Vector3(1, 1, 1));
    this.mesh.setMatrixAt(this.i % this.n, this.m);
    this.i++; this.mesh.count = Math.min(this.i, this.n);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
