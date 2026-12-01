const MODEL_FILES: Record<string, string> = {
  sofa: 'loungeDesignSofa',
  loveseat: 'loungeDesignSofa',
  chair: 'loungeChair',
  coffee_table: 'tableCoffee',
  tv_stand: 'cabinetTelevision',
  bookshelf: 'bookcaseOpen',
  side_table: 'sideTable',
  // Fireplace uses its procedural fireplace; no matching bundled GLB.
  television: 'televisionModern',
  storage: 'bookcaseClosed',
  table: 'tableCross',
  murphy_bed_desk: 'murphyBedDesk',
  bed_queen: 'bedDouble',
  bed_twin: 'bedSingle',
  nightstand: 'cabinetBedDrawerTable',
  dresser: 'cabinetBedDrawer',
  wardrobe: 'bookcaseClosedDoors',
  stove: 'kitchenStove',
  fridge: 'kitchenFridgeLarge',
  sink_k: 'kitchenSink',
  counter: 'kitchenCabinet',
  dishwasher: 'kitchenCabinetDrawer',
  oven: 'kitchenStoveElectric',
  toilet: 'toilet',
  bathtub: 'bathtub',
  shower: 'shower',
  sink_b: 'bathroomSink',
  washer_dryer: 'washerDryerStacked',
  desk: 'tableCross',
  office_chair: 'chairDesk',
  dining_table: 'tableCross',
  dining_chair: 'chair',
  potted_plant: 'pottedPlant',
  floor_plant: 'plantSmall1',

  // Outdoor Furniture
  fire_pit: 'outdoor_campfire_stones',
  campfire: 'outdoor_campfire_logs',
  tent: 'outdoor_tent_detailedOpen',
  outdoor_sign: 'outdoor_sign',
  outdoor_pot_large: 'outdoor_pot_large',
  outdoor_pot_small: 'outdoor_pot_small',

  // Landscaping — Trees
  tree_oak: 'outdoor_tree_oak',
  tree_default: 'outdoor_tree_default',
  tree_detailed: 'outdoor_tree_detailed',
  tree_pine: 'outdoor_tree_pineRoundA',
  tree_pine_tall: 'outdoor_tree_pineTallA_detailed',
  tree_palm: 'outdoor_tree_palm',
  tree_palm_bend: 'outdoor_tree_palmBend',
  tree_palm_tall: 'outdoor_tree_palmTall',
  tree_fat: 'outdoor_tree_fat',
  tree_simple: 'outdoor_tree_simple',
  tree_thin: 'outdoor_tree_thin',
  tree_tall: 'outdoor_tree_tall',
  tree_cone: 'outdoor_tree_cone',
  tree_blocky: 'outdoor_tree_blocks',
  tree_small: 'outdoor_tree_small',

  // Landscaping — Bushes & Plants
  bush: 'outdoor_plant_bush',
  bush_detailed: 'outdoor_plant_bushDetailed',
  bush_large: 'outdoor_plant_bushLarge',
  bush_large_triangle: 'outdoor_plant_bushLargeTriangle',
  bush_small: 'outdoor_plant_bushSmall',
  bush_triangle: 'outdoor_plant_bushTriangle',
  cactus_short: 'outdoor_cactus_short',
  cactus_tall: 'outdoor_cactus_tall',
  hanging_moss: 'outdoor_hanging_moss',

  // Landscaping — Flowers
  flower_purple: 'outdoor_flower_purpleA',
  flower_red: 'outdoor_flower_redA',
  flower_yellow: 'outdoor_flower_yellowA',
  flower_purple_b: 'outdoor_flower_purpleB',
  flower_red_b: 'outdoor_flower_redB',
  flower_yellow_b: 'outdoor_flower_yellowB',
  lily: 'outdoor_lily_large',

  // Landscaping — Grass
  grass_tuft: 'outdoor_grass',
  grass_large: 'outdoor_grass_large',
  grass_leafs: 'outdoor_grass_leafs',
  grass_leafs_large: 'outdoor_grass_leafsLarge',

  // Landscaping — Rocks & Stones
  rock_large: 'outdoor_rock_largeA',
  rock_large_b: 'outdoor_rock_largeB',
  rock_tall: 'outdoor_rock_tallA',
  rock_small: 'outdoor_rock_smallA',
  rock_small_b: 'outdoor_rock_smallB',
  stone_large: 'outdoor_stone_largeA',
  stone_tall: 'outdoor_stone_tallA',

  // Landscaping — Misc
  mushroom_red: 'outdoor_mushroom_red',
  mushroom_group: 'outdoor_mushroom_redGroup',
  mushroom_tan: 'outdoor_mushroom_tan',
  log_single: 'outdoor_log',
  log_large: 'outdoor_log_large',
  log_stack: 'outdoor_log_stack',
  stump_old: 'outdoor_stump_old',
  stump_round: 'outdoor_stump_round',
  corn: 'outdoor_crops_cornStageD',
  pumpkin: 'outdoor_crop_pumpkin',
  statue_column: 'outdoor_statue_column',
  obelisk: 'outdoor_statue_obelisk',

  // Fencing
  fence_simple: 'outdoor_fence_simple',
  fence_planks: 'outdoor_fence_planks',
  fence_gate: 'outdoor_fence_gate',
  fence_corner: 'outdoor_fence_corner',
};

export function getModelFile(catalogId: string): string | null {
  return Object.hasOwn(MODEL_FILES, catalogId) ? MODEL_FILES[catalogId] : null;
}

/** Catalog items with a second GLB state the user can click to toggle to (see
 * `createFurnitureModelWithGLB` in furnitureModelLoader.ts). The default/initial
 * model is still whatever `MODEL_FILES` maps the id to above. */
const TOGGLE_MODEL_FILES: Record<string, string> = {
  murphy_bed_desk: 'murphyBedDeskOpen',
};

export function getToggleModelFile(catalogId: string): string | null {
  return Object.hasOwn(TOGGLE_MODEL_FILES, catalogId) ? TOGGLE_MODEL_FILES[catalogId] : null;
}
