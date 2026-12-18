// Points along a wall of the plan, straight or curved, for the 2D editor's overlays and menus.
// Moved out of FloorPlanCanvas.svelte unchanged.
import type { Wall, Point } from '$lib/models/types';
import type { Editor2D } from './context';

export function wallLength(w: Wall): number {
  if (w.curvePoint) {
    // Approximate quadratic bezier length with 20 segments
    let len = 0;
    const N = 20;
    let px = w.start.x, py = w.start.y;
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const mt = 1 - t;
      const nx = mt * mt * w.start.x + 2 * mt * t * w.curvePoint.x + t * t * w.end.x;
      const ny = mt * mt * w.start.y + 2 * mt * t * w.curvePoint.y + t * t * w.end.y;
      len += Math.hypot(nx - px, ny - py);
      px = nx; py = ny;
    }
    return len;
  }
  return Math.hypot(w.end.x - w.start.x, w.end.y - w.start.y);
}

/** Get point on wall at parameter t (0-1), handling curves */
export function wallPointAt(w: Wall, t: number): Point {
  if (w.curvePoint) {
    const mt = 1 - t;
    return {
      x: mt * mt * w.start.x + 2 * mt * t * w.curvePoint.x + t * t * w.end.x,
      y: mt * mt * w.start.y + 2 * mt * t * w.curvePoint.y + t * t * w.end.y,
    };
  }
  return {
    x: w.start.x + (w.end.x - w.start.x) * t,
    y: w.start.y + (w.end.y - w.start.y) * t,
  };
}

/** Get tangent direction at parameter t on wall */
export function wallTangentAt(w: Wall, t: number): Point {
  if (w.curvePoint) {
    const mt = 1 - t;
    const dx = 2 * mt * (w.curvePoint.x - w.start.x) + 2 * t * (w.end.x - w.curvePoint.x);
    const dy = 2 * mt * (w.curvePoint.y - w.start.y) + 2 * t * (w.end.y - w.curvePoint.y);
    const len = Math.hypot(dx, dy) || 1;
    return { x: dx / len, y: dy / len };
  }
  const dx = w.end.x - w.start.x;
  const dy = w.end.y - w.start.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

export function wallThicknessScreen(ed: Editor2D, w: Wall): number {
  return Math.max(w.thickness * ed.zoom, 4);
}
