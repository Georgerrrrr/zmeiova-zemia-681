// Лентата на пробната версия върху играта: надпис, „Следващ ден“ и „Започни отначало“. Изпълнява се в страницата; към приложението говори с кратка смяна на адреса.
const TEXT = {
  bg: { mark: '681 ПРОБА', day: 'Ден {n}', next: 'Следващ ден', egg: 'Бутонът „Следващ ден“ идва, когато змейчето се излюпи.', care: 'Погали змейчето, за да се брои и този ден.', pet: 'погали змейчето', cared: 'Денят е отбелязан. Натисни „Следващ ден“.', again: 'Започни отначало', sure: 'Да изтрия ли всичко?', wait: 'Минава една нощ…', clear: 'Започваме отначало…' },
  en: { mark: '681 TEST', day: 'Day {n}', next: 'Next day', egg: 'The “Next day” button comes once the little dragon hatches.', care: 'Pet the little dragon so that this day counts too.', pet: 'pet the little dragon', cared: 'This day is counted. Press “Next day”.', again: 'Start over', sure: 'Erase everything?', wait: 'A night goes by…', clear: 'Starting over…' },
};
function lenta(TEXT, days) {
  if (document.getElementById('proba')) return;
  const lang = () => TEXT[document.documentElement.lang === 'en' ? 'en' : 'bg'];
  const el = (tag, css, id) => { const e = document.createElement(tag); e.style.cssText = css; if (id) e.id = id; return e; };
  const btn = 'font:600 13px/1 inherit;color:#2a1405;background:#f0b254;border:0;border-radius:6px;padding:6px 9px;cursor:pointer;';
  const box = el('div', 'position:fixed;left:50%;top:0;transform:translateX(-50%);z-index:2147483000;display:flex;gap:9px;align-items:center;padding:3px 6px 3px 10px;border-radius:0 0 10px 10px;background:rgba(24,12,6,.88);color:#f6e6c8;font:13px/1.2 "Segoe UI",sans-serif;white-space:nowrap;pointer-events:auto', 'proba');
  const mark = el('b', 'color:#ffb648;letter-spacing:.04em'), day = el('span', ''), next = el('button', btn, 'probaDen'), again = el('button', btn + 'background:#5b3a26;color:#f6e6c8;', 'probaOtnachalo'); next.type = again.type = 'button';
  box.append(mark, day, next, again); document.body.append(box);
  let sure = 0, gone = false;
  const tell = (what, text) => { gone = true; const veil = el('div', 'position:fixed;inset:0;z-index:2147483001;display:grid;place-items:center;background:#0d0b0a;color:#f6e6c8;font:600 26px "Segoe UI",sans-serif', 'probaVeil'); veil.textContent = text; document.body.append(veil); const old = location.pathname + location.search + location.hash; history.replaceState(history.state, '', '#proba=' + what); setTimeout(() => history.replaceState(history.state, '', old)); };
  const paint = () => {
    const L = lang(), z = window.__game?.state?.phase === 'game' && window.__game.state.me?.zmeyche;
    mark.textContent = L.mark; day.textContent = L.day.replace('{n}', days + 1) + (z && !z.cared ? ' · ' + L.pet : ''); next.textContent = L.next; next.hidden = !z; next.style.display = z ? '' : 'none'; box.title = !z ? L.egg : z.cared ? L.cared : L.care; again.textContent = sure > Date.now() ? L.sure : L.again;
  };
  // играта не бива да вижда нито натиснатото копче, нито фокуса върху него
  for (const t of ['pointerdown', 'mousedown', 'mouseup', 'pointerup', 'wheel', 'contextmenu']) box.addEventListener(t, (e) => e.stopPropagation());
  next.onclick = () => { next.blur(); if (!gone) tell('den', lang().wait); };
  again.onclick = () => { again.blur(); if (gone) return; if (sure > Date.now()) return tell('otnachalo', lang().clear); sure = Date.now() + 5000; paint(); };
  paint(); setInterval(paint, 500);
}
export const giveLenta = (days) => `(${lenta})(${JSON.stringify(TEXT)},${Number(days) | 0});0`;
