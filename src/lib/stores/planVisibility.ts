import { get } from 'svelte/store';
import { layerVisibility } from './project';
import { projectSettings } from './settings';
import { planExportVisibility, type PlanExportVisibility } from '$lib/utils/exportVisibility';

/** What the plan exports draw right now: the 2D view's layers, room labels and automatic dimension settings. */
export function currentPlanExportVisibility(): PlanExportVisibility {
  return planExportVisibility(get(layerVisibility), get(projectSettings));
}

/** Whether the 2D plan draws the plot boundary right now: Element List → Also show → Plot boundary (a project without a boundary has no such row). */
export function plotBoundaryShown(): boolean {
  return get(layerVisibility).plotBoundary;
}
