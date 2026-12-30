// Лицето на десетте града извън трите образеца: размери на сградите им и подредбата. Правилата са в towns.js, описанието в docs/ГРАДОВЕ.md.
export const TEN_SIZES = {
  great_baths: [19, 13, 11], slipway: [9, 14, 4.5], horreum: [9, 16, 7.5], barracks: [15, 8, 5.4], principia: [15, 17, 9], stoneyard: [10, 7, 4.8],
  shipshed: [15, 13, 6.4], herbgarden: [8, 6.4, 0.9], great_oak: [10, 10, 10, 1], kiln: [4.4, 4.4, 3.4, 1], towerhouse: [6.4, 6.4, 10], cistern: [11, 8, 5.4],
  saltpans: [11, 8, 0.6], fire_circle: [12, 12, 0.6, 1], theatre: [24, 19, 8], vineyard: [10, 9, 1.5], stoa: [17, 6.6, 6], rotunda: [12, 12, 12.5],
};
const FLAT = { solid: 0 };
const all = (k, rows) => { for (const [t, a, r, v] of rows) k.put(t, a, r, v === undefined ? {} : { v }); };
/** Наредени една до друга къщи по дъга: лице към площада. */
const row = (k, t, r, from, to, step, o = {}) => { for (let a = from; a <= to; a += step) k.put(t, a, r, { gap: 0.4, v: Math.abs(a * 0.137 + r * 0.31) % 1, ...o }); };
const braziers = (k, n, a0 = 20) => { for (let i = 0; i < n; i++) k.mark('brazier', a0 + i * 360 / n, k.edge(a0 + i * 360 / n) - 1.2, 0.8, 1.6); };
const seaRow = (k, r, half) => { if (k.sea !== null) for (let a = -half; a <= half; a += 9.5) if (Math.abs(a) > 9) k.put('seawall', k.sea + a, r, { rot: k.sea + a, force: 1 }); };

/** Две криви улички към двете глави на хълма. */
const pt = (a, r) => [Math.sin(a * Math.PI / 180) * r, Math.cos(a * Math.PI / 180) * r];
const ZLANES = [[pt(138, 16), pt(137, 27), pt(144, 36), pt(153, 46)], [pt(-118, 16), pt(-110, 27), pt(-96, 34), pt(-101, 45)]];

