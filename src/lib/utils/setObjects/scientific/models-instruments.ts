import { box, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { atSize, handle, marker, profile, ring, screen, tube, white } from './shapes3d';

// Each shape is written at its catalogue size in cm (see atSize); the front is +z.

const oscilloscope: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 38, 18, 22);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) box(g, 4, 1.5, 2, ix * 15, 0.75, -1 + iz * 6, rubber());
  box(g, 38, 19, 15.5, 0, 11, -1.25, mat(color, 0.6, 0.1));
  box(g, 38, 19, 1, 0, 11, 7, mat(shade(color, 0.75), 0.6, 0.1));
  // Screen at the left of the front face, controls at the right.
  box(g, 20, 13.5, 0.3, -7.5, 12.5, 7.6, screen());
  box(g, 17, 0.3, 0.1, -7.5, 12.5, 7.8, marker('#4ade80'));
  for (let row = 0; row < 3; row++) for (let col = 0; col < 2; col++) cylinder(g, 1.2, 1.5, 8 + col * 6.5, 17 - row * 4.4, 8.25, darkMetal(), 'z');
  for (let i = 0; i < 4; i++) cylinder(g, 0.8, 1.5, -15 + i * 5, 3.6, 8.25, steel(), 'z');
  // Carrying handle on top.
  for (const ix of [-1, 1]) box(g, 1.2, 1.5, 1.2, ix * 9, 21.2, -1, darkMetal());
  box(g, 19.2, 0.6, 1.6, 0, 21.7, -1, darkMetal());
};

const benchPowerSupply: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 25, 32, 16);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 1.2, 1, ix * 9.5, 0.5, -1 + iz * 11, rubber());
  box(g, 25, 14.4, 28, 0, 8.2, -1, mat(color, 0.6, 0.2));
  // Heat sink at the back, vents on top.
  for (let i = 0; i < 6; i++) box(g, 1.2, 11, 1, -9 + i * 3.6, 8, -15.5, darkMetal());
  for (let i = 0; i < 5; i++) box(g, 17, 0.4, 1.2, 0, 15.6, -11 + i * 3, rubber());
  // Front face: two displays, knobs, then the output terminals along the bottom.
  box(g, 25, 14.4, 0.6, 0, 8.2, 13.3, mat('#e5e7eb', 0.6, 0));
  for (const ix of [-1, 1]) {
    box(g, 9, 4, 0.3, ix * 6, 12.2, 13.7, screen());
    cylinder(g, 1.5, 1.8, ix * 6, 7.4, 14.4, darkMetal(), 'z');
  }
  const posts = ['#ef4444', '#111827', '#22c55e'];
  for (let i = 0; i < 3; i++) cylinder(g, 1, 2.4, -1 + i * 4.5, 3.2, 14.8, marker(posts[i]), 'z');
  box(g, 2.4, 3, 0.8, -9, 3.4, 13.9, rubber());
};

const solderingStation: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 28, 20, 14);
  // Control unit at the left with its temperature dial on the front.
  box(g, 13, 10, 17, -7.5, 5, -1, mat(color, 0.6, 0.1));
  box(g, 7, 3, 0.3, -8.5, 7.4, 7.6, screen());
  cylinder(g, 2.2, 2, -5, 3.4, 8.5, darkMetal(), 'z');
  box(g, 1.6, 2.2, 0.6, -11.5, 3.4, 7.8, marker('#ef4444'));
  // Holder at the right: tray with sponge, spring stand, and the iron parked in it.
  box(g, 12, 1.4, 17, 8, 0.7, 1, darkMetal());
  box(g, 6, 1, 5, 8, 1.9, 6.5, marker('#eab308'));
  box(g, 3, 3.4, 3, 8, 3.1, -1, darkMetal());
  const at = (t: number): [number, number, number] => [8, 3.6 + t * 4.4, 4 - t * 6.4];
  for (let i = 0; i < 5; i++) ring(g, 1.7, 0.25, at(i / 4), [0, 4.4, -6.4], steel());
  tube(g, 0.45, at(-0.25), at(1), steel());
  tube(g, 1.1, at(1), [8, 12.6, -8.6], mat(color, 0.7, 0));
};

