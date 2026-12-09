<script lang="ts">
  import { t, locale, type TranslationKey } from '$lib/i18n';
  import { furnitureName } from '$lib/i18n/furnitureNames';
  import { catalogCategoryLabels } from '$lib/i18n/catalogCategories';
  import { aiRenderLabels } from '$lib/i18n/aiRenderLabels';
  import { aiRenderMessage } from '$lib/i18n/aiRenderMessages';
  import { hasOpenModal } from '$lib/utils/modalDialog';
  import { onMount } from 'svelte';
  import { get } from 'svelte/store';
  import { openAISettings, setOpenAIModel } from '$lib/stores/aiKeys';
  import { generateOpenAIRenderImage, validateOpenAIConfig, getEffectiveModel, normalizeBaseUrl } from '$lib/utils/openaiClient';
  import OpenAIModelPicker from '$lib/components/ai/OpenAIModelPicker.svelte';
  import { activeFloor, currentProject, selectedElementId } from '$lib/stores/project';
  import { triggerTip } from '$lib/stores/onboarding.svelte';
  import type { Floor, Wall, Door, Window as Win, Stair, Point } from '$lib/models/types';
  import { getWallStartHeight, getWallEndHeight } from '$lib/models/types';
  import { wallColors, type WallColor } from '$lib/utils/materials';
  import { projectSettings, formatArea } from '$lib/stores/settings';
  import * as THREE from 'three';
  import { createRoomSlabGeometry } from '$lib/utils/roomSlabGeometry';
  import { roomHoles } from '$lib/utils/roomNesting';
  import { createSlopedBoxGeometry, mapWallUVs } from '$lib/utils/slopedWallGeometry';
  import { buildWallSegments, baseboardSegment, roomCeilingHeight, wallProfileSpans, wallPathProfile, pathOpening } from '$lib/utils/wallProfiles';
  import { doorFrameColor, doorOpeningSide, isDoorFrameColor, isGlazedDoor, pocketDoorTravel, swingLeaves } from '$lib/utils/doorStyle';
  import { assembleFloorStack, stackedFloorMaterial, stackedFloorOccludes, type StackedFloorsStyle } from '$lib/utils/floorStack';
  import { setFloorCameraPose } from '$lib/utils/floorCamera';
  import { orbitMouseButtons } from '$lib/utils/orbitMouseButtons';
  import { frameScene } from '$lib/utils/frameScene';
  import { updateOrbitDamping } from '$lib/utils/orbitDamping';
  import { portableRenderSceneJSON } from '$lib/utils/portableRenderScene';
  import { sceneSignature } from '$lib/utils/sceneSignature';
  import { stairRises, stairSpan } from '$lib/utils/stairLevels';
  import { groundWithOpenings, stairwellView } from '$lib/utils/stairwell';
  import { spiralRiserAngle, stairFlights } from '$lib/utils/stairPlanGeometry';
  import { framingContext, shouldFrameScene, type FramingContext } from '$lib/utils/sceneFraming';
  import { keepsViewpoint, raiseViewpoint } from '$lib/utils/floorViewKeeping';
  import { WalkthroughMotion } from '$lib/utils/walkthroughMotion';
  import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
  import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
  import { getCatalogItem, furnitureCatalog, furnitureCategories } from '$lib/utils/furnitureCatalog';
  import type { FurnitureDef } from '$lib/utils/furnitureCatalog';
  import { createWallHighlight } from '$lib/utils/wallHighlight';
  import { applyWallXray } from '$lib/utils/wallXray';
  import { disposeModel } from '$lib/utils/furnitureModelResources';
  import { ownColorCanvasTexture, refreshBackgroundTexture } from '$lib/utils/viewerTextures';
  import { gpuName, rememberShadowsLost, shadowsSupported } from '$lib/utils/viewerShadows';
  import { createFurnitureModelWithGLB, createPlacedFurnitureModel } from '$lib/utils/furnitureModelLoader';
  import { placedFurnitureY } from '$lib/utils/furnitureElevation';
  import { addFurniture } from '$lib/stores/project';
  import { statedRoomAreas } from '$lib/utils/statedRoomArea';
  import { detectRooms, resolveRoomGeometry, getRoomPolygon, roomCentroid, roomLabelPosition } from '$lib/utils/roomDetection';
  import { getMaterial } from '$lib/utils/materials';
  import { doorFrameBoxes, windowOuterBars } from '$lib/utils/openingFrames';
  import { DEPTH_ORDER, depthOffset, furnitureDepthOffsets } from '$lib/utils/depthOrder';
  import { columnGeometry } from '$lib/utils/columnGeometry';
  import { getWallTextureCanvas, getFloorTextureCanvas, setTextureLoadCallback } from '$lib/utils/textureGenerator';
  import { viewOnly } from '$lib/stores/viewOnly';
  import EditOverlay, { type EditOverlayMode, type EditViewer } from './EditOverlay.svelte';
  import { pickedElement, roomPickId, type PickTag } from '$lib/utils/viewerPicking';

  let container: HTMLDivElement;
  let renderer: THREE.WebGLRenderer;
  let scene: THREE.Scene;
  let camera: THREE.PerspectiveCamera;
  let controls: OrbitControls;

  // Dirty flag — only render when scene changes or camera moves
  let sceneDirty = true;
  let renderExportMessage = $state('');
  const renderExportLabels: Record<string, TranslationKey> = {
    "Exported neutral geometry for the local Blender worker. Textures and photo cameras are omitted.": "viewerExport.success",
    "The 3D scene is not ready.": "viewerExport.notReady",
    "Could not export the render scene.": "viewerExport.failed"
  };

  let viewerMounted = false;
  // The browser could not create a WebGL context: the view explains that instead of offering a viewer.
  let webglUnavailable = $state(false);
  let animId: number | undefined;
  function requestRender() {
    if (viewerMounted && animId === undefined) animId = requestAnimationFrame(animate);
  }
  function markSceneDirty() {
    sceneDirty = true;
    requestRender();
  }
  let pointerControls: PointerLockControls;
  let currentFloor = $state.raw<Floor | null>(null);
  let renderedSignature: string | null = null;
  let framedContext: FramingContext | null = null;
  let wallGroup: THREE.Group;

  // Raycasting for wall selection in 3D
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  const wallMeshMap = new Map<THREE.Object3D, string>(); // mesh → wallId
  let selectedWallId3D: string | null = null;
  const wallHighlight = createWallHighlight();

  // 3D Edit mode — enables click-to-select
  let editMode = $state(false);
  // Wall transparency toggle
  let wallsTransparent = $state(false);
  // Multi-floor stacking
  let showAllFloors = $state(false);
  // How the floors other than the active one are drawn while stacked (issue #130).
  let otherFloorsStyle = $state<StackedFloorsStyle>('translucent');
  const OTHER_FLOOR_STYLES: { style: StackedFloorsStyle; label: TranslationKey }[] = [
    { style: 'translucent', label: 'viewerNav.otherFloorsTranslucent' },
    { style: 'solid', label: 'viewerNav.otherFloorsSolid' },
  ];
  function setOtherFloorsStyle(style: StackedFloorsStyle) {
    otherFloorsStyle = style;
    // The scene signature includes the style, so this rebuilds without refitting the camera.
    rebuildScene();
  }
  let activeFloorElevation = $state(0);
  let sceneGround: THREE.Mesh;
  /** How far beyond the model's bounds a double-click on bare ground still sets the orbit centre, in cm. */
  const ORBIT_PICK_MARGIN = 500;
  /** The site's paved floor just above the ground, and both surfaces' uncut geometry and size. An opening
   *  on the active floor swaps in copies with it cut out. */
  let siteFloor: THREE.Mesh;
  let plainGround: THREE.BufferGeometry, plainSiteFloor: THREE.BufferGeometry;
  const GROUND_SIZE = 40000, SITE_FLOOR_SIZE = 4000;
  // Stacked geometry uses the same floor levels as the 2D reference layer.

  // Walkthrough mode
  let walkthroughMode = $state(false);
  let walkthroughMouseUnavailable = $state(false);
  const walkthroughMotion = new WalkthroughMotion();
  let moveSpeed = $state(800);
  let sprintSpeed = $state(1600);
  let eyeHeight = $state(160); // cm

  // Lighting controls state
  let lightingPanelOpen = $state(false);
  let sunAzimuth = $state(135);      // 0-360 degrees
  let sunElevation = $state(60);     // 0-90 degrees
  let ambientIntensity = $state(0.35);
  let timeOfDay = $state<'morning' | 'noon' | 'evening' | 'night' | null>(null);

  // Light references
  let ambientLight: THREE.AmbientLight;
  let hemiLight: THREE.HemisphereLight;
  let sunLight: THREE.DirectionalLight;
  let fillLight: THREE.DirectionalLight;
  let rimLight: THREE.DirectionalLight;
  let skyCanvas: HTMLCanvasElement;
  let skyTexture: THREE.CanvasTexture;

  // Interior Camera placement
  let cameraPlacementMode = $state(false);
  let interiorCamera: THREE.PerspectiveCamera | null = null;
  let cameraHelper: THREE.Group | null = null;
  let cameraPosition = $state<{ x: number; y: number; z: number }>({ x: 0, y: 160, z: 0 });
  let cameraLookAt = $state<{ x: number; y: number; z: number }>({ x: 100, y: 120, z: 0 });
  let cameraFOV = $state(90);
  let cameraHeight = $state(160);
  let cameraPreviewOpen = $state(false);
  let cameraPreviewCanvas = $state<HTMLCanvasElement | null>(null);
  let cameraPreviewRenderer: THREE.WebGLRenderer | null = null;
  let previewAnimId: number | undefined;
  let cameraPlaced = $state(false);
  let cameraDragMode = $state<'position' | 'lookat' | null>(null);
  let cameraYaw = $state(0);   // degrees, 0 = initial direction
  let cameraPitch = $state(0); // degrees, negative = look down, positive = look up
  let cameraBaseDir = { x: 1, z: 0 }; // normalized direction from position to lookAt
  let cameraPreviewDirty = $state(false);
  let cameraXrayWalls = $state(false);
  let previewDragStart: { x: number; y: number; yaw: number; pitch: number } | null = null;
  let aiRenderOpen = $state(false);
  let aiRendering = $state(false);
  let aiRenderResult = $state<string | null>(null);
  let aiRenderError = $state<string | null>(null);
  let aiRenderStyle = $state('photorealistic');
  let aiRenderLighting = $state('natural daylight');
  let aiRenderMood = $state('warm and inviting');
  let aiRenderExtra = $state('');
  const STYLE_OPTIONS = ['photorealistic', 'architectural visualization', 'interior design magazine', 'minimalist', 'scandinavian', 'industrial', 'mid-century modern', 'luxury'];
  const LIGHTING_OPTIONS = ['natural daylight', 'warm afternoon', 'golden hour', 'soft ambient', 'dramatic shadows', 'bright and airy', 'moody evening', 'studio lighting'];
  const MOOD_OPTIONS = ['warm and inviting', 'clean and modern', 'cozy', 'elegant', 'rustic charm', 'sophisticated', 'relaxed', 'vibrant'];
  let aiProvider = $state<'gemini' | 'openai'>('gemini');
  let aiModel = $state('gemini-2.5-flash-image');
  const AI_MODELS = [
    { id: 'gemini-2.5-flash-image', name: 'Nano Banana (2.5 Flash)', desc: 'viewerAI.modelFast' as TranslationKey },
    { id: 'gemini-3-pro-image-preview', name: 'Nano Banana Pro (3 Pro)', desc: 'viewerAI.modelBest' as TranslationKey },
  ];
  let openaiModel = $state('');
  let renderController: AbortController | null = null;

  function cancelAIRender() {
    if (!renderController) return;
    renderController.abort(); renderController = null; aiRendering = false;
    aiRenderError = 'Request cancelled. The provider may still finish and charge for work already started.';
  }

  function saveRenderModel() {
    try { setOpenAIModel(openaiModel); }
    catch { aiRenderError = 'Browser storage is unavailable. This model will be used for this render only.'; }
  }

  function providerDestination(): string {
    try { return normalizeBaseUrl($openAISettings.baseUrl); }
    catch { return $t('viewerAI.invalidProvider'); }
  }

  function buildAIPrompt(): string {
    let prompt = `Transform this interior 3D floor plan render into a ${aiRenderStyle} image. `;
    prompt += `Lighting: ${aiRenderLighting}. Mood: ${aiRenderMood}. `;
    prompt += `Keep the exact same room geometry, furniture placement, and camera angle. `;
    prompt += `Add realistic materials, textures, shadows, and reflections. `;
    prompt += `Make walls, floors, and furniture look like real materials (wood, fabric, metal, etc). `;
    if (aiRenderExtra.trim()) prompt += aiRenderExtra.trim() + ' ';
    prompt += `Do NOT change the room layout, furniture positions, or camera perspective.`;
    return prompt;
  }

  /** Capture scene from interior camera as base64 PNG */
  function captureSceneBase64(width: number, height: number): string {
    updateInteriorCamera();
    const offRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    offRenderer.setSize(width, height);
    offRenderer.shadowMap.enabled = shadowsAllowed(offRenderer);
    offRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    offRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    try {
      return withInteriorScene(() => {
        offRenderer.render(scene, interiorCamera!);
        return offRenderer.domElement.toDataURL('image/png');
      }, false);
    } finally {
      releaseRenderer(offRenderer);
    }
  }

  async function runAIRender() {
    if (!scene || !interiorCamera || aiRendering) return;
    const controller = new AbortController();
    renderController = controller; aiRendering = true;
    aiRenderResult = null; aiRenderError = null;
    try {
      const result = aiProvider === 'gemini' ? await runGeminiRender(controller.signal) : await runOpenAIRender(controller.signal);
      if (renderController === controller) aiRenderResult = result;
    } catch (error) {
      if (renderController === controller) aiRenderError = error instanceof Error ? error.message : 'Rendering failed.';
    } finally {
      if (renderController === controller) { aiRendering = false; renderController = null; }
    }
  }

  async function runGeminiRender(signal: AbortSignal): Promise<string> {
    const geminiKey = localStorage.getItem('o3d_gemini_key');
    if (!geminiKey) {
      throw new Error('Please add your Gemini API key in Settings → AI first.');
    }

    const imageDataUrl = captureSceneBase64(1024, 576);
    const base64Image = imageDataUrl.split(',')[1];
    const prompt = buildAIPrompt();

    const requestBody: any = {
      contents: [{
        parts: [
          { inlineData: { mimeType: 'image/png', data: base64Image } },
          { text: prompt }
        ]
      }],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
      }
    };
    requestBody.generationConfig.imageConfig = { aspectRatio: '16:9' };

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${aiModel}:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`API error: ${response.status} — ${err}`);
    }

    const data = await response.json();
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const imagePart = parts.find((p: any) => p.inlineData?.mimeType?.startsWith('image/'));
    if (imagePart) {
      return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
    } else {
      const textPart = parts.find((p: any) => p.text && !p.thought);
      throw new Error(textPart?.text || 'No image returned. Try a different model or prompt.');
    }
  }

  async function runOpenAIRender(signal: AbortSignal): Promise<string> {
    const config = { ...get(openAISettings), model: openaiModel };
    validateOpenAIConfig(config);
    const imageDataUrl = captureSceneBase64(1024, 576);
    return generateOpenAIRenderImage(config, imageDataUrl.split(',')[1], buildAIPrompt(), fetch, signal);
  }

  function downloadAIRender() {
    if (!aiRenderResult) return;
    const link = document.createElement('a');
    const projectName = get(currentProject)?.name ?? 'floorplan';
    link.download = `${projectName}-ai-render.png`;
    link.href = aiRenderResult;
    link.click();
  }

  /** Move camera in the XZ plane relative to current facing direction.
   *  forward/right are in camera-local space (forward = facing dir, right = perpendicular). */
  function moveCameraRelative(forward: number, right: number) {
    const yawRad = cameraYaw * Math.PI / 180;
    const cos = Math.cos(yawRad);
    const sin = Math.sin(yawRad);
    // Current facing direction (rotated baseDir by yaw)
    const fwdX = cameraBaseDir.x * cos - cameraBaseDir.z * sin;
    const fwdZ = cameraBaseDir.x * sin + cameraBaseDir.z * cos;
    // Right is perpendicular to forward in XZ
    const rightX = -fwdZ;
    const rightZ = fwdX;
    const dx = fwdX * forward + rightX * right;
    const dz = fwdZ * forward + rightZ * right;
    cameraPosition = { ...cameraPosition, x: cameraPosition.x + dx, z: cameraPosition.z + dz };
    updateCameraMarkerFromState();
    cameraPreviewDirty = true;
  }

  /** Rebuild the 3D camera marker to match current yaw/pitch/position state */
  function updateCameraMarkerFromState() {
    const yawRad = cameraYaw * Math.PI / 180;
    const cos = Math.cos(yawRad);
    const sin = Math.sin(yawRad);
    const dirX = cameraBaseDir.x * cos - cameraBaseDir.z * sin;
    const dirZ = cameraBaseDir.x * sin + cameraBaseDir.z * cos;
    const lookDist = 200;
    createCameraMarker(
      new THREE.Vector3(cameraPosition.x, 0, cameraPosition.z),
      new THREE.Vector3(cameraPosition.x + dirX * lookDist, 0, cameraPosition.z + dirZ * lookDist)
    );
  }

  function createCameraMarker(pos: THREE.Vector3, lookAt: THREE.Vector3) {
    if (cameraHelper) {
      clearGroup(cameraHelper);
      wallGroup.remove(cameraHelper);
    }
    cameraHelper = new THREE.Group();
    cameraHelper.userData.renderExclude = true;
    cameraHelper.name = 'interior_camera';

    // Camera body — small box
    const bodyGeo = new THREE.BoxGeometry(20, 15, 25);
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.3, metalness: 0.5 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.copy(pos);
    body.position.y = cameraHeight;
    cameraHelper.add(body);

    // Lens — cylinder
    const lensGeo = new THREE.CylinderGeometry(6, 8, 10, 8);
    const lensMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.1, metalness: 0.7 });
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.rotation.z = Math.PI / 2;
    const dir = new THREE.Vector3().subVectors(lookAt, pos).normalize();
    lens.position.copy(pos);
    lens.position.y = cameraHeight;
    lens.position.add(dir.clone().multiplyScalar(17));
    lens.lookAt(lookAt.x, cameraHeight, lookAt.z);
    lens.rotateX(Math.PI / 2);
    cameraHelper.add(lens);

    // Direction line
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(pos.x, cameraHeight, pos.z),
      new THREE.Vector3(lookAt.x, cameraHeight * 0.75, lookAt.z)
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0x3b82f6, linewidth: 2 });
    const line = new THREE.Line(lineGeo, lineMat);
    cameraHelper.add(line);

    // FOV cone wireframe
    const halfFov = (cameraFOV / 2) * Math.PI / 180;
    const coneLen = 150;
    const coneW = Math.tan(halfFov) * coneLen;
    const conePoints = [
      new THREE.Vector3(pos.x, cameraHeight, pos.z),
      new THREE.Vector3(pos.x + dir.x * coneLen + dir.z * coneW, cameraHeight, pos.z + dir.z * coneLen - dir.x * coneW),
      new THREE.Vector3(pos.x, cameraHeight, pos.z),
      new THREE.Vector3(pos.x + dir.x * coneLen - dir.z * coneW, cameraHeight, pos.z + dir.z * coneLen + dir.x * coneW),
    ];
    const coneGeo = new THREE.BufferGeometry().setFromPoints(conePoints);
    const coneLine = new THREE.LineSegments(coneGeo, new THREE.LineBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.6 }));
    cameraHelper.add(coneLine);

    // Target marker — small sphere
    const targetGeo = new THREE.SphereGeometry(5, 8, 8);
    const targetMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.3 });
    const target = new THREE.Mesh(targetGeo, targetMat);
    target.position.set(lookAt.x, cameraHeight * 0.75, lookAt.z);
    cameraHelper.add(target);

    cameraHelper.position.y = activeFloorElevation;
    wallGroup.add(cameraHelper);
    markSceneDirty();
  }

  function updateInteriorCamera() {
    if (!interiorCamera) {
      interiorCamera = new THREE.PerspectiveCamera(cameraFOV, 16 / 9, 1, 5000);
    }
    interiorCamera.fov = cameraFOV;

    // Apply yaw (horizontal) and pitch (vertical) rotation to base direction
    const yawRad = cameraYaw * Math.PI / 180;
    const pitchRad = cameraPitch * Math.PI / 180;
    const cos = Math.cos(yawRad);
    const sin = Math.sin(yawRad);
    const dirX = cameraBaseDir.x * cos - cameraBaseDir.z * sin;
    const dirZ = cameraBaseDir.x * sin + cameraBaseDir.z * cos;
    const lookDist = 500;
    const lookY = cameraHeight + Math.tan(pitchRad) * lookDist;

    setFloorCameraPose(interiorCamera, activeFloorElevation,
      { x: cameraPosition.x, y: cameraHeight, z: cameraPosition.z },
      { x: cameraPosition.x + dirX * lookDist, y: lookY, z: cameraPosition.z + dirZ * lookDist });
    interiorCamera.updateProjectionMatrix();
  }

  /** Fade walls with their baseboards, doors and windows, and ceilings (the meshes
   *  buildWalls flags userData.xray) for the x-ray preview; room contents keep their
   *  look. Every faded material is restored exactly when x-ray is switched off. */
  let restoreWallsXray: (() => void) | null = null;
  function setWallsXray(xray: boolean) {
    restoreWallsXray?.();
    restoreWallsXray = xray && wallGroup ? applyWallXray(wallGroup) : null;
  }

  function captureInteriorPhoto() {
    if (!scene || !interiorCamera) return;
    updateInteriorCamera();

    // Create high-res offscreen renderer
    const width = 1920;
    const height = 1080;
    const offRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
    offRenderer.setSize(width, height);
    offRenderer.setPixelRatio(1);
    offRenderer.shadowMap.enabled = shadowsAllowed(offRenderer);
    offRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
    offRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    offRenderer.toneMappingExposure = 1.0;

    let dataUrl: string;
    try {
      dataUrl = withInteriorScene(() => {
        offRenderer.render(scene, interiorCamera!);
        return offRenderer.domElement.toDataURL('image/png');
      });
    } finally {
      releaseRenderer(offRenderer);
    }

    // Download
    const link = document.createElement('a');
    const projectName = get(currentProject)?.name ?? 'floorplan';
    link.download = `${projectName}-interior-photo.png`;
    link.href = dataUrl;
    link.click();
  }

  /** Set once this page's viewer lost its context while drawing shadows; its other renderers then skip them too. */
  let shadowsLostHere = false;
  /** When the viewer's renderer started drawing shadow maps. */
  let shadowsStartedAt = 0;

  function shadowsAllowed(target: THREE.WebGLRenderer): boolean {
    return !shadowsLostHere && shadowsSupported(gpuName(target.getContext()));
  }

  /** A driver that drops the context while drawing shadow maps drops it again on every restore, and Chrome then
   *  blocks WebGL for the site, so this page draws without shadows from now on. Only an early or repeated loss is
   *  remembered on the device, as memory pressure or a GPU reset can drop any context once. A backgrounded tab
   *  losing its context is no sign. */
  function onContextLost() {
    if (document.visibilityState !== 'visible' || !renderer.shadowMap.enabled) return;
    renderer.shadowMap.enabled = false;
    shadowsLostHere = true;
    rememberShadowsLost(performance.now() - shadowsStartedAt);
  }

  function releaseRenderer(target: THREE.WebGLRenderer) {
    try { target.dispose(); }
    finally { target.forceContextLoss(); }
  }

  function releaseCameraPreview() {
    if (previewAnimId !== undefined) cancelAnimationFrame(previewAnimId);
    previewAnimId = undefined;
    if (cameraPreviewRenderer) {
      releaseRenderer(cameraPreviewRenderer);
      cameraPreviewRenderer = null;
    }
  }

  function attachCameraPreview(canvas: HTMLCanvasElement) {
    cameraPreviewCanvas = canvas;
    cameraPreviewDirty = true;
    return { destroy() {
      releaseCameraPreview();
      cameraPreviewCanvas = null;
    } };
  }

  function closeCamera() {
    cancelAIRender();
    releaseCameraPreview();
    cameraPreviewOpen = cameraPlaced = cameraPlacementMode = false;
    previewDragStart = null;
    if (cameraHelper) {
      clearGroup(cameraHelper);
      cameraHelper.removeFromParent();
      cameraHelper = null;
    }
    interiorCamera = null;
    aiRenderOpen = false; aiRenderResult = null; aiRenderError = null;
    markSceneDirty();
  }

  /** All temporary presentation changes are restored even if rendering fails. */
  function withInteriorScene<T>(render: () => T, xray = cameraXrayWalls): T {
    const helperVisible = cameraHelper?.visible ?? true;
    const sprites = new Map<THREE.Sprite, boolean>();
    scene.traverse(obj => {
      if (obj instanceof THREE.Sprite) { sprites.set(obj, obj.visible); obj.visible = false; }
    });
    try {
      if (cameraHelper) cameraHelper.visible = false;
      if (xray) setWallsXray(true);
      return render();
    } finally {
      if (xray) setWallsXray(false);
      if (cameraHelper) cameraHelper.visible = helperVisible;
      for (const [sprite, visible] of sprites) sprite.visible = visible;
    }
  }

  function renderCameraPreview() {
    if (!cameraPreviewCanvas || !scene) return;
    updateInteriorCamera();
    if (!interiorCamera) return;

    if (!cameraPreviewRenderer) {
      cameraPreviewRenderer = new THREE.WebGLRenderer({ canvas: cameraPreviewCanvas, antialias: true, alpha: false });
      cameraPreviewRenderer.shadowMap.enabled = shadowsAllowed(cameraPreviewRenderer);
      cameraPreviewRenderer.shadowMap.type = THREE.PCFSoftShadowMap;
      cameraPreviewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
      cameraPreviewRenderer.toneMappingExposure = 1.0;
      cameraPreviewRenderer.setSize(384, 216);
      cameraPreviewRenderer.setPixelRatio(1);
    }
    withInteriorScene(() => cameraPreviewRenderer!.render(scene, interiorCamera!));
    cameraPreviewDirty = false;
  }

  // Cancel pending callbacks when the panel disappears or another update wins.
  $effect(() => {
    if (cameraPreviewDirty && cameraPreviewCanvas && cameraPlaced) {
      previewAnimId = requestAnimationFrame(() => {
        previewAnimId = undefined;
        updateCameraMarkerFromState();
        renderCameraPreview();
      });
      return () => {
        if (previewAnimId !== undefined) cancelAnimationFrame(previewAnimId);
        previewAnimId = undefined;
      };
    }
  });

  // 3D Furniture Placement
  let furniturePlacementMode = $state(false);
  let furniturePickerOpen = $state(false);
  let selectedCatalogId = $state<string | null>(null);
  let furniturePickerCategory = $state<string>('Living Room');
  let ghostGroup: THREE.Group | null = null;
  let floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0); // y=0 plane
  let ghostIntersection = new THREE.Vector3();

  const TIME_PRESETS = {
    morning: { azimuth: 90, elevation: 25, ambient: 0.3, sunColor: 0xffe0a0, sunIntensity: 0.8, skyTop: '#f5a86c', skyMid: '#fdd89b', skyHorizon: '#ffe8c0', hemiSky: '#fdd89b', hemiGround: '#9b8060' },
    noon:    { azimuth: 180, elevation: 80, ambient: 0.45, sunColor: 0xffffff, sunIntensity: 1.2, skyTop: '#3a7bd5', skyMid: '#87ceeb', skyHorizon: '#c8e8f8', hemiSky: '#87ceeb', hemiGround: '#8b7355' },
    evening: { azimuth: 270, elevation: 15, ambient: 0.2, sunColor: 0xff8040, sunIntensity: 0.6, skyTop: '#2d1b69', skyMid: '#c84e3c', skyHorizon: '#f4a460', hemiSky: '#c84e3c', hemiGround: '#4a3520' },
    night:   { azimuth: 0, elevation: 5, ambient: 0.08, sunColor: 0x8899cc, sunIntensity: 0.15, skyTop: '#0a0a2e', skyMid: '#141432', skyHorizon: '#1a1a3e', hemiSky: '#141432', hemiGround: '#0a0a15' },
  };

  function updateSunPosition() {
    if (!sunLight) return;
    const azRad = (sunAzimuth * Math.PI) / 180;
    const elRad = (sunElevation * Math.PI) / 180;
    const dist = 1500;
    sunLight.position.set(
      dist * Math.cos(elRad) * Math.sin(azRad),
      dist * Math.sin(elRad),
      dist * Math.cos(elRad) * Math.cos(azRad)
    );
    markSceneDirty();
  }

  function updateAmbientIntensity() {
    if (ambientLight) ambientLight.intensity = ambientIntensity;
    markSceneDirty();
  }

  function updateSkyGradient(topColor: string, midColor: string, horizonColor: string) {
    if (!skyCanvas || !skyTexture) return;
    const cx = skyCanvas.getContext('2d')!;
    const grad = cx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.4, midColor);
    grad.addColorStop(0.55, horizonColor);
    grad.addColorStop(0.7, '#d4cfc4');
    grad.addColorStop(1.0, '#b8b0a0');
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 4, 512);
    refreshBackgroundTexture(skyTexture);
  }

  function applyTimePreset(preset: 'morning' | 'noon' | 'evening' | 'night') {
    const p = TIME_PRESETS[preset];
    timeOfDay = preset;
    sunAzimuth = p.azimuth;
    sunElevation = p.elevation;
    ambientIntensity = p.ambient;
    updateSunPosition();
    updateAmbientIntensity();
    if (sunLight) {
      sunLight.color.set(p.sunColor);
      sunLight.intensity = p.sunIntensity;
    }
    if (hemiLight) {
      hemiLight.color.set(p.hemiSky);
      hemiLight.groundColor.set(p.hemiGround);
      hemiLight.intensity = preset === 'night' ? 0.1 : 0.4;
    }
    if (fillLight) fillLight.intensity = preset === 'night' ? 0.05 : 0.4;
    if (rimLight) rimLight.intensity = preset === 'night' ? 0.05 : 0.25;
    updateSkyGradient(p.skyTop, p.skyMid, p.skyHorizon);
    // The main view redraws for the new lights; an open interior preview redraws only when asked.
    if (cameraPlaced) cameraPreviewDirty = true;
  }

  const WALL_THICKNESS = 15;
  const BASEBOARD_HEIGHT = 8;

  // Create a canvas-based floor texture
  function createFloorTexture(): THREE.CanvasTexture {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const cx = c.getContext('2d')!;
    // Hardwood pattern
    cx.fillStyle = '#c4a882';
    cx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 32) {
      for (let x = 0; x < size; x += 64) {
        const offset = (y / 32) % 2 === 0 ? 0 : 32;
        cx.fillStyle = y % 64 < 32 ? '#b89b72' : '#d4b892';
        cx.fillRect(x + offset, y, 62, 30);
        cx.strokeStyle = '#a08060';
        cx.lineWidth = 0.5;
        cx.strokeRect(x + offset, y, 62, 30);
      }
    }
    const tex = ownColorCanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(10, 10);
    return tex;
  }

  function exitWalkthroughMode() {
    walkthroughMode = false;
    controls.enabled = true;
    walkthroughMotion.reset();
    markSceneDirty();

    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (hasOpenModal()) return;
    // ESC exits edit mode
    if (event.code === 'Escape' && editMode && !walkthroughMode) {
      if (furniturePlacementMode) {
        furniturePlacementMode = false;
        furniturePickerOpen = false;
        selectedCatalogId = null;
        removeGhostPreview();
        return;
      }
      // 3D editing: Escape first stops a drag or clears the selection; pressed again it leaves edit mode.
      if (editOverlay?.escape()) return;
      editMode = false;
      selectedElementId.set(null);
      return;
    }
    if (!walkthroughMode) return;
    if (event.code === 'Escape') { exitWalkthroughMode(); return; }
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey
      || isWalkthroughField(event.target)) return;
    if (walkthroughMotion.setKey(event.code, true, event.repeat)) {
      event.preventDefault();
      wakeWalkthrough();
    }
  }

  function onKeyUp(event: KeyboardEvent) {
    walkthroughMotion.setKey(event.code, false);
    wakeWalkthrough();
  }

  function wakeWalkthrough() {
    if (walkthroughMode && walkthroughMotion.active) {
      walkthroughMotion.startClock(performance.now());
      requestRender();
    }
  }

  function resetWalkthroughInput() {
    walkthroughMotion.reset();
  }

  function isWalkthroughField(target: EventTarget | null) {
    return target instanceof HTMLElement && (target.isContentEditable
      || Boolean(target.closest('input, textarea, select')));
  }

  function onWalkthroughFocus(event: FocusEvent) {
    if (hasOpenModal() || isWalkthroughField(event.target)) resetWalkthroughInput();
  }

  function init() {
    scene = new THREE.Scene();

    // Sky dome — hemisphere with gradient texture mapped inside
    skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4; skyCanvas.height = 512;
    const cx = skyCanvas.getContext('2d')!;
    const grad = cx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#4a90d9');
    grad.addColorStop(0.3, '#87ceeb');
    grad.addColorStop(0.5, '#b8ddf0');
    grad.addColorStop(0.55, '#f0ece4');
    grad.addColorStop(0.7, '#d4cfc4');
    grad.addColorStop(1.0, '#b8b0a0');
    cx.fillStyle = grad;
    cx.fillRect(0, 0, 4, 512);
    skyTexture = ownColorCanvasTexture(skyCanvas);
    // Use as scene background (maps onto equirectangular projection)
    skyTexture.mapping = THREE.EquirectangularReflectionMapping;
    scene.background = skyTexture;

    // Ground plane — textured concrete with grid overlay
    const groundSize = GROUND_SIZE;
    const groundGeo = new THREE.PlaneGeometry(groundSize, groundSize);
    plainGround = groundGeo;
    // Generate a subtle concrete texture with grid
    const groundCanvas = document.createElement('canvas');
    groundCanvas.width = 1024; groundCanvas.height = 1024;
    const gctx = groundCanvas.getContext('2d')!;
    // Base concrete color with noise
    gctx.fillStyle = '#c8c2b8';
    gctx.fillRect(0, 0, 1024, 1024);
    // Add subtle noise for concrete feel
    for (let i = 0; i < 30000; i++) {
      const nx = Math.random() * 1024;
      const ny = Math.random() * 1024;
      const v = 180 + Math.random() * 30;
      gctx.fillStyle = `rgba(${v},${v-5},${v-12},0.15)`;
      gctx.fillRect(nx, ny, 2, 2);
    }
    // Grid lines every 128px (= 500cm real-world at current repeat)
    gctx.strokeStyle = 'rgba(0,0,0,0.08)';
    gctx.lineWidth = 1;
    const gridStep = 128;
    for (let x = 0; x <= 1024; x += gridStep) {
      gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, 1024); gctx.stroke();
    }
    for (let y = 0; y <= 1024; y += gridStep) {
      gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(1024, y); gctx.stroke();
    }
    // Thicker lines every 4 grid cells (= 2000cm / 20m)
    gctx.strokeStyle = 'rgba(0,0,0,0.15)';
    gctx.lineWidth = 2;
    for (let x = 0; x <= 1024; x += gridStep * 4) {
      gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, 1024); gctx.stroke();
    }
    for (let y = 0; y <= 1024; y += gridStep * 4) {
      gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(1024, y); gctx.stroke();
    }
    const groundTex = ownColorCanvasTexture(groundCanvas);
    groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
    groundTex.repeat.set(groundSize / 4000, groundSize / 4000);
    const groundMat = new THREE.MeshStandardMaterial({
      map: groundTex,
      roughness: 0.92,
      metalness: 0
    });
    Object.assign(groundMat, depthOffset(DEPTH_ORDER.ground));
    const ground = new THREE.Mesh(groundGeo, groundMat);
    sceneGround = ground;
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -1;
    ground.receiveShadow = true;
    scene.add(ground);

    // A 1 cm near plane cannot separate the floor layers (0, 0.5, 1 cm) from 40 m away.
    camera = new THREE.PerspectiveCamera(50, container.clientWidth / container.clientHeight, 5, 20000);
    camera.position.set(800, 600, 800);

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      // WebGL is off, blocked or unsupported in this browser, and three has logged the error. Release
      // the scene built so far; onMount then starts nothing that needs a renderer.
      skyTexture.dispose();
      clearGroup(scene);
      webglUnavailable = true;
      return false;
    }
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    // three.js keeps the scene for a restored context (a mobile GPU reset, say); it only needs a frame.
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', markSceneDirty);
    renderer.shadowMap.enabled = shadowsAllowed(renderer);
    shadowsStartedAt = performance.now();
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.domElement.dataset.plan3dCanvas = 'true';
    container.appendChild(renderer.domElement);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 100, 0);
    controls.maxPolarAngle = Math.PI / 2.05;
    // A pinch can dolly by an infinite factor; at radius 0 every later pinch would scale nothing.
    controls.minDistance = 1;
    // Mark dirty when orbit controls move the camera
    controls.addEventListener('change', markSceneDirty);

    // Click-to-select walls via raycasting
    let pointerDownPos = { x: 0, y: 0 };
    renderer.domElement.addEventListener('pointerdown', (e) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    });
    renderer.domElement.addEventListener('pointerup', (e) => {
      // Only select in edit mode, and only if mouse didn't move much (not a drag/orbit)
      if (!editMode) return;
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return;
      if (walkthroughMode) return;

      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);

      // Camera placement mode: first click = position, second click = look-at target
      if (cameraPlacementMode) {
        const hit = new THREE.Vector3();
        if (activeFloorHit(hit)) {
          if (!cameraPlaced) {
            // First click: place camera position
            cameraPosition = { x: hit.x, y: cameraHeight, z: hit.z };
            cameraLookAt = { x: hit.x + 200, y: cameraHeight * 0.75, z: hit.z };
            cameraBaseDir = { x: 1, z: 0 };
            cameraYaw = 0;
            cameraPitch = 0;
            cameraPlaced = true;
            updateInteriorCamera();
            createCameraMarker(new THREE.Vector3(hit.x, 0, hit.z), new THREE.Vector3(hit.x + 200, 0, hit.z));
            cameraPreviewOpen = true;
            cameraPreviewDirty = true;
          } else {
            // Second click: set look-at direction
            cameraLookAt = { x: hit.x, y: cameraHeight * 0.75, z: hit.z };
            const dx = hit.x - cameraPosition.x;
            const dz = hit.z - cameraPosition.z;
            const len = Math.sqrt(dx * dx + dz * dz) || 1;
            cameraBaseDir = { x: dx / len, z: dz / len };
            cameraYaw = 0;
            cameraPitch = 0;
            updateInteriorCamera();
            createCameraMarker(
              new THREE.Vector3(cameraPosition.x, 0, cameraPosition.z),
              new THREE.Vector3(hit.x, 0, hit.z)
            );
            cameraPlacementMode = false;
            cameraPreviewDirty = true;
          }
        }
        return;
      }

      // Furniture placement mode: place on floor
      if (furniturePlacementMode && selectedCatalogId) {
        raycaster.setFromCamera(mouse, camera);
        const hit = new THREE.Vector3();
        if (activeFloorHit(hit)) {
          // Convert 3D (x, z) to 2D (x, y)
          const pos2D = { x: hit.x, y: hit.z };
          addFurniture(selectedCatalogId, pos2D);
          // Scene will rebuild via store subscription
        }
        return;
      }

      // The nearest selectable element; a solid stacked floor in front hides it, so the click stops there.
      editOverlay?.select(pickAlongRay()?.tag ?? null);
    });

    // Double-click: orbit around the clicked point. Camera and target move by the same offset,
    // so the view direction and distance stay the same.
    // A placement click turns its mode off before the dblclick arrives, so note the mode when the press starts.
    let orbitPickBlocked = false;
    renderer.domElement.addEventListener('pointerdown', () => {
      orbitPickBlocked = walkthroughMode || cameraPlacementMode || furniturePlacementMode;
    });
    renderer.domElement.addEventListener('dblclick', (e) => {
      if (orbitPickBlocked || walkthroughMode || cameraPlacementMode || furniturePlacementMode) return;
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      // Skip labels and anything hidden or excluded from the rendered model (ceilings).
      const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && !o.userData.renderExclude && shown(o.parent));
      // Translucent stacked floors are see-through for picking, as for selection and placement.
      const seeThrough = (o: THREE.Object3D) => o.userData.stackedFloor && otherFloorsStyle === 'translucent';
      const hit = raycaster.intersectObjects(wallGroup.children, true)
        .find(i => !(i.object instanceof THREE.Sprite) && shown(i.object) && !seeThrough(i.object));
      let point = hit?.point ?? null;
      if (!point) {
        // Off the model, the floor plane runs to the horizon: only orbit around ground near the plan.
        const near = new THREE.Box3().setFromObject(wallGroup).expandByScalar(ORBIT_PICK_MARGIN);
        point = raycaster.ray.intersectPlane(floorPlane, new THREE.Vector3());
        if (point && (near.isEmpty() || !near.containsPoint(point.clone().setY(near.min.y)))) point = null;
      }
      if (!point) return;
      orbitGlide = { position: camera.position.clone(), target: controls.target.clone(), offset: point.sub(controls.target), start: performance.now() };
      requestRender();
    });
    controls.addEventListener('start', () => { orbitGlide = null; });

    // Hover highlight in edit mode
    let hoveredMesh: THREE.Mesh | null = null;
    renderer.domElement.addEventListener('mousemove', (e) => {
      // Furniture placement ghost preview
      if (editMode && furniturePlacementMode && selectedCatalogId) {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const hit = new THREE.Vector3();
        if (activeFloorHit(hit)) {
          if (!ghostGroup) {
            createGhostPreview(selectedCatalogId);
          }
          if (ghostGroup) {
            // A new item takes its catalog default height above the floor, as placement will save it.
            ghostGroup.position.set(hit.x, hit.y + placedFurnitureY({ catalogId: selectedCatalogId, scale: { x: 1, y: 1, z: 1 } }), hit.z);
            ghostGroup.visible = true;
          }
        } else if (ghostGroup) {
          ghostGroup.visible = false;
        }
        markSceneDirty();
        renderer.domElement.style.cursor = 'crosshair';
        return;
      } else if (ghostGroup?.visible) {
        ghostGroup.visible = false;
        markSceneDirty();
      }

      if (!editMode) {
        if (hoveredMesh) { hoveredMesh = null; renderer.domElement.style.cursor = ''; }
        return;
      }
      renderer.domElement.style.cursor = 'pointer';
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      // The nearest selectable element decides the cursor; only walls show the paint bucket.
      const picked = pickAlongRay();
      const hit = picked?.tag.kind === 'wall' ? picked.hit : undefined;
      if (hit && hit.object !== hoveredMesh) {
        hoveredMesh = hit.object as THREE.Mesh;
        renderer.domElement.style.cursor = 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="%23fff" stroke="%23000" stroke-width="1.5" d="M16.56 8.94L7.62 0 6.21 1.41l2.38 2.38-5.15 5.15a1.49 1.49 0 0 0 0 2.12l5.5 5.5a1.49 1.49 0 0 0 2.12 0l5.5-5.5a1.49 1.49 0 0 0 0-2.12zM5.21 10L10 5.21 14.79 10H5.21zM19 11.5s-2 2.17-2 3.5a2 2 0 1 0 4 0c0-1.33-2-3.5-2-3.5z"/></svg>') + '") 2 22, pointer';
      } else if (!hit) {
        hoveredMesh = null;
        renderer.domElement.style.cursor = editMode ? (picked ? editOverlay?.cursor(picked.tag) ?? 'pointer' : 'crosshair') : '';
      }
    });

    // Initialize PointerLock controls for walkthrough mode
    pointerControls = new PointerLockControls(camera, renderer.domElement);
    pointerControls.addEventListener('change', markSceneDirty);

    // Keyboard event listeners for walkthrough
    document.addEventListener('keydown', onKeyDown, false);
    document.addEventListener('keyup', onKeyUp, false);
    window.addEventListener('blur', resetWalkthroughInput);
    document.addEventListener('visibilitychange', resetWalkthroughInput);
    document.addEventListener('focusin', onWalkthroughFocus);

    // ESC key to exit walkthrough mode
    pointerControls.addEventListener('unlock', () => {
      if (walkthroughMode) {
        exitWalkthroughMode();
      }
    });

    // Lights — improved multi-source setup
    ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);
    hemiLight = new THREE.HemisphereLight(0x87ceeb, 0x8b7355, 0.4);
    scene.add(hemiLight);

    // Key light (sun)
    sunLight = new THREE.DirectionalLight(0xfff8e7, 1.0);
    sunLight.position.set(500, 1200, 800);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 1024;
    sunLight.shadow.mapSize.height = 1024;
    sunLight.shadow.camera.left = -1500;
    sunLight.shadow.camera.right = 1500;
    sunLight.shadow.camera.top = 1500;
    sunLight.shadow.camera.bottom = -1500;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Fill light — softer, opposite side to reduce harsh shadows
    fillLight = new THREE.DirectionalLight(0xc8d8f0, 0.4);
    fillLight.position.set(-600, 800, -400);
    scene.add(fillLight);

    // Rim/back light for depth
    rimLight = new THREE.DirectionalLight(0xffe4c4, 0.25);
    rimLight.position.set(-200, 600, 1000);
    scene.add(rimLight);

    // Textured floor
    const floorTex = createFloorTexture();
    const floorGeo = new THREE.PlaneGeometry(SITE_FLOOR_SIZE, SITE_FLOOR_SIZE);
    plainSiteFloor = floorGeo;
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, side: THREE.DoubleSide, roughness: 0.8, ...depthOffset(DEPTH_ORDER.basePlane) });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    siteFloor = floorMesh;
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.5;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    wallGroup = new THREE.Group();
    scene.add(wallGroup);
    return true;
  }

  /** Where the pointer ray meets the active floor's plane, unless a solid stacked floor hides that spot. */
  function activeFloorHit(target: THREE.Vector3): boolean {
    if (!raycaster.ray.intersectPlane(floorPlane, target)) return false;
    if (otherFloorsStyle !== 'solid') return true;
    const distance = raycaster.ray.origin.distanceTo(target);
    return !stackedFloorOccludes(raycaster.intersectObjects(wallGroup.children, false), distance, otherFloorsStyle);
  }

  // ── 3D object editing ──────────────────────────────────────────────────────────────────────
  // Selection outline, gizmo handles, drags and the Delete/Undo keys live in EditOverlay.svelte;
  // the maths is in utils/viewerPicking.ts, viewerGizmo.ts and viewerOverlay.ts. This file only
  // tags what it builds (userData.pick), asks what a ray reaches, and tells the overlay when a
  // frame was drawn or the scene rebuilt.
  let editOverlay = $state.raw<ReturnType<typeof EditOverlay>>();
  /** Set once the renderer exists: the overlay needs the canvas when it mounts. */
  let editReady = $state(false);
  let editOverlayMode = $derived<EditOverlayMode>(walkthroughMode ? 'walk' : !editMode ? 'view'
    : cameraPlacementMode || furniturePlacementMode || $viewOnly ? 'busy' : 'edit');
  // Look (stores/viewOnly.ts): no 3D Edit Mode. Placing the interior camera changes nothing on the plan and stays.
  $effect(() => {
    if (!$viewOnly || !editMode || cameraPlacementMode) return;
    editMode = false;
    furniturePlacementMode = false;
    furniturePickerOpen = false;
    selectedCatalogId = null;
    removeGhostPreview();
    selectedElementId.set(null);
  });

  /** The nearest selectable element along the raycaster's current ray (labels are looked through). */
  function pickAlongRay() {
    const hits = raycaster.intersectObjects(wallGroup.children, true).filter(hit => !(hit.object instanceof THREE.Sprite));
    return pickedElement(hits, { style: otherFloorsStyle, wallsTransparent });
  }

  /** A door or window is many scene objects. Each loop pass names its opening here first; whatever was
   *  added since the previous call then belongs to the previous opening, whichever way that pass ended. */
  let openParts: { from: number; tag: PickTag } | null = null;
  function partsOf(tag: PickTag | null) {
    if (openParts) for (let i = openParts.from; i < wallGroup.children.length; i++) wallGroup.children[i].userData.pick = openParts.tag;
    openParts = tag && { from: wallGroup.children.length, tag };
  }

  const editViewer: EditViewer = {
    camera: () => camera, canvas: () => renderer.domElement, root: () => wallGroup,
    floorY: () => activeFloorElevation, controls: () => controls, render: markSceneDirty,
    pick(clientX, clientY) {
      const rect = renderer.domElement.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouse, camera);
      const picked = pickAlongRay();
      return picked && { tag: picked.tag, point: picked.hit.point };
    },
  };
  // ── end of 3D object editing ───────────────────────────────────────────────────────────────

  function createGhostPreview(catalogId: string) {
    removeGhostPreview();
    const cat = getCatalogItem(catalogId);
    if (!cat || cat.symbol) return;
    const model = createFurnitureModelWithGLB(catalogId, cat, markSceneDirty, { ghost: true });
    model.visible = false;
    ghostGroup = model;
    scene.add(ghostGroup);
  }

  function removeGhostPreview() {
    if (ghostGroup) {
      scene.remove(ghostGroup);
      disposeModel(ghostGroup);
      ghostGroup = null;
      markSceneDirty();
    }
  }

  function autoCenterCamera() {
    orbitGlide = null;
    frameScene(camera, new THREE.Box3().setFromObject(wallGroup), controls.target);
    controls.update();
  }

  /** Generate a wall texture. Wall UVs already count 200 cm tiles (mapWallUVs), so it sets no repeat. */
  function generateWallTexture(textureId: string, color: string): THREE.CanvasTexture {
    const canvas = getWallTextureCanvas(textureId, color);
    if (!canvas) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      const cx = c.getContext('2d')!;
      cx.fillStyle = color;
      cx.fillRect(0, 0, 64, 64);
      const tex = ownColorCanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      return tex;
    }
    const tex = ownColorCanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }

  function buildStraightStairRun(group: THREE.Group, mat: THREE.MeshStandardMaterial, sideMat: THREE.MeshStandardMaterial, width: number, depth: number, riserCount: number, riserHeight: number, offsetX: number, offsetY: number, offsetZ: number) {
    const treadDepth = depth / riserCount;
    for (let i = 0; i < riserCount; i++) {
      const treadGeo = new THREE.BoxGeometry(width, 3, treadDepth);
      const tread = new THREE.Mesh(treadGeo, mat);
      tread.position.set(offsetX, offsetY + (i + 1) * riserHeight - 1.5, offsetZ + i * treadDepth + treadDepth / 2);
      tread.castShadow = true;
      tread.receiveShadow = true;
      group.add(tread);

      // Inset into the tread so no riser face is coplanar with the tread's sides or top.
      const riserGeo = new THREE.BoxGeometry(width - 1, riserHeight - 0.5, 2);
      const riser = new THREE.Mesh(riserGeo, sideMat);
      riser.position.set(offsetX, offsetY + i * riserHeight + (riserHeight - 0.5) / 2, offsetZ + i * treadDepth);
      riser.castShadow = true;
      group.add(riser);
    }
  }

  /** Stairs climb to the next floor (up) or descend to the floor below (down); see stairLevels. */
  function buildStairs(floor: Floor, group: THREE.Group = wallGroup, yOffset = 0, opacity = 1) {
    if (!floor.stairs?.length) return;
    const rises = stairRises(get(currentProject)?.floors ?? [floor], floor.id);
    const reference = opacity < 1 ? { transparent: true, opacity } : {};
    for (const stair of floor.stairs) {
      const { base, rise: totalHeight } = stairSpan(stair, rises);
      const riserHeight = totalHeight / stair.riserCount;
      const mat = new THREE.MeshStandardMaterial({ color: 0xd4a574, roughness: 0.7, ...reference });
      const sideMat = new THREE.MeshStandardMaterial({ color: 0xb8956a, roughness: 0.8, ...reference });
      const type = stair.stairType || 'straight';

      const stairGroup = new THREE.Group();

      // Runs and landings follow the plan's shape, climbing the way its UP arrow points.
      // Stair-local plan (x, y) is the group's (x, z).
      const flights = stairFlights(stair);
      for (const run of flights.runs) {
        const runGroup = new THREE.Group();
        buildStraightStairRun(runGroup, mat, sideMat, run.width, run.length, run.risers, riserHeight, 0, 0, 0);
        runGroup.position.set(run.start.x, run.firstRiser * riserHeight, run.start.y);
        runGroup.rotation.y = Math.atan2(run.dir.x, run.dir.y);
        stairGroup.add(runGroup);
      }
      for (const landing of flights.landings) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(landing.width, 3, landing.height), mat);
        mesh.position.set(landing.x + landing.width / 2, landing.atRiser * riserHeight - 1.5, landing.y + landing.height / 2);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        stairGroup.add(mesh);
      }

      if (type === 'spiral') {
        const radius = Math.min(stair.width, stair.depth) / 2;
        const postR = radius * 0.1;
        // Center post
        const postGeo = new THREE.CylinderGeometry(postR, postR, totalHeight, 8);
        const post = new THREE.Mesh(postGeo, sideMat);
        post.position.set(0, totalHeight / 2, 0);
        post.castShadow = true;
        stairGroup.add(post);
        // Spiral treads as wedge-shaped steps, over the plan's sweep. The shape is laid flat with its y
        // along -z, so a plan angle a is the shape angle -a.
        for (let i = 0; i < stair.riserCount; i++) {
          const angle = -spiralRiserAngle(stair, i);
          const nextAngle = -spiralRiserAngle(stair, i + 1);
          const y = (i + 1) * riserHeight;
          // Create wedge shape using ExtrudeGeometry
          const shape = new THREE.Shape();
          shape.moveTo(postR * Math.cos(angle), postR * Math.sin(angle));
          shape.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
          // Arc outer edge
          const arcSteps = 4;
          for (let j = 1; j <= arcSteps; j++) {
            const a = angle + (nextAngle - angle) * (j / arcSteps);
            shape.lineTo(radius * Math.cos(a), radius * Math.sin(a));
          }
          shape.lineTo(postR * Math.cos(nextAngle), postR * Math.sin(nextAngle));
          shape.closePath();
          const extrudeSettings = { depth: 3, bevelEnabled: false };
          const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
          const tread = new THREE.Mesh(geo, mat);
          tread.rotation.x = -Math.PI / 2;
          tread.position.y = y - 3; // the 3 cm extrusion rises from here; its top is the step, as on straight runs
          tread.castShadow = true;
          tread.receiveShadow = true;
          stairGroup.add(tread);
        }
      }

      // A down stair is the same flight as the up stair it meets on the floor below, so it keeps
      // that shape and footprint and only moves down (the plan draws both with the same treads).
      stairGroup.position.set(stair.position.x, yOffset + base, stair.position.y);
      stairGroup.rotation.y = -(stair.rotation * Math.PI) / 180;
      stairGroup.userData.pick = { kind: 'stair', id: stair.id } satisfies PickTag;
      group.add(stairGroup);
    }
  }

  function buildColumns(floor: Floor) {
    if (!floor.columns) return;
    for (const col of floor.columns) {
      const h = col.height || 280;
      const mat = new THREE.MeshStandardMaterial({ color: col.color || '#cccccc', roughness: 0.7, ...depthOffset(DEPTH_ORDER.column) });
      const mesh = new THREE.Mesh(columnGeometry(col), mat);
      mesh.position.set(col.position.x, h / 2, col.position.y);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.pick = { kind: 'column', id: col.id } satisfies PickTag;
      wallGroup.add(mesh);
    }
  }

  function clearGroup(group: THREE.Object3D) {
    disposeModel(group);
    group.clear();
  }

  /** A wooden door leaf `w` wide and `h` tall, pivoting on its hinge edge: local x runs
   * 0..w from the hinge, y is centred on the leaf. Shaker styles are four stacked
   * recessed panels in a stile-and-rail frame; glazed shaker glazes the top two, and
   * fully glazed fills the frame with one pane. Victorian styles are a 2×2 grid split by
   * a centre muntin and a lock rail centred at `lockY` (the handle height); the glazed
   * version glazes the upper pair. */
  function buildDoorLeaf(w: number, h: number, style: NonNullable<Door['leafStyle']>, woodMat: THREE.Material, panelMat: THREE.Material, glassMat: THREE.Material, lockY = 0): THREE.Group {
    const leaf = new THREE.Group();
    const depth = 4;
    const add = (bw: number, bh: number, d: number, x: number, y: number, mat: THREE.Material, glass = false) => {
      if (bw <= 0 || bh <= 0) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), mat);
      mesh.position.set(x, y, 0);
      mesh.castShadow = !glass;
      mesh.userData.xray = true;
      mesh.userData.renderExclude = glass;
      leaf.add(mesh);
    };
    const stile = Math.min(11, w * 0.15), topRail = Math.min(11, h * 0.06), bottomRail = Math.min(20, h * 0.1);
    if (style === 'slab' || w < stile * 2 + 10 || h < topRail + bottomRail + 20) {
      add(w, h, depth, w / 2, 0, woodMat);
      return leaf;
    }
    const bottom = -h / 2, top = h / 2, innerW = w - stile * 2, cx = w / 2;
    add(stile, h, depth, stile / 2, 0, woodMat);
    add(stile, h, depth, w - stile / 2, 0, woodMat);
    add(innerW, bottomRail, depth, cx, bottom + bottomRail / 2, woodMat);
    add(innerW, topRail, depth, cx, top - topRail / 2, woodMat);
    const openH = h - topRail - bottomRail;
    if (style === 'glazed') {
      add(innerW, openH, 1, cx, bottom + bottomRail + openH / 2, glassMat, true);
      return leaf;
    }
    if (style === 'victorian' || style === 'glazedVictorian') {
      const lockRail = Math.min(18, openH * 0.1), muntin = Math.min(10, innerW * 0.12);
      // Keep both panel rows at least 15 cm tall wherever the handle sits
      const lock = Math.max(bottom + bottomRail + 15 + lockRail / 2, Math.min(top - topRail - 15 - lockRail / 2, lockY));
      add(innerW, lockRail, depth, cx, lock, woodMat);
      const lowerH = lock - lockRail / 2 - (bottom + bottomRail), upperH = top - topRail - (lock + lockRail / 2);
      add(muntin, lowerH, depth, cx, bottom + bottomRail + lowerH / 2, woodMat);
      add(muntin, upperH, depth, cx, top - topRail - upperH / 2, woodMat);
      const panelW = (innerW - muntin) / 2;
      for (const side of [-1, 1]) {
        const px = cx + side * (muntin / 2 + panelW / 2);
        add(panelW, lowerH, depth - 2, px, bottom + bottomRail + lowerH / 2, panelMat);
        if (style === 'glazedVictorian') add(panelW, upperH, 1, px, top - topRail - upperH / 2, glassMat, true);
        else add(panelW, upperH, depth - 2, px, top - topRail - upperH / 2, panelMat);
      }
      return leaf;
    }
    // Four equal stacked panels split by three intermediate rails
    const midRail = Math.min(9, openH * 0.06), panelH = (openH - midRail * 3) / 4;
    for (let i = 0; i < 4; i++) {
      const y = bottom + bottomRail + i * (panelH + midRail) + panelH / 2;
      if (style === 'glazedShaker' && i >= 2) add(innerW, panelH, 1, cx, y, glassMat, true);
      else add(innerW, panelH, depth - 2, cx, y, panelMat); // recessed 1 cm each face
      if (i < 3) add(innerW, midRail, depth, cx, y + panelH / 2 + midRail / 2, woodMat);
    }
    return leaf;
  }

  function addOpeningFrame(wall: Wall, position: number, width: number, bottom: number, height: number, depth: number, material: THREE.Material, excludeFromRender = false) {
    const path = wallPathProfile(wall);
    const rect = pathOpening(path, position * path.length, width, bottom, height);
    if (!rect) return;
    for (const span of path.spans) {
      const from = Math.max(span.from, rect.left), to = Math.min(span.to, rect.right);
      if (to <= from) continue;
      const center = path.sample((from + to) / 2).point;
      const geo = new THREE.BoxGeometry(to - from, rect.top - rect.bottom, depth);
      const mesh = new THREE.Mesh(geo, material);
      mesh.position.set(center.x, (rect.bottom + rect.top) / 2, center.y);
      mesh.rotation.y = -Math.atan2(span.end.y - span.start.y, span.end.x - span.start.x);
      mesh.userData.renderExclude = excludeFromRender;
      mesh.userData.xray = true;
      mesh.castShadow = !excludeFromRender;
      wallGroup.add(mesh);
    }
  }

  function buildWalls(floor: Floor) {
    wallHighlight.clear();
    clearGroup(wallGroup);
    cameraHelper = null;
    wallMeshMap.clear();

    const defaultInteriorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, ...depthOffset(DEPTH_ORDER.interiorWall) });
    const defaultExteriorMat = new THREE.MeshStandardMaterial({ color: 0xd4cfc9, roughness: 0.85 });
    const baseboardMat = new THREE.MeshStandardMaterial({ color: 0xe8e0d4, roughness: 0.7 });

    for (const wall of floor.walls) {
      // Resolve per-side materials: interior and exterior can have independent color/texture
      const DEFAULT_2D_COLORS = ['#cccccc', '#888888', '#444444', '#404040'];

      function resolveWallMat(color: string | undefined, texture: string | undefined, fallback: THREE.MeshStandardMaterial, isInterior: boolean = false): THREE.MeshStandardMaterial {
        const polyOff = isInterior ? depthOffset(DEPTH_ORDER.interiorWall) : {};
        if (texture) {
          const tex = generateWallTexture(texture, color || '#888888');
          return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, ...polyOff });
        }
        if (color && !DEFAULT_2D_COLORS.includes(color.toLowerCase())) {
          return new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.9, ...polyOff });
        }
        return fallback;
      }

      // Interior: use interiorColor/interiorTexture if set, else fall back to wall.color/wall.texture
      // 'none' means explicitly no texture (overrides shared wall.texture)
      const intTex = wall.interiorTexture === 'none' ? undefined : (wall.interiorTexture || wall.texture);
      let interiorMat = resolveWallMat(
        wall.interiorColor || wall.color,
        intTex,
        defaultInteriorMat,
        true
      );
      // Exterior: use exteriorColor/exteriorTexture if set, else fall back to wall.color/wall.texture (auto-darkened)
      const extTex = wall.exteriorTexture === 'none' ? undefined : (wall.exteriorTexture || wall.texture);
      let exteriorMat: THREE.MeshStandardMaterial;
      if (extTex || wall.exteriorColor) {
        exteriorMat = resolveWallMat(wall.exteriorColor, extTex, defaultExteriorMat);
      } else if (wall.texture) {
        const extTex = generateWallTexture(wall.texture, wall.color || '#888888');
        exteriorMat = new THREE.MeshStandardMaterial({ map: extTex, roughness: 0.85 });
      } else if (wall.color && !DEFAULT_2D_COLORS.includes(wall.color.toLowerCase())) {
        const c = new THREE.Color(wall.color).offsetHSL(0, -0.05, -0.1);
        exteriorMat = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
      } else {
        exteriorMat = defaultExteriorMat;
      }
      const startH = getWallStartHeight(wall);
      const endH = getWallEndHeight(wall);

      // Curved wall handling
      if (wall.curvePoint) {
        const t = Math.max(wall.thickness, WALL_THICKNESS);
        const materials = [
          exteriorMat, exteriorMat,
          interiorMat, interiorMat,
          interiorMat, exteriorMat,
        ];
        const doors = floor.doors.filter(d => d.wallId === wall.id);
        const windows = floor.windows.filter(w => w.wallId === wall.id);
        for (const span of wallProfileSpans(wall, doors, windows)) {
          const angle = Math.atan2(span.end.y - span.start.y, span.end.x - span.start.x);
          for (const segment of span.segments) {
            const geo = mapWallUVs(createSlopedBoxGeometry(segment.width, t, segment.bottomY, segment.topYLeft, segment.topYRight), span.from + segment.offsetX);
            const mesh = new THREE.Mesh(geo, materials);
            mesh.castShadow = true; mesh.receiveShadow = true;
            mesh.position.set(span.start.x + segment.offsetX * Math.cos(angle), 0, span.start.y + segment.offsetX * Math.sin(angle));
            mesh.rotation.y = -angle; mesh.userData.wallId = wall.id; mesh.userData.xray = true;
            wallMeshMap.set(mesh, wall.id); wallGroup.add(mesh);
          }
        }
        // The same cuts keep baseboards out of curved doorways.
        if (Math.min(startH, endH) >= BASEBOARD_HEIGHT) {
          const base = { ...wall, height: BASEBOARD_HEIGHT, startHeight: BASEBOARD_HEIGHT, endHeight: BASEBOARD_HEIGHT };
          const pathLength = wallPathProfile(base).length;
          for (const span of wallProfileSpans(base, doors, windows)) {
            const angle = Math.atan2(span.end.y - span.start.y, span.end.x - span.start.x);
            for (const segment of span.segments) {
              const { width, offsetX } = baseboardSegment(segment, span, pathLength);
              if (width <= 0) continue;
              const mesh = new THREE.Mesh(createSlopedBoxGeometry(width, t + 2, segment.bottomY, segment.topYLeft, segment.topYRight), baseboardMat);
              mesh.position.set(span.start.x + offsetX * Math.cos(angle), 0, span.start.y + offsetX * Math.sin(angle));
              mesh.rotation.y = -angle; mesh.castShadow = true; mesh.userData.xray = true; wallGroup.add(mesh);
            }
          }
        }
          continue;
        }

        const dx = wall.end.x - wall.start.x;
        const dy = wall.end.y - wall.start.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;

        const t = Math.max(wall.thickness, WALL_THICKNESS);
        const angle = Math.atan2(dy, dx);
        const cx = (wall.start.x + wall.end.x) / 2;
        const cy = (wall.start.y + wall.end.y) / 2;

        const doorOpenings = floor.doors.filter((d) => d.wallId === wall.id);
        const winOpenings = floor.windows.filter((w) => w.wallId === wall.id);
        const segments = buildWallSegments(len, startH, endH, doorOpenings, winOpenings);

        for (const seg of segments) {
          const geo = mapWallUVs(createSlopedBoxGeometry(seg.width, t, seg.bottomY, seg.topYLeft, seg.topYRight), seg.offsetX);

          // Create a multi-material wall: interior white, exterior brown
          const materials = [
            exteriorMat, exteriorMat, // left, right
            interiorMat, interiorMat, // top, bottom
            interiorMat, exteriorMat, // front (interior), back (exterior)
          ];
          const mesh = new THREE.Mesh(geo, materials);
          mesh.castShadow = true;
          mesh.receiveShadow = true;

          const localX = seg.offsetX - len / 2;
          mesh.position.set(
            cx + localX * Math.cos(angle),
            0,
            cy + localX * Math.sin(angle)
          );
          mesh.rotation.y = -angle;
          mesh.userData.wallId = wall.id;
          mesh.userData.xray = true;
          wallMeshMap.set(mesh, wall.id);
          wallGroup.add(mesh);
        }

        // Baseboard — the wall's own opening cuts at baseboard height, as on curved
        // walls: doors and windows whose sill is below the board cut it too.
        if (Math.min(startH, endH) >= BASEBOARD_HEIGHT) {
          for (const seg of buildWallSegments(len, BASEBOARD_HEIGHT, BASEBOARD_HEIGHT, doorOpenings, winOpenings)) {
            const { width, offsetX } = baseboardSegment(seg, { from: 0, length: len }, len);
            if (width <= 0) continue;
            const bbMesh = new THREE.Mesh(createSlopedBoxGeometry(width, t + 2, seg.bottomY, seg.topYLeft, seg.topYRight), baseboardMat);
            const localX = offsetX - len / 2;
            bbMesh.position.set(cx + localX * Math.cos(angle), 0, cy + localX * Math.sin(angle));
            bbMesh.rotation.y = -angle;
            bbMesh.castShadow = true;
            bbMesh.userData.xray = true;
            wallGroup.add(bbMesh);
          }
        }
    }

    // Doors
    for (const sourceDoor of floor.doors) {
      partsOf({ kind: 'door', id: sourceDoor.id });
      const wall = floor.walls.find((w) => w.id === sourceDoor.wallId);
      if (!wall) continue;
      const path = wallPathProfile(wall), length = path.length;
      const opening = pathOpening(path, path.distanceAt(sourceDoor.position), sourceDoor.width, 0, sourceDoor.height ?? 210);
      if (!opening || opening.top < 6 || opening.right - opening.left <= 2) continue;
      const left = path.sample(opening.left).point, right = path.sample(opening.right).point;
      const door = { ...sourceDoor, width: Math.hypot(right.x - left.x, right.y - left.y), position: (opening.left + opening.right) / 2 / length };
      if (door.width <= 2) continue;
      const t = door.position;
      const px = (left.x + right.x) / 2, py = (left.y + right.y) / 2;
      const angle = Math.atan2(right.y - left.y, right.x - left.x);
      const wt = Math.max(wall.thickness, WALL_THICKNESS);

      const glazed = isGlazedDoor(door.type);
      const frameMat = new THREE.MeshStandardMaterial(glazed
        ? { color: new THREE.Color(doorFrameColor(door)), roughness: 0.4, metalness: 0.25, ...depthOffset(DEPTH_ORDER.openingFrame) }
        : { color: new THREE.Color(doorFrameColor(door)), roughness: 0.6, ...depthOffset(DEPTH_ORDER.openingFrame) });
      // Wooden leaves follow a chosen frame colour; unset, they keep the natural wood.
      const leafColor = new THREE.Color(isDoorFrameColor(door.frameColor) ? door.frameColor : 0x8B6914);
      const doorHeight = opening.top;

      // Clip jambs and header too when an opening reaches the wall profile.
      for (const box of doorFrameBoxes(path, opening, wt)) {
        addOpeningFrame(wall, box.center / length, box.width, box.bottom, box.height, box.depth, frameMat);
      }

      if (door.type === 'opening') {
        // Plain doorway — jambs and header only, no door leaf
      } else if (door.type === 'garage') {
        // Sectional overhead door: stacked horizontal panels filling the opening
        const secMat = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, roughness: 0.7 });
        const sections = 4;
        const secH = (doorHeight - 6) / sections;
        for (let si = 0; si < sections; si++) {
          if (secH <= 2) continue;
          const secGeo = new THREE.BoxGeometry(door.width - 2, secH - 2, 5);
          const secMesh = new THREE.Mesh(secGeo, secMat);
          secMesh.position.set(px, secH / 2 + 2 + si * secH, py);
          secMesh.rotation.y = -angle;
          secMesh.castShadow = true;
          secMesh.userData.xray = true;
          wallGroup.add(secMesh);
        }
      } else if (door.type === 'pocket') {
        // Pocket door: a plain wooden slab shown half slid into a cavity in the wall on
        // the hinge side (where the plan symbol draws the dashed pocket). It slides no
        // further than the wall runs, and on a curved wall only while the straight slab
        // stays inside the wall faces; the rest of the door stays across the opening.
        const slabMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.5 });
        const pullMat = new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.4, metalness: 0.6 });
        const group = new THREE.Group();
        group.position.set(px, 0, py);
        group.rotation.y = -angle;
        const pocketSide = door.swingDirection === 'left' ? 1 : -1; // matches the plan symbol's cavity
        const W = door.width, H = doorHeight, depth = 4;
        const along = { x: (right.x - left.x) / W, y: (right.y - left.y) / W };
        const hidden = pocketDoorTravel(W, pocketSide === 1 ? length - opening.right : opening.left,
          pocketSide === 1 ? right : left, { x: along.x * pocketSide, y: along.y * pocketSide },
          path.spans, wt / 2 - depth / 2);
        const center = pocketSide * hidden;
        const slab = new THREE.Mesh(new THREE.BoxGeometry(W, H - 2, depth), slabMat);
        slab.position.set(center, (H - 2) / 2 + 1, 0);
        slab.castShadow = true;
        slab.userData.xray = true;
        group.add(slab);
        // Flush pulls on both faces near the leading edge
        const pullX = center - pocketSide * (W / 2 - 6);
        for (const face of [-1, 1]) {
          const pull = new THREE.Mesh(new THREE.BoxGeometry(3, 15, 0.6), pullMat);
          pull.position.set(pullX, Math.min(100, H * 0.5), face * (depth / 2 + 0.2));
          pull.userData.xray = true;
          group.add(pull);
        }
        wallGroup.add(group);
      } else if (glazed) {
        // Glazed doors: metal-framed glass leaves. Bifolds are below; otherwise closed, two leaves. Sliding leaves run on
        // offset tracks and overlap at the meeting stile; French leaves are hinged at
        // the jambs and meet flush in the wall plane.
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0xa8d8ea, transparent: true, opacity: 0.3,
          roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide
        });
        const hardwareMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.25, metalness: 0.8 });
        const group = new THREE.Group();
        group.position.set(px, 0, py);
        group.rotation.y = -angle;
        const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, glass = false, parent: THREE.Object3D = group) => {
          if (w <= 0 || h <= 0) return;
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          mesh.position.set(x, y, z);
          mesh.userData.xray = true;
          mesh.userData.renderExclude = glass;
          mesh.castShadow = !glass;
          parent.add(mesh);
        };
        const W = door.width, H = doorHeight;
        if (door.type === 'bifold') {
          // Bifold: four glazed panels hung from a head track, folded concertina-style
          // (30° zig-zag) and stacked toward the hinge-side jamb.
          const panels = 4, fold = Math.PI / 6;
          const pitch = W / panels, panelW = pitch - 1;
          const bottom = 1, top = H - 2, panelH = top - bottom;
          const stile = Math.min(5, panelW * 0.15), topRail = Math.min(7, panelH * 0.06), bottomRail = Math.min(10, panelH * 0.08), depth = 4;
          const hingeSide = door.swingDirection === 'left' ? 1 : -1; // matches doorPanelPose
          const face = door.flipSide ? -1 : 1;
          const x0 = hingeSide * W / 2, dir = -hingeSide;
          const c = pitch * Math.cos(fold), sz = pitch * Math.sin(fold) * face;
          const points = Array.from({ length: panels + 1 }, (_, i) => ({ x: x0 + dir * i * c, z: i % 2 ? sz : 0 }));
          addBox(W, 2, 6, 0, H - 1, 0, frameMat); // head track
          for (let i = 0; i < panels; i++) {
            const a = points[i], b = points[i + 1];
            const leaf = new THREE.Group();
            leaf.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
            leaf.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
            group.add(leaf);
            // Frame: two stiles, top and bottom rails, then the glass
            addBox(stile, panelH, depth, -panelW / 2 + stile / 2, bottom + panelH / 2, 0, frameMat, false, leaf);
            addBox(stile, panelH, depth, panelW / 2 - stile / 2, bottom + panelH / 2, 0, frameMat, false, leaf);
            addBox(panelW - stile * 2, bottomRail, depth, 0, bottom + bottomRail / 2, 0, frameMat, false, leaf);
            addBox(panelW - stile * 2, topRail, depth, 0, top - topRail / 2, 0, frameMat, false, leaf);
            const glassH = panelH - topRail - bottomRail;
            addBox(panelW - stile * 2, glassH, 1, 0, bottom + bottomRail + glassH / 2, 0, glassMat, true, leaf);
            if (i === panels - 1) {
              // Pull handles on both faces of the lead panel's free stile
              for (const side of [-1, 1]) addBox(1.5, 30, 2, panelW / 2 - stile / 2, Math.min(100, H * 0.5), side * (depth / 2 + 1.5), hardwareMat, false, leaf);
            }
          }
          // Hinge knuckles at the jamb and between panels
          for (let i = 0; i < panels; i++) {
            for (const y of [20, panelH / 2, panelH - 20]) addBox(1.5, 10, 1.5, points[i].x, bottom + y, points[i].z, hardwareMat);
          }
          wallGroup.add(group);
        } else {
          const sliding = door.type === 'sliding';
          const bottom = sliding ? 2 : 1; // sliding leaves sit on the floor track
          const top = sliding ? H - 2 : H - 1;
          const leafH = top - bottom;
          const overlap = sliding ? Math.min(6, W * 0.05) : -1; // French leaves leave a 1 cm gap
          const leafW = W / 2 + overlap / 2;
          const stile = Math.min(sliding ? 6 : 7, leafW * 0.15);
          const topRail = Math.min(sliding ? 8 : 9, leafH * 0.08);
          const bottomRail = Math.min(sliding ? 8 : 14, leafH * 0.1);
          const depth = sliding ? 4 : 5;
          const trackOffset = sliding ? Math.min(3, wt / 4) : 0;
          if (sliding) {
            // Bottom and head tracks spanning the opening
            addBox(W, 2, trackOffset * 2 + depth, 0, 1, 0, frameMat);
            addBox(W, 2, trackOffset * 2 + depth, 0, H - 1, 0, frameMat);
          }
          for (const side of [-1, 1]) {
            const cx = side * (W / 2 - leafW / 2);
            // The plan draws the end-side panel on the opening side's face.
            const z = side * trackOffset * (door.flipSide ? -1 : 1);
            // Frame: two stiles, top and bottom rails
            addBox(stile, leafH, depth, cx - leafW / 2 + stile / 2, bottom + leafH / 2, z, frameMat);
            addBox(stile, leafH, depth, cx + leafW / 2 - stile / 2, bottom + leafH / 2, z, frameMat);
            addBox(leafW - stile * 2, bottomRail, depth, cx, bottom + bottomRail / 2, z, frameMat);
            addBox(leafW - stile * 2, topRail, depth, cx, top - topRail / 2, z, frameMat);
            // Glass infill
            const glassH = leafH - topRail - bottomRail;
            addBox(leafW - stile * 2, glassH, 1, cx, bottom + bottomRail + glassH / 2, z, glassMat, true);
            const meetX = cx - side * (leafW / 2 - stile / 2);
            const handleY = Math.min(100, H * 0.5);
            if (sliding) {
              // Vertical pull handle on the meeting stile, on the leaf's outward face
              addBox(1.5, 30, 2, meetX, handleY, z + Math.sign(z) * (depth / 2 + 1.5), frameMat);
            } else {
              // Lever handles on both faces of the meeting stile
              for (const face of [-1, 1]) {
                const fz = face * (depth / 2 + 1);
                addBox(2, 6, 2, meetX, handleY, fz, hardwareMat);
                addBox(11, 1.5, 1.5, meetX + side * 5.5, handleY + 1.5, fz + face * 1.5, hardwareMat);
              }
              // Hinge knuckles on the jamb side
              const hingeX = cx + side * (leafW / 2);
              // Knuckles show on the face the leaves swing toward, as the plan arcs do
              const hingeZ = doorOpeningSide(door) * (depth / 2 + 0.5);
              for (const y of [20, leafH / 2, leafH - 20]) addBox(1.5, 10, 1.5, hingeX, bottom + y, hingeZ, hardwareMat);
            }
          }
          wallGroup.add(group);
        }
      } else {
        // Wooden door leaves, slightly ajar (15°), opening toward the face the plan symbol
        // draws. A single door has one leaf on the saved hinge; a double door has two
        // half-width leaves hinged at opposite jambs that part in the middle.
        const panelMat = new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.5 });
        const recessMat = new THREE.MeshStandardMaterial({ color: leafColor.clone().multiplyScalar(0.88), roughness: 0.55 });
        const leafGlassMat = new THREE.MeshStandardMaterial({
          color: 0xa8d8ea, transparent: true, opacity: 0.3,
          roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide
        });
        const leafStyle = door.leafStyle ?? 'slab';
        const handleMat = new THREE.MeshStandardMaterial({ color: 0xc0c0c0, metalness: 0.8, roughness: 0.2 });
        const gap = door.type === 'double' ? 1 : 2;
        for (const { width: leafW, pose } of swingLeaves(left, right, door)) {
          if (leafW <= gap + 2) continue;
          const handleY = Math.min(100, doorHeight * 0.5);
          const panelMesh = buildDoorLeaf(leafW - gap, doorHeight - 4, leafStyle, panelMat, recessMat, leafGlassMat, handleY - (doorHeight / 2 - 2));
          panelMesh.position.set(pose.x, doorHeight / 2 - 2, pose.z);
          panelMesh.rotation.y = -pose.yaw;
          wallGroup.add(panelMesh);

          // Door handle (small sphere) near the leaf's free edge
          const handleMesh = new THREE.Mesh(new THREE.SphereGeometry(3, 8, 8), handleMat);
          const handleLocalX = leafW - 12;
          handleMesh.position.set(
            panelMesh.position.x + handleLocalX * Math.cos(pose.yaw),
            handleY,
            panelMesh.position.z + handleLocalX * Math.sin(pose.yaw)
          );
          handleMesh.userData.xray = true;
          wallGroup.add(handleMesh);
        }
      }
    }

    // Windows
    for (const sourceWindow of floor.windows) {
      partsOf({ kind: 'window', id: sourceWindow.id });
      const wall = floor.walls.find((w) => w.id === sourceWindow.wallId);
      if (!wall) continue;
      const path = wallPathProfile(wall), length = path.length;
      const opening = pathOpening(path, path.distanceAt(sourceWindow.position), sourceWindow.width, sourceWindow.sillHeight ?? 90, sourceWindow.height);
      if (!opening || opening.top - opening.bottom <= 4 || opening.right - opening.left <= 4) continue;
      const win = { ...sourceWindow, width: opening.right - opening.left, position: (opening.left + opening.right) / 2 / length, sillHeight: opening.bottom };
      const t = win.position;
      const wt = Math.max(wall.thickness, WALL_THICKNESS);
      const effectiveWinH = opening.top - opening.bottom;
      const winCY = win.sillHeight + effectiveWinH / 2;

      const frameMat = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.4, metalness: 0.1, ...depthOffset(DEPTH_ORDER.openingFrame) });
      const mullionW = 4; // mullion bar width

      // Outer frame — up to 4 bars forming a rectangle, less any the wall profile clips away
      for (const box of windowOuterBars(path, opening, mullionW)) {
        addOpeningFrame(wall, box.center / length, box.width, box.bottom, box.height, mullionW, frameMat);
      }
      // Center vertical and horizontal mullions
      addOpeningFrame(wall, t, mullionW, win.sillHeight, effectiveWinH, mullionW, frameMat);
      addOpeningFrame(wall, t, win.width, winCY - mullionW / 2, mullionW, mullionW, frameMat);

      // Glass panes (4 quadrants)
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xa8d8ea, transparent: true, depthWrite: false, opacity: 0.3,
        roughness: 0.05, metalness: 0.1, side: THREE.DoubleSide
      });
      const halfW = (win.width - mullionW) / 2;
      const halfH = (effectiveWinH - mullionW) / 2;
      for (const qx of [-1, 1]) {
        for (const qy of [-1, 1]) {
          const ox = qx * (halfW / 2 + mullionW / 2);
          const centerY = winCY + qy * (halfH / 2 + mullionW / 2);
          addOpeningFrame(wall, t + ox / length, halfW, centerY - halfH / 2, halfH, 1, glassMat, true);
        }
      }

      // Sill — protruding ledge
      addOpeningFrame(wall, t, win.width + 16, win.sillHeight - 4, 4, wt + 10, frameMat);
    }

    partsOf(null);

    // Furniture
    const furnitureOffsets = furnitureDepthOffsets(floor.furniture);
    for (const [i, fi] of floor.furniture.entries()) {
      const model = createPlacedFurnitureModel(fi, markSceneDirty, get(currentProject) ?? undefined, furnitureOffsets[i]);
      if (model) { model.userData.pick = { kind: 'furniture', id: fi.id } satisfies PickTag; wallGroup.add(model); }
    }

    // Room floors with materials + floating labels
    const FALLBACK_ROOM_COLORS = [0xbfdbfe, 0xfde68a, 0xbbf7d0, 0xfecaca, 0xddd6fe, 0xa5f3fc, 0xfed7aa];
    // Resolve labels and materials from this floor, including after a 3D floor switch.
    const rooms = resolveRoomGeometry(floor);
    const holes = roomHoles(rooms.map(r => r.polygon));
    const statedAreas = statedRoomAreas(rooms, floor.walls, get(projectSettings).wallMeasureMode).map(room => room.area);
    for (let ri = 0; ri < rooms.length; ri++) {
      const { room, polygon: poly } = rooms[ri];
      if (poly.length < 3) continue;

      const slabGeometry = room.floorOpening ? null : createRoomSlabGeometry(poly, floor.slabThickness, holes[ri]);
      if (slabGeometry) {
        const slab = new THREE.Mesh(slabGeometry, new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9, ...depthOffset(DEPTH_ORDER.slab) }));
        slab.userData.renderMaterial = 'floor';
        slab.userData.pick = { kind: 'room', id: roomPickId(room.walls) } satisfies PickTag;
        slab.receiveShadow = true;
        wallGroup.add(slab);
      }

      // Triangulate the polygon using ear-clipping via THREE.ShapeGeometry
      const shape = new THREE.Shape();
      // Negate Y so that after -PI/2 X rotation, 2D Y maps to +Z (matching wall coords)
      shape.moveTo(poly[0].x, -poly[0].y);
      for (let i = 1; i < poly.length; i++) shape.lineTo(poly[i].x, -poly[i].y);
      shape.closePath();

      for (const hole of holes[ri]) {
        const path = new THREE.Path();
        path.moveTo(hole[0].x,-hole[0].y);
        for (const p of hole.slice(1)) path.lineTo(p.x,-p.y);
        path.closePath();
        shape.holes.push(path);
      }

      const geo = new THREE.ShapeGeometry(shape);

      // Compute room bounds for UV normalization (using negated Y to match shape coords)
      const bounds = poly.reduce((b, p) => ({
        minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x),
        minY: Math.min(b.minY, -p.y), maxY: Math.max(b.maxY, -p.y),
      }), { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity });
      const roomW = bounds.maxX - bounds.minX;
      const roomH = bounds.maxY - bounds.minY;

      // Normalize ShapeGeometry UVs from world coords to [0,1] range
      const uvAttr = geo.attributes.uv;
      for (let i = 0; i < uvAttr.count; i++) {
        const u = (uvAttr.getX(i) - bounds.minX) / (roomW || 1);
        const v = (uvAttr.getY(i) - bounds.minY) / (roomH || 1);
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;

      // Use room's floor material or fallback to color coding
      let material: THREE.MeshStandardMaterial;
      if (room.floorTexture === 'none') {
        // Solid-color floor: no texture; use the room's picked color
        material = new THREE.MeshStandardMaterial({
          color: new THREE.Color(room.color ?? getMaterial('none').color),
          roughness: 0.9,
          transparent: false,
          opacity: 1.0
        });
      } else if (room.floorTexture) {
        const floorMat = getMaterial(room.floorTexture);
        const floorCanvas = getFloorTextureCanvas(room.floorTexture);
        if (floorCanvas) {
          const tex = ownColorCanvasTexture(floorCanvas);
          tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
          // Tile every 200cm — now UVs are 0-1, so repeat = room size / tile size
          const tileSizeCm = 200;
          tex.repeat.set(roomW / tileSizeCm, roomH / tileSizeCm);
          material = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: floorMat.roughness ?? 0.8,
            transparent: false,
            opacity: 1.0
          });
        } else {
          material = new THREE.MeshStandardMaterial({
            color: new THREE.Color(floorMat.color),
            roughness: floorMat.roughness ?? 0.8,
            transparent: false,
            opacity: 1.0
          });
        }
      } else {
        // Fallback to old color system for rooms without specific materials
        const color = FALLBACK_ROOM_COLORS[ri % FALLBACK_ROOM_COLORS.length];
        material = new THREE.MeshStandardMaterial({
          color,
          roughness: 0.9,
          transparent: true,
          opacity: 0.5
        });
      }

      Object.assign(material, depthOffset(DEPTH_ORDER.roomFloor));
      const mesh = new THREE.Mesh(geo, material);
      // Rotate to lie on XZ plane, slightly above base floor
      mesh.userData.renderMaterial = 'floor';
      mesh.userData.pick = { kind: 'room', id: roomPickId(room.walls) } satisfies PickTag;
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 1;
      mesh.receiveShadow = true;
      if (room.floorOpening) { geo.dispose(); material.dispose(); }
      else wallGroup.add(mesh);

      // Floating room label using sprite
      const centroid = roomLabelPosition(room, poly, holes[ri]);
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 64;
      const ctx2 = canvas.getContext('2d')!;
      ctx2.fillStyle = 'rgba(0,0,0,0.6)';
      ctx2.roundRect(0, 0, 256, 64, 8);
      ctx2.fill();
      ctx2.fillStyle = '#ffffff';
      ctx2.font = 'bold 22px sans-serif';
      ctx2.textAlign = 'center';
      ctx2.fillText(room.name, 128, 26);
      ctx2.font = '16px sans-serif';
      ctx2.fillStyle = '#d1d5db';
      ctx2.fillText(formatArea(statedAreas[ri], get(projectSettings).units), 128, 50);

      const tex = ownColorCanvasTexture(canvas);
      const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(centroid.x, 30, centroid.y);
      sprite.scale.set(150, 40, 1);
      wallGroup.add(sprite);

      // A flat ceiling is valid only when this room's boundary has one height.
      const ceilingHeight = roomCeilingHeight(room.walls, floor.walls);
      if (ceilingHeight !== undefined) {
        const ceilMat = new THREE.MeshStandardMaterial({
          color: 0xf5f5f0,
          roughness: 0.95,
          side: THREE.BackSide // visible from below
        });
        const ceilGeo = new THREE.ShapeGeometry(shape);
        const ceilMesh = new THREE.Mesh(ceilGeo, ceilMat);
        ceilMesh.userData.renderExclude = true;
        ceilMesh.userData.xray = true;
        ceilMesh.rotation.x = -Math.PI / 2;
        ceilMesh.position.y = ceilingHeight;
        ceilMesh.receiveShadow = true;
        wallGroup.add(ceilMesh);
      }
    }

    // Stairs
    buildStairs(floor);

    // Columns
    buildColumns(floor);

    applyWallTransparency();
  }

  /** Cuts the openings out of the ground and the site floor, or restores them whole. */
  function cutGround(openings: Point[][]) {
    for (const [mesh, plain, size] of [[sceneGround, plainGround, GROUND_SIZE], [siteFloor, plainSiteFloor, SITE_FLOOR_SIZE]] as const) {
      const previous = mesh.geometry;
      if (previous === plain && !openings.length) continue;
      mesh.geometry = openings.length ? groundWithOpenings(size, openings) : plain;
      if (previous !== plain) previous.dispose();
    }
  }

  /** On the active floor alone, an "Open to floor below" room looks down a well to the floor below, where the
   *  stairs that climb into it stand (with the active floor's own Down stairs). The ground is cut away there. */
  function buildStairwell(view: ReturnType<typeof stairwellView>) {
    cutGround(view?.openings ?? []);
    if (!view) return;
    const below = -view.depth;
    for (const opening of view.openings) {
      const shape = new THREE.Shape(opening.map(p => new THREE.Vector2(p.x, -p.y)));
      const bottom = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.9 }));
      bottom.userData.renderMaterial = 'floor';
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.y = below;
      bottom.receiveShadow = true;
      wallGroup.add(bottom);
      // The well's sides, from the floor below up to the ground, seen from inside or out.
      const sideMat = new THREE.MeshStandardMaterial({ color: 0xe7e3dc, roughness: 0.95, side: THREE.DoubleSide });
      opening.forEach((a, i) => {
        const b = opening[(i + 1) % opening.length], length = Math.hypot(b.x - a.x, b.y - a.y);
        if (length < 1) return;
        const side = new THREE.Mesh(new THREE.PlaneGeometry(length, view.depth - 1), sideMat);
        side.position.set((a.x + b.x) / 2, below + (view.depth - 1) / 2, (a.y + b.y) / 2);
        side.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
        side.receiveShadow = true;
        wallGroup.add(side);
      });
    }
    const firstBelow = wallGroup.children.length;
    if (view.stairs.length) buildStairs({ ...view.below, stairs: view.stairs }, wallGroup, below);
    // They belong to the floor below, so nothing here selects them.
    for (const child of wallGroup.children.slice(firstBelow)) delete child.userData.pick;
  }

  /** Build all floors stacked vertically in 3D */
  function buildAllFloorsStacked() {
    const project = get(currentProject);
    if (!project || project.floors.length === 0) return;

    // Use buildWalls for the active floor first (it clears wallGroup)
    const activeF = project.floors.find(f => f.id === project.activeFloorId) ?? project.floors[0];
    buildWalls(activeF);

    const entries = assembleFloorStack(wallGroup, project.floors, activeF.id, (floor, group, offset) => {
      buildFloorIntoGroup(floor, group, offset, otherFloorsStyle);
      // Picking and placement treat solid floors as covering what lies behind them.
      group.traverse(object => { object.userData.stackedFloor = true; });
    });
    const box = new THREE.Box3().setFromObject(wallGroup);
    const center = box.getCenter(new THREE.Vector3());
    const labelX = box.isEmpty() ? -200 : box.min.x - 200;
    for (const { floor, yOffset } of entries) {
      addFloorLabel(floor.name, yOffset, labelX, center.z);
    }
    activeFloorElevation = entries.find(entry => entry.floor.id === activeF.id)?.yOffset ?? 0;
    floorPlane.constant = -activeFloorElevation;
    // Keep the presentation ground below basements as well as above-ground floors.
    sceneGround.position.y = Math.min(0, ...entries.map(entry => entry.yOffset)) - 1;
  }

  function addFloorLabel(name: string, yOffset: number, labelX: number, labelZ: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 256; canvas.height = 48;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.roundRect(0, 0, 256, 48, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, 128, 32);

    const tex = ownColorCanvasTexture(canvas);
    const spriteMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(spriteMat);

    sprite.position.set(labelX, yOffset + 130, labelZ);
    sprite.scale.set(200, 40, 1);
    wallGroup.add(sprite);
  }

  /** Build another floor's walls, slabs and columns into a group at a Y offset, translucent or solid. */
  function buildFloorIntoGroup(floor: Floor, group: THREE.Group, yOffset: number, style: StackedFloorsStyle) {
    const look = stackedFloorMaterial(style);
    const stackedMat = (color: number, roughness = 0.9) => new THREE.MeshStandardMaterial({
      color, roughness, ...look, ...depthOffset(DEPTH_ORDER.interiorWall)
    });

    const defaultInteriorMat = stackedMat(0xffffff);
    const defaultExteriorMat = stackedMat(0xd4cfc9, 0.85);

    for (const sourceWall of floor.walls) {
      for (const span of wallProfileSpans(sourceWall, floor.doors.filter(d => d.wallId === sourceWall.id), floor.windows.filter(w => w.wallId === sourceWall.id))) {
        const wall = { ...sourceWall, ...span };
        const dx = wall.end.x - wall.start.x;
        const dy = wall.end.y - wall.start.y;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;

        const startH = getWallStartHeight(wall);
        const endH = getWallEndHeight(wall);
        const t = Math.max(wall.thickness, WALL_THICKNESS);
        const angle = Math.atan2(dy, dx);
        const cx = (wall.start.x + wall.end.x) / 2;
        const cy = (wall.start.y + wall.end.y) / 2;

        const segments = span.segments;

        const materials = [
          defaultExteriorMat, defaultExteriorMat,
          defaultInteriorMat, defaultInteriorMat,
          defaultInteriorMat, defaultExteriorMat,
        ];

        for (const seg of segments) {
          const geo = createSlopedBoxGeometry(seg.width, t, seg.bottomY, seg.topYLeft, seg.topYRight);
          const mesh = new THREE.Mesh(geo, materials);
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const localX = seg.offsetX - len / 2;
          mesh.position.set(
            cx + localX * Math.cos(angle),
            yOffset,
            cy + localX * Math.sin(angle)
          );
          mesh.rotation.y = -angle;
          mesh.userData.renderMaterial = 'wall';
          group.add(mesh);
        }
    }

    }
    // Match active-floor footprints instead of bridging recesses and separate rooms.
    const rooms = resolveRoomGeometry(floor);
    const holes = roomHoles(rooms.map(r => r.polygon));
    for (const [index, { room, polygon }] of rooms.entries()) {
      if (room.floorOpening) continue;
      const geometry = createRoomSlabGeometry(polygon, floor.slabThickness, holes[index]);
      if (!geometry) continue;
      const slab = new THREE.Mesh(geometry, stackedMat(0xcccccc, 0.95));
      slab.userData.renderMaterial = 'floor';
      slab.position.y = yOffset;
      slab.receiveShadow = true;
      group.add(slab);
    }

    // Stairs, drawn like the rest of a reference floor (translucent or solid)
    buildStairs(floor, group, yOffset, look.opacity);

    // Columns
    if (floor.columns) {
      for (const col of floor.columns) {
        const h = col.height || 280;
        const mat = new THREE.MeshStandardMaterial({ color: col.color || '#cccccc', roughness: 0.7, ...look, ...depthOffset(DEPTH_ORDER.column) });
        const mesh = new THREE.Mesh(columnGeometry(col), mat);
        mesh.position.set(col.position.x, h / 2 + yOffset, col.position.y);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
    }
  }

  function rebuildScene(force = false) {
    const project = get(currentProject);
    if (!project || !currentFloor) return;
    const signature = sceneSignature(project, currentFloor, showAllFloors, get(projectSettings).units, otherFloorsStyle);
    if (!force && signature === renderedSignature) return;
    const walkingPosition = walkthroughMode ? camera.position.clone() : null;
    const walkingRotation = walkthroughMode ? camera.quaternion.clone() : null;
    const previousElevation = activeFloorElevation;
    if (showAllFloors) {
      cutGround([]);
      buildAllFloorsStacked();
    } else if (currentFloor) {
      activeFloorElevation = 0;
      floorPlane.constant = 0;
      sceneGround.position.y = -1;
      buildWalls(currentFloor);
      buildStairwell(stairwellView(project.floors, currentFloor.id));
    }
    // Fit the orbit camera only for a new project, floor or stacking choice, so edits, Undo/Redo,
    // unit changes and arriving textures keep the user's view. Walkthrough restores its pose below.
    const context = framingContext(project, currentFloor, showAllFloors);
    // With "Keep the view when changing floors", another floor keeps the viewpoint and only follows the floor's height.
    if (keepsViewpoint(get(projectSettings).keepViewOnFloorChange, framedContext, context)) {
      orbitGlide = null;
      raiseViewpoint(camera.position, controls.target, activeFloorElevation - previousElevation);
      controls.update();
    } else if (shouldFrameScene(framedContext, context)) autoCenterCamera();
    framedContext = context;
    wallHighlight.apply(wallMeshMap, selectedWallId3D);
    editOverlay?.sceneRebuilt();
    if (walkingPosition && walkingRotation) {
      camera.position.copy(walkingPosition);
      camera.position.y = activeFloorElevation + eyeHeight;
      camera.quaternion.copy(walkingRotation);
    }
    if (cameraPlaced) {
      updateInteriorCamera();
      updateCameraMarkerFromState();
      cameraPreviewDirty = true;
    }
    markSceneDirty();
    renderedSignature = signature;
  }

  function applyWallTransparency() {
    // Only active-floor wall bodies belong to this control; furniture finishes,
    // glass openings and reference-floor opacity keep their own settings.
    for (const child of wallMeshMap.keys()) if (child instanceof THREE.Mesh) {
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
        material.transparent = wallsTransparent;
        material.opacity = wallsTransparent ? 0.15 : 1;
        material.depthWrite = !wallsTransparent;
        material.needsUpdate = true;
      }
    }
  }

  function toggleWallTransparency() {
    wallsTransparent = !wallsTransparent;
    wallHighlight.clear();
    applyWallTransparency();
    wallHighlight.apply(wallMeshMap, selectedWallId3D);
    markSceneDirty();
  }

  function viewTopDown() {
    if (walkthroughMode) exitWalkthroughMode();
    orbitGlide = null;
    // Consume pending orbit/pan deltas before setting the requested view. This
    // public update path clears damping without reaching into control internals.
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    frameScene(camera, new THREE.Box3().setFromObject(wallGroup), controls.target,
      { view: 'top-down', verticalInset: Math.min(64 / container.clientHeight, 0.2) });
    controls.update();
    markSceneDirty();
  }

  function toggleWalkthroughMode() {
    if (walkthroughMode) {
      exitWalkthroughMode();
    } else {
      enterWalkthroughMode();
    }
  }

  function enterWalkthroughMode() {
    orbitGlide = null;
    cancelAIRender();
    cameraPlacementMode = false;
    cameraPreviewOpen = false;
    furniturePlacementMode = false;
    removeGhostPreview();
    walkthroughMode = true;
    walkthroughMotion.reset();
    walkthroughMouseUnavailable = false;
    controls.enabled = false;

    // Position camera at eye height in center of floor plan or largest room
    if (currentFloor) {
      const rooms = detectRooms(currentFloor.walls);
      let startPos = { x: 0, y: eyeHeight, z: 0 };

      if (rooms.length > 0) {
        // Find largest room and position camera at its center
        let largestRoom = rooms[0];
        let largestArea = 0;

        for (const room of rooms) {
          if (room.area > largestArea) {
            largestArea = room.area;
            largestRoom = room;
          }
        }

        const poly = getRoomPolygon(largestRoom, currentFloor.walls);
        if (poly.length > 0) {
          const centroid = roomCentroid(poly);
          startPos = { x: centroid.x, y: eyeHeight, z: centroid.y };
        }
      } else if (currentFloor.walls.length > 0) {
        // No rooms, use center of floor plan
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const w of currentFloor.walls) {
          for (const p of [w.start, w.end]) {
            minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
            minZ = Math.min(minZ, p.y); maxZ = Math.max(maxZ, p.y);
          }
        }
        startPos = { x: (minX + maxX) / 2, y: eyeHeight, z: (minZ + maxZ) / 2 };
      }

      setFloorCameraPose(camera, activeFloorElevation, startPos,
        { ...startPos, z: startPos.z - 100 });
    }

    // Three's lock() discards the browser's promise. Handle rejection here so
    // embedded/unsupported browsers can still use keyboard movement and look.
    try {
      Promise.resolve(renderer.domElement.requestPointerLock()).catch(() => {
        if (walkthroughMode) walkthroughMouseUnavailable = true;
      });
    } catch {
      walkthroughMouseUnavailable = true;
    }
    markSceneDirty();
  }



  let lastOrbitFrame: number | undefined;
  /** Double-click glide: camera and target move by `offset` over ORBIT_GLIDE_MS. */
  const ORBIT_GLIDE_MS = 350;
  let orbitGlide: { position: THREE.Vector3; target: THREE.Vector3; offset: THREE.Vector3; start: number } | null = null;
  function animate(timestamp: number) {
    animId = undefined;

    if (walkthroughMode) {
      lastOrbitFrame = undefined;
      const moving = walkthroughMotion.active;
      walkthroughMotion.advance(timestamp, camera, { moveSpeed, sprintSpeed, eyeHeight, floorElevation: activeFloorElevation });
      if (sceneDirty || moving) {
        sceneDirty = false;
        renderer.render(scene, camera);
        renderer.domElement.dataset.rendered = 'true';
      }
      if (walkthroughMotion.active) requestRender();
      else walkthroughMotion.stopClock();
    } else {
      if (orbitGlide) {
        const t = THREE.MathUtils.smoothstep(timestamp - orbitGlide.start, 0, ORBIT_GLIDE_MS);
        camera.position.copy(orbitGlide.position).addScaledVector(orbitGlide.offset, t);
        controls.target.copy(orbitGlide.target).addScaledVector(orbitGlide.offset, t);
        sceneDirty = true;
        if (t < 1) requestRender(); else orbitGlide = null;
      }
      // A change event schedules the next damping step. Once the controls settle,
      // leave no callback queued until an interaction or scene update wakes us.
      updateOrbitDamping(controls, lastOrbitFrame === undefined ? 1 / 60 : (timestamp - lastOrbitFrame) / 1000);
      lastOrbitFrame = animId === undefined ? undefined : timestamp;
      if (sceneDirty) {
        sceneDirty = false;
        renderer.render(scene, camera);
        renderer.domElement.dataset.rendered = 'true';
        // The selection outline and gizmo handles follow the frame just drawn.
        editOverlay?.refresh();
      }
    }
  }

  function onResize() {
    if (!container || !renderer) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    markSceneDirty();
  }

  function takeScreenshot() {
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
    renderer.domElement.dataset.rendered = 'true';
    const dataUrl = renderer.domElement.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = 'floorplan-3d.png';
    link.href = dataUrl;
    link.click();
  }

  function exportBlenderScene() {
    try {
      if (!wallGroup) throw new Error('The 3D scene is not ready.');
      const json = portableRenderSceneJSON(wallGroup, showAllFloors ? 'stacked-floors' : 'active-floor');
      const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      try {
        const link = document.createElement('a');
        link.href = url; link.download = 'openplan3d-render-scene.json'; link.click();
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
      renderExportMessage = 'Exported neutral geometry for the local Blender worker. Textures and photo cameras are omitted.';
    } catch (error) {
      renderExportMessage = error instanceof Error ? error.message : 'Could not export the render scene.';
    }
  }

  onMount(() => {
    const stopAISettings = openAISettings.subscribe(config => {
      cancelAIRender();
      openaiModel = getEffectiveModel(config);
    });
    // Without WebGL nothing below may start: every listener, observer and frame reaches the renderer.
    if (!init()) { stopAISettings(); return; }
    viewerMounted = true;
    editReady = true;
    markSceneDirty();
    // The one-time tip offers orbit and walkthrough, so only a view with a renderer uses it up.
    triggerTip('first-3d', 200, 80);

    // Rebuild 3D scene when photo textures finish loading
    const stopTextures = setTextureLoadCallback(() => {
      // New image pixels are not represented in the project's value snapshot.
      if (currentFloor) rebuildScene(true);
    });

    const resizeObs = new ResizeObserver(onResize);
    resizeObs.observe(container);

    const unsub = activeFloor.subscribe((f) => {
      if (currentFloor?.id !== f?.id) {
        closeCamera();
        if (walkthroughMode) exitWalkthroughMode();
      }
      currentFloor = f;
      if (f) rebuildScene();
    });
    // Room area labels are textures and must refresh when display units change.
    const stopSettings = projectSettings.subscribe((settings) => {
      controls.mouseButtons = orbitMouseButtons(settings.swap3dMouseButtons);
      if (currentFloor) rebuildScene();
    });

    const unsubSel = selectedElementId.subscribe((id) => {
      selectedWallId3D = id;
      wallHighlight.apply(wallMeshMap, id);
      markSceneDirty();
    });

    return () => {
      viewerMounted = false;
      cancelAIRender();
      stopAISettings();
      stopTextures();
      resizeObs.disconnect();
      unsub();
      stopSettings();
      unsubSel();
      if (animId !== undefined) cancelAnimationFrame(animId);
      animId = undefined;
      document.removeEventListener('keydown', onKeyDown, false);
      document.removeEventListener('keyup', onKeyUp, false);
      window.removeEventListener('blur', resetWalkthroughInput);
      document.removeEventListener('visibilitychange', resetWalkthroughInput);
      document.removeEventListener('focusin', onWalkthroughFocus);
      walkthroughMotion.reset();
      releaseCameraPreview();
      wallHighlight.clear();
      removeGhostPreview();
      skyTexture.dispose();
      sunLight.shadow.dispose();
      clearGroup(scene);
      wallMeshMap.clear();
      pointerControls.removeEventListener('change', markSceneDirty);
      pointerControls.dispose();
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', markSceneDirty);
      releaseRenderer(renderer);
    };
  });
</script>

<div bind:this={container} class="w-full h-full relative" role="region" aria-label={$t('viewerNav.region')}>
  {#if webglUnavailable}
    <div class="flex h-full items-center justify-center p-6">
      <p role="alert" class="max-w-md rounded-lg bg-black/80 px-4 py-3 text-center text-sm text-white">{$t('viewerNav.webglUnavailable')}</p>
    </div>
  {:else}<!-- Every control below needs the renderer. -->
  {#if editReady}<EditOverlay bind:this={editOverlay} viewer={editViewer} mode={editOverlayMode} />{/if}
  <div class="absolute bottom-16 left-4 z-10 max-w-xs">
    {#if renderExportMessage}<p role="status" class="mb-2 rounded bg-black/80 p-2 text-xs text-white">{renderExportLabels[renderExportMessage] ? $t(renderExportLabels[renderExportMessage]) : renderExportMessage}</p>{/if}
    <button class="rounded bg-black/70 px-3 py-2 text-sm text-white hover:bg-black/80" onclick={exportBlenderScene}
      title={$t('viewerExport.help')}>{$t('viewerExport.button')}</button>
  </div>
  {#if showAllFloors && currentFloor}
    <div class="absolute bottom-4 right-4 z-10 flex flex-col items-end gap-1.5 pointer-events-none">
      <!-- The visible caption gives way on phones so the control clears Export Blender Scene. -->
      <div role="group" aria-label={$t('viewerNav.otherFloors')} class="pointer-events-auto flex items-center gap-1 rounded bg-black/70 p-1 text-xs text-white">
        <span class="hidden px-1.5 sm:inline" aria-hidden="true">{$t('viewerNav.otherFloors')}</span>
        {#each OTHER_FLOOR_STYLES as option (option.style)}
          <button type="button" aria-pressed={otherFloorsStyle === option.style} onclick={() => setOtherFloorsStyle(option.style)}
            class="rounded px-2 py-1 transition-colors {otherFloorsStyle === option.style ? 'bg-purple-600 text-white' : 'hover:bg-white/15'}"
          >{$t(option.label)}</button>
        {/each}
      </div>
      <div class="rounded bg-black/70 px-3 py-2 text-xs text-white">
        {$t('viewerExport.elevation', { name: currentFloor.name, value: activeFloorElevation })}
      </div>
    </div>
  {/if}
  <!-- 3D Toolbar Row -->
  <div class="absolute top-4 right-4 z-50 flex gap-1.5">
    <!-- Multi-Floor Stacking Toggle -->
    <button
      onclick={() => { showAllFloors = !showAllFloors; rebuildScene(); }}
      class="p-2 rounded-lg transition-colors {showAllFloors ? 'bg-purple-600 text-white ring-2 ring-purple-300' : 'bg-black/70 text-white hover:bg-black/80'}"
      title={showAllFloors ? $t('viewerNav.activeFloor') : $t('viewerNav.allFloors')}
      aria-label={showAllFloors ? $t('viewerNav.activeFloor') : $t('viewerNav.allFloors')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="4" y="14" width="16" height="4" rx="1"/>
        <rect x="4" y="8" width="16" height="4" rx="1" opacity="0.6"/>
        <rect x="4" y="2" width="16" height="4" rx="1" opacity="0.3"/>
      </svg>
    </button>

    <!-- Top-Down View Button -->
    <button
      onclick={viewTopDown}
      class="p-2 rounded-lg bg-black/70 text-white hover:bg-black/80 transition-colors"
      title={$t('viewerNav.top')}
      aria-label={$t('viewerNav.top')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="12" r="10"/>
        <line x1="12" y1="2" x2="12" y2="6"/>
        <line x1="12" y1="18" x2="12" y2="22"/>
        <line x1="2" y1="12" x2="6" y2="12"/>
        <line x1="18" y1="12" x2="22" y2="12"/>
      </svg>
    </button>

    <!-- Wall Transparency Toggle -->
    <button
      onclick={toggleWallTransparency}
      class="p-2 rounded-lg transition-colors {wallsTransparent ? 'bg-blue-600 text-white ring-2 ring-blue-300' : 'bg-black/70 text-white hover:bg-black/80'}"
      title={wallsTransparent ? $t('viewerNav.solid') : $t('viewerNav.transparent')}
      aria-label={wallsTransparent ? $t('viewerNav.solid') : $t('viewerNav.transparent')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="3" width="18" height="18" rx="2" opacity={wallsTransparent ? 0.3 : 1}/>
        <line x1="3" y1="12" x2="21" y2="12"/>
        <line x1="12" y1="3" x2="12" y2="21"/>
      </svg>
    </button>

    <!-- Edit Mode Toggle (not in Look) -->
    {#if !$viewOnly}
    <button
      onclick={() => { editMode = !editMode; if (editMode && walkthroughMode) { exitWalkthroughMode(); } if (!editMode) { selectedElementId.set(null); } }}
      class="p-2 rounded-lg transition-colors {editMode ? 'bg-blue-600 text-white ring-2 ring-blue-300' : 'bg-black/70 text-white hover:bg-black/80'}"
      title={editMode ? $t('viewerNav.exitEdit') : $t('viewerNav.editHelp')}
      aria-label={editMode ? $t('viewerNav.exitEdit') : $t('viewerNav.edit')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
      </svg>
    </button>
    {/if}

    <!-- Interior Camera Button -->
    <button
      onclick={() => {
        if (cameraPlacementMode) {
          cameraPlacementMode = false;
        } else {
          cameraPlacementMode = true;
          cameraPlaced = false;
          editMode = true;
          if (walkthroughMode) exitWalkthroughMode();
          furniturePlacementMode = false;
        }
      }}
      class="p-2 rounded-lg transition-colors {cameraPlacementMode ? 'bg-blue-600 text-white ring-2 ring-blue-300' : 'bg-black/70 text-white hover:bg-black/80'}"
      title={cameraPlacementMode ? $t('viewerNav.cameraCancel') : $t('viewerNav.cameraHelp')}
      aria-label={$t('viewerNav.camera')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M23 7l-7 5 7 5V7z"/>
        <rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>
      </svg>
    </button>

    <!-- 3D Screenshot Button -->
    <button
      onclick={takeScreenshot}
      class="p-2 rounded-lg bg-black/70 text-white hover:bg-black/80 transition-colors"
      title={$t('viewerNav.screenshot')}
      aria-label={$t('viewerNav.screenshot')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
        <circle cx="12" cy="13" r="4"/>
      </svg>
    </button>

    <!-- Walkthrough Mode Toggle Button -->
    <button
      onclick={toggleWalkthroughMode}
      class="p-2 rounded-lg bg-black/70 text-white hover:bg-black/80 transition-colors"
      title={walkthroughMode ? $t('viewerNav.exitWalk') : $t('viewerNav.enterWalk')}
      aria-label={walkthroughMode ? $t('viewerNav.exitWalk') : $t('viewerNav.enterWalk')}
  >
    {#if walkthroughMode}
      <!-- Exit/Eye closed icon -->
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/>
        <line x1="1" y1="1" x2="23" y2="23"/>
      </svg>
    {:else}
      <!-- Walking person icon -->
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="12" cy="4" r="2"/>
        <path d="M10 16v6"/>
        <path d="M14 16v6"/>
        <path d="M12 6h2l4 4"/>
        <path d="M10 14l2-2 1 2"/>
      </svg>
    {/if}
    </button>
  </div><!-- end 3D toolbar row -->

  {#if cameraPlacementMode && !cameraPlaced}
    <div class="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-black/80 text-white px-4 py-2 rounded-lg text-sm backdrop-blur-sm">
      {$t('viewerNav.cameraPosition')}
    </div>
  {:else if cameraPlacementMode && cameraPlaced}
    <div class="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-black/80 text-white px-4 py-2 rounded-lg text-sm backdrop-blur-sm">
      {$t('viewerNav.cameraAim')}
    </div>
  {/if}

  <!-- Camera Preview Panel -->
  {#if cameraPreviewOpen && cameraPlaced}
    <div class="absolute bottom-4 right-4 z-[60] bg-gray-900/95 rounded-xl shadow-2xl backdrop-blur-sm overflow-y-auto max-w-[calc(100vw-2rem)]" style="width: 420px; max-height: calc(100vh - 8rem);">
      <div class="flex items-center justify-between px-3 py-2 border-b border-gray-700">
        <span class="text-white text-sm font-medium">{$t('viewerCamera.title')}</span>
        <div class="flex gap-2">
          <button class="text-xs text-blue-400 hover:text-blue-300" onclick={() => { cancelAIRender(); aiRenderOpen = !aiRenderOpen; }}>
            {aiRenderOpen ? $t('viewerAI.hide') : $t('viewerAI.show')}
          </button>
          <button class="text-gray-400 hover:text-white text-lg leading-none" onclick={closeCamera} aria-label={$t('viewerCamera.close')}>✕</button>
        </div>
      </div>
      <!-- Preview canvas with drag-to-rotate -->
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="relative cursor-grab active:cursor-grabbing"
        onpointerdown={(e) => { previewDragStart = { x: e.clientX, y: e.clientY, yaw: cameraYaw, pitch: cameraPitch }; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
        onpointermove={(e) => { if (!previewDragStart) return; const dx = e.clientX - previewDragStart.x; const dy = e.clientY - previewDragStart.y; cameraYaw = previewDragStart.yaw + dx * 0.5; cameraPitch = Math.max(-45, Math.min(45, previewDragStart.pitch - dy * 0.3)); cameraPreviewDirty = true; }}
        onpointerup={() => { previewDragStart = null; }}
      >
        <canvas use:attachCameraPreview aria-label={$t('viewerCamera.preview')} width="384" height="216" class="w-full pointer-events-none"></canvas>
        <div class="absolute bottom-1 left-1 text-[10px] text-white/50 pointer-events-none">{$t('viewerCamera.look')}</div>
      </div>

      <!-- Movement arrows -->
      <div class="flex items-center justify-center gap-1 py-1.5 border-b border-gray-800">
        <span class="text-[10px] text-gray-500 mr-2">{$t('viewerCamera.move')}</span>
        <button class="w-7 h-7 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs flex items-center justify-center" onclick={() => moveCameraRelative(0, -10)} title={$t('viewerCamera.left')} aria-label={$t('viewerCamera.left')}>←</button>
        <div class="flex flex-col gap-0.5">
          <button class="w-7 h-7 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs flex items-center justify-center" onclick={() => moveCameraRelative(10, 0)} title={$t('viewerCamera.forward')} aria-label={$t('viewerCamera.forward')}>↑</button>
          <button class="w-7 h-7 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs flex items-center justify-center" onclick={() => moveCameraRelative(-10, 0)} title={$t('viewerCamera.back')} aria-label={$t('viewerCamera.back')}>↓</button>
        </div>
        <button class="w-7 h-7 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs flex items-center justify-center" onclick={() => moveCameraRelative(0, 10)} title={$t('viewerCamera.right')} aria-label={$t('viewerCamera.right')}>→</button>
      </div>

      <div class="px-3 py-2 space-y-1.5">
        <label class="flex items-center justify-between text-xs text-gray-300">
          <span>{$t('viewerCamera.fov')}</span>
          <div class="flex items-center gap-2">
            <input type="range" min="50" max="120" bind:value={cameraFOV} class="w-28 h-1 accent-blue-400"
              oninput={() => { cameraPreviewDirty = true; }} />
            <span class="w-10 text-right">{cameraFOV}°</span>
          </div>
        </label>
        <label class="flex items-center justify-between text-xs text-gray-300">
          <span>{$t('viewerCamera.height')}</span>
          <div class="flex items-center gap-2">
            <input type="range" min="80" max="220" bind:value={cameraHeight} class="w-28 h-1 accent-blue-400"
              oninput={() => { cameraPreviewDirty = true; }} />
            <span class="w-10 text-right">{cameraHeight}cm</span>
          </div>
        </label>
        <label class="flex items-center gap-2 text-xs text-gray-300 cursor-pointer select-none">
          <input type="checkbox" bind:checked={cameraXrayWalls} class="accent-blue-400" onchange={() => { cameraPreviewDirty = true; }} />
          <span>{$t('viewerCamera.xray')}</span>
        </label>
        <div class="flex gap-2 pt-1">
          <button
            class="flex-1 px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-500 transition-colors"
            onclick={captureInteriorPhoto}
          >
            {$t('viewerCamera.capture')}
          </button>
          <button
            class="px-3 py-1.5 bg-gray-700 text-gray-300 text-sm rounded-lg hover:bg-gray-600 transition-colors"
            onclick={() => { cameraPlacementMode = true; cameraPlaced = false; }}
          >
            {$t('viewerCamera.reposition')}
          </button>
        </div>
      </div>

      <!-- AI Render Section -->
      {#if aiRenderOpen}
        <div class="border-t border-gray-700 px-3 py-3 space-y-2">
          <div class="text-xs font-medium text-white">{$t('viewerAI.title')}</div>

          <!-- Provider toggle -->
          <div class="flex rounded-lg overflow-hidden border border-gray-700">
            <button
              class="flex-1 text-xs py-1.5 font-medium transition-colors {aiProvider === 'gemini' ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}"
              onclick={() => { cancelAIRender(); aiProvider = 'gemini'; }}
            >Gemini</button>
            <button
              class="flex-1 text-xs py-1.5 font-medium transition-colors {aiProvider === 'openai' ? 'bg-green-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-gray-200'}"
              onclick={() => { cancelAIRender(); aiProvider = 'openai'; }}
            >OpenAI</button>
          </div>

          {#if aiProvider === 'gemini'}
            <label class="block">
              <span class="text-[10px] text-gray-400 block mb-1">{$t('viewerAI.model')}</span>
              <select bind:value={aiModel} disabled={aiRendering} class="w-full bg-gray-800 text-gray-200 text-xs rounded px-1.5 py-1.5 border border-gray-700">
                {#each AI_MODELS as m}<option value={m.id}>{m.name} — {$t(m.desc)}</option>{/each}
              </select>
            </label>
          {:else}
            <div class="text-gray-200 space-y-2">
              <p class="text-xs break-all">{$t('viewerAI.provider', { destination: providerDestination() })}</p>
              <OpenAIModelPicker config={$openAISettings} bind:model={openaiModel} id="render-openai-model" disabled={aiRendering} onchange={saveRenderModel} />
              <p class="text-xs text-gray-400">{$t('viewerAI.disclosure')}</p>
            </div>
          {/if}

          <div class="grid grid-cols-3 gap-2">
            <label class="block">
              <span class="text-[10px] text-gray-400 block mb-1">{$t('viewerAI.style')}</span>
              <select bind:value={aiRenderStyle} class="w-full bg-gray-800 text-gray-200 text-xs rounded px-1.5 py-1 border border-gray-700">
                {#each STYLE_OPTIONS as opt}<option value={opt}>{aiRenderLabels[opt] ? $t(aiRenderLabels[opt]) : opt}</option>{/each}
              </select>
            </label>
            <label class="block">
              <span class="text-[10px] text-gray-400 block mb-1">{$t('viewerAI.lighting')}</span>
              <select bind:value={aiRenderLighting} class="w-full bg-gray-800 text-gray-200 text-xs rounded px-1.5 py-1 border border-gray-700">
                {#each LIGHTING_OPTIONS as opt}<option value={opt}>{aiRenderLabels[opt] ? $t(aiRenderLabels[opt]) : opt}</option>{/each}
              </select>
            </label>
            <label class="block">
              <span class="text-[10px] text-gray-400 block mb-1">{$t('viewerAI.mood')}</span>
              <select bind:value={aiRenderMood} class="w-full bg-gray-800 text-gray-200 text-xs rounded px-1.5 py-1 border border-gray-700">
                {#each MOOD_OPTIONS as opt}<option value={opt}>{aiRenderLabels[opt] ? $t(aiRenderLabels[opt]) : opt}</option>{/each}
              </select>
            </label>
          </div>

          <label class="block">
            <span class="text-[10px] text-gray-400 block mb-1">{$t('viewerAI.extra')}</span>
            <input type="text" bind:value={aiRenderExtra} placeholder={$t('viewerAI.placeholder')}
              class="w-full bg-gray-800 text-gray-200 text-xs rounded px-2 py-1.5 border border-gray-700 placeholder:text-gray-600" />
          </label>

          <details class="text-[10px] text-gray-500">
            <summary class="cursor-pointer hover:text-gray-400">{$t('viewerAI.prompt')}</summary>
            <p class="mt-1 p-2 bg-gray-800 rounded text-gray-400 leading-relaxed">{buildAIPrompt()}</p>
          </details>

          <button
            class="w-full px-3 py-2 bg-purple-600 text-white text-sm font-medium rounded-lg hover:bg-purple-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
            onclick={runAIRender}
            disabled={aiRendering}
          >
            {#if aiRendering}
              <span class="animate-spin">⏳</span> {$t('viewerAI.rendering')}
            {:else}
              {$t('viewerAI.generate')}
            {/if}
          </button>

          {#if aiRendering}
            <button type="button" onclick={cancelAIRender} class="w-full py-2 text-sm text-gray-200 border border-gray-600 rounded-lg">{$t('viewerAI.cancel')}</button>
          {/if}

          {#if aiRenderError}
            <div class="bg-red-900/30 border border-red-700 rounded-lg p-3 space-y-2">
              <div class="text-xs font-medium text-red-400">{$t('viewerAI.failed')}</div>
              <pre class="text-[10px] text-red-300 whitespace-pre-wrap break-all max-h-32 overflow-y-auto select-all cursor-text font-mono bg-red-950/40 rounded p-2">{aiRenderMessage(aiRenderError, $locale)}</pre>
              <button
                class="text-[10px] text-red-400 hover:text-red-300 underline"
                onclick={() => { navigator.clipboard.writeText(aiRenderError ?? ''); }}
              >{$t('viewerAI.copy')}</button>
            </div>
          {/if}

          {#if aiRenderResult}
            <div class="space-y-2">
              <img src={aiRenderResult} alt={$t('viewerAI.result')} class="w-full rounded-lg" />
              <button
                class="w-full px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-500 transition-colors"
                onclick={downloadAIRender}
              >
                {$t('viewerAI.download')}
              </button>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#if walkthroughMode}
    <!-- Crosshair -->
    <div class="absolute inset-0 pointer-events-none z-10 flex items-center justify-center">
      <div class="w-4 h-4">
        <svg width="16" height="16" viewBox="0 0 16 16" class="text-white drop-shadow-lg">
          <line x1="8" y1="2" x2="8" y2="6" stroke="currentColor" stroke-width="1"/>
          <line x1="8" y1="10" x2="8" y2="14" stroke="currentColor" stroke-width="1"/>
          <line x1="2" y1="8" x2="6" y2="8" stroke="currentColor" stroke-width="1"/>
          <line x1="10" y1="8" x2="14" y2="8" stroke="currentColor" stroke-width="1"/>
        </svg>
      </div>
    </div>

    <!-- Controls Panel -->
    <div class="absolute top-4 left-4 z-10 bg-black/70 text-white text-xs rounded-lg backdrop-blur-sm p-3 space-y-2 min-w-[180px]">
      <div class="font-semibold text-white/90 mb-1">{$t('viewerNav.walkControls')}</div>
      {#if walkthroughMouseUnavailable}
        <p role="status" class="max-w-56 text-amber-200">{$t('viewerNav.mouseUnavailable')}</p>
      {/if}
      <label class="flex items-center justify-between gap-2">
        <span class="text-white/70">{$t('viewerNav.eyeHeight')}</span>
        <div class="flex items-center gap-1">
          <input type="range" min="80" max="220" bind:value={eyeHeight} oninput={markSceneDirty} class="w-16 h-1 accent-blue-400" />
          <span class="w-10 text-right">{eyeHeight}cm</span>
        </div>
      </label>
      <label class="flex items-center justify-between gap-2">
        <span class="text-white/70">{$t('viewerNav.walkSpeed')}</span>
        <div class="flex items-center gap-1">
          <input type="range" min="100" max="1000" step="50" bind:value={moveSpeed} class="w-16 h-1 accent-blue-400" />
          <span class="w-10 text-right">{moveSpeed}</span>
        </div>
      </label>
      <label class="flex items-center justify-between gap-2">
        <span class="text-white/70">{$t('viewerNav.sprintSpeed')}</span>
        <div class="flex items-center gap-1">
          <input type="range" min="200" max="2000" step="100" bind:value={sprintSpeed} class="w-16 h-1 accent-blue-400" />
          <span class="w-10 text-right">{sprintSpeed}</span>
        </div>
      </label>
    </div>

    <!-- Help Text -->
    <div class="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-10">
      <div class="bg-black/70 text-white text-sm px-4 py-2 rounded-lg backdrop-blur-sm">
        {$t('viewerNav.walkHelp')}
      </div>
    </div>
  {/if}

  {#if editMode && !walkthroughMode && !$viewOnly}
    <!-- w-max: centred with left-1/2, the hint would otherwise wrap at half the view's width. On a phone it sits above the export button. -->
    <div class="absolute bottom-4 max-md:bottom-28 left-1/2 transform -translate-x-1/2 z-10 w-max max-w-[calc(100%-2rem)]">
      <div class="bg-blue-600/90 text-white text-sm px-4 py-2 rounded-lg backdrop-blur-sm flex items-center gap-2">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
        {#if furniturePlacementMode}
          {$t('viewerFurniture.hint', { name: selectedCatalogId ? furnitureName(selectedCatalogId, $locale) : $t('viewerFurniture.fallback') })}
        {:else}
          {$t('viewerEdit.hint')}
        {/if}
      </div>
    </div>

    <!-- Furniture Placement Toggle -->
    <button
      onclick={() => { furniturePlacementMode = !furniturePlacementMode; if (!furniturePlacementMode) { removeGhostPreview(); selectedCatalogId = null; furniturePickerOpen = false; } else { furniturePickerOpen = true; } }}
      class="absolute top-16 right-28 z-50 p-2 rounded-lg transition-colors {furniturePlacementMode ? 'bg-green-600 text-white ring-2 ring-green-300' : 'bg-black/70 text-white hover:bg-black/80'}"
      title={furniturePlacementMode ? $t('viewerFurniture.exit') : $t('viewerFurniture.place')}
      aria-label={furniturePlacementMode ? $t('viewerFurniture.exit') : $t('viewerFurniture.place')}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <rect x="3" y="12" width="18" height="8" rx="1"/>
        <path d="M5 12V8a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/>
        <line x1="5" y1="20" x2="5" y2="22"/>
        <line x1="19" y1="20" x2="19" y2="22"/>
      </svg>
    </button>

    <!-- Furniture Picker Panel -->
    {#if furniturePlacementMode && furniturePickerOpen}
      <div class="absolute top-4 left-4 z-50 bg-black/85 text-white rounded-lg backdrop-blur-sm w-56 max-h-[70vh] flex flex-col overflow-hidden select-none">
        <div class="p-2 border-b border-white/10 flex items-center justify-between">
          <span class="font-semibold text-sm">{$t('viewerFurniture.title')}</span>
          <button onclick={() => { furniturePickerOpen = false; }} aria-label={$t('viewerFurniture.close')} class="text-white/50 hover:text-white text-lg leading-none">&times;</button>
        </div>
        <!-- Category tabs -->
        <div class="flex flex-wrap gap-1 p-2 border-b border-white/10">
          {#each furnitureCategories.filter(c => c !== 'Electrical' && c !== 'Plumbing') as cat}
            <button
              onclick={() => { furniturePickerCategory = cat; }}
              aria-pressed={furniturePickerCategory === cat}
              class="px-2 py-0.5 rounded text-[10px] transition-colors {furniturePickerCategory === cat ? 'bg-green-600 text-white' : 'bg-white/10 hover:bg-white/20 text-white/70'}"
            >{catalogCategoryLabels[cat] ? $t(catalogCategoryLabels[cat]) : cat}</button>
          {/each}
        </div>
        <!-- Items -->
        <div class="overflow-y-auto p-1 flex-1">
          {#each furnitureCatalog.filter(f => f.category === furniturePickerCategory && !f.symbol) as item}
            <button
              onclick={() => { selectedCatalogId = item.id; removeGhostPreview(); }}
              class="w-full text-left px-2 py-1.5 rounded text-xs flex items-center gap-2 transition-colors {selectedCatalogId === item.id ? 'bg-green-600/80 text-white' : 'hover:bg-white/10 text-white/80'}"
            >
              <span class="text-base">{item.icon}</span>
              <span>{furnitureName(item.id, $locale)}</span>
              <span class="ml-auto text-[10px] text-white/40">{item.width}×{item.depth}</span>
            </button>
          {/each}
        </div>
      </div>
    {/if}
  {/if}

  <!-- Lighting Controls Toggle Button -->
  <button
    onclick={() => { lightingPanelOpen = !lightingPanelOpen; }}
    class="absolute bottom-4 left-4 md:left-14 z-50 p-2 rounded-lg transition-colors {lightingPanelOpen ? 'bg-amber-500 text-white ring-2 ring-amber-300' : 'bg-black/70 text-white hover:bg-black/80'}"
    title={$t('viewerLighting.title')}
    aria-label={$t('viewerLighting.title')}
    aria-expanded={lightingPanelOpen}
  >
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      <circle cx="12" cy="12" r="5"/>
      <line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
      <line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
    </svg>
  </button>

  <!-- Lighting Controls Panel -->
  {#if lightingPanelOpen}
    <div class="absolute bottom-14 left-4 md:left-14 z-50 bg-black/80 text-white text-xs rounded-lg backdrop-blur-sm p-3 space-y-3 min-w-[220px] select-none">
      <div class="font-semibold text-white/90 text-sm flex items-center gap-1.5">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/></svg>
        {$t('viewerLighting.title')}
      </div>

      <!-- Time of Day Presets -->
      <div class="space-y-1">
        <span class="text-white/60 text-[10px] uppercase tracking-wide">{$t('viewerLighting.time')}</span>
        <div class="flex gap-1">
          {#each (['morning', 'noon', 'evening', 'night'] as const) as preset}
            <button
              onclick={() => applyTimePreset(preset)}
              aria-pressed={timeOfDay === preset}
              class="flex-1 px-1.5 py-1 rounded text-[11px] transition-colors {timeOfDay === preset ? 'bg-amber-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white/80'}"
            >
              {preset === 'morning' ? '🌅' : preset === 'noon' ? '☀️' : preset === 'evening' ? '🌇' : '🌙'}
              <span class="block capitalize">{$t(`viewerLighting.${preset}`)}</span>
            </button>
          {/each}
        </div>
      </div>

      <!-- Sun Position -->
      <label class="block space-y-0.5">
        <div class="flex justify-between text-white/60">
          <span>{$t('viewerLighting.azimuth')}</span><span>{sunAzimuth}°</span>
        </div>
        <input type="range" min="0" max="360" bind:value={sunAzimuth} oninput={() => { timeOfDay = null; updateSunPosition(); }} class="w-full h-1 accent-amber-400" />
      </label>

      <!-- Sun Elevation -->
      <label class="block space-y-0.5">
        <div class="flex justify-between text-white/60">
          <span>{$t('viewerLighting.elevation')}</span><span>{sunElevation}°</span>
        </div>
        <input type="range" min="0" max="90" bind:value={sunElevation} oninput={() => { timeOfDay = null; updateSunPosition(); }} class="w-full h-1 accent-amber-400" />
      </label>

      <!-- Ambient Intensity -->
      <label class="block space-y-0.5">
        <div class="flex justify-between text-white/60">
          <span>{$t('viewerLighting.ambient')}</span><span>{Math.round(ambientIntensity * 100)}%</span>
        </div>
        <input type="range" min="0" max="100" value={Math.round(ambientIntensity * 100)} oninput={(e) => { ambientIntensity = parseInt(e.currentTarget.value) / 100; timeOfDay = null; updateAmbientIntensity(); }} class="w-full h-1 accent-blue-400" />
      </label>
    </div>
  {/if}
  {/if}<!-- end of the controls that need the renderer -->
</div>
