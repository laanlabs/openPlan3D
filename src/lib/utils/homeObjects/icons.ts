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

const drawMicrowave: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.38, -d * 0.32, w * 0.66, d * 0.64, 1);
  ctx.strokeStyle = color;
  line(ctx, w * 0.37, -d * 0.3, w * 0.37, d * 0.3);
  for (let i = 0; i < 2; i++) line(ctx, w * 0.2, d * (-0.18 + i * 0.2), w * 0.33, d * (-0.18 + i * 0.2));
};

const drawRangeHood: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 5; i++) line(ctx, -w * 0.38 + (w * 0.76 * i) / 5, -d * 0.32, -w * 0.38 + (w * 0.76 * i) / 5, d * 0.32);
  line(ctx, -w * 0.42, -d * 0.4, w * 0.42, -d * 0.4);
};

const drawCrib: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '60');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.44, -d * 0.36, w * 0.88, d * 0.72, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 9; i++) {
    const x = -w * 0.44 + (w * 0.88 * i) / 9;
    line(ctx, x, -d * 0.36, x, d * 0.36);
  }
  for (const y of [-d * 0.24, 0, d * 0.24]) line(ctx, -w * 0.44, y, w * 0.44, y);
};

const drawChangingTable: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.4, -d * 0.34, w * 0.8, d * 0.68, 3);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.33, d * 0.12, w * 0.33, d * 0.12);
  for (const x of [-w * 0.22, 0, w * 0.22]) circle(ctx, x, d * 0.12, Math.min(w, d) * 0.025, false);
};

const drawBathroomVanity: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.ellipse(0, -d * 0.08, w * 0.3, d * 0.26, 0, 0, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = color;
  line(ctx, 0, -d * 0.34, 0, -d * 0.2);
  line(ctx, -w * 0.1, -d * 0.34, w * 0.1, -d * 0.34);
  for (const y of [d * 0.26, d * 0.38]) line(ctx, -w * 0.32, y, w * 0.32, y);
};

const drawTowelRail: SetIconDrawer = (ctx, w, d, color) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  for (const y of [-d * 0.22, d * 0.22]) line(ctx, -w * 0.45, y, w * 0.45, y);
  ctx.lineWidth = 1;
  ctx.fillStyle = tint(color, '80');
  for (const x of [-w * 0.45, w * 0.45]) circle(ctx, x, 0, Math.min(w, d) * 0.14);
};

const drawCoatRack: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.25);
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI * 2 * i) / 6;
    line(ctx, Math.cos(angle) * w * 0.22, Math.sin(angle) * d * 0.22, Math.cos(angle) * w * 0.45, Math.sin(angle) * d * 0.45);
  }
};

const drawShoeRack: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = tint(color, 'cc');
  ctx.strokeStyle = color;
  for (const x of [-w * 0.25, w * 0.25]) {
    ctx.beginPath(); ctx.ellipse(x, 0, w * 0.17, d * 0.28, 0, 0, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
};

const drawAirConditionerIndoor: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 5; i++) line(ctx, -w * 0.4, -d * 0.35 + (d * 0.7 * i) / 5, w * 0.4, -d * 0.35 + (d * 0.7 * i) / 5);
  line(ctx, -w * 0.3, d * 0.28, w * 0.3, d * 0.28);
};

const drawAirConditionerOutdoor: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  ctx.fillStyle = tint(color, '40');
  circle(ctx, -w * 0.15, 0, Math.min(w, d) * 0.3);
  for (let i = 1; i < 4; i++) line(ctx, w * 0.2, -d * 0.34 + (d * 0.68 * i) / 4, w * 0.42, -d * 0.34 + (d * 0.68 * i) / 4);
};

const drawBoiler: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.34, -d * 0.3, w * 0.68, d * 0.34, 2);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.28, d * 0.28, w * 0.28, d * 0.28);
  line(ctx, 0, d * 0.28, 0, d * 0.42);
};

