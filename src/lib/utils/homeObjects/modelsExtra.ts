import * as THREE from 'three';
import { cylinder, mat, shade, steel, type SetModelBuilder } from '../setObjects/kit3d';

/**
 * App-drawn 3D shapes of the second batch of General (home) objects. Kept beside
 * models.ts so both files stay within the source size budget.
 */
function span(group: THREE.Group, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], material: THREE.Material): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(x[1] - x[0], y[1] - y[0], z[1] - z[0]), material);
  mesh.position.set((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  group.add(mesh);
}

const kitchenIsland: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(shade(color, 0.75), 0.55, 0.1);
  const top = mat('#f8fafc', 0.3, 0.1);
  const dark = mat(shade(color, 0.5), 0.4, 0.1);
  span(group, [-w * 0.48, w * 0.48], [0, h * 0.9], [-d * 0.46, d * 0.46], wood);
  span(group, [-w / 2, w / 2], [h * 0.9, h], [-d / 2, d / 2], top);
  span(group, [-w * 0.28, w * 0.08], [h * 0.9, h * 0.94], [-d * 0.3, d * 0.2], mat('#cbd5e1', 0.2, 0.1));
  span(group, [-w * 0.4, w * 0.4], [h * 0.25, h * 0.32], [d * 0.44, d * 0.47], dark);
  span(group, [-w * 0.4, w * 0.4], [h * 0.55, h * 0.62], [d * 0.44, d * 0.47], dark);
  for (const x of [-w * 0.15, w * 0.15]) span(group, [x - w * 0.015, x + w * 0.015], [h * 0.3, h * 0.4], [d * 0.44, d * 0.47], steel());
};

const tallCabinet: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const dark = mat(shade(color, 0.65), 0.5, 0.2);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], wood);
  span(group, [-w * 0.38, w * 0.38], [h * 0.04, h * 0.08], [d / 2 - d * 0.02, d / 2], dark);
  for (const x of [-w * 0.12, w * 0.12]) span(group, [x - w * 0.02, x + w * 0.02], [h * 0.35, h * 0.6], [d / 2 - d * 0.02, d / 2], steel());
  for (const y of [h * 0.4, h * 0.75]) span(group, [-w * 0.45, w * 0.45], [y, y + h * 0.005], [d / 2 - d * 0.01, d / 2], dark);
};

const coffeeMaker: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.4, 0.4);
  const dark = mat(shade(color, 0.5), 0.4, 0.3);
  const glassJug = mat('#94a3b8', 0.1, 0.3);
  span(group, [-w / 2, w / 2], [0, h * 0.12], [-d / 2, d / 2], dark);
  span(group, [-w / 2, w / 2], [h * 0.12, h], [-d / 2, d * 0.15], body);
  span(group, [-w * 0.35, w * 0.35], [h * 0.14, h * 0.4], [-d * 0.1, d / 2], glassJug);
  span(group, [-w * 0.4, w * 0.4], [h * 0.13, h * 0.18], [d / 2 - d * 0.05, d / 2], dark);
};

const kettle: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.25, 0.7);
  const dark = mat(shade(color, 0.55), 0.4, 0.3);
  cylinder(group, Math.min(w, d) * 0.35, h * 0.7, 0, h * 0.35, 0, metal);
  cylinder(group, Math.min(w, d) * 0.05, h * 0.08, 0, h * 0.74, 0, dark);
  cylinder(group, Math.min(w, d) * 0.06, w * 0.22, w * 0.25, h * 0.55, 0, metal, 'x');
  span(group, [-w * 0.28, w * 0.28], [h * 0.8, h * 0.88], [0, d * 0.08], metal);
};

