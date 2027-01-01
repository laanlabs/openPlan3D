import { get } from 'svelte/store';
import {
  activeFloor,
  addWall,
  applyExternalProject,
  currentProject,
  resizeWallLength,
  selectedElementId,
  updateAnnotation,
  updateDoor,
  updateMeasurement,
  updateWall,
  updateWindow,
} from '$lib/stores/project';
import type { Point } from '$lib/models/types';
import {
  INITIAL_WALK_DRAW,
  nextWalkSegment,
  normalizeHeading,
  planChainClosureAdjustment,
} from '$lib/utils/laserWalkDraw';
import { formatLengthPrecise, projectSettings } from '$lib/stores/settings';
import { viewOnly } from '$lib/stores/viewOnly';
import { announce } from '$lib/stores/announce';
import { hasOpenModal } from '$lib/utils/modalDialog';
import { LASER_MAX_CM, LASER_MIN_CM, parseHidMeasurementInput, type HidInputUnit } from '$lib/utils/laserProtocol';
import type { LaserProfileId } from '$lib/utils/laserProfiles';
import {
  planLineResize,
  resolveEffectiveTargetField,
  resolveSelectedLineTarget,
  type LaserTargetKind,
} from '$lib/utils/laserApply';
import { applyInclinationProjection, findNextConnectedWall } from '$lib/utils/laserSurvey';
import { openingPositionForDistance } from '$lib/utils/openingClearDistance';
import { planStatedWallResize } from '$lib/utils/wallClearSpan';
import { wallLength, type WallEndpoint } from '$lib/utils/wallEditing';
import {
  isWebBluetoothSupported,
  laserFixedEndpoint,
  laserState,
  recordLaserReading,
  recordRawBlePacket,
  selectedAuxiliaryLine,
  setLaserFeedback,
  type LaserReading,
} from '$lib/stores/laserMeter';
import {
  connectBleSession,
  disconnectBleSession,
  setBleSessionLaserPointer,
  triggerBleSessionMeasure,
} from './laserBleTransport';

export type ApplyLaserResult =
  | { ok: true; kind: LaserTargetKind; id: string; field: string; previousLengthCm: number; lengthCm: number; advancedTo?: string }
  | { ok: false; error: string };

const MEASURE_TIMEOUT_MS = 8_000;
const HID_CHAR_GAP_MS = 350;

let measureTimeout: ReturnType<typeof setTimeout> | null = null;
let hidListener: ((event: KeyboardEvent) => void) | null = null;
let hidBuffer = '';
let hidLastKeyAt = 0;

function clearMeasureTimeout(): void {
  if (measureTimeout) {
    clearTimeout(measureTimeout);
    measureTimeout = null;
  }
}

