import * as THREE from 'three';
import { DiepTankDef } from './tankDefinitions';
import { COLORS } from './rules';
import { DEFAULT_HULL_MODEL, HullModelId, getHullModelSpec } from './hullModels';
import { HULL_SHARED_GEOMETRIES, buildSelectedTankLowerHull } from './hullVariants';

export interface TankVisualRig {
  root: THREE.Group;
  hullGroup: THREE.Group;
  turretPivot: THREE.Group;
  barrelSlides: {
    mesh: THREE.Object3D;
    baseZ: number;
    recoilOffset: number;
    halfLen: number;
    muzzleZ: number;
  }[];
  autoTurretPivots: THREE.Group[];
  autoTurretSlides: { barrel: THREE.Object3D; baseZ: number; recoilOffset: number; halfLen: number }[];
  autoTurretRotator: THREE.Group | null;
  spinRing: THREE.Object3D | null;
  spinRingSpeed: number;
  spinRingSecondary: THREE.Object3D | null;
  spinRingSecondarySpeed: number;
  wheels: { mesh: THREE.Object3D; radius: number }[];
  trackScrollUniform: { value: number } | null;
  trackUVScale: number;
  bodyMaterials: THREE.MeshStandardMaterial[];
  fadeMaterials: THREE.MeshStandardMaterial[];
  teamMaterials: THREE.MeshStandardMaterial[];
  shadowDisc: THREE.Mesh;
}

// Shared procedural textures & base geometries for fast reuse
const cachedFloorTextures = new Map<string, THREE.CanvasTexture>();
let cachedShadowTexture: THREE.CanvasTexture | null = null;
let cachedTrackColorTex: THREE.CanvasTexture | null = null;
let cachedTrackBumpTex: THREE.CanvasTexture | null = null;

export function createArenaFloorTexture(
  maxAnisotropy: number,
  showGrid = true,
  darkMode = false
): THREE.CanvasTexture {
  const key = `${showGrid ? 'grid' : 'solid'}-${darkMode ? 'dark' : 'light'}`;
  const cached = cachedFloorTextures.get(key);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Clean Diep-inspired tactical matte concrete grid (light or dark mode)
  ctx.fillStyle = darkMode ? '#1b2434' : '#d7dde6';
  ctx.fillRect(0, 0, size, size);

  // Subtle surface variation
  ctx.fillStyle = darkMode ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 600; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    ctx.fillRect(x, y, 3, 3);
  }

  if (showGrid) {
    // Minor grid lines (4x4 subdivisions)
    ctx.strokeStyle = darkMode
      ? 'rgba(110, 136, 175, 0.22)'
      : 'rgba(130, 145, 165, 0.28)';
    ctx.lineWidth = 2;
    const step = size / 4;
    for (let i = 0; i <= 4; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }

    // Bold tile border
    ctx.strokeStyle = darkMode
      ? 'rgba(128, 156, 198, 0.34)'
      : 'rgba(105, 120, 142, 0.45)';
    ctx.lineWidth = 4;
    ctx.strokeRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  cachedFloorTextures.set(key, tex);
  return tex;
}

/**
 * Procedural single-pitch track link texture pair (Albedo + Height/Bump),
 * applied EXCLUSIVELY to the tank tracks so treads visibly scroll along U.
 */
function createTrackTreadTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  if (cachedTrackColorTex && cachedTrackBumpTex) {
    return { map: cachedTrackColorTex, bumpMap: cachedTrackBumpTex };
  }

  if (typeof document === 'undefined') {
    const map = new THREE.DataTexture(new Uint8Array([30, 38, 48, 255]), 1, 1);
    map.needsUpdate = true;
    const bumpMap = new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1);
    bumpMap.needsUpdate = true;
    cachedTrackColorTex = map as unknown as THREE.CanvasTexture;
    cachedTrackBumpTex = bumpMap as unknown as THREE.CanvasTexture;
    return { map: cachedTrackColorTex, bumpMap: cachedTrackBumpTex };
  }

  const w = 256;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;

  // 1. Recessed rubber link valley base
  cCtx.fillStyle = '#12161d';
  cCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = '#242424';
  bCtx.fillRect(0, 0, w, h);

  // 2. Central link plate bed (leaves dark outer pin shoulders on V margins)
  const padTop = Math.round(h * 0.08);
  const padBot = Math.round(h * 0.92);
  cCtx.fillStyle = '#1c232d';
  cCtx.fillRect(10, padTop, w - 20, padBot - padTop);
  bCtx.fillStyle = '#525252';
  bCtx.fillRect(10, padTop, w - 20, padBot - padTop);

  // 3. Twin staggered steel/rubber chevron tread blocks (high contrast for clarity at distance)
  const drawChevronBlock = (x0: number, y0: number, y1: number, slant: number) => {
    const bw = Math.round(w * 0.56);
    cCtx.beginPath();
    cCtx.moveTo(x0, y0);
    cCtx.lineTo(x0 + bw, y0 + slant);
    cCtx.lineTo(x0 + bw, y1 + slant);
    cCtx.lineTo(x0, y1);
    cCtx.closePath();
    cCtx.fillStyle = '#333f4f';
    cCtx.fill();

    // Brushed metallic leading crest line
    cCtx.strokeStyle = '#576880';
    cCtx.lineWidth = 6;
    cCtx.beginPath();
    cCtx.moveTo(x0 + 4, y0 + 4);
    cCtx.lineTo(x0 + bw - 4, y0 + slant + 4);
    cCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(x0, y0);
    bCtx.lineTo(x0 + bw, y0 + slant);
    bCtx.lineTo(x0 + bw, y1 + slant);
    bCtx.lineTo(x0, y1);
    bCtx.closePath();
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fill();
  };

  // Top & bottom asymmetrical dual tread pads + center guide cleat
  drawChevronBlock(22, Math.round(h * 0.13), Math.round(h * 0.42), 18);
  drawChevronBlock(22, Math.round(h * 0.58), Math.round(h * 0.87), -18);

  // Secondary cross grouser bar for clear rhythmic scroll strobe at high & low speed
  cCtx.fillStyle = '#475569';
  cCtx.fillRect(w - 64, Math.round(h * 0.14), 42, Math.round(h * 0.72));
  cCtx.fillStyle = '#64748b';
  cCtx.fillRect(w - 60, Math.round(h * 0.16), 12, Math.round(h * 0.68));

  bCtx.fillStyle = '#f2f2f2';
  bCtx.fillRect(w - 64, Math.round(h * 0.14), 42, Math.round(h * 0.72));

  // Center rubber spine divider
  cCtx.fillStyle = '#252f3d';
  cCtx.fillRect(16, Math.round(h * 0.46), w - 90, Math.round(h * 0.08));
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(16, Math.round(h * 0.46), w - 90, Math.round(h * 0.08));

  // 4. Outer metallic hinge pins along both edges (visible on belt side walls & outer edge)
  for (const py of [Math.round(h * 0.04), Math.round(h * 0.96)]) {
    cCtx.fillStyle = '#5a6b82';
    cCtx.fillRect(6, py - 6, 44, 12);
    cCtx.fillRect(w - 50, py - 6, 44, 12);
    bCtx.fillStyle = '#b8b8b8';
    bCtx.fillRect(6, py - 6, 44, 12);
    bCtx.fillRect(w - 50, py - 6, 44, 12);
  }

  // Crisp dark link joint seam at X = 0 / W
  cCtx.fillStyle = '#090c11';
  cCtx.fillRect(0, 0, 8, h);
  bCtx.fillStyle = '#0c0c0c';
  bCtx.fillRect(0, 0, 8, h);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;

  cachedTrackColorTex = map;
  cachedTrackBumpTex = bumpMap;
  return { map, bumpMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTexture) return cachedShadowTexture;
  if (typeof document === 'undefined') {
    const tex = new THREE.DataTexture(new Uint8Array([10, 15, 25, 160]), 1, 1);
    tex.needsUpdate = true;
    cachedShadowTexture = tex as unknown as THREE.CanvasTexture;
    return cachedShadowTexture;
  }
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.1,
    size / 2,
    size / 2,
    size * 0.5
  );
  grad.addColorStop(0, 'rgba(10, 15, 25, 0.62)');
  grad.addColorStop(0.65, 'rgba(10, 15, 25, 0.25)');
  grad.addColorStop(1, 'rgba(10, 15, 25, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  cachedShadowTexture = tex;
  return tex;
}

