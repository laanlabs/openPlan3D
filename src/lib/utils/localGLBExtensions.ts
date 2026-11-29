function fail(message: string): never { throw new Error(`Unsupported GLB extension: ${message}`); }
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const index = (value: unknown) => typeof value === 'number';

export const DRACO_EXTENSION = 'KHR_draco_mesh_compression';
export const WEBP_EXTENSION = 'EXT_texture_webp';
// Where each supported extension may appear, as the path of the object that carries it.
const places: Record<string, (path: (string | number)[]) => boolean> = {
  KHR_materials_unlit: path => path.length === 2 && path[0] === 'materials' && index(path[1]),
  [DRACO_EXTENSION]: path => path.length === 4 && path[0] === 'meshes' && index(path[1]) && path[2] === 'primitives' && index(path[3]),
  [WEBP_EXTENSION]: path => path.length === 2 && path[0] === 'textures' && index(path[1]),
};
const supported = (name: string) => Object.hasOwn(places, name);

/** Explicit extension support for local furniture import. Core geometry and
 * materials are checked separately, and so is what each extension points at:
 * Draco data is decoded and re-checked as ordinary accessors (localGLBDraco),
 * WebP images are bounded like PNG and JPEG (localGLBResources). Unsupported
 * optional extensions are not silently dropped: the original asset must remain
 * available to the user. */
export function validateLocalGLBExtensions(document: Record<string, any>) {
  function names(value: unknown, field: string): string[] {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 32 || value.some(name => typeof name !== 'string' || !name.length) || new Set(value).size !== value.length) fail(`Invalid ${field} declaration.`);
    return value;
  }
  const used = names(document.extensionsUsed, 'extensionsUsed');
  const required = names(document.extensionsRequired, 'extensionsRequired');
  for (const name of [...used, ...required]) {
    if (!supported(name)) fail(`${name} is not supported by local model import yet.`);
  }
  for (const name of required) if (!used.includes(name)) fail('Required extensions must also be declared as used.');
  const present = new Set<string>();
  function visit(value: unknown, path: (string | number)[], depth: number) {
    if (depth > 100) fail('Extension metadata is too deeply nested.');
    if (Array.isArray(value)) { value.forEach((item, index) => visit(item, [...path, index], depth + 1)); return; }
    if (!record(value)) return;
    for (const [key, child] of Object.entries(value)) {
      // extras is application-owned metadata, never a glTF extension location.
      if (key === 'extras') continue;
      if (key !== 'extensions') { visit(child, [...path, key], depth + 1); continue; }
      if (!record(child)) fail('An extension dictionary is malformed.');
      for (const [name, payload] of Object.entries(child)) {
        if (!used.includes(name)) fail(`${name} is missing from extensionsUsed.`);
        if (!supported(name)) fail(`${name} is not supported by local model import yet.`);
        if (!places[name](path) || !record(payload)) {
          if (name === DRACO_EXTENSION) fail('KHR_draco_mesh_compression must be an object on a mesh primitive.');
          if (name === WEBP_EXTENSION) fail('EXT_texture_webp must be an object on a texture.');
          fail('KHR_materials_unlit must be an object on a material.');
        }
        present.add(name);
      }
    }
  }
  visit(document, [], 0);
  return { used, required, present: [...present] };
}

/** The document a renderer is given: every texture names its image in the core `source` field. A texture with
 * a WebP image uses it, as the extension asks of a reader that can decode WebP (every supported browser can);
 * a PNG or JPEG alternative in the same texture is then not used. Call after validateLocalGLBExtensions.
 * https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Vendor/EXT_texture_webp */
export function useLocalGLBWebPTextures<T extends { document: Record<string, any> }>(container: T): T {
  if (!container.document.extensionsUsed?.includes(WEBP_EXTENSION)) return container;
  const document = structuredClone(container.document);
  if (Array.isArray(document.textures)) for (const texture of document.textures) {
    const extension = texture?.extensions?.[WEBP_EXTENSION];
    if (!extension) continue;
    // An out-of-range or non-integer index is refused with the other texture references (localGLBMaterials).
    texture.source = extension.source;
    delete texture.extensions[WEBP_EXTENSION];
    if (!Object.keys(texture.extensions).length) delete texture.extensions;
  }
  dropLocalGLBExtension(document, WEBP_EXTENSION);
  return { ...container, document };
}

/** Remove a declaration once nothing in the document uses the extension any more. */
export function dropLocalGLBExtension(document: Record<string, any>, name: string) {
  for (const field of ['extensionsUsed', 'extensionsRequired']) {
    if (!Array.isArray(document[field])) continue;
    document[field] = document[field].filter((entry: unknown) => entry !== name);
    if (!document[field].length) delete document[field];
  }
}
