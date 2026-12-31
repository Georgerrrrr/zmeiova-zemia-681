// Ездата и летенето на змея: чиста стъпка, еднаква за клиента, сървъра и пробите. Няма браузър, часовник и случайност.
// Скоростта (sp) е по посоката (yaw, g); подемът (up) е отделно и идва от маховете и слизането. Теченията се прибавят към пътя, не към скоростта.
import { doKraya } from './prechki.js';
const { PI, sin, cos, abs, min, max, exp, hypot, atan2 } = Math;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrap = (a) => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };

/** Всички числа за усещането: м, м/с, рад, сек. */
export const LETI = {
  etap: 6,                                   // zmeyche.stage, от който се язди: „Горд змей“, 21-вият ден, седмият по ред от 0
  ree: 14, tone: 0.6,                        // реене без вход: скорост и загуба на височина
  leti: 20, pik: 38, nadolu: 29,             // обикновено летене, прибрани криле, спускане само с поглед
  tyaga: 0.9, pazi: 0.075,                   // колко бързо се стига до обикновената скорост; колко бавно се губи засилката
  vrashta: 0.75,                             // засилката се превръща във височина с малка отстъпка
  G: 9.8, kachi: 1.15, zabravi: 0.35,        // тежест; най-стръмно; спирачка към реене, когато засилката е малка
  zavoy: 1.55, zavoyBarz: 1.0, naklon: 0.87, // завой рад/с при 20 и при 38 м/с; наклон до 50°
  mah: 0.62, podem: 11, napred: 3.4, gasne: 1.6, ritam: 1.3, prozorets: 0.16, // мах: период, тласък, гаснене; точният ритъм
  nazad: 6.5, spirachka: 13, spusk: 6,       // дърпане назад, спирачка, слизане
  dolu: 1.5, nisko: 6, niskoV: 2.5, sledaV: 3, // най-ниско над земята; близо до нея е малко по-бързо; зад друг змей
  tavan: 220, meko: 45, stena: 70, stenaV: 34, // таван над терена и мекият му пояс; стената от вятър в края на света
  tich: 9, galop: 13, skok: 6, kacva: 0.25,  // на земята; колко се държи за излитане
  vyatar: 14,                                // най-силното течение, което сървърът допуска
  sekunda: 1 / 60,
};
export const KRILE = ['ree', 'mah', 'prib', 'spir'];

/** Ново състояние. mode: 'ground' | 'air' | 'land'. */
export const novo = (x, y, z, yaw = 0, mode = 'ground') => ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, roll: 0, sp: 0, flap: 0, mode, g: 0, yr: 0, gr: 0, sila: 0, up: 0, kr: 0, wx: 0, wy: 0, wz: 0, hold: 0, was: false, ft: 9, k: 1, q: false, takt: 0, vest: 0, px: 0, pz: 0, kt: 0, t: 0, d: 0, low: 0 });

/** Критично затихване към цел: вярно при всяка стъпка. → [стойност, скорост] */
const spring = (v, r, to, w, dt) => { const d = v - to, q = (r + w * d) * dt, e = exp(-w * dt); return [to + (d + q) * e, (r - w * q) * e]; };

/**
 * Една стъпка; мени s и го връща. dt до 0,1 с се дели на малки, затова пътят е същият при 20 и при 120 кадъра.
 * in: {f,b,l,r,up,dive,down: 0..1, yaw,pitch: погледът (pitch > 0 е нагоре), vodi: мишката води и без W, land: оставащи секунди до принудително кацане, kam: {x,z} къде да кацне}
 * prechki(x,z,r,y)→какво стърчи наоколо (shared/prechki.js); без него се лети само над терена
 * env: {ground(x,z), water(x,z), wind(x,y,z)→{x,y,z}, edge(x,z)→метри до края, wake 0..1, hodi(s,vx,vz,dt) ходене с препятствия, kaca(x,z)→може ли да стъпи}
 */
