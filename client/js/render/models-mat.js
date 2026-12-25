// Общ материал за всички герои, зверове и постройки: цвят по върхове × слой от масив процедурни текстури
// (шевици, плетена ризница, ламели, козина, вълна, кожа, дърво, люспи...). Един шейдър, без превключване на текстури.
import * as THREE from 'three';
import { rnd } from './models-geo.js';

export const L = { plain: 0, wool: 1, shev1: 2, shev2: 3, mail: 4, lamellar: 5, fur: 6, leather: 7, sash: 8, wood: 9, scales: 10, hair: 11, metal: 12, stone: 13, bone: 14, rug: 15, thatch: 16, skin: 17, planks: 18, wall: 19, felt: 20, feather: 21, tiles: 22, shev3: 23 };
const LAYERS = 24;
let S = 256, tex = null;

/** Кръстата бродерия: шарка от низове, всяка клетка е бод. */
function stitch(g, rows, pal, bg, y0 = 0, h = S) {
  g.fillStyle = bg; g.fillRect(0, y0, S, h);
  const H = rows.length, W = rows[0].length, cy = h / H, rep = Math.max(1, Math.round(S / cy / W)), cx = S / (W * rep);
  for (let r = 0; r < rep; r++) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = pal[rows[j][i]]; if (!c) continue; const x = (r * W + i) * cx, y = y0 + j * cy;
    g.fillStyle = c; g.fillRect(x + cx * 0.04, y + cy * 0.04, cx * 0.96, cy * 0.96); g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + cx * 0.7, y, cx * 0.3, cy);
  }
}
const mirror = (rows) => rows.map((r) => r + [...r].reverse().slice(1, -1).join(''));
const SH1 = mirror(['rrrrrrrrr', '.........', 'k...r...k', '.k.rrr.k.', '..rrkrr..', '.rrk.krr.', 'rrk.r.krr', 'rk.rrr.kr', 'k.rrgrr.k', 'rk.rrr.kr', 'rrk.r.krr', '.rrk.krr.', '..rrkrr..', '.k.rrr.k.', 'k...r...k', '.........', 'rrrrrrrrr']);
const SH2 = mirror(['rrrrrrr', 'gygygyg', 'rrrrrrr', '...k...', '..krk..', 'k.krk.k', 'rkkrkkr', 'grrrrrg', 'yrgygry', 'grrrrrg', 'rkkrkkr', 'k.krk.k', '..krk..', '...k...', 'rrrrrrr', 'gygygyg', 'rrrrrrr']);
const SH3 = mirror(['bbbbbbb', '.......', 'b..o..b', '.boob..', '.bo.ob.', 'bo.b.ob', 'o.bbb.o', 'bo.b.ob', '.bo.ob.', '.boob..', 'b..o..b', '.......', 'bbbbbbb']);
const RUG = mirror(['rrrrrrrrrrrr', 'kkkkkkkkkkkk', 'yryryryryryr', 'kkkkkkkkkkkk', 'rrrrrrrrrrrk', 'rrrrrrrrrrkw', 'rrrrrrrrrkwb', 'rrryrrrrkwbb', 'rryyyrrkwbby', 'rrryrrkwbbyy', 'rrrrrkwbbyyg', 'rrrryrkwbbyy', 'rrryyyrkwbby', 'rrrryrrrkwbb', 'rrrrrrrrrkwb', 'rrrrrrrrrrkw', 'rrrrrrrrrrrk', 'kkkkkkkkkkkk', 'yryryryryryr', 'kkkkkkkkkkkk']);

