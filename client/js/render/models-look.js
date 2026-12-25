// Превръща раса + клас + пол + look + предмети в облик („outfit"), който models-human.js строи.
import { L } from './models-mat.js';
import { shade } from './models-geo.js';

const SKIN = { bulgar: '#d9a47c', slav: '#eec3a0', thracian: '#c98f64', romei: '#d8a27a', zmey: '#bd9a76', samodiva: '#f4dcd0' };
const EYE = { bulgar: '#4a3018', slav: '#3f7ab8', thracian: '#4c7a3a', romei: '#5a3a1c', zmey: '#f0a818', samodiva: '#58c8f0' };
const RACECOL = { bulgar: ['#6a2a1e', '#5a3a26', '#a81c1c'], slav: ['#2f5a3a', '#d8ceb8', '#b03020'], thracian: ['#7a3a5a', '#5a4a34', '#d08a2c'], romei: ['#5a1f4a', '#6a5a48', '#d6a83a'], zmey: ['#1f5a44', '#3a3a34', '#d08a2c'], samodiva: ['#4a7a9a', '#c8d8d8', '#8a5ab8'] };
let ITEMS = {}, RACES = {}; const BG = new Map(); // обликът се познава по българското име, независимо от езика на играта
export const setLookData = (items, races) => { ITEMS = items || {}; RACES = races || {}; for (const i of Object.values(ITEMS)) BG.set(i.id, i.name); };
const has = (it, re) => it && re.test(((it.id || '') + ' ' + (BG.get(it.id) || it.name || '')).toLowerCase());
const hash = (s) => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** Стил на нагръдник по предмета. */
function chestStyle(it, classId) {
  if (has(it, /kuker|кукер|козин|рунтав|shaggy/)) return 'kuker';
  if (has(it, /lamel|scale|ламел|люсп|пластин|plate/)) return 'lamellar';
  if (has(it, /mail|chain|ризниц|халк|плетен/)) return 'mail';
  if (has(it, /robe|мантия|роба|одея|расо|одежд|vestment/)) return 'robe';
  if (has(it, /fur|kozhuh|кожух|вълч|мечеш|козе|овч|sheep/)) return classId === 'berserker' ? 'kuker' : 'fur';
  if (has(it, /leather|кожен|кожена|jerkin|елек|vest/)) return 'leather';
  if (has(it, /shirt|linen|риза|ленен|туника|tunic/)) return 'shirt';
  return { warrior: it && it.level >= 8 ? 'lamellar' : 'mail', berserker: 'kuker', mage: 'robe', priest: 'robe', ranger: 'leather', rogue: 'leather' }[classId] || 'shirt';
}
function headStyle(it, classId) {
  const v = hash(it.id), q = it.quality || 0, col = it.color;
  if (has(it, /mask|маска|kuker|кукер/) || classId === 'berserker') return { kind: 'mask', col, q, v };
  if (has(it, /hood|качул|ямурлук/)) return { hood: col || '#3a3a34' };
  if (has(it, /crown|корон|венец|диадем|circlet/)) return { kind: 'crown', q };
  if (has(it, /kalpak|калпак|fur_hat|шапка|fur/)) return { kind: 'kalpak', fur: it.color || '#3a2a1e', feather: classId === 'ranger', q };
  if (has(it, /ромей|roman|romei|scholar|легион/) && has(it, /helm|шлем/)) return { kind: 'roman', col: '#cfd6de', q };
  if (has(it, /helm|шлем/) || it.icon === 'helmet' && classId === 'warrior') return { kind: 'helm', col: q >= 3 ? '#e8cf90' : '#cfd6de', q, tail: ['#1c1512', '#a81c1c', '#efe6d2'][v % 3] };
  return { mage: { kind: 'felt', col: col || '#d8d0bc', q }, priest: { kind: 'felt', col: '#efe8d8', fur: '#f4efe4', q }, ranger: { kind: 'kalpak', fur: '#4a3422', feather: true, q }, rogue: { hood: col || '#2e2a30' }, warrior: { kind: 'helm', q } }[classId] || { kind: 'kalpak', fur: '#3a2a1e', q };
}
export function weaponSpec(it, classId, hasOff) {
  if (!it) return null; const kind = it.weapon ? it.weapon.kind : it.tool ? { axe: 'axe', pickaxe: 'pick', hammer: 'hammer' }[it.tool.kind] : null; if (!kind) return null; const q = it.quality || 0, v = hash(it.id);
  const w = { kind, q, v, col: q >= 1 && it.color ? shade(it.color, 1.25) : '#cfd6de' };
  if (kind === 'axe' && (classId === 'berserker' || has(it, /great|двуръч|голям|секир|бойна брад/)) && !hasOff) w.big = true;
  if (kind === 'mace' && has(it, /club|кривак|сопа|тояг/)) w.kind = 'club'; if (has(it, /spear|копие/)) w.kind = 'spear';
  if (kind === 'staff') { w.v = classId === 'priest' ? 0 : 1; w.gem = it.color || (classId === 'priest' ? '#ffd870' : '#60d8ff'); }
  if (kind === 'sword') w.v = has(it, /spath|спат|ромей|прав|меч/) && !has(it, /сабя|saber|sabre/) ? 1 : 0;
  if (classId === 'rogue' && kind === 'dagger' && !hasOff) w.dual = true;
  return w;
}
/**
 * s: {race, classId, look:{hair,hairColor,skin,beard,sex}, equip:{slot:itemId}, npc?:role, over?:{...}}
 * → пълно описание за buildHuman + ключ за кеша.
 */
