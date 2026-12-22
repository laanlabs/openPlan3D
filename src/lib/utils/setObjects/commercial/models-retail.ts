import { box, castors, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { screen, strut } from './parts3d';

// Counters & kiosks, racks & displays. Layouts mirror the plan symbols in icons-retail.ts: +z is the front.

const checkoutLane: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color), trim = mat(shade(color, 0.7)), top = 0.86 * h, edge = -0.08 * d, depth = d / 2 - edge, cz = (d / 2 + edge) / 2;
  // Counter along the customer aisle: belt on the left, scanner, then a lower bagging shelf.
  box(g, 0.74 * w, top, depth, -0.13 * w, top / 2, cz, body);
  box(g, 0.46 * w, 0.02 * h, depth * 0.7, -0.23 * w, top + 0.01 * h, cz, rubber());
  box(g, 0.14 * w, 0.012 * h, depth * 0.7, 0.12 * w, top + 0.006 * h, cz, glass('#93c5fd', 0.7));
  box(g, 0.26 * w, 0.62 * h, depth, 0.37 * w, 0.31 * h, cz, body);
  for (const z of [edge + 0.02 * d, d / 2 - 0.02 * d]) box(g, 0.26 * w, 0.2 * h, 0.04 * d, 0.37 * w, 0.72 * h, z, trim);
  box(g, 0.02 * w, 0.2 * h, depth, 0.49 * w, 0.72 * h, cz, trim);
  box(g, w, 0.08 * h, 0.02 * d, 0, 0.04 * h, d / 2 - 0.01 * d, trim);
  // Cashier's till desk at the back, screen turned to the cashier.
  box(g, 0.3 * w, 0.8 * h, edge + d / 2, 0.17 * w, 0.4 * h, (edge - d / 2) / 2, body);
  box(g, 0.02 * w, 0.14 * h, 0.03 * d, 0.17 * w, 0.87 * h, -0.2 * d, darkMetal());
  box(g, 0.14 * w, 0.1 * h, 0.03 * d, 0.17 * w, 0.95 * h, -0.2 * d, screen());
  box(g, 0.1 * w, 0.05 * h, 0.14 * d, 0.07 * w, 0.825 * h, -0.36 * d, darkMetal());
};

const selfCheckout: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color), light = mat(shade(color, 1.5));
  // Scanner unit on the right, its screen on a column at the back.
  box(g, 0.5 * w, 0.6 * h, d, 0.25 * w, 0.3 * h, 0, body);
  box(g, 0.34 * w, 0.012 * h, 0.36 * d, 0.25 * w, 0.606 * h, 0.04 * d, glass('#93c5fd', 0.7));
  box(g, 0.4 * w, 0.4 * h, 0.14 * d, 0.25 * w, 0.8 * h, -0.43 * d, body);
  box(g, 0.34 * w, 0.26 * h, 0.02 * d, 0.25 * w, 0.84 * h, -0.35 * d, screen());
  box(g, 0.1 * w, 0.1 * h, 0.1 * d, 0.39 * w, 0.65 * h, 0.36 * d, darkMetal());
  box(g, 0.3 * w, 0.03 * h, 0.03 * d, 0.2 * w, 0.4 * h, 0.5 * d - 0.015 * d, darkMetal());
  // Bagging shelf on the left with a bag frame.
  box(g, 0.5 * w, 0.32 * h, d, -0.25 * w, 0.16 * h, 0, light);
  for (const x of [-0.46 * w, -0.04 * w]) box(g, 0.02 * w, 0.3 * h, 0.03 * d, x, 0.47 * h, -0.3 * d, steel());
  box(g, 0.44 * w, 0.02 * h, 0.03 * d, -0.25 * w, 0.62 * h, -0.3 * d, steel());
  box(g, 0.02 * w, 0.02 * h, 0.5 * d, -0.25 * w, 0.62 * h, -0.05 * d, steel());
  box(g, 0.02 * w, 0.4 * h, 0.03 * d, -0.49 * w, 0.52 * h, 0.4 * d, steel());
};

