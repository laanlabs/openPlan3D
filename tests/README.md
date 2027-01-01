# Test suite map

OpenPlan3D has a large regression suite because it covers many independent behaviours. The size is intentional, not an accident: a review of the suite found no duplicated test files, and the tests that are skipped are limited to engines that cannot exercise a browser API (synthetic touch events, Chromium-only host resolution, optional screenshot runs).

Do not delete a test just to reduce the number of files. Remove one only when the behaviour it protects has gone, or when another test proves the same path; a slow or numerous test is still cheaper than a regression that users discover.

## Layers

| Layer | Location | Runner | Scope |
| --- | --- | --- | --- |
| Unit and integration | `tests/*.test.ts` | Vitest, Node environment | Geometry, project model, validation, import/export, stores, helpers and small components' logic |
| Browser regressions | `tests/browser/*.spec.ts` | Playwright, Chromium/Firefox/WebKit | User-visible editor flows, persistence, 3D, imports and exports |
| Benchmarks | `tests/benchmarks/*.bench.ts` | `npm run benchmark:viewer` | Viewer rendering and wall hit-testing budgets |
| Manual diagnostics | `tests/manual/*.ts` | `npm run test:manual -- tests/manual/<name>.ts` | Longer geometry checks that are not part of CI; see [the manual README](manual/README.md) |
| Synthetic fixtures | `tests/fixtures/*` | Shared by the runners and diagnostics | Small projects, native packages, GLBs, localisation and test helpers |

The file names group the suite by feature family. Keep the existing prefix when adding a neighbour so a focused run stays easy:

- `agent-*`, `laser-*`, `android-*`, `audit-*`: automation, MCP, laser meters and device handoff.
- `editor2d-*`, `panel-state*`, `modal-dialog*`, `shortcuts*`: canvas interaction and UI state.
- `room*`, `wall*`, `stair*`, `roof*`, `floor*`, `opening-*`, `column-*`: plan geometry.
- `viewer*`, `orbit-*`, `walkthrough*`, `scene-*`: 3D rendering and navigation.
- `export*`, `dxf-*`, `pdf-*`, `print-*`, `plan-*`, `plot-*`: output formats.
- `project*`, `save*`, `storage-*`, `library*`, `local-glb-*`: validation, persistence, packages and local models.
- `furniture-*`, `home-objects*`, `object-*`, `set-objects*`, `catalog-*`: catalog and symbols.
- `locale-*`, `languages*`, `interface-messages*`, `undo-messages*`: translations and user messages.
- `house-template-layout*`, `renovation-*`, `solar-*`, `mep-*`, `brand-*`: plan templates and building services.

The older standalone RoomPlan/furniture checks live in `tests/manual/`. They keep their `test-` names for history but do not match Vitest's `*.test.ts` pattern and are not part of the CI suite.

Browser sharding is deliberate: `tooling/browser-tests.mjs` deals spec files round-robin across shards so the 3D specifications do not all land in the last block. CI runs that sharding for all three engines; see [the workflow](../.github/workflows/ci.yml).

## Focused runs

Rebuild after changing application code before browser tests.

```sh
npm test -- tests/rooms.test.ts tests/furniture-elevation.test.ts
npm run test:browser -- tests/browser/editor.spec.ts --project=chromium
npm run test:browser -- --project=chromium --shard=3/10
npm run check
npm run lint
```

`npm test` runs every Vitest file. `npm run test:browser` defaults to all three engines; pass a spec or `--project` while working, then run the full matrix before a release. The three servers, ports and environment variables are documented in [CONTRIBUTING](../CONTRIBUTING.md) and [playwright.config.ts](../playwright.config.ts).

## Adding and reviewing tests

Start from the existing fixtures. Use a synthetic project for geometry and persistence cases; keep personal scans and photos out of the repository. A focused browser test is the right place for a user-visible defect, but it should check the result (the plan, the exported value, the stored project), not repeat an implementation detail.

A bug fix needs a test that fails without it. Prefer extending the closest feature file over creating a new one for a single assertion. Before deleting an apparently redundant test, search for its fixture, behaviour and exported values; repeated test titles in unrelated families are normal and usually guard different data paths.
