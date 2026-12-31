// Ездата при играча: клавиши, мишка и палец → вход за letiStep, предвиждане, камера. Числата за усещането са в shared/letene.js.
import { LETI, letiStep, namestiKaca, novo, wrap } from '../../../shared/letene.js';
import { vyatar } from '../../../shared/vyatar.js';
import { doKraya, prechki } from '../../../shared/prechki.js';
import { boundaryDist, heightAt, isWalkable, waterAt } from '../../../shared/world.js';
import { MOBS } from '../../../shared/data/mobs.js';
import { groundAt, step } from './physics.js';

/** Обичайният лек наклон на камерата е „право напред“; около него има малко място, в което височината се пази. */
const REST = 0.28, DEAD = 0.07, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = (k, dt) => 1 - Math.exp(-k * dt);
/** Погледът на камерата → нос нагоре или надолу. */
export const pogled = (pitch) => { const d = REST - pitch; return clamp(Math.sign(d) * Math.max(0, Math.abs(d) - DEAD) * 1.12, -LETI.kachi, LETI.kachi); };

export function createEzda({ state, input, cam, body, ents, net, bus, now, srvNow }) {
  let s = null, sent = 0, scene = 0, kam = null, wantOff = false, looked = -1e9, wake = 0; const off = { x: 0, y: 0, z: 0 }, lag = { x: 0, y: 0, z: 0 };
  const me = () => state.me, calm = () => !!state.settings.calmCam;
  const n = { x: 0, z: 0 }, hits = (x, z, y, m) => prechki(x, z, 7, y, state.nodesDown).some((o) => o.y0 < y + 5 && doKraya(o, x, Math.max(y, o.y0), z, n) < m);
  /** Където ще кацаме, няма враг наблизо. */
  const quiet = () => { const foes = [...state.ents.values()].filter((e) => e.kind === 'mob' && !e.dead && !e.escort && e.owner == null && MOBS[e.mob]?.behavior === 'hostile'); return (x, z) => !foes.some((e) => Math.hypot(e.x - x, e.z - z) < 24); };
  const env = {
    ground: heightAt, water: waterAt, prechki: (x, z, r, y) => prechki(x, z, r, y, state.nodesDown), edge: boundaryDist, wind: (x, y, z) => { const w = vyatar(x, y, z, srvNow()); env.kind = w.kind; return w; }, wake: 0, kind: null, kaca: (x, z) => isWalkable(x, z) && !hits(x, z, heightAt(x, z) + 0.5, 1.6), // не в дърво, стена или покрив
    hodi(q, vx, vz, dt) { const up = q.up; body.x = q.x; body.y = q.y; body.z = q.z; body.vy = up; body.grounded = up <= 0 && q.y <= groundAt(q.x, q.z, q.y) + 0.06; body.lift = 0; body.under = false; step(body, vx, vz, dt); q.x = body.x; q.y = body.y; q.z = body.z; q.up = body.grounded || body.swimming ? 0 : body.vy; },
  };

  const place = () => { const q = quiet(), wide = (x, z) => q(x, z) && !hits(x, z, heightAt(x, z) + 0.5, 3.2); return namestiKaca(env, s.x, s.z, 90, wide) || namestiKaca(env, s.x, s.z, 140, q) || namestiKaca(env, s.x, s.z); };
  function begin() {
    const p = state.pos; s = novo(p.x, p.y, p.z, p.yaw); s.was = !!(input.on('jump') || input.held.jump); scene = 0; kam = null; wantOff = false; wake = 0; Object.assign(off, { x: 0, y: 0, z: 0 }); Object.assign(lag, off);
    state.ezda = { s, takt: 0, kind: null, first: false }; bus.emit('ezda', { on: true });
  }
  function end() { s = null; state.ezda = null; Object.assign(body, { vx: 0, vz: 0, vy: 0, ax: 0, az: 0, grounded: false, swimming: false, under: false }); bus.emit('ezda', { on: false }); }
  bus.on('ev:scena', (e) => { if (e.id === 'yazda_parva') scene = now() + 14e3; });
  bus.on('yazdaIzlita', (p) => { if (!s) begin(); scene = 0; if (!me()?.yz) return; Object.assign(s, novo(p.x, p.y, p.z, p.yaw, 'air'), { sp: p.sp, pitch: p.pitch, g: p.pitch, up: 3 }); cam.yaw = p.yaw; cam.pitch = REST; });
  bus.on('yazdaParvaKraj', () => { scene = 0; });
  bus.on('reset', () => { if (s) end(); });

  function keys(dt, typing) {
    const a = typing ? { x: 0, y: 0, turn: 0, free: false } : input.axis(), on = (k) => !typing && (input.on(k) || !!input.held[k]), ctrl = !typing && (input.down('ControlLeft') || input.down('ControlRight')), steer = input.steering();
    const side = clamp(a.free ? a.x * 1.1 : a.turn + a.x, -1, 1), f = Math.max(0, a.y), b = Math.max(0, -a.y), mouse = steer || input.dragging();
    // A/D и палецът водят змея, а камерата върви с него; мишката води камерата, а змеят върви с нея
    if (Math.abs(side) > 0.05 && !steer) cam.yaw += s.yr * dt + wrap(s.yaw - cam.yaw) * ease(2.2, dt);
    else if (!mouse && now() - looked > 2200 && f < 0.05 && !b) { cam.yaw += wrap(s.yaw - cam.yaw) * ease(1.1, dt); if (s.mode !== 'ground') cam.pitch += (REST - cam.pitch) * ease(0.5, dt); }
    return { f, b, r: Math.max(0, side), l: Math.max(0, -side), up: on('jump') ? 1 : 0, dive: on('sprint') ? 1 : 0, down: on('spusk') || ctrl ? 1 : 0, yaw: Math.abs(side) > 0.05 && !steer ? s.yaw : cam.yaw, pitch: pogled(cam.pitch), vodi: steer };
  }
  /** Близо зад друг змей: 0..1. */
  function wakeOf() { let k = 0; for (const e of state.ents.values()) if (e.yz === 2) { const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = Math.hypot(dx, dy, dz); if (d < 4 || d > 30) continue; const fw = (dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw)) / d; if (fw > 0.75 && Math.cos((e.yaw || 0) - s.yaw) > 0.6) k = Math.max(k, Math.min(1, (30 - d) / 14)); } return k; }

  const api = {
    /** Сървърът познава ездата и змеят е пораснал. */
    can: () => me()?.yz !== undefined && (me().zmeyche?.stage ?? 0) >= LETI.etap,
    get on() { return !!me()?.yz && !me().dead; }, get air() { return !!s && s.mode !== 'ground' || me()?.yz === 2; }, get s() { return s; },
    toggle() { if (me()?.yz) return api.off(); if (api.can() && !me().dead) net.send({ t: 'yazdi', op: 'kachi' }); },
    /** X: на земята слиза; високо змеят сам намира равно място. */
    off() { if (!s) return; if (s.mode === 'ground') return net.send({ t: 'yazdi', op: 'slez' }); wantOff = true; net.send({ t: 'yazdi', op: 'slez' }); kam = place(); },
    look() { looked = now(); },
    correct(m) { if (!s) return false; const d = Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z); if (d < 60) { off.x += s.x - m.x; off.y += s.y - m.y; off.z += s.z - m.z; } else Object.assign(off, { x: 0, y: 0, z: 0 }); s.x = m.x; s.y = m.y; s.z = m.z; if (d < 60 && s.sp > 0) s.sp *= 0.9; return true; },
    /** → true: този кадър е на ездата. */
    update(dt, typing) {
      if (!api.on) { if (s) end(); return false; } if (!s) begin(); const m = me(), p = state.pos;
      if (scene > now()) { state.ezda.first = true; return true; } state.ezda.first = false;
      let i = keys(dt, typing); if (m.kaca) { const left = (m.kaca - srvNow()) / 1000; i = wantOff && kam ? { yaw: s.yaw, kam } : { yaw: s.yaw, land: Math.max(0.1, wantOff ? 6 : left) }; }
      wake += (wakeOf() - wake) * ease(1.5, dt); env.wake = wake; const was = s.mode; letiStep(s, i, env, dt);
      if (s.mode === 'ground' && was !== 'ground') { bus.emit('ezdaKaca', { x: s.x, y: s.y, z: s.z }); if (wantOff) { flush(now()); net.send({ t: 'yazdi', op: 'slez' }); } } if (s.mode === 'air' && was === 'ground') bus.emit('ezdaIzlita', {});
      const k = ease(7, dt); off.x -= off.x * k; off.y -= off.y * k; off.z -= off.z * k;
      Object.assign(p, { x: s.x + off.x, y: s.y + off.y, z: s.z + off.z, yaw: s.yaw }); Object.assign(body, { x: s.x, y: s.y, z: s.z, vx: 0, vz: 0, vy: 0, ax: 0, az: 0, grounded: s.mode === 'ground', swimming: false, under: false, lift: 0 });
      state.ezda.takt = s.takt; state.ezda.kind = s.mode === 'ground' ? null : env.kind; ents.ezda?.leti(m.id, { mode: s.mode, sp: Math.abs(s.sp), pitch: s.pitch, roll: s.roll, flap: s.sila, faza: s.flap, kr: s.kr, dive: s.kr === 2 && s.mode === 'air' });
      ents.setTransform(m.id, p.x, p.y, p.z, p.yaw, 'ride', Math.abs(s.sp), 0); if (now() - sent > 66) flush(now()); return true;
    },
    /** Камерата: колко назад, колко нагоре, изоставане, поле и наклон. */
    camera(dt) {
      if (!s) return null; const air = s.mode !== 'ground', v = Math.hypot(s.vx, s.vy, s.vz), fast = clamp((v - 18) / 20, 0, 1), k = ease(4, dt); lag.x += (clamp(s.vx, -45, 45) * 0.055 - lag.x) * k; lag.y += (clamp(s.vy, -30, 30) * 0.05 - lag.y) * k; lag.z += (clamp(s.vz, -45, 45) * 0.055 - lag.z) * k;
      return { dist: Math.max(cam.want, air ? 10.5 : 8.5) + (air ? 1 : 0) + fast * 3, h: 2.6, lag, fov: air && !calm() ? fast * 12 : 0, roll: air && !calm() ? -s.roll * 0.22 : 0 };
    },
  };
  function flush(t) { sent = t; const r = (v) => Math.round(v * 100) / 100; net.send({ t: 'move', x: r(s.x), y: r(s.y), z: r(s.z), yaw: r(s.yaw), anim: 'ride', yz: s.mode === 'ground' ? 1 : 2, nk: [r(s.pitch), r(s.roll), s.kr] }); }
  return api;
}
