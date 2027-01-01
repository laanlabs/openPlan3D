/** Geometry-aware multi-variant room auto-furnishing engine respecting doors, windows, and walkways. */

import type { Floor, Point, Project, Room, Wall } from '$lib/models/types';
import { AgentOpError, findElement } from './agentOps';
import {
  formatBrandNote,
  pickBrandProductForCatalogId,
  type BrandId,
} from './brandCatalog';
import { getCatalogItem } from './furnitureCatalog';
import { pointInPolygon, pointToSegmentDist } from './hitTesting';
import { readProject } from './projectValidation';
import { resolveRoomGeometry } from './roomDetection';

export type FurnishRoomPreset = 'auto' | 'living' | 'bedroom' | 'dining' | 'office' | 'kitchen' | 'bathroom';
export type ConcreteFurnishPreset = Exclude<FurnishRoomPreset, 'auto'>;
export type FurnishBrandOption = 'generic' | 'mixed' | BrandId;

export interface AutoFurnishItemSpec {
  catalogId: string;
  name: string;
  position: Point;
  rotation: number;
  width: number;
  depth: number;
  height: number;
  elevation?: number;
  color?: string;
  sku?: string;
  brand?: BrandId;
  price?: number;
  link?: string;
  note?: string;
}

export interface AutoFurnishVariant {
  id: string;
  index: number;
  label: string;
  strategy: string;
  score: number;
  doorClearanceOk: boolean;
  windowLightPreserved: boolean;
  minWalkwayCm: number;
  itemCount: number;
  estimatedCostEur: number;
  items: AutoFurnishItemSpec[];
}

export interface AutoFurnishProposalResult {
  roomId: string;
  roomName: string;
  floorId: string;
  preset: ConcreteFurnishPreset;
  areaM2: number;
  polygon: Point[];
  doorKeepOuts: Array<{ x: number; y: number; radius: number }>;
  windowZones: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  variants: AutoFurnishVariant[];
}

export interface AutoFurnishOpArgs {
  roomId?: string;
  floorId?: string;
  roomType?: FurnishRoomPreset;
  brand?: FurnishBrandOption;
  variantIndex?: number;
  previewOnly?: boolean;
  replaceExisting?: boolean;
  description?: string;
}

interface WallEdge {
  wall: Wall;
  start: Point;
  end: Point;
  mid: Point;
  length: number;
  tx: number;
  ty: number;
  nx: number;
  ny: number;
  inset: number;
  hasDoor: boolean;
  hasWindow: boolean;
  windowSpans: Array<{ t0: number; t1: number }>;
  doorSpans: Array<{ t0: number; t1: number }>;
  score: number;
}

