// Началният екран: режим, един голям бутон, линк от приятел, приятелите. Гледките и екранът „Светът се събужда“ са в show.js.
// Всеки видим текст минава през put/attr (ezik.js): българският е ключът, имената на играчи са само в {променливи} или в textContent.
const $ = (id) => document.getElementById(id), api = window.app681, { put, attr } = window.EZIK;
for (const a of document.querySelectorAll('[data-doc]')) attr(a, 'href', [a.href, a.href.replace('#bg', '#en')]); // отварят се в браузъра (lock в main.js)
const TEXT = {
  solo: 'Светът е само твой и се пази на този компютър. Не иска интернет.',
  host: 'Влизаш в своя свят и приятелите ти могат да дойдат при теб. Линкът се прави сам.',
  official: 'Един общ свят за всички играчи. Героите ти там се пазят на сървъра.',
};
let people = null, hosting = null, update = null, link = null; // приятелите; работещият ни свят; обновяването; линкът
let mode = 'solo', wanted = null, official = false, beat = 0; // избраният режим; запомненият от миналия път; пуснат ли е официалният свят

/** Съобщенията стоят и над отворен прозорец, иначе не се виждат. */
const modal = () => document.querySelector('dialog[open]');
let failed = ''; // последната грешка, за да се покаже пак след опресняване
function fail(msg) { failed = msg; const d = modal(); if (d && msg) d.prepend($('error')); else $('left').prepend($('error')); put($('errorText'), msg); $('error').hidden = !msg; }
$('errorClose').onclick = () => fail('');
async function run(text, call) {
  (modal() || document.body).append($('busy')); put($('busyText'), text); $('busy').hidden = !text; fail('');
  const r = await call();
  $('busy').hidden = true;
  if (!r.ok) fail(r.error);
  return r.ok ? r : null;
}
/** Пускане на игра: менюто си отива, докато светът се събуди; при грешка се връща с ясен текст. */
const STAGES = { own: ['Светът тръгва', 'Играта се отваря', 'Влизаш'], away: ['Търся света', 'Играта се отваря', 'Влизаш'] };
async function enter(text, call, away = false) {
  fail(''); wake.on(text, away ? STAGES.away : STAGES.own, away ? 'Още се свързвам. При по-бавен интернет отнема до минута.' : 'Още малко. На по-бавен компютър светът се подрежда до минута.');
  const r = await call().catch((e) => ({ ok: false, error: e.message }));
  wake.off(); if (!r.ok) { await refresh(); fail(r.error); $(hosting ? 'enter' : 'play').focus(); }
  return r.ok;
}
api.onStage((n) => wake.stage(n));

// Режимите: истинска група за избор, стрелките работят сами
/** На коя версия ще играеш: своите светове вървят с приложението, официалният се обновява отделно. */
let own = '', there = '';
const older = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number), i = x.findIndex((n, k) => n !== y[k]); return i >= 0 && x[i] < y[i]; };
function modeVer() {
  const away = mode === 'official', v = away ? there : own; $('modeVer').hidden = !v;
  if (v) put($('modeVer'), away && own && older(v, own) ? 'Тук се играе на версия {v}. Твоето приложение е {own}: новото идва тук по-късно.' : 'Тук се играе на версия {v}.', { v, own });
}
function pick(m, keep) {
  mode = m; $({ solo: 'modeSolo', host: 'modeHost', official: 'modeOfficial' }[m]).checked = true; put($('modeText'), TEXT[m]); modeVer();
  if (keep) { wanted = m; api.mode(m); }
}
for (const id of ['modeSolo', 'modeHost', 'modeOfficial']) $(id).onchange = (e) => pick(e.target.value, true);
async function askOfficial() {
  const r = await api.official(); official = r.ok && r.on; there = r.ok && r.version || (official ? there : ''); $('modeOfficial').disabled = !official; $('soon').hidden = official; put($('soon'), r.ok && r.lost ? 'Няма връзка' : 'Не е пуснат');
  if (official && wanted === 'official' && mode !== 'official') pick('official'); else if (!official && mode === 'official') pick('solo'); else modeVer();
}
askOfficial(); setInterval(() => { if (!document.hidden && !$('home').hidden && (!official || ++beat % 4 === 0)) askOfficial(); }, 15e3); // изключеният бутон се проверява по-често
function play() {
  if (mode === 'official') return enter('Отиваш в официалния свят…', api.joinOfficial, true).then((ok) => { if (!ok) { const t = failed; askOfficial().then(() => fail(t)); } });
  return enter('Светът се събужда…', mode === 'host' ? api.host : api.solo);
}
$('playForm').onsubmit = (e) => { e.preventDefault(); const what = $('play').dataset.do; if (what === 'play') play(); else if (what === 'update') run('', api.update); };
$('playAnyway').onclick = play;