const shadowGeo = new THREE.PlaneGeometry(1, 1);
shadowGeo.rotateX(-Math.PI / 2);

// Uniform structural dimensions across EVERY tank class:
// Turret Diameter = 2.50, Turret Height = 0.92
// Lower Hull Length = 2 * 2.50 = 5.00
// Lower Hull Width = 1.25 * 2.50 = 3.125
// Lower Hull Height = 1.5 * 0.92 = 1.38
export const TANK_TURRET_RADIUS = 1.25;
export const TANK_TURRET_HEIGHT = 0.92;
export const TANK_HULL_LENGTH = TANK_TURRET_RADIUS * 2 * 2; // 5.00
export const TANK_HULL_WIDTH = TANK_TURRET_RADIUS * 2 * 1.25; // 3.125
export const TANK_HULL_HEIGHT = TANK_TURRET_HEIGHT * 1.5; // 1.38
export const TANK_TURRET_MOUNT_Y = TANK_HULL_HEIGHT + 0.04; // 1.42 (0.04 clean clearance above 1.38 deck)

// Shared procedurally profiled hull & turret geometries (built once for fast reuse across all tanks)
const boreCylGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.024, 20);
boreCylGeo.rotateX(Math.PI / 2);

// Chamfered cylindrical Diep turret dome (radius 1.25, height 0.92)
const chamferedTurretGeo: THREE.BufferGeometry = (() => {
  const r = TANK_TURRET_RADIUS;
  const h = TANK_TURRET_HEIGHT;
  const bevel = 0.06;
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(r - bevel, 0),
    new THREE.Vector2(r, bevel),
    new THREE.Vector2(r, h - bevel),
    new THREE.Vector2(r - bevel, h),
    new THREE.Vector2(0, h),
  ];
  return new THREE.LatheGeometry(pts, 32);
})();

/**
 * Builds the ground-up 3D Tank (Armored Tracked Lower Hull + Rotating Diep Upper Turret).
 * Local forward direction is +Z. Bottom sits flush at y = 0.
 * ONLY the track belt uses procedural textures and scroll animation; all other parts are smooth untextured PBR.
 */
