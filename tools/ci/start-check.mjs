// Колко бързо тръгва играта в истински браузър на Windows и кое я бави: компилиране на шейдъри, текстури, дълги паузи.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { chromium } from 'playwright-core'; import { startServer } from '../../server/index.js';
const srv = await startServer({ port: 0, saveDir: fs.mkdtempSync(path.join(os.tmpdir(), 'start-')) }), Q = (process.argv[2] || 'auto').split(',');
const browser = await chromium.launch(process.platform === 'win32' ? { channel: 'msedge', args: ['--use-angle=d3d11-warp', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] } : { executablePath: '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const q of Q) {
  const p = await (await browser.newContext({ viewport: { width: 480, height: 300 } })).newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ГРЕШКА', e.message));
  await p.addInitScript((q) => {
    if (q !== 'auto') localStorage.setItem('z681.settings', JSON.stringify({ quality: q, dynamicRes: false }));
    const M = window.__m = { prog: [], gl: {}, long: [] }, P = WebGL2RenderingContext.prototype, src = new WeakMap(), of = new WeakMap(), cur = new WeakMap();
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) M.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch { /* няма */ }
    const ss = P.shaderSource; P.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); };
    const at = P.attachShader; P.attachShader = function (g, s) { const t = src.get(s) || '', o = of.get(g) || { name: '', len: 0, ms: 0 }; o.name = /#define SHADER_NAME (.*)/.exec(t)?.[1] || o.name || (/#define (USE_[A-Z_]+|[A-Z]+_[A-Z_]+)/.exec(t.replace(/#define (varying|HIGH_PRECISION|SHADER_TYPE)[^\n]*/g, '')) || [])[1]; o.len += t.length; if (!of.has(g)) { of.set(g, o); M.prog.push(o); } return at.call(this, g, s); };
    const timed = (n, pick) => { const f = P[n]; P[n] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t; const g = M.gl[n] ||= [0, 0]; g[0] += d; g[1]++; const o = pick?.(this, a); if (o) o.ms += d; return r; }; };
    timed('linkProgram', (g, a) => of.get(a[0])); timed('getProgramParameter', (g, a) => of.get(a[0])); timed('getProgramInfoLog', (g, a) => of.get(a[0])); timed('getActiveUniform', (g, a) => of.get(a[0])); timed('getUniformLocation', (g, a) => of.get(a[0]));
    const up = P.useProgram; P.useProgram = function (x) { cur.set(this, of.get(x)); return up.call(this, x); };
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'texSubImage2D', 'texSubImage3D', 'texImage2D', 'texStorage3D', 'generateMipmap', 'compressedTexSubImage2D', 'readPixels', 'bufferData', 'clientWaitSync', 'getError']) timed(n, /^draw/.test(n) ? (g) => cur.get(g) : null);
  }, q);
  const t0 = Date.now(), el = () => ((Date.now() - t0) / 1000).toFixed(1) + ' s', mark = async (n) => console.log(q, n, el());
  await p.goto(`http://localhost:${srv.port}/`); await p.waitForFunction(() => window.__game); await mark('играта е заредена');
  const id = String(Date.now()).slice(-7); await p.evaluate((u) => __game.actions.login('register', 'st' + u, 'kon-reka-lampa'), id); await p.waitForFunction(() => __game.state.phase === 'chars'); await mark('екран с герои');
  await p.evaluate((n) => __game.net.send({ t: 'createChar', name: n, classId: 'warrior', race: 'bulgar' }), 'Старт' + [...id.slice(-4)].map((d) => 'абвгдежзик'[d]).join('')); await p.waitForFunction(() => __game.state.chars.length);
  await p.evaluate(() => __game.actions.enter(__game.state.chars[0].id)); await p.waitForFunction(() => __game.state.phase === 'game'); await mark('в света');
  await p.waitForTimeout(12000); await p.evaluate(() => 1); await mark('12 секунди по-късно');
  const r = await p.evaluate(() => { const M = __m, g = __game.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return { gpu: g.getParameter(x.UNMASKED_RENDERER_WEBGL), quality: __game.state.settings.quality, fps: __game.fps, n: M.prog.length, top: M.prog.sort((a, b) => b.ms - a.ms).slice(0, 14).map((o) => `${Math.round(o.ms)} ms ${o.name || '?'} (${o.len} знака)`), sum: Math.round(M.prog.reduce((s, o) => s + o.ms, 0)), gl: Object.entries(M.gl).sort((a, b) => b[1][0] - a[1][0]).slice(0, 10).map(([k, v]) => `${k}: ${Math.round(v[0])} ms, ${v[1]} пъти`), long: M.long.sort((a, b) => b[1] - a[1]).slice(0, 8) }; });
  console.log(q, r.gpu, '| качество', r.quality, '| кадри', r.fps?.toFixed(1), '| шейдъри', r.n, 'общо', r.sum, 'ms'); for (const l of [...r.top, '--', ...r.gl]) console.log('   ', l); console.log('    най-дълги паузи [начало, ms]:', JSON.stringify(r.long)); await p.context().close();
}
await browser.close(); await srv.close(); process.exit(0);
