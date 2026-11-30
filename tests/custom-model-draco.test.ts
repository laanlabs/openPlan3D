import { readFileSync } from 'node:fs';
import { createHash, webcrypto } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Mesh, MeshStandardMaterial } from 'three';
import { attachCustomModel, prepareCustomModel } from '$lib/services/customModelImport';
import { loadCustomModel, loadLocalGLBModel } from '$lib/services/customModelLoader';
import { readProject } from '$lib/utils/projectValidation';
import { readLocalGLB } from '$lib/utils/localGLB';
import { roomProject } from './fixtures/project';
import { dracoDecoder } from './fixtures/draco-decoder';

// The browser's decoder module starts a worker; here the same worker body runs in this thread.
const decodeDraco = vi.hoisted(() => vi.fn());
vi.mock('$lib/services/dracoDecoder', () => ({ decodeDraco }));

const bytes = readFileSync('tests/fixtures/local-model-draco-webp.glb');
const sizes = [[64, 48], [16, 16], [32, 32]];
let bitmaps: { width: number; height: number; close: ReturnType<typeof vi.fn> }[], decodeImage: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto);
  bitmaps = [];
  // Images are decoded one at a time, in file order.
  decodeImage = vi.fn(async () => { const [width, height] = sizes[bitmaps.length % 3]; bitmaps.push({ width, height, close: vi.fn() }); return bitmaps.at(-1); });
  vi.stubGlobal('createImageBitmap', decodeImage);
  const decode = dracoDecoder();
  decodeDraco.mockReset().mockImplementation(request => decode(request));
});
afterEach(() => vi.unstubAllGlobals());

it('loads a Draco and WebP model through the ordinary pipeline without any request', async () => {
  const network = vi.fn(() => { throw new Error('Network forbidden'); }); vi.stubGlobal('fetch', network);
  const input = new Uint8Array(bytes), before = input.slice(), signal = new AbortController().signal;
  const model = await loadLocalGLBModel(input, signal);
  expect(input).toEqual(before);
  for (const [value, expected] of [[model.dimensions.width, 0.4], [model.dimensions.depth, 0.4], [model.dimensions.height, 0.45], [model.bounds.min.y, 0]]) expect(value).toBeCloseTo(expected, 4);
  // One decode per compressed primitive, each given the caller's signal so that closing the dialog stops it.
  expect(decodeDraco.mock.calls.map(([request, passed]) => [request.vertices, request.indices, passed === signal])).toEqual([[134, 384, true], [102, 288, true]]);
  const [seat, leg] = (model.scene.children[0].children.length ? model.scene.children[0].children : model.scene.children) as Mesh[];
  expect([seat.geometry.index!.count, seat.geometry.getAttribute('position').count]).toEqual([384, 134]);
  expect([leg.geometry.index!.count, leg.geometry.getAttribute('position').count]).toEqual([288, 102]);
  // Each texture shows its WebP image: base colour 64 x 48, emissive 32 x 32, occlusion 16 x 16.
  const material = seat.material as MeshStandardMaterial;
  expect(decodeImage.mock.calls.map(([blob]) => blob.type)).toEqual(['image/webp', 'image/webp', 'image/webp']);
  expect(material.map!.image).toBe(bitmaps[0]); expect(material.emissiveMap!.image).toBe(bitmaps[2]); expect(material.aoMap!.image).toBe(bitmaps[1]);
  expect((leg.material as MeshStandardMaterial).map).toBeNull();
  model.dispose();
  for (const bitmap of bitmaps) expect(bitmap.close).toHaveBeenCalledOnce();
  expect(network).not.toHaveBeenCalled();
});

it('keeps the compressed file itself as the stored model, and reopens it from the project', async () => {
  const prepared = await prepareCustomModel(new File([bytes], 'Stool.glb'));
  let project;
  try {
    const result = attachCustomModel(roomProject(), prepared, { name: 'Stool' }, []);
    project = readProject(JSON.parse(JSON.stringify(result.project)));
    expect(result.model).toMatchObject({ sha256: createHash('sha256').update(bytes).digest('hex'), byteLength: bytes.length, sourceFilename: 'Stool.glb' });
    expect(result.model.width).toBeCloseTo(40, 2); expect(result.model.depth).toBeCloseTo(40, 2); expect(result.model.height).toBeCloseTo(45, 2);
    expect(result.project.projectPackage!.assets[`assets/${result.model.assetName}`]).toBe(bytes.toString('base64'));
    // The same file chosen again is the same model.
    expect(attachCustomModel(result.project, prepared, { name: 'Again' }, []).reused).toBe(true);
  } finally { prepared.dispose(); }
  const reopened = await loadCustomModel(project, project.customModels![0].id);
  expect(reopened.dimensions.height).toBeCloseTo(0.45, 4);
  expect(reopened.definition.name).toBe('Stool');
  reopened.dispose();
});

it('stops before decoding geometry when the file is refused, and passes on decoder failures and cancellation', async () => {
  const change = (edit: (document: Record<string, any>) => void) => {
    // Rewrite the JSON chunk in place: the binary chunk is untouched.
    const { document } = readLocalGLB(new Uint8Array(bytes)); edit(document);
    const json = Buffer.from(JSON.stringify(document)), padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20); json.copy(padded);
    const jsonLength = bytes.readUInt32LE(12), binary = bytes.subarray(20 + jsonLength), header = Buffer.alloc(20);
    header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4); header.writeUInt32LE(20 + padded.length + binary.length, 8);
    header.writeUInt32LE(padded.length, 12); header.writeUInt32LE(0x4e4f534a, 16);
    return new Uint8Array(Buffer.concat([header, padded, binary]));
  };
  await expect(loadLocalGLBModel(change(document => { document.extensionsUsed.push('KHR_texture_transform'); }))).rejects.toThrow('KHR_texture_transform is not supported');
  await expect(loadLocalGLBModel(change(document => { document.meshes[0].primitives[0].mode = 5; }))).rejects.toThrow('indexed triangle lists');
  expect(decodeDraco).not.toHaveBeenCalled(); expect(decodeImage).not.toHaveBeenCalled();
  // Geometry is decoded and checked before any texture is.
  await expect(loadLocalGLBModel(change(document => { document.nodes[0].rotation = [0, 0, 0, 2]; }))).rejects.toThrow('unit quaternion');
  expect(decodeImage).not.toHaveBeenCalled();
  decodeDraco.mockRejectedValueOnce(new Error('Invalid GLB compression: The Draco data could not be decoded.'));
  await expect(loadLocalGLBModel(new Uint8Array(bytes))).rejects.toThrow('could not be decoded');
  const controller = new AbortController();
  decodeDraco.mockImplementationOnce(async () => { controller.abort(); throw new DOMException('Model import was canceled.', 'AbortError'); });
  await expect(loadLocalGLBModel(new Uint8Array(bytes), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  // A texture that cannot be decoded (a browser without WebP, a damaged image) refuses the model and frees the others.
  decodeImage.mockImplementationOnce(async () => { bitmaps.push({ width: 64, height: 48, close: vi.fn() }); return bitmaps.at(-1); }).mockRejectedValueOnce(new Error('unsupported'));
  await expect(loadLocalGLBModel(new Uint8Array(bytes))).rejects.toThrow('A model texture could not be decoded.');
  expect(bitmaps.at(-1)!.close).toHaveBeenCalledOnce();
});
