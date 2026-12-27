/** Къде стои оръжието, когато не е в ръка, и ножниците по колана. Матрицата е в осите на костта: +z е накъде сочи острието. */
import * as THREE from 'three';
import { L } from './models-mat.js';

const place = (p, ax, up) => { const Z = new THREE.Vector3(...ax).normalize(), Y = new THREE.Vector3(...up); Y.addScaledVector(Z, -Y.dot(Z)).normalize(); const X = new THREE.Vector3().crossVectors(Y, Z); return new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...p); };
/** място → [кост (0 таз, 2 гърди), матрица] */
export const HOME = { blade: [2, place([-0.17, 0.17, -0.175], [0.60, -0.80, 0.02], [0.8, 0.6, 0])], big: [2, place([0.10, -0.12, -0.185], [-0.42, 0.90, 0.03], [0.9, 0.4, 0])], staff: [2, place([-0.02, -0.02, -0.185], [-0.42, 0.90, 0.02], [0.9, 0.4, 0])], bow: [2, place([0.02, 0.0, -0.165], [0.55, 0.83, 0.02], [0.83, -0.55, 0])], shield: [2, place([0, 0.0, -0.13], [0, 1, 0.05], [0, 0.05, -1])],
  belt: [0, place([-0.175, 0.02, 0.045], [-0.05, -0.90, -0.42], [0, -0.4, 0.9])], beltL: [0, place([0.175, 0.02, 0.045], [0.05, -0.90, -0.42], [0, -0.4, 0.9])],
  hipL: [0, place([0.205, 0.045, 0.13], [0.10, -0.70, -0.70], [0, 0.7, -0.7])], hipR: [0, place([-0.205, 0.045, 0.13], [-0.10, -0.70, -0.70], [0, 0.7, -0.7])] };
/** left: оръжието е в лявата ръка и отива от другата страна. */
export function homeOf(w, left) {
  if (!w) return null; const k = w.kind;
  if (k === 'sword' && !w.big) return left ? 'hipR' : 'hipL';
  return k === 'shield' || k === 'bow' ? k : /^(dagger|sickle|hammer|bell|scroll)$/.test(k) ? left ? 'beltL' : 'belt' : k === 'staff' || k === 'spear' ? 'staff' : w.big ? 'big' : left ? 'beltL' : 'blade';
}
/** Ножница за сабя, меч или нож: следва извивката на острието, с метално гърло и връх. */
function scabbard(G, w) {
  if (w.sc === null) return; const dag = w.kind === 'dagger', sc = w.sc, ep = w.ep || '', bend = sc ? sc[0] : dag ? 0 : /asparuh/.test(ep) ? 0.20 : ep || (w.v || 0) % 3 === 1 ? 0 : 0.11, z0 = dag ? 0.07 : 0.10, z1 = sc ? sc[1] : dag ? 0.38 : ep ? 1.0 : 0.91, r = sc ? sc[2] : dag ? 0.030 : ep ? 0.041 : 0.034, q = w.q || 0;
  const at = (t) => [0, bend * t * t, z0 + (z1 - z0) * t], P = Array.from({ length: 9 }, (_, i) => at(i / 8)), metal = q >= 2 ? '#e0b040' : '#a8762c', part = (a, b, k) => { G.tube([at(a), at((a + b) / 2), at(b)], r * k, { n: 9 }); };
  G.push(new THREE.Matrix4().makeScale(0.50, 1, 1)); G.set(ep ? '#5a1622' : ['#4a2c1a', '#3a2418', '#5c2620', '#2c2a3a', '#4a1a2a'][Math.min(4, q)], L.leather, 0.2).tube(P, (t) => r * (1 - 0.32 * t), { n: 9, uv: [1, 5] });
  G.set(metal, L.metal, 0.95); part(0, 0.07, 1.14); part(0.30, 0.34, 1.05); part(0.90, 1.0, 0.86); G.ball(at(1.0), [r * 0.72, r * 0.72, r * 0.6], { n: 8, h: 5 }); G.pop();
}
/** Ножниците за това, което героят носи: стоят на колана и когато оръжието е в ръката. */
export function scabbards(G, a, B, def) {
  const put = (w, left) => { if (!w || w.big || w.kind !== 'sword' && w.kind !== 'dagger') return; const m = HOME[homeOf(w, left)][1]; G.push(def.bind('hips').clone().multiply(m)).bone(B.hips); scabbard(G, w); G.pop(); };
  put(a.weapon, false); put(a.weapon?.dual ? { ...a.weapon, v: (a.weapon.v || 0) + 3 } : a.offhand, true);
}
