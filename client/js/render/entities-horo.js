/** Право хоро: стъпалата стъпват по shared/horo.js и стоят на място, ръцете се допират до съседите, водачът върти кърпа. */
import * as THREE from 'three';
import { horoPose, horoBeat, beatSec, nearHit, KRAG_REACH, KRAG_MAX } from '../../../shared/horo.js';
import { setOf } from './entities-horo-set.js';
import { Geo, smooth, lerp } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';
import { legsTo, armTo } from './entities-gait.js';

const S = Math.sin, C = Math.cos, PI = Math.PI, clamp = (x, a, b) => x < a ? a : x > b ? b : x, angd = (a) => { a = (a + PI) % (2 * PI); if (a < 0) a += 2 * PI; return a - PI; };
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
// ---------- стъпала ----------
const ftA = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 }, ftB = { ...ftA }, FT = [ftA, ftB], w0_ = { x: 0, z: 0, yaw: 0 }, m0 = { x: 0, z: 0 }, m1 = { x: 0, z: 0 };
const toModel = (o, wx, wz, out) => { const p = o.g.position, a = o.yawS, dx = (wx - p.x) / o.M.scale, dz = (wz - p.z) / o.M.scale; out.x = dx * C(a) - dz * S(a); out.z = dz * C(a) + dx * S(a); };
/** Опора q от фраза ph → точка в осите на модела (стои на едно място в света). */
function spot(o, h, q, ph, ground, out) {
  const D = setOf(h), t = Math.max(0, ph * D.N + q[2]), p = horoPose(h, h.t0 + beatSec(D.H, t) * 1000), s = o.M.scale, ox = q[3] - (h.still ? D.stillAt(t) : 0), oz = q[4], wx = p.x + (ox * C(p.yaw) + oz * S(p.yaw)) * s, wz = p.z + (oz * C(p.yaw) - ox * S(p.yaw)) * s;
  toModel(o, wx, wz, out); out.y = ground ? clamp((ground(wx, wz) - o.g.position.y) / s, -0.25, 0.25) : 0; out.yaw = angd(p.yaw + q[5] * (h.still ? 0.35 : 1) - o.yawS); return out;
}
function footAt(o, h, i, ph, t, amp, ground, out) {
  const { N, PLANT, FLY, stillAt } = setOf(h), P = PLANT[i], n = P.length; let a = -1; for (let j = 0; j < n; j++) if (P[j][0] <= t) a = j;
  let pa = ph; if (a < 0) { a = n - 1; pa = ph - 1; } const A = P[a], off = (pa - ph) * N; spot(o, h, A, pa, ground, m0);
  if (t < A[1] + off) { const u = (t - A[0] - off) / (A[1] - A[0]); out.x = m0.x; out.y = m0.y; out.z = m0.z; out.yaw = m0.yaw; out.pitch = 0.62 * smooth(0.55, 1, u); return; }
  // полет: гладка крива от опората през ключовете до следващата опора
  const b = (a + 1) % n, pb = b ? pa : pa + 1, B = P[b], F = FLY[i][a], t0 = A[1] + off, t1 = B[0] + (pb - ph) * N; spot(o, h, B, pb, ground, m1); const u = clamp((t - t0) / (t1 - t0), 0, 1), still = h.still ? stillAt(t) : 0;
  const m = F.length + 2, T = (j) => j === 0 ? t0 : j === m - 1 ? t1 : F[j - 1][0] + off, G = (j, c) => j === 0 ? c === 1 ? m0.x : c === 2 ? m0.y + 0.03 : c === 3 ? m0.z : 0.62 : j === m - 1 ? c === 1 ? m1.x : c === 2 ? m1.y : c === 3 ? m1.z : -0.05 : c === 1 ? F[j - 1][1] * 1 - still : c === 2 ? m0.y + (F[j - 1][2]) * (0.55 + 0.45 * amp) : F[j - 1][c];
  let j = 0; while (j < m - 2 && T(j + 1) <= t) j++; const h1 = T(j + 1) - T(j), v = clamp((t - T(j)) / h1, 0, 1), v2 = v * v, v3 = v2 * v, tan = (q, c) => q === 0 || q === m - 1 ? 0 : (G(q + 1, c) - G(q - 1, c)) / (T(q + 1) - T(q - 1));
  const val = (c) => (2 * v3 - 3 * v2 + 1) * G(j, c) + (v3 - 2 * v2 + v) * h1 * tan(j, c) + (-2 * v3 + 3 * v2) * G(j + 1, c) + (v3 - v2) * h1 * tan(j + 1, c); out.x = val(1); out.y = Math.max(val(2), Math.min(m0.y, m1.y)); out.z = val(3); out.pitch = val(4); out.yaw = m0.yaw + angd(m1.yaw - m0.yaw) * smooth(0, 1, u);
}
const mids = { x: 0, y: 0, z: 0 };
/** Общата точка, в която се държат slot и slot+1 (еднаква за двамата). up 0..1: ръцете горе; air: колко е подскочил кръгът. */
function grip(h, now, slot, sw, up, air, ground, y) {
  const a = horoPose(h, now, slot), b = horoPose(h, now, slot + 1), ax = a.x + 0.20 * C(a.yaw), az = a.z - 0.20 * S(a.yaw), bx = b.x - 0.20 * C(b.yaw), bz = b.z + 0.20 * S(b.yaw), f = 0.05 + sw + 0.24 * S(PI * clamp(up, 0, 1)) + 0.05 * up, m = (a.yaw + angd(b.yaw - a.yaw) / 2), half = Math.hypot(ax - bx, az - bz) / 2;
  mids.x = (ax + bx) / 2 + S(m) * f; mids.z = (az + bz) / 2 + C(m) * f; const gy = ground ? (ground(a.x, a.z) + ground(b.x, b.z)) / 2 : y, len = Math.sqrt(Math.max(0.03, 0.245 - half * half - f * f)); mids.y = (Math.abs(gy - y) < 0.4 ? gy : y) + 1.36 + air - len * C(PI * clamp(up, 0, 1) * 0.92); return mids;
}
const tp = { x: 0, z: 0 };
/** Позата. w: тегло; now: сървърно време в ms. */
export function horoPoseBody(o, P, dt, w, now) {
  const h = o.hh2, g = o.gait, G = o.ground, sc = o.M.scale; if (!h || !g) return; const { N, BODY, MOOD, THUMP, CALM, stillAt } = setOf(h), { beat: b, k, phrase } = horoBeat(h, now), t = b + k, sd = (o.seed * 7.31) % 1, sd2 = (o.seed * 3.77) % 1, wm = o.M.a?.f ? 0.8 : 1, amp = (0.80 + 0.40 * sd) * wm, w0 = 1 - w;
  // всеки е с малко различен характер: височина на коленете, поклащане, малко закъснение в раменете
  const y0 = BODY(t)[0], y = 0.905 + (y0 - 0.905) * (y0 > 0.96 && t < CALM ? amp : 0.92 + 0.16 * sd), m = MOOD(((t - 0.10 * sd2) + N) % N), tw = m[0] * (h.still ? 0.3 : 1) * (0.85 + 0.3 * sd), fw = m[1] * (0.85 + 0.35 * sd2), up = m[2], sd3 = m[3], T = now / 1000;
  let thump = 0; for (const [at, f] of THUMP) if (t >= at && t < at + 1) thump = f * Math.exp(-(t - at) * 7);
  const jolt = thump * S(T * 74) * 0.020, sh = S(t * PI * 2 + sd * 2) * (0.055 + 0.05 * sd2), sway = S(t * PI) * (0.012 + 0.014 * sd);
  o.hvy = dt > 0 ? clamp((y - (o.hy ?? y)) / dt, -4, 4) * w : 0; o.hy = y;
  for (const i of [0, 1, 2, 3]) { const q = P.q, a = i * 4; q[a] *= w0; q[a + 1] *= w0; q[a + 2] *= w0; q[a + 3] = q[a + 3] * w0 + (q[a + 3] < 0 ? -w : w); const l = Math.hypot(q[a], q[a + 1], q[a + 2], q[a + 3]) || 1; for (let j = 0; j < 4; j++) q[a + j] /= l; }
  P.t[0] = P.t[0] * w0 + w * (sway + jolt - (h.still ? stillAt(t) : 0)); P.t[1] = P.t[1] * w0 + w * (y + jolt * 0.6); P.t[2] = P.t[2] * w0 - w * 0.10 * fw;
  P.addE(0, fw * 0.45 * w, tw * w, (sway * 1.5 + sd3 * 0.6) * w); P.addE(1, fw * 0.35 * w, -tw * 0.30 * w, -sway * 1.4 * w); P.addE(2, (fw * 0.20 - 0.03) * w, (-tw * 0.44 + sh * 0.9) * w, (sh * 0.75 - sd3 * 0.5) * w);
  const yell = o.hYell > now - 700 ? 1 : 0; P.addE(3, (-fw * 0.72 - 0.06 + 0.10 * C(t * PI * 2) * (0.6 + sd) - 0.22 * clamp(up, 0, 1) - 0.12 * yell) * w, (-tw * 0.06 + 0.24 * S(T * 0.9 + sd * 9)) * w, (0.10 * S(t * PI + sd * 3) - sh * 0.5) * w);
  // раменете подскачат с тропота и с ръцете
  for (const [i, s] of [[4, 1], [8, -1]]) P.t[i * 3 + 1] += w * (0.012 * S(t * PI * 2 + (s > 0 ? 0 : 1.6)) + 0.03 * clamp(up, 0, 1) - 0.02 * thump);
  const ft = Math.max(0, t - 0.05 * sd2), lg = o.M?.a, a2 = (0.85 + 0.3 * sd) * (lg && (lg.f || lg.torso?.style === 'robe') ? 0.1 : 1); /* дългата пола държи коляното по-ниско */ footAt(o, h, 0, phrase, ft, a2 * wm, G, ftA); footAt(o, h, 1, phrase, ft, a2 * wm, G, ftB); legsTo(o, g, P, dt, w, FT);
  // ръце
  P.solve(0, 12); const sw = 0.17 * S(t * PI) * (1 - clamp(up, 0, 1)), air = Math.max(0, y0 - 0.95) * 0.95 - Math.max(0, 0.86 - y0) * 0.6, py = o.g.position.y, H = (i) => { const q = grip(h, now, i, sw, up, air, G, py); toModel(o, q.x, q.z, tp); return (q.y - py) / sc; };
  const nl = o.hNl = damp(o.hNl ?? 0, o.hasL ? 1 : 0, 6, dt), nr = o.hNr = damp(o.hNr ?? 0, o.hasR ? 1 : 0, 6, dt), lo = 1 - 2 * clamp(up, 0, 1);
  if (nl > 0.01) { const y1 = H(h.slot); armTo(P, 0, tp.x, y1, tp.z, 0.35, -0.6, -0.9 + 0.4 * up, w * nl); }
  if (nl < 0.99) { const u2 = clamp(up, 0, 1); armTo(P, 0, P.w[12] + lerp(0.225, 0.40, u2), P.w[13] + lerp(0.085, 0.82, u2), 0.045 + 0.06 * u2, 1, 0.05, -0.75 * lo - 0.2, w * (1 - nl)); } // последният: ръка на кръста, на скока горе
  if (nr > 0.01) { const y1 = H(h.slot - 1); armTo(P, 1, tp.x, y1, tp.z, -0.35, -0.6, -0.9 + 0.4 * up, w * nr); }
  if (nr < 0.99) { const wild = o.hWild = damp(o.hWild ?? 0, phrase % 2, 5, dt), a = t * PI * (wild > 0.5 ? 2 : 1), r = 0.07 + 0.13 * wild; armTo(P, 1, P.w[2 * 16 + 12] - 0.40 + 0.10 * wild + r * C(a), P.w[13] + 0.74 + 0.10 * wild + (0.05 + 0.03 * wild) * S(a * (wild > 0.5 ? 1 : 2)) - 0.05 * (1 - y0), 0.16 + r * S(a), -0.9, -0.6, -0.2, w * (1 - nr)); }
  const hid = Math.max(0.001, 1 - smooth(0.15, 0.6, w)); P.s[7] = P.s[11] = hid; o.hHid = true;
}

