import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { currentProject, loadProject, undo } from '$lib/stores/project';
import { laserState } from '$lib/stores/laserMeter';
import {
  closeWalkChain,
  disconnectLaser,
  enableSimulatorMode,
  resetWalkAndDraw,
  setWalkHeading,
  startWalkAndDraw,
  triggerLaserMeasurement,
} from '$lib/services/laserMeter';
import {
  analyzeChainClosure,
  nextWalkSegment,
  planChainClosureAdjustment,
} from '$lib/utils/laserWalkDraw';
import type { Wall } from '$lib/models/types';
import { roomProject } from './fixtures/project';

describe('laserWalkDraw helpers', () => {
  it('computes segments along headings and snaps closed near origin', () => {
    const seg1 = nextWalkSegment({ x: 0, y: 0 }, 400, 0, { x: 0, y: 0 }, 0);
    expect(seg1).toEqual({ start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, closed: false });

    const closing = nextWalkSegment({ x: 10, y: 300 }, 290, 270, { x: 0, y: 0 }, 3, 25);
    expect(closing.closed).toBe(true);
    expect(closing.end).toEqual({ x: 0, y: 0 });
  });

  it('closes a surveyed wall chain using Bowditch proportional adjustment', () => {
    const walls: Wall[] = [
      { id: 'w1', start: { x: 0, y: 0 }, end: { x: 400, y: 0 }, thickness: 15, height: 250, color: '#eee' },
      { id: 'w2', start: { x: 400, y: 0 }, end: { x: 400, y: 300 }, thickness: 15, height: 250, color: '#eee' },
      { id: 'w3', start: { x: 400, y: 300 }, end: { x: 8, y: 300 }, thickness: 15, height: 250, color: '#eee' },
      { id: 'w4', start: { x: 8, y: 300 }, end: { x: 8, y: 4 }, thickness: 15, height: 250, color: '#eee' },
    ];
    const report = analyzeChainClosure(walls, ['w1', 'w2', 'w3', 'w4'])!;
    expect(report.isClosed).toBe(false);
    expect(report.gapCm).toBeCloseTo(Math.hypot(8, 4), 2);

    const changes = planChainClosureAdjustment(walls, ['w1', 'w2', 'w3', 'w4'], 'distribute');
    expect(changes.get('w4')?.end).toEqual({ x: 0, y: 0 });
    expect(changes.get('w1')?.start).toEqual({ x: 0, y: 0 });
    expect(changes.get('w1')?.end?.x).toBeLessThan(400);

    const locked = walls.map((w, i) => (i === 1 ? { ...w, locked: true } : w));
    expect(() => planChainClosureAdjustment(locked, ['w1', 'w2', 'w3', 'w4'])).toThrow(/locked/i);
  });
});

describe('Walk-and-Draw live integration', () => {
  beforeEach(async () => {
    await disconnectLaser();
    resetWalkAndDraw();
    loadProject(roomProject());
  });

  afterEach(async () => {
    resetWalkAndDraw();
    await disconnectLaser();
  });

  it('draws a surveyed chain from laser shots and closes it in one Undo step', async () => {
    enableSimulatorMode();
    startWalkAndDraw({ x: 1000, y: 0 });

    setWalkHeading(0);
    await triggerLaserMeasurement(400);
    setWalkHeading(90);
    await triggerLaserMeasurement(300);
    setWalkHeading(180);
    await triggerLaserMeasurement(370);
    setWalkHeading(270);
    await triggerLaserMeasurement(290);

    const ids = get(laserState).walkDraw.wallIds;
    expect(ids).toHaveLength(4);
    expect(analyzeChainClosure(get(currentProject)!.floors[0].walls, ids)?.isClosed).toBe(false);

    const closed = closeWalkChain('distribute');
    expect(closed.ok).toBe(true);
    expect(analyzeChainClosure(get(currentProject)!.floors[0].walls, ids)?.gapCm).toBe(0);

    undo();
    expect(analyzeChainClosure(get(currentProject)!.floors[0].walls, ids)?.gapCm).toBeGreaterThan(25);
  });

  it('auto-snaps closed when the final laser shot lands within 25 cm of origin', async () => {
    enableSimulatorMode();
    startWalkAndDraw({ x: 1000, y: 0 });

    setWalkHeading(0);
    await triggerLaserMeasurement(400);
    setWalkHeading(90);
    await triggerLaserMeasurement(300);
    setWalkHeading(180);
    await triggerLaserMeasurement(390);
    setWalkHeading(270);
    await triggerLaserMeasurement(295);

    const state = get(laserState).walkDraw;
    expect(state.wallIds).toHaveLength(4);
    expect(state.active).toBe(false);
    expect(analyzeChainClosure(get(currentProject)!.floors[0].walls, state.wallIds)?.gapCm).toBe(0);
  });
});
