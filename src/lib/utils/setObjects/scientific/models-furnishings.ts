import { box, cylinder, darkMetal, glass, mat, rubber, shade, sphere, steel, type SetModelBuilder } from '../kit3d';
import { atSize, handle, marker, profile, ring, screen, tube } from './shapes3d';

const labTrolley: SetModelBuilder = (g, w, d, h, color) => {
  const m = Math.min(w, d), r = m * 0.03, cr = m * 0.09, bw = w * 0.9, cx = -w * 0.05;
  const px = bw / 2 - r, pz = d / 2 - r, tray = mat(color, 0.4, 0.4);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) {
    cylinder(g, cr, cr * 0.7, cx + ix * (px - cr * 0.3), cr, iz * (pz - cr * 0.3), rubber(), 'x');
    cylinder(g, r, h * 0.9 - cr * 1.6, cx + ix * px, (h * 0.9 + cr * 1.6) / 2, iz * pz, steel());
  }
  for (const y of [0.22, 0.55, 0.88]) box(g, bw, h * 0.03, d, cx, h * y, 0, tray);
  // Lips keep things on the top shelf.
  for (const iz of [-1, 1]) box(g, bw, h * 0.03, r * 0.6, cx, h * 0.91, iz * (d / 2 - r * 0.3), tray);
  box(g, r * 0.6, h * 0.03, d, cx - bw / 2 + r * 0.3, h * 0.91, 0, tray);
  // Push handle at the +x end.
  for (const iz of [-1, 1]) tube(g, r * 0.8, [cx + px, h * 0.88, iz * pz], [w / 2 - r, h - r, iz * pz], steel());
  cylinder(g, r, d, w / 2 - r, h - r, 0, steel(), 'z');
};

const labStool: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 40, 40, 65);
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + i * Math.PI * 2 / 5, cos = Math.cos(a), sin = Math.sin(a);
    sphere(g, 2.4, cos * 17.5, 2.4, sin * 17.5, rubber());
    const spoke = box(g, 17.5, 2, 3, cos * 8.75, 5.6, sin * 8.75, darkMetal());
    spoke.rotation.y = -a;
  }
  cylinder(g, 3.4, 4, 0, 6.5, 0, darkMetal());
  // Gas lift: a sleeve with the bright piston above it.
  cylinder(g, 2.8, 24, 0, 20, 0, darkMetal());
  cylinder(g, 1.8, 26, 0, 44, 0, steel());
  // Foot ring on three stays.
  ring(g, 14, 0.9, [0, 24, 0], [0, 1, 0], steel());
  for (let i = 0; i < 3; i++) {
    const stay = box(g, 14, 0.8, 1.2, Math.cos(i * 2.094) * 7, 24, Math.sin(i * 2.094) * 7, steel());
    stay.rotation.y = -i * 2.094;
  }
  cylinder(g, 13, 2, 0, 56.5, 0, darkMetal(), 'y', 15);
  cylinder(g, 17, 7.5, 0, 61.25, 0, mat(color, 0.8, 0), 'y', 16.5, 28);
};

const dryStorageCabinet: SetModelBuilder = (g, w, d, h, color) => {
  const t = Math.min(w, d) * 0.04, body = mat(color, 0.5, 0.2), cd = d * 0.95, zc = -d * 0.025;
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, t * 0.8, h * 0.03, ix * (w / 2 - t * 1.5), h * 0.015, zc + iz * (cd / 2 - t * 1.5), rubber());
  // Control unit at the bottom with the humidity display.
  box(g, w, h * 0.12, cd, 0, h * 0.09, zc, body);
  box(g, w * 0.22, h * 0.045, d * 0.01, w * 0.28, h * 0.09, zc + cd / 2, screen());
  for (const ix of [-1, 1]) box(g, t, h * 0.82, cd, ix * (w / 2 - t / 2), h * 0.56, zc, body);
  box(g, w, h * 0.82, t, 0, h * 0.56, zc - cd / 2 + t / 2, body);
  box(g, w, h * 0.03, cd, 0, h * 0.985, zc, body);
  for (let i = 1; i <= 4; i++) box(g, w - t * 2, h * 0.008, cd * 0.86, 0, h * (0.15 + 0.82 * i / 5), zc, steel());
  // A few reels and boxes behind the glass.
  for (const [x, i] of [[-0.2, 1], [0.15, 2], [-0.05, 3]]) box(g, w * 0.3, h * 0.07, cd * 0.5, w * x, h * (0.15 + 0.82 * i / 5 + 0.039), zc, mat(shade(color, 0.6)));
  // Glass doors at the front.
  const dz = zc + cd / 2 - d * 0.012;
  for (const ix of [-1, 1]) box(g, w / 2 - t * 1.2, h * 0.8, d * 0.012, ix * (w / 4 - t * 0.2), h * 0.56, dz, glass());
  box(g, t * 0.6, h * 0.82, d * 0.024, 0, h * 0.56, dz, body);
  for (const ix of [-1, 1]) handle(g, h * 0.14, ix * w * 0.06, h * 0.56, dz + d * 0.006, d * 0.018, true);
};

