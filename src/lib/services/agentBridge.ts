import { dev } from '$app/env';
import { resolve } from '$app/paths';
import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import {
  currentProject,
  applyExternalProject,
  afterUndoGroup,
  selectedElementId,
  selectedElementIds,
  selectedRoomId,
  setActiveFloor,
} from '$lib/stores/project';
import { saveState } from '$lib/stores/saveStatus';
import { localStore } from '$lib/services/datastore';
import { openProject } from '$lib/services/projectOpening';
import { applyAgentOps, findElement, leanProject, listElements, summarizeProject } from '$lib/utils/agentOps';
import { addOpeningOp, computeAreasAndQuantities, createRoomOp, placeFurnitureOp, resizeWallOp, searchCatalogOp } from '$lib/utils/agentHighLevelOps';
import { autoFurnishRoomOp } from '$lib/utils/autoFurnish';
import { searchBrandCatalog } from '$lib/utils/brandCatalog';
import { auditProjectPlan } from '$lib/utils/planAudit';
import { resolveSelectedLineTarget } from '$lib/utils/laserApply';
import { laserState, selectedAuxiliaryLine } from '$lib/stores/laserMeter';
import { projectSettings } from '$lib/stores/settings';
import { recordMcpCall, setMcpBridgeConnection } from '$lib/stores/mcpBridge';
import { readProject } from '$lib/utils/projectValidation';
import { tabConnectsToBridge } from '$lib/utils/agentBridgeAccess';

export interface AgentRequest { requestId: string; kind: string; args: Record<string, any> }

/**
 * How long an edit waits for the user's gesture (a drag) to finish before it is refused. Below the server's 15 s
 * relay timeout, so the agent hears "retry" instead of a timeout for an edit that would then land anyway.
 */
export const GESTURE_WAIT_MS = 10_000;

/** The open project, if it is still `id`: an edit that waited for a gesture must not reach another project. */
function stillOpen(id: string): Project {
  const project = get(currentProject);
  if (project?.id !== id) throw new Error(`The editor opened another project while this edit waited; "${id}" was not changed.`);
  return project;
}

/**
 * Answer one agent request against this tab's open project. Edits wait for an open undo group (a drag) to close
 * (afterUndoGroup), so each is its own Undo step computed from what the gesture left; opening another project goes
 * through openProject(), which saves the current plan first.
 */
