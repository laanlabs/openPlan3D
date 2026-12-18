import { beforeEach, expect, it, vi } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { get } from 'svelte/store';
import { projectPackageBytes, readProjectPackage, prepareProjectPackage } from '$lib/services/projectPackage';
import { readPackageZip, writePackageZip, jsonBytes, packageJSON, crc32 } from '$lib/utils/projectPackageZip';
import { validatePackagePlan } from '$lib/utils/projectPackageBridge';
import { roomProject } from './fixtures/project';
import { mockStorage, rawRecords, failWrites } from './fixtures/indexeddb';
import { createLocalStore } from '$lib/services/datastore';
import { currentProject, loadProject, updateProjectName, createDefaultFloor } from '$lib/stores/project';

const pixel = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6WQAAAAASUVORK5CYII=', 'base64'));
const native = () => JSON.parse(readFileSync('tests/fixtures/handoff-plan.json', 'utf8'));
function nativeFiles() {
  const plan = native();
  plan.planNotes = 'Keep the complete plan notes';
  plan.furniture[0].photos = ['chair.png']; plan.furniture[0].note = 'Keep furniture note'; plan.furniture[0].price = 456.75;
  plan.rooms[0].photos = ['chair.png']; plan.rooms[0].note = 'Keep room note';
  plan.walls[0].material = 'future-material'; plan.walls[0].extension = { future: true };
  plan.notes = [{ id: '00000000-0000-4000-8000-000000000080', text: 'Pinned note', position: { x: 1, y: 2 } }];
  plan.underlay = { imageFilename: 'chair.png', center: { x: 3, y: 2 }, widthMeters: 6 };
  plan.vendor = { original: 'Keep me' };
  return { 'manifest.json': jsonBytes({ format: 'openplan3d-project', version: 1, producer: 'ios', title: 'QA Project Package' }), 'plan.json': jsonBytes(plan), 'assets/chair.png': pixel, 'assets/orphan.png': pixel };
}
function webFixture() {
  const project: any = roomProject();
  project.id = 'qa-project-package-web'; project.name = 'QA Web Package';
  const floor = project.floors[0]; floor.elevation = 47.25;
  floor.walls[0].startHeight = 273.5; floor.walls[0].endHeight = 123.75; floor.walls[0].texture = 'future-texture';
  floor.furniture = [{ id: 'chair-short-id', catalogId: 'chair', position: { x: 100.5, y: 120.25 }, width: 65, depth: 55, height: 91, rotation: 37.5, scale: { x: -2, y: 1.5, z: 1 }, future: 'furniture extension' }];
  floor.textAnnotations = [{ id: 'note-short-id', text: 'Web note', x: 200, y: 100, fontSize: 18, color: '#123456', rotation: 12 }];
  floor.backgroundImage = { dataUrl: `data:image/png;base64,${Buffer.from(pixel).toString('base64')}`, position: { x: 120, y: 90 }, scale: 600, rotation: 0, opacity: 0.25, locked: false };
  project.vendor = { preserve: ['all', 'web', 'extensions'] };
  return project;
}
beforeEach(() => { mockStorage(); });

it('projects measured native furniture height and preserves legacy omission', () => {
  const files = nativeFiles(), plan = packageJSON(files['plan.json']);
  plan.furniture[0].height = 2.137;
  files['plan.json'] = jsonBytes(plan);
  const project = readProjectPackage(writePackageZip(files)).project;
  expect(project.floors[0].furniture[0].height).toBeCloseTo(213.7, 10);
  const returned = packageJSON(readPackageZip(projectPackageBytes(project))['plan.json']);
  expect(returned.furniture[0].height).toBeCloseTo(2.137, 10);
  const legacy = readProjectPackage(writePackageZip(nativeFiles())).project;
  expect(legacy.floors[0].furniture[0].height).toBeUndefined();
  expect(packageJSON(readPackageZip(projectPackageBytes(legacy))['plan.json']).furniture[0].height).toBeUndefined();
});

