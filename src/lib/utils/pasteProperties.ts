import type { Annotation, Column, Door, EntourageItem, Floor, FurnitureItem, Measurement, Stair, TextAnnotation, Wall, Window } from '$lib/models/types';

/**
 * Which fields Paste Properties carries from the copied item to the selected ones, per kind.
 *
 * `copied` is what the thing is and how it looks. `alike` is copied only between two of the same
 * model (a chair's size onto the same chair, not onto a table). `kept` always stays the target's:
 * its identity, where it is, which way it faces, what it is attached to, its lock and its notes.
 *
 * Every field of the type must be in a list. A field added to the model without being placed
 * here fails `npm run check` at this call (a missing second argument), so the decision is made
 * when the field is added.
 */
export function fields<T>() {
  return <C extends keyof T = never, A extends keyof T = never, K extends keyof T = never>(
    lists: { copied: readonly C[]; alike?: readonly A[]; kept: readonly K[] },
    ..._unlisted: [Exclude<keyof T, C | A | K>] extends [never] ? [] : [unlisted: Exclude<keyof T, C | A | K>]
  ) => ({ copied: lists.copied as readonly string[], alike: (lists.alike ?? []) as readonly string[], kept: lists.kept as readonly string[] });
}

type Item = Record<string, unknown> & { id: string };
type Rule = { list: keyof Floor; copied: readonly string[]; alike: readonly string[]; kept: readonly string[]; sameModel?: (a: Item, b: Item) => boolean };

export const PROPERTY_RULES = {
  wall: { list: 'walls', ...fields<Wall>()({
    copied: ['thickness', 'height', 'startHeight', 'endHeight', 'color', 'texture', 'interiorColor', 'interiorTexture', 'exteriorColor', 'exteriorTexture'],
    kept: ['id', 'start', 'end', 'curvePoint', 'scanOutline', 'scanTilt', 'details', 'locked'] }) },
  // Hinge side and opening side say how the door sits in its wall, like a rotation.
  door: { list: 'doors', ...fields<Door>()({
    copied: ['type', 'width', 'height', 'frameColor', 'leafStyle'],
    kept: ['id', 'wallId', 'position', 'swingDirection', 'flipSide', 'details'] }) },
  window: { list: 'windows', ...fields<Window>()({
    copied: ['type', 'width', 'height', 'sillHeight'],
    kept: ['id', 'wallId', 'position', 'details'] }) },
  // The model itself is never swapped. Scale is the size set by dragging a handle; its sign is the target's mirroring.
  furniture: { list: 'furniture', ...fields<FurnitureItem>()({
    copied: ['color', 'material'],
    alike: ['width', 'depth', 'height', 'scale'],
    kept: ['id', 'catalogId', 'customModelId', 'sourceCategory', 'position', 'rotation', 'elevation', 'locked', 'details'] }),
    // Imported objects without a catalog match share one catalogId; their scanned category tells them apart.
    sameModel: (a: Item, b: Item) => a.catalogId === b.catalogId && a.customModelId === b.customModelId && a.sourceCategory === b.sourceCategory },
  stair: { list: 'stairs', ...fields<Stair>()({
    copied: ['width', 'depth', 'riserCount', 'direction', 'stairType', 'height', 'closedAbove', 'winders'],
    // Flipping is orientation, like rotation.
    kept: ['id', 'position', 'rotation', 'flipped'] }) },
  column: { list: 'columns', ...fields<Column>()({
    copied: ['shape', 'diameter', 'height', 'color'],
    kept: ['id', 'position', 'rotation'] }) },
  symbol: { list: 'entourage', ...fields<EntourageItem>()({
    copied: ['opacity'],
    alike: ['width'],
    kept: ['id', 'defId', 'position', 'rotation', 'locked'] }),
    sameModel: (a: Item, b: Item) => a.defId === b.defId },
  // A note keeps its words.
  note: { list: 'textAnnotations', ...fields<TextAnnotation>()({
    copied: ['fontSize', 'color'],
    kept: ['id', 'x', 'y', 'text', 'rotation'] }) },
  // A measurement or dimension is only where it is and what it says.
  measurement: { list: 'measurements', ...fields<Measurement>()({ copied: [], kept: ['id', 'x1', 'y1', 'x2', 'y2'] }) },
  dimension: { list: 'annotations', ...fields<Annotation>()({ copied: [], kept: ['id', 'x1', 'y1', 'x2', 'y2', 'label', 'offset'] }) },
} satisfies Record<string, Rule>;

