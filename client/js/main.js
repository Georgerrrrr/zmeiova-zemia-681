// Главен цикъл: свързва мрежа, вход, физика, камера, рендер, интерфейс и звук.
import * as THREE from 'three';
import { T, LANG, LANGS, addRefs } from './i18n/index.js';
import { isHigh, baseQuality, lowerQuality, weakGpu, viewOf, VIEWS } from './core/quality.js';
import { actionFor, WINDOWS } from './core/keys.js';
import { state, bus, saveSettings, setPhase, setTarget } from './core/state.js';
import { net, connect, setSnapSink } from './core/net.js';
import { worldKey } from './core/accountkey.js';
import { WEB, webAuth, webMe } from './core/pokana.js';
import { interp, dashAt } from './core/interp.js';
import { initFullscreen } from './core/fullscreen.js';
import { createInput } from './core/input.js';
import { createIntro } from './core/intro.js';
import { SCENES } from './core/sceni.js';
import { shownTime } from './core/chas.js';
import { poletPose } from '../shared/polet.js';
import { tiho } from '../shared/nachalo.js';
import { landingNow, shiftAt, poletCam, KAC } from './core/kacane.js';
import { step, groundAt } from './core/physics.js';
import { createEzda } from './core/ezda.js';
import { horoPose, nearHit, HIT_WINDOW } from '../shared/horo.js';
import { rideRoute, ridePose } from '../shared/ride.js';
import { createRobbers } from './core/razboynici.js';
import { DUNGEONS, dungeonAt, dungeonOrigin } from '../shared/dungeons.js';
import { wantedNodes } from './core/questhelp.js';
import { clearLine } from '../shared/los.js';
import { heightAt, footAt, caveUnder, rockStops, waterAt, inBounds, colliderAt, boulderAt, regionAt, landscapeAt, inSafeZone, ceilingAt, DUNGEON_GATES, portalAt, nodesNear, NODE_TYPES, RESOURCE_NODES, POIS, START_CITY, STATIONS } from '../shared/world.js';
import { startOf } from '../shared/starts.js';
import * as K from '../shared/constants.js';
import { ABILITIES } from '../shared/data/abilities.js';
import { AURAS } from '../shared/data/auras.js';
import { perk } from '../shared/data/races.js';
import { MOBS } from '../shared/data/mobs.js';
import { NPCS } from '../shared/data/npcs.js';
import { QUESTS } from '../shared/data/quests.js';
import { ITEMS } from '../shared/data/items.js';
import { createWorldRenderer } from './render/world.js';
import { createEntityRenderer } from './render/entities.js';
import { createUI } from './ui/index.js';
import { createAudio } from './audio/index.js';

// Имената в данните се превеждат на място, преди да е създадено каквото и да е.
if (LANG !== 'bg') try { await (await import('../shared/data/localize.js')).localize(LANG); } catch (e) { console.warn('[i18n] данните остават на български:', e.message); }
addRefs({ NODE_TYPES });
document.documentElement.lang = LANG; document.title = T('681: Земя на змейове'); document.querySelector('meta[name=description]')?.setAttribute('content', T('Българско MMORPG в света на 681 г.: ханове, юнаци, самодиви и змейове.'));

const $ = (id) => document.getElementById(id);
$('view').setAttribute('aria-label', T('Светът на играта'));
state.solo = !!window.__SOLO__;
const canvas = $('view'), S = state.settings;

// последните грешки: влизат в доклада за бъг (F2)
const errors = [], noteError = (m) => { errors.push(new Date().toISOString().slice(11, 19) + ' ' + String(m).slice(0, 300)); if (errors.length > 20) errors.shift(); };
addEventListener('error', (e) => noteError(e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno)); addEventListener('unhandledrejection', (e) => noteError(e.reason?.stack?.slice(0, 300) || e.reason));

// ---------- рендер ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: S.quality !== 'low', powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.CustomToneMapping; // кривата е в render/world-atmo.js
const setLight = () => { renderer.toneMappingExposure = 1.5 * Math.min(2.5, Math.max(0.5, +S.brightness || 1)); }; setLight();
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
let pixelScale = 1, composer = null;
if (!S.qualityPicked && S.quality !== 'low' && weakGpu(renderer)) S.quality = 'low';
const maxPR = () => Math.min(devicePixelRatio || 1, { low: 1, medium: 1.5, high: 2 }[baseQuality(S.quality)]);
function resize() {
  const w = innerWidth, h = innerHeight; camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix();
  renderer.setPixelRatio(maxPR() * pixelScale); renderer.setSize(w, h, false);
  composer?.setPixelRatio(maxPR() * pixelScale); composer?.setSize(w, h);
}
async function setupComposer() {
  composer?.passes.forEach((p) => p.dispose?.()); composer?.dispose?.(); composer = null; // и буферите на проходите: при слизане на нивото паметта се връща
  if (!isHigh(S.quality)) return;
  const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { WorldPost }, { SMAAPass }] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'), import('./render/world-post.js'), import('three/addons/postprocessing/SMAAPass.js')]);
  if (!isHigh(S.quality)) return;
  const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(innerWidth, innerHeight) });
  composer = new EffectComposer(renderer, rt);
  { const c = composer, a = c.renderTarget1, b = c.renderTarget2, draw = c.render.bind(c); a.depthTexture?.dispose(); a.depthTexture = null; a.depthBuffer = false; a.samples = 0; // MSAA и дълбочина само там, където се рисува сцената
    c.render = (d) => { c.writeBuffer = a; c.readBuffer = b; draw(d); }; }
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(new WorldPost(camera, world.uniforms, S.quality === 'ultra' ? world.volume : null));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.2, 0.5, 1.0));
  composer.addPass(new SMAAPass()); // след сиянието, преди тоналната крива: доизглажда ръбовете, които MSAA не лови (алфа, отблясъци)
  composer.addPass(new OutputPass()); resize();
}
addEventListener('resize', resize);

const world = createWorldRenderer({ scene, renderer, camera, quality: S.quality });
const ents = createEntityRenderer({ scene, camera, heightAt, quality: S.quality }); renderer.domElement.addEventListener('webglcontextrestored', () => ents.restore());
const audio = createAudio();
setSnapSink((m) => interp.onSnap(m, state.ents));

// ---------- локален играч ----------
const body = { x: 0, y: 0, z: 0, vy: 0, grounded: true, swimming: false, under: false, lift: 0 };
const cam = { yaw: Math.PI, pitch: 0.28, dist: 8, want: 8, y: 0 };
let heading = 0, strafe = 0, faceUntil = 0, dodge = null, gathering = null, lastGather = 0, attacking = false, anim = 'idle', speedNow = 0, lastMove = 0, lastSent = '', emoteSit = false, horoOff = 0, pickUntil = 0;
const me = () => state.me;
const now = () => performance.now(), srvNow = () => Date.now() + state.timeOffset;

function playerAsEnt() {
  const m = me(), equip = {};
  for (const k in m.equipment || {}) if (m.equipment[k]) equip[k] = m.equipment[k].item;
  return { id: m.id, kind: 'player', self: true, horo: m.horo || null, hpow: m.horoHeat?.[1] || 0, name: m.name, race: m.race, classId: m.classId, look: m.look, equip, x: state.pos.x, y: state.pos.y, z: state.pos.z, yaw: state.pos.yaw,
    anim, hp: m.hp, maxHp: m.maxHp, res: m.res, maxRes: m.maxRes, level: m.level, auras: m.auras || [], cast: m.cast, mounted: m.mounted, sheathed: !!m.sheathed, ride: !!m.ride, polet: !!m.polet, yz: m.yz || 0, nosi: m.yaytse === 'nosi', zm: m.zmeyche && (!m.zmeyche.hide || m.yz) ? { n: m.zmeyche.name, c: m.zmeyche.tint, s: m.zmeyche.stage, r: m.zmeyche.nrav?.[0] || null, o: m.zmeyche.nakit || null } : null, pvp: m.pvp };
}
function auraMods() {
  let speed = me().stats?.speed ?? 1, stop = false, root = false;
  for (const a of me().auras || []) { const d = AURAS[a.aura]; if (!d) continue; if (d.mods?.speed) speed *= d.mods.speed; stop ||= d.stun; root ||= d.root; }
  const m = me(); speed *= m.mounted ? perk(m.race, 'mountSpeed') : !m.combat && K.isNight(srvNow()) ? perk(m.race, 'nightSpeed') : 1;
  return { speed, stop, root };
}
const myStamina = () => me().stamina ?? 100;

