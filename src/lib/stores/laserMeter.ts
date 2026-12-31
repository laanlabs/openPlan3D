import { writable } from 'svelte/store';
import type { HidInputUnit } from '$lib/utils/laserProtocol';
import type { AuxiliaryLineSelection, LaserTargetKind } from '$lib/utils/laserApply';
import type { LaserTargetField } from '$lib/utils/laserSurvey';
import { INITIAL_WALK_DRAW, type WalkDrawState } from '$lib/utils/laserWalkDraw';
import type { WallEndpoint } from '$lib/utils/wallEditing';
import {
  loadCustomBleProfile,
  saveCustomBleProfile,
  type CustomBleProfileConfig,
  type LaserProfileId,
} from '$lib/utils/laserProfiles';

export type LaserMode = 'disconnected' | 'ble' | 'hid' | 'simulator';
export type LaserStatus = 'idle' | 'connecting' | 'connected' | 'measuring' | 'error';

export interface LaserReading {
  id: string;
  lengthCm: number;
  inclinationDeg?: number | null;
  source: 'ble' | 'hid' | 'simulator';
  timestamp: number;
  appliedTo?: {
    kind: LaserTargetKind;
    id: string;
    previousLengthCm: number;
    field?: string;
  };
}

export interface RawBlePacket {
  id: string;
  timestamp: number;
  characteristicUuid: string;
  hex: string;
  ascii: string;
  parsedCm: number | null;
}

export interface LaserFeedback {
  kind: 'success' | 'info' | 'error';
  message: string;
}

export interface LaserMeterState {
  mode: LaserMode;
  status: LaserStatus;
  deviceName: string | null;
  selectedProfile: LaserProfileId;
  detectedProfile: LaserProfileId | null;
  supportsLaserPointer: boolean;
  canRemoteTrigger: boolean;
  laserOn: boolean;
  autoApply: boolean;
  autoAdvance: boolean;
  horizontalProjection: boolean;
  targetField: LaserTargetField;
  hidUnit: HidInputUnit;
  bleDefaultUnit: HidInputUnit;
  customProfile: CustomBleProfileConfig;
  rawPackets: RawBlePacket[];
  simulatedLengthCm: number;
  lastReading: LaserReading | null;
  history: LaserReading[];
  feedback: LaserFeedback | null;
  hudOpen: boolean;
  dialogOpen: boolean;
  walkDraw: WalkDrawState;
}

const MAX_HISTORY = 25;
const MAX_RAW_PACKETS = 12;

export const selectedAuxiliaryLine = writable<AuxiliaryLineSelection | null>(null);
export const laserFixedEndpoint = writable<WallEndpoint>('start');

export const laserState = writable<LaserMeterState>({
  mode: 'disconnected',
  status: 'idle',
  deviceName: null,
  selectedProfile: 'auto',
  detectedProfile: null,
  supportsLaserPointer: false,
  canRemoteTrigger: false,
  laserOn: false,
  autoApply: true,
  autoAdvance: false,
  horizontalProjection: false,
  targetField: 'auto',
  hidUnit: 'm',
  bleDefaultUnit: 'm',
  customProfile: loadCustomBleProfile(),
  rawPackets: [],
  simulatedLengthCm: 350,
  lastReading: null,
  history: [],
  feedback: null,
  hudOpen: false,
  dialogOpen: false,
  walkDraw: { ...INITIAL_WALK_DRAW },
});

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!(navigator as Navigator & { bluetooth?: unknown }).bluetooth;
}

export function recordLaserReading(reading: LaserReading): void {
  laserState.update((state) => ({
    ...state,
    lastReading: reading,
    history: [reading, ...state.history].slice(0, MAX_HISTORY),
  }));
}

export function clearLaserHistory(): void {
  laserState.update((state) => ({
    ...state,
    lastReading: null,
    history: [],
  }));
}

export function recordRawBlePacket(packet: RawBlePacket): void {
  laserState.update((state) => ({
    ...state,
    rawPackets: [packet, ...state.rawPackets].slice(0, MAX_RAW_PACKETS),
  }));
}

export function clearRawBlePackets(): void {
  laserState.update((state) => ({ ...state, rawPackets: [] }));
}

export function updateCustomBleProfile(patch: Partial<CustomBleProfileConfig>): void {
  laserState.update((state) => {
    const customProfile = { ...state.customProfile, ...patch };
    saveCustomBleProfile(customProfile);
    return { ...state, customProfile };
  });
}

export function setLaserFeedback(feedback: LaserFeedback | null): void {
  laserState.update((state) => ({ ...state, feedback }));
}
