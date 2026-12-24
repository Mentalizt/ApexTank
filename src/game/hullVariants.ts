import * as THREE from 'three';
import { HullModelId } from './hullModels';

export interface BeltCircleSpec {
  z: number;
  y: number;
  r: number;
}

export interface TrackBeltAsset {
  geo: THREE.BufferGeometry;
  perimeter: number;
  tiles: number;
  uvScale: number;
}

export interface HullMaterialsPalette {
  hullMat: THREE.MeshStandardMaterial;
  hullSecondaryMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  darkMetalMat: THREE.MeshStandardMaterial;
  trackMat: THREE.MeshStandardMaterial;
  teamGlowMat: THREE.MeshStandardMaterial;
}

export interface HullBuildContext {
  hullModel: HullModelId;
  hullGroup: THREE.Group;
  shadowDisc: THREE.Mesh;
  wheels: { mesh: THREE.Object3D; radius: number }[];
  materials: HullMaterialsPalette;
}

export const HULL_SHARED_GEOMETRIES: THREE.BufferGeometry[] = [];

function trackSharedGeo<T extends THREE.BufferGeometry>(geo: T): T {
  HULL_SHARED_GEOMETRIES.push(geo);
  return geo;
}

/**
 * Generates a hollow, closed C1-tangent armored track belt loop around ordered (Z, Y, r) circles.
 * U coordinates map smoothly around the entire perimeter by integer `tileCount` so UV scroll wraps cleanly.
 */
function createParametricTrackBelt(
  circles: BeltCircleSpec[],
  beltWidth: number,
  beltThick: number,
  tileCount: number
): TrackBeltAsset {
  const tangentPhi: number[] = [];
  for (let i = 0; i < circles.length; i++) {
    const a = circles[i];
    const b = circles[(i + 1) % circles.length];
    const dz = b.z - a.z;
    const dy = b.y - a.y;
    const dist = Math.hypot(dz, dy);
    const alpha = Math.atan2(dy, dz);
    const cosOffset = Math.max(-1, Math.min(1, (a.r - b.r) / Math.max(0.0001, dist)));
    tangentPhi.push(alpha + Math.acos(cosOffset));
  }

  interface ProfileSample {
    z: number;
    y: number;
    nz: number;
    ny: number;
    s: number;
  }
  const samples: ProfileSample[] = [];
  let accumS = 0;

  const pushSample = (z: number, y: number, nz: number, ny: number) => {
    if (samples.length > 0) {
      const prev = samples[samples.length - 1];
      accumS += Math.hypot(z - prev.z, y - prev.y);
    }
    samples.push({ z, y, nz, ny, s: accumS });
  };

  for (let i = 0; i < circles.length; i++) {
    const c = circles[i];
    const phiIn = tangentPhi[(i + circles.length - 1) % circles.length];
    const phiOut = tangentPhi[i];
    let sweep = phiIn - phiOut;
    while (sweep <= 0) sweep += Math.PI * 2;
    while (sweep > Math.PI * 2) sweep -= Math.PI * 2;

    const arcSteps = Math.max(8, Math.round((sweep * c.r) / 0.085));
    for (let k = 0; k < arcSteps; k++) {
      const phi = phiIn - (sweep * k) / arcSteps;
      const nz = Math.cos(phi);
      const ny = Math.sin(phi);
      pushSample(c.z + c.r * nz, c.y + c.r * ny, nz, ny);
    }

    const b = circles[(i + 1) % circles.length];
    const nzOut = Math.cos(phiOut);
    const nyOut = Math.sin(phiOut);
    const pStartZ = c.z + c.r * nzOut;
    const pStartY = c.y + c.r * nyOut;
    const pEndZ = b.z + b.r * nzOut;
    const pEndY = b.y + b.r * nyOut;
    const segLen = Math.hypot(pEndZ - pStartZ, pEndY - pStartY);
    const segSteps = Math.max(2, Math.round(segLen / 0.22));
    for (let k = 0; k < segSteps; k++) {
      const f = k / segSteps;
      pushSample(
        pStartZ + (pEndZ - pStartZ) * f,
        pStartY + (pEndY - pStartY) * f,
        nzOut,
        nyOut
      );
    }
  }

  const first = samples[0];
  const last = samples[samples.length - 1];
  const totalLen = accumS + Math.hypot(first.z - last.z, first.y - last.y);
  samples.push({ ...first, s: totalLen });

  const halfW = beltWidth * 0.5;
  const n = samples.length - 1;
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    n0: [number, number, number],
    n1: [number, number, number],
    n2: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number]
  ) => {
    positions.push(...p0, ...p1, ...p2);
    normals.push(...n0, ...n1, ...n2);
    uvs.push(...uv0, ...uv1, ...uv2);
  };

  for (let i = 0; i < n; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const u0 = (a.s / totalLen) * tileCount;
    const u1 = (b.s / totalLen) * tileCount;

    const aInY = a.y - a.ny * beltThick;
    const aInZ = a.z - a.nz * beltThick;
    const bInY = b.y - b.ny * beltThick;
    const bInZ = b.z - b.nz * beltThick;

    const nOutA: [number, number, number] = [0, a.ny, a.nz];
    const nOutB: [number, number, number] = [0, b.ny, b.nz];
    const nInA: [number, number, number] = [0, -a.ny, -a.nz];
    const nInB: [number, number, number] = [0, -b.ny, -b.nz];

    // Outer tread face
    pushTri(
      [-halfW, a.y, a.z],
      [-halfW, b.y, b.z],
      [halfW, b.y, b.z],
      nOutA,
      nOutB,
      nOutB,
      [u0, 0.08],
      [u1, 0.08],
      [u1, 0.92]
    );
    pushTri(
      [-halfW, a.y, a.z],
      [halfW, b.y, b.z],
      [halfW, a.y, a.z],
      nOutA,
      nOutB,
      nOutA,
      [u0, 0.08],
      [u1, 0.92],
      [u0, 0.92]
    );

    // Inner track face
    pushTri(
      [-halfW, aInY, aInZ],
      [halfW, bInY, bInZ],
      [-halfW, bInY, bInZ],
      nInA,
      nInB,
      nInB,
      [u0, 0.14],
      [u1, 0.86],
      [u1, 0.14]
    );
    pushTri(
      [-halfW, aInY, aInZ],
      [halfW, aInY, aInZ],
      [halfW, bInY, bInZ],
      nInA,
      nInA,
      nInB,
      [u0, 0.14],
      [u0, 0.86],
      [u1, 0.86]
    );

    // +X wall
    const nxPos: [number, number, number] = [1, 0, 0];
    pushTri(
      [halfW, a.y, a.z],
      [halfW, b.y, b.z],
      [halfW, bInY, bInZ],
      nxPos,
      nxPos,
      nxPos,
      [u0, 0.98],
      [u1, 0.98],
      [u1, 0.93]
    );
    pushTri(
      [halfW, a.y, a.z],
      [halfW, bInY, bInZ],
      [halfW, aInY, aInZ],
      nxPos,
      nxPos,
      nxPos,
      [u0, 0.98],
      [u1, 0.93],
      [u0, 0.93]
    );

    // -X wall
    const nxNeg: [number, number, number] = [-1, 0, 0];
    pushTri(
      [-halfW, a.y, a.z],
      [-halfW, bInY, bInZ],
      [-halfW, b.y, b.z],
      nxNeg,
      nxNeg,
      nxNeg,
      [u0, 0.02],
      [u1, 0.07],
      [u1, 0.02]
    );
    pushTri(
      [-halfW, a.y, a.z],
      [-halfW, aInY, aInZ],
      [-halfW, bInY, bInZ],
      nxNeg,
      nxNeg,
      nxNeg,
      [u0, 0.02],
      [u0, 0.07],
      [u1, 0.07]
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trackSharedGeo(geo);
  return { geo, perimeter: totalLen, tiles: tileCount, uvScale: tileCount / totalLen };
}

function extrudeSideProfile(
  points: [number, number][],
  width: number,
  bevel = 0.02
): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    s.lineTo(points[i][0], points[i][1]);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: width,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: bevel > 0 ? 2 : 1,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width * 0.5, 0, 0);
  return trackSharedGeo(geo);
}

