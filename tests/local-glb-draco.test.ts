import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { readLocalGLB } from '$lib/utils/localGLB';
import { inflateLocalGLBDraco, type DracoGeometry, type DracoRequest } from '$lib/utils/localGLBDraco';
import { validateLocalGLBExtensions } from '$lib/utils/localGLBExtensions';
import { validateLocalGLBGeometry } from '$lib/utils/localGLBGeometry';
import { visitValidatedLocalGLBAccessor } from '$lib/utils/localGLBAccessors';
import { repackLocalGLBGeometry } from '$lib/utils/localGLBRepack';
import { dracoDecoder } from './fixtures/draco-decoder';

const fixture = new Uint8Array(readFileSync('tests/fixtures/local-model-draco-webp.glb'));
const DRACO = 'KHR_draco_mesh_compression';
type Container = ReturnType<typeof readLocalGLB>;
function values(container: Container, accessor: number) {
  const result: number[][] = [];
  visitValidatedLocalGLBAccessor(container, accessor, components => { result.push([...components]); });
  return result;
}

/** One triangle whose geometry exists only as (pretend) Draco bytes in buffer view 0. */
function compressed(change: (document: Record<string, any>) => void = () => {}): Container {
  const document: Record<string, any> = {
    asset: { version: '2.0' }, extensionsUsed: [DRACO], extensionsRequired: [DRACO],
    buffers: [{ byteLength: 8 }], bufferViews: [{ buffer: 0, byteLength: 5 }, { buffer: 0, byteOffset: 4, byteLength: 4 }],
    accessors: [{ componentType: 5123, type: 'SCALAR', count: 3 }, { componentType: 5126, type: 'VEC3', count: 3 }, { componentType: 5121, type: 'VEC3', count: 3, normalized: true }],
    meshes: [{ primitives: [{ attributes: { POSITION: 1, COLOR_0: 2 }, indices: 0, mode: 4,
      extensions: { [DRACO]: { bufferView: 0, attributes: { POSITION: 7, COLOR_0: 9 } } } }] }],
    nodes: [{ mesh: 0 }], scenes: [{ nodes: [0] }],
  };
  change(document);
  return { document, binary: Uint8Array.of(1, 2, 3, 4, 5, 0, 0, 0) };
}
const triangle = (): DracoGeometry => ({ indices: Uint32Array.of(0, 1, 2),
  attributes: [Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), Uint8Array.of(255, 0, 0, 0, 255, 0, 0, 0, 255)] });

it('decodes the fixture into ordinary accessors that pass every geometry check, identically with either decoder build', async () => {
  const results: Container[] = [];
  for (const kind of ['script', 'wasm'] as const) {
    const source = readLocalGLB(fixture.slice()), before = structuredClone(source.document), bytes = source.binary!.slice();
    const result = await inflateLocalGLBDraco(source, dracoDecoder(kind));
    expect(source.document).toEqual(before); expect(source.binary).toEqual(bytes);
    results.push(result);
  }
  const [result, other] = results;
  expect(other.document).toEqual(result.document); expect(other.binary).toEqual(result.binary);
  // Nothing of the extension is left, and every accessor now has stored values.
  expect(validateLocalGLBExtensions(result.document)).toMatchObject({ used: ['EXT_texture_webp'], present: ['EXT_texture_webp'] });
  expect(result.document.meshes[0].primitives.map((primitive: any) => primitive.extensions)).toEqual([undefined, undefined]);
  expect(result.document.accessors.every((accessor: any) => Number.isInteger(accessor.bufferView))).toBe(true);
  expect(result.document.buffers[0].byteLength).toBe(result.binary!.length);
  const primitives: { count: number; bounds: { min: number[]; max: number[] } }[] = validateLocalGLBGeometry(result).meshes[0];
  expect(primitives.map(primitive => primitive.count)).toEqual([384, 288]);
  const [seat, leg] = primitives.map(primitive => primitive.bounds);
  // The stool the generator describes, within Draco's default 14-bit position grid.
  for (const [actual, expected] of [[seat.min, [-0.2, 0.4, -0.2]], [seat.max, [0.2, 0.45, 0.2]], [leg.min, [-0.15, 0, -0.15]], [leg.max, [0.15, 0.4, 0.15]]]) {
    actual.forEach((value, axis) => expect(value).toBeCloseTo(expected[axis], 4));
  }
  const primitive = result.document.meshes[0].primitives[0];
  for (const [x, y, z] of values(result, primitive.attributes.POSITION)) {
    expect(Math.hypot(x, z)).toBeLessThan(0.2001); expect(y).toBeGreaterThan(0.3999); expect(y).toBeLessThan(0.4501);
  }
  for (const normal of values(result, primitive.attributes.NORMAL)) expect(Math.hypot(...normal)).toBeCloseTo(1, 2);
  for (const uv of values(result, primitive.attributes.TEXCOORD_0)) for (const value of uv) { expect(value).toBeGreaterThan(-0.001); expect(value).toBeLessThan(1.001); }
  // The usual repacking accepts it like any uncompressed model.
  expect(readLocalGLB(new Uint8Array(repackLocalGLBGeometry(result))).document.extensionsUsed).toEqual(['EXT_texture_webp']);
});

