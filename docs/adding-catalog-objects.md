# Adding objects or a category to the Objects panel

The built-in objects are part of the app's source. There is no setting or file a user can edit to add
to them; a person's own models go under **Objects → My items** (GLB import), and stay in their project.

To add a built-in object, change these places together. `npm test` and `npm run catalog:check` fail
until they agree.

1. **Catalog entry** in `src/lib/utils/furnitureCatalog.ts`: an id that is never reused, an English
   name, the category, a colour, and width × depth × height in cm. A new `category` string is a new category.
2. **Shape**, one of:
   - a model file: put the `.glb` in `static/models/`, map the id to it in
     `src/lib/utils/furnitureModelFiles.ts`, and record where the file came from and its licence in
     `docs/furniture-provenance.json`. Only files we can prove are freely licensed (CC0 so far) go in.
   - a shape drawn by the app: a 3D builder and a plan symbol, as `src/lib/utils/peopleModels3d.ts`
     and `src/lib/utils/peopleFigures.ts` do for the People category.
   - nothing: the object is then a plain box in 3D and a rectangle on the plan.
3. **Where it appears** in `src/lib/utils/objectTaxonomy.ts`: every object needs a kind ("By type"),
   and furniture also needs at least one room ("By room").
4. **Names**: the item's name in each file under `src/lib/i18n/furniture/`, and for a new category a
   `catalogCategories.*` key in `src/lib/i18n/catalogCategories.ts` and in every file under
   `src/lib/i18n/locales/`.
5. Run `npm run catalog:manifest` to update `docs/furniture-manifest.json`.

The preview picture in the panel is rendered from the object's model file, or for people from the
drawn body, so it needs no image file. Other objects without a model file show a colour swatch.
