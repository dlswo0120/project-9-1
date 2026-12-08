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
import { TrashField } from './trash.js';
import { buildPlaces, nearPlace, PLACES, COLLIDERS } from './buildings.js';
import { Scope, distanceFromMoon, fmtKm, fmtLight, MOON_NAMES } from './scope.js';
import { ITEMS, TOOL, TOOLS, BAG, BAGS, SCOPES, FOODS, stash, priceFactor, setFactor, capOf, loadOf, kgOf, CLEAN_GOAL_KG, RIDDLE_REWARD, CASINO, BOOST } from './economy.js';
import { buildCasino } from './casino.js';
import { Constellations } from './constellations.js';
import { Music } from './music.js';
import { buildUfo, UFO } from './ufo.js';
import { Bank, bankMessage } from './bank.js';
import { SkyTrash } from './skytrash.js';
import { Mine } from './mine.js';
import { South } from './south.js';
import { AVATARS, setAvatar, animateAnimal } from './avatars.js';
import { eclDir } from './sky.js';
import { North, BODIES } from './north.js';
import { Ending } from './ending.js';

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
const trash = new TrashField(scene);
const skyTrash = new SkyTrash(scene, trash.glint);
const mine = new Mine(scene);
const south = new South(scene);
const north = new North(scene);
const casinoHall = buildCasino(scene);
const ufo = buildUfo(scene);
const constellations = new Constellations(sky.root);
const music = new Music();
const ending = new Ending();
const places = buildPlaces(scene);
const scope = new Scope(sky);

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
const me = { batt: 100, coolT: 0, pos: new THREE.Vector3(0, 0, 4), vel: new THREE.Vector3(), yaw: Math.PI, state: ST.IDLE, onGround: true, mode: null, view: false, hp: 100, tired: false, signal: null, runToggle: false, stepAcc: 0, stepSide: 1 };
me.pos.y = groundY(me.pos.x, me.pos.z);
const meAstro = makeAstronaut(SUIT_COLORS[0]); scene.add(meAstro.group);

let progress = null, startedAt = 0, lastInput = performance.now();
const net = new Net();
const bank = new Bank(net);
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
  const a = makeAstronaut(p.c); setAvatar(a, p.a); scene.add(a.group);
  others.set(p.id, { astro: a, pos: new THREE.Vector3(0, -50, 0), target: null, yaw: 0, state: ST.IDLE, signal: null, tag: makeTag(p.n), bubbleT: 0, t: 0 });
  toast(`${p.n} 님이 달에 내렸습니다`);
  chatLog.add({ sys: true, text: !net.online ? `${p.n} 님이 이 구역에 있습니다` : `${p.n} 님이 달에 왔습니다` });
});
net.on('avatar', p => { const o = others.get(p.id); if (o) setAvatar(o.astro, p.a); });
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
  if (e.key === 'Escape') { if (isOpen('blockAsk')) $('blockNo').onclick(); else if (scope.active) closeScope(); else if (skyScope.on) closeSkyScope(); else if (isOpen('trade')) closePanel('trade'); else if (!$('guide').classList.contains('hidden')) closeGuide(); else if (isOpen('mapFull')) closePanel('mapFull'); else if (isOpen('inv')) closePanel('inv'); else if (started) askLeave(); return; }
  if (started && (e.key === 'm' || e.key === 'M' || e.key === 'ㅡ') && !isOpen('guide')) { togglePanel('mapFull'); return; }
  if (started && (e.key === 'i' || e.key === 'I' || e.key === 'ㅑ') && !isOpen('guide')) { togglePanel('inv'); return; }
  if (isOpen('story')) { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); $('stNext').click(); } else if (e.key === 'Escape') closeStory(); return; }
  if (started && fish) { if (['e', 'E', 'ㄷ', ' '].includes(e.key)) { e.preventDefault(); if (!e.repeat) fishHit(); return; } if (e.key === 'Escape') { endFish(false, true); return; } }
  if (started && scope.active && (e.key === 't' || e.key === 'T' || e.key === 'ㅅ')) { closeScope(true); return; }
  if (started && skyScope.on) {
    if (e.key === 't' || e.key === 'T' || e.key === 'ㅅ') { closeSkyScope(); return; }
    if (e.key === '+' || e.key === '=') { skyZoom(0.8); return; }
    if (e.key === '-' || e.key === '_') { skyZoom(1.25); return; }
  }
  if (started && scope.active && (e.key === '+' || e.key === '=')) { scope.zoom(0.8); return; }
  if (started && scope.active && (e.key === '-' || e.key === '_')) { scope.zoom(1.25); return; }
  if (!started || modalOpen()) return;
  if (e.key === 'Enter') { e.preventDefault(); openChat(); return; }
  const k = ({ 'ㄷ': 'e', 'ㅂ': 'q', 'ㅅ': 't' })[e.key] || e.key.toLowerCase(); keys.add(k); lastInput = performance.now();
  if (k === 'e' && !e.repeat) useAction();
  if (k === 'q' && !e.repeat) cycleTool();
  if (k === 't' && !e.repeat) openSkyScope();
  if (k === ' ') { e.preventDefault(); jump(); }
  if (k === 'c') toggleMode('sit');
  if (k === 'z') toggleMode('lie');
  if (k === 'v') toggleView();
  if (k === 'h' || k === '?') openGuide(0);
  if (rhythm && '1234'.includes(k)) { rhythmPress(+k - 1); return; }
  if ('12345'.includes(k)) doSignal(SIGNALS[+k - 1].key);
});
addEventListener('keyup', e => { const k = ({ 'ㄷ': 'e', 'ㅂ': 'q', 'ㅅ': 't' })[e.key] || e.key.toLowerCase(); keys.delete(k); });
addEventListener('blur', () => keys.clear());

// 시점 드래그 (마우스 / 터치 오른쪽 절반)
const cam = { yaw: Math.PI, pitch: 0.16, dist: 7, lookYaw: 0, lookPitch: 0.9 };
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => { skyPts.set(e.pointerId, [e.clientX, e.clientY]); if (!scope.active && !skyScope.on && isTouch && e.clientX < innerWidth * 0.4) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', e => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
  if (scope.active) { scope.drag(dx, dy); return; }
  if (skyScope.on) { skyDrag(e, dx, dy); return; }
  const s = isTouch ? 0.006 : 0.005;
  if (me.mode === 'lie' && me.view) { cam.lookYaw -= dx * s; cam.lookPitch = THREE.MathUtils.clamp(cam.lookPitch - dy * s, 0.05, 1.5); }
  else { cam.yaw -= dx * s; cam.pitch = THREE.MathUtils.clamp(cam.pitch + dy * s, -0.15, 1.2); }
  lastInput = performance.now();
});
addEventListener('pointerup', e => skyPts.delete(e.pointerId)); addEventListener('pointercancel', e => skyPts.delete(e.pointerId));
renderer.domElement.addEventListener('pointerup', e => { if (drag && scope.active && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 8) scopeTap(e.clientX, e.clientY); drag = null; });
renderer.domElement.addEventListener('wheel', e => { if (scope.active) { scope.zoom(e.deltaY > 0 ? 1.12 : 0.89); return; } if (skyScope.on) { skyZoom(e.deltaY > 0 ? 1.12 : 0.89); return; } cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.01, 4.2, 16); }, { passive: true });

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
  const use = $('bUse');
  use.addEventListener('pointerdown', e => { e.preventDefault(); use.setPointerCapture(e.pointerId); useHeld = true; useAction(); lastInput = performance.now(); });
  const up = () => { useHeld = false; }; use.addEventListener('pointerup', up); use.addEventListener('pointercancel', up);
  $('bTool').onclick = () => cycleTool();
})();
let useHeld = false;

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
  me.vel.y = JUMP_V * (isRunning() ? 1.12 : 1) * (progress?.inventory.tools.includes('boost') ? 1.1 : 1); me.onGround = false; progress.jumps++; me.hp -= 4;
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
  $('stMoney').textContent = `🍬 ${(progress.money | 0).toLocaleString()}`;
  const tl = TOOL[progress.inventory.equip];
  $('stTool').textContent = tl ? `${tl.icon} ${tl.name}${tl.key === 'vacuum' ? ` · 배터리 ${Math.round(me.batt)}%` : ''}` : '-';
  $('bTool').textContent = tl ? tl.icon : '✋';
  $('quest').style.top = Math.round($('status').getBoundingClientRect().bottom + 8) + 'px';   // 상태창 바로 아래
  $('stClean').textContent = `🌙 ${(cleanRatio() * 100).toFixed(1)}% · ${bank.soldKg.toFixed(1)}kg`;
  updateQuest(); $('quest').classList.toggle('tutoHide', !!tuto);
  $('tuto').style.top = innerWidth <= 700 ? $('quest').style.top : '';   // 휴대폰: 상태창 바로 아래
}
function updateHp(dt) {
  const juice = performance.now() < (me.juiceUntil || 0) ? 0.5 : 1;   // 당근 주스: 달리기 체력 절반만
  const rate = me.running ? -7 * juice : ({ [ST.IDLE]: 2, [ST.WALK]: 0.5, [ST.RUN]: -7 * juice, [ST.AIR]: 0, [ST.SIT]: 7, [ST.LIE]: 12 }[me.state] ?? 0);   // 캥거루 달리기는 대부분 공중이라 '달리려는 중'으로 셈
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
    await bank.load(progress); setFactor(bank.online ? bank.factor : null); applyTitle();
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
  if (!progress.milestones.guide_seen) { progress.milestones.guide_seen = new Date().toISOString(); progress.milestones.guide_v2 = progress.milestones.guide_seen; startTuto(); }
  else if (!progress.milestones.tuto_hint) { progress.milestones.tuto_hint = 1; setTimeout(() => toast('🎓 새로 생겼어요: 메뉴 → 튜토리얼 · 📘 설명서(H)', 6), 6000); }
  progress.milestones.guide_v3 ||= new Date().toISOString();
  bank.daily(progress).then(b => { if (b) { toast(`☀️ 오늘 첫 방문 보너스 +${b} 별사탕`, 4); updateHud(); save(); } }).catch(() => {});
  await connect();
}
async function connect() {
  sessionStart = performance.now();
  setAvatar(meAstro, avatarOwned(progress.milestones.avatar) ? progress.milestones.avatar : 'astro');
  const ok = await net.join({ nickname: progress.nickname, suit_color: progress.suit_color, avatar: meAstro.kind });
  if (!ok) toast('다른 사람과 연결하지 못했습니다. 혼자서도 둘러볼 수 있습니다', 5);
}
let sessionStart = 0;

// ---------- 시작 전 이야기 (처음 한 번, 메뉴에서 다시 보기) ----------
const STORY = [
  { t: '별이 사라진 밤', b: '머지않은 미래.\n지구의 밤하늘에서 별이 하나둘 사라졌습니다.\n고장 난 위성과 로켓 조각이 궤도를 가득 메워,\n올려다보면 반짝이는 건 <b>쓰레기</b>뿐이었습니다.\n사람들은 말했습니다. "이제 하늘은 별 볼 일 없어."' },
  { t: '쓰레기가 떨어지는 곳', b: '궤도에서 밀려난 쓰레기는 하나둘 <b>달</b>로 떨어졌습니다.\n조용하던 달은 어느새\n태양계에서 가장 큰 쓰레기장이 되었습니다.' },
  { t: '달토끼 방앗간', b: '그래도 달에는 아직 떡을 찧는 토끼 둘이 살고 있었습니다.\n꼼꼼한 토끼와 대충 토끼.\n둘은 주워 온 쓰레기를 빻고 또 빻아\n반짝이는 <b>별사탕</b>으로 바꿔 줍니다.' },
  { t: 'Project 9+1', b: '그렇게 시작된 계획이 있습니다.\n달을 치우고, 별사탕으로 망원경을 한 단계씩 바꾸며\n지구에서 해왕성까지 <b>아홉 개의 천체</b>를 다시 바라보는 일.\n이름하여 <b>Project 9+1</b>.' },
  { t: '+1', b: '+1이 무엇인지는 아무도 알려 주지 않습니다.\n북쪽 천문대의 석판에는 아홉 개의 자리와\n<b>빈칸 하나</b>가 그려져 있을 뿐입니다.\n작고 하찮아 목록에서 지워졌지만,\n여전히 저 멀리 있는 무언가.' },
  { t: '당신의 차례', b: '당신이 주운 쓰레기 한 조각, 바라본 행성 하나,\n그리고 이곳에서 보낸 시간은 모두 기록됩니다.\n언젠가 다시, <b>별 볼 일</b>이 생기도록.\n\n이제 달에 내릴 시간입니다.' },
];
let storyPage = 0;
let storyFromStart = false;
function openStory() { storyPage = 0; keys.clear(); renderStory(); $('story').classList.remove('hidden'); document.body.classList.add('storyOn'); }
function closeStory() { if (storyFromStart) { storyFromStart = false; showIntroForm(); } $('story').classList.add('hidden'); document.body.classList.remove('storyOn'); try { localStorage.setItem('p91_story_seen', '1'); } catch { /* 저장 불가 */ } if (progress) progress.milestones.story_seen ||= new Date().toISOString(); }
function renderStory() {
  const p = STORY[storyPage];
  $('stNo').textContent = `${storyPage + 1} / ${STORY.length}`;
  $('stT').innerHTML = p.t; $('stB').innerHTML = p.b;
  for (const el of [$('stT'), $('stB')]) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }   // 넘길 때마다 다시 떠오르게
  $('stDots').innerHTML = STORY.map((_, i) => `<i class="${i === storyPage ? 'on' : ''}"></i>`).join('');
  const last = storyPage === STORY.length - 1;
  $('stNext').textContent = last ? (started ? '닫기' : '🚀 달에 내리기') : '다음';
  $('stSkip').classList.toggle('hidden', last);
}
$('stNext').onclick = () => { if (storyPage < STORY.length - 1) { storyPage++; renderStory(); } else closeStory(); };
$('stSkip').onclick = closeStory;
$('story').addEventListener('keydown', e => e.stopPropagation());
$('storyBtn').onclick = () => { $('menu').classList.add('hidden'); openStory(); };
$('avatarBtn').onclick = () => { $('menu').classList.add('hidden'); if (progress) openTrade('avatar'); };
// 처음 온 사람: 시작 화면 → 터치하여 시작 → 이야기 → 닉네임 입력 순서 (이야기는 tapStart에서 엶)
const storyUnseen = () => { try { return !localStorage.getItem('p91_story_seen'); } catch { return true; } };