const ticketKiosk: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color), dark = mat(shade(color, 0.6));
  box(g, w, 0.04 * h, d, 0, 0.02 * h, 0, dark);
  // Slim tower at the back; the head carries a screen that leans back from the front.
  box(g, 0.8 * w, 0.6 * h, 0.5 * d, 0, 0.34 * h, -0.2 * d, body);
  box(g, w, 0.36 * h, 0.4 * d, 0, 0.82 * h, -0.3 * d, body);
  strut(g, [0, 0.62 * h, 0.36 * d], [0, 0.96 * h, -0.08 * d], 0.96 * w, 0.06 * d, dark);
  strut(g, [0, 0.66 * h, 0.37 * d], [0, 0.93 * h, -0.02 * d], 0.8 * w, 0.03 * d, screen());
  box(g, 0.9 * w, 0.04 * h, 0.9 * d, 0, 0.61 * h, 0.03 * d, dark);
  // Ticket slot and card reader on the front of the tower.
  box(g, 0.4 * w, 0.02 * h, 0.03 * d, 0, 0.5 * h, 0.06 * d, rubber());
  box(g, 0.16 * w, 0.06 * h, 0.05 * d, 0.24 * w, 0.4 * h, 0.07 * d, darkMetal());
};

const receptionDesk: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color), top = mat(shade(color, 1.45)), dark = mat(shade(color, 0.7)), work = 0.68 * h;
  // Raised ledge toward the visitors, returning along the left end.
  box(g, w, 0.96 * h, 0.1 * d, 0, 0.48 * h, 0.36 * d, body);
  box(g, w, 0.04 * h, 0.3 * d, 0, 0.98 * h, 0.35 * d, top);
  box(g, 0.05 * w, 0.96 * h, 0.72 * d, -0.455 * w, 0.48 * h, -0.14 * d, body);
  box(g, 0.14 * w, 0.04 * h, 0.72 * d, -0.43 * w, 0.98 * h, -0.14 * d, top);
  box(g, 0.6 * w, 0.1 * h, 0.012 * d, 0.1 * w, 0.6 * h, 0.416 * d, top);
  // Staff worktop behind it, a drawer pedestal and the end panel.
  box(g, 0.86 * w, 0.04 * h, 0.8 * d, 0.07 * w, work, -0.1 * d, top);
  box(g, 0.03 * w, work, 0.8 * d, 0.485 * w, work / 2, -0.1 * d, body);
  box(g, 0.2 * w, work - 0.08 * h, 0.6 * d, 0.36 * w, (work - 0.08 * h) / 2 + 0.04 * h, 0, dark);
  // Screen with its back to the visitors, keyboard in front of the staff seat.
  box(g, 0.2 * w, 0.2 * h, 0.03 * d, 0.2 * w, work + 0.16 * h, 0.1 * d, screen());
  box(g, 0.03 * w, 0.08 * h, 0.03 * d, 0.2 * w, work + 0.05 * h, 0.12 * d, darkMetal());
  box(g, 0.18 * w, 0.015 * h, 0.12 * d, 0.2 * w, work + 0.028 * h, -0.2 * d, darkMetal());
};

const gondolaShelving: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color), light = mat(shade(color, 1.5)), dark = mat(shade(color, 0.65));
  // Base deck, the pegboard spine and the two end uprights.
  box(g, w, 0.1 * h, d, 0, 0.05 * h, 0, body);
  box(g, w, 0.02 * h, d, 0, 0.11 * h, 0, light);
  box(g, 0.96 * w, 0.86 * h, 0.03 * d, 0, 0.55 * h, 0, light);
  for (const x of [-0.485 * w, 0.485 * w]) box(g, 0.03 * w, h, 0.1 * d, x, h / 2, 0, dark);
  box(g, w, 0.03 * h, 0.06 * d, 0, 0.985 * h, 0, dark);
  // Shelves on both faces, each with a price rail on its edge.
  for (const side of [-1, 1]) for (const y of [0.36, 0.58, 0.8]) {
    box(g, 0.94 * w, 0.015 * h, 0.32 * d, 0, y * h, side * 0.175 * d, body);
    box(g, 0.94 * w, 0.03 * h, 0.012 * d, 0, y * h, side * 0.34 * d, light);
  }
};

