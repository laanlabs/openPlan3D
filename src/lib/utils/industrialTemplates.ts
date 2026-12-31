import type { Column, Door, Floor, FurnitureItem, Project, Wall, Window } from '$lib/models/types';
import { templateProjectName } from './defaultNames';
import { defaultFloorName } from './floors';
import type { HouseTemplate } from './houseTemplates';

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

function makeProject(name: string, floor: Floor): Project {
  return {
    id: uid(),
    name: templateProjectName(name),
    floors: [floor],
    activeFloorId: floor.id,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function makeFloor(
  walls: Wall[],
  doors: Door[],
  windows: Window[],
  furniture: FurnitureItem[],
  columns: Column[] = [],
): Floor {
  return {
    id: uid(),
    name: defaultFloorName(0),
    level: 0,
    walls,
    rooms: [],
    doors,
    windows,
    furniture,
    stairs: [],
    columns,
    guides: [],
    measurements: [],
    annotations: [],
    textAnnotations: [],
    groups: [],
  };
}

function wall(x1: number, y1: number, x2: number, y2: number, thickness = 15, height = 280, exterior = false): Wall {
  return {
    id: uid(),
    start: { x: x1, y: y1 },
    end: { x: x2, y: y2 },
    thickness,
    height,
    startHeight: height,
    endHeight: height,
    color: exterior ? '#64748b' : '#475569',
    ...(exterior ? { exteriorTexture: 'concrete-block', interiorColor: '#e2e8f0' } : {}),
  };
}

function along(w: Wall, at: number): number {
  const horizontal = w.start.y === w.end.y;
  const from = horizontal ? w.start.x : w.start.y;
  const to = horizontal ? w.end.x : w.end.y;
  return (at - from) / (to - from);
}

function door(w: Wall, at: number, type: Door['type'] = 'single', width = 90, height = 210, inward = false): Door {
  return { id: uid(), wallId: w.id, position: along(w, at), width, height, type, swingDirection: 'left', flipSide: inward };
}

function win(w: Wall, at: number, width = 200, height = 100, sillHeight = 240): Window {
  return { id: uid(), wallId: w.id, position: along(w, at), width, height, sillHeight, type: 'fixed' };
}

function furn(catalogId: string, x: number, y: number, rotation = 0): FurnitureItem {
  return { id: uid(), catalogId, position: { x, y }, rotation, scale: { x: 1, y: 1, z: 1 } };
}

function col(x: number, y: number, height: number): Column {
  return { id: uid(), position: { x, y }, rotation: 0, shape: 'square', diameter: 35, height, color: '#64748b' };
}

// ─── Industrial Template 1: Auto Repair Workshop (300 m², 2000 × 1500 cm) ───
function createAutoRepairWorkshop(): Project {
  const H = 550;
  const wTop = wall(0, 0, 2000, 0, 25, H, true);
  const wRight = wall(2000, 0, 2000, 1500, 25, H, true);
  const wBottom = wall(2000, 1500, 0, 1500, 25, H, true);
  const wLeft = wall(0, 1500, 0, 0, 25, H, true);
  const wDivX = wall(1500, 0, 1500, 1500, 15, 280);
  const wDiv1 = wall(1500, 300, 2000, 300, 15, 280);
  const wDiv2 = wall(1500, 900, 2000, 900, 15, 280);

  const doors: Door[] = [
    door(wBottom, 250, 'garage', 300, 340),
    door(wBottom, 750, 'garage', 300, 340),
    door(wBottom, 1250, 'garage', 300, 340),
    door(wBottom, 1750, 'single', 100, 210),
    door(wDivX, 600, 'single', 100, 210),
    door(wDivX, 1200, 'single', 100, 210),
    door(wDiv1, 1750, 'single', 90, 210),
  ];

  const windows: Window[] = [
    win(wTop, 400, 220, 100, 220),
    win(wTop, 1000, 220, 100, 220),
    win(wTop, 1750, 140, 100, 140),
    win(wRight, 600, 180, 100, 140),
    win(wRight, 1200, 200, 120, 90),
  ];

  const columns: Column[] = [
    col(25, 25, H), col(500, 25, H), col(1000, 25, H), col(1475, 25, H),
    col(25, 1475, H), col(500, 1475, H), col(1000, 1475, H), col(1475, 1475, H),
  ];

  const furniture: FurnitureItem[] = [
    // Main workshop bay
    furn('car_sedan', 250, 700, 0),
    furn('car_suv', 750, 700, 0),
    furn('scissor_lift', 1220, 700, 0),
    furn('industrial_workbench', 220, 120, 0),
    furn('industrial_compressor', 560, 120, 0),
    furn('welding_booth', 920, 180, 0),
    furn('fire_hose_cabinet', 1220, 100, 0),
    furn('electrical_cabinet', 1360, 140, 0),
    // Restroom
    furn('toilet', 1900, 120, 180),
    furn('sink_b', 1620, 120, 0),
    // Parts storage
    furn('heavy_shelving', 1800, 460, 0),
    furn('light_picking_rack', 1800, 740, 0),
    // Customer reception
    furn('reception_desk', 1750, 1060, 0),
    furn('waiting_seats', 1750, 1270, 180),
  ];

  return makeProject('Auto Repair Workshop', makeFloor([wTop, wRight, wBottom, wLeft, wDivX, wDiv1, wDiv2], doors, windows, furniture, columns));
}

// ─── Industrial Template 2: Manufacturing Plant (~1000 m², 4000 × 2500 cm) ───
function createManufacturingPlant(): Project {
  const H = 750;
  const wTop = wall(0, 0, 4000, 0, 25, H, true);
  const wRight = wall(4000, 0, 4000, 2500, 25, H, true);
  const wBottom = wall(4000, 2500, 0, 2500, 25, H, true);
  const wLeft = wall(0, 2500, 0, 0, 25, H, true);
  const wDivX = wall(3200, 0, 3200, 2500, 15, 280);
  const wDiv1 = wall(3200, 1000, 4000, 1000, 15, 280);
  const wDiv2 = wall(3200, 1500, 4000, 1500, 15, 280);

  const doors: Door[] = [
    door(wBottom, 700, 'garage', 420, 420),
    door(wBottom, 2100, 'garage', 420, 420),
    door(wBottom, 3600, 'single', 100, 210),
    door(wDivX, 500, 'single', 100, 210),
    door(wDivX, 1250, 'single', 90, 210),
    door(wDivX, 2000, 'single', 100, 210),
  ];

  const windows: Window[] = [
    win(wTop, 600, 260, 110, 380),
    win(wTop, 1400, 260, 110, 380),
    win(wTop, 2200, 260, 110, 380),
    win(wTop, 2800, 220, 110, 380),
    win(wTop, 3600, 220, 120, 120),
    win(wRight, 500, 220, 120, 120),
    win(wRight, 2000, 240, 120, 90),
  ];

  const columns: Column[] = [];
  for (let x = 25; x <= 3200; x += 800) {
    columns.push(col(x, 25, H), col(x, 2475, H));
  }

  const furniture: FurnitureItem[] = [
    // Production hall — back machining line
    furn('cnc_mill', 350, 280, 0),
    furn('metal_lathe', 750, 240, 0),
    furn('drill_press', 1050, 240, 0),
    furn('welding_booth', 1400, 260, 0),
    furn('industrial_workbench', 1850, 220, 0),
    furn('industrial_compressor', 2300, 220, 0),
    furn('electrical_cabinet', 2680, 200, 0),
    furn('fire_hose_cabinet', 2960, 120, 0),
    // Cranes, storage & handling
    furn('overhead_crane', 1500, 900, 0),
    furn('jib_crane', 650, 1150, 0),
    furn('industrial_pallet_rack', 1500, 1500, 0),
    furn('light_picking_rack', 2050, 1500, 0),
    furn('forklift', 650, 1750, 0),
    furn('electric_pallet_jack', 1150, 1850, 0),
    furn('safety_barrier', 2800, 1850, 90),
    // Tool room / QC lab
    furn('heavy_shelving', 3600, 220, 0),
    furn('industrial_workbench', 3600, 780, 180),
    // Restrooms
    furn('toilet', 3850, 1140, 180),
    furn('sink_b', 3850, 1360, 180),
    // Technical offices
    furn('desk', 3600, 1750, 0),
    furn('office_chair', 3600, 1870, 180),
  ];

  return makeProject('Manufacturing Plant', makeFloor([wTop, wRight, wBottom, wLeft, wDivX, wDiv1, wDiv2], doors, windows, furniture, columns));
}

// ─── Industrial Template 3: Smart Logistics Warehouse (~1200 m², 4000 × 3000 cm) ───
function createSmartLogisticsWarehouse(): Project {
  const H = 850;
  const wTop = wall(0, 0, 4000, 0, 25, H, true);
  const wRight = wall(4000, 0, 4000, 3000, 25, H, true);
  const wBottom = wall(4000, 3000, 0, 3000, 25, H, true);
  const wLeft = wall(0, 3000, 0, 0, 25, H, true);
  const wDivX = wall(3300, 0, 3300, 3000, 15, 280);
  const wDiv1 = wall(3300, 1200, 4000, 1200, 15, 280);
  const wDiv2 = wall(3300, 1800, 4000, 1800, 15, 280);

  const doors: Door[] = [
    door(wBottom, 600, 'garage', 420, 420),
    door(wBottom, 1550, 'garage', 420, 420),
    door(wBottom, 2500, 'garage', 420, 420),
    door(wBottom, 3650, 'single', 100, 210),
    door(wDivX, 600, 'single', 100, 210),
    door(wDivX, 1500, 'single', 90, 210),
    door(wDivX, 2400, 'single', 100, 210),
  ];

  const windows: Window[] = [
    win(wTop, 600, 260, 110, 450),
    win(wTop, 1500, 260, 110, 450),
    win(wTop, 2400, 260, 110, 450),
    win(wTop, 3650, 220, 120, 120),
    win(wRight, 600, 220, 120, 120),
    win(wRight, 2400, 240, 120, 90),
  ];

  const columns: Column[] = [];
  for (let x = 25; x <= 3300; x += 820) {
    columns.push(col(x, 25, H), col(x, 2975, H));
  }

  const furniture: FurnitureItem[] = [
    // High-density rack & automated smart storage (AS/RS) zone
    furn('industrial_pallet_rack', 400, 320, 0),
    furn('industrial_pallet_rack', 850, 320, 0),
    furn('industrial_pallet_rack', 1300, 320, 0),
    furn('automated_storage_asrs', 1950, 320, 0),
    furn('automated_storage_asrs', 2550, 320, 0),
    furn('fire_hose_cabinet', 3160, 200, 0),
    // Picking, cantilever & wrapping zone
    furn('cantilever_rack', 450, 1100, 0),
    furn('light_picking_rack', 1000, 1100, 0),
    furn('light_picking_rack', 1350, 1100, 0),
    furn('pallet_wrapper', 2500, 1200, 0),
    furn('waste_compactor', 2900, 1100, 0),
    // Handling fleet
    furn('forklift', 750, 1950, 0),
    furn('reach_truck', 1550, 1950, 0),
    furn('electric_pallet_jack', 2250, 1950, 0),
    furn('safety_barrier', 2900, 2100, 90),
    // Loading docks
    furn('loading_dock', 600, 2700, 0),
    furn('loading_dock', 1550, 2700, 0),
    // Plant & battery room
    furn('electrical_cabinet', 3650, 220, 0),
    furn('industrial_compressor', 3650, 960, 180),
    // Restrooms
    furn('toilet', 3850, 1360, 180),
    furn('sink_b', 3850, 1640, 180),
    // Dispatch office
    furn('desk', 3650, 2100, 0),
    furn('office_chair', 3650, 2220, 180),
  ];

  return makeProject('Smart Logistics Warehouse', makeFloor([wTop, wRight, wBottom, wLeft, wDivX, wDiv1, wDiv2], doors, windows, furniture, columns));
}

export const industrialTemplates: HouseTemplate[] = [
  {
    name: 'Auto Repair Workshop',
    description: '3 repair bays, reception, parts storage and restroom',
    icon: '🔧',
    area: '~300m²',
    tags: ['industrial', 'workshop', 'automotive'],
    create: createAutoRepairWorkshop,
  },
  {
    name: 'Manufacturing Plant',
    description: 'Production hall with overhead crane, CNC, welding, tool lab and offices',
    icon: '🏭',
    area: '~1000m²',
    tags: ['industrial', 'factory', 'manufacturing'],
    create: createManufacturingPlant,
  },
  {
    name: 'Smart Logistics Warehouse',
    description: 'High-bay racks, automated AS/RS storage, 3 loading bays and dispatch office',
    icon: '📦',
    area: '~1200m²',
    tags: ['industrial', 'warehouse', 'logistics'],
    create: createSmartLogisticsWarehouse,
  },
];
