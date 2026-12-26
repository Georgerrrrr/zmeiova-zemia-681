/**
 * Умения на героите: всяко id има собствена хореография и собствен ефект (таблицата е в ability-book.js).
 * Тук са изпълнението и общите похвати. Непознато умение връща false и entities.js ползва общия ефект.
 */
import * as THREE from 'three';
import { clips } from './models-rig.js';
import { lerp, smooth } from './models-geo.js';
import { ABILITIES } from '../../../shared/data/abilities.js';
import { bake, gripOf } from './ability-pose.js';
import { createPrims, RB } from './ability-prims.js';
import { BOOK } from './ability-book.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, R = Math.random, V = THREE.Vector3;
/** Клипът на умението за този хват; пече се при първа употреба (под милисекунда-две). */
export function abClip(id, a) { const sp = BOOK[id]; if (!sp || !clips.idle) return null; const g = gripOf(a), n = id + '|' + g; return clips[n] || bake(n, sp, g); }
export const hasAb = (id) => !!BOOK[id];

export function createAbilityFx({ scene, vfx, heightAt, quality, ents, wpt, now, after, shake, self }) {
  const F = createPrims({ scene, vfx, heightAt, quality }), { rib, prop, decal, E, SP, many } = F, runs = [], _a = new V(), _b = new V(), _d = new V(); let warmed = false;
  const run = (dur, f, end) => runs.push({ t: 0, dur, f, end });
  // ---------- похвати ----------
  const H = {
    F, SP, RB, R, S, C, TAU, lerp, smooth, V, rib, prop, decal, bolt: F.bolt, E, many, run,
    /** Прах, който се разбягва по земята. */
    dust(x, y, z, n = 8, r = 1, col = '#a8967a', s = 1) { many(n, () => { const a = R() * TAU, v = r * (1 + R() * 1.6); E(x + S(a) * 0.25 * r, y + 0.12, z + C(a) * 0.25 * r, S(a) * v, 0.3 + R() * 0.7, C(a) * v, SP.smoke, col, 0.3 * s, 1.15 * s, 0.6 + R() * 0.4, { add: 0, drag: 2.4, a: 0.42 }); }); },
    /** Искри в конус по посока (dx,dz). */
    sparks(p, n, col, k = 1, dx = 0, dz = 0, up = 1) { many(n, () => { const a = R() * TAU, v = (1 + R() * 3.2) * k; E(p.x, p.y, p.z, S(a) * v + dx * 2.5 * k, (R() * 2.6 - 0.3) * k * up, C(a) * v + dz * 2.5 * k, SP.streak, col, (0.07 + R() * 0.10) * k, 0.02, 0.2 + R() * 0.28, { g: 8, drag: 1, add: 1 }); }); },
    chips(p, n, col, k = 1, up = 1) { many(n, () => { const a = R() * TAU, v = (0.8 + R() * 2.6) * k; E(p.x, p.y, p.z, S(a) * v, (1.4 + R() * 2.8) * k * up, C(a) * v, SP.rock, col, 0.06 + R() * 0.10 * k, 0.05, 0.5 + R() * 0.35, { g: 10, add: 0, spin: 8 }); }); },
    flash(p, col, s = 1, a = 0.7) { E(p.x, p.y, p.z, 0, 0, 0, SP.glow, col, s * 0.55, s, 0.16, { spin: 0, a: a * 0.7, add: 1 }); },
    puff(p, n, col, s = 1, v = 1, a = 0.5, up = 0.5) { many(n, () => { const q = R() * TAU, w = v * (0.3 + R()); E(p.x + S(q) * 0.15 * s, p.y + (R() - 0.5) * 0.3 * s, p.z + C(q) * 0.15 * s, S(q) * w, up * (0.4 + R()), C(q) * w, SP.smoke, col, 0.35 * s, (1 + R() * 0.5) * s, 0.7 + R() * 0.5, { add: 0, drag: 2, a }); }); },
    /** Прашинки, които се стичат към точка. get(v) */
    gather(get, n, col, r, sp = SP.glow, s = 0.12, add = 1) { many(n, () => { get(_a); const a = R() * TAU, b = Math.acos(R() * 1.6 - 0.6), q = r * (0.6 + 0.5 * R()), x = S(a) * S(b) * q, y = C(b) * q, z = C(a) * S(b) * q, T = 0.28 + R() * 0.22; E(_a.x + x, _a.y + y, _a.z + z, -x / T * 0.92, -y / T * 0.92, -z / T * 0.92, sp, col, s * (0.7 + R() * 0.8), s * 0.35, T, { add, a: 0.9 }); }); },
    /** Издигащи се светлинки около точка на земята. */
    motes(x, y, z, r, n, col, sp = SP.star, s = 0.16, up = 1.1, add = 1) { many(n, () => { const a = R() * TAU, q = r * Math.sqrt(R()); E(x + S(a) * q, y + 0.1 + R() * 0.5, z + C(a) * q, S(a + 1.5) * 0.3, up * (0.5 + R()), C(a + 1.5) * 0.3, sp, col, s * (0.6 + R() * 0.8), 0.03, 0.8 + R() * 0.6, { add, drag: 0.6, a: 0.9 }); }); },
    /** Спираловидна лента около точка: get(v) основа, r(s,u) радиус, h височина. */
    helix(get, col, o) { const n = o.n || 2; for (let i = 0; i < n; i++) rib({ col: Array.isArray(col) ? col[i % col.length] : col, w: o.w || 0.12, dur: o.dur || 0.9, a: o.a ?? 0.85, style: o.style ?? RB.soft, flat: o.flat, band: !o.flat && (o.band ?? o.w > 0.12), delay: (o.delay || 0) + (o.gap || 0) * i, fout: o.fout ?? 0.4, end: 0.3, fn: (s, u, t, v) => { get(v); const f = o.phase ? o.phase(u) : u, a = (o.a0 || 0) + i / n * TAU + (s * (o.turns || 1) + f * (o.spin ?? 1.2)) * TAU * (o.dir || 1), r = typeof o.r === 'function' ? o.r(s, u) : o.r || 0.7; v.x += S(a) * r; v.z += C(a) * r; v.y += typeof o.h === 'function' ? o.h(s, u) : (o.y || 0) + s * (o.h ?? 1.9); } }); },
    /** Равна дъга пред героя: следа, която се вижда отгоре. */
    arc(x, y, z, yaw, r, from, to, col, o = {}) { const w = o.w || 0.4; rib({ col, w, flat: true, dur: o.dur || 0.32, a: o.a ?? 0.8, style: o.style ?? RB.wind, delay: o.delay || 0, end: 0.35, fin: 0.05, fout: 0.6, fn: (s, u, t, v) => { const g = smooth(0, 0.55, u), a = yaw + lerp(from, lerp(from, to, g), s * 0.999 + 0.001), rr = r * (0.92 + 0.12 * u); v.set(x + S(a) * rr, y + (o.tilt || 0) * lerp(-1, 1, s) + (o.lift || 0) * u, z + C(a) * rr); } }); },
    /** Разширяващ се отвесен или наклонен обръч от светлина. */
    hoop(x, y, z, r0, r1, col, o = {}) { for (let i = 0; i < 2; i++) rib({ col, w: o.w || 0.14, dur: o.dur || 0.5, a: o.a ?? 0.7, style: o.style ?? RB.soft, delay: o.delay || 0, end: 0, fin: 0.05, fout: 0.7, tp: (s, u) => 1 - 0.7 * u, fn: (s, u, t, v) => { const a = (i + s) * Math.PI + (o.rot || 0) * u, r = lerp(r0, r1, 1 - (1 - u) ** 2); if (o.yaw != null) { const h = S(a) * r; v.set(x + C(o.yaw) * h, y + C(a) * r, z - S(o.yaw) * h); } else v.set(x + S(a) * r, y + (o.lift || 0) * u + (o.wob || 0) * S(a * 5 + t * 14), z + C(a) * r); } }); },
  };
  const ctx = (o, T, e, a, w) => {
    const p = o.g.position, tp = T?.g.position, X = w?.X ?? tp?.x ?? p.x, Y = w?.Y ?? tp?.y ?? p.y, Z = w?.Z ?? tp?.z ?? p.z, yaw = w?.yaw ?? o.yaw, k = o.M.scale;
    const c = { o, T, a, e, k, x: p.x, y: p.y, z: p.z, X, Y, Z, yaw, dx: S(yaw), dz: C(yaw), col: a.color, area: a.area?.radius || 5, travel: (e?.travel || 0) / 1000, me: o.id === self(), wp: o.M.a?.weapon,
      ok: () => ents.has(o.id) && o.h && o.anim !== 'dead', at: (s, f) => after(Math.max(0, s), () => { if (ents.has(o.id) && o.h) f(); }),
      run: (d, f, end) => run(d, (u, t, dt) => c.ok() && f(u, t, dt), end), feet: (v) => v.copy(o.g.position), bone: (i, x, y, z) => (v) => wpt(o, i, x, y, z, v), pt: (i, x, y, z, v) => wpt(o, i, x, y, z, v),
      /** Върхът на оръжието, без оръжие: дланта. */
      tip: (v) => wpt(o, 11, 0, 0, c.wp ? { staff: 0.82, sword: 0.85, axe: c.wp.big ? 0.72 : 0.38, mace: 0.48, club: 0.58, dagger: 0.32, spear: 1.15 }[c.wp.kind] || 0.4 : 0.08, v), palm: (v) => wpt(o, 6, 0.10, -0.03, 0.02, v), handR: (v) => wpt(o, 10, -0.10, -0.03, 0.02, v), mouth: (v) => wpt(o, 3, 0, 0.05, 0.16, v), heart: (v) => wpt(o, 2, 0, 0.06, 0.16, v),
      chestT: (v) => { if (T && ents.has(T.id) && T.M) { const q = T.g.position; return v.set(q.x, q.y + T.M.h * 0.55 * T.M.scale, q.z); } return v.set(X, Y + 1, Z); }, feetT: (v) => T && ents.has(T.id) && T.g ? v.copy(T.g.position) : v.set(X, Y, Z), sizeT: T?.M ? Math.min(2.4, Math.max(0.8, T.M.h * T.M.scale / 1.9)) : 1, shake: (s) => { if (c.me || T && T.id === self()) shake(s); } }; return c;
  };
  /** Снаряд от ръка до целта. step(p, d, u, dt) рисува, prop: твърда фигура по пътя, end(p) при удара. */
  H.fly = (c, from, o) => { const A = new V(), B = new V(), p = new V(), q = new V(), d = new V(), T = Math.max(0.06, c.travel - c.rel); c.at(c.rel, () => { from(A); c.chestT(B); q.copy(A); p.copy(A); d.subVectors(B, A).normalize(); const put = (f) => { f.x = p.x; f.y = p.y; f.z = p.z; f.ry = Math.atan2(d.x, d.z); f.rx = -Math.asin(Math.max(-1, Math.min(1, d.y))); }, arch = o.arch ?? 0.3; run(T, (u, t, dt) => { c.chestT(B); if (o.low) B.y -= o.low * c.sizeT; q.copy(p); p.lerpVectors(A, B, u); p.y += S(u * Math.PI) * arch; if (o.side) { const w = S(u * Math.PI) * o.side; p.x += C(c.yaw) * w; p.z -= S(c.yaw) * w; } if (q.distanceToSquared(p) > 1e-7) d.subVectors(p, q).normalize(); o.step?.(p, d, u, dt, q); }, () => o.end?.(p, d)); if (o.prop) prop(o.prop, { dur: T, fin: 0.02, fout: 0.01, s: o.s || 1, ghost: o.ghost, col: o.col, x: A.x, y: A.y, z: A.z, fn: (f, u, t) => { put(f); if (o.roll) f.rz = t * o.roll; } }); if (o.tail) rib({ hist: 1, col: o.tail, w: o.tw || 0.12, a: o.ta ?? 0.7, style: o.ts ?? RB.soft, dur: T + 0.22, live: T / (T + 0.22), fin: 0.01, fout: 0.25, fn: (s, u, t, v) => v.copy(p) }); }); };
  Object.assign(H, { _a, _b, _d });

  // ---------- изпълнение ----------
  const snap = (o) => { if (o.prev && o.t - o.prevT < 0.12) { (o.snap ||= new Float32Array(83)).set(o.prev); o.snapW = 1; } };
  return {
    F, H,
    /** Начало на заклинание: движението върви с времето за каст. */
    castStart(o, id, dur, tgt) { const c = o.M?.type === 'human' && abClip(id, o.M.a); o.abC = null; if (!c || !c.cast) return false; snap(o); const a = ABILITIES[id]; o.abC = { id, c, t: 0, dur: Math.max(0.2, dur), x: ctx(o, ents.get(tgt), null, a, null), sp: BOOK[id], n: 0 }; o.act = null; return true; },
    castStop(o) { if (o.abC) { snap(o); o.abC = null; } },
    cast(o, T, e, a, w) {
      const sp = BOOK[e.ability], c = sp && o.M.type === 'human' && o.h && abClip(e.ability, o.M.a); if (!c) return false; const x = ctx(o, T, e, a, w), dash = e.dash ? e.dash.ms / 1000 : 0, base = c.rel - c.cast; let rel = base; if (x.travel) rel = Math.min(base, x.travel * 0.4); if (dash) rel = dash; x.rel = rel; x.dash = dash;
      snap(o); o.abC = null; o.act = { c, t: c.cast, rate: base > 0.01 ? base / Math.max(0.02, rel) : 1, relT: c.rel, atk: true, ab: true, full: !!sp.full, fin: 0.07, fout: sp.fout || 0.26, col: sp.tr || a.color, k: x.wp?.big ? 'big' : x.wp?.dual || gripOf(o.M.a) === 'd' ? 'dual' : o.M.a.kind, ta: sp.ta ?? 0.9 };
      o.hitAt = now() + (x.travel ? 0 : rel); o.abHit = x.travel ? null : e.ability; if (o.dist < 70) sp.fx?.(x, H); return true;
    },
    update(dt) {
      if (!warmed && clips.idle) { warmed = true; F.warm(); }
      for (const o of ents.values()) { const q = o.abC; if (!q) continue; if (!o.cast) { o.abC = null; continue; } q.t += dt; if (o.dist < 50 && q.sp.ct && o.h && o.anim !== 'dead') { q.x.x = o.g.position.x; q.x.y = o.g.position.y; q.x.z = o.g.position.z; q.x.first = !q.n++; q.sp.ct(q.x, H, Math.min(1, q.t / q.dur), dt, q.t); } }
      for (let i = runs.length - 1; i >= 0; i--) { const r = runs[i]; r.t += dt; const u = Math.min(1, r.t / r.dur); r.f(u, r.t, dt); if (u >= 1) { runs.splice(i, 1); r.end?.(); } } F.update(dt);
    },
    setQuality: F.setQuality, get live() { return { ...F.live, runs: runs.length }; } };
}
