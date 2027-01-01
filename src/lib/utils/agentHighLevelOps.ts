import type { Floor, Project, RoomCategory, Wall } from '$lib/models/types';
import { getWallEndHeight, getWallStartHeight } from '$lib/models/types';
import { AgentOpError, findElement } from './agentOps';
import { buildBrandItemDetails, getBrandProductBySku } from './brandCatalog';
import { furnitureCatalog, getCatalogItem } from './furnitureCatalog';
import { planLineResize } from './laserApply';
import { readProject } from './projectValidation';
import { resolveRoomGeometry } from './roomDetection';
import { stairFloors } from './stairFloors';
import { openingOutlines } from './stairOpenings';
import { statedRooms } from './statedRoomArea';
import { planStatedWallResize, wallStatedLength, type WallMeasureMode } from './wallClearSpan';
import { MIN_WALL_LENGTH, wallLength, type WallEndpoint } from './wallEditing';

function uniqueId(project: Project, prefix: string): string {
  for (let i = 1; i < 100_000; i++) {
    const candidate = `${prefix}-${i}`;
    if (!findElement(project, candidate)) return candidate;
  }
  return `${prefix}-${Date.now().toString(36)}`;
}

function validateProject(next: Project): Project {
  try {
    return readProject(next);
  } catch (error) {
    throw new AgentOpError(`The result is not a valid project, nothing was changed: ${error instanceof Error ? error.message : error}`);
  }
}

export interface ResizeWallOpArgs {
  wallId: string;
  lengthCm: number;
  fixed?: WallEndpoint;
  mode?: WallMeasureMode;
}

/** Resize a wall (respecting joined corners and locks), measurement line, or dimension annotation. */
export function resizeWallOp(project: Project, args: ResizeWallOpArgs): {
  project: Project;
  kind: 'wall' | 'measurement' | 'annotation';
  id: string;
  previousLengthCm: number;
  lengthCm: number;
  changed: string[];
} {
  if (typeof args.wallId !== 'string' || !args.wallId.trim()) {
    throw new AgentOpError('wallId must be a non-empty string.');
  }
  if (!Number.isFinite(args.lengthCm) || args.lengthCm < MIN_WALL_LENGTH) {
    throw new AgentOpError(`lengthCm must be at least ${MIN_WALL_LENGTH} cm.`);
  }
  const fixed: WallEndpoint = args.fixed === 'end' ? 'end' : 'start';
  const mode: WallMeasureMode = args.mode === 'edge' ? 'edge' : 'centerline';
  const next: Project = JSON.parse(JSON.stringify(project));
  const found = findElement(next, args.wallId);
  if (!found || (found.collection !== 'walls' && found.collection !== 'measurements' && found.collection !== 'annotations')) {
    throw new AgentOpError(`No wall, measurement, or dimension line found with id "${args.wallId}".`);
  }

  if (found.collection === 'walls') {
    const floor = found.floor as Floor;
    const wall = found.item as Wall;
    let changes: Map<string, Partial<Wall>>;
    try {
      changes = planStatedWallResize(floor.walls, wall.id, args.lengthCm, fixed, mode);
    } catch (error) {
      throw new AgentOpError(error instanceof Error ? error.message : 'The wall could not be resized.');
    }
    const lockedIds = [...changes.keys()].filter((id) => floor.walls.find((w) => w.id === id)?.locked);
    if (lockedIds.length) {
      throw new AgentOpError(
        lockedIds.includes(wall.id)
          ? `Wall "${wall.id}" is locked. Unlock it to change its length.`
          : `A locked wall (${lockedIds.join(', ')}) is joined to the corner that would move.`,
      );
    }
    const previousLengthCm = Math.round(wallStatedLength(wall, floor.walls, mode) * 100) / 100;
    for (const item of floor.walls) {
      const updates = changes.get(item.id);
      if (updates) Object.assign(item, updates);
    }
    return {
      project: validateProject(next),
      kind: 'wall',
      id: wall.id,
      previousLengthCm,
      lengthCm: Math.round(args.lengthCm * 100) / 100,
      changed: [...changes.keys()],
    };
  }

  const line = found.item as { id: string; x1: number; y1: number; x2: number; y2: number };
  const previousLengthCm = Math.round(Math.hypot(line.x2 - line.x1, line.y2 - line.y1) * 100) / 100;
  let coords: { x1: number; y1: number; x2: number; y2: number };
  try {
    coords = planLineResize(line.x1, line.y1, line.x2, line.y2, args.lengthCm, fixed);
  } catch (error) {
    throw new AgentOpError(error instanceof Error ? error.message : 'The line could not be resized.');
  }
  Object.assign(line, coords);
  return {
    project: validateProject(next),
    kind: found.collection === 'measurements' ? 'measurement' : 'annotation',
    id: line.id,
    previousLengthCm,
    lengthCm: Math.round(args.lengthCm * 100) / 100,
    changed: [line.id],
  };
}

