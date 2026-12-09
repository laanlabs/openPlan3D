import { describe, expect, it } from 'vitest';
import { frameAncestorsPolicy, messageOrigins, parseAllowedOrigins, FRAME_ANCESTORS_WHEN_UNSET } from '$lib/embed/origins';
import { shouldEmbed } from '$lib/embed/session';

describe('PUBLIC_EMBED_ALLOWED_ORIGINS', () => {
  it('is off when unset or blank', () => {
    for (const raw of [undefined, null, '', '   ', ' , ']) {
      const allowed = parseAllowedOrigins(raw);
      expect(allowed.origins).toEqual([]);
      expect(allowed.self).toBe(false);
    }
    expect(parseAllowedOrigins(undefined).configured).toBe(false);
    expect(parseAllowedOrigins('  ').configured).toBe(false);
  });

  it('reads a comma-separated list of exact origins and self', () => {
    const allowed = parseAllowedOrigins(' https://home.example , https://nas.local:8443,self,http://127.0.0.1:4432 ');
    expect(allowed).toEqual({ configured: true, self: true, rejected: [],
      origins: ['https://home.example', 'https://nas.local:8443', 'http://127.0.0.1:4432'] });
  });

  it('spells an origin as the browser does and drops repeats', () => {
    expect(parseAllowedOrigins('https://Home.Example:443,https://home.example,http://a.test:80').origins)
      .toEqual(['https://home.example', 'http://a.test']);
  });

  it('refuses wildcards and anything that is not an origin, and says why', () => {
    const bad = ['*', 'https://*.example.com', 'https://home.example/', 'https://home.example/plan', 'home.example',
      'https://user:pw@home.example', 'https://home.example?x=1', 'https://home.example#a', 'file:///etc/passwd',
      'javascript:alert(1)', 'null', "'self'", "https://a.example; script-src *", 'https://a b.example', 'SELF', 'data:text/html;x'];
    const allowed = parseAllowedOrigins(bad.join(','));
    expect(allowed.origins).toEqual([]);
    expect(allowed.self).toBe(false);
    expect(allowed.configured).toBe(true);
    expect(allowed.rejected.map(r => r.entry)).toEqual(bad);
    expect(allowed.rejected.every(r => r.reason.length > 0)).toBe(true);
  });

  it('keeps the good entries of a list with a bad one', () => {
    const allowed = parseAllowedOrigins('https://good.example,https://*.bad.example');
    expect(allowed.origins).toEqual(['https://good.example']);
    expect(allowed.rejected).toHaveLength(1);
  });

  it('limits the list and the length of what it logs', () => {
    const many = Array.from({ length: 40 }, (_, i) => `https://h${i}.example`).join(',');
    expect(parseAllowedOrigins(many).origins).toHaveLength(32);
    expect(parseAllowedOrigins('x'.repeat(5000)).rejected[0].entry).toHaveLength(200);
  });

  it('replaces self with the editor origin for messages', () => {
    expect(messageOrigins(parseAllowedOrigins('self,https://a.example'), 'https://editor.example')).toEqual(['https://a.example', 'https://editor.example']);
    expect(messageOrigins(parseAllowedOrigins('self,https://editor.example'), 'https://editor.example')).toEqual(['https://editor.example']);
    expect(messageOrigins(parseAllowedOrigins('https://a.example'), 'https://editor.example')).toEqual(['https://a.example']);
    expect(messageOrigins(parseAllowedOrigins('self'), 'null')).toEqual([]);
  });
});

describe('the framing header', () => {
  it('is not sent when the variable is unset (the public site is unchanged until the owner decides)', () => {
    expect(FRAME_ANCESTORS_WHEN_UNSET).toBeNull();
    expect(frameAncestorsPolicy(parseAllowedOrigins(undefined))).toBeNull();
    expect(frameAncestorsPolicy(parseAllowedOrigins(''))).toBeNull();
  });
  it("becomes 'self' for an unset variable with the one switch", () => {
    expect(frameAncestorsPolicy(parseAllowedOrigins(undefined), "'self'")).toBe("frame-ancestors 'self'");
  });
  it('lists the allowed origins', () => {
    expect(frameAncestorsPolicy(parseAllowedOrigins('https://home.example,self'))).toBe("frame-ancestors https://home.example 'self'");
    expect(frameAncestorsPolicy(parseAllowedOrigins('self'))).toBe("frame-ancestors 'self'");
  });
  it('lets nobody frame when the variable is set but has no usable entry', () => {
    expect(frameAncestorsPolicy(parseAllowedOrigins('https://*.example.com'))).toBe("frame-ancestors 'none'");
  });
  it('cannot be given a second directive through an entry', () => {
    const policy = frameAncestorsPolicy(parseAllowedOrigins("https://a.example; script-src *,https://b.example\nX-Evil: 1,https://c.example"))!;
    expect(policy).toBe('frame-ancestors https://c.example');
  });
});

describe('entering embed mode', () => {
  const allowed = ['https://home.example'];
  it('needs embed=1, a frame and an allowed origin', () => {
    expect(shouldEmbed('?embed=1', true, allowed)).toBe(true);
    expect(shouldEmbed('?id=abc&embed=1', true, allowed)).toBe(true);
    expect(shouldEmbed('?embed=1', false, allowed)).toBe(false);
    expect(shouldEmbed('?embed=1', true, [])).toBe(false);
    expect(shouldEmbed('', true, allowed)).toBe(false);
    expect(shouldEmbed('?embed=true', true, allowed)).toBe(false);
    expect(shouldEmbed('?embed=0', true, allowed)).toBe(false);
    expect(shouldEmbed('?embedded=1', true, allowed)).toBe(false);
  });
});
