import { box, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { legFrame, screen, strut } from './parts3d';

// Food equipment. Layouts mirror the plan symbols in icons-equipment.ts: +z is the front.

const stainlessPrepTable: SetModelBuilder = (g, w, d, h, color) => {
  const metal = mat(color, 0.35, 0.7), t = Math.min(0.03 * w, 0.06 * d);
  box(g, w, 0.05 * h, d, 0, 0.975 * h, 0, metal);
  legFrame(g, w - t, d - t, 0.95 * h, t, metal);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, t * 0.7, 0.03 * h, ix * (w / 2 - t), 0.015 * h, iz * (d / 2 - t), rubber());
  // Undershelf set in from the legs.
  box(g, w - t * 2, 0.025 * h, d - t * 2, 0, 0.22 * h, 0, metal);
  box(g, w - t * 2, 0.04 * h, t * 0.5, 0, 0.92 * h, -d / 2 + t, metal);
};

const sixBurnerRange: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.4, 0.6), black = mat('#1f2937', 0.6, 0.3), top = 0.88 * h, front = 0.42 * d, depth = d / 2 + front;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 0.03 * w, 0.08 * h, ix * 0.43 * w, 0.04 * h, iz * 0.4 * d - 0.04 * d, steel());
  box(g, w, top - 0.08 * h, depth, 0, (top + 0.08 * h) / 2, (front - d / 2) / 2, body);
  // Oven door with a window and a bar handle; the knobs sit above it.
  box(g, 0.86 * w, 0.48 * h, 0.03 * d, 0, 0.4 * h, front + 0.015 * d, mat(shade(color, 0.8), 0.4, 0.6));
  box(g, 0.5 * w, 0.2 * h, 0.01 * d, 0, 0.4 * h, front + 0.035 * d, black);
  cylinder(g, 0.012 * h, 0.76 * w, 0, 0.61 * h, d / 2 - 0.012 * h, steel(), 'x');
  for (const ix of [-1, 1]) box(g, 0.02 * w, 0.02 * h, 0.06 * d, ix * 0.34 * w, 0.61 * h, front + 0.04 * d, steel());
  for (let i = 0; i < 6; i++) cylinder(g, 0.022 * h, 0.05 * d, -w / 2 + w * (i + 0.5) / 6, 0.76 * h, front + 0.025 * d, black, 'z');
  // Cooktop: six burners under grates, three across and two deep.
  box(g, w, 0.015 * h, depth, 0, top + 0.0075 * h, (front - d / 2) / 2, black);
  const cw = w / 3, cd = (depth - 0.06 * d) / 2, r = Math.min(cw, cd) * 0.3;
  for (let col = 0; col < 3; col++) for (let row = 0; row < 2; row++) {
    const x = -w / 2 + cw * (col + 0.5), z = -d / 2 + 0.06 * d + cd * (row + 0.5);
    cylinder(g, r, 0.02 * h, x, top + 0.025 * h, z, mat('#475569', 0.5, 0.5));
    box(g, cw * 0.86, 0.012 * h, r * 0.3, x, top + 0.042 * h, z, black);
    box(g, r * 0.3, 0.012 * h, cd * 0.86, x, top + 0.042 * h, z, black);
  }
  // Low backsplash.
  box(g, w, 0.12 * h, 0.05 * d, 0, 0.94 * h, -0.475 * d, body);
};

const deckOven: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.4, 0.6), dark = mat('#1f2937', 0.5, 0.3), stand = 0.26 * h, deck = 0.32 * h, front = 0.44 * d, t = 0.04 * w;
  // Open stand with a shelf.
  legFrame(g, w, d * 0.94, stand, t, darkMetal(), 0, -0.03 * d);
  box(g, w - t, 0.015 * h, d * 0.86, 0, 0.1 * h, -0.03 * d, darkMetal());
  for (let i = 0; i < 2; i++) {
    const y = stand + deck * (i + 0.5);
    box(g, w, deck * 0.97, front + d / 2, 0, y, (front - d / 2) / 2, body);
    // Wide, low door hinged at the bottom, with a full-width handle; controls on the right.
    box(g, 0.72 * w, deck * 0.42, 0.02 * d, -0.1 * w, y + deck * 0.05, front + 0.01 * d, dark);
    box(g, 0.56 * w, deck * 0.16, 0.006 * d, -0.1 * w, y + deck * 0.08, front + 0.023 * d, glass('#fbbf24', 0.5));
    cylinder(g, 0.012 * h, 0.66 * w, -0.1 * w, y + deck * 0.33, d / 2 - 0.012 * h, steel(), 'x');
    for (const ix of [-1, 1]) box(g, 0.015 * w, 0.015 * h, 0.05 * d, -0.1 * w + ix * 0.3 * w, y + deck * 0.33, front + 0.025 * d, steel());
    box(g, 0.14 * w, deck * 0.7, 0.012 * d, 0.39 * w, y, front + 0.006 * d, dark);
    box(g, 0.09 * w, deck * 0.18, 0.006 * d, 0.39 * w, y + deck * 0.18, front + 0.014 * d, mat('#38bdf8', 0.3));
    cylinder(g, 0.016 * h, 0.03 * d, 0.39 * w, y - deck * 0.15, front + 0.02 * d, steel(), 'z');
  }
  // Steam hood and flue on top.
  box(g, w, 0.06 * h, 0.7 * d, 0, stand + deck * 2 + 0.03 * h, -0.15 * d, mat(shade(color, 0.8), 0.4, 0.6));
  cylinder(g, 0.06 * w, h - stand - deck * 2, 0, (h + stand + deck * 2) / 2, -0.3 * d, steel());
};

