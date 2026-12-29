// Снима сцени от играта за началния екран и магазина: истинският свят, подредени герои и същества.
// PORT=8141 node server/index.js  и после  NODE_PATH=$(npm root -g) node tools/gledki.cjs http://localhost:8141 изходна-папка [сцена …] [--malko]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const E = (list) => Object.fromEntries(list.split(' ').filter(Boolean).map((q) => q.split(':')));
// cam: [x, z, височина], look: [x, z, височина], спрямо at (място от POIS). hero: [x, z, ъгъл°, род, пол, клас, облик, дрехи, анимация]; mob: [x, z, ъгъл°, вид, анимация]
const SCENES = require('./gledki-sceni.cjs')(E);
(async () => {
  const [base, out, ...rest] = process.argv.slice(2), small = rest.includes('--malko'), names = rest.filter((x) => x[0] !== '-'), W = small ? 960 : 1920, HH = small ? 540 : 1080;
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.setDefaultTimeout(100000); const log = new Set();
  p.on('pageerror', (e) => log.add('ГРЕШКА ' + e.stack.slice(0, 300))); p.on('console', (m) => m.type() === 'error' && log.add('К ' + m.text().slice(0, 300)));
  await p.addInitScript(() => { localStorage.setItem('z681.settings', JSON.stringify({ quality: 'high', qualityPicked: true, dynamicRes: false })); localStorage.setItem('z681.news', '9.9.9'); const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => window.__stop ? 0 : r(f); });
  await p.goto(base + '/'); await p.waitForFunction(() => window.__game?.world && __game.state.phase === 'login'); await p.evaluate(() => { window.__stop = 1; });
  for (const n of names.length ? names : Object.keys(SCENES)) {
    const t0 = Date.now(), url = await p.evaluate(async ([s, W, HH]) => {
      const T = await import('three'), add = 'three/addons/postprocessing/', [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { WorldPost }, { SMAAPass }] = await Promise.all([add + 'EffectComposer.js', add + 'RenderPass.js', add + 'UnrealBloomPass.js', add + 'OutputPass.js', '/js/render/world-post.js', add + 'SMAAPass.js'].map((u) => import(u)));
      const { heightAt } = await import('/shared/world.js'), { POIS } = await import('/shared/geo.js'), K = await import('/shared/constants.js'), { world, camera, renderer, scene, ents } = __game, wait = (ms) => new Promise((k) => setTimeout(k, ms));
      const P = s.at.x != null ? s.at : POIS[s.at] || Object.values(POIS).find((q) => q.id === s.at), y = (x, z) => heightAt(P.x + x, P.z + z), pos = ([x, z, h]) => new T.Vector3(P.x + x, y(x, z) + h, P.z + z), ids = [];
      const put = (e, x, z, a) => { e = { id: 'g' + ids.length, x: P.x + x, y: y(x, z), z: P.z + z, yaw: a * Math.PI / 180, hp: 100, maxHp: 100, level: 10, ...e }; ids.push(e.id); ents.spawn(e); ents.setTransform(e.id, e.x, e.y, e.z, e.yaw, e.anim || 'idle', e.speed || 0); };
      const now0 = K.DAY_MS * s.day; (s.hero || []).forEach(([x, z, a, race, sex, classId, look, equip, anim], slot) => { const h = s.horo; put({ kind: 'player', name: '', race, classId, look: { sex, ...look }, equip, anim, ...(h ? { horo: { x: P.x + h[0], z: P.z + h[1], r: h[2], a0: h[3], t0: now0 - 3000, slot, n: s.hero.length, still: false, yaw: 0, ver: 1 } } : null) }, x, z, a); });
      for (const [x, z, a, mob, anim] of s.mob || []) put({ kind: 'mob', mob, anim }, x, z, a);
      const c = camera, f = pos(s.look), now = K.DAY_MS * s.day; c.fov = s.fov || 50; c.aspect = 16 / 9; c.clearViewOffset(); c.updateProjectionMatrix(); c.position.copy(pos(s.cam)); c.lookAt(f); c.updateMatrixWorld();
      let clock = now; const step = (d, run) => { if (run) clock += d * 1000; world.update(d, { x: f.x, y: f.y, z: f.z }, now); ents.update(d, clock); }, e = performance.now() + (s.wait || 14000); let n = 0; while (performance.now() < e && n < 160) { step(.05); n++; await wait(50); }
      for (const ev of s.ev || []) ents.event(ev); for (let i = 0; i < (s.after ?? 6); i++) { step(.05, 1); await wait(20); }
      scene.traverse((q) => { if (q.isMesh && q.renderOrder === 50) q.visible = false; }); /* без имена */ c.position.copy(pos(s.cam)); c.lookAt(f); c.updateMatrixWorld(); renderer.setPixelRatio(1); renderer.setSize(W, HH, false);
      const rt = new T.WebGLRenderTarget(W, HH, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(W, HH) }), m = new EffectComposer(renderer, rt), A = m.renderTarget1, B = m.renderTarget2; A.depthTexture?.dispose(); A.depthTexture = null; A.depthBuffer = false; A.samples = 0; m.writeBuffer = A; m.readBuffer = B;
      for (const q of [new RenderPass(scene, c), new WorldPost(c, world.uniforms), new UnrealBloomPass(new T.Vector2(W / 2, HH / 2), .2, .5, 1), new SMAAPass(), new OutputPass()]) m.addPass(q); m.setPixelRatio(1); m.setSize(W, HH); m.render(0);
      const u = renderer.domElement.toDataURL('image/png'); m.passes.forEach((q) => q.dispose?.()); m.dispose(); ids.forEach((i) => ents.remove(i)); return u;
    }, [SCENES[n], W, HH]);
    fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log(n, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  }
  console.log([...log].join('\n') || 'без грешки'); await b.close();
})().catch((e) => { console.log('СТОП', e.message.slice(0, 500)); process.exit(1); });
