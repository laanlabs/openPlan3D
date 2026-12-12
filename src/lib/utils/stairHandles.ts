import type { Point, Stair } from '$lib/models/types';
import { resizeFurnitureFromHandle, worldToScreen, type CanvasState, type HandleType } from './canvasInteraction';
import { stairLocalBounds } from './stairPlanGeometry';

// Handles of a selected stair on the plan: the rotation handle furniture has, and on a straight stair the
// eight resize handles, which keep the opposite edge or corner where it is.

/** The narrowest and shortest a stair can be dragged. */
export const MIN_STAIR_SIZE = 30;
/** Distance of the rotation handle from the stair's edge, and how near a press must be to a handle: screen px. */
const ROTATE_GAP = 18, GRIP = 8;

export type StairGrip = { handle: HandleType; original: Stair };

/** Whether the stair has resize handles: a straight stair is a rectangle centred on its position. */
export const stairResizes = (stair: Pick<Stair, 'stairType'>) => (stair.stairType || 'straight') === 'straight';

/** Handle positions in the stair's own plan frame (cm, before rotation), at this zoom. */
export function stairHandlePoints(stair: Stair, zoom: number): { handle: HandleType; x: number; y: number }[] {
  const b = stairLocalBounds(stair), cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
  const points: { handle: HandleType; x: number; y: number }[] = [{ handle: 'rotate', x: cx, y: b.minY - ROTATE_GAP / zoom }];
  if (!stairResizes(stair)) return points;
  return [...points,
    { handle: 'resize-tl', x: b.minX, y: b.minY }, { handle: 'resize-tr', x: b.maxX, y: b.minY },
    { handle: 'resize-bl', x: b.minX, y: b.maxY }, { handle: 'resize-br', x: b.maxX, y: b.maxY },
    { handle: 'resize-t', x: cx, y: b.minY }, { handle: 'resize-b', x: cx, y: b.maxY },
    { handle: 'resize-l', x: b.minX, y: cy }, { handle: 'resize-r', x: b.maxX, y: cy }];
}

function toLocal(stair: Pick<Stair, 'position' | 'rotation'>, p: Point): Point {
  const angle = -(stair.rotation * Math.PI) / 180, dx = p.x - stair.position.x, dy = p.y - stair.position.y;
  return { x: dx * Math.cos(angle) - dy * Math.sin(angle), y: dx * Math.sin(angle) + dy * Math.cos(angle) };
}

/** The handle of the selected stair under a plan point, with the stair as it is when the drag starts. */
export function stairGripAt(p: Point, stairs: Stair[] | undefined, selectedId: string | null, zoom: number): StairGrip | null {
  const stair = selectedId ? stairs?.find(s => s.id === selectedId) : undefined;
  if (!stair) return null;
  const local = toLocal(stair, p), reach = GRIP / zoom;
  const hit = stairHandlePoints(stair, zoom).find(h => Math.abs(local.x - h.x) < reach && Math.abs(local.y - h.y) < reach);
  return hit ? { handle: hit.handle, original: { ...stair, position: { ...stair.position } } } : null;
}

/** What a drag of the grip to `pointer` makes of the stair. Rotation follows the pointer round the stair's
 *  position, in 15° steps with Shift; a resize keeps the opposite edge fixed (Shift on a corner keeps the
 *  proportions). */
export function stairGripDrag(grip: StairGrip, pointer: Point, shift: boolean, zoom: number): Partial<Pick<Stair, 'position' | 'rotation' | 'width' | 'depth'>> {
  const stair = grip.original;
  if (grip.handle === 'rotate') {
    // The handle is not straight above the position on a stair whose outline is off centre: turn by the
    // angle the pointer has gone round since the handle's own bearing.
    const at = stairHandlePoints(stair, zoom)[0];
    const bearing = (x: number, y: number) => Math.atan2(x, -y) * 180 / Math.PI;
    let angle = bearing(pointer.x - stair.position.x, pointer.y - stair.position.y) - bearing(at.x, at.y);
    if (shift) angle = Math.round(angle / 15) * 15;
    return { rotation: Math.round((((angle % 360) + 360) % 360) * 10) / 10 };
  }
  const resized = resizeFurnitureFromHandle({ position: stair.position, rotation: stair.rotation, width: stair.width, depth: stair.depth,
    scale: { x: 1, y: 1 }, handle: grip.handle, pointer, preserveAspectRatio: shift, minSize: MIN_STAIR_SIZE });
  const round = (value: number) => Math.round(value * 10) / 10;
  return { position: resized.position, width: round(stair.width * resized.scale.x), depth: round(stair.depth * resized.scale.y) };
}

/** Draws the handles of the selected stair, and the angle while it is being turned. Nothing in Look. */
export function drawStairHandles(cs: CanvasState, stair: Stair, turning = false): void {
  if (cs.handles === false) return;
  const { ctx, zoom } = cs, origin = worldToScreen(cs, stair.position.x, stair.position.y);
  const b = stairLocalBounds(stair);
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(stair.rotation * Math.PI / 180);
  for (const point of stairHandlePoints(stair, zoom)) {
    const x = point.x * zoom, y = point.y * zoom;
    if (point.handle === 'rotate') {
      ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, b.minY * zoom - 2); ctx.lineTo(x, y + 5); ctx.stroke();
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, y, 3, -Math.PI * 0.8, Math.PI * 0.4); ctx.stroke();
      continue;
    }
    const half = point.handle.length > 'resize-t'.length ? 5 : 4; // corners a little larger than edges
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5;
    ctx.fillRect(x - half, y - half, half * 2, half * 2);
    ctx.strokeRect(x - half, y - half, half * 2, half * 2);
  }
  ctx.restore();
  if (!turning) return;
  const label = `${Math.round(stair.rotation)}°`;
  ctx.save();
  ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const width = ctx.measureText(label).width + 14;
  ctx.fillStyle = '#1e293b';
  ctx.beginPath(); ctx.roundRect(origin.x - width / 2, origin.y - 11, width, 22, 4); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, origin.x, origin.y);
  ctx.restore();
}
