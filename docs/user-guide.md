# OpenPlan3D user guide

This guide describes the hosted editor at <https://app.openplan3d.com> as of
October 2026. Menu, button and tool names are written exactly as they appear in
the English interface. The interface also exists in Português, Deutsch,
Français, Español, 日本語, 한국어 and 简体中文: a first visit starts in the
language of your browser, and Settings → Appearance → Language changes it.
Shortcuts are written with Ctrl; on a Mac, Cmd works the same way.

Contents

1. [Getting started](#1-getting-started)
2. [Drawing walls](#2-drawing-walls)
3. [Rooms](#3-rooms)
4. [Doors and windows](#4-doors-and-windows)
5. [Floors](#5-floors)
6. [Furniture and custom 3D models](#6-furniture-and-custom-3d-models)
7. [Dimensions and annotations](#7-dimensions-and-annotations)
8. [3D view and walkthrough](#8-3d-view-and-walkthrough)
9. [Settings](#9-settings)
10. [Saving and the project library](#10-saving-and-the-project-library)
11. [Exporting and downloads](#11-exporting-and-downloads)
12. [Importing](#12-importing)
13. [iPhone app handoff](#13-iphone-app-handoff)
14. [Sharing with an assistant](#14-sharing-with-an-assistant)
15. [Keyboard shortcuts](#15-keyboard-shortcuts)
16. [Troubleshooting](#16-troubleshooting)
17. [Getting help](#17-getting-help)

## 1. Getting started

### The project library

Opening <https://app.openplan3d.com> shows the **Floor Plan Editor** library:
one card per project with a preview, its name and when it was last changed.
There is no account and nothing is uploaded; as the page says, "Projects and
version history are saved in this browser." (See
[section 10](#10-saving-and-the-project-library) for what that means.)

- **New Project** opens an empty project called "Untitled Project".
- **Templates** opens **Floor Plan Templates**, "Complete house layouts with
  walls, doors & windows": Studio Apartment (~30m²), 1-Bedroom Apartment
  (~50m²), 2-Bedroom House (~80m²), Open Concept Home (~100m²) and L-Shaped
  House (~120m²). Choosing one creates a new project from it. Each is a
  home you can walk through: every room is reached through a door from the
  front door, doors and windows sit in clear stretches of wall away from
  corners and wall joints, and the furniture stands clear of the doorways.
  The 2-Bedroom House has a hallway 1.2 m wide between the living room, both
  bedrooms and the bathroom; the L-Shaped House has its garage door on the
  outside wall and a door from the garage into the house.
- Each card has a menu ("Project actions for …") with **Open**, **Rename**,
  **Duplicate** and **Delete**. On a desktop the menu button appears when you
  point at a card. Deleting asks: "Delete “name” and its version history from
  this browser? This cannot be undone."
- **Duplicate** makes an independent copy named "… (Copy)", including the
  edits you just made if you came straight from the editor. The copy is listed
  first and outlined, and the line above the list reads "Duplicated as “…
  (Copy)”." Rename it to tell your variations apart, since their previews look
  alike. The editor itself has no duplicate command.
- Below the header: **Download library backup**, **Restore library backup**,
  **Import project package** (see sections 10 and 12) and **User guide**,
  which opens this page in a new tab.
- While the browser has not agreed to keep your projects (see "Persistent
  storage" in [section 10](#10-saving-and-the-project-library)), a note
  below those links reads "This browser may delete saved projects, for
  example when it runs low on space. Use “Download library backup” regularly
  to keep a copy." Its ✕ hides the note in this browser.

### First visit

With no projects yet, a **Welcome** screen offers **Start from Scratch**, **Use
a Template**, **Import a Plan** ("Load a JSON or RoomPlan file"; this button
accepts `.json` files only) and a four-step **Quick Tour**. Links at the bottom
let you **Restore a library backup** or **Import a project package** instead.
Both kinds of JSON backup load from here. **Import a Plan** opens a project
from **Download JSON** in the editor, and hands a file from **Download library
backup** to **Restore library backup**, which lists its projects before adding
them as copies. **Restore a library backup** also takes a project from
**Download JSON** and adds it as a copy.

### The editor at a glance

- **Top bar**, sorted by task from left to right. *Where you are:* **Projects**
  (back to the library), the project name (click it to rename), the floor
  selector with **Add Floor** (+), **2D** / **3D**, the **Look / Edit** switch
  (see [Look and Edit](#look-and-edit)) and **Plan** / **Elevation**.
  *Tools:* **Undo**, the small arrow beside it that opens **Undo History**,
  **Redo**, **Select mode (V)** / **Pan mode (H)**, **Snap to Grid** with the
  snap step beside it, **Toggle Furniture** and **Element List (L)**. *File:*
  the **File** menu (open, back up, print and export), **Save**, **Version
  History** and **Area Summary**, then **Settings** and **Keyboard Shortcuts**
  (**?**). Area Summary and Settings carry a word under their icon ("Area",
  "Settings"), so they can be told apart on a tablet, where there is no
  tooltip. The save state is the grey text at the right end: "Saving…",
  "Unsaved •" or "Saved ✓" with the time of the last save. It is not a
  button, and it turns to a warning colour ("Not saved") only when a save
  failed. Between 1280 and 1600 px wide some labels are shown as icons only;
  their names are in the tooltips.
- **Left sidebar** with three tabs: **Build** (tools, stairs, columns, text,
  dimensions, measure, import, doors and windows), **Rooms** (room presets and
  templates) and **Objects** (furniture catalog, your own 3D models, 2D
  entourage symbols).
- **Canvas** in the middle. An empty project shows "Start building your floor
  plan — Draw walls with W or drag items from the sidebar". At the bottom
  right, one box states what the plan contains (rooms and their area, the
  number of elements on the floor, how many are selected, then walls, doors,
  windows and objects where there is room; a phone shows the total only) and
  a second box has the switches for what the canvas shows: **Grid**,
  **Rulers** and **Map**. Showing and hiding by kind is in the **Element
  List** (**L**). Zoom is at the bottom left only:
  **Zoom out**, **Zoom to 100%** (it shows the current zoom), **Zoom in**,
  **Show whole plan** and, while something is selected, **Show selection**.
- **Properties** panel on the right. It appears when something is selected and
  shows the settings for that wall, door, window, room, furniture item, stair,
  column, text note, symbol or background image. It closes again when nothing
  is selected (after Esc, a click on empty canvas, a switch to 3D or deleting
  the item) and leaves a **Properties** tab on the right edge of the canvas.
  Click the tab to keep the panel open: with nothing selected it then says
  "Nothing is selected" and what to click, and the arrow at its top right
  hides it again. The choice is remembered in this browser.
- **Command Palette**: press Ctrl+K or `/` and type to "Search furniture,
  tools, actions…".
- **Phones and small windows**: the sidebar becomes a drawer opened with the
  blue tools button at the bottom left, and the top bar folds secondary items
  into a **More** menu (floors, Pan Mode, Snap to Grid and the snap step, Show
  Furniture, Element List, Elevation View, Undo History on a phone, Version History,
  Area Summary, Settings, Keyboard Shortcuts, User guide). Zoom is not in the
  menu: the zoom control is on the canvas at every size. On a touch screen, drag with one finger to
  use the current tool, use two fingers to pinch-zoom and pan, and double-tap
  where the guide says double-click.

Short one-time tips appear the first time you draw a wall, place a door or
furniture, open 3D or export, and the first time you open the Elevation view
and come back to the Plan ("Got it" dismisses them).

### Look and Edit

The round switch right after **2D** / **3D** in the top bar has two states. It
is in the bar at every window size, phones included.

- **Edit** (a pencil): everything in this guide works. This is how the editor
  opens on a computer.
- **Look** (an eye on yellow): you can move around the plan and read it, and
  nothing on it can be changed. Use it to show a plan on a tablet on the wall
  or on a phone, where a finger that wants to move the view would otherwise
  move a wall.

In **Look**:

- **2D:** drag with one finger or the mouse to move the view; pinch or use the
  wheel to zoom. A tap or click selects a wall, door, window, object or room,
  and **Properties** shows its details with every field switched off. The
  selected element is highlighted without its drag handles. Nothing can be
  dragged, drawn, placed, pasted or deleted, double-click opens no editor and
  right-click opens no menu.
- The **Build**, **Rooms** and **Objects** sidebar and the blue tools button
  are hidden. **Undo** and **Redo** are switched off, and **Select mode** /
  **Pan mode** shows Pan.
- **3D:** orbit, zoom, top-down view, walkthrough, the interior camera and
  screenshots work. **Edit Mode** is not offered.
- The keys that change the plan do nothing: **W**, **D**, **T**, **M**, **N**,
  **R**, **Delete**, the arrow keys, **Ctrl+V**, **Ctrl+Shift+V**, **Ctrl+L**,
  **Ctrl+G**, **Ctrl+Z** and **Ctrl+Y**. The keys for the view still work
  (**Tab**, **F**, **G**, **L**, **+** / **−**, **Esc**, **Ctrl+S**).
- Still available: **2D** / **3D**, switching floors, zoom, show and hide by
  kind, **Plan** / **Elevation**, the whole **File** menu (open, back up, print
  and export), **Area Summary** and **Settings**.
- **Version History** lists the versions, but **Restore** and **Clear all
  versions** are switched off: restoring would replace this plan.
- In **Settings → Project** the project name, description, floor heights and
  north direction are switched off; they belong to the plan. The other
  settings (units, dimensions, appearance, language) work.
- In 3D, **Saved views** still shows every saved view; saving, renaming,
  updating and deleting views are edits and are not offered.
- Opening another project, **New Project** and importing a file as a new
  project are allowed: they open a different plan and leave this one as it
  is. Adding a scan to the open plan is not.
- Nothing is saved while you look: an edit that is refused does not mark the
  plan as unsaved.
- If something tries to change the plan anyway (a command from the Command
  Palette, a button in the Element List), nothing changes and a short message
  says "Look is on, so nothing was changed." with an **Enable editing** button.

**Which one you start in.** A phone or tablet (a touch screen without a mouse)
opens in **Look** and shows a short message once, with **Enable editing** and
**Keep looking**. A computer opens in **Edit**. After you have chosen, the
editor remembers your choice in this browser and opens that way every time, so
a tablet you always edit on does not ask again. The choice is kept per browser,
not per project. An editor embedded in another site does not remember it: each
visit there starts from what suits the device.

## 2. Drawing walls

1. Press **W** or choose **Build → Draw Wall** ("Click to draw, dbl-click to
   finish").
2. Click where the wall starts. Move the mouse; the length and angle are shown
   next to the wall.
3. Each further click places a corner and starts the next wall.
4. To finish: double-click, press **Escape**, or close the loop. Clicking near
   the first point closes the loop automatically; pressing **C** closes it from
   wherever you are.

Useful while drawing:

- **Angles.** With **Snap to Grid** on, a wall within about 10° of a 45° step
  snaps to it. Hold **Shift** to force 0°, 45°, 90° or 135° (the angle label
  shows ⇧ while Shift is held).
- **Exact length.** After the first click, just type a number (for example
  `350`) and press **Enter**; the wall is placed at exactly that length in the
  direction of the mouse. The number is in centimetres when the unit is
  "m, cm" and in inches when the unit is "ft, inch". Backspace edits the
  number; Escape cancels. With **Measure walls** set to **Edge to edge** the
  label on the wall being drawn and the typed number are the clear span the
  wall's dimension line will show once it is placed (see
  [Automatic dimensions](#automatic-dimensions)).
- **Snapping.** Endpoints snap to nearby wall ends and walls. The top-bar
  **Snap to Grid** button turns all snapping (grid, angle and magnetic) on or
  off. The step beside it (**S**) switches between the 25 cm grid and a finer
  step; while Snap to Grid is off it reads **Off**.
  **G** shows or hides the grid.

### Drawing and placing with the keyboard

Everything above can be done without a mouse. Try it: press **W**, move with
the arrow keys, press **Enter**, type `320`, press **Enter**.

- **The cursor.** While a drawing or placing tool is active (walls, doors,
  windows, an object, stairs, a column or a symbol chosen for placing, text,
  measure, dimension), the first arrow key shows a crosshair at the centre of
  the view. Further arrow keys move it by the snap step (25 cm, or 10 cm with
  the finer step or with Snap to Grid off). **Shift** moves it 1 m. **Alt**
  moves it 1 cm (half an inch in feet and inches) and places exactly there,
  without snapping. The view scrolls to keep the cursor on screen.
- **Enter** does what a click at the cursor would do: it starts
  a wall, sets the next corner, places the door, window or object, or sets a
  measuring point. The cursor snaps to wall ends and walls as the mouse does.
- **Typed length.** After Enter has started a wall, type a length and press
  Enter, as with the mouse. The wall runs toward the cursor; if the cursor has
  not left the starting point, it runs in the direction of the last arrow key
  you pressed.
- **Escape** ends the wall chain and keeps the tool; a second Escape leaves the
  tool. (With the mouse, one Escape still does both.)
- **Doors and windows.** With the door or window tool the cursor sits on a
  wall. Arrow keys along the wall slide it; an arrow across the wall, or past
  the last place a door can go, moves it to the next wall in that direction.
- **Objects.** Choose the object in the Objects panel with Enter, press **F6**
  to move focus to the plan, then place it with the arrow keys and Enter.
- **Mouse and keyboard together.** Moving the mouse hides the cursor. The next
  arrow key shows it again where it last stood (at the centre of the view if
  that place is no longer on screen); that first press does not move it.
- **Arrow keys with no tool** move the selection, as before (see
  [Keyboard shortcuts](#15-keyboard-shortcuts)).
- **Reaching the plan.** **F6** moves focus to the plan from anywhere. An arrow
  key pressed with a tool active does too, except in a text field or in a list
  that uses the arrows itself (the object list, menus). The plan is also in
  the Tab order, but on the page itself or on the plan **Tab** is the 2D / 3D
  shortcut, so Tab only moves on from buttons and fields.

**Screen readers.** The editor announces what changes: an element added
("Wall added, 3.2 m", "Door added to wall", "Sofa added") or deleted, a move
with the arrow keys, Undo and Redo with the name of the step, the tool, the
floor and the selection, and the cursor's position as it moves ("x 50 cm,
y 25 cm", with "on wall" or "at corner" when it snapped; for doors and
windows, how far along the wall it is). Dragging and saving are not announced.

### Editing walls

Press **V** (Select) and click a wall. The **Wall Properties** panel shows:

- **Length**, with the note "Enter cm, or include units such as 2.5 m, 12" or
  5'6"." Choose which end stays put under **Keep fixed**: **Start (A)** or
  **End (B)**. A selected wall marks its ends **A** (start) and **B** (end) on
  the plan: the fixed end carries a green badge and the moving end a blue one.
  "Joined corners follow the moving endpoint. Openings keep their
  relative positions." The minimum is 1 cm. With **Measure walls** set to
  **Edge to edge** the field is labelled **Length, edge to edge**: it shows
  the clear span on the wall's dimension line, and a length you type becomes
  that clear span. A decimal comma works too (`2,5 m`), here and for the
  exact length typed while drawing a wall. `1,200` is refused because it could
  mean 1.2 or 1200: write `1.2` or `1200`.
- **Thickness**, **Start Height** and **End Height** (a sloping wall has
  different heights; **Equalize** makes them the same), **Reverse direction**.
  The two heights are "For this wall alone. Settings → Project → Heights sets
  the height of all walls of a floor." A wall you draw starts as high as most
  walls of its floor already are (280 cm on a floor without walls).
  In 3D a room has a ceiling when its walls are level and equally high, or
  when their tops lie in one sloped plane (a lean-to: low on one side, high on
  the other, the two side walls rising between them). A room with a ridge, or
  with walls that meet at different heights, stays open at the top.
- **Curved wall** (◆ On / ◇ Off).
- **Interior** / **Exterior** tabs with a colour and a **Texture** (None, Red
  Brick, Exposed Brick, Stone, Wood Panel, Concrete Block, Subway Tile, White
  Brick, Black Marble, Wood Siding, Terracotta Tile, Blue Glazed Tile, Textured
  Plaster, Smooth Concrete, Stone Cladding) for the 3D view. To colour all walls
  of a room at once, use the room's **Wall Color** (see [Rooms](#3-rooms)); a
  colour or texture chosen here wins over it.

On the canvas, with a wall selected:

- **Move a corner:** drag either end handle. Walls joined at that corner follow.
  With **Snap to Grid** on, the end snaps to nearby wall ends and walls and
  onto a 0°, 45° or 90° line from the wall's other end — but only while the
  pointer is within about 15 screen pixels of that line (at any zoom), so a
  long wall no longer jumps sideways as you drag. Hold **Alt** (Option on a
  Mac) to move the corner freely with no magnet, grid or angle snapping; hold
  **Shift** to keep the wall on the nearest 45° step.
- **Move a wall sideways (parallel move):** drag the handle in the middle of a
  straight wall.
- **Curve a wall:** hold **Alt** and drag the middle handle. A curved wall's
  middle handle always adjusts the curve. Right-click → **Curve** (or the
  **Curved wall** switch) turns a curve on or off.
- **Split a wall:** double-click the wall where you want the split, or
  right-click → **Split Wall** to split it at its midpoint. You cannot split
  through a door or window: "Choose a split point outside doors and windows.
  Splitting through an opening would change its geometry."
- **Delete:** Delete/Backspace, or right-click → **Delete Wall**.
- **Lock a wall:** select it and press **Ctrl+L**, use right-click → **Lock**,
  or the padlock button beside "Wall Properties". With several walls selected,
  Ctrl+L locks them all. A locked wall shows a small padlock on the plan and
  cannot be moved, stretched, resized with the Length field, curved, split,
  rotated, aligned or deleted; its thickness is fixed too. If you try, a short
  notice says "This wall is locked. Unlock it (Ctrl+L) to move, resize or
  delete it." Colours, materials, heights and notes can still be changed, and
  doors and windows can be added to it, moved along it and removed. When you
  move a wall that shares a corner with a locked wall, the locked wall stays
  and the moved wall lets go of that corner. The same three places unlock it.
- **Lock all outer walls of this floor** (and **Unlock all outer walls of this
  floor**) is in the command palette (Ctrl+K), in the right-click menu of a
  wall, a room or the empty canvas, and in Wall Properties. Use it once the outline of the building is right, so that work
  on the inside cannot shift it. The padlocks are not printed or exported.

### Elevation view

The 2D editor has two views, chosen with the **Plan** / **Elevation** switch
in the top bar. **Plan** is the floor from above: draw walls and place doors,
windows and furniture here. **Elevation** is one wall seen from the front: set
the heights of its doors and windows here. The first time you open the
Elevation, and the first time you come back to the Plan, a short tip under the
switch says so; it closes by itself after a few seconds, with **Got it**, or
when you change the view.

With a wall selected, **Elevation** opens that wall; otherwise it asks you to
"Click a wall to view its elevation — Esc to cancel". In the elevation you can
"Drag openings to move · drag windows up/down for sill · Esc for plan", and step
through walls with **Previous wall** / **Next wall**.

## 3. Rooms

Rooms are detected automatically wherever walls form a closed loop; the status
bar count updates as you draw. A room gets a label with its name and area.

- **Name a room:** double-click inside it and type, or select it and use **Room
  Properties → Room Name**. Right-click → **Rename Room** does the same.
- **Room Type** (Living Room, Bedroom, Kitchen, Bathroom, Dining Room, Office,
  Hallway, Entryway, Closet, Pantry, Laundry, Garage, Custom) is the one place
  that says what a room is. It sets the room's tint and floor pattern and
  travels to the iPhone app. A room you have not named yourself ("Room 3", or
  one still named after a type) also takes the type's name; a name you typed
  stays. Custom means no type. **Category** (Indoor, Outdoor, Garage, Utility)
  decides which total the room's area is added to in the Area Summary.
- **Room Color** offers presets (White, Cream, Beige, Light Gray, Warm Gray,
  Sage Green, Light Blue, Blush Pink, Lavender, Butter Yellow) and a custom
  colour. **Floor Material** is grouped into Plain (Solid Color), Wood (Light
  Oak, Walnut, Bamboo, Laminate, Herringbone Oak, Dark Herringbone, Cork), Tile
  (White Tile, Gray Tile, Porcelain, Vinyl, Terrazzo, Limestone), Stone (White
  Marble, Dark Marble, Concrete, Slate, Travertine, Granite, Onyx) and Carpet
  (Beige Carpet, Gray Carpet). With Solid Color the room colour is "(used as
  floor color)" in 3D. Right-click → **Change Floor Texture** jumps there.
- **Wall Color** "Paints, in 3D, the sides of this room's walls that face the
  room. A wall with its own color or material keeps it." Choose one of the
  plain colours a single wall offers or a custom colour; **None** (the
  default) takes it away again. A wall between two rooms gets each room's
  colour on its own side, and a long wall that runs along several rooms is
  painted room by room. The outside of the building, the tops and ends of the
  walls, the plan and the Elevation view stay as they are. Room Color is a
  different setting: it tints the room on the plan and does not paint walls.
- **Open to floor below** "Removes the floor slab inside these walls and
  excludes it from floor area" (for stairwells and double-height spaces).
- **Area** is shown in the panel. Drag the label to move it; right-click →
  **Reset Label Position** puts it back.
- **Width** and **Depth** appear when the room is a rectangle (four square
  corners, at any angle; walls of neighbouring rooms may end on its sides).
  Type a new size and press Enter or leave the field: the side away from the
  **Fixed corner** moves with its wall, the opposite side stays where it is,
  and the walls in between stretch or shrink so the corners stay joined. With
  **Top left** fixed (the default) a new width moves the right side and a new
  depth moves the bottom side; choose **Top right**, **Bottom left** or
  **Bottom right** to move the other sides. For a room drawn at an angle,
  width is the direction of the sides nearer to left–right on the plan, and
  left, right, top and bottom are along the room's own sides. Enter cm (or
  inches), or include a unit such as `4.2 m`; a decimal comma works (`4,2 m`).
  With **Measure walls** set to **Centerline** the fields are labelled
  **Width, centerline** and **Depth, centerline** and measure between the wall
  centre lines; set to **Edge to edge** they are **Width, edge to edge** and
  **Depth, edge to edge**: the clear size between the wall faces, the numbers
  the room's dimension label shows. A room next door that shares the moved
  wall changes with it, walls that end on the moved wall stay attached, and
  doors and windows keep their relative positions on a stretched wall. Each
  change is one Undo step and is confirmed in the panel ("Room is now 4.2 m ×
  3.1 m."). A size below 1 cm, or one that would collapse a neighbouring wall
  or leave the room open, is refused with a message and nothing moves. Rooms
  of other shapes do not show the fields.
- Right-click → **Delete Room** removes the room and the walls that belong only
  to that room; walls shared with a neighbouring room stay.
- **Move a room:** press inside it and drag. A click that slips a few pixels
  only selects the room; it starts to move after the pointer has travelled 8
  pixels (16 with a finger). Afterwards a notice such as "Room moved 3.00 m"
  appears with an **Undo** button. The same notice follows a drag of several
  selected walls. A room with a locked wall does not move and cannot be
  deleted: "A wall of this room is locked, so the room stays as it is. Unlock
  the wall first."

**Area Summary** (top bar) lists **Interior area** ("Interior area excludes
wall footprints. The totals and room breakdown below use wall centerlines."),
**Rooms**, **Total Area**, **Doors / Windows**, **Wall Length**, totals **By
Category** and a **Room Breakdown** with percentages. Areas follow the unit
chosen in Settings. If you see "No rooms detected yet. Draw walls to create
rooms.", a loop is not closed; check the corners.

Ready-made shapes live in the **Rooms** tab: **Room Presets** (Rectangle,
L-Shape, T-Shape, U-Shape — "Click to add a room shape to the canvas") and
**Room Templates** (Living Room, Bedroom, Kitchen, Bathroom, Office, Dining
Room — "Pre-furnished rooms — walls + furniture in one click"). Click one to
place it at the centre of the view, or drag it onto the canvas.

## 4. Doors and windows

The bottom of the **Build** tab lists **Doors** (Single 90cm swing, Double
150cm swing, Sliding 180cm slide, French 150cm glass, Pocket 90cm recess,
Bifold 180cm fold, Doorway 100cm open, Garage 240cm overhead) and **Windows**
(Standard 120×120cm, Fixed 100×100cm, Casement 80×130cm, Sliding 180×120cm,
Bay 200×150cm).

- Click a type, then click a wall. The tool returns to Select after placing.
  You can also drag a type from the sidebar onto a wall. **D** selects the door
  tool with the last chosen door type.
- Drag a door or window along its wall to reposition it. In **Elevation** view,
  drag windows up or down to change the sill.
- **Door Properties**: Width, Height, Distance from A, Distance from B, Type,
  Hinge Side (Left / Right), Opens (Inward / Outward) and "Doorway (no door)".
  **Window Properties**: Width, Height, Sill Height, Distance from A / B, Type.
  **Distance from A** and **Distance from B** run from the middle of the door
  or window to the two ends of its wall (A is where the wall starts). With
  **Measure walls** set to **Edge to edge** they are labelled **Distance from
  A, edge to edge** and **Distance from B, edge to edge** and read as a tape
  measure does: from the edge of the door or window to the face of the nearest
  wall that meets its wall on that side — at a corner, or a partition joining
  or crossing the wall part-way along, on either face — or to the end of the
  wall where nothing meets it. A 92 cm door in a room 2.88 m wide inside reads
  1 m and 96 cm. Type a distance to put the door or window exactly that far
  from the wall face; it stays between the two walls it is between, so a
  distance that does not fit there is not taken. The blue labels shown on the
  plan while a door or window is selected give the same two numbers. Their
  dashed lines lie where a tape measure would: on a wall with a room on one
  side only, along the face that looks into the room, with the labels just
  inside the room; on a wall between two rooms, or with no room beside it,
  along the middle of the wall. A short mark across the wall shows where each
  distance ends. Other
  doors and windows are not counted as obstacles, and on a curved wall the
  distances stay as in Centerline.
- With a door selected, a small toolbar offers **Flip swing direction
  (left/right)** and **Flip opening side (inward/outward)**, plus Duplicate and
  Delete.
- If a wall is lower than its openings, the panel warns: "Some openings do not
  fit this wall. Elevation and 3D clip their preview; saved dimensions stay
  unchanged. Raise the wall or resize/reposition the openings."

## 5. Floors

- The top bar's floor list switches the **Current floor**. The **+** button
  (**Add Floor**) adds a new top floor seeded with **Exterior walls — current
  footprint**, **All walls — includes partitions** or an **Empty floor**.
  **Remove current floor** is available while there is more than one floor.
- Each floor has its own plan view: a floor is fitted to the canvas the first
  time you open it and comes back with the pan and zoom you left it with. To
  compare storeys in place, turn on **Settings → Appearance → Navigation →
  Keep the view when changing floors**: the plan then keeps its pan and zoom
  whenever the current floor changes (the floor list, **Add Floor**, **Move to
  floor**, removing a floor, Undo).
- Building on a layout you already drew:
  - For a variation of the whole plan (the shell, then the shell with doors
    and windows), **Duplicate** the project in the library and edit the copy.
  - For the next storey, **Add Floor** with **Exterior walls** or **All
    walls**. Only walls are copied, from the floor you are on; doors, windows,
    stairs, labels and room names stay on the floor where you placed them.
  - To bring more than walls, select everything (**Ctrl+A**), copy
    (**Ctrl+C**), switch floors and paste (**Ctrl+V**). Everything lands in the
    same place on the other floor: walls with their doors and windows, objects,
    stairs, columns, labels, measurements, dimensions and groups, and the name
    and floor finish of each room whose walls all came along. Pasting again
    on that floor puts the next copy 30 cm down and to the right. There is no
    one-step "duplicate floor".
  - A door or window copied without its wall goes to the wall lying over or
    under its place on the other floor. Where there is none, the editor says
    how many were left out: select a wall and paste again. So when the other
    floor already has the walls (it was added with **Exterior walls** or **All
    walls**), copy the doors, windows and objects without the walls; pasting
    the walls too would put a second set on top of the first.
- **Settings → Project → Heights** is the one place for the heights of a
  floor. Each floor is listed with three fields, in centimetres:
  - **Floor level**: "How high this floor's surface is above the ground: 0 for
    the ground floor, negative for a basement." It decides where the floor
    stands in the stacked 3D view and how far stairs climb. **Use default**
    puts it back to 300 cm per storey.
  - **Wall height**: "How high the walls of this floor are. A value entered
    here applies to all of them." The field shows the height all walls share.
    When they differ it is empty and a line says how ("The walls of this floor
    differ: 240–280 cm."). Type a height and press Enter or leave the field:
    every wall of that floor gets it at both ends, so sloped walls become
    level, in one Undo step. A floor without walls has nothing to set ("This
    floor has no walls yet."). A single wall can still be changed in its own
    properties.
  - **Slab thickness**: "How thick the floor under each room is. It reaches
    down from the floor surface." **Use default** puts it back to 5 cm.
- **Floor Below** under **Also show** in the **Element List** (**L**) shows the
  floor below as a ghost while you draw the floor above.
- In 3D, **Show All Floors Stacked** / **Active Floor Only** switches between
  the whole building and one floor.
- Every 2D export (PNG, SVG, DXF, PDF, print) covers the **active floor only**.
  Switch floors and export again for the others. JSON, project packages and
  library backups always contain all floors.

### Several buildings on one plot

A project file made by another program can hold several buildings on one plot:
a house, a garage, a shed, and the plot itself. The editor shows such a file
building by building. It cannot yet add, rename or delete a building, move
a floor to another building, or change the plot boundary or a roof; a plan
made here is one building, and nothing below appears in it.

- When the file has more than one building, a **Current building** list stands
  in the top bar just before the floor list (on a narrow screen: **Buildings**
  at the top of the **More actions** menu). The floor list then holds only the
  floors of the building you are looking at.
- The plot is in the list under its own name (**Plot** when the file gives
  none) when the file has a floor for it. A floor that names a building the
  file does not list is kept under **Other floors**. A building without any
  floor is listed but cannot be chosen.
- All buildings share one set of coordinates. In 2D the walls of the other
  buildings on the same level are drawn in grey under your plan, so you see
  how house, garage and walkway sit together. The grey walls cannot be
  selected, moved or deleted, and drawing does not snap to them. **Show whole
  plan** fits your building together with the grey ones.
- Choosing a building is a change of view, like choosing a floor: it works in
  **Look**, it is not an Undo step, and the file remembers which building you
  were looking at. Coming back to a building shows the floor you left it on.
- **Add Floor** adds the floor to the building you are looking at, above its
  top floor or below its lowest. **Remove current floor** needs a second floor
  in that building. **Floor Below**, and the levels a scan is added to with
  **Import RoomPlan**, stay inside the building too.
- **Move to floor** and **Settings → Project → Heights** list the
  floors of every building, each with its building's name ("Garage · Ground
  Floor").
- 3D shows the floor of the building you are looking at. **Show All Floors
  Stacked** draws every floor of every building, the others translucent or
  solid, so it shows the whole plot.
- **Plot boundary.** When the file gives the plot a boundary, the plan shows
  it as a thin dash-dot line under the walls, on every floor of every building
  and on the plot's own entry, and **Show whole plan** fits it too. **Plot
  boundary** under **Also show** in the **Element List** (**L**) hides it;
  **Show whole plan** then fits the buildings alone. In 3D, **Show All Floors
  Stacked** draws it as a dashed line on the ground. The line cannot be
  selected, moved or snapped to.
- **Roofs.** When the file gives a floor a roof (gable, half-hip, hip, shed,
  flat, pyramid or mansard, set by its pitch and overhang), **Show All Floors
  Stacked** draws it on top of that floor's walls: clay-coloured over the
  floor you are on, grey over the others. **Roofs**, at the bottom right of
  the 3D view, hides the roofs so that you can look into the rooms; the view
  of one floor alone never draws a roof. A roof covers the rectangle around
  its floor's walls, so an L-shaped house gets one rectangular roof. The 2D
  plan does not show roofs.
- Boundary and roofs are shown only: there are no tools to draw or change
  them, and they are saved exactly as they came.
- The 2D exports and Print Layout cover the active floor of the building you
  are looking at, without the grey walls, the plot boundary and the roofs.
  JSON and project packages contain every building, and the parts of the file
  the editor only shows or does not read (the plot boundary, roofs, links
  between buildings) come back unchanged.
- Handing the plan to the iPhone app or to OpenKitchen3D, OpenLandscape3D or
  OpenCatio3D sends floors without buildings: each floor arrives as a storey
  of its own, and floors that share a level are numbered one above the other.

## 6. Furniture and custom 3D models

### The catalog

**Objects** tab. Three views sit under the search box:

- **By type** lists everything that can be placed, under Seating, Tables, Beds,
  Nursery, Storage, Entry, Laundry, Pets, Safety & accessibility, Appliances,
  Plumbing, Lighting, Electrical, HVAC & Climate, Decor, Trees, Plants, Outdoor
  Furniture, Garden Features, Fencing, Structures, Paths & Lawns, Pool & Spa,
  Vehicles and Entourage.
- **By room** shows what goes in a Living Room, Bedroom, Nursery, Kitchen,
  Dining Room, Bathroom, Laundry, Office, Hallway & Entry, Garage, Patio & Deck,
  Garden, Yard & Driveway or Pool & Spa. An object can appear in several rooms. The
  2D-only electrical, plumbing and entourage symbols are under **By type**.
- **My items** holds your **Favorites**, your **Recent** objects (the last
  ten), **My 3D models** and **My symbols**.

In the first two views, **All** shows every heading in turn and a chip shows
just that one; the three most recent objects lead the list. The ♥ on a card
adds it to Favorites. Hovering an item shows its size (width × depth × height
in cm).

**Search furniture...** looks through all of it at once: the catalog, the
entourage symbols, your uploaded symbols and your own 3D models. It matches
the start of any word of a name, in the interface language or in English,
ignoring capitals and accents ("fogao" finds Fogão, "lamp" finds Floor Lamp),
and a heading's name finds everything under it ("kitchen"). From the search
box, **↓** moves into the results, the arrow keys move between them, **Enter**
picks one (in the box, the first result) and **Esc** clears the search.

### Placing and editing

- Click an item, then click on the canvas, or drag the item onto the canvas.
  While placing, **R** turns the preview in 15° steps. With **Wall snapping**
  on (Settings → Dimensions), "Furniture turns its back to a nearby wall; a
  dragged stair stands flush against it".
- Select an item (V) and drag to move. Drag the corner handles to resize; hold
  **Shift** to keep the proportions. **R** rotates the selection in 15° steps.
- Right-click an item: **Duplicate**, **Rotate 90°**, **Flip Horizontal**,
  **Bring to Front**, **Send to Back**, **Lock** / **Unlock** (also Ctrl+L),
  **Properties**, **Delete**.
- The **Properties** panel ("… Properties") has size fields, **Rotation
  (degrees)**, **Rotate 90° left** / **right**, **Flip H** / **Flip V**,
  **Color** (presets and a custom colour) and **Material** (Wood, Metal,
  Fabric, Leather, Glass, Plastic, Stone, Ceramic, or "Original materials").
  "Color tints the 3D model; materials adjust its finish. Reset to defaults
  restores the original appearance."
- **Wall radiators** are under **HVAC & Climate**: **Wall Radiator** and
  **Towel Radiator**. Their bottom edge sits 12 cm or 20 cm above the floor by
  default; use **Elevation** in Properties to raise or lower them, and **Wall
  snapping** to turn their backs to the wall.
- **Toggle Furniture** in the top bar (the same switch as the **Furniture**
  checkbox in the **Element List**) hides all furniture so you can work on walls.

### Selecting several things

- **Shift+click** adds or removes an item from the selection.
- Drag on empty canvas to draw a selection box around several items.
- **Ctrl+A** selects everything on the floor; **Ctrl+D** or Escape deselects.
- **Ctrl+G** groups the selection (right-click → **Group Selected**);
  **Ctrl+Shift+G** ungroups. Clicking a grouped item selects the whole group;
  Ctrl+click picks a single member.
- With two or more items selected, an alignment bar appears: **Align Left**,
  **Center Horizontal**, **Align Right**, **Align Top**, **Center Vertical**,
  **Align Bottom**, **Distribute Horizontally**, **Distribute Vertically**.
- The **arrow keys** move the selection 1 cm, or 10 cm with **Shift** (1/2 inch
  and 6 inches when the project is in feet and inches). The step is exact: grid,
  wall and object snapping do not apply. Everything you can drag moves this
  way — furniture, symbols, stairs, columns, notes, measurements, dimensions,
  guides, walls, a selected room, and several things at once. A wall takes the
  corners joined to it along, as when you drag it, and a step that would shrink
  a joined wall to nothing is refused. A door or window slides along its wall:
  on a wall that runs across the screen use **←** / **→**, on one that runs up
  the screen use **↑** / **↓**; the other two keys leave it where it is, and it
  stops a tenth of the wall's length from each end, as when dragged. Locked
  items stay put. Each press is one Undo step; holding a key repeats and is one
  step in all. The arrows keep their usual job in text fields, menus, dialogs
  and the Objects tab, and with **Ctrl**, **Cmd** or **Alt** held.
- **Ctrl+C** / **Ctrl+V** copy and paste the selection; **Delete** removes it.
  On the floor it was copied from, each paste lands 30 cm further down and to
  the right, and a door or window copied by itself goes a tenth of the way
  further along its own wall.
- To put a copied door or window on another wall, select that wall and paste
  (or right-click the wall → **Paste onto Wall**). It lands under the pointer
  when the pointer is on or near the wall, otherwise at the same relative
  position along it, and always wholly on the wall. Several doors and windows
  copied from one wall keep their distances from each other.
- **Ctrl+Shift+V** (right-click → **Paste Properties**, or **Paste Properties**
  in the Command Palette) gives the selected items the properties of the item
  you copied, in one Undo step, without pasting a copy. Properties are what the
  item is and how it looks: a window's type, width, height and sill height; a
  door's type, size, style and frame colour; a wall's thickness, heights,
  colours and textures; a column's shape, size and colour; a stair's type,
  size, risers and direction; a note's font size and colour; an object's
  colour and material, plus its size when both are the same model. Position,
  rotation, the wall a door or window is on, a door's hinge and opening side,
  lock, notes, cost and photos stay as they are. Properties only go to items
  of the same kind as the copied one.

### Stairs and columns

**Build → Add Stairs** ("Click to place stairs"), then set **Stair Properties**:
Straight, L-Shaped, U-Shaped, Spiral or Quarter turn with winders, Width,
Depth, **Risers**, **Height** and **Direction** (Up ↑ / Down ↓). **Round Column** / **Square Column** place
columns; **Column Properties** has Shape, Diameter or Side Length, and colours.

- **Height** is the stair's total rise. With **Automatic** ticked (the default)
  an Up stair reaches the floor above and a Down stair the floor below, or
  260 cm when there is no such floor; the field shows that value. Type a height
  (10–2000 cm) to set your own, and tick **Automatic** to go back. Under the
  field, "Riser height" is the height divided by the number of risers. A stair
  with its own height stays on its floor at one end (the foot of an Up stair,
  the head of a Down stair), so in 3D it can stop short of the next floor or
  pass it.
- **Riser height hint.** When the riser height is below 14 cm ("Low steps")
  or above 21 cm ("Steep steps"), a line under it says so and gives the usual
  range, and a button offers the number of risers that brings a riser nearest
  to 18 cm, for example "Use 17 risers (17.6 cm each)". One click sets Risers;
  one Undo takes it back. It is a hint, not a rule: the stair is drawn and
  saved as you set it.
- **Flip stair**, in Stair Properties and on the small toolbar over a selected
  stair, mirrors an L-Shaped or quarter-turn stair so it turns the other way. It also moves a
  U-Shaped stair's return flight to the other side and makes a Spiral wind the
  other way. Straight stairs have nothing to flip.
- **Flush to walls.** A stair dragged to within 12 cm of a wall face, on
  either side of the wall, stands flush against it; so it does against the
  side of a column or a piece of furniture, and near a corner it slides into
  it, flush with both walls. The stair keeps its rotation: an edge of its
  outline is brought onto the surface, which must run parallel to it. The
  surface is marked with a dashed blue line while you drag. Hold **Alt** to
  move the stair freely, off the snap grid as well. It follows the same
  setting as furniture (**Settings → Dimensions → Wall snapping**); curved
  walls are left out, and so are rugs, things on a wall or the ceiling, and
  anything on a hidden layer. On a touch screen there is no Alt key: to place
  a stair near a wall with a small gap, switch **Wall snapping** off in
  Settings.
- **Several buildings.** In a project with more than one building, a stair
  belongs to the building its floor is in: "the floor above" is that
  building's, and the stair opens only that building's floors, never a floor
  of another building on the same level.
- **Handles.** A selected stair has the round rotation handle furniture has,
  above its top edge: drag it to turn the stair round its position (hold
  **Shift** for 15° steps; the angle shows while you drag). A Straight stair
  also has square handles on its corners and edges: drag one to change Width
  or Depth while the opposite edge or corner stays where it is (**Shift** on a
  corner keeps the proportions). One drag is one Undo step. The other types
  are sized with Width and Depth in Stair Properties. In Look there are no
  handles.
- **Quarter turn with winders** is a straight run, steps that turn 90° in the
  corner without a landing, and a second straight run at a right angle.
  **Winders** sets how many steps turn the corner (2 to 6, normally 3); the
  other risers are shared between the two runs. Width is the width of the
  flight; Depth is the two runs and the corner together, so each run is half
  of Depth less Width. The winders narrow towards a post in the inner corner
  and keep a short tread there. The plan draws the treads, the winder lines
  and a walking line with an arrow; 3D, PNG, SVG, PDF, DXF and print show the
  same stair. **Flip stair** turns it the other way.
- **Opening in the floor** (ticked by default). A stair that reaches another
  floor opens that floor over itself: in 3D the slab of the floor it reaches
  and the ceiling below are cut to the stair's outline, and the stair shows in
  the opening. On the plan of the floor above, the opening is a dashed outline
  with a cross and the stair below showing through; the part of a room it takes
  is not counted in the room's area, in the label, the status line, Area
  Summary, the exports and the numbers an assistant reads. Untick it for a
  loft ladder under a hatch: the floor stays closed. Under the tick box the
  panel says what the stair does. Nothing is cut for a stair whose own height
  stops short of the next floor. Nothing is cut either for a short run whose
  risers would be taller than 30 cm (three steps to a porch, with Automatic
  height, are not a stair to the next floor): add risers, or give it its own
  height. An opening is shown only where there is floor over the stair: not
  under a room that is already **Open to floor below**, and not where the
  floor above has no room. Stairs on top of each other share one opening per
  floor. An Up stair and the Down stair drawn for it on the floor above count
  as one stair when more than half of one lies over the other, however
  roughly they line up: the opening then follows the upper floor's own stair.
  A Down stair opens the floor it starts on, and the floor it lands on shows
  it as an Up stair, drawn lighter, unless that floor has its own stair
  there; select and change it on the floor it belongs to.
- A stair that came from an iPhone scan is a furniture item ("Imported
  stairs"), not a building stair: set its size with Width, Depth and Height in
  its properties.

### Entourage (2D symbols)

In the Objects tab, **By type → Entourage** holds flat symbols for plans:
People, Vehicles, Planting and Outdoor. Click one, then click the canvas to
place it ("Shift-click to stamp several"). **+ Upload symbol (PNG, JPEG,
WebP)** adds your own image (up to 2 MB); it appears under **Custom** there
and under **My items → My symbols**. Symbols have Rotation, Opacity and a
lock; they show in 2D and in 2D exports.

### My 3D models (your own GLB files)

In the Objects tab, **My items → My 3D models → Import GLB model** ("Static
GLB files up to 16 MiB. Files stay in this project."):

1. Choose a `.glb` file. A preview shows its size as "Width … × depth … ×
   height … cm" (glTF metres become centimetres).
2. Enter a **Model name** and optionally **Attribution**, **License** and a
   **Source URL**, then **Add to project**.
3. Use **Place at view center** on the saved model to put a copy on the current
   floor; move and resize it like any furniture. Save the project to keep it.
   Searching for the model's name in the Objects tab offers the same action.
4. **Remove model** deletes the definition once no placed copies remain
   ("Remove this model’s placed furniture before removing its definition.").

Only static glTF 2.0 binaries with embedded textures are accepted (no external
files, animations, skins or cameras); a project can hold up to 64 models. The
model bytes are stored inside the project, so they travel with JSON, library
backups and project packages. See
[Local custom furniture models](local-custom-models.md) for the full limits.

### Item details and photos

Below the properties of a wall, room, door, window or furniture item, **Item
details** stores **Item notes**, **Item cost**, **Construction material**,
**Room ceiling height** and **Item photos** (**Add photo**: "JPG
or PNG, up to 8 MiB and 24 megapixels. Large photos become resized copies up to
1600 pixels. No uploads."). These travel in project packages to the iPhone app
and to assistant shares. **Retained attachments** lists files kept from an
imported package; **Delete file…** removes one from future exports.

## 7. Dimensions and annotations

### Automatic dimensions

**Settings → Dimensions** turns automatic wall dimensions on or off
(**Dimensions**), and separately **External Dimensions**, **Internal
Dimensions**, **Extension Lines**, **Object Distance** (distances from
furniture to walls) and the **Line Color** (white or dark). **Measure walls**
chooses **Centerline** or **Edge to edge** ("Edge to edge shows the clear span
between adjoining wall faces"); the PNG, SVG, DXF and PDF exports print wall
lengths the same way, and a curved wall always shows its centreline length.
The clear span leaves out half the thickness of each wall that meets the wall
at a corner, at either end: a 4 m wall between two 15 cm walls reads 3.85 m.
Room areas follow the same setting: with **Edge to edge** a room's area is the
floor between its wall faces, so four 2 m walls enclose 4 m²; with
**Centerline** it is measured to the middle of the walls. The area appears on
the room label, in the room's properties, the area summary, the 3D label and
the exports.
A wall's **Length** in Wall Properties, the label while drawing it, a typed
length and the wall's elevation all state the same number as its dimension
line. A wall that ends against the middle of another wall (a T-junction) is
still measured to that wall's centre line, and the **Wall Length** total in
the area summary stays a centreline total. Walls are always drawn centred on
the line you click.
Under **Also show** in the **Element List** (**L**), **Automatic dimensions** is the same
switch as **Settings → Dimensions → Dimensions**, and **Room Labels** hides room
names and areas until you turn it back on. The exports follow these switches:
with automatic dimensions or **External Dimensions** off, the PNG, SVG, DXF
and PDF exports leave the wall lengths out (see
[section 11](#what-the-2d-exports-show)).

### Dimension tool (N)

**Build → Dimension** ("Add dimension annotations (N)"). Click two points; a
box asks for a **Dimension label (optional)** — "Leave empty for measured
distance" — and Enter confirms. Dimensions appear in exports.

### Measure tool (M)

**Build → Measure** ("Measure distances (M)"). Click two points to leave a
measurement line with its distance. Select and press Delete to remove it.

### Text labels (T)

**Build → Text Label** ("Add text annotations (T)"). Click where the note goes,
type, and press Enter (Escape cancels). Double-click a note to edit it; the
**Text Annotation** panel sets **Text** and **Font Size**.

### North arrow

A project has one north direction, for all of its floors. Until you set it,
nothing is drawn and nothing changes.

- **Settings → Project → North arrow**: tick **Show north arrow on the plan**
  and type the **North direction (°)**: degrees clockwise from the top of the
  plan, so 0 means north is up, 90 means north is to the right and 180 means
  north is down. The two round-arrow buttons turn it 15° at a time.
- The arrow (a circle with a pointer and an "N") appears beside the top right
  corner of the plan on every floor. Click it with the Select tool to select
  it: **Properties** then shows the same controls. Drag it to place it
  somewhere else (the place is then the same on every floor), and drag its
  round handle to turn it: north follows the pointer in whole degrees, and in
  15° steps while **Shift** is held. **Return to automatic position** puts it
  back beside the plan.
- **Delete** on the selected arrow, or clearing the tick box, hides the arrow
  and keeps the direction. **Remove north direction** forgets it.
- The arrow belongs to the **Text notes** layer: hiding that layer hides it on
  screen, in Print Layout and in the PNG, SVG, PDF and DXF exports (in DXF it
  is on its own `NORTH` layer). It is 60 cm across on the plan, so it prints
  6 mm wide at 1:100 and 12 mm at 1:50.
- Every change is one Undo step. North is saved with the project, in its JSON
  file and in the project package; the iPhone app and the other planners do
  not read it. The 3D view's sun does not follow it yet.

### Guides, rulers, grid and map

- **Rulers** (bottom right) shows rulers; double-click a ruler to add a
  horizontal or vertical guide. Guides can be dragged and deleted.
- **Grid** (**G**) shows the grid. Snapping is set in the top bar only:
  **Snap to Grid** turns it on or off, and the step beside it (**S**) switches
  between the 25 cm grid and 10 cm and shows the step in use (9.8" or 3.9" in
  feet and inches). While snapping is off the step reads **Off**, and **S**
  still picks the step used once snapping is back on.
- **Map** shows a mini-map of the whole floor for large plans.
- Zoom with the mouse wheel or pinch; **F** (**Show whole plan**) fits the
  whole plan, **Shift+F** (**Show selection**) fits the selection. Pan with **Space+drag**, the middle mouse button, **Pan
  mode (H)**, or Shift+drag on empty canvas.
- While **Pan mode** is on, a click on the plan only moves the view. Choosing
  anything to draw or place (a tool, a door or window type, stairs, a column,
  an object or symbol, **Fit to Plan**, a wall for the elevation view) switches
  it off, so the next click does what you chose. Switching Pan mode on while
  something is picked only pauses it: the **Select mode** button in the top bar
  takes it up again.

### Element List

**L** (or **Element List** in the top bar, or in the **More** menu on a narrow
window) opens the **Element List**, the one list of what is on the floor. It
replaces the separate **Layers** popover that used to be at the bottom right.

- **Groups.** Walls, Doors, Windows, Furniture, Stairs, Columns, Guides,
  Measurements, Annotations (the Dimension tool's lines) and Text notes, each
  with its number of elements; Entourage when the floor has symbols; and
  Rooms. The list opens with every group folded. Click a group's name to
  unfold it; the button with two arrows at the top unfolds or folds them all.
  What you unfolded stays unfolded while the editor is open, also after you
  close the list with **✕** or **L**.
- **Show and hide.** The checkbox in front of a group shows or hides that
  kind of element on the plan. A hidden group is struck through and marked
  "hidden", and it is also left out of Print Layout and the 2D exports (see
  [section 11](#what-the-2d-exports-show)). **Toggle Furniture** in the top
  bar and **Show Furniture** in the More menu are the same switch as the
  Furniture checkbox.
- **Also show**, at the bottom of the list, has what is not a group of
  elements: **Room Labels** (room names and areas), **Automatic dimensions**
  (the same switch as **Settings → Dimensions → Dimensions**) and **Floor
  Below**. A project file that gives the plot a boundary adds **Plot
  boundary** (see [Several buildings on one plot](#several-buildings-on-one-plot)).
- **Names say what and where.** With rooms on the plan, a door reads "Door,
  Kitchen – Hall" (the rooms on its two sides) or "Door, Kitchen – outside", a
  window "Window, Bedroom", furniture "Sofa, Living room", a wall between two
  rooms "Wall, Kitchen – Hall" and a wall of one room "Wall, Kitchen, 3.2 m".
  Elements that would read the same are numbered ("Armchair 1, Kitchen").
  An element that is in no room keeps its plain name ("Wall 3", "Sofa").
  Rename a room and the names follow. Screen readers hear the same name when
  an element is selected in 2D.
- **Selecting.** Clicking an entry selects it on the canvas — useful for
  small or overlapping items. Selecting an entry of a hidden group shows the
  group again. The group that holds the selected element is underlined.

Show and hide is a setting of the view, not of the plan: it is not saved with
the project, and reopening the editor shows everything again.

## 8. 3D view and walkthrough

Press **Tab** or click **3D** in the top bar ("Loading 3D viewer…" appears the
first time while the viewer downloads). Drag to orbit, scroll or pinch to zoom,
right-drag (two fingers on touch) to pan, double-click a point to orbit around
it. **Settings → Appearance → Navigation → Swap the mouse buttons in 3D** makes
a left-drag pan and a right-drag orbit instead. Switching floors in 3D rebuilds the scene for that floor and fits the view
to it; with **Keep the view when changing floors** (Settings → Appearance →
Navigation) the camera stays where it is instead and, with all floors stacked,
rises or falls by the difference in floor level, so you look at the same
spot one storey up or down.

The toolbar at the top right has:

- **Show All Floors Stacked** / **Active Floor Only**
- **Top-Down View**
- **Make Walls Transparent** / **Show Solid Walls**
- **Edit Mode** — "click to select walls & change materials". Click a wall and
  the **Wall Properties** panel opens with the **Interior** / **Exterior**
  colour and **Texture**. The banner reads "Click walls to paint materials •
  ESC to close picker or exit". In Edit Mode, **Place Furniture** opens a
  **Furniture** picker; pick an item and "Click floor to place … • ESC to
  cancel".
- **Place Interior Camera** — "click floor to position, click again to aim".
  The **Interior Camera** panel shows a preview ("Drag to look around"),
  arrow buttons to move, **FOV**, **Height**, **X-ray walls (see through)**,
  **Capture 1920×1080** (downloads `<project>-interior-photo.png`) and
  **Reposition**. **AI Render** generates a photorealistic image through your
  own Gemini or OpenAI key from **Settings → AI** ("The camera image goes
  directly to this provider. Provider charges may apply."); **Download
  Render** saves `<project>-ai-render.png`.
- **Save 3D Screenshot** — downloads `floorplan-3d.png` at the current window
  size.
- **Enter Walkthrough Mode** — first-person view starting inside a room.
  "WASD to look • Arrows to move • Mouse to look • Shift to sprint • ESC to
  exit". The **Walkthrough Controls** panel sets **Eye Height**, **Walk Speed**
  and **Sprint Speed**. If the browser refuses mouse capture you will see
  "Mouse look is unavailable in this browser. Use WASD to look and arrow keys
  to move."
- **Saved views** — the bookmark button; see below.

### Saved views

A saved view is a named spot in the 3D view that you can return to with one
click: "Kitchen from the door", "Whole house from the garden". Saved views
belong to the plan. They are saved with it, travel in its JSON file and its
project package, and can be undone like any other edit.

- **Save one.** Go where you want to be, in the outside view or in Walkthrough
  Mode. Click **Saved views** (the bookmark at the right end of the 3D
  toolbar), type a name and click **Save view** or press Enter. Without a name
  the view is called "View 1", "View 2" and so on.
- **While walking with the mouse captured** you cannot click anything. Press
  **V** (or use **Save this view (V)** in the Walkthrough Controls): the mouse
  is given back, the walkthrough stays where it is and the list opens with the
  name field ready. Click in the picture afterwards to look around again.
- **Show one.** Click its name in the list. The editor switches to the view's
  floor, to the outside view or the walkthrough as it was saved, and puts the
  camera exactly where it was. The change is immediate, with no flight in
  between. The list stays open, so you can click through several views in a
  row. A walking view opened this way does not take the mouse: use the keys, or
  click in the picture to look around with the mouse.
- **What a view remembers:** where the camera is and where it looks, its
  floor, outside view or walkthrough (with the eye height), and three settings
  of the toolbar: all floors stacked or one floor, how the other floors are
  drawn, and see-through walls. It does not remember the lighting, the walk
  speed or the Interior Camera.
  Showing a walking view borrows your **Eye Height**: when you leave the
  walkthrough or start a new one, your own setting is back.
- **Rename** (pencil), **Update to the current view** (round arrow: the view
  keeps its name and takes the camera, floor and settings as they are now) and
  **Delete** (bin) are beside each view. Each is one Undo step.
- Under each name the list says which floor the view is on and whether it is a
  **Walkthrough** or an **Overview** (the outside view).
- Deleting a floor deletes its saved views with it; Undo brings back both.
- In **Look** the list shows views but cannot save, rename, update or delete
  them.
- Keyboard: Tab to the bookmark and press Enter; Tab through the list; Enter
  shows a view; Escape closes the list. While renaming, Enter keeps the name
  and Escape leaves it as it was.
- A plan holds up to 100 saved views. The iPhone app and the other planners
  do not read them, and they are not drawn on the 2D plan.

**Lighting Controls** (bottom left) has **Time of Day** presets (morning, noon,
evening, night), **Sun Position**, **Sun Elevation** and **Ambient Light**.
**Export Blender Scene** downloads `openplan3d-render-scene.json` for the
separate local render lab described in [render-lab.md](render-lab.md); it is
not needed for normal use.

Room floors come from **Floor Material** in 2D Room Properties; wall colours
and textures from Wall Properties. The 3D view needs WebGL; if the browser
cannot start it, the view says "The 3D view needs WebGL, which this browser
could not start. …" instead. Check that hardware acceleration is enabled in
the browser and that no extension blocks WebGL; the 2D plan keeps working.

## 9. Settings

The **Settings** dialog (the gear with the word **Settings** in the top bar,
or Settings in the More menu) has five tabs; **AI** is hidden while the editor
is embedded. Every setting has one line under it that says what it is for.

- **Project**: **Project Name** ("The name of this plan in your project list,
  on printed sheets and in exported file names."), **Description** ("A note
  about this plan. It is saved with the project and printed on the PDF under
  the name."), **Heights** (floor level, wall height and slab thickness of
  each floor; see [section 5](#5-floors)) and **North arrow** (see
  [section 7](#north-arrow)). These are saved with the project.
- **Dimensions**: **Wall snapping** ("Furniture turns its back to a nearby
  wall; a dragged stair stands flush against it."); **Metrics unit** — **m,
  cm** or **ft, inch**; **Measure walls** — **Centerline** or **Edge to edge**
  ("Whether a wall's length runs to the middle of the walls it meets
  (Centerline) or only to their faces (Edge to edge)."); the switches
  **Dimensions** (all measurements on the plan), **External Dimensions** ("The
  length of each wall, on a line beside it."), **Internal Dimensions** ("The
  width and depth of each room, under its name."), **Extension Lines** ("The
  thin lines from the ends of a wall to its dimension line.") and **Object
  Distance** ("The distances from the selected object to the walls and objects
  around it."); **Line Color**. These settings are
  stored in the browser, not in the project, so they apply to every project
  you open in this browser and are not included in JSON files. **Measure
  walls** also decides the wall lengths printed by the PNG, SVG, DXF and PDF
  exports, and with **Dimensions** or **External Dimensions** off those exports
  leave the wall lengths out (see [section 11](#what-the-2d-exports-show)).
- **Appearance**: **Language** (English, Português, Deutsch, Français,
  Español, 日本語, 한국어, 简体中文) and **Theme** (Light, Dark, System). The
  language is remembered in this browser. Names the editor makes up are written
  in the language shown at that moment: a new plan ("Untitled Project",
  "Unbenanntes Projekt"), a plan started from a template and its floor, a new
  floor ("Ground Floor", "Erdgeschoss", "1階"), a room named by choosing its
  **Room Type** ("Kitchen", "Küche"), a copy ("Plan (Copy)", "Plan (Kopie)")
  and the floors and typed rooms of a scan that carries no names. Changing the
  language later renames nothing that is stored: floors, plans and rooms you
  named or changed keep their names, also after a reload and in files you
  export. A room nobody has named or changed is not stored; its label
  ("Room 1", "Raum 1") follows the language until you rename the room or change
  one of its properties. A file that has no floor names opens with the English
  ones in every language. The small stack and number beside the floor switcher
  is the number of floors (its tooltip spells it out). **System** follows your device and is the default. The dark
  theme covers the whole editor, including the plan canvas, rulers, mini-map
  and elevation view: walls, symbols and labels are drawn light on a dark
  background. Colours you chose are not changed in the project; one that would
  be hard to see on the dark canvas (the default near-black of dimension lines
  and text notes, for example) is shown lighter in the same hue. Exports, the
  print sheet and library thumbnails look the same in either theme, and the 3D
  view keeps its own sky (**Lighting Controls → Time of Day → night** gives a
  dark scene). The Command Palette (Ctrl+K) also has **Theme: Light**,
  **Theme: Dark** and **Theme: System**. Under **Navigation**, **Swap the mouse buttons in 3D** ("Drag with the left button to pan and with the right button to orbit.") and **Keep the view when changing floors** ("The plan keeps its pan and zoom. The 3D view keeps its position and direction and follows the height of the floor."). Both are off by default and stored in the browser, not in the project.
- **AI**: **Gemini API Key** ("Required for AI-powered photorealistic
  rendering. Your key is stored locally in your browser only - never sent to
  our servers.") and optional **OpenAI API Key** / provider settings. Only
  needed for AI Render in the 3D interior camera.
- **MCP**: the local MCP server for AI agents: the live endpoint, copyable
  configurations for Claude Code, JSON, stdio and curl, a **Test** button, the
  available tools and their recent activity. The bridge runs in development or
  LAN mode (<code>npm run dev</code> or <code>OPENPLAN3D_AGENT_BRIDGE=1</code>).

Changing the unit converts the display everywhere (lengths, areas, the wall
length field, exports). Imperial lengths are shown in feet and inches; the
wall **Length** field accepts values such as `5'6"`, `12"` or `2.5 m`.

## 10. Saving and the project library

### Autosave

Every change is saved to the browser about one second after you stop editing.
The grey text at the right end of the top bar shows **Unsaved •**,
**Saving…**, then **Saved ✓** with the time of the save; hovering it shows
"Last saved: …". You do not need to press anything. **Save** (or **Ctrl+S**)
saves at once and also keeps a version in **Version History**; the button is
plain while autosave works and takes a warning colour, with **Not saved** at
the right end and a message under the bar, when a save failed. The
editor also saves when you switch tabs, go back to **Projects** or close the
window.

### Where projects live, and what happens if browser storage is cleared

Projects, thumbnails and version history are stored in this browser's site
storage (IndexedDB) for app.openplan3d.com. Nothing is sent to a server, which
also means:

- Another browser, another device, a private window, or a different browser
  profile does not see your projects. Only <https://app.openplan3d.com>
  opens this library; another address has a library of its own.
- Clearing site data, cookies or "browsing data" for app.openplan3d.com
  deletes every project and its history. Private/incognito windows discard
  storage when closed. Browsers may also evict site storage when the disk is
  nearly full (see "Persistent storage" below).
- A browser set to delete site data when it closes deletes the library every
  time it quits, including the restart that installs a browser update, even
  though the restored tab looks as if it was never closed. In Firefox that is
  **Settings → Privacy & Security → Cookies and Site Data → Delete cookies
  and site data when Firefox is closed**, or **History** set to **Never
  remember history**. Turn it off, or allow app.openplan3d.com as an
  exception.
- To keep your work safe, download a **library backup** regularly (below) or
  **Download JSON** for individual projects, and keep those files somewhere
  you control.

### Persistent storage

Browsers keep site data either as best-effort storage, which they may delete
on their own to free space (Safari can also delete the data of sites you have
not used for a while), or as persistent storage, which only you can delete.
The first time you save work in a browser (creating, saving, copying,
restoring or importing a project), OpenPlan3D asks once to keep the library
in persistent storage. Opening a page never asks, and saving never waits for
the answer.

- Firefox asks whether to allow app.openplan3d.com to store data in
  persistent storage: choose **Allow**. To change it later, open Page Info
  (padlock in the address bar → **More information**) → **Permissions** →
  **Store Data in Persistent Storage**.
- Chrome, Edge and Safari decide without asking, based on how you use the
  site (in Chrome, bookmarking it helps).

Persistent storage only stops automatic cleanup. Clearing site data, a
"delete on close" setting, a private window or another browser profile still
removes or hides the library, so backups stay the copy you control. While the
browser has not agreed to keep the library, the library page says so and
recommends **Download library backup** (see
[section 1](#the-project-library)).

### Version History

**Version History** (clock icon in the top bar) keeps up to 10 snapshots per
project: one at "Session start", an "Auto-save" every 5 minutes while the plan
has changed since the last snapshot ("Versions are saved automatically every 5
minutes."), a "Manual save" when you press Ctrl+S, and a "Before restore" copy
of the version you are replacing whenever you restore one. **Restore** loads a
snapshot ("Restore this version? The current version is kept in Version
History."), and **Clear all versions** deletes them. Both are switched off in
**Look** (see [Look and Edit](#look-and-edit)). If the history cannot be read, the dialog
offers **Download version backup** (`openplan3d-version-history-backup.json`).

Version history is separate from **Undo** / **Redo** (Ctrl+Z / Ctrl+Y), which
keeps up to 50 steps for the current session; the **Undo History** panel (the
small arrow beside **Undo**) lists them by name ("Added wall", "Moved furniture", …).

### Library backups

On the library page, **Download library backup** saves
`openplan3d-library-backup.json` with every project, its version history,
previews and any recovery data. **Restore library backup** ("Add restored
copies to this browser. Your existing projects stay available.") reads such a
file, lists what it contains ("New copy · 3 saved versions"), and **Restore as
copies** adds them without overwriting anything. At most the latest 10 valid
versions per project are restored; damaged entries are kept as recovery data
and included in future backups.

**Restore library backup** also takes a single project saved with **Download
JSON** (or **Download JSON backup** in the red save bar), for example
`Our house.json` or a second download named `Our house(1).json`. That is the
quickest way back if browser storage was cleared: choose the file, check that
the preview lists the project, and choose **Restore as copies**; it comes back
as "Our house (Restored copy)".

### Save problems

If a save fails, a red bar reads "Changes are not saved." followed by the
reason, with **Retry save** and **Download JSON backup**. When the project was
changed in another tab ("This project changed or was deleted in another tab.
Save your version as a copy or download a JSON backup to keep both versions.")
use **Save as copy**. See [Troubleshooting](#16-troubleshooting) for the
storage messages.

When a new release is deployed you may see "An app update is ready. Reload to
use the latest version. Your project will be saved first." — choose **Save and
reload**.

### The editor inside another site

Someone who runs their own copy of OpenPlan3D can show the editor inside
another site of theirs (app.openplan3d.com cannot be used this way). The plan
then comes from that site and goes back to it:

- The editor opens with "Waiting for the plan…" until the site hands one in.
- Your changes are saved in the browser and sent to the site after each save.
  **Done** hands the plan back; the site decides what happens next.
- There is no project library, no **Projects** link, and nothing that opens
  another project or sends the plan elsewhere (New Project, Import JSON, Import
  project package, Share with Assistant, AI images, Open in another planner).
  Drawing, 3D, Version History, Settings, Print and the downloads work as
  usual.
- If the site named the plan, the name cannot be changed in the editor.
- When the site sends a plan that differs from what this browser last saved,
  the site's plan is shown and yours is kept in **Version History** as "Before
  load from host".
- Language, theme and other settings you change there last until the page is
  closed.

For people who run such a copy: [embed mode](embedding-v1.md).

## 11. Exporting and downloads

### The File menu

The **File** button in the top bar opens one menu in four parts: **Open**
(**New Project**, **Import JSON**, **Import project package**), **Back up**
(**Download JSON**, **Download project package**), **Print and export**, and
the other planners and **Share with Assistant…**. Its downloads are:

| Menu item | File you get | What it contains |
| --- | --- | --- |
| **Print Layout** (Ctrl+P) | `<project>-1-50.pdf` (or `-Fit to page.pdf`), or the browser print dialog | Active floor to a true scale on Letter or A4, with a room schedule page |
| **Export 2D as PNG** | `<project>.png` | Active floor as an image of what the 2D plan shows: room fills and labels, walls and their lengths, openings, furniture symbols, stairs, columns, measurements, dimensions and notes, with "<project> — <floor>" as a title; up to 2× resolution, at most 4096 px per side |
| **Export 3D as PNG** | `<project>-3d.png` | The 3D view of the active floor (the editor switches to 3D, renders, downloads, and returns to 2D) |
| **Export as SVG** | `<project>.svg` | Vector drawing of the active floor; 1 unit = 1 cm; opens in Inkscape, Illustrator, browsers |
| **Export as DXF** | `<project>.dxf` | CAD drawing of the active floor in centimetres with layers WALLS, DOORS, WINDOWS, FURNITURE, DIMENSIONS, ROOMS, STAIRS, COLUMNS |
| **Export as DWG** | `<project>.dxf` | There is no DWG writer. The editor downloads the DXF and shows the notice "DWG saved as DXF — DWG is a proprietary format, so a DXF file was downloaded instead. AutoCAD, SketchUp and FreeCAD open DXF directly." |
| **Export as PDF** | `<project>.pdf` | A4 landscape sheet of the active floor with a title block, **Room Schedule** pages and, if the 3D view is open, a **3D Perspective View** page; the sheet's labels follow the interface language |
| **Download JSON** | `<project>.openplan.json` | The complete project: all floors, rooms, furniture, notes, settings stored in the project, background images and custom models. This is the file to keep as a backup and to reopen with **Import JSON** |
| **Download project package** | `openplan3d-project.zip` | "For iPhone and web. Includes retained original data and attachments, even when they are not shown here." See below |
| **Share with Assistant…** | nothing downloaded | Uploads a copy for seven days and gives you a code and secret (section 14) |
| **Other planners** → **Open in OpenLandscape3D**, **Open in OpenKitchen3D**, **Open in OpenCatio3D** | nothing downloaded; a new tab | Opens that planner with the whole plan in the link (see "Opening a plan in another planner" below) |
| **Download interchange JSON** | `<Project-Name>-openplan3d.json` | "For OpenKitchen3D, OpenLandscape3D, OpenCatio3D and the iPhone app. Opening another planner puts the whole file in the link; nothing is uploaded. The file carries the plan's geometry only; the project package keeps the full plan." Walls, doors, windows, furniture and room labels in metres, plus anything one of those planners stored in the file |
| **Import JSON** | — | Opens a `.json` or RoomPlan `.zip` as a new project (section 12) |
| **Import project package** | — | Opens the same **Import project package** dialog as the library page (section 12); after **Import as copy** the editor switches to the imported copy |
| **New Project** | — | Saves the current plan and opens an empty one |

`<project>` is the project name; an unnamed project exports as `floorplan`.
Browsers add " (1)", " (2)" and so on when a file with the same name already
exists in the Downloads folder.

If the active floor is empty, the 2D PNG, SVG, DXF, DWG and PDF exports do
nothing except show "Add walls, furniture, stairs, columns, entourage, notes or
measurements to the active floor before exporting a PNG" (or "… an SVG", "… a
DXF", "… a DWG", "… a PDF"). If everything on it is on a hidden layer, they
say "Everything on the active floor is on a hidden layer. …" instead (see
[What the 2D exports show](#what-the-2d-exports-show)).

DXF and DWG files hold CAD linework only, so they leave out uploaded entourage
symbols and entourage at 0% opacity, which the SVG, PNG and PDF exports
include. When those are all the active floor holds, Export as DXF and Export as
DWG download nothing and say "A DXF can't include uploaded entourage symbols or
entourage at 0% opacity, and the active floor has nothing else to export.
Export as SVG, PNG or PDF instead." (or "A DWG …").

### Printing to scale (Print Layout)

**File → Print Layout** (or Ctrl+P) opens **Print Preview**:

- **Page:** Letter or A4. **Orientation:** Landscape or Portrait.
- **Scale:** **Fit to page**, 1:25, 1:50, 1:100 or 1:200. If the plan does not
  fit you will read "The plan does not fit at this scale. Choose a smaller
  scale, another orientation, or Fit to page." Room labels, notes and the
  captions of stairs, measurements and dimensions count as part of the plan,
  so **Fit to page** keeps them whole on the sheet. Lettering keeps a minimum
  size on paper, so at small scales it takes up more of the plan.
- **Download PDF** saves `<project>-1-50.pdf` (the scale is part of the name);
  **Print** opens the browser's print dialog for the same page.
- The sheet shows the project name and "Scale: 1:50"; the PDF also includes
  the **Room Schedule**. As the dialog says: "Print at 100% / Actual size on
  the selected paper size." In the print dialog, turn off "Fit to page" /
  "Scale to fit" and choose the same paper size, otherwise the printed scale
  is wrong.

### Export as PDF

**Export as PDF** is the presentation sheet: A4 landscape, a double border, a
title block with the project name, floor name, description, date, units,
"openplan3d.com" and "Created with OpenPlan3D", then **Room Schedule** pages
(#, Room Name, Type, Area, Floor Texture) and a **3D Perspective View** page
captured from the 3D view. These labels and the date follow the interface
language (Portuguese: "Tabela de ambientes", "Vista 3D em perspectiva"). Text
in a script the PDF's built-in font does not have (Japanese, Chinese, Korean,
Greek, Cyrillic and others, in labels or in your own names) is drawn with your
device's fonts and placed as an image: it prints correctly but cannot be
selected or searched in the PDF. The 3D
page is only possible while the 3D view is open: switch to **3D**, wait for
it to render, then choose **File → Export as PDF**. Exporting from 2D gives
"PDF exported without the 3D view — The floor plan was exported. Reopen the 3D
view and try again to include it." It is not printed to a fixed scale; use
**Print Layout** for that.

### What the 2D exports show

Print Layout, **Export 2D as PNG**, **Export as SVG**, **Export as DXF** /
**DWG** and **Export as PDF** draw the active floor the way the 2D plan shows
it. Hide what you do not want on paper before exporting — for example, turn
off automatic dimensions for an outline of the shell without estimated
lengths. Everything that shows by default is exported by default.

| On screen | Left out of the exports while it is off |
| --- | --- |
| **Settings → Dimensions → Dimensions**, or **Automatic dimensions** under **Also show** in the **Element List** (**L**) (the same switch) | Automatic wall lengths, and the room width × depth that Print Layout prints with **Internal Dimensions** on |
| **Settings → Dimensions → External Dimensions** | Automatic wall lengths |
| **Settings → Dimensions → Internal Dimensions** (off by default) | Room width × depth, which only Print Layout prints |
| The checkbox of a group in the **Element List** (**L**): Walls, Doors, Windows, Furniture, Entourage, Stairs, Columns, Measurements, Annotations (the Dimension tool's lines), Text notes | That group; the north arrow goes with Text notes. Hidden walls take their lengths with them, but rooms stay filled because they are traced from the walls |
| **Room Labels** under **Also show** in the **Element List** (**L**) | Room names and areas |
| **Toggle Furniture** in the top bar or **Show Furniture** in the **More** menu | Furniture (the same switch as the Furniture group) |

The grid, guides, rulers, mini-map, selection handles, the distances shown
while a door, window or furniture item is selected, and the Floor Below ghost
are never exported; **Extension Lines**, **Object Distance** and **Line Color**
only change the screen. The PDF's Room Schedule and summary always cover the
whole floor. If every item on the active floor is hidden, the export says
"Everything on the active floor is on a hidden layer. Exports show only what
the 2D plan shows: turn the layers back on in the Element List and export again."
instead of saving an empty file, and Print Preview says "Everything on this
floor is on a hidden layer. Turn its layers back on in the Element List to print it."
**Export 3D as PNG** shows the 3D view, which has no labels, notes or
dimensions. JSON files, project packages and interchange files always contain
everything.

### 3D images

- **File → Export 3D as PNG** gives `<project>-3d.png` from the main view.
- In 3D, **Save 3D Screenshot** gives `floorplan-3d.png`; the **Interior
  Camera**'s **Capture 1920×1080** gives `<project>-interior-photo.png`.
- If the capture fails ("The 3D view could not be captured. Reopen the 3D
  view and try again."), open 3D, let it render completely, and export again.

### JSON, project package or library backup?

- **Download JSON** — one project, everything the web editor knows, as plain
  text. Best for backups and for moving a project to another browser or
  computer: open it with **Import JSON** in the editor, **Import a Plan** on
  the Welcome screen, or **Restore library backup** on the library page. Does
  not include version history.
- **Download project package** — one project as a ZIP for exchange with the
  OpenPlan3D iPhone app or another browser. It carries the plan, photos,
  custom models and any original iPhone data that was retained from an import,
  even when the web editor does not display it. Import it with **Import
  project package** on the library page or in the editor's File menu. The
  format is described in
  [project-package-v1.md](project-package-v1.md).
- **Download library backup** — every project in this browser plus version
  history and previews, restored with **Restore library backup** (choosing it
  in **Import JSON** or **Import a Plan** opens the same dialog).

Do not re-zip or edit a package with another tool; only packages written by
OpenPlan3D are accepted ("Unsupported ZIP layout. Export a new project package
from OpenPlan3D.").

### Opening a plan in another planner

OpenLandscape3D (<https://openlandscape3d.com>), OpenKitchen3D
(<https://openkitchen3d.com>) and OpenCatio3D (<https://opencatio3d.com>) are
free web planners from the same makers that read and write the same plan
file. Under the **Other planners** caption of the File menu:

- **Open in OpenLandscape3D**, **Open in OpenKitchen3D** and **Open in
  OpenCatio3D** open that planner in a new tab with your plan already loaded:
  the walls become the house footprint for a garden, the room for a kitchen
  or the host walls for a catio. The whole plan travels inside the link
  itself (the part after `#`), so nothing is uploaded and no account is
  needed. Allow pop-ups for app.openplan3d.com if the tab does not open.
- **Download interchange JSON** saves the same plan as
  `<Project-Name>-openplan3d.json` (spaces and punctuation in the name become
  `-`; an unnamed project saves as `plan-openplan3d.json`). Import that file
  in the other planner, or in the OpenPlan3D iPhone app, when a link is not
  practical.
- A plan with many walls or objects can be too large for a link. The editor
  then downloads the interchange JSON instead and tells you so; use the other
  planner's Import.

The file carries walls, doors, windows, furniture, room names and colours and
floor names, in metres. It does not carry stairs, columns, dimension or text
notes, measurements, guides, entourage, background images, wall colours and
textures, a room's **Wall Color**, Item details, **Open to floor below** or
floor levels and slab thicknesses (a plan that comes back through the file has a slab in every room
and floors 300 cm apart on 5 cm slabs). A curved wall travels as its straight
chord, a sloping wall at its taller height, and door types other than single,
double and sliding become the nearest of those. Anything a sibling planner
stored in a file you imported (its cabinets, plants, areas or structures) is
kept with your project and written back when you export, so a kitchen can go
OpenKitchen3D → OpenPlan3D → OpenKitchen3D without losing its cabinets — as
long as you keep working from this project, its **Download JSON** or a library
backup, not from a project package. OpenKitchen3D and OpenLandscape3D also
pick up walls, doors and windows you edited here. OpenCatio3D rebuilds its
house from its own stored walls, so wall edits made here do not change the
catio's host walls yet; its design itself survives the round trip. A link sent
to another planner leaves out precise site coordinates, observation positions
and photo names; the downloaded file keeps them.

If opening fails you will see **Couldn't open the other planner** with one of:

- "This plan is too large for a link, so the interchange JSON was downloaded
  instead. Use Import in the other planner."
- "This browser can't build transfer links. Download the interchange JSON and
  import it in the other planner." — an older browser without built-in
  compression.
- "The browser blocked the new tab. Allow pop-ups for this site and try again."
- "Could not build the link. Download the interchange JSON instead." — an
  unexpected error while packing the plan; the file still works.

### Where the file goes, and why a download may seem to do nothing

All exports are ordinary browser downloads started when you click a menu item;
no file is written anywhere else.

- **Chrome, Edge, Firefox (desktop):** the file goes to the browser's
  Downloads folder (or the browser asks where, if you enabled "Ask where to
  save each file"). Look for the download icon in the toolbar.
- **Safari (Mac):** the file goes to the folder set in Safari → Settings →
  General → "File download location" (Downloads by default); the arrow icon
  at the top right lists recent downloads. The first time, Safari may ask "Do
  you want to allow downloads on app.openplan3d.com?" — choose Allow. If it
  was blocked earlier, open Safari → Settings → Websites → Downloads and set
  app.openplan3d.com to Allow.
- **iPhone / iPad:** Safari shows "Do you want to download …?"; the file lands
  in the **Files** app under Downloads (iCloud Drive or On My iPhone, as set
  in Settings → Safari → Downloads). PDFs may open in a preview first; use the
  share icon to save them.
- **Android:** files go to the Downloads folder and appear in the browser's
  download list and the Files app.
- **Blocked downloads:** after the first file, browsers may block further
  automatic downloads from the same site. Chrome and Edge show a blocked-
  download icon in the address bar — click it and allow app.openplan3d.com to
  download multiple files (the same switch is under Site settings → Automatic
  downloads). Firefox and Safari show a similar prompt or a blocked-popup
  icon. Content blockers and some privacy extensions can also stop downloads;
  try with them off.
- **Embedded browsers:** the in-app browser of a chat or social app often
  cannot save files. Open the link in Safari, Chrome or Firefox instead.
- **Nothing happens and no message is shown:** check the browser's download
  list first — the file is usually there. If the Export notice says the plan is
  empty, you are on an empty floor.

## 12. Importing

Imports open a **new project**; the project you are working on is saved first
and stays in the library. If the file's internal ID clashes with an existing
project, the copy is named "… (Imported copy)". The one exception is **Add to
this plan** in the Import RoomPlan dialog, which stitches a scan into the open
project (below).

### Import JSON (File menu)

**File → Import JSON** accepts:

- a web project `.json` from **Download JSON** (or from a JSON backup);
- an "Export Editable Plan (JSON)" file from the OpenPlan3D iPhone app;
- an interchange file from this editor, OpenKitchen3D, OpenLandscape3D or
  OpenCatio3D (`…-openplan3d.json`; see "Plans from OpenKitchen3D,
  OpenLandscape3D and OpenCatio3D" below);
- a raw Apple RoomPlan `.json`;
- a RoomPlan `.zip` that contains exactly one `room.json`;
- a library backup (`openplan3d-library-backup.json`), which opens **Restore
  library backup** with that file instead: it lists the projects, and
  **Restore as copies** adds them to the library while the plan you are
  editing stays open.

RoomPlan files are converted to walls, doors, windows, rooms and furniture.
Files that cannot be read show "Couldn't import plan" with the reason, and
"No project was imported." — your current plan is untouched.

### Import RoomPlan (Build tab)

**Build → Import RoomPlan** ("iOS LiDAR scan (.json/.zip); add scans to one
plan") does the same as above for scans but first shows the **Import
RoomPlan** dialog:

- **Where to put it** — **Open as a new project** ("Keeps this plan and opens
  the scan as its own project"; the default) or **Add to this plan** ("Places
  the scan beside the current walls on the matching floor and selects it. Move
  or rotate it into place afterwards.")
- **Straighten walls** — "Snap near-horizontal/vertical walls to axis"
- **Enforce orthogonal** — "Force all walls to 90°/180° angles"
- **Corner merge distance (cm)**

Plans prepared in the iPhone app keep their angles by default. A raw scan opens
with **Straighten walls** on. If every wall is parallel or square to the others,
**Enforce orthogonal** is on as well and every wall is forced to a right angle.
If the scan has a wall clearly at an angle (a cut corner, a bay), **Enforce
orthogonal** starts off, so that wall is kept: the scan is turned
as one piece so the room's main walls run horizontal and vertical, however the
phone was held. A wall within 2.5° of horizontal or vertical is then snapped to
it, every other wall keeps the angle it was scanned at, and wall ends within the
merge distance are joined where the two walls' lines cross, so a diagonal wall
is not turned. Either way you can change **Enforce orthogonal** in the dialog before importing. A ZIP that already contains an edited iPhone plan is
rejected: "This dataset contains an edited iPhone plan. On iPhone, choose Export
Editable Plan (JSON) to import its edits; the room.json in this ZIP is the
original scan."

**Stitching several scans into one plan.** Rooms scanned one at a time each
arrive in their own coordinates, so **Add to this plan** does not guess where
the new room belongs: it places the scan 100 cm to the right of everything
already on the floor, top edges aligned, on the floor whose level matches the
scan's storey (a storey the project does not have becomes a new floor named
after it). The scan keeps its rooms and their names; identifiers that clash
with the open project are re-issued, and anything a sibling planner stored in
the file (see section 11) travels with the scan. After the import the new
walls, openings and furniture are selected, the editor is back on the Select
tool, and the view zooms to fit the plan and the new scan together, so you can
drag them into place straight away and press **R** to turn the whole selection
in 15° steps. Walls turn only when every wall they touch is selected, so the
scan's loop stays closed; a single wall of a room does not move with **R**.
One **Undo** ("Added RoomPlan scan") removes the whole scan again.

To snap the scan into place instead of dragging it, right-click one of its
doors and choose **Join to another door…** (the same button sits under the
door's properties), then click the door it meets in the other room. The hint
"Click the door this one meets in the other room. Esc cancels." shows
meanwhile and the first door is marked in amber. The scan — its walls with
their doors and windows, and the furniture, notes and dimensions inside its
rooms — turns and slides as one piece until its door lies against the other
door on the far side of that wall, one wall thickness apart (the average of
the two walls' thicknesses; a scan's walls are 15 cm unless the capture says
otherwise), because each scan modelled the shared wall from its own side. The
joined scan is selected afterwards, so **R** or a drag still adjusts it. A door
of the same room is refused with "Pick a door that belongs to another room.",
doors on curved walls cannot be joined, and only walls that meet corner to
corner travel with the door's room. One **Undo** ("Joined doors") puts the
scan back where it was.

### Plans from OpenKitchen3D, OpenLandscape3D and OpenCatio3D

Those planners export "OpenPlan3D JSON" — the interchange file described in
section 11 — and OpenLandscape3D and OpenCatio3D also have an **Open in
OpenPlan3D** button that opens this editor directly with the design (you see
"Importing capture from iOS app…", then a new project), falling back to a file
download when the link cannot be made. Open a downloaded file with **File →
Import JSON** or **Build → Import RoomPlan**; the new project takes the title
the plan had in that planner (other RoomPlan files take the file name). The
kitchen, garden or catio
arrives as walls, openings, room labels and furniture-sized objects; what the
other planner knows and this editor cannot show (cabinet runs, plants,
structures) stays attached to the project and is written back by **Download
interchange JSON** and the **Open in …** items.

### Import project package (library page or File menu)

On the library page (or the Welcome screen) choose **Import project package**
("Bring an edited plan and its attachments from iPhone or another browser.
Files stay on this device."), then **Choose project package**. A preview shows
"3 floors · 24 walls · 5 attachment files" and any notices, for example that
"Photos, item notes and costs travel with this package and can be edited in
Item details." **Import as copy** adds it to the library; "Import creates an
independent copy. Existing projects and work in other tabs stay available."
Packages must be under 64 MiB.

In the editor, **File → Import project package** opens the same dialog. After
**Import as copy** the plan you were editing is saved and the editor switches
to the imported copy; if it cannot be opened here, the copy is still in the
library and the reason is shown after you close the dialog.

### Tracing an image

To draw over an existing plan or sketch:

1. **Build → Import Image** ("Floor plan background") and choose an image, or
   copy an image and press **Ctrl+V** with the canvas focused (paste only
   places an image when nothing from the plan is on the internal clipboard).
   Images over 5 MB still import and show the note "Large image imported. The
   image is larger than 5 MB and may slow down the editor." under the button.
2. The image appears on the current floor at reduced opacity, centred on the
   rulers' 0,0, and **Background Image** opens in Properties: **Opacity**,
   **Scale**, **Rotation**, **Position on the rulers**, the lock, **Fit to
   Plan** and **Remove Image**.
3. **Move it.** While the image is **Unlocked**, drag it with the Select tool
   (mouse or one finger). A press on a wall, room, object or note moves that
   instead, and the drawing tools never move the image. A drag is one Undo
   step. For exact placement type **X** and **Y**: they state where the
   image's **Lower left corner** (or its **Centre**, chosen above the fields)
   is on the rulers, in your units. X 0 and Y 0 put the lower left corner on
   the rulers' origin. Y grows downwards, as on the left ruler. A rotated image
   turns about its centre, and the corner meant is the image's own lower left
   corner.
4. **Fit to Plan** scales, turns and moves the image in one step. A bar over
   the canvas says what to click:
   1. the first point on the image, 2. the second point on the image,
   3. where point 1 belongs on the plan, 4. where point 2 belongs on the plan.
   Plan points snap to wall ends, walls and the grid like other placing. To set
   only the size, type the real distance between the two image points at
   step 3 (for example `400`, `4 m` or `13'`) and press **Set scale**; the
   image then keeps its position and rotation. **Esc** or **Cancel** ends the
   fit at any step without a change.
5. **Lock** the image once it fits. A locked image cannot be dragged, so a
   drag on empty canvas selects with a rectangle again.
6. Draw walls (W) over the image. Each floor can have its own image. Images are
   saved inside the project (and in JSON exports), so very large images make
   the project large.

## 13. iPhone app handoff

The OpenPlan3D iPhone app scans a room and can hand the result to the web
editor in two ways.

**Link or QR code.** In the app, choose **Open in OpenPlan3D**. The app uploads
the plan and shows a link of the form
`https://app.openplan3d.com/editor?import=CODE` (codes use letters and digits
but never I, O, 0 or 1). Opening it shows "Importing capture from iOS app…"
and creates a new project named "Room Capture CODE" (a plan sent by
OpenLandscape3D or OpenCatio3D keeps the title it had there); the address then changes
to the project's own `?id=` link, so reloading does not import twice. The
upload is temporary: files are removed after about one day, and the app reuses
the same link for an unchanged plan for up to 24 hours, so sharing again gives
the same code until something changes. If you see "Capture code CODE was not
found. It may have expired — share it again from the iOS app.", generate a new
link in the app. The link route is limited to 1 MiB per capture.

**Files (no upload).** In the app, **Export Editable Plan (JSON)** saves a file
you can AirDrop or send to yourself and open with **File → Import JSON** or
**Build → Import RoomPlan**. To also bring photos, notes, costs and the original
scan data, use the app's **Export Project Package (ZIP)** and the web library's
**Import project package**; packages exported from the web editor can be
imported back into the app the same way. Details of what survives the round
trip are in [project-package-v1.md](project-package-v1.md) and
[handoff-format-v1.md](handoff-format-v1.md).

## 14. Sharing with an assistant

**File → Share with Assistant…** uploads a copy "for seven days so an
assistant such as Claude can summarize it, review its photos or build a
contractor handoff."

1. Decide whether to **Include photos** ("Photos attached to rooms and items.
   Retained original data and unattached files are never uploaded.") and read
   the notice: "The plan, notes and chosen photos go to app.openplan3d.com and
   are deleted after seven days or when you remove the share."
2. Click **Share**. You get a **Share code** and a **Secret** with **Copy**
   buttons. "Give both to the assistant when it asks. The secret is shown only
   here."
3. In Claude, add the connector once: "Settings → Connectors → Add custom
   connector → https://app.openplan3d.com/mcp", then ask for a summary, photo
   review or handoff and paste the code and secret when prompted.
4. **Remove share now** deletes the copy immediately ("The share was removed.
   The code and secret no longer work.").

A share with photos may be up to 64 MiB, without photos 16 MiB. The assistant
can only read the share; it cannot change your project. If the service is
turned off or busy you will see "Could not share this project." — try later or
send the project package file instead.

## 15. Keyboard shortcuts

Press **?** in the editor to see this list on screen (**Copy All** copies it;
**User guide** opens this page). In **Look** (see [Look and Edit](#look-and-edit))
the keys that change the plan do nothing; there is no key for the Look / Edit
switch itself.

| Keys | Action |
| --- | --- |
| **V** | Select tool |
| **W** | Wall tool |
| **D** | Door tool (last chosen type) |
| **H** | Pan mode |
| **M** | Measure tool |
| **N** | Dimension (annotate) tool |
| **T** | Text tool |
| **S** | Switch snap step: 25 cm grid or 10 cm (beside Snap to Grid in the top bar) |
| **G** | Toggle grid |
| **F** / **Shift+F** | Show whole plan / Show selection |
| **+** / **−** (also **=** / **_** and the numpad keys) | Zoom in / out, 25% steps between the minimum zoom and 1000% |
| **L** | Toggle Element List |
| **Tab** | Toggle 2D / 3D |
| **?** | Show shortcuts |
| **Ctrl+K** or **/** | Command Palette |
| **Ctrl+P** | Print Layout |
| **Ctrl+S** | Save project |
| **Ctrl+Z** / **Ctrl+Y** (or Ctrl+Shift+Z) | Undo / Redo |
| **Ctrl+C** / **Ctrl+V** | Copy / Paste selection |
| **Ctrl+Shift+V** | Paste the copied item's properties onto the selection |
| **Ctrl+A** / **Ctrl+D** | Select all / Deselect all |
| **Esc** | Cancel the current tool, drawing or door join, deselect |
| **R** | Rotate selection (15° steps; walls included when several things are selected; also rotates the placement preview) |
| **←** **↑** **↓** **→** / with **Shift** | Move the selection 1 cm / 10 cm (1/2 inch / 6 inches in feet and inches), ignoring snapping; a door or window slides along its wall |
| **Delete** / **Backspace** | Delete selected |
| **Ctrl+L** | Lock / Unlock (furniture, symbols and walls) |
| **Ctrl+G** / **Ctrl+Shift+G** | Group / Ungroup |
| **Mouse wheel** or pinch | Zoom |
| **Space+drag**, middle button, or Shift+drag on empty canvas | Pan |
| **Shift+click** | Add to / remove from selection |
| **Ctrl+click** | Select one member of a group |
| **Double-click** (wall tool) | Finish the wall chain |
| **C** (wall tool) | Close the wall loop |
| **Shift** (wall tool) | Lock the angle to 45° steps |
| **digits + Enter** (wall tool) | Place the wall at the typed length |
| **←** **↑** **↓** **→** (drawing or placing tool) | Move the keyboard cursor by the snap step; with **Shift** 1 m, with **Alt** 1 cm exactly |
| **Enter** (keyboard cursor showing) | Do what a click at the cursor would do |
| **Esc** (keyboard cursor showing, wall chain or measurement started) | End the chain and keep the tool; again to leave the tool |
| **F6** | Move focus to the plan |
| **Alt+drag** middle handle | Curve a wall |
| **Alt+drag** end handle | Move a wall corner freely (no snapping) |
| **Shift+drag** end handle | Keep the wall on the nearest 45° step |
| **Shift** while resizing | Keep proportions |
| **WASD / arrows / mouse / Shift / Esc** (walkthrough) | Look / move / look / sprint / exit |
| **V** (walkthrough) | Save this view: opens **Saved views** with the name field ready |

Shortcuts are ignored while you type in a text field, and most are disabled
while a dialog is open. **Ctrl** / **Cmd** with **+** / **−** is left to the
browser, so page zoom keeps working.

## 16. Troubleshooting

Messages are quoted as the editor shows them.

**Saving and storage**

- "Browser storage is full. Download your project as JSON, then free space by
  deleting projects you have backed up." — The browser's quota for this site is
  used up. Back up, then delete old projects or clear version history.
- "Browser storage is unavailable. Allow site storage or download your project
  as JSON." — Site data is blocked (private window, strict privacy settings,
  or "Block all cookies"). Allow storage for app.openplan3d.com, or keep
  working and save with **Download JSON**.
- Every project is gone and the library is empty ("No projects yet", or the
  **Welcome** screen as on a first visit) — The browser started without this
  site's saved data; OpenPlan3D only deletes a project when you choose
  **Delete**. Check that the address is <https://app.openplan3d.com>, that
  this is not a private window, and that the browser uses your usual
  profile: after a reinstall Firefox can start with a new profile, and
  about:profiles launches the previous one with its projects. Otherwise the
  data was cleared (a "delete on close" setting, a cleanup tool, or the
  browser freeing space; see "Persistent storage" in section 10) and only
  your own files can bring it back: **Restore library backup** reads a
  library backup, and **Import JSON** (File menu) or **Import a Plan**
  (Welcome screen) opens a project's JSON file.
- "Could not save to browser storage. Download your project as JSON to keep a
  copy." — A general write failure; retry, and download JSON if it persists.
- "This project changed or was deleted in another tab. Save your version as a
  copy or download a JSON backup to keep both versions." — The same project
  is open twice. Use **Save as copy** here, or close the other tab.
- "Close other OpenPlan3D tabs, then retry loading to update browser storage.
  Your saved projects have not been removed." — A storage upgrade is waiting
  for other tabs to close.
- "The saved project library could not be read. Download a backup before
  attempting recovery." — Click **Download library backup** first; the raw
  data is preserved in that file and can be restored later.
- "Version history could not be read. Download a backup before clearing
  damaged versions." — Use **Download version backup**, then **Clear all
  versions** if you no longer need them.
- "These attachments would make saved versions too large to reopen. Export a
  backup, then use smaller files or remove unused attachments." — Photos and
  models share a 64 MiB budget per project; remove or shrink some.

**Importing**

- "Couldn't import plan" / "Check the file or save your current plan, then try
  again." — The file is not a project the editor can read; the text after
  "Invalid project:" names the field. Nothing was changed.
- "Unsupported manifest. Choose an OpenPlan3D project package, not a capture
  dataset or library backup." — You chose the wrong kind of file: library
  backups go to **Restore library backup**, RoomPlan ZIPs to **Import JSON** /
  **Import RoomPlan**.
- "This is a RoomPlan scan or an interchange JSON file, not a backup. Open it
  with Import JSON in the editor. No projects were restored." — **Restore
  library backup** takes library backups and project files from **Download
  JSON**; scans and `…-openplan3d.json` interchange files open with **Import
  JSON**.
- "This is a JSON file, not a project package. Open it with Restore library
  backup on the Projects page or with Import JSON in the editor." — **Import
  project package** takes only the `.zip` from **Download project package**
  (its file picker hides other files unless you switch it to all files).
- "The file must be a ZIP package under 64 MiB." / "Only regular, uncompressed
  package files are supported." / "Unsupported ZIP layout. Export a new project
  package from OpenPlan3D." — The package was re-zipped or edited by another
  program; export it again from OpenPlan3D.
- "The ZIP must contain exactly one room.json capture." — Not a RoomPlan
  dataset; use the iPhone app's Export Editable Plan (JSON) instead.
- "Pick a door that belongs to another room." — While joining scans, the
  second door you clicked is on the same run of walls as the first. Click a
  door of the other room, or press **Esc**. A door on a curved wall cannot be
  joined; the hint stays until you pick another door or press **Esc**.
- "Capture code CODE was not found. It may have expired — share it again from
  the iOS app." / "Network error while downloading the capture. Check your
  connection and try again." / "Invalid import code in URL." — Open a fresh
  link from the app; make sure the full link was copied.

**Exporting**

- "Everything on the active floor is on a hidden layer." — The exports draw
  what the 2D plan shows; show the hidden groups again in the **Element List** (**L**).
  Dimensions, notes or furniture missing from an export are hidden the same
  way (see "What the 2D exports show" in section 11).
- "Couldn't export PDF" / "Couldn't export 2D PNG" with "Add walls, furniture,
  stairs, columns, entourage, notes or measurements to the active floor …" —
  The active floor is empty; switch floors.
- "Couldn't export DXF" / "Couldn't export DWG" with "A DXF can't include
  uploaded entourage symbols or entourage at 0% opacity …" — Those are all the
  active floor holds. Use Export as SVG, Export 2D as PNG or Export as PDF, or
  raise the symbol's opacity above 0%.
- "PDF exported without the 3D view" — Open the 3D view, then export again.
- "The 3D view could not be captured. Reopen the 3D view and try again." —
  The 3D canvas was not ready (or WebGL was lost); open 3D, wait, retry.
- "The plan does not fit at this scale. Choose a smaller scale, another
  orientation, or Fit to page." — Print Layout only; pick 1:100 or Landscape.
- A download never appears — see "Where the file goes" in section 11.
- "Couldn't open the other planner" — "This plan is too large for a link, so
  the interchange JSON was downloaded instead. Use Import in the other
  planner." / "This browser can't build transfer links. Download the
  interchange JSON and import it in the other planner." / "The browser blocked
  the new tab. Allow pop-ups for this site and try again." / "Could not build
  the link. Download the interchange JSON instead." — Use the downloaded
  file in the other planner, or allow pop-ups for app.openplan3d.com and try
  again.

**3D and models**

- "Loading 3D viewer…" never finishes, or "Part of the app could not load.
  Check your connection, then reload to try again." — The 3D code is
  downloaded on first use; check the connection and reload.
- "Mouse look is unavailable in this browser. Use WASD to look and arrow keys
  to move." — Pointer capture was refused (common in embedded browsers).
- "Choose a GLB file up to 16 MiB." / "Local furniture import does not support
  animations yet. Export a static mesh." / "Invalid GLB resources: Embed all
  buffers in the GLB; external and data URLs are not supported." — Re-export
  the model as a single static `.glb` with embedded textures.
- "Image too large (max 2 MB)" — Entourage symbols must be 2 MB or smaller.
- "Please add your Gemini API key in Settings → AI first." — AI Render needs
  your own key.
- "HTTP 429" with "Nano Banana Pro is not available in the Google AI Studio free
  tier (limit 0)" — Google's free plan refuses the Pro image model. Use **Nano
  Banana (2.5 Flash)**, enable billing in Google AI Studio, or use OpenAI. The
  panel shows the code and a short reason; **Show technical details** keeps
  Google's full reply for copying.

**General**

- "An app update is ready. Reload to use the latest version. Your project will
  be saved first." — Choose **Save and reload**; keep "Download JSON backup"
  as a fallback.
- Keys do nothing — click the canvas first; shortcuts are off while a text
  field or dialog has focus.

## 17. Getting help

The **User guide** links in the editor — in the Keyboard Shortcuts (**?**)
dialog, in the top bar's **More** menu and on the project library page — open
this page in a new tab. Report problems and ask questions at
<https://github.com/laanlabs/openPlan3D/issues>. The **Bug report** template
asks for:

- **Problem** — what you expected and what happened instead.
- **Reproduction** — start from a new project or a small fixture, the action
  and the selected tool/floor, and the incorrect result.
- **Fixture or example** — a small synthetic project JSON or package, or the
  relevant dimensions and objects; whether save/reload, Undo/Redo or an export
  changes the result. Please leave out private room scans, personal photos,
  credentials and share codes.
- **Environment** — app URL and release if known, browser and version,
  OS/device, viewport or window size and display scaling, and whether you use
  a mouse, trackpad, touch or keyboard.
- **Evidence** — screenshots, sanitized error text, or a short recording.

Before filing, try the current release in a fresh tab, and keep a **Download
JSON** of the affected project so the problem can be reproduced.
