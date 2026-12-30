// Снима движещи се сцени от истинския свят за клипа в магазина: кадър по кадър с точна стъпка, направо към ffmpeg.
// PORT=8151 node server/index.js  и после  NODE_PATH=$(npm root -g) node tools/klip.cjs http://localhost:8151 изходна-папка [сцена …] [--w=640] [--fps=12] [--crf=12] [--list=6] [--ot=0 --do=3]
// --list=N вместо видео пише N кадъра от сцената (за бърз преглед); --ot/--do ограничава секундите. Сглобяването и звукът са в tools/klip-zvuk.mjs.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const E = (list) => Object.fromEntries(list.split(' ').filter(Boolean).map((q) => q.split(':')));
const { SCENES } = require('./klip-sceni.cjs')(E);
(async () => {
  const [base, out, ...rest] = process.argv.slice(2), arg = (k, d) => { const q = rest.find((x) => x.startsWith(`--${k}=`)); return q ? +q.slice(k.length + 3) : d; }, names = rest.filter((x) => x[0] !== '-');
  const W = arg('w', 1920), H = Math.round(W * 9 / 32) * 2, fps = arg('fps', 30), crf = arg('crf', 12), list = arg('list', 0);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.setDefaultTimeout(180000); const log = new Set();
  p.on('pageerror', (e) => log.add('ГРЕШКА ' + e.stack.slice(0, 300))); p.on('console', (m) => m.type() === 'error' && log.add('К ' + m.text().slice(0, 300)));
  await p.addInitScript(() => { localStorage.setItem('z681.settings', JSON.stringify({ quality: 'high', qualityPicked: true, dynamicRes: false })); localStorage.setItem('z681.news', '9.9.9'); const r = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => window.__stop ? 0 : r(f); });
  for (const n of names.length ? names : Object.keys(SCENES)) {
    const t0 = Date.now(), s = SCENES[n]; await p.goto(base + '/'); await p.waitForFunction(() => window.__game?.world && __game.state.phase === 'login'); await p.evaluate((m) => { window.__stop = 1; window.__msaa = m; }, arg('msaa', 4));
    await p.evaluate(async ([s, W, H]) => {
      const T = await import('three'), add = 'three/addons/postprocessing/', [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }, { WorldPost }, { SMAAPass }] = await Promise.all([add + 'EffectComposer.js', add + 'RenderPass.js', add + 'UnrealBloomPass.js', add + 'OutputPass.js', '/js/render/world-post.js', add + 'SMAAPass.js'].map((u) => import(u)));
      const { heightAt, waterAt } = await import('/shared/world.js'), { POIS } = await import('/shared/geo.js'), K = await import('/shared/constants.js'), { world, camera: c, renderer, scene, ents } = __game, wait = (ms) => new Promise((k) => setTimeout(k, ms));
      const P = s.at.x != null ? s.at : POIS[s.at], y = (x, z) => heightAt(P.x + x, P.z + z), cl = (v, a, b) => Math.min(b, Math.max(a, v)), D2 = Math.PI / 180;
      // ключове [t, x, z, височина над земята в ключа]: гладка крива през тях (Ермит), без подскачане по терена
      const curve = (ks) => { const q = ks.map(([t, x, z, h]) => [t, P.x + x, y(x, z) + h, P.z + z]), v = (i, a) => { const A = q[Math.max(0, i - 1)], B = q[Math.min(q.length - 1, i + 1)]; return B[0] > A[0] ? (B[a] - A[a]) / (B[0] - A[0]) : 0; }; return (t) => { if (q.length < 2) return q[0].slice(1); let i = 0; while (i < q.length - 2 && t > q[i + 1][0]) i++; const d = q[i + 1][0] - q[i][0], u = cl((t - q[i][0]) / d, 0, 1), u2 = u * u, u3 = u2 * u; return [1, 2, 3].map((a) => q[i][a] * (2 * u3 - 3 * u2 + 1) + v(i, a) * d * (u3 - 2 * u2 + u) + q[i + 1][a] * (3 * u2 - 2 * u3) + v(i + 1, a) * d * (u3 - u2)); }; };
      const cam = curve(s.cam), look = curve(s.look), lift = s.min ?? 0.5, day = [].concat(s.day), now = (t) => K.DAY_MS * (day.length > 1 ? day[0] + (day[1] - day[0]) * cl(t / s.sec, 0, 1) : day[0] + t * 1000 / K.DAY_MS);
      // герои и същества: go е път [[t, x, z], …]; от него идват ъгълът и скоростта
      const cast = s.cast.map((a, i) => ({ yaw: 0, anim: 'idle', ...a, id: 'g' + i })), where = (a, t) => { const g = a.go; if (!g) return { x: a.x, z: a.z, yaw: a.yaw * D2, v: 0 }; let i = 0; while (i < g.length - 2 && t > g[i + 1][0]) i++; const A = g[i], B = g[i + 1], k = (t - A[0]) / (B[0] - A[0]), u = cl(k, g[0] === A ? -9 : 0, 1), dx = B[1] - A[1], dz = B[2] - A[2], v = k > 1 ? 0 : Math.hypot(dx, dz) / (B[0] - A[0]); return { x: A[1] + dx * u, z: A[2] + dz * u, yaw: v ? Math.atan2(dx, dz) : (a.end ?? Math.atan2(dx, dz) / D2) * D2, v }; };
      const place = (t) => { for (const a of cast) { if (a.dead <= t) continue; const w = where(a, t), G = heightAt(P.x + w.x, P.z + w.z), W0 = waterAt(P.x + w.x, P.z + w.z); a.p = [P.x + w.x, Math.max(G, a.wade ? -9 : W0 - 1.2), P.z + w.z]; ents.setTransform(a.id, ...a.p, w.yaw, w.v > 0.1 ? a.run || (w.v > 3 ? 'run' : 'walk') : a.rest || (a.go ? 'idle' : a.anim), w.v); } };
      const T0 = now(0); cast.forEach((a, slot) => { const w = where(a, 0), h = s.horo, e = { id: a.id, x: P.x + w.x, y: y(w.x, w.z), z: P.z + w.z, yaw: w.yaw, hp: 100, maxHp: 100, level: 10, name: '', anim: a.anim }; ents.spawn(a.mob ? { ...e, kind: 'mob', mob: a.mob } : { ...e, kind: 'player', race: a.race, classId: a.cls, look: { sex: a.sex, ...a.look }, equip: a.eq, ...(a.kon ? { mounted: true } : null), ...(h ? { horo: { x: P.x + h[0], z: P.z + h[1], r: h[2], a0: h[3], t0: T0 - 3000, slot, n: s.cast.length, still: false, yaw: 0, ver: 1 } } : null) }); });
      c.fov = s.fov || 50; c.aspect = 16 / 9; c.clearViewOffset(); c.updateProjectionMatrix();
      const aim = (t) => { const q = cam(t), f = look(t); q[1] = Math.max(q[1], heightAt(q[0], q[2]) + lift, waterAt(q[0], q[2]) + 0.4); c.position.set(...q); c.lookAt(...f); if (s.sway !== 0) { c.rotateZ(Math.sin(t * 0.9) * 0.004); } c.updateMatrixWorld(); return { x: f[0], y: heightAt(f[0], f[2]), z: f[2] }; };
      const step = (d, t) => { place(t); const f = aim(t); world.update(d, f, now(t)); ents.update(d, now(t)); };
      // загряване: по целия път на камерата, за да са готови терен, трева, градове и модели; накрая при началото
      const e0 = performance.now(), span = s.wait || 16000; while (performance.now() - e0 < span) { const k = (performance.now() - e0) / span; aim(k < 0.6 ? k / 0.6 * s.sec : 0); step(0.05, k < 0.6 ? 0 : -(1 - k) * 2); if (k < 0.6) world.update(0.01, aim(k / 0.6 * s.sec), now(0)); await wait(60); }
      renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      const rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: window.__msaa ?? 4, depthTexture: new T.DepthTexture(W, H) }), m = new EffectComposer(renderer, rt), A = m.renderTarget1; A.depthTexture?.dispose(); A.depthTexture = null; A.depthBuffer = false; A.samples = 0; const B = m.renderTarget2;
      for (const q of [new RenderPass(scene, c), new WorldPost(c, world.uniforms), new UnrealBloomPass(new T.Vector2(W / 2, H / 2), .2, .5, 1), new SMAAPass(), new OutputPass()]) m.addPass(q); m.setPixelRatio(1); m.setSize(W, H);
      const evs = (s.ev || []).slice().sort((a, b) => a.t - b.t); let last = 0; for (let i = 0; i < 20; i++) step(0.05, (i - 20) * 0.05);
      const ids = (e) => { const q = { ...e }; delete q.t; if (q.x != null) { q.x += P.x; q.z += P.z; q.y = heightAt(q.x, q.z); } return q; };
      window.__frame = async (t, draw) => {
        while (last < t - 1e-6) { const d = Math.min(1 / 30, t - last); last += d; while (evs.length && evs[0].t <= last) { const e = evs.shift(); if (e.k === 'death') { const a = cast.find((q) => q.id === e.id); if (a) a.dead = e.t; } ents.event(ids(e)); } step(d, last); await wait(0); }
        if (!draw) return; scene.traverse((q) => { if (q.isMesh && q.renderOrder === 50) q.visible = false; }); /* без имена и числа */ aim(t); m.writeBuffer = A; m.readBuffer = B; m.render(0); // буферите се разменят: дълбочината е само във втория
       
        const blob = await new Promise((k) => renderer.domElement.toBlob(k, 'image/png')), u = new Uint8Array(await blob.arrayBuffer()); let str = ''; for (let i = 0; i < u.length; i += 32768) str += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(str);
      };
    }, [s, W, H]);
    const t1 = Date.now(), a = arg('ot', 0), z = Math.min(s.sec, arg('do', 1e9)); let count = 0;
    if (list) for (let i = 0; i < list; i++) { const t = a + (z - a) * (i + .5) / list, u = await p.evaluate((t) => __frame(t, 1), t); fs.writeFileSync(path.join(out, `${n}-${String(i).padStart(2, 0)}.png`), Buffer.from(u, 'base64')); count++; }
    else {
      const f = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(fps), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', W > 1000 ? 'medium' : 'veryfast', '-crf', String(crf), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path.join(out, n + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] }), end = new Promise((k) => f.on('close', k)), N = Math.round((z - a) * fps);
      for (let i = 0; i < N; i++) { const u = await p.evaluate((t) => __frame(t, 1), a + i / fps); if (!f.stdin.write(Buffer.from(u, 'base64'))) await new Promise((k) => f.stdin.once('drain', k)); count++; if (i % 30 === 29) console.log(n, i + 1 + '/' + N, ((Date.now() - t1) / count / 1000).toFixed(2) + ' сек/кадър'); }
      f.stdin.end(); if (await end) throw new Error('ffmpeg');
    }
    console.log(n, 'подготовка', ((t1 - t0) / 1000).toFixed(0) + ' сек,', count, 'кадъра по', ((Date.now() - t1) / count / 1000).toFixed(2) + ' сек');
  }
  console.log([...log].join('\n') || 'без грешки'); await b.close();
})().catch((e) => { console.log('СТОП', e.message.slice(0, 500)); process.exit(1); });