// ============================================================================
// Shared Running Gear & Wheel Components (Untextured Metal/Rubber PBR)
// Strictly capped inside lower hull bounds: Length <= 5.00, Width <= 3.125, Height <= 1.40
// ============================================================================
const rotCyl = (rTop: number, rBot: number, h: number, seg: number) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.rotateZ(Math.PI / 2);
  return trackSharedGeo(g);
};

const wheelTireStdGeo = rotCyl(0.28, 0.28, 0.14, 18);
const wheelDishStdGeo = rotCyl(0.19, 0.21, 0.16, 16);
const wheelLugStdGeo = trackSharedGeo(new THREE.BoxGeometry(0.17, 0.045, 0.28));
const wheelHubStdGeo = rotCyl(0.07, 0.08, 0.18, 12);

const idlerRimGeo = rotCyl(0.26, 0.26, 0.14, 16);
const sprocketGearGeo = rotCyl(0.27, 0.27, 0.15, 16);
const sprocketToothBarGeo = trackSharedGeo(new THREE.BoxGeometry(0.11, 0.60, 0.075));

const returnRollerGeo = rotCyl(0.095, 0.095, 0.20, 12);
const returnRollerRibGeo = trackSharedGeo(new THREE.BoxGeometry(0.21, 0.03, 0.17));

// Large Off-Road Steerable Front Tire for Stryker Half-Track (strictly untextured!)
const offroadTireGeo = rotCyl(0.49, 0.49, 0.34, 22);
const offroadLugGeo = trackSharedGeo(new THREE.BoxGeometry(0.35, 0.06, 0.11));
const offroadRimGeo = rotCyl(0.30, 0.32, 0.36, 16);
const offroadSpokeGeo = trackSharedGeo(new THREE.BoxGeometry(0.37, 0.075, 0.46));

// Circular two-tier turret pedestal + round turret collar supporting r = 1.25 turret completely at 360deg
const turretCollarGeo = trackSharedGeo(new THREE.CylinderGeometry(1.29, 1.35, 0.06, 32));
const turretCircleDeckGeo = trackSharedGeo(new THREE.CylinderGeometry(1.33, 1.41, 0.22, 32));
const turretCircleTaperGeo = trackSharedGeo(new THREE.CylinderGeometry(1.41, 0.94, 0.22, 32));

const engineDeckPlateGeo = trackSharedGeo(new THREE.BoxGeometry(1.32, 0.022, 0.62));
const engineLouverGeo = trackSharedGeo(new THREE.BoxGeometry(1.16, 0.016, 0.06));
const exhaustPipeGeo = (() => {
  const g = new THREE.CylinderGeometry(0.085, 0.105, 0.34, 12);
  g.rotateX(Math.PI / 2);
  return trackSharedGeo(g);
})();
const towShackleGeo = trackSharedGeo(new THREE.BoxGeometry(0.12, 0.14, 0.20));
const visorFrameGeo = trackSharedGeo(new THREE.BoxGeometry(1.12, 0.11, 0.14));
const frontVisorGeo = trackSharedGeo(new THREE.BoxGeometry(0.96, 0.055, 0.09));
const swingArmGeo = trackSharedGeo(new THREE.BoxGeometry(0.12, 0.08, 0.26));

function buildRoadWheel(m: HullMaterialsPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(wheelTireStdGeo, m.darkMetalMat));
  g.add(new THREE.Mesh(wheelDishStdGeo, m.trimMat));
  for (let i = 0; i < 3; i++) {
    const lug = new THREE.Mesh(wheelLugStdGeo, m.darkMetalMat);
    lug.rotation.x = (i * Math.PI) / 3;
    g.add(lug);
  }
  g.add(new THREE.Mesh(wheelHubStdGeo, m.trimMat));
  if (scale !== 1) g.scale.setScalar(scale);
  return g;
}

function buildSprocket(m: HullMaterialsPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(sprocketGearGeo, m.darkMetalMat));
  for (let i = 0; i < 5; i++) {
    const t = new THREE.Mesh(sprocketToothBarGeo, m.trimMat);
    t.rotation.x = (i * Math.PI) / 5;
    g.add(t);
  }
  g.add(new THREE.Mesh(wheelHubStdGeo, m.darkMetalMat));
  if (scale !== 1) g.scale.setScalar(scale);
  return g;
}

function buildIdler(m: HullMaterialsPalette, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(idlerRimGeo, m.trimMat));
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(wheelLugStdGeo, m.darkMetalMat);
    b.rotation.x = (i * Math.PI) / 2;
    g.add(b);
  }
  g.add(new THREE.Mesh(wheelHubStdGeo, m.darkMetalMat));
  if (scale !== 1) g.scale.setScalar(scale);
  return g;
}

function buildReturnRoller(m: HullMaterialsPalette): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(returnRollerGeo, m.darkMetalMat));
  g.add(new THREE.Mesh(returnRollerRibGeo, m.trimMat));
  return g;
}

function buildOffroadFrontWheel(m: HullMaterialsPalette): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(offroadTireGeo, m.darkMetalMat));
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const lug = new THREE.Mesh(offroadLugGeo, m.darkMetalMat);
    lug.position.set(0, Math.cos(a) * 0.495, Math.sin(a) * 0.495);
    lug.rotation.x = a;
    g.add(lug);
  }
  g.add(new THREE.Mesh(offroadRimGeo, m.trimMat));
  for (let i = 0; i < 3; i++) {
    const spoke = new THREE.Mesh(offroadSpokeGeo, m.darkMetalMat);
    spoke.rotation.x = (i * Math.PI) / 3;
    g.add(spoke);
  }
  return g;
}

// ============================================================================
// 1. WARDEN MBT (Composite Sloped MBT — 5.00 x 3.10 x 1.38)
// ============================================================================
const wardenBelt = createParametricTrackBelt(
  [
    { z: 2.04, y: 0.54, r: 0.36 },
    { z: 1.40, y: 0.34, r: 0.34 },
    { z: -1.40, y: 0.34, r: 0.34 },
    { z: -2.04, y: 0.52, r: 0.38 },
  ],
  0.48,
  0.075,
  22
);
export const WARDEN_TRACK_BELT = wardenBelt;

