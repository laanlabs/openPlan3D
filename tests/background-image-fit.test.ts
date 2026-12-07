import { beforeEach, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  addFitPoint, backgroundAnchorPoint, backgroundContains, fitBackgroundToPoints, normalizeRotation, positionForAnchor, scaleForDistance,
  type BackgroundPlacement,
} from '$lib/utils/backgroundImageFit';
import {
  beginUndoGroup, currentProject, endUndoGroup, loadProject, moveBackgroundImage, redo, setBackgroundImage, undo, undoHistoryStore,
  updateBackgroundImage,
} from '$lib/stores/project';
import { readProject } from '$lib/utils/projectValidation';
import { roomProject } from './fixtures/project';

const size = { width: 200, height: 100 };
const placed = (over: Partial<BackgroundPlacement> = {}): BackgroundPlacement => ({ position: { x: 0, y: 0 }, scale: 1, rotation: 0, ...over });
const close = (actual: { x: number; y: number }, x: number, y: number) => {
  expect(actual.x).toBeCloseTo(x, 6); expect(actual.y).toBeCloseTo(y, 6);
};
/** Where a point given in image pixels from the image centre is on the plan (y grows downwards). */
function imagePoint(bg: BackgroundPlacement, px: number, py: number) {
  const a = bg.rotation * Math.PI / 180;
  return {
    x: bg.position.x + (px * Math.cos(a) - py * Math.sin(a)) * bg.scale,
    y: bg.position.y + (px * Math.sin(a) + py * Math.cos(a)) * bg.scale,
  };
}

it('states the lower left corner on the rulers, where y grows downwards', () => {
  // A new import is centred on the origin: its lower left corner is left of and below it.
  close(backgroundAnchorPoint(placed(), size, 'lowerLeft'), -100, 50);
  close(backgroundAnchorPoint(placed({ position: { x: 30, y: -20 }, scale: 2 }), size, 'lowerLeft'), -170, 80);
  close(backgroundAnchorPoint(placed({ position: { x: 30, y: -20 } }), size, 'center'), 30, -20);
  // A quarter turn clockwise on screen carries the lower left corner to the upper left.
  close(backgroundAnchorPoint(placed({ rotation: 90 }), size, 'lowerLeft'), -50, -100);
});

it('moves the image so its lower left corner is at the typed coordinates (issue #170)', () => {
  for (const bg of [placed(), placed({ position: { x: 412, y: -77 }, scale: 2.5, rotation: 30 })]) {
    const position = positionForAnchor(bg, size, 'lowerLeft', { x: 0, y: 0 });
    close(backgroundAnchorPoint({ ...bg, position }, size, 'lowerLeft'), 0, 0);
  }
  close(positionForAnchor(placed(), size, 'lowerLeft', { x: 0, y: 0 }), 100, -50);
  close(positionForAnchor(placed({ position: { x: 5, y: 5 } }), size, 'center', { x: 40, y: -10 }), 40, -10);
});

it('hit-tests the image as the rotated rectangle it is drawn as', () => {
  expect(backgroundContains(placed(), size, { x: 99, y: 49 })).toBe(true);
  expect(backgroundContains(placed(), size, { x: 101, y: 0 })).toBe(false);
  expect(backgroundContains(placed(), size, { x: 0, y: 51 })).toBe(false);
  const turned = placed({ position: { x: 500, y: 500 }, scale: 2, rotation: 90 });
  // 200 x 100 px at 2 cm/px turned a quarter: 200 cm wide, 400 cm tall on the plan.
  expect(backgroundContains(turned, size, { x: 500, y: 695 })).toBe(true);
  expect(backgroundContains(turned, size, { x: 695, y: 500 })).toBe(false);
  expect(backgroundContains(turned, size, { x: 595, y: 500 })).toBe(true);
});

it('fits two image points onto two plan points by scaling, turning and moving', () => {
  const bg = placed({ position: { x: 40, y: 10 }, scale: 1.5, rotation: 20 });
  const from = [imagePoint(bg, -60, 30), imagePoint(bg, 80, -10)] as const;
  const to = [{ x: 300, y: 200 }, { x: 300, y: 620 }] as const;
  const fitted = fitBackgroundToPoints(bg, from, to)!;
  // The same pixels of the image are now exactly on the plan points.
  close(imagePoint(fitted, -60, 30), 300, 200);
  close(imagePoint(fitted, 80, -10), 300, 620);
  expect(fitted.scale).toBeCloseTo(420 / Math.hypot(140, 40), 9);
  // Every other pixel follows the same similarity: distances scale by one factor.
  const corner = imagePoint(fitted, -100, 50);
  expect(Math.hypot(corner.x - 300, corner.y - 200)).toBeCloseTo(Math.hypot(40, 20) * fitted.scale, 6);
});

it('gives exact values for a plain case: twice the size, a quarter turn, moved', () => {
  const fitted = fitBackgroundToPoints(placed(), [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 50, y: 50 }, { x: 50, y: 250 }])!;
  expect(fitted.scale).toBeCloseTo(2, 12);
  expect(fitted.rotation).toBe(90);
  close(fitted.position, 50, 50);
  // A fit that only moves leaves scale and rotation as they were.
  const moved = fitBackgroundToPoints(placed({ scale: 3, rotation: 15 }), [{ x: 10, y: 10 }, { x: 60, y: 10 }], [{ x: 110, y: -40 }, { x: 160, y: -40 }])!;
  expect(moved.scale).toBeCloseTo(3, 12);
  expect(moved.rotation).toBe(15);
  close(moved.position, 100, -50);
});

