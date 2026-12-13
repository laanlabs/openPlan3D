import type { Stair } from '$lib/models/types';

// A quarter-turn stair with winders: a straight run, steps that turn 90° in the corner without a landing,
// and a second straight run. Everything here is in the stair's own plan coordinates, unflipped: the corner
// square is centred on the origin, the first run lies below it (+y) and climbs towards -y, and the second
// run leaves to the right (+x). A flipped stair is this mirrored left to right, as for the other types.

export const MIN_WINDERS = 2, MAX_WINDERS = 6, DEFAULT_WINDERS = 3;

type P = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };
interface Run { start: P; dir: P; width: number; length: number; risers: number; firstRiser: number }

/** One winder: its tread outline, the riser line at its lower edge (inner end first), and which step it is
 *  (its top is `atRiser + 1` risers up). */
export interface WinderTread { polygon: P[]; riser: [P, P]; atRiser: number }

export interface WinderLayout {
  /** The straight runs, first and second. A run with no steps is left out. */
  runs: Run[];
  winders: WinderTread[];
  /** The lines between winders, and the two that part them from the runs: `winders.length + 1` of them. */
  lines: [P, P][];
  /** The newel post in the inner corner, which the winders turn around: their narrow ends lie on its sides,
   *  so each keeps a short tread there. */
  post: Rect;
  /** The corner square the winders fill. */
  corner: Rect;
  /** The walking line, from the foot to the head: up the first run, round the corner, along the second. */
  walk: { start: P; arcCentre: P; arcRadius: number; arcFrom: P; arcTo: P; end: P };
  regions: Rect[];
  outline: P[];
}

/** The winders the stair is set to have: 2 to 6, and 3 when the file says nothing. */
export function winderSetting(stair: Pick<Stair, 'winders'>): number {
  const value = stair.winders;
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(MAX_WINDERS, Math.max(MIN_WINDERS, Math.round(value))) : DEFAULT_WINDERS;
}

/** How the stair's risers are shared out: the winders it can have (a step is kept for each straight run
 *  where the stair has enough), and the steps of the two runs. They always add up to `riserCount`. */
export function winderSteps(stair: Pick<Stair, 'riserCount' | 'winders'>): { first: number; winders: number; second: number } {
  const n = Math.max(1, Math.floor(stair.riserCount));
  const winders = Math.min(n, Math.max(1, Math.min(winderSetting(stair), n - 2)));
  const first = Math.ceil((n - winders) / 2);
  return { first, winders, second: n - winders - first };
}

/** Length of each straight run: what the depth leaves beside the corner square, shared equally. */
export function winderRunLength(stair: Pick<Stair, 'width' | 'depth'>): number {
  return Math.max((stair.depth - stair.width) / 2, stair.width * 0.1);
}

export function winderLayout(stair: Pick<Stair, 'width' | 'depth' | 'riserCount' | 'winders'>): WinderLayout {
  const w = stair.width, h = w / 2, r = winderRunLength(stair);
  const { first, winders: k, second } = winderSteps(stair);
  const p = Math.min(15, w * 0.15);

  // Narrow ends: evenly along the two sides of the post that face the stair.
  const inner = (t: number): P => t <= 0.5 ? { x: h - p, y: h - 2 * t * p } : { x: h - p + (2 * t - 1) * p, y: h - p };
  // Wide ends: where a ray from the inner corner, turned evenly, meets the outer sides of the square.
  const outer = (t: number): P => {
    const angle = t * Math.PI / 2;
    return t <= 0.5 ? { x: -h, y: h - w * Math.tan(angle) } : { x: h - w * Math.tan(Math.PI / 2 - angle), y: -h };
  };
  const lines: [P, P][] = Array.from({ length: k + 1 }, (_, j) => [inner(j / k), outer(j / k)]);
  const winders: WinderTread[] = Array.from({ length: k }, (_, i) => {
    const a = i / k, b = (i + 1) / k, turns = a < 0.5 - 1e-9 && b > 0.5 + 1e-9;
    return {
      polygon: [inner(a), ...(turns ? [{ x: h - p, y: h - p }] : []), inner(b), outer(b), ...(turns ? [{ x: -h, y: -h }] : []), outer(a)],
      riser: lines[i], atRiser: first + i,
    };
  });

  const runs: Run[] = [];
  if (first > 0) runs.push({ start: { x: 0, y: h + r }, dir: { x: 0, y: -1 }, width: w, length: r, risers: first, firstRiser: 0 });
  if (second > 0) runs.push({ start: { x: h, y: 0 }, dir: { x: 1, y: 0 }, width: w, length: r, risers: second, firstRiser: first + k });
  const corner = { x: -h, y: -h, width: w, height: w };
  return {
    runs, winders, lines, corner,
    post: { x: h - p, y: h - p, width: p, height: p },
    walk: { start: { x: 0, y: h + r }, arcCentre: { x: h, y: h }, arcRadius: h, arcFrom: { x: 0, y: h }, arcTo: { x: h, y: 0 }, end: { x: h + r, y: 0 } },
    regions: [{ x: -h, y: h, width: w, height: r }, corner, { x: h, y: -h, width: r, height: w }],
    outline: [{ x: -h, y: h + r }, { x: h, y: h + r }, { x: h, y: h }, { x: h + r, y: h }, { x: h + r, y: -h }, { x: -h, y: -h }],
  };
}
