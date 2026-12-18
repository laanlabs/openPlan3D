// What a tool shows before it acts: the furniture, door or window about to be placed, the wall being
// drawn with its length and angle, a measurement or dimension in progress, and the alignment guides of
// a dragged item. Moved out of FloorPlanCanvas.svelte unchanged; drawWallInProgress was a block of draw().
import type { Editor2D } from './context';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { snapFurnitureToWall, applyTypedWallLength, snapWallEndPoint, typedWallLengthCm } from './snapping';
import { drawFurnitureIcon } from '$lib/utils/furnitureIcons';
import { wallPointAt, wallTangentAt } from './wallPoints';
import { translate, locale } from '$lib/i18n';
import { get } from 'svelte/store';
import type { FurnitureItem, Point } from '$lib/models/types';
import { formatLength } from '$lib/stores/settings';
import { drawnWallStatedLength } from '$lib/utils/wallClearSpan';

export function drawFurniturePreview(ed: Editor2D) {
  if (!ed.currentPlacingId) return;
  const cat = getCatalogItem(ed.currentPlacingId);
  if (!cat) return;

  const wallSnap = snapFurnitureToWall(ed, ed.mousePos, cat);
  ed.placementWallSnap = wallSnap;

  const pos = wallSnap ? wallSnap.position : ed.mousePos;
  const rot = wallSnap ? wallSnap.rotation : ed.currentPlacingRotation;

  const s = ed.worldToScreen(pos.x, pos.y);
  const w = cat.width * ed.zoom;
  const d = cat.depth * ed.zoom;
  const angle = (rot * Math.PI) / 180;

  if (wallSnap && ed.currentFloor) {
    const snapWall = ed.currentFloor.walls.find(wl => wl.id === wallSnap.wallId);
    if (snapWall) {
      const ws = ed.worldToScreen(snapWall.start.x, snapWall.start.y);
      const we = ed.worldToScreen(snapWall.end.x, snapWall.end.y);
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 2;
      ed.ctx.setLineDash([6, 3]);
      ed.ctx.beginPath();
      ed.ctx.moveTo(ws.x, ws.y);
      ed.ctx.lineTo(we.x, we.y);
      ed.ctx.stroke();
      ed.ctx.setLineDash([]);
    }
  }

  ed.ctx.save();
  ed.ctx.translate(s.x, s.y);
  ed.ctx.rotate(angle);
  ed.ctx.globalAlpha = 0.5;
  drawFurnitureIcon(ed.ctx, ed.currentPlacingId, w, d, ed.palette.legible(cat.color), ed.palette.legible(cat.color), ed.palette.paper);
  ed.ctx.globalAlpha = 1;
  ed.ctx.restore();
}

