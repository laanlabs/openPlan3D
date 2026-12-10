import { writable } from 'svelte/store';
import type { Point } from '$lib/models/types';

/**
 * The outline of each detected room by room id, as the 2D canvas (and the 3D edit overlay) last
 * traced them. Room detection is the expensive part; whoever needs "which room is this point in"
 * (the Element List's names, the announcer) reads the result here instead of detecting again.
 */
export const roomPolygonsStore = writable<ReadonlyMap<string, Point[]>>(new Map());
