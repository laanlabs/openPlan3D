import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import {
  addAnnotation,
  addMeasurement,
  currentProject,
  loadProject,
  selectedElementId,
  setWallsLocked,
  undo,
} from '$lib/stores/project';
import { viewOnly } from '$lib/stores/viewOnly';
import { laserFixedEndpoint, laserState, selectedAuxiliaryLine } from '$lib/stores/laserMeter';
import {
  connectDistoBle,
  connectLaserBle,
  disconnectLaser,
  enableHidMode,
  enableReekonHidMode,
  enableSimulatorMode,
  submitHidText,
  triggerLaserMeasurement,
} from '$lib/services/laserMeter';
import { DISTO_COMMAND_UUID, DISTO_DISTANCE_UUID, DISTO_SERVICE_UUID } from '$lib/utils/laserProtocol';
import {
  BOSCH_AUTOSYNC_CMD,
  BOSCH_CHAR_UUID,
  BOSCH_MEASURE_CMD,
  BOSCH_SERVICE_UUID,
  HM10_CHAR_UUIDS,
  HM10_SERVICE_UUID,
  normalizeBleUuid,
} from '$lib/utils/laserProfiles';
import { roomProject } from './fixtures/project';

function makeFloat32View(meters: number): DataView {
  const buf = new ArrayBuffer(4);
  const view = new DataView(buf);
  view.setFloat32(0, meters, true);
  return view;
}

