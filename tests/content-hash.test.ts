import { createHash, webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { randomUUID, sha256Hex, sha256Script } from '$lib/utils/contentHash';

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const ascii = (text: string) => new TextEncoder().encode(text);
afterEach(() => vi.unstubAllGlobals());

it('matches the FIPS 180-4 and NIST example digests', () => {
  // https://csrc.nist.gov/projects/cryptographic-standards-and-guidelines/example-values (SHA-256)
  expect(hex(sha256Script(ascii('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  expect(hex(sha256Script(ascii('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  expect(hex(sha256Script(ascii('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'))))
    .toBe('248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1');
  expect(hex(sha256Script(ascii('abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu'))))
    .toBe('cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1');
  expect(hex(sha256Script(new Uint8Array(1_000_000).fill(0x61)))).toBe('cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0');
});

it('agrees with WebCrypto for every length across several block boundaries, and for views into a larger buffer', async () => {
  const pool = webcrypto.getRandomValues(new Uint8Array(65_536));
  const lengths = [...Array(260).keys(), 511, 512, 513, 4095, 4096, 4097, 65_471, 65_472, 65_473, 65_535];
  for (const length of lengths) {
    const offset = length % 7, bytes = pool.subarray(offset, offset + length);
    expect(hex(sha256Script(bytes)), `length ${length}`).toBe(hex(new Uint8Array(await webcrypto.subtle.digest('SHA-256', bytes))));
  }
  const large = new Uint8Array(3 * 1024 * 1024 + 5);
  for (let offset = 0; offset < large.length; offset += pool.length) large.set(pool.subarray(0, Math.min(pool.length, large.length - offset)), offset);
  expect(hex(sha256Script(large))).toBe(createHash('sha256').update(large).digest('hex'));
});

it('uses WebCrypto when the page has it and gives the same answer when it does not', async () => {
  const bytes = webcrypto.getRandomValues(new Uint8Array(1000));
  const expected = createHash('sha256').update(bytes).digest('hex');
  const digest = vi.fn((algorithm: string, data: Uint8Array<ArrayBuffer>) => webcrypto.subtle.digest(algorithm, data));
  vi.stubGlobal('crypto', { subtle: { digest }, getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
  expect(await sha256Hex(bytes)).toBe(expected);
  expect(digest).toHaveBeenCalledOnce();
  // What a plain-HTTP page on a LAN address has: getRandomValues only.
  vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
  expect(await sha256Hex(bytes)).toBe(expected);
});

it('makes version 4 UUIDs from getRandomValues when randomUUID is missing, and prefers the native one', () => {
  const native = vi.fn(() => '11111111-2222-4333-8444-555555555555' as const);
  vi.stubGlobal('crypto', { randomUUID: native, getRandomValues: () => { throw new Error('not needed'); } });
  expect(randomUUID()).toBe('11111111-2222-4333-8444-555555555555');
  vi.stubGlobal('crypto', { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) });
  const made = new Set(Array.from({ length: 500 }, randomUUID));
  expect(made.size).toBe(500);
  for (const id of made) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  // The fixed bits are forced, whatever the random bytes are.
  vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0xff) });
  expect(randomUUID()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  vi.stubGlobal('crypto', { getRandomValues: (bytes: Uint8Array) => bytes.fill(0) });
  expect(randomUUID()).toBe('00000000-0000-4000-8000-000000000000');
});