it('merges native height edits without flattening web vertical scale', () => {
  const source = webFixture();
  source.floors[0].furniture[0].scale.z = 2.5;
  const files = readPackageZip(projectPackageBytes(source));
  const plan = packageJSON(files['plan.json']);
  expect(plan.furniture[0].height).toBeCloseTo(2.275, 10);
  plan.furniture[0].height = 3.125;
  files['plan.json'] = jsonBytes(plan);
  const project = readProjectPackage(writePackageZip(files)).project;
  expect(project.floors[0].furniture[0]).toMatchObject({ height: 125, scale: { x: -2, y: 1.5, z: 2.5 }, rotation: 37.5 });
  const returned = projectPackageBytes(project);
  expect(packageJSON(readPackageZip(returned)['plan.json']).furniture[0].height).toBeCloseTo(3.125, 10);
  if (process.env.OPENPLAN_HEIGHT_RETURN_PATH) writeFileSync(process.env.OPENPLAN_HEIGHT_RETURN_PATH, returned);
});

it('returns measured height and web scale from an actual native UI package export', () => {
  const bytes = new Uint8Array(readFileSync('tests/fixtures/native-ui-height-package.zip'));
  const files = readPackageZip(bytes);
  const nativePlan = packageJSON(files['plan.json']);
  expect(nativePlan.furniture[0]).toMatchObject({ height: 3.125, mirrorX: true, mirrorY: false });
  const retainedWeb = packageJSON(files['web.json']);
  const project = readProjectPackage(bytes).project;
  expect(project.floors[0].furniture).toEqual(retainedWeb.floors[0].furniture);
  expect(project.floors[0].furniture[0]).toMatchObject({
    height: 125, width: 65, depth: 55, rotation: 37.5,
    scale: { x: -2, y: 1.5, z: 2.5 }, future: 'furniture extension',
  });
  const returnedFiles = readPackageZip(projectPackageBytes(project));
  const returned = packageJSON(returnedFiles['plan.json']);
  const normalized = (items: any[]) => items.map(item => ({ ...item, id: item.id.toLowerCase() }));
  expect(normalized(returned.furniture)).toEqual(normalized(nativePlan.furniture));
  expect(returnedFiles['assets/web-underlay-21539630.png'])
    .toEqual(files['assets/web-underlay-21539630.png']);
});

it('imports actual native UI height edits and category reset without changing legacy furniture', () => {
  const bytes = new Uint8Array(readFileSync('tests/fixtures/native-ui-edited-heights-package.zip'));
  const original = packageJSON(readPackageZip(bytes)['plan.json']);
  const project = readProjectPackage(bytes).project;
  const chairs = project.floors[0].furniture.filter(item => item.catalogId === 'chair');
  expect(chairs).toHaveLength(2);
  expect(chairs[0].height).toBeCloseTo(100 * 1.2318993347743592, 8);
  expect(chairs[1].height).toBe(90);
  const returned = packageJSON(readPackageZip(projectPackageBytes(project))['plan.json']);
  const normalized = (items: any[]) => items.map(item => ({ ...item, id: item.id.toLowerCase() }));
  expect(normalized(returned.furniture)).toEqual(normalized(original.furniture));
  expect(returned.furniture.filter((item: any) => item.height === undefined)).toHaveLength(12);
});

it('retains web height when an older native encoder omits it', () => {
  const source = webFixture();
  source.floors[0].furniture[0].scale.z = 2.5;
  const files = readPackageZip(projectPackageBytes(source)), plan = packageJSON(files['plan.json']);
  delete plan.furniture[0].height;
  files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].furniture[0])
    .toEqual(source.floors[0].furniture[0]);
});

it('retains flat catalog symbols without emitting invalid native dimensions', () => {
  const source = webFixture();
  source.floors[0].furniture[0].catalogId = 'sym_ceiling_fan';
  delete source.floors[0].furniture[0].height;
  const bytes = projectPackageBytes(source);
  expect(packageJSON(readPackageZip(bytes)['plan.json']).furniture[0].height).toBeUndefined();
  expect(readProjectPackage(bytes).project.floors[0].furniture[0]).toEqual(source.floors[0].furniture[0]);
});