export function letiStep(s, inp, env, dt) {
  dt = clamp(+dt || 0, 0, 0.1); const n = Math.ceil(dt / LETI.sekunda - 1e-6);
  const around = env.prechki && s.mode !== 'ground' ? env.prechki(s.x, s.z, max(10, abs(s.sp) * 1.75 + 6), s.y - 3) : null; // веднъж на кадър
  for (let i = 0; i < n; i++) (s.mode === 'ground' ? zemya : vazduh)(s, inp, env, dt / n, around);
  return s;
}
const under = (env, x, z) => max(env.ground(x, z), env.water ? env.water(x, z) : -1e9);
const wet = (env, x, z) => !!env.water && env.water(x, z) > env.ground(x, z) + 0.6;
const flat = (env, x, z) => { const h = env.ground(x, z); return hypot(env.ground(x + 2.5, z) - h, env.ground(x, z + 2.5) - h) < 1.9; };
export const mozheKaca = (env, x, z) => !wet(env, x, z) && flat(env, x, z) && (!env.kaca || env.kaca(x, z));

function zemya(s, i, env, dt) {
  if (i.land > 0 || i.kam) i = { yaw: s.yaw }; if (wet(env, s.x, s.z)) return izliti(s); // от водата излита сам
  const f = (i.f || 0) - (i.b || 0) * 0.45, side = (i.r || 0) - (i.l || 0), go = abs(f) > 0.05;
  const want = go && !i.free ? i.yaw : null, to = want === null ? -side * 2.4 : clamp(wrap(want - s.yaw) * 6, -3.4, 3.4) - side * 1.2;
  s.yr += (to - s.yr) * (1 - exp(-10 * dt)); s.yaw = wrap(s.yaw + s.yr * dt);
  s.sp += (f * (i.dive ? LETI.galop : LETI.tich) - s.sp) * (1 - exp(-(go ? 3.2 : 6) * dt));
  const vx = sin(s.yaw) * s.sp, vz = cos(s.yaw) * s.sp, ox = s.x, oz = s.z, oy = s.y;
  if (env.hodi) env.hodi(s, vx, vz, dt); // с препятствия: мени x, y, z и up
  else { s.x += vx * dt; s.z += vz * dt; const h = env.ground(s.x, s.z); s.up = s.y > h + 0.02 || s.up > 0 ? s.up - 20 * dt : 0; s.y += s.up * dt; if (s.y <= h || s.up === 0) { s.y = h; s.up = 0; } }
  s.vx = (s.x - ox) / dt; s.vz = (s.z - oz) / dt; s.vy = (s.y - oy) / dt;
  if (i.up) { s.hold += dt; if (s.hold >= LETI.kacva) return izliti(s); } else { if (s.was && s.hold > 0 && s.up <= 0.01) s.up = LETI.skok; s.hold = 0; }
  s.was = !!i.up; s.g = s.gr = 0; s.pitch += (0 - s.pitch) * (1 - exp(-8 * dt)); s.roll += (clamp(s.yr * s.sp * 0.02, -0.2, 0.2) - s.roll) * (1 - exp(-8 * dt)); s.flap = 0; s.sila = 0; s.kr = 2; s.t = 0; s.d = 0;
}
/** Отскок от земята с един силен мах. */
export function izliti(s) { s.mode = 'air'; s.up = max(s.up, 4); s.sp = max(s.sp, 5); s.g = 0; s.gr = 0; s.ft = 0; s.k = 1.6; s.q = false; s.was = true; s.hold = 0; s.t = 0; s.kr = 1; return s; }

