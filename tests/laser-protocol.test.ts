import { describe, expect, it } from 'vitest';
import {
  DISTO_COMMAND_UUID,
  DISTO_DISTANCE_UUID,
  DISTO_INCLINATION_UUID,
  DISTO_SERVICE_UUID,
  encodeDistoCommand,
  formatBytesAscii,
  formatBytesHex,
  parseBleBinaryByFormat,
  parseBoschGlmBytes,
  parseDistoDistanceBytes,
  parseDistoInclinationBytes,
  parseGenericChineseBinary,
  parseHexBytes,
  parseHidMeasurementInput,
} from '$lib/utils/laserProtocol';
import {
  BOSCH_SERVICE_UUID,
  buildBleRequestOptions,
  normalizeBleUuid,
} from '$lib/utils/laserProfiles';
import { planLineResize, resolveSelectedLineTarget } from '$lib/utils/laserApply';
import { roomProject } from './fixtures/project';

function float32View(value: number): DataView {
  const buffer = new ArrayBuffer(4);
  const view = new DataView(buffer);
  view.setFloat32(0, value, true);
  return view;
}

describe('laserProtocol', () => {
  it('exposes canonical Leica DISTO GATT UUIDs', () => {
    expect(DISTO_SERVICE_UUID).toBe('3ab10100-f831-4395-b29d-570977d5bf94');
    expect(DISTO_DISTANCE_UUID).toBe('3ab10101-f831-4395-b29d-570977d5bf94');
    expect(DISTO_INCLINATION_UUID).toBe('3ab10103-f831-4395-b29d-570977d5bf94');
    expect(DISTO_COMMAND_UUID).toBe('3ab10109-f831-4395-b29d-570977d5bf94');
  });

  it('decodes Leica DISTO float32 metres into centimetres', () => {
    expect(parseDistoDistanceBytes(float32View(3.452))).toBe(345.2);
    expect(parseDistoDistanceBytes(new Uint8Array(float32View(1.25).buffer))).toBe(125);
    expect(parseDistoDistanceBytes(float32View(0.005))).toBeNull();
    expect(parseDistoDistanceBytes(float32View(-2))).toBeNull();
    expect(parseDistoDistanceBytes(float32View(Number.NaN))).toBeNull();
    expect(parseDistoDistanceBytes(float32View(600))).toBeNull();
    expect(parseDistoDistanceBytes(new Uint8Array([1, 2]))).toBeNull();
  });

  it('decodes Leica DISTO inclination radians into degrees', () => {
    expect(parseDistoInclinationBytes(float32View(Math.PI / 4))).toBe(45);
    expect(parseDistoInclinationBytes(float32View(-Math.PI / 6))).toBe(-30);
    expect(parseDistoInclinationBytes(float32View(Math.PI + 0.5))).toBeNull();
    expect(parseDistoInclinationBytes(new Uint8Array([0]))).toBeNull();
  });

  it('encodes remote DISTO commands as ASCII bytes', () => {
    expect(new TextDecoder().decode(encodeDistoCommand('measure'))).toBe('g');
    expect(new TextDecoder().decode(encodeDistoCommand('laserOn'))).toBe('o');
    expect(new TextDecoder().decode(encodeDistoCommand('laserOff'))).toBe('p');
    expect(new TextDecoder().decode(encodeDistoCommand('clear'))).toBe('c');
  });

  it('parses HID / keyboard-wedge measurements across units and formats', () => {
    expect(parseHidMeasurementInput('3.452\r\n', 'm')).toBe(345.2);
    expect(parseHidMeasurementInput('3,452', 'm')).toBe(345.2);
    expect(parseHidMeasurementInput('245 cm', 'm')).toBe(245);
    expect(parseHidMeasurementInput('3450mm', 'm')).toBe(345);
    expect(parseHidMeasurementInput('345', 'cm')).toBe(345);
    expect(parseHidMeasurementInput('10 ft', 'm')).toBe(304.8);
    expect(parseHidMeasurementInput("11' 4\"", 'm')).toBe(345.44);
    expect(parseHidMeasurementInput('11′4″', 'm')).toBe(345.44);
    expect(parseHidMeasurementInput('12 3/16"', 'm')).toBeCloseTo(30.96, 2);
    expect(parseHidMeasurementInput('12-3/16"', 'in')).toBeCloseTo(30.96, 2);
    expect(parseHidMeasurementInput("3' 4 1/2\"", 'm')).toBeCloseTo(102.87, 2);
    expect(parseHidMeasurementInput("3' 4-1/2\"", 'm')).toBeCloseTo(102.87, 2);
    expect(parseHidMeasurementInput('3ft 4 5/8in', 'm')).toBeCloseTo(103.19, 2);
    expect(parseHidMeasurementInput('3/4"', 'm')).toBeCloseTo(1.91, 2);
    expect(parseHidMeasurementInput('= 1.234 m', 'm')).toBe(123.4);
    expect(parseHidMeasurementInput('D: 2450mm', 'm')).toBe(245);
    expect(parseHidMeasurementInput('DIST=3.45m', 'm')).toBe(345);
    expect(parseHidMeasurementInput('abc', 'm')).toBeNull();
    expect(parseHidMeasurementInput('', 'm')).toBeNull();
    expect(parseHidMeasurementInput('-5', 'm')).toBeNull();
  });

  it('decodes Bosch GLM 20-byte float32 packets', () => {
    const packet = new Uint8Array([192, 85, 16, 6, 0, 97, 0, 162, 180, 151, 62, 0, 0, 0, 0, 0, 0, 0, 0, 172]);
    expect(parseBoschGlmBytes(packet)).toBeCloseTo(29.63, 2);
    expect(parseGenericChineseBinary(packet)).toBeCloseTo(29.63, 2);
    expect(parseBoschGlmBytes(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it('decodes generic Chinese binary frames and custom binary formats', () => {
    const aaFrame = new Uint8Array(8);
    aaFrame[0] = 0xaa;
    new DataView(aaFrame.buffer).setUint32(2, 3452, true);
    expect(parseGenericChineseBinary(aaFrame)).toBe(345.2);

    const beFrame = new Uint8Array([0x01, 0x02, 0x0d, 0x7a]); // offset 2: 0x0d7a = 3450 mm
    expect(parseBleBinaryByFormat(beFrame, 'uint16_be_mm', 2)).toBe(345);
    expect(parseBleBinaryByFormat(new Uint8Array([0x7a, 0x0d]), 'uint16_le_mm', 0)).toBe(345);
    expect(parseBleBinaryByFormat(new TextEncoder().encode('= 2.75 m'), 'auto', 0, 'm')).toBe(275);
    expect(parseBleBinaryByFormat(float32View(2.5), 'float32_le_m', 0)).toBe(250);
  });

  it('normalizes hex bytes and BLE UUIDs and builds request options', () => {
    const bytes = parseHexBytes('0xC0 55,02:01-00 1A');
    expect(bytes).toEqual(new Uint8Array([0xc0, 0x55, 0x02, 0x01, 0x00, 0x1a]));
    expect(formatBytesHex(bytes!)).toBe('C0 55 02 01 00 1A');
    expect(formatBytesAscii(new TextEncoder().encode('1.2m\r\n'))).toBe('1.2m..');
    expect(parseHexBytes('ZZ')).toBeNull();

    expect(normalizeBleUuid('ffe0')).toBe('0000ffe0-0000-1000-8000-00805f9b34fb');
    expect(normalizeBleUuid('0xFFF0')).toBe('0000fff0-0000-1000-8000-00805f9b34fb');
    expect(normalizeBleUuid('invalid')).toBeNull();

    const autoOpts = buildBleRequestOptions('auto');
    expect('acceptAllDevices' in autoOpts && autoOpts.acceptAllDevices).toBe(true);
    expect(autoOpts.optionalServices).toContain(DISTO_SERVICE_UUID);
    expect(autoOpts.optionalServices).toContain(BOSCH_SERVICE_UUID);

    const leicaOpts = buildBleRequestOptions('leica-disto');
    expect('filters' in leicaOpts).toBe(true);
  });
});

describe('laserApply', () => {
  it('resizes straight lines from start or end anchor', () => {
    expect(planLineResize(0, 0, 100, 0, 250, 'start')).toEqual({ x1: 0, y1: 0, x2: 250, y2: 0 });
    expect(planLineResize(0, 0, 100, 0, 250, 'end')).toEqual({ x1: -150, y1: 0, x2: 100, y2: 0 });
    const diag = planLineResize(0, 0, 30, 40, 100, 'start');
    expect(diag.x2).toBeCloseTo(60, 6);
    expect(diag.y2).toBeCloseTo(80, 6);
    expect(() => planLineResize(0, 0, 100, 0, 0, 'start')).toThrow();
  });

  it('resolves wall, measurement, and annotation targets', () => {
    const floor = roomProject().floors[0];
    floor.measurements = [{ id: 'm-1', x1: 0, y1: 0, x2: 150, y2: 0 }];
    floor.annotations = [{ id: 'ann-1', x1: 0, y1: 50, x2: 200, y2: 50, offset: 40 }];

    expect(resolveSelectedLineTarget(floor, 'a-0', null, 'centerline')).toMatchObject({
      kind: 'wall',
      id: 'a-0',
      currentLengthCm: 400,
    });
    expect(resolveSelectedLineTarget(floor, null, { kind: 'measurement', id: 'm-1' }, 'centerline')).toMatchObject({
      kind: 'measurement',
      id: 'm-1',
      currentLengthCm: 150,
    });
    expect(resolveSelectedLineTarget(floor, null, { kind: 'annotation', id: 'ann-1' }, 'centerline')).toMatchObject({
      kind: 'annotation',
      id: 'ann-1',
      currentLengthCm: 200,
    });
    expect(resolveSelectedLineTarget(floor, null, null, 'centerline')).toBeNull();
  });
});
