import { expect, it } from 'vitest';
import type { Wall } from '$lib/models/types';
import { centreOnWall, openingPositionsOnWall, PASTE_POINTER_RADIUS, pointerDistanceOnWall, positionAtDistance, wallUnderOpening } from '$lib/utils/pastePlacement';
import { wallPathProfile } from '$lib/utils/wallProfiles';

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#444444', ...extra });
const curved = wall('curve', 0, 0, 400, 0, { curvePoint: { x: 200, y: 160 } });
const wallsById = (...walls: Wall[]) => (id: string) => walls.find(w => w.id === id);

it('turns a distance along a wall back into its saved position, on straight and curved walls', () => {
  for (const w of [wall('s', 0, 0, 300, 400), curved]) {
    const path = wallPathProfile(w);
    for (const position of [0, .1, .37, .5, .93, 1]) expect(positionAtDistance(path, path.distanceAt(position))).toBeCloseTo(position, 12);
    expect(positionAtDistance(path, -50)).toBe(0);
    expect(positionAtDistance(path, path.length + 50)).toBeCloseTo(1, 12);
  }
  expect(positionAtDistance(wallPathProfile(wall('dot', 5, 5, 5, 5)), 10)).toBe(.5);
});

it('keeps a whole opening on the wall and centres one that is wider than it', () => {
  expect(centreOnWall(400, 100, 200)).toBe(200);
  expect(centreOnWall(400, 100, 10)).toBe(50);
  expect(centreOnWall(400, 100, 395)).toBe(350);
  expect(centreOnWall(400, 600, 30)).toBe(200);
});

it('reads the pointer as a distance along the wall only within reach of it', () => {
  const w = wall('w', 0, 0, 400, 0);
  expect(pointerDistanceOnWall(w, { x: 130, y: 40 })).toBeCloseTo(130, 9);
  expect(pointerDistanceOnWall(w, { x: 130, y: PASTE_POINTER_RADIUS + 1 })).toBeNull();
  expect(pointerDistanceOnWall(w, { x: -30, y: 0 })).toBe(0);
  expect(pointerDistanceOnWall(w, null)).toBeNull();
  expect(pointerDistanceOnWall(w, { x: NaN, y: 0 })).toBeNull();
  // On a curve the distance follows the arc, not the chord.
  const path = wallPathProfile(curved);
  expect(pointerDistanceOnWall(curved, { x: 200, y: 80 })).toBeCloseTo(path.length / 2, 6);
});

it('pastes one opening at the same relative position, or centred under the pointer, never past the wall’s ends', () => {
  const from = wall('from', 0, 0, 400, 0), to = wall('to', 1000, 0, 1000, 800);
  const door = { id: 'd', wallId: 'from', position: .25, width: 90 };
  const place = (at: number | null, target = to) => openingPositionsOnWall(target, [door], wallsById(from), at).get('d')!;
  expect(place(null)).toBeCloseTo(.25, 12);
  expect(place(600)).toBeCloseTo(600 / 800, 12);
  // Under a pointer 10 cm from the end, the 90 cm door stops with its jamb on the end.
  expect(place(10)).toBeCloseTo(45 / 800, 12);
  expect(place(795)).toBeCloseTo(755 / 800, 12);
  // A wall shorter than the door gets it centred.
  expect(place(5, wall('stub', 0, 0, 60, 0))).toBeCloseTo(.5, 12);
  expect(openingPositionsOnWall(wall('dot', 5, 5, 5, 5), [door], wallsById(from), null).size).toBe(0);
});

it('keeps several openings from one wall the same distance apart and moves the run back onto the wall as a whole', () => {
  const from = wall('from', 0, 0, 600, 0), to = wall('to', 0, 500, 1000, 500);
  // Centres at 100, 250 and 500 cm: 150 and 250 cm apart; the run spans 50…560 cm.
  const run = [{ id: 'a', wallId: 'from', position: 100 / 600, width: 100 }, { id: 'b', wallId: 'from', position: 250 / 600, width: 80 }, { id: 'c', wallId: 'from', position: 500 / 600, width: 120 }];
  const centres = (target: Wall, at: number | null) => {
    const positions = openingPositionsOnWall(target, run, wallsById(from), at), path = wallPathProfile(target);
    return run.map(opening => path.distanceAt(positions.get(opening.id)!));
  };
  const spaced = (c: number[]) => [c[1] - c[0], c[2] - c[1]];
  // No pointer: the run's middle (305 of 600 cm) sits at the same fraction of the 1000 cm wall.
  let c = centres(to, null);
  expect(spaced(c)[0]).toBeCloseTo(150, 9); expect(spaced(c)[1]).toBeCloseTo(250, 9);
  expect((c[0] - 50 + c[2] + 60) / 2).toBeCloseTo(305 / 600 * 1000, 9);
  // Pointer at 700 cm: the run is centred there.
  c = centres(to, 700);
  expect(spaced(c)[0]).toBeCloseTo(150, 9); expect(spaced(c)[1]).toBeCloseTo(250, 9);
  expect((c[0] - 50 + c[2] + 60) / 2).toBeCloseTo(700, 9);
  // Pointer near the end: the whole run shifts back until its last jamb is on the wall's end.
  c = centres(to, 990);
  expect(spaced(c)[0]).toBeCloseTo(150, 9); expect(spaced(c)[1]).toBeCloseTo(250, 9);
  expect(c[2] + 60).toBeCloseTo(1000, 9);
  // A 400 cm wall cannot hold the 510 cm run: it is centred and the outer openings stop at the ends.
  c = centres(wall('short', 0, 0, 400, 0), 30);
  expect(c[0]).toBeCloseTo(50, 9); expect(c[1]).toBeCloseTo(145, 9); expect(c[2]).toBeCloseTo(340, 9);
});

