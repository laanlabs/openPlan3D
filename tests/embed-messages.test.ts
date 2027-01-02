import { describe, expect, it } from 'vitest';
import { acceptsSender, errorMessage, isExtensionName, loadedMessage, measureJson, planMessage, readHostMessage, readyMessage, EXTENSION_PREFIX, MAX_LOAD_SIZE } from '$lib/embed/messages';

const base = { type: 'openplan3d', version: 1, kind: 'load' };
const project = { id: 'p1', name: 'Plan', floors: [] };
const code = (data: unknown, limit?: number) => {
  const result = readHostMessage(data, limit);
  return result.kind === 'error' ? result.code : result.kind;
};

describe('who a message may come from', () => {
  const parent = {}, other = {};
  const allowed = ['https://home.example', 'https://nas.local:8443'];
  it('accepts the parent window on an allowed origin', () => {
    expect(acceptsSender({ source: parent, origin: 'https://home.example' }, parent, allowed, null)).toBe(true);
  });
  it('drops any other window, also on an allowed origin', () => {
    expect(acceptsSender({ source: other, origin: 'https://home.example' }, parent, allowed, null)).toBe(false);
    expect(acceptsSender({ source: null, origin: 'https://home.example' }, parent, allowed, null)).toBe(false);
    expect(acceptsSender({ source: null, origin: 'https://home.example' }, null, allowed, null)).toBe(false);
  });
  it('drops the parent on an origin that is not allowed', () => {
    for (const origin of ['https://evil.example', 'https://home.example.evil.test', 'http://home.example', 'https://home.example:444', 'null', '', '*']) {
      expect(acceptsSender({ source: parent, origin }, parent, allowed, null)).toBe(false);
    }
    expect(acceptsSender({ source: parent, origin: undefined as unknown as string }, parent, allowed, null)).toBe(false);
  });
  it('keeps to the origin of the first accepted load', () => {
    expect(acceptsSender({ source: parent, origin: 'https://nas.local:8443' }, parent, allowed, 'https://home.example')).toBe(false);
    expect(acceptsSender({ source: parent, origin: 'https://home.example' }, parent, allowed, 'https://home.example')).toBe(true);
  });
  it('accepts nobody when nothing is allowed', () => {
    expect(acceptsSender({ source: parent, origin: 'https://home.example' }, parent, [], null)).toBe(false);
  });
});