const labSink: SetModelBuilder = (g, w, d, h, color) => {
  const topY = h * 0.8, slab = h * 0.035, under = topY - slab, t = Math.min(w, d) * 0.03, m = Math.min(w, d);
  const body = mat(color, 0.6, 0.1), top = mat(shade(color, 0.5), 0.4, 0.2);
  box(g, w * 0.96, h * 0.08, d * 0.84, 0, h * 0.04, -d * 0.03, mat(shade(color, 0.4)));
  const sy = (under + h * 0.08) / 2, sh = under - h * 0.08;
  for (const ix of [-1, 1]) box(g, t, sh, d * 0.92, ix * (w / 2 - t / 2), sy, -d * 0.03, body);
  box(g, w, sh, t, 0, sy, -d * 0.49 + t / 2, body);
  for (const ix of [-1, 1]) {
    box(g, w * 0.495, sh * 0.97, t, ix * w * 0.25, sy, d * 0.43 - t / 2, mat(shade(color, 1.2)));
    handle(g, sh * 0.2, ix * w * 0.05, sy + sh * 0.25, d * 0.43, d * 0.02, true);
  }
  // Worktop in four pieces round the bowl; the drainer is the wide piece at the right.
  const bx0 = -w * 0.4, bx1 = w * 0.02, bz0 = -d * 0.2, bz1 = d * 0.36, ty = topY - slab / 2, bcx = (bx0 + bx1) / 2, bcz = (bz0 + bz1) / 2;
  box(g, bx0 + w / 2, slab, d, (bx0 - w / 2) / 2, ty, 0, top);
  box(g, w / 2 - bx1, slab, d, (bx1 + w / 2) / 2, ty, 0, top);
  box(g, bx1 - bx0, slab, bz0 + d / 2, bcx, ty, (bz0 - d / 2) / 2, top);
  box(g, bx1 - bx0, slab, d / 2 - bz1, bcx, ty, (bz1 + d / 2) / 2, top);
  // Deep bowl.
  const floorY = h * 0.5, wallH = under - floorY;
  box(g, bx1 - bx0, h * 0.01, bz1 - bz0, bcx, floorY, bcz, steel());
  for (const iz of [bz0, bz1]) box(g, bx1 - bx0, wallH, t * 0.2, bcx, floorY + wallH / 2, iz, steel());
  for (const ix of [bx0, bx1]) box(g, t * 0.2, wallH, bz1 - bz0, ix, floorY + wallH / 2, bcz, steel());
  cylinder(g, m * 0.035, h * 0.006, bcx, floorY + h * 0.008, bcz, darkMetal());
  // Swan-neck tap at the back.
  const r = m * 0.018, tz = -d * 0.36;
  cylinder(g, r * 1.6, h * 0.03, bcx, topY + h * 0.015, tz, steel());
  tube(g, r, [bcx, topY, tz], [bcx, h * 0.93, tz], steel());
  tube(g, r, [bcx, h * 0.93, tz], [bcx, h - r * 1.5, tz + d * 0.1], steel());
  tube(g, r, [bcx, h - r * 1.5, tz + d * 0.1], [bcx, h * 0.95, tz + d * 0.2], steel());
  tube(g, r, [bcx, h * 0.95, tz + d * 0.2], [bcx, h * 0.89, tz + d * 0.22], steel());
  box(g, w * 0.05, r, r * 1.5, bcx + w * 0.045, topY + h * 0.035, tz, darkMetal());
  // Drainer grooves and the pegboard behind them.
  for (let i = 0; i < 4; i++) box(g, w * 0.36, h * 0.004, d * 0.02, w * 0.26, topY + h * 0.002, -d * 0.12 + i * d * 0.14, mat(shade(color, 0.35)));
  box(g, w * 0.44, h - topY - h * 0.01, d * 0.03, w * 0.26, (h + topY + h * 0.01) / 2, -d * 0.485, mat(shade(color, 1.3)));
  for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
    cylinder(g, m * 0.012, d * 0.08, w * (0.11 + i * 0.1), topY + (h - topY) * (0.35 + row * 0.4), -d * 0.43, steel(), 'z');
  }
};

/** Front of one rack unit between y0 and y1: a blank panel or an instrument with a screen and knobs. */
const rackUnits: [number, 'blank' | 'screen' | 'knobs'][] = [
  [0.13, 'knobs'], [0.06, 'blank'], [0.12, 'screen'], [0.14, 'knobs'], [0.06, 'blank'], [0.16, 'screen'], [0.14, 'knobs'], [0.1, 'blank'],
];

