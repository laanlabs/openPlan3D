/** Lazy GLB furniture with an immediate procedural fallback. */
import * as THREE from 'three';
import { createFurnitureModel } from './furnitureModels3d';
import { getCatalogItem, type FurnitureDef } from './furnitureCatalog';
import type { FurnitureItem, Project } from '$lib/models/types';
import { getModelFile, getToggleModelFile } from './furnitureModelFiles';
import { placedFurnitureY } from './furnitureElevation';
import { furnitureFinishes } from './furnitureFinishes';
import { disposeModel, isModelDisposed, loadCatalogModel, releaseWithModel } from './furnitureModelResources';
import type { DepthOffset } from './depthOrder';

export interface FurnitureAppearance { color?: string; material?: string; ghost?: boolean; depthOffset?: DepthOffset }

function applyAppearance(model: THREE.Group, appearance: FurnitureAppearance, tint: boolean) {
  const seen = new Set<THREE.Material>();
  model.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      if (seen.has(material)) continue;
      seen.add(material);
      if (appearance.depthOffset) Object.assign(material, appearance.depthOffset);
      if (!(material instanceof THREE.MeshStandardMaterial)) continue;
      // A tint keeps the source model's texture and contrasting material detail.
      if (tint && appearance.color) material.color.multiply(new THREE.Color(appearance.color));
      const finish = appearance.material && Object.hasOwn(furnitureFinishes, appearance.material) ? furnitureFinishes[appearance.material] : undefined;
      if (finish) {
        material.roughness = finish.roughness; material.metalness = finish.metalness;
        if (finish.opacity !== undefined) {
          material.opacity *= finish.opacity; material.transparent = true; material.depthWrite = false;
        }
      }
      if (appearance.ghost) {
        material.transparent = true; material.opacity *= 0.5; material.depthWrite = false;
        material.emissive.set(0x4488ff); material.emissiveIntensity = 0.3;
      }
    }
  });
}

/** Match the complete model's footprint, center it, and place its bottom at zero.
 * Returns the scale applied, so a toggled alternate state can reuse it (see
 * `placeFurnitureModel`) instead of being independently fit to the same box. */
export function fitFurnitureModel(model: THREE.Group, def: FurnitureDef): THREE.Vector3 {
  const bounds = new THREE.Box3().setFromObject(model), size = bounds.getSize(new THREE.Vector3());
  if ([size.x, size.y, size.z, def.width, def.height, def.depth].some(value => !Number.isFinite(value) || value <= 0)) {
    throw new Error('Furniture model has invalid dimensions.');
  }
  const scale = new THREE.Vector3(def.width / size.x, def.height / size.y, def.depth / size.z);
  placeFurnitureModel(model, scale);
  return scale;
}

/** Apply an already-known scale, center the result on X/Z, and drop its bottom to zero.
 * Used to fit a toggled variant using the primary model's scale rather than refitting it
 * to the catalog box independently — a deeper "open" state would otherwise be squashed
 * back down to the closed state's depth. */
export function placeFurnitureModel(model: THREE.Group, scale: THREE.Vector3) {
  model.scale.copy(scale);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(center.x, bounds.min.y, center.z));
  model.updateMatrixWorld(true);
}

/** Like `placeFurnitureModel`, but anchors depth by the model's back (minimum-Z) edge
 * landing at `backZ`, instead of centering its depth like the default state. A toggled
 * state that isn't the same depth as the default (e.g. a bed that extends further out
 * when pulled down) has its extra depth almost entirely on one side, not centered
 * around the same point as the smaller state — centering both independently would
 * visibly shift the shared, physically-fixed part (a wall-mounted back panel) between
 * states instead of leaving it in place. X is still centered and Y still dropped to the
 * floor, since both states agreed on those. */
export function placeFurnitureModelAligned(model: THREE.Group, scale: THREE.Vector3, backZ: number) {
  model.scale.copy(scale);
  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const center = bounds.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.y -= bounds.min.y;
  model.position.z += backZ - bounds.min.z;
  model.updateMatrixWorld(true);
}

export function createFurnitureModelWithGLB(
  catalogId: string, def: FurnitureDef, onLoaded?: (model: THREE.Group) => void,
  appearance: FurnitureAppearance = {},
): THREE.Group {
  const container = new THREE.Group();
  container.name = `furniture_${catalogId}`;
  const procedural = createFurnitureModel(catalogId, def);
  applyAppearance(procedural, appearance, false);
  container.add(procedural);
  const file = getModelFile(catalogId);
  if (file) void loadCatalogModel(file).then(model => {
    if (!model) return;
    if (isModelDisposed(container)) { disposeModel(model); return; }
    let scale: THREE.Vector3;
    try {
      scale = fitFurnitureModel(model, def);
      applyAppearance(model, appearance, true);
    } catch {
      disposeModel(model);
      return; // The original fallback remains intact and usable.
    }
    container.remove(procedural); disposeModel(procedural);
    container.add(model);
    onLoaded?.(container);
    setUpToggleVariant(container, catalogId, def, appearance, model, scale);
  }).catch(error => { console.warn(`[FurnitureLoader] Model unavailable for ${catalogId}:`, error); });
  return container;
}