export function buildTankVisualRig(
  tankDef: DiepTankDef,
  teamColorHex: number,
  hullAccentHex?: number,
  unifiedDiepScale = false,
  hullModel: HullModelId = DEFAULT_HULL_MODEL
): TankVisualRig {
  const unifiedScale = 1.45 / 50; // Exact DIEP_TO_WORLD = 0.029
  const unifiedHullRatio = unifiedDiepScale ? 1.45 / TANK_TURRET_RADIUS : 1;

  const root = new THREE.Group();
  const hullGroup = new THREE.Group();
  const turretPivot = new THREE.Group();
  if (unifiedDiepScale) {
    hullGroup.scale.setScalar(unifiedHullRatio);
  }
  turretPivot.position.y = TANK_TURRET_MOUNT_Y * unifiedHullRatio;

  root.add(hullGroup);
  root.add(turretPivot);

  const bodyMaterials: THREE.MeshStandardMaterial[] = [];
  const canStealth = Boolean(tankDef.flags?.invisibility);
  const trackTex = createTrackTreadTextures();
  const trackScrollUniform = { value: 0 };
  const resolvedAccent = hullAccentHex ?? getHullModelSpec(hullModel).defaultAccentHex;

  // All non-track materials are strictly untextured (no bump/map/normal maps)
  const hullMat = new THREE.MeshStandardMaterial({
    color: resolvedAccent,
    roughness: 0.48,
    metalness: 0.34,
    transparent: canStealth,
  });
  const hullSecondaryMat = new THREE.MeshStandardMaterial({
    color: 0x263244,
    roughness: 0.40,
    metalness: 0.48,
    transparent: canStealth,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.28,
    metalness: 0.78,
    transparent: canStealth,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1b2432,
    roughness: 0.64,
    metalness: 0.32,
    transparent: canStealth,
  });
  // ONLY the tracks have albedo + bump tread textures and animated UV offset
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: trackTex.map,
    bumpMap: trackTex.bumpMap,
    bumpScale: 0.045,
    roughness: 0.78,
    metalness: 0.22,
    transparent: canStealth,
  });
  trackMat.customProgramCacheKey = () => 'tank-track-scroll-v1';
  trackMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTrackOffset = trackScrollUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <uv_pars_vertex>',
        `uniform float uTrackOffset;\n#include <uv_pars_vertex>`
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv.x -= uTrackOffset;
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv.x -= uTrackOffset;
        #endif`
      );
  };

  const turretMat = new THREE.MeshStandardMaterial({
    color: teamColorHex,
    roughness: 0.32,
    metalness: 0.24,
    transparent: canStealth,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: COLORS.barrel,
    roughness: 0.28,
    metalness: 0.72,
    transparent: canStealth,
  });
  const muzzleMat = new THREE.MeshStandardMaterial({
    color: 0x526072,
    roughness: 0.24,
    metalness: 0.84,
    transparent: canStealth,
  });
  const boreMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.95,
    metalness: 0.08,
    transparent: canStealth,
  });
  const teamGlowMat = new THREE.MeshStandardMaterial({
    color: teamColorHex,
    emissive: teamColorHex,
    emissiveIntensity: 0.48,
    roughness: 0.22,
    metalness: 0.1,
    transparent: canStealth,
  });

  bodyMaterials.push(turretMat, hullMat);
  const fadeMaterials: THREE.MeshStandardMaterial[] = [
    hullMat,
    hullSecondaryMat,
    trackMat,
    trimMat,
    darkMetalMat,
    turretMat,
    barrelMat,
    muzzleMat,
    boreMat,
    teamGlowMat,
  ];
  const teamMaterials: THREE.MeshStandardMaterial[] = [turretMat, teamGlowMat];

  // 1. Contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    depthWrite: false,
    opacity: 0.72,
  });
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.position.y = 0.02;
  shadowDisc.scale.set(4.5, 1, 5.0);
  root.add(shadowDisc);

  // 2. Lower Tank Hull (5.00 Length x 3.125 Width x 1.38 Height, flat deck at y = 1.38)
  const wheels: { mesh: THREE.Object3D; radius: number }[] = [];
  let trackUVScale = 22 / 10.68;
  if (tankDef.preAddon === 'dombase') {
    const baseLower = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.75, 0.86, 8),
      hullMat
    );
    baseLower.position.y = 0.43;
    baseLower.castShadow = true;
    baseLower.receiveShadow = true;
    hullGroup.add(baseLower);

    const baseDeck = new THREE.Mesh(
      new THREE.CylinderGeometry(1.98, 2.22, 0.52, 8),
      trimMat
    );
    baseDeck.position.y = 1.12;
    baseDeck.castShadow = true;
    hullGroup.add(baseDeck);

    shadowDisc.scale.set(6.8, 1, 6.8);
  } else {
    trackUVScale = buildSelectedTankLowerHull({
      hullModel,
      hullGroup,
      shadowDisc,
      wheels,
      materials: {
        hullMat,
        hullSecondaryMat,
        trimMat,
        darkMetalMat,
        trackMat,
        teamGlowMat,
      },
    });
  }

  // 3. Upper Diep Turret (Identical 1.25 radius x 0.92 height across ALL tanks)
  const barrelSlides: {
    mesh: THREE.Object3D;
    baseZ: number;
    recoilOffset: number;
    halfLen: number;
    muzzleZ: number;
  }[] = [];
  const autoTurretPivots: THREE.Group[] = [];
  const autoTurretSlides: { barrel: THREE.Object3D; baseZ: number; recoilOffset: number; halfLen: number }[] = [];
  let spinRing: THREE.Object3D | null = null;
  let spinRingSpeed = 0;
  let spinRingSecondary: THREE.Object3D | null = null;
  let spinRingSecondarySpeed = 0;

  const turretRadius = unifiedDiepScale ? 1.45 : TANK_TURRET_RADIUS;
  const turretHeight = unifiedDiepScale ? 1.28 : TANK_TURRET_HEIGHT;
  const barrelWidthScale = unifiedDiepScale ? unifiedScale : 0.0185;
  const barrelVertCap = unifiedDiepScale ? 1.24 : 0.80; // Strictly < turretHeight so turret height never changes

  if (tankDef.sides === 4) {
    // Necromancer / Factory square turret dome
    const sqDome = new THREE.Mesh(
      new THREE.BoxGeometry(turretRadius * 1.76, turretHeight, turretRadius * 1.76),
      turretMat
    );
    sqDome.position.y = turretHeight * 0.5;
    sqDome.castShadow = true;
    sqDome.receiveShadow = true;
    turretPivot.add(sqDome);
  } else if (tankDef.sides === 16) {
    const polyDome = new THREE.Mesh(
      new THREE.CylinderGeometry(turretRadius, turretRadius, turretHeight, 16),
      turretMat
    );
    polyDome.position.y = turretHeight * 0.5;
    polyDome.castShadow = true;
    polyDome.receiveShadow = true;
    turretPivot.add(polyDome);
  } else {
    const cylDome = new THREE.Mesh(chamferedTurretGeo, turretMat);
    if (unifiedDiepScale) {
      cylDome.scale.set(
        turretRadius / TANK_TURRET_RADIUS,
        turretHeight / TANK_TURRET_HEIGHT,
        turretRadius / TANK_TURRET_RADIUS
      );
    }
    cylDome.castShadow = true;
    cylDome.receiveShadow = true;
    turretPivot.add(cylDome);
  }

  // Clean low-profile cupola ring on top of turret (total height = 0.65 + 0.92 + 0.03 = 1.60)
  const cupola = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.52, 0.03, 20),
    trimMat
  );
  cupola.position.y = turretHeight + 0.015;
  turretPivot.add(cupola);

  const cupolaLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.014, 16),
    teamGlowMat
  );
  cupolaLens.position.y = turretHeight + 0.036;
  turretPivot.add(cupolaLens);

  // Pre-addons (Skimmer / Rocketeer LauncherAddon + Dominator DomBaseAddon per Addons.ts:204-253)
  if (tankDef.preAddon === 'launcher') {
    const lBaseW = unifiedDiepScale ? 33.6 * unifiedScale : 0.92;
    const lFrontW = unifiedDiepScale ? lBaseW * 0.66 : 0.54;
    const lBackW = unifiedDiepScale ? lBaseW * 0.42 : 0.38;
    const lLen = unifiedDiepScale ? 65.5 * Math.SQRT2 * unifiedScale : 0.86;
    const lPosZ = unifiedDiepScale ? lLen * 0.5 : 1.16;
    const lShape = new THREE.Shape();
    lShape.moveTo(-lBackW, -lLen * 0.5);
    lShape.lineTo(lBackW, -lLen * 0.5);
    lShape.lineTo(lFrontW, lLen * 0.5);
    lShape.lineTo(-lFrontW, lLen * 0.5);
    lShape.closePath();
    const lGeo = new THREE.ExtrudeGeometry(lShape, { depth: 0.60, bevelEnabled: false });
    lGeo.rotateX(Math.PI / 2);
    lGeo.translate(0, 0.30, 0);
    const collar = new THREE.Mesh(lGeo, muzzleMat);
    collar.position.set(0, turretHeight * 0.5, lPosZ);
    collar.castShadow = true;
    turretPivot.add(collar);
  } else if (tankDef.preAddon === 'dombase') {
    // Addons.ts:208 DomBaseAddon: static 6-sided guard at scale 1.24, radiansPerTick = 0
    const domBaseGeo = new THREE.CylinderGeometry(
      turretRadius * 1.24,
      turretRadius * 1.24,
      turretHeight * 0.72,
      6
    );
    const domBaseMesh = new THREE.Mesh(domBaseGeo, muzzleMat);
    domBaseMesh.position.y = turretHeight * 0.5;
    domBaseMesh.castShadow = true;
    turretPivot.add(domBaseMesh);
  }

  // Post-addons (Ranger pronounced / Dominator dompronounced / Smasher / Spike / Landmine / Auto Smasher)
  if (tankDef.postAddon === 'pronounced' || tankDef.postAddon === 'dompronounced') {
    const isDom = tankDef.postAddon === 'dompronounced';
    // Addons.ts:302-336 PronouncedAddon / PronouncedDomAddon
    const pLen = unifiedDiepScale ? (isDom ? 22 : 50) * unifiedScale : (isDom ? 0.56 : 1.02);
    const pBaseW = unifiedDiepScale ? (isDom ? 35 : 42) * unifiedScale : 1;
    const pFrontW = unifiedDiepScale ? pBaseW * 0.42 : (isDom ? 0.42 : 0.44);
    const pBackW = unifiedDiepScale ? pBaseW * 0.66 : (isDom ? 0.58 : 0.72);
    const pPosZ = unifiedDiepScale ? (isDom ? 50 : 40) * unifiedScale : (isDom ? 1.25 : 1.0);
    const pShape = new THREE.Shape();
    pShape.moveTo(-pBackW, -pLen * 0.5);
    pShape.lineTo(pBackW, -pLen * 0.5);
    pShape.lineTo(pFrontW, pLen * 0.5);
    pShape.lineTo(-pFrontW, pLen * 0.5);
    pShape.closePath();
    const pGeo = new THREE.ExtrudeGeometry(pShape, { depth: 0.68, bevelEnabled: false });
    pGeo.rotateX(Math.PI / 2);
    pGeo.translate(0, 0.34, 0);
    const pronouncedMesh = new THREE.Mesh(pGeo, muzzleMat);
    pronouncedMesh.position.set(0, turretHeight * 0.5, pPosZ);
    pronouncedMesh.castShadow = true;
    turretPivot.add(pronouncedMesh);
  } else if (tankDef.postAddon === 'spike') {
    // Addons.ts:196-199 SpikeAddon: 4 triangles at scale 1.3, offsets 0, PI/3, PI/6, PI/2, 0.17 rad/tick (4.25 rad/s)
    const spikeGroup = new THREE.Group();
    spikeGroup.position.y = turretHeight * 0.5;
    const triGeo = new THREE.CylinderGeometry(
      turretRadius * 1.3,
      turretRadius * 1.3,
      turretHeight * 0.72,
      3
    );
    for (const ang of [0, Math.PI / 3, Math.PI / 6, Math.PI / 2]) {
      const tri = new THREE.Mesh(triGeo, muzzleMat);
      tri.rotation.y = ang;
      tri.castShadow = true;
      spikeGroup.add(tri);
    }
    turretPivot.add(spikeGroup);
    spinRing = spikeGroup;
    spinRingSpeed = 0.17 * 25;
  } else if (tankDef.postAddon === 'smasher' || tankDef.postAddon === 'autosmasher') {
    // Addons.ts:217 SmasherAddon: 6-sided guard at scale 1.15, 0.1 rad/tick (2.5 rad/s)
    const ringGeo = new THREE.CylinderGeometry(
      turretRadius * 1.15,
      turretRadius * 1.15,
      turretHeight * 0.72,
      6
    );
    const ringMesh = new THREE.Mesh(ringGeo, muzzleMat);
    ringMesh.position.y = turretHeight * 0.5;
    ringMesh.castShadow = true;
    turretPivot.add(ringMesh);
    spinRing = ringMesh;
    spinRingSpeed = 0.1 * 25;
  } else if (tankDef.postAddon === 'landmine') {
    // Addons.ts:226-227 LandmineAddon: dual 6-sided guards at scale 1.15, 0.1 & 0.05 rad/tick
    const ringGeo = new THREE.CylinderGeometry(
      turretRadius * 1.15,
      turretRadius * 1.15,
      turretHeight * 0.72,
      6
    );
    const ring1 = new THREE.Mesh(ringGeo, muzzleMat);
    ring1.position.y = turretHeight * 0.5;
    ring1.castShadow = true;
    turretPivot.add(ring1);
    const ring2 = new THREE.Mesh(ringGeo, muzzleMat);
    ring2.position.y = turretHeight * 0.5;
    ring2.castShadow = true;
    turretPivot.add(ring2);
    spinRing = ring1;
    spinRingSpeed = 0.1 * 25;
    spinRingSecondary = ring2;
    spinRingSecondarySpeed = 0.05 * 25;
  }

  // 4. Barrels & Chutes with proportional Diep silhouettes and non-coplanar recessed bores
  const rearAnchor = 0.16;
  for (const barrel of tankDef.barrels) {
    const bPivot = new THREE.Group();
    bPivot.rotation.y = barrel.angle;
    bPivot.position.y = turretHeight * 0.5;
    turretPivot.add(bPivot);

    const reach = Math.max(
      turretRadius + 0.36,
      barrel.size * (unifiedDiepScale ? unifiedScale : 0.025)
    );
    const bLen = Math.max(0.55, reach - rearAnchor);
    const maxBarrelWidth = unifiedDiepScale ? 2.6 : 1.74;
    const bWidth = Math.min(maxBarrelWidth, Math.max(0.24, barrel.width * barrelWidthScale));
    const bVert = Math.min(barrelVertCap, bWidth);
    const lateralOffset = barrel.offset * (unifiedDiepScale ? unifiedScale : 0.019);

    const slideGroup = new THREE.Group();
    const baseZ = rearAnchor + bLen * 0.5;
    slideGroup.position.set(lateralOffset, 0, baseZ);
    bPivot.add(slideGroup);

    let muzzleZ = bLen * 0.5;
    if (barrel.isTrapezoid) {
      const taperForward = Math.abs(barrel.trapezoidDirection) > 0.5;
      const frontHalfW = taperForward ? bWidth * 0.42 : bWidth * 0.66;
      const backHalfW = taperForward ? bWidth * 0.66 : bWidth * 0.42;

      if (barrel.bullet.type === 'bullet') {
        const coneGeo = new THREE.CylinderGeometry(frontHalfW, backHalfW, bLen, 20);
        coneGeo.rotateX(Math.PI / 2);
        const coneMesh = new THREE.Mesh(coneGeo, barrelMat);
        coneMesh.scale.set(1, bVert / bWidth, 1);
        coneMesh.castShadow = true;
        slideGroup.add(coneMesh);

        const coneBore = new THREE.Mesh(boreCylGeo, boreMat);
        const frontDia = frontHalfW * 2;
        coneBore.scale.set(frontDia, frontDia * (bVert / bWidth), 1);
        coneBore.position.z = bLen * 0.5 + 0.008;
        slideGroup.add(coneBore);
      } else {
        const hasTrapFlare = barrel.addon === 'trapLauncher';
        const flareDepth = hasTrapFlare ? (unifiedDiepScale ? bWidth * (20 / 42) : 0.24) : 0;
        const chuteEndZ = bLen * 0.5 - (!unifiedDiepScale && hasTrapFlare ? flareDepth - 0.02 : 0);
        const trapShape = new THREE.Shape();
        trapShape.moveTo(-backHalfW, -bLen * 0.5);
        trapShape.lineTo(backHalfW, -bLen * 0.5);
        trapShape.lineTo(frontHalfW, chuteEndZ);
        trapShape.lineTo(-frontHalfW, chuteEndZ);
        trapShape.closePath();

        const trapGeo = new THREE.ExtrudeGeometry(trapShape, {
          depth: bVert,
          bevelEnabled: false,
          steps: 1,
        });
        trapGeo.rotateX(Math.PI / 2);
        trapGeo.translate(0, bVert * 0.5, 0);

        const trapMesh = new THREE.Mesh(trapGeo, barrelMat);
        trapMesh.castShadow = true;
        slideGroup.add(trapMesh);

        if (hasTrapFlare) {
          const flare = new THREE.Mesh(
            new THREE.BoxGeometry(frontHalfW * 2.08, bVert * 1.04, flareDepth),
            muzzleMat
          );
          // BarrelAddons.ts:50 x = (barrel.size + size) / 2
          flare.position.z = unifiedDiepScale
            ? bLen * 0.5 + flareDepth * 0.5
            : bLen * 0.5 - flareDepth * 0.5;
          slideGroup.add(flare);
        }

        muzzleZ = bLen * 0.5 + (unifiedDiepScale && hasTrapFlare ? flareDepth : 0);
        const chuteBore = new THREE.Mesh(
          new THREE.BoxGeometry(frontHalfW * 1.46, bVert * 0.70, 0.024),
          boreMat
        );
        chuteBore.position.z = muzzleZ + 0.008;
        slideGroup.add(chuteBore);
      }
    } else {
      const collarLen = Math.min(0.18, bLen * 0.16);
      const mainLen = Math.max(0.25, bLen - collarLen + 0.03);
      const tubeGeo = new THREE.CylinderGeometry(0.5, 0.5, mainLen, 22);
      tubeGeo.rotateX(Math.PI / 2);
      const tubeMesh = new THREE.Mesh(tubeGeo, barrelMat);
      tubeMesh.scale.set(bWidth, bVert, 1);
      tubeMesh.position.z = -bLen * 0.5 + mainLen * 0.5;
      tubeMesh.castShadow = true;
      slideGroup.add(tubeMesh);

      const muzzleCollarGeo = new THREE.CylinderGeometry(0.5, 0.5, collarLen, 22);
      muzzleCollarGeo.rotateX(Math.PI / 2);
      const muzzleMesh = new THREE.Mesh(muzzleCollarGeo, muzzleMat);
      muzzleMesh.scale.set(bWidth * 1.05, bVert * 1.05, 1);
      muzzleMesh.position.z = bLen * 0.5 - collarLen * 0.5;
      slideGroup.add(muzzleMesh);

      const hasTrapFlare = barrel.addon === 'trapLauncher';
      const flareDepth = hasTrapFlare ? (unifiedDiepScale ? bWidth * (20 / 42) : 0.24) : 0;

      if (hasTrapFlare) {
        const flare = new THREE.Mesh(
          new THREE.BoxGeometry(bWidth * 1.15, bVert * 1.04, flareDepth),
          muzzleMat
        );
        // BarrelAddons.ts:50 x = (barrel.size + size) / 2
        flare.position.z = unifiedDiepScale
          ? bLen * 0.5 + flareDepth * 0.5
          : bLen * 0.5 - flareDepth * 0.5 + 0.018;
        slideGroup.add(flare);
      }

      muzzleZ = bLen * 0.5 + (unifiedDiepScale && hasTrapFlare ? flareDepth : 0);
      const boreMesh = new THREE.Mesh(boreCylGeo, boreMat);
      boreMesh.scale.set(bWidth, bVert, 1);
      boreMesh.position.z = muzzleZ + 0.008;
      slideGroup.add(boreMesh);
    }

    barrelSlides.push({
      mesh: slideGroup,
      baseZ,
      recoilOffset: 0,
      halfLen: bLen * 0.5,
      muzzleZ,
    });
  }

  // 5. Auto-Turrets (Auto 3, Auto 5, Auto Gunner, Auto Trapper, Auto Smasher; AutoTurret.ts:23)
  const miniGunRadius = unifiedDiepScale ? (42 * 0.7 * 0.5) * unifiedScale : 0.13;
  const miniGunLen = unifiedDiepScale ? 55 * unifiedScale : 0.66;
  const miniGunBaseZ = unifiedDiepScale ? miniGunLen * 0.5 : 0.38;
  const miniGunHalfLen = miniGunLen * 0.5;

  const buildMiniAutoTurret = (miniHeight: number): { group: THREE.Group; gun: THREE.Mesh } => {
    const p = new THREE.Group();
    const domeTop = unifiedDiepScale ? 22 * unifiedScale : 0.32;
    const domeBot = unifiedDiepScale ? 25 * unifiedScale : 0.38;
    const domeH = unifiedDiepScale ? miniHeight * unifiedHullRatio : miniHeight;
    const dome = new THREE.Mesh(
      new THREE.CylinderGeometry(domeTop, domeBot, domeH, 16),
      muzzleMat
    );
    p.add(dome);
    const gunGeo = new THREE.CylinderGeometry(miniGunRadius, miniGunRadius, miniGunLen, 14);
    gunGeo.rotateX(Math.PI / 2);
    const gun = new THREE.Mesh(gunGeo, barrelMat);
    gun.position.z = miniGunBaseZ;
    p.add(gun);

    const miniBore = new THREE.Mesh(boreCylGeo, boreMat);
    const boreDia = unifiedDiepScale ? miniGunRadius * 2 : 0.24;
    miniBore.scale.set(boreDia, boreDia, 1);
    miniBore.position.z = miniGunHalfLen + 0.008;
    gun.add(miniBore);
    return { group: p, gun };
  };

  let autoTurretRotator: THREE.Group | null = null;
  if (tankDef.postAddon === 'autoturret' || tankDef.postAddon === 'autosmasher') {
    const { group: mini, gun } = buildMiniAutoTurret(0.30);
    mini.position.set(0, turretHeight + (unifiedDiepScale ? 0.24 : 0.18), 0);
    turretPivot.add(mini);
    autoTurretPivots.push(mini);
    autoTurretSlides.push({
      barrel: gun,
      baseZ: miniGunBaseZ,
      recoilOffset: 0,
      halfLen: miniGunHalfLen,
    });
  } else if (tankDef.postAddon === 'auto3' || tankDef.postAddon === 'auto5') {
    const count = tankDef.postAddon === 'auto5' ? 5 : 3;
    autoTurretRotator = new THREE.Group();
    autoTurretRotator.position.y = TANK_TURRET_MOUNT_Y * unifiedHullRatio + turretHeight * 0.5;
    root.add(autoTurretRotator);
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count;
      const { group: mini, gun } = buildMiniAutoTurret(0.34);
      // Addons.ts:62 ROT_OFFSET = 0.8
      mini.position.set(
        Math.sin(a) * turretRadius * 0.8,
        0,
        Math.cos(a) * turretRadius * 0.8
      );
      mini.rotation.y = a;
      autoTurretRotator.add(mini);
      autoTurretPivots.push(mini);
      autoTurretSlides.push({
        barrel: gun,
        baseZ: miniGunBaseZ,
        recoilOffset: 0,
        halfLen: miniGunHalfLen,
      });
    }
  }

  return {
    root,
    hullGroup,
    turretPivot,
    barrelSlides,
    autoTurretPivots,
    autoTurretSlides,
    autoTurretRotator,
    spinRing,
    spinRingSpeed,
    spinRingSecondary,
    spinRingSecondarySpeed,
    wheels,
    trackScrollUniform: tankDef.preAddon === 'dombase' ? null : trackScrollUniform,
    trackUVScale,
    bodyMaterials,
    fadeMaterials,
    teamMaterials,
    shadowDisc,
  };
}

