<div align="center">

<img src="static/icon-512.png" alt="OpenPlan3D Pro" width="132" />

# OpenPlan3D Pro

### From drawing to build, in 2D and 3D.

**Open-source architectural editor for homes, renovations and industrial warehouses.**<br />
Draw in 2D, measure on site with Bluetooth laser meters, preview in real-time 3D, budget, run solar studies and export to IFC4 in the browser.

<p>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-64748b?style=for-the-badge" alt="Español" /></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-2563eb?style=for-the-badge" alt="English" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Version-0.9.0--pro-0f172a?style=flat-square" alt="Version 0.9.0-pro" />
  <img src="https://img.shields.io/badge/License-MIT-16a34a?style=flat-square" alt="MIT License" />
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Svelte-5%20%2B%20SvelteKit-3-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5 and SvelteKit 3" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind-CSS%204-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Kotlin-Android-7f52ff?style=flat-square&logo=kotlin&logoColor=white" alt="Kotlin / Android" />
  <img src="https://img.shields.io/badge/C%23%20%2B%20XAML-Installer-512bd4?style=flat-square&logo=dotnet&logoColor=white" alt="C# and XAML" />
  <img src="https://img.shields.io/badge/MCP-20%20tools-7c3aed?style=flat-square" alt="20 MCP tools" />
  <img src="https://img.shields.io/badge/Tests-Vitest%20%2B%20Playwright-22c55e?style=flat-square" alt="Vitest and Playwright" />
</p>

<p>
  <a href="https://app.openplan3d.com"><b>Open the app</b></a> ·
  <a href="docs/user-guide.md"><b>User guide</b></a> ·
  <a href="#windows-installer"><b>Windows installer</b></a> ·
  <a href="android/README.md"><b>Android</b></a> ·
  <a href="docs/agent-bridge.md"><b>MCP</b></a>
</p>

<sub>Español · English · Português · Deutsch · Français · 日本語 · 한국어 · 简体中文</sub>

<p>
  <img src="docs/assets/openplan3d-pro-showcase.gif" alt="OpenPlan3D Pro animated 2D and 3D showcase" width="86%" />
</p>

**No mandatory account · Local-first privacy · Enhanced fork of [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)**

</div>

---

## What OpenPlan3D Pro adds

