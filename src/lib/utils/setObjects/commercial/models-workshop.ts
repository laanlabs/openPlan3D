import { box, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { drawerFronts, screen, strut } from './parts3d';
import type * as THREE from 'three';

// Machine tools and tool tables. Layouts mirror the plan symbols in icons-equipment.ts: +z is the operator's side.

const cncMill: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), trim = mat(shade(color, 0.55), 0.5, 0.3), top = 0.8 * h, front = 0.47 * d, back = -0.2 * d;
  // Enclosure on a dark plinth; the column housing and electrical cabinet rise behind it.
  box(g, w, 0.1 * h, front - back, 0, 0.05 * h, (front + back) / 2, trim);
  box(g, w, top - 0.1 * h, front - back, 0, (top + 0.1 * h) / 2, (front + back) / 2, body);
  box(g, 0.9 * w, 0.72 * h, 0.3 * d, 0, 0.36 * h, -0.35 * d, body);
  box(g, 0.54 * w, h, 0.3 * d, 0, h / 2, -0.35 * d, body);
  box(g, 0.3 * w, 0.06 * h, 0.2 * d, 0, 0.97 * h, -0.22 * d, trim);
  // Wide sliding door with a window, on a track; it opens to the left.
  box(g, 0.46 * w, 0.56 * h, 0.02 * d, -0.04 * w, 0.48 * h, front + 0.01 * d, mat(shade(color, 0.85), 0.5, 0.3));
  box(g, 0.36 * w, 0.32 * h, 0.006 * d, -0.04 * w, 0.52 * h, front + 0.023 * d, glass('#7dd3fc', 0.45));
  box(g, 0.012 * w, 0.2 * h, 0.012 * d, 0.16 * w, 0.48 * h, front + 0.024 * d, steel());
  box(g, 0.8 * w, 0.02 * h, 0.025 * d, -0.08 * w, 0.77 * h, front + 0.0125 * d, trim);
  box(g, 0.24 * w, 0.32 * h, 0.006 * d, -0.36 * w, 0.52 * h, front + 0.003 * d, glass('#7dd3fc', 0.45));
  // Control panel on the front right corner.
  box(g, 0.16 * w, 0.3 * h, 0.03 * d, 0.41 * w, 0.56 * h, 0.485 * d, trim);
  box(g, 0.11 * w, 0.12 * h, 0.004 * d, 0.41 * w, 0.62 * h, 0.5 * d, screen());
  box(g, 0.11 * w, 0.07 * h, 0.004 * d, 0.41 * w, 0.47 * h, 0.5 * d, mat('#94a3b8'));
  // Signal tower.
  cylinder(g, 0.01 * w, 0.06 * h, 0.4 * w, top + 0.03 * h, 0.2 * d, steel());
  cylinder(g, 0.014 * w, 0.04 * h, 0.4 * w, top + 0.08 * h, 0.2 * d, mat('#22c55e', 0.4));
};

const metalLathe: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), iron = darkMetal(), bed = 0.52 * h, axis = 0.78 * h, L = -w / 2;
  // Round parts turn about x, so their radius must fit the depth as well as the height.
  const chuck = Math.min(0.11 * h, 0.17 * d);
  // Two pedestals under a chip tray that is the footprint.
  box(g, 0.24 * w, bed - 0.03 * h, 0.66 * d, L + 0.13 * w, (bed - 0.03 * h) / 2, -0.02 * d, body);
  box(g, 0.16 * w, bed - 0.03 * h, 0.56 * d, 0.4 * w, (bed - 0.03 * h) / 2, -0.02 * d, body);
  box(g, w, 0.03 * h, d, 0, bed - 0.015 * h, 0, body);
  box(g, 0.76 * w, 0.4 * h, 0.012 * d, 0.12 * w, bed + 0.2 * h, -0.494 * d, body);
  // Bed, with the headstock and chuck at the left end.
  box(g, 0.76 * w, 0.1 * h, 0.34 * d, 0.1 * w, bed + 0.05 * h, -0.03 * d, iron);
  box(g, 0.24 * w, h - bed, 0.78 * d, L + 0.12 * w, (h + bed) / 2, -0.03 * d, body);
  cylinder(g, chuck, 0.05 * w, L + 0.265 * w, axis, -0.03 * d, steel(), 'x');
  cylinder(g, chuck * 0.28, 0.1 * w, L + 0.33 * w, axis, -0.03 * d, steel(), 'x', chuck * 0.28, 12);
  box(g, 0.1 * w, 0.1 * h, 0.012 * d, L + 0.12 * w, 0.86 * h, 0.366 * d, screen());
  // Tailstock at the right end, quill toward the chuck, handwheel outside.
  box(g, 0.12 * w, 0.3 * h, 0.28 * d, 0.4 * w, bed + 0.25 * h, -0.03 * d, body);
  cylinder(g, chuck * 0.23, 0.08 * w, 0.31 * w, axis, -0.03 * d, steel(), 'x', chuck * 0.07, 12);
  cylinder(g, chuck * 0.64, 0.012 * w, 0.485 * w, axis, -0.03 * d, iron, 'x');
  // Carriage: saddle across the bed, tool post, apron and handwheel toward the operator.
  box(g, 0.14 * w, 0.05 * h, 0.6 * d, 0.05 * w, bed + 0.125 * h, 0.02 * d, body);
  box(g, 0.06 * w, 0.08 * h, 0.16 * d, 0.05 * w, bed + 0.19 * h, -0.02 * d, iron);
  box(g, 0.14 * w, 0.2 * h, 0.05 * d, 0.05 * w, bed + 0.03 * h, 0.3 * d, body);
  cylinder(g, 0.055 * h, 0.03 * d, 0.03 * w, bed + 0.02 * h, 0.34 * d, steel(), 'z');
  cylinder(g, 0.008 * h, 0.74 * w, 0.11 * w, bed + 0.02 * h, 0.17 * d, steel(), 'x', 0.008 * h, 8);
};