it('measures along a curved wall’s arc, both where the openings come from and where they go', () => {
  const straight = wall('straight', 0, 300, 500, 300), path = wallPathProfile(curved);
  const pair = [{ id: 'a', wallId: 'straight', position: .3, width: 80 }, { id: 'b', wallId: 'straight', position: .6, width: 80 }];
  const onto = openingPositionsOnWall(curved, pair, wallsById(straight), path.length - 20);
  const [a, b] = pair.map(opening => path.distanceAt(onto.get(opening.id)!));
  expect(b - a).toBeCloseTo(150, 6);
  expect(b + 40).toBeCloseTo(path.length, 6);
  // From the curve to a straight wall: the pair is as far apart as it was along the arc.
  const arcPair = [{ id: 'a', wallId: 'curve', position: .25, width: 60 }, { id: 'b', wallId: 'curve', position: .75, width: 60 }];
  const back = openingPositionsOnWall(wall('long', 0, 0, 2000, 0), arcPair, wallsById(curved), 1000);
  expect((back.get('b')! - back.get('a')!) * 2000).toBeCloseTo(path.distanceAt(.75) - path.distanceAt(.25), 6);
});

it('lays out openings from different walls as separate runs, and reads a missing source wall as fractions of the new one', () => {
  const north = wall('north', 0, 0, 400, 0), east = wall('east', 400, 0, 400, 200), to = wall('to', 0, 900, 800, 900);
  const openings = [{ id: 'n', wallId: 'north', position: .25, width: 80 }, { id: 'e', wallId: 'east', position: .5, width: 80 }, { id: 'lost', wallId: 'gone', position: .9, width: 80 }];
  const positions = openingPositionsOnWall(to, openings, wallsById(north, east), null);
  expect(positions.get('n')).toBeCloseTo(.25, 12);
  expect(positions.get('e')).toBeCloseTo(.5, 12);
  expect(positions.get('lost')).toBeCloseTo(.9, 12);
  const under = openingPositionsOnWall(to, openings, wallsById(north, east), 300);
  for (const opening of openings) expect(under.get(opening.id)).toBeCloseTo(300 / 800, 12);
});

it('finds the wall under an opening on another floor: near, running the same way, the closest one', () => {
  const below = wall('below', 0, 0, 500, 0);
  const same = wall('same', 0, 0, 500, 0), shifted = wall('shifted', -100, 12, 700, 12, { thickness: 20 });
  const crossing = wall('crossing', 250, -200, 250, 200), far = wall('far', 0, 60, 500, 60), slanted = wall('slanted', 0, -150, 500, 150);
  expect(wallUnderOpening(below, .5, [])).toBeNull();
  expect(wallUnderOpening(below, .5, [crossing, far, slanted])).toBeNull();
  expect(wallUnderOpening(below, .5, [crossing, shifted])).toEqual({ wall: shifted, position: 350 / 800 });
  expect(wallUnderOpening(below, .5, [shifted, same])!.wall).toBe(same);
  // A wall drawn the other way round still counts; the position is read along it.
  const reversed = wall('reversed', 500, 0, 0, 0);
  expect(wallUnderOpening(below, .2, [reversed])).toEqual({ wall: reversed, position: .8 });
  // Past the end of the upstairs wall there is nothing under the opening.
  expect(wallUnderOpening(below, .9, [wall('half', 0, 0, 250, 0)])).toBeNull();
  // A curved wall is matched where the opening sits on the curve, 80 cm off its chord.
  const found = wallUnderOpening(curved, .5, [wall('chord', 0, 0, 400, 0), { ...curved, id: 'copy' }]);
  expect(found!.wall.id).toBe('copy');
  expect(found!.position).toBeCloseTo(.5, 6);
});