export function drawPlacementPreview(ed: Editor2D) {
  if (!ed.placementPreview || !ed.currentFloor) return;
  const wall = ed.currentFloor.walls.find(w => w.id === ed.placementPreview!.wallId);
  if (!wall) return;
  const t = ed.placementPreview.position;
  const wpt = wallPointAt(wall, t);
  const s = ed.worldToScreen(wpt.x, wpt.y);
  const tan = wallTangentAt(wall, t);
  const ux = tan.x, uy = tan.y;
  const nx = -uy, ny = ux;
  const isDoor = ed.placementPreview.type === 'door';
  const doorWidths: Record<string, number> = {
    single: 90, double: 150, sliding: 180, french: 150,
    pocket: 90, bifold: 180, opening: 100, garage: 240,
  };
  const itemWidth = isDoor ? (doorWidths[ed.currentDoorType] ?? 90) : 120;
  const halfW = (itemWidth / 2) * ed.zoom;
  const thickness = Math.max(wall.thickness * ed.zoom, 4);

  ed.ctx.save();
  ed.ctx.globalAlpha = 0.5;

  ed.ctx.fillStyle = ed.palette.gap;
  const gux = ux * halfW, guy = uy * halfW;
  const gnx = nx * (thickness / 2 + 1), gny = ny * (thickness / 2 + 1);
  ed.ctx.beginPath();
  ed.ctx.moveTo(s.x - gux + gnx, s.y - guy + gny);
  ed.ctx.lineTo(s.x + gux + gnx, s.y + guy + gny);
  ed.ctx.lineTo(s.x + gux - gnx, s.y + guy - gny);
  ed.ctx.lineTo(s.x - gux - gnx, s.y - guy - gny);
  ed.ctx.closePath();
  ed.ctx.fill();

  if (isDoor) {
    // Openings and garage doors have no swing — show the gap and a panel line
    const noSwing = ed.currentDoorType === 'opening' || ed.currentDoorType === 'garage';
    if (!noSwing) {
      const wallAngle = Math.atan2(uy, ux);
      const r = itemWidth * ed.zoom;
      const hingeX = s.x - ux * halfW;
      const hingeY = s.y - uy * halfW;
      const startAngle = wallAngle + Math.PI;
      const endAngle = startAngle + Math.PI / 2;
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 1;
      ed.ctx.beginPath();
      ed.ctx.arc(hingeX, hingeY, r, Math.min(startAngle, endAngle), Math.max(startAngle, endAngle));
      ed.ctx.stroke();
      ed.ctx.lineWidth = 2.5;
      ed.ctx.beginPath();
      ed.ctx.moveTo(hingeX, hingeY);
      ed.ctx.lineTo(hingeX + r * Math.cos(endAngle), hingeY + r * Math.sin(endAngle));
      ed.ctx.stroke();
    } else if (ed.currentDoorType === 'garage') {
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 2.5;
      ed.ctx.beginPath();
      ed.ctx.moveTo(s.x - ux * halfW, s.y - uy * halfW);
      ed.ctx.lineTo(s.x + ux * halfW, s.y + uy * halfW);
      ed.ctx.stroke();
    }
    ed.ctx.lineWidth = 1.5;
    ed.ctx.strokeStyle = '#3b82f6';
    const jamb = thickness / 2 + 2;
    for (const sign of [-1, 1]) {
      const jx = s.x + ux * halfW * sign;
      const jy = s.y + uy * halfW * sign;
      ed.ctx.beginPath();
      ed.ctx.moveTo(jx + nx * jamb, jy + ny * jamb);
      ed.ctx.lineTo(jx - nx * jamb, jy - ny * jamb);
      ed.ctx.stroke();
    }
  } else {
    ed.ctx.strokeStyle = '#3b82f6';
    ed.ctx.lineWidth = 2;
    for (const off of [-2, 0, 2]) {
      const ox = nx * off, oy = ny * off;
      ed.ctx.beginPath();
      ed.ctx.moveTo(s.x - ux * halfW + ox, s.y - uy * halfW + oy);
      ed.ctx.lineTo(s.x + ux * halfW + ox, s.y + uy * halfW + oy);
      ed.ctx.stroke();
    }
  }

  ed.ctx.globalAlpha = 1;

  ed.ctx.font = 'bold 11px system-ui, sans-serif';
  const text = translate(get(locale), isDoor ? 'canvasHints.placeDoor' : 'canvasHints.placeWindow');
  const tm = ed.ctx.measureText(text);
  const tx = s.x, ty = s.y - thickness / 2 - 24;
  const pw = tm.width + 12, ph = 20;
  ed.ctx.fillStyle = '#1e293b';
  ed.ctx.beginPath();
  ed.ctx.roundRect(tx - pw / 2, ty - ph / 2, pw, ph, 4);
  ed.ctx.fill();
  ed.ctx.beginPath();
  ed.ctx.moveTo(tx - 5, ty + ph / 2);
  ed.ctx.lineTo(tx + 5, ty + ph / 2);
  ed.ctx.lineTo(tx, ty + ph / 2 + 5);
  ed.ctx.closePath();
  ed.ctx.fill();
  ed.ctx.fillStyle = '#fff';
  ed.ctx.textAlign = 'center';
  ed.ctx.textBaseline = 'middle';
  ed.ctx.fillText(text, tx, ty);

  ed.ctx.restore();

  const ws = ed.worldToScreen(wall.start.x, wall.start.y);
  const we = ed.worldToScreen(wall.end.x, wall.end.y);
  ed.ctx.strokeStyle = '#3b82f680';
  ed.ctx.lineWidth = 2;
  ed.ctx.setLineDash([6, 3]);
  ed.ctx.beginPath();
  ed.ctx.moveTo(ws.x, ws.y);
  ed.ctx.lineTo(we.x, we.y);
  ed.ctx.stroke();
  ed.ctx.setLineDash([]);
}

