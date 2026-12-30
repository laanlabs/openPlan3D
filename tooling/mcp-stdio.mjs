#!/usr/bin/env node
/**
 * Standalone stdio <-> HTTP bridge for the local OpenPlan3D MCP server.
 *
 * Lets MCP clients that speak stdio (Antigravity, Claude Desktop, Cursor) talk to
 * http://localhost:5173/agent-bridge/mcp (or OPENPLAN3D_MCP_URL) without extra dependencies.
 */
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const DEFAULT_URL = process.env.OPENPLAN3D_MCP_URL || 'http://localhost:5173/agent-bridge/mcp';

/**
 * Forward one JSON-RPC line to the OpenPlan3D local MCP HTTP endpoint.
 * Returns the JSON response string to write to stdout, or null for notifications.
 * @param {string} line
 * @param {string} [endpointUrl]
 * @param {typeof fetch} [fetchImpl]
 */
export async function forwardJsonRpcLine(line, endpointUrl = DEFAULT_URL, fetchImpl = fetch) {
  const trimmed = String(line ?? '').trim();
  if (!trimmed) return null;

  let parsedId = null;
  try {
    const msg = JSON.parse(trimmed);
    if (msg && typeof msg === 'object' && !Array.isArray(msg) && 'id' in msg) parsedId = msg.id ?? null;
  } catch {
    return JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } });
  }

  try {
    const res = await fetchImpl(endpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: trimmed,
    });
    if (res.status === 202) return null;
    const text = await res.text();
    if (!res.ok) {
      return JSON.stringify({
        jsonrpc: '2.0',
        id: parsedId,
        error: { code: -32000, message: `OpenPlan3D MCP HTTP ${res.status}: ${text.slice(0, 300) || res.statusText}` },
      });
    }
    return text.trim() || null;
  } catch (error) {
    return JSON.stringify({
      jsonrpc: '2.0',
      id: parsedId,
      error: {
        code: -32000,
        message: `Cannot reach OpenPlan3D MCP at ${endpointUrl} (${error instanceof Error ? error.message : String(error)}). Start the editor with "npm run dev" or set OPENPLAN3D_MCP_URL.`,
      },
    });
  }
}

function startCli() {
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  rl.on('line', async (line) => {
    const response = await forwardJsonRpcLine(line, DEFAULT_URL);
    if (response) process.stdout.write(`${response}\n`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startCli();
}
