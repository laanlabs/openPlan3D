<script lang="ts">
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { currentProject } from '$lib/stores/project';
  import { clearMcpActivity, mcpBridgeState, mcpDialogOpen } from '$lib/stores/mcpBridge';
  import {
    MCP_TOOL_CATALOG,
    buildClaudeCliCommand,
    buildCurlTestCommand,
    buildMcpJsonConfig,
    buildStdioMcpConfig,
  } from '$lib/utils/mcpConfigSnippets';

  type SnippetTab = 'claude' | 'json' | 'stdio' | 'curl';
  let snippetTab = $state<SnippetTab>('claude');
  let copiedKey = $state<string | null>(null);
  let testState = $state<{ status: 'idle' | 'testing' | 'ok' | 'error'; message: string }>({ status: 'idle', message: '' });

  let endpoint = $derived($mcpBridgeState.endpointUrl || 'http://localhost:5173/agent-bridge/mcp');
  let snippetText = $derived(
    snippetTab === 'claude'
      ? buildClaudeCliCommand(endpoint)
      : snippetTab === 'json'
        ? buildMcpJsonConfig(endpoint)
        : snippetTab === 'stdio'
          ? buildStdioMcpConfig(endpoint)
          : buildCurlTestCommand(endpoint),
  );

  function close() {
    mcpDialogOpen.set(false);
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      copiedKey = key;
      setTimeout(() => { if (copiedKey === key) copiedKey = null; }, 1800);
    } catch {
      copiedKey = null;
    }
  }

  async function testConnection() {
    testState = { status: 'testing', message: '' };
    const started = performance.now();
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const count = Array.isArray(data?.result?.tools) ? data.result.tools.length : 0;
      const ms = Math.round(performance.now() - started);
      testState = { status: 'ok', message: `${count} tools · ${ms} ms` };
    } catch (error) {
      testState = { status: 'error', message: error instanceof Error ? error.message : 'Request failed' };
    }
  }
</script>

