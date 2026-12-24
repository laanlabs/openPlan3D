import { circle, plate, tint } from '../kit2d';

type Ctx = CanvasRenderingContext2D;

/** Glass seen from above: the one fixed fill, the same blue as glass() in 3D. */
export const glassFill = '#bae6fd90';

/** A filled and outlined rectangle in the given fill. */
export function part(ctx: Ctx, fill: string, x: number, y: number, w: number, h: number, r = 1): void {
  ctx.fillStyle = fill;
  plate(ctx, x, y, w, h, r);
}

/** A part that hides what is under it: paper first, then the fill. */
export function solid(ctx: Ctx, paper: string, fill: string, x: number, y: number, w: number, h: number, r = 1): void {
  part(ctx, paper, x, y, w, h, r);
  part(ctx, fill, x, y, w, h, r);
}

export function disc(ctx: Ctx, fill: string, x: number, y: number, r: number): void {
  ctx.fillStyle = fill;
  circle(ctx, x, y, r);
}

/** An ellipse, so a round object stays a symbol of itself when it is resized to an oval footprint. */
export function oval(ctx: Ctx, fill: string | null, x: number, y: number, rx: number, ry: number): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), 0, 0, Math.PI * 2);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  ctx.stroke();
}

/** Draw with another line width (0.5 for details and hidden edges, 2 for bars and handles), then put it back. */
export function stroked(ctx: Ctx, width: number, draw: () => void): void {
  const before = ctx.lineWidth;
  ctx.lineWidth = width;
  draw();
  ctx.lineWidth = before;
}

/** An open path through the points. */
export function path(ctx: Ctx, points: [number, number][]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

/** A small square in the outline ink: a post or rail seen from above. */
export function post(ctx: Ctx, x: number, y: number, size: number): void {
  ctx.fillStyle = ctx.strokeStyle;
  ctx.fillRect(x - size / 2, y - size / 2, size, size);
}

/**
 * The strip where shelves hang over a worktop: stronger tint, a post at each end and between bays,
 * and a line along the middle for the second shelf above.
 */
export function shelfStrip(ctx: Ctx, color: string, paper: string, x: number, y: number, w: number, h: number, bays = 1): void {
  solid(ctx, paper, tint(color, 'cc'), x, y, w, h, 0);
  const size = Math.min(h * 0.5, w * 0.04);
  for (let i = 0; i <= bays; i++) post(ctx, x + size / 2 + (w - size) * i / bays, y + h / 2, size);
  stroked(ctx, 0.5, () => {
    path(ctx, [[x + size, y + h / 2], [x + w - size, y + h / 2]]);
    // Hatching marks the strip as something overhead, not part of the worktop.
    const n = Math.max(2, Math.min(24, Math.round(w / Math.max(h, 0.1)) * 2));
    for (let i = 0; i < n; i++) path(ctx, [[x + w * i / n, y + h], [x + w * (i + 1) / n, y]]);
  });
}

/** The earth symbol in a ring: where a wrist strap or a mat is bonded. */
export function earthPoint(ctx: Ctx, paper: string, x: number, y: number, r: number): void {
  disc(ctx, paper, x, y, r);
  stroked(ctx, 0.5, () => {
    path(ctx, [[x, y - r * 0.6], [x, y]]);
    for (let i = 0; i < 3; i++) path(ctx, [[x - r * (0.6 - i * 0.2), y + i * r * 0.25], [x + r * (0.6 - i * 0.2), y + i * r * 0.25]]);
  });
}
