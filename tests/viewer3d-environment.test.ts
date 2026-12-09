import { beforeEach, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { TIME_PRESETS, createFloorTexture, createGroundTexture, createSceneLights, createSky, updateSkyGradient } from '$lib/utils/viewer3d/sceneEnvironment';

// A canvas that records gradient stops and counts rectangles instead of drawing.
let stops: [number, string][], rects: number;
beforeEach(() => {
  stops = []; rects = 0;
  const context = new Proxy({
    createLinearGradient: () => ({ addColorStop: (at: number, colour: string) => { stops.push([at, colour]); } }),
    fillRect: () => { rects++; },
  }, { get: (target, key) => (target as any)[key] ?? (() => {}), set: () => true });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => context }) });
});

it('adds five lights in a fixed order, with only the sun casting shadows', () => {
  const scene = new THREE.Scene();
  const lights = createSceneLights(scene);
  expect(scene.children).toEqual([lights.ambientLight, lights.hemiLight, lights.sunLight, lights.fillLight, lights.rimLight]);
  expect(scene.children.map(light => (light as THREE.Light).castShadow)).toEqual([false, false, true, false, false]);
  expect([lights.ambientLight.intensity, lights.hemiLight.intensity, lights.sunLight.intensity, lights.fillLight.intensity, lights.rimLight.intensity]).toEqual([0.35, 0.4, 1, 0.4, 0.25]);
  expect(lights.sunLight.shadow.mapSize.toArray()).toEqual([1024, 1024]);
  expect(lights.sunLight.position.toArray()).toEqual([500, 1200, 800]);
});

it('paints the daytime sky as an sRGB equirectangular background', () => {
  const { skyCanvas, skyTexture } = createSky();
  expect([skyCanvas.width, skyCanvas.height]).toEqual([4, 512]);
  expect(skyTexture.mapping).toBe(THREE.EquirectangularReflectionMapping);
  expect(skyTexture.colorSpace).toBe(THREE.SRGBColorSpace);
  expect(stops.map(([, colour]) => colour)).toEqual(['#4a90d9', '#87ceeb', '#b8ddf0', '#f0ece4', '#d4cfc4', '#b8b0a0']);
});

it('repaints the sky for a preset and makes renderers convert it again', () => {
  const { skyCanvas, skyTexture } = createSky();
  stops = [];
  const disposed = vi.spyOn(skyTexture, 'dispose'), version = skyTexture.version;
  const night = TIME_PRESETS.night;
  updateSkyGradient(skyCanvas, skyTexture, night.skyTop, night.skyMid, night.skyHorizon);
  expect(stops.slice(0, 3)).toEqual([[0, '#0a0a2e'], [0.4, '#141432'], [0.55, '#1a1a3e']]);
  expect(skyTexture.version).toBeGreaterThan(version);
  expect(disposed).toHaveBeenCalledTimes(1);
});

it('offers four times of day, each with sun, ambient and sky values', () => {
  expect(Object.keys(TIME_PRESETS)).toEqual(['morning', 'noon', 'evening', 'night']);
  for (const preset of Object.values(TIME_PRESETS)) {
    expect(preset.elevation).toBeGreaterThanOrEqual(0); expect(preset.elevation).toBeLessThanOrEqual(90);
    expect(preset.skyTop).toMatch(/^#[0-9a-f]{6}$/);
  }
});

it('tiles the ground every 40 m and the site floor ten times, both as repeating colour textures', () => {
  const ground = createGroundTexture(40000);
  expect(ground.repeat.toArray()).toEqual([10, 10]);
  expect([ground.wrapS, ground.wrapT, ground.colorSpace]).toEqual([THREE.RepeatWrapping, THREE.RepeatWrapping, THREE.SRGBColorSpace]);
  expect(rects).toBe(1 + 30000); // the base colour and the noise specks
  const floor = createFloorTexture();
  expect(floor.repeat.toArray()).toEqual([10, 10]);
  expect(floor.wrapS).toBe(THREE.RepeatWrapping);
});
