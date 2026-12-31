import { get } from 'svelte/store';
import type { Door, Point, Window as Win } from '$lib/models/types';
import {
  activeFloor,
  addColumn,
  addDoor,
  addFurniture,
  addWall,
  addWindow,
  beginUndoGroup,
  endUndoGroup,
  rotateFurniture,
  updateColumn,
  updateDoor,
  updateRoom,
  updateWall,
  updateWindow,
} from '$lib/stores/project';

export type IndustrialRoofType = 'gable' | 'monopitch' | 'flat';
export type IndustrialPresetId = 'logistics' | 'workshop' | 'agricultural';

export interface IndustrialHallConfig {
  preset: IndustrialPresetId;
  lengthM: number;
  widthM: number;
  eaveHeightM: number;
  roofType: IndustrialRoofType;
  roofSlopePct: number;
  baySpacingM: number;
  truckDoors: number;
  clerestoryWindows: boolean;
  includeOffice: boolean;
  includeEquipment: boolean;
}

export interface PlannedWall {
  start: Point;
  end: Point;
  thickness: number;
  startHeight: number;
  endHeight: number;
  color: string;
  exteriorTexture?: string;
  interiorColor?: string;
}

export interface PlannedColumn {
  position: Point;
  diameter: number;
  height: number;
}

export interface PlannedDoor {
  wallIndex: number;
  position: number;
  width: number;
  height: number;
  type: Door['type'];
}

export interface PlannedWindow {
  wallIndex: number;
  position: number;
  width: number;
  height: number;
  sillHeight: number;
  type: Win['type'];
}

export interface PlannedEquipment {
  catalogId: string;
  position: Point;
  rotation: number;
}

export interface IndustrialHallPlan {
  walls: PlannedWall[];
  columns: PlannedColumn[];
  doors: PlannedDoor[];
  windows: PlannedWindow[];
  furniture: PlannedEquipment[];
  metrics: {
    areaM2: number;
    volumeM3: number;
    ridgeHeightM: number;
    columnCount: number;
  };
}

export const INDUSTRIAL_HALL_PRESETS: Record<IndustrialPresetId, IndustrialHallConfig> = {
  logistics: {
    preset: 'logistics',
    lengthM: 20,
    widthM: 12,
    eaveHeightM: 7.5,
    roofType: 'gable',
    roofSlopePct: 15,
    baySpacingM: 5,
    truckDoors: 2,
    clerestoryWindows: true,
    includeOffice: true,
    includeEquipment: true,
  },
  workshop: {
    preset: 'workshop',
    lengthM: 16,
    widthM: 10,
    eaveHeightM: 6,
    roofType: 'gable',
    roofSlopePct: 15,
    baySpacingM: 4,
    truckDoors: 1,
    clerestoryWindows: true,
    includeOffice: true,
    includeEquipment: true,
  },
  agricultural: {
    preset: 'agricultural',
    lengthM: 24,
    widthM: 15,
    eaveHeightM: 6.5,
    roofType: 'gable',
    roofSlopePct: 15,
    baySpacingM: 6,
    truckDoors: 2,
    clerestoryWindows: true,
    includeOffice: false,
    includeEquipment: true,
  },
};

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

