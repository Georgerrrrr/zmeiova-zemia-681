// Сваля cloudflared (Apache-2.0) за опаковане: точна версия с проверена контролна сума.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION = '2026.12.2', DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bin');
const FILES = {
  win: ['cloudflared-windows-amd64.exe', 'cloudflared.exe', '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'],
  linux: ['cloudflared-linux-amd64', 'cloudflared', '758796d8fdea3c095a6899865e50a7a80b99d12d63a6e0e881ac14dcb1da51c2'],
};
const sum = (b) => createHash('sha256').update(b).digest('hex');
for (const [os, [remote, local, want]] of Object.entries(FILES)) {
  const out = path.join(DIR, os, local);
  if (fs.existsSync(out) && sum(fs.readFileSync(out)) === want) continue;
  const r = await fetch(`https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/${remote}`);
  if (!r.ok) throw new Error(`${remote}: HTTP ${r.status}`);
  const body = Buffer.from(await r.arrayBuffer());
  if (sum(body) !== want) throw new Error(`${remote}: контролната сума не съвпада`);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, body, { mode: 0o755 });
  console.log(`${os}: cloudflared ${VERSION}, ${(body.length / 1e6).toFixed(0)} MB`);
}
