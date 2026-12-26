// Пакет за бързото обновяване: всички файлове един след друг (igra-<версия>.pack) и списък с местата им (igra.json).
// Приложението тегли с Range само парчетата на сменените файлове. Ползване: node tools/pack-update.mjs <resources/game> <изходна папка>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [dir, out] = process.argv.slice(2), m = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8')), pack = `igra-${m.version}.pack`, files = {};
fs.mkdirSync(out, { recursive: true }); const fd = fs.openSync(path.join(out, pack), 'w'); let at = 0;
for (const [f, [sha, size]] of Object.entries(m.files)) {
  const raw = fs.readFileSync(path.join(dir, f)), gz = /\.(js|mjs|cjs|css|html|json|md|svg|txt|webmanifest)$/.test(f) ? zlib.gzipSync(raw, { level: 9 }) : null, b = gz && gz.length < raw.length * 0.9 ? gz : raw;
  if (raw.length !== size) throw new Error('Файлът се е сменил: ' + f);
  fs.writeSync(fd, b); files[f] = b === gz ? [sha, size, at, b.length, 1] : [sha, size, at, b.length]; at += b.length;
}
fs.closeSync(fd); fs.writeFileSync(path.join(out, 'igra.json'), JSON.stringify({ version: m.version, engine: m.engine, pack, size: at, files }));
console.log(`${pack}: ${Object.keys(files).length} файла, ${(at / 1e6).toFixed(1)} MB`);
