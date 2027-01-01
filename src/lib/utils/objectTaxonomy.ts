import type { TranslationKey } from '$lib/i18n';
import { entourageCatalog, type EntourageDef } from './entourageCatalog';
import { furnitureCatalog, type FurnitureDef } from './furnitureCatalog';
import type { ObjectSetId } from './objectSets';
import { commercialKinds, commercialRooms, industrialKinds, industrialRooms, scientificKinds, scientificRooms } from './objectTaxonomySets';

/**
 * How the Objects panel groups what can be placed. Presentation only: the ids are the existing
 * furniture and entourage catalog ids, a heading is never saved in a project, and an item's stored
 * `category` (native, package and legacy mapping) is untouched. An item may sit under several headings.
 *
 * `objectKinds` is the complete index: every catalog item and every entourage symbol has a kind.
 * `objectRooms` answers "what goes in a …": every physical item has a room or outdoor area; the
 * 2D-only electrical, plumbing and entourage symbols and the people belong to no room and are found by kind.
 * tests/object-taxonomy.test.ts enforces this, so a new catalog item fails the build until it is placed.
 *
 * `objectKinds` and `objectRooms` are the General set. The other sets (objectSets.ts) have headings of their
 * own in objectTaxonomySets.ts; `objectSetHeadings` holds them all, and the panel shows one set at a time.
 */
export interface ObjectHeading {
  id: string;
  label: TranslationKey;
  /** Furniture catalog ids in display order. */
  furniture: readonly string[];
  /** Built-in entourage symbol ids. */
  symbols?: readonly string[];
}

export type ObjectGrouping = 'kind' | 'room';

const trees = ['tree_oak', 'tree_default', 'tree_detailed', 'tree_pine', 'tree_pine_tall', 'tree_palm', 'tree_palm_bend', 'tree_palm_tall',
  'tree_fat', 'tree_simple', 'tree_thin', 'tree_tall', 'tree_cone', 'tree_blocky', 'tree_small'];
const shrubs = ['bush', 'bush_detailed', 'bush_large', 'bush_large_triangle', 'bush_small', 'bush_triangle', 'hedge_row', 'cactus_short', 'cactus_tall', 'hanging_moss'];
const flowers = ['flower_purple', 'flower_red', 'flower_yellow', 'flower_purple_b', 'flower_red_b', 'flower_yellow_b', 'flower_bed', 'lily'];
const grasses = ['grass_tuft', 'grass_large', 'grass_leafs', 'grass_leafs_large'];
const crops = ['corn', 'pumpkin', 'mushroom_red', 'mushroom_group', 'mushroom_tan'];
const planters = ['raised_garden_bed', 'raised_bed', 'planter_box'];
const rocks = ['rock_large', 'rock_large_b', 'rock_tall', 'rock_small', 'rock_small_b', 'stone_large', 'stone_tall', 'boulder'];
const wood = ['log_single', 'log_large', 'log_stack', 'stump_old', 'stump_round'];
const fences = ['fence_simple', 'fence_planks', 'picket_fence', 'metal_fence', 'fence_gate', 'fence_corner'];
const lawns = ['lawn_rect', 'lawn_square', 'lawn_large'];
const paths = ['path_straight', 'path_wide', 'stepping_stones'];
const pools = ['pool_rectangular', 'pool_round', 'pool_lshaped', 'pool_kidney', 'hot_tub', 'pool_ladder', 'diving_board', 'pool_lounge'];

