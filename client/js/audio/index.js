// Звук на „681: Земя на змейове“: музика, околен звук, ефекти, говор. Собственик: audio-bard. Договор: раздел 7.
// Всичко се синтезира в worker до готови буфери; в аудио графа има само възпроизвеждане, затова товарът е нищожен.
import { createPool } from './pool.js';
import { createMusic } from './music.js';
import { createAmbience, nearestCity } from './ambience.js';
import { placeMusic } from './place.js';
import { createVoice } from './voice.js';
import { createEvents } from './events.js';
import { createSignals, SIG_GAP, REFUSE } from './signals.js';
import { createZmeyche } from './zmeyche.js';
import { GORD, createEzdaZvuk, golyam } from './ezda.js';
import { SFX_NAMES, BED_NAMES, SHAPES } from './sfx.js';

const KNOWN = new Set(SFX_NAMES), BEDS = new Set(BED_NAMES), CREATURE = new RegExp(`^(${SHAPES.join('|')})_`);
const ALIAS = {
  aggro_zmey: 'zmeitsa_rev', rog: 'rog_trevoga', zmeitsa: 'zmeitsa_prelita', yaytse: 'yaytse_puls',
  levelup: 'level', level_up: 'level', buy: 'coin', sell: 'coin', gold: 'coin', trade: 'trade_open', trade_item: 'trade_put', trade_ask: 'invite', trade_take: 'unequip', trade_gold: 'coin', trade_end: 'trade_done', loot_all: 'loot', loot_gold: 'coin', loot_close: 'close', bag: 'bag_on', bag_equip: 'bag_on', bag_unequip: 'bag_off', dive: 'dive_in', vendor: 'coin', select: 'target', quest: 'quest_progress', quest_ready: 'quest_progress', quest_done: 'quest_complete', questAccept: 'quest_accept', questComplete: 'quest_complete',
  res: 'no_res', range: 'out_of_range', cd: 'not_ready', kicked: 'interrupt',
  info: 'chat', message: 'chat', party: 'invite', party_invite: 'invite', partyInvite: 'invite', boss: 'boss_spawn', learn: 'talent', skill: 'talent', achievement: 'discover', map: 'page', book: 'page', scroll: 'page', window_open: 'open', window_close: 'close', toggle: 'open', tab: 'page',
  button: 'click', press: 'click', confirm: 'click', cancel: 'close', deny: 'error', fail: 'error', cant: 'error', drop: 'unequip', move: 'unequip', pickup: 'loot', item: 'loot', use: 'equip', craft_done: 'craft', place: 'build', chest: 'chest_open', door: 'door_open', hit: 'hit_flesh', footstep: 'step_grass', step: 'step_grass', mount: 'horse', water: 'splash', gather: 'pick', demolish: 'destroy', dance: 'whistle_dance', arrow: 'bow',
};
// колко се отдръпват другите звуци: [без говор, вик в боя, разговор]
const OPEN = 20000; // честота на филтъра на сухо
const DUCK = { music: [1, 0.55, 0.28], sfx: [1, 0.8, 0.55], amb: [1, 0.7, 0.45] };
const PO_PATYA = /^(rebra|mayka|dar|tiho|leti2?)$/; // музиката на мисията и на полета отстъпва на боя
const VARIANTS = 3, UI_GAP = 0.03;
// мин. интервал между еднакви звуци (сек)
const gapOf = (n) => SIG_GAP[n] ?? (/^(level|horo_|quest_complete|discover|boss_|death_self|respawn)/.test(n) ? 3 : /^(step_|hoof)/.test(n) ? 0.09 : /^(zmeitsa_(rev|prelita)|rog_)/.test(n) ? 3 : n === 'zmeitsa_krila' ? 0.3 : n === 'zmeitsa_ramzhi' ? 1.5 : n === 'zm_stapka' ? 0.02 : /_(aggro|death)$/.test(n) ? 0.35 : 0.055);
const FIXED = /^(zm_(radost|ime)|rog_|zmeitsa_prelita|level|quest_|discover|boss_|death_self|respawn|talent|trade_|horo_|invite|whisper|coin|kaval_far|cuckoo|cast_holy|rel_holy|heal)/; // без случайна промяна на тона
const PREWARM = ['danger', 'combat_on', 'combat_off', 'interrupt', 'no_res_rage', 'no_res_mana', 'no_res_energy', 'no_res_focus', 'out_of_range', 'not_ready', 'swing_on', 'swing_off', 'dot_tick', 'hot_tick', 'click', 'open', 'close', 'hover', 'error', 'coin', 'loot', 'equip', 'page', 'target', 'step_grass', 'step_stone', 'step_sand', 'step_snow', 'step_wood', 'step_water', 'jump', 'land', 'roll', 'swing_sword', 'swing_axe', 'swing_mace', 'swing_dagger', 'swing_staff', 'swing_claw', 'bow', 'hit_flesh', 'crit', 'block', 'dodge', 'chop', 'mine', 'pick', 'effort_m', 'effort_f', 'hurt_m', 'hurt_f', 'quest_accept', 'quest_progress', 'quest_complete', 'level', 'heal', 'hoof', 'build', 'cast_fire', 'rel_fire', 'hit_fire', 'cast_frost', 'rel_frost', 'hit_frost', 'cast_holy', 'rel_holy', 'hit_holy', 'cast_nature', 'rel_nature', 'hit_nature', 'rel_physical', 'buff', 'debuff', 'telegraph', 'boss_spawn', 'shout', 'spin', 'charge', 'chop_soft', 'mine_ore', 'swim', 'dive_in', 'surface', 'bubbles', 'swim_under', 'arrow_hit', 'staff_shot', 'staff_hit', 'parry', 'loot_open', 'loot_take', 'bag_on', 'trade_open', 'trade_put', 'trade_ok', 'trade_done', 'trade_cancel', 'horo_blessing'];
const WET = /^(bubbles|swim_under|dive_in|surface)$/; // минават покрай подводния филтър
const STEP_BY = { rila: 'step_snow', coast: 'step_sand', sea: 'step_water' };

