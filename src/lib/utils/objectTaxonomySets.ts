import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';
import type { FurnitureDef } from './furnitureCatalog';
import { commercialCatalog } from './furnitureCatalogCommercial';
import { scientificCatalog } from './furnitureCatalogScientific';
import { industrialCatalog } from './furnitureCatalogIndustrial';
import type { ObjectHeading } from './objectTaxonomy';

/**
 * Headings of the Commercial and Scientific sets (issue #195). "By type" follows the catalog: one
 * heading per category, in catalog order, so a new object needs no entry here. "By room" is curated
 * like the General rooms, and an object may stand in several rooms.
 */
function kindsOf(prefix: string, catalog: readonly FurnitureDef[]): ObjectHeading[] {
  const headings: ObjectHeading[] = [];
  for (const category of new Set(catalog.map(item => item.category))) {
    headings.push({ id: `${prefix}-${category.toLowerCase().replace(/[^a-z]+/g, '-')}`, label: catalogCategoryLabels[category],
      furniture: catalog.filter(item => item.category === category).map(item => item.id) });
  }
  return headings;
}

export const commercialKinds: readonly ObjectHeading[] = kindsOf('commercial', commercialCatalog);
export const scientificKinds: readonly ObjectHeading[] = kindsOf('scientific', scientificCatalog);
export const industrialKinds: readonly ObjectHeading[] = kindsOf('industrial', industrialCatalog);

export const commercialRooms: readonly ObjectHeading[] = [
  { id: 'retail-store', label: 'objectBrowse.room.retailStore', furniture: ['checkout_lane', 'self_checkout', 'gondola_shelving', 'glass_display_case', 'garment_rack',
    'refrigerated_display', 'shopping_cart', 'ticket_kiosk'] },
  { id: 'commercial-kitchen', label: 'objectBrowse.room.commercialKitchen', furniture: ['stainless_prep_table', 'six_burner_range', 'deck_oven', 'three_bay_sink',
    'espresso_machine', 'refrigerated_display'] },
  { id: 'warehouse', label: 'objectBrowse.room.warehouse', furniture: ['pallet_rack', 'shipping_pallet', 'pallet_jack', 'belt_conveyor', 'roller_conveyor', 'lift_table', 'packing_station'] },
  { id: 'workshop', label: 'objectBrowse.room.workshop', furniture: ['tool_table_drawers', 'tool_table_side_cabinet', 'rolling_tool_cart', 'cnc_mill', 'metal_lathe', 'drill_press',
    'table_saw', 'lift_table'] },
  { id: 'reception-office', label: 'objectBrowse.room.receptionOffice', furniture: ['reception_desk', 'waiting_seats', 'ticket_kiosk', 'photocopier', 'wide_format_plotter',
    'server_rack', 'open_frame_server_rack'] },
];

export const scientificRooms: readonly ObjectHeading[] = [
  { id: 'general-lab', label: 'objectBrowse.room.generalLab', furniture: ['lab_bench', 'lab_island_shelves', 'lab_sink', 'lab_stool', 'lab_trolley', 'dry_storage_cabinet',
    'microscope', 'precision_balance'] },
  { id: 'optics-lab', label: 'objectBrowse.room.opticsLab', furniture: ['optical_table', 'vibration_table', 'optical_rail', 'laser_head', 'optical_screen', 'spectrometer',
    'microscope', 'instrument_rack', 'lab_stool'] },
  { id: 'electronics-lab', label: 'objectBrowse.room.electronicsLab', furniture: ['electronics_workbench', 'esd_bench', 'esd_bench_shelves', 'soldering_bench_shelves',
    'oscilloscope', 'bench_power_supply', 'soldering_station', 'probe_station', 'instrument_rack', 'lab_stool'] },
  { id: 'materials-lab', label: 'objectBrowse.room.materialsLab', furniture: ['tensile_test_frame', 'hardness_tester', 'environmental_test_chamber', 'granite_surface_plate',
    'precision_balance', 'microscope', 'lab_bench'] },
  { id: 'observatory', label: 'objectBrowse.room.observatory', furniture: ['reflecting_telescope', 'refracting_telescope', 'radio_telescope_dish', 'telescope_pier',
    'all_sky_camera', 'control_console', 'instrument_rack'] },
];

export const industrialRooms: readonly ObjectHeading[] = [
  {
    id: 'industrial-logistics',
    label: 'objectBrowse.room.industrialLogistics',
    furniture: ['industrial_pallet_rack', 'automated_storage_asrs', 'light_picking_rack', 'cantilever_rack', 'heavy_shelving', 'storage_silo', 'industrial_bin', 'forklift', 'reach_truck', 'electric_pallet_jack', 'pallet_wrapper', 'pedestrian_walkway', 'pedestrian_crosswalk', 'forklift_lane', 'hazard_floor_zone', 'safety_barrier', 'safety_railing_corner', 'safety_bollard'],
  },
  {
    id: 'industrial-production',
    label: 'objectBrowse.room.industrialProduction',
    furniture: ['overhead_crane', 'jib_crane', 'industrial_workbench', 'scissor_lift', 'welding_booth', 'industrial_compressor', 'electrical_cabinet', 'fire_hose_cabinet', 'waste_compactor', 'pedestrian_walkway', 'hazard_floor_zone', 'safety_barrier', 'safety_railing_corner', 'safety_bollard'],
  },
  {
    id: 'industrial-loading',
    label: 'objectBrowse.room.industrialLoading',
    furniture: ['loading_dock', 'dock_shelter', 'delivery_truck', 'forklift', 'electric_pallet_jack', 'pallet_wrapper', 'industrial_bin', 'fire_hose_cabinet', 'pedestrian_crosswalk', 'forklift_lane', 'safety_barrier', 'safety_bollard'],
  },
];
