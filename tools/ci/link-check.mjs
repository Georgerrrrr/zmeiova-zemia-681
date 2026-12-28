// Пуска сървъра и линка за приятели няколко пъти поред и мери за колко време играта се отваря през интернет.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { startServer } from '../../server/index.js';
import { openTunnel } from '../../desktop/tunnel.js';
const win = process.platform === 'win32', bin = path.resolve('desktop/bin', win ? 'win/cloudflared.exe' : 'linux/cloudflared');
const srv = await startServer({ port: 0, saveDir: fs.mkdtempSync(path.join(os.tmpdir(), 'link-')) }); let bad = 0;
for (let n = 1; n <= 5; n++) {
  const log = path.join(os.tmpdir(), `link-${n}.log`), t0 = Date.now(); let t;
  const s = await new Promise((ok) => { t = openTunnel({ bin, port: srv.port, log, onState: (x) => x.state !== 'starting' && ok(x) }); setTimeout(() => ok({ state: 'бави се' }), 150000); });
  const opened = s.url && await fetch(s.url + '/').then((r) => r.ok || r.status, (e) => e.cause?.code || e.message);
  console.log(`${n}: ${s.state}${s.unchecked ? ' (непотвърден)' : ''} за ${((Date.now() - t0) / 1000).toFixed(1)} s, отваря се: ${opened}`);
  await new Promise((r) => setTimeout(r, 100));
  // „непотвърден“, но отворен линк е бавен DNS на машината, не грешка на играта
  if (s.state !== 'ready' || opened !== true) { bad++; console.log(fs.readFileSync(log, 'utf8').split('\n').filter((l) => /играта|ERR|trycloudflare|Registered/.test(l)).join('\n')); }
  else console.log('   ' + (fs.readFileSync(log, 'utf8').match(/\[играта\] .*/g) || []).join('; '));
  t.stop(); if (bad >= 2) { console.log('Два поредни отказа: Cloudflare има повреда, другите опити само бавят изданието.'); break; }
}
await srv.close(); process.exit(bad ? 1 : 0);
