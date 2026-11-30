import { expect, it, vi } from 'vitest';
import { get } from 'svelte/store';
import { mockStorage } from './fixtures/indexeddb';
import { rememberedFlag } from '$lib/stores/panelState';

// Issue #164: the Properties panel, once opened from its tab, must not be gone after a reload.

it('remembers an open panel across reloads and writes nothing until it changes', () => {
  const data = mockStorage();
  const panel = rememberedFlag('o3d_test_panel');
  expect(get(panel)).toBe(false);
  panel.set(false);
  expect(localStorage.setItem).not.toHaveBeenCalled();
  panel.set(true);
  expect(data.get('o3d_test_panel')).toBe('true');
  expect(get(rememberedFlag('o3d_test_panel'))).toBe(true);
  panel.update(open => !open);
  expect(get(panel)).toBe(false);
  expect(get(rememberedFlag('o3d_test_panel'))).toBe(false);
});

it('keeps the choice for the session when storage is blocked or full', () => {
  vi.stubGlobal('localStorage', {
    getItem() { throw new DOMException('Access is denied for this document.', 'SecurityError'); },
    setItem() { throw new DOMException('Full', 'QuotaExceededError'); },
  });
  const panel = rememberedFlag('o3d_test_panel');
  expect(get(panel)).toBe(false);
  expect(() => panel.set(true)).not.toThrow();
  expect(get(panel)).toBe(true);
});

it('loads on the server, where there is no storage', () => {
  vi.stubGlobal('localStorage', undefined);
  expect(get(rememberedFlag('o3d_test_panel'))).toBe(false);
});
