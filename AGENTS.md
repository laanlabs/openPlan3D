# Notes for coding agents

This is the OpenPlan3D web editor: SvelteKit 3, Svelte 5, Vite 8, three.js, Tailwind 4, Vitest and
Playwright. [CONTRIBUTING.md](CONTRIBUTING.md) is the full guide and applies to you as it does to
people. This page lists what agents most often get wrong.

## Commands

```sh
npm ci                             # Node 24 (.nvmrc)
npm run dev                        # local editor; no account or Firebase credentials needed
npm run check                      # svelte-check
npm run lint                       # Oxlint; reports nothing on main, every finding fails CI
npm test                           # Vitest
NODE_ENV=production npm run build  # production build; a build without NODE_ENV=production fails
npm run test:browser -- tests/browser/<name>.spec.ts --project=chromium
```

## Traps

- Playwright serves the built `build/` folder, not your sources. Rebuild after every source change
  or the browser tests run old code. It starts servers on ports 4188, 4189 and 4191 (and the embed spec uses 4198 and 4199); keep them free.
- SvelteKit's generated types live in `node_modules/$app`. `npm install <package>`, `npm uninstall`
  and `npm prune` delete them. Run `npx svelte-kit sync` afterwards.
- An environment variable reaches the app only if `src/env.ts` declares it. An undeclared one reads
  as `undefined` and nothing fails at build time.
- Svelte `$state` values are proxies. `structuredClone` throws on them; use `$state.snapshot`, or
  `$state.raw` for data that is replaced rather than mutated.
- An imported plan draws once at zoom 1 and is fitted to the canvas a frame later. A browser test
  that reads canvas positions must wait for the fitted view (see `openPlan` in
  `tests/browser/dimension-editing.spec.ts`).
- Source files have a size budget of 600 lines (`npm run file-size`, rules in `tooling/file-size.mjs`).
  New files stay under it; the larger files listed in `tooling/file-size-baseline.json` may shrink
  but not grow, so put new logic in a new file under `src/lib/utils/` and call it. CI warns, it does not fail.
- `npm run lint` runs Oxlint with correctness rules only (`.oxlintrc.json`): no style rules, no
  formatting. It reports nothing on `main`, and every finding is an error that fails CI; no rule
  is set to warn. That includes an unused import, variable, function, parameter or
  `catch (error)`, a needless backslash and a needless `?? {}` in a spread, so run it before you
  commit. Fix the code: delete what is unused (`catch {` needs no name), and start a last
  parameter that has to stay because callers pass it with `_`.
  Turning a rule off or down needs a one-line reason in the config. In `.svelte`
  files Oxlint reads the `<script>` blocks only, not the markup, and reports no unused variables
  there; `npm run check` remains the check for components. Rules that need type information
  (`oxlint --type-aware`) are off on purpose: they need a second package, and it does not check
  `.svelte` files at all. Do not add it without asking.
- CI fails on a high or critical `npm audit` advisory (`npm run audit:gate`). Do not add an
  exception to `tooling/audit-exceptions.json`; that is the maintainers' decision.
- The 2D editor's state lives in `FloorPlanCanvas.svelte`. The modules in `src/lib/utils/editor2d/`
  reach it through one object, `ed` (type `Editor2D`, `editor2d/context.ts`): a function there takes
  `ed` first and reads `ed.zoom`, never a copy taken earlier. New state is declared in the component,
  added to `Editor2D` (`readonly` unless a module assigns it) and to the `ed` object;
  `tests/editor2d-context.test.ts` fails if the three disagree. Do not keep state in a module-level
  `let` there: it would outlive the editor and be shared by the next one.

## Where things are

| Area | Files |
|---|---|
| Plan data model | `src/lib/models/types.ts`; every change to it goes through `src/lib/stores/project.ts` |
| 2D editor | `src/lib/components/editor/FloorPlanCanvas.svelte` holds the state, the store subscriptions and the markup; drawing, hit tests, pointer, touch, keyboard, context menu and drop handling are in `src/lib/utils/editor2d/`; other helpers in `src/lib/utils/` |
| 3D viewer | `src/lib/components/viewer3d/ThreeViewer.svelte`; scene builders in `src/lib/utils/viewer3d/` |
| Sidebar and properties | `src/lib/components/sidebar/` |
| Opening and validating files | `src/lib/utils/projectValidation.ts`, `roomplanImport.ts`, `projectPackageBridge.ts` |
| Text shown to users | `src/lib/i18n/locales/en.ts` and `pt.ts` (add every string to both) |
| Server routes (link sharing, assistant shares, MCP) | `src/routes/api/`, `src/routes/mcp/`, `src/lib/server/` |

## Rules for a change

- The project file is read by the iOS app and by sibling apps. Add optional fields only, keep
  fields you do not understand when a file is opened and saved again, and update
  `projectValidation.ts` and the format docs ([docs/project-package-v1.md](docs/project-package-v1.md),
  [docs/handoff-format-v1.md](docs/handoff-format-v1.md)) with the code.
- One user gesture is one undo step.
- Exports (PNG, SVG, PDF, DXF, print) must not depend on the theme, zoom or selection on screen.
- A fix comes with a test that fails without it: a unit test for logic, a focused Playwright spec
  for what the user sees.
- Do not commit scans, photos, credentials or build output. Use synthetic plans in tests.
- Merging to `main` deploys the public site. Do not merge or push to `main`.
