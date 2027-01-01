# Local agent bridge

Lets an AI agent or script on the **same machine** read and edit the project that is open in an editor tab, live,
while you keep working in it. Typical uses: "move every ceiling light to the room centre", "add a radiator under each
window", keeping a plan in sync with a home-automation system, or regenerating a plan from code without the
export → import round trip.

It is a **development-server feature**: active in `npm run dev` (or a server started with `OPENPLAN3D_AGENT_BRIDGE=1`),
answering **loopback clients only** (anything else gets 404), and only the editor's own pages or programs outside a
browser (see [Who can call it](#who-can-call-it)). Production builds and the hosted app do not include it. Nothing
leaves the machine.

A self-hosted server can opt in to serving its private network as well: see
[Other machines on your network](#other-machines-on-your-network). It is off unless you turn it on.

## How it works

```
agent ──MCP/HTTP──▶ dev server /agent-bridge/mcp ──SSE──▶ editor tab (holds the project in IndexedDB)
                                        ◀── reply ─────────┘   edits applied as ONE Undo step, then autosaved
                                        ◀── saved ── (optional mirror to OPENPLAN3D_MIRROR_DIR/<project id>.json)
```

- The project stays where it always is — in the tab. The server only relays requests to the most recently active
  connected tab (or the one with the requested `projectId` open) and returns its answer.
- Edits run **in the tab against its current state**, are validated with `readProject()` like an import, and are
  recorded as one Undo step (`applyExternalProject` in `stores/project.ts`); autosave stores them as usual. A failing
  operation changes nothing.
- An edit that arrives while you are dragging something (or in another gesture that collects its frames into one
  Undo step) waits until you let go, then applies to the result as its own Undo step (`afterUndoGroup`). If the
  gesture is still going after 10 seconds, the edit is refused unchanged with a "retry in a moment" error. Changes
  that come from the mirror folder wait the same way, without the time limit.
- While the editor is in **Look** (the view-only switch in the top bar), an edit is refused unchanged with the error
  "The editor is in Look (view only); nothing was changed." Reading still works. A change from the mirror folder that
  arrives in Look is dropped with a console warning, not kept for later.
- With `OPENPLAN3D_MIRROR_DIR=<dir>`, every completed save is also written to `<dir>/<project id>.json` (atomic
  rename), so tools can watch a file instead of polling.

## Limits

- A reply is accepted only from the tab the request was sent to. A second tab with the same project open cannot answer
  for it.
- One `POST /agent-bridge/mcp` carries at most 32 messages as a JSON-RPC batch; a larger batch is refused with 400 and
  nothing in it runs.
- `POST /agent-bridge/saved` validates the project like an import before it is mirrored; anything else is refused with
  400 and no file is written.
- The mirror folder takes at most 1000 project files. A save of a further, new project is refused (400) until files
  are removed; projects already in the folder keep updating.
- The server remembers a hash of its last write for the 512 most recently written projects, to tell its own write from
  an edit on disk. For an older project the next change on disk is offered to the tabs once more; a tab ignores a
  project equal to the one it has.

## Editing the mirrored file

The mirror folder is also an input: when `<dir>/<project id>.json` is changed by something other than the server (a
script, an editor, an agent writing JSON) and it is a valid project, tabs with that project open apply it as one Undo
step ("Edited on disk"). Invalid files are ignored with a warning in the server log.

## Without an open tab

With a mirror folder (`OPENPLAN3D_MIRROR_DIR`), agents don't need a tab at all: when no tab has the project open, reads
and edits work on `<dir>/<project id>.json` with the same validated operations (answers carry `"via": "mirror"`).
When a tab later opens that project it reconciles with the mirror (`POST /agent-bridge/sync`): a newer file on disk is
applied in the tab as one Undo step ("Changes made while the editor was closed"); a newer copy in the tab is saved
back to the mirror. The browser library itself (`list_library`, `delete_projects`) still needs a tab.

## Who can call it

Every `/agent-bridge/*` route (`mcp`, `events`, `reply`, `saved`, `sync`) runs the same check
(`src/lib/server/agentBridgeGuard.ts`). Web pages from any site you have open run on this machine too, so a loopback
address alone does not keep them out. A request is refused when:

| Check | Answer | Why |
| --- | --- | --- |
| bridge off, or the client address is not loopback | 404 | the bridge does not exist for it |
| `Host` is not `localhost`, `127.0.0.1` or `[::1]` (any port) | 403 | DNS rebinding: a rebound page sends its own hostname |
| `Origin` is sent and its host and port differ from `Host` | 403 | another site, or another server on this machine |
| `Sec-Fetch-Site` is sent and is not `same-origin` (or `none`) | 403 | cross-site requests that carry no `Origin`, e.g. `<script src>` |
| a POST without `Content-Type: application/json` | 415 | other sites can send `text/plain` without a preflight |

A built server started with the bridge on answers some of these earlier: SvelteKit itself refuses a POST whose
`Content-Type` is missing, `text/plain` or a form type with 403, before the bridge's check runs.

Local MCP clients and scripts send no `Origin` or `Sec-Fetch-*` headers and pass; so do the editor tab's own
same-origin requests. The port is not checked: a browser never lets a page send a loopback `Host` for its own
hostname, so the hostname alone defeats rebinding, and the dev server may move to another port. Under `npm run dev`,
Vite's own `server.allowedHosts` check already answers most foreign hostnames with 403 before the bridge sees them;
the bridge's check also covers a server started with `OPENPLAN3D_AGENT_BRIDGE=1`.

## Other machines on your network

For a self-hosted production build (for example on a NAS) whose bridge should be usable from another machine on the
same network. **Off by default; the hosted app never sets it.** Start the server with all three:

```sh
OPENPLAN3D_AGENT_BRIDGE=1 PUBLIC_AGENT_BRIDGE_LAN=1 ORIGIN=http://nas.home:3000 node build
```

- `PUBLIC_AGENT_BRIDGE_LAN=1` does two things: the guard also admits clients whose address is on a private network
  (10/8, 172.16/12, 192.168/16, 169.254/16, IPv6 `fc00::/7` and `fe80::/10`), and the editor tab connects to the
  bridge in a production build, so saves reach the mirror folder and agents can edit the open project.
- `ORIGIN` is the address people type to open the server. Network clients must use exactly that host and port; until
  it is set, LAN mode admits nobody beyond this machine and the 403 says so.
- Agents then point at `http://nas.home:3000/agent-bridge/mcp`.

**There is no password or token.** With LAN mode on, any device on that network can read and rewrite the projects
open in the editor and the files in the mirror folder. Turn it on only on a network where you trust every device,
and never on a server that is reachable from the internet.

What still applies, unchanged, to network clients:

| Check | Answer |
| --- | --- |
| bridge off (`OPENPLAN3D_AGENT_BRIDGE` unset), or the client address is public | 404 |
| `Host` is not the `ORIGIN` host (the bare IP, another port, a rebound hostname, a loopback name) | 403 |
| `Origin` is sent and differs from `Host`, or `Sec-Fetch-Site` is not `same-origin`/`none` | 403 |
| a POST without `Content-Type: application/json` | 415 |

Behind a reverse proxy the server sees the proxy's address, not the client's: a proxy on the same machine makes
every visitor look like a loopback client, with or without LAN mode. Set adapter-node's `ADDRESS_HEADER` (and
`XFF_DEPTH`) so the real client address is used, and do not publish `/agent-bridge/*` through a public proxy.

## MCP endpoint

Streamable HTTP, stateless: `POST http://localhost:5173/agent-bridge/mcp`. In the editor, **Settings → MCP** shows the live endpoint, copyable client configurations, the tool list and recent activity. For Claude Code:

```sh
claude mcp add --transport http openplan3d-local http://localhost:5173/agent-bridge/mcp
```

For stdio-only MCP clients (Antigravity, Claude Desktop, Cursor), run the standalone zero-dependency bridge:

```sh
npm run mcp:stdio
```

Set `OPENPLAN3D_MCP_URL` if the editor runs on a different host or port.

| Tool | What it does |
| --- | --- |
| `status` | connected tabs and their open project ids; the mirror folder |
| `get_project` | summary (floors, rooms, element counts), or `full: true` for the JSON without large images/attachments |
| `list_elements` | compact element records; filter by `floorId`, `collection`, `query` (id, catalogId, name, label) |
| `get_selection` | current selection, active target line (wall/measurement/dimension), units, wall measure mode, and laser meter state (needs a tab) |
| `select_element` | select an element, room, multiple element ids, or clear the selection (`id: null`) in the open tab (needs a tab) |
| `resize_wall` | resize a wall (respecting joined corners and locks), measurement line, or dimension annotation as one Undo step; omit `wallId` to resize the selected line |
| `create_room` | create a rectangular room with four connected walls at exact shared corners as one Undo step |
| `add_opening` | add a door or window to an existing wall by ratio (`position` 0..1) or `distanceFromStartCm` as one Undo step |
| `get_areas_and_quantities` | compute room areas, wall lengths/surfaces (gross and net), and door/window schedules |
| `search_catalog` | search the built-in furniture and architectural symbol catalog by query or category |
| `search_brand_catalog` | search retail brand catalogs (IKEA, Leroy Merlin, JYSK, Maisons du Monde, Sklum) with SKUs, dimensions, prices, and store links |
| `place_furniture` | place a catalog item at `(x, y)` or centered in a room (`roomId`) as one Undo step |
| `auto_furnish_room` | propose 2–3 optimized furniture layouts for a room respecting doors, windows, and walkways; optionally apply one as one Undo step |
| `audit_plan` | detect short walls, near-miss corner gaps, oversized/overlapping openings, rooms without doors, and overlapping furniture |
| `capture_view` | capture the live 2D or 3D editor canvas as a PNG/JPEG MCP image for visual review (needs a tab) |
| `get_laser_state` | read connected laser distance meter state, active target settings, last reading, and recent history (needs a tab) |
| `edit_project` | `ops` applied as one Undo step, all or nothing: `update {id, set}` (a `null` value removes an optional field), `add {floorId, collection, item}`, `remove {id}`, `updateFloor {floorId, set}` |
| `replace_project` | replace the open project with a full project JSON (same id) as one Undo step, or `open: true` to open a different project the way the editor opens an import: the current plan is saved first (nothing opens if that fails), and an id the library already holds opens as a copy with a new id (`opened` is the new id, `copyOf` the original) |
| `list_library` | projects in the tab's browser library (needs a tab) |
| `delete_projects` | delete library projects by id, never the open one; refuses unknown ids (needs a tab) |

Units are the editor's: **centimetres** in plan coordinates (x right, y down), angles in degrees clockwise. Every
tool accepts an optional `projectId` so an agent never edits a tab that shows a different project.

## Plain HTTP (without MCP)

The same endpoint speaks JSON-RPC directly (send `Content-Type: application/json`; anything else is refused):

```sh
curl -s localhost:5173/agent-bridge/mcp -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"list_elements","arguments":{"query":"sofa"}}}'
```

## Code

`src/lib/utils/agentOps.ts` (pure operations + summaries, unit-tested), `src/lib/server/agentBridge.ts` (tab hub,
relay, mirror), `src/lib/server/agentBridgeMcp.ts` (MCP), `src/routes/agent-bridge/*` (SSE, reply, saved, sync, mcp),
`src/lib/server/agentBridgeGuard.ts` (who may call), `src/lib/utils/agentBridgeAccess.ts` (the LAN mode rules),
`src/lib/services/agentBridge.ts` (tab side, started by the editor page in dev or in LAN mode). Tests:
`tests/agent-ops.test.ts`, `tests/agent-bridge-mcp.test.ts`, `tests/agent-bridge-guard.test.ts`,
`tests/agent-bridge-lan.test.ts`, `tests/agent-bridge-tab.test.ts`.
