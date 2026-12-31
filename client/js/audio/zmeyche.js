// Кога звучат змейчето, яйцето, змеицата и сцените от първите 30 минути. Рецептите са в nachalo.js, имената в docs/ЗВУК.md. Собственик: audio-bard.
// Чете само: state (zmeyche, yaytse, polet; zm, nosi и polet на другите) и живите змейчета от ents.zmeycheta.pets (място, сън, радост).
import { KOPIE, LYUSPI, OGAN, OGNISHTA, SARTSE, sartse } from '../../../shared/nachalo.js';
import { POLET } from '../../../shared/polet.js';
import { looper } from './signals.js';
import { GORD, YAZDA, golyam } from './ezda.js';

/** Кратките имена за audio.zmeyche(…). */
export const ZM_SOUNDS = { pisuk: 'zm_pisuk', mrr: 'zm_mrr', radost: 'zm_radost', prozyavka: 'zm_prozyavka', hark: 'zm_hark', ime: 'zm_ime', parvo: 'zm_parvo', stapka: 'zm_stapka', kril: 'zm_kril', gu: 'zm_gu', kiha: 'zm_kiha', gali: 'zm_gali' };
/** Сцена → [секунда, звук, сила, на огъня ли е]. Времената следват render/entities-scena.js (T на излюпването, T на flyby). */
export const SCENES = {
  n_nachalo: [[0.2, 'rog_trevoga', 1]],
  n_zmeitsa: [[0, 'zmeitsa_prelita', 1]],
  n_izlyupvane: [[0, 'yaytse_puls', 1, 1], [0.5, 'yaytse_chuk', 0.8, 1], [0.85, 'yaytse_puls', 1, 1], [1.3, 'yaytse_puk1', 1, 1], [1.8, 'yaytse_chuk', 1, 1], [2.4, 'yaytse_puk2', 1, 1], [3.05, 'yaytse_chuk', 1.2, 1], [3.7, 'yaytse_puk3', 1, 1], [3.85, 'yaytse_parcheta', 1, 1], [4.35, 'zm_parvo', 1, 1], [5.5, 'zm_mrr', 1, 1], [6.35, 'zm_radost', 1, 1]],
  n_polet: [[0.05, 'zmeitsa_krila', 0.6], [0.95, 'zmeitsa_krila', 0.8], [1.8, 'zmeitsa_krila', 1], [2.75, 'zmeitsa_kaca', 1], [3.7, 'zmeitsa_mrr', 0.9]],
  yazda_parva: YAZDA,
};
/** Сцена → [тема, колко сек да държи музиката, от коя секунда на записа]. Голямата мелодия на glavna (42,9 сек) влиза, когато змеицата е точно отгоре. */
export const SCENE_MUSIC = { n_izlyupvane: ['izlyupvane', 25], n_polet: ['polet', 77], n_zmeitsa: ['glavna', 31, 39.5] };
/** Случка по пътя на яйцето (ev k:'put', w) → [закъснение, звук, сила]. Мястото е от събитието. */
export const PUT = {
  lyuspa: [[0, 'lyuspa_vzema', 1]], udar: [[0.05, 'sartse_udar', 0.7]], vyatar: [[0, 'rebra_vyatar', 1]], plashi: [[0, 'zmeitsa_ramzhi', 1]],
  kopie: [[0, 'kopie_izliza', 1], [1.3, 'zmeitsa_olekna', 1]], otlita: [[0, 'yaytse_butva', 1], [1.5, 'yaytse_pisuk', 0.9]], ognishte: [[0, 'ognishte_plamva', 1], [1.2, 'yaytse_pisuk', 1], [2.6, 'yaytse_pisuk', 0.8]],
};
const BEAT = 1.21, NEAR = 13; // сек между махванията; дотам се чуват чуждите змейчета