describe('reading a message from the host', () => {
  it('reads a complete load', () => {
    const result = readHostMessage({ ...base, requestId: 'a1', id: 'house-42-ground-plan', name: ' Musterstraße 5 ', project,
      settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' }, done: false });
    expect(result).toEqual({ kind: 'load', load: { requestId: 'a1', id: 'house-42-ground-plan', name: 'Musterstraße 5', project,
      settings: { language: 'de', theme: 'dark', wallMeasure: 'edge' }, done: false } });
  });

  it('defaults: no id, no name, no settings, Done shown', () => {
    expect(readHostMessage({ ...base, plan: { walls: [] } })).toEqual({ kind: 'load', load: { plan: { walls: [] }, settings: {}, done: true } });
  });

  it('ignores unknown fields, here and in settings', () => {
    const result = readHostMessage({ ...base, project, future: { anything: [1, 2] }, settings: { theme: 'light', sun: 'on' } });
    expect(result).toEqual({ kind: 'load', load: { project, settings: { theme: 'light' }, done: true } });
  });

  it('gives no answer to what is not a message of this format', () => {
    const not: unknown[] = [undefined, null, 0, 1, 'openplan3d', '{"type":"openplan3d"}', true, [], [base], () => {}, Symbol('x'), 10n,
      {}, { type: 'other' }, { type: 'OpenPlan3D', version: 1, kind: 'load' }, { type: ['openplan3d'] }, { source: 'react-devtools-bridge' },
      new Map([['type', 'openplan3d']]), new Date(), new Uint8Array(4), Object.create({ type: 'openplan3d', version: 1, kind: 'load', project })];
    for (const data of not) expect(readHostMessage(data)).toEqual({ kind: 'ignore' });
  });

  it('never throws, also for a message that fights back', () => {
    const getter = { get type(): string { throw new Error('boom'); } };
    const proxy = new Proxy({}, { getPrototypeOf() { throw new Error('boom'); }, has() { throw new Error('boom'); } });
    const cycle: Record<string, unknown> = { ...base, project }; cycle.self = cycle;
    expect(readHostMessage(getter)).toEqual({ kind: 'ignore' });
    expect(readHostMessage(proxy)).toEqual({ kind: 'ignore' });
    expect(code(cycle)).toBe('invalid-message');
  });

  it('answers unsupported-version', () => {
    for (const version of [2, 0, '1', 1.5, null, undefined, [1], NaN]) expect(code({ ...base, version, project })).toBe('unsupported-version');
  });

  it('answers unknown-kind, also for the kinds only the editor sends', () => {
    for (const kind of ['ready', 'loaded', 'changed', 'done', 'error', 'save', 'LOAD', '', 1, null, undefined, ['load']]) {
      expect(code({ ...base, kind, project })).toBe('unknown-kind');
    }
  });

  it('wants exactly one of project and plan', () => {
    expect(code({ ...base })).toBe('invalid-message');
    expect(code({ ...base, project, plan: { walls: [] } })).toBe('invalid-message');
    expect(code({ ...base, project: undefined, plan: undefined })).toBe('invalid-message');
    expect(code({ ...base, project: null })).toBe('invalid-message');
    expect(code({ ...base, project: 'x' })).toBe('invalid-message');
    expect(code({ ...base, project: [project] })).toBe('invalid-message');
    expect(code({ ...base, plan: 7 })).toBe('invalid-message');
    expect(code({ ...base, project, plan: undefined })).toBe('load');
  });

  it('checks the id character by character', () => {
    for (const id of ['a', 'A-Z.a_z-0.9', 'x'.repeat(128), '..', '-']) expect(code({ ...base, id, project })).toBe('load');
    for (const id of ['', 'x'.repeat(129), 'a/b', '../library', 'a\\b', 'a b', 'a#b', 'a?b', 'a%2Fb', 'ä', 'a\n', 'a\u0000', 'a:b', 'a,b', 7, null, ['a'], { toString: () => 'a' }]) {
      expect(code({ ...base, id, project })).toBe('invalid-message');
    }
  });

  it('checks name, done, settings and requestId', () => {
    expect(code({ ...base, project, name: '' })).toBe('invalid-message');
    expect(code({ ...base, project, name: '   ' })).toBe('invalid-message');
    expect(code({ ...base, project, name: 5 })).toBe('invalid-message');
    expect(code({ ...base, project, name: 'x'.repeat(201) })).toBe('invalid-message');
    expect(code({ ...base, project, name: 'a\u0007b' })).toBe('invalid-message');
    expect(code({ ...base, project, name: '<img src=x onerror=alert(1)>' })).toBe('load'); // shown as text
    expect(code({ ...base, project, done: 'false' })).toBe('invalid-message');
    expect(code({ ...base, project, done: 0 })).toBe('invalid-message');
    expect(code({ ...base, project, settings: 'dark' })).toBe('invalid-message');
    expect(code({ ...base, project, settings: [] })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { language: 'xx' } })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { language: 'lt-LT' } })).toBe('invalid-message'); // a code, not a tag
    expect(code({ ...base, project, settings: { language: 'constructor' } })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { theme: 'blue' } })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { wallMeasure: 'inside' } })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { theme: ['dark'] } })).toBe('invalid-message');
    expect(code({ ...base, project, requestId: 5 })).toBe('invalid-message');
    expect(code({ ...base, project, requestId: 'r'.repeat(129) })).toBe('invalid-message');
  });

  it('returns the requestId with an error, but never one it would refuse', () => {
    expect(readHostMessage({ ...base, requestId: 'a1', id: 'a/b', project })).toMatchObject({ kind: 'error', code: 'invalid-message', requestId: 'a1' });
    expect(readHostMessage({ ...base, version: 9, requestId: 'a1' })).toMatchObject({ code: 'unsupported-version', requestId: 'a1' });
    const long = readHostMessage({ ...base, requestId: 'r'.repeat(5000), project });
    expect(long).toMatchObject({ kind: 'error', code: 'invalid-message' });
    expect(long).not.toHaveProperty('requestId');
    expect(readHostMessage({ ...base, requestId: { evil: true }, kind: 'x' })).not.toHaveProperty('requestId');
  });

  it('refuses prototype-pollution keys and leaves Object.prototype alone', () => {
    const polluted = JSON.parse('{"type":"openplan3d","version":1,"kind":"load","project":{"id":"p","__proto__":{"polluted":true},"floors":[]}}');
    expect(code(polluted)).toBe('invalid-message');
    const top = JSON.parse('{"type":"openplan3d","version":1,"kind":"load","__proto__":{"project":{"id":"p"}}}');
    expect(code(top)).toBe('invalid-message');
    // constructor/prototype are ordinary keys in JSON data; they pass through as data and are never fields of the message.
    const viaConstructor = JSON.parse('{"type":"openplan3d","version":1,"kind":"load","project":{"id":"p","constructor":{"prototype":{"polluted":true}}}}');
    expect(code(viaConstructor)).toBe('load');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    // Fields are read as own properties: inherited names are not values.
    expect(readHostMessage({ ...base, project })).toEqual({ kind: 'load', load: { project, settings: {}, done: true } });
    const settings = readHostMessage({ ...base, project, settings: Object.create(null) });
    expect(settings.kind).toBe('load');
  });

  it('refuses what JSON cannot hold', () => {
    const shared = { a: 1 };
    const bad: unknown[] = [new Date(), new Map(), new Set(), new Uint8Array(2), new ArrayBuffer(2), /x/, NaN, Infinity, 10n, () => 1, Symbol('s'),
      new (class Plan {})(), undefined];
    for (const value of bad) expect(code({ ...base, project: { id: 'p', deep: { value } } })).toBe('invalid-message');
    expect(code({ ...base, project: { id: 'p', a: shared, b: shared } })).toBe('invalid-message');
    // eslint-disable-next-line no-sparse-arrays
    expect(code({ ...base, project: { id: 'p', list: [1, , 3] } })).toBe('invalid-message');
    let nested: unknown = 1;
    for (let i = 0; i < 500; i++) nested = [nested];
    expect(code({ ...base, project: { id: 'p', nested } })).toBe('invalid-message');
  });

  it('answers too-large by counting, without building the text', () => {
    expect(code({ ...base, project: { id: 'p', image: 'x'.repeat(2000) } }, 1000)).toBe('too-large');
    expect(code({ ...base, project: { id: 'p', image: 'x'.repeat(200) } }, 1000)).toBe('load');
    expect(code({ ...base, project: { id: 'p', list: new Array(5000).fill(0) } }, 1000)).toBe('too-large');
    expect(code({ ...base, project: { id: 'p', ['k'.repeat(2000)]: 1 } }, 1000)).toBe('too-large');
    expect(code({ ...base, project: { id: 'p', rows: Array.from({ length: 300 }, () => ({ a: 'bbbb' })) } }, 1000)).toBe('too-large');
    expect(MAX_LOAD_SIZE).toBe(64 * 1024 * 1024);
  });

  it('measures close to the JSON length and stops at the limit', () => {
    const value = { id: 'p', floors: [{ walls: [{ x: 1, y: 2.5, ok: true, none: null, text: 'wall' }] }], image: 'data:image/png;base64,AAAA' };
    const measured = measureJson(value, 1e9);
    expect(measured.ok && Math.abs(measured.size - JSON.stringify(value).length) < JSON.stringify(value).length * 0.5).toBe(true);
    // A million-element array is refused from its length alone.
    const big = new Array(1_000_000).fill('x');
    const started = performance.now();
    expect(measureJson(big, 1000)).toMatchObject({ ok: false, code: 'too-large' });
    expect(performance.now() - started).toBeLessThan(200);
  });

  it('an array that only claims to be huge costs nothing: it is refused at its first hole', () => {
    // 60 million holes pass a check of the length alone (under 64 MB). Walking them one stack entry each ran Node out of memory.
    const heapBefore = process.memoryUsage().heapUsed, started = performance.now();
    expect(code({ ...base, project: { id: 'p', x: new Array(60_000_000) } })).toBe('invalid-message');
    const sparse = new Array(60_000_000); sparse[59_999_999] = 1;
    expect(code({ ...base, project: { id: 'p', x: sparse } })).toBe('invalid-message');
    const holeLate = new Array(60_000_000); holeLate[0] = 'a';
    expect(measureJson({ x: holeLate }, MAX_LOAD_SIZE)).toMatchObject({ ok: false, code: 'invalid-message' });
    expect(performance.now() - started).toBeLessThan(500);
    expect(process.memoryUsage().heapUsed - heapBefore).toBeLessThan(50 * 1024 * 1024);
  });

  it('a dense array is counted element by element and stops at the limit, without queueing its elements', () => {
    const dense = new Array(3_000_000).fill(0);
    const heapBefore = process.memoryUsage().heapUsed;
    expect(measureJson({ x: dense }, 1_000_000)).toMatchObject({ ok: false, code: 'too-large' });
    expect(process.memoryUsage().heapUsed - heapBefore).toBeLessThan(20 * 1024 * 1024);
    expect(measureJson({ x: dense }, 1e9)).toMatchObject({ ok: true });
  });

  it('names the place of a refusal for the console', () => {
    const result = measureJson({ project: { floors: [{ walls: [1, { when: new Date() }] }] } }, 1e6);
    expect(result).toMatchObject({ ok: false, reason: 'message.project.floors[0].walls[1].when is not a plain object; send JSON data' });
  });

  it('checks the size before it looks at the plan fields', () => {
    expect(code({ ...base, id: 'a/b', project: { image: 'x'.repeat(5000) } }, 1000)).toBe('too-large');
  });
});

