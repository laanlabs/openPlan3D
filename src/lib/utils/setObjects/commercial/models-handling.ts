import { box, castors, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { conveyorStand, drawerFronts, legFrame, rollers, strut } from './parts3d';

// Material handling. Layouts mirror the plan symbols in icons-handling.ts: +z is the front.

const beltConveyor: SetModelBuilder = (g, w, d, h, color) => {
  const frame = mat(color, 0.5, 0.4), r = 0.07 * h, rail = 0.1 * d;
  conveyorStand(g, w, d, h - r * 2, 3, frame);
  // Side frames carry the belt, which wraps the roller at each end.
  for (const iz of [-1, 1]) box(g, w - r * 2, r * 2.2, rail, 0, h - r * 1.1, iz * (d / 2 - rail / 2), frame);
  box(g, w - r * 2, r * 2, d - rail * 2, 0, h - r, 0, rubber());
  for (const ix of [-1, 1]) cylinder(g, r, d - rail * 2, ix * (w / 2 - r), h - r, 0, rubber(), 'z');
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, r * 0.5, rail, ix * (w / 2 - r), h - r, iz * (d / 2 - rail / 2), steel(), 'z');
  // Drive motor under the discharge end.
  box(g, 0.08 * w, 0.2 * h, 0.4 * d, 0.36 * w, h - r * 2 - 0.1 * h, 0.1 * d, darkMetal());
};

const rollerConveyor: SetModelBuilder = (g, w, d, h, color) => {
  const frame = mat(color, 0.5, 0.4), rail = 0.08 * d, deep = 0.14 * h, r = Math.min(0.045 * h, w * 0.02);
  conveyorStand(g, w, d, h - deep, 3, frame);
  for (const iz of [-1, 1]) box(g, w, deep, rail, 0, h - deep / 2, iz * (d / 2 - rail / 2), frame);
  // The rollers stand just proud of the rails so a carton rides on them.
  rollers(g, 16, r, d - rail * 2, -w / 2 + r * 1.5, w / 2 - r * 1.5, h - r, steel());
};

const palletJack: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), fork = 0.3 * w, pumpZ = 0.27 * d, forkEnd = 0.22 * d;
  // Two forks reach to the back, each on a small load roller near its tip.
  for (const ix of [-1, 1]) {
    const x = ix * (w / 2 - fork / 2);
    box(g, fork, 0.045 * h, forkEnd + d / 2, x, 0.065 * h, (forkEnd - d / 2) / 2, body);
    cylinder(g, 0.03 * h, fork * 0.6, x, 0.03 * h, -0.38 * d, rubber(), 'x');
  }
  // Pump unit and steer wheels at the front, where the operator pulls.
  box(g, w, 0.12 * h, 0.14 * d, 0, 0.11 * h, pumpZ, body);
  box(g, 0.5 * w, 0.26 * h, 0.1 * d, 0, 0.23 * h, pumpZ, body);
  cylinder(g, 0.08 * w, 0.2 * h, 0, 0.42 * h, pumpZ, steel());
  const wheel = Math.min(0.07 * h, 0.09 * d);
  for (const ix of [-1, 1]) cylinder(g, wheel, 0.14 * w, ix * 0.16 * w, wheel, pumpZ + 0.08 * d, rubber(), 'x');
  // Tiller leaning toward the operator, ending in a loop handle.
  strut(g, [0, 0.3 * h, pumpZ + 0.04 * d], [0, 0.9 * h, 0.44 * d], 0.08 * w, 0.02 * d, darkMetal());
  box(g, 0.56 * w, 0.03 * h, 0.03 * d, 0, 0.985 * h, 0.475 * d, rubber());
  box(g, 0.56 * w, 0.03 * h, 0.03 * d, 0, 0.87 * h, 0.44 * d, darkMetal());
  for (const ix of [-1, 1]) strut(g, [ix * 0.26 * w, 0.87 * h, 0.44 * d], [ix * 0.26 * w, 0.985 * h, 0.47 * d], 0.05 * w, 0.02 * d, darkMetal());
};

const shippingPallet: SetModelBuilder = (g, w, d, h, color) => {
  const board = mat(color, 0.9, 0), under = mat(shade(color, 0.8), 0.9, 0), t = 0.15 * h;
  // Top deck: wide, narrow, wide, narrow, wide, with gaps between.
  const shares = [0.18, 0.125, 0.18, 0.125, 0.18], gap = (1 - 0.79) / 4;
  let z = -d / 2;
  for (const share of shares) {
    box(g, w, t, share * d, 0, h - t / 2, z + share * d / 2, board);
    z += (share + gap) * d;
  }
  // Three stringer boards on three rows of blocks, on three bottom boards.
  for (const x of [-0.44 * w, 0, 0.44 * w]) {
    box(g, 0.12 * w, t, d, x, h - t * 1.5, 0, under);
    for (const bz of [-0.41 * d, 0, 0.41 * d]) box(g, 0.12 * w, h - t * 3, 0.18 * d, x, t + (h - t * 3) / 2, bz, board);
  }
  for (const bz of [-0.43 * d, 0, 0.43 * d]) box(g, w, t, 0.14 * d, 0, t / 2, bz, under);
};

