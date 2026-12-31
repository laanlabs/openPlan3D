import { describe, expect, it } from 'vitest';
import type { Project } from '../src/lib/models/types';
import { computeMepSchedule, filterMepCatalog, isMepLinearRun } from '../src/lib/utils/mepSchedule';

describe('mepSchedule', () => {
  it('filters home vs industrial MEP symbols and disciplines accurately', () => {
    const homeElec = filterMepCatalog('home', 'Electrical').map((i) => i.id);
    expect(homeElec).toContain('sym_elec_circuit');
    expect(homeElec).toContain('sym_outlet');
    expect(homeElec).not.toContain('sym_elec_3phase');
    expect(homeElec).not.toContain('sym_cable_tray');

    const indElec = filterMepCatalog('industrial', 'Electrical').map((i) => i.id);
    expect(indElec).toContain('sym_elec_3phase');
    expect(indElec).toContain('sym_cable_tray');
    expect(indElec).toContain('sym_3phase_outlet');
    expect(indElec).toContain('sym_panel_board');

    const indPlumb = filterMepCatalog('industrial', 'Plumbing').map((i) => i.id);
    expect(indPlumb).toContain('sym_pipe_air');
    expect(indPlumb).toContain('sym_compressed_air_point');
    expect(indPlumb).toContain('sym_pipe_cold');
  });

  it('aggregates counts and linear meters for resized pipe/conduit runs across floors', () => {
    expect(isMepLinearRun('sym_pipe_cold')).toBe(true);
    expect(isMepLinearRun('sym_elec_3phase')).toBe(true);
    expect(isMepLinearRun('sym_3phase_outlet')).toBe(false);

    const project = {
      floors: [
        {
          furniture: [
            { id: '1', catalogId: 'sym_3phase_outlet', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
            { id: '2', catalogId: 'sym_3phase_outlet', position: { x: 100, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
            { id: '3', catalogId: 'sym_pipe_cold', width: 450, position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
            { id: '4', catalogId: 'sym_elec_3phase', position: { x: 0, y: 0 }, rotation: 0, scale: { x: 2.5, y: 1, z: 1 } },
          ],
        },
        {
          furniture: [
            { id: '5', catalogId: 'sym_pipe_cold', width: 300, position: { x: 0, y: 0 }, rotation: 0, scale: { x: 1, y: 1, z: 1 } },
          ],
        },
      ],
    } as unknown as Project;

    const schedule = computeMepSchedule(project);
    expect(schedule.totalPoints).toBe(2);
    expect(schedule.totalLinearM).toBe(12.5); // 4.5 + 3.0 + (2.0 * 2.5)
    expect(schedule.rows.find((r) => r.catalogId === 'sym_pipe_cold')?.totalLengthM).toBe(7.5);
    expect(schedule.rows.find((r) => r.catalogId === 'sym_3phase_outlet')?.count).toBe(2);
  });
});
