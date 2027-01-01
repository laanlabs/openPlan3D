import { writable } from 'svelte/store';
import type { PhaseViewMode } from '$lib/utils/renovationPhase';

export const phaseViewMode = writable<PhaseViewMode>('all');