export function buildIndustrialHallPlan(config: IndustrialHallConfig, origin: Point): IndustrialHallPlan {
  const lengthM = clamp(config.lengthM, 8, 60);
  const widthM = clamp(config.widthM, 6, 40);
  const eaveHeightM = clamp(config.eaveHeightM, 3.5, 14);
  const roofSlopePct = clamp(config.roofSlopePct, 0, 45);
  const baySpacingM = clamp(config.baySpacingM, 3, 10);
  const truckDoors = Math.round(clamp(config.truckDoors, 0, 4));

  const L = Math.round(lengthM * 100);
  const W = Math.round(widthM * 100);
  const eaveCm = Math.round(eaveHeightM * 100);
  const x0 = Math.round(origin.x - L / 2);
  const x1 = Math.round(origin.x + L / 2);
  const y0 = Math.round(origin.y - W / 2);
  const y1 = Math.round(origin.y + W / 2);
  const cy = Math.round((y0 + y1) / 2);

  let ridgeCm = eaveCm;
  if (config.roofType === 'gable') {
    ridgeCm = eaveCm + Math.round((W / 2) * (roofSlopePct / 100));
  } else if (config.roofType === 'monopitch') {
    ridgeCm = eaveCm + Math.round(W * (roofSlopePct / 100));
  }

  const wallThickness = 25;
  const walls: PlannedWall[] = [];
  const wallBase = { thickness: wallThickness, color: '#64748b', exteriorTexture: 'concrete-block', interiorColor: '#e2e8f0' };

  // Index 0: Back (north / top) longitudinal wall
  const backH = config.roofType === 'monopitch' ? ridgeCm : eaveCm;
  walls.push({ ...wallBase, start: { x: x0, y: y0 }, end: { x: x1, y: y0 }, startHeight: backH, endHeight: backH });

  // Index 1: Front (south / bottom) longitudinal wall
  walls.push({ ...wallBase, start: { x: x1, y: y1 }, end: { x: x0, y: y1 }, startHeight: eaveCm, endHeight: eaveCm });

  if (config.roofType === 'gable') {
    // Left gable end split at ridge center
    walls.push({ ...wallBase, start: { x: x0, y: y0 }, end: { x: x0, y: cy }, startHeight: eaveCm, endHeight: ridgeCm });
    walls.push({ ...wallBase, start: { x: x0, y: cy }, end: { x: x0, y: y1 }, startHeight: ridgeCm, endHeight: eaveCm });
    // Right gable end split at ridge center
    walls.push({ ...wallBase, start: { x: x1, y: y0 }, end: { x: x1, y: cy }, startHeight: eaveCm, endHeight: ridgeCm });
    walls.push({ ...wallBase, start: { x: x1, y: cy }, end: { x: x1, y: y1 }, startHeight: ridgeCm, endHeight: eaveCm });
  } else if (config.roofType === 'monopitch') {
    // Side walls sloped from back (ridge) to front (eave)
    walls.push({ ...wallBase, start: { x: x0, y: y0 }, end: { x: x0, y: y1 }, startHeight: ridgeCm, endHeight: eaveCm });
    walls.push({ ...wallBase, start: { x: x1, y: y0 }, end: { x: x1, y: y1 }, startHeight: ridgeCm, endHeight: eaveCm });
  } else {
    walls.push({ ...wallBase, start: { x: x0, y: y0 }, end: { x: x0, y: y1 }, startHeight: eaveCm, endHeight: eaveCm });
    walls.push({ ...wallBase, start: { x: x1, y: y0 }, end: { x: x1, y: y1 }, startHeight: eaveCm, endHeight: eaveCm });
  }

  // Structural column bay grid along longitudinal walls (+ central row if wide >= 18 m)
  const columns: PlannedColumn[] = [];
  const bayCount = Math.max(2, Math.round(lengthM / baySpacingM));
  const stepX = L / bayCount;
  const colDiam = 35;
  for (let i = 0; i <= bayCount; i++) {
    const cx = Math.round(x0 + i * stepX);
    columns.push({ position: { x: cx, y: y0 + 25 }, diameter: colDiam, height: backH });
    columns.push({ position: { x: cx, y: y1 - 25 }, diameter: colDiam, height: eaveCm });
    if (widthM >= 18 && i > 0 && i < bayCount) {
      columns.push({ position: { x: cx, y: cy }, diameter: colDiam, height: ridgeCm });
    }
  }

  // Doors along front wall (index 1: goes x1 -> x0)
  const doors: PlannedDoor[] = [];
  const doorW = Math.min(420, Math.round(L * 0.28));
  const doorH = Math.min(420, Math.max(220, eaveCm - 40));
  const hasOffice = config.includeOffice && lengthM >= 12 && widthM >= 8;

  // Keep right side clear if office is placed in front-right corner
  const truckZoneStart = hasOffice ? x0 + 120 : x0 + 120;
  const truckZoneEnd = hasOffice ? x1 - 620 : x1 - 220;
  const span = Math.max(doorW + 60, truckZoneEnd - truckZoneStart);

  for (let i = 0; i < truckDoors; i++) {
    const worldX = truckZoneStart + ((i + 0.5) / truckDoors) * span;
    const t = clamp((x1 - worldX) / L, 0.08, 0.92);
    doors.push({ wallIndex: 1, position: t, width: doorW, height: doorH, type: 'garage' });
  }

  // Pedestrian entrance door near front-right corner
  const pedWorldX = x1 - (hasOffice ? 260 : 120);
  doors.push({ wallIndex: 1, position: clamp((x1 - pedWorldX) / L, 0.04, 0.96), width: 100, height: 210, type: 'single' });

  // High clerestory ribbon windows along back wall (index 0: goes x0 -> x1)
  const windows: PlannedWindow[] = [];
  if (config.clerestoryWindows) {
    const winCount = Math.max(2, Math.min(6, Math.floor(lengthM / 4)));
    const sillH = Math.max(220, eaveCm - 130);
    const winH = Math.min(90, Math.max(60, backH - sillH - 30));
    for (let i = 0; i < winCount; i++) {
      windows.push({
        wallIndex: 0,
        position: clamp((i + 0.5) / winCount, 0.08, 0.92),
        width: Math.min(220, Math.round((L / winCount) * 0.55)),
        height: winH,
        sillHeight: sillH,
        type: 'fixed',
      });
    }
  }

  // Optional corner office partition in front-right corner
  const furniture: PlannedEquipment[] = [];
  if (hasOffice) {
    const offW = 500;
    const offD = 400;
    const ox = x1 - offW;
    const oy = y1 - offD;
    const offWallIdx = walls.length;
    walls.push({
      start: { x: ox, y: y1 },
      end: { x: ox, y: oy },
      thickness: 15,
      startHeight: 280,
      endHeight: 280,
      color: '#475569',
      interiorColor: '#f8fafc',
    });
    walls.push({
      start: { x: ox, y: oy },
      end: { x: x1, y: oy },
      thickness: 15,
      startHeight: 280,
      endHeight: 280,
      color: '#475569',
      interiorColor: '#f8fafc',
    });
    doors.push({ wallIndex: offWallIdx, position: 0.45, width: 90, height: 210, type: 'single' });
    furniture.push(
      { catalogId: 'desk', position: { x: ox + 260, y: oy + 140 }, rotation: 0 },
      { catalogId: 'office_chair', position: { x: ox + 260, y: oy + 220 }, rotation: 180 },
      { catalogId: 'electrical_cabinet', position: { x: ox - 90, y: y0 + 80 }, rotation: 0 },
    );
  }

  // Optional preset industrial equipment placed inside clear bounds
  if (config.includeEquipment) {
    const leftSafe = x0 + 180;
    const backSafe = y0 + 140;
    if (config.preset === 'logistics') {
      furniture.push(
        { catalogId: 'industrial_pallet_rack', position: { x: leftSafe + 150, y: backSafe }, rotation: 0 },
        { catalogId: 'industrial_pallet_rack', position: { x: leftSafe + 490, y: backSafe }, rotation: 0 },
        { catalogId: 'automated_storage_asrs', position: { x: leftSafe + 900, y: backSafe + 70 }, rotation: 0 },
        { catalogId: 'light_picking_rack', position: { x: leftSafe + 100, y: backSafe + 340 }, rotation: 0 },
        { catalogId: 'loading_dock', position: { x: x0 + 260, y: y1 - 160 }, rotation: 0 },
        { catalogId: 'forklift', position: { x: x0 + L * 0.36, y: cy + 80 }, rotation: 90 },
        { catalogId: 'reach_truck', position: { x: x0 + L * 0.56, y: cy + 60 }, rotation: 0 },
        { catalogId: 'electric_pallet_jack', position: { x: x0 + L * 0.44, y: cy + 220 }, rotation: 0 },
        { catalogId: 'pallet_wrapper', position: { x: x1 - (hasOffice ? 700 : 320), y: cy + 80 }, rotation: 0 },
        { catalogId: 'fire_hose_cabinet', position: { x: x1 - 120, y: y0 + 40 }, rotation: 0 },
        { catalogId: 'safety_barrier', position: { x: x1 - (hasOffice ? 560 : 220), y: y1 - 240 }, rotation: 90 },
      );
    } else if (config.preset === 'workshop') {
      furniture.push(
        { catalogId: 'cnc_mill', position: { x: leftSafe + 160, y: backSafe + 60 }, rotation: 0 },
        { catalogId: 'metal_lathe', position: { x: leftSafe + 480, y: backSafe + 40 }, rotation: 0 },
        { catalogId: 'jib_crane', position: { x: leftSafe + 760, y: backSafe + 60 }, rotation: 0 },
        { catalogId: 'industrial_workbench', position: { x: leftSafe + 200, y: cy + 60 }, rotation: 0 },
        { catalogId: 'light_picking_rack', position: { x: leftSafe + 520, y: cy + 60 }, rotation: 0 },
        { catalogId: 'welding_booth', position: { x: x0 + L * 0.25, y: y1 - 180 }, rotation: 180 },
        { catalogId: 'scissor_lift', position: { x: x0 + L * 0.58, y: y1 - 220 }, rotation: 90 },
        { catalogId: 'industrial_compressor', position: { x: x1 - 180, y: backSafe }, rotation: 0 },
        { catalogId: 'fire_hose_cabinet', position: { x: x1 - 100, y: y0 + 40 }, rotation: 0 },
        { catalogId: 'overhead_crane', position: { x: origin.x, y: cy - 80 }, rotation: 0 },
      );
      if (!hasOffice) {
        furniture.push({ catalogId: 'electrical_cabinet', position: { x: x1 - 120, y: cy }, rotation: 270 });
      }
    } else {
      furniture.push(
        { catalogId: 'industrial_pallet_rack', position: { x: leftSafe + 150, y: backSafe }, rotation: 0 },
        { catalogId: 'cantilever_rack', position: { x: leftSafe + 520, y: backSafe }, rotation: 0 },
        { catalogId: 'heavy_shelving', position: { x: leftSafe + 160, y: backSafe + 340 }, rotation: 0 },
        { catalogId: 'light_picking_rack', position: { x: leftSafe + 480, y: backSafe + 340 }, rotation: 0 },
        { catalogId: 'storage_silo', position: { x: x1 - 200, y: backSafe + 80 }, rotation: 0 },
        { catalogId: 'waste_compactor', position: { x: x1 - 220, y: y1 - 180 }, rotation: 0 },
        { catalogId: 'forklift', position: { x: origin.x, y: cy + 120 }, rotation: 0 },
        { catalogId: 'electric_pallet_jack', position: { x: origin.x + 220, y: cy + 120 }, rotation: 0 },
        { catalogId: 'industrial_bin', position: { x: x0 + 200, y: y1 - 180 }, rotation: 0 },
      );
    }
  }

  const areaM2 = Math.round(lengthM * widthM * 10) / 10;
  const avgHeightM = config.roofType === 'flat' ? eaveHeightM : (eaveHeightM + ridgeCm / 100) / 2;
  const volumeM3 = Math.round(areaM2 * avgHeightM);

  return {
    walls,
    columns,
    doors,
    windows,
    furniture,
    metrics: {
      areaM2,
      volumeM3,
      ridgeHeightM: Math.round(ridgeCm) / 100,
      columnCount: columns.length,
    },
  };
}

