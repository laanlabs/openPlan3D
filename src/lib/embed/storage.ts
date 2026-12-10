import { randomUUID } from '$lib/utils/contentHash';
import { EMBED_RETIRED_PREFIX, EMBED_SLOT_PREFIX, request, transaction, withDatabase } from '$lib/services/localDatabase';

/**
 * Where an embedded plan is kept (docs/embedding-v1.md): one slot per host origin and host `id`, and one more
 * per origin for plans without an `id`. An origin has no `#`, so the two parts cannot run into each other.
 */
export const embedSlotKey = (origin: string, id?: string): string => `${EMBED_SLOT_PREFIX}${origin}#${id ?? ''}`;

/**
 * The project id this slot saves under, chosen here and never taken from the host: a host cannot name a
 * library project. `fresh` gives the slot a new id and retires the old one (its stored copy was unreadable),
 * which stays out of the library.
 */
export function claimEmbedSlot(origin: string, id?: string, fresh = false): Promise<string> {
  const key = embedSlotKey(origin, id);
  return withDatabase(db => transaction(db, ['projects', 'meta'], 'readwrite', async tx => {
    const meta = tx.objectStore('meta'), projects = tx.objectStore('projects');
    const current = await request(meta.get(key));
    if (typeof current === 'string' && current && !fresh) return current;
    if (typeof current === 'string' && current) meta.put(key, EMBED_RETIRED_PREFIX + current);
    let projectId: string, attempts = 0;
    do {
      if (++attempts > 5) throw new Error('Could not choose a project ID for the embedded plan.');
      projectId = randomUUID();
    } while (await request(projects.get(projectId)) !== undefined);
    meta.put(projectId, key);
    return projectId;
  }));
}
