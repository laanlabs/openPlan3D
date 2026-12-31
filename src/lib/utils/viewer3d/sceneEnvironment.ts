// The 3D view's surroundings: sky, ground texture, site floor texture, lights and the time-of-day
// presets. Moved out of ThreeViewer.svelte unchanged; what was component state is passed in or returned.
import * as THREE from 'three';
import { ownColorCanvasTexture, refreshBackgroundTexture } from '$lib/utils/viewerTextures';

export const TIME_PRESETS = {
  morning: { azimuth: 90, elevation: 25, ambient: 0.3, sunColor: 0xffe0a0, sunIntensity: 0.8, skyTop: '#f5a86c', skyMid: '#fdd89b', skyHorizon: '#ffe8c0', hemiSky: '#fdd89b', hemiGround: '#9b8060' },
  noon:    { azimuth: 180, elevation: 80, ambient: 0.45, sunColor: 0xffffff, sunIntensity: 1.2, skyTop: '#3a7bd5', skyMid: '#87ceeb', skyHorizon: '#c8e8f8', hemiSky: '#87ceeb', hemiGround: '#8b7355' },
  evening: { azimuth: 270, elevation: 15, ambient: 0.2, sunColor: 0xff8040, sunIntensity: 0.6, skyTop: '#2d1b69', skyMid: '#c84e3c', skyHorizon: '#f4a460', hemiSky: '#c84e3c', hemiGround: '#4a3520' },
  night:   { azimuth: 0, elevation: 5, ambient: 0.08, sunColor: 0x8899cc, sunIntensity: 0.15, skyTop: '#0a0a2e', skyMid: '#141432', skyHorizon: '#1a1a3e', hemiSky: '#141432', hemiGround: '#0a0a15' },
};

/** Repaints the sky canvas for a time of day and shows it behind the scene. */
export function updateSkyGradient(skyCanvas: HTMLCanvasElement, skyTexture: THREE.CanvasTexture, topColor: string, midColor: string, horizonColor: string) {
  if (!skyCanvas || !skyTexture) return;
  const cx = skyCanvas.getContext('2d')!;
  const grad = cx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, topColor);
  grad.addColorStop(0.4, midColor);
  grad.addColorStop(0.55, horizonColor);
  grad.addColorStop(0.7, '#d4cfc4');
  grad.addColorStop(1.0, '#b8b0a0');
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 4, 512);
  refreshBackgroundTexture(skyTexture);
}

// Create a canvas-based floor texture
export function createFloorTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const cx = c.getContext('2d')!;
  // Hardwood pattern
  cx.fillStyle = '#c4a882';
  cx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 32) {
    for (let x = 0; x < size; x += 64) {
      const offset = (y / 32) % 2 === 0 ? 0 : 32;
      cx.fillStyle = y % 64 < 32 ? '#b89b72' : '#d4b892';
      cx.fillRect(x + offset, y, 62, 30);
      cx.strokeStyle = '#a08060';
      cx.lineWidth = 0.5;
      cx.strokeRect(x + offset, y, 62, 30);
    }
  }
  const tex = ownColorCanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

/** The sky: a gradient canvas used as the scene's equirectangular background. */
export function createSky(): { skyCanvas: HTMLCanvasElement; skyTexture: THREE.CanvasTexture } {
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 4; skyCanvas.height = 512;
  const cx = skyCanvas.getContext('2d')!;
  const grad = cx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#4a90d9');
  grad.addColorStop(0.3, '#87ceeb');
  grad.addColorStop(0.5, '#b8ddf0');
  grad.addColorStop(0.55, '#f0ece4');
  grad.addColorStop(0.7, '#d4cfc4');
  grad.addColorStop(1.0, '#b8b0a0');
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 4, 512);
  const skyTexture = ownColorCanvasTexture(skyCanvas);
  // Use as scene background (maps onto equirectangular projection)
  skyTexture.mapping = THREE.EquirectangularReflectionMapping;
  return { skyCanvas, skyTexture };
}

