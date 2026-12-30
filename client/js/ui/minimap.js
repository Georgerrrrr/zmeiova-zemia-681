import { POIS } from '../../shared/geo.js';
import { dungeonAt } from '../../shared/dungeons.js';
import { MOBS, QUESTS } from '../../shared/data/index.js';
import { perk } from '../../shared/data/races.js';
import { h, ico, store } from './dom.js';
import { iconPath } from './icons.js';
import { mapArt, seaArt, riverPaths, toMap, SCALE, isSeen } from './mapart.js';
import { lit, landBorder } from './maplands.js';
import { getMark, setMark, drawSign } from './mapsigns.js';
import { T } from '../i18n/index.js';
import { questHelp, wantedMobs } from '../core/questhelp.js';
import { focused, isTracked } from './focus.js';
const TAU = Math.PI * 2;
export function createMinimap(ctx) {
  const { state } = ctx, S = 168, cv = h('canvas', { width: S * 2, height: S * 2, 'aria-label': T('Миникарта') }), g = cv.getContext('2d');
  const Z = [45, 90, 180, 400]; let zi = store.get('mz', 1), art = null, world = null, nodes = [], nodeT = 0, lx = 1e9, lz = 0, lt = 0;
  mapArt().then((a) => { art = a; lt = 0; }); import('../../shared/world.js').then((w) => { world = w; }).catch(() => {});
  const zoom = (d) => { zi = Math.max(0, Math.min(Z.length - 1, zi + d)); store.set('mz', zi); lt = 0; };
  // Стрелката на героя е отделно платно над картата: върти се всеки кадър, а картата се прерисува по-рядко.
  const me_ = h('canvas', { width: 48, height: 48, class: 'mm-me', 'aria-hidden': 'true' }); { const q = me_.getContext('2d'); q.translate(24, 24); q.beginPath(); q.moveTo(0, -17); q.lineTo(11, 13); q.lineTo(0, 7); q.lineTo(-11, 13); q.closePath(); q.fillStyle = '#ffe9a8'; q.fill(); q.lineWidth = 3; q.strokeStyle = '#2a1203'; q.stroke(); }
  let yaw = null;
  /** Всеки кадър: точно посоката на героя в този миг, без изглаждане и закъснение. */
  function turn() { if (state.pos.yaw === yaw) return; yaw = state.pos.yaw; me_.style.transform = `rotate(${(Math.PI - yaw).toFixed(4)}rad)`; }
  // Следене на враговете: изключено, докато играчът не го пусне. Бутонът помни избора.
  let mobs = store.get('mmMobs', false);
  const eye = h('button', { class: 'ib mz mobs', onclick: () => { mobs = !mobs; store.set('mmMobs', mobs); lt = 0; showEye(); } }, ico('wolf'));
  const showEye = () => { const t = mobs ? T('Скрий враговете от миникартата') : T('Покажи враговете на миникартата'); eye.title = t; eye.setAttribute('aria-label', t); eye.setAttribute('aria-pressed', String(mobs)); eye.classList.toggle('on', mobs); }; showEye();
  const ring = h('div', { class: 'mm-ring' }), el = h('div', { class: 'mm' }, cv, me_, ring, h('span', { class: 'mm-n' }, T('С')), h('button', { class: 'ib mz in', 'aria-label': T('Приближи миникартата'), onclick: () => zoom(-1) }, ico('plus')), h('button', { class: 'ib mz out', 'aria-label': T('Отдалечи миникартата'), onclick: () => zoom(1) }, h('b', null, '–')), eye);
  cv.addEventListener('click', () => ctx.toggle('map'));
  // посочиш ли знак, името му излиза под картата
  let hits = []; const tip = h('span', { class: 'mm-tip', hidden: true }); el.append(tip);
  cv.addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * S * 2, y = (e.clientY - r.top) / r.height * S * 2; let b = null, bd = 1e9; for (const q of hits) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < q[2] + 6 && d <= bd) { bd = d; b = q; } } tip.hidden = !b; if (b) tip.textContent = b[3]; });
  cv.addEventListener('pointerleave', () => { tip.hidden = true; });
  const dot = (x, y, r, c, s) => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = c; g.fill(); if (s) { g.lineWidth = 2; g.strokeStyle = s; g.stroke(); } };
  const glyph = (id, x, y, s, c) => { g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 512, s / 512); g.lineWidth = 70; g.strokeStyle = '#1a0f07'; const p = iconPath(id); g.stroke(p); g.fillStyle = c; g.fill(p); g.restore(); };
  function draw(now) {
    const p = state.pos, me = state.me; if (!me) return; hits = []; const R = Z[zi], C = S, k = C / R; // платното е 2x
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#6f7a4a'; g.fillRect(0, 0, S * 2, S * 2); const P = (x, z) => [(x - p.x) * k + C, (z - p.z) * k + C];
    const dg = dungeonAt(p.x, p.z);
    if (dg) { // план на подземието
      const ox = p.x - dg.x, oz = p.z - dg.z; g.fillStyle = '#17100c'; g.fillRect(0, 0, S * 2, S * 2);
      for (const [grow, c] of [[2.4, '#6b5138'], [0, '#a98d62']]) for (const q of dg.d.rooms) { const [x, y] = P(ox + q.x - q.w / 2 - grow / 2, oz + q.z - q.d / 2 - grow / 2); g.fillStyle = c === '#a98d62' && q.kind === 'boss' ? '#b0704c' : c; g.fillRect(x, y, (q.w + grow) * k, (q.d + grow) * k); }
      g.fillStyle = '#4a3726'; for (const q of dg.d.pillars) dot(...P(ox + q.x, oz + q.z), q.r * k, '#4a3726');
      dot(...P(ox + dg.d.exit.x, oz + dg.d.exit.z), 9, '#8fd0ff', '#0b2036');
    } else if (art) { const [mx, my] = toMap(p.x - R, p.z - R), w = R * 2 * SCALE; g.imageSmoothingQuality = 'medium'; g.drawImage(art, mx, my, w, w, 0, 0, S * 2, S * 2); }
    if (!dg) { g.strokeStyle = '#4b8fb0'; riverPaths(g, P, k, 3); g.setLineDash([12, 8]); landBorder(g, P, lit(), [[4, '#a3232a']]); g.setLineDash([]); const sea = seaArt(); if (sea) { const [mx, my] = toMap(p.x - R, p.z - R), w = R * 2 * SCALE; g.drawImage(sea, mx, my, w, w, 0, 0, S * 2, S * 2); } }
    const known = (id, q) => isSeen(q.x, q.z) || !!me?.visited?.includes(id) || !!me?.discovered?.includes?.(id); // неразкритото не издава и малката карта
    for (const id in POIS) { const q = POIS[id]; if (q.inner || !known(id, q) || Math.abs(q.x - p.x) > R + q.radius || Math.abs(q.z - p.z) > R + q.radius) continue; const [x, y] = P(q.x, q.z); g.beginPath(); g.arc(x, y, q.radius * k, 0, TAU); g.fillStyle = q.kind === 'city' ? 'rgba(255,226,150,.25)' : 'rgba(160,30,30,.22)'; g.fill(); g.lineWidth = 3; g.strokeStyle = q.kind === 'city' ? 'rgba(255,226,150,.8)' : 'rgba(200,60,50,.7)'; g.stroke(); if (q.kind !== 'city') hits.push([x, y, 14, q.name]); if (q.kind !== 'city') glyph(q.kind === 'altar' ? 'skull' : 'star', x, y, 26, '#ffd9a0'); }
    if (world?.nodesNear && R < 200) {
      const ore = perk(state.me?.race, 'oreSight', 90); if (now - nodeT > 1500) { nodeT = now; nodes = world.nodesNear(p.x, p.z, Math.min(R, Math.max(90, ore))).filter((n) => { const t = world.NODE_TYPES[n.type]; return t && t.prof !== 'woodcutting' && t.prof && n.type !== 'rock' && (t.prof === 'mining' || Math.hypot(n.x - p.x, n.z - p.z) <= 90); }); }
      for (const n of nodes) { if (state.nodesDown.has(n.id)) continue; const [x, y] = P(n.x, n.z), t = world.NODE_TYPES[n.type].prof; g.fillStyle = t === 'mining' ? '#ffb066' : t === 'fishing' ? '#9fe0ff' : '#b6f07a'; g.strokeStyle = '#1a0f07'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 6, y); g.lineTo(x, y + 7); g.lineTo(x - 6, y); g.fill(); g.stroke(); hits.push([x, y, 9, world.NODE_TYPES[n.type].name]); }
    }
    const fid = focused(), Q = questHelp().filter((q) => isTracked(q.id)), want = wantedMobs(), F = Q.filter((q) => q.id === fid);
    for (const q of F) for (const s of q.spots) if (s.r && Math.abs(s.x - p.x) < R + s.r && Math.abs(s.z - p.z) < R + s.r) { const [x, y] = P(s.x, s.z); g.beginPath(); g.arc(x, y, s.r * k, 0, TAU); g.fillStyle = 'rgba(255,200,40,.2)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(255,214,70,.85)'; g.stroke(); }
    const late = [];
    for (const e of state.ents.values()) {
      const [x, y] = P(e.x, e.z); if (x < 0 || y < 0 || x > S * 2 || y > S * 2) continue;
      if (e.kind === 'npc') { if (e.quest) { late.push([e.quest, x, y]); hits.push([x, y, 18, `${e.name} · ${e.quest === '?' ? T('приема готова поръка') : T('има поръка за теб')}`]); } } else if (e.kind === 'player') { hits.push([x, y, 10, e.name]); dot(x, y, 6, e.pvp && me.pvp ? '#ff5a4a' : '#6cb8ff', '#0b2036'); } else if (e.kind === 'grave') { if (dg) glyph('tomb', x, y, 24, '#e8dcc0'); }
      else if (mobs && !e.dead && e.anim !== 'dead') { const b = MOBS[e.mob]?.behavior; if (e.boss) glyph('skull', x, y, 34, '#ff5a4a'); else { if (want.has(e.mob)) dot(x, y, 10, '#ffd23e', '#2a0d08'); dot(x, y, e.elite ? 7 : 5, b === 'hostile' ? '#ff5442' : b === 'neutral' ? '#ffd23e' : '#cfc7b4', '#2a0d08'); } }
    }
    g.font = 'bold 34px Madara, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [t, x, y] of late) { g.lineWidth = 7; g.strokeStyle = '#1a0f07'; g.strokeText(t, x, y); g.fillStyle = '#ffd23e'; g.fillText(t, x, y); }
    const rim = (x, z, c) => { let dx = (x - p.x) * k, dy = (z - p.z) * k; const d = Math.hypot(dx, dy), m = C - 26; if (d > m) { const a = Math.atan2(dy, dx); g.save(); g.translate(C + Math.cos(a) * m, C + Math.sin(a) * m); g.rotate(a); g.beginPath(); g.moveTo(14, 0); g.lineTo(-7, 9); g.lineTo(-3, 0); g.lineTo(-7, -9); g.closePath(); g.fillStyle = c; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#1a0f07'; g.stroke(); g.restore(); } return d <= m; };
    for (const m of state.party || []) if (m.id !== me.id && m.x != null && rim(m.x, m.z, '#6cb8ff')) dot(...P(m.x, m.z), 8, '#6cb8ff', '#fff');
    for (const q of [...Q].sort((a, b) => (a.id === fid) - (b.id === fid))) { // главната поръка е голяма и ярка, другите са бледи точки
      const s = q.spots[0], on = q.id === fid; if (!s) continue; let dx = (s.x - p.x) * k, dy = (s.z - p.z) * k; const d = Math.hypot(dx, dy), m = C - 24, name = QUESTS[q.id]?.name || ''; g.globalAlpha = on ? 1 : 0.45;
      if (d > m) { if (on) rim(s.x, s.z, '#ffd23e'); const z = (m - (on ? 24 : 6)) / d; dx *= z; dy *= z; dot(C + dx, C + dy, on ? 9 : 6, q.ready ? '#6cc24a' : '#ffd23e', '#1a0f07'); } else if (!q.ready || !s.r) { if (!s.r || !on) dot(C + dx, C + dy, on ? 9 : 6, q.ready ? '#6cc24a' : '#ffd23e', '#1a0f07'); }
      g.globalAlpha = 1; hits.push([C + dx, C + dy, 16, name]);
    }
    if (!dg) for (const [gx, gz] of me.graves || []) { let [x, y] = P(gx, gz); if (!rim(gx, gz, '#f4ecd8')) { const a = Math.atan2(y - C, x - C); x = C + Math.cos(a) * (C - 52); y = C + Math.sin(a) * (C - 52); } glyph('tomb', x, y, 34, '#f4ecd8'); } // къде си паднал; извън кръга: стрелка на ръба и знак до нея
    const mk = dg ? null : getMark(); if (mk) { if (Math.hypot(mk.x - p.x, mk.z - p.z) < 14) { setMark(null); ctx.toast(T('Стигна до отбелязаното: {name}', { name: mk.name })); } else if (rim(mk.x, mk.z, '#8fe8dc')) drawSign(g, 'mark', ...P(mk.x, mk.z), 30); }
  }
  return { el, turn, /** карта: 2 до 8 пъти в секунда; стрелката (turn) се вика всеки кадър */ tick() { const t = performance.now(), p = state.pos, mv = Math.hypot(p.x - lx, p.z - lz); if (t - lt < (mv > 0.4 ? 130 : 500)) return; lt = t; lx = p.x; lz = p.z; draw(t); } };
}
