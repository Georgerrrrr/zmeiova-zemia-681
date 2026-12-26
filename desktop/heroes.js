// Героите на играча пътуват с приложението: пълните им снимки стоят в <данни>/heroes.json и влизат с него във всеки свят, свой или чужд.
// Чуждият свят е недоверен: тук се проверяват формата, размерът и правдоподобността, а съдържанието го проверява сървърът, който приема героя.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const MAX = 60, MAX_GUEST = 20, NEW_PER_VISIT = 5, COPIES = 5, MAX_PACK = 24000, MAX_GONE = 2000, MAX_JUMP = 1e5, UID = /^[0-9a-f]{32}$/, BAD = new Set(['__proto__', 'constructor', 'prototype']);

/** Изпълнява се в прозореца на играта: новото от последното четене или null. */
export const peek = (ver) => `(()=>{const s=window.__game?.state;return s?.heroPacks&&s.heroVer!==${Number(ver) || 0}?JSON.stringify({ver:s.heroVer,heroes:Object.values(s.heroPacks).slice(0,${MAX}),gone:s.heroGone.slice(-500),mine:s.heroMine,world:s.heroWorld}):null})()`;
/** Преди затваряне: героят излиза от света и чакаме последната му снимка. */
export const LEAVE = "new Promise((ok)=>{const g=window.__game;if(g?.state.phase!=='game')return ok();g.bus.on('msg:chars',()=>ok());g.net.send({t:'leave'});setTimeout(ok,4000)})";
/** Подава героите на страницата. JSON.parse, а не литерал: ключ „__proto__“ остава обикновен ключ. */
export const give = (data) => `window.__heroes=JSON.parse(${JSON.stringify(JSON.stringify(data))});0`;

const tidy = (v, depth = 0) => {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'object' || depth > 6) return null;
  if (Array.isArray(v)) return v.map((x) => tidy(x, depth + 1));
  return Object.fromEntries(Object.entries(v).filter(([k]) => !BAD.has(k)).map(([k, x]) => [k, tidy(x, depth + 1)]));
};
/** Една снимка → проверено копие или null. */
export function cleanPack(h) {
  if (!h || typeof h !== 'object' || Array.isArray(h) || !UID.test(h.uid) || typeof h.uid !== 'string' || !Number.isSafeInteger(h.rev) || h.rev < 1 || h.rev > 1e9) return null;
  if (typeof h.name !== 'string' || !/^\p{L}{2,16}$/u.test(h.name) || ![h.classId, h.race].every((k) => typeof k === 'string' && /^[a-z_]{2,20}$/.test(k)) || !Number.isInteger(h.level) || h.level < 1 || h.level > 99) return null;
  return JSON.stringify(h).length > MAX_PACK ? null : tidy(h);
}