const drillPress: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), colZ = -0.3 * d, headY = 0.84 * h;
  box(g, w, 0.035 * h, d, 0, 0.0175 * h, 0, body);
  cylinder(g, 0.08 * w, 0.9 * h, 0, 0.47 * h, colZ, steel());
  // Table on a collar, under the spindle.
  box(g, 0.72 * w, 0.025 * h, 0.44 * d, 0, 0.5 * h, 0.12 * d, darkMetal());
  box(g, 0.24 * w, 0.06 * h, 0.3 * d, 0, 0.46 * h, colZ + 0.12 * d, body);
  // Head: motor behind the column, belt cover on top, spindle overhanging to the front.
  box(g, 0.6 * w, 0.16 * h, 0.58 * d, 0, headY, -0.08 * d, body);
  box(g, 0.64 * w, 0.07 * h, 0.94 * d, 0, 0.965 * h, -0.03 * d, mat(shade(color, 0.75), 0.5, 0.3));
  cylinder(g, 0.2 * w, 0.18 * h, 0, headY, -0.5 * d + 0.2 * w, darkMetal());
  cylinder(g, 0.07 * w, 0.1 * h, 0, headY - 0.13 * h, 0.12 * d, steel());
  cylinder(g, 0.035 * w, 0.06 * h, 0, headY - 0.21 * h, 0.12 * d, darkMetal(), 'y', 0.012 * w);
  // Feed levers on the right of the head.
  cylinder(g, 0.05 * w, 0.1 * w, 0.35 * w, headY - 0.02 * h, 0.1 * d, steel(), 'x');
  strut(g, [0.4 * w, headY - 0.02 * h, 0.1 * d], [0.43 * w, headY - 0.1 * h, 0.3 * d], 0.03 * w, 0.03 * w, steel());
  strut(g, [0.4 * w, headY - 0.02 * h, 0.1 * d], [0.43 * w, headY + 0.05 * h, -0.08 * d], 0.03 * w, 0.03 * w, steel());
  box(g, 0.06 * w, 0.03 * h, 0.06 * w, 0.45 * w, headY - 0.105 * h, 0.31 * d, rubber());
};