// Светът ни работи, а ние сме тук
function showLink(s) {
  link = s; const st = s?.state, ready = st === 'ready';
  $('link').hidden = !ready; $('link').textContent = ready ? s.url : ''; $('copyLink').disabled = !ready; $('copyLink').hidden = st === 'failed'; $('retryLink').hidden = st !== 'failed'; put($('copyLink'), ready ? 'Копирай линка' : 'Правя линка…');
  put($('linkText'), ready ? 'Приятелите ти могат да влизат, докато работи.' : st === 'failed' ? 'Линкът не стана. Провери интернета си и опитай пак. Ако антивирусната е спряла „cloudflared“, разреши го.' : 'Правя линка за приятелите ти. Обикновено отнема до минута.');
}
$('enter').onclick = () => enter('Светът те чака…', api.enterHosted);
$('stop').onclick = $('leaveStop').onclick = async () => { $('leave').close(); await run('Записвам и спирам…', api.stopHost); const t = failed; await refresh(); fail(t); };
$('copyLink').onclick = async () => { if (await run('', () => api.copy($('link').textContent))) { put($('copyLink'), 'Копирано'); setTimeout(() => showLink(link), 1500); } };
$('retryLink').onclick = () => run('', api.retryLink);
$('leaveKeep').onclick = () => $('leave').close(); $('leave').onclose = () => api.keepWorld();
function askStop(n) { put($('leaveText'), n === 1 ? 'Вътре има още един човек. Ако спреш света, играта прекъсва за всички. Героите се записват.' : 'Вътре има още {n} души. Ако спреш света, играта прекъсва за всички. Героите се записват.', { n }); if (!$('leave').open) $('leave').showModal(); }

/** Кое се вижда: вход, избор как да играеш или „Светът ти работи“. */
async function refresh() {
  const i = await api.info(); if (!i.ok) return fail(i.error);
  wake.lang(i.lang); $('gfx').value = i.gfx; $('lang').value = i.lang; put($('version'), 'Версия {v}', { v: i.version }); own = i.version; modeVer(); hosting = i.hosting; $('signin').hidden = !!i.account; $('home').hidden = $('account').hidden = !i.account; $('accName').textContent = i.account || ''; $('accMenu').hidden = true; $('accOpen').setAttribute('aria-expanded', 'false');
  $('playForm').hidden = $('join').hidden = !!hosting; $('hosting').hidden = !hosting; if (hosting) showLink(hosting.link);
  if (wanted === null) { wanted = i.mode || 'solo'; pick(wanted === 'official' && !official ? 'solo' : wanted); }
  $('recent').replaceChildren(...i.recent.map((a) => new Option(a, a)));
  if (!i.account) showSign(i); else fail('');
  showUpdate(i.update); showNews(i.news); showFriends(i.friends); showNet(i); if (hosting && i.askStop) askStop(i.askStop); else if ($('leave').open) $('leave').close();
  invite();
}
api.onHome(refresh);