it('keeps the rotation between -180 and 180 degrees', () => {
  expect(normalizeRotation(270)).toBe(-90);
  expect(normalizeRotation(-180)).toBe(180);
  expect(normalizeRotation(540)).toBe(180);
  expect(Object.is(normalizeRotation(-360), 0)).toBe(true);
  const fitted = fitBackgroundToPoints(placed({ rotation: 170 }), [{ x: 0, y: 0 }, { x: 10, y: 0 }], [{ x: 0, y: 0 }, { x: -10, y: 10 }])!;
  expect(fitted.rotation).toBeCloseTo(-55, 6);
});

it('refuses a fit or a distance that cannot define a scale', () => {
  const pair = [{ x: 0, y: 0 }, { x: 100, y: 0 }] as const, same = [{ x: 5, y: 5 }, { x: 5, y: 5 }] as const;
  expect(fitBackgroundToPoints(placed(), same, pair)).toBeNull();
  expect(fitBackgroundToPoints(placed(), pair, same)).toBeNull();
  expect(fitBackgroundToPoints(placed(), pair, [{ x: 0, y: 0 }, { x: Infinity, y: 0 }])).toBeNull();
  for (const distance of [0, -5, Infinity, NaN]) expect(scaleForDistance(placed(), pair, distance)).toBeNull();
  expect(scaleForDistance(placed(), same, 400)).toBeNull();
});

it('calibrates by a typed distance: only the scale changes', () => {
  expect(scaleForDistance(placed({ scale: 1.05 }), [{ x: 200, y: 200 }, { x: 400, y: 200 }], 400)).toBeCloseTo(2.1, 12);
  expect(scaleForDistance(placed({ scale: 2 }), [{ x: 0, y: 0 }, { x: 30, y: 40 }], 25)).toBeCloseTo(1, 12);
});

it('collects image points where clicked and plan points where they snap', () => {
  let points = addFitPoint([], { x: 1.2, y: 3.4 }, { x: 0, y: 5 }, 4);
  expect(points).toEqual([{ x: 1.2, y: 3.4 }]);
  // A second click on the same spot cannot make a pair.
  expect(addFitPoint(points, { x: 2, y: 3 }, { x: 0, y: 0 }, 4)).toEqual(points);
  points = addFitPoint(points, { x: 101.2, y: 3.4 }, { x: 100, y: 5 }, 4);
  expect(points).toHaveLength(2);
  // The first plan point may be anywhere, even on an image point: it is a different pair.
  points = addFitPoint(points, { x: 101, y: 3 }, { x: 100, y: 0 }, 4);
  expect(points[2]).toEqual({ x: 100, y: 0 });
  expect(addFitPoint(points, { x: 101, y: 1 }, { x: 100, y: 0 }, 4)).toHaveLength(3);
  points = addFitPoint(points, { x: 299, y: 1 }, { x: 300, y: 0 }, 4);
  expect(points[3]).toEqual({ x: 300, y: 0 });
  expect(addFitPoint(points, { x: 9, y: 9 }, { x: 9, y: 9 }, 4)).toEqual(points);
});

const image = { dataUrl: 'data:image/png;base64,AAAA', position: { x: 0, y: 0 }, scale: 1, opacity: 0.4, rotation: 0, locked: false };
const background = () => get(currentProject)!.floors[0].backgroundImage!;
const steps = () => get(undoHistoryStore).entries.length;

beforeEach(() => { loadProject(roomProject()); setBackgroundImage(structuredClone(image)); });

it('records a whole drag of the image as one Undo step, and a click as none', () => {
  const before = steps();
  beginUndoGroup();
  for (const x of [10, 25, 60]) moveBackgroundImage({ x, y: x / 2 });
  endUndoGroup('Moved plan geometry');
  expect(background().position).toEqual({ x: 60, y: 30 });
  expect(steps()).toBe(before + 1);
  undo();
  expect(background().position).toEqual({ x: 0, y: 0 });
  redo();
  expect(background().position).toEqual({ x: 60, y: 30 });
  beginUndoGroup();
  moveBackgroundImage({ x: 60, y: 30 });
  endUndoGroup('Moved plan geometry');
  expect(steps()).toBe(before + 1);
});

it('applies a fit as one Undo step and keeps it through save and reload', () => {
  const before = steps();
  const fitted = fitBackgroundToPoints(background(), [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 50, y: 50 }, { x: 50, y: 250 }])!;
  updateBackgroundImage(fitted);
  expect(steps()).toBe(before + 1);
  const reloaded = readProject(JSON.parse(JSON.stringify(get(currentProject)))).floors[0].backgroundImage!;
  expect(reloaded).toEqual({ ...image, position: { x: 50, y: 50 }, scale: fitted.scale, rotation: 90 });
  undo();
  expect(background()).toEqual(image);
});