const drawThermostat: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.24);
};

const drawKitchenIsland: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 3);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.44, -d * 0.34, w * 0.88, d * 0.68, 2);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.4, 0, w * 0.4, 0);
  for (const x of [-w * 0.27, 0, w * 0.27]) circle(ctx, x, d * 0.17, Math.min(w, d) * 0.025, false);
};

const drawTallCabinet: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  for (const x of [-w * 0.23, w * 0.23]) circle(ctx, x, d * 0.3, Math.min(w, d) * 0.045, false);
  line(ctx, 0, -d * 0.45, 0, d * 0.45);
};

const drawCoffeeMaker: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  circle(ctx, 0, d * 0.1, Math.min(w, d) * 0.24);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.2, -d * 0.35, w * 0.2, -d * 0.35);
};

const drawKettle: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.38);
  line(ctx, w * 0.25, -d * 0.25, w * 0.46, -d * 0.36);
  ctx.beginPath(); ctx.arc(0, 0, Math.min(w, d) * 0.52, -Math.PI * 0.6, -Math.PI * 0.1); ctx.stroke();
};

const drawToaster: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 3);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.35, -d * 0.25, w * 0.7, d * 0.22, 1);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.2, -d * 0.14, w * 0.2, -d * 0.14);
  line(ctx, w * 0.42, -d * 0.05, w * 0.42, d * 0.22);
};

const drawMirrorCabinet: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.42, -d * 0.3, w * 0.84, d * 0.6, 1);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.28, d * 0.17, w * 0.25, -d * 0.14);
};

const drawShowerScreen: SetIconDrawer = (ctx, w, d, color) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  line(ctx, -w / 2, 0, w / 2, 0);
  ctx.lineWidth = 1;
  for (const x of [-w * 0.45, 0, w * 0.45]) circle(ctx, x, 0, Math.min(w, d) * 0.2);
};

const drawBunkBed: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.44, -d * 0.34, w * 0.88, d * 0.68, 2);
  ctx.strokeStyle = color;
  line(ctx, 0, -d * 0.34, 0, d * 0.34);
  for (const x of [-w * 0.2, w * 0.2]) plate(ctx, x - w * 0.1, -d * 0.32, w * 0.2, d * 0.2, 1);
  for (let i = 0; i < 4; i++) line(ctx, -w * 0.44, -d * 0.2 + (d * 0.4 * i) / 3, w * 0.44, -d * 0.2 + (d * 0.4 * i) / 3);
};

const drawHighChair: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  circle(ctx, 0, d * 0.05, Math.min(w, d) * 0.28);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.35, -d * 0.4, w * 0.35, -d * 0.4);
  line(ctx, 0, -d * 0.4, 0, -d * 0.15);
};

const drawConsoleTable: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.4, -d * 0.25, w * 0.8, d * 0.5, 1);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.15, -d * 0.18, w * 0.15, -d * 0.18);
  circle(ctx, 0, -d * 0.18, Math.min(w, d) * 0.035, false);
};

const drawUmbrellaStand: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.42);
  for (let i = 0; i < 3; i++) {
    const a = (Math.PI * 2 * i) / 3 - Math.PI / 2;
    line(ctx, Math.cos(a) * w * 0.18, Math.sin(a) * d * 0.18, Math.cos(a) * w * 0.34, Math.sin(a) * d * 0.34);
  }
};

const drawDryer: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  circle(ctx, 0, 0, Math.min(w, d) * 0.3);
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.18, false);
  line(ctx, w * 0.28, -d * 0.38, w * 0.4, -d * 0.38);
};

const drawLaundrySink: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.ellipse(0, d * 0.05, w * 0.32, d * 0.28, 0, 0, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = color;
  line(ctx, 0, -d * 0.38, 0, -d * 0.2);
};

