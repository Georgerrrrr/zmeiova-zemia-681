// Смята проходимите пътища на поръките за съпровождане → shared/data/paths.js. Пуска се след всяка промяна на света, с включените начала: START_ON=slav node --import ./tests/starts-on.mjs tools/geo/patishta.mjs
import fs from 'node:fs';
import { isOpen } from '../../shared/starts.js';
const F = new URL('../../shared/data/paths.js', import.meta.url), LIST = { ...(isOpen('veregava') ? { q_ver_vitan: ['vitan', 'veregava'], q_ver_koli: ['ratimir_mlad', 'ver_kolnik'] } : {}), q_on_danube: ['asparuh_ongal', 'noviodunum'], q_on_malka: ['dobryan', 'ongal'], q_e_kulin: ['kolobar_irtish', 'altar_madara'], q_e_kalinka: ['ribar_nestor', 'srebarna'], q_e_vardan: ['kapitan_diza', 'pobiti_kamani'], q_e_prokopii: ['letopisets_teofan', 'deultum'], q_e_kuber: ['bagatur_onglal', 'barrow_kazanlak'], q_e_ruzha: ['nestinarka_stana', 'beglik_tash'] };
const head = '// Сглобява се от tools/geo/patishta.mjs. Проходими точки [x, z] от даващия до мястото.\nexport const PATHS = ';
if (!fs.existsSync(F)) fs.writeFileSync(F, head + JSON.stringify(Object.fromEntries(Object.keys(LIST).map((k) => [k, [[0, 0]]]))) + ';\n');
const W = await import('../../shared/world.js'), { NPCS } = await import('../../shared/data/npcs.js'), { buildPathfinder } = await import('../../server/game/ai-path.js');
const wide = (x, z) => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8], [0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]].every(([u, v]) => W.isWalkable(x + u, z + v)); // да мине и човек с вързоп
const P = buildPathfinder({ ...W, isWalkable: wide }), out = {};
const clear = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d * 4) || 1; for (let k = 0; k <= n; k++) if (!W.isWalkable(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, 0.6)) return false; return true; };
for (const [id, [npc, to]] of Object.entries(LIST)) {
  const n = NPCS[npc], c = W.POIS[n.city], t = W.POIS[to]; let from = null;
  for (let r = 2; r < 30 && !from; r += 1) for (let a = 0; a < 6.28 && !from; a += 0.4) { const x = Math.round(c.x + n.x + Math.sin(a) * r), z = Math.round(c.z + n.z + Math.cos(a) * r); if (W.isWalkable(x, z)) from = { x, z }; }
  const job = P.find(from, { x: t.x, z: t.z, r: t.radius * 0.5 }); while (job.status === 'run') job.step(5000);
  const pts = [[from.x, from.z], ...job.points.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10])], keep = [pts[0]]; let i = 0;
  while (i < pts.length - 1) { let k = i + 1; while (k + 1 < pts.length && k - i < 30 && clear(pts[i], pts[k + 1])) k++; keep.push(pts[k]); i = k; }
  const end = keep.at(-1); let L = 0; for (let j = 1; j < keep.length; j++) L += Math.hypot(keep[j][0] - keep[j - 1][0], keep[j][1] - keep[j - 1][1]);
  out[id] = keep; console.log(id, job.status, 'точки', keep.length, 'метри', Math.round(L), 'до края', Math.round(Math.hypot(end[0] - t.x, end[1] - t.z)), 'радиус', t.radius);
}
fs.writeFileSync(F, head + JSON.stringify(out).replace(/\]\],/g, ']],\n  ').replace(/^\{/, '{\n  ').replace(/\}$/, ',\n}') + ';\n');
