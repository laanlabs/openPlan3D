// Starts Playwright for `npm run test:browser`.
//
//   npm run test:browser -- tests/browser/editor.spec.ts --project=chromium   passed on unchanged
//   npm run test:browser -- --project=chromium --shard=3/10                    as CI calls it
//
// With --shard=N/M and no other file or test filter, this script chooses the spec files itself:
// the files of tests/browser in name order, dealt out one by one, the N-th of every M. Playwright's
// own --shard cuts the same list into M blocks of equal test count. The 3D specs stand together at
// the end of the alphabet (viewer-*, walkthrough, wall-*) and run several times longer than the
// rest, so the last block kept running out of its time limit while the others finished in half of
// it. Dealing the files out gives every job its share of the slow ones. Every spec file is in
// exactly one shard, whatever M is.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
// The same folder and pattern as testDir and testMatch in playwright.config.ts.
const SPEC_DIR = 'tests/browser';
const SPEC = /\.spec\.ts$/;

/**
 * Reads `--shard=N/M` or `--shard N/M`. Returns the shard and the other arguments, or null when
 * there is no valid shard or when another argument could be a file or test filter (anything that
 * does not start with `-`), in which case Playwright does the sharding as before.
 * @param {string[]} args
 */
export function parseShard(args) {
  let shard = null;
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    const inline = /^--shard=(.*)$/.exec(args[i]);
    const value = inline ? inline[1] : args[i] === '--shard' ? args[++i] : undefined;
    if (value === undefined) { rest.push(args[i]); continue; }
    const match = /^(\d+)\/(\d+)$/.exec(value ?? '');
    if (!match) return null;
    shard = { current: Number(match[1]), total: Number(match[2]) };
  }
  if (!shard || shard.current < 1 || shard.current > shard.total) return null;
  if (rest.some(arg => !arg.startsWith('-'))) return null;
  return { ...shard, rest };
}

/**
 * The files of one shard: every `total`-th file of the sorted list, starting at the `current`-th.
 * @param {string[]} files
 * @param {number} current counted from 1
 * @param {number} total
 */
export function dealShard(files, current, total) {
  return [...files].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).filter((_, index) => index % total === current - 1);
}

/**
 * A file path as the filter Playwright expects: a regular expression that matches this file only.
 * @param {string} file
 */
export function fileFilter(file) {
  return file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$';
}

function specFiles() {
  return readdirSync(ROOT + SPEC_DIR, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && SPEC.test(entry.name))
    .map(entry => `${entry.parentPath.slice(ROOT.length)}/${entry.name}`.replaceAll('\\', '/'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const shard = parseShard(args);
  let playwrightArgs = args;
  if (shard) {
    const files = dealShard(specFiles(), shard.current, shard.total);
    console.log(`Shard ${shard.current}/${shard.total}: ${files.length} spec file(s), dealt out by name.`);
    if (files.length === 0) process.exit(0);
    playwrightArgs = [...shard.rest, ...files.map(fileFilter)];
  }
  const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
  const result = spawnSync(process.execPath, [cli, 'test', ...playwrightArgs], { cwd: ROOT, stdio: 'inherit' });
  process.exit(result.status ?? 1);
}
