import * as THREE from 'three';
import * as Astronomy from 'astronomy-engine';
import { eclDir } from './sky.js';

// 망원경 화면: 맨눈으로는 빛점이던 행성을 사진 표면·실제 위상·얇은 대기로 보여 줌
// 하늘만 따로 그리는 장면이라 지평선 아래에 있어도 볼 수 있음 (망원경 시야)
const AU_KM = 149597870.7, C_KMS = 299792.458;
const BODY = { venus: 'Venus', mars: 'Mars', mercury: 'Mercury', sun: 'Sun', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune', pluto: 'Pluto' };
const PLANET_D = 800, PLANET_R = PLANET_D * Math.tan(2.2 * Math.PI / 180);
// 행성마다: 사진, 기본색, 대기색, 화면에서의 크기(도), 처음 시야·확대 범위, 둘러보기 범위, 실제 자전축 사용 여부
const CFG = {
  venus:   { tex: 'venus_atmosphere.jpg', base: 0xfff0c8, atm: [1.0, 0.93, 0.75], size: 2.2, fov: 10, zoom: [3, 14] },
  mars:    { tex: 'mars.jpg', base: 0xd0704a, atm: [1.0, 0.62, 0.45], size: 2.2, fov: 10, zoom: [3, 14] },
  mercury: { tex: 'mercury.jpg', base: 0xb0aaa2, atm: [0, 0, 0], size: 1.5, fov: 12, zoom: [3, 16], pan: 0.3, hide: 0.17, sunGlow: true, axis: true },
  sun:     { tex: 'sun.jpg', base: 0xffb347, atm: [0, 0, 0], size: 3.0, fov: 10, zoom: [4, 14], emit: true },
  jupiter: { tex: 'jupiter.jpg', base: 0xd9b48c, atm: [1.0, 0.9, 0.75], size: 0.22, fov: 14, zoom: [0.6, 16], pan: 0.15, axis: true, moons: true, R: 71492 },
  saturn:  { tex: 'saturn.jpg', base: 0xe8d4a0, atm: [1.0, 0.93, 0.7], size: 1.0, fov: 10, zoom: [2, 14], axis: true, ring: true },
  uranus:  { tex: 'uranus.jpg', base: 0x9fe3ea, atm: [0.6, 0.95, 1.0], size: 1.2, fov: 10, zoom: [2, 14], axis: true, faintRing: true },
  neptune: { tex: 'neptune.jpg', base: 0x3f63e0, atm: [0.5, 0.7, 1.0], size: 0.16, fov: 14, zoom: [0.8, 16], pan: 0.3, hide: 0.2, axis: true },
};
export const MOON_NAMES = { io: '이오', europa: '유로파', ganymede: '가니메데', callisto: '칼리스토' };

function vsub(a, b) { return new Astronomy.Vector(a.x - b.x, a.y - b.y, a.z - b.z, a.t); }
function len(v) { return Math.hypot(v.x, v.y, v.z); }

export function fmtKm(km) {
  if (km >= 1e8) return `${(km / 1e8).toFixed(2)}억 km`;
  if (km >= 1e4) return `${Math.round(km / 1e4).toLocaleString()}만 km`;
  return `${Math.round(km).toLocaleString()} km`;
}
export function fmtLight(sec) {
  if (sec < 60) return `${sec.toFixed(2)}초`;
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  if (m < 60) return `${m}분 ${s}초`;
  return `${Math.floor(m / 60)}시간 ${m % 60}분`;
}
// 달에서 본 오늘 실제 거리
export function distanceFromMoon(key, date = new Date()) {
  const moon = Astronomy.GeoMoon(date);
  const km = key === 'earth' ? len(moon) * AU_KM : len(vsub(Astronomy.GeoVector(BODY[key], date, true), moon)) * AU_KM;
  return { km, sec: km / C_KMS };
}

export class Scope {
  constructor(sky) {
    this.sky = sky; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x000003);
    this.cam = new THREE.PerspectiveCamera(10, innerWidth / innerHeight, 1, 5000);
    this.active = null; this.fov = 10; this.pan = { x: 0, y: 0 }; this.tex = {};
    // 배경 별
    const pos = []; for (let i = 0; i < 2500; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u); pos.push(s * Math.cos(a) * 1500, u * 1500, s * Math.sin(a) * 1500); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
    this.scene.add(this.stars);
    // 행성 (사진 + 실제 위상 + 얇은 대기)
    this.u = { map: { value: null }, has: { value: 0 }, base: { value: new THREE.Color(0xffffff) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, atm: { value: new THREE.Color(1, 1, 1) }, emit: { value: 0 } };
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 96, 48), new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D map; uniform float has; uniform vec3 base; uniform vec3 sunDir; uniform vec3 atm; uniform float emit; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vec3 n=normalize(vN); vec3 c=mix(base, texture2D(map,vUv).rgb, has); float d=dot(n,sunDir);
          if (emit > 0.5) { float mu=max(dot(n,normalize(vV)),0.0); gl_FragColor=vec4(c*vec3(1.15,0.92,0.7)*(0.35+0.75*pow(mu,0.45)),1.0);   // 태양: 필터 낀 주황빛, 가장자리 어두워짐
            #include <colorspace_fragment>
            return; }
          vec3 col=c*(0.012+1.15*pow(max(d,0.0),0.55));                                     // 햇빛 받는 쪽은 또렷하게
          float rim=pow(1.0-max(dot(n,normalize(vV)),0.0),5.0)*smoothstep(-0.15,0.35,d);   // 얇은 대기
          gl_FragColor=vec4(col+atm*rim*0.45,1.0);
          #include <colorspace_fragment>
        }` }));
    this.planet.visible = false; this.scene.add(this.planet);
    // 토성 고리 (사진의 가로 방향 = 안쪽→바깥쪽)
    const rg = new THREE.RingGeometry(PLANET_R * 1.24, PLANET_R * 2.27, 128, 1); const rp = rg.attributes.position, ruv = rg.attributes.uv;
    for (let i = 0; i < rp.count; i++) { const r = Math.hypot(rp.getX(i), rp.getY(i)); ruv.setXY(i, (r - PLANET_R * 1.24) / (PLANET_R * 1.03), 0.5); }
    rg.rotateX(-Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, color: 0xd8ccb0 });
    this.ring = new THREE.Mesh(rg, this.ringMat); this.ring.visible = false; this.planet.add(this.ring);
    // 천왕성의 희미한 고리
    this.faint = new THREE.Mesh(new THREE.RingGeometry(PLANET_R * 1.64, PLANET_R * 1.68, 128).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    this.faint.visible = false; this.planet.add(this.faint);
    // 태양 눈부심 (수성 찾기)
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g2 = cv.getContext('2d');
    const grd = g2.createRadialGradient(64, 64, 0, 64, 64, 64); grd.addColorStop(0, 'rgba(255,250,230,1)'); grd.addColorStop(0.08, 'rgba(255,240,200,.95)'); grd.addColorStop(0.35, 'rgba(255,200,120,.35)'); grd.addColorStop(1, 'rgba(255,180,90,0)');
    g2.fillStyle = grd; g2.fillRect(0, 0, 128, 128);
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.glow.visible = false; this.scene.add(this.glow);
    // 목성의 갈릴레이 위성
    this.moons = {}; for (const k of Object.keys(MOON_NAMES)) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: 0xf4ecdc })); m.visible = false; this.scene.add(m); this.moons[k] = m; }
    // 태양 흑점(연습용)
    this.spots = new THREE.Group(); this.scene.add(this.spots);
  }

  loadTex(key) {
    if (this.tex[key] || !CFG[key]?.tex) return;
    this.tex[key] = 'loading';
    new THREE.TextureLoader().load('./assets/' + CFG[key].tex, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tex[key] = t; if (this.active === key) this.applyTex(); });
  }
  applyTex() { const t = this.tex[this.active]; const ok = t && t !== 'loading'; this.u.map.value = ok ? t : null; this.u.has.value = ok ? 1 : 0; }

  open(key, mainScene, opts = {}) {
    this.close(mainScene);
    this.active = key; this.pan = { x: 0, y: 0 };
    if (key === 'earth') {
      this.fov = 11; this.scene.add(this.sky.earth);             // 지구 묶음을 잠깐 망원경 장면으로 옮김
      this.sky.atmK.value = 0.55; this.sky.atmP.value = 5.0;     // 맨눈보다 얇은 대기
      this.setLong(false);                                         // 장노출은 기본 끔 (버튼으로 켬)
      this.planet.visible = false;
    } else {
      const c = CFG[key]; this.cfg = c;
      // 처음엔 행성이 렌즈의 약 70%를 채우게 확대 (찾기 미션은 넓게 시작했다가 찾으면 확대)
      this.closeFov = c.size * (c.ring ? 8 : c.faintRing ? 5 : 3.6);
      this.fov = c.hide && !opts.found ? c.fov : this.closeFov; this.focusT = 0;
      this.planet.visible = true; this.loadTex(key); this.applyTex();
      this.u.base.value.set(c.base); this.u.atm.value.setRGB(...c.atm); this.u.emit.value = c.emit ? 1 : 0;
      this.planet.scale.setScalar(Math.tan(c.size * Math.PI / 180) / Math.tan(2.2 * Math.PI / 180));
      this.ring.visible = !!c.ring; this.faint.visible = !!c.faintRing; this.glow.visible = !!c.sunGlow;
      for (const m of Object.values(this.moons)) m.visible = !!c.moons;
      if (c.ring && !this.ringTex) { this.ringTex = new THREE.TextureLoader().load('./assets/saturn_ring.png', t => { t.colorSpace = THREE.SRGBColorSpace; this.ringMat.map = t; this.ringMat.color.set(0xffffff); this.ringMat.needsUpdate = true; }); }
      if (c.hide && !opts.found) { const a = Math.random() * Math.PI * 2; this.pan = { x: Math.cos(a) * c.hide, y: Math.sin(a) * c.hide * 0.7 }; }   // 처음엔 화면 가운데에 없음
      this.sideView = false; this.spots.clear(); this.spotN = 0; this.filter = false;
    }
    this.mainScene = mainScene; this.update(new Date(), null, 0, true);
  }
  close(mainScene) {
    if (!this.active) return;
    if (this.active === 'earth') { (mainScene || this.mainScene).add(this.sky.earth); this.sky.atmK.value = 1.4; this.sky.atmP.value = 3.0; this.sky.earthU.lift.value = 0; }
    this.planet.visible = false; this.ring.visible = false; this.faint.visible = false; this.glow.visible = false; this.spots.clear();
    for (const m of Object.values(this.moons)) m.visible = false;
    this.active = null; this.cfg = null; this.geo = null;
  }

  // 오늘 하늘에서 그 행성 방향, 그 행성에서 본 태양 방향
  geometry(key, date) {
    const sky = this.sky, body = BODY[key], c = CFG[key];
    const sg = Astronomy.GeoVector('Sun', date, true), se0 = Astronomy.Ecliptic(sg), sunSky = sky.skyDir(se0.elon, se0.elat);
    if (key === 'sun') return { dir: sunSky, sun: sunSky.clone().negate(), sunSky };
    const pg = Astronomy.GeoVector(body, date, true);
    const pe = Astronomy.Ecliptic(pg), se = Astronomy.Ecliptic(vsub(sg, pg));
    const out = { dir: sky.skyDir(pe.elon, pe.elat), sun: sky.skyDir(se.elon, se.elat), sunSky };
    if (c.axis) { const ax = Astronomy.RotationAxis(body, date), ae = Astronomy.Ecliptic(ax.north); out.pole = sky.skyDir(ae.elon, ae.elat); out.spin = ax.spin * Math.PI / 180; }
    if (c.moons) {
      const jm = Astronomy.JupiterMoons(date), distKm = len(pg) * AU_KM, angR = c.R / distKm;
      out.moons = {};
      for (const k of Object.keys(MOON_NAMES)) {
        const m = jm[k], mv = new Astronomy.Vector(pg.x + m.x, pg.y + m.y, pg.z + m.z, pg.t), me = Astronomy.Ecliptic(mv);
        const off = sky.skyDir(me.elon, me.elat).sub(out.dir).divideScalar(angR);    // 목성 반지름 단위의 하늘 위 위치
        out.moons[k] = { off, behind: len(mv) > len(pg) && off.length() < 1 };
      }
    }
    return out;
  }

  update(date, mainCam, dt, force = false) {
    if (!this.active) return;
    if (this.focusT > 0) {
      this.focusT = Math.max(0, this.focusT - dt); const k = 1 - this.focusT / 1.2, e = k * k * (3 - 2 * k), f = this.focusFrom;
      this.fov = f.fov + (this.closeFov - f.fov) * e; this.pan.x = f.x * (1 - e); this.pan.y = f.y * (1 - e);
    }
    const asp = innerWidth / innerHeight; this.cam.aspect = asp;
    // 세로 화면에서는 좁은 쪽(가로)을 기준으로 시야를 맞춰 렌즈 안에 들어오게
    this.cam.fov = asp >= 1 ? this.fov : 2 * Math.atan(Math.tan(this.fov * Math.PI / 360) / asp) * 180 / Math.PI;
    this.cam.updateProjectionMatrix();
    const at = mainCam ? mainCam.position : this.cam.position;
    this.cam.position.copy(at); this.stars.position.copy(at);
    let dir;
    if (this.active === 'earth') {
      this.sky.earth.position.copy(at).addScaledVector(this.sky.earthDir, 900);
      dir = this.sky.earthDir.clone();
    } else {
      if (force || !this.geo || (this.geoT = (this.geoT || 0) + dt) > 5) { this.geo = this.geometry(this.active, date); this.geoT = 0; }
      dir = this.geo.dir.clone(); this.u.sunDir.value.copy(this.geo.sun);
      this.planet.position.copy(at).addScaledVector(dir, PLANET_D);
      const c = this.cfg;
      if (c.axis && this.geo.pole && !this.sideView) {
        // 실제 자전축 방향 (토성 고리 기울기·천왕성 자세가 실제와 같아짐)
        this.planet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), this.geo.pole); this.planet.rotateY(this.geo.spin);
      } else if (this.sideView) {
        // 천왕성 '옆에서 보기': 자전축을 화면 가로로 눕혀 보여 줌 (설명용)
        this.planet.up.set(0, 1, 0); this.planet.lookAt(at); this.planet.rotateZ(98 * Math.PI / 180); this.planet.rotateX(-0.25); this.planet.rotateY(Date.now() / 1000 * 0.6);
      } else {
        // 금성·화성: 북극이 위쪽, 관측자 쪽으로 25도 기울여 극관이 보이게
        this.planet.up.set(0, 1, 0); this.planet.lookAt(at); this.planet.rotateX(0.45);
        if (this.active === 'mars') this.planet.rotateY((Date.now() / 1000) * 2 * Math.PI / 88775);   // 화성 하루 24시간 37분
      }
      if (c.sunGlow) { this.glow.position.copy(at).addScaledVector(this.geo.sunSky, 900); this.glow.scale.setScalar(900 * Math.tan(9 * Math.PI / 180)); }
      if (c.moons) {
        const R = PLANET_R * this.planet.scale.x, mr = Math.max(R * 0.03, PLANET_D * Math.tan(this.fov * Math.PI / 180) * 0.004);
        for (const [k, m] of Object.entries(this.moons)) { const o = this.geo.moons[k]; m.position.copy(this.planet.position).addScaledVector(o.off, R); m.scale.setScalar(mr); m.visible = !o.behind; }
      }
    }
    // 드래그로 살짝 둘러보기
    const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(dir, up).normalize(), upv = new THREE.Vector3().crossVectors(side, dir).normalize();
    const look = at.clone().addScaledVector(dir, 100).addScaledVector(side, this.pan.x * 100).addScaledVector(upv, this.pan.y * 100);
    this.cam.up.copy(upv); this.cam.lookAt(look);
  }
  // 장노출: 빛을 오래 모아 밤쪽 대륙을 희미하게 보이게 함 (지구 전용, 성능 부담 없음)
  setLong(on) { this.long = !!on; this.sky.earthU.lift.value = on ? 0.16 : 0; }
  // 실제 달 하늘에서 지금 지평선 위인지, 아니라면 언제 떠오르는지 (망원경을 열 때 한 번만 계산)
  horizon(key, date = new Date()) {
    if (key === 'earth') return { up: true, alt: 25 };
    if (key === 'sun') { const at = t => { const d = new Date(t), e = Astronomy.Ecliptic(Astronomy.GeoVector('Sun', d, true)); return eclDir(e.elon, e.elat).applyQuaternion(this.sky.computeFrame(d)).y; };
      const y0 = at(date.getTime()), alt = Math.asin(Math.max(-1, Math.min(1, y0))) * 180 / Math.PI; if (y0 > 0) return { up: true, alt };
      for (let h = 3; h <= 24 * 40; h += 3) if (at(date.getTime() + h * 3600e3) > 0) return { up: false, alt, hours: h }; return { up: false, alt, hours: null }; }
    const at = t => { const d = new Date(t), body = BODY[key], pg = Astronomy.GeoVector(body, d, true), e = Astronomy.Ecliptic(pg);
      return eclDir(e.elon, e.elat).applyQuaternion(this.sky.computeFrame(d)).y; };
    const y0 = at(date.getTime()), alt = Math.asin(Math.max(-1, Math.min(1, y0))) * 180 / Math.PI;
    if (y0 > 0) return { up: true, alt };
    for (let h = 3; h <= 24 * 40; h += 3) if (at(date.getTime() + h * 3600e3) > 0) return { up: false, alt, hours: h };
    return { up: false, alt, hours: null };
  }
  zoom(f) { this.focusT = 0; const z = this.active === 'earth' ? [2.5, 16] : [this.cfg.size * 2, this.cfg.zoom[1]]; this.fov = THREE.MathUtils.clamp(this.fov * f, z[0], z[1]); }
  // 찾은 뒤 행성 쪽으로 천천히 확대
  focus() { if (this.cfg) { this.focusT = 1.2; this.focusFrom = { fov: this.fov, x: this.pan.x, y: this.pan.y }; } }
  drag(dx, dy) { const k = Math.tan(this.fov * Math.PI / 360) * 2 / innerHeight, L = this.cfg?.pan || 0.12; this.pan.x = THREE.MathUtils.clamp(this.pan.x + dx * k, -L, L); this.pan.y = THREE.MathUtils.clamp(this.pan.y - dy * k, -L, L); }   // 기본 시점과 같은 방향 (12월 8일)
  // 화면 좌표
  screenOf(v) { const p = v.clone().project(this.cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, front: p.z < 1 }; }
  // 누른 곳과 가장 가까운 목성 위성 (화면 22px 안)
  moonAt(x, y) { let best = null, bd = 22; for (const [k, m] of Object.entries(this.moons)) { if (!m.visible) continue; const s = this.screenOf(m.position); const d = Math.hypot(s.x - x, s.y - y); if (d < bd) { bd = d; best = k; } } return best; }
  // 누른 곳이 행성 위(또는 아주 작으면 근처 18px)인지
  hitPlanet(x, y) {
    if (this.pick(x, y)) return true;
    const s = this.screenOf(this.planet.position); return Math.hypot(s.x - x, s.y - y) < 18;
  }
  // 태양 흑점(연습용): 날짜로 정해지는 2~6개, 보이는 쪽 표면에 그림
  makeSpots(date = new Date()) {
    this.spots.clear(); let seed = Number(date.toISOString().slice(0, 10).replace(/-/g, '')) % 233280;
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    this.spotN = 2 + Math.floor(rnd() * 5);
    const R = PLANET_R * this.planet.scale.x, toCam = this.cam.position.clone().sub(this.planet.position).normalize();
    const side = new THREE.Vector3().crossVectors(toCam, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, toCam).normalize();
    const mat = new THREE.MeshBasicMaterial({ color: 0x2a1205, transparent: true, opacity: 0.9, depthTest: false });
    for (let i = 0; i < this.spotN; i++) {
      const a = rnd() * Math.PI * 2, r = 0.15 + rnd() * 0.55, n = toCam.clone().multiplyScalar(Math.sqrt(1 - r * r)).addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r * 0.8).normalize();
      const sz = R * (0.035 + rnd() * 0.04), d = new THREE.Mesh(new THREE.CircleGeometry(sz, 18), mat);
      d.position.copy(this.planet.position).addScaledVector(n, R * 1.001); d.lookAt(d.position.clone().add(n)); d.renderOrder = 2; this.spots.add(d);
      const pen = new THREE.Mesh(new THREE.CircleGeometry(sz * 1.9, 18), new THREE.MeshBasicMaterial({ color: 0x5a2a0a, transparent: true, opacity: 0.45, depthTest: false }));
      pen.position.copy(d.position).addScaledVector(n, -0.01); pen.lookAt(pen.position.clone().add(n)); pen.renderOrder = 1; this.spots.add(pen);
    }
    return this.spotN;
  }
  ringTilt(date = new Date()) { return Astronomy.Illumination('Saturn', date).ring_tilt; }

  // 화면을 누른 곳의 위도·경도 (지구·행성 표면 사진 기준)
  pick(clientX, clientY) {
    const ndc = new THREE.Vector2(clientX / innerWidth * 2 - 1, -(clientY / innerHeight) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(ndc, this.cam);
    this.scene.updateMatrixWorld(true);
    const target = this.active === 'earth' ? this.sky.earthMesh : this.planet;
    const hit = rc.intersectObject(target, false)[0]; if (!hit || !hit.uv) return null;
    return { lon: hit.uv.x * 360 - 180, lat: hit.uv.y * 180 - 90 };
  }
  // 지구에서 그 지점이 지금 달 쪽을 보고 있는지
  facing(lon, lat) {
    const ph = (lon + 180) / 360 * Math.PI * 2, th = (90 - lat) * Math.PI / 180;
    const p = new THREE.Vector3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
    this.sky.earthMesh.updateWorldMatrix(true, false);
    p.applyQuaternion(this.sky.earthMesh.getWorldQuaternion(new THREE.Quaternion()));
    return -p.dot(this.sky.earthDir);
  }
  // 그 지점에 지금 햇빛이 드는지 (양수 = 낮)
  lit(lon, lat) {
    const ph = (lon + 180) / 360 * Math.PI * 2, th = (90 - lat) * Math.PI / 180;
    const p = new THREE.Vector3(-Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th));
    p.applyQuaternion(this.sky.earthMesh.getWorldQuaternion(new THREE.Quaternion()));
    return p.dot(this.sky.sunDir);
  }
  venusPhase(date = new Date()) { return Astronomy.Illumination('Venus', date).phase_fraction; }
  render(renderer) { renderer.render(this.scene, this.cam); }
}
