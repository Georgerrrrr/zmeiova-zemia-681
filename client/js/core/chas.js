// Часът, който вижда само този играч: поръка с day държи небето си, после то плавно догонва истинското. Сървърният час не се пипа.
let left = 0, at = 0;
const RUN = 0.022; // най-много толкова от денонощието за секунда: слънцето тича по небето, но не прескача
/** ms: сървърният час; day: дължината на денонощието; want: 0..1 или null; t: секунди на екрана. */
export function shownTime(ms, day, want, t) {
  const goal = want == null ? 0 : ((ms % day) - want * day + 2 * day) % day, dt = Math.min(0.25, Math.max(0, t - at)), jump = !at || t - at > 5; at = t;
  let d = goal - left; if (d > day / 2) d -= day; if (d < -day / 2) d += day; // по късия път
  if (want != null && d > day * 0.12) d -= day; // към часа на поръката денят върви само напред: от утро към здрач през пладне, не назад през нощта
  left = jump ? goal : (left + Math.sign(d) * Math.min(Math.abs(d) * Math.min(1, dt * 0.55), dt * day * RUN) + day) % day; return ms - left;
}