it('imports and returns the actual native UI reflected refrigerator package', () => {
  const bytes = new Uint8Array(readFileSync('tests/fixtures/native-ui-reflection-package.zip'));
  const original = packageJSON(readPackageZip(bytes)['plan.json']);
  expect(original.furniture).toHaveLength(1);
  expect(original.furniture[0]).toMatchObject({ category: 'refrigerator', mirrorX: true, angle: Math.PI / 12 });
  const project = readProjectPackage(bytes).project;
  expect(project.floors[0].furniture).toHaveLength(1);
  expect(project.floors[0].furniture[0]).toMatchObject({
    catalogId: 'fridge', width: 70, depth: 70,
    position: { x: 250, y: 200 }, scale: { x: -1, y: 1, z: 1 },
  });
  expect(project.floors[0].furniture[0].rotation).toBeCloseTo(15, 10);
  const returnedBytes = projectPackageBytes(project);
  const returned = packageJSON(readPackageZip(returnedBytes)['plan.json']);
  const normalized = (items: any[]) => items.map(item => ({ ...item, id: item.id.toLowerCase() }));
  expect(normalized(returned.furniture)).toEqual(normalized(original.furniture));
  expect(readProjectPackage(projectPackageBytes(project)).project.floors[0].furniture[0].scale)
    .toEqual({ x: -1, y: 1, z: 1 });
  if (process.env.OPENPLAN_REFLECTION_RETURN_PATH) writeFileSync(process.env.OPENPLAN_REFLECTION_RETURN_PATH, returnedBytes);
});

it('merges native reflection edits without flattening web scale or changing rotation', () => {
  const source = webFixture();
  const files = readPackageZip(projectPackageBytes(source));
  const plan = packageJSON(files['plan.json']);
  expect(plan.furniture[0]).toMatchObject({ mirrorX: true, mirrorY: false });
  plan.furniture[0].mirrorX = false;
  plan.furniture[0].mirrorY = true;
  plan.furniture[0].width = 1.8;
  files['plan.json'] = jsonBytes(plan);
  const result = readProjectPackage(writePackageZip(files)).project;
  expect(result.floors[0].furniture[0]).toMatchObject({
    rotation: 37.5, width: 90, depth: 55, scale: { x: 2, y: -1.5, z: 1 },
    future: 'furniture extension',
  });
  const returned = packageJSON(readPackageZip(projectPackageBytes(result))['plan.json']);
  expect(returned.furniture[0]).toMatchObject({ mirrorX: false, mirrorY: true, width: 1.8 });
});

it('retains reflection when an older native app drops optional reflection fields', () => {
  const source = webFixture();
  const files = readPackageZip(projectPackageBytes(source));
  const plan = packageJSON(files['plan.json']);
  delete plan.furniture[0].mirrorX; delete plan.furniture[0].mirrorY;
  plan.furniture[0].note = 'Edited in an older app';
  files['plan.json'] = jsonBytes(plan);
  const item = readProjectPackage(writePackageZip(files)).project.floors[0].furniture[0];
  expect(item.scale).toEqual(source.floors[0].furniture[0].scale);
  expect(item.details?.note).toBe('Edited in an older app');
});

it('imports standalone native reflection and rejects non-boolean reflection flags', () => {
  const files = nativeFiles(), plan = packageJSON(files['plan.json']);
  plan.furniture[0].mirrorX = true; plan.furniture[0].mirrorY = true;
  files['plan.json'] = jsonBytes(plan);
  const item = readProjectPackage(writePackageZip(files)).project.floors.flatMap(f => f.furniture)[0];
  expect(item.scale).toEqual({ x: -1, y: -1, z: 1 });
  plan.furniture[0].mirrorX = 'true';
  expect(() => validatePackagePlan(plan)).toThrow();
});

