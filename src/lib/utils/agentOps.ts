import { openingOutlines } from './stairOpenings';
import { stairFloors } from './stairFloors';
import { statedRooms } from './statedRoomArea';
import type { Project } from '$lib/models/types';
import { readProject } from '$lib/utils/projectValidation';
import { agentWallUpdate, lockedWallRemoval, withoutGroupMember } from './agentOpRules';

/**
 * Edits a local agent (via the agent bridge) can make to the open project. Every element in a floor's lists has a
 * project-unique id, so agents address elements by id; positions are centimetres in plan coordinates (x right,
 * y down), like the editor. All operations of one call apply together or not at all, and the result must pass
 * readProject() — the same validation an import gets.
 */
export type AgentOp =
  | { op: 'update'; id: string; set: Record<string, unknown> }
  | { op: 'add'; floorId: string; collection: ElementCollection; item: Record<string, unknown> }
  | { op: 'remove'; id: string }
  | { op: 'updateFloor'; floorId: string; set: Record<string, unknown> };

export const ELEMENT_COLLECTIONS = ['walls', 'doors', 'windows', 'furniture', 'stairs', 'columns', 'rooms', 'guides',
  'measurements', 'annotations', 'textAnnotations', 'entourage'] as const;
export type ElementCollection = typeof ELEMENT_COLLECTIONS[number];
/** Floor fields an agent may change; geometry lives in the element lists. */
const FLOOR_FIELDS = new Set(['name', 'level', 'elevation', 'slabThickness']);

export class AgentOpError extends Error {}

type Found = { floor: any; collection: ElementCollection; index: number; item: any };
export function findElement(project: Project, id: string): Found | null {
  for (const floor of project.floors as any[]) for (const collection of ELEMENT_COLLECTIONS) {
    const list = floor[collection];
    if (!Array.isArray(list)) continue;
    const index = list.findIndex((item: any) => item?.id === id);
    if (index >= 0) return { floor, collection, index, item: list[index] };
  }
  return null;
}

/** Apply ops to a copy of the project. Throws AgentOpError (nothing applied) when an op or the result is invalid. */
export function applyAgentOps(project: Project, ops: AgentOp[]): { project: Project; changed: string[] } {
  if (!Array.isArray(ops) || !ops.length) throw new AgentOpError('Give at least one operation.');
  if (ops.length > 500) throw new AgentOpError('At most 500 operations per call.');
  const next: any = JSON.parse(JSON.stringify(project));
  const changed: string[] = [];
  ops.forEach((op: any, i) => {
    const where = `operation ${i + 1} (${op?.op})`;
    if (op?.op === 'update') {
      const found = findElement(next, String(op.id));
      if (!found) throw new AgentOpError(`${where}: no element with id "${op.id}".`);
      if (!op.set || typeof op.set !== 'object' || 'id' in op.set) throw new AgentOpError(`${where}: "set" must be an object of fields (not "id").`);
      // null removes an optional field (e.g. a width override); everything else replaces the field
      const item = { ...found.item };
      for (const [k, v] of Object.entries(op.set)) { if (v === null) delete item[k]; else item[k] = v; }
      if (found.collection === 'walls') {
        const refused = agentWallUpdate(found.item, item, op.set);
        if (refused) throw new AgentOpError(`${where}: ${refused}`);
      }
      found.floor[found.collection][found.index] = item;
      changed.push(found.item.id);
    } else if (op?.op === 'add') {
      const floor = next.floors.find((f: any) => f.id === op.floorId);
      if (!floor) throw new AgentOpError(`${where}: no floor "${op.floorId}".`);
      if (!ELEMENT_COLLECTIONS.includes(op.collection)) throw new AgentOpError(`${where}: collection must be one of ${ELEMENT_COLLECTIONS.join(', ')}.`);
      if (!op.item || typeof op.item !== 'object' || typeof op.item.id !== 'string' || !op.item.id) throw new AgentOpError(`${where}: the item needs a string "id".`);
      if (findElement(next, op.item.id)) throw new AgentOpError(`${where}: id "${op.item.id}" is already used.`);
      (floor[op.collection] ??= []).push(op.item);
      changed.push(op.item.id);
    } else if (op?.op === 'remove') {
      const found = findElement(next, String(op.id));
      if (!found) throw new AgentOpError(`${where}: no element with id "${op.id}".`);
      const refused = found.collection === 'walls' ? lockedWallRemoval(found.item) : null;
      if (refused) throw new AgentOpError(`${where}: ${refused}`);
      found.floor[found.collection].splice(found.index, 1);
      withoutGroupMember(found.floor, found.item.id);
      changed.push(found.item.id);
    } else if (op?.op === 'updateFloor') {
      const floor = next.floors.find((f: any) => f.id === op.floorId);
      if (!floor) throw new AgentOpError(`${where}: no floor "${op.floorId}".`);
      for (const [k, v] of Object.entries(op.set ?? {})) {
        if (!FLOOR_FIELDS.has(k)) throw new AgentOpError(`${where}: floor field "${k}" can't be set here (allowed: ${[...FLOOR_FIELDS].join(', ')}).`);
        floor[k] = v;
      }
      changed.push(floor.id);
    } else throw new AgentOpError(`${where}: unknown op; use update, add, remove or updateFloor.`);
  });
  try {
    return { project: readProject(next), changed };
  } catch (error) {
    throw new AgentOpError(`The result is not a valid project, nothing was changed: ${error instanceof Error ? error.message : error}`);
  }
}

