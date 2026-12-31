/** Pure TypeScript ISO-10303-21 STEP IFC4 exporter compatible with Revit, ArchiCAD, FreeCAD, and BlenderBIM. */

import type { Project } from '$lib/models/types';
import { getWallEndHeight, getWallStartHeight } from '$lib/models/types';
import { getFurnitureSize } from './furnitureCatalog';
import { effectivePhase } from './renovationPhase';
import { getRoomPolygon, resolveRoomGeometry } from './roomDetection';
import { wallLength } from './wallEditing';

const IFC_CHARS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';

function ifcGuid(seed: string): string {
  // Deterministic 22-char IFC Base64 GlobalId derived from seed string.
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i++) {
    const c = seed.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i * 31), 0x85ebca6b) >>> 0;
  }
  let out = '';
  let a = h1;
  let b = h2;
  for (let i = 0; i < 22; i++) {
    const idx = (i % 2 === 0 ? a : b) & 63;
    out += IFC_CHARS[idx];
    a = Math.imul(a ^ 0x27d4eb2f, 1664525) + 1013904223 >>> 0;
    b = Math.imul(b ^ 0x165667b1, 22695477) + 1 >>> 0;
  }
  return out;
}

function esc(text: string): string {
  return (text || '').replace(/'/g, "''").replace(/[\r\n]+/g, ' ');
}

function num(n: number): string {
  const rounded = Math.round(n * 10000) / 10000;
  return Number.isInteger(rounded) ? `${rounded}.` : `${rounded}`;
}

function toDms(deg: number): string {
  const sign = deg < 0 ? -1 : 1;
  const abs = Math.abs(deg);
  const d = Math.floor(abs);
  const minFull = (abs - d) * 60;
  const m = Math.floor(minFull);
  const s = Math.floor((minFull - m) * 60);
  return `(${sign * d},${m},${s},0)`;
}

export function summarizeIfcEntities(project: Project) {
  let walls = 0;
  let doors = 0;
  let windows = 0;
  let spaces = 0;
  let slabs = 0;
  let columns = 0;
  let stairs = 0;
  let furniture = 0;
  for (const floor of project.floors) {
    walls += floor.walls.length;
    doors += floor.doors.length;
    windows += floor.windows.length;
    spaces += floor.rooms.length;
    slabs += floor.rooms.filter((r) => !r.floorOpening).length;
    columns += floor.columns?.length ?? 0;
    stairs += floor.stairs?.length ?? 0;
    furniture += floor.furniture.length;
  }
  return {
    IfcBuildingStorey: project.floors.length,
    IfcWall: walls,
    IfcDoor: doors,
    IfcWindow: windows,
    IfcSpace: spaces,
    IfcSlab: slabs,
    IfcColumn: columns,
    IfcStair: stairs,
    IfcFurnishingElement: furniture,
  };
}

/** Generate a valid ISO-10303-21 IFC4 STEP file string in metres. */
export function buildIfc4String(
  project: Project,
  options: { latitude?: number; longitude?: number } = {},
): string {
  const lines: string[] = [];
  let seq = 0;
  const add = (expr: string): string => {
    const id = `#${++seq}`;
    lines.push(`${id}=${expr};`);
    return id;
  };

  const origin3 = add('IFCCARTESIANPOINT((0.,0.,0.))');
  const dirZ = add('IFCDIRECTION((0.,0.,1.))');
  const dirX = add('IFCDIRECTION((1.,0.,0.))');
  const wcs = add(`IFCAXIS2PLACEMENT3D(${origin3},${dirZ},${dirX})`);

  const unitLen = add('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)');
  const unitArea = add('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)');
  const unitVol = add('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)');
  const unitAngle = add('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)');
  const units = add(`IFCUNITASSIGNMENT((${unitLen},${unitArea},${unitVol},${unitAngle}))`);

  const ctx = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${wcs},$)`);
  const bodyCtx = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);

  const owner = add(`IFCPERSONANDORGANIZATION($,$,$)`);
  const app = add(`IFCAPPLICATION($,'1.0','OpenPlan3D-Pro','OpenPlan3D')`);
  const history = add(`IFCOWNERHISTORY(${owner},${app},$,.ADDED.,$,$,$,${Math.floor(Date.now() / 1000)})`);

  const projectId = add(`IFCPROJECT('${ifcGuid(project.id)}',${history},'${esc(project.name)}',$,$,$,$,(${ctx}),${units})`);
  const sitePlace = add(`IFCLOCALPLACEMENT($,${wcs})`);
  const latStr = typeof options.latitude === 'number' && Number.isFinite(options.latitude) ? toDms(options.latitude) : '$';
  const lonStr = typeof options.longitude === 'number' && Number.isFinite(options.longitude) ? toDms(options.longitude) : '$';
  const siteId = add(`IFCSITE('${ifcGuid(`${project.id}:site`)}',${history},'Site',$,$,${sitePlace},$,$,.ELEMENT.,${latStr},${lonStr},0.,$,$)`);
  const buildingPlace = add(`IFCLOCALPLACEMENT(${sitePlace},${wcs})`);
  const buildingId = add(`IFCBUILDING('${ifcGuid(`${project.id}:building`)}',${history},'${esc(project.name)}',$,$,${buildingPlace},$,$,.ELEMENT.,$,$,$)`);

  add(`IFCRELAGGREGATES('${ifcGuid(`${project.id}:agg-proj`)}',${history},$,$,${projectId},(${siteId}))`);
  add(`IFCRELAGGREGATES('${ifcGuid(`${project.id}:agg-site`)}',${history},$,$,${siteId},(${buildingId}))`);

  const makeBoxShape = (lengthM: number, widthM: number, heightM: number): string => {
    const pt2 = add(`IFCCARTESIANPOINT((0.,0.))`);
    const pl2 = add(`IFCAXIS2PLACEMENT2D(${pt2},$)`);
    const profile = add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${pl2},${num(Math.max(0.01, lengthM))},${num(Math.max(0.01, widthM))})`);
    const pos = add(`IFCAXIS2PLACEMENT3D(${add(`IFCCARTESIANPOINT((${num(lengthM / 2)},0.,0.))`)},${dirZ},${dirX})`);
    const solid = add(`IFCEXTRUDEDAREASOLID(${profile},${pos},${dirZ},${num(Math.max(0.01, heightM))})`);
    const rep = add(`IFCSHAPEREPRESENTATION(${bodyCtx},'Body','SweptSolid',(${solid}))`);
    return add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
  };

  const makePlacement = (parent: string, xM: number, yM: number, zM: number, angleRad = 0): string => {
    const pt = add(`IFCCARTESIANPOINT((${num(xM)},${num(yM)},${num(zM)}))`);
    const refDir = add(`IFCDIRECTION((${num(Math.cos(angleRad))},${num(Math.sin(angleRad))},0.))`);
    const ax = add(`IFCAXIS2PLACEMENT3D(${pt},${dirZ},${refDir})`);
    return add(`IFCLOCALPLACEMENT(${parent},${ax})`);
  };

  const storeyIds: string[] = [];

  for (const floor of project.floors) {
    const elevM = (floor.elevation ?? floor.level * 300) / 100;
    const storeyPlace = makePlacement(buildingPlace, 0, 0, elevM, 0);
    const storeyId = add(`IFCBUILDINGSTOREY('${ifcGuid(floor.id)}',${history},'${esc(floor.name)}',$,$,${storeyPlace},$,$,.ELEMENT.,${num(elevM)})`);
    storeyIds.push(storeyId);

    const contained: string[] = [];
    const wallMap = new Map<string, { ifcId: string; place: string; lenM: number; thickM: number; heightM: number }>();

    for (const wall of floor.walls) {
      const lenM = wallLength(wall) / 100;
      const thickM = wall.thickness / 100;
      const heightM = ((getWallStartHeight(wall) + getWallEndHeight(wall)) / 2) / 100;
      const angle = Math.atan2(-(wall.end.y - wall.start.y), wall.end.x - wall.start.x);
      const wallPlace = makePlacement(storeyPlace, wall.start.x / 100, -wall.start.y / 100, 0, angle);
      const shape = makeBoxShape(lenM, thickM, heightM);
      const wallId = add(`IFCWALL('${ifcGuid(wall.id)}',${history},'Wall ${esc(wall.id)}',$,$,${wallPlace},${shape},'${esc(wall.id)}',.NOTDEFINED.)`);
      contained.push(wallId);
      wallMap.set(wall.id, { ifcId: wallId, place: wallPlace, lenM, thickM, heightM });

      const propPhase = add(`IFCPROPERTYSINGLEVALUE('RenovationPhase',$,IFCLABEL('${effectivePhase(wall)}'),$)`);
      const pset = add(`IFCPROPERTYSET('${ifcGuid(`${wall.id}:pset`)}',${history},'Pset_OpenPlan3D',$,(${propPhase}))`);
      add(`IFCRELDEFINESBYPROPERTIES('${ifcGuid(`${wall.id}:relpset`)}',${history},$,$,(${wallId}),${pset})`);
    }

    for (const door of floor.doors) {
      const host = wallMap.get(door.wallId);
      if (!host) continue;
      const wM = door.width / 100;
      const hM = door.height / 100;
      const offsetM = Math.max(0, door.position * host.lenM - wM / 2);
      const opPlace = makePlacement(host.place, offsetM, 0, 0, 0);
      const opShape = makeBoxShape(wM, host.thickM + 0.02, hM);
      const openingId = add(`IFCOPENINGELEMENT('${ifcGuid(`${door.id}:op`)}',${history},'Opening',$,$,${opPlace},${opShape},$,.OPENING.)`);
      add(`IFCRELVOIDSELEMENT('${ifcGuid(`${door.id}:void`)}',${history},$,$,${host.ifcId},${openingId})`);
      const doorShape = makeBoxShape(wM, 0.05, hM);
      const doorId = add(`IFCDOOR('${ifcGuid(door.id)}',${history},'Door ${esc(door.id)}',$,$,${opPlace},${doorShape},'${esc(door.id)}',${num(hM)},${num(wM)},.DOOR.,.NOTDEFINED.,$)`);
      add(`IFCRELFILLSELEMENT('${ifcGuid(`${door.id}:fill`)}',${history},$,$,${openingId},${doorId})`);
      contained.push(doorId);
    }

    for (const win of floor.windows) {
      const host = wallMap.get(win.wallId);
      if (!host) continue;
      const wM = win.width / 100;
      const hM = win.height / 100;
      const sillM = win.sillHeight / 100;
      const offsetM = Math.max(0, win.position * host.lenM - wM / 2);
      const opPlace = makePlacement(host.place, offsetM, 0, sillM, 0);
      const opShape = makeBoxShape(wM, host.thickM + 0.02, hM);
      const openingId = add(`IFCOPENINGELEMENT('${ifcGuid(`${win.id}:op`)}',${history},'Opening',$,$,${opPlace},${opShape},$,.OPENING.)`);
      add(`IFCRELVOIDSELEMENT('${ifcGuid(`${win.id}:void`)}',${history},$,$,${host.ifcId},${openingId})`);
      const winShape = makeBoxShape(wM, 0.06, hM);
      const winId = add(`IFCWINDOW('${ifcGuid(win.id)}',${history},'Window ${esc(win.id)}',$,$,${opPlace},${winShape},'${esc(win.id)}',${num(hM)},${num(wM)},.WINDOW.,.NOTDEFINED.,$)`);
      add(`IFCRELFILLSELEMENT('${ifcGuid(`${win.id}:fill`)}',${history},$,$,${openingId},${winId})`);
      contained.push(winId);
    }

    // Spaces and slabs
    const slabThickM = (floor.slabThickness ?? 5) / 100;
    const faces = resolveRoomGeometry(floor, floor.rooms);
    const spaceIds: string[] = [];
    for (const room of floor.rooms) {
      const poly = faces.find((f) => f.room.id === room.id)?.polygon ?? getRoomPolygon(room, floor.walls);
      const cxM = poly.length ? poly.reduce((s, p) => s + p.x, 0) / poly.length / 100 : 0;
      const cyM = poly.length ? -poly.reduce((s, p) => s + p.y, 0) / poly.length / 100 : 0;
      const spacePlace = makePlacement(storeyPlace, cxM, cyM, 0, 0);
      const spaceId = add(`IFCSPACE('${ifcGuid(room.id)}',${history},'${esc(room.name)}',$,$,${spacePlace},$,'${esc(room.name)}',.ELEMENT.,.INTERNAL.,0.)`);
      spaceIds.push(spaceId);
      if (!room.floorOpening && poly.length >= 3) {
        const minX = Math.min(...poly.map((p) => p.x)) / 100;
        const maxX = Math.max(...poly.map((p) => p.x)) / 100;
        const minY = Math.min(...poly.map((p) => p.y)) / 100;
        const maxY = Math.max(...poly.map((p) => p.y)) / 100;
        const slabPlace = makePlacement(storeyPlace, minX, -(minY + maxY) / 2, -slabThickM, 0);
        const slabShape = makeBoxShape(maxX - minX, maxY - minY, slabThickM);
        const slabId = add(`IFCSLAB('${ifcGuid(`${room.id}:slab`)}',${history},'Slab ${esc(room.name)}',$,$,${slabPlace},${slabShape},'${esc(room.id)}',.FLOOR.)`);
        contained.push(slabId);
      }
    }
    if (spaceIds.length) {
      add(`IFCRELAGGREGATES('${ifcGuid(`${floor.id}:agg-spaces`)}',${history},$,$,${storeyId},(${spaceIds.join(',')}))`);
    }

    for (const col of floor.columns ?? []) {
      const dM = col.diameter / 100;
      const hM = col.height / 100;
      const place = makePlacement(storeyPlace, col.position.x / 100 - dM / 2, -col.position.y / 100, 0, (-col.rotation * Math.PI) / 180);
      const shape = makeBoxShape(dM, dM, hM);
      contained.push(add(`IFCCOLUMN('${ifcGuid(col.id)}',${history},'Column ${esc(col.id)}',$,$,${place},${shape},'${esc(col.id)}',.COLUMN.)`));
    }

    for (const stair of floor.stairs ?? []) {
      const wM = stair.width / 100;
      const dM = stair.depth / 100;
      const hM = (stair.height ?? 260) / 100;
      const place = makePlacement(storeyPlace, stair.position.x / 100 - dM / 2, -stair.position.y / 100, 0, (-stair.rotation * Math.PI) / 180);
      const shape = makeBoxShape(dM, wM, hM);
      contained.push(add(`IFCSTAIR('${ifcGuid(stair.id)}',${history},'Stair ${esc(stair.id)}',$,$,${place},${shape},'${esc(stair.id)}',.NOTDEFINED.)`));
    }

    for (const item of floor.furniture) {
      const size = getFurnitureSize(item);
      const wM = size.width / 100;
      const dM = size.depth / 100;
      const hM = Math.max(0.05, size.height / 100);
      const zM = (item.elevation ?? 0) / 100;
      const place = makePlacement(storeyPlace, item.position.x / 100 - wM / 2, -item.position.y / 100, zM, (-item.rotation * Math.PI) / 180);
      const shape = makeBoxShape(wM, dM, hM);
      contained.push(add(`IFCFURNISHINGELEMENT('${ifcGuid(item.id)}',${history},'${esc(item.catalogId)}',$,$,${place},${shape},'${esc(item.id)}')`));
    }

    if (contained.length) {
      add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${ifcGuid(`${floor.id}:contain`)}',${history},$,$,(${contained.join(',')}),${storeyId})`);
    }
  }

  if (storeyIds.length) {
    add(`IFCRELAGGREGATES('${ifcGuid(`${project.id}:agg-bldg`)}',${history},$,$,${buildingId},(${storeyIds.join(',')}))`);
  }

  const timestamp = new Date().toISOString().replace(/\.\d+Z$/, '');
  const header = [
    'ISO-10303-21;',
    'HEADER;',
    `FILE_DESCRIPTION(('ViewDefinition [CoordinationView]'),'2;1');`,
    `FILE_NAME('${esc(project.name || 'openplan3d')}.ifc','${timestamp}',('OpenPlan3D-Pro'),('OpenPlan3D'),'OpenPlan3D-Pro','OpenPlan3D-Pro','');`,
    `FILE_SCHEMA(('IFC4'));`,
    'ENDSEC;',
    'DATA;',
  ];
  return [...header, ...lines, 'ENDSEC;', 'END-ISO-10303-21;', ''].join('\n');
}

export function downloadIfcFile(project: Project, options: { latitude?: number; longitude?: number } = {}): void {
  const ifc = buildIfc4String(project, options);
  const blob = new Blob([ifc], { type: 'application/x-step;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safe = (project.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safe}.ifc`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
