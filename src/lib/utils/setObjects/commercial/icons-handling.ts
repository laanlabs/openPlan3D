import { arrow, circle, line, plate, roundRect, tint, type SetIconDrawer } from '../kit2d';
import { body, fillWith, poly, slab, strokes } from './parts2d';

// Material handling. Goods travel left to right on both conveyors, as the arrows say.

const beltConveyor: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, rail = 0.12 * d, roller = Math.min(0.04 * w, 0.3 * d);
  body(ctx, w, d, 1);
  slab(ctx, L + roller, T + rail, w - roller * 2, d - rail * 2, tint(color, 'a0'));
  // End rollers the belt turns around.
  slab(ctx, L, T + rail, roller, d - rail * 2);
  slab(ctx, w / 2 - roller, T + rail, roller, d - rail * 2);
  arrow(ctx, -0.3 * w, 0, 0.3 * w, 0, Math.min(0.22 * d, 0.08 * w));
};

const rollerConveyor: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, rail = 0.1 * d;
  const count = Math.max(4, Math.min(22, Math.round(w / d * 4)));
  fillWith(ctx, paper, () => ctx.fillRect(L, T, w, d));
  strokes(ctx, L + 0.03 * w, T + rail, L + 0.03 * w, d / 2 - rail, 0.94 * w, 0, count);
  slab(ctx, L, T, w, rail, tint(color, 'c0'));
  slab(ctx, L, d / 2 - rail, w, rail, tint(color, 'c0'));
  line(ctx, L, T, L, d / 2); line(ctx, w / 2, T, w / 2, d / 2);
  // The arrow sits on a clear plaque so the roller lines do not swallow it.
  fillWith(ctx, paper, () => plate(ctx, -0.2 * w, -0.2 * d, 0.4 * w, 0.4 * d, Math.min(w, d) * 0.08));
  arrow(ctx, -0.15 * w, 0, 0.15 * w, 0, Math.min(0.14 * d, 0.06 * w));
};

const palletJack: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, fork = 0.3 * w, pumpTop = 0.2 * d;
  // Forks point to the back; the operator pulls from the front.
  for (const x of [L, w / 2 - fork]) {
    plate(ctx, x, T, fork, pumpTop - T + 0.02 * d, Math.min(fork * 0.4, d * 0.03));
    line(ctx, x + fork / 2, T + 0.06 * d, x + fork / 2, T + 0.12 * d);
  }
  plate(ctx, L, pumpTop, w, 0.14 * d, Math.min(w, d) * 0.06);
  fillWith(ctx, tint(color, 'd0'), () => circle(ctx, 0, pumpTop + 0.07 * d, Math.min(0.16 * w, 0.06 * d)));
  // Tiller and its loop handle.
  slab(ctx, -0.05 * w, pumpTop + 0.14 * d, 0.1 * w, 0.1 * d, tint(color, 'd0'));
  fillWith(ctx, paper, () => plate(ctx, -0.36 * w, d / 2 - 0.06 * d, 0.72 * w, 0.06 * d, Math.min(w, d) * 0.03));
};

const shippingPallet: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  // Stringers show in the gaps between the deck boards.
  for (const x of [L, -0.06 * w, w / 2 - 0.12 * w]) slab(ctx, x, T, 0.12 * w, d, tint(color, '40'));
  // Wide, narrow, wide, narrow, wide: the top deck of a EUR pallet.
  const boards = [0.18, 0.125, 0.18, 0.125, 0.18], gap = (1 - 0.79) / 4;
  let y = T;
  for (const share of boards) {
    slab(ctx, L, y, w, share * d, tint(color, '90'));
    y += (share + gap) * d;
  }
};

const liftTable: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, ix = 0.1 * w, iy = 0.14 * d;
  body(ctx, w, d);
  // The scissor frame under the platform.
  ctx.strokeRect(L + ix, T + iy, w - ix * 2, d - iy * 2);
  line(ctx, L + ix, T + iy, w / 2 - ix, d / 2 - iy);
  line(ctx, L + ix, d / 2 - iy, w / 2 - ix, T + iy);
  fillWith(ctx, tint(color, 'd0'), () => circle(ctx, 0, 0, Math.min(w, d) * 0.05));
  // Foot pedal at the front right corner.
  slab(ctx, w / 2 - 0.16 * w, d / 2 - 0.12 * d, 0.12 * w, 0.12 * d, tint(color, 'c0'));
};

const rollingToolCart: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, cab = 0.86 * w, rim = Math.min(w, d) * 0.08;
  // Push handle on the right end.
  roundRect(ctx, L + cab - 0.04 * w, T + 0.14 * d, w - cab + 0.04 * w, 0.72 * d, Math.min(w, d) * 0.1); ctx.stroke();
  plate(ctx, L, T, cab, d);
  ctx.strokeRect(L + rim, T + rim, cab - rim * 2, d - 0.2 * d - rim * 1.4);
  // Drawer fronts and pull at the front.
  slab(ctx, L, d / 2 - 0.2 * d, cab, 0.2 * d, tint(color, 'b0'));
  slab(ctx, L + cab * 0.3, d / 2 - 0.13 * d, cab * 0.4, 0.06 * d);
};

const shoppingCart: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, R = w / 2, nose = 0.34 * w, end = 0.3 * d;
  // Basket narrows to the nose at the back so carts nest.
  poly(ctx, [-nose, T, nose, T, R, end, L, end], tint(color, '30'));
  for (const t of [0.25, 0.5, 0.75]) {
    const y = T + (end - T) * t, half = nose + (R - nose) * t;
    line(ctx, -half, y, half, y);
  }
  for (const t of [-0.33, 0, 0.33]) line(ctx, nose * t * 2, T, R * t * 2, end);
  // Handle across the front on two arms.
  line(ctx, L + 0.04 * w, end, L + 0.04 * w, d / 2 - 0.06 * d);
  line(ctx, R - 0.04 * w, end, R - 0.04 * w, d / 2 - 0.06 * d);
  slab(ctx, L, d / 2 - 0.08 * d, w, 0.08 * d, tint(color, 'd0'));
};

const packingStation: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, post = Math.min(0.04 * w, 0.1 * d);
  body(ctx, w, d);
  // Overhead shelf and the paper roll hang over the back of the table.
  slab(ctx, L, T, w, 0.34 * d, tint(color, '90'));
  fillWith(ctx, paper, () => plate(ctx, -0.28 * w, T + 0.09 * d, 0.56 * w, 0.14 * d, Math.min(w, d) * 0.04));
  line(ctx, -0.34 * w, T + 0.16 * d, -0.28 * w, T + 0.16 * d);
  line(ctx, 0.28 * w, T + 0.16 * d, 0.34 * w, T + 0.16 * d);
  slab(ctx, L, T, post, post, tint(color, 'f0'));
  slab(ctx, w / 2 - post, T, post, post, tint(color, 'f0'));
  // A carton being packed, flaps open.
  const bx = -0.36 * w, by = T + 0.46 * d, bw = 0.26 * w, bh = 0.4 * d;
  slab(ctx, bx, by, bw, bh, paper);
  line(ctx, bx, by, bx + bw, by + bh); line(ctx, bx + bw, by, bx, by + bh);
};

export const handlingIcons: Record<string, SetIconDrawer> = {
  belt_conveyor: beltConveyor,
  roller_conveyor: rollerConveyor,
  pallet_jack: palletJack,
  shipping_pallet: shippingPallet,
  lift_table: liftTable,
  rolling_tool_cart: rollingToolCart,
  shopping_cart: shoppingCart,
  packing_station: packingStation,
};
