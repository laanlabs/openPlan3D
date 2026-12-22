import { box, cylinder, darkMetal, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { drawerFronts, screen, strut } from './parts3d';

// Office equipment. Layouts mirror the plan symbols in icons-equipment.ts: +z is the front.

const photocopier: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.6, 0.1), dark = mat(shade(color, 0.55), 0.6, 0.1), main = 0.8 * w, cx = -w / 2 + main / 2, front = 0.42 * d;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 0.025 * h, 0.03 * w, cx + ix * 0.4 * main, 0.025 * h, iz * 0.4 * d - 0.04 * d, rubber(), 'x');
  // Paper drawers pull out at the front.
  box(g, main, 0.67 * h, front + d / 2, cx, 0.385 * h, (front - d / 2) / 2, body);
  drawerFronts(g, main, 0.54 * h, cx, 0.34 * h, front, 3, 0.02 * d, mat(shade(color, 0.9), 0.6, 0.1));
  // Output gap, then the scanner with its lid hinged at the back.
  box(g, main * 0.9, 0.08 * h, (front + d / 2) * 0.9, cx, 0.76 * h, (front - d / 2) / 2, dark);
  box(g, main, 0.12 * h, front + d / 2, cx, 0.86 * h, (front - d / 2) / 2, body);
  box(g, main * 0.94, 0.08 * h, 0.74 * d, cx, 0.96 * h, -0.13 * d, mat(shade(color, 1.4), 0.6, 0.1));
  strut(g, [cx, 0.95 * h, -0.1 * d], [cx, 0.98 * h, 0.16 * d], main * 0.6, 0.008 * h, body);
  // Control panel on the front edge, output tray on the right side.
  strut(g, [cx, 0.9 * h, 0.5 * d - 0.01 * h], [cx, 0.95 * h, 0.3 * d], main * 0.9, 0.02 * h, dark);
  strut(g, [cx - 0.12 * main, 0.915 * h, 0.5 * d - 0.01 * h], [cx - 0.12 * main, 0.955 * h, 0.33 * d], main * 0.4, 0.02 * h, screen());
  box(g, w - main, 0.015 * h, 0.5 * d, w / 2 - (w - main) / 2, 0.66 * h, -0.05 * d, body);
  box(g, (w - main) * 0.8, 0.012 * h, 0.4 * d, w / 2 - (w - main) / 2 - 0.01 * w, 0.674 * h, -0.05 * d, mat('#ffffff', 0.9, 0));
};

const wideFormatPlotter: SetModelBuilder = (g, w, d, h, color) => {
  const body = mat(color, 0.6, 0.1), dark = mat(shade(color, 0.5), 0.6, 0.1), frame = darkMetal(), barZ = -0.275 * d, barY = 0.8 * h;
  // Stand: two legs on feet that run front to back, tied by a rail.
  for (const ix of [-1, 1]) {
    box(g, 0.05 * w, 0.05 * h, d, ix * 0.4 * w, 0.025 * h, 0, frame);
    box(g, 0.04 * w, 0.64 * h, 0.12 * d, ix * 0.4 * w, 0.37 * h, barZ, frame);
  }
  box(g, 0.8 * w, 0.04 * h, 0.04 * d, 0, 0.3 * h, barZ, frame);
  // Print bar across the back, taller end caps, control panel on the right one.
  box(g, 0.8 * w, 0.2 * h, 0.4 * d, 0, barY, barZ, body);
  cylinder(g, Math.min(0.07 * h, 0.12 * d), 0.78 * w, 0, 0.9 * h, barZ - 0.06 * d, mat(shade(color, 1.4), 0.6, 0.1), 'x');
  box(g, 0.08 * w, 0.3 * h, 0.45 * d, -0.46 * w, 0.82 * h, barZ, dark);
  box(g, 0.14 * w, 0.32 * h, 0.45 * d, 0.43 * w, 0.84 * h, barZ, dark);
  strut(g, [0.43 * w, 0.99 * h, barZ - 0.1 * d], [0.43 * w, 0.94 * h, barZ + 0.2 * d], 0.1 * w, 0.01 * h, screen());
  // A sheet leaves the front of the bar and drops into the cloth basket.
  strut(g, [0, 0.72 * h, barZ + 0.2 * d + 0.01 * d], [0, 0.4 * h, 0.1 * d], 0.52 * w, 0.004 * h, mat('#ffffff', 0.9, 0));
  cylinder(g, 0.012 * h, 0.76 * w, 0, 0.36 * h, 0.5 * d - 0.012 * h, steel(), 'x', 0.012 * h, 10);
  for (const ix of [-1, 1]) strut(g, [ix * 0.38 * w, 0.3 * h, barZ], [ix * 0.38 * w, 0.36 * h, 0.5 * d - 0.03 * h], 0.012 * w, 0.012 * w, steel());
  strut(g, [0, 0.36 * h, 0.5 * d - 0.03 * h], [0, 0.22 * h, barZ + 0.1 * d], 0.74 * w, 0.004 * h, mat('#cbd5e1', 0.95, 0));
  strut(g, [0, 0.22 * h, barZ + 0.1 * d], [0, 0.6 * h, barZ - 0.02 * d], 0.74 * w, 0.004 * h, mat('#cbd5e1', 0.95, 0));
};

const waitingSeats: SetModelBuilder = (g, w, d, h, color) => {
  const shell = mat(color, 0.6, 0.1), frame = steel(), seat = w / 3, seatY = 0.5 * h;
  // One beam on two legs, each leg on a foot that runs front to back.
  box(g, 0.96 * w, 0.07 * h, 0.1 * d, 0, 0.4 * h, -0.05 * d, frame);
  for (const ix of [-1, 1]) {
    box(g, 0.03 * w, 0.37 * h, 0.08 * d, ix * 0.33 * w, 0.2 * h, -0.05 * d, frame);
    box(g, 0.04 * w, 0.03 * h, 0.9 * d, ix * 0.33 * w, 0.015 * h, 0, frame);
  }
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + seat * (i + 0.5);
    // Seat pan toward the front, backrest leaning back at the rear.
    box(g, seat * 0.88, 0.06 * h, 0.66 * d, x, seatY, 0.17 * d, shell);
    box(g, seat * 0.5, 0.06 * h, 0.1 * d, x, seatY - 0.06 * h, -0.05 * d, frame);
    strut(g, [x, seatY + 0.02 * h, -0.2 * d], [x, 0.97 * h, -0.44 * d], seat * 0.88, 0.07 * d, shell);
  }
  // Armrests at the two ends.
  for (const ix of [-1, 1]) {
    box(g, 0.02 * w, 0.03 * h, 0.5 * d, ix * 0.49 * w, 0.7 * h, 0.05 * d, frame);
    box(g, 0.02 * w, 0.2 * h, 0.04 * d, ix * 0.49 * w, 0.6 * h, 0.28 * d, frame);
  }
};

export const officeModels: Record<string, SetModelBuilder> = {
  photocopier,
  wide_format_plotter: wideFormatPlotter,
  waiting_seats: waitingSeats,
};
