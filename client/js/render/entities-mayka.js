// Майката в гнездото: ранената змеица, увита около яйцата, с ромейско копие в крилото (docs/ПЪТЯТ-НА-ЯЙЦЕТО.md, миг 3 и 4).
// Вижда я само играчът, който е на тази стъпка (me.put.k = kopie или take). Тя не е враг: ръмжи, докато я плашиш, и навежда глава, щом извадиш копието.
import * as THREE from 'three';
import { BEASTS } from './models-dragon.js';
import { L } from './models-mat.js';
import { KOPIE } from '../../../shared/nachalo.js';
import { state, bus } from '../core/state.js';
const S = Math.sin, C = Math.cos, R = Math.random, clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const K = 3.1, ZM = BEASTS.zmey, B = ZM.def.ix, HK = 1.32, EYE = [0.0635 * HK, 0.028 * HK, 0.120 * HK], NEST = KOPIE, STEP = new Set(['kopie', 'take']);
const AT = { x: NEST.x - 0.9, y: NEST.y - 1.75, z: NEST.z - 3.3, yaw: Math.PI / 2 }; // тялото е зад гнездото, шията обикаля от изток, опашката от запад

const BONE = L.bone, ER = 0.031 * HK;
/** Окото: златен ирис с нишки; зеницата се чертае отделно, m 0 = тясна цепка (заплаха), 1 = широка и мека (доверие). Центърът гледа към +z. */
export function irisTex() {
  const mk = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; return c; }, base = mk(), c = mk(), x = 128, y = 128; let g = base.getContext('2d'), was = -1; g.fillStyle = '#1a0805'; g.fillRect(0, 0, 512, 256); const r = g.createRadialGradient(x, y, 6, x, y, 74); r.addColorStop(0, '#fff0a0'); r.addColorStop(0.35, '#ffc22e'); r.addColorStop(0.75, '#d8680f'); r.addColorStop(1, '#3a1206'); g.fillStyle = r; g.beginPath(); g.arc(x, y, 74, 0, 7); g.fill();
  for (let i = 0; i < 90; i++) { const a = i * 0.0698 + R() * 0.05, b = 26 + R() * 14, e = 52 + R() * 20; g.strokeStyle = i % 3 ? 'rgba(120,40,0,.35)' : 'rgba(255,240,170,.45)'; g.lineWidth = 1 + R() * 1.6; g.beginPath(); g.moveTo(x + C(a) * b, y + S(a) * b); g.lineTo(x + C(a) * e, y + S(a) * e); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; g = c.getContext('2d');
  t.mood = (m) => { m = Math.round(m * 14) / 14; if (m === was) return; was = m; g.drawImage(base, 0, 0); g.fillStyle = '#050102'; g.beginPath(); g.ellipse(x, y, lerp(10, 40, m), lerp(58, 50, m), 0, 0, 7); g.fill(); g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(x - 20, y - 26, lerp(8, 13, m), 0, 7); g.fill(); if (m > 0.3) { g.beginPath(); g.arc(x + 18, y + 20, 6 * m, 0, 7); g.fill(); } t.needsUpdate = true; }; t.mood(0); return t;
}
/** Люспи за клепача: същият ред като по главата, с тъмен ръб и светъл гръб. */
function scaleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#1c060a'; g.fillRect(0, 0, 256, 256); const n = 4, w = 256 / n;
  for (let r = -1; r <= n * 2; r++) for (let k = -1; k <= n; k++) { const x = (k + (r & 1 ? 1 : 0.5)) * w, y = r * w / 2, q = g.createLinearGradient(0, y - w * 0.3, 0, y + w * 0.62); q.addColorStop(0, '#2c0a10'); q.addColorStop(0.6, '#6a1c26'); q.addColorStop(1, '#8e3034'); g.fillStyle = q; g.strokeStyle = '#1c060a'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - w / 2, y); g.quadraticCurveTo(x - w * 0.46, y + w * 0.5, x, y + w * 0.62); g.quadraticCurveTo(x + w * 0.46, y + w * 0.5, x + w / 2, y); g.closePath(); g.fill(); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Своя копие на върховете, за да се прибират зъбите зад устните: k 0 = оголени, 1 = прибрани. */
