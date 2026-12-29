// Околен звук: безшевни фонове + случайни единични звуци според областта, часа, височината, морето и реките.
import { RIVERS, CITIES } from '../../../shared/geo.js';

// отсечки на реките в груба решетка за бързо разстояние
const CELL = 120, grid = new Map();
for (const r of RIVERS) for (let i = 1; i < r.points.length; i++) {
  const [ax, az] = r.points[i - 1], [bx, bz] = r.points[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 60) || 1, seen = new Set();
  for (let k = 0; k <= n; k++) { const key = Math.floor((ax + ((bx - ax) * k) / n) / CELL) + ',' + Math.floor((az + ((bz - az) * k) / n) / CELL); if (!seen.has(key)) { seen.add(key); if (!grid.has(key)) grid.set(key, []); grid.get(key).push([ax, az, bx, bz, (r.width || 8) / 2]); } }
}
export function riverDistance(x, z) {
  let m = Infinity; const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [ax, az, bx, bz, w] of grid.get(cx + i + ',' + (cz + j)) || []) {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t) - w);
  }
  return Math.max(0, m);
}
export function nearestCity(x, z) { let b = null, d = Infinity; for (const c of CITIES) { const q = Math.hypot(c.x - x, c.z - z); if (q < d) { d = q; b = c; } } return { city: b, d }; }

const FOREST = { ongal: 0.35, balkan: 1, strandzha: 1, rhodope: 0.9, ludogorie: 0.7, rila: 0.6, thrace: 0.35, danube: 0.3, coast: 0.3 };
const WIND = { ongal: 0.5, rila: 0.9, balkan: 0.6, danube: 0.55, coast: 0.45, sea: 0.8, rhodope: 0.45, ludogorie: 0.35, thrace: 0.3, strandzha: 0.25 };
// [звук, среден интервал (сек), условие(контекст)]
const SHOTS = [
  ['bird1', 9, (c) => c.day && !c.town && c.r !== 'sea' && c.r !== 'rila'], ['bird2', 13, (c) => c.day && c.r !== 'sea'], ['bird3', 16, (c) => c.day && c.forest > 0.5],
  ['cuckoo', 55, (c) => c.day && c.forest > 0.6 && !c.town], ['woodpecker', 60, (c) => c.day && c.forest > 0.8 && !c.town], ['nightingale', 28, (c) => c.night && ['thrace', 'ludogorie', 'strandzha', 'danube'].includes(c.r)],
  ['owl', 34, (c) => c.night && c.forest > 0.5 && !c.town], ['wolf_howl', 75, (c) => c.night && !c.town && c.r !== 'sea' && c.r !== 'coast'], ['frog', 7, (c) => c.night && c.river < 45],
  ['seagull', 13, (c) => !c.night && c.sea > 0.15], ['eagle', 45, (c) => c.day && ['rila', 'balkan', 'rhodope'].includes(c.r) && !c.town], ['crow', 48, (c) => c.day && ['danube', 'thrace', 'ludogorie'].includes(c.r)],
  ['hlopki', 38, (c) => !c.night && ['rhodope', 'balkan', 'thrace', 'strandzha', 'ludogorie', 'rila'].includes(c.r)], ['sheep', 42, (c) => !c.night && ['rhodope', 'balkan', 'thrace', 'ludogorie'].includes(c.r)],
  ['kaval_far', 170, (c) => !c.night && !c.town && !c.fight && ['rhodope', 'rila', 'balkan'].includes(c.r)], ['thunder', 120, (c) => c.r === 'balkan' && c.y > 55],
  ['dog', 30, (c) => c.town], ['anvil', 26, (c) => c.town && !c.night], ['horse', 40, (c) => c.town && !c.night], ['rooster', 14, (c) => c.town && c.f > 0.21 && c.f < 0.31], ['hlopki', 60, (c) => c.town && !c.night],
];

