export interface Point { x: number; y: number; }

/** Shared item metadata. Null explicitly clears a retained native value. */
export interface ItemDetails {
  note?: string | null;
  price?: number | null;
  photos?: string[];
  material?: string | null;
  roomType?: string | null;
  ceilingHeight?: number | null; // centimetres; metadata, not a wall-height edit
  /** Where the item can be bought: an http(s) address (see itemLink.ts). Web-only; not written to the native plan. */
  link?: string | null;
}
export type DetailKind = 'walls' | 'doors' | 'windows' | 'furniture' | 'rooms';
export type DetailTarget = { floorId: string; kind: DetailKind; id: string };
export type PackageMapping = { id: string; kind: string; webId: string; floorId?: string }[];
export interface ProjectPackageState {
  version: 1;
  furnitureCategoriesVersion?: 1;
  native: Record<string, any>;
  mapping: PackageMapping;
  assets: Record<string, string>; // assets/<filename> → base64 bytes, one copy per file
}

export type RenovationPhase = 'existing' | 'demolish' | 'new';

export interface Wall {
  details?: ItemDetails;
  id: string;
  start: Point;
  end: Point;
  thickness: number;
  height: number;
  /** Endpoint heights in centimetres. Missing values use the legacy height. */
  startHeight?: number;
  endHeight?: number;
  color: string;
  /** Optional quadratic bezier control point for curved walls */
  curvePoint?: Point;
  texture?: string;
  /** Interior-specific overrides (if different from exterior) */
  interiorColor?: string;
  interiorTexture?: string;
  /** Exterior-specific overrides */
  exteriorColor?: string;
  exteriorTexture?: string;
  /** Web editor only: the wall cannot be moved, resized, reshaped or deleted. Absent = unlocked. */
  locked?: boolean;
  /** Optional renovation phase (existing / demolish / new). Absent = 'existing'. */
  phase?: RenovationPhase;
}

