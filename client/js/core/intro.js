// Сцени с летяща камера: началото на нов герой и големите мигове от историята (sceni.js). Всеки клавиш или докосване ги прекъсва.
import { T } from '../i18n/index.js';

const smooth = (t) => t * t * (3 - 2 * t), clamp = (v) => Math.min(1, Math.max(0, v));
/** Плавно тръгване и спиране, а помежду равна скорост. */
const ease = (t, e = 0.12) => { const v = 1 / (1 - e); return t < e ? v * t * t / (2 * e) : t > 1 - e ? 1 - v * (1 - t) ** 2 / (2 * e) : v * (t - e / 2); };
/** Catmull–Rom през точки [x, y, z]. */
function along(P, t, K) {
  if (K) { let i = 0; while (i < K.length - 2 && t > K[i + 1]) i++; t = (i + Math.min(1, Math.max(0, (t - K[i]) / (K[i + 1] - K[i])))) / (P.length - 1); }
  const s = Math.min(P.length - 1.0001, Math.max(0, t) * (P.length - 1)), i = Math.floor(s), u = s - i, g = (k) => P[Math.min(P.length - 1, Math.max(0, k))];
  return [0, 1, 2].map((k) => { const a = g(i - 1)[k], b = g(i)[k], c = g(i + 1)[k], d = g(i + 2)[k]; return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); });
}
/** Къде е участник с път [[x, z]…] след t секунди при тази скорост. */
function walkAt(path, speed, t) {
  let d = Math.max(0, t) * speed;
  for (let i = 1; i < path.length; i++) { const [ax, az] = path[i - 1], [bx, bz] = path[i], L = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az); if (d < L) return { x: ax + (bx - ax) * d / L, z: az + (bz - az) * d / L, yaw, go: true }; d -= L; if (i === path.length - 1) return { x: bx, z: bz, yaw, go: false }; }
  return { x: path[0][0], z: path[0][1], yaw: 0, go: false };
}

/** free: сцена без камера, играчът остава свободен; run(ents) я пуска. start/stop(ents), tick(dt, t, ents), after() след края. day може да липсва: тогава часът е обичайният.
 * Сцена: { len, day: [от, до], lines: [[от, до, текст]…], eye, look: [[x,y,z]…], cast: [{ e, path, speed, yaw, anim, at }…] }; последната точка на камерата е обичайната зад героя.
 * shots: [{ to, eye, look, ks, ease }…] вместо eye и look: няколко кадъра с рязане; hold: часът остава на сцената докрай (после го държи поръката). */
export function createIntro({ root, camera, ents, ground, onEnd }) {
  let hold = 0, seenAt = 0, t = -1, box = null, line = null, S = null, shown = -1;
  const skip = (e) => { if (t < 0) return; e?.preventDefault?.(); e?.stopPropagation?.(); end(); };
  function end() { t = -1; removeEventListener('keydown', skip, true); root.classList.remove('in-intro'); (S?.cast || []).forEach((a, i) => ents.remove('scena' + i)); try { S?.stop?.(ents); } catch (e) { console.error('Сцена', e); } const b = box; box = null; if (b) { b.classList.remove('on'); setTimeout(() => b.remove(), 700); } const f = S?.after; f?.(); onEnd?.(); }
  function play() {
    (S.cast || []).forEach((a, i) => {
      const q = a.path ? walkAt(a.path, a.speed || 2.4, t - (a.at || 0)) : { x: a.x, z: a.z, yaw: a.yaw || 0, go: false }, anim = q.go ? a.anim || ((a.speed || 2.4) > 3 ? 'run' : 'walk') : a.rest || (a.path ? 'idle' : a.anim) || 'idle';
      ents.setTransform('scena' + i, q.x, ground(q.x, q.z), q.z, q.yaw, anim, q.go ? a.speed || 2.4 : 0);
    });
  }
  return {
    get on() { return t >= 0; }, get len() { return S?.len || 0; },
    start(scene) {
      if (t >= 0) return; if (scene.free) { scene.run(ents); return; } S = scene; t = 0; shown = -1; seenAt = performance.now();
      S.cast?.forEach((a, i) => ents.spawn({ scena: true, id: 'scena' + i, kind: 'player', name: '', hp: 100, maxHp: 100, level: 10, x: 0, z: 0, y: 0, yaw: 0, anim: 'idle', ...a.e })); play(); S.start?.(ents);
      box = document.createElement('div'); box.className = 'intro'; line = document.createElement('p'); const s = document.createElement('small'); s.textContent = T('Натисни, за да продължиш'); box.append(line, s); hold = S.wait || 0; if (hold) box.classList.add('dark'); // докато телата на участниците се построят, екранът е тъмен
      root.parentElement.append(box); root.classList.add('in-intro'); box.addEventListener('pointerdown', skip); addEventListener('keydown', skip, true); requestAnimationFrame(() => box?.classList.add('on'));
    },
    end, get day() { return S?.day ? S.day : false; }, get at() { return t; }, set at(v) { t = v; },
    /** Часът на сцената; накрая небето догонва истинския. */
    time(ms, day) { if (S.hold) return ms - ((ms % day) - (S.day[0] + (S.day[1] - S.day[0]) * smooth(clamp(t / S.len))) * day + 2 * day) % day; const at = (S.day[0] + (S.day[1] - S.day[0]) * smooth(clamp(t / (S.len - 3.5)))) * day, left = ((ms % day) - at + 2 * day) % day; return ms - left * (1 - smooth(clamp((t - S.len + 3.3) / 3.1))); },
    /** Връща true, докато камерата е нейна. goal = къде би стояла обичайната камера сега. */
    update(dt, goal) {
      if (t < 0) return false; { const n = performance.now(), r = (n - seenAt) / 1000; seenAt = n; if (r > dt * 1.2 && r < 5 && !globalThis.__stop) dt = Math.min(1.2, r); } if (hold) { hold -= dt; const D = S.cast.every((a, i) => i > 9 || ents._ents.get('scena' + i)?.h); if (hold > 0 && !D) dt = 0; else { hold = 0; box?.classList.remove('dark'); } } t += dt; /* бавна машина: сцената върви по часовника, за да не я чака врагът */ if (t >= S.len) { end(); return false; }
      const n = S.shots ? S.shots.findIndex((c) => t < c.to) : -1, C = S.shots ? S.shots[n] : S, t0 = n > 0 ? S.shots[n - 1].to : 0, k = ease((t - t0) / ((C.to || S.len) - t0), C.ease), { eye, look } = C; if (!S.shots || n === S.shots.length - 1) { eye[eye.length - 1] = goal.eye; look[look.length - 1] = goal.look; } play(); S.tick?.(Math.min(dt, 0.1), t, ents);
      camera.position.set(...along(eye, k, C.ks)); camera.lookAt(...along(look, k, C.ks));
      const i = S.lines.findIndex(([a, b]) => t >= a && t < b); if (i !== shown) { shown = i; if (i >= 0) line.textContent = S.lines[i][2]; line.classList.toggle('on', i >= 0); }
      return true;
    },
  };
}
