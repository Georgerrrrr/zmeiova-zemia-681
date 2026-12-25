/** Право хоро: стъпалата стъпват по shared/horo.js и стоят на място, ръцете се допират до съседите, водачът върти кърпа. */
import * as THREE from 'three';
import { horoPose, horoBeat, BEAT, STEPS } from '../../../shared/horo.js';
import { Geo, smooth, lerp } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { legsTo, armTo } from './entities-gait.js';

const S = Math.sin, C = Math.cos, clamp = (x, a, b) => x < a ? a : x > b ? b : x, angd = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
const N = STEPS.length, MS = BEAT * 1000, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// на място: същите стъпки, само че тялото се връща там, откъдето е тръгнало
const STILL = [0.12, 0.12, 0.10, 0, -0.34, 0], stillAt = (beat, k) => { let d = 0; for (let i = 0; i < beat; i++) d += STILL[i]; return d + STILL[beat] * smooth(0, 0.75, k); };
const TW = [-0.30, -0.36, -0.28, -0.04, 0.08, -0.06], ftA = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, ftB = { ...ftA }, FT = [ftA, ftB], c0 = { x: 0, z: 0, yaw: 0 }, c1 = { x: 0, z: 0, yaw: 0 };

/** Къде стъпва кракът в края на удар idx: ox надясно е отрицателно (осите на модела). */
function spot(o, h, idx, ox, oz, out) { const b = ((idx % N) + N) % N; const p = horoPose(h, h.t0 + (Math.max(0, idx) + 0.95) * MS), sh = h.still ? stillAt(b, 1) * (idx < 0 ? 0 : 1) : 0, x = ox - sh, s = o.M.scale; out.yaw = p.yaw; out.x = p.x + (x * C(p.yaw) + oz * S(p.yaw)) * s; out.z = p.z + (oz * C(p.yaw) - x * S(p.yaw)) * s; return out; }
const toModel = (o, wx, wz, out) => { const p = o.g.position, a = o.yawS, dx = (wx - p.x) / o.M.scale, dz = (wz - p.z) / o.M.scale; out.x = dx * C(a) - dz * S(a); out.z = dz * C(a) + dx * S(a); };
const RIGHT = [-0.095, 0.0], LEFT = [0.095, -0.03], CROSS = [-0.015, 0.15];
/** Стъпало i (0 ляво, 1 дясно) в момента (n: пореден удар, k 0..1). */
function footAt(o, h, i, n, k, amp, ground, out) {
  const b = n % N, y0 = o.g.position.y, s = o.M.scale; let from = null, to = null, up = 0, air = 0, e = smooth(0.04, 0.72, k); out.pitch = 0;
  const lift = i ? [0.05, 0.40 * amp, 0.20] : [-0.06, 0.44 * amp, 0.21];
  if (i) { // десен: стъпка, стои, стъпка, стои, стои, вдига се
    if (b === 0) { to = spot(o, h, n, ...RIGHT, c1); if (n > 0) air = 1 - e; else from = spot(o, h, -1, ...RIGHT, c0); up = 0.05; } else if (b === 1) to = spot(o, h, n - 1, ...RIGHT, c1), e = 1; else if (b === 2) { from = spot(o, h, n - 2, ...RIGHT, c0); to = spot(o, h, n, ...RIGHT, c1); up = 0.085; } else { to = spot(o, h, n - (b - 2), ...RIGHT, c1); if (b === 5) air = smooth(0.02, 0.62, k); e = 1; }
  } else if (b === 0 || b === 5) { to = b ? spot(o, h, n - 1, ...LEFT, c1) : spot(o, h, n - 2, ...LEFT, c1); e = 1; } else if (b === 1) { from = spot(o, h, n - 3, ...LEFT, c0); to = spot(o, h, n, ...CROSS, c1); up = 0.12; } else if (b === 2) { to = spot(o, h, n - 1, ...CROSS, c1); e = 1; out.pitch = 0.5 * smooth(0.5, 1, k); } else if (b === 3) { to = spot(o, h, n - 2, ...CROSS, c1); air = smooth(0.0, 0.60, k); out.pitch = 0.5 * (1 - air); e = 1; } else { to = spot(o, h, n, ...LEFT, c1); air = 1 - e; up = 0.03; }
  if (h.still) lift[0] -= stillAt(b, k);
  let x = to.x, z = to.z, yaw = to.yaw; if (from) { x = lerp(from.x, x, e); z = lerp(from.z, z, e); yaw = from.yaw + angd(yaw - from.yaw) * e; } const gy = ground ? clamp((ground(x, z) - y0) / s, -0.25, 0.25) : 0; toModel(o, x, z, out); out.y = gy + up * S(Math.PI * e) * (from || air ? 1 : 0); out.yaw = angd(yaw - o.yawS) + (i ? -0.16 : 0.12);
  if (from) out.pitch += 0.55 * S(Math.PI * Math.min(1, e * 1.25)) * (e < 0.8 ? 1 : 0); if (air > 0) { out.x = lerp(out.x, lift[0], air); out.y = lerp(out.y, lift[1], air) + 0.05 * S(Math.PI * air); out.z = lerp(out.z, lift[2], air); out.yaw *= 1 - 0.6 * air; out.pitch = lerp(out.pitch, 0.55, air); }
}
const mids = { x: 0, y: 0, z: 0 };
/** Общата точка, в която се държат slot и slot+1 (еднаква за двамата). */
function grip(h, now, slot, sw, ground, y) {
  const a = horoPose(h, now, slot), b = horoPose(h, now, slot + 1), ax = a.x + 0.20 * C(a.yaw), az = a.z - 0.20 * S(a.yaw), bx = b.x - 0.20 * C(b.yaw), bz = b.z + 0.20 * S(b.yaw), f = 0.06 + sw, m = (a.yaw + angd(b.yaw - a.yaw) / 2), half = Math.hypot(ax - bx, az - bz) / 2;
  mids.x = (ax + bx) / 2 + S(m) * f; mids.z = (az + bz) / 2 + C(m) * f; const gy = ground ? (ground(a.x, a.z) + ground(b.x, b.z)) / 2 : y; mids.y = (Math.abs(gy - y) < 0.4 ? gy : y) + 1.375 - Math.sqrt(Math.max(0.03, 0.245 - half * half - f * f)); return mids;
}
const tp = { x: 0, z: 0 };
/** Позата. w: тегло; now: сървърно време в ms. */
export function horoPoseBody(o, P, dt, w, now) {
  const h = o.hh2, g = o.gait, G = o.ground, sc = o.M.scale; if (!h || !g) return; const { beat: b, k, phrase } = horoBeat(h, now), n = phrase * N + b, sd = (o.seed * 7.31) % 1, amp = (0.82 + 0.34 * sd) * (o.M.a?.f ? 0.62 : 1), w0 = 1 - w;
  // торс: изправен, пружинира в такт, леко обърнат по посоката
  const dip = 0.5 + 0.5 * C((k - 0.86) * 2 * Math.PI), rise = (b === 3 || b === 5) ? 0.018 * S(Math.PI * Math.min(1, k * 1.3)) : 0, y = 0.925 - (0.018 + (0.034 + 0.014 * sd) * dip) + rise, tw = lerp(TW[(b + N - 1) % N], TW[b], smooth(0, 0.7, k)) * (0.85 + 0.3 * sd), sway = S((b + k) * Math.PI) * (0.012 + 0.012 * sd);
  for (const i of [0, 1, 2, 3]) { const q = P.q, a = i * 4; q[a] *= w0; q[a + 1] *= w0; q[a + 2] *= w0; q[a + 3] = q[a + 3] * w0 + (q[a + 3] < 0 ? -w : w); const l = Math.hypot(q[a], q[a + 1], q[a + 2], q[a + 3]) || 1; for (let j = 0; j < 4; j++) q[a + j] /= l; }
  P.t[0] = P.t[0] * w0 + w * (sway - (h.still ? stillAt(b, k) : 0)); P.t[1] = P.t[1] * w0 + w * y; P.t[2] *= w0; const br = 0.012 * S(now / 1000 * 2.4 + sd * 6);
  P.addE(0, 0.02 * w, tw * w, sway * 1.6 * w); P.addE(1, -0.03 * w, -tw * 0.25 * w, -sway * 1.4 * w); P.addE(2, (-0.055 - br) * w, -tw * 0.35 * w, 0); P.addE(3, (-0.03 + 0.035 * dip) * w, (tw * 0.35 + 0.18 * S(now / 1000 * 0.7 + sd * 9)) * w, (0.05 * S((b + k) * Math.PI + sd)) * w);
  footAt(o, h, 0, n, k, amp, G, ftA); footAt(o, h, 1, n, k, amp, G, ftB); legsTo(o, g, P, dt, w, FT);
  // ръце
  P.solve(0, 12); const sw = 0.13 * S((b + k) * Math.PI), py = o.g.position.y, H = (i) => { const m = grip(h, now, i, sw, G, py); toModel(o, m.x, m.z, tp); return (m.y - py) / sc; };
  const nl = o.hNl = damp(o.hNl ?? 0, o.hasL ? 1 : 0, 6, dt), nr = o.hNr = damp(o.hNr ?? 0, o.hasR ? 1 : 0, 6, dt), T = now / 1000;
  if (nl > 0.01) { const y1 = H(h.slot); armTo(P, 0, tp.x, y1, tp.z, 0.25, -0.5, -1, w * nl); } if (nl < 0.99) armTo(P, 0, P.w[12] + 0.215, P.w[13] + 0.075, 0.045, 1, 0.05, -0.75, w * (1 - nl));
  if (nr > 0.01) { const y1 = H(h.slot - 1); armTo(P, 1, tp.x, y1, tp.z, -0.25, -0.5, -1, w * nr); } if (nr < 0.99) { const a = T * Math.PI * 2 / BEAT / 2; armTo(P, 1, P.w[2 * 16 + 12] - 0.47 + 0.07 * C(a), P.w[13] + 0.74 + 0.05 * S(a) + 0.03 * dip, 0.20 + 0.06 * S(a), -0.8, -0.8, -0.25, w * (1 - nr)); }
  const hid = Math.max(0.001, 1 - smooth(0.15, 0.6, w)); P.s[7] = P.s[11] = hid; o.hHid = true;
}

