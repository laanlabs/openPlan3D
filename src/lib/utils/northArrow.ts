import type { Floor, NorthSetting, Point } from '$lib/models/types';
import { worldToScreen, type CanvasState } from './canvasInteraction';
import { paletteOf } from './canvasPalette';
import { furniturePlanBounds } from './furniturePlanBounds';
import { stairPlanBounds } from './stairPlanGeometry';
import { wallPlanBounds } from './wallPlanGeometry';

/**
 * The north arrow of the 2D plan and of its exports.
 *
 * `project.north.angle` is in degrees, clockwise from the plan's up direction (−y) to north.
 * The symbol is a plan element sized in centimetres, like a text note: a circle of radius
 * NORTH_ARROW_RADIUS, a needle whose tip points north, and an upright "N" beyond the tip.
 */
export type Bounds = { minX: number; minY: number; maxX: number; maxY: number };

/** Radius of the symbol's circle in plan centimetres. */
export const NORTH_ARROW_RADIUS = 30;
/** Everything the symbol draws (circle, needle, letter) lies within this distance of its centre. */
export const NORTH_ARROW_EXTENT = NORTH_ARROW_RADIUS * 2;
/** Clear space between the plan and an automatically placed arrow. */
export const NORTH_ARROW_GAP = 40;
/** Ink of the symbol in every export; the editor takes its colour from the canvas palette. */
export const NORTH_ARROW_INK = '#1e293b';
/** Rotating with Shift held snaps to this many degrees, as the furniture rotate handle does. */
export const NORTH_SNAP_DEGREES = 15;

const LABEL_DISTANCE = NORTH_ARROW_RADIUS * 1.55;
const LABEL_SIZE = NORTH_ARROW_RADIUS * 0.7;
/** The rotate handle sits this many screen pixels beyond the symbol, along north. */
const HANDLE_OFFSET_PX = 16;
const HANDLE_RADIUS_PX = 6;

/** Any finite angle as 0 ≤ degrees < 360, to a tenth of a degree. */
export function normalizeNorthAngle(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  // Round after wrapping: the remainder of a rounded value picks up float noise (7.3 → 7.300000000000011).
  const wrapped = Math.round(((degrees % 360) + 360) % 360 * 10) / 10;
  return wrapped >= 360 ? 0 : wrapped;
}

/** Degrees typed by the user: "30", "30°", "-45", "12,5". Null when it is not a number. */
export function parseNorthAngle(text: string): number | null {
  const cleaned = text.trim().replace(/°$/, '').trim().replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? normalizeNorthAngle(value) : null;
}

/** Unit vector pointing north on the plan (y grows downwards). */
export function northVector(angle: number): Point {
  const a = angle * Math.PI / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
}

/** The angle that makes an arrow centred at `centre` point at `pointer`; `snap` rounds to 15°, otherwise to 1°. */
export function northAngleToward(centre: Point, pointer: Point, snap = false): number | null {
  const dx = pointer.x - centre.x, dy = pointer.y - centre.y;
  if (Math.hypot(dx, dy) < 1e-6) return null;
  const degrees = Math.atan2(dx, -dy) * 180 / Math.PI;
  const step = snap ? NORTH_SNAP_DEGREES : 1;
  return normalizeNorthAngle(Math.round(degrees / step) * step);
}

/** What the automatic position is measured from: the floor's walls and objects, not its notes or labels. */
export function northAnchorBounds(floor: Floor): Bounds | null {
  let bounds: Bounds | null = null;
  const add = (b: Bounds) => {
    if (![b.minX, b.minY, b.maxX, b.maxY].every(Number.isFinite)) return;
    bounds = bounds ? { minX: Math.min(bounds.minX, b.minX), minY: Math.min(bounds.minY, b.minY),
      maxX: Math.max(bounds.maxX, b.maxX), maxY: Math.max(bounds.maxY, b.maxY) } : { ...b };
  };
  for (const wall of floor.walls ?? []) add(wallPlanBounds(wall));
  for (const item of floor.furniture ?? []) add(furniturePlanBounds(item));
  for (const stair of floor.stairs ?? []) add(stairPlanBounds(stair));
  for (const column of floor.columns ?? []) {
    const r = column.diameter / 2 * Math.SQRT2;
    add({ minX: column.position.x - r, minY: column.position.y - r, maxX: column.position.x + r, maxY: column.position.y + r });
  }
  return bounds;
}

