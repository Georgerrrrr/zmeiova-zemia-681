// Соло версия: цялата игра (клиент + сървърна логика) като статична папка dist/solo, без сървър и външни заявки.
//   node tools/build-solo.mjs [--root=папка на репото] [--out=папка]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const MAX_BYTES = 480 * 1024 * 1024, MAX_FILES = 250;
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const ROOT = path.resolve(arg('root', path.join(path.dirname(fileURLToPath(import.meta.url)), '..')));
const OUT = path.resolve(arg('out', path.join(ROOT, 'dist', 'solo')));
const CLIENT = path.join(ROOT, 'client');
const VENDOR = /[\\/]node_modules[\\/]/;
const slash = (p) => p.split(path.sep).join('/');
const inside = (dir, p) => p === dir || p.startsWith(dir + path.sep);
if ([ROOT, CLIENT, path.parse(OUT).root].includes(OUT) || inside(OUT, ROOT)) throw new Error(`Отказвам да изтрия ${OUT}`);

/** Път на файл в URL пространството на играта: client/ е коренът, а shared/ и server/ стоят до него. */
const urlPath = (file) => slash(inside(CLIENT, file) ? path.relative(CLIENT, file) : path.relative(ROOT, file));

// new Worker(new URL('./x.js', import.meta.url)) не се следва от esbuild: всеки worker става отделен вход js/w-….js.
const WORKER = /(new\s+Worker\(\s*new\s+URL\(\s*)(['"])([^'"]+)\2(\s*,\s*)import\.meta\.url/g;
const workerFile = (from, spec) => path.resolve(path.dirname(from), spec);
const workerName = (file) => 'w-' + urlPath(file).replace(/^js\//, '').replace(/\.m?js$/, '').replaceAll('/', '-');
const workers = {};
for (const f of fs.readdirSync(path.join(CLIENT, 'js'), { recursive: true })) {
  if (!/\.m?js$/.test(f)) continue;
  const from = path.join(CLIENT, 'js', f);
  for (const m of fs.readFileSync(from, 'utf8').matchAll(WORKER)) { const w = workerFile(from, m[3]); workers[workerName(w)] = w; }
}

const gameUrls = {
  name: 'game-urls',
  setup(b) {
    b.onResolve({ filter: /^(\.\.?\/|\/(js|shared|server|assets)\/)/ }, (a) => {
      if (a.kind === 'entry-point' || VENDOR.test(a.resolveDir)) return;
      // Излишните „../" над корена се изяждат, както в браузъра.
      const from = inside(CLIENT, a.resolveDir) ? path.relative(CLIENT, a.resolveDir) : path.relative(ROOT, a.resolveDir);
      const url = path.posix.join('/', a.path.startsWith('/') ? '' : slash(from), a.path).slice(1);
      const file = path.join(/^(shared|server)\//.test(url) ? ROOT : CLIENT, url);
      return fs.existsSync(file) ? { path: file } : { errors: [{ text: `Няма такъв файл: ${file}` }] };
    });
    // Всички парчета лягат в js/, затова import.meta.url се връща към мястото на изходния файл.
    b.onLoad({ filter: /\.m?js$/ }, (a) => {
      if (VENDOR.test(a.path)) return;
      const src = fs.readFileSync(a.path, 'utf8');
      const own = src.replace(WORKER, (_, head, q, spec, sep) => `${head}"./${workerName(workerFile(a.path, spec))}.js"${sep}import.meta\0url`);
      return { loader: 'js', contents: own.replaceAll('import.meta.url', `(new URL(${JSON.stringify('../' + urlPath(a.path))}, import.meta.url).href)`).replaceAll('import.meta\0url', 'import.meta.url') };
    });
  },
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'js'), { recursive: true });

const result = await build({
  absWorkingDir: ROOT, entryPoints: { main: path.join(CLIENT, 'js', 'main.js'), ...workers }, outdir: path.join(OUT, 'js'),
  bundle: true, splitting: true, format: 'esm', platform: 'browser', target: 'es2022', minify: true, legalComments: 'eof',
  charset: 'utf8', chunkNames: 'c-[hash]', metafile: true, plugins: [gameUrls], logLevel: 'warning',
});

// Парчетата с импорти от node биха счупили браузъра; абсолютните пътища биха счупили подпапката.
const problems = [];
for (const f of Object.keys(result.metafile.inputs)) {
  if (VENDOR.test('/' + f)) continue;
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (/["'`(]\/(assets|css|js|shared|vendor)\//.test(src)) problems.push(`${f}: абсолютен път („/assets/…") не работи от подпапка`);
}

const skip = (f) => path.basename(f).startsWith('.');
for (const dir of ['assets', 'css']) {
  const from = path.join(CLIENT, dir);
  if (fs.existsSync(from)) fs.cpSync(from, path.join(OUT, dir), { recursive: true, filter: (f) => !skip(f) });
}

// Стотиците кратки реплики се събират в пакети по ~1 MB, а fetch ги вади оттам: статичните хостове ограничават броя файлове.
const PACK = 3 << 19;
let voiceShim = '';
{
  // Всеки език е в своя папка (voice/bg, voice/en) и има свои пакети: сваля се само избраният.
  const root = path.join(OUT, 'assets', 'voice'), index = {};
  const langs = fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
  for (const lang of langs) {
    const dir = path.join(root, lang), list = fs.readdirSync(dir).filter((f) => f.endsWith('.mp3')).sort();
    if (list.length <= 40) continue;
    let chunks = [], size = 0, pack = 0;
    const flush = () => { if (chunks.length) fs.writeFileSync(path.join(dir, `pack-${pack++}.mp3`), Buffer.concat(chunks)); chunks = []; size = 0; };
    for (const f of list) {
      const b = fs.readFileSync(path.join(dir, f));
      if (size && size + b.length > PACK) flush();
      index[`${lang}/${f}`] = [`${lang}/pack-${pack}`, size, b.length]; chunks.push(b); size += b.length;
      fs.rmSync(path.join(dir, f));
    }
    flush();
  }
  if (Object.keys(index).length) {
    voiceShim = `(()=>{const I=${JSON.stringify(index)},B=new URL('../assets/voice/',document.currentScript.src).href,P={},F=window.fetch.bind(window);
window.fetch=async(q,o)=>{const u=new URL(q&&q.url||q,document.baseURI).href,e=u.startsWith(B)&&I[u.slice(B.length)];if(!e)return F(q,o);
const n=e[0],b=await(P[n]||(P[n]=F(B+n+'.mp3').then(r=>{if(!r.ok)throw Error(r.status);return r.blob()}).catch(x=>{delete P[n];throw x})));
return new Response(b.slice(e[1],e[1]+e[2]),{headers:{'Content-Type':'audio/mpeg'}})}})();\n`;
  }
}
// Публичен линк не дава .bin на външни хора: двоичните модели се вграждат като base64 в JSON.
{
  const dir = path.join(OUT, 'assets', 'models');
  const bins = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.bin')) : [];
  for (const f of bins) {
    fs.writeFileSync(path.join(dir, f.replace(/\.bin$/, '.json')), JSON.stringify({ base64: fs.readFileSync(path.join(dir, f)).toString('base64') }));
    fs.rmSync(path.join(dir, f));
  }
  if (bins.length) voiceShim += `(()=>{const B=new URL('../assets/models/',document.currentScript.src).href,F=window.fetch.bind(window);
window.fetch=async(q,o)=>{const u=new URL(q&&q.url||q,document.baseURI).href;if(!u.startsWith(B)||!u.endsWith('.bin'))return F(q,o);
const r=await F(u.replace(/\\.bin$/,'.json'),o);if(!r.ok)return r;const s=atob((await r.json()).base64),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return new Response(a)}})();\n`;
}
// HD пакетът: големите листа на света си остават отделни файлове (сваля ги работник, до 20 MB), а десетките малки на героите се слепват, за да стигне броят файлове.
{
  const dir = path.join(OUT, 'assets', 'hd'), index = {}, GROUP = 6 << 20;
  const list = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^chars-.*\.webp$/.test(f)) : [];
  if (list.length > 40) for (const lvl of new Set(list.map((f) => f.match(/(\d*)\.webp$/)[1]))) { // всяко ниво тегли само своите пакети
    let chunks = [], size = 0, pack = 0; const flush = () => { if (chunks.length) fs.writeFileSync(path.join(dir, `pack-chars${lvl}-${pack++}.webp`), Buffer.concat(chunks)); chunks = []; size = 0; };
    for (const f of list.filter((n) => n.match(/(\d*)\.webp$/)[1] === lvl).sort()) { const b = fs.readFileSync(path.join(dir, f)); if (size && size + b.length > GROUP) flush(); index[f] = [`pack-chars${lvl}-${pack}.webp`, size, b.length]; chunks.push(b); size += b.length; fs.rmSync(path.join(dir, f)); }
    flush();
  }
  if (Object.keys(index).length) voiceShim += `(()=>{const I=${JSON.stringify(index)},B=new URL('../assets/hd/',document.currentScript.src).href,P={},F=window.fetch.bind(window);
window.fetch=async(q,o)=>{const u=new URL(q&&q.url||q,document.baseURI).href,e=u.startsWith(B)&&I[u.slice(B.length)];if(!e)return F(q,o);
const n=e[0],b=await(P[n]||(P[n]=F(B+n).then(r=>{if(!r.ok)throw Error(r.status);return r.blob()}).catch(x=>{delete P[n];throw x})));
return new Response(b.slice(e[1],e[1]+e[2]),{headers:{'Content-Type':'image/webp'}})}})();\n`;
}
fs.copyFileSync(path.join(CLIENT, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));

// Строгата CSP спира вградените скриптове, затова всички стават файлове.
let html = fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8'), n = 0;
html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/g, (all, attrs, body) => {
  if (/type=["']?importmap/.test(attrs)) return '';
  if (/\bsrc=/.test(attrs) || !body.trim()) return all;
  if (/type=["']?module/.test(attrs) && /\bimport\b/.test(body)) problems.push('index.html: вграден модул с import не се пакетира');
  const name = `js/inline-${++n}.js`;
  fs.writeFileSync(path.join(OUT, name), body);
  return `<script${attrs} src="./${name}"></script>`;
});
html = html.replace(/<style>([\s\S]*?)<\/style>/g, (_, css) => {
  const name = `css/inline-${++n}.css`;
  fs.mkdirSync(path.join(OUT, 'css'), { recursive: true });
  fs.writeFileSync(path.join(OUT, name), css);
  return `<link rel="stylesheet" href="./${name}">`;
});
fs.writeFileSync(path.join(OUT, 'js', 'solo-flag.js'), 'window.__SOLO__=true;\n' + voiceShim);
html = html.replace(/<\/head>/, '<script src="./js/solo-flag.js"></script>\n</head>');
if (!/src=["']\.?\/?js\/main\.js["']/.test(html)) problems.push('index.html: липсва <script src="./js/main.js">');
if (/(src|href)=["'](\/|https?:)/.test(html)) problems.push('index.html: абсолютен или външен адрес');
fs.writeFileSync(path.join(OUT, 'index.html'), html);

const files = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
const bytes = files.reduce((s, f) => s + fs.statSync(f).size, 0);
if (files.length > MAX_FILES) problems.push(`${files.length} файла (таванът е ${MAX_FILES})`);
if (bytes > MAX_BYTES) problems.push(`${(bytes / 1048576).toFixed(1)} MB (таванът е ${MAX_BYTES / 1048576})`);
console.log(`dist/solo: ${files.length} файла, ${(bytes / 1048576).toFixed(1)} MB → ${OUT}`);
if (problems.length) { console.error('Проблеми:\n- ' + problems.join('\n- ')); process.exitCode = 1; }