const tableSaw: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), iron = mat('#9ca3af', 0.35, 0.7), top = 0.9 * h, split = 0.1 * w, L = -w / 2, blade = -0.2 * w;
  // Cabinet under the cast table; the extension to the right stands on two legs.
  box(g, 0.44 * w, top - 0.05 * h, 0.7 * d, blade, (top - 0.05 * h) / 2, 0, body);
  box(g, split - L, 0.05 * h, d, (split + L) / 2, top - 0.025 * h, 0, iron);
  box(g, w / 2 - split, 0.04 * h, d, (w / 2 + split) / 2, top - 0.02 * h, 0, mat('#e7dcc4', 0.8, 0));
  for (const iz of [-1, 1]) box(g, 0.025 * w, top - 0.04 * h, 0.025 * w, 0.47 * w, (top - 0.04 * h) / 2, iz * 0.42 * d, darkMetal());
  // Blade standing proud of its throat plate; stock is fed from the front.
  box(g, 0.07 * w, 0.004 * h, 0.44 * d, blade, top + 0.002 * h, -0.02 * d, mat('#dc2626', 0.6));
  cylinder(g, 0.1 * h, 0.006 * w, blade, top, -0.02 * d, steel(), 'x', 0.1 * h, 28);
  // Fence rail on the front edge, rip fence riding on it.
  box(g, w, 0.035 * h, 0.03 * d, 0, top - 0.03 * h, 0.485 * d, steel());
  box(g, 0.045 * w, 0.07 * h, 0.96 * d, 0.045 * w, top + 0.035 * h, -0.02 * d, mat('#f8fafc', 0.5));
  box(g, 0.09 * w, 0.06 * h, 0.05 * d, 0.045 * w, top + 0.01 * h, 0.475 * d, darkMetal());
  // Height wheel and switch on the cabinet front.
  cylinder(g, 0.09 * h, 0.03 * d, blade, 0.45 * h, 0.365 * d, steel(), 'z');
  box(g, 0.05 * w, 0.08 * h, 0.03 * d, L + 0.06 * w, top - 0.12 * h, 0.47 * d, mat('#16a34a', 0.6));
  box(g, 0.02 * w, 0.1 * h, 0.12 * d, L + 0.06 * w, top - 0.1 * h, 0.41 * d, darkMetal());
};

/** Bench top on steel legs at the chosen corners, with a foot rail between the legs that are there. */
function bench(g: THREE.Group, w: number, d: number, h: number, color: string, leftLegs: boolean, rightLegs: boolean): void {
  const top = mat(shade(color, 1.35), 0.8, 0), frame = darkMetal(), t = Math.min(0.03 * w, 0.07 * d);
  box(g, w, 0.06 * h, d, 0, 0.97 * h, 0, top);
  for (const ix of [...(leftLegs ? [-1] : []), ...(rightLegs ? [1] : [])]) {
    for (const iz of [-1, 1]) box(g, t, 0.94 * h, t, ix * (w / 2 - t), 0.47 * h, iz * (d / 2 - t), frame);
    box(g, t, t, d - t * 3, ix * (w / 2 - t), 0.15 * h, 0, frame);
  }
  box(g, w - t * 2, 0.05 * h, t * 0.6, 0, 0.915 * h, -d / 2 + t, frame);
}

const toolTableDrawers: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.6, 0.2), x = -w / 2 + 0.05 * w + 0.22 * w, proud = 0.02 * d;
  bench(g, w, d, h, color, false, true);
  // Drawer bank under the left half, fronts and pulls toward the front.
  box(g, 0.44 * w, 0.9 * h, 0.86 * d, x, 0.49 * h, 0.05 * d, body);
  box(g, 0.44 * w, 0.04 * h, 0.8 * d, x, 0.02 * h, 0.03 * d, darkMetal());
  drawerFronts(g, 0.44 * w, 0.86 * h, x, 0.5 * h, 0.48 * d - proud * 2, 5, proud, mat(shade(color, 0.8), 0.6, 0.2));
  // Stretcher from the bank to the legs.
  box(g, 0.5 * w, 0.03 * h, 0.03 * d, 0.22 * w, 0.15 * h, -0.4 * d, darkMetal());
};

const toolTableSideCabinet: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.6, 0.2), x0 = 0.14 * w, cw = w / 2 - x0 - 0.03 * w, x = x0 + cw / 2;
  bench(g, w, d, h, color, true, false);
  // Cupboard under the right end; the door faces the front, pull on its left edge. Knee space stays open.
  box(g, cw, 0.9 * h, 0.86 * d, x, 0.49 * h, 0.05 * d, body);
  box(g, cw, 0.04 * h, 0.8 * d, x, 0.02 * h, 0.03 * d, darkMetal());
  box(g, cw * 0.94, 0.82 * h, 0.02 * d, x, 0.5 * h, 0.49 * d, mat(shade(color, 0.8), 0.6, 0.2));
  box(g, 0.012 * w, 0.16 * h, 0.012 * d, x0 + cw * 0.12, 0.6 * h, 0.494 * d, steel());
  for (const y of [0.25, 0.75]) box(g, 0.012 * w, 0.05 * h, 0.006 * d, x0 + cw * 0.95, y * h, 0.497 * d, steel());
  box(g, 0.56 * w, 0.03 * h, 0.03 * d, -0.19 * w, 0.15 * h, -0.4 * d, darkMetal());
};

export const workshopModels: Record<string, SetModelBuilder> = {
  cnc_mill: cncMill,
  metal_lathe: metalLathe,
  drill_press: drillPress,
  table_saw: tableSaw,
  tool_table_drawers: toolTableDrawers,
  tool_table_side_cabinet: toolTableSideCabinet,
};
