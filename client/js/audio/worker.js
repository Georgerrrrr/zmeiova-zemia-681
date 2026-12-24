// Рендира звук извън главната нишка. Съобщения: {id, kind:'sfx'|'music', name, variant|index, seed}.
import { renderSfx } from './sfx.js';
import { compose } from './composer.js';
self.onmessage = ({ data: q }) => {
  try {
    if (q.kind === 'music') { const s = compose(q.name, q.index, q.seed); self.postMessage({ id: q.id, ok: s }, [s.L.buffer, s.R.buffer]); }
    else { const s = renderSfx(q.name, q.variant); self.postMessage({ id: q.id, ok: s }, [s.b.buffer]); }
  } catch (e) { self.postMessage({ id: q.id, err: String(e) }); }
};
self.postMessage({ ready: true });