it('preserves unrelated native extension fields named like furniture reflection flags', () => {
  const files = nativeFiles(), plan = packageJSON(files['plan.json']);
  plan.walls[0].mirrorX = { vendor: 'wall-only extension' };
  plan.rooms[0].mirrorY = 'room-only extension';
  files['plan.json'] = jsonBytes(plan);
  const imported = readProjectPackage(writePackageZip(files));
  const result = packageJSON(readPackageZip(projectPackageBytes(imported.project))['plan.json']);
  expect(result.walls[0].mirrorX).toEqual(plan.walls[0].mirrorX);
  expect(result.rooms[0].mirrorY).toBe(plan.rooms[0].mirrorY);
});

it('uses interoperable CRC32 and a strict stored ZIP profile', () => {
  expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  const files = nativeFiles(); const bytes = writePackageZip(files);
  expect(readPackageZip(bytes)).toEqual(files);
  expect(() => writePackageZip({ 'a.json': pixel, 'A.json': pixel })).toThrow(/Duplicate/);
  expect(() => writePackageZip({ '../plan.json': pixel })).toThrow(/unsafe/);
  for (const offset of [0, 6, 8, 14, 18, bytes.length - 2, bytes.length - 6]) {
    const damaged = bytes.slice(); damaged[offset] ^= 1;
    expect(() => readPackageZip(damaged)).toThrow();
  }
});
it('imports native edits, notes and photos without losing unknown native data on export', () => {
  const files = nativeFiles(), preview = readProjectPackage(writePackageZip(files)), plan = packageJSON(files['plan.json']);
  expect(preview.assets).toBe(2); expect(preview.project.floors.map(f => f.name)).toEqual(['Entry', 'Loft', 'Future Floor']);
  expect(preview.project.floors[0].walls[0].thickness).toBe(27.5);
  expect(preview.project.floors[0].textAnnotations[0].text).toBe('Pinned note');
  expect(preview.project.floors[0].backgroundImage?.scale).toBe(600);
  expect(preview.project.description).toBe(plan.planNotes);
  const exported = readPackageZip(projectPackageBytes(preview.project)), again = packageJSON(exported['plan.json']);
  const { statistics, ...returned } = again;
  expect(returned).toEqual(plan);
  expect(statistics.version).toBe(1); expect(statistics.totals.wallCount).toBe(plan.walls.length);
  expect(exported['assets/chair.png']).toEqual(pixel); expect(exported['assets/orphan.png']).toEqual(pixel);
  const after = readProjectPackage(projectPackageBytes(preview.project));
  expect(after.project.floors[0].walls[0].thickness).toBe(27.5);
});
it('unchanged web → native → web preserves richer web fields and short IDs exactly', () => {
  const source = webFixture(), files = readPackageZip(projectPackageBytes(source));
  const imported = readProjectPackage(writePackageZip(files)).project as any;
  delete imported.projectPackage;
  expect(imported).toEqual(source);
  expect(packageJSON(files['plan.json']).walls[0].id).toMatch(/^[\da-f-]{36}$/i);
});
it('applies native geometry edits and retains sloped walls until the height changes', () => {
  const source = webFixture(), files = readPackageZip(projectPackageBytes(source)), plan = packageJSON(files['plan.json']);
  plan.walls[0].thickness = 0.3725;
  plan.furniture[0].width = 1.575; plan.furniture[0].angle = Math.PI / 3;
  plan.notes[0].text = 'Updated on iPhone';
  files['plan.json'] = jsonBytes(plan);
  const result = readProjectPackage(writePackageZip(files)).project;
  expect(result.floors[0].walls[0]).toMatchObject({ thickness: 37.25, startHeight: 273.5, endHeight: 123.75 });
  expect(result.floors[0].furniture[0]).toMatchObject({ width: 78.75, scale: { x: -2, y: 1.5, z: 1 } });
  expect(result.floors[0].furniture[0].rotation).toBeCloseTo(60, 10);
  expect(result.floors[0].textAnnotations[0].text).toBe('Updated on iPhone');
  plan.walls[0].height = 2.875; files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].walls[0]).toMatchObject({ height: 287.5, startHeight: 287.5, endHeight: 287.5 });
});
it('transfers web edits back to the native plan while preserving costs, notes and attachments', () => {
  const project = readProjectPackage(writePackageZip(nativeFiles())).project;
  project.floors[0].walls[0].thickness = 33.75;
  project.floors[0].textAnnotations[0].text = 'Edited on the web';
  const files = readPackageZip(projectPackageBytes(project)), plan = packageJSON(files['plan.json']);
  expect(plan.walls[0]).toMatchObject({ thickness: 0.3375, material: 'future-material', extension: { future: true } });
  expect(plan.furniture[0]).toMatchObject({ price: 456.75, note: 'Keep furniture note', photos: ['chair.png'] });
  expect(plan.notes[0]).toMatchObject({ text: 'Edited on the web' }); expect(plan.notes[0].fontSize).toBeUndefined();
  expect(plan.vendor).toEqual({ original: 'Keep me' });
});
it('preserves web-only fields while applying native element additions and deletions', () => {
  const source = webFixture(), files = readPackageZip(projectPackageBytes(source)), plan = packageJSON(files['plan.json']);
  plan.notes = [];
  plan.furniture.push({ id: '10000000-0000-4000-8000-000000000099', category: 'table', center: { x: 2, y: 3 }, angle: 0, width: 1, depth: 1, level: 0 });
  files['plan.json'] = jsonBytes(plan);
  const after: any = readProjectPackage(writePackageZip(files)).project;
  expect(after.floors[0].textAnnotations).toEqual([]); expect(after.floors[0].furniture).toHaveLength(2);
  expect(after.vendor).toEqual(source.vendor); expect(after.floors[0].elevation).toBe(47.25);
});
it('keeps a room wall colour in web.json only, through export and a native return', () => {
  // Web editor only, like walls[].locked: plan.json has no slot for it (docs/project-package-v1.md).
  const source = webFixture(), floor = source.floors[0];
  floor.rooms = [{ id: 'room-short-id', name: 'Study', walls: floor.walls.map((wall: any) => wall.id), floorTexture: 'light-oak', area: 12, color: '#bfdbfe', wallColor: '#d4e2d4' }];
  const files = readPackageZip(projectPackageBytes(source)), plan = packageJSON(files['plan.json']);
  expect(packageJSON(files['web.json']).floors[0].rooms[0].wallColor).toBe('#d4e2d4');
  expect(plan.rooms[0]).toMatchObject({ name: 'Study', colorHex: '#bfdbfe' });
  expect(JSON.stringify(plan)).not.toContain('wallColor');
  expect(JSON.stringify(plan)).not.toContain('d4e2d4');
  // Unchanged on return; a room renamed on iPhone keeps it too.
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].rooms[0]).toMatchObject({ name: 'Study', wallColor: '#d4e2d4' });
  plan.rooms[0].name = 'Office';
  files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].rooms[0]).toMatchObject({ name: 'Office', color: '#bfdbfe', wallColor: '#d4e2d4' });
});
it('updates tracing-image placement without resetting web opacity and locking', () => {
  const files = readPackageZip(projectPackageBytes(webFixture())), plan = packageJSON(files['plan.json']);
  plan.underlay.center = { x: 2.25, y: 3.5 }; plan.underlay.widthMeters = 8.25;
  files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].backgroundImage).toMatchObject({ position: { x: 225, y: 350 }, scale: 825, opacity: 0.25, locked: false });
});
it('reads actual Swift import/edit/export output and preserves the original web representation', () => {
  const result: any = readProjectPackage(new Uint8Array(readFileSync('tests/fixtures/swift-return-project-package.zip'))).project;
  expect(result.floors[0].walls[0]).toMatchObject({ thickness: 37.25, startHeight: 273.5, endHeight: 123.75, texture: 'future-texture' });
  expect(result.floors[0].furniture[0]).toMatchObject({ width: 78.75, scale: { x: -2, y: 1.5, z: 1 }, future: 'furniture extension' });
  expect(result.floors[0].textAnnotations[0].text).toBe('Edited in Swift');
  expect(result.floors[0].elevation).toBe(47.25);
  expect(result.vendor).toEqual({ preserve: ['all', 'web', 'extensions'] });
});
it('keeps object metadata and identities when native edits move an object to another floor', () => {
  const project = readProjectPackage(writePackageZip(nativeFiles())).project;
  const files = readPackageZip(projectPackageBytes(project)), plan = packageJSON(files['plan.json']);
  plan.furniture[0].level = 2; files['plan.json'] = jsonBytes(plan);
  const result = readProjectPackage(writePackageZip(files)).project;
  expect(result.floors[0].furniture).toHaveLength(0); expect(result.floors[1].furniture).toHaveLength(1);
  const returned = packageJSON(readPackageZip(projectPackageBytes(result))['plan.json']);
  expect(returned.furniture[0]).toMatchObject({ id: plan.furniture[0].id, level: 2, price: 456.75, note: 'Keep furniture note', photos: ['chair.png'] });
});
it('does not fetch or activate external project images through package exchange', () => {
  const project = webFixture(); project.floors[0].backgroundImage.dataUrl = 'https://example.invalid/remote.png';
  expect(() => projectPackageBytes(project)).toThrow(/embedded raster images/);
  const files = readPackageZip(projectPackageBytes(webFixture())); files['web.json'] = jsonBytes(project);
  expect(() => readProjectPackage(writePackageZip(files))).toThrow(/embedded raster images/);
});
it('rejects extreme finite coordinates, dimensions and angles before rendering', () => {
  for (const damage of [
    (plan: any) => { plan.walls[0].start.x = 1e200; },
    (plan: any) => { plan.walls[0].thickness = 20; },
    (plan: any) => { plan.furniture[0].angle = 1e200; },
    (plan: any) => { plan.openings[0].sillHeight = 1e200; },
    (plan: any) => { plan.levels[0].index = 10000000; },
  ]) {
    const plan = native(); damage(plan);
    expect(() => validatePackagePlan(plan)).toThrow(/invalid geometry/);
  }
});
it('rejects attachment directories that collide with native session files', () => {
  const files: Record<string, Uint8Array> = nativeFiles(); files['assets/plan-json/photo.png'] = pixel;
  const bytes = writePackageZip(files);
  // Model an external archive: alter both filename headers without changing file CRCs.
  for (const offset of [...Buffer.from(bytes).toString('latin1').matchAll(/assets\/plan-json\/photo.png/g)].map(match => match.index!)) bytes[offset + 11] = 46;
  expect(() => readProjectPackage(bytes)).toThrow(/unsafe file path/);
});
it.each(['missing-photo', 'duplicate-key', 'future-version', 'damaged-geometry', 'incomplete-return', 'reserved-attachment'])('rejects %s before importing anything', async kind => {
  const files: Record<string, Uint8Array> = nativeFiles();
  if (kind === 'missing-photo') delete files['assets/chair.png'];
  if (kind === 'duplicate-key') files['manifest.json'] = new TextEncoder().encode('{"format":"openplan3d-project","version":1,"version":1}');
  if (kind === 'future-version') files['manifest.json'] = jsonBytes({ ...packageJSON(files['manifest.json']), version: 2 });
  if (kind === 'damaged-geometry') { const p = packageJSON(files['plan.json']); p.walls[0].thickness = -1; files['plan.json'] = jsonBytes(p); }
  if (kind === 'incomplete-return') files['web.json'] = jsonBytes(webFixture());
  if (kind === 'reserved-attachment') files['assets/plan.json'] = pixel;
  const open = vi.spyOn(indexedDB, 'open');
  await expect(prepareProjectPackage(new File([writePackageZip(files)], 'bad.zip'))).rejects.toThrow();
  expect(open).not.toHaveBeenCalled();
});
it('preview is read-only, quota rollback retains existing work, and retry commits one independent copy', async () => {
  const store = createLocalStore(), source = roomProject(); await store.save(source);
  loadProject(source); updateProjectName('Pending work');
  const active = get(currentProject), before = await rawRecords();
  const preview = await prepareProjectPackage(new File([writePackageZip(nativeFiles())], 'native.zip'));
  expect(await rawRecords()).toEqual(before); expect(get(currentProject)).toBe(active);
  const failure = failWrites('projects');
  await expect(preview.restore()).rejects.toThrow(); expect(await rawRecords()).toEqual(before);
  failure();
  const restored = await preview.restore(); await preview.restore();
  expect(await store.list()).toHaveLength(2); expect(get(currentProject)).toBe(active);
  expect(restored.projects[0].name).toBe('QA Project Package (Imported copy)');
});
it('emits shared contract fixtures when explicitly requested', () => {
  if (!process.env.OPENPLAN_PACKAGE_FIXTURES) return;
  mkdirSync(process.env.OPENPLAN_PACKAGE_FIXTURES, { recursive: true });
  writeFileSync(`${process.env.OPENPLAN_PACKAGE_FIXTURES}/native-project-package.zip`, writePackageZip(nativeFiles()));
  writeFileSync(`${process.env.OPENPLAN_PACKAGE_FIXTURES}/web-project-package.zip`, projectPackageBytes(webFixture()));
  const rotated = webFixture(); rotated.name = 'QA Rotated Underlay';
  rotated.floors[0].furniture = []; rotated.floors[0].textAnnotations = [];
  rotated.floors[0].backgroundImage = { dataUrl: `data:image/png;base64,${readFileSync('tests/fixtures/underlay-orientation.png').toString('base64')}`, position: { x: 300, y: 200 }, scale: 2, rotation: 90, opacity: 0.45, locked: true };
  writeFileSync(`${process.env.OPENPLAN_PACKAGE_FIXTURES}/rotated-underlay-project-package.zip`, projectPackageBytes(rotated));
});