// ---------- 안내(튜토리얼) ----------
const GUIDE = [
  { t: '어서 와요, 달 청소부', i: '🌙', b: `오래전부터 사람들이 버린 위성 조각과 볼트가 달에 쌓였습니다.<br>쓰레기를 주워 팔고, 그 돈으로 망원경을 하나씩 바꾸며 <b>지구부터 해왕성까지</b> 차례로 바라보는 게임입니다.<br><br><span class="dim">지금 열려 있는 것: 쓰레기 줍기 · 달토끼 방앗간 · 상점 · 망원경 1~3단계(지구·금성·화성) · 낚싯대 · 서쪽 광산</span>` },
  { t: '움직이기', i: '🕹', b: isTouch ? `<b>왼쪽 조이스틱</b>으로 걷습니다.<br><b>달리기</b>를 켜면 캥거루처럼 통통 뜁니다.<br><b>점프</b>를 누르면 달 중력(지구의 6분의 1)이라 높이 떠서 천천히 내려옵니다.<br>화면 오른쪽을 <b>드래그</b>하면 시점이 돌아갑니다.` : `<b>W A S D</b> 또는 방향키로 걷습니다.<br><b>Shift</b>를 누른 채 걸으면 캥거루처럼 통통 뜁니다.<br><b>Space</b>로 점프합니다. 달 중력이라 높이 떠서 천천히 내려옵니다.<br><b>마우스 드래그</b>로 시점을, <b>휠</b>로 거리를 바꿉니다.` },
  { t: '줍고 팔기', i: '🧹', b: `달에 <b>반짝이는 더미</b>가 쓰레기입니다. 지도에는 노란 점으로 보입니다.<br>다가가서 ${isTouch ? '<b>줍기</b> 버튼' : '<b>E</b>'}를 누르면 손에 든 도구로 줍습니다.<br>· 🧹 <b>쓰레받기</b>(기본): 주변 작은 조각을 한 번에 쓸어 담기<br>· ✋ <b>맨손</b>: 하나씩 줍기 · 🌀 <b>청소기</b>(상점): 누르고 있으면 빨아들이기<br>도구는 ${isTouch ? '<b>도구</b> 버튼' : '<b>Q</b>'}로 바꿉니다.<br><br>주머니(3kg)가 차면 <b>🐰 달토끼 방앗간</b>에 가서 별사탕으로 바꾸세요. 매입가는 하루에 한 번 바뀝니다. 많이 팔수록 <b>달 청소도</b>가 올라갑니다.` },
  { t: '낚시와 광산', i: '🎣', b: `🎣 <b>낚싯대</b>(상점 ${TOOL.rod.price.toLocaleString()}): 하늘에 떠다니는 위성 쓰레기 아래에서 ${isTouch ? '<b>낚기</b>' : '<b>E</b>'}로 줄을 던집니다. 움직이는 표시가 <b>초록 칸</b>에 오면 다시 누르세요. 두 번 맞추면 낚고, 세 번 놓치면 날아갑니다.<br><br>⛏️ <b>곡괭이</b>(상점 ${TOOL.pick.price.toLocaleString()}): <b>서쪽 마을 우주 광산</b>의 빛나는 광맥을 여러 번 내려쳐 광물을 캡니다. 결정 색깔로 광물을 알 수 있어요(하늘색이 가장 귀한 헬륨-3).<br>서쪽 마을은 <b>청소기와 곡괭이</b>가 있어야 들어갈 수 있습니다.<br><br>🎒 무거운 것을 많이 담으려면 <b>가방</b>이 필요합니다. 큰 가방은 망원경 단계가 오를 때 열립니다.` },
  { t: '망원경으로 보기', i: '🔭', b: `${isTouch ? '<b>🔭 망원경</b> 버튼' : '<b>T</b>'}으로 망원경을 엽니다. 먼저 <b>하늘을 확대해서</b> 별자리와 빛점으로 떠 있는 행성을 둘러볼 수 있어요(드래그로 둘러보기, 휠·두 손가락·＋−로 확대).<br><b>관측할 수 있는 행성</b> 목록이나 하늘의 행성 이름표를 누르면 그 행성을 자세히 봅니다. 처음에는 <b>지구</b>를 볼 수 있습니다.<br>맨눈으로는 빛점이던 행성이 망원경으로는 <b>실제 사진 표면·오늘의 실제 모양</b>으로 보입니다.<br><br>행성마다 <b>관측 미션</b>이 있습니다. 미션을 마치면 <b>🛒 상점</b>에서 다음 망원경을 살 수 있습니다.<br>망원경은 지구 → 금성 → 화성 → 수성 → 태양 → 목성 → 토성 → 천왕성 → 해왕성, 모두 <b>9단계</b>입니다. 관측을 마치면 보상 별사탕도 받아요.<br><span class="dim">망원경 이름(1.3광초, 2.1광분…)은 그 행성이 가장 가까울 때 빛이 달까지 오는 시간입니다.</span>` },
  { t: '쉬면서 바라보기', i: '🛌', b: `${isTouch ? '<b>앉기</b> / <b>눕기</b> 버튼' : '<b>C</b> 앉기 / <b>Z</b> 눕기'}로 쉴 수 있습니다.<br>쉬는 중에 <b>${isTouch ? '지구 보기 / 하늘 보기 버튼' : 'V'}</b>을 누르면 지구나 하늘을 바라보는 시점으로 바뀝니다.<br><br>지구는 <b>실제 시각</b>에 맞춰 자전하고 차고 기웁니다. 행성들은 <b>오늘 실제 위치</b>에 빛점으로 떠 있습니다.` },
  { t: '마을 안내', i: '🏘', b: `달에는 네 마을이 있습니다. 모두 걸어서 가 볼 수 있지만, 들어가려면 조건이 필요한 곳도 있어요. 지도(${isTouch ? '지도 버튼' : 'M'})에 위치와 조건이 나옵니다.<br><br>🐰 <b>동쪽 마을</b>(시작): 달토끼 방앗간 · 상점 · 스핑크스 토끼<br>⛏️ <b>서쪽 마을</b>: 우주 광산 · 달빛 카지노 — <b>청소기와 곡괭이</b>가 있으면 열림<br>🐮 <b>남쪽 마을</b>: 우주 농장 · 숨은 보석 · 쿼카 — <b>화성 관측</b>을 마치면 열림<br>🔭 <b>북쪽 마을</b>: 천문대 석판 · 위성 무덤 · 전망 언덕 — <b>목성 관측 + 동물 모습 하나</b>로 열림<br><br><span class="dim">스핑크스 토끼의 입 속 터널은 서쪽 광산으로 바로 이어집니다(광산이 열린 뒤).</span>` },
  { t: '숨은 것과 동물 모습', i: '🐾', b: `🐇 <b>스핑크스 토끼 수수께끼</b>: 하루 한 문제, 기회 3번. 맞히면 +200 별사탕<br>💎 <b>숨은 보석</b>: 남쪽 마을 어딘가, 매일 자리가 바뀝니다. 가까이 가야 보여요. +500<br>🥛 <b>농장 음식</b>: 우유(체력 +50), 당근 주스(5분 동안 달릴 때 체력 절반)<br>⛸️ <b>공중 회전</b>: 점프한 채로 몸을 빙글빙글 돌리면 피겨스케이팅처럼 회전 수에 따라 점수가 나와요. 트리플 악셀(3.5회전)에 도전해 보세요<br>🚀 <b>우주복 부스터</b>: 상점에서 사면 걷기·달리기가 1.4배 빨라져요<br><br><b>동물 모습</b>(메뉴 → 🐾 내 모습)<br>🐰 토끼: 수수께끼를 누적 7일 맞히기<br>🦦 수달: 하늘을 떠다니는 수달의 보물 돌을 낚싯대로 낚아 10번 돌려주기<br>🐹 쿼카: 농장 쿼카 옆에서 다른 사람 2~4명과 단체 사진<br>🐬 돌고래: 누워서 돌고래자리를 찾고, 돌고래 소리를 따라 하기` },
  { t: '달빛 카지노', i: '🎰', b: `서쪽 마을 광산 옆에 있습니다. 한 판에 10~300 별사탕을 걸 수 있어요.<br><br>⚫⚪ <b>홀짝</b>: 운석 조각 1~20개, 홀일까 짝일까? 맞히면 1.9배<br>🎰 <b>슬롯머신</b>: 7·7·7이면 200배. 7 하나만 나와도 2배<br><br>평균 환급률은 약 95%라서 <b>오래 할수록 조금씩 잃습니다</b>. 운은 서버가 정해서 누구도 조작할 수 없어요. 별사탕을 버는 진짜 방법은 청소와 광산입니다.` },
  { t: '하늘의 별자리', i: '✨', b: `밤하늘에 실제 별 위치로 그린 별자리가 하나씩 떠올랐다가 천천히 사라집니다.<br>오리온 · 북두칠성 · 카시오페이아 · 백조 · 거문고 · 사자 · 전갈 · 남십자자리가 차례로 나와요.<br><br>${isTouch ? '<b>눕기</b> 뒤 <b>하늘 보기</b>' : '<b>Z</b>로 누운 뒤 <b>V</b>'}를 누르면 하늘을 넓게 볼 수 있습니다. 달에는 공기가 없어서 낮에도 별이 보여요.<br><span class="dim">숨겨진 별자리도 하나 있다는 소문이 있습니다.</span>` },
  { t: '함께하기', i: '💬', b: `같은 구역에는 최대 20명이 함께 있습니다.<br><b>수신호</b>${isTouch ? '' : '(숫자 1~5)'}: 살려주세요 · 저 여기 있어요 · 가세요 · 자리요 · 안녕하세요<br><b>채팅</b>${isTouch ? '' : '(Enter)'}: 같은 구역 모두의 기록창에 남고, 가까운 사람에게는 말풍선으로도 보입니다.<br><br>기록은 자동으로 저장됩니다. 이 안내는 <b>?</b> 버튼${isTouch ? '' : '이나 H 키'}로 다시 볼 수 있습니다.` },
];
let guidePage = 0;
function openGuide(i) { guidePage = i; keys.clear(); renderGuide(); $('guide').classList.remove('hidden'); }
function closeGuide() { $('guide').classList.add('hidden'); }
function renderGuide() {
  const g = GUIDE[guidePage];
  $('guideT').textContent = g.t; $('guideB').innerHTML = g.b;
  $('guideDots').innerHTML = GUIDE.map((g, i) => `<button data-gp="${i}" class="${i === guidePage ? 'on' : ''}">${g.i} ${g.t}</button>`).join('');
  $('guideDots').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('guidePrev').style.visibility = guidePage ? 'visible' : 'hidden';
  $('guideNext').textContent = guidePage === GUIDE.length - 1 ? '닫기' : '다음';
}
$('guidePrev').onclick = () => { if (guidePage > 0) { guidePage--; renderGuide(); } };
$('guideNext').onclick = () => { if (guidePage < GUIDE.length - 1) { guidePage++; renderGuide(); } else closeGuide(); };
$('guideSkip').onclick = closeGuide;
$('guideDots').onclick = e => { const b = e.target.closest('[data-gp]'); if (b) { guidePage = +b.dataset.gp; renderGuide(); } };
$('helpBtn').onclick = () => openGuide(0);

// ---------- 떠나기 / 다시 내리기 ----------
function modalOpen() { return ['guide', 'leaveAsk', 'leftBox', 'mapFull', 'inv', 'blockAsk', 'trade', 'scopeUi', 'skyUi', 'fishUi', 'story', 'ending'].some(isOpen); }
function isOpen(id) { return !$(id).classList.contains('hidden'); }

// ---------- 지도 · 소지품 ----------
const mini = new MiniMap($('mini')), full = new FullMap($('bigmap'));
let invTab = 'pouch';
function closePanel(id) { $(id).classList.add('hidden'); }
function togglePanel(id) {
  const open = !isOpen(id); ['mapFull', 'inv', 'trade'].forEach(closePanel); $('menu').classList.add('hidden');
  if (!open) return;
  keys.clear(); $(id).classList.remove('hidden');
  if (id === 'inv') renderInv();
  if (id === 'mapFull') { full.draw(mapState()); renderMapLegend(); }
}
function mapState() {
  return { me: { x: me.pos.x, z: me.pos.z, yaw: me.yaw }, earth: sky.earthDir, places: PLACES, piles: trash.pileSpots(), sky: skyTrash.spots(), westOpen: !!progress && westOpen(), southOpen: !!progress && !!obs().mars, northOpen: !!progress && northOpen(),
    others: [...others.values()].filter(o => o.target).map(o => ({ x: o.pos.x, z: o.pos.z, n: o.tag.querySelector('.nm').textContent })) };
}
function renderMapLegend() {
  const ok = v => v.open || (v.key === 'west' && westOpen());
  $('mapLegend').innerHTML = VILLAGE_LIST.map(v => `<div><i style="background:${v.color}"></i><b>${v.name}</b> <span class="dim">${v.sub}</span><br><span class="${ok(v) ? 'ok' : 'dim'}">${ok(v) ? '✔ ' : '🔒 '}${v.cond}</span></div>`).join('')
    + `<div class="dim" style="grid-column:1/-1">🟡 바닥 쓰레기 · 🔵 하늘 쓰레기(낚싯대) · 🐰 방앗간 · 🛒 상점</div>`;
}
$('mapBox').onclick = () => togglePanel('mapFull');
if (isTouch) { $('mapBox').querySelector('span').textContent = '지도'; $('mapFull').querySelector('.mhead span').textContent = '위쪽이 북쪽 · 두 손가락으로 확대'; }
$('mapClose').onclick = () => closePanel('mapFull');
$('mapZoomIn').onclick = () => full.zoomBy(1.5); $('mapZoomOut').onclick = () => full.zoomBy(1 / 1.5);
$('mapMe').onclick = () => full.centerOn(me.pos.x, me.pos.z); $('mapReset').onclick = () => full.reset();
$('invBtn').onclick = () => togglePanel('inv');
$('invClose').onclick = () => closePanel('inv');
document.querySelectorAll('.itab').forEach(b => { b.onclick = () => { invTab = b.dataset.t; renderInv(); }; });
function renderInv() { renderInventory($('inv'), invTab, progress.inventory, progress.money | 0, isTouch, `${(cleanRatio() * 100).toFixed(1)}% (판 쓰레기 ${bank.soldKg.toFixed(1)}kg / ${CLEAN_GOAL_KG}kg)`); }
$('invBody').addEventListener('click', e => { const b = e.target.closest('.equip'); if (b) { equipTool(b.dataset.k); renderInv(); } });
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
  $('quest').classList.toggle('hidden', !on); if (!on) $('actHint').classList.add('hidden');
  if (!on) { $('viewBtn').classList.add('hidden'); $('sigMenu').classList.add('hidden'); $('qMenu').classList.add('hidden'); $('menu').classList.add('hidden'); ['mapFull', 'inv', 'trade'].forEach(closePanel); if (scope.active) closeScope(true); if (skyScope.on) closeSkyScope(); }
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

// ---------- 1단계: 줍기 · 팔기 · 사기 · 망원경 ----------
const st = () => (progress.milestones.stats ||= { picked: 0, kg: 0, earned: 0, spent: 0, sold: 0 });
const obs = () => (progress.milestones.obs ||= {});
const KEY = k => isTouch ? '' : `<kbd>${k}</kbd>`;
let fullWarnT = 0, hintKey = '', nearTrashSeen = false;
const save = () => net.saveProgress(progress);

