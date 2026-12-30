/** Automated geometric & usability audit for OpenPlan3D floor plans. */

import type { Floor, Project } from '$lib/models/types';
import { AgentOpError } from './agentOps';
import { getFurnitureSize } from './furnitureCatalog';
import { WALL_JOIN_TOLERANCE, wallLength } from './wallEditing';

export interface PlanAuditIssue {
  severity: 'error' | 'warning' | 'info';
  code: string;
  floorId: string;
  elementIds: string[];
  message: string;
}

const NEAR_MISS_MAX_CM = 25;
const DEGENERATE_WALL_CM = 10;

function furnitureRect(item: Floor['furniture'][number]) {
  const size = getFurnitureSize(item);
  const rad = ((item.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const halfW = (size.width * cos + size.depth * sin) / 2;
  const halfD = (size.width * sin + size.depth * cos) / 2;
  return {
    minX: item.position.x - halfW,
    maxX: item.position.x + halfW,
    minY: item.position.y - halfD,
    maxY: item.position.y + halfD,
    area: Math.max(0, halfW * 2) * Math.max(0, halfD * 2),
    height: size.height,
  };
}

function auditFloor(floor: Floor, issues: PlanAuditIssue[]): void {
  const wallById = new Map(floor.walls.map((w) => [w.id, w]));

  // 1. Degenerate walls
  for (const wall of floor.walls) {
    const len = wallLength(wall);
    if (len < DEGENERATE_WALL_CM) {
      issues.push({
        severity: 'warning',
        code: 'degenerate_wall',
        floorId: floor.id,
        elementIds: [wall.id],
        message: `Wall "${wall.id}" is very short (${Math.round(len * 10) / 10} cm).`,
      });
    }
  }

  // 2. Near-miss unconnected wall endpoints
  for (let i = 0; i < floor.walls.length; i++) {
    const w1 = floor.walls[i];
    for (let j = i + 1; j < floor.walls.length; j++) {
      const w2 = floor.walls[j];
      for (const e1 of ['start', 'end'] as const) {
        for (const e2 of ['start', 'end'] as const) {
          const dist = Math.hypot(w1[e1].x - w2[e2].x, w1[e1].y - w2[e2].y);
          if (dist > WALL_JOIN_TOLERANCE && dist <= NEAR_MISS_MAX_CM) {
            issues.push({
              severity: 'warning',
              code: 'unconnected_wall_endpoint',
              floorId: floor.id,
              elementIds: [w1.id, w2.id],
              message: `Wall "${w1.id}" (${e1}) and "${w2.id}" (${e2}) have a ${Math.round(dist * 10) / 10} cm gap.`,
            });
          }
        }
      }
    }
  }

  // 3. Openings exceeding host wall + 4. Overlapping openings
  const openingsByWall = new Map<string, Array<{ id: string; start: number; end: number; kind: 'door' | 'window' }>>();
  for (const [kind, list] of [['door', floor.doors], ['window', floor.windows]] as const) {
    for (const op of list) {
      const wall = wallById.get(op.wallId);
      if (!wall) continue;
      const len = wallLength(wall);
      const center = op.position * len;
      const start = center - op.width / 2;
      const end = center + op.width / 2;
      if (op.width > len + 0.5 || start < -0.5 || end > len + 0.5) {
        issues.push({
          severity: 'error',
          code: 'opening_exceeds_wall',
          floorId: floor.id,
          elementIds: [op.id, wall.id],
          message: `${kind === 'door' ? 'Door' : 'Window'} "${op.id}" extends beyond wall "${wall.id}" (${Math.round(len)} cm).`,
        });
      }
      const bucket = openingsByWall.get(wall.id) ?? [];
      bucket.push({ id: op.id, start, end, kind });
      openingsByWall.set(wall.id, bucket);
    }
  }

  for (const [wallId, items] of openingsByWall) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const overlap = Math.min(a.end, b.end) - Math.max(a.start, b.start);
        if (overlap > 1) {
          issues.push({
            severity: 'error',
            code: 'overlapping_openings',
            floorId: floor.id,
            elementIds: [a.id, b.id, wallId],
            message: `Openings "${a.id}" and "${b.id}" overlap by ${Math.round(overlap * 10) / 10} cm on wall "${wallId}".`,
          });
        }
      }
    }
  }

  // 5. Indoor rooms without any door
  const doorWallIds = new Set(floor.doors.map((d) => d.wallId));
  for (const room of floor.rooms ?? []) {
    if (room.floorOpening || room.roomType === 'outdoor') continue;
    const hasDoor = (room.walls ?? []).some((wallId) => doorWallIds.has(wallId));
    if (room.walls?.length && !hasDoor) {
      issues.push({
        severity: 'info',
        code: 'room_without_door',
        floorId: floor.id,
        elementIds: [room.id],
        message: `Room "${room.name}" has no door on its enclosing walls.`,
      });
    }
  }

  // 6. Overlapping floor-level furniture
  const solidFurniture = floor.furniture
    .filter((item) => !item.catalogId.startsWith('sym_') && (item.elevation ?? 0) < 150)
    .map((item) => ({ item, rect: furnitureRect(item) }))
    .filter(({ rect }) => rect.height > 5 && rect.area > 0);

  for (let i = 0; i < solidFurniture.length; i++) {
    const a = solidFurniture[i];
    for (let j = i + 1; j < solidFurniture.length; j++) {
      const b = solidFurniture[j];
      const ox = Math.min(a.rect.maxX, b.rect.maxX) - Math.max(a.rect.minX, b.rect.minX);
      const oy = Math.min(a.rect.maxY, b.rect.maxY) - Math.max(a.rect.minY, b.rect.minY);
      if (ox <= 0 || oy <= 0) continue;
      const overlapArea = ox * oy;
      const minArea = Math.min(a.rect.area, b.rect.area);
      if (overlapArea / minArea > 0.2) {
        issues.push({
          severity: 'warning',
          code: 'overlapping_furniture',
          floorId: floor.id,
          elementIds: [a.item.id, b.item.id],
          message: `Furniture "${a.item.id}" and "${b.item.id}" overlap significantly.`,
        });
      }
    }
  }
}

/** Run structural and layout sanity checks across one or all floors of a project. */
export function auditProjectPlan(project: Project, args: { floorId?: string } = {}) {
  const floors = args.floorId ? project.floors.filter((f) => f.id === args.floorId) : project.floors;
  if (args.floorId && !floors.length) {
    throw new AgentOpError(`No floor "${args.floorId}".`);
  }

  const issues: PlanAuditIssue[] = [];
  for (const floor of floors) auditFloor(floor, issues);

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  const score = Math.max(0, 100 - errors * 15 - warnings * 5 - infos * 2);

  return {
    projectId: project.id,
    projectName: project.name,
    score,
    summary: { errors, warnings, infos, total: issues.length },
    issues,
  };
}
