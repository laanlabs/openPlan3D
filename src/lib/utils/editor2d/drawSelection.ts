// What the selection adds to the picture: the dashed box around a selected door or window, the
// distances from the selected object to the walls and to its neighbours, and the box around a
// multi-selection. Moved out of FloorPlanCanvas.svelte unchanged; drawObjectDistances and
// drawMultiSelectBox were blocks of draw().
import type { Editor2D } from './context';
import type { Wall, Door, Window as Win, Floor, Point } from '$lib/models/types';
import { get } from 'svelte/store';
import { laserFixedEndpoint, laserState } from '$lib/stores/laserMeter';
import { formatLength } from '$lib/stores/settings';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';
import { findRoomAt } from './hitTest';
import { getMultiSelectBBox } from './selection';
import { wallPointAt } from './wallPoints';

/** Dashed box around an opening, turned with its wall: the selection mark, or the door picked for a scan join. */
export function drawOpeningBox(ed: Editor2D, wall: Wall, opening: Door | Win, color: string) {
  const wpt = wallPointAt(wall, opening.position);
  const sp = ed.worldToScreen(wpt.x, wpt.y);
  const hw = (opening.width / 2) * ed.zoom + 4;
  const hh = (wall.thickness / 2) * ed.zoom + 8;
  const angle = Math.atan2(wall.end.y - wall.start.y, wall.end.x - wall.start.x);
  ed.ctx.save();
  ed.ctx.translate(sp.x, sp.y);
  ed.ctx.rotate(angle);
  ed.ctx.strokeStyle = color;
  ed.ctx.lineWidth = 1.5;
  ed.ctx.setLineDash([4, 3]);
  ed.ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
  ed.ctx.setLineDash([]);
  ed.ctx.restore();
}