const toaster: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.35, 0.5);
  const dark = mat(shade(color, 0.55), 0.4, 0.3);
  const bread = mat('#d6a35c', 0.8, 0);
  span(group, [-w / 2, w / 2], [0, h * 0.86], [-d / 2, d / 2], body);
  for (const x of [-w * 0.18, w * 0.18]) span(group, [x - w * 0.05, x + w * 0.05], [h * 0.86, h], [-d * 0.22, d * 0.22], bread);
  span(group, [-w * 0.42, w * 0.42], [h * 0.2, h * 0.26], [d / 2 - d * 0.03, d / 2], dark);
  span(group, [w * 0.41, w * 0.46], [h * 0.3, h * 0.4], [d / 2 - d * 0.03, d / 2], steel());
};

const mirrorCabinet: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.2);
  const mirror = mat('#cbd5e1', 0.05, 0.85);
  const dark = mat(shade(color, 0.55), 0.5, 0.2);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], body);
  span(group, [-w * 0.4, w * 0.4], [h * 0.18, h * 0.86], [d / 2 - d * 0.08, d / 2], mirror);
  span(group, [-w * 0.42, w * 0.42], [h * 0.14, h * 0.18], [d / 2 - d * 0.1, d / 2], dark);
  span(group, [w * 0.1, w * 0.14], [h * 0.45, h * 0.65], [d / 2 - d * 0.04, d / 2], steel());
};

const showerScreen: SetModelBuilder = (group, w, d, h, color) => {
  const glassM = mat('#bae6fd', 0.08, 0.2);
  glassM.transparent = true;
  glassM.opacity = 0.38;
  glassM.depthWrite = false;
  const frame = mat(color, 0.3, 0.7);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], glassM);
  for (const y of [0, h * 0.94]) span(group, [-w / 2, w / 2], [y, y + h * 0.05], [-d / 2, d / 2], frame);
  for (const x of [-w / 2 + w * 0.015, w / 2 - w * 0.015]) span(group, [x - w * 0.015, x + w * 0.015], [0, h], [-d / 2, d / 2], frame);
  span(group, [-w * 0.45, -w * 0.38], [h * 0.45, h * 0.6], [d / 2 - d * 0.1, d / 2], frame);
};

const bunkBed: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const frame = mat(shade(color, 0.75), 0.6, 0.1);
  const mattress = mat('#f8fafc', 0.8, 0);
  const post = Math.max(w * 0.025, 1.4);
  for (const x of [-w * 0.47, w * 0.47]) for (const z of [-d * 0.45, d * 0.45]) span(group, [x - post / 2, x + post / 2], [0, h], [z - post / 2, z + post / 2], wood);
  for (const y of [h * 0.2, h * 0.62]) {
    span(group, [-w * 0.46, w * 0.46], [y, y + h * 0.04], [-d * 0.42, d * 0.42], frame);
    span(group, [-w * 0.43, w * 0.43], [y + h * 0.04, y + h * 0.1], [-d * 0.38, d * 0.38], mattress);
  }
  for (let i = 0; i < 5; i++) span(group, [-w * 0.39 + i * w * 0.19, -w * 0.39 + i * w * 0.19 + 0.8], [h * 0.72, h * 0.94], [d * 0.5 - 1.5, d * 0.5], frame);
};

const highChair: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.5, 0.15);
  const tray = mat(shade(color, 0.8), 0.4, 0.1);
  for (const x of [-w * 0.36, w * 0.36]) for (const z of [-d * 0.34, d * 0.34]) span(group, [x - 1, x + 1], [0, h * 0.62], [z - 1, z + 1], body);
  span(group, [-w * 0.4, w * 0.4], [h * 0.5, h * 0.56], [-d * 0.36, d * 0.32], body);
  span(group, [-w * 0.42, w * 0.42], [h * 0.46, h * 0.5], [-d * 0.38, d * 0.38], tray);
  span(group, [-w * 0.38, w * 0.38], [h * 0.62, h], [-d * 0.36, -d * 0.3], body);
  span(group, [-w * 0.25, w * 0.25], [h * 0.56, h * 0.62], [-d * 0.32, -d * 0.28], tray);
};