/** Lazily loads a second GLB state for furniture that has one (e.g. a murphy bed desk's
 * folded vs. pulled-down view) and wires up `container.userData.toggleFurnitureVariant()`
 * to flip between the two in place. The alternate model reuses the primary model's scale
 * and back-edge anchor (see `placeFurnitureModelAligned`) rather than being independently
 * fit or centered, since the two states are not expected to share the same depth — only
 * the same fixed back edge. Both states, once loaded, stay in memory so later clicks swap
 * instantly instead of reloading. */
function setUpToggleVariant(
  container: THREE.Group, catalogId: string, def: FurnitureDef, appearance: FurnitureAppearance,
  initialModel: THREE.Group, scale: THREE.Vector3,
) {
  const altFile = getToggleModelFile(catalogId);
  if (!altFile) return;
  const backZ = -def.depth / 2;
  let current = initialModel;
  let hidden: THREE.Group | null = null;
  let loading = false;
  releaseWithModel(container, () => { if (hidden) disposeModel(hidden); });
  container.userData.toggleFurnitureVariant = async () => {
    if (loading || isModelDisposed(container)) return;
    if (!hidden) {
      loading = true;
      const alt = await loadCatalogModel(altFile).catch(() => null);
      loading = false;
      if (isModelDisposed(container)) { if (alt) disposeModel(alt); return; }
      if (!alt) return;
      placeFurnitureModelAligned(alt, scale, backZ);
      applyAppearance(alt, appearance, true);
      hidden = alt;
    }
    const next = hidden;
    container.remove(current);
    container.add(next);
    hidden = current;
    current = next;
  };
}


/** Retain the procedural fallback until a verified project source is ready. */
function createProjectFurniture(item: FurnitureItem, def: FurnitureDef, project?: Project, onLoaded?: (model: THREE.Group) => void, depth?: DepthOffset) {
  const container = new THREE.Group();
  container.name = `furniture_${item.customModelId}`;
  const appearance = { color: item.color, material: item.material, depthOffset: depth };
  const fallback = createFurnitureModel(item.catalogId, def);
  applyAppearance(fallback, appearance, false); container.add(fallback);
  if (!project) return container;
  void import('$lib/services/customModelResources').then(async ({ acquireCustomModel }) => {
    if (isModelDisposed(container)) return;
    const lease = acquireCustomModel(project, item.customModelId!);
    releaseWithModel(container, lease.release);
    try {
      const model = await lease.model;
      if (!model) return;
      if (isModelDisposed(container)) { disposeModel(model); return; }
      try { fitFurnitureModel(model, def); applyAppearance(model, appearance, true); }
      catch { disposeModel(model); lease.release(); return; }
      container.remove(fallback); disposeModel(fallback); container.add(model);
      try { onLoaded?.(container); }
      catch (error) { console.warn('[FurnitureLoader] Custom model redraw failed:', error); }
    } catch (error) {
      lease.release();
      if (!isModelDisposed(container)) console.warn('[FurnitureLoader] Custom model unavailable:', error);
    }
  }).catch(error => {
    if (!isModelDisposed(container)) console.warn('[FurnitureLoader] Custom model loader unavailable:', error);
  });
  return container;
}

/** Build a saved item even when its original catalog is unavailable. */
export function createPlacedFurnitureModel(item: FurnitureItem, onLoaded?: (model: THREE.Group) => void, project?: Project, depth?: DepthOffset): THREE.Group | null {
  const catalog = getCatalogItem(item.catalogId);
  const custom = project?.customModels?.find(model => model.id === item.customModelId);
  if (catalog?.symbol && !item.customModelId) return null;
  const definition: FurnitureDef = {
    id: item.catalogId, name: custom?.name ?? 'Unknown furniture', category: 'Unknown', icon: '🪑',
    ...catalog,
    width: item.width ?? custom?.width ?? catalog?.width ?? 50,
    depth: item.depth ?? custom?.depth ?? catalog?.depth ?? 50,
    height: item.height ?? custom?.height ?? catalog?.height ?? 50,
    color: item.color ?? catalog?.color ?? '#888888',
  };
  const model = item.customModelId ? createProjectFurniture(item, definition, project, onLoaded, depth) : createFurnitureModelWithGLB(item.catalogId, definition, onLoaded, {
    color: item.color, material: item.material, depthOffset: depth,
  });
  model.position.set(item.position.x, placedFurnitureY(item), item.position.y);
  model.rotation.y = -item.rotation * Math.PI / 180;
  // The plan's Y scale is world Z; height uses the saved Z magnitude.
  model.scale.set(item.scale?.x ?? 1, Math.abs(item.scale?.z ?? 1), item.scale?.y ?? 1);
  return model;
}
