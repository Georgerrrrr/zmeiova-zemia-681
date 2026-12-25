// Рендер на света: терен, вода, небе, светлина, мъгла, растителност, селища. Собственик: world-smith.
import * as THREE from 'three';
import { heightAt, regionAt } from '../../shared/world.js';
import { dayFraction } from '../../shared/constants.js';
import { U, dayAt } from './world-atmo.js';
import { baseQuality } from '../core/quality.js';
import { createCascades } from './hd-shadow.js';
import { noiseTexture } from './world-tex.js';
import { createTextures } from './world-load.js';
import { createTerrain } from './world-terrain.js';
import { createWater } from './world-water.js';
import { createSky } from './world-sky.js';
import { createRange } from './world-range.js';
import { buildMaterial, leafMaterial } from './world-mats.js';
import { createFlora } from './world-flora.js';
import { createTowns } from './world-towns.js';
import { createFx } from './world-fx.js';

// настроение на областите: [множител на мъглата, облачност, оттенък на мъглата, сила на оттенъка, утринна мъгла в ниското]
const MOOD = {
  ludogorie: [1, 0.42, '#cfe0c8', 0.05, 0.7], coast: [0.9, 0.34, '#cfe6f0', 0.1, 0.35], danube: [1.15, 0.46, '#ece2bc', 0.1, 1], balkan: [1.15, 0.56, '#bccfda', 0.12, 1], thrace: [0.95, 0.3, '#f2dcb4', 0.14, 0.55],
  strandzha: [1.5, 0.56, '#b8d0b8', 0.2, 1.25], rhodope: [1.3, 0.58, '#b8c8d8', 0.18, 1.2], rila: [0.95, 0.46, '#cfdeee', 0.14, 0.9], sea: [0.85, 0.34, '#cfe6f0', 0.08, 0.2] };
const SHADOW = { low: [0, 0], medium: [1536, 50], high: [2048, 66] };

