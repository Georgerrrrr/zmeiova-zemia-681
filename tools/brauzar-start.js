// Началото в браузъра: тегли каквото трябва за старт и показва докъде е, после пуска играта. Слага се от tools/build-brauzar.mjs.
const TEXT = { bg: ['Зареждане {p}% · {a} от {b} MB', 'Земята се пробужда…', 'Връзката прекъсна. Опитвам пак…', 'Не се зарежда. Провери интернета и презареди страницата.'], en: ['Loading {p}% · {a} of {b} MB', 'The land is waking…', 'Connection lost. Trying again…', 'It does not load. Check your internet and reload the page.'] };
function ezik() { // езикът идва от поканата, после от браузъра; избраното в играта остава
  const KEY = 'z681.settings', ask = /[?&]lang=(bg|en)\b/.exec(location.search)?.[1]; let s = {}; try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { /* без памет */ }
  const l = ask || s.lang || (/^bg\b/i.test(navigator.language) ? 'bg' : 'en');
  if (s.lang !== l) try { localStorage.setItem(KEY, JSON.stringify({ ...s, lang: l })); } catch { /* без памет играта е на български */ }
  document.documentElement.lang = l; document.title = l === 'en' ? '681: Land of Dragons' : '681: Земя на змейове'; return TEXT[l];
}
async function zaredi(files, main) {
  const T = ezik(), text = document.getElementById('boot-text'), bar = document.querySelector('#boot i'), all = files.reduce((n, f) => n + f[1], 0), wire = files.reduce((n, f) => n + f[2], 0), /* толкова идват по мрежата, свити */ mb = (n) => (n / 1e6).toFixed(1); let got = 0, shown = -1;
  bar.classList.add('live'); bar.setAttribute('role', 'progressbar');
  const num = (n) => T === TEXT.bg ? n.replace('.', ',') : n, paint = () => { const p = Math.min(100, Math.floor(got / all * 100)); if (p === shown) return; shown = p; bar.style.setProperty('--p', p + '%'); bar.setAttribute('aria-valuenow', p); text.textContent = T[0].replace('{p}', p).replace('{a}', num(mb(Math.min(got / all, 1) * wire))).replace('{b}', num(mb(wire))); };
  async function one([url]) {
    for (let n = 0; ; n++) {
      let mine = 0; try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); const s = r.body.getReader(); for (;;) { const { done, value } = await s.read(); if (done) return; mine += value.length; got += value.length; paint(); } }
      catch (e) { got -= mine; if (n >= 4) throw e; text.textContent = T[2]; shown = -1; await new Promise((k) => setTimeout(k, 1500 * (n + 1))); }
    }
  }
  paint();
  try { const wait = [...files]; await Promise.all(Array.from({ length: 6 }, async () => { while (wait.length) await one(wait.shift()); })); text.textContent = T[1]; bar.classList.remove('live'); await import(new URL(main, document.baseURI).href); } catch (e) { console.error(e); text.textContent = T[3]; }
}
