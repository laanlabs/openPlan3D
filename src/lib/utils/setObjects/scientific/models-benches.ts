import type * as THREE from 'three';
import { box, cylinder, darkMetal, mat, rubber, shade, sphere, steel, type SetModelBuilder } from '../kit3d';
import { backShelves, baseCabinet, handle, marker, tableFrame, tube, white } from './shapes3d';

const labBench: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.9, slab = h * 0.045, under = topY - slab, cd = d * 0.9, zc = -d * 0.03;
  const top = mat(shade(color, 0.4), 0.4, 0.1);
  baseCabinet(g, -w * 0.33, zc, w * 0.34, cd, 0, under, color, 'doors');
  baseCabinet(g, w * 0.33, zc, w * 0.34, cd, 0, under, color, 'drawers');
  // Knee space in the middle, closed at the back only.
  box(g, w * 0.32, under * 0.6, d * 0.03, 0, under * 0.7, -d * 0.45, mat(color));
  box(g, w, slab, d, 0, topY - slab / 2, 0, top);
  // Upstand along the wall side with two service outlets.
  box(g, w, h - topY, d * 0.04, 0, (h + topY) / 2, -d * 0.48, top);
  for (const ix of [-1, 1]) box(g, w * 0.05, (h - topY) * 0.6, d * 0.01, ix * w * 0.2, (h + topY) / 2, -d * 0.455, white());
};

const labIslandShelves: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.5, slab = h * 0.025, under = topY - slab, t = Math.min(w, d) * 0.03;
  for (const ix of [-1, 1]) baseCabinet(g, ix * w * 0.33, 0, w * 0.34, d * 0.92, 0, under, color, 'doors', true);
  // Service spine between the two knee spaces.
  box(g, w * 0.32, under, d * 0.2, 0, under / 2, 0, mat(color));
  box(g, w, slab, d, 0, topY - slab / 2, 0, mat(shade(color, 0.4), 0.4, 0.1));
  // Reagent shelves along the middle, reached from both sides.
  const frame = mat(shade(color, 0.6), 0.5, 0.4), board = mat(shade(color, 1.7), 0.5, 0), lip = h * 0.03;
  for (const ix of [-1, 0, 1]) box(g, t, h - topY, d * 0.2, ix * (w / 2 - t / 2), (h + topY) / 2, 0, frame);
  for (const y of [h * 0.74, h - lip]) {
    box(g, w - t * 2, h * 0.012, d * 0.26, 0, y - h * 0.006, 0, board);
    for (const iz of [-1, 1]) box(g, w - t * 2, lip, t * 0.3, 0, y + lip / 2, iz * d * 0.13, steel());
  }
  // Socket pedestals on the worktop.
  for (const ix of [-1, 1]) box(g, w * 0.06, h * 0.05, d * 0.12, ix * w * 0.25, topY + h * 0.025, 0, white());
};

const opticalTable: SetModelBuilder = (g, w, d, h, color) => {
  const r = Math.min(w, d) * 0.08, slabY = h * 0.74, skin = h * 0.015;
  box(g, w, h - slabY - skin, d, 0, (h - skin + slabY) / 2, 0, mat(color, 0.6, 0.3));
  // Stainless skin carrying the hole grid.
  box(g, w, skin, d, 0, h - skin / 2, 0, steel());
  const lx = w / 2 - r * 1.7, lz = d / 2 - r * 1.7, leg = mat(shade(color, 0.8), 0.6, 0.3);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    cylinder(g, r * 1.2, h * 0.02, ix * lx, h * 0.01, iz * lz, rubber());
    cylinder(g, r, h * 0.6, ix * lx, h * 0.32, iz * lz, leg);
    // Pneumatic isolator between leg and slab.
    cylinder(g, r * 1.15, h * 0.08, ix * lx, h * 0.66, iz * lz, steel());
    cylinder(g, r * 0.6, h * 0.04, ix * lx, h * 0.72, iz * lz, rubber());
  }
  for (const iz of [-1, 1]) box(g, lx * 2, r * 0.6, r * 0.5, 0, h * 0.2, iz * lz, leg);
  for (const ix of [-1, 1]) box(g, r * 0.5, r * 0.6, lz * 2, ix * lx, h * 0.2, 0, leg);
};

