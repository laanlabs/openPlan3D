import * as THREE from 'three';
import type { FurnitureDef } from '../furnitureCatalog';
import { cylinder, mat, shade, steel, type SetModelBuilder } from '../setObjects/kit3d';
import { BIDET, CORNER_SOFA } from './icons';
import { extraHomeModels } from './modelsExtra';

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

/** A wall panel radiator: a back rail against the wall, vertical fins and a valve at one end. */
const radiatorWall: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.35);
  const trim = mat(shade(color, 0.72), 0.5, 0.4);
  const back = -d / 2;
  // Back rail and top grille keep the fins inside the wall outline.
  span(group, [-w / 2, w / 2], [h * 0.04, h * 0.96], [back, back + d * 0.18], trim);
  span(group, [-w / 2, w / 2], [h * 0.92, h], [back + d * 0.08, d / 2], trim);
  const columns = Math.max(5, Math.round(w / 6));
  const margin = w * 0.035;
  const gap = w * 0.012;
  const width = (w - 2 * margin - gap * (columns - 1)) / columns;
  for (let i = 0; i < columns; i++) {
    const x0 = -w / 2 + margin + i * (width + gap);
    span(group, [x0, x0 + width], [0, h], [back + d * 0.28, d / 2], body);
  }
  // Bottom manifold and the valve with its knob.
  cylinder(group, Math.max(h * 0.022, 0.8), w * 0.92, 0, h * 0.06, d * 0.28, trim, 'x');
  cylinder(group, Math.max(h * 0.035, 1.2), d * 0.55, w * 0.45, h * 0.13, d * 0.1, steel(), 'z');
  cylinder(group, Math.max(h * 0.05, 1.5), h * 0.07, w * 0.45, h * 0.19, d * 0.1, steel());
};

/** A bathroom towel radiator: two rails and horizontal bars, in chrome. */
const towelRadiator: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.3, 0.7);
  const radius = Math.max(Math.min(w, d) * 0.09, 1);
  for (const side of [-1, 1]) {
    cylinder(group, radius, h, side * w * 0.43, h / 2, 0, metal);
    // Wall bracket behind each rail.
    span(group, [side * w * 0.43 - radius, side * w * 0.43 + radius], [h * 0.25, h * 0.3], [-d / 2, 0], steel());
    span(group, [side * w * 0.43 - radius, side * w * 0.43 + radius], [h * 0.7, h * 0.75], [-d / 2, 0], steel());
  }
  const bars = Math.max(5, Math.round(h / 15));
  for (let i = 0; i < bars; i++) {
    const y = h * (0.08 + 0.84 * i / (bars - 1));
    cylinder(group, radius * 0.72, w * 0.86, 0, y, 0, metal, 'x');
  }
};

const microwave: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.4, 0.55);
  const dark = mat(shade(color, 0.55), 0.5, 0.4);
  span(group, [-w / 2, w / 2], [h * 0.05, h], [-d / 2, d / 2], body);
  span(group, [-w * 0.42, w * 0.08], [h * 0.18, h * 0.84], [d / 2 - d * 0.05, d / 2], mat('#1f2937', 0.2, 0.2));
  span(group, [-w * 0.4, w * 0.06], [h * 0.32, h * 0.7], [d / 2 - d * 0.03, d / 2], mat('#334155', 0.2, 0.2));
  span(group, [w * 0.13, w * 0.17], [h * 0.22, h * 0.8], [d / 2 - d * 0.08, d / 2 - d * 0.02], steel());
  span(group, [w * 0.24, w * 0.44], [h * 0.16, h * 0.86], [d / 2 - d * 0.03, d / 2], dark);
  for (let i = 0; i < 3; i++) span(group, [w * 0.28, w * 0.4], [h * (0.64 - i * 0.17), h * (0.69 - i * 0.17)], [d / 2 - d * 0.015, d / 2], mat('#111827', 0.4, 0.2));
  for (const x of [-w * 0.38, w * 0.38]) span(group, [x - w * 0.04, x + w * 0.04], [0, h * 0.05], [-d * 0.4, -d * 0.3], dark);
};

const rangeHood: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.35, 0.75);
  const dark = mat(shade(color, 0.5), 0.4, 0.5);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], metal);
  span(group, [-w * 0.46, w * 0.46], [0, h * 0.18], [-d * 0.42, d * 0.42], dark);
  span(group, [-w * 0.44, w * 0.44], [h * 0.62, h * 0.8], [d / 2 - d * 0.05, d / 2], steel());
  for (let i = 0; i < 4; i++) span(group, [-w * 0.3 + i * w * 0.14, -w * 0.22 + i * w * 0.14], [h * 0.68, h * 0.75], [d / 2 - d * 0.02, d / 2], dark);
};