describe('laserMeter service', () => {
  beforeEach(async () => {
    await disconnectLaser();
    viewOnly.set(false);
    laserFixedEndpoint.set('start');
    selectedAuxiliaryLine.set(null);
    selectedElementId.set(null);
    laserState.update((state) => ({ ...state, autoApply: true, hidUnit: 'm', history: [], lastReading: null, feedback: null }));
    loadProject(roomProject());
  });

  afterEach(async () => {
    await disconnectLaser();
    viewOnly.set(false);
    vi.unstubAllGlobals();
  });

  it('resizes a selected wall and its joined corner in one Undo step via simulator', async () => {
    enableSimulatorMode();
    selectedElementId.set('a-0'); // (0,0) -> (400,0), joined to a-1 at (400,0)
    await triggerLaserMeasurement(520);

    const floor = get(currentProject)!.floors[0];
    expect(floor.walls[0].end).toEqual({ x: 520, y: 0 });
    expect(floor.walls[1].start).toEqual({ x: 520, y: 0 });

    undo();
    expect(get(currentProject)!.floors[0].walls[0].end).toEqual({ x: 400, y: 0 });
    expect(get(currentProject)!.floors[0].walls[1].start).toEqual({ x: 400, y: 0 });
  });

  it('respects the fixed endpoint when resizing a wall', async () => {
    enableSimulatorMode();
    selectedElementId.set('a-0');
    laserFixedEndpoint.set('end');
    await triggerLaserMeasurement(300);

    const floor = get(currentProject)!.floors[0];
    expect(floor.walls[0].start).toEqual({ x: 100, y: 0 });
    expect(floor.walls[0].end).toEqual({ x: 400, y: 0 });
    expect(floor.walls[3].end).toEqual({ x: 100, y: 0 });
  });

  it('refuses locked walls and Look (viewOnly) mode without modifying the plan', async () => {
    enableSimulatorMode();
    selectedElementId.set('a-0');
    setWallsLocked(new Set(['a-0']), true);
    await triggerLaserMeasurement(500);
    expect(get(currentProject)!.floors[0].walls[0].end).toEqual({ x: 400, y: 0 });
    expect(get(laserState).feedback?.kind).toBe('info');

    setWallsLocked(new Set(['a-0']), false);
    viewOnly.set(true);
    await triggerLaserMeasurement(500);
    expect(get(currentProject)!.floors[0].walls[0].end).toEqual({ x: 400, y: 0 });
    expect(get(laserState).feedback?.message).toMatch(/Look/);
  });

  it('resizes selected measurement and annotation lines in one Undo step', async () => {
    enableSimulatorMode();
    const mId = addMeasurement(0, 0, 100, 0);
    selectedAuxiliaryLine.set({ kind: 'measurement', id: mId });
    await triggerLaserMeasurement(275);
    const m = get(currentProject)!.floors[0].measurements!.find((item) => item.id === mId)!;
    expect(m.x2).toBeCloseTo(275, 5);
    undo();
    expect(get(currentProject)!.floors[0].measurements!.find((item) => item.id === mId)!.x2).toBeCloseTo(100, 5);

    const aId = addAnnotation(0, 20, 200, 20, 40);
    selectedAuxiliaryLine.set({ kind: 'annotation', id: aId });
    await triggerLaserMeasurement(310);
    const ann = get(currentProject)!.floors[0].annotations!.find((item) => item.id === aId)!;
    expect(ann.x2).toBeCloseTo(310, 5);
  });

  it('parses HID input strings and rejects invalid readings', () => {
    enableHidMode('m');
    selectedElementId.set('a-0');
    expect(submitHidText('4,75')).toMatchObject({ lengthCm: 475, source: 'hid' });
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(475, 4);

    laserState.update((state) => ({ ...state, hidUnit: 'cm' }));
    expect(submitHidText('350')).toMatchObject({ lengthCm: 350, source: 'hid' });
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(350, 4);

    expect(submitHidText('not-a-number')).toBeNull();
    expect(get(laserState).feedback?.kind).toBe('error');
  });

  it('connects to a mocked Leica DISTO BLE GATT device, triggers measure, and handles notifications', async () => {
    let notifyDistance: ((event: Event) => void) | null = null;
    const written: Uint8Array[] = [];
    const disconnectSpy = vi.fn();

    const distChar = {
      value: null as DataView | null,
      startNotifications: vi.fn().mockResolvedValue(undefined),
      stopNotifications: vi.fn().mockResolvedValue(undefined),
      addEventListener: vi.fn((type: string, cb: (event: Event) => void) => {
        if (type === 'characteristicvaluechanged') notifyDistance = cb;
      }),
      removeEventListener: vi.fn(),
    };
    const cmdChar = {
      startNotifications: vi.fn().mockResolvedValue(undefined),
      writeValueWithoutResponse: vi.fn(async (data: ArrayBuffer) => {
        written.push(new Uint8Array(data));
      }),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    const service = {
      getCharacteristic: vi.fn(async (uuid: string) => {
        if (uuid === DISTO_DISTANCE_UUID) return distChar;
        if (uuid === DISTO_COMMAND_UUID) return cmdChar;
        throw new Error('unsupported');
      }),
    };
    const device = {
      name: 'DISTO X4',
      gatt: {
        connect: vi.fn(async () => ({
          getPrimaryService: vi.fn(async (uuid: string) => {
            expect(uuid).toBe(DISTO_SERVICE_UUID);
            return service;
          }),
          disconnect: disconnectSpy,
        })),
        disconnect: disconnectSpy,
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    vi.stubGlobal('navigator', {
      bluetooth: {
        requestDevice: vi.fn().mockResolvedValue(device),
      },
    });

    expect(await connectDistoBle()).toBe(true);
    expect(get(laserState)).toMatchObject({ mode: 'ble', status: 'connected', deviceName: 'DISTO X4', canRemoteTrigger: true });

    selectedElementId.set('a-0');
    await triggerLaserMeasurement();
    expect(written).toHaveLength(1);
    expect(new TextDecoder().decode(written[0])).toBe('g');
    expect(get(laserState).status).toBe('measuring');

    distChar.value = makeFloat32View(4.325);
    notifyDistance!({ target: distChar } as unknown as Event);
    expect(get(laserState).status).toBe('connected');
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(432.5, 4);

    await disconnectLaser();
    expect(disconnectSpy).toHaveBeenCalled();
    expect(get(laserState).mode).toBe('disconnected');
  });

  it('auto-detects Bosch GLM, sends AutoSync handshake, decodes 20-byte packet, and triggers measure', async () => {
    let notify: ((event: Event) => void) | null = null;
    const written: Uint8Array[] = [];
    const boschChar = {
      uuid: BOSCH_CHAR_UUID,
      value: null as DataView | null,
      startNotifications: vi.fn().mockResolvedValue(undefined),
      stopNotifications: vi.fn().mockResolvedValue(undefined),
      writeValueWithoutResponse: vi.fn(async (data: ArrayBuffer) => { written.push(new Uint8Array(data)); }),
      addEventListener: vi.fn((type: string, cb: (event: Event) => void) => { if (type === 'characteristicvaluechanged') notify = cb; }),
      removeEventListener: vi.fn(),
    };
    const device = {
      name: 'Bosch GLM 50 C',
      gatt: {
        connect: vi.fn(async () => ({
          getPrimaryService: vi.fn(async (uuid: string) => {
            if (uuid !== BOSCH_SERVICE_UUID) throw new Error('missing');
            return { getCharacteristic: vi.fn(async () => boschChar) };
          }),
          disconnect: vi.fn(),
        })),
        disconnect: vi.fn(),
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: vi.fn().mockResolvedValue(device) } });

    expect(await connectLaserBle('auto')).toBe(true);
    expect(get(laserState).detectedProfile).toBe('bosch-glm');
    expect(written[0]).toEqual(BOSCH_AUTOSYNC_CMD);

    selectedElementId.set('a-0');
    await triggerLaserMeasurement();
    expect(written[1]).toEqual(BOSCH_MEASURE_CMD);

    const pkt = new Uint8Array([192, 85, 16, 6, 0, 97, 0, 162, 180, 151, 62, 0, 0, 0, 0, 0, 0, 0, 0, 172]);
    boschChar.value = new DataView(pkt.buffer);
    notify!({ target: boschChar } as unknown as Event);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(29.63, 2);
  });

  it('reassembles split ASCII UART packets from generic Chinese HM-10 (FFE0/FFE1) lasers', async () => {
    let notify: ((event: Event) => void) | null = null;
    const hmChar = {
      uuid: HM10_CHAR_UUIDS[0],
      value: null as DataView | null,
      startNotifications: vi.fn().mockResolvedValue(undefined),
      stopNotifications: vi.fn().mockResolvedValue(undefined),
      addEventListener: vi.fn((type: string, cb: (event: Event) => void) => { if (type === 'characteristicvaluechanged') notify = cb; }),
      removeEventListener: vi.fn(),
    };
    const device = {
      name: 'SW-BT Laser',
      gatt: {
        connect: vi.fn(async () => ({
          getPrimaryService: vi.fn(async (uuid: string) => {
            if (uuid !== HM10_SERVICE_UUID) throw new Error('missing');
            return { getCharacteristic: vi.fn(async () => hmChar) };
          }),
          disconnect: vi.fn(),
        })),
        disconnect: vi.fn(),
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: vi.fn().mockResolvedValue(device) } });

    expect(await connectLaserBle('auto')).toBe(true);
    expect(get(laserState).detectedProfile).toBe('generic-hm10');
    selectedElementId.set('a-0');

    const chunk1 = new TextEncoder().encode('3.4');
    const chunk2 = new TextEncoder().encode('52 m\r\n');
    hmChar.value = new DataView(chunk1.buffer);
    notify!({ target: hmChar } as unknown as Event);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBe(400); // waiting for CR/LF

    hmChar.value = new DataView(chunk2.buffer);
    notify!({ target: hmChar } as unknown as Event);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBeCloseTo(345.2, 2);
    expect(get(laserState).rawPackets[0]).toMatchObject({ ascii: '3.452 m', parsedCm: 345.2 });
  });

  it('connects using a custom BLE profile with uint16_be_mm decoding and supports REEKON HID fractions', async () => {
    laserState.update((state) => ({
      ...state,
      rawPackets: [],
      customProfile: {
        ...state.customProfile,
        serviceUuid: 'ffe8',
        notifyCharacteristicUuid: 'ffe9',
        payloadFormat: 'uint16_be_mm',
        byteOffset: 2,
      },
    }));
    let notify: ((event: Event) => void) | null = null;
    const customChar = {
      uuid: normalizeBleUuid('ffe9')!,
      value: null as DataView | null,
      startNotifications: vi.fn().mockResolvedValue(undefined),
      stopNotifications: vi.fn().mockResolvedValue(undefined),
      addEventListener: vi.fn((type: string, cb: (event: Event) => void) => { if (type === 'characteristicvaluechanged') notify = cb; }),
      removeEventListener: vi.fn(),
    };
    const device = {
      name: 'OEM Laser',
      gatt: {
        connect: vi.fn(async () => ({
          getPrimaryService: vi.fn(async (uuid: string) => {
            if (uuid !== normalizeBleUuid('ffe8')) throw new Error('missing');
            return { getCharacteristic: vi.fn(async () => customChar) };
          }),
          disconnect: vi.fn(),
        })),
        disconnect: vi.fn(),
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal('navigator', { bluetooth: { requestDevice: vi.fn().mockResolvedValue(device) } });

    expect(await connectLaserBle('custom')).toBe(true);
    selectedElementId.set('a-0');
    const frame = new Uint8Array([0x01, 0x02, 0x0f, 0xa0]); // 0x0fa0 = 4000 mm -> 400 cm
    customChar.value = new DataView(frame.buffer);
    notify!({ target: customChar } as unknown as Event);
    expect(get(currentProject)!.floors[0].walls[0].end.x).toBe(400);

    enableReekonHidMode();
    expect(get(laserState).deviceName).toContain('REEKON');
    expect(submitHidText('12 3/16"')?.lengthCm).toBeCloseTo(30.96, 2);
    expect(submitHidText("3' 4 1/2\"")?.lengthCm).toBeCloseTo(102.87, 2);
  });
});
