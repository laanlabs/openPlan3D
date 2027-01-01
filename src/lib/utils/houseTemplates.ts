import type { Project, Floor, Wall, Door, Window, FurnitureItem } from '$lib/models/types';
import { templateProjectName } from './defaultNames';
import { defaultFloorName } from './floors';
import { industrialTemplates } from './industrialTemplates';

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export interface HouseTemplate {
  name: string;
  description: string;
  icon: string;
  area: string;
  tags: string[];
  create: () => Project;
}

/** `name` is the template's own (English) name; the plan is named as the template is listed, in the interface language. */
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

function makeFloor(walls: Wall[], doors: Door[], windows: Window[], furniture: FurnitureItem[] = []): Floor {
  const id = uid();
  return {
    id,
    name: defaultFloorName(0),
    level: 0,
    walls,
    rooms: [],
    doors,
    windows,
    furniture,
    stairs: [],
    columns: [],
    guides: [],
    measurements: [],
    annotations: [],
    textAnnotations: [],
    groups: [],
  };
}

// Helper: create a rectangular room from walls, returning wall IDs for door/window placement
// All coordinates in cm. Origin top-left.
function rectWalls(x: number, y: number, w: number, h: number, thickness = 15, height = 280): Wall[] {
  const tl = { x, y };
  const tr = { x: x + w, y };
  const br = { x: x + w, y: y + h };
  const bl = { x, y: y + h };
  return [
    { id: uid(), start: tl, end: tr, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // top
    { id: uid(), start: tr, end: br, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // right
    { id: uid(), start: br, end: bl, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // bottom
    { id: uid(), start: bl, end: tl, thickness, height, startHeight: height, endHeight: height, color: '#444444' }, // left
  ];
}

function wall(x1: number, y1: number, x2: number, y2: number, thickness = 15, height = 280): Wall {
  return { id: uid(), start: { x: x1, y: y1 }, end: { x: x2, y: y2 }, thickness, height, startHeight: height, endHeight: height, color: '#444444' };
}

/**
 * Doors and windows are placed by the plan coordinate of their centre: x on a wall that runs left to
 * right, y on one that runs top to bottom, whichever way the wall was drawn. (A fraction of the wall's
 * length counts from the wall's start, which put several openings at the wrong end of walls drawn
 * right to left.) tests/house-template-layout.test.ts holds every template to the layout rules.
 */
function along(w: Wall, at: number): number {
  const horizontal = w.start.y === w.end.y;
  const from = horizontal ? w.start.x : w.start.y, to = horizontal ? w.end.x : w.end.y;
  return (at - from) / (to - from);
}

/** `inward` turns the leaf to the other face of the wall, for a door that should open into its room. */
function door(w: Wall, at: number, type: Door['type'] = 'single', width = 90, inward = false): Door {
  return { id: uid(), wallId: w.id, position: along(w, at), width, height: 210, type, swingDirection: 'left', flipSide: inward };
}

function win(w: Wall, at: number, type: Window['type'] = 'standard', width = 120): Window {
  return { id: uid(), wallId: w.id, position: along(w, at), width, height: 120, sillHeight: 90, type };
}

function furniture(catalogId: string, x: number, y: number, rotation = 0): FurnitureItem {
  return { id: uid(), catalogId, position: { x, y }, rotation, scale: { x: 1, y: 1, z: 1 } };
}

// ─── Template 1: Studio Apartment (30 m², 600 × 500) ───
function createStudioApartment(): Project {
  const [top, right, bottom, left] = rectWalls(0, 0, 600, 500);
  // Bathroom: bottom-left corner, 200 × 200
  const bathRight = wall(200, 300, 200, 500);
  const bathTop = wall(0, 300, 200, 300);
  // Closet: top-left corner, 150 × 120
  const closetRight = wall(150, 0, 150, 120);
  const closetBottom = wall(0, 120, 150, 120);

  const walls = [top, right, bottom, left, bathRight, bathTop, closetRight, closetBottom];

  const doors: Door[] = [
    door(bottom, 300),                           // front door, clear of the bathroom wall
    door(bathTop, 140),                          // bathroom door, beside the fixtures
    door(closetBottom, 75, 'sliding', 100),      // closet door
  ];

  const windows: Window[] = [
    win(top, 360, 'standard', 150),
    win(right, 150, 'standard', 100),
  ];

  const fur: FurnitureItem[] = [
    furniture('bed_twin', 400, 80),
    furniture('loveseat', 300, 300),
    furniture('dining_table', 480, 380),
    furniture('toilet', 50, 450),
    furniture('sink_b', 45, 340),
  ];

  return makeProject('Studio Apartment', makeFloor(walls, doors, windows, fur));
}

// ─── Template 2: 1-Bedroom Apartment (52 m², 800 × 650) ───
function createOneBedroom(): Project {
  const [top, right, bottom, left] = rectWalls(0, 0, 800, 650);
  // Bedroom: top-left, 350 × 350
  const bedroomRight = wall(350, 0, 350, 350);
  const bedroomBottom = wall(0, 350, 350, 350);
  // Bathroom: top-right corner, 200 × 250
  const bathLeft = wall(600, 0, 600, 250);
  const bathBottom = wall(600, 250, 800, 250);
  // Kitchen: below the bedroom, open to the living room past a divider that continues the bedroom wall
  const kitchenWall = wall(350, 350, 350, 520);

  const walls = [top, right, bottom, left, bedroomRight, bedroomBottom, bathLeft, bathBottom, kitchenWall];

  const doors: Door[] = [
    door(bottom, 470),                           // front door, into the living room
    door(bedroomRight, 270),                     // bedroom door, from the living room
    door(bathBottom, 740, 'single', 90, true),    // bathroom door
  ];

  const windows: Window[] = [
    win(top, 160, 'standard', 140),              // bedroom
    win(top, 700, 'standard', 100),              // bathroom
    win(right, 450, 'standard', 150),            // living room
    win(bottom, 175, 'standard', 120),           // kitchen
  ];

  const fur: FurnitureItem[] = [
    furniture('bed_queen', 120, 120),
    furniture('wardrobe', 75, 300),
    furniture('sofa', 560, 380, 180),
    furniture('dining_table', 660, 540),
    furniture('toilet', 740, 60),
    furniture('sink_b', 645, 120),
  ];

  return makeProject('1-Bedroom Apartment', makeFloor(walls, doors, windows, fur));
}

// ─── Template 3: 2-Bedroom House (80 m², 1000 × 800) ───
function createTwoBedroom(): Project {
  const [top, right, bottom, left] = rectWalls(0, 0, 1000, 800);
  // Bedroom 1: top-left, 400 × 500
  const bed1Right = wall(400, 0, 400, 500);
  // Bedroom 2: top-right, 600 × 365
  const bed2Bottom = wall(400, 365, 1000, 365);
  // Hallway: below bedroom 2, 600 long and 1.2 m clear between its walls. Both bedrooms, the
  // bathroom and the living room open from it.
  // Living room and kitchen: bottom-left, 750 × 300
  const livingTop = wall(0, 500, 750, 500);
  // Bathroom: bottom-right, 250 × 300
  const bathTop = wall(750, 500, 1000, 500);
  const bathLeft = wall(750, 500, 750, 800);

  const walls = [top, right, bottom, left, bed1Right, bed2Bottom, livingTop, bathTop, bathLeft];

  const doors: Door[] = [
    door(bottom, 650),                           // front door, into the living room
    door(livingTop, 575),                        // living room to hallway
    door(bed1Right, 432.5),                      // bedroom 1, at the end of the hallway
    door(bed2Bottom, 600, 'single', 90, true),    // bedroom 2
    door(bathTop, 820),                          // bathroom
  ];

  const windows: Window[] = [
    win(top, 200, 'standard', 150),              // bedroom 1
    win(top, 750, 'standard', 150),              // bedroom 2
    win(right, 432.5, 'standard', 80),           // hallway
    win(left, 650, 'standard', 180),             // living room
    win(bottom, 250, 'standard', 150),           // living room
    win(right, 650, 'standard', 100),            // bathroom
  ];

  const fur: FurnitureItem[] = [
    furniture('bed_queen', 150, 150),
    furniture('bed_twin', 700, 150),
    furniture('sofa', 200, 600),
    furniture('dining_table', 500, 650),
    furniture('toilet', 940, 560),
    furniture('sink_b', 850, 720),
  ];

  return makeProject('2-Bedroom House', makeFloor(walls, doors, windows, fur));
}

// ─── Template 4: Open Concept Home (102 m², 1200 × 850) ───
function createOpenConcept(): Project {
  const [top, right, bottom, left] = rectWalls(0, 0, 1200, 850);
  // Open living, kitchen and dining: the left 800. Bedrooms and bathrooms: a 400 wide strip on the right.
  // Bedroom 1: top-right, 400 × 400
  const bed1Left = wall(800, 0, 800, 400);
  const bed1Bottom = wall(800, 400, 1200, 400);
  // Its en-suite: 200 × 200 in the corner
  const bath1Left = wall(1000, 0, 1000, 200);
  const bath1Bottom = wall(1000, 200, 1200, 200);
  // Bathroom 2: between the bedrooms, 400 × 150, entered from the living room
  const bath2Left = wall(800, 400, 800, 550);
  // Bedroom 2: bottom-right, 400 × 300
  const bed2Top = wall(800, 550, 1200, 550);
  const bed2Left = wall(800, 550, 800, 850);

  const walls = [top, right, bottom, left, bed1Left, bed1Bottom, bath1Left, bath1Bottom, bath2Left, bed2Top, bed2Left];

  const doors: Door[] = [
    door(left, 425),                             // front door
    door(bed1Left, 330, 'single', 90, true),      // bedroom 1
    door(bath1Bottom, 1140),                     // en-suite
    door(bath2Left, 475, 'single', 90, true),     // bathroom 2
    door(bed2Left, 620, 'single', 90, true),      // bedroom 2
  ];

  const windows: Window[] = [
    win(top, 360, 'sliding', 250),               // living room
    win(left, 680, 'standard', 150),             // kitchen
    win(bottom, 400, 'standard', 180),           // dining
    win(right, 100, 'standard', 80),             // en-suite
    win(right, 300, 'standard', 140),            // bedroom 1
    win(right, 475, 'standard', 80),             // bathroom 2
    win(right, 700, 'standard', 140),            // bedroom 2
  ];

  const fur: FurnitureItem[] = [
    furniture('sofa', 200, 250),
    furniture('dining_table', 350, 600),
    furniture('bed_queen', 915, 115, 90),
    furniture('bed_queen', 1085, 640),
    furniture('toilet', 1160, 50),
    furniture('sink_b', 1040, 140),
    furniture('toilet', 1150, 450),
    furniture('sink_b', 1000, 435),
  ];

  return makeProject('Open Concept Home', makeFloor(walls, doors, windows, fur));
}

// ─── Template 5: L-Shaped House (114 m²: main body 1400 × 600, extension 600 × 500 at bottom-left) ───
function createLShaped(): Project {
  const top = wall(0, 0, 1400, 0);
  const right = wall(1400, 0, 1400, 600);
  const mainBottom = wall(1400, 600, 600, 600);
  const extRight = wall(600, 600, 600, 1100);
  const extBottom = wall(600, 1100, 0, 1100);
  const left = wall(0, 1100, 0, 0);

  // Three bedrooms along the top, 350 deep: 400, 400 and 600 wide
  const bed1Right = wall(400, 0, 400, 350);
  const bed1Bottom = wall(0, 350, 400, 350);
  const bed2Right = wall(800, 0, 800, 350);
  const bed2Bottom = wall(400, 350, 800, 350);
  const bed3Bottom = wall(800, 350, 1400, 350);
  // A bathroom at each end of the living room, 200 × 250
  const bath1Right = wall(200, 350, 200, 600);
  const bath2Left = wall(1200, 350, 1200, 600);
  // Garage: left 350 of the extension; the rest of the extension is part of the living room
  const garageTop = wall(0, 600, 350, 600);
  const garageRight = wall(350, 600, 350, 1100);

  const walls = [top, right, mainBottom, extRight, extBottom, left,
    bed1Right, bed1Bottom, bed2Right, bed2Bottom, bed3Bottom,
    bath1Right, bath2Left, garageTop, garageRight];

  const doors: Door[] = [
    door(mainBottom, 700),                       // front door
    door(extBottom, 175, 'garage', 250),         // garage door, to the outside
    door(garageRight, 750),                      // garage to the house
    door(bed1Bottom, 300, 'single', 90, true),    // bedroom 1
    door(bed2Bottom, 600, 'single', 90, true),    // bedroom 2
    door(bed3Bottom, 1000, 'single', 90, true),   // bedroom 3
    door(bath1Right, 475),                       // bathroom 1
    door(bath2Left, 475, 'single', 90, true),     // bathroom 2
  ];

  const windows: Window[] = [
    win(top, 210, 'standard', 140),              // bedroom 1
    win(left, 175, 'standard', 120),             // bedroom 1, side
    win(top, 630, 'standard', 140),              // bedroom 2
    win(top, 1120, 'standard', 140),             // bedroom 3
    win(right, 180, 'standard', 120),            // bedroom 3, side
    win(left, 475, 'standard', 80),              // bathroom 1
    win(right, 475, 'standard', 80),             // bathroom 2
    win(mainBottom, 1000, 'standard', 180),      // living room
    win(extBottom, 475, 'standard', 150),        // living room, extension
  ];

  const fur: FurnitureItem[] = [
    furniture('bed_queen', 150, 120),
    furniture('bed_queen', 550, 120),
    furniture('bed_twin', 1050, 120),
    furniture('sofa', 475, 1035),
    furniture('dining_table', 850, 500),
    furniture('toilet', 80, 450),
    furniture('sink_b', 60, 550),
    furniture('toilet', 1350, 400),
    furniture('sink_b', 1350, 550),
  ];

  return makeProject('L-Shaped House', makeFloor(walls, doors, windows, fur));
}

export const houseTemplates: HouseTemplate[] = [
  {
    name: 'Studio Apartment',
    description: 'Open plan living/kitchen, bathroom, closet',
    icon: '🏢',
    area: '~30m²',
    tags: ['apartment', 'small', 'open-plan'],
    create: createStudioApartment,
  },
  {
    name: '1-Bedroom Apartment',
    description: 'Bedroom, living room, kitchen, bathroom',
    icon: '🏠',
    area: '~50m²',
    tags: ['apartment', 'medium'],
    create: createOneBedroom,
  },
  {
    name: '2-Bedroom House',
    description: '2 bedrooms, living room, kitchen, bathroom, hallway',
    icon: '🏡',
    area: '~80m²',
    tags: ['house', 'family'],
    create: createTwoBedroom,
  },
  {
    name: 'Open Concept Home',
    description: 'Large open living/kitchen/dining, 2 bedrooms, 2 bathrooms',
    icon: '✨',
    area: '~100m²',
    tags: ['house', 'modern', 'open-plan'],
    create: createOpenConcept,
  },
  {
    name: 'L-Shaped House',
    description: 'L-shaped layout with garage, 3 bedrooms, 2 bathrooms',
    icon: '🏘️',
    area: '~120m²',
    tags: ['house', 'large', 'garage'],
    create: createLShaped,
  },
  ...industrialTemplates,
];
