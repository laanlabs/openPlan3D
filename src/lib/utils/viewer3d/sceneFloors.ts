// Columns, the stairwell under an open room, and the other floors of a stacked view. Moved out of
// ThreeViewer.svelte unchanged; the scene group and the project's floors are parameters.
import * as THREE from 'three';
import type { Floor } from '$lib/models/types';
import { getWallStartHeight, getWallEndHeight } from '$lib/models/types';
import { createRoomSlabGeometry } from '$lib/utils/roomSlabGeometry';
import { roomHoles } from '$lib/utils/roomNesting';
import { createSlopedBoxGeometry } from '$lib/utils/slopedWallGeometry';
import { wallProfileSpans } from '$lib/utils/wallProfiles';
import { stackedFloorMaterial, type StackedFloorsStyle } from '$lib/utils/floorStack';
import type { StairwellView } from '$lib/utils/stairwell';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import { DEPTH_ORDER, depthOffset } from '$lib/utils/depthOrder';
import { columnGeometry } from '$lib/utils/columnGeometry';
import { ownColorCanvasTexture } from '$lib/utils/viewerTextures';
import type { PickTag } from '$lib/utils/viewerPicking';
import { buildStairs } from './sceneStairs';
import { openingOutlines, stairsArrivingFromAbove } from '$lib/utils/stairOpenings';
import { floorElevations } from '$lib/utils/floors';
import { cutSlabGeometry, cutsRoom } from './cutSlab';
import { WALL_THICKNESS } from './sceneWalls';

/** The active floor's columns, selectable. */
export function buildColumns(floor: Floor, wallGroup: THREE.Group) {
  if (!floor.columns) return;
  for (const col of floor.columns) {
    const h = col.height || 280;
    const mat = new THREE.MeshStandardMaterial({ color: col.color || '#cccccc', roughness: 0.7, ...depthOffset(DEPTH_ORDER.column) });
    const mesh = new THREE.Mesh(columnGeometry(col), mat);
    mesh.position.set(col.position.x, h / 2, col.position.y);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.pick = { kind: 'column', id: col.id } satisfies PickTag;
    wallGroup.add(mesh);
  }
}

/** The floor of the well below an "Open to floor below" room, its sides, and the stairs that stand in it.
 *  The caller cuts the ground away first. `projectFloors` are the project's floors, for the stairs' rise. */
export function buildStairwellBelow(view: StairwellView, wallGroup: THREE.Group, projectFloors: Floor[] | undefined) {
  const below = -view.depth;
  for (const opening of view.openings) {
    const shape = new THREE.Shape(opening.map(p => new THREE.Vector2(p.x, -p.y)));
    const bottom = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 }));
    bottom.userData.renderMaterial = 'floor';
    bottom.rotation.x = -Math.PI / 2;
    bottom.position.y = below;
    bottom.receiveShadow = true;
    wallGroup.add(bottom);
    // The well's sides, from the floor below up to the ground, seen from inside or out.
    const sideMat = new THREE.MeshStandardMaterial({ color: 0xe7e3dc, roughness: 0.95, side: THREE.DoubleSide });
    opening.forEach((a, i) => {
      const b = opening[(i + 1) % opening.length], length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1) return;
      const side = new THREE.Mesh(new THREE.PlaneGeometry(length, view.depth - 1), sideMat);
      side.position.set((a.x + b.x) / 2, below + (view.depth - 1) / 2, (a.y + b.y) / 2);
      side.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
      side.receiveShadow = true;
      wallGroup.add(side);
    });
  }
  const firstBelow = wallGroup.children.length;
  if (view.stairs.length) {
    const floor = { ...view.below, stairs: view.stairs };
    buildStairs(projectFloors ?? [floor], floor, wallGroup, below);
  }
  // They belong to the floor below, so nothing here selects them.
  for (const child of wallGroup.children.slice(firstBelow)) delete child.userData.pick;
}

/** On the active floor alone, the Down stairs of floors above that land on it, at the height they come from.
 *  They belong to the other floor, so nothing here selects them. */
export function buildArrivingStairs(projectFloors: Floor[], floorId: string, wallGroup: THREE.Group) {
  const arriving = stairsArrivingFromAbove(projectFloors, floorId);
  if (!arriving.length) return;
  const elevations = floorElevations(projectFloors), here = elevations.find(entry => entry.floor.id === floorId)?.elevation ?? 0;
  const first = wallGroup.children.length;
  for (const { floor, elevation } of elevations) {
    const stairs = arriving.filter(entry => entry.floorId === floor.id).map(entry => entry.source);
    if (stairs.length) buildStairs(projectFloors, { ...floor, stairs }, wallGroup, elevation - here);
  }
  for (const child of wallGroup.children.slice(first)) delete child.userData.pick;
}