function equipTool(k, quiet) {
  const inv = progress.inventory; if (!inv.tools.includes(k)) return;
  inv.equip = k; updateHud();
  const ms = progress.milestones; ms.equipped ||= {};
  if (!quiet) toast(`${TOOL[k].icon} ${TOOL[k].name}을(를) 들었습니다`);
  if (!ms.equipped[k] && TOOL[k].how) { ms.equipped[k] = 1; setTimeout(() => toast(TOOL[k].how(isTouch).replace(/<[^>]+>/g, ''), 7), quiet ? 0 : 1600); }
}
function cycleTool() {
  if (!started || modalOpen()) return;
  const inv = progress.inventory, own = TOOLS.filter(t => inv.tools.includes(t.key) && !t.later && !t.passive).map(t => t.key);
  equipTool(own[(own.indexOf(inv.equip) + 1) % own.length]);
}
// 주머니·가방에 담기. 못 담으면 false
function collect(it) {
  const where = stash(progress.inventory, it.k);
  if (!where) { if (performance.now() - fullWarnT > 4000) { fullWarnT = performance.now(); toast(progress.inventory.bag ? '주머니와 가방이 가득 찼어요. 달토끼 방앗간에서 파세요' : '주머니가 가득 찼어요(3kg). 달토끼 방앗간에서 파세요'); } return false; }
  trash.take(it, progress.inventory.equip === 'vacuum' ? 1.6 : 1);
  const S = st(); S.picked++; S.kg = +(S.kg + ITEMS[it.k].kg).toFixed(2);
  if (S.picked === 1) toast(`${ITEMS[it.k].icon} ${ITEMS[it.k].name}을(를) 주웠습니다! 주머니가 차면 달토끼 방앗간(🐰)에서 팔 수 있어요`, 6);
  return true;
}
// E / 줍기 버튼: 가게 앞이면 가게, 아니면 손에 든 도구 쓰기
const westOpen = () => ['vacuum', 'pick'].every(k => progress.inventory.tools.includes(k));
function useAction() {
  if (fish) { fishHit(); return; }
  if (!started || modalOpen()) return;
  const pl = nearPlace(me.pos.x, me.pos.z);
  if (pl) { openTrade(pl.key); return; }
  if (southAction()) return;
  if (northAction()) return;
  if (ufoAction()) return;
  if (me.mode) setMode(null);
  const tool = progress.inventory.equip;
  if (tool === 'vacuum') return;                                   // 청소기는 누르고 있는 동안 updateWork에서
  if (me.coolT > 0) return;
  if (tool === 'rod') {
    if (south.otterReach(me.pos)) { startFish({ otter: true }); return; }
    const d = skyTrash.nearest(me.pos);
    if (d) startFish(d); else toast(skyTrash.nearest(me.pos, 30) ? '조금 더 가까이(9m 안) 가서 던지세요' : '하늘에 반짝이며 떠다니는 위성 쓰레기를 찾아보세요 (지도에 하늘색 점)', 2.5);
    return;
  }
  if (tool === 'pick') {
    const n = mine.nearest(me.pos);
    if (!n) { toast(mine.inside(me.pos.x, me.pos.z, 30) ? '빛나는 결정이 박힌 광맥 바로 앞에서 캐세요' : '곡괭이는 서쪽 마을 우주 광산에서 씁니다', 2.5); return; }
    me.coolT = 0.55;
    const got = mine.hit(n);
    if (got) { const where = stash(progress.inventory, got); if (where) { const S = st(); S.mined = (S.mined || 0) + 1; toast(`⛏️ ${ITEMS[got].icon} ${ITEMS[got].name}을(를) 캤습니다!`, 2.5); } else toast('가방이 가득 찼어요. 달토끼 방앗간에서 파세요', 3); updateHud(); }
    return;
  }
  if (tool === 'dustpan') {
    const small = trash.within(me.pos, 2.4, true);
    if (small.length) { let n = 0; for (const it of small) if (collect(it)) n++; if (n) { me.coolT = 1.6; if (n > 1) toast(`🧹 작은 조각 ${n}개를 쓸어 담았습니다`, 1.6); } updateHud(); return; }
  }
  const it = trash.nearest(me.pos, 1.7);
  if (it) { if (collect(it)) me.coolT = 1.5; updateHud(); return; }
  const far = trash.nearest(me.pos, 8);
  toast(far ? '조금 더 가까이 가서 주워 보세요' : '주변에 주울 것이 없어요. 반짝이는 더미를 찾아보세요 (지도에 노란 점)', 2.5);
}
function updateWork(dt) {
  const now = performance.now(), rdt = Math.min(1, (now - (me.lastWork || now)) / 1000); me.lastWork = now;
  me.coolT = Math.max(0, me.coolT - rdt);                             // 화면이 느린 기기에서도 실제 시간대로
  const inv = progress.inventory, holding = (keys.has('e') || useHeld) && !modalOpen() && !chatOpen;
  if (inv.equip === 'vacuum') {
    if (holding && me.batt > 0 && !me.vacRest) {
      me.batt = Math.max(0, me.batt - 1.6 * dt);                 // 2단계: 배터리 조금 더 오래
      for (const it of trash.within(me.pos, 5)) if (!collect(it)) break;
      if (me.batt <= 0) { me.vacRest = true; toast('청소기 배터리가 다 됐어요. 쓰지 않으면 다시 찹니다', 3); }
    } else { me.batt = Math.min(100, me.batt + 4 * dt); if (me.vacRest && me.batt >= 30) me.vacRest = false; }
  }
  // 안내: 가게 / 가장 가까운 쓰레기
  if (Math.floor(t * 8) === Math.floor((t - dt) * 8)) return;
  const pl = nearPlace(me.pos.x, me.pos.z); let hint = '', btn = '줍기';
  const tl = inv.equip, special = tl === 'rod' || tl === 'pick';
  const near = special ? null : trash.nearest(me.pos, 6);
  trash.showRing(pl ? null : near);
  if (fish) { hint = ''; btn = '당기기'; }
  else if (Math.hypot(me.pos.x - UFO.x, me.pos.z - UFO.z) < UFO.r) { hint = `${KEY('E')}🛸 추락한 우주선 살펴보기`; btn = '보기'; }
  else if (pl) { hint = `${KEY('E')}${pl.icon} ${pl.name} · ${pl.key === 'mill' ? '쓰레기 팔기' : '도구·망원경 사기'}`; btn = pl.key === 'mill' ? '팔기' : '사기'; }
  else if (tl === 'rod') {
    btn = '낚기'; const d = skyTrash.nearest(me.pos), far = d ? null : skyTrash.nearest(me.pos, 30);
    hint = d ? `${KEY('E')}🎣 줄 던지기 · 위성 쓰레기` : far ? `🎣 위성 쓰레기 아래로 가세요 (${Math.round(Math.hypot(far.g.position.x - me.pos.x, far.g.position.z - me.pos.z) - 9)}m 더)` : '';
  } else if (tl === 'pick') {
    btn = '캐기'; const n = mine.nearest(me.pos);
    hint = n ? `${KEY('E')}⛏️ 캐기 · ${ITEMS[n.kind].icon} ${ITEMS[n.kind].name} (${n.hp}번 더)` : mine.inside(me.pos.x, me.pos.z) ? '⛏️ 빛나는 광맥 앞으로 가세요' : '';
  }
  else if (near) {
    if (!nearTrashSeen && !st().picked) { nearTrashSeen = true; toast(isTouch ? '반짝이는 쓰레기 옆에서 줍기 버튼을 눌러 보세요' : '반짝이는 쓰레기 옆에서 E 키를 눌러 보세요', 5); }
    const tool = inv.equip, small = trash.within(me.pos, 2.4, true).length, one = trash.nearest(me.pos, 1.7);
    if (tool === 'vacuum') { const n = trash.within(me.pos, 5).length; hint = me.vacRest ? `🌀 배터리 충전 중 ${Math.round(me.batt)}%` : n ? `${KEY('E')}누르고 있기 · 빨아들이기 (${n}개)` : '🌀 쓰레기 5m 안으로 다가가세요'; btn = '빨기'; }
    else if (tool === 'dustpan' && small > 1) { hint = `${KEY('E')}🧹 쓸어 담기 · 작은 조각 ${small}개`; btn = '쓸기'; }
    else if (one) hint = `${KEY('E')}✋ 줍기 · ${ITEMS[one.k].icon} ${ITEMS[one.k].name}`;
    else hint = '조금 더 가까이 가세요';
  }
  if (hint !== hintKey) { hintKey = hint; $('actHint').innerHTML = hint; $('actHint').classList.toggle('hidden', !hint || modalOpen()); }
  $('bUse').textContent = btn;
  if (inv.equip === 'vacuum' && Math.floor(t * 2) !== Math.floor((t - dt) * 2)) updateHud();
}

// ── 낚싯대: 하늘 쓰레기 낚기 미니게임 ──
let fish = null;
function startFish(d) {
  keys.clear(); if (me.mode) setMode(null);
  fish = { d, hits: 0, miss: 0, x: 0, dir: 1, speed: (0.75 + Math.random() * 0.2) * (isTouch ? 0.85 : 1), zone: newZone(0.24) };   // 휴대폰은 조금 느리게
  if (!d.otter) skyTrash.hook(d); $('fishUi').classList.remove('hidden'); $('actHint').classList.add('hidden'); renderFish();
}
function newZone(w) { const a = 0.08 + Math.random() * (0.84 - w); return [a, a + w]; }
function renderFish() {
  if (!fish) return;
  $('fishZone').style.left = fish.zone[0] * 100 + '%'; $('fishZone').style.width = (fish.zone[1] - fish.zone[0]) * 100 + '%';
  $('fishMark').style.left = fish.x * 100 + '%';
  $('fishCnt').innerHTML = `${'●'.repeat(fish.hits)}${'○'.repeat(2 - fish.hits)} <span class="dim">· 놓침 ${'✕'.repeat(fish.miss)}${'·'.repeat(3 - fish.miss)}</span>`;
}
function fishHit() {
  if (!fish) return;
  if (fish.x >= fish.zone[0] && fish.x <= fish.zone[1]) {
    fish.hits++;
    if (fish.hits >= 2) { endFish(true); return; }
    fish.zone = newZone(0.18); fish.speed *= 1.25; toast('🎣 걸렸어요! 한 번 더!', 1.2);
  } else {
    fish.miss++;
    if (fish.miss >= 3) { endFish(false); return; }
    toast('놓쳤어요. 초록 칸에 들어왔을 때 누르세요', 1.5);
  }
  renderFish();
}
function endFish(ok, quiet) {
  if (!fish) return;
  const d = fish.d; fish = null; $('fishUi').classList.add('hidden'); hintKey = '#';
  if (d.otter) {
    if (ok) { south.otter.state = 'follow'; toast('🦦 수달의 보물 돌을 낚았어요! 수달이 따라와요. 수달 옆에서 E로 돌려주세요', 5); }
    else if (!quiet) toast('🦦 수달이 돌을 꼭 쥐고 놓지 않았어요', 2.5);
    return;
  }
  if (!ok) { skyTrash.release(d, false); if (!quiet) toast('위성 쓰레기가 멀리 날아갔어요', 2.5); return; }
  const k = skyTrash.pickItem();
  if (!stash(progress.inventory, k)) { skyTrash.release(d, false); toast('가방이 가득 차서 놓쳤어요. 방앗간에서 먼저 파세요', 3); return; }
  skyTrash.release(d, true); const S = st(); S.fished = (S.fished || 0) + 1;
  toast(`🎣 ${ITEMS[k].icon} ${ITEMS[k].name}을(를) 낚았습니다!`, 3); updateHud();
}
function updateFish(dt) {
  if (!fish) return;
  fish.x += fish.dir * fish.speed * dt;
  if (fish.x > 1) { fish.x = 1; fish.dir = -1; } if (fish.x < 0) { fish.x = 0; fish.dir = 1; }
  $('fishMark').style.left = fish.x * 100 + '%';
}
$('fishCancel').onclick = () => endFish(false, true);
$('fishBar').addEventListener('pointerdown', e => { e.preventDefault(); fishHit(); });




// ── 튜토리얼: 직접 해 보면서 하나씩 ──
const TUTO = [
  { t: '걸어 보기', d: () => isTouch ? '왼쪽 <b>조이스틱</b>을 밀어 몇 걸음 걸어 보세요.' : '<b>W A S D</b>(또는 방향키)로 몇 걸음 걸어 보세요.', start: () => ({ x: me.pos.x, z: me.pos.z }), done: b => Math.hypot(me.pos.x - b.x, me.pos.z - b.z) > 6 },
  { t: '점프', d: () => `${isTouch ? '<b>점프</b> 버튼' : '<b>Space</b>'}를 눌러 보세요. 달은 중력이 약해서 높이 떠올라요.`, start: () => progress.jumps | 0, done: b => (progress.jumps | 0) > b },
  { t: '둘러보기', d: () => isTouch ? '화면 오른쪽을 <b>드래그</b>해서 주위를 둘러보세요.' : '<b>마우스를 드래그</b>해서 주위를 둘러보세요.', start: () => ({ y: cam.yaw, sum: 0 }), done: b => { b.sum += Math.abs(cam.yaw - b.y); b.y = cam.yaw; return b.sum > 1.2; } },
  { t: '쓰레기 줍기', d: () => `빛기둥이 가리키는 <b>반짝이는 더미</b>로 가서 ${isTouch ? '<b>줍기</b> 버튼' : '<b>E</b>'}를 누르세요.`, start: () => st().picked | 0, done: b => (st().picked | 0) > b, target: () => { const it = trash.nearest(me.pos, 200); return it && { x: it.x, z: it.z }; } },
  { t: '방앗간에 팔기', d: () => `주운 쓰레기를 <b>🐰 달토끼 방앗간</b>에 가져가 ${isTouch ? '<b>줍기</b> 버튼' : '<b>E</b>'}로 열고 <b>팔기</b>를 누르세요. 별사탕으로 바꿔 줘요.`, start: () => st().sold | 0, done: b => (st().sold | 0) > b, target: () => PLACES.find(p => p.key === 'mill') },
  { t: '상점 구경', d: () => '<b>🛒 상점</b>에 가 보세요. 도구·가방·다음 망원경을 여기서 삽니다.', start: () => 0, done: () => tradeKey === 'shop' && isOpen('trade'), target: () => PLACES.find(p => p.key === 'shop') },
  { t: '망원경 열기', d: () => `${isTouch ? '<b>🔭 망원경</b> 버튼' : '<b>T</b>'}을 눌러 망원경을 열고, <b>관측할 수 있는 행성</b> 목록에서 <b>지구</b>를 눌러 보세요. 행성마다 작은 관측 미션이 있어요.`, start: () => 0, done: () => scope.active },
  { t: '누워서 하늘 보기', d: () => isTouch ? '<b>눕기</b>를 누른 뒤 <b>하늘 보기</b>를 눌러 보세요. 별자리가 떠올랐다 사라져요.' : '<b>Z</b>로 누운 뒤 <b>V</b>를 눌러 하늘을 보세요. 별자리가 떠올랐다 사라져요.', start: () => 0, done: () => me.mode === 'lie' && !!me.view },
  { t: '지도 보기', d: () => `${isTouch ? '<b>지도</b> 버튼' : '<b>M</b>'}으로 큰 지도를 열어 보세요. 네 마을과 들어가는 조건이 나와요.`, start: () => 0, done: () => isOpen('mapFull') },
];
let tuto = null;
const beacon = (() => {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 30, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  col.position.y = 15; g.add(col);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.4, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06; g.add(ring); g.userData.ring = ring;
  g.visible = false; scene.add(g); return g;
})();
function startTuto(i = 0) {
  closeGuide(); tuto = { i, base: TUTO[i].start(), doneT: 0 };
  $('tuto').classList.remove('hidden'); renderTuto(); updateHud();
}
function endTuto(finished) {
  tuto = null; beacon.visible = false; $('tuto').classList.add('hidden'); updateHud();
  if (finished) { progress.milestones.tuto_done = new Date().toISOString(); save(); toast('🎓 튜토리얼 끝! 궁금한 건 📘 설명서(메뉴 또는 H)에 모두 있어요', 6); }
}
function renderTuto() {
  const s = TUTO[tuto.i];
  $('tutoN').textContent = `튜토리얼 ${tuto.i + 1} / ${TUTO.length}`;
  $('tutoT').textContent = (tuto.doneT ? '✔ ' : '') + s.t; $('tutoD').innerHTML = s.d();
  $('tutoBar').style.width = `${(tuto.i + (tuto.doneT ? 1 : 0)) / TUTO.length * 100}%`;
  $('tuto').classList.toggle('ok', !!tuto.doneT);
}
function updateTuto(dt, t) {
  if (!tuto || !progress) return;
  const s = TUTO[tuto.i];
  if (!tuto.doneT && s.done(tuto.base)) { tuto.doneT = 1.3; renderTuto(); }
  else if (tuto.doneT) {
    tuto.doneT -= dt;
    if (tuto.doneT <= 0) { if (tuto.i + 1 >= TUTO.length) { endTuto(true); return; } tuto = { i: tuto.i + 1, base: TUTO[tuto.i + 1].start(), doneT: 0 }; renderTuto(); }
  }
  const tg = !tuto.doneT && s.target?.();
  beacon.visible = !!tg;
  if (tg) { const d = Math.hypot(tg.x - me.pos.x, tg.z - me.pos.z); beacon.children[0].material.opacity = 0.28 * Math.min(1, Math.max(0, (d - 4) / 8)); beacon.position.set(tg.x, groundY(tg.x, tg.z), tg.z); beacon.userData.ring.scale.setScalar(1 + (t * 0.8 % 1) * 0.6); beacon.userData.ring.material.opacity = 0.7 * (1 - t * 0.8 % 1); }
}
$('tutoSkip').onclick = () => endTuto(false);
$('tutoBtn').onclick = () => { $('menu').classList.add('hidden'); if (progress) startTuto(0); };


