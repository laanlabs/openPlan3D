import { get } from 'svelte/store';
import type { Project } from '$lib/models/types';
import { loadLocale, locale, translate } from '$lib/i18n';
import { afterUndoGroup, currentProject, GestureInProgressError, loadProject } from '$lib/stores/project';
import { autoSave, saveConflict, saveError, saveState } from '$lib/stores/saveStatus';
import { projectSettings } from '$lib/stores/settings';
import { themePreference } from '$lib/stores/theme';
import { deleteAllSnapshots, saveSnapshot } from '$lib/stores/versionHistory';
import { localStore } from '$lib/services/datastore';
import { roomPlanImportName } from '$lib/utils/defaultNames';
import { interchangeProjectName } from '$lib/utils/interchange';
import { readProject } from '$lib/utils/projectValidation';
import { createProjectFromRoomPlan, isRoomPlanJson, validateRoomPlan } from '$lib/utils/roomplanImport';
import { randomUUID } from '$lib/utils/contentHash';
import { acceptsSender, errorMessage, loadedMessage, planMessage, readHostMessage, readyMessage, type EditorMessage, type EmbedErrorCode, type LoadRequest } from './messages';
import { createOutbox, planContent } from './outbox';
import { addressedImage } from './planImages';
import { embedOrigins, isEmbedded, onEmbedDone, updateEmbedUi } from './session';
import { claimEmbedSlot } from './storage';

/** How long a `load` waits for a drag to finish before it is refused with `busy`. */
export const BUSY_WAIT_MS = 250;

class Refused extends Error {
  constructor(public code: EmbedErrorCode, reason: string) { super(reason); }
}

/**
 * The embedded editor's side of the message format (docs/embedding-v1.md). Started by the editor page when
 * embed mode is on; `onFirstPlan` runs when the first plan from the host is on screen. Returns the stop function.
 */
