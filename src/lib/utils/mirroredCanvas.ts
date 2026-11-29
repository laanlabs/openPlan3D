/** A view of a 2D context that draws mirrored left to right (x negated) in the frame current when the view
 *  is made, so make it after the symbol's own translate and rotate. Coordinates are mirrored call by call,
 *  not with a negative scale: captions stay readable, strokes keep their width, and the SVG and DXF symbol
 *  adapters, which record these same calls, need no reflection of their own. Covers the path, rectangle,
 *  arc and text calls symbols use; styles, save/restore and anything else go to the context unchanged. */
export function mirroredContext(ctx: CanvasRenderingContext2D): CanvasRenderingContext2D {
  const flip = (angle: number) => Math.PI - angle;
  const mirrored: Record<string, (...args: any[]) => unknown> = {
    moveTo: (x: number, y: number) => ctx.moveTo(-x, y),
    lineTo: (x: number, y: number) => ctx.lineTo(-x, y),
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => ctx.quadraticCurveTo(-cx, cy, -x, y),
    bezierCurveTo: (x1: number, y1: number, x2: number, y2: number, x: number, y: number) => ctx.bezierCurveTo(-x1, y1, -x2, y2, -x, y),
    arcTo: (x1: number, y1: number, x2: number, y2: number, r: number) => ctx.arcTo(-x1, y1, -x2, y2, r),
    rect: (x: number, y: number, w: number, h: number) => ctx.rect(-x - w, y, w, h),
    fillRect: (x: number, y: number, w: number, h: number) => ctx.fillRect(-x - w, y, w, h),
    strokeRect: (x: number, y: number, w: number, h: number) => ctx.strokeRect(-x - w, y, w, h),
    clearRect: (x: number, y: number, w: number, h: number) => ctx.clearRect(-x - w, y, w, h),
    arc: (x: number, y: number, r: number, start: number, end: number, ccw = false) => ctx.arc(-x, y, r, flip(start), flip(end), !ccw),
    ellipse: (x: number, y: number, rx: number, ry: number, rotation: number, start: number, end: number, ccw = false) =>
      ctx.ellipse(-x, y, rx, ry, -rotation, flip(start), flip(end), !ccw),
    fillText: (text: string, x: number, y: number, ...rest: number[]) => ctx.fillText(text, -x, y, ...rest),
    strokeText: (text: string, x: number, y: number, ...rest: number[]) => ctx.strokeText(text, -x, y, ...rest),
    // A transform made through the view happens inside the mirrored frame.
    translate: (x: number, y: number) => ctx.translate(-x, y),
    rotate: (angle: number) => ctx.rotate(-angle),
  };
  return new Proxy(ctx, {
    get(target, key) {
      if (typeof key === 'string' && key in mirrored) return mirrored[key];
      // Read from the context itself: its accessors and methods reject the proxy as `this`.
      const value = Reflect.get(target, key, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, key, value) { return Reflect.set(target, key, value, target); },
  });
}