const glassDisplayCase: SetModelBuilder = (g, w, d, h, color) => {
  const base = 0.35 * h, pane = glass(), frame = steel(), body = mat(shade(color, 0.55)), t = Math.min(w, d) * 0.03;
  box(g, w, base, d, 0, base / 2, 0, body);
  box(g, w, 0.04 * h, d * 1, 0, 0.02 * h, 0, mat(shade(color, 0.4)));
  // Glass front, top and ends on a slim frame; solid service doors at the back.
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) box(g, t, h - base, t, ix * (w / 2 - t / 2), (h + base) / 2, iz * (d / 2 - t / 2), frame);
  box(g, w - t * 2, h - base - t, t * 0.4, 0, (h + base) / 2, d / 2 - t / 2, pane);
  for (const ix of [-1, 1]) box(g, t * 0.4, h - base - t, d - t * 2, ix * (w / 2 - t / 2), (h + base) / 2, 0, pane);
  box(g, w, t * 0.6, d, 0, h - t * 0.3, 0, pane);
  box(g, w - t * 2, h - base - t, t, 0, (h + base) / 2, -d / 2 + t / 2, body);
  box(g, w - t * 3, 0.015 * h, d * 0.7, 0, base + (h - base) * 0.5, 0, pane);
  box(g, w - t * 2, 0.02 * h, d - t * 2, 0, base + 0.01 * h, 0, mat('#f1f5f9'));
};

const garmentRack: SetModelBuilder = (g, w, d, h, color) => {
  const frame = mat(color, 0.35, 0.7), r = 0.03 * h, t = 0.025 * w, x = w / 2 - t / 2;
  castors(g, w, d, r);
  // Two end frames, a top rail to hang from and a low tie; open below.
  for (const side of [-1, 1]) {
    box(g, t, t, d - r * 2, side * x, r * 2 + t / 2, 0, frame);
    box(g, t, h - r * 2 - t, t, side * x, (h + r * 2 + t) / 2, 0, frame);
  }
  cylinder(g, t * 0.5, w, 0, h - t * 0.5, 0, frame, 'x');
  box(g, w - t, t * 0.7, t * 0.7, 0, 0.14 * h, 0, frame);
  // Hangers, some with a garment on them.
  const cloth = ['#e2e8f0', '#64748b', '#0f766e', '#f1f5f9', '#b45309'];
  for (let i = 0; i < 9; i++) {
    const hx = -0.38 * w + 0.095 * w * i;
    box(g, 0.006 * w, 0.02 * h, 0.72 * d, hx, h - t - 0.03 * h, 0, steel());
    if (i % 2 === 0) box(g, 0.03 * w, 0.42 * h, 0.7 * d, hx, h - t - 0.25 * h, 0, mat(cloth[i / 2], 0.9, 0));
  }
};

const refrigeratedDisplay: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(shade(color, 0.92), 0.5), inner = mat('#f8fafc', 0.5), dark = mat('#475569'), side = 0.04 * w;
  // Solid back, ends, base and canopy; the front stays open over a low glass riser.
  box(g, w, h, 0.1 * d, 0, h / 2, -0.45 * d, body);
  for (const x of [-1, 1]) box(g, side, h, d, x * (w / 2 - side / 2), h / 2, 0, body);
  box(g, w - side * 2, 0.2 * h, 0.9 * d, 0, 0.1 * h, 0.05 * d, body);
  box(g, w - side * 2, 0.06 * h, 0.03 * d, 0, 0.08 * h, 0.485 * d, dark);
  box(g, w - side * 2, 0.12 * h, 0.66 * d, 0, 0.94 * h, -0.07 * d, body);
  box(g, w - side * 2, 0.02 * h, 0.06 * d, 0, 0.87 * h, 0.2 * d, mat('#fef9c3', 0.3));
  box(g, w - side * 2, 0.68 * h, 0.02 * d, 0, 0.54 * h, -0.39 * d, inner);
  box(g, w - side * 2, 0.1 * h, 0.02 * d, 0, 0.25 * h, 0.47 * d, glass());
  // Shelves get shallower toward the top.
  [0.21, 0.38, 0.54, 0.7].forEach((y, i) => {
    const depth = (0.8 - i * 0.1) * d;
    box(g, w - side * 2, 0.015 * h, depth, 0, y * h, -0.4 * d + depth / 2, inner);
    box(g, w - side * 2, 0.03 * h, 0.012 * d, 0, y * h, -0.4 * d + depth, dark);
  });
};

