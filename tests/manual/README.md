# Manual diagnostics

These are longer, developer-run checks that predate the Vitest suite. They are not discovered by Vitest (their names are `test-*.ts`, not `*.test.ts`) and are not part of CI.

Run them from the repository root with the Vite loader, which resolves the SvelteKit `$app` and virtual catalog-asset modules these scripts import:

```sh
npm run test:manual -- tests/manual/test-furniture-resize.ts
npm run test:manual -- tests/manual/test-furniture-rotation.ts
npm run test:manual -- tests/manual/test-orthogonal.ts
npm run test:manual -- tests/manual/test-room-polygons.ts
```

The sample RoomPlan capture they read is [test-roomplan.json](../fixtures/test-roomplan.json). The existing automated RoomPlan coverage lives in the `roomplan-*.test.ts` and `outer-walls.test.ts` suites; keep these scripts only while they add a diagnostic the automated tests do not.
