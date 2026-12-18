// The keyboard cursor of the 2D editor (helpers in src/lib/utils/keyboardCursor.ts). While a drawing or
// placing tool is active the arrow keys move a crosshair over the plan, and Enter runs the editor's own
// pointer code at that point (keyPointer), so every tool places exactly as a click does.
// Moved out of FloorPlanCanvas.svelte unchanged; the cursor's state stays in the component.
import type { Editor2D } from './context';
import { isPlacingTool } from '$lib/utils/planAnnouncements';
import type { Tool } from '$lib/stores/project';
import type { Point } from '$lib/models/types';
import { magneticSnap, snapWallEndPoint, typedWallLengthCm } from './snapping';
import { RULER_SIZE } from './drawRulers';
import { onMouseDown } from './pointerDown';
import { onMouseMove, onMouseUp } from './pointerMove';
import { keepInView, lengthAlongWall, positionText, isInView, nearestWallSpot, stepAlongWalls, wallPoint, stepCursor, cursorKeyOf, cursorStep, headingPoint, type CursorStep } from '$lib/utils/keyboardCursor';
import { announce } from '$lib/stores/announce';
import { formatLength } from '$lib/stores/settings';
import type { NudgeKey } from '$lib/utils/nudge';

/** A click on the plan would draw or place something. */
export function keyCursorTool(ed: Editor2D): boolean {
  return !!ed.currentFloor && !ed.elevationOpen && !ed.isCalibrating && !ed.pickingElevation && !ed.joinMode && !ed.panMode
    && isPlacingTool({ tool: ed.currentTool as Tool, furnitureId: ed.currentPlacingId, entourageId: ed.currentEntourageDefId, stair: ed.isPlacingStair, column: ed.isPlacingColumn });
}

export const onWallTool = (ed: Editor2D) => ed.currentTool === 'door' || ed.currentTool === 'window';

export const keyCursorWall = (ed: Editor2D) => ed.keyCursorSpot ? ed.currentFloor?.walls.find(wall => wall.id === ed.keyCursorSpot!.wallId) : undefined;

/** Where a click at the cursor lands once the active tool has snapped it, and what it snapped to. */
export function keyCursorPoint(ed: Editor2D): { point: Point; on?: 'wall' | 'corner' } {
  const raw = ed.keyCursorAt ?? { x: ed.camX, y: ed.camY };
  if (onWallTool(ed)) return { point: raw, on: keyCursorWall(ed) ? 'wall' : undefined };
  if (ed.currentTool === 'wall' || ed.annotating) {
    const magnet = magneticSnap(ed, raw);
    const point = ed.currentTool === 'wall' ? snapWallEndPoint(ed, raw) : magnet;
    const held = Math.hypot(point.x - magnet.x, point.y - magnet.y) < 0.01;
    return { point: { x: point.x, y: point.y }, on: held && magnet.snappedToEndpoint ? 'corner' : held && magnet.snappedToWall ? 'wall' : undefined };
  }
  return { point: ed.measuring ? raw : { x: ed.snap(raw.x), y: ed.snap(raw.y) } };
}

/** Run the pointer code as if the pointer were at the cursor. */
export function keyPointer(ed: Editor2D, type: 'mousemove' | 'mousedown' | 'mouseup', shiftKey = false) {
  if (!ed.keyCursorAt) return;
  const rect = ed.canvas.getBoundingClientRect(), at = ed.worldToScreen(ed.keyCursorAt.x, ed.keyCursorAt.y);
  // detail 1: two quick presses of Enter are two points, not the double-click that ends a wall chain.
  const event = new MouseEvent(type, { clientX: rect.left + at.x, clientY: rect.top + at.y, button: 0, detail: 1, shiftKey, cancelable: true });
  ed.keyPoint = { ...ed.keyCursorAt };
  try { (type === 'mousemove' ? onMouseMove : type === 'mousedown' ? onMouseDown : onMouseUp)(ed, event); } finally { ed.keyPoint = null; }
}

export function keyCursorView(ed: Editor2D) {
  const edge = 32, ruler = ed.showRulers ? RULER_SIZE : 0;
  return { view: { camX: ed.camX, camY: ed.camY, zoom: ed.zoom, width: ed.width, height: ed.visibleCanvasHeight() }, insets: { left: ruler + edge, top: ruler + edge, right: edge, bottom: edge } };
}

