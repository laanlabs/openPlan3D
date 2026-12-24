import type { Project, DetailKind } from '$lib/models/types';
import { validateItemDetails, validateRetainedDetailState } from './itemDetails';
import { refreshLegacyFurnitureCategories } from './legacyFurnitureCategories';
import { validateCustomModelDefinitions } from './customModelDefinitions';
import { MAX_FURNITURE_ELEVATION } from './furnitureElevation';
import { isDoorFrameColor } from './doorStyle';
import { MAX_STAIR_HEIGHT, MIN_STAIR_HEIGHT } from './stairLevels';
import { MAX_SAVED_VIEWS, MAX_VIEW_COORDINATE, MAX_VIEW_FOV, MIN_VIEW_FOV, cleanViewName, pruneSavedViews } from './savedViews';

/** More buildings than any plot holds; a longer list is a damaged file. */
export const MAX_BUILDINGS = 500;
import { MAX_WINDERS, MIN_WINDERS } from './stairWinder';

/** Read untrusted native files without mutating their input or the active editor. */
export function readProject(value: unknown): Project {
  const fail = (path: string, reason: string): never => { throw new Error(`Invalid project: ${path} ${reason}.`); };
  const record = (value: any, path: string): Record<string, any> => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail(path, 'must be an object');
    return value;
  };
  const text = (value: any, path: string, nonempty = false) => {
    if (typeof value !== 'string' || (nonempty && !value.trim())) fail(path, nonempty ? 'must be nonempty text' : 'must be text');
  };
  const number = (value: any, path: string, min = -Infinity, max = Infinity) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) fail(path, 'must be a finite number in range');
  };
  const positive = (value: any, path: string) => {
    number(value, path);
    if (value <= 0) fail(path, 'must be greater than zero');
  };
  const point = (value: any, path: string) => {
    record(value, path); number(value.x, `${path}.x`); number(value.y, `${path}.y`);
  };
  const polygon = (value: any, path: string) => {
    if (!Array.isArray(value) || value.length < 3) fail(path, 'must contain at least three points');
    value.forEach((p: unknown, i: number) => point(p, `${path}[${i}]`));
  };
  const list = (owner: Record<string, any>, key: string, path: string, optional = true): any[] => {
    if (owner[key] === undefined && optional) owner[key] = [];
    if (!Array.isArray(owner[key])) fail(`${path}.${key}`, 'must be an array');
    return owner[key];
  };
  const defaults = (owner: Record<string, any>, values: Record<string, any>) => {
    for (const [key, fallback] of Object.entries(values)) if (owner[key] === undefined) owner[key] = fallback;
  };
  const strings = (owner: Record<string, any>, keys: string[], path: string) => {
    for (const key of keys) if (owner[key] !== undefined) text(owner[key], `${path}.${key}`);
  };
  const booleans = (owner: Record<string, any>, keys: string[], path: string) => {
    for (const key of keys) if (owner[key] !== undefined && typeof owner[key] !== 'boolean') fail(`${path}.${key}`, 'must be a boolean');
  };
  const choice = (value: any, allowed: string[], path: string) => {
    if (!allowed.includes(value)) fail(path, 'has an unsupported value');
  };
  const ids = (value: any, path: string) => {
    if (!Array.isArray(value)) fail(path, 'must be an array');
    for (const [i, id] of value.entries()) text(id, `${path}[${i}]`, true);
  };
  let project: Record<string, any>;
  try { project = structuredClone(record(value, 'document')); }
  catch (error) {
    if (error instanceof Error && error.message.startsWith('Invalid project:')) throw error;
    fail('document', 'could not be read');
  }
  text(project!.id, 'id', true);
  defaults(project!, { name: 'Untitled Project' });
  text(project!.name, 'name'); strings(project!, ['description'], 'document');
  if (project!.projectPackage !== undefined) validateRetainedDetailState(project!.projectPackage);
  const customModelIds = validateCustomModelDefinitions(project!.customModels, project!.projectPackage?.assets);
  if (project!.attachmentNames !== undefined) {
    record(project!.attachmentNames, 'attachmentNames');
    for (const [name, label] of Object.entries(project!.attachmentNames)) text(label, `attachmentNames.${name}`);
  }
  if (project!.interchange !== undefined) {
    const state = record(project!.interchange, 'interchange');
    if (state.version !== 1) fail('interchange.version', 'is not supported');
    const blocks = record(state.blocks, 'interchange.blocks');
    for (const key of Object.keys(blocks)) record(blocks[key], `interchange.blocks.${key}`);
    if (state.attributes !== undefined) {
      const attributes = record(state.attributes, 'interchange.attributes');
      for (const key of Object.keys(attributes)) record(attributes[key], `interchange.attributes.${key}`);
    }
    if (state.defaults !== undefined) record(state.defaults, 'interchange.defaults');
    if (state.planNotes !== undefined) text(state.planNotes, 'interchange.planNotes');
  }
  if (project!.north !== undefined) {
    // Web-only. Degrees clockwise from the plan's up direction; 360 is read as 0.
    const north = record(project!.north, 'north');
    number(north.angle, 'north.angle', 0, 360);
    if (north.angle === 360) north.angle = 0;
    booleans(north, ['showArrow'], 'north');
    if (north.position !== undefined) point(north.position, 'north.position');
  }
  const floors = list(project!, 'floors', 'document', false);
  if (floors.length === 0) fail('floors', 'must contain at least one floor');
  const floorIds = new Set<string>();
  for (const [index, floor] of floors.entries()) {
    const path = `floors[${index}]`;
    record(floor, path); text(floor.id, `${path}.id`, true);
    if (floorIds.has(floor.id)) fail(`${path}.id`, 'duplicates another floor');
    floorIds.add(floor.id);
    defaults(floor, { name: index === 0 ? 'Ground Floor' : `Floor ${index}`, level: index });
    text(floor.name, `${path}.name`);
    if (!Number.isSafeInteger(floor.level)) fail(`${path}.level`, 'must be an integer');
    if (floor.elevation !== undefined) number(floor.elevation, `${path}.elevation`);
    if (floor.slabThickness !== undefined) positive(floor.slabThickness, `${path}.slabThickness`);
    if (floor.scanFloorPolygons !== undefined) {
      for (const [i, surface] of list(floor, 'scanFloorPolygons', path).entries()) {
        const key = `${path}.scanFloorPolygons[${i}]`;
        record(surface, key);
        text(surface.identifier, `${key}.identifier`);
        polygon(surface.points, `${key}.points`);
      }
    }
    const seen = new Set<string>();
    const elements = (key: string, validate: (item: Record<string, any>, path: string) => void, optional = true) => {
      for (const [i, item] of list(floor, key, path, optional).entries()) {
        const itemPath = `${path}.${key}[${i}]`;
        record(item, itemPath); text(item.id, `${itemPath}.id`, true);
        if (seen.has(item.id)) fail(`${itemPath}.id`, 'duplicates another element on this floor');
        seen.add(item.id); validate(item, itemPath);
        if (['walls', 'doors', 'windows', 'furniture', 'rooms'].includes(key) && item.details !== undefined) validateItemDetails(item.details, key as DetailKind);
      }
    };
    const positioned = (item: Record<string, any>, path: string) => {
      point(item.position, `${path}.position`); defaults(item, { rotation: 0 }); number(item.rotation, `${path}.rotation`);
    };
    elements('walls', (wall, path) => {
      point(wall.start, `${path}.start`); point(wall.end, `${path}.end`);
      positive(wall.thickness, `${path}.thickness`);
      for (const key of ['startHeight', 'endHeight']) if (wall[key] !== undefined) number(wall[key], `${path}.${key}`, 0);
      defaults(wall, { height: Math.max(wall.startHeight ?? 280, wall.endHeight ?? 280), color: '#444444' });
      number(wall.height, `${path}.height`, 0);
      if (wall.scanOutline !== undefined) polygon(wall.scanOutline, `${path}.scanOutline`);
      if (wall.scanTilt !== undefined) {
        const tilt = record(wall.scanTilt, `${path}.scanTilt`);
        for (const key of ['tiltDeg', 'pitchDeg', 'rollDeg']) number(tilt[key], `${path}.scanTilt.${key}`);
        if (!Array.isArray(tilt.up) || tilt.up.length !== 3) fail(`${path}.scanTilt.up`, 'must have three components');
        for (const component of tilt.up) number(component, `${path}.scanTilt.up`);
      }
      if (wall.curvePoint !== undefined) point(wall.curvePoint, `${path}.curvePoint`);
      strings(wall, ['color', 'texture', 'interiorColor', 'interiorTexture', 'exteriorColor', 'exteriorTexture'], path);
      booleans(wall, ['locked'], path);
    }, false);
    const walls = new Set<string>(floor.walls.map((wall: any) => wall.id));
    for (const kind of ['doors', 'windows']) elements(kind, (opening, path) => {
      text(opening.wallId, `${path}.wallId`, true);
      if (!walls.has(opening.wallId)) fail(`${path}.wallId`, 'must refer to a wall on the same floor');
      number(opening.position, `${path}.position`, 0, 1); positive(opening.width, `${path}.width`);
      defaults(opening, kind === 'doors' ? { height: 210, type: 'single', swingDirection: 'left', flipSide: false } : { height: 120, type: 'standard', sillHeight: 90 });
      positive(opening.height, `${path}.height`);
      if (kind === 'doors') {
        choice(opening.type, ['single', 'double', 'sliding', 'french', 'pocket', 'bifold', 'opening', 'garage'], `${path}.type`);
        choice(opening.swingDirection, ['left', 'right'], `${path}.swingDirection`);
        booleans(opening, ['flipSide'], path);
        // An empty colour means the type's default; anything else must be #rgb or #rrggbb.
        if (opening.frameColor === '') delete opening.frameColor;
        if (opening.frameColor !== undefined && !isDoorFrameColor(opening.frameColor)) fail(`${path}.frameColor`, 'has an unsupported value');
        if (opening.leafStyle !== undefined) choice(opening.leafStyle, ['slab', 'shaker', 'glazedShaker', 'victorian', 'glazedVictorian', 'glazed'], `${path}.leafStyle`);
      } else {
        choice(opening.type, ['standard', 'fixed', 'casement', 'sliding', 'bay'], `${path}.type`);
        number(opening.sillHeight, `${path}.sillHeight`, 0);
      }
    });
    elements('furniture', (item, path) => {
      if (item.customModelId !== undefined && (typeof item.customModelId !== 'string' || !customModelIds.has(item.customModelId))) fail(`${path}.customModelId`, 'must refer to a model in this project');
      text(item.catalogId, `${path}.catalogId`, true); positioned(item, path);
      defaults(item, { scale: { x: 1, y: 1, z: 1 } }); record(item.scale, `${path}.scale`);
      // Mirroring uses negative scale. Do not normalize signs or round dimensions.
      for (const key of ['x', 'y', 'z']) number(item.scale[key], `${path}.scale.${key}`);
      for (const key of ['width', 'depth', 'height']) if (item[key] !== undefined) positive(item[key], `${path}.${key}`);
      if (item.elevation !== undefined) number(item.elevation, `${path}.elevation`, 0, MAX_FURNITURE_ELEVATION);
      strings(item, ['color', 'material', 'sourceCategory'], path); booleans(item, ['locked'], path);
    });
    elements('stairs', (item, path) => {
      positioned(item, path); positive(item.width, `${path}.width`); positive(item.depth, `${path}.depth`);
      if (!Number.isSafeInteger(item.riserCount) || item.riserCount < 1) fail(`${path}.riserCount`, 'must be a positive integer');
      defaults(item, { stairType: 'straight', direction: 'up' });
      choice(item.stairType, ['straight', 'l-shaped', 'u-shaped', 'spiral', 'winder'], `${path}.stairType`); choice(item.direction, ['up', 'down'], `${path}.direction`);
      // Unset is the automatic rise; a saved null is not a height.
      if (item.height !== undefined) number(item.height, `${path}.height`, MIN_STAIR_HEIGHT, MAX_STAIR_HEIGHT);
      booleans(item, ['flipped', 'closedAbove'], path);
      if (item.winders !== undefined && (!Number.isSafeInteger(item.winders) || item.winders < MIN_WINDERS || item.winders > MAX_WINDERS)) fail(`${path}.winders`, `must be a whole number from ${MIN_WINDERS} to ${MAX_WINDERS}`);
    });
    elements('columns', (item, path) => {
      positioned(item, path); positive(item.diameter, `${path}.diameter`); number(item.height, `${path}.height`, 0);
      choice(item.shape, ['round', 'square'], `${path}.shape`); defaults(item, { color: '#cccccc' }); text(item.color, `${path}.color`);
    });
    elements('rooms', (item, path) => {
      booleans(item, ['floorOpening'], path);
      // Saved room/group memberships may outlive deleted walls/objects. Preserve metadata.
      ids(item.walls, `${path}.walls`); defaults(item, { name: '', floorTexture: 'light-oak', area: 0 });
      strings(item, ['name', 'floorTexture', 'color', 'wallColor', 'roomType'], path); number(item.area, `${path}.area`, 0);
      if (item.labelOffset !== undefined) point(item.labelOffset, `${path}.labelOffset`);
    });
    elements('guides', (item, path) => {
      choice(item.orientation, ['horizontal', 'vertical'], `${path}.orientation`); number(item.position, `${path}.position`);
    });
    for (const key of ['measurements', 'annotations']) elements(key, (item, path) => {
      for (const key of ['x1', 'y1', 'x2', 'y2']) number(item[key], `${path}.${key}`);
      if (key === 'annotations') { defaults(item, { offset: 40 }); number(item.offset, `${path}.offset`); strings(item, ['label'], path); }
    });
    elements('textAnnotations', (item, path) => {
      number(item.x, `${path}.x`); number(item.y, `${path}.y`); text(item.text, `${path}.text`);
      defaults(item, { fontSize: 16, color: '#1e293b', rotation: 0 });
      positive(item.fontSize, `${path}.fontSize`); number(item.rotation, `${path}.rotation`); text(item.color, `${path}.color`);
    });
    elements('groups', (item, path) => { ids(item.elementIds, `${path}.elementIds`); });
    // Avoid adding optional attachment arrays to otherwise unchanged current files.
    if (floor.entourage !== undefined) elements('entourage', (item, path) => {
      text(item.defId, `${path}.defId`, true); positioned(item, path); positive(item.width, `${path}.width`);
      if (item.opacity !== undefined) number(item.opacity, `${path}.opacity`, 0, 1);
      booleans(item, ['locked'], path);
    });
    if (floor.backgroundImage !== undefined) {
      const bg = record(floor.backgroundImage, `${path}.backgroundImage`), bgPath = `${path}.backgroundImage`;
      text(bg.dataUrl, `${bgPath}.dataUrl`, true); positioned(bg, bgPath); positive(bg.scale, `${bgPath}.scale`);
      defaults(bg, { opacity: 0.4, locked: false }); number(bg.opacity, `${bgPath}.opacity`, 0, 1); booleans(bg, ['locked'], bgPath);
    }
  }
  if (project!.savedViews === null) delete project!.savedViews; // null is read as absent
  if (project!.savedViews !== undefined) {
    // Web-only saved 3D views (docs/project-package-v1.md). Plan centimetres; z is the height above the view's floor.
    const seen = new Set<string>();
    for (const [i, view] of list(project!, 'savedViews', 'document').entries()) {
      const path = `savedViews[${i}]`; record(view, path); text(view.id, `${path}.id`, true);
      if (seen.has(view.id)) fail(`${path}.id`, 'duplicates another saved view');
      seen.add(view.id); text(view.name, `${path}.name`, true); view.name = cleanViewName(view.name); text(view.floorId, `${path}.floorId`, true);
      choice(view.mode, ['walk', 'orbit'], `${path}.mode`);
      for (const key of ['position', 'target']) {
        record(view[key], `${path}.${key}`);
        for (const axis of ['x', 'y', 'z']) number(view[key][axis], `${path}.${key}.${axis}`, -MAX_VIEW_COORDINATE, MAX_VIEW_COORDINATE);
      }
      if (['x', 'y', 'z'].every(axis => view.position[axis] === view.target[axis])) fail(`${path}.target`, 'must differ from the position');
      number(view.fov, `${path}.fov`, MIN_VIEW_FOV, MAX_VIEW_FOV);
      booleans(view, ['allFloors', 'seeThroughWalls'], path);
      if (view.otherFloors !== undefined) choice(view.otherFloors, ['translucent', 'solid'], `${path}.otherFloors`);
    }
    // A view does not outlive its floor (one deleted on iPhone, say), and an empty list is no list.
    pruneSavedViews(project! as Project);
    // Too many or too long is not a reason to refuse a plan: names are cut to the editor's one line, the list to its limit.
    if (project!.savedViews?.length > MAX_SAVED_VIEWS) project!.savedViews.length = MAX_SAVED_VIEWS;
  }
  // `buildings`, `activeBuildingId` and `floors[].buildingId` were a host's own fields before the editor read them
  // (utils/buildings.ts), so a file that opened then must open now: a value of the wrong shape (null, not a list, an
  // entry without a text id, a name that is not text) is passed over and kept as written. Refused is only what
  // would mislead the editor: two usable entries with one id, or an absurd list.
  if (Array.isArray(project!.buildings)) {
    if (project!.buildings.length > MAX_BUILDINGS) fail('buildings', 'has too many entries');
    const seen = new Set<string>();
    for (const [i, building] of project!.buildings.entries()) {
      const id = building && typeof building === 'object' && !Array.isArray(building) ? building.id : undefined;
      if (typeof id !== 'string' || id === '') continue;
      if (seen.has(id)) fail(`buildings[${i}].id`, 'duplicates another building');
      seen.add(id);
    }
  }
  // `site` (with its `boundary`) and `floors[].roof` are read too (utils/plotSite.ts), and for the same reason nothing
  // in them is judged here: a value the editor cannot use is not drawn, and stays in the file as written.
  if (project!.activeFloorId !== undefined) text(project!.activeFloorId, 'activeFloorId');
  if (!floorIds.has(project!.activeFloorId)) project!.activeFloorId = floors[0].id;
  if (project!.customEntourage !== undefined) {
    const seen = new Set<string>();
    for (const [i, item] of list(project!, 'customEntourage', 'document').entries()) {
      const path = `customEntourage[${i}]`; record(item, path); text(item.id, `${path}.id`, true);
      if (seen.has(item.id)) fail(`${path}.id`, 'duplicates another custom symbol');
      seen.add(item.id); text(item.name, `${path}.name`); text(item.dataUrl, `${path}.dataUrl`, true); positive(item.aspect, `${path}.aspect`);
    }
  }
  for (const key of ['createdAt', 'updatedAt']) {
    const value = project![key];
    if (value !== undefined && !(value instanceof Date) && typeof value !== 'string') fail(key, 'must be a date');
    const date = value === undefined ? new Date(0) : new Date(value);
    if (!Number.isFinite(date.getTime())) fail(key, 'must be a valid date');
    project![key] = date;
  }
  refreshLegacyFurnitureCategories(project! as Project);
  return project! as Project;
}