// 부스터 불꽃: 우주복 등 뒤 작은 분사구 두 개 (움직일 때만)
const boostFx = (() => {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
  const core = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const fl = [];
  for (const s of [-1, 1]) {
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0x5a6070, metalness: 0.8, roughness: 0.3 })); noz.position.set(s * 0.14, 0.95, -0.36); g.add(noz);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.45, 10), mat); f.rotation.x = Math.PI; f.position.set(s * 0.14, 0.66, -0.36); g.add(f);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.25, 8), core); c.rotation.x = Math.PI; c.position.set(s * 0.14, 0.76, -0.36); g.add(c); fl.push(f, c);
  }
  meAstro.group.add(g); g.visible = false;
  return { update(t) {
    const on = !!progress?.inventory.tools.includes('boost'); g.visible = on && !meAstro.animal;
    if (!on) return; const moving = me.state === ST.WALK || me.state === ST.RUN || me.state === ST.AIR;
    fl.forEach((f, i) => { const k = moving ? (me.state === ST.WALK ? 0.55 : 1) : 0.15; f.scale.set(1, k * (0.8 + Math.sin(t * 40 + i) * 0.2), 1); f.visible = k > 0.1; });
  } };
})();

// ── 점프 회전 점수 (피겨스케이팅처럼): 공중에서 몸을 돌린 만큼 착지 때 판정 ──
// 기초점은 피겨 국제 규정(ISU)의 토루프·악셀 값을 참고했어요. 반 바퀴가 더 붙으면 '악셀'
const SPIN_BASE = { 1: ['싱글 토루프', 0.4], 1.5: ['싱글 악셀', 1.1], 2: ['더블 토루프', 1.3], 2.5: ['더블 악셀', 3.3], 3: ['트리플 토루프', 4.2], 3.5: ['트리플 악셀', 8.0], 4: ['쿼드러플 토루프', 9.5], 4.5: ['쿼드러플 악셀', 12.5] };
function judgeSpin() {
  const turns = Math.abs(me.spin || 0) / (Math.PI * 2); me.spin = 0;
  if (!progress || turns < 0.85 || me.mode) return;
  const half = Math.min(4.5, Math.round(turns * 2) / 2), off = Math.abs(turns - half), key = half < 1 ? 1 : half;
  const [name, base] = SPIN_BASE[key] || SPIN_BASE[4.5];
  const clean = off < 0.18, score = +(base * (clean ? 1 : 0.7)).toFixed(2);
  const ms = progress.milestones, sk = (ms.skate ||= { best: 0, bestName: '', total: 0, jumps: 0 });
  sk.jumps++; sk.total = +(sk.total + score).toFixed(2); const pb = score > sk.best; if (pb) { sk.best = score; sk.bestName = name; }
  toast(`⛸️ ${name}! ${turns.toFixed(1)}회전 · ${score.toFixed(2)}점${clean ? '' : ' (착지가 흔들렸어요)'}${pb ? ' · 🏅 최고 기록!' : ''}`, 4);
}
// ── 달빛 카지노 ──
async function casinoPlay(cg) {
  if (bank.busy || casinoSpin) return;
  const bet = casinoBet, game = cg === 'slot' ? 'slot' : 'oddeven';
  if (progress.money < bet) { toast('🎰 별사탕이 모자라요', 2.5); return; }
  if (bet > progress.money / 2 && casinoArm !== cg) { casinoArm = cg; renderTrade(); return; }   // 절반 넘게 걸 때는 한 번 더
  casinoArm = null; bank.busy = true; casinoSpin = true; renderTrade();
  const started = performance.now();
  let spin = null;
  if (game === 'slot') { const sy = CASINO.reels.map(r => r[0]); spin = setInterval(() => { document.querySelectorAll('.creels span').forEach(el => { el.textContent = sy[Math.floor(Math.random() * sy.length)]; }); }, 70); }
  try {
    const r = await bank.casino(progress, game, bet, game === 'oddeven' ? cg : null);
    await new Promise(res => setTimeout(res, Math.max(0, 900 - (performance.now() - started))));
    casinoLast = { game, bet, pay: r.pay, result: r.result };
    if (game === 'slot' && r.pay >= bet * CASINO.pay3['7']) toast(`🌙✨ 잭팟! 7·7·7 — ${r.pay.toLocaleString()} 별사탕!`, 6);
  } catch (err) { toast(`🎰 ${bankMessage(err)}`, 3); }
  finally { clearInterval(spin); casinoSpin = false; bank.busy = false; if (tradeKey === 'casino') renderTrade(); updateHud(); save(); }
}
// ── 북쪽 마을 · 명왕성 엔딩 ──
const hasAnimal = () => AVATARS.some(a => a.key !== 'astro' && avatarOwned(a.key));
function northOpen() { return !!obs().jupiter && hasAnimal(); }
function northLocks() { const o = obs(); return ['earth', 'venus', 'mars', 'mercury', 'sun', 'jupiter'].filter(k => o[k]).length + (hasAnimal() ? 1 : 0); }
function northNeed() {
  const left = 6 - ['earth', 'venus', 'mars', 'mercury', 'sun', 'jupiter'].filter(k => obs()[k]).length, need = [];
  if (left > 0) need.push(`목성 관측까지 망원경 ${left}단계 남음`);
  if (!hasAnimal()) need.push('남쪽 마을에서 동물 모습 하나 얻기');
  return need.join(' · ');
}
function northAction() {
  if (!progress || !north.inside(me.pos.x, me.pos.z)) return false;
  const g = north.nearGrave(me.pos); if (!g) return false;
  const ms = progress.milestones, seen = (ms.graves ||= []);
  if (!seen.includes(g.name || '?')) seen.push(g.name || '?');
  if (!g.name) ms.nameless ||= new Date().toISOString();
  toast(g.name ? `🛰 ${g.name} (${g.year}) — ${g.text}` : `🪦 ${g.text}`, 9); save();
  return true;
}
const HIDDEN = ['rabbit', 'otter', 'quokka', 'dolphin', 'delphinus', 'gem_ever', 'cows', 'quokka_smile', 'tunnel', 'nameless', 'ufo'];
// 추락한 외계인 우주선 조사
const UFO_LINES = ['🛸 외계인의 우주선이 달에 거꾸로 박혀 있어요. 조종석은 비어 있습니다.', '🛸 둘레의 불빛이 아직 깜빡여요. 누군가 고치려다 만 흔적이 있어요.', '🛸 작은 세 발가락 발자국이 북쪽으로 이어져 있어요. 어디로 간 걸까요?'];
function ufoAction() {
  if (!progress || Math.hypot(me.pos.x - UFO.x, me.pos.z - UFO.z) > UFO.r) return false;
  const ms = progress.milestones, first = !ms.ufo; ms.ufo ||= new Date().toISOString(); ms.ufo_n = ((ms.ufo_n | 0) + 1) % UFO_LINES.length;
  toast(UFO_LINES[first ? 0 : ms.ufo_n] + (first ? ' (숨은 것 발견!)' : ''), 6); save(); return true;
}
function endingStats() {
  const ms = progress.milestones, S = st(), o = obs();
  const found = HIDDEN.filter(k => (['rabbit', 'otter', 'quokka', 'dolphin'].includes(k) ? avatarOwned(k) : !!ms[k])).length;
  return { nickname: progress.nickname || '달 청소부', play: progress.play_seconds | 0, active: progress.active_seconds | 0, lie: progress.lie_seconds | 0, jumps: progress.jumps | 0,
    picked: S.picked | 0, mined: S.mined | 0, soldKg: bank.soldKg, found, foundMax: HIDDEN.length,
    casino: ms.casino || { won: 0, lost: 0, plays: 0 },
    bodies: BODIES.map(([k, name]) => ({ name, at: o[k]?.at, km: o[k]?.km })) };
}
async function startEnding() {
  if (bank.busy) return; bank.busy = true;
  try { await bank.ending(progress); }
  catch (err) { toast(`🐬 ${String(err?.message || err).includes('locked') ? '아직 조건이 다 맞지 않았어요' : bankMessage(err)}`, 4); return; }
  finally { bank.busy = false; }
  save(); keys.clear();
  ending.play(endingStats(), () => { applyTitle(); toast('✨ 이제 이 게임의 이름은 「별볼일」입니다. 계속 달에서 지낼 수 있어요', 6); });
}
function ended() { try { return !!progress?.milestones.ended_at || localStorage.getItem('p91_ended') === '1'; } catch { return !!progress?.milestones.ended_at; } }
function applyTitle() {
  if (!ended()) return;
  try { localStorage.setItem('p91_ended', '1'); } catch { /* 저장 불가 */ }
  document.title = '별볼일'; const h = document.querySelector('#intro h1'); if (h) h.textContent = '별볼일';
  $('endingBtn')?.classList.remove('hidden');
}
applyTitle();
// ── 시작 화면: 혜성이 가끔 떨어짐 ──
(() => {
  const cv = $('comets'), g = cv.getContext('2d'); let list = [], next = 0.6, last = performance.now();
  const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); cv.width = cv.clientWidth * d; cv.height = cv.clientHeight * d; g.setTransform(d, 0, 0, d, 0, 0); };
  fit(); addEventListener('resize', fit);
  const spawn = () => { const W = cv.clientWidth, H = cv.clientHeight, big = Math.random() < 0.25, ang = (0.55 + Math.random() * 0.3) * (Math.random() < 0.7 ? 1 : -1);
    list.push({ x: W * (0.15 + Math.random() * 0.8), y: -20 + Math.random() * H * 0.25, vx: -Math.sin(ang) * (big ? 340 : 520), vy: Math.cos(ang) * (big ? 340 : 520), len: big ? 220 : 120, w: big ? 3 : 1.6, life: 0, max: big ? 2.2 : 1.2, hue: big ? 45 : 205 }); };
  const tick = now => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if ($('intro').classList.contains('hidden') || document.body.classList.contains('storyOn')) { list = []; requestAnimationFrame(tick); return; }
    if ((next -= dt) <= 0) { spawn(); next = 1.2 + Math.random() * 2.8; }
    g.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
    for (const c of list) {
      c.life += dt; c.x += c.vx * dt; c.y += c.vy * dt;
      const a = Math.sin(Math.min(1, c.life / c.max) * Math.PI), sp = Math.hypot(c.vx, c.vy), tx = c.x - c.vx / sp * c.len, ty = c.y - c.vy / sp * c.len;
      const gr = g.createLinearGradient(c.x, c.y, tx, ty); gr.addColorStop(0, `hsla(${c.hue},100%,92%,${a})`); gr.addColorStop(0.3, `hsla(${c.hue},90%,70%,${a * 0.5})`); gr.addColorStop(1, `hsla(${c.hue},90%,60%,0)`);
      g.strokeStyle = gr; g.lineWidth = c.w; g.lineCap = 'round'; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(tx, ty); g.stroke();
      const hg = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.w * 5); hg.addColorStop(0, `hsla(${c.hue},100%,96%,${a})`); hg.addColorStop(1, `hsla(${c.hue},100%,80%,0)`); g.fillStyle = hg; g.beginPath(); g.arc(c.x, c.y, c.w * 5, 0, 7); g.fill();
    }
    list = list.filter(c => c.life < c.max);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})();
function showIntroForm() { $('intro').classList.add('form'); setTimeout(() => $('nick').focus(), 50); }
$('tapStart').addEventListener('pointerdown', () => music.start());   // 휴대폰은 화면을 누른 순간에만 소리를 켤 수 있음
$('tapStart').onclick = () => { music.start(); if (storyUnseen()) { storyFromStart = true; openStory(); } else showIntroForm(); };
// 배경음악 켜기·끄기, 음량
const musicUi = () => { $('musicBtn').textContent = music.on ? '🔊 배경음악 켜짐' : '🔇 배경음악 꺼짐'; $('musicVol').value = Math.round(music.vol * 100); $('musicVol').disabled = !music.on; $('sfxBtn').textContent = music.sfxOn ? '🦶 효과음 켜짐' : '🦶 효과음 꺼짐'; };
musicUi();
$('musicBtn').onclick = () => { music.setOn(!music.on); musicUi(); };
$('sfxBtn').onclick = () => { music.setSfx(!music.sfxOn); musicUi(); };
$('musicVol').oninput = e => { music.setVolume(e.target.value / 100); };
$('endingBtn').onclick = () => { $('menu').classList.add('hidden'); if (progress && progress.milestones.ended_at) startEnding(); };

// ── 동물 아바타 ──
function avatarOwned(k) { return k === 'astro' || !!progress?.milestones.avatars?.[k]; }
function unlockAvatar(k) {
  const a = AVATARS.find(x => x.key === k); if (!a) return;
  (progress.milestones.avatars ||= {})[k] = new Date().toISOString(); save();
  toast(`${a.icon} ${a.name} 모습을 얻었어요! 메뉴 → 🐾 내 모습에서 입을 수 있어요`, 6);
}
function wearAvatar(k) {
  if (!avatarOwned(k)) return;
  setAvatar(meAstro, k); progress.milestones.avatar = k; net.setAvatar(k); save();
  toast(`${AVATARS.find(x => x.key === k).icon} 모습을 바꿨어요`, 2);
}

// ── 돌고래 퀘스트: 누워서 돌고래자리 찾기 → 돌고래 소리 따라 하기 ──
const DEL_STARS = [[314.06, 29.07], [316.34, 31.92], [317.38, 33.02], [319.37, 32.70], [318.11, 31.94], [316.34, 31.92]];   // ε→β→α→γ→δ→β (황경·황위, 실제 별 위치)
const delLine = (() => {
  const pts = DEL_STARS.map(([l, b]) => eclDir(l, b).multiplyScalar(1500));
  const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0, depthWrite: false }));
  ln.renderOrder = 2; ln.frustumCulled = false; sky.root.add(ln); return ln;
})();
let delHold = 0, rhythm = null;
function dolphinCheck(dt) {
  const ms = progress.milestones, found = !!ms.delphinus;
  delLine.material.opacity += ((found || delHold > 0 ? 0.75 : 0) - delLine.material.opacity) * Math.min(1, dt * 3);
  if (!south.open || found || !(me.mode === 'lie' && me.view)) { delHold = 0; return; }
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  const ang = dir.angleTo(sky.skyDir(317, 31.5)) * 180 / Math.PI;
  if (ang < 7) { delHold += dt; if (toastT <= 0) toast('🐬 저기 작은 별 다섯 개… 계속 바라보세요', 1.5); }
  else delHold = Math.max(0, delHold - dt * 2);
  if (delHold > 3) { ms.delphinus = new Date().toISOString(); delHold = 0; save(); toast('🐬 돌고래자리를 찾았어요! 메뉴 → 🐾 내 모습에서 돌고래 소리를 따라 해 보세요', 6); }
}
let audio = null;
function whistle(i) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain(), f = [700, 900, 1150, 1450][i], now = audio.currentTime;
    o.type = 'sine'; o.frequency.setValueAtTime(f, now); o.frequency.exponentialRampToValueAtTime(f * 1.5, now + 0.25);
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.15, now + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    o.connect(g).connect(audio.destination); o.start(now); o.stop(now + 0.35);
  } catch { /* 소리 못 냄 */ }
  const b = document.querySelector(`#rhythmUi [data-r="${i}"]`); if (b) { b.classList.add('lit'); setTimeout(() => b.classList.remove('lit'), 260); }
}
function startRhythm() { rhythm = { round: 0, seq: [], pos: 0, listen: false }; $('rhythmUi').classList.remove('hidden'); nextRhythm(); }
function nextRhythm() {
  const R = rhythm; R.seq = Array.from({ length: 3 + R.round }, () => Math.floor(Math.random() * 4)); R.pos = 0; R.listen = false;
  $('rhythmMsg').textContent = `🐬 ${R.round + 1}/3번째 노래를 잘 들어 보세요`;
  R.seq.forEach((n, i) => setTimeout(() => rhythm === R && whistle(n), 600 + i * 550));
  setTimeout(() => { if (rhythm !== R) return; R.listen = true; $('rhythmMsg').textContent = '이제 따라 해 보세요 (1~4 키 또는 버튼)'; }, 600 + R.seq.length * 550);
}
function rhythmPress(n) {
  const R = rhythm; if (!R || !R.listen) return; whistle(n);
  if (R.seq[R.pos] !== n) { R.listen = false; $('rhythmMsg').textContent = '🐬 끼익? 다시 들려줄게요'; setTimeout(() => rhythm === R && nextRhythm(), 1200); return; }
  if (++R.pos < R.seq.length) return;
  R.listen = false;
  if (++R.round < 3) { $('rhythmMsg').textContent = '🐬 끼끼끽! 잘했어요'; setTimeout(() => rhythm === R && nextRhythm(), 1000); return; }
  $('rhythmMsg').textContent = '🐬 돌고래가 친구로 받아 줬어요!'; setTimeout(endRhythm, 1500);
  if (!avatarOwned('dolphin')) unlockAvatar('dolphin');
}
function endRhythm() { rhythm = null; $('rhythmUi').classList.add('hidden'); }
$('rhythmUi').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) rhythmPress(+b.dataset.r); else if (e.target.id === 'rhythmClose') endRhythm(); });

