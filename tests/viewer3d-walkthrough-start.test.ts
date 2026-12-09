import { expect, it } from 'vitest';
import { walkthroughStart } from '$lib/utils/viewer3d/walkthroughStart';
import { rectangleWalls } from './fixtures/project';

it('starts in the middle of the largest room, at eye height', () => {
  const small = rectangleWalls('a'), large = rectangleWalls('b', 1000).map(wall => ({
    ...wall, start: { x: wall.start.x, y: wall.start.y * 3 }, end: { x: wall.end.x, y: wall.end.y * 3 },
  }));
  expect(walkthroughStart({ walls: small }, 160)).toEqual({ x: 200, y: 160, z: 150 });
  expect(walkthroughStart({ walls: [...small, ...large] }, 175)).toEqual({ x: 1200, y: 175, z: 450 });
});

it('starts in the middle of the walls when they enclose no room, and at the origin on an empty floor', () => {
  const open = rectangleWalls().slice(0, 2); // an L: no room
  expect(walkthroughStart({ walls: open }, 160)).toEqual({ x: 200, y: 160, z: 150 });
  expect(walkthroughStart({ walls: [] }, 160)).toEqual({ x: 0, y: 160, z: 0 });
});
