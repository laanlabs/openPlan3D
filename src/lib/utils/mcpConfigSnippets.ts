/** Configuration snippets and tool metadata for the local OpenPlan3D MCP panel. */

export type McpToolCategory = 'inspect' | 'selection' | 'edit' | 'library';

export interface McpToolCatalogItem {
  name: string;
  category: McpToolCategory;
  readOnly: boolean;
  summary: string;
}

export const MCP_TOOL_CATALOG: readonly McpToolCatalogItem[] = [
  { name: 'status', category: 'inspect', readOnly: true, summary: 'Connected editor tabs and mirror folder state.' },
  { name: 'get_project', category: 'inspect', readOnly: true, summary: 'Summary or full project JSON (without large blobs).' },
  { name: 'list_elements', category: 'inspect', readOnly: true, summary: 'List and filter elements by floor, collection, or query.' },
  { name: 'get_areas_and_quantities', category: 'inspect', readOnly: true, summary: 'Room areas, wall lengths/surfaces, and door/window schedules.' },
  { name: 'search_catalog', category: 'inspect', readOnly: true, summary: 'Search the built-in furniture and symbol catalog.' },
  { name: 'search_brand_catalog', category: 'inspect', readOnly: true, summary: 'Search IKEA, Leroy Merlin, JYSK, Maisons du Monde & Sklum SKUs.' },
  { name: 'audit_plan', category: 'inspect', readOnly: true, summary: 'Detect corner gaps, oversized/overlapping openings, and layout issues.' },
  { name: 'capture_view', category: 'inspect', readOnly: true, summary: 'Capture the live 2D/3D canvas as an image for visual review.' },
  { name: 'get_laser_state', category: 'inspect', readOnly: true, summary: 'Read connected laser meter status, last reading, and history.' },
  { name: 'get_selection', category: 'selection', readOnly: true, summary: 'Current selection, active target line, units, and laser state.' },
  { name: 'select_element', category: 'selection', readOnly: false, summary: 'Select an element, room, or line in the open editor tab.' },
  { name: 'resize_wall', category: 'edit', readOnly: false, summary: 'Resize a wall, measurement, or dimension line as one Undo step.' },
  { name: 'create_room', category: 'edit', readOnly: false, summary: 'Create a rectangular room with four connected walls.' },
  { name: 'add_opening', category: 'edit', readOnly: false, summary: 'Add a door or window to a wall by ratio or distance.' },
  { name: 'place_furniture', category: 'edit', readOnly: false, summary: 'Place a catalog item at coordinates or at a room centre.' },
  { name: 'auto_furnish_room', category: 'edit', readOnly: false, summary: 'Propose 2-3 optimized room layouts respecting doors/windows and apply one.' },
  { name: 'edit_project', category: 'edit', readOnly: false, summary: 'Apply atomic update/add/remove/updateFloor ops as one Undo step.' },
  { name: 'replace_project', category: 'edit', readOnly: false, summary: 'Replace or open a full validated project JSON.' },
  { name: 'list_library', category: 'library', readOnly: true, summary: 'List projects stored in the browser library.' },
  { name: 'delete_projects', category: 'library', readOnly: false, summary: 'Delete non-open projects from the browser library.' },
];

export function buildClaudeCliCommand(endpointUrl: string): string {
  const url = endpointUrl || 'http://localhost:5173/agent-bridge/mcp';
  return `claude mcp add --transport http openplan3d-local ${url}`;
}

export function buildMcpJsonConfig(endpointUrl: string): string {
  const url = endpointUrl || 'http://localhost:5173/agent-bridge/mcp';
  return JSON.stringify(
    {
      mcpServers: {
        'openplan3d-local': {
          url,
        },
      },
    },
    null,
    2,
  );
}

export function buildCurlTestCommand(endpointUrl: string): string {
  const url = endpointUrl || 'http://localhost:5173/agent-bridge/mcp';
  return `curl -s ${url} -H "Content-Type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'`;
}

export function buildStdioMcpConfig(endpointUrl: string): string {
  const url = endpointUrl || 'http://localhost:5173/agent-bridge/mcp';
  return JSON.stringify(
    {
      mcpServers: {
        'openplan3d-local': {
          command: 'node',
          args: ['tooling/mcp-stdio.mjs'],
          env: { OPENPLAN3D_MCP_URL: url },
        },
      },
    },
    null,
    2,
  );
}