{#if $mcpDialogOpen}
  <dialog
    use:modalDialog
    class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
    aria-label={$t('mcpPanel.title')}
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    oncancel={(e) => { e.preventDefault(); close(); }}
  >
    <div class="bg-white rounded-xl shadow-2xl w-[560px] max-w-full max-h-[88vh] flex flex-col overflow-hidden">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-gray-200">
        <div class="flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full {$mcpBridgeState.connected ? 'bg-emerald-500' : $mcpBridgeState.enabled ? 'bg-amber-400' : 'bg-gray-300'}"></span>
          <h2 class="text-base font-semibold text-gray-900">{$t('mcpPanel.title')}</h2>
        </div>
        <button onclick={close} aria-label={$t('mcpPanel.close')} class="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
      </div>

      <div class="overflow-y-auto px-5 py-4 space-y-4 text-xs">
        <div class="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-semibold text-gray-800">
              {$mcpBridgeState.connected ? $t('mcpPanel.connected') : $mcpBridgeState.enabled ? $t('mcpPanel.waiting') : $t('mcpPanel.inactive')}
            </span>
            <span class="text-gray-500 tabular-nums">{$t('mcpPanel.requests')}: {$mcpBridgeState.requestCount}</span>
          </div>
          {#if $currentProject}
            <p class="text-gray-500 truncate">{$t('mcpPanel.projectId')}: <span class="font-mono text-gray-700">{$currentProject.id}</span></p>
          {/if}
          <div class="flex items-center gap-2">
            <code class="flex-1 px-2.5 py-1.5 rounded bg-white border border-gray-200 font-mono text-[11px] text-gray-800 truncate">{endpoint}</code>
            <button
              onclick={() => void copyText(endpoint, 'endpoint')}
              class="px-2.5 py-1.5 rounded border border-gray-300 bg-white hover:bg-gray-100 font-medium text-gray-700 shrink-0"
            >{copiedKey === 'endpoint' ? $t('mcpPanel.copied') : $t('mcpPanel.copy')}</button>
            <button
              onclick={() => void testConnection()}
              disabled={testState.status === 'testing'}
              class="px-2.5 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700 font-medium shrink-0 disabled:opacity-50"
            >{$t('mcpPanel.test')}</button>
          </div>
          {#if testState.status !== 'idle' && testState.status !== 'testing'}
            <p role="status" class="{testState.status === 'ok' ? 'text-emerald-700' : 'text-red-700'} font-medium">{testState.message}</p>
          {/if}
          {#if !$mcpBridgeState.enabled}
            <p class="text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">{$t('mcpPanel.devHint')}</p>
          {/if}
        </div>

        <div class="space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex gap-1">
              <button onclick={() => snippetTab = 'claude'} class="px-2.5 py-1 rounded-md border {snippetTab === 'claude' ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 text-gray-600'}">Claude Code</button>
              <button onclick={() => snippetTab = 'json'} class="px-2.5 py-1 rounded-md border {snippetTab === 'json' ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 text-gray-600'}">JSON</button>
              <button onclick={() => snippetTab = 'stdio'} class="px-2.5 py-1 rounded-md border {snippetTab === 'stdio' ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 text-gray-600'}">stdio</button>
              <button onclick={() => snippetTab = 'curl'} class="px-2.5 py-1 rounded-md border {snippetTab === 'curl' ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 text-gray-600'}">curl</button>
            </div>
            <button
              onclick={() => void copyText(snippetText, 'snippet')}
              class="px-2.5 py-1 rounded border border-gray-300 hover:bg-gray-100 font-medium text-gray-700"
            >{copiedKey === 'snippet' ? $t('mcpPanel.copied') : $t('mcpPanel.copyConfig')}</button>
          </div>
          <pre class="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">{snippetText}</pre>
        </div>

        <div>
          <h3 class="font-semibold text-gray-800 mb-2">{$t('mcpPanel.tools')} ({MCP_TOOL_CATALOG.length})</h3>
          <ul class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto pr-1">
            {#each MCP_TOOL_CATALOG as tool (tool.name)}
              <li class="border border-gray-200 rounded-lg p-2 bg-white">
                <div class="flex items-center justify-between gap-1 mb-0.5">
                  <code class="font-mono text-[11px] font-semibold text-gray-900 truncate">{tool.name}</code>
                  <span class="text-[10px] px-1.5 py-0.5 rounded {tool.readOnly ? 'bg-slate-100 text-slate-600' : 'bg-blue-50 text-blue-700'}">
                    {tool.readOnly ? $t('mcpPanel.readOnly') : $t('mcpPanel.write')}
                  </span>
                </div>
                <p class="text-[11px] text-gray-500 leading-snug">{tool.summary}</p>
              </li>
            {/each}
          </ul>
        </div>

        <div class="border-t border-gray-100 pt-3">
          <div class="flex items-center justify-between mb-1.5">
            <h3 class="font-semibold text-gray-800">{$t('mcpPanel.activity')}</h3>
            {#if $mcpBridgeState.recentCalls.length}
              <button onclick={clearMcpActivity} class="text-[11px] text-gray-500 hover:text-gray-800 underline">{$t('mcpPanel.clear')}</button>
            {/if}
          </div>
          {#if $mcpBridgeState.recentCalls.length === 0}
            <p class="text-gray-400">{$t('mcpPanel.noActivity')}</p>
          {:else}
            <ul class="space-y-1 max-h-32 overflow-y-auto">
              {#each $mcpBridgeState.recentCalls as call (call.id)}
                <li class="flex items-center gap-2 px-2 py-1 rounded bg-gray-50">
                  <span class="w-1.5 h-1.5 rounded-full {call.ok ? 'bg-emerald-500' : 'bg-red-500'}"></span>
                  <code class="font-mono text-[11px] text-gray-800">{call.tool}</code>
                  {#if call.summary}<span class="text-gray-500 truncate">{call.summary}</span>{/if}
                  <time class="ml-auto text-[10px] text-gray-400 tabular-nums">{new Date(call.at).toLocaleTimeString()}</time>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </div>
    </div>
  </dialog>
{/if}
