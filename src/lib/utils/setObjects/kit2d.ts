/**
 * Small vocabulary for the plan symbols of the Commercial and Scientific sets.
 *
 * A drawer draws inside the rectangle (−w/2, −d/2) … (w/2, d/2); the context is already moved to
 * the object's centre and turned. −d/2 (up) is the BACK of the object, +d/2 (down) its FRONT, the
 * side a person stands at; in 3D that is +z. On entry `ctx.fillStyle` is the object's colour at
 * about 38 % (`color + '60'`), `ctx.strokeStyle` is the outline ink and `ctx.lineWidth` is 1.
 * `paper` is the opaque sheet colour for parts that must hide what is under them.
 *
 * The same drawer writes the SVG and DXF exports through recording contexts that know only:
 * save, restore, translate, rotate, beginPath, closePath, moveTo, lineTo, quadraticCurveTo, arc,
 * ellipse, fill, stroke, fillRect, strokeRect, fillText and the properties fillStyle, strokeStyle,
 * lineWidth, font, textAlign, textBaseline. Anything else (rect, roundRect, bezierCurveTo, arcTo,
 * setLineDash, globalAlpha, clip, scale, gradients) throws there. tests/set-objects.test.ts runs
 * every drawer through both.
 */
export type SetIconDrawer = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string, paper: string) => void;

/** Trace a rectangle with rounded corners; follow with fill() and/or stroke(). */
export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 2): void {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** A filled and outlined plate: the usual body of a symbol. */
export function plate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r = 2): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill = true): void {
  ctx.beginPath(); ctx.arc(x, y, Math.max(r, 0.1), 0, Math.PI * 2); ctx.closePath();
  if (fill) ctx.fill();
  ctx.stroke();
}

/** An arrow from (x1, y1) to (x2, y2) with an open head: travel direction, flow, the way a beam goes. */
export function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, head = 5): void {
  const length = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / length, uy = (y2 - y1) / length;
  const size = Math.min(head, length / 2);
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.moveTo(x2 - ux * size - uy * size * 0.6, y2 - uy * size + ux * size * 0.6);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x2 - ux * size + uy * size * 0.6, y2 - uy * size - ux * size * 0.6);
  ctx.stroke();
}

/** The object's colour at a two-digit hex alpha ('40' light, '80' medium, 'cc' strong). Catalog colours are #rrggbb. */
export const tint = (color: string, alpha: string) => (/^#[0-9a-f]{6}$/i.test(color) ? color + alpha : color);
