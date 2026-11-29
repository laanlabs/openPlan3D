import { describe, expect, it } from 'vitest';
import { DEFAULT_STAIR_RISE, MAX_STAIR_HEIGHT, MIN_STAIR_HEIGHT, customStairHeight, stairReachesFloor, stairRise, stairRises, stairSpan } from '$lib/utils/stairLevels';
import { sceneSignature } from '$lib/utils/sceneSignature';
import { readProject } from '$lib/utils/projectValidation';
import { applyNativeEdits, nativeToWeb, webToNative } from '$lib/utils/projectPackageBridge';
import { createDefaultFloor, createDefaultProject } from '$lib/stores/project';
import { roomProject } from './fixtures/project';
import type { Stair } from '$lib/models/types';

// Issue #163: a stair can have its own height instead of the floor-to-floor distance.
const stair = (direction: Stair['direction'], height?: number): Stair => ({ id: `s-${direction}`, position: { x: 0, y: 0 }, rotation: 0,
  width: 100, depth: 300, riserCount: 14, direction, stairType: 'straight', ...(height === undefined ? {} : { height }) });

function floors(...elevations: number[]) {
  return elevations.map((elevation, level) => Object.assign(createDefaultFloor(level), { elevation }));
}

describe('custom stair height', () => {
  const plan = floors(-280, 0, 315), rises = stairRises(plan, plan[1].id);

  it('is automatic when unset: the distance to the floor the stair leads to', () => {
    expect(stairRise(stair('up'), rises)).toBe(315);
    expect(stairRise(stair('down'), rises)).toBe(280);
    expect(stairRise({ direction: 'up', height: undefined }, rises)).toBe(315);
  });

  it('replaces the automatic rise, whether shorter or taller than the gap', () => {
    expect(stairRise(stair('up', 150), rises)).toBe(150);
    expect(stairRise(stair('up', 400), rises)).toBe(400);
    expect(stairRise(stair('down', 90.5), rises)).toBe(90.5);
  });

  it('keeps the stair on its own floor: up starts there, down ends there', () => {
    expect(stairSpan(stair('up', 150), rises)).toEqual({ base: 0, rise: 150 });
    expect(stairSpan(stair('up', 400), rises)).toEqual({ base: 0, rise: 400 });
    expect(stairSpan(stair('down', 150), rises)).toEqual({ base: -150, rise: 150 });
    expect(stairSpan(stair('down', 400), rises)).toEqual({ base: -400, rise: 400 });
  });

  it('ignores heights it cannot use, as an older file or a bad edit might hold', () => {
    for (const height of [0, -50, NaN, Infinity, MIN_STAIR_HEIGHT - 0.01, MAX_STAIR_HEIGHT + 0.01, null, '200']) {
      const odd = { ...stair('up'), height } as unknown as Stair;
      expect(customStairHeight(odd)).toBeUndefined();
      expect(stairSpan(odd, rises)).toEqual({ base: 0, rise: 315 });
    }
    expect(customStairHeight(stair('up', MIN_STAIR_HEIGHT))).toBe(MIN_STAIR_HEIGHT);
    expect(customStairHeight(stair('up', MAX_STAIR_HEIGHT))).toBe(MAX_STAIR_HEIGHT);
  });

  it('knows whether there is a floor for the automatic rise to reach', () => {
    expect(stairReachesFloor(plan, plan[1].id, 'up')).toBe(true);
    expect(stairReachesFloor(plan, plan[1].id, 'down')).toBe(true);
    expect(stairReachesFloor(plan, plan[2].id, 'up')).toBe(false);
    expect(stairReachesFloor(plan, plan[0].id, 'down')).toBe(false);
    expect(stairReachesFloor(plan, 'missing', 'up')).toBe(false);
    const flat = floors(0, 0);
    expect(stairReachesFloor(flat, flat[0].id, 'up')).toBe(false);
    expect(stairRise(stair('up'), stairRises(flat, flat[0].id))).toBe(DEFAULT_STAIR_RISE);
  });

  it('rebuilds the 3D view when the height changes, also for the stairwell seen from the floor above', () => {
    const project = createDefaultProject();
    project.floors = floors(0, 300);
    const [ground, upper] = project.floors;
    ground.stairs.push(stair('up'));
    upper.rooms.push({ id: 'well', name: 'Stairwell', walls: [], floorTexture: 'oak', area: 0, floorOpening: true } as never);
    const own = () => sceneSignature(project, ground, false, 'metric');
    const above = () => sceneSignature(project, upper, false, 'metric');
    const before = [own(), above()];
    ground.stairs[0].height = 220;
    expect(own()).not.toBe(before[0]);
    expect(above()).not.toBe(before[1]);
    delete ground.stairs[0].height;
    expect([own(), above()]).toEqual(before);
  });
});

