import { describe, expect, it } from 'vitest';
import type { Floor, Point, Wall } from '$lib/models/types';
import { floorElementCount, openingPlace, placeOf, placeText, pointPlace, roomLocator, wallPlace, whereNames, type PlaceWords } from '$lib/utils/elementPlaces';
import { indexFloor, selectionMessage } from '$lib/utils/planAnnouncements';

// Issue #174, point 4: the Element List names an element by what it is and where it is.

const wall = (id: string, x1: number, y1: number, x2: number, y2: number, extra: Partial<Wall> = {}): Wall =>
  ({ id, start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness: 20, height: 280, color: '#444', ...extra });
const box = (x1: number, y1: number, x2: number, y2: number): Point[] => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];

// Kitchen (left) and Hall (right) share the wall "mid"; a Pantry stands inside the Kitchen.
const rooms = [{ id: 'k', name: 'Kitchen' }, { id: 'h', name: 'Hall' }, { id: 'p', name: 'Pantry' }, { id: 'blank', name: '  ' }, { id: 'lost', name: 'No outline' }];
const polygons = new Map([['k', box(0, 0, 400, 300)], ['h', box(400, 0, 700, 300)], ['p', box(20, 20, 120, 120)], ['blank', box(1000, 0, 1200, 200)]]);
const locate = roomLocator(rooms, polygons);
const mid = wall('mid', 400, 0, 400, 300), left = wall('left', 0, 0, 0, 300), far = wall('far', 2000, 0, 2400, 0);

const words: PlaceWords = { where: (item, place) => `${item}, ${place}`, between: (a, b) => `${a} – ${b}`, outside: 'outside', numbered: (item, number) => `${item} ${number}` };

describe('which room', () => {
  it('finds the room of a point, the innermost of nested rooms, and none outside', () => {
    expect(locate({ x: 300, y: 150 })).toBe('Kitchen');
    expect(locate({ x: 500, y: 150 })).toBe('Hall');
    expect(locate({ x: 50, y: 50 })).toBe('Pantry');
    expect(locate({ x: -50, y: 50 })).toBeNull();
  });

  it('leaves out a room without a name or without an outline', () => {
    expect(locate({ x: 1100, y: 100 })).toBeNull();
    expect(roomLocator([{ id: 'lost', name: 'No outline' }], new Map())({ x: 0, y: 0 })).toBeNull();
  });

  it('gives a wall the rooms on its two sides', () => {
    expect(wallPlace(mid, locate)).toEqual({ rooms: ['Kitchen', 'Hall'], outside: false });
    expect(wallPlace(left, locate)).toEqual({ rooms: ['Kitchen'], outside: true });
    expect(wallPlace(wall('inner', 200, 100, 200, 200), locate)).toEqual({ rooms: ['Kitchen'], outside: false });
    expect(wallPlace(far, locate)).toBeNull();
  });

  it('samples a door where it is on its wall, also on a curved wall', () => {
    // One long wall along the top of both rooms: the position decides the room.
    const top = wall('top', 0, 0, 700, 0);
    expect(openingPlace({ wallId: 'top', position: 0.2 }, top, locate)?.rooms).toEqual(['Kitchen']);
    expect(openingPlace({ wallId: 'top', position: 0.9 }, top, locate)?.rooms).toEqual(['Hall']);
    const curved = wall('curved', 400, 0, 400, 300, { curvePoint: { x: 420, y: 150 } });
    expect(openingPlace({ wallId: 'curved', position: 0.5 }, curved, locate)).toEqual({ rooms: ['Kitchen', 'Hall'], outside: false });
    expect(openingPlace({ wallId: 'gone', position: 0.5 }, undefined, locate)).toBeNull();
    expect(openingPlace({ wallId: 'mid', position: Number.NaN }, mid, locate)?.rooms).toEqual(['Kitchen', 'Hall']);
  });

  it('gives furniture the room it stands in', () => {
    expect(pointPlace({ x: 600, y: 100 }, locate)).toEqual({ rooms: ['Hall'], outside: false });
    expect(pointPlace({ x: 900, y: 100 }, locate)).toBeNull();
    expect(pointPlace(undefined, locate)).toBeNull();
  });

  it('finds any element of a floor by id', () => {
    const floor = { walls: [mid, left], doors: [{ id: 'd', wallId: 'left', position: 0.5 }], windows: [{ id: 'w', wallId: 'mid', position: 0.5 }],
      furniture: [{ id: 'sofa', position: { x: 600, y: 100 } }], stairs: [{ id: 's', position: { x: 50, y: 50 } }], columns: [], entourage: [{ id: 'tree', position: { x: -500, y: 0 } }] } as unknown as Floor;
    expect(placeOf('mid', floor, locate)?.rooms).toEqual(['Kitchen', 'Hall']);
    expect(placeOf('d', floor, locate)).toEqual({ rooms: ['Kitchen'], outside: true });
    expect(placeOf('w', floor, locate)?.rooms).toEqual(['Kitchen', 'Hall']);
    expect(placeOf('sofa', floor, locate)?.rooms).toEqual(['Hall']);
    expect(placeOf('s', floor, locate)?.rooms).toEqual(['Pantry']);
    expect(placeOf('tree', floor, locate)).toBeNull();
    expect(placeOf('nothing', floor, locate)).toBeNull();
  });
});