export interface CreateRoomOpArgs {
  floorId?: string;
  name?: string;
  x?: number;
  y?: number;
  widthCm: number;
  depthCm: number;
  thicknessCm?: number;
  heightCm?: number;
  floorTexture?: string;
  roomType?: RoomCategory;
}

/** Create a rectangular room with four connected walls at exact shared corners. */
export function createRoomOp(project: Project, args: CreateRoomOpArgs): {
  project: Project;
  floorId: string;
  roomId: string;
  wallIds: string[];
  areaM2: number;
} {
  if (!Number.isFinite(args.widthCm) || args.widthCm < 50) throw new AgentOpError('widthCm must be at least 50 cm.');
  if (!Number.isFinite(args.depthCm) || args.depthCm < 50) throw new AgentOpError('depthCm must be at least 50 cm.');
  const x = args.x ?? 0;
  const y = args.y ?? 0;
  if (!Number.isFinite(x) || !Number.isFinite(y)) throw new AgentOpError('x and y must be finite numbers.');
  const thickness = args.thicknessCm ?? 15;
  const height = args.heightCm ?? 280;
  if (!Number.isFinite(thickness) || thickness <= 0) throw new AgentOpError('thicknessCm must be a positive number.');
  if (!Number.isFinite(height) || height <= 0) throw new AgentOpError('heightCm must be a positive number.');

  const next: Project = JSON.parse(JSON.stringify(project));
  const floorId = args.floorId ?? next.activeFloorId;
  const floor = next.floors.find((f) => f.id === floorId);
  if (!floor) throw new AgentOpError(`No floor "${floorId}".`);

  const p0 = { x, y };
  const p1 = { x: x + args.widthCm, y };
  const p2 = { x: x + args.widthCm, y: y + args.depthCm };
  const p3 = { x, y: y + args.depthCm };

  const wallIds: string[] = [];
  const corners: Array<[typeof p0, typeof p0]> = [[p0, p1], [p1, p2], [p2, p3], [p3, p0]];
  for (const [start, end] of corners) {
    const id = uniqueId(next, 'wall');
    wallIds.push(id);
    floor.walls.push({
      id,
      start: { ...start },
      end: { ...end },
      thickness,
      height,
      startHeight: height,
      endHeight: height,
      color: '#eeeeee',
    });
  }

  const roomId = uniqueId(next, 'room');
  const areaM2 = Math.round(((args.widthCm * args.depthCm) / 10_000) * 100) / 100;
  floor.rooms.push({
    id: roomId,
    name: typeof args.name === 'string' && args.name.trim() ? args.name.trim() : 'Room',
    walls: wallIds,
    floorTexture: args.floorTexture ?? 'light-oak',
    roomType: args.roomType,
    area: areaM2,
  });

  return { project: validateProject(next), floorId: floor.id, roomId, wallIds, areaM2 };
}

export interface AddOpeningOpArgs {
  wallId: string;
  kind: 'door' | 'window';
  position?: number;
  distanceFromStartCm?: number;
  widthCm?: number;
  heightCm?: number;
  sillHeightCm?: number;
  type?: string;
  swingDirection?: 'left' | 'right';
  flipSide?: boolean;
}

