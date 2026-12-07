/**
 * Placing the background (tracing) image: hit testing, reference points and the two-point fit.
 *
 * A BackgroundImage is drawn centred on `position`, `scale` centimetres per image pixel, turned
 * `rotation` degrees about its centre. World y grows downwards, as on the rulers, so the image's
 * lower left corner is at local (-width/2, +height/2).
 */
import type { BackgroundImage, Point } from '$lib/models/types';

export interface ImageSize { width: number; height: number }
export type BackgroundPlacement = Pick<BackgroundImage, 'position' | 'scale' | 'rotation'>;
export type BackgroundAnchor = 'lowerLeft' | 'center';

/** Points of a fit in progress: two on the image, then the two plan points they belong on. */
export const FIT_POINT_COUNT = 4;

const ANCHORS: Record<BackgroundAnchor, Point> = { lowerLeft: { x: -0.5, y: 0.5 }, center: { x: 0, y: 0 } };

function turn(v: Point, degrees: number): Point {
  const a = degrees * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
  return { x: v.x * cos - v.y * sin, y: v.x * sin + v.y * cos };
}

/** Degrees in (-180, 180], without the noise a sum of angles leaves behind. */
export function normalizeRotation(degrees: number): number {
  let d = degrees % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  d = Math.round(d * 1e6) / 1e6;
  return d === 0 ? 0 : d;
}

/** Where a reference point of the image is on the plan. */
export function backgroundAnchorPoint(bg: BackgroundPlacement, size: ImageSize, anchor: BackgroundAnchor): Point {
  const local = ANCHORS[anchor];
  const offset = turn({ x: local.x * size.width * bg.scale, y: local.y * size.height * bg.scale }, bg.rotation);
  return { x: bg.position.x + offset.x, y: bg.position.y + offset.y };
}

/** The image position (its centre) that puts a reference point at `target`. */
export function positionForAnchor(bg: BackgroundPlacement, size: ImageSize, anchor: BackgroundAnchor, target: Point): Point {
  const at = backgroundAnchorPoint(bg, size, anchor);
  return { x: bg.position.x + target.x - at.x, y: bg.position.y + target.y - at.y };
}

/** True when a plan point is on the image, whatever its rotation. */
export function backgroundContains(bg: BackgroundPlacement, size: ImageSize, point: Point): boolean {
  const local = turn({ x: point.x - bg.position.x, y: point.y - bg.position.y }, -bg.rotation);
  return Math.abs(local.x) <= size.width * bg.scale / 2 && Math.abs(local.y) <= size.height * bg.scale / 2;
}

/**
 * Scale, turn and move the image so that the two points picked on it (`from`, plan coordinates
 * where they are now) land on the two plan points `to`. Null when either pair is one point.
 */
export function fitBackgroundToPoints(bg: BackgroundPlacement, from: readonly [Point, Point], to: readonly [Point, Point]): BackgroundPlacement | null {
  const fx = from[1].x - from[0].x, fy = from[1].y - from[0].y;
  const tx = to[1].x - to[0].x, ty = to[1].y - to[0].y;
  const fromLength = Math.hypot(fx, fy), toLength = Math.hypot(tx, ty);
  if (!(fromLength > 1e-6) || !(toLength > 1e-6)) return null;
  const factor = toLength / fromLength;
  const degrees = (Math.atan2(ty, tx) - Math.atan2(fy, fx)) * 180 / Math.PI;
  const arm = turn({ x: (bg.position.x - from[0].x) * factor, y: (bg.position.y - from[0].y) * factor }, degrees);
  const fitted = {
    position: { x: to[0].x + arm.x, y: to[0].y + arm.y },
    scale: bg.scale * factor,
    rotation: normalizeRotation(bg.rotation + degrees),
  };
  return [fitted.position.x, fitted.position.y, fitted.scale, fitted.rotation].every(Number.isFinite) && fitted.scale > 0 ? fitted : null;
}

/**
 * The scale at which the two points picked on the image are `distance` centimetres apart.
 * The image keeps its position and rotation. Null for a distance or a pair that cannot be used.
 */
export function scaleForDistance(bg: BackgroundPlacement, from: readonly [Point, Point], distance: number): number | null {
  const length = Math.hypot(from[1].x - from[0].x, from[1].y - from[0].y);
  if (!Number.isFinite(distance) || !(distance > 0) || !(length > 1e-6)) return null;
  const scale = bg.scale * distance / length;
  return Number.isFinite(scale) && scale > 0 ? scale : null;
}

/**
 * The picked points after one more click. The first two are taken where the pointer is (they
 * mark the image); the last two use the snapped plan point. A click on top of the other point
 * of its pair is ignored, because a pair needs two different points.
 */
export function addFitPoint(points: readonly Point[], raw: Point, snapped: Point, minimumSeparation: number): Point[] {
  if (points.length >= FIT_POINT_COUNT) return [...points];
  const next = points.length < 2 ? { x: raw.x, y: raw.y } : { x: snapped.x, y: snapped.y };
  const partner = points.length % 2 === 1 ? points[points.length - 1] : null;
  if (partner && Math.hypot(next.x - partner.x, next.y - partner.y) < minimumSeparation) return [...points];
  return [...points, next];
}

/** Natural pixel size of an image, for panels that do not draw it themselves. */
export function loadImageSize(source: string): Promise<ImageSize | null> {
  return new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth > 0 && image.naturalHeight > 0 ? { width: image.naturalWidth, height: image.naturalHeight } : null);
    image.onerror = () => resolve(null);
    image.src = source;
  });
}

/** Marker colours read on the light and the dark canvas; `halo` is the canvas background. */
export const FIT_IMAGE_COLOR = '#ef4444';
export const FIT_PLAN_COLOR = '#2563eb';

/**
 * Draw the points picked so far (screen coordinates): image points red, plan points blue, each
 * numbered 1 or 2 within its pair, a dashed line joining a complete pair, and a ring where the
 * next plan point would land.
 */
export function drawFitMarkers(ctx: CanvasRenderingContext2D, points: readonly Point[], halo: string, next?: Point | null) {
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  for (const start of [0, 2]) {
    const a = points[start], b = points[start + 1] ?? (start === 2 ? next : null);
    if (!a || !b) continue;
    ctx.strokeStyle = start === 0 ? FIT_IMAGE_COLOR : FIT_PLAN_COLOR;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  points.forEach((p, i) => {
    ctx.fillStyle = i < 2 ? FIT_IMAGE_COLOR : FIT_PLAN_COLOR;
    ctx.strokeStyle = halo;
    ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(i % 2 + 1), p.x, p.y + 0.5);
  });
  if (next) {
    ctx.strokeStyle = FIT_PLAN_COLOR;
    ctx.beginPath(); ctx.arc(next.x, next.y, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(next.x - 11, next.y); ctx.lineTo(next.x + 11, next.y); ctx.moveTo(next.x, next.y - 11); ctx.lineTo(next.x, next.y + 11); ctx.stroke();
  }
  ctx.restore();
}
