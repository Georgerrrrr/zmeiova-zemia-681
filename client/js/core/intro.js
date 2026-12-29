// Първите секунди на нов герой: камерата прелита над началната му земя (в Онгъла идва от Дунав, над ромейските кораби и вала) и слиза зад гърба му. Всеки клавиш или докосване я прекъсва.
import { T } from '../i18n/index.js';

const LEN = 11.5;
/** Думите за всяко начало (intro в shared/data/starts.js). */
const LINES_OF = {
  ongal: () => [[0.6, 3.8, T('Лето 680. Ромейският флот влиза в Дунав.')], [4.2, 7.2, T('Зад един вал между две езера чака един народ.')], [7.7, 10.9, T('И ти си с него.')]],
  veregava: () => [[0.6, 3.8, T('Лето 680. Под Хемус минава стар проход.')], [4.2, 7.2, T('Един род го пази, откакто се помни.')], [7.7, 10.9, T('Това е твоят род.')]],
};
const ease = (t) => t * t * (3 - 2 * t);
/** Catmull–Rom през точки [x, y, z]. */
function along(P, t) {
  const s = Math.min(P.length - 1.0001, Math.max(0, t) * (P.length - 1)), i = Math.floor(s), u = s - i, g = (k) => P[Math.min(P.length - 1, Math.max(0, k))];
  return [0, 1, 2].map((k) => { const a = g(i - 1)[k], b = g(i)[k], c = g(i + 1)[k], d = g(i + 2)[k]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); });
}

/** which: кое въведение. path(which): { eye: [[x,y,z]…], look: [[x,y,z]…] }; последните две точки са обичайната камера зад героя. */
export function createIntro({ root, camera, path, onEnd }) {
  let t = -1, box = null, line = null, eye, look, LINES, shown = -1;
  const skip = (e) => { if (t < 0) return; e?.preventDefault?.(); e?.stopPropagation?.(); end(); };
  function end() { t = -1; removeEventListener('keydown', skip, true); root.classList.remove('in-intro'); const b = box; box = null; if (b) { b.classList.remove('on'); setTimeout(() => b.remove(), 700); } onEnd?.(); }
  return {
    get on() { return t >= 0; },
    start(which = 'ongal') {
      if (t >= 0 || !LINES_OF[which]) return; ({ eye, look } = path(which)); LINES = LINES_OF[which](); t = 0; shown = -1;
      box = document.createElement('div'); box.className = 'intro'; line = document.createElement('p'); const s = document.createElement('small'); s.textContent = T('Натисни, за да продължиш'); box.append(line, s);
      root.parentElement.append(box); root.classList.add('in-intro'); box.addEventListener('pointerdown', skip); addEventListener('keydown', skip, true); requestAnimationFrame(() => box?.classList.add('on'));
    },
    end, get at() { return t; }, set at(v) { t = v; },
    /** Полетът е в утринна светлина; накрая небето догонва истинския час. */
    time(ms, day) { const at = 0.34 * day, left = ((ms % day) - at + day) % day, k = Math.min(1, Math.max(0, (t - LEN + 3.5) / 3.3)); return ms - left * (1 - ease(k)); },
    /** Връща true, докато камерата е нейна. goal = къде би стояла обичайната камера сега. */
    update(dt, goal) {
      if (t < 0) return false; t += Math.min(dt, 0.05); if (t >= LEN) { end(); return false; }
      const k = ease(t / LEN); eye[eye.length - 1] = goal.eye; look[look.length - 1] = goal.look;
      camera.position.set(...along(eye, k)); camera.lookAt(...along(look, k));
      const i = LINES.findIndex(([a, b]) => t >= a && t < b); if (i !== shown) { shown = i; if (i >= 0) line.textContent = LINES[i][2]; line.classList.toggle('on', i >= 0); }
      return true;
    },
  };
}
