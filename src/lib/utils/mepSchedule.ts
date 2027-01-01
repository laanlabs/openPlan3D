import type { Project } from '$lib/models/types';
import { furnitureCatalog, getCatalogItem, getFurnitureSize, type FurnitureDef } from '$lib/utils/furnitureCatalog';

export type MepScope = 'all' | 'home' | 'industrial';
export type MepDiscipline = 'all' | 'Electrical' | 'Plumbing' | 'HVAC' | 'Telecom & Security';

export interface MepScheduleRow {
  catalogId: string;
  name: string;
  category: string;
  count: number;
  totalLengthM: number;
  isLinearRun: boolean;
}

const LINEAR_RUN_IDS = new Set([
  'sym_elec_circuit',
  'sym_elec_3phase',
  'sym_cable_tray',
  'sym_led_strip',
  'sym_pipe_cold',
  'sym_pipe_hot',
  'sym_pipe_drain',
  'sym_pipe_air',
]);

const INDUSTRIAL_ONLY_IDS = new Set([
  'sym_elec_3phase',
  'sym_cable_tray',
  'sym_3phase_outlet',
  'sym_pipe_air',
  'sym_compressed_air_point',
  'sym_fire_sprinkler',
]);

const INDUSTRIAL_SHARED_IDS = new Set([
  'sym_panel_board',
  'sym_emergency_light',
  'sym_floor_drain',
  'sym_gfci_outlet',
  'sym_ev_charger',
  'sym_cctv',
  'sym_alarm_sensor',
  'sym_pipe_cold',
  'sym_pipe_hot',
  'sym_pipe_drain',
  'sym_elec_circuit',
  'sym_shutoff_valve',
  'sym_downspout',
  'sym_vent_grille',
  'sym_wifi_ap',
  'sym_ethernet',
  'sym_smoke',
  'sym_junction',
  'sym_double_outlet',
]);

export const isMepLinearRun = (catalogId: string): boolean => LINEAR_RUN_IDS.has(catalogId);

export function filterMepCatalog(scope: MepScope, discipline: MepDiscipline): FurnitureDef[] {
  return furnitureCatalog.filter((item) => {
    if (!item.symbol || !item.id.startsWith('sym_')) return false;
    if (discipline !== 'all' && item.category !== discipline) return false;
    if (scope === 'home') return !INDUSTRIAL_ONLY_IDS.has(item.id);
    if (scope === 'industrial') return INDUSTRIAL_ONLY_IDS.has(item.id) || INDUSTRIAL_SHARED_IDS.has(item.id);
    return true;
  });
}

export function computeMepSchedule(project: Project | null): {
  rows: MepScheduleRow[];
  totalPoints: number;
  totalLinearM: number;
} {
  if (!project) return { rows: [], totalPoints: 0, totalLinearM: 0 };
  const map = new Map<string, MepScheduleRow>();
  let totalPoints = 0;
  let totalLinearM = 0;

  for (const floor of project.floors) {
    for (const fi of floor.furniture) {
      if (!fi.catalogId.startsWith('sym_')) continue;
      const def = getCatalogItem(fi.catalogId);
      const isLinear = isMepLinearRun(fi.catalogId);
      const lengthM = isLinear ? getFurnitureSize(fi).width / 100 : 0;

      const existing = map.get(fi.catalogId);
      if (existing) {
        existing.count += 1;
        existing.totalLengthM += lengthM;
      } else {
        map.set(fi.catalogId, {
          catalogId: fi.catalogId,
          name: def?.name ?? fi.catalogId,
          category: def?.category ?? 'Electrical',
          count: 1,
          totalLengthM: lengthM,
          isLinearRun: isLinear,
        });
      }

      if (isLinear) totalLinearM += lengthM;
      else totalPoints += 1;
    }
  }

  const rows = [...map.values()]
    .map((r) => ({ ...r, totalLengthM: Math.round(r.totalLengthM * 100) / 100 }))
    .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

  return {
    rows,
    totalPoints,
    totalLinearM: Math.round(totalLinearM * 100) / 100,
  };
}

export function downloadMepScheduleCsv(rows: MepScheduleRow[], projectName: string): void {
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const header = ['Code', 'Category', 'Item', 'Count', 'LinearMeters'];
  const lines = rows.map((r) =>
    [r.catalogId, r.category, r.name, r.count, r.isLinearRun ? r.totalLengthM.toFixed(2) : ''].map(esc).join(','),
  );
  const csv = [header.map(esc).join(','), ...lines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName.replace(/[^a-z0-9-_]+/gi, '_')}-mep.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