// Линк от приятел: полето се отваря на място, а готов линк в клипборда влиза сам
const LINK = /(?:https:\/\/)?[a-z0-9]+(?:-[a-z0-9]+)+(?:\.[a-z0-9-]+)*\.trycloudflare\.com/i, FRIEND = /https:\/\/priyateli-681\.[a-z0-9.-]+\/p\/[a-z2-7]{20}/;
put($('joinGo'), ['Влез', 'Join']);
function openJoin(on) { $('joinForm').hidden = !on; $('joinAsk').hidden = on; }
$('joinOpen').onclick = async () => { openJoin(true); $('address').value = ''; $('address').focus(); const r = await api.paste(), got = r.ok && (LINK.exec(r.text)?.[0] || FRIEND.exec(r.text)?.[0]); if (got && !$('address').value) { $('address').value = got; $('address').select(); } };
$('joinClose').onclick = () => { openJoin(false); fail(''); $('joinOpen').focus(); };
const join = async (a) => { if (await enter('Отиваш при приятеля си…', () => api.join(a), true)) openJoin(false); };
$('joinForm').onsubmit = async (e) => { e.preventDefault(); const a = $('address').value.trim(), f = FRIEND.exec(a); if (!f) return join(a); if (await run('', () => api.friendAdd(f[0]))) openJoin(false); }; // линкът може да е покана за приятелство
/** Покана от приятел (zemia681://join): влиза направо, а без акаунт изчаква входа. */
async function invite() { const r = await api.invited(); if (!r.ok) return; if (r.waiting) put($('signNote'), 'Приятел те кани в своя свят. Влез в акаунта си и отиваш направо там.'); if (!r.address) return; if (hosting) return fail('Първо спри своя свят, после отвори поканата пак.'); openJoin(true); $('address').value = r.address; join(r.address); }
api.onInvite(invite);

/** Кой е тук и кой е пуснал свят: онези, при които може да се влезе, са най-отгоре. */
function showFriends(s) {
  people = s; $('friends').hidden = !s || s.state === 'off' && !s.why || $('home').hidden; showPals(s); if (!s) return;
  const B = (text, fn, cls = 'line') => { const b = document.createElement('button'); put(b, text); b.className = cls; b.onclick = () => fn(b); return b; };
  const row = (name, note, cls, ...more) => { const li = document.createElement('li'), n = document.createElement('span'), t = document.createElement('small'); li.className = cls; put(t, note); n.append(name, t); li.append(n, ...more); return li; };
  const drop = (f, what, full) => { const b = B('×', () => { if (b.dataset.sure) api.friendDrop(f.id); else { b.dataset.sure = '1'; put(b, what); setTimeout(() => { delete b.dataset.sure; b.textContent = '×'; }, 4000); } }, 'drop'); attr(b, 'title', what); attr(b, 'aria-label', full, { name: f.name }); return b; };
  const rank = (f) => (f.host ? 0 : f.on ? 1 : 2), as = (f, k) => ({ k, v: { hero: f.hero.name, n: f.hero.level } });
  put($('friendsMe'), s.me ? 'Ти си {name}' : '', { name: s.me?.name }); $('friendMore').hidden = $('friendLink').hidden = s.state !== 'on'; if (s.state !== 'on') $('friendForm').hidden = true;
  $('friendsList').replaceChildren(
    ...s.asks.map((f) => row(f.name, 'иска да сте приятели', 'ask', B('Приеми', () => api.friendAccept(f.id), 'gold'), B(['Откажи', 'Decline'], () => api.friendDrop(f.id)))),
    ...[...s.friends].sort((a, b) => rank(a) - rank(b)).map((f) => row(f.name, f.host ? (f.hero ? as(f, 'в своя свят с {hero}, {n} ниво') : 'в своя свят') : f.hero ? as(f, 'играе с {hero}, {n} ниво') : f.on ? 'в началния екран' : 'не е на линия', f.host ? 'host' : f.on ? 'on' : 'off', drop(f, 'Махни', 'Махни: {name}'), ...(f.host && !hosting ? [B(['Влез', 'Join'], () => enter({ k: 'Отиваш при {name}…', v: { name: f.name } }, () => api.joinFriend(f.id), true), 'gold')] : []))),
    ...s.sent.map((f) => row(f.name, 'още не е приел поканата', 'off', drop(f, 'Откажи поканата', 'Откажи поканата: {name}'))));
  put($('friendsText'), s.state === 'connecting' ? 'Свързвам се със списъка…' : s.why || s.note || (s.friends.length || s.sent.length || s.asks.length ? '' : 'Тук ще виждаш приятелите си и ще влизаш при тях с едно натискане. Покани първия: копира се линк, който му пращаш.'));
}
/** Настройки: изтриване от списъка с приятели или връщане в него. */
function showPals(s) {
  $('palsRow').hidden = !s || s.state === 'off' && !s.left; if ($('palsRow').hidden) return; const on = s.state === 'on';
  put($('palsNote'), s.left ? 'Изключен е: името и приятелите ти са изтрити.' : on ? 'Името, приятелите и поканите ти' : 'Няма връзка със списъка'); put($('palsOpen'), s.left ? 'Включи пак' : 'Изтрий'); $('palsOpen').disabled = !s.left && !on;
}
$('palsOpen').onclick = () => { if (people?.left) return void run('', () => api.friendsBack()); $('palsText').textContent = ''; $('pals').showModal(); };
$('palsGo').onclick = async () => { $('palsGo').disabled = true; const r = await api.friendsErase(); $('palsGo').disabled = false; if (r.ok) $('pals').close(); else put($('palsText'), r.error); };
api.onFriends(showFriends);
$('friendLink').onclick = async () => { if (await run('', () => api.friendLink())) copied(); };
let copiedAt = 0;
function copied() { const b = $('friendLink'); clearTimeout(copiedAt); b.classList.add('ok'); put(b, 'Линкът е копиран'); $('friendCopied').hidden = false; copiedAt = setTimeout(() => { b.classList.remove('ok'); put(b, 'Покани приятел'); $('friendCopied').hidden = true; }, 12000); }
$('friendNameOpen').onclick = () => { $('friendForm').hidden = !$('friendForm').hidden; if (!$('friendForm').hidden) $('friendName').focus(); };
$('friendForm').onsubmit = async (e) => { e.preventDefault(); const name = $('friendName').value.trim(); if (!name) return; const r = await run('', () => api.friendAdd(name)); if (r) { $('friendName').value = ''; put($('friendsText'), r.what === 'friend' ? (r.name ? 'Вече сте приятели с {name}.' : 'Вече сте приятели.') : 'Поканата е пратена.', { name: r.name }); } };

