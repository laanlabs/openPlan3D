import type { Point } from '$lib/models/types';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { paletteOf } from './canvasPalette';
import { plotBoundaryShown } from '$lib/stores/planVisibility';

/**
 * The plot boundary (`site.boundary`, read by utils/plotSite.ts) on the 2D plan: a quiet dash-dot
 * outline, as a property line is drawn on a site plan. It lies under the walls with the other
 * underlays (the floor below, the other buildings) on every floor of every building, because all
 * floors share the plot's coordinates. It is drawn on the screen only: like those underlays it is
 * not part of the PNG, SVG, PDF, DXF and print exports, which show the active floor alone. Nothing
 * about it can be selected or snapped to: the editor's hit tests and snapping never see it.
 */

/** Long dash, gap, dot, gap, in screen pixels: the same at every zoom. */
export const PLOT_BOUNDARY_DASH = [14, 5, 2, 5];
export const PLOT_BOUNDARY_WIDTH = 1.5;
/** Slate, a step darker than the grey of the other buildings' walls; lighter on the dark canvas. */
const LIGHT_INK = '#64748b', DARK_INK = '#94a3b8';

/**
 * Draws the outline when the project has one and its "Plot boundary" row under Also show is on.
 * `shown` defaults to that row's state at the moment of drawing.
 */
export function drawPlotBoundary(cs: CanvasState, boundary: readonly Point[] | null | undefined, shown: boolean = plotBoundaryShown()): void {
  if (!cs.ctx || !boundary?.length || !shown) return;
  const { ctx } = cs;
  ctx.save();
  ctx.strokeStyle = paletteOf(cs).dark ? DARK_INK : LIGHT_INK;
  ctx.lineWidth = PLOT_BOUNDARY_WIDTH;
  ctx.lineJoin = 'miter';
  ctx.setLineDash(PLOT_BOUNDARY_DASH);
  ctx.beginPath();
  for (const [i, point] of boundary.entries()) {
    const { x, y } = worldToScreen(cs, point.x, point.y);
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}