OpenPlan3D Pro builds on the open-source [OpenPlan3D](https://github.com/laanlabs/openPlan3D) editor and adds a complete architecture, renovation and industrial workflow: on-site measuring, 2D/3D modelling, technical documentation, budgeting and AI automation.

### Professional suite

| Area | Capability |
|---|---|
| **Universal laser measurement** | Direct **Web Bluetooth (BLE)** connection to **Leica DISTO**, **Bosch GLM/PLR**, generic BLE laser meters and **REEKON (HID)**, plus a built-in simulator. Pick a wall and update its length with every shot. |
| **Walk-and-Draw + Bowditch closure** | Draw while walking the site with consecutive laser readings and close the polygon by distributing error with the **Bowditch** method. |
| **Pro Suite** | Phased renovation (existing, demolition, new work), **budget** with unit rates, tax and waste, **shopping list**, **solar study** on an interactive map, **IFC4**, **PDF dossier** and professional sheets. |
| **Auto-furnishing** | Layout proposals that respect doors, windows and walkways, plus a shopping list synced with the budget. |
| **Brand catalogs** | Real products from **IKEA, Leroy Merlin, JYSK, Maisons du Monde and Sklum** with SKU, estimated price, 2D drawing, procedural 3D model and SVG thumbnail. |
| **MCP for agents** | Local bridge (`npm run mcp:stdio` or `/agent-bridge/mcp`) letting an AI agent read and edit the open plan: walls, openings, furniture, catalogs and budget, with one Undo step per operation. |
| **Industrial warehouses** | Parametric generator for logistics warehouses, workshops and clear-span halls up to 60 × 40 m and 14 m high, with roofs, frames, sectional doors, clerestory windows and an optional office. |

### Editor and library

- **2D drafting** with straight and curved walls, independent endpoint heights, doors, windows, columns, stairs, smart guides, grid and snapping.
- **Real-time 3D view** with first-person walkthrough, direct editing, CC0 photographic materials, shadows, sun and presentation rendering.
- **Home library** with more than 30 wall and floor textures, **radiators** and a growing collection of kitchen, bathroom, laundry, climate, entry, safety and pet equipment.
- **Presentation** with Watercolor, Modern color, Blueprint and Nordic pastel styles; export to PNG, SVG, DXF, PDF and IFC4.
- **Full interface in 8 languages**: Spanish, English, Portuguese, German, French, Japanese, Korean and Chinese.
- **Local-first**: projects live in the browser (IndexedDB) and need no account or server to work.

---

## Languages and stack

| Language / technology | Role |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white) | Editor core, geometry, catalog, budget, IFC4, MCP and strict typing. |
| ![JavaScript](https://img.shields.io/badge/JavaScript-ESM-f7df1e?style=flat-square&logo=javascript&logoColor=black) | Build tooling, catalog scripts and the Node.js MCP bridge. |
| ![Svelte](https://img.shields.io/badge/Svelte%205%20%2B%20SvelteKit%203-ff3e00?style=flat-square&logo=svelte&logoColor=white) | Reactive interface with runes (`$state`, `$derived`, `$effect`) and server routes. |
| ![Kotlin](https://img.shields.io/badge/Kotlin%20%2B%20ARCore-7f52ff?style=flat-square&logo=kotlin&logoColor=white) | Android MVP app that captures a room with ARCore and hands the plan to the web editor. |
| ![C#](https://img.shields.io/badge/C%23%20%2B%20XAML-512bd4?style=flat-square&logo=dotnet&logoColor=white) | WPF installer for Windows: extracts the app, creates shortcuts and registers uninstall. |
| ![HTML5](https://img.shields.io/badge/HTML5%20Canvas%20%2F%20SVG-e34f26?style=flat-square&logo=html5&logoColor=white) | 2D editor, presentation sheets, vector symbols and SVG export. |
| ![Three.js](https://img.shields.io/badge/Three.js%20%2F%20WebGL-000000?style=flat-square&logo=three.js&logoColor=white) | 3D engine, procedural models, solar shadows and experimental path tracing. |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS%204-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white) | Responsive interface with light and dark themes. |
| **Vite 8 · Vitest · Playwright · Oxlint** | Build, unit tests, E2E tests and linting. |

**Current version:** `0.9.0-pro` · **License:** MIT · **Main platforms:** Web and Windows; iOS and Android companion apps.

---

## 2D ↔ 3D gallery

<p align="center">
  <img src="docs/assets/plans/plan1_2d.jpg" alt="2D plan" width="48%" />
  <img src="docs/assets/plans/plan1_3d.jpg" alt="3D view" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan4_2d.jpg" alt="Detailed 2D plan" width="48%" />
  <img src="docs/assets/plans/plan4_3d.jpg" alt="Detailed 3D view" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan5_2d.jpg" alt="Architectural layout in 2D" width="48%" />
  <img src="docs/assets/plans/plan5_3d.jpg" alt="3D preview" width="48%" />
</p>

---

## Companion apps

### iOS

Scan rooms with iPhone **LiDAR** (or AR mode) and transfer the editable plan to the web editor in one tap.

<p align="center">
  <img src="docs/assets/ios/ios_home.png" alt="iOS app — home" width="24%" />
  <img src="docs/assets/ios/ios_editor.png" alt="iOS app — editing" width="24%" />
  <img src="docs/assets/ios/ios_plan.png" alt="iOS app — area calculation" width="24%" />
  <img src="docs/assets/ios/ios_3d.png" alt="iOS app — 3D view" width="24%" />
</p>

### Android

The Android companion app lives in [`android/`](android/README.md). It measures one room with **ARCore** (floor corners; no LiDAR or RoomPlan) and sends the same handoff JSON to the web editor. It is an MVP of one room per capture: editing, openings, furniture and export happen in the web editor.

<p align="center">
  <img src="docs/assets/android/android-review.png" alt="Android app — room review" width="28%" />
</p>

---

## Quick start

Requires **Node.js 24** (see [`.nvmrc`](.nvmrc)):

```bash
git clone https://github.com/urtziDV/OpenPlan3D-Pro.git
cd OpenPlan3D-Pro
npm ci
npm run dev
```

Open **[http://localhost:5173](http://localhost:5173)**.

<a id="development-checks"></a>

### Development commands

```bash
npm run lint                       # Oxlint
npm run check                      # svelte-check + SvelteKit sync
npm test                           # Unit tests (Vitest)
npm run test:browser               # E2E tests (Playwright)
npm run catalog:check              # Catalog inventory
npm run file-size                  # Per-file size budget
npm run mcp:stdio                  # Stdio MCP server
NODE_ENV=production npm run build  # Production build
```

### Windows installer

The WPF installer is self-contained (no .NET required on the target machine): it packages the app, creates shortcuts with the OpenPlan3D Pro icon and registers uninstall. The installed app uses **Node.js 24**.

```powershell
node tooling/build-installer.mjs
```

It produces `dist/OpenPlan3D-Pro-Setup-v0.9.0.exe`. Building it requires **Node.js 24** and the **.NET 10 SDK**.

---

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `V` | Select |
| `W` | Draw walls |
| `D` | Place a door |
| `T` | Text label |
| `M` / `N` | Measure distance / Dimension |
| `H` | Pan the canvas |
| `R` | Rotate selected furniture |
| `Tab` | Switch 2D / 3D |
| `F` / `Shift+F` | Fit everything / Fit selection |
| `G` / `S` | Grid / Snap step |
| `Del` / `Backspace` | Delete selection |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo |
| `Ctrl+C` / `Ctrl+V` | Copy / Paste |
| `Ctrl+Shift+V` | Paste properties |
| `Ctrl+S` | Save project |

---

## Documentation

- [Spanish README](README.md)
- [User guide](docs/user-guide.md)
- [Project package format v1](docs/project-package-v1.md)
- [Handoff format v1](docs/handoff-format-v1.md)
- [Local MCP bridge](docs/agent-bridge.md)
- [Android app](android/README.md)
- [Contributing guide](CONTRIBUTING.md)
- [Coding agent notes](AGENTS.md)
- [Original repository](https://github.com/laanlabs/openPlan3D)

---

## Contributing

1. **Fork** the repository.
2. Create a branch: `git checkout -b feat/my-improvement`.
3. Run `npm run lint`, `npm run check`, `npm test` and, for visual changes, `npm run test:browser`.
4. Open a **Pull Request** with a clear description and screenshots when relevant.

---

## License

Distributed under the [MIT License](LICENSE). Based on [OpenPlan3D](https://github.com/laanlabs/openPlan3D).

<p align="center">
  <strong>OpenPlan3D Pro · From drawing to build.</strong>
</p>
