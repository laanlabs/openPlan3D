# Embed mode, version 1

**Status: built, not yet released.** The editor does what this document says,
with the differences listed under [What is built](#what-is-built). The message
format was agreed in issue #175. The first host (DomusVox) has answered the
questions that were open; see [Answered questions](#answered-questions). Hosts
and forks add their own fields and kinds under the `x-` prefix; see
[Extensions](#extensions).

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

**Not switched on yet for the unset case.** While `PUBLIC_EMBED_ALLOWED_ORIGINS`
is unset the server sends no framing rule, exactly as before embed mode
existed, because the change to the public site waits for the owner's decision.
`FRAME_ANCESTORS_WHEN_UNSET` in `src/lib/embed/origins.ts` is the one line to
change. A server with the variable set sends the rule as described.

A variable that is set but has no usable entry (only wildcards, say) sends
`frame-ancestors 'none'`: the operator meant to restrict framing, so nobody may
frame until the list is fixed. Refused entries are named in the server log.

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
  new version. A host's own fields and kinds start with `x-`, a prefix this
  editor never uses; see [Extensions](#extensions).
- **JSON data only.** `postMessage` can carry more than JSON (dates, maps,
  typed arrays, the same object twice). The editor refuses those with
  `invalid-message`; send what `JSON.parse` would give. A field set to
  `undefined` at the top of the message counts as absent.
- A message whose `type` is not `openplan3d` is not for the editor and gets no
  answer.
- **The editor listens only to its parent.** A message is handled only when it
  comes from `window.parent` and its origin is in the allowed list. Everything
  else is dropped without an answer.
- **The editor never posts to `*`.** `ready` is posted once to each allowed
  origin; the browser delivers it only if the parent has that origin. All later
  messages go to the origin the first accepted `load` came from.
- The host should check `event.origin` and `event.source` in the same way.
- With more than one allowed origin the browser's console shows one "target
  origin does not match" line per origin that is not the parent. That is the
  browser dropping a `ready`, as intended.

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
| `name` | no | Shown as the project name, 1 to 200 characters. When given, the user cannot rename the project. |
| `settings.language` | no | `en`, `pt`, `de`, `fr`, `es`, `ja`, `ko`, `zh` or `lt`. |
| `settings.theme` | no | `light`, `dark` or `system`. |
| `settings.wallMeasure` | no | `centerline` or `edge`. |
| `done` | no | `false` hides the **Done** button, for a host with its own way back. Default `true`. |
| `requestId` | no | Any text of at most 128 characters; returned in `loaded` or `error`. |

- The plan goes through the same validation as an imported file
  (`readProject()` for `project`, `validateRoomPlan()` for `plan`). A plan that
  fails changes nothing: the editor keeps what it showed and answers `error`.
- `settings` apply to this visit. They are not written to the user's stored
  settings, and the user can still change language and theme while the frame is
  open.
- A `load` that is refused applies none of its fields: not the settings, not
  the name, not `done`, and it removes or adds no version. This also holds
  for `busy` when the user begins a drag while the load is being prepared.
- **Images travel inside the plan.** A tracing image
  (`floors[].backgroundImage.dataUrl`) and a custom symbol
  (`customEntourage[].dataUrl`) must be `data:image/…` URLs. Anything else
  there, an `https:` address for example, is refused with `invalid-project`:
  the editor loads no address for a host. (File → Import JSON accepts any text
  in these two fields, as it always has.) `customModels[].sourceUrl` is a link
  shown to the user as the model's source; the editor never loads it.
- **Between a `load` and its `loaded` for the same `id` no `changed` is sent.**
  What the user had drawn in the plan being replaced is saved in the browser
  and kept as the version "Before load from host"; it is not sent back, so a
  host that stores every `changed` cannot overwrite the plan it has just sent.
  If the load is refused, the waiting `changed` is sent after all.
- A second `load` replaces the plan on screen. What the user had drawn is saved
  first (see [Two copies of the same plan](#two-copies-of-the-same-plan)). If
  it is for another `id`, a `changed` that was still waiting for its second is
  sent first, so the host has the last state of the plan that leaves.
- `project.id`, the id inside the host's file, is given back unchanged in
  `changed` and `done`. The editor saves the plan under an id of its own.
  A plan handed in as `plan` (handoff format) has no such id: `project.id` is
  then that id of the editor's own, a random text that stays the same for the
  same host and `id` in the same browser.
- With `name` given, the name stays the host's also when the user restores an
  older version from Version History.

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
- "The same plan" ignores the time of the last edit: drawing a wall and undoing
  it sends nothing if the first change had not gone out yet.
- If the browser cannot save at all (storage blocked for a frame of another
  site, or full), `changed` is still sent: the host has the only copy then.
  A plan the editor could not give a place in storage when it was loaded is
  not saved in the browser for the rest of the visit. A
  save refused because another tab changed the plan sends nothing.

### `done` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "done", "id": "house-42-ground-plan", "revision": 8, "project": { "…": "…" } }
```

Sent when the user chooses **Done**, also when nothing changed. The editor
saves first, so `project` is the current plan; if that save fails, `done` still
carries the plan on screen. The editor stays open; closing or hiding the frame
is the host's job.

### `error` (editor → host)

```json
{ "type": "openplan3d", "version": 1, "kind": "error", "code": "invalid-project", "requestId": "a1" }
```

| `code` | Meaning |
| --- | --- |
| `unsupported-version` | `version` is not in `versions`. |
| `unknown-kind` | `kind` is not one the editor accepts from a host. (A kind that starts with `x-` gets no answer at all; see [Extensions](#extensions).) |
| `invalid-message` | A field has the wrong type, `id` has other characters, or both or neither of `project` and `plan` were given. |
| `invalid-project` | The plan failed validation. |
| `too-large` | The message is larger than the editor accepts: 64 MB, counted as the length of the message written as JSON text. |
| `internal` | The editor itself failed while it handled the message. The plan may or may not be on screen; send the `load` again. |
| `busy` | The user is in the middle of a drag; send the `load` again in a moment. The editor waits a quarter of a second for the drag to end before it answers this. |

The message carries the code only, never a part of the plan or the reason in
words. The reason is written to the browser console of the frame, where the
host's developer can read it.

## Extensions

Names that start with `x-` (lower case, as written) belong to hosts and forks.

- **This editor never defines one.** No field and no `kind` of this format, in
  this or a later version, starts with `x-`, and the editor never sends one. A
  host or a fork can use `x-yourname-…` without colliding with a name added
  here later. Names without the prefix are also ignored today when the editor
  does not know them, but nothing promises that they stay free.
- **An `x-` field on a message from the host is ignored.** A `load` with
  `x-` fields is read exactly as if they were absent. They are not applied,
  not stored and not sent back.
- **The same holds inside `settings`.** `settings` are choices of this format
  only; an `x-` entry there is ignored and not kept.
- **Inside `project` an `x-` field is the host's data.** The web project keeps
  fields the editor does not know
  ([project package, version 1](project-package-v1.md)), so an `x-` field on
  the project, a floor or an element stays with the plan through editing, undo
  and saving and comes back in `changed` and `done`. The editor never reads
  it, and no field of the web project format will start with `x-`.
  Inside `plan` (handoff format) it is not carried over: that format is
  converted into a new project.
- **A `kind` that starts with `x-` is dropped without an answer**: no `error`,
  nothing in the console. The editor stops reading at the `kind`, so such a
  message cannot change the plan, the settings or anything stored, whatever
  else it carries, and it costs the editor the same whether it is ten bytes or
  larger than a `load` may be. Any other kind the editor does not accept is
  still answered with `unknown-kind`.

What does not change for `x-` names:

- The message still needs `"type": "openplan3d"` and a `version` the editor
  understands; a wrong version is answered with `unsupported-version` before
  the kind is looked at.
- It is heard only from the parent window on an allowed origin, and after the
  first accepted `load` only from that origin. An `x-` message does not count
  as that first `load`.
- An `x-` field on a `load` is part of the message: it must be JSON data and
  it counts toward the 64 MB. A `load` is refused with `invalid-message` or
  `too-large` because of an `x-` field as it would be for any other.
- The editor gives an `x-` name no meaning. A fork that acts on one has left
  this document; what that field or kind may do is the fork's to decide and to
  secure.

```json
{ "type": "openplan3d", "version": 1, "kind": "load", "project": { "…": "…", "x-acme-house": 42 }, "x-acme-start": "templates" }
{ "type": "openplan3d", "version": 1, "kind": "x-acme-highlight", "rooms": ["kitchen"] }
```

This editor loads the first as a plain `load` (and returns `x-acme-house`
inside the project) and does not react to the second.

## Storage and identity

- Embedded plans are stored in the browser apart from the editor's own
  library, under the host's origin and the `id`. The library of a normal,
  not embedded, editor on the same origin does not list them, and an embedded
  editor cannot open a library project.
- **With an `id`,** the plan and its Version History are kept between visits.
- **Without an `id`,** there is one slot per host origin. The next `load`
  without an `id` replaces it, and there is no Version History across visits.
- A library backup (**Download library backup**) does not contain embedded
  plans, and restoring one is unchanged. The host has its own copy.
- The browser keeps one plan and up to ten versions per `id`. Nothing removes
  the plan of an `id` the host no longer uses; see
  [What is built](#what-is-built).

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
  rule: the second one to save is told the plan changed elsewhere. It can
  download a JSON backup; **Save my version as a copy** is not offered, because
  the copy would be a library project. No `changed` is sent for a save that was
  refused.

## What is off while embedded

Hidden or switched off:

- the project library, the welcome page and the **Projects** link;
- **New project**, **Import JSON**, **Import project package** and anything
  else that opens another project;
- **Share**, **Share with Assistant**, AI images and analytics;
- **Open in OpenLandscape3D / OpenKitchen3D / OpenCatio3D**, which hand the
  plan to another site;
- import links in the address (`?import=…`, `?id=…`; the editor has no
  `#/import/…` reader of its own).

No message turns any of these on. Each is hidden and also refuses when
something calls it anyway. Settings and preferences changed in the frame, also
by the user (language, theme, which panels are open, favourite and recent
objects, hints already seen), are not written to the browser's storage. The
library address in a frame (`<editor>/?embed=1`) shows no library; it becomes
the waiting editor.

In a frame narrower than 640 px **Done** is a check mark and **Save** is in the
**More actions** menu; the bar fits a frame 320 px wide.

The same holds for the Look / Edit switch: the frame neither reads nor stores
the choice, so each visit opens in Look on a phone or tablet and in Edit on a
computer. A host's `load` works in Look as in Edit.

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

## Self-hosting

Two variables, both optional:

| Variable | When | Meaning |
| --- | --- | --- |
| `PUBLIC_EMBED_ALLOWED_ORIGINS` | start of the server | Who may frame the editor and hand it a plan. Unset: embed mode is off. |
| `OPENPLAN3D_BASE_PATH` | build | The path the editor is served under, such as `/plan`. Unset: the root. |

The editor on its own origin, embedded by `https://home.example`:

```sh
NODE_ENV=production npm run build
PUBLIC_EMBED_ALLOWED_ORIGINS=https://home.example ORIGIN=https://plan.home.example PORT=3000 node build/index.js
```

The editor under `/plan` of the host's own origin:

```sh
OPENPLAN3D_BASE_PATH=/plan NODE_ENV=production npm run build
PUBLIC_EMBED_ALLOWED_ORIGINS=self ORIGIN=https://home.example PORT=3000 node build/index.js
```

The host's web server passes `/plan` and everything under it to port 3000
**without removing the prefix**; the editor answers `/plan/editor`,
`/plan/_app/…` and `/plan/api/…` itself. For nginx:

```nginx
location /plan { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; proxy_set_header X-Forwarded-Proto $scheme; }
```

- `ORIGIN` is the public origin without the path (`https://home.example`, not
  `https://home.example/plan`). It is the same variable every self-hosted copy
  needs behind a proxy; the base path adds nothing to it.
- The frame's address is then `https://home.example/plan/editor?embed=1`.
- A build with a base path answers only under that path; `/` is not found.
- An entry is an origin exactly as the browser writes it: scheme, host and,
  unless it is the default, port. No path, no trailing slash, no wildcard. The
  server log names every entry it refused.
- Over plain `http` on a name other than `localhost` the editor works, with
  the browser's usual limits for pages that are not secure.

## What is built

Everything above, with these differences and limits:

1. **Framing rule when the variable is unset:** not sent (see
   [Framing](#framing)). Waits for the owner.
2. **Save a copy on a conflict** is not offered while embedded (see
   [Two copies of the same plan](#two-copies-of-the-same-plan)).
3. **`changed` when the browser cannot save** is sent anyway (see `changed`).
4. **Old plans are not cleaned up.** Each `id` a host has ever used keeps its
   plan and versions in the browser until the site's data is cleared.
5. **Embed mode is decided when the frame's page loads.** The address must
   have `embed=1` from the start.

Where the code is: `src/lib/embed/` (`origins.ts` the variable and the header,
`messages.ts` reading and writing messages, `outbox.ts` when `changed` is sent,
`storage.ts` where plans are kept, `controller.ts` the editor's side,
`session.ts` the switch the rest of the app asks), `src/hooks.server.ts` the
header, and `tests/browser/embed-mode.spec.ts` a host written as a test. The
`x-` rule is `EXTENSION_PREFIX` in `messages.ts`.

## Not in version 1

Left for later, as agreed in #175: models loaded by digest, live state (doors,
lights, sun), a view-only 3D mode, taps reported to the host, and objects the
host offers beside the catalogue.

## Answered questions

These were open when version 1 was built. The first host answered them in #175
and the editor's behaviour stayed as it was in every case.

1. **Size of `changed`.** The whole project in every `changed`, images
   included (`send` in `controller.ts`). The message stays inside one browser
   tab, and the host acts only when the plan differs from the last one.
2. **Format on the way back.** `changed` and `done` carry the web project
   format only, also for a host that loads with `plan` (handoff format).
3. **Largest `load`.** 64 MB (`MAX_LOAD_SIZE` in `messages.ts`).
4. **`name` and renaming.** `name` blocks renaming: the name is the host's.
   Without `name` the user can rename and the new name is in `project.name`.
5. **Settings the user changes.** Language and theme changed inside the frame
   last for the visit and are not reported to the host.

## Asked for, not in version 1

- **`images: false` on `load`**, so that `changed` leaves out the images
  stored in the project. The host that asked does not need it yet.