const probeStation: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 90, 80, 70), body = mat(color, 0.5, 0.3), light = mat(shade(color, 1.4), 0.5, 0.3);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 5, 3, ix * 36, 1.5, iz * 31, rubber());
  box(g, 90, 8, 80, 0, 7, 0, body);
  // Stage and the round chuck that holds the wafer.
  box(g, 32, 4, 32, 0, 13, 4, darkMetal());
  box(g, 27, 3, 27, 0, 16.5, 4, steel());
  cylinder(g, 12, 3, 0, 19.5, 4, mat('#d4af37', 0.3, 0.8), 'y', 12, 32);
  // Platens either side carry the positioners, whose needles reach the chuck.
  for (const ix of [-1, 1]) {
    for (const iz of [-1, 1]) cylinder(g, 1.6, 11.5, ix * 31, 16.75, 4 + iz * 22, steel());
    box(g, 24, 2, 54, ix * 31, 23.5, 4, light);
    for (const iz of [-1, 1]) {
      box(g, 9, 6, 9, ix * 30, 27.5, 4 + iz * 13, darkMetal());
      tube(g, 0.5, [ix * 26, 27, 4 + iz * 13], [ix * 5, 21.5, 4 + iz * 3], steel());
    }
  }
  // Microscope on a column and boom from the back.
  box(g, 10, 51, 8, 0, 36.5, -35, body);
  box(g, 8, 6, 40, 0, 59, -19, body);
  cylinder(g, 4, 26, 0, 46, 4, light);
  cylinder(g, 2.6, 5, 0, 30.5, 4, steel());
  for (const ix of [-1, 1]) tube(g, 1.5, [ix * 2.6, 58, 6], [ix * 3.2, 67, 15], darkMetal());
};

const precisionBalance: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 22, 35, 30), body = mat(color, 0.5, 0.1);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 1.2, 0.8, ix * 8.5, 0.4, iz * 15, rubber());
  box(g, 22, 6, 35, 0, 3.8, 0, body);
  // Display and keys at the front.
  box(g, 15, 0.3, 6, 0, 6.95, 11.5, screen());
  for (const ix of [-1, 1]) box(g, 4, 0.4, 2, ix * 5, 7, 15.8, darkMetal());
  // Glass draft shield round the pan: glass at the front and sides, solid at the back.
  cylinder(g, 1, 1.6, 0, 7.6, -6, steel());
  cylinder(g, 5.5, 0.5, 0, 8.6, -6, steel(), 'y', 5.5, 28);
  box(g, 21, 21.5, 0.8, 0, 17.55, -16.6, body);
  for (const ix of [-1, 1]) {
    box(g, 0.4, 21.5, 20, ix * 10.3, 17.55, -6.2, glass());
    box(g, 0.9, 21.5, 0.9, ix * 10.3, 17.55, 4.2, body);
  }
  box(g, 20, 21.5, 0.4, 0, 17.55, 4.2, glass());
  box(g, 21.6, 1.7, 22, 0, 29.15, -6.2, body);
};

const tensileTestFrame: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 100, 70, 220), body = mat(color, 0.5, 0.3);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 5, 3, ix * 42, 1.5, iz * 28, rubber());
  box(g, 100, 34, 68, 0, 20, -1, body);
  box(g, 40, 14, 0.6, -22, 22, 33.2, darkMetal());
  cylinder(g, 3, 2, 34, 26, 34, marker('#ef4444'), 'z');
  // Two columns carry the fixed top crosshead and guide the moving one.
  for (const ix of [-1, 1]) {
    cylinder(g, 5.5, 168, ix * 36, 121, 0, steel());
    box(g, 16, 14, 18, ix * 36, 44, 0, body);
  }
  box(g, 92, 15, 30, 0, 212.5, 0, body);
  box(g, 84, 14, 26, 0, 130, 0, mat(shade(color, 1.35), 0.5, 0.3));
  // Load cell and the two grips with a specimen between them.
  cylinder(g, 5, 9, 0, 118.5, 0, steel());
  box(g, 9, 13, 9, 0, 107.5, 0, darkMetal());
  cylinder(g, 4.5, 14, 0, 44, 0, steel());
  box(g, 9, 13, 9, 0, 57.5, 0, darkMetal());
  box(g, 2.4, 38, 0.8, 0, 82.5, 0, steel());
  // Control pendant on the right column, facing the front.
  box(g, 11, 20, 4, 43, 120, 9, darkMetal());
  box(g, 8, 7, 0.4, 43, 125, 11.2, screen());
};