export async function answerAgentRequest(req: Pick<AgentRequest, 'kind' | 'args'>): Promise<unknown> {
  const project = get(currentProject);
  if (!project) throw new Error('No project is open in this tab.');
  if (req.args.projectId && req.args.projectId !== project.id) throw new Error(`This tab has "${project.id}" open, not "${req.args.projectId}".`);
  switch (req.kind) {
    case 'status': return { projectId: project.id, name: project.name, saveState: get(saveState) };
    case 'summary': return summarizeProject(project);
    case 'get': return leanProject(project);
    case 'list': return listElements(project, req.args);
    case 'getSelection': {
      const settings = get(projectSettings);
      const floor = project.floors.find(f => f.id === project.activeFloorId) ?? null;
      const elId = get(selectedElementId);
      const aux = get(selectedAuxiliaryLine);
      const laser = get(laserState);
      return {
        projectId: project.id,
        activeFloorId: project.activeFloorId,
        selectedElementId: elId,
        selectedElementIds: [...get(selectedElementIds)],
        selectedRoomId: get(selectedRoomId),
        selectedAuxiliaryLine: aux,
        selectedLineTarget: resolveSelectedLineTarget(floor, elId, aux, settings.wallMeasureMode),
        units: settings.units,
        wallMeasureMode: settings.wallMeasureMode,
        laser: { mode: laser.mode, status: laser.status, deviceName: laser.deviceName, lastReading: laser.lastReading },
      };
    }
    case 'select': {
      const switchFloor = req.args.switchFloor !== false;
      if (Array.isArray(req.args.ids)) {
        const ids = req.args.ids.map(String);
        const missing = ids.filter(id => !findElement(project, id));
        if (missing.length) throw new Error(`No elements found for ids: ${missing.join(', ')}.`);
        selectedAuxiliaryLine.set(null);
        selectedRoomId.set(null);
        selectedElementIds.set(new Set(ids.length > 1 ? ids : []));
        selectedElementId.set(ids.length === 1 ? ids[0] : null);
        return { selectedElementIds: ids, selectedElementId: ids.length === 1 ? ids[0] : null };
      }
      if (typeof req.args.roomId === 'string' && req.args.roomId) {
        const found = findElement(project, req.args.roomId);
        if (!found || found.collection !== 'rooms') throw new Error(`No room found with id "${req.args.roomId}".`);
        if (switchFloor && found.floor.id !== project.activeFloorId) setActiveFloor(found.floor.id);
        selectedAuxiliaryLine.set(null);
        selectedElementIds.set(new Set());
        selectedElementId.set(null);
        selectedRoomId.set(req.args.roomId);
        return { selectedRoomId: req.args.roomId, floorId: found.floor.id };
      }
      if (req.args.id === null || req.args.id === undefined || req.args.id === '') {
        selectedAuxiliaryLine.set(null);
        selectedElementIds.set(new Set());
        selectedRoomId.set(null);
        selectedElementId.set(null);
        return { cleared: true };
      }
      const targetId = String(req.args.id);
      const found = findElement(project, targetId);
      if (!found) throw new Error(`No element found with id "${targetId}".`);
      if (switchFloor && found.floor.id !== project.activeFloorId) setActiveFloor(found.floor.id);
      selectedElementIds.set(new Set());
      selectedRoomId.set(null);
      if (found.collection === 'rooms') {
        selectedAuxiliaryLine.set(null);
        selectedElementId.set(null);
        selectedRoomId.set(targetId);
        return { selectedRoomId: targetId, floorId: found.floor.id, collection: found.collection };
      }
      if (found.collection === 'measurements' || found.collection === 'annotations') {
        selectedElementId.set(null);
        selectedAuxiliaryLine.set({ kind: found.collection === 'measurements' ? 'measurement' : 'annotation', id: targetId });
        return { selectedAuxiliaryLine: { kind: found.collection === 'measurements' ? 'measurement' : 'annotation', id: targetId }, floorId: found.floor.id, collection: found.collection };
      }
      selectedAuxiliaryLine.set(null);
      selectedElementId.set(targetId);
      return { selectedElementId: targetId, floorId: found.floor.id, collection: found.collection };
    }
    case 'resizeWall': {
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'MCP resized line';
      return afterUndoGroup(() => {
        const current = stillOpen(project.id);
        const settings = get(projectSettings);
        const floor = current.floors.find(f => f.id === current.activeFloorId) ?? null;
        const explicitId = typeof req.args.wallId === 'string' && req.args.wallId.trim() ? req.args.wallId.trim() : null;
        const targetId = explicitId ?? resolveSelectedLineTarget(floor, get(selectedElementId), get(selectedAuxiliaryLine), settings.wallMeasureMode)?.id ?? null;
        if (!targetId) throw new Error('No wallId provided and no wall, measurement, or dimension line is selected.');
        const mode = req.args.mode === 'centerline' || req.args.mode === 'edge' ? req.args.mode : settings.wallMeasureMode;
        const result = resizeWallOp(current, {
          wallId: targetId,
          lengthCm: Number(req.args.lengthCm),
          fixed: req.args.fixed === 'end' ? 'end' : 'start',
          mode,
        });
        const applied = applyExternalProject(result.project, description);
        const { project: _ignored, ...rest } = result;
        return { applied, ...rest };
      }, GESTURE_WAIT_MS);
    }
    case 'createRoom': {
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'MCP created room';
      return afterUndoGroup(() => {
        const result = createRoomOp(stillOpen(project.id), req.args as Parameters<typeof createRoomOp>[1]);
        const applied = applyExternalProject(result.project, description);
        const { project: _ignored, ...rest } = result;
        return { applied, ...rest };
      }, GESTURE_WAIT_MS);
    }
    case 'addOpening': {
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'MCP added opening';
      return afterUndoGroup(() => {
        const result = addOpeningOp(stillOpen(project.id), req.args as Parameters<typeof addOpeningOp>[1]);
        const applied = applyExternalProject(result.project, description);
        const { project: _ignored, ...rest } = result;
        return { applied, ...rest };
      }, GESTURE_WAIT_MS);
    }
    case 'quantities': {
      const settings = get(projectSettings);
      const mode = req.args.mode === 'centerline' || req.args.mode === 'edge' ? req.args.mode : settings.wallMeasureMode;
      return computeAreasAndQuantities(project, {
        floorId: typeof req.args.floorId === 'string' ? req.args.floorId : undefined,
        mode,
      });
    }
    case 'searchCatalog':
      return searchCatalogOp(req.args as Parameters<typeof searchCatalogOp>[0]);
    case 'searchBrandCatalog':
      return searchBrandCatalog(req.args as Parameters<typeof searchBrandCatalog>[0]);
    case 'placeFurniture': {
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'MCP placed furniture';
      return afterUndoGroup(() => {
        const result = placeFurnitureOp(stillOpen(project.id), req.args as Parameters<typeof placeFurnitureOp>[1]);
        const applied = applyExternalProject(result.project, description);
        const { project: _ignored, ...rest } = result;
        return { applied, ...rest };
      }, GESTURE_WAIT_MS);
    }
    case 'autoFurnish': {
      if (req.args.previewOnly === true) {
        return autoFurnishRoomOp(project, req.args as Parameters<typeof autoFurnishRoomOp>[1]);
      }
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'Auto-furnished room';
      return afterUndoGroup(() => {
        const result = autoFurnishRoomOp(stillOpen(project.id), req.args as Parameters<typeof autoFurnishRoomOp>[1]);
        if (!result.applied) return result;
        const applied = applyExternalProject(result.project, description);
        const { project: _ignored, ...rest } = result;
        return { ...rest, applied };
      }, GESTURE_WAIT_MS);
    }
    case 'auditPlan':
      return auditProjectPlan(project, { floorId: typeof req.args.floorId === 'string' ? req.args.floorId : undefined });
    case 'getLaserState': {
      const l = get(laserState);
      return {
        mode: l.mode,
        status: l.status,
        deviceName: l.deviceName,
        selectedProfile: l.selectedProfile,
        detectedProfile: l.detectedProfile,
        autoApply: l.autoApply,
        autoAdvance: l.autoAdvance,
        horizontalProjection: l.horizontalProjection,
        targetField: l.targetField,
        lastReading: l.lastReading,
        history: l.history,
      };
    }
    case 'captureView': {
      if (typeof document === 'undefined') throw new Error('Canvas capture requires a browser tab.');
      const canvas3d = document.querySelector<HTMLCanvasElement>('canvas[data-plan3d-canvas="true"]');
      const canvas2d = document.querySelector<HTMLCanvasElement>('canvas:not([data-plan3d-canvas="true"])');
      const sourceCanvas = canvas3d && canvas3d.width > 10 && canvas3d.height > 10 ? canvas3d : canvas2d;
      if (!sourceCanvas || sourceCanvas.width <= 10 || sourceCanvas.height <= 10) {
        throw new Error('No rendered 2D or 3D editor canvas is currently visible.');
      }
      const is3D = sourceCanvas === canvas3d;
      const maxWidth = Math.min(Math.max(320, Math.floor(Number(req.args.maxWidth) || 1280)), 2560);
      const scale = sourceCanvas.width > maxWidth ? maxWidth / sourceCanvas.width : 1;
      const width = Math.max(1, Math.round(sourceCanvas.width * scale));
      const height = Math.max(1, Math.round(sourceCanvas.height * scale));
      const mimeType = req.args.format === 'jpeg' ? 'image/jpeg' : 'image/png';
      let target: HTMLCanvasElement = sourceCanvas;
      if (scale < 1) {
        const off = document.createElement('canvas');
        off.width = width;
        off.height = height;
        const ctx = off.getContext('2d');
        if (!ctx) throw new Error('Could not create offscreen canvas for capture.');
        ctx.drawImage(sourceCanvas, 0, 0, width, height);
        target = off;
      }
      const dataUrl = target.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.85 : undefined);
      const data = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      return {
        __mcpImage: {
          data,
          mimeType,
          meta: { projectId: project.id, viewMode: is3D ? '3d' : '2d', width, height },
        },
      };
    }
    case 'apply': {
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'Agent edit';
      return afterUndoGroup(() => {
        const { project: next, changed } = applyAgentOps(stillOpen(project.id), req.args.ops);
        return { applied: applyExternalProject(next, description), changed };
      }, GESTURE_WAIT_MS);
    }
    case 'library': return localStore.list();
    case 'delete': {
      const ids: string[] = (req.args.ids ?? []).map(String);
      if (ids.includes(project.id)) throw new Error(`"${project.id}" is open in this tab; it can't be deleted here.`);
      const known = new Set((await localStore.list()).map(p => p.id));
      const missing = ids.filter(id => !known.has(id));
      if (missing.length) throw new Error(`Not in the library: ${missing.join(', ')}. Nothing was deleted.`);
      for (const id of ids) await localStore.delete(id);
      return { deleted: ids };
    }
    case 'replace': {
      const next = readProject(req.args.project);
      const description = typeof req.args.description === 'string' ? req.args.description.slice(0, 80) : 'Agent replaced project';
      if (next.id === project.id) {
        return afterUndoGroup(() => {
          stillOpen(project.id);
          return { applied: applyExternalProject(next, description), projectId: next.id };
        }, GESTURE_WAIT_MS);
      }
      if (!req.args.open) throw new Error(`The project id "${next.id}" differs from the open "${project.id}"; pass open=true to open it instead.`);
      // The editor's own open path: save the current plan first (refuse if that fails), import an id the library
      // already holds as a copy, and give way to an open the user started meanwhile.
      await afterUndoGroup(() => stillOpen(project.id), GESTURE_WAIT_MS);
      const opened = await openProject(() => req.args.project);
      if (!opened) throw new Error('Another project was opened in the editor first; nothing was opened.');
      return { opened: opened.id, ...(opened.id !== next.id ? { copyOf: next.id } : {}) };
    }
    default: throw new Error(`Unknown request "${req.kind}".`);
  }
}

