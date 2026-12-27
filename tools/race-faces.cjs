// Снима истинските лица на родовете в един лист: client/assets/world/rodove.webp (горе мъже, долу жени).
// Пуска се при промяна на облика: PORT=8130 node server/index.js &  после  node tools/race-faces.cjs http://localhost:8130
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const base = process.argv[2] || 'http://localhost:8130', b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage();
  await p.route('**/lica', (r) => r.fulfill({ contentType: 'text/html', body: '<script type="importmap">{"imports":{"three":"/vendor/three/build/three.module.js","three/addons/":"/vendor/three/examples/jsm/"}}</script><body>' }));
  await p.goto(base + '/lica');
  const url = await p.evaluate(async () => {
    const { createCharacterPreview } = await import('/js/render/entities.js'), { RACES } = await import('/shared/data/races.js'), N = 220, rk = Object.keys(RACES);
    const c = document.createElement('canvas'); c.style.cssText = 'width:660px;height:660px'; document.body.append(c); const v = createCharacterPreview(c); v.set({ race: 'slav', classId: 'none', look: {} });
    const out = document.createElement('canvas'); out.width = N * rk.length; out.height = N * 2; const g = out.getContext('2d'); g.imageSmoothingQuality = 'high';
    await Promise.all(['m', 'f'].flatMap((sex, y) => rk.map((race, x) => new Promise((ok) => { const l = RACES[race].look, cv = document.createElement('canvas'); cv.width = cv.height = 660; v.bust({ race, classId: 'none', bareHead: true, q: 1.35, look: { sex, ...l.def, ...(sex === 'f' ? { hair: l.fem, beard: 0 } : null), skin: l.skins[0], hairColor: l.hairColors[0] } }, cv, () => { g.drawImage(cv, x * N, y * N, N, N); ok(); }); }))));
    return out.toDataURL('image/webp', 0.9);
  });
  const f = path.join(__dirname, '../client/assets/world/rodove.webp'); fs.writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')); console.log(f, fs.statSync(f).size); await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