// Shape mesh builders (Square, Triangle, Pentagon, Alpha Pentagon, Crasher)
// Exact abcxff/diepcustom sizes scaled by DIEP_TO_WORLD = 1.45 / 50 = 0.029
const W_SCALE = 1.45 / 50;
const shapeSquareGeo = new THREE.BoxGeometry(55 * W_SCALE, 1.45, 55 * W_SCALE);
const shapeTriGeo = new THREE.CylinderGeometry(55 * Math.SQRT1_2 * W_SCALE, 55 * Math.SQRT1_2 * W_SCALE, 1.25, 3);
const shapePentGeo = new THREE.CylinderGeometry(75 * Math.SQRT1_2 * W_SCALE, 75 * Math.SQRT1_2 * W_SCALE, 1.45, 5);
const shapeAlphaGeo = new THREE.CylinderGeometry(200 * Math.SQRT1_2 * W_SCALE, 200 * Math.SQRT1_2 * W_SCALE, 2.8, 5);
const shapeCrasherGeo = new THREE.ConeGeometry(35 * Math.SQRT1_2 * W_SCALE, 1.44, 3);
shapeCrasherGeo.rotateX(Math.PI / 2);

const shapeSquareEdgesGeo = new THREE.EdgesGeometry(shapeSquareGeo);
const shapeTriEdgesGeo = new THREE.EdgesGeometry(shapeTriGeo);
const shapePentEdgesGeo = new THREE.EdgesGeometry(shapePentGeo);
const shapeAlphaEdgesGeo = new THREE.EdgesGeometry(shapeAlphaGeo);
const shapeCrasherEdgesGeo = new THREE.EdgesGeometry(shapeCrasherGeo);

