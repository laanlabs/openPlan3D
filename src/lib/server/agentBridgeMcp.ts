import { BridgeError, request, status, type BridgeKind } from './agentBridge';

/** MCP server (streamable HTTP, stateless) for the local agent bridge: read and edit the project open in the editor. */
export const BRIDGE_MCP_SERVER_INFO = { name: 'openplan3d-local', version: '0.1.0' };
export const BRIDGE_MCP_INSTRUCTIONS =
  'Edits the floor plan open in a local OpenPlan3D editor tab, live. Lengths are CENTIMETRES in plan coordinates (x right, ' +
  'y down), angles degrees clockwise. Elements are addressed by id (list_elements / get_project). Prefer high-level tools ' +
  '(get_selection, select_element, resize_wall, create_room, add_opening, get_areas_and_quantities) for common actions; ' +
  'use edit_project for targeted field ops and avoid replace_project unless regenerating the plan. Each mutating call is ' +
  'one Undo step in the editor and is validated like an import; if anything is invalid nothing changes.';

const opSchema = {
  type: 'object',
  description: 'One of: {op:"update", id, set:{field: value|null}} (null removes an optional field); ' +
    '{op:"add", floorId, collection, item:{id, ...}}; {op:"remove", id}; {op:"updateFloor", floorId, set:{name|level|elevation|slabThickness}}',
  properties: { op: { type: 'string', enum: ['update', 'add', 'remove', 'updateFloor'] } }, required: ['op'],
};
const projectId = { type: 'string', description: 'Optional: only act if this project is the one open' };