it('asks the decoder for exactly what the accessors declare and stores the result in their own formats', async () => {
  const decode = vi.fn(async (_request: DracoRequest) => triangle());
  const source = compressed(), result = await inflateLocalGLBDraco(source, decode);
  expect(decode).toHaveBeenCalledOnce();
  const request = decode.mock.calls[0][0];
  expect(request).toEqual({ data: Uint8Array.of(1, 2, 3, 4, 5), vertices: 3, indices: 3,
    attributes: [{ id: 7, componentType: 5126, components: 3 }, { id: 9, componentType: 5121, components: 3 }] });
  // A private copy: a worker may take it without detaching the model.
  expect(request.data.buffer).not.toBe(source.binary!.buffer);
  expect(result.document.extensionsUsed).toBeUndefined(); expect(result.document.extensionsRequired).toBeUndefined();
  expect(result.document.meshes[0].primitives[0]).toEqual({ attributes: { POSITION: 1, COLOR_0: 2 }, indices: 0, mode: 4 });
  // Three-byte colour rows are padded to four, as glTF requires of vertex data.
  expect(result.document.bufferViews.slice(2)).toEqual([
    { buffer: 0, byteOffset: 8, byteLength: 6 }, { buffer: 0, byteOffset: 16, byteLength: 36 }, { buffer: 0, byteOffset: 52, byteLength: 12, byteStride: 4 },
  ]);
  expect(values(result, 0)).toEqual([[0], [1], [2]]);
  expect(values(result, 1)).toEqual([[0, 0, 0], [1, 0, 0], [0, 1, 0]]);
  expect(values(result, 2)).toEqual([[255, 0, 0], [0, 255, 0], [0, 0, 255]]);
  expect(validateLocalGLBGeometry(result).meshes[0][0]).toMatchObject({ count: 3, bounds: { min: [0, 0, 0], max: [1, 1, 0] } });
  expect([...result.binary!.subarray(0, 8)]).toEqual([1, 2, 3, 4, 5, 0, 0, 0]);
});

it('decodes a primitive that is used twice once, and drops a declaration nothing uses without loading a decoder', async () => {
  const decode = vi.fn(async () => triangle());
  const twice = await inflateLocalGLBDraco(compressed(document => { document.meshes.push(structuredClone(document.meshes[0])); document.nodes.push({ mesh: 1 }); document.scenes[0].nodes.push(1); }), decode);
  expect(decode).toHaveBeenCalledOnce();
  expect(twice.document.bufferViews).toHaveLength(5);
  expect(validateLocalGLBGeometry(twice).meshes).toHaveLength(2);
  const unused = readLocalGLB(new Uint8Array(readFileSync('tests/fixtures/local-model-textured-box.glb')));
  unused.document.extensionsUsed = [DRACO, 'KHR_materials_unlit']; unused.document.extensionsRequired = [DRACO];
  const never = vi.fn();
  const result = await inflateLocalGLBDraco(unused, never);
  expect(never).not.toHaveBeenCalled();
  expect(result.document.extensionsUsed).toEqual(['KHR_materials_unlit']); expect(result.document.extensionsRequired).toBeUndefined();
  expect(result.binary).toBe(unused.binary);
  expect(unused.document.extensionsRequired).toEqual([DRACO]);
});

it('refuses malformed compressed primitives before the decoder runs', async () => {
  const decode = vi.fn(async () => triangle());
  const extension = (document: Record<string, any>) => document.meshes[0].primitives[0].extensions[DRACO];
  for (const [change, message] of [
    [(d: any) => { extension(d).bufferView = 2; }, 'invalid buffer view or attribute list'],
    [(d: any) => { extension(d).bufferView = '0'; }, 'invalid buffer view or attribute list'],
    [(d: any) => { delete extension(d).attributes; }, 'invalid buffer view or attribute list'],
    [(d: any) => { delete extension(d).attributes.POSITION; }, 'invalid buffer view or attribute list'],
    [(d: any) => { extension(d).attributes.NORMAL = 3; }, 'invalid buffer view or attribute list'], // not an attribute of the primitive
    [(d: any) => { extension(d).attributes.COLOR_0 = 7; }, 'invalid buffer view or attribute list'], // one Draco attribute for two accessors
    [(d: any) => { extension(d).attributes.COLOR_0 = -1; }, 'invalid buffer view or attribute list'],
    [(d: any) => { d.meshes[0].primitives[0].mode = 5; }, 'indexed triangle lists'],
    [(d: any) => { delete d.meshes[0].primitives[0].indices; }, 'indexed triangle lists'],
    [(d: any) => { d.accessors[0].componentType = 5126; }, 'indexed triangle lists'],
    [(d: any) => { d.accessors[2].count = 4; }, 'does not match its accessor'],
    [(d: any) => { d.accessors[2].type = 'MAT2'; d.accessors[2].componentType = 5126; delete d.accessors[2].normalized; }, 'does not match its accessor'],
    [(d: any) => { d.meshes[0].primitives[0].attributes.COLOR_0 = 1; }, 'shared by different Draco meshes'],
    // The budgets every GLB has apply to the declared sizes, so a small file cannot ask for a huge decode.
    [(d: any) => { d.accessors[1].count = d.accessors[2].count = 6_000_000; }, 'memory budget'],
    [(d: any) => { d.accessors[0].count = 2_000_001; }, 'excessive primitive size'],
  ] as const) await expect(inflateLocalGLBDraco(compressed(change), decode), message).rejects.toThrow(message);
  expect(decode).not.toHaveBeenCalled();
  // Two different compressed meshes writing the same accessors: the first is decoded, the second refused.
  const second = compressed(document => {
    document.bufferViews.push({ buffer: 0, byteLength: 4 });
    const copy = structuredClone(document.meshes[0].primitives[0]); copy.extensions[DRACO].bufferView = 2; document.meshes[0].primitives.push(copy);
  });
  await expect(inflateLocalGLBDraco(second, decode)).rejects.toThrow('shared by different Draco meshes');
  expect(decode).toHaveBeenCalledOnce();
});