const sharedShapeEdgeMat = new THREE.LineBasicMaterial({
  color: 0x334155,
  transparent: true,
  opacity: 0.45,
});

let sharedShapeShadowMat: THREE.MeshBasicMaterial | null = null;
const sharedShapeBodyMats = new Map<string, THREE.MeshStandardMaterial>();

export const SHAPE_FLASH_MATERIAL = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.25,
  metalness: 0.15,
  emissive: 0xffffff,
  emissiveIntensity: 0.65,
});

export type ShapeKind = 'square' | 'triangle' | 'pentagon' | 'alpha' | 'crasher';

export function getShapeBaseMaterial(kind: ShapeKind, isShiny = false): THREE.MeshStandardMaterial {
  const key = `${kind}-${isShiny ? 1 : 0}`;
  const existing = sharedShapeBodyMats.get(key);
  if (existing) return existing;

  let color: number = COLORS.square;
  if (kind === 'triangle') color = COLORS.triangle;
  else if (kind === 'pentagon' || kind === 'alpha') color = COLORS.pentagon;
  else if (kind === 'crasher') color = COLORS.crasher;
  if (isShiny) color = COLORS.shiny;

  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: isShiny ? 0.15 : 0.35,
    metalness: isShiny ? 0.6 : 0.22,
    emissive: isShiny ? COLORS.shiny : color,
    emissiveIntensity: isShiny ? 0.45 : 0.08,
  });
  sharedShapeBodyMats.set(key, mat);
  return mat;
}

