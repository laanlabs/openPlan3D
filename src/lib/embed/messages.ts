/**
 * The embed mode message format, version 1 (docs/embedding-v1.md). Pure: reads what a host posted and says
 * what it is, without touching the editor. Everything here treats the message as hostile data.
 */
export const EMBED_TYPE = 'openplan3d';
export const EMBED_VERSION = 1;
export const EMBED_VERSIONS: readonly number[] = [EMBED_VERSION];
/** Largest `load` accepted, as the length of the message written as JSON text. */
export const MAX_LOAD_SIZE = 64 * 1024 * 1024;
export const MAX_NAME_LENGTH = 200;
export const MAX_REQUEST_ID_LENGTH = 128;
/**
 * The extension point (docs/embedding-v1.md, "Extensions"). A field or a `kind` whose name starts with this
 * belongs to hosts and forks: this editor never defines one, never sends one, and gives one no meaning.
 */
export const EXTENSION_PREFIX = 'x-';
export const isExtensionName = (name: unknown): name is string => typeof name === 'string' && name.startsWith(EXTENSION_PREFIX);
const MAX_DEPTH = 100;
const LANGUAGES = ['en', 'pt', 'de', 'fr', 'es', 'ja', 'ko', 'zh', 'lt'] as const;
const THEMES = ['light', 'dark', 'system'] as const;
const WALL_MEASURES = ['centerline', 'edge'] as const;

export type EmbedErrorCode = 'unsupported-version' | 'unknown-kind' | 'invalid-message' | 'invalid-project' | 'too-large' | 'busy' | 'internal';
export interface EmbedSettings {
  language?: typeof LANGUAGES[number];
  theme?: typeof THEMES[number];
  wallMeasure?: typeof WALL_MEASURES[number];
}
export interface LoadRequest {
  requestId?: string;
  id?: string;
  name?: string;
  /** Exactly one of the two is set. Both are plain JSON data, not yet validated as a plan. */
  project?: Record<string, unknown>;
  plan?: Record<string, unknown>;
  settings: EmbedSettings;
  /** The Done button is shown. */
  done: boolean;
}
export type HostMessage =
  /** Not a message of this format (another library's postMessage, a browser extension), or one of a host's
   *  own `x-` kinds: no answer. */
  | { kind: 'ignore' }
  /** `reason` is for the frame's console only; it never travels to the host. */
  | { kind: 'error'; code: EmbedErrorCode; requestId?: string; reason: string }
  | { kind: 'load'; load: LoadRequest };

type Plain = Record<string, unknown>;
const isPlain = (value: unknown): value is Plain => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
/** Own properties only: a key that exists on Object.prototype (`constructor`, `toString`) is not a field. */
const field = (owner: Plain, key: string): unknown => Object.hasOwn(owner, key) ? owner[key] : undefined;

export type Measured = { ok: true; size: number } | { ok: false; code: 'too-large' | 'invalid-message'; reason: string };

/**
 * One walk that answers two questions: is this plain JSON data, and is it within `limit`? The size is the
 * length the value would have as JSON text, near enough (escapes are not counted), without building the text.
 * Children are visited one at a time and the walk stops at the first refusal or when the count passes the
 * limit, so the work and the memory are bounded by the limit and the nesting depth, whatever the message
 * claims to hold: an array that says it has sixty million elements and has none is refused at its first hole.
 * A message arrives as a structured clone, which can hold what JSON cannot: cycles and shared objects, Map,
 * Date, typed arrays, undefined, arrays with holes. Those are refused, so the plan validators see exactly what
 * they would see from a file.
 */