const environmentalTestChamber: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 110, 140, 200), body = mat(color, 0.5, 0.2), dark = mat(shade(color, 0.72), 0.5, 0.2);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 4, 4, ix * 46, 2, -5 + iz * 56, rubber());
  // Machinery section below, with louvres on the front.
  box(g, 110, 48, 130, 0, 28, -5, dark);
  for (let i = 0; i < 5; i++) box(g, 80, 3, 0.8, -8, 14 + i * 7, 60.3, rubber());
  box(g, 110, 148, 130, 0, 126, -5, body);
  // Door with a window at the front left; control panel to its right.
  box(g, 76, 138, 6, -15, 126, 63, body);
  box(g, 42, 52, 0.6, -15, 142, 66, darkMetal());
  box(g, 36, 46, 0.6, -15, 142, 66.2, glass('#bae6fd', 0.55));
  handle(g, 36, 19, 122, 66, 2.6, true);
  for (const y of [80, 172]) cylinder(g, 1.6, 12, -53, y, 64.5, steel());
  box(g, 28, 138, 3, 39, 126, 61.5, dark);
  box(g, 20, 15, 0.5, 39, 160, 63.2, screen());
  const lamps = ['#22c55e', '#facc15', '#ef4444'];
  for (let i = 0; i < 3; i++) cylinder(g, 2, 1.4, 32 + i * 7, 140, 63.5, marker(lamps[i]), 'z');
  cylinder(g, 3.4, 2.4, 39, 118, 64, marker('#ef4444'), 'z');
  // Cable port on the left wall.
  cylinder(g, 5, 2, -54.2, 150, -20, rubber(), 'x');
};

const hardnessTester: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 30, 55, 80), body = mat(color, 0.5, 0.3);
  box(g, 30, 4, 55, 0, 2, 0, body);
  // C-frame: column at the back, head reaching forward over the anvil.
  profile(g, [[-27, 4], [26, 4], [26, 11], [-7, 14], [-7, 54], [21, 52], [21, 80], [-27, 80]], 22, 0, body);
  // Elevating screw with its handwheel, and the anvil on top.
  cylinder(g, 9, 2, 0, 17, 9, darkMetal(), 'y', 9, 24);
  cylinder(g, 2.6, 22, 0, 23, 9, steel());
  cylinder(g, 6, 3, 0, 35.5, 9, steel());
  // Indenter under the head.
  cylinder(g, 1.4, 8, 0, 48, 9, steel());
  cylinder(g, 0.1, 3.5, 0, 42.25, 9, steel(), 'y', 1.4);
  // Dial at the top front, load lever at the right.
  cylinder(g, 8.5, 2, 0, 67, 22, darkMetal(), 'z', 8.5, 28);
  cylinder(g, 7.2, 2.2, 0, 67, 22.2, white(), 'z', 7.2, 28);
  box(g, 0.5, 6, 0.3, 1.4, 69, 23.4, marker('#ef4444')).rotation.z = -0.5;
  cylinder(g, 1.2, 4, 13, 60, 4, steel(), 'x');
  tube(g, 0.9, [14.2, 60, 4], [14.2, 50, 12], darkMetal());
};

export const instrumentModels: Record<string, SetModelBuilder> = {
  oscilloscope,
  bench_power_supply: benchPowerSupply,
  soldering_station: solderingStation,
  probe_station: probeStation,
  precision_balance: precisionBalance,
  tensile_test_frame: tensileTestFrame,
  environmental_test_chamber: environmentalTestChamber,
  hardness_tester: hardnessTester,
};
