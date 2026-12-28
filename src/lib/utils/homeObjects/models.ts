import * as THREE from 'three';
import type { FurnitureDef } from '../furnitureCatalog';
import { cylinder, mat, shade, steel, type SetModelBuilder } from '../setObjects/kit3d';
import { BIDET, CORNER_SOFA } from './icons';

/**
 * App-drawn 3D shapes of General (home) objects kept outside furnitureModels3d.ts, which is at its
 * size limit. Same box as setObjects/kit3d.ts: x across, y up from the floor, the back at −d/2.
 */

/** A box filling x0…x1, y0…y1, z0…z1. */
function span(group: THREE.Group, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], material: THREE.Material): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]), material);
  mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  group.add(mesh);
}

/**
 * Shown until loungeSofaCorner.glb has loaded, and laid out like it (CORNER_SOFA): backs along the
 * back and the right side, the long run on the left, the return coming forward on the right.
 */
const cornerSofa: SetModelBuilder = (group, w, d, h, color) => {
  const { back, arm, runDepth, returnStart } = CORNER_SOFA;
  const left = -w / 2, right = w / 2, rear = -d / 2, front = d / 2;
  const seatLeft = left + w * arm, seatRear = rear + d * back, seatRight = right - w * back, seatFront = front - d * arm;
  const notchX = left + w * returnStart, notchZ = rear + d * runDepth;
  const frame = mat(shade(color, 0.8)), cushion = mat(color), upright = mat(shade(color, 0.9));
  const base = [0, h * 0.3] as const, seat = [h * 0.3, h * 0.5] as const, gap = Math.min(w, d) * 0.006;
  // Long run and return: a plinth with seat cushions on it.
  span(group, [seatLeft, seatRight], base, [seatRear, notchZ], frame);
  span(group, [notchX, seatRight], base, [notchZ, seatFront], frame);
  const middle = (seatLeft + notchX) / 2, half = (notchZ + seatFront) / 2;
  span(group, [seatLeft, middle - gap], seat, [seatRear, notchZ], cushion);
  span(group, [middle + gap, notchX - gap], seat, [seatRear, notchZ], cushion);
  span(group, [notchX + gap, seatRight], seat, [seatRear, notchZ - gap], cushion);
  span(group, [notchX + gap, seatRight], seat, [notchZ + gap, half - gap], cushion);
  span(group, [notchX + gap, seatRight], seat, [half + gap, seatFront], cushion);
  // Backs.
  span(group, [left, right], [0, h], [rear, seatRear], upright);
  span(group, [seatRight, right], [0, h], [seatRear, front], upright);
  // Arms.
  span(group, [left, seatLeft], [0, h * 0.8], [seatRear, notchZ], upright);
  span(group, [notchX, seatRight], [0, h * 0.8], [seatFront, front], upright);
};

/** A floor-standing bidet: a ceramic bowl with a rim on a tapering foot, a tap deck against the wall and a mixer tap. */
const bidet: SetModelBuilder = (group, w, d, h, color) => {
  const { deckHalfWidth, deckDepth, tapZ, handleX } = BIDET;
  const ceramic = mat(shade(color, 1.6), 0.2, 0.1);
  ceramic.side = THREE.DoubleSide; // The basin is the inside of the same surface.
  const rimY = h * 0.84;
  // Radius (a share of the half-width) and height, from the foot up the outside, over the rim and down into the basin.
  const profile = [[0.62, 0], [0.66, h * 0.12], [0.8, h * 0.5], [0.97, h * 0.76], [1, h * 0.8], [0.98, rimY], [0.86, rimY],
    [0.8, h * 0.78], [0.6, h * 0.64], [0.12, h * 0.58], [0, h * 0.58]] as const;
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([radius, y]) => new THREE.Vector2(radius, y)), 32), ceramic);
  bowl.scale.set(w / 2, 1, d / 2);
  group.add(bowl);
  span(group, [-w * deckHalfWidth, w * deckHalfWidth], [0, rimY], [-d / 2, -d / 2 + d * deckDepth], ceramic);
  cylinder(group, Math.min(w, d) * 0.03, h * 0.012, 0, h * 0.586, d * 0.06, steel()); // drain
  // Mixer tap: a body on the deck, a spout reaching over the basin and a handle either side.
  const metal = steel(), spout = h * 0.03, body = Math.min(w, d) * 0.045;
  cylinder(group, body, h * 0.13, 0, rimY + h * 0.065, d * tapZ, metal);
  cylinder(group, spout, d * 0.18, 0, h - spout, d * (tapZ + 0.07), metal, 'z');
  for (const side of [-1, 1]) cylinder(group, body * 0.8, h * 0.07, side * w * handleX, rimY + h * 0.035, d * tapZ, metal);
};

const builders: Record<string, SetModelBuilder> = { sofa_l: cornerSofa, bidet };

export const hasHomeModel = (catalogId: string) => Object.hasOwn(builders, catalogId);

/** The app-drawn 3D shape of a home object listed here, standing on the floor. */
export function createHomeModel(catalogId: string, def: FurnitureDef): THREE.Group {
  const group = new THREE.Group();
  builders[catalogId](group, def.width, def.depth, def.height, def.color);
  group.traverse(child => {
    if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; }
  });
  return group;
}
