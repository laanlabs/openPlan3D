import { writable } from 'svelte/store';

export type ProSuiteTab = 'phases' | 'furnish' | 'brands' | 'mep' | 'shopping' | 'budget' | 'solar' | 'ifc';

export const proSuiteDialogOpen = writable<boolean>(false);
export const proSuiteTab = writable<ProSuiteTab>('phases');
