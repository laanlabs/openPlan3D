import { arrow, circle, line, plate, tint, type SetIconDrawer } from '../kit2d';
import { disc, glassFill, oval, part, path, post, solid, stroked } from './draw2d';

// Plan symbols of the lab furnishings and the bench-top optics. Down (+d/2) is the front.

const labTrolley: SetIconDrawer = (ctx, w, d) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w * 0.9, d);
  // Lip round the top shelf.
  stroked(ctx, 0.5, () => path(ctx, [[w * 0.4 - m * 0.05, T + m * 0.05], [L + m * 0.05, T + m * 0.05], [L + m * 0.05, d / 2 - m * 0.05], [w * 0.4 - m * 0.05, d / 2 - m * 0.05]]));
  // Push handle at the +x end.
  for (const side of [-1, 1]) line(ctx, w * 0.4, side * (d / 2 - m * 0.03), w * 0.47, side * (d / 2 - m * 0.03));
  stroked(ctx, 2, () => line(ctx, w * 0.47, T, w * 0.47, d / 2));
};

const labStool: SetIconDrawer = (ctx, w, d, color, paper) => {
  const rx = w / 2, ry = d / 2, m = Math.min(w, d);
  // Five-star base with castors, showing past the seat.
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + i * Math.PI * 2 / 5, cos = Math.cos(a), sin = Math.sin(a);
    line(ctx, 0, 0, cos * rx * 0.9, sin * ry * 0.9);
    disc(ctx, paper, cos * rx * 0.9, sin * ry * 0.9, m * 0.045);
  }
  oval(ctx, paper, 0, 0, rx * 0.8, ry * 0.8);
  oval(ctx, tint(color, '90'), 0, 0, rx * 0.8, ry * 0.8);
  // Foot ring under the seat.
  stroked(ctx, 0.5, () => oval(ctx, null, 0, 0, rx * 0.66, ry * 0.66));
};

const dryStorageCabinet: SetIconDrawer = (ctx, w, d) => {
  const L = -w / 2, T = -d / 2, t = Math.min(w, d) * 0.04;
  plate(ctx, L, T, w, d * 0.95);
  // Shelves inside the walls.
  stroked(ctx, 0.5, () => path(ctx, [[L + t, d * 0.41], [L + t, T + t], [w / 2 - t, T + t], [w / 2 - t, d * 0.41]]));
  // Glass doors at the front, with their handles.
  part(ctx, glassFill, L + t, d * 0.41, w - t * 2, d * 0.04, 0);
  line(ctx, 0, d * 0.41, 0, d * 0.45);
  stroked(ctx, 2, () => { for (const side of [-1, 1]) line(ctx, side * w * 0.06, d * 0.45, side * w * 0.06, d / 2); });
};

const labSink: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w, d);
  // Pegboard standing behind the drainer.
  part(ctx, tint(color, 'cc'), w * 0.04, T, w * 0.44, d * 0.05, 0);
  // Deep bowl with its drain.
  solid(ctx, paper, tint(color, '30'), -w * 0.4, -d * 0.2, w * 0.42, d * 0.56, 3);
  circle(ctx, -w * 0.19, d * 0.08, m * 0.035, false);
  // Drainer grooves falling toward the bowl.
  stroked(ctx, 0.5, () => { for (let i = 0; i < 4; i++) line(ctx, w * 0.08, -d * 0.12 + i * d * 0.14, w * 0.44, -d * 0.12 + i * d * 0.14); });
  // Swan-neck tap at the back, reaching over the bowl.
  stroked(ctx, 2, () => line(ctx, -w * 0.19, -d * 0.36, -w * 0.19, -d * 0.14));
  disc(ctx, paper, -w * 0.19, -d * 0.36, m * 0.045);
};

const instrumentRack: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2, t = Math.min(w, d) * 0.07;
  plate(ctx, L, T, w, d);
  // Instrument bodies between the mounting rails.
  stroked(ctx, 0.5, () => path(ctx, [[-w * 0.4, d * 0.42], [-w * 0.4, -d * 0.4], [w * 0.4, -d * 0.4], [w * 0.4, d * 0.42]]));
  for (const ix of [-1, 1]) for (const y of [-d * 0.42, d * 0.36]) post(ctx, ix * (w / 2 - t), y, t);
  // Front panels, and the way the instruments face.
  part(ctx, tint(color, 'cc'), L, d * 0.42, w, d * 0.08, 0);
  arrow(ctx, 0, -d * 0.1, 0, d * 0.34, Math.min(5, w * 0.15, d * 0.15));
};

const controlConsole: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  // Raised section at the back carrying the monitors.
  part(ctx, tint(color, 'cc'), L, T, w, d * 0.42, 0);
  stroked(ctx, 2.5, () => {
    line(ctx, -w * 0.144, -d * 0.4, w * 0.144, -d * 0.4);
    for (const side of [-1, 1]) line(ctx, side * w * 0.45, -d * 0.25, side * w * 0.172, -d * 0.39);
  });
  // Sloped control surface toward the operator: three panels and the keyboard.
  stroked(ctx, 0.5, () => {
    for (const ix of [-1, 0, 1]) path(ctx, [[ix * w * 0.317 - w * 0.145, -d * 0.05], [ix * w * 0.317 + w * 0.145, -d * 0.05], [ix * w * 0.317 + w * 0.145, d * 0.41], [ix * w * 0.317 - w * 0.145, d * 0.41], [ix * w * 0.317 - w * 0.145, -d * 0.05]]);
    for (const side of [-1, 1]) line(ctx, side * w * 0.483, T, side * w * 0.483, d / 2);
  });
  part(ctx, paper, -w * 0.11, d * 0.2, w * 0.22, d * 0.14, 1);
};

