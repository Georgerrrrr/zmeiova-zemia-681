// Материали за градежи/скали (масив от текстури) и за листа/треви (атлас с алфа).
import * as THREE from 'three';
import { atmo, U } from './world-atmo.js';

export function buildMaterial(tex, extra = {}) {
  const { defines = {}, ...rest } = extra, m = new THREE.MeshLambertMaterial({ color: 0xffffff, ...rest }); m.defines = defines;
  return atmo(m, (s) => {
    s.uniforms.uB = { value: tex };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aCol, aLay; varying vec3 vC; varying vec2 vT; varying vec2 vL; uniform float uTime; float hsh(vec3 p){ return fract(sin(dot(p.xz, vec2(12.9, 78.2))) * 437.5); }
      #ifdef SHAKE
      attribute vec2 aInst;
      #endif`).replace('#include <begin_vertex>', `vec3 transformed = position; vC = aCol.rgb * aCol.rgb * 2.0; vT = uv; vL = vec2(aLay.x, aLay.y / 255.0);
      #ifdef SHAKE
        float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.6) transformed.xz += sin(sh * 48.0) * exp(-sh * 7.0) * 0.07;
        vC *= 0.88 + 0.24 * aInst.y;
      #endif
      #ifdef FLAG
        if (aLay.z > 0.5) { float w = uv.x; vec4 q = modelMatrix * vec4(position, 1.0); transformed.y += sin(uTime * 3.1 - w * 5.0 + q.x) * 0.16 * w; transformed.x += cos(uTime * 2.3 - w * 4.0 + q.z) * 0.12 * w; }
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uB; varying vec3 vC; varying vec2 vT; varying vec2 vL;')
      .replace('#include <map_fragment>', 'vec4 tB = texture(uB, vec3(vT, floor(vL.x + 0.5))); diffuseColor.rgb = tB.rgb * vC;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tB.rgb * vC * vL.y * mix(0.5, 2.6, uNight);');
  }, 'build' + JSON.stringify(defines));
}
/** Листа: сферични нормали, вятър, просветване срещу слънцето. */
export function leafMaterial(atlas, defines = {}) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaTest: 0.4, side: THREE.DoubleSide });
  m.defines = defines;
  return atmo(m, (s) => {
    s.uniforms.uLightDir = U.uLightDir; s.uniforms.uLightCol = U.uLightCol;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      uniform float uTime, uWind; varying vec3 vC;
      #ifdef GRASS
        attribute vec4 iPos, iCol, iCell; uniform vec3 uCam; uniform vec2 uRad;
      #else
        attribute vec4 aCol; attribute float aSway; attribute vec2 aInst;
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
        { float a = fract(iPos.x * 7.31 + iPos.z * 3.17) * 6.283, c = cos(a), sn = sin(a); float d = distance(iPos.xyz, uCam); float k = iPos.w * smoothstep(uRad.y, uRad.x, d);
          vec3 q = vec3(position.x * c + position.z * sn, position.y, position.z * c - position.x * sn) * k;
          float g = sin(uTime * 1.7 + iPos.x * 0.35 + iPos.z * 0.22) * 0.6 + sin(uTime * 3.9 + iPos.x * 1.3) * 0.25; q.xz += vec2(0.16, 0.10) * g * uWind * uv.y * uv.y * k;
          vec2 fd = iPos.xz - uFocusG.xz; float fl = length(fd); if (fl < 0.9) q.xz += normalize(fd + 1e-4) * (0.9 - fl) * 0.7 * uv.y; // героят приляга тревата
          transformed = q + iPos.xyz; vC = iCol.rgb * iCol.rgb * mix(0.78, 1.15, uv.y) * 2.95; if (iCol.a > 0.5) vC = vec3(mix(0.7, 1.05, uv.y)); }
      #else
        transformed = position; vC = aCol.rgb * aCol.rgb * 2.0 * (vec3(0.86) + vec3(0.30, 0.24, 0.16) * aInst.y);
        #ifdef USE_INSTANCING
          vec2 o = instanceMatrix[3].xz;
        #else
          vec2 o = vec2(0.0);
        #endif
        if (aSway < 0.0) { float a = uTime * 0.8 + o.x, c = cos(a), sn = sin(a); transformed.xz = mat2(c, sn, -sn, c) * transformed.xz; transformed.y += max(0.0, sin(uTime * 0.7 + o.y)) * -aSway * 0.0; }
        else {
          float g = sin(uTime * 0.9 + o.x * 0.05 + o.y * 0.04) * 0.6 + sin(uTime * 2.1 + o.x) * 0.4; transformed.xz += vec2(0.24, 0.15) * g * uWind * aSway * aSway;
          transformed += vec3(sin(uTime * 2.7 + position.y * 1.9 + o.x), sin(uTime * 3.3 + position.x * 2.1), cos(uTime * 2.3 + position.z * 1.7)) * 0.045 * uWind * min(aSway * 2.0, 1.0);
          float sh = uTime - aInst.x; if (sh >= 0.0 && sh < 0.8) transformed.xz += sin(sh * 34.0) * exp(-sh * 5.0) * 0.16 * (aSway + 0.12);
        }
      #endif`).replace('uniform vec3 uCam; uniform vec2 uRad;', 'uniform vec3 uCam; uniform vec2 uRad; uniform vec3 uFocusG;');
    s.uniforms.uFocusG = U.uFocus; s.uniforms.uRad = m.userData.rad ??= { value: new THREE.Vector2(30, 40) };
    if (defines.GRASS !== undefined) s.vertexShader = s.vertexShader.replace('wpA = instanceMatrix * wpA;', '');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; uniform vec3 uLightDir, uLightCol;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vC;')
      .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + distance(vWPos, cameraPosition) * 0.012; if (diffuseColor.a < 0.42) discard; { float cd = distance(vWPos, cameraPosition); if (cd < 3.2 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.99, 78.23))) * 43758.5) > (cd - 0.8) / 2.4) discard; } diffuseColor.a = 1.0;')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float b = pow(max(dot(normalize(vWPos - cameraPosition), uLightDir), 0.0), 3.0); reflectedLight.directDiffuse += diffuseColor.rgb * uLightCol * (0.10 + 0.55 * b); }`);
  }, 'leaf' + JSON.stringify(defines));
}
