import { describe, expect, it } from 'vitest';
import { openingDistanceLines, wallRoomFace } from '$lib/utils/openingDistanceLines';
import { openingDistances } from '$lib/utils/openingClearDistance';
import { resolveRoomGeometry } from '$lib/utils/roomDetection';
import type { Point, Wall } from '$lib/models/types';

// Issue #184: in Edge to edge mode the distance lines of a selected door or window were drawn on
// the wall's centre line, which at a corner runs on into the next wall. They belong on the face
// that looks into the room when there is a room on one side only.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 20): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' });

/** Two rooms side by side (0…300 and 300…600 by 0…400 on the centre lines) and a wall on its own. */
function house() {
  const walls = [wall('top', 0, 0, 600, 0), wall('right', 600, 0, 600, 400), wall('bottom', 600, 400, 0, 400),
    wall('left', 0, 400, 0, 0, 30), wall('partition', 300, 0, 300, 400, 10), wall('alone', 700, 100, 700, 300)];
  const rooms = resolveRoomGeometry({ walls, rooms: [] }).map(face => face.polygon);
  const named = (id: string) => walls.find(w => w.id === id)!;
  return { walls, rooms, named };
}
const close = (point: Point, x: number, y: number) => { expect(point.x).toBeCloseTo(x, 9); expect(point.y).toBeCloseTo(y, 9); };

describe('which face of a wall the distance lines lie on', () => {
  it('finds two rooms in the test house', () => {
    expect(house().rooms).toHaveLength(2);
  });

  it('is the face that looks into the room for an outer wall, whichever way the wall was drawn', () => {
    const { rooms, named } = house();
    // The top wall runs left to right with its room below it: to the right of its direction.
    expect(wallRoomFace(named('top'), 80 / 600, rooms)).toBe(1);
    expect(wallRoomFace({ ...named('top'), start: { x: 600, y: 0 }, end: { x: 0, y: 0 } }, 80 / 600, rooms)).toBe(-1);
    // The other three outer walls of a house drawn clockwise have their rooms on the same side.
    for (const id of ['right', 'bottom', 'left']) expect(wallRoomFace(named(id), 0.3, rooms)).toBe(1);
    // Past the partition the top wall bounds the second room, still below it.
    expect(wallRoomFace(named('top'), 0.9, rooms)).toBe(1);
  });

  it('is the centre line for a wall between two rooms and for a wall with no room beside it', () => {
    const { rooms, named } = house();
    expect(wallRoomFace(named('partition'), 0.5, rooms)).toBe(0);
    expect(wallRoomFace(named('alone'), 0.5, rooms)).toBe(0);
    expect(wallRoomFace(named('top'), 0.5, [])).toBe(0);
  });

  it('is the centre line for a wall that stands inside one room, which is on both of its sides', () => {
    const { rooms } = house();
    expect(wallRoomFace(wall('island', 100, 200, 200, 200), 0.5, rooms)).toBe(0);
  });

  it('is the centre line for a curved wall, a wall without length and outlines that are no outline', () => {
    const { rooms, named } = house();
    expect(wallRoomFace({ ...named('top'), curvePoint: { x: 300, y: -80 } }, 0.2, rooms)).toBe(0);
    expect(wallRoomFace(wall('dot', 50, 0, 50, 0), 0.5, rooms)).toBe(0);
    expect(wallRoomFace(named('top'), Number.NaN, rooms)).toBe(0);
    expect(wallRoomFace(named('top'), 0.2, [[{ x: 0, y: 0 }, { x: 600, y: 400 }]])).toBe(0);
  });

  it('takes the side at the opening, on a wall that runs on past the room', () => {
    // A garden wall that carries on 4 m beyond the house: a room beside its first part only.
    const long = wall('long', 0, 0, 1000, 0), room = [{ x: 0, y: 0 }, { x: 600, y: 0 }, { x: 600, y: 400 }, { x: 0, y: 400 }];
    expect(wallRoomFace(long, 0.3, [room])).toBe(1);
    expect(wallRoomFace(long, 0.8, [room])).toBe(0);
  });
});