const N = { x: 0, z: 0 };
function vazduh(s, i, env, dt, L0) {
  const L = LETI; s.t += dt;
  const base = under(env, s.x, s.z), h = s.y - base; s.low = clamp(1 - h / L.nisko, 0, 1);
  const forced = i.land > 0 || !!i.kam; if (forced) i = { yaw: i.yaw, land: i.land, kam: i.kam }; // змеят каца сам: управлението чака
  s.kt = forced ? s.kt + dt : 0; const meko = forced ? clamp((9 - s.kt) / 4, 0, 1) * (i.kam ? clamp((hypot(i.kam.x - s.x, i.kam.z - s.z) - 1) / 6, 0, 1) : 1) : 1; // meko: при самокацане короните отстъпват, за да не заклещят змея
  const f = i.f || 0, b = i.b || 0, side = (i.r || 0) - (i.l || 0), down = forced ? 1 : i.down || 0, dive = i.dive && !forced ? 1 : 0;
  if (i.up && !forced && s.mode === 'land') { s.mode = 'air'; s.t = 0; }
  const land = s.mode === 'land', lp = clamp(i.pitch || 0, -L.kachi, L.kachi);
  const slow = s.sp < 16.5 && !i.up && !(f > 0.05 && lp > -0.12) && b < 0.05; // оставен на себе си: ако земята е близо, каца
  // ---------- какво стърчи отпред: ниското се прескача, високото се заобикаля
  let over = -9, aside = 0;
  if (L0 && s.sp > 2) { const sx = sin(s.yaw), sz = cos(s.yaw); for (const o of L0) { if (o.y1 + 1.4 < s.y) continue;
    for (const t of [0.3, 0.7, 1.15, 1.7]) { const d = max(3, s.sp * t), y = s.y + sin(s.g) * d; if (y < o.y0 - 2.2 || y > o.y1 + 1.6) continue; const k = doKraya(o, s.x + sx * d, y, s.z + sz * d, N) - 1.8; if (k > 0) continue;
      const e = atan2(o.y1 + 1.8 - s.y, max(2, d - 1.5)); if (e < 0.85 && !o.stvol) over = max(over, e); else { const right = N.x * -sz + N.z * sx, v = min(1, -k / 1.5 + 0.3) * max(0.3, 1.25 - t * 0.6); aside += (abs(right) < 0.05 ? s.vest || 1 : right > 0 ? 1 : -1) * v; } break; } }
    aside = clamp(aside, -1, 1) * meko; if (meko < 0.5) over = -9; if (abs(aside) > 0.1) s.vest = aside > 0 ? 1 : -1; } // vest: веднъж избраната страна се пази, за да не се колебае
  // ---------- завой: догонва погледа, A/D се прибавят; носът и наклонът идват от самия завой
  let aim = f > 0.05 || b > 0.05 || i.vodi || i.up || dive ? wrap(i.yaw - s.yaw) : null;
  if (i.kam) { const dx = i.kam.x - s.x, dz = i.kam.z - s.z; aim = hypot(dx, dz) > 3 ? wrap(atan2(dx, dz) - s.yaw) : null; }
  const top = L.zavoy + (L.zavoyBarz - L.zavoy) * clamp((s.sp - 20) / 18, 0, 1), turn = clamp((aim === null || abs(side) > 0.05 && !f ? 0 : clamp(aim * 2.3, -top, top)) - side * top * 0.8 - aside * top, -top, top);
  s.yr += (turn - s.yr) * (1 - exp(-4.5 * dt)); s.yaw = wrap(s.yaw + s.yr * dt);
  // ---------- посока нагоре и надолу
  let g = -L.tone / L.ree; // рее се
  if (dive) g = clamp((f > 0.05 ? lp : -0.2) - 0.6, -1.25, -0.3); else if (b > 0.05) g = s.sp > 2.5 ? 0.12 : lp; else if (f > 0.05) g = lp * f; else if (down || land) g = 0; else if (i.up) g = 0.03;
  // терен отпред: сам вдига нос, преди да опре
  if (!land && s.sp > 3) { const sx = sin(s.yaw), sz = cos(s.yaw); let need = -9; for (const t of [0.35, 0.8, 1.4]) { const d = max(3, s.sp * t); need = max(need, atan2(under(env, s.x + sx * d, s.z + sz * d) + (down || slow ? 0.1 : L.dolu + 0.9) - s.y, d)); } if (need > g) g = min(need, L.kachi); }
  if (over > g && !land) g = min(over, 0.95);
  const air = base + L.tavan - s.y; if (g > 0) g *= clamp(air / L.meko, 0, 1); // към тавана се изправя
  [s.g, s.gr] = spring(s.g, s.gr, g, s.sp < 4 ? 9 : 4.6 - 1.5 * clamp((s.sp - 20) / 18, 0, 1), dt); s.g = clamp(s.g, -1.3, 1.3);
  // ---------- скорост: спускането печели, издигането харчи, засилката гасне бавно
  const cr = land ? 0 : down ? (i.kam ? clamp(hypot(i.kam.x - s.x, i.kam.z - s.z) * 0.6, 4, 18) : 9) : f > 0.05 || i.up || dive ? L.leti : L.ree, cruise = cr + (cr >= L.ree ? s.low * L.niskoV + (env.wake || 0) * L.sledaV : 0);
  let a;
  if (b > 0.05 && !forced) a = s.sp > 0 ? -L.spirachka : (-L.nazad * b - s.sp) * 2.2;
  else if (land) a = -(3 + s.sp * 0.9); else if (s.sp < cruise) a = (cruise - s.sp) * (s.sp < 6 ? 1.4 : L.tyaga); else a = -(s.sp - cruise) * (down ? 0.9 : L.pazi) - (f || dive || i.up ? 0 : min(L.zabravi, s.sp - cruise));
  const cap = dive ? L.pik : L.nadolu, sg = sin(s.g); if (s.sp > 0 && !land) a -= L.G * sg * (sg < 0 ? clamp((cap - s.sp) / 5, 0, 1) : s.sp > L.leti ? L.vrashta : 1);
  s.sp += a * dt; if (b > 0.05) s.sp = max(s.sp, -L.nazad); else if (land) s.sp = max(s.sp, 0); else if (s.sp > 0) s.sp = max(s.sp, min(5, cruise));
  // ---------- махове
  s.ft += dt; const press = !!i.up && !s.was; s.was = !!i.up;
  if (!forced) { if (press) { if (s.ft >= L.mah - L.prozorets) { const good = s.ft < L.mah + L.prozorets && s.t > 0.3; mah(s, good ? L.ritam : 1); if (good) s.takt++; else s.takt = 0; } else s.q = true; } else if ((i.up || s.q) && s.ft >= L.mah) mah(s, 1); }
  const beat = s.ft < L.mah ? sin(PI * min(1, s.ft / (L.mah * 0.62))) * (s.ft < L.mah * 0.62 ? 1 : 0) : 0; // тласъкът е в първите две трети на маха
  const lift = beat * s.k * L.podem * (PI / 2) / 0.62 * clamp(air / L.meko, 0, 1); if (s.sp < 25) s.sp += beat * s.k * L.napred * dt;
  let sink = 0; if (forced) sink = i.kam && !i.land ? -clamp((s.y - env.ground(i.kam.x, i.kam.z)) / (hypot(i.kam.x - s.x, i.kam.z - s.z) / 14 + 1.5), h < 3 ? 1.6 : 0, 22) : -clamp(h / max(0.8, (i.land || 6) - 0.8), 1.6, 45); else if (down) sink = -L.spusk * clamp(h / 7, 0.28, 1); else if (land) sink = -1.4;
  s.up += (lift - (s.up - sink) * (sink ? 3 : L.gasne)) * dt; if (air < 0) s.up += max(air, -30) * 0.5 * dt;
  // ---------- течения и краят на света
  const w = env.wind ? env.wind(s.x, s.y, s.z) : null, kw = 1 - exp(-1.8 * dt); s.wx += ((w ? w.x : 0) - s.wx) * kw; s.wy += ((w ? w.y : 0) - s.wy) * kw; s.wz += ((w ? w.z : 0) - s.wz) * kw;
  let ex = 0, ez = 0; if (env.edge) { const e = env.edge(s.x, s.z); if (e < L.stena) { const q = 8, gx = env.edge(s.x + q, s.z) - env.edge(s.x - q, s.z), gz = env.edge(s.x, s.z + q) - env.edge(s.x, s.z - q), l = hypot(gx, gz) || 1, k = (1 - max(0, e) / L.stena) ** 2 * L.stenaV; ex = gx / l * k; ez = gz / l * k; } }
  const cg = cos(s.g), damp = land || down && h < 6 ? 0.2 : 1; s.vx = sin(s.yaw) * cg * s.sp + s.wx * damp + ex; s.vz = cos(s.yaw) * cg * s.sp + s.wz * damp + ez; s.vy = sin(s.g) * s.sp + s.up + s.wy * damp * clamp(air / L.meko, 0, 1);
  // допре ли се до нещо: плъзга се покрай него и леко нагоре; никога не спира на място
  let top0 = -1e9, px = 0, pz = 0; if (L0) for (const o of L0) {
    if (s.y > o.y1 + 1.5 || s.y < o.y0 - 2 || o.tree && meko < 0.05) continue; const q = o.tree ? meko : 1; const k = doKraya(o, s.x, s.y, s.z, N) - (o.stvol ? 0.7 : 1.1); if (k > 0.6) continue;
    if (s.y > o.y1 - 0.7) { if (k < 0) { top0 = max(top0, o.y1); if (o.tree && (down || slow)) { px += N.x * 3; pz += N.z * 3; } } continue; } // отгоре: стъпва на въздуха над него, а от корона се изхлузва към просвета
    const vn = s.vx * N.x + s.vz * N.z, near = clamp(1 - k / 0.6, 0, 1), hit = vn < 0 ? -vn * near * (o.tree ? 0.85 * q : 1) : 0, out = k < 0 ? min(9, 1.5 - k * 4) * q : 0; px += N.x * (hit + out); pz += N.z * (hit + out);
    if (hit > 1) s.up += min(o.tree ? 26 : 30, hit * 4) * dt;
  }
  { const l = hypot(px, pz), m = l > 24 ? 24 / l : 1, kp = 1 - exp(-13 * dt); s.px += (px * m - s.px) * kp; s.pz += (pz * m - s.pz) * kp; s.vx += s.px; s.vz += s.pz; }
  const nx = s.x + s.vx * dt, nz = s.z + s.vz * dt; if (!env.edge || env.edge(nx, nz) > 3 || env.edge(nx, nz) > env.edge(s.x, s.z)) { s.x = nx; s.z = nz; } s.y += s.vy * dt;
  // ---------- земя: възглавница от въздух, после меко кацане
  const nb = max(under(env, s.x, s.z), top0), water = wet(env, s.x, s.z), calm = s.t > 1.2 && slow, floor = nb + (land || down && !water ? 0 : calm && !water ? 0.3 : L.dolu);
  if (s.y < floor + 1.2 && s.vy < 0 && !land) { const k = clamp((s.y - floor) / 1.2, 0, 1); s.y -= s.vy * dt * (1 - k) * 0.6; if (s.up < 0) s.up *= 1 - (1 - k) * min(1, 6 * dt); }
  if (s.y < floor) { s.y = min(floor, s.y + max((floor - s.y) * 0.35, 14 * dt)); if (floor - s.y > 2.5) s.y = floor - 2.5; if (s.up < 0) s.up = 0; if (s.g < 0) { s.g *= 1 - min(1, 9 * dt); } }
  if (!land && calm && top0 < -1e8 && s.y - nb < 1.3 && mozheKaca(env, s.x, s.z)) { s.mode = 'land'; s.d = 0; }
  if (land) { s.d += dt; if (water || s.y - nb > 3 || !mozheKaca(env, s.x, s.z) && s.sp > 3) { s.mode = 'air'; s.t = 0; } else if (s.sp < 2.2 && s.y - nb < 0.12 || s.d > 3 && s.y - nb < 0.5) { s.mode = 'ground'; s.y = env.ground(s.x, s.z); s.sp = min(s.sp, 2); s.up = 0; s.g = s.gr = 0; s.hold = 0; s.was = !!i.up; s.flap = 0; return; } }
  // ---------- за рисуването: нос, наклон, криле
  const hov = clamp(1 - s.sp / 9, 0, 1), nose = s.g * (1 - hov * 0.8) + (b > 0.05 && s.sp > 1 ? 0.35 : 0) + (land ? 0.28 : 0) + (sink < -14 ? -0.5 : 0) + clamp(s.up * 0.02, -0.12, 0.2); s.pitch += (nose - s.pitch) * (1 - exp(-7 * dt));
  s.roll += (clamp(s.yr / top, -1, 1) * L.naklon * clamp(s.sp / 14, 0.15, 1) - s.roll) * (1 - exp(-6 * dt));
  const work = s.ft >= L.mah && !dive && (hov > 0.3 || land || (f > 0.05 && s.g > -0.08 && s.sp < L.leti + 1.5)); // бавно маха и сам, когато лети с W или виси на място
  const sila = s.ft < L.mah ? min(1, 0.8 * s.k) : work || land ? 0.45 : 0; s.sila += (sila - s.sila) * (1 - exp(-7 * dt));
  s.kr = dive || sink < -14 ? 2 : land || b > 0.05 && s.sp > 1 ? 3 : s.ft < L.mah || work ? 1 : 0; if (s.kr === 1 || s.kr === 3) s.flap = s.ft < L.mah ? s.ft / L.mah : (s.flap + dt / (hov > 0.3 ? 0.7 : 1.05)) % 1; else s.flap = 0;
}
function mah(s, k) { s.ft = 0; s.k = k; s.q = false; s.flap = 0; }

/** Най-близкото равно място за кацане, в кръгове около точката; pazi(x,z): и още нещо, например без врагове; null, ако наблизо няма. */
export function namestiKaca(env, x, z, far = 140, pazi = null) {
  for (let r = 0; r <= far; r += 7) for (let k = 0, n = r ? Math.ceil(r * 0.7) + 5 : 1; k < n; k++) { const a = k / n * 2 * PI, X = x + sin(a) * r, Z = z + cos(a) * r; if ((!env.edge || env.edge(X, Z) > LETI.stena) && mozheKaca(env, X, Z) && (!pazi || pazi(X, Z))) return { x: X, z: Z }; }
  return null;
}