export function drawObjectDistances(ed: Editor2D, floor: Floor) {
  // Object distance dimensions (from selected furniture to room boundaries)
  if (ed.showDimensions && ed.dimSettings.showObjectDistance && ed.currentSelectedId && ed.showFurniture) {
    const selFurniture = floor.furniture.find(f => f.id === ed.currentSelectedId);
    if (selFurniture) {
      const cat = getCatalogItem(selFurniture.catalogId);
      if (cat) {
        const fw = (selFurniture.width ?? cat.width) * Math.abs(selFurniture.scale?.x ?? 1);
        const fd = (selFurniture.depth ?? cat.depth) * Math.abs(selFurniture.scale?.y ?? 1);
        const fx = selFurniture.position.x;
        const fy = selFurniture.position.y;
        // AABB edges of the furniture (ignoring rotation for simplicity)
        const fLeft = fx - fw / 2;
        const fRight = fx + fw / 2;
        const fTop = fy - fd / 2;
        const fBottom = fy + fd / 2;
        
        // Find which room the furniture is in
        const furnitureRoom = findRoomAt(ed, selFurniture.position);
        
        // Collect all dimension lines (wall + furniture distances)
        type DimLine = { label: string; from: Point; to: Point; color: string; dir: 'left' | 'right' | 'top' | 'bottom' };
        const allDimensions: DimLine[] = [];
        
        // --- Wall distances ---
        if (furnitureRoom) {
          const poly = (ed.roomPolygons.get(furnitureRoom.id) ?? []);
          let rMinX = Infinity, rMaxX = -Infinity, rMinY = Infinity, rMaxY = -Infinity;
          for (const pt of poly) {
            if (pt.x < rMinX) rMinX = pt.x;
            if (pt.x > rMaxX) rMaxX = pt.x;
            if (pt.y < rMinY) rMinY = pt.y;
            if (pt.y > rMaxY) rMaxY = pt.y;
          }
          allDimensions.push(
            { label: formatLength(fLeft - rMinX, ed.dimSettings.units), from: { x: fLeft, y: fy }, to: { x: rMinX, y: fy }, color: '#f97316', dir: 'left' },
            { label: formatLength(rMaxX - fRight, ed.dimSettings.units), from: { x: fRight, y: fy }, to: { x: rMaxX, y: fy }, color: '#f97316', dir: 'right' },
            { label: formatLength(fTop - rMinY, ed.dimSettings.units), from: { x: fx, y: fTop }, to: { x: fx, y: rMinY }, color: '#f97316', dir: 'top' },
            { label: formatLength(rMaxY - fBottom, ed.dimSettings.units), from: { x: fx, y: fBottom }, to: { x: fx, y: rMaxY }, color: '#f97316', dir: 'bottom' },
          );
        }
        
        // --- Furniture-to-furniture distances ---
        // For each direction, find the nearest other furniture edge
        const otherFurniture = floor.furniture.filter(f => f.id !== selFurniture.id);
        // Track closest furniture per direction
        const closestFurn: Record<string, { dist: number; dim: DimLine }> = {};
        
        for (const other of otherFurniture) {
          const oCat = getCatalogItem(other.catalogId);
          if (!oCat) continue;
          const ow = (other.width ?? oCat.width) * Math.abs(other.scale?.x ?? 1);
          const od = (other.depth ?? oCat.depth) * Math.abs(other.scale?.y ?? 1);
          const ox = other.position.x;
          const oy = other.position.y;
          const oLeft = ox - ow / 2;
          const oRight = ox + ow / 2;
          const oTop = oy - od / 2;
          const oBottom = oy + od / 2;
          
          // Check vertical overlap (needed for left/right distances)
          const vOverlap = fBottom > oTop && fTop < oBottom;
          // Check horizontal overlap (needed for top/bottom distances)
          const hOverlap = fRight > oLeft && fLeft < oRight;
          
          const midY = Math.max(fTop, oTop) / 2 + Math.min(fBottom, oBottom) / 2;
          const midX = Math.max(fLeft, oLeft) / 2 + Math.min(fRight, oRight) / 2;
          
          // Left: other is to the left of selected
          if (vOverlap && oRight <= fLeft) {
            const gap = fLeft - oRight;
            if (!closestFurn['left'] || gap < closestFurn['left'].dist) {
              closestFurn['left'] = { dist: gap, dim: { label: formatLength(gap, ed.dimSettings.units), from: { x: fLeft, y: midY }, to: { x: oRight, y: midY }, color: '#ef4444', dir: 'left' } };
            }
          }
          // Right: other is to the right
          if (vOverlap && oLeft >= fRight) {
            const gap = oLeft - fRight;
            if (!closestFurn['right'] || gap < closestFurn['right'].dist) {
              closestFurn['right'] = { dist: gap, dim: { label: formatLength(gap, ed.dimSettings.units), from: { x: fRight, y: midY }, to: { x: oLeft, y: midY }, color: '#ef4444', dir: 'right' } };
            }
          }
          // Top: other is above
          if (hOverlap && oBottom <= fTop) {
            const gap = fTop - oBottom;
            if (!closestFurn['top'] || gap < closestFurn['top'].dist) {
              closestFurn['top'] = { dist: gap, dim: { label: formatLength(gap, ed.dimSettings.units), from: { x: midX, y: fTop }, to: { x: midX, y: oBottom }, color: '#ef4444', dir: 'top' } };
            }
          }
          // Bottom: other is below
          if (hOverlap && oTop >= fBottom) {
            const gap = oTop - fBottom;
            if (!closestFurn['bottom'] || gap < closestFurn['bottom'].dist) {
              closestFurn['bottom'] = { dist: gap, dim: { label: formatLength(gap, ed.dimSettings.units), from: { x: midX, y: fBottom }, to: { x: midX, y: oTop }, color: '#ef4444', dir: 'bottom' } };
            }
          }
        }
        
        // For each direction, use furniture-to-furniture if closer than wall, otherwise wall
        const finalDimensions: DimLine[] = [];
        const dirs: Array<'left' | 'right' | 'top' | 'bottom'> = ['left', 'right', 'top', 'bottom'];
        for (const dir of dirs) {
          const wallDim = allDimensions.find(d => d.dir === dir);
          const furnDim = closestFurn[dir];
          if (furnDim && wallDim) {
            // Show whichever is closer (furniture-to-furniture usually wins)
            const wallDist = Math.hypot(wallDim.to.x - wallDim.from.x, wallDim.to.y - wallDim.from.y);
            if (furnDim.dist < wallDist) {
              finalDimensions.push(furnDim.dim);
            } else {
              finalDimensions.push(wallDim);
            }
          } else if (furnDim) {
            finalDimensions.push(furnDim.dim);
          } else if (wallDim) {
            finalDimensions.push(wallDim);
          }
        }
        
        // --- Draw all dimension lines ---
        const fontSize = Math.max(9, 10 * ed.zoom);
        ed.ctx.font = `${fontSize}px sans-serif`;
        ed.ctx.textAlign = 'center';
        ed.ctx.textBaseline = 'middle';
        
        for (const d of finalDimensions) {
          const fromS = ed.worldToScreen(d.from.x, d.from.y);
          const toS = ed.worldToScreen(d.to.x, d.to.y);
          const dist = Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y);
          if (dist < 1) continue;
          
          // Dashed line
          ed.ctx.strokeStyle = d.color;
          ed.ctx.lineWidth = 1;
          ed.ctx.setLineDash([3, 3]);
          ed.ctx.beginPath();
          ed.ctx.moveTo(fromS.x, fromS.y);
          ed.ctx.lineTo(toS.x, toS.y);
          ed.ctx.stroke();
          ed.ctx.setLineDash([]);
          
          // Small end caps (perpendicular ticks)
          const dx = toS.x - fromS.x;
          const dy = toS.y - fromS.y;
          const len = Math.hypot(dx, dy);
          if (len > 0) {
            const nx = -dy / len;
            const ny = dx / len;
            const tickLen = 4;
            ed.ctx.strokeStyle = d.color;
            ed.ctx.lineWidth = 1;
            ed.ctx.setLineDash([]);
            for (const pt of [fromS, toS]) {
              ed.ctx.beginPath();
              ed.ctx.moveTo(pt.x - nx * tickLen, pt.y - ny * tickLen);
              ed.ctx.lineTo(pt.x + nx * tickLen, pt.y + ny * tickLen);
              ed.ctx.stroke();
            }
          }
          
          // Dimension pill at midpoint
          const mx = (fromS.x + toS.x) / 2;
          const my = (fromS.y + toS.y) / 2;
          const tw = ed.ctx.measureText(d.label).width;
          const pw = tw + 8;
          const ph = fontSize + 4;
          ed.ctx.fillStyle = d.color;
          ed.ctx.beginPath();
          ed.ctx.roundRect(mx - pw / 2, my - ph / 2, pw, ph, ph / 2);
          ed.ctx.fill();
          ed.ctx.fillStyle = '#ffffff';
          ed.ctx.fillText(d.label, mx, my);
        }
      }
    }
  }
}