const palletRack: SetModelBuilder = (g, w, d, h, color) => {
  const upright = mat('#475569', 0.5, 0.5), beam = mat(color, 0.55, 0.3), t = Math.min(0.03 * w, 0.08 * d), x = w / 2 - t / 2, z = d / 2 - t / 2;
  // Upright frames at the two ends, braced front to back.
  for (const side of [-1, 1]) {
    for (const iz of [-1, 1]) {
      box(g, t, h, t, side * x, h / 2, iz * z, upright);
      box(g, t * 1.6, 0.006 * h, t * 1.6, side * (w / 2 - t * 0.8), 0.003 * h, iz * (d / 2 - t * 0.8), upright);
    }
    for (const y of [0.06, 0.36, 0.66, 0.96]) box(g, t * 0.5, t * 0.5, d - t * 2, side * x, y * h, 0, upright);
    for (let i = 0; i < 3; i++) {
      strut(g, [side * x, (0.06 + 0.3 * i) * h, (i % 2 ? 1 : -1) * (z - t)], [side * x, (0.36 + 0.3 * i) * h, (i % 2 ? -1 : 1) * (z - t)], t * 0.4, t * 0.4, upright);
    }
  }
  // Beam pairs at three levels carry wire decks; the bays below stay open.
  for (const y of [0.3, 0.6, 0.9]) {
    for (const iz of [-1, 1]) box(g, w - t * 2, 0.03 * h, t, 0, y * h, iz * z, beam);
    box(g, w - t * 2, 0.004 * h, d - t * 2, 0, (y + 0.017) * h, 0, steel());
  }
};

const serverRack: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.5, 0.4), mesh = mat(shade(color, 1.35), 0.8, 0.3);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) box(g, 0.1 * w, 0.02 * h, 0.06 * d, ix * 0.4 * w, 0.01 * h, iz * 0.44 * d, rubber());
  box(g, w, 0.98 * h, 0.96 * d, 0, 0.51 * h, -0.02 * d, body);
  // Perforated front door: a lighter mesh panel in a dark frame, handle on the right.
  box(g, w, 0.98 * h, 0.03 * d, 0, 0.51 * h, 0.475 * d, body);
  box(g, 0.84 * w, 0.9 * h, 0.01 * d, 0, 0.51 * h, 0.495 * d, mesh);
  box(g, 0.04 * w, 0.1 * h, 0.006 * d, 0.44 * w, 0.52 * h, 0.497 * d, steel());
  // Status lights behind the mesh, vents on the top.
  for (let i = 0; i < 4; i++) box(g, 0.5 * w, 0.006 * h, 0.004 * d, -0.1 * w, (0.3 + i * 0.15) * h, 0.498 * d, mat('#22c55e', 0.3));
  box(g, 0.7 * w, 0.005 * h, 0.5 * d, 0, 0.9975 * h, -0.1 * d, mesh);
};

const openFrameServerRack: SetModelBuilder = (g, w, d, h, color) => {
  const frame = mat(color, 0.5, 0.5), t = Math.min(0.1 * w, 0.08 * d), x = w / 2 - t / 2, z = d / 2 - t / 2;
  // Four posts tied at the floor and the top; nothing closes the sides.
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) box(g, t, h, t, ix * x, h / 2, iz * z, frame);
  for (const y of [t / 2, h - t / 2]) {
    for (const ix of [-1, 1]) box(g, t, t, d - t * 2, ix * x, y, 0, frame);
    for (const iz of [-1, 1]) box(g, w - t * 2, t, t, 0, y, iz * z, frame);
  }
  // Equipment hangs from the front posts and stops short of the back.
  const units: [number, number, string][] = [[0.2, 0.09, '#1f2937'], [0.34, 0.045, '#475569'], [0.42, 0.045, '#475569'], [0.56, 0.13, '#111827'], [0.76, 0.09, '#1f2937']];
  for (const [y, size, tone] of units) {
    box(g, w - t * 2, size * h, 0.62 * d, 0, y * h, d / 2 - t * 0.4 - 0.31 * d, mat(tone, 0.5, 0.4));
    box(g, w, size * h * 0.9, 0.01 * d, 0, y * h, d / 2 - t * 0.4, mat('#94a3b8', 0.4, 0.6));
    box(g, 0.3 * w, 0.008 * h, 0.004 * d, -0.15 * w, y * h, d / 2 - t * 0.4 + 0.006 * d, mat('#22c55e', 0.3));
  }
};

export const retailModels: Record<string, SetModelBuilder> = {
  checkout_lane: checkoutLane,
  self_checkout: selfCheckout,
  ticket_kiosk: ticketKiosk,
  reception_desk: receptionDesk,
  gondola_shelving: gondolaShelving,
  glass_display_case: glassDisplayCase,
  garment_rack: garmentRack,
  refrigerated_display: refrigeratedDisplay,
  pallet_rack: palletRack,
  server_rack: serverRack,
  open_frame_server_rack: openFrameServerRack,
};
