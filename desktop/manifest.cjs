// Списък на файловете в играта (game.json), по който бързото обновяване знае кое се е сменило. Пуска се от electron-builder след подреждането на файловете.
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** Отпечатък на обвивката: смени ли се, бързото обновяване не стига и се тегли цял инсталатор. */
function engine() {
  // Z681_STORE: версията на играта в пакета за Microsoft Store (там пакетът е 1.3.x, защото магазинът не приема 0.x)
  // Z681_ENGINE: само за проверката на пълното обновяване в CI
  const text = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n'), lock = JSON.parse(text('package-lock.json')).packages;
  return sha([text('boot.js'), text('fetch-tunnel.mjs'), lock['node_modules/electron'].version, lock['node_modules/electron-updater'].version, process.env.Z681_ENGINE || ''].join('\0')).slice(0, 16);
}
function list(dir) {
  const files = {};
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else { const rel = path.relative(dir, f).split(path.sep).join('/'); if (rel === 'game.json') continue; const b = fs.readFileSync(f); files[rel] = [sha(b), b.length]; } } })(dir);
  return files;
}
exports.engine = engine;
exports.default = async ({ appOutDir, packager }) => {
  const res = fs.existsSync(path.join(appOutDir, 'resources')) ? path.join(appOutDir, 'resources') : path.join(appOutDir, `${packager.appInfo.productFilename}.app`, 'Contents', 'Resources'), dir = path.join(res, 'game');
  fs.writeFileSync(path.join(dir, 'game.json'), JSON.stringify({ version: process.env.Z681_STORE || packager.appInfo.version, engine: engine(), files: list(dir) }));
};