// ── 남쪽 마을: 숨은 보석 · 떠오른 젖소 · 쿼카 · 수달 ──
function othersNear(p, r) { let n = 0; for (const o of others.values()) if (o.pos.distanceTo(p) < r) n++; return n; }
function southAction() {
  if (!progress) return false;
  const o = south.otter;
  if (south.otterNear(me.pos)) {           // 수달에게 돌 돌려주기 → 헬륨-3 결정
    o.state = 'away'; o.t = 0; const ms = progress.milestones; ms.otter = (ms.otter || 0) + 1;
    const got = stash(progress.inventory, 'he3');
    toast(`🦦 고마워! 수달이 ${got ? '💠 헬륨-3 결정을 줬어요' : '선물을 주려 했지만 가방이 가득 찼어요'} (돌려준 횟수 ${ms.otter}/10)`, 4);
    if (ms.otter >= 10 && !avatarOwned('otter')) unlockAvatar('otter');
    updateHud(); save(); return true;
  }
  if (!south.open) return false;
  if (south.nearGem(me.pos) && !bank.busy) {
    bank.busy = true;
    bank.gem(progress).then(r => { if (r) progress.milestones.gem_ever = (progress.milestones.gem_ever | 0) + 1; toast(r ? `💎 숨은 보석을 찾았어요! +${r} 별사탕 (내일은 다른 곳에 숨어요)` : '💎 오늘 보석은 이미 찾았어요', 4); updateHud(); save(); })
      .catch(err => toast(bankMessage(err), 3)).finally(() => { bank.busy = false; });
    return true;
  }
  const cow = south.floatingCow(me.pos);
  if (cow) { south.catchCow(cow); const ms = progress.milestones; ms.cows = (ms.cows || 0) + 1; toast('🐄 음매~ 떠오른 우주 젖소를 잡아 왔어요. 미노타우로스가 고마워해요', 3); return true; }
  if (south.nearQuokka(me.pos)) {
    const n = othersNear(me.pos, 8);
    if (n >= 2) { takePhoto(`쿼카와 ${n + 1}명`); if (!avatarOwned('quokka')) unlockAvatar('quokka'); }
    else toast(`📸 쿼카 단체 사진은 다른 사람 2~4명과 함께 찍어야 해요 (지금 근처 ${n}명). 혼자라면 옆에 앉아(C) 보세요`, 4);
    return true;
  }
  return false;
}
let quokkaSitAt = 0;
function quokkaCheck() {          // 쿼카 옆에 앉으면 함께 웃음 → 10번이면 이모션 해금
  if (!south.open || me.mode !== 'sit' || !south.nearQuokka(me.pos) || performance.now() - quokkaSitAt < 60e3) return;
  quokkaSitAt = performance.now(); const ms = progress.milestones; ms.quokka_smile = (ms.quokka_smile || 0) + 1;
  toast('😊 쿼카가 따라 앉아 활짝 웃어요', 2.5);
}
function takePhoto(label) {
  post.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png'), a = document.createElement('a');
  a.href = url; a.download = `project9+1_${label.replace(/\s/g, '_')}_${todayKeyLocal()}.png`; a.click();
  toast(`📸 ${label} 단체 사진을 저장했어요`, 3);
}
const todayKeyLocal = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
// ── 달토끼 방앗간 · 상점 ──
let tradeKey = null, lastSale = null, riddleState = null, riddleMsg = '', dolphinMsg = '';
let casinoBet = 10, casinoArm = null, casinoLast = null, casinoSpin = false;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function eatFood(k) {
  if (k === 'milk') { me.hp = Math.min(100, me.hp + 50); toast('🥛 우주 우유를 마셨어요. 체력 +50 (입가에 하얀 수염)', 3); }
  else if (k === 'juice') { me.juiceUntil = performance.now() + 5 * 60e3; toast('🥕 당근 주스! 5분 동안 달려도 덜 힘들어요', 3); }
  const S = st(); S.food = (S.food || 0) + 1;
}
// 스핑크스 토끼 입 속 터널 → 서쪽 마을 입구
function tunnelToWest() {
  const fade = $('fade'); fade.classList.remove('hidden'); fade.style.opacity = '1';
  setTimeout(() => { me.pos.set(mine.center.x + 20, groundY(mine.center.x + 20, mine.center.z) + 0.5, mine.center.z); me.vel.set(0, 0, 0); progress.milestones.tunnel ||= new Date().toISOString(); me.yaw = -Math.PI / 2; cam.yaw = me.yaw; toast('🕳 토끼 입 속 터널을 지나 서쪽 마을 우주 광산에 왔어요', 3.5); fade.style.opacity = '0'; setTimeout(() => fade.classList.add('hidden'), 600); }, 700);
}
function openTrade(key) {
  if (key === 'deck' && obs().neptune && !progress.milestones.dolphin_at) { dolphinMsg = ''; bank.dolphin(progress).then(() => { if (tradeKey === 'deck' && isOpen('trade')) renderTrade(); save(); }).catch(err => { dolphinMsg = bankMessage(err); if (tradeKey === 'deck') renderTrade(); }); }
  if (key === 'sphinx') { riddleState = null; riddleMsg = ''; bank.riddle().then(r => { riddleState = r || 'offline'; if (tradeKey === 'sphinx' && isOpen('trade')) renderTrade(); }).catch(() => { riddleState = 'offline'; if (tradeKey === 'sphinx') renderTrade(); }); }
  tradeKey = key; lastSale = null; keys.clear(); ['mapFull', 'inv'].forEach(closePanel); renderTrade(); $('trade').classList.remove('hidden'); $('actHint').classList.add('hidden'); }