const liftTable: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), dark = darkMetal(), t = 0.05 * h, baseW = 0.86 * w, baseD = 0.8 * d;
  // Base frame on the floor.
  for (const iz of [-1, 1]) box(g, baseW, t * 1.4, t, 0, t * 0.7, iz * (baseD / 2 - t / 2), dark);
  for (const ix of [-1, 1]) box(g, t, t * 1.4, baseD, ix * (baseW / 2 - t / 2), t * 0.7, 0, dark);
  // Crossed scissor arms on both sides, pinned in the middle; a ram pushes them up.
  const low = t * 1.6, high = 0.9 * h, reach = baseW / 2 - t;
  for (const iz of [-1, 1]) {
    strut(g, [-reach, low, iz * (baseD / 2 - t * 1.6)], [reach, high, iz * (baseD / 2 - t * 1.6)], t * 0.9, t * 0.5, body);
    strut(g, [reach, low, iz * (baseD / 2 - t * 2.3)], [-reach, high, iz * (baseD / 2 - t * 2.3)], t * 0.9, t * 0.5, body);
  }
  cylinder(g, t * 0.35, baseD - t * 2, 0, (low + high) / 2, 0, steel(), 'z');
  strut(g, [-reach * 0.7, low, 0], [reach * 0.2, (low + high) * 0.55, 0], t * 0.9, t * 0.9, steel());
  // Platform with a skirt; foot pedal at the front right.
  box(g, w, 0.05 * h, d, 0, 0.975 * h, 0, body);
  box(g, w * 0.98, 0.04 * h, d * 0.98, 0, 0.93 * h, 0, dark);
  box(g, 0.1 * w, t, 0.14 * d, 0.38 * w, t * 0.9, 0.43 * d, dark);
};

const rollingToolCart: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.3), r = 0.05 * h, cab = 0.86 * w, cx = -w / 2 + cab / 2, proud = 0.03 * d, top = 0.94 * h;
  // Castors under the cabinet only; the handle overhangs on the right.
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, r, r * 0.8, cx + ix * (cab / 2 - r), r, iz * (d / 2 - r - proud), rubber(), 'x');
  box(g, cab, top - r * 2, d - proud * 2, cx, (top + r * 2) / 2, -proud, body);
  drawerFronts(g, cab, top - r * 2 - 0.04 * h, cx, (top + r * 2) / 2, d / 2 - proud * 3, 5, proud, mat(shade(color, 0.8), 0.5, 0.3));
  // Tray rim on top.
  for (const iz of [-1, 1]) box(g, cab, 0.06 * h, 0.03 * d, cx, 0.97 * h, iz * (d / 2 - proud * 3) - 0.015 * d * iz - proud, body);
  box(g, 0.03 * w, 0.06 * h, d - proud * 4, -w / 2 + 0.015 * w, 0.97 * h, -proud, body);
  box(g, cab * 0.94, 0.01 * h, d - proud * 4.5, cx, 0.945 * h, -proud, rubber());
  // Push handle.
  cylinder(g, 0.015 * w, 0.7 * d, w / 2 - 0.015 * w, 0.86 * h, -proud, steel(), 'z');
  for (const iz of [-1, 1]) box(g, w - cab, 0.025 * h, 0.03 * d, w / 2 - (w - cab) / 2, 0.86 * h, iz * 0.3 * d - proud, steel());
};

