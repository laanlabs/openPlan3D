import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { benchmarkProject, benchmarkSizes } from '../tests/fixtures/render-benchmark.ts';
// Without an output directory: a new private one each run, never a fixed name in a shared temp folder.
const directory = process.argv[2] ? resolve(process.argv[2]) : await mkdtemp(join(tmpdir(), 'openplan3d-render-fixtures-'));
await mkdir(directory, { recursive: true });
for (const size of Object.keys(benchmarkSizes)) {
  const path = resolve(directory, `${size}.openplan.json`);
  await writeFile(path, JSON.stringify(benchmarkProject(size), null, 2) + '\n');
  console.log(path);
}