/** A subtle concrete texture with a grid, for a square ground `groundSize` cm wide. */
export function createGroundTexture(groundSize: number): THREE.CanvasTexture {
  const groundCanvas = document.createElement('canvas');
  groundCanvas.width = 1024; groundCanvas.height = 1024;
  const gctx = groundCanvas.getContext('2d')!;
  // Base concrete color with noise
  gctx.fillStyle = '#c8c2b8';
  gctx.fillRect(0, 0, 1024, 1024);
  // Add subtle noise for concrete feel
  for (let i = 0; i < 30000; i++) {
    const nx = Math.random() * 1024;
    const ny = Math.random() * 1024;
    const v = 180 + Math.random() * 30;
    gctx.fillStyle = `rgba(${v},${v-5},${v-12},0.15)`;
    gctx.fillRect(nx, ny, 2, 2);
  }
  // Grid lines every 128px (= 500cm real-world at current repeat)
  gctx.strokeStyle = 'rgba(0,0,0,0.08)';
  gctx.lineWidth = 1;
  const gridStep = 128;
  for (let x = 0; x <= 1024; x += gridStep) {
    gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, 1024); gctx.stroke();
  }
  for (let y = 0; y <= 1024; y += gridStep) {
    gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(1024, y); gctx.stroke();
  }
  // Thicker lines every 4 grid cells (= 2000cm / 20m)
  gctx.strokeStyle = 'rgba(0,0,0,0.15)';
  gctx.lineWidth = 2;
  for (let x = 0; x <= 1024; x += gridStep * 4) {
    gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, 1024); gctx.stroke();
  }
  for (let y = 0; y <= 1024; y += gridStep * 4) {
    gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(1024, y); gctx.stroke();
  }
  const groundTex = ownColorCanvasTexture(groundCanvas);
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(groundSize / 4000, groundSize / 4000);
  return groundTex;
}

/** Adds the lights to `scene`: ambient, sky/ground hemisphere, the sun (casts shadows), a fill and a rim light. */
export function createSceneLights(scene: THREE.Scene) {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
  scene.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x8b7355, 0.4);
  scene.add(hemiLight);

  // Key light (sun)
  const sunLight = new THREE.DirectionalLight(0xfff8e7, 1.0);
  sunLight.position.set(500, 1200, 800);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 1024;
  sunLight.shadow.mapSize.height = 1024;
  sunLight.shadow.camera.left = -1500;
  sunLight.shadow.camera.right = 1500;
  sunLight.shadow.camera.top = 1500;
  sunLight.shadow.camera.bottom = -1500;
  sunLight.shadow.bias = -0.0005;
  scene.add(sunLight);

  // Fill light — softer, opposite side to reduce harsh shadows
  const fillLight = new THREE.DirectionalLight(0xc8d8f0, 0.4);
  fillLight.position.set(-600, 800, -400);
  scene.add(fillLight);

  // Rim/back light for depth
  const rimLight = new THREE.DirectionalLight(0xffe4c4, 0.25);
  rimLight.position.set(-200, 600, 1000);
  scene.add(rimLight);
  return { ambientLight, hemiLight, sunLight, fillLight, rimLight };
}

/** Apply an astronomical SolarPosition to the 3D viewer's lights and sky gradient. */
export function applySolarStudyToLights(
  lights: { ambientLight?: THREE.AmbientLight; hemiLight?: THREE.HemisphereLight; sunLight?: THREE.DirectionalLight; fillLight?: THREE.DirectionalLight; rimLight?: THREE.DirectionalLight },
  skyCanvas: HTMLCanvasElement,
  skyTexture: THREE.CanvasTexture,
  solar: { isDaylight: boolean; altitudeDeg: number; sunVector3D: { x: number; y: number; z: number }; sunColorHex: number; sunIntensity: number; ambientIntensity: number },
) {
  if (lights.sunLight) {
    lights.sunLight.position.set(solar.sunVector3D.x, solar.sunVector3D.y, solar.sunVector3D.z);
    lights.sunLight.color.setHex(solar.sunColorHex);
    lights.sunLight.intensity = solar.sunIntensity;
  }
  if (lights.ambientLight) lights.ambientLight.intensity = solar.ambientIntensity;
  if (lights.hemiLight) lights.hemiLight.intensity = solar.isDaylight ? 0.4 : 0.1;
  if (lights.fillLight) lights.fillLight.intensity = solar.isDaylight ? 0.35 : 0.05;
  if (lights.rimLight) lights.rimLight.intensity = solar.isDaylight ? 0.2 : 0.05;
  if (!solar.isDaylight) updateSkyGradient(skyCanvas, skyTexture, '#0a0a2e', '#141432', '#1a1a3e');
  else if (solar.altitudeDeg < 15) updateSkyGradient(skyCanvas, skyTexture, '#2d1b69', '#c84e3c', '#f4a460');
  else if (solar.altitudeDeg < 35) updateSkyGradient(skyCanvas, skyTexture, '#f5a86c', '#fdd89b', '#ffe8c0');
  else updateSkyGradient(skyCanvas, skyTexture, '#3a7bd5', '#87ceeb', '#c8e8f8');
}
