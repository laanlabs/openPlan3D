// Synthetic RoomPlan captures in the CapturedRoom shape the importer reads: a wall is a length in
// metres and a column-major transform whose local X axis is the wall's direction on the ground plane.

export type Cm = [number, number];

/** A raw capture wall from `start` to `end`, both in plan centimetres. */
export function scannedWall(identifier: string, start: Cm, end: Cm) {
  const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
  const c = dx / length, s = dy / length;
  return {
    identifier, category: { wall: {} }, parentIdentifier: null, story: 0, dimensions: [length / 100, 2.5, 0],
    transform: [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, (start[0] + end[0]) / 200, 1.25, (start[1] + end[1]) / 200, 1],
  };
}

export const scannedCapture = (walls: object[], extra: object = {}) =>
  ({ version: 2, story: 0, walls, doors: [], windows: [], openings: [], objects: [], sections: [], ...extra });

/**
 * A closed room from its first corner, the heading of its first wall and the interior angle at each
 * following corner (degrees), with the wall lengths in centimetres; the last two lengths are solved
 * so the room closes. `gaps[i]` is how far wall i stops short of both its corners (negative: it
 * overshoots), which is how a scan leaves corners open without changing any wall's direction.
 */
export function scannedRoom(heading: number, corners: number[], lengths: number[], gaps: number[] = []) {
  const headings = [heading];
  for (const corner of corners.slice(0, -1)) headings.push(headings[headings.length - 1] + 180 - corner);
  const unit = headings.map(h => [Math.cos(h * Math.PI / 180), Math.sin(h * Math.PI / 180)]);
  const n = unit.length;
  let rx = 0, ry = 0;
  lengths.forEach((length, i) => { rx -= length * unit[i][0]; ry -= length * unit[i][1]; });
  const [a, b] = [unit[n - 2], unit[n - 1]], det = a[0] * b[1] - a[1] * b[0];
  const all = [...lengths, (rx * b[1] - ry * b[0]) / det, (a[0] * ry - a[1] * rx) / det];
  const points: Cm[] = [[0, 0]];
  all.forEach((length, i) => points.push([points[i][0] + length * unit[i][0], points[i][1] + length * unit[i][1]]));
  const walls = all.map((_, i) => {
    const gap = gaps[i] ?? 0;
    return scannedWall(`w${i}`,
      [points[i][0] + gap * unit[i][0], points[i][1] + gap * unit[i][1]],
      [points[i + 1][0] - gap * unit[i][0], points[i + 1][1] - gap * unit[i][1]]);
  });
  return { walls, corners: points.slice(0, n), lengths: all };
}