const consoleTable: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const dark = mat(shade(color, 0.7), 0.5, 0.15);
  span(group, [-w / 2, w / 2], [h * 0.85, h], [-d / 2, d / 2], wood);
  for (const x of [-w * 0.43, w * 0.43]) for (const z of [-d * 0.32, d * 0.32]) span(group, [x - 1.2, x + 1.2], [0, h * 0.85], [z - 1.2, z + 1.2], wood);
  span(group, [-w * 0.38, w * 0.38], [h * 0.64, h * 0.74], [-d * 0.3, d * 0.3], dark);
  span(group, [-w * 0.32, w * 0.32], [h * 0.2, h * 0.25], [-d * 0.24, d * 0.24], dark);
};

const umbrellaStand: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.35, 0.6);
  const dark = mat(shade(color, 0.5), 0.5, 0.3);
  cylinder(group, Math.min(w, d) * 0.32, h * 0.75, 0, h * 0.375, 0, metal);
  for (const [x, z] of [[0, -d * 0.1], [-w * 0.1, d * 0.1], [w * 0.1, d * 0.1]] as const) {
    cylinder(group, Math.min(w, d) * 0.025, h * 0.95, x, h * 0.5, z, dark);
  }
};

const dryer: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.3);
  const dark = mat(shade(color, 0.55), 0.5, 0.2);
  const door = mat('#94a3b8', 0.15, 0.4);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], body);
  cylinder(group, Math.min(w, h) * 0.28, d * 0.05, 0, h * 0.5, d / 2 - d * 0.025, door, 'z');
  span(group, [-w * 0.42, w * 0.42], [h * 0.88, h * 0.95], [d / 2 - d * 0.03, d / 2], dark);
  for (const x of [-w * 0.32, -w * 0.16]) span(group, [x - 2, x + 2], [h * 0.9, h * 0.93], [d / 2 - d * 0.02, d / 2], dark);
};

const laundrySink: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.55, 0.15);
  const basin = mat('#e2e8f0', 0.25, 0.2);
  const metal = steel();
  for (const x of [-w * 0.38, w * 0.38]) for (const z of [-d * 0.32, d * 0.32]) span(group, [x - 2, x + 2], [0, h * 0.72], [z - 2, z + 2], body);
  span(group, [-w / 2, w / 2], [h * 0.72, h * 0.86], [-d / 2, d / 2], body);
  span(group, [-w * 0.38, w * 0.38], [h * 0.86, h * 0.9], [-d * 0.35, d * 0.3], basin);
  cylinder(group, Math.max(w * 0.015, 0.6), h * 0.16, 0, h * 0.92, -d * 0.32, metal);
  cylinder(group, Math.max(w * 0.015, 0.6), d * 0.16, 0, h * 0.98, -d * 0.25, metal, 'z');
};

const dryingRack: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.3, 0.7);
  const bar = Math.max(w * 0.012, 0.8);
  for (const x of [-w * 0.44, w * 0.44]) for (const z of [-d * 0.42, d * 0.42]) cylinder(group, bar, h * 0.7, x, h * 0.35, z, metal);
  for (const y of [h * 0.55, h * 0.8, h * 0.98]) for (const z of [-d * 0.35, 0, d * 0.35]) cylinder(group, bar * 0.8, w * 0.88, 0, y, z, metal, 'x');
  for (const x of [-w * 0.44, w * 0.44]) cylinder(group, bar, d * 0.84, x, h * 0.7, 0, metal, 'z');
};