/** Набег и скок: тялото тича дотам, командите чакат. Сървърът вече ни брои пристигнали. */
let dash = null;
function runDash(dt) {
  const k = (now() - dash.t0) / dash.ms, q = dashAt(dash, k, heightAt), p = state.pos, v = Math.hypot(q.x - body.x, q.z - body.z) / Math.max(dt, 1e-3);
  Object.assign(body, { x: q.x, y: q.y, z: q.z, vx: 0, vz: 0, vy: 0, grounded: true }); p.x = q.x; p.y = q.y; p.z = q.z; turnTo(q.yaw, dt * 22);
  speedNow += (Math.min(v, 20) - speedNow) * Math.min(1, dt * 16); anim = dash.leap ? 'jump' : 'sprint'; ents.setTransform(me().id, p.x, p.y, p.z, p.yaw, anim, speedNow);
  if (k >= 1) { dash = null; lastMove = 0; lastSent = ''; faceUntil = now() + 500; }
}
/** Конска поща: маршрутът се смята и тук, и на сървъра по същите пътища; играчът само гледа. */
let route = null;
function runRide(dt, r) {
  if (route?.t0 !== r.t0) route = { t0: r.t0, R: rideRoute(r) }; if (!route.R) return; state.ride = { to: r.to, start: r.t0, end: r.t0 + route.R.ms };
  const q = ridePose(route.R, srvNow() - r.t0), p = state.pos; dash = dodge = null; attacking = false; stopGather(); if (state.follow) follow(null);
  Object.assign(body, { x: q.x, y: body.y + (q.y - body.y) * Math.min(1, dt * 14), z: q.z, vx: 0, vz: 0, vy: 0, grounded: true, swimming: false, under: false }); if (Math.abs(body.y - q.y) > 3) body.y = q.y;
  p.x = body.x; p.y = body.y; p.z = body.z; turnTo(q.yaw, dt * 7); speedNow = Math.min(18, q.speed); anim = 'ride';
  if (!input.dragging()) { let d = (p.yaw - cam.yaw) % (Math.PI * 2); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; if (now() - lookedAt > 2500) { cam.yaw += d * Math.min(1, dt * 1.6); cam.pitch += (0.3 - cam.pitch) * Math.min(1, dt * 1.2); } } // камерата сама се връща зад коня
  ents.setTransform(me().id, p.x, p.y, p.z, p.yaw, anim, speedNow); lastMove = 0; lastSent = '';
}
/** Полет на змеицата: мястото е чиста функция на времето (shared/polet.js). */
let kac = null;
function runPolet(dt, r) {
  const p = state.pos, t = (srvNow() - r.t0) / 1000; if (kac?.t0 !== r.t0) { kac = { t0: r.t0, L: t < KAC.run ? landingNow(p) : null }; if (kac.L) p.yaw = kac.L.yaw; } // влязъл по средата няма кацане
  const q = poletPose(t * 1000), k = kac.L ? shiftAt(t) : 0, foot = kac.L && t < KAC.climb, busy = input.dragging() || now() - lookedAt < 2500; dash = dodge = null; attacking = false; stopGather(); if (state.follow) follow(null);
  if (k) { q.x += kac.L.dx * k; q.y += kac.L.dy * k; q.z += kac.L.dz * k; }
  Object.assign(body, { x: q.x, y: q.y, z: q.z, vx: 0, vz: 0, vy: 0, grounded: true, swimming: false, under: false }); p.x = q.x; p.y = q.y; p.z = q.z; turnTo(q.yaw, dt * 5); speedNow = q.speed; anim = foot ? (t > KAC.run ? 'run' : 'idle') : 'ride'; state.poletPose = q; state.kacane = kac.L;
  const c = poletCam(t); state.poletDist = busy ? 0 : c.dist; if (!busy) { let d = (p.yaw + c.yaw - cam.yaw) % (Math.PI * 2); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; cam.yaw += d * Math.min(1, dt * 1.1); cam.pitch += (c.pitch - cam.pitch) * Math.min(1, dt); }
  ents.setTransform(me().id, p.x, p.y, p.z, p.yaw, anim, foot && t > KAC.run ? 5.5 : speedNow); lastMove = 0; lastSent = '';
}
/** Тичане само напред: спира с напред, назад или със същия клавиш. */
let autoRun = false;
function setAutoRun(on) { if (on === autoRun) return; autoRun = on; bus.emit('msg:toast', { t: 'toast', kind: 'info', text: on ? T('Тичаш сам напред. Напред или назад спира.') : T('Спря да тичаш сам.') }); }
/** Следване: тича след избрания играч, докато сам не тръгнеш, не удариш или не го изгубиш. */
let following = false;
function follow(id) {
  const e = id && state.ents.get(id), old = state.follow; following = false; if (id && e?.kind !== 'player' || !id && !old) return;
  state.follow = id || null; const n = state.ents.get(id || old)?.name;
  bus.emit('msg:toast', { t: 'toast', kind: 'info', text: !n ? T('Вече никого не следваш.') : id ? T('Следваш {name}. Тръгни, за да спреш.', { name: n }) : T('Спря да следваш {name}.', { name: n }) });
}
function followTo() {
  if (!state.follow) return null; const e = state.ents.get(state.follow); if (!e || e.dead || attacking) { follow(null); return null; }
  const dx = e.x - body.x, dz = e.z - body.z, d = Math.hypot(dx, dz); following = d > (following ? 2.6 : 4); // близо стои на място
  return following ? { dx, dz, far: d > 9 } : null;
}
/** Летене на админ: напред е натам, накъдето гледа камерата; интервал нагоре, X или Ctrl надолу, Shift по-бързо. */
const air = { x: 0, y: 0, z: 0 }, REST = 0.28; // REST: обичайният лек наклон на камерата надолу; с него се лети направо
function runFly(dt) {
  const m = me(), typing = ui.isTyping(), a = typing ? { x: 0, y: 0, turn: 0 } : input.axis(), p = state.pos; dash = dodge = null; setAutoRun(false);
  if (a.turn) cam.yaw -= a.turn * 2 * dt; heading = cam.yaw;
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), tilt = cam.pitch - REST, look = Math.sign(tilt) * Math.max(0, Math.abs(tilt) - 0.08), cp = Math.cos(look), low = Math.max(0, body.y - heightAt(body.x, body.z)), v = (!typing && (input.on('sprint') || input.held.sprint) ? 3 : 1) * Math.min(K.FLY_SPEED * 0.3, 14 + low * 0.25); // ниско е по-бавно, за да се разглежда
  const up = typing ? 0 : input.on('jump') ? 1 : input.on('down') || input.down('ControlLeft') || input.down('ControlRight') ? -1 : 0, f = Math.min(1, dt * 5);
  air.x += ((s * cp * a.y - c * a.x) * v - air.x) * f; air.z += ((c * cp * a.y + s * a.x) * v - air.z) * f; air.y += ((-Math.sin(look) * a.y + up) * v - air.y) * f;
  const nx = body.x + air.x * dt, nz = body.z + air.z * dt; if (inBounds(nx, nz)) { body.x = nx; body.z = nz; } else air.x = air.z = 0;
  body.y = Math.min(K.FLY_TOP, Math.max(Math.max(heightAt(body.x, body.z), waterAt(body.x, body.z)) + 0.4, body.y + air.y * dt)); Object.assign(body, { vx: 0, vz: 0, vy: 0, ax: 0, az: 0, grounded: false, swimming: false, under: false, lift: 0 });
  Object.assign(p, { x: body.x, y: body.y, z: body.z }); turnTo(cam.yaw, dt * 10); speedNow = 0; strafe = 0; anim = 'idle'; ents.setTransform(m.id, p.x, p.y, p.z, p.yaw, anim, 0, 0);
  const t = now(); if (t - lastMove > 66) { const r = (q) => Math.round(q * 100) / 100; lastMove = t; net.send({ t: 'move', x: r(p.x), y: r(p.y), z: r(p.z), yaw: r(p.yaw), anim }); }
}
function updatePlayer(dt) {
  const m = me(), typing = ui.isTyping();
  if (m.ride && !m.dead) return runRide(dt, m.ride); route = null;
  if (m.polet && !m.dead) return runPolet(dt, m.polet); state.poletPose = state.kacane = null;
  if (m.fly && !m.dead) return runFly(dt);
  if (ezda.update(dt, typing)) { dash = dodge = null; setAutoRun(false); heading = cam.yaw; strafe = 0; speedNow = ezda.s ? Math.abs(ezda.s.sp) : 0; anim = 'ride'; if (state.follow) follow(null); return; }
  if (dash && !m.dead) return runDash(dt);
  if (dash) { Object.assign(body, { x: dash.tx, y: heightAt(dash.tx, dash.tz), z: dash.tz }); dash = null; }
  const a = typing ? { x: 0, y: 0, turn: 0, free: false } : input.axis(), mods = auraMods(), t = now();
  if (autoRun) { if (m.dead || Math.abs(a.y) > 0.1 || a.free) setAutoRun(false); else { a.y = 1; if (a.x) { a.x *= 0.7; a.y = 0.7; } } }
  if (m.dead) a.x = a.y = 0;
  const keys = Math.hypot(a.x, a.y) > 0.12, lead = keys || m.dead ? (state.follow && follow(null), null) : followTo(), wish = keys || !!lead;
  if (wish) { emoteSit = false; if (gathering) stopGather(); pickUntil = 0; if (m.cast && !casting.moveSent) { casting.moveSent = true; net.send({ t: 'cancelCast' }); } }
  let vx = 0, vz = 0, spd = 0, sprint = false; strafe = 0;
  // посоката на героя: десният бутон я води по камерата, A/D я обръщат и камерата върви с тях
  if (!m.dead && !mods.stop) {
    if (a.free) heading = cam.yaw;
    else if (input.steering()) heading = cam.yaw;
    else if (a.turn) { const d = -a.turn * 2.9 * dt; heading += d; if (!input.dragging()) cam.yaw += d; faceUntil = 0; }
    if (!lead && !a.free && !wish && (a.turn || input.steering())) turnTo(heading, dt * 20);
  }
  const stuck = mods.stop || mods.root || m.dead;
  if (wish && !stuck) {
    const s = Math.sin(heading), c = Math.cos(heading), dx = lead ? lead.dx : s * a.y - c * a.x, dz = lead ? lead.dz : c * a.y + s * a.x, mag = lead ? 1 : Math.min(1, Math.hypot(a.x, a.y));
    const back = !lead && !a.free && a.y < -0.1; sprint = !back && !m.mounted && myStamina() > (lead ? 25 : 2) && (lead?.far || input.on('sprint') || input.held.sprint);
    spd = body.swimming ? K.SPEED.swim : m.mounted ? K.SPEED.mount : sprint ? K.SPEED.sprint : K.SPEED.run;
    if (!m.mounted && (mag < 0.55 || !sprint && m.put?.k === 'kopie' && tiho(body))) spd = K.SPEED.walk; // при ранената змеица се стъпва тихо
    spd *= mods.speed * (back ? 0.65 : 1);
    const l = Math.hypot(dx, dz); vx = dx / l * spd; vz = dz / l * spd;
    if (lead || a.free) { if (t > faceUntil) turnTo(Math.atan2(vx, vz), dt * 12); heading = Math.atan2(vx, vz); }
    else { if (t > faceUntil || input.steering()) turnTo(heading, dt * 18); strafe = Math.atan2(vx, vz) - state.pos.yaw; strafe = Math.atan2(Math.sin(strafe), Math.cos(strafe)); }
    if (!a.free && !input.dragging()) { const d = Math.atan2(Math.sin(heading - cam.yaw), Math.cos(heading - cam.yaw)); cam.yaw += d * Math.min(1, dt * 3.2); } // камерата се връща зад гърба
  }
  if (t < faceUntil && !input.steering()) { const e = state.ents.get(state.targetId); if (e) turnTo(Math.atan2(e.x - body.x, e.z - body.z), dt * 16); }
  if (!wish && !input.steering() && !a.turn) heading = state.pos.yaw;
  body.lift = 0;
  if (body.swimming && !stuck && !typing) { // X/Ctrl надолу, интервал нагоре; под водата напред е натам, накъдето гледаш
    if (input.on('down') || input.down('ControlLeft') || input.down('ControlRight')) body.lift = -1; else if (input.on('jump')) body.lift = 1;
    else if (body.under && wish && a.y > 0.3) body.lift = Math.max(-1, Math.min(1, -Math.sin(cam.pitch - 0.15) * 1.4));
  }
  if (dodge) {
    const k = (t - dodge.t0) / K.DODGE.ms;
    if (k >= 1) dodge = null; else { const v = K.DODGE.distance / (K.DODGE.ms / 1000) * (1.6 - 1.2 * k); vx = dodge.dx * v; vz = dodge.dz * v; spd = v; }
  }
  // хоро: тялото върви по кръга, докато играчът не тръгне сам
  const h = m.horo; if (!h) horoOff = 0; else if (wish || dodge || attacking) horoOff = h.t0;
  const dancing = h && horoOff !== h.t0 && !m.dead && body.grounded;
  if (dancing) { const q = horoPose(h, srvNow()), dx = q.x - body.x, dz = q.z - body.z, d = Math.hypot(dx, dz), v = Math.min(5, d / Math.max(dt, 0.004)); if (d > 1e-3) { vx = dx / d * v; vz = dz / d * v; } body.vx = vx; body.vz = vz; turnTo(d > 1.2 ? Math.atan2(dx, dz) : q.yaw, dt * 9); }
  // плавно ускорение
  const acc = !(body.grounded || body.swimming) ? 4 : dodge || dancing || body.swimming ? 14 : vx || vz ? 8 : 12; // тръгва меко (~0,37 сек до пълна скорост), спира малко по-бързо
  if (body.grounded && !dodge && !dancing && !body.swimming && !m.mounted) { // на крак: и самото ускорение расте плавно, затова няма рязък тласък при тръгване, завой и спиране
    const w = vx || vz ? 16 : 21, e = Math.exp(-w * dt); for (const [v, a, to] of [['vx', 'ax', vx], ['vz', 'az', vz]]) { const d = (body[v] || 0) - to, q = ((body[a] || 0) + w * d) * dt; body[v] = to + (d + q) * e; body[a] = ((body[a] || 0) - w * q) * e; }
  } else { body.ax = body.az = 0; body.vx = (body.vx || 0) + (vx - (body.vx || 0)) * Math.min(1, dt * acc); body.vz = (body.vz || 0) + (vz - (body.vz || 0)) * Math.min(1, dt * acc); }
  const ox = body.x, oz = body.z;
  step(body, body.vx, body.vz, dt);
  speedNow += (Math.hypot(body.x - ox, body.z - oz) / Math.max(dt, 1e-3) - speedNow) * Math.min(1, dt * 12);
  const p = state.pos; p.x = body.x; p.y = body.y; p.z = body.z;
  anim = m.dead ? 'dead' : body.swimming ? (body.under ? 'dive' : 'swim') : m.mounted ? 'ride' : !body.grounded && Math.abs(body.vy) > 1.2 ? 'jump'
    : dancing ? 'dance' : gathering || t < pickUntil ? gatherAnim : emoteSit ? 'sit' : !wish || speedNow < 0.4 ? 'idle' : sprint ? 'sprint' : spd <= K.SPEED.walk + 0.1 ? 'walk' : 'run';
  ents.setTransform(m.id, p.x, p.y, p.z, p.yaw, anim, speedNow, strafe);
  if (t - lastMove > 66) {
    const f = (v) => Math.round(v * 100) / 100, msg = { t: 'move', x: f(p.x), y: f(p.y), z: f(p.z), yaw: f(p.yaw), anim: anim === 'dead' ? 'idle' : anim }, sig = JSON.stringify(msg);
    if (sig !== lastSent || t - lastMove > 1000) { lastSent = sig; lastMove = t; if (!m.dead) net.send(msg); }
  }
}
/** Хорото, което играем или чуваме наблизо. */
function nearHoro() { if (me().horo) return me().horo; for (const e of state.ents.values()) if (e.horo && dist(e) < 28) return e.horo; return null; }
function turnTo(yaw, k) { let d = (yaw - state.pos.yaw) % (Math.PI * 2); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; state.pos.yaw += d * Math.min(1, k); }

