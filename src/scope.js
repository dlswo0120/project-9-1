import * as THREE from 'three';
import * as Astronomy from 'astronomy-engine';
import { eclDir } from './sky.js';

// 망원경 화면: 맨눈으로는 빛점이던 행성을 사진 표면·실제 위상·얇은 대기로 보여 줌
// 하늘만 따로 그리는 장면이라 지평선 아래에 있어도 볼 수 있음 (망원경 시야)
const AU_KM = 149597870.7, C_KMS = 299792.458;
const BODY = { venus: 'Venus', mars: 'Mars' };
const TEX = { venus: './assets/venus_atmosphere.jpg', mars: './assets/mars.jpg' };
const ATM = { venus: [1.0, 0.93, 0.75], mars: [1.0, 0.62, 0.45] };
const PLANET_D = 800, PLANET_R = PLANET_D * Math.tan(2.2 * Math.PI / 180);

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
    this.u = { map: { value: null }, has: { value: 0 }, base: { value: new THREE.Color(0xffffff) }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, atm: { value: new THREE.Color(1, 1, 1) } };
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(PLANET_R, 96, 48), new THREE.ShaderMaterial({ uniforms: this.u,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.0); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D map; uniform float has; uniform vec3 base; uniform vec3 sunDir; uniform vec3 atm; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vec3 n=normalize(vN); vec3 c=mix(base, texture2D(map,vUv).rgb, has); float d=dot(n,sunDir);
          vec3 col=c*(0.012+1.15*pow(max(d,0.0),0.55));                                     // 햇빛 받는 쪽은 또렷하게
          float rim=pow(1.0-max(dot(n,normalize(vV)),0.0),5.0)*smoothstep(-0.15,0.35,d);   // 얇은 대기
          gl_FragColor=vec4(col+atm*rim*0.45,1.0);
          #include <colorspace_fragment>
        }` }));
    this.planet.visible = false; this.scene.add(this.planet);
  }

  loadTex(key) {
    if (this.tex[key] || !TEX[key]) return;
    this.tex[key] = 'loading';
    new THREE.TextureLoader().load(TEX[key], t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.tex[key] = t; if (this.active === key) this.applyTex(); });
  }
  applyTex() { const t = this.tex[this.active]; const ok = t && t !== 'loading'; this.u.map.value = ok ? t : null; this.u.has.value = ok ? 1 : 0; }

  open(key, mainScene) {
    this.close(mainScene);
    this.active = key; this.pan = { x: 0, y: 0 };
    if (key === 'earth') {
      this.fov = 11; this.scene.add(this.sky.earth);             // 지구 묶음을 잠깐 망원경 장면으로 옮김
      this.sky.atmK.value = 0.55; this.sky.atmP.value = 5.0;     // 맨눈보다 얇은 대기
      this.setLong(false);                                         // 장노출은 기본 끔 (버튼으로 켬)
      this.planet.visible = false;
    } else {
      this.fov = 10; this.planet.visible = true; this.loadTex(key); this.applyTex();
      const b = key === 'venus' ? 0xfff0c8 : 0xd0704a; this.u.base.value.set(b); this.u.atm.value.setRGB(...ATM[key]);
    }
    this.mainScene = mainScene; this.update(new Date(), null, 0, true);
  }
  close(mainScene) {
    if (!this.active) return;
    if (this.active === 'earth') { (mainScene || this.mainScene).add(this.sky.earth); this.sky.atmK.value = 1.4; this.sky.atmP.value = 3.0; this.sky.earthU.lift.value = 0; }
    this.planet.visible = false; this.active = null;
  }

  // 오늘 하늘에서 그 행성 방향, 그 행성에서 본 태양 방향
  geometry(key, date) {
    const sky = this.sky, body = BODY[key];
    const pg = Astronomy.GeoVector(body, date, true), sg = Astronomy.GeoVector('Sun', date, true);
    const pe = Astronomy.Ecliptic(pg), se = Astronomy.Ecliptic(vsub(sg, pg));
    return { dir: sky.skyDir(pe.elon, pe.elat), sun: sky.skyDir(se.elon, se.elat) };
  }

  update(date, mainCam, dt, force = false) {
    if (!this.active) return;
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
      // 북극이 위쪽, 관측자 쪽으로 25도 기울여 극관이 보이게
      this.planet.up.set(0, 1, 0); this.planet.lookAt(at);
      this.planet.rotateX(0.45);
      if (this.active === 'mars') this.planet.rotateY((Date.now() / 1000) * 2 * Math.PI / 88775);   // 화성 하루 24시간 37분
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
    const at = t => { const d = new Date(t), body = BODY[key], pg = Astronomy.GeoVector(body, d, true), e = Astronomy.Ecliptic(pg);
      return eclDir(e.elon, e.elat).applyQuaternion(this.sky.computeFrame(d)).y; };
    const y0 = at(date.getTime()), alt = Math.asin(Math.max(-1, Math.min(1, y0))) * 180 / Math.PI;
    if (y0 > 0) return { up: true, alt };
    for (let h = 3; h <= 24 * 40; h += 3) if (at(date.getTime() + h * 3600e3) > 0) return { up: false, alt, hours: h };
    return { up: false, alt, hours: null };
  }
  zoom(f) { this.fov = THREE.MathUtils.clamp(this.fov * f, this.active === 'earth' ? 2.5 : 3, this.active === 'earth' ? 16 : 14); }
  drag(dx, dy) { const k = Math.tan(this.fov * Math.PI / 360) * 2 / innerHeight; this.pan.x = THREE.MathUtils.clamp(this.pan.x - dx * k, -0.12, 0.12); this.pan.y = THREE.MathUtils.clamp(this.pan.y + dy * k, -0.12, 0.12); }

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
