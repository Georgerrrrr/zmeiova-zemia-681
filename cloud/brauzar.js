// Играта през браузъра: страницата с поканата и вратата към официалния сървър (docs/БРАУЗЪР.md). Включва се с BRAUZAR = "1" в priyateli.toml.
// Играчът вижда само адреса на услугата. Заявки тръгват само към адреса, който сървърът сам е обявил с подпис, само по пътищата долу,
// без пренасочвания; отговорите се сглобяват наново, за да не изтече откъде идват.
const CODE = /^[a-z2-7]{20}$/, HOME = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/, KEY = /^[0-9a-f]{64}$/;
const FOREVER = /^\/igra\/(?:b|a-[0-9a-f]{10}\/assets)\/(?![./]|.*(?:\.\.|\/\/|\/\.))[\w@/.-]+$/; // отпечатъкът е в адреса: съдържанието никога не се сменя
const DOWN = ['content-type', 'content-encoding', 'cache-control', 'etag', 'content-range', 'accept-ranges', 'content-security-policy', 'vary'], MB = 1024 * 1024;
const SAFE = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' };
const PAGE = { ...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'private, no-store', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" };
export const PICTURE = '/p/kartina-1.webp', GET = 'https://github.com/Georgerrrrr/zmeiova-zemia-681/releases/latest';
const WORDS = {
  bg: { title: '681: Земя на змейове', who: ['', ' те кани да играете заедно'], any: 'Приятел те кани да играете заедно', what: 'Лето 680. Ромеите са пред вала, а под Змейските ребра те чака яйце.', go: 'Влез в играта', free: 'Безплатно, направо тук. Без инсталиране и без имейл.', app: 'Имам я на компютъра', get: 'Изтегли за Windows', sleep: 'Светът спи в момента. Опитай пак след няколко минути.', again: 'Опитай пак', priv: 'Поверителност', rules: 'Правила' },
  en: { title: '681: Land of Dragons', who: ['', ' invites you to play together'], any: 'A friend invites you to play together', what: 'The year is 680. The Romans are at the rampart, and an egg awaits you under the Dragon Ribs.', go: 'Enter the game', free: 'Free, right here. No install and no email.', app: 'I have it on my computer', get: 'Download for Windows', sleep: 'The world is asleep right now. Try again in a few minutes.', again: 'Try again', priv: 'Privacy', rules: 'Rules' },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Езикът: ?lang, иначе първият от браузъра. */
export const langOf = (req) => new URL(req.url).searchParams.get('lang')?.match(/^(bg|en)$/)?.[1] || (/^\s*bg\b/i.test(req.headers.get('Accept-Language') || '') ? 'bg' : 'en');
const CSS = `*{box-sizing:border-box}html,body{margin:0;min-height:100%;background:#0b0908}body{min-height:100vh;min-height:100svh;display:flex;color:#f3e7cd;font:18px/1.45 Georgia,serif}img{position:fixed;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% 40%}.veil{position:fixed;inset:0;background:linear-gradient(90deg,#0b0908e6 0,#0b090899 42%,#0b090800 75%)}main{position:relative;width:min(520px,100%);padding:clamp(24px,6vw,72px);margin:auto 0;display:grid;gap:16px;justify-items:start}h1{margin:0;font-size:22px;font-weight:400;letter-spacing:.06em;color:#e8b54a}h2{margin:0;font-size:clamp(30px,5vw,46px);line-height:1.15;overflow-wrap:anywhere}h2 b{color:#ffd57a}p{margin:0;text-shadow:0 1px 6px #000}.go{display:block;margin-top:8px;padding:18px 44px;border-radius:6px;background:#e8b54a;color:#241503;font-size:24px;font-weight:700;text-align:center;text-decoration:none;box-shadow:0 6px 24px #0009}.go:hover,.go:focus-visible{background:#ffd06a}.free{font-size:16px;color:#e0d2b3}.app a{color:#e6d3a6;display:inline-block;padding:8px 0}footer{font-size:14px;display:flex;flex-wrap:wrap;gap:0 18px}footer a{color:#cbb88f;padding:6px 0}@media(orientation:portrait){.veil{background:linear-gradient(0deg,#0b0908 0,#0b0908 36%,#0b0908b3 50%,#0b090800 72%)}main{margin:auto 0 0;padding:24px 22px 26px;width:100%;gap:12px}.go{width:100%}img{object-position:37% 0;height:65%}}@media(pointer:coarse){.app,.win{display:none}}`;
/** Страницата с поканата. who: кой кани (или ''), awake: пуснат ли е светът. */
export function invitePage({ code, who, awake, lang, origin }) {
  const W = WORDS[lang], h2 = who ? `<b>${esc(who)}</b>${W.who[1]}` : W.any, q = `p=${code}&amp;lang=${lang}`, o = esc(origin);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex"><meta name="theme-color" content="#0b0908"><title>${W.title}</title><meta property="og:title" content="${W.title}"><meta property="og:description" content="${who ? esc(who) + W.who[1] : W.any}"><meta property="og:image" content="${o}${PICTURE}"><style>${CSS}</style></head><body><img src="${PICTURE}" alt=""><div class="veil"></div><main><h1>${W.title}</h1><h2>${h2}</h2><p>${W.what}</p>${awake ? `<a class="go" href="/igra/?${q}">${W.go}</a><p class="free">${W.free}</p>` : `<p role="status">${W.sleep}</p><a class="go" href="/p/${code}?lang=${lang}">${W.again}</a>`}<p class="app"><a href="zemia681://friend/${code}">${W.app}</a></p><footer><a class="win" href="${GET}">${W.get}</a><a href="/privacy">${W.priv}</a><a href="/rules">${W.rules}</a></footer></main></body></html>`;
}
const asleep = (lang) => `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${WORDS[lang].title}</title><style>${CSS}</style><main><h1>${WORDS[lang].title}</h1><p>${WORDS[lang].sleep}</p><a class="go" href="/igra/">${WORDS[lang].again}</a></main></html>`;

const hexOf = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
/** Подписът за адреса на играча: същата сметка като server/vrata.js doorSig. */
async function sealed(key, ip, by) {
  const at = String(Date.now()), utf = new TextEncoder(), k = await crypto.subtle.importKey('raw', Uint8Array.from(key.match(/../g), (x) => parseInt(x, 16)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return { 'X-681-Ip': ip, 'X-681-At': at, 'X-681-Kani': btoa(String.fromCharCode(...utf.encode(by))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), 'X-681-Podpis': hexOf(await crypto.subtle.sign('HMAC', k, utf.encode(`681-vrata|${ip}|${at}|${by}`))) };
}

/** ask(код) → {url, door, who}: къде е сървърът, ключът на вратата и кой кани. Помни се половин минута, за да не се пита с всеки файл. */
export function createDoor({ ask, fetch: get = (...a) => fetch(...a), cache = () => caches.default, picture = null, now = Date.now, hold = 30e3 }) {
  let home = null, at = -Infinity, asking = null;
  const fresh = (r) => { home = r && HOME.test(r.url || '') && KEY.test(r.door || '') ? { url: r.url, door: r.door } : null; at = now(); return home; };
  const where = () => (now() - at < (home ? hold : 5e3) ? home : (asking ||= ask('').then(fresh, () => null).finally(() => { asking = null; })));
  const say = (text, status, h) => new Response(text, { status, headers: { ...SAFE, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...h } }), sleep = () => say('681', 503, { 'Retry-After': '60' });
  /** Само познатите заглавки; всичко друго от сървъра или от тунела остава тук. */
  function head(r) { const h = new Headers(SAFE); for (const k of DOWN) { const v = r.headers.get(k); if (v) h.set(k, v); } if (!h.has('content-encoding') && r.headers.has('content-length')) h.set('content-length', r.headers.get('content-length')); return h; }
  const clean = (r) => new Response(r.status === 304 ? null : r.body, { status: r.status, headers: head(r) });
  const send = (h, path, o = {}) => get(h.url + path, { ...o, redirect: 'manual' });
  /** Малък отговор: чете се цял и не минава, ако издава адреса. */
  async function small(h, r, max) { const t = (await r.text()).slice(0, max + 1); return t.length > max || t.toLowerCase().includes(new URL(h.url).hostname) ? null : t; }

  async function ever(req, h, path, ctx) {
    const box = cache(), key = new URL(req.url).origin + path, range = req.headers.get('Range'), whole = !range || range === 'bytes=0-'; let r = box && await box.match(new Request(key, range && !whole ? { headers: { Range: range } } : {})).catch(() => null);
    if (r) return r; const full = async () => { const q = await send(h, path); if (q.status !== 200 || /html/.test(q.headers.get('content-type') || '')) { q.body?.cancel(); return null; } /* страница за проверка от Cloudflare не е файл на играта */ const c = clean(q); c.headers.delete('vary'); return c; };
    const save = (c) => box?.put(new Request(key), c).catch(() => {});
    if (whole) { r = await full(); if (!r) return say('404', 404); if (box) ctx.waitUntil(save(r.clone())); return r; }
    r = await send(h, path, { headers: { Range: range } }); if (r.status !== 206 && r.status !== 200) { r.body?.cancel(); return say('404', 404); }
    if (box) ctx.waitUntil(full().then((c) => c && save(c))); return clean(r); // Safari иска звука на части: паметта си взима целия файл
  }

  /** Поканата: /p/<код>. */
  async function invite(req, code) {
    const r = await ask(code).catch(() => null); fresh(r); const u = new URL(req.url); return new Response(invitePage({ code, who: r?.who || '', awake: !!home, lang: langOf(req), origin: u.origin }), { headers: { ...PAGE, Vary: 'Accept-Language' } });
  }
  async function game(req, ctx) {
    const u = new URL(req.url), p = u.pathname, code = CODE.test(u.searchParams.get('p') || '') ? u.searchParams.get('p') : '', read = req.method === 'GET' || req.method === 'HEAD', own = req.headers.get('Origin') === u.origin;
    if (p === '/igra') return new Response(null, { status: 308, headers: { Location: '/igra/' + (code ? '?p=' + code : '') } });
    if (p === '/igra/koi') { const r = read && code ? await ask(code).catch(() => null) : null; return Response.json({ name: r?.who || '' }, { headers: { ...SAFE, 'Cache-Control': 'private, max-age=60' } }); }
    const ws = p === '/igra/ws', report = p === '/igra/report', known = p === '/igra/' || p === '/igra/world' || FOREVER.test(p); if (!(known && read) && !ws && !(report && req.method === 'POST')) return say('404', 404);
    if ((ws || report) && !own) return say('403', 403); if (ws && req.headers.get('Upgrade') !== 'websocket') return say('426', 426);
    const h = await where(); if (!h) return p === '/igra/' ? new Response(asleep(langOf(req)), { status: 503, headers: PAGE }) : sleep();
    try {
      if (FOREVER.test(p)) return await ever(req, h, p, ctx);
      if (ws) {
        const by = code ? (await ask(code).catch(() => null))?.who || '' : '', r = await send(h, '/ws', { headers: { Upgrade: 'websocket', ...await sealed(h.door, (req.headers.get('CF-Connecting-IP') || '::').slice(0, 45), by) } });
        if (r.status !== 101 || !r.webSocket) { r.body?.cancel(); return sleep(); } return new Response(null, { status: 101, webSocket: r.webSocket });
      }
      if (report) {
        if (+(req.headers.get('Content-Length') || 1e9) > 3 * MB) return say('413', 413);
        const r = await send(h, '/report', { method: 'POST', body: await req.arrayBuffer(), headers: { 'Content-Type': 'application/json', 'X-681-Token': (req.headers.get('X-681-Token') || '').slice(0, 100) } }), t = /json/.test(r.headers.get('Content-Type') || '') ? await small(h, r, 4000) : (r.body?.cancel(), null); return t ? say(t, r.status, { 'Content-Type': 'application/json; charset=utf-8' }) : sleep();
      }
      const tag = req.headers.get('If-None-Match'), r = await send(h, p === '/igra/world' ? '/world' : p, tag ? { headers: { 'If-None-Match': tag } } : {});
      if (r.status === 304 && tag) return clean(r); const t = r.status === 200 ? await small(h, r, 100000) : (r.body?.cancel(), null); if (t === null || !t.includes(p === '/igra/' ? 'id="boot"' : '"id"')) return p === '/igra/' ? new Response(asleep(langOf(req)), { status: 503, headers: PAGE }) : sleep();
      const o = head(r); for (const k of ['content-encoding', 'content-length', 'vary']) o.delete(k); return new Response(req.method === 'HEAD' ? null : t, { headers: o });
    } catch (e) { console.log('вратата:', e?.message); return p === '/igra/' ? new Response(asleep(langOf(req)), { status: 503, headers: PAGE }) : sleep(); }
  }
  return { invite, game, picture: () => new Response(picture, { headers: { ...SAFE, 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } }) };
}