export const TEN_PLANS = {
  // Пристанище сред огромните стари терми: строят кораби, търгуват със сол и делви.
  odesos: {
    exits: [], fill: 1,
    build(k) {
      const s = k.sea ?? 90; k.put('great_baths', s + 178, 36); k.put('slipway', s + 34, 35, { rot: s + 34 }); k.put('warehouse', s - 34, 34); k.put('domus', s - 96, 28, { v: 0.4 }); k.put('basilica', s + 118, 34); k.put('forge', s - 80, 26);
      seaRow(k, 48, 40); row(k, 'stonehouse', 43, s - 140, s - 64, 11.5); row(k, 'fisher', 43, s + 62, s + 100, 11); 
      all(k, [['stall', s - 24, 24], ['stall', s + 18, 24], ['stall', s + 60, 24], ['well', s - 58, 23], ['amphorae', s - 16, 34], ['amphorae', s - 12, 38], ['amphorae', s + 14, 36], ['crates', s + 10, 32], ['drying', s + 58, 38], ['drying', s + 70, 32], ['cart', s - 48, 30], ['barrels', s - 52, 38], ['woodpile', s + 50, 28]]); braziers(k, 6);
    },
  },
  // Крепост на Дунава: казарми и държавни житници, подредени като в лагер.
  dorostol: {
    exits: [-95], fill: 1,
    build(k) {
      k.put('basilica', 42, 28); k.put('stoneyard', 168, 32); k.put('horreum', 150, 28.5); k.put('horreum', 118, 29); k.put('barracks', -120, 29); k.put('barracks', -160, 29.5);  k.put('forge', 66, 25);
      row(k, 'insula', 31, -60, -14, 23); all(k, [['stall', 20, 18.5], ['stall', -78, 18.5], ['well', 176, 18], ['crates', 134, 19], ['barrels', 100, 19], ['cart', 166, 21], ['crates', 52, 34], ['woodpile', 28, 33], ['drying', -36, 21], ['drying', -8, 35], ['cart', -92, 34]]); braziers(k, 4, 45); k.mark('eagle_standard', 180, 7, 0.6, 7);
    },
  },
  // „Градът на шейсетте кораба“: навеси за лодки и билкарски лехи.
  prista: {
    exits: [170], fill: 1,
    build(k) {
      k.put('basilica', -82, 27.5); k.put('shipshed', -28, 28.5); k.put('shipshed', 40, 28.5); k.put('barracks', 98, 29); k.put('herbgarden', 146, 23); k.put('herbgarden', 154, 32);  k.put('forge', 122, 26);
      row(k, 'domus', 29.5, -166, -112, 25); all(k, [['stall', 72, 18.5], ['stall', -56, 18.5], ['well', 176, 18], ['drying', 8, 20], ['drying', 4, 30], ['drying', 12, 34], ['woodpile', 66, 24], ['barrels', 68, 31], ['cart', -60, 32], ['crates', -100, 19], ['hives', 162, 24]]); braziers(k, 4); k.mark('statue', 180, 6.5, 1.6, 4.6);
    },
  },
  // Село в стария кастел: големият дъб, грънчари и кошери зад кърпената стена.
  storgozia: {
    wall: 'patched', exits: [165], fill: 1,
    build(k) {
      k.put('longhouse', 20, 29); k.put('great_oak', 12, 25.5);  k.put('kiln', -36, 21); k.put('kiln', -48, 22); k.put('forge', 142, 25); k.put('granary', 104, 24); k.put('granary', 112, 31);
      all(k, [['loghouse', -76, 29, 0.7], ['zemlyanka', -52, 32, 0.3], ['loghouse', -104, 27, 0.9], ['zemlyanka', -122, 30, 0.5], ['loghouse', -168, 29, 0.8], ['zemlyanka', 88, 31, 0.2], ['zemlyanka', 128, 32, 0.6], ['zemlyanka', 38, 32, 0.8], ['loghouse', -14, 32, 0.4], ['zemlyanka', 160, 32, 0.1], ['stall', 84, 18.5], ['stall', -66, 18], ['stall', -152, 18], ['well', 122, 18], ['hives', 176, 34], ['hives', 170, 34], ['haystack', -90, 34], ['haystack', 74, 36], ['woodpile', -30, 30], ['cart', 150, 32], ['barrels', -112, 20], ['drying', -138, 20], ['woodpile', 46, 24]]);
      k.mark('campfire', 20, 6, 2, 1.2); k.mark('idol', 180, 6, 1.4, 5);
    },
  },
  // Крепостта на голямата река: щаб с двор, каменоделци, моряшки склад.
  bononia: {
    exits: [-160], fill: 1,
    build(k) {
      k.put('principia', 178, 28.5); k.put('domus', 8, 26, { v: 0.6 }); k.put('stoneyard', 130, 24); k.put('stoneyard', 138, 33); k.put('barracks', 66, 29); k.put('horreum', 98, 28); k.put('forge', 34, 26);
      row(k, 'stonehouse', 31.5, -150, -40, 14.5); all(k, [['stall', -104, 18.5], ['stall', 48, 18.5], ['stall', -62, 18.5], ['well', 152, 17.8], ['crates', 112, 20], ['amphorae', 84, 20], ['barrels', 80, 35], ['cart', 118, 34], ['woodpile', 22, 34], ['drying', -24, 32], ['drying', -18, 24], ['cart', -130, 21]]); braziers(k, 6, 0);
    },
  },
  // Град на хълма: къщи кули една над друга и водохранилище.
  zikideva: {
    exits: [-120], fill: 1, lanes: ZLANES,
    build(k) {
      k.put('basilica', 170, 29); k.put('cistern', 104, 23); k.put('domus', 2, 28, { v: 0.3 }); k.put('forge', 74, 24); [[34, 42], [28, 40], [262, 42], [320, 32], [94, 24], [200, 24], [225, 24]].some(([a, r]) => k.put('herbgarden', a, r, { gap: 0.4 }));
      k.street('towerhouse', ZLANES[0], 7.6); k.street('towerhouse', ZLANES[1], 7.6); k.along('towerhouse', 0, 359, 2.2, { gap: 1 });
      all(k, [['stall', 14, 20.5], ['stall', 102, 20.5], ['stall', -20, 20.5], ['well', 152, 20], ['amphorae', 62, 30], ['crates', 44, 40], ['woodpile', -112, 24], ['barrels', -90, 21], ['cart', 112, 24], ['drying', 34, 42], ['drying', 186, 26], ['hives', 170, 42], ['woodpile', 64, 40]]); braziers(k, 6, 10);
    },
  },
  // Градът на солта и на нестинарите: солници край водата и кръг от жарава.
  deultum: {
    exits: [], fill: 1,
    build(k) {
      const s = k.sea ?? 90; k.put('fire_circle', s - 122, 29); k.put('saltpans', s - 24, 34, FLAT); k.put('saltpans', s + 26, 34, FLAT); k.put('warehouse', s + 64, 32); k.put('basilica', s + 172, 31); k.put('forge', s - 78, 26);
      seaRow(k, 43, 36); row(k, 'fisher', 38, s - 96, s - 56, 12); row(k, 'stonehouse', 38, s + 88, s + 112, 12); k.put('insula', s - 154, 34);
      all(k, [['stall', s + 44, 21], ['stall', s - 46, 21], ['stall', s + 100, 21], ['well', s + 146, 20], ['amphorae', s + 52, 38], ['barrels', s + 48, 28], ['crates', s + 80, 24], ['drying', s - 44, 38], ['drying', s - 40, 30], ['cart', s + 78, 40], ['woodpile', s - 100, 26]]); braziers(k, 5);
    },
  },
  // Старият римски град на извори и лозя с малък театър на площада.
  beroe: {
    exits: [150], fill: 1,
    build(k) {
      k.put('theatre', 98, 28.5, { w: 19, d: 15.5, h: 6 }); k.put('vineyard', -152, 32); k.put('vineyard', -172, 32); k.put('stoa', 40, 24); k.put('baths', -34, 28); k.put('forge', 170, 23);
      row(k, 'domus', 30, -128, -70, 27); all(k, [['insula', 6, 30], ['stonehouse', 62, 34, 0.3], ['stonehouse', 130, 33, 0.7], ['stall', -58, 18.5], ['stall', -110, 18.5], ['stall', 130, 18.5], ['well', -8, 18.3], ['amphorae', -140, 21], ['amphorae', -134, 23], ['barrels', -160, 22], ['cart', 122, 23], ['crates', 22, 19], ['woodpile', 178, 32]]); braziers(k, 6); for (const a of [-20, 20]) k.mark('column', 98 + a, k.plaza - 0.8, 1, 5.4, { v: 0.2 });
    },
  },
  // Градът на хълмовете: големият театър гледа площада, а срещу него върви колонада.
  philipopol: {
    exits: [60], fill: 1,
    build(k) {
      k.put('domus', 4, 33, { v: 0.7 }); k.put('theatre', 170, 34.5); k.put('stoa', -76, 25.5); k.put('stoa', -34, 25.5); k.put('baths', 128, 36); k.put('basilica', 28, 34); k.put('forge', 104, 27);
      row(k, 'towerhouse', 43, -152, -60, 11); k.put('domus', -58, 41); all(k, [['insula', 58, 41], ['stonehouse', 100, 43, 0.4], ['stall', -118, 22], ['stall', 60, 22], ['stall', 8, 22], ['well', 138, 22], ['amphorae', -126, 28], ['amphorae', -132, 32], ['crates', 48, 26], ['barrels', 72, 32], ['cart', 110, 38], ['cart', -112, 34], ['drying', -92, 35], ['woodpile', 92, 35]]);
      braziers(k, 8, 12); for (let i = 0; i < 4; i++) k.mark('column', 145 + i * 17, k.plaza - 0.8, 1, 5.4, { v: 0.2 }); k.mark('statue', 0, 7, 1.6, 4.6);
    },
  },
  // Голямата Сердика: ротондата, базиликата, щабът и казармите около широкия площад.
  serdika: {
    exits: [-100, 95], fill: 1,
    build(k) {
      k.put('rotunda', 180, 31); k.put('metropolis', 140, 38); k.put('principia', -136, 36); k.put('stoa', 40, 27); k.put('stoa', -44, 27); k.put('baths', 98, 38); k.put('hotspring', -166, 43); k.put('barracks', -84, 40); k.put('forge', 116, 29);
      row(k, 'insula', 45, -64, -6, 14.5); row(k, 'domus', 44, 14, 60, 17); all(k, [['stonehouse', 78, 47, 0.2], ['stonehouse', 168, 48, 0.6], ['stall', 10, 23.5], ['stall', -10, 23.5], ['stall', 74, 23.5], ['stall', -78, 23.5], ['well', 156, 23.5], ['amphorae', 66, 32], ['crates', -108, 26], ['barrels', -112, 30], ['cart', 122, 46], ['cart', -70, 32], ['woodpile', 108, 25], ['herbgarden', -112, 46]]);
      braziers(k, 8, 0); for (let i = 0; i < 4; i++) k.mark('column', 157 + i * 15, k.plaza - 0.8, 1, 5.4, { v: 0.2 }); k.mark('statue', 0, 8, 1.6, 4.6);
    },
  },
};
