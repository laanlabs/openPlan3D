import { box, cylinder, darkMetal, glass, mat, rubber, shade, steel, type SetModelBuilder } from '../kit3d';
import { atSize, marker, tube, white } from './shapes3d';

// Bench-top items: each is written at its catalogue size in cm (see atSize).

const microscope: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 25, 35, 40), body = mat(color, 0.4, 0.2);
  box(g, 23, 3, 33, 0, 1.5, 0, body);
  // Arm at the back carrying the head over the stage.
  box(g, 8, 27, 8, 0, 16.5, -12, body);
  box(g, 9, 7, 21, 0, 33.5, -5.5, body);
  for (const ix of [-1, 1]) {
    // Eyepieces lean toward the person at the front.
    tube(g, 1.3, [ix * 3, 35, 3], [ix * 3.4, 38.4, 12], darkMetal());
    cylinder(g, 2.6, 2.5, ix * 6.5, 10, -12, darkMetal(), 'x');
  }
  box(g, 17, 1.4, 16, 0, 17, 3, darkMetal());
  box(g, 6, 3, 6, 0, 14.8, -5, body);
  cylinder(g, 4.2, 2.6, 0, 28.6, 3, steel());
  for (const [x, z, len] of [[0, 3, 7], [-2.6, 1.4, 5], [2.6, 1.4, 4.5]]) cylinder(g, 1.1, len, x, 27.3 - len / 2, z, steel());
  cylinder(g, 2.2, 3.5, 0, 14.4, 3, darkMetal());
  cylinder(g, 3, 2, 0, 4, 3, darkMetal());
};

const opticalRail: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 120, 10, 10), rail = mat(color, 0.5, 0.5);
  box(g, 120, 2.2, 6.5, 0, 1.1, 0, rail);
  box(g, 120, 1, 4, 0, 2.7, 0, rail);
  for (const [x, kind] of [[-38, 'plate'], [0, 'lens'], [38, 'lens']] as const) {
    // Carrier clamped across the rail, with its locking knob at the front.
    box(g, 7, 2.6, 10, x, 3.5, 0, darkMetal());
    cylinder(g, 0.9, 1, x, 3.4, 4.5, steel(), 'z');
    cylinder(g, 1.3, 2.4, x, 6, 0, steel());
    cylinder(g, 0.7, 2, x, 6.6, 0, darkMetal());
    if (kind === 'lens') {
      cylinder(g, 2.3, 0.9, x, 7.6, 0, darkMetal(), 'x');
      cylinder(g, 1.8, 1, x, 7.6, 0, glass('#bae6fd', 0.6), 'x');
    } else {
      box(g, 0.6, 4.6, 6, x, 7.6, 0, white());
    }
  }
};

const laserHead: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 45, 15, 15), body = mat(color, 0.5, 0.3);
  for (const x of [-16, 3]) box(g, 3.5, 1.5, 15, x, 0.75, 0, darkMetal());
  box(g, 30, 12, 14, -6.5, 7.5, 0, body);
  box(g, 1, 12.6, 14.6, 9, 7.5, 0, darkMetal());
  cylinder(g, 1.4, 1, -22, 7.5, 0, darkMetal(), 'x');
  // Aperture at the +x end, and the beam leaving it.
  cylinder(g, 2.6, 4.8, 11.9, 8, 0, darkMetal(), 'x');
  cylinder(g, 0.5, 8.2, 18.4, 8, 0, glass('#ef4444', 0.7), 'x');
  for (let i = 0; i < 4; i++) box(g, 0.8, 1.4, 12, -18 + i * 3, 14.2, 0, mat(shade(color, 0.7), 0.5, 0.3));
  // Warning label beside the aperture.
  box(g, 6, 0.2, 5, 3, 13.6, 0, marker('#facc15'));
  cylinder(g, 0.8, 0.8, -4, 13.9, 3.5, steel());
};

const opticalScreen: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 40, 20, 50);
  box(g, 14, 1.6, 20, 0, 0.8, 0, darkMetal());
  cylinder(g, 1.6, 11, 0, 7, 0, darkMetal());
  cylinder(g, 0.9, 12, 0, 17, 0, steel());
  cylinder(g, 0.8, 1.6, 2, 10, 0, steel(), 'x');
  // The screen stands across x and faces the front.
  box(g, 40, 28, 0.8, 0, 36, 0, mat(color, 0.9, 0));
  box(g, 40, 0.8, 1.4, 0, 21.6, 0, darkMetal());
  // Cross lines for centring a beam.
  box(g, 36, 0.15, 0.1, 0, 36, 0.45, darkMetal());
  box(g, 0.15, 24, 0.1, 0, 36, 0.45, darkMetal());
};

const spectrometer: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 50, 40, 25), body = mat(color, 0.6, 0.2);
  for (const ix of [-1, 1]) for (const iz of [-1, 1]) cylinder(g, 1.6, 1, 1.5 + ix * 19, 0.5, iz * 16, rubber());
  box(g, 47, 21.5, 40, 1.5, 11.75, 0, body);
  // Entrance port on the −x side.
  cylinder(g, 3.2, 3, -23.5, 12, 6, steel(), 'x');
  cylinder(g, 1.6, 3.1, -23.5, 12, 6, rubber(), 'x');
  // Lid hinged at the back, lifted from the front.
  box(g, 41, 2.5, 33, 1.5, 23.75, 0.5, mat(shade(color, 1.3), 0.6, 0.2));
  for (const ix of [-1, 1]) cylinder(g, 1, 6, 1.5 + ix * 12, 23, -17, darkMetal(), 'x');
  box(g, 14, 1, 1.2, 1.5, 23.2, 17.8, steel());
  cylinder(g, 0.8, 0.4, 20, 8, 20, marker('#22c55e'), 'z');
  box(g, 10, 3, 0.2, -12, 8, 20, white());
};

export const opticsModels: Record<string, SetModelBuilder> = {
  microscope,
  optical_rail: opticalRail,
  laser_head: laserHead,
  optical_screen: opticalScreen,
  spectrometer,
};
