import * as THREE from 'three';
import type { Project } from '$lib/models/types';
import type { SolarStudyState } from '$lib/stores/solarStudy';
import { DEPTH_ORDER, depthOffset } from '$lib/utils/depthOrder';
import { TILE_SIZE, clampLat, latLonToWorldPx, tileUrl, type MapLayerMode } from '$lib/utils/solarMapUtils';

export const TERRAIN_GRID_TILES = 5;
export const MIN_TERRAIN_ZOOM = 17;
export const MAX_TERRAIN_ZOOM = 19;

export interface TerrainTileSpec {
  x: number;
  y: number;
  drawX: number;
  drawY: number;
  url: string;
}

export interface TerrainMosaicSpec {
  zoom: number;
  gridSize: number;
  canvasPx: number;
  groundSizeCm: number;
  tiles: TerrainTileSpec[];
}

export function metersPerPixel(latitude: number, zoom: number): number {
  const safeLat = clampLat(latitude);
  return (156543.03392 * Math.cos((safeLat * Math.PI) / 180)) / 2 ** zoom;
}

export function buildTerrainMosaicSpec(
  latitude: number,
  longitude: number,
  zoom: number,
  mode: MapLayerMode,
  gridTiles = TERRAIN_GRID_TILES,
): TerrainMosaicSpec {
  const safeZoom = Math.max(MIN_TERRAIN_ZOOM, Math.min(MAX_TERRAIN_ZOOM, Math.round(zoom)));
  const count = 2 ** safeZoom;
  const gridSize = Math.max(1, Math.floor(gridTiles));
  const half = Math.floor(gridSize / 2);
  const canvasPx = gridSize * TILE_SIZE;
  const centerPx = latLonToWorldPx(latitude, longitude, safeZoom);
  const cxTile = Math.floor(centerPx.x / TILE_SIZE);
  const cyTile = Math.floor(centerPx.y / TILE_SIZE);

  const tiles: TerrainTileSpec[] = [];
  for (let dy = -half; dy <= half; dy++) {
    const ty = cyTile + dy;
    if (ty < 0 || ty >= count) continue;
    for (let dx = -half; dx <= half; dx++) {
      const tx = cxTile + dx;
      const wrappedX = ((tx % count) + count) % count;
      tiles.push({
        x: wrappedX,
        y: ty,
        drawX: tx * TILE_SIZE - centerPx.x + canvasPx / 2,
        drawY: ty * TILE_SIZE - centerPx.y + canvasPx / 2,
        url: tileUrl(mode, safeZoom, wrappedX, ty),
      });
    }
  }

  const groundSizeCm = Math.round(canvasPx * metersPerPixel(latitude, safeZoom) * 100);
  return { zoom: safeZoom, gridSize, canvasPx, groundSizeCm, tiles };
}

export function computePlanCenter(project: Project | null): { x: number; z: number } {
  const floor = project?.floors.find((f) => f.id === project.activeFloorId);
  const walls = floor?.walls ?? [];
  if (walls.length === 0) return { x: 0, z: 0 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const w of walls) {
    for (const p of [w.start, w.end]) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }
  if (!Number.isFinite(minX)) return { x: 0, z: 0 };
  return { x: (minX + maxX) / 2, z: (minY + maxY) / 2 };
}

interface TerrainHandle {
  group: THREE.Group;
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  tileKey: string;
  groundSizeCm: number;
  requestId: number;
}

const terrainByScene = new WeakMap<THREE.Scene, TerrainHandle>();

function createTerrainHandle(scene: THREE.Scene, groundSizeCm: number, canvasPx: number): TerrainHandle {
  const canvas = document.createElement('canvas');
  canvas.width = canvasPx;
  canvas.height = canvasPx;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, canvasPx, canvasPx);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  const material = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.95,
    metalness: 0,
    side: THREE.DoubleSide,
    transparent: true,
    ...depthOffset(DEPTH_ORDER.basePlane),
  });

  const geometry = new THREE.PlaneGeometry(groundSizeCm, groundSizeCm);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'solar-satellite-terrain';
  group.add(mesh);
  scene.add(group);

  const handle: TerrainHandle = {
    group,
    mesh,
    material,
    canvas,
    texture,
    tileKey: '',
    groundSizeCm,
    requestId: 0,
  };
  terrainByScene.set(scene, handle);
  return handle;
}

function drawEdgeFade(ctx: CanvasRenderingContext2D, size: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const r = size / 2;
  const grad = ctx.createRadialGradient(r, r, r * 0.72, r, r, r * 0.99);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
}

export function syncSatelliteTerrain(
  scene: THREE.Scene | undefined,
  siteFloor: THREE.Mesh | undefined,
  state: SolarStudyState,
  project: Project | null,
  onDirty: () => void,
): void {
  if (!scene) return;
  const existing = terrainByScene.get(scene);

  if (!state.terrain3dEnabled) {
    if (existing) existing.group.visible = false;
    if (siteFloor) siteFloor.visible = true;
    return;
  }

  if (siteFloor) siteFloor.visible = false;

  const spec = buildTerrainMosaicSpec(
    state.latitude,
    state.longitude,
    state.terrain3dZoom,
    state.terrain3dMode,
  );
  const handle = existing ?? createTerrainHandle(scene, spec.groundSizeCm, spec.canvasPx);
  handle.group.visible = true;

  if (handle.groundSizeCm !== spec.groundSizeCm) {
    handle.mesh.geometry.dispose();
    handle.mesh.geometry = new THREE.PlaneGeometry(spec.groundSizeCm, spec.groundSizeCm);
    handle.groundSizeCm = spec.groundSizeCm;
  }

  const center = computePlanCenter(project);
  const northAngleDeg = project?.north?.angle ?? 0;
  handle.group.position.set(
    center.x + state.terrain3dOffsetXM * 100,
    0.35,
    center.z + state.terrain3dOffsetZM * 100,
  );
  handle.group.rotation.y = ((northAngleDeg + state.terrain3dRotationDeg) * Math.PI) / 180;

  const key = `${state.terrain3dMode}|${spec.zoom}|${state.latitude.toFixed(5)}|${state.longitude.toFixed(5)}`;
  if (handle.tileKey === key) return;
  handle.tileKey = key;
  const reqId = ++handle.requestId;

  const ctx = handle.canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, spec.canvasPx, spec.canvasPx);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, spec.canvasPx, spec.canvasPx);
  handle.texture.needsUpdate = true;
  onDirty();

  let loadedCount = 0;
  const total = spec.tiles.length;
  for (const tile of spec.tiles) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (handle.requestId !== reqId) return;
      ctx.drawImage(img, tile.drawX, tile.drawY, TILE_SIZE, TILE_SIZE);
      loadedCount += 1;
      if (loadedCount === total) drawEdgeFade(ctx, spec.canvasPx);
      handle.texture.needsUpdate = true;
      onDirty();
    };
    img.onerror = () => {
      if (handle.requestId !== reqId) return;
      loadedCount += 1;
      if (loadedCount === total) {
        drawEdgeFade(ctx, spec.canvasPx);
        handle.texture.needsUpdate = true;
        onDirty();
      }
    };
    img.src = tile.url;
  }
}
