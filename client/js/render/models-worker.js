// Строи моделите извън главната нишка: един подробен модел отнема десетки милисекунди и иначе спира картината.
// server/index.js заменя 'three' с пълния адрес в models-*.js, защото import map не важи в Worker; esbuild го прави сам.
import { setAnat } from './models-anat.js';
import { setKosi } from './models-kosi.js';
import { make } from './models-build.js';

self.onmessage = ({ data: { anat, kosi, id, job, q } }) => {
  if (anat) { setAnat(anat); if (kosi) setKosi(kosi); return; }
  try {
    const g = make(job, q).build(), A = {};
    for (const [k, a] of Object.entries(g.attributes)) A[k] = [a.array, a.itemSize, a.normalized];
    self.postMessage({ id, A, i: g.index.array, body: g.userData.body || null }, [...Object.values(A).map((a) => a[0].buffer), g.index.array.buffer]);
  } catch (e) { self.postMessage({ id, err: String(e?.message || e) }); }
};
