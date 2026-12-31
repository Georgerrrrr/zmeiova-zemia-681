// Змейчето в сцената на излюпването. Сцената познава само този договор, затова обликът се сменя тук, без да се пипа тя:
//   makeBaby(tint, low) → { mesh, tall, unit, cap, pose(s, dt), crown(out), dispose() }
// tall: височина на изправено змейче в метри (по нея се нагласят камерата, яйцето и черупката); crown: темето в координатите на mesh; cap: моделът сам си носи черупката.
// s: { sleep, sit, joy, open, blink, lookP, tilt, shake } 0..1 и ъгли.
import * as THREE from 'three';
import { makeSkinned } from './models-rig.js';
import { petState, TINTS, ZK } from './models-zmeyche.js';
import { gotovo, loadGotovo, gotovoGeo, gotovoMaterial, gotovoPose, texReady } from './models-zmeyche-gotovo.js';

/** Цветовете на сиянието през пукнатините: [люспа, жар]. */
export const babyGlow = (tint) => (tint === 5 ? ['#bfe8ff', '#f4fbff'] : [TINTS[tint].c, TINTS[tint].a]);
/** Преди сцената: моделът и текстурите му се качват, докато играчът още чака до огъня. */
export const warmBaby = (low, half) => { loadGotovo().then((g) => { if (!g) return; gotovoGeo(low ? 1 : 0); texReady(low ? 1 : 0, half); }); };
export function makeBaby(tint, low, half = false) {
  const root = new THREE.Group(), st = petState(0.4), lod = low ? 1 : 0; let h = null; loadGotovo();
  /** Ако файлът закъснее, змейчето се появява в сцената, щом дойде. */
  const ready = () => { if (h || !gotovo.ready) return !!h; const g = gotovoGeo(lod); g.setDrawRange(0, Infinity); h = makeSkinned(g, gotovo.def, gotovoMaterial(tint, lod, false, half), 3, 0.8); h.mesh.castShadow = h.mesh.receiveShadow = true; root.add(h.mesh); return true; }; ready();
  return {
    mesh: root, tall: ZK * 1.8, unit: ZK, cap: true,
    pose(s, dt) {
      if (!ready()) return; const B = gotovo.def.ix;
      Object.assign(st, { sleep: s.sleep, sit: s.sit, joy: s.joy, open: s.open, tilt: s.tilt, lookP: s.lookP, lookY: 0, gy: 0, gp: 0, look: 9 }); if (s.blink > 0) st.blinkT = Math.max(st.blinkT || 0, s.blink); else if (s.awake) st.blinkT = Math.max(st.blinkT, 0.4);
      gotovoPose(h.pose, st, dt); if (s.shake > 0) h.pose.addE(B.head, 0, 0.34 * Math.sin(st.t * 34) * s.shake, 0.1 * Math.sin(st.t * 34 + 1) * s.shake); h.pose.solve(); h.flush();
    },
    crown(v) { return h ? h.pose.point(gotovo.def.ix.head, 0.03, 0.40, 0.06, v).multiplyScalar(ZK) : v.set(0, 0.4, 0); },
    dispose() { h?.dispose(); },
  };
}
