/**
 * Rules the editor applies to its own edits that an agent's operations (agentOps.ts) must follow too: a locked wall
 * keeps its place, a wall's three heights agree, and a removed element leaves its group. Each returns a sentence for
 * the agent when the operation is refused, or null.
 */
const LOCKED_FIELDS = ['start', 'end', 'curvePoint', 'thickness'] as const; // the fields a lock freezes (wallLock.ts)
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const height = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * Finish an `update` of a wall. `before` is the wall as it was, `wall` the copy with `set` applied (changed here).
 * Locked: geometry may not change unless the same operation unlocks the wall; looks and heights may.
 * Heights: as the editor's updateWall. `height` alone makes the wall level, so it also replaces a start and end
 * height the wall has; a start or end height makes `height` the taller of the two.
 */
export function agentWallUpdate(before: Record<string, any>, wall: Record<string, any>, set: Record<string, unknown>): string | null {
  if (before.locked === true && wall.locked === true) {
    const frozen = LOCKED_FIELDS.filter(key => key in set && !same(before[key], wall[key]));
    if (frozen.length) {
      return `wall "${before.id}" is locked, so its ${frozen.join(', ')} can't change. Looks and heights can. ` +
        'To move or resize it, unlock it first: {"op": "update", "id": "' + before.id + '", "set": {"locked": null}}.';
    }
  }
  const ends = 'startHeight' in set || 'endHeight' in set;
  if ('height' in set && !ends) {
    if (height(wall.height) && (before.startHeight !== undefined || before.endHeight !== undefined)) {
      wall.startHeight = wall.height;
      wall.endHeight = wall.height;
    }
  } else if (ends) {
    const start = wall.startHeight ?? wall.height, end = wall.endHeight ?? wall.height;
    if (height(start) && height(end)) wall.height = Math.max(start, end);
  }
  return null;
}

/** The editor does not delete a locked wall; neither does an agent. */
export function lockedWallRemoval(wall: Record<string, any>): string | null {
  return wall.locked === true
    ? `wall "${wall.id}" is locked and was not removed. Unlock it first: {"op": "update", "id": "${wall.id}", "set": {"locked": null}}.`
    : null;
}

/** Take a removed element out of the floor's groups; a group left with fewer than two members is dropped, as in the editor. */
export function withoutGroupMember(floor: Record<string, any>, id: string): void {
  if (!Array.isArray(floor.groups)) return;
  floor.groups = floor.groups
    .map((group: any) => Array.isArray(group?.elementIds) && group.elementIds.includes(id)
      ? { ...group, elementIds: group.elementIds.filter((member: unknown) => member !== id) } : group)
    .filter((group: any) => !Array.isArray(group?.elementIds) || group.elementIds.length >= 2);
}
