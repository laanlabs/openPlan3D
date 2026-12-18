# IFC words for the parts of a project file

OpenPlan3D does not read IFC files and does not write them. This page is a word list only: it
names the class of the IFC schema (Industry Foundation Classes, ISO 16739) that each part of a
project file corresponds to, so that a host application and an architect's tool can agree on what
a part is called. The editor performs none of these mappings, and nothing in the project file is
defined by IFC.

The project file is the web project of [project-package-v1.md](project-package-v1.md) (the JSON
export and the package's `web.json`). Field names are those of `src/lib/models/types.ts`.

| Part of the project file | IFC class | Notes |
|---|---|---|
| The project: the file's top-level object (`id`, `name`, …) | `IfcProject` | |
| `site` | `IfcSite` | The plot. Optional and written by a host; the editor reads `id`, `name` and `boundary` ([several buildings on one plot](project-package-v1.md#several-buildings-on-one-plot)). |
| `buildings[]` | `IfcBuilding` | Optional. A project without `buildings` is one building. |
| `floors[]` | `IfcBuildingStorey` | `floors[].buildingId` names the building a floor stands in. |
| `floors[].walls[]` | `IfcWall` | |
| `floors[].doors[]` | `IfcDoor` | |
| `floors[].windows[]` | `IfcWindow` | |
| `floors[].rooms[]` | `IfcSpace` | |
| `floors[].stairs[]` | `IfcStair` | |
| `floors[].columns[]` | `IfcColumn` | |
| `floors[].furniture[]` | `IfcFurnishingElement` | |
| `floors[].roof` | `IfcRoof` | Optional and written by a host: one simple roof per floor, shown in 3D only ([the plot boundary and simple roofs](project-package-v1.md#the-plot-boundary-and-simple-roofs)). |
| The floor slab | `IfcSlab` | Not an element of the file. Every enclosed room has a slab under it, `floors[].slabThickness` centimetres thick (5 when the field is absent). |
| A room with `floorOpening: true` | `IfcOpeningElement` in the slab | The room is open to the floor below: it has no slab. |

What the list leaves out has no entry on purpose. Guides, measurements, dimensions, text notes,
2D symbols (`entourage`), tracing images, groups, saved 3D views and the north arrow are drawing
aids of the editor, not parts of a building; for anything else we are not sure of the right
class and would rather say nothing than guess.

The reference example `tests/fixtures/plot-two-buildings.openplan.json` tags each of its buildings
with `ifcClass: "IfcBuilding"`. That field is the host's own: the editor keeps it as written and
does not read it ([fields the editor does not know](project-package-v1.md#fields-the-editor-does-not-know)).
