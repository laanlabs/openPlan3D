import type { FurnitureItem, Project } from '$lib/models/types';
import { furnitureNamesFor, translate, type Locale } from './index';
import { getCatalogItem } from '$lib/utils/furnitureCatalog';

/** Display names only: catalog IDs and saved project data remain unchanged. Names live in furniture/<language>.json. */
export function furnitureName(id: string, language: Locale): string {
  const item = getCatalogItem(id);
  if (!item) return id;
  return furnitureNamesFor(language)[id] ?? item.name;
}


/** User-authored model names are retained verbatim in every interface language. */
export function customModelName(item: FurnitureItem, project?: Project | null): string | undefined {
  return item.customModelId ? project?.customModels?.find(model => model.id === item.customModelId)?.name : undefined;
}

/** The caption under a piece of furniture on the plan and in exports: the user's model name, else the catalog name in `language`. */
export function furnitureCaption(item: FurnitureItem, project: Project | null | undefined, language: Locale): string {
  return customModelName(item, project)
    ?? (getCatalogItem(item.catalogId) ? furnitureName(item.catalogId, language) : translate(language, 'furnitureProperties.unknownName'));
}
