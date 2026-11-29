# Local custom furniture models

Open **Objects → My items → My 3D models** and choose a local `.glb` file. Review its preview
and dimensions, give it a name, and optionally enter attribution, license text and
a public HTTP/HTTPS source URL. Choose **Add to project**, then use the saved
model's placement button to place furniture at the center of the current 2D view.
Save the project to persist the change. Cancellation leaves the project unchanged.

The preview supports pointer orbit/zoom and labeled rotation/zoom buttons. The
buttons can be focused with Tab and activated with Enter or Space; **Reset preview
view** restores the original framing. The complete keyboard workflow passed in Chromium and its captured layout was
visually checked. Other browsers and physical assistive technology remain to be
qualified. A device without WebGL can still add a valid
model after validation, but cannot display its preview.

Your model name appears in the canvas, Layers and Properties without translation,
and labels the placed furniture in 2D PNG, SVG, DXF, DWG and PDF exports and in Print Layout,
which make room for the whole name however long it is.
Importing identical bytes reuses the existing model definition and its metadata.
To remove a definition, first delete its placed furniture on every floor, then
choose **Remove model**. An unused source is removed with its definition unless
another retained reference still needs it. Undo can restore the removal; older
saved versions and exported backups retain their copies.

## Supported files

- Static glTF 2.0 binary containers (`.glb`) up to 16 MiB, with nonzero width,
  depth and height. The glTF metre dimensions become project centimetres.
- Embedded PNG, JPEG and WebP textures, up to 32 images, 4096 pixels per side and a
  combined 32 megapixels. WebP textures use `EXT_texture_webp` and may be lossy,
  lossless or extended (with alpha); animated WebP is refused. Core materials and
  `KHR_materials_unlit` are supported.
- Draco-compressed geometry (`KHR_draco_mesh_compression`), as indexed triangle
  lists. This is what most optimised models downloaded from the web use.
- Bounded scene graphs, geometry and decoded resources. A file below the byte limit
  can still exceed these limits and be rejected with a diagnostic. For a compressed
  model the limits apply to the decoded sizes its accessors declare.

External buffers/images, animation, skins, cameras and other extensions are not
supported by this importer, and the diagnostic names the extension. The ones met
most often are Meshopt compression (`EXT_meshopt_compression`, usually with
`KHR_mesh_quantization`), Basis/KTX2 textures (`KHR_texture_basisu`),
`KHR_texture_transform` and the `KHR_materials_*` extensions other than unlit.
Convert these to a supported static GLB in the source application. The original
file remains unchanged: internal geometry preparation is used only for rendering.
Import does not fetch the provenance URL or upload the model. Opening a source link
is a separate user action.

## Compressed models

A Draco primitive is decoded first and turned into ordinary accessors; from there a
compressed model goes through exactly the path an uncompressed one does (accessor
and index bounds, finite values, coordinate range, scene budgets, repacking,
material and texture checks). The decoder is not trusted: the sizes the file
declares are held to the usual budgets before it runs, it must return exactly those
sizes, and what it returns is validated like bytes read from a file. `GLTFLoader`
never sees compressed data.

The decoder is Google's Draco decoder as shipped inside the installed `three`
package (`examples/jsm/libs/draco/gltf/`). The build copies it into the app's own
hashed assets, so it always matches the three version, is served from this origin
and is not in the repository. It is downloaded the first time a page opens a model
that has compressed primitives, never otherwise, and runs in a worker that closing
the import dialog, leaving the 3D view or a 60-second limit per mesh ends. Browsers
without WebAssembly (iOS
Lockdown Mode, some managed browsers) get the same decoder as plain script. The
server sends no Content-Security-Policy today; one would have to allow
`'wasm-unsafe-eval'` in `script-src` and `blob:` in `worker-src`. If the decoder
cannot be fetched, import says so and can be retried; a plan that already contains
such a model still opens, and shows the furniture's footprint box in 3D.

WebP headers are read without decoding (`src/lib/utils/rasterHeader.ts`), under the
PNG/JPEG limits, and the decoded bitmap must match the header. Every browser this
app supports decodes WebP (its own catalog textures are WebP); one that could not
would report that a model texture could not be decoded. When a texture offers both
a WebP image and a PNG/JPEG alternative, the WebP image is used.

What is stored is the file the user chose, not a decoded copy. A decoded copy can be
many times larger than the 16 MiB file limit and would count against the 64 MiB
project budget; its bytes would depend on the decoder version, so the same file
could stop matching itself; and packages are exchanged with the iOS app, which
keeps attachment bytes exactly and does not render GLB models. A web build from
before this support opens such a project unchanged: it keeps the bytes and shows
the furniture's footprint box in 3D, as it does for any model it cannot load.

Projects support up to 64 model definitions. Admission also checks the shared
64 MiB project/history budget, history expansion and available browser quota.
Models share the attachment pool with photos and tracing images.

## Saving and exchanging models

Saved project JSON, library backups and project-package ZIPs retain the original
GLB bytes and SHA-256 digest. Web furniture keeps a `customModelId` reference to
its definition. Package exports store definitions in the retained web sidecar and
the original source under `assets/`; the native plan carries the furniture's shared
footprint and placement. Native furniture rendering remains simplified.

The web package test verifies that native-plan moves, rotation, resizing, floor
changes and instance deletion preserve the model reference and original bytes.
The simulator Swift storage test and a web test of its actual exported ZIP passed
for move, resize, rotation and floor changes. This does not qualify native UI
interaction, native GLB rendering or physical devices. See the
[package contract](project-package-v1.md), [verification record](reviews/2026-09-12-local-model-import.md)
and [remaining work](../NEXT.md) for the exact current evidence.