$('tradeClose').onclick = () => closePanel('trade');
function renderTrade() {
  const inv = progress.inventory, money = progress.money | 0, f = priceFactor();
  $('tradeMoney').textContent = `🍬 별사탕 ${money.toLocaleString()}`;
  let h = '';
  if (tradeKey === 'mill') {
    $('tradeT').textContent = '🐰 달토끼 방앗간';
    const all = [...inv.pouch, ...inv.bagItems], lines = Object.keys(ITEMS).map(k => ({ k, n: all.filter(x => x.k === k).reduce((a, x) => a + x.n, 0) })).filter(x => x.n);
    const total = Math.round(lines.reduce((a, x) => a + ITEMS[x.k].v * x.n, 0) * f);
    h += `<div class="say">🐰 꼼꼼한 토끼: "오늘은 기본값의 <b>${Math.round(f * 100)}%</b>로 쳐 드려요. 매일 한국 시간 자정에 바뀌어요."</div>`;
    if (lastSale) h += `<div class="say">🐰 대충 토끼: "${lastSale.n}개, ${lastSale.kg.toFixed(1)}kg 잘 받았어요!" <b>+${lastSale.pay.toLocaleString()} 🍬</b></div>`;
    if (lines.length) {
      h += lines.map(x => `<div class="tline"><span class="ti">${ITEMS[x.k].icon}</span><span>${ITEMS[x.k].name} ×${x.n}</span><span class="dim">약 ${(ITEMS[x.k].v * x.n * f).toFixed(1)} 🍬</span></div>`).join('');
      h += `<button class="bigbtn" id="sellAll">모두 팔기 · +${total.toLocaleString()} 🍬</button>`;
    } else if (!lastSale) h += `<p class="dim">가져온 쓰레기가 없어요. 달에 반짝이는 더미를 주워 오면 별사탕으로 바꿔 드립니다.</p>`;
    h += `<div class="tsec">오늘 매입가</div><div class="ilist">${Object.values(ITEMS).map(d => `<div><span>${d.icon} ${d.name}</span><span class="dim">${d.kg}kg · ${(d.v * f).toFixed(2)} 🍬</span></div>`).join('')}</div>
      <p class="dim">작은 조각은 값이 싸지만 쓰레받기로 한 번에 쓸어 담을 수 있어요. 하늘 쓰레기와 광물은 무겁지만 비쌉니다.</p>${bank.online ? '' : '<p class="dim">지금은 서버에 연결되지 않아 이 기기에만 기록됩니다.</p>'}`;
  } else if (tradeKey === 'sphinx') {
    $('tradeT').textContent = '🐇 스핑크스 토끼';
    h += `<div class="say">🐇 "나의 수수께끼를 맞히면 별사탕 <b>${RIDDLE_REWARD}</b>개를 주지. 하루에 세 번까지 답할 수 있다."</div>`;
    const R = riddleState;
    if (!R) h += '<p class="dim">토끼가 생각하는 중…</p>';
    else if (R === 'offline') h += '<p class="dim">서버에 연결됐을 때만 수수께끼를 낼 수 있어요. 잠시 뒤 다시 와 주세요.</p>';
    else {
      h += `<div class="tsec">오늘의 수수께끼</div><div class="say" style="font-size:15px">${esc(R.q)}</div>`;
      if (R.solved) h += `<p>✔ 오늘 수수께끼를 맞혔어요. 내일 새 수수께끼가 나옵니다.</p>`;
      else if (R.tries_left <= 0) h += `<p class="dim">오늘 기회를 모두 썼어요. 내일 다시 도전하세요.</p>`;
      else h += `<div class="tline"><input id="riddleIn" maxlength="30" placeholder="정답을 적어 보세요" style="flex:1;min-width:0;background:rgba(255,255,255,.06);border:1px solid var(--line);border-radius:10px;padding:9px 10px;color:var(--ink);font-size:15px"><button id="riddleGo">답하기</button></div><p class="dim">남은 기회 ${R.tries_left}번</p>`;
      if (R.hint) h += `<p class="dim">💡 힌트: ${esc(R.hint)}</p>`;
      if (riddleMsg) h += `<p>${riddleMsg}</p>`;
      h += `<p class="dim">🐰 토끼 아바타: 수수께끼를 맞힌 날 ${Math.min(7, R.days)} / 7일</p>`;
    }
    h += `<div class="tsec">입 속 터널</div>` + (westOpen() ? `<button class="bigbtn" id="tunnelGo">🕳 입 속 터널로 서쪽 마을 가기</button>` : `<p class="dim">토끼의 입은 서쪽 마을 우주 광산으로 이어지는 터널이에요. 청소기와 곡괭이가 있으면 지나갈 수 있어요.</p>`);
  } else if (tradeKey === 'avatar') {
    $('tradeT').textContent = '🐾 내 모습';
    const ms = progress.milestones;
    h += `<div class="say">남쪽 마을 퀘스트를 마치면 동물 모습을 얻어요. 고른 모습은 다른 사람에게도 보여요.</div>`
      + AVATARS.map(a => { const own = avatarOwned(a.key), on = meAstro.kind === a.key;
        const btn = on ? '<span class="dim">입는 중</span>' : own ? `<button data-av="${a.key}">입기</button>` : '<span class="dim">🔒</span>';
        const prog = own ? '' : a.key === 'rabbit' ? ` (${Math.min(7, ms.riddle_days | 0)}/7일)` : a.key === 'otter' ? ` (${Math.min(10, ms.otter | 0)}/10)` : a.key === 'dolphin' && ms.delphinus ? ' (돌고래자리 찾음 ✔)' : '';
        return `<div class="tline ${own ? '' : 'off'}"><span class="ti">${a.icon}</span><span><b>${a.name}</b><br><span class="dim">${own ? '얻음' : a.quest}${prog}</span></span>${btn}</div>`; }).join('');
    if (ms.delphinus && !avatarOwned('dolphin')) h += `<button class="bigbtn" id="rhythmGo">🐬 돌고래 소리 따라 하기</button>`;
    h += '<p class="dim">남쪽 마을은 화성을 관측하면 열려요. 돌고래자리는 남쪽 마을이 열린 뒤 누워서(Z·눕기) 하늘을 보면 찾을 수 있어요.</p>';
  } else if (tradeKey === 'casino') {
    $('tradeT').textContent = '🎰 달빛 카지노';
    const c = progress.milestones.casino || { won: 0, lost: 0, plays: 0 }, L = casinoLast;
    const reels = casinoSpin ? ['❔', '❔', '❔'] : L?.game === 'slot' ? L.result.reels : ['7', '🪐', '⭐'];
    h += `<div class="say">🦊 딜러: "어서 와요. 평균 환급률은 약 95%라 길게 보면 조금씩 잃어요. 진짜 돈은 광산과 청소에서 버는 거예요."</div>`
      + `<div class="tsec">걸 별사탕</div><div class="cbets">${[10, 50, 100, CASINO.max].map(v => `<button data-cbet="${v}" class="${casinoBet === v ? 'on' : ''}" ${money < v ? 'disabled' : ''}>${v}</button>`).join('')}</div>`
      + `<div class="tsec">홀짝 <span class="dim">운석 조각 1~20개, 맞히면 ${CASINO.oddEven}배</span></div>`
      + `<div class="cbets"><button data-cg="odd" ${casinoSpin ? 'disabled' : ''}>홀</button><button data-cg="even" ${casinoSpin ? 'disabled' : ''}>짝</button>${L?.game === 'oddeven' && !casinoSpin ? `<span class="cres">☄️ ${L.result.n}개 (${L.result.n % 2 ? '홀' : '짝'})</span>` : ''}</div>`
      + `<div class="tsec">슬롯머신 <span class="dim">7·7·7 = ${CASINO.pay3['7']}배</span></div>`
      + `<div class="creels">${reels.map(r => `<span>${r}</span>`).join('')}</div><button class="bigbtn" data-cg="slot" ${casinoSpin ? 'disabled' : ''}>레버 당기기</button>`
      + `<p class="dim">세 개 같음: 🪐 ${CASINO.pay3['🪐']}배 · ⭐ ${CASINO.pay3['⭐']}배 · 🌙 ${CASINO.pay3['🌙']}배 · ☄️ ${CASINO.pay3['☄️']}배 / 7 두 개 ${CASINO.two7}배 · 7 하나 ${CASINO.one7}배</p>`
      + (casinoArm ? `<p class="warn">가진 별사탕의 절반이 넘어요. 한 번 더 누르면 겁니다.</p>` : '')
      + (L && !casinoSpin ? `<p>${L.pay ? `🎉 ${L.pay.toLocaleString()} 별사탕을 받았어요 (건 돈 ${L.bet})` : `💨 ${L.bet} 별사탕을 잃었어요`}</p>` : '')
      + `<p class="dim">내 기록: ${c.plays}판 · 딴 돈 ${c.won.toLocaleString()} · 잃은 돈 ${c.lost.toLocaleString()}</p>`;
  } else if (tradeKey === 'tablet') {
    $('tradeT').textContent = '🪨 천문대 석판';
    const o = obs();
    h += `<div class="say">오래된 석판에 동그란 자리 열 개가 새겨져 있어요. 아홉 자리에는 이름이 있고, 마지막 하나는 비어 있어요.</div>`
      + BODIES.map(([k, n]) => `<div class="tline ${o[k] ? '' : 'off'}"><span class="ti">${o[k] ? '🟡' : '⚫'}</span><span><b>${n}</b>${o[k] ? `<br><span class="dim">${new Date(o[k].at).toLocaleDateString('ko-KR')}에 봄</span>` : ''}</span></div>`).join('')
      + `<div class="tline"><span class="ti">${o.neptune ? '🔵' : '⚪'}</span><span><b>?</b><br><span class="dim">${o.neptune ? '빈칸이 반짝여요. 전망 언덕으로 가 보세요.' : '아홉 자리를 모두 채우면 무언가 보일 거예요.'}</span></span></div>`;
  } else if (tradeKey === 'deck') {
    $('tradeT').textContent = '⛰️ 전망 언덕';
    const ms = progress.milestones, o = obs(), clean = cleanRatio();
    if (!o.neptune) h += `<div class="say">하늘이 가장 넓게 보이는 곳이에요. 아직은 조용해요.</div><p class="dim">해왕성까지 모두 보면 누군가 이곳을 찾아온대요.</p>`;
    else {
      h += `<div class="say">🐬 우주 돌고래: "끼이… 아홉 개를 모두 봤구나. 해왕성 너머에, 목록에서 빠졌지만 아직 거기 있는 작은 별이 있어. 돌고래가 소리로 길을 찾듯, 내가 길을 알아."</div>`
        + `<div class="tsec">데려가 주는 조건</div>`
        + `<div class="tline"><span class="ti">✔</span><span>해왕성 관측</span></div>`
        + `<div class="tline"><span class="ti">${ms.dolphin_at ? '✔' : '…'}</span><span>우주 돌고래와 인사</span></div>`
        + `<div class="tline ${clean >= 1 ? '' : 'off'}"><span class="ti">${clean >= 1 ? '✔' : '🧹'}</span><span>달 청소도 100%<br><span class="dim">지금 ${(clean * 100).toFixed(1)}% (판 쓰레기 ${bank.soldKg.toFixed(1)} / ${CLEAN_GOAL_KG}kg)</span></span></div>`;
      if (ms.dolphin_at && clean >= 1) h += `<button class="bigbtn" id="rideGo">🐬 돌고래 등에 타고 날아가기</button>`;
      else if (ms.dolphin_at) h += `<p class="dim">🐬 "달을 깨끗하게 치우고 오면, 그때 데려다 줄게."</p>`;
      if (dolphinMsg) h += `<p>${dolphinMsg}</p>`;
    }
  } else if (tradeKey === 'farm') {
    $('tradeT').textContent = '🐮 우주 농장';
    h += `<div class="say">🐂 미노타우로스: "어서 와. 무서워 보여도 젖소들한테 자장가를 불러 주는 게 내 일이야."</div><div class="tsec">농장 음식</div>`
      + FOODS.map(fd => `<div class="tline"><span class="ti">${fd.icon}</span><span><b>${fd.name}</b><br><span class="dim">${fd.desc}</span></span><button data-buy="food:${fd.key}" ${money < fd.price ? 'disabled' : ''}>${fd.price} 🍬</button></div>`).join('')
      + `<p class="dim">먹은 효과는 바로 적용돼요. 우유를 마시면 체력이 차고, 당근 주스는 5분 동안 달리기가 덜 힘들어요.</p>`;
  } else {
    $('tradeT').textContent = '🛒 상점';
    h += `<div class="tsec">도구</div>` + TOOLS.filter(x => !x.base).map(x => {
      const own = inv.tools.includes(x.key);
      const btn = x.later ? `<span class="dim">${x.later}에 열림</span>` : own ? '<span class="dim">보유</span>' : `<button data-buy="tool:${x.key}" ${money < x.price ? 'disabled' : ''}>${x.price.toLocaleString()} 🍬</button>`;
      return `<div class="tline ${x.later ? 'off' : ''}"><span class="ti">${x.icon}</span><span><b>${x.name}</b><br><span class="dim">${x.desc}</span></span>${btn}</div>`; }).join('');
    const curKg = BAG[inv.bag]?.kg || 0, lvNow = progress.scope_level | 0 || 1;
    h += `<div class="tsec">가방</div>` + BAGS.map(b => {
      const own = inv.bag === b.key, smaller = b.kg <= curKg, locked = lvNow < b.needLv;
      const btn = own ? '<span class="dim">들고 있음</span>' : smaller ? '<span class="dim">더 작음</span>' : locked ? `<span class="dim">🔒 망원경 ${b.needLv}단계</span>` : `<button data-buy="bag:${b.key}" ${money < b.price ? 'disabled' : ''}>${b.price.toLocaleString()} 🍬</button>`;
      return `<div class="tline ${locked && !own ? 'off' : ''}"><span class="ti">🎒</span><span><b>${b.name}</b> · ${b.kg}kg<br><span class="dim">주머니 3kg + 가방 ${b.kg}kg = ${3 + b.kg}kg까지</span></span>${btn}</div>`; }).join('')
      + `<p class="dim">큰 가방은 망원경 단계가 오를 때 열립니다. 새 가방을 사면 바꿔 들고, 안의 물건은 그대로 옮겨 담습니다.</p>`;
    h += `<div class="tsec">망원경</div>` + SCOPES.filter(x => x.lv > 1).map(x => {
      const lv = progress.scope_level | 0, prev = SCOPES.find(y => y.lv === x.lv - 1), seen = !!obs()[prev.key];
      let btn;
      if (x.later) btn = `<span class="dim">${x.later}</span>`;
      else if (lv >= x.lv) btn = '<span class="dim">보유</span>';
      else if (lv < x.lv - 1) btn = `<span class="dim">🔒 ${prev.name} 망원경 먼저</span>`;
      else if (!seen) btn = `<span class="dim">🔒 ${prev.name} 관측 먼저</span>`;
      else btn = `<button data-buy="scope:${x.lv}" ${money < x.price ? 'disabled' : ''}>${x.price.toLocaleString()} 🍬</button>`;
      return `<div class="tline ${x.later ? 'off' : ''}"><span class="ti">🔭</span><span><b>${x.name} · ${x.scope}</b><br><span class="dim">${x.later ? '수성까지 빛으로 약 4.3분' : `관측 미션: ${x.mission}`}</span></span>${btn}</div>`; }).join('')
      + `<p class="dim">망원경은 앞 단계 행성을 관측해야 살 수 있습니다. 이름은 가장 가까울 때 그 행성의 빛이 달까지 오는 시간입니다.</p>`;
  }
  $('tradeBody').innerHTML = h;
}
$('tradeBody').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'riddleIn') { e.preventDefault(); $('riddleGo')?.click(); } });
$('tradeBody').addEventListener('click', async e => {
  if (bank.busy) return;
  if (e.target.id === 'tunnelGo') { closePanel('trade'); tunnelToWest(); return; }
  if (e.target.id === 'rhythmGo') { closePanel('trade'); startRhythm(); return; }
  if (e.target.id === 'rideGo') { closePanel('trade'); startEnding(); return; }
  if (e.target.dataset.av) { wearAvatar(e.target.dataset.av); renderTrade(); return; }
  if (e.target.id === 'riddleGo') {
    const ans = ($('riddleIn')?.value || '').trim(); if (!ans) return;
    bank.busy = true; e.target.disabled = true;
    try {
      const r = await bank.riddleAnswer(progress, ans); riddleState = r.state;
      riddleMsg = r.ok ? `🎉 정답! 별사탕 <b>+${r.reward}</b>` : r.state.tries_left > 0 ? '❌ 틀렸어요. 힌트를 보고 다시 생각해 보세요.' : '❌ 아쉬워요. 내일 새 수수께끼로 다시 만나요.';
      if (r.ok) { toast(`🐇 수수께끼 정답! +${r.reward} 별사탕`, 3); if (r.state.days >= 7 && !avatarOwned('rabbit')) unlockAvatar('rabbit'); }
    } catch (err) { riddleMsg = bankMessage(err); }
    finally { bank.busy = false; renderTrade(); updateHud(); save(); }
    return;
  }
  if (e.target.id === 'sellAll') {
    bank.busy = true; e.target.disabled = true; e.target.textContent = '토끼가 무게를 다는 중…';
    try {
      const r = await bank.sell(progress); if (!r) return;
      const S = st(); S.earned += r.pay; S.sold += r.n;
      lastSale = r; toast(`🐰 ${r.n}개를 팔아 별사탕 ${r.pay.toLocaleString()}개를 받았습니다`, 3);
      trash.setClean(cleanRatio());
    } catch (err) { toast(`🐰 ${bankMessage(err)}`, 4); }
    finally { bank.busy = false; renderTrade(); updateHud(); save(); }
    return;
  }
  if (e.target.dataset.cbet) { casinoBet = +e.target.dataset.cbet; casinoArm = null; renderTrade(); return; }
  if (e.target.dataset.cg && !e.target.disabled) { casinoPlay(e.target.dataset.cg); return; }
  const b = e.target.closest('[data-buy]'); if (!b || b.disabled) return;
  const [kind, key] = b.dataset.buy.split(':');
  const item = kind === 'tool' ? TOOL[key] : kind === 'bag' ? BAG[key] : kind === 'food' ? FOODS.find(x => x.key === key) : SCOPES.find(x => x.lv === +key);
  if (!item) return;
  bank.busy = true; b.disabled = true;
  try {
    await bank.buy(progress, kind, kind === 'scope' ? item.key : key);
    if (kind === 'food') eatFood(key);
    else if (kind === 'tool' && item.passive) { toast(`${item.icon} ${item.name} 장착 완료! 이제 더 빨리 움직일 수 있어요`, 4); }
    else if (kind === 'tool') { equipTool(key, true); toast(`${item.icon} ${item.name}을(를) 샀습니다. 손에 들었어요`, 3); }
    else if (kind === 'bag') toast(`🎒 ${item.name}을(를) 샀습니다. 이제 ${capOf(progress.inventory)}kg까지 들 수 있어요`, 4);
    else { obs()[`bought_${item.key}`] = new Date().toISOString(); toast(`🔭 ${item.scope}을(를) 샀습니다. ${isTouch ? '망원경 버튼' : 'T 키'}으로 ${item.name}을 보세요`, 5); }
  } catch (err) { toast(bankMessage(err), 4); }
  finally { bank.busy = false; renderTrade(); updateHud(); save(); }
});
const cleanRatio = () => Math.min(1, bank.soldKg / CLEAN_GOAL_KG);

// ── 망원경 ──
let scopeKey = 'earth', earthWatch = 0, scopeMsg = '', scopeHz = null;
function openScope(key) {
  if (!started || (modalOpen() && !scope.active && !skyScope.on)) return;
  if (skyScope.on) { skyScope.on = false; skyScope.back = true; $('skyUi').classList.add('hidden'); }
  const lv = progress.scope_level | 0 || 1, owned = SCOPES.filter(x => x.lv <= lv && !x.later);
  if (!key) key = (owned.find(x => !obs()[x.key]) || owned[owned.length - 1]).key;
  if (me.mode === 'lie' && me.view) toggleView();
  scopeKey = key; scopeMsg = ''; earthWatch = 0; keys.clear();
  scope.open(key, scene, { found: !!obs()[key] }); scopeHz = scope.horizon(key); jupFound = new Set(); uranusSide = false; sunChoices = [];
  $('scopeGlare').classList.toggle('hidden', key !== 'sun' || !!obs().sun);
  if (key === 'sun' && obs().sun) { scope.filter = true; setTimeout(() => scope.makeSpots(), 50); } $('scopeUi').classList.remove('hidden'); $('actHint').classList.add('hidden'); trash.showRing(null);
  meAstro.group.visible = false; document.body.classList.add('scopeOn'); renderScopeUi(); renderScopeClose();
  if (!progress.milestones.first_scope) progress.milestones.first_scope = new Date().toISOString();
}
function closeScope(all) {
  closeScopeView();
  if (skyScope.back && all !== true) { skyScope.back = false; showSkyScope(); } else skyScope.back = false;
  renderScopeClose();
}
function closeScopeView() { $('scopeGlare').classList.add('hidden'); document.body.classList.remove('scopeOn'); scope.close(scene); $('scopeUi').classList.add('hidden'); meAstro.group.visible = true; hintKey = '#'; }
$('scopeBtn').onclick = () => scope.active ? closeScope(true) : skyScope.on ? closeSkyScope() : openSkyScope();
$('scopeClose').onclick = () => closeScope();
$('scopeExit').onclick = () => closeScope(true);
function renderScopeClose() { $('scopeClose').textContent = skyScope.back ? '← 하늘로' : '닫기 ✕'; $('scopeExit').classList.toggle('hidden', !skyScope.back); }

