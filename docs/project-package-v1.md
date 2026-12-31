# Local project packages, version 1

Choose **Download project package** from the web editor's File menu, or **Export Project Package (ZIP)** in the iPhone review screen. Import using **Import project package** in the web library/welcome screen or **Import Project Package** on iPhone's Home screen. A preview appears before an independent copy is added. Files can be transferred through Files, AirDrop, local downloads or other user-selected file transport; the app never uploads a package to Firebase.

This format carries the current edited plan and its attachments. Full-library backups remain the separate format for all web projects and version histories. Raw iPhone capture datasets remain separate; a dataset with an edited `plan.json` cannot silently reopen the older `room.json`.

## Contents

A flat, versioned package has these entries:

| Path | Meaning |
| --- | --- |
| `manifest.json` | `{ "format": "openplan3d-project", "version": 1, "producer": "web" or "ios", "title": "…" }` |
| `plan.json` | Current native iPhone `PlanDocument`, in metres; original unknown fields retained |
| `web.json` | Optional original web project, in centimetres, with its native IDs/unknown fields; never embeds `projectPackage` recursively |
| `baseline.json` | Required with `web.json`: the native projection at the last web export, plus optional tracing-image floor/checksum metadata |
| `mapping.json` | Required with `web.json`: `entries` maps native UUIDs to the original web element/floor IDs |
| `assets/<relative filename>` | Referenced photos/tracing image and retained original attachment bytes |

Both producers also write a derived `statistics` object inside `plan.json`
(`version` 1, `units` "metres", `totals`, per-level `levels`, per-room `rooms`
with `floorArea` omitted when unmeasured, and `costs`). In a web export a
room's `floorArea` (and `livingArea`) leaves out the opening a building stair
cuts in that floor, as the editor's own figures do; the native app does not
know building stairs and states the whole room. The stored room `area` in
`web.json` is the centre-line area and is never reduced. One known difference
remains: the assistant handoff states a room's ceiling area as its floor area,
so a room with a stair opening in its floor is given a ceiling smaller by the
opening, and the room below, whose ceiling has the hole, a whole one. Telling
them apart needs a second per-room figure in `statistics`, which is a format
change and was not made. It is computed from the
plan on every export and replaces any carried copy; importers ignore it, the
web `baseline.json` never includes it, and native editor saves drop it. Room
areas use each app's interior-face measurement (wall footprints excluded), so
scripts and assistants can quote areas without re-implementing the room fill.
Prices carry no currency.

All three web-return files must occur together. Web exports always include them. Native exports preserve them byte-for-byte while replacing `plan.json` with the current edits. Native import retains the original JSON separately from normal editor saves, so unknown fields survive; recognized fields that the user clears are removed when exporting again.

Web elements can have a `details` object for shared item metadata. Explicit `null` values clear retained optional native values; an empty `photos` array detaches all item photos. `attachmentNames` on the project retains readable labels for web-added files. Native output uses the existing PlanDocument fields and photo filenames, so the package format remains version 1.

`details.link` is an optional store link on any element that has details (walls, doors, windows, furniture, rooms): where the item can be bought. It must be an `http://` or `https://` address of at most 2048 characters with a host and without a user name or password; a file with any other value is refused when opened. It is web-only: it travels in project JSON and in the package's `web.json`, is never written to `plan.json`, and clients that do not know it keep it as an unknown field. The editor shows it as a link that opens in a new tab and never fetches the address itself.

The web stores a flat `projectPackage` extension on the imported project containing the latest native source, identity map and base64 attachment bytes. Local project JSON and full-library backups retain it. The next package export removes this extension from `web.json`, preventing recursive snapshots. Native storage keeps retained files under the session's `.openplan-package` directory. Retained original attachments may include files no longer shown by the receiving editor; both export interfaces disclose this.

## Local custom models