let wet = false, lookedAt = 0;
const eye = new THREE.Vector3();
/** Скалата над и край пещерата: камерата не влиза в нея. */
const rocky = (x, z, y) => { const c = caveUnder(x, z, 3); return !!c && c.top < 1e3 && y < c.top + 0.3 && (c.d > -0.35 || y > c.roof - 0.35); };
/** Полето и наклонът на камерата в полет; на земята се връщат сами. */
let wide = 0, lean = 0;
function lens(f, dt) {
  const w0 = wide, k = 1 - Math.exp(-2.6 * dt); wide += ((f ? f.fov : 0) - wide) * k; lean += ((f ? f.roll : 0) - lean) * k; if (Math.abs(wide) < 0.01) wide = 0; if (Math.abs(lean) < 0.0005) lean = 0;
  if (wide !== w0) { camera.fov = (innerWidth < innerHeight ? 72 : 60) + wide; camera.updateProjectionMatrix(); } if (lean) camera.rotateZ(lean);
}
function updateCamera(dt) {
  const cart = !!me().ride, fl = ezda.on ? ezda.camera(dt) : null; cam.dist += ((fl ? fl.dist : me().polet ? state.poletDist || Math.max(cam.want, 13) : cart ? Math.max(cam.want, 10) : cam.want) - cam.dist) * Math.min(1, dt * 10);
  const p = state.pos, h = fl ? fl.h : cart ? 1.5 : me().mounted ? 2.5 : 1.75; cam.y += (p.y + h - cam.y) * Math.min(1, dt * (Math.abs(p.y + h - cam.y) > 6 ? 100 : 16));
  const cp = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * cp, dz = -Math.cos(cam.yaw) * cp, dy = Math.sin(cam.pitch);
  const off = Math.min(0.55, cam.dist * 0.06), lx = fl ? fl.lag.x : 0, lz = fl ? fl.lag.z : 0, sx = p.x - Math.cos(cam.yaw) * off - lx, sz = p.z + Math.sin(cam.yaw) * off - lz;
  const surf = waterAt(p.x, p.z), deep = body.under && cam.y < surf - 0.3; // главата е под водата: камерата остава с нея
  state.camYaw = cam.yaw; let d = cam.dist;
  for (let t = 0.6; t <= cam.dist; t += 0.5) { const g = Math.max(footAt(sx + dx * t, sz + dz * t, cam.y + dy * t), deep ? -1e9 : waterAt(sx + dx * t, sz + dz * t)) + 0.35; if (cam.y + dy * t < g) { d = Math.max(0.6, t - 0.5); break; } }
  // къщи, стени и камъни: камерата спира пред тях, вместо да влезе вътре; тънките стълбове не я дърпат
  const inside = colliderAt(sx, sz, 0.3);
  for (let t = 0.5; t <= d; t += 0.25) { const x = sx + dx * t, z = sz + dz * t, c = colliderAt(x, z, 0.3); if (c?.wall || x > 8000 && cam.y + dy * t > ceilingAt(x, z) - 0.3 || rocky(x, z, cam.y + dy * t)) { d = Math.max(0.5, t - 0.25); break; } if (c && c !== inside && (c.r ?? Math.max(c.w, c.d) / 2) > 0.55 && cam.y + dy * t < heightAt(c.x, c.z) + c.h + 0.3) { d = Math.max(0.5, t - 0.25); break; } }
  const top = dy > 0 && !(p.x < 8000 && p.y > ceilingAt(p.x, p.z)) ? ceilingAt(p.x, p.z) : Infinity; if (top < 1e6) d = Math.min(d, Math.max(0.5, (top - 0.25 - cam.y) / dy)); // таванът
  d = cam.shown = d < (cam.shown ?? d) ? d : (cam.shown ?? d) + (d - (cam.shown ?? d)) * Math.min(1, dt * 8);
  camera.position.set(sx + dx * d, cam.y + dy * d, sz + dz * d);
  const cw = waterAt(camera.position.x, camera.position.z), g = Math.max(footAt(camera.position.x, camera.position.z, camera.position.y), deep ? -1e9 : cw) + 0.3;
  if (deep && camera.position.y > cw - 0.25) camera.position.y = cw - 0.25; if (camera.position.y < g) camera.position.y = g;
  const sunk = deep ? Math.max(0.01, cw - camera.position.y) : 0; world.setUnderwater?.(sunk); if (!!sunk !== wet) { wet = !!sunk; audio.setUnderwater?.(wet); }
  camera.lookAt(sx, cam.y, sz); lens(fl, dt); if (!intro.on) ents.stage?.gaze(camera, dt, input.dragging() || now() - lookedAt < 1200);
  ents.setSelfHidden?.(me().id, camera.position.distanceTo(eye.set(p.x, cam.y - 0.2, p.z)) < 0.75 || Math.hypot(camera.position.x - p.x, camera.position.z - p.z) < 0.5 && camera.position.y < p.y + 1.9 && camera.position.y > p.y); // опре ли в главата, гледаш през очите му
}

