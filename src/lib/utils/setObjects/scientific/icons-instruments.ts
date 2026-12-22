import { circle, line, plate, tint, type SetIconDrawer } from '../kit2d';
import { disc, glassFill, oval, part, path, solid, stroked } from './draw2d';

// Plan symbols of the instruments, the test equipment and the astronomy objects. Down (+d/2) is the front.

const oscilloscope: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d * 0.917);
  // Front panel: screen at the left, knobs standing proud at the right.
  part(ctx, tint(color, 'cc'), L, d * 0.34, w, d * 0.077, 0);
  stroked(ctx, 2.5, () => line(ctx, -w * 0.45, d * 0.417, w * 0.06, d * 0.417));
  for (const x of [0.18, 0.35]) part(ctx, tint(color, 'cc'), w * x, d * 0.417, w * 0.07, d * 0.083, 0);
  // Carrying handle on top.
  stroked(ctx, 0.5, () => path(ctx, [[-w * 0.24, -d * 0.02], [-w * 0.24, -d * 0.1], [w * 0.24, -d * 0.1], [w * 0.24, -d * 0.02]]));
};

const benchPowerSupply: SetIconDrawer = (ctx, w, d, color) => {
  const L = -w / 2, T = -d / 2;
  // Heat sink at the back.
  part(ctx, tint(color, 'cc'), -w * 0.42, T, w * 0.84, d * 0.05, 0);
  plate(ctx, L, T + d * 0.03, w, d * 0.895);
  // Vents on top.
  stroked(ctx, 0.5, () => { for (let i = 0; i < 5; i++) line(ctx, -w * 0.34, d * (-0.34 + i * 0.094), w * 0.34, d * (-0.34 + i * 0.094)); });
  // Front panel and the output terminals standing proud of it.
  part(ctx, tint(color, 'cc'), L, d * 0.375, w, d * 0.05, 0);
  for (const x of [-0.04, 0.14, 0.32]) part(ctx, tint(color, 'cc'), w * x - w * 0.04, d * 0.425, w * 0.08, d * 0.075, 0);
};

const solderingStation: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2;
  // Control unit at the left, its dial on the front.
  plate(ctx, L, -d * 0.475, w * 0.464, d * 0.85);
  part(ctx, tint(color, 'cc'), -w * 0.257, d * 0.375, w * 0.157, d * 0.1, 0);
  // Holder at the right: sponge at the front, spring stand, iron parked with its handle to the back.
  part(ctx, tint(color, '30'), w * 0.071, -d * 0.375, w * 0.429, d * 0.85, 1);
  part(ctx, paper, w * 0.18, d * 0.2, w * 0.21, d * 0.25, 1);
  stroked(ctx, 0.5, () => {
    const zig: [number, number][] = [];
    for (let i = 0; i <= 8; i++) zig.push([w * (0.286 + (i % 2 ? 0.06 : -0.06)), d * (0.18 - i * 0.04)]);
    path(ctx, zig);
    // Cable from the unit to the iron.
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, -d * 0.475);
    ctx.quadraticCurveTo(w * 0.08, -d * 0.5, w * 0.25, -d * 0.44);
    ctx.stroke();
  });
  part(ctx, tint(color, 'cc'), w * 0.246, -d * 0.48, w * 0.08, d * 0.36, 2);
};

const probeStation: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w, d);
  // Stage and the round chuck in the middle.
  stroked(ctx, 0.5, () => path(ctx, [[-w * 0.178, -d * 0.15], [w * 0.178, -d * 0.15], [w * 0.178, d * 0.25], [-w * 0.178, d * 0.25], [-w * 0.178, -d * 0.15]]));
  disc(ctx, paper, 0, d * 0.05, m * 0.15);
  stroked(ctx, 0.5, () => circle(ctx, 0, d * 0.05, m * 0.09, false));
  // Platens either side with the positioners; their needles reach the chuck.
  for (const side of [-1, 1]) {
    part(ctx, tint(color, '80'), side * w * 0.345 - w * 0.135, -d * 0.29, w * 0.27, d * 0.68, 1);
    for (const iz of [-1, 1]) {
      part(ctx, tint(color, 'cc'), side * w * 0.333 - w * 0.05, d * (0.05 + iz * 0.16) - d * 0.056, w * 0.1, d * 0.112, 0);
      line(ctx, side * w * 0.283, d * (0.05 + iz * 0.16), side * w * 0.05, d * (0.05 + iz * 0.04));
    }
  }
  // Microscope on a boom from the column at the back.
  solid(ctx, paper, tint(color, 'cc'), -w * 0.05, -d * 0.49, w * 0.1, d * 0.5, 1);
  disc(ctx, tint(color, 'cc'), 0, d * 0.05, m * 0.055);
};

