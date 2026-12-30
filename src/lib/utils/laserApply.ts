import type { Floor } from '$lib/models/types';
import { MIN_WALL_LENGTH, type WallEndpoint } from './wallEditing';
import { measuresClearSpan, wallStatedLength, type WallMeasureMode } from './wallClearSpan';
import { openingDistances } from './openingClearDistance';
import type { LaserTargetField } from './laserSurvey';

export type AuxiliaryLineSelection = { kind: 'measurement' | 'annotation'; id: string };
export type LaserTargetKind = 'wall' | 'measurement' | 'annotation' | 'door' | 'window';

export interface SelectedLineTarget {
  kind: LaserTargetKind;
  id: string;
  currentLengthCm: number;
  locked?: boolean;
  clearSpan?: boolean;
  wallId?: string;
  widthCm?: number;
  heightCm?: number;
  sillHeightCm?: number;
  distFromA?: number;
  distFromB?: number;
}

/** Return the laser-editable dimension fields supported by a given target kind. */
export function allowedFieldsForTarget(kind: LaserTargetKind): Array<Exclude<LaserTargetField, 'auto'>> {
  switch (kind) {
    case 'wall':
      return ['length', 'height'];
    case 'door':
      return ['width', 'height', 'distA', 'distB'];
    case 'window':
      return ['width', 'height', 'sillHeight', 'distA', 'distB'];
    case 'measurement':
    case 'annotation':
      return ['length'];
  }
}

/** Resolve the concrete dimension field to apply for a target, falling back to the primary field. */
export function resolveEffectiveTargetField(
  kind: LaserTargetKind,
  requested: LaserTargetField,
): Exclude<LaserTargetField, 'auto'> {
  const allowed = allowedFieldsForTarget(kind);
  if (requested !== 'auto' && allowed.includes(requested)) return requested;
  return allowed[0];
}

/** Compute updated endpoints for a straight measurement or dimension line while keeping one endpoint fixed. */
export function planLineResize(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lengthCm: number,
  fixed: WallEndpoint = 'start',
): { x1: number; y1: number; x2: number; y2: number } {
  if (![x1, y1, x2, y2].every(Number.isFinite)) {
    throw new Error('Line coordinates must be finite numbers.');
  }
  if (!Number.isFinite(lengthCm) || lengthCm < MIN_WALL_LENGTH) {
    throw new Error(`Length must be at least ${MIN_WALL_LENGTH} cm.`);
  }
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const ux = dist >= 1e-6 ? dx / dist : 1;
  const uy = dist >= 1e-6 ? dy / dist : 0;
  if (fixed === 'start') {
    return { x1, y1, x2: x1 + ux * lengthCm, y2: y1 + uy * lengthCm };
  }
  return { x1: x2 - ux * lengthCm, y1: y2 - uy * lengthCm, x2, y2 };
}

/** Resolve the currently selected wall, door, window, measurement line, or dimension annotation line on a floor. */
export function resolveSelectedLineTarget(
  floor: Floor | null,
  elementId: string | null,
  auxLine: AuxiliaryLineSelection | null,
  wallMeasureMode: WallMeasureMode,
): SelectedLineTarget | null {
  if (!floor) return null;

  if (elementId) {
    const wall = floor.walls.find((w) => w.id === elementId);
    if (wall) {
      return {
        kind: 'wall',
        id: wall.id,
        currentLengthCm: wallStatedLength(wall, floor.walls, wallMeasureMode),
        locked: !!wall.locked,
        clearSpan: measuresClearSpan(wall, wallMeasureMode),
      };
    }

    const door = floor.doors.find((d) => d.id === elementId);
    if (door) {
      const hostWall = floor.walls.find((w) => w.id === door.wallId);
      const dists = hostWall ? openingDistances(hostWall, door, floor.walls, wallMeasureMode) : null;
      return {
        kind: 'door',
        id: door.id,
        wallId: door.wallId,
        currentLengthCm: door.width,
        widthCm: door.width,
        heightCm: door.height,
        distFromA: dists?.fromA,
        distFromB: dists?.fromB,
      };
    }

    const win = floor.windows.find((w) => w.id === elementId);
    if (win) {
      const hostWall = floor.walls.find((w) => w.id === win.wallId);
      const dists = hostWall ? openingDistances(hostWall, win, floor.walls, wallMeasureMode) : null;
      return {
        kind: 'window',
        id: win.id,
        wallId: win.wallId,
        currentLengthCm: win.width,
        widthCm: win.width,
        heightCm: win.height,
        sillHeightCm: win.sillHeight,
        distFromA: dists?.fromA,
        distFromB: dists?.fromB,
      };
    }
  }

  const measurementId = auxLine?.kind === 'measurement' ? auxLine.id : elementId;
  if (measurementId) {
    const m = floor.measurements?.find((item) => item.id === measurementId);
    if (m) {
      return {
        kind: 'measurement',
        id: m.id,
        currentLengthCm: Math.hypot(m.x2 - m.x1, m.y2 - m.y1),
      };
    }
  }

  const annotationId = auxLine?.kind === 'annotation' ? auxLine.id : elementId;
  if (annotationId) {
    const a = floor.annotations?.find((item) => item.id === annotationId);
    if (a) {
      return {
        kind: 'annotation',
        id: a.id,
        currentLengthCm: Math.hypot(a.x2 - a.x1, a.y2 - a.y1),
      };
    }
  }

  return null;
}
