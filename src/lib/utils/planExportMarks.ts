import { pointInPolygon } from './hitTesting';
import { wallDimensionLabel } from './wallDimensionLabel';
import { formatLength } from '$lib/stores/settings';
import type { Floor, Point, Room, Wall } from '$lib/models/types';

/** Room fills and wall length labels shared by the PNG, SVG and PDF plan exports (issue #196). */

const ROOM_COLORS = ['#bfdbfe', '#fde68a', '#bbf7d0', '#fecaca', '#ddd6fe', '#a5f3fc', '#fed7aa'];
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** The colour the user gave the room; a room without one takes a pastel by its position in the list. */
export function exportRoomColor(room: Pick<Room, 'color'>, index: number): string {
  return room.color && HEX_COLOR.test(room.color) ? room.color : ROOM_COLORS[index % ROOM_COLORS.length];
}

/** A wall length as the exports print it: whole centimetres, or feet and inches for imperial plans (issue #200). */
export function wallLengthText(length: number, units: 'metric' | 'imperial' = 'metric'): string {
  return units === 'imperial' ? formatLength(length, 'imperial') : `${length} cm`;
}

/** Turn a text angle (degrees) so it reads from below or from the right of the sheet: above -90 and up to 90. */
export function readableTextAngle(angle: number): number {
  let turned = angle % 360;
  if (turned > 90) turned -= 180; else if (turned <= -90) turned += 180;
  if (turned > 90) turned -= 180; else if (turned <= -90) turned += 180;
  return Math.abs(turned) < 1e-6 ? 0 : turned;
}

export interface WallLengthLabel { text: string; x: number; y: number; /** degrees, text reads along the wall */ angle: number }

/** Distance from the wall face to the middle of the text. */
const LABEL_GAP = 9;

/**
 * One label per wall, beside the wall instead of on it: along the wall, outside the rooms where the
 * wall has a room on one side only (door swings open into rooms), otherwise above or left of it.
 * Curved walls keep their own outside point and stay level.
 */
export function wallLengthLabels(floor: Floor, walls: Wall[], mode: 'centerline' | 'edge', roomPolygons: Point[][], units: 'metric' | 'imperial' = 'metric'): WallLengthLabel[] {
  return walls.map(wall => {
    const { length, point } = wallDimensionLabel(wall, floor.walls, mode), text = wallLengthText(length, units);
    const dx = wall.end.x - wall.start.x, dy = wall.end.y - wall.start.y, run = Math.hypot(dx, dy);
    if (wall.curvePoint || !run) return { text, x: point.x, y: point.y, angle: 0 };
    // wallDimensionLabel lifts a straight wall's point 8 above the middle of the measured span.
    const mid = { x: point.x, y: point.y + 8 };
    let nx = -dy / run, ny = dx / run;
    // Default side: above the wall, and left of an upright one.
    if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx > 0)) { nx = -nx; ny = -ny; }
    const offset = Math.max(0, wall.thickness) / 2 + LABEL_GAP;
    const at = (side: number) => ({ x: mid.x + nx * offset * side, y: mid.y + ny * offset * side });
    const inRoom = (p: Point) => roomPolygons.some(polygon => polygon.length >= 3 && pointInPolygon(p, polygon));
    const place = inRoom(at(1)) && !inRoom(at(-1)) ? at(-1) : at(1);
    let angle = Math.atan2(dy, dx) * 180 / Math.PI;
    // Readable from below and from the right of the sheet.
    if (angle >= 90) angle -= 180; else if (angle < -90) angle += 180;
    return { text, x: place.x, y: place.y, angle: Math.abs(angle) < 1e-6 ? 0 : angle };
  });
}

/** Draw the labels last, each on a white halo, so nothing drawn earlier covers them. */
export function drawWallLengthLabels(ctx: CanvasRenderingContext2D, labels: WallLengthLabel[], offsetX: number, offsetY: number, fontPx: number): void {
  ctx.save();
  ctx.font = `${fontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'white';
  ctx.fillStyle = '#444';
  for (const label of labels) {
    ctx.save();
    ctx.translate(label.x + offsetX, label.y + offsetY);
    ctx.rotate(label.angle * Math.PI / 180);
    ctx.strokeText(label.text, 0, 0);
    ctx.fillText(label.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export function wallLengthLabelsSvg(labels: WallLengthLabel[], offsetX: number, offsetY: number): string {
  const n = (value: number) => Number(value.toFixed(2));
  let out = '';
  for (const label of labels) {
    const x = n(label.x + offsetX), y = n(label.y + offsetY);
    const turn = label.angle ? ` transform="rotate(${n(label.angle)} ${x} ${y})"` : '';
    out += `  <text data-wall-length="" x="${x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-size="11" fill="#444" stroke="white" stroke-width="3" stroke-linejoin="round" paint-order="stroke" font-family="sans-serif"${turn}>${label.text}</text>\n`;
  }
  return out;
}
