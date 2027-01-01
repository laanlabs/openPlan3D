/** Shopping list & room-grouped furniture/opening catalog sync using details.price and details.link. */

import type { Floor, Point, Project } from '$lib/models/types';
import { getCatalogItem, getFurnitureSize } from './furnitureCatalog';
import { pointInPolygon } from './hitTesting';
import { itemLinkHref } from './itemLink';
import { resolveRoomGeometry } from './roomDetection';

export type ShoppingCurrency = 'EUR' | 'USD' | 'GBP';

export interface ShoppingItemRow {
  id: string;
  floorId: string;
  floorName: string;
  kind: 'furniture' | 'doors' | 'windows';
  catalogId?: string;
  name: string;
  category: string;
  dimensionsLabel: string;
  roomId: string | null;
  roomName: string;
  price: number | null;
  link: string | null;
  linkHost: string | null;
  note: string;
}

export interface ShoppingRoomGroup {
  key: string;
  floorId: string;
  floorName: string;
  roomId: string | null;
  roomName: string;
  itemCount: number;
  pricedCount: number;
  linkedCount: number;
  subtotal: number;
  items: ShoppingItemRow[];
}

export interface ShoppingListSummary {
  groups: ShoppingRoomGroup[];
  totalItems: number;
  pricedItems: number;
  unpricedItems: number;
  linkedItems: number;
  grandTotal: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function polyAbsArea(poly: Point[]): number {
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    sum += poly[i].x * poly[j].y - poly[j].x * poly[i].y;
  }
  return Math.abs(sum / 2);
}

function linkHostOf(href: string | null): string | null {
  if (!href) return null;
  try {
    return new URL(href).hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }
}

export function resolveItemRoom(
  faces: ReturnType<typeof resolveRoomGeometry>,
  item: { position?: Point; wallId?: string },
  unassignedLabel = 'Unassigned',
): { roomId: string | null; roomName: string } {
  if (item.position) {
    const sorted = [...faces].sort((a, b) => polyAbsArea(a.polygon) - polyAbsArea(b.polygon));
    for (const face of sorted) {
      if (face.polygon.length >= 3 && pointInPolygon(item.position, face.polygon)) {
        return { roomId: face.room.id, roomName: face.room.name };
      }
    }
  } else if (item.wallId) {
    const match = faces.find((face) => face.room.walls.includes(item.wallId!));
    if (match) return { roomId: match.room.id, roomName: match.room.name };
  }
  return { roomId: null, roomName: unassignedLabel };
}

function readValidPrice(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? r2(raw) : null;
}

