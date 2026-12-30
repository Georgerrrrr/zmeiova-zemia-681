// Хората: общ такт за сървъра, движението по кръга и анимацията. Чисти функции, време в ms по сървърния часовник.
// Кое хоро се играе (h.kind = място в HOROS) решава първият, който го е започнал; всеки следващ се хваща в неговото.
export const HORO_MS = 60 * 1000;     // колко играе един човек от едно пускане
export const BEAT = 0.34;             // секунди за удар в правото хоро: бързо, диво (~176 удара в минута)
export const HORO_JOIN = 9;           // от колко метра се хващаш в чуждо хоро
export const SPACING = 0.95;          // между двама, хванати за ръце
export const RING_MIN = 2.6;
const s = (foot, act, d = 0) => ({ foot, act, d }); // d: метри надясно (с лице към центъра)
/** tick: най-малката част на такта в секунди; bar: ударите в един такт, в такива части; steps: по една стъпка на удар, цяла фраза. */
export const HOROS = [
  // тичане надясно с кръстосване, подскоци, двоен тропот, пак тичане и висок скок с ритник
  { id: 'pravo', hit: [6, 10], tick: BEAT / 3, bar: [3, 3], steps: [
    s('r', 'step', 0.62), s('l', 'cross', 0.62), s('r', 'step', 0.62), s('l', 'cross', 0.62), s('r', 'hop', 0.3), s('l', 'hop', -0.2), s('r', 'stamp'), s('l', 'stamp'),
    s('r', 'step', 0.62), s('l', 'cross', 0.62), s('r', 'jump', 0.25), s('l', 'kick')] },
  // 5/8: накуцваща крачка, къса и дълга; четири такта надясно, два назад, тропот и ритник
  { id: 'paydushko', hit: [12, 15], tick: 0.125, bar: [2, 3], steps: [
    s('l', 'cross', 0.3), s('r', 'step', 0.5), s('l', 'cross', 0.3), s('r', 'step', 0.5), s('l', 'cross', 0.3), s('r', 'step', 0.5), s('l', 'cross', 0.3), s('r', 'step', 0.5),
    s('l', 'step', -0.26), s('r', 'cross', -0.4), s('l', 'step', -0.26), s('r', 'cross', -0.4), s('l', 'stamp'), s('r', 'stamp'), s('l', 'hop'), s('r', 'kick')] },
  // 7/8: три ситни на такт, последната е дълга; два такта пътуват, два се надиграват на място
  { id: 'rachenitsa', hit: [8, 11], tick: 0.118, bar: [2, 2, 3], steps: [
    s('r', 'step', 0.34), s('l', 'cross', 0.34), s('r', 'step', 0.5), s('l', 'cross', 0.34), s('r', 'step', 0.34), s('l', 'cross', 0.5),
    s('r', 'hop'), s('l', 'hop'), s('r', 'stamp'), s('l', 'hop'), s('r', 'hop'), s('l', 'stamp')] },
  // 9/8: четири удара, последният е дълъг; напред, подскоци с ритник, назад и тропот
  { id: 'daychovo', hit: [7, 12, 15], tick: 0.112, bar: [2, 2, 2, 3], steps: [
    s('r', 'step', 0.36), s('l', 'cross', 0.36), s('r', 'step', 0.36), s('l', 'cross', 0.5), s('r', 'step', 0.36), s('l', 'hop'), s('r', 'hop'), s('l', 'kick'),
    s('l', 'step', -0.3), s('r', 'cross', -0.3), s('l', 'step', -0.3), s('r', 'hop'), s('l', 'stamp'), s('r', 'stamp'), s('l', 'hop'), s('r', 'kick')] },
];
for (const H of HOROS) {
  H.at = [0]; for (let i = 0; i < H.steps.length; i++) H.at.push(H.at[i] + H.bar[i % H.bar.length] * H.tick);
  H.sec = H.at[H.steps.length]; H.barSec = H.at[H.bar.length]; H.travel = H.steps.reduce((a, o) => a + o.d, 0);
}
export const STEPS = HOROS[0].steps;
export const horoOf = (h) => HOROS[h?.kind] || HOROS[0];
const smooth = (k) => k * k * (3 - 2 * k);
export const ringRadius = (n) => Math.max(RING_MIN, n * SPACING * 1.15 / (2 * Math.PI));

/** Къде в стъпката сме: beat = кой удар от фразата, k 0..1 в удара, phrase = коя поред фраза. */
export function horoBeat(h, now) {
  const H = horoOf(h), t = Math.max(0, (now - h.t0) / 1000), phrase = Math.floor(t / H.sec), r = t - phrase * H.sec; let b = 0;
  while (b < H.steps.length - 1 && H.at[b + 1] <= r) b++;
  return { beat: b, k: Math.min(0.99999, Math.max(0, (r - H.at[b]) / (H.at[b + 1] - H.at[b]))), phrase };
}
/** Обратното: секундата, в която идва удар t (може и дробен), броен от началото на хорото. */
export function beatSec(H, t) {
  const n = H.steps.length, p = Math.floor(t / n), r = t - p * n, b = Math.min(n - 1, Math.floor(r)); return p * H.sec + H.at[b] + (H.at[b + 1] - H.at[b]) * (r - b);
}
// ---------- тропотът: кой пази такта ----------
export const HIT_WINDOW = 170, HIT_LAG = 700; // ms: колко може да сбъркаш; колко може да закъснее съобщението
export const KRAG_REACH = 10, KRAG_MAX = 10;  // метри извън кръга; най-много степени
/** Кога (ms) идва тропот номер i, броен от началото на хорото. */
export const hitAt = (h, i) => { const H = horoOf(h), n = H.hit.length, p = Math.floor(i / n); return h.t0 + (p * H.sec + H.at[H.hit[i - p * n]]) * 1000; };
/** Най-близкият тропот до момент t. */
export function nearHit(h, t) {
  const H = horoOf(h), n = H.hit.length; let i = Math.max(0, Math.floor((t - h.t0) / 1000 / H.sec) * n - 1);
  while (Math.abs(hitAt(h, i + 1) - t) <= Math.abs(hitAt(h, i) - t)) i++;
  return { i, off: t - hitAt(h, i) };
}
/** Най-голямата сила според това колко души пазят такта. */
export const kragCap = (n) => (n < 1 ? 0 : n === 1 ? 1 : Math.min(KRAG_MAX, n + 1));
/** Изминато надясно от началото, в метри: коренът се мести, докато кракът е във въздуха. */
export function horoDist(h, now) {
  const H = horoOf(h), { beat, k, phrase } = horoBeat(h, now); let d = phrase * H.travel;
  for (let i = 0; i < beat; i++) d += H.steps[i].d;
  return d + H.steps[beat].d * smooth(Math.min(1, k / 0.75));
}
/** Мястото и посоката на играч slot (0 = водачът, най-вдясно). Лицето е към центъра. */
export function horoPose(h, now, slot = h.slot) {
  if (h.still) return { x: h.x, z: h.z, yaw: h.yaw };
  const a = h.a0 + (horoDist(h, now) - slot * SPACING) / h.r;
  return { x: h.x + Math.sin(a) * h.r, z: h.z + Math.cos(a) * h.r, yaw: a + Math.PI };
}