// ---------- действия ----------
const casting = { moveSent: false };
const hostile = (e) => e && !e.dead && e.anim !== 'dead' && (e.kind === 'mob' ? !e.escort && !MOBS[e.mob]?.ally && MOBS[e.mob]?.behavior !== 'escort' && (MOBS[e.mob]?.behavior !== 'passive' || e.id === state.targetId) : e.kind === 'player' && state.duel?.with.id === e.id ? srvNow() >= state.duel.start : e.kind === 'player' && e.pvp && me().pvp && !state.party?.some((q) => q.id === e.id));
const dist = (e) => Math.hypot(e.x - body.x, e.z - body.z);
let tabSeen = [];
let tabAt = 0;
/** Tab: първо тези, които вече се бият с нас, после по ъгъл и разстояние; Shift+Tab връща предишната цел. */
function tabTarget(back = false) {
  const mine = (id) => id != null && (id === me().id || state.party?.some((q) => q.id === id));
  if (back) { tabSeen.pop(); while (tabSeen.length) { const e = state.ents.get(tabSeen[tabSeen.length - 1]); if (hostile(e) && dist(e) < 45) { pickTarget(e.id); return e; } tabSeen.pop(); } }
  const c = []; for (const e of state.ents.values()) {
    if (!hostile(e)) continue; const d = dist(e); if (d > 40 || !clearLine({ heightAt, colliderAt, boulderAt, down: state.nodesDown }, body.x, body.y + 1.7, body.z, e.x, e.y + 1.3, e.z)) continue;
    const cos = Math.cos(Math.atan2(e.x - camera.position.x, e.z - camera.position.z) - cam.yaw), fight = mine(e.target);
    if (cos < 0.72 && !(d < 6 && cos > 0) && !(fight && d < 10)) continue;
    c.push({ e, s: (fight ? 0 : 100) + d * (2.2 - cos) });
  }
  if (!c.length) return null; c.sort((a, b) => a.s - b.s);
  if (now() - tabAt > 6000) tabSeen = state.targetId != null ? [state.targetId] : []; tabAt = now();
  let q = c.find((k) => !tabSeen.includes(k.e.id)); if (!q) { tabSeen = []; q = c.find((k) => k.e.id !== state.targetId) || c[0]; }
  tabSeen.push(q.e.id); pickTarget(q.e.id); return q.e;
}
const isLife = (id) => typeof id === 'string' && id.startsWith('life:');
state.lifeOf = (id) => (isLife(id) ? ents.lifeOf(id) : null);
function pickTarget(id) { setTarget(id); net.send({ t: 'target', id: isLife(id) ? null : id }); }
/** Заговаря минувач: той спира, обръща се и отговаря. */
function talkLife(id) { const r = ents.lifeTalk(id, me().name); if (r) bus.emit('lifeSay', r); return !!r; }
function setAttack(on) { attacking = on; if (on) { if (!hostile(state.ents.get(state.targetId)) && !tabTarget()) { attacking = false; return; } faceUntil = now() + 1200; } net.send({ t: 'attack', on: attacking }); }
function cast(slot) {
  const m = me(); if (!m || m.dead) return; const b = m.bar?.[slot]; if (!b) return;
  if (b.startsWith('item:')) { const id = b.slice(5), i = m.inventory.findIndex((q) => q?.item === id); if (i >= 0) net.send({ t: 'use', inv: i }); return; }
  castAbility(b);
}
function castAbility(id) {
  const ab = ABILITIES[id]; if (!ab) return; let tgt = state.targetId;
  if (ab.target === 'enemy' && !hostile(state.ents.get(tgt))) tgt = tabTarget()?.id;
  if (ab.target !== 'self' && tgt) faceUntil = now() + 900 + (ab.castTime || 0) * 1000;
  stopGather(); casting.moveSent = false;
  net.send({ t: 'cast', ability: id, tgt: isLife(tgt) ? null : tgt ?? null });
}
/** В хорото скокът е тропот: сървърът брои кой е в такта. */
function tropot(h) { const at = srvNow(), { i, off } = nearHit(h, at), ok = Math.abs(off) <= HIT_WINDOW; net.send({ t: 'horoHit', at }); bus.emit('tropot', { ok, i, off }); audio.play(ok ? 'tropot' : 'tropot_miss'); }
function jump() { if (ezda.on) return; const h = me()?.horo; if (h && horoOff !== h.t0 && !me().dead) return tropot(h); if (dash || me()?.dead || body.under) return; emoteSit = false; if ((body.grounded || body.swimming) && myStamina() > K.STAMINA.jump && !auraMods().stop) { body.vy = K.JUMP_V; body.grounded = false; if (body.swimming) { body.vy = 4; body.swimming = false; body.y += 0.3; } } }
function doDodge() {
  const m = me(); if (!m || m.dead || dodge || dash || m.mounted || ezda.on || !body.grounded || myStamina() < K.STAMINA.dodge || auraMods().stop || auraMods().root) return;
  const a = input.axis(); let dx, dz;
  if (Math.hypot(a.x, a.y) > 0.1) { const y = a.free ? cam.yaw : heading, s = Math.sin(y), c = Math.cos(y); dx = s * a.y - c * a.x; dz = c * a.y + s * a.x; } else { dx = -Math.sin(state.pos.yaw); dz = -Math.cos(state.pos.yaw); }
  const l = Math.hypot(dx, dz); dodge = { t0: now(), dx: dx / l, dz: dz / l }; net.send({ t: 'dodge', dx: dodge.dx, dz: dodge.dz });
}
let gatherAnim = 'pick';
function gatherTick() {
  if (!gathering || now() - lastGather < 700) return;
  const n = gathering; if (state.nodesDown.has(n.id) || Math.hypot(n.x - body.x, n.z - body.z) > K.INTERACT_RANGE + 1) { stopGather(); return; }
  lastGather = now(); turnTo(Math.atan2(n.x - body.x, n.z - body.z), 1); net.send({ t: 'gather', node: n.id });
  const tool = NODE_TYPES[n.type].tool; gatherAnim = tool === 'axe' ? 'chop' : tool === 'pickaxe' ? 'mine' : 'pick'; pickUntil = now() + (tool ? 650 : K.PICK_MS); casting.moveSent = false;
  if (!tool) stopGather();
}
function startGather(n) { if (me().mounted) net.send({ t: 'mount', on: false }); gathering = n; gatherTick(); }
function stopGather() { gathering = null; }
bus.on('msg:toast', (m) => { if (m.kind === 'error') stopGather(); }); bus.on('msg:error', () => stopGather());