/** Beside the top right corner of the floor's plan, clear of it; at the origin's right on an empty floor. */
export function automaticNorthPosition(floor: Floor): Point {
  const b = northAnchorBounds(floor) ?? { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { x: b.maxX + NORTH_ARROW_GAP + NORTH_ARROW_EXTENT, y: b.minY + NORTH_ARROW_EXTENT };
}

export interface NorthArrowPlacement extends Point {
  angle: number;
  /** True while the user has not placed the arrow: it follows the floor's plan. */
  automatic: boolean;
}

/** Where the arrow is drawn on a floor, or null when north is not set or its arrow is switched off. */
export function northArrowPlacement(north: NorthSetting | null | undefined, floor: Floor | null | undefined): NorthArrowPlacement | null {
  if (!north || north.showArrow === false || !floor || !Number.isFinite(north.angle)) return null;
  const placed = north.position && Number.isFinite(north.position.x) && Number.isFinite(north.position.y) ? north.position : null;
  const { x, y } = placed ?? automaticNorthPosition(floor);
  return { x, y, angle: normalizeNorthAngle(north.angle), automatic: !placed };
}

export function northArrowBounds(p: Point): Bounds {
  return { minX: p.x - NORTH_ARROW_EXTENT, minY: p.y - NORTH_ARROW_EXTENT, maxX: p.x + NORTH_ARROW_EXTENT, maxY: p.y + NORTH_ARROW_EXTENT };
}

/** Grow export bounds so the arrow is on the sheet. */
export function extendBoundsForNorthArrow(bounds: Bounds, placement: NorthArrowPlacement | null): void {
  if (!placement) return;
  const b = northArrowBounds(placement);
  bounds.minX = Math.min(bounds.minX, b.minX); bounds.minY = Math.min(bounds.minY, b.minY);
  bounds.maxX = Math.max(bounds.maxX, b.maxX); bounds.maxY = Math.max(bounds.maxY, b.maxY);
}

/** The symbol in plan centimetres. `west` is the filled half of the needle, `east` the open half. */
export function northArrowGeometry(p: NorthArrowPlacement) {
  const n = northVector(p.angle), e = { x: -n.y, y: n.x }, R = NORTH_ARROW_RADIUS;
  const at = (along: number, across: number): Point => ({ x: p.x + n.x * along + e.x * across, y: p.y + n.y * along + e.y * across });
  const tip = at(R, 0), notch = at(-0.3 * R, 0);
  return {
    centre: { x: p.x, y: p.y }, radius: R, tip, notch,
    west: [tip, at(-0.62 * R, -0.42 * R), notch],
    east: [tip, at(-0.62 * R, 0.42 * R), notch],
    label: { ...at(LABEL_DISTANCE, 0), size: LABEL_SIZE },
  };
}

/** Centre of the rotate handle of a selected arrow; it keeps its distance on screen at any zoom. */
export function northRotateHandle(p: NorthArrowPlacement, zoom: number): Point {
  const n = northVector(p.angle), d = NORTH_ARROW_EXTENT + HANDLE_OFFSET_PX / Math.max(zoom, 1e-6);
  return { x: p.x + n.x * d, y: p.y + n.y * d };
}

/** What a press at `wp` grabs: the rotate handle (only while selected), the symbol itself, or nothing. */
export function hitTestNorthArrow(wp: Point, p: NorthArrowPlacement | null, zoom: number, selected: boolean): 'rotate' | 'body' | null {
  if (!p) return null;
  const px = 1 / Math.max(zoom, 1e-6);
  if (selected) {
    const h = northRotateHandle(p, zoom);
    if (Math.hypot(wp.x - h.x, wp.y - h.y) <= 12 * px) return 'rotate';
  }
  const g = northArrowGeometry(p);
  if (Math.hypot(wp.x - p.x, wp.y - p.y) <= Math.max(NORTH_ARROW_RADIUS + 4 * px, 14 * px)) return 'body';
  if (Math.hypot(wp.x - g.label.x, wp.y - g.label.y) <= Math.max(g.label.size * 0.7, 10 * px)) return 'body';
  return null;
}

/** Draw the symbol on a plan canvas: the editor (with its palette) or an export, the PDF and the print sheet (light). */
export function drawNorthArrow(cs: CanvasState, p: NorthArrowPlacement | null, options: { selected?: boolean; showAngle?: boolean } = {}): void {
  if (!p) return;
  const { ctx, zoom } = cs, g = northArrowGeometry(p), ink = cs.palette ? paletteOf(cs).caption : NORTH_ARROW_INK;
  const s = (q: Point) => worldToScreen(cs, q.x, q.y);
  const path = (points: Point[]) => {
    ctx.beginPath();
    points.forEach((q, i) => { const sp = s(q); if (i) ctx.lineTo(sp.x, sp.y); else ctx.moveTo(sp.x, sp.y); });
    ctx.closePath();
  };
  ctx.save();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = ink; ctx.fillStyle = ink;
  ctx.lineWidth = Math.max(1, 1.5 * zoom); ctx.lineJoin = 'round';
  const c = s(g.centre);
  ctx.beginPath(); ctx.arc(c.x, c.y, g.radius * zoom, 0, Math.PI * 2); ctx.stroke();
  path(g.west); ctx.fill(); ctx.stroke();
  path(g.east); ctx.stroke();
  const label = s(g.label);
  ctx.font = `bold ${Math.max(8, g.label.size * zoom)}px sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', label.x, label.y);
  if (options.selected) {
    const h = s(northRotateHandle(p, zoom)), edge = s({ x: p.x + (g.tip.x - p.x) * 2, y: p.y + (g.tip.y - p.y) * 2 });
    ctx.strokeStyle = '#3b82f6'; ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(c.x, c.y, NORTH_ARROW_EXTENT * zoom, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(edge.x, edge.y); ctx.lineTo(h.x, h.y); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(h.x, h.y, HANDLE_RADIUS_PX, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  if (options.showAngle) {
    const text = `${p.angle}°`;
    ctx.font = 'bold 13px sans-serif';
    const w = ctx.measureText(text).width + 14, y = c.y + NORTH_ARROW_EXTENT * zoom + 18;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.roundRect(c.x - w / 2, y - 11, w, 22, 4); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, c.x, y);
  }
  ctx.restore();
}

const fixed = (value: number) => String(Math.round(value * 100) / 100);

/** The symbol as SVG, with plan coordinates shifted by (dx, dy) as the SVG export shifts everything else. */
export function northArrowSvg(p: NorthArrowPlacement | null, dx = 0, dy = 0): string {
  if (!p) return '';
  const g = northArrowGeometry(p);
  const points = (list: Point[]) => list.map(q => `${fixed(q.x + dx)},${fixed(q.y + dy)}`).join(' ');
  return `  <g id="north-arrow" data-north-angle="${p.angle}" stroke="${NORTH_ARROW_INK}" stroke-width="1.5" stroke-linejoin="round" fill="none">\n`
    + `    <circle cx="${fixed(g.centre.x + dx)}" cy="${fixed(g.centre.y + dy)}" r="${g.radius}"/>\n`
    + `    <polygon points="${points(g.west)}" fill="${NORTH_ARROW_INK}"/>\n`
    + `    <polygon points="${points(g.east)}"/>\n`
    + `    <text x="${fixed(g.label.x + dx)}" y="${fixed(g.label.y + dy)}" text-anchor="middle" dominant-baseline="central" font-size="${g.label.size}" font-family="sans-serif" font-weight="bold" fill="${NORTH_ARROW_INK}" stroke="none">N</text>\n`
    + '  </g>\n';
}

/** The part of dxf-writer's Drawing the symbol needs. */
export interface NorthArrowDxfTarget {
  addLayer(name: string, color: number, lineType: string): unknown;
  setActiveLayer(name: string): unknown;
  drawCircle(x: number, y: number, r: number): unknown;
  drawPolyline(points: [number, number][], closed?: boolean): unknown;
  drawLine(x1: number, y1: number, x2: number, y2: number): unknown;
  drawText(x: number, y: number, height: number, rotation: number, value: string, horizontal?: any, vertical?: any): unknown;
}

/** The symbol as CAD linework on its own NORTH layer (y flipped, as in the rest of the DXF). The filled half is hatched. */
export function drawNorthArrowDxf(d: NorthArrowDxfTarget, p: NorthArrowPlacement | null): void {
  if (!p) return;
  const g = northArrowGeometry(p);
  d.addLayer('NORTH', 7, 'CONTINUOUS');
  d.setActiveLayer('NORTH');
  d.drawCircle(g.centre.x, -g.centre.y, g.radius);
  for (const half of [g.west, g.east]) d.drawPolyline(half.map(q => [q.x, -q.y] as [number, number]), true);
  // Lines from the tip across the filled half stand in for the solid fill.
  const [tip, corner, notch] = g.west;
  for (const t of [0.25, 0.5, 0.75]) {
    d.drawLine(tip.x, -tip.y, corner.x + (notch.x - corner.x) * t, -(corner.y + (notch.y - corner.y) * t));
  }
  d.drawText(g.label.x, -g.label.y, g.label.size * 0.8, 0, 'N', 'center', 'middle');
}
