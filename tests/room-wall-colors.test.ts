import { describe, expect, it } from 'vitest';
import { faceRuns, roomLocator, roomWallColor, roomWallPainter, wallFaceStretches, wallSideRooms } from '$lib/utils/roomWallColors';
import type { Floor, Room, Wall } from '$lib/models/types';
import type { WallSegment } from '$lib/utils/wallProfiles';
import { rectangleWalls } from './fixtures/project';

// A room's wall colour (Room.wallColor) paints, in 3D, the wall faces that look into the room. These tests
// cover which room each side of a wall faces. A wall's front is the side its normal (−dy, dx) points to.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, over: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 15, height: 250, color: '#444444', ...over });
const room = (id: string, walls: string[], wallColor?: string): Room => ({ id, name: id, walls, floorTexture: 'light-oak', area: 0, ...(wallColor ? { wallColor } : {}) });
const outline = (id: string, polygon: [number, number][], wallColor?: string) => ({ room: { id, wallColor }, polygon: polygon.map(([x, y]) => ({ x, y })) });

/** Two rooms side by side, 400 × 300 each: one outer rectangle and a partition `p` down the middle. */
function twoRooms(left?: string, right?: string): Pick<Floor, 'walls' | 'rooms'> {
  return {
    walls: [wall('top', 0, 0, 800, 0), wall('right', 800, 0, 800, 300), wall('bottom', 800, 300, 0, 300), wall('left', 0, 300, 0, 0), wall('p', 400, 0, 400, 300)],
    rooms: [room('L', ['top', 'p', 'bottom', 'left'], left), room('R', ['top', 'right', 'bottom', 'p'], right)],
  };
}
const leftOutline = outline('L', [[0, 0], [400, 0], [400, 300], [0, 300]], '#aa0000');
const rightOutline = outline('R', [[400, 0], [800, 0], [800, 300], [400, 300]], '#0000aa');

describe('a room wall colour', () => {
  it('is a hex colour; anything else counts as none', () => {
    expect(roomWallColor({ wallColor: '#D4E2D4' })).toBe('#D4E2D4');
    expect(roomWallColor({ wallColor: '#abc' })).toBe('#abc');
    for (const value of ['', 'red', '#12', '#12345', 'rgb(1,2,3)', '#gggggg', 12 as unknown as string, undefined]) expect(roomWallColor({ wallColor: value })).toBeUndefined();
    expect(roomWallColor(null)).toBeUndefined();
  });
});

describe('which room each side of a wall faces', () => {
  const roomAt = roomLocator([leftOutline, rightOutline]);
  const id = (found: { id: string } | null) => found?.id ?? null;

  it('finds the room on the front of a wall and nothing outside it', () => {
    // Drawn left to right along the top of the rooms, the front (normal pointing down the plan) looks into them.
    const sides = wallSideRooms({ x: 0, y: 0 }, { x: 400, y: 0 }, 15, roomAt);
    expect([id(sides.front), id(sides.back)]).toEqual(['L', null]);
  });

  it('finds the room on the back when the wall is drawn the other way', () => {
    const sides = wallSideRooms({ x: 400, y: 0 }, { x: 0, y: 0 }, 15, roomAt);
    expect([id(sides.front), id(sides.back)]).toEqual([null, 'L']);
  });

  it('finds a different room on each side of a wall between two rooms', () => {
    const sides = wallSideRooms({ x: 400, y: 0 }, { x: 400, y: 300 }, 15, roomAt);
    expect([id(sides.front), id(sides.back)]).toEqual(['L', 'R']);
    const reversed = wallSideRooms({ x: 400, y: 300 }, { x: 400, y: 0 }, 15, roomAt);
    expect([id(reversed.front), id(reversed.back)]).toEqual(['R', 'L']);
  });

  it('looks beyond the face, so a thick wall still finds the room and a slanted wall its own two sides', () => {
    expect(id(wallSideRooms({ x: 0, y: 0 }, { x: 400, y: 0 }, 60, roomAt).front)).toBe('L');
    // A diagonal across the left room has that room on both sides.
    const diagonal = wallSideRooms({ x: 20, y: 20 }, { x: 380, y: 280 }, 15, roomAt);
    expect([id(diagonal.front), id(diagonal.back)]).toEqual(['L', 'L']);
    // A point-like wall faces nothing.
    expect(wallSideRooms({ x: 5, y: 5 }, { x: 5, y: 5 }, 15, roomAt)).toEqual({ front: null, back: null });
  });

  it('takes the inner room for a wall of a room that stands inside another', () => {
    const outer = outline('outer', [[0, 0], [800, 0], [800, 600], [0, 600]], '#111111');
    const inner = outline('inner', [[300, 200], [500, 200], [500, 400], [300, 400]], '#222222');
    const nested = roomLocator([outer, inner]);
    const sides = wallSideRooms({ x: 300, y: 200 }, { x: 500, y: 200 }, 15, nested);
    expect([id(sides.front), id(sides.back)]).toEqual(['inner', 'outer']);
    expect(id(nested({ x: 50, y: 50 }))).toBe('outer');
    expect(nested({ x: -50, y: 50 })).toBeNull();
  });
});

