// Истинският Worker (workerd чрез miniflare) пред истинския сървър на играта: за проверките на влизането през браузъра.
// MINIFLARE: папка node_modules, в която има miniflare (идва с wrangler).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startServer } from '../../server/index.js';
import { doorKey } from '../../server/vrata.js';
import { serverKey, signed, signedDoor } from '../../official/objava.js';

export const TAEN = 'https://taen-domeyn.example.com', OBSHT = '2a06:98c0:3600::103', C = path.resolve(import.meta.dirname, '..', '..', 'cloud'); // OBSHT: адресът, който Cloudflare дава за всяка заявка от Worker към чужда зона
export async function start({ dir, port = 0, web = 0, on = true }) {
  const { Miniflare, convertV4MiniflareOptions: v4 = (o) => o, fetch: mf, Response: R } = createRequire(path.join(path.resolve(process.env.MINIFLARE), 'x.js'))('miniflare'); fs.mkdirSync(dir, { recursive: true });
  const door = doorKey(dir), { key, code } = serverKey(dir), srv = await startServer({ port, host: '127.0.0.1', saveDir: dir, official: true, door }), log = [], seen = [];
  const w = new Miniflare(v4({ host: '127.0.0.1', port: web, handleRuntimeStdio: (o, e) => { for (const s of [o, e]) s.on('data', (d) => log.push(String(d))); }, workers: [{ name: 'priyateli', modulesRoot: C, modules: ['priyateli-worker.js', 'priyateli-stranici.js', 'brauzar.js', 'pokana.webp'].map((f) => ({ type: f.endsWith('.js') ? 'ESModule' : 'Data', path: path.join(C, f) })), compatibilityDate: '2026-06-01',
    bindings: { OFFICIAL_KEY: code, BRAUZAR: on ? '1' : '0' }, durableObjects: { ZALA: { className: 'Zala', useSQLite: true }, SKLAD: { className: 'Sklad', useSQLite: true } },
    async outboundService(req) { // тунелът: всичко навън стига до сървъра с общия адрес, както е в Cloudflare
      const u = new URL(req.url); seen.push(u.origin + u.pathname); if (u.origin !== TAEN) return new R('чужд адрес', { status: 599 }); if (kit.mode === 'down') return new R(`<html>Error 1033 ${TAEN}</html>`, { status: 530, headers: { 'Content-Type': 'text/html' } }); if (kit.mode === 'away') return new R(null, { status: 302, headers: { Location: TAEN + '/tam' } });
      const h = new Headers(req.headers); h.delete('host'); h.set('cf-connecting-ip', OBSHT); h.set('cf-worker', 'workers.dev'); return mf(`http://127.0.0.1:${srv.port}${u.pathname}${u.search}`, { method: req.method, headers: h, body: req.method === 'POST' ? await req.arrayBuffer() : undefined, redirect: 'manual' });
    } }] }));
  const at = (await w.ready).origin, post = async (p, m) => (await fetch(at + p, { method: 'POST', body: JSON.stringify(m), headers: { 'Content-Type': 'application/json' } })).json();
  const kit = { at, srv, log, seen, door, key, mode: '', post, announce: async () => [await post('/official', signed(key, TAEN)), await post('/official/vrata', signedDoor(key, door))], async stop() { await w.dispose(); await srv.close(); } }; return kit;
}
