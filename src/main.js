import * as THREE from 'three';
import { VERSION, PLAY_RADIUS, PLAY_CENTER, GRAVITY, WALK, RUN, JUMP_V, SUIT_COLORS, SIGNALS } from './config.js';
import { buildVillageMarkers, whereAmI } from './villages.js';
import { VILLAGES as VILLAGE_LIST } from './config.js';
import { MiniMap, FullMap } from './map.js';
import { normInventory, renderInventory, pouchSummary } from './inventory.js';
import { buildGround, buildRocks, groundY, Footprints } from './terrain.js';
import { Sky } from './sky.js';
import { makeAstronaut, animate, setSuitColor, ST } from './astronaut.js';
import { Net, cleanText } from './net.js';
import { QUALITY, savedQuality, storeQuality, makeEnvironment, Post } from './gfx.js';
import { ChatLog } from './chatlog.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

// ---------- 렌더러·장면 ----------
const renderer = new THREE.WebGLRenderer({ antialias: !isTouch, powerPreference: 'high-performance' });
let quality = savedQuality(isTouch);
let PR = Math.min(devicePixelRatio || 1, QUALITY[quality].pr);
renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x000002);
scene.environment = makeEnvironment(renderer); scene.environmentIntensity = 0.6;
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 5000);

const sky = new Sky(scene); sky.stars.material.uniforms.uPx.value = PR;
scene.add(buildGround()); scene.add(buildRocks()); buildVillageMarkers(scene);
const steps = new Footprints(scene);

const ambient = new THREE.AmbientLight(0x9aa6c8, 0.4); scene.add(ambient);
const sunLight = new THREE.DirectionalLight(0xfff4e6, 2.2); sunLight.castShadow = true;
sunLight.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048);
Object.assign(sunLight.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 1, far: 200 }); sunLight.shadow.bias = -0.0005;
scene.add(sunLight, sunLight.target);
const earthshine = new THREE.DirectionalLight(0x8fb4ff, 0.45); scene.add(earthshine, earthshine.target);

// 착륙 광장: 작은 착륙선 (리스폰 표시)
(function lander() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.32, metalness: 0.9 }), d = new THREE.MeshStandardMaterial({ color: 0x8a8d93, roughness: 0.45, metalness: 0.6 });   // 금박 단열재 느낌
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.2, 1.1, 8), m); body.position.y = 1.6; g.add(body);
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.9, 8), d); top.position.y = 2.6; g.add(top);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6), d); leg.position.set(Math.cos(a) * 1.25, 0.75, Math.sin(a) * 1.25); leg.rotation.z = Math.cos(a) * 0.4; leg.rotation.x = -Math.sin(a) * 0.4; g.add(leg); }
  g.position.set(-6, groundY(-6, -4), -4); g.rotation.z = 0.12; // 살짝 기울어진 '추락' 착륙선
  g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); scene.add(g);
})();

// ---------- 나 ----------
const me = { pos: new THREE.Vector3(0, 0, 4), vel: new THREE.Vector3(), yaw: Math.PI, state: ST.IDLE, onGround: true, mode: null, view: false, hp: 100, tired: false, signal: null, runToggle: false, stepAcc: 0, stepSide: 1 };
me.pos.y = groundY(me.pos.x, me.pos.z);
const meAstro = makeAstronaut(SUIT_COLORS[0]); scene.add(meAstro.group);

let progress = null, startedAt = 0, lastInput = performance.now();
const net = new Net();
if (!isTouch) document.body.classList.add('pc');
let blockTarget = null;
const chatLog = new ChatLog({ isTouch, onAskBlock: t => {
  blockTarget = t; keys.clear();
  $('blockTitle').textContent = t.all ? '숨긴 사람을 다시 보이게 할까요?' : `${t.name} 님을 숨길까요?`;
  $('blockBody').textContent = t.all ? `숨긴 ${t.count}명의 채팅과 말풍선이 다시 보입니다.` : '이 사람의 채팅과 말풍선이 내 화면에서만 보이지 않게 됩니다. 상대에게는 알리지 않습니다.';
  $('blockYes').textContent = t.all ? '다시 보이기' : '숨기기';
  $('blockAsk').classList.remove('hidden');
} });
$('blockNo').onclick = () => { $('blockAsk').classList.add('hidden'); blockTarget = null; };
$('blockYes').onclick = () => {
  const t = blockTarget; $('blockAsk').classList.add('hidden'); blockTarget = null; if (!t) return;
  if (t.all) { chatLog.unblockAll(); toast('숨긴 사람을 다시 보이게 했습니다'); return; }
  chatLog.block(t.id, t.name); const o = others.get(t.id); if (o) { o.bubbleT = 0; o.tag.querySelector('.bub').classList.add('hidden'); }
  toast(`${t.name} 님을 숨겼습니다`);
};