describe('names', () => {
  it('words a place; only a door names the outside', () => {
    expect(placeText({ rooms: ['Kitchen', 'Hall'], outside: false }, words)).toBe('Kitchen – Hall');
    expect(placeText({ rooms: ['Kitchen'], outside: true }, words, true)).toBe('Kitchen – outside');
    expect(placeText({ rooms: ['Bedroom'], outside: true }, words)).toBe('Bedroom');
    expect(placeText({ rooms: ['Kitchen'], outside: false }, words, true)).toBe('Kitchen');
    expect(placeText(null, words)).toBeNull();
    expect(placeText({ rooms: [], outside: false }, words)).toBeNull();
  });

  it('names by what and where, numbers look-alikes and keeps the old name without a room', () => {
    expect(whereNames([
      { id: '1', item: 'Door', place: 'Kitchen – Hall', fallback: 'single door 1' },
      { id: '2', item: 'Chair', place: 'Kitchen', fallback: 'Chair' },
      { id: '3', item: 'Door', place: null, fallback: 'single door 3' },
      { id: '4', item: 'Chair', place: 'Kitchen', fallback: 'Chair' },
      { id: '5', item: 'Chair', place: 'Hall', fallback: 'Chair' },
    ], words)).toEqual(['Door, Kitchen – Hall', 'Chair 1, Kitchen', 'single door 3', 'Chair 2, Kitchen', 'Chair, Hall']);
  });

  it('names a few hundred elements quickly', () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, name: `Room ${i + 1}` }));
    const shapes = new Map(many.map((room, i) => [room.id, box(i * 400, 0, i * 400 + 400, 300)]));
    const find = roomLocator(many, shapes);
    const started = performance.now();
    const rows = Array.from({ length: 2000 }, (_, i) => ({ id: `f${i}`, item: 'Chair', place: placeText(pointPlace({ x: (i * 37) % 16000, y: 150 }, find), words), fallback: 'Chair' }));
    expect(whereNames(rows, words)).toHaveLength(2000);
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('counts what the Element List lists', () => {
    expect(floorElementCount(null)).toBe(0);
    expect(floorElementCount({ walls: [mid, left], doors: [{}], windows: [], furniture: [{}, {}], stairs: [{}], columns: [], guides: [{}], measurements: [], annotations: [{}], textAnnotations: [{}], rooms: [{}, {}] } as unknown as Floor)).toBe(9);
    expect(floorElementCount({ walls: [], doors: [], windows: [], furniture: [], entourage: [{}] } as unknown as Floor)).toBe(1);
  });
});

describe('the announcer uses the same names', () => {
  const floor = { id: 'f', walls: [mid, left], doors: [{ id: 'd', wallId: 'mid', position: 0.5 }, { id: 'front', wallId: 'left', position: 0.5 }], windows: [{ id: 'w', wallId: 'left', position: 0.8 }],
    furniture: [], stairs: [], columns: [], guides: [], measurements: [], annotations: [], textAnnotations: [], rooms: [] } as unknown as Floor;
  const index = indexFloor(floor);
  const say = (id: string, withRooms = true) => selectionMessage({ id, ids: new Set(), roomId: null }, index, floor, [],
    { language: 'en', units: 'metric', wallMeasureMode: 'centerline', locate: withRooms ? locate : undefined });

  it('adds the place to a selected element when rooms are known', () => {
    expect(say('d')).toBe('Door, Kitchen – Hall selected');
    expect(say('front')).toBe('Door, Kitchen – outside selected');
    expect(say('w')).toBe('Window, Kitchen selected');
    expect(say('mid')).toBe('Wall 3 m, Kitchen – Hall selected');
    expect(say('d', false)).toBe('Door selected');
  });
});
