// Мери кога се появява адресът на всеки от няколко тунела (без игра): закъснява ли, или изобщо не идва.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { spawn } from 'node:child_process';
import { parseTunnel, published } from '../../desktop/tunnel.js';
const win = process.platform === 'win32', bin = path.resolve('desktop/bin', win ? 'win/cloudflared.exe' : 'linux/cloudflared'), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const srv = http.createServer((q, r) => r.end('ok')); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); if (!fs.existsSync(bin)) throw new Error('няма cloudflared');
const one = async (n, extra) => { await wait(n * 6000); const st = {}, t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(1), p = spawn(bin, ['tunnel', '--no-autoupdate', ...extra, '--url', `http://127.0.0.1:${srv.address().port}`]); let text = '', got = 0, up = 0;
  const rd = (d) => { text += d; parseTunnel(st, text); if (st.url && !got) got = at(); if (st.up && !up) up = at(); }; p.stdout.on('data', rd); p.stderr.on('data', rd);
  while (Date.now() - t0 < 25000 && !(st.url && st.up)) await wait(200); if (!st.url) { console.log(n, 'без адрес', text.split('\n').filter((l) => /ERR|429|500/.test(l)).join(' ').slice(0, 300)); return p.kill(); }
  let dns = null, open = null, err = ''; while (Date.now() - t0 < 150000 && open === null) { if (dns === null && await published(new URL(st.url).hostname).catch((e) => { err = e.code || e.message; return false; })) dns = at(); if (dns !== null && await fetch(st.url, { signal: AbortSignal.timeout(4000) }).then((r) => r.ok, () => false)) open = at(); if (open === null) await wait(1000); }
  console.log(`${n}${extra.length ? ' ' + extra.join(' ') : ''}: адрес ${got} s, връзка ${up} s, в DNS ${dns ?? 'НЕ ДОЙДЕ ' + err}, отворен ${open ?? 'НЕ'}`); p.kill(); };
await Promise.all([0, 1, 2, 3, 4, 5].map((n) => one(n, n % 2 ? ['--protocol', 'http2'] : []))); process.exit(0);
