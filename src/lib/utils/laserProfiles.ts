/** BLE laser meter profiles registry covering Leica DISTO, Bosch GLM, generic Chinese UART/OEM modules, and custom UUIDs. */

import {
  DISTO_COMMAND_UUID,
  DISTO_DISTANCE_UUID,
  DISTO_INCLINATION_UUID,
  DISTO_SERVICE_UUID,
  encodeDistoCommand,
  type BlePayloadFormat,
  type HidInputUnit,
} from './laserProtocol';

export type LaserProfileId =
  | 'auto'
  | 'leica-disto'
  | 'bosch-glm'
  | 'generic-hm10'
  | 'generic-fff0'
  | 'generic-ffb0'
  | 'nordic-uart'
  | 'generic-issc'
  | 'custom';

export const BOSCH_SERVICE_UUID = '02a6c0d0-0451-4000-b000-fb3210111989';
export const BOSCH_ALT_SERVICE_UUID = '02a6c0d0-0451-4000-b000-000000000000';
export const BOSCH_CHAR_UUID = '02a6c0d1-0451-4000-b000-fb3210111989';
export const BOSCH_ALT_CHAR_UUID = '02a6c0d1-0451-4000-b000-000000000000';
export const BOSCH_AUTOSYNC_CMD = new Uint8Array([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]);
export const BOSCH_MEASURE_CMD = new Uint8Array([0xc0, 0x40, 0x00, 0xee]);

export const NORDIC_UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NORDIC_UART_RX_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
export const NORDIC_UART_TX_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

export const HM10_SERVICE_UUID = '0000ffe0-0000-1000-8000-00805f9b34fb';
export const HM10_CHAR_UUIDS = [
  '0000ffe1-0000-1000-8000-00805f9b34fb',
  '0000ffe2-0000-1000-8000-00805f9b34fb',
  '0000ffe4-0000-1000-8000-00805f9b34fb',
];

export const FFF0_SERVICE_UUID = '0000fff0-0000-1000-8000-00805f9b34fb';
export const FFF0_NOTIFY_UUIDS = [
  '0000fff1-0000-1000-8000-00805f9b34fb',
  '0000fff4-0000-1000-8000-00805f9b34fb',
];
export const FFF0_WRITE_UUIDS = [
  '0000fff2-0000-1000-8000-00805f9b34fb',
  '0000fff1-0000-1000-8000-00805f9b34fb',
];

export const FFB0_SERVICE_UUID = '0000ffb0-0000-1000-8000-00805f9b34fb';
export const FFB0_CHAR_UUIDS = [
  '0000ffb2-0000-1000-8000-00805f9b34fb',
  '0000ffb1-0000-1000-8000-00805f9b34fb',
];

export const FF00_SERVICE_UUID = '0000ff00-0000-1000-8000-00805f9b34fb';
export const FF00_CHAR_UUIDS = [
  '0000ff01-0000-1000-8000-00805f9b34fb',
  '0000ff02-0000-1000-8000-00805f9b34fb',
];

export const ISSC_SERVICE_UUID = '49535343-fe7d-4ae5-8fa9-9fafd205e455';
export const ISSC_TX_UUID = '49535343-1e4d-4bd9-ba61-23c647249616';
export const ISSC_RX_UUID = '49535343-8841-43f4-a8d4-ecbe34729bb3';

export interface CustomBleProfileConfig {
  serviceUuid: string;
  notifyCharacteristicUuid: string;
  writeCharacteristicUuid: string;
  initCommandHex: string;
  triggerCommand: string;
  triggerAsHex: boolean;
  payloadFormat: BlePayloadFormat;
  byteOffset: number;
  defaultUnit: HidInputUnit;
}

export const DEFAULT_CUSTOM_BLE_PROFILE: CustomBleProfileConfig = {
  serviceUuid: '',
  notifyCharacteristicUuid: '',
  writeCharacteristicUuid: '',
  initCommandHex: '',
  triggerCommand: '',
  triggerAsHex: false,
  payloadFormat: 'auto',
  byteOffset: 0,
  defaultUnit: 'm',
};

const CUSTOM_PROFILE_STORAGE_KEY = 'o3d_laser_custom_ble';

export function loadCustomBleProfile(): CustomBleProfileConfig {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_CUSTOM_BLE_PROFILE };
  try {
    const raw = localStorage.getItem(CUSTOM_PROFILE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CUSTOM_BLE_PROFILE };
    const parsed = JSON.parse(raw) as Partial<CustomBleProfileConfig>;
    return { ...DEFAULT_CUSTOM_BLE_PROFILE, ...parsed };
  } catch {
    return { ...DEFAULT_CUSTOM_BLE_PROFILE };
  }
}

export function saveCustomBleProfile(config: CustomBleProfileConfig): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CUSTOM_PROFILE_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Storage disabled or quota exceeded.
  }
}

/** Normalize a 4-char, 8-char, or full 128-bit BLE UUID string into lowercase canonical 128-bit form. */
export function normalizeBleUuid(raw: string): string | null {
  const clean = raw.trim().toLowerCase().replace(/^0x/, '');
  if (!clean) return null;
  if (/^[0-9a-f]{4}$/.test(clean)) return `0000${clean}-0000-1000-8000-00805f9b34fb`;
  if (/^[0-9a-f]{8}$/.test(clean)) return `${clean}-0000-1000-8000-00805f9b34fb`;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(clean)) return clean;
  return null;
}

