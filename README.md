<div align="center">

# 🏗️ OpenPlan3D Pro

**Editor de planos 2D/3D open source de nivel profesional — viviendas, reformas y naves industriales**

Diseña en 2D, mide con láser Bluetooth en obra, visualiza en 3D en tiempo real, calcula presupuestos, haz estudios solares sobre mapa interactivo y genera láminas de gran formato o modelos IFC4 directamente desde tu navegador.

<p>
  <a href="README.md"><img src="https://img.shields.io/badge/Idioma-Espa%C3%B1ol-blue?style=for-the-badge" alt="Español" /></a>
  <a href="README.en.md"><img src="https://img.shields.io/badge/Language-English-lightgrey?style=for-the-badge" alt="English" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/Versi%C3%B3n-v0.9.0--pro-0f172a?style=flat-square" alt="Versión v0.9.0-pro" />
  <img src="https://img.shields.io/badge/Licencia-MIT-16a34a?style=flat-square" alt="Licencia MIT" />
  <img src="https://img.shields.io/badge/Node.js-24%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24+" />
  <img src="https://img.shields.io/badge/SvelteKit-3-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="SvelteKit 3" />
  <img src="https://img.shields.io/badge/Svelte-5-ff3e00?style=flat-square&logo=svelte&logoColor=white" alt="Svelte 5" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?style=flat-square&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/MCP-20_herramientas-7c3aed?style=flat-square" alt="MCP 20 herramientas" />
  <img src="https://img.shields.io/badge/Tests-Vitest_%2B_Playwright-22c55e?style=flat-square" alt="Vitest y Playwright" />
</p>

<p>
  <img src="docs/assets/openplan3d-pro-showcase.gif" alt="Demostración animada 2D y 3D de OpenPlan3D Pro" width="88%" />
</p>

**Sin cuenta obligatoria · Privacidad local · Fork mejorado de [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)**

