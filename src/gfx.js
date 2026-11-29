import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// 그래픽 단계: 높음 / 보통 / 낮음
export const QUALITY = {
  high: { label: '높음', pr: 2, bloom: 0.6, bloomRes: 1, shadow: 4096, shadowOn: true, radius: 3 },
  mid: { label: '보통', pr: 1.5, bloom: 0.45, bloomRes: 0.5, shadow: 2048, shadowOn: true, radius: 2 },
  low: { label: '낮음', pr: 1, bloom: 0, bloomRes: 0.5, shadow: 1024, shadowOn: false, radius: 1 },
};
const KEY = 'p91_quality';
export function savedQuality(isTouch) {
  let q = null; try { q = localStorage.getItem(KEY); } catch { /* 저장 불가 */ }
  return QUALITY[q] ? q : (isTouch ? 'mid' : 'high');
}
export function storeQuality(q) { try { localStorage.setItem(KEY, q); } catch { /* 저장 불가 */ } }

// 헬멧 유리·금속이 비칠 우주 환경 (바깥 파일 없이 만든 아주 단순한 하늘)
export function makeEnvironment(renderer) {
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 vP; void main(){ vP=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec3 vP; void main(){ float h=vP.y; vec3 top=vec3(0.02,0.025,0.05); vec3 ground=vec3(0.35,0.34,0.33); gl_FragColor=vec4(mix(ground*0.6, top, smoothstep(-0.05,0.12,h)),1.0);}',
  }));
  env.add(sky);
  const glow = (color, pos, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(s, 16, 8), new THREE.MeshBasicMaterial({ color })); m.position.copy(pos); env.add(m); };
  glow(new THREE.Color(6, 5.6, 5), new THREE.Vector3(30, 25, -10), 4);    // 해
  glow(new THREE.Color(0.5, 0.8, 1.6), new THREE.Vector3(0, 20, -40), 6); // 지구
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.02).texture; pm.dispose();
  return tex;
}

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.55, 1.0);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.enabled = true; this.res = 1;
  }
  apply(q) {
    this.enabled = q.bloom > 0; this.bloom.strength = q.bloom; this.res = q.bloomRes;
    this.resize();
  }
  resize() {
    const pr = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(pr); this.composer.setSize(innerWidth, innerHeight);
    this.bloom.setSize(innerWidth * pr * this.res, innerHeight * pr * this.res);
  }
  render(scene, camera) { if (this.enabled) this.composer.render(); else this.renderer.render(scene, camera); }
}

// 달 모래 결: 작은 구멍과 잔물결 높이로 노멀맵·색 무늬를 만듦 (반복 타일)
export function groundDetailTextures() {
  const N = 512, h = new Float32Array(N * N);
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const wrap = i => (i + N) % N;
  // 잔물결 (여러 크기의 부드러운 노이즈)
  for (const [cell, amp] of [[64, 1], [32, 0.5], [16, 0.28], [8, 0.14], [4, 0.07]]) {
    const g = N / cell, grid = []; for (let i = 0; i < g * g; i++) grid.push(rnd());
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const gx = x / cell, gy = y / cell, x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const v = (a, b) => grid[(b % g) * g + (a % g)];
      const top = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * sx, bot = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * sx;
      h[y * N + x] += (top + (bot - top) * sy) * amp;
    }
  }
  // 작은 구멍들
  for (let k = 0; k < 90; k++) {
    const cx = rnd() * N, cy = rnd() * N, r = 3 + Math.pow(rnd(), 2) * 26, d = r * 0.035;
    for (let y = -r * 1.5; y <= r * 1.5; y++) for (let x = -r * 1.5; x <= r * 1.5; x++) {
      const q = Math.hypot(x, y) / r; const i = wrap(Math.round(cy + y)) * N + wrap(Math.round(cx + x));
      if (q < 1) h[i] -= d * (1 - q * q); else if (q < 1.5) h[i] += d * 0.3 * Math.sin((q - 1) * 2 * Math.PI);
    }
  }
  const nCv = document.createElement('canvas'), cCv = document.createElement('canvas'); nCv.width = nCv.height = cCv.width = cCv.height = N;
  const nImg = nCv.getContext('2d').createImageData(N, N), cImg = cCv.getContext('2d').createImageData(N, N);
  const S = 2.2;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    const dx = (h[y * N + wrap(x + 1)] - h[y * N + wrap(x - 1)]) * S, dy = (h[wrap(y + 1) * N + x] - h[wrap(y - 1) * N + x]) * S;
    const l = Math.hypot(dx, dy, 1);
    nImg.data[i * 4] = (-dx / l * 0.5 + 0.5) * 255; nImg.data[i * 4 + 1] = (dy / l * 0.5 + 0.5) * 255; nImg.data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; nImg.data[i * 4 + 3] = 255;
    const g = 222 + (h[i] - 0.95) * 32 + (rnd() - 0.5) * 26;
    cImg.data[i * 4] = cImg.data[i * 4 + 1] = cImg.data[i * 4 + 2] = Math.max(150, Math.min(255, g)); cImg.data[i * 4 + 3] = 255;
  }
  nCv.getContext('2d').putImageData(nImg, 0, 0); cCv.getContext('2d').putImageData(cImg, 0, 0);
  const normal = new THREE.CanvasTexture(nCv), color = new THREE.CanvasTexture(cCv);
  for (const t of [normal, color]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  color.colorSpace = THREE.SRGBColorSpace;
  return { normal, color };
}