const crib: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const bar = mat(shade(color, 0.8), 0.6, 0.1);
  const mattress = mat('#f8fafc', 0.8, 0);
  const post = Math.max(w * 0.025, 1.2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * w * 0.47, z = sz * d * 0.45;
    span(group, [x - post / 2, x + post / 2], [0, h], [z - post / 2, z + post / 2], wood);
  }
  span(group, [-w * 0.45, w * 0.45], [h * 0.28, h * 0.38], [-d * 0.42, d * 0.42], mattress);
  for (const z of [-d * 0.45, d * 0.45]) span(group, [-w * 0.47, w * 0.47], [h * 0.86, h * 0.94], [z - post * 0.35, z + post * 0.35], wood);
  for (const x of [-w * 0.47, w * 0.47]) span(group, [x - post * 0.35, x + post * 0.35], [h * 0.86, h * 0.94], [-d * 0.45, d * 0.45], wood);
  const frontBars = Math.max(5, Math.round(w / 18));
  for (let i = 1; i < frontBars; i++) {
    const x = -w * 0.45 + (w * 0.9 * i) / frontBars;
    for (const z of [-d * 0.45, d * 0.45]) span(group, [x - 0.5, x + 0.5], [h * 0.38, h * 0.86], [z - post * 0.2, z + post * 0.2], bar);
  }
  const sideBars = Math.max(3, Math.round(d / 18));
  for (let i = 1; i < sideBars; i++) {
    const z = -d * 0.45 + (d * 0.9 * i) / sideBars;
    for (const x of [-w * 0.47, w * 0.47]) span(group, [x - post * 0.2, x + post * 0.2], [h * 0.38, h * 0.86], [z - 0.5, z + 0.5], bar);
  }
};

const changingTable: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const pad = mat('#f8fafc', 0.8, 0);
  const rail = mat(shade(color, 0.75), 0.5, 0.2);
  span(group, [-w / 2, w / 2], [h * 0.04, h * 0.7], [-d / 2, d / 2], wood);
  for (let i = 0; i < 2; i++) span(group, [-w * 0.42, w * 0.42], [h * (0.16 + i * 0.25), h * (0.26 + i * 0.25)], [d / 2 - d * 0.03, d / 2], rail);
  span(group, [-w / 2, w / 2], [h * 0.7, h * 0.76], [-d / 2, d / 2], wood);
  span(group, [-w * 0.43, w * 0.43], [h * 0.76, h * 0.88], [-d * 0.4, d * 0.4], pad);
  for (const x of [-w * 0.47, w * 0.47]) span(group, [x - w * 0.03, x + w * 0.03], [h * 0.76, h], [-d / 2, d / 2], rail);
};

const bathroomVanity: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.6, 0.1);
  const top = mat('#f8fafc', 0.3, 0.1);
  const bowl = mat('#e2e8f0', 0.2, 0.1);
  const metal = steel();
  span(group, [-w / 2, w / 2], [h * 0.04, h * 0.78], [-d / 2, d / 2], wood);
  span(group, [-w / 2, w / 2], [h * 0.78, h * 0.87], [-d / 2, d / 2], top);
  cylinder(group, Math.min(w, d) * 0.28, h * 0.02, 0, h * 0.86, -d * 0.06, bowl);
  cylinder(group, Math.max(w * 0.012, 0.6), h * 0.12, 0, h * 0.93, -d * 0.3, metal);
  cylinder(group, Math.max(w * 0.012, 0.6), d * 0.12, 0, h * 0.985, -d * 0.24, metal, 'z');
  for (let i = 0; i < 2; i++) span(group, [-w * 0.38, w * 0.38], [h * (0.2 + i * 0.28), h * (0.22 + i * 0.28)], [d / 2 - d * 0.03, d / 2], metal);
};

const towelRail: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.3, 0.7);
  for (const x of [-w * 0.43, w * 0.43]) span(group, [x - 1, x + 1], [0, h], [-d / 2, -d * 0.15], steel());
  cylinder(group, Math.max(h * 0.22, 0.8), w * 0.9, 0, h * 0.5, -d * 0.05, metal, 'x');
};

const coatRack: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const metal = steel();
  cylinder(group, Math.min(w, d) * 0.35, h * 0.04, 0, h * 0.02, 0, wood);
  cylinder(group, Math.max(w * 0.028, 1), h * 0.96, 0, h * 0.52, 0, wood);
  for (const dir of [-1, 1]) {
    cylinder(group, Math.max(w * 0.012, 0.6), w * 0.38, dir * w * 0.19, h * 0.9, 0, metal, 'x');
    cylinder(group, Math.max(d * 0.012, 0.6), d * 0.38, 0, h * 0.9, dir * d * 0.19, metal, 'z');
  }
  cylinder(group, Math.max(w * 0.04, 1.4), h * 0.05, 0, h * 0.97, 0, wood);
};

