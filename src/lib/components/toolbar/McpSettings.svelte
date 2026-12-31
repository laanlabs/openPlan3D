<script lang="ts">
  import { t } from '$lib/i18n';
  import { currentProject } from '$lib/stores/project';
  import { clearMcpActivity, mcpBridgeState } from '$lib/stores/mcpBridge';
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

  const snippetTabClass = (id: SnippetTab) => `px-2.5 py-1 rounded-md border ${snippetTab === id ? 'border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' : 'border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300'}`;
  const secondaryButton = 'px-2.5 py-1.5 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600 font-medium text-gray-700 dark:text-gray-200 shrink-0';
</script>

<div data-mcp-settings class="space-y-4 text-xs text-gray-700 dark:text-gray-200">
  <h3 class="text-base font-semibold text-gray-900 dark:text-gray-100">{$t('mcpPanel.title')}</h3>

  <div class="grid gap-4 md:grid-cols-5">
    <div class="min-w-0 space-y-4 md:col-span-2">
      <div class="space-y-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700/40 p-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="font-semibold text-gray-800 dark:text-gray-100">
            {$mcpBridgeState.connected ? $t('mcpPanel.connected') : $mcpBridgeState.enabled ? $t('mcpPanel.waiting') : $t('mcpPanel.inactive')}
          </span>
          <span class="text-gray-500 dark:text-gray-400 tabular-nums">{$t('mcpPanel.requests')}: {$mcpBridgeState.requestCount}</span>
        </div>
        {#if $currentProject}
          <p class="text-gray-500 dark:text-gray-400 truncate">{$t('mcpPanel.projectId')}: <span class="font-mono text-gray-700 dark:text-gray-300">{$currentProject.id}</span></p>
        {/if}
        <div class="space-y-2">
          <code class="block w-full px-2.5 py-1.5 rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 font-mono text-[11px] text-gray-800 dark:text-gray-200 whitespace-normal break-all">{endpoint}</code>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" onclick={() => void copyText(endpoint, 'endpoint')} class={secondaryButton}>
              {copiedKey === 'endpoint' ? $t('mcpPanel.copied') : $t('mcpPanel.copy')}
            </button>
            <button
              type="button"
              onclick={() => void testConnection()}
              disabled={testState.status === 'testing'}
              class="px-2.5 py-1.5 rounded bg-blue-600 text-white hover:bg-blue-700 font-medium shrink-0 disabled:opacity-50"
            >{$t('mcpPanel.test')}</button>
          </div>
        </div>
        {#if testState.status !== 'idle' && testState.status !== 'testing'}
          <p role="status" class="{testState.status === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'} font-medium">{testState.message}</p>
        {/if}
        {#if !$mcpBridgeState.enabled}
          <p class="text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded p-2">{$t('mcpPanel.devHint')}</p>
        {/if}
      </div>

      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap gap-1">
            <button type="button" onclick={() => snippetTab = 'claude'} class={snippetTabClass('claude')}>Claude Code</button>
            <button type="button" onclick={() => snippetTab = 'json'} class={snippetTabClass('json')}>JSON</button>
            <button type="button" onclick={() => snippetTab = 'stdio'} class={snippetTabClass('stdio')}>stdio</button>
            <button type="button" onclick={() => snippetTab = 'curl'} class={snippetTabClass('curl')}>curl</button>
          </div>
          <button type="button" onclick={() => void copyText(snippetText, 'snippet')} class="px-2.5 py-1 rounded border border-gray-300 dark:border-gray-600 hover:bg-gray-100 dark:hover:bg-gray-600 font-medium text-gray-700 dark:text-gray-200">
            {copiedKey === 'snippet' ? $t('mcpPanel.copied') : $t('mcpPanel.copyConfig')}
          </button>
        </div>
        <pre class="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] whitespace-pre-wrap break-all max-h-72 overflow-y-auto">{snippetText}</pre>
      </div>
    </div>

    <div class="min-w-0 space-y-4 md:col-span-3">
      <div>
        <h3 class="font-semibold text-gray-800 dark:text-gray-100 mb-2">{$t('mcpPanel.tools')} ({MCP_TOOL_CATALOG.length})</h3>
        <ul class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-80 overflow-y-auto pr-1">
          {#each MCP_TOOL_CATALOG as tool (tool.name)}
            <li class="min-w-0 border border-gray-200 dark:border-gray-600 rounded-lg p-2 bg-white dark:bg-gray-700/40">
              <div class="flex items-center justify-between gap-1 mb-0.5 min-w-0">
                <code class="font-mono text-[11px] font-semibold text-gray-900 dark:text-gray-100 truncate min-w-0">{tool.name}</code>
                <span class="text-[10px] px-1.5 py-0.5 rounded {tool.readOnly ? 'bg-slate-100 text-slate-600 dark:bg-slate-600 dark:text-slate-200' : 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'}">
                  {tool.readOnly ? $t('mcpPanel.readOnly') : $t('mcpPanel.write')}
                </span>
              </div>
              <p class="text-[11px] text-gray-500 dark:text-gray-400 leading-snug">{tool.summary}</p>
            </li>
          {/each}
        </ul>
      </div>

      <div class="border-t border-gray-100 dark:border-gray-700 pt-3">
        <div class="flex items-center justify-between mb-1.5">
          <h3 class="font-semibold text-gray-800 dark:text-gray-100">{$t('mcpPanel.activity')}</h3>
          {#if $mcpBridgeState.recentCalls.length}
            <button type="button" onclick={clearMcpActivity} class="text-[11px] text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200 underline">{$t('mcpPanel.clear')}</button>
          {/if}
        </div>
        {#if $mcpBridgeState.recentCalls.length === 0}
          <p class="text-gray-400 dark:text-gray-500">{$t('mcpPanel.noActivity')}</p>
        {:else}
          <ul class="space-y-1 max-h-40 overflow-y-auto">
            {#each $mcpBridgeState.recentCalls as call (call.id)}
              <li class="flex items-center gap-2 px-2 py-1 rounded bg-gray-50 dark:bg-gray-700/40">
                <span class="w-1.5 h-1.5 rounded-full {call.ok ? 'bg-emerald-500' : 'bg-red-500'}"></span>
                <code class="font-mono text-[11px] text-gray-800 dark:text-gray-200">{call.tool}</code>
                {#if call.summary}<span class="text-gray-500 dark:text-gray-400 truncate">{call.summary}</span>{/if}
                <time class="ml-auto text-[10px] text-gray-400 dark:text-gray-500 tabular-nums">{new Date(call.at).toLocaleTimeString()}</time>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>
  </div>
</div>
