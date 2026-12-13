import type { Floor, Point } from '$lib/models/types';
import type { CanvasState } from './canvasInteraction';
import { worldToScreen } from './canvasInteraction';
import { paletteOf } from './canvasPalette';
import { drawStair } from './canvasRenderer';
import { stairLayerFromOtherFloors } from './projectStairOpenings';
import type { StairOpening } from './stairOpenings';

type Layer = { voids: StairOpening[]; arriving: StairOpening['stair'][] };

function trace(cs: CanvasState, polygon: Point[]) {
  const { ctx } = cs;
  ctx.beginPath();
  polygon.forEach((p, i) => { const s = worldToScreen(cs, p.x, p.y); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
  ctx.closePath();
}

/** An opening a stair of another floor cuts in this one: no floor there, the stair below showing through,
 *  a dashed outline and a cross. The SVG and DXF symbol adapters record the same calls; they have no
 *  clipping, transparency or dashes, so there the stair and the cross are plain linework. */
function drawVoid(cs: CanvasState, opening: StairOpening) {
  const { ctx } = cs, canvas = 'clip' in ctx && 'setLineDash' in ctx;
  const ink = paletteOf(cs).outline;
  ctx.save();
  ctx.fillStyle = paletteOf(cs).background;
  trace(cs, opening.polygon);
  ctx.fill();
  ctx.save();
  if (canvas) { trace(cs, opening.polygon); ctx.clip(); ctx.globalAlpha *= .45; }
  drawStair(cs, opening.stair, false);
  ctx.restore();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1;
  if (canvas) ctx.setLineDash([6, 4]);
  trace(cs, opening.polygon);
  ctx.stroke();
  // The cross runs corner to corner on a rectangle, and between opposite corners of any other outline.
  const n = opening.polygon.length, half = Math.floor(n / 2), quarter = Math.floor(n / 4);
  // Kept inside an outline that is not a rectangle (an L or winder stair).
  if (canvas) { ctx.setLineDash([]); ctx.globalAlpha *= .5; trace(cs, opening.polygon); ctx.clip(); }
  ctx.lineWidth = .75;
  for (const [a, b] of [[0, half], [quarter, quarter + half]]) {
    const p = worldToScreen(cs, opening.polygon[a].x, opening.polygon[a].y), q = worldToScreen(cs, opening.polygon[b % n].x, opening.polygon[b % n].y);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
  }
  ctx.restore();
}

/** The voids on this floor's plan. They lie on the room fills and under the walls. */
export function drawStairVoids(cs: CanvasState, layer: Layer) {
  for (const opening of layer.voids) drawVoid(cs, opening);
}

/** Down stairs from the floor above, shown where they land as the Up stairs they are from here. They belong
 *  to the other floor, so they are drawn lighter and cannot be selected. */
export function drawArrivingStairs(cs: CanvasState, layer: Layer) {
  const { ctx } = cs;
  for (const stair of layer.arriving) {
    ctx.save();
    if ('clip' in ctx) ctx.globalAlpha *= .6;
    drawStair(cs, stair, false);
    ctx.restore();
  }
}

/** For an export or print of one floor of the open project, in the editor's order: the voids go on the room
 *  fills and under walls, furniture and everything else (they are filled, and would cover them); the arriving
 *  stairs go with the floor's own stairs. Call `voids` after the rooms and `stairs` where stairs are drawn. */
export function otherFloorStairLayers(floor: Pick<Floor, 'id' | 'walls' | 'rooms'>) {
  const layer = stairLayerFromOtherFloors(floor);
  return { voids: (cs: CanvasState) => drawStairVoids(cs, layer), stairs: (cs: CanvasState) => drawArrivingStairs(cs, layer) };
}
