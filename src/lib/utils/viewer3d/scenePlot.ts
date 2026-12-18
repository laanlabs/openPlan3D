// The plot in the 3D view of all floors: the simple roof a floor may have and the plot boundary on the
// ground (issue #176). Both are read from the project file and shown only; nothing here can be selected.
import * as THREE from 'three';
import { get } from 'svelte/store';
import type { Floor, Point, Project } from '$lib/models/types';
import { stackedFloorMaterial, type StackedFloorsStyle } from '$lib/utils/floorStack';
import { DEPTH_ORDER, depthOffset } from '$lib/utils/depthOrder';
import { plotBoundary } from '$lib/utils/plotSite';
import { floorRoof, roofTriangles } from '$lib/utils/roofGeometry';
import { roofsShown } from '$lib/stores/roofView';
import { WALL_THICKNESS } from './sceneWalls';

/** Every roof has this one colour: a muted clay that reads as a roof beside the pale walls, by day and by night. Not a setting. */
export const ROOF_COLOR = 0x9a6b58;
/** A roof over a floor drawn as reference (every floor but the active one) is grey, like that floor's walls. */
export const REFERENCE_ROOF_COLOR = 0xb5b1aa;
/** The plot boundary: a dark slate line, drawn at its own colour whatever the light. */
export const PLOT_BOUNDARY_COLOR = 0x334155;
/** Centimetres above ground level (height 0): clear of the ground and the site floor under the plan. */
export const PLOT_BOUNDARY_HEIGHT = 3;
/** Dash and gap of the boundary line in plan centimetres. */
const BOUNDARY_DASH = 60, BOUNDARY_GAP = 30;

/**
 * The roof of `floor` as one mesh, its eaves on top of the floor's highest wall, or null when the
 * floor has no roof to draw. `reference` is how the floors other than the active one are drawn; such
 * a floor's roof takes their look and, like the rest of that floor, is flagged `userData.stackedFloor`
 * so that picking treats it as it treats the floor's walls. The active floor's roof (`reference`
 * null) carries no pick tag: a click passes through it to what stands below, as through a ceiling.
 */
export function buildRoof(floor: Floor, yOffset: number, reference: StackedFloorsStyle | null): THREE.Mesh | null {
  const roof = floorRoof(floor, WALL_THICKNESS);
  if (!roof) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(roofTriangles(roof.solid), 3));
  geometry.computeVertexNormals();
  // The underside lies in the plane of the wall tops and of a room's ceiling: the offset lets those win there.
  const material = new THREE.MeshStandardMaterial({ color: reference ? REFERENCE_ROOF_COLOR : ROOF_COLOR, roughness: 0.9,
    ...(reference ? stackedFloorMaterial(reference) : {}), ...depthOffset(DEPTH_ORDER.slab) });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = yOffset + roof.eaves;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData.roofOfFloor = floor.id;
  if (reference) mesh.userData.stackedFloor = true;
  return mesh;
}

/** The plot boundary as a closed dashed line just above the ground, or null without one. It answers no ray: nothing can be picked through or on it. */
export function buildPlotBoundary(boundary: readonly Point[] | null): THREE.Line | null {
  if (!boundary) return null;
  const outline = [...boundary, boundary[0]].map(point => new THREE.Vector3(point.x, PLOT_BOUNDARY_HEIGHT, point.y));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(outline),
    new THREE.LineDashedMaterial({ color: PLOT_BOUNDARY_COLOR, dashSize: BOUNDARY_DASH, gapSize: BOUNDARY_GAP }));
  line.computeLineDistances();
  line.userData.plotBoundary = true;
  line.raycast = () => {};
  return line;
}

/**
 * Adds to the stacked view what the plot has beyond its floors: a roof for every floor that has one
 * (unless the view's "Roofs" switch is off) and the plot boundary. `entries` are the stacked floors
 * with their elevations, `activeFloorId` the floor drawn in full, `style` the look of the others.
 * Everything is added to `root` itself, so it is disposed of with the rest of the scene.
 */
export function buildPlotScene(root: THREE.Group, project: Project, entries: readonly { floor: Floor; yOffset: number }[],
  activeFloorId: string, style: StackedFloorsStyle, withRoofs = get(roofsShown)) {
  if (withRoofs) for (const { floor, yOffset } of entries) {
    const roof = buildRoof(floor, yOffset, floor.id === activeFloorId ? null : style);
    if (roof) root.add(roof);
  }
  const boundary = buildPlotBoundary(plotBoundary(project));
  if (boundary) root.add(boundary);
}
