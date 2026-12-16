/**
 * Scale figures: people of several sizes that show how large a room or a piece of furniture is.
 * They are drawn by the app (no model files), so they need no download and carry no licence.
 * This file holds what the plan view and the 3D view share; the 3D bodies are in peopleModels3d.ts.
 */

export const PEOPLE_CATEGORY = 'People';

export interface FigureBuild {
  /** Head height as a share of body height: about 1/7.5 for an adult, more for a child. */
  head: number;
  /** Hip height as a share of body height. Children have shorter legs. */
  hip: number;
  /** Shoulder, waist and hip widths as shares of the item's width. */
  shoulder: number;
  waist: number;
  hips: number;
  seated?: boolean;
}

const adult: FigureBuild = { head: 0.132, hip: 0.5, shoulder: 0.8, waist: 0.6, hips: 0.66 };

/** Keyed by catalog id. A figure faces the front of its footprint (down the plan, +Z in 3D). */
export const figureBuilds: Record<string, FigureBuild> = {
  person_man: adult,
  person_woman: { head: 0.136, hip: 0.5, shoulder: 0.74, waist: 0.54, hips: 0.72 },
  person_tall: { ...adult, head: 0.126, hip: 0.51 },
  person_short: { ...adult, head: 0.14, hip: 0.49 },
  person_child: { head: 0.165, hip: 0.46, shoulder: 0.76, waist: 0.62, hips: 0.66 },
  person_toddler: { head: 0.22, hip: 0.4, shoulder: 0.78, waist: 0.72, hips: 0.74 },
  person_wheelchair: { ...adult, seated: true },
};

export const isFigure = (catalogId: string) => Object.hasOwn(figureBuilds, catalogId);

/** Layout of a wheelchair and its user, as shares of the footprint width (x), depth (z) and height (y). */
export const WHEELCHAIR = {
  /** Distance of each large wheel's centre plane from the middle. */
  wheelX: 0.44,
  /** Large wheel: centre behind the middle, diameter as a share of height. */
  wheelZ: -0.2, wheelDiameter: 0.45,
  seatY: 0.37, seatFront: 0.12, seatBack: -0.3, seatHalfWidth: 0.33,
  backTopY: 0.68,
  footrestZ: 0.42, footrestY: 0.1,
  /** Body height of the seated adult if they stood, as a multiple of the item's height. */
  standingHeight: 1.3,
};

type DrawFn = (ctx: CanvasRenderingContext2D, w: number, d: number, color: string) => void;

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h); ctx.lineTo(x, y + h);
  ctx.closePath();
}

function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), 0, 0, Math.PI * 2);
  ctx.closePath();
}

/** Plan view of a standing person: shoulders across the width, the head above them, a tick for the way they face. */
function drawStanding(build: FigureBuild): DrawFn {
  return (ctx, w, d, color) => {
    const shoulders = w / 2, body = d * 0.36, head = Math.min(w * (0.12 + build.head * 0.55), d * 0.42);
    const base = ctx.fillStyle;
    ellipse(ctx, 0, -d * 0.08, shoulders, body);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = color + 'b0';
    ellipse(ctx, 0, d * 0.02, head, head);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.moveTo(0, d * 0.02 + head); ctx.lineTo(0, d / 2);
    ctx.stroke();
  };
}

/** Plan view of a wheelchair user: two wheels, the seat with the person on it, and the footrest in front. */
const drawWheelchair: DrawFn = (ctx, w, d, color) => {
  const c = WHEELCHAIR, wheel = c.wheelDiameter * 1.35 * d / 2 * 0.85;
  const base = ctx.fillStyle;
  for (const side of [-1, 1]) {
    const x = side * c.wheelX * w;
    box(ctx, x - w * 0.035, c.wheelZ * d - wheel, w * 0.07, wheel * 2);
    ctx.fill(); ctx.stroke();
  }
  box(ctx, -c.seatHalfWidth * w, c.seatBack * d, c.seatHalfWidth * 2 * w, (c.seatFront - c.seatBack) * d);
  ctx.fill(); ctx.stroke();
  // Thighs and footrest
  box(ctx, -w * 0.2, c.seatFront * d, w * 0.4, (c.footrestZ - c.seatFront) * d);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-w * 0.26, c.footrestZ * d); ctx.lineTo(w * 0.26, c.footrestZ * d);
  ctx.stroke();
  // Shoulders and head
  ellipse(ctx, 0, -d * 0.16, w * 0.36, d * 0.11);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = color + 'b0';
  ellipse(ctx, 0, -d * 0.11, Math.min(w * 0.17, d * 0.1), Math.min(w * 0.17, d * 0.1));
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = base;
};

/** Plan symbols by catalog id; same contract as the drawers in furnitureIcons.ts. */
export const figureIconDrawers: Record<string, DrawFn> = Object.fromEntries(
  Object.entries(figureBuilds).map(([id, build]) => [id, build.seated ? drawWheelchair : drawStanding(build)]),
);
