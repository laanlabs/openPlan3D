<script lang="ts">
  import { t } from '$lib/i18n';
  import { modalDialog } from '$lib/utils/modalDialog';
  import { formatLengthPrecise, projectSettings } from '$lib/stores/settings';
  import {
    clearLaserHistory,
    isWebBluetoothSupported,
    laserFixedEndpoint,
    laserState,
    setLaserFeedback,
    type LaserReading,
  } from '$lib/stores/laserMeter';
  import {
    applyLaserMeasurementToSelection,
    connectLaserBle,
    disconnectLaser,
    enableHidMode,
    enableReekonHidMode,
    enableSimulatorMode,
    setDistoLaserPointer,
    submitHidText,
    triggerLaserMeasurement,
  } from '$lib/services/laserMeter';
  import type { HidInputUnit } from '$lib/utils/laserProtocol';
  import { profileShortLabel, type LaserProfileId } from '$lib/utils/laserProfiles';
  import LaserCustomBlePanel from './LaserCustomBlePanel.svelte';

  type Tab = 'ble' | 'hid' | 'simulator';
  let activeTab = $state<Tab>('ble');
  let hidTestText = $state('');
  let simInputMeters = $state('3.50');
  let bleSupported = $derived(isWebBluetoothSupported());

  $effect(() => {
    if ($laserState.dialogOpen) {
      simInputMeters = ($laserState.simulatedLengthCm / 100).toFixed(2);
      if ($laserState.mode === 'hid') activeTab = 'hid';
      else if ($laserState.mode === 'simulator') activeTab = 'simulator';
      else if ($laserState.mode === 'ble') activeTab = 'ble';
    }
  });

  function close() {
    laserState.update((state) => ({ ...state, dialogOpen: false }));
  }

  function setSimCm(cm: number) {
    laserState.update((state) => ({ ...state, simulatedLengthCm: cm }));
    simInputMeters = (cm / 100).toFixed(2);
  }

  function onSimMeasure() {
    const parsed = Number(simInputMeters.replace(',', '.'));
    const cm = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 10000) / 100 : $laserState.simulatedLengthCm;
    setSimCm(cm);
    if ($laserState.mode !== 'simulator') enableSimulatorMode();
    void triggerLaserMeasurement(cm);
  }

  function onHidSubmit(e: Event) {
    e.preventDefault();
    if (!hidTestText.trim()) return;
    if ($laserState.mode !== 'hid') enableHidMode($laserState.hidUnit);
    if (submitHidText(hidTestText)) hidTestText = '';
  }

  function applyHistoryItem(reading: LaserReading) {
    const result = applyLaserMeasurementToSelection(reading.lengthCm);
    if (result.ok) {
      setLaserFeedback({
        kind: 'success',
        message: `${formatLengthPrecise(reading.lengthCm, $projectSettings.units)} → ${result.kind}`,
      });
    } else {
      setLaserFeedback({ kind: 'error', message: result.error });
    }
  }

  const SIM_PRESETS = [180, 250, 320, 450];
  const HID_UNITS: HidInputUnit[] = ['m', 'cm', 'mm', 'ft', 'in'];
  const BLE_PROFILES: Array<{ id: LaserProfileId; label: string }> = [
    { id: 'auto', label: 'Auto (All Bluetooth lasers)' },
    { id: 'leica-disto', label: 'Leica DISTO' },
    { id: 'bosch-glm', label: 'Bosch GLM / PLR' },
    { id: 'generic-hm10', label: 'Generic HM-10 / FFE0 (ASCII / OEM)' },
    { id: 'generic-fff0', label: 'FFF0 (Mileseey / SNDWAY / UNI-T)' },
    { id: 'generic-ffb0', label: 'FFB0 / FF00 (Chinese OEM)' },
    { id: 'nordic-uart', label: 'Nordic UART (NUS)' },
    { id: 'generic-issc', label: 'Microchip ISSC' },
    { id: 'custom', label: 'Custom BLE UUID / REEKON SDK' },
  ];
</script>

