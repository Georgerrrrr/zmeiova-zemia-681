// Проверката на земите, поръките по история и нивата. Връща списък с ясни грешки; ползва я lands.test.js.
// data: { LANDS, QUESTS, HISTORY, NPCS, POIS, en, MAX_LEVEL, BORDER, project }: таблиците се подават, за да може тестът да пробва и нарочно счупени.
const inside = (S, x, z) => { let c = false; for (let i = 0, j = S.length - 1; i < S.length; j = i++) { const [ax, az] = S[i], [bx, bz] = S[j]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
const text = (v) => typeof v === 'string' && v.trim().length > 0;
const FIELDS = ['id', 'name', 'year', 'about', 'ruler', 'levels', 'win', 'outline', 'planned', 'late', 'history', 'invented'];

export function checkLands({ LANDS, QUESTS, HISTORY, NPCS, POIS, en, MAX_LEVEL, BORDER, project }) {
  const bad = [], say = (who, what) => bad.push(`${who}: ${what}`), all = Object.values(LANDS), open = [];
  let before = null;
  for (const [key, l] of Object.entries(LANDS)) {
    const who = `земя „${key}“`;
    if (l.id !== key) say(who, `id е „${l.id}“`);
    for (const f of Object.keys(l)) if (!FIELDS.includes(f)) say(who, `непознато поле „${f}“`);
    for (const f of ['name', 'ruler', 'history']) { if (!text(l[f])) say(who, `липсва ${f}`); if (!text(en.LANDS?.[key]?.[f])) say(who, `липсва английски за ${f} (shared/data/en/lands.js)`); }
    if (!Number.isInteger(l.year)) say(who, 'липсва year (цяло число)');
    else { if (before && before.year > l.year) say(who, `годината ${l.year} е преди тази на „${before.id}“ (${before.year}), а стои след нея`); before = l; }
    if (l.planned) { for (const f of ['win', 'outline', 'levels']) if (l[f]) say(who, `е planned, а има ${f}: махни planned, щом земята е готова`); continue; }
    if (!text(l.invented)) say(who, 'липсва invented: кое е измислено'); else if (!text(en.LANDS?.[key]?.invented)) say(who, 'липсва английски за invented (shared/data/en/lands.js)');
    let ok = true;
    const L = l.levels; if (!Array.isArray(L) || L.length !== 2 || !L.every(Number.isInteger) || L[0] < 1 || L[0] > L[1] || L[1] > MAX_LEVEL) { say(who, `levels трябва да е [от, до] между 1 и ${MAX_LEVEL}`); ok = false; }
    if (!Array.isArray(l.win) || !l.win.length) { say(who, 'липсва win: поръката, която я печели'); ok = false; } else if (!Object.hasOwn(QUESTS, l.win[0])) { say(who, `win сочи поръка „${l.win[0]}“, която я няма`); ok = false; }
    if (!Array.isArray(l.outline) || l.outline.length < 3 || !l.outline.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) { say(who, 'outline трябва да е поне 3 точки [дължина, ширина]'); ok = false; }
    if (ok) open.push(l);
  }
  const shape = new Map(open.map((l) => [l.id, l.outline.map((p) => { const q = project(...p); return [q.x, q.z]; })])), at = (x, z) => open.filter((l) => inside(shape.get(l.id), x, z)), order = (l) => all.indexOf(l);
  const landOf = (q) => (q.land ? LANDS[q.land] : (() => { const c = POIS[NPCS[q.giver]?.city]; return c && at(c.x, c.z)[0]; })());
  for (const l of open) {
    const who = `земя „${l.id}“`, w = QUESTS[l.win[0]], later = open.find((o) => order(o) > order(l) && QUESTS[o.win[0]].level < w.level);
    if (!w.main) say(who, `печели се с „${w.id}“, а тя не е от главната сага`);
    if (landOf(w)?.id !== l.id) say(who, `печели се с „${w.id}“, а тя е към „${landOf(w)?.id}“`);
    if (later && !l.late) say(who, `печели се на ниво ${w.level}, след по-късната „${later.id}“ (${QUESTS[later.win[0]].level}): пренареди нивата или сложи late: true с бележка защо`);
    if (!later && l.late) say(who, 'нивата вече следват историята: махни late');
  }
  const twice = new Map(); for (const l of open) for (const id of l.win) { if (twice.has(id)) say(`земя „${l.id}“`, `поръката „${id}“ вече печели „${twice.get(id)}“`); twice.set(id, l.id); }
  for (const q of Object.values(QUESTS)) {
    const who = `поръка „${q.id}“`, l = landOf(q); if (!l) { say(who, q.land ? `няма земя „${q.land}“` : 'градът на даващия не е в никоя земя'); continue; }
    if (l.planned) { say(who, `земята „${l.id}“ още е planned`); continue; }
    if (l.levels && (q.level < l.levels[0] || q.level > l.levels[1])) say(who, `ниво ${q.level} е извън нивата на „${l.id}“ (${l.levels.join('–')})`);
    for (const r of q.requires || []) { const o = Object.hasOwn(QUESTS, r) ? landOf(QUESTS[r]) : null; if (!Object.hasOwn(QUESTS, r)) say(who, `иска поръка „${r}“, която я няма`); else if (o && order(o) > order(l) && !l.late) say(who, `иска „${r}“ от по-късната земя „${o.id}“`); }
  }
  for (const id in HISTORY) { if (!Object.hasOwn(QUESTS, id)) say(`история „${id}“`, 'няма такава поръка'); if (!text(HISTORY[id].text)) say(`история „${id}“`, 'празна бележка'); if (!text(en.HISTORY?.[id]?.text)) say(`история „${id}“`, 'липсва английски (shared/data/en/lands.js)'); }
  for (const p of Object.values(POIS)) { const l = at(p.x, p.z)[0]; if (!l) say(`място „${p.id}“`, 'не е в никоя земя'); else if (p.level > 1 && (p.level < l.levels[0] || p.level > l.levels[1])) say(`място „${p.id}“`, `ниво ${p.level} е извън нивата на „${l.id}“ (${l.levels.join('–')})`); }
  for (let n = 1; n <= MAX_LEVEL; n++) if (!open.some((l) => l.levels[0] <= n && n <= l.levels[1])) say(`ниво ${n}`, 'няма земя за него');
  // очертанията: всяка точка от света е в точно една земя, а съседите имат общи върхове (иначе на картата остава шев)
  const [x0, x1, z0, z1] = [0, 1].flatMap((i) => [Math.min(...BORDER.map((p) => p[i])), Math.max(...BORDER.map((p) => p[i]))]), seen = new Set();
  for (let x = x0 + 40; x < x1; x += 80) for (let z = z0 + 40; z < z1; z += 80) if (inside(BORDER, x, z)) {
    const h = at(x, z).map((l) => l.id), k = h.join(); if (h.length === 1 || seen.has(k)) continue; seen.add(k);
    say('очертания', h.length ? `„${h.join('“ и „')}“ се застъпват при x ${Math.round(x)}, z ${Math.round(z)}` : `дупка между земите при x ${Math.round(x)}, z ${Math.round(z)}`);
  }
  const edges = new Map(); for (const [id, S] of shape) S.forEach((a, i) => { const b = S[(i + 1) % S.length], k = [a.join(), b.join()].sort().join('|'); edges.set(k, { id, a, b, n: (edges.get(k)?.n || 0) + 1 }); });
  for (const { id, a, b, n } of edges.values()) if (n === 1) { const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * 5, nz = (b[0] - a[0]) / d * 5, o = [...at(mx + nx, mz + nz), ...at(mx - nx, mz - nz)].find((l) => l.id !== id); if (o) say('очертания', `„${id}“ и „${o.id}“ се допират, но нямат общи върхове`); }
  return bad;
}
