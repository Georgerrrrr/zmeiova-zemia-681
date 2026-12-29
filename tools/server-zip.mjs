// Готовата папка на официалния сървър: node, база, cloudflared и пускането. Играта сама си сваля и обновява останалото.
// node tools/server-zip.mjs <изходна папка>   (след npm --prefix official ci и node desktop/fetch-tunnel.mjs)
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(process.argv[2]), win = process.platform === 'win32', put = (from, to) => { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.cpSync(from, path.join(out, to), { recursive: true, verbatimSymlinks: true }); };
fs.rmSync(out, { recursive: true, force: true });
put('official/boot.mjs', 'boot.mjs'); put('official/obnova.js', 'official/obnova.js'); put('desktop/quick.js', 'desktop/quick.js'); put('official/node_modules', 'node_modules'); put('official/ПРОЧЕТИ.txt', 'ПРОЧЕТИ.txt');
put(process.execPath, win ? 'node.exe' : 'node'); put(`desktop/bin/${win ? 'win/cloudflared.exe' : 'linux/cloudflared'}`, win ? 'cloudflared.exe' : 'cloudflared'); if (win) put('official/server.bat', 'official-server.bat');
fs.writeFileSync(path.join(out, 'package.json'), '{"private":true,"type":"module"}\n');
