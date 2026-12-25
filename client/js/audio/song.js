// Песен за хорото по избор на играча: файлът остава само на неговия компютър (IndexedDB) и не се праща никъде.
import { T, addDict } from '../../../shared/i18n.js';
addDict('en', {
  'Избери звуков файл (mp3, ogg, m4a, wav).': 'Choose an audio file (mp3, ogg, m4a, wav).', 'Файлът е празен.': 'The file is empty.', 'Файлът е твърде голям: най-много {n} MB.': 'The file is too large: {n} MB at most.',
  'Песента не може да се изсвири. Опитай с mp3 или ogg.': 'This song cannot be played. Try an mp3 or ogg file.', 'Песента е твърде кратка: нужни са поне {n} секунди.': 'The song is too short: it needs at least {n} seconds.', 'Моята песен': 'My song',
});
const M = { type: 'Избери звуков файл (mp3, ogg, m4a, wav).', empty: 'Файлът е празен.', big: 'Файлът е твърде голям: най-много {n} MB.', bad: 'Песента не може да се изсвири. Опитай с mp3 или ogg.', short: 'Песента е твърде кратка: нужни са поне {n} секунди.', mine: 'Моята песен' };
const MAX_MB = 40, MIN_SEC = 5, DB = 'z681.audio', STORE = 'horo';
const fail = (code, v) => Object.assign(new Error(T(M[code], v)), { code });

function idb(mode, fn) {
  return new Promise((res, rej) => {
    const o = indexedDB.open(DB, 1); o.onupgradeneeded = () => o.result.createObjectStore(STORE); o.onerror = () => rej(o.error); o.onblocked = () => rej(new Error('blocked'));
    o.onsuccess = () => { const db = o.result, t = db.transaction(STORE, mode), r = fn(t.objectStore(STORE)); t.oncomplete = () => { db.close(); res(r.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; };
  });
}
const duration = (url) => new Promise((res, rej) => {
  const el = new Audio(), done = (f, v) => { clearTimeout(to); el.onloadedmetadata = el.onerror = null; el.removeAttribute('src'); el.load(); f(v); }, to = setTimeout(() => done(rej, fail('bad')), 8000);
  el.preload = 'metadata'; el.onloadedmetadata = () => done(res, el.duration); el.onerror = () => done(rej, fail('bad')); el.src = url;
});
/** Изравнява силата с нашата музика: записите обикновено са много по-силни. Дългите се пускат с обща стойност. */
async function gainOf(blob, sec) {
  if (sec > 900 || !globalThis.OfflineAudioContext) return 0.4;
  try {
    const b = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await blob.arrayBuffer()), d = b.getChannelData(0); let s = 0, n = 0;
    for (let i = 0; i < d.length; i += 5) { s += d[i] * d[i]; n++; } return Math.max(0.15, Math.min(1.6, 0.125 / (Math.sqrt(s / n) || 0.3)));
  } catch { return 0.4; }
}

export function createSong(onChange) {
  let cur = null, saved = false, ver = 0;
  const use = (r) => { const old = cur; cur = r && { ...r, url: URL.createObjectURL(r.blob) }; onChange(cur); if (old) setTimeout(() => URL.revokeObjectURL(old.url), 4000); };
  const ready = (async () => { try { const r = await idb('readonly', (s) => s.get('song')); if (r?.blob && !ver) { saved = true; use(r); } } catch { /* без хранилище: нищо запазено */ } return cur?.name || null; })();
  return {
    ready, get name() { return cur?.name || null; }, get saved() { return !!cur && saved; }, get song() { return cur; },
    /** → Promise с името (null при махане) или Error с готов за показване текст. Старата песен остава, ако новата не става. */
    async set(file) {
      const my = ++ver;
      if (file == null) { use(null); saved = false; try { await idb('readwrite', (s) => s.delete('song')); } catch { /* няма какво да се трие */ } return null; }
      if (!(file instanceof Blob)) throw fail('type');
      if (!file.size) throw fail('empty'); if (file.size > MAX_MB * 1e6) throw fail('big', { n: MAX_MB });
      if (file.type && !/^(audio|video)\/|octet-stream|ogg/.test(file.type)) throw fail('type');
      const url = URL.createObjectURL(file); let sec; try { sec = await duration(url); } finally { URL.revokeObjectURL(url); }
      if (sec < MIN_SEC) throw fail('short', { n: MIN_SEC });
      // копие в паметта: избраният файл може после да бъде преместен или изтрит
      let blob; try { blob = new Blob([await file.arrayBuffer()], { type: file.type }); } catch { throw fail('bad'); }
      const r = { name: String(file.name || T(M.mine)).replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 80), blob, gain: await gainOf(blob, sec) };
      if (my !== ver) return cur?.name || null; // междувременно е избрана друга
      use(r); saved = false;
      try { await idb('readwrite', (s) => s.put(r, 'song')); saved = true; } catch (e) { console.warn('[звук] песента е само до затварянето на играта:', e?.name || e); }
      return r.name;
    },
  };
}
