// Границата на героя: кои земи е спечелил. Смята я само сървърът, от изпълнените поръки; клиентът я получава и рисува.
import { landsWon, restoreLands } from '../../shared/lands.js';
import { LANDS } from '../../shared/data/lands.js';
import { tx } from './text.js';

export function installLands(G) {
  const { world } = G, toSave = G.toSave;
  G.toSave = (p) => ({ ...toSave(p), lands: p.lands }); // записът на героя носи и границата му
  const doneOf = (p) => [...p.quests.done, ...(p.oldDone || [])];
  /** При влизане: границата от записа, а за стар герой без нея от поръките му. */
  G.landsEnter = (p) => { p.lands = restoreLands(G.chars.get(p.charId)?.lands, doneOf(p), p.start); };
  /** След предадена поръка: ново ли е нещо по границата. */
  G.landsCheck = (p) => {
    for (const id of landsWon(p.quests.done)) if (!p.lands.includes(id)) {
      p.lands = restoreLands([...p.lands, id], doneOf(p), p.start); world.dirty(p, 'lands');
      world.toast(p, tx('Спечелена земя: {land}, {year} г.', { year: LANDS[id].year, land: ['LANDS', id] }), 'boss');
    }
  };
}