/**
 * Tab side of the local agent bridge (docs/agent-bridge.md). In `npm run dev` the editor connects to the dev server,
 * answers agent requests against the open project — reads, and edits applied as one Undo step each — and reports
 * completed saves (mirrored to a folder when the server has OPENPLAN3D_MIRROR_DIR). Inactive in production builds,
 * unless the server's owner turned on LAN mode (`lanMode`: the value of PUBLIC_AGENT_BRIDGE_LAN, "1" is on).
 */
const KIND_TO_TOOL: Record<string, string> = {
  status: 'status',
  summary: 'get_project',
  get: 'get_project',
  list: 'list_elements',
  apply: 'edit_project',
  replace: 'replace_project',
  library: 'list_library',
  delete: 'delete_projects',
  getSelection: 'get_selection',
  select: 'select_element',
  resizeWall: 'resize_wall',
  createRoom: 'create_room',
  addOpening: 'add_opening',
  quantities: 'get_areas_and_quantities',
  searchCatalog: 'search_catalog',
  searchBrandCatalog: 'search_brand_catalog',
  placeFurniture: 'place_furniture',
  autoFurnish: 'auto_furnish_room',
  auditPlan: 'audit_plan',
  captureView: 'capture_view',
  getLaserState: 'get_laser_state',
};

