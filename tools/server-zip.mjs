// Готовата папка на официалния сървър: node, база, cloudflared и пускането. Играта сама си сваля и обновява останалото.
// node tools/server-zip.mjs <изходна папка>   (след npm --prefix official ci и node desktop/fetch-tunnel.mjs)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const out = path.resolve(process.argv[2]), win = process.platform === 'win32';
/** Файл по файл: fs.cpSync на цяла папка под Windows се чупи при път с кирилица. Връзките (Linux) остават относителни. */
function copy(from, to) {
  const st = fs.lstatSync(from); fs.mkdirSync(path.dirname(to), { recursive: true });
  if (st.isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to); else if (st.isDirectory()) { fs.mkdirSync(to, { recursive: true }); for (const n of fs.readdirSync(from)) copy(path.join(from, n), path.join(to, n)); } else fs.copyFileSync(from, to);
}
const put = (from, to) => copy(from, path.join(out, to));
fs.rmSync(out, { recursive: true, force: true });
put('official/boot.mjs', 'boot.mjs'); put('official/obnova.js', 'official/obnova.js'); put('desktop/quick.js', 'desktop/quick.js'); put('official/node_modules', 'node_modules'); put('official/ПРОЧЕТИ.txt', 'ПРОЧЕТИ.txt');
put(process.execPath, win ? 'node.exe' : 'node'); put(`desktop/bin/${win ? 'win/cloudflared.exe' : 'linux/cloudflared'}`, win ? 'cloudflared.exe' : 'cloudflared'); if (win) put('official/server.bat', 'official-server.bat');
if (win) { // програмата с иконката до часовника; компилаторът е част от Windows
  const net = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
  execFileSync(path.join(net, 'csc.exe'), ['/nologo', '/target:winexe', '/platform:anycpu', '/optimize+', '/codepage:65001', '/win32icon:' + path.resolve('desktop/build/icon.ico'), '/r:System.dll,System.Drawing.dll,System.Windows.Forms.dll', '/out:' + path.join(out, 'Zemia681-server.exe'), path.resolve('official/Server.cs')], { stdio: 'inherit' });
}
fs.writeFileSync(path.join(out, 'package.json'), '{"private":true,"type":"module"}\n');
for (const f of ['node_modules/pg/package.json', 'boot.mjs']) if (!fs.existsSync(path.join(out, f))) throw new Error('липсва ' + f);
