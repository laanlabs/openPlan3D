import type { TranslationKey } from './index';

// Stored category identifiers remain unchanged.
export const catalogCategoryLabels: Record<string, TranslationKey> = {
  "Living Room": "catalogCategories.living",
  "Bedroom": "catalogCategories.bedroom",
  "Nursery": "catalogCategories.nursery",
  "Entry": "catalogCategories.entry",
  "Laundry": "catalogCategories.laundry",
  "Pets": "catalogCategories.pets",
  "Safety & accessibility": "catalogCategories.safety",
  "Kitchen": "catalogCategories.kitchen",
  "Bathroom": "catalogCategories.bathroom",
  "Office": "catalogCategories.office",
  "Dining": "catalogCategories.dining",
  "Decor": "catalogCategories.decor",
  "Lighting": "catalogCategories.lighting",
  "Outdoor Furniture": "catalogCategories.outdoorFurniture",
  "Landscaping": "catalogCategories.landscaping",
  "Fencing": "catalogCategories.fencing",
  "Structures": "catalogCategories.structures",
  "Electrical": "catalogCategories.electrical",
  "Plumbing": "catalogCategories.plumbing",
  "HVAC": "catalogCategories.hvac",
  "Telecom & Security": "catalogCategories.telecom",
  "Garage": "catalogCategories.garage",
  "Garden Structures": "catalogCategories.gardenStructures",
  "Imported": "catalogCategories.imported",
  "Outdoor Lighting": "catalogCategories.outdoorLighting",
  "Paths & Lawns": "catalogCategories.pathsLawns",
  "Pool & Spa": "catalogCategories.poolSpa",
  "People": "catalogCategories.people",
  "Counters & Kiosks": "catalogCategories.countersKiosks",
  "Racks & Displays": "catalogCategories.racksDisplays",
  "Material Handling": "catalogCategories.materialHandling",
  "Food Equipment": "catalogCategories.foodEquipment",
  "Machine Tools": "catalogCategories.machineTools",
  "Tool Tables": "catalogCategories.toolTables",
  "Office Equipment": "catalogCategories.officeEquipment",
  "Benches & Tables": "catalogCategories.benchesTables",
  "Lab Furnishings": "catalogCategories.labFurnishings",
  "Optics": "catalogCategories.optics",
  "Instruments": "catalogCategories.instruments",
  "Test Equipment": "catalogCategories.testEquipment",
  "Astronomy": "catalogCategories.astronomy",
  "Logistics & Docks": "catalogCategories.logisticsDocks",
  "Industrial Storage": "catalogCategories.industrialStorage",
  "Industrial Plant & Safety": "catalogCategories.industrialPlant"
};

export function normalizeCatalogSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}
