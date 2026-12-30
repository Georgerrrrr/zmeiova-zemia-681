// Материали за градежи/скали (масив от текстури) и за листа/треви (атлас с алфа).
import * as THREE from 'three';
import { atmo, U } from './world-atmo.js';
import { isHigh } from '../core/quality.js';
import { buildHD } from './hd-mats.js';
import { LEAF, TREE } from './world-tex.js';

/** Градежи и скали. low: само цвят; иначе нормали от снимка и слаб блясък. Скалите и чимът се текстурират триизмерно, без шевове. */
export function buildMaterial(T, quality, defines = {}) {
  if (isHigh(quality)) return buildHD(T, quality, defines);
  const lo = quality === 'low', m = lo ? new THREE.MeshLambertMaterial({ color: 0xffffff }) : new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x1c1a18, shininess: 14 }); m.defines = { ...defines, ...(lo ? { LOWQ: 1 } : {}) };
  return atmo(m, (s) => {
    s.uniforms.uB = { value: T.build }; s.uniforms.uBN = { value: T.buildN };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol, aLay; varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO; uniform float uTime;
      #ifdef SHAKE
      attribute vec2 aInst;
      #endif`).replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol.rgb * aCol.rgb * 2.0; vT = uv; vL = vec3(aLay.x, aLay.y / 255.0, aLay.w / 200.0); vO = position; vNO = normal;
      #ifdef SHAKE
        float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.6) transformed.xz += sin(sh * 48.0) * exp(-sh * 7.0) * 0.07;
        vC *= 0.84 + 0.3 * aInst.y; vO += aInst.y * 7.0;
        #ifdef USE_INSTANCING
          vL.z *= clamp(length(instanceMatrix[0].xyz), 0.6, 6.0);
        #endif
      #endif
      #ifdef FLAG
        if (aLay.z > 0.5) { float w = uv.x; vec4 q = modelMatrix * vec4(position, 1.0); transformed.y += sin(uTime * 3.1 - w * 5.0 + q.x) * 0.16 * w; transformed.x += cos(uTime * 2.3 - w * 4.0 + q.z) * 0.12 * w; }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uB, uBN; varying vec3 vC; varying vec2 vT; varying vec3 vL; varying vec3 vO; varying vec3 vNO;
      vec3 gN = vec3(0.0); float gCav = 1.0;`)
      .replace('#include <map_fragment>', /* glsl */`float lay = floor(vL.x + 0.5); vec4 tB; float bd = distance(vWPos, cameraPosition);
      #ifdef LOWQ
        bool tri = false;
      #else
        bool tri = lay == 10.0 || lay == 11.0;
      #endif
      vec2 dux = dFdx(vT), duy = dFdy(vT);
      vec3 q3 = vO * vL.z, qx = dFdx(q3), qy = dFdy(q3);
      if (tri) {
        vec3 w = pow(abs(normalize(vNO)), vec3(5.0)); w /= w.x + w.y + w.z;
        tB = vec4(0.0); vec2 n2;
        if (w.x > 0.06) { tB += textureGrad(uB, vec3(q3.zy, lay), qx.zy, qy.zy) * w.x; n2 = textureGrad(uBN, vec3(q3.zy, lay), qx.zy, qy.zy).rg * 2.0 - 1.0; gN += vec3(0.0, n2.y, n2.x) * w.x; }
        if (w.y > 0.06) { tB += textureGrad(uB, vec3(q3.xz, lay), qx.xz, qy.xz) * w.y; n2 = textureGrad(uBN, vec3(q3.xz, lay), qx.xz, qy.xz).rg * 2.0 - 1.0; gN += vec3(n2.x, 0.0, n2.y) * w.y; }
        if (w.z > 0.06) { tB += textureGrad(uB, vec3(q3.xy, lay), qx.xy, qy.xy) * w.z; n2 = textureGrad(uBN, vec3(q3.xy, lay), qx.xy, qy.xy).rg * 2.0 - 1.0; gN += vec3(n2.x, n2.y, 0.0) * w.z; }
        tB /= tB.a; tB.rgb = mix(tB.rgb, tB.rgb * vec3(0.72, 0.86, 0.5), smoothstep(0.55, 0.95, normalize(vNO).y) * 0.55 * step(9.5, lay) * step(lay, 10.5)); // мъх отгоре
      } else tB = textureGrad(uB, vec3(vT, lay), dux, duy);
      if (lay == 9.0) tB.rgb = mix(vec3(0.66, 0.64, 0.59), tB.rgb * 1.25, 0.42); // мрамор: светъл, с бледи жилки
      vec3 bC = tB.rgb * vC; if (lay >= 1.0 && lay <= 4.0) { float bl = dot(bC, vec3(0.3, 0.55, 0.15)); bC = mix(vec3(bl) * vec3(1.06, 1.0, 0.92), bC, 0.66); } // печена глина и дърво без наситено червено
      float bL = dot(tB.rgb, vec3(0.333));
      #ifndef LOWQ
        bC *= 0.86 + 0.28 * (0.5 + 0.5 * sin(vWPos.x * 0.31 + vWPos.y * 0.9 + sin(vWPos.z * 0.27) * 2.0)); // едри петна от времето
      #endif
      float lampM = lay == 13.0 ? step(0.8, vL.y) : 0.0; // прозорци: тъмни денем, топли нощем
      diffuseColor.rgb = mix(bC, vec3(0.035, 0.032, 0.03), lampM * (1.0 - uNight));`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#ifndef LOWQ
      { float nk = 1.0 - smoothstep(40.0, 110.0, bd); if (nk > 0.0) {
        if (tri) { mat3 nm = mat3(viewMatrix); normal = normalize(normal + nm * gN * 0.9 * nk); }
        else { vec2 n2 = textureGrad(uBN, vec3(vT, lay), dux, duy).rg * 2.0 - 1.0; vec3 e1 = dFdx(vWPos), e2 = dFdy(vWPos); float det = dux.x * duy.y - dux.y * duy.x; if (abs(det) > 1e-12) { vec3 tg = normalize((e1 * duy.y - e2 * dux.y) * sign(det)), bt = normalize((e2 * dux.x - e1 * duy.x) * sign(det)); normal = normalize(normal + mat3(viewMatrix) * (tg * n2.x + bt * n2.y) * 0.95 * nk); } }
      } }
      #endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */`{ float em = vL.y; vec3 eC = tB.rgb * vC;
        if (lay == 10.0 && em > 0.005 && em < 0.6) totalEmissiveRadiance += vec3(3.2, 0.62, 0.08) * smoothstep(0.17, 0.02, bL) * em * (0.75 + 0.35 * sin(uTime * 1.3 + vWPos.y * 1.5 + vWPos.x)) * mix(0.8, 1.6, uNight); // жар в пукнатините
        else totalEmissiveRadiance += eC * em * mix(mix(0.5, 0.0, lampM), 2.2, uNight); }`)
      .replace('#include <lights_phong_fragment>', `#include <lights_phong_fragment>
        material.specularStrength = clamp(bL * 1.6, 0.1, 1.0) * (lay == 9.0 ? 3.0 : lay == 2.0 ? 1.8 : 1.0); if (lay == 9.0) material.specularShininess = 38.0;`);
  }, 'build' + quality + JSON.stringify(m.defines));
}
const bark = (a, b) => `#define BARK vec4(${[a[0], a[1], b[0] + b[2], b[1] + b[3]].map((v) => v.toFixed(5)).join(', ')})\n`, BARK = bark(LEAF.bark, LEAF.bark), BARK_T = bark([0, 0], TREE.bark_pine); // кората в атласа
/** Листа: сферични нормали, вятър, просветване срещу слънцето. */
export function leafMaterial(atlas, quality, defines = {}) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide, alphaToCoverage: quality !== 'low' }), tree = defines.TREE !== undefined; // меки ръбове чрез MSAA
  m.defines = isHigh(quality) ? { ...defines, CALM: 1 } : defines; // CALM: далечните стръкове и листа не искрят при движение
  return atmo(m, (s) => {
    s.uniforms.uLightDir = U.uLightDir; s.uniforms.uLightCol = U.uLightCol;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime, uWind; varying vec3 vC; varying vec2 vQ;
      #if defined(CALM) && defined(GRASS)
        varying float vFar;
      #endif
      #ifdef GRASS
        attribute vec4 iPos, iCol, iCell, aB; varying float vBl; uniform vec3 uCam; uniform vec4 uRad;
      #else
        attribute vec4 aCol; attribute float aSway; attribute vec3 aInst;
        #ifdef TREE
          uniform vec4 uFade; varying float vFd;
        #endif
      #endif`)
      .replace('#include <uv_vertex>', `#ifdef GRASS
        vMapUv = iCell.xy + uv * iCell.zw;
      #else
        #include <uv_vertex>
      #endif`)
      .replace('#include <beginnormal_vertex>', `#ifdef GRASS
        vec3 objectNormal = vec3(0.0, 1.0, 0.0);
      #else
        vec3 objectNormal = normal;
      #endif`)
      .replace('#include <begin_vertex>', `vec3 transformed;
      #ifdef GRASS
        { float a = fract(iPos.x * 7.31 + iPos.z * 3.17) * 6.283, c = cos(a), sn = sin(a); float d = distance(iPos.xyz, uCam); float k = iPos.w * smoothstep(uRad.y, uRad.x, d) * smoothstep(uRad.z, uRad.w, d);
          vec3 q = vec3(position.x * c + position.z * sn, position.y, position.z * c - position.x * sn) * k; if (iCol.a < 0.5) q.xz *= 1.0 + iCol.a * 5.2; // чим: ниски широки снопове, които се застъпват
          float soft = step(iCol.a, 0.5), bl = step(0.5, aB.w), far = smoothstep(10.0, 40.0, d); vBl = bl;
          if (bl != soft) q = vec3(0.0); // тревата е от стръкове, всичко друго от карти
          else if (bl > 0.5) { float t = uv.y, h = aB.y * k, da = aB.x + a, cd = cos(da), sd = sin(da); vec2 ro = vec2(position.x * c + position.z * sn, position.z * c - position.x * sn);
            q = vec3(ro.x, h * t * (1.0 - 0.22 * aB.z * t) - 0.04, ro.y); q.xz += vec2(-sd, cd) * aB.z * h * t * t + vec2(cd, sd) * uv.x * (mix(0.021, 0.050, far) + max(d - 40.0, 0.0) * 0.0016) * (1.0 - 0.45 * t) * min(1.0, k * 4.0); q.y += dot(ro, iCell.xy); }
          float g = sin(uTime * 1.7 + iPos.x * 0.35 + iPos.z * 0.22) * 0.6 + sin(uTime * 3.9 + iPos.x * 1.3) * 0.25; q.xz += vec2(0.16, 0.10) * g * uWind * uv.y * uv.y * k;
          vec2 fd = iPos.xz - uFocusG.xz; float fl = length(fd); if (fl < 0.9) q.xz += normalize(fd + 1e-4) * (0.9 - fl) * 0.7 * uv.y; // героят приляга тревата
          vQ = uv; transformed = q + iPos.xyz; float br = mix(mix(1.25, 2.8, uv.y) * (0.82 + 0.36 * fract(a * 5.7)), mix(2.45, 2.95, uv.y) * (0.94 + 0.12 * fract(a * 5.7)), soft); // коренът е с цвета на земята, върхът е малко по-светъл: мека поляна, не отделни туфи
          #ifdef CALM
            vFar = mix(0.5, 0.92, smoothstep(6.0, 34.0, d)) * soft; br = mix(br, 2.6, smoothstep(12.0, 42.0, d) * 0.85 * soft); // стрък, по-тесен от пиксел: светъл връх до тъмен корен би блещукал
          #endif
          vC = iCol.rgb * iCol.rgb * br; if (bl > 0.5) { float dry = step(0.92, fract(aB.w * 5.1 + a * 3.7)) * (1.0 - far * 0.6); vec3 g0 = iCol.rgb * iCol.rgb; g0 = mix(g0, dot(g0, vec3(0.3, 0.6, 0.1)) * vec3(1.36, 1.16, 0.55), dry); vC = g0 * mix(vec3(1.06, 1.05, 0.84), vec3(1.0), far) * mix(mix(0.62, 0.84, far), mix(1.36, 1.06, far), uv.y) * (0.92 + 0.16 * fract(aB.w * 7.3 + a)); } /* тъмен корен, тук-там сух стрък */ if (iCol.a > 0.5) vC = vec3(mix(0.55, 1.15, uv.y)); }
      #else
        transformed = position; vC = aCol.rgb * aCol.rgb * 2.0 * (vec3(0.86) + vec3(0.30, 0.24, 0.16) * aInst.y);
        #ifdef USE_INSTANCING
          vec2 o = instanceMatrix[3].xz;
        #else
          vec2 o = vec2(0.0);
        #endif
        #ifdef TREE
          float TREEFAR = 1.0 - smoothstep(14.0, 46.0, distance(o, uFade.xy)); // отдалеч листата не трептят поотделно
        #else
          const float TREEFAR = 1.0;
        #endif
        if (aSway < 0.0) { float a = uTime * 0.8 + o.x, c = cos(a), sn = sin(a); transformed.xz = mat2(c, sn, -sn, c) * transformed.xz; transformed.y += max(0.0, sin(uTime * 0.7 + o.y)) * -aSway * 0.0; }
        else {
          float g = sin(uTime * 0.9 + o.x * 0.05 + o.y * 0.04) * 0.6 + sin(uTime * 2.1 + o.x) * 0.4; transformed.xz += vec2(0.24, 0.15) * g * uWind * aSway * aSway;
          transformed += vec3(sin(uTime * 2.7 + position.y * 1.9 + o.x), sin(uTime * 3.3 + position.x * 2.1), cos(uTime * 2.3 + position.z * 1.7)) * 0.045 * uWind * min(aSway * 2.0, 1.0) * TREEFAR;
          float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.8) transformed.xz += sin(sh * 34.0) * exp(-sh * 5.0) * 0.16 * (aSway + 0.12);
          #ifdef TREE
            { float e = mix(uFade.z, uFade.w, aInst.z); vFd = 1.0 - smoothstep(e - 8.0, e, distance(o, uFade.xy)); if (vFd <= 0.0) transformed = vec3(0.0); } // отвъд прага дървото е само плоскост
          #endif
        }
      #endif`).replace('uniform vec3 uCam; uniform vec4 uRad;', 'uniform vec3 uCam; uniform vec4 uRad; uniform vec3 uFocusG;');
    if (tree) s.uniforms.uFade = m.userData.fade; s.uniforms.uFocusG = U.uFocus; s.uniforms.uRad = m.userData.rad ??= { value: new THREE.Vector4(30, 40, -2, -1) };
    if (defines.GRASS !== undefined) s.vertexShader = s.vertexShader.replace('wpA = instanceMatrix * wpA;', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; varying vec2 vQ; uniform vec3 uLightDir, uLightCol;\n#ifdef GRASS\nvarying float vBl;\n#endif\n#if defined(CALM) && defined(GRASS)\nvarying float vFar;\n#endif\n' + (tree ? 'varying float vFd;\n#define EDGE vec2(0.12, 0.38)\n' + BARK_T : '#define EDGE vec2(0.06, 0.22)\n' + BARK))
      .replace('#include <map_fragment>', `#include <map_fragment>
        #if defined(TREE) && defined(CALM)
          sampledDiffuseColor = texture2D(map, vMapUv, -0.6); diffuseColor = sampledDiffuseColor; // листата остават отделни и по-надалеч
        #endif
        #if defined(CALM) && defined(GRASS)
          diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv, 3.0).rgb, vFar);
        #endif
        diffuseColor.rgb *= vC;
        #ifdef GRASS
          if (vBl > 0.5) diffuseColor = vec4(vC, 1.0);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), 0.24 * uNight); // на лунна светлина цветът бледнее`)
      .replace('#include <alphatest_fragment>', /* glsl */`float cd = distance(vWPos, cameraPosition); diffuseColor.a *= 1.0 + min(cd, 60.0) * 0.012;
        #ifdef GRASS
          if (vBl < 0.5) { float bx = abs(vQ.x - 0.5) * 2.0; diffuseColor.a *= smoothstep(0.0, 0.16, vQ.y - bx * bx * 0.12 + 0.05); } // туфата е заоблена долу: без срязан ръб по земята
        #endif
        #ifdef TREE
          bool wood = vMapUv.y < BARK.w;
        #endif
        #if defined(CALM) && !defined(GRASS)
          if (vMapUv.x < BARK.x || vMapUv.x > BARK.z || vMapUv.y < BARK.y || vMapUv.y > BARK.w) diffuseColor.a *= smoothstep(EDGE.x, EDGE.y, abs(dot(normalize(cross(dFdx(vWPos), dFdy(vWPos))), vWPos - cameraPosition)) / cd); // листна карта, гледана по ръба, не остава като трептяща черта
        #endif
        #ifdef ALPHA_TO_COVERAGE
          diffuseColor.a = clamp((diffuseColor.a - 0.42) / max(fwidth(diffuseColor.a), 0.02) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.02) discard;
          #ifdef TREE
            diffuseColor.a *= vFd; if (diffuseColor.a < 0.02) discard;
          #endif
        #else
          if (diffuseColor.a < 0.42) discard; diffuseColor.a = 1.0;
          #ifdef TREE
            if (vFd < 0.5) discard;
          #endif
        #endif
        if (cd < 3.6) { // листа пред самата камера: стопяват се меко през MSAA, без разпръснати точки по картината
          float nk = clamp((cd - 2.3) / 1.3, 0.0, 1.0);
          #ifdef ALPHA_TO_COVERAGE
            diffuseColor.a *= nk; if (diffuseColor.a < 0.06) discard;
          #else
            vec2 g2 = floor(gl_FragCoord.xy); if (fract((g2.x + g2.y * 0.5) * 0.5 + floor(g2.y * 0.5) * 0.25) * 0.94 + 0.03 > nk) discard;
          #endif
        }`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;\n        #if defined(TREE) && defined(CALM)\n          if (wood && cd < 26.0) { // релеф на кората от яркостта ѝ\n            vec3 px = dFdx(vWPos), py = dFdy(vWPos), wn = inverseTransformDirection(normal, viewMatrix), r1 = cross(py, wn), r2 = cross(wn, px); float hk = 0.05 * (1.0 - cd / 26.0), h0 = dot(sampledDiffuseColor.rgb, vec3(0.4)); vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); float hx = (dot(textureGrad(map, vMapUv + ux, ux, uy).rgb, vec3(0.4)) - h0) * hk, hy = (dot(textureGrad(map, vMapUv + uy, ux, uy).rgb, vec3(0.4)) - h0) * hk, dt = dot(px, r1);\n            normal = normalize((viewMatrix * vec4(normalize(abs(dt) * wn - sign(dt) * (hx * r1 + hy * r2)), 0.0)).xyz); }\n        #endif')
      .replace('#include <lights_fragment_end>', tree ? /* glsl */`#include <lights_fragment_end>
        if (!wood) { vec3 wn = inverseTransformDirection(normal, viewMatrix); float b = pow(max(dot(normalize(vWPos - cameraPosition), uLightDir), 0.0), 4.0), w = dot(wn, uLightDir) * 0.5 + 0.5, o = clamp(vC.g * 1.15, 0.15, 1.0); // листата пропускат светлина: меко към сянката, топло срещу слънцето; вътрешността остава тъмна
          reflectedLight.directDiffuse += diffuseColor.rgb * uLightCol * o * (vec3(0.17, 0.20, 0.10) * w + vec3(0.92, 1.0, 0.36) * 0.62 * b); }` : `#include <lights_fragment_end>
        { float b = pow(max(dot(normalize(vWPos - cameraPosition), uLightDir), 0.0), 3.0); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.0, 1.04, 0.5) * uLightCol * (0.05 + 0.46 * b); }`); // просветване на листата срещу слънцето
  }, 'leaf' + quality + JSON.stringify(defines));
}