export interface LaserProfileSpec {
  id: Exclude<LaserProfileId, 'auto' | 'custom'>;
  label: string;
  serviceUuids: string[];
  notifyUuids: string[];
  writeUuids: string[];
  inclinationUuid?: string;
  payloadFormat: BlePayloadFormat;
  asciiStream: boolean;
  initCommand?: Uint8Array;
  triggerCommand?: Uint8Array;
  supportsLaserPointer: boolean;
}

export const LASER_PROFILE_SPECS: readonly LaserProfileSpec[] = [
  {
    id: 'leica-disto',
    label: 'Leica DISTO',
    serviceUuids: [DISTO_SERVICE_UUID],
    notifyUuids: [DISTO_DISTANCE_UUID],
    writeUuids: [DISTO_COMMAND_UUID],
    inclinationUuid: DISTO_INCLINATION_UUID,
    payloadFormat: 'leica_disto',
    asciiStream: false,
    triggerCommand: encodeDistoCommand('measure'),
    supportsLaserPointer: true,
  },
  {
    id: 'bosch-glm',
    label: 'Bosch GLM / PLR',
    serviceUuids: [BOSCH_SERVICE_UUID, BOSCH_ALT_SERVICE_UUID],
    notifyUuids: [BOSCH_CHAR_UUID, BOSCH_ALT_CHAR_UUID],
    writeUuids: [BOSCH_CHAR_UUID, BOSCH_ALT_CHAR_UUID],
    payloadFormat: 'bosch_glm',
    asciiStream: false,
    initCommand: BOSCH_AUTOSYNC_CMD,
    triggerCommand: BOSCH_MEASURE_CMD,
    supportsLaserPointer: false,
  },
  {
    id: 'nordic-uart',
    label: 'Nordic UART (NUS)',
    serviceUuids: [NORDIC_UART_SERVICE_UUID],
    notifyUuids: [NORDIC_UART_TX_UUID],
    writeUuids: [NORDIC_UART_RX_UUID],
    payloadFormat: 'auto',
    asciiStream: true,
    triggerCommand: new TextEncoder().encode('M\r\n'),
    supportsLaserPointer: false,
  },
  {
    id: 'generic-hm10',
    label: 'HM-10 / FFE0',
    serviceUuids: [HM10_SERVICE_UUID],
    notifyUuids: HM10_CHAR_UUIDS,
    writeUuids: HM10_CHAR_UUIDS,
    payloadFormat: 'auto',
    asciiStream: true,
    triggerCommand: new TextEncoder().encode('M\r\n'),
    supportsLaserPointer: false,
  },
  {
    id: 'generic-fff0',
    label: 'FFF0 (Mileseey / SNDWAY / UNI-T)',
    serviceUuids: [FFF0_SERVICE_UUID],
    notifyUuids: FFF0_NOTIFY_UUIDS,
    writeUuids: FFF0_WRITE_UUIDS,
    payloadFormat: 'auto',
    asciiStream: true,
    triggerCommand: new TextEncoder().encode('M\r\n'),
    supportsLaserPointer: false,
  },
  {
    id: 'generic-ffb0',
    label: 'FFB0 / FF00 (OEM)',
    serviceUuids: [FFB0_SERVICE_UUID, FF00_SERVICE_UUID],
    notifyUuids: [...FFB0_CHAR_UUIDS, ...FF00_CHAR_UUIDS],
    writeUuids: [...FFB0_CHAR_UUIDS, ...FF00_CHAR_UUIDS],
    payloadFormat: 'auto',
    asciiStream: true,
    supportsLaserPointer: false,
  },
  {
    id: 'generic-issc',
    label: 'Microchip ISSC',
    serviceUuids: [ISSC_SERVICE_UUID],
    notifyUuids: [ISSC_TX_UUID],
    writeUuids: [ISSC_RX_UUID],
    payloadFormat: 'auto',
    asciiStream: true,
    supportsLaserPointer: false,
  },
];

export const ALL_KNOWN_LASER_SERVICE_UUIDS: string[] = Array.from(
  new Set(LASER_PROFILE_SPECS.flatMap((spec) => spec.serviceUuids)),
);

export type BleRequestOptions =
  | { filters: Array<{ services?: string[]; namePrefix?: string }>; optionalServices: string[] }
  | { acceptAllDevices: true; optionalServices: string[] };

/** Build Web Bluetooth requestDevice() options for a given profile. */
export function buildBleRequestOptions(
  profileId: LaserProfileId,
  custom: CustomBleProfileConfig = DEFAULT_CUSTOM_BLE_PROFILE,
): BleRequestOptions {
  if (profileId === 'leica-disto') {
    return {
      filters: [{ services: [DISTO_SERVICE_UUID] }, { namePrefix: 'DISTO' }],
      optionalServices: [DISTO_SERVICE_UUID],
    };
  }
  if (profileId === 'bosch-glm') {
    return {
      filters: [
        { services: [BOSCH_SERVICE_UUID] },
        { services: [BOSCH_ALT_SERVICE_UUID] },
        { namePrefix: 'Bosch' },
        { namePrefix: 'GLM' },
        { namePrefix: 'PLR' },
      ],
      optionalServices: [BOSCH_SERVICE_UUID, BOSCH_ALT_SERVICE_UUID],
    };
  }
  const customService = normalizeBleUuid(custom.serviceUuid);
  const optionalServices = Array.from(
    new Set([...ALL_KNOWN_LASER_SERVICE_UUIDS, ...(customService ? [customService] : [])]),
  );
  return { acceptAllDevices: true, optionalServices };
}

export function profileShortLabel(profileId: LaserProfileId): string {
  if (profileId === 'auto') return 'Auto BLE';
  if (profileId === 'custom') return 'Custom BLE';
  return LASER_PROFILE_SPECS.find((s) => s.id === profileId)?.label ?? profileId;
}