const electronicsWorkbench: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.82, slab = h * 0.04;
  const t = tableFrame(g, w, d, topY, slab, mat(color, 0.6, 0), darkMetal());
  // Riser at the back: a shelf on end plates with the power strip under it.
  box(g, w, h * 0.025, d * 0.24, 0, h - h * 0.0125, -d * 0.38, mat(color, 0.6, 0));
  for (const ix of [-1, 1]) box(g, t * 0.5, h - topY - h * 0.025, d * 0.22, ix * (w / 2 - t * 0.25), (h - h * 0.025 + topY) / 2, -d * 0.39, darkMetal());
  box(g, w - t, (h - topY) * 0.55, d * 0.03, 0, topY + (h - topY) * 0.3, -d * 0.485, darkMetal());
  for (let i = 0; i < 5; i++) box(g, w * 0.07, (h - topY) * 0.3, d * 0.012, (i - 2) * w * 0.17, topY + (h - topY) * 0.3, -d * 0.465, white());
  // Drawer unit under the front, at the right.
  const dy = topY - slab - h * 0.1;
  box(g, w * 0.28, h * 0.2, d * 0.7, w * 0.3, dy, d * 0.1, mat(shade(color, 0.7)));
  for (const iy of [-1, 1]) {
    box(g, w * 0.26, h * 0.085, d * 0.02, w * 0.3, dy + iy * h * 0.048, d * 0.46, mat(shade(color, 0.85)));
    handle(g, w * 0.12, w * 0.3, dy + iy * h * 0.048, d * 0.47, d * 0.015);
  }
};

/** The bench under both ESD benches and the soldering bench: a light top on steel legs. */
function plainBench(g: THREE.Group, w: number, d: number, topY: number, color: string): void {
  tableFrame(g, w, d, topY, topY * 0.045, mat(shade(color, 1.75), 0.6, 0), steel());
}

/** Dissipative mat let into the top, with the yellow earth bonding point at the front right. */
function esdTop(g: THREE.Group, w: number, d: number, topY: number, color: string): void {
  const skin = Math.max(topY * 0.006, 0.01);
  box(g, w * 0.84, skin, d * 0.66, -w * 0.03, topY - skin / 2, d * 0.02, mat(color, 0.9, 0));
  box(g, w * 0.05, skin, d * 0.1, w * 0.455, topY - skin / 2, d * 0.36, marker('#facc15'));
  // Wrist strap socket under the front edge.
  box(g, w * 0.06, topY * 0.035, d * 0.03, w * 0.4, topY * 0.93, d * 0.47, marker('#facc15'));
}

const esdBench: SetModelBuilder = (g, w, d, h, color) => {
  const skin = Math.max(h * 0.006, 0.01);
  plainBench(g, w, d, h - skin, color);
  esdTop(g, w, d, h, color);
};

const esdBenchShelves: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.5;
  plainBench(g, w, d, topY, color);
  esdTop(g, w, d, topY + Math.max(topY * 0.006, 0.01), color);
  backShelves(g, w, d, h, topY, d * 0.32, [h * 0.74, h], color);
};