it('does not trust what a decoder returns', async () => {
  const wrong: ((geometry: DracoGeometry) => void)[] = [
    geometry => { geometry.indices = Uint32Array.of(0, 1, 2, 0, 1, 2); },
    geometry => { geometry.indices = Uint16Array.of(0, 1, 2) as unknown as Uint32Array; },
    geometry => { geometry.indices = Uint32Array.of(0, 1, 3); }, // past the last vertex
    geometry => { geometry.attributes.pop(); },
    geometry => { geometry.attributes[0] = new Float32Array(12); },
    geometry => { geometry.attributes[0] = new Float64Array(9); },
    geometry => { geometry.attributes[1] = new Int8Array(9); },
  ];
  for (const change of wrong) {
    await expect(inflateLocalGLBDraco(compressed(), async () => { const geometry = triangle(); change(geometry); return geometry; })).rejects.toThrow('does not match the sizes the file declares');
  }
  // An index the accessor's own type cannot hold is refused, not wrapped around.
  const wide = compressed(document => { document.accessors[0].componentType = 5121; document.accessors[1].count = document.accessors[2].count = 300; });
  const large = (): DracoGeometry => ({ indices: Uint32Array.of(0, 1, 256), attributes: [new Float32Array(900), new Uint8Array(900)] });
  await expect(inflateLocalGLBDraco(wide, async () => large())).rejects.toThrow('does not match the sizes');
  // Values are checked like bytes read from a file.
  const result = await inflateLocalGLBDraco(compressed(), async () => { const geometry = triangle(); (geometry.attributes[0] as Float32Array)[4] = NaN; return geometry; });
  expect(() => validateLocalGLBGeometry(result)).toThrow('Non-finite');
  const far = await inflateLocalGLBDraco(compressed(), async () => { const geometry = triangle(); (geometry.attributes[0] as Float32Array)[4] = 2e6; return geometry; });
  expect(() => validateLocalGLBGeometry(far)).toThrow('coordinate range');
});

it('reports damaged data, wrong declared sizes and unknown attributes from the real decoder', async () => {
  for (const kind of ['script', 'wasm'] as const) {
    const decode = dracoDecoder(kind);
    const change = (edit: (container: Container) => void) => { const container = readLocalGLB(fixture.slice()); edit(container); return container; };
    const view = (container: Container, primitive = 0) => container.document.bufferViews[container.document.meshes[0].primitives[primitive].extensions[DRACO].bufferView];
    // Not Draco data at all, and Draco data cut short.
    await expect(inflateLocalGLBDraco(change(container => { container.binary!.fill(0x41, view(container).byteOffset, view(container).byteOffset + 16); }), decode)).rejects.toMatchObject({ loaded: true });
    await expect(inflateLocalGLBDraco(change(container => { view(container).byteLength = 200; }), decode)).rejects.toMatchObject({ loaded: true });
    // The stream holds 134 vertices and 384 indices; a file that declares anything else gets nothing back.
    await expect(inflateLocalGLBDraco(change(container => { for (const accessor of [1, 2, 3]) container.document.accessors[accessor].count = 133; }), decode)).rejects.toThrow('Unexpected vertex or index count');
    await expect(inflateLocalGLBDraco(change(container => { container.document.accessors[0].count = 381; }), decode)).rejects.toThrow('Unexpected vertex or index count');
    await expect(inflateLocalGLBDraco(change(container => { container.document.meshes[0].primitives[0].extensions[DRACO].attributes.NORMAL = 40; }), decode)).rejects.toThrow('Unexpected attribute');
    await expect(inflateLocalGLBDraco(change(container => { container.document.accessors[3].type = 'VEC3'; }), decode)).rejects.toThrow('Unexpected attribute');
    // The decoder is still usable after each refusal.
    expect(validateLocalGLBGeometry(await inflateLocalGLBDraco(readLocalGLB(fixture.slice()), decode)).meshes[0]).toHaveLength(2);
  }
});
