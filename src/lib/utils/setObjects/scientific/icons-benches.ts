import { circle, line, plate, tint, type SetIconDrawer } from '../kit2d';
import { disc, earthPoint, part, path, post, shelfStrip, solid, stroked } from './draw2d';

// Plan symbols of the benches and tables. Up (−d/2) is the back, down (+d/2) the side people work at.

const labBench: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  // Upstand along the back.
  part(ctx, tint(color, 'cc'), L, T, w, d * 0.08, 0);
  stroked(ctx, 0.5, () => {
    // Cabinet fronts under the top, and the knee space between them.
    path(ctx, [[L, d * 0.42], [-w * 0.16, d * 0.42]]);
    path(ctx, [[w * 0.16, d * 0.42], [w / 2, d * 0.42]]);
    path(ctx, [[-w * 0.16, d / 2], [-w * 0.16, -d * 0.3], [w * 0.16, -d * 0.3], [w * 0.16, d / 2]]);
  });
};

const labIslandShelves: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  stroked(ctx, 0.5, () => {
    // A knee space on each long side.
    for (const side of [-1, 1]) path(ctx, [[-w * 0.16, side * d / 2], [-w * 0.16, side * d * 0.2], [w * 0.16, side * d * 0.2], [w * 0.16, side * d / 2]]);
  });
  // Reagent shelves over the middle, reached from both sides.
  shelfStrip(ctx, color, paper, L, -d * 0.13, w, d * 0.26, 2);
};

const opticalTable: SetIconDrawer = (ctx, w, d) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w, d);
  stroked(ctx, 0.5, () => {
    // Isolation legs under the slab.
    for (const ix of [-1, 1]) for (const iz of [-1, 1]) circle(ctx, ix * (w / 2 - m * 0.136), iz * (d / 2 - m * 0.136), m * 0.08, false);
    // Grid of mounting holes; the count follows the shape, not the zoom.
    const ny = 4, nx = Math.max(3, Math.min(12, Math.round(ny * w / Math.max(d, 0.1))));
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) circle(ctx, L + w * (i + 0.5) / nx, T + d * (j + 0.5) / ny, m * 0.012, false);
  });
};

const electronicsWorkbench: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  // Riser with the power strip along the back.
  part(ctx, tint(color, 'cc'), L, T, w, d * 0.24, 0);
  for (let i = 0; i < 5; i++) part(ctx, paper, (i - 2) * w * 0.17 - w * 0.035, T + d * 0.08, w * 0.07, d * 0.08, 0);
  // Drawer under the front, at the right.
  stroked(ctx, 0.5, () => path(ctx, [[w * 0.16, d / 2], [w * 0.16, -d * 0.25], [w * 0.44, -d * 0.25], [w * 0.44, d / 2]]));
  stroked(ctx, 2, () => line(ctx, w * 0.24, d * 0.45, w * 0.36, d * 0.45));
};

/** Worktop with the dissipative mat and the earth bonding point at the front right. */
const esdTop = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string) => {
  plate(ctx, -w / 2, -d / 2, w, d);
  part(ctx, tint(color, '90'), -w * 0.45, -d * 0.31, w * 0.84, d * 0.66, 3);
  earthPoint(ctx, paper, w * 0.445, d * 0.36, Math.min(w * 0.045, d * 0.12));
};

const esdBench: SetIconDrawer = (ctx, w, d, color, paper) => esdTop(ctx, w, d, color, paper);

const esdBenchShelves: SetIconDrawer = (ctx, w, d, color, paper) => {
  esdTop(ctx, w, d, color, paper);
  // Two shelves on a frame over the back of the worktop.
  shelfStrip(ctx, color, paper, -w / 2, -d / 2, w, d * 0.32);
};

const solderingBenchShelves: SetIconDrawer = (ctx, w, d, color, paper) => {
  const m = Math.min(w, d);
  plate(ctx, -w / 2, -d / 2, w, d);
  // Heat-proof mat and the station on it.
  part(ctx, tint(color, '90'), -w * 0.31, -d * 0.08, w * 0.42, d * 0.44, 2);
  part(ctx, tint(color, 'cc'), -w * 0.28, -d * 0.05, w * 0.08, d * 0.14, 1);
  shelfStrip(ctx, color, paper, -w / 2, -d / 2, w, d * 0.32);
  // Fume extraction: duct at the back, jointed arm, hood over the mat.
  stroked(ctx, 1.5, () => path(ctx, [[w * 0.4, -d * 0.4], [w * 0.3, -d * 0.02], [w * 0.14, d * 0.14]]));
  post(ctx, w * 0.4, -d * 0.4, m * 0.07);
  disc(ctx, paper, w * 0.14, d * 0.14, m * 0.09);
  stroked(ctx, 0.5, () => {
    line(ctx, w * 0.14 - m * 0.06, d * 0.14 - m * 0.06, w * 0.14 + m * 0.06, d * 0.14 + m * 0.06);
    line(ctx, w * 0.14 - m * 0.06, d * 0.14 + m * 0.06, w * 0.14 + m * 0.06, d * 0.14 - m * 0.06);
  });
};

const graniteSurfacePlate: SetIconDrawer = (ctx, w, d, color) => {
  const m = Math.min(w, d);
  part(ctx, tint(color, 'b0'), -w / 2, -d / 2, w, d, 1);
  stroked(ctx, 0.5, () => {
    // Clamping ledge: the lower part of the slab is set in.
    path(ctx, [[-w * 0.465, -d * 0.45], [w * 0.465, -d * 0.45], [w * 0.465, d * 0.45], [-w * 0.465, d * 0.45], [-w * 0.465, -d * 0.45]]);
    // The three points the slab rests on.
    for (const [x, y] of [[-w * 0.3, d * 0.25], [w * 0.3, d * 0.25], [0, -d * 0.28]]) circle(ctx, x, y, m * 0.05, false);
  });
};

const vibrationTable: SetIconDrawer = (ctx, w, d, color, paper) => {
  const m = Math.min(w, d), t = m * 0.05;
  // Guard frame round the floating top.
  part(ctx, tint(color, '30'), -w / 2, -d / 2, w, d, 1);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) post(ctx, ix * (w / 2 - t / 2), iz * (d / 2 - t / 2), t);
  solid(ctx, paper, tint(color, '90'), -w * 0.43, -d * 0.42, w * 0.86, d * 0.84, 2);
  // Pneumatic isolators under it.
  stroked(ctx, 0.5, () => {
    for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
      circle(ctx, ix * w * 0.3, iz * d * 0.28, m * 0.09, false);
      circle(ctx, ix * w * 0.3, iz * d * 0.28, m * 0.05, false);
    }
  });
};

export const benchIcons: Record<string, SetIconDrawer> = {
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
