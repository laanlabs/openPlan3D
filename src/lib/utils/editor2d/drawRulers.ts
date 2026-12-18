// The grid behind the plan and the rulers along the top and left edges of the canvas. Moved out of
// FloorPlanCanvas.svelte unchanged; the canvas, the camera and the settings come from the context.
import type { Editor2D } from './context';

export const RULER_SIZE = 24;

export const GRID = 20;

export function drawGrid(ed: Editor2D) {
  if (!ed.ctx || !ed.showGrid) return;
  const step = (ed.currentSnapToGrid ? ed.currentGridSize : GRID) * ed.zoom;
  if (step < 4) return;

  // Minor grid
  ed.ctx.strokeStyle = ed.palette.gridMinor;
  ed.ctx.lineWidth = 0.5;
  const offX = (ed.width / 2 - ed.camX * ed.zoom) % step;
  const offY = (ed.height / 2 - ed.camY * ed.zoom) % step;
  for (let x = offX; x < ed.width; x += step) {
    ed.ctx.beginPath(); ed.ctx.moveTo(x, 0); ed.ctx.lineTo(x, ed.height); ed.ctx.stroke();
  }
  for (let y = offY; y < ed.height; y += step) {
    ed.ctx.beginPath(); ed.ctx.moveTo(0, y); ed.ctx.lineTo(ed.width, y); ed.ctx.stroke();
  }

  // Major grid (every 100cm / 1m)
  const majorStep = 100 * ed.zoom;
  if (majorStep >= 20) {
    ed.ctx.strokeStyle = ed.palette.gridMajor;
    ed.ctx.lineWidth = 0.8;
    const mOffX = (ed.width / 2 - ed.camX * ed.zoom) % majorStep;
    const mOffY = (ed.height / 2 - ed.camY * ed.zoom) % majorStep;
    for (let x = mOffX; x < ed.width; x += majorStep) {
      ed.ctx.beginPath(); ed.ctx.moveTo(x, 0); ed.ctx.lineTo(x, ed.height); ed.ctx.stroke();
    }
    for (let y = mOffY; y < ed.height; y += majorStep) {
      ed.ctx.beginPath(); ed.ctx.moveTo(0, y); ed.ctx.lineTo(ed.width, y); ed.ctx.stroke();
    }
  }
}

export function rulerLabel(worldCm: number, tickStep: number, isImperial: boolean): string {
  if (isImperial) {
    const inches = worldCm / 2.54;
    const ft = inches / 12;
    if (tickStep / 2.54 >= 12) {
      // Show feet
      return `${ft % 1 === 0 ? ft.toFixed(0) : ft.toFixed(1)}'`;
    }
    return `${Math.round(inches)}"`;
  }
  // Metric
  if (tickStep >= 100) {
    const m = worldCm / 100;
    return `${worldCm % 100 === 0 ? m.toFixed(0) : m.toFixed(1)}m`;
  }
  return `${Math.round(worldCm)}`;
}

