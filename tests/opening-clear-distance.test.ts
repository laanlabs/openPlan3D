import { describe, expect, it } from 'vitest';
import { openingBay, openingDistances, openingPositionForDistance, wallJunctions } from '$lib/utils/openingClearDistance';
import { wallStatedLength } from '$lib/utils/wallClearSpan';
import { rectangleWalls } from './fixtures/project';
import type { Wall } from '$lib/models/types';

// Door and window distances as a tape measure reads them: in Edge to edge mode "Distance from A/B"
// went from the opening's centre to the wall's end points, and a partition meeting the wall in a T
// was not seen at all.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, thickness = 15): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height: 250, color: '#eeeeee' });
const at = (host: Wall, centre: number, width: number) => ({ position: centre / Math.hypot(host.end.x - host.start.x, host.end.y - host.start.y), width });

/** A wall 5 m long that runs on past a room: a 30 cm wall at its start, a 10 cm partition meeting it
 * in a T at 3.08 m. Between their faces the room is 2.88 m clear (1.00 + 0.92 + 0.96, the reported
 * "2.90 m room"). */
function reportedRoom() {
  const host = wall('host', 0, 0, 500, 0);
  const walls = [host, wall('left', 0, 300, 0, 0, 30), wall('partition', 308, 0, 308, 300, 10), wall('right', 500, 0, 500, 300)];
  return { host, walls, door: at(host, 161, 92) };
}

describe('door and window distances in Edge to edge mode', () => {
  it('reads 1.00 m and 0.96 m for the 92 cm door of the reported room', () => {
    const { host, walls, door } = reportedRoom();
    const edge = openingDistances(host, door, walls, 'edge');
    expect(edge.clear).toBe(true);
    expect(edge.fromA).toBeCloseTo(100, 9);
    expect(edge.fromB).toBeCloseTo(96, 9);
    // Drawn from each edge of the door to the wall face it is measured to.
    expect(edge.spanA.from).toBeCloseTo(115, 9); expect(edge.spanA.to).toBeCloseTo(15, 9);
    expect(edge.spanB.from).toBeCloseTo(207, 9); expect(edge.spanB.to).toBeCloseTo(303, 9);
    // Centerline keeps the centre-to-end-point numbers, with the partition unseen.
    const centre = openingDistances(host, door, walls, 'centerline');
    expect(centre).toEqual({ clear: false, fromA: 500 * door.position, fromB: 500 * (1 - door.position),
      spanA: { from: 161, to: 0 }, spanB: { from: 161, to: 500 }, max: 500 });
    expect(centre.fromA).toBeCloseTo(161, 9);
    expect(centre.fromB).toBeCloseTo(339, 9);
  });

  it('stops at a T junction between the opening and the wall end, on either face of the wall', () => {
    const host = wall('host', 0, 0, 600, 0), door = at(host, 200, 80);
    const free = openingDistances(host, door, [host], 'edge');
    expect([free.fromA, free.fromB]).toEqual([160, 360]);
    for (const partition of [
      wall('below', 400, 0, 400, 300, 10),    // starts on the centre line, one face
      wall('above', 400, -300, 400, 0, 10),   // ends on the centre line, the other face
      wall('face', 400, 7.5, 400, 300, 10),   // stops at this wall's face, not its centre line
      wall('cross', 400, -200, 400, 200, 10), // crosses the wall
    ]) {
      const stated = openingDistances(host, door, [host, partition], 'edge');
      expect([stated.fromA, stated.fromB], partition.id).toEqual([160, 155]);
    }
    // A door beyond the partition measures back to its other face.
    const beyond = openingDistances(host, at(host, 500, 80), [host, wall('below', 400, 0, 400, 300, 10)], 'edge');
    expect([beyond.fromA, beyond.fromB]).toEqual([55, 60]);
  });

  it('takes the nearest meeting wall when the two faces of the wall differ', () => {
    const host = wall('host', 0, 0, 600, 0), door = at(host, 200, 80);
    const walls = [host, wall('far', 500, 0, 500, 300, 10), wall('near', 350, -300, 350, 0, 10), wall('before', 50, 0, 50, 300, 10)];
    const stated = openingDistances(host, door, walls, 'edge');
    expect([stated.fromA, stated.fromB]).toEqual([105, 105]);
    expect(wallJunctions(host, walls).map(j => [j.wallId, j.at])).toEqual([['before', 50], ['near', 350], ['far', 500]]);
  });

  it('measures past a neighbouring opening: only walls are obstacles', () => {
    const { host, walls } = reportedRoom();
    const door = at(host, 80, 60), window = at(host, 200, 100);
    const a = openingDistances(host, door, walls, 'edge'), b = openingDistances(host, window, walls, 'edge');
    expect([a.fromA, a.fromB]).toEqual([35, 193]);
    expect([b.fromA, b.fromB]).toEqual([135, 53]);
    // Both sit in the same 2.88 m bay; the partition separates them from an opening beyond it.
    for (const stated of [[a, 60], [b, 100]] as const) expect(stated[0].fromA + stated[1] + stated[0].fromB).toBeCloseTo(288, 9);
    const beyond = openingDistances(host, at(host, 400, 100), walls, 'edge');
    expect([beyond.fromA, beyond.fromB]).toEqual([37, 42.5]);
  });

  it('insets by half of the meeting wall\'s thickness: thick and thin walls differ', () => {
    const host = wall('host', 0, 0, 400, 0), door = at(host, 200, 100);
    const read = (corner: number, partition: number) => {
      const stated = openingDistances(host, door, [host, wall('corner', 0, 0, 0, 300, corner), wall('partition', 320, 0, 320, 300, partition)], 'edge');
      return [stated.fromA, stated.fromB];
    };
    expect(read(10, 10)).toEqual([145, 65]);
    expect(read(40, 10)).toEqual([130, 65]);
    expect(read(10, 30)).toEqual([145, 55]);
  });

  it('adds up to the wall\'s stated length when walls meet it only at its corners', () => {
    const walls = rectangleWalls();
    walls[1] = { ...walls[1], thickness: 30 };
    for (const host of walls) {
      const stated = openingDistances(host, { position: 0.4, width: 90 }, walls, 'edge');
      expect(stated.fromA + 90 + stated.fromB).toBeCloseTo(wallStatedLength(host, walls, 'edge'), 9);
    }
  });

  it('sees the wall this wall ends against, and ignores a wall that continues it', () => {
    // The host ends against the middle of a 20 cm wall: wallEdgeInsets gives no inset there (the open
    // point of #121), the opening distance stops at that wall's face.
    const host = wall('host', 0, 0, 400, 0), door = at(host, 200, 100);
    const stated = openingDistances(host, door, [host, wall('through', 400, -300, 400, 300, 20), wall('more', -300, 0, 0, 0)], 'edge');
    expect([stated.fromA, stated.fromB]).toEqual([150, 140]);
    expect(wallStatedLength(host, [host, wall('through', 400, -300, 400, 300, 20)], 'edge')).toBe(400);
    // A wall that passes near without touching is no obstacle.
    expect(wallJunctions(host, [host, wall('apart', 300, 40, 300, 300)])).toEqual([]);
  });

  it('never states a negative distance when a wall meets the opening itself', () => {
    const host = wall('host', 0, 0, 400, 0);
    const stated = openingDistances(host, at(host, 200, 100), [host, wall('into', 160, 0, 160, 300, 10)], 'edge');
    expect(stated.fromA).toBe(0);
    expect(stated.spanA).toEqual({ from: 150, to: 150 });
  });

  it('keeps the centre-to-end-point distances on a curved wall', () => {
    const { walls } = reportedRoom();
    const curved = { ...walls[0], curvePoint: { x: 250, y: -80 } }, door = { position: 0.3, width: 92 };
    const all = [curved, ...walls.slice(1)];
    expect(openingDistances(curved, door, all, 'edge')).toEqual(openingDistances(curved, door, all, 'centerline'));
    expect(openingDistances(curved, door, all, 'edge').clear).toBe(false);
    expect(openingPositionForDistance(curved, door, all, 'edge', 'A', 100)).toBe(openingPositionForDistance(curved, door, all, 'centerline', 'A', 100));
    expect(wallJunctions(curved, all)).toEqual([]);
  });
});

