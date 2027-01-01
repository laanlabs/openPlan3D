<div align="center">

<img src="static/icon-512.png" alt="OpenPlan3D Pro" width="132" />

# OpenPlan3D Pro

### Del plano a la obra, en 2D y 3D.

**Editor arquitectónico open source para viviendas, reformas y naves industriales.**<br />
Dibuja en 2D, mide en obra con láser Bluetooth, visualiza en 3D en tiempo real, presupuesta, estudia el sol y exporta a IFC4 desde el navegador.

<p>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-2563eb?style=for-the-badge" alt="Español" /></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-64748b?style=for-the-badge" alt="English" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Versi%C3%B3n-0.9.0--pro-0f172a?style=flat-square" alt="Versión 0.9.0-pro" />
  <img src="https://img.shields.io/badge/Licencia-MIT-16a34a?style=flat-square" alt="Licencia MIT" />
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 6" />
  <img src="https://img.shields.io/badge/Svelte-5%20%2B%20SvelteKit-3-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5 y SvelteKit 3" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind-CSS%204-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Kotlin-Android-7f52ff?style=flat-square&logo=kotlin&logoColor=white" alt="Kotlin / Android" />
  <img src="https://img.shields.io/badge/C%23%20%2B%20XAML-Instalador-512bd4?style=flat-square&logo=dotnet&logoColor=white" alt="C# y XAML" />
  <img src="https://img.shields.io/badge/MCP-20%20herramientas-7c3aed?style=flat-square" alt="20 herramientas MCP" />
  <img src="https://img.shields.io/badge/Tests-Vitest%20%2B%20Playwright-22c55e?style=flat-square" alt="Vitest y Playwright" />
</p>

<p>
  <a href="https://app.openplan3d.com"><b>Abrir la app</b></a> ·
  <a href="docs/user-guide.md"><b>Guía de usuario</b></a> ·
  <a href="#instalador-windows"><b>Instalador Windows</b></a> ·
  <a href="android/README.md"><b>Android</b></a> ·
  <a href="docs/agent-bridge.md"><b>MCP</b></a>
</p>

<sub>Español · English · Português · Deutsch · Français · 日本語 · 한국어 · 简体中文</sub>

<p>
  <img src="docs/assets/openplan3d-pro-showcase.gif" alt="Demostración animada 2D y 3D de OpenPlan3D Pro" width="86%" />
</p>

**Sin cuenta obligatoria · Privacidad local · Fork mejorado de [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)**

</div>

---

## Qué aporta OpenPlan3D Pro