const FN = { workbench: T('Работилница'), forge: T('Ковачница'), cooking: T('Огнище'), cauldron: T('Казан'), loom: T('Стан') };
function findNear() {
  let best = null, bd = Infinity;
  const put = (kind, id, d, label, ref) => { if (d < bd) { bd = d; best = { kind, id, label, ref }; } };
  for (const e of state.ents.values()) {
    const d = dist(e); if (d > K.INTERACT_RANGE) continue;
    if (e.loot) { put('loot', e.id, d - 2, T('Вземи плячката: {name}', { name: e.name })); continue; }
    if (e.kind === 'npc') put('npc', e.id, d - 1.5, T('Говори с {name}', { name: e.name })); else if (e.kind === 'grave' && (e.owner == null || e.owner === me().charId)) put('grave', e.id, d - 1, T('Претърси: {name}', { name: e.name }));
  }
  { const w = state.lifeOf(state.targetId), d = w ? dist(w) : 99; if (d < K.INTERACT_RANGE) put('life', w.id, d - 1.2, T('Говори с {name}', { name: w.name })); }
  for (const n of nodesNear(body.x, body.z, K.INTERACT_RANGE)) {
    if (state.nodesDown.has(n.id)) continue; const t = NODE_TYPES[n.type], d = Math.hypot(n.x - body.x, n.z - body.z) - (t.radius || 0) * (n.scale || 1);
    if (d < 2.3) put('node', n.id, d, `${t.tool === 'axe' ? T('Сечи') : t.tool === 'pickaxe' ? T('Копай') : n.type === 'fish_spot' ? T('Лови риба') : T('Събери')}: ${t.name}`, n);
  }
  for (const s of STATIONS || []) { const d = Math.hypot(s.x - body.x, s.z - body.z); if (d < 4) put('station', s.id, d - 0.5, T('Използвай: {name}', { name: FN[s.fn] })); }
  for (const id in POIS) { const p = POIS[id]; if (p.kind === 'altar') { const d = Math.hypot(p.x - body.x, p.z - body.z); if (d < 7) put('altar', id, d - 2, T('Принеси дар: {name}', { name: p.name })); } }
  for (const g of DUNGEON_GATES) { const d = Math.hypot(g.x - body.x, g.z - body.z), q = DUNGEONS[g.id]; if (d < K.INTERACT_RANGE) put('dgate', g.id, d - 1.2, T('Мини през портала: {name} (нива {level}–{level2})', { name: LANG === 'en' ? q.en : q.name, level: q.level[0], level2: q.level[1] })); }
  { const q = dungeonAt(body.x, body.z); if (q) for (const [k, p] of [['exit', q.d.exit], ['out2', q.d.out2]]) if (k === 'exit' || me().dungeon?.done) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < K.INTERACT_RANGE) put('dleave', k, d - 1.2, T('Мини през портала, за да излезеш')); } }
  return best;
}
/** Крачка в портала те пренася сама. Отказът (бой, ниво) се повтаря рядко, докато стоиш в него. */
let portal = null, portalNext = 0;
function portalStep(now) {
  const k = me().dead ? null : portalAt(body.x, body.z); if (k !== portal) { portal = k; portalNext = 0; }
  if (!k || now < portalNext || k === 'out2' && !me().dungeon?.done) return; portalNext = now + 4000;
  net.send(k.startsWith('in:') ? { t: 'dungeonEnter', id: k.slice(3) } : { t: 'dungeonLeave' });
}
function interact() {
  if (ui.lootAll?.()) return;
  const n = state.near; if (!n || me().dead) return;
  if (n.kind === 'npc' || n.kind === 'grave') net.send({ t: 'interact', id: n.id });
  else if (n.kind === 'node') { if (gathering?.id === n.id) stopGather(); else startGather(n.ref); }
  else if (n.kind === 'life') talkLife(n.id);
  else if (n.kind === 'altar') net.send({ t: 'altar', poi: n.id });
  else if (n.kind === 'dgate' || n.kind === 'dleave') return; // влиза се с крачка през портала
  else if (n.kind === 'loot') net.send({ t: 'lootOpen', id: n.id });
  else ui.toggle('crafting');
}
const ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
/** Каквото е под мишката, но не и през стена или хълм. */
function pickSeen() { const id = ents.pick(ray), e = id != null && (state.ents.get(id) || state.lifeOf(id)); if (!e) return id; const c = camera.position; return clearLine({ heightAt, colliderAt, boulderAt, down: state.nodesDown }, c.x, c.y, c.z, e.x, e.y + 1.4, e.z) ? id : null; }
function click(x, y, button) {
  if (state.phase !== 'game') return;
  v2.set(x, y); ray.setFromCamera(v2, camera);
  const id = pickSeen();
  if (isLife(id)) { pickTarget(id); talkLife(id); return; }
  if (id != null && id !== me().id) {
    const e = state.ents.get(id), same = state.targetId === id; pickTarget(id);
    if (e?.kind === 'player' && button === 2 && !hostile(e)) return bus.emit('playerMenu', { id, x: (x + 1) / 2 * innerWidth, y: (1 - y) / 2 * innerHeight });
    if (e?.loot) { if (dist(e) <= K.INTERACT_RANGE + 1) net.send({ t: 'lootOpen', id }); } else if (e?.kind === 'npc' || e?.kind === 'grave') { if (dist(e) <= K.INTERACT_RANGE + 1) net.send({ t: 'interact', id }); } else if ((same || button === 2) && hostile(e)) setAttack(true);
    return;
  }
  const n = world.pickNode(ray, 30);
  if (n && Math.hypot(n.x - body.x, n.z - body.z) < K.INTERACT_RANGE) { startGather(n); return; }
}
/** Курсорът подсказва какво ще стане при клик. */
let cursorName = '';
function setCursor(n) { if (n !== cursorName) { cursorName = n; bus.emit('cursor', n); } }
function hoverCursor() {
  const tell = (h) => bus.emit('hover', h), w = state.targetId; if (isLife(w) && !ents.lifeOf(w)) setTarget(null);
  if (input.dragging()) { tell(null); return setCursor('camera'); } if (!input.overWorld()) { tell(null); return setCursor('default'); }
  v2.set(input.mouse.x, input.mouse.y); ray.setFromCamera(v2, camera); const id = pickSeen(); if (isLife(id)) { tell({ ent: ents.lifeOf(id) }); return setCursor('talk'); }
  const e = id != null && id !== me().id && state.ents.get(id); if (e) tell({ ent: e });
  if (e) return setCursor(e.loot ? 'loot' : e.kind === 'npc' ? 'talk' : hostile(e) || e.kind === 'mob' && !e.dead && e.anim !== 'dead' && !e.escort ? 'attack' : e.kind === 'player' ? 'player' : e.kind === 'grave' ? 'loot' : 'default');
  const n = world.pickNode(ray, 30), t = n && NODE_TYPES[n.type]; tell(t ? { node: n, def: t } : null); setCursor(t ? (t.tool === 'axe' ? 'chop' : t.tool === 'pickaxe' ? 'mine' : 'pick') : 'default');
}

initFullscreen(() => { if (state.phase === 'game' && !ui.isOpen('menu')) { ui.closeAll(); ui.toggle('menu'); } });
const input = createInput(canvas, {
  typing: () => ui.isTyping(),
  look(dx, dy) { if (!dx && !dy) return setCursor('default'); lookedAt = now(); ezda.look(); if (!state.isTouch) setCursor('camera'); const k = 0.0045 * S.sensitivity; cam.yaw -= dx * k; cam.pitch = Math.max(-1.5, Math.min(1.5, cam.pitch + dy * k)); },
  wheel(d) { cam.want = Math.max(2, Math.min(18, cam.want + d * 0.006)); },
  click,
  key(code, e) {
    if (state.phase !== 'game') return;
    if (code === 'Escape') { if (ui.closeAll()) return; if (state.targetId != null) return pickTarget(null); ui.toggle('menu'); return; }
    if (code === 'F8') return ui.toggle('admin'); if (code === 'ShiftRight') code = 'ShiftLeft'; const does = actionFor({ code, altKey: e?.altKey }) || code;
    if (WINDOWS.has(does)) return ui.toggle(does);
    if (/^bar\d+$/.test(does)) { const i = +does.slice(3); bus.emit('barKey', i); return cast(i); }
    switch (does) {
      case 'Enter': ui.focusChat?.(); break;
      case 'next': tabTarget(e?.shiftKey); break;
      case 'interact': interact(); break;
      case 'attack': setAttack(!attacking); break;
      case 'jump': jump(); break;
      case 'autorun': setAutoRun(!autoRun); break;
      case 'ControlLeft': case 'ControlRight': ui.ctrl(doDodge); break; // в интерфейса Ctrl + клик е преглед на предмет
      case 'dodge': doDodge(); break;
      case 'sheathe': net.send({ t: 'sheathe', on: !me().sheathed }); break;
      case 'zmey': ezda.toggle(); break;
      case 'down': if (ezda.on) ezda.off(); break;
      case 'mount': net.send({ t: 'mount', on: !me().mounted }); break;
    }
  },
});

const ezda = createEzda({ state, input, cam, body, ents, net, bus, now, srvNow });

