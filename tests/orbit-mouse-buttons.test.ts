import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { MOUSE } from 'three';
import { orbitMouseButtons } from '$lib/utils/orbitMouseButtons';
import { mockStorage } from './fixtures/indexeddb';

// Issue #161: an option to swap the 3D view's left and right mouse buttons.

describe('the 3D view\'s mouse buttons', () => {
  it('orbit with the left button and pan with the right unless swapped', () => {
    const usual = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
    expect(orbitMouseButtons(false)).toEqual(usual);
    expect(orbitMouseButtons(undefined)).toEqual(usual); // settings saved before the option existed
  });

  it('pan with the left button and orbit with the right when swapped, leaving the wheel alone', () => {
    expect(orbitMouseButtons(true)).toEqual({ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE });
  });
});

describe('the swap setting', () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  beforeEach(() => { vi.resetModules(); vi.stubGlobal('window', {}); });
  afterEach(() => {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  const load = async () => (await import('../src/lib/stores/settings')).projectSettings;

  it('is off by default, also for settings saved before it existed', async () => {
    mockStorage();
    expect(get(await load()).swap3dMouseButtons).toBe(false);
    vi.resetModules();
    mockStorage(new Map([['o3d_settings', JSON.stringify({ units: 'imperial', wallMeasureMode: 'edge' })]]));
    expect(get(await load())).toMatchObject({ units: 'imperial', wallMeasureMode: 'edge', swap3dMouseButtons: false });
  });

  it('is remembered with the other settings', async () => {
    const data = mockStorage();
    const settings = await load();
    settings.set({ ...get(settings), swap3dMouseButtons: true });
    expect(JSON.parse(data.get('o3d_settings')!)).toMatchObject({ swap3dMouseButtons: true, units: 'metric' });
    vi.resetModules();
    expect(get(await load()).swap3dMouseButtons).toBe(true);
  });
});
