// Строеж: къде застава новата част спрямо вече построените (решетка 2 м).
import { heightAt, inSafeZone, waterAt } from '../../shared/world.js';
import { PIECES } from '../../shared/data/pieces.js';
import { BUILD_RANGE } from '../../shared/constants.js';
import { state } from './state.js';
import { groundAt, toWorld } from './physics.js';

const WALL = new Set(['wall', 'halfwall', 'doorway', 'window', 'fence', 'gate']), FLAT = new Set(['floor', 'roof', 'stairs']);
const Q = Math.PI / 2;

/** Точката, към която гледа камерата, до BUILD_RANGE от играча. */
function aim(camera, dir) {
  const o = camera.position, p = state.pos; let best = null;
  for (let t = 1; t < 40; t += 0.25) {
    const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t, d = Math.hypot(x - p.x, z - p.z);
    if (d < BUILD_RANGE - 1 && d > 0.8) best = { x, y, z };
    if (y <= heightAt(x, z)) { if (d < BUILD_RANGE - 1) return { x, y: heightAt(x, z), z }; break; }
  }
  return best || { x: p.x + Math.sin(p.yaw) * 4, y: p.y + 1, z: p.z + Math.cos(p.yaw) * 4 };
}
function candidates(s, def, piece) {
  const out = [], add = (x, y, z, r = 0) => { const w = toWorld(x, z, s); out.push({ x: w.x, y: s.y + y, z: w.z, rot: s.rot + r }); };
  const a = WALL.has(def.shape), b = WALL.has(piece.shape), h = def.size[1];
  if (FLAT.has(def.shape) && FLAT.has(piece.shape)) {
    const up = def.shape === 'stairs' ? h : 0;
    for (const [x, z] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) add(x, up && z < 0 ? up : 0, z, piece.shape === 'floor' ? 0 : state.buildRot * Q);
    if (piece.shape === 'stairs') add(0, 0, 0, state.buildRot * Q);
    if (def.shape === 'roof' && piece.shape === 'roof') { add(0, h, -2, 0); add(0, -h, 2, 0); add(0, 0, -2, Math.PI); }
  } else if (FLAT.has(def.shape) && b) { for (const [x, z, r] of [[0, 1, 0], [0, -1, 2], [1, 0, 1], [-1, 0, 3]]) add(x, 0, z, r * Q); }
  else if (a && b) { add(2, 0, 0); add(-2, 0, 0); add(0, h, 0); add(1, 0, 1, Q); add(1, 0, -1, Q); add(-1, 0, 1, Q); add(-1, 0, -1, Q); }
  else if (a && FLAT.has(piece.shape)) { for (const y of [0, h]) for (const z of [1, -1]) add(0, y, z, state.buildRot * Q); }
  else if (piece.shape === 'pillar' && FLAT.has(def.shape)) { for (const x of [-1, 1]) for (const z of [-1, 1]) add(x, 0, z); }
  else if (def.shape === 'pillar' && piece.shape === 'pillar') add(0, h, 0);
  return out;
}
export function placement(camera, dir) {
  const piece = PIECES[state.buildPiece]; if (!piece) return null;
  const p = aim(camera, dir); let best = null, bd = 2.4;
  if (WALL.has(piece.shape) || FLAT.has(piece.shape) || piece.shape === 'pillar') {
    for (const s of state.structs.values()) {
      if (Math.abs(s.x - p.x) > 5 || Math.abs(s.z - p.z) > 5) continue;
      const def = PIECES[s.piece]; if (!def) continue;
      for (const c of candidates(s, def, piece)) {
        const d = Math.hypot(c.x - p.x, (c.y + piece.size[1] / 2 - p.y) * 0.8, c.z - p.z);
        if (d < bd && !taken(c, piece)) { bd = d; best = c; }
      }
    }
  }
  const r = best || { x: p.x, z: p.z, y: groundAt(p.x, p.z, state.pos.y + 3), rot: state.buildRot * Q / 2 };
  r.valid = !inSafeZone(r.x, r.z) && Math.hypot(r.x - state.pos.x, r.z - state.pos.z) <= BUILD_RANGE && r.y > heightAt(r.x, r.z) - 1.6 && waterAt(r.x, r.z) < r.y + 0.2;
  return r;
}
function taken(c, piece) {
  for (const s of state.structs.values()) if (Math.abs(s.x - c.x) < 0.2 && Math.abs(s.z - c.z) < 0.2 && Math.abs(s.y - c.y) < 0.2) {
    const d = PIECES[s.piece]; if (d && WALL.has(d.shape) === WALL.has(piece.shape) && (d.shape === 'pillar') === (piece.shape === 'pillar')) return true;
  }
  return false;
}