const shoeRack: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const shelf = mat(shade(color, 0.7), 0.6, 0.1);
  for (const x of [-w * 0.47, w * 0.47]) span(group, [x - w * 0.025, x + w * 0.025], [0, h], [-d / 2, d / 2], wood);
  span(group, [-w / 2, w / 2], [h * 0.86, h], [-d / 2, d / 2], wood);
  for (const y of [h * 0.08, h * 0.48]) span(group, [-w * 0.46, w * 0.46], [y, y + h * 0.06], [-d * 0.46, d * 0.46], shelf);
  span(group, [-w * 0.02, w * 0.02], [h * 0.14, h * 0.86], [-d * 0.46, d * 0.46], wood);
};

const airConditionerIndoor: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.35, 0.2);
  const trim = mat(shade(color, 0.8), 0.5, 0.2);
  const vent = mat('#334155', 0.3, 0.1);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], body);
  span(group, [-w * 0.46, w * 0.46], [h * 0.04, h * 0.24], [d / 2 - d * 0.08, d / 2], vent);
  for (let i = 1; i < 5; i++) span(group, [-w * 0.42, w * 0.42], [h * (0.32 + i * 0.1), h * (0.34 + i * 0.1)], [d / 2 - d * 0.03, d / 2], trim);
  span(group, [-w * 0.04, w * 0.04], [h * 0.56, h * 0.64], [d / 2 - d * 0.03, d / 2], mat('#38bdf8', 0.3, 0.1));
};

const airConditionerOutdoor: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.5, 0.4);
  const dark = mat(shade(color, 0.55), 0.4, 0.4);
  const metal = steel();
  const front = d / 2;
  span(group, [-w / 2, w / 2], [h * 0.05, h], [-d / 2, front - d * 0.06], body);
  for (const x of [-w * 0.38, w * 0.38]) span(group, [x - w * 0.04, x + w * 0.04], [0, h * 0.05], [-d * 0.42, d * 0.3], dark);
  cylinder(group, Math.min(w, h) * 0.32, d * 0.06, -w * 0.14, h * 0.58, front - d * 0.03, dark, 'z');
  cylinder(group, Math.min(w, h) * 0.08, d * 0.07, -w * 0.14, h * 0.58, front - d * 0.03, metal, 'z');
  for (let i = 0; i < 4; i++) span(group, [w * 0.2, w * 0.42], [h * (0.22 + i * 0.16), h * (0.26 + i * 0.16)], [front - d * 0.04, front], dark);
};

const boiler: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.4, 0.4);
  const panel = mat('#f8fafc', 0.35, 0.2);
  const dark = mat(shade(color, 0.55), 0.5, 0.3);
  const metal = steel();
  span(group, [-w / 2, w / 2], [h * 0.06, h], [-d / 2, d / 2], body);
  span(group, [-w * 0.4, w * 0.4], [h * 0.16, h * 0.86], [d / 2 - d * 0.06, d / 2], panel);
  span(group, [-w * 0.1, w * 0.1], [h * 0.7, h * 0.78], [d / 2 - d * 0.03, d / 2], dark);
  span(group, [-w * 0.3, w * 0.3], [h * 0.18, h * 0.22], [d / 2 - d * 0.03, d / 2], metal);
  for (const x of [-w * 0.25, w * 0.25]) cylinder(group, Math.max(w * 0.025, 0.7), h * 0.06, x, h * 0.03, 0, metal);
};

const thermostat: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.35, 0.15);
  const dark = mat('#0f172a', 0.3, 0.1);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], body);
  span(group, [-w * 0.32, w * 0.32], [h * 0.32, h * 0.74], [d / 2 - d * 0.07, d / 2], dark);
  span(group, [-w * 0.1, w * 0.1], [h * 0.48, h * 0.58], [d / 2 - d * 0.02, d / 2], mat('#38bdf8', 0.2, 0.1));
};

const builders: Record<string, SetModelBuilder> = {
  sofa_l: cornerSofa,
  bidet,
  radiator_wall: radiatorWall,
  towel_radiator: towelRadiator,
  microwave,
  range_hood: rangeHood,
  crib,
  changing_table: changingTable,
  bathroom_vanity: bathroomVanity,
  towel_rail: towelRail,
  coat_rack: coatRack,
  shoe_rack: shoeRack,
  air_conditioner_indoor: airConditionerIndoor,
  air_conditioner_outdoor: airConditionerOutdoor,
  boiler,
  thermostat,
  ...extraHomeModels,
};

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
