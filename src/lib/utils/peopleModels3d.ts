/** 3D bodies of the scale figures in peopleFigures.ts. Units are cm; a figure stands on y = 0 and faces +Z. */
import * as THREE from 'three';
import type { FurnitureDef } from './furnitureCatalog';
import { createFurnitureModel } from './furnitureModels3d';
import { figureBuilds, WHEELCHAIR, type FigureBuild } from './peopleFigures';
import { createHomeModel, hasHomeModel } from './homeObjects/models';
import { createSetModel, hasSetModel } from './setObjects/models';

const SEGMENTS = 20;

function material(color: string, factor = 1, roughness = 0.75, metalness = 0.05) {
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(factor), roughness, metalness });
}

/** A tapered limb between two points, with a rounded end at each joint. */
function limb(group: THREE.Group, mat: THREE.Material, from: THREE.Vector3, to: THREE.Vector3, radiusFrom: number, radiusTo: number) {
  const axis = to.clone().sub(from), length = axis.length();
  if (length <= 0) return;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTo, radiusFrom, length, SEGMENTS), mat);
  mesh.position.copy(from).addScaledVector(axis, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize());
  group.add(mesh);
  for (const [point, radius] of [[from, radiusFrom], [to, radiusTo]] as const) {
    const joint = new THREE.Mesh(new THREE.SphereGeometry(radius, SEGMENTS, 12), mat);
    joint.position.copy(point);
    group.add(joint);
  }
}

/** One slice of the trunk: an elliptical cone between two heights. `flat` is depth over width. */
function trunk(group: THREE.Group, mat: THREE.Material, y0: number, y1: number, half0: number, half1: number, flat: number, z = 0) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(half1, half0, y1 - y0, SEGMENTS), mat);
  mesh.scale.z = flat;
  mesh.position.set(0, (y0 + y1) / 2, z);
  group.add(mesh);
}

function head(group: THREE.Group, mat: THREE.Material, centre: THREE.Vector3, height: number) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(height / 2, 24, 16), mat);
  mesh.scale.set(0.78, 1, 0.88);
  mesh.position.copy(centre);
  group.add(mesh);
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function standing(group: THREE.Group, build: FigureBuild, w: number, d: number, h: number, color: string) {
  const clothes = material(color), skin = material(color, 1.18);
  const headHeight = build.head * h, neckTop = h - headHeight * 0.92, shoulderY = neckTop - h * 0.035;
  const hipY = build.hip * h, waistY = hipY + (shoulderY - hipY) * 0.38;
  // The arms hang at the edge of the footprint, so the item's width is the width across both arms.
  const arm = w * 0.075, armX = w / 2 - arm;
  const shoulder = Math.min(build.shoulder * w / 2, armX + arm * 0.3), waist = build.waist * w / 2, hips = build.hips * w / 2;
  const flat = Math.min(0.75, d / (w * build.shoulder) * 0.72), leg = hips * 0.5;

  trunk(group, clothes, hipY - h * 0.04, waistY, hips, waist, flat);
  trunk(group, clothes, waistY, shoulderY, waist, shoulder, flat);
  trunk(group, clothes, shoulderY, shoulderY + h * 0.02, shoulder, shoulder * 0.55, flat);
  limb(group, skin, v(0, shoulderY, 0), v(0, neckTop + headHeight * 0.1, 0), headHeight * 0.2, headHeight * 0.18);
  head(group, skin, v(0, h - headHeight / 2, d * 0.03), headHeight);

  const footLength = Math.min(d * 0.8, h * 0.15), footHeight = h * 0.035;
  for (const side of [-1, 1]) {
    const x = side * (hips - leg);
    limb(group, clothes, v(x, hipY, 0), v(x * 0.9, footHeight, 0), leg, leg * 0.5);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(leg * 1.1, footHeight, footLength), clothes);
    foot.position.set(x * 0.9, footHeight / 2, footLength * 0.22);
    group.add(foot);
    const handY = hipY - h * 0.045;
    limb(group, clothes, v(side * armX, shoulderY - arm * 0.6, 0), v(side * armX, handY + h * 0.1, d * 0.04), arm, arm * 0.7);
    limb(group, skin, v(side * armX, handY + h * 0.1, d * 0.04), v(side * armX, handY, d * 0.06), arm * 0.7, arm * 0.6);
  }
}

