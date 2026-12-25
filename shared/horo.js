// Право хоро: общ такт за сървъра, движението по кръга и анимацията. Чисти функции, време в ms по сървърния часовник.
export const HORO_MS = 60 * 1000;     // колко играе един човек от едно пускане
export const BEAT = 0.5;              // секунди за стъпка (половин такт 6/8)
export const HORO_JOIN = 9;           // от колко метра се хващаш в чуждо хоро
export const SPACING = 0.95;          // между двама, хванати за ръце
export const RING_MIN = 2.6;
/** Шест удара: дясна, лява (кръстосва), дясна, вдигната лява, лява назад, вдигната дясна. d: метри надясно (с лице към центъра). */
export const STEPS = [
  { foot: 'r', act: 'step', d: 0.42 }, { foot: 'l', act: 'cross', d: 0.42 }, { foot: 'r', act: 'step', d: 0.36 },
  { foot: 'l', act: 'lift', d: 0 }, { foot: 'l', act: 'back', d: -0.2 }, { foot: 'r', act: 'lift', d: 0 },
];
const TRAVEL = STEPS.reduce((s, o) => s + o.d, 0), smooth = (k) => k * k * (3 - 2 * k);
export const ringRadius = (n) => Math.max(RING_MIN, n * SPACING * 1.15 / (2 * Math.PI));

/** Къде в стъпката сме: beat 0..5, k 0..1 в удара, phrase = коя поред тройка тактове. */
export function horoBeat(h, now) {
  const b = Math.max(0, (now - h.t0) / 1000 / BEAT), n = Math.floor(b);
  return { beat: n % STEPS.length, k: b - n, phrase: Math.floor(n / STEPS.length) };
}
/** Изминато надясно от началото, в метри: коренът се мести, докато кракът е във въздуха. */
export function horoDist(h, now) {
  const { beat, k, phrase } = horoBeat(h, now); let d = phrase * TRAVEL;
  for (let i = 0; i < beat; i++) d += STEPS[i].d;
  return d + STEPS[beat].d * smooth(Math.min(1, k / 0.75));
}
/** Мястото и посоката на играч slot (0 = водачът, най-вдясно). Лицето е към центъра. */
export function horoPose(h, now, slot = h.slot) {
  if (h.still) return { x: h.x, z: h.z, yaw: h.yaw };
  const a = h.a0 + (horoDist(h, now) - slot * SPACING) / h.r;
  return { x: h.x + Math.sin(a) * h.r, z: h.z + Math.cos(a) * h.r, yaw: a + Math.PI };
}