// ---------- 다른 사람 ----------
const others = new Map(); // id -> {astro, target, yaw, state, signal, tag, bubbleT}
const tags = $('tags');
function makeTag(name) { const d = document.createElement('div'); d.className = 'tag'; d.innerHTML = '<div class="sig"></div><div class="bub hidden"></div><div class="nm"></div>'; d.querySelector('.nm').textContent = name; tags.appendChild(d); return d; }
const myTag = makeTag('');
net.on('join', p => {
  const a = makeAstronaut(p.c); scene.add(a.group);
  others.set(p.id, { astro: a, pos: new THREE.Vector3(0, -50, 0), target: null, yaw: 0, state: ST.IDLE, signal: null, tag: makeTag(p.n), bubbleT: 0, t: 0 });
  toast(`${p.n} 님이 달에 내렸습니다`);
  chatLog.add({ sys: true, text: !net.online ? `${p.n} 님이 이 구역에 있습니다` : `${p.n} 님이 달에 왔습니다` });
});
net.on('leave', p => { const o = others.get(p.id); if (!o) return; if (net.online) chatLog.add({ sys: true, text: `${p.n} 님이 달을 떠났습니다` }); scene.remove(o.astro.group); o.tag.remove(); others.delete(p.id); });
net.on('move', m => {
  const o = others.get(m.i); if (!o || !Array.isArray(m.p)) return;
  const v = new THREE.Vector3(+m.p[0] || 0, +m.p[1] || 0, +m.p[2] || 0);
  if (!o.target) o.pos.copy(v); o.target = v; o.yaw = +m.r || 0; o.state = m.s | 0;
});
net.on('signal', s => { const o = others.get(s.i); if (o && SIGNALS.some(x => x.key === s.k)) startSignal(o, s.k); });
net.on('chat', c => {
  const o = others.get(c.i); if (!o || !c.text || chatLog.isBlocked(c.i)) return;
  const p = net.peers.get(c.i); chatLog.add({ id: c.i, name: p ? p.n : '???', text: c.text });   // 기록창은 같은 구역 전체
  if (o.pos.distanceTo(me.pos) < 45) showBubble(o, c.text);                                     // 말풍선은 가까운 사람만
});
net.on('count', n => { roomCount = n; updateHud(); });
net.on('room', r => { roomNo = r; if (r) chatLog.add({ sys: true, text: `달 ${r}구역에 들어왔습니다` }); updateHud(); });
net.on('status', s => { if (s === 'closed' && started) leaveMoon('lost'); });
let roomNo = 0, roomCount = 1;

// ---------- 입력 ----------
const keys = new Set(); let chatOpen = false;
addEventListener('keydown', e => {
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;   // 글자 입력 중에는 게임 조작 안 함
  if (chatOpen) { if (e.key === 'Escape') closeChat(); else $('chatIn').focus(); return; }   // 창은 열렸는데 글자가 밖으로 새면 입력창으로 되돌림
  if (e.key === 'Escape') { if (isOpen('blockAsk')) $('blockNo').onclick(); else if (!$('guide').classList.contains('hidden')) closeGuide(); else if (isOpen('mapFull')) closePanel('mapFull'); else if (isOpen('inv')) closePanel('inv'); else if (started) askLeave(); return; }
  if (started && (e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') && !isOpen('guide')) { togglePanel('mapFull'); return; }
  if (started && (e.key === 'i' || e.key === 'I' || e.key === 'ㅑ') && !isOpen('guide')) { togglePanel('inv'); return; }
  if (!started || modalOpen()) return;
  if (e.key === 'Enter') { e.preventDefault(); openChat(); return; }
  const k = e.key.toLowerCase(); keys.add(k); lastInput = performance.now();
  if (k === ' ') { e.preventDefault(); jump(); }
  if (k === 'c') toggleMode('sit');
  if (k === 'z') toggleMode('lie');
  if (k === 'v') toggleView();
  if (k === 'h' || k === '?') openGuide(0);
  if ('12345'.includes(k)) doSignal(SIGNALS[+k - 1].key);
});
addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
addEventListener('blur', () => keys.clear());

// 시점 드래그 (마우스 / 터치 오른쪽 절반)
const cam = { yaw: Math.PI, pitch: 0.16, dist: 7, lookYaw: 0, lookPitch: 0.9 };
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => { if (isTouch && e.clientX < innerWidth * 0.4) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  const s = isTouch ? 0.006 : 0.005;
  if (me.mode === 'lie' && me.view) { cam.lookYaw -= dx * s; cam.lookPitch = THREE.MathUtils.clamp(cam.lookPitch + dy * s, 0.05, 1.5); }
  else { cam.yaw -= dx * s; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * s, -0.15, 1.2); }
  lastInput = performance.now();
});
renderer.domElement.addEventListener('pointerup', () => { drag = null; });
renderer.domElement.addEventListener('wheel', e => { cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.01, 4.2, 16); }, { passive: true });

// 모바일 조이스틱
const stick = { x: 0, y: 0, id: null };
(function joystick() {
  const el = $('stick'), knob = $('knob');
  const set = (e) => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick.x = x; stick.y = y; knob.style.transform = `translate(${x * 36}px, ${y * 36}px)`; lastInput = performance.now(); };
  el.addEventListener('pointerdown', e => { stick.id = e.pointerId; el.setPointerCapture(e.pointerId); set(e); });
  el.addEventListener('pointermove', e => { if (e.pointerId === stick.id) set(e); });
  const end = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  $('bJump').onclick = () => jump();
  $('bRun').onclick = () => { me.runToggle = !me.runToggle; $('bRun').classList.toggle('on', me.runToggle); };
  $('bSit').onclick = () => toggleMode('sit');
  $('bLie').onclick = () => toggleMode('lie');
})();