Static GLB import retains web `customModels` definitions, furniture `customModelId`
references, provenance and SHA-256 metadata in `web.json`. Original GLB bytes live
under `assets/` with the other retained attachments. The shared native furniture
projection carries placement, angle, floor and footprint; native previews remain
simplified. This does not introduce a new package version or native GLB renderer.
The stored bytes are always the file the user chose. That file may use
`KHR_draco_mesh_compression` and `EXT_texture_webp`; a reader that cannot decode
them keeps the bytes and shows the footprint. See
[local custom models](local-custom-models.md#compressed-models).

The web bridge tests cover native-plan edits while retaining model references and
source bytes. The dedicated simulator Swift import/edit/export test passed; a web test of its
actual ZIP also passed for move, resize, rotation and floor changes. Native UI
interaction and physical-device qualification remain open. Use the [model guide](local-custom-models.md) for import
limits and the [verification record](reviews/2026-09-12-local-model-import.md) for
current native-return evidence.

## Fidelity and editing limits

Shared edits include wall endpoints, thickness and uniform height; door/window geometry and common styles/orientation; furniture placement, angle, footprint and measured height; floor names; room names/label positions/colors; plan notes and placed text; and the shared floor's supported tracing image. Element mappings preserve identities across moves and IDs that are not native UUIDs. Unit conversion retains fractional dimensions.

New web exports mark `baseline.json` with `openplanItemDetailsVersion: 1`. For legacy exports without that marker, the current native metadata overrides stale detail fields retained by older web clients. Unknown marker versions are rejected before persistence.

Web returns compare the current native projection with its saved baseline and apply only changed shared properties to `web.json`. Unchanged web fields therefore survive, including floor elevations, curves, sloped wall heights, textures, stairs (with a custom height, a flip, a closed opening `closedAbove`, or the type `winder` and its `winders` count), columns, dimensions, groups, custom imagery, mirrored/scaled furniture and unknown extensions. A changed native wall height sets both endpoint heights on return. Furniture dimension changes account for existing web scale/mirroring on all three axes. Unknown native materials/styles and other fields remain in the native source. Unchanged native defaults and pin-vs-styled-label choices remain unchanged on web return exports.

The catalogs and feature sets are not yet identical. iPhone displays straight, uniform-height walls and simplified furniture; it does not edit web floor elevations, wall curves/slopes, arbitrary web opening styles or web-only annotations. Unsupported furniture uses a basic web preview while retaining its original native category. Room labels without a detected enclosure remain preserved, though the web cannot draw an enclosed room fill for them. Photos, per-item notes, furniture/opening prices, room ceiling overrides/classification and wall construction materials are editable in the web Item details panel and on iPhone. Rooms can be selected from Layers, including retained native labels without a detected enclosure. Construction material and room ceiling metadata travel to iPhone; web wall colors, textures and endpoint heights remain separately editable. The import previews disclose these limits. Use the current web release to edit these fields; older releases retain them but do not provide their editing controls.

One PNG/JPEG/GIF tracing image maps to the native underlay, including its rotation and optional floor ownership. A new web package selects the first floor; a retained package follows the existing owner, including after floor reordering or renumbering. The optional underlay `angle` is clockwise radians; omission means zero. Native preview rotates around the image center. Changed native placement, width or angle updates the corresponding web image; other floor images, opacity and locking remain in the web source. Older native clients may display the underlay without rotation while retaining its package data. Unsupported native image formats remain attached for iPhone without a web preview. Active web images must be embedded raster data; external/blob/SVG references are rejected before package import/export rather than fetched. No model or attachment is uploaded as part of exchange.

## Validation and persistence

The ZIP profile follows [PKWARE's ZIP specification](https://pkware.cachefly.net/webdocs/casestudies/APPNOTE.TXT), using stored regular files with CRC32, one disk, UTF-8 names, and no data descriptors, extra fields, ZIP64, comments, encryption or compression. This intentionally narrow profile is generated by both clients without adding a production dependency. General third-party ZIP repackaging is unsupported; export a new package from OpenPlan3D.

Both readers enforce 64 MiB total, at most 512 entries, 32 MiB per JSON document and bounded nesting. They reject duplicate JSON keys (including escaped spellings), case-insensitive duplicate paths, traversal, file/directory collisions, symlinks, reserved session filenames, inconsistent local/central headers, bad CRCs, unsupported versions and missing required attachments. Native plans need finite valid dimensions, unique identities and valid opening parents. Coordinates and dimensions are bounded to 10,000 metres, wall thickness to 10 metres, floor indices to ±1000 and angles to ±100,000 radians before drawing; the plan contains at most 5000 mapped elements/floors. Identity maps cannot contain duplicate native or target identities. Broken web-return data is never silently treated as a fresh native capture.

Web preview performs no persistence or editor changes. Import uses the existing atomic multi-store restore transaction, with a fresh project ID and an Imported copy name; quota failure/cancellation rolls the batch back. Native import stages all session files under a hidden temporary directory, then publishes the complete session by renaming it. Cancellation or write failure removes staging and leaves existing sessions intact. Success is recorded before a later library refresh, so a refresh failure does not offer to duplicate the import.

## Local photos and saved versions

Add JPG/PNG photos from Item details. Inputs are limited to 8 MiB, 24 megapixels and 12,000 pixels per side before decode. Already small valid photos retain their original bytes; larger photos become JPEG copies at most 1600 pixels on their longest side and 512 KiB. Matching bytes reuse an existing attachment, including aliases in imported packages. Existing imported formats remain retained; previews are offered for bounded JPG/PNG data and originals can be downloaded locally. No external image URL is fetched.

Removing a photo from an item detaches its reference but keeps the original file. Retained attachments can be reused on another item. Explicit **Delete file from project** requires an unused file, discloses that original features may refer to it, removes the current asset and stale recognized native references, and omits it from future exports. Other projects, older saved versions and already downloaded packages retain their copies. Undo restores the removal while the undo step is available.

New photos are admitted against a 64 MiB budget covering the current project and the larger of its existing history or ten future versions; available browser quota is also checked when estimates are available. These are preflight estimates, not a replacement for atomic saves. On quota failure the saved plan and versions remain intact, while the current draft can be downloaded as JSON and saving retried.

Version-history records with package attachments now use `{format: "openplan3d-history", version: 2, snapshots, assets}` internally. A snapshot wrapper holds the original snapshot fields and optional filename-to-pool references. Identical immutable bytes share one entry across versions. Readers hydrate standalone project JSON for restoration; missing references or expansion over 128 MiB are rejected before allocating all copies. Unused pooled bytes disappear only as their last saved version expires. Legacy array records remain readable, and the next successful version save converts histories that contain attachments. Ordinary histories without attachments keep the array representation. Full-library backup version 1 carries the history record intact, and current restoration rebinds project IDs and rebuilds the pool atomically. Older web releases cannot read the new history record and retain it as recovery data; refresh those tabs before using version history. Damaged histories remain available in backups and are never replaced by a pruning retry.

Undo/redo retains at most 50 steps and approximately 32 MiB of serialized strings per direction, always keeping the latest step for an existing oversized project. Large projects may therefore have fewer undo steps. Saved versions remain separate from undo history.

## Fields the editor does not know

A host app or a fork may add its own fields to the web project (the JSON export and `web.json`): on
the project itself, on a floor, or on a wall, door, window or other element. The editor does not
read them and does not show them, but it keeps them: they survive opening the file, editing,
undo and redo, saving, the JSON export and the package's `web.json`. For example, a file whose
`site` has a `referenceHeight` comes back with it unchanged, and so does any field the editor
does not read inside something it does read (`ifcClass` or `links` in a building, a field of a
floor's `roof` other than the four it reads).

What to expect:

- Unknown fields are not validated. A later editor version may start using a name; pick names
  that are unlikely to collide, or tell us in an issue which ones you use. A name that starts
  with `x-` is safe: the editor will never define a web project field with that prefix
  ([embed mode, Extensions](embedding-v1.md#extensions)).
- A copy carries them along: a duplicated element or a floor added as a copy has the same unknown
  fields as its source, including any ID stored inside them.
- Deleting an element deletes its unknown fields with it.
- They stay in the web project only. They are not written to the native `plan.json`, the handoff
  file or the interchange format.
- A known field with an invalid value is still rejected when the file is opened. The fields of
  [several buildings](#several-buildings-on-one-plot) are the exception: they are read forgivingly.

`tests/project-unknown-fields.test.ts` holds this rule.

## Several buildings on one plot

Optional fields of the web project (JSON export and `web.json`), first written by an outside host
(issue #176). The editor reads and shows them; it does not yet create or change buildings, the
plot or roofs. `tests/fixtures/plot-two-buildings.openplan.json` is the reference example.
For how these parts are called in IFC, see the [IFC word list](ifc-words.md).

| Field | Meaning | The editor |
|---|---|---|
| `buildings: [{ id, name, … }]` | The buildings on the plot, in order. Absent or empty: the project is one building, as before. | Reads `id` and `name`. An entry is used when it is an object with a nonempty text `id`; any other entry is passed over. A `name` that is not text counts as no name ("Building 2"). Other fields in an entry (`ifcClass`, `links`, …) are kept, not read. Never adds, removes or reorders entries. |
| `floors[].buildingId` | The building the floor stands in. | Reads it. Absent, empty, `null` or not text: the first building. The site's `id`: the plot's own floor. Anything else: listed under "Other floors", and kept. Writes it on a floor it adds in a building whose floors name it; a floor added where the active floor has no `buildingId` gets none. |
| `activeBuildingId` | The building last shown. | Not read: any value opens. Written (as text) whenever the active floor changes, in a project that has `buildings`: the active floor's `buildingId`, or the first building's `id` for a floor without one. When the file's `activeBuildingId` and `activeFloorId` disagree, `activeFloorId` decides what is shown. A change of view, like `activeFloorId`: no undo step, saved with the next save. |
| `site` | The plot: `id`, `name`, `boundary`, `referenceHeight`, … | Kept as a whole, never changed and not validated. Reads `site.id` and `site.name`, to list the plot's floor under its name, and `site.boundary`, to draw the plot's outline ([below](#the-plot-boundary-and-simple-roofs)). `referenceHeight` and everything else in it is kept, not read. |
| `floors[].roof` | A simple roof over the floor's walls: `{ shape, pitch, overhang, ridge }`. | Reads these four values and draws the roof in 3D ([below](#the-plot-boundary-and-simple-roofs)). Kept as written and never changed, other fields in it included. A floor the editor adds has no `roof`. |

Reading these fields is forgiving, because they were a host's own before the editor read them: a
file that opened then opens now. A value of the wrong shape is passed over as if it were absent and
is kept as written, `null` included: `buildings` that is `null` or not a list (the project is then
one building), an entry that is not an object or has no text `id`, a `name` or `buildingId` that is
not text. The editor does not tidy such values away; `activeBuildingId` alone is replaced, the next
time the active floor changes. Only two things are refused when the file is opened, since the editor
could not show them truthfully: two usable entries with the same `id`, and more than 500 entries.
Nothing in `site` or in a `roof` is ever refused: what the editor cannot use there is not drawn.

All floors of all buildings share one coordinate system. `floors[].level` and `elevation` count
within a building: a floor added to a building gets the next level of that building.

These fields stay in the web project. The native `plan.json`, the handoff file and the interchange
format have no buildings, no plot and no roofs: every floor is written as a storey, and floors that
share a level get the next free story index, in file order (in the example: plot 0, house 1,
garage 2, walkway 3).

### The plot boundary and simple roofs

The editor reads `site.boundary` and `floors[].roof` and shows them. It does not write them, and it
has no tool that changes them: whatever a file holds in `site` and in each `roof` comes back
unchanged, also a value the editor could not use and fields it does not read (`referenceHeight`,
a host's own additions). A project without these fields behaves as before and gains nothing.

**`site.boundary`** is the plot boundary: a list of `{ x, y }` points in plan centimetres, in the
one coordinate system that all floors of all buildings share. It is one closed outline; the last
point joins the first, and a file may repeat the first point at the end.

- Shown in 2D as a thin dash-dot outline under the walls, on every floor of every building and on
  the plot's own floor. **Element List → Also show → Plot boundary** hides and shows it; the row is
  there only when the project has a boundary, and the choice lasts until the page is reloaded,
  like **Room Labels** and **Floor Below**. It cannot be selected, moved or snapped to, and rooms
  are not traced from it.
- **Show whole plan** and the first view of a floor hold the boundary while it is shown, so a plot
  whose floor has no walls is not an empty view.
- Shown in 3D as a dashed line on the ground (height 0) while **Show All Floors Stacked** is on.
- Not in the PNG, SVG, PDF, DXF and print exports. They show the active floor alone, without the
  boundary, as they show it without the floor below and the other buildings' grey walls.
- No boundary is drawn when `site` or `boundary` is absent or `null`, `boundary` is not a list, any
  entry is not an object with two finite numbers `x` and `y` within ±1,000,000 cm, there are fewer
  than three different points or more than 5000 entries, or the outline encloses no area. One
  unusable entry means no outline at all: an outline with a corner left out would mislead. Other
  fields of a point (a height, a name) are kept, not read.

**`floors[].roof`** is a simple roof over that floor's walls, set by a few values rather than drawn:

| Value | Read as | When it cannot be used |
|---|---|---|
| `shape` | One of `gable`, `halfHip`, `hip`, `shed`, `flat`, `pyramid`, `mansard`, spelled exactly so. | No roof is drawn. |
| `pitch` | Degrees above the horizontal, 0 to 80. `flat` ignores it. | Absent, not a number or out of range: no roof is drawn (except `flat`). |
| `overhang` | Centimetres past the outer wall faces, the same on every side, 0 to 500. | Absent, not a number, negative or larger: no overhang; the roof is still drawn. |
| `ridge` | `"x"` or `"y"`: the plan axis the ridge runs along. | Anything else: along the longer side of the roof (along x on a square). |

- **Where it stands.** On the axis-aligned rectangle around the outer faces of the floor's walls
  (wall thickness included, at least the 15 cm the 3D view draws a wall with), grown by `overhang`
  on every side. An L-shaped floor therefore gets one roof over its bounding rectangle, and so does
  a building that stands at an angle to the plan's axes. A floor without walls has no roof.
- **How high.** The eaves are at the top of the floor's highest wall, above the floor's own
  elevation. The roof is a closed solid with a flat underside at the eaves.
- **Shown** in 3D while **Show All Floors Stacked** is on, in one fixed roof colour over the active
  floor; over every other floor it is grey and translucent or solid, like that floor's walls. A
  **Roofs** button beside **Other floors** hides and shows the roofs; it is there only when the
  project has a roof to draw. A click passes through the active floor's roof to what stands below
  it; the roof of another floor stops a click when that floor is drawn solid, as its walls do. The
  3D view of one floor alone draws no roof, so the rooms stay in view. Nothing is drawn in 2D, and
  the 2D exports are unchanged. **Export Blender Scene** includes the roofs that are shown.
- A roof belongs to the floor that carries it. A floor added above it in the editor does not move it.

| `shape` | What is drawn |
|---|---|
| `gable` | Two slopes meeting at a ridge along `ridge`, with a vertical gable triangle at each end. The ridge is tan(`pitch`) × half the span across the ridge above the eaves. |
| `halfHip` | A gable roof whose two gable ends are cut off over the top third of their height by a small hip at the roof's own pitch. |
| `hip` | Four slopes of one pitch. The ridge runs along the longer side and is shorter than the roof by half the span at each end; on a square plan the roof is a pyramid. `ridge` is not used. |
| `shed` | One slope. The high edge runs along `ridge`, tan(`pitch`) × the whole span above the eaves, on the side with the smaller coordinate across it: the top edge of the plan for ridge `"x"`, the left edge for `"y"`. |
| `flat` | A slab 20 cm thick. `pitch` and `ridge` are not used. |
| `pyramid` | Four triangles meeting at one apex over the centre, tan(`pitch`) × half the shorter side above the eaves; on a plan that is not square the two end faces are less steep than `pitch`. `ridge` is not used. |
| `mansard` | `pitch` is the steep lower slope, on all four sides. It rises 200 cm to the break (less on a small or shallow roof: it runs in no further than a quarter of the shorter side), and a low hip of 15° (never steeper than `pitch`) closes the top. `ridge` is not used. |

Any shape with `pitch` 0, or so shallow that it would rise less than 1 cm, is the flat slab.

**What is assumed.** The host named these fields and gave one example; it has not confirmed the
details. Everything the editor assumes is set in `src/lib/utils/plotSite.ts`, which carries this
list in the same order, so a correction is made in one place (two rules of geometry, 6 and 9, are
carried out next to it in `roofGeometry.ts`):

1. `site.boundary` is a single outline of `{ x, y }` points in plan centimetres, closed by joining
   the last point to the first. Holes, several outlines and curves are not read.
2. `pitch` is in degrees (not a percentage or a ratio; `pitchSlope`), and is valid from 0 to 80
   (`MIN_ROOF_PITCH`, `MAX_ROOF_PITCH`).
3. `overhang` is in centimetres (`ROOF_OVERHANG_UNIT`), is measured from the outer wall faces, is
   the same on all four sides, and is at most 500 (`MAX_ROOF_OVERHANG`).
4. `ridge` names the plan axis the ridge runs *along* (not the axis it crosses), and without it the
   ridge runs along the longer side. It turns `gable`, `halfHip` and `shed` only (`RIDGE_SHAPES`).
5. The seven shape names are spelled as in the table (`ROOF_SHAPES`); other spellings are not drawn.
6. The eaves are at the top of the walls of the floor that carries the roof, and the roof covers
   the bounding rectangle of that floor's walls (`eavesHeight`, `roofFootprint`).
7. `shed`: which side is high is not given. The editor picks the smaller coordinate across the
   ridge (`SHED_HIGH_SIDE`).
8. `halfHip`: the size of the small hips is not given. They cut off the top third of the gable
   (`HALF_HIP_SHARE`).
9. `hip` and `pyramid` slope alike on all four sides; a `pyramid` on a plan that is not square
   takes `pitch` for its faces on the longer sides (`roofSolid`).
10. `mansard`: `pitch` is the lower slope. The break height (`MANSARD_BREAK_HEIGHT`, 200 cm), how far
    the lower slopes may run in (`MANSARD_MAX_RUN_SHARE`, half of half the shorter side) and the top's
    pitch (`MANSARD_TOP_PITCH`, 15°) are the editor's own.
11. A flat roof is 20 cm thick (`FLAT_ROOF_THICKNESS`).

`tests/plot-site.test.ts` holds the reading rules and that the fields are kept,
`tests/roof-geometry.test.ts` the size and height of each shape, `tests/viewer3d-plot.test.ts` the
3D scene, `tests/plot-exports.test.ts` that the 2D exports are unchanged, and
`tests/browser/plot-boundary-roofs.spec.ts` what the user sees.

## Contract fixtures and release verification

Matching `native-project-package.zip` and `web-project-package.zip` fixtures live in both test suites. Native XCTest imports the real web package, edits it, and exports a `swift-return-project-package.zip` attachment. The web suite imports that actual Swift output and asserts both edits and retained web-only data. Additional tests cover unknown fields, attachments, deleted metadata, cross-floor moves, tracing placement, quota retry, cancellation, corrupt archives and independent copies. Browser CI covers desktop/390 px import, metadata edits, optimized/reused photos, undo/redo, item detachment and explicit file deletion, save/reload, ZIP and library exports, quota recovery, stale image decoding and 3D with no external network requests. `web-metadata-package.zip` is imported and edited in XCTest; the actual `swift-metadata-return.zip` verifies native edits and cleared metadata in the web suite.

Simulator builds/tests validate code and local persistence. Physical-device Files/AirDrop delivery and LiDAR capture remain explicit release work, tracked in [openplan3d-ios#47](https://github.com/laanlabs/openplan3d-ios/issues/47). This format does not change upload quotas, Storage rules, billing configuration or native distribution status.

## Furniture reflection

The current development implementation adds optional boolean `mirrorX` and
`mirrorY` fields to native furniture records. They reflect local width/depth axes
before the stored angle is applied. Missing fields in standalone native plans
mean no reflection. The native Mirror action toggles X without changing the
angle, and duplication retains both flags. Native glyphs and SceneKit transforms
apply the reflection; neutral mesh exports reverse face winding when needed.

Web package export derives these flags from the signs of `scale.x` and `scale.y`.
Native footprint dimensions already include the absolute web scale. On return,
edited signs preserve web scale magnitudes and Z scale; footprint edits still
divide out the retained magnitude. Reflection and resizing therefore compose
without flattening the web scale or changing its physical size accidentally.

When a returned package has a saved baseline, an omitted reflection flag inherits
that baseline's value. This protects files saved by older native encoders that
drop unknown fields. An explicit `false` removes reflection. New objects without
a matching baseline use the standalone default. Non-boolean values are rejected.
These optional fields do not change package format version 1.

Standalone RoomPlan export carries reflection in its transform matrix. Import
derives heading from local X and represents a negative planar determinant as a
Y reflection. This preserves planar orientation, although the resulting angle
and choice of reflected axis may differ from the original decomposition. Package
returns preserve the independent stored angle and axis choices.

Qualification is in progress: package, web RoomPlan, native reflection coding,
RoomPlan round-trip and export-winding tests pass. Asymmetric-render and live
UI verification are tracked in `NEXT.md`. These
changes do not claim App Store release or physical-device qualification.

## Furniture height

Native furniture may carry an optional positive `height` in metres (maximum
10,000). Native RoomPlan import retains the measured vertical dimension; saved
plans, duplication, SceneKit preview, RoomPlan export and package merging retain
it. Older native plans without height keep their category-default appearance.

The web projection converts an explicit height to centimetres. Web package
export includes absolute Z scale in the physical height. Native height edits on
return divide out that retained scale, preserving independent web dimension and
scale values. For example, 91 cm at Z scale 2.5 exports as 2.275 m; a native edit
to 3.125 m returns as 125 cm with Z scale still 2.5. An omitted height in an older
native return inherits the saved baseline, preventing unintended flattening.

An unchanged standalone native record without height stays without height on
re-export. Flat catalog symbols whose catalog height is zero omit the native
height rather than emitting an invalid zero; their web definition remains in
`web.json`. Native previews still use simplified category geometry for symbols.
No package version change is required.

Web furniture `elevation` (height of the item's bottom above its floor, cm) has no
native slot. It stays in `web.json` and survives package returns like other
web-only fields; iPhone previews draw the item on its floor.

Web wall `locked` (boolean, absent = unlocked; the web editor refuses to move, resize,
reshape or delete such a wall) has no native slot either. It stays in `web.json`; a
wall moved on iPhone still returns with its new geometry and its lock.

Web wall, door and window `phase` (`"existing"`, `"demolish"` or `"new"`, absent =
`"existing"`) records renovation phase (existing / demolition / new construction). It
has no native slot either: it stays in `web.json` and survives package returns;
`plan.json` does not carry it, and older clients ignore it or keep it as an unknown field.

Web room `wallColor` (`#rgb` or `#rrggbb`, absent = none) has no native slot either. In
the web editor's 3D view it paints the sides of the room's walls that face the room; a
wall side with a colour or texture of its own keeps it. It stays in `web.json` and
survives package returns, also for a room renamed on iPhone. `plan.json` carries only
the room colour (`colorHex`, the web `color`, which tints the room on the plan), and the
iPhone app does not show wall colours. Text in the field that is not a hex colour is
kept and paints nothing.

Web project `north` (`{ angle, showArrow?, position? }`: the north direction in degrees
clockwise from the plan's up direction, 0 ≤ angle < 360, whether its arrow is shown
(absent = shown) and where the arrow is in plan centimetres (absent = automatic)) has no
native slot. It stays in `web.json` and survives package returns; `plan.json` does not
carry it and the iPhone app draws no north arrow.

Web project `savedViews` (saved 3D views, issue #182) has no native slot. It stays in
`web.json` and survives package returns; `plan.json` does not carry it and the iPhone app
ignores it. Absent or empty = no saved views. Each entry:

| Field | Type | Meaning |
|---|---|---|
| `id` | nonempty text, unique in the list | Given when the view is created (`view-` and eight characters from `0-9a-z`) and never changed afterwards: renaming and updating keep it. Hosts may refer to a view by it. |
| `name` | nonempty text | Shown in the list. The editor writes one line of at most 60 characters. |
| `floorId` | text | The `id` of the floor the view belongs to. |
| `mode` | `"walk"` or `"orbit"` | `walk`: standing at eye height in Walkthrough Mode. `orbit`: the outside view. |
| `position` | `{ x, y, z }` | Where the camera is. `x` and `y` are plan centimetres as on the 2D plan; `z` is the height in centimetres above the surface of the view's floor. Each within ±1,000,000. |
| `target` | `{ x, y, z }` | The point the camera looks at, same units. In `orbit` it is also the point the view turns around; in `walk` the editor writes a point 100 cm ahead. Must differ from `position`. |
| `fov` | number, 10–120 | Vertical field of view in degrees. The editor writes 50. |
| `allFloors` | boolean, optional | `true` = every floor is shown stacked. Absent = the view's floor alone. |
| `otherFloors` | `"translucent"` or `"solid"`, optional | How the other floors are drawn while stacked. Absent = translucent. Written only with `allFloors`. |
| `seeThroughWalls` | boolean, optional | `true` = walls are drawn see-through. Absent = solid. |

Reading is lenient where a file is merely unusual, and the editor then writes the file back
as it read it:

- `"savedViews": null` is read as absent.
- A `name` is brought to the editor's form: line breaks and runs of spaces become one space,
  the ends are trimmed, and anything after 60 characters is cut. A name that is blank after
  that is refused.
- More than 100 entries: the first 100 in file order (after the entries of missing floors
  are dropped, see below) are kept and the rest are dropped. Every entry is still checked.
- A `walk` view whose `position.z` is outside 80–220 cm (the Eye Height slider) is kept in
  the file as written and shown at the nearest height in that range, looking in the same
  direction.
- A view's eye height and `fov` apply while the view is shown. The user's own eye height and
  field of view return when they leave it: on leaving or entering Walkthrough Mode, Top-Down
  View, a change of floor, opening another view, or leaving 3D. Turning the outside view by
  hand keeps the view's `fov`.

A file with an entry that breaks the table's rules is refused, like any other invalid element. One
exception: an entry whose `floorId` names no floor of the project is dropped when the file is
read, because a floor can be deleted on iPhone while `web.json` still lists its views. The
editor removes a floor's views when the floor is removed. Fields it does not know are kept on
the entry. Heights are measured from the floor's surface, so a view stays right when floor
elevations change. In a walking view the eye height is `position.z`; a view that looks
straight up or down comes back without its compass direction.

Native focused tests and web package/category tests pass. Actual cross-platform
UI/package height qualification and broader regression results remain tracked in
NEXT and STATUS; the reflection qualification does not prove height qualification.

## Furniture category display contract

Both web import paths share display aliases; exact web catalog IDs win over
size heuristics. Native `bed` uses a twin/queen preview by footprint width,
`refrigerator` maps to `fridge`, `sink` to `sink_b`, and `washerDryer`/`washerdryer`
to `washer_dryer`. Unknown categories get a neutral `imported_object` preview
with the original string in `sourceCategory`; stairs get a procedural stair
preview, separate from editable building stairs. No extra models are downloaded.
iPhone display aliases resolve the supported web bed/appliance/sofa and
chair/table/storage variants without changing the saved category.

New `baseline.json` includes `openplanFurnitureCategoriesVersion: 1`; local web
package state includes `furnitureCategoriesVersion: 1`. Unknown versions are
rejected on package import/export. Legacy unmarked chair fallbacks are upgraded
on package re-import and when reading saved projects, JSON or history copies.
The retained source category and original width choose the preview, preserving
edited footprints and explicitly different catalog choices. Reads and exports
work on copies; raw library/history recovery bytes remain intact. Normal saves
persist the existing category marker so later chair replacements remain explicit.
Unsupported markers and ambiguous retained identities are left unchanged on local
read; package export rejects them with recovery guidance. Old RoomPlan chairs
without retained source categories cannot be reconstructed. Existing native categories, IDs and unknown
fields survive unchanged returns. A deliberate catalog replacement changes the
category; original unknown names are used only for the neutral preview.

The shared `furniture-categories.json` fixtures and actual
`swift-native-categories-return.zip`/`swift-web-categories-return.zip` outputs
verify this contract. Package format version remains 1. Native 3D remains a
simplified category-sized preview rather than the web's full model catalog.

## Room boundaries and floor openings

Native room records may include `boundaryWallIDs` (an array of native wall UUIDs)
and `floorOpening` (an optional boolean). Web exports use existing wall mappings
for the boundary references. Explicit boundaries take precedence over label-point
matching, so nested rooms can share a label center without exchanging metadata.
Unmatched explicit boundaries remain unassociated; old point-only labels use the
smallest enclosing footprint. Both optional fields can be cleared on export.

Native Codable documents and package merges retain these fields through edits.
Web and native edited-plan 3D geometry honor the opening flag. Native Room
Properties can edit it; native labels/statistics report zero usable area and
canvas/SVG omit the marked room's fill. Native areas/fills use a raster seed
inside an explicitly associated boundary, excluding nested faces, independently
of the label position. Legacy labels without boundary IDs still use their center.
These additive optional fields do not change package format version 1.

### Optional tracing-image floor ownership

`plan.underlay.level` is an optional integer floor index from -1000 through 1000.
Omission retains legacy plan-wide native display. Newly imported native traces
belong to the active floor; new web packages assign the shared image to its
exported floor. Older clients may ignore this field and show the image globally.
The native editor still supports one tracing image. Additional web floor images
remain in `web.json`. Floor identity preserves ownership when web floors are
reordered or renumbered; image-only owned floors are included on import.
