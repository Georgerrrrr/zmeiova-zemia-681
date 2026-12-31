// Играта за влизане през браузъра (docs/БРАУЗЪР.md): кодът в няколко файла с отпечатък в името, без копие на снимките и звука.
//   node tools/build-brauzar.mjs [--out=папка]     → dist/brauzar; server/index.js я дава на /igra/
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), CLIENT = path.join(ROOT, 'client');
const OUT = path.resolve(process.argv.find((a) => a.startsWith('--out='))?.slice(6) ?? path.join(ROOT, 'dist', 'brauzar'));
const inside = (dir, p) => p === dir || p.startsWith(dir + path.sep), slash = (p) => p.split(path.sep).join('/'), short = (b) => createHash('sha256').update(b).digest('hex').slice(0, 10);
if (inside(OUT, ROOT) || OUT === path.parse(OUT).root) throw new Error(`Отказвам да изтрия ${OUT}`);
const urlPath = (f) => slash(inside(CLIENT, f) ? path.relative(CLIENT, f) : path.relative(ROOT, f)), VENDOR = /[\\/]node_modules[\\/]/;

// Един отпечатък за всички снимки, модели и звук: влиза в адреса им, затова браузърът може да ги помни завинаги.
const sum = createHash('sha256'), list = fs.readdirSync(path.join(CLIENT, 'assets'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)).sort();
for (const f of list) sum.update(urlPath(f) + '\0').update(createHash('sha256').update(fs.readFileSync(f)).digest());
const A = 'a-' + sum.digest('hex').slice(0, 10);