// 수신호 메뉴·채팅
const sigMenu = $('sigMenu');
SIGNALS.forEach((s, i) => { const b = document.createElement('button'); b.textContent = `${isTouch ? '' : (i + 1) + '. '}${s.emoji} ${s.label}`; b.onclick = () => { doSignal(s.key); sigMenu.classList.add('hidden'); }; sigMenu.appendChild(b); });
$('sigBtn').onclick = () => sigMenu.classList.toggle('hidden');
$('chatBtn').onclick = () => openChat();
function openChat() { if (!started || modalOpen()) return; chatOpen = true; keys.clear(); $('chatBox').classList.remove('hidden'); chatLog.setChatOpen(true); $('chatIn').focus(); }
function closeChat() { chatOpen = false; $('chatBox').classList.add('hidden'); $('chatIn').value = ''; $('chatIn').blur(); keys.clear(); chatLog.setChatOpen(false); }
function sendChatNow() {
  const t = cleanText($('chatIn').value);
  if (t) { if (net.sendChat(t)) { showBubble(selfView, t); chatLog.add({ mine: true, text: t }); } else toast('조금 천천히 말해 주세요'); }
  closeChat();
}
$('chatIn').addEventListener('keydown', e => {
  e.stopPropagation();                                   // 이 Enter가 게임 쪽으로 전달돼 채팅창이 다시 열리던 문제
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendChatNow(); }
  else if (e.key === 'Escape') closeChat();
});
$('chatSend').addEventListener('pointerdown', e => { e.preventDefault(); sendChatNow(); });
$('chatClose').addEventListener('pointerdown', e => { e.preventDefault(); closeChat(); });
// 기록창을 만지는 중(스크롤, 이름 누르기)에는 채팅창을 닫지 않음
let touchingLog = false;
$('chatLog').addEventListener('pointerdown', () => { touchingLog = true; setTimeout(() => { touchingLog = false; }, 400); });
$('chatIn').addEventListener('blur', () => { setTimeout(() => { if (chatOpen && !touchingLog && document.activeElement !== $('chatIn')) closeChat(); }, 150); });

// ---------- 동작 ----------
function jump() {
  if (!started) return;
  if (me.mode) { setMode(null); return; }
  if (!me.onGround) return;
  if (me.hp < 4) { toast('숨이 차서 뛸 수 없어요. 앉거나 누워서 쉬세요'); return; }
  me.vel.y = JUMP_V * (isRunning() ? 1.12 : 1); me.onGround = false; progress.jumps++; me.hp -= 4;
  lastInput = performance.now();
}
function isRunning() { return (keys.has('shift') || me.runToggle) && !me.tired; }
function toggleMode(m) { setMode(me.mode === m ? null : m); }
function setMode(m) {
  if (m && !me.onGround) return;
  me.mode = m; lastInput = performance.now();
  $('bSit').classList.toggle('on', m === 'sit'); $('bLie').classList.toggle('on', m === 'lie');
  me.view = false;
  const vb = $('viewBtn'); vb.classList.toggle('hidden', !m);
  vb.textContent = m === 'sit' ? `🌍 지구 보기${isTouch ? '' : ' (V)'}` : `🌌 하늘 보기${isTouch ? '' : ' (V)'}`;
  if (m === 'lie' && !progress.milestones.first_lie) progress.milestones.first_lie = new Date().toISOString();
  if (m) toast(m === 'sit' ? '앉았습니다. "지구 보기"를 누르면 지구 쪽을 바라봅니다' : '누웠습니다. "하늘 보기"를 누르면 하늘을 올려다봅니다');
}
function toggleView() {
  if (!me.mode) return;
  me.view = !me.view;
  if (me.view && me.mode === 'sit') { const e = sky.earthDir; me.yaw = Math.atan2(e.x, e.z); cam.yaw = me.yaw; }
  if (me.view && me.mode === 'lie') { cam.lookYaw = me.yaw; cam.lookPitch = 0.9; }
  const vb = $('viewBtn');
  vb.textContent = me.view ? `↩ 원래 시점${isTouch ? '' : ' (V)'}` : (me.mode === 'sit' ? `🌍 지구 보기${isTouch ? '' : ' (V)'}` : `🌌 하늘 보기${isTouch ? '' : ' (V)'}`);
}
$('viewBtn').onclick = () => toggleView();
const selfView = { tag: myTag, bubbleT: 0, signal: null };
function doSignal(k) { startSignal(selfView, k); net.sendSignal(k); lastInput = performance.now(); }
function startSignal(o, k) { o.signal = { key: k, t: 0 }; const s = SIGNALS.find(x => x.key === k); o.tag.querySelector('.sig').textContent = s ? s.emoji : ''; }
function showBubble(o, text) { const b = o.tag.querySelector('.bub'); b.textContent = text; b.classList.remove('hidden'); o.bubbleT = 6; }