export function bridgeTools() {
  return [
    { name: 'status', annotations: { readOnlyHint: true }, description: 'Which editor tabs are connected and which project each has open.', inputSchema: { type: 'object', properties: {} } },
    { name: 'get_project', annotations: { readOnlyHint: true }, description: 'The open project: a summary (floors, rooms, element counts) by default, or the full JSON without large images/attachments with full=true.',
      inputSchema: { type: 'object', properties: { full: { type: 'boolean' }, projectId } } },
    { name: 'list_elements', annotations: { readOnlyHint: true }, description: 'Elements of the open project, compact. Filter by floorId, collection (walls, doors, windows, furniture, stairs, columns, rooms, guides, measurements, annotations, textAnnotations, entourage) and query (matches id, catalogId, name, label).',
      inputSchema: { type: 'object', properties: { floorId: { type: 'string' }, collection: { type: 'string' }, query: { type: 'string' }, limit: { type: 'number' }, projectId } } },
    { name: 'get_selection', annotations: { readOnlyHint: true }, description: 'Get the currently selected element/room/line, units, wall measure mode, and connected laser meter state in the open tab.',
      inputSchema: { type: 'object', properties: { projectId } } },
    { name: 'select_element', description: 'Select an element, room, multiple element ids, or clear the selection (id: null) in the open tab.',
      inputSchema: { type: 'object', properties: { id: { type: ['string', 'null'] }, roomId: { type: ['string', 'null'] }, ids: { type: 'array', items: { type: 'string' } }, switchFloor: { type: 'boolean' }, projectId } } },
    { name: 'resize_wall', description: 'Resize a wall (respecting joined corners and locks), measurement line, or dimension annotation as ONE Undo step. Omit wallId to resize the currently selected line.',
      inputSchema: { type: 'object', properties: { wallId: { type: 'string' }, lengthCm: { type: 'number' }, fixed: { type: 'string', enum: ['start', 'end'] }, mode: { type: 'string', enum: ['auto', 'centerline', 'edge'] }, description: { type: 'string' }, projectId }, required: ['lengthCm'] } },
    { name: 'create_room', description: 'Create a rectangular room with four connected walls at exact shared corners, as ONE Undo step.',
      inputSchema: { type: 'object', properties: { floorId: { type: 'string' }, name: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, widthCm: { type: 'number' }, depthCm: { type: 'number' }, thicknessCm: { type: 'number' }, heightCm: { type: 'number' }, floorTexture: { type: 'string' }, roomType: { type: 'string', enum: ['indoor', 'outdoor', 'garage', 'utility'] }, description: { type: 'string' }, projectId }, required: ['widthCm', 'depthCm'] } },
    { name: 'add_opening', description: 'Add a door or window to an existing wall by ratio (position 0..1) or distanceFromStartCm, as ONE Undo step.',
      inputSchema: { type: 'object', properties: { wallId: { type: 'string' }, kind: { type: 'string', enum: ['door', 'window'] }, position: { type: 'number' }, distanceFromStartCm: { type: 'number' }, widthCm: { type: 'number' }, heightCm: { type: 'number' }, sillHeightCm: { type: 'number' }, type: { type: 'string' }, swingDirection: { type: 'string', enum: ['left', 'right'] }, flipSide: { type: 'boolean' }, description: { type: 'string' }, projectId }, required: ['wallId', 'kind'] } },
    { name: 'get_areas_and_quantities', annotations: { readOnlyHint: true }, description: 'Compute room areas, wall lengths/surfaces (gross and net), and door/window schedules.',
      inputSchema: { type: 'object', properties: { floorId: { type: 'string' }, mode: { type: 'string', enum: ['centerline', 'edge'] }, projectId } } },
    { name: 'search_catalog', annotations: { readOnlyHint: true }, description: 'Search the built-in furniture and architectural symbol catalog by query or category.',
      inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string' }, limit: { type: 'number' } } } },
    { name: 'search_brand_catalog', annotations: { readOnlyHint: true }, description: 'Search real retail brand catalogs (IKEA, Leroy Merlin, JYSK, Maisons du Monde, Sklum) with SKUs, dimensions, EUR prices, and store links.',
      inputSchema: { type: 'object', properties: { brand: { type: 'string', enum: ['all', 'ikea', 'leroy_merlin', 'jysk', 'maisons_du_monde', 'sklum'] }, category: { type: 'string' }, catalogId: { type: 'string' }, query: { type: 'string' }, maxPrice: { type: 'number' }, limit: { type: 'number' } } } },
    { name: 'place_furniture', description: 'Place a furniture item, MEP symbol, or retail brand SKU at (x, y) or centered in a room (roomId), as ONE Undo step.',
      inputSchema: { type: 'object', properties: { floorId: { type: 'string' }, catalogId: { type: 'string' }, sku: { type: 'string' }, x: { type: 'number' }, y: { type: 'number' }, roomId: { type: 'string' }, rotation: { type: 'number' }, widthCm: { type: 'number' }, depthCm: { type: 'number' }, heightCm: { type: 'number' }, elevationCm: { type: 'number' }, color: { type: 'string' }, price: { type: 'number' }, link: { type: 'string' }, note: { type: 'string' }, description: { type: 'string' }, projectId } } },
    { name: 'auto_furnish_room', description: 'Propose 2-3 optimized furniture layouts for a room respecting doors, windows, and walkways (optionally using real brand SKUs & prices), and optionally apply a chosen variant as ONE Undo step.',
      inputSchema: { type: 'object', properties: { roomId: { type: 'string' }, floorId: { type: 'string' }, roomType: { type: 'string', enum: ['auto', 'living', 'bedroom', 'dining', 'office', 'kitchen', 'bathroom'] }, brand: { type: 'string', enum: ['generic', 'mixed', 'ikea', 'leroy_merlin', 'jysk', 'maisons_du_monde', 'sklum'] }, variantIndex: { type: 'number', minimum: 0, maximum: 2 }, previewOnly: { type: 'boolean' }, replaceExisting: { type: 'boolean' }, description: { type: 'string' }, projectId }, required: ['roomId'] } },
    { name: 'audit_plan', annotations: { readOnlyHint: true }, description: 'Run sanity checks on the floor plan: short walls, near-miss corner gaps, overlapping/oversized openings, rooms without doors, and overlapping furniture.',
      inputSchema: { type: 'object', properties: { floorId: { type: 'string' }, projectId } } },
    { name: 'capture_view', annotations: { readOnlyHint: true }, description: 'Capture the current 2D or 3D editor canvas as a PNG/JPEG image so the agent can visually inspect the plan (needs an open tab).',
      inputSchema: { type: 'object', properties: { maxWidth: { type: 'number' }, format: { type: 'string', enum: ['png', 'jpeg'] }, projectId } } },
    { name: 'get_laser_state', annotations: { readOnlyHint: true }, description: 'Read the connected laser distance meter state, active target settings, last reading, and recent measurement history (needs an open tab).',
      inputSchema: { type: 'object', properties: { projectId } } },
    { name: 'edit_project', description: 'Apply operations to the open project as ONE Undo step (all or nothing). Returns the changed ids.',
      inputSchema: { type: 'object', properties: { ops: { type: 'array', items: opSchema }, description: { type: 'string', description: 'Undo history label' }, projectId }, required: ['ops'] } },
    { name: 'replace_project', description: 'Replace the open project with a full project JSON (same id), as one Undo step. With open=true a project with another id is opened instead, after the current plan is saved; an id the library already holds opens as a copy with a new id (see "opened"). Use for regenerated plans; prefer edit_project for changes.',
      inputSchema: { type: 'object', properties: { project: { type: 'object' }, open: { type: 'boolean' }, description: { type: 'string' }, projectId: { type: 'string', description: 'Optional: the project id open in the tab that should do this' } }, required: ['project'] } },
    { name: 'list_library', annotations: { readOnlyHint: true }, description: 'Projects in the browser library of the connected editor tab (id, name, last change). Needs an open tab.', inputSchema: { type: 'object', properties: {} } },
    { name: 'delete_projects', annotations: { destructiveHint: true }, description: 'Delete projects from the browser library by id (never the one open in the tab). Needs an open tab. Irreversible: list first and only delete what the user asked for.',
      inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] } },
  ];
}