const mixHex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
export function resolveLook(s) {
  const race = RACECOL[s.race] ? s.race : 'bulgar', cls = s.classId || 'none', k = s.look || {}, eq = s.equip || {}, f = k.sex === 'f', RC = RACECOL[race], it = (x) => (x !== 'weapon' && x !== 'offhand' && /^start_/.test(eq[x] || '')) ? null : ITEMS[eq[x]] || null; const R = RACES[race];
  const a = { race, classId: cls, f, skin: k.skin || SKIN[race], hairC: k.hairColor || '#3a2618', style: [0, 1, 4, 2, 5, 3][(k.hair ?? 0) % 6], beard: f ? 0 : (k.beard ?? 0), eye: (R && R.look && R.look.eye) || EYE[race], stubble: !f && !(k.beard > 0) && race !== 'samodiva', marten: true, linen: { slav: '#f6efe0', romei: '#e8dcc4', samodiva: '#fbf8f2', zmey: '#d8d0b8' }[race] };
  const poturi = { kind: 'poturi', col: { bulgar: '#4a3424', slav: '#d8ceb8', thracian: '#5a4632', romei: '#7a6a58', zmey: '#33403a', samodiva: '#b8c8cc' }[race], cord: '#2a1c14', shoe: '#6a4326' }; a.legs = poturi; a.torso = { style: 'shirt' };
  switch (cls) { // класов облик по подразбиране
    case 'warrior': a.torso = { style: 'mail', col: '#8d8a86', accent: RC[2] }; a.legs = { kind: 'poturi', col: RC[0], boots: '#4a2c1c' }; a.amulet = null; break;
    case 'berserker': a.torso = { style: 'kuker', col: { bulgar: '#cfc0a4', slav: '#efe6d2', thracian: '#8a5a34', romei: '#a89878', zmey: '#4a5a4a', samodiva: '#e8eef0' }[race], accent: { bulgar: '#4a3222', slav: '#8a6a4a', thracian: '#3a2218', romei: '#5a3a5a', zmey: '#1c2a24', samodiva: '#8ab0c0' }[race] }; a.legs = { ...poturi, wrap: '#d8ccb0' }; break;
    case 'mage': a.torso = { style: 'robe', col: { bulgar: '#2f4a7a', slav: '#2f6a5a', thracian: '#6a3a7a', romei: '#5a1f4a', zmey: '#1f5a4a', samodiva: '#7ab0d0' }[race], trim: L.shev3, stole: L.shev3 }; a.legs = { ...poturi }; a.amulet = 'moon'; break;
    case 'priest': a.torso = { style: 'robe', col: race === 'zmey' ? '#e0d4b0' : '#f2ead8', trim: L.shev1, stole: L.shev1 }; a.legs = { ...poturi, col: '#d8ceb8' }; a.amulet = 'sun'; break;
    case 'ranger': a.torso = { style: 'leather', col: { bulgar: '#7a4a28', slav: '#4a6a34', thracian: '#8a5a30', romei: '#6a4a5a', zmey: '#2f5a44', samodiva: '#5a8a7a' }[race], fur: '#a88a60' }; a.quiver = true; a.legs = { ...poturi }; break;
    case 'rogue': a.torso = { style: 'leather', col: { bulgar: '#3a2c28', slav: '#34403a', thracian: '#4a3040', romei: '#3a2a44', zmey: '#22382e', samodiva: '#3a4a60' }[race], pads: true }; a.legs = { kind: 'slim', col: '#2e2a2a', boots: '#33241c' }; break;
    case 'none': a.torso = { style: race === 'romei' ? 'tunic' : 'shirt', col: '#e8dcc4', accent: RC[0], vest: race === 'romei' ? null : RC[0] }; break;
  }
  if (cls !== 'none' && race === 'thracian' && !f && cls === 'warrior') a.torso.accent = '#d08a2c';
  const ch = it('chest'), lg = it('legs'), hd = it('head'), cp = it('cape'), wp = it('weapon'), of = it('offhand');
  if (ch) { const st = chestStyle(ch, cls), q = ch.quality || 0, c = ch.color; const T = { style: st, q }; if (st === 'mail' || st === 'lamellar') { T.col = q >= 4 ? '#f0cf80' : q >= 1 && c ? shade(c, 1.3) : '#96928c'; T.accent = RC[2]; } else if (st === 'kuker') { T.col = a.torso.style === 'kuker' ? a.torso.col : c || '#cfc0a4'; T.accent = c || '#4a3222'; } else if (st === 'robe') { T.col = c || a.torso.col || '#efe6d2'; T.trim = [L.shev1, L.shev2, L.shev3][hash(ch.id) % 3]; if (cls === 'priest') T.trim = L.shev1; T.stole = q >= 1 ? T.trim : null; } else { T.col = c || a.torso.col || '#7a4a28'; T.fur = q >= 1 || cls === 'ranger' ? '#c8b088' : null; T.pads = q >= 2 || cls === 'rogue'; if (st === 'shirt') T.vest = c; } a.torso = T; }
  if (lg) { const c = lg.color || a.legs.col; if (has(lg, /greave|наколен|желез|mail|ризнич|плоч|бронзов|стоман/)) a.legs = { kind: 'slim', col: '#3a3030', boots: '#4a3020', greave: [lg.quality >= 1 ? shade(c, 1.2) : '#b4bcc4', L.metal, 0.9] }; else if (has(lg, /boot|ботуш|чизм|кожен|leather/) || a.legs.boots) a.legs = { kind: 'poturi', col: c, boots: shade(c, 0.6) }; else a.legs = { ...a.legs, col: c }; }
  if (cls === 'warrior' && a.torso.style === 'lamellar' && !lg) a.legs.greave = ['#b4bcc4', L.metal, 0.9];
  if (hd) { const h = headStyle(hd, cls); if (h.hood) a.hood = h.hood; else a.head = h; } else if (!s.bareHead) { // глава без предмет: народно
    if (cls === 'berserker') a.head = { kind: 'maskUp', v: race.length, col: { bulgar: '#8a2418', slav: '#a8542a', thracian: '#5a2a18', romei: '#5a2a5a', zmey: '#1f5a3a', samodiva: '#3a6a9a' }[race], fur: a.torso.col }; else if (cls === 'rogue') a.hood = shade(a.torso.col, 0.9); else if (cls === 'mage') a.head = { kind: 'felt', col: shade(a.torso.col, 1.15), trim: L.shev3 };
    else if (cls === 'priest') a.head = { kind: 'felt', col: '#f2ead8', fur: '#efe8d8' }; else if (cls === 'ranger') a.head = race === 'thracian' ? { kind: 'alopekis' } : { kind: 'kalpak', fur: '#4a3422', feather: true, top: RC[2] }; else if (cls === 'warrior') { if (race === 'bulgar' && !f) a.head = { kind: 'kalpak', fur: '#2e2018', top: '#a81c1c' }; else a.headband = L.shev1; } else if (race !== 'samodiva') a.headband = L.shev2;
  }
  if (cp) { const c = cp.color || RC[0], q = cp.quality || 0; a.cape = { col: c, trim: [L.shev1, L.shev2, L.shev3][hash(cp.id) % 3], fur: has(cp, /fur|кож|вълч|мечеш|козин|wolf|bear/) || q >= 2 ? '#c8b494' : null, hoodDown: has(cp, /ямурлук|hood/) }; if (q >= 3) a.cape.trim2 = L.rug; if (cp.icon === 'wings') a.cape = { wings: cp.color || '#a82a1a', col: cp.color || '#a82a1a', trim: L.scales }; }
  a.weapon = weaponSpec(wp, cls, !!of); if (of) a.offhand = (of.weapon && of.slot === 'weapon') || of.weapon ? weaponSpec(of, cls, true) : of.icon === 'bell' ? { kind: 'bell', col: of.color || '#b8842c', q: of.quality || 0, v: 0 } : of.icon === 'scroll' ? { kind: 'scroll', q: 0, v: 0 } : of.icon === 'amulet' ? null : { kind: 'shield', col: of.color || RC[2], q: of.quality || 0, v: hash(of.id) }; if (of && of.icon === 'amulet') a.amulet = 'sun';
  if (f && cls === 'none') a.beads = true; if (f && (cls === 'warrior' || cls === 'ranger')) a.beads = false;
  if (s.over) { for (const x in s.over) a[x] = s.over[x]; }
  { const fid = s.faceId || JSON.stringify([race, cls, k]), h = hash(fid + 'q'), u = (n) => ((h >>> n) & 15) / 15, gray = /^#(c8c4bc|b0a8a0|d8d|e8e8)/i.test(a.hairC); a.age = gray ? 0.8 + u(0) * 0.2 : (f ? 0.0 : 0.04) + u(0) ** 1.4 * (f ? 0.5 : 0.8); a.lean = u(4) * 0.75; a.face = [u(8) * 2 - 1, u(12) * 2 - 1, u(16) * 2 - 1, u(20) * 2 - 1];
    if (/vampir/.test(fid)) { a.age = 0.5; a.lean = 1; a.eye = '#ff2a14'; a.glowEye = true; a.skin = '#b8b4b0'; a.style = 1; a.vamp = true; } }
  if (f) { // женски накити и забрадки според род, възраст и занаят
    if (race !== 'samodiva' && race !== 'zmey') a.skin = mixHex(a.skin, '#ecd2be', 0.22);
    const v = hash((s.faceId || '') + race + (k.hair ?? 0) + (k.hairColor || '') + (k.skin || '')), old = a.age > 0.6, own = !!(s.over && 'head' in s.over); a.fs = v % 3; a.headband = null; a.beads = a.beads && !(v & 1);
    if (!hd && !own && a.head && a.head.kind !== 'maskUp' && !(cls === 'ranger' && race === 'bulgar')) a.head = null; if (!hd && cls === 'rogue' && !s.over) { a.hood = null; a.head = { kind: 'scarf', col: shade(a.torso.col, 1.3), tie: 1 }; }
    if (!hd && !own && !a.head && !a.hood) { if (old || cls === 'priest') a.head = { kind: 'scarf', col: cls === 'priest' ? '#f4eee0' : ['#efe6d2', '#8a2a22', '#e8dcc0'][v % 3], tie: 0, coins: cls === 'priest' }; else if (race === 'slav') a.wreath = true; else if (race === 'thracian') a.head = { kind: 'scarf', col: '#a8281e', tie: 1, coins: true }; else if (race !== 'samodiva') a.coins = true; }
    if (a.head && a.head.kind === 'scarf') a.head = { tie: (v >> 2) & 1, coins: a.age < 0.45 && !!(v & 2), ...a.head }; a.pendari = cls === 'none' || cls === 'mage' || cls === 'priest'; if (a.pendari) { a.amulet = null; a.beads = false; } a.temple = race !== 'samodiva' && race !== 'zmey' && a.style !== 1 && a.style !== 5; a.coinsOn = a.coins; a.ribbon = ['#a81c1c', '#c98a1c', '#2f4a7a'][v % 3]; }
  if (a.kid) { a.age = 0; a.lean = 0; a.stubble = false; a.beard = 0; a.temple = a.coins = a.coinsOn = a.pendari = false; a.beads = false; a.face = a.face.map((v) => v * 0.4); if (!f) a.style = 0; }
  if (a.head) a.covers = /^(mask|helm|helm2|roman|alopekis)$/.test(a.head.kind) ? 'full' : 'top'; if (a.hood) { a.covers = 'full'; } if (a.head && a.headband) a.headband = null;
  a.kind = a.weapon ? a.weapon.kind : 'unarmed'; a.twoHand = !!(a.weapon && (a.weapon.big || a.weapon.kind === 'spear' && !a.offhand)); a.key = JSON.stringify([a.fs, a.pendari, a.coins, a.temple, a.wreath, a.ribbon, a.brow, a.age, a.lean, a.face, a.glowEye, a.race, a.f, a.skin, a.hairC, a.style, a.beard, a.eye, a.linen, a.torso, a.legs, a.head, a.hood, a.cape, a.weapon, a.offhand, a.quiver, a.amulet, a.beads, a.headband, a.covers, a.marten, a.yoke, a.kid]);
  return a;
}
