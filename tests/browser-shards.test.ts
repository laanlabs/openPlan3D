import { describe, expect, it } from 'vitest';
import { dealShard, fileFilter, parseShard } from '../tooling/browser-tests.mjs';

const files = Array.from({ length: 23 }, (_, index) => `tests/browser/spec-${String(index).padStart(2, '0')}.spec.ts`);

describe('browser test shards (tooling/browser-tests.mjs)', () => {
  it('puts every spec file in exactly one shard, for any number of shards', () => {
    for (const total of [1, 2, 3, 10, 23, 40]) {
      const dealt = Array.from({ length: total }, (_, index) => dealShard(files, index + 1, total));
      expect(dealt.flat().sort()).toEqual([...files].sort());
      const sizes = dealt.map(shard => shard.length);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  it('deals neighbours in name order into different shards, whatever order the folder lists them in', () => {
    const shuffled = [...files].reverse();
    expect(dealShard(shuffled, 1, 10)).toEqual([files[0], files[10], files[20]]);
    expect(dealShard(shuffled, 2, 10)).toEqual([files[1], files[11], files[21]]);
    expect(dealShard(shuffled, 10, 10)).toEqual([files[9], files[19]]);
  });

  it('reads the shard in both spellings and keeps the other options', () => {
    expect(parseShard(['--project=chromium', '--shard=3/10'])).toEqual({ current: 3, total: 10, rest: ['--project=chromium'] });
    expect(parseShard(['--project=firefox', '--headed', '--shard', '10/10'])).toEqual({ current: 10, total: 10, rest: ['--project=firefox', '--headed'] });
  });

  it('leaves the run to Playwright without a usable shard or with a file or test filter', () => {
    expect(parseShard(['--project=chromium'])).toBeNull();
    expect(parseShard(['--shard=0/10'])).toBeNull();
    expect(parseShard(['--shard=11/10'])).toBeNull();
    expect(parseShard(['--shard=one/ten'])).toBeNull();
    expect(parseShard(['--shard'])).toBeNull();
    expect(parseShard(['tests/browser/editor.spec.ts', '--shard=1/2'])).toBeNull();
    expect(parseShard(['--project', 'chromium', '--shard=1/2'])).toBeNull();
  });

  it('turns a file path into a filter that matches that file only', () => {
    const filter = new RegExp(fileFilter('tests/browser/wall-lock.spec.ts'), 'gi');
    expect('/repo/tests/browser/wall-lock.spec.ts').toMatch(filter);
    for (const other of ['/repo/tests/browser/wall-lock.spec.ts.bak', '/repo/tests/browser/wall-lockxspec.ts', '/repo/tests/browser/wall-lock-2.spec.ts']) {
      expect(new RegExp(fileFilter('tests/browser/wall-lock.spec.ts'), 'gi').test(other)).toBe(false);
    }
  });
});