export function createAudio() {
  let ctx = null, bus = null, pool = null, music = null, ambient = null, amb = null, lastState = null, data = null, timer = 0, quality = 'medium', combatOff = -99, active = 0, duck = 0, stepAcc = 0, lastAnim = 'idle', depth = 0, told = false, bubbleAt = 0, signals = null, zmeyche = null, ezda = null, turn = null, refusedAt = -9, lastErr = null;
  const vol = { master: 0.8, music: 0.6, voice: 1, sfx: 1, ambience: 0.8 }, L = { x: 0, y: 0, z: 0, yaw: 0 }, lastAt = new Map(), lastVar = new Map();
  import('../../../shared/data/index.js').then((d) => { data = d; }).catch(() => {});
  const curve = (v) => Math.max(0, Math.min(1, v)) ** 1.5;

  // ---- банка с буфери (LRU до ~24 MB) ----
  const bufs = new Map(), loading = new Map(); let bytes = 0; const CAP = 24e6;
  const bank = {
    peek(name, v) { const k = name + ':' + v, e = bufs.get(k); if (e) { bufs.delete(k); bufs.set(k, e); } return e; },
    get(name, v = 0) {
      const k = name + ':' + v, hit = bank.peek(name, v); if (hit) return Promise.resolve(hit); if (loading.has(k)) return loading.get(k);
      const p = pool.sfx(name, v).then((s) => {
        loading.delete(k); if (!s) return null;
        const b = ctx.createBuffer(1, s.b.length, s.sr); b.copyToChannel(s.b, 0); bufs.set(k, b); bytes += s.b.length * 4;
        for (const [q, x] of bufs) { if (bytes <= CAP) break; if (q === k) continue; bufs.delete(q); bytes -= x.length * 4; }
        return b;
      });
      loading.set(k, p); return p;
    },
  };

  /** Сила и панорама спрямо слушателя. ref = разстояние, на което силата е ~половина. */
  function spatial(pos, ref = 11) {
    if (!pos || !Number.isFinite(pos.x)) return { g: 1, pan: 0, d: 0 };
    const dx = pos.x - L.x, dy = (pos.y ?? L.y) - L.y, dz = pos.z - L.z, d = Math.hypot(dx, dy, dz), max = ref * 6;
    if (d > max) return { g: 0, pan: 0, d };
    const right = (-dx * Math.cos(L.yaw) + dz * Math.sin(L.yaw)) / (d || 1), edge = Math.min(1, (max - d) / (max * 0.25));
    return { g: edge / (1 + (d / ref) ** 1.7), pan: right * Math.min(1, d / 4) * 0.85, d };
  }

  /** o.late = колко сек е закъснял първият рендер: своите звуци на умения прескачат напред и остават в такт с ефекта. */
  function start(buf, name, sp, o, out) {
    const t = ctx.currentTime + Math.max(0, o.delay || 0), src = ctx.createBufferSource(), g = ctx.createGain(), nodes = [src, g]; let tail = src;
    src.buffer = buf; src.playbackRate.value = (o.rate || 1) * (FIXED.test(name) || /^(ab|charge)_/.test(name) || o.ui ? 1 : 0.95 + Math.random() * 0.1);
    if (sp.d > 24 && quality !== 'low') { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 9000 - sp.d * 110); tail.connect(f); tail = f; nodes.push(f); }
    g.gain.value = sp.g * (o.gain ?? 1); tail.connect(g); tail = g;
    if (Math.abs(sp.pan) > 0.03) { const p = ctx.createStereoPanner(); p.pan.value = sp.pan; tail.connect(p); tail = p; nodes.push(p); }
    tail.connect(out); active++;
    src.onended = () => { active--; for (const n of nodes) n.disconnect(); src.onended = null; };
    src.start(t, Math.min(buf.duration * 0.9, o.late || 0));
    return { stop(f = 0.1) { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, f / 3); try { src.stop(n + f * 1.7); } catch { /* свършил е */ } } };
  }

  /** Пуска звук. pos = null/undefined → без посока. → {stop(fade)} или null */
  function play(name, pos = null, o = {}) {
    if (!ctx || ctx.state !== 'running') return null;
    name = KNOWN.has(name) ? name : ALIAS[name] || name; if (!KNOWN.has(name)) return null;
    if (GORD[name] && lastState?.me?.yz && golyam(lastState.me.zmeyche?.stage) && (!pos || Math.hypot(pos.x - L.x, pos.z - L.z) < 6)) name = GORD[name]; // рисуването вика бебето по име, а се обажда порасналият
    const now = ctx.currentTime, big = o.far || /^(boss_|thunder|zmeitsa_|zmey_|lamya_|tree_fall|slam|wolf_howl)/.test(name), sp = spatial(pos, o.ref || (big ? 26 : 11));
    if (sp.g * (o.gain ?? 1) < 0.012) return null;
    if (!o.scene && !o.step && now - (lastAt.get(name) ?? -9) < (o.ui ? SIG_GAP[name] ?? UI_GAP : gapOf(name))) return null;
    if (active >= (quality === 'low' ? 18 : 32) && sp.g < 0.9) return null;
    lastAt.set(name, now);
    const count = FIXED.test(name) || o.ui ? 1 : VARIANTS; let v = Math.floor(Math.random() * count); if (count > 1 && v === lastVar.get(name)) v = (v + 1) % count; lastVar.set(name, v);
    const out = o.ui || WET.test(name) ? bus.dry : bus.sfx; let buf = bank.peek(name, v);
    if (!buf) { for (let k = 0; k < count && !buf; k++) buf = bank.peek(name, k); bank.get(name, v); } // друг вариант сега, този за следващия път
    if (buf) return start(buf, name, sp, o, out);
    // първо срещане: рендира се (няколко ms) и тръгва, ако не е закъсняло осезаемо
    let h = null, stopped = false; const long = o.scene || gapOf(name) >= 3 || /^(zm|yaytse|gord|leti)/.test(name) || CREATURE.test(name) || /^(cast|ab|charge)_/.test(name) ? 0.8 : 0.22, sync = /^(ab|charge)_/.test(name);
    bank.get(name, v).then((b) => { if (b && !stopped && ctx.currentTime - now < long + (o.delay || 0)) { const late = ctx.currentTime - now, wait = (o.delay || 0) - late; h = start(b, name, sp, { ...o, delay: Math.max(0, wait), late: sync && wait < 0 ? -wait : 0 }, out); } });
    return { stop(f) { stopped = true; h?.stop(f); } };
  }

  function applyVolumes(tc = 0.05) {
    if (!bus) return; const t = ctx.currentTime, dt = duck ? 0.09 : 0.5;
    bus.master.gain.setTargetAtTime(curve(vol.master), t, tc); bus.music.gain.setTargetAtTime(curve(vol.music) * 0.95 * DUCK.music[duck], t, dt);
    bus.voice.gain.setTargetAtTime(curve(vol.voice) * curve(vol.master), t, tc); for (const k of ['sfx', 'dry']) bus[k].gain.setTargetAtTime(curve(vol.sfx) * 0.8 * DUCK.sfx[duck], t, dt); bus.amb.gain.setTargetAtTime(curve(vol.ambience) * 0.75 * DUCK.amb[duck], t, dt);
  }
  const voice = createVoice({ getCtx: () => ctx, out: () => bus.voice, spatial, getData: () => data, volume: () => curve(vol.master) * curve(vol.voice), duck: (n) => { if (duck !== n) { duck = n; applyVolumes(); } } });
  /** Реплика по собствена инициатива на звука (бой); стига и до api.onLine за субтитри. */
  const line = (q, id) => { const r = api.speak(q); if (r.text) try { api.onLine?.({ ...r, src: id, who: q.who, def: q.def }); } catch { /* чужд слушател */ } };
  const events = createEvents({ play, getData: () => data, line });

  function build() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return false;
    ctx = new AC({ latencyHint: 'interactive' }); pool = createPool();
    const G = () => ctx.createGain(); bus = { master: G(), music: G(), sfx: G(), amb: G(), dry: G(), voice: G(), water: G() };
    // под вода светът минава през филтър: два стъпаловидни нископропускащи, на сухо са отворени (без чуваема промяна)
    const lp = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = OPEN; f.Q.value = 0.6; return f; }); bus.water.connect(lp[0]).connect(lp[1]).connect(bus.master); bus.lp = lp;
    for (const k of ['music', 'sfx', 'amb', 'dry', 'voice']) { bus[k].gain.value = 0; if (k !== 'voice') bus[k].connect(k === 'dry' ? bus.master : bus.water); } bus.master.gain.value = 0;
    // музика и ефекти: мек компресор. Говорът го заобикаля (иначе всеки удар го притиска и замъглява) и се събира накрая.
    // Обща граница 0.97 (WaveShaper, права до 0.85): изходът никога не реже
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.18;
    const trim = G(); trim.gain.value = 0.72; const clip = ctx.createWaveShaper(), n = 2049, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1, a = Math.abs(x); c[i] = Math.sign(x) * (a < 0.85 ? a : 0.85 + 0.12 * Math.tanh((a - 0.85) / 0.12)); } clip.curve = c;
    bus.master.connect(comp).connect(trim).connect(clip).connect(ctx.destination); bus.voice.connect(clip); bus.out = clip;
    music = createMusic({ ctx, out: bus.music, pool });
    signals = createSignals({ ctx, bank, dry: bus.dry, sfx: bus.sfx, L, spatial, getState: () => lastState });
    const turnTo = (theme, sec, at) => { turn = theme ? { theme, at, until: ctx.currentTime + sec } : null; if (amb?.region) ambience(amb); };
    ezda = createEzdaZvuk({ ctx, bank, sfx: bus.sfx, play, L, getState: () => lastState, turn: turnTo }); zmeyche = createZmeyche({ ctx, bank, sfx: bus.sfx, play, L, getState: () => lastState, turn: turnTo, ezda });
    ambient = createAmbience({ ctx, out: bus.amb, bank, playAt: (n2, p, g) => (n2 === 'kaval_far' && !music.info().resting ? null : play(n2, p, { gain: g, ref: 30 })) /* далечният кавал е в друг тон: само докато музиката мълчи */, getListener: () => L, getState: () => lastState, quality: () => quality });
    if (amb) ambience(amb); applyVolumes(); if (depth) submerge(depth, true);
    PREWARM.reduce((p, n2) => p.then(() => bank.get(n2, 0)), Promise.resolve());
    timer = setInterval(() => { if (ctx.state !== 'running') return; music.tick(); ambient.tick(); signals.tick(!amb?.region); if (amb?.region) { events.quests(lastState); warm(); } if (amb?.region) { zmeyche.tick(); ezda.tick(); } else ezda.stop(); if (amb?.region) events.travel(lastState, L, voice.status().speaking); if (depth && ctx.currentTime > bubbleAt) { bubbleAt = ctx.currentTime + 1.6 + Math.random() * 3.2; play('bubbles', null, { gain: 0.5 + Math.random() * 0.4 }); } }, 250); timer?.unref?.();
    return true;
  }

  /** Уменията на героя се рендират при влизане в света, за да няма забавяне при първия удар. */
  let warmFor = null;
  function warm() {
    const me = lastState?.me, c = me && data?.CLASSES?.[me.classId]; if (!c) return; const k = me.classId + me.race; if (k === warmFor) return; warmFor = k;
    [...(c.abilities || []).map((x) => 'ab_' + (x.id || x)), 'ab_race_' + me.race, 'cast_home', 'ab_home'].filter((x) => KNOWN.has(x)).reduce((p, x) => p.then(() => bank.get(x, 0)), Promise.resolve());
  }

  let here = null; // мястото, чиято музика е избрана
  function ambience(a) {
    amb = a; if (!ctx) return; ambient.set(a); const now = ctx.currentTime;
    if (!a?.region) { music.set('title'); return; }
    if (turn && now >= turn.until) turn = null;
    if (turn && !(PO_PATYA.test(turn.theme) && (a.boss || a.siege || a.combat))) { music.set(turn.theme, 0, turn.at); return; } // своя тема на сцената: излюпване, полет
    if (a.boss) { music.set('boss'); combatOff = now; return; }
    if (a.siege) { music.set('siege'); combatOff = now; return; } // щурмът на вала: една тема, без прескачане към обикновения бой
    if (a.combat) { music.set('combat'); combatOff = now; return; }
    if (a.horo) { music.set('horo', 0, a.horo); return; } // функция: секунди от началото на хорото
    if (now - combatOff < 5) return; // кратко задържане след бой
    here = placeMusic({ x: L.x, z: L.z, region: a.region, night: a.night, inTown: a.inTown }, here);
    music.set(here.theme, /^(combat|siege|horo|boss|title|izlyupvane|polet|glavna|rebra|mayka|dar|tiho|yazda|leti)/.test(music.info().want) ? 0 : here.delay);
  }

  // по-стари версии пазеха избрана от играча песен за хорото; вече свири само мелодията от играта
  try { indexedDB.deleteDatabase('z681.audio'); } catch { /* няма такава */ }
  /** Приглушава света според дълбочината (м); 0 = на сухо. */
  function submerge(d, quiet) {
    const was = depth; depth = d; if (!ctx) return; const t = ctx.currentTime;
    if (!!d !== !!was || Math.abs(d - was) > 0.4 || quiet) for (const f of bus.lp) f.frequency.setTargetAtTime(d ? Math.max(320, 900 - d * 45) : OPEN, t, d ? 0.07 : 0.1);
    if (!!d === !!was && !quiet) return;
    ambient.under(!!d); if (d) bubbleAt = t + 1; if (!quiet) play(d ? 'dive_in' : 'surface', null, { gain: 0.9 });
  }

  const api = {
    /** Вика се при първия жест на играча; може да се вика многократно. */
    async resume() { if (!ctx && !build()) return false; if (ctx.state !== 'running') { try { await ctx.resume(); } catch { return false; } } return ctx.state === 'running'; },
    play: (name, pos, o) => play(name, pos, o),
    event(ev, state) { if (state) lastState = state; if (ctx?.state === 'running' && ev?.k === 'put') zmeyche.put(ev); if (ctx && ev?.k === 'scena') { api.scena(ev.id); return; } if (ctx) events.event(ev, state || lastState); },
    /** Интерфейс и местни сигнали (договор §16). 'danger'/'danger_off' = примка, виж danger(). 'no_res' сам избира звука по ресурса на класа. */
    ui(name) {
      if (name === 'danger' || name === 'danger_off') { api.danger(name === 'danger'); return; }
      name = KNOWN.has(name) ? name : ALIAS[name] || (name === 'no_res' ? name : 'click');
      if (name === 'no_res') { const r = data?.CLASSES?.[lastState?.me?.classId]?.resource; name = KNOWN.has('no_res_' + r) ? 'no_res_' + r : 'no_res_mana'; }
      const n = ctx ? ctx.currentTime : 0; // един отказ = един звук, в какъвто и ред да дойдат сигналът и общата грешка
      if (REFUSE.test(name)) { refusedAt = n; if (lastErr && n - lastErr.t < 0.3) lastErr.h?.stop(0.03); lastErr = null; }
      else if (name === 'error') { if (n - refusedAt < 0.3) return; lastErr = { t: n, h: play(name, null, { ui: true }) }; return; }
      play(name, null, { ui: true });
    },
    /** Звук и музика на сцена от първите 30 минути; идва само от събитието {k:'scena'}. */
    scena(id) { if (ctx?.state !== 'running') return; lastAt.set('boss_spawn', id === 'n_nachalo' ? ctx.currentTime : -9); zmeyche.start(id); },
    /** Гласът на змейчето: pisuk, mrr, radost, prozyavka, hark, ime, parvo, stapka, kril. pos по желание. */
    zmeyche(kind, pos) { return ctx?.state === 'running' ? zmeyche.say(kind, pos) : null; },
    /** Стоиш в чужд телеграф: on, left (мс до удара). Може да се вика често; спира веднага при on=false и сам след удара. */
    danger(on, left) { if (ctx?.state === 'running') signals.danger(!!on, left); },
    /** По желание: anim ('run'…) + mounted включват автоматични стъпки. */
    setListener(p) {
      if (!p) return; const dx = p.x - L.x, dz = p.z - L.z, dy = p.y - L.y, d = Math.hypot(dx, dz);
      L.x = p.x; L.y = p.y; L.z = p.z; if (Number.isFinite(p.yaw)) L.yaw = p.yaw;
      if (p.anim === undefined || !ctx) return;
      if (p.anim !== lastAnim) { if (p.anim === 'swim' && lastAnim !== 'dive') play('splash', null, { gain: lastAnim === 'jump' ? 0.9 : 0.45 }); else if (p.anim === 'jump') play('jump', null, { gain: 0.8 }); else if (lastAnim === 'jump') play('land', null, { gain: dy < -0.02 ? 1 : 0.7 }); lastAnim = p.anim; stepAcc = 0.6; }
      if (!told && (p.anim === 'dive') !== !!depth) submerge(p.anim === 'dive' ? 1.5 : 0);
      const stride = { walk: 1.35, run: 2.1, sprint: 2.7, swim: 2.4, dive: 2.6, ride: 1.7 }[p.mounted ? 'ride' : p.anim]; if (!stride || d > 3 || (p.mounted && signals?.riding())) return; // колесницата има своя примка
      stepAcc += d; if (stepAcc >= stride) { stepAcc %= stride; api.step({ mounted: p.mounted, anim: p.anim, surface: p.surface }); }
    },
    /** Една стъпка; surface: grass|stone|wood|snow|sand|water. */
    step({ pos = null, mounted = false, anim = 'run', surface } = {}) {
      const s = surface ? 'step_' + surface : amb?.inTown && ['roman', 'port'].includes(nearestCity(L.x, L.z).city?.style) ? 'step_stone' : amb?.region === 'rila' && L.y < 70 ? 'step_grass' : STEP_BY[amb?.region] || 'step_grass';
      play(mounted ? 'hoof' : anim === 'swim' ? 'swim' : anim === 'dive' ? 'swim_under' : s, pos, { gain: anim === 'walk' ? 0.6 : anim === 'sprint' ? 1.1 : 0.85 });
    },
    ambience,
    /** Под вода: true/false или дълбочина в метри. Може да се вика всеки кадър. Докато не е викано, важи anim 'dive' от setListener. */
    setUnderwater(d) { told = true; d = d === true ? 1.5 : Math.max(0, +d || 0); if (d !== depth && (!d || !depth || Math.abs(d - depth) > 0.4)) submerge(d); },
    /** По желание: fn({text,id,dur,src,who,def}) за реплики, изречени в боя (балонче над src). */
    onLine: null,
    setVolumes(v = {}) { for (const k of Object.keys(vol)) if (Number.isFinite(v[k])) vol[k] = v[k]; applyVolumes(); },
    setQuality(q) { quality = q; },
    speak(q = {}) {
      const r = voice.speak(q);
      if (q.who === 'mob' && ['aggro', 'boss_phase', 'death'].includes(q.when)) { const s = data?.MOBS?.[q.def]?.model?.shape; if (s && r.text) play(`${s}_${q.when === 'death' ? 'death' : 'aggro'}`, q.pos || null, { gain: 0.3, far: true }); }
      return r;
    },
    say: (text, o) => voice.say(text, o), stopSpeech: () => voice.stop(),
    names: () => [...SFX_NAMES], beds: () => [...BEDS],
    stats: () => ({ state: ctx?.state || 'off', active, buffers: bufs.size, mb: +(bytes / 1e6).toFixed(1), music: music?.info(), ambience: ambient?.info(), signals: signals?.info(), zmeyche: zmeyche?.info(), ezda: ezda?.info(), voice: voice.status() }),
    get _debug() { return { ctx, bus, bank }; },
  };
  return api;
}