/** Хранилище: атомарен запис с копие. Повреден файл се заменя с копието, а сам остава настрана. */
export function createHeroStore(dir) {
  const file = path.join(dir, 'heroes.json'), bak = file + '.bak', heroes = new Map(), gone = new Map();
  const guests = new Set(); // дошли от чужд свят и още неиграни в свой: малко места и последни по ред
  const kept = new Map();   // свят → uid, за които играчът е отговорил „Запази го“
  const owners = new Map(); // uid → акаунт в приложението; без запис: герой отпреди акаунтите
  let dirty = false;
  const read = (f) => { const d = JSON.parse(fs.readFileSync(f, 'utf8')); if (!d || !Array.isArray(d.heroes)) throw new Error('непознат вид'); return d; };
  const copies = () => { try { return fs.readdirSync(dir).filter((f) => /^heroes\.predi-gosti-[\dTZ-]+\.json$/.test(f)).sort(); } catch { return []; } };
  let data = null;
  if (fs.existsSync(file) || fs.existsSync(bak)) for (const f of [file, bak, ...copies().reverse().map((n) => path.join(dir, n))]) if (!data && fs.existsSync(f)) try { data = read(f); } catch (e) { console.error('[герои]', f, e.message); try { fs.copyFileSync(f, `${f}.broken-${Date.now()}`); } catch { /* само за спомен */ } }
  const uids = (v) => (Array.isArray(v) ? v : []).filter((u) => typeof u === 'string' && UID.test(u));
  for (const h of data?.heroes || []) { const c = cleanPack(h); if (c) heroes.set(c.uid, c); }
  for (const u of uids(data?.gone)) { gone.set(u, 1); heroes.delete(u); }
  for (const u of uids(data?.guests)) if (heroes.has(u)) guests.add(u);
  for (const e of Array.isArray(data?.kept) ? data.kept : []) if (Array.isArray(e) && typeof e[0] === 'string') kept.set(e[0], new Set(uids(e[1])));
  for (const e of Array.isArray(data?.owners) ? data.owners : []) if (Array.isArray(e) && heroes.has(e[0]) && typeof e[1] === 'string') owners.set(e[0], e[1]);
  /** Своите първи, а сред тях най-отдавна познатите: така боклук от чужд свят не измества истинските герои. */
  const list = (who) => { const all = [...heroes.values()].filter((h) => who === undefined || owners.get(h.uid) === who); return [...all.filter((h) => !guests.has(h.uid)), ...all.filter((h) => guests.has(h.uid))]; };
  const all = (who) => ({ v: 1, heroes: list(who), gone: [...gone.keys()] });
  const full = () => JSON.stringify({ ...all(), guests: [...guests], owners: [...owners], kept: [...kept].map(([w, s]) => [w, [...s]]) });
  function write(to, text) {
    fs.mkdirSync(dir, { recursive: true }); const tmp = to + '.tmp', fd = fs.openSync(tmp, 'w', 0o600);
    try { fs.writeFileSync(fd, text); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, to);
  }
  function save() {
    try { read(file); fs.copyFileSync(file, bak + '.tmp'); fs.renameSync(bak + '.tmp', bak); } catch { /* още няма цял файл за копие */ }
    write(file, full());
  }
  function drop(list) { for (const u of list) { heroes.delete(u); guests.delete(u); owners.delete(u); gone.set(u, 1); } while (gone.size > MAX_GONE) gone.delete(gone.keys().next().value); if (list.length) save(); }
  return {
    file, all, list, drop,
    /** Герои без акаунт: от времето, когато приложението не питаше кой играе. */
    orphans: () => [...heroes.values()].filter((h) => !owners.has(h.uid)),
    claim(who, uids) { let n = 0; for (const u of uids) if (heroes.has(u) && !owners.has(u)) { owners.set(u, who); n++; } if (n) save(); },
    /** Преди чужд свят: копие с дата (последните пет, само при разлика), към което може да се върне човек, ако домакинът е развалил герой. Пише се проверената версия от паметта, не файлът. */
    keepCopy() {
      if (!heroes.size) return; const old = copies(), text = full(), last = old.at(-1);
      if (last) try { if (fs.readFileSync(path.join(dir, last), 'utf8') === text) return; } catch { /* нечетимо: пише се ново */ }
      let at = Date.now(), name; do name = `heroes.predi-gosti-${new Date(at++).toISOString().replace(/[:.]/g, '-')}.json`; while (old.includes(name) || last && name < last && at < Date.now() + 1000);
      write(path.join(dir, name), text);
      for (const n of copies().slice(0, -COPIES)) fs.rmSync(path.join(dir, n), { force: true });
    },
    /** Едно влизане в свят. note(json) приема новото; ver() е докъде е прочетено; asks() са изтритите, за които решава играчът. */
    session(guest, origin = '', who) {
      let ver = 0, fresh = 0, world = guest ? 'гост ' + String(origin).slice(0, 200) : 'свой'; const ask = new Set(), alien = (u) => who !== undefined && owners.has(u) && owners.get(u) !== who; // на друг акаунт от този компютър: не се пипа
      return {
        ver: () => ver,
        reset() { ver = 0; }, // страницата се е презаредила
        note(json) {
          if (typeof json !== 'string' || json.length > MAX * MAX_PACK) return false;
          let d; try { d = JSON.parse(json); } catch { return false; } if (!d || !Array.isArray(d.heroes)) return false;
          let changed = false; if (guest && UID.test(d.world)) world = 'гост ' + d.world; // линкът е нов всеки път, номерът на света не е
          for (const raw of d.heroes.slice(0, MAX)) {
            const h = cleanPack(raw), old = h && heroes.get(h.uid); if (!h || gone.has(h.uid) || alien(h.uid)) continue;
            if (old && who !== undefined && !owners.has(h.uid) && h.name === old.name && h.race === old.race && h.classId === old.classId) { owners.set(h.uid, who); changed = true; } // светът го пази в този акаунт
            if (old && (h.rev <= old.rev || h.rev - old.rev > MAX_JUMP || h.name !== old.name || h.race !== old.race || h.classId !== old.classId || guest && h.level < old.level)) continue;
            if (!old) {
              if (heroes.size >= MAX || guest && (fresh >= NEW_PER_VISIT || guests.size >= MAX_GUEST)) { console.error('[герои] няма място за', h.name); continue; }
              if (guest) { fresh++; guests.add(h.uid); }
            } else if (!guest && h.rev - old.rev >= 10) guests.delete(h.uid); // влизал е в игра в свой свят: вече е свой
            heroes.set(h.uid, h); changed = true; if (who !== undefined) owners.set(h.uid, who);
          }
          // Без въпрос се маха само героят, за който играчът сам е натиснал „Изтрий“ в свой свят. Всичко друго се пита.
          const mine = !guest && Array.isArray(d.mine) ? d.mine : [], out = [];
          for (const u of Array.isArray(d.gone) ? d.gone.slice(0, 500) : []) if (typeof u === 'string' && heroes.has(u) && !alien(u)) { if (mine.includes(u)) out.push(u); else if (!kept.get(world)?.has(u)) ask.add(u); }
          if (out.length) { drop(out); changed = true; }
          if (dirty ||= changed) { save(); dirty = false; } // неуспял запис се опитва пак
          if (Number.isSafeInteger(d.ver)) ver = d.ver;
          return changed;
        },
        asks: () => [...ask].map((u) => heroes.get(u)).filter(Boolean), drop,
        /** „Запази го“: за този герой в този свят повече не се пита. */
        keep(u) { ask.delete(u); const s = kept.get(world) || new Set(); s.add(u); kept.delete(world); kept.set(world, s); while (kept.size > 50) kept.delete(kept.keys().next().value); save(); },
      };
    },
  };
}

/** За началния екран: най-силните първи; uid само за своите снимки, по него се трие. old: списъкът от предишните версии, докато още няма снимки. */
export async function showHeroes(list, game, old) {
  try { const { CLASSES } = await import(pathToFileURL(path.join(game, 'shared', 'data', 'index.js')).href); return (list.length ? list : Array.isArray(old) ? old : []).map((h) => ({ name: String(h.name), level: h.level, cls: Object.hasOwn(CLASSES, h.classId) ? CLASSES[h.classId].name : '', ...(list.length ? { uid: h.uid } : {}) })).sort((a, b) => b.level - a.level); } catch { return []; }
}
