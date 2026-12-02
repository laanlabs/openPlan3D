---
version: alpha
name: Room Planner
description: >
  Visual identity for a 3D room-planning and decor web app. Clean, airy,
  mobile-first UI with a warm rose-red brand color, soft pink tints, a
  secondary cornflower blue, generous white space and rounded cards.
  Supports Light and Dark modes.
colors:
  # Mode-independent brand and status colors
  brand-50: "#FBEFF1"
  brand-100: "#F4D3D9"
  brand-300: "#E795A1"
  brand-400: "#E27788"
  brand-500: "#DA4A5C"
  brand-600: "#C2384B"
  brand-700: "#AE3B49"
  brand-900: "#5E2029"
  blue-100: "#DCE7FC"
  blue-400: "#6692F1"
  blue-600: "#4F8BE2"
  green-500: "#2FA866"
  amber-500: "#EDB310"
  red-error: "#D92D20"
  white: "#FFFFFF"
  black: "#000000"
  primary-strong: "#C2384B"
  primary-strong-hover: "#AE3B49"
  on-primary: "#FFFFFF"
  light:
    primary: "#DA4A5C"
    primary-soft: "#FBE4E8"
    secondary: "#4F8BE2"
    secondary-soft: "#E6EEFC"
    success: "#2FA866"
    error: "#D92D20"
    rating: "#EDB310"
    background: "#F5F5F5"
    surface: "#FFFFFF"
    surface-muted: "#F9F9F9"
    surface-raised: "#FFFFFF"
    input: "#F3F3F3"
    border: "#E4E4E6"
    border-strong: "#A8A8A9"
    text-primary: "#1D1D1F"
    text-secondary: "#6D6C6D"
    text-tertiary: "#A8A8A9"
    link: "#C2384B"
    viewport: "#EEEEF0"
    viewport-grid: "#DCDCE0"
    hero-tint: "#F4D3D9"
    overlay: "#00000073"
  dark:
    primary: "#F06C7E"
    primary-soft: "#3A1D23"
    secondary: "#7FA6F4"
    secondary-soft: "#1C2840"
    success: "#45C07D"
    error: "#F2675C"
    rating: "#F2C230"
    background: "#121214"
    surface: "#1C1C1F"
    surface-muted: "#242428"
    surface-raised: "#2A2A2F"
    input: "#2A2A2E"
    border: "#333338"
    border-strong: "#4A4A50"
    text-primary: "#F2F2F4"
    text-secondary: "#A9A9AF"
    text-tertiary: "#6E6E75"
    link: "#F06C7E"
    viewport: "#18181B"
    viewport-grid: "#2A2A2F"
    hero-tint: "#2B171C"
    overlay: "#000000A6"
typography:
  display:
    fontFamily: Montserrat
    fontSize: 28px
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Montserrat
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.25
  headline-md:
    fontFamily: Montserrat
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
  title:
    fontFamily: Montserrat
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.35
  body-lg:
    fontFamily: Montserrat
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  body-md:
    fontFamily: Montserrat
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  body-sm:
    fontFamily: Montserrat
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.45
  label-md:
    fontFamily: Montserrat
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.2
  label-sm:
    fontFamily: Montserrat
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
  caption:
    fontFamily: Montserrat
    fontSize: 10px
    fontWeight: 500
    lineHeight: 1.3
    letterSpacing: 0.02em
  numeric:
    fontFamily: Montserrat
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: '"tnum" 1'
rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  2xl: 24px
  full: 9999px
spacing:
  0: 0px
  1: 4px
  2: 8px
  3: 12px
  4: 16px
  5: 20px
  6: 24px
  8: 32px
  12: 48px
  screen-margin-mobile: 16px
  screen-margin-desktop: 24px
  panel-width: 320px
  bottom-nav-height: 64px
  toolbar-height: 56px
  columns-mobile: 4
  columns-desktop: 12
