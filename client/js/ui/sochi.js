// Знакът в света: къде точно е следващото място от началната история и колко метра остават. Извън екрана застава на ръба и сочи натам.
import { h, setText, setShown } from './dom.js';
import { T } from '../i18n/index.js';
import { questHelp } from '../core/questhelp.js';
import { QUESTS } from '../../shared/data/index.js';
import { heightAt } from '../../shared/world.js';
import { onScreen } from '../../shared/sochi.js';

export function createSochi({ state }) {
  const ar = h('i'), ds = h('b'), say = h('span'), el = h('div', { class: 'sochi', hidden: true, 'aria-hidden': 'true' }, say, ds, ar); let to = null, y = 0;
  return { el,
    /** Няколко пъти в секунда: коя е целта. */
    find() {
      const m = state.me, a = m && !m.dead && !m.polet && !m.dungeon && m.quests?.active.find((q) => QUESTS[q.id]?.spine), s = a && questHelp().find((q) => q.id === a.id)?.spots[0], d = s ? Math.hypot(s.x - state.pos.x, s.z - state.pos.z) : 0;
      to = s && d > Math.max(3, Math.min(s.r || 0, 12)) ? s : null; setShown(el, !!to); if (!to) return; y = heightAt(s.x, s.z) + 2.4; setText(ds, T('{n} м', { n: Math.round(d) })); setText(say, m.put?.k === 'toplo' ? T('Стопли яйцето тук') : '');
    },
    /** Всеки кадър: мястото върху екрана. */
    draw() {
      const c = to && globalThis.__game?.camera; if (!c) return; const V = c.matrixWorldInverse.elements, P = c.projectionMatrix.elements, { x, z } = to, v = [0, 1, 2].map((i) => V[i] * x + V[i + 4] * y + V[i + 8] * z + V[i + 12]), q = onScreen([P[0] * v[0] + P[8] * v[2], P[5] * v[1] + P[9] * v[2], -v[2]], innerWidth, innerHeight);
      el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`; ar.style.transform = `rotate(${q.a.toFixed(3)}rad)`;
    } };
}
