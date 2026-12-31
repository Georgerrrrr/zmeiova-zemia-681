// Приятелите: връзка с услугата cloud/priyateli-worker.js. Помни кой е онлайн и кой е пуснал свят; пренася и писмата за пряката връзка (direct.js).
const SAY = { old: 'Тази покана вече не важи. Поискай нова.', who: 'Няма играч с това име. Приятелят ти трябва да е отворил играта поне веднъж след новата версия.', self: 'Това си ти.', many: 'Твърде много приятели или чакащи покани.', full: 'Това име вече е заето от много хора. Направи акаунт с друго.', bad: 'С това име не може да се влезе в списъка с приятели.' };

/** me() → {user, key} или null. onState({state:'off'|'connecting'|'on', me, friends, asks, sent}); onRtc(писмо). left/setLeft: изтрил ли си е сам името от списъка; тогава не се свързва, докато не поиска (state.left). */
export function createFriends({ url, me, onState = () => {}, onRtc = () => {}, left = () => false, setLeft = () => {}, WS = globalThis.WebSocket, retry = 3000, beat = 50e3 }) {
  let hero = null, ws = null, tries = 0, again = null, beating = null, heard = 0, world = { on: false }, asked = [], want = '', back = false; const empty = () => ({ me: null, friends: [], asks: [], sent: [] }); let s = { state: 'off', ...empty() };
  const set = (o) => { s = { ...s, ...o }; onState(s); }, send = (o) => { if (ws?.readyState === 1) { ws.send(JSON.stringify(o)); return true; } return false; };
  const answer = (r) => { const q = asked.shift(); if (q) { clearTimeout(q.t); q.done(r); } };
  function close() { clearTimeout(again); clearInterval(beating); const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch { /* още се отваря */ } } while (asked.length) answer({ error: 'Няма връзка със списъка с приятели.' }); }
  const gone = () => { setLeft(true); back = false; want = ''; close(); set({ state: 'off', ...empty(), why: '', note: '', left: true }); };
  function later() { close(); if (!me()) { set({ state: 'off', ...empty() }); return; } set({ state: 'connecting' }); again = setTimeout(open, Math.min(60e3, retry * 2 ** tries++) * (0.8 + Math.random() * 0.4)); again.unref?.(); }
  function open() {
    close(); const who = me(); if (!who || !url) { set({ state: 'off', ...empty() }); return; } if (left() && !back) return gone(); if (s.state !== 'on') set({ state: 'connecting' });
    let w; try { w = ws = new WS(url); } catch { return later(); }
    heard = Date.now(); w.onopen = () => send({ t: 'hi', user: who.user, key: who.key, ...(back ? { back: true } : {}) }); w.onclose = w.onerror = () => { if (ws === w) later(); };
    beating = setInterval(() => { if (Date.now() - heard > beat * 2.5) return later(); if (w.readyState === 1) w.send('p'); }, beat); beating.unref?.();
    w.onmessage = (e) => {
      heard = Date.now(); if (e.data === 'p') return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.t === 'me') { tries = 0; if (back) { back = false; setLeft(false); } set({ state: 'on', left: false, me: { id: m.id, name: m.name } }); if (want) { const c = want; want = ''; use(c); } if (world.on) send({ t: 'world', ...world }); if (hero) send({ t: 'play', hero }); }
      else if (m.t === 'list') set({ friends: m.friends, asks: m.asks, sent: m.sent }); else if (m.t === 'rtc') onRtc(m); else if (m.t === 'ok') answer({ what: m.what, name: m.name }); else if (m.t === 'code') answer({ code: m.code, keep: m.keep === true });
      else if (m.t === 'no') { if (m.code === 'gone') gone(); else if (m.code === 'rtc') onRtc({ n: m.n, gone: true }); else if (m.code === 'bad' || m.code === 'full') { close(); set({ state: 'off', ...empty(), why: SAY[m.code] }); } else answer({ error: SAY[m.code] || 'Не стана. Опитай пак.' }); }
    };
  }
  const request = (o) => new Promise((done) => { if (s.state !== 'on' || !send(o)) return done({ error: 'Няма връзка със списъка с приятели.' }); const q = { done, t: setTimeout(() => { asked = asked.filter((x) => x !== q); done({ error: 'Няма отговор. Опитай пак.' }); }, 10e3) }; asked.push(q); });
  /** Приема покана. Няма ли още връзка (или акаунт), чака я. */
  async function use(code) { if (s.state !== 'on') { want = code; return { what: 'later' }; } const r = await request({ t: 'use', code }); set({ note: r.error || `Вече сте приятели с ${r.name}.` }); return r; }
  return {
    use, code: (once = false) => request({ t: 'code', once }),
    /** Траен код за картичката; fresh отменя стария. Стара услуга не го познава и връща седмичен: той не става за картичка. */
    async card(fresh = false) { const r = await request({ t: 'code', keep: true, fresh }); return r.error || r.keep ? r : { error: 'Не стана. Опитай пак.' }; },
    get state() { return s; }, start() { tries = 0; back = false; s.why = s.note = ''; s.left = false; open(); }, stop() { back = false; close(); set({ state: 'off', ...empty(), left: false }); },
    /** Изтрива името, приятелствата и поканите от услугата. */
    async erase() { const r = await request({ t: 'erase', sure: true, key: me()?.key }); if (r.what === 'erased') gone(); return r; },
    /** Пак в списъка, по изрично желание: същото име, без приятели. */
    back() { tries = 0; back = true; s.why = s.note = ''; s.left = false; open(); }, wake() { if (s.state === 'connecting') { tries = 0; open(); } },
    /** Пуснат ли е свят: виждат го само приятелите. */
    world(on, link = null) { const w = on ? { on: true, link } : { on: false }; if (w.on === world.on && w.link === world.link) return; world = w; send({ t: 'world', ...w }); },
    add: (name) => request({ t: 'add', name }),
    /** С кой герой играем в момента или null. */
    play(h) { if (JSON.stringify(h) === JSON.stringify(hero)) return; hero = h; send({ t: 'play', hero }); },
    accept: (id) => send({ t: 'accept', id }), drop: (id) => send({ t: 'drop', id }), rtc: (o) => send({ t: 'rtc', ...o }),
  };
}
