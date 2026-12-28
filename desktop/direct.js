// Пряка връзка между двама приятели, без линк и без чужд сървър по средата: WebRTC в скрит прозорец (ui/direct.html), а тук са обикновените TCP връзки.
// При госта играта отваря 127.0.0.1:<порт>, всяка такава връзка минава по отделен канал и излиза при домакина направо в неговия сървър.
import { randomUUID } from 'node:crypto';
import net from 'node:net';
const HIGH = 4 << 20;

/** pipe: {send(cmd, o), on(fn)} към скрития прозорец; rtc(o): писмо през списъка с приятели; port(): портът на нашия свят или 0. */
export function createDirect({ pipe, rtc, port, wait = 15e3 }) {
  const socks = new Map(), calls = new Map(); let guest = null; // socks: „връзка/канал“ → net.Socket; guest: {friend, n, server, alive}
  const id = (n, ch) => n + '/' + ch;
  function wire(n, ch, sock) {
    const k = id(n, ch); socks.set(k, sock); sock.setNoDelay(true); let flying = 0;
    sock.on('data', (b) => { flying += b.length; if (flying > HIGH) sock.pause(); pipe.send('data', { n, ch, b }); }); sock.sent = (len) => { flying -= len; if (flying < HIGH / 2 && sock.isPaused()) sock.resume(); };
    const end = () => { if (socks.get(k) === sock) { socks.delete(k); pipe.send('close', { n, ch }); } }; sock.on('error', end); sock.on('close', end);
  }
  const cut = (n) => { for (const [k, s] of socks) if (k.startsWith(n + '/')) { socks.delete(k); s.destroy(); } };
  pipe.on((cmd, m) => {
    const s = m.ch === undefined ? null : socks.get(id(m.n, m.ch));
    if (cmd === 'data') s?.write(m.b); else if (cmd === 'sent') s?.sent(m.len); else if (cmd === 'close') { if (s) { socks.delete(id(m.n, m.ch)); s.end(); } }
    else if (cmd === 'open') { const p = port(); if (!p) return pipe.send('close', m); wire(m.n, m.ch, net.connect(p, '127.0.0.1')); } // при домакина: нов канал = нова връзка към сървъра му, никъде другаде
    else if (cmd === 'offer') { const c = calls.get(m.n); if (c && !rtc({ id: c.friend, n: m.n, d: m.d })) c.done(false); } else if (cmd === 'answer') { const c = calls.get(m.n); if (c) { rtc({ id: c.friend, sid: c.sid, n: m.n, d: m.d }); calls.delete(m.n); } }
    else if (cmd === 'up') { calls.get(m.n)?.done?.(true); } else if (cmd === 'down') { cut(m.n); calls.get(m.n)?.done?.(false); if (guest?.n === m.n) { guest.alive = false; retry(guest); } }
  });
  /** Една покана: оферта → писмо → отговор → връзка. */
  function dial(friend) {
    const n = randomUUID(); return new Promise((ok) => {
      const t = setTimeout(() => calls.get(n)?.done(false), wait); calls.set(n, { friend, done(v) { clearTimeout(t); calls.delete(n); if (!v) pipe.send('hang', { n }); ok(v ? n : null); } }); pipe.send('dial', { n });
    });
  }
  /** Прекъсне ли връзката, докато играем, вдига я пак на същия местен порт; играта се връща сама. */
  async function retry(g) { for (let k = 0; guest === g && !g.alive; k++) { const n = await dial(g.friend); if (guest !== g) { if (n) pipe.send('hang', { n }); return; } if (n) { g.n = n; g.alive = true; return; } await new Promise((r) => setTimeout(r, Math.min(10e3, 1000 + k * 2000))); } }
  function hangUp() { const g = guest; guest = null; if (!g) return; g.server.close(); cut(g.n); pipe.send('hang', { n: g.n }); }
  return {
    /** Писмо от приятел. */
    letter(m) {
      if (m.gone) { calls.get(m.n)?.done?.(false); return; } if (typeof m.d !== 'string' || !m.n) return;
      const c = calls.get(m.n); if (c?.done) { if (c.friend === m.id) pipe.send('answered', { n: m.n, d: m.d }); return; } if (!port()) return;
      calls.set(m.n, { friend: m.id, sid: m.sid }); setTimeout(() => { if (!calls.get(m.n)?.done) calls.delete(m.n); }, wait).unref?.(); pipe.send('take', { n: m.n, d: m.d });
    },
    /** → 'http://127.0.0.1:…' или null, ако двете мрежи не позволяват пряка връзка. */
    async join(friend) {
      hangUp(); const n = await dial(friend); if (!n) return null; let ch = 0;
      const g = { friend, n, alive: true }; g.server = net.createServer((s) => { if (!g.alive) return s.destroy(); const c = ++ch; pipe.send('channel', { n: g.n, ch: c }); wire(g.n, c, s); });
      const listen = (p) => new Promise((ok, no) => { g.server.once('error', no); g.server.listen(p, '127.0.0.1', () => { g.server.off('error', no); ok(); }); });
      try { await listen(20000 + (friend % 20000)); } catch { await listen(0); } // един и същ порт за един и същ приятел: настройките в играта се помнят по адрес
      guest = g; return `http://127.0.0.1:${g.server.address().port}`;
    },
    hangUp, get active() { return !!guest; },
  };
}
