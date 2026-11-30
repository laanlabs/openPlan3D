import { expect, it } from 'vitest';
import { parseLengthInput, formatLengthPrecise } from '$lib/stores/settings';
import { decimalPoint } from '$lib/utils/decimalComma';

it.each([
  ['12"', 30.48], ["5'6\"", 167.64], [' 2.5 m ', 250],
  ['250 mm', 25], ['12 cm', 12], ['5 ft 6 in', 167.64],
  ['5′6″', 167.64], ["-5'6\"", -167.64], ['.5m', 50],
])('parses explicit units in %s', (text, cm) => {
  for (const units of ['metric', 'imperial'] as const) {
    expect(parseLengthInput(String(text), units)).toBeCloseTo(Number(cm));
  }
});

it('uses displayed units for bare values', () => {
  expect(parseLengthInput('12', 'metric')).toBe(12);
  expect(parseLengthInput('12', 'imperial')).toBe(30.48);
  expect(parseLengthInput('1e2', 'metric')).toBe(100);
});

it.each(['', '12junk', '2 m extra', '1.2.3', 'Infinity', '1e999', '5\' -6"', '1/0"'])(
  'rejects malformed input %s', text => expect(parseLengthInput(text, 'metric')).toBeNull(),
);

it('reads precise displayed imperial lengths back within rounding tolerance', () => {
  for (const cm of [1, 30.47, 100, 250, -100]) {
    const parsed = parseLengthInput(formatLengthPrecise(cm, 'imperial'), 'imperial');
    expect(Math.abs(parsed! - cm)).toBeLessThanOrEqual(.128);
  }
});

// German, French, Spanish and Portuguese write 2,5 for 2.5.
it.each([
  ['2,5 m', 250], ['0,5 m', 50], [',5m', 50], ['2, m', 200], ['250,5 mm', 25.05], ['12,5"', 31.75], ["5' 3,5\"", 161.29],
  ['5,5 ft', 167.64], ['1,25 m', 125], ['1,2345 m', 123.45], ['0,125 m', 12.5], ['1234,567 mm', 123.4567], ['1,5e2 cm', 150],
])('reads the decimal comma in %s', (text, cm) => {
  for (const units of ['metric', 'imperial'] as const) expect(parseLengthInput(text, units)).toBeCloseTo(cm);
});

it('uses displayed units for a bare value with a decimal comma', () => {
  expect(parseLengthInput('2,5', 'metric')).toBe(2.5);
  expect(parseLengthInput('2,5', 'imperial')).toBeCloseTo(6.35);
});

it.each(['1,200', '1,200 m', '12,345', '999,999 cm', '1,200.5', '1.200,5', '1,2,3', '1,,2', "5,000' 3\"", '5 ft, 3 in', ','])(
  'refuses %s, where a comma could group thousands or is not a decimal mark',
  text => { for (const units of ['metric', 'imperial'] as const) expect(parseLengthInput(text, units)).toBeNull(); },
);

it('leaves every input without a comma exactly as it was', () => {
  for (const text of ['12"', "5'6\"", ' 2.5 m ', "5' 3\"", '1e2', '.5m', '12junk', '', '1.2.3']) expect(decimalPoint(text)).toBe(text);
  expect(parseLengthInput("5' 3\"", 'metric')).toBeCloseTo(160.02);
  expect(parseLengthInput("5' 3\"", 'imperial')).toBeCloseTo(160.02);
  expect(decimalPoint('2,5 m')).toBe('2.5 m');
  expect(decimalPoint('5 ft, 3 in')).toBe('5 ft, 3 in');
  expect(decimalPoint('1,200')).toBeNull();
});