export function drawMultiSelectBox(ed: Editor2D) {
  // Multi-select bounding box
  {
    const bbox = getMultiSelectBBox(ed);
    if (bbox) {
      const s1 = ed.worldToScreen(bbox.minX, bbox.minY);
      const s2 = ed.worldToScreen(bbox.maxX, bbox.maxY);
      ed.ctx.strokeStyle = '#8b5cf6';
      ed.ctx.lineWidth = 1.5;
      ed.ctx.setLineDash([6, 4]);
      ed.ctx.strokeRect(s1.x, s1.y, s2.x - s1.x, s2.y - s1.y);
      ed.ctx.setLineDash([]);
      // Light fill
      ed.ctx.fillStyle = 'rgba(139, 92, 246, 0.08)';
      ed.ctx.fillRect(s1.x, s1.y, s2.x - s1.x, s2.y - s1.y);

      // Move icon in center — 4-arrow crosshair
      const cx = (s1.x + s2.x) / 2, cy = (s1.y + s2.y) / 2;
      const r = 18; // arm length
      const ah = 6;  // arrowhead size
      ed.ctx.save();
      // Background circle
      ed.ctx.beginPath();
      ed.ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
      ed.ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ed.ctx.fill();
      ed.ctx.strokeStyle = '#8b5cf6';
      ed.ctx.lineWidth = 1.5;
      ed.ctx.stroke();
      // Draw 4 arrows
      ed.ctx.strokeStyle = '#8b5cf6';
      ed.ctx.fillStyle = '#8b5cf6';
      ed.ctx.lineWidth = 2;
      for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        // Line
        ed.ctx.beginPath();
        ed.ctx.moveTo(cx, cy);
        ed.ctx.lineTo(cx + dx * r, cy + dy * r);
        ed.ctx.stroke();
        // Arrowhead
        ed.ctx.beginPath();
        ed.ctx.moveTo(cx + dx * r, cy + dy * r);
        if (dx !== 0) {
          ed.ctx.lineTo(cx + dx * (r - ah), cy - ah);
          ed.ctx.lineTo(cx + dx * (r - ah), cy + ah);
        } else {
          ed.ctx.lineTo(cx - ah, cy + dy * (r - ah));
          ed.ctx.lineTo(cx + ah, cy + dy * (r - ah));
        }
        ed.ctx.closePath();
        ed.ctx.fill();
      }
      ed.ctx.restore();
    }
  }
}