function paint(k, g, R) {
  const fill = (c) => { g.fillStyle = c; g.fillRect(0, 0, S, S); };
  const speck = (n, a, r = 1.5, light = 0.5) => { for (let i = 0; i < n; i++) { g.fillStyle = R() < light ? `rgba(255,255,255,${a * R()})` : `rgba(0,0,0,${a * R()})`; g.fillRect(R() * S, R() * S, r * (0.5 + R()), r * (0.5 + R())); } };
  const s = S / 256; const wrap = (f) => { for (const dx of [0, S]) for (const dy of [0, S]) { g.save(); g.translate(-dx, -dy); f(); g.restore(); } };
  g.lineCap = 'round';
  switch (k) {
    case L.plain: fill('#f2f2f2'); speck(3000, 0.07, 2 * s); break;
    case L.wool: case L.felt: fill('#e2e2e2'); for (let y = 0; y < S; y += 8 * s) for (let x = 0; x < S; x += 8 * s) { const q = ((x + y) / (8 * s)) & 1; g.fillStyle = q ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.10)'; g.fillRect(x, y, 7 * s, 7 * s); } speck(k === L.felt ? 5000 : 2500, 0.16, 3 * s); break;
    case L.shev1: stitch(g, SH1, { r: '#b01818', k: '#241313', g: '#c98a1c' }, '#f3ead8'); break;
    case L.shev2: stitch(g, SH2, { r: '#a81c1c', k: '#1d1a1a', g: '#2f6b35', y: '#dba32a' }, '#f3ead8'); break;
    case L.shev3: stitch(g, SH3, { b: '#20386e', o: '#b5482a' }, '#f1e9d8'); break;
    case L.rug: stitch(g, RUG, { r: '#9c2020', k: '#1b1616', y: '#d9a02c', w: '#efe3c8', b: '#24446a', g: '#3c6b34' }, '#9c2020'); break;
    case L.mail: { fill('#3c3f44'); const n = 16, c = S / n; for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c + c / 2; g.strokeStyle = '#1a1c20'; g.lineWidth = 4.6 * s; g.beginPath(); g.ellipse(X, Y, c * 0.42, c * 0.5, 0, 0, 7); g.stroke(); g.strokeStyle = '#d6dae0'; g.lineWidth = 2.5 * s; g.beginPath(); g.ellipse(X, Y - 0.6 * s, c * 0.42, c * 0.5, 0, 0, 7); g.stroke(); } break; }
    case L.lamellar: { fill('#2a2622'); const nx = 8, ny = 4, w = S / nx, h = S / ny; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const gr = g.createLinearGradient(x * w, 0, x * w + w, 0); gr.addColorStop(0, '#8b8b8b'); gr.addColorStop(0.35, '#ffffff'); gr.addColorStop(1, '#7a7a7a'); g.fillStyle = gr; g.beginPath(); g.roundRect(x * w + 1.2 * s, y * h + 1.5 * s, w - 2.4 * s, h - 3 * s, [3 * s, 3 * s, 12 * s, 12 * s]); g.fill(); g.fillStyle = 'rgba(120,20,15,.95)'; g.fillRect(x * w + w * 0.36, y * h + 7 * s, w * 0.28, 9 * s); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x * w, y * h + h - 5 * s, w, 5 * s); } break; }
    case L.fur: { fill('#c4c4c4'); for (let i = 0; i < 2600; i++) { const x = R() * S * 1.2, y = R() * S * 1.2, l = (14 + R() * 26) * s, v = R(); g.strokeStyle = v < 0.45 ? `rgba(30,26,22,${0.12 + R() * 0.26})` : `rgba(255,255,255,${0.15 + R() * 0.45})`; g.lineWidth = (1 + R() * 1.8) * s; const dx = (R() - 0.5) * 12 * s; wrap(() => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + dx, y + l * 0.5, x + dx * 0.4, y + l); g.stroke(); }); } break; }
    case L.hair: { fill('#b4b4b4'); for (let i = 0; i < 260; i++) { const x = R() * S, w = (1 + R() * 5) * s; g.strokeStyle = R() < 0.5 ? `rgba(0,0,0,${R() * 0.33})` : `rgba(255,255,255,${R() * 0.5})`; g.lineWidth = w; for (const d of [0, S, -S]) { g.beginPath(); g.moveTo(x + d, 0); g.bezierCurveTo(x + d + 8 * s, S * 0.3, x + d - 8 * s, S * 0.7, x + d, S); g.stroke(); } } break; }
    case L.leather: fill('#dcdcdc'); for (let i = 0; i < 900; i++) { const x = R() * S * 1.1, y = R() * S * 1.1, r = (3 + R() * 9) * s; g.strokeStyle = `rgba(0,0,0,${0.05 + R() * 0.12})`; g.lineWidth = 1.2 * s; wrap(() => { g.beginPath(); g.arc(x, y, r, R() * 6, R() * 6 + 2); g.stroke(); }); } speck(1500, 0.14, 3 * s); break;
    case L.sash: { const C = ['#9c1c1c', '#c8322a', '#1f1616', '#d9a02c', '#9c1c1c', '#f0e6cf', '#2c5a34', '#c8322a']; const h = S / C.length; C.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * h, S, h); }); for (let x = 0; x < S; x += 5 * s) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, 0, 2 * s, S); } break; }
    case L.wood: case L.planks: { fill('#d2d2d2'); const n = k === L.planks ? 4 : 1; for (let i = 0; i < 190; i++) { const x = R() * S; g.strokeStyle = R() < 0.6 ? `rgba(0,0,0,${R() * 0.28})` : `rgba(255,255,255,${R() * 0.35})`; g.lineWidth = (0.8 + R() * 3) * s; for (const d of [0, S, -S]) { g.beginPath(); g.moveTo(x + d, 0); g.bezierCurveTo(x + d + 10 * s * (R() - 0.5), S / 3, x + d - 10 * s * (R() - 0.5), S * 0.66, x + d, S); g.stroke(); } } for (let i = 0; i < 4; i++) { const x = R() * S, y = R() * S; for (let r = 9; r > 1; r -= 2.5) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1.4 * s; g.beginPath(); g.ellipse(x, y, r * s * 0.6, r * s, 0, 0, 7); g.stroke(); } } if (n > 1) for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(i * S / n, 0, 4 * s, S); g.fillStyle = `rgba(0,0,0,${R() * 0.2})`; g.fillRect(i * S / n, 0, S / n, S); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(i * S / n + 4 * s, 0, 2 * s, S); } break; }
    case L.scales: { fill('#4a4a4a'); const n = 8, c = S / n; for (let y = -1; y <= n * 2 + 1; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c / 2; const gr = g.createRadialGradient(X, Y - c * 0.1, 1, X, Y, c * 0.62); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.6, '#c6c6c6'); gr.addColorStop(0.92, '#6a6a6a'); gr.addColorStop(1, '#2c2c2c'); g.fillStyle = gr; g.beginPath(); g.ellipse(X, Y, c * 0.5, c * 0.62, 0, 0, Math.PI); g.lineTo(X - c * 0.5, Y); g.fill(); } break; }
    case L.metal: fill('#e6e6e6'); for (let i = 0; i < 500; i++) { const x = R() * S, y = R() * S, r = (3 + R() * 10) * s; g.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.06)'; wrap(() => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }); } break;
    case L.stone: fill('#cfcfcf'); speck(6000, 0.22, 4 * s); for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(0,0,0,.22)'; g.lineWidth = 1.3 * s; let x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 5; j++) { x += (R() - 0.5) * 50 * s; y += (R() - 0.5) * 50 * s; g.lineTo(x, y); } g.stroke(); } break;
    case L.bone: fill('#eeeeee'); speck(2600, 0.16, 3 * s, 0.2); for (let i = 0; i < 12; i++) { g.strokeStyle = 'rgba(70,50,20,.35)'; g.lineWidth = 1.2 * s; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 30 * s, y + R() * 40 * s); g.stroke(); } break;
    case L.thatch: { fill('#9a9a9a'); for (let r = 0; r < 4; r++) { const y0 = r * S / 4; for (let i = 0; i < 560; i++) { const x = R() * S, y = y0 + R() * 14 * s, l = (S / 4) * (0.8 + R() * 0.35); const v = 120 + R() * 135; g.strokeStyle = `rgba(${v},${v},${v},.7)`; g.lineWidth = (1 + R() * 1.6) * s; const d = (R() - 0.5) * 9 * s; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y + l); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(0, y0, S, 7 * s); } break; }
    case L.skin: fill('#f6f6f6'); speck(1600, 0.05, 4 * s); break;
    case L.wall: { fill('#4c4a47'); let y = 0; while (y < S) { const h = Math.min(S - y, (38 + R() * 16) * s); let x = -R() * 30 * s; while (x < S) { const w = (40 + R() * 46) * s, v = 175 + R() * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.roundRect(x + 2 * s, y + 2 * s, w - 4 * s, h - 4 * s, 8 * s); g.fill(); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x + 7 * s, y + 4 * s, w - 16 * s, 3 * s); x += w; } y += h; } speck(4000, 0.2, 3 * s, 0.35); break; }
    case L.feather: { fill('#a8a8a8'); const n = 8, c = S / n; for (let y = -1; y <= n; y++) for (let x = -1; x <= n; x++) { const X = (x + ((y & 1) ? 0.5 : 0)) * c + c / 2, Y = y * c; const gr = g.createLinearGradient(0, Y, 0, Y + c * 1.5); gr.addColorStop(0, '#9a9a9a'); gr.addColorStop(0.75, '#f4f4f4'); gr.addColorStop(1, '#707070'); g.fillStyle = gr; g.beginPath(); g.moveTo(X - c * 0.5, Y); g.quadraticCurveTo(X - c * 0.5, Y + c * 1.1, X, Y + c * 1.4); g.quadraticCurveTo(X + c * 0.5, Y + c * 1.1, X + c * 0.5, Y); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2 * s; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y + c * 1.35); g.stroke(); } break; }
    case L.tiles: { fill('#3c3c3c'); const nx = 6, ny = 4, w = S / nx, h = S / ny; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const v = 170 + R() * 80; const gr = g.createLinearGradient(x * w, 0, x * w + w, 0); gr.addColorStop(0, '#555'); gr.addColorStop(0.5, `rgb(${v},${v},${v})`); gr.addColorStop(1, '#4a4a4a'); g.fillStyle = gr; g.fillRect(x * w + s, y * h, w - 2 * s, h - 3 * s); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x * w, y * h + h - 8 * s, w, 8 * s); } break; }
    default: fill('#ffffff');
  }
}
export function detailTexture() {
  if (tex) return tex;
  const data = new Uint8Array(S * S * 4 * LAYERS), cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < LAYERS; k++) { g.setTransform(1, 0, 0, -1, 0, S); paint(k, g, rnd(k * 77 + 5)); data.set(g.getImageData(0, 0, S, S).data, k * S * S * 4); }
  tex = new THREE.DataArrayTexture(data, S, S, LAYERS); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4; tex.needsUpdate = true;
  return tex;
}