export function placeIndustrialHall(config: IndustrialHallConfig, origin: Point): IndustrialHallPlan {
  const plan = buildIndustrialHallPlan(config, origin);
  const existingRoomIds = new Set((get(activeFloor)?.rooms ?? []).map((r) => r.id));

  beginUndoGroup();
  try {
    const wallIds: string[] = [];
    for (const w of plan.walls) {
      const id = addWall(w.start, w.end);
      updateWall(id, {
        thickness: w.thickness,
        height: Math.max(w.startHeight, w.endHeight),
        startHeight: w.startHeight,
        endHeight: w.endHeight,
        color: w.color,
        exteriorTexture: w.exteriorTexture,
        interiorColor: w.interiorColor,
      });
      wallIds.push(id);
    }

    for (const col of plan.columns) {
      const id = addColumn(col.position, 'square');
      updateColumn(id, { diameter: col.diameter, height: col.height, color: '#64748b' });
    }

    for (const d of plan.doors) {
      const wallId = wallIds[d.wallIndex];
      if (!wallId) continue;
      const id = addDoor(wallId, d.position, d.type);
      updateDoor(id, { width: d.width, height: d.height });
    }

    for (const win of plan.windows) {
      const wallId = wallIds[win.wallIndex];
      if (!wallId) continue;
      const id = addWindow(wallId, win.position, win.type);
      updateWindow(id, { width: win.width, height: win.height, sillHeight: win.sillHeight });
    }

    for (const item of plan.furniture) {
      const id = addFurniture(item.catalogId, item.position);
      if (item.rotation !== 0) rotateFurniture(id, item.rotation);
    }

    // Set concrete floor on newly formed industrial rooms
    const rooms = get(activeFloor)?.rooms ?? [];
    for (const room of rooms) {
      if (!existingRoomIds.has(room.id)) {
        updateRoom(room.id, { floorTexture: 'concrete', roomType: 'utility' });
      }
    }
  } finally {
    endUndoGroup('Placed industrial hall');
  }

  return plan;
}