/** A floating name label beside a stacked floor. */
export function addFloorLabel(wallGroup: THREE.Group, name: string, yOffset: number, labelX: number, labelZ: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 48;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.roundRect(0, 0, 256, 48, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(name, 128, 32);

  const tex = ownColorCanvasTexture(canvas);
  const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(spriteMat);

  sprite.position.set(labelX, yOffset + 130, labelZ);
  sprite.scale.set(200, 40, 1);
  wallGroup.add(sprite);
}

/** Build another floor's walls, slabs and columns into a group at a Y offset, translucent or solid.
 *  `projectFloors` are the project's floors, for the stairs' rise. */
export function buildFloorIntoGroup(floor: Floor, group: THREE.Group, yOffset: number, style: StackedFloorsStyle, projectFloors: Floor[] | undefined) {
  const look = stackedFloorMaterial(style);
  const stackedMat = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({
    color, roughness, ...look, ...depthOffset(DEPTH_ORDER.interiorWall)
  });

  const defaultInteriorMat = stackedMat(0xffffff);
  const defaultExteriorMat = stackedMat(0xd4cfc9, 0.85);

  for (const sourceWall of floor.walls) {
    for (const span of wallProfileSpans(sourceWall, floor.doors.filter(d => d.wallId === sourceWall.id), floor.windows.filter(w => w.wallId === sourceWall.id))) {
      const wall = { ...sourceWall, ...span };
      const dx = wall.end.x - wall.start.x;
      const dy = wall.end.y - wall.start.y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;

      const startH = getWallStartHeight(wall);
      const endH = getWallEndHeight(wall);
      const t = Math.max(wall.thickness, WALL_THICKNESS);
      const angle = Math.atan2(dy, dx);
      const cx = (wall.start.x + wall.end.x) / 2;
      const cy = (wall.start.y + wall.end.y) / 2;

      const segments = span.segments;

      const materials = [
        defaultExteriorMat, defaultExteriorMat,
        defaultInteriorMat, defaultInteriorMat,
        defaultInteriorMat, defaultExteriorMat,
      ];

      for (const seg of segments) {
        const geo = createSlopedBoxGeometry(seg.width, t, seg.bottomY, seg.topYLeft, seg.topYRight);
        const mesh = new THREE.Mesh(geo, materials);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const localX = seg.offsetX - len / 2;
        mesh.position.set(
          cx + localX * Math.cos(angle),
          yOffset,
          cy + localX * Math.sin(angle)
        );
        mesh.rotation.y = -angle;
        mesh.userData.renderMaterial = 'wall';
        group.add(mesh);
      }
  }

  }
  // Match active-floor footprints instead of bridging recesses and separate rooms.
  const rooms = resolveRoomGeometry(floor);
  const holes = roomHoles(rooms.map(r => r.polygon));
  const stairOpenings = openingOutlines(projectFloors, floor.id);
  for (const [index, { room, polygon }] of rooms.entries()) {
    if (room.floorOpening) continue;
    const cuts = cutsRoom(polygon, stairOpenings);
    const geometry = cuts.length ? cutSlabGeometry(polygon, holes[index], cuts, floor.slabThickness)
      : createRoomSlabGeometry(polygon, floor.slabThickness, holes[index]);
    if (!geometry) continue;
    const slab = new THREE.Mesh(geometry, stackedMat(0xcccccc, 0.95));
    slab.userData.renderMaterial = 'floor';
    slab.position.y = yOffset;
    slab.receiveShadow = true;
    group.add(slab);
  }

  // Stairs, drawn like the rest of a reference floor (translucent or solid)
  buildStairs(projectFloors ?? [floor], floor, group, yOffset, look.opacity);

  // Columns
  if (floor.columns) {
    for (const col of floor.columns) {
      const h = col.height || 280;
      const mat = new THREE.MeshStandardMaterial({ color: col.color || '#cccccc', roughness: 0.7, ...look, ...depthOffset(DEPTH_ORDER.column) });
      const mesh = new THREE.Mesh(columnGeometry(col), mat);
      mesh.position.set(col.position.x, h / 2 + yOffset, col.position.y);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }
}