/** Highlight the anchored endpoint (green pin) and moving direction (blue arrow) while the laser HUD is active. */
export function drawLaserAnchorIndicator(ed: Editor2D, floor: Floor) {
  const laser = get(laserState);
  if (!laser.hudOpen && laser.mode === 'disconnected') return;

  let start: Point | null = null;
  let end: Point | null = null;
  if (ed.currentSelectedId) {
    const wall = floor.walls.find(w => w.id === ed.currentSelectedId);
    if (wall) { start = wall.start; end = wall.end; }
  }
  if (!start && ed.selectedMeasurementId) {
    const m = floor.measurements?.find(item => item.id === ed.selectedMeasurementId);
    if (m) { start = { x: m.x1, y: m.y1 }; end = { x: m.x2, y: m.y2 }; }
  }
  if (!start && ed.selectedAnnotationId) {
    const a = floor.annotations?.find(item => item.id === ed.selectedAnnotationId);
    if (a) { start = { x: a.x1, y: a.y1 }; end = { x: a.x2, y: a.y2 }; }
  }
  if (!start || !end) return;

  const fixed = get(laserFixedEndpoint);
  const fixedPt = fixed === 'start' ? start : end;
  const movingPt = fixed === 'start' ? end : start;
  const sFixed = ed.worldToScreen(fixedPt.x, fixedPt.y);
  const sMoving = ed.worldToScreen(movingPt.x, movingPt.y);

  ed.ctx.save();
  // Emerald anchor pin
  ed.ctx.beginPath();
  ed.ctx.arc(sFixed.x, sFixed.y, 10, 0, Math.PI * 2);
  ed.ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
  ed.ctx.fill();
  ed.ctx.beginPath();
  ed.ctx.arc(sFixed.x, sFixed.y, 5.5, 0, Math.PI * 2);
  ed.ctx.fillStyle = '#10b981';
  ed.ctx.fill();
  ed.ctx.strokeStyle = '#ffffff';
  ed.ctx.lineWidth = 1.5;
  ed.ctx.stroke();

  // Blue directional arrow at moving end
  const dx = sMoving.x - sFixed.x;
  const dy = sMoving.y - sFixed.y;
  const len = Math.hypot(dx, dy);
  if (len > 16) {
    const ux = dx / len;
    const uy = dy / len;
    const tipX = sMoving.x + ux * 16;
    const tipY = sMoving.y + uy * 16;
    ed.ctx.strokeStyle = '#2563eb';
    ed.ctx.fillStyle = '#2563eb';
    ed.ctx.lineWidth = 2.5;
    ed.ctx.beginPath();
    ed.ctx.moveTo(sMoving.x, sMoving.y);
    ed.ctx.lineTo(tipX, tipY);
    ed.ctx.stroke();
    const head = 6;
    ed.ctx.beginPath();
    ed.ctx.moveTo(tipX, tipY);
    ed.ctx.lineTo(tipX - ux * head - uy * (head * 0.65), tipY - uy * head + ux * (head * 0.65));
    ed.ctx.lineTo(tipX - ux * head + uy * (head * 0.65), tipY - uy * head - ux * (head * 0.65));
    ed.ctx.closePath();
    ed.ctx.fill();
  }
  ed.ctx.restore();
}