describe('typing a door or window distance', () => {
  it('makes the clear distance exactly what was typed, from either side', () => {
    const { host, walls, door } = reportedRoom();
    for (const [side, typed] of [['A', 100], ['A', 0], ['A', 37.5], ['B', 100], ['B', 12.25]] as const) {
      const position = openingPositionForDistance(host, door, walls, 'edge', side, typed)!;
      const stated = openingDistances(host, { ...door, position }, walls, 'edge');
      expect(side === 'A' ? stated.fromA : stated.fromB, `${side} ${typed}`).toBeCloseTo(typed, 9);
      expect(stated.fromA + stated.fromB).toBeCloseTo(196, 9);
    }
    expect(openingPositionForDistance(host, door, walls, 'edge', 'B', 100)! * 500).toBeCloseTo(157, 9);
  });

  it('holds the opening between the walls it is between', () => {
    const { host, walls, door } = reportedRoom();
    expect(openingDistances(host, door, walls, 'edge').max).toBeCloseTo(196, 9);
    const position = openingPositionForDistance(host, door, walls, 'edge', 'A', 9999)!;
    const stated = openingDistances(host, { ...door, position }, walls, 'edge');
    expect(stated.fromA).toBeCloseTo(196, 9);
    expect(stated.fromB).toBeCloseTo(0, 9);
    expect(openingBay(host, walls, position * 500)).toEqual({ from: 15, to: 303 });
    expect(openingPositionForDistance(host, door, walls, 'edge', 'A', -5)! * 500).toBeCloseTo(61, 9);
  });

  it('is the old centre distance in Centerline mode', () => {
    const { host, walls, door } = reportedRoom();
    expect(openingPositionForDistance(host, door, walls, 'centerline', 'A', 127)).toBe(127 / 500);
    expect(openingPositionForDistance(host, door, walls, 'centerline', 'B', 199)).toBe(1 - 199 / 500);
    expect(openingPositionForDistance({ ...host, end: host.start }, door, walls, 'edge', 'A', 10)).toBeNull();
  });
});
