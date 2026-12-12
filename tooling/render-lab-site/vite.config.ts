import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'node:url';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserBaseline } from '../browser-baseline.mjs';
// Without RENDER_LAB_OUTPUT a build goes to a new private directory, never to a fixed name in a shared
// temp folder (the build empties its output directory first).
function output() {
  if (process.env.RENDER_LAB_OUTPUT) return process.env.RENDER_LAB_OUTPUT;
  const directory = mkdtempSync(join(tmpdir(), 'openplan3d-render-site-'));
  console.log(`Render lab output: ${directory}`);
  return directory;
}
export default defineConfig(({ command }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [svelte({ configFile: false })],
  resolve: { alias: {
    '$lib': fileURLToPath(new URL('../../src/lib', import.meta.url)),
    '$app/env': fileURLToPath(new URL('./environment.ts', import.meta.url))
  } },
  build: { target: browserBaseline, ...(command === 'build' ? { outDir: output() } : {}), emptyOutDir: true }
}));
