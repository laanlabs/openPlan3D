/** Inspect JPG/PNG dimensions without image decoding. */
export function photoHeader(bytes: Uint8Array): { width: number; height: number; mime: string } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && view.getUint32(12) === 0x49484452) {
    return { width: view.getUint32(16), height: view.getUint32(20), mime: 'image/png' };
  }
  if (bytes.length >= 4 && view.getUint16(0) === 0xffd8) {
    let pos = 2;
    while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
      if (bytes[pos + 1] === 0xff) { pos++; continue; }
      const marker = bytes[pos + 1], length = view.getUint16(pos + 2);
      if (length < 2 || pos + 2 + length > bytes.length) return null;
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) return { width: view.getUint16(pos + 7), height: view.getUint16(pos + 5), mime: 'image/jpeg' };
      pos += 2 + length;
    }
  }
  return null;
}

/** Inspect a still WebP's dimensions without image decoding: lossy (VP8), lossless (VP8L) and extended (VP8X)
 * containers. Animated files are not still images and give null.
 * https://developers.google.com/speed/webp/docs/riff_container */
export function webpHeader(bytes: Uint8Array): { width: number; height: number; mime: string } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // 'RIFF' size 'WEBP', then the first chunk's name and size. Every form needs 30 bytes or fewer for its dimensions.
  if (bytes.length < 30 || view.getUint32(0) !== 0x52494646 || view.getUint32(8) !== 0x57454250) return null;
  const riff = view.getUint32(4, true), chunk = view.getUint32(16, true);
  if (riff + 8 > bytes.length || chunk > riff - 12) return null;
  const mime = 'image/webp';
  switch (view.getUint32(12)) {
    case 0x56503820: // 'VP8 ': a key frame, its start code, then 14-bit sizes (the top two bits are a scaling hint)
      if (chunk < 10 || bytes[20] & 1 || bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
      return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, mime };
    case 0x5650384c: { // 'VP8L': signature, 14 bits of width - 1, 14 of height - 1, alpha, a 3-bit version of 0
      const bits = view.getUint32(21, true);
      if (chunk < 5 || bytes[20] !== 0x2f || bits >>> 29) return null;
      return { width: (bits & 0x3fff) + 1, height: (bits >>> 14 & 0x3fff) + 1, mime };
    }
    case 0x56503858: // 'VP8X': flags (bit 1: animation), then the 24-bit canvas width - 1 and height - 1
      if (chunk !== 10 || bytes[20] & 0x02) return null;
      return { width: (view.getUint32(24, true) & 0xffffff) + 1, height: (view.getUint32(26, true) >>> 8) + 1, mime };
  }
  return null;
}