const precisionBalance: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  // Glass draft shield round the weighing pan.
  solid(ctx, paper, glassFill, -w * 0.477, -d * 0.486, w * 0.954, d * 0.61, 1);
  disc(ctx, paper, 0, -d * 0.171, Math.min(w * 0.25, d * 0.2));
  // Display and keys at the front.
  part(ctx, tint(color, 'cc'), -w * 0.34, d * 0.243, w * 0.68, d * 0.17, 1);
  stroked(ctx, 0.5, () => { for (const side of [-1, 1]) line(ctx, side * w * 0.32, d * 0.455, side * w * 0.14, d * 0.455); });
};

const tensileTestFrame: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2, m = Math.min(w, d);
  plate(ctx, L, T, w, d);
  // Crosshead between the two columns, grips on the load axis.
  part(ctx, tint(color, '80'), -w * 0.46, -d * 0.214, w * 0.92, d * 0.428, 2);
  for (const side of [-1, 1]) {
    disc(ctx, paper, side * w * 0.36, 0, m * 0.085);
    disc(ctx, tint(color, 'cc'), side * w * 0.36, 0, m * 0.085);
  }
  part(ctx, paper, -m * 0.065, -m * 0.065, m * 0.13, m * 0.13, 0);
  circle(ctx, 0, 0, m * 0.03, false);
  // Controls at the front.
  part(ctx, tint(color, 'cc'), w * 0.375, d * 0.1, w * 0.11, d * 0.07, 0);
  stroked(ctx, 2, () => line(ctx, -w * 0.42, d * 0.47, -w * 0.02, d * 0.47));
  circle(ctx, w * 0.34, d * 0.42, m * 0.035, false);
};

const environmentalTestChamber: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d * 0.93);
  // Test space inside the insulated walls.
  stroked(ctx, 0.5, () => path(ctx, [[-w * 0.4, d * 0.43], [-w * 0.4, -d * 0.4], [w * 0.16, -d * 0.4], [w * 0.16, d * 0.43]]));
  // Door at the front left with its window, hinge and handle; control panel to the right.
  part(ctx, tint(color, 'cc'), -w * 0.482, d * 0.43, w * 0.69, d * 0.043, 0);
  solid(ctx, paper, glassFill, -w * 0.327, d * 0.43, w * 0.382, d * 0.043, 0);
  part(ctx, tint(color, '80'), w * 0.227, d * 0.43, w * 0.255, d * 0.022, 0);
  stroked(ctx, 2, () => line(ctx, w * 0.173, d * 0.473, w * 0.173, d / 2));
  circle(ctx, -w * 0.47, d * 0.485, Math.min(w, d) * 0.012);
};

const hardnessTester: SetIconDrawer = (ctx, w, d, color, paper) => {
  const L = -w / 2, T = -d / 2;
  plate(ctx, L, T, w, d);
  // C-frame: the head reaches from the column at the back over the anvil.
  part(ctx, tint(color, 'a0'), -w * 0.367, -d * 0.49, w * 0.733, d * 0.872, 2);
  stroked(ctx, 0.5, () => {
    // Handwheel and anvil under the head, on the indenter axis.
    oval(ctx, null, 0, d * 0.164, Math.min(w * 0.3, d * 0.2), Math.min(w * 0.3, d * 0.2));
    oval(ctx, null, 0, d * 0.164, Math.min(w * 0.2, d * 0.13), Math.min(w * 0.2, d * 0.13));
    line(ctx, -w * 0.06, d * 0.164, w * 0.06, d * 0.164);
    line(ctx, 0, d * 0.164 - w * 0.06, 0, d * 0.164 + w * 0.06);
  });
  // Dial on the front of the head, load lever at the right.
  solid(ctx, paper, tint(color, 'cc'), -w * 0.283, d * 0.382, w * 0.566, d * 0.05, 0);
  part(ctx, tint(color, 'cc'), w * 0.367, d * 0.07, w * 0.13, d * 0.15, 0);
};

/** Tripod seen from above: one foot at the back, two at the front corners, and the tray between the legs. */
const tripod = (ctx: CanvasRenderingContext2D, w: number, d: number, paper: string) => {
  const feet: [number, number][] = [[0, -d * 0.45], [-w * 0.44, d * 0.4], [w * 0.44, d * 0.4]];
  for (const [x, y] of feet) {
    line(ctx, 0, 0, x, y);
    disc(ctx, paper, x, y, Math.min(w, d) * 0.045);
  }
  stroked(ctx, 0.5, () => path(ctx, [...feet.map(([x, y]): [number, number] => [x * 0.45, y * 0.45]), [0, -d * 0.2025]]));
};

/** Equatorial head with the counterweight out toward −x. */
const counterweight = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string, y: number) => {
  line(ctx, -w * 0.39, y, w * 0.1, y);
  solid(ctx, paper, tint(color, 'cc'), -w * 0.33, y - d * 0.08, w * 0.08, d * 0.16, 1);
  disc(ctx, paper, 0, 0, Math.min(w, d) * 0.07);
};