export function drawAlignmentGuides(ed: Editor2D, item: FurnitureItem) {
  if (!ed.currentFloor) return;
  const threshold = 5;
  for (const other of ed.currentFloor.furniture) {
    if (other.id === item.id) continue;
    const s1 = ed.worldToScreen(item.position.x, item.position.y);
    const s2 = ed.worldToScreen(other.position.x, other.position.y);
    ed.ctx.strokeStyle = '#ef4444';
    ed.ctx.lineWidth = 0.5;
    ed.ctx.setLineDash([4, 4]);
    if (Math.abs(item.position.x - other.position.x) < threshold) {
      ed.ctx.beginPath(); ed.ctx.moveTo(s1.x, 0); ed.ctx.lineTo(s1.x, ed.height); ed.ctx.stroke();
    }
    if (Math.abs(item.position.y - other.position.y) < threshold) {
      ed.ctx.beginPath(); ed.ctx.moveTo(0, s1.y); ed.ctx.lineTo(ed.width, s1.y); ed.ctx.stroke();
    }
    ed.ctx.setLineDash([]);
  }
}

export function drawMeasurement(ed: Editor2D) {
  if (!ed.measureStart) return;
  const end = ed.measureEnd ?? ed.mousePos;
  const s = ed.worldToScreen(ed.measureStart.x, ed.measureStart.y);
  const e = ed.worldToScreen(end.x, end.y);
  ed.ctx.strokeStyle = '#ef4444';
  ed.ctx.lineWidth = 1.5;
  ed.ctx.setLineDash([6, 3]);
  ed.ctx.beginPath(); ed.ctx.moveTo(s.x, s.y); ed.ctx.lineTo(e.x, e.y); ed.ctx.stroke();
  ed.ctx.setLineDash([]);

  for (const p of [s, e]) {
    ed.ctx.fillStyle = '#ef4444';
    ed.ctx.beginPath(); ed.ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ed.ctx.fill();
  }

  const dist = Math.hypot(end.x - ed.measureStart.x, end.y - ed.measureStart.y);
  const mx = (s.x + e.x) / 2;
  const my = (s.y + e.y) / 2;
  ed.ctx.fillStyle = '#ef4444';
  ed.ctx.font = 'bold 12px sans-serif';
  ed.ctx.textAlign = 'center';
  ed.ctx.textBaseline = 'bottom';
  ed.ctx.fillText(formatLength(dist, ed.dimSettings.units), mx, my - 6);
}

export function drawAnnotationPreview(ed: Editor2D) {
  if (!ed.annotationStart) return;
  const end = ed.mousePos;
  const offset = 40;
  const dx = end.x - ed.annotationStart.x, dy = end.y - ed.annotationStart.y;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;

  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;

  const d1x = ed.annotationStart.x + nx * offset, d1y = ed.annotationStart.y + ny * offset;
  const d2x = end.x + nx * offset, d2y = end.y + ny * offset;

  const s1 = ed.worldToScreen(ed.annotationStart.x, ed.annotationStart.y);
  const s2 = ed.worldToScreen(end.x, end.y);
  const sd1 = ed.worldToScreen(d1x, d1y);
  const sd2 = ed.worldToScreen(d2x, d2y);

  const color = '#6366f180';

  ed.ctx.strokeStyle = color;
  ed.ctx.lineWidth = 0.75;
  ed.ctx.beginPath();
  ed.ctx.moveTo(s1.x, s1.y);
  ed.ctx.lineTo(sd1.x, sd1.y);
  ed.ctx.moveTo(s2.x, s2.y);
  ed.ctx.lineTo(sd2.x, sd2.y);
  ed.ctx.stroke();

  ed.ctx.strokeStyle = color;
  ed.ctx.lineWidth = 1;
  ed.ctx.beginPath();
  ed.ctx.moveTo(sd1.x, sd1.y);
  ed.ctx.lineTo(sd2.x, sd2.y);
  ed.ctx.stroke();

  const dist = Math.hypot(end.x - ed.annotationStart.x, end.y - ed.annotationStart.y);
  const dimMx = (sd1.x + sd2.x) / 2;
  const dimMy = (sd1.y + sd2.y) / 2;
  ed.ctx.fillStyle = '#6366f1';
  const fontSize = Math.max(10, 11 * ed.zoom);
  ed.ctx.font = `${fontSize}px sans-serif`;
  ed.ctx.textAlign = 'center';
  ed.ctx.textBaseline = 'middle';
  ed.ctx.fillText(formatLength(dist, ed.dimSettings.units), dimMx, dimMy - 8);

  for (const p of [s1, s2]) {
    ed.ctx.fillStyle = '#6366f1';
    ed.ctx.beginPath();
    ed.ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ed.ctx.fill();
  }
}

