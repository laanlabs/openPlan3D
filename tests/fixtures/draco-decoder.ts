import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dracoWorkerMain } from '$lib/utils/localGLBDracoWorker';
import type { DracoGeometry, DracoRequest } from '$lib/utils/localGLBDraco';

/** The app's real worker body driving three's Draco decoder, without a Worker: the script (non-WebAssembly)
 * build by default, or the WebAssembly build the browser normally uses. */
export function dracoDecoder(kind: 'script' | 'wasm' = 'script') {
  const folder = 'node_modules/three/examples/jsm/libs/draco/gltf';
  const script = readFileSync(`${folder}/${kind === 'wasm' ? 'draco_wasm_wrapper' : 'draco_decoder'}.js`, 'utf8');
  const replies: ((message: { geometry?: DracoGeometry; error?: string; loaded?: boolean }) => void)[] = [];
  const scope = { onmessage: undefined as unknown as (event: { data: unknown }) => void, postMessage: (message: any) => replies.shift()!(message) };
  new Function('self', 'require', '__dirname', `${script}\n(${dracoWorkerMain.toString()})();`)(scope, createRequire(import.meta.url), folder);
  scope.onmessage({ data: kind === 'wasm' ? { wasmBinary: readFileSync(`${folder}/draco_decoder.wasm`).buffer } : {} });
  return (request: DracoRequest) => new Promise<DracoGeometry>((resolve, reject) => {
    replies.push(message => message.geometry ? resolve(message.geometry) : reject(Object.assign(new Error(message.error), { loaded: message.loaded })));
    scope.onmessage({ data: { request } });
  });
}
