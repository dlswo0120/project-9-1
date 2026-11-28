import * as THREE from 'three';

// 하찮고 통통한 우주비행사. 발바닥이 y=0, 앞쪽이 +Z
export function makeAstronaut(suitColor = '#f4f4f0') {
  const g = new THREE.Group();
  const suit = new THREE.MeshStandardMaterial({ color: suitColor, roughness: 0.75 });
  const dark = new THREE.MeshStandardMaterial({ color: 0xb9bcc4, roughness: 0.8 });
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.15, metalness: 0.6, emissive: 0x0d1a33, emissiveIntensity: 0.5 });
  const body = new THREE.Group(); body.position.y = 0.62; g.add(body);           // 엉덩이 기준
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.28, 6, 14), suit); torso.position.y = 0.3; body.add(torso);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.22), dark); pack.position.set(0, 0.35, -0.33); body.add(pack);
  const head = new THREE.Group(); head.position.y = 0.86; body.add(head);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.36, 24, 18), suit); head.add(helm);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.3, 24, 18, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.28, Math.PI * 0.42), visorMat);
  visor.position.z = 0.08; visor.scale.set(1.05, 1, 1.05); head.add(visor);
  // 헬멧 별 스티커
  const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.035 : 0.08, a = i / 10 * Math.PI * 2 - Math.PI / 2; i ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const st = new THREE.Mesh(new THREE.ShapeGeometry(star), new THREE.MeshBasicMaterial({ color: 0xffd24a, side: THREE.DoubleSide }));
  st.position.set(0.2, 0.2, 0.2); st.lookAt(0.6, 0.6, 0.6); head.add(st);
  const limb = (r, l, mat) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), mat); m.position.y = -l / 2 - r * 0.6; const p = new THREE.Group(); p.add(m); return p; };
  const armL = limb(0.11, 0.32, suit), armR = limb(0.11, 0.32, suit);
  armL.position.set(-0.4, 0.5, 0); armR.position.set(0.4, 0.5, 0); body.add(armL, armR);
  const legL = limb(0.13, 0.3, suit), legR = limb(0.13, 0.3, suit);
  legL.position.set(-0.17, 0.02, 0); legR.position.set(0.17, 0.02, 0); body.add(legL, legR);
  const bootMat = dark;
  [legL, legR].forEach(l => { const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.32), bootMat); b.position.set(0, -0.56, 0.04); l.add(b); });
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
  return { group: g, body, head, armL, armR, legL, legR, suit };
}

export function setSuitColor(a, color) { a.suit.color.set(color); }

// 상태: 0 서기 1 걷기 2 달리기 3 공중 4 앉기 5 눕기
export const ST = { IDLE: 0, WALK: 1, RUN: 2, AIR: 3, SIT: 4, LIE: 5 };

const lerp = THREE.MathUtils.lerp;
export function animate(a, state, t, dt, signal) {
  const k = Math.min(1, dt * 10);
  let bodyY = 0.62, bodyPitch = 0, lL = 0, lR = 0, aL = 0.15, aR = -0.15, aLz = 0.12, aRz = -0.12, headP = 0;
  if (state === ST.WALK) { const s = Math.sin(t * 7); lL = s * 0.6; lR = -s * 0.6; aL = -s * 0.5; aR = s * 0.5; bodyY += Math.abs(Math.cos(t * 7)) * 0.04; }
  else if (state === ST.RUN) { const s = Math.sin(t * 5); lL = lR = -0.5 + s * 0.25; aL = aR = -0.9; bodyPitch = 0.25; bodyY += Math.abs(s) * 0.05; } // 캥거루 모아뛰기
  else if (state === ST.AIR) { lL = -0.35; lR = 0.25; aL = -1.2; aR = -1.2; aLz = 0.5; aRz = -0.5; }
  else if (state === ST.SIT) { bodyY = 0.3; lL = lR = -1.45; aL = aR = -0.3; headP = 0.25; }
  else if (state === ST.LIE) { bodyY = 0.28; bodyPitch = -Math.PI / 2 + 0.05; lL = lR = 0.05; aLz = 0.9; aRz = -0.9; aL = aR = 0; }
  else { const s = Math.sin(t * 1.6); bodyY += s * 0.01; }
  // 수신호 몸짓
  if (signal) {
    const p = signal.t;
    if (signal.key === 'help') { const f = Math.sin(p * 22); aL = aR = -2.6; aLz = 0.9 + f * 0.5; aRz = -0.9 - f * 0.5; }
    else if (signal.key === 'here') { bodyY += Math.max(0, Math.sin(Math.min(p, 2) * Math.PI)) * 0.9; aL = aR = -2.8; }
    else if (signal.key === 'go') { aLz = 1.5; aL = -0.1; headP = -0.1; }
    else if (signal.key === 'seat') { aR = -0.6; aRz = -0.1; headP = 0.45; }
    else if (signal.key === 'hello') { aR = -2.7; aRz = -0.3 - Math.sin(p * 12) * 0.35; }
  }
  a.body.position.y = lerp(a.body.position.y, bodyY, k);
  a.body.rotation.x = lerp(a.body.rotation.x, bodyPitch, k);
  a.legL.rotation.x = lerp(a.legL.rotation.x, lL, k); a.legR.rotation.x = lerp(a.legR.rotation.x, lR, k);
  a.armL.rotation.x = lerp(a.armL.rotation.x, aL, k); a.armR.rotation.x = lerp(a.armR.rotation.x, aR, k);
  a.armL.rotation.z = lerp(a.armL.rotation.z, aLz, k); a.armR.rotation.z = lerp(a.armR.rotation.z, aRz, k);
  a.head.rotation.x = lerp(a.head.rotation.x, headP, k);
}