[Características Pro](#-novedades-de-openplan3d-pro) · [Galería](#-galería-2d--3d) · [Stack tecnológico](#-lenguajes-y-stack-tecnológico) · [Inicio rápido](#-inicio-rápido) · [Atajos](#-atajos-de-teclado) · [Documentación](#-documentación-y-enlaces)

</div>

---

## 🖼️ Galería 2D ↔ 3D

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

## 🚀 Novedades de OpenPlan3D Pro

Este fork amplía el editor base [OpenPlan3D](https://github.com/laanlabs/openPlan3D) con flujos profesionales de arquitectura, reforma, industria e integración con IA:

| Área | Funcionalidad |
|---|---|
| 📏 **Medición Láser Universal** | Conexión directa por **Web Bluetooth (BLE)** con **Leica DISTO**, **Bosch GLM/PLR**, láseres genéricos BLE chinos (`FFE0`/`FFF0`/`FFB0`/Nordic UART) y **REEKON (HID)**, además de simulador integrado. Selecciona una pared y actualiza su longitud al instante con cada disparo. |
| 🚶 **Walk-and-Draw + Cierre Bowditch** | Dibuja estancias caminando por la obra tomando medidas láser consecutivas y cierra automáticamente el polígono compensando el error geométrico mediante el método de **Bowditch**. |
| 🤖 **Servidor MCP (20 herramientas)** | Puente MCP en vivo (`npm run mcp:stdio` / `/agent-bridge/mcp`) para que agentes de IA lean y editen el plano abierto en tiempo real (un paso de Deshacer por acción): crear muros, puertas, ventanas, **amueblar automáticamente**, buscar en catálogos de marcas y más. |
| 🧱 **Fases de Reforma** | Gestiona **Estado actual**, **Demoliciones** y **Reforma / Obra nueva** sobre muros, puertas y ventanas con vistas filtradas y cómputo automático de longitudes y superficies. |
| 💰 **Presupuesto y Dossier PDF** | Motor de mediciones y presupuesto por partidas con precios unitarios editables, merma configurable, IVA, **exportación CSV** y **Dossier PDF multipágina**. Totalmente localizado en los 8 idiomas. |
| 🛋️ **Auto-Amueblamiento y Lista de la Compra** | Propuestas automáticas (`auto_furnish_room`) con 2–3 distribuciones que respetan puertas, ventanas y zonas de paso. Panel de **Lista de la compra** con subtotales por estancia, precios y enlaces de compra sincronizados con el presupuesto. |
| 🏪 **Catálogo de Marcas Reales (80 SKUs)** | Artículos de **IKEA, Leroy Merlin, JYSK, Maisons du Monde y Sklum** con referencias, precios estimados, **dibujo 2D arquitectónico propio**, **modelo 3D procedural Three.js** y miniaturas SVG reales. |
| ⚡ **Simbología Técnica MEP (+30 símbolos)** | Ampliación profesional de **Electricidad**, **Fontanería**, **Climatización (HVAC)** y **Telecom y Seguridad** en formato 2D vectorial compatible con SVG y DXF. |
| 🏭 **Naves Industriales** | Generador paramétrico de **naves logísticas**, **talleres industriales** y **naves diáfanas** (hasta 60×40 m y 14 m de altura), con cubiertas a dos aguas, un agua o plana, pórticos de pilares, portones seccionales, ventanas altas y oficina opcional. Incluye el nuevo conjunto **`Industrial`** (12 equipos 2D/3D: carretilla, camión, muelle de carga, puente grúa, cantiléver, silo, compresor, etc.). |
| ☀️ **Estudio Solar con Mapa Interactivo** | Cálculo astronómico real de **altitud**, **acimut** y sombras en 2D/3D. Incluye selector sobre **mapa interactivo** (OpenStreetMap + **Satélite** Esri) sin API key, búsqueda de direcciones (Nominatim), pegado directo de enlaces de **Google Maps** o coordenadas, geolocalización y vector dorado de acimut solar. |
| 🏢 **Exportación BIM / IFC4** | Exportación estándar ISO 16739 **`.ifc` (IFC4 STEP)** lista para abrir en Revit, ArchiCAD, FreeCAD o BlenderBIM. |
| 🖨️ **Impresión Gran Formato y Cajetín ISO** | Formatos **A4, A3, A2, A1, A0, Letter, Legal, Tabloid y Arch D**, cajetín técnico profesional con cuadro de superficies y escala gráfica, 6 vistas (`planta`, `cotas`, `MEP`, `reforma`, `alzados`, `multivista`) y **soporte multi-planta** (todas en una lámina o PDF multipágina). |
| 🎨 **Lámina / Render 2D** | Estilos de presentación profesionales (*Acuarela*, *Color moderno*, *Blueprint*, *Pastel nórdico*) con exportación PNG/PDF de alta calidad y soporte opcional para renderizado IA. |
| 🪜 **Escaleras de 1 peldaño** | Permite crear escalones individuales (`mín. 1 peldaño`) para entradas, desniveles o cambios de cota. |
| 🌍 **8 Idiomas completos** | Interfaz, presupuestos, estudio solar, catálogo y etiquetas en **Español, Inglés, Portugués, Alemán, Francés, Japonés, Coreano y Chino**. |

---

## 🛠️ Capacidades del Editor Base

- **Dibujo arquitectónico 2D**: muros rectos y curvos con alturas independientes en extremos (`startHeight` / `endHeight`), ajuste automático a rejilla, guías inteligentes, puertas (abatible, doble, corredera, francesa, empotrada, plegable, hueco, garaje), ventanas, pilares redondos/cuadrados y escaleras (recta, L, U, caracol).
- **Vista 3D en tiempo real (`Tab`)**: edición directa en 3D, recorrido en primera persona (*walkthrough*), materiales fotográficos CC0 (madera, mármol, ladrillo, hormigón, vinilo, alfombra…), iluminación y sombras dinámicas.
- **Exportación**: `SVG`, `DXF` (AutoCAD), `PDF` (escalado + dossier), `PNG`, `IFC4`, `JSON`, `CSV`, paquete ZIP compatible con iOS e intercambio con [OpenLandscape3D](https://openlandscape3d.com), [OpenKitchen3D](https://openkitchen3d.com) y [OpenCatio3D](https://opencatio3d.com).
- **Importación**: `JSON`, escaneos LiDAR de **Apple RoomPlan** (`.json`/`.zip`, incluyendo fusión de varias plantas), imágenes de fondo y paquetes ZIP nativos.
- **Historial y seguridad**: deshacer/rehacer por gestos agrupados, guardado automático local en IndexedDB y copias de versiones restaurables.

---

## 💻 Lenguajes y Stack Tecnológico

| Tecnología / Lenguaje | Rol en el proyecto |
|---|---|
| ![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=flat-square&logo=typescript&logoColor=white) | Lógica principal, motor geométrico, presupuesto, IFC4, MCP y tipado estricto |
| ![Svelte](https://img.shields.io/badge/Svelte_5_%2B_SvelteKit_3-ff3e00?style=flat-square&logo=svelte&logoColor=white) | Interfaz reactiva con Runes (`$state`, `$derived`, `$effect`) y rutas de servidor |
| ![Three.js](https://img.shields.io/badge/Three.js_%2F_WebGL-000000?style=flat-square&logo=three.js&logoColor=white) | Motor 3D, modelos procedurales, sombras solares y *path tracing* experimental |
| ![HTML5](https://img.shields.io/badge/HTML5_Canvas_2D_%2F_SVG-e34f26?style=flat-square&logo=html5&logoColor=white) | Editor 2D, renderizado de planos de presentación, iconos vectoriales y exportación SVG |
| ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white) | Diseño moderno y responsive adaptado a ventanas sin scroll horizontal |
| ![JavaScript](https://img.shields.io/badge/Node.js_24_%2F_ESM-339933?style=flat-square&logo=node.js&logoColor=white) | Tooling, puente `mcp-stdio.mjs`, scripts de verificación y servidor SSR |
| **Vite 8** | Empaquetado ultrarrápido y HMR en desarrollo |
| **jsPDF · dxf-writer · JSZip** | Generación de PDF/dossiers, planos CAD DXF y paquetes ZIP |
| **Vitest · Playwright · Oxlint** | Pruebas unitarias, E2E multi-navegador y linting de alta velocidad |

---

## 📱 App iOS complementaria

Escanea estancias con LiDAR en iPhone (o modo AR) y transfiere el plano editable al editor web con un toque:

<p align="center">
  <img src="docs/assets/ios/ios_home.png" alt="App iOS — inicio" width="24%" />
  <img src="docs/assets/ios/ios_editor.png" alt="App iOS — edición" width="24%" />
  <img src="docs/assets/ios/ios_plan.png" alt="App iOS — cálculo de áreas" width="24%" />
  <img src="docs/assets/ios/ios_3d.png" alt="App iOS — vista 3D" width="24%" />
</p>

## 🤖 App Android (MVP)

La app compañera Android está en [`android/`](android/README.md). Mide una estancia con **ARCore**
(esquinas del suelo, sin LiDAR ni RoomPlan) y envía el mismo JSON de handoff al editor web. El
editor web funciona igual en Android; esta app añade la captura con la cámara del móvil. Es un MVP
de una estancia por captura: la edición, los huecos, el mobiliario y la exportación se hacen en la web.

<p align="center">
  <img src="docs/assets/android/android-review.png" alt="App Android — revisión de la estancia" width="28%" />
</p>

---

## ⚡ Inicio rápido

Requiere **Node.js 24** (ver [`.nvmrc`](.nvmrc)):

```bash
# Clonar el repositorio
git clone https://github.com/urtziDV/OpenPlan3D-Pro.git
cd OpenPlan3D-Pro

# Instalar dependencias
npm ci

# Iniciar el servidor de desarrollo
npm run dev
```

Abre **[http://localhost:5173](http://localhost:5173)** en tu navegador.

### Comandos de desarrollo y verificación

```bash
npm run lint                 # Oxlint (0 advertencias / 0 errores)
npm run check                # svelte-check + sincronización SvelteKit
npm test                     # Suite de pruebas unitarias (Vitest)
npm run file-size            # Control de tamaño máximo por archivo
npm run mcp:stdio            # Servidor MCP por stdio para agentes IA
NODE_ENV=production npm run build   # Compilación de producción
npm run test:browser         # Pruebas E2E con Playwright
```

---

## ⌨️ Atajos de teclado

| Atajo | Acción |
|---|---|
| `V` | Herramienta de selección |
| `W` | Dibujar paredes |
| `D` | Colocar puerta |
| `T` | Etiqueta de texto |
| `M` / `N` | Medir distancia / Cota |
| `H` | Desplazar lienzo (mano) |
| `R` | Rotar mobiliario seleccionado |
| `Tab` | Alternar vista 2D / 3D |
| `F` / `Shift+F` | Encuadrar todo / Encuadrar selección |
| `G` / `S` | Rejilla / Paso de ajuste |
| `Supr` / `Retroceso` | Eliminar elemento(s) seleccionado(s) |
| `Ctrl+Z` / `Ctrl+Y` | Deshacer / Rehacer |
| `Ctrl+C` / `Ctrl+V` | Copiar / Pegar |
| `Ctrl+Shift+V` | Pegar propiedades |
| `Ctrl+S` | Guardar proyecto |

---

## 📚 Documentación y enlaces

- **English version:** [README.en.md](README.en.md)
- **Guía de usuario:** [docs/user-guide.md](docs/user-guide.md)
- **Formato de paquete v1:** [docs/project-package-v1.md](docs/project-package-v1.md)
- **Formato de intercambio v1:** [docs/handoff-format-v1.md](docs/handoff-format-v1.md)
- **Puente MCP local:** [docs/agent-bridge.md](docs/agent-bridge.md)
- **Guía de contribución:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Notas para agentes de código:** [AGENTS.md](AGENTS.md)
- **Repositorio original (upstream):** [laanlabs/openPlan3D](https://github.com/laanlabs/openPlan3D)

---

## 🤝 Contribuir

1. Haz un **fork** del repositorio.
2. Crea una rama: `git checkout -b feat/mi-mejora`.
3. Ejecuta `npm run lint`, `npm run check`, `npm test` y verifica tu cambio.
4. Abre un **Pull Request** con una descripción clara y capturas de pantalla si incluye cambios visuales.

---

## 📄 Licencia

Distribuido bajo la [Licencia MIT](LICENSE). Basado en [OpenPlan3D](https://github.com/laanlabs/openPlan3D).

<p align="center">
  <b>Hecho con ❤️ para arquitectos, interioristas, ingenieros y cualquier persona que necesite diseñar un plano.</b>
</p>
