// Колко време отнема на Direct3D (така рисуват Chrome и Edge на Windows) да подготви всеки шейдър на играта.
// Първо играта тръгва със софтуерна графика и записваме шейдърите ѝ, после всеки се подготвя сам през Direct3D.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright-core'; import { startServer } from '../../server/index.js';
const win = process.platform === 'win32', srv = await startServer({ port: 0, saveDir: fs.mkdtempSync(path.join(os.tmpdir(), 'sh-')) }), LIMIT = +(process.env.LIMIT || 3000);
const open = (args) => chromium.launch({ ...(win ? { channel: 'msedge' } : { executablePath: '/opt/pw-browsers/chromium' }), args: [...args, '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
const SW = ['--use-gl=angle', '--use-angle=swiftshader'], all = new Map();
const names = (t) => [...new Set([...t.matchAll(/uniform \w+ (u[A-Z]\w*)/g)].map((m) => m[1]))].slice(0, 5).join(',') + ' ' + [...t.matchAll(/#define (USE_(?:SHADOWMAP|INSTANCING|SKINNING|MAP|FOG|NORMALMAP)|DEPTH_PACKING \d+|STANDARD|LAMBERT|TOON|PHONG|PHYSICAL)\b/g)].map((m) => m[1]).filter((x, i, a) => a.indexOf(x) === i).join(' ');
for (const [k, q] of (process.argv[2] || 'low,ultra,medium,high').split(',').entries()) { // едно по едно: без видеокарта заедно се задушават
  const b = await open(SW), p = await b.newPage({ viewport: { width: 64, height: 40 } }); p.setDefaultTimeout(180000); p.on('pageerror', (e) => console.log('ГРЕШКА', q, e.message));
  await p.addInitScript((q) => { localStorage.setItem('z681.settings', JSON.stringify({ quality: q, qualityPicked: true, dynamicRes: false })); window.__p = new Map(); const P = WebGL2RenderingContext.prototype, src = new WeakMap(), pr = new WeakMap(), ss = P.shaderSource, at = P.attachShader;
    P.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); }; P.attachShader = function (g, s) { const a = pr.get(g) || []; a.push(src.get(s)); pr.set(g, a); if (a.length === 2) __p.set(a.join('\u0000'), 1); return at.call(this, g, s); }; }, q);
  try { await p.goto(`http://localhost:${srv.port}/`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__game); await p.evaluate((u) => __game.actions.login('register', u, 'parola123'), 'sh' + k + Date.now() % 1e6); await p.waitForFunction(() => __game.state.phase === 'chars');
    await p.evaluate((n) => __game.net.send({ t: 'createChar', name: n, classId: 'warrior', race: 'bulgar' }), 'Шейдър' + 'абвг'[k]); await p.waitForFunction(() => __game.state.chars.length); await p.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await p.waitForFunction(() => __game.state.phase === 'game'); await p.waitForTimeout(20000);
  } catch (e) { console.log(q, 'спря:', e.message.split('\n')[0]); }
  const l = await p.evaluate(() => [...__p.keys()]); for (const x of l) { if (!all.has(x)) all.set(x, []); all.get(x).push(q); } console.log(q, 'шейдъри:', l.length); await b.close();
}
if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify([...all]));
const b = await open(win ? ['--use-angle=d3d11-warp'] : SW), page = async () => { const p = await b.newPage(); await p.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 8; window.g = c.getContext('webgl2'); }); return p; };
let p = await page(); console.log('рисува с:', await p.evaluate(() => g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)));
const out = []; let n = 0; const stop = Date.now() + 10 * 60e3;
for (const [x, qs] of all) {
  if (Date.now() > stop) { console.log('времето свърши, останаха', all.size - n); break; } n++;
  const [v, f] = x.split('\u0000').sort((a) => (/gl_Position/.test(a) ? -1 : 1));
  const ms = await Promise.race([p.evaluate(([v, f]) => { const t = performance.now(), P = g.createProgram(); for (const [k, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(k); g.shaderSource(h, s); g.compileShader(h); g.attachShader(P, h); } g.linkProgram(P); if (!g.getProgramParameter(P, g.LINK_STATUS)) return 'ГРЕШКА ' + g.getProgramInfoLog(P); g.useProgram(P); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); return Math.round(performance.now() - t); }, [v, f]), new Promise((r) => setTimeout(() => r(null), 150000))]);
  out.push([ms ?? 150000, qs.join('+'), names(x), x.length]); if (ms === null) { console.log('над 150 s:', qs.join('+'), names(x)); break; }
}
out.sort((a, b) => (typeof b[0] === 'string') - (typeof a[0] === 'string') || b[0] - a[0]); for (const [ms, q, nm, len] of out.slice(0, 30)) console.log(String(ms).padStart(7), 'ms', q, '|', nm, '|', len);
for (const q of ['low', 'medium', 'high', 'ultra']) console.log(q, 'общо', out.filter((o) => o[1].split('+').includes(q)).reduce((s, o) => s + (+o[0] || 0), 0), 'ms за', out.filter((o) => o[1].split('+').includes(q)).length);
if (out.length < 15) { console.log('НЕ МИНА: събрани са само', out.length, 'шейдъра'); process.exit(1); }
const bad = out.filter((o) => typeof o[0] === 'string' || o[0] > LIMIT); console.log(bad.length ? `НЕ МИНА: ${bad.length} шейдъра са над ${LIMIT} ms` : 'Всичко мина.'); process.exit(bad.length ? 1 : 0);
