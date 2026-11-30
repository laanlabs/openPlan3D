import { expect, it } from 'vitest';
import { useLocalGLBWebPTextures, validateLocalGLBExtensions as validate } from '$lib/utils/localGLBExtensions';

it('accepts core GLB and explicitly declared unlit materials without mutation', () => {
  expect(validate({})).toEqual({ used: [], required: [], present: [] });
  const document = { extensionsUsed: ['KHR_materials_unlit'], extensionsRequired: ['KHR_materials_unlit'], materials: [{ extensions: { KHR_materials_unlit: {} } }] };
  const before = structuredClone(document);
  expect(validate(document).present).toEqual(['KHR_materials_unlit']); expect(document).toEqual(before);
});
it('rejects unsupported optional extensions as well as required ones', () => {
  for (const field of ['extensionsUsed', 'extensionsRequired']) {
    for (const name of ['EXT_meshopt_compression', 'KHR_texture_basisu', 'KHR_texture_transform', 'KHR_mesh_quantization', 'VENDOR_unknown']) {
      expect(() => validate({ [field]: [name] })).toThrow('not supported');
    }
  }
});
it('rejects malformed or inconsistent declarations and payloads', () => {
  for (const document of [
    { extensionsUsed: null }, { extensionsUsed: ['KHR_materials_unlit', 'KHR_materials_unlit'] },
    { extensionsRequired: ['KHR_materials_unlit'] },
    { materials: [{ extensions: { KHR_materials_unlit: {} } }] },
    { extensionsUsed: ['KHR_materials_unlit'], materials: [{ extensions: { KHR_materials_unlit: null } }] },
    { extensionsUsed: ['KHR_materials_unlit'], nodes: [{ extensions: { KHR_materials_unlit: {} } }] },
    { extensions: [] },
  ]) expect(() => validate(document)).toThrow('GLB extension');
});
it('does not mistake arbitrary extras for renderer extension instructions', () => {
  const document = { extras: { extensions: { VENDOR_notes: { uri: 'https://example.com/reference' } } } };
  expect(validate(document).present).toEqual([]);
});

it('accepts Draco on mesh primitives and WebP on textures, and nowhere else', () => {
  const document = { extensionsUsed: ['KHR_draco_mesh_compression', 'EXT_texture_webp'], extensionsRequired: ['KHR_draco_mesh_compression'],
    meshes: [{ primitives: [{ extensions: { KHR_draco_mesh_compression: { bufferView: 0, attributes: { POSITION: 0 } } } }] }],
    textures: [{ source: 0, extensions: { EXT_texture_webp: { source: 1 } } }] };
  expect(validate(document).present.sort()).toEqual(['EXT_texture_webp', 'KHR_draco_mesh_compression']);
  // Declared but unused is allowed, as for any glTF reader.
  expect(validate({ extensionsUsed: ['KHR_draco_mesh_compression', 'EXT_texture_webp'] }).present).toEqual([]);
  for (const [misplaced, message] of [
    [{ extensionsUsed: ['KHR_draco_mesh_compression'], meshes: [{ extensions: { KHR_draco_mesh_compression: {} } }] }, 'on a mesh primitive'],
    [{ extensionsUsed: ['KHR_draco_mesh_compression'], bufferViews: [{ extensions: { KHR_draco_mesh_compression: {} } }] }, 'on a mesh primitive'],
    [{ extensionsUsed: ['KHR_draco_mesh_compression'], meshes: [{ primitives: [{ extensions: { KHR_draco_mesh_compression: 3 } }] }] }, 'on a mesh primitive'],
    [{ extensionsUsed: ['EXT_texture_webp'], images: [{ extensions: { EXT_texture_webp: { source: 0 } } }] }, 'on a texture'],
    [{ extensionsUsed: ['EXT_texture_webp'], textures: [{ extensions: { EXT_texture_webp: [] } }] }, 'on a texture'],
    [{ meshes: [{ primitives: [{ extensions: { KHR_draco_mesh_compression: {} } }] }] }, 'missing from extensionsUsed'],
  ] as const) expect(() => validate(misplaced)).toThrow(message);
});
it('points a texture at its WebP image for the renderer and leaves the original document alone', () => {
  const container = { marker: 1, document: { extensionsUsed: ['EXT_texture_webp', 'KHR_materials_unlit'], extensionsRequired: ['EXT_texture_webp'],
    textures: [{ source: 0, sampler: 0, extensions: { EXT_texture_webp: { source: 1 } } }, { source: 0 }, { extensions: { EXT_texture_webp: { source: 2 } } }] } };
  const before = structuredClone(container), result = useLocalGLBWebPTextures(container);
  expect(result.document).toEqual({ extensionsUsed: ['KHR_materials_unlit'], textures: [{ source: 1, sampler: 0 }, { source: 0 }, { source: 2 }] });
  expect(result.marker).toBe(1); expect(container).toEqual(before);
  expect(validate(result.document).used).toEqual(['KHR_materials_unlit']);
  const plain = { document: { textures: [{ source: 0 }] } };
  expect(useLocalGLBWebPTextures(plain)).toBe(plain);
});
