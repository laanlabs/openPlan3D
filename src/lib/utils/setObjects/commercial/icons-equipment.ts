import { circle, line, plate, roundRect, tint, type SetIconDrawer } from '../kit2d';
import { body, fillWith, frontChevron, slab, strokes } from './parts2d';

// Food equipment, machine tools, tool tables and office equipment. The operator stands at the front (+d/2).

const stainlessPrepTable: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, leg = Math.min(0.05 * w, 0.1 * d), inset = Math.min(w, d) * 0.12;
  body(ctx, w, d, 1);
  // Undershelf set in from the top's edge, legs at the corners.
  ctx.strokeRect(L + inset, T + inset, w - inset * 2, d - inset * 2);
  for (const x of [L + leg * 0.4, w / 2 - leg * 1.4]) for (const y of [T + leg * 0.4, d / 2 - leg * 1.4]) slab(ctx, x, y, leg, leg, tint(color, 'e0'));
  const s = Math.min(w, d) * 0.2;
  line(ctx, -s, s * 0.5, 0, -s * 0.5); line(ctx, -s * 0.3, s * 0.5, s * 0.7, -s * 0.5);
};

const sixBurnerRange: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, back = 0.08 * d, front = 0.12 * d;
  body(ctx, w, d, 1);
  slab(ctx, L, T, w, back, tint(color, 'd0'));
  // Six burners, three across and two deep.
  const cw = w / 3, ch = (d - back - front) / 2, r = Math.min(cw, ch) * 0.36;
  for (let col = 0; col < 3; col++) for (let row = 0; row < 2; row++) {
    const x = L + cw * (col + 0.5), y = T + back + ch * (row + 0.5);
    circle(ctx, x, y, r);
    circle(ctx, x, y, r * 0.4, false);
    line(ctx, x - r * 1.2, y, x + r * 1.2, y); line(ctx, x, y - r * 1.2, x, y + r * 1.2);
  }
  // Knobs along the front, above the oven door.
  slab(ctx, L, d / 2 - front, w, front, tint(color, 'a0'));
  for (let i = 0; i < 6; i++) circle(ctx, L + w * (i + 0.5) / 6, d / 2 - front / 2, Math.min(front * 0.3, w * 0.04), false);
};

const deckOven: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, inset = Math.min(w, d) * 0.08;
  body(ctx, w, d, 1);
  ctx.strokeRect(L + inset, T + inset, w - inset * 2, d - 0.16 * d - inset * 1.5);
  // Flue at the back.
  fillWith(ctx, tint(color, 'c0'), () => circle(ctx, 0, T + 0.2 * d, Math.min(w, d) * 0.08));
  // Wide drop-down doors with a full-width handle; controls on the right.
  slab(ctx, L, d / 2 - 0.16 * d, w, 0.16 * d, tint(color, 'a0'));
  slab(ctx, L + 0.06 * w, d / 2 - 0.07 * d, 0.68 * w, 0.045 * d);
  slab(ctx, w / 2 - 0.2 * w, d / 2 - 0.16 * d, 0.2 * w, 0.16 * d, tint(color, 'd0'));
  circle(ctx, w / 2 - 0.1 * w, d / 2 - 0.08 * d, Math.min(0.05 * w, 0.045 * d), false);
};

const threeBaySink: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, back = 0.12 * d, board = 0.19 * w;
  body(ctx, w, d, 1);
  slab(ctx, L, T, w, back, tint(color, 'd0'));
  // Ribbed drainboards at both ends.
  strokes(ctx, L + 0.03 * w, T + back + 0.1 * d, L + 0.03 * w, d / 2 - 0.1 * d, board - 0.06 * w, 0, 4);
  strokes(ctx, w / 2 - board + 0.03 * w, T + back + 0.1 * d, w / 2 - board + 0.03 * w, d / 2 - 0.1 * d, board - 0.06 * w, 0, 4);
  const bay = (w - board * 2) / 3, top = T + back + 0.07 * d, depth = d - back - 0.16 * d;
  for (let i = 0; i < 3; i++) {
    const x = L + board + bay * i;
    fillWith(ctx, paper, () => plate(ctx, x + bay * 0.06, top, bay * 0.88, depth, Math.min(w, d) * 0.07));
    circle(ctx, x + bay / 2, top + depth / 2, Math.min(bay, depth) * 0.07, false);
  }
  // Taps over the two dividers.
  for (const i of [1, 2]) {
    const x = L + board + bay * i;
    line(ctx, x, T + back / 2, x - bay * 0.2, top + depth * 0.22);
    line(ctx, x, T + back / 2, x + bay * 0.2, top + depth * 0.22);
    fillWith(ctx, tint(color, 'f0'), () => circle(ctx, x, T + back / 2, Math.min(back * 0.3, w * 0.02)));
  }
};