const drawDryingRack: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 6; i++) line(ctx, -w * 0.42 + (w * 0.84 * i) / 6, -d * 0.4, -w * 0.42 + (w * 0.84 * i) / 6, d * 0.4);
  for (const x of [-w * 0.42, w * 0.42]) line(ctx, x, -d * 0.4, x, d * 0.4);
};

const drawIroningBoard: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  plate(ctx, -w / 2, -d * 0.38, w, d * 0.76, d * 0.32);
  line(ctx, -w * 0.38, 0, w * 0.38, 0);
  line(ctx, -w * 0.35, -d * 0.23, w * 0.35, -d * 0.23);
};

const drawSideboard: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  for (const x of [-w * 0.3, 0, w * 0.3]) plate(ctx, x - w * 0.14, -d * 0.32, w * 0.28, d * 0.64, 1);
  ctx.strokeStyle = color;
  for (const x of [-w * 0.16, w * 0.14]) {
    line(ctx, x, -d * 0.15, x, -d * 0.04);
    line(ctx, x, d * 0.04, x, d * 0.15);
  }
};

const drawWallShelf: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  for (let i = 1; i < 4; i++) line(ctx, -w * 0.4 + (w * 0.8 * i) / 4, -d * 0.4, -w * 0.4 + (w * 0.8 * i) / 4, d * 0.4);
};

const drawRoomDivider: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  for (let i = 1; i < 4; i++) line(ctx, -w * 0.4 + (w * 0.8 * i) / 4, -d * 0.5, -w * 0.4 + (w * 0.8 * i) / 4, d * 0.5);
};

const drawBlinds: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  for (let i = 1; i < 5; i++) line(ctx, -w / 2, -d * 0.4 + (d * 0.8 * i) / 5, w / 2, -d * 0.4 + (d * 0.8 * i) / 5);
};

const drawFilingCabinet: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  for (let i = 0; i < 3; i++) plate(ctx, -w * 0.35, -d * 0.38 + i * d * 0.26, w * 0.7, d * 0.2, 1);
  ctx.strokeStyle = color;
  for (let i = 0; i < 3; i++) line(ctx, -w * 0.12, -d * 0.29 + i * d * 0.26, w * 0.12, -d * 0.29 + i * d * 0.26);
};

const drawPrinter: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.28, -d * 0.38, w * 0.56, d * 0.32, 1);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.3, d * 0.2, w * 0.3, d * 0.2);
  circle(ctx, w * 0.35, -d * 0.05, Math.min(w, d) * 0.05, false);
};

const drawWhiteboard: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.44, -d * 0.3, w * 0.88, d * 0.6, 1);
  ctx.strokeStyle = color;
  line(ctx, -w * 0.3, d * 0.45, w * 0.3, d * 0.45);
};

const drawFireExtinguisher: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  circle(ctx, 0, d * 0.08, Math.min(w, d) * 0.32);
  ctx.fillStyle = color;
  circle(ctx, 0, -d * 0.3, Math.min(w, d) * 0.1);
  line(ctx, 0, -d * 0.3, w * 0.25, -d * 0.48);
};

const drawGrabBar: SetIconDrawer = (ctx, w, d, color) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  line(ctx, -w * 0.45, 0, w * 0.45, 0);
  ctx.lineWidth = 1;
  for (const x of [-w * 0.45, w * 0.45]) circle(ctx, x, 0, Math.min(w, d) * 0.25);
};

const drawSafetyGate: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 6; i++) line(ctx, -w * 0.4 + (w * 0.8 * i) / 6, -d * 0.4, -w * 0.4 + (w * 0.8 * i) / 6, d * 0.4);
  line(ctx, -w * 0.4, 0, w * 0.4, 0);
};

const drawPetBed: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, d * 0.35);
  ctx.fillStyle = paper;
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.34, d * 0.28, 0, 0, Math.PI * 2); ctx.closePath(); ctx.fill(); ctx.stroke();
};