const wardenHullGeo = extrudeSideProfile(
  [
    [-2.12, 0.22],
    [1.96, 0.22],
    [2.46, 0.62],
    [1.42, 1.36],
    [-1.80, 1.36],
    [-2.44, 0.92],
    [-2.42, 0.56],
  ],
  1.88,
  0.02
);
const wardenBellyGeo = trackSharedGeo(new THREE.BoxGeometry(2.08, 0.34, 3.80));
const wardenBogieGeo = trackSharedGeo(new THREE.BoxGeometry(0.18, 0.22, 4.06));
const wardenGlacisPlateGeo = trackSharedGeo(new THREE.BoxGeometry(1.26, 0.06, 0.72));
const wardenFrontMudGeo = extrudeSideProfile(
  [
    [1.72, 1.03],
    [2.34, 0.99],
    [2.48, 0.67],
    [2.40, 0.63],
    [2.28, 0.92],
    [1.72, 0.96],
  ],
  0.52,
  0.015
);
const wardenRearMudGeo = extrudeSideProfile(
  [
    [-1.72, 1.03],
    [-1.72, 0.96],
    [-2.28, 0.92],
    [-2.40, 0.62],
    [-2.48, 0.66],
    [-2.34, 0.99],
  ],
  0.52,
  0.015
);
const wardenSponsonGeo = trackSharedGeo(new THREE.BoxGeometry(0.28, 0.16, 3.68));
const wardenSkirtTabGeo = trackSharedGeo(new THREE.BoxGeometry(0.06, 0.11, 0.72));

// ============================================================================
// 2. BASTION SIEGE (Dozer Blade + Heavy Slotted Side Skirts — 4.92 x 3.10 x 1.38)
// ============================================================================
const bunkerBelt = createParametricTrackBelt(
  [
    { z: 1.80, y: 0.48, r: 0.38 },
    { z: 1.24, y: 0.35, r: 0.35 },
    { z: -1.36, y: 0.35, r: 0.35 },
    { z: -1.94, y: 0.48, r: 0.38 },
  ],
  0.54,
  0.08,
  21
);
const bunkerHullGeo = extrudeSideProfile(
  [
    [-2.28, 0.24],
    [1.92, 0.24],
    [2.18, 0.76],
    [1.64, 1.36],
    [-2.04, 1.36],
    [-2.42, 1.04],
    [-2.40, 0.52],
  ],
  1.92,
  0.02
);
const bunkerDozerBladeGeo = extrudeSideProfile(
  [
    [2.22, 0.14],
    [2.44, 0.08],
    [2.48, 0.20],
    [2.38, 0.72],
    [2.22, 0.74],
  ],
  2.92,
  0.015
);
const bunkerDozerRibGeo = trackSharedGeo(new THREE.BoxGeometry(0.16, 0.26, 0.28));
const bunkerSkirtMainGeo = extrudeSideProfile(
  [
    [-2.18, 0.99],
    [2.02, 0.99],
    [2.16, 0.72],
    [1.78, 0.52],
    [-2.02, 0.52],
    [-2.28, 0.72],
  ],
  0.09,
  0.015
);
const bunkerSkirtTopLidGeo = trackSharedGeo(new THREE.BoxGeometry(0.46, 0.10, 3.46));
const bunkerVerticalStackGeo = trackSharedGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.60, 14));
const bunkerReactorBlockGeo = trackSharedGeo(new THREE.BoxGeometry(1.54, 0.16, 0.56));

// ============================================================================
// 3. LYNX RECON (High Ground-Clearance Exposed Tracks + Aero Fins — 4.97 x 2.98 x 1.38)
// ============================================================================
const lynxBelt = createParametricTrackBelt(
  [
    { z: 2.02, y: 0.58, r: 0.28 },
    { z: 1.08, y: 0.30, r: 0.30 },
    { z: -1.08, y: 0.30, r: 0.30 },
    { z: -2.02, y: 0.58, r: 0.30 },
  ],
  0.44,
  0.068,
  20
);
const lynxHullGeo = extrudeSideProfile(
  [
    [-1.70, 0.42],
    [1.56, 0.42],
    [2.48, 0.80],
    [1.26, 1.36],
    [-1.62, 1.36],
    [-2.40, 0.98],
    [-2.20, 0.64],
  ],
  1.54,
  0.02
);
const lynxStrutGeo = trackSharedGeo(new THREE.BoxGeometry(0.11, 0.62, 0.11));
const lynxWingFinGeo = extrudeSideProfile(
  [
    [-1.40, 1.14],
    [-2.45, 1.36],
    [-2.48, 1.24],
    [-1.82, 0.94],
  ],
  0.10,
  0.01
);
const lynxHeadlightPodGeo = trackSharedGeo(new THREE.BoxGeometry(0.24, 0.11, 0.22));
const lynxHeadlightLensGeo = trackSharedGeo(new THREE.BoxGeometry(0.18, 0.065, 0.06));

// ============================================================================
// 4. MAMMOTH QUAD (4 Articulated Separate Track Pods — 4.88 x 3.00 x 1.38)
// ============================================================================
const quadPodBelt = createParametricTrackBelt(
  [
    { z: 0.72, y: 0.44, r: 0.34 },
    { z: 0.46, y: 0.30, r: 0.30 },
    { z: -0.46, y: 0.30, r: 0.30 },
    { z: -0.72, y: 0.44, r: 0.34 },
  ],
  0.48,
  0.072,
  11
);
const mammothHullGeo = extrudeSideProfile(
  [
    [-1.92, 0.54],
    [1.92, 0.54],
    [2.42, 0.84],
    [1.46, 1.36],
    [-1.58, 1.36],
    [-2.40, 0.96],
    [-2.30, 0.62],
  ],
  1.76,
  0.02
);
const mammothPivotBeamGeo = trackSharedGeo(new THREE.BoxGeometry(2.58, 0.28, 0.52));
const mammothPivotKnuckleGeo = rotCyl(0.21, 0.21, 0.36, 14);
const mammothPodFenderGeo = trackSharedGeo(new THREE.BoxGeometry(0.56, 0.10, 1.46));

