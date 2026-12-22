import * as THREE from 'three';
import { box, cylinder, darkMetal, glass, mat, rubber, shade, sphere, steel, type SetModelBuilder } from '../kit3d';
import { atSize, profile, ring, screen, tube, twoSided, type Point3 } from './shapes3d';

// Each shape is written at its catalogue size in cm (see atSize). The telescopes look up over the
// BACK of their footprint, so the eyepiece end is toward the person at the front (+z).

/** A tripod: three legs from a hub to pads at the back centre and the two front corners. */
function tripod(g: THREE.Group, hubY: number): void {
  for (const [x, z] of [[0, -45], [-44, 40], [44, 40]]) {
    tube(g, 2.4, [x * 0.08, hubY, z * 0.08], [x, 4, z], steel());
    cylinder(g, 4.5, 4, x, 2, z, rubber());
  }
  cylinder(g, 7, 8, 0, hubY, 0, darkMetal());
  // Accessory tray that also braces the legs.
  cylinder(g, 15, 1.2, 0, hubY * 0.55, 0, darkMetal(), 'y', 15, 3).rotation.y = Math.PI;
}

/** Equatorial head on the hub: polar housing, declination axis across x, counterweight toward −x. */
function equatorialHead(g: THREE.Group, hubY: number, axisY: number, z: number): void {
  cylinder(g, 6, 10, 0, hubY + 9, 0, darkMetal());
  tube(g, 5, [0, hubY + 12, 5], [0, axisY, z], darkMetal());
  cylinder(g, 4.5, 20, 0, axisY, z, darkMetal(), 'x');
  cylinder(g, 1.2, 30, -24, axisY, z, steel(), 'x');
  cylinder(g, 8, 8, -29, axisY, z, darkMetal(), 'x');
}

/** Points along a tube that leans back by `lean` from upright: `at(t)` on its axis, `off(t, n)` lifted off it toward the front. */
function leaning(centre: Point3, lean: number) {
  const cos = Math.cos(lean), sin = Math.sin(lean);
  const off = (t: number, n: number, dx = 0): Point3 => [centre[0] + dx, centre[1] + t * cos + n * sin, centre[2] - t * sin + n * cos];
  return { at: (t: number) => off(t, 0), off, axis: [0, cos, -sin] as Point3 };
}

const reflectingTelescope: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 100, 100, 170), body = mat(color, 0.5, 0.2);
  tripod(g, 78);
  equatorialHead(g, 78, 110, -5);
  const { at, off, axis } = leaning([16, 119, -5], 0.56);
  // Newtonian tube: open at the top, mirror cell closing the bottom.
  tube(g, 13, at(-50), at(50), twoSided(mat(color, 0.5, 0.2)), 13, true);
  tube(g, 12.9, at(-50), at(-45), mat(shade(color, 1.6), 0.5, 0.3));
  ring(g, 13.2, 0.9, at(49), axis, steel());
  for (const t of [-12, 12]) ring(g, 13.3, 0.8, at(t), axis, darkMetal());
  // Secondary mirror on its spider, seen through the open end.
  tube(g, 3, at(36), at(40), darkMetal());
  tube(g, 0.3, off(40, 0, -13), off(40, 0, 13), steel());
  tube(g, 0.3, off(40, -13), off(40, 13), steel());
  // Focuser near the top, on the face turned to the front; finder beside it.
  tube(g, 2.4, off(36, 12.5), off(36, 19), darkMetal());
  tube(g, 1.4, off(36, 19), off(36, 23), steel());
  tube(g, 1.7, off(14, 13, -8), off(38, 13, -8), body);
};

const refractingTelescope: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 100, 100, 160), body = mat(color, 0.4, 0.2);
  tripod(g, 76);
  equatorialHead(g, 76, 106, -8);
  const { at, off, axis } = leaning([14, 110, -8], 0.61);
  tube(g, 5, at(-34), at(32), body);
  for (const t of [-10, 10]) ring(g, 5.3, 0.7, at(t), axis, darkMetal());
  // Dew shield round the objective at the top.
  tube(g, 6.4, at(30), at(52), twoSided(mat(color, 0.4, 0.2)), 6.4, true);
  tube(g, 5, at(32), at(33), glass('#bae6fd', 0.6));
  // Focuser, star diagonal and eyepiece at the low end, toward the front.
  tube(g, 5, at(-34), at(-40), darkMetal(), 3);
  tube(g, 2.4, at(-46), at(-40), steel());
  sphere(g, 2.8, ...at(-47), darkMetal());
  tube(g, 1.5, at(-47), off(-47, 8), darkMetal());
  // Finder scope.
  tube(g, 1.5, off(-22, 8.5), off(0, 8.5), body);
  for (const t of [-18, -4]) tube(g, 0.6, off(t, 4), off(t, 8), darkMetal());
};