export function createAmbience({ ctx, out, bank, playAt, getListener, getState, quality }) {
  const beds = new Map(); let amb = null, world = null, sea = 0, river = Infinity, fire = 0, under = false, slowAt = 0, last = 0;
  import('../../../shared/world.js').then((w) => { world = w; }).catch(() => {});
  function setBed(name, g) {
    let b = beds.get(name); const t = ctx.currentTime;
    if (!b) { if (g < 0.02) return; b = { g: ctx.createGain(), src: null, zero: 0 }; b.g.gain.value = 0; b.g.connect(out); beds.set(name, b); bank.get(name, 0).then((buf) => { if (beds.get(name) !== b || !buf) return; const two = quality() !== 'low'; b.nodes = []; b.src = (two ? [-0.75, 0.75] : [0]).map((p, i) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const pn = ctx.createStereoPanner(); pn.pan.value = p; s.connect(pn).connect(b.g); b.nodes.push(pn); s.start(0, buf.duration * i * 0.43); return s; }); }); }
    if (Math.abs(g - (b.to ?? 0)) > 0.01 || (g === 0 && b.to)) { b.to = g; b.g.gain.setTargetAtTime(g, t, 1.1); }
    if (g >= 0.02) b.zero = 0; else if (!b.zero) b.zero = t; else if (t - b.zero > 7) { for (const s of b.src || []) { s.stop(); s.disconnect(); } for (const n of b.nodes || []) n.disconnect(); b.g.disconnect(); beds.delete(name); }
  }
  function sense(L) { // море и реки около слушателя, огнища от state.structs
    river = riverDistance(L.x, L.z); fire = 0; sea = 0;
    if (world?.heightAt && world.waterAt) for (const [r, w] of [[12, 1], [40, 0.7], [90, 0.35], [160, 0.15]]) { let n = 0; for (let a = 0; a < 8; a++) { const x = L.x + r * Math.cos(a * 0.785), z = L.z + r * Math.sin(a * 0.785); try { if (world.heightAt(x, z) < -0.3 && Math.abs(world.waterAt(x, z)) < 0.05) n++; } catch { /* извън картата */ } } sea = Math.max(sea, w * Math.min(1, n / 3)); }
    else if (amb.region === 'coast') sea = 0.35;
    if (amb.region === 'sea') sea = 1;
    for (const s of getState()?.structs?.values?.() || []) if (/campfire|forge|torch|cook/.test(s.piece)) { const d = Math.hypot(s.x - L.x, s.z - L.z); if (d < 16) fire = Math.max(fire, (/torch/.test(s.piece) ? 0.35 : 1) * (1 - d / 16) ** 2); }
  }
  return {
    set(a) { amb = a; },
    under(on) { under = on; },
    tick() {
      if (!amb || !amb.region) { for (const n of beds.keys()) setBed(n, 0); if (!amb) setBed('wind', 0.35); return; }
      const t = ctx.currentTime, L = getListener(), dt = Math.min(1, t - last); last = t;
      if (t > slowAt) { slowAt = t + 1; sense(L); }
      const r = amb.region, f = amb.dayFraction ?? 0.5, night = amb.night ?? (f < 0.23 || f > 0.77), high = Math.max(0, Math.min(1, (L.y - 45) / 50)), forest = FOREST[r] || 0, town = !!amb.inTown, k = under ? 0.12 : amb.boss ? 0.4 : amb.combat ? 0.65 : 1;
      setBed('wind', k * (WIND[r] || 0.3) * (1 - high * 0.7) * (town ? 0.5 : 1)); setBed('wind_high', k * Math.max(high, r === 'rila' ? 0.35 : 0) * (town ? 0.4 : 1));
      setBed('leaves', k * forest * (town ? 0.3 : 0.8) * (1 - high)); setBed('waves', k * sea); setBed('river', k * (river < 55 ? (1 - river / 55) ** 1.6 : 0));
      setBed('crickets', k * (night && r !== 'rila' && r !== 'sea' ? (town ? 0.4 : 0.8) * (1 - high) : 0)); setBed('cicadas', k * (!night && f > 0.38 && f < 0.72 && ['thrace', 'coast', 'strandzha'].includes(r) ? (town ? 0.3 : 0.6) : 0));
      setBed('crowd', town ? (night ? 0.3 : 0.9) * k : 0); setBed('underwater', under ? 1 : 0); setBed('fire', under ? 0 : Math.max(fire, town && night ? 0.2 : 0));
      const c = { r, f, night, day: !night && f > 0.24 && f < 0.75, forest, town, sea, river, y: L.y, fight: amb.combat || amb.boss };
      if (!under) for (const [n, every, ok] of SHOTS) if (Math.random() < (dt / every) * (c.fight ? 0.3 : 1) && ok(c)) { const a = Math.random() * 6.283, d = 14 + Math.random() * 30; playAt(n, { x: L.x + Math.cos(a) * d, y: L.y + 3, z: L.z + Math.sin(a) * d }, 0.75); break; }
    },
    info: () => ({ beds: [...beds.keys()], sea, river, fire }),
  };
}