/** Общата грижа за хорото: кой с кого е хванат, къде е тялото, кърпите. */
export function createHoro({ scene, ents }) {
  const rings = new Map(), cloths = new Map(), v = new THREE.Vector3(); let any = false;
  const key = (h) => h.x.toFixed(2) + '/' + h.z.toFixed(2) + '/' + h.t0;
  return {
    /** В началото на кадъра, преди движението. */
    begin(dt, now, selfId, ground) {
      any = false; for (const r of rings.values()) r.length = 0;
      for (const o of ents.values()) {
        const h = o.anim === 'dance' && o.M?.type === 'human' && !o.mounted && !(o.deadT > 0) ? o.e.horo : null; if (!h) { if (o.hw) { o.hw = Math.max(0, o.hw - dt * 3.2); if (!o.hw) { o.hh2 = null; o.hNl = o.hNr = 0; } else any = true; } continue; }
        any = true; if (o.hv !== h.ver) { o.hv = h.ver; if (o.hs) o.hs = 0.12; } o.hh2 = h; const q = horoPose(h, now), p = o.g.position; if (o.id !== selfId && !h.still) { const dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz < 0.64) { const e = o.hs = Math.min(1, (o.hs || 0) + dt * 2.5); p.x += dx * e; p.z += dz * e; if (e > 0.99) { const y = ground?.(q.x, q.z); if (Math.abs(y - p.y) < 0.6) p.y = damp(p.y, y, 18, dt); } } else o.hs = 0; }
        const near = h.still || (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 0.5; o.hw = clamp((o.hw || 0) + (near ? dt * 2.2 : -dt * 3), 0, 1); o.yaw = q.yaw; if (o.hw > 0) o.yawS += angd(q.yaw - o.yawS) * Math.min(1, dt * 10 + o.hw * o.hw);
        if (!h.still && o.hw > 0.2) { const K = key(h); let r = rings.get(K); if (!r) rings.set(K, r = []); r[h.slot] = o; }
      }
      if (!any) return; for (const [K, r] of rings) { if (!r.length) { rings.delete(K); continue; } for (let i = 0; i < r.length; i++) if (r[i]) { r[i].hasR = i > 0 && !!r[i - 1]; r[i].hasL = !!r[i + 1]; } }
      for (const o of ents.values()) if (o.hw && o.hh2?.still) o.hasL = o.hasR = false;
    },
    /** След позите: кърпата в ръката на водача. */
    end(dt) {
      if (!any && !cloths.size) return; let n = 0; for (const o of ents.values()) { if (!o.hw || o.hw < 0.35 || !o.h || o.hasR || o.dist > 45 || n >= 4 || o.hh2.slot > 0 && !o.hh2.still) continue; n++; let c = cloths.get(o.id); if (!c) cloths.set(o.id, c = kerchief(scene)); c.used = 1; o.h.pose.point(10, -0.10, -0.03, 0.02, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, x = v.x * C(a) + v.z * S(a), z = v.z * C(a) - v.x * S(a); v.set(x, v.y, z).add(o.g.position); c.update(dt, v, 1); }
      for (const [id, c] of cloths) { if (!c.used) { c.dispose(); cloths.delete(id); } c.used = 0; }
    },
    get rings() { return rings; },
  };
}

// ---------- кърпа ----------
const M = 6, CL = 0.075;
/** Бяла везана кърпа: дребна верижна тъкан, закачена с единия край в ръката. */
export function kerchief(scene) {
  const G = new Geo(1); G.set('#f6f0e2', L.linen, 0, 0, 1); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { if (j === M - 1 || i === 0 || i === M - 1) G.set('#ffffff', L.shev1); else G.set('#f8f2e6', L.linen); G.vert(i * CL, -j * CL, 0, i / (M - 1) * 1.5, j / (M - 1) * 1.5, undefined, 0); }
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) { const a = j * M + i; G.quad(a, a + M, a + M + 1, a + 1); G.quad(a, a + 1, a + M + 1, a + M); } const geo = G.build(false); for (let i = 0; i < M * M; i++) geo.attributes.color.setW(i, 255); const m = new THREE.Mesh(geo, bodyMaterial); m.frustumCulled = false; m.castShadow = true; scene.add(m);
  const p = new Float32Array(M * M * 3), o = new Float32Array(M * M * 3), pos = geo.attributes.position, nor = geo.attributes.normal; let on = false;
  const link = (a, b, r) => { let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]; const d = Math.hypot(dx, dy, dz) || 1e-4, k = (d - r) / d * 0.5; const fa = a === 0 ? 0 : b === 0 ? 2 : 1, fb = b === 0 ? 0 : a === 0 ? 2 : 1; dx *= k; dy *= k; dz *= k; p[a] += dx * fa; p[a + 1] += dy * fa; p[a + 2] += dz * fa; p[b] -= dx * fb; p[b + 1] -= dy * fb; p[b + 2] -= dz * fb; };
  return { mesh: m, used: 0, update(dt, v, s) {
    if (!on) { on = true; for (let i = 0; i < M * M; i++) { p[i * 3] = o[i * 3] = v.x + (i % M) * 0.02; p[i * 3 + 1] = o[i * 3 + 1] = v.y - Math.floor(i / M) * CL; p[i * 3 + 2] = o[i * 3 + 2] = v.z; } }
    const h = Math.min(dt, 0.04) / 2; for (let q = 0; q < 2; q++) { for (let i = 3; i < p.length; i += 3) for (let j = 0; j < 3; j++) { const c = p[i + j]; p[i + j] = c + (c - o[i + j]) * 0.965 - (j === 1 ? 7 * h * h : 0); o[i + j] = c; } p[0] = v.x; p[1] = v.y; p[2] = v.z; for (let r = 0; r < 4; r++) for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = (j * M + i) * 3; if (i < M - 1) link(a, a + 3, CL * s); if (j < M - 1) link(a, a + M * 3, CL * s); if (i < M - 1 && j < M - 1) link(a, a + (M + 1) * 3, CL * 1.414 * s); } }
    pos.array.set(p); pos.needsUpdate = true; for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const a = (j * M + Math.max(0, i - 1)) * 3, b = (j * M + Math.min(M - 1, i + 1)) * 3, c = (Math.max(0, j - 1) * M + i) * 3, d = (Math.min(M - 1, j + 1) * M + i) * 3; const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[c], vy = p[d + 1] - p[c + 1], vz = p[d + 2] - p[c + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } let l = 0.8 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny = ny * l + 0.6; nz *= l; l = 1 / Math.hypot(nx, ny, nz); nor.setXYZ(j * M + i, nx * l, ny * l, nz * l); } nor.needsUpdate = true;
  }, dispose() { scene.remove(m); geo.dispose(); } };
}