describe('stair fields in a project file', () => {
  const project = () => {
    const p: any = roomProject();
    p.floors[0].stairs = [{ id: 'stair', position: { x: 50, y: 75 }, rotation: 90, width: 100, depth: 300, riserCount: 14, direction: 'up', stairType: 'l-shaped' }];
    return p;
  };

  it('opens an older file without adding either field', () => {
    const read = readProject(project()).floors[0].stairs[0];
    expect(read).not.toHaveProperty('height');
    expect(read).not.toHaveProperty('flipped');
  });

  it('keeps a height and a flip exactly', () => {
    const p = project();
    Object.assign(p.floors[0].stairs[0], { height: 287.5, flipped: true });
    expect(readProject(p).floors[0].stairs[0]).toMatchObject({ height: 287.5, flipped: true });
    Object.assign(p.floors[0].stairs[0], { height: MIN_STAIR_HEIGHT, flipped: false });
    expect(readProject(p).floors[0].stairs[0]).toMatchObject({ height: MIN_STAIR_HEIGHT, flipped: false });
    p.floors[0].stairs[0].height = MAX_STAIR_HEIGHT;
    expect(readProject(p).floors[0].stairs[0].height).toBe(MAX_STAIR_HEIGHT);
  });

  it.each([
    ['a height below the minimum', { height: MIN_STAIR_HEIGHT - 1 }, 'stairs[0].height'],
    ['a zero height', { height: 0 }, 'stairs[0].height'],
    ['a height above the maximum', { height: MAX_STAIR_HEIGHT + 1 }, 'stairs[0].height'],
    ['a text height', { height: '260' }, 'stairs[0].height'],
    ['a null height', { height: null }, 'stairs[0].height'],
    ['a text flip', { flipped: 'yes' }, 'stairs[0].flipped'],
    ['a numeric flip', { flipped: 1 }, 'stairs[0].flipped'],
  ])('rejects %s', (_name, fields, path) => {
    const p = project();
    Object.assign(p.floors[0].stairs[0], fields);
    expect(() => readProject(p)).toThrow(path);
  });

  it('survives a trip through the iPhone app, which does not know building stairs', () => {
    const source = project();
    Object.assign(source.floors[0].stairs[0], { height: 287.5, flipped: true });
    const { plan, mapping } = webToNative(source, undefined);
    // Building stairs are not in the native plan at all; they wait in the package's web copy.
    expect(JSON.stringify(plan)).not.toContain('287.5');
    const before = nativeToWeb(plan, mapping, source.name);
    const edited = structuredClone(plan);
    edited.walls[0].thickness = 0.3;
    edited.levels[0].name = 'Renamed on the phone';
    const merged = applyNativeEdits(source, before, nativeToWeb(edited, mapping, source.name));
    expect(merged.floors[0].name).toBe('Renamed on the phone');
    expect(merged.floors[0].walls[0].thickness).toBe(30);
    expect(merged.floors[0].stairs).toEqual(source.floors[0].stairs);
  });
});