export function createWorldRenderer({ scene, renderer, camera, quality = 'medium' }) {
  const noiseTex = noiseTexture(256), T = createTextures(renderer), atlas = T.leaves, sets = {};
  const mats = (q) => sets[q] ??= { town: buildMaterial(T, q, { FLAG: 1 }), rock: buildMaterial(T, q, { SHAKE: 1 }), leaf: leafMaterial(atlas, q), grass: leafMaterial(atlas, q, { GRASS: 1 }) };
  const sky = createSky({ scene, noiseTex }), terrain = createTerrain({ scene, tex: T, noiseTex, quality }), water = createWater({ scene, noiseTex, renderer });
  const flora = createFlora({ scene, renderer, atlas, quality: baseQuality(quality) }), towns = createTowns({ scene, atlas, noiseTex, quality: baseQuality(quality) }), fx = createFx({ scene, noiseTex, quality: baseQuality(quality) });
  createRange({ scene, noiseTex });
  T.onLeaves(() => flora.bake());
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1.5); scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2(0xbcdcf2, 0.0012);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2;
  const mood = { fog: 1, cloud: 0.45, tint: new THREE.Color('#cfe6c8'), k: 0.05, mist: 0.6, base: 0 }, tc = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const cascades = createCascades(scene, sun);
  let q = quality, region = null, first = true, mx = 0, mz = 0, low = 0;
  camera.far = Math.max(camera.far, 4200); camera.updateProjectionMatrix();

  function setQuality(nq) {
    q = nq; const b = baseQuality(q), [size, ext] = SHADOW[b]; sun.castShadow = size > 0; renderer.shadowMap.enabled = size > 0;
    if (size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; const c = sun.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 420; c.updateProjectionMatrix(); }
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2; cascades.setQuality(q);
    const M = mats(q); terrain.setQuality(q); sky.setQuality(b); water.setQuality(b);
    flora.setQuality(b, M); towns.setQuality(b, M); T.load(q);
    fx.setQuality(b);
    scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  }
  setQuality(quality);

  function light(focus, timeMs, dt) {
    const f = dayFraction(timeMs), D = dayAt(f), m = MOOD[region] || MOOD.ludogorie, k = first ? 1 : Math.min(1, dt * 0.5);
    mood.fog += (m[0] - mood.fog) * k; mood.cloud += (m[1] - mood.cloud) * k; mood.k += (m[3] - mood.k) * k; mood.mist += (m[4] - mood.mist) * k; mood.tint.lerp(tc.set(m[2]), k);
    U.uSunDir.value.copy(D.sun); U.uLightDir.value.copy(D.sun).multiplyScalar(D.moon ? -1 : 1);
    U.uSkyTop.value.copy(D.top); U.uSkyHor.value.copy(D.hor); U.uGlow.value.copy(D.glow); U.uNight.value = D.night; U.uCloud.value = mood.cloud;
    const lum = D.hor.r * 0.3 + D.hor.g * 0.5 + D.hor.b * 0.2; U.uSkyHor.value.lerp(tc.copy(mood.tint).multiplyScalar(lum * 1.15), mood.k);
    U.uFog.value.set(0.00098 * D.fog * mood.fog, 1.25, 0.010, 0.94);
    { // дъното на долината: най-ниското наоколо; мъглата лежи върху него и се вдига след изгрев
      if (first || Math.hypot(focus.x - mx, focus.z - mz) > 24) { mx = focus.x; mz = focus.z; low = 1e9; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 50 + (i % 3) * 70; low = Math.min(low, Math.max(0, heightAt(focus.x + Math.sin(a) * r, focus.z + Math.cos(a) * r))); } }
      mood.base += (low - mood.base) * (first ? 1 : Math.min(1, dt * 0.3)); const dawn = THREE.MathUtils.smoothstep(f, 0.19, 0.26) * (1 - THREE.MathUtils.smoothstep(f, 0.3, 0.42)), eve = THREE.MathUtils.smoothstep(f, 0.72, 0.79) * (1 - THREE.MathUtils.smoothstep(f, 0.84, 0.95)), w = Math.max(dawn, eve * 0.55, 0.1); U.uMist.value.set(0.0075 * w * mood.mist, mood.base + 1.5, 0.16, 0); }
    U.uLightCol.value.copy(D.light).multiplyScalar(D.li / Math.PI); U.uSunCol.value.copy(D.light); U.uAmb.value.copy(D.hemi).multiplyScalar(D.hi / Math.PI);
    sun.color.copy(D.light); sun.intensity = D.li; hemi.color.copy(D.hemi); hemi.groundColor.copy(D.gnd); hemi.intensity = D.hi;
    scene.fog.color.copy(U.uSkyHor.value); scene.fog.density = U.uFog.value.x * 0.9;
    // сенките следват героя, прикрепени към текселите, за да не трептят
    const L = U.uLightDir.value, [size, ext] = SHADOW[baseQuality(q)]; if (cascades.update(focus, L)) return; sun.target.position.copy(focus);
    if (size) { fwd.copy(L); right.crossVectors(Y, fwd).normalize(); up.crossVectors(fwd, right); const s = ext * 2 / size, a = focus.x * right.x + focus.y * right.y + focus.z * right.z, b = focus.x * up.x + focus.y * up.y + focus.z * up.z; sun.target.position.addScaledVector(right, Math.round(a / s) * s - a).addScaledVector(up, Math.round(b / s) * s - b); }
    sun.position.copy(sun.target.position).addScaledVector(L, 200); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }
  const foc = new THREE.Vector3();
  return {
    update(dt, focus, timeMs) {
      foc.set(focus.x, focus.y ?? heightAt(focus.x, focus.z), focus.z); region = regionAt(foc.x, foc.z);
      U.uTime.value = (U.uTime.value + dt) % 36000; U.uFocus.value.copy(foc); U.uCam.value.copy(camera.position);
      light(foc, timeMs, dt); terrain.update(camera.position, q === 'low' ? 3 : 5); water.update(camera, foc, scene);
      flora.update(camera.position, foc, first);
      towns.update(camera.position, foc, first);
      fx.update(dt, foc, renderer); T.hd.update(dt, region);
      first = false;
    },
    setNodeAlive(id, alive) { flora.setAlive(id, alive); }, hitNode(id) { flora.hit(id); }, pickNode(ray, max = 30) { return flora.pick(ray, max); },
    setQuality, sun, hemi, terrain, flora, towns, water, uniforms: U, textures: T,
  };
}
