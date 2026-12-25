// Гост с инсталирана игра: тежките файлове (HD текстури, гласове, музика) идват от неговия диск, а не през интернета на домакина.
// Файл се взима от диска само ако е същият и при домакина: гласовете са с хеш в името, останалите се сверяват по размер.
import fs from 'node:fs';
import path from 'node:path';

const TYPE = { '.webp': 'image/webp', '.mp3': 'audio/mpeg' }, HEAVY = /^\/assets\/(hd|voice\/[a-z]{2}|audio\/music)\/([\w.-]+\.(?:webp|mp3))$/;

/** Път на заявката → файл на диска или null. */
export function localFile(assets, pathname) {
  const m = HEAVY.exec(pathname); if (!m || m[2].startsWith('.')) return null;
  const f = path.join(assets, ...m[1].split('/'), m[2]); return fs.existsSync(f) ? f : null;
}

/** Пуска подмяната за един адрес; връща функция, която я маха. */
export function useLocalAssets(session, origin, assets) {
  const scheme = new URL(origin).protocol.slice(0, -1), pass = (req) => session.fetch(req, { bypassCustomProtocolHandlers: true }), stats = { local: 0, remote: 0 };
  const same = async (url, f) => {
    if (url.pathname.startsWith('/assets/voice/')) return true;
    const r = await session.fetch(url.href, { method: 'HEAD', bypassCustomProtocolHandlers: true, signal: AbortSignal.timeout(10000) });
    const size = /^(?:W\/)?"([0-9a-z]+)-/.exec(r.headers.get('etag') || '')?.[1];
    return r.ok && !!size && parseInt(size, 36) === fs.statSync(f).size;
  };
  session.protocol.handle(scheme, async (req) => {
    const url = new URL(req.url);
    if (url.origin === origin && req.method === 'GET') {
      const f = localFile(assets, url.pathname);
      if (f) try {
        if (await same(url, f)) { const b = await fs.promises.readFile(f); stats.local += b.length; return new Response(b, { headers: { 'Content-Type': TYPE[path.extname(f)], 'Content-Length': String(b.length), 'Cache-Control': 'no-store' } }); }
      } catch { /* взима се от домакина */ }
      if (HEAVY.test(url.pathname)) stats.remote++;
    }
    return pass(req);
  });
  return { stats, off() { session.protocol.unhandle(scheme); } };
}