export function measureJson(value: unknown, limit: number, allowTopLevelUndefined = false): Measured {
  let size = 0;
  const seen = new Set<object>();
  // One frame per open container: where the walk is in it. The path is put together only for a refusal.
  type Frame = { container: unknown[] | Plain; keys: string[] | null; next: number; key: string | number };
  const frames: Frame[] = [];
  const path = () => ('message' + frames.map(frame => typeof frame.key === 'number' ? `[${frame.key}]` : `.${frame.key.slice(0, 40)}`).join('')).slice(0, 200);
  const bad = (what: string): Measured => ({ ok: false, code: 'invalid-message', reason: `${path()} ${what}` });
  const tooLarge = (): Measured => ({ ok: false, code: 'too-large', reason: `the message is larger than ${limit} characters` });
  /** Count one value; a container is opened as a frame for the loop below. Returns a refusal, or null. */
  const enter = (item: unknown): Measured | null => {
    switch (typeof item) {
      case 'string': size += item.length + 2; return null;
      case 'number': if (!Number.isFinite(item)) return bad('is not a finite number'); size += 8; return null;
      case 'boolean': size += 5; return null;
      case 'undefined': return allowTopLevelUndefined && frames.length === 1 ? null : bad('is undefined; send JSON data');
      case 'object': {
        if (item === null) { size += 4; return null; }
        if (frames.length >= MAX_DEPTH) return bad('is nested too deeply');
        if (seen.has(item)) return bad('is used twice or contains itself; send JSON data');
        seen.add(item);
        size += 2;
        if (Array.isArray(item)) frames.push({ container: item, keys: null, next: 0, key: 0 });
        else if (!isPlain(item)) return bad('is not a plain object; send JSON data');
        else frames.push({ container: item, keys: Object.keys(item), next: 0, key: '' });
        return null;
      }
      default: return bad(`is a ${typeof item}; send JSON data`);
    }
  };
  const first = enter(value);
  if (first) return first;
  while (frames.length) {
    if (size > limit) return tooLarge();
    const frame = frames[frames.length - 1];
    let child: unknown;
    if (frame.keys === null) {
      const list = frame.container as unknown[];
      if (frame.next >= list.length) { frames.pop(); continue; }
      frame.key = frame.next++;
      if (!(frame.key in list)) return bad('is a hole in an array; send JSON data');
      size += 1;
      child = list[frame.key];
    } else {
      if (frame.next >= frame.keys.length) { frames.pop(); continue; }
      const key = frame.key = frame.keys[frame.next++];
      if (key === '__proto__') { frames.pop(); return bad('has a "__proto__" key'); }
      size += key.length + 4;
      child = (frame.container as Plain)[key];
    }
    const refusal = enter(child);
    if (refusal) return refusal;
  }
  return size > limit ? tooLarge() : { ok: true, size };
}

/** Read one message from the host. Never throws, whatever `data` is. */
export function readHostMessage(data: unknown, limit = MAX_LOAD_SIZE): HostMessage {
  try { return read(data, limit); }
  catch { return { kind: 'ignore' }; } // A hostile getter or proxy: not data we answer.
}

