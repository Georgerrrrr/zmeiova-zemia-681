// Бойни сигнали, които траят или зависят от състоянието: опасност (телеграф) и колесница. Собственик: audio-bard.

/** Най-малка пауза между еднакви сигнали (сек); важи и за ui(). */
export const SIG_GAP = { combat_on: 8, combat_off: 8, no_res: 0.7, no_res_rage: 0.7, no_res_mana: 0.7, no_res_energy: 0.7, no_res_focus: 0.7, out_of_range: 0.7, not_ready: 0.3, interrupt: 0.18, swing_on: 0.4, swing_off: 0.4, dot_tick: 0.32, hot_tick: 0.8, telegraph: 0.15, quest_accept: 0.5, quest_complete: 1.2, level: 3, cast_home: 1 };
/** Отказите: вместо общия „error“, не заедно с него. */
export const REFUSE = /^(no_res|out_of_range|not_ready)/;

/** Примка с плавно тръгване и спиране. Един източник; повторно викане само мести силата и темпото. */
export function looper({ ctx, bank, name, out }) {
  let h = null, want = 0, rate = 1, loading = false;
  const off = (f) => { if (!h) return; const n = ctx.currentTime, x = h; h = null; x.g.gain.cancelScheduledValues(n); x.g.gain.setTargetAtTime(0, n, f / 3); x.s.onended = () => { x.s.disconnect(); x.p.disconnect(); x.g.disconnect(); }; x.s.stop(n + f * 1.7); };
  const begin = (b) => {
    loading = false; if (!b || h || !want) return; const n = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = b; s.loop = true; s.playbackRate.value = rate; g.gain.value = 0; s.connect(p).connect(g).connect(out); s.start(n); h = { s, g, p };
  };
  return {
    get on() { return !!h; },
    set(gain, r = 1, pan = 0, tc = 0.2) {
      want = gain; rate = r; if (!h) { const b = bank.peek(name, 0); if (b) begin(b); else if (!loading) { loading = true; bank.get(name, 0).then((x) => { begin(x); h?.g.gain.setTargetAtTime(want, ctx.currentTime, tc); }); } }
      if (h) { const n = ctx.currentTime; h.g.gain.setTargetAtTime(gain, n, tc); h.s.playbackRate.setTargetAtTime(r, n, tc); h.p.pan.setTargetAtTime(pan, n, 0.15); }
    },
    stop(f = 0.1) { want = 0; off(f); },
  };
}

export function createSignals({ ctx, bank, dry, sfx, L, spatial, getState }) {
  const warn = looper({ ctx, bank, name: 'danger', out: dry }), cart = looper({ ctx, bank, name: 'chariot', out: sfx });
  let dead = 0, hit = 0, px = 0, pz = 0, pt = 0, who = null, v = 0;
  const pace = (s) => (s < 0.9 ? 1.25 : s < 1.8 ? 1.12 : 1);
  return {
    /** Играчът стои в чужд телеграф. left = мс до удара: пулсът се сгъстява. Спира сам, ако никой не го спре. */
    danger(on, left) {
      if (!on) { dead = 0; warn.stop(0.05); return; }
      const known = Number.isFinite(left), s = known ? Math.max(0, left / 1000) : 8; dead = ctx.currentTime + Math.min(8, s + 0.25); hit = known ? ctx.currentTime + s : 0;
      warn.set(1, pace(s), 0, 0.012);
    },
    /** Вози ли се някой наблизо: една примка за най-близката колесница, своята с предимство. */
    tick(quiet) {
      const t = ctx.currentTime; if (dead && t > dead) { dead = 0; warn.stop(0.05); } else if (dead && hit && warn.on) warn.set(1, pace(hit - t), 0, 0.012); if (quiet && warn.on) { dead = 0; warn.stop(0.05); }
      const S = getState(); let id = null, x = 0, y = 0, z = 0;
      if (!quiet && S?.me) {
        if (S.me.ride && !S.me.dead) { id = S.me.id ?? 0; x = L.x; y = L.y; z = L.z; }
        else { let m = 55; for (const e of S.ents?.values?.() || []) if (e.ride && !e.dead) { const d = Math.hypot(e.x - L.x, e.z - L.z); if (d < m) { m = d; id = e.id; x = e.x; y = e.y; z = e.z; } } }
      }
      if (id == null) { if (cart.on || who != null) cart.stop(0.5); who = null; return; }
      const dt = Math.max(0.05, t - pt), own = id === S.me.id, now = who === id ? Math.hypot(x - px, z - pz) / dt : 0; v = who === id ? v + (Math.min(40, now) - v) * 0.5 : now; who = id; px = x; pz = z; pt = t;
      const k = Math.min(1, v / 14), sp = own ? { g: 1, pan: 0 } : spatial({ x, y, z }, 13);
      cart.set(k < 0.04 ? 0 : (own ? 0.8 : 1) * sp.g * (0.35 + 0.65 * k), 0.62 + 0.5 * Math.min(1, v / 36), sp.pan, 0.2);
    },
    riding: () => !!getState()?.me?.ride,
    info: () => ({ danger: warn.on, chariot: cart.on, speed: +v.toFixed(1) }),
  };
}