motion:
  fast:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  base:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  slow:
    duration: 320ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary-strong}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xs}"
    padding: 12px 24px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.primary-strong-hover}"
    textColor: "{colors.on-primary}"
  button-primary-disabled:
    backgroundColor: "{colors.light.border}"
    textColor: "{colors.light.text-tertiary}"
  button-secondary:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.link}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xs}"
    padding: 12px 24px
    height: 48px
  button-ghost:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xs}"
    padding: 8px 12px
    height: 40px
  button-render:
    backgroundColor: "{colors.green-500}"
    textColor: "{colors.white}"
    typography: "{typography.label-md}"
    rounded: "{rounded.xs}"
    padding: 12px 20px
    height: 48px
  button-compact:
    backgroundColor: "{colors.primary-strong}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.xs}"
    padding: 6px 12px
    height: 32px
  icon-button:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.full}"
    size: 40px
  input:
    backgroundColor: "{colors.light.input}"
    textColor: "{colors.light.text-primary}"
    typography: "{typography.body-md}"
    rounded: "{rounded.sm}"
    padding: 12px 14px
    height: 48px
  input-focus:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
  dimension-field:
    backgroundColor: "{colors.light.input}"
    textColor: "{colors.light.text-primary}"
    typography: "{typography.numeric}"
    rounded: "{rounded.sm}"
    padding: 8px 10px
    height: 40px
    width: 96px
  chip:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.primary}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.xs}"
    padding: 6px 10px
    height: 28px
  chip-selected:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.white}"
  category-avatar:
    backgroundColor: "{colors.light.surface-muted}"
    textColor: "{colors.light.text-secondary}"
    typography: "{typography.caption}"
    rounded: "{rounded.full}"
    size: 56px
  furniture-card:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 8px
  style-preset-hero:
    backgroundColor: "{colors.light.hero-tint}"
    textColor: "{colors.brand-700}"
    typography: "{typography.headline-md}"
    rounded: "{rounded.lg}"
    padding: 20px
  info-banner:
    backgroundColor: "{colors.light.secondary}"
    textColor: "{colors.white}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 12px 16px
  section-header-link:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.link}"
    typography: "{typography.label-sm}"
  side-panel:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.lg}"
    padding: 16px
    width: 320px
  bottom-sheet:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.2xl}"
    padding: 16px
  viewport-toolbar:
    backgroundColor: "{colors.light.surface-raised}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.full}"
    padding: 4px
    height: 48px
  bottom-nav:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-secondary}"
    typography: "{typography.caption}"
    height: 64px
  bottom-nav-active:
    textColor: "{colors.light.primary}"
  bottom-nav-center:
    backgroundColor: "{colors.primary-strong}"
    textColor: "{colors.white}"
    rounded: "{rounded.full}"
    size: 52px
  modal:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.text-primary}"
    rounded: "{rounded.lg}"
    padding: 24px
  toast:
    backgroundColor: "{colors.light.text-primary}"
    textColor: "{colors.light.surface}"
    typography: "{typography.body-md}"
    rounded: "{rounded.md}"
    padding: 12px 16px
  pagination-dot:
    backgroundColor: "{colors.light.border-strong}"
    size: 6px
    rounded: "{rounded.full}"
  pagination-dot-active:
    backgroundColor: "{colors.light.text-primary}"
    width: 24px
---

# Room Planner Design System

## Overview

A bright, friendly, commerce-grade interface that keeps the 3D room as the hero. The look is
**clean white surfaces on a soft gray canvas**, a single confident **rose-red brand color** for
actions and selection, **soft pink tints** for hero and promotional areas, and a **cornflower
blue** used sparingly for informational banners. Typography is Montserrat throughout: bold,
compact headlines with plain, readable body text.

Personality: warm, approachable, uncluttered, a little playful (illustrated onboarding,
rounded shapes), never loud. Interface chrome stays light so furniture and finishes are what
people notice.

Mobile-first. Every flow must work one-handed on a phone; desktop adds a persistent side panel
and a larger viewport rather than a different design.

