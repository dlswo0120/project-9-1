import * as THREE from 'three';
import { eclDir } from './sky.js';

// 하늘의 별자리: 실제 별 위치(J2000 적경·적위)로 그린 선이 하나씩 떠올랐다 사라짐
// 별: [적경(시), 적위(도)], 선: 별 번호 쌍
const LIST = [
  { name: '오리온자리', s: [[5.919, 7.41], [5.418, 6.35], [5.679, -1.94], [5.604, -1.20], [5.533, -0.30], [5.796, -9.67], [5.242, -8.20], [5.585, 9.93]], l: [[7, 0], [7, 1], [0, 2], [1, 4], [4, 3], [3, 2], [2, 5], [4, 6]] },
  { name: '북두칠성 (큰곰자리)', s: [[11.062, 61.75], [11.031, 56.38], [11.897, 53.69], [12.257, 57.03], [12.900, 55.96], [13.399, 54.93], [13.792, 49.31]], l: [[6, 5], [5, 4], [4, 3], [3, 2], [2, 1], [1, 0], [0, 3]] },
  { name: '카시오페이아자리', s: [[0.153, 59.15], [0.675, 56.54], [0.945, 60.72], [1.430, 60.24], [1.907, 63.67]], l: [[0, 1], [1, 2], [2, 3], [3, 4]] },
  { name: '백조자리', s: [[20.690, 45.28], [20.370, 40.26], [19.512, 27.96], [20.770, 33.97], [19.750, 45.13]], l: [[0, 1], [1, 2], [3, 1], [1, 4]] },
  { name: '거문고자리', s: [[18.616, 38.78], [18.739, 39.67], [18.746, 37.61], [18.835, 33.36], [18.982, 32.69], [18.908, 36.90]], l: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 2]] },
  { name: '사자자리', s: [[10.140, 11.97], [10.122, 16.76], [10.333, 19.84], [10.278, 23.42], [9.879, 26.01], [9.764, 23.77], [11.235, 20.52], [11.818, 14.57], [11.237, 15.43]], l: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [6, 7], [7, 8], [8, 0], [6, 8]] },
  { name: '전갈자리', s: [[16.091, -19.81], [16.006, -22.62], [15.981, -26.11], [16.353, -25.59], [16.490, -26.43], [16.598, -28.22], [16.836, -34.29], [16.865, -38.05], [16.909, -42.36], [17.203, -43.24], [17.622, -43.00], [17.793, -40.13], [17.708, -39.03], [17.560, -37.10]], l: [[0, 1], [1, 2], [1, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12], [12, 13]] },
  { name: '남십자자리', s: [[12.443, -63.10], [12.795, -59.69], [12.519, -57.11], [12.252, -58.75]], l: [[0, 2], [1, 3]] },
];
const E = 23.4392911 * Math.PI / 180, R = 1480;
function ecl([ra, dec]) {   // 적도좌표 → 황도좌표(도)
  const a = ra * 15 * Math.PI / 180, d = dec * Math.PI / 180;
  const x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
  const y2 = y * Math.cos(E) + z * Math.sin(E), z2 = -y * Math.sin(E) + z * Math.cos(E);
  return [Math.atan2(y2, x) * 180 / Math.PI, Math.asin(z2) * 180 / Math.PI];
}
function label(text) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96;
  g.font = '600 40px system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 8; g.fillStyle = '#cfe6ff'; g.fillText(text, 256, 48);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false }));
  sp.scale.set(170, 32, 1); return sp;
}
const PERIOD = 14;   // 한 별자리: 떠오름 3초 · 머묾 7초 · 사라짐 3초 · 쉼 1초

export class Constellations {
  constructor(root) {
    this.items = LIST.map(c => {
      const pts = c.s.map(s => eclDir(...ecl(s)).multiplyScalar(R));
      const lg = new THREE.BufferGeometry().setFromPoints(c.l.flatMap(([a, b]) => [pts[a], pts[b]]));
      const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0, depthWrite: false }));
      const sg = new THREE.BufferGeometry().setFromPoints(pts);
      const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false }));
      const mid = pts.reduce((v, p) => v.add(p), new THREE.Vector3()).divideScalar(pts.length).normalize().multiplyScalar(R);
      const lab = label(c.name); lab.position.copy(mid).add(new THREE.Vector3(0, -60, 0));
      for (const o of [lines, stars, lab]) { o.renderOrder = 2; o.frustumCulled = false; root.add(o); }
      return { lines, stars, lab };
    });
    this.order = this.items.map((_, i) => i);
  }
  // 두 별자리가 엇갈려 나타났다 사라짐 (같은 때 최대 2개)
  update(t) {
    const n = this.items.length;
    this.items.forEach((it, i) => {
      const k = ((t / PERIOD) - i * (n > 1 ? 0.5 : 0)) % (n / 2), ph = k >= 0 && k < 1 ? k * PERIOD : -1;
      const a = ph < 0 ? 0 : ph < 3 ? ph / 3 : ph < 10 ? 1 : ph < 13 ? (13 - ph) / 3 : 0;
      const tw = a * (0.85 + Math.sin(t * 2.3 + i) * 0.15);   // 살짝 반짝임
      it.lines.material.opacity = 0.42 * tw; it.stars.material.opacity = tw; it.lab.material.opacity = 0.85 * a;
      it.lines.visible = it.stars.visible = it.lab.visible = a > 0.001;
    });
  }
}