// Акаунтът
let joining = false; // „Нов акаунт“
function signMode(on) {
  joining = on; $('tabIn').setAttribute('aria-pressed', String(!on)); $('tabNew').setAttribute('aria-pressed', String(on)); put($('signGo'), on ? 'Създай акаунт' : 'Влез'); $('accPass').autocomplete = on ? 'new-password' : 'current-password'; fail('');
  put($('signNote'), on ? 'С този акаунт влизаш навсякъде: сам, в свой свят и при приятели. Запомни паролата си: няма как да се възстанови.' : 'Името и паролата са същите, с които влизаше досега в своя свят.');
}
function showSign(i) { $('keepRow').hidden = !i.canKeep; if (!$('accUser').value) $('accUser').value = i.lastUser; signMode(!i.known); ($('accUser').value ? $('accPass') : $('accUser')).focus(); }
$('tabIn').onclick = () => signMode(false); $('tabNew').onclick = () => signMode(true);
$('signForm').onsubmit = async (e) => { e.preventDefault(); const r = await run('Влизаш…', () => api.login({ mode: joining ? 'register' : 'login', user: $('accUser').value, pass: $('accPass').value, keep: $('accKeep').checked })); if (!r) return $('accPass').select(); $('accPass').value = ''; await refresh(); if (!hosting) $('play').focus({ focusVisible: false }); };
const menu = (on) => { $('accMenu').hidden = !on; $('accOpen').setAttribute('aria-expanded', String(on)); };
$('accOpen').onclick = () => { menu($('accMenu').hidden); if (!$('accMenu').hidden) $('logout').focus(); };
addEventListener('pointerdown', (e) => { if (!$('account').contains(e.target)) menu(false); }); $('account').onkeydown = (e) => { if (e.key === 'Escape') { menu(false); $('accOpen').focus(); } };
$('quit').onclick = () => api.quit();
// Акаунтът живее в официалния свят: влизаме там и формата за изтриване се отваря сама
$('erase').onclick = () => { menu(false); enter('Отваряш акаунта си в официалния свят…', api.eraseAccount, true); };
$('logout').onclick = async () => { menu(false); if (await run('', api.logout)) refresh(); };