export function drawAngleGuides(ed: Editor2D, start: Point) {
  const s = ed.worldToScreen(start.x, start.y);
  ed.ctx.strokeStyle = '#3b82f640';
  ed.ctx.lineWidth = 1;
  ed.ctx.setLineDash([4, 4]);
  const guideLen = 200;
  const angles = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -3 * Math.PI / 4, -Math.PI / 2, -Math.PI / 4];
  for (const a of angles) {
    ed.ctx.beginPath(); ed.ctx.moveTo(s.x, s.y);
    ed.ctx.lineTo(s.x + guideLen * Math.cos(a), s.y + guideLen * Math.sin(a));
    ed.ctx.stroke();
  }
  ed.ctx.setLineDash([]);
}

export function drawWallInProgress(ed: Editor2D) {
  // Wall in progress — draw close indicator at first point
  if (ed.wallSequenceFirst && ed.wallStart && ed.currentTool === 'wall' && (ed.wallStart.x !== ed.wallSequenceFirst.x || ed.wallStart.y !== ed.wallSequenceFirst.y)) {
    const fp = ed.worldToScreen(ed.wallSequenceFirst.x, ed.wallSequenceFirst.y);
    const distToFirst = Math.hypot(ed.mousePos.x - ed.wallSequenceFirst.x, ed.mousePos.y - ed.wallSequenceFirst.y);
    const isNear = distToFirst < 20;
    ed.ctx.beginPath();
    ed.ctx.arc(fp.x, fp.y, isNear ? 8 : 5, 0, Math.PI * 2);
    ed.ctx.strokeStyle = isNear ? '#3b82f6' : '#64748b';
    ed.ctx.lineWidth = isNear ? 2.5 : 1.5;
    ed.ctx.stroke();
    if (isNear) {
      ed.ctx.fillStyle = 'rgba(34, 197, 94, 0.2)';
      ed.ctx.fill();
    }
  }
  if (ed.wallStart && ed.currentTool === 'wall') {
    drawAngleGuides(ed, ed.wallStart);
    const endPt = applyTypedWallLength(ed, snapWallEndPoint(ed, ed.mousePos));
    const s = ed.worldToScreen(ed.wallStart.x, ed.wallStart.y);
    const e = ed.worldToScreen(endPt.x, endPt.y);
    const dx = e.x - s.x, dy = e.y - s.y;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      const thickness = Math.max(20 * ed.zoom, 4);
      const nx = (-dy / len) * thickness / 2;
      const ny = (dx / len) * thickness / 2;
      ed.ctx.fillStyle = '#3b82f620';
      ed.ctx.strokeStyle = '#3b82f6';
      ed.ctx.lineWidth = 1;
      ed.ctx.setLineDash([6, 4]);
      ed.ctx.beginPath();
      ed.ctx.moveTo(s.x + nx, s.y + ny); ed.ctx.lineTo(e.x + nx, e.y + ny);
      ed.ctx.lineTo(e.x - nx, e.y - ny); ed.ctx.lineTo(s.x - nx, s.y - ny);
      ed.ctx.closePath(); ed.ctx.fill(); ed.ctx.stroke();
      ed.ctx.setLineDash([]);
    }

    // Dimension label on the wall preview (pill style)
    // The length the wall's dimension line will state once placed: the clear span in Edge to edge mode (#121).
    const plen = drawnWallStatedLength(ed.wallStart, endPt, ed.currentFloor?.walls ?? [], ed.dimSettings.wallMeasureMode);
    const angle = Math.atan2(endPt.y - ed.wallStart.y, endPt.x - ed.wallStart.x) * 180 / Math.PI;
    const displayAngle = ((angle % 360) + 360) % 360;
    const dimMidX = (s.x + e.x) / 2;
    const dimMidY = (s.y + e.y) / 2;
    const typedActive = typedWallLengthCm(ed) !== null;
    const dimText = typedActive
      ? `${formatLength(plen, ed.dimSettings.units)} ⏎`
      : formatLength(plen, ed.dimSettings.units);
    const angleText = ed.shiftDown ? `${Math.round(displayAngle)}° ⇧` : `${Math.round(displayAngle)}°`;

    // Dimension pill (on the wall) — amber while an exact length is being typed
    ed.ctx.font = 'bold 11px system-ui, sans-serif';
    const dimTW = ed.ctx.measureText(dimText).width;
    const dimPW = dimTW + 12;
    const dimPH = 18;
    ed.ctx.fillStyle = typedActive ? '#b45309' : '#1e293b';
    ed.ctx.beginPath();
    ed.ctx.roundRect(dimMidX - dimPW / 2, dimMidY - dimPH / 2 - 12, dimPW, dimPH, dimPH / 2);
    ed.ctx.fill();
    ed.ctx.fillStyle = '#ffffff';
    ed.ctx.textAlign = 'center';
    ed.ctx.textBaseline = 'middle';
    ed.ctx.fillText(dimText, dimMidX, dimMidY - 12);

    // Angle indicator near cursor
    const angleTW = ed.ctx.measureText(angleText).width;
    const anglePW = angleTW + 12;
    const anglePH = 18;
    const angleX = e.x + 20;
    const angleY = e.y - 20;
    ed.ctx.fillStyle = ed.shiftDown ? '#7c3aed' : '#3b82f6';
    ed.ctx.beginPath();
    ed.ctx.roundRect(angleX - anglePW / 2, angleY - anglePH / 2, anglePW, anglePH, anglePH / 2);
    ed.ctx.fill();
    ed.ctx.fillStyle = '#ffffff';
    ed.ctx.fillText(angleText, angleX, angleY);

    // Snap indicator — green ring when snapping to existing endpoint
    if ((endPt as any).snappedToEndpoint) {
      ed.ctx.strokeStyle = '#22c55e';
      ed.ctx.lineWidth = 2.5;
      ed.ctx.beginPath();
      ed.ctx.arc(e.x, e.y, 8, 0, Math.PI * 2);
      ed.ctx.stroke();
      ed.ctx.fillStyle = '#22c55e40';
      ed.ctx.fill();
    }

    // Wall extension snap indicator — magenta ring + highlight target wall when snapping to wall segment
    if ((endPt as any).snappedToWall && (endPt as any).snappedWallId && ed.currentFloor) {
      // Draw snap point indicator
      ed.ctx.strokeStyle = '#ec4899';
      ed.ctx.lineWidth = 2.5;
      ed.ctx.beginPath();
      ed.ctx.arc(e.x, e.y, 8, 0, Math.PI * 2);
      ed.ctx.stroke();
      ed.ctx.fillStyle = '#ec489940';
      ed.ctx.fill();
      // Draw crosshair at snap point
      ed.ctx.strokeStyle = '#ec4899';
      ed.ctx.lineWidth = 1;
      ed.ctx.beginPath();
      ed.ctx.moveTo(e.x - 12, e.y); ed.ctx.lineTo(e.x + 12, e.y);
      ed.ctx.moveTo(e.x, e.y - 12); ed.ctx.lineTo(e.x, e.y + 12);
      ed.ctx.stroke();
      // Highlight the target wall
      const targetWall = ed.currentFloor.walls.find(w => w.id === (endPt as any).snappedWallId);
      if (targetWall) {
        const tw1 = ed.worldToScreen(targetWall.start.x, targetWall.start.y);
        const tw2 = ed.worldToScreen(targetWall.end.x, targetWall.end.y);
        ed.ctx.strokeStyle = '#ec4899';
        ed.ctx.lineWidth = 2;
        ed.ctx.setLineDash([6, 3]);
        ed.ctx.beginPath();
        ed.ctx.moveTo(tw1.x, tw1.y);
        ed.ctx.lineTo(tw2.x, tw2.y);
        ed.ctx.stroke();
        ed.ctx.setLineDash([]);
      }
      // "Extend to wall" tooltip
      ed.ctx.font = 'bold 10px system-ui, sans-serif';
      const extText = translate(get(locale), 'canvasHints.snapWall');
      const extTW = ed.ctx.measureText(extText).width;
      ed.ctx.fillStyle = '#ec4899';
      ed.ctx.beginPath();
      ed.ctx.roundRect(e.x - extTW / 2 - 6, e.y + 14, extTW + 12, 16, 8);
      ed.ctx.fill();
      ed.ctx.fillStyle = '#ffffff';
      ed.ctx.textAlign = 'center';
      ed.ctx.textBaseline = 'middle';
      ed.ctx.fillText(extText, e.x, e.y + 22);
    }
  }
}