const radioTelescopeDish: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 300, 300, 350), body = mat(color, 0.5, 0.2);
  cylinder(g, 70, 18, 0, 9, 0, mat('#9ca3af', 0.9, 0), 'y', 70, 28);
  cylinder(g, 34, 172, 0, 104, 0, body, 'y', 22, 24);
  cylinder(g, 42, 4, 0, 100, 0, steel(), 'y', 42, 24);
  box(g, 5, 60, 1.5, 0, 50, 33, darkMetal());
  // Yoke holding the dish on its elevation axle.
  box(g, 80, 12, 32, 0, 194, -14, darkMetal());
  for (const ix of [-1, 1]) box(g, 10, 34, 24, ix * 35, 215, -18, darkMetal());
  cylinder(g, 5, 80, 0, 222, -20, steel(), 'x');
  // The dish looks up and toward the front; inside `head`, +y is the direction it points.
  const head = new THREE.Group();
  head.position.set(0, 225, -14);
  head.rotation.x = 0.61;
  g.add(head);
  const radius = 146, focus = 122, points: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) points.push(new THREE.Vector2(radius * i / 10, (radius * i / 10) ** 2 / (4 * focus)));
  head.add(new THREE.Mesh(new THREE.LatheGeometry(points, 36), twoSided(mat(color, 0.5, 0.2))));
  const depth = radius ** 2 / (4 * focus);
  ring(head, radius, 1.8, [0, depth, 0], [0, 1, 0], steel());
  cylinder(head, 22, 34, 0, -19, 0, darkMetal(), 'y', 60, 24);
  // Feed at the focus, held by four struts from the dish.
  cylinder(head, 9, 14, 0, focus - 2, 0, darkMetal(), 'y', 6);
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    tube(head, 1.6, [x * 100, 100 ** 2 / (4 * focus), z * 100], [x * 5, focus - 6, z * 5], steel());
  }
};

const telescopePier: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 40, 40, 110), body = mat(color, 0.5, 0.5);
  cylinder(g, 19.8, 3, 0, 1.5, 0, body, 'y', 19.8, 32);
  // Anchor bolts between the fins.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + i * Math.PI / 2;
    cylinder(g, 1.4, 1.6, Math.cos(a) * 16.5, 3.8, Math.sin(a) * 16.5, steel(), 'y', 1.4, 6);
  }
  cylinder(g, 9, 103, 0, 54.5, 0, body, 'y', 9, 28);
  // Gusset fins stiffen the column at the base flange and under the top plate.
  for (let i = 0; i < 4; i++) {
    profile(g, [[8.5, 3], [18.5, 3], [8.5, 34]], 1.2, 0, body).rotation.y = (i - 1) * Math.PI / 2;
    profile(g, [[8.5, 106], [13.5, 106], [8.5, 94]], 1.2, 0, body).rotation.y = (i - 1) * Math.PI / 2;
  }
  cylinder(g, 14.5, 4, 0, 108, 0, steel(), 'y', 14.5, 28);
};

const allSkyCamera: SetModelBuilder = (group, w, d, h, color) => {
  const g = atSize(group, w, d, h, 25, 25, 30), body = mat(color, 0.5, 0.2);
  // Short mast on a base flange.
  cylinder(g, 12.3, 1.2, 0, 0.6, 0, darkMetal(), 'y', 12.3, 28);
  cylinder(g, 2.6, 11, 0, 6.7, 0, steel());
  cylinder(g, 4.5, 2, 0, 11.4, 0, darkMetal());
  cylinder(g, 9.5, 10, 0, 17.4, 0, body, 'y', 9.5, 28);
  cylinder(g, 10.6, 0.9, 0, 22, 0, body, 'y', 10.6, 28);
  cylinder(g, 1.3, 3, 0, 15.5, -10.5, rubber(), 'z');
  // Fisheye lens under a clear dome.
  cylinder(g, 2.6, 3, 0, 24, 0, darkMetal());
  sphere(g, 2.3, 0, 25.4, 0, screen());
  sphere(g, 7.3, 0, 22.5, 0, glass('#e0f2fe', 0.35));
};

export const astronomyModels: Record<string, SetModelBuilder> = {
  reflecting_telescope: reflectingTelescope,
  refracting_telescope: refractingTelescope,
  radio_telescope_dish: radioTelescopeDish,
  telescope_pier: telescopePier,
  all_sky_camera: allSkyCamera,
};