// ── 망원경 하늘 보기 (12월 8일): T를 누르면 먼저 하늘을 확대해 둘러보고, 목록이나 하늘의 이름표로 행성을 고름
const skyScope = { on: false, back: false, yaw: 0, pitch: 0.55, fov: 26 };
const skyPts = new Map(); let skyPinch = 0;
const SKY_NAME = { mercury: 'Mercury', venus: 'Venus', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune' };
const skyObjOf = key => key === 'earth' ? sky.earth : key === 'sun' ? sky.sun : sky.planets.find(p => p.userData.name === SKY_NAME[key]);
function openSkyScope() {
  if (!started || modalOpen()) return;
  if (me.mode === 'lie' && me.view) toggleView();
  skyScope.yaw = cam.yaw; skyScope.pitch = 0.55; skyScope.fov = 26; skyScope.back = false;
  showSkyScope();
}
function showSkyScope() {
  keys.clear(); skyScope.on = true; skyPinch = 0;
  $('skyUi').classList.remove('hidden'); $('actHint').classList.add('hidden'); trash.showRing(null);
  meAstro.group.visible = false; document.body.classList.add('scopeOn'); renderSkyList();
  $('skyHint').textContent = isTouch ? '드래그로 둘러보기 · 두 손가락이나 ＋−로 확대' : '드래그로 둘러보기 · 휠이나 ＋−로 확대';
}
function closeSkyScope() {
  skyScope.on = false; skyScope.back = false; $('skyUi').classList.add('hidden'); document.body.classList.remove('scopeOn');
  meAstro.group.visible = true; hintKey = '#'; camera.fov = 60; camera.updateProjectionMatrix();
}
const skyZoom = f => { skyScope.fov = THREE.MathUtils.clamp(skyScope.fov * f, 5, 60); };
function skyDrag(e, dx, dy) {
  if (skyPts.size >= 2) {                                   // 두 손가락: 확대·축소
    skyPts.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b] = [...skyPts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (skyPinch) skyZoom(skyPinch / d); skyPinch = d; return;
  }
  skyPinch = 0;
  const s = (isTouch ? 0.006 : 0.005) * skyScope.fov / 60;  // 확대할수록 천천히 움직임
  skyScope.yaw -= dx * s; skyScope.pitch = THREE.MathUtils.clamp(skyScope.pitch - dy * s, -0.05, 1.52);   // 기본 시점과 같은 방향
}
function skyKeys() {
  const lv = progress.scope_level | 0 || 1;
  return SCOPES.filter(x => !x.later).map(x => {
    const owned = x.lv <= lv, hz = owned ? scope.horizon(x.key) : null;
    return { ...x, owned, seen: !!obs()[x.key], up: !hz || hz.up };
  });
}
function renderSkyList() {
  const list = skyKeys();
  $('skyList').innerHTML = list.map(x => `<button data-sk="${x.key}" ${x.owned ? '' : 'disabled'}>`
    + `<span class="n">${x.owned ? (x.seen ? '✔' : '✨') : '🔒'} ${x.name}</span>`
    + `<span class="s">${!x.owned ? `망원경 ${x.lv}단계` : !x.seen ? '새로 관측' : x.key === 'earth' ? '늘 보임' : x.up ? '지금 떠 있음' : '지평선 아래'}</span></button>`).join('');
  $('skyTags').innerHTML = list.map(x => `<button data-sk="${x.key}" class="${x.owned ? '' : 'lock'}" ${x.owned ? '' : 'disabled'}>${x.owned ? (x.seen ? '' : '✨ ') : '🔒 '}${x.name}</button>`).join('');
}
$('skyList').addEventListener('click', e => { const b = e.target.closest('[data-sk]'); if (b && !b.disabled) openScope(b.dataset.sk); });
$('skyTags').addEventListener('click', e => { const b = e.target.closest('[data-sk]'); if (b && !b.disabled) openScope(b.dataset.sk); });
$('skyIn').onclick = () => skyZoom(0.75); $('skyOut').onclick = () => skyZoom(1.33);
$('skyClose').onclick = closeSkyScope;
$('skyFold').onclick = () => { const f = $('skyPanel').classList.toggle('fold'); $('skyFold').textContent = f ? '펼치기 ▲' : '접기 ▼'; };
const skyV = new THREE.Vector3(), skyW = new THREE.Vector3(); let skyEarthR = null;
function updateSkyTags() {
  for (const el of $('skyTags').children) {
    const o = skyObjOf(el.dataset.sk); if (!o) { el.style.display = 'none'; continue; }
    o.getWorldPosition(skyW); skyV.copy(skyW).sub(camera.position).normalize();
    const p = skyW.clone().project(camera);
    const show = p.z < 1 && Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.92 && skyV.y > 0.01;   // 화면 안, 지평선 위
    el.style.display = show ? '' : 'none';
    let dy = 14;                                              // 지구는 크게 보여서 원반 아래에 이름표
    if (el.dataset.sk === 'earth') { skyEarthR ??= sky.earthMesh.geometry.parameters.radius * sky.earthMesh.getWorldScale(new THREE.Vector3()).x; dy += skyEarthR / skyW.distanceTo(camera.position) / Math.tan(camera.fov * Math.PI / 360) * innerHeight / 2; }
    if (show) el.style.transform = `translate(${((p.x + 1) / 2 * innerWidth).toFixed(1)}px, ${((1 - p.y) / 2 * innerHeight + dy).toFixed(1)}px) translateX(-50%)`;
  }
}
$('scopeLong').onclick = () => { scope.setLong(!scope.long); renderScopeUi(); toast(scope.long ? '🌙 장노출: 빛을 오래 모아 밤쪽도 희미하게 보여요' : '장노출을 껐어요', 2.5); };
$('scopeIn').onclick = () => scope.zoom(0.75); $('scopeOut').onclick = () => scope.zoom(1.33);
$('scopeTabs').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b && !b.disabled) openScope(b.dataset.k); });
$('scopeMission').addEventListener('click', e => {
  const a = e.target.closest('[data-act]');
  if (a?.dataset.act === 'filter') { scope.filter = true; scope.makeSpots(); const n = scope.spotN; sunChoices = [n - 1, n, n + 1].filter(x => x > 0).sort(() => Math.random() - 0.5); $('scopeGlare').classList.add('hidden'); renderMission(); return; }
  if (a?.dataset.act === 'side') { scope.sideView = !scope.sideView; if (scope.sideView) uranusSide = true; renderMission(); return; }
  const b = e.target.closest('[data-ans]'); if (!b) return;
  const v = b.dataset.ans; if (v.includes(':')) planetAnswer(...v.split(':')); else venusAnswer(v);
});
let sunChoices = [], jupFound = new Set(), uranusSide = false;
const SATURN_TILT = [['edge', '거의 옆에서 본 얇은 선'], ['some', '살짝 열린 고리'], ['wide', '활짝 열린 고리']];
function planetAnswer(key, v) {
  if (obs()[key]) return;
  if (key === 'sun') { if (+v === scope.spotN) completeObs('sun', `맞아요! 흑점은 주변보다 온도가 낮아 어둡게 보여요. 태양은 약 8분 20초 전의 모습입니다.`); else { scopeMsg = '다시 세어 보세요. 확대하면 더 잘 보여요.'; renderMission(); } return; }
  if (key === 'saturn') { const b = Math.abs(scope.ringTilt()), ok = b < 5 ? 'edge' : b < 15 ? 'some' : 'wide';
    if (v === ok) completeObs('saturn', `맞아요! 오늘 고리는 ${b.toFixed(1)}° 기울어 보여요. 약 15년마다 고리가 옆으로 서서 거의 사라져 보입니다.`); else { scopeMsg = '다시 보세요. 고리가 얼마나 넓게 열려 있는지 보면 돼요.'; renderMission(); } return; }
  if (key === 'uranus') { if (v === 'roll') completeObs('uranus', '맞아요! 천왕성은 옆으로 누운 채 태양 둘레를 돌아서, 극지방이 42년 동안 낮, 42년 동안 밤이 됩니다.'); else { scopeMsg = '옆에서 보기로 다시 보세요. 자전축(고리와 수직인 방향)이 어디를 향하나요?'; renderMission(); } }
}
const VENUS_SHAPES = [['thin', '가느다란 초승달'], ['half', '반달'], ['full', '둥근 달에 가까움']];
function venusTruth() { const f = scope.venusPhase(); return f < 0.35 ? 'thin' : f < 0.65 ? 'half' : 'full'; }
function renderScopeUi() {
  const S = SCOPES.find(x => x.key === scopeKey), d = distanceFromMoon(scopeKey), lv = progress.scope_level | 0 || 1;
  $('scopeT').innerHTML = `🔭 ${S.scope} · <span>${S.name}</span>`;
  const naked = ({
    earth: '맨눈으로는 두꺼운 빛 테두리, 망원경으로는 얇은 대기',
    mercury: '맨눈으로는 해 뜨기 전·해 진 뒤 잠깐 보이는 빛점, 망원경으로는 달처럼 모양이 변하는 작은 공(대기는 거의 없음)',
    sun: '맨눈으로도 망원경으로도 절대 직접 보면 안 되는 빛, 필터를 끼우면 흑점이 보이는 표면',
    jupiter: '맨눈으로는 밝은 빛점, 망원경으로는 줄무늬와 위성 4개',
    saturn: '맨눈으로는 노란 빛점, 망원경으로는 고리',
    uranus: '맨눈으로는 아주 어두운 곳에서만 겨우 보이는 점, 망원경으로는 청록색 원반',
    neptune: '맨눈으로는 볼 수 없음, 망원경으로만 보이는 푸른 원반',
  })[scopeKey] || '맨눈으로는 작은 빛점, 망원경으로는 실제 모양과 얇은 대기';
  const hz = scopeHz, when = hz && !hz.up ? (hz.hours == null ? '한동안 뜨지 않아요' : hz.hours < 24 ? `약 ${hz.hours}시간 뒤 떠올라요` : `약 ${Math.floor(hz.hours / 24)}일 ${hz.hours % 24 ? `${hz.hours % 24}시간 ` : ''}뒤 떠올라요`) : '';
  const hzLine = !hz || scopeKey === 'earth' ? '' : hz.up ? `<br><span class="dim">지금 달 하늘 고도 ${Math.round(hz.alt)}°</span>` : `<br><span class="dim">🌑 실제 달에서는 지금 지평선 아래예요 · ${when}. 망원경 시야로 보정해 보여 드려요.</span>`;
  $('scopeD').innerHTML = `오늘 달에서 <b>${fmtKm(d.km)}</b> · 빛으로 <b>${fmtLight(d.sec)}</b> 전에 출발한 모습<br>${naked}${hzLine}`;
  $('scopeLong').classList.toggle('hidden', scopeKey !== 'earth'); $('scopeLong').classList.toggle('on', scope.long);
  $('scopeTabs').innerHTML = SCOPES.filter(x => !x.later).map(x => `<button data-k="${x.key}" class="${x.key === scopeKey ? 'on' : ''}" ${x.lv > lv ? 'disabled' : ''}>${obs()[x.key] ? '✔ ' : x.lv > lv ? '🔒 ' : ''}${x.name}</button>`).join('');
  renderMission();
}
function renderMission() {
  const done = obs()[scopeKey], S = SCOPES.find(x => x.key === scopeKey);
  let h = '';
  if (done) h = `✔ <b>${S.name} 관측 완료</b> · ${new Date(done.at).toLocaleDateString('ko-KR')} (그때 거리 ${fmtKm(done.km)})`;
  else if (scopeKey === 'earth') {
    const face = scope.facing(127.8, 37);
    const night = scope.lit(127.8, 37) < 0;
    h = face > 0.12 ? `관측 미션: 지구에서 <b>한반도</b>를 찾아 눌러 보세요. ${isTouch ? '+ 버튼' : '휠이나 + 키'}로 확대하고, 드래그로 둘러볼 수 있어요.${night && !scope.long ? '<br>지금 한반도는 <b>밤</b>이라 어두워요. <b>🌙 장노출</b>을 켜 보세요.' : ''}`
      : `관측 미션: <b>한반도</b>는 지금 지구 반대편이라 보이지 않아요. 대신 지구를 <b>1분</b> 동안 지켜보면 관측이 끝납니다. (${Math.max(0, 60 - Math.floor(earthWatch))}초 남음)`;
  } else if (scopeKey === 'venus') {
    h = `관측 미션: 금성도 달처럼 모양이 변합니다. 지금 금성은 <b>어떤 모양</b>인가요?<div class="opts">${VENUS_SHAPES.map(([k, n]) => `<button data-ans="${k}">${n}</button>`).join('')}</div>`;
  } else if (scopeKey === 'mars') {
    h = `관측 미션: 화성의 북극이나 남극에 있는 <b>하얀 극관(얼음)</b>을 찾아 눌러 보세요.`;
  } else if (scopeKey === 'mercury') {
    h = `관측 미션: 수성은 늘 <b>태양 가까이</b> 숨어 있어요. 드래그로 눈부신 태양 쪽을 둘러보며 작은 <b>수성</b>을 찾아 눌러 보세요.`;
  } else if (scopeKey === 'sun') {
    h = !scope.filter ? `⚠️ <b>실제 태양은 망원경이나 맨눈으로 절대 보지 마세요.</b> 눈이 크게 다칩니다.<br>게임 속 망원경에도 먼저 태양 필터를 끼워야 해요.<div class="opts"><button data-act="filter">🕶 태양 필터 끼기</button></div>`
      : `관측 미션: 태양 표면의 검은 점, <b>흑점</b>은 몇 개인가요?<div class="opts">${sunChoices.map(n => `<button data-ans="sun:${n}">${n}개</button>`).join('')}</div><div class="dim" style="margin-top:4px">흑점 위치는 실제 관측 자료가 아니라 날짜로 만든 연습용입니다.</div>`;
  } else if (scopeKey === 'jupiter') {
    const need = Object.keys(MOON_NAMES).filter(k => scope.moons[k].visible), hid = Object.keys(MOON_NAMES).filter(k => !scope.moons[k].visible);
    h = `관측 미션: 목성 옆의 작은 점, <b>갈릴레이 위성</b>을 찾아 눌러 보세요. 오늘의 실제 위치입니다.<br>${need.map(k => `${jupFound.has(k) ? '✔' : '○'} ${MOON_NAMES[k]}`).join(' · ')}${hid.length ? ` <span class="dim">(${hid.map(k => MOON_NAMES[k]).join('·')}은 지금 목성 뒤에 숨어 있어요)</span>` : ''}<br><span class="dim">위성은 목성에서 꽤 멀리 있어요. <b>${isTouch ? '− 버튼' : '휠이나 − 키'}</b>로 축소해서 찾아보세요.</span>`;
  } else if (scopeKey === 'saturn') {
    h = `관측 미션: 지금 토성의 <b>고리</b>는 우리 쪽으로 얼마나 기울어 보이나요?<div class="opts">${SATURN_TILT.map(([k, n]) => `<button data-ans="saturn:${k}">${n}</button>`).join('')}</div>`;
  } else if (scopeKey === 'uranus') {
    h = `관측 미션: 천왕성은 자전축이 98°나 기울어 있어요. 지금은 극이 우리 쪽을 향하는 시기라 고리가 둥글게 보여요.<div class="opts"><button data-act="side">${scope.sideView ? '↩ 실제 모습' : '↔ 옆에서 보기'}</button></div>${scope.sideView ? '<div class="dim">옆에서 본 모습은 이해를 돕는 그림이에요(실제 망원경으로는 이 방향에서 볼 수 없어요).</div>' : ''}`
      + (uranusSide ? `<div style="margin-top:6px">천왕성은 어떻게 돌고 있나요?</div><div class="opts"><button data-ans="uranus:top">팽이처럼 서서 돈다</button><button data-ans="uranus:roll">옆으로 누워 굴러가듯 돈다</button></div>` : '');
  } else if (scopeKey === 'neptune') {
    h = `관측 미션: 빛으로 4시간 너머, 어딘가에 <b>작은 푸른 점</b>이 있어요. 드래그로 둘러보며 찾아 눌러 보세요.`;
  }
  if (scopeMsg) h += `<div class="dim" style="margin-top:6px">${scopeMsg}</div>`;
  $('scopeMission').innerHTML = h;
}
async function completeObs(key, note) {
  if (obs()[key] || bank.busy) return;
  const d = distanceFromMoon(key), S = SCOPES.find(x => x.key === key), next = SCOPES.find(x => x.lv === S.lv + 1);
  bank.busy = true;
  try {
    const reward = await bank.observe(progress, key, d.km);
    scopeMsg = note || '';
    toast(`🔭 ${S.name} 관측 완료! 지금 본 빛은 ${fmtLight(d.sec)} 전에 출발한 빛입니다${reward ? ` · 관측 보상 +${reward} 🍬` : ''}`, 6);
    if (next && !next.later) setTimeout(() => toast(`상점에 ${next.name} 망원경(${next.scope})이 열렸습니다`, 5), 2500);
  } catch (err) { scopeMsg = bankMessage(err); }
  finally { bank.busy = false; renderScopeUi(); updateHud(); save(); }
}
function scopeTap(x, y) {
  if (obs()[scopeKey]) return;
  if (scopeKey === 'mercury' || scopeKey === 'neptune') {
    if (scope.hitPlanet(x, y)) { scope.focus(); completeObs(scopeKey, scopeKey === 'mercury' ? '찾았어요! 수성은 태양에서 28° 넘게 떨어지지 않아서, 지구에서는 해 뜨기 전이나 해 진 뒤 잠깐만 보여요.' : '찾았어요! 해왕성은 망원경으로만 보이는 행성이에요. 이제 아홉 개의 천체를 모두 봤습니다. 북쪽 천문대 석판의 마지막 빈칸이 반짝이기 시작했어요…'); }
    else { scopeMsg = '거기는 아니에요. 조금 더 둘러보세요.'; renderMission(); }
    return;
  }
  if (scopeKey === 'jupiter') {
    const k = scope.moonAt(x, y);
    if (k && !jupFound.has(k)) { jupFound.add(k); toast(`🪐 ${MOON_NAMES[k]}를 찾았어요!`, 1.8); }
    const need = Object.keys(MOON_NAMES).filter(m => scope.moons[m].visible);
    if (need.every(m => jupFound.has(m))) { completeObs('jupiter', `모두 찾았어요! 갈릴레이가 1610년에 처음 본 위성들입니다. 며칠마다 자리가 바뀌니 다른 날 다시 보세요.`); return; }
    if (!k) scopeMsg = '위성은 목성 옆에 한 줄로 늘어선 작은 점이에요.';
    else scopeMsg = '';
    renderMission(); return;
  }
  if (scopeKey === 'sun' || scopeKey === 'saturn' || scopeKey === 'uranus') return;
  const p = scope.pick(x, y);
  if (scopeKey === 'earth') {
    if (!p) { scopeMsg = '지구 위를 눌러 주세요'; renderMission(); return; }
    if (p.lon >= 124 && p.lon <= 131 && p.lat >= 33 && p.lat <= 43) { completeObs('earth', '찾았어요! 저기가 한반도입니다. 밤이면 도시 불빛이 보여요.'); return; }
    scopeMsg = `누른 곳은 대략 ${p.lat >= 0 ? '북위' : '남위'} ${Math.abs(p.lat).toFixed(0)}°, ${p.lon >= 0 ? '동경' : '서경'} ${Math.abs(p.lon).toFixed(0)}° 근처예요. 한반도는 북위 33~43°, 동경 124~131°에 있어요.`;
  } else if (scopeKey === 'mars') {
    if (!p) { scopeMsg = '화성 위를 눌러 주세요'; renderMission(); return; }
    if (Math.abs(p.lat) >= 62) { completeObs('mars', `찾았어요! ${p.lat > 0 ? '북극' : '남극'}의 극관은 얼음(물과 드라이아이스)으로 되어 있어요.`); return; }
    scopeMsg = '거기는 극관이 아니에요. 화성의 맨 위나 맨 아래 하얀 부분을 찾아보세요.';
  } else return;
  renderMission();
}
function venusAnswer(a) {
  if (obs().venus) return;
  const ok = venusTruth(), pct = Math.round(scope.venusPhase() * 100);
  if (a === ok) completeObs('venus', `맞아요! 지금 금성은 햇빛을 받는 면이 ${pct}%만 보입니다. 금성이 지구와 가까울수록 가늘어져요.`);
  else { scopeMsg = '다시 자세히 보세요. 밝게 빛나는 부분의 모양을 보면 됩니다.'; renderMission(); }
}
function scopeTick() {
  if (scopeKey === 'earth' && !obs().earth && scope.facing(127.8, 37) <= 0.12) { earthWatch += 0.5; if (earthWatch >= 60) completeObs('earth', '1분 동안 지구를 지켜봤어요. 한반도가 이쪽으로 돌아오면 다시 찾아보세요.'); else renderMission(); }
}

