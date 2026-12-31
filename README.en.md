<div align="center">

# 🏗️ OpenPlan3D Pro

**Open-source pro-grade 2D/3D floor plan editor — homes, renovations, and industrial warehouses**

Design in 2D, measure on-site with Bluetooth laser meters, preview in real-time 3D, generate renovation budgets, run solar studies on an interactive map, and export large-format drawings or IFC4 BIM models right in your browser.

<p>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-lightgrey?style=for-the-badge" alt="Español" /></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-blue?style=for-the-badge" alt="English" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Version-v0.9.0--pro-0f172a?style=flat-square" alt="Version v0.9.0-pro" />
  <img src="https://img.shields.io/badge/License-MIT-16a34a?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/SvelteKit-3-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="SvelteKit 3" />
  <img src="https://img.shields.io/badge/Svelte-5-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/MCP-20_tools-7c3aed?style=flat-square" alt="MCP 20 tools" />
  <img src="https://img.shields.io/badge/Tests-Vitest_%2B_Playwright-22c55e?style=flat-square" alt="Vitest and Playwright" />
</p>

<p>
  <img src="docs/assets/openplan3d-pro-showcase.gif" alt="OpenPlan3D Pro animated 2D and 3D showcase" width="88%" />
</p>

**No account required · Local-first privacy · Enhanced fork of [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)**