const shoppingCart: SetModelBuilder = (g, w, d, h, color) => {
  const wire = mat(color, 0.35, 0.7), mesh = glass('#cbd5e1', 0.28), r = 0.05 * h, t = 0.025 * w;
  const nose = 0.34 * w, wide = w / 2 - t, back = -d / 2 + t, front = 0.3 * d, floor = 0.42 * h, rim = 0.86 * h;
  castors(g, w, d * 0.86, r, t);
  // Chassis: two rails low down, rising at the front to the handle.
  for (const ix of [-1, 1]) {
    strut(g, [ix * nose * 0.9, r * 2.2, back + 0.06 * d], [ix * wide * 0.92, r * 2.2, 0.38 * d], t, t, wire);
    strut(g, [ix * wide * 0.92, r * 2.2, 0.38 * d], [ix * wide, h - t * 1.5, d / 2 - t * 2], t, t, wire);
    strut(g, [ix * wide * 0.9, floor, front * 0.6], [ix * wide * 0.92, r * 2.2, 0.36 * d], t, t, wire);
  }
  cylinder(g, t * 0.9, w, 0, h - t, d / 2 - t, mat('#dc2626', 0.6, 0), 'x');
  // Basket: rims top and bottom, narrowing to the nose at the back; see-through sides stand in for the wire mesh.
  for (const [y, k] of [[floor, 0.86], [rim, 1]] as const) {
    box(g, nose * 2 * k, t, t, 0, y, back, wire);
    box(g, wide * 2 * k, t, t, 0, y, front, wire);
    for (const ix of [-1, 1]) strut(g, [ix * nose * k, y, back], [ix * wide * k, y, front], t, t, wire);
  }
  for (const ix of [-1, 1]) {
    strut(g, [ix * nose * 0.86, floor, back], [ix * nose, rim, back], t, t, wire);
    strut(g, [ix * wide * 0.86, floor, front], [ix * wide, rim, front], t, t, wire);
    strut(g, [ix * (nose + wide) / 2 * 0.86, floor, (back + front) / 2], [ix * (nose + wide) / 2, rim, (back + front) / 2], t * 0.6, t * 0.6, wire);
    // A side panel follows the taper: a thin box turned about the vertical.
    const dx = ix * (wide - nose) * 0.93, dz = front - back;
    box(g, t * 0.3, rim - floor, Math.hypot(dx, dz), ix * (nose + wide) / 2 * 0.93, (floor + rim) / 2, (back + front) / 2, mesh).rotation.y = Math.atan2(dx, dz);
  }
  box(g, nose * 1.86, rim - floor, t * 0.3, 0, (floor + rim) / 2, back, mesh);
  box(g, wide * 1.86, rim - floor, t * 0.3, 0, (floor + rim) / 2, front, mesh);
  box(g, (nose + wide) * 0.86, t * 0.3, front - back, 0, floor, (front + back) / 2, mesh);
};

const packingStation: SetModelBuilder = (g, w, d, h, color) => {
  const top = mat(color, 0.8, 0), frame = steel(), kraft = mat('#d6b88a', 0.9, 0), table = 0.45 * h, t = Math.min(0.025 * w, 0.06 * d);
  legFrame(g, w, d, table, t, frame);
  box(g, w, 0.025 * h, d, 0, table, 0, top);
  box(g, w - t * 2, 0.015 * h, d * 0.7, 0, 0.12 * h, 0, frame);
  // Upright frame at the back carries the overhead shelf and the paper roll.
  for (const ix of [-1, 1]) box(g, t, h - table, t, ix * (w / 2 - t / 2), (h + table) / 2, -d / 2 + t / 2, frame);
  box(g, w, t, t, 0, h - t / 2, -d / 2 + t / 2, frame);
  box(g, w, 0.02 * h, 0.34 * d, 0, 0.82 * h, -0.33 * d, top);
  box(g, w - t * 2, 0.16 * h, 0.01 * d, 0, 0.56 * h, -d / 2 + t / 2, mat(shade(color, 1.5), 0.9, 0));
  cylinder(g, 0.035 * h, 0.56 * w, 0, 0.69 * h, -0.34 * d, kraft, 'x');
  cylinder(g, 0.008 * h, w - t * 2, 0, 0.69 * h, -0.34 * d, frame, 'x', 0.008 * h, 8);
  for (const ix of [-1, 1]) box(g, t * 0.6, 0.13 * h, t * 0.6, ix * (w / 2 - t * 1.2), 0.755 * h, -0.34 * d, frame);
  // Flat cartons stored on the shelf, one open on the table.
  box(g, 0.3 * w, 0.1 * h, 0.26 * d, 0.26 * w, 0.88 * h, -0.34 * d, kraft);
  box(g, 0.26 * w, 0.12 * h, 0.4 * d, -0.23 * w, table + 0.0725 * h, 0.16 * d, kraft);
  box(g, 0.24 * w, 0.005 * h, 0.36 * d, -0.23 * w, table + 0.134 * h, 0.16 * d, mat('#8a6d3b', 0.9, 0));
};

export const handlingModels: Record<string, SetModelBuilder> = {
  belt_conveyor: beltConveyor,
  roller_conveyor: rollerConveyor,
  pallet_jack: palletJack,
  shipping_pallet: shippingPallet,
  lift_table: liftTable,
  rolling_tool_cart: rollingToolCart,
  shopping_cart: shoppingCart,
  packing_station: packingStation,
};
