// three ships Google's Draco decoder next to its loaders. Vite copies these three files into the build as
// hashed assets (and serves them from node_modules in dev), so they come from our own origin, always match
// the installed three version, and are fetched only when a model that needs them is opened.
// A Content-Security-Policy, if one is ever added, has to allow this: script-src 'wasm-unsafe-eval' and
// worker-src blob:.
import wasmWrapperUrl from 'three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url';
import wasmUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url';
import scriptDecoderUrl from 'three/examples/jsm/libs/draco/gltf/draco_decoder.js?url';
import type { DracoGeometry, DracoRequest } from '$lib/utils/localGLBDraco';
import { dracoWorkerMain } from '$lib/utils/localGLBDracoWorker';

const DECODE_TIMEOUT_MS = 60_000, IDLE_MS = 30_000;
const canceled = () => new DOMException('Model import was canceled.', 'AbortError');
const unavailable = () => new Error('The decoder for Draco-compressed models could not be loaded. Check your connection and try again.');
type Library = { workerUrl: string; wasmBinary?: ArrayBuffer };
let library: Promise<Library> | undefined, worker: Worker | undefined, idle: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();

async function loadLibrary(): Promise<Library> {
  const get = async (url: string) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status}`);
    return response;
  };
  // Without WebAssembly (iOS Lockdown Mode, some managed browsers) the same decoder runs as plain script, slower.
  const wasm = typeof WebAssembly === 'object';
  const [script, wasmBinary] = await Promise.all([
    get(wasm ? wasmWrapperUrl : scriptDecoderUrl).then(response => response.text()),
    wasm ? get(wasmUrl).then(response => response.arrayBuffer()) : undefined,
  ]);
  const workerUrl = URL.createObjectURL(new Blob([script, `\n(${dracoWorkerMain.toString()})();`], { type: 'text/javascript' }));
  return { workerUrl, wasmBinary };
}
function stop() {
  clearTimeout(idle);
  worker?.terminate(); worker = undefined;
}

async function run(request: DracoRequest, signal?: AbortSignal): Promise<DracoGeometry> {
  if (signal?.aborted) throw canceled();
  let loaded: Library;
  try { loaded = await (library ??= loadLibrary()); }
  catch { library = undefined; throw unavailable(); }
  if (signal?.aborted) throw canceled();
  clearTimeout(idle);
  if (!worker) {
    try {
      worker = new Worker(loaded.workerUrl);
      worker.postMessage({ wasmBinary: loaded.wasmBinary });
    } catch { stop(); throw unavailable(); }
  }
  const active = worker;
  return new Promise<DracoGeometry>((resolve, reject) => {
    // A decode cannot be interrupted: stopping means ending the worker. The next model starts a new one.
    const finish = (keep: boolean, settle: () => void) => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      active.onmessage = active.onerror = null;
      if (keep) idle = setTimeout(stop, IDLE_MS); else stop();
      settle();
    };
    const abort = () => finish(false, () => reject(canceled()));
    const timer = setTimeout(() => finish(false, () => reject(new Error('Decoding the Draco-compressed model timed out.'))), DECODE_TIMEOUT_MS);
    signal?.addEventListener('abort', abort, { once: true });
    active.onmessage = ({ data }) => {
      if (data.geometry) finish(true, () => resolve(data.geometry));
      // A decoder that failed part-way (it may have run out of memory) is not reused.
      else if (data.loaded) finish(false, () => reject(new Error('Invalid GLB compression: The Draco data could not be decoded.')));
      else finish(false, () => reject(unavailable()));
    };
    active.onerror = event => { event.preventDefault(); finish(false, () => reject(unavailable())); };
    active.postMessage({ request }, [request.data.buffer as ArrayBuffer]);
  });
}

/** Decode one compressed primitive in a worker. Requests run one at a time; the worker is kept for the next
 * primitive or model and released after half a minute without work. Cancelling or timing out ends the worker. */
export function decodeDraco(request: DracoRequest, signal?: AbortSignal): Promise<DracoGeometry> {
  const task = queue.then(() => run(request, signal));
  queue = task.catch(() => {});
  return task;
}
