import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { get } from 'svelte/store';
import type { DetailTarget, Project } from '$lib/models/types';
import { itemLinkHref, normalizeItemLink, ITEM_LINK_MAX_LENGTH } from '$lib/utils/itemLink';
import { itemDetails } from '$lib/utils/itemDetails';
import { readProject } from '$lib/utils/projectValidation';
import { readProjectPackage, projectPackageBytes } from '$lib/services/projectPackage';
import { readPackageZip, packageJSON } from '$lib/utils/projectPackageZip';
import { currentProject, loadProject, updateItemDetails, undo, redo, undoHistoryStore } from '$lib/stores/project';
import { mockStorage } from './fixtures/indexeddb';

describe('store link addresses', () => {
  it('accepts http and https addresses and stores them in the browser’s spelling', () => {
    expect(normalizeItemLink('https://shop.example/chairs/42?colour=green#reviews')).toBe('https://shop.example/chairs/42?colour=green#reviews');
    expect(normalizeItemLink('  http://shop.example  ')).toBe('http://shop.example/');
    expect(normalizeItemLink('HTTPS://Shop.Example/Chair')).toBe('https://shop.example/Chair');
    expect(normalizeItemLink('https://shop.example:8443/a b')).toBeNull(); // a space inside is refused, not repaired
    expect(normalizeItemLink('https://münchen.example/stuhl')).toBe('https://xn--mnchen-3ya.example/stuhl');
  });
  it('puts https:// in front of a bare address', () => {
    expect(normalizeItemLink('shop.example/chair')).toBe('https://shop.example/chair');
    expect(normalizeItemLink('www.shop.example')).toBe('https://www.shop.example/');
    expect(normalizeItemLink('shop.example:8080/chair')).toBe('https://shop.example:8080/chair');
  });
  it.each([
    'javascript:alert(1)', 'JavaScript:alert(1)', ' javascript:alert(1)', 'data:text/html,<p>hi</p>', 'vbscript:x', 'file:///etc/passwd',
    'mailto:someone@shop.example', 'ftp://shop.example/chair', 'blob:https://shop.example/1', '//shop.example/chair',
    'https://user:secret@shop.example/', 'https://user@shop.example/', 'https://shop.example@other.example/', 'user:secret@shop.example',
    'someone@shop.example', 'https://', 'http://', 'chair', 'a chair from the shop', 'java\tscript:alert(1)',
    'https://shop.example/\nchair', `https://shop.example/${'a'.repeat(ITEM_LINK_MAX_LENGTH)}`,
  ])('refuses %j', text => {
    expect(normalizeItemLink(text)).toBeNull();
  });
  it('treats an empty field as no link', () => {
    expect(normalizeItemLink('')).toBeNull();
    expect(normalizeItemLink('   ')).toBeNull();
  });
  it('checks stored values without repairing them', () => {
    expect(itemLinkHref('https://shop.example/chair')).toBe('https://shop.example/chair');
    for (const value of ['shop.example/chair', ' https://shop.example/', 'javascript:alert(1)', 'https://user:secret@shop.example/', '', 42, null, undefined, {}, ['https://shop.example/']]) {
      expect(itemLinkHref(value), JSON.stringify(value)).toBeNull();
    }
  });
});

describe('details.link in a project', () => {
  const fixture = () => readProjectPackage(new Uint8Array(readFileSync('tests/fixtures/native-project-package.zip'))).project;
  const target = (p: Project, kind: DetailTarget['kind']): DetailTarget => ({ floorId: p.floors[0].id, kind, id: p.floors[0][kind][0].id });
  const state = () => get(currentProject)!;
  beforeEach(() => { mockStorage(); loadProject(fixture()); });

  it('is kept on every kind of item, as one undo step each, and cleared with null', () => {
    for (const kind of ['walls', 'doors', 'windows', 'furniture', 'rooms'] as const) {
      const ref = target(state(), kind), steps = get(undoHistoryStore).currentIndex, link = `https://shop.example/${kind}`;
      updateItemDetails(ref, { link });
      expect(itemDetails(state(), ref).link).toBe(link);
      expect(get(undoHistoryStore).currentIndex).toBe(steps + 1);
      undo(); expect(itemDetails(state(), ref).link).toBeUndefined();
      redo(); expect(itemDetails(state(), ref).link).toBe(link);
      updateItemDetails(ref, { link: null });
      expect(itemDetails(state(), ref).link).toBeNull();
    }
  });
  it('refuses an unacceptable link and keeps the previous one', () => {
    const ref = target(state(), 'furniture');
    updateItemDetails(ref, { link: 'https://shop.example/chair' });
    const before = JSON.stringify(state());
    for (const link of ['javascript:alert(1)', 'https://user:secret@shop.example/', 'shop.example/chair', '']) {
      expect(() => updateItemDetails(ref, { link }), link).toThrow(/Invalid item link/);
    }
    expect(() => updateItemDetails(ref, { link: 7 as any })).toThrow(/Invalid item link/);
    expect(JSON.stringify(state())).toBe(before);
  });
  it('refuses a project file whose link is not a plain web address', () => {
    const ref = target(state(), 'furniture');
    updateItemDetails(ref, { link: 'https://shop.example/chair' });
    const good = JSON.parse(JSON.stringify(state()));
    expect(readProject(good).floors[0].furniture[0].details!.link).toBe('https://shop.example/chair');
    for (const link of ['javascript:alert(1)', 'data:text/html,x', 'https://user:secret@shop.example/', 12, { href: 'https://shop.example/' }]) {
      for (const kind of ['walls', 'doors', 'windows', 'furniture', 'rooms'] as const) {
        const bad = JSON.parse(JSON.stringify(good));
        bad.floors[0][kind][0].details = { ...bad.floors[0][kind][0].details, link };
        expect(() => readProject(bad), `${kind} ${JSON.stringify(link)}`).toThrow(/Invalid item link/);
      }
    }
  });
  it('travels in the package’s web file, stays out of the native plan and survives the round trip', () => {
    const furniture = target(state(), 'furniture'), door = target(state(), 'doors');
    updateItemDetails(furniture, { link: 'https://shop.example/chair', note: 'With a link' });
    updateItemDetails(door, { link: 'https://doors.example/oak' });
    const bytes = projectPackageBytes(state()), files = readPackageZip(bytes);
    const web = packageJSON(files['web.json']);
    expect(web.floors[0].furniture[0].details.link).toBe('https://shop.example/chair');
    for (const name of ['plan.json', 'baseline.json', 'mapping.json', 'manifest.json']) {
      expect(new TextDecoder().decode(files[name]), name).not.toMatch(/shop\.example|doors\.example|"link"/);
    }
    expect(packageJSON(files['plan.json']).furniture[0].note).toBe('With a link');
    const returned = readProjectPackage(bytes).project;
    expect(itemDetails(returned, furniture).link).toBe('https://shop.example/chair');
    expect(itemDetails(returned, door).link).toBe('https://doors.example/oak');
  });
});