export function buildShapeMesh(kind: ShapeKind, isShiny = false): THREE.Group {
  const group = new THREE.Group();

  let geo: THREE.BufferGeometry = shapeSquareGeo;
  let edgesGeo: THREE.EdgesGeometry = shapeSquareEdgesGeo;
  let yCenter = 1.45;
  let shadowScale = 2.0;

  if (kind === 'triangle') {
    geo = shapeTriGeo;
    edgesGeo = shapeTriEdgesGeo;
    yCenter = 1.38;
    shadowScale = 2.1;
  } else if (kind === 'pentagon') {
    geo = shapePentGeo;
    edgesGeo = shapePentEdgesGeo;
    yCenter = 1.45;
    shadowScale = 2.8;
  } else if (kind === 'alpha') {
    geo = shapeAlphaGeo;
    edgesGeo = shapeAlphaEdgesGeo;
    yCenter = 1.9;
    shadowScale = 7.4;
  } else if (kind === 'crasher') {
    geo = shapeCrasherGeo;
    edgesGeo = shapeCrasherEdgesGeo;
    yCenter = 1.45;
    shadowScale = 1.4;
  }

  const core = new THREE.Mesh(geo, getShapeBaseMaterial(kind, isShiny));
  core.position.y = yCenter;
  core.castShadow = false;
  core.receiveShadow = true;
  core.name = 'body';
  group.add(core);

  const edges = new THREE.LineSegments(edgesGeo, sharedShapeEdgeMat);
  core.add(edges);

  if (!sharedShapeShadowMat) {
    sharedShapeShadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
  }
  const shadow = new THREE.Mesh(shadowGeo, sharedShapeShadowMat);
  shadow.position.y = 0.02;
  shadow.scale.set(shadowScale, 1, shadowScale);
  group.add(shadow);

  return group;
}

