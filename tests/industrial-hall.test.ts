import { get } from 'svelte/store';
import { describe, expect, it } from 'vitest';
import { activeFloor, createDefaultProject, loadProject, undo } from '../src/lib/stores/project';
import {
  INDUSTRIAL_HALL_PRESETS,
  buildIndustrialHallPlan,
  placeIndustrialHall,
} from '../src/lib/utils/industrialHall';

describe('industrialHall', () => {
  it('builds a gable roof hall with sloped end walls meeting at the ridge', () => {
    const plan = buildIndustrialHallPlan(INDUSTRIAL_HALL_PRESETS.logistics, { x: 0, y: 0 });
    // 2 longitudinal + 4 sloped gable halves + 2 office partition walls
    expect(plan.walls).toHaveLength(8);
    expect(plan.metrics.areaM2).toBe(240);
    expect(plan.metrics.ridgeHeightM).toBe(8.4);

    // Gable end segments meet at 840 cm ridge
    const leftUpper = plan.walls[2];
    const leftLower = plan.walls[3];
    expect(leftUpper.startHeight).toBe(750);
    expect(leftUpper.endHeight).toBe(840);
    expect(leftLower.startHeight).toBe(840);
    expect(leftLower.endHeight).toBe(750);

    // Sectional truck doors + pedestrian door + office door
    const garageDoors = plan.doors.filter((d) => d.type === 'garage');
    expect(garageDoors).toHaveLength(2);
    expect(garageDoors[0].width).toBeGreaterThanOrEqual(300);
    expect(plan.windows.length).toBeGreaterThanOrEqual(2);
    expect(plan.furniture.some((f) => f.catalogId === 'forklift')).toBe(true);
    expect(plan.furniture.some((f) => f.catalogId === 'industrial_pallet_rack')).toBe(true);
    expect(plan.furniture.some((f) => f.catalogId === 'automated_storage_asrs')).toBe(true);
    expect(plan.furniture.some((f) => f.catalogId === 'light_picking_rack')).toBe(true);
    expect(plan.furniture.some((f) => f.catalogId === 'electric_pallet_jack')).toBe(true);
  });

  it('builds a monopitch roof hall with ridge on back wall and flat eave on front wall', () => {
    const plan = buildIndustrialHallPlan(
      {
        ...INDUSTRIAL_HALL_PRESETS.workshop,
        roofType: 'monopitch',
        roofSlopePct: 12,
        includeOffice: false,
        includeEquipment: false,
      },
      { x: 100, y: 200 },
    );
    expect(plan.walls).toHaveLength(4);
    expect(plan.walls[0].startHeight).toBe(720); // 600 + 1000 * 0.12
    expect(plan.walls[1].startHeight).toBe(600);
    expect(plan.walls[2].startHeight).toBe(720);
    expect(plan.walls[2].endHeight).toBe(600);
    expect(plan.furniture).toHaveLength(0);
  });

  it('adds a central column row for wide clear-span halls >= 18m', () => {
    const plan = buildIndustrialHallPlan(
      {
        ...INDUSTRIAL_HALL_PRESETS.agricultural,
        widthM: 20,
        lengthM: 24,
        baySpacingM: 6,
      },
      { x: 0, y: 0 },
    );
    // 5 perimeter column stations × 2 = 10 + 3 interior central columns
    expect(plan.columns).toHaveLength(13);
    const centerCols = plan.columns.filter((c) => c.position.y === 0);
    expect(centerCols).toHaveLength(3);
  });

  it('places the entire industrial hall in a single undo step and sets concrete floor', () => {
    loadProject(createDefaultProject('Industrial Test'));
    const before = get(activeFloor)!;
    expect(before.walls).toHaveLength(0);

    placeIndustrialHall({ ...INDUSTRIAL_HALL_PRESETS.workshop, includeOffice: false }, { x: 0, y: 0 });
    const after = get(activeFloor)!;
    expect(after.walls.length).toBeGreaterThanOrEqual(4);
    expect(after.columns?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(after.doors.some((d) => d.type === 'garage')).toBe(true);
    expect(after.furniture.length).toBeGreaterThan(0);
    if (after.rooms.length > 0) {
      expect(after.rooms.every((r) => r.floorTexture === 'concrete')).toBe(true);
    }

    undo();
    const undone = get(activeFloor)!;
    expect(undone.walls).toHaveLength(0);
    expect(undone.columns?.length ?? 0).toBe(0);
    expect(undone.furniture).toHaveLength(0);
  });
});