export function createZmeyche({ ctx, bank, sfx, play, L, getState, turn, ezda }) {
  const wind = looper({ ctx, bank, name: 'polet_vyatar', out: sfx }), mem = new Map();
  let scene = null, who = null, name, pulseAt = 0, tapAt = 0, talkAt = 0, flapAt = 0, sang = '', from = null, way = null, beat = -1, zharAt = 0, dahAt = 0, darTo = 0, pull = null;
  const R = Math.random, game = () => globalThis.__game, fire = { x: OGAN.x, y: 0, z: OGAN.z };
  const warm = (names) => names.reduce((p, n) => p.then(() => bank.get(n, 0)), Promise.resolve());

  /** Пуска звуците и музиката на сцена (ev k:'scena'). Рано прескочена сцена ги спира (виж tick). */
  function start(id) {
    const S = Object.hasOwn(SCENES, id) && SCENES[id]; if (!S) return false; stop(0.15);
    scene = { id, t: ctx.currentTime, seen: false, h: S.map(([delay, n, gain, at]) => play(n, at ? { ...fire, y: L.y } : null, { delay, gain, ref: at ? 9 : undefined, scene: true })) };
    if (id === 'yazda_parva') ezda.parva(); const M = SCENE_MUSIC[id]; if (M && id !== 'n_polet') { const t0 = ctx.currentTime; turn(M[0], M[1], () => ctx.currentTime - t0 + (M[2] || 0)); } // музиката на полета тръгва от часовника му, за да важи и след връщане в играта
    return true;
  }
  function stop(f = 0.3) { const s = scene; scene = null; s?.h.forEach((h) => h?.stop(f)); if (s?.id === 'yazda_parva') ezda.parvaStop(); }

  /** Живото змейче на герой: място и настроение от рисуването; няма ли го, стои до героя. */
  function petOf(id, x, y, z) { const q = game()?.ents?.zmeycheta?.pets?.get?.(id); return q ? { x: q.x, y: q.y, z: q.z, v: q.v, fly: q.st.fly, sleep: q.st.sleep, joy: q.st.joy, fear: q.st.fear, sneeze: q.st.sneeze || 0 } : { x: x + 0.8, y, z: z + 0.6, v: 0, fly: 0, sleep: 0, joy: 0, fear: 0, sneeze: 0 }; }
  function pet(id, own, p, t, big = false) {
    let m = mem.get(id); if (!m) mem.set(id, (m = { sleep: p.sleep, joy: p.joy, fly: p.fly, joyAt: -9, harkAt: 0, stepAt: 0 })); const k = own ? 1 : 0.6, say = (n, gain, o = {}) => play(big && GORD[n] || n, p, { gain: gain * k, ref: 6, ...o });
    if (own && game()?.intro?.on) { m.joy = p.joy; return; } // в сцена говори сцената
    if (p.v > 0.6 && p.fly < 0.4) { const n = Math.min(3, Math.max(1, Math.round((1.5 + p.v * 0.8) * 0.5))); for (let i = 0; i < n; i++) play('zm_stapka', p, { gain: (own ? 0.7 : 0.45) * (0.8 + R() * 0.4), ref: 4, delay: i * 0.25 / n + R() * 0.02, step: true }); }
    if (p.fly > 0.4 && t > m.stepAt) { m.stepAt = t + 0.42; say('zm_kril', 0.8); }
    if (p.joy > 0.4 && m.joy <= 0.4 && t - m.joyAt > 5) { m.joyAt = t; talkAt = Math.max(talkAt, t + 20); say(m.glad ? 'zm_gali' : 'zm_radost', 0.9, { delay: 0.12 }); m.glad = !m.glad; } // веднъж пее, веднъж мърка
    if (p.sneeze && !m.sneeze) say('zm_kiha', 0.8, { delay: Math.max(0, 0.62 - p.sneeze) }); m.sneeze = p.sneeze;
    if (p.sleep > 0.25 && m.sleep <= 0.25) say('zm_prozyavka', 0.8); else if (p.sleep < 0.6 && m.sleep >= 0.6) say('zm_mrr', 0.7);
    if (p.sleep > 0.8 && t > m.harkAt) { m.harkAt = t + 3.35 + R() * 0.5; say('zm_hark', 0.9, { ref: 3.5 }); }
    m.sleep = p.sleep; m.joy = p.joy; m.fly = p.fly; // само обаждането е рядко: да радва, а не да се брои
    if (own && t > talkAt) { if (talkAt && p.sleep < 0.2 && p.fear < 0.2 && !getState()?.me?.combat) say(['zm_mrr', 'zm_gu', 'zm_pisuk', 'zm_gu'][(R() * 4) | 0], 0.7); talkAt = t + 45 + R() * 55; }
  }
  /** Яйцето: пулс, а понякога и почукване. */
  function egg(p, k, t, own) { if (t > pulseAt) { pulseAt = t + (own ? 1.5 : 2.2); play('yaytse_puls', p, { gain: k, ref: 4 }); } if (own && t > tapAt) { if (tapAt) play('yaytse_chuk', p, { gain: k * 0.8, ref: 4, delay: 0.5 }); tapAt = t + 9 + R() * 12; } }

  /** Полет: вятър по скоростта, махове, два рева и музика по часовника на полета. */
  function flight(me, S, t) {
    const F = me?.polet; if (!F) { if (wind.on) wind.stop(0.8); if (from) { from = null; turn(null); } return; }
    const ms = (S.serverTime?.() ?? F.t0) - F.t0, s = ms / 1000, q = S.poletPose, v = q?.speed || 0, k = Math.min(1, v / 16);
    if (from !== F.t0) { from = F.t0; sang = ''; flapAt = 0; if (s < POLET.ms / 1000 - 8) turn('polet', POLET.ms / 1000 + 2 - s, () => ((S.serverTime?.() ?? F.t0) - F.t0) / 1000); }
    if (ms < POLET.kaca) return; wind.set(0.10 + 0.62 * k * k, 0.82 + 0.34 * k, 0, 0.5);
    const up = (q?.pitch || 0) > 0.05, land = ms > POLET.ms - 4500; if (t > flapAt && ms < POLET.ms - 700) { flapAt = t + (up || land ? BEAT : BEAT * 3); play('zmeitsa_krila', null, { gain: up || land ? 0.62 : 0.4 }); }
    const once = (id, at, n, g) => { if (s >= at && s < at + 2 && !sang.includes(id)) { sang += id; play(n, null, { gain: g }); } };
    once('a', 7.5, 'zmeitsa_rev', 0.5); once('b', 41, 'zmeitsa_mrr', 0.7); once('c', POLET.ms / 1000 - 0.7, 'zmeitsa_kaca', 0.8); once('d', 22, 'zm_radost', 0.5);
  }

  /** Пътят на яйцето: люспата цвърти, сърцето бие със светлината, майката диша. Музиката следва мига; в бой отстъпва (index.js). */
  function patyat(me, S, t) {
    const p = me.polet || me.dead ? null : me.put, now = S.serverTime?.() ?? 0, far = (c) => Math.hypot(L.x - c.x, L.z - c.z), at = (c, h = 0) => ({ x: c.x, y: L.y + h, z: c.z });
    let tune = null; if (t < darTo) tune = 'dar'; else if (p?.k === 'sartse' && SARTSE.stops.some((c) => far(c) < 26)) tune = 'rebra'; else if (p?.k === 'kopie' && far(KOPIE) < 26) tune = 'mayka'; else if (p?.k === 'take' && far(KOPIE) < 26) tune = 'tiho'; // копието е извадено: тишина, докато побутне яйцето
    if (tune !== way) { way = tune; if (tune === 'dar') { const t0 = ctx.currentTime; turn('dar', 46, () => ctx.currentTime - t0); } else if (tune) turn(tune, 1e9, tune === 'rebra' ? () => ((S.serverTime?.() ?? 0) % (SARTSE.period * 8)) / 1000 : () => 0); else if (!me.polet) turn(null); }
    if (p?.k === 'lyuspi' && LYUSPI[p.n] && far(LYUSPI[p.n]) < 16 && t > zharAt) { zharAt = t + 1.9 + R() * 1.6; play('lyuspa_zhar', at(LYUSPI[p.n]), { ref: 6 }); }
    if (p?.k === 'sartse' && way === 'rebra') { const q = sartse(now); if (q.beat !== beat) { if (q.lit && q.k < 0.35) play('sartse_udar', at(SARTSE.stops[Math.min(4, p.n + 1)]), { ref: 40, gain: 0.9 }); beat = q.beat; } }
    if (p?.k === 'kopie' && far(KOPIE) < 22 && t > dahAt && !p.h) { dahAt = t + 5.2 + R() * 1.4; play(p.n && R() < 0.3 ? 'zmeitsa_ramzhi' : 'zmeitsa_dah', at(KOPIE, 1), { ref: 9, gain: 0.8 }); }
    const holding = p?.k === 'kopie' && p.h; if (holding && !pull) pull = play('kopie_darpa', at(KOPIE, 1), { ref: 12, delay: Math.max(0, (p.h - now) / 1000) }) || { stop() {} }; else if (!holding && pull) { pull.stop(0.15); pull = null; }
  }
  /** Събитието {k:'put', w}: само за този играч. */
  function put(e) {
    if (!Object.hasOwn(PUT, e.w)) return; if (e.w === 'otlita') darTo = ctx.currentTime + 45;
    for (const [delay, n, gain] of PUT[e.w]) play(n, Number.isFinite(e.x) && e.w !== 'otlita' ? { x: e.x, y: L.y, z: e.z } : null, { delay, gain, ref: 12, scene: true });
  }

  return {
    start, stop, put,
    /** Едно обаждане по име; без място звучи край своя герой. */
    say(kind, pos) { const n = ZM_SOUNDS[kind] || (Object.values(ZM_SOUNDS).includes(kind) ? kind : null), me = getState()?.me; if (!n) return null; const p = pos && Math.hypot(pos.x - L.x, pos.z - L.z) > 6 ? null : me; return play(p && golyam(me.zmeyche?.stage) && GORD[n] ? (n === 'zm_radost' ? ezda.radost() : n) : n, pos || (me ? petOf(me.id, L.x, L.y, L.z) : null), { ref: 6 }); },
    tick() {
      const S = getState(), me = S?.me, t = ctx.currentTime; if (!me) { stop(); wind.stop(0.2); who = null; way = pull = null; darTo = 0; mem.clear(); return; }
      if (who !== me.id) { who = me.id; name = me.zmeyche?.name ?? null; mem.clear(); talkAt = tapAt = 0; if (me.zmeyche || me.quests?.active?.some((q) => q.id.startsWith('q_n_'))) warm(['zm_ime', 'zm_radost', 'zm_mrr', 'zm_pisuk', 'yaytse_puls', 'yaytse_chuk', 'yaytse_puk1', 'yaytse_puk2', 'yaytse_puk3', 'yaytse_parcheta', 'zm_parvo', 'rog_trevoga', 'zmeitsa_prelita', 'zmeitsa_rev', 'zmeitsa_krila', 'zmeitsa_kaca', 'zmeitsa_mrr', 'zmeitsa_dah', 'zmeitsa_ramzhi', 'zmeitsa_olekna', 'kopie_darpa', 'kopie_izliza', 'sartse_udar', 'rebra_vyatar', 'lyuspa_zhar', 'lyuspa_vzema', 'yaytse_butva', 'yaytse_pisuk', 'ognishte_plamva', 'zm_gu', 'zm_gali', 'zm_kiha']); }
      if (scene) { const on = !!game()?.intro?.on, age = t - scene.t; if (on) scene.seen = true; else if (scene.seen && age < 6.2 && scene.id !== 'n_zmeitsa') stop(0.5); if (scene && age > 12) scene = null; }
      patyat(me, S, t); flight(me, S, t);
      const now = me.zmeyche?.name ?? null; if (now && now !== name) play('zm_ime', petOf(me.id, L.x, L.y, L.z), { gain: 1, ref: 8, delay: 0.35 }); name = now;
      if (me.yaytse === 'nosi') egg(null, 0.55, t, true); else if (me.yaytse === 'ogan' && !scene && Math.hypot(L.x - OGAN.x, L.z - OGAN.z) < 24) egg({ ...fire, y: L.y }, 1, t, true);
      if (me.zmeyche && !me.zmeyche.hide && !me.polet && !me.dead && !me.yz) pet(me.id, true, petOf(me.id, L.x, L.y, L.z), t, golyam(me.zmeyche.stage));
      let n = 0; for (const e of S.ents?.values?.() || []) { // чуждите: само най-близките две, по-тихо
        if (e.kind !== 'player' || e.id === me.id || !(e.zm || e.nosi || e.polet) || n >= 2) continue; const d = Math.hypot(e.x - L.x, e.z - L.z);
        if (e.polet) { if (d < 60 && t > (mem.get('f' + e.id) || 0)) { mem.set('f' + e.id, t + BEAT * 1.5); play('zmeitsa_krila', e, { gain: 0.7, far: true }); } continue; }
        if (d > NEAR) continue; n++; if (e.nosi && me.yaytse !== 'nosi') egg(e, 0.5, t, false); if (e.zm && !e.yz) pet(e.id, false, petOf(e.id, e.x, e.y, e.z), t, golyam(e.zm.s));
      }
      if (mem.size > 80) mem.clear();
    },
    info: () => ({ scene: scene?.id || null, wind: wind.on, pets: mem.size, way }),
  };
}