/** Bring the cursor on screen where it stands, scroll the view after it and let the tool's preview follow. */
export function keyCursorSettle(ed: Editor2D) {
  const { view, insets } = keyCursorView(ed);
  const camera = keepInView(keyCursorPoint(ed).point, view, insets);
  ed.camX = camera.camX; ed.camY = camera.camY;
  keyPointer(ed, 'mousemove');
  ed.markDirty();
}

/** After a wall of a typed length the next one starts at its end: the cursor goes there too. */
export function keyCursorFollow(ed: Editor2D, point: Point) {
  if (!ed.keyCursorOn) return;
  ed.keyCursorAt = { x: point.x, y: point.y };
  keyCursorSettle(ed);
}

export function keyCursorSay(ed: Editor2D, later = false) {
  clearTimeout(ed.keyCursorSpeech);
  const say = () => {
    if (!ed.keyCursorOn) return;
    const units = ed.dimSettings.units, wall = keyCursorWall(ed), shown = keyCursorPoint(ed);
    if (onWallTool(ed)) {
      announce(wall && ed.keyCursorSpot
        ? ed.t('announce.alongWall', { distance: formatLength(lengthAlongWall(wall, ed.keyCursorSpot.position), units), length: formatLength(lengthAlongWall(wall), units) })
        : ed.t('announce.noWall'));
      return;
    }
    const position = positionText(shown.point, units);
    announce(shown.on === 'corner' ? ed.t('announce.atCorner', { position }) : shown.on === 'wall' ? ed.t('announce.onWall', { position }) : position);
  };
  // A held key says where the cursor is once it stops.
  if (later) ed.keyCursorSpeech = setTimeout(say, 200); else say();
}

/**
 * An arrow key. The first one only shows the cursor: at the centre of the view the first time, afterwards where
 * it last stood (or at the centre again when that place is no longer on screen). With the door and window tools
 * it appears on the nearest wall and then travels along walls and from wall to wall.
 */
export function keyCursorMove(ed: Editor2D, key: NudgeKey | null, step: CursorStep, repeat = false) {
  const { view, insets } = keyCursorView(ed);
  const returning = !ed.keyCursorOn;
  if (!ed.keyCursorAt || (returning && !isInView(ed.keyCursorAt, view, insets))) {
    ed.keyCursorAt = { x: ed.snap(ed.camX), y: ed.snap(ed.camY + (view.height - ed.height) / 2 / ed.zoom) };
    ed.keyCursorSpot = null;
    ed.keyCursorExact = false;
  }
  ed.keyCursorOn = true;
  if (key) ed.keyCursorHeading = key;
  if (document.activeElement !== ed.canvas) ed.canvas.focus({ preventScroll: true });
  if (onWallTool(ed)) {
    const walls = ed.currentFloor?.walls ?? [];
    if (returning || !keyCursorWall(ed)) ed.keyCursorSpot = nearestWallSpot(walls, ed.keyCursorAt);
    else if (key) ed.keyCursorSpot = stepAlongWalls(walls, ed.keyCursorSpot!, key, step.step).spot;
    const wall = keyCursorWall(ed);
    if (wall) ed.keyCursorAt = wallPoint(wall, ed.keyCursorSpot!.position);
    ed.keyCursorExact = false;
  } else if (key && !returning) {
    ed.keyCursorExact = step.exact;
    ed.keyCursorAt = stepCursor(ed.keyCursorAt, key, step);
  }
  keyCursorSettle(ed);
  keyCursorSay(ed, repeat);
}

/** Enter or Space: what a click at the cursor would do with the active tool. */
export function keyCursorClick(ed: Editor2D, shiftKey: boolean) {
  if (onWallTool(ed) && !keyCursorWall(ed)) { announce(ed.t('announce.noWall')); return; }
  const pending = ed.wallStart ?? ed.measureStart ?? ed.annotationStart;
  keyPointer(ed, 'mousemove');
  keyPointer(ed, 'mousedown', shiftKey);
  keyPointer(ed, 'mouseup', shiftKey);
  // What was added is announced by the plan itself; a first point adds nothing yet.
  const first = ed.wallStart ?? ed.measureStart ?? ed.annotationStart;
  if (!pending && first) announce(ed.t('announce.firstPoint', { position: positionText(first, ed.dimSettings.units) }));
  ed.markDirty();
}