export function startEmbedController(onFirstPlan: () => void): () => void {
  if (!isEmbedded() || typeof window === 'undefined' || window.parent === window) return () => {};
  const parent = window.parent;
  const allowed = embedOrigins();
  let pinned: string | null = null;       // the origin of the first accepted load; everything later goes there
  let storageId: string | null = null;    // the project id the open plan is saved under in this browser
  let hostId: string | undefined;         // the host's `id` for it
  let hostProjectId = '';                 // the `id` inside the host's project file, given back unchanged
  let updatedAt: unknown = null;
  let shown = false;
  const loadedSlots = new Set<string>();  // slots that received a plan during this visit
  let queue: Promise<void> = Promise.resolve();

  /** Never `*`: only to an origin from the allowed list. The browser drops it if the parent is another origin. */
  const post = (message: EditorMessage, origin: string) => {
    if (!allowed.includes(origin)) return;
    try { parent.postMessage(message, origin); } catch (error) { console.warn('[embed] could not post to the host:', error); }
  };
  const refuse = (origin: string, code: EmbedErrorCode, reason: string, requestId?: string) => {
    // The reason stays in this frame's console; the host gets the code.
    console.warn(`[embed] refused a message from the host (${code}): ${reason}`);
    post(errorMessage(code, requestId), origin);
  };

  const outbox = createOutbox({
    send(kind, revision, content) {
      if (!pinned) return;
      // The same data File → Download JSON writes; the id inside is the one the host's file had.
      const project = { ...JSON.parse(content), id: hostProjectId, updatedAt };
      post(planMessage(kind, hostId, revision, project), pinned);
    },
  });
  let replacing = false;                  // a load for the plan on screen is in progress: nothing is reported for it
  let lockedName: string | null = null;   // the name the host gave; the user cannot change it
  let finishing = false;                  // Done is saving: its `done` carries the plan, no `changed` beside it
  const report = (kind: 'saved' | 'done') => {
    const project = get(currentProject);
    if (!project || project.id !== storageId || ((finishing || replacing) && kind === 'saved')) return;
    updatedAt = JSON.parse(JSON.stringify(project.updatedAt ?? null));
    outbox[kind](planContent(project));
  };

  let previous = get(saveState);
  const stopSaveWatch = saveState.subscribe((state) => {
    const before = previous;
    previous = state;
    if (state === 'saved' && before !== 'saved') report('saved');
    // Browser storage that is blocked or full (a third-party frame in a strict browser) must not cut the host
    // off: the host holds the real copy. A save refused because another tab changed the plan sends nothing.
    else if (state === 'unsaved' && before === 'saving') queueMicrotask(() => {
      if (get(saveError) && !get(saveConflict) && get(saveState) === 'unsaved') report('saved');
    });
  });

  // A version restored from Version History carries the name it was saved with. While the host's name is
  // locked, the host's name stays.
  const stopNameWatch = currentProject.subscribe((project) => {
    if (lockedName !== null && project && project.id === storageId && project.name !== lockedName) {
      currentProject.set({ ...project, name: lockedName });
    }
  });

  onEmbedDone(async () => {
    const project = get(currentProject);
    if (!project || project.id !== storageId) return;
    // Done reports the plan on screen; it is saved first, and still reported if the browser cannot save it.
    finishing = true;
    try { if (get(saveState) !== 'saved') await autoSave(); }
    finally { finishing = false; }
    report('done');
  });

  async function waitForGesture() {
    try { await afterUndoGroup(() => {}, BUSY_WAIT_MS); }
    catch (error) {
      if (error instanceof GestureInProgressError) throw new Refused('busy', 'the user is in the middle of a drag');
      throw error;
    }
  }

  function readPlan(request: LoadRequest): Project {
    try {
      if (request.plan !== undefined) {
        if (!isRoomPlanJson(request.plan)) throw new Error('plan is not in the handoff format');
        validateRoomPlan(request.plan);
        return createProjectFromRoomPlan(request.plan, request.name ?? interchangeProjectName(request.plan, roomPlanImportName()));
      }
      const project = readProject(request.project);
      const address = addressedImage(project);
      if (address) throw new Error(`${address} must be an image as a data: URL; the editor loads no address for a host`);
      return project;
    } catch (error) {
      throw new Refused('invalid-project', error instanceof Error ? error.message : 'the plan could not be read');
    }
  }

  async function load(request: LoadRequest, origin: string) {
    await waitForGesture();
    // Validate first: a plan that fails changes nothing.
    const candidate = readPlan(request);
    const fileId = request.project !== undefined ? candidate.id : null;
    if (request.name !== undefined) candidate.name = request.name;

    // Everything from here to the swap only reads, or saves the user's own work: a load that is refused in the
    // end (the user began a drag meanwhile) has applied none of its fields. The language is fetched, not shown.
    const language = request.settings.language;
    if (language) await Promise.race([loadLocale(language).catch(() => {}), new Promise(resolve => setTimeout(resolve, 3000))]);

    // The slot decides the project id. Without browser storage the plan still opens, under an id for this visit
    // that the store refuses to save (an embedded editor writes registered ids only).
    const slot = `${origin}#${request.id ?? ''}`;
    let id: string, storage = true;
    try { id = await claimEmbedSlot(origin, request.id); }
    catch (error) {
      console.warn('[embed] browser storage is not available; the plan is kept by the host only:', error);
      id = randomUUID(); storage = false;
    }
    const before = get(currentProject);
    const sameSlot = !!before && before.id === storageId && id === storageId;
    // The host is replacing this very plan: it must not get the outgoing one back as a `changed` between its
    // `load` and our `loaded`, and store it over what it just sent. The edits are kept as a version below.
    if (sameSlot) { replacing = true; outbox.pause(); }
    try {
      // What the user drew in the plan this one replaces is saved first.
      let unsaved: Project | null = null;
      if (before && get(saveState) !== 'saved' && !(await autoSave() && get(saveState) === 'saved') && before.id === storageId) unsaved = before;

      let stored: Project | null = null;
      if (storage) {
        try {
          try { stored = await localStore.load(id); }
          catch (error) {
            console.warn('[embed] the copy of this plan in the browser could not be read and was set aside:', error);
            id = await claimEmbedSlot(origin, request.id, true);
            await localStore.load(id);
          }
        } catch (error) {
          console.warn('[embed] browser storage is not available; the plan is kept by the host only:', error);
          id = randomUUID(); storage = false;
        }
      }
      candidate.id = id;
      const content = planContent(candidate);

      // A different plan is taking over: the host still gets the last state of the one that leaves.
      if (before && before.id === storageId && id !== storageId) outbox.flush();

      try {
        await afterUndoGroup(() => {
          pinned ??= origin;
          storageId = id;
          hostId = request.id;
          hostProjectId = fileId ?? id;
          lockedName = request.name ?? null;
          replacing = false;
          outbox.reset(content);
          loadProject(candidate);
        }, BUSY_WAIT_MS);
      } catch (error) {
        if (error instanceof GestureInProgressError) throw new Refused('busy', 'the user is in the middle of a drag');
        throw error;
      }

      // Accepted. Only now do the other fields of the message apply.
      updateEmbedUi({ waiting: false, nameLocked: request.name !== undefined, showDone: request.done });
      if (language) void locale.set(language); // shown at once when the fetch above finished
      if (request.settings.theme) themePreference.set(request.settings.theme);
      if (request.settings.wallMeasure) {
        const wallMeasureMode = request.settings.wallMeasure;
        projectSettings.update(settings => ({ ...settings, wallMeasureMode }));
      }
      if (storage) {
        const label = translate(get(locale), 'embed.beforeLoad');
        const firstOfVisit = !loadedSlots.has(slot);
        if (request.id === undefined && firstOfVisit) {
          // One slot per origin for plans without an id: the next plan replaces it, history included.
          await deleteAllSnapshots(id).catch(() => {});
        } else {
          // The host's plan wins; what the browser held is kept as a version, so nothing the user drew is lost.
          if (stored && planContent(stored) !== content) await saveSnapshot(stored, label, true);
          // What could not be saved over the browser's copy (another tab changed it) is kept the same way.
          if (unsaved && planContent({ ...unsaved, id }) !== content) await saveSnapshot(unsaved, label, true);
        }
      }
      loadedSlots.add(slot);
      // The load counted as opening the plan (localStore.load above), so this save raises no conflict.
      await autoSave();
      if (!shown) { shown = true; onFirstPlan(); }
      post(loadedMessage(request.requestId, request.id), origin);
    } finally {
      if (replacing) {
        // Refused after all: the plan on screen stays, and the host hears about it as before.
        replacing = false;
        outbox.resume();
        if (get(saveState) === 'saved') report('saved');
      }
    }
  }

  const onMessage = (event: MessageEvent) => {
    if (!acceptsSender(event, parent, allowed, pinned)) return;
    const origin = event.origin;
    const message = readHostMessage(event.data);
    if (message.kind === 'ignore') return;
    if (message.kind === 'error') { refuse(origin, message.code, message.reason, message.requestId); return; }
    const request = message.load;
    // One load at a time, in the order they arrived.
    queue = queue.then(() => load(request, origin)).catch((error) => {
      if (error instanceof Refused) refuse(origin, error.code, error.message, request.requestId);
      else {
        console.error('[embed] could not load the plan from the host:', error);
        post(errorMessage('internal', request.requestId), origin);
      }
    });
  };
  window.addEventListener('message', onMessage);
  // Once to each allowed origin; only a parent with that origin receives it.
  for (const origin of allowed) post(readyMessage(), origin);

  return () => {
    window.removeEventListener('message', onMessage);
    stopSaveWatch();
    stopNameWatch();
    onEmbedDone(null);
    outbox.stop();
  };
}