// Настройки
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => { if (d.contains($('error'))) fail(''); if (d.contains($('busy'))) document.body.append($('busy')); });
$('settingsOpen').onclick = () => { $('netText').textContent = ''; $('settings').showModal(); };
$('saves').onclick = () => run('', api.openSaves);
const KIND = { lan: 'домашна мрежа', vpn: 'частна мрежа през интернет (VPN)', virtual: 'виртуална мрежа, вероятно не ти трябва' };
function showNet(i) {
  const port = hosting?.port || i.port; if (document.activeElement !== $('port')) $('port').value = i.port; $('lan').checked = i.lan; $('lanBox').hidden = !i.lan;
  put($('lanNote'), i.addresses.length ? 'Дай един от тези адреси. Работи, докато си в света си „С приятели“.' : 'Този компютър няма връзка с мрежа.');
  $('addresses').replaceChildren(...i.addresses.map((a) => {
    const li = document.createElement('li'), code = document.createElement('code'), kind = document.createElement('span'), copy = document.createElement('button');
    code.textContent = `${a.address}:${port}`; put(kind, KIND[a.kind]); put(copy, 'Копирай'); copy.className = 'line';
    copy.onclick = async () => { if (await run('', () => api.copy(code.textContent))) { put(copy, 'Копирано'); setTimeout(() => put(copy, 'Копирай'), 1500); } };
    li.append(code, kind, copy); return li;
  }));
}
async function saveNet(o) { const r = await run('', () => api.net(o)), i = await api.info(); if (i.ok) showNet(i); put($('netText'), r ? (hosting ? 'Записано. Важи от следващото пускане на света.' : 'Записано.') : ''); }
$('gfx').onchange = (e) => api.look({ gfx: e.target.value }); $('lang').onchange = (e) => { api.look({ lang: e.target.value }); wake.lang(e.target.value); };
$('lan').onchange = (e) => saveNet({ lan: e.target.checked }); $('portForm').onsubmit = (e) => { e.preventDefault(); saveNet({ port: $('port').value }); };