class ToolError extends Error {}
async function callTool(name: string, args: Record<string, any>) {
  const relay = async (kind: BridgeKind, a: Record<string, unknown>) => {
    try { return await request(kind, a, kind === 'replace' ? 60_000 : 15_000); }
    catch (error) { if (error instanceof BridgeError) throw new ToolError(error.message); throw error; }
  };
  switch (name) {
    case 'status': return status();
    case 'list_library': return relay('library', {});
    case 'delete_projects':
      if (!Array.isArray(args.ids) || !args.ids.length) throw new ToolError('"ids" must be a non-empty array.');
      return relay('delete', { ids: args.ids });
    case 'get_project': return relay(args.full ? 'get' : 'summary', { projectId: args.projectId });
    case 'list_elements': return relay('list', args);
    case 'get_selection': return relay('getSelection', { projectId: args.projectId });
    case 'select_element': return relay('select', args);
    case 'resize_wall':
      if (typeof args.lengthCm !== 'number' || !Number.isFinite(args.lengthCm)) throw new ToolError('"lengthCm" must be a finite number.');
      return relay('resizeWall', args);
    case 'create_room':
      if (typeof args.widthCm !== 'number' || !Number.isFinite(args.widthCm) || typeof args.depthCm !== 'number' || !Number.isFinite(args.depthCm)) {
        throw new ToolError('"widthCm" and "depthCm" must be finite numbers.');
      }
      return relay('createRoom', args);
    case 'add_opening':
      if (typeof args.wallId !== 'string' || !args.wallId.trim()) throw new ToolError('"wallId" must be a non-empty string.');
      if (args.kind !== 'door' && args.kind !== 'window') throw new ToolError('"kind" must be "door" or "window".');
      return relay('addOpening', args);
    case 'get_areas_and_quantities': return relay('quantities', args);
    case 'search_catalog': return relay('searchCatalog', args);
    case 'search_brand_catalog': return relay('searchBrandCatalog', args);
    case 'place_furniture':
      if ((typeof args.catalogId !== 'string' || !args.catalogId.trim()) && (typeof args.sku !== 'string' || !args.sku.trim())) {
        throw new ToolError('Provide either "catalogId" or a retail brand "sku".');
      }
      return relay('placeFurniture', args);
    case 'auto_furnish_room':
      if (typeof args.roomId !== 'string' || !args.roomId.trim()) throw new ToolError('"roomId" must be a non-empty string.');
      return relay('autoFurnish', args);
    case 'audit_plan': return relay('auditPlan', args);
    case 'capture_view': return relay('captureView', args);
    case 'get_laser_state': return relay('getLaserState', { projectId: args.projectId });
    case 'edit_project':
      if (!Array.isArray(args.ops)) throw new ToolError('"ops" must be an array.');
      return relay('apply', args);
    case 'replace_project':
      if (!args.project || typeof args.project !== 'object') throw new ToolError('"project" must be a project object.');
      return relay('replace', args);
    default: throw new ToolError(`Unknown tool: ${name}`);
  }
}