export const objectKinds: readonly ObjectHeading[] = [
  { id: 'seating', label: 'objectBrowse.kind.seating', furniture: ['sofa', 'loveseat', 'sofa_l', 'chair', 'dining_chair', 'office_chair', 'patio_chair', 'bench_outdoor', 'lounger', 'pool_lounge', 'high_chair'] },
  { id: 'tables', label: 'objectBrowse.kind.tables', furniture: ['coffee_table', 'side_table', 'table', 'dining_table', 'desk', 'nightstand', 'workbench', 'patio_table', 'picnic_table', 'console_table', 'kitchen_island'] },
  { id: 'beds', label: 'objectBrowse.kind.beds', furniture: ['bed_queen', 'bed_twin', 'crib', 'bunk_bed'] },
  { id: 'nursery', label: 'catalogCategories.nursery', furniture: ['crib', 'changing_table', 'bunk_bed', 'high_chair'] },
  { id: 'storage', label: 'objectBrowse.kind.storage', furniture: ['bookshelf', 'storage', 'tv_stand', 'dresser', 'wardrobe', 'nightstand', 'counter', 'tool_cabinet', 'changing_table', 'bathroom_vanity', 'coat_rack', 'shoe_rack', 'kitchen_island', 'tall_cabinet', 'mirror_cabinet', 'console_table', 'umbrella_stand', 'sideboard', 'wall_shelf', 'filing_cabinet', 'drying_rack', 'ironing_board'] },
  { id: 'entry', label: 'catalogCategories.entry', furniture: ['coat_rack', 'shoe_rack', 'console_table', 'umbrella_stand'] },
  { id: 'laundry-items', label: 'catalogCategories.laundry', furniture: ['washer_dryer', 'dryer', 'laundry_sink', 'drying_rack', 'ironing_board', 'counter', 'storage'] },
  { id: 'pets', label: 'catalogCategories.pets', furniture: ['pet_bed', 'cat_tree', 'pet_carrier'] },
  { id: 'safety', label: 'catalogCategories.safety', furniture: ['fire_extinguisher', 'grab_bar', 'safety_gate'] },
  { id: 'appliances', label: 'objectBrowse.kind.appliances', furniture: ['fridge', 'stove', 'oven', 'dishwasher', 'washer_dryer', 'television', 'bbq_grill', 'microwave', 'range_hood', 'coffee_maker', 'kettle', 'toaster', 'dryer', 'printer'] },
  { id: 'plumbing', label: 'catalogCategories.plumbing', furniture: ['sink_k', 'sink_b', 'toilet', 'bidet', 'bathtub', 'shower', 'bathroom_vanity', 'towel_rail', 'mirror_cabinet', 'shower_screen', 'laundry_sink', 'grab_bar', 'sym_water_supply', 'sym_drain', 'sym_water_heater', 'sym_washer_hookup', 'sym_gas_line', 'sym_hot_water', 'sym_cold_water', 'sym_shutoff_valve', 'sym_floor_drain', 'sym_downspout', 'sym_manifold', 'sym_dishwasher_hookup', 'sym_outdoor_faucet', 'sym_pipe_cold', 'sym_pipe_hot', 'sym_pipe_drain', 'sym_pipe_air', 'sym_compressed_air_point'] },
  { id: 'lighting', label: 'catalogCategories.lighting', furniture: ['ceiling_light', 'chandelier', 'pendant_light', 'recessed_light', 'floor_lamp', 'table_lamp', 'wall_sconce',
    'lamp_post', 'lamp_post_double', 'bollard_light', 'wall_sconce_outdoor', 'spot_light_outdoor', 'string_lights', 'solar_path_light', 'flood_light'] },
  { id: 'electrical', label: 'catalogCategories.electrical', furniture: ['sym_outlet', 'sym_switch', 'sym_ceiling_light', 'sym_recessed_light', 'sym_pendant', 'sym_ceiling_fan', 'sym_junction', 'sym_smoke', 'sym_double_outlet', 'sym_gfci_outlet', 'sym_usb_outlet', 'sym_2way_switch', 'sym_dimmer', 'sym_panel_board', 'sym_wall_sconce', 'sym_led_strip', 'sym_ev_charger', 'sym_emergency_light', 'sym_elec_circuit', 'sym_elec_3phase', 'sym_cable_tray', 'sym_3phase_outlet'] },
  { id: 'hvac', label: 'catalogCategories.hvac', furniture: ['radiator_wall', 'towel_radiator', 'air_conditioner_indoor', 'air_conditioner_outdoor', 'boiler', 'thermostat', 'vent_grille', 'sym_radiator', 'sym_ac_split', 'sym_ac_outdoor', 'sym_thermostat', 'sym_boiler', 'sym_vent_grille'] },
  { id: 'telecom', label: 'catalogCategories.telecom', furniture: ['sym_ethernet', 'sym_tv_antenna', 'sym_wifi_ap', 'sym_intercom', 'sym_cctv', 'sym_alarm_sensor', 'sym_fire_sprinkler'] },
  { id: 'decor', label: 'catalogCategories.decor', furniture: ['rug', 'round_rug', 'runner_rug', 'curtain', 'sheer_curtain', 'wall_art', 'mirror', 'clock', 'fireplace', 'potted_plant', 'floor_plant', 'hanging_plant', 'towel_rail', 'wall_shelf', 'room_divider', 'blinds', 'whiteboard'] },
  { id: 'trees', label: 'objectBrowse.kind.trees', furniture: trees },
  { id: 'plants', label: 'objectBrowse.kind.plants', furniture: ['potted_plant', 'floor_plant', 'hanging_plant', ...shrubs, ...flowers, ...grasses, ...crops, 'outdoor_pot_large', 'outdoor_pot_small', ...planters] },
  { id: 'outdoor-furniture', label: 'catalogCategories.outdoorFurniture', furniture: ['patio_table', 'patio_chair', 'bench_outdoor', 'picnic_table', 'lounger', 'pool_lounge', 'umbrella',
    'bbq_grill', 'fire_pit', 'campfire', 'tent', 'outdoor_pot_large', 'outdoor_pot_small', 'outdoor_sign'] },
  { id: 'garden-features', label: 'objectBrowse.kind.gardenFeatures', furniture: [...rocks, ...wood, 'fountain', 'bird_bath', 'statue', 'statue_column', 'obelisk', 'mailbox', 'outdoor_sign', 'compost_bin', 'rain_barrel', 'sandbox'] },
  { id: 'fences', label: 'catalogCategories.fencing', furniture: fences },
  { id: 'structures', label: 'catalogCategories.structures', furniture: ['pergola', 'gazebo', 'shed', 'greenhouse', 'greenhouse_small', 'trellis', 'arbor', 'deck_patio',
    'garage_door_single', 'garage_door_double', ...planters] },
  { id: 'paths-lawns', label: 'catalogCategories.pathsLawns', furniture: [...lawns, ...paths, 'patio_stone', 'gravel_area', 'driveway', 'deck_patio'] },
  { id: 'pool-spa', label: 'catalogCategories.poolSpa', furniture: pools },
  { id: 'vehicles', label: 'objectBrowse.kind.vehicles', furniture: ['car_sedan', 'car_suv', 'motorcycle', 'bike'] },
  { id: 'people', label: 'catalogCategories.people', furniture: ['person_man', 'person_woman', 'person_tall', 'person_short', 'person_child', 'person_toddler', 'person_wheelchair'] },
  { id: 'entourage', label: 'entourageLabels.title', furniture: [], symbols: ['person', 'people-pair', 'car-sedan', 'car-suv', 'car-pickup',
    'tree-deciduous', 'tree-conifer', 'shrub', 'hedge', 'potted-plant', 'grass-tuft', 'patio-umbrella'] },
];

