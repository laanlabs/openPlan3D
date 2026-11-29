import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readLocalGLB } from '$lib/utils/localGLB';
import { validateLocalGLBResources } from '$lib/utils/localGLBResources';
import { photoHeader, webpHeader } from '$lib/utils/rasterHeader';

// Three files written by libwebp (see tooling/local-model-draco-fixture.mjs), one per container form.
const fixture = readLocalGLB(new Uint8Array(readFileSync('tests/fixtures/local-model-draco-webp.glb')));
const images = fixture.document.images.map((image: { bufferView: number }) => {
  const view = fixture.document.bufferViews[image.bufferView];
  return fixture.binary!.slice(view.byteOffset, view.byteOffset + view.byteLength);
}) as Uint8Array[];
const name = (bytes: Uint8Array) => String.fromCharCode(...bytes.subarray(12, 16));

/** A minimal header of each form, for sizes no small real file has. */
function webp(form: 'VP8 ' | 'VP8L' | 'VP8X', width: number, height: number, flags = 0) {
  const bytes = new Uint8Array(30), view = new DataView(bytes.buffer);
  bytes.set([...'RIFF'].map(c => c.charCodeAt(0))); view.setUint32(4, 22, true);
  bytes.set([...'WEBP' + form].map(c => c.charCodeAt(0)), 8); view.setUint32(16, 10, true);
  if (form === 'VP8 ') { bytes.set([0, 0, 0, 0x9d, 0x01, 0x2a], 20); view.setUint16(26, width, true); view.setUint16(28, height, true); }
  if (form === 'VP8L') { bytes[20] = 0x2f; view.setUint32(21, (width - 1 | height - 1 << 14) >>> 0, true); }
  if (form === 'VP8X') {
    bytes[20] = flags;
    for (const [offset, value] of [[24, width - 1], [27, height - 1]]) { bytes[offset] = value & 0xff; bytes[offset + 1] = value >> 8 & 0xff; bytes[offset + 2] = value >> 16; }
  }
  return bytes;
}

it('reads the dimensions of real extended, lossy and lossless WebP files', () => {
  expect(images.map(name)).toEqual(['VP8X', 'VP8 ', 'VP8L']);
  expect(images.map(webpHeader)).toEqual([
    { width: 64, height: 48, mime: 'image/webp' }, { width: 16, height: 16, mime: 'image/webp' }, { width: 32, height: 32, mime: 'image/webp' },
  ]);
  // A view into a larger buffer reads the same.
  const padded = new Uint8Array(images[0].length + 7); padded.set(images[0], 5);
  expect(webpHeader(padded.subarray(5, 5 + images[0].length))).toEqual({ width: 64, height: 48, mime: 'image/webp' });
});

it('reads the largest sizes each form can declare', () => {
  expect(webpHeader(webp('VP8 ', 0x3fff, 1))).toMatchObject({ width: 16383, height: 1 });
  // The two bits above a lossy size are a scaling hint, not part of it.
  expect(webpHeader(webp('VP8 ', 0xc000 | 4096, 0x4000 | 2))).toMatchObject({ width: 4096, height: 2 });
  expect(webpHeader(webp('VP8L', 16384, 4097))).toMatchObject({ width: 16384, height: 4097 });
  expect(webpHeader(webp('VP8L', 1, 1))).toMatchObject({ width: 1, height: 1 });
  expect(webpHeader(webp('VP8X', 0x1000000, 4096))).toMatchObject({ width: 16777216, height: 4096 });
  expect(webpHeader(webp('VP8X', 4096, 0x1000000, 0x10 | 0x20 | 0x08 | 0x04))).toMatchObject({ width: 4096, height: 16777216 });
});

it('refuses animated, truncated and malformed WebP headers', () => {
  expect(webpHeader(webp('VP8X', 64, 64, 0x02))).toBeNull();
  for (const image of images) {
    for (const length of [0, 11, 20, 29]) expect(webpHeader(image.subarray(0, length))).toBeNull();
    // The RIFF size says more bytes follow than the file has.
    expect(webpHeader(image.subarray(0, image.length - 1))).toBeNull();
    for (const offset of [0, 8, 12]) { const changed = image.slice(); changed[offset] ^= 0x20; expect(webpHeader(changed)).toBeNull(); }
  }
  const change = (bytes: Uint8Array, offset: number, value: number) => { const copy = bytes.slice(); copy[offset] = value; return copy; };
  expect(webpHeader(change(webp('VP8 ', 8, 8), 20, 1))).toBeNull(); // not a key frame
  expect(webpHeader(change(webp('VP8 ', 8, 8), 24, 0))).toBeNull(); // wrong start code
  expect(webpHeader(change(webp('VP8L', 8, 8), 20, 0x2e))).toBeNull(); // wrong signature
  expect(webpHeader(change(webp('VP8L', 8, 8), 24, 0x20))).toBeNull(); // version 1
  expect(webpHeader(change(webp('VP8X', 8, 8), 16, 12))).toBeNull(); // wrong chunk size
  expect(webpHeader(change(webp('VP8 ', 8, 8), 16, 200))).toBeNull(); // first chunk longer than the file
  expect(webpHeader(new Uint8Array(readFileSync('tests/fixtures/item-photo.png')))).toBeNull();
});

it('keeps WebP out of item photos, which stay JPG or PNG', () => {
  for (const image of images) expect(photoHeader(image)).toBeNull();
});

it('gives embedded WebP textures the PNG and JPEG limits', () => {
  expect(validateLocalGLBResources(fixture)).toMatchObject({ pixels: 64 * 48 + 16 * 16 + 32 * 32,
    imageHeaders: [{ width: 64, height: 48, mime: 'image/webp' }, { width: 16, height: 16, mime: 'image/webp' }, { width: 32, height: 32, mime: 'image/webp' }] });
  function model(bytes: Uint8Array, mimeType = 'image/webp', count = 1) {
    const binary = new Uint8Array(32); binary.set(bytes);
    return { binary, document: { buffers: [{ byteLength: 30 }], bufferViews: [{ buffer: 0, byteLength: 30 }],
      images: Array.from({ length: count }, () => ({ bufferView: 0, mimeType })) } };
  }
  for (const form of ['VP8 ', 'VP8L', 'VP8X'] as const) {
    expect(validateLocalGLBResources(model(webp(form, 4096, 4096))).pixels).toBe(4096 * 4096);
    expect(() => validateLocalGLBResources(model(webp(form, 4097, 16)))).toThrow('JPG, PNG or WebP textures up to 4096');
    expect(() => validateLocalGLBResources(model(webp(form, 16, 4097)))).toThrow('up to 4096');
    expect(validateLocalGLBResources(model(webp(form, 4096, 4096), 'image/webp', 2)).pixels).toBe(32 * 1024 * 1024);
    expect(() => validateLocalGLBResources(model(webp(form, 4096, 4096), 'image/webp', 3))).toThrow('pixel budget');
    // The declared type has to be the real one.
    expect(() => validateLocalGLBResources(model(webp(form, 16, 16), 'image/png'))).toThrow('JPG, PNG or WebP');
  }
  expect(() => validateLocalGLBResources(model(webp('VP8 ', 0, 16)))).toThrow('up to 4096');
  expect(() => validateLocalGLBResources(model(webp('VP8X', 16, 16, 0x02)))).toThrow('JPG, PNG or WebP');
});
