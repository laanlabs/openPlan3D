/** The floor material picker's groups, in display order. Every floorMaterials id belongs to one group. */
export const floorTextureGroups: ReadonlyArray<{ label: string; ids: readonly string[] }> = [
  { label: '🎨 Plain', ids: ['none'] },
  { label: '🪵 Wood', ids: ['light-oak', 'walnut', 'bamboo', 'laminate', 'herringbone-oak', 'dark-herringbone', 'cork'] },
  { label: '🔲 Tile', ids: ['ceramic-white', 'ceramic-gray', 'porcelain', 'vinyl', 'terrazzo', 'limestone'] },
  { label: '🪨 Stone', ids: ['marble-white', 'marble-dark', 'concrete', 'slate', 'travertine', 'granite', 'onyx'] },
  { label: '🧶 Carpet', ids: ['carpet-beige', 'carpet-gray'] },
];