const instrumentRack: SetModelBuilder = (g, w, d, h, color) => {
  const t = Math.min(w, d) * 0.05, body = mat(color, 0.6, 0.3), uw = w - t * 1.2, fz = d / 2 - t * 0.6, face = t * 0.4;
  box(g, w * 0.94, h * 0.04, d * 0.94, 0, h * 0.02, 0, rubber());
  for (const ix of [-1, 1]) {
    box(g, t * 0.4, h * 0.93, d * 0.98, ix * (w / 2 - t * 0.2), h * 0.505, -d * 0.01, body);
    // Mounting rails behind the front panels.
    box(g, t * 0.5, h * 0.92, t * 0.5, ix * (w / 2 - t * 0.65), h * 0.505, fz - t * 0.5, steel());
  }
  box(g, w, h * 0.93, t * 0.3, 0, h * 0.505, -d / 2 + t * 0.15, body);
  box(g, w, h * 0.03, d, 0, h * 0.985, 0, body);
  let y = h * 0.05;
  for (const [share, kind] of rackUnits) {
    const uh = h * share, cy = y + uh / 2;
    box(g, uw, uh * 0.94, face, 0, cy, fz, kind === 'blank' ? mat(shade(color, 0.6), 0.7, 0.2) : mat('#d1d5db', 0.5, 0.3));
    if (kind === 'screen') {
      box(g, uw * 0.42, uh * 0.66, face * 0.3, -uw * 0.2, cy, fz + face * 0.55, screen());
      for (const iy of [-1, 1]) cylinder(g, uh * 0.11, face, uw * 0.28, cy + iy * uh * 0.2, fz + face, darkMetal(), 'z');
    } else if (kind === 'knobs') {
      box(g, uw * 0.3, uh * 0.3, face * 0.3, -uw * 0.26, cy + uh * 0.12, fz + face * 0.55, screen());
      for (let i = 0; i < 3; i++) cylinder(g, uh * 0.1, face, uw * (0.02 + i * 0.16), cy - uh * 0.1, fz + face, darkMetal(), 'z');
    }
    y += uh;
  }
};

const controlConsole: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 180, 100, 120);
  const body = mat(color, 0.6, 0.2), cheek = mat(shade(color, 0.7), 0.6, 0.2);
  // Side view: knee space under the sloped desk at the front, raised section at the back.
  profile(g, [[-50, 0], [8, 0], [8, 58], [50, 64], [50, 70], [-8, 84], [-8, 88], [-50, 88]], 174, 0, body);
  for (const ix of [-1, 1]) profile(g, [[-50, 0], [50, 0], [50, 70], [-8, 84], [-8, 88], [-50, 88]], 3, ix * 88.5, cheek);
  // Control panels lie on the slope, which falls toward the operator.
  const slope = Math.atan2(14, 58), onSlope = (z: number, lift: number): [number, number] => [84 - (z + 8) * 14 / 58 + lift, z];
  for (const ix of [-1, 0, 1]) {
    const [py, pz] = onSlope(18, 0.3);
    box(g, 52, 0.6, 46, ix * 57, py, pz, screen()).rotation.x = slope;
  }
  const [ky, kz] = onSlope(34, 1);
  box(g, 40, 1.4, 13, 0, ky, kz, mat('#e5e7eb', 0.7, 0)).rotation.x = slope;
  for (const ix of [-1, 1]) {
    const [jy, jz] = onSlope(26, 3);
    cylinder(g, 0.9, 6, ix * 57, jy, jz, steel());
    sphere(g, 2, ix * 57, jy + 3.5, jz, rubber());
    for (let i = 0; i < 3; i++) {
      const [by, bz] = onSlope(6, 1);
      cylinder(g, 1.8, 1.2, ix * 57 + (i - 1) * 9, by, bz, marker(['#ef4444', '#facc15', '#22c55e'][i]));
    }
  }
  // Wrap of three monitors on the raised section, the outer two turned toward the operator.
  for (const ix of [-1, 0, 1]) {
    const turn = -ix * 0.3, x = ix * 56, z = ix === 0 ? -40 : -32;
    box(g, 6, 6, 5, x, 91, z, darkMetal());
    box(g, 52, 27, 2.4, x, 106, z, darkMetal()).rotation.y = turn;
    box(g, 48, 23, 0.4, x + Math.sin(turn) * 1.3, 106, z + Math.cos(turn) * 1.3, mat('#1e3a5f', 0.2, 0.1)).rotation.y = turn;
  }
};

export const furnishingModels: Record<string, SetModelBuilder> = {
  lab_trolley: labTrolley,
  lab_stool: labStool,
  dry_storage_cabinet: dryStorageCabinet,
  lab_sink: labSink,
  instrument_rack: instrumentRack,
  control_console: controlConsole,
};
