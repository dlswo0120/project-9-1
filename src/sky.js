import * as THREE from 'three';
import * as Astronomy from 'astronomy-engine';
import { rng } from './terrain.js';
import { EARTH_SCALE } from './config.js';

const SKY_R = 1600;          // 별·행성이 붙는 하늘 구 반지름
const EARTH_DIST = 900;
const D2R = Math.PI / 180;

// 황도 좌표(경도, 위도) -> 황도 기준 단위벡터 (Y = 황도 북극)
export function eclDir(lonDeg, latDeg) {
  const lo = lonDeg * D2R, la = latDeg * D2R;
  return new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
}
function eclOf(body, date) {
  const v = body === 'Moon' ? Astronomy.GeoMoon(date) : Astronomy.GeoVector(body, date, true);
  const e = Astronomy.Ecliptic(v);
  return { lon: e.elon, lat: e.elat, au: Math.hypot(v.x, v.y, v.z) };
}

// 아주 대충 그린 대륙 (경도, 위도) - 하찮은 손그림 지구
const CONTINENTS = [
  [[-168, 66], [-140, 70], [-95, 72], [-80, 62], [-60, 55], [-66, 45], [-80, 25], [-97, 18], [-105, 22], [-117, 32], [-125, 48], [-140, 60], [-160, 58]], // 북미
  [[-80, 10], [-60, 8], [-35, -7], [-40, -22], [-58, -38], [-70, -55], [-75, -45], [-72, -18], [-81, -5]], // 남미
  [[-10, 36], [0, 44], [-5, 48], [5, 52], [10, 58], [25, 70], [60, 72], [100, 76], [140, 72], [170, 66], [160, 58], [140, 52], [135, 42], [127, 38], [121, 30], [110, 20], [100, 10], [80, 8], [72, 20], [58, 25], [48, 30], [35, 36], [28, 41], [20, 40], [12, 44], [3, 42]], // 유라시아
  [[-17, 21], [-10, 32], [10, 37], [32, 31], [43, 12], [51, 11], [40, -15], [32, -28], [20, -35], [12, -18], [10, 3], [-8, 5], [-16, 12]], // 아프리카
  [[114, -22], [122, -18], [131, -12], [142, -11], [153, -25], [150, -37], [140, -38], [130, -32], [116, -34]], // 호주
  [[-180, -70], [180, -70], [180, -90], [-180, -90]], // 남극
  [[-55, 60], [-25, 70], [-20, 80], [-60, 82], [-72, 77]], // 그린란드
  [[126, 34.5], [129.5, 35.2], [129.4, 38], [128, 38.5], [126.3, 37.8], [126.2, 36]], // 한반도
  [[130, 31], [136, 34], [141, 41], [142, 45], [139, 38], [132, 34]], // 일본
  [[96, 5], [105, -6], [120, -9], [141, -6], [151, -10], [140, -2], [118, 6]], // 동남아 섬들
];

