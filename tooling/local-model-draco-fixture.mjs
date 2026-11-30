// How tests/fixtures/local-model-draco-webp.glb was made. All of it is generated here: nothing is downloaded
// or copied from another model. Run from the repository root, with a folder outside the repository for the
// intermediate files; glTF Transform is installed there and is not a dependency of this project.
//
//   node tooling/local-model-draco-fixture.mjs "$WORK/stool.glb"
//   cd "$WORK" && npm install @gltf-transform/cli@4.5.1 && G=node_modules/.bin/gltf-transform
//   $G webp stool.glb a.glb --slots "baseColor*" --quality 80
//   $G webp a.glb b.glb --slots "occlusion*" --quality 70 --formats png
//   $G webp b.glb c.glb --slots "emissive*" --lossless true --formats png
//   $G draco c.glb local-model-draco-webp.glb      (then copy it to tests/fixtures/)
//
// Result (4508 bytes): a stool 40 cm wide and deep, 45 cm high, in two KHR_draco_mesh_compression primitives, with three
// EXT_texture_webp textures that between them use every WebP container form: base colour 64 x 48 with alpha
// (extended, VP8X), occlusion 16 x 16 (lossy, VP8) and emissive 32 x 32 (lossless, VP8L).
import { CylinderGeometry } from 'three';
import { writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

const output = process.argv[2];
if (!output) throw new Error('Usage: node tooling/local-model-draco-fixture.mjs <output.glb>');

function png(width, height, channels, pixel) {
  const row = width * channels + 1, raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * row + 1 + x * channels);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]), framed = Buffer.alloc(body.length + 8);
    framed.writeUInt32BE(data.length); body.copy(framed, 4); framed.writeUInt32BE(crc32(body), body.length + 4);
    return framed;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = channels === 4 ? 6 : 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Planks with a translucent stripe, so the encoder keeps the alpha channel.
const baseColor = png(64, 48, 4, (x, y) => [y % 12 < 6 ? 196 : 164, y % 12 < 6 ? 132 : 104, 66, x % 16 === 0 ? 180 : 255]);
const emissive = png(32, 32, 3, (x, y) => x % 8 === 4 && y % 8 === 4 ? [255, 220, 120] : [0, 0, 0]);
const occlusion = png(16, 16, 3, (x, y) => { const shade = 160 + 6 * Math.min(x, y); return [shade, shade, shade]; });

const parts = [], bufferViews = [], accessors = [];
let byteLength = 0;
function append(bytes) {
  bufferViews.push({ buffer: 0, byteOffset: byteLength, byteLength: bytes.length });
  parts.push(bytes, Buffer.alloc((4 - bytes.length % 4) % 4)); byteLength += Math.ceil(bytes.length / 4) * 4;
  return bufferViews.length - 1;
}
function primitive(geometry, material) {
  const attribute = (name, type) => {
    const array = geometry.getAttribute(name).array;
    const accessor = { bufferView: append(Buffer.from(array.buffer, array.byteOffset, array.byteLength)), componentType: 5126, type, count: array.length / (type === 'VEC2' ? 2 : 3) };
    if (name === 'position') {
      geometry.computeBoundingBox();
      // Float32 bounds, exactly as stored.
      accessor.min = geometry.boundingBox.min.toArray().map(Math.fround); accessor.max = geometry.boundingBox.max.toArray().map(Math.fround);
    }
    return accessors.push(accessor) - 1;
  };
  const attributes = { POSITION: attribute('position', 'VEC3'), NORMAL: attribute('normal', 'VEC3'), TEXCOORD_0: attribute('uv', 'VEC2') };
  const index = Uint16Array.from(geometry.index.array);
  accessors.push({ bufferView: append(Buffer.from(index.buffer)), componentType: 5123, type: 'SCALAR', count: index.length });
  geometry.dispose();
  return { attributes, indices: accessors.length - 1, material };
}
const seat = primitive(new CylinderGeometry(0.2, 0.2, 0.05, 32).translate(0, 0.425, 0), 0);
const leg = primitive(new CylinderGeometry(0.06, 0.15, 0.4, 24).translate(0, 0.2, 0), 1);
const images = [baseColor, occlusion, emissive].map(bytes => ({ bufferView: append(bytes), mimeType: 'image/png' }));
const document = {
  asset: { version: '2.0', generator: 'OpenPlan3D local model fixture generator' },
  buffers: [{ byteLength }], bufferViews, accessors, images,
  samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
  textures: [{ source: 0, sampler: 0 }, { source: 1, sampler: 0 }, { source: 2, sampler: 0 }],
  materials: [
    { name: 'Seat', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.6, baseColorTexture: { index: 0 } },
      occlusionTexture: { index: 1 }, emissiveTexture: { index: 2 }, emissiveFactor: [0.3, 0.3, 0.3] },
    { name: 'Leg', pbrMetallicRoughness: { baseColorFactor: [0.2, 0.22, 0.26, 1], metallicFactor: 0.1, roughnessFactor: 0.5 } },
  ],
  meshes: [{ name: 'Fixture stool', primitives: [seat, leg] }],
  nodes: [{ name: 'Stool', mesh: 0 }], scenes: [{ nodes: [0] }], scene: 0,
};
const jsonBytes = Buffer.from(JSON.stringify(document)), json = Buffer.alloc(Math.ceil(jsonBytes.length / 4) * 4, 0x20);
jsonBytes.copy(json);
const binary = Buffer.concat(parts), header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67); header.writeUInt32LE(2, 4); header.writeUInt32LE(28 + json.length + binary.length, 8);
const chunkHeader = (length, type) => { const value = Buffer.alloc(8); value.writeUInt32LE(length); value.writeUInt32LE(type, 4); return value; };
await writeFile(output, Buffer.concat([header, chunkHeader(json.length, 0x4e4f534a), json, chunkHeader(binary.length, 0x004e4942), binary]));
console.log(`Generated ${output} (${28 + json.length + binary.length} bytes)`);
