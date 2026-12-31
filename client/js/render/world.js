// Рендер на света: терен, вода, небе, светлина, мъгла, растителност, селища. Собственик: world-smith.
import * as THREE from 'three';
import { heightAt, landscapeAt, waterAt, innAt } from '../../shared/world.js';
import { dayFraction } from '../../shared/constants.js';
import { U, dayAt } from './world-atmo.js';
import { baseQuality } from '../core/quality.js';
import { createCascades } from './hd-shadow.js';
import { noiseTexture } from './world-tex.js';
import { createTextures } from './world-load.js';
import { createTerrain } from './world-terrain.js';
import { createWater, ABOVE } from './world-water.js';
import { createSeabed } from './world-sea.js';
import { createBeacons } from './world-beacon.js';
import { createSky } from './world-sky.js';
import { createRange } from './world-range.js';
import { buildMaterial, leafMaterial } from './world-mats.js';
import { createFlora } from './world-flora.js';
import { createTowns } from './world-towns.js';
import { createCave } from './world-cave.js';
import { createRebra } from './world-rebra.js';
import { createNachalo } from './world-nachalo.js';
import { createPatyat } from './world-patyat.js';
import { createVyatar } from './world-vyatar.js';
import { createFx } from './world-fx.js';
import { createDungeons, makeLand, maskGrass } from './world-dungeon.js';

// настроение на областите: [множител на мъглата, облачност, оттенък на мъглата, сила на оттенъка, утринна мъгла в ниското]
const MOOD = {
  ongal: [1.1, 0.4, '#dfe6d2', 0.12, 0.85], ludogorie: [1, 0.42, '#cfe0c8', 0.05, 0.7], coast: [0.9, 0.34, '#cfe6f0', 0.1, 0.35], danube: [1.15, 0.46, '#ece2bc', 0.1, 1], balkan: [1.15, 0.56, '#bccfda', 0.12, 1], thrace: [0.95, 0.3, '#f2dcb4', 0.14, 0.55],
  strandzha: [1.5, 0.56, '#b8d0b8', 0.2, 1.25], rhodope: [1.3, 0.58, '#b8c8d8', 0.18, 1.2], rila: [0.95, 0.46, '#cfdeee', 0.14, 0.9], sea: [0.85, 0.34, '#cfe6f0', 0.08, 0.2] };
const SHADOW = { low: [0, 0], medium: [1536, 50], high: [2048, 66] };

