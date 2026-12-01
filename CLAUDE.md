# CLAUDE.md

Guidance for Claude Code (and other agents) working in this repo — a SvelteKit fork
of [openPlan3D](https://github.com/laanlabs/openPlan3D), a 2D/3D floor plan editor.

## Adding a new furniture item

A catalog item is wired together across three places. All three are required —
missing one leaves either a broken entry or a shape with no 3D model.

1. **`static/models/<modelFile>.glb`** — the actual model file. Pick a camelCase
   filename (matches the convention of existing files, e.g. `bedDouble.glb`,
   `tableCoffee.glb`).
2. **[`src/lib/utils/furnitureCatalog.ts`](src/lib/utils/furnitureCatalog.ts)** — add a
   `FurnitureDef` entry: `id` (snake_case), `name`, `category` (existing categories are
   reused to group the sidebar; `furnitureCategories` is derived from this list), `icon`
   (an emoji), `color` (swatch/tint fallback), and `width` / `depth` / `height` in cm.
   This is the authoritative size — the loader rescales the model to match it exactly,
   so it doesn't need to matter what units the source model was authored in.
3. **[`src/lib/utils/furnitureModelFiles.ts`](src/lib/utils/furnitureModelFiles.ts)** —
   add a `catalogId: 'modelFile'` entry to `MODEL_FILES` (no `.glb` extension) mapping
   the catalog `id` to the filename from step 1. An id with no entry here falls back to
   the procedural placeholder shape (see `furnitureModels3d.ts`) and never loads a GLB.

### Model conventions

- glTF is Y-up. Build/export the model so its footprint sits at `y = 0` (feet/base on
  the ground plane) and is centered on X and Z — `fitFurnitureModel()` in
  `furnitureModelLoader.ts` centers X/Z and drops the bounding box to the floor, but it
  does not re-center a wildly off-axis mesh.
- The model's raw X/Y/Z proportions should match the catalog's width/height/depth
  ratio reasonably closely. The loader force-scales each axis independently to hit the
  catalog's exact `width`/`height`/`depth`, so a mismatched aspect ratio will visibly
  stretch or squash the model rather than erroring.
- There's no per-item rotation-offset table — whatever direction the model faces at
  zero rotation in its local axes is what you get at placement rotation `0` in the
  editor. Author it facing a sensible "front" (e.g. the open/usable side), since the
  only other correction available to the end user is the 90°-rotation and flip
  controls in the item's properties panel.
- Keep the file under the existing `static/models` file-size range; it's served
  uncompressed to the browser.

### After adding files

The dev server (`npm run dev`) scans `static/models` once at startup via a Vite
plugin (`tooling/catalog-assets.mjs`) to build the asset URL map. **Restart the dev
server** after adding a new `.glb` — it will not be picked up by hot reload.

### Verifying

Run the dev server, open the editor, search the new item by name in the **Objects**
tab, drag it into the plan, and switch to the 3D view to confirm it loads at the
correct size and isn't facing a surprising direction (rotate 90° if it visibly belongs
rotated for how it was authored).

### Listing an item under more than one sidebar category

`FurnitureDef.category` is still the single primary category (it's what's saved to
the furniture manifest and shown as the item's badge color). To also surface an item
under another category pill in the **Objects** sidebar — e.g. a piece that's both
Bedroom and Office furniture — add `extraCategories: ['Office']` to its catalog entry
instead of duplicating the entry. This only affects the sidebar filter/search in
`BuildPanel.svelte`; it isn't part of saved project data and doesn't need touching
anywhere else. See `murphy_bed_desk` for an example.

### Furniture with a click-to-toggle second state

Some items (e.g. `murphy_bed_desk`, folded/desk vs. pulled-down/bed) have two GLB
states the user can click to switch between in the 3D view, flipping back and forth
on every click:

1. Put the second model in `static/models/` same as any other.
2. Map it in **[`furnitureModelFiles.ts`](src/lib/utils/furnitureModelFiles.ts)**'s
   `TOGGLE_MODEL_FILES`, keyed by the same catalog `id` used in `MODEL_FILES` (that
   entry's model stays the default/initial state).
3. That's it — `furnitureModelLoader.ts`'s `createFurnitureModelWithGLB` wires up
   `container.userData.toggleFurnitureVariant()` automatically whenever
   `getToggleModelFile()` returns something, and `ThreeViewer.svelte`'s pointerup
   handler already calls it on click (see "Click to toggle furniture with two states").

The alternate state reuses the *default* state's fit scale rather than being
independently fit to the catalog box (`placeFurnitureModel()` vs. `fitFurnitureModel()`
in `furnitureModelLoader.ts`). This matters when the two states aren't the same size —
e.g. a bed that extends outward when pulled down — since forcing both into the same
box would squash the larger one back down to the smaller one's footprint. Author both
GLBs in the same real-world units/scene so a shared scale factor is physically correct
for both. The catalog's `width`/`depth`/`height` should still describe the *default*
state, since that's what the 2D floor-plan footprint and sidebar thumbnail use.
