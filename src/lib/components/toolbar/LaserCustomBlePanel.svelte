<script lang="ts">
  import { t } from '$lib/i18n';
  import { clearRawBlePackets, laserState, updateCustomBleProfile } from '$lib/stores/laserMeter';
  import type { BlePayloadFormat, HidInputUnit } from '$lib/utils/laserProtocol';

  const FORMATS: Array<{ id: BlePayloadFormat; label: string }> = [
    { id: 'auto', label: 'Auto (ASCII / Binary)' },
    { id: 'ascii', label: 'ASCII / Text' },
    { id: 'float32_le_m', label: 'Float32 LE (m)' },
    { id: 'uint32_le_mm', label: 'UInt32 LE (mm)' },
    { id: 'uint16_le_mm', label: 'UInt16 LE (mm)' },
    { id: 'uint16_be_mm', label: 'UInt16 BE (mm)' },
    { id: 'bosch_glm', label: 'Bosch GLM (C0 55)' },
    { id: 'leica_disto', label: 'Leica DISTO (Float32 LE)' },
  ];

  const UNITS: HidInputUnit[] = ['m', 'cm', 'mm', 'ft', 'in'];
  let inspectorOpen = $state(false);
  let showOffset = $derived(['float32_le_m', 'uint32_le_mm', 'uint16_le_mm', 'uint16_be_mm'].includes($laserState.customProfile.payloadFormat));
  const shortUuid = (uuid: string) => (uuid.length > 12 ? `${uuid.slice(0, 8)}…` : uuid);
</script>

{#if $laserState.selectedProfile === 'custom'}
  <div class="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
    <p class="font-semibold text-slate-800">{$t('laser.customTitle')}</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <label class="block min-w-0 sm:col-span-2">
        <span class="block text-[11px] text-gray-600">{$t('laser.customServiceUuid')}</span>
        <input
          type="text"
          value={$laserState.customProfile.serviceUuid}
          oninput={(e) => updateCustomBleProfile({ serviceUuid: e.currentTarget.value })}
          placeholder="ffe0 / 6e400001-b5a3-f393-e0a9-e50e24dcca9e"
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white font-mono text-[11px]"
        />
      </label>
      <label class="block min-w-0">
        <span class="block text-[11px] text-gray-600">{$t('laser.customNotifyUuid')}</span>
        <input
          type="text"
          value={$laserState.customProfile.notifyCharacteristicUuid}
          oninput={(e) => updateCustomBleProfile({ notifyCharacteristicUuid: e.currentTarget.value })}
          placeholder="ffe1"
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white font-mono text-[11px]"
        />
      </label>
      <label class="block min-w-0">
        <span class="block text-[11px] text-gray-600">{$t('laser.customWriteUuid')}</span>
        <input
          type="text"
          value={$laserState.customProfile.writeCharacteristicUuid}
          oninput={(e) => updateCustomBleProfile({ writeCharacteristicUuid: e.currentTarget.value })}
          placeholder="ffe2"
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white font-mono text-[11px]"
        />
      </label>
      <label class="block min-w-0">
        <span class="block text-[11px] text-gray-600">{$t('laser.customFormat')}</span>
        <select
          value={$laserState.customProfile.payloadFormat}
          onchange={(e) => updateCustomBleProfile({ payloadFormat: e.currentTarget.value as BlePayloadFormat })}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
        >
          {#each FORMATS as fmt}
            <option value={fmt.id}>{fmt.label}</option>
          {/each}
        </select>
      </label>
      {#if showOffset}
        <label class="block min-w-0">
          <span class="block text-[11px] text-gray-600">{$t('laser.customOffset')}</span>
          <input
            type="number"
            min="0"
            max="64"
            value={$laserState.customProfile.byteOffset}
            oninput={(e) => updateCustomBleProfile({ byteOffset: Math.max(0, Number(e.currentTarget.value) || 0) })}
            class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
          />
        </label>
      {:else}
        <label class="block min-w-0">
          <span class="block text-[11px] text-gray-600">{$t('laser.hidUnit')}</span>
          <select
            value={$laserState.customProfile.defaultUnit}
            onchange={(e) => updateCustomBleProfile({ defaultUnit: e.currentTarget.value as HidInputUnit })}
            class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white text-[11px]"
          >
            {#each UNITS as unit}
              <option value={unit}>{unit}</option>
            {/each}
          </select>
        </label>
      {/if}
      <label class="block min-w-0 sm:col-span-2">
        <span class="block text-[11px] text-gray-600">{$t('laser.customInitHex')}</span>
        <input
          type="text"
          value={$laserState.customProfile.initCommandHex}
          oninput={(e) => updateCustomBleProfile({ initCommandHex: e.currentTarget.value })}
          placeholder="C0 55 02 01 00 1A"
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white font-mono text-[11px]"
        />
      </label>
      <label class="block min-w-0 sm:col-span-2">
        <span class="flex items-center justify-between text-[11px] text-gray-600">
          <span>{$t('laser.customTrigger')}</span>
          <span class="inline-flex items-center gap-1">
            <input
              type="checkbox"
              checked={$laserState.customProfile.triggerAsHex}
              onchange={(e) => updateCustomBleProfile({ triggerAsHex: e.currentTarget.checked })}
              class="rounded border-gray-300"
            />
            Hex
          </span>
        </span>
        <input
          type="text"
          value={$laserState.customProfile.triggerCommand}
          oninput={(e) => updateCustomBleProfile({ triggerCommand: e.currentTarget.value })}
          placeholder={$laserState.customProfile.triggerAsHex ? 'C0 40 00 EE' : 'M\\r\\n'}
          class="mt-0.5 w-full min-w-0 px-2 py-1 border border-gray-300 rounded bg-white font-mono text-[11px]"
        />
      </label>
    </div>
  </div>
{/if}

<div class="border border-gray-200 rounded-lg overflow-hidden">
  <button
    type="button"
    onclick={() => inspectorOpen = !inspectorOpen}
    class="w-full px-3 py-1.5 bg-gray-50 hover:bg-gray-100 flex items-center justify-between text-[11px] font-medium text-gray-700"
  >
    <span>{$t('laser.packetInspector')} ({$laserState.rawPackets.length})</span>
    <span>{inspectorOpen ? '▴' : '▾'}</span>
  </button>
  {#if inspectorOpen}
    <div class="p-2 bg-slate-900 text-slate-100 space-y-1.5">
      <div class="flex items-center justify-between text-[10px] text-slate-400">
        <span>{$t('laser.packetHint')}</span>
        {#if $laserState.rawPackets.length}
          <button type="button" onclick={clearRawBlePackets} class="underline hover:text-white">{$t('laser.clearHistory')}</button>
        {/if}
      </div>
      {#if $laserState.rawPackets.length === 0}
        <p class="text-[11px] text-slate-400 py-1">{$t('laser.noPackets')}</p>
      {:else}
        <ul class="space-y-1 max-h-36 overflow-y-auto font-mono text-[10px]">
          {#each $laserState.rawPackets as pkt (pkt.id)}
            <li class="px-2 py-1 rounded bg-slate-800 space-y-0.5">
              <div class="flex items-center justify-between gap-2 text-slate-400">
                <span>{shortUuid(pkt.characteristicUuid)}</span>
                <span class="{pkt.parsedCm !== null ? 'text-emerald-400' : 'text-slate-500'}">
                  {pkt.parsedCm !== null ? `${pkt.parsedCm.toFixed(2)} cm` : '—'}
                </span>
              </div>
              <div class="text-sky-300 break-all">{pkt.hex}</div>
              <div class="text-slate-300 truncate">{pkt.ascii}</div>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</div>
