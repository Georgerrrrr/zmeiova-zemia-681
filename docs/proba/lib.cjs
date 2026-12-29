// общ стенд: истинската страница, спряно собствено рисуване, ръчни кадри
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
exports.run = async (fn, o = {}) => {
  const { startServer } = await import('/home/user/zmeiova-zemia-681/server/index.js');
  const srv = await startServer({ port: 0, saveDir: fs.mkdtempSync(path.join(os.tmpdir(), 'z681-')) });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 480, height: 270 }, deviceScaleFactor: o.dpr || 1 })).newPage(); p.setDefaultTimeout(95000);
  p.on('pageerror', (e) => console.log('PAGEERROR', e.message)); p.on('console', (m) => { if (/error|THREE/i.test(m.type() + m.text())) console.log('CON', m.text().slice(0, 300)); });
  const t0 = Date.now(), log = (m) => console.log(((Date.now() - t0) / 1000).toFixed(1), m);
  for (const R of [].concat(o.route || [])) await p.route(R.url, async (r) => { const res = await r.fetch(); r.fulfill({ response: res, body: R.fn(await res.text()) }); });
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => (window.__stop ? 0 : raf(f)); });
  let code = 0;
  try {
    await p.goto(`http://localhost:${srv.port}/`); await p.waitForFunction(() => window.__game); log('loaded');
    await p.evaluate(async () => { window.__stop = true; const THREE = window.T3 = await import('three'); const g = __game;
      const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { WorldPost }, { SMAAPass }] = await Promise.all(['three/addons/postprocessing/EffectComposer.js', 'three/addons/postprocessing/RenderPass.js', 'three/addons/postprocessing/UnrealBloomPass.js', 'three/addons/postprocessing/OutputPass.js', '/js/render/world-post.js', 'three/addons/postprocessing/SMAAPass.js'].map((u) => import(u)));
      window.H = { comp: null,
        setQ(q, w, h, passes = 'pbso') { g.world.setQuality(q); g.renderer.setPixelRatio(1); g.renderer.setSize(w, h, false); H.w = w; H.h = h; H.comp?.dispose(); H.comp = null; if (q === 'high' || q === 'ultra') H.mk(passes); },
        mk(passes) { const w = H.w, h = H.h, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h) }), c = new EffectComposer(g.renderer, rt), a = c.renderTarget1, b = c.renderTarget2, draw = c.render.bind(c); a.depthTexture?.dispose(); a.depthTexture = null; a.depthBuffer = false; a.samples = 0; c.render = (d) => { c.writeBuffer = a; c.readBuffer = b; draw(d); };
          c.addPass(new RenderPass(g.scene, g.camera)); if (passes.includes('p')) c.addPass(new WorldPost(g.camera, g.world.uniforms)); if (passes.includes('b')) c.addPass(new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.28, 0.6, 0.92)); if (passes.includes('s')) c.addPass(new SMAAPass()); if (passes.includes('o')) c.addPass(new OutputPass()); c.setPixelRatio(1); c.setSize(w, h); H.comp = c; },
        cam(x, y, z, yaw, pitch, crop) { const c = g.camera; c.fov = 60; c.aspect = 16 / 9; if (crop) c.setViewOffset(crop[0], crop[1], crop[2], crop[3], H.w, H.h); else c.clearViewOffset(); c.updateProjectionMatrix(); c.position.set(x, y, z); c.lookAt(x + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), z + Math.cos(yaw) * Math.cos(pitch)); c.updateMatrixWorld(); },
        step(dt, focus, t) { g.world.update(dt, focus, t); }, draw() { if (H.comp) H.comp.render(0); else g.renderer.render(g.scene, g.camera); return g.renderer.domElement.toDataURL('image/png'); } }; });
    const save = (n, d) => fs.writeFileSync(path.join(__dirname, n), Buffer.from(d.split(',')[1], 'base64'));
    await fn(p, log, save);
  } catch (e) { console.log('FAIL', e.message.slice(0, 800)); code = 1; }
  await b.close(); await srv.close(); process.exit(code);
};
