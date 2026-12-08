# Embed mode, version 1 (draft for review)

**Status: proposal. Nothing in this document is built yet.** It writes down the
message format and the rules agreed in issue #175, so a host (DomusVox is the
first) can check them against its own code before the editor changes. Points
that are still open are listed under [Open questions](#open-questions).

Embed mode lets a host page show the editor in an `iframe`, hand it one plan,
and receive that plan back as it changes. The user never downloads a file from
one app to upload it into the other.

## Who may embed

Embed mode is for **self-hosted copies** of the editor only.

- It is off unless the server is started with `PUBLIC_EMBED_ALLOWED_ORIGINS`,
  a comma-separated list of origins, for example
  `https://home.example,https://nas.local:8443`. The word `self` in the list
  stands for the editor's own origin (the sub path case below).
- With the variable unset, `?embed=1` changes nothing and every message
  described here is ignored. app.openplan3d.com never sets it, so the public
  site never accepts a plan from another page.
- Entries are exact origins (scheme, host, port). There are no wildcards.

### Framing

Today the editor sends no framing rule, so any page can put it in a frame. With
embed mode the server sends `Content-Security-Policy: frame-ancestors …` on
every page:

- the allowed origins, when `PUBLIC_EMBED_ALLOWED_ORIGINS` is set;
- `'self'` otherwise.

This also changes the public site: other sites can no longer frame it.

### Sub path

A host can serve the editor under a path of its own origin (DomusVox uses
`/plan`), so host and editor share one port, one certificate and need no CORS.

- Build the editor with `OPENPLAN3D_BASE_PATH=/plan`. The path is fixed at
  build time; one build serves one path.
- Start it with `PUBLIC_EMBED_ALLOWED_ORIGINS=self`.

A separate origin for the editor works the same way; list the host's origin
instead of `self`.

On a shared origin the browser gives host and editor the same storage. The
editor keeps embedded plans apart from its own library (see
[Storage and identity](#storage-and-identity)), but it cannot protect its
storage from the host's own scripts. A host that wants that separation needs a
separate origin.

## Starting

The host opens `<editor>/editor?embed=1` in an `iframe`.

The editor enters embed mode only when all of these hold:

1. `embed=1` is in the address;
2. the page is inside a frame;
3. `PUBLIC_EMBED_ALLOWED_ORIGINS` is set.

Otherwise it behaves as it does today. In embed mode it opens nothing from the
browser's library. It shows "Waiting for the plan…" until the first `load`.

## Messages

Everything goes through `window.postMessage`. Every message is a plain object:

```json
{ "type": "openplan3d", "version": 1, "kind": "…" }
```

Rules for both directions:

- **Data only.** Messages carry JSON values. Nothing in a message is run as
  code, inserted as HTML or used as an address to load a script from.
- **Unknown fields are ignored**, so either side can add fields later without a
  new version.
- **The editor listens only to its parent.** A message is handled only when it
  comes from `window.parent` and its origin is in the allowed list. Everything
  else is dropped without an answer.
- **The editor never posts to `*`.** `ready` is posted once to each allowed
  origin; the browser delivers it only if the parent has that origin. All later
  messages go to the origin the first accepted `load` came from.
- The host should check `event.origin` and `event.source` in the same way.

| Direction | `kind` | When |
| --- | --- | --- |
| editor → host | `ready` | the editor listens |
| host → editor | `load` | the host hands in a plan |
| editor → host | `loaded` | the plan was accepted and is on screen |
| editor → host | `changed` | the plan was saved and differs from the last one sent |
| editor → host | `done` | the user chose **Done** |
| editor → host | `error` | a message from the host was refused |

`loaded` is not in the issue's list. It is the counterpart of `error`, so a
host knows a `load` went through without waiting for the first `changed`.

### `ready` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "ready", "versions": [1] }
```

Sent once after the page has loaded and again after every full reload of the
frame. `versions` lists the message versions this editor understands. The host
should add its listener before it sets the frame's address, and send `load`
only after `ready`.

### `load` (host → editor)

```json
{
  "type": "openplan3d", "version": 1, "kind": "load",
  "requestId": "a1",
  "id": "house-42-ground-plan",
  "name": "Musterstraße 5",
  "project": { "…": "as File → Download JSON writes it" },
  "settings": { "language": "de", "theme": "dark", "wallMeasure": "edge" },
  "done": true
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `project` | one of the two | A web project, as **File → Download JSON** writes it (centimetres). |
| `plan` | one of the two | A plan in the [handoff format v1](handoff-format-v1.md) (metres). The editor turns it into a new project, as **Import JSON** does. |
| `id` | no | The host's name for this plan: 1 to 128 characters from `A–Z a–z 0–9 . _ -`. With the same `id` on every visit, Version History survives visits. |
| `name` | no | Shown as the project name. When given, the user cannot rename the project. |
| `settings.language` | no | `en`, `pt`, `de`, `fr`, `es`, `ja`, `ko` or `zh`. |
| `settings.theme` | no | `light`, `dark` or `system`. |
| `settings.wallMeasure` | no | `centerline` or `edge`. |
| `done` | no | `false` hides the **Done** button, for a host with its own way back. Default `true`. |
| `requestId` | no | Any short text; returned in `loaded` or `error`. |

- The plan goes through the same validation as an imported file
  (`readProject()` for `project`, `validateRoomPlan()` for `plan`). A plan that
  fails changes nothing: the editor keeps what it showed and answers `error`.
- `settings` apply to this visit. They are not written to the user's stored
  settings, and the user can still change language and theme while the frame is
  open.
- A second `load` replaces the plan on screen. What the user had drawn is saved
  first (see [Two copies of the same plan](#two-copies-of-the-same-plan)).

### `loaded` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "loaded", "requestId": "a1", "id": "house-42-ground-plan" }
```

### `changed` (editor → host)

```json
{
  "type": "openplan3d", "version": 1, "kind": "changed",
  "id": "house-42-ground-plan",
  "revision": 7,
  "project": { "…": "as File → Download JSON writes it" }
}
```

- Sent after a completed autosave, **at most once per second**. If several
  saves fall into one second, only the latest plan is sent, and it is always
  sent: the host never ends up one step behind.
- Not sent when the saved plan equals the last one sent, and not sent for the
  plan the host has just loaded.
- `revision` starts at 1 after each `load` and grows by one with every
  `changed` or `done`. A host can use it to drop a message that arrives late.
- `project` is always the web project format, also when the plan came in as
  `plan`. It is the whole project, including images stored in it (a tracing
  image, item photos, imported 3D models), so it can be several megabytes.
- There is no answer and no retry. If the host is not listening, the editor
  goes on saving in the browser, so nothing is lost; the next `changed` or
  `done` carries the current plan.

### `done` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "done", "id": "house-42-ground-plan", "revision": 8, "project": { "…": "…" } }
```

Sent when the user chooses **Done**. The editor saves first, so `project` is
the current plan. The editor stays open; closing or hiding the frame is the
host's job.

### `error` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "error", "code": "invalid-project", "requestId": "a1" }
```

| `code` | Meaning |
| --- | --- |
| `unsupported-version` | `version` is not in `versions`. |
| `unknown-kind` | `kind` is not one the editor accepts from a host. |
| `invalid-message` | A field has the wrong type, `id` has other characters, or both or neither of `project` and `plan` were given. |
| `invalid-project` | The plan failed validation. |
| `too-large` | The message is larger than the editor accepts (see open questions). |
| `busy` | The user is in the middle of a drag; send the `load` again in a moment. |

The message carries the code only, never a part of the plan or the reason in
words. The reason is written to the browser console of the frame, where the
host's developer can read it.

## Storage and identity

- Embedded plans are stored in the browser apart from the editor's own
  library, under the host's origin and the `id`. The library of a normal,
  not embedded, editor on the same origin does not list them, and an embedded
  editor cannot open a library project.
- **With an `id`,** the plan and its Version History are kept between visits.
- **Without an `id`,** there is one slot per host origin. The next `load`
  without an `id` replaces it, and there is no Version History across visits.

### Two copies of the same plan

The browser may still hold a copy from an earlier visit when the host sends the
plan again.

- **The host's plan wins.** It is what the editor shows.
- If the browser copy differs, it is kept as a version in Version History
  ("Before load from host"), so nothing the user drew is lost when the host
  sends an older plan.
- The `load` counts as opening the plan, so the first save after it does not
  report "changed in another tab".
- Two frames or tabs that edit the same `id` at once follow the editor's usual
  rule: the second one to save is told the plan changed elsewhere and can save
  a copy. No `changed` is sent for a save that was refused.

## What is off while embedded

Hidden or switched off:

- the project library, the welcome page and the **Projects** link;
- **New project**, **Import JSON**, **Import project package** and anything
  else that opens another project;
- **Share**, **Share with Assistant**, AI images and analytics;
- **Open in OpenLandscape3D / OpenKitchen3D / OpenCatio3D**, which hand the
  plan to another site;
- import links in the address (`#/import/…`).

No message turns any of these on.

Kept: drawing and editing, 3D, Version History, Settings, Print, and the
exports to the user's own device (PNG, SVG, DXF, PDF, JSON, project package).

## What a host can never do

- Talk to the editor from anywhere but the parent window on an allowed origin.
- Run code, insert HTML or load scripts through a message.
- Read anything but the plan it handed in: no library projects, no settings,
  no keys. (On a shared origin the host's own scripts can read the browser's
  storage directly; see [Sub path](#sub-path).)
- Switch on an outside service.
- Make the editor load a file from an address. Version 1 has no field that
  holds an address.

## Example host

```html
<iframe id="plan" title="Floor plan"></iframe>
<script>
  const editor = 'https://home.example';           // the editor's origin (here also the host's: sub path)
  const frame = document.getElementById('plan');

  window.addEventListener('message', event => {
    if (event.origin !== editor || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (message?.type !== 'openplan3d' || message.version !== 1) return;
    if (message.kind === 'ready') {
      frame.contentWindow.postMessage({
        type: 'openplan3d', version: 1, kind: 'load',
        id: 'house-42-ground-plan', name: 'Musterstraße 5', project: storedProject,
      }, editor);
    }
    if (message.kind === 'changed' || message.kind === 'done') store(message.id, message.project);
    if (message.kind === 'error') console.warn('Editor refused a message:', message.code);
  });

  frame.src = editor + '/plan/editor?embed=1';      // after the listener is in place
</script>
```

## Not in version 1

Left for later, as agreed in #175: models loaded by digest, live state (doors,
lights, sun), a view-only 3D mode, taps reported to the host, and objects the
host offers beside the catalogue.

## Open questions

1. **Size of `changed`.** A project with a tracing image or imported models can
   be several megabytes, once per second. Is the whole project each time
   acceptable, or should `load` be able to ask for `changed` without the
   images?
2. **Format on the way back.** `changed` and `done` always carry the web
   project format. Does a host that loads with `plan` (handoff format) need
   that format back as well?
3. **Largest `load`.** We would refuse a message over 64 MB with `too-large`.
   Is that enough?
4. **`name` and renaming.** With `name` given, the project cannot be renamed
   in the editor. Should a host be able to allow renaming and read the new name
   from `project.name`?
5. **Settings the user changes.** Language and theme changed inside the frame
   last for the visit only. Should the editor report them to the host?