## Colors

### Roles

| Role | Light | Dark | Use |
|---|---|---|---|
| `primary` | `#DA4A5C` | `#F06C7E` | Selected states, active nav icon, chip outlines, icons, highlights, prices on sale |
| `primary-strong` (both modes) | `#C2384B` | `#C2384B` | **Filled buttons and any white text on brand color** (passes 4.5:1 with white) |
| `primary-soft` | `#FBE4E8` | `#3A1D23` | Selected row/card backgrounds, subtle brand washes |
| `secondary` | `#4F8BE2` | `#7FA6F4` | Informational banners ("Tip", "Scan processing"), links to help |
| `success` | `#2FA866` | `#45C07D` | Render / export / "done" actions and confirmations |
| `error` | `#D92D20` | `#F2675C` | Validation errors, destructive confirmations |
| `rating` | `#EDB310` | `#F2C230` | Star ratings, favourites |
| `background` | `#F5F5F5` | `#121214` | App canvas behind surfaces |
| `surface` | `#FFFFFF` | `#1C1C1F` | Cards, panels, sheets, nav bars |
| `surface-muted` | `#F9F9F9` | `#242428` | Secondary areas inside surfaces, category avatars |
| `surface-raised` | `#FFFFFF` | `#2A2A2F` | Floating toolbars over the 3D viewport |
| `input` | `#F3F3F3` | `#2A2A2E` | Text and number field fills |
| `border` / `border-strong` | `#E4E4E6` / `#A8A8A9` | `#333338` / `#4A4A50` | Dividers / field outlines and unselected chips |
| `text-primary` | `#1D1D1F` | `#F2F2F4` | Headings, body |
| `text-secondary` | `#6D6C6D` | `#A9A9AF` | Descriptions, metadata, inactive nav labels |
| `text-tertiary` | `#A8A8A9` | `#6E6E75` | Placeholders and disabled text **only** (below AA contrast) |
| `viewport` / `viewport-grid` | `#EEEEF0` / `#DCDCE0` | `#18181B` / `#2A2A2F` | 3D/2D canvas background and floor grid |
| `hero-tint` | `#F4D3D9` | `#2B171C` | Style-preset hero cards, onboarding backgrounds |
| `overlay` | 45% black | 65% black | Scrim behind modals and sheets |

### Rules
- Brand red is the **only** color for primary actions. One filled primary button per view.
- Do not use brand red for errors; errors use `error`, always with an icon and message text.
- Blue is informational, never a call to action next to a red button.
- Green is reserved for "commit" moments: Render, Export, Save complete.
- Tints (`brand-50`, `brand-100`, `hero-tint`) are backgrounds only. Never put tinted text on tinted backgrounds.
- Promotional/hero cards may use a soft diagonal gradient from `brand-100` to `brand-300` (light) or `hero-tint` to `brand-900` (dark).

### Light and Dark mode
- Every `colors.light.*` token has a `colors.dark.*` counterpart with the same name. Components
  reference the semantic name; the active mode decides the value.
- Dark mode is a neutral charcoal, not pure black. Surfaces get **lighter** as they rise
  (`background` → `surface` → `surface-raised`) instead of using shadows.
- Brand red is lightened in dark mode (`#F06C7E`) for text and icons, but filled buttons keep
  `primary-strong` so white labels stay readable.
- Furniture models, material swatches and renders are **never** recolored by the theme.
- Respect the OS setting (`prefers-color-scheme`) by default, with a manual Light / Dark / System toggle in Settings.

## Typography

Montserrat (Google Fonts) at weights 400, 500, 600 and 700. Fallback: `system-ui, -apple-system, "Segoe UI", sans-serif`.