/** Add a door or window to an existing wall, positioned either by ratio (0..1) or distance from wall start. */
export function addOpeningOp(project: Project, args: AddOpeningOpArgs): {
  project: Project;
  floorId: string;
  kind: 'door' | 'window';
  id: string;
  wallId: string;
  position: number;
  width: number;
  height: number;
} {
  if (args.kind !== 'door' && args.kind !== 'window') {
    throw new AgentOpError('kind must be "door" or "window".');
  }
  const next: Project = JSON.parse(JSON.stringify(project));
  const found = findElement(next, args.wallId);
  if (!found || found.collection !== 'walls') {
    throw new AgentOpError(`No wall found with id "${args.wallId}".`);
  }
  const floor = found.floor as Floor;
  const wall = found.item as Wall;
  const len = wallLength(wall);

  const width = args.widthCm ?? (args.kind === 'door' ? 90 : 120);
  const height = args.heightCm ?? (args.kind === 'door' ? 210 : 120);
  if (!Number.isFinite(width) || width <= 0 || width >= len) {
    throw new AgentOpError(`Opening width (${width} cm) must be positive and smaller than wall length (${Math.round(len * 10) / 10} cm).`);
  }
  if (!Number.isFinite(height) || height <= 0) {
    throw new AgentOpError('heightCm must be a positive number.');
  }

  let position: number;
  if (args.distanceFromStartCm !== undefined) {
    if (!Number.isFinite(args.distanceFromStartCm) || args.distanceFromStartCm < 0) {
      throw new AgentOpError('distanceFromStartCm must be a non-negative finite number.');
    }
    position = (args.distanceFromStartCm + width / 2) / len;
  } else {
    position = args.position ?? 0.5;
  }
  if (!Number.isFinite(position) || position <= 0 || position >= 1) {
    throw new AgentOpError('Opening position must fall strictly inside the wall (between 0 and 1).');
  }

  const roundedPosition = Math.round(position * 10_000) / 10_000;
  const id = uniqueId(next, args.kind);

  if (args.kind === 'door') {
    floor.doors.push({
      id,
      wallId: wall.id,
      position: roundedPosition,
      width,
      height,
      type: (args.type ?? 'single') as Floor['doors'][number]['type'],
      swingDirection: args.swingDirection === 'right' ? 'right' : 'left',
      flipSide: !!args.flipSide,
    });
  } else {
    const sillHeight = args.sillHeightCm ?? 90;
    if (!Number.isFinite(sillHeight) || sillHeight < 0) {
      throw new AgentOpError('sillHeightCm must be a non-negative finite number.');
    }
    floor.windows.push({
      id,
      wallId: wall.id,
      position: roundedPosition,
      width,
      height,
      sillHeight,
      type: (args.type ?? 'standard') as Floor['windows'][number]['type'],
    });
  }

  return {
    project: validateProject(next),
    floorId: floor.id,
    kind: args.kind,
    id,
    wallId: wall.id,
    position: roundedPosition,
    width,
    height,
  };
}

