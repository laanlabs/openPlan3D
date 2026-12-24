import { arrow, circle, line, plate, roundRect, tint, type SetIconDrawer } from '../kit2d';
import { body, frontChevron, poly, slab, strokes } from './parts2d';

// Counters & kiosks, racks & displays. Front (+d/2) is where the customer or operator stands.

const checkoutLane: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, edge = -0.08 * d;
  // Cashier's side at the back: the till desk and the stool.
  slab(ctx, 0.02 * w, T, 0.3 * w, edge - T, tint(color, '80'));
  slab(ctx, 0.1 * w, T + 0.1 * d, 0.14 * w, 0.14 * d, paper);
  circle(ctx, -0.14 * w, T + 0.21 * d, Math.min(w * 0.05, d * 0.14));
  // The counter runs along the customer aisle.
  plate(ctx, L, edge, w, d / 2 - edge);
  const by = edge + 0.09 * d, bh = d / 2 - edge - 0.18 * d;
  slab(ctx, L + 0.04 * w, by, 0.46 * w, bh, tint(color, '90'));
  arrow(ctx, L + 0.1 * w, by + bh / 2, L + 0.44 * w, by + bh / 2, Math.min(bh * 0.35, w * 0.04));
  // Scanner glass, then the bagging well.
  slab(ctx, 0.05 * w, by, 0.14 * w, bh, paper);
  line(ctx, 0.05 * w, by, 0.19 * w, by + bh); line(ctx, 0.19 * w, by, 0.05 * w, by + bh);
  roundRect(ctx, 0.24 * w, by, 0.22 * w, bh, Math.min(w, d) * 0.05); ctx.stroke();
};

const selfCheckout: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  body(ctx, w, d);
  // Bagging shelf on the left with two bag bays.
  roundRect(ctx, L + 0.05 * w, T + 0.14 * d, 0.4 * w, 0.72 * d, Math.min(w, d) * 0.06); ctx.stroke();
  line(ctx, L + 0.25 * w, T + 0.14 * d, L + 0.25 * w, T + 0.86 * d);
  // Scanner unit on the right: screen at the back facing the front, glass in the middle.
  slab(ctx, 0, T, w / 2, d, tint(color, '70'));
  slab(ctx, 0.06 * w, T + 0.07 * d, 0.38 * w, 0.12 * d, tint(color, 'd0'));
  slab(ctx, 0.08 * w, -0.14 * d, 0.34 * w, 0.36 * d, paper);
  line(ctx, 0.08 * w, 0.04 * d, 0.42 * w, 0.04 * d);
  slab(ctx, 0.34 * w, 0.3 * d, 0.1 * w, 0.12 * d);
};

const ticketKiosk: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  body(ctx, w, d, Math.min(w, d) * 0.08);
  // Tower at the back, the sloping screen in front of it.
  slab(ctx, L + 0.1 * w, T + 0.08 * d, 0.8 * w, 0.24 * d, tint(color, '80'));
  poly(ctx, [L + 0.14 * w, T + 0.32 * d, w / 2 - 0.14 * w, T + 0.32 * d, w / 2 - 0.08 * w, 0.24 * d, L + 0.08 * w, 0.24 * d], tint(color, 'c0'));
  // Ticket slot.
  line(ctx, -0.2 * w, 0.37 * d, 0.2 * w, 0.37 * d);
};

const receptionDesk: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, R = w / 2, B = d / 2;
  body(ctx, w, d);
  // Raised visitor ledge along the front, returning along the left end.
  poly(ctx, [L, T, L + 0.14 * w, T, L + 0.14 * w, B - 0.3 * d, R, B - 0.3 * d, R, B, L, B], tint(color, 'a0'));
  // Staff side: screen with its back to the ledge, keyboard behind it.
  slab(ctx, 0.08 * w, B - 0.44 * d, 0.24 * w, 0.05 * d, tint(color, 'd0'));
  slab(ctx, 0.1 * w, T + 0.26 * d, 0.2 * w, 0.14 * d, paper);
};

const gondolaShelving: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  body(ctx, w, d, 1);
  // Shelf edges stand back from the base deck on both sides of the spine.
  strokes(ctx, L, T + 0.14 * d, w / 2, T + 0.14 * d, 0, 0.72 * d, 2);
  slab(ctx, L, -0.04 * d, w, 0.08 * d, tint(color, 'c0'));
  const post = Math.min(0.06 * w, 0.2 * d);
  slab(ctx, L, -0.1 * d, post, 0.2 * d, tint(color, 'e0'));
  slab(ctx, w / 2 - post, -0.1 * d, post, 0.2 * d, tint(color, 'e0'));
};