const espressoMachine: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, tray = 0.22 * d;
  // Drip tray at the front, under the group heads.
  slab(ctx, L, d / 2 - tray - 0.02 * d, w, tray + 0.02 * d, paper);
  strokes(ctx, L + 0.08 * w, d / 2 - tray + 0.03 * d, L + 0.08 * w, d / 2 - 0.03 * d, 0.84 * w, 0, 9);
  plate(ctx, L, T, w, d - tray, Math.min(w, d) * 0.06);
  // Cup rail on top.
  roundRect(ctx, L + 0.08 * w, T + 0.08 * d, 0.84 * w, 0.4 * d, Math.min(w, d) * 0.04); ctx.stroke();
  strokes(ctx, L + 0.08 * w, T + 0.18 * d, w / 2 - 0.08 * w, T + 0.18 * d, 0, 0.2 * d, 3);
  for (const x of [-0.2 * w, 0.2 * w]) {
    fillWith(ctx, tint(color, 'e0'), () => circle(ctx, x, d / 2 - tray - 0.08 * d, Math.min(0.08 * w, 0.07 * d)));
    line(ctx, x, d / 2 - tray - 0.02 * d, x + 0.06 * w, d / 2 - 0.05 * d);
  }
};

const cncMill: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  body(ctx, w, d);
  // Column and electrical cabinet at the back.
  slab(ctx, -0.27 * w, T, 0.54 * w, 0.3 * d, tint(color, 'd0'));
  // Work table with T-slots, spindle above it.
  slab(ctx, -0.3 * w, -0.08 * d, 0.6 * w, 0.26 * d, paper);
  strokes(ctx, -0.3 * w, -0.02 * d, 0.3 * w, -0.02 * d, 0, 0.14 * d, 3);
  fillWith(ctx, tint(color, 'f0'), () => circle(ctx, 0, -0.1 * d, Math.min(w, d) * 0.05));
  // Sliding door along the front: two leaves that pass each other.
  slab(ctx, L + 0.06 * w, d / 2 - 0.07 * d, 0.4 * w, 0.035 * d, tint(color, 'c0'));
  slab(ctx, L + 0.4 * w, d / 2 - 0.035 * d, 0.36 * w, 0.035 * d, tint(color, 'c0'));
  // Control panel on the front right corner.
  slab(ctx, w / 2 - 0.16 * w, d / 2 - 0.16 * d, 0.16 * w, 0.16 * d, tint(color, 'f0'));
  slab(ctx, w / 2 - 0.13 * w, d / 2 - 0.07 * d, 0.1 * w, 0.04 * d, paper);
};

const metalLathe: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  // Chip tray is the footprint.
  slab(ctx, L, T, w, d, tint(color, '30'));
  // Bed with its two ways.
  slab(ctx, L + 0.2 * w, -0.2 * d, 0.78 * w, 0.34 * d, paper);
  strokes(ctx, L + 0.24 * w, -0.11 * d, w / 2 - 0.02 * w, -0.11 * d, 0, 0.16 * d, 2);
  // Headstock and chuck on the left.
  plate(ctx, L, T + 0.08 * d, 0.24 * w, 0.78 * d);
  slab(ctx, L + 0.24 * w, -0.17 * d, 0.05 * w, 0.28 * d, tint(color, 'f0'));
  // Tailstock on the right, quill toward the chuck.
  plate(ctx, w / 2 - 0.16 * w, -0.17 * d, 0.12 * w, 0.28 * d);
  line(ctx, w / 2 - 0.22 * w, -0.03 * d, w / 2 - 0.16 * w, -0.03 * d);
  // Carriage reaches to the operator: cross slide, apron and handwheel.
  slab(ctx, -0.02 * w, -0.3 * d, 0.14 * w, 0.66 * d, tint(color, 'b0'));
  slab(ctx, 0.02 * w, -0.14 * d, 0.06 * w, 0.14 * d, paper);
  fillWith(ctx, paper, () => circle(ctx, 0.05 * w, d / 2 - 0.08 * d, Math.min(0.035 * w, 0.07 * d)));
};