it.each([-90, 37.25, 180])('shares a tracing image rotated %s degrees without changing its bytes or web controls', rotation => {
  const source = webFixture();
  source.floors[0].backgroundImage!.rotation = rotation;
  const files = readPackageZip(projectPackageBytes(source));
  const plan = packageJSON(files['plan.json']);
  expect(plan.underlay.angle).toBeCloseTo(rotation * Math.PI / 180, 12);
  expect(files[`assets/${plan.underlay.imageFilename}`]).toEqual(pixel);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].backgroundImage).toEqual(source.floors[0].backgroundImage);
  plan.underlay.angle = -Math.PI / 4;
  files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].backgroundImage).toEqual({ ...source.floors[0].backgroundImage, rotation: -45 });
  delete plan.underlay.angle;
  files['plan.json'] = jsonBytes(plan);
  expect(readProjectPackage(writePackageZip(files)).project.floors[0].backgroundImage).toEqual({ ...source.floors[0].backgroundImage, rotation: 0 });
});
it('rejects invalid native tracing image angles', () => {
  for (const angle of ['90', 100_001, -100_001]) {
    const files = nativeFiles(), plan = packageJSON(files['plan.json']);
    plan.underlay.angle = angle;
    files['plan.json'] = jsonBytes(plan);
    expect(() => readProjectPackage(writePackageZip(files))).toThrow();
  }
});

