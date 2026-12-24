// Заявки към worker с резервен вариант на главната нишка.
function channel() {
  let w = null, dead = false, seq = 0; const wait = new Map(); let chain = Promise.resolve();
  const inline = (q) => (chain = chain.then(async () => {
    await new Promise((r) => setTimeout(r, 0));
    if (q.kind === 'music') return (await import('./composer.js')).compose(q.name, q.index, q.seed);
    return (await import('./sfx.js')).renderSfx(q.name, q.variant);
  }).catch(() => null));
  const fail = () => { if (dead) return; dead = true; try { w?.terminate(); } catch { /* вече е спрян */ } w = null; for (const { q, res } of wait.values()) inline(q).then(res); wait.clear(); };
  try {
    w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.onerror = fail;
    w.onmessage = ({ data }) => { if (data.ready) return; const p = wait.get(data.id); if (!p) return; wait.delete(data.id); if (data.err) console.warn('[звук]', p.q.name, data.err); p.res(data.ok || null); };
  } catch { dead = true; }
  return (q) => (dead ? inline(q) : new Promise((res) => { q.id = ++seq; wait.set(q.id, { q, res }); w.postMessage(q); }));
}
/** Два канала, за да не чакат ефектите рендирането на музика. */
export function createPool() { const s = channel(), m = channel(); return { sfx: (name, variant) => s({ kind: 'sfx', name, variant }), music: (name, index, seed) => m({ kind: 'music', name, index, seed }) }; }
