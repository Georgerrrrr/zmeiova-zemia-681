// Гост с инсталирана игра: файловете идват от неговия диск, а не от сървъра. Стотина играчи не бива да теглят от един компютър.
// Същата версия на сървъра и на приложението: всичко (код, модели, картинки, звук), без нито една заявка. През мрежата минават само началната страница (с нейните правила за сигурност) и самата игра.
// Различна версия: само тежкото, и то ако е същото и при домакина. Гласовете са с хеш в името, останалото се сверява по размер.
import fs from 'node:fs';
import path from 'node:path';

const TYPE = { webp: 'image/webp', png: 'image/png', svg: 'image/svg+xml', ico: 'image/x-icon', mp3: 'audio/mpeg', bin: 'application/octet-stream', json: 'application/json; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', ttf: 'font/ttf' };
const HEAVY = /^\/assets\/(hd|voice\/[a-z]{2}|audio\/music)\/([\w.-]+\.(?:webp|mp3))$/, extOf = (f) => path.extname(f).slice(1).toLowerCase();
/** Както ги раздава server/index.js (MOUNTS); tests/launcher.test.js пази двете еднакви. */
const MOUNTS = [['/shared/', 'shared'], ['/vendor/three/', 'node_modules/three'], ['/server/game/', 'server/game'], ['/', 'client']];
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; media-src 'self'; connect-src 'self'; worker-src 'self'";

/** Тежък файл → път на диска или null. */
export function localFile(assets, pathname) {
  const m = HEAVY.exec(pathname); if (!m || m[2].startsWith('.')) return null;
  const f = path.join(assets, ...m[1].split('/'), m[2]); return fs.existsSync(f) ? f : null;
}
/** Всеки файл на играта без страницата → път на диска или null. */
export function ownFile(root, pathname) {
  let p; try { p = decodeURIComponent(pathname); } catch { return null; }
  if (!p.startsWith('/') || /[\\\0]/.test(p) || p.split('/').some((s, i) => i && (!s || s.startsWith('.'))) || !TYPE[extOf(p)] || p === '/sw.js') return null;
  const [m, d] = MOUNTS.find(([q]) => p.startsWith(q)), dir = path.join(root, d), f = path.join(dir, p.slice(m.length));
  try { return f.startsWith(dir + path.sep) && fs.statSync(f).isFile() ? f : null; } catch { return null; }
}
/** Съдържанието, както би го дал сървърът: в Worker няма import map, затова там 'three' е с пълен адрес. */
export async function ownBody(f) {
  const b = await fs.promises.readFile(f); return /[\\/]client[\\/]js[\\/]render[\\/]models-[\w-]+\.js$/.test(f) ? Buffer.from(b.toString('utf8').replace("from 'three'", "from '/vendor/three/build/three.module.js'")) : b;
}

/** Пуска подмяната за един адрес; връща функция, която я маха. game() → {dir, version}: играта на диска, която бързото обновяване може да смени. */
export function useLocalAssets(session, origin, game) {
  const scheme = new URL(origin).protocol.slice(0, -1), pass = (req) => session.fetch(req, { bypassCustomProtocolHandlers: true }), stats = { local: 0, remote: 0, twin: false }; let twin = null;
  // Пита се при всяко отваряне на страницата: сървърът може да се е обновил междувременно.
  const ask = async () => { twin = null; try { const r = await session.fetch(origin + '/world', { bypassCustomProtocolHandlers: true, cache: 'no-store', signal: AbortSignal.timeout(5000) }), v = r.ok && (await r.json()).version, g = game(); if (v && v === g.version) twin = g.dir; } catch { /* файловете идват от сървъра, както досега */ } stats.twin = !!twin; };
  const same = async (url, f) => {
    if (url.pathname.startsWith('/assets/voice/')) return true;
    const r = await session.fetch(url.href, { method: 'HEAD', bypassCustomProtocolHandlers: true, signal: AbortSignal.timeout(10000) });
    const size = /^(?:W\/)?"([0-9a-z]+)-/.exec(r.headers.get('etag') || '')?.[1];
    return r.ok && !!size && parseInt(size, 36) === fs.statSync(f).size;
  };
  session.protocol.handle(scheme, async (req) => {
    const url = new URL(req.url);
    if (url.origin === origin && (req.method === 'GET' || req.method === 'HEAD')) {
      if (url.pathname === '/') await ask();
      const own = twin && ownFile(twin, url.pathname), f = own || (req.method === 'GET' && localFile(path.join(game().dir, 'client', 'assets'), url.pathname));
      if (f) try {
        if (own || await same(url, f)) { const b = await ownBody(f); stats.local += b.length; return new Response(req.method === 'HEAD' ? null : b, { headers: { 'Content-Type': TYPE[extOf(f)], 'Content-Length': String(b.length), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': CSP } }); }
      } catch { /* взима се от домакина */ }
      stats.remote++;
    }
    return pass(req);
  });
  return { stats, off() { session.protocol.unhandle(scheme); } };
}