describe('where the distance lines, end marks and labels are', () => {
  // An 80 cm door centred 80 cm along the top wall: 25 cm clear of the 30 cm left wall's face (at
  // 15), 1.75 m clear of the 10 cm partition's face (at 295).
  const cornerDoor = () => {
    const { walls, rooms, named } = house(), top = named('top'), door = { position: 80 / 600, width: 80 };
    return { top, rooms, door, spans: openingDistances(top, door, walls, 'edge') };
  };

  it('puts both lines on the room-side face of an outer wall, from the door edge to the wall face', () => {
    const { top, rooms, door, spans } = cornerDoor();
    expect(spans.fromA).toBeCloseTo(25, 9);
    expect(spans.fromB).toBeCloseTo(175, 9);
    const [a, b] = openingDistanceLines(top, spans, wallRoomFace(top, door.position, rooms), 10, 12);
    close(a.from, 40, 10); close(a.to, 15, 10);
    close(b.from, 120, 10); close(b.to, 295, 10);
    expect([a.distance, b.distance]).toEqual([spans.fromA, spans.fromB]);
  });

  it('marks the end of each distance across the whole wall thickness', () => {
    const { top, spans } = cornerDoor();
    const [a, b] = openingDistanceLines(top, spans, 1, 10, 12);
    close(a.mark[0], 15, -10); close(a.mark[1], 15, 10);
    close(b.mark[0], 295, -10); close(b.mark[1], 295, 10);
  });

  it('puts the labels just inside the room, level with the middle of their lines', () => {
    const { top, spans } = cornerDoor();
    const [a, b] = openingDistanceLines(top, spans, 1, 10, 12);
    close(a.label, 27.5, 22);
    close(b.label, 207.5, 22);
  });

  it('mirrors lines and labels to the other face when the room is on the other side', () => {
    const { top, spans } = cornerDoor();
    const [a, b] = openingDistanceLines(top, spans, -1, 10, 12);
    close(a.from, 40, -10); close(a.to, 15, -10); close(a.label, 27.5, -22);
    close(b.from, 120, -10); close(b.to, 295, -10); close(b.label, 207.5, -22);
    // The marks do not depend on the side.
    close(a.mark[0], 15, -10); close(a.mark[1], 15, 10);
  });

  it('keeps lines and labels on the centre line between two rooms, with the same end marks', () => {
    const { walls, rooms, named } = house(), partition = named('partition'), door = { position: 0.5, width: 80 };
    const spans = openingDistances(partition, door, walls, 'edge');
    const [a, b] = openingDistanceLines(partition, spans, wallRoomFace(partition, door.position, rooms), 5, 12);
    // The partition runs down from (300, 0); the top and bottom walls' faces are at y = 10 and 390.
    close(a.from, 300, 160); close(a.to, 300, 10); close(a.label, 300, 85);
    close(b.from, 300, 240); close(b.to, 300, 390); close(b.label, 300, 315);
    expect(a.mark.map(p => p.x).sort((p, q) => p - q)).toEqual([295, 305]);
    expect(a.mark.map(p => p.y)).toEqual([10, 10]);
    expect(b.mark.map(p => p.y)).toEqual([390, 390]);
  });

  it('keeps a free-standing wall on its centre line, with marks at its two ends', () => {
    const { walls, rooms, named } = house(), alone = named('alone'), window = { position: 0.5, width: 60 };
    const spans = openingDistances(alone, window, walls, 'edge');
    const [a, b] = openingDistanceLines(alone, spans, wallRoomFace(alone, window.position, rooms), 10, 12);
    close(a.from, 700, 170); close(a.to, 700, 100); close(a.label, 700, 135);
    close(b.from, 700, 230); close(b.to, 700, 300); close(b.label, 700, 265);
    expect(a.mark.map(p => p.y)).toEqual([100, 100]);
    expect(b.mark.map(p => p.y)).toEqual([300, 300]);
  });

  it('follows a wall drawn at an angle', () => {
    // A 3-4-5 wall, 5 m long: along (0.6, 0.8), its right-hand side towards (−0.8, 0.6).
    const slanted = wall('slanted', 0, 0, 300, 400), spans = { fromA: 100, fromB: 200, spanA: { from: 150, to: 50 }, spanB: { from: 250, to: 450 } };
    const [a] = openingDistanceLines(slanted, spans, 1, 10, 15);
    close(a.from, 90 - 8, 120 + 6); close(a.to, 30 - 8, 40 + 6);
    close(a.label, 60 - 20, 80 + 15);
    close(a.mark[0], 30 + 8, 40 - 6); close(a.mark[1], 30 - 8, 40 + 6);
  });

  it('gives a door that touches the wall face a line of no length, with its mark and label', () => {
    const { top } = cornerDoor(), spans = { fromA: 0, fromB: 200, spanA: { from: 15, to: 15 }, spanB: { from: 95, to: 295 } };
    const [a] = openingDistanceLines(top, spans, 1, 10, 12);
    close(a.from, 15, 10); close(a.to, 15, 10); close(a.label, 15, 22);
    expect(a.distance).toBe(0);
  });

  it('draws nothing for a wall without length', () => {
    expect(openingDistanceLines(wall('dot', 5, 5, 5, 5), { fromA: 0, fromB: 0, spanA: { from: 0, to: 0 }, spanB: { from: 0, to: 0 } }, 0, 10, 12)).toEqual([]);
  });
});