/** The project without large binary payloads (background images, package attachments), for agents to read. */
export function leanProject(project: Project): Record<string, unknown> {
  const p: any = JSON.parse(JSON.stringify(project));
  for (const floor of p.floors ?? []) {
    if (floor.backgroundImage?.dataUrl) floor.backgroundImage = { ...floor.backgroundImage, dataUrl: `<${floor.backgroundImage.dataUrl.length} chars omitted>` };
  }
  if (p.projectPackage) p.projectPackage = { ...p.projectPackage, native: '<omitted>', assets: Object.fromEntries(
    Object.entries(p.projectPackage.assets ?? {}).map(([k, v]) => [k, `<${String(v).length} chars omitted>`])) };
  for (const c of p.customEntourage ?? []) if (c.dataUrl) c.dataUrl = `<${c.dataUrl.length} chars omitted>`;
  return p;
}

const OMITTED = /^<(?:\d+ chars )?omitted>$/;
const omitted = (value: unknown) => typeof value === 'string' && OMITTED.test(value);

/**
 * The opposite of leanProject, for a project an agent sends back: every "<N chars omitted>" placeholder is replaced
 * by the value the `current` project holds in the same place (a floor's background image by floor id, a custom
 * entourage image by its id, the package's native data and assets by name). Without this the placeholder would be
 * stored as the image. A placeholder with nothing to restore it from is refused, naming the field. Returns a copy.
 */