const drillPress: SetIconDrawer = (ctx, w, d, color, paper) => {
  const T = -d / 2;
  body(ctx, w, d, Math.min(w, d) * 0.08);
  // Table under the spindle.
  fillWith(ctx, paper, () => plate(ctx, -0.36 * w, -0.1 * d, 0.72 * w, 0.44 * d, Math.min(w, d) * 0.06));
  // Head: motor at the back, spindle overhanging the table at the front.
  plate(ctx, -0.3 * w, T + 0.03 * d, 0.6 * w, 0.66 * d, Math.min(w, d) * 0.12);
  fillWith(ctx, tint(color, 'c0'), () => circle(ctx, 0, T + 0.16 * d, Math.min(0.22 * w, 0.12 * d)));
  fillWith(ctx, paper, () => circle(ctx, 0, T + 0.4 * d, Math.min(0.1 * w, 0.06 * d)));
  fillWith(ctx, tint(color, 'f0'), () => circle(ctx, 0, 0.12 * d, Math.min(0.08 * w, 0.05 * d)));
  // Feed lever on the right of the head.
  line(ctx, 0.3 * w, 0.08 * d, w / 2 - 0.03 * w, 0.2 * d);
};

const tableSaw: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, split = 0.1 * w, blade = -0.2 * w;
  // Cast table on the left, extension to the right.
  slab(ctx, L, T, w, d, tint(color, '30'));
  slab(ctx, L, T, split - L, d, tint(color, '50'));
  // Mitre slots either side of the blade.
  strokes(ctx, blade - 0.14 * w, T, blade - 0.14 * w, d / 2 - 0.08 * d, 0.28 * w, 0, 2);
  // Throat plate and the blade: stock is fed from the front to the back.
  fillWith(ctx, paper, () => plate(ctx, blade - 0.035 * w, -0.24 * d, 0.07 * w, 0.44 * d, Math.min(w, d) * 0.03));
  slab(ctx, blade - 0.006 * w, -0.17 * d, 0.012 * w, 0.3 * d, tint(color, 'f0'));
  // Fence rail along the front, rip fence riding on it.
  slab(ctx, L, d / 2 - 0.08 * d, w, 0.08 * d, tint(color, 'a0'));
  slab(ctx, 0.02 * w, T, 0.045 * w, d - 0.08 * d, tint(color, 'd0'));
  slab(ctx, 0.005 * w, d / 2 - 0.08 * d, 0.075 * w, 0.08 * d, tint(color, 'f0'));
};

/** Bench top with legs at the given corners (true = draw): shared by the two tool tables. */
function benchTop(ctx: CanvasRenderingContext2D, w: number, d: number, color: string, leftLegs: boolean, rightLegs: boolean): void {
  const leg = Math.min(0.04 * w, 0.1 * d);
  body(ctx, w, d, 1);
  const xs = [...(leftLegs ? [-w / 2 + leg * 0.5] : []), ...(rightLegs ? [w / 2 - leg * 1.5] : [])];
  for (const x of xs) for (const y of [-d / 2 + leg * 0.5, d / 2 - leg * 1.5]) slab(ctx, x, y, leg, leg, tint(color, 'e0'));
}

const toolTableDrawers: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, x = L + 0.05 * w, bw = 0.44 * w, band = 0.16 * d;
  benchTop(ctx, w, d, color, false, true);
  // Drawer bank under the left half; the fronts and pulls face the front.
  slab(ctx, x, T + 0.12 * d, bw, d - 0.12 * d, tint(color, '70'));
  slab(ctx, x, d / 2 - band, bw, band, tint(color, 'e0'));
  slab(ctx, x + bw * 0.3, d / 2 - band * 0.65, bw * 0.4, band * 0.3, paper);
  // The chevron says which way the drawers pull out.
  frontChevron(ctx, x + bw / 2, d / 2 - band - 0.1 * d, Math.min(0.08 * w, 0.2 * d));
  frontChevron(ctx, x + bw / 2, d / 2 - band - 0.26 * d, Math.min(0.08 * w, 0.2 * d));
};