function read(data: unknown, limit: number): HostMessage {
  if (!isPlain(data) || field(data, 'type') !== EMBED_TYPE) return { kind: 'ignore' };
  // requestId is echoed in the answer, so it is checked before anything that answers.
  const rawRequestId = field(data, 'requestId');
  const requestId = typeof rawRequestId === 'string' && rawRequestId.length <= MAX_REQUEST_ID_LENGTH ? rawRequestId : undefined;
  const error = (code: EmbedErrorCode, reason: string): HostMessage => ({ kind: 'error', code, reason, ...(requestId !== undefined ? { requestId } : {}) });

  const version = field(data, 'version');
  if (typeof version !== 'number' || !EMBED_VERSIONS.includes(version)) return error('unsupported-version', 'version is not one this editor understands');
  const kind = field(data, 'kind');
  // A host's or fork's own kind: dropped here, unread and unanswered. Nothing else in the message is looked at,
  // so it cannot change anything and costs the same whatever it holds.
  if (isExtensionName(kind)) return { kind: 'ignore' };
  if (kind !== 'load') return error('unknown-kind', 'kind is not one the editor accepts from a host');

  const measured = measureJson(data, limit, true);
  if (!measured.ok) return error(measured.code, measured.reason);
  if (rawRequestId !== undefined && requestId === undefined) return error('invalid-message', `requestId must be text of at most ${MAX_REQUEST_ID_LENGTH} characters`);

  const load: LoadRequest = { settings: {}, done: true };
  if (requestId !== undefined) load.requestId = requestId;

  const id = field(data, 'id');
  if (id !== undefined) {
    if (typeof id !== 'string' || !/^[A-Za-z0-9._-]{1,128}$/.test(id)) return error('invalid-message', 'id must be 1 to 128 characters from A-Z a-z 0-9 . _ -');
    load.id = id;
  }
  const name = field(data, 'name');
  if (name !== undefined) {
    // Control characters would be invisible in the top bar; the name is shown as text, never as markup.
    if (typeof name !== 'string' || !name.trim() || name.length > MAX_NAME_LENGTH || /[\u0000-\u001f\u007f]/.test(name)) {
      return error('invalid-message', `name must be 1 to ${MAX_NAME_LENGTH} characters of text`);
    }
    load.name = name.trim();
  }
  const project = field(data, 'project'), plan = field(data, 'plan');
  if ((project === undefined) === (plan === undefined)) return error('invalid-message', 'give exactly one of project and plan');
  if (project !== undefined) {
    if (!isPlain(project)) return error('invalid-message', 'project must be an object');
    load.project = project;
  } else {
    if (!isPlain(plan)) return error('invalid-message', 'plan must be an object');
    load.plan = plan;
  }
  const settings = field(data, 'settings');
  if (settings !== undefined) {
    if (!isPlain(settings)) return error('invalid-message', 'settings must be an object');
    const choice = <T extends string>(key: string, allowed: readonly T[]): T | undefined | null => {
      const value = field(settings, key);
      if (value === undefined) return undefined;
      return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? value as T : null;
    };
    const language = choice('language', LANGUAGES), theme = choice('theme', THEMES), wallMeasure = choice('wallMeasure', WALL_MEASURES);
    if (language === null) return error('invalid-message', 'settings.language is not a supported language');
    if (theme === null) return error('invalid-message', 'settings.theme must be light, dark or system');
    if (wallMeasure === null) return error('invalid-message', 'settings.wallMeasure must be centerline or edge');
    if (language) load.settings.language = language;
    if (theme) load.settings.theme = theme;
    if (wallMeasure) load.settings.wallMeasure = wallMeasure;
  }
  const done = field(data, 'done');
  if (done !== undefined) {
    if (typeof done !== 'boolean') return error('invalid-message', 'done must be true or false');
    load.done = done;
  }
  return { kind: 'load', load };
}

/** A message is handled only when it comes from the parent window and from an allowed origin. */
export function acceptsSender(event: { source: unknown; origin: string }, parent: unknown, allowed: readonly string[], pinned: string | null): boolean {
  if (!parent || event.source !== parent) return false;
  if (typeof event.origin !== 'string' || !allowed.includes(event.origin)) return false;
  return pinned === null || event.origin === pinned;
}

type Envelope<K extends string, T = object> = { type: typeof EMBED_TYPE; version: typeof EMBED_VERSION; kind: K } & T;
export type EditorMessage =
  | Envelope<'ready', { versions: number[] }>
  | Envelope<'loaded', { requestId?: string; id?: string }>
  | Envelope<'changed' | 'done', { id?: string; revision: number; project: unknown }>
  | Envelope<'error', { code: EmbedErrorCode; requestId?: string }>;

const envelope = <K extends string>(kind: K) => ({ type: EMBED_TYPE, version: EMBED_VERSION, kind } as const);
const optional = (fields: { requestId?: string; id?: string }) => ({
  ...(fields.requestId !== undefined ? { requestId: fields.requestId } : {}),
  ...(fields.id !== undefined ? { id: fields.id } : {}),
});
export const readyMessage = (): EditorMessage => ({ ...envelope('ready'), versions: [...EMBED_VERSIONS] });
export const loadedMessage = (requestId?: string, id?: string): EditorMessage => ({ ...envelope('loaded'), ...optional({ requestId, id }) });
export const planMessage = (kind: 'changed' | 'done', id: string | undefined, revision: number, project: unknown): EditorMessage =>
  ({ ...envelope(kind), ...optional({ id }), revision, project });
/** The code only: never a part of the plan or the reason in words. */
export const errorMessage = (code: EmbedErrorCode, requestId?: string): EditorMessage => ({ ...envelope('error'), code, ...optional({ requestId }) });
