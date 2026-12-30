import { writable } from 'svelte/store';

export interface McpActivityEntry {
  id: string;
  tool: string;
  ok: boolean;
  at: string;
  summary?: string;
}

export interface McpBridgeState {
  enabled: boolean;
  connected: boolean;
  lanMode: boolean;
  endpointUrl: string;
  requestCount: number;
  lastActivityAt: string | null;
  recentCalls: McpActivityEntry[];
}

const MAX_RECENT = 20;

export const mcpDialogOpen = writable<boolean>(false);

export const mcpBridgeState = writable<McpBridgeState>({
  enabled: false,
  connected: false,
  lanMode: false,
  endpointUrl: '',
  requestCount: 0,
  lastActivityAt: null,
  recentCalls: [],
});

export function setMcpBridgeConnection(patch: Partial<McpBridgeState>): void {
  mcpBridgeState.update((state) => ({ ...state, ...patch }));
}

export function recordMcpCall(tool: string, ok: boolean, summary?: string): void {
  const at = new Date().toISOString();
  const entry: McpActivityEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    tool,
    ok,
    at,
    summary,
  };
  mcpBridgeState.update((state) => ({
    ...state,
    requestCount: state.requestCount + 1,
    lastActivityAt: at,
    recentCalls: [entry, ...state.recentCalls].slice(0, MAX_RECENT),
  }));
}

export function clearMcpActivity(): void {
  mcpBridgeState.update((state) => ({
    ...state,
    requestCount: 0,
    lastActivityAt: null,
    recentCalls: [],
  }));
}