const ironingBoard: SetModelBuilder = (group, w, d, h, color) => {
  const board = mat(color, 0.4, 0.2);
  const cloth = mat('#f8fafc', 0.9, 0);
  const metal = steel();
  span(group, [-w / 2, w / 2], [h * 0.9, h], [-d * 0.38, d * 0.38], cloth);
  span(group, [-w * 0.48, w * 0.48], [h * 0.85, h * 0.9], [-d * 0.34, d * 0.34], board);
  for (const x of [-w * 0.35, w * 0.35]) for (const z of [-d * 0.22, d * 0.22]) {
    span(group, [x - 1, x + 1], [0, h * 0.85], [z - 1, z + 1], metal);
  }
  span(group, [-w * 0.4, w * 0.4], [h * 0.35, h * 0.38], [-d * 0.2, d * 0.2], metal);
};

const sideboard: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const dark = mat(shade(color, 0.65), 0.5, 0.2);
  span(group, [-w / 2, w / 2], [h * 0.08, h * 0.92], [-d / 2, d / 2], wood);
  span(group, [-w / 2, w / 2], [h * 0.92, h], [-d / 2, d / 2], dark);
  for (const x of [-w * 0.33, 0, w * 0.33]) span(group, [x - w * 0.14, x + w * 0.14], [h * 0.18, h * 0.85], [d / 2 - d * 0.03, d / 2], mat(shade(color, 0.85), 0.5, 0.1));
  for (const x of [-w * 0.3, w * 0.3]) span(group, [x - w * 0.02, x + w * 0.02], [h * 0.44, h * 0.48], [d / 2 - d * 0.02, d / 2], steel());
  for (const x of [-w * 0.43, w * 0.43]) span(group, [x - 1.2, x + 1.2], [0, h * 0.08], [-d * 0.3, -d * 0.2], wood);
};

const wallShelf: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const metal = steel();
  span(group, [-w / 2, w / 2], [h * 0.68, h], [-d / 2, d / 2], wood);
  for (const x of [-w * 0.42, w * 0.42]) span(group, [x - 1, x + 1], [h * 0.25, h * 0.68], [-d / 2, -d * 0.28], metal);
};

const roomDivider: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.55, 0.1);
  const fabric = mat('#e2e8f0', 0.9, 0);
  const panels = 3;
  for (let i = 0; i < panels; i++) {
    const x0 = -w / 2 + (w * i) / panels;
    const x1 = x0 + w / panels;
    span(group, [x0 + w * 0.005, x1 - w * 0.005], [h * 0.05, h * 0.95], [d / 2 - d * 0.04, d / 2], fabric);
    span(group, [x0, x1], [0, h * 0.06], [-d / 2, d / 2], wood);
    span(group, [x0, x1], [h * 0.94, h], [-d / 2, d / 2], wood);
    span(group, [x0, x0 + w * 0.008], [0, h], [-d / 2, d / 2], wood);
  }
};

const blinds: SetModelBuilder = (group, w, d, h, color) => {
  const slat = mat(color, 0.7, 0.1);
  const rail = mat(shade(color, 0.65), 0.5, 0.3);
  span(group, [-w / 2, w / 2], [h * 0.94, h], [-d / 2, d / 2], rail);
  for (let i = 0; i < 10; i++) span(group, [-w / 2, w / 2], [h * (0.06 + i * 0.088), h * (0.09 + i * 0.088)], [d / 2 - d * 0.3, d / 2], slat);
  for (const x of [-w * 0.45, w * 0.45]) span(group, [x - 0.5, x + 0.5], [h * 0.05, h * 0.94], [d / 2 - d * 0.1, d / 2], rail);
};

const filingCabinet: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.4);
  const drawer = mat(shade(color, 0.8), 0.5, 0.3);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], body);
  for (let i = 0; i < 3; i++) {
    const y = h * (0.08 + i * 0.28);
    span(group, [-w * 0.4, w * 0.4], [y, y + h * 0.24], [d / 2 - d * 0.05, d / 2], drawer);
    span(group, [-w * 0.12, w * 0.12], [y + h * 0.12, y + h * 0.16], [d / 2 - d * 0.02, d / 2], steel());
  }
};

