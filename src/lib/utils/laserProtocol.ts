/** Leica DISTO, Bosch GLM, generic Chinese BLE laser, and REEKON/HID parsing helpers. */

export const DISTO_SERVICE_UUID = '3ab10100-f831-4395-b29d-570977d5bf94';
export const DISTO_DISTANCE_UUID = '3ab10101-f831-4395-b29d-570977d5bf94';
export const DISTO_DISTANCE_UNIT_UUID = '3ab10102-f831-4395-b29d-570977d5bf94';
export const DISTO_INCLINATION_UUID = '3ab10103-f831-4395-b29d-570977d5bf94';
export const DISTO_COMMAND_UUID = '3ab10109-f831-4395-b29d-570977d5bf94';

export const LASER_MIN_CM = 1;
export const LASER_MAX_CM = 50_000;

export type HidInputUnit = 'm' | 'cm' | 'mm' | 'ft' | 'in';
export type DistoCommand = 'measure' | 'laserOn' | 'laserOff' | 'clear';
export type BlePayloadFormat =
  | 'auto'
  | 'ascii'
  | 'leica_disto'
  | 'bosch_glm'
  | 'float32_le_m'
  | 'uint32_le_mm'
  | 'uint16_le_mm'
  | 'uint16_be_mm';

const COMMAND_CODES: Record<DistoCommand, string> = {
  measure: 'g',
  laserOn: 'o',
  laserOff: 'p',
  clear: 'c',
};

const UNIT_TO_CM: Record<string, number> = {
  m: 100,
  cm: 1,
  mm: 0.1,
  ft: 30.48,
  feet: 30.48,
  "'": 30.48,
  in: 2.54,
  inches: 2.54,
  '"': 2.54,
};

const CHINESE_HEADERS = new Set([0xaa, 0x55, 0xbe]);

function toDataView(value: DataView | ArrayBuffer | Uint8Array): DataView {
  if (value instanceof DataView) return value;
  if (value instanceof Uint8Array) return new DataView(value.buffer, value.byteOffset, value.byteLength);
  return new DataView(value);
}

function toUint8Array(value: DataView | ArrayBuffer | Uint8Array): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof DataView) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  return new Uint8Array(value);
}

function validCm(cm: number): number | null {
  if (!Number.isFinite(cm)) return null;
  const rounded = Math.round(cm * 100) / 100;
  return rounded >= LASER_MIN_CM && rounded <= LASER_MAX_CM ? rounded : null;
}

/** Decode a Leica DISTO distance characteristic (IEEE-754 float32, little-endian, metres) into centimetres. */
export function parseDistoDistanceBytes(value: DataView | ArrayBuffer | Uint8Array): number | null {
  const view = toDataView(value);
  if (view.byteLength < 4) return null;
  const meters = view.getFloat32(0, true);
  if (!Number.isFinite(meters) || meters <= 0) return null;
  return validCm(meters * 100);
}

/** Decode a Leica DISTO inclination characteristic (IEEE-754 float32, little-endian, radians) into degrees. */
export function parseDistoInclinationBytes(value: DataView | ArrayBuffer | Uint8Array): number | null {
  const view = toDataView(value);
  if (view.byteLength < 4) return null;
  const rad = view.getFloat32(0, true);
  if (!Number.isFinite(rad) || Math.abs(rad) > Math.PI) return null;
  return Math.round(((rad * 180) / Math.PI) * 10) / 10;
}

/** Encode a Leica DISTO remote command payload (UTF-8 single-letter ASCII code). */
export function encodeDistoCommand(command: DistoCommand): Uint8Array {
  return new TextEncoder().encode(COMMAND_CODES[command]);
}

/** Decode a Bosch GLM/PLR measurement packet (IEEE-754 float32 LE metres at byte offset 7). */
export function parseBoschGlmBytes(value: DataView | ArrayBuffer | Uint8Array): number | null {
  const view = toDataView(value);
  if (view.byteLength < 11) return null;
  const meters = view.getFloat32(7, true);
  if (!Number.isFinite(meters) || meters <= 0) return null;
  return validCm(meters * 100);
}

/** Check whether a non-empty payload looks like printable ASCII text (e.g. BLE UART laser output). */
export function isPrintableAsciiStream(bytes: Uint8Array): boolean {
  if (!bytes.length) return false;
  let printable = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 0x20 && b <= 0x7e) || b === 0x09 || b === 0x0a || b === 0x0d) printable++;
  }
  return printable / bytes.length >= 0.8;
}

/** Best-effort decoder for common Chinese / OEM binary laser frames (AA/55/BE headers, Bosch C0 55, or 4-byte float32). */
export function parseGenericChineseBinary(value: DataView | ArrayBuffer | Uint8Array): number | null {
  const view = toDataView(value);
  const bytes = toUint8Array(value);
  if (view.byteLength >= 11 && view.getUint8(0) === 0xc0 && view.getUint8(1) === 0x55) {
    return parseBoschGlmBytes(view);
  }
  if (view.byteLength >= 6 && CHINESE_HEADERS.has(bytes[0])) {
    const mm = view.getUint32(2, true);
    if (mm >= 10 && mm <= 500_000) return validCm(mm / 10);
    const meters = view.getFloat32(2, true);
    if (Number.isFinite(meters) && meters > 0) {
      const cm = validCm(meters * 100);
      if (cm !== null) return cm;
    }
  }
  if (view.byteLength === 4) {
    return parseDistoDistanceBytes(view);
  }
  return null;
}