export function buildShoppingList(
  project: Project,
  options: { floorId?: string; includeOpenings?: boolean; unassignedLabel?: string } = {},
): ShoppingListSummary {
  const unassignedLabel = options.unassignedLabel ?? 'Unassigned';
  const targetFloors: Floor[] = options.floorId
    ? project.floors.filter((f) => f.id === options.floorId)
    : project.floors;

  const groupMap = new Map<string, ShoppingRoomGroup>();
  const floorOrder = new Map<string, number>();

  const pushRow = (floor: Floor, row: ShoppingItemRow) => {
    const key = `${floor.id}:${row.roomId ?? 'unassigned'}`;
    let group = groupMap.get(key);
    if (!group) {
      group = {
        key,
        floorId: floor.id,
        floorName: floor.name,
        roomId: row.roomId,
        roomName: row.roomName,
        itemCount: 0,
        pricedCount: 0,
        linkedCount: 0,
        subtotal: 0,
        items: [],
      };
      groupMap.set(key, group);
    }
    group.items.push(row);
    group.itemCount += 1;
    if (row.price !== null) {
      group.pricedCount += 1;
      group.subtotal = r2(group.subtotal + row.price);
    }
    if (row.link) group.linkedCount += 1;
  };

  targetFloors.forEach((floor, idx) => {
    floorOrder.set(floor.id, idx);
    const faces = resolveRoomGeometry(floor);

    for (const fi of floor.furniture) {
      if (fi.catalogId.startsWith('sym_')) continue;
      const cat = getCatalogItem(fi.catalogId);
      const size = getFurnitureSize(fi);
      const room = resolveItemRoom(faces, { position: fi.position }, unassignedLabel);
      const link = itemLinkHref(fi.details?.link);
      pushRow(floor, {
        id: fi.id,
        floorId: floor.id,
        floorName: floor.name,
        kind: 'furniture',
        catalogId: fi.catalogId,
        name: cat?.name ?? fi.catalogId,
        category: cat?.category ?? 'Furniture',
        dimensionsLabel: `${Math.round(size.width)}×${Math.round(size.depth)}×${Math.round(size.height)} cm`,
        roomId: room.roomId,
        roomName: room.roomName,
        price: readValidPrice(fi.details?.price),
        link,
        linkHost: linkHostOf(link),
        note: fi.details?.note ?? '',
      });
    }

    for (const door of floor.doors) {
      const price = readValidPrice(door.details?.price);
      const link = itemLinkHref(door.details?.link);
      if (!options.includeOpenings && price === null && !link) continue;
      const room = resolveItemRoom(faces, { wallId: door.wallId }, unassignedLabel);
      pushRow(floor, {
        id: door.id,
        floorId: floor.id,
        floorName: floor.name,
        kind: 'doors',
        name: `Door (${door.type})`,
        category: 'Doors',
        dimensionsLabel: `${Math.round(door.width)}×${Math.round(door.height)} cm`,
        roomId: room.roomId,
        roomName: room.roomName,
        price,
        link,
        linkHost: linkHostOf(link),
        note: door.details?.note ?? '',
      });
    }

    for (const win of floor.windows) {
      const price = readValidPrice(win.details?.price);
      const link = itemLinkHref(win.details?.link);
      if (!options.includeOpenings && price === null && !link) continue;
      const room = resolveItemRoom(faces, { wallId: win.wallId }, unassignedLabel);
      pushRow(floor, {
        id: win.id,
        floorId: floor.id,
        floorName: floor.name,
        kind: 'windows',
        name: `Window (${win.type})`,
        category: 'Windows',
        dimensionsLabel: `${Math.round(win.width)}×${Math.round(win.height)} cm`,
        roomId: room.roomId,
        roomName: room.roomName,
        price,
        link,
        linkHost: linkHostOf(link),
        note: win.details?.note ?? '',
      });
    }
  });

  const groups = [...groupMap.values()].sort((a, b) => {
    const fa = floorOrder.get(a.floorId) ?? 0;
    const fb = floorOrder.get(b.floorId) ?? 0;
    if (fa !== fb) return fa - fb;
    if (a.roomId === null && b.roomId !== null) return 1;
    if (a.roomId !== null && b.roomId === null) return -1;
    return a.roomName.localeCompare(b.roomName);
  });

  const allItems = groups.flatMap((g) => g.items);
  const pricedItems = allItems.filter((i) => i.price !== null).length;
  const linkedItems = allItems.filter((i) => i.link !== null).length;
  const grandTotal = r2(groups.reduce((sum, g) => sum + g.subtotal, 0));

  return {
    groups,
    totalItems: allItems.length,
    pricedItems,
    unpricedItems: allItems.length - pricedItems,
    linkedItems,
    grandTotal,
  };
}

function escapeCsv(value: string | number): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildShoppingListCsv(summary: ShoppingListSummary, currency: ShoppingCurrency): string {
  const lines: string[] = [
    ['Floor', 'Room', 'Item', 'Category', 'Dimensions', `Price (${currency})`, 'Store Link', 'Note'].join(','),
  ];
  for (const group of summary.groups) {
    for (const item of group.items) {
      lines.push([
        group.floorName,
        group.roomName,
        item.name,
        item.category,
        item.dimensionsLabel,
        item.price ?? '',
        item.link ?? '',
        item.note,
      ].map(escapeCsv).join(','));
    }
    lines.push([group.floorName, `${group.roomName} — Subtotal`, '', '', '', group.subtotal, '', ''].map(escapeCsv).join(','));
  }
  lines.push('');
  lines.push(['', 'Grand Total', '', '', '', summary.grandTotal, '', ''].map(escapeCsv).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadShoppingListCsv(summary: ShoppingListSummary, currency: ShoppingCurrency, projectName: string): void {
  const csv = buildShoppingListCsv(summary, currency);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safe = (projectName || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safe}-shopping-list.csv`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
