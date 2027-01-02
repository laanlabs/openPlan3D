import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { translate, type Locale } from '../src/lib/i18n';
import { catalogCategoryLabels } from '../src/lib/i18n/catalogCategories';
import { furnitureCatalog } from '../src/lib/utils/furnitureCatalog';
import { furnitureSvg } from '../src/lib/utils/furnitureSvg';
import { figureBuilds, figureIconDrawers, isFigure, PEOPLE_CATEGORY } from '../src/lib/utils/peopleFigures';
import { createFigureModel, createProceduralModel } from '../src/lib/utils/peopleModels3d';

const people = furnitureCatalog.filter(item => item.category === PEOPLE_CATEGORY);
const LOCALES: Locale[] = ['en', 'de', 'es', 'fr', 'ja', 'ko', 'lt', 'pt', 'zh'];

describe('people (scale figures)', () => {
  it('has a body and a plan symbol for every person in the catalog, and for nothing else', () => {
    expect(people.length).toBeGreaterThanOrEqual(7);
    expect(people.map(item => item.id).sort()).toEqual(Object.keys(figureBuilds).sort());
    expect(Object.keys(figureIconDrawers).sort()).toEqual(Object.keys(figureBuilds).sort());
    expect(isFigure('sofa')).toBe(false);
    // Inherited names must not count as figures.
    expect(isFigure('toString')).toBe(false);
  });

  it('builds each body inside its footprint, standing on the floor and as tall as the catalog says', () => {
    for (const item of people) {
      const model = createFigureModel(item.id, item);
      const box = new THREE.Box3().setFromObject(model, true), size = box.getSize(new THREE.Vector3());
      expect(box.min.y, item.id).toBeGreaterThanOrEqual(-0.01);
      expect(box.min.y, item.id).toBeLessThan(item.height * 0.02);
      expect(box.max.y / item.height, `${item.id} height`).toBeGreaterThan(0.97);
      expect(box.max.y / item.height, `${item.id} height`).toBeLessThanOrEqual(1.001);
      expect(size.x / item.width, `${item.id} width`).toBeGreaterThan(0.85);
      expect(size.x / item.width, `${item.id} width`).toBeLessThanOrEqual(1.02);
      expect(size.z / item.depth, `${item.id} depth`).toBeGreaterThan(0.6);
      expect(size.z / item.depth, `${item.id} depth`).toBeLessThanOrEqual(1.02);
      expect(Math.abs(box.min.x + box.max.x) / item.width, `${item.id} centred`).toBeLessThan(0.02);
    }
  });

  it('follows a resized item and its colour', () => {
    const man = people.find(item => item.id === 'person_man')!;
    const model = createProceduralModel(man.id, { ...man, height: 200, color: '#ff0000' });
    expect(new THREE.Box3().setFromObject(model).max.y).toBeGreaterThan(194);
    const colours = new Set<string>();
    model.traverse(child => { if (child instanceof THREE.Mesh) colours.add((child.material as THREE.MeshStandardMaterial).color.getHexString()); });
    expect([...colours].every(colour => colour.slice(2) === '0000'), [...colours].join(',')).toBe(true);
    // Furniture still gets its own builder.
    const sofa = furnitureCatalog.find(item => item.id === 'sofa')!;
    expect(createProceduralModel('sofa', sofa).children.length).toBeGreaterThan(1);
  });

  it('draws a different body for different builds', () => {
    const hipHeight = (id: string) => {
      const item = people.find(entry => entry.id === id)!;
      return figureBuilds[id].hip * item.height;
    };
    expect(hipHeight('person_toddler')).toBeLessThan(hipHeight('person_child'));
    expect(figureBuilds.person_toddler.head).toBeGreaterThan(figureBuilds.person_man.head);
    expect(figureBuilds.person_woman.hips).toBeGreaterThan(figureBuilds.person_man.hips);
  });

  it('exports each plan symbol as vector outlines inside the footprint', () => {
    for (const item of people) {
      const svg = furnitureSvg(item.id, item.width, item.depth, item.color);
      expect(svg, item.id).toContain('<path');
      expect(svg, item.id).not.toMatch(/NaN|Infinity|<image/);
      // More than the plain rectangle every unknown item gets.
      expect(svg.match(/<path/g)!.length, item.id).toBeGreaterThanOrEqual(3);
    }
  });

  it('names the category in every language', () => {
    const key = catalogCategoryLabels[PEOPLE_CATEGORY];
    expect(key).toBe('catalogCategories.people');
    for (const locale of LOCALES) expect(translate(locale, key).trim(), locale).not.toBe('');
  });
});