const printer: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.3);
  const dark = mat(shade(color, 0.55), 0.4, 0.2);
  const paper = mat('#f8fafc', 0.8, 0);
  span(group, [-w / 2, w / 2], [0, h * 0.7], [-d / 2, d / 2], body);
  span(group, [-w * 0.32, w * 0.32], [h * 0.7, h * 0.86], [-d * 0.28, d * 0.28], paper);
  span(group, [-w * 0.36, w * 0.36], [h * 0.4, h * 0.48], [d / 2 - d * 0.08, d / 2], dark);
  span(group, [-w * 0.25, w * 0.25], [h * 0.8, h], [-d * 0.3, -d * 0.22], paper);
  span(group, [w * 0.3, w * 0.4], [h * 0.25, h * 0.35], [d / 2 - d * 0.04, d / 2], dark);
};

const whiteboard: SetModelBuilder = (group, w, d, h, color) => {
  const board = mat('#f8fafc', 0.6, 0.05);
  const frame = mat(color, 0.4, 0.4);
  const rail = steel();
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], board);
  for (const y of [0, h * 0.96]) span(group, [-w / 2, w / 2], [y, y + h * 0.04], [-d / 2, d / 2], frame);
  for (const x of [-w / 2 + w * 0.01, w / 2 - w * 0.01]) span(group, [x - w * 0.01, x + w * 0.01], [0, h], [-d / 2, d / 2], frame);
  span(group, [-w * 0.36, w * 0.36], [h * 0.06, h * 0.1], [d / 2 - d * 0.02, d / 2], rail);
};

const fireExtinguisher: SetModelBuilder = (group, w, d, h, color) => {
  const body = mat(color, 0.45, 0.2);
  const metal = mat('#374151', 0.4, 0.6);
  cylinder(group, Math.min(w, d) * 0.35, h * 0.78, 0, h * 0.45, 0, body);
  cylinder(group, Math.min(w, d) * 0.14, h * 0.08, 0, h * 0.86, 0, metal);
  span(group, [-w * 0.16, w * 0.16], [h * 0.9, h * 0.96], [-d * 0.12, d * 0.12], metal);
  cylinder(group, Math.min(w, d) * 0.035, w * 0.25, w * 0.32, h * 0.62, 0, metal, 'x');
  span(group, [-w * 0.3, w * 0.3], [0, h * 0.05], [-d * 0.3, d * 0.3], metal);
};

const grabBar: SetModelBuilder = (group, w, d, h, color) => {
  const metal = mat(color, 0.3, 0.8);
  const dark = mat(shade(color, 0.6), 0.4, 0.5);
  cylinder(group, Math.max(h * 0.3, 1), w * 0.92, 0, h * 0.5, d * 0.2, metal, 'x');
  for (const x of [-w * 0.42, w * 0.42]) span(group, [x - 1, x + 1], [0, h], [-d / 2, d * 0.15], dark);
};

const safetyGate: SetModelBuilder = (group, w, d, h, color) => {
  const frame = mat(color, 0.45, 0.4);
  const bar = mat(shade(color, 0.7), 0.4, 0.4);
  for (const x of [-w / 2 + w * 0.025, w / 2 - w * 0.025]) span(group, [x - w * 0.025, x + w * 0.025], [0, h], [-d / 2, d / 2], frame);
  for (const y of [h * 0.94, h * 0.12]) span(group, [-w / 2, w / 2], [y, y + h * 0.05], [-d / 2, d / 2], frame);
  for (let i = 1; i < 6; i++) {
    const x = -w / 2 + (w * i) / 6;
    span(group, [x - 0.7, x + 0.7], [h * 0.12, h * 0.94], [d / 2 - d * 0.2, d / 2], bar);
  }
  span(group, [-w * 0.38, w * 0.38], [h * 0.48, h * 0.55], [d / 2 - d * 0.2, d / 2], frame);
};