const toolTableSideCabinet: SetIconDrawer = (ctx, w, d, color, paper) => {
  const T = -d / 2, x = 0.14 * w, cw = w / 2 - x - 0.03 * w, band = 0.1 * d;
  benchTop(ctx, w, d, color, true, false);
  // Cupboard under the right end, a shelf inside; knee space stays open on the left.
  slab(ctx, x, T + 0.1 * d, cw, d - 0.1 * d, tint(color, '70'));
  line(ctx, x, 0, x + cw, 0);
  // Door on the front: hinge on the right, pull on the left.
  slab(ctx, x, d / 2 - band, cw, band, tint(color, 'e0'));
  slab(ctx, x + cw * 0.08, d / 2 - band * 0.75, cw * 0.14, band * 0.5, paper);
  fillWith(ctx, paper, () => circle(ctx, x + cw - cw * 0.06, d / 2 - band / 2, Math.min(band * 0.3, cw * 0.05)));
};

const photocopier: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, main = 0.8 * w, panel = 0.2 * d;
  // Output tray on the right side, sheets lying in it.
  slab(ctx, L + main, T + 0.2 * d, w - main, 0.5 * d, paper);
  strokes(ctx, L + main, T + 0.3 * d, w / 2, T + 0.3 * d, 0, 0.3 * d, 3);
  plate(ctx, L, T, main, d);
  // Scanner lid, hinged at the back.
  plate(ctx, L + 0.06 * w, T + 0.08 * d, main - 0.12 * w, 0.62 * d - 0.08 * d, 1);
  line(ctx, L + 0.06 * w, T + 0.14 * d, L + main - 0.06 * w, T + 0.14 * d);
  // Control panel on the front edge; the paper drawers pull out below it.
  slab(ctx, L, d / 2 - panel, main, panel, tint(color, 'c0'));
  slab(ctx, L + 0.08 * w, d / 2 - panel * 0.78, 0.3 * w, panel * 0.56, paper);
  circle(ctx, L + main - 0.14 * w, d / 2 - panel / 2, Math.min(panel * 0.28, 0.06 * w), false);
};

const wideFormatPlotter: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, bar = 0.45 * d, foot = 0.05 * w;
  // Feet of the stand run front to back under everything.
  for (const x of [-0.4 * w, 0.4 * w]) slab(ctx, x - foot / 2, T, foot, d, tint(color, '70'));
  // Catch basket at the front with a sheet coming out.
  fillWith(ctx, tint(color, '30'), () => plate(ctx, -0.4 * w + foot / 2, T + bar, 0.8 * w - foot, d - bar, Math.min(w, d) * 0.1));
  slab(ctx, -0.26 * w, T + bar, 0.52 * w, 0.36 * d, paper);
  // Print bar across the back; the control panel is on its right end.
  plate(ctx, L, T, w, bar);
  line(ctx, L + 0.1 * w, T + bar * 0.7, w / 2 - 0.16 * w, T + bar * 0.7);
  slab(ctx, L, T, 0.08 * w, bar, tint(color, 'c0'));
  slab(ctx, w / 2 - 0.14 * w, T, 0.14 * w, bar, tint(color, 'c0'));
  slab(ctx, w / 2 - 0.11 * w, T + bar * 0.45, 0.08 * w, bar * 0.35, paper);
};

const waitingSeats: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, seat = w / 3, r = Math.min(w, d) * 0.1;
  // The beam all three seats share.
  slab(ctx, L, T + 0.3 * d, w, 0.1 * d, tint(color, '50'));
  for (let i = 0; i < 3; i++) {
    const x = L + seat * i + seat * 0.05;
    plate(ctx, x, T + 0.12 * d, seat * 0.9, d - 0.12 * d, r);
    // Backrest at the back: people face the front.
    fillWith(ctx, tint(color, 'd0'), () => plate(ctx, x, T, seat * 0.9, 0.2 * d, r * 0.5));
  }
};

export const equipmentIcons: Record<string, SetIconDrawer> = {
  stainless_prep_table: stainlessPrepTable,
  six_burner_range: sixBurnerRange,
  deck_oven: deckOven,
  three_bay_sink: threeBaySink,
  espresso_machine: espressoMachine,
  cnc_mill: cncMill,
  metal_lathe: metalLathe,
  drill_press: drillPress,
  table_saw: tableSaw,
  tool_table_drawers: toolTableDrawers,
  tool_table_side_cabinet: toolTableSideCabinet,
  photocopier,
  wide_format_plotter: wideFormatPlotter,
  waiting_seats: waitingSeats,
};
