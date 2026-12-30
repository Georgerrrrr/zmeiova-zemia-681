// Къде каца змеицата и как гледа камерата в полета. Пътят от сървъра тръгва от самия огън (shared/polet.js): тук първите мигове се отместват
// на открито до героя, а отместването се стопява, преди да стигне вала. Чисти числа: ползват ги main.js, сцената и рисуването.
import { heightAt, colliderAt } from '../../shared/world.js';
import { OGAN } from '../../shared/nachalo.js';
import { poletPose } from '../../shared/polet.js';

const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Миговете на качването, в секунди: допира земята, героят тръгва, хваща крилото, седнал е, политат. */
export const KAC = { touch: 2.5, run: 2.2, climb: 3.7, on: 4.5, go: 5 };
let last = null;
/** Мястото за този герой: поне 16 м от огъня и на десетина метра от него самия. p: { x, y, z, yaw }. */
export function landing(p) {
  let best = null, bd = 1e9; const a0 = Math.atan2(p.x - OGAN.x, p.z - OGAN.z), h0 = heightAt(OGAN.x, OGAN.z);
  for (let i = 0; i < 24; i++) for (const d of [16, 19]) { const a = a0 + i / 24 * Math.PI * 2, x = OGAN.x + Math.sin(a) * d, z = OGAN.z + Math.cos(a) * d, h = heightAt(x, z); let k = Math.abs(Math.hypot(x - p.x, z - p.z) - 10) + Math.abs(h - h0) * 1.5; for (const [u, v] of [[0, 0], [5, 0], [-5, 0], [0, 6], [0, -6]]) if (colliderAt(x + u, z + v, 1.5)) k += 30; if (k < bd) { bd = k; best = { x, y: h, z }; } }
  return { ...best, dx: best.x - OGAN.x, dy: best.y - h0, dz: best.z - OGAN.z, yaw: poletPose(0).yaw, from: { x: p.x, y: p.y, z: p.z, yaw: p.yaw || 0 }, at: performance.now() };
}
/** Общото място за сцената и за движението: който пита пръв, той го избира. */
export const landingNow = (p) => (last && performance.now() - last.at < 6000 ? last : last = landing(p));
/** Колко от отместването е останало t секунди след началото. */
export const shiftAt = (t) => 1 - sm(KAC.go, KAC.go + 9, t);
/** Камерата по подразбиране: [секунда, настрани, наклон, далечина]. Поглежда вала отгоре, Дунав, Главата и Ребрата. */
const CAM = [[0, 0, 0.16, 17], [6, 0.1, 0.12, 17], [11, 0.55, 0.20, 18], [15, 0.30, 0.46, 19], [20, -0.55, 0.30, 18], [27, -1.0, 0.16, 18], [33, 0.35, 0.10, 19], [40, 0.05, 0.14, 19], [46, 1.0, 0.22, 21], [52, 0.2, 0.30, 19], [57, -0.75, 0.42, 20], [64, 0.35, 0.24, 18], [70, 0, 0.26, 18], [75, 0, 0.30, 13]];
export function poletCam(t) { let i = 0; while (i < CAM.length - 2 && t > CAM[i + 1][0]) i++; const a = CAM[i], b = CAM[i + 1], k = sm(a[0], b[0], t), f = (j) => a[j] + (b[j] - a[j]) * k; return { yaw: f(1), pitch: f(2), dist: f(3) }; }
