import { GoogleAuth } from 'google-auth-library';
import { parseQuotaState, type QuotaSnapshot, type QuotaState, type QuotaStore } from './handoffQuota';

// objects.patch requires full_control even for custom metadata only. The
// read_write scope permits the first insert, but rejects subsequent ledger CAS.
// IAM still limits this token to the existing runtime identity's permissions.
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/devstorage.full_control'] });
export const HANDOFF_LEDGER = '_system/handoff-admission-v1';
/** Time allowed for the first try of a small call and for its one retry. */
const SMALL_ATTEMPTS_MS = [3500, 5000];
/** An upload carries the plan, so both tries get the full time. */
const UPLOAD_ATTEMPTS_MS = [5000, 5000];

export class HandoffStorageFailure extends Error {
  constructor(public operation: 'credentials' | 'network' | 'ledger-read' | 'ledger-format' | 'ledger-write' | 'object-create' | 'object-read' | 'object-patch' | 'object-delete', public status?: number) {
    super(`Handoff storage failure: ${operation}`);
  }
}

/** Existing bucket + a zero-byte metadata ledger; no database, function or keys.
 * Metadata updates advance metageneration, without creating new data generations.
 */
export class HandoffStorage implements QuotaStore {
  private bucketUrl: string;
  /** `ledgerName` selects which zero-byte ledger object this instance reserves against. */
  constructor(bucket: string, private accessToken = () => auth.getAccessToken(), private request = fetch, private ledgerName = HANDOFF_LEDGER) {
    if (!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket)) throw new Error('Invalid handoff bucket');
    if (!/^_system\/[a-z0-9-]{1,80}$/.test(ledgerName)) throw new Error('Invalid ledger name');
    this.bucketUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o`;
  }

  private async send(url: string, init: RequestInit = {}, attempts = [5000]) {
    let token;
    try { token = await this.accessToken(); }
    catch { throw new HandoffStorageFailure('credentials'); }
    if (!token) throw new HandoffStorageFailure('credentials');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    // About one upload in 250 failed on a stalled storage call, which normally takes 0.3 s (production
    // logs, December 2026). Small reads were given a second try first, and never needed it: every failure
    // after that was a single 5 s write. So the two writes of an upload are tried twice as well. Both carry
    // a precondition, so a second try cannot overwrite anything; if the first try did land and only its
    // answer was lost, the second is refused and the caller starts again. The cost is then one upload
    // counted twice in the ledger, or one stored copy under a code nobody was given, removed by the
    // bucket's lifecycle rule. Share downloads and metadata changes keep one try of 5 s.
    for (const [attempt, timeout] of attempts.entries()) {
      try { return await this.request(url, { ...init, headers, signal: AbortSignal.timeout(timeout) }); }
      catch {
        if (attempt === attempts.length - 1) break;
        console.warn(JSON.stringify({ event: 'handoff_storage_retry' }));
      }
    }
    throw new HandoffStorageFailure('network');
  }

  async read(): Promise<QuotaSnapshot | null> {
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(this.ledgerName)}?fields=generation,metageneration,metadata`, {}, SMALL_ATTEMPTS_MS);
    if (response.status === 404) { await response.body?.cancel(); return null; }
    if (!response.ok) { await response.body?.cancel(); throw new HandoffStorageFailure('ledger-read', response.status); }
    try {
      const data = await response.json();
      if (!/^\d+$/.test(data.generation) || !/^\d+$/.test(data.metageneration)) throw new Error('Invalid quota preconditions');
      return { state: parseQuotaState(JSON.parse(data.metadata?.quota)), generation: data.generation, metageneration: data.metageneration };
    } catch { throw new HandoffStorageFailure('ledger-format'); }
  }

  async write(previous: QuotaSnapshot | null, state: QuotaState): Promise<boolean> {
    if (!previous) return this.create(this.ledgerName, new Uint8Array(), { quota: JSON.stringify(state) });
    const query = new URLSearchParams({ ifGenerationMatch: previous.generation, ifMetagenerationMatch: previous.metageneration });
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(this.ledgerName)}?${query}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ metadata: { quota: JSON.stringify(state) } }),
    }, SMALL_ATTEMPTS_MS);
    await response.body?.cancel();
    if (response.status === 412) return false;
    if (!response.ok) throw new HandoffStorageFailure('ledger-write', response.status);
    return true;
  }

  async create(name: string, bytes: Uint8Array, metadata: Record<string, string> = {}, contentType = 'application/json'): Promise<boolean> {
    const boundary = 'openplan-handoff-' + crypto.randomUUID();
    const info = { name, contentType, cacheControl: 'private, no-store', metadata };
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(info)}\r\n--${boundary}\r\nContent-Type: ${contentType}\r\n\r\n`),
      Buffer.from(bytes), Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const url = this.bucketUrl.replace('/storage/v1/', '/upload/storage/v1/') + '?uploadType=multipart&ifGenerationMatch=0';
    const response = await this.send(url, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }, UPLOAD_ATTEMPTS_MS);
    await response.body?.cancel();
    if (response.status === 409 || response.status === 412) return false;
    if (!response.ok) throw new HandoffStorageFailure('object-create', response.status);
    return true;
  }

  /** Custom metadata plus preconditions for one object, or null when it does not exist. */
  async metadata(name: string): Promise<{ metadata: Record<string, string>; generation: string; metageneration: string; size: number } | null> {
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(name)}?fields=generation,metageneration,metadata,size`, {}, SMALL_ATTEMPTS_MS);
    if (response.status === 404) { await response.body?.cancel(); return null; }
    if (!response.ok) { await response.body?.cancel(); throw new HandoffStorageFailure('object-read', response.status); }
    const data = await response.json();
    if (!/^\d+$/.test(data.generation) || !/^\d+$/.test(data.metageneration)) throw new HandoffStorageFailure('object-read');
    return { metadata: data.metadata ?? {}, generation: data.generation, metageneration: data.metageneration, size: Number(data.size ?? 0) };
  }

  /** Object bytes, or null when it does not exist. Callers bound the size before asking. */
  async get(name: string, maxBytes: number): Promise<Uint8Array | null> {
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(name)}?alt=media`);
    if (response.status === 404) { await response.body?.cancel(); return null; }
    if (!response.ok) { await response.body?.cancel(); throw new HandoffStorageFailure('object-read', response.status); }
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new HandoffStorageFailure('object-read', 413);
    return bytes;
  }

  /** Compare-and-swap custom metadata; false means the object changed underneath. */
  async patchMetadata(name: string, metadata: Record<string, string>, metageneration: string): Promise<boolean> {
    const query = new URLSearchParams({ ifMetagenerationMatch: metageneration });
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(name)}?${query}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ metadata }),
    });
    await response.body?.cancel();
    if (response.status === 412 || response.status === 404) return false;
    if (!response.ok) throw new HandoffStorageFailure('object-patch', response.status);
    return true;
  }

  async remove(name: string): Promise<boolean> {
    const response = await this.send(`${this.bucketUrl}/${encodeURIComponent(name)}`, { method: 'DELETE' });
    await response.body?.cancel();
    if (response.status === 404) return false;
    if (!response.ok && response.status !== 204) throw new HandoffStorageFailure('object-delete', response.status);
    return true;
  }
}