/** True when the key belonged to the keyboard cursor. */
export function keyCursorKey(ed: Editor2D, e: KeyboardEvent): boolean {
  if (e.defaultPrevented || ed.ctxMenuVisible || ed.canvasGestureActive || ed.editingTextAnnotationId || ed.editingDimensionId || ed.editingRoomId || !keyCursorTool(ed)) return false;
  const target = e.target as Element | null;
  const arrow = cursorKeyOf(e);
  if (arrow) {
    if (target?.closest?.(NUDGE_KEEPS_OUT)) return false;
    e.preventDefault();
    keyCursorMove(ed, arrow.key, cursorStep({ enabled: ed.currentSnapEnabled, snapToGrid: ed.currentSnapToGrid, gridSize: ed.currentGridSize }, arrow.modifier, ed.dimSettings.units), e.repeat);
    return true;
  }
  // A typed length (handled by onKeyDown) runs toward the cursor. A cursor still on the wall's start gives no
  // direction, so the wall, and its preview while the digits are typed, takes that of the last arrow pressed.
  if (ed.keyCursorOn && ed.currentTool === 'wall' && ed.wallStart && (e.key === 'Enter' || /^[0-9.,]$/.test(e.key))
    && Math.hypot(ed.mousePos.x - ed.wallStart.x, ed.mousePos.y - ed.wallStart.y) < 1) ed.mousePos = headingPoint(ed.wallStart, ed.keyCursorHeading);
  // Enter and Escape stay with whatever control has focus; they are the plan's only while it has it.
  if ((target !== ed.canvas && target !== document.body) || e.ctrlKey || e.metaKey || e.altKey) return false;
  // Space is not a second Enter: it is hold-to-pan, also while the keyboard cursor shows.
  if (e.key === 'Enter') {
    if (e.key === 'Enter' && ed.currentTool === 'wall' && ed.wallStart && typedWallLengthCm(ed) !== null) return false;
    e.preventDefault();
    if (e.repeat) return true;
    if (ed.keyCursorOn) keyCursorClick(ed, e.shiftKey);
    else keyCursorMove(ed, null, { step: 0, exact: false });
    return true;
  }
  // The first Escape ends the wall chain or the half-made measurement and keeps the tool; the next leaves the tool.
  if (e.key === 'Escape' && ed.keyCursorOn && (ed.wallStart || ed.measureStart || ed.annotationStart)) {
    e.preventDefault();
    ed.wallStart = null; ed.wallSequenceFirst = null; ed.typedWallLength = '';
    ed.measureStart = null; ed.measureEnd = null; ed.annotationStart = null;
    announce(ed.t('announce.stopped'));
    ed.markDirty();
    return true;
  }
  return false;
}

export function drawKeyCursor(ed: Editor2D) {
  if (!ed.keyCursorOn || !ed.keyCursorAt || !keyCursorTool(ed)) return;
  const at = keyCursorPoint(ed).point, { x, y } = ed.worldToScreen(at.x, at.y);
  const arm = 14, gap = 4;
  ed.ctx.save();
  ed.ctx.lineCap = 'round';
  // A halo in the background colour keeps the crosshair readable over walls and furniture.
  for (const [color, lineWidth] of [[ed.palette.keyCursorHalo, 5], [ed.palette.keyCursor, 2]] as const) {
    ed.ctx.strokeStyle = color;
    ed.ctx.lineWidth = lineWidth;
    ed.ctx.beginPath();
    ed.ctx.moveTo(x - arm, y); ed.ctx.lineTo(x - gap, y); ed.ctx.moveTo(x + gap, y); ed.ctx.lineTo(x + arm, y);
    ed.ctx.moveTo(x, y - arm); ed.ctx.lineTo(x, y - gap); ed.ctx.moveTo(x, y + gap); ed.ctx.lineTo(x, y + arm);
    ed.ctx.stroke();
    ed.ctx.beginPath();
    ed.ctx.arc(x, y, arm - 4, 0, Math.PI * 2);
    ed.ctx.stroke();
  }
  ed.ctx.restore();
}

// Places where the arrow keys already mean something. Text fields, sliders and open dialogs never get this far.
export const NUDGE_KEEPS_OUT = '[data-arrow-keys], [role="menu"], [role="listbox"], [role="combobox"], [role="tablist"], [role="dialog"], dialog';