export const objectRooms: readonly ObjectHeading[] = [
  { id: 'living', label: 'catalogCategories.living', furniture: ['sofa', 'loveseat', 'sofa_l', 'chair', 'coffee_table', 'side_table', 'table', 'tv_stand', 'television', 'bookshelf', 'storage', 'fireplace', 'radiator_wall', 'air_conditioner_indoor', 'thermostat', 'sideboard', 'wall_shelf', 'room_divider', 'blinds', 'pet_bed', 'cat_tree',
    'rug', 'round_rug', 'floor_lamp', 'table_lamp', 'ceiling_light', 'floor_plant', 'potted_plant', 'curtain', 'sheer_curtain', 'wall_art', 'clock'] },
  { id: 'bedroom', label: 'catalogCategories.bedroom', furniture: ['bed_queen', 'bed_twin', 'crib', 'changing_table', 'bunk_bed', 'nightstand', 'dresser', 'wardrobe', 'chair', 'table_lamp', 'ceiling_light', 'radiator_wall', 'air_conditioner_indoor', 'thermostat', 'blinds', 'wall_shelf', 'room_divider', 'pet_bed',
    'rug', 'round_rug', 'mirror', 'curtain', 'sheer_curtain', 'wall_art'] },
  { id: 'nursery-room', label: 'catalogCategories.nursery', furniture: ['crib', 'changing_table', 'bunk_bed', 'high_chair', 'safety_gate', 'bed_twin', 'nightstand', 'dresser', 'wardrobe', 'chair', 'table_lamp', 'ceiling_light', 'radiator_wall', 'air_conditioner_indoor', 'thermostat',
    'rug', 'round_rug', 'curtain', 'sheer_curtain', 'wall_art'] },
  { id: 'kitchen', label: 'catalogCategories.kitchen', furniture: ['fridge', 'stove', 'oven', 'dishwasher', 'sink_k', 'counter', 'kitchen_island', 'tall_cabinet', 'microwave', 'range_hood', 'coffee_maker', 'kettle', 'toaster', 'high_chair', 'boiler', 'fire_extinguisher', 'vent_grille', 'blinds', 'table', 'dining_chair', 'pendant_light', 'recessed_light', 'radiator_wall', 'air_conditioner_indoor'] },
  { id: 'dining', label: 'roomChoices.dining', furniture: ['dining_table', 'dining_chair', 'high_chair', 'storage', 'sideboard', 'console_table', 'chandelier', 'pendant_light', 'rug', 'curtain', 'sheer_curtain', 'wall_art', 'radiator_wall', 'air_conditioner_indoor'] },
  { id: 'bathroom', label: 'catalogCategories.bathroom', furniture: ['toilet', 'bidet', 'sink_b', 'bathroom_vanity', 'bathtub', 'shower', 'shower_screen', 'mirror_cabinet', 'grab_bar', 'vent_grille', 'washer_dryer', 'boiler', 'towel_rail', 'mirror', 'storage', 'wall_sconce', 'recessed_light', 'potted_plant', 'radiator_wall', 'towel_radiator'] },
  { id: 'laundry', label: 'objectBrowse.room.laundry', furniture: ['washer_dryer', 'dryer', 'laundry_sink', 'drying_rack', 'ironing_board', 'fire_extinguisher', 'vent_grille', 'counter', 'storage', 'ceiling_light', 'radiator_wall', 'towel_radiator', 'boiler'] },
  { id: 'office', label: 'roomChoices.office', furniture: ['desk', 'office_chair', 'filing_cabinet', 'printer', 'whiteboard', 'blinds', 'wall_shelf', 'room_divider', 'vent_grille', 'bookshelf', 'storage', 'table_lamp', 'floor_lamp', 'rug', 'wall_art', 'clock', 'potted_plant', 'radiator_wall', 'air_conditioner_indoor'] },
  { id: 'hallway', label: 'objectBrowse.room.hallway', furniture: ['runner_rug', 'mirror', 'side_table', 'console_table', 'umbrella_stand', 'safety_gate', 'pet_carrier', 'fire_extinguisher', 'storage', 'wall_art', 'clock', 'wall_sconce', 'ceiling_light', 'hanging_plant', 'potted_plant', 'radiator_wall', 'coat_rack', 'shoe_rack', 'thermostat'] },
  { id: 'garage', label: 'catalogCategories.garage', furniture: ['car_sedan', 'car_suv', 'motorcycle', 'bike', 'garage_door_single', 'garage_door_double', 'workbench', 'tool_cabinet', 'storage', 'fire_extinguisher', 'pet_carrier'] },
  { id: 'patio', label: 'objectBrowse.room.patio', furniture: ['deck_patio', 'patio_stone', 'pergola', 'gazebo', 'patio_table', 'patio_chair', 'bench_outdoor', 'picnic_table', 'lounger', 'umbrella', 'air_conditioner_outdoor',
    'bbq_grill', 'fire_pit', 'outdoor_pot_large', 'outdoor_pot_small', 'planter_box', 'string_lights', 'wall_sconce_outdoor'] },
  { id: 'garden', label: 'objectBrowse.room.garden', furniture: [...trees, ...shrubs, ...flowers, ...grasses, ...crops, ...planters, ...rocks, ...wood,
    'greenhouse', 'greenhouse_small', 'trellis', 'arbor', 'shed', 'compost_bin', 'rain_barrel', 'bird_bath', 'fountain', 'statue', 'statue_column', 'obelisk',
    'bench_outdoor', 'stepping_stones', 'solar_path_light', 'spot_light_outdoor'] },
  { id: 'yard', label: 'objectBrowse.room.yard', furniture: [...lawns, ...paths, 'gravel_area', 'driveway', ...fences, 'hedge_row', 'mailbox', 'outdoor_sign',
    'lamp_post', 'lamp_post_double', 'bollard_light', 'flood_light', 'solar_path_light', 'sandbox', 'shed', 'tent', 'campfire'] },
  { id: 'pool', label: 'catalogCategories.poolSpa', furniture: [...pools, 'lounger', 'umbrella', 'deck_patio'] },
];