// ============================================================================
// 5. RHINO TWIN (Catamaran Split Twin-Pontoon Hull — 4.97 x 3.06 x 1.38)
// ============================================================================
const rhinoBelt = createParametricTrackBelt(
  [
    { z: 2.10, y: 0.50, r: 0.35 },
    { z: 1.44, y: 0.34, r: 0.34 },
    { z: -1.40, y: 0.34, r: 0.34 },
    { z: -2.02, y: 0.50, r: 0.36 },
  ],
  0.48,
  0.074,
  24
);
const rhinoCenterCoreGeo = extrudeSideProfile(
  [
    [-2.02, 0.28],
    [1.40, 0.28],
    [1.70, 0.88],
    [1.30, 1.36],
    [-1.80, 1.36],
    [-2.34, 0.88],
    [-2.22, 0.46],
  ],
  1.42,
  0.02
);
const rhinoPontoonGeo = extrudeSideProfile(
  [
    [-2.30, 0.90],
    [2.06, 0.90],
    [2.48, 0.72],
    [2.40, 1.06],
    [1.54, 1.24],
    [-1.94, 1.22],
    [-2.40, 0.98],
  ],
  0.80,
  0.02
);
const rhinoBoosterNozzleGeo = (() => {
  const g = new THREE.CylinderGeometry(0.14, 0.19, 0.36, 14);
  g.rotateX(Math.PI / 2);
  return trackSharedGeo(g);
})();
const rhinoBridgeBarGeo = trackSharedGeo(new THREE.BoxGeometry(1.56, 0.14, 0.24));

// ============================================================================
// 6. STRYKER HALF (Half-Track: Front Off-Road Tires + Rear Track — 4.96 x 3.00 x 1.38)
// ============================================================================
const strykerRearBelt = createParametricTrackBelt(
  [
    { z: -0.10, y: 0.48, r: 0.34 },
    { z: -0.46, y: 0.32, r: 0.32 },
    { z: -1.58, y: 0.32, r: 0.32 },
    { z: -2.12, y: 0.50, r: 0.36 },
  ],
  0.48,
  0.074,
  14
);
const strykerHullGeo = extrudeSideProfile(
  [
    [-2.22, 0.26],
    [2.16, 0.34],
    [2.46, 0.64],
    [1.82, 1.18],
    [1.16, 1.36],
    [-1.82, 1.36],
    [-2.42, 0.90],
    [-2.40, 0.54],
  ],
  1.66,
  0.02
);
const strykerAxleBeamGeo = trackSharedGeo(new THREE.BoxGeometry(2.44, 0.16, 0.18));
const strykerFrontArchGeo = extrudeSideProfile(
  [
    [1.04, 1.00],
    [1.54, 1.18],
    [2.12, 1.14],
    [2.44, 0.84],
    [2.34, 0.78],
    [2.04, 1.04],
    [1.54, 1.06],
    [1.14, 0.92],
  ],
  0.44,
  0.015
);
const strykerRearFenderGeo = trackSharedGeo(new THREE.BoxGeometry(0.56, 0.12, 2.34));

// ============================================================================
// 7. SCORPION RAKE (Elevated Rear Drive + Forward Mandibles — 4.97 x 3.06 x 1.38)
// ============================================================================
const scorpionBelt = createParametricTrackBelt(
  [
    { z: 2.00, y: 0.34, r: 0.34 },
    { z: 1.32, y: 0.30, r: 0.30 },
    { z: -1.18, y: 0.32, r: 0.32 },
    { z: -2.02, y: 0.74, r: 0.40 },
  ],
  0.46,
  0.075,
  22
);
const scorpionHullGeo = extrudeSideProfile(
  [
    [-1.84, 0.24],
    [1.92, 0.22],
    [2.44, 0.48],
    [1.24, 1.36],
    [-1.74, 1.36],
    [-2.42, 1.18],
    [-2.36, 0.68],
  ],
  1.78,
  0.02
);
const scorpionMandibleGeo = extrudeSideProfile(
  [
    [0.18, 0.86],
    [1.36, 0.84],
    [2.04, 0.88],
    [2.44, 0.56],
    [2.44, 0.44],
    [2.32, 0.66],
    [2.02, 0.78],
    [1.34, 0.72],
    [0.18, 0.74],
  ],
  0.62,
  0.015
);
const scorpionRearCowlGeo = extrudeSideProfile(
  [
    [-0.86, 0.86],
    [-1.82, 1.34],
    [-2.24, 1.34],
    [-2.44, 1.16],
    [-2.44, 1.04],
    [-2.24, 1.21],
    [-2.02, 1.25],
    [-1.78, 1.20],
    [-0.86, 0.75],
  ],
  0.62,
  0.015
);

// ============================================================================
// 8. AEGIS SHELL (Wide Octagonal Faceted Tortoise Carapace — 4.98 x 3.04 x 1.38)
// ============================================================================
const aegisBelt = createParametricTrackBelt(
  [
    { z: 1.88, y: 0.46, r: 0.34 },
    { z: 1.24, y: 0.32, r: 0.32 },
    { z: -1.24, y: 0.32, r: 0.32 },
    { z: -1.88, y: 0.46, r: 0.34 },
  ],
  0.42,
  0.072,
  20
);
const rotOct = (rTop: number, rBot: number, h: number) => {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, 8);
  g.rotateY(Math.PI / 8);
  return trackSharedGeo(g);
};
const aegisShellCoreGeo = rotOct(2.02, 2.38, 0.84);
const aegisRimBumperGeo = rotOct(2.38, 2.48, 0.18);
const aegisSideFenderGeo = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.72, -1.56);
  shape.lineTo(0.72, -1.56);
  shape.lineTo(1.49, -0.90);
  shape.lineTo(1.49, 0.90);
  shape.lineTo(0.72, 1.56);
  shape.lineTo(-0.72, 1.56);
  shape.lineTo(-1.49, 0.90);
  shape.lineTo(-1.49, -0.90);
  shape.closePath();

  const g = new THREE.ExtrudeGeometry(shape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0.86, 0);
  g.computeVertexNormals();
  return trackSharedGeo(g);
})();
const aegisGillSlatGeo = trackSharedGeo(new THREE.BoxGeometry(0.08, 0.10, 0.28));

// ============================================================================
// 9. GOLIATH LONG (6 Tight Road Wheels + Twin Rear Recoil Spades — 4.96 x 2.96 x 1.38)
// ============================================================================
const goliathBelt = createParametricTrackBelt(
  [
    { z: 2.14, y: 0.42, r: 0.32 },
    { z: 1.66, y: 0.28, r: 0.28 },
    { z: -1.66, y: 0.28, r: 0.28 },
    { z: -2.14, y: 0.42, r: 0.32 },
  ],
  0.46,
  0.070,
  24
);
const goliathHullGeo = extrudeSideProfile(
  [
    [-2.22, 0.22],
    [2.04, 0.22],
    [2.42, 0.56],
    [2.08, 1.06],
    [1.36, 1.36],
    [-2.02, 1.36],
    [-2.34, 0.86],
    [-2.34, 0.42],
  ],
  1.86,
  0.02
);
const goliathSpadeArmGeo = extrudeSideProfile(
  [
    [-2.04, 0.72],
    [-2.42, 0.24],
    [-2.48, 0.34],
    [-2.14, 0.86],
  ],
  0.30,
  0.015
);
const goliathPeriscopeGeo = trackSharedGeo(new THREE.BoxGeometry(0.46, 0.18, 0.38));
const goliathStowageGeo = trackSharedGeo(new THREE.BoxGeometry(0.24, 0.22, 1.34));
const goliathTrackRailGeo = trackSharedGeo(new THREE.BoxGeometry(0.50, 0.10, 3.64));

