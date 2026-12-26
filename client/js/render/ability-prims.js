/**
 * Градивни части на уменията: ленти (мълнии, лъчи, вихри, следи), знаци по земята, твърди и призрачни фигури.
 * Всичко е от общи пулове, направени веднъж: при изпълнение не се създават нито материали, нито текстури.
 */
import * as THREE from 'three';
import { Geo, lin, lerp } from './models-geo.js';
import { L, bodyMaterial } from './models-mat.js';

const S = Math.sin, C = Math.cos, TAU = Math.PI * 2, R = Math.random, clamp = (x, a, b) => x < a ? a : x > b ? b : x, V = THREE.Vector3;
const BLEND = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const NOISE = 'float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.545);} float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}';
/** Видове ленти: soft светеща, flame парцалива и течаща, wind тънки нишки, bolt бяло ядро, cloth плътна. */
export const RB = { soft: 0, flame: 1, wind: 2, bolt: 3, cloth: 4 };
/** Знаци по земята. */
export const DK = { wave: 0, glow: 1, sun: 2, rune: 3, crack: 4, frost: 5, pit: 6, swirl: 7, cone: 8, arc: 9, moon: 10, scorch: 11 };
const NR = 40, SEG = 18, ND = 12, NA = 36, NQ = 6;

function shapes() { // фигури: малко триъгълници, ясен силует
  const g = {}, mk = (k, f) => { const G = new Geo(1); f(G); g[k] = G.build(false); };
  mk('shard', (G) => { G.set('#bfe9ff', L.plain, 1, 0.34); G.loft([{ c: [0, 0, -0.42], r: 0.012 }, { c: [0.01, 0, -0.2], r: 0.085 }, { c: [0, 0.01, 0.12], r: 0.06 }, { c: [0, 0, 0.5], r: 0.002 }], { n0: 6, flat: true, cap0: true }); });
  mk('hail', (G) => { G.set('#e2f5ff', L.plain, 1, 0.3).ball([0, 0, 0], [0.5, 0.44, 0.47], { n: 7, h: 5, flat: true }); });
  mk('rock', (G) => { G.set('#8a7a64', L.stone, 0, 0, 1).ball([0, 0, 0], [0.5, 0.38, 0.44], { n: 6, h: 4, flat: true, def: (d) => 0.86 + 0.2 * S(d.x * 7 + d.y * 5) }); });
  mk('arrow', (G) => { G.set('#8a6a40', L.wood); G.tube([[0, 0, -0.42], [0, 0, 0.36]], 0.012, { n: 5 }); G.set('#d2d8e0', L.metal, 0.9); G.blade([[0.33, 0.03, 0.009], [0.48, 0.001, 0.001]]); G.set('#d83030', L.feather); for (let i = 0; i < 3; i++) { G.at(0, 0, 0, 0, 0, i * 2.09); G.sheet(1, 1, (u, v) => [0, u * 0.05 + 0.005, -0.42 + v * 0.14]); G.pop(); } });
  mk('stake', (G) => { G.set('#7a5a38', L.wood, 0, 0, 2); G.loft([{ c: [0, -0.5, 0], r: 0.07 }, { c: [0, 0.25, 0], r: 0.06 }, { c: [0, 0.5, 0], r: 0.004 }], { n0: 7, flat: true, col: '#c8a878' }); });
  mk('dagger', (G) => { G.set('#dfe6ee', L.metal, 1, 0.1).blade([[-0.05, 0.03, 0.01], [0.2, 0.034, 0.009], [0.45, 0.001, 0.001]]); G.set('#5a3a22', L.leather).tube([[0, 0, -0.2], [0, 0, -0.06]], 0.018, { n: 6 }); G.set('#c8963a', L.metal, 0.9).box([0, 0, -0.05], [0.03, 0.12, 0.025], { b: 0.004 }); });
  mk('blade', (G) => { G.set('#fff', 0).blade([[-0.02, 0.05, 0.02], [0.1, 0.055, 0.02], [0.75, 0.042, 0.014], [1.0, 0.001, 0.001]]); G.box([0, 0, -0.04], [0.05, 0.30, 0.045], { b: 0.01 }); G.tube([[0, 0, -0.26], [0, 0, -0.05]], 0.02, { n: 6 }); G.ball([0, 0, -0.28], 0.032, { n: 7, h: 5 }); });
  mk('club', (G) => { G.set('#fff', 0).tube([[0, 0, -0.1], [0, 0.01, 0.3], [0.01, 0, 0.7], [0, 0, 1.0]], [0.028, 0.045, 0.095, 0.10], { n: 9 }); for (let i = 0; i < 12; i++) { const a = i * 2.4, z = 0.62 + (i % 4) * 0.1; G.at(C(a) * 0.09, S(a) * 0.09, z, 0, 0, a - 1.57); G.cone([0, 0, 0], 0.022, 0.08, { n: 5 }); G.pop(); } });
  mk('shield', (G) => { G.set('#666', 0).loft([[1, 0], [0.93, 0.03], [0.55, 0.085], [0.22, 0.10], [0.2, 0.17], [0.001, 0.2]].map(([r, z]) => ({ c: [0, 0, z], r: Math.max(0.001, r * 0.5), t: [0, 0, 1] })), { n0: 22, front: [1, 0, 0] }); G.set('#fff', 0).torus([0, 0, 0], 0.49, 0.022, { ax: 'z', n: 24, m: 5 }); for (const s of [1, -1]) G.box([s * 0.10, 0.30, 0.06], [0.03, 0.2, 0.03], { b: 0.004 }); G.box([0, 0.3, 0.06], [0.035, 0.2, 0.03], { b: 0.004 }); });
  mk('scutum', (G) => { G.set('#fff', 0).sheet(8, 4, (u, v) => { const a = (u - 0.5) * 1.5; return [S(a) * 0.42, v * 1.05 - 0.52, C(a) * 0.30 - 0.22]; }, { one: true }); G.ball([0, 0, 0.09], [0.10, 0.10, 0.07], { n: 8, h: 5 }); G.box([0, 0, 0.085], [0.03, 0.92, 0.025], { b: 0.004 }); });
  mk('bell', (G) => { G.set('#c08a34', L.metal, 0.95, 0.12).loft([[0, 0.05], [0.06, 0.12], [0.30, 0.16], [0.46, 0.22], [0.5, 0.25]].map(([y, r]) => ({ c: [0, -y, 0], r, t: [0, -1, 0] })), { n: 12, two: true, cap0: true }); G.torus([0, 0.04, 0], 0.06, 0.018, { ax: 'z', n: 10, m: 5 }); G.set('#4a3a2a', L.metal, 0.4).ball([0, -0.48, 0], 0.06, { n: 7, h: 5 }); });
  mk('falcon', (G) => { G.set('#8a6238', L.feather, 0.1).ball([0, 0, 0], [0.075, 0.07, 0.19], { n: 9, h: 6 }); G.set('#d8c098', L.feather).ball([0, -0.025, 0.03], [0.06, 0.055, 0.14], { n: 8, h: 5 }); G.set('#6a4524', L.feather).ball([0, 0.055, 0.19], 0.055, { n: 8, h: 6 }); G.set('#f0b840', L.plain, 0.5).cone([0, 0.05, 0.235], 0.014, 0.001, { n: 4 }); G.loft([{ c: [0, 0.055, 0.235], r: 0.018 }, { c: [0, 0.03, 0.285], r: 0.002 }], { n: 5 }); G.set('#7a5430', L.feather).sheet(2, 2, (u, v) => [(u - 0.5) * (0.08 + v * 0.16), 0.0, -0.15 - v * 0.24]); });
  mk('wing', (G) => { const f = (u, v) => [0.05 + u * 0.62, 0.02 + 0.05 * S(u * 3), 0.10 - v * (0.26 - 0.12 * u) - u * u * 0.16 - (v > 0.9 ? 0.035 * (Math.round(u * 8) % 2) : 0)]; G.set('#8a6238', L.feather).sheet(8, 3, f, { cf: (u, v) => v > 0.6 ? '#4a3018' : u > 0.8 ? '#5a3a20' : '#a07848', back: '#d8c098' }); });
  mk('gwing', (G) => { const f = (u, v) => { const r = 0.25 + 0.75 * u; return [S(u * 1.5) * 1.5, 0.35 + S(u * 2.3) * 0.75 - v * (0.95 - 0.35 * u) * (1 - 0.22 * Math.abs(S(u * 9.42))), -0.15 - u * 0.45 * r]; }; G.set('#fff', 0).sheet(12, 4, f, { one: true }); });
  mk('horse', (G) => { // глава и врат на призрачен кон; вратът се стапя във въздуха
    G.set('#fff', 0).loft([{ c: [0, -0.62, -0.62], rx: 0.16, rz: 0.34, col: '#000' }, { c: [0, -0.28, -0.50], rx: 0.14, rz: 0.29, col: '#444' }, { c: [0, 0.10, -0.32], rx: 0.115, rz: 0.22 }, { c: [0, 0.42, -0.10], rx: 0.095, rz: 0.165 }, { c: [0, 0.55, 0.05], rx: 0.10, rz: 0.15 }], { n: 10 }); G.loft([{ c: [0, 0.56, -0.02], rx: 0.085, rz: 0.10 }, { c: [0, 0.46, 0.13], rx: 0.115, rz: 0.165 }, { c: [0, 0.30, 0.30], rx: 0.09, rz: 0.125 }, { c: [0, 0.13, 0.47], rx: 0.065, rz: 0.085 }, { c: [0, 0.03, 0.57], rx: 0.07, rz: 0.08 }, { c: [0, -0.03, 0.62], rx: 0.045, rz: 0.05 }], { n: 10, cap0: true, cap1: true });
    for (const s of [1, -1]) G.loft([{ c: [s * 0.055, 0.60, 0.02], r: 0.035 }, { c: [s * 0.075, 0.70, 0.03], r: 0.03 }, { c: [s * 0.065, 0.80, 0.05], r: 0.003 }], { n: 6 }); for (let i = 0; i < 7; i++) { const t = i / 6, y = 0.66 - t * 0.85, z = -0.10 - t * 0.42; G.loft([{ c: [0, y, z], rx: 0.02, rz: 0.075 }, { c: [0.02, y - 0.06, z - 0.16], rx: 0.02, rz: 0.06 }, { c: [0.03, y - 0.22, z - 0.30 - 0.05 * (i % 2)], rx: 0.004, rz: 0.01 }], { n: 5 }); } });
  mk('mask', (G) => { // кукерска маска с рога
    G.set('#383838', 0).ball([0, 0, 0], [0.34, 0.44, 0.22], { n: 14, h: 10, def: (d) => 1 - 0.32 * Math.exp(-(((Math.abs(d.x) - 0.38) / 0.17) ** 2) - ((d.y - 0.18) / 0.13) ** 2) * (d.z > 0 ? 1 : 0) - 0.30 * Math.exp(-((d.x / 0.42) ** 4) - ((d.y + 0.52) / 0.12) ** 2) * (d.z > 0 ? 1 : 0) }); G.set('#fff', 0).loft([{ c: [0, 0.10, 0.2], r: 0.05 }, { c: [0, -0.10, 0.36], r: 0.055 }, { c: [0, -0.16, 0.22], r: 0.04 }], { n: 7 }); for (const s of [1, -1]) { G.tube([[s * 0.22, 0.30, 0], [s * 0.42, 0.52, -0.02], [s * 0.46, 0.82, 0.04], [s * 0.30, 1.02, 0.12]], [0.085, 0.07, 0.045, 0.004], { n: 7 }); G.box([s * 0.14, 0.17, 0.2], [0.15, 0.035, 0.04], { b: 0.005 }); } for (const s of [1, -1]) G.ball([s * 0.13, 0.08, 0.17], [0.05, 0.035, 0.03], { n: 7, h: 4 }); for (let i = -2; i < 3; i++) G.cone([i * 0.065, -0.30, 0.175], 0.022, 0.075, { n: 4 }); for (let i = -3; i < 4; i++) G.loft([{ c: [i * 0.07, -0.36, 0.08], r: 0.05 }, { c: [i * 0.09, -0.72 + Math.abs(i) * 0.06, 0.1], r: 0.004 }], { n: 4 }); });
  mk('disc', (G) => { G.set('#fff', 0).torus([0, 0, 0], 0.5, 0.03, { ax: 'z', n: 28, m: 4 }); G.torus([0, 0, 0], 0.34, 0.016, { ax: 'z', n: 24, m: 4 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, r = i % 2 ? 0.66 : 0.80, v0 = G.p.length / 3, i0 = G.i.length; G.tri(...[[S(a - 0.09) * 0.54, C(a - 0.09) * 0.54], [S(a + 0.09) * 0.54, C(a + 0.09) * 0.54], [S(a) * r, C(a) * r]].map(([x, y]) => G.vert(x, y, 0))); G.finish(v0, i0); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; G.box([S(a) * 0.17, C(a) * 0.17, 0], [0.02, 0.02, 0.02], { b: 0.003 }); } });
  mk('dome', (G) => { G.set('#fff', 0).ball([0, 0, 0], 1, { n: 20, h: 12 }); });
  mk('fang', (G) => { G.set('#fff', 0).tube([[0, 0.5, -0.12], [0, 0.22, 0.02], [0, -0.1, 0.03], [0, -0.5, -0.10]], [0.10, 0.09, 0.05, 0.003], { n: 7, cap0: true }); });
  mk('tug', (G) => { // конска опашка: знамето на хана
    G.set('#7a4a24', L.wood, 0.2, 0, 1).tube([[0, 0, 0], [0, 2.55, 0]], 0.028, { n: 7, uv: [1, 6] }); G.set('#e8b848', L.metal, 0.95, 0.15).ball([0, 2.55, 0], [0.085, 0.05, 0.085], { n: 10, h: 6 }); G.loft([{ c: [0, 2.58, 0], r: 0.04 }, { c: [0, 2.70, 0], r: 0.05 }, { c: [0, 2.92, 0], r: 0.002 }], { n: 6, flat: true }); });
  mk('tail', (G) => { for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, q = 0.05 + 0.02 * (i % 3); G.set(['#2a1a14', '#4a2a1c', '#8a1c1c'][i % 3], L.hair); G.tube([[S(a) * 0.04, 0, C(a) * 0.04], [S(a) * (q + 0.05), -0.18, C(a) * (q + 0.05)], [S(a) * (q + 0.02), -0.55, C(a) * (q + 0.02)], [S(a) * q * 0.4, -0.95 - (i % 3) * 0.08, C(a) * q * 0.4]], [0.02, 0.034, 0.026, 0.002], { n: 5 }); } });
  mk('door', (G) => { G.set('#fff', 0); G.tube([[-0.5, 0, 0], [-0.5, 1.35, 0], [-0.36, 1.68, 0], [0, 1.86, 0], [0.36, 1.68, 0], [0.5, 1.35, 0], [0.5, 0, 0]], 0.035, { n: 5 }); G.tube([[-0.40, 0, 0], [-0.40, 1.3, 0], [-0.28, 1.56, 0], [0, 1.72, 0], [0.28, 1.56, 0], [0.40, 1.3, 0], [0.40, 0, 0]], 0.014, { n: 4 }); });
  return g;
}
let SH = null;