/** Общата грижа за хорото: кой с кого е хванат, къде е тялото, кърпите. */
export function createHoro({ scene, ents, vfx, say }) {
  const glow = createGlow(scene), rings = new Map(), cloths = new Map(), v = new THREE.Vector3(); let any = false;
  const key = (h) => h.x.toFixed(2) + '/' + h.z.toFixed(2) + '/' + h.t0;
  /** Прах от тропота и „И-ху!“ на всяка втора фраза. */
  function stamp(o, h, now, ground) {
    const { N, HITS, YELL } = setOf(h), { beat, k, phrase } = horoBeat(h, now), T = phrase * N + beat + k, L = o.hT; o.hT = T; if (L == null || T - L > 2 || T <= L) return;
    for (const [at, f, i] of HITS) { const x = phrase * N + at; if (L >= x || T < x) continue; const s = i ? -0.11 : 0.11, a = o.yawS, p = o.g.position, X = p.x + s * C(a) + 0.12 * S(a), Z = p.z - s * S(a) + 0.12 * C(a), Y = ground?.(X, Z) ?? p.y; if (f < 0.5) { if (o.dist < 14) vfx?.emit(X, Y + 0.05, Z, (Math.random() - 0.5) * 0.5, 0.35, (Math.random() - 0.5) * 0.5, vfx.SP.smoke, '#b09a78', 0.14, 0.5, 0.45, { add: 0, a: 0.32 }); } else if (vfx) for (let q = 0, m = o.dist < 14 ? 7 : 3; q < m; q++) { const e = q / m * 6.28 + Math.random(), r = (0.9 + Math.random() * 0.8) * f; vfx.emit(X + S(e) * 0.08, Y + 0.05, Z + C(e) * 0.08, S(e) * r, 0.25 + Math.random() * 0.5, C(e) * r, vfx.SP.smoke, '#b39c78', 0.18, 0.55 * f, 0.5 + Math.random() * 0.25, { add: 0, a: 0.42, drag: 3.2, g: 0.6 }); } }
    if (phrase % 2 && L < phrase * N + YELL && T >= phrase * N + YELL) { const n = Math.max(1, h.n || 1); if (h.slot === (phrase * 7 + (phrase >> 1)) % n || n === 1) { o.hYell = now; say?.(o, 'yell'); } }
  }
  return {
    /** В началото на кадъра, преди движението. */
    begin(dt, now, selfId, ground) {
      any = false; for (const r of rings.values()) r.length = 0;
      for (const o of ents.values()) {
        const h = o.anim === 'dance' && o.M?.type === 'human' && !o.mounted && !(o.deadT > 0) ? o.e.horo : null; if (!h) { o.hvy = 0; o.hT = null; if (o.hw) { o.hw = Math.max(0, o.hw - dt * 3.2); if (!o.hw) { o.hh2 = null; o.hNl = o.hNr = 0; } else any = true; } continue; }
        any = true; if (o.hv !== h.ver) { o.hv = h.ver; if (o.hs) o.hs = 0.12; } o.hh2 = h; const q = horoPose(h, now), p = o.g.position; if (o.id !== selfId && !h.still) { const dx = q.x - p.x, dz = q.z - p.z; if (dx * dx + dz * dz < 0.64) { const e = o.hs = Math.min(1, (o.hs || 0) + dt * 2.5); p.x += dx * e; p.z += dz * e; if (e > 0.99) { const y = ground?.(q.x, q.z); if (Math.abs(y - p.y) < 0.6) p.y = damp(p.y, y, 18, dt); } } else o.hs = 0; }
        const near = h.still || (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 0.5; o.hw = clamp((o.hw || 0) + (near ? dt * 2.2 : -dt * 3), 0, 1); o.yaw = q.yaw; if (o.hw > 0) o.yawS += angd(q.yaw - o.yawS) * Math.min(1, dt * 10 + o.hw * o.hw);
        if (!h.still && o.hw > 0.2) { const K = key(h); let r = rings.get(K); if (!r) rings.set(K, r = []); r[h.slot] = o; }
        if (o.hw > 0.6 && o.dist < 32) stamp(o, h, now, ground); else o.hT = null;
      }
      if (!any) return; for (const [K, r] of rings) { if (!r.length) { rings.delete(K); continue; } for (let i = 0; i < r.length; i++) if (r[i]) { r[i].hasR = i > 0 && !!r[i - 1]; r[i].hasL = !!r[i + 1]; } }
      for (const o of ents.values()) if (o.hw && o.hh2?.still) o.hasL = o.hasR = false;
    },
    /** След позите: кърпата в ръката на водача. */
    end(dt, now) {
      glow.update(dt, now, rings);
      if (!any && !cloths.size) return; let n = 0; for (const o of ents.values()) { if (!o.hw || o.hw < 0.35 || !o.h || o.hasR || o.dist > 45 || n >= 4 || o.hh2.slot > 0 && !o.hh2.still) continue; n++; let c = cloths.get(o.id); if (!c) cloths.set(o.id, c = kerchief(scene)); c.used = 1; o.h.pose.point(10, -0.10, -0.03, 0.02, v); v.multiplyScalar(o.M.scale).add(o.h.mesh.position); const a = o.yawS, x = v.x * C(a) + v.z * S(a), z = v.z * C(a) - v.x * S(a); v.set(x, v.y, z).add(o.g.position); c.update(dt, v, 1); }
      for (const [id, c] of cloths) { if (!c.used) { c.dispose(); cloths.delete(id); } c.used = 0; }
    },
    get rings() { return rings; },
  };
}

// ---------- живият кръг ----------
/** Светещ купол над хорото: колкото по-силен е кръгът, толкова по-ярък; на всеки тропот по него минава вълна. */
function createGlow(scene) {
  const geo = new THREE.SphereGeometry(1, 40, 14, 0, PI * 2, 0, PI / 2), all = new Map();
  const make = () => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uT: { value: 0 }, uB: { value: 9 } },
    vertexShader: 'varying vec3 vP;varying float vF;void main(){vP=position;vec4 q=modelViewMatrix*vec4(position,1.);vF=1.-abs(dot(normalize(normalMatrix*normal),normalize(-q.xyz)));gl_Position=projectionMatrix*q;}',
    fragmentShader: 'uniform float uA,uT,uB;varying vec3 vP;varying float vF;void main(){float a=atan(vP.x,vP.z);float w=.5+.5*sin(a*12.+uT*.7+vP.y*9.)*sin(a*5.-uT*.5);float low=pow(1.-clamp(vP.y,0.,1.),5.);float wave=smoothstep(.10,0.,abs(vP.y-uB*.9))*max(0.,1.-uB);float k=(low*(.35+.45*w)+pow(vF,3.)*.10+wave*.28)*uA;gl_FragColor=vec4(mix(vec3(1.,.45,.12),vec3(1.,.86,.45),w)*k,1.);}' })); m.frustumCulled = false; m.renderOrder = 13; scene.add(m); return { m, a: 0 }; };
  return { update(dt, now, rings) {
    for (const g of all.values()) g.want = 0;
    for (const [K, r] of rings) { const o = r.find(Boolean), p = o?.e.hpow || 0; if (!p) continue; let g = all.get(K); if (!g) { if (all.size > 3) continue; all.set(K, g = make()); } const h = o.hh2; if (!h) continue; g.want = 0.35 + 0.65 * p / KRAG_MAX; g.h = h; const R = h.r + KRAG_REACH; g.m.position.set(h.x, o.g.position.y - 0.6, h.z); g.m.scale.set(R, R * 0.55, R); }
    for (const [K, g] of all) { g.a = damp(g.a, g.want, 2.5, dt); if (!g.want && g.a < 0.01) { scene.remove(g.m); g.m.material.dispose(); all.delete(K); continue; } const u = g.m.material.uniforms, { off } = nearHit(g.h, now); u.uA.value = g.a; u.uT.value = (now % 1e6) / 1000; u.uB.value = off >= 0 ? off / 900 : 9; }
  } };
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