function wheelchair(group: THREE.Group, build: FigureBuild, w: number, d: number, h: number, color: string) {
  const c = WHEELCHAIR, clothes = material(color), skin = material(color, 1.18);
  const frame = material('#334155', 1, 0.5, 0.4), tyre = material('#1f2937', 1, 0.9, 0);
  const seatY = c.seatY * h, seatFront = c.seatFront * d, seatBack = c.seatBack * d, seatHalf = c.seatHalfWidth * w;

  // Chair: two large wheels, two castors, seat, backrest, push handles and footrest.
  const wheelRadius = c.wheelDiameter * h / 2, tube = wheelRadius * 0.07;
  for (const side of [-1, 1]) {
    const x = side * c.wheelX * w;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - tube, tube, 10, 40), tyre);
    wheel.rotation.y = Math.PI / 2;
    wheel.position.set(x, wheelRadius, c.wheelZ * d);
    group.add(wheel);
    for (let spoke = 0; spoke < 4; spoke++) {
      const angle = spoke * Math.PI / 4, reach = wheelRadius - tube;
      limb(group, frame, v(x, wheelRadius - Math.cos(angle) * reach, c.wheelZ * d - Math.sin(angle) * reach),
        v(x, wheelRadius + Math.cos(angle) * reach, c.wheelZ * d + Math.sin(angle) * reach), tube * 0.4, tube * 0.4);
    }
    const castor = new THREE.Mesh(new THREE.CylinderGeometry(h * 0.045, h * 0.045, w * 0.04, 16), tyre);
    castor.rotation.z = Math.PI / 2;
    castor.position.set(side * seatHalf, h * 0.045, d * 0.3);
    group.add(castor);
    limb(group, frame, v(side * seatHalf, h * 0.045, d * 0.3), v(side * seatHalf, seatY, seatFront), tube * 0.7, tube * 0.7);
    limb(group, frame, v(side * seatHalf, seatY, seatBack), v(side * seatHalf, c.backTopY * h, seatBack - d * 0.03), tube * 0.7, tube * 0.7);
    limb(group, frame, v(side * seatHalf, c.backTopY * h, seatBack - d * 0.03), v(side * seatHalf, c.backTopY * h, seatBack - d * 0.12), tube * 0.7, tube * 0.7);
    limb(group, frame, v(side * seatHalf, seatY, seatFront), v(side * w * 0.2, c.footrestY * h, c.footrestZ * d), tube * 0.6, tube * 0.6);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(seatHalf * 2, h * 0.03, seatFront - seatBack), frame);
  seat.position.set(0, seatY - h * 0.015, (seatFront + seatBack) / 2);
  group.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(seatHalf * 2, (c.backTopY - c.seatY) * h * 0.8, d * 0.02), frame);
  back.position.set(0, seatY + (c.backTopY - c.seatY) * h * 0.55, seatBack - d * 0.02);
  group.add(back);
  const footrest = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, h * 0.015, d * 0.12), frame);
  footrest.position.set(0, c.footrestY * h, c.footrestZ * d);
  group.add(footrest);

  // The person: an adult's proportions, sized as if standing.
  const body = c.standingHeight * h, headHeight = build.head * body;
  const shoulder = 0.3 * w, waist = 0.23 * w, hips = 0.26 * w, flat = 0.6;
  const hipZ = seatBack + d * 0.1, shoulderY = h - headHeight * 1.2, waistY = seatY + (shoulderY - seatY) * 0.4;
  const leg = hips * 0.48, kneeZ = seatFront + d * 0.08, kneeY = seatY + leg * 0.9;
  trunk(group, clothes, seatY, waistY, hips, waist, flat, hipZ);
  trunk(group, clothes, waistY, shoulderY, waist, shoulder, flat, hipZ);
  trunk(group, clothes, shoulderY, shoulderY + h * 0.025, shoulder, shoulder * 0.55, flat, hipZ);
  limb(group, skin, v(0, shoulderY, hipZ), v(0, h - headHeight * 0.85, hipZ), headHeight * 0.2, headHeight * 0.18);
  head(group, skin, v(0, h - headHeight / 2, hipZ + d * 0.015), headHeight);
  for (const side of [-1, 1]) {
    const x = side * (hips - leg);
    limb(group, clothes, v(x, kneeY, hipZ + d * 0.02), v(x, kneeY, kneeZ), leg, leg * 0.8);
    limb(group, clothes, v(x, kneeY, kneeZ), v(x, c.footrestY * h + h * 0.05, c.footrestZ * d - d * 0.03), leg * 0.75, leg * 0.5);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(leg * 1.1, h * 0.04, d * 0.16), clothes);
    foot.position.set(x, c.footrestY * h + h * 0.03, c.footrestZ * d);
    group.add(foot);
    const arm = w * 0.055, armX = side * (shoulder + arm * 0.3);
    limb(group, clothes, v(armX, shoulderY - arm * 0.6, hipZ), v(side * (seatHalf - arm), seatY + h * 0.17, hipZ + d * 0.06), arm, arm * 0.8);
    limb(group, skin, v(side * (seatHalf - arm), seatY + h * 0.17, hipZ + d * 0.06), v(side * (seatHalf - arm), seatY + h * 0.14, seatFront), arm * 0.8, arm * 0.65);
  }
}

/** The body of one scale figure, fitted to the item's width, depth and height. */
export function createFigureModel(catalogId: string, def: FurnitureDef): THREE.Group {
  const group = new THREE.Group(), build = figureBuilds[catalogId];
  (build.seated ? wheelchair : standing)(group, build, def.width, def.depth, def.height, def.color);
  group.traverse(child => { if (child instanceof THREE.Mesh) { child.castShadow = true; child.receiveShadow = true; } });
  return group;
}

/** The app-drawn model of any catalog item: a set object, a home object drawn in homeObjects/, a scale figure, or the furniture builder's model. */
export function createProceduralModel(catalogId: string, def: FurnitureDef): THREE.Group {
  if (hasSetModel(catalogId)) return createSetModel(catalogId, def);
  if (hasHomeModel(catalogId)) return createHomeModel(catalogId, def);
  return Object.hasOwn(figureBuilds, catalogId) ? createFigureModel(catalogId, def) : createFurnitureModel(catalogId, def);
}