export function restoreOmitted(incoming: unknown, current: Project | null): unknown {
  if (!incoming || typeof incoming !== 'object') return incoming;
  const p: any = JSON.parse(JSON.stringify(incoming)), now: any = current;
  const restore = (where: string, found: unknown) => {
    if (typeof found === 'string' && !omitted(found) || found && typeof found === 'object') return found;
    throw new AgentOpError(`${where} is the placeholder that get_project shows in place of a large value, and the project being replaced has ` +
      'nothing there to put back. Send the real value, or leave the field out. Nothing was changed.');
  };
  (Array.isArray(p.floors) ? p.floors : []).forEach((floor: any, i: number) => {
    if (!omitted(floor?.backgroundImage?.dataUrl)) return;
    const previous = now?.floors?.find((f: any) => f.id === floor.id);
    floor.backgroundImage.dataUrl = restore(`floors[${i}].backgroundImage.dataUrl`, previous?.backgroundImage?.dataUrl);
  });
  (Array.isArray(p.customEntourage) ? p.customEntourage : []).forEach((custom: any, i: number) => {
    if (!omitted(custom?.dataUrl)) return;
    custom.dataUrl = restore(`customEntourage[${i}].dataUrl`, now?.customEntourage?.find((c: any) => c.id === custom.id)?.dataUrl);
  });
  const pack = p.projectPackage;
  if (pack && typeof pack === 'object') {
    if (omitted(pack.native)) pack.native = restore('projectPackage.native', now?.projectPackage?.native);
    for (const [name, value] of Object.entries(pack.assets && typeof pack.assets === 'object' ? pack.assets : {})) {
      if (omitted(value)) pack.assets[name] = restore(`projectPackage.assets["${name}"]`, now?.projectPackage?.assets?.[name]);
    }
  }
  return p;
}

/** Floors with element counts and rooms, for a quick look. */
export function summarizeProject(project: Project) {
  return {
    id: project.id, name: project.name, activeFloorId: project.activeFloorId, updatedAt: project.updatedAt,
    floors: (project.floors as any[]).map(f => {
      // The area the editor states: less the opening a stair cuts in this floor. The stored value otherwise.
      const openings = openingOutlines(stairFloors(project, f.id), f.id);
      const stated = openings.length ? new Map(statedRooms(f, 'centerline', [], openings).map(room => [room.id, room.area])) : null;
      return {
        id: f.id, name: f.name, level: f.level, elevation: f.elevation,
        counts: Object.fromEntries(ELEMENT_COLLECTIONS.map(c => [c, Array.isArray(f[c]) ? f[c].length : 0]).filter(([, n]) => n)),
        rooms: (f.rooms ?? []).map((r: any) => ({ id: r.id, name: r.name, area: stated?.get(r.id) ?? r.area })),
      };
    }),
  };
}

/** How many elements list_elements returns when no limit is given. */
export const LIST_DEFAULT_LIMIT = 200;
type ListFilter = { floorId?: string; collection?: string; query?: string; limit?: number };

/**
 * Elements matching a filter, one compact record each, with how many match in all. `query` matches id, catalog id,
 * name, text or label (case-insensitive). When the list stops at the limit, `truncated` and `note` say so.
 */
export function listElementsPage(project: Project, filter: ListFilter = {}): { items: Record<string, unknown>[]; total: number; truncated?: true; note?: string } {
  const q = filter.query?.toLowerCase();
  const limit = typeof filter.limit === 'number' && filter.limit >= 1 ? Math.floor(filter.limit) : LIST_DEFAULT_LIMIT;
  const items: Record<string, unknown>[] = [];
  let total = 0;
  for (const floor of project.floors as any[]) {
    if (filter.floorId && floor.id !== filter.floorId) continue;
    for (const collection of ELEMENT_COLLECTIONS) {
      if (filter.collection && collection !== filter.collection) continue;
      for (const item of floor[collection] ?? []) {
        const text = [item.id, item.catalogId, item.name, item.sourceCategory, item.text, item.label, item.type].filter(Boolean).join(' ').toLowerCase();
        if (q && !text.includes(q)) continue;
        total++;
        if (items.length >= limit) continue;
        const { dataUrl, details, ...rest } = item;
        items.push({ floorId: floor.id, collection, ...rest });
      }
    }
  }
  if (total <= items.length) return { items, total };
  return { items, total, truncated: true, note: `Showing ${items.length} of ${total} matching elements. Narrow the filter (floorId, collection, query) or pass a higher limit.` };
}

/** The records alone (at most `limit`, 200 by default); listElementsPage also says whether more match. */
export function listElements(project: Project, filter: ListFilter = {}) {
  return listElementsPage(project, filter).items;
}