const drawCatTree: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  ctx.strokeStyle = color;
  circle(ctx, 0, 0, Math.min(w, d) * 0.38);
  circle(ctx, -w * 0.15, -d * 0.15, Math.min(w, d) * 0.16);
  circle(ctx, w * 0.18, d * 0.12, Math.min(w, d) * 0.12);
  line(ctx, 0, 0, -w * 0.15, -d * 0.15);
  line(ctx, 0, 0, w * 0.18, d * 0.12);
};

const drawPetCarrier: SetIconDrawer = (ctx, w, d, color, paper) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 3);
  ctx.fillStyle = paper;
  plate(ctx, -w * 0.32, -d * 0.3, w * 0.64, d * 0.6, 2);
  ctx.strokeStyle = color;
  for (let i = 1; i < 4; i++) line(ctx, -w * 0.32 + (w * 0.64 * i) / 4, -d * 0.3, -w * 0.32 + (w * 0.64 * i) / 4, d * 0.3);
  line(ctx, -w * 0.2, -d * 0.5, w * 0.2, -d * 0.5);
};

const drawVentGrille: SetIconDrawer = (ctx, w, d, color) => {
  ctx.fillStyle = tint(color, '80');
  plate(ctx, -w / 2, -d / 2, w, d, 1);
  ctx.strokeStyle = color;
  for (let i = 1; i < 6; i++) line(ctx, -w * 0.42, -d * 0.45 + (d * 0.9 * i) / 6, w * 0.42, -d * 0.45 + (d * 0.9 * i) / 6);
};

export const homeIconDrawers: Record<string, SetIconDrawer> = {
  sofa_l: drawCornerSofa,
  bidet: drawBidet,
  radiator_wall: drawRadiatorWall,
  towel_radiator: drawTowelRadiator,
  microwave: drawMicrowave,
  range_hood: drawRangeHood,
  crib: drawCrib,
  changing_table: drawChangingTable,
  bathroom_vanity: drawBathroomVanity,
  towel_rail: drawTowelRail,
  coat_rack: drawCoatRack,
  shoe_rack: drawShoeRack,
  air_conditioner_indoor: drawAirConditionerIndoor,
  air_conditioner_outdoor: drawAirConditionerOutdoor,
  boiler: drawBoiler,
  thermostat: drawThermostat,
  kitchen_island: drawKitchenIsland,
  tall_cabinet: drawTallCabinet,
  coffee_maker: drawCoffeeMaker,
  kettle: drawKettle,
  toaster: drawToaster,
  mirror_cabinet: drawMirrorCabinet,
  shower_screen: drawShowerScreen,
  bunk_bed: drawBunkBed,
  high_chair: drawHighChair,
  console_table: drawConsoleTable,
  umbrella_stand: drawUmbrellaStand,
  dryer: drawDryer,
  laundry_sink: drawLaundrySink,
  drying_rack: drawDryingRack,
  ironing_board: drawIroningBoard,
  sideboard: drawSideboard,
  wall_shelf: drawWallShelf,
  room_divider: drawRoomDivider,
  blinds: drawBlinds,
  filing_cabinet: drawFilingCabinet,
  printer: drawPrinter,
  whiteboard: drawWhiteboard,
  fire_extinguisher: drawFireExtinguisher,
  grab_bar: drawGrabBar,
  safety_gate: drawSafetyGate,
  pet_bed: drawPetBed,
  cat_tree: drawCatTree,
  pet_carrier: drawPetCarrier,
  vent_grille: drawVentGrille,
};

/** Whether the object's plan symbol and 3D shape are drawn here; one without a model file gets its preview from that shape. */
export const isHomeDrawn = (catalogId: string) => Object.hasOwn(homeIconDrawers, catalogId);

/** Every plan symbol kept outside furnitureIcons.ts, by catalog id: these and the Commercial and Scientific sets. */
export const drawnIconDrawers: Record<string, SetIconDrawer> = { ...homeIconDrawers, ...setIconDrawers };
