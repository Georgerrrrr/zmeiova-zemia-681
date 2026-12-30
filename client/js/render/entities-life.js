/** Живот в градовете: жителите работят (чук, сергия, поздрав), а край тях минават жени с менци, деца и стражи. Само за очите, извън състоянието на играта. */
import * as THREE from 'three';
import { L, bodyMaterial } from './models-mat.js';
import { Geo } from './models-geo.js';
import { heightAt, colliderAt, isWalkable, waterAt, CITIES } from '../../../shared/world.js';
import { NPCS } from '../../../shared/data/npcs.js';
import { horoPose } from '../../../shared/horo.js';
import { nameFor, jobName, line } from './life-talk.js';

const S = Math.sin, C = Math.cos, R = (a, b) => a + Math.random() * (b - a), pickOf = (a) => a[(Math.random() * a.length) | 0];
const COUNT = { low: 4, medium: 9, high: 14, ultra: 18 }, RACES = { bulgar: ['bulgar', 'bulgar', 'slav'], slav: ['slav', 'slav', 'thracian'], roman: ['romei', 'thracian', 'romei'], port: ['romei', 'slav', 'thracian'] };
const HAIR = ['#2a1a12', '#4a2e1c', '#6a4424', '#1c1512', '#8a5a2c'], DYE = ['#8a2a22', '#2f5a3a', '#2f4a7a', '#7a4a22', '#5a2f4a'], KIND = ['menci', 'child', 'guard', 'man', 'child', 'woman', 'guard', 'man', 'menci', 'woman'];
const props = {};
function prop(k) {
  if (props[k]) return props[k]; const G = new Geo(0.9);
  if (k === 'anvil') { G.set('#6a4a2e', L.bark, 0).loft([{ c: [0, 0, 0], r: 0.25 }, { c: [0, 0.3, 0], r: 0.215 }, { c: [0, 0.56, 0], r: 0.22 }], { n: 14, cap1: true, uv: [4, 2] }); G.set('#50545c', L.metal, 0.8).box([0, 0.60, 0], [0.24, 0.08, 0.20], { b: 0.02 }); G.box([0, 0.67, 0], [0.16, 0.08, 0.13], { b: 0.02 }); G.box([0, 0.755, 0], [0.42, 0.10, 0.17], { b: 0.015 }); G.tube([[0.2, 0.765, 0], [0.32, 0.775, 0], [0.42, 0.79, 0]], [0.06, 0.04, 0.008], { n: 8 }); G.set('#ff8a30', L.metal, 0.4, 0.9).box([-0.04, 0.815, 0.0], [0.045, 0.02, 0.24], { b: 0.004 }); }
  else { // стока върху черга
    G.set('#ffffff', L.rug).box([0, 0.02, 0], [1.1, 0.03, 0.8], { b: 0.01 }); const bas = (x, z, col, n) => { G.set('#b08a50', L.thatch, 0).loft([{ c: [x, 0.03, z], r: 0.15 }, { c: [x, 0.13, z], r: 0.19 }, { c: [x, 0.23, z], r: 0.2 }], { n: 12, two: true, uv: [4, 1] }); G.set(col, L.plain, 0.3); for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.028 * Math.sqrt(i) * 1.9; G.ball([x + S(a) * r, 0.225 - r * 0.15, z + C(a) * r], 0.045, { n: 7, h: 5 }); } };
    bas(-0.34, 0.12, '#b8321e', 12); bas(0.06, 0.2, '#d8a030', 12); for (let i = 0; i < 4; i++) { G.set(DYE[i], [L.wool, L.linen, L.boucle, L.wool][i]).tube([[0.18, 0.09 + i * 0.075, -0.2], [0.52, 0.09 + i * 0.075, -0.2]], 0.045, { n: 9 }); }
    for (const [x, z, s] of [[0.42, 0.2, 1], [-0.12, -0.2, 1.2], [-0.4, -0.22, 0.9]]) { G.set('#a8603a', L.stone, 0.15).loft([[0, 0.05], [0.07, 0.1], [0.15, 0.105], [0.21, 0.055], [0.24, 0.05], [0.265, 0.066]].map(([y, r]) => ({ c: [x, 0.03 + y * s, z], r: r * s })), { n: 12, two: true, uv: [1, 1] }); }
  }
  return props[k] = G.build(false);
}
function person(kind, style) {
  const race = pickOf(RACES[style] || RACES.slav), f = kind === 'menci' || kind === 'woman' || kind === 'child' && Math.random() < 0.5, c = pickOf(DYE), look = { sex: f ? 'f' : 'm', hair: (Math.random() * 6) | 0, hairColor: pickOf(HAIR), beard: kind === 'man' ? 1 + ((Math.random() * 3) | 0) : 0 }; let classId = 'none', over = { weapon: null, offhand: null };
  if (kind === 'guard') { classId = 'warrior'; over = { torso: { style: 'mail', col: '#b0b8c0', accent: '#a81c1c' }, head: { kind: style === 'roman' || style === 'port' ? 'helm' : 'kalpak', fur: '#2e2018', top: '#a81c1c', q: 1, col: '#cfd6de', tail: '#1c1512' }, weapon: { kind: 'spear', v: 0, q: 0, col: '#cfd6de' } }; }
  else if (f) { over.torso = { style: 'robe', col: c, trim: L.shev1, stole: L.shev2 }; if (kind === 'menci') over.yoke = true; } else over.torso = { style: 'shirt', vest: c };
  if (kind === 'child') { over.kid = true; look.beard = 0; if (!f) over.head = Math.random() < 0.6 ? { kind: 'lowcap', col: pickOf(DYE) } : { kind: 'kalpak', fur: pickOf(['#3a2a1e', '#8a6a4a', '#d8ccb0']), top: c }; }
  return { kind: 'life', race, look, classId, over, bareHead: true, faceId: 'life' + kind + ((Math.random() * 4) | 0), scale: kind === 'child' ? R(0.62, 0.74) : 1, child: kind === 'child', job: kind };
}
export function createLife({ ents, spawn, remove, setTransform, action, vfx, self, quality, target }) {
  const W = []; let city = null, scan = 0, uid = 0, was = null;
  const free = (x, z) => isWalkable(x, z) && !colliderAt(x, z, 0.65) && waterAt(x, z) < heightAt(x, z) + 0.02;
  function clear(x0, z0, x1, z1) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.8); let y = heightAt(x0, z0); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; if (!free(x, z)) return false; const h = heightAt(x, z); if (Math.abs(h - y) > 0.55) return false; y = h; } return true; }
  function goal(w) { for (let i = 0; i < 10; i++) { const a = R(0, 6.283), d = w.child ? R(4, 11) : R(8, 26), x = w.x + S(a) * d, z = w.z + C(a) * d; if (Math.hypot(x - city.x, z - city.z) < city.radius * 0.8 && clear(w.x, w.z, x, z)) { w.tx = x; w.tz = z; w.wait = 0; return; } } w.wait = R(1, 3); }
  function add(p, kind, d0 = 9, d1 = 34) { for (let i = 0; i < 14; i++) { const a = R(0, 6.283), d = R(d0, d1), x = p.x + S(a) * d, z = p.z + C(a) * d; if (Math.hypot(x - city.x, z - city.z) > city.radius * 0.78 || !free(x, z)) continue; const e = person(kind || KIND[W.length % KIND.length], city.style), w = { id: 'life:' + uid++, job: e.job, child: e.child, x, z, tx: x, tz: z, wait: R(0, 3), sp: 0, yaw: R(-3, 3), top: e.child ? R(2.4, 3.4) : e.job === 'menci' ? 1.05 : R(1.2, 1.5) }; w.name = nameFor(e.race, e.look.sex === 'f', e.child, new Set(W.map((o) => o.name))); w.title = jobName(w.job); spawn({ ...e, id: w.id, name: w.name, x, y: heightAt(x, z), z, yaw: w.yaw, hp: 1, maxHp: 1, level: 1 }); W.push(w); return w; } return null; }
  // ---------- жителите се хващат на хорото след последния играч ----------
  const HORO = { low: 2, medium: 5, high: 5, ultra: 5 }; let ringScan = 0, H = null, hN = 0;
  function horoWatch(dt, me, now, q) {
    ringScan -= dt; if (ringScan > 0) return; ringScan = 0.5; H = null; hN = 0;
    if (city) for (const o of ents.values()) { const h = o.e.kind === 'player' && o.anim === 'dance' ? o.e.horo : null; if (!h || h.still || Math.hypot(h.x - me.x, h.z - me.z) > 40) continue; if (!H || Math.hypot(h.x - me.x, h.z - me.z) < Math.hypot(H.x - me.x, H.z - me.z) - 0.5) { H = h; hN = h.n; } else if (h.t0 === H.t0 && h.n > hN) { H = h; hN = h.n; } }
    const D = W.filter((w) => w.ring); if (!H) { for (const w of D) { w.ring = null; w.wait = R(0.2, 1.2); } return; }
    const room = Math.max(0, Math.min(HORO[q] || 2, Math.floor(2 * Math.PI * H.r / 0.95) - hN - 1)); D.sort((a, b) => a.slot - b.slot); D.forEach((w, i) => { if (i >= room || w.key !== H.t0 + '/' + H.x) { w.ring = null; w.wait = R(0.2, 1); } else { w.slot = hN + i; w.ring = H; } });
    let n = D.filter((w) => w.ring).length; if (n < room) { // най-близкият свободен възрастен; няма ли, идва нов от улицата
      let best = null, bd = 26; for (const w of W) if (!w.ring && (w.job === 'man' || w.job === 'woman')) { const d = Math.hypot(w.x - H.x, w.z - H.z); if (d < bd) { bd = d; best = w; } } if (!best && W.length < (COUNT[q] || 2) + 6) best = add({ x: H.x, z: H.z }, n % 2 ? 'woman' : 'man', 8, 16); if (best) { best.ring = H; best.slot = hN + n; best.key = H.t0 + '/' + H.x; best.on = 0; best.wait = 0; } }
  }
  /** Един жител в хорото: идва зад мястото си, после тялото му върви по кръга. */
  function dancer(w, o, dt, now) {
    const h = w.hh || (w.hh = {}); if (w.on && h.ver !== w.ring.ver) w.on = Math.min(w.on, 0.3); Object.assign(h, w.ring, { slot: w.slot }); const p = horoPose(h, now), dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz);
    if (w.on || d < 0.7) { w.on = Math.min(1, (w.on || 0) + dt * 1.6); const e = w.on * w.on; w.x += dx * e; w.z += dz * e; w.yaw = p.yaw; w.sp = 0; o.e.horo = h; setTransform(w.id, w.x, heightAt(w.x, w.z), w.z, w.yaw, 'dance', 0); return; }
    // към мястото: отвън по дъгата, за да не минава през кръга
    let gx = p.x, gz = p.z; const cx = w.x - h.x, cz = w.z - h.z, cd = Math.hypot(cx, cz) || 1, a0 = Math.atan2(cx, cz), da = ((Math.atan2(p.x - h.x, p.z - h.z) - a0 + 9.42478) % 6.28319 + 6.28319) % 6.28319 - 3.14159; if (Math.abs(da) > 0.5) { const a = a0 + Math.sign(da) * Math.min(0.6, Math.abs(da)), r = Math.max(h.r + 1.1, cd - 1.5); gx = h.x + S(a) * r; gz = h.z + C(a) * r; }
    const ex = gx - w.x, ez = gz - w.z, ed = Math.hypot(ex, ez) || 1, v = Math.min(3.1, 1.2 + d * 0.5); w.sp += (v - w.sp) * Math.min(1, dt * 5); w.x += ex / ed * Math.min(ed, w.sp * dt); w.z += ez / ed * Math.min(ed, w.sp * dt); w.yaw = Math.atan2(ex, ez); setTransform(w.id, w.x, heightAt(w.x, w.z), w.z, w.yaw, w.sp > 2 ? 'run' : 'walk', w.sp);
  }
  const drop = (i) => { remove(W[i].id); W.splice(i, 1); };
  function work(o, dt, me) {
    const d = o.job ??= NPCS[o.e.npc] || {}, smith = /^kovach/.test(o.e.npc), sell = d.role === 'vendor'; if ((smith || sell) && !o.prop && o.h) { const m = o.prop = new THREE.Mesh(prop(smith ? 'anvil' : 'goods'), bodyMaterial); if (smith) m.position.set(-0.12, 0, 0.66); else { m.position.set(1.15, 0, 0.25); m.rotation.y = -0.3; } m.castShadow = true; o.g.add(m); const a = o.yawS, x = o.g.position.x + m.position.x * C(a) + m.position.z * S(a), z = o.g.position.z - m.position.x * S(a) + m.position.z * C(a); m.position.y = heightAt(x, z) - o.g.position.y; if (colliderAt(x, z, 0.3)) m.visible = false; }
    o.jobT = (o.jobT ?? R(0.5, 4)) - dt; const near = me && Math.hypot(me.x - o.g.position.x, me.z - o.g.position.z) < 5.5; if (near && !o.met && o.jobT < 90) { o.met = 45; if (!smith) { action(o, d.role === 'quest' ? 'bowE' : 'wave', { full: d.role === 'quest' }); o.jobT = R(4, 7); return; } } if (o.met && !near) o.met = Math.max(0, o.met - dt);
    if (smith && o.act && o.hit && o.act.t > o.act.c.dur * 0.46) { o.hit = false; const p = o.g.position, a = o.yawS, x = p.x + S(a) * 0.66 - C(a) * 0.12, z = p.z + C(a) * 0.66 + S(a) * 0.12; for (let i = 0; i < 9; i++) vfx.emit(x, p.y + 0.86, z, R(-1.6, 1.6), R(0.8, 2.6), R(-1.6, 1.6), vfx.SP.star, i % 3 ? '#ffb040' : '#fff0c0', 0.07, 0.01, R(0.25, 0.55), {}); }
    if (o.jobT > 0 || o.act || o.sp > 0.2) return;
    if (smith) { o.n = (o.n || 0) + 1; o.hit = true; action(o, 'chop', { len: 0.95 }); o.jobT = o.n % 6 ? 1.05 : R(2.5, 4.5); }
    else { action(o, sell ? pickOf(['interact', 'use', 'wave', 'interact']) : d.role === 'trainer' ? pickOf(['use', 'interact']) : d.role === 'stable' ? 'interact' : pickOf(['interact', 'use']), {}); o.jobT = sell || d.role === 'trainer' ? R(3.5, 8) : R(10, 22); }
  }
  function update(dt, now) {
    const s = ents.get(self()), me = s?.g.position; if (!me) return; scan -= dt; const q = quality();
    if (scan <= 0) { scan = 1.2; city = CITIES.find((c) => Math.hypot(me.x - c.x, me.z - c.z) < c.radius + (city === c ? 60 : 50)) || null; /* градът се пълни, преди да влезеш */ let near = 0; for (const o of ents.values()) if (o.e.kind === 'player' && o.dist < 45) near++; const want = city ? Math.max(0, COUNT[q] - Math.max(0, near - 12)) : 0; if (was !== city) was = city; for (let i = W.length - 1; i >= 0; i--) if (!city || Math.hypot(W[i].x - city.x, W[i].z - city.z) > city.radius) drop(i); if (city) for (let i = W.length - 1; i >= 0 && W.length > want; i--) { const o = ents.get(W[i].id); if (!W[i].ring && !(W[i].danced && o && o.g.visible && o.dist < 40)) drop(i); } for (let i = want - W.length; i > 0; i--) add(city, null, 4, city.radius * 0.78); }
    horoWatch(dt, me, now, q);
    for (const w of W) {
      const o = ents.get(w.id); if (!o) continue; if (w.talk) { if (w.ring || Math.hypot(me.x - w.x, me.z - w.z) > 6.5 || !held(w.id)) { w.talk = false; w.wait = R(1, 2.5); w.tx = w.x; w.tz = w.z; } else { w.sp += -w.sp * Math.min(1, dt * 8); w.yaw = Math.atan2(me.x - w.x, me.z - w.z); setTransform(w.id, w.x, heightAt(w.x, w.z), w.z, w.yaw, 'idle', w.sp); continue; } } if (w.ring) { w.danced = true; dancer(w, o, dt, now); continue; } if (w.on) { w.on = 0; o.e.horo = null; w.tx = w.x; w.tz = w.z; } let v = 0; const dx = w.tx - w.x, dz = w.tz - w.z, d = Math.hypot(dx, dz);
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0 && city) goal(w); } else if (d < 0.35) { w.wait = w.child ? R(0.4, 2.5) : R(2, 7); if (o.dist < 30 && Math.random() < 0.45) action(o, w.child ? pickOf(['cheer', 'wave']) : w.job === 'menci' || w.job === 'guard' ? 'idle' : pickOf(['interact', 'wave']), {}); }
      else { const mx = me.x - w.x, mz = me.z - w.z, md = Math.hypot(mx, mz); v = md < 1.5 && mx * dx + mz * dz > 0 ? 0 : Math.min(w.top, 0.5 + d * 1.2); w.yaw = Math.atan2(dx, dz); if (!v && (w.stuck = (w.stuck || 0) + dt) > 2.5) { w.stuck = 0; w.wait = 0.2; } }
      w.sp += (v - w.sp) * Math.min(1, dt * 5); if (d > 0.01 && w.sp > 0.02) { const k = Math.min(1, w.sp * dt / d); w.x += dx * k; w.z += dz * k; }
      setTransform(w.id, w.x, heightAt(w.x, w.z), w.z, w.yaw, w.sp > 2 ? 'run' : w.sp > 0.1 ? 'walk' : 'idle', w.sp);
    }
    for (const o of ents.values()) if (o.e.kind === 'npc' && o.h && o.dist < 45) work(o, dt, me);
  }
  const held = (id) => target() === id;
  /** Човекът спира, обръща се и казва нещо. → { name, text } или null, ако е далеч или играе хоро. */
  function talk(id, hero) { const w = W.find((o) => o.id === id), o = ents.get(id), me = ents.get(self())?.g.position; if (!w || !o || !me || w.ring || Math.hypot(me.x - w.x, me.z - w.z) > 6) return null; w.talk = true; action(o, w.said == null && !w.child ? 'wave' : 'interact', {}); return { name: w.name, text: line(w, hero) }; }
  const of = (id) => { const w = W.find((o) => o.id === id); return w ? { id, kind: 'life', name: w.name, title: w.title, x: w.x, y: heightAt(w.x, w.z), z: w.z, job: w.job } : null; };
  return { update, talk, of, list: W };
}