export const uni = { uTime: { value: 0 }, uRim: { value: 1 }, uGhost: { value: new THREE.Vector4(0, 0, 0, 0) } };
function patch(sh, ghost) {
  sh.uniforms.tDetail = { value: detailTexture() }; sh.uniforms.uTime = uni.uTime; sh.uniforms.uRim = uni.uRim; sh.uniforms.uGhost = uni.uGhost;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 aMat; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn;`)
    .replace('#include <color_vertex>', `#include <color_vertex>
    vColor.rgb *= vColor.rgb; vDuv = uv; vLay = aMat.x; vMt = vec3(aMat.y/255., aMat.z/255., 1.); vFx = vec4(0.); vTn = vec4(0.);
    #ifdef USE_SKINNING
      { mat4 pm = getBoneMatrix(0.); vFx = pm[0]; vTn = pm[1]; vMt.z = pm[2].x; vMt.y *= pm[2].y; }
    #endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform mediump sampler2DArray tDetail; uniform float uTime, uRim; uniform vec4 uGhost; varying vec2 vDuv; varying vec3 vMt; flat varying float vLay; varying vec4 vFx; varying vec4 vTn;
    float bayer4(vec2 p){ ivec2 i=ivec2(p)&3; int k=i.x+i.y*4; float m[16]=float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.); return (m[k]+.5)/16.; }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    if (vMt.z < .99 && vMt.z < bayer4(gl_FragCoord.xy)) discard;
    vec4 dt = texture(tDetail, vec3(vDuv, vLay)); diffuseColor.rgb *= dt.rgb; diffuseColor.rgb = mix(diffuseColor.rgb, vTn.rgb * (.25 + dot(diffuseColor.rgb, vec3(.6))), vTn.a);
    ${ghost ? 'diffuseColor.rgb = mix(diffuseColor.rgb, uGhost.rgb, .55); diffuseColor.a = .62;' : ''}`)
    .replace('#include <specularmap_fragment>', 'float specularStrength = vMt.x * (.35 + .9 * dt.g);')
    .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vMt.y * 2.2;')
    .replace('#include <opaque_fragment>', `
      float nv = 1. - saturate(dot(normal, normalize(vViewPosition)));
      vec3 amb = reflectedLight.indirectDiffuse;
      outgoingLight += amb * .55;
      outgoingLight += (amb * .9 + dot(amb, vec3(.35)) * vec3(.9,1.,1.12)) * (nv*nv*nv) * uRim * .75;
      outgoingLight += vMt.x * vMt.x * diffuseColor.rgb * dot(amb,vec3(.6)) * smoothstep(-.2,.9,normal.y) * .9;
      outgoingLight = mix(outgoingLight, vFx.rgb, vFx.a);
      #include <opaque_fragment>`);
}
const base = () => new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 34 });
export const bodyMaterial = base(); bodyMaterial.onBeforeCompile = (s) => patch(s, false); bodyMaterial.customProgramCacheKey = () => 'zz-body';
export const ghostMaterial = base(); ghostMaterial.transparent = true; ghostMaterial.depthWrite = false; ghostMaterial.onBeforeCompile = (s) => patch(s, true); ghostMaterial.customProgramCacheKey = () => 'zz-ghost';
/** Намалява детайла за слаби машини (преди първото рисуване). */
export function setTextureSize(n) { if (!tex) S = n; }
