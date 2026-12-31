import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRoomPlan, isRoomPlanJson } from '$lib/utils/roomplanValidation';
import { createProjectFromRoomPlan } from '$lib/utils/roomplanImport';

// The Android ARCore MVP writes this file from RoomPlanBuilder (android/). Its own unit test
// compares that builder's output with this fixture; here the web side proves the same file is
// accepted as one editable room. Keep the two sides in step when the format changes.
describe('Android ARCore room handoff', () => {
  const data = JSON.parse(readFileSync('tests/fixtures/android-room-handoff.json', 'utf8'));
  const project = createProjectFromRoomPlan(data, 'Android scan');
  const floor = project.floors[0];

  it('is a prepared RoomPlan file the web validates before opening', () => {
    expect(isRoomPlanJson(data)).toBe(true);
    expect(() => validateRoomPlan(data)).not.toThrow();
    expect(data.walls).toHaveLength(4);
  });

  it('becomes four 6 m x 4 m walls with one named room', () => {
    expect(floor.walls).toHaveLength(4);
    expect(floor.walls.map(wall => Math.round(Math.hypot(wall.end.x - wall.start.x, wall.end.y - wall.start.y)))).toEqual([600, 400, 600, 400]);
    for (const wall of floor.walls) {
      expect(wall.thickness).toBeCloseTo(15);
      expect(wall.height).toBeCloseTo(250);
    }
    expect(floor.rooms).toHaveLength(1);
    expect(floor.rooms[0].name).toBe('QA Room');
    expect(floor.rooms[0].walls).toHaveLength(4);
    expect(floor.rooms[0].area).toBeCloseTo(24);
    expect(floor.name).toBe('Ground Floor');
  });
});