function makeReadingId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `laser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable;
}

function detachHidListener(): void {
  if (hidListener && typeof window !== 'undefined') {
    window.removeEventListener('keydown', hidListener);
  }
  hidListener = null;
  hidBuffer = '';
  hidLastKeyAt = 0;
}

function attachHidListener(): void {
  detachHidListener();
  if (typeof window === 'undefined') return;
  hidListener = (event: KeyboardEvent) => {
    if (get(laserState).mode !== 'hid') return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (hasOpenModal() || isEditableTarget(event.target)) return;
    const target = resolveSelectedLineTarget(
      get(activeFloor),
      get(selectedElementId),
      get(selectedAuxiliaryLine),
      get(projectSettings).wallMeasureMode,
    );
    if (!target) return;

    const now = Date.now();
    if (now - hidLastKeyAt > HID_CHAR_GAP_MS) hidBuffer = '';
    hidLastKeyAt = now;

    if (event.key === 'Enter' && hidBuffer.trim()) {
      event.preventDefault();
      const raw = hidBuffer;
      hidBuffer = '';
      submitHidText(raw);
      return;
    }
    if (/^[0-9.,/'"a-zA-Z -]$/.test(event.key) && hidBuffer.length < 32) {
      hidBuffer += event.key;
    }
  };
  window.addEventListener('keydown', hidListener);
}

/** Apply a measured length (cm) to the selected wall, door, window, measurement line, or dimension annotation. */
export function applyLaserMeasurementToSelection(lengthCm: number, fixedOverride?: WallEndpoint): ApplyLaserResult {
  if (get(viewOnly)) {
    return { ok: false, error: 'The editor is in Look (view only); nothing was changed.' };
  }
  if (!Number.isFinite(lengthCm) || lengthCm < LASER_MIN_CM || lengthCm > LASER_MAX_CM) {
    return { ok: false, error: `Measurement must be between ${LASER_MIN_CM} and ${LASER_MAX_CM} cm.` };
  }
  const settings = get(projectSettings);
  const state = get(laserState);
  const floor = get(activeFloor);
  const target = resolveSelectedLineTarget(floor, get(selectedElementId), get(selectedAuxiliaryLine), settings.wallMeasureMode);
  if (!target || !floor) {
    return { ok: false, error: 'Select a wall, opening, measurement, or dimension line on the plan first.' };
  }
  const fixed = fixedOverride ?? get(laserFixedEndpoint);
  const field = resolveEffectiveTargetField(target.kind, state.targetField);
  let previousLengthCm = target.currentLengthCm;
  let advancedTo: string | undefined;

  if (target.kind === 'wall') {
    if (field === 'height') {
      const wall = floor.walls.find((w) => w.id === target.id);
      if (wall) previousLengthCm = wall.height;
      updateWall(target.id, { height: lengthCm, startHeight: lengthCm, endHeight: lengthCm });
    } else {
      const err = resizeWallLength(
        target.id,
        lengthCm,
        fixed,
        (walls, id, len, fix) => planStatedWallResize(walls, id, len, fix, settings.wallMeasureMode),
      );
      if (err) return { ok: false, error: err };
      if (state.autoAdvance) {
        const nextFloor = get(activeFloor);
        const next = nextFloor ? findNextConnectedWall(nextFloor.walls, target.id, fixed) : null;
        if (next) {
          selectedElementId.set(next.wallId);
          laserFixedEndpoint.set(next.fixedEndpoint);
          advancedTo = next.wallId;
        }
      }
    }
  } else if (target.kind === 'door' || target.kind === 'window') {
    const isDoor = target.kind === 'door';
    const opening = isDoor
      ? floor.doors.find((d) => d.id === target.id)
      : floor.windows.find((w) => w.id === target.id);
    if (!opening) return { ok: false, error: `Selected ${target.kind} was not found.` };
    const hostWall = floor.walls.find((w) => w.id === opening.wallId);
    if (field === 'width') {
      if (hostWall && lengthCm >= wallLength(hostWall)) {
        return { ok: false, error: 'Opening width must be smaller than the host wall length.' };
      }
      previousLengthCm = opening.width;
      if (isDoor) updateDoor(opening.id, { width: lengthCm });
      else updateWindow(opening.id, { width: lengthCm });
    } else if (field === 'height') {
      previousLengthCm = opening.height;
      if (isDoor) updateDoor(opening.id, { height: lengthCm });
      else updateWindow(opening.id, { height: lengthCm });
    } else if (field === 'sillHeight' && !isDoor) {
      previousLengthCm = (opening as typeof floor.windows[number]).sillHeight;
      updateWindow(opening.id, { sillHeight: lengthCm });
    } else if (field === 'distA' || field === 'distB') {
      if (!hostWall) return { ok: false, error: 'Host wall not found for this opening.' };
      const position = openingPositionForDistance(hostWall, opening, floor.walls, settings.wallMeasureMode, field === 'distA' ? 'A' : 'B', lengthCm);
      if (position === null) return { ok: false, error: 'Could not compute opening position along wall.' };
      previousLengthCm = (field === 'distA' ? target.distFromA : target.distFromB) ?? target.currentLengthCm;
      if (isDoor) updateDoor(opening.id, { position });
      else updateWindow(opening.id, { position });
    }
  } else if (target.kind === 'measurement') {
    const item = floor.measurements?.find((m) => m.id === target.id);
    if (!item) return { ok: false, error: 'Selected measurement line was not found.' };
    try {
      const next = planLineResize(item.x1, item.y1, item.x2, item.y2, lengthCm, fixed);
      updateMeasurement(item.id, next);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Could not update measurement line.' };
    }
  } else {
    const item = floor.annotations?.find((a) => a.id === target.id);
    if (!item) return { ok: false, error: 'Selected dimension line was not found.' };
    try {
      const next = planLineResize(item.x1, item.y1, item.x2, item.y2, lengthCm, fixed);
      updateAnnotation(item.id, next);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'Could not update dimension line.' };
    }
  }

  announce(`Laser updated ${target.kind} ${field} to ${formatLengthPrecise(lengthCm, settings.units)}`);
  return { ok: true, kind: target.kind, id: target.id, field, previousLengthCm, lengthCm, advancedTo };
}

/** Record an incoming laser reading and apply it automatically when autoApply is enabled. */
export function handleIncomingReading(
  rawLengthCm: number,
  source: 'ble' | 'hid' | 'simulator',
  inclinationDeg: number | null = null,
): LaserReading {
  clearMeasureTimeout();
  const state = get(laserState);
  const lengthCm = state.horizontalProjection && inclinationDeg !== null
    ? applyInclinationProjection(rawLengthCm, inclinationDeg)
    : rawLengthCm;
  const reading: LaserReading = {
    id: makeReadingId(),
    lengthCm,
    inclinationDeg,
    source,
    timestamp: Date.now(),
  };
  let feedback: { kind: 'success' | 'info' | 'error'; message: string } | null = null;
  if (state.walkDraw.active && state.walkDraw.cursor && !get(viewOnly)) {
    const seg = nextWalkSegment(
      state.walkDraw.cursor,
      lengthCm,
      state.walkDraw.headingDeg,
      state.walkDraw.origin,
      state.walkDraw.wallIds.length,
    );
    const newId = addWall(seg.start, seg.end);
    selectedElementId.set(newId);
    const wallIds = [...state.walkDraw.wallIds, newId];
    const units = get(projectSettings).units;
    reading.appliedTo = { kind: 'wall', id: newId, previousLengthCm: 0, field: 'walkDraw' };
    feedback = {
      kind: 'success',
      message: seg.closed
        ? `Room closed (${wallIds.length} walls)`
        : `${formatLengthPrecise(lengthCm, units)} → new wall #${wallIds.length}`,
    };
    laserState.update((current) => ({
      ...current,
      status: current.mode === 'disconnected' ? 'idle' : 'connected',
      feedback,
      walkDraw: {
        ...current.walkDraw,
        active: !seg.closed,
        cursor: seg.end,
        wallIds,
      },
    }));
    recordLaserReading(reading);
    return reading;
  }
  if (state.autoApply) {
    const result = applyLaserMeasurementToSelection(lengthCm);
    if (result.ok) {
      reading.appliedTo = {
        kind: result.kind,
        id: result.id,
        previousLengthCm: result.previousLengthCm,
        field: result.field,
      };
      const units = get(projectSettings).units;
      feedback = { kind: 'success', message: `${formatLengthPrecise(lengthCm, units)} → ${result.kind} (${result.field})` };
    } else {
      feedback = { kind: 'info', message: result.error };
    }
  }
  laserState.update((current) => ({
    ...current,
    status: current.mode === 'disconnected' ? 'idle' : 'connected',
    feedback,
  }));
  recordLaserReading(reading);
  return reading;
}