// ============================================================================
// 10. VANGUARD POD (Slim Waisted Fuselage + Outrigger Pods — 4.86 x 3.04 x 1.38)
// ============================================================================
const vanguardBelt = createParametricTrackBelt(
  [
    { z: 2.02, y: 0.48, r: 0.34 },
    { z: 1.40, y: 0.32, r: 0.32 },
    { z: -1.40, y: 0.32, r: 0.32 },
    { z: -2.02, y: 0.48, r: 0.34 },
  ],
  0.42,
  0.072,
  22
);
const vanguardCoreGeo = extrudeSideProfile(
  [
    [-1.94, 0.44],
    [1.94, 0.44],
    [2.44, 0.78],
    [1.38, 1.36],
    [-1.70, 1.36],
    [-2.34, 0.94],
    [-2.22, 0.62],
  ],
  1.12,
  0.02
);
const vanguardBridgeRingGeo = trackSharedGeo(new THREE.CylinderGeometry(1.36, 1.44, 0.34, 32));
const vanguardBridgeTaperGeo = trackSharedGeo(new THREE.CylinderGeometry(1.42, 0.72, 0.26, 32));
const vanguardOutriggerArmGeo = trackSharedGeo(new THREE.BoxGeometry(0.96, 0.20, 0.36));
const vanguardPodSpineGeo = trackSharedGeo(new THREE.BoxGeometry(0.18, 0.22, 3.84));
const vanguardPodTopCapGeo = extrudeSideProfile(
  [
    [-1.94, 0.94],
    [1.94, 0.94],
    [2.32, 0.72],
    [2.24, 0.68],
    [1.86, 0.86],
    [-1.86, 0.86],
    [-2.24, 0.68],
    [-2.32, 0.72],
  ],
  0.44,
  0.015
);

// ============================================================================
// Common Hull Dressing Helpers
// ============================================================================
function addFrontVisor(
  hullGroup: THREE.Group,
  m: HullMaterialsPalette,
  y: number,
  z: number,
  rotX: number,
  scaleX = 1
): void {
  const frame = new THREE.Mesh(visorFrameGeo, m.darkMetalMat);
  frame.position.set(0, y, z);
  frame.rotation.x = rotX;
  frame.scale.x = scaleX;
  hullGroup.add(frame);

  const glow = new THREE.Mesh(frontVisorGeo, m.teamGlowMat);
  glow.position.set(0, y + 0.015, z + 0.02);
  glow.rotation.x = rotX;
  glow.scale.x = scaleX;
  hullGroup.add(glow);
}

function addRearEngineAndExhausts(
  hullGroup: THREE.Group,
  m: HullMaterialsPalette,
  deckZ: number,
  exhaustY: number,
  exhaustZ: number,
  exhaustSpreadX = 0.46,
  deckY = 1.372,
  deckRotX = 0,
  deckScaleZ = 1,
  deckScaleX = 1
): void {
  const deckGroup = new THREE.Group();
  deckGroup.position.set(0, deckY, deckZ);
  deckGroup.rotation.x = deckRotX;
  deckGroup.scale.set(deckScaleX, 1, deckScaleZ);

  const engineDeck = new THREE.Mesh(engineDeckPlateGeo, m.darkMetalMat);
  deckGroup.add(engineDeck);

  for (let li = 0; li < 4; li++) {
    const louver = new THREE.Mesh(engineLouverGeo, m.trimMat);
    louver.position.set(0, 0.012, 0.20 - li * 0.13);
    deckGroup.add(louver);
  }
  hullGroup.add(deckGroup);

  for (const sx of [-exhaustSpreadX, exhaustSpreadX]) {
    const exhaust = new THREE.Mesh(exhaustPipeGeo, m.trimMat);
    exhaust.position.set(sx, exhaustY, exhaustZ);
    exhaust.rotation.x = -0.18;
    hullGroup.add(exhaust);
  }
}

/**
 * Populates `hullGroup` with one of 10 unique untextured armored chassis + textured animated tracks.
 * Every hull strictly measures <= 5.00 L x <= 3.125 W x ~1.38 H and seats the r=1.25 turret completely.
 * Returns the exact UV scroll scale factor (`tileCount / perimeter`) for `syncVisualState`.
 */