export const objectHeadings: Record<ObjectGrouping, readonly ObjectHeading[]> = { kind: objectKinds, room: objectRooms };

export const objectSetHeadings: Record<ObjectSetId, Record<ObjectGrouping, readonly ObjectHeading[]>> = {
  general: objectHeadings,
  commercial: { kind: commercialKinds, room: commercialRooms },
  scientific: { kind: scientificKinds, room: scientificRooms },
  industrial: { kind: industrialKinds, room: industrialRooms },
};

const furnitureById = new Map(furnitureCatalog.map(item => [item.id, item]));
const symbolsById = new Map(entourageCatalog.map(def => [def.id, def]));

/** The heading's catalog items in display order. */
export function headingFurniture(heading: ObjectHeading): FurnitureDef[] {
  return heading.furniture.map(id => furnitureById.get(id)).filter((item): item is FurnitureDef => !!item);
}

export function headingSymbols(heading: ObjectHeading): EntourageDef[] {
  return (heading.symbols ?? []).map(id => symbolsById.get(id)).filter((def): def is EntourageDef => !!def);
}

const headingsByFurniture = new Map<string, ObjectHeading[]>();
for (const heading of Object.values(objectSetHeadings).flatMap(set => [...set.kind, ...set.room])) for (const id of heading.furniture) {
  headingsByFurniture.set(id, [...headingsByFurniture.get(id) ?? [], heading]);
}

/** Every kind and room that lists the catalog item, in any set, so a search for a heading's name finds it. */
export function headingsOfFurniture(id: string): readonly ObjectHeading[] {
  return headingsByFurniture.get(id) ?? [];
}