/** Connect to any supported Bluetooth laser meter (auto-detect, Leica DISTO, Bosch GLM, Chinese BLE UART/OEM, or custom UUID). */
export async function connectLaserBle(profileId?: LaserProfileId): Promise<boolean> {
  await disconnectLaser();
  if (!isWebBluetoothSupported()) {
    laserState.update((state) => ({
      ...state,
      mode: 'disconnected',
      status: 'error',
      feedback: { kind: 'error', message: 'Web Bluetooth is not supported in this browser.' },
    }));
    return false;
  }

  const chosen = profileId ?? get(laserState).selectedProfile;
  laserState.update((state) => ({
    ...state,
    selectedProfile: chosen,
    status: 'connecting',
    feedback: null,
  }));

  try {
    const session = await connectBleSession(
      chosen,
      get(laserState).customProfile,
      () => get(laserState).bleDefaultUnit,
      {
        onReading: (cm, inc) => handleIncomingReading(cm, 'ble', inc),
        onRawPacket: (packet) => recordRawBlePacket(packet),
        onDisconnected: () => {
          clearMeasureTimeout();
          laserState.update((state) => ({
            ...state,
            mode: 'disconnected',
            status: 'idle',
            deviceName: null,
            detectedProfile: null,
            supportsLaserPointer: false,
            canRemoteTrigger: false,
            laserOn: false,
            feedback: { kind: 'info', message: 'Laser meter disconnected.' },
          }));
        },
      },
    );

    laserState.update((state) => ({
      ...state,
      mode: 'ble',
      status: 'connected',
      deviceName: session.deviceName,
      detectedProfile: session.detectedProfile,
      canRemoteTrigger: session.canRemoteTrigger,
      supportsLaserPointer: session.supportsLaserPointer,
      laserOn: false,
      hudOpen: true,
      feedback: { kind: 'success', message: `Connected to ${session.deviceName}.` },
    }));
    return true;
  } catch (error) {
    const cancelled = error instanceof Error && error.name === 'NotFoundError';
    laserState.update((state) => ({
      ...state,
      mode: 'disconnected',
      status: cancelled ? 'idle' : 'error',
      deviceName: null,
      detectedProfile: null,
      supportsLaserPointer: false,
      canRemoteTrigger: false,
      feedback: cancelled
        ? null
        : { kind: 'error', message: error instanceof Error ? error.message : 'Could not connect to Bluetooth laser.' },
    }));
    return false;
  }
}

