// Пробната версия е отделна от истинската: нищо от нея не влиза в приложението, а в нея няма обновяване, приятели и официален свят.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../server/index.js';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'), P = ['main.js', 'svyat.js', 'lenta.js'].map((f) => read('desktop/proba/' + f)), yml = read('desktop/electron-builder.proba.yml');

test('помощникът „Следващ ден“ го няма в истинското приложение', () => {
  for (const f of ['desktop/electron-builder.yml', 'desktop/electron-builder.store.yml', 'desktop/main.js', 'desktop/boot.js', 'desktop/server-host.js', 'desktop/package.json', 'official/run.js', '.github/workflows/windows.yml', '.github/workflows/store.yml']) assert.doesNotMatch(read(f), /proba\/|electron-builder\.proba|svyat\.js|lenta\.js|probaDen/, f);
  const walk = (d) => fs.readdirSync(new URL('../' + d, import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : /\.(js|html)$/.test(e.name) ? [d + '/' + e.name] : []));
  for (const f of [...walk('client/js'), ...walk('server'), 'client/index.html']) assert.doesNotMatch(read(f), /probaDen|#proba=|Следващ ден/, f);
  assert.doesNotMatch(read('desktop/main.js') + read('desktop/server-host.js') + read('official/run.js'), /startServer\([^)]*\bnow\b/); // часовникът се мести само в пробата
});

test('в пробата няма обновяване, приятели, официален свят и zemia681://', () => {
  for (const s of P) { assert.doesNotMatch(s, /from '[^']*(updater|quick|friends|tunnel|direct|reports|place|local-assets)\.js'|electron-updater|setAsDefaultProtocolClient|workers\.dev|https:\/\/|openExternal|net\.fetch/); }
  assert.match(P[0], /'Zemia681-Proba'/); assert.match(P[0], /PORT = 18681/); assert.match(P[1], /host: '127\.0\.0\.1'/);
  assert.match(yml, /^appId: bg\.zmeiova\.zemia681\.proba$/m); assert.doesNotMatch(read('desktop/electron-builder.yml'), /^appId: bg\.zmeiova\.zemia681\.proba$/m); assert.match(yml, /^publish: null$/m); assert.doesNotMatch(yml, /cloudflared|brauzar|official|extends|protocols/);
  const wf = read('.github/workflows/proba.yml'); assert.match(wf, /permissions: \{ contents: read \}/); assert.doesNotMatch(wf, /gh release|secrets\.|contents: write|wrangler|igra\.json"|GH_TOKEN/); assert.match(wf, /branches: \[claude\/proba\]/);
});

test('часовникът на света се мести само който го подаде', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proba-')), srv = await startServer({ port: 0, host: '127.0.0.1', saveDir: dir, now: () => Date.now() + 5 * 86400e3 });
  try { assert.equal((await fetch(`http://127.0.0.1:${srv.port}/world`)).status, 200); } finally { await srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});