export type BossKind =
  | 'guardian'
  | 'summoner'
  | 'fallenBooster'
  | 'fallenOverlord'
  | 'defender';

export function buildBossMesh(kind: BossKind): THREE.Group {
  const group = new THREE.Group();
  const baseColor =
    kind === 'guardian'
      ? 0xf177dd
      : kind === 'summoner'
        ? 0xffe869
        : kind === 'defender'
          ? 0xfc7677
          : 0xc0c0c0;

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.55,
    metalness: 0.45,
  });
  const turretMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: 0.28,
    metalness: 0.35,
    emissive: baseColor,
    emissiveIntensity: 0.18,
  });
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.8,
  });

  // Exact boss body radii from abcxff/diepcustom Entity/Boss/{Guardian,Defender,Summoner,FallenBooster,FallenOverlord}.ts
  const bossScale75 = Math.pow(1.01, 74);
  const bodyR =
    kind === 'guardian'
      ? 135 * Math.SQRT1_2 * W_SCALE
      : kind === 'defender' || kind === 'summoner'
        ? 150 * Math.SQRT1_2 * W_SCALE
        : 50 * bossScale75 * W_SCALE;

  // Grounded heavy octagonal/tracked dreadnought base framing exact turret radius
  const chassis = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR * 1.12, bodyR * 1.24, 1.1, 8),
    hullMat
  );
  chassis.position.y = 0.6;
  chassis.castShadow = true;
  group.add(chassis);

  // Rotating Diep boss turret body
  const turret = new THREE.Group();
  turret.position.y = 1.45;
  turret.name = 'turret';
  group.add(turret);

  const sides =
    kind === 'guardian' || kind === 'defender'
      ? 3
      : kind === 'summoner'
        ? 4
        : 24;
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(bodyR, bodyR, 1.35, sides),
    turretMat
  );
  body.position.y = 0.68;
  if (kind === 'summoner') {
    body.rotation.y = Math.PI / 4;
  }
  body.castShadow = true;
  turret.add(body);

  // Exact barrel angles, sizes, and widths from abcxff/diepcustom Entity/Boss/{Guardian,Summoner,FallenOverlord,FallenBooster,Defender}.ts
  const bossBarrels: { angle: number; len: number; width: number }[] =
    kind === 'guardian'
      ? [{ angle: Math.PI, len: 100 * W_SCALE, width: 71.4 * W_SCALE }]
      : kind === 'defender'
        ? [Math.PI / 3, Math.PI, (5 * Math.PI) / 3].map((angle) => ({
            angle,
            len: 120 * W_SCALE,
            width: 71.4 * W_SCALE,
          }))
        : kind === 'summoner'
          ? [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((angle) => ({
              angle,
              len: 135 * W_SCALE,
              width: 71.4 * W_SCALE,
            }))
          : kind === 'fallenOverlord'
            ? [0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((angle) => ({
                angle,
                len: 70 * bossScale75 * W_SCALE,
                width: 42 * bossScale75 * W_SCALE,
              }))
            : [
                { angle: 0, len: 95 * bossScale75 * W_SCALE, width: 42 * bossScale75 * W_SCALE },
                { angle: 2.356194490192345, len: 70 * bossScale75 * W_SCALE, width: 42 * bossScale75 * W_SCALE },
                { angle: 3.9269908169872414, len: 70 * bossScale75 * W_SCALE, width: 42 * bossScale75 * W_SCALE },
                { angle: 2.6179938779914944, len: 80 * bossScale75 * W_SCALE, width: 42 * bossScale75 * W_SCALE },
                { angle: 3.665191429188092, len: 80 * bossScale75 * W_SCALE, width: 42 * bossScale75 * W_SCALE },
              ];
  for (let i = 0; i < bossBarrels.length; i++) {
    const bb = bossBarrels[i];
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bb.width, 0.8, bb.len), barrelMat);
    bar.position.set(Math.sin(bb.angle) * (bb.len * 0.5), 0.68, Math.cos(bb.angle) * (bb.len * 0.5));
    bar.rotation.y = bb.angle;
    turret.add(bar);
  }

  // Defender has 3 vertex mounted auto-turrets at 60 diep units, PI2 * (i / 3) (Defender.ts:97,110-113; AutoTurret.ts:23,75)
  if (kind === 'defender') {
    const autoTurretMat = new THREE.MeshStandardMaterial({
      color: COLORS.barrel,
      roughness: 0.3,
      metalness: 0.4,
    });
    const mountDist = 60 * W_SCALE;
    const atBaseR = 25 * W_SCALE;
    const atBarrelLen = 55 * W_SCALE;
    const atBarrelW = 42 * 0.7 * W_SCALE;
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3;
      const atPivot = new THREE.Group();
      atPivot.name = `defenderTurret_${i}`;
      atPivot.position.set(Math.sin(a) * mountDist, 1.4, Math.cos(a) * mountDist);
      atPivot.rotation.y = a;
      const atBase = new THREE.Mesh(
        new THREE.CylinderGeometry(atBaseR * 0.92, atBaseR, 0.4, 16),
        autoTurretMat
      );
      const atBarrel = new THREE.Mesh(
        new THREE.BoxGeometry(atBarrelW, 0.35, atBarrelLen),
        barrelMat
      );
      atBarrel.position.set(0, 0, atBarrelLen * 0.5);
      atPivot.add(atBase);
      atPivot.add(atBarrel);
      turret.add(atPivot);
    }
  }

  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    })
  );
  shadow.position.y = 0.02;
  const shadowScale = bodyR * 3.0;
  shadow.scale.set(shadowScale, 1, shadowScale);
  group.add(shadow);

  return group;
}

