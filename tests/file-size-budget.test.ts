import { describe, expect, it } from 'vitest';
import { compare, lineCount } from '../tooling/file-size.mjs';

describe('file-size budget', () => {
  it('counts lines with or without a final newline', () => {
    expect(lineCount('')).toBe(0); expect(lineCount('a')).toBe(1); expect(lineCount('a\n')).toBe(1); expect(lineCount('a\nb\n')).toBe(2);
  });

  it('accepts small files and listed files that did not grow', () => {
    const result = compare({ 'src/a.ts': 600, 'src/big.ts': 900 }, { 'src/big.ts': 900 }, 600);
    expect(result.problems).toEqual([]); expect(result.next).toEqual({ 'src/big.ts': 900 });
  });

  it('reports a new large file and a listed file that grew', () => {
    const result = compare({ 'src/new.ts': 601, 'src/big.ts': 901 }, { 'src/big.ts': 900 }, 600);
    expect(result.problems.map(p => p.file).sort()).toEqual(['src/big.ts', 'src/new.ts']);
  });

  it('notes files that shrank, fell under the budget or were removed, and drops them from the next baseline', () => {
    const result = compare({ 'src/big.ts': 800, 'src/fixed.ts': 300 }, { 'src/big.ts': 900, 'src/fixed.ts': 700, 'src/gone.ts': 650 }, 600);
    expect(result.problems).toEqual([]); expect(result.notes).toHaveLength(3); expect(result.next).toEqual({ 'src/big.ts': 800 });
  });
});