[Pro Features](#-whats-new-in-openplan3d-pro) · [Gallery](#-2d--3d-gallery) · [Tech Stack](#-languages--tech-stack) · [Quick Start](#-quick-start) · [Shortcuts](#-keyboard-shortcuts) · [Docs](#-documentation--links)

</div>

---

## 🖼️ 2D ↔ 3D Gallery

<p align="center">
  <img src="docs/assets/plans/plan1_2d.jpg" alt="2D Floor Plan" width="48%" />
  <img src="docs/assets/plans/plan1_3d.jpg" alt="3D View" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan4_2d.jpg" alt="Detailed 2D Plan" width="48%" />
  <img src="docs/assets/plans/plan4_3d.jpg" alt="Detailed 3D View" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan5_2d.jpg" alt="Architectural 2D Layout" width="48%" />
  <img src="docs/assets/plans/plan5_3d.jpg" alt="3D Preview" width="48%" />
</p>

---

## 🚀 What's New in OpenPlan3D Pro

This fork extends the upstream [OpenPlan3D](https://github.com/laanlabs/openPlan3D) editor with professional architecture, renovation, industrial, and AI-automation workflows:

| Area | Feature |
|---|---|
| 📏 **Universal Laser Meter Support** | Direct **Web Bluetooth (BLE)** integration for **Leica DISTO**, **Bosch GLM/PLR**, generic Chinese BLE UART lasers (`FFE0`/`FFF0`/`FFB0`/Nordic UART), and **REEKON (HID)**, plus a built-in simulator. Select a wall and update its length live on every shot. |
| 🚶 **Walk-and-Draw + Bowditch Closure** | Draw rooms while walking the job site with consecutive laser measurements and automatically close the loop with **Bowditch** error distribution. |
| 🤖 **MCP Server (20 tools)** | Live MCP bridge (`npm run mcp:stdio` / `/agent-bridge/mcp`) allowing AI agents to inspect and edit the open plan in real time (one Undo step per operation): walls, openings, **auto-furnish**, brand catalog search, and more. |
| 🧱 **Renovation Phasing** | Track **Existing**, **Demolition**, and **New Work** on walls, doors, and windows with filtered views and automatic length/area summaries. |
| 💰 **Budget Engine & PDF Dossier** | Quantity takeoff and cost estimator with editable unit rates, waste factor, tax, **CSV export**, and a **multi-page PDF dossier**. Fully localized across all 8 languages. |
| 🛋️ **Auto-Furnish & Shopping List** | One-click or MCP-driven room furnishing (`auto_furnish_room`) proposing 2–3 geometry-aware layouts that respect doors, windows, and walkways. Dedicated **Shopping List** tab with per-room subtotals, prices, and purchase links synced to the budget. |
| 🏪 **Real Brand Catalogs (80 SKUs)** | Real products from **IKEA, Leroy Merlin, JYSK, Maisons du Monde, and Sklum** with SKUs, estimated pricing, **custom 2D architectural drawings**, **procedural Three.js 3D models**, and SVG thumbnails. |
| ⚡ **Extended MEP Symbols (+30)** | Expanded 2D vector symbol library for **Electrical**, **Plumbing**, **HVAC**, and **Telecom & Security** (SVG & DXF safe). |
| 🏭 **Industrial Warehouses** | Parametric generator for **logistics warehouses**, **industrial workshops**, and **clear-span storage halls** (up to 60×40 m and 14 m eave height), featuring gable/monopitch/flat sloped walls, structural column grids, sectional truck doors, clerestory windows, and optional corner offices. Adds the new **`Industrial`** object set (12 procedural 2D/3D items: forklift, delivery truck, loading dock, overhead crane, cantilever rack, silo, compressor, and more). |
| ☀️ **Solar Study with Interactive Map** | Real astronomical **altitude**, **azimuth**, and 2D/3D shadow simulation with a zero-API-key **interactive map picker** (OpenStreetMap + Esri **Satellite**), Nominatim address search, **Google Maps URL** / coordinate pasting, browser geolocation, and live golden sun-azimuth ray overlay. |
| 🏢 **BIM / IFC4 Export** | Export standard ISO 16739 **`.ifc` (IFC4 STEP)** files ready for Revit, ArchiCAD, FreeCAD, or BlenderBIM. |
| 🖨️ **Large-Format Printing & ISO Title Block** | **A4, A3, A2, A1, A0, Letter, Legal, Tabloid, and Arch D** sheets, professional ISO title block with area schedule and graphic scale bar, 6 views (`floorplan`, `dimensions`, `MEP`, `renovation`, `elevations`, `multiview`), and **multi-floor sheets** (combined single sheet or multi-page PDF). |
| 🎨 **2D Presentation / Render Studio** | Styled presentation sheets (*Watercolor*, *Modern Color*, *Blueprint*, *Nordic Pastel*) with crisp PNG/PDF export and optional AI illustration rendering. |
| 🪜 **Single-Step Stairs** | Supports single-riser steps (`min 1`) for entry thresholds and floor-level transitions. |
| 🌍 **8 Full Locales** | Localized UI, budgets, solar study, and catalogs in **English, Spanish, Portuguese, German, French, Japanese, Korean, and Chinese**. |

---

## 🛠️ Core Editor Capabilities

- **2D architectural drafting**: straight and curved walls with per-endpoint heights (`startHeight` / `endHeight`), snap-to-grid, smart guides, doors (single, double, sliding, french, pocket, bifold, opening, garage), windows, round/square columns, and stairs (straight, L, U, spiral).
- **Real-time 3D view (`Tab`)**: direct 3D editing, first-person walkthrough mode, CC0 photo textures (oak, marble, brick, concrete, vinyl, carpet…), and dynamic lighting/shadows.
- **Export**: `SVG`, `DXF` (AutoCAD), `PDF` (scaled + dossier), `PNG`, `IFC4`, `JSON`, `CSV`, iOS-compatible ZIP package, and direct handoff to [OpenLandscape3D](https://openlandscape3d.com), [OpenKitchen3D](https://openkitchen3d.com), and [OpenCatio3D](https://opencatio3d.com).
- **Import**: `JSON`, **Apple RoomPlan** LiDAR scans (`.json`/`.zip`, including multi-floor merging), tracing images, and native ZIP packages.
- **Reliability**: grouped undo/redo history, local IndexedDB autosave, and restorable version snapshots.

---

## 💻 Languages & Tech Stack

| Technology / Language | Role |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white) | Core app logic, geometry engine, budget, IFC4, MCP server, and strict typing |
| ![Svelte](https://img.shields.io/badge/Svelte_5_%2B_SvelteKit_3-ff3e00?style=flat-square&logo=svelte&logoColor=white) | Reactive UI with Runes (`$state`, `$derived`, `$effect`) and server endpoints |
| ![Three.js](https://img.shields.io/badge/Three.js_%2F_WebGL-000000?style=flat-square&logo=three.js&logoColor=white) | Real-time 3D engine, procedural models, solar shadows, and experimental path tracing |
| ![HTML5](https://img.shields.io/badge/HTML5_Canvas_2D_%2F_SVG-e34f26?style=flat-square&logo=html5&logoColor=white) | 2D drafting canvas, presentation renderer, vector symbols, and SVG export |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white) | Modern responsive styling with overflow-free modal layouts |
| ![JavaScript](https://img.shields.io/badge/Node.js_24_%2F_ESM-339933?style=flat-square&logo=node.js&logoColor=white) | Build tooling, `mcp-stdio.mjs` bridge, verification gates, and SSR server |
| **Vite 8** | Fast bundling and live HMR |
| **jsPDF · dxf-writer · JSZip** | PDF/dossier export, AutoCAD DXF export, and ZIP project packages |
| **Vitest · Playwright · Oxlint** | Unit tests, cross-browser E2E testing, and ultra-fast linting |

---

## 📱 Companion iOS App

Scan rooms with iPhone LiDAR (or AR fallback) and hand the editable floor plan straight to the web editor:

<p align="center">
  <img src="docs/assets/ios/ios_home.png" alt="iOS app — home" width="24%" />
  <img src="docs/assets/ios/ios_editor.png" alt="iOS app — editing" width="24%" />
  <img src="docs/assets/ios/ios_plan.png" alt="iOS app — room areas" width="24%" />
  <img src="docs/assets/ios/ios_3d.png" alt="iOS app — 3D view" width="24%" />
</p>

## 🤖 Android App (MVP)

The Android companion app lives in [`android/`](android/README.md). It measures one room with
**ARCore** (floor corners; no LiDAR or RoomPlan) and sends the same handoff JSON to the web editor.
The web editor itself already works in Android browsers; this app adds phone-camera capture. It is
an MVP of one room per capture: editing, openings, furniture and export happen in the web editor.

<p align="center">
  <img src="docs/assets/android/android-review.png" alt="Android app — room review" width="28%" />
</p>

---

## ⚡ Quick Start

Requires **Node.js 24** (see [`.nvmrc`](.nvmrc)):

```bash
# Clone the repository
git clone https://github.com/urtziDV/OpenPlan3D-Pro.git
cd OpenPlan3D-Pro

# Install dependencies
npm ci

# Start the development server
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)** in your browser.

### Development & Verification Commands

```bash
npm run lint                 # Oxlint (0 warnings / 0 errors)
npm run check                # svelte-check + SvelteKit sync
npm test                     # Unit test suite (Vitest)
npm run file-size            # Source file size budget check
npm run mcp:stdio            # Stdio MCP server for AI agents
NODE_ENV=production npm run build   # Production build
npm run test:browser         # Cross-browser E2E tests (Playwright)
```

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `V` | Select tool |
| `W` | Draw walls |
| `D` | Place door |
| `T` | Text label |
| `M` / `N` | Measure / Dimension annotation |
| `H` | Pan (hand) mode |
| `R` | Rotate selected furniture |
| `Tab` | Toggle 2D / 3D view |
| `F` / `Shift+F` | Fit whole plan / Fit selection |
| `G` / `S` | Toggle grid / Snap step |
| `Delete` / `Backspace` | Delete selected element(s) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+C` / `Ctrl+V` | Copy / Paste |
| `Ctrl+Shift+V` | Paste properties |
| `Ctrl+S` | Save project |

---

## 📚 Documentation & Links

- **Versión en Español:** [README.md](README.md)
- **User guide:** [docs/user-guide.md](docs/user-guide.md)
- **Project package format v1:** [docs/project-package-v1.md](docs/project-package-v1.md)
- **Handoff format v1:** [docs/handoff-format-v1.md](docs/handoff-format-v1.md)
- **Local MCP agent bridge:** [docs/agent-bridge.md](docs/agent-bridge.md)
- **Contributing guide:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Coding agent notes:** [AGENTS.md](AGENTS.md)
- **Upstream repository:** [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)

---

## 🤝 Contributing

1. **Fork** the repository.
2. Create a branch: `git checkout -b feat/my-improvement`.
3. Run `npm run lint`, `npm run check`, and `npm test`.
4. Open a **Pull Request** with a clear description and screenshots for UI changes.

---

## 📄 License

Licensed under the [MIT License](LICENSE). Based on [OpenPlan3D](https://github.com/laanlabs/openPlan3D).

<p align="center">
  <b>Built with ❤️ for architects, interior designers, engineers, and anyone who needs a floor plan.</b>
</p>