/** Обновяването е на големия бутон: „Обнови“, напредък, пак „Играй“. На входа и докато светът ни работи, където го няма, е малкият бутон до текста. */
function showUpdate(s) {
  update = s; const st = s?.state, home = !$('playForm').hidden && !$('home').hidden, act = ['found', 'failed', 'offer'].includes(st), moving = st === 'loading' && !s.again || st === 'ready';
  $('play').dataset.do = act ? 'update' : moving ? 'busy' : 'play'; $('play').setAttribute('aria-disabled', String(moving));
  put($('playText'), act ? (st === 'failed' ? 'Опитай пак' : 'Обнови') : st === 'ready' ? 'Инсталирам…' : moving ? 'Обновявам {p}%' : 'Играй', { p: s?.percent || 0 }); $('playBar').style.transform = `scaleX(${st === 'ready' ? 1 : moving ? (s.percent || 0) / 100 : 0})`;
  $('update').hidden = !s || st === 'none'; if ($('update').hidden) return;
  $('updateGo').hidden = !act || home; put($('updateGo'), st === 'failed' ? 'Опитай пак' : 'Обнови'); $('playAnyway').hidden = !home || !(act || moving) || st === 'ready';
  const load = { k: s.mb ? '{p}% от {mb} MB' : '{p}%', v: { p: s.percent || 0, mb: s.mb } };
  put($('updateText'), (s.quick ? {
    offer: 'Има нова версия {v}.',
    loading: s.again ? 'Свалям версия {v}: {load}. {why} Продължавам сам оттам, докъдето стигнах.' : 'Свалям версия {v}: {load}. Можеш и да играеш през това време.', waiting: 'Версия {v} е свалена. Включва се сама, щом спреш света си.',
    done: 'Играта е обновена до версия {v}.', failed: 'Обновяването прекъсна. {why} Играта работи със сегашната версия.',
  } : {
    found: 'Има голямо обновяване до версия {v}. Героите ти се запазват.', loading: 'Свалям новата версия: {load}.',
    ready: 'Отнема около минута. Иконата няма да работи, докато не свърши. Играта ще се пусне сама.', failed: 'Обновяването не стана. Провери интернета си и опитай пак.',
  })[st] || '', { v: s.version, load, why: { k: s.why || (s.again ? 'Връзката прекъсна за момент.' : '') } });
  if (st === 'done') { put($('version'), 'Версия {v}', { v: s.version }); own = s.version; modeVer(); api.info().then((i) => { if (i.ok) showNews(i.news); }); }
}
$('updateGo').onclick = () => run('', api.update);
// Какво е ново: само се показва веднъж след обновяване, после е от бутона долу.
function showNews(n) {
  $('newsOpen').hidden = !n?.list?.length; if ($('newsOpen').hidden) return;
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) put(e, text); if (cls) e.className = cls; return e; };
  $('newsList').replaceChildren(...n.list.flatMap((x) => [el('h3', { k: 'Версия {v}', v: { v: x.v } }), ...n.kinds.filter(([k]) => x[k]).flatMap(([k, ...t]) => { const ul = el('ul'); ul.append(...x[k].map((s) => el('li', s))); return [el('h4', t, k), ul]; })]));
  $('news').onclose = () => api.newsSeen(n.list[0].v);
  if (n.fresh && !$('news').open) $('news').showModal();
}
$('newsOpen').onclick = () => $('news').showModal();
// Докладите са само за собственика: при играчите разделът не се вижда. Стои скрит; Ctrl+Shift+F2 го отваря.
let owner = false;
addEventListener('keydown', async (e) => { if (e.code !== 'F2' || !e.ctrlKey || !e.shiftKey || e.repeat) return; e.preventDefault(); owner = !owner; const r = await api.reports(); if (r.ok) showReports(r); });
$('reports').onclose = () => { owner = false; };
function showReports(s) {
  if (!s) return; const n = s.pending; if (owner !== $('reports').open) { if (owner) $('reports').showModal(); else $('reports').close(); }
  put($('repCount'), n === 1 ? 'Доклади: 1 чака' : 'Доклади: {n} чакат', { n }); $('repRun').hidden = !(s.connected || s.receiver) || !n; $('repRun').disabled = s.working; $('repOff').hidden = !s.connected;
  put($('repSetup'), s.connected ? 'Смени ключа' : 'Свържи с GitHub'); if (s.repo && !$('repRepo').value) $('repRepo').value = s.repo;
  const link = s.connected ? (s.saved ? 'Свързано с {repo}.' : 'Свързано с {repo}. Този компютър не може да пази ключа шифрован, затова той не е записан: след затваряне на приложението го въведи пак.') : s.receiver ? 'Докладите от F2 отиват сами при създателя на играта, ключ не е нужен.' : 'Когато играч натисне F2, докладът идва в папката на този компютър.';
  const now = s.working && n ? 'Качвам…' : s.error; put($('repText'), now ? '{now} {link}' : '{link}', { now: { k: now }, link: { k: link, v: { repo: s.repo } } });
}
const showForm = (on) => { $('repForm').hidden = !on; $('repSetup').setAttribute('aria-expanded', String(on)); if (on) $($('repRepo').value ? 'repKey' : 'repRepo').focus(); else $('repKey').value = ''; };
$('repOpen').onclick = () => run('', api.reportsOpen);
$('repSetup').onclick = () => showForm($('repForm').hidden);
$('repNew').onclick = () => window.open('https://github.com/settings/personal-access-tokens/new'); // отваря се в браузъра
$('repRun').onclick = async () => showReports(await run('', api.reportsRun));
$('repOff').onclick = async () => { const r = await run('', api.reportsDisconnect); if (r) { showForm(false); showReports(r); } };
$('repForm').onsubmit = async (e) => { e.preventDefault(); const key = $('repKey').value; $('repKey').value = ''; const r = await run('Проверявам хранилището…', () => api.reportsConnect($('repRepo').value, key)); if (r) { showForm(false); showReports(r); } };
// Папката на играта: само за инсталираната на Windows
api.place().then((p) => { $('placeRow').hidden = !p.ok || !p.movable; $('placeDir').textContent = $('placeShort').textContent = p.dir || ''; });
$('placeOpen').onclick = () => { $('settings').close(); $('place').showModal(); };
$('placeGo').onclick = async () => {
  const say = (t, v) => put($('placeText'), t, v); $('placeGo').disabled = true; say('');
  const r = await api.movePlace(); $('placeBar').hidden = true; $('placeGo').disabled = !!r.to;
  say(!r.ok ? r.error : r.canceled ? '' : 'Премествам в {to}. Играта ще се затвори и ще се пусне сама след около минута.', { to: r.to });
};
api.onMove((p) => { $('placeBar').hidden = false; $('placeBar').value = p; put($('placeText'), 'Свалям играта: {p}%', { p }); });
api.onReports(showReports);
api.onUpdate(showUpdate);
api.onLink(showLink);
api.onServerDied(async (msg) => { await refresh(); fail(msg); });
refresh();