const microscope: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w, d, 3);
  // Stage with its light hole.
  solid(ctx, paper, tint(color, '80'), -w * 0.34, -d * 0.143, w * 0.68, d * 0.457, 1);
  // Focus knobs either side of the arm.
  for (const side of [-1, 1]) part(ctx, tint(color, 'cc'), side * w * 0.26 - w * 0.07, -d * 0.417, w * 0.14, d * 0.148, 1);
  // Arm at the back and the head over the stage.
  solid(ctx, paper, tint(color, 'cc'), -w * 0.18, -d * 0.457, w * 0.36, d * 0.6, 2);
  circle(ctx, 0, d * 0.086, m * 0.14, false);
  // Eyepieces lean toward the front.
  for (const side of [-1, 1]) {
    stroked(ctx, 2, () => line(ctx, side * w * 0.12, d * 0.1, side * w * 0.136, d * 0.34));
    disc(ctx, paper, side * w * 0.136, d * 0.36, m * 0.055);
  }
};

const opticalRail: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  part(ctx, tint(color, '60'), L, -d * 0.325, w, d * 0.65, 1);
  stroked(ctx, 0.5, () => { for (const side of [-1, 1]) line(ctx, L, side * d * 0.2, w / 2, side * d * 0.2); });
  // Carriers across the rail, each with its post and the optic it holds.
  for (const x of [-w * 0.317, 0, w * 0.317]) {
    solid(ctx, paper, tint(color, 'cc'), x - w * 0.029, T, w * 0.058, d, 1);
    stroked(ctx, 2, () => line(ctx, x, -d * 0.24, x, d * 0.24));
    disc(ctx, paper, x, 0, Math.min(d * 0.13, w * 0.02));
  }
};

const laserHead: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w * 0.71, d);
  // Cooling fins toward the rear, label near the aperture.
  stroked(ctx, 0.5, () => {
    for (let i = 0; i < 4; i++) line(ctx, -w * 0.42 + i * w * 0.067, -d * 0.4, -w * 0.42 + i * w * 0.067, d * 0.4);
    path(ctx, [[0, -d * 0.17], [w * 0.13, -d * 0.17], [w * 0.13, d * 0.17], [0, d * 0.17], [0, -d * 0.17]]);
  });
  // Aperture at the +x end and the beam leaving it.
  part(ctx, tint(color, 'cc'), w * 0.21, -d * 0.17, w * 0.11, d * 0.34, 0);
  arrow(ctx, w * 0.32, 0, w * 0.49, 0, Math.min(5, d * 0.3, w * 0.08));
};

const opticalScreen: SetIconDrawer = (ctx, w, d, color, paper) => {
  const m = Math.min(w, d);
  // Base under the screen, which stands across x as a thin line.
  part(ctx, tint(color, '80'), -w * 0.175, -d / 2, w * 0.35, d, 2);
  solid(ctx, paper, tint(color, 'cc'), -w / 2, -d * 0.06, w, d * 0.12, 0);
  disc(ctx, paper, 0, 0, m * 0.09);
};

const spectrometer: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L + w * 0.06, T, w * 0.94, d);
  // Entrance port on the −x side.
  part(ctx, tint(color, 'cc'), L, d * 0.07, w * 0.06, d * 0.16, 0);
  // Lid, hinged at the back.
  part(ctx, tint(color, '80'), -w * 0.38, -d * 0.4, w * 0.82, d * 0.825, 2);
  stroked(ctx, 2, () => { for (const side of [-1, 1]) line(ctx, w * 0.03 + side * w * 0.24 - w * 0.06, -d * 0.4, w * 0.03 + side * w * 0.24 + w * 0.06, -d * 0.4); });
  // Light path inside: slit, mirror, grating, detector.
  stroked(ctx, 0.5, () => path(ctx, [[L + w * 0.06, d * 0.15], [w * 0.3, d * 0.24], [-w * 0.15, -d * 0.05], [w * 0.3, -d * 0.26]]));
  stroked(ctx, 2, () => {
    line(ctx, w * 0.32, d * 0.16, w * 0.32, d * 0.32);
    line(ctx, -w * 0.18, -d * 0.12, -w * 0.15, d * 0.02);
    line(ctx, w * 0.32, -d * 0.33, w * 0.32, -d * 0.19);
  });
};

export const furnishingIcons: Record<string, SetIconDrawer> = {
  lab_trolley: labTrolley,
  lab_stool: labStool,
  dry_storage_cabinet: dryStorageCabinet,
  lab_sink: labSink,
  instrument_rack: instrumentRack,
  control_console: controlConsole,
  microscope,
  optical_rail: opticalRail,
  laser_head: laserHead,
  optical_screen: opticalScreen,
  spectrometer,
};