export function createWorldRenderer({ scene, renderer, camera, quality = 'medium' }) {
  const noiseTex = noiseTexture(256), T = createTextures(renderer), atlas = T.leaves, sets = {};
  const mats = (q) => sets[q] ??= { town: buildMaterial(T, q, { FLAG: 1 }), rock: buildMaterial(T, q, { SHAKE: 1 }), leaf: leafMaterial(atlas, q), grass: maskGrass(leafMaterial(atlas, q, { GRASS: 1 })), meadow: maskGrass(leafMaterial(atlas, q, { GRASS: 1 })) };
  const land = makeLand(scene); // всичко над земята: скрива се наведнъж, докато героят е в подземие
  const sky = createSky({ scene: land, noiseTex }), terrain = createTerrain({ scene: land, tex: T, noiseTex, quality }), water = createWater({ scene: land, view: scene, noiseTex, renderer });
  const vyatar = createVyatar({ scene: land, quality }), flora = createFlora({ scene: land, renderer, atlas, noiseTex, quality: baseQuality(quality) }), towns = createTowns({ scene: land, atlas, noiseTex, quality: baseQuality(quality) }), fx = createFx({ scene: land, noiseTex, quality: baseQuality(quality) });
  createRange({ scene: land, noiseTex }); const cave = createCave({ scene: land, noiseTex, ground: () => terrain.material() }); const rebra = createRebra({ scene: land }), nachalo = createNachalo({ scene: land, noiseTex, towns }), patyat = createPatyat({ scene: land, noiseTex, towns }); let gloom = 0;
  const seabed = createSeabed({ scene: land, noiseTex }), beacons = createBeacons({ scene: land, noiseTex });
  T.onLeaves(() => flora.bake());
  const sun = new THREE.DirectionalLight(0xffffff, 3), hemi = new THREE.HemisphereLight(0xffffff, 0x888866, 1.5); scene.add(sun, sun.target, hemi);
  scene.fog = new THREE.FogExp2(0xbcdcf2, 0.0012);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2;
  const mood = { fog: 1, cloud: 0.45, tint: new THREE.Color('#cfe6c8'), k: 0.05, mist: 0.6, base: 0 }, tc = new THREE.Color(), right = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const cascades = createCascades(scene, sun), dungeons = createDungeons({ scene, land, renderer, camera, T, noiseTex, sun, hemi, lamps: scene.children.filter((o) => o.isPointLight), townMat: () => mats(q).town });
  let q = quality, region = null, first = true, mx = 0, mz = 0, low = 0, sunk = 0, cosy = 0, caustics = 0;
  camera.far = Math.max(camera.far, 4200); camera.updateProjectionMatrix();

  function setQuality(nq) {
    q = nq; const b = baseQuality(q), [size, ext] = SHADOW[b]; sun.castShadow = size > 0; renderer.shadowMap.enabled = size > 0;
    if (size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; const c = sun.shadow.camera; c.left = c.bottom = -ext; c.right = c.top = ext; c.near = 1; c.far = 420; c.updateProjectionMatrix(); }
    sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2.2; cascades.setQuality(q);
    const M = mats(q); terrain.setQuality(q); sky.setQuality(q); water.setQuality(b);
    flora.setQuality(b, M); towns.setQuality(b, M); cave.setQuality(q, M.town); rebra.setQuality(q, M.town); nachalo.setQuality(q, M.town); patyat.setQuality(q, M.town); vyatar.setQuality(q); T.load(q);
    fx.setQuality(b); seabed.setQuality(b, M); beacons.setQuality(b); dungeons.setQuality(q); caustics = { low: 0, medium: 0.8, high: 1.15 }[b];
    scene.traverse((o) => { if (o.material && !Array.isArray(o.material)) o.material.needsUpdate = true; });
  }
  setQuality(quality);

  let haze = 1;
  /** Далечина на виждане (VIEWS): трева, дървета, подробности, терен и прозрачност на въздуха. */
  function setView(v) { haze = v ** 0.7; terrain.setView(v); flora.setView(v); towns.setView(v); }

  function light(focus, timeMs, dt) {
    const f = dayFraction(timeMs), D = dayAt(f), m = MOOD[region] || MOOD.ludogorie, k = first ? 1 : Math.min(1, dt * 0.5);
    mood.fog += (m[0] - mood.fog) * k; mood.cloud += (m[1] - mood.cloud) * k; mood.k += (m[3] - mood.k) * k; mood.mist += (m[4] - mood.mist) * k; mood.tint.lerp(tc.set(m[2]), k);
    U.uSunDir.value.copy(D.sun); U.uLightDir.value.copy(D.sun).multiplyScalar(D.moon ? -1 : 1);
    U.uSkyTop.value.copy(D.top); U.uSkyHor.value.copy(D.hor); U.uGlow.value.copy(D.glow); U.uNight.value = D.night; U.uCloud.value = mood.cloud;
    const lum = D.hor.r * 0.3 + D.hor.g * 0.5 + D.hor.b * 0.2; U.uSkyHor.value.lerp(tc.copy(mood.tint).multiplyScalar(lum * 1.15), mood.k);
    U.uFog.value.set(0.00062 / haze * D.fog * (0.6 + 0.4 * mood.fog), 1.4, 0.010, 0.86);
    { // дъното на долината: най-ниското наоколо; мъглата лежи върху него и се вдига след изгрев
      if (first || Math.hypot(focus.x - mx, focus.z - mz) > 24) { mx = focus.x; mz = focus.z; low = 1e9; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, r = 50 + (i % 3) * 70; low = Math.min(low, Math.max(0, heightAt(focus.x + Math.sin(a) * r, focus.z + Math.cos(a) * r))); } }
      mood.base += (low - mood.base) * (first ? 1 : Math.min(1, dt * 0.3)); const dawn = THREE.MathUtils.smoothstep(f, 0.19, 0.26) * (1 - THREE.MathUtils.smoothstep(f, 0.3, 0.42)), eve = THREE.MathUtils.smoothstep(f, 0.72, 0.79) * (1 - THREE.MathUtils.smoothstep(f, 0.84, 0.95)), w = Math.max(dawn, eve * 0.55, 0.1); U.uMist.value.set(0.0032 * w * mood.mist, mood.base + 1.5, 0.16, 0); }
    U.uLightCol.value.copy(D.light).multiplyScalar(D.li / Math.PI); U.uSunCol.value.copy(D.light); U.uAmb.value.copy(D.hemi).multiplyScalar(D.hi / Math.PI);
    sun.color.copy(D.light); sun.intensity = D.li; hemi.color.copy(D.hemi); hemi.groundColor.copy(D.gnd); hemi.intensity = D.hi;
    cosy += ((innAt(focus.x, focus.z) ? 1 : 0) - cosy) * (first ? 1 : Math.min(1, dt * 4)); if (cosy > 0.01) { const k = cosy * (0.55 + 0.25 * D.night); hemi.color.lerp(tc.set('#ffd9ae'), k); hemi.groundColor.lerp(tc.set('#b9855a'), k); hemi.intensity += (2.3 - hemi.intensity) * cosy; } // в хана героите се огряват меко от стените
    if (gloom > 0.01) { hemi.color.lerp(tc.set('#7fd8d0'), gloom * 0.7); hemi.groundColor.lerp(tc.set('#a07850'), gloom * 0.8); hemi.intensity += (1.0 - hemi.intensity) * gloom; sun.intensity *= 1 - 0.97 * gloom; } // в пещерата слънцето не стига до героите
    scene.fog.color.copy(U.uSkyHor.value); scene.fog.density = U.uFog.value.x * 0.9; dive(); aim(focus);
  }
  function aim(focus) {
    // сенките следват героя, прикрепени към текселите, за да не трептят
    const L = U.uLightDir.value, [size, ext] = SHADOW[baseQuality(q)]; if (cascades.update(focus, L)) return; sun.target.position.copy(focus);
    if (size) { fwd.copy(L); right.crossVectors(Y, fwd).normalize(); up.crossVectors(fwd, right); const s = ext * 2 / size, a = focus.x * right.x + focus.y * right.y + focus.z * right.z, b = focus.x * up.x + focus.y * up.y + focus.z * up.z; sun.target.position.addScaledVector(right, Math.round(a / s) * s - a).addScaledVector(up, Math.round(b / s) * s - b); }
    sun.position.copy(sun.target.position).addScaledVector(L, 200); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  }
  const RIVERC = [0.034, 0.165, 0.135], SEAC = [0.016, 0.180, 0.225];
  /** Под водата: небето, мъглата и светлината стават водни; отгоре нищо не се променя. */
  function dive() {
    const c = camera.position, w = sunk > 0 ? waterAt(c.x, c.z) : -1e9, S = U.uSea.value, on = w > -1e3 && c.y < w; S.x = on ? 1 : 0; if (!on) return;
    const d = w - c.y, k = Math.exp(-d * 0.045), L = U.uLightCol.value, A = U.uAmb.value, lum = (L.r * 0.3 + L.g * 0.55 + L.b * 0.15) * Math.max(0.12, U.uLightDir.value.y) + A.r * 0.3 + A.g * 0.55 + A.b * 0.15, m = Math.max(lum, 0.32), C = w < 0.05 ? SEAC : RIVERC;
    S.set(1, w, caustics * Math.min(1, lum), 1); ABOVE.value.copy(U.uSkyTop.value).lerp(U.uSkyHor.value, 0.55).multiplyScalar(1.25);
    U.uSeaCol.value.setRGB(C[0] * m * k, C[1] * m * k, C[2] * m * k); U.uSkyHor.value.copy(U.uSeaCol.value); U.uSkyTop.value.copy(U.uSeaCol.value).multiplyScalar(1.6); U.uGlow.value.copy(U.uSeaCol.value).multiplyScalar(0.8);
    L.r *= 0.72 * k; L.g *= k; L.b *= 1.02 * k; A.r *= 0.8 * k; A.g *= 1.15 * k; A.b *= 1.25 * k; sun.color.r *= 0.72; sun.intensity *= k; hemi.color.r *= 0.8; hemi.color.b *= 1.15; hemi.intensity *= k * 1.25; hemi.groundColor.lerp(U.uSeaCol.value, 0.5);
    scene.fog.color.copy(U.uSeaCol.value); scene.fog.density = 0.036; // героите ползват общата мъгла на сцената
  }
  const foc = new THREE.Vector3();
  return {
    update(dt, focus, timeMs) {
      { const h = camera.position.y - heightAt(camera.position.x, camera.position.z), n = h > 34 ? 0.9 : h < 24 ? 0.1 : camera.near; if (n !== camera.near) { camera.near = n; camera.updateProjectionMatrix(); } } // високо във въздуха нищо не е пред окото: точната дълбочина пази реките и брега в далечината
      foc.set(focus.x, focus.y ?? heightAt(focus.x, focus.z), focus.z); region = landscapeAt(foc.x, foc.z);
      U.uTime.value = (U.uTime.value + dt) % 36000; U.uFocus.value.copy(foc); U.uCam.value.copy(camera.position);
      if (dungeons.update(dt, foc)) { aim(foc); T.hd.update(dt, region); return; } // под земята горният свят не струва нищо
      gloom = cave.update(camera.position, foc, dt, first); patyat.update(foc, dt); vyatar.update(dt, foc, timeMs); rebra.update(foc); nachalo.update(foc); light(foc, timeMs, dt); terrain.update(camera.position, q === 'low' ? 3 : 5); water.update(camera, foc, scene);
      flora.update(camera.position, foc, first);
      towns.update(camera.position, foc, first);
      seabed.update(camera, foc, first); beacons.update(foc, first); fx.update(dt, foc, renderer, U.uSea.value.x > 0.5); T.hd.update(dt, region);
      first = false;
    },
    /** Камерата е на толкова метра под водата (0 = навън). */
    setUnderwater(depth) { sunk = depth > 0 ? depth : 0; },
    /** SELF.dungeon: {id, slot, done} или null. done отваря портала след последния бос. */
    setDungeon(o) { dungeons.setDungeon(o); }, dungeons,
    /** Видовете възли или предмети за активните поръки: местата им светят над тревата. */
    setQuestNodes(set) { beacons.setWanted(set); },
    setNodeAlive(id, alive) { flora.setAlive(id, alive); beacons.setAlive(id, alive); }, hitNode(id) { flora.hit(id); }, fallOf: (id) => flora.fallOf(id), pickNode(ray, max = 30) { return flora.pick(ray, max); },
    setQuality, setView, sun, hemi, terrain, flora, towns, water, vyatar, uniforms: U, textures: T, volume: () => (land.visible && U.uSea.value.x < 0.5 ? cascades.volume() : null), // обемна светлина само на „ултра“, навън и над водата
  };
}