const glassDisplayCase: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, inset = Math.min(w, d) * 0.08;
  slab(ctx, L, T, w, d, tint(color, '30'));
  ctx.strokeRect(L + inset, T + inset, w - inset * 2, d - inset * 2);
  // Service doors at the back; the glass front faces the customer.
  slab(ctx, L, T, w, 0.16 * d, tint(color, 'a0'));
  line(ctx, 0, T, 0, T + 0.16 * d);
  // Sheen strokes say "glass".
  const s = Math.min(w, d) * 0.22;
  line(ctx, -0.12 * w - s / 2, 0.12 * d + s / 2, -0.12 * w + s / 2, 0.12 * d - s / 2);
  line(ctx, -0.12 * w + s * 0.1, 0.12 * d + s / 2, -0.12 * w + s * 0.9, 0.12 * d - s * 0.3);
};

const garmentRack: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, foot = 0.045 * w;
  // Hangers across the rail; the rack is open, so no filled footprint.
  strokes(ctx, -0.37 * w, -0.36 * d, -0.34 * w, 0.36 * d, 0.71 * w, 0, 8);
  slab(ctx, L + foot, -0.035 * d, w - foot * 2, 0.07 * d, paper);
  slab(ctx, L, T, foot, d, tint(color, 'a0'));
  slab(ctx, w / 2 - foot, T, foot, d, tint(color, 'a0'));
};

const refrigeratedDisplay: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, side = 0.04 * w;
  slab(ctx, L, T, w, d, tint(color, '40'));
  // Solid back and ends; shelves step toward the open front.
  slab(ctx, L, T, w, 0.16 * d, tint(color, 'd0'));
  slab(ctx, L, T, side, d, tint(color, '90'));
  slab(ctx, w / 2 - side, T, side, d, tint(color, '90'));
  strokes(ctx, L + side, T + 0.4 * d, w / 2 - side, T + 0.4 * d, 0, 0.24 * d, 2);
  // Front bumper rail.
  slab(ctx, L + side, d / 2 - 0.08 * d, w - side * 2, 0.08 * d);
};

const palletRack: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, post = Math.min(0.05 * w, 0.14 * d), beam = 0.07 * d;
  // Pallet positions in the bay, outline only.
  ctx.strokeRect(L + 0.07 * w, T + 0.12 * d, 0.4 * w, 0.76 * d);
  ctx.strokeRect(0.03 * w, T + 0.12 * d, 0.4 * w, 0.76 * d);
  // Beams at the front and back, upright frames at the ends.
  slab(ctx, L, T, w, beam, tint(color, 'a0'));
  slab(ctx, L, d / 2 - beam, w, beam, tint(color, 'a0'));
  for (const x of [L, w / 2 - post]) {
    ctx.strokeRect(x + post * 0.25, T, post * 0.5, d);
    slab(ctx, x, T, post, post, tint(color, 'f0'));
    slab(ctx, x, d / 2 - post, post, post, tint(color, 'f0'));
  }
};

const serverRack: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, door = 0.1 * d;
  slab(ctx, L, T, w, d, tint(color, '70'));
  // Mounting rails inside, a thin rear door, and the perforated front door.
  strokes(ctx, L + 0.12 * w, T + 0.05 * d, L + 0.12 * w, d / 2 - door, 0.76 * w, 0, 2);
  line(ctx, L, T + 0.05 * d, w / 2, T + 0.05 * d);
  slab(ctx, L, d / 2 - door, w, door, tint(color, 'd0'));
  strokes(ctx, L + 0.15 * w, d / 2 - door * 0.75, L + 0.15 * w, d / 2 - door * 0.25, 0.7 * w, 0, 6);
  frontChevron(ctx, 0, d / 2 - door - 0.08 * d, Math.min(0.22 * w, 0.16 * d));
};

const openFrameServerRack: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, post = Math.min(0.14 * w, 0.12 * d);
  // Base rails join the four posts; nothing closes the sides.
  ctx.strokeRect(L + post * 0.2, T + post / 2, post * 0.6, d - post);
  ctx.strokeRect(w / 2 - post * 0.8, T + post / 2, post * 0.6, d - post);
  // Equipment hangs from the front posts and stops short of the back.
  plate(ctx, L + post, d / 2 - post * 0.6 - 0.62 * d, w - post * 2, 0.62 * d, 1);
  slab(ctx, L + post, d / 2 - post * 0.6 - 0.07 * d, w - post * 2, 0.07 * d, tint(color, 'c0'));
  for (const x of [L, w / 2 - post]) for (const y of [T, d / 2 - post]) slab(ctx, x, y, post, post, tint(color, 'f0'));
};

export const retailIcons: Record<string, SetIconDrawer> = {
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