export function buildSelectedTankLowerHull(ctx: HullBuildContext): number {
  const { hullModel, hullGroup, shadowDisc, wheels, materials: m } = ctx;

  const addWheel = (mesh: THREE.Object3D, x: number, y: number, z: number, radius: number) => {
    mesh.position.set(x, y, z);
    hullGroup.add(mesh);
    wheels.push({ mesh, radius });
  };

  const addBelt = (belt: TrackBeltAsset, x: number, z = 0) => {
    const mesh = new THREE.Mesh(belt.geo, m.trackMat);
    mesh.position.set(x, 0, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hullGroup.add(mesh);
  };

  const addCircularTurretMount = (
    deckMat: THREE.MeshStandardMaterial,
    taperMat: THREE.MeshStandardMaterial
  ) => {
    const taper = new THREE.Mesh(turretCircleTaperGeo, taperMat);
    taper.position.set(0, 1.04, 0);
    taper.castShadow = true;
    taper.receiveShadow = true;
    hullGroup.add(taper);

    const deck = new THREE.Mesh(turretCircleDeckGeo, deckMat);
    deck.position.set(0, 1.26, 0);
    deck.castShadow = true;
    deck.receiveShadow = true;
    hullGroup.add(deck);
  };

  switch (hullModel) {
    // ------------------------------------------------------------------------
    // 02. BASTION SIEGE — Heavy Tracks, Front Dozer Blade, Slotted Side Skirts
    // ------------------------------------------------------------------------
    case 'bunker': {
      const mainHull = new THREE.Mesh(bunkerHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      // Front heavy dozer blade + hydraulic push ribs (stays strictly within Z <= 2.50, Width <= 3.125)
      const dozer = new THREE.Mesh(bunkerDozerBladeGeo, m.hullSecondaryMat);
      dozer.castShadow = true;
      dozer.receiveShadow = true;
      hullGroup.add(dozer);
      for (const sx of [-0.66, 0, 0.66]) {
        const rib = new THREE.Mesh(bunkerDozerRibGeo, m.trimMat);
        rib.position.set(sx, 0.36, 2.18);
        hullGroup.add(rib);
      }
      addFrontVisor(hullGroup, m, 1.16, 1.84, 0.68, 0.92);

      // Rear heavy reactor block + twin vertical exhaust stacks
      const reactor = new THREE.Mesh(bunkerReactorBlockGeo, m.darkMetalMat);
      reactor.position.set(0, 1.29, -1.78);
      hullGroup.add(reactor);
      for (const sx of [-0.62, 0.62]) {
        const stack = new THREE.Mesh(bunkerVerticalStackGeo, m.trimMat);
        stack.position.set(sx, 1.02, -2.24);
        stack.rotation.x = -0.14;
        hullGroup.add(stack);
      }

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.18;
        addBelt(bunkerBelt, trackX);

        const skirt = new THREE.Mesh(bunkerSkirtMainGeo, m.hullMat);
        skirt.position.set(sign * 1.49, 0, 0);
        skirt.castShadow = true;
        hullGroup.add(skirt);

        const skirtLid = new THREE.Mesh(bunkerSkirtTopLidGeo, m.hullSecondaryMat);
        skirtLid.position.set(sign * 1.08, 0.96, 0);
        hullGroup.add(skirtLid);

        for (let w = 0; w < 5; w++) {
          const wz = -1.36 + w * 0.66;
          addWheel(buildRoadWheel(m, 1.04), trackX + sign * 0.14, 0.38, wz, 0.29);
        }
        addWheel(buildIdler(m, 1.04), trackX + sign * 0.13, 0.48, 1.80, 0.28);
        addWheel(buildSprocket(m, 1.04), trackX + sign * 0.13, 0.48, -1.94, 0.32);
      }
      shadowDisc.scale.set(4.8, 1, 6.4);
      return bunkerBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 03. LYNX RECON — High-Clearance Exposed Tracks + Aero Rear Fins + Flared Deck
    // ------------------------------------------------------------------------
    case 'lynx': {
      const mainHull = new THREE.Mesh(lynxHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      for (const sx of [-0.58, 0.58]) {
        const pod = new THREE.Mesh(lynxHeadlightPodGeo, m.hullSecondaryMat);
        pod.position.set(sx, 0.92, 2.04);
        pod.rotation.x = 0.25;
        hullGroup.add(pod);

        const lens = new THREE.Mesh(lynxHeadlightLensGeo, m.teamGlowMat);
        lens.position.set(sx, 0.92, 2.15);
        lens.rotation.x = 0.25;
        hullGroup.add(lens);

        const fin = new THREE.Mesh(lynxWingFinGeo, m.hullSecondaryMat);
        fin.position.set(sx * 1.24, 0, 0);
        fin.castShadow = true;
        hullGroup.add(fin);
      }
      addRearEngineAndExhausts(hullGroup, m, -1.46, 0.86, -2.30, 0.40, 1.372, 0, 0.56);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.24;
        addBelt(lynxBelt, trackX);

        for (const sz of [-0.95, 0.95]) {
          const strut = new THREE.Mesh(lynxStrutGeo, m.trimMat);
          strut.position.set(sign * 0.95, 0.56, sz);
          strut.rotation.z = sign * -0.48;
          hullGroup.add(strut);
        }

        for (const wz of [-1.05, -0.35, 0.35, 1.05]) {
          addWheel(buildRoadWheel(m, 0.94), trackX + sign * 0.11, 0.34, wz, 0.27);
        }
        addWheel(buildIdler(m, 0.92), trackX + sign * 0.10, 0.58, 2.02, 0.24);
        addWheel(buildSprocket(m, 0.94), trackX + sign * 0.10, 0.58, -2.02, 0.28);
      }
      shadowDisc.scale.set(4.6, 1, 6.2);
      return lynxBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 04. MAMMOTH QUAD — 4 Separate Articulated Track Pods + Solid Upper Bridge
    // ------------------------------------------------------------------------
    case 'mammoth': {
      const mainHull = new THREE.Mesh(mammothHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      const pivotBeam = new THREE.Mesh(mammothPivotBeamGeo, m.darkMetalMat);
      pivotBeam.position.set(0, 0.66, 0);
      hullGroup.add(pivotBeam);
      for (const sign of [-1, 1]) {
        const knuckle = new THREE.Mesh(mammothPivotKnuckleGeo, m.trimMat);
        knuckle.position.set(sign * 1.18, 0.66, 0);
        hullGroup.add(knuckle);
      }

      addFrontVisor(hullGroup, m, 1.14, 1.90, 0.56, 0.92);
      addRearEngineAndExhausts(hullGroup, m, -1.62, 0.80, -2.30, 0.44);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.20;
        for (const podZ of [-1.36, 1.36]) {
          addBelt(quadPodBelt, trackX, podZ);

          const podCap = new THREE.Mesh(mammothPodFenderGeo, m.hullSecondaryMat);
          podCap.position.set(trackX, 0.86, podZ);
          podCap.castShadow = true;
          hullGroup.add(podCap);

          addWheel(buildRoadWheel(m, 0.92), trackX + sign * 0.13, 0.34, podZ - 0.38, 0.26);
          addWheel(buildRoadWheel(m, 0.92), trackX + sign * 0.13, 0.34, podZ + 0.38, 0.26);
          addWheel(buildIdler(m, 0.94), trackX + sign * 0.12, 0.44, podZ + 0.72, 0.26);
          addWheel(buildSprocket(m, 0.94), trackX + sign * 0.12, 0.44, podZ - 0.72, 0.29);
        }
      }
      shadowDisc.scale.set(4.7, 1, 6.4);
      return quadPodBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 05. RHINO TWIN — Catamaran Split Twin-Pontoon Prow + Raised Turret Saddle
    // ------------------------------------------------------------------------
    case 'rhino': {
      const centerCore = new THREE.Mesh(rhinoCenterCoreGeo, m.hullMat);
      centerCore.castShadow = true;
      centerCore.receiveShadow = true;
      hullGroup.add(centerCore);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      const bridgeBar = new THREE.Mesh(rhinoBridgeBarGeo, m.darkMetalMat);
      bridgeBar.position.set(0, 0.56, 1.78);
      hullGroup.add(bridgeBar);
      addFrontVisor(hullGroup, m, 1.06, 1.56, 0.45, 1.08);
      addRearEngineAndExhausts(hullGroup, m, -1.58, 0.86, -2.26, 0.38);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.22;
        addBelt(rhinoBelt, trackX);

        const pontoon = new THREE.Mesh(rhinoPontoonGeo, m.hullSecondaryMat);
        pontoon.position.set(sign * 1.11, 0, 0);
        pontoon.castShadow = true;
        pontoon.receiveShadow = true;
        hullGroup.add(pontoon);

        const booster = new THREE.Mesh(rhinoBoosterNozzleGeo, m.trimMat);
        booster.position.set(trackX, 0.98, -2.30);
        hullGroup.add(booster);

        for (let w = 0; w < 5; w++) {
          const wz = -1.40 + w * 0.70;
          addWheel(buildRoadWheel(m, 0.96), trackX + sign * 0.13, 0.365, wz, 0.28);
        }
        addWheel(buildIdler(m, 0.96), trackX + sign * 0.12, 0.50, 2.10, 0.26);
        addWheel(buildSprocket(m, 0.98), trackX + sign * 0.12, 0.50, -2.02, 0.30);
      }
      shadowDisc.scale.set(4.8, 1, 6.5);
      return rhinoBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 06. STRYKER HALF — Half-Track (Front Off-Road Tires + Rear Caterpillar Pod)
    // ------------------------------------------------------------------------
    case 'stryker': {
      const mainHull = new THREE.Mesh(strykerHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      const axle = new THREE.Mesh(strykerAxleBeamGeo, m.darkMetalMat);
      axle.position.set(0, 0.49, 1.72);
      hullGroup.add(axle);

      addFrontVisor(hullGroup, m, 1.00, 2.04, 0.48, 0.88);
      for (const sx of [-0.48, 0.48]) {
        const shackle = new THREE.Mesh(towShackleGeo, m.trimMat);
        shackle.position.set(sx, 0.48, 2.34);
        hullGroup.add(shackle);
      }
      addRearEngineAndExhausts(hullGroup, m, -1.54, 0.78, -2.30, 0.44, 1.372, 0, 0.82);

      for (const sign of [-1, 1]) {
        const sideX = sign * 1.22;

        addBelt(strykerRearBelt, sideX);

        const rearFender = new THREE.Mesh(strykerRearFenderGeo, m.hullSecondaryMat);
        rearFender.position.set(sideX, 0.92, -1.10);
        rearFender.castShadow = true;
        hullGroup.add(rearFender);

        const frontArch = new THREE.Mesh(strykerFrontArchGeo, m.hullSecondaryMat);
        frontArch.position.set(sideX, 0, 0);
        frontArch.castShadow = true;
        hullGroup.add(frontArch);

        const frontTire = buildOffroadFrontWheel(m);
        addWheel(frontTire, sideX + sign * 0.04, 0.525, 1.72, 0.525);

        addWheel(buildRoadWheel(m, 0.95), sideX + sign * 0.13, 0.35, -0.52, 0.27);
        addWheel(buildRoadWheel(m, 0.95), sideX + sign * 0.13, 0.35, -1.04, 0.27);
        addWheel(buildRoadWheel(m, 0.95), sideX + sign * 0.13, 0.35, -1.56, 0.27);
        addWheel(buildIdler(m, 0.95), sideX + sign * 0.12, 0.48, -0.10, 0.26);
        addWheel(buildSprocket(m, 0.96), sideX + sign * 0.12, 0.50, -2.12, 0.30);
      }
      shadowDisc.scale.set(4.7, 1, 6.4);
      return strykerRearBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 07. SCORPION RAKE — Elevated Rear Sprocket + Forward Mandible Wings
    // ------------------------------------------------------------------------
    case 'scorpion': {
      const mainHull = new THREE.Mesh(scorpionHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      addFrontVisor(hullGroup, m, 0.98, 1.76, 0.65, 1.0);
      addRearEngineAndExhausts(hullGroup, m, -1.50, 0.94, -2.24, 0.48, 1.372, 0, 0.72);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.22;
        addBelt(scorpionBelt, trackX);

        const mandible = new THREE.Mesh(scorpionMandibleGeo, m.hullSecondaryMat);
        mandible.position.set(sign * 1.16, 0, 0);
        mandible.castShadow = true;
        mandible.receiveShadow = true;
        hullGroup.add(mandible);

        const rearCowl = new THREE.Mesh(scorpionRearCowlGeo, m.hullMat);
        rearCowl.position.set(sign * 1.16, 0, 0);
        rearCowl.castShadow = true;
        rearCowl.receiveShadow = true;
        hullGroup.add(rearCowl);

        for (let w = 0; w < 4; w++) {
          const wz = -1.16 + w * 0.80;
          addWheel(buildRoadWheel(m, 0.94), trackX + sign * 0.13, 0.35, wz, 0.27);
        }
        addWheel(buildIdler(m, 0.94), trackX + sign * 0.12, 0.34, 2.00, 0.25);
        addWheel(buildSprocket(m, 1.12), trackX + sign * 0.13, 0.74, -2.02, 0.34);
      }
      shadowDisc.scale.set(4.8, 1, 6.4);
      return scorpionBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 08. AEGIS SHELL — Faceted Octagonal Tortoise Carapace (Full-Width Turret Roof)
    // ------------------------------------------------------------------------
    case 'aegis': {
      const shell = new THREE.Mesh(aegisShellCoreGeo, m.hullMat);
      shell.position.set(0, 0.72, 0);
      shell.scale.set(0.45, 1, 1.05);
      shell.castShadow = true;
      shell.receiveShadow = true;
      hullGroup.add(shell);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      const bumper = new THREE.Mesh(aegisRimBumperGeo, m.darkMetalMat);
      bumper.position.set(0, 0.42, 0);
      bumper.scale.set(0.45, 1, 1.05);
      hullGroup.add(bumper);

      addFrontVisor(hullGroup, m, 0.92, 2.02, 1.16, 0.64);
      addRearEngineAndExhausts(hullGroup, m, -2.14, 0.50, -2.23, 0.24, 0.74, -1.17, 0.54, 0.52);

      const carapaceWing = new THREE.Mesh(aegisSideFenderGeo, m.hullSecondaryMat);
      carapaceWing.castShadow = true;
      carapaceWing.receiveShadow = true;
      hullGroup.add(carapaceWing);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.30;
        addBelt(aegisBelt, trackX);

        for (const gz of [-0.56, 0, 0.56]) {
          const gill = new THREE.Mesh(aegisGillSlatGeo, m.trimMat);
          gill.position.set(sign * 1.49, 0.98, gz);
          hullGroup.add(gill);
        }

        for (let w = 0; w < 4; w++) {
          const wz = -1.16 + w * 0.77;
          addWheel(buildRoadWheel(m, 0.92), trackX + sign * 0.11, 0.34, wz, 0.26);
        }
        addWheel(buildIdler(m, 0.90), trackX + sign * 0.10, 0.46, 1.88, 0.25);
        addWheel(buildSprocket(m, 0.92), trackX + sign * 0.10, 0.46, -1.88, 0.28);
      }
      shadowDisc.scale.set(4.8, 1, 6.4);
      return aegisBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 09. GOLIATH LONG — 6 Tight Small Road Wheels + Rear Twin Recoil Spades
    // ------------------------------------------------------------------------
    case 'goliath': {
      const mainHull = new THREE.Mesh(goliathHullGeo, m.hullMat);
      mainHull.castShadow = true;
      mainHull.receiveShadow = true;
      hullGroup.add(mainHull);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      collar.castShadow = true;
      hullGroup.add(collar);

      const periscope = new THREE.Mesh(goliathPeriscopeGeo, m.hullSecondaryMat);
      periscope.position.set(-0.46, 1.24, 1.66);
      hullGroup.add(periscope);
      addFrontVisor(hullGroup, m, 0.90, 2.18, 0.50, 0.96);

      for (const sx of [-0.62, 0.62]) {
        const spade = new THREE.Mesh(goliathSpadeArmGeo, m.trimMat);
        spade.position.set(sx, 0, 0);
        spade.castShadow = true;
        hullGroup.add(spade);
      }
      addRearEngineAndExhausts(hullGroup, m, -1.62, 0.84, -2.28, 0.34);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.22;
        addBelt(goliathBelt, trackX);

        const rail = new THREE.Mesh(goliathTrackRailGeo, m.hullSecondaryMat);
        rail.position.set(trackX, 0.81, 0);
        hullGroup.add(rail);

        const stow = new THREE.Mesh(goliathStowageGeo, m.darkMetalMat);
        stow.position.set(sign * 1.06, 1.04, -0.35);
        hullGroup.add(stow);

        for (let w = 0; w < 6; w++) {
          const wz = -1.56 + w * 0.624;
          addWheel(buildRoadWheel(m, 0.80), trackX + sign * 0.11, 0.31, wz, 0.23);
        }
        addWheel(buildIdler(m, 0.86), trackX + sign * 0.10, 0.42, 2.14, 0.23);
        addWheel(buildSprocket(m, 0.88), trackX + sign * 0.10, 0.42, -2.14, 0.27);
      }
      shadowDisc.scale.set(4.7, 1, 6.4);
      return goliathBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 10. VANGUARD POD — Slim Central Core + Outrigger Tracks + Sculpted Turret Pod
    // ------------------------------------------------------------------------
    case 'vanguard': {
      const slimCore = new THREE.Mesh(vanguardCoreGeo, m.hullMat);
      slimCore.castShadow = true;
      slimCore.receiveShadow = true;
      hullGroup.add(slimCore);

      const bridgeTaper = new THREE.Mesh(vanguardBridgeTaperGeo, m.hullMat);
      bridgeTaper.position.set(0, 0.90, 0);
      bridgeTaper.castShadow = true;
      hullGroup.add(bridgeTaper);

      const bridgeRing = new THREE.Mesh(vanguardBridgeRingGeo, m.hullSecondaryMat);
      bridgeRing.position.set(0, 1.20, 0);
      bridgeRing.castShadow = true;
      bridgeRing.receiveShadow = true;
      hullGroup.add(bridgeRing);

      const collar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      collar.position.set(0, 1.37, 0);
      hullGroup.add(collar);

      addFrontVisor(hullGroup, m, 1.08, 1.88, 0.56, 0.72);
      addRearEngineAndExhausts(hullGroup, m, -1.52, 0.82, -2.24, 0.32);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.28;
        addBelt(vanguardBelt, trackX);

        for (const az of [-1.06, 1.06]) {
          const arm = new THREE.Mesh(vanguardOutriggerArmGeo, m.trimMat);
          arm.position.set(sign * 0.82, 0.72, az);
          arm.rotation.z = sign * -0.18;
          arm.castShadow = true;
          hullGroup.add(arm);
        }

        const podSpine = new THREE.Mesh(vanguardPodSpineGeo, m.darkMetalMat);
        podSpine.position.set(trackX, 0.44, 0);
        hullGroup.add(podSpine);

        const podCap = new THREE.Mesh(vanguardPodTopCapGeo, m.hullSecondaryMat);
        podCap.position.set(trackX, 0, 0);
        podCap.castShadow = true;
        hullGroup.add(podCap);

        for (let w = 0; w < 4; w++) {
          const wz = -1.24 + w * 0.826;
          addWheel(buildRoadWheel(m, 0.92), trackX + sign * 0.11, 0.34, wz, 0.26);
        }
        addWheel(buildIdler(m, 0.92), trackX + sign * 0.10, 0.48, 2.02, 0.25);
        addWheel(buildSprocket(m, 0.94), trackX + sign * 0.10, 0.48, -2.02, 0.28);
      }
      shadowDisc.scale.set(4.8, 1, 6.2);
      return vanguardBelt.uvScale;
    }

    // ------------------------------------------------------------------------
    // 01. WARDEN MBT (Default Composite MBT — 4.99 x 3.10 x 1.38)
    // ------------------------------------------------------------------------
    case 'warden':
    default: {
      const hullBody = new THREE.Mesh(wardenHullGeo, m.hullMat);
      hullBody.castShadow = true;
      hullBody.receiveShadow = true;
      hullGroup.add(hullBody);

      addCircularTurretMount(m.hullSecondaryMat, m.hullMat);

      const bellyTub = new THREE.Mesh(wardenBellyGeo, m.darkMetalMat);
      bellyTub.position.set(0, 0.44, -0.04);
      hullGroup.add(bellyTub);

      const turretCollar = new THREE.Mesh(turretCollarGeo, m.trimMat);
      turretCollar.position.set(0, 1.37, 0);
      turretCollar.castShadow = true;
      turretCollar.receiveShadow = true;
      hullGroup.add(turretCollar);

      const glacisPlate = new THREE.Mesh(wardenGlacisPlateGeo, m.hullSecondaryMat);
      glacisPlate.position.set(0, 0.99, 1.94);
      glacisPlate.rotation.x = 0.61;
      hullGroup.add(glacisPlate);

      addFrontVisor(hullGroup, m, 1.14, 1.78, 0.61, 1.0);

      for (const sx of [-0.56, 0.56]) {
        const shackle = new THREE.Mesh(towShackleGeo, m.trimMat);
        shackle.position.set(sx, 0.46, 2.34);
        shackle.rotation.x = -0.32;
        hullGroup.add(shackle);
      }

      addRearEngineAndExhausts(hullGroup, m, -1.62, 0.78, -2.30, 0.46);

      for (const sign of [-1, 1]) {
        const trackX = sign * 1.26;
        addBelt(wardenBelt, trackX);

        const bogieSpine = new THREE.Mesh(wardenBogieGeo, m.darkMetalMat);
        bogieSpine.position.set(sign * 1.14, 0.44, -0.01);
        hullGroup.add(bogieSpine);

        const innerSponson = new THREE.Mesh(wardenSponsonGeo, m.hullSecondaryMat);
        innerSponson.position.set(sign * 1.02, 0.98, 0);
        innerSponson.castShadow = true;
        hullGroup.add(innerSponson);

        const fMudguard = new THREE.Mesh(wardenFrontMudGeo, m.hullMat);
        fMudguard.position.set(trackX, 0, 0);
        fMudguard.castShadow = true;
        hullGroup.add(fMudguard);

        const rMudguard = new THREE.Mesh(wardenRearMudGeo, m.hullMat);
        rMudguard.position.set(trackX, 0, 0);
        rMudguard.castShadow = true;
        hullGroup.add(rMudguard);

        for (const sz of [-1.05, 0, 1.05]) {
          const skirt = new THREE.Mesh(wardenSkirtTabGeo, m.hullSecondaryMat);
          skirt.position.set(sign * 1.52, 0.91, sz);
          hullGroup.add(skirt);
        }

        for (let w = 0; w < 5; w++) {
          const wz = -1.40 + w * 0.70;
          const swingArm = new THREE.Mesh(swingArmGeo, m.darkMetalMat);
          swingArm.position.set(sign * 1.15, 0.39, wz - 0.08);
          swingArm.rotation.x = 0.25;
          hullGroup.add(swingArm);

          addWheel(buildRoadWheel(m), trackX + sign * 0.12, 0.365, wz, 0.28);
        }
        addWheel(buildIdler(m), trackX + sign * 0.11, 0.54, 2.04, 0.26);
        addWheel(buildSprocket(m), trackX + sign * 0.11, 0.52, -2.04, 0.30);

        for (const rz of [-0.92, 0, 0.92]) {
          addWheel(buildReturnRoller(m), trackX + sign * 0.04, 0.725, rz, 0.095);
        }
      }
      shadowDisc.scale.set(4.7, 1, 6.4);
      return wardenBelt.uvScale;
    }
  }
}