export function startAgentBridge(lanMode?: string): () => void {
  const enabled = tabConnectsToBridge(dev, lanMode);
  if (!enabled || typeof window === 'undefined' || typeof EventSource === 'undefined') {
    if (typeof window !== 'undefined') setMcpBridgeConnection({ enabled: false, connected: false, lanMode: lanMode === '1', endpointUrl: `${window.location.origin}${resolve('/agent-bridge/mcp')}` });
    return () => {};
  }
  const endpointUrl = `${window.location.origin}${resolve('/agent-bridge/mcp')}`;
  setMcpBridgeConnection({ enabled: true, connected: false, lanMode: lanMode === '1', endpointUrl });
  const tab = (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
  const post = (path: 'reply' | 'saved', body: unknown) =>
    fetch(resolve(`/agent-bridge/${path}`), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
  let source: EventSource | null = null;
  let lastProjectId: string | null | undefined;
  const hello = () => post('reply', { tab, hello: true, projectId: get(currentProject)?.id ?? null });

  async function handle(req: AgentRequest) {
    const tool = KIND_TO_TOOL[req.kind] ?? req.kind;
    try {
      const result = await answerAgentRequest(req);
      recordMcpCall(tool, true);
      await post('reply', { tab, requestId: req.requestId, ok: true, result });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      recordMcpCall(tool, false, message.slice(0, 120));
      await post('reply', { tab, requestId: req.requestId, ok: false, error: message });
    }
  }

  source = new EventSource(resolve(`/agent-bridge/events?tab=${tab}&project=${encodeURIComponent(get(currentProject)?.id ?? '')}`));
  source.onopen = () => setMcpBridgeConnection({ connected: true });
  source.addEventListener('request', (event) => void handle(JSON.parse((event as MessageEvent).data)));
  // the project's mirrored file was edited on disk (by a tool or an agent): take it over as one Undo step
  source.addEventListener('external', (event) => {
    const { project } = JSON.parse((event as MessageEvent).data);
    afterUndoGroup(() => {
      if (get(currentProject)?.id === project?.id) applyExternalProject(readProject(project), 'Edited on disk');
    }).catch(error => console.warn('[agent bridge] could not apply the project edited on disk:', error));
  });
  // A server without the bridge (production, remote clients) answers 404: the browser closes the stream; stay quiet.
  source.onerror = () => {
    if (source?.readyState === EventSource.CLOSED) {
      source = null;
      setMcpBridgeConnection({ connected: false });
    }
  };

  // Reconcile with the server's mirror whenever this tab opens a project: pick up edits agents made while no editor
  // was open (one Undo step), or report our newer copy.
  const sync = async () => {
    const p = get(currentProject);
    if (!p) return;
    const res = await fetch(resolve('/agent-bridge/sync'), { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tab, projectId: p.id, updatedAt: new Date(p.updatedAt).toISOString() }) }).catch(() => null);
    if (!res?.ok) return;
    const answer = await res.json().catch(() => ({}));
    if (answer.pull) {
      afterUndoGroup(() => {
        if (get(currentProject)?.id === p.id) applyExternalProject(readProject(answer.pull), 'Changes made while the editor was closed');
      }).catch(error => console.warn('[agent bridge] could not apply the newer mirrored project:', error));
    } else if (answer.push) void post('saved', { tab, project: get(currentProject) });
  };
  const stopProject = currentProject.subscribe((p) => {
    if ((p?.id ?? null) !== lastProjectId) { lastProjectId = p?.id ?? null; void hello(); void sync(); }
  });
  let previous = get(saveState);
  const stopSave = saveState.subscribe((state) => {
    if (state === 'saved' && previous !== 'saved' && source) {
      const p = get(currentProject);
      if (p) void post('saved', { tab, project: p });
    }
    previous = state;
  });
  const onFocus = () => void hello();
  window.addEventListener('focus', onFocus);
  return () => {
    source?.close();
    setMcpBridgeConnection({ connected: false });
    stopProject();
    stopSave();
    window.removeEventListener('focus', onFocus);
  };
}