// ── 할 일 ──
function updateQuest() {
  if (!progress) return;
  const S = st(), O = obs(), lv = progress.scope_level | 0 || 1, inv = progress.inventory, money = progress.money | 0;
  let q;
  if (!S.picked) q = `반짝이는 쓰레기 더미에 다가가 ${isTouch ? '<b>줍기</b> 버튼' : '<b>E</b>'}를 눌러 주워 보세요.`;
  else if (!S.sold) q = loadOf(inv) > 0 ? `주머니가 차면 <b>달토끼 방앗간</b>(🐰)에 가져가 파세요. ${pouchSummary(inv)}` : '쓰레기를 주워 보세요.';
  else {
    const cur = SCOPES.find(x => x.lv === lv), next = SCOPES.find(x => x.lv === lv + 1);
    const key = isTouch ? '<b>🔭 망원경</b> 버튼' : '<b>T</b>';
    if (cur && !O[cur.key]) q = `${key}으로 <b>${cur.name}</b>을(를) 보세요. 미션: ${cur.mission}`;
    else if (next) q = money >= next.price ? `<b>상점</b>에서 ${next.name} 망원경(${next.scope})을 사세요.` : `별사탕 <b>${next.price.toLocaleString()}</b>개를 모아 ${next.name} 망원경을 사세요. (${money.toLocaleString()} / ${next.price.toLocaleString()})`;
    else q = `아홉 개의 천체를 모두 봤어요! 북쪽 천문대 석판에 <b>빈칸 하나</b>가 남았습니다… (다음 단계)`;
    if (lv >= 3 && O.mars && !westOpen()) q += `<br><span class="dim">상점에서 청소기·곡괭이를 마련하면 서쪽 광산이 열려요.</span>`;
  }
  if (q !== $('questT').innerHTML) $('questT').innerHTML = q;
}

// ---------- 매 프레임 ----------
const clock = new THREE.Clock(); let t = 0, sendT = 0, lastSent = { x: 0, z: 0, r: 0, s: -1 }, hbT = 0;
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();

// 원 밖으로 밀어내기: 경계(반지름 R)에 딱 붙이고 안쪽으로 향하던 속도만 없앰 → 벽을 따라 미끄러짐
function pushOut(cx, cz, R, fx = 0, fz = 0) {
  let ox = me.pos.x - cx, oz = me.pos.z - cz, od = Math.hypot(ox, oz);
  if (od >= R) return;
  if (od < 1e-3) { ox = fx || 0.01; oz = fz; od = Math.hypot(ox, oz); }
  const nx = ox / od, nz = oz / od; me.pos.x = cx + nx * R; me.pos.z = cz + nz * R;
  const vn = me.vel.x * nx + me.vel.z * nz; if (vn < 0) { me.vel.x -= nx * vn; me.vel.z -= nz * vn; }
}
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
  const boosted = progress?.inventory.tools.includes('boost');
  const speed = (isRunning() ? RUN : WALK) * mag * (boosted ? BOOST : 1);
  const ctrl = me.onGround ? 8 : 1.2;                       // 공중에서는 방향을 조금만 틀 수 있음
  me.vel.x += (want.x * speed - me.vel.x) * Math.min(1, ctrl * dt);
  me.vel.z += (want.z * speed - me.vel.z) * Math.min(1, ctrl * dt);
  if (mag > 0.15) { const target = Math.atan2(want.x, want.z); let d = target - me.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); me.yaw += d * Math.min(1, dt * 10); }
  me.vel.y -= GRAVITY * dt;
  if (!me.onGround) { let d = me.yaw - (me.spinPrev ?? me.yaw); d = Math.atan2(Math.sin(d), Math.cos(d)); me.spin = (me.spin || 0) + d; } else me.spin = 0;
  me.spinPrev = me.yaw;
  me.pos.addScaledVector(me.vel, dt);
  // 갈 수 있는 범위·투명벽: 경계에 딱 붙이고, 벽 쪽으로 향하던 속도는 없앰 (밀려났다 다시 들어가며 떨리던 문제)
  const dxc = me.pos.x - PLAY_CENTER.x, dzc = me.pos.z - PLAY_CENTER.z, r = Math.hypot(dxc, dzc);
  if (r > PLAY_RADIUS) { const nx = dxc / r, nz = dzc / r; me.pos.x = PLAY_CENTER.x + nx * PLAY_RADIUS; me.pos.z = PLAY_CENTER.z + nz * PLAY_RADIUS; const vn = me.vel.x * nx + me.vel.z * nz; if (vn > 0) { me.vel.x -= nx * vn; me.vel.z -= nz * vn; } if (toastT <= 0) toast('더 가면 길을 잃어요. 아직은 여기까지입니다'); }
  // 큰 구조물은 뚫고 지나가지 않음
  for (const [cx, cz, cr] of COLLIDERS) pushOut(cx, cz, cr);
  // 북쪽 마을: 목성 관측 + 동물 모습 하나
  if (progress && north.inside(me.pos.x, me.pos.z) && !northOpen()) { pushOut(north.center.x, north.center.z, north.r, 0, 0.01); if (toastT <= 0) toast(`🔒 별자리 자물쇠 (${northLocks()}/7): ${northNeed()}`, 4); }
  // 남쪽 마을: 화성 관측을 마쳐야 들어감
  if (progress && south.inside(me.pos.x, me.pos.z) && !obs().mars) { pushOut(south.center.x, south.center.z, south.r, 0, -0.01); if (toastT <= 0) toast('🐮 남쪽 마을 우주 농장은 망원경으로 화성 관측을 마치면 들어갈 수 있어요', 4); }
  // 서쪽 마을: 청소기와 곡괭이가 있어야 들어감
  if (progress && mine.inside(me.pos.x, me.pos.z) && !westOpen()) { pushOut(mine.center.x, mine.center.z, mine.r, 0.01, 0); if (toastT <= 0) toast('⛏️ 서쪽 마을 우주 광산은 무선청소기와 곡괭이가 있어야 들어갈 수 있어요 (상점)', 4); }
  const gy = groundY(me.pos.x, me.pos.z);
  if (me.pos.y <= gy && !me.onGround) judgeSpin();
  if (me.pos.y <= gy) { if (!me.onGround && me.vel.y < -1.5) { stampStep(true); music.land(Math.min(1, (-me.vel.y - 1.5) / 6)); } else if (!me.onGround && me.vel.y < -0.5) music.step(true); me.pos.y = gy; me.vel.y = 0; me.onGround = true; }
  else if (me.pos.y > gy + 0.05) me.onGround = false;
  // 상태
  const hs = Math.hypot(me.vel.x, me.vel.z);
  me.state = me.mode === 'sit' ? ST.SIT : me.mode === 'lie' ? ST.LIE : !me.onGround ? ST.AIR : hs > 4 ? ST.RUN : hs > 0.4 ? ST.WALK : ST.IDLE;
  if (me.state === ST.RUN && me.onGround) { me.vel.y = 1.1; me.onGround = false; }   // 캥거루처럼 통통
  if (me.onGround && hs > 0.4) { me.stepAcc += hs * dt; if (me.stepAcc > 0.6) { me.stepAcc = 0; stampStep(false); if ((me.stepN = (me.stepN | 0) + 1) % 2 === 0) music.step(false); } }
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
  if (skyScope.on) {                      // 망원경 하늘 보기: 눈높이에서 좁은 화각으로
    camera.position.lerp(me.pos.clone().setY(me.pos.y + 1.5), Math.min(1, dt * 5));
    camera.fov += (skyScope.fov - camera.fov) * Math.min(1, dt * 8); camera.updateProjectionMatrix();
    const cp = Math.cos(skyScope.pitch);
    camera.lookAt(camera.position.clone().add(new THREE.Vector3(Math.sin(skyScope.yaw) * cp, Math.sin(skyScope.pitch), Math.cos(skyScope.yaw) * cp)));
    meAstro.group.visible = false;
    return;
  }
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
  // 큰 건물 근처: 카메라를 낮추고 조금 뒤로 빼서 올려다보게 (건물이 웅장해 보이도록)
  let near = 0;
  for (const [lx, lz, r] of LANDMARKS) { const d = Math.hypot(me.pos.x - lx, me.pos.z - lz); near = Math.max(near, THREE.MathUtils.clamp((r - d) / (r * 0.5), 0, 1)); }
  landmarkK += (near - landmarkK) * Math.min(1, dt * 1.5);
  // 카메라를 캐릭터에서 더 멀리 빼고 화각을 좁히면, 캐릭터 크기는 그대로인 채 건물이 상대적으로 커 보임
  const pitch = cam.pitch * (1 - 0.6 * landmarkK), dist = cam.dist * (1 + 0.7 * landmarkK);
  const fov = 60 - 18 * landmarkK; if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
  const off = new THREE.Vector3(-Math.sin(cam.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(cam.yaw) * Math.cos(pitch)).multiplyScalar(dist);
  const want = head.clone().add(off);
  const gy = groundY(want.x, want.z) + 0.4; if (want.y < gy) want.y = gy;
  camera.position.lerp(want, Math.min(1, dt * 6));
  camera.lookAt(head.clone().setY(head.y + 1.6 + 0.5 * landmarkK));
}
// [x, z, 효과 반경] 방앗간·상점·스핑크스·카지노·천문대·헛간
const LANDMARKS = [[26, 46, 22], [-19, -20.5, 30], [13, -14, 20], [-35, 4, 34], [-146, 21, 26], [-63, -75, 24], [-61, 61, 20]];
let landmarkK = 0;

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
  if (ending.el && !ending.el.classList.contains('hidden')) { clock.getDelta(); requestAnimationFrame(frame); return; }   // 엔딩 중에는 달 화면을 쉼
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
  animate(meAstro, me.state, t, dt, selfView.signal); animateAnimal(meAstro, me.state, t); tickView(selfView, dt);
  for (const o of others.values()) {
    if (o.target) o.pos.lerp(o.target, Math.min(1, dt * 8));
    o.astro.group.position.copy(o.pos);
    let d = o.yaw - o.astro.group.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.astro.group.rotation.y += d * Math.min(1, dt * 8);
    o.t += dt; animate(o.astro, o.state, o.t, dt, o.signal); animateAnimal(o.astro, o.state, o.t); tickView(o, dt);
    placeTag(o.tag, o.pos, o.state === ST.LIE ? 0.8 : 1.9, !!o.target);
  }
  placeTag(myTag, me.pos, me.state === ST.LIE ? 0.8 : 1.9, started && !(me.mode === 'lie' && me.view));
  updateCamera(dt);
  places.night = sky.sunDir.y < -0.02; trash.update(dt, me.pos, t); places.update(t); if (progress) { south.open = !!obs().mars; south.gem.visible = south.open && !bank.gemFoundToday(progress); } south.update(dt, t, me); if (progress) { dolphinCheck(dt); quokkaCheck(); north.setState(new Set(Object.keys(obs())), northLocks(), !!obs().neptune); } north.update(dt, t); casinoHall.update(t); ufo.update(t); boostFx.update(t); updateTuto(dt, t); constellations.update(t); music.setMood((me.mode === 'lie' && me.view) || scope.active || skyScope.on ? 'sky' : 'ground'); skyTrash.update(dt, t, me.pos); mine.update(dt);
  if (started) { updateWork(dt); updateFish(dt); }
  // 하늘·빛
  sky.update(new Date(), false, dt); sky.animate(dt); sky.follow(camera);
  const sunUp = THREE.MathUtils.smoothstep(sky.sunDir.y, -0.04, 0.12);
  sunLight.intensity = 2.3 * sunUp; sunLight.visible = sunUp > 0.01;
  sunLight.target.position.copy(me.pos); sunLight.position.copy(me.pos).addScaledVector(sky.sunDir, 80);
  earthshine.target.position.copy(me.pos); earthshine.position.copy(me.pos).addScaledVector(sky.earthDir, 80);
  earthshine.intensity = 0.35 + 0.35 * (1 - sunUp); ambient.intensity = 0.38 + 0.12 * (1 - sunUp);
  chatLog.update();
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').style.opacity = 0; }
  if (scope.active) { scope.update(new Date(), camera, dt); scope.render(renderer); if (Math.floor(t * 2) !== Math.floor((t - dt) * 2)) scopeTick(); }
  else { if (skyScope.on) updateSkyTags(); post.render(scene, camera); }
  if (started && !fpsWarned && quality !== 'low') { fpsAcc += dt; fpsN++; if (fpsAcc > 8) { const fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; if (fps < 24) { fpsWarned = true; toast('화면이 느리면 오른쪽 "그래픽"에서 한 단계 낮춰 보세요', 6); } } }
  requestAnimationFrame(frame);
}
addEventListener('resize', () => { if (scope.active) scope.update(new Date(), camera, 0); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); post.resize(); });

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
window.__p91 = { south, north, ending, meAstro, version: VERSION, me, sky, net, camera, cam, trash, scope, skyTrash, mine, bank, get progress() { return progress; } };
window.__fish = () => fish && { x: fish.x, in: fish.x >= fish.zone[0] + 0.02 && fish.x <= fish.zone[1] - 0.02, hits: fish.hits };
frame();