const solderingBenchShelves: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.5, r = Math.min(w, d) * 0.025, skin = Math.max(h * 0.004, 0.01);
  plainBench(g, w, d, topY, color);
  backShelves(g, w, d, h, topY, d * 0.32, [h * 0.76, h], color);
  // Heat-proof mat where the work is done.
  box(g, w * 0.42, skin, d * 0.44, -w * 0.1, topY + skin / 2, d * 0.14, mat(shade(color, 0.55), 0.9, 0));
  // Fume extraction: a duct up the back, a jointed arm and a hood over the mat.
  const duct = mat('#e2e8f0', 0.5, 0.2);
  const foot: [number, number, number] = [w * 0.4, topY, -d * 0.4], elbow: [number, number, number] = [w * 0.4, h * 0.68, -d * 0.4];
  const knee: [number, number, number] = [w * 0.3, h * 0.71, -d * 0.02], hood: [number, number, number] = [w * 0.14, h * 0.66, d * 0.14];
  tube(g, r, foot, elbow, duct);
  tube(g, r, elbow, knee, duct);
  tube(g, r, knee, hood, duct);
  sphere(g, r * 1.5, ...elbow, darkMetal());
  sphere(g, r * 1.5, ...knee, darkMetal());
  cylinder(g, r * 3.2, h * 0.05, hood[0], hood[1] - h * 0.02, hood[2], darkMetal(), 'y', r);
  // Soldering station on the mat.
  box(g, w * 0.08, h * 0.04, d * 0.14, -w * 0.24, topY + skin + h * 0.02, d * 0.02, mat(color));
};

const graniteSurfacePlate: SetModelBuilder = (g, w, d, h, color) => {
  const granite = mat(color, 0.3, 0.1);
  // Slab with clamping ledges: the top overhangs the lower part.
  box(g, w, h * 0.1, d, 0, h * 0.95, 0, granite);
  box(g, w * 0.93, h * 0.07, d * 0.9, 0, h * 0.865, 0, granite);
  const frame = mat('#64748b', 0.5, 0.5);
  tableFrame(g, w * 0.9, d * 0.86, h * 0.8, h * 0.03, frame, frame, 0.25);
  // A surface plate rests on three points.
  const r = Math.min(w, d) * 0.05;
  for (const [x, z] of [[-w * 0.3, d * 0.25], [w * 0.3, d * 0.25], [0, -d * 0.28]]) cylinder(g, r, h * 0.03, x, h * 0.815, z, steel());
};

const vibrationTable: SetModelBuilder = (g, w, d, h, color) => {
  const r = Math.min(w, d) * 0.09, t = Math.min(w, d) * 0.035, lx = w * 0.3, lz = d * 0.28;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    // Pneumatic isolator: a fat cylinder with a piston carrying the top.
    cylinder(g, r, h * 0.6, ix * lx, h * 0.3, iz * lz, mat(color, 0.5, 0.4));
    cylinder(g, r * 0.55, h * 0.14, ix * lx, h * 0.67, iz * lz, steel());
    // Guard frame post at the corner.
    box(g, t, h, t, ix * (w / 2 - t / 2), h / 2, iz * (d / 2 - t / 2), darkMetal());
  }
  box(g, w * 0.86, h * 0.13, d * 0.84, 0, h * 0.805, 0, mat(shade(color, 0.7), 0.5, 0.3));
  box(g, w * 0.86, h * 0.015, d * 0.84, 0, h * 0.8775, 0, steel());
  // Guard rails round the top keep hands and chairs off the floating slab.
  for (const iz of [-1, 1]) box(g, w - t * 2, t, t, 0, h - t / 2, iz * (d / 2 - t / 2), darkMetal());
  for (const ix of [-1, 1]) box(g, t, t, d - t * 2, ix * (w / 2 - t / 2), h - t / 2, 0, darkMetal());
  for (const ix of [-1, 1]) box(g, t * 0.7, t * 0.7, d - t * 2, ix * (w / 2 - t / 2), h * 0.15, 0, darkMetal());
  box(g, w - t * 2, t * 0.7, t * 0.7, 0, h * 0.15, -(d / 2 - t / 2), darkMetal());
};

export const benchModels: Record<string, SetModelBuilder> = {
  lab_bench: labBench,
  lab_island_shelves: labIslandShelves,
  optical_table: opticalTable,
  electronics_workbench: electronicsWorkbench,
  esd_bench: esdBench,
  esd_bench_shelves: esdBenchShelves,
  soldering_bench_shelves: solderingBenchShelves,
  granite_surface_plate: graniteSurfacePlate,
  vibration_table: vibrationTable,
};
