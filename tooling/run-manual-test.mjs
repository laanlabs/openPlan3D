// Runs one developer diagnostic from tests/manual/ through Vite's module loader.
// Those scripts import application modules that use SvelteKit's $app and virtual
// catalog-asset modules, which plain tsx cannot resolve.
//
//   npm run test:manual -- tests/manual/test-orthogonal.ts
import path from 'node:path';
import { createServer } from 'vite';

const target = process.argv[2];
if (!target) {
  console.error('Usage: npm run test:manual -- tests/manual/<name>.ts');
  process.exit(2);
}
if (!target.replaceAll('\\', '/').startsWith('tests/manual/') || !target.endsWith('.ts')) {
  console.error('Choose a .ts diagnostic from tests/manual/.');
  process.exit(2);
}

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'warn',
});
try {
  await server.ssrLoadModule(path.resolve(target));
} finally {
  await server.close();
}
