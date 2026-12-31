import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { floorMaterials, wallColors } from '$lib/utils/materials';
import { floorTextureFiles, wallTextureFiles } from '$lib/utils/textureFiles';
import { floorTextureGroups } from '$lib/utils/floorTextureGroups';
import { wallMaterialLabels } from '$lib/i18n/wallMaterialLabels';
import { floorGroupLabels, floorMaterialLabels } from '$lib/i18n/roomPropertyLabels';

// A texture the picker offers is a file in static/textures, an entry in the material list, a
// filename mapping, a label, and (for floors) a group. These checks keep the five lists in step.
describe('wall and floor texture inventory', () => {
  const wallIds = wallColors.filter(color => color.texture).map(color => color.id);
  const floorIds = floorMaterials.map(material => material.id);

  it('has a label and a file for every textured wall', () => {
    for (const id of wallColors.map(color => color.id)) expect(wallMaterialLabels[id], id).toBeTruthy();
    for (const id of wallIds) {
      expect(wallTextureFiles[id], id).toBeTruthy();
      expect(existsSync(`static/textures/${wallTextureFiles[id]}`), wallTextureFiles[id]).toBe(true);
    }
    expect(wallIds.length).toBeGreaterThanOrEqual(14);
  });

  it('has a label and a file for every floor, and every floor belongs to one group', () => {
    for (const id of floorIds) {
      expect(floorMaterialLabels[id], id).toBeTruthy();
      if (id === 'none') continue;
      expect(floorTextureFiles[id], id).toBeTruthy();
      expect(existsSync(`static/textures/${floorTextureFiles[id]}`), floorTextureFiles[id]).toBe(true);
    }
    const grouped = floorTextureGroups.flatMap(group => group.ids);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual([...floorIds].sort());
    for (const group of floorTextureGroups) expect(floorGroupLabels[group.label], group.label).toBeTruthy();
    expect(floorIds.length).toBeGreaterThanOrEqual(23);
  });

  it('leaves no texture file unused and credits its source', () => {
    const credits = readFileSync('static/textures/CREDITS.md', 'utf8');
    const referenced = new Set([...Object.values(wallTextureFiles), ...Object.values(floorTextureFiles)]);
    const onDisk = readdirSync('static/textures').filter(name => name !== 'CREDITS.md').sort();
    expect(onDisk).toEqual([...referenced].sort());
    for (const file of referenced) expect(credits, file).toContain(file);
  });
});
