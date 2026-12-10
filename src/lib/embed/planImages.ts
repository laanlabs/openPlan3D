/**
 * Version 1 of the embed format has no field that makes the editor load an address (docs/embedding-v1.md).
 * Two fields of a project hold an image as text and are given to the browser as an image source: the tracing
 * image of a floor and a custom symbol. File → Import JSON accepts any text there, as it always has; a plan from
 * a host page must carry the image itself. Returns where a field holds anything else, or null.
 */
export function addressedImage(project: unknown): string | null {
  const embedded = (value: unknown) => typeof value === 'string' && /^data:image\//i.test(value);
  const plain = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
  if (!plain(project)) return null;
  const floors = Array.isArray(project.floors) ? project.floors : [];
  for (const [i, floor] of floors.entries()) {
    if (plain(floor) && plain(floor.backgroundImage) && !embedded(floor.backgroundImage.dataUrl)) return `floors[${i}].backgroundImage.dataUrl`;
  }
  const symbols = Array.isArray(project.customEntourage) ? project.customEntourage : [];
  for (const [i, symbol] of symbols.entries()) {
    if (plain(symbol) && !embedded(symbol.dataUrl)) return `customEntourage[${i}].dataUrl`;
  }
  return null;
}