export function lips(mesh) {
  const a = mesh.geometry, g = new THREE.BufferGeometry(); for (const n in a.attributes) g.setAttribute(n, n === 'position' ? a.attributes[n].clone() : a.attributes[n]); g.setIndex(a.index); g.boundingSphere = a.boundingSphere; g.boundingBox = a.boundingBox; g.userData = a.userData; mesh.geometry = g; const P = g.attributes.position, L = g.attributes.aMat, I = g.attributes.skinIndex, W = ZM.def.bindW, o = B.h0 * 16, T = [];
  for (let i = 0; i < P.count; i++) { const b = I.getX(i); if (b !== B.h0 && b !== B.j0 || L.getX(i) !== BONE) continue; const y = (P.getY(i) - W[o + 13]) / HK, z = (P.getZ(i) - W[o + 14]) / HK; const gum = b === B.h0 ? -0.034 : -0.058; if (z > 0.09 && (b === B.h0 ? y < gum : y > gum)) T.push(i, P.getY(i), (gum - y) * 0.94 * HK); }
  let was = 0; return { free: () => g.dispose(), set(k) { k = Math.round(k * 24) / 24; if (k === was) return; was = k; for (let q = 0; q < T.length; q += 3) P.setY(T[q], T[q + 1] + T[q + 2] * k); P.needsUpdate = true; } };
}
export function createMayka({ scene, dragon, vfx, ents, self, shake, cry }) {
  let M = null, eyeT = 0, low = false; const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), t4 = new THREE.Matrix4(), eu = new THREE.Euler(), w1 = new THREE.Vector3();
  const lidMat = new THREE.MeshStandardMaterial({ map: scaleTex(), roughness: 0.6 }), lidGeo = new THREE.SphereGeometry(ER * 1.12, 26, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), rimGeo = new THREE.TorusGeometry(ER * 1.12, 0.0034 * HK, 8, 30).rotateX(Math.PI / 2).translate(0, -0.06 * ER, 0), foldGeo = new THREE.TorusGeometry(ER * 1.0, 0.0024 * HK, 6, 30).rotateX(Math.PI / 2).translate(0, ER * 0.54, 0), rimMat = new THREE.MeshStandardMaterial({ color: '#2c0a10', roughness: 0.6 }), ballGeo = new THREE.SphereGeometry(ER, 26, 18), iris = irisTex(), ballMat = new THREE.MeshStandardMaterial({ map: iris, emissiveMap: iris, emissive: '#ffffff', emissiveIntensity: 0.55, roughness: 0.12 }), wood = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.8 }), iron = new THREE.MeshStandardMaterial({ color: '#aab0b4', roughness: 0.35, metalness: 0.7 }), cloth = new THREE.MeshStandardMaterial({ color: '#a02a2a', roughness: 0.9, side: THREE.DoubleSide });
  { const u = lidGeo.attributes.uv, q = lidGeo.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / (ER * 1.2), -q.getZ(i) / (ER * 1.2)); }
  /** Ромейското копие: дръжка, железен връх и червено парче плат. Дължините са в метри. */
  function lance() { const g = new THREE.Group(), a = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 2.5, 8).translate(0, 1.05, 0), wood), b = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 6).rotateX(Math.PI).translate(0, -0.36, 0), iron), c = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.24, 4, 1).translate(0.27, 1.95, 0), cloth); g.add(a, b, c); g.traverse((q) => { q.castShadow = true; }); g.cloth = c; return g; }
  function make() {
    const d = dragon(scene, K); d.m.position.set(AT.x, AT.y, AT.z); d.m.rotation.set(0, AT.yaw, 0); d.m.castShadow = true; const lids = [1, -1].map((s) => { const l = new THREE.Mesh(lidGeo, lidMat); l.matrixAutoUpdate = false; l.frustumCulled = false; l.s = s; l.add(new THREE.Mesh(rimGeo, rimMat), new THREE.Mesh(foldGeo, lidMat)); d.m.add(l); const w = l.low = new THREE.Mesh(lidGeo, lidMat); w.add(new THREE.Mesh(rimGeo, rimMat)); w.matrixAutoUpdate = false; w.frustumCulled = false; d.m.add(w); for (const e of [l, w]) for (const f of e.children) f.frustumCulled = false; const b = l.ball = new THREE.Mesh(ballGeo, ballMat); b.matrixAutoUpdate = false; b.frustumCulled = false; d.m.add(b); return l; }), k = lance(); scene.add(k);
    M = { d, lip: lips(d.m), o: 0, soft: state.me?.put?.k === 'take' ? 1 : 0, lids, k, t: 0, open: 0, wake: 0, free: state.me?.put?.k === 'take' ? 9 : -1, growl: 0, away: -1, br: 0, pull: 0, drop: 0, fall: null }; if (M.free > 0) k.visible = false;
  }
  function drop() { if (!M) return; scene.remove(M.k); M.k.traverse((q) => q.geometry?.dispose()); M.lip.free(); M.d.drop(); M = null; }
  bus.on('ev:put', (e) => { if (!M) return; if (e.w === 'plashi') { M.growl = 1.5; shake(0.35); cry('zmeitsa_mrr'); } if (e.w === 'kopie') { M.free = 0; cry('zmeitsa_mrr'); } if (e.w === 'otlita') M.go = true; });
  bus.on('reset', () => drop());
  function pose(dt, o) {
    const { d } = M, P = d.h.pose, st = d.st, w = o.up; st.t += dt * (o.up > 0.2 ? 1 : 0.55); st.alert = o.open > 0.5; st.flap = o.flap; st.roar = o.roar; P.reset(); ZM.pose(P, st); const c = 1 - w; P.t[1] -= 0.10 * c;
    if (c > 0.01) { // свитото тяло: шията и опашката следват ръба на гнездото
      const near = o.near, br = S(st.brP || 0); const kn = [0.05, 0.10, 0.02, -0.16, -0.12, 0.02];
      for (let i = 0; i < 6; i++) P.setE(B['n0' + i], lerp(kn[i] + 0.16 * (i < 3 ? 1 : -0.8) * (1 - o.open) - 0.10 * o.lift * (i < 3 ? 1 : -1) + near * (i < 3 ? 0.10 : 0.06) + 0.012 * br, 0, w), (-0.27 - near * 0.10) * c, 0);
      P.setE(B.h0, lerp(0.10 + 0.20 * near - 0.10 * o.lift + 0.02 * br, 0.1, w), (0.10 + o.look) * c, 0.05 * S(st.t * 0.5)); P.setE(B.j0, lerp(0.03 + 0.03 * Math.max(0, br), -0.045, o.soft) + o.roar * 0.45, 0, 0);
      for (let i = 0; i < 8; i++) if (B['t' + i] !== undefined) P.setE(B['t' + i], (i < 3 ? 0.03 : -0.01) * c, (0.25 + 0.02 * S(st.t * 0.9 - i * 0.6) * (1 + 2 * o.growl)) * c, 0);
      for (const n of ['uFL', 'uFR', 'uRL', 'uRR']) P.addE(B[n], (n[1] === 'R' ? 0.6 : 0.5) * c, 0, 0); for (const n of ['fFL', 'fFR', 'fRL', 'fRR']) P.addE(B[n], -0.4 * c, 0, 0);
      const hurt = c * (1 - 0.5 * o.eased); P.addE(B.waR, 0, 0.30 * hurt, -0.42 * hurt); P.addE(B.wbR, 0, -0.35 * hurt, 0.30 * hurt + 0.03 * S(st.t * 7) * o.growl); // раненото крило е отпуснато над ръба
    }
    if (w > 0) for (const n of ['uFL', 'uFR', 'uRL', 'uRR']) P.addE(B[n], (n[1] === 'R' ? 1.15 : 0.95) * w, 0, 0); P.solve(); d.h.fx[9] = 0.35 + 1.5 * o.open; d.h.flush();
    for (const l of M.lids) { m4.fromArray(P.w, B.h0 * 16).multiply(t4.makeTranslation(l.s * EYE[0], EYE[1], EYE[2])); l.ball.matrix.copy(m4).multiply(t4.makeRotationFromEuler(eu.set(0.10 - 0.42 * o.soft, l.s * (1.05 - 0.30 * o.open + 0.45 * o.soft), 0, 'YXZ'))); l.matrix.copy(m4).multiply(t4.makeRotationFromEuler(eu.set(Math.PI / 2 - 0.5 - (1.5 + 0.25 * o.soft) * o.open + 0.02 * o.soft * o.open, l.s * 1.05, 0, 'YXZ'))); l.low.matrix.copy(m4).multiply(t4.makeRotationFromEuler(eu.set(Math.PI + 0.62 - 0.22 * o.soft, l.s * 1.05, 0, 'YXZ'))); l.matrixWorldNeedsUpdate = l.low.matrixWorldNeedsUpdate = l.ball.matrixWorldNeedsUpdate = true; }
  }
  const world = (bone, x, y, z, out) => { M.d.h.pose.point(bone, x, y, z, out); return out.multiplyScalar(K).applyEuler(M.d.m.rotation).add(M.d.m.position); };
  function update(dt, cam) {
    const q = state.me?.put, near = Math.hypot(cam.x - NEST.x, cam.z - NEST.z), want = q && STEP.has(q.k) && near < 170 && !state.me?.polet; if (!M) { if (want) make(); else return; } if (!want && M.away < 0) { if (M.free < 0 || near >= 170 || !state.me) return drop(); M.go = true; }
    M.t += dt; M.growl = Math.max(0, M.growl - dt); if (M.free >= 0) M.free += dt; const n = q?.n || 0, me = ents.get(self())?.g.position, hd = me ? Math.hypot(me.x - NEST.x, me.z - NEST.z) : 30;
    const open = M.free >= 0 || M.growl > 0 ? 1 : n ? 1 : 0.10 * Math.max(0, S(M.t * 0.35) * 5 - 4); if (n && !M.wake) { M.wake = 1; eyeT = 0; } eyeT += dt; const od = open > 0.5 ? dt / (M.growl > 0 ? 0.5 : 2.3) : -dt * 0.8; M.o = clamp(M.o + od, open > 0.5 ? 0 : open, 1); M.open = sm(0, 1, M.o); /* бавно, като тежка врата */ const f = M.free, eased = f >= 0 ? sm(0.2, 1.2, f) : 0, bow = f >= 0 ? sm(0.8, 2.3, f) : 0, nudge = f >= 0 ? sm(2.4, 3.0, f) * (1 - sm(3.3, 4.0, f)) : 0; M.soft += (sm(0.7, 2.2, f) * (M.away > 1.5 ? 0 : 1) - M.soft) * (1 - Math.exp(-dt * 5)); M.lip.set(M.soft); iris.mood(M.soft); ballMat.emissiveIntensity = 0.55 - 0.25 * M.soft;
    const G = M.growl > 0 ? Math.min(1, M.growl * 2) : 0, holding = q?.k === 'kopie' && q.h; M.pull += ((holding ? 1 : 0) - M.pull) * (1 - Math.exp(-dt * 2)); let up = 0, flap = 0; if (M.go && M.away < 0 && f > 3.8) { M.away = 0; cry('zmeitsa_rev'); }
    if (M.away >= 0) { const a = M.away += dt; up = sm(0.3, 1.8, a); flap = sm(0.2, 1.0, a); const u = Math.max(0, a - 0.9), p = M.d.m.position; p.set(AT.x + 0.9 * u * u * Math.min(1, u) + (u > 2 ? (u - 2) * 7 : 0), AT.y + 2.1 * u * u * (u < 3 ? 1 : 0) + (u >= 3 ? 18.9 + (u - 3) * 12.6 : 0), AT.z - 1.6 * u * u); M.d.m.rotation.set(-0.35 * sm(0.6, 2, a), AT.yaw + 0.55 * sm(1, 4, a), 0.05 * S(a * 2)); if (a > 0.4 && a < 3 && !low) for (let i = dt * 70 + R(); i >= 1; i--) { const w = R() * 6.28, r = R() * 5; vfx.emit(NEST.x + S(w) * r, NEST.y + 0.2, NEST.z - 2 + C(w) * r, S(w) * 5, 0.6 + R(), C(w) * 5, vfx.SP.smoke, '#b9c4bc', 0.6, 2.6, 1.3, { add: 0, a: 0.28, drag: 1 }); } if (a > 9) return drop(); }
    pose(dt, { open: M.open, up, flap, growl: G, roar: Math.max(G * 0.5, 0.25 * S(clamp(f / 1.1, 0, 1) * Math.PI) * (f >= 0 && f < 1.1 ? 1 : 0)), near: bow * 0.9 + nudge * 0.6, lift: Math.max(G, M.open * 0.55 * (1 - bow)), eased, soft: M.soft, look: -0.12 * M.open + 0.10 * S(M.t * 0.4) * (1 - M.open) });
    // копието стои в крилото, потрепва с дъха ѝ; като го теглиш, излиза; после пада до гнездото
    if (M.k.visible) { if (f < 0) { world(B.wbR, -0.30, 0.02, 0.0, v); M.k.position.copy(v); M.k.position.y += 0.15 + 0.55 * M.pull * (holding ? Math.min(1, (state.serverTime() - q.h) / KOPIE.hold) : 0) + 0.02 * S(M.t * 25) * M.pull; M.k.rotation.set(0.42 + 0.02 * S(M.t * 1.2), 0.3, -0.30); M.fall = null; } else { const F = M.fall ||= { vy: 2.2, x: 0 }; F.vy -= 9.8 * dt; M.k.position.y += F.vy * dt; M.k.position.z += dt * 1.6; M.k.rotation.x += dt * 2.2; if (M.k.position.y < NEST.y - 5) M.k.visible = false; } M.k.cloth.rotation.y = 0.3 * S(M.t * 2.1); }
    // дъхът: топла пара от ноздрите, която разбутва мъглата към играча
    M.br -= dt; if (M.br < 0 && M.away < 0) M.br = M.open > 0.5 ? 2.6 : 3.8; if (M.br > (M.open > 0.5 ? 1.7 : 2.6) && near < 60 && M.away < 0) for (let i = dt * (low ? 8 : 22) + R(); i >= 1; i--) for (const s of [1, -1]) { world(B.h0, s * 0.03 * HK, 0.012, 0.365 * HK, v); const x = v.x, y = v.y, z = v.z; world(B.h0, s * 0.05 * HK, -0.01, 0.62 * HK, v); const l = 2.4 / (v.distanceTo(w1.set(x, y, z)) || 1); vfx.emit(x, y, z, (v.x - x) * l, (v.y - y) * l + 0.25, (v.z - z) * l, vfx.SP.smoke, '#cfc4bc', 0.10, 1.1, 1.6, { add: 0, a: 0.085, drag: 1.1 }); }
    if (hd < 12 && M.growl > 1.2 && !low) shake(0.10);
  }
  return { update, setQuality(q) { if ((q === 'low') !== low) { low = q === 'low'; drop(); } }, get on() { return !!M; }, get eyeT() { return M?.wake && M.away < 0 ? eyeT : 99; }, eye(out, s = -1) { return M && world(B.h0, s * EYE[0], EYE[1], EYE[2], out); } };
}