const threeBaySink: SetModelBuilder = (g, w, d, h, color) => {
  const metal = mat(color, 0.35, 0.7), well = mat(shade(color, 0.75), 0.4, 0.6), top = 0.8 * h, rim = 0.07 * h, t = Math.min(0.025 * w, 0.06 * d);
  const board = 0.19 * w, bay = (w - board * 2) / 3, back = 0.1 * d, lip = 0.06 * d;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, t * 0.6, top - rim, ix * (w / 2 - t), (top - rim) / 2, iz * (d / 2 - t), metal);
  for (const iz of [-1, 1]) box(g, w - t * 3, t * 0.6, t * 0.6, 0, 0.2 * h, iz * (d / 2 - t), metal);
  // Rim: front and back strips, a divider each side of every bowl, and a drainboard at each end.
  box(g, w, rim, lip, 0, top - rim / 2, d / 2 - lip / 2, metal);
  box(g, w, rim, back, 0, top - rim / 2, -d / 2 + back / 2, metal);
  for (const ix of [-1, 1]) box(g, board, rim * 0.6, d - back - lip, ix * (w / 2 - board / 2), top - rim * 0.5, (back - lip) / 2, metal);
  for (let i = 0; i <= 3; i++) box(g, bay * 0.12, rim, d - back - lip, -w / 2 + board + bay * i, top - rim / 2, (back - lip) / 2, metal);
  // The bowls hang below the rim, so each one reads as a well.
  for (let i = 0; i < 3; i++) box(g, bay * 0.9, 0.26 * h, d - back - lip, -w / 2 + board + bay * (i + 0.5), top - rim - 0.13 * h, (back - lip) / 2, well);
  // Backsplash with a swing tap over each divider.
  box(g, w, h - top, 0.04 * d, 0, (h + top) / 2, -0.48 * d, metal);
  for (const i of [1, 2]) {
    const x = -w / 2 + board + bay * i;
    box(g, 0.02 * w, 0.03 * h, 0.3 * d, x, 0.93 * h, -0.32 * d, steel());
    box(g, 0.02 * w, 0.07 * h, 0.03 * d, x, 0.895 * h, -0.185 * d, steel());
  }
};

const espressoMachine: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.35, 0.4), chrome = steel(), feet = 0.06 * h, base = 0.2 * h, top = 0.88 * h;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 0.03 * w, feet, ix * 0.42 * w, feet / 2, iz * 0.4 * d, rubber());
  // Base with the drip tray at the front; the body stands on its back half.
  box(g, w, base, d, 0, feet + base / 2, 0, body);
  box(g, 0.9 * w, 0.012 * h, 0.3 * d, 0, feet + base + 0.006 * h, 0.33 * d, chrome);
  box(g, w, top - feet - base, 0.62 * d, 0, (top + feet + base) / 2, -0.19 * d, body);
  box(g, 0.94 * w, 0.2 * h, 0.012 * d, 0, 0.44 * h, 0.126 * d, chrome);
  // Head overhangs the tray and carries two group heads with their handles.
  box(g, w, 0.24 * h, 0.82 * d, 0, top - 0.12 * h, -0.09 * d, body);
  for (const x of [-0.2 * w, 0.2 * w]) {
    cylinder(g, 0.055 * w, 0.1 * h, x, top - 0.29 * h, 0.2 * d, chrome);
    strut(g, [x, top - 0.33 * h, 0.22 * d], [x + 0.04 * w, top - 0.37 * h, 0.46 * d], 0.03 * w, 0.04 * h, rubber());
  }
  box(g, 0.2 * w, 0.1 * h, 0.01 * d, 0, top - 0.12 * h, 0.325 * d, screen());
  // Steam wands at the two ends, cup rail on top.
  for (const ix of [-1, 1]) strut(g, [ix * 0.44 * w, top - 0.24 * h, 0.3 * d], [ix * 0.46 * w, 0.4 * h, 0.4 * d], 0.012 * w, 0.012 * w, chrome);
  box(g, w, h - top, 0.015 * d, 0, (h + top) / 2, 0.31 * d, chrome);
  for (const ix of [-1, 1]) box(g, 0.012 * w, h - top, 0.8 * d, ix * 0.494 * w, (h + top) / 2, -0.09 * d, chrome);
  box(g, w, h - top, 0.015 * d, 0, (h + top) / 2, -0.4925 * d, chrome);
  for (const x of [-0.25 * w, 0, 0.25 * w]) cylinder(g, 0.05 * w, (h - top) * 0.9, x, top + (h - top) * 0.45, -0.15 * d, mat('#f8fafc', 0.4), 'y', 0.06 * w);
};

export const foodModels: Record<string, SetModelBuilder> = {
  stainless_prep_table: stainlessPrepTable,
  six_burner_range: sixBurnerRange,
  deck_oven: deckOven,
  three_bay_sink: threeBaySink,
  espresso_machine: espressoMachine,
};