/** Backwards-compatible helper targeting the Leica DISTO BLE profile. */
export function connectDistoBle(): Promise<boolean> {
  return connectLaserBle('leica-disto');
}

/** Trigger a distance measurement in the active laser mode. */
export async function triggerLaserMeasurement(simulatedOverrideCm?: number): Promise<void> {
  const state = get(laserState);
  if (state.mode === 'simulator') {
    handleIncomingReading(simulatedOverrideCm ?? state.simulatedLengthCm, 'simulator', 0);
    return;
  }
  if (state.mode === 'hid') {
    setLaserFeedback({ kind: 'info', message: 'Press measure or save on your HID / REEKON device.' });
    return;
  }
  if (state.mode === 'ble') {
    if (!state.canRemoteTrigger) {
      setLaserFeedback({ kind: 'info', message: 'Press the measure button on your Bluetooth laser device.' });
      return;
    }
    clearMeasureTimeout();
    laserState.update((current) => ({ ...current, status: 'measuring', feedback: null }));
    try {
      await triggerBleSessionMeasure();
      measureTimeout = setTimeout(() => {
        measureTimeout = null;
        laserState.update((current) => ({
          ...current,
          status: current.mode === 'ble' ? 'connected' : current.status,
          feedback: { kind: 'error', message: 'Timed out waiting for a BLE reading.' },
        }));
      }, MEASURE_TIMEOUT_MS);
    } catch (error) {
      laserState.update((current) => ({
        ...current,
        status: current.mode === 'ble' ? 'connected' : current.status,
        feedback: { kind: 'error', message: error instanceof Error ? error.message : 'Remote trigger failed.' },
      }));
    }
    return;
  }
  setLaserFeedback({ kind: 'info', message: 'Connect a laser meter first.' });
}

/** Toggle the Leica DISTO visible laser pointer when remote commands are supported. */
export async function setDistoLaserPointer(on: boolean): Promise<void> {
  const state = get(laserState);
  if (state.mode !== 'ble' || !state.supportsLaserPointer) return;
  try {
    await setBleSessionLaserPointer(on);
    laserState.update((current) => ({ ...current, laserOn: on }));
  } catch (error) {
    setLaserFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'Could not toggle laser pointer.' });
  }
}

/** Enable generic keyboard-wedge / HID mode (supports REEKON, Bosch, Leica, and Chinese HID bridges). */
export function enableHidMode(unit?: HidInputUnit, deviceName = 'HID / Keyboard Laser'): void {
  clearMeasureTimeout();
  detachHidListener();
  void disconnectBleSession();
  laserState.update((state) => ({
    ...state,
    mode: 'hid',
    status: 'connected',
    deviceName,
    detectedProfile: null,
    supportsLaserPointer: false,
    canRemoteTrigger: false,
    laserOn: false,
    hidUnit: unit ?? state.hidUnit,
    hudOpen: true,
    feedback: { kind: 'info', message: 'HID mode active. Select a line and trigger your device.' },
  }));
  attachHidListener();
}

/** Convenience preset for REEKON T1 Tomahawk / T1M / T1R Bluetooth Keyboard Emulation mode. */
export function enableReekonHidMode(unitOverride?: HidInputUnit): void {
  const defaultUnit: HidInputUnit = unitOverride ?? (get(projectSettings).units === 'imperial' ? 'in' : 'mm');
  enableHidMode(defaultUnit, 'REEKON (HID Keyboard)');
}

/** Parse and submit a keyboard-wedge / HID / REEKON text reading. */
export function submitHidText(raw: string): LaserReading | null {
  const unit = get(laserState).hidUnit;
  const cm = parseHidMeasurementInput(raw, unit);
  if (cm === null) {
    setLaserFeedback({ kind: 'error', message: `Invalid laser reading: "${raw.trim()}"` });
    return null;
  }
  return handleIncomingReading(cm, 'hid', null);
}