const reflectingTelescope: SetIconDrawer = (ctx, w, d, color, paper) => {
  tripod(ctx, w, d, paper);
  counterweight(ctx, w, d, color, paper, -d * 0.05);
  // Newtonian tube looking up over the back; the open end shows the spider.
  solid(ctx, paper, tint(color, '90'), w * 0.03, -d * 0.426, w * 0.26, d * 0.752, 2);
  const rx = w * 0.13, ry = Math.min(d * 0.1, w * 0.13);
  oval(ctx, paper, w * 0.16, -d * 0.426 + ry, rx, ry);
  stroked(ctx, 0.5, () => {
    line(ctx, w * 0.03, -d * 0.426 + ry, w * 0.29, -d * 0.426 + ry);
    line(ctx, w * 0.16, -d * 0.426, w * 0.16, -d * 0.426 + ry * 2);
  });
  // Focuser near the top, finder beside it.
  disc(ctx, paper, w * 0.16, -d * 0.12, Math.min(w, d) * 0.035);
  stroked(ctx, 2, () => line(ctx, w * 0.08, -d * 0.16, w * 0.08, -d * 0.02));
};

const refractingTelescope: SetIconDrawer = (ctx, w, d, color, paper) => {
  tripod(ctx, w, d, paper);
  counterweight(ctx, w, d, color, paper, -d * 0.08);
  // Slim tube looking up over the back, dew shield at the top, eyepiece toward the front.
  solid(ctx, paper, tint(color, '90'), w * 0.09, -d * 0.27, w * 0.1, d * 0.39, 1);
  solid(ctx, paper, tint(color, 'cc'), w * 0.076, -d * 0.43, w * 0.128, d * 0.18, 1);
  part(ctx, tint(color, 'cc'), w * 0.115, d * 0.12, w * 0.05, d * 0.07, 0);
  disc(ctx, paper, w * 0.14, d * 0.23, Math.min(w, d) * 0.03);
};

const radioTelescopeDish: SetIconDrawer = (ctx, w, d, color, paper) => {
  const rx = w / 2, ry = d / 2;
  oval(ctx, tint(color, '60'), 0, 0, rx, ry);
  // Panel rings and seams.
  stroked(ctx, 0.5, () => {
    for (const share of [0.36, 0.68]) oval(ctx, null, 0, 0, rx * share, ry * share);
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) * Math.PI / 6;
      line(ctx, Math.cos(a) * rx * 0.36, Math.sin(a) * ry * 0.36, Math.cos(a) * rx, Math.sin(a) * ry);
    }
  });
  // Feed at the focus on four struts.
  stroked(ctx, 1.5, () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(ctx, x * rx * 0.68, y * ry * 0.68, 0, 0);
  });
  disc(ctx, paper, 0, 0, Math.min(w, d) * 0.045);
  disc(ctx, tint(color, 'cc'), 0, 0, Math.min(w, d) * 0.045);
};

const telescopePier: SetIconDrawer = (ctx, w, d, color, paper) => {
  const rx = w / 2, ry = d / 2, m = Math.min(w, d);
  // Base flange with its anchor bolts.
  oval(ctx, tint(color, '60'), 0, 0, rx, ry);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    disc(ctx, paper, Math.cos(a) * rx * 0.83, Math.sin(a) * ry * 0.83, m * 0.035);
  }
  // Gusset fins, then the top plate over the column.
  stroked(ctx, 2, () => {
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) line(ctx, x * rx * 0.45, y * ry * 0.45, x * rx * 0.93, y * ry * 0.93);
  });
  oval(ctx, paper, 0, 0, rx * 0.73, ry * 0.73);
  oval(ctx, tint(color, 'cc'), 0, 0, rx * 0.73, ry * 0.73);
  stroked(ctx, 0.5, () => oval(ctx, null, 0, 0, rx * 0.45, ry * 0.45));
};

const allSkyCamera: SetIconDrawer = (ctx, w, d, color, paper) => {
  const rx = w / 2, ry = d / 2;
  // Base flange, housing, then the clear dome over the lens.
  oval(ctx, tint(color, '60'), 0, 0, rx, ry);
  part(ctx, tint(color, 'cc'), -w * 0.05, -d * 0.48, w * 0.1, d * 0.12, 0);
  oval(ctx, paper, 0, 0, rx * 0.85, ry * 0.85);
  oval(ctx, tint(color, '90'), 0, 0, rx * 0.85, ry * 0.85);
  oval(ctx, glassFill, 0, 0, rx * 0.58, ry * 0.58);
  oval(ctx, tint(color, 'cc'), 0, 0, rx * 0.2, ry * 0.2);
};

export const instrumentIcons: Record<string, SetIconDrawer> = {
  oscilloscope,
  bench_power_supply: benchPowerSupply,
  soldering_station: solderingStation,
  probe_station: probeStation,
  precision_balance: precisionBalance,
  tensile_test_frame: tensileTestFrame,
  environmental_test_chamber: environmentalTestChamber,
  hardness_tester: hardnessTester,
  reflecting_telescope: reflectingTelescope,
  refracting_telescope: refractingTelescope,
  radio_telescope_dish: radioTelescopeDish,
  telescope_pier: telescopePier,
  all_sky_camera: allSkyCamera,
};