const WORKER = /(new\s+Worker\(\s*new\s+URL\(\s*)(['"])([^'"]+)\2(\s*,\s*)import\.meta\.url/g, target = (from, spec) => path.resolve(path.dirname(from), spec);
const name = (f) => 'w-' + path.basename(f, '.js'), workers = new Map();
for (const f of fs.readdirSync(path.join(CLIENT, 'js'), { recursive: true })) if (f.endsWith('.js')) { const from = path.join(CLIENT, 'js', f); for (const m of fs.readFileSync(from, 'utf8').matchAll(WORKER)) { const w = target(from, m[3]), n = name(w); if (workers.has(n) && workers.get(n) !== w) throw new Error('два работника с едно име: ' + n); workers.set(n, w); } }

const built = {}; // работник → готовото му име
const urls = { name: 'urls', setup(b) {
  b.onResolve({ filter: /^(\.\.?\/|\/(js|shared|server|assets)\/)/ }, (a) => { // адресите са като в браузъра: client/ е коренът, излишните „../“ се изяждат
    if (a.kind === 'entry-point' || VENDOR.test(a.resolveDir)) return; const from = inside(CLIENT, a.resolveDir) ? path.relative(CLIENT, a.resolveDir) : path.relative(ROOT, a.resolveDir);
    const u = path.posix.join('/', a.path.startsWith('/') ? '' : slash(from), a.path).slice(1), file = path.join(/^(shared|server)\//.test(u) ? ROOT : CLIENT, u); return fs.existsSync(file) ? { path: file } : { errors: [{ text: 'Няма такъв файл: ' + file }] };
  });
  b.onLoad({ filter: /\.m?js$/ }, (a) => { if (VENDOR.test(a.path)) return; // import.meta.url сочи към мястото на изходния файл под адреса на снимките
    const src = fs.readFileSync(a.path, 'utf8').replace(WORKER, (_, head, q, spec, sep) => `${head}"./${built[name(target(a.path, spec))] || '?'}"${sep}import.meta\0url`);
    return { loader: 'js', contents: src.replaceAll('import.meta.url', `new URL(${JSON.stringify(`../${A}/${urlPath(a.path)}`)}, import.meta.url).href`).replaceAll('import.meta\0url', 'import.meta.url') };
  });
} };
fs.rmSync(OUT, { recursive: true, force: true }); const B = path.join(OUT, 'b'); fs.mkdirSync(B, { recursive: true });
const make = (entryPoints, format, splitting) => build({ absWorkingDir: ROOT, entryPoints, entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', outdir: B, bundle: true, splitting, format, platform: 'browser', target: 'es2022', minify: true, legalComments: 'eof', charset: 'utf8', metafile: true, plugins: [urls], logLevel: 'error' });
const outs = (r) => Object.entries(r.metafile.outputs).map(([f, o]) => [path.basename(f), o]), entry = (r, n) => outs(r).find(([, o]) => o.entryPoint && path.basename(o.entryPoint, '.js') === n)[0];
for (const [n, f] of workers) { const mod = !/hd-worker/.test(n); built[n] = entry(await make({ [n]: f }, mod ? 'esm' : 'iife', false), path.basename(f, '.js')); } // hd-worker е обикновен, не модул
const main = await make({ main: path.join(CLIENT, 'js', 'main.js') }, 'esm', true), mainFile = entry(main, 'main');

/** Това, без което играта не тръгва: главният файл и всичко, което внася веднага. */
const first = new Set(), walk = (f) => { if (first.has(f)) return; first.add(f); for (const i of main.metafile.outputs[path.relative(ROOT, path.join(B, f)).split(path.sep).join('/')].imports) if (i.kind === 'import-statement') walk(path.basename(i.path)); }; walk(mainFile);
const css = fs.readFileSync(path.join(CLIENT, 'css', 'ui.css'), 'utf8').replaceAll('../assets/', `../../../${A}/assets/`), C = `b/${short(css)}/css`; fs.cpSync(path.join(CLIENT, 'css'), path.join(OUT, C), { recursive: true }); fs.writeFileSync(path.join(OUT, C, 'ui.css'), css);
let html = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8');
const cut = (re, to) => { if (!re.test(html)) throw new Error('index.html се е сменил: ' + re); html = html.replace(re, to); };
cut(/<script type="importmap">[\s\S]*?<\/script>\n?/, ''); cut(/<link rel="manifest"[^>]*>\n?/, ''); cut(/\.\/css\/ui\.css/, `./${C}/ui.css`); cut(/\.\/assets\/app\//, `./${A}/assets/app/`);
const need = [...first].map((f) => ['./b/' + f, fs.statSync(path.join(B, f)).size, zlib.gzipSync(fs.readFileSync(path.join(B, f))).length]); for (const f of ['human', 'kosi', 'anim', 'mat']) { const p = path.join(CLIENT, 'assets', 'models', f + '.bin'); if (fs.existsSync(p)) need.push([`./${A}/assets/models/${f}.bin`, fs.statSync(p).size, fs.statSync(p).size]); }
const boot = `${fs.readFileSync(path.join(ROOT, 'tools', 'brauzar-start.js'), 'utf8')}\nzaredi(${JSON.stringify(need)}, './b/${mainFile}');\n`, bootFile = `b/start-${short(boot)}.js`; fs.writeFileSync(path.join(OUT, bootFile), boot);
cut(/<script type="module" src="\.\/js\/main\.js"><\/script>/, `<script type="module" src="./${bootFile}"></script>`); cut(/<\/style>/, '  #boot{background:linear-gradient(#0b0908b3,#0b0908b3),url(../p/kartina-1.webp) 39% 40%/cover #140d07!important;text-shadow:0 1px 6px #000}\n  #boot i{height:5px!important;border-radius:3px}\n  #boot i.live::after{width:var(--p,0%);animation:none;transition:width .2s}\n</style>');
if (/(src|href)=["'](\/|https?:)/.test(html)) throw new Error('index.html: абсолютен адрес'); fs.writeFileSync(path.join(OUT, 'index.html'), html); fs.writeFileSync(path.join(OUT, 'paket.json'), JSON.stringify({ assets: A }));
const all = fs.readdirSync(B, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name)), gz = (l) => (l.reduce((s, f) => s + zlib.gzipSync(fs.readFileSync(f)).length, 0) / 1e6).toFixed(2);
console.log(`dist/brauzar: ${all.length} файла, ${gz(all)} MB свити; за старт ${first.size} файла, ${gz([...first].map((f) => path.join(B, f)))} MB; снимки и звук ${A}`);