/** Compute per-floor and project totals for room areas, wall lengths/surfaces, and door/window schedules. */
export function computeAreasAndQuantities(
  project: Project,
  args: { floorId?: string; mode?: WallMeasureMode } = {},
) {
  const mode: WallMeasureMode = args.mode === 'edge' ? 'edge' : 'centerline';
  const targetFloors = args.floorId
    ? project.floors.filter((f) => f.id === args.floorId)
    : project.floors;
  if (args.floorId && !targetFloors.length) {
    throw new AgentOpError(`No floor "${args.floorId}".`);
  }

  let totalUsableAreaM2 = 0;
  let totalWallLengthM = 0;
  let totalGrossWallAreaM2 = 0;
  let totalOpeningsAreaM2 = 0;
  let totalDoors = 0;
  let totalWindows = 0;

  const floors = targetFloors.map((floor) => {
    const openings = openingOutlines(stairFloors(project, floor.id), floor.id);
    const computed = statedRooms(floor, mode, [], openings);
    const computedById = new Map(computed.map((r) => [r.id, r]));
    const rooms = (floor.rooms ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      floorOpening: !!r.floorOpening,
      areaM2: Math.round((computedById.get(r.id)?.area ?? r.area ?? 0) * 100) / 100,
    }));
    const usableAreaM2 = Math.round(rooms.filter((r) => !r.floorOpening).reduce((sum, r) => sum + r.areaM2, 0) * 100) / 100;
    const wallLengthM = Math.round((floor.walls.reduce((sum, w) => sum + wallLength(w), 0) / 100) * 100) / 100;
    const grossWallAreaM2 = Math.round(
      (floor.walls.reduce((sum, w) => sum + wallLength(w) * ((getWallStartHeight(w) + getWallEndHeight(w)) / 2), 0) / 10_000) * 100,
    ) / 100;
    const doors = floor.doors.map((d) => ({ id: d.id, wallId: d.wallId, type: d.type, widthCm: d.width, heightCm: d.height }));
    const windows = floor.windows.map((w) => ({ id: w.id, wallId: w.wallId, type: w.type, widthCm: w.width, heightCm: w.height, sillHeightCm: w.sillHeight }));
    const openingsAreaM2 = Math.round(
      (([...floor.doors, ...floor.windows].reduce((sum, item) => sum + item.width * item.height, 0)) / 10_000) * 100,
    ) / 100;
    const netWallAreaM2 = Math.round(Math.max(0, grossWallAreaM2 - openingsAreaM2) * 100) / 100;

    totalUsableAreaM2 += usableAreaM2;
    totalWallLengthM += wallLengthM;
    totalGrossWallAreaM2 += grossWallAreaM2;
    totalOpeningsAreaM2 += openingsAreaM2;
    totalDoors += doors.length;
    totalWindows += windows.length;

    return {
      floorId: floor.id,
      name: floor.name,
      usableAreaM2,
      wallLengthM,
      grossWallAreaM2,
      openingsAreaM2,
      netWallAreaM2,
      rooms,
      doors: { count: doors.length, items: doors },
      windows: { count: windows.length, items: windows },
    };
  });

  return {
    projectId: project.id,
    projectName: project.name,
    mode,
    totals: {
      usableAreaM2: Math.round(totalUsableAreaM2 * 100) / 100,
      wallLengthM: Math.round(totalWallLengthM * 100) / 100,
      grossWallAreaM2: Math.round(totalGrossWallAreaM2 * 100) / 100,
      openingsAreaM2: Math.round(totalOpeningsAreaM2 * 100) / 100,
      netWallAreaM2: Math.round(Math.max(0, totalGrossWallAreaM2 - totalOpeningsAreaM2) * 100) / 100,
      doorCount: totalDoors,
      windowCount: totalWindows,
    },
    floors,
  };
}

/** Search the furniture & symbol catalog by query and/or category. */
export function searchCatalogOp(args: { query?: string; category?: string; limit?: number } = {}) {
  const q = args.query?.trim().toLowerCase() ?? '';
  const catFilter = args.category?.trim().toLowerCase() ?? '';
  const limit = Math.min(Math.max(1, Math.floor(args.limit ?? 25)), 100);
  const categories = [...new Set(furnitureCatalog.map((item) => item.category))];
  const items = furnitureCatalog
    .filter((item) => {
      if (catFilter && item.category.toLowerCase() !== catFilter) return false;
      if (!q) return true;
      return `${item.id} ${item.name} ${item.category}`.toLowerCase().includes(q);
    })
    .slice(0, limit)
    .map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      width: item.width,
      depth: item.depth,
      height: item.height,
      symbol: !!item.symbol,
    }));
  return { count: items.length, categories, items };
}

export interface PlaceFurnitureOpArgs {
  floorId?: string;
  catalogId?: string;
  sku?: string;
  x?: number;
  y?: number;
  roomId?: string;
  rotation?: number;
  widthCm?: number;
  depthCm?: number;
  heightCm?: number;
  elevationCm?: number;
  color?: string;
  price?: number;
  link?: string;
  note?: string;
}