const SHARED_GEOMETRIES = new Set<THREE.BufferGeometry>([
  shadowGeo,
  boreCylGeo,
  ...HULL_SHARED_GEOMETRIES,
  chamferedTurretGeo,
  shapeSquareGeo,
  shapeTriGeo,
  shapePentGeo,
  shapeAlphaGeo,
  shapeCrasherGeo,
  shapeSquareEdgesGeo,
  shapeTriEdgesGeo,
  shapePentEdgesGeo,
  shapeAlphaEdgesGeo,
  shapeCrasherEdgesGeo,
]);

/**
 * Safely disposes geometries and materials owned by an Object3D subtree,
 * skipping shared module-level caches (and optional caller-provided sets).
 */
export function disposeOwnedObject3D(
  root: THREE.Object3D,
  excludeGeometries?: ReadonlySet<THREE.BufferGeometry>,
  excludeMaterials?: ReadonlySet<THREE.Material>
): void {
  const isSharedMat = (mat: THREE.Material): boolean => {
    if (mat === sharedShapeEdgeMat || mat === SHAPE_FLASH_MATERIAL) return true;
    if (sharedShapeShadowMat && mat === sharedShapeShadowMat) return true;
    if (excludeMaterials?.has(mat)) return true;
    for (const cached of sharedShapeBodyMats.values()) {
      if (mat === cached) return true;
    }
    return false;
  };

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.LineSegments;
    const geo = mesh.geometry;
    if (geo && !SHARED_GEOMETRIES.has(geo) && !excludeGeometries?.has(geo)) {
      geo.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !isSharedMat(m)) m.dispose();
      }
    } else if (mat && !isSharedMat(mat)) {
      mat.dispose();
    }
  });
}