it('associates new web underlays with their floor and follows native floor changes', () => {
  const source = webFixture(); source.floors[0].level = 3;
  const other = createDefaultFloor(7); source.floors.push(other);
  const files = readPackageZip(projectPackageBytes(source)), plan = packageJSON(files['plan.json']);
  expect(plan.underlay.level).toBe(3);
  plan.underlay.level = 7; files['plan.json'] = jsonBytes(plan);
  const moved = readProjectPackage(writePackageZip(files)).project;
  expect(moved.floors.find(f => f.id === source.floors[0].id)!.backgroundImage).toBeUndefined();
  const owner = moved.floors.find(f => f.id === other.id)!;
  expect(owner.backgroundImage).toEqual(source.floors[0].backgroundImage);
  owner.backgroundImage!.scale = 321.25;
  owner.level = -2;
  const exported = packageJSON(readPackageZip(projectPackageBytes(moved))['plan.json']);
  expect(exported.underlay).toMatchObject({ level: -2, widthMeters: 3.2125 });
});
it('places native-only underlays on their explicit floor, including image-only levels', () => {
  const files = nativeFiles(), plan = packageJSON(files['plan.json']);
  plan.underlay.level = 8; files['plan.json'] = jsonBytes(plan);
  const project = readProjectPackage(writePackageZip(files)).project;
  expect(project.floors.filter(f => f.backgroundImage).map(f => f.level)).toEqual([8]);
  const owner = project.floors.find(f => f.level === 8)!;
  owner.backgroundImage!.rotation = 90; owner.level = -4;
  const returned = packageJSON(readPackageZip(projectPackageBytes(project))['plan.json']);
  expect(returned.underlay).toMatchObject({ level: -4, angle: Math.PI / 2 });
});
it('removing an owned tracing floor removes its native reference while retaining recoverable bytes', () => {
  const source = webFixture(); source.floors.push(createDefaultFloor(2));
  const original = readPackageZip(projectPackageBytes(source));
  const plan = packageJSON(original['plan.json']);
  const project = readProjectPackage(writePackageZip(original)).project;
  project.floors = project.floors.filter(f => f.id !== source.floors[0].id);
  project.activeFloorId = project.floors[0].id;
  const returned = readPackageZip(projectPackageBytes(project));
  expect(packageJSON(returned['plan.json']).underlay).toBeUndefined();
  expect(returned[`assets/${plan.underlay.imageFilename}`]).toEqual(pixel);
});
it('rejects non-integer and out-of-range tracing floors', () => {
  for (const level of [1.5, '0', 1001, -1001]) {
    const files = nativeFiles(), plan = packageJSON(files['plan.json']);
    plan.underlay.level = level; files['plan.json'] = jsonBytes(plan);
    expect(() => readProjectPackage(writePackageZip(files))).toThrow();
  }
});
it.each([['image/svg+xml', 'image/svg+xml'], ['image/tiff', 'image/tiff'], ['', 'an unknown format']])('names the floor and format of an embedded %s tracing image a package cannot carry', (type, format) => {
  const source = webFixture(); source.floors.push(createDefaultFloor(1));
  const floor = source.floors[1]; floor.name = 'Mezzanine';
  floor.backgroundImage = { ...source.floors[0].backgroundImage, dataUrl: `data:${type};base64,${Buffer.from(pixel).toString('base64')}` };
  const named = `Invalid project package: The tracing image on floor “Mezzanine” is ${format}, not an embedded PNG, JPEG or GIF image. Replace it or download a JSON backup to preserve it.`;
  expect(() => projectPackageBytes(source)).toThrow(named);
  const files = readPackageZip(projectPackageBytes(webFixture())); files['web.json'] = jsonBytes(source);
  expect(() => readProjectPackage(writePackageZip(files))).toThrow(named);
});
it('keeps the generic message for malformed embedded raster data and external symbols', () => {
  const source = webFixture(); source.floors[0].backgroundImage.dataUrl = 'data:image/png;base64,not base64!';
  expect(() => projectPackageBytes(source)).toThrow(/^Invalid project package: Project images must be embedded raster images\./);
  const symbol = webFixture(); symbol.customEntourage = [{ id: 'tree', name: 'Tree', dataUrl: 'https://example.invalid/tree.svg', aspect: 1 }];
  expect(() => projectPackageBytes(symbol)).toThrow(/^Invalid project package: Project images must be embedded raster images\./);
});