function earthTexture() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#2a5fa8'); grd.addColorStop(0.5, '#2f73c4'); grd.addColorStop(1, '#2a5fa8');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const px = (lon, lat) => [(lon + 180) / 360 * W, (90 - lat) / 180 * H];
  CONTINENTS.forEach((poly, i) => {
    g.beginPath(); poly.forEach(([lo, la], k) => { const [x, y] = px(lo, la); k ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath();
    g.fillStyle = i === 5 || i === 6 ? '#eef3f7' : (i === 3 ? '#c9a86a' : '#5f9e55'); g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke();
  });
  // 한반도 반짝이 (밤에 보이는 내 집)
  const [kx, ky] = px(127.5, 36.5); g.fillStyle = '#ffe98a'; g.beginPath(); g.arc(kx, ky, 3, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function cloudTexture() {
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'); const r = rng(5);
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = H * (0.12 + r() * 0.76), rx = 6 + r() * 30, ry = 3 + r() * 8;
    g.fillStyle = `rgba(255,255,255,${0.12 + r() * 0.3})`; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function glowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, inner); grd.addColorStop(0.25, inner); grd.addColorStop(1, outer);
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); return t;
}

function starField() {
  const r = rng(42), n = 4200, pos = [], col = [], size = [];
  const c = new THREE.Color();
  // 일반 별
  for (let i = 0; i < n; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos.push(s * Math.cos(th) * SKY_R, u * SKY_R, s * Math.sin(th) * SKY_R);
    const k = r(); c.setHSL(k < 0.15 ? 0.6 : k > 0.9 ? 0.08 : 0.12, 0.5, 0.85); col.push(c.r, c.g, c.b);
    size.push(Math.pow(r(), 6) * 9 + 1.2);
  }
  // 은하수: 은하 북극(황도 경도 180, 위도 30) 둘레의 띠, 은하 중심(266.8, -5.5) 쪽이 진함
  const pole = eclDir(180.0, 29.8).normalize(), center = eclDir(266.8, -5.5).normalize();
  const side = new THREE.Vector3().crossVectors(pole, center).normalize();
  for (let i = 0; i < 9000; i++) {
    let a = (r() * 2 - 1) * Math.PI; if (r() < 0.45) a *= 0.35;
    const spread = (r() + r() + r() - 1.5) * (0.16 + 0.1 * Math.cos(a) ** 2);
    const v = center.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).addScaledVector(pole, spread).normalize().multiplyScalar(SKY_R);
    pos.push(v.x, v.y, v.z);
    c.setHSL(0.6 + r() * 0.15, 0.35, 0.55 + r() * 0.3); col.push(c.r, c.g, c.b); size.push(0.8 + r() * 1.6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const phase = []; for (let i = 0; i < size.length; i++) phase.push(r() * 6.28); geo.setAttribute('phase', new THREE.Float32BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, vertexColors: true,
    vertexShader: `attribute float size; attribute float phase; varying vec3 vC; varying float vA; uniform float uTime; uniform float uPx;
      void main(){ vC=color*(1.0+max(0.0,size-5.5)*0.12); vA=0.75+0.25*sin(uTime*1.7+phase); vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=size*uPx; }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(vC, a*vA); }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = -10;
  return pts;
}

const PLANETS = [
  ['Mercury', 0xd8c9b0, 4], ['Venus', 0xfff4d8, 8], ['Mars', 0xff8a5c, 5], ['Jupiter', 0xffe2b8, 7],
  ['Saturn', 0xf3dc9a, 6], ['Uranus', 0xb8f0f0, 4], ['Neptune', 0x8fb0ff, 3.5],
];

export class Sky {
  constructor(scene) {
    this.root = new THREE.Group(); scene.add(this.root);       // 황도 기준 틀 (매 프레임 회전)
    this.stars = starField(); this.root.add(this.stars);
    // 태양
    this.sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,250,235,1)', 'rgba(255,200,120,0)'), depthWrite: false, transparent: true }));
    this.sun.scale.setScalar(140); this.sun.material.color.setScalar(3.2); this.root.add(this.sun);   // 1보다 밝게 → 빛 번짐
    // 행성 빛점
    this.planets = PLANETS.map(([name, color, s]) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, depthWrite: false, transparent: true }));
      sp.scale.setScalar(s * 3.2); sp.material.color.multiplyScalar(1.8); sp.userData.name = name; this.root.add(sp); return sp;
    });
    // 지구
    const earthR = EARTH_DIST * Math.tan(0.95 * D2R) * EARTH_SCALE;
    this.earth = new THREE.Group(); scene.add(this.earth);
    this.earthSpin = new THREE.Group(); this.earth.add(this.earthSpin);
    this.sunU = { value: new THREE.Vector3(0, 1, 0) };
    // 지구 사진(낮·밤 불빛·구름)은 불러오는 동안 손그림 지구를 먼저 보여 줌
    const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
    this.earthU = { day: { value: earthTexture() }, night: { value: black }, photo: { value: 0 }, lift: { value: 0 } };   // lift: 망원경으로 볼 때 밤쪽을 희미하게 밝힘
    const eMat = new THREE.ShaderMaterial({
      uniforms: { ...this.earthU, sunDir: this.sunU },
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w;} `,
      fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform float photo; uniform float lift; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){
          vec3 n=normalize(vN); vec3 c=texture2D(day,vUv).rgb; float d=dot(n,sunDir); float lit=smoothstep(-0.08,0.22,d);
          vec3 lights=max(texture2D(night,vUv).rgb-0.06,0.0)*2.4*photo;                       // 밤쪽 도시 불빛
          vec3 dark=c*(0.035+lift)+vec3(0.012,0.018,0.04)+lights*(1.0-smoothstep(-0.15,0.05,d));
          float ocean=photo*smoothstep(0.06,0.16,c.b-max(c.r,c.g));            // 바다에만 햇빛 반짝임
          float glint=pow(max(dot(reflect(-sunDir,n),normalize(vV)),0.0),140.0)*ocean*0.55;
          vec3 dayc=c*(0.25+0.85*max(d,0.0))+vec3(1.0,0.95,0.85)*glint;
          gl_FragColor=vec4(mix(dark, dayc, lit),1.0);
          #include <colorspace_fragment>
        }`,
    });
    this.earthMesh = new THREE.Mesh(new THREE.SphereGeometry(earthR, 96, 48), eMat); this.earthSpin.add(this.earthMesh);
    this.cloudU = { map: { value: cloudTexture() }, photo: { value: 0 } };
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(earthR * 1.012, 96, 48), new THREE.ShaderMaterial({ uniforms: { ...this.cloudU, sunDir: this.sunU }, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} `,
      fragmentShader: `uniform sampler2D map; uniform float photo; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vN;
        void main(){ vec4 c=texture2D(map,vUv); float a=mix(c.a, smoothstep(0.08,0.85,c.r), photo); float d=dot(normalize(vN),sunDir); float lit=smoothstep(-0.05,0.3,d);
          gl_FragColor=vec4(vec3(0.92)*(0.3+0.7*max(d,0.0)), a*(0.04+0.9*lit)); }` }));
    this.loadEarthPhotos();
    this.earthSpin.add(this.clouds);
    const atm = new THREE.Mesh(new THREE.SphereGeometry(earthR * 1.06, 48, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
      uniforms: { sunDir: this.sunU, k: this.atmK = { value: 1.4 }, p: this.atmP = { value: 3.0 } },   // 망원경으로 보면 대기를 얇게 (k·p를 바꿈)
      vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform vec3 sunDir; uniform float k; uniform float p; varying vec3 vN; varying vec3 vV; void main(){ float rim=pow(1.0-abs(dot(vN,vV)),p); float lit=smoothstep(-0.2,0.4,dot(vN,sunDir)); gl_FragColor=vec4(vec3(0.35,0.6,1.0)*rim*lit*k, 1.0); }` }));
    this.earth.add(atm); this.atm = atm;
    this.earthR = earthR;
    this.frame = new THREE.Quaternion();
    this.sunDir = new THREE.Vector3(0, 1, 0); this.earthDir = new THREE.Vector3(0, 0.5, -1).normalize();
    this.lastAstro = 0; this.update(new Date(), true);
  }

  // 달 위 관측자 틀: 지구가 늘 같은 자리(정면 위 25도)에 보이도록 황도 틀을 돌림
  computeFrame(date) {
    const moon = eclOf('Moon', date);
    const earthLon = moon.lon + 180, earthLat = -moon.lat;
    const q1 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -earthLon * D2R);
    const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    const q3 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 25 * D2R);
    const q = q3.multiply(q2).multiply(q1);
    const e = eclDir(earthLon, earthLat).applyQuaternion(q);
    if (e.y < 0) { q.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -70 * D2R)); }
    return q;
  }

  update(date, force = false, dt = 0) {
    this.stars.material.uniforms.uTime.value += dt;
    const now = date.getTime();
    if (force || now - this.lastAstro > 5000) {          // 천문 계산은 5초마다
      this.lastAstro = now;
      this.frame.copy(this.computeFrame(date));
      this.root.quaternion.copy(this.frame);
      const sun = eclOf('Sun', date);
      this.sun.position.copy(eclDir(sun.lon, sun.lat).multiplyScalar(SKY_R * 0.95));
      this.planets.forEach(p => { const e = eclOf(p.userData.name, date); p.position.copy(eclDir(e.lon, e.lat).multiplyScalar(SKY_R * 0.97)); });
      this.sunDir.copy(eclDir(sun.lon, sun.lat)).applyQuaternion(this.frame).normalize();
      const moon = eclOf('Moon', date);
      this.earthDir.copy(eclDir(moon.lon + 180, -moon.lat)).applyQuaternion(this.frame).normalize();
      this.orientEarth(date);
    }
  }

  // 지구 자전: 자전축 기울기 + 실제 시각의 태양 아래 경도가 해를 보게
  orientEarth(date) {
    this.earth.position.copy(this.earthDir).multiplyScalar(EARTH_DIST);
    const pole = eclDir(90, 66.56).applyQuaternion(this.frame).normalize();
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pole);
    const h = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
    const subLon = (12 - h) * 15;                                   // 태양이 머리 위인 경도 (근사)
    const L = subLon * D2R, local = new THREE.Vector3(Math.cos(L), 0, -Math.sin(L)).applyQuaternion(qa);
    const s = this.sunDir.clone().addScaledVector(pole, -this.sunDir.dot(pole)).normalize();
    const l = local.addScaledVector(pole, -local.dot(pole)).normalize();
    let ang = Math.acos(THREE.MathUtils.clamp(l.dot(s), -1, 1));
    if (new THREE.Vector3().crossVectors(l, s).dot(pole) < 0) ang = -ang;
    const qb = new THREE.Quaternion().setFromAxisAngle(pole, ang);
    this.earthSpin.quaternion.copy(qb.multiply(qa));
    this.sunU.value.copy(this.sunDir);
  }

  loadEarthPhotos() {
    const L = new THREE.TextureLoader(), base = './assets/';
    const prep = (t, srgb) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; return t; };
    L.load(base + 'earth_day.jpg', t => { this.earthU.day.value = prep(t, true); this.earthU.photo.value = 1;
      L.load(base + 'earth_night.jpg', n => { this.earthU.night.value = prep(n, true); });
      L.load(base + 'earth_clouds.jpg', c => { this.cloudU.map.value = prep(c, false); this.cloudU.photo.value = 1; });
    }, undefined, () => console.warn('[p91] 지구 사진을 불러오지 못해 손그림 지구를 씁니다'));
  }

  // 황도 좌표 → 지금 하늘(달 위 관측자 틀) 방향
  skyDir(lonDeg, latDeg) { return eclDir(lonDeg, latDeg).applyQuaternion(this.frame).normalize(); }

  animate(dt) { this.clouds.rotation.y += dt * 0.004; }
  // 카메라를 따라다니게 해서 하늘이 무한히 멀어 보이게
  follow(cam) { this.root.position.copy(cam.position); this.earth.position.copy(cam.position).addScaledVector(this.earthDir, EARTH_DIST); }
}