const actions = {
  async login(mode, user, pass, server) {
    audio.resume(); if (server !== undefined) try { localStorage.setItem('z681.server', server || ''); } catch { /* */ }
    const A = window.__account; // от приложението: ключът важи само за този свят
    if (WEB && (mode === 'web-new' || mode === 'web-have')) { let m; try { m = await webAuth(user, pass, mode === 'web-have'); } catch { bus.emit('msg:error', { t: 'error', msg: T('Няма връзка със сървъра.') }); return; } try { await connect(server); net.send(m); } catch (e) { bus.emit('msg:error', { t: 'error', msg: e.message }); } return; }
    try { await connect(server); net.send({ t: 'auth', mode, user, pass, ...(A ? { app: A.key, appUser: A.user, own: A.own, owner: A.owner } : {}) }); } catch (e) { bus.emit('msg:error', { t: 'error', msg: e.message }); }
  },
  webLink: (user, pass) => net.send({ t: 'auth', mode: 'login', user, pass, app: webMe().key, appUser: user }),
  createChar: (c) => net.send({ t: 'createChar', ...c }), deleteChar: (charId) => net.send({ t: 'deleteChar', charId }),
  enter: (charId) => { audio.resume(); net.send({ t: 'enter', charId }); }, leave: () => net.send({ t: 'leave' }),
  logout() { net.close(); setPhase('login'); },
  /** Изтрива акаунта в официалния свят. Паролата се пита отново; от приложението към сървъра тръгва само ключът, изведен от нея. */
  async eraseAccount(pass) {
    const A = window.__account || webMe(); if (!A) return net.send({ t: 'deleteAccount', sure: true, pass });
    const { id } = await fetch('./world', { cache: 'no-store', signal: AbortSignal.timeout(10000) }).then((r) => r.json());
    net.send({ t: 'deleteAccount', sure: true, app: worldKey(A.user, pass, String(id)) });
  },
  /** Изход от играта: приложението затваря прозореца и се връща в началния екран; браузърът отива на входа (соло: при героите). */
  exit(whole = false) {
    if (navigator.userAgent.includes('Electron')) { let gone = false; const out = () => { if (gone) return; gone = true; net.close(); location.hash = whole ? 'quit' : 'exit'; if (whole) setTimeout(() => { location.hash = 'exit'; }, 8000); /* по-старо приложение не знае #quit */ setTimeout(() => window.close(), whole ? 15000 : 9000); }; if (state.phase !== 'game') return out(); bus.on('msg:chars', () => setTimeout(out, 50)); setTimeout(out, 2000); net.send({ t: 'leave' }); return; } // последната снимка на героя идва преди 'chars'; приложението следи за #exit и затваря прозореца
    if (state.solo) net.send({ t: 'leave' }); else actions.logout();
  },
  /** Затваря цялото приложение. */
  quit() { actions.exit(true); },
  /** За доклада (F2): какво се е случвало, без лични данни. */
  reportInfo() {
    const m = me() || {}, gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), t = state.ents.get(state.targetId);
    return { time: new Date().toISOString(), name: m.name, race: m.race, classId: m.classId, level: m.level, region: regionAt(body.x, body.z), x: +body.x.toFixed(1), y: +body.y.toFixed(1), z: +body.z.toFixed(1), anim, quality: S.quality, fps: state.fps, ping: state.ping, gpu: gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER), screen: `${innerWidth}×${innerHeight}@${devicePixelRatio}`, lang: LANG, solo: !!state.solo, quests: (m.quests?.active || []).map((q) => ({ id: q.id, progress: q.progress })), target: t && (t.mob || t.npc || t.kind), errors: [...errors, ...((q) => (q.bad || q.retries || /retry|off/.test(q.hd) ? ['materials ' + JSON.stringify(q)] : []))(ents.health)] };
  },
  /** Картината от света в този миг (без прозорците). */
  snapshot() {
    if (composer) composer.render(0); else renderer.render(scene, camera);
    const k = Math.min(1, 1600 / canvas.width), c = document.createElement('canvas'); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k); c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82));
  },
  cast, castAbility, follow, useItem: (inv) => net.send({ t: 'use', inv }), setTarget: pickTarget, interact,
  /** Нов език: записва се и страницата се зарежда наново (речникът и данните се сливат само при старт). */
  setLang(l) { if (l === LANG || !LANGS.some(([k]) => k === l)) return; S.lang = l; saveSettings(); net.close(); location.reload(); },
  setSetting(k, v) {
    if (k === 'lang') return actions.setLang(v);
    S[k] = v; if (k === 'quality') S.qualityPicked = true; saveSettings();
    if (k === 'quality') applyQuality(v);
    if (k === 'brightness') setLight();
    if (k === 'view') setView();
    if (k === 'volume' || k === 'music' || k === 'voice') audio.setVolumes({ master: S.volume, music: S.music, voice: S.voice });
    bus.emit('settings', k);
  },
  emote(id) { emoteSit = id === 'sit'; net.send({ t: 'emote', id }); },
  yazdi: () => ezda.toggle(), canYazdi: () => ezda.can(),
  touch(name, down) {
    if (name === 'sprint') { input.held.sprint = down; return; } if (name === 'jump' || name === 'spusk') input.held[name] = down; if (!down) return;
    ({ jump, dodge: doDodge, attack: () => setAttack(!attacking), interact, target: tabTarget, zmey: () => ezda.toggle(), mount: () => net.send({ t: 'mount', on: !me().mounted }), menu: () => ui.toggle('menu') })[name]?.();
  },
  audio,
};
const ui = createUI({ root: $('ui'), state, bus, net, actions });

