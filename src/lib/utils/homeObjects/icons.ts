import { circle, line, plate, tint, type SetIconDrawer } from '../setObjects/kit2d';
import { setIconDrawers } from '../setObjects/icons';

/**
 * Plan symbols of General (home) objects that are drawn outside furnitureIcons.ts, which is at its
 * size limit. Same rules as setObjects/kit2d.ts: the drawer fills (−w/2, −d/2) … (w/2, d/2), −d/2 is
 * the back, and only the commands the SVG and DXF exports record may be used. No three.js here.
 */

/**
 * The corner sofa's layout as shares of its width and depth, read from the bundled model
 * (static/models/loungeSofaCorner.glb; tests/home-objects.test.ts compares the two): the long run
 * lies along the back with an arm at its left end, the return comes forward on the right with an
 * arm at its front end, and the front-left of the box is open floor.
 */
export const CORNER_SOFA = { back: 0.1, arm: 0.1, runDepth: 0.45, returnStart: 0.55 } as const;

const drawCornerSofa: SetIconDrawer = (ctx, w, d, color) => {
  const { back, arm, runDepth, returnStart } = CORNER_SOFA;
  const left = -w / 2, top = -d / 2, right = w / 2, bottom = d / 2;
  const notchX = left + w * returnStart, notchY = top + d * runDepth;
  const seatLeft = left + w * arm, seatTop = top + d * back, seatRight = right - w * back, seatBottom = bottom - d * arm;
  // Seat: one L-shaped cushion area.
  ctx.fillStyle = tint(color, '40');
  ctx.beginPath();
  ctx.moveTo(seatLeft, seatTop); ctx.lineTo(seatRight, seatTop); ctx.lineTo(seatRight, seatBottom);
  ctx.lineTo(notchX, seatBottom); ctx.lineTo(notchX, notchY); ctx.lineTo(seatLeft, notchY);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Backs along the top and down the right side.
  ctx.fillStyle = tint(color, '60');
  plate(ctx, left, top, w, d * back, 3);
  plate(ctx, seatRight, seatTop, w * back, d * (1 - back), 3);
  // Arms: left end of the long run, front end of the return.
  ctx.fillStyle = tint(color, '80');
  plate(ctx, left, seatTop, w * arm, notchY - seatTop);
  plate(ctx, notchX, seatBottom, seatRight - notchX, d * arm);
  // Cushion seams.
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.5;
  line(ctx, (seatLeft + notchX) / 2, seatTop, (seatLeft + notchX) / 2, notchY);
  line(ctx, notchX, seatTop, notchX, notchY);
  line(ctx, notchX, notchY, seatRight, notchY);
  line(ctx, notchX, (notchY + seatBottom) / 2, seatRight, (notchY + seatBottom) / 2);
};

/** Where the bidet's parts sit, shared with its 3D shape (homeObjects/models.ts). */
export const BIDET = { deckHalfWidth: 0.36, deckDepth: 0.22, tapZ: -0.4, handleX: 0.2 } as const;

const drawBidet: SetIconDrawer = (ctx, w, d, _color, paper) => {
  const { deckHalfWidth, deckDepth, tapZ, handleX } = BIDET;
  // Tap deck against the wall.
  plate(ctx, -w * deckHalfWidth, -d / 2, w * deckHalfWidth * 2, d * deckDepth, 2);
  // Bowl: an oval as wide and as deep as the footprint, over an opaque backing so the deck does not show through.
  const body = ctx.fillStyle;
  for (const fill of [paper, body]) {
    ctx.fillStyle = fill;
    ctx.beginPath(); ctx.ellipse(0, 0, w / 2, d / 2, 0, 0, Math.PI * 2); ctx.closePath();
    ctx.fill();
  }
  ctx.stroke();
  // Basin and drain.
  const basinY = d * 0.07;
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.ellipse(0, basinY, w * 0.33, d * 0.31, 0, 0, Math.PI * 2); ctx.closePath();
  ctx.fill(); ctx.stroke();
  circle(ctx, 0, basinY + d * 0.06, Math.min(w, d) * 0.04, false);
  // Mixer tap on the deck with a handle either side; the spout points into the basin.
  ctx.fillStyle = body;
  const r = Math.min(w, d) * 0.055;
  circle(ctx, -w * handleX, d * tapZ, r * 0.8);
  circle(ctx, w * handleX, d * tapZ, r * 0.8);
  circle(ctx, 0, d * tapZ, r);
  line(ctx, 0, d * tapZ, 0, d * (tapZ + 0.16));
};

/** Wall panel radiator: a shallow finned body with its valve at one end. */
const drawRadiatorWall: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  const fins = Math.max(5, Math.round(w / 6));
  for (let i = 1; i < fins; i++) line(ctx, -w / 2 + w * i / fins, -d / 2, -w / 2 + w * i / fins, d / 2);
  ctx.fillStyle = color;
  circle(ctx, w / 2 - Math.min(w, d) * 0.1, d * 0.15, Math.min(w, d) * 0.08);
};

/** Towel radiator: rails at both ends with rungs across, seen from above. */
const drawTowelRadiator: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  for (const side of [-1, 1]) line(ctx, side * w * 0.43, -d / 2, side * w * 0.43, d / 2);
  for (let i = 1; i < 3; i++) line(ctx, -w * 0.43, -d / 2 + d * i / 3, w * 0.43, -d / 2 + d * i / 3);
  ctx.fillStyle = color;
  circle(ctx, w * 0.43, d * 0.25, Math.min(w, d) * 0.07);
};

export const homeIconDrawers: Record<string, SetIconDrawer> = {
  sofa_l: drawCornerSofa,
  bidet: drawBidet,
  radiator_wall: drawRadiatorWall,
  towel_radiator: drawTowelRadiator,
};

/** Whether the object's plan symbol and 3D shape are drawn here; one without a model file gets its preview from that shape. */
export const isHomeDrawn = (catalogId: string) => Object.hasOwn(homeIconDrawers, catalogId);

/** Every plan symbol kept outside furnitureIcons.ts, by catalog id: these and the Commercial and Scientific sets. */
export const drawnIconDrawers: Record<string, SetIconDrawer> = { ...homeIconDrawers, ...setIconDrawers };