| Token | Size / Weight | Use |
|---|---|---|
| `display` | 28 / 700 | Onboarding and sign-in titles ("Welcome Back!") |
| `headline-lg` | 22 / 700 | Screen titles |
| `headline-md` | 18 / 600 | Section titles, hero card titles |
| `title` | 16 / 600 | Card titles, panel headers, furniture names on detail views |
| `body-lg` / `body-md` / `body-sm` | 16 / 14 / 12, 400 | Long text / default UI text / card metadata |
| `label-md` / `label-sm` | 14 / 12, 600 | Buttons, tabs, chips |
| `caption` | 10 / 500 | Bottom-nav labels, tiny metadata |
| `numeric` | 14 / 600, tabular figures | **All dimensions**, prices, quantities so digits don't jump while editing |

- Sentence case for everything except the app wordmark.
- Dimensions always show a unit: `160 × 45 × 80 cm` (use the × character, thin spaces optional).
- Never go below 10px; never use more than three sizes on one card.

## Layout

- 4px base grid; use the `spacing` scale only.
- **Mobile (< 768px):** 16px screen margins, 4-column grid, 16px gutters. Editor = full-screen
  viewport + floating `viewport-toolbar` at top + `bottom-sheet` for furniture/properties +
  `bottom-nav` (64px).
- **Tablet (768–1199px):** viewport plus a collapsible 320px `side-panel`.
- **Desktop (≥ 1200px):** 24px margins, 12-column grid. Left rail for tools, 3D/2D viewport in the
  center, 320px right `side-panel` for properties and styles. Bottom nav becomes a top bar.
- The viewport must keep at least **60% of the screen** at all sizes. Never cover it with more than one panel or sheet at once.
- Lists of furniture use a 2-column grid on mobile (like the product grid), 3–4 columns in desktop panels.
- Section pattern: `headline-md` title on the left, small "View all →" link on the right, content row underneath.

## Elevation & Depth

Light mode uses soft, low shadows; dark mode uses surface lightness instead.

| Level | Light shadow | Dark | Use |
|---|---|---|---|
| 0 | none | `background` | Canvas |
| 1 | `0 1px 2px rgba(0,0,0,0.06)` | `surface` | Cards, inputs |
| 2 | `0 4px 12px rgba(0,0,0,0.08)` | `surface-raised` | Floating viewport toolbar, dropdowns |
| 3 | `0 12px 32px rgba(0,0,0,0.14)` | `surface-raised` + 1px `border` | Modals, bottom sheets |

## Shapes

- Buttons: `rounded.xs` (4px): slightly squared, confident.
- Inputs and dimension fields: `rounded.sm` (6px).
- Cards and images in cards: `rounded.md` (8px). Heroes, panels, modals: `rounded.lg` (12px).
- Bottom sheets: `rounded.2xl` top corners only.
- Circles (`rounded.full`): category avatars, icon buttons, the center nav action, avatars, pagination dots.
- Icons: 24px outline style, 1.5px stroke, rounded caps; 20px inside dense controls.

## Motion & Micro-interaction

- `fast` (120ms): hover, press, toggle, chip selection.
- `base` (200ms): panels and sheets opening, tab switches, toasts.
- `slow` (320ms): 2D ↔ 3D view switch and camera transitions (camera moves may run up to 600ms).
- Buttons scale to 0.98 on press. Selected furniture gets a 2px `primary` outline in the viewport.
- Onboarding uses a pill-shaped active pagination dot (24px wide) that slides between pages.
- Honor `prefers-reduced-motion`: replace movement with fades and cut camera animations.

## Voice & Content Strategy

- Short, friendly, action-first: "Add furniture", "Try a style", "Render room".
- Confirmations are celebratory but brief: "Render ready!", "Room saved."
- Errors say what happened and what to do: "We couldn't read that video. Try better lighting and a slow pan."
- Use the user's measurement system everywhere (cm or in), set once in Settings.

## Components

Mapping from the reference e-commerce kit to this app:

| Reference pattern | In this app |
|---|---|
| Size chips (6 UK, 7 UK…) | `chip` / `chip-selected` for preset dimensions, room types, finish options |
| Product card in 2-column grid | `furniture-card`: square image, name (`title`), dimensions (`numeric`, `text-secondary`), heart/favourite |
| Pink "50–40% OFF" hero | `style-preset-hero`: style name, 3 swatches, "Apply style →" |
| Blue "Deal of the Day" bar | `info-banner`: processing status, tips, scan progress |
| "Buy Now" green button | `button-render` |
| Category circles (Beauty, Fashion…) | `category-avatar`: Sofas, Tables, Beds, Storage, Lighting, Decor |
| Bottom nav with red center cart | `bottom-nav` with `bottom-nav-center` = "Add" (furniture/scan) |
| Checkout summary rows | Room summary: floor area, item count, estimated cost |
| Payment-method rows with selected red outline | Selectable list rows: 1px `border`, selected = 1.5px `primary` border + `primary-soft` fill |
| Success modal with check badge | Render-complete / export-complete `modal` |
| Onboarding carousel | First-run tour: Draw or scan → Add furniture → Style & render |

### States (every interactive component)
- **Default** as specified in the front matter.
- **Hover** (pointer devices): surfaces shift to `surface-muted`; filled buttons use the `-hover` color.
- **Pressed:** scale 0.98, and filled buttons go one shade darker (`brand-700`).
- **Focus-visible:** 2px `primary` ring with 2px offset, on every interactive element, in both modes.
- **Selected:** `primary` border or fill (chips, list rows, nav, furniture in viewport).
- **Disabled:** `border` background, `text-tertiary` text, no shadow, `cursor: not-allowed`.
- **Loading:** button keeps its width, the label is replaced by a spinner, and further presses are ignored.
- **Error (inputs):** 1px `error` border, `body-sm` message below in `error` color with an icon.

### Dimension field
Number input with the unit suffix inside the field (`cm`), stepper arrows on desktop, numeric
keyboard on mobile. Width × Depth × Height appear side by side with a lock icon to keep proportions.

### Viewport toolbar
Floating pill (`viewport-toolbar`) with icon buttons: 2D/3D toggle, measure, undo, redo, camera
presets. Sits 16px from the top edge and never overlaps the selection's property sheet.

## Do's and Don'ts

**Do**
- Reference tokens by name (CSS variables / Tailwind theme). Never hard-code hex values in components.
- Implement every component in both modes and check both before merging.
- Keep the 3D viewport visually dominant and the chrome quiet.
- Use `numeric` typography and units for every measurement.
- Keep touch targets at least 44 × 44px.

**Don't**
- Don't put white text on `primary` (`#DA4A5C`) at small sizes; use `primary-strong` for filled buttons.
- Don't use `text-tertiary` for any information people need to read.
- Don't use more than one filled primary button per screen or panel.
- Don't recolor furniture models, material swatches or renders with theme colors.
- Don't stack panels over the viewport or block it with full-screen modals during editing (use sheets).
- Don't copy the reference kit's logo, wordmark, illustrations or product photos; only the visual system is adopted.

## Implementation Notes

- Expose tokens as CSS custom properties: `:root` holds light values and mode-independent tokens;
  `[data-theme="dark"]` (and `@media (prefers-color-scheme: dark)` when the theme is "system")
  overrides the `colors.dark.*` set. Name variables after the role, e.g. `--color-surface`,
  `--color-text-secondary`, `--radius-md`, `--space-4`.
- Map the variables into the Tailwind theme (`bg-surface`, `text-secondary`, `rounded-md`, …) so
  components use classes, not raw values. `npx @google/design.md export --format tailwind DESIGN.md`
  can generate a starting point.
- Front-matter `components` reference the **light** tokens; at runtime they must resolve through the
  CSS variables above so dark mode applies automatically.
- Set the Three.js scene background and grid colors from `--color-viewport` and `--color-viewport-grid`, and update them when the theme changes.
- Validate after edits: `npx @google/design.md lint DESIGN.md`.
