/** Universal Web Bluetooth GATT transport for Leica DISTO, Bosch GLM, generic Chinese UART/OEM lasers, and custom profiles. */

import {
  encodeDistoCommand,
  formatBytesAscii,
  formatBytesHex,
  isPrintableAsciiStream,
  parseBleBinaryByFormat,
  parseDistoInclinationBytes,
  parseHexBytes,
  parseHidMeasurementInput,
  type BlePayloadFormat,
  type HidInputUnit,
} from '$lib/utils/laserProtocol';
import {
  LASER_PROFILE_SPECS,
  buildBleRequestOptions,
  normalizeBleUuid,
  type BleRequestOptions,
  type CustomBleProfileConfig,
  type LaserProfileId,
} from '$lib/utils/laserProfiles';
import type { RawBlePacket } from '$lib/stores/laserMeter';

interface BleCharacteristicLike {
  uuid?: string;
  value?: DataView | null;
  properties?: {
    notify?: boolean;
    indicate?: boolean;
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  startNotifications(): Promise<BleCharacteristicLike>;
  stopNotifications?(): Promise<BleCharacteristicLike>;
  writeValue?(data: BufferSource): Promise<void>;
  writeValueWithoutResponse?(data: BufferSource): Promise<void>;
  addEventListener(type: 'characteristicvaluechanged', listener: (event: Event) => void): void;
  removeEventListener(type: 'characteristicvaluechanged', listener: (event: Event) => void): void;
}

interface BleServiceLike {
  uuid?: string;
  getCharacteristic(uuid: string): Promise<BleCharacteristicLike>;
  getCharacteristics?(): Promise<BleCharacteristicLike[]>;
}

interface BleGattServerLike {
  connected?: boolean;
  connect(): Promise<BleGattServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BleServiceLike>;
  getPrimaryServices?(): Promise<BleServiceLike[]>;
}

interface BleDeviceLike {
  name?: string;
  gatt?: BleGattServerLike;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
  removeEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}

interface BluetoothLike {
  requestDevice(options: BleRequestOptions): Promise<BleDeviceLike>;
}

export interface BleSessionCallbacks {
  onReading: (lengthCm: number, inclinationDeg: number | null) => void;
  onRawPacket: (packet: RawBlePacket) => void;
  onDisconnected: () => void;
}

export interface BleSessionInfo {
  deviceName: string;
  detectedProfile: LaserProfileId;
  canRemoteTrigger: boolean;
  supportsLaserPointer: boolean;
}

interface ActiveSession {
  device: BleDeviceLike;
  detectedProfile: LaserProfileId;
  notifyChars: Array<{ char: BleCharacteristicLike; uuid: string; listener: (event: Event) => void }>;
  inclinationChar: BleCharacteristicLike | null;
  writeChar: BleCharacteristicLike | null;
  payloadFormat: BlePayloadFormat;
  byteOffset: number;
  asciiStream: boolean;
  triggerCommand: Uint8Array | null;
  lastInclinationDeg: number | null;
  uartBuffer: string;
  uartLastCharUuid: string;
  uartTimer: ReturnType<typeof setTimeout> | null;
  getDefaultUnit: () => HidInputUnit;
  callbacks: BleSessionCallbacks;
}

const UART_FLUSH_MS = 120;

let activeSession: ActiveSession | null = null;

function makePacketId(): string {
  return `pkt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function clearUartTimer(session: ActiveSession): void {
  if (session.uartTimer) {
    clearTimeout(session.uartTimer);
    session.uartTimer = null;
  }
}

function flushUartBuffer(session: ActiveSession): void {
  clearUartTimer(session);
  const raw = session.uartBuffer.trim();
  const charUuid = session.uartLastCharUuid;
  session.uartBuffer = '';
  if (!raw) return;

  const lines = raw.split(/[\r\n]+/).map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    const parsedCm = parseHidMeasurementInput(line, session.getDefaultUnit());
    const encoded = new TextEncoder().encode(line);
    session.callbacks.onRawPacket({
      id: makePacketId(),
      timestamp: Date.now(),
      characteristicUuid: charUuid,
      hex: formatBytesHex(encoded),
      ascii: line,
      parsedCm,
    });
    if (parsedCm !== null) {
      session.callbacks.onReading(parsedCm, session.lastInclinationDeg);
    }
  }
}

function onCharacteristicValue(session: ActiveSession, charUuid: string, event: Event): void {
  const char = event.target as BleCharacteristicLike | null;
  const view = char?.value;
  if (!view || view.byteLength === 0) return;
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

  const shouldUseAscii =
    session.payloadFormat === 'ascii' ||
    (session.payloadFormat === 'auto' && session.asciiStream && isPrintableAsciiStream(bytes));

  if (shouldUseAscii) {
    const chunk = new TextDecoder().decode(bytes);
    session.uartLastCharUuid = charUuid;
    session.uartBuffer += chunk;
    if (chunk.includes('\n') || chunk.includes('\r')) {
      flushUartBuffer(session);
    } else {
      clearUartTimer(session);
      session.uartTimer = setTimeout(() => flushUartBuffer(session), UART_FLUSH_MS);
    }
    return;
  }

  const parsedCm = parseBleBinaryByFormat(bytes, session.payloadFormat, session.byteOffset, session.getDefaultUnit());
  session.callbacks.onRawPacket({
    id: makePacketId(),
    timestamp: Date.now(),
    characteristicUuid: charUuid,
    hex: formatBytesHex(bytes),
    ascii: formatBytesAscii(bytes),
    parsedCm,
  });
  if (parsedCm !== null) {
    session.callbacks.onReading(parsedCm, session.lastInclinationDeg);
  }
}

function onInclinationValue(session: ActiveSession, event: Event): void {
  const char = event.target as BleCharacteristicLike | null;
  if (!char?.value) return;
  const deg = parseDistoInclinationBytes(char.value);
  if (deg !== null) session.lastInclinationDeg = deg;
}

function onDeviceDisconnected(): void {
  if (!activeSession) return;
  clearUartTimer(activeSession);
  const cb = activeSession.callbacks.onDisconnected;
  activeSession = null;
  cb();
}

async function writeBytes(char: BleCharacteristicLike, payload: Uint8Array): Promise<void> {
  const bytes = payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength) as ArrayBuffer;
  if (typeof char.writeValueWithoutResponse === 'function') {
    await char.writeValueWithoutResponse(bytes);
  } else if (typeof char.writeValue === 'function') {
    await char.writeValue(bytes);
  } else {
    throw new Error('BLE write is not available on this device.');
  }
}

interface DiscoveredProfile {
  profileId: LaserProfileId;
  service: BleServiceLike;
  notifyChars: Array<{ char: BleCharacteristicLike; uuid: string }>;
  writeChar: BleCharacteristicLike | null;
  inclinationChar: BleCharacteristicLike | null;
  payloadFormat: BlePayloadFormat;
  byteOffset: number;
  asciiStream: boolean;
  initCommand: Uint8Array | null;
  triggerCommand: Uint8Array | null;
  supportsLaserPointer: boolean;
}

async function tryCustomProfile(
  server: BleGattServerLike,
  custom: CustomBleProfileConfig,
): Promise<DiscoveredProfile | null> {
  const svcUuid = normalizeBleUuid(custom.serviceUuid);
  if (!svcUuid) return null;
  let service: BleServiceLike;
  try {
    service = await server.getPrimaryService(svcUuid);
  } catch {
    return null;
  }

  const notifyChars: Array<{ char: BleCharacteristicLike; uuid: string }> = [];
  const customNotify = normalizeBleUuid(custom.notifyCharacteristicUuid);
  if (customNotify) {
    try {
      const ch = await service.getCharacteristic(customNotify);
      notifyChars.push({ char: ch, uuid: ch.uuid ?? customNotify });
    } catch {
      // Fall back to enumerating service characteristics below.
    }
  }

  let writeChar: BleCharacteristicLike | null = null;
  const customWrite = normalizeBleUuid(custom.writeCharacteristicUuid);
  if (customWrite) {
    try {
      writeChar = await service.getCharacteristic(customWrite);
    } catch {
      writeChar = null;
    }
  }

  if ((!notifyChars.length || !writeChar) && typeof service.getCharacteristics === 'function') {
    try {
      const all = await service.getCharacteristics();
      for (const ch of all) {
        if (!notifyChars.length && (ch.properties?.notify || ch.properties?.indicate)) {
          notifyChars.push({ char: ch, uuid: ch.uuid ?? svcUuid });
        }
        if (!writeChar && (ch.properties?.write || ch.properties?.writeWithoutResponse)) {
          writeChar = ch;
        }
      }
    } catch {
      // ignore enumeration errors
    }
  }

  if (!notifyChars.length) return null;
  const initCommand = custom.initCommandHex.trim() ? parseHexBytes(custom.initCommandHex) : null;
  let triggerCommand: Uint8Array | null = null;
  if (custom.triggerCommand.trim()) {
    triggerCommand = custom.triggerAsHex
      ? parseHexBytes(custom.triggerCommand)
      : new TextEncoder().encode(custom.triggerCommand);
  }

  return {
    profileId: 'custom',
    service,
    notifyChars,
    writeChar,
    inclinationChar: null,
    payloadFormat: custom.payloadFormat,
    byteOffset: Math.max(0, Math.floor(custom.byteOffset || 0)),
    asciiStream: custom.payloadFormat === 'ascii' || custom.payloadFormat === 'auto',
    initCommand,
    triggerCommand,
    supportsLaserPointer: false,
  };
}

async function tryKnownProfile(
  server: BleGattServerLike,
  spec: (typeof LASER_PROFILE_SPECS)[number],
): Promise<DiscoveredProfile | null> {
  let service: BleServiceLike | null = null;
  for (const svcUuid of spec.serviceUuids) {
    try {
      service = await server.getPrimaryService(svcUuid);
      break;
    } catch {
      // try next UUID variant
    }
  }
  if (!service) return null;

  const notifyChars: Array<{ char: BleCharacteristicLike; uuid: string }> = [];
  for (const uuid of spec.notifyUuids) {
    try {
      const ch = await service.getCharacteristic(uuid);
      notifyChars.push({ char: ch, uuid: ch.uuid ?? uuid });
      break;
    } catch {
      // try next notify UUID
    }
  }
  if (!notifyChars.length) return null;

  let writeChar: BleCharacteristicLike | null = null;
  for (const uuid of spec.writeUuids) {
    try {
      writeChar = await service.getCharacteristic(uuid);
      break;
    } catch {
      // optional write characteristic
    }
  }

  let inclinationChar: BleCharacteristicLike | null = null;
  if (spec.inclinationUuid) {
    try {
      inclinationChar = await service.getCharacteristic(spec.inclinationUuid);
    } catch {
      inclinationChar = null;
    }
  }

  return {
    profileId: spec.id,
    service,
    notifyChars,
    writeChar,
    inclinationChar,
    payloadFormat: spec.payloadFormat,
    byteOffset: 0,
    asciiStream: spec.asciiStream,
    initCommand: spec.initCommand ?? null,
    triggerCommand: spec.triggerCommand ?? null,
    supportsLaserPointer: spec.supportsLaserPointer,
  };
}

async function tryFallbackDiscovery(server: BleGattServerLike): Promise<DiscoveredProfile | null> {
  if (typeof server.getPrimaryServices !== 'function') return null;
  let services: BleServiceLike[] = [];
  try {
    services = await server.getPrimaryServices();
  } catch {
    return null;
  }

  const notifyChars: Array<{ char: BleCharacteristicLike; uuid: string }> = [];
  let writeChar: BleCharacteristicLike | null = null;
  let firstService: BleServiceLike | null = null;

  for (const service of services) {
    if (typeof service.getCharacteristics !== 'function') continue;
    try {
      const chars = await service.getCharacteristics();
      for (const ch of chars) {
        if (ch.properties?.notify || ch.properties?.indicate) {
          if (!firstService) firstService = service;
          notifyChars.push({ char: ch, uuid: ch.uuid ?? service.uuid ?? 'unknown' });
        }
        if (!writeChar && (ch.properties?.write || ch.properties?.writeWithoutResponse)) {
          writeChar = ch;
        }
      }
    } catch {
      // skip restricted services
    }
  }

  if (!notifyChars.length || !firstService) return null;
  return {
    profileId: 'auto',
    service: firstService,
    notifyChars,
    writeChar,
    inclinationChar: null,
    payloadFormat: 'auto',
    byteOffset: 0,
    asciiStream: true,
    initCommand: null,
    triggerCommand: null,
    supportsLaserPointer: false,
  };
}

async function discoverProfile(
  server: BleGattServerLike,
  profileId: LaserProfileId,
  custom: CustomBleProfileConfig,
): Promise<DiscoveredProfile | null> {
  if (profileId === 'custom') {
    const customHit = await tryCustomProfile(server, custom);
    if (customHit) return customHit;
  }
  const orderedSpecs =
    profileId === 'auto' || profileId === 'custom'
      ? LASER_PROFILE_SPECS
      : [
          ...LASER_PROFILE_SPECS.filter((s) => s.id === profileId),
          ...LASER_PROFILE_SPECS.filter((s) => s.id !== profileId),
        ];

  for (const spec of orderedSpecs) {
    const hit = await tryKnownProfile(server, spec);
    if (hit) return hit;
  }

  if (profileId === 'auto') {
    const customHit = await tryCustomProfile(server, custom);
    if (customHit) return customHit;
  }

  return tryFallbackDiscovery(server);
}

/** Connect to any supported Bluetooth laser meter using the selected profile or auto-detection. */
export async function connectBleSession(
  profileId: LaserProfileId,
  custom: CustomBleProfileConfig,
  getDefaultUnit: () => HidInputUnit,
  callbacks: BleSessionCallbacks,
): Promise<BleSessionInfo> {
  await disconnectBleSession();
  const bluetooth = (navigator as Navigator & { bluetooth: BluetoothLike }).bluetooth;
  const device = await bluetooth.requestDevice(buildBleRequestOptions(profileId, custom));
  if (!device.gatt) throw new Error('Selected device does not expose a GATT server.');

  const server = await device.gatt.connect();
  const discovered = await discoverProfile(server, profileId, custom);
  if (!discovered) {
    try { device.gatt.disconnect(); } catch { /* ignore */ }
    throw new Error('No compatible laser distance service found on this device. Try Custom BLE profile or check the packet inspector.');
  }

  const session: ActiveSession = {
    device,
    detectedProfile: discovered.profileId,
    notifyChars: [],
    inclinationChar: discovered.inclinationChar,
    writeChar: discovered.writeChar,
    payloadFormat: discovered.payloadFormat,
    byteOffset: discovered.byteOffset,
    asciiStream: discovered.asciiStream,
    triggerCommand: discovered.triggerCommand,
    lastInclinationDeg: null,
    uartBuffer: '',
    uartLastCharUuid: '',
    uartTimer: null,
    getDefaultUnit: discovered.profileId === 'custom' ? () => custom.defaultUnit : getDefaultUnit,
    callbacks,
  };

  for (const { char, uuid } of discovered.notifyChars) {
    await char.startNotifications();
    const listener = (event: Event) => onCharacteristicValue(session, uuid, event);
    char.addEventListener('characteristicvaluechanged', listener);
    session.notifyChars.push({ char, uuid, listener });
  }

  if (discovered.inclinationChar) {
    try {
      await discovered.inclinationChar.startNotifications();
      discovered.inclinationChar.addEventListener('characteristicvaluechanged', (event) => onInclinationValue(session, event));
    } catch {
      session.inclinationChar = null;
    }
  }

  if (discovered.initCommand && discovered.writeChar) {
    try {
      await writeBytes(discovered.writeChar, discovered.initCommand);
    } catch {
      // Non-fatal: some clone firmware streams without accepting init bytes.
    }
  }

  device.addEventListener('gattserverdisconnected', onDeviceDisconnected);
  activeSession = session;

  return {
    deviceName: device.name || 'Bluetooth Laser',
    detectedProfile: discovered.profileId,
    canRemoteTrigger: !!(discovered.writeChar && discovered.triggerCommand),
    supportsLaserPointer: !!(discovered.supportsLaserPointer && discovered.writeChar),
  };
}

/** Send a remote measure trigger command over the active BLE session. */
export async function triggerBleSessionMeasure(): Promise<void> {
  if (!activeSession?.writeChar || !activeSession.triggerCommand) {
    throw new Error('This device does not expose a remote measure trigger command.');
  }
  await writeBytes(activeSession.writeChar, activeSession.triggerCommand);
}

/** Toggle the Leica DISTO laser pointer over BLE when supported. */
export async function setBleSessionLaserPointer(on: boolean): Promise<void> {
  if (!activeSession?.writeChar) throw new Error('Laser pointer command is not available.');
  await writeBytes(activeSession.writeChar, encodeDistoCommand(on ? 'laserOn' : 'laserOff'));
}

/** Disconnect the active BLE session and clean up listeners and timers. */
export async function disconnectBleSession(): Promise<void> {
  const session = activeSession;
  activeSession = null;
  if (!session) return;
  clearUartTimer(session);

  for (const { char, listener } of session.notifyChars) {
    try { char.removeEventListener('characteristicvaluechanged', listener); } catch { /* ignore */ }
    try { await char.stopNotifications?.(); } catch { /* ignore */ }
  }
  if (session.inclinationChar) {
    try { await session.inclinationChar.stopNotifications?.(); } catch { /* ignore */ }
  }
  try { session.device.removeEventListener('gattserverdisconnected', onDeviceDisconnected); } catch { /* ignore */ }
  try { session.device.gatt?.disconnect(); } catch { /* ignore */ }
}