interface RoomContext {
  room: Room;
  polygon: Point[];
  edges: WallEdge[];
  doorKeepOuts: Array<{ x: number; y: number; radius: number }>;
  windowZones: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  cx: number;
  cy: number;
  spanX: number;
  spanY: number;
  areaM2: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const normDeg = (deg: number) => ((deg % 360) + 360) % 360;

function stripAccents(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Infer the best furnishing preset from the room name and area. */
export function inferRoomPreset(room: Pick<Room, 'name'>, areaM2: number): ConcreteFurnishPreset {
  const name = stripAccents(room.name || '');
  if (/bath|bano|aseo|\bwc\b|toilet|banheiro|salle de bain|\bbad\b/.test(name)) return 'bathroom';
  if (/kitchen|cocina|cozinha|cuisine|kuche/.test(name)) return 'kitchen';
  if (/dining|comedor|jantar|esszimmer|salle a manger/.test(name)) return 'dining';
  if (/office|despacho|estudio|study|escritorio|bureau|arbeitszimmer|work/.test(name)) return 'office';
  if (/bed|dormitorio|\bhab\b|habitacion|quarto|chambre|schlaf|master|suite/.test(name)) return 'bedroom';
  if (/living|salon|estar|lounge|sala|wohn|sejour/.test(name)) return 'living';
  if (areaM2 < 6.5) return 'bathroom';
  if (areaM2 < 11) return 'office';
  if (areaM2 < 16) return 'bedroom';
  return 'living';
}

function pointAlongWall(wall: Wall, t: number): Point {
  const clamped = Math.max(0, Math.min(1, t));
  if (wall.curvePoint) {
    const inv = 1 - clamped;
    return {
      x: inv * inv * wall.start.x + 2 * inv * clamped * wall.curvePoint.x + clamped * clamped * wall.end.x,
      y: inv * inv * wall.start.y + 2 * inv * clamped * wall.curvePoint.y + clamped * clamped * wall.end.y,
    };
  }
  return {
    x: wall.start.x + (wall.end.x - wall.start.x) * clamped,
    y: wall.start.y + (wall.end.y - wall.start.y) * clamped,
  };
}

function polygonArea(poly: Point[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    sum += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  return Math.abs(sum / 2);
}

function itemAxes(rotationDeg: number) {
  const rad = (rotationDeg * Math.PI) / 180;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  return { ux, uy, vx: -uy, vy: ux };
}

function itemCorners(pos: Point, width: number, depth: number, rotationDeg: number): Point[] {
  const { ux, uy, vx, vy } = itemAxes(rotationDeg);
  const hw = width / 2;
  const hd = depth / 2;
  return [
    { x: pos.x - ux * hw - vx * hd, y: pos.y - uy * hw - vy * hd },
    { x: pos.x + ux * hw - vx * hd, y: pos.y + uy * hw - vy * hd },
    { x: pos.x + ux * hw + vx * hd, y: pos.y + uy * hw + vy * hd },
    { x: pos.x - ux * hw + vx * hd, y: pos.y - uy * hw + vy * hd },
  ];
}

function sampleItemPoints(spec: AutoFurnishItemSpec): Point[] {
  const corners = itemCorners(spec.position, spec.width, spec.depth, spec.rotation);
  const mids: Point[] = [];
  for (let i = 0; i < 4; i++) {
    const a = corners[i];
    const b = corners[(i + 1) % 4];
    mids.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  return [spec.position, ...corners, ...mids];
}

function obbSeparation(a: AutoFurnishItemSpec, b: AutoFurnishItemSpec, pad: number): number {
  const ax = itemAxes(a.rotation);
  const bx = itemAxes(b.rotation);
  const dx = b.position.x - a.position.x;
  const dy = b.position.y - a.position.y;
  const axes = [
    { x: ax.ux, y: ax.uy },
    { x: ax.vx, y: ax.vy },
    { x: bx.ux, y: bx.uy },
    { x: bx.vx, y: bx.vy },
  ];
  let maxGap = -Infinity;
  for (const axis of axes) {
    const dist = Math.abs(dx * axis.x + dy * axis.y);
    const ra =
      (a.width / 2) * Math.abs(ax.ux * axis.x + ax.uy * axis.y) +
      (a.depth / 2) * Math.abs(ax.vx * axis.x + ax.vy * axis.y);
    const rb =
      (b.width / 2) * Math.abs(bx.ux * axis.x + bx.uy * axis.y) +
      (b.depth / 2) * Math.abs(bx.vx * axis.x + bx.vy * axis.y);
    const gap = dist - (ra + rb + pad);
    if (gap > maxGap) maxGap = gap;
  }
  return maxGap;
}

function pointToObbDist(p: Point, spec: AutoFurnishItemSpec): number {
  const { ux, uy, vx, vy } = itemAxes(spec.rotation);
  const dx = p.x - spec.position.x;
  const dy = p.y - spec.position.y;
  const lx = dx * ux + dy * uy;
  const ly = dx * vx + dy * vy;
  const cx = Math.max(-spec.width / 2, Math.min(spec.width / 2, lx));
  const cy = Math.max(-spec.depth / 2, Math.min(spec.depth / 2, ly));
  return Math.hypot(lx - cx, ly - cy);
}

function buildRoomContext(floor: Floor, room: Room, polygon: Point[]): RoomContext {
  const wallSet = new Set(room.walls);
  const doorKeepOuts: RoomContext['doorKeepOuts'] = [];
  const windowZones: RoomContext['windowZones'] = [];
  const edges: WallEdge[] = [];

  for (const wall of floor.walls) {
    if (!wallSet.has(wall.id)) continue;
    const dx = wall.end.x - wall.start.x;
    const dy = wall.end.y - wall.start.y;
    const length = Math.hypot(dx, dy);
    if (length < 40) continue;
    const tx = dx / length;
    const ty = dy / length;
    const mid = pointAlongWall(wall, 0.5);
    const c1 = { x: -ty, y: tx };
    const c2 = { x: ty, y: -tx };
    const testDist = Math.max(wall.thickness / 2, 8) + 12;
    const in1 = pointInPolygon({ x: mid.x + c1.x * testDist, y: mid.y + c1.y * testDist }, polygon);
    const in2 = pointInPolygon({ x: mid.x + c2.x * testDist, y: mid.y + c2.y * testDist }, polygon);
    let nx = c1.x;
    let ny = c1.y;
    if (!in1 && in2) {
      nx = c2.x;
      ny = c2.y;
    } else if (!in1 && !in2) {
      const cx = polygon.reduce((s, p) => s + p.x, 0) / polygon.length;
      const cy = polygon.reduce((s, p) => s + p.y, 0) / polygon.length;
      if ((cx - mid.x) * c2.x + (cy - mid.y) * c2.y > (cx - mid.x) * c1.x + (cy - mid.y) * c1.y) {
        nx = c2.x;
        ny = c2.y;
      }
    }

    const wallDoors = floor.doors.filter((d) => d.wallId === wall.id);
    const wallWindows = floor.windows.filter((w) => w.wallId === wall.id);
    const doorSpans = wallDoors.map((d) => {
      const halfT = (d.width / 2 + 12) / length;
      const pt = pointAlongWall(wall, d.position);
      doorKeepOuts.push({
        x: r2(pt.x + nx * Math.min(d.width * 0.45, 50)),
        y: r2(pt.y + ny * Math.min(d.width * 0.45, 50)),
        radius: r2(Math.max(d.width * 0.85, 80)),
      });
      return { t0: Math.max(0, d.position - halfT), t1: Math.min(1, d.position + halfT) };
    });
    const windowSpans = wallWindows.map((w) => {
      const halfT = w.width / 2 / length;
      const p1 = pointAlongWall(wall, w.position - halfT);
      const p2 = pointAlongWall(wall, w.position + halfT);
      windowZones.push({ x1: r2(p1.x), y1: r2(p1.y), x2: r2(p2.x), y2: r2(p2.y) });
      return { t0: Math.max(0, w.position - halfT), t1: Math.min(1, w.position + halfT) };
    });

    const doorPenalty = wallDoors.length * 140;
    const windowPenalty = wallWindows.length * 40;
    edges.push({
      wall,
      start: wall.start,
      end: wall.end,
      mid,
      length,
      tx,
      ty,
      nx,
      ny,
      inset: Math.max(wall.thickness / 2, 7.5) + 4,
      hasDoor: wallDoors.length > 0,
      hasWindow: wallWindows.length > 0,
      doorSpans,
      windowSpans,
      score: length - doorPenalty - windowPenalty,
    });
  }

  edges.sort((a, b) => b.score - a.score);
  const xs = polygon.map((p) => p.x);
  const ys = polygon.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  return {
    room,
    polygon,
    edges,
    doorKeepOuts,
    windowZones,
    minX,
    maxX,
    minY,
    maxY,
    cx: (minX + maxX) / 2,
    cy: (minY + maxY) / 2,
    spanX: maxX - minX,
    spanY: maxY - minY,
    areaM2: r2(polygonArea(polygon) / 10_000),
  };
}

function makeSpec(catalogId: string, position: Point, rotation: number, width?: number, depth?: number): AutoFurnishItemSpec | null {
  const cat = getCatalogItem(catalogId);
  if (!cat) return null;
  return {
    catalogId: cat.id,
    name: cat.name,
    position: { x: r2(position.x), y: r2(position.y) },
    rotation: r2(normDeg(rotation)),
    width: width ?? cat.width,
    depth: depth ?? cat.depth,
    height: cat.height,
  };
}

function canPlace(
  ctx: RoomContext,
  spec: AutoFurnishItemSpec,
  placed: AutoFurnishItemSpec[],
  opts: { allowOverlap?: boolean; clearance?: number; ignoreWindow?: boolean; allowTightWall?: boolean } = {},
): boolean {
  const isRug = spec.height <= 5;
  const pts = sampleItemPoints(spec);
  for (const pt of pts) {
    if (!pointInPolygon(pt, ctx.polygon)) return false;
  }
  const corners = itemCorners(spec.position, spec.width, spec.depth, spec.rotation);
  const minWallPad = opts.allowTightWall ? 1 : 2;
  for (const edge of ctx.edges) {
    const req = Math.max(edge.wall.thickness / 2, 7) + minWallPad;
    for (const c of corners) {
      if (pointToSegmentDist(c, edge.start, edge.end) < req) return false;
    }
  }
  if (!isRug) {
    for (const ko of ctx.doorKeepOuts) {
      if (pointToObbDist({ x: ko.x, y: ko.y }, spec) < ko.radius * 0.72) return false;
    }
    if (!opts.ignoreWindow && spec.height > 110) {
      for (const wz of ctx.windowZones) {
        for (const c of corners) {
          if (pointToSegmentDist(c, { x: wz.x1, y: wz.y1 }, { x: wz.x2, y: wz.y2 }) < 40) return false;
        }
      }
    }
    if (!opts.allowOverlap) {
      const clearance = opts.clearance ?? 6;
      for (const other of placed) {
        if (other.height <= 5) continue;
        if (obbSeparation(spec, other, clearance) < 0) return false;
      }
    }
  }
  return true;
}

function wallFacingRotation(edge: WallEdge): number {
  return normDeg((Math.atan2(edge.ny, edge.nx) * 180) / Math.PI - 90);
}

function placeOnWall(
  ctx: RoomContext,
  placed: AutoFurnishItemSpec[],
  edge: WallEdge | undefined,
  catalogId: string,
  preferredT = 0.5,
  opts: { gap?: number; clearance?: number; offsetLateral?: number; ignoreWindow?: boolean } = {},
): AutoFurnishItemSpec | null {
  if (!edge) return null;
  const cat = getCatalogItem(catalogId);
  if (!cat) return null;
  const rot = wallFacingRotation(edge);
  const gap = opts.gap ?? 4;
  const candidates = opts.offsetLateral !== undefined ? [preferredT] : [preferredT, 0.35, 0.65, 0.25, 0.75, 0.5];
  for (const t of candidates) {
    const base = pointAlongWall(edge.wall, t);
    const lat = opts.offsetLateral ?? 0;
    const pos = {
      x: base.x + edge.tx * lat + edge.nx * (Math.max(edge.wall.thickness / 2, 7.5) + cat.depth / 2 + gap),
      y: base.y + edge.ty * lat + edge.ny * (Math.max(edge.wall.thickness / 2, 7.5) + cat.depth / 2 + gap),
    };
    const spec = makeSpec(catalogId, pos, rot);
    if (spec && canPlace(ctx, spec, placed, { clearance: opts.clearance, ignoreWindow: opts.ignoreWindow, allowTightWall: true })) {
      placed.push(spec);
      return spec;
    }
  }
  return null;
}

function placeAt(
  ctx: RoomContext,
  placed: AutoFurnishItemSpec[],
  catalogId: string,
  pos: Point,
  rotation: number,
  opts: { allowOverlap?: boolean; clearance?: number; width?: number; depth?: number } = {},
): AutoFurnishItemSpec | null {
  const spec = makeSpec(catalogId, pos, rotation, opts.width, opts.depth);
  if (!spec) return null;
  if (canPlace(ctx, spec, placed, opts)) {
    placed.push(spec);
    return spec;
  }
  return null;
}

function oppositeEdge(ctx: RoomContext, anchor: WallEdge): WallEdge | undefined {
  let best: WallEdge | undefined;
  let bestDot = -0.5;
  for (const e of ctx.edges) {
    if (e === anchor) continue;
    const dot = e.nx * anchor.nx + e.ny * anchor.ny;
    if (dot < bestDot) {
      bestDot = dot;
      best = e;
    }
  }
  return best;
}

function sideEdge(ctx: RoomContext, anchor: WallEdge, skip?: WallEdge): WallEdge | undefined {
  return ctx.edges.find((e) => e !== anchor && e !== skip && Math.abs(e.nx * anchor.nx + e.ny * anchor.ny) < 0.4);
}

function buildPresetItems(ctx: RoomContext, preset: ConcreteFurnishPreset, variantIdx: number): { label: string; strategy: string; items: AutoFurnishItemSpec[] } {
  const items: AutoFurnishItemSpec[] = [];
  const e0 = ctx.edges[0];
  const e1 = ctx.edges[1] ?? e0;
  const e2 = ctx.edges[2] ?? e1;
  const anchor = variantIdx === 0 ? e0 : variantIdx === 1 ? e1 : e2;
  const opp = anchor ? oppositeEdge(ctx, anchor) : undefined;
  const side = anchor ? sideEdge(ctx, anchor, opp) : undefined;
  const centerRot = e0 && e0.nx !== 0 ? 90 : 0;

  if (preset === 'living') {
    const sofaId = variantIdx === 2 && ctx.areaM2 >= 15 ? 'sofa_l' : variantIdx === 1 ? 'loveseat' : 'sofa';
    const sofa = placeOnWall(ctx, items, anchor, sofaId, 0.5) ?? placeOnWall(ctx, items, e0, 'loveseat', 0.5);
    if (sofa && anchor) {
      const tablePos = { x: sofa.position.x + anchor.nx * (sofa.depth / 2 + 65), y: sofa.position.y + anchor.ny * (sofa.depth / 2 + 65) };
      placeAt(ctx, items, 'rug', { x: sofa.position.x + anchor.nx * (sofa.depth / 2 + 55), y: sofa.position.y + anchor.ny * (sofa.depth / 2 + 55) }, sofa.rotation, { allowOverlap: true, width: Math.min(240, Math.max(140, ctx.spanX * 0.55)), depth: Math.min(180, Math.max(120, ctx.spanY * 0.5)) });
      placeAt(ctx, items, 'coffee_table', tablePos, sofa.rotation);
    }
    placeOnWall(ctx, items, opp, 'tv_stand', 0.5);
    if (variantIdx === 1) {
      placeOnWall(ctx, items, side, 'chair', 0.4);
      placeOnWall(ctx, items, side, 'chair', 0.72);
    } else if (variantIdx === 2) {
      placeOnWall(ctx, items, side, 'desk', 0.45);
      placeOnWall(ctx, items, side, 'bookshelf', 0.8);
    } else {
      placeOnWall(ctx, items, side, 'chair', 0.5);
      placeOnWall(ctx, items, anchor, 'floor_lamp', 0.16, { gap: 4 });
    }
    placeOnWall(ctx, items, opp ?? side, 'floor_plant', 0.18, { gap: 4 });
    return {
      label: variantIdx === 0 ? 'Classic Living' : variantIdx === 1 ? 'Open Conversation' : 'Lounge & Corner',
      strategy: variantIdx === 0 ? 'Primary wall sofa & opposite TV' : variantIdx === 1 ? 'Compact loveseat with wide circulation' : 'L-sofa or lounge with study corner',
      items,
    };
  }

  if (preset === 'bedroom') {
    const bedId = ctx.areaM2 >= 11 ? 'bed_queen' : 'bed_twin';
    const bed = placeOnWall(ctx, items, anchor, bedId, 0.5) ?? placeOnWall(ctx, items, e0, 'bed_twin', 0.5);
    if (bed && anchor) {
      placeAt(ctx, items, 'rug', bed.position, bed.rotation, { allowOverlap: true, width: Math.min(240, bed.width + 40), depth: Math.min(200, bed.depth + 30) });
      const off = bed.width / 2 + 30;
      placeOnWall(ctx, items, anchor, 'nightstand', 0.5, { offsetLateral: off, clearance: 1 });
      placeOnWall(ctx, items, anchor, 'nightstand', 0.5, { offsetLateral: -off, clearance: 1 });
    }
    placeOnWall(ctx, items, opp ?? side, 'wardrobe', 0.5);
    if (variantIdx === 1) {
      placeOnWall(ctx, items, side, 'desk', 0.5);
      if (side) placeAt(ctx, items, 'office_chair', { x: ctx.cx, y: ctx.cy }, wallFacingRotation(side));
    } else {
      placeOnWall(ctx, items, side ?? opp, 'dresser', 0.45);
      placeOnWall(ctx, items, opp ?? side, 'floor_plant', 0.85);
    }
    return {
      label: variantIdx === 0 ? 'Master Classic' : variantIdx === 1 ? 'Bedroom + Study' : 'Alternate Orientation',
      strategy: variantIdx === 0 ? 'Centered bed with nightstands & wardrobe' : variantIdx === 1 ? 'Perpendicular bed with desk corner' : 'Shifted headboard maximizing light',
      items,
    };
  }

  if (preset === 'dining') {
    const rot = variantIdx === 1 ? normDeg(centerRot + 90) : centerRot;
    const table = placeAt(ctx, items, 'dining_table', { x: ctx.cx, y: ctx.cy }, rot);
    if (table) {
      placeAt(ctx, items, 'rug', table.position, rot, { allowOverlap: true, width: table.width + 80, depth: table.depth + 80 });
      const { ux, uy, vx, vy } = itemAxes(rot);
      const offsets = variantIdx === 2 ? [-32, 32] : [-32, 32];
      for (const s of [-1, 1]) {
        for (const ox of offsets) {
          const pos = { x: table.position.x + ux * ox + vx * (s * (table.depth / 2 + 30)), y: table.position.y + uy * ox + vy * (s * (table.depth / 2 + 30)) };
          placeAt(ctx, items, 'dining_chair', pos, s > 0 ? normDeg(rot + 180) : rot, { clearance: 2 });
        }
      }
    }
    placeOnWall(ctx, items, anchor, variantIdx === 1 ? 'bookshelf' : 'storage', 0.5);
    placeOnWall(ctx, items, side, 'floor_plant', 0.2);
    return {
      label: variantIdx === 0 ? 'Centered Dining' : variantIdx === 1 ? 'Cross-Axis Dining' : 'Sideboard Layout',
      strategy: variantIdx === 0 ? 'Table aligned with longest axis' : variantIdx === 1 ? 'Rotated table opening entry view' : 'Storage sideboard & warm rug',
      items,
    };
  }

  if (preset === 'office') {
    const winWall = ctx.edges.find((e) => e.hasWindow) ?? anchor;
    const deskWall = variantIdx === 0 ? winWall : variantIdx === 1 ? undefined : anchor;
    const desk = deskWall
      ? placeOnWall(ctx, items, deskWall, 'desk', 0.5)
      : placeAt(ctx, items, 'desk', { x: ctx.cx, y: ctx.cy }, centerRot);
    if (desk) {
      const { vx, vy } = itemAxes(desk.rotation);
      placeAt(ctx, items, 'office_chair', { x: desk.position.x + vx * (desk.depth / 2 + 30), y: desk.position.y + vy * (desk.depth / 2 + 30) }, normDeg(desk.rotation + 180), { clearance: 2 });
    }
    placeOnWall(ctx, items, e0 !== deskWall ? e0 : opp, 'bookshelf', 0.4);
    placeOnWall(ctx, items, side ?? opp, variantIdx === 2 ? 'chair' : 'storage', 0.65);
    placeOnWall(ctx, items, opp ?? side, 'floor_lamp', 0.2);
    return {
      label: variantIdx === 0 ? 'Window Light Desk' : variantIdx === 1 ? 'Executive Center' : 'Focus + Reading',
      strategy: variantIdx === 0 ? 'Desk positioned for daylight' : variantIdx === 1 ? 'Floating desk facing entrance' : 'Desk paired with reading armchair',
      items,
    };
  }

  if (preset === 'kitchen') {
    const wallA = anchor;
    const wallB = variantIdx >= 1 ? side : opp;
    const seq = ['fridge', 'counter', 'sink_k', 'stove', 'dishwasher'];
    if (wallA) {
      let t = 0.16;
      for (const id of seq) {
        if (placeOnWall(ctx, items, wallA, id, t, { gap: 2, clearance: 1 })) t += 0.19;
      }
    }
    if (variantIdx >= 1 && wallB) {
      placeOnWall(ctx, items, wallB, 'counter', 0.35, { gap: 2, clearance: 1 });
      placeOnWall(ctx, items, wallB, 'oven', 0.65, { gap: 2, clearance: 1 });
    }
    if (ctx.areaM2 >= 11) {
      const table = placeAt(ctx, items, 'dining_table', { x: ctx.cx, y: ctx.cy }, centerRot, { width: 100, depth: 70 });
      if (table) {
        const { vx, vy } = itemAxes(centerRot);
        placeAt(ctx, items, 'dining_chair', { x: table.position.x + vx * 60, y: table.position.y + vy * 60 }, normDeg(centerRot + 180), { clearance: 2 });
        placeAt(ctx, items, 'dining_chair', { x: table.position.x - vx * 60, y: table.position.y - vy * 60 }, centerRot, { clearance: 2 });
      }
    }
    return {
      label: variantIdx === 0 ? 'Linear Kitchen' : variantIdx === 1 ? 'L-Shaped Run' : 'Galley Workzone',
      strategy: variantIdx === 0 ? 'Compact single-wall work line' : variantIdx === 1 ? 'L-shaped counter across two walls' : 'Parallel prep & cooking run',
      items,
    };
  }

  // Bathroom
  const wetId = variantIdx === 1 && ctx.areaM2 >= 5 ? 'bathtub' : 'shower';
  placeOnWall(ctx, items, anchor, wetId, 0.25, { gap: 2, clearance: 2 });
  placeOnWall(ctx, items, opp ?? side, 'sink_b', 0.4, { gap: 2, clearance: 2 });
  placeOnWall(ctx, items, side ?? opp, 'toilet', 0.7, { gap: 2, clearance: 2 });
  if (variantIdx === 2) placeOnWall(ctx, items, opp ?? anchor, 'washer_dryer', 0.78, { gap: 2, clearance: 2 });
  return {
    label: variantIdx === 0 ? 'Shower Efficiency' : variantIdx === 1 ? 'Bathtub Spa' : 'Bath + Laundry',
    strategy: variantIdx === 0 ? 'Corner shower maximizing floor space' : variantIdx === 1 ? 'Full bathtub along back wall' : 'Adds compact washer/dryer',
    items,
  };
}

function evaluateVariant(ctx: RoomContext, items: AutoFurnishItemSpec[]) {
  const solid = items.filter((i) => i.height > 5);
  let doorClearanceOk = true;
  for (const ko of ctx.doorKeepOuts) {
    if (solid.some((s) => pointToObbDist({ x: ko.x, y: ko.y }, s) < ko.radius * 0.65)) {
      doorClearanceOk = false;
      break;
    }
  }
  let windowLightPreserved = true;
  for (const wz of ctx.windowZones) {
    for (const s of solid) {
      if (s.height <= 110) continue;
      if (itemCorners(s.position, s.width, s.depth, s.rotation).some((c) => pointToSegmentDist(c, { x: wz.x1, y: wz.y1 }, { x: wz.x2, y: wz.y2 }) < 40)) {
        windowLightPreserved = false;
        break;
      }
    }
  }
  let minWalkwayCm = solid.length < 2 ? Math.round(Math.min(ctx.spanX, ctx.spanY) * 0.6) : 160;
  for (let i = 0; i < solid.length; i++) {
    for (let j = i + 1; j < solid.length; j++) {
      const gap = obbSeparation(solid[i], solid[j], 0);
      if (gap > 20 && gap < minWalkwayCm) minWalkwayCm = Math.round(gap);
    }
  }
  const score = Math.min(
    100,
    Math.round(
      52 +
      Math.min(22, solid.length * 4) +
      (doorClearanceOk ? 12 : 0) +
      (windowLightPreserved ? 8 : 0) +
      (minWalkwayCm >= 65 ? 6 : 2),
    ),
  );
  return { score, doorClearanceOk, windowLightPreserved, minWalkwayCm };
}

/** Propose 2–3 optimized furniture layout variants for a room on `floor`. */
export function proposeRoomLayouts(
  floor: Floor,
  roomId?: string,
  options: { roomType?: FurnishRoomPreset; brand?: FurnishBrandOption } = {},
): AutoFurnishProposalResult {
  const faces = resolveRoomGeometry(floor).filter((f) => !f.room.floorOpening && f.polygon.length >= 3);
  if (!faces.length) {
    throw new AgentOpError('No enclosed rooms found on this floor to furnish.');
  }
  const face = roomId ? faces.find((f) => f.room.id === roomId) : faces[0];
  if (!face) {
    throw new AgentOpError(`No enclosed room found with id "${roomId}".`);
  }
  const ctx = buildRoomContext(floor, face.room, face.polygon);
  const preset: ConcreteFurnishPreset =
    options.roomType && options.roomType !== 'auto'
      ? options.roomType
      : inferRoomPreset(face.room, ctx.areaM2);
  const brandOpt = options.brand && options.brand !== 'generic' ? options.brand : null;

  const built = [0, 1, 2].map((idx) => {
    const raw = buildPresetItems(ctx, preset, idx);
    const items = brandOpt
      ? raw.items.map((spec) => {
          const prod = pickBrandProductForCatalogId(spec.catalogId, brandOpt);
          if (!prod) return spec;
          return {
            ...spec,
            name: prod.name,
            color: prod.color,
            sku: prod.sku,
            brand: prod.brand,
            price: prod.priceEur,
            link: prod.link,
            note: formatBrandNote(prod),
          };
        })
      : raw.items;
    const estimatedCostEur = r2(items.reduce((sum, item) => sum + (item.price ?? 0), 0));
    const metrics = evaluateVariant(ctx, items);
    return {
      id: `${preset}-v${idx + 1}`,
      index: idx,
      label: raw.label,
      strategy: raw.strategy,
      ...metrics,
      itemCount: items.length,
      estimatedCostEur,
      items,
    } satisfies AutoFurnishVariant;
  });

  const unique: AutoFurnishVariant[] = [];
  const seen = new Set<string>();
  for (const v of built.sort((a, b) => b.score - a.score)) {
    const sig = v.items.map((i) => `${i.catalogId}:${Math.round(i.position.x / 10)}:${Math.round(i.position.y / 10)}`).sort().join('|');
    if (seen.has(sig) && unique.length >= 2) continue;
    seen.add(sig);
    unique.push({ ...v, index: unique.length });
  }

  return {
    roomId: face.room.id,
    roomName: face.room.name,
    floorId: floor.id,
    preset,
    areaM2: ctx.areaM2,
    polygon: face.polygon.map((p) => ({ x: r2(p.x), y: r2(p.y) })),
    doorKeepOuts: ctx.doorKeepOuts,
    windowZones: ctx.windowZones,
    variants: unique,
  };
}

function uniqueFurnId(project: Project): string {
  for (let i = 1; i < 100_000; i++) {
    const candidate = `furn-${i}`;
    if (!findElement(project, candidate)) return candidate;
  }
  return `furn-${Date.now().toString(36)}`;
}

/** Propose or apply a furniture layout variant to a room in one atomic validated operation. */
export function autoFurnishRoomOp(project: Project, args: AutoFurnishOpArgs) {
  const floorId = args.floorId ?? project.activeFloorId;
  const floor = project.floors.find((f) => f.id === floorId);
  if (!floor) throw new AgentOpError(`No floor "${floorId}".`);
  const proposal = proposeRoomLayouts(floor, args.roomId, { roomType: args.roomType, brand: args.brand });

  if (args.previewOnly) {
    return { applied: false as const, ...proposal };
  }

  const idx = args.variantIndex ?? 0;
  if (!Number.isInteger(idx) || idx < 0 || idx >= proposal.variants.length) {
    throw new AgentOpError(`variantIndex must be an integer between 0 and ${proposal.variants.length - 1}.`);
  }
  const chosen = proposal.variants[idx];
  const next: Project = JSON.parse(JSON.stringify(project));
  const nextFloor = next.floors.find((f) => f.id === floor.id)!;

  const removedIds: string[] = [];
  if (args.replaceExisting !== false) {
    nextFloor.furniture = nextFloor.furniture.filter((item) => {
      if (item.locked || item.catalogId.startsWith('sym_')) return true;
      if (pointInPolygon(item.position, proposal.polygon)) {
        removedIds.push(item.id);
        return false;
      }
      return true;
    });
  }

  const addedIds: string[] = [];
  for (const spec of chosen.items) {
    const id = uniqueFurnId(next);
    addedIds.push(id);
    const details = spec.price !== undefined || spec.link || spec.note
      ? {
          ...(spec.price !== undefined ? { price: spec.price } : {}),
          ...(spec.link ? { link: spec.link } : {}),
          ...(spec.note ? { note: spec.note } : {}),
        }
      : undefined;
    nextFloor.furniture.push({
      id,
      catalogId: spec.catalogId,
      position: { x: spec.position.x, y: spec.position.y },
      rotation: spec.rotation,
      scale: { x: 1, y: 1, z: 1 },
      ...(spec.color ? { color: spec.color } : {}),
      ...(details ? { details } : {}),
    });
  }

  const valid = readProject(next);
  return {
    project: valid,
    applied: true as const,
    floorId: floor.id,
    roomId: proposal.roomId,
    roomName: proposal.roomName,
    preset: proposal.preset,
    appliedVariantIndex: idx,
    variantLabel: chosen.label,
    addedIds,
    removedIds,
    variants: proposal.variants,
  };
}