describe('the x- extension point', () => {
  it('knows an extension name by its prefix, exactly as written', () => {
    expect(EXTENSION_PREFIX).toBe('x-');
    for (const name of ['x-domusvox', 'x-a.b', 'x-', 'x-load']) expect(isExtensionName(name)).toBe(true);
    for (const name of ['load', 'x', 'X-host', ' x-host', 'ex-host', 'x_host', '', 1, null, undefined, ['x-host'], { 0: 'x-' }]) expect(isExtensionName(name)).toBe(false);
  });

  it('ignores x- fields on a load and inside settings: the load reads as if they were absent', () => {
    const plain = readHostMessage({ ...base, requestId: 'a1', id: 'house', project, settings: { theme: 'light' }, done: false });
    const extended = readHostMessage({ ...base, requestId: 'a1', id: 'house', project, done: false,
      'x-start': 'templates', 'x-look': { accent: '#123456' }, 'x-marks': [{ x: 1, y: 2 }], 'x-': null,
      settings: { theme: 'light', 'x-look': 'night', 'x-language': 'tlh' } });
    expect(extended).toEqual(plain);
    expect(JSON.stringify(extended)).not.toContain('x-');
  });

  it('an x- field cannot stand in for a field of the format, whatever it is called', () => {
    expect(code({ ...base, 'x-project': project })).toBe('invalid-message'); // still neither project nor plan
    const result = readHostMessage({ ...base, project, 'x-id': 'a/b', 'x-name': '', 'x-done': 'no', 'x-requestId': 7, 'x-settings': 'dark', 'x-kind': 'x-other', 'x-version': 2 });
    expect(result).toEqual({ kind: 'load', load: { project, settings: {}, done: true } });
  });

  it('hands the project on as it came, x- fields included', () => {
    const extended = { ...project, 'x-domusvox': { house: 42 }, floors: [{ id: 'f', 'x-level': 'EG' }] };
    const result = readHostMessage({ ...base, project: extended });
    expect(result).toEqual({ kind: 'load', load: { project: extended, settings: {}, done: true } });
  });

  it('x- fields obey the rules for every field: JSON data only, and they count toward the size', () => {
    expect(code({ ...base, project, 'x-when': new Date() })).toBe('invalid-message');
    expect(code({ ...base, project, 'x-map': new Map() })).toBe('invalid-message');
    expect(code({ ...base, project, 'x-list': new Array(3) })).toBe('invalid-message');
    expect(code({ ...base, project, settings: { 'x-look': () => {} } })).toBe('invalid-message');
    expect(code({ ...base, project, 'x-deep': JSON.parse('['.repeat(150) + ']'.repeat(150)) })).toBe('invalid-message');
    expect(code({ ...base, project, 'x-nested': { ['__proto__']: 1 } })).toBe('invalid-message');
    expect(code({ ...base, project, 'x-big': 'x'.repeat(5000) }, 1000)).toBe('too-large');
    expect(code({ ...base, project, settings: { 'x-big': 'x'.repeat(5000) } }, 1000)).toBe('too-large');
    expect(code({ ...base, project: { ...project, 'x-big': 'x'.repeat(5000) } }, 1000)).toBe('too-large');
    expect(code({ ...base, project, ['x-' + 'k'.repeat(5000)]: 1 }, 1000)).toBe('too-large');
    expect(code({ ...base, project, 'x-small': 'x'.repeat(500) }, 1000)).toBe('load');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('gives an x- kind no answer, with or without a requestId or anything else a load would carry', () => {
    for (const kind of ['x-domusvox-marks', 'x-control', 'x-', 'x-load', 'x-ready', 'x-error']) {
      expect(readHostMessage({ ...base, kind })).toEqual({ kind: 'ignore' });
      expect(readHostMessage({ ...base, kind, requestId: 'r1', id: 'house', name: 'N', project, settings: { theme: 'dark' }, done: false })).toEqual({ kind: 'ignore' });
      // Nothing a load would be refused for earns an answer either.
      expect(readHostMessage({ ...base, kind, requestId: 'r'.repeat(500), id: 'a/b', project, plan: {}, settings: 'dark', when: new Date() })).toEqual({ kind: 'ignore' });
    }
  });

  it('keeps unknown-kind for every other kind it does not accept, also near misses of the prefix', () => {
    for (const kind of ['X-control', 'x', 'x_control', ' x-control', 'ext-control', 'save', ['x-control'], { kind: 'x-control' }]) {
      expect(code({ ...base, kind, project })).toBe('unknown-kind');
    }
  });

  it('still wants the type and a version it speaks before the prefix means anything', () => {
    expect(readHostMessage({ type: 'other', version: 1, kind: 'x-control' })).toEqual({ kind: 'ignore' });
    expect(readHostMessage({ type: 'openplan3d', version: 2, kind: 'x-control', requestId: 'r1' })).toEqual(
      { kind: 'error', code: 'unsupported-version', requestId: 'r1', reason: expect.any(String) });
    expect(code({ type: 'openplan3d', kind: 'x-control' })).toBe('unsupported-version');
  });

  it('drops an x- kind without reading it: the size limit and a hostile payload cost nothing', () => {
    const touched: string[] = [];
    const payload = new Proxy({}, {
      get(_, key) { touched.push(`get ${String(key)}`); return undefined; },
      ownKeys() { touched.push('keys'); return []; },
      getPrototypeOf() { touched.push('proto'); return Object.prototype; },
    });
    const cycle: Record<string, unknown> = {}; cycle.self = cycle;
    expect(readHostMessage({ ...base, kind: 'x-control', project: payload, payload, cycle, big: 'x'.repeat(5000) }, 1000)).toEqual({ kind: 'ignore' });
    expect(touched).toEqual([]);
  });

  it('the editor itself sends no x- kind and no x- field', () => {
    const sent = [readyMessage(), loadedMessage('a1', 'house'), planMessage('changed', 'house', 7, {}), planMessage('done', undefined, 1, {}), errorMessage('busy', 'a1')];
    for (const message of sent) {
      expect(isExtensionName(message.kind)).toBe(false);
      expect(Object.keys(message).filter(isExtensionName)).toEqual([]);
    }
    // requestId is the host's own text and is returned as it came, also when it looks like an extension name.
    expect(loadedMessage('x-request-1')).toMatchObject({ requestId: 'x-request-1' });
  });
});

describe('messages to the host', () => {
  it('have the envelope and only the fields of the format', () => {
    expect(readyMessage()).toEqual({ type: 'openplan3d', version: 1, kind: 'ready', versions: [1] });
    expect(loadedMessage('a1', 'house')).toEqual({ type: 'openplan3d', version: 1, kind: 'loaded', requestId: 'a1', id: 'house' });
    expect(loadedMessage()).toEqual({ type: 'openplan3d', version: 1, kind: 'loaded' });
    expect(planMessage('changed', 'house', 7, { id: 'p' })).toEqual({ type: 'openplan3d', version: 1, kind: 'changed', id: 'house', revision: 7, project: { id: 'p' } });
    expect(planMessage('done', undefined, 1, {})).toEqual({ type: 'openplan3d', version: 1, kind: 'done', revision: 1, project: {} });
  });
  it('an error carries the code only', () => {
    expect(errorMessage('invalid-project', 'a1')).toEqual({ type: 'openplan3d', version: 1, kind: 'error', code: 'invalid-project', requestId: 'a1' });
    expect(Object.keys(errorMessage('busy'))).toEqual(['type', 'version', 'kind', 'code']);
  });
});
