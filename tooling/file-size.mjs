// File-size budget: keeps source files from growing without anyone noticing.
//
//   node tooling/file-size.mjs            report; exit 0 (problems are printed as warnings)
//   node tooling/file-size.mjs --strict   exit 1 when there is a problem
//   node tooling/file-size.mjs --update   rewrite the baseline to today's sizes
//
// Rules: a source file may have at most BUDGET lines. Files that were already larger when the
// budget came in are listed in tooling/file-size-baseline.json with their size then; they may
// shrink but not grow. When one drops under the budget, --update removes it from the list.
// Update the baseline after a split, or when a reviewer agreed that a listed file may grow.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const BUDGET = 600;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BASELINE = fileURLToPath(new URL('./file-size-baseline.json', import.meta.url));
const SOURCE = /^src\/.+\.(ts|js|svelte)$/;
// Dictionaries are data: one line per string, and they grow with every feature.
const EXCLUDED = [/^src\/lib\/i18n\/locales\//];

/** @param {string} text */
export function lineCount(text) {
  if (!text) return 0;
  const lines = text.split('\n').length;
  return text.endsWith('\n') ? lines - 1 : lines;
}

/**
 * Returns the problems and what the baseline should become.
 * @param {Record<string, number>} sizes lines per path
 * @param {Record<string, number>} baseline lines per path when the budget came in
 */
export function compare(sizes, baseline, budget = BUDGET) {
  /** @type {{ file: string, lines: number, message: string }[]} */
  const problems = [];
  /** @type {string[]} */
  const notes = [];
  /** @type {Record<string, number>} */
  const next = {};
  for (const [file, lines] of Object.entries(sizes)) {
    const allowed = baseline[file];
    if (lines <= budget) {
      if (allowed !== undefined) notes.push(`${file} is now within the budget (${lines} lines); run --update to take it off the baseline.`);
      continue;
    }
    next[file] = lines;
    if (allowed === undefined) problems.push({ file, lines, message: `${file} has ${lines} lines; the budget for a file is ${budget}.` });
    else if (lines > allowed) problems.push({ file, lines, message: `${file} grew from ${allowed} to ${lines} lines; files on the baseline may only shrink.` });
    else if (lines < allowed) notes.push(`${file} shrank from ${allowed} to ${lines} lines; run --update to record it.`);
  }
  for (const file of Object.keys(baseline)) if (!(file in sizes)) notes.push(`${file} is on the baseline but no longer exists; run --update.`);
  return { problems, notes, next: Object.fromEntries(Object.entries(next).sort(([, a], [, b]) => b - a)) };
}

function trackedSizes() {
  const files = execFileSync('git', ['ls-files', '-z', 'src'], { cwd: ROOT, encoding: 'utf8' }).split('\0')
    .filter(file => SOURCE.test(file) && !EXCLUDED.some(rule => rule.test(file)));
  return Object.fromEntries(files.map(file => [file, lineCount(readFileSync(ROOT + file, 'utf8'))]));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = new Set(process.argv.slice(2));
  const baseline = JSON.parse(readFileSync(BASELINE, 'utf8')).files;
  const { problems, notes, next } = compare(trackedSizes(), baseline);
  if (args.has('--update')) {
    writeFileSync(BASELINE, JSON.stringify({ budget: BUDGET, files: next }, null, 2) + '\n');
    console.log(`Baseline written: ${Object.keys(next).length} file(s) over ${BUDGET} lines.`);
  } else {
    const annotate = process.env.GITHUB_ACTIONS === 'true';
    for (const note of notes) console.log(note);
    for (const { file, message } of problems) console.log(annotate ? `::warning file=${file},title=File size budget::${message}` : `Warning: ${message}`);
    console.log(problems.length
      ? `${problems.length} file(s) over the size budget. See tooling/file-size.mjs for the rules.`
      : `File sizes are within the budget (${Object.keys(next).length} file(s) on the baseline).`);
    if (problems.length && args.has('--strict')) process.exit(1);
  }
}