export async function handleBridgeMcpMessage(message: any): Promise<Record<string, any> | null> {
  if (!message || typeof message !== 'object' || Array.isArray(message) || typeof message.method !== 'string') {
    return { jsonrpc: '2.0', id: message?.id ?? null, error: { code: -32600, message: 'Invalid request' } };
  }
  const { method, id } = message, params = message.params ?? {};
  if (method.startsWith('notifications/') || id === undefined || id === null) return null;
  let result: any;
  if (method === 'initialize') {
    result = { protocolVersion: typeof params.protocolVersion === 'string' && params.protocolVersion ? params.protocolVersion : '2025-06-18',
      capabilities: { tools: { listChanged: false } }, serverInfo: BRIDGE_MCP_SERVER_INFO, instructions: BRIDGE_MCP_INSTRUCTIONS };
  } else if (method === 'ping') result = {};
  else if (method === 'tools/list') result = { tools: bridgeTools() };
  else if (method === 'resources/list') result = { resources: [] };
  else if (method === 'prompts/list') result = { prompts: [] };
  else if (method === 'tools/call') {
    try {
      const value = await callTool(String(params.name), params.arguments && typeof params.arguments === 'object' ? params.arguments : {});
      if (value && typeof value === 'object' && '__mcpImage' in value) {
        const img = (value as { __mcpImage: { data: string; mimeType: string; meta: Record<string, unknown> } }).__mcpImage;
        result = {
          content: [
            { type: 'image', data: img.data, mimeType: img.mimeType },
            { type: 'text', text: JSON.stringify(img.meta, null, 2) },
          ],
          structuredContent: img.meta,
          isError: false,
        };
      } else {
        const structured = Array.isArray(value) ? { items: value } : value; // structuredContent must be an object
        result = { content: [{ type: 'text', text: JSON.stringify(value, null, 2) }], structuredContent: structured, isError: false };
      }
    } catch (error) {
      if (error instanceof ToolError) result = { content: [{ type: 'text', text: error.message }], isError: true };
      else return { jsonrpc: '2.0', id, error: { code: -32603, message: error instanceof Error ? error.message : 'Internal error' } };
    }
  } else return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  return { jsonrpc: '2.0', id, result };
}

/** Messages one POST may carry as a JSON-RPC batch. MCP clients send single messages; each batched message can be a
 *  relay to the tab with its own timer, so an unbounded batch is thousands of them from one request. */
export const BRIDGE_MCP_MAX_BATCH = 32;

/** Answer a parsed POST body: one message or a batch. `body: null` means nothing to send back (202). */
export async function handleBridgeMcpBody(body: unknown): Promise<{ status: number; body: unknown }> {
  if (!Array.isArray(body)) return { status: 200, body: (await handleBridgeMcpMessage(body)) ?? null };
  if (body.length > BRIDGE_MCP_MAX_BATCH) {
    return { status: 400, body: { jsonrpc: '2.0', id: null, error: { code: -32600, message: `Batch too large: send at most ${BRIDGE_MCP_MAX_BATCH} messages in one request.` } } };
  }
  const responses = (await Promise.all(body.map(m => handleBridgeMcpMessage(m)))).filter(Boolean);
  return { status: 200, body: responses.length ? responses : null };
}