{#if $laserState.dialogOpen}
  <dialog
    use:modalDialog
    class="modal-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 whitespace-normal text-left"
    aria-label={$t('laser.title')}
    onclick={(e) => { if (e.target === e.currentTarget) close(); }}
    oncancel={(e) => { e.preventDefault(); close(); }}
  >
    <div class="bg-white rounded-xl shadow-2xl w-[560px] max-w-[calc(100vw-2rem)] max-h-[88vh] flex flex-col overflow-hidden">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-gray-200">
        <div class="flex items-center gap-2">
          <span class="w-2.5 h-2.5 rounded-full {$laserState.mode !== 'disconnected' ? 'bg-emerald-500' : 'bg-gray-300'}"></span>
          <h2 class="text-base font-semibold text-gray-900">{$t('laser.title')}</h2>
          {#if $laserState.mode === 'ble' && $laserState.detectedProfile}
            <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-medium">
              {profileShortLabel($laserState.detectedProfile)}
            </span>
          {/if}
        </div>
        <button onclick={close} aria-label={$t('laser.close')} class="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
      </div>

      <div class="flex border-b border-gray-200 px-4 pt-2 gap-1 text-xs font-medium">
        <button
          onclick={() => activeTab = 'ble'}
          class="px-3 py-2 rounded-t-lg border-b-2 transition-colors {activeTab === 'ble' ? 'border-blue-600 text-blue-700 bg-blue-50/50' : 'border-transparent text-gray-500 hover:text-gray-700'}"
        >{$t('laser.tabBle')}</button>
        <button
          onclick={() => activeTab = 'hid'}
          class="px-3 py-2 rounded-t-lg border-b-2 transition-colors {activeTab === 'hid' ? 'border-blue-600 text-blue-700 bg-blue-50/50' : 'border-transparent text-gray-500 hover:text-gray-700'}"
        >{$t('laser.tabHid')}</button>
        <button
          onclick={() => activeTab = 'simulator'}
          class="px-3 py-2 rounded-t-lg border-b-2 transition-colors {activeTab === 'simulator' ? 'border-blue-600 text-blue-700 bg-blue-50/50' : 'border-transparent text-gray-500 hover:text-gray-700'}"
        >{$t('laser.tabSimulator')}</button>
      </div>

      <div class="overflow-y-auto overflow-x-hidden px-5 py-4 space-y-4 text-sm">
        {#if activeTab === 'ble'}
          <p class="text-xs text-gray-600">{$t('laser.bleHelp')}</p>
          {#if !bleSupported}
            <p role="status" class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              {$t('laser.bleUnsupported')}
            </p>
          {/if}
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label class="block min-w-0 sm:col-span-2">
              <span class="block text-xs text-gray-500">{$t('laser.profileLabel')}</span>
              <select
                value={$laserState.selectedProfile}
                onchange={(e) => {
                  const selectedProfile = e.currentTarget.value as LaserProfileId;
                  laserState.update((state) => ({ ...state, selectedProfile }));
                }}
                class="mt-1 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
              >
                {#each BLE_PROFILES as p}
                  <option value={p.id}>{p.label}</option>
                {/each}
              </select>
            </label>
            <label class="block min-w-0">
              <span class="block text-xs text-gray-500">{$t('laser.bleUnit')}</span>
              <select
                value={$laserState.bleDefaultUnit}
                onchange={(e) => {
                  const bleDefaultUnit = e.currentTarget.value as HidInputUnit;
                  laserState.update((state) => ({ ...state, bleDefaultUnit }));
                }}
                class="mt-1 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
              >
                {#each HID_UNITS as unit}
                  <option value={unit}>{unit}</option>
                {/each}
              </select>
            </label>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            {#if $laserState.mode === 'ble'}
              <button
                onclick={() => void triggerLaserMeasurement()}
                disabled={$laserState.status === 'measuring'}
                class="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >{$laserState.status === 'measuring' ? $t('laser.measuring') : $t('laser.measure')}</button>
              {#if $laserState.supportsLaserPointer}
                <button
                  onclick={() => void setDistoLaserPointer(!$laserState.laserOn)}
                  class="px-3 py-2 rounded-lg border border-gray-300 text-xs text-gray-700 hover:bg-gray-50"
                >{$laserState.laserOn ? $t('laser.laserOff') : $t('laser.laserOn')}</button>
              {/if}
              <button
                onclick={() => void disconnectLaser()}
                class="px-3 py-2 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50 ml-auto"
              >{$t('laser.disconnect')}</button>
            {:else}
              <button
                onclick={() => void connectLaserBle($laserState.selectedProfile)}
                disabled={!bleSupported || $laserState.status === 'connecting'}
                class="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >{$laserState.status === 'connecting' ? $t('laser.connecting') : $t('laser.connectBle')}</button>
            {/if}
          </div>
          {#if $laserState.selectedProfile === 'custom' || $laserState.mode === 'ble' || $laserState.rawPackets.length > 0}
            <LaserCustomBlePanel />
          {/if}
        {:else if activeTab === 'hid'}
          <div class="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-semibold text-amber-950">{$t('laser.reekonTitle')}</p>
              <button
                type="button"
                onclick={() => enableReekonHidMode()}
                class="px-2.5 py-1 rounded-md bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700 shrink-0"
              >{$t('laser.reekonEnable')}</button>
            </div>
            <p class="text-[11px] text-amber-900/90 leading-snug">{$t('laser.reekonHelp')}</p>
          </div>
          <p class="text-xs text-gray-600">{$t('laser.hidHelp')}</p>
          <label class="block min-w-0">
            <span class="block text-xs text-gray-500">{$t('laser.hidUnit')}</span>
            <select
              value={$laserState.hidUnit}
              onchange={(e) => {
                const unit = e.currentTarget.value as HidInputUnit;
                laserState.update((state) => ({ ...state, hidUnit: unit }));
              }}
              class="mt-1 w-full min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
            >
              {#each HID_UNITS as unit}
                <option value={unit}>{unit}</option>
              {/each}
            </select>
          </label>
          <div class="flex items-center gap-2">
            {#if $laserState.mode === 'hid'}
              <button
                onclick={() => void disconnectLaser()}
                class="px-3 py-2 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50"
              >{$t('laser.disconnect')}</button>
            {:else}
              <button
                onclick={() => enableHidMode($laserState.hidUnit)}
                class="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >{$t('laser.enableHid')}</button>
            {/if}
          </div>
          <form onsubmit={onHidSubmit} class="flex gap-2">
            <input
              type="text"
              bind:value={hidTestText}
              placeholder="3.452 m / 12 3/16&quot; / 3' 4-1/2&quot;"
              aria-label={$t('laser.hidInput')}
              class="flex-1 min-w-0 px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs"
            />
            <button type="submit" class="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-700">
              {$t('laser.send')}
            </button>
          </form>
        {:else}
          <p class="text-xs text-gray-600">{$t('laser.simHelp')}</p>
          <div class="flex flex-wrap gap-1.5">
            {#each SIM_PRESETS as cm}
              <button
                onclick={() => setSimCm(cm)}
                class="px-2.5 py-1 rounded-md text-xs border transition-colors {$laserState.simulatedLengthCm === cm ? 'border-blue-500 bg-blue-50 text-blue-700 font-medium' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}"
              >{(cm / 100).toFixed(2)} m</button>
            {/each}
          </div>
          <div class="flex items-center gap-2">
            <label class="flex items-center gap-1.5 text-xs text-gray-600 flex-1">
              <span>{$t('laser.simDistance')}</span>
              <input type="text" bind:value={simInputMeters} class="w-24 px-2 py-1.5 border border-gray-300 rounded-lg text-xs tabular-nums" />
              <span>m</span>
            </label>
            <button onclick={onSimMeasure} class="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
              {$t('laser.triggerMeasure')}
            </button>
          </div>
          <div class="flex items-center gap-2">
            {#if $laserState.mode === 'simulator'}
              <button onclick={() => void disconnectLaser()} class="px-3 py-1.5 rounded-lg border border-red-200 text-xs text-red-700 hover:bg-red-50">{$t('laser.disconnect')}</button>
            {:else}
              <button onclick={enableSimulatorMode} class="px-3 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-700 hover:bg-gray-50">{$t('laser.enableSimulator')}</button>
            {/if}
          </div>
        {/if}

        <div class="border-t border-gray-100 pt-3 flex flex-wrap items-center justify-between gap-3">
          <label class="flex items-center gap-2 text-xs text-gray-700">
            <input
              type="checkbox"
              checked={$laserState.autoApply}
              onchange={(e) => {
                const checked = e.currentTarget.checked;
                laserState.update((state) => ({ ...state, autoApply: checked }));
              }}
              class="rounded border-gray-300"
            />
            {$t('laser.autoApply')}
          </label>
          <label class="flex items-center gap-2 text-xs text-gray-600">
            <span>{$t('laser.fixedEndpoint')}</span>
            <select
              value={$laserFixedEndpoint}
              onchange={(e) => laserFixedEndpoint.set(e.currentTarget.value as 'start' | 'end')}
              class="px-2 py-1 border border-gray-300 rounded text-xs"
            >
              <option value="start">{$t('wallProperties.start')}</option>
              <option value="end">{$t('wallProperties.end')}</option>
            </select>
          </label>
        </div>

        {#if $laserState.feedback}
          <p
            role="status"
            class="text-xs rounded-lg px-3 py-2 border {$laserState.feedback.kind === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : $laserState.feedback.kind === 'error' ? 'bg-red-50 border-red-200 text-red-800' : 'bg-blue-50 border-blue-200 text-blue-800'}"
          >{$laserState.feedback.message}</p>
        {/if}

        <div class="border-t border-gray-100 pt-3">
          <div class="flex items-center justify-between mb-2">
            <h3 class="text-xs font-semibold text-gray-700">{$t('laser.history')}</h3>
            {#if $laserState.history.length}
              <button onclick={clearLaserHistory} class="text-[11px] text-gray-500 hover:text-gray-800 underline">{$t('laser.clearHistory')}</button>
            {/if}
          </div>
          {#if $laserState.history.length === 0}
            <p class="text-xs text-gray-400">{$t('laser.noReadings')}</p>
          {:else}
            <ul class="space-y-1 max-h-40 overflow-y-auto">
              {#each $laserState.history as item (item.id)}
                <li class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-gray-50 text-xs">
                  <span class="font-mono font-semibold text-gray-900 tabular-nums">{formatLengthPrecise(item.lengthCm, $projectSettings.units)}</span>
                  <span class="text-[10px] uppercase tracking-wide text-gray-400">{item.source}</span>
                  {#if item.inclinationDeg !== null && item.inclinationDeg !== undefined}
                    <span class="text-[10px] text-gray-500 tabular-nums">{item.inclinationDeg.toFixed(1)}°</span>
                  {/if}
                  <button onclick={() => applyHistoryItem(item)} class="ml-auto px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-medium">
                    {$t('laser.apply')}
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </div>
    </div>
  </dialog>
{/if}