export function drawRulers(ed: Editor2D) {
  if (!ed.ctx || !ed.showRulers) return;
  const R = RULER_SIZE;
  const fontSize = 9;
  const isImperial = ed.dimSettings.units === 'imperial';
  ed.ctx.save();

  // Determine tick spacing based on zoom
  // For imperial: use inch-friendly steps (in cm equivalents)
  // For metric: use cm-friendly steps
  let tickStep: number;
  let minorDiv: number;
  let minorStep: number;

  if (isImperial) {
    // Nice steps in inches, stored as cm: 1in, 2in, 6in, 1ft, 2ft, 5ft, 10ft, 20ft, 50ft, 100ft
    const inchCm = 2.54;
    const niceInchSteps = [1, 2, 6, 12, 24, 60, 120, 240, 600, 1200, 2400];
    const niceStepsCm = niceInchSteps.map(i => i * inchCm);
    tickStep = niceStepsCm[niceStepsCm.length - 1];
    for (const s of niceStepsCm) {
      if (s * ed.zoom >= 40) { tickStep = s; break; }
    }
    const tickInches = tickStep / inchCm;
    // Minor divisions: if >= 1ft, divide by 6 (every 2in); else divide by 2
    minorDiv = tickInches >= 12 ? 6 : tickInches >= 6 ? 3 : 2;
    minorStep = tickStep / minorDiv;
  } else {
    const niceSteps = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
    tickStep = niceSteps[niceSteps.length - 1];
    for (const s of niceSteps) {
      if (s * ed.zoom >= 40) { tickStep = s; break; }
    }
    minorDiv = tickStep >= 100 ? 5 : tickStep >= 10 ? 5 : 2;
    minorStep = tickStep / minorDiv;
  }

  // Extend the largest preset at low fitted zooms, keeping tick counts bounded.
  if (tickStep * ed.zoom < 40) {
    tickStep *= 10 ** Math.ceil(Math.log10(40 / (tickStep * ed.zoom)));
    minorStep = tickStep / minorDiv;
  }

  // --- Horizontal ruler (top) ---
  ed.ctx.fillStyle = ed.palette.rulerFill;
  ed.ctx.fillRect(R, 0, ed.width - R, R);
  ed.ctx.strokeStyle = ed.palette.rulerLine;
  ed.ctx.lineWidth = 1;
  ed.ctx.beginPath(); ed.ctx.moveTo(R, R); ed.ctx.lineTo(ed.width, R); ed.ctx.stroke();

  // Ticks
  const worldLeft = ed.screenToWorld(R, 0).x;
  const worldRight = ed.screenToWorld(ed.width, 0).x;
  const startTick = Math.floor(worldLeft / minorStep) * minorStep;

  ed.ctx.fillStyle = ed.palette.rulerText;
  ed.ctx.font = `${fontSize}px sans-serif`;
  ed.ctx.textAlign = 'center';
  ed.ctx.textBaseline = 'top';

  for (let wx = startTick; wx <= worldRight; wx += minorStep) {
    const sx = ed.worldToScreen(wx, 0).x;
    if (sx < R) continue;
    const isMajor = Math.abs(wx % tickStep) < 0.01;
    const isMid = !isMajor && Math.abs(wx % (tickStep / 2)) < 0.01 && minorDiv >= 4;
    const tickH = isMajor ? R * 0.7 : isMid ? R * 0.45 : R * 0.25;

    // Highlight origin tick
    const isOrigin = Math.abs(wx) < 0.01;
    ed.ctx.strokeStyle = isOrigin ? '#ef4444' : isMajor ? ed.palette.rulerTick : ed.palette.rulerLine;
    ed.ctx.lineWidth = isOrigin ? 1.5 : isMajor ? 1 : 0.5;
    ed.ctx.beginPath();
    ed.ctx.moveTo(sx, R);
    ed.ctx.lineTo(sx, R - tickH);
    ed.ctx.stroke();

    if (isMajor) {
      ed.ctx.fillStyle = isOrigin ? '#ef4444' : ed.palette.rulerText;
      const label = isOrigin ? '0' : rulerLabel(wx, tickStep, isImperial);
      ed.ctx.fillText(label, sx, 2);
      ed.ctx.fillStyle = ed.palette.rulerText;
    }
  }

  // --- Vertical ruler (left) ---
  ed.ctx.fillStyle = ed.palette.rulerFill;
  ed.ctx.fillRect(0, R, R, ed.height - R);
  ed.ctx.strokeStyle = ed.palette.rulerLine;
  ed.ctx.lineWidth = 1;
  ed.ctx.beginPath(); ed.ctx.moveTo(R, R); ed.ctx.lineTo(R, ed.height); ed.ctx.stroke();

  const worldTop = ed.screenToWorld(0, R).y;
  const worldBottom = ed.screenToWorld(0, ed.height).y;
  const startTickY = Math.floor(worldTop / minorStep) * minorStep;

  ed.ctx.textAlign = 'right';
  ed.ctx.textBaseline = 'middle';

  for (let wy = startTickY; wy <= worldBottom; wy += minorStep) {
    const sy = ed.worldToScreen(0, wy).y;
    if (sy < R) continue;
    const isMajor = Math.abs(wy % tickStep) < 0.01;
    const isMid = !isMajor && Math.abs(wy % (tickStep / 2)) < 0.01 && minorDiv >= 4;
    const tickH = isMajor ? R * 0.7 : isMid ? R * 0.45 : R * 0.25;

    const isOrigin = Math.abs(wy) < 0.01;
    ed.ctx.strokeStyle = isOrigin ? '#ef4444' : isMajor ? ed.palette.rulerTick : ed.palette.rulerLine;
    ed.ctx.lineWidth = isOrigin ? 1.5 : isMajor ? 1 : 0.5;
    ed.ctx.beginPath();
    ed.ctx.moveTo(R, sy);
    ed.ctx.lineTo(R - tickH, sy);
    ed.ctx.stroke();

    if (isMajor) {
      const label = isOrigin ? '0' : rulerLabel(wy, tickStep, isImperial);
      ed.ctx.save();
      ed.ctx.translate(R - 3, sy);
      ed.ctx.rotate(-Math.PI / 2);
      ed.ctx.textAlign = 'center';
      ed.ctx.textBaseline = 'bottom';
      ed.ctx.fillStyle = isOrigin ? '#ef4444' : ed.palette.rulerText;
      ed.ctx.font = `${fontSize}px sans-serif`;
      ed.ctx.fillText(label, 0, 0);
      ed.ctx.restore();
    }
  }

  // Corner square with origin marker
  ed.ctx.fillStyle = ed.palette.rulerCorner;
  ed.ctx.fillRect(0, 0, R, R);
  ed.ctx.strokeStyle = ed.palette.rulerLine;
  ed.ctx.lineWidth = 1;
  ed.ctx.strokeRect(0, 0, R, R);
  // Origin crosshair in corner
  ed.ctx.strokeStyle = '#ef4444';
  ed.ctx.lineWidth = 1;
  const cx = R / 2, cy = R / 2;
  ed.ctx.beginPath();
  ed.ctx.moveTo(cx - 4, cy); ed.ctx.lineTo(cx + 4, cy);
  ed.ctx.moveTo(cx, cy - 4); ed.ctx.lineTo(cx, cy + 4);
  ed.ctx.stroke();

  // Mouse position indicators on rulers — thin line + triangle
  const mScreen = ed.worldToScreen(ed.mousePos.x, ed.mousePos.y);

  // Horizontal: thin tracking line spanning ruler height
  if (mScreen.x > R) {
    ed.ctx.strokeStyle = 'rgba(59,130,246,0.5)';
    ed.ctx.lineWidth = 1;
    ed.ctx.beginPath();
    ed.ctx.moveTo(mScreen.x, 0);
    ed.ctx.lineTo(mScreen.x, R);
    ed.ctx.stroke();
    // Triangle indicator
    ed.ctx.fillStyle = '#3b82f6';
    ed.ctx.beginPath();
    ed.ctx.moveTo(mScreen.x, R);
    ed.ctx.lineTo(mScreen.x - 3, R - 6);
    ed.ctx.lineTo(mScreen.x + 3, R - 6);
    ed.ctx.closePath();
    ed.ctx.fill();
  }

  // Vertical: thin tracking line spanning ruler width
  if (mScreen.y > R) {
    ed.ctx.strokeStyle = 'rgba(59,130,246,0.5)';
    ed.ctx.lineWidth = 1;
    ed.ctx.beginPath();
    ed.ctx.moveTo(0, mScreen.y);
    ed.ctx.lineTo(R, mScreen.y);
    ed.ctx.stroke();
    // Triangle indicator
    ed.ctx.fillStyle = '#3b82f6';
    ed.ctx.beginPath();
    ed.ctx.moveTo(R, mScreen.y);
    ed.ctx.lineTo(R - 6, mScreen.y - 3);
    ed.ctx.lineTo(R - 6, mScreen.y + 3);
    ed.ctx.closePath();
    ed.ctx.fill();
  }

  ed.ctx.restore();
}