export function createPrims({ scene, vfx, heightAt, quality }) {
  SH ||= shapes(); let Q = quality, few = 1, time = 0, cam = null; const uT = { value: 0 }, cc = [0, 0, 0]; const setQ = (q) => { Q = q; few = q === 'low' ? 0.34 : q === 'medium' ? 0.8 : 1; }; setQ(quality);

  // ---------- ленти: един draw call ----------
  const RV = (SEG + 1) * 2, rP = new Float32Array(NR * RV * 3), rT = new Float32Array(NR * RV * 4), rC = new Float32Array(NR * RV * 4), rU = new Float32Array(NR * RV * 4), ix = []; for (let r = 0; r < NR; r++) for (let i = 0; i < SEG; i++) { const a = r * RV + i * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  const rg = new THREE.BufferGeometry(), mkA = (n, a, s) => { const b = new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage); rg.setAttribute(n, b); return b; }, bP = mkA('position', rP, 3), bT = mkA('aT', rT, 4), bC = mkA('aC', rC, 4), bU = mkA('aU', rU, 4); rg.setIndex(ix);
  const rm = new THREE.Mesh(rg, new THREE.ShaderMaterial({ ...BLEND, uniforms: { uT }, vertexShader: 'attribute vec4 aT,aC,aU; varying vec4 vC,vU; void main(){ vC=aC; vU=aU; vec3 v=cameraPosition-position; vec3 s; if(aU.z>19.5){ vec3 q=normalize(aT.xyz+vec3(1e-6)); s=vec3(0.,1.,0.)-q*q.y; vU.z-=20.; } else { if(aU.z>9.5){ v=vec3(0.,1.,0.); vU.z-=10.; } s=cross(aT.xyz,v); } float l=length(s); s=l>1e-5?s/l:vec3(0.); gl_Position=projectionMatrix*viewMatrix*vec4(position+s*aT.w,1.); }',
    fragmentShader: `uniform float uT; varying vec4 vC,vU; ${NOISE} void main(){ float x=vU.x,y=abs(vU.y),k=vU.z,a; vec3 c=vC.rgb; float add=.7;
      if(k<.5){ a=pow(1.-y,2.)*.8+smoothstep(.34,0.,y)*.55; c=mix(c,vec3(1.),smoothstep(.3,0.,y)*.55); }
      else if(k<1.5){ float n=ns(vec2(x*6.-uT*5.+vU.w,vU.y*2.2+vU.w)),m=ns(vec2(x*15.-uT*9.,vU.y*5.)); a=smoothstep(1.,.15,y+(n-.35)*.95)*(.55+.6*m); c=mix(c*.75,mix(c,vec3(1.,.88,.55),.42),smoothstep(.55,0.,y+(n-.5)*.5)); add=.7; }
      else if(k<2.5){ float n=ns(vec2(x*2.2-uT*2.+vU.w,vU.y*5.+vU.w)); a=(.18+.82*smoothstep(.35,.8,n))*(1.-y*y)*.85; add=.6; }
      else if(k<3.5){ a=smoothstep(1.,.1,y)*.55+smoothstep(.36,.12,y); c=mix(c,vec3(1.),smoothstep(.42,.1,y)); }
      else { a=smoothstep(1.,.86,y); c*=.72+.28*ns(vec2(x*7.,vU.y*3.))+.14*(1.-y); add=1.; }
      a=clamp(a,0.,1.)*vC.a; if(a<.004) discard; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*add); }` })); rm.frustumCulled = false; rm.renderOrder = 17; rm.visible = false; scene.add(rm);
  const ribs = Array.from({ length: NR }, () => ({ on: false, p: new Float32Array((SEG + 1) * 3), c: [1, 1, 1], n: 0, hist: 0 })), v = new V();
  /**
   * Лента. fn(s 0..1, u 0..1, t сек, out) дава точките всеки кадър; hist: добавя fn(0) като следа.
   * w широчина, tp(s,u) форма, a сила, style от RB, fin/fout дял на появата и затихването.
   */
  function rib(o) {
    let r = null; for (const q of ribs) if (!q.on) { r = q; break; } if (!r) return null; r.on = true; r.t = -(o.delay || 0); r.dur = o.dur || 0.5; r.w = o.w || 0.1; r.a = o.a ?? 1; r.st = (o.style || 0) + (o.flat ? 10 : o.band ? 20 : 0); r.fn = o.fn; r.tp = o.tp || null; r.fin = o.fin ?? 0.12; r.fout = o.fout ?? 0.45; r.hist = o.hist || 0; r.n = 0; r.sd = R() * 40; r.fix = !!o.fix; r.end = o.end ?? 0.18; r.live = o.live ?? 1; const c = lin(o.col); r.c[0] = c[0]; r.c[1] = c[1]; r.c[2] = c[2]; return r;
  }
  function ribbons(dt) {
    let k = 0; for (const r of ribs) {
      if (!r.on) continue; r.t += dt; if (r.t < 0) continue; const u = r.t / r.dur; if (u >= 1) { r.on = false; continue; } const p = r.p; let n = SEG + 1;
      if (r.hist) { if (u < r.live) { v.set(0, 0, 0); r.fn(0, u, r.t, v); if (r.n < n) { p.copyWithin(3, 0, r.n * 3); r.n++; } else p.copyWithin(3, 0, SEG * 3); p[0] = v.x; p[1] = v.y; p[2] = v.z; r.acc = 0; } else if (r.n > 2) r.n--; n = r.n; if (n < 3) continue; }
      else if (!r.fix || !r.n) { for (let i = 0; i < n; i++) { v.set(0, 0, 0); r.fn(i / SEG, u, r.t, v); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; } r.n = n; }
      const al = r.a * clamp(u / r.fin, 0, 1) * clamp((1 - u) / r.fout, 0, 1), b = k * RV; k++;
      for (let i = 0; i <= SEG; i++) { const j = Math.min(i, n - 1), a0 = Math.max(0, j - 1) * 3, a1 = Math.min(n - 1, j + 1) * 3, s = n > 1 ? j / (n - 1) : 0; let x = p[a1] - p[a0], y = p[a1 + 1] - p[a0 + 1], z = p[a1 + 2] - p[a0 + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
        const e = r.hist ? Math.min(1, s * 9) * (1 - s) : r.end ? Math.min(1, s / r.end, (1 - s) / r.end) : 1, w = r.w * (r.tp ? r.tp(s, u) : Math.sqrt(Math.max(0, e))) * 0.5, aa = i > j ? 0 : al * (r.hist ? 1 - s : Math.min(1, e * 1.6 + (r.end ? 0 : 1)));
        for (let q = 0; q < 2; q++) { const o = b + i * 2 + q, o3 = o * 3, o4 = o * 4; rP[o3] = p[j * 3]; rP[o3 + 1] = p[j * 3 + 1]; rP[o3 + 2] = p[j * 3 + 2]; rT[o4] = x; rT[o4 + 1] = y; rT[o4 + 2] = z; rT[o4 + 3] = q ? w : -w; rC[o4] = r.c[0]; rC[o4 + 1] = r.c[1]; rC[o4 + 2] = r.c[2]; rC[o4 + 3] = aa; rU[o4] = s; rU[o4 + 1] = q ? 1 : -1; rU[o4 + 2] = r.st; rU[o4 + 3] = r.sd; } }
    }
    rm.visible = k > 0; if (k) { rg.setDrawRange(0, k * SEG * 6); for (const [a, s] of [[bP, 3], [bT, 4], [bC, 4], [bU, 4]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * RV * s); a.needsUpdate = true; } }
  }
  const bz = (a, b, s, i) => lerp(a, b, s) + 0 * i;
  /** Мълния с клони: a→b, неравна, два блясъка. */
  function bolt(a, b, col, { w = 0.34, jag = 1, forks = 3, dur = 0.34, delay = 0 } = {}) {
    const one = (ax, ay, az, bx, by, bz2, ww, j, du, de) => { const k = Array.from({ length: SEG + 1 }, () => [(R() - 0.5) * j, (R() - 0.5) * j * 0.4, (R() - 0.5) * j]); for (let i = 1; i < SEG; i++) for (let q = 0; q < 3; q++) k[i][q] += k[i - 1][q] * 0.55; const e = (s) => Math.min(1, s * 5, (1 - s) * 5); rib({ fix: true, dur: du, w: ww, col, style: RB.bolt, delay: de, fin: 0.05, fout: 0.75, end: 0, tp: (s, u) => (0.35 + 0.65 * s) * (1 - 0.5 * u), fn: (s, u, t, o) => { const i = Math.round(s * SEG), q = k[i], f = e(s); o.set(bz(ax, bx, s, 0) + q[0] * f, bz(ay, by, s, 0) + q[1] * f, bz(az, bz2, s, 0) + q[2] * f); } }); return k; };
    const k = one(a.x, a.y, a.z, b.x, b.y, b.z, w, jag, dur, delay); for (let f = 0; f < forks * (Q === 'low' ? 0.5 : 1); f++) { const s = 0.25 + 0.55 * R(), i = Math.round(s * SEG), h = (a.y - b.y) * (0.14 + 0.16 * R()), an = R() * TAU, x = lerp(a.x, b.x, i / SEG) + k[i][0], y = lerp(a.y, b.y, i / SEG) + k[i][1], z = lerp(a.z, b.z, i / SEG) + k[i][2]; const f2 = [x + S(an) * h * 0.8, y - h, z + C(an) * h * 0.8]; one(f2[0], f2[1], f2[2], x, y, z, w * 0.5, jag * 0.45, dur * 0.8, delay + 0.02); }
    if (Q !== 'low') one(a.x, a.y, a.z, b.x, b.y, b.z, w * 0.6, jag * 1.3, dur * 0.6, delay + dur * 0.55);
  }

  // ---------- знаци по земята ----------
  const dg = (() => { const p = new Float32Array((NA + 1) * (NQ + 1) * 3), uv = new Float32Array((NA + 1) * (NQ + 1) * 2), id = []; for (let j = 0; j <= NQ; j++) for (let i = 0; i <= NA; i++) { const o = j * (NA + 1) + i, a = i / NA * TAU, r = j / NQ; p[o * 3] = S(a) * r; p[o * 3 + 2] = C(a) * r; uv[o * 2] = S(a) * r; uv[o * 2 + 1] = C(a) * r; if (i < NA && j < NQ) id.push(o, o + NA + 1, o + NA + 2, o, o + NA + 2, o + 1); } return { p, uv: new THREE.BufferAttribute(uv, 2), id: new THREE.Uint16BufferAttribute(id, 1) }; })();
  const dmat = new THREE.ShaderMaterial({ ...BLEND, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, uniforms: { uC: { value: new THREE.Color() }, uD: { value: new THREE.Vector4() }, uK: { value: 0 }, uT }, vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    // uD: x напредък, y прозрачност, z полуъгъл (рад), w радиус в метри
    fragmentShader: `uniform vec3 uC; uniform vec4 uD; uniform float uK,uT; varying vec2 vU; ${NOISE}
      float ln(float x,float w){return smoothstep(w,0.,abs(x));}
      void main(){ float r=length(vU),an=atan(vU.x,vU.y),t=an/6.28318,p=uD.x,m=1./uD.w,a=0.,add=.78; vec3 c=uC; int k=int(uK+.5); float n=ns(vU*uD.w*1.7+7.);
      if(k==0){ float f=1.-pow(1.-p,2.2),d=f-r; a=step(0.,d)*exp(-d*13.)*(.45+.6*ns(vec2(an*5.,r*5.-p*3.)))*(1.-p*p); c=mix(c,vec3(1.),ln(d,.035)*.45); }
      else if(k==1){ a=pow(max(0.,1.-r),1.7)*.62; add=.15; }
      else if(k==2){ float g=r/min(1.,.25+p*3.),q=t+uT*.018; float ray=smoothstep(.30,.0,abs(fract(q*16.)-.5)*(1.6-r)*1.2); a=ln(g-.62,.025)+ln(g-.94,.018)*.8+ray*smoothstep(.62,.68,g)*smoothstep(.92,.80,g)*.8+ln(g-.30,.02)*.6+pow(max(0.,1.-g),2.)*.35; a*=step(g,1.); }
      else if(k==3){ float q=t-uT*.02,s=fract(q*12.)-.5,g=r; float yv=(g-.80)/.075; float gl=max(ln(abs(s)-.17,.045),max(ln(s*sign(yv)-yv*.12,.045)*step(0.,yv),ln(s,.045)*step(yv,0.)))*step(abs(yv),1.); a=max(ln(g-.94,.014),max(ln(g-.68,.014),gl*.9))+ln(g-.34,.012)*.5; a*=smoothstep(0.,.02,p*2.2-abs(t)*2.+.02); }
      else if(k==4){ float f=min(1.,p*7.),q=t*8.+.3,id=floor(q),of=(ns(vec2(r*8.,id*17.3))-.5)*1.1*r; float s1=abs(fract(q)-.5+of)*r/8.*6.28; float q2=t*17.+.1,i2=floor(q2),o2=(ns(vec2(r*13.,i2*9.7+40.))-.5)*1.5*r; float s2=abs(fract(q2)-.5+o2)*r/17.*6.28; float l1=.62+.38*h1(vec2(id,3.)),b2=.22+.35*h1(vec2(i2,8.)); float cr=smoothstep(.030*(1.-r/l1)+.006,.004,s1)*step(r,l1); cr=max(cr,smoothstep(.018*(1.-r)+.004,.003,s2)*step(b2,r)*step(r,b2+.3)); cr=max(cr,smoothstep(.13,.03,r)); cr*=step(r,f); float hot=exp(-p*4.5); c=mix(vec3(.045,.032,.025),uC*1.25,hot); a=cr*mix(.8,1.,hot); add=mix(1.,.5,hot); }
      else if(k==5){ float f=min(1.,p*4.),q=t*9.+.2,id=floor(q),s=abs(fract(q)-.5)*r/9.*6.28,L=.60+.38*h1(vec2(id,5.)); float w=.016*(1.-r/L)+.004; float cr=smoothstep(w,w*.4,s)*step(r,L); float br=abs(fract((r-s*.85)*9.+h1(vec2(id,2.)))-.5)/9.; float len=(.05+.16*(1.-r/L))*step(.10,r); cr=max(cr,smoothstep(.0085,.003,br)*step(s,len)*step(r,L)*.85); float ra=min(1.,r*3.); float fe=smoothstep(.45,.85,ns(vU*9.+3.)*.6+ns(vU*23.)*.4); a=(.20+.13*fe+.68*cr)*ra*smoothstep(f,f-.18,r+(n-.5)*.25)*smoothstep(1.,.70,r+(n-.5)*.2); c=mix(c*.85,vec3(1.),cr*.75+fe*.2); add=.75; }
      else if(k==6){ float e=.80+.10*(ns(vec2(an*4.,1.))-.5)+.05*S1; float f=min(1.,p*6.); float d=smoothstep(e*f,e*f-.16,r); a=d*.92; c=mix(vec3(.028,.02,.014),uC*.55,smoothstep(e*f-.32,e*f-.04,r)*(.6+.7*n)); add=1.; }
      else if(k==7){ float q=t*3.+r*1.6-p*3.2; float s=abs(fract(q)-.5)*2.; a=smoothstep(.55,1.,s+(n-.5)*.35)*smoothstep(.10,.35,r)*smoothstep(1.,.72,r)*.8; }
      else if(k==8||k==9){ float ha=uD.z,e=smoothstep(ha,ha-.16,abs(an)); if(k==8){ float f=min(1.,p*2.6); a=e*smoothstep(f,f-.35,r)*(.25+.85*ns(vec2(an*9.,r*uD.w*1.1-uT*4.)))*smoothstep(0.,.12,r); c=mix(c,vec3(1.,.9,.6),pow(max(0.,1.-r),2.)*.5); }
        else { float h=p*2.6*ha*2.-ha,d=(h+an); float band=smoothstep(.45,.93,r)*smoothstep(1.,.95,r); a=band*step(0.,d)*exp(-d*1.5)*(.35+.8*ns(vec2(an*3.,r*24.)))*smoothstep(ha,ha-.3,abs(an)); c=mix(c,vec3(1.),smoothstep(.86,.95,r)*.5); } }
      else if(k==10){ float d=length(vU-vec2(.24,.10)); a=smoothstep(.80,.76,r)*smoothstep(.62,.68,d)*.55+ln(r-.92,.016)*.8+pow(max(0.,1.-r),2.)*.2; for(int i=0;i<6;i++){ float w=float(i)*1.047+uT*.25; a+=smoothstep(.035,.0,length(vU-vec2(sin(w),cos(w))*.92))*.9; } }
      else { float f=min(1.,p*8.); a=smoothstep(f,f*.45,r+(n-.5)*.55)*.62; float hot=exp(-p*5.)*smoothstep(.75,.0,r); c=mix(vec3(.04,.03,.025),uC,hot); add=1.-hot*.6; }
      a=clamp(a,0.,1.)*uD.y; if(a<.004) discard; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      gl_FragColor=vec4(gl_FragColor.rgb*a,a*add); }`.replace('S1', 'sin(an*9.)') });
  const decs = []; function newDec() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(dg.p.slice(), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', dg.uv); g.setIndex(dg.id); const m = new THREE.Mesh(g, dmat.clone()); m.material.uniforms.uT = uT; m.frustumCulled = false; m.renderOrder = 14; m.visible = false; scene.add(m); const d = { m, on: false, u: m.material.uniforms, t: 0 }; decs.push(d); return d; }
  for (let i = 0; i < ND; i++) newDec();
  /** Знак по земята, легнал по терена. o: {cone градуси, yaw, a, fin, fout, delay} */
  function decal(kind, x, y, z, r, col, dur, o = {}) {
    let d = null; for (const q of decs) if (!q.on) { d = q; break; } if (!d) { d = decs[0]; for (const q of decs) if (q.t / q.dur > d.t / d.dur) d = q; } d.on = true; d.t = -(o.delay || 0); d.dur = dur; d.a = o.a ?? 0.9; d.fin = o.fin ?? 0.06; d.fout = o.fout ?? 0.4; const u = d.u; u.uC.value.set(col); u.uK.value = DK[kind]; u.uD.value.set(0, 0, (o.cone || 360) * Math.PI / 360, r);
    const yaw = o.yaw || 0, s = S(yaw), c = C(yaw), P = d.m.geometry.attributes.position, A = P.array, B = dg.p; for (let i = 0; i < A.length; i += 3) { const a = B[i] * r, b = B[i + 2] * r; let h = heightAt ? heightAt(x + a * c + b * s, z - a * s + b * c) : y; if (Math.abs(h - y) > 0.5 + r * 0.6) h = y; A[i] = a; A[i + 1] = h - y + 0.07 + 0.006 * DK[kind]; A[i + 2] = b; } P.needsUpdate = true; d.m.position.set(x, y, z); d.m.rotation.y = yaw; return d;
  }

  // ---------- фигури ----------
  const solid = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 34 }); solid.onBeforeCompile = bodyMaterial.onBeforeCompile; solid.customProgramCacheKey = bodyMaterial.customProgramCacheKey; let solidQ = quality;
  const ghost = new THREE.ShaderMaterial({ ...BLEND, side: THREE.FrontSide, uniforms: { uT }, vertexShader: 'attribute vec4 aG,color; varying vec4 vC; varying vec3 vN,vV,vP; void main(){ vC=aG; vC.a*=color.r; vP=position; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vN=normalize(mat3(instanceMatrix)*normal); vV=cameraPosition-w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uT; varying vec4 vC; varying vec3 vN,vV,vP; ${NOISE} void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); float n=ns(vP.xy*5.+vec2(0.,-uT*1.3)); float a=(.10+pow(f,1.6)*.85+.18*n)*vC.a; vec3 c=mix(vC.rgb,vec3(1.),pow(f,3.)*.55); if(a<.004) discard; gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
      a=min(a,1.); gl_FragColor=vec4(gl_FragColor.rgb*a,a*.72); }` }); const ghost2 = ghost.clone(); ghost2.side = THREE.DoubleSide; ghost2.uniforms.uT = uT;
  const CAP = 28, sets = {}, act = [], free = [], O3 = new THREE.Object3D(); O3.rotation.order = 'YXZ';
  function setOf(kind, gh) { const key = kind + (gh ? '~' : ''); let s = sets[key]; if (s) return s; const g = gh ? new THREE.BufferGeometry() : SH[kind]; if (gh) { for (const k of ['position', 'normal', 'color']) g.setAttribute(k, SH[kind].attributes[k]); g.setIndex(SH[kind].index); } const m = new THREE.InstancedMesh(g, gh ? (/scutum|gwing|disc|horse|mask/.test(kind) ? ghost2 : ghost) : solid, CAP); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); let c = null; if (gh) { c = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aG', c); m.renderOrder = 13; } m.frustumCulled = false; m.count = 0; m.visible = false; scene.add(m); return sets[key] = { m, c, n: 0 }; }
  /**
   * Фигура. fn(p, u, t) мести p {x,y,z, rx,ry,rz (YXZ), s, sx,sy,sz, a}. ghost: призрачна в цвета col.
   */
  function prop(kind, o) {
    const s = setOf(kind, !!o.ghost); if (act.length > (Q === 'low' ? 60 : 140)) return null; const p = free.pop() || { c: [1, 1, 1] }; p.set = s; p.t = -(o.delay || 0); p.dur = o.dur || 1; p.fn = o.fn; p.x = o.x || 0; p.y = o.y || 0; p.z = o.z || 0; p.rx = o.rx || 0; p.ry = o.ry || 0; p.rz = o.rz || 0; p.s = o.s ?? 1; p.sx = p.sy = p.sz = 1; p.a = o.a ?? 1; p.a0 = p.a; p.fin = o.fin ?? 0.1; p.fout = o.fout ?? 0.25; p.done = o.done || null; p.gh = !!o.ghost; const c = lin(o.col || '#ffffff'); p.c[0] = c[0]; p.c[1] = c[1]; p.c[2] = c[2]; act.push(p); return p;
  }
  function props(dt) {
    for (const k in sets) sets[k].n = 0; for (let i = act.length - 1; i >= 0; i--) {
      const p = act[i]; p.t += dt; if (p.t < 0) continue; const u = Math.min(1, p.t / p.dur); if (p.fn) p.fn(p, u, p.t); if (u >= 1) { act[i] = act[act.length - 1]; act.pop(); const d = p.done; p.fn = p.done = null; free.push(p); if (d) d(p); continue; } const S1 = p.set; if (S1.n >= CAP) continue; const e = clamp(u / p.fin, 0, 1) * clamp((1 - u) / p.fout, 0, 1), k = p.gh ? p.s : p.s * Math.sqrt(e); if (k < 1e-3) continue;
      O3.position.set(p.x, p.y, p.z); O3.rotation.set(p.rx, p.ry, p.rz); O3.scale.set(k * p.sx, k * p.sy, k * p.sz); O3.updateMatrix(); O3.matrix.toArray(S1.m.instanceMatrix.array, S1.n * 16); if (S1.c) { const a = S1.c.array, o = S1.n * 4; a[o] = p.c[0]; a[o + 1] = p.c[1]; a[o + 2] = p.c[2]; a[o + 3] = p.a * e; } S1.n++;
    }
    for (const k in sets) { const q = sets[k], on = q.n > 0 || q.warm > 0; if (q.warm > 0) { q.warm--; if (!q.n) { q.m.instanceMatrix.array.fill(0, 0, 16); q.n = 1; } } q.m.visible = on; q.m.count = q.n; if (on) { q.m.instanceMatrix.clearUpdateRanges(); q.m.instanceMatrix.addUpdateRange(0, q.n * 16); q.m.instanceMatrix.needsUpdate = true; if (q.c) { q.c.clearUpdateRanges(); q.c.addUpdateRange(0, q.n * 4); q.c.needsUpdate = true; } } }
  }
  /** Програмите се компилират при влизането в света, не при първото умение. */
  function warm() { setOf('shard', false).warm = 2; setOf('shield', true).warm = 2; setOf('disc', true).warm = 2; rib({ col: '#000', dur: 0.1, a: 0.01, w: 0.001, fn: (s, u, t, o) => o.set(s, -50, 0) }); const y = heightAt ? heightAt(0, 0) - 3 : -3; decal('glow', 0, y, 0, 0.5, '#000', 0.1, { a: 0.01 }); }
  const E = vfx.emit, SP = vfx.SP, cnt = (n) => Math.max(1, Math.round(n * few));
  /** Частици: num броя, f(i, k) → вика E. Броят е по качество. */
  const many = (n, f) => { n = cnt(n); for (let i = 0; i < n; i++) f(i, i / n); };
  return { rib, bolt, decal, prop, E, SP, many, cnt, warm, get few() { return few; }, get low() { return Q === 'low'; }, get time() { return time; },
    get live() { let r = 0, d = 0; for (const q of ribs) r += q.on; for (const q of decs) d += q.on; return { r, d, p: act.length, sets: Object.keys(sets).length }; },
    setQuality(q) { setQ(q); if (q !== solidQ) { solidQ = q; solid.needsUpdate = true; } }, setCamera(c) { cam = c; void cam; },
    update(dt) { time += dt; uT.value = time % 1000; ribbons(dt); props(dt); for (const d of decs) { if (!d.on) continue; d.t += dt; if (d.t < 0) { d.m.visible = false; continue; } const u = d.t / d.dur; if (u >= 1) { d.on = false; d.m.visible = false; continue; } d.m.visible = true; const D = d.u.uD.value; D.x = u; D.y = d.a * clamp(u / d.fin, 0, 1) * clamp((1 - u) / d.fout, 0, 1); } },
  };
}
