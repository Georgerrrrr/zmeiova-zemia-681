// Змейчето в сцената на излюпването. Сцената познава само този договор, затова обликът се сменя тук, без да се пипа тя:
//   makeBaby(tint, low) → { mesh, tall, unit, cap, pose(s, dt), crown(out), dispose() }
// tall: височина на изправено змейче в метри (по нея се нагласят камерата, яйцето и черупката); crown: темето в координатите на mesh (за парчето черупка); cap: моделът сам си носи черупката.
// s: { sleep, sit, joy, open, blink, lookP, tilt, shake } 0..1 и ъгли; всеки модел ги превежда на своите кости.
import { bodyMaterial } from './models-mat.js';
import { makeSkinned } from './models-rig.js';
import { buildZmeyche, zmeycheDef, zmeychePose, petState, TINTS, HEAD, ZK } from './models-zmeyche.js';
import { buildZmeycheHD, zmeycheMaterial, warmZmeyche } from './models-zmeyche-hd.js';
import { gotovo, loadGotovo, gotovoGeo, gotovoMaterial, gotovoPose, texReady } from './models-zmeyche-gotovo.js';

/** Цветовете на сиянието през пукнатините: [люспа, жар]. */
export const babyGlow = (tint) => (tint === 5 ? ['#bfe8ff', '#f4fbff'] : [TINTS[tint].c, TINTS[tint].a]);
/** Преди сцената: моделът и текстурите му се качват, докато играчът още чака до огъня. */
export const warmBaby = (low, half) => { loadGotovo().then((g) => { if (!g) return low || warmZmeyche(); gotovoGeo(low ? 1 : 0); texReady(low ? 1 : 0, half); }); };
export function makeBaby(tint, low, half = false) {
  const cap = gotovo.ready, g = cap ? gotovoGeo(low ? 1 : 0) : low ? buildZmeyche(tint, 0.6).build() : buildZmeycheHD(tint), def = cap ? gotovo.def : zmeycheDef, h = makeSkinned(g, def, cap ? gotovoMaterial(tint, low ? 1 : 0, false, half) : low ? bodyMaterial : zmeycheMaterial(tint), 3, 0.8), st = petState(0.4), B = def.ix; if (cap) g.setDrawRange(0, Infinity); const act = cap ? gotovoPose : zmeychePose; h.mesh.castShadow = h.mesh.receiveShadow = true;
  return {
    mesh: h.mesh, tall: ZK * 1.8, unit: ZK, cap,
    pose(s, dt) {
      Object.assign(st, { sleep: s.sleep, sit: s.sit, joy: s.joy, open: s.open, tilt: s.tilt, lookP: s.lookP, lookY: 0, gy: 0, gp: 0, look: 9 }); if (s.blink > 0) st.blinkT = Math.max(st.blinkT || 0, s.blink); else if (s.awake) st.blinkT = Math.max(st.blinkT, 0.4);
      act(h.pose, st, dt); if (s.shake > 0) h.pose.addE(B.head, 0, 0.34 * Math.sin(st.t * 34) * s.shake, 0.1 * Math.sin(st.t * 34 + 1) * s.shake); h.pose.solve(); h.flush();
    },
    crown(v) { return h.pose.point(B.head, 0.03, 0.40, 0.06, v).multiplyScalar(ZK); },
    dispose() { h.dispose(); if (!cap) g.dispose(); },
  };
}