/** Parse a keyboard-wedge / HID / REEKON / ASCII UART reading string into centimetres. */
export function parseHidMeasurementInput(raw: string, defaultUnit: HidInputUnit = 'm'): number | null {
  const cleaned = raw
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .replace(/^(?:dist(?:ance)?|meas(?:ure)?|d|l|m)\s*[:=]\s*/i, '')
    .replace(/^=\s*/, '')
    .replace(/[′’]/g, "'")
    .replace(/[″“”]/g, '"')
    .trim();
  if (!cleaned) return null;

  // Feet + optional whole inches + optional fractional inches (e.g. 3' 4 1/2", 3' 4-1/2", 3ft 4 5/8in, 11'4")
  const feetInches = cleaned.match(
    /^(\d+(?:[.,]\d+)?)\s*(?:'|ft|feet)\s*(?:(\d+(?:[.,]\d+)?)(?:\s*[-\s]\s*(\d+)\s*\/\s*(\d+))?\s*(?:"|in|inches)?)?$/i,
  );
  if (feetInches) {
    const feet = Number(feetInches[1].replace(',', '.'));
    const wholeIn = feetInches[2] ? Number(feetInches[2].replace(',', '.')) : 0;
    let fracIn = 0;
    if (feetInches[3] && feetInches[4]) {
      const den = Number(feetInches[4]);
      if (!den) return null;
      fracIn = Number(feetInches[3]) / den;
    }
    return validCm(feet * 30.48 + (wholeIn + fracIn) * 2.54);
  }

  // Mixed number with fraction (e.g. 12 3/16", 12-3/16", 12 3/16 in)
  const mixedFraction = cleaned.match(/^(\d+)\s*[-\s]\s*(\d+)\s*\/\s*(\d+)\s*(mm|cm|m|ft|feet|'|in|inches|")?$/i);
  if (mixedFraction) {
    const den = Number(mixedFraction[3]);
    if (!den) return null;
    const value = Number(mixedFraction[1]) + Number(mixedFraction[2]) / den;
    const unitKey = mixedFraction[4]?.toLowerCase() ?? defaultUnit;
    const factor = UNIT_TO_CM[unitKey];
    if (!factor) return null;
    return validCm(value * factor);
  }

  // Pure fraction (e.g. 3/4", 5/8 in)
  const pureFraction = cleaned.match(/^(\d+)\s*\/\s*(\d+)\s*(mm|cm|m|ft|feet|'|in|inches|")?$/i);
  if (pureFraction) {
    const den = Number(pureFraction[2]);
    if (!den) return null;
    const value = Number(pureFraction[1]) / den;
    const unitKey = pureFraction[3]?.toLowerCase() ?? defaultUnit;
    const factor = UNIT_TO_CM[unitKey];
    if (!factor) return null;
    return validCm(value * factor);
  }

  // Single number + optional unit (e.g. 3.452, 3,452, 245 cm, 3450mm, 10 ft)
  const single = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(mm|cm|m|ft|feet|'|in|inches|")?$/i);
  if (!single) return null;
  const num = Number(single[1].replace(',', '.'));
  if (!Number.isFinite(num) || num <= 0) return null;
  const unitKey = single[2]?.toLowerCase() ?? defaultUnit;
  const factor = UNIT_TO_CM[unitKey];
  if (!factor) return null;
  return validCm(num * factor);
}

/** Parse a hex byte string like "C0 55 02 01" or "0xAA,0x01" into a Uint8Array. */
export function parseHexBytes(hex: string): Uint8Array | null {
  const compact = hex.replace(/0x/gi, '').replace(/[\s,:-]+/g, '');
  if (!compact || compact.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(compact)) return null;
  const out = new Uint8Array(compact.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(compact.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/** Format raw bytes as uppercase space-separated hex pairs. */
export function formatBytesHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
}

/** Format raw bytes as printable ASCII with dots for non-printable bytes. */
export function formatBytesAscii(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
  }
  return out;
}

/** Decode a BLE notification payload according to a chosen format and optional byte offset. */
export function parseBleBinaryByFormat(
  value: DataView | ArrayBuffer | Uint8Array,
  format: BlePayloadFormat,
  byteOffset = 0,
  defaultUnit: HidInputUnit = 'm',
): number | null {
  const view = toDataView(value);
  const bytes = toUint8Array(value);
  const offset = Math.max(0, Math.floor(byteOffset));
  switch (format) {
    case 'leica_disto':
      return parseDistoDistanceBytes(view);
    case 'bosch_glm':
      return parseBoschGlmBytes(view);
    case 'float32_le_m':
      if (view.byteLength < offset + 4) return null;
      return validCm(view.getFloat32(offset, true) * 100);
    case 'uint32_le_mm':
      if (view.byteLength < offset + 4) return null;
      return validCm(view.getUint32(offset, true) / 10);
    case 'uint16_le_mm':
      if (view.byteLength < offset + 2) return null;
      return validCm(view.getUint16(offset, true) / 10);
    case 'uint16_be_mm':
      if (view.byteLength < offset + 2) return null;
      return validCm(view.getUint16(offset, false) / 10);
    case 'ascii': {
      const text = new TextDecoder().decode(bytes);
      return parseHidMeasurementInput(text, defaultUnit);
    }
    case 'auto': {
      if (isPrintableAsciiStream(bytes)) {
        const text = new TextDecoder().decode(bytes);
        const parsed = parseHidMeasurementInput(text, defaultUnit);
        if (parsed !== null) return parsed;
      }
      if (view.byteLength >= 11 && view.getUint8(0) === 0xc0 && view.getUint8(1) === 0x55) {
        return parseBoschGlmBytes(view);
      }
      return parseGenericChineseBinary(view);
    }
  }
}