const petBed: SetModelBuilder = (group, w, d, h, color) => {
  const cushion = mat(color, 0.9, 0);
  const rim = mat(shade(color, 0.75), 0.9, 0);
  const base = cylinder(group, 0.5, h * 0.45, 0, h * 0.225, 0, rim);
  base.scale.set(w, 1, d);
  const inner = cylinder(group, 0.5, h * 0.28, 0, h * 0.52, 0, cushion);
  inner.scale.set(w * 0.72, 1, d * 0.66);
};

const catTree: SetModelBuilder = (group, w, d, h, color) => {
  const wood = mat(color, 0.6, 0.1);
  const fabric = mat('#e2e8f0', 0.9, 0);
  cylinder(group, Math.min(w, d) * 0.35, h * 0.08, 0, h * 0.04, 0, wood);
  cylinder(group, Math.min(w, d) * 0.08, h * 0.9, 0, h * 0.45, 0, wood);
  for (const y of [h * 0.35, h * 0.68]) {
    const platform = cylinder(group, 0.5, h * 0.08, 0, y, 0, fabric);
    platform.scale.set(w * 0.55, 1, d * 0.55);
  }
  cylinder(group, Math.min(w, d) * 0.3, h * 0.08, 0, h * 0.92, 0, fabric);
  cylinder(group, 0.7, h * 0.15, w * 0.28, h * 0.77, 0, mat('#94a3b8', 0.8, 0));
};

const petCarrier: SetModelBuilder = (group, w, d, h, color) => {
  const shell = mat(color, 0.5, 0.2);
  const dark = mat(shade(color, 0.55), 0.4, 0.3);
  const metal = steel();
  span(group, [-w / 2, w / 2], [0, h * 0.86], [-d / 2, d / 2], shell);
  span(group, [-w * 0.3, w * 0.3], [h * 0.22, h * 0.72], [d / 2 - d * 0.04, d / 2], dark);
  for (const x of [-w * 0.2, 0, w * 0.2]) span(group, [x - 1, x + 1], [h * 0.22, h * 0.72], [d / 2 - d * 0.02, d / 2], metal);
  span(group, [-w * 0.25, w * 0.25], [h * 0.86, h], [-d * 0.08, d * 0.08], metal);
};

const ventGrille: SetModelBuilder = (group, w, d, h, color) => {
  const frame = mat(color, 0.35, 0.5);
  const slat = mat(shade(color, 0.65), 0.4, 0.5);
  span(group, [-w / 2, w / 2], [0, h], [-d / 2, d / 2], frame);
  for (let i = 0; i < 7; i++) span(group, [-w * 0.42, w * 0.42], [h * (0.1 + i * 0.115), h * (0.14 + i * 0.115)], [d / 2 - d * 0.2, d / 2], slat);
  for (const x of [-w * 0.45, w * 0.45]) span(group, [x - w * 0.03, x + w * 0.03], [0, h], [-d / 2, d / 2], frame);
};

export const extraHomeModels: Record<string, SetModelBuilder> = {
  kitchen_island: kitchenIsland,
  tall_cabinet: tallCabinet,
  coffee_maker: coffeeMaker,
  kettle,
  toaster,
  mirror_cabinet: mirrorCabinet,
  shower_screen: showerScreen,
  bunk_bed: bunkBed,
  high_chair: highChair,
  console_table: consoleTable,
  umbrella_stand: umbrellaStand,
  dryer,
  laundry_sink: laundrySink,
  drying_rack: dryingRack,
  ironing_board: ironingBoard,
  sideboard,
  wall_shelf: wallShelf,
  room_divider: roomDivider,
  blinds,
  filing_cabinet: filingCabinet,
  printer,
  whiteboard,
  fire_extinguisher: fireExtinguisher,
  grab_bar: grabBar,
  safety_gate: safetyGate,
  pet_bed: petBed,
  cat_tree: catTree,
  pet_carrier: petCarrier,
  vent_grille: ventGrille,
};