OpenPlan3D Pro parte del editor open source [OpenPlan3D](https://github.com/laanlabs/openPlan3D) y añade un flujo completo de arquitectura, reforma e industria: medición en obra, modelado 2D/3D, documentación técnica, presupuesto y automatización con IA.

### Suite profesional

| Área | Capacidad |
|---|---|
| **Medición láser universal** | Conexión directa por **Web Bluetooth (BLE)** con **Leica DISTO**, **Bosch GLM/PLR**, láseres BLE genéricos y **REEKON (HID)**, además de simulador integrado. Selecciona una pared y actualiza su longitud con cada disparo. |
| **Walk-and-Draw + cierre Bowditch** | Dibuja caminando por la obra con medidas láser consecutivas y cierra el polígono compensando el error mediante el método de **Bowditch**. |
| **Suite Pro** | Reforma por fases (estado actual, demoliciones, obra nueva), **presupuesto** con precios unitarios, IVA y merma, **lista de la compra**, **estudio solar** con mapa interactivo, **IFC4**, **dossier PDF** y láminas profesionales. |
| **Auto-amueblamiento** | Propuestas de distribución que respetan puertas, ventanas y zonas de paso; incluye lista de compra sincronizada con el presupuesto. |
| **Catálogo de marcas** | Productos reales de **IKEA, Leroy Merlin, JYSK, Maisons du Monde y Sklum** con referencia, precio estimado, dibujo 2D, modelo 3D procedural y miniatura SVG. |
| **MCP para agentes** | Puente local (`npm run mcp:stdio` o `/agent-bridge/mcp`) para que un agente de IA lea y edite el plano abierto: muros, huecos, mobiliario, catálogos y presupuesto, con un paso de Deshacer por operación. |
| **Naves industriales** | Generador paramétrico de naves logísticas, talleres y naves diáfanas de hasta 60 × 40 m y 14 m de altura, con cubiertas, pórticos, portones, ventanas altas y oficina opcional. |

### Editor y biblioteca

- **Dibujo 2D** con muros rectos y curvos, alturas independientes en cada extremo, puertas, ventanas, pilares, escaleras, guías inteligentes, rejilla y snapping.
- **Vista 3D en tiempo real** con recorrido en primera persona, edición directa, materiales fotográficos CC0, sombras, sol y renderizado de presentación.
- **Biblioteca doméstica** con más de 30 texturas de pared y suelo, **radiadores** y una colección creciente de equipamiento para cocina, baño, lavandería, climatización, entrada, seguridad y mascotas.
- **Presentación** con estilos Acuarela, Color moderno, Blueprint y Pastel nórdico; exportación a PNG, SVG, DXF, PDF e IFC4.
- **Interfaz completa en 8 idiomas**: español, inglés, portugués, alemán, francés, japonés, coreano y chino.
- **Local-first**: los proyectos viven en el navegador (IndexedDB) y no requieren cuenta ni servidor para trabajar.

---

## Lenguajes y stack

| Lenguaje / tecnología | Uso en el proyecto |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white) | Núcleo del editor, geometría, catálogo, presupuesto, IFC4, MCP y tipado estricto. |
| ![JavaScript](https://img.shields.io/badge/JavaScript-ESM-f7df1e?style=flat-square&logo=javascript&logoColor=black) | Herramientas de build, scripts de catálogo y puente MCP en Node.js. |
| ![Svelte](https://img.shields.io/badge/Svelte%205%20%2B%20SvelteKit%203-ff3e00?style=flat-square&logo=svelte&logoColor=white) | Interfaz reactiva con runes (`$state`, `$derived`, `$effect`) y rutas de servidor. |
| ![Kotlin](https://img.shields.io/badge/Kotlin%20%2B%20ARCore-7f52ff?style=flat-square&logo=kotlin&logoColor=white) | App Android MVP para capturar una estancia con ARCore y enviar el handoff al editor web. |
| ![C#](https://img.shields.io/badge/C%23%20%2B%20XAML-512bd4?style=flat-square&logo=dotnet&logoColor=white) | Instalador WPF para Windows: extrae la app, crea accesos directos y registra la desinstalación. |
| ![HTML5](https://img.shields.io/badge/HTML5%20Canvas%20%2F%20SVG-e34f26?style=flat-square&logo=html5&logoColor=white) | Editor 2D, láminas de presentación, símbolos vectoriales y exportación SVG. |
| ![Three.js](https://img.shields.io/badge/Three.js%20%2F%20WebGL-000000?style=flat-square&logo=three.js&logoColor=white) | Motor 3D, modelos procedurales, sombras solares y path tracing experimental. |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS%204-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white) | Interfaz responsive y temas claro/oscuro. |
| **Vite 8 · Vitest · Playwright · Oxlint** | Build, pruebas unitarias, pruebas E2E y linting. |

**Versión actual:** `0.9.0-pro` · **Licencia:** MIT · **Plataforma principal:** Web y Windows; apps complementarias iOS y Android.

---

## Galería 2D ↔ 3D

<p align="center">
  <img src="docs/assets/plans/plan1_2d.jpg" alt="Plano 2D" width="48%" />
  <img src="docs/assets/plans/plan1_3d.jpg" alt="Vista 3D" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan4_2d.jpg" alt="Plano detallado 2D" width="48%" />
  <img src="docs/assets/plans/plan4_3d.jpg" alt="Vista 3D detallada" width="48%" />
</p>
<p align="center">
  <img src="docs/assets/plans/plan5_2d.jpg" alt="Distribución arquitectónica 2D" width="48%" />
  <img src="docs/assets/plans/plan5_3d.jpg" alt="Previsualización 3D" width="48%" />
</p>

---

## Apps complementarias

### iOS

Escanea estancias con **LiDAR** en iPhone (o modo AR) y transfiere el plano editable al editor web con un toque.

<p align="center">
  <img src="docs/assets/ios/ios_home.png" alt="App iOS — inicio" width="24%" />
  <img src="docs/assets/ios/ios_editor.png" alt="App iOS — edición" width="24%" />
  <img src="docs/assets/ios/ios_plan.png" alt="App iOS — cálculo de áreas" width="24%" />
  <img src="docs/assets/ios/ios_3d.png" alt="App iOS — vista 3D" width="24%" />
</p>

### Android

La app compañera Android está en [`android/`](android/README.md). Mide una estancia con **ARCore** (esquinas del suelo, sin LiDAR ni RoomPlan) y envía el mismo JSON de handoff al editor web. Es un MVP de una estancia por captura; la edición, los huecos, el mobiliario y la exportación se hacen en la web.

<p align="center">
  <img src="docs/assets/android/android-review.png" alt="App Android — revisión de la estancia" width="28%" />
</p>

---

## Inicio rápido

Requiere **Node.js 24** (ver [`.nvmrc`](.nvmrc)):

```bash
git clone https://github.com/urtziDV/OpenPlan3D-Pro.git
cd OpenPlan3D-Pro
npm ci
npm run dev
```

Abre **[http://localhost:5173](http://localhost:5173)**.

<a id="development-checks"></a>

### Comandos de desarrollo

```bash
npm run lint                       # Oxlint
npm run check                      # svelte-check + sincronización SvelteKit
npm test                           # Pruebas unitarias (Vitest)
npm run test:browser               # Pruebas E2E (Playwright)
npm run catalog:check              # Inventario del catálogo
npm run file-size                  # Presupuesto de tamaño por archivo
npm run mcp:stdio                  # Servidor MCP por stdio
NODE_ENV=production npm run build  # Compilación de producción
```

### Instalador Windows

El instalador WPF es autocontenido (no necesita .NET en el equipo de destino): empaqueta la aplicación, crea los accesos directos con el icono de OpenPlan3D Pro y registra la desinstalación. La aplicación instalada usa **Node.js 24**.

```powershell
node tooling/build-installer.mjs
```

Genera `dist/OpenPlan3D-Pro-Setup-v0.9.0.exe`. Para compilarlo se requiere **Node.js 24** y **.NET 10 SDK**.

---

## Atajos de teclado

| Atajo | Acción |
|---|---|
| `V` | Selección |
| `W` | Dibujar paredes |
| `D` | Colocar puerta |
| `T` | Etiqueta de texto |
| `M` / `N` | Medir distancia / Cota |
| `H` | Desplazar el lienzo |
| `R` | Rotar el mobiliario seleccionado |
| `Tab` | Alternar 2D / 3D |
| `F` / `Shift+F` | Encuadrar todo / Encuadrar selección |
| `G` / `S` | Rejilla / Paso de ajuste |
| `Supr` / `Retroceso` | Eliminar la selección |
| `Ctrl+Z` / `Ctrl+Y` | Deshacer / Rehacer |
| `Ctrl+C` / `Ctrl+V` | Copiar / Pegar |
| `Ctrl+Shift+V` | Pegar propiedades |
| `Ctrl+S` | Guardar proyecto |

---

## Documentación

- [English README](README.en.md)
- [Guía de usuario](docs/user-guide.md)
- [Formato de paquete v1](docs/project-package-v1.md)
- [Formato de intercambio v1](docs/handoff-format-v1.md)
- [Puente MCP local](docs/agent-bridge.md)
- [App Android](android/README.md)
- [Guía de contribución](CONTRIBUTING.md)
- [Notas para agentes de código](AGENTS.md)
- [Repositorio original](https://github.com/laanlabs/openPlan3D)

---

## Contribuir

1. Haz un **fork** del repositorio.
2. Crea una rama: `git checkout -b feat/mi-mejora`.
3. Ejecuta `npm run lint`, `npm run check`, `npm test` y, si el cambio es visual, `npm run test:browser`.
4. Abre un **Pull Request** con una descripción clara y capturas si corresponde.

---

## Licencia

Distribuido bajo la [Licencia MIT](LICENSE). Basado en [OpenPlan3D](https://github.com/laanlabs/openPlan3D).

<p align="center">
  <strong>OpenPlan3D Pro · Del plano a la obra.</strong>
</p>
