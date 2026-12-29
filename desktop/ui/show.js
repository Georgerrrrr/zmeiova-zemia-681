// Гледките зад началния екран (gledki/spisak.js) и екранът, докато светът се събужда (predania.js). Всичко спира, щом прозорецът не се вижда.
(() => {
  const $ = (id) => document.getElementById(id), still = matchMedia('(prefers-reduced-motion:reduce)'), say = (o) => (document.documentElement.dataset.lang === 'en' ? o.en : o.bg), EVERY = 9000;
  const imgs = [...document.querySelectorAll('#gledki img')], dots = $('dots'); let list = [], at = -1, front = 0, timer = 0, waking = false, hold = false, turn = 0;
  const load = async (s) => { const i = new Image(); i.src = 'gledki/' + s.file; await i.decode(); return i.src; };
  /** Сменя снимката: новата се зарежда напълно и чак тогава прелива. Липсва ли, отпада от списъка. */
  async function show(k) {
    const my = ++turn; clearTimeout(timer);
    while (list.length) {
      k = (k + list.length) % list.length; const s = list[k];
      try { const src = await load(s); if (my !== turn) return; imgs[front ^= 1].src = src; imgs[front].classList.add('on'); imgs[front ^ 1].classList.remove('on'); } catch { if (my !== turn) return; list = list.filter((x) => x !== s); draw(); continue; }
      at = k; document.body.dataset.slide = s.file; $('slideText').textContent = say(s); const r = dots.querySelectorAll('input')[k]; if (r) r.checked = true;
      try { localStorage.setItem('gledka', s.file); } catch { /* без памет: започва от първата */ }
      if (list.length > 1) load(list[(k + 1) % list.length]).catch(() => {}); plan(); return;
    }
  }
  function draw() {
    $('slides').hidden = !list.length; dots.hidden = list.length < 2;
    dots.replaceChildren(dots.firstElementChild, ...list.map((s, k) => { const l = document.createElement('label'), r = document.createElement('input'), i = document.createElement('i'); r.type = 'radio'; r.name = 'gledka'; r.setAttribute('aria-label', say(s)); l.title = say(s); r.onchange = () => show(k); l.append(r, i); return l; }));
  }
  const plan = () => { clearTimeout(timer); if (!waking && !hold && !document.hidden && !still.matches && list.length > 1) timer = setTimeout(() => show(at + 1), EVERY); };
  for (const [on, off, v] of [['pointerenter', 'pointerleave'], ['focusin', 'focusout']]) { $('slides').addEventListener(on, () => { hold = true; plan(); }); $('slides').addEventListener(off, () => { hold = false; plan(); }); }
  document.addEventListener('visibilitychange', plan); still.addEventListener('change', plan);
  list = [...(window.GLEDKI || [])]; draw(); let last = ''; try { last = localStorage.getItem('gledka'); } catch { /* няма */ } show(list.findIndex((s) => s.file === last) + 1); // всяко пускане започва от следващата

  // Светът се събужда
  const TIP = 5500, SLOW = 20000; let tipTimer = 0, slowTimer = 0, tip = Math.floor(Math.random() * 99), stages = [];
  const en = () => document.documentElement.dataset.lang === 'en';
  for (let n = 0; n < 16; n++) { const i = document.createElement('i'); i.style.left = `${(n * 61) % 100}%`; i.style.animationDelay = `${-((n * 37) % 120) / 10}s`; i.style.animationDuration = `${10 + (n * 7) % 8}s`; $('sparks').append(i); }
  function nextTip() { const P = window.PREDANIA; $('wakeTip').textContent = P[tip++ % P.length][en() ? 1 : 0]; $('wakeTip').classList.remove('off'); tipTimer = setTimeout(() => { $('wakeTip').classList.add('off'); tipTimer = setTimeout(nextTip, still.matches ? 0 : 500); }, TIP - 500); }
  window.wake = {
    /** text: заглавието; names: трите истински етапа (сървър, свят, вход); slow: какво да пише, ако се бави. */
    on(text, names, slow) { waking = true; stages = names; plan(); document.body.classList.add('waking'); $('app').inert = true; $('wake').hidden = false; $('wakeText').textContent = text; $('wakeSlow').textContent = ''; this.stage(1); clearTimeout(tipTimer); nextTip(); clearTimeout(slowTimer); slowTimer = setTimeout(() => { $('wakeSlow').textContent = slow; }, SLOW); },
    stage(n) { if (!waking) return; $('wakeStage').textContent = stages[n - 1] || ''; document.querySelectorAll('.arc').forEach((a, k) => a.classList.toggle('on', k < n - 1)); },
    off() { waking = false; clearTimeout(tipTimer); clearTimeout(slowTimer); document.body.classList.remove('waking'); $('app').inert = false; $('wake').hidden = true; plan(); },
    lang(l) { if (l === document.documentElement.dataset.lang) return; document.documentElement.dataset.lang = l; const s = list[at]; if (s) $('slideText').textContent = say(s); dots.querySelectorAll('label').forEach((x, k) => { x.title = say(list[k]); x.firstChild.setAttribute('aria-label', say(list[k])); }); },
  };
})();