/** Enable the built-in virtual Leica DISTO simulator. */
export function enableSimulatorMode(): void {
  clearMeasureTimeout();
  detachHidListener();
  void disconnectBleSession();
  laserState.update((state) => ({
    ...state,
    mode: 'simulator',
    status: 'connected',
    deviceName: 'Leica DISTO (Sim)',
    detectedProfile: null,
    supportsLaserPointer: false,
    canRemoteTrigger: true,
    laserOn: false,
    hudOpen: true,
    feedback: { kind: 'success', message: 'Simulator ready. Select a line and trigger a reading.' },
  }));
}

/** Disconnect any active BLE, HID, or simulator session and clean up listeners. */
export async function disconnectLaser(): Promise<void> {
  clearMeasureTimeout();
  detachHidListener();
  await disconnectBleSession();
  laserState.update((state) => ({
    ...state,
    mode: 'disconnected',
    status: 'idle',
    deviceName: null,
    detectedProfile: null,
    supportsLaserPointer: false,
    canRemoteTrigger: false,
    laserOn: false,
    feedback: null,
  }));
}

/** Start Walk-and-Draw laser mode: each incoming reading adds a wall along the current heading. */
export function startWalkAndDraw(startPoint?: Point): void {
  const floor = get(activeFloor);
  let origin: Point = startPoint ? { ...startPoint } : { x: 0, y: 0 };
  if (!startPoint && floor && floor.walls.length > 0) {
    const maxX = Math.max(...floor.walls.map((w) => Math.max(w.start.x, w.end.x)));
    const minY = Math.min(...floor.walls.map((w) => Math.min(w.start.y, w.end.y)));
    origin = { x: Math.round(maxX + 200), y: Math.round(minY) };
  }
  laserState.update((state) => ({
    ...state,
    hudOpen: true,
    walkDraw: { active: true, origin, cursor: { ...origin }, headingDeg: 0, wallIds: [] },
    feedback: { kind: 'info', message: 'Walk & Draw active. Set heading and trigger laser.' },
  }));
}

export function stopWalkAndDraw(): void {
  laserState.update((state) => ({
    ...state,
    walkDraw: { ...state.walkDraw, active: false },
  }));
}

export function resetWalkAndDraw(): void {
  laserState.update((state) => ({
    ...state,
    walkDraw: { ...INITIAL_WALK_DRAW },
  }));
}

export function setWalkHeading(deg: number): void {
  laserState.update((state) => ({
    ...state,
    walkDraw: { ...state.walkDraw, headingDeg: normalizeHeading(deg) },
  }));
}

export function turnWalkHeading(deltaDeg: number): void {
  laserState.update((state) => ({
    ...state,
    walkDraw: { ...state.walkDraw, headingDeg: normalizeHeading(state.walkDraw.headingDeg + deltaDeg) },
  }));
}

/** Close the surveyed Walk-and-Draw wall chain using Bowditch proportional adjustment in ONE Undo step. */
export function closeWalkChain(mode: 'distribute' | 'snap-last' = 'distribute'): { ok: true } | { ok: false; error: string } {
  if (get(viewOnly)) return { ok: false, error: 'The editor is in Look (view only); nothing was changed.' };
  const project = get(currentProject);
  const state = get(laserState);
  if (!project) return { ok: false, error: 'No project open.' };
  const floor = project.floors.find((f) => f.id === project.activeFloorId);
  if (!floor) return { ok: false, error: 'No active floor.' };
  try {
    const changes = planChainClosureAdjustment(floor.walls, state.walkDraw.wallIds, mode);
    const next = JSON.parse(JSON.stringify(project)) as typeof project;
    const nextFloor = next.floors.find((f) => f.id === project.activeFloorId)!;
    for (const wall of nextFloor.walls) {
      const upd = changes.get(wall.id);
      if (upd) Object.assign(wall, upd);
    }
    applyExternalProject(next, 'Closed surveyed room');
    laserState.update((curr) => ({
      ...curr,
      walkDraw: { ...curr.walkDraw, active: false },
      feedback: { kind: 'success', message: 'Surveyed room closed cleanly.' },
    }));
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not close surveyed room.';
    setLaserFeedback({ kind: 'error', message: msg });
    return { ok: false, error: msg };
  }
}