// ---------- събития ----------
bus.on('enter', () => {
  Object.assign(body, state.pos, { vy: 0, vx: 0, vz: 0, grounded: true, swimming: false, under: false }); cam.y = body.y + 1.75; cam.yaw = heading = state.pos.yaw;
  dodge = null; dash = null; autoRun = false; gathering = null; attacking = false; emoteSit = false;
  ents.spawn(playerAsEnt()); for (const id of state.nodesDown) world.setNodeAlive(id, false);
});
const live = new Set();
bus.on('entAdd', (e) => { if (live.has(e.id)) ents.remove(e.id); live.add(e.id); ents.spawn(e); if (e.dead) e.anim = 'dead'; });
bus.on('entUpd', (u) => ents.patch(u.id, u));
bus.on('entDel', (id) => { live.delete(id); ents.remove(id); interp.remove(id); });
/** Нов герой в първия град вижда началото веднъж (sceni.js). */
const intro = createIntro({ root: $('ui'), camera, ents, ground: heightAt });
bus.on('enter', () => {
  const m = me(), key = 'introSeen', first = POIS[startOf(m).id]; if (m.level > 1 || m.xp || m.quests?.done?.length || m.quests?.active?.length || Math.hypot(state.pos.x - first.x, state.pos.z - first.z) > 90 || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  let seen = []; try { seen = JSON.parse(localStorage.getItem(key)) || []; } catch { /* без памет */ } if (seen.includes(m.name)) return;
  try { localStorage.setItem(key, JSON.stringify([...seen, m.name].slice(-20))); } catch { /* без памет */ } intro.start(SCENES[startOf(m).intro]());
});
/** Големите мигове: сцена, щом героят приеме поръката. */
const MOMENTS = { q_on_emperor: 'imperator', q_on_danube: 'preminavane' }; let hadQuests = null;
bus.on('enter', () => { hadQuests = new Set((me().quests?.active || []).map((q) => q.id)); });
bus.on('self', (keys) => {
  if (!keys.includes('quests') || !hadQuests) return; const on = (me().quests?.active || []).map((q) => q.id), id = on.find((q) => MOMENTS[q] && !hadQuests.has(q)); hadQuests = new Set(on);
  if (id && !intro.on && !matchMedia('(prefers-reduced-motion:reduce)').matches && !(me().combatUntil > state.serverTime())) { ui.closeAll?.(); intro.start(SCENES[MOMENTS[id]]()); }
});
/** Сцени, които пуска сървърът: само за този играч (договорът, §30). */
bus.on('ev:scena', (e) => {
  if (!me() || !Object.hasOwn(SCENES, e.id)) return; const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  if (calm || intro.on && e.id !== 'n_zmeitsa') { if (e.id === 'n_izlyupvane' && !me().zmeyche?.name) bus.emit('zmeycheIme'); return; } // без движение: само името
  if (intro.on) intro.end(); if (e.id !== 'n_zmeitsa') ui.closeAll?.(); intro.start(SCENES[e.id](e));
});
bus.on('zmeycheIme', () => ui.open?.('ime'));
/** Излязъл, преди да го кръсти: питаме пак, докато змеицата чака. */
bus.on('enter', () => { const m = me(); if (m.zmeyche && !m.zmeyche.name && m.quests?.active?.some((a) => a.id === 'q_n_polet')) setTimeout(() => { if (me() && !me().zmeyche?.name && !me().polet) bus.emit('zmeycheIme'); }, 2500); });
/** Думите на поръка без разговор: надпис и глас. */
bus.on('ev:duma', (e) => { const q = Object.hasOwn(QUESTS, e.q) && QUESTS[e.q], text = q && q[e.f === 'done' ? 'done' : 'text'], n = q && NPCS[q.giver]; if (typeof text !== 'string') return; setTimeout(() => { try { audio.say?.(text, { sex: n.look?.sex }); } catch { /* без звук */ } bus.emit('subtitle', { text, name: n.name, dur: 1500 + text.length * 70 }); }, e.f === 'done' ? 0 : 5000); });
let siege = 0, myId = null, downSeen = new Set();
bus.on('reset', () => { for (const id of live) ents.remove(id); live.clear(); interp.clear(); if (myId != null) ents.remove(myId); for (const id of downSeen) world.setNodeAlive(id, true); downSeen.clear(); });
bus.on('enter', () => { myId = me().id; downSeen = new Set(state.nodesDown); });
const robbers = createRobbers({ ents, ground: heightAt, now }); bus.on('ev:robbers', (e) => robbers.start(e)); bus.on('reset', () => robbers.clear());
bus.on('ev:siege', (e) => { siege = e.on ? now() + 120e3 : 0; });
bus.on('ev:nodeDown', (e) => { downSeen.add(e.node); world.setNodeAlive(e.node, false); treeFx(e.node); });
/** Колата до взетите чували пламва: огън и черен дим около четвърт минута. */
function blaze(n) {
  const c = POIS.ongal_koli, d = Math.hypot(n.x - c.x, n.z - c.z) || 1, x = c.x + (n.x - c.x) * 9 / d, z = c.z + (n.z - c.z) * 9 / d, y = heightAt(x, z), R = Math.random, V = ents.vfx, until = now() + 14e3, low = S.quality === 'low' ? 2 : 1;
  const iv = setInterval(() => {
    if (now() > until || state.phase !== 'game') return clearInterval(iv); if (Math.hypot(body.x - x, body.z - z) > 140) return; const k = Math.min(1, (until - now()) / 4000);
    for (let i = 0; i < 9 / low; i++) V.emit(x + (R() - 0.5) * 2.4, y + 0.6 + R() * 0.8, z + (R() - 0.5) * 2.4, (R() - 0.5) * 0.5, 1.6 + R() * 2.2, (R() - 0.5) * 0.5, V.SP.flame, R() < 0.5 ? '#ff7a1e' : '#ffb648', (0.7 + R() * 0.7) * k, 0.15, 0.6 + R() * 0.5, { g: -2, add: 1 });
    for (let i = 0; i < 2 / low; i++) V.emit(x + (R() - 0.5) * 1.6, y + 2.4, z + (R() - 0.5) * 1.6, 0.6 + R() * 0.5, 1.8 + R(), 0.3, V.SP.smoke, '#2c2824', 0.8, 3.4, 2.6 + R() * 1.4, { add: 0, a: 0.5 * k });
    V.emit(x + (R() - 0.5) * 2, y + 1.6, z + (R() - 0.5) * 2, (R() - 0.5) * 2, 3 + R() * 2, (R() - 0.5) * 2, V.SP.glow, '#ffc060', 0.1, 0.03, 1.4 + R(), { g: -0.6, add: 1 });
  }, 70);
}
/** Листа и прах, когато дървото удари земята, и после, когато короната се разпилее. */
function treeFx(id) {
  if (RESOURCE_NODES[id]?.type === 'supply') return blaze(RESOURCE_NODES[id]);
  const f = world.fallOf?.(id); if (!f) return; const V = ents.vfx, R = Math.random, n = S.quality === 'low' ? 12 : 30, C = f.needles ? ['#4f6b3a', '#3d5a30'] : ['#8fae4a', '#b79a3c', '#6f9040'];
  const at = (k) => { const l = f.h * k; return [f.x + Math.sin(f.a) * l * Math.cos(f.up), f.y + 0.4 + l * Math.sin(f.up), f.z + Math.cos(f.a) * l * Math.cos(f.up)]; };
  const leaves = (m, up) => { if (!f.bare) for (let i = 0; i < m; i++) { const [x, y, z] = at(0.4 + R() * 0.6); V.emit(x + (R() - 0.5) * 3, y + R() * 1.4, z + (R() - 0.5) * 3, (R() - 0.5) * 2.4, up + R() * 1.8, (R() - 0.5) * 2.4, V.SP.leaf, C[(R() * C.length) | 0], 0.16, 0.1, 1.3 + R(), { g: 2.2, drag: 1.4, add: 0 }); } };
  const dust = (m) => { for (let i = 0; i < m; i++) { const [x, y, z] = at(0.15 + R() * 0.85); V.emit(x, y - 0.2, z, (R() - 0.5) * 2.6, 0.4 + R() * 0.5, (R() - 0.5) * 2.6, V.SP.smoke, '#a8987a', 0.4, 1.7, 0.9 + R() * 0.5, { add: 0, a: 0.34 }); } };
  setTimeout(() => { if (state.phase === 'game') { leaves(n, 1.4); dust(n / 2); } }, 1330); setTimeout(() => { if (state.phase === 'game') { leaves(n * 2, 0.8); dust(n / 2); } }, 3250);
} bus.on('ev:nodeUp', (e) => { downSeen.delete(e.node); world.setNodeAlive(e.node, true); });
bus.on('ev:nodeHit', (e) => world.hitNode(e.node));
bus.on('ev', (e) => {
  if (e.dash && e.src !== me()?.id) interp.dash(e.src, e.dash);
  if (!e.k.startsWith('struct')) ents.event(e); audio.event(e, state);
  if (e.k === 'swing' && e.src === me()?.id) faceUntil = now() + 500;
  if (e.k === 'death' && e.id === state.targetId) setAttack(false);
  if (e.k === 'castStart' && e.src === me()?.id) casting.moveSent = false;
});
const SELF_VISUAL = new Set(['polet', 'yz', 'yaytse', 'zmeyche', 'hp', 'maxHp', 'level', 'auras', 'cast', 'mounted', 'sheathed', 'pvp', 'res', 'maxRes', 'equipment', 'dead', 'horo', 'horoHeat', 'ride']);
bus.on('self', (keys) => { if (keys.includes('sheathed')) audio.play(me().sheathed ? 'sheathe' : 'unsheathe', null, { gain: 0.8 }); if (keys.some((k) => SELF_VISUAL.has(k))) { const { x, y, z, yaw, anim: _a, ...rest } = playerAsEnt(); ents.patch(me().id, rest); } if (keys.includes('dead')) { attacking = false; } else if (keys.includes('attacking')) attacking = !!me().attacking; });
// сигнали за боя: интерфейсът и звукът само слушат (договор §16)
const FAIL = { no_mana: 'res', range: 'range', cooldown: 'cd', no_target: 'target', facing: 'face', stunned: 'other', rooted: 'other', cant: 'other', stamina: 'other' };
bus.on('combat', (c) => audio.ui(c.on ? 'combat_on' : 'combat_off'));
bus.on('castFail', (f) => { const n = { res: 'no_res', range: 'out_of_range', cd: 'not_ready' }[f.why]; if (n) audio.ui(n); });
bus.on('danger', (d) => audio.danger(d.on, d.left));
bus.on('swingOn', (a) => audio.ui(a.on ? 'swing_on' : 'swing_off'));
const circles = []; let wasCombat = false, inDanger = false;
bus.on('msg:error', (m) => { if (FAIL[m.code]) bus.emit('castFail', { why: FAIL[m.code], ability: m.ability || null }); });
bus.on('ev:telegraph', (e) => { const o = state.ents.get(e.src); if (e.src !== me()?.id && (!o || o.kind === 'mob' && !o.escort || hostile(o))) circles.push({ ...e, end: now() + e.dur }); });
bus.on('ev:castStop', (e) => { for (let i = circles.length; i--;) if (circles[i].src === e.src) circles.splice(i, 1); });
function signals() {
  const t = now(); let left = 0;
  for (let i = circles.length; i--;) {
    const c = circles[i]; if (c.end < t) { circles.splice(i, 1); continue; }
    const dx = body.x - c.x, dz = body.z - c.z; if (dx * dx + dz * dz > (c.radius + 0.2) ** 2) continue;
    if (c.cone && Math.cos(Math.atan2(dx, dz) - (c.yaw || 0)) < Math.cos(c.cone * Math.PI / 360)) continue;
    left = Math.max(left, c.end - t);
  }
  const d = left > 0 && !me().dead; if (d !== inDanger) { inDanger = d; bus.emit('danger', { on: d, left }); }
  const f = !!me().combat && !me().dead; if (f !== wasCombat) { wasCombat = f; bus.emit('combat', { on: f }); }
  if (attacking !== state.attacking) { state.attacking = attacking; bus.emit('swingOn', { on: attacking }); }
}
bus.on('msg:correct', (m) => { dodge = null; dash = null; if (ezda.on && ezda.correct(m)) return; if (m.dash) { dash = { ...m.dash, x: body.x, y: body.y, z: body.z, t0: now() }; return; } Object.assign(body, { x: m.x, y: m.y, z: m.z, vy: 0 }); if (Math.hypot(m.x - state.pos.x, m.z - state.pos.z) > 30) cam.y = m.y + 1.75; dodge = null; });
bus.on('target', (id) => { ents.setTarget(id); if (id == null) attacking = false; });
// говор
const subtitle = (r) => { if (r?.text) bus.emit('subtitle', r); };
const speak = (o) => { try { const r = audio.speak?.(o); subtitle({ ...r, src: o.src, name: o.name }); return r; } catch { return null; } };
audio.onLine = (r) => subtitle({ ...r, name: state.ents.get(r.src)?.name });
audio.setQuality?.(S.quality);
// Ctrl+W затваря раздела: в браузъра първо питаме (приложението си има свой изход)
if (!navigator.userAgent.includes('Electron')) addEventListener('beforeunload', (e) => { if (state.phase === 'game' && (input.down('ControlLeft') || input.down('ControlRight'))) e.preventDefault(); });
bus.on('phase', (p) => { if (p !== 'game') { audio.stopSpeech?.(); audio.ambience({ region: null }); } });
let saidNo = 0;
bus.on('msg:error', (m) => { // героят сам казва, че не може
  if (state.phase !== 'game' || now() - saidNo < 6000) return; saidNo = now();
  speak({ who: 'self', race: me().race, sex: me().look?.sex, when: m.code === 'no_mana' ? 'no_mana' : 'cant', src: me().id });
});
bus.on('msg:npc', (m) => { const d = NPCS[m.npc]; speak({ who: 'npc', def: m.npc, race: d?.race, sex: d?.voice?.sex, when: m.turnins?.length || m.offers?.length ? 'quest' : m.vendor ? 'vendor' : 'greet', pos: state.ents.get(m.id), src: m.id, name: d?.name }); });
bus.on('ev:level', (e) => { if (e.id === me()?.id) speak({ who: 'self', race: me().race, sex: me().look?.sex, when: 'levelup' }); });
bus.on('msg:duel', (m) => { if (state.ents.has(m.with.id)) ents.patch(m.with.id, { duel: true }); pickTarget(m.with.id); follow(null); });
bus.on('msg:duelEnd', (m) => { if (state.ents.has(m.with.id)) ents.patch(m.with.id, { duel: false }); setAttack(false); });
bus.on('ev:boss', (e) => speak({ who: 'mob', def: e.mob, when: e.phase > 1 ? 'boss_phase' : 'aggro', pos: state.ents.get(e.id) }));

// ---------- меню: камерата обикаля първия стан ----------
const home = POIS[START_CITY] || Object.values(POIS)[0]; let menuT = 0;
let shot = false; actions.menuShot = (on) => { shot = on; };
function menuCamera(dt) {
  menuT += dt;
  if (shot) { // създаване на герой: на площада, на височината на човек, с огъня и юртите отзад
    const [cx, cz, a, up] = [7, 13, -0.17, 1.5], w = Math.sin(menuT * 0.12) * 0.02, x = home.x + cx, z = home.z + cz, y = heightAt(x, z);
    camera.position.set(x, y + up, z); camera.lookAt(x + Math.sin(a + w) * 10, y + up - 0.9, z - Math.cos(a + w) * 10); return;
  }
  const a = 0.6 + menuT * 0.03, r = 78, x = home.x + Math.sin(a) * r, z = home.z + Math.cos(a) * r;
  camera.position.set(x, Math.max(heightAt(x, z) + 12, heightAt(home.x, home.z) + 20), z); camera.lookAt(home.x, heightAt(home.x, home.z) + 5, home.z);
}

// ---------- цикъл ----------
let last = now(), slow = 0, fps = 60, fpsT = 0, frames = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, Math.max(0.0001, (t - last) / 1000)); last = t; frames++;
  if (t - fpsT > 1000) { fps = frames * 1000 / (t - fpsT); fpsT = t; frames = 0; state.fps = Math.round(fps); adapt(); }
  const playing = state.phase === 'game' && me();
  const timeMs = playing ? (intro.on && intro.day !== false ? intro.time(state.serverTime(), K.DAY_MS) : shownTime(state.serverTime(), K.DAY_MS, (me().quests?.active || []).map((a) => QUESTS[a.id]?.day).find((d) => d != null) ?? null, t / 1000)) : K.DAY_MS * 0.33;
  let focus = home;
  if (playing) {
    updatePlayer(dt); portalStep(t); gatherTick(); signals();
    interp.update(dt, state.serverTime(), (id, x, y, z, yaw, sp, t) => { const e = state.ents.get(id); if (e) ents.setTransform(id, x, y, z, yaw, e.dead ? 'dead' : (t.dash ? (t.dash.leap ? 'jump' : 'sprint') : e.anim) || 'idle', sp); }, heightAt);
    updateCamera(dt); focus = state.pos;
    if (intro.on) { const c = camera.position, f = new THREE.Vector3(0, 0, -6).applyQuaternion(camera.quaternion).add(c); if (intro.update(dt, { eye: [c.x, c.y, c.z], look: [f.x, f.y, f.z] })) focus = { x: camera.position.x, y: camera.position.y, z: camera.position.z }; }
    audio.setListener({ x: body.x, y: body.y, z: body.z, yaw: cam.yaw, anim, mounted: me().mounted });
    if (t > slow) {
      slow = t + 200;
      const n = findNear(); if (n?.id !== state.near?.id || n?.label !== state.near?.label) { state.near = n; bus.emit('nearInteract', n); }
      const f = K.dayFraction(timeMs); let boss = false; for (const e of state.ents.values()) if (e.boss && !e.dead && dist(e) < 60) boss = true;
      world.setQuestNodes?.(wantedNodes()); if (!state.isTouch) hoverCursor();
      const hr = nearHoro();
      audio.ambience({ horo: hr && Object.assign(() => (srvNow() - hr.t0) / 1000, { kind: hr.kind || 0 }), region: landscapeAt(body.x, body.z), night: K.isNight(timeMs), combat: !!me().combat, siege: siege > now(), boss, inTown: inSafeZone(body.x, body.z), dayFraction: f });
    }
  } else menuCamera(dt);
  camera.updateMatrixWorld();
  world.setDungeon?.(state.phase === 'game' && me()?.dungeon || null); world.update(dt, focus, timeMs); robbers.update(); ents.update(dt, timeMs); ui.update(dt);
  if (composer) composer.render(dt); else renderer.render(scene, camera);
}
function setView() { world.setView(VIEWS[viewOf(S)]); }
setView();
function applyQuality(v) { S.quality = v; world.setQuality(v); setView(); ents.setQuality?.(v); audio.setQuality?.(baseQuality(v)); pixelScale = 1; roof = 1; poor = calm = strain = 0; settle = now() + 15e3; setupComposer().then(resize); }
/** Динамична резолюция и качество за слаби машини. */
let settle = 0, settled = ''; // докато светът или новото качество се зареждат, бавните кадри не значат слаба машина и не свалят остротата
let strain = 0, calm = 0, poor = 0, roof = 1, roofT = 0; // всяка смяна на остротата заделя картината наново и сама спира кадъра: затова нагоре се качва рядко и не се връща там, където вече не е смогнало
function adapt() {
  if (!S.dynamicRes || document.hidden) return;
  const lo = S.quality === 'low' ? 26 : 40, old = pixelScale;
  // Остротата вече е на дъното и пак насича: по-леко ниво, освен ако играчът сам е избрал качеството
  if (state.phase !== settled) { settled = state.phase; settle = now() + 8e3; }
  if (now() < settle) { strain = poor = calm = 0; return; }
  strain = state.phase === 'game' && !S.qualityPicked && fps < lo - 8 && pixelScale <= 0.75 ? strain + 1 : 0;
  if (strain >= 4 && VIEWS[viewOf(S)] > 1) { strain = 0; S.view = 'mid'; saveSettings(); setView(); bus.emit('settings', 'view'); bus.emit('msg:toast', { t: 'toast', kind: 'info', text: T('Далечината на виждане намаля, за да върви играта плавно. Сменя се от менюто.') }); return; }
  if (strain >= 4 && lowerQuality(S.quality)) { strain = 0; applyQuality(lowerQuality(S.quality)); saveSettings(); bus.emit('msg:toast', { t: 'toast', kind: 'info', text: T('Картината мина на по-леко качество, за да върви плавно. Сменя се от менюто.') }); return; }
  if (now() > roofT) roof = 1;
  if (fps < lo) { if (++poor >= 2 && pixelScale > 0.55) { poor = 0; roof = Math.max(0.55, pixelScale - 0.1); roofT = now() + 180e3; pixelScale = roof; } calm = 0; }
  else { poor = 0; calm = fps > 56 ? calm + 1 : 0; if (calm >= 8 && pixelScale < roof) { calm = 0; pixelScale = Math.min(roof, pixelScale + 0.1); } }
  if (old !== pixelScale) resize();
}
audio.setVolumes({ master: S.volume, music: S.music, voice: S.voice });
addEventListener('pointerdown', () => audio.resume(), { once: true });
await setupComposer(); resize();
requestAnimationFrame((t) => { last = t; frame(t); setTimeout(() => { const b = $('boot'); b.style.opacity = 0; setTimeout(() => b.remove(), 700); }, 300); });
if ('serviceWorker' in navigator && !WEB && !state.solo && (location.protocol === 'https:' || location.hostname === 'localhost') && !navigator.userAgent.includes('Electron')) navigator.serviceWorker.register('./sw.js').catch(() => {});
// Соло: влиза се направо, без акаунт (данните са само в този браузър)
if (state.solo) {
  let tried = false; bus.on('msg:error', () => { if (state.phase === 'login' && !tried) { tried = true; actions.login('register', 'solo', 'solo-681'); } });
  actions.login('login', 'solo', 'solo-681');
}
window.__game = { ezda, intro, state, net, audio, actions, body, cam, world, ents, renderer, ui, bus, scene, camera, get fps() { return fps; } };
