import { plate } from '../kit2d';

type Ctx = CanvasRenderingContext2D;

/** Run `draw` with another fill and put the caller's fill back. */
export function fillWith(ctx: Ctx, fill: string, draw: () => void): void {
  const before = ctx.fillStyle;
  ctx.fillStyle = fill;
  draw();
  ctx.fillStyle = before;
}

/** The footprint itself as a plate: the outer outline of most symbols. */
export function body(ctx: Ctx, w: number, d: number, r = 2): void {
  plate(ctx, -w / 2, -d / 2, w, d, r);
}

/** A sharp-cornered rectangle, filled (with `fill` when given) and outlined. */
export function slab(ctx: Ctx, x: number, y: number, w: number, h: number, fill?: string): void {
  const draw = () => { ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h); };
  if (fill) fillWith(ctx, fill, draw); else draw();
}

/** A closed outline through the points (x0, y0, x1, y1, …), filled and outlined. */
export function poly(ctx: Ctx, points: number[], fill?: string): void {
  const draw = () => {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  };
  if (fill) fillWith(ctx, fill, draw); else draw();
}

/** `count` evenly spaced strokes between two parallel edges: from (x1, y1)–(x2, y2) shifted step by step by (dx, dy). */
export function strokes(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, dx: number, dy: number, count: number): void {
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    ctx.moveTo(x1 + dx * t, y1 + dy * t);
    ctx.lineTo(x2 + dx * t, y2 + dy * t);
  }
  ctx.stroke();
}

/** A small "opens this way" chevron with its point at (x, y), pointing down the plan (to the front). */
export function frontChevron(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.beginPath();
  ctx.moveTo(x - size, y - size * 0.8);
  ctx.lineTo(x, y);
  ctx.lineTo(x + size, y - size * 0.8);
  ctx.stroke();
}