/** Place a catalog furniture item (or retail brand SKU) at explicit coordinates or at the centroid of a room. */
export function placeFurnitureOp(project: Project, args: PlaceFurnitureOpArgs) {
  const brandProduct = typeof args.sku === 'string' && args.sku.trim() ? getBrandProductBySku(args.sku) : undefined;
  if (typeof args.sku === 'string' && args.sku.trim() && !brandProduct) {
    throw new AgentOpError(`Unknown brand SKU "${args.sku}". Use search_brand_catalog to discover valid SKUs.`);
  }
  const effectiveCatalogId = brandProduct?.catalogId ?? args.catalogId ?? '';
  const cat = getCatalogItem(effectiveCatalogId);
  if (!cat) {
    throw new AgentOpError(`Unknown catalogId "${effectiveCatalogId}". Use search_catalog to discover valid ids.`);
  }
  const next: Project = JSON.parse(JSON.stringify(project));
  const floorId = args.floorId ?? next.activeFloorId;
  const floor = next.floors.find((f) => f.id === floorId);
  if (!floor) throw new AgentOpError(`No floor "${floorId}".`);

  let x: number;
  let y: number;
  if (typeof args.x === 'number' && Number.isFinite(args.x) && typeof args.y === 'number' && Number.isFinite(args.y)) {
    x = args.x;
    y = args.y;
  } else if (typeof args.roomId === 'string' && args.roomId) {
    const face = resolveRoomGeometry(floor).find((item) => item.room.id === args.roomId);
    if (face && face.polygon.length >= 3) {
      x = Math.round((face.polygon.reduce((s, p) => s + p.x, 0) / face.polygon.length) * 100) / 100;
      y = Math.round((face.polygon.reduce((s, p) => s + p.y, 0) / face.polygon.length) * 100) / 100;
    } else {
      const room = floor.rooms.find((r) => r.id === args.roomId);
      if (!room) throw new AgentOpError(`No room found with id "${args.roomId}".`);
      const walls = floor.walls.filter((w) => room.walls.includes(w.id));
      if (!walls.length) throw new AgentOpError(`Room "${args.roomId}" has no walls to compute its centre.`);
      x = Math.round((walls.reduce((s, w) => s + (w.start.x + w.end.x) / 2, 0) / walls.length) * 100) / 100;
      y = Math.round((walls.reduce((s, w) => s + (w.start.y + w.end.y) / 2, 0) / walls.length) * 100) / 100;
    }
  } else {
    throw new AgentOpError('Provide finite x and y coordinates, or a roomId to place at the room centre.');
  }

  const rotation = typeof args.rotation === 'number' && Number.isFinite(args.rotation) ? args.rotation : 0;
  const id = uniqueId(next, 'furn');
  const baseDetails = brandProduct ? buildBrandItemDetails(brandProduct) : {};
  const mergedDetails = {
    ...baseDetails,
    ...(typeof args.price === 'number' && Number.isFinite(args.price) && args.price > 0 ? { price: args.price } : {}),
    ...(typeof args.link === 'string' && args.link.trim() ? { link: args.link.trim() } : {}),
    ...(typeof args.note === 'string' && args.note.trim() ? { note: args.note.trim() } : {}),
  };
  const width = typeof args.widthCm === 'number' && args.widthCm > 0 ? args.widthCm : brandProduct?.width;
  const depth = typeof args.depthCm === 'number' && args.depthCm > 0 ? args.depthCm : brandProduct?.depth;
  const height = typeof args.heightCm === 'number' && args.heightCm > 0 ? args.heightCm : brandProduct?.height;
  const color = typeof args.color === 'string' && args.color.trim() ? args.color.trim() : brandProduct?.color;
  const item: Floor['furniture'][number] = {
    id,
    catalogId: cat.id,
    position: { x, y },
    rotation,
    scale: { x: 1, y: 1, z: 1 },
    ...(width !== undefined ? { width } : {}),
    ...(depth !== undefined ? { depth } : {}),
    ...(height !== undefined ? { height } : {}),
    ...(typeof args.elevationCm === 'number' && Number.isFinite(args.elevationCm) ? { elevation: args.elevationCm } : {}),
    ...(color ? { color } : {}),
    ...(Object.keys(mergedDetails).length ? { details: mergedDetails } : {}),
  };
  floor.furniture.push(item);

  return {
    project: validateProject(next),
    floorId: floor.id,
    id,
    catalogId: cat.id,
    ...(brandProduct ? { sku: brandProduct.sku, brand: brandProduct.brand } : {}),
    name: brandProduct?.name ?? cat.name,
    position: { x, y },
    rotation,
  };
}