// ---------- 화면 정보 ----------
let toastT = 0;
function toast(msg, sec = 3) { const t = $('toast'); t.textContent = msg; t.classList.remove('hidden'); t.style.opacity = 1; toastT = sec; }
function fmtTime(s) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}시간 ${m}분` : `${m}분`; }
const STATE_NAME = ['서 있음', '걷는 중', '달리는 중', '공중에 떠 있음', '앉아서 쉬는 중', '누워서 쉬는 중'];
function placeName() { return whereAmI(me.pos.x, me.pos.z); }
function updateHud() {
  if (!progress) return;
  $('stName').textContent = progress.nickname;
  $('stRoom').textContent = roomNo ? `달 ${roomNo}구역 · ${roomCount}명` : '혼자 있는 달';
  $('stState').textContent = me.tired && me.state !== ST.SIT && me.state !== ST.LIE ? '숨이 참' : STATE_NAME[me.state] || '-';
  $('stPlace').textContent = placeName();
  $('stTime').textContent = fmtTime(progress.play_seconds);
  $('stPouch').textContent = pouchSummary(progress.inventory);
}
function updateHp(dt) {
  const rate = me.running ? -7 : ({ [ST.IDLE]: 2, [ST.WALK]: 0.5, [ST.RUN]: -7, [ST.AIR]: 0, [ST.SIT]: 7, [ST.LIE]: 12 }[me.state] ?? 0);   // 캥거루 달리기는 대부분 공중이라 '달리려는 중'으로 셈
  me.hp = THREE.MathUtils.clamp(me.hp + rate * dt, 0, 100);
  if (me.hp <= 0 && !me.tired) { me.tired = true; toast('숨이 차요. 걷거나, 앉거나 누워서 쉬면 회복됩니다', 4); }
  if (me.tired && me.hp >= 30) me.tired = false;
  const bar = $('stHp'); bar.style.width = me.hp + '%'; bar.className = me.hp < 25 ? 'low' : me.hp < 55 ? 'mid' : '';
  $('stHpN').textContent = Math.round(me.hp);
}

// ---------- 시작 화면 ----------
let started = false, chosenColor = SUIT_COLORS[0];
(function intro() {
  const sw = $('swatches');
  SUIT_COLORS.forEach((c, i) => { const d = document.createElement('div'); d.className = 'sw' + (i ? '' : ' on'); d.style.background = c; d.onclick = () => { chosenColor = c; [...sw.children].forEach(x => x.classList.remove('on')); d.classList.add('on'); setSuitColor(meAstro, c); }; sw.appendChild(d); });
  $('start').onclick = start;
  $('nick').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) start(); });
  // 이전 기록 불러오기
  $('start').disabled = true; $('introMsg').textContent = '기록을 확인하는 중…';
  net.login().then(async authed => {
    const prev = await net.loadProgress();
    if (prev?.nickname) { $('nick').value = prev.nickname; }
    if (prev?.suit_color) { const i = SUIT_COLORS.indexOf(prev.suit_color); if (i >= 0) sw.children[i].click(); }
    progress = { nickname: '', suit_color: chosenColor, money: 0, scope_level: 1, play_seconds: 0, active_seconds: 0, lie_seconds: 0, jumps: 0, milestones: {}, ...(prev || {}) };
    progress.inventory = normInventory(prev?.inventory);
    $('introMsg').textContent = authed ? (prev ? `다시 왔군요. 지금까지 ${fmtTime(progress.play_seconds)} 머물렀습니다` : '') : '기록은 이 기기에만 저장됩니다';
    $('start').disabled = false;
  });
})();

async function start() {
  if (started || !progress) return;
  const nick = cleanText($('nick').value).replace(/\*/g, '').slice(0, 12) || '달 청소부';
  progress.nickname = nick; progress.suit_color = chosenColor;
  if (!progress.milestones.first_join) progress.milestones.first_join = new Date().toISOString();
  progress.milestones.last_join = new Date().toISOString();
  started = true; startedAt = performance.now();
  $('intro').classList.add('hidden'); showPlayUi(true);
  myTag.querySelector('.nm').textContent = nick;
  updateHud(); toast('달에 내렸습니다. 정면 위를 보세요, 지구가 있습니다', 5);
  net.saveProgress(progress);
  if (!progress.milestones.guide_seen) { openGuide(0); progress.milestones.guide_seen = new Date().toISOString(); }
  await connect();
}
async function connect() {
  sessionStart = performance.now();
  const ok = await net.join({ nickname: progress.nickname, suit_color: progress.suit_color });
  if (!ok) toast('다른 사람과 연결하지 못했습니다. 혼자서도 둘러볼 수 있습니다', 5);
}
let sessionStart = 0;

// ---------- 안내(튜토리얼) ----------
const GUIDE = [
  { t: '어서 와요, 달 청소부', b: `오래전부터 사람들이 버린 위성 조각과 볼트가 달에 쌓였습니다.<br>쓰레기를 주워 팔고, 그 돈으로 망원경을 하나씩 바꾸며 <b>지구부터 해왕성까지</b> 차례로 바라보는 게임입니다.<br><br><span class="dim">지금은 0단계입니다. 달을 걷고, 앉고, 누워서 하늘을 볼 수 있습니다. 쓰레기 줍기와 상점은 다음 단계에서 열립니다.</span>` },
  { t: '움직이기', b: isTouch ? `<b>왼쪽 조이스틱</b>으로 걷습니다.<br><b>달리기</b>를 켜면 캥거루처럼 통통 뜁니다.<br><b>점프</b>를 누르면 달 중력(지구의 6분의 1)이라 높이 떠서 천천히 내려옵니다.<br>화면 오른쪽을 <b>드래그</b>하면 시점이 돌아갑니다.` : `<b>W A S D</b> 또는 방향키로 걷습니다.<br><b>Shift</b>를 누른 채 걸으면 캥거루처럼 통통 뜁니다.<br><b>Space</b>로 점프합니다. 달 중력이라 높이 떠서 천천히 내려옵니다.<br><b>마우스 드래그</b>로 시점을, <b>휠</b>로 거리를 바꿉니다.` },
  { t: '쉬면서 바라보기', b: `${isTouch ? '<b>앉기</b> / <b>눕기</b> 버튼' : '<b>C</b> 앉기 / <b>Z</b> 눕기'}로 쉴 수 있습니다.<br>쉬는 중에 <b>${isTouch ? '지구 보기 / 하늘 보기 버튼' : 'V'}</b>을 누르면 지구나 하늘을 바라보는 시점으로 바뀝니다.<br><br>지구는 <b>실제 시각</b>에 맞춰 자전하고 차고 기웁니다. 행성들은 <b>오늘 실제 위치</b>에 빛점으로 떠 있습니다.` },
  { t: '함께하기', b: `같은 구역에는 최대 20명이 함께 있습니다.<br><b>수신호</b>${isTouch ? '' : '(숫자 1~5)'}: 살려주세요 · 저 여기 있어요 · 가세요 · 자리요 · 안녕하세요<br><b>채팅</b>${isTouch ? '' : '(Enter)'}: 가까이 있는 사람에게만 말풍선이 보입니다.<br><br>기록은 자동으로 저장됩니다. 이 안내는 <b>?</b> 버튼${isTouch ? '' : '이나 H 키'}로 다시 볼 수 있습니다.` },
];
let guidePage = 0;
function openGuide(i) { guidePage = i; keys.clear(); renderGuide(); $('guide').classList.remove('hidden'); }
function closeGuide() { $('guide').classList.add('hidden'); }
function renderGuide() {
  const g = GUIDE[guidePage];
  $('guideT').textContent = g.t; $('guideB').innerHTML = g.b;
  $('guideDots').innerHTML = GUIDE.map((_, i) => `<i class="${i === guidePage ? 'on' : ''}"></i>`).join('');
  $('guidePrev').style.visibility = guidePage ? 'visible' : 'hidden';
  $('guideNext').textContent = guidePage === GUIDE.length - 1 ? '시작하기' : '다음';
}
$('guidePrev').onclick = () => { if (guidePage > 0) { guidePage--; renderGuide(); } };
$('guideNext').onclick = () => { if (guidePage < GUIDE.length - 1) { guidePage++; renderGuide(); } else closeGuide(); };
$('guideSkip').onclick = closeGuide;
$('helpBtn').onclick = () => openGuide(0);

// ---------- 떠나기 / 다시 내리기 ----------
function modalOpen() { return ['guide', 'leaveAsk', 'leftBox', 'mapFull', 'inv', 'blockAsk'].some(isOpen); }
function isOpen(id) { return !$(id).classList.contains('hidden'); }

// ---------- 지도 · 소지품 ----------
const mini = new MiniMap($('mini')), full = new FullMap($('bigmap'));
let invTab = 'pouch';
function closePanel(id) { $(id).classList.add('hidden'); }
function togglePanel(id) {
  const open = !isOpen(id); ['mapFull', 'inv'].forEach(closePanel); $('menu').classList.add('hidden');
  if (!open) return;
  keys.clear(); $(id).classList.remove('hidden');
  if (id === 'inv') renderInventory($('inv'), invTab, progress.inventory, progress.money | 0);
  if (id === 'mapFull') { full.draw(mapState()); renderMapLegend(); }
}
function mapState() {
  return { me: { x: me.pos.x, z: me.pos.z, yaw: me.yaw }, earth: sky.earthDir,
    others: [...others.values()].filter(o => o.target).map(o => ({ x: o.pos.x, z: o.pos.z, n: o.tag.querySelector('.nm').textContent })) };
}
function renderMapLegend() {
  $('mapLegend').innerHTML = VILLAGE_LIST.map(v => `<div><i style="background:${v.color}"></i><b>${v.name}</b> <span class="dim">${v.sub}</span><br><span class="${v.open ? 'ok' : 'dim'}">${v.open ? '✔ ' : '🔒 '}${v.cond}</span></div>`).join('');
}
$('mapBox').onclick = () => togglePanel('mapFull');
if (isTouch) { $('mapBox').querySelector('span').textContent = '지도'; $('mapFull').querySelector('.mhead span').textContent = '위쪽이 북쪽(지구 쪽)'; }
$('mapClose').onclick = () => closePanel('mapFull');
$('invBtn').onclick = () => togglePanel('inv');
$('invClose').onclick = () => closePanel('inv');
document.querySelectorAll('.itab').forEach(b => { b.onclick = () => { invTab = b.dataset.t; renderInventory($('inv'), invTab, progress.inventory, progress.money | 0); }; });
$('menuBtn').onclick = () => { $('menu').classList.toggle('hidden'); $('qMenu').classList.add('hidden'); $('sigMenu').classList.add('hidden'); };
['helpBtn', 'leaveBtn'].forEach(id => $(id).addEventListener('click', () => $('menu').classList.add('hidden')));
function askLeave() { keys.clear(); $('leaveAsk').classList.remove('hidden'); }
$('leaveBtn').onclick = askLeave;
$('stayBtn').onclick = () => $('leaveAsk').classList.add('hidden');
$('goBtn').onclick = () => leaveMoon('bye');
async function leaveMoon(why) {
  $('leaveAsk').classList.add('hidden');
  if (!started) return;
  started = false; keys.clear(); if (me.mode) setMode(null);
  const sess = (performance.now() - sessionStart) / 1000;
  await net.saveProgress(progress);
  await net.leave();
  for (const o of others.values()) { scene.remove(o.astro.group); o.tag.remove(); } others.clear();
  roomNo = 0; roomCount = 1; updateHud();
  away = true; awayT = 0; showPlayUi(false);
  $('leftT').textContent = why === 'lost' ? '연결이 끊겼습니다' : '달을 떠났습니다';
  $('leftB').innerHTML = `이번에 머문 시간 <b>${fmtTime(sess)}</b><br>지금까지 모두 <b>${fmtTime(progress.play_seconds)}</b>`;
  $('leftBox').classList.remove('hidden');
}
$('backBtn').onclick = async () => {
  $('leftBox').classList.add('hidden');
  away = false; showPlayUi(true);
  started = true; lastInput = performance.now();
  progress.milestones.last_join = new Date().toISOString();
  toast('다시 달에 내렸습니다'); await connect();
};
let away = false, awayT = 0;
function showPlayUi(on) {
  $('status').classList.toggle('hidden', !on); $('sideBtns').classList.toggle('hidden', !on);
  if (isTouch) $('mobile').classList.toggle('hidden', !on);
  else $('keys').classList.toggle('hidden', !on);
  $('mapBox').classList.toggle('hidden', !on);
  chatLog.setPlaying(on); if (!on && chatOpen) closeChat();
  if (!on) { $('viewBtn').classList.add('hidden'); $('sigMenu').classList.add('hidden'); $('qMenu').classList.add('hidden'); $('menu').classList.add('hidden'); ['mapFull', 'inv'].forEach(closePanel); }
}
// 조작법 상자 (PC): 접기 상태를 기억
(function keysBox() {
  let folded = false; try { folded = localStorage.getItem('p91_keys_folded') === '1'; } catch { /* 저장 불가 */ }
  const set = f => { folded = f; $('keys').classList.toggle('folded', f); $('keysFold').textContent = f ? '조작법 ▲' : '접기 ▼'; try { localStorage.setItem('p91_keys_folded', f ? '1' : '0'); } catch { /* 저장 불가 */ } };
  $('keysFold').onclick = () => set(!folded); set(folded);
  $('ver').textContent = 'v' + VERSION;
})();
// 창을 닫거나 새로고침할 때 브라우저 확인 창 (문구는 브라우저가 정함)
addEventListener('beforeunload', e => { if (started) { net.saveProgress(progress); e.preventDefault(); e.returnValue = ''; } });

// 저장: 1분마다, 창을 떠날 때
setInterval(() => { if (started) net.saveProgress(progress); }, 60000);
addEventListener('visibilitychange', () => { if (document.hidden && started) net.saveProgress(progress); });

// ---------- 매 프레임 ----------
const clock = new THREE.Clock(); let t = 0, sendT = 0, lastSent = { x: 0, z: 0, r: 0, s: -1 }, hbT = 0;
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();

function updateMe(dt) {
  // 입력 방향 (카메라 기준)
  let ix = 0, iz = 0;
  if (!chatOpen && started && !modalOpen()) {
    if (keys.has('w') || keys.has('arrowup')) iz += 1; if (keys.has('s') || keys.has('arrowdown')) iz -= 1;
    if (keys.has('a') || keys.has('arrowleft')) ix -= 1; if (keys.has('d') || keys.has('arrowright')) ix += 1;
    ix += stick.x; iz -= stick.y;
  }
  const mag = Math.min(1, Math.hypot(ix, iz));
  me.running = isRunning() && mag > 0.15;
  if (mag > 0.15 && me.mode) setMode(null);
  fwd.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)); right.set(-fwd.z, 0, fwd.x);
  const want = tmp.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(right, ix);
  if (want.lengthSq() > 1e-4) want.normalize();
  const speed = (isRunning() ? RUN : WALK) * mag;
  const ctrl = me.onGround ? 8 : 1.2;                       // 공중에서는 방향을 조금만 틀 수 있음
  me.vel.x += (want.x * speed - me.vel.x) * Math.min(1, ctrl * dt);
  me.vel.z += (want.z * speed - me.vel.z) * Math.min(1, ctrl * dt);
  if (mag > 0.15) { const target = Math.atan2(want.x, want.z); let d = target - me.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); me.yaw += d * Math.min(1, dt * 10); }
  me.vel.y -= GRAVITY * dt;
  me.pos.addScaledVector(me.vel, dt);
  // 갈 수 있는 범위
  const dxc = me.pos.x - PLAY_CENTER.x, dzc = me.pos.z - PLAY_CENTER.z, r = Math.hypot(dxc, dzc);
  if (r > PLAY_RADIUS) { me.pos.x = PLAY_CENTER.x + dxc * PLAY_RADIUS / r; me.pos.z = PLAY_CENTER.z + dzc * PLAY_RADIUS / r; if (toastT <= 0) toast('더 가면 길을 잃어요. 아직은 여기까지입니다'); }
  const gy = groundY(me.pos.x, me.pos.z);
  if (me.pos.y <= gy) { if (!me.onGround && me.vel.y < -1.5) stampStep(true); me.pos.y = gy; me.vel.y = 0; me.onGround = true; }
  else if (me.pos.y > gy + 0.05) me.onGround = false;
  // 상태
  const hs = Math.hypot(me.vel.x, me.vel.z);
  me.state = me.mode === 'sit' ? ST.SIT : me.mode === 'lie' ? ST.LIE : !me.onGround ? ST.AIR : hs > 4 ? ST.RUN : hs > 0.4 ? ST.WALK : ST.IDLE;
  if (me.state === ST.RUN && me.onGround) { me.vel.y = 1.1; me.onGround = false; }   // 캥거루처럼 통통
  if (me.onGround && hs > 0.4) { me.stepAcc += hs * dt; if (me.stepAcc > 0.6) { me.stepAcc = 0; stampStep(false); } }
}
function stampStep(both) {
  const s = Math.sin(me.yaw), c = Math.cos(me.yaw);
  const put = side => steps.add(me.pos.x + c * 0.16 * side, me.pos.z - s * 0.16 * side, me.yaw);
  if (both) { put(1); put(-1); } else { put(me.stepSide); me.stepSide *= -1; }
}

function updateCamera(dt) {
  if (away) {
    awayT += dt;
    const e = sky.earthDir, side = new THREE.Vector3(-e.z, 0, e.x).normalize();
    const ang = awayT * 0.04, rise = 18 + Math.min(awayT, 12) * 14;           // 천천히 떠오르며 한 바퀴 도는 궤도
    const want = me.pos.clone().add(new THREE.Vector3(0, rise, 0)).addScaledVector(side, Math.cos(ang) * 60).addScaledVector(new THREE.Vector3(-e.x, 0, -e.z).normalize(), 40 + Math.sin(ang) * 30);
    camera.position.lerp(want, Math.min(1, dt * 0.8));
    const k = THREE.MathUtils.smoothstep(awayT, 0.5, 5);
    const look = me.pos.clone().lerp(camera.position.clone().addScaledVector(e, 600), k);
    camera.lookAt(look);
    return;
  }
  const head = tmp.copy(me.pos); head.y += me.mode === 'lie' ? 0.5 : me.mode === 'sit' ? 0.9 : 1.3;
  if (me.mode === 'lie' && me.view) {
    const eye = me.pos.clone(); eye.y += 0.55;
    camera.position.lerp(eye, Math.min(1, dt * 4));
    const dir = new THREE.Vector3(Math.sin(cam.lookYaw) * Math.cos(cam.lookPitch), Math.sin(cam.lookPitch), Math.cos(cam.lookYaw) * Math.cos(cam.lookPitch));
    camera.lookAt(camera.position.clone().add(dir));
    meAstro.group.visible = false;
    return;
  }
  meAstro.group.visible = true;
  if (me.mode === 'sit' && me.view) {
    // 앉은 뒷모습 너머로 지평선과 지구가 같이 보이게
    const f = new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
    const want = me.pos.clone().addScaledVector(f, -4.2); want.y = Math.max(groundY(want.x, want.z) + 0.6, me.pos.y + 1.9);
    camera.position.lerp(want, Math.min(1, dt * 3));
    const aim = camera.position.clone().add(f.clone().multiplyScalar(Math.cos(0.24)).setY(Math.sin(0.24)));
    camera.lookAt(aim);
    return;
  }
  const off = new THREE.Vector3(-Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), -Math.cos(cam.yaw) * Math.cos(cam.pitch)).multiplyScalar(cam.dist);
  const want = head.clone().add(off);
  const gy = groundY(want.x, want.z) + 0.4; if (want.y < gy) want.y = gy;
  camera.position.lerp(want, Math.min(1, dt * 6));
  camera.lookAt(head.clone().setY(head.y + 1.6));
}

function sendState(dt) {
  if (!net.online) return;
  sendT += dt; hbT += dt;
  const yaw = Math.round(me.yaw * 100) / 100;
  const moved = Math.abs(me.pos.x - lastSent.x) + Math.abs(me.pos.z - lastSent.z) > 0.05 || Math.abs(yaw - lastSent.r) > 0.05 || me.state !== lastSent.s || !me.onGround;
  if ((moved && sendT > 0.2) || hbT > 3) {
    net.sendMove({ p: [+me.pos.x.toFixed(2), +me.pos.y.toFixed(2), +me.pos.z.toFixed(2)], r: yaw, s: me.state });
    lastSent = { x: me.pos.x, z: me.pos.z, r: yaw, s: me.state }; sendT = 0; hbT = 0;
  }
}

const proj = new THREE.Vector3();
function placeTag(tagEl, pos, h, visible) {
  proj.copy(pos); proj.y += h; proj.project(camera);
  const on = visible && proj.z < 1 && Math.abs(proj.x) < 1.2 && Math.abs(proj.y) < 1.2;
  tagEl.style.display = on ? '' : 'none';
  if (on) tagEl.style.transform = `translate(-50%,-100%) translate(${(proj.x + 1) / 2 * innerWidth}px, ${(1 - proj.y) / 2 * innerHeight}px)`, tagEl.style.left = '0', tagEl.style.top = '0';
}
function tickView(o, dt) {
  if (o.signal) { o.signal.t += dt; if (o.signal.t > 2.2) { o.signal = null; o.tag.querySelector('.sig').textContent = ''; } }
  if (o.bubbleT > 0) { o.bubbleT -= dt; if (o.bubbleT <= 0) o.tag.querySelector('.bub').classList.add('hidden'); }
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05); t += dt;
  if (started) {
    updateMe(dt);
    progress.play_seconds += dt;
    if (performance.now() - lastInput < 10000) progress.active_seconds += dt;
    if (me.mode === 'lie') progress.lie_seconds += dt;
    updateHp(dt);
    sendState(dt);
    if (Math.floor(t * 4) !== Math.floor((t - dt) * 4)) updateHud();
    if (Math.floor(t * 10) !== Math.floor((t - dt) * 10)) { mini.draw(mapState()); if (isOpen('mapFull')) full.draw(mapState()); }
  }
  meAstro.group.position.copy(me.pos); meAstro.group.rotation.y = me.yaw;
  animate(meAstro, me.state, t, dt, selfView.signal); tickView(selfView, dt);
  for (const o of others.values()) {
    if (o.target) o.pos.lerp(o.target, Math.min(1, dt * 8));
    o.astro.group.position.copy(o.pos);
    let d = o.yaw - o.astro.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.astro.group.rotation.y += d * Math.min(1, dt * 8);
    o.t += dt; animate(o.astro, o.state, o.t, dt, o.signal); tickView(o, dt);
    placeTag(o.tag, o.pos, o.state === ST.LIE ? 0.8 : 1.9, !!o.target);
  }
  placeTag(myTag, me.pos, me.state === ST.LIE ? 0.8 : 1.9, started && !(me.mode === 'lie' && me.view));
  updateCamera(dt);
  // 하늘·빛
  sky.update(new Date(), false, dt); sky.animate(dt); sky.follow(camera);
  const sunUp = THREE.MathUtils.smoothstep(sky.sunDir.y, -0.04, 0.12);
  sunLight.intensity = 2.3 * sunUp; sunLight.visible = sunUp > 0.01;
  sunLight.target.position.copy(me.pos); sunLight.position.copy(me.pos).addScaledVector(sky.sunDir, 80);
  earthshine.target.position.copy(me.pos); earthshine.position.copy(me.pos).addScaledVector(sky.earthDir, 80);
  earthshine.intensity = 0.35 + 0.35 * (1 - sunUp); ambient.intensity = 0.38 + 0.12 * (1 - sunUp);
  chatLog.update();
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  post.render(scene, camera);
  if (started && !fpsWarned && quality !== 'low') { fpsAcc += dt; fpsN++; if (fpsAcc > 8) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (fps < 24) { fpsWarned = true; toast('화면이 느리면 오른쪽 "그래픽"에서 한 단계 낮춰 보세요', 6); } } }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); post.resize(); });

// ---------- 그래픽 설정 ----------
const post = new Post(renderer, scene, camera);
function applyQuality(q) {
  quality = q; const Q = QUALITY[q]; storeQuality(q);
  PR = Math.min(devicePixelRatio || 1, Q.pr); renderer.setPixelRatio(PR); renderer.setSize(innerWidth, innerHeight);
  sky.stars.material.uniforms.uPx.value = PR;
  renderer.shadowMap.enabled = Q.shadowOn; sunLight.castShadow = Q.shadowOn;
  sunLight.shadow.mapSize.set(Q.shadow, Q.shadow); sunLight.shadow.radius = Q.radius;
  if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => { m.needsUpdate = true; }); } });
  post.apply(Q);
  document.querySelectorAll('#qMenu button').forEach(b => b.classList.toggle('on', b.dataset.q === q));
}
(function qualityMenu() {
  const menu = $('qMenu');
  Object.entries(QUALITY).forEach(([k, v]) => { const b = document.createElement('button'); b.dataset.q = k; b.textContent = `그래픽 ${v.label}`; b.onclick = () => { applyQuality(k); menu.classList.add('hidden'); toast(`그래픽: ${v.label}`); }; menu.appendChild(b); });
  $('gfxBtn').onclick = () => { menu.classList.toggle('hidden'); $('menu').classList.add('hidden'); };
})();
applyQuality(quality);
// 너무 느리면 한 단계 낮추자고 알려 줌 (자동으로 바꾸지는 않음)
let fpsAcc = 0, fpsN = 0, fpsWarned = false;
// 시작 전 배경: 착륙 광장에서 지구 쪽 바라보기
cam.yaw = Math.atan2(sky.earthDir.x, sky.earthDir.z);
me.yaw = cam.yaw;
window.__p91 = { version: VERSION, me, sky, net, camera, cam };
frame();
