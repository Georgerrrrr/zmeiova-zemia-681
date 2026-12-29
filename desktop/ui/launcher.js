const $ = (id) => document.getElementById(id), api = window.app681;
const VIEWS = ['signin', 'home', 'join', 'hostSetup', 'hosting'];
let people = null; // приятелите; виждат се на началния екран и докато сървърът работи
const show = (v) => { for (const k of VIEWS) $(k).hidden = k !== v; fail(''); if (people) showFriends(people); else placeFriends(); };
const placeFriends = () => { $('friends').hidden = !people || people.state === 'off' && !people.why || $('home').hidden && $('hosting').hidden; };
function fail(msg) { $('error').textContent = msg; $('error').hidden = !msg; }
async function run(text, call) {
  $('busyText').textContent = text; $('busy').hidden = !text; fail('');
  const r = await call();
  $('busy').hidden = true;
  if (!r.ok) fail(r.error);
  return r.ok ? r : null;
}
const KIND = { lan: 'домашна мрежа', vpn: 'частна мрежа през интернет (VPN)', virtual: 'виртуална мрежа, вероятно не ти трябва' };
function showLink(s) {
  const ready = s?.state === 'ready';
  $('linkRow').hidden = !ready; $('retryLink').hidden = s?.state !== 'failed'; $('link').textContent = ready ? s.url : '';
  $('linkText').textContent = ready ? 'Готов е:' : s?.state === 'failed' ? 'Линкът не стана. Провери интернета си. Ако антивирусната е спряла „cloudflared“, разреши го.' : 'Правя линк… обикновено отнема до една минута. Изчакай го и го прати на приятелите си.';
}
function showHosting(h) {
  show('hosting'); showLink(h.link);
  $('fwPort').textContent = h.port;
  $('addresses').replaceChildren(...(h.addresses.length ? h.addresses : [{ address: '127.0.0.1', kind: null }]).map((a) => {
    const li = document.createElement('li'), code = document.createElement('code'), kind = document.createElement('span'), copy = document.createElement('button');
    code.textContent = `${a.address}:${h.port}`; kind.textContent = KIND[a.kind] || 'само този компютър: няма връзка с мрежа'; copy.textContent = 'Копирай';
    copy.onclick = async () => { if (await run('', () => api.copy(code.textContent))) { copy.textContent = 'Копирано'; setTimeout(() => { copy.textContent = 'Копирай'; }, 1500); } };
    li.append(code, kind, copy);
    return li;
  }));
}
const join = async (a) => { if (await run('Търся сървъра…', () => api.join(a))) refresh(); };
async function refresh() {
  const i = await api.info();
  if (!i.ok) return fail(i.error);
  $('version').textContent = `Версия ${i.version}`; $('port').value = i.port; showUpdate(i.update); showNews(i.news); showFriends(i.friends);
  $('recent').replaceChildren(...i.recent.map((a) => new Option(a, a)));
  $('recentList').replaceChildren(...i.recent.map((a) => { const b = document.createElement('button'); b.textContent = a; b.onclick = () => join(a); return b; }));
  if (!$('address').value && i.recent[0]) $('address').value = i.recent[0];
  if (!i.account) showSign(i); else { $('accName').textContent = i.account; if (i.hosting) showHosting(i.hosting); else if (VIEWS.every((k) => $(k).hidden) || !$('signin').hidden) show('home'); }
  const r = await api.reports(); if (r.ok) showReports(r);
  invite();
}
/** Покана от приятел: влиза направо, а без акаунт изчаква входа. */
async function invite() { const r = await api.invited(); if (!r.ok) return; if (r.waiting) $('signNote').textContent = 'Приятел те кани в своя свят. Влез в акаунта си и отиваш направо там.'; if (r.address) { show('join'); $('address').value = r.address; join(r.address); } }
api.onInvite(invite);
/** Кой е онлайн и кой е пуснал свят: онези, при които може да се влезе, са най-отгоре. */
function showFriends(s) {
  people = s; placeFriends(); if (!s) return;
  const B = (text, fn, cls = '') => { const b = document.createElement('button'); b.textContent = text; b.className = cls; b.onclick = () => fn(b); return b; };
  const row = (name, note, cls, ...more) => { const li = document.createElement('li'), n = document.createElement('b'), t = document.createElement('span'); li.className = cls; n.textContent = name; t.textContent = note; li.append(n, t, ...more); return li; };
  const drop = (f, what) => { const b = B('×', () => { if (b.dataset.sure) api.friendDrop(f.id); else { b.dataset.sure = '1'; b.textContent = what; setTimeout(() => { delete b.dataset.sure; b.textContent = '×'; }, 4000); } }, 'drop'); b.title = what; b.setAttribute('aria-label', `${what}: ${f.name}`); return b; };
  const rank = (f) => (f.host ? 0 : f.on ? 1 : 2);
  $('friendsMe').textContent = s.me ? `Твоето име: ${s.me.name}` : ''; $('friendForm').hidden = $('friendLink').hidden = s.state !== 'on';
  $('friendsList').replaceChildren(
    ...s.asks.map((f) => row(f.name, 'иска да сте приятели', 'ask', B('Приеми', () => api.friendAccept(f.id), 'gold'), B('Откажи', () => api.friendDrop(f.id)))),
    ...[...s.friends].sort((a, b) => rank(a) - rank(b)).map((f) => row(f.name, [f.hero && `играе с ${f.hero.name}, ниво ${f.hero.level}`, f.host && 'пуснал е свят'].filter(Boolean).join(' · ') || (f.on ? 'онлайн' : 'не е на линия'), f.host ? 'host' : f.on ? 'on' : 'off', ...(f.host && !$('home').hidden ? [B('Влез', async () => { if (await run(`Свързвам те с ${f.name}…`, () => api.joinFriend(f.id))) refresh(); }, 'gold')] : []), drop(f, 'Махни'))),
    ...s.sent.map((f) => row(f.name, 'още не е приел поканата', 'off', drop(f, 'Откажи поканата'))));
  $('friendsText').textContent = s.state === 'connecting' ? 'Свързвам се със списъка…' : s.why || s.note || (s.friends.length || s.sent.length || s.asks.length ? '' : 'Натисни „Покани приятел“ и му прати линка. Щом натисне „Приеми“, ще се виждате тук.');
}
api.onFriends(showFriends);
$('friendLink').onclick = async () => { if (await run('', () => api.friendLink())) copied(); };
/** Потвърждението е на самия бутон, където човекът гледа, и в ярка лента точно под него. */
let copiedAt = 0;
function copied() { const b = $('friendLink'), n = $('friendCopied'); clearTimeout(copiedAt); b.classList.add('ok'); b.textContent = '✓ Линкът е копиран'; n.hidden = false; n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop'); copiedAt = setTimeout(() => { b.classList.remove('ok'); b.textContent = 'Покани приятел'; n.hidden = true; }, 12000); }
$('friendForm').onsubmit = async (e) => { e.preventDefault(); const name = $('friendName').value.trim(); if (!name) return; const r = await run('', () => api.friendAdd(name)); if (r) { $('friendName').value = ''; $('friendsText').textContent = r.what === 'friend' ? (r.name ? `Вече сте приятели с ${r.name}.` : 'Вече сте приятели.') : 'Поканата е пратена.'; } };
let joining = false; // „Нов акаунт“
function signMode(on) {
  joining = on; $('tabIn').setAttribute('aria-pressed', String(!on)); $('tabNew').setAttribute('aria-pressed', String(on)); $('signGo').textContent = on ? 'Създай акаунт' : 'Влез'; $('accPass').autocomplete = on ? 'new-password' : 'current-password'; fail('');
  $('signNote').textContent = on ? 'С този акаунт влизаш навсякъде: сам, в свой свят и при приятели. Запомни паролата си: няма как да се възстанови.' : 'Името и паролата са същите, с които влизаше досега в своя свят.';
}
function showSign(i) { show('signin'); $('keepRow').hidden = !i.canKeep; if (!$('accUser').value) $('accUser').value = i.lastUser; signMode(!i.known); ($('accUser').value ? $('accPass') : $('accUser')).focus(); }
$('tabIn').onclick = () => signMode(false); $('tabNew').onclick = () => signMode(true);
$('signForm').onsubmit = async (e) => { e.preventDefault(); const r = await run('Влизаш…', () => api.login({ mode: joining ? 'register' : 'login', user: $('accUser').value, pass: $('accPass').value, keep: $('accKeep').checked })); if (!r) return $('accPass').select(); $('accPass').value = ''; show('home'); refresh(); };
$('logout').onclick = async () => { if (await run('', api.logout)) refresh(); };
const tellOfficial = async () => { const r = await api.official(); $('officialText').textContent = r.ok && r.on ? 'Пуснат е. Един общ свят за всички, героите се пазят на сървъра.' : 'В момента не е пуснат. Героите там се пазят на сървъра и те чакат.'; $('official').classList.toggle('off', !(r.ok && r.on)); };
$('official').onclick = async () => { if (!(await run('Търся официалния свят…', api.joinOfficial))) tellOfficial(); };
tellOfficial(); setInterval(() => { if (!document.hidden && !$('home').hidden) tellOfficial(); }, 60e3);
$('solo').onclick = () => run('Светът се събужда…', api.solo);
$('hostOpen').onclick = () => { show('hostSetup'); $('port').focus(); };
$('joinOpen').onclick = () => { show('join'); $('address').focus(); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => show('home');
$('joinForm').onsubmit = (e) => { e.preventDefault(); join($('address').value); };
$('paste').onclick = async () => { const r = await run('', api.paste); if (r?.text) $('address').value = (/(https?:\/\/)?[\w-]+\.trycloudflare\.com/i.exec(r.text)?.[0] || r.text.trim()).slice(0, 200); };
$('hostForm').onsubmit = async (e) => { e.preventDefault(); const r = await run('Пускам сървъра…', () => api.host($('port').value)); if (r) showHosting(r.hosting); };
$('enter').onclick = () => run('Влизаш…', api.enterHosted);
$('stop').onclick = async () => { if (await run('Записвам и спирам…', api.stopHost)) show('home'); };
$('saves').onclick = () => run('', api.openSaves);
$('copyLink').onclick = async () => { if (await run('', () => api.copy($('link').textContent))) { $('copyLink').textContent = 'Копирано'; setTimeout(() => { $('copyLink').textContent = 'Копирай линка'; }, 1500); } };
$('retryLink').onclick = () => run('', api.retryLink);
function showUpdate(s) {
  const st = s?.state, bar = $('updateBar');
  $('update').hidden = !s || st === 'none'; $('updateGo').hidden = !['found', 'failed', 'offer'].includes(st); if ($('update').hidden) return;
  $('updateGo').textContent = st === 'failed' ? 'Опитай пак' : 'Обнови'; bar.hidden = st !== 'loading'; bar.value = s.percent || 0;
  const load = `${s.percent || 0}%${s.mb ? ` от ${s.mb} MB` : ''}`;
  $('updateText').textContent = (s.quick ? {
    offer: `Има нова версия ${s.version}. Натисни „Обнови“ тук или в играта и играй спокойно.`,
    loading: s.again ? `Свалям версия ${s.version}: ${load}. ${s.why || 'Връзката прекъсна за момент.'} Продължавам сам оттам, докъдето стигнах.` : `Свалям версия ${s.version}: ${load}. Можеш да играеш през това време.`, waiting: `Версия ${s.version} е свалена. Натисни „Презареди“ в играта. Включва се и сама, щом излезеш и спреш сървъра.`,
    done: `Играта е обновена до версия ${s.version}.`, failed: `Обновяването прекъсна. ${s.why || ''} Играта работи със сегашната версия.`,
  } : {
    found: `Има голямо обновяване до версия ${s.version}. Героите ти се запазват.`, loading: `Тегля новата версия… ${load}`,
    ready: 'Инсталирам: около минута. Иконата няма да работи, докато не свърши. Играта ще се пусне сама.', failed: 'Обновяването не стана. Провери интернета си и опитай пак.',
  })[st] || '';
  if (st === 'done') api.info().then((i) => { if (i.ok) showNews(i.news); });
  if (st === 'done') $('version').textContent = `Версия ${s.version}`;
}
// Какво е ново: само се показва веднъж след обновяване, после е от бутона долу.
function showNews(n) {
  $('newsOpen').hidden = !n?.list?.length; if ($('newsOpen').hidden) return;
  const el = (t, text, cls) => { const e = document.createElement(t); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  $('newsList').replaceChildren(...n.list.flatMap((x) => [el('h3', `Версия ${x.v}`), ...n.kinds.filter(([k]) => x[k]).flatMap(([k, t]) => { const ul = el('ul'); ul.append(...x[k].map((s) => el('li', s[0]))); return [el('h4', t, k), ul]; })]));
  $('news').onclose = () => api.newsSeen(n.list[0].v);
  if (n.fresh && !$('news').open) $('news').showModal();
}
$('newsOpen').onclick = () => $('news').showModal(); $('newsClose').onclick = () => $('news').close();
// Докладите са само за собственика: при играчите разделът не се вижда. Стои скрит; Ctrl+Shift+F2 го отваря.
let owner = false;
addEventListener('keydown', async (e) => { if (e.code !== 'F2' || !e.ctrlKey || !e.shiftKey || e.repeat) return; e.preventDefault(); owner = !owner; const r = await api.reports(); if (r.ok) showReports(r); if (owner) $('reports').scrollIntoView({ block: 'end' }); });
function showReports(s) {
  if (!s) return; const n = s.pending; $('reports').hidden = !owner;
  $('repCount').textContent = n === 1 ? 'Доклади: 1 чака' : `Доклади: ${n} чакат`; $('repRun').hidden = !(s.connected || s.receiver) || !n; $('repRun').disabled = s.working; $('repOff').hidden = !s.connected;
  $('repSetup').textContent = s.connected ? 'Смени ключа' : 'Свържи с GitHub'; if (s.repo && !$('repRepo').value) $('repRepo').value = s.repo;
  const link = s.connected ? `Свързано с ${s.repo}.${s.saved ? '' : ' Този компютър не може да пази ключа шифрован, затова той не е записан: след затваряне на приложението го въведи пак.'}` : s.receiver ? 'Докладите от F2 отиват сами при създателя на играта, ключ не е нужен.' : 'Когато играч натисне F2, докладът идва в папката на този компютър.';
  $('repText').textContent = [s.working && n ? 'Качвам…' : s.error, link].filter(Boolean).join(' ');
}
const showForm = (on) => { $('repForm').hidden = !on; $('repSetup').setAttribute('aria-expanded', String(on)); if (on) $($('repRepo').value ? 'repKey' : 'repRepo').focus(); else $('repKey').value = ''; };
$('repOpen').onclick = () => run('', api.reportsOpen);
$('repSetup').onclick = () => showForm($('repForm').hidden);
$('repNew').onclick = () => window.open('https://github.com/settings/personal-access-tokens/new'); // отваря се в браузъра
$('repRun').onclick = async () => showReports(await run('', api.reportsRun));
$('repOff').onclick = async () => { const r = await run('', api.reportsDisconnect); if (r) { showForm(false); showReports(r); } };
$('repForm').onsubmit = async (e) => { e.preventDefault(); const key = $('repKey').value; $('repKey').value = ''; const r = await run('Проверявам хранилището…', () => api.reportsConnect($('repRepo').value, key)); if (r) { showForm(false); showReports(r); } };
// Папката на играта: само за инсталираната на Windows
api.place().then((p) => { $('placeOpen').hidden = !p.ok || !p.movable; $('placeDir').textContent = p.dir || ''; });
$('placeOpen').onclick = () => $('place').showModal(); $('placeClose').onclick = () => $('place').close();
$('placeGo').onclick = async () => {
  const say = (t) => { $('placeText').textContent = t; }; $('placeGo').disabled = true; say('');
  const r = await api.movePlace(); $('placeBar').hidden = true; $('placeGo').disabled = !!r.to;
  say(!r.ok ? r.error : r.canceled ? '' : `Премествам в ${r.to}. Играта ще се затвори и ще се пусне сама след около минута.`);
};
api.onMove((p) => { $('placeBar').hidden = false; $('placeBar').value = p; $('placeText').textContent = `Свалям играта: ${p}%`; });
api.onReports(showReports);
$('updateGo').onclick = () => run('', api.update);
api.onUpdate(showUpdate);
api.onLink(showLink);
api.onServerDied((msg) => { show('home'); fail(msg); });
refresh();