export function validWallHeight(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function getWallStartHeight(wall: Wall): number {
  return validWallHeight(wall.startHeight) ? wall.startHeight : validWallHeight(wall.height) ? wall.height : 280;
}

export function getWallEndHeight(wall: Wall): number {
  return validWallHeight(wall.endHeight) ? wall.endHeight : validWallHeight(wall.height) ? wall.height : 280;
}

export function getWallHeightAt(wall: Wall, t: number): number {
  const s = getWallStartHeight(wall);
  const e = getWallEndHeight(wall);
  const clampedT = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  return s + (e - s) * clampedT;
}


export type RoomCategory = 'indoor' | 'outdoor' | 'garage' | 'utility';

export interface Room {
  /** Enclosed opening through this floor's slab; excluded from usable floor area. */
  floorOpening?: boolean;
  details?: ItemDetails;
  id: string;
  name: string;
  walls: string[];
  floorTexture: string;
  area: number;
  color?: string;
  /** Web editor only: hex colour that, in 3D, paints the sides of this room's walls that face the room.
   *  A wall face with a colour or material of its own keeps it. Absent = none. See utils/roomWallColors.ts. */
  wallColor?: string;
  roomType?: RoomCategory;
  /** Custom label position offset from centroid (in world units) */
  labelOffset?: Point;
}

export interface Door {
  details?: ItemDetails;
  id: string;
  wallId: string;
  position: number; // 0-1 along wall
  width: number;
  height: number;
  type: 'single' | 'double' | 'sliding' | 'french' | 'pocket' | 'bifold' | 'opening' | 'garage';
  swingDirection: 'left' | 'right';
  flipSide: boolean; // flip which side of wall the door opens to (vertical flip)
  /** Hex colour for the door frame and, on glazed doors, the leaf frames. Defaults per type. */
  frameColor?: string;
  /** Leaf design for single and double doors. Defaults to 'slab'. */
  leafStyle?: 'slab' | 'shaker' | 'glazedShaker' | 'victorian' | 'glazedVictorian' | 'glazed';
  /** Optional renovation phase (existing / demolish / new). Absent = 'existing'. */
  phase?: RenovationPhase;
}

export interface Window {
  details?: ItemDetails;
  id: string;
  wallId: string;
  position: number; // 0-1 along wall
  width: number;
  height: number;
  sillHeight: number;
  type: 'standard' | 'fixed' | 'casement' | 'sliding' | 'bay';
  /** Optional renovation phase (existing / demolish / new). Absent = 'existing'. */
  phase?: RenovationPhase;
}

export interface FurnitureItem {
  /** Project-owned model; catalogId remains a portable procedural fallback. */
  customModelId?: string;
  details?: ItemDetails;
  id: string;
  catalogId: string;
  /** Original unsupported import category, used only by the imported_object preview. */
  sourceCategory?: string;
  position: Point;
  rotation: number;
  scale: { x: number; y: number; z: number };
  // Per-item overrides (optional — falls back to catalog defaults)
  color?: string;
  width?: number;   // cm
  depth?: number;   // cm
  height?: number;  // cm
  /** Height of the item's bottom above its floor in cm (wall-mounted TV, plant on a table).
   *  Omitted means the catalog default: 0, except wall/ceiling decor and lights (furnitureElevation.ts). */
  elevation?: number;
  material?: string; // material name/id
  locked?: boolean;
}

export interface ElementGroup {
  id: string;
  elementIds: string[];
}

/** 'winder' is a quarter turn without a landing: a straight run, winders in the corner, a second straight run. */
export type StairType = 'straight' | 'l-shaped' | 'u-shaped' | 'spiral' | 'winder';

export interface Stair {
  id: string;
  position: Point;
  rotation: number;
  width: number;   // default 100cm
  depth: number;   // default 300cm
  riserCount: number; // default 14
  direction: 'up' | 'down';
  stairType: StairType; // default 'straight'
  /** Total rise in cm. Unset: automatic, to the neighbouring floor (260 without one). */
  height?: number;
  /** Mirrored left to right: an L turns the other way, a U returns on the other side, a spiral winds the other way. */
  flipped?: boolean;
  /** Steps that turn the corner of a 'winder' stair: 2 to 6. Unset: 3. Other types ignore it. */
  winders?: number;
  /** No opening is cut in the floor this stair reaches (a loft ladder under a hatch). Unset: the opening is cut. */
  closedAbove?: boolean;
}

export interface Column {
  id: string;
  position: Point;
  rotation: number;
  shape: 'round' | 'square';
  diameter: number;  // cm (for round) or side length (for square)
  height: number;    // cm
  color: string;
}

export interface Measurement {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface Annotation {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label?: string;
  offset: number; // perpendicular offset for dimension line (default 40)
}

export interface TextAnnotation {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  rotation: number;
}

export interface GuideLine {
  id: string;
  orientation: 'horizontal' | 'vertical';
  position: number; // world coordinate (x for vertical, y for horizontal)
}

export interface BackgroundImage {
  dataUrl: string;
  position: Point;
  scale: number;
  opacity: number;
  rotation: number;
  locked: boolean;
}

/** A placed 2D entourage symbol (person, car, tree, …) for presentation plans */
export interface EntourageItem {
  id: string;
  defId: string; // id of a built-in EntourageDef or a project CustomEntourageDef
  position: Point; // center, world cm
  width: number; // real-world width in cm
  rotation: number; // degrees
  opacity?: number; // 0–1, default 1
  locked?: boolean;
}

/** User-uploaded PNG entourage symbol, stored on the project */
export interface CustomEntourageDef {
  id: string;
  name: string;
  dataUrl: string; // PNG as data URL
  aspect: number; // height / width
}

export interface Floor {
  id: string;
  name: string;
  level: number;
  /** Floor surface above ground in cm; omitted in legacy projects (level × 300). */
  elevation?: number;
  /** Room slab depth below the floor surface in cm; defaults to 5. */
  slabThickness?: number;
  walls: Wall[];
  rooms: Room[];
  doors: Door[];
  windows: Window[];
  furniture: FurnitureItem[];
  stairs: Stair[];
  columns: Column[];
  backgroundImage?: BackgroundImage;
  guides: GuideLine[];
  measurements: Measurement[];
  annotations: Annotation[];
  textAnnotations: TextAnnotation[];
  groups: ElementGroup[];
  entourage?: EntourageItem[];
  /** The building this floor stands in (see Building); absent (or, in a host's file, anything but nonempty text) = the first building. A site's id marks the plot's own floor. */
  buildingId?: string;
  /**
   * A simple roof over this floor's walls, as a host writes it: `{ shape, pitch, overhang, ridge }`. Read and
   * shown in 3D only, and read forgivingly (utils/plotSite.ts): whatever the field holds is kept as written.
   */
  roof?: unknown;
}

/**
 * One building on the plot (house, garage, shed): `Project.buildings`. Read and shown only; see
 * utils/buildings.ts. Other fields a host writes here (`ifcClass`, `links`, …) are kept untouched.
 */
export interface Building {
  id: string;
  name?: string;
  [field: string]: unknown;
}

export interface CustomModelDef {
  id: string;
  name: string;
  assetName: string; // filename within projectPackage.assets, without assets/
  sourceFilename: string;
  sha256: string; // digest of original GLB bytes, checked again before loading
  byteLength: number;
  width: number; // cm
  depth: number; // cm
  height: number; // cm
  attribution?: string;
  license?: string;
  sourceUrl?: string;
}

/** Sibling planner blocks retained through import and export. Apple capture keys never qualify. */
export const INTERCHANGE_BLOCK_KEYS = ['openkitchen3d', 'openlandscape3d', 'opencatio3d'] as const;
export type InterchangeBlockKey = typeof INTERCHANGE_BLOCK_KEYS[number];

/** Prepared-RoomPlan data the web model cannot hold; utils/interchange.ts re-emits it verbatim. */
export interface InterchangeState {
  version: 1;
  /** Top-level sibling blocks exactly as imported, keyed by INTERCHANGE_BLOCK_KEYS. */
  blocks: Record<string, unknown>;
  /** Object identifier → that object's `attributes` (openkitchen3dRole, sku, plantId, opencatio3dKind, …). */
  attributes?: Record<string, Record<string, unknown>>;
  /** The file's top-level `defaults` object. */
  defaults?: Record<string, unknown>;
  /** The file's top-level `planNotes`. */
  planNotes?: string;
}

/**
 * Web editor only: the project's north direction and its arrow on the 2D plan. One for the whole
 * project, whatever the floor. Absent = north is not set and nothing is drawn.
 */
export interface NorthSetting {
  /** Degrees clockwise from the plan's up direction (−y: the top of the screen and of an exported sheet) to north; 0 ≤ angle < 360. 90 = north points right. */
  angle: number;
  /** False keeps the direction but draws no arrow. Absent = the arrow is shown. */
  showArrow?: boolean;
  /** Centre of the arrow in plan centimetres, the same on every floor. Absent = automatic: beside the top right corner of each floor's plan. */
  position?: Point;
}

/**
 * Web editor only: a named viewpoint of the 3D view that the user can jump back to. Coordinates are
 * plan centimetres like every other element: `x` and `y` as on the 2D plan, `z` the height above the
 * surface of the view's floor (so a view stays right when floor heights change).
 */
export interface SavedView {
  /** Never changes after the view is created, whatever is renamed or updated; unique in the project. */
  id: string;
  /** Shown in the list; the user can change it. */
  name: string;
  /** The floor the view was saved on. A view is removed with its floor. */
  floorId: string;
  /** 'walk' = standing inside at eye height (Walkthrough Mode); 'orbit' = the model seen from outside. */
  mode: 'walk' | 'orbit';
  /** Where the camera is. */
  position: { x: number; y: number; z: number };
  /** The point it looks at; in 'orbit' also the point the view turns around. Never equal to `position`. */
  target: { x: number; y: number; z: number };
  /** Vertical field of view in degrees, 10–120. */
  fov: number;
  /** True = every floor is shown stacked. Absent = the view's floor alone. */
  allFloors?: boolean;
  /** How the other floors are drawn while stacked. Absent = 'translucent'. */
  otherFloors?: 'translucent' | 'solid';
  /** True = walls are drawn see-through. Absent = solid walls. */
  seeThroughWalls?: boolean;
}

export interface Project {
  /** Web editor only; see SavedView. Absent = none. Not part of the interchange format or the native plan.json. */
  savedViews?: SavedView[];
  /** Web editor only; see NorthSetting. Not part of the interchange format or the native plan.json. */
  north?: NorthSetting;
  customModels?: CustomModelDef[];
  attachmentNames?: Record<string, string>;
  projectPackage?: ProjectPackageState;
  interchange?: InterchangeState;
  id: string;
  name: string;
  description?: string;
  floors: Floor[];
  activeFloorId: string;
  createdAt: Date;
  updatedAt: Date;
  customEntourage?: CustomEntourageDef[];
  /** Absent or empty = one building, as before. */
  buildings?: Building[];
  /** Follows the active floor; written only in a project that has `buildings`. */
  activeBuildingId?: string;
  /**
   * The plot, as a host writes it: `{ id, name, boundary, … }`. Read and shown only, and read forgivingly: `id`
   * and `name` list the plot's own floor (utils/buildings.ts), `boundary` is drawn (utils/plotSite.ts).
   * Whatever the field holds is kept as written.
   */
  site?: unknown;
}
