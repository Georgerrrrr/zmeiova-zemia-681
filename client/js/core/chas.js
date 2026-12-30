// Часът, който вижда само този играч: поръка с day държи небето си, после то плавно догонва истинското. Сървърният час не се пипа.
let left = 0, at = 0;
/** ms: сървърният час; day: дължината на денонощието; want: 0..1 или null; t: секунди на екрана. */
export function shownTime(ms, day, want, t) {
  const goal = want == null ? 0 : ((ms % day) - want * day + 2 * day) % day, dt = Math.min(0.25, Math.max(0, t - at)), jump = !at || t - at > 5; at = t;
  let d = goal - left; if (d > day / 2) d -= day; if (d < -day / 2) d += day; // по късия път
  left = jump ? goal : (left + d * Math.min(1, dt * 0.55) + day) % day; return ms - left;
}
