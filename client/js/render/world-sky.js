// Небе: купол с градиент, слънце, луна, звезди и рисувани облаци.
import * as THREE from 'three';
import { U, ATMO_GLSL } from './world-atmo.js';

export function createSky({ scene, noiseTex }) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { ...U, uNoise: { value: noiseTex }, uLow: { value: 0 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; gl_Position.z = p.w * 0.99999; }`,
    fragmentShader: /* glsl */`precision highp float; varying vec3 vD; uniform sampler2D uNoise; uniform float uCloud, uLow; uniform vec3 uLightCol, uAmb; ${ATMO_GLSL}
    float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){
      vec3 d = normalize(vD); vec3 c = skyBase(d); float s = dot(d, uSunDir), h = d.y;
      if (uNight > 0.01 && h > 0.0) { // звезди и Млечен път
        vec3 q = d * 190.0, id = floor(q), f = fract(q) - 0.5; float r = hash(id); float tw = 0.65 + 0.35 * sin(uTime * (1.5 + r * 3.0) + r * 60.0);
        float st = step(0.985, r) * smoothstep(0.32 * fract(r * 91.0) + 0.08, 0.0, length(f)) * tw; float mw = exp(-pow(abs(dot(d, normalize(vec3(0.5, 0.35, -0.8)))) * 3.6, 2.0));
        c += (st * mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.9, 0.75), fract(r * 37.0)) * 1.5 + mw * (0.05 + 0.10 * texture2D(uNoise, d.xz * 0.9 + d.y).r) * vec3(0.55, 0.6, 0.95)) * uNight * smoothstep(0.02, 0.25, h);
        float ms = dot(d, -uSunDir); vec3 mu = normalize(cross(-uSunDir, vec3(0.0, 1.0, 0.0))); float md = smoothstep(0.99905, 0.9992, ms);
        float cr = texture2D(uNoise, vec2(dot(d, mu), d.y) * 9.0).r; c = mix(c, vec3(0.95, 0.97, 1.0) * (0.85 + 0.55 * cr), md * uNight); c += vec3(0.35, 0.45, 0.75) * (pow(max(ms, 0.0), 500.0) * 0.5 + pow(max(ms, 0.0), 24.0) * 0.16) * uNight;
      }
      float disc = smoothstep(0.99958, 0.9998, s) * smoothstep(-0.05, 0.02, h); c += uSunCol * disc * 7.0;
      if (h > 0.005) { // облаци на две височини, осветени към слънцето
        vec2 u = d.xz / (h + 0.16); float fade = smoothstep(0.01, 0.16, h);
        vec2 p1 = u * 0.115 + vec2(uTime * 0.0011, uTime * 0.0005); float n = texture2D(uNoise, p1).r * 0.62 + texture2D(uNoise, p1 * 2.7 + 0.3).g * 0.28 + texture2D(uNoise, p1 * 7.1).r * 0.1;
        vec2 sd = normalize(uSunDir.xz + 1e-4) * 0.022; float n2 = texture2D(uNoise, p1 + sd).r * 0.62 + texture2D(uNoise, (p1 + sd) * 2.7 + 0.3).g * 0.28 + 0.05;
        float cv = smoothstep(0.66 - uCloud * 0.36, 0.86 - uCloud * 0.3, n); float lit = clamp(0.62 + (n - n2) * 5.0, 0.15, 1.25);
        vec3 shade = mix(uSkyHor * 0.72 + uSkyTop * 0.16, uSkyHor * 0.55 + uLightCol * 0.26 + 0.08, lit) + uGlow * pow(max(s, 0.0), 8.0) * 0.55;
        c = mix(c, mix(shade, uSkyHor, 0.35 * (1.0 - fade)), cv * fade * 0.94);
        float ci = smoothstep(0.5, 0.85, texture2D(uNoise, u * vec2(0.05, 0.16) + vec2(uTime * 0.0006, 0.4)).g) * 0.3 * fade; c = mix(c, uSkyHor * 1.05 + uGlow * 0.12, ci * (1.0 - cv));
      }
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.name = 'sky'; scene.add(mesh);
  return { mesh, setLow: (v) => { m.uniforms.uLow.value = v; } };
}
