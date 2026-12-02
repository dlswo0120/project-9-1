import * as THREE from 'three';
import * as Astronomy from 'astronomy-engine';
import { distanceFromMoon, fmtKm, fmtLight } from './scope.js';

// 명왕성 히든 스테이지 + 엔딩 크레딧. 게임 화면 위에 따로 그리는 작은 장면
const FONT = 'system-ui, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const C_KMS = 299792.458;

// 스푸트니크 평원: 질소 얼음이 만든 다각형 무늬
function plainTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024; const g = cv.getContext('2d');
  g.fillStyle = '#e9e4dc'; g.fillRect(0, 0, 1024, 1024);
  const pts = Array.from({ length: 70 }, () => [Math.random() * 1024, Math.random() * 1024]);
  const img = g.getImageData(0, 0, 1024, 1024), d = img.data;
  for (let y = 0; y < 1024; y += 2) for (let x = 0; x < 1024; x += 2) {
    let a = 1e9, b = 1e9;
    for (const [px, py] of pts) { const dx = Math.min(Math.abs(px - x), 1024 - Math.abs(px - x)), dy = Math.min(Math.abs(py - y), 1024 - Math.abs(py - y)), q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; }
    const edge = Math.sqrt(b) - Math.sqrt(a) < 5 ? 1 : 0, shade = edge ? -38 : (Math.random() * 8 - 4);
    for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y + oy) * 1024 + x + ox) * 4; d[i] += shade; d[i + 1] += shade * 1.05; d[i + 2] += shade * 1.1; }
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function dolphinModel() {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x8fc4ff, emissive: 0x2a5fa8, emissiveIntensity: 0.8, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.9, 3.4, 10, 18), skin); body.rotation.x = Math.PI / 2; g.add(body);
  const beak = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.7, 6, 10), skin); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.15, 2.9); g.add(beak);
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 8), skin); fin.position.set(0, 1.0, -0.3); fin.rotation.x = -0.5; g.add(fin);
  const fl = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.7), skin); fl.position.z = -3.2; g.add(fl);
  return g;
}

export class Ending {
  constructor() { this.el = document.getElementById('ending'); this.running = false; }