describe('the stretches of a wall', () => {
  const outlines = [leftOutline, rightOutline];

  it('gives a wall along two rooms one stretch per room, cut where the partition joins', () => {
    expect(wallFaceStretches({ x: 0, y: 0 }, { x: 800, y: 0 }, 15, outlines)).toEqual([
      { from: 0, to: 400, front: '#aa0000', back: undefined },
      { from: 400, to: 800, front: '#0000aa', back: undefined },
    ]);
  });

  it('gives the wall between two rooms both colours along its whole length', () => {
    expect(wallFaceStretches({ x: 400, y: 0 }, { x: 400, y: 300 }, 15, outlines)).toEqual([{ from: 0, to: 300, front: '#aa0000', back: '#0000aa' }]);
  });

  it('keeps one stretch where the colour does not change, and none coloured where no room has one', () => {
    const same = [leftOutline, { ...rightOutline, room: { id: 'R', wallColor: '#aa0000' } }];
    expect(wallFaceStretches({ x: 0, y: 0 }, { x: 800, y: 0 }, 15, same)).toEqual([{ from: 0, to: 800, front: '#aa0000', back: undefined }]);
    const plain = [outline('L', [[0, 0], [400, 0], [400, 300], [0, 300]]), outline('R', [[400, 0], [800, 0], [800, 300], [400, 300]])];
    expect(wallFaceStretches({ x: 0, y: 0 }, { x: 800, y: 0 }, 15, plain)).toEqual([{ from: 0, to: 800, front: undefined, back: undefined }]);
    // Only one of the two rooms has a colour: its stretch is painted, the other is not.
    const one = [leftOutline, plain[1]];
    expect(wallFaceStretches({ x: 0, y: 0 }, { x: 800, y: 0 }, 15, one)).toEqual([
      { from: 0, to: 400, front: '#aa0000', back: undefined }, { from: 400, to: 800, front: undefined, back: undefined },
    ]);
  });

  it('ignores outline corners at the wall ends and beside the wall', () => {
    // The left room's wall alone: its own corners are its ends, and the right room's corners lie beyond it.
    expect(wallFaceStretches({ x: 0, y: 300 }, { x: 0, y: 0 }, 15, outlines)).toEqual([{ from: 0, to: 300, front: '#aa0000', back: undefined }]);
    expect(wallFaceStretches({ x: 3, y: 3 }, { x: 3, y: 3 }, 15, outlines)).toEqual([]);
  });
});

describe('the painter of a floor', () => {
  it('is null while no room has a wall colour, so nothing is looked up', () => {
    expect(roomWallPainter(twoRooms())).toBeNull();
    expect(roomWallPainter({ walls: rectangleWalls(), rooms: [] })).toBeNull();
    expect(roomWallPainter({ ...twoRooms(), rooms: [room('L', ['top', 'p', 'bottom', 'left'], 'red')] })).toBeNull();
  });

  it('is null when the coloured room is no longer enclosed', () => {
    const floor = twoRooms('#aa0000');
    floor.walls = floor.walls.filter(w => w.id !== 'left' && w.id !== 'p');
    expect(roomWallPainter(floor)).toBeNull();
  });

  it('reads the colour from the stored room that matches the detected one', () => {
    const paint = roomWallPainter(twoRooms('#aa0000', '#0000aa'))!;
    const stretches = (id: string) => { const w = twoRooms().walls.find(w => w.id === id)!; return paint(w.start, w.end, w.thickness); };
    expect(stretches('top')).toEqual([{ from: 0, to: 400, front: '#aa0000', back: undefined }, { from: 400, to: 800, front: '#0000aa', back: undefined }]);
    expect(stretches('p')).toEqual([{ from: 0, to: 300, front: '#aa0000', back: '#0000aa' }]);
    expect(stretches('right')).toEqual([{ from: 0, to: 300, front: '#0000aa', back: undefined }]);
    // The bottom wall runs right to left: the right room comes first along it.
    expect(stretches('bottom')).toEqual([{ from: 0, to: 400, front: '#0000aa', back: undefined }, { from: 400, to: 800, front: '#aa0000', back: undefined }]);
  });
});

describe('dividing the faces of a wall piece at the stretches', () => {
  const piece = (from: number, to: number): Pick<WallSegment, 'width' | 'offsetX'> => ({ width: to - from, offsetX: (from + to) / 2 });
  const two = [{ from: 0, to: 400, front: '#aa0000' }, { from: 400, to: 800, front: '#0000aa' }];

  it('leaves a piece whole for a wall with one stretch or none', () => {
    expect(faceRuns(piece(0, 300), [])).toEqual({ cuts: [], runs: [undefined] });
    expect(faceRuns(piece(390, 800), [two[0]])).toEqual({ cuts: [], runs: [two[0]] });
  });

  it('divides a piece that spans two stretches where they meet, measured from the middle of the piece', () => {
    expect(faceRuns(piece(0, 800), two)).toEqual({ cuts: [0], runs: two });
    expect(faceRuns(piece(350, 800), two)).toEqual({ cuts: [-175], runs: two });
    // Three stretches: two cuts, in order.
    const three = [{ from: 0, to: 200 }, { from: 200, to: 600, back: '#00aa00' }, { from: 600, to: 800 }];
    expect(faceRuns(piece(0, 800), three)).toEqual({ cuts: [-200, 200], runs: three });
    expect(faceRuns(piece(100, 500), three)).toEqual({ cuts: [-100], runs: three.slice(0, 2) });
  });

  it('gives a piece that lies in one stretch that stretch and no cut, also when a boundary falls on its edge', () => {
    expect(faceRuns(piece(0, 300), two)).toEqual({ cuts: [], runs: [two[0]] });
    expect(faceRuns(piece(0, 400), two)).toEqual({ cuts: [], runs: [two[0]] });
    expect(faceRuns(piece(400, 800), two)).toEqual({ cuts: [], runs: [two[1]] });
    expect(faceRuns(piece(399.995, 800), two)).toEqual({ cuts: [], runs: [two[1]] });
  });
});
