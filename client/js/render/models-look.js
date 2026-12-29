// Превръща раса + клас + пол + look + предмети в облик („outfit"), който models-human.js строи.
import { L } from './models-mat.js';
import { shade } from './models-geo.js';
import { CHEST, LEGS, CAPE } from './models-wear.js';
import { HEAD, COVER } from './models-wear-head.js';
import { ARMS, SHEATH, SHIELDS, BELLS, AMULETS } from './models-wear-arms.js';
import { realSkin, realHair } from './models-face.js';
import { MOTIF, RARE } from './models-wear-bits.js';

const SKIN = { bulgar: '#cf9a6c', slav: '#f3cdae', thracian: '#b98254', romei: '#bd9a62', zmey: '#b08a5e', samodiva: '#dfe8e4' };
const EYE = { bulgar: '#3a2412', slav: '#3f86d0', thracian: '#4c8a3a', romei: '#6a4420', zmey: '#ffb020', samodiva: '#5ae0e8' };
const RACECOL = { bulgar: ['#6a2a1e', '#5a3a26', '#a81c1c'], slav: ['#2f6a3a', '#d8ceb8', '#c02a22'], thracian: ['#8a4a26', '#5a4a34', '#c87a24'], romei: ['#5a1f4a', '#6a5a48', '#6a2260'], zmey: ['#1f5a44', '#3a3a34', '#c04a1c'], samodiva: ['#6aa8a8', '#c8d8d8', '#8fc8c0'] };
const LEGC = { bulgar: '#5a2218', slav: '#ded4bc', thracian: '#5c3444', romei: '#3a2a44', zmey: '#263a34', samodiva: '#a8ccce' }, BOOTC = { bulgar: '#6a2e1c', slav: '#6a4a2c', thracian: '#a8743a', romei: '#8a2a2c', zmey: '#26231f', samodiva: '#c8d4c8' };
const LINEN = { bulgar: '#a04a32', slav: '#fdf9ec', thracian: '#dcb468', romei: '#6e2a5e', zmey: '#4a423a', samodiva: '#dcf6ee' };
const TX = new Map(), SIM = new Map(); let ITEMS = {}, RACES = {}; const BG = new Map(); // обликът се познава по българското име, независимо от езика на играта
export const setLookData = (items, races) => { ITEMS = items || {}; RACES = races || {}; for (const i of Object.values(ITEMS)) { BG.set(i.id, i.name); TX.set(i.id, (i.name + ' ' + (i.desc || '')).toLowerCase()); } SIM.clear(); };
const has = (it, re) => it && re.test(((it.id || '') + ' ' + (BG.get(it.id) || it.name || '')).toLowerCase());
const hash = (s) => { let h = 7; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

/** Разбърква битовете: близки номера дават съвсем различни лица. */
const mix = (h) => { h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };

/** Стил на нагръдник по предмета. */
function chestStyle(it, classId) {
  if (has(it, /kuker|кукер|козин|рунтав|shaggy/)) return 'kuker';
  if (has(it, /lamel|scale|ламел|люсп|пластин|plate/)) return 'lamellar';
  if (has(it, /mail|chain|ризниц|халк|плетен/)) return 'mail';
  if (has(it, /robe|мантия|роба|одея|расо|одежд|vestment/)) return 'robe';
  if (has(it, /fur|kozhuh|кожух|вълч|мечеш|козе|овч|sheep/)) return classId === 'berserker' ? 'kuker' : 'fur';
  if (has(it, /leather|кожен|кожена|jerkin|елек|безръкавник|vest/)) return 'leather';
  if (has(it, /shirt|linen|риза|ленен|туника|tunic/)) return 'shirt';
  return { warrior: it && it.level >= 15 ? 'lamellar' : 'mail', berserker: 'kuker', mage: 'robe', priest: 'robe', ranger: 'leather', rogue: 'leather' }[classId] || 'shirt';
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
  if (/^[el]_/.test(it.id || '')) w.ep = it.id;
  if (classId === 'rogue' && kind === 'dagger' && !hasOff) w.dual = true;
  return w;
}
// ---------- играчи ----------
const OWN = { chest: CHEST, legs: LEGS, head: HEAD, cape: CAPE, weapon: ARMS, shield: SHIELDS, bell: BELLS, amulet: AMULETS }, HEADEP = { e_kk_mask: { kind: 'mask' }, e_hala_crown: { kind: 'crown' }, e_zmey_helm: { kind: 'crown' }, e_carica_wreath: { kind: 'crown' }, e_zmeitsa_hood: { kind: 'helm2' }, start_mask: { kind: 'maskUp' }, start_cap: { kind: 'felt' }, start_hood: { kind: 'hood' } };
const CAPEP = { e_lamya_cape: { col: '#2f7a48', layer: L.scales, back: '#3f8a50', jag: 0.13, uvs: 1.6, len: 0.98 }, q_founder_cape: { col: '#a01420', back: '#5a0a12', fur: '#fbf6ea', hw: 0.235, trim: L.rug }, e_zmey_wings: {}, e_mornik_cape: { col: '#3a9aa6', layer: L.linen, back: '#0e3a48', jag: 0.045, uvs: 1, len: 1.05, hw: 0.225 } };
const EPS = /^(e_strateg_seal|e_dromihet_ring|e_mornik_pearl|e_lamya_shield|e_zmey_bells|q_treaty_amulet|e_zmeitsa_bells|e_zmeitsa_shield)$/, GOWN = /^(start_gown|start_vestment|cloth_chest_[134]|leather_chest_4|m_veil_robe|u_zmeitsa_robe|e_vampir_coat|cloth_legs_[45]|u_rosina_legs|u_mornik_legs|e_vampir_shroud)$/;
/** Обликът на предмета: свой ред в таблицата или, за непознат, най-близкият по вид и качество, пребагрен в цвета му. */
function own(it, tab) {
  const w = { id: it.id, q: it.quality || 0, ...(it.quality >= 3 ? { col: it.color } : {}) }, T = OWN[tab]; if (T[it.id] || HEADEP[it.id] || CAPEP[it.id] || EPS.test(it.id)) return w; const k = tab + it.id, near = /^mid\d+_(.+)$/.exec(it.id); if (near && T[`${near[1]}_${it.tier}`]) return { ...w, id: `${near[1]}_${it.tier}`, of: it.id, tint: it.color }; /* междинните стъпала носят кройката на по-долното, в свой цвят */
  if (!SIM.has(k)) { const f = (n) => Object.keys(T).filter((id) => { const i = ITEMS[id]; return i && (n > 2 || Math.min(2, i.quality || 0) === Math.min(2, w.q)) && (n > 1 || !it.armorClass || i.armorClass === it.armorClass) && (n > 3 || !it.weapon || i.weapon?.kind === it.weapon.kind); }); const A = [1, 2, 3, 4].map(f).find((a) => a.length) || Object.keys(T); SIM.set(k, A[hash(it.id) % A.length]); }
  return { ...w, id: SIM.get(k), of: it.id, tint: it.color };
}
/** Мотиви от българското име и описание: какво да краси дребните части. */
const WORDS = [['wolf', /вълч|вълк/], ['claw', /нокът|нокт|зъб|мечк|мечи|лап[аи]/], ['snake', /смок|усойни|зми[йия](?!сок)|гущер/], ['scale', /люсп|змей|дракон|ламя/], ['bell', /звън|хлопк|чан|кукер/], ['shell', /раковин|мид[аи]|морск|рак[ау ]|корал|прилив/], ['moon', /лун|сребърн|самодив/], ['sun', /слънц|слънч/], ['tamga', /тамг|тангра|дуло|аспарух|родов/], ['feather', /пер[оа]|сокол|орел|орлов|крил/], ['flower', /цвет|роз[аи]|билк|венец|венч|невен/], ['leaf', /лист|бръшлян|дъб|гор[ас]|корен/], ['flame', /огън|огнен|жар|въглен|пепел|нестинар/], ['bolt', /гръм|мълни|бур[яен]|перун|градушк|хала/], ['eye', /ок[оа]|очи|уроки/], ['coin', /жълтиц|монет|пендар|пар[аи] /], ['gem', /камък|камъ|скъпоц|рубин|кехлибар|стъкл|перл|злат/], ['nail', /шип|гвозде|желез|стоман/], ['knot', /възел|конец|връв|мартениц|плетен/]];
/** Дребна част (наплечник, наръч, ръкавица, колан, обувка, накит). */
const bit = (it) => { const x = TX.get(it.id) || '', m = it.quality >= 1 || it.slot === 'neck' ? WORDS.filter(([k, r]) => MOTIF[k] && r.test(x)).map(([k]) => k).slice(0, 2) : []; const h = hash(it.id); if (!m.length && it.quality >= 2) m.push(['gem', 'disc', 'sun', 'eye'][h % 4]); return { id: it.id, q: it.quality || 0, ...(it.id.startsWith('mid') ? { c: it.color } : {}), fam: it.armorClass || (/^(heavy|leather|cloth)/.exec(it.id) || [])[0] || (it.slot === 'neck' ? 'neck' : 'leather'), t: Math.min(5, Math.max(0, it.tier ?? Math.ceil((it.level || 1) / 4))), col: it.color || '#c8a060', h, m, x: /кожух|козин|вълч|меч[ие]|рунтав|вълн/.test(x) ? 'fur' : '', ...RARE[it.id] }; };
/** Играчът е съблечен по основа: вижда се само това, което носи. Класът не дава дрехи. */
function playerLook(s) {
  const cls = s.classId || 'none', eq = s.equip || {}, it = (x) => ITEMS[eq[x]] || null, W = {};
  const a = Object.assign(resolveLook({ ...s, player: false, equip: {} }), { head: null, hood: null, covers: null, fillet: false, headband: null, wreath: false, coins: false, coinsOn: false, temple: false, beads: false, pendari: false, marten: false, quiver: false, amulet: null, linen: undefined, cape: null, legs: {} });
  for (const x of ['chest', 'legs', 'head', 'cape']) { const i = it(x); if (i && i.icon !== 'wings') W[x] = own(i, x); else if (i) W[x] = { id: i.id, q: i.quality || 0 }; } for (const x of ['neck', 'shoulders', 'wrist', 'hands', 'waist', 'feet']) { const i = it(x); if (i) W[x] = bit(i); }
  if (W.head?.id === 'start_hood') W.head = { id: 'leather_head_3', of: 'start_hood', q: 0, tint: '#4a494c' };
  if (W.head?.id === 'start_mask') { const m = resolveLook({ ...s, classId: 'berserker', player: false, equip: {} }).head; a.head = { ...m, fur: '#a39c90' }; a.covers = 'top'; } // кукерската маска, вдигната на темето: лицето се вижда
  else if (W.head?.id === 'start_cap') { a.head = { kind: 'felt', col: '#666c78', trim: L.shev3, q: 0 }; a.covers = 'top'; }
  else if (W.head) { const id = W.head.id, h = HEADEP[id]; a.head = h ? { ...h, ep: id } : { kind: /^cloth_head_[12]$|carica_veil/.test(id) ? 'scarf' : 'wear', wear: 1 }; const c = h ? (h.kind === 'crown' ? 'top' : 'full') : COVER[id]; a.covers = c === 'hood' ? 'full' : c; if (c === 'hood') a.hood = '#3a3a34'; if (id === 'leather_head_4') { a.beard = 0; a.stubble = false; } /* лицето е забулено */ }
  if (W.cape) { const id = W.cape.id, i = it('cape'); a.cape = CAPE[id] ? { id } : CAPEP[id] && id !== 'e_zmey_wings' ? { ...CAPEP[id], ep: id } : { wings: i.color || '#a82a1a', col: i.color || '#a82a1a', trim: L.scales, ep: id === 'e_zmey_wings' ? id : undefined }; }
  const wp = it('weapon'), of = it('offhand'); a.weapon = weaponSpec(wp, cls, !!of); const arm = (w, i) => { if (!w || w.ep) return w; const o = own(i, 'weapon'); w.id = o.id; w.sc = SHEATH[o.id]; return w; }; if (a.weapon) { W.weapon = { q: wp.quality || 0, id: wp.id, tint: ARMS[wp.id] || a.weapon.ep ? undefined : wp.color }; arm(a.weapon, wp); } a.offhand = null;
  if (of) { const q = of.quality || 0; if (of.weapon) { a.offhand = arm(weaponSpec(of, cls, true), of); W.offhand = { id: of.id, q }; } else if (of.icon === 'scroll') { a.offhand = { kind: 'scroll', q: 0, v: 0, ep: EPS.test(of.id) ? of.id : undefined }; W.offhand = { id: of.id, q }; } else { const kind = of.icon === 'bell' ? 'bell' : of.icon === 'shield' || SHIELDS[of.id] ? 'shield' : 'amulet', w = W.offhand = own(of, kind); if (kind === 'amulet') a.amulet = { e_strateg_seal: 'ep', e_dromihet_ring: 'epRing', e_mornik_pearl: 'epPearl' }[of.id] || w.id; else a.offhand = { kind, q, v: 0, col: of.color, ...(EPS.test(of.id) ? { ep: of.id } : { id: w.id }) }; } }
  a.quiver = a.weapon?.kind === 'bow'; a.wear = W; a.torso = { style: GOWN.test(W.chest?.id || '') || GOWN.test(W.legs?.id || '') ? 'robe' : 'shirt' }; a.kind = a.weapon ? a.weapon.kind : 'unarmed'; a.twoHand = !!(a.weapon && (a.weapon.big || a.weapon.kind === 'spear' && !a.offhand));
  a.key = JSON.stringify(['w1', a.race, a.f, a.skin, a.hairC, a.style, a.beard, a.stubble, a.eye, a.scaleC, a.age, a.lean, a.gn, a.build, a.mark, a.ear, a.vamp, a.fs, a.ribbon, a.head, a.hood, a.covers, a.cape, a.weapon, a.offhand, a.amulet, W]); return a;
}
/**
 * player: true значи играч: без него (NPC, хуманоидни мобове, минувачи) важи старият класов облик.
 * s: {race, classId, look:{hair,hairColor,skin,beard,sex}, equip:{slot:itemId}, npc?:role, over?:{...}}
 * → пълно описание за buildHuman + ключ за кеша.
 */
const mixHex = (a, b, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
export function resolveLook(s) {
  if (s.player) return playerLook(s);
  const race = RACECOL[s.race] ? s.race : 'bulgar', cls = s.classId || 'none', k = s.look || {}, eq = s.equip || {}, f = k.sex === 'f', RC = RACECOL[race], it = (x) => (x !== 'weapon' && x !== 'offhand' && /^start_/.test(eq[x] || '')) ? null : ITEMS[eq[x]] || null; const R = RACES[race];
  const a = { race, classId: cls, f, skin: k.skin || SKIN[race], hairC: k.hairColor || '#3a2618', style: [0, 1, 4, 2, 5, 3, 6, 7, 8, 9, 10, 11][(k.hair ?? 0) % 12], beard: f ? 0 : (k.beard ?? 0), eye: EYE[race], ear: k.ear ?? (f ? 1 + hash((s.faceId || '') + race + cls) % 7 : 0), stubble: !f && !(k.beard > 0) && race !== 'samodiva', marten: true, linen: k.kid ? undefined : LINEN[race] };
  const poturi = { kind: 'poturi', col: { bulgar: '#4a3424', slav: '#d8ceb8', thracian: '#5a4632', romei: '#7a6a58', zmey: '#33403a', samodiva: '#b8c8cc' }[race], cord: '#2a1c14', shoe: '#6a4326' }; a.legs = poturi; a.torso = { style: 'shirt' };
  switch (cls) { // класов облик по подразбиране
    case 'warrior': a.torso = { bulgar: { style: 'lamellar', col: '#8a7258' }, slav: { style: 'mail', col: '#a8aaac' }, thracian: { style: 'mail', col: '#a08458' }, romei: { style: 'lamellar', col: '#cba964' }, zmey: { style: 'lamellar', col: '#4f8468', ly: L.scales }, samodiva: { style: 'mail', col: '#d4eee8' } }[race]; a.torso.accent = RC[2]; a.legs = { kind: 'poturi', col: LEGC[race], boots: BOOTC[race] }; a.amulet = null; break;
    case 'berserker': a.torso = { style: 'kuker', col: { bulgar: '#cfc0a4', slav: '#efe6d2', thracian: '#8a5a34', romei: '#a89878', zmey: '#4a5a4a', samodiva: '#e8eef0' }[race], accent: { bulgar: '#4a3222', slav: '#8a6a4a', thracian: '#3a2218', romei: '#5a3a5a', zmey: '#1c2a24', samodiva: '#8ab0c0' }[race] }; a.legs = { ...poturi, wrap: '#d8ccb0' }; break;
    case 'mage': a.torso = { style: 'robe', col: { bulgar: '#2f4a7a', slav: '#2f6a5a', thracian: '#6a3a7a', romei: '#5a1f4a', zmey: '#1f5a4a', samodiva: '#7ab0d0' }[race], trim: L.shev3, stole: L.shev3 }; a.legs = { ...poturi }; a.amulet = 'moon'; break;
    case 'priest': a.torso = { style: 'robe', col: race === 'zmey' ? '#e0d4b0' : '#f2ead8', trim: L.shev1, stole: L.shev1 }; a.legs = { ...poturi, col: '#d8ceb8' }; a.amulet = 'sun'; break;
    case 'ranger': a.torso = { style: 'leather', col: { bulgar: '#7a4a28', slav: '#4a6a34', thracian: '#8a5a30', romei: '#6a4a5a', zmey: '#2f5a44', samodiva: '#5a8a7a' }[race], fur: '#a88a60' }; a.quiver = true; a.legs = { ...poturi }; break;
    case 'rogue': a.torso = { style: 'leather', col: { bulgar: '#3a2c28', slav: '#34403a', thracian: '#4a3040', romei: '#3a2a44', zmey: '#22382e', samodiva: '#3a4a60' }[race], pads: true }; a.legs = { kind: 'slim', col: '#2e2a2a', boots: '#33241c' }; break;
    case 'none': a.torso = { style: race === 'romei' ? 'tunic' : 'shirt', col: '#e8dcc4', accent: RC[0], vest: race === 'romei' ? null : RC[0] }; break;
  }
  const ch = it('chest'), lg = it('legs'), hd = it('head'), cp = it('cape'), wp = it('weapon'), of = it('offhand');
  if (ch) { const st = chestStyle(ch, cls), q = ch.quality || 0, c = ch.color; const T = { style: st, q }; if (st === 'mail' || st === 'lamellar') { T.col = q >= 4 ? '#f0cf80' : q >= 1 && c ? shade(c, 1.3) : '#96928c'; T.accent = RC[2]; } else if (st === 'kuker') { T.col = a.torso.style === 'kuker' ? a.torso.col : c || '#cfc0a4'; T.accent = c || '#4a3222'; } else if (st === 'robe') { T.col = c || a.torso.col || '#efe6d2'; T.trim = [L.shev1, L.shev2, L.shev3][hash(ch.id) % 3]; if (cls === 'priest') T.trim = L.shev1; T.stole = q >= 1 ? T.trim : null; } else { T.col = c || a.torso.col || '#7a4a28'; T.fur = q >= 1 || cls === 'ranger' ? '#c8b088' : null; T.pads = q >= 2 || cls === 'rogue'; if (st === 'shirt') T.vest = c; } a.torso = T; }
  if (lg) { const c = lg.color || a.legs.col; if (has(lg, /greave|наколен|желез|mail|ризнич|плоч|бронзов|стоман/)) a.legs = { kind: 'slim', col: '#3a3030', boots: '#4a3020', greave: [lg.quality >= 1 ? shade(c, 1.2) : '#b4bcc4', L.metal, 0.9] }; else if (has(lg, /boot|ботуш|чизм|кожен|leather/) || a.legs.boots) a.legs = { kind: 'poturi', col: c, boots: shade(c, 0.6) }; else a.legs = { ...a.legs, col: c }; }
  if (cls === 'warrior' && a.torso.style === 'lamellar' && !lg) a.legs.greave = ['#b4bcc4', L.metal, 0.9];
  if (hd) { let h = { e_kk_mask: { kind: 'mask', ep: 'e_kk_mask' }, e_hala_crown: { kind: 'crown', ep: 'e_hala_crown' }, e_zmey_helm: { kind: 'crown', ep: 'e_zmey_helm' }, e_carica_wreath: { kind: 'crown', ep: 'e_carica_wreath' }, e_zmeitsa_hood: { kind: 'helm2', ep: 'e_zmeitsa_hood' } }[hd.id] || headStyle(hd, cls); if (h.kind === 'helm' && race === 'romei') h = { ...h, kind: 'roman', crest: '#7a1f5e' }; if (h.hood) a.hood = h.hood; else a.head = h; } else if (!s.bareHead) { // глава без предмет: народно
    if (cls === 'berserker') a.head = { kind: 'maskUp', v: race.length, col: { bulgar: '#8a2418', slav: '#a8542a', thracian: '#5a2a18', romei: '#5a2a5a', zmey: '#1f5a3a', samodiva: '#3a6a9a' }[race], fur: a.torso.col }; else if (cls === 'rogue') a.hood = shade(a.torso.col, 0.9); else if (cls === 'mage') a.head = { kind: 'felt', col: shade(a.torso.col, 1.15), trim: L.shev3 };
    else if (cls === 'priest') a.head = { kind: 'felt', col: '#f2ead8', fur: '#efe8d8' }; else if (cls === 'ranger') a.head = race === 'thracian' ? { kind: 'alopekis' } : { kind: 'kalpak', fur: '#4a3422', feather: true, top: RC[2] }; else if (race === 'bulgar') a.head = { kind: 'kalpak', fur: '#2e2018', top: '#a81c1c' }; else if (race === 'thracian') a.head = { kind: 'alopekis' }; else if (race === 'romei') a.fillet = true; else if (race === 'slav') a.headband = L.shev1;
  }
  if (ch && ch.id === 'e_strateg_mail') a.torso = { style: 'lamellar', col: '#f2cf7a', accent: '#5e1c52', ep: ch.id }; else if (ch && ch.id === 'e_vampir_coat') a.torso = { style: 'leather', col: '#33262a', accent: '#8a1018', ep: ch.id }; else if (ch && ch.id === 'e_dromihet_mail') a.torso = { style: 'lamellar', col: '#eab94a', accent: '#8a2418', ep: ch.id };
  if (lg && lg.id === 'e_vampir_shroud') a.legs = { ...a.legs, kind: 'poturi', col: '#a89f92', wrap: '#e8e2d6', cord: '#c01818', ep: lg.id };
  if (cp) { const c = cp.color || RC[0], q = cp.quality || 0; a.cape = { col: c, trim: [L.shev1, L.shev2, L.shev3][hash(cp.id) % 3], fur: has(cp, /fur|кож|вълч|мечеш|козин|wolf|bear/) || q >= 2 ? '#c8b494' : null, hoodDown: has(cp, /ямурлук|гуня|hood/) }; if (q >= 3) a.cape.trim2 = L.rug; if (cp.icon === 'wings') a.cape = { wings: cp.color || '#a82a1a', col: cp.color || '#a82a1a', trim: L.scales }; }
  if (cp && cp.id === 'e_lamya_cape') a.cape = { col: '#2f7a48', layer: L.scales, back: '#3f8a50', jag: 0.13, uvs: 1.6, len: 0.98, ep: cp.id }; else if (cp && cp.id === 'q_founder_cape') a.cape = { col: '#a01420', back: '#5a0a12', fur: '#fbf6ea', hw: 0.235, trim: L.rug, ep: cp.id }; else if (cp && cp.id === 'e_zmey_wings') a.cape.ep = cp.id; else if (cp && cp.id === 'e_mornik_cape') a.cape = { col: '#3a9aa6', layer: L.linen, back: '#0e3a48', jag: 0.045, uvs: 1, len: 1.05, hw: 0.225, ep: cp.id };
  a.weapon = weaponSpec(wp, cls, !!of); if (of) a.offhand = (of.weapon && of.slot === 'weapon') || of.weapon ? weaponSpec(of, cls, true) : of.icon === 'bell' ? { kind: 'bell', col: of.color || '#b8842c', q: of.quality || 0, v: 0 } : of.icon === 'scroll' ? { kind: 'scroll', q: 0, v: 0 } : of.icon === 'amulet' ? null : { kind: 'shield', col: of.color || RC[2], q: of.quality || 0, v: hash(of.id) }; if (of && of.icon === 'amulet') a.amulet = { e_strateg_seal: 'ep', e_dromihet_ring: 'epRing', e_mornik_pearl: 'epPearl' }[of.id] || 'sun'; if (a.offhand && /^(e_lamya_shield|e_zmey_bells|q_treaty_amulet|e_zmeitsa_bells|e_zmeitsa_shield)$/.test(of.id)) a.offhand.ep = of.id;
  if (f && cls === 'none') a.beads = true; if (f && (cls === 'warrior' || cls === 'ranger')) a.beads = false;
  if (!s.over && /^#[0-9a-f]{6}$/i.test(a.skin)) a.skin = mixHex(a.skin, SKIN[race], 0.2); /* старите герои също носят тена на рода */ if (race === 'zmey') a.scaleC = /^#[0-9a-f]{6}$/i.test(a.skin) ? mixHex(a.skin, '#1f7a5a', 0.62) : '#3f7a5a';
  if (s.over) { for (const x in s.over) a[x] = s.over[x]; }
  const own1 = !s.faceId && Number.isInteger(k.face); // избрано лице: зависи само от рода, номера и възрастта, не от цветовете, косата и брадата
  { const fid = s.faceId || (own1 ? 'lice' + race + k.face : JSON.stringify([race, cls, k])), h = own1 ? mix(hash(fid + 'q')) : hash(fid + 'q'), u = (n) => ((h >>> n) & 15) / 15, gray = /^#(c8c4bc|b0a8a0|d8d|e8e8)/i.test(a.hairC); a.age = gray ? 0.8 + u(0) * 0.2 : (f ? 0.0 : 0.04) + u(0) ** 1.4 * (f ? 0.5 : 0.8); a.lean = own1 ? 0.12 : u(4) * 0.5; a.gn = own1 ? { type: k.face, h: hash('rod' + race), traits: k.tr || null } : { h: mix(h) }; if (own1) { const o = k.age | 0; a.age = [0, 0.5, 1][o] ?? 0; a.build = k.build | 0; a.mark = k.mark | 0; a.eye = R?.look?.eyes?.[k.iris | 0] || a.eye; if (o && race !== 'samodiva') a.hairC = mixHex(a.hairC, '#cfcac2', o === 2 ? 0.74 : 0.16); }
    if (/vampir/.test(fid)) { a.age = 0.5; a.lean = 1; a.eye = '#ff2a14'; a.glowEye = true; a.skin = '#b8b4b0'; a.style = 1; a.vamp = true; } }
  if (f) { // женски накити и забрадки според род, възраст и занаят
    if (race !== 'samodiva' && race !== 'zmey') a.skin = mixHex(a.skin, '#ecd2be', 0.12);
    const v = own1 ? hash('nakit' + race + cls) : hash((s.faceId || '') + race + (k.hair ?? 0) + (k.hairColor || '') + (k.skin || '')), old = a.age > 0.6, own = !!(s.over && 'head' in s.over); a.fs = v % 3; a.headband = null; a.beads = a.beads && !(v & 1);
    if (!hd && !own && a.head && a.head.kind !== 'maskUp' && !(race === 'bulgar' && a.head.kind === 'kalpak' && (cls === 'ranger' || a.age <= 0.6))) a.head = null; if (a.head?.kind === 'kalpak' && race === 'bulgar' && !hd && !own) a.head = { ...a.head, low: 1, fur: '#6a4628', top: '#b0261c' }; if (!hd && cls === 'rogue' && !s.over) { a.hood = null; a.head = { kind: 'scarf', col: shade(a.torso.col, 1.3), tie: 1 }; }
    if (!hd && !own && !a.head && !a.hood) { if (old || cls === 'priest') a.head = { kind: 'scarf', col: cls === 'priest' ? '#f4eee0' : ['#efe6d2', '#8a2a22', '#e8dcc0'][v % 3], tie: 0, coins: cls === 'priest' }; else if (race === 'slav') a.wreath = true; else if (race === 'thracian') a.head = { kind: 'scarf', col: '#c86a1e', tie: 1, coins: true }; else if (race === 'romei') a.fillet = true; else if (race !== 'samodiva') a.coins = true; } if (a.head || a.hood) a.fillet = false;
    if (a.head && a.head.kind === 'scarf') a.head = { tie: (v >> 2) & 1, coins: a.age < 0.45 && !!(v & 2), ...a.head }; a.pendari = !/^ep/.test(a.amulet || '') && (cls === 'none' || cls === 'mage' || cls === 'priest'); if (a.pendari) { a.amulet = null; a.beads = false; } a.temple = race !== 'samodiva' && race !== 'zmey' && a.style !== 1 && a.style !== 5; a.coinsOn = a.coins; a.ribbon = ['#a81c1c', '#c98a1c', '#2f4a7a'][v % 3]; }
  if (a.kid) { a.age = 0; a.lean = 0; a.stubble = false; a.beard = 0; a.ear = 0; a.temple = a.coins = a.coinsOn = a.pendari = false; a.beads = false; if (!f) a.style = 0; }
  if (a.head) a.covers = /^(mask|helm|helm2|roman|alopekis)$/.test(a.head.kind) ? 'full' : 'top'; if (a.hood) { a.covers = 'full'; } if (a.head && a.headband) a.headband = null; if (a.head || a.hood || a.kid) a.fillet = false; if (a.kid) a.linen = undefined;
  if (!a.vamp && !a.glowEye) { a.skin = realSkin(a.skin, race); a.hairC = realHair(a.hairC, race); }
  a.kind = a.weapon ? a.weapon.kind : 'unarmed'; a.twoHand = !!(a.weapon && (a.weapon.big || a.weapon.kind === 'spear' && !a.offhand)); a.key = JSON.stringify(['r3', a.fillet, a.scaleC, a.fs, a.pendari, a.coins, a.temple, a.wreath, a.ribbon, a.brow, a.age, a.lean, a.gn, a.build, a.mark, a.ear, a.glowEye, a.race, a.f, a.skin, a.hairC, a.style, a.beard, a.eye, a.linen, a.torso, a.legs, a.head, a.hood, a.cape, a.weapon, a.offhand, a.quiver, a.amulet, a.beads, a.headband, a.covers, a.marten, a.yoke, a.kid]);
  return a;
}
