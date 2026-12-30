import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  addDoor,
  addWindow,
  currentProject,
  loadProject,
  selectedElementId,
  undo,
} from '$lib/stores/project';
import { laserFixedEndpoint, laserState, selectedAuxiliaryLine } from '$lib/stores/laserMeter';
import {
  disconnectLaser,
  enableSimulatorMode,
  handleIncomingReading,
  triggerLaserMeasurement,
} from '$lib/services/laserMeter';
import { applyInclinationProjection, findNextConnectedWall } from '$lib/utils/laserSurvey';
import { allowedFieldsForTarget, resolveEffectiveTargetField, resolveSelectedLineTarget } from '$lib/utils/laserApply';
import { roomProject } from './fixtures/project';

describe('laserSurvey helpers', () => {
  it('projects sloped distances onto the horizontal plane', () => {
    expect(applyInclinationProjection(500, 0)).toBe(500);
    expect(applyInclinationProjection(500, 60)).toBeCloseTo(250, 2);
    expect(applyInclinationProjection(500, -30)).toBeCloseTo(433.01, 2);
    expect(applyInclinationProjection(500, 88)).toBe(500); // steep tilt ignored
    expect(applyInclinationProjection(500, null)).toBe(500);
  });

  it('walks connected room walls sequentially anchoring each junction corner', () => {
    const walls = roomProject().floors[0].walls;
    const step1 = findNextConnectedWall(walls, 'a-0', 'start');
    expect(step1).toEqual({ wallId: 'a-1', fixedEndpoint: 'start' });
    const step2 = findNextConnectedWall(walls, step1!.wallId, step1!.fixedEndpoint, new Set(['a-0', 'a-1']));
    expect(step2).toEqual({ wallId: 'a-2', fixedEndpoint: 'start' });
  });

  it('maps allowed laser target fields for walls, doors, windows, and lines', () => {
    expect(allowedFieldsForTarget('wall')).toEqual(['length', 'height']);
    expect(allowedFieldsForTarget('door')).toEqual(['width', 'height', 'distA', 'distB']);
    expect(allowedFieldsForTarget('window')).toEqual(['width', 'height', 'sillHeight', 'distA', 'distB']);
    expect(resolveEffectiveTargetField('door', 'auto')).toBe('width');
    expect(resolveEffectiveTargetField('door', 'sillHeight')).toBe('width');
    expect(resolveEffectiveTargetField('window', 'sillHeight')).toBe('sillHeight');
  });
});

describe('field survey laser integration', () => {
  beforeEach(async () => {
    await disconnectLaser();
    laserFixedEndpoint.set('start');
    selectedAuxiliaryLine.set(null);
    selectedElementId.set(null);
    laserState.update((state) => ({
      ...state,
      autoApply: true,
      autoAdvance: false,
      horizontalProjection: false,
      targetField: 'auto',
      history: [],
      lastReading: null,
      feedback: null,
    }));
    loadProject(roomProject());
  });

  afterEach(async () => {
    await disconnectLaser();
  });

  it('updates wall height and auto-advances along room walls on length measurements', async () => {
    enableSimulatorMode();
    selectedElementId.set('a-0');

    laserState.update((s) => ({ ...s, targetField: 'height' }));
    await triggerLaserMeasurement(295);
    expect(get(currentProject)!.floors[0].walls[0].height).toBe(295);
    expect(get(currentProject)!.floors[0].walls[0].startHeight).toBe(295);
    expect(get(currentProject)!.floors[0].walls[0].endHeight).toBe(295);

    undo();
    expect(get(currentProject)!.floors[0].walls[0].height).toBe(250);

    laserState.update((s) => ({ ...s, targetField: 'length', autoAdvance: true }));
    await triggerLaserMeasurement(460);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(460, 5);
    expect(get(selectedElementId)).toBe('a-1');
    expect(get(laserFixedEndpoint)).toBe('start');
  });

  it('applies horizontal inclination projection when enabled', () => {
    enableSimulatorMode();
    selectedElementId.set('a-0');
    laserState.update((s) => ({ ...s, horizontalProjection: true, targetField: 'length' }));
    const reading = handleIncomingReading(500, 'ble', 60);
    expect(reading.lengthCm).toBeCloseTo(250, 2);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(250, 2);
  });

  it('targets door and window width, height, sill height, and corner distance A', async () => {
    enableSimulatorMode();
    const doorId = addDoor('a-0', 0.5, 'single');
    const winId = addWindow('a-1', 0.5, 'standard');
    const floor = get(currentProject)!.floors[0];
    expect(resolveSelectedLineTarget(floor, doorId, null, 'centerline')?.kind).toBe('door');
    expect(resolveSelectedLineTarget(floor, winId, null, 'centerline')?.kind).toBe('window');

    selectedElementId.set(doorId);
    laserState.update((s) => ({ ...s, targetField: 'width' }));
    await triggerLaserMeasurement(100);
    expect(get(currentProject)!.floors[0].doors[0].width).toBe(100);

    laserState.update((s) => ({ ...s, targetField: 'distA' }));
    await triggerLaserMeasurement(80);
    expect(get(currentProject)!.floors[0].doors[0].position).toBeCloseTo(80 / 400, 4);

    selectedElementId.set(winId);
    laserState.update((s) => ({ ...s, targetField: 'sillHeight' }));
    await triggerLaserMeasurement(105);
    expect(get(currentProject)!.floors[0].windows[0].sillHeight).toBe(105);

    laserState.update((s) => ({ ...s, targetField: 'height' }));
    await triggerLaserMeasurement(135);
    expect(get(currentProject)!.floors[0].windows[0].height).toBe(135);
  });
});
