import type { readLocalGLB } from './localGLB';
import { validateLocalGLBAccessors } from './localGLBAccessors';
import { DRACO_EXTENSION, dropLocalGLBExtension } from './localGLBExtensions';
import { validateLocalGLBResources } from './localGLBResources';
import { validateLocalGLBScene } from './localGLBScene';

type Container = ReturnType<typeof readLocalGLB>;
/** One attribute to read from a Draco mesh: its unique id there, and the accessor format to produce. */
export type DracoAttribute = { id: number; componentType: number; components: number };
/** One compressed primitive, with the sizes its accessors declare. `data` is a private copy. */
export type DracoRequest = { data: Uint8Array; vertices: number; indices: number; attributes: DracoAttribute[] };
/** Triangle indices and, in request order, tightly packed attribute values in each accessor's component type. */
export type DracoGeometry = { indices: Uint32Array; attributes: ArrayBufferView[] };
export type DracoDecode = (request: DracoRequest) => Promise<DracoGeometry>;

export const dracoArrays: Record<number, Int8ArrayConstructor | Uint8ArrayConstructor | Int16ArrayConstructor | Uint16ArrayConstructor | Uint32ArrayConstructor | Float32ArrayConstructor> = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array,
};
function fail(message: string): never { throw new Error(`Invalid GLB compression: ${message}`); }
const record = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const integer = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const align = (value: number) => Math.ceil(value / 4) * 4;

/** Turn KHR_draco_mesh_compression primitives into ordinary accessors, so that a compressed model then passes
 * through exactly the checks and repacking an uncompressed one does. Nothing here trusts the decoder: the
 * declared accessor sizes are bounded before it runs (the same budgets as any GLB), it must return exactly
 * those sizes, and the values it returns are validated afterwards like bytes read from a file.
 * The input is not changed.
 * https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_draco_mesh_compression */
export async function inflateLocalGLBDraco(container: Container, decode: DracoDecode): Promise<Container> {
  const layouts = validateLocalGLBAccessors(container);
  validateLocalGLBScene(container.document);
  const { ranges } = validateLocalGLBResources(container);
  const document = structuredClone(container.document), accessors: Record<string, any>[] = document.accessors;
  const decoded = new Map<string, DracoGeometry>(), filled = new Map<number, string>();
  const additions: { offset: number; bytes: Uint8Array }[] = [];
  let length = align(document.buffers?.[0]?.byteLength ?? 0);
  /** Store values as a new buffer view. Vertex rows that are not a multiple of four bytes are padded, as glTF
   * requires; index data stays tightly packed. */
  function store(accessor: number, values: ArrayBufferView, vertices?: number) {
    let bytes = new Uint8Array(values.buffer, values.byteOffset, values.byteLength), byteStride: number | undefined;
    const row = vertices ? bytes.length / vertices : 4;
    if (row % 4) {
      const packed = bytes; byteStride = align(row); bytes = new Uint8Array(vertices! * byteStride);
      for (let index = 0; index < vertices!; index++) bytes.set(packed.subarray(index * row, (index + 1) * row), index * byteStride);
    }
    const target = accessors[accessor];
    target.bufferView = document.bufferViews.length;
    delete target.byteOffset; delete target.sparse;
    document.bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length, ...(byteStride ? { byteStride } : {}) });
    additions.push({ offset: length, bytes }); length += align(bytes.length);
  }
  for (const mesh of document.meshes) for (const primitive of mesh.primitives) {
    const extension = primitive.extensions?.[DRACO_EXTENSION];
    if (extension === undefined) continue;
    const map = extension.attributes, names = record(map) ? Object.keys(map) : [];
    if (!integer(extension.bufferView) || extension.bufferView >= ranges.length || !names.includes('POSITION') || names.length > 32 ||
        names.some(name => !integer(map[name]) || !integer(primitive.attributes[name]) || primitive.attributes[name] >= accessors.length) ||
        new Set(names.map(name => map[name])).size !== names.length) fail('A Draco primitive has an invalid buffer view or attribute list.');
    const indexAccessor = accessors[primitive.indices];
    if ((primitive.mode ?? 4) !== 4 || !indexAccessor || indexAccessor.type !== 'SCALAR' || ![5121, 5123, 5125].includes(indexAccessor.componentType)) {
      fail('Draco primitives must be indexed triangle lists.');
    }
    const vertices: number = accessors[primitive.attributes.POSITION].count;
    const attributes = names.map((name): DracoAttribute => {
      const accessor = accessors[primitive.attributes[name]];
      if (accessor.count !== vertices || !['SCALAR', 'VEC2', 'VEC3', 'VEC4'].includes(accessor.type)) fail('A Draco attribute does not match its accessor.');
      return { id: map[name], componentType: accessor.componentType, components: layouts[primitive.attributes[name]].components };
    });
    const range = ranges[extension.bufferView], key = JSON.stringify([extension.bufferView, vertices, indexAccessor.count, attributes]);
    // Each accessor is filled from one place in one compressed mesh. A primitive repeated as it is shares its data.
    const targets: [accessor: number, from: string][] = [[primitive.indices, `${key}:indices`], ...names.map((name, slot): [number, string] => [primitive.attributes[name], `${key}:${slot}`])];
    const fresh = targets.filter(([accessor, from]) => {
      if (filled.has(accessor) && filled.get(accessor) !== from) fail('An accessor is shared by different Draco meshes.');
      const first = !filled.has(accessor); filled.set(accessor, from);
      return first;
    }).map(([accessor]) => accessor);
    let geometry = decoded.get(key);
    if (!geometry) {
      const data = container.binary!.slice(range.offset, range.offset + range.length);
      geometry = await decode({ data, vertices, indices: indexAccessor.count, attributes });
      if (!(geometry.indices instanceof Uint32Array) || geometry.indices.length !== indexAccessor.count || geometry.attributes.length !== attributes.length ||
          attributes.some(({ componentType, components }, slot) => !(geometry!.attributes[slot] instanceof dracoArrays[componentType]) ||
            (geometry!.attributes[slot] as Uint8Array).length !== vertices * components)) fail('Decoded Draco geometry does not match the sizes the file declares.');
      decoded.set(key, geometry);
    }
    // Indices arrive as 32-bit values; keep the accessor's own type, refusing values it cannot hold.
    const limit = Math.min(vertices - 1, indexAccessor.componentType === 5121 ? 0xff : indexAccessor.componentType === 5123 ? 0xffff : 0xffffffff);
    const indices = new dracoArrays[indexAccessor.componentType](indexAccessor.count);
    geometry.indices.forEach((value, position) => {
      if (value > limit) fail('Decoded Draco geometry does not match the sizes the file declares.');
      indices[position] = value;
    });
    if (fresh.includes(primitive.indices)) store(primitive.indices, indices);
    names.forEach((name, slot) => { if (fresh.includes(primitive.attributes[name])) store(primitive.attributes[name], geometry!.attributes[slot], vertices); });
    delete primitive.extensions[DRACO_EXTENSION];
    if (!Object.keys(primitive.extensions).length) delete primitive.extensions;
  }
  // GLTFLoader refuses a document that still declares the extension, even when no primitive uses it.
  dropLocalGLBExtension(document, DRACO_EXTENSION);
  if (!additions.length) return { document, binary: container.binary };
  const binary = new Uint8Array(length);
  binary.set(container.binary!.subarray(0, document.buffers[0].byteLength));
  for (const { offset, bytes } of additions) binary.set(bytes, offset);
  document.buffers[0].byteLength = length;
  return { document, binary };
}
