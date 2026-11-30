import type { DracoGeometry, DracoRequest } from './localGLBDraco';

/** Defined by three's Draco decoder script, which is placed in the same worker file before this code. */
declare const DracoDecoderModule: (config: Record<string, unknown>) => unknown;

/** The body of the Draco worker. It is turned into source text with toString() and appended to the decoder
 * script, so it must not refer to anything outside itself (no imports, no module-level helpers).
 * Messages in: { wasmBinary? } once, then one { request } at a time. Messages out: { geometry }, or
 * { error, loaded } where loaded tells a file that cannot be decoded from a decoder that did not start. */
export function dracoWorkerMain() {
  const scope = self as unknown as { onmessage: ((event: { data: any }) => void) | null; postMessage(message: unknown, transfer?: Transferable[]): void };
  let loading: Promise<{ draco: any }> | undefined;
  function decode(draco: any, request: DracoRequest): DracoGeometry {
    const types: Record<number, [any, any]> = {
      5120: [Int8Array, draco.DT_INT8], 5121: [Uint8Array, draco.DT_UINT8], 5122: [Int16Array, draco.DT_INT16],
      5123: [Uint16Array, draco.DT_UINT16], 5125: [Uint32Array, draco.DT_UINT32], 5126: [Float32Array, draco.DT_FLOAT32],
    };
    const decoder = new draco.Decoder(), mesh = new draco.Mesh();
    try {
      const data = new Int8Array(request.data.buffer, request.data.byteOffset, request.data.byteLength);
      if (decoder.GetEncodedGeometryType(data) !== draco.TRIANGULAR_MESH) throw new Error('Not a triangle mesh.');
      const status = decoder.DecodeArrayToMesh(data, data.byteLength, mesh);
      if (!status.ok() || mesh.ptr === 0) throw new Error(status.error_msg());
      // Compare with the accessor sizes before copying anything out of the decoder's memory.
      const points: number = mesh.num_points(), faces: number = mesh.num_faces();
      if (points !== request.vertices || faces * 3 !== request.indices) throw new Error('Unexpected vertex or index count.');
      const copy = (bytes: number, read: (pointer: number) => boolean, view: (pointer: number) => ArrayBufferView) => {
        const pointer = draco._malloc(bytes);
        try {
          if (!pointer || !read(pointer)) throw new Error('The decoder could not copy its result.');
          return view(pointer);
        } finally { draco._free(pointer); }
      };
      const indices = copy(faces * 12, pointer => decoder.GetTrianglesUInt32Array(mesh, faces * 12, pointer),
        pointer => new Uint32Array(draco.HEAPF32.buffer, pointer, faces * 3).slice()) as Uint32Array;
      const attributes = request.attributes.map(({ id, componentType, components }) => {
        const attribute = decoder.GetAttributeByUniqueId(mesh, id), [TypedArray, dataType] = types[componentType];
        if (!attribute || attribute.ptr === 0 || attribute.num_components() !== components) throw new Error('Unexpected attribute.');
        const bytes = points * components * TypedArray.BYTES_PER_ELEMENT;
        return copy(bytes, pointer => decoder.GetAttributeDataArrayForAllPoints(mesh, attribute, dataType, bytes, pointer),
          pointer => new TypedArray(draco.HEAPF32.buffer, pointer, points * components).slice());
      });
      return { indices, attributes };
    } finally { draco.destroy(mesh); draco.destroy(decoder); }
  }
  scope.onmessage = ({ data: message }) => {
    if (!message.request) {
      loading = new Promise((resolve, reject) => {
        try {
          // Resolve with a wrapper: older Emscripten modules are themselves thenable.
          DracoDecoderModule({ wasmBinary: message.wasmBinary, onModuleLoaded: (draco: unknown) => resolve({ draco }),
            onAbort: (reason: unknown) => reject(new Error(String(reason))) });
        } catch (error) { reject(error); }
      });
      loading.catch(() => {});
      return;
    }
    const report = (loaded: boolean) => (error: unknown) => scope.postMessage({ error: String((error as Error)?.message ?? error), loaded });
    (loading ?? Promise.reject(new Error('Not started.'))).then(({ draco }) => {
      try {
        const geometry = decode(draco, message.request);
        scope.postMessage({ geometry }, [geometry.indices.buffer, ...geometry.attributes.map(attribute => attribute.buffer)] as Transferable[]);
      } catch (error) { report(true)(error); }
    }, report(false));
  };
}
