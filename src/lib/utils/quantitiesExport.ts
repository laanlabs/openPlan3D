/** Export project areas, wall surfaces, and door/window schedules as an Excel-friendly UTF-8 CSV takeoff. */

import type { Project } from '$lib/models/types';
import { computeAreasAndQuantities } from './agentHighLevelOps';
import type { WallMeasureMode } from './wallClearSpan';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function csvRow(cells: Array<string | number | boolean | null | undefined>): string {
  return cells.map(escapeCsvCell).join(',');
}

/** Build a structured RFC-4180 CSV takeoff (with UTF-8 BOM for Excel) from a project. */
export function buildQuantitiesCsv(project: Project, mode: WallMeasureMode = 'centerline'): string {
  const q = computeAreasAndQuantities(project, { mode });
  const lines: string[] = [];

  lines.push(csvRow(['Section', 'Project', 'Measure Mode', 'Usable Area (m2)', 'Wall Length (m)', 'Gross Wall Area (m2)', 'Openings Area (m2)', 'Net Wall Area (m2)', 'Doors', 'Windows']));
  lines.push(csvRow([
    'TOTAL',
    q.projectName,
    q.mode,
    q.totals.usableAreaM2,
    q.totals.wallLengthM,
    q.totals.grossWallAreaM2,
    q.totals.openingsAreaM2,
    q.totals.netWallAreaM2,
    q.totals.doorCount,
    q.totals.windowCount,
  ]));
  lines.push('');

  lines.push(csvRow(['Section', 'Floor', 'Room ID', 'Room Name', 'Floor Opening', 'Area (m2)']));
  for (const floor of q.floors) {
    for (const room of floor.rooms) {
      lines.push(csvRow(['ROOM', floor.name, room.id, room.name, room.floorOpening ? 'yes' : 'no', room.areaM2]));
    }
  }
  lines.push('');

  lines.push(csvRow(['Section', 'Floor', 'Kind', 'ID', 'Wall ID', 'Type', 'Width (cm)', 'Height (cm)', 'Sill Height (cm)']));
  for (const floor of q.floors) {
    for (const door of floor.doors.items) {
      lines.push(csvRow(['OPENING', floor.name, 'door', door.id, door.wallId, door.type, door.widthCm, door.heightCm, '']));
    }
    for (const win of floor.windows.items) {
      lines.push(csvRow(['OPENING', floor.name, 'window', win.id, win.wallId, win.type, win.widthCm, win.heightCm, win.sillHeightCm]));
    }
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** Trigger a browser download of the project's quantities takeoff CSV. */
export function downloadQuantitiesCsv(project: Project, mode: WallMeasureMode = 'centerline'): void {
  const csv = buildQuantitiesCsv(project, mode);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName = (project.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}-quantities.csv`;
    link.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