export type PropertyKind = keyof typeof PROPERTY_RULES;
const KINDS = Object.keys(PROPERTY_RULES) as PropertyKind[];
const rule = (kind: PropertyKind): Rule => PROPERTY_RULES[kind];

/** The element with this id on the floor, with its kind; rooms and guides are not elements here. */
function element(floor: Floor, id: string): { kind: PropertyKind; item: Item } | null {
  for (const kind of KINDS) {
    const item = (floor[rule(kind).list] as Item[] | undefined)?.find(item => item.id === id);
    if (item) return { kind, item };
  }
  return null;
}

/** The copied item each kind takes its properties from: the first of that kind in the clipboard. */
function propertySources(source: Floor, ids: readonly string[]): Map<PropertyKind, Item> {
  const sources = new Map<PropertyKind, Item>();
  for (const id of ids) {
    const found = element(source, id);
    if (found && !sources.has(found.kind) && rule(found.kind).copied.length + rule(found.kind).alike.length > 0) sources.set(found.kind, found.item);
  }
  return sources;
}

function assign(kind: PropertyKind, from: Item, to: Item) {
  const { copied, alike, sameModel } = rule(kind);
  for (const key of [...copied, ...(sameModel?.(from, to) ? alike : [])]) {
    // A locked wall keeps its plan geometry; its looks and heights are still pasted.
    if (kind === 'wall' && to.locked === true && key === 'thickness') continue;
    const value = from[key];
    if (value === undefined) delete to[key];
    else if (kind === 'furniture' && key === 'scale') {
      const size = value as FurnitureItem['scale'], facing = (to.scale ?? { x: 1, y: 1, z: 1 }) as FurnitureItem['scale'];
      const axis = (k: 'x' | 'y' | 'z') => Math.abs(size[k]) * (facing[k] < 0 ? -1 : 1);
      to.scale = { x: axis('x'), y: axis('y'), z: axis('z') };
    } else to[key] = structuredClone(value);
  }
}

export interface PropertyPaste {
  /** Targets of a kind the clipboard holds: they now have the copied properties. */
  applied: number;
  /** Targets left alone: a different kind from anything copied, or a kind without properties. */
  skipped: number;
  /** Whether the clipboard holds anything with properties at all. */
  hasSource: boolean;
}

/** Whether Paste Properties would reach at least one of `targetIds`. */
export function propertiesApply(source: Floor, sourceIds: readonly string[], floor: Floor, targetIds: Iterable<string>): boolean {
  const sources = propertySources(source, sourceIds);
  for (const id of targetIds) {
    const target = element(floor, id);
    if (target && sources.has(target.kind)) return true;
  }
  return false;
}

/**
 * Give the elements `targetIds` of `floor` the properties of the copied item of their kind
 * (PROPERTY_RULES). `source` is the floor as it was copied and `sourceIds` what was copied
 * from it. Mutates floor only; ids that are not elements of it are ignored.
 */
export function applyCopiedProperties(source: Floor, sourceIds: readonly string[], floor: Floor, targetIds: Iterable<string>): PropertyPaste {
  const sources = propertySources(source, sourceIds);
  const result: PropertyPaste = { applied: 0, skipped: 0, hasSource: sources.size > 0 };
  for (const id of new Set(targetIds)) {
    const target = element(floor, id);
    if (!target) continue;
    const from = sources.get(target.kind);
    if (!from) { result.skipped++; continue; }
    assign(target.kind, from, target.item);
    result.applied++;
  }
  return result;
}