  // stats: 크레딧에 쓸 숫자들, onDone(): 달로 돌아갈 때
  play(stats, onDone) {
    if (this.running) return; this.running = true; this.stats = stats; this.onDone = onDone;
    const el = this.el; el.classList.remove('hidden'); el.innerHTML = '<canvas id="endCv"></canvas><div id="endCap"></div><div id="endCredits" class="hidden"></div><button id="endSkip">건너뛰기 ›</button>';
    const cv = el.querySelector('#endCv');
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); }
    catch { this.credits(); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer = renderer;
    const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000004);
    const cam = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 6000);
    // 별
    const sp = []; for (let i = 0; i < 4000; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u); sp.push(s * Math.cos(a) * 3000, u * 3000, s * Math.sin(a) * 3000); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false })); scene.add(stars);
    // 날아가는 동안 스쳐 가는 별줄기
    const streakN = 600, streakPos = new Float32Array(streakN * 6);
    const resetStreak = (i, z) => { const a = Math.random() * 6.283, r = 3 + Math.random() * 40, x = Math.cos(a) * r, y = Math.sin(a) * r; streakPos.set([x, y, z, x, y, z - 6], i * 6); };
    for (let i = 0; i < streakN; i++) resetStreak(i, -Math.random() * 400);
    const stGeo = new THREE.BufferGeometry(); stGeo.setAttribute('position', new THREE.BufferAttribute(streakPos, 3));
    const streaks = new THREE.LineSegments(stGeo, new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.8 })); scene.add(streaks);
    const rider = dolphinModel(); rider.position.set(0, -2.2, -6); scene.add(rider);
    // 명왕성 땅: 하얀 평원 + 멀리 얼음 산
    const land = new THREE.Group(); land.visible = false; scene.add(land);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.MeshStandardMaterial({ map: plainTexture(), roughness: 0.9 })); ground.rotation.x = -Math.PI / 2; land.add(ground);
    const rock = new THREE.MeshStandardMaterial({ color: 0x8d7f74, roughness: 1, flatShading: true });
    for (let i = 0; i < 26; i++) { const a = -0.9 + i * 0.07 + Math.random() * 0.03, d = 260 + Math.random() * 120, h = 25 + Math.random() * 55; const w = 18 + Math.random() * 25, m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), rock); m.scale.set(w, h * 0.7, w * (0.6 + Math.random() * 0.6)); m.position.set(Math.sin(a) * d, h * 0.15, -Math.cos(a) * d); m.rotation.set(Math.random() * 0.4, Math.random() * 3, Math.random() * 0.3); land.add(m); }   // 물얼음 덩어리 산
    for (let i = 0; i < 18; i++) { const a = 2 + i * 0.12, d = 500 + Math.random() * 200, h = 8 + Math.random() * 18; const m = new THREE.Mesh(new THREE.ConeGeometry(30 + Math.random() * 30, h, 6), new THREE.MeshStandardMaterial({ color: 0x9a6a4c, roughness: 1, flatShading: true })); m.position.set(Math.sin(a) * d, h / 2 - 2, -Math.cos(a) * d); land.add(m); }   // 붉은 갈색 땅 (톨린)
    // 옅고 푸른 안개층
    const haze = new THREE.Mesh(new THREE.SphereGeometry(1200, 32, 16, 0, Math.PI * 2, Math.PI * 0.47, Math.PI * 0.035), new THREE.MeshBasicMaterial({ color: 0x3f6fc0, transparent: true, opacity: 0.35, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending })); land.add(haze);
    // 아주 작은 태양
    const sunDir = new THREE.Vector3(0.35, 0.16, -1).normalize();
    const sunTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, '#fff'); gr.addColorStop(0.08, '#fff6e0'); gr.addColorStop(0.25, 'rgba(255,230,180,.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTex, depthWrite: false })); sun.position.copy(sunDir).multiplyScalar(2000); sun.scale.setScalar(150); land.add(sun);
    const light = new THREE.DirectionalLight(0xfff1dc, 1.6); light.position.copy(sunDir).multiplyScalar(100); land.add(light);
    land.add(new THREE.AmbientLight(0x6f7fa8, 0.35));
    scene.add(new THREE.AmbientLight(0xffffff, 0.4)); const fly = new THREE.DirectionalLight(0xffffff, 1); fly.position.set(2, 5, 3); scene.add(fly);

    const today = distanceFromMoon('pluto'), sunAU = (() => { const h = Astronomy.HelioVector('Pluto', new Date()); return Math.hypot(h.x, h.y, h.z); })();
    const caps = [
      [0.5, '우주 돌고래 등에 탔어요. 해왕성을 지나, 더 깊은 곳으로…'],
      [6.5, `명왕성. 오늘 여기까지는 빛으로 ${fmtLight(today.sec)}, 약 ${fmtKm(today.km)}입니다.`],
      [12, '1930년 클라이드 톰보가 찾았고, 2006년 행성 목록에서 빠졌어요. 그래도 여전히 여기서 태양을 돌고 있습니다.'],
      [18, '발밑의 하얀 평원은 스푸트니크 평원. 2015년 뉴허라이즌스호가 찍은 하트 모양 땅(톰보 지역)의 한쪽이에요.'],
      [24, `저 작은 빛이 태양입니다. 지금 명왕성은 태양에서 ${sunAU.toFixed(1)}AU, 지구보다 약 ${Math.round(sunAU * sunAU).toLocaleString()}배 어두운 햇빛을 받아요.`],
      [30, '작고 하찮아도, 여전히 여기 있습니다.'],
    ];
    const capEl = el.querySelector('#endCap'); let capI = -1;
    let t = 0, last = performance.now();
    const loop = () => {
      if (!this.running) return;
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      while (capI + 1 < caps.length && t >= caps[capI + 1][0]) { capI++; capEl.classList.remove('on'); void capEl.offsetWidth; capEl.textContent = caps[capI][1]; capEl.classList.add('on'); }
      if (t < 6) {   // 날아가기
        streaks.visible = true; rider.visible = true; land.visible = false; stars.visible = true;
        for (let i = 0; i < streakN; i++) { const zi = i * 6 + 2; streakPos[zi] += dt * 220; streakPos[zi + 3] += dt * 220; if (streakPos[zi] > 2) resetStreak(i, -400); }
        stGeo.attributes.position.needsUpdate = true;
        cam.position.set(Math.sin(t * 0.6) * 0.3, 0, 0); cam.lookAt(0, -0.5, -20); rider.rotation.z = Math.sin(t * 2) * 0.08;
        cv.style.opacity = String(Math.min(1, t));
      } else {   // 내려서 둘러보기
        streaks.visible = false; rider.visible = false; land.visible = true;
        const k = t - 6, yaw = -0.35 + k * 0.028;
        cam.position.set(0, 1.6, 0); cam.lookAt(Math.sin(yaw) * 10, 1.6 + Math.sin(k * 0.1) * 0.6 + (k > 22 ? (k - 22) * 0.12 : 0), -Math.cos(yaw) * 10);
      }
      renderer.render(scene, cam);
      if (t > 35) { this.credits(); return; }
      requestAnimationFrame(loop);
    };
    el.querySelector('#endSkip').onclick = () => this.credits();
    this.onResize = () => { renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
    addEventListener('resize', this.onResize);
    requestAnimationFrame(loop);
  }

  lines() {
    const S = this.stats, h = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`; };
    const L = [
      ['h', 'Project 9+1'],
      ['p', `${S.nickname} 님이 달에서 보낸 시간`],
      ['sp'],
      ['k', '머문 시간', h(S.play)], ['k', '그중 움직인 시간', h(S.active)],
      ['k', '주운 쓰레기', `${S.picked.toLocaleString()}개`], ['k', '방앗간에 판 쓰레기', `${S.soldKg.toLocaleString(undefined, { maximumFractionDigits: 1 })}kg`],
      ['k', '캔 광물', `${S.mined.toLocaleString()}개`], ['k', '누워서 별을 본 시간', h(S.lie)],
      ['k', '점프', `${S.jumps.toLocaleString()}번`], ['k', '찾은 숨은 것', `${S.found} / ${S.foundMax}개`],
    ];
    if (S.casino?.plays) L.push(['sp'], ['p', `달빛 카지노에서 ${S.casino.won.toLocaleString()} 별사탕을 따고 ${S.casino.lost.toLocaleString()} 별사탕을 잃었습니다. 그래도 당신은 쓰레기 ${S.picked.toLocaleString()}개를 주웠습니다.`]);
    L.push(['sp'], ['h2', '처음 본 날']);
    let farthest = null;
    for (const b of S.bodies) {
      if (!b.at) continue;
      const sec = (b.km || 0) / C_KMS, d = new Date(b.at);
      L.push(['k', b.name, `${d.getMonth() + 1}월 ${d.getDate()}일 · ${b.km ? `${fmtKm(b.km)} · 빛으로 ${fmtLight(sec)}` : ''}`]);
      if (b.km && (!farthest || b.km > farthest.km)) farthest = b;
    }
    L.push(['sp']);
    if (farthest) L.push(['p', `당신이 ${farthest.name}${josa(farthest.name)} 본 날, 그 빛은 ${fmtLight(farthest.km / C_KMS)} 전에 출발한 빛이었습니다.`]);
    L.push(['p', '하찮은 청소가 쌓여, 결국 별 볼 일이 되었습니다.'], ['sp'], ['h', '별볼일'], ['sp'],
      ['s', '만든 사람 · 전인재'], ['s', 'github.com/dlswo0120'], ['s', '함께 만든 도구 · Claude'], ['s', '지구·행성 사진 · Solar System Scope (CC BY 4.0, NASA 자료 기반)'], ['s', '천체 위치 계산 · Astronomy Engine'], ['s', '명왕성 지형 이름 · NASA 뉴허라이즌스 탐사 결과']);
    return L;
  }

  credits() {
    if (!this.running) return;
    this.running = false; removeEventListener('resize', this.onResize);
    try { this.renderer?.dispose(); this.renderer?.forceContextLoss?.(); } catch { /* 무시 */ }
    this.renderer = null;
    const el = this.el; el.querySelector('#endCv')?.remove(); el.querySelector('#endCap')?.remove(); el.querySelector('#endSkip')?.remove();
    const box = el.querySelector('#endCredits'); box.classList.remove('hidden');
    box.innerHTML = '<div class="roll">' + this.lines().map(([k, a, b]) => k === 'sp' ? '<div class="sp"></div>' : k === 'k' ? `<div class="k"><span>${a}</span><b>${b}</b></div>` : `<div class="${k}">${a}</div>`).join('') + '</div><div class="endBtns"><button id="endSave">🖼 이미지로 저장</button><button id="endBack">달로 돌아가기</button></div>';
    box.querySelector('#endSave').onclick = () => this.saveImage();
    box.querySelector('#endBack').onclick = () => { el.classList.add('hidden'); el.innerHTML = ''; this.onDone?.(); };
  }

  saveImage() {
    const W = 1080, L = this.lines(), cv = document.createElement('canvas'), g = cv.getContext('2d'), mid = 380;
    const draw = paint => {   // paint=false 이면 높이만 잼
      let y = 150; g.textAlign = 'center';
      for (const [k, a, b] of L) {
        if (k === 'sp') { y += 34; continue; }
        if (k === 'h') { y += 20; if (paint) { g.fillStyle = '#ffe3a6'; g.font = `bold 72px ${FONT}`; g.fillText(a, W / 2, y); } y += 96; continue; }
        if (k === 'h2') { if (paint) { g.fillStyle = '#9fc9ff'; g.font = `bold 40px ${FONT}`; g.fillText(a, W / 2, y); } y += 64; continue; }
        if (k === 'k') {
          g.font = `28px ${FONT}`; const rows = wrap(g, b, W - mid - 90);
          if (paint) { g.fillStyle = '#aab3cc'; g.textAlign = 'right'; g.fillText(a, mid - 10, y); g.fillStyle = '#fff'; g.textAlign = 'left'; rows.forEach((r, n) => g.fillText(r, mid + 20, y + n * 38)); g.textAlign = 'center'; }
          y += 16 + rows.length * 38; continue;
        }
        g.font = `${k === 's' ? 24 : 32}px ${FONT}`;
        for (const line of wrap(g, a, W - 160)) { if (paint) { g.fillStyle = k === 's' ? '#7f88a6' : '#e8ecf7'; g.fillText(line, W / 2, y); } y += k === 's' ? 40 : 50; }
      }
      return y + 80;
    };
    cv.width = W; cv.height = 10; const H = draw(false); cv.height = H;
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#05070f'); bg.addColorStop(1, '#121a33'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.7})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    draw(true);
    const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = `별볼일_엔딩크레딧.png`; a.click();
  }
}
function josa(w) { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '을' : '를'; }
function wrap(g, text, max) {
  const out = []; let cur = '';
  for (const ch of text) { if (g.measureText(cur + ch).width > max && cur) { out.push(cur); cur = ch; } else cur += ch; }
  if (cur) out.push(cur); return out;
}
