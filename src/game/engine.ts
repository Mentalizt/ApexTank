import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ARENA_CLOSER_DAMAGE_PER_TICK,
  ARENA_CLOSER_MAX_HEALTH,
  ARENA_CLOSER_MOVE_SPEED_PER_TICK,
  ARENA_CLOSER_RADIUS,
  ARENA_CLOSER_SCALE_FACTOR,
  ARENA_CLOSER_STATS,
  ARENA_CLOSER_TANK_ID,
  ARENA_OVER_CLOSE_DELAY_TICKS,
  AUTO_AIM_RANGE_DIEP,
  AUTO_TURRET_VIEW_RANGE_DIEP,
  BOSS_RELOAD_TICKS,
  COLORS,
  CRASHER_VIEW_RANGE_DIEP,
  DIEP_BOSS_ABSORBTION_FACTOR,
  DIEP_BOSS_PUSH_FACTOR,
  DIEP_BOSS_SPAWN_INTERVAL_TICKS,
  DIEP_FAST_REGEN_TICKS,
  DIEP_FRICTION,
  DIEP_SPAWN_SHIELD_TICKS,
  DIEP_TANK_PUSH_FACTOR,
  DIEP_TICK_DT,
  DIEP_TO_WORLD,
  DIEP_TPS,
  DIEP_VEL_STOP_EPS,
  DIEP_WALL_PUSH_FACTOR,
  DOMINATOR_LEVEL,
  DOMINATOR_MAX_HEALTH,
  DOMINATOR_RADIUS,
  DRONE_VIEW_RANGE_DIEP,
  DominatorSpec,
  GameMode,
  MOTHERSHIP_LEVEL,
  MOTHERSHIP_MAX_HEALTH,
  MOTHERSHIP_STATS,
  MazeBlock,
  PASSIVE_ROTATION_PER_TICK,
  PREDATOR_ZOOM_OFFSET_DIEP,
  SHAPE_TURN_TIMEOUT,
  StatIndex,
  TEAM_COLOR_MAP,
  TEAM_LABEL_EN,
  TEAM_NAME_UPPER,
  TeamBaseZone,
  TeamId,
  VISIBILITY_RATE_DAMAGE,
  canAllocateStat,
  canTankMoveThroughWalls,
  canToggleGodMode,
  canUseSandboxCheats,
  clampCircleAgainstBlocks,
  computeAiAimPrediction,
  computeArenaCloserSpawns,
  computeBaseDroneSpawnPosition,
  computeBulletPushFactor,
  computeBulletScatterOffset,
  computeInstantLaunchTickState,
  computeKillScoreReward,
  computeLiveCollisionExchange,
  computeObjectKnockbackPerTick,
  computePlayerDroneGoalDistance,
  computeProjectileLifeTicks,
  computeProjectileTickKinematics,
  computeRegenPerTick,
  computeRespawnLevel,
  computeResponsiveFov,
  computeSandboxLevelUpScore,
  computeShapeBorderTurnAngle,
  computeShapeTickDamage,
  computeSubProjectileSpawnOffset,
  computeTankMetrics,
  computeTankRecoilPerTick,
  computeTankTickDamage,
  computeTrapCollisionEndTicks,
  computeTrapStarPolygonPoints,
  filterEligibleTankIdsForLevel,
  generateMazeWalls,
  getArenaHalfForMode,
  getAvailableSkillPoints,
  getAvailableUpgrades,
  getBarrelDroneCap,
  getBossDisplayName,
  getBossPatrolCornerCoords,
  getBossSpec,
  getDominatorSpawns,
  getEntityDeathAccelFactor,
  getInitialBossPatrolCorner,
  getLevelProgress,
  getNextDominatorTeam,
  getNextTagArenaHalf,
  getShapePhysicsData,
  getShapeScoreMultiplier,
  getSpawnPoint,
  getSurvivalArenaHalf,
  getTargetShapeCountForMode,
  getTeamBases,
  getTeamsForMode,
  getTitleEdgeSpawnPoint,
  getTitleShowcaseTankPool,
  hasLineOfSight,
  isPointInBase,
  isStickyDroneTargetValid,
  isTargetWithinCircularRange,
  isTeamMode,
  levelToScore,
  pickInitialPlayerTeam,
  resolveCanControlDrones,
  resolvePlayAgainStartLevel,
  resolveProjectileDriveAngle,
  resolveSubProjectileOwnerSnapshot,
  resolveTankInvulnerabilityPhysics,
  rollDominationCornerFlip,
  rollShapeSpec,
  scaleHealthOnMaxChange,
  shouldBarrelAutoSpawn,
  shouldEntitiesCollide,
  shouldEntitiesExchangeDamage,
  statHotkeyDigitToIndex,
  stepDeletionAnimationTick,
  stepDroneIdleRest,
  stepMountedAutoTurretAngle,
  stepShootCycleTick,
} from './rules';
import { DIEP_TANK_DEFINITIONS, DiepTankDef, TANK_MAP } from './tankDefinitions';
import {
  BossKind,
  SHAPE_FLASH_MATERIAL,
  ShapeKind,
  TankVisualRig,
  createArenaFloorTexture,
  buildBossMesh,
  buildShapeMesh,
  buildTankVisualRig,
  disposeOwnedObject3D,
  getShapeBaseMaterial,
} from './tankMeshBuilder';
import {
  DEFAULT_HULL_MODEL,
  HullModelId,
  isValidHullModelId,
  pickBotHullModel,
} from './hullModels';
import { soundEngine } from './audio';

export type GameStatePhase = 'title' | 'playing' | 'paused' | 'gameover';
export type ScaleProfile = 'unified' | 'proportional';
export type AimCameraMode = 'fixed' | 'sync';

export interface DiepSettings {
  showGrid: boolean;
  darkMode: boolean;
  rawValues: boolean;
  showMinimap: boolean;
  cameraDistance: number;
  scaleProfile: ScaleProfile;
  aimCameraMode: AimCameraMode;
  hullModel: HullModelId;
}

export interface GameNotification {
  id: number;
  text: string;
  colorHex: string;
  expiresAtMs: number; // -1 = persistent until arena reset
  key?: string;
}

export interface HudSnapshot {
  phase: GameStatePhase;
  mode: GameMode;
  outcome: 'none' | 'victory' | 'defeat';
  playerName: string;
  playerTeam: TeamId;
  score: number;
  bestScore: number;
  level: number;
  levelExp: number;
  levelExpMax: number;
  levelProgress: number;
  hp: number;
  maxHp: number;
  kills: number;
  tankId: number;
  tankName: string;
  stats: number[];
  statNames: string[];
  statMaxes: number[];
  skillPoints: number;
  availableUpgrades: DiepTankDef[];
  autoAim: boolean;
  autoFire: boolean;
  autoSpin: boolean;
  godMode?: boolean;
  settings: DiepSettings;
  bossActive: { name: string; hp: number; maxHp: number } | null;
  dominators: { id: number; x: number; z: number; team: TeamId; hpRatio: number }[];
  motherships?: { team: TeamId; name: string; hpRatio: number; color: string }[];
  teamCounts: { team: TeamId; label: string; count: number; color: string }[];
  aliveCount?: number;
  arenaState?: 'open' | 'over' | 'closing';
  notifications?: GameNotification[];
  survivalSeconds: number;
  minimapEntities: {
    playerX: number;
    playerZ: number;
    playerYaw: number;
    playerTeam: TeamId;
    arenaHalf: number;
    bots: { x: number; z: number; color: string; visible: boolean }[];
    boss: { x: number; z: number } | null;
    alphas: { x: number; z: number }[];
    blocks: MazeBlock[];
    bases: { x: number; z: number; w: number; d: number; color: string }[];
    dominators: { x: number; z: number; team: TeamId; color: string }[];
    motherships?: { x: number; z: number; team: TeamId; color: string }[];
  };
}

interface TankActor {
  id: number;
  isPlayer: boolean;
  isDominator: boolean;
  dominatorIndex: number;
  isMothership?: boolean;
  isArenaCloser?: boolean;
  team: TeamId;
  name: string;
  tankDef: DiepTankDef;
  hullModel: HullModelId;
  colorHex: number;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number; // world units per 40ms tick
  vz: number;
  hullYaw: number;
  prevHullYaw: number;
  turretYaw: number;
  prevTurretYaw: number;
  hp: number;
  maxHp: number;
  score: number;
  level: number;
  stats: number[];
  reloadTicksCache: number;
  lastDamageTick: number;
  spawnTick: number;
  hasSpawnShield: boolean;
  damageReduction: number;
  absorbtionFactor: number;
  pushFactor: number;
  damagePerTick: number;
  radius: number;
  barrelShootPos: number[];
  autoTurretShootPos: number[];
  moveInputX: number;
  moveInputZ: number;
  isFiringThisTick: boolean;
  visibility: number;
  flashTicks: number;
  rig: TankVisualRig;
  aiPolicy: 'farmer' | 'hunter' | 'sniper' | 'rammer';
  aiTimerTicks: number;
  aiTargetX: number;
  aiTargetZ: number;
  autoTurretAngle: number;
  passiveRotation: number;
  zoomActive: boolean;
  zoomOffsetX: number;
  zoomOffsetZ: number;
  repelActive: boolean;
  damagedThisTick: Set<number>;
  lastDamagerId: number | null;
  deletingFrame: number | null;
  deathScale: number;
  prevDeathScale: number;
  deathOpacity: number;
  prevDeathOpacity: number;
  deathHandled: boolean;
}

interface ProjectileEntity {
  id: number;
  ownerId: number;
  team: TeamId;
  isPlayerOwned: boolean;
  kind: 'bullet' | 'drone' | 'necrodrone' | 'trap' | 'swarm' | 'minion' | 'skimmer' | 'rocket';
  colorHex: number;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number; // world units per 40ms tick
  vz: number;
  moveAngle: number;
  posAngle: number;
  radius: number;
  hp: number;
  maxHp: number;
  damagePerTick: number;
  minDamageMultiplier: number;
  maxDamageMultiplier: number;
  damageReduction: number;
  absorbtionFactor: number;
  pushFactor: number;
  baseSpeed: number; // initial spawnTick + 1 burst (world units/tick)
  baseAccel: number; // cruise maintainVelocity target (world units/tick)
  spawnTick: number;
  lifeTicks: number;
  collisionEndTicks: number;
  noOwnTeamCollision: boolean;
  onlySameOwnerCollision: boolean;
  canEscapeArena: boolean;
  canMoveThroughWalls: boolean;
  canHitNeutralShapes?: boolean;
  subShootPos: number;
  mesh: THREE.Mesh;
  spawnX: number;
  spawnZ: number;
  baseY: number;
  launchedOnSpawn: boolean;
  barrelIndex?: number;
  autoTurretIndex?: number;
  baseHomeX?: number;
  baseHomeZ?: number;
  canControl?: boolean;
  spinRate?: number;
  droneRestCycle?: boolean;
  droneTargetId?: number | null;
  droneTargetKind?: 'tank' | 'boss' | 'shape' | null;
  damagedThisTick: Set<number>;
  lastDamagerId: number | null;
  scoreReward?: number;
  deletingFrame: number | null;
  deathScale: number;
  prevDeathScale: number;
  deathOpacity: number;
  prevDeathOpacity: number;
  deathHandled: boolean;
  ownerSubStats?: {
    reloadTicks: number;
    bulletSpeedStat: number;
    bulletDamageStat: number;
    bulletHealth: number;
    bulletDamage: number;
  };
}

interface ShapeEntity {
  id: number;
  kind: ShapeKind;
  isShiny: boolean;
  isLargeCrasher: boolean;
  team: TeamId;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number; // world units per 40ms tick
  vz: number;
  rotY: number;
  prevRotY: number;
  rotRate: number;
  orbitAngle: number;
  orbitRate: number;
  shapeVelocityPerTick: number;
  targettingSpeedPerTick: number;
  isTurning: number;
  targetTurningAngle: number;
  doIdleRotate: boolean;
  radius: number;
  hp: number;
  maxHp: number;
  damagePerTick: number;
  minDamageMultiplier: number;
  maxDamageMultiplier: number;
  damageReduction: number;
  absorbtionFactor: number;
  pushFactor: number;
  scoreReward: number;
  flashTicks: number;
  lastDamageTick: number;
  aiTimerTicks: number;
  aiTargetId: number | null;
  damagedThisTick: Set<number>;
  lastDamagerId: number | null;
  mesh: THREE.Group;
  bodyMesh: THREE.Mesh;
  clonedBodyMat?: THREE.MeshStandardMaterial;
  clonedEdgeMat?: THREE.LineBasicMaterial;
  deletingFrame: number | null;
  deathScale: number;
  prevDeathScale: number;
  deathOpacity: number;
  prevDeathOpacity: number;
  deathHandled: boolean;
}

interface BossEntity {
  id: number;
  kind: BossKind;
  name: string;
  team: TeamId;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  vx: number; // world units per 40ms tick
  vz: number;
  rotY: number;
  prevRotY: number;
  patrolCorner: number;
  movementSpeedPerTick: number;
  passiveRotation: number;
  radius: number;
  hp: number;
  maxHp: number;
  damagePerTick: number;
  minDamageMultiplier: number;
  maxDamageMultiplier: number;
  damageReduction: number;
  absorbtionFactor: number;
  pushFactor: number;
  scoreReward: number;
  reloadTicks: number;
  barrelShootPos: number[];
  autoTurretShootPos: number[];
  autoTurretAngles: number[];
  prevAutoTurretAngles: number[];
  autoTurretPassiveRot: number[];
  flashTicks: number;
  lastDamageTick: number;
  damagedThisTick: Set<number>;
  lastDamagerId: number | null;
  mesh: THREE.Group;
  fadeMaterials: THREE.Material[];
  deletingFrame: number | null;
  deathScale: number;
  prevDeathScale: number;
  deathOpacity: number;
  prevDeathOpacity: number;
  deathHandled: boolean;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 240;
const BEST_SCORE_STORAGE_KEY = 'diep3d_best_score_v1';
const SETTINGS_STORAGE_KEY = 'diep3d_settings_v1';

// Scratch math objects (zero GC in tick loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scaleVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

function lerpAngle(current: number, target: number, factor: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * factor;
}

function areHostile(a: TeamId, b: TeamId): boolean {
  if (a === 'none' || b === 'none') return true;
  return a !== b;
}

const BOT_NAMES = [
  'Cobra-X',
  'Iron',
  'Valkyrie',
  'Shadow',
  'Titan',
  'Phoenix',
  'Storm',
  'Frost',
  'Spectre',
  'Vanguard',
  'Raptor',
];

export class Diep3DEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onPhaseChange: (phase: GameStatePhase) => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;

  private rafId = 0;
  private timeoutId = 0;
  private disposed = false;
  private lastTickMs = performance.now();

  private phase: GameStatePhase = 'title';
  private mode: GameMode = 'ffa';
  private arenaHalf = 184;
  private outcome: 'none' | 'victory' | 'defeat' = 'none';
  private arenaState: 'open' | 'over' | 'closing' = 'open';
  private arenaCloseTicks = 0;
  private notifications: GameNotification[] = [];
  private nextNotificationId = 1;
  private playerName = 'Commander';
  private playerTeam: TeamId = 'none';
  private bestScore = 0;
  private pendingRespawnLevel = 1;

  private tickCount = 0;
  private simAccum = 0;
  private nextEntityId = 1;
  private player: TankActor | null = null;
  private bots: TankActor[] = [];
  private projectiles: ProjectileEntity[] = [];
  private shapes: ShapeEntity[] = [];
  private boss: BossEntity | null = null;
  private initialArenaHalf = 11150 * DIEP_TO_WORLD;
  private tagShrinkTicks = 15 * DIEP_TPS;
  private bossSpawnCooldownTicks = DIEP_BOSS_SPAWN_INTERVAL_TICKS;
  private lastBossKind: BossKind | null = null;
  private mazeBlocks: MazeBlock[] = [];
  private teamBases: TeamBaseZone[] = [];
  private dominatorSpawns: DominatorSpec[] = [];
  private dominatorRingMats: THREE.MeshBasicMaterial[] = [];
  private arenaGroup = new THREE.Group();
  private arenaFloorMesh: THREE.Mesh | null = null;
  private wallMeshes: THREE.Mesh[] = [];
  private floorMat: THREE.MeshStandardMaterial | null = null;
  private outerFloorMat: THREE.MeshStandardMaterial | null = null;

  // Particle InstancedMesh pool
  private particleMesh!: THREE.InstancedMesh;
  private particles: ParticleSlot[] = [];
  private particleCursor = 0;

  // Shared projectile geometries
  private bulletGeo = new THREE.SphereGeometry(1, 12, 10);
  private droneGeo = new THREE.ConeGeometry(0.95, 1.8, 3);
  private trapGeo = (() => {
    const pts = computeTrapStarPolygonPoints(1.15, 0.46);
    const shape = new THREE.Shape();
    shape.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      shape.lineTo(pts[i].x, pts[i].y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false });
    geo.translate(0, 0, -0.275);
    geo.rotateX(Math.PI / 2);
    geo.computeVertexNormals();
    return geo;
  })();
  private necroGeo = new THREE.BoxGeometry(1.4, 0.9, 1.4);
  private minionGeo = new THREE.CylinderGeometry(1, 1, 0.72, 20);
  private minionBarrelGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.15, 12);
  private skimmerSideGeo = new THREE.BoxGeometry(0.46, 0.46, 2.35);
  private rocketThrusterGeo = new THREE.ConeGeometry(0.62, 0.95, 12);
  private sharedGunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x999999,
    roughness: 0.3,
    metalness: 0.72,
  });

  // TPS Camera state
  private aimYaw = 0;
  private aimPitch = 0.34; // radians above horizontal
  private camPos = new THREE.Vector3(0, 8, -14);
  private camLook = new THREE.Vector3(0, 1.4, 10);
  private cameraTrauma = 0;
  private titleOrbitAngle = 0.35;
  private titleCameraTimer = 0;
  private titleShotIndex = 0;
  private titleCamPos = new THREE.Vector3(39, 33, 39);
  private titleCamLookAt = new THREE.Vector3(0, 0.5, 0);

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;
  private mouseFiring = false;
  private touchFiring = false;
  private aimJoyX = 0;
  private aimJoyY = 0;
  private aimJoyActive = false;
  private autoAim = false;
  private playerAutoAimTarget: { x: number; z: number } | null = null;
  private autoFire = false;
  private autoSpin = false;
  public godMode = false;
  private specialHeld = false;
  private shiftHeld = false;
  private rightMouseHeld = false;
  private touchSpecialHeld = false;
  private hitMarkerCb: (() => void) | null = null;
  private settings: DiepSettings = {
    showGrid: true,
    darkMode: false,
    rawValues: false,
    showMinimap: true,
    cameraDistance: 1.0,
    scaleProfile: 'unified',
    aimCameraMode: 'fixed',
    hullModel: DEFAULT_HULL_MODEL,
  };

  // HUD / stats tracking
  private kills = 0;
  private survivalSeconds = 0;
  private hudSyncAccum = 0;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onPhaseChange: (phase: GameStatePhase) => void,
    onHitMarker?: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;
    this.hitMarkerCb = onHitMarker ?? null;

    try {
      const saved = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
      if (saved) this.bestScore = Math.max(0, parseInt(saved, 10) || 0);
      const savedSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings) as Partial<DiepSettings>;
        const camDist =
          typeof parsed.cameraDistance === 'number' && Number.isFinite(parsed.cameraDistance)
            ? Math.max(0.5, Math.min(2.0, parsed.cameraDistance))
            : 1.0;
        const scaleProfile: ScaleProfile =
          parsed.scaleProfile === 'proportional' ? 'proportional' : 'unified';
        const aimCameraMode: AimCameraMode =
          parsed.aimCameraMode === 'sync' ? 'sync' : 'fixed';
        const hullModel: HullModelId = isValidHullModelId(parsed.hullModel)
          ? parsed.hullModel
          : DEFAULT_HULL_MODEL;
        this.settings = {
          showGrid: parsed.showGrid ?? true,
          darkMode: parsed.darkMode ?? false,
          rawValues: parsed.rawValues ?? false,
          showMinimap: parsed.showMinimap ?? true,
          cameraDistance: camDist,
          scaleProfile,
          aimCameraMode,
          hullModel,
        };
      }
    } catch {
      // Ignore storage failures
    }

    this.initThree();
    this.initParticlePool();
    this.buildArenaEnvironment('ffa');
    this.spawnInitialShowcaseWorld();
    this.bindEvents();

    // Pre-warm shaders on GPU devices
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.pushHudSnapshot();
    this.updateTitleShowcase(0);
    this.renderer.render(this.scene, this.camera);
    this.lastTickMs = performance.now();
    this.scheduleNextTick();
  }

  private detectSoftwareGl(): boolean {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private initThree(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);

    this.scene = new THREE.Scene();
    const skyHex = this.settings.darkMode ? 0x0e141f : 0xcbd7e6;
    this.scene.background = new THREE.Color(skyHex);
    this.scene.fog = new THREE.FogExp2(skyHex, 0.0068);

    const aspect = width / height;
    this.camera = new THREE.PerspectiveCamera(
      computeResponsiveFov(58, aspect),
      aspect,
      0.3,
      260
    );
    this.camera.position.set(0, 9, -15);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.className = 'touch-surface';
    canvas.setAttribute('data-testid', 'game-canvas');
    this.container.appendChild(canvas);

    // Procedural studio environment reflection on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool 3-point tactical lighting
    const hemi = new THREE.HemisphereLight(0xeef6ff, 0x6b7788, 0.85);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4df, 1.55);
    keyLight.position.set(42, 68, 34);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    const d = 72;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 180;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ac7ff, 0.45);
    rimLight.position.set(-40, 26, -45);
    this.scene.add(rimLight);

    this.scene.add(this.arenaGroup);
  }

  private initParticlePool(): void {
    const geo = new THREE.BoxGeometry(0.42, 0.42, 0.42);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color(0xffffff);
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      this.particleMesh.setMatrixAt(i, zeroMat);
      this.particleMesh.setColorAt(i, white);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
    this.scene.add(this.particleMesh);
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 8,
    scale = 1
  ): void {
    for (let i = 0; i < count; i++) {
      const slot = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const angle = Math.random() * Math.PI * 2;
      const up = 2 + Math.random() * speed * 0.7;
      const spd = (0.35 + Math.random() * 0.85) * speed;

      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = up;
      slot.vz = Math.sin(angle) * spd;
      slot.maxLife = 0.25 + Math.random() * 0.35;
      slot.life = slot.maxLife;
      slot.scale = (0.55 + Math.random() * 0.7) * scale;
      slot.color.setHex(colorHex);
    }
  }

  private buildArenaEnvironment(mode: GameMode, isTitle = false): void {
    while (this.arenaGroup.children.length > 0) {
      const child = this.arenaGroup.children[0];
      this.arenaGroup.remove(child);
      disposeOwnedObject3D(child);
    }
    this.wallMeshes = [];
    this.dominatorRingMats = [];

    this.arenaHalf = isTitle ? 30 : getArenaHalfForMode(mode);
    this.initialArenaHalf = this.arenaHalf;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const floorTex = createArenaFloorTexture(
      maxAniso,
      this.settings.showGrid,
      this.settings.darkMode
    );
    const tileRepeat = isTitle ? 12 : Math.max(8, Math.round(this.arenaHalf / 4.2));
    floorTex.repeat.set(tileRepeat, tileRepeat);

    // Playable arena floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: floorTex,
      roughness: 0.78,
      metalness: 0.05,
    });
    this.floorMat = floorMat;
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(this.arenaHalf * 2, this.arenaHalf * 2),
      floorMat
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.arenaFloorMesh = floor;
    this.arenaGroup.add(floor);

    // Glowing cyan boundary line marking small title arena perimeter
    if (isTitle) {
      const borderGeo = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(this.arenaHalf * 2, 0.35, this.arenaHalf * 2)
      );
      const borderLines = new THREE.LineSegments(
        borderGeo,
        new THREE.LineBasicMaterial({ color: 0x00b2e1, transparent: true, opacity: 0.75 })
      );
      borderLines.position.set(0, 0.18, 0);
      this.arenaGroup.add(borderLines);
    }

    // Seamless outer apron beyond playable bounds (open Diep.io border without solid walls or pylons)
    const outerFloorMat = new THREE.MeshStandardMaterial({
      color: this.settings.darkMode ? 0x111827 : 0xb7c3d3,
      roughness: 0.92,
      metalness: 0.02,
    });
    this.outerFloorMat = outerFloorMat;
    const outerSpan = (this.arenaHalf + (isTitle ? 250 : 400)) * 2;
    const outerFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(outerSpan, outerSpan),
      outerFloorMat
    );
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.05;
    this.arenaGroup.add(outerFloor);

    // Maze walls if mode === 'maze' (MazeGenerator.ts generates a fresh random layout per match)
    this.mazeBlocks =
      !isTitle && mode === 'maze'
        ? generateMazeWalls(this.arenaHalf, (Math.random() * 0xffffffff) >>> 0)
        : [];
    const mazeMat = new THREE.MeshStandardMaterial({
      color: COLORS.mazeWall,
      roughness: 0.68,
      metalness: 0.18,
    });
    const mazeTopMat = new THREE.MeshStandardMaterial({
      color: 0x5d6775,
      roughness: 0.5,
      metalness: 0.35,
    });
    for (const mb of this.mazeBlocks) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(mb.w, mb.h, mb.d), mazeMat);
      block.position.set(mb.x, mb.h * 0.5, mb.z);
      block.castShadow = true;
      block.receiveShadow = true;
      this.arenaGroup.add(block);
      this.wallMeshes.push(block);

      const trim = new THREE.Mesh(
        new THREE.BoxGeometry(mb.w + 0.35, 0.45, mb.d + 0.35),
        mazeTopMat
      );
      trim.position.set(mb.x, mb.h + 0.22, mb.z);
      this.arenaGroup.add(trim);
    }

    // Team protected base zones (2TDM, 4TDM, Domination with GitHub random corner placement)
    this.teamBases = !isTitle
      ? getTeamBases(
          mode,
          this.arenaHalf,
          mode === 'domination' ? rollDominationCornerFlip() : undefined
        )
      : [];
    for (const base of this.teamBases) {
      const pad = new THREE.Mesh(
        new THREE.PlaneGeometry(base.w, base.d),
        new THREE.MeshBasicMaterial({
          color: base.colorHex,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
        })
      );
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(base.x, 0.04, base.z);
      this.arenaGroup.add(pad);

      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(base.w, 0.2, base.d));
      const borderLines = new THREE.LineSegments(
        borderGeo,
        new THREE.LineBasicMaterial({ color: base.colorHex, transparent: true, opacity: 0.85 })
      );
      borderLines.position.set(base.x, 0.14, base.z);
      this.arenaGroup.add(borderLines);
    }

    // Dominator base pads (Domination.ts:32, 74-80: domBaseSize = baseSize / 2)
    this.dominatorSpawns = !isTitle && mode === 'domination' ? getDominatorSpawns(this.arenaHalf) : [];
    const domBaseSize = (this.arenaHalf / (3 + 1 / 3)) / 2;
    for (const ds of this.dominatorSpawns) {
      const domMat = new THREE.MeshBasicMaterial({
        color: TEAM_COLOR_MAP.neutral,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
      });
      this.dominatorRingMats.push(domMat);
      const domPad = new THREE.Mesh(
        new THREE.PlaneGeometry(domBaseSize, domBaseSize),
        domMat
      );
      domPad.rotation.x = -Math.PI / 2;
      domPad.position.set(ds.x, 0.04, ds.z);
      this.arenaGroup.add(domPad);
    }
  }

  private clearDynamicEntities(): void {
    if (this.player) {
      this.scene.remove(this.player.rig.root);
      disposeOwnedObject3D(this.player.rig.root);
      this.player = null;
    }
    for (const b of this.bots) {
      this.scene.remove(b.rig.root);
      disposeOwnedObject3D(b.rig.root);
    }
    this.bots = [];

    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
      for (const child of p.mesh.children) {
        const cm = (child as THREE.Mesh).material;
        if (cm && cm !== this.sharedGunmetalMat) (cm as THREE.Material).dispose();
      }
    }
    this.projectiles = [];

    for (const s of this.shapes) {
      this.scene.remove(s.mesh);
      s.clonedBodyMat?.dispose();
      s.clonedEdgeMat?.dispose();
    }
    this.shapes = [];

    if (this.boss) {
      this.scene.remove(this.boss.mesh);
      disposeOwnedObject3D(this.boss.mesh);
      this.boss = null;
    }
  }

  private spawnTitleShowcaseBot(
    x: number,
    z: number,
    colorHex: number,
    policy: TankActor['aiPolicy'],
    initialYaw?: number,
    excludeDefIds?: ReadonlySet<number>
  ): TankActor {
    const l45Pool = getTitleShowcaseTankPool(DIEP_TANK_DEFINITIONS);
    const preferredPool = excludeDefIds
      ? l45Pool.filter((d) => !excludeDefIds.has(d.id))
      : l45Pool;
    const pool = preferredPool.length > 0 ? preferredPool : l45Pool;
    const def = pool[Math.floor(Math.random() * pool.length)] ?? TANK_MAP[0];

    const bot = this.createTankActor(
      false,
      def.name,
      def,
      colorHex,
      x,
      z,
      policy,
      'none' // FFA mode ensures all 4 hostile to each other
    );
    bot.score = levelToScore(45);
    bot.level = 45;

    // Fully allocate 33 skill points for level 45 performance
    const budget = getAvailableSkillPoints(45, bot.stats);
    const priorityOrder = [1, 2, 3, 4, 0, 6, 5, 7];
    for (let p = 0; p < budget; p++) {
      for (const statIdx of priorityOrder) {
        if (bot.stats[statIdx] < (def.stats[statIdx]?.max ?? 7)) {
          bot.stats[statIdx]++;
          break;
        }
      }
    }
    this.syncTankLevelAndMetrics(bot);
    bot.hp = bot.maxHp;
    if (initialYaw !== undefined) {
      bot.hullYaw = initialYaw;
      bot.prevHullYaw = initialYaw;
      bot.turretYaw = initialYaw;
      bot.prevTurretYaw = initialYaw;
      bot.rig.hullGroup.rotation.y = initialYaw;
      bot.rig.turretPivot.rotation.y = initialYaw;
    }
    return bot;
  }

  private spawnInitialShowcaseWorld(): void {
    this.clearDynamicEntities();
    this.buildArenaEnvironment('ffa', true);

    const colors = [0x00b2e1, 0xf14e54, 0xbf7ff5, 0x00e16e];
    const spawnCoords = [
      { x: -11, z: -11 },
      { x: 11, z: -11 },
      { x: 11, z: 11 },
      { x: -11, z: 11 },
    ];
    const policies: TankActor['aiPolicy'][] = ['hunter', 'sniper', 'rammer', 'farmer'];
    const usedIds = new Set<number>();

    this.bots = [];
    this.player = null;

    for (let i = 0; i < 4; i++) {
      const color = colors[i % colors.length];
      const pos = spawnCoords[i];
      const bot = this.spawnTitleShowcaseBot(
        pos.x,
        pos.z,
        color,
        policies[i % policies.length],
        Math.atan2(-pos.x, -pos.z),
        usedIds
      );
      usedIds.add(bot.tankDef.id);
      this.bots.push(bot);
    }

    this.maintainShapes(20);
    this.titleCameraTimer = 0;
    this.titleShotIndex = 0;
    this.titleCamPos.set(39, 33, 39);
    this.titleCamLookAt.set(0, 0.5, 0);
  }

  public startGame(mode: GameMode, playerName: string): void {
    soundEngine.unlock();
    const startLevel =
      mode === this.mode
        ? resolvePlayAgainStartLevel(mode, this.arenaState, this.phase, this.pendingRespawnLevel)
        : 1;
    this.pendingRespawnLevel = 1;
    this.mode = mode;
    this.outcome = 'none';
    this.arenaState = 'open';
    this.arenaCloseTicks = 0;
    this.notifications = [];
    this.playerName = playerName.trim() || 'Commander';
    this.playerTeam = pickInitialPlayerTeam(mode);
    this.kills = 0;
    this.survivalSeconds = 0;
    this.tickCount = 0;
    this.simAccum = 0;
    this.tagShrinkTicks = 15 * DIEP_TPS;
    this.bossSpawnCooldownTicks = DIEP_BOSS_SPAWN_INTERVAL_TICKS;
    this.lastBossKind = null;
    this.godMode = false;
    this.keys.clear();
    this.joyX = 0;
    this.joyY = 0;
    this.aimJoyX = 0;
    this.aimJoyY = 0;
    this.aimJoyActive = false;
    this.mouseFiring = false;
    this.touchFiring = false;
    this.isMouseDragging = false;
    this.shiftHeld = false;
    this.rightMouseHeld = false;
    this.touchSpecialHeld = false;
    this.specialHeld = false;
    this.aimPitch = 0.34;
    this.cameraTrauma = 0;

    this.buildArenaEnvironment(mode);
    this.clearDynamicEntities();

    const startTank = TANK_MAP[0];
    const spawn = getSpawnPoint(
      mode,
      this.playerTeam,
      this.arenaHalf,
      this.mazeBlocks,
      true,
      Math.random,
      [],
      this.teamBases
    );
    this.aimYaw =
      Math.hypot(spawn.x, spawn.z) > 10 ? Math.atan2(-spawn.x, -spawn.z) : 0;

    this.player = this.createTankActor(
      true,
      this.playerName,
      startTank,
      TEAM_COLOR_MAP[this.playerTeam],
      spawn.x,
      spawn.z,
      'hunter',
      this.playerTeam
    );
    this.player.hullYaw = this.player.prevHullYaw = this.aimYaw;
    this.player.turretYaw = this.player.prevTurretYaw = this.aimYaw;
    this.player.hasSpawnShield = true;
    this.player.damageReduction = 0;
    this.player.spawnTick = this.tickCount;

    if (startLevel > 1) {
      // Client.ts:554 camera.setLevel(respawnLevel) on respawn after death in an open arena
      this.player.score = levelToScore(startLevel);
      this.syncTankLevelAndMetrics(this.player);
      this.player.hp = this.player.maxHp;
    }

    if (mode === 'domination') {
      this.spawnDominators();
    } else if (mode === 'mothership') {
      this.spawnMotherships();
    }

    this.maintainShapes(this.getTargetShapeCount());
    const botTarget =
      mode === 'sandbox' ? 0 : mode === 'tag' || mode === 'survival' ? 11 : 12;
    this.maintainBots(botTarget);

    // Position camera directly behind player looking downrange
    const fwdX = Math.sin(this.aimYaw);
    const fwdZ = Math.cos(this.aimYaw);
    this.camPos.set(spawn.x - fwdX * 11.5, 6.2, spawn.z - fwdZ * 11.5);
    this.camLook.set(spawn.x + fwdX * 12, 1.8, spawn.z + fwdZ * 12);

    this.setPhase('playing');
    this.pushHudSnapshot();
  }

  public sandboxLevelUp(): void {
    if (!this.player || this.phase !== 'playing' || !canUseSandboxCheats(this.mode)) return;
    // Client.ts:317-324 & Camera.ts:52 increments level by +1 up to maxPlayerLevel (45) with exact levelToScore
    this.player.score = computeSandboxLevelUpScore(this.player.level);
    this.syncTankLevelAndMetrics(this.player);
    soundEngine.playLevelUp();
    this.pushHudSnapshot();
  }

  public sandboxCycleTank(dir: 1 | -1 = -1): void {
    if (!this.player || this.phase !== 'playing' || !canUseSandboxCheats(this.mode)) return;
    // Client.ts:297-301 cycles backwards (-1) through TankDefinitions skipping null and devOnly
    const available = DIEP_TANK_DEFINITIONS.filter((t) => !t.flags.devOnly);
    const currIdx = available.findIndex((t) => t.id === this.player!.tankDef.id);
    const nextIdx = (currIdx + dir + available.length) % available.length;
    const nextDef = available[nextIdx];
    if (nextDef) {
      this.swapTankTurret(this.player, nextDef);
      soundEngine.playLevelUp();
      this.pushHudSnapshot();
    }
  }

  public sandboxSelectTank(targetTankId: number): void {
    if (!this.player || this.phase !== 'playing' || !canUseSandboxCheats(this.mode)) return;
    const def = TANK_MAP[targetTankId];
    if (!def || def.flags.devOnly) return;
    this.swapTankTurret(this.player, def);
    soundEngine.playLevelUp();
    this.pushHudSnapshot();
  }

  public sandboxToggleGodMode(): void {
    if (!this.player || this.phase !== 'playing' || !canUseSandboxCheats(this.mode)) return;
    // Client.ts:274 God Mode can only be toggled while the arena is open
    if (!canToggleGodMode(this.arenaState)) return;
    // TankBody.ts:250-263 setInvulnerability clears spawn flash and zeroes damageReduction & absorbtionFactor without healing
    this.godMode = !this.godMode;
    this.player.hasSpawnShield = false;
    const invulnPhys = resolveTankInvulnerabilityPhysics(this.player.tankDef, this.godMode);
    this.player.damageReduction = invulnPhys.damageReduction;
    this.player.absorbtionFactor = invulnPhys.absorbtionFactor;
    // Client.ts:279 God Mode toggle notification (5000ms, key: "godmode_toggle")
    this.pushNotification(`God mode: ${this.godMode ? 'ON' : 'OFF'}`, '#000000', 5000, 'godmode_toggle');
    soundEngine.playLevelUp();
    this.pushHudSnapshot();
  }

  public sandboxSuicide(): void {
    if (!this.player || this.phase !== 'playing' || !canUseSandboxCheats(this.mode)) return;
    // Client.ts:326-334 InputFlags.suicide destroys the player tank
    this.removeOwnedProjectiles(this.player.id, false);
    this.spawnParticles(this.player.x, 1.5, this.player.z, this.player.colorHex, 28, 14, 1.5);
    soundEngine.playExplosion(1.6);
    this.player.hp = 0;
    this.scene.remove(this.player.rig.root);
    if (Math.floor(this.player.score) > this.bestScore) {
      this.bestScore = Math.floor(this.player.score);
      try {
        localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
      } catch {
        // Ignore storage errors
      }
    }
    this.pendingRespawnLevel = computeRespawnLevel(this.player.level);
    this.outcome = 'defeat';
    this.setPhase('gameover');
    this.pushHudSnapshot();
  }

  private spawnDominators(): void {
    const domPool = [45, 46, 47]; // Destroyer, Gunner, Trapper (Dominator.DOMINATOR_CLASSES)
    for (let i = 0; i < this.dominatorSpawns.length; i++) {
      const ds = this.dominatorSpawns[i];
      const pickId = domPool[Math.floor(Math.random() * domPool.length)];
      const def = TANK_MAP[pickId] ?? TANK_MAP[45];
      const domName = ds.name || `${ds.prefix || ''}Dominator`;
      const dom = this.createTankActor(
        false,
        domName,
        def,
        TEAM_COLOR_MAP.neutral,
        ds.x,
        ds.z,
        'sniper',
        'neutral',
        true,
        i
      );
      dom.score = 0;
      this.syncTankLevelAndMetrics(dom);
      dom.maxHp = DOMINATOR_MAX_HEALTH;
      dom.hp = DOMINATOR_MAX_HEALTH;
      dom.radius = DOMINATOR_RADIUS;
      dom.absorbtionFactor = 0;
      dom.hasSpawnShield = false;
      dom.damageReduction = 1.0;
      dom.rig.root.scale.setScalar(DOMINATOR_RADIUS / 1.45);
      this.bots.push(dom);
    }
  }

  private spawnMotherships(): void {
    const def = TANK_MAP[27]; // Tank.Mothership (16 drone barrels, 32 drone cap)
    if (!def) return;
    // Gamemodes/Mothership.ts:57-70 spawns motherships at opposite random angle at arenaSize * 0.8
    const randAngle = Math.random() * Math.PI * 2;
    const spawnDist = this.arenaHalf * 0.8;
    const configs: { team: TeamId; name: string; x: number; z: number }[] = [
      {
        team: 'blue',
        name: 'Mothership',
        x: Math.cos(randAngle) * spawnDist,
        z: Math.sin(randAngle) * spawnDist,
      },
      {
        team: 'red',
        name: 'Mothership',
        x: Math.cos(randAngle + Math.PI) * spawnDist,
        z: Math.sin(randAngle + Math.PI) * spawnDist,
      },
    ];
    for (const cfg of configs) {
      const ms = this.createTankActor(
        false,
        cfg.name,
        def,
        TEAM_COLOR_MAP[cfg.team],
        cfg.x,
        cfg.z,
        'hunter',
        cfg.team,
        false,
        -1,
        true
      );
      ms.stats = [...MOTHERSHIP_STATS];
      ms.score = 0;
      this.syncTankLevelAndMetrics(ms);
      ms.maxHp = MOTHERSHIP_MAX_HEALTH;
      ms.hp = MOTHERSHIP_MAX_HEALTH;
      ms.hasSpawnShield = true;
      ms.damageReduction = 0;
      this.bots.push(ms);
    }
  }

  public setPhase(next: GameStatePhase): void {
    this.phase = next;
    document.body.dataset.state = next;
    if (next !== 'playing') {
      this.keys.clear();
      this.joyX = 0;
      this.joyY = 0;
      this.aimJoyX = 0;
      this.aimJoyY = 0;
      this.aimJoyActive = false;
      this.mouseFiring = false;
      this.touchFiring = false;
      this.isMouseDragging = false;
      this.shiftHeld = false;
      this.rightMouseHeld = false;
      this.touchSpecialHeld = false;
      this.specialHeld = false;
      this.syncPlayerSpecialFromLiveInput();
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
    this.onPhaseChange(next);
    this.pushHudSnapshot();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.setPhase('paused');
    } else if (this.phase === 'paused') {
      this.setPhase('playing');
    }
  }

  public returnToTitle(): void {
    this.pendingRespawnLevel = 1;
    this.spawnInitialShowcaseWorld();
    this.setPhase('title');
  }

  public toggleAutoAim(): void {
    this.autoAim = !this.autoAim;
    this.pushHudSnapshot();
  }

  public toggleAutoFire(): void {
    this.autoFire = !this.autoFire;
    this.pushHudSnapshot();
  }

  public toggleAutoSpin(): void {
    this.autoSpin = !this.autoSpin;
    this.pushHudSnapshot();
  }

  public updateSettings(partial: Partial<DiepSettings>): void {
    const prevScale = this.settings.scaleProfile;
    const prevHull = this.settings.hullModel;
    const nextCam =
      typeof partial.cameraDistance === 'number' && Number.isFinite(partial.cameraDistance)
        ? Math.max(0.5, Math.min(2.0, partial.cameraDistance))
        : this.settings.cameraDistance;
    const nextScale: ScaleProfile =
      partial.scaleProfile === 'proportional'
        ? 'proportional'
        : partial.scaleProfile === 'unified'
          ? 'unified'
          : this.settings.scaleProfile;
    const nextAimCam: AimCameraMode =
      partial.aimCameraMode === 'sync' || partial.aimCameraMode === 'fixed'
        ? partial.aimCameraMode
        : this.settings.aimCameraMode;
    const nextHull: HullModelId = isValidHullModelId(partial.hullModel)
      ? partial.hullModel
      : this.settings.hullModel;
    this.settings = {
      ...this.settings,
      ...partial,
      cameraDistance: nextCam,
      scaleProfile: nextScale,
      aimCameraMode: nextAimCam,
      hullModel: nextHull,
    };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }

    const skyHex = this.settings.darkMode ? 0x0e141f : 0xcbd7e6;
    if (this.scene) {
      this.scene.background = new THREE.Color(skyHex);
      this.scene.fog = new THREE.FogExp2(skyHex, 0.0068);
    }
    if (this.outerFloorMat) {
      this.outerFloorMat.color.setHex(this.settings.darkMode ? 0x111827 : 0xb7c3d3);
    }
    if (this.floorMat && this.renderer) {
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const tex = createArenaFloorTexture(
        maxAniso,
        this.settings.showGrid,
        this.settings.darkMode
      );
      const tileRepeat = Math.max(8, Math.round(this.arenaHalf / 4.2));
      tex.repeat.set(tileRepeat, tileRepeat);
      this.floorMat.map = tex;
      this.floorMat.needsUpdate = true;
    }

    if (nextScale !== prevScale || nextHull !== prevHull) {
      if (this.player) {
        this.player.hullModel = nextHull;
        this.rebuildTankVisualRig(this.player);
      }
      for (const bot of this.bots) {
        if (this.phase === 'title') {
          bot.hullModel = nextHull;
        }
        if (nextScale !== prevScale || this.phase === 'title') {
          this.rebuildTankVisualRig(bot);
        }
      }
      if (this.phase === 'title' && this.renderer && this.scene && this.camera) {
        this.renderer.render(this.scene, this.camera);
      }
    }

    this.pushHudSnapshot();
  }

  private rebuildTankVisualRig(actor: TankActor): void {
    const oldRoot = actor.rig.root;
    const pos = oldRoot.position.clone();
    const scale = oldRoot.scale.clone();
    const wasVisible = oldRoot.visible;
    this.scene.remove(oldRoot);
    disposeOwnedObject3D(oldRoot);

    const newRig = buildTankVisualRig(
      actor.tankDef,
      actor.colorHex,
      undefined,
      this.settings.scaleProfile === 'unified',
      actor.hullModel
    );
    newRig.root.position.copy(pos);
    newRig.root.scale.copy(scale);
    newRig.root.visible = wasVisible;
    newRig.hullGroup.rotation.y = actor.hullYaw;
    newRig.turretPivot.rotation.y = actor.turretYaw;
    this.scene.add(newRig.root);
    actor.rig = newRig;
  }

  public setTouchJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public setTouchFiring(firing: boolean): void {
    soundEngine.unlock();
    this.touchFiring = firing;
  }

  public setTouchAimJoystick(x: number, y: number, active: boolean): void {
    soundEngine.unlock();
    this.aimJoyActive = active;
    this.aimJoyX = Math.max(-1, Math.min(1, x));
    this.aimJoyY = Math.max(-1, Math.min(1, y));
    this.touchFiring = active;
  }

  public triggerTouchAimDelta(dx: number, dy: number): void {
    const sensitivityX = 0.0056;
    const sensitivityY = 0.0068;
    this.aimYaw -= dx * sensitivityX;
    this.aimPitch = Math.max(0.05, Math.min(1.22, this.aimPitch + dy * sensitivityY));
  }

  private syncPlayerSpecialFromLiveInput(): void {
    this.specialHeld =
      this.phase === 'playing' &&
      (this.shiftHeld || this.rightMouseHeld || this.touchSpecialHeld);
    const p = this.player;
    if (!p) return;
    if (this.specialHeld) {
      if (p.tankDef.flags.zoomAbility) {
        // TankBody.ts:368-375 Predator zoom shifts camera by 1500 diep units while right-click/Shift is held
        if (!p.zoomActive) {
          const zoomDist = PREDATOR_ZOOM_OFFSET_DIEP * DIEP_TO_WORLD;
          p.zoomOffsetX = Math.sin(this.aimYaw) * zoomDist;
          p.zoomOffsetZ = Math.cos(this.aimYaw) * zoomDist;
          p.zoomActive = true;
        }
        p.repelActive = false;
      } else {
        p.zoomActive = false;
        p.zoomOffsetX = 0;
        p.zoomOffsetZ = 0;
        p.repelActive = true;
      }
    } else {
      p.zoomActive = false;
      p.zoomOffsetX = 0;
      p.zoomOffsetZ = 0;
      p.repelActive = false;
    }
  }

  public triggerSpecial(held: boolean): void {
    if (held) soundEngine.unlock();
    this.touchSpecialHeld = held && this.phase === 'playing';
    this.syncPlayerSpecialFromLiveInput();
  }

  public upgradeStat(statIdx: number): void {
    if (!this.player || this.phase !== 'playing') return;
    if (
      canAllocateStat(
        this.player.tankDef,
        this.player.level,
        this.player.stats,
        statIdx
      )
    ) {
      this.player.stats[statIdx] += 1;
      this.syncTankLevelAndMetrics(this.player);
      soundEngine.playHit(false);
      this.pushHudSnapshot();
    }
  }

  public upgradeTank(targetTankId: number): void {
    if (!this.player || this.phase !== 'playing') return;
    const def = TANK_MAP[targetTankId];
    if (!def || def.flags.devOnly) return;
    if (!this.player.tankDef.upgrades.includes(targetTankId)) return;
    if (this.player.level < def.levelRequirement) return;

    this.swapTankTurret(this.player, def);
    this.spawnParticles(this.player.x, 1.4, this.player.z, COLORS.playerBody, 16, 10, 1.2);
    soundEngine.playLevelUp();
    this.pushHudSnapshot();
  }

  private swapTankTurret(actor: TankActor, newDef: DiepTankDef): void {
    const oldRoot = actor.rig.root;
    const pos = oldRoot.position.clone();
    const wasVisible = oldRoot.visible;
    this.scene.remove(oldRoot);
    disposeOwnedObject3D(oldRoot);

    const newRig = buildTankVisualRig(
      newDef,
      actor.colorHex,
      undefined,
      this.settings.scaleProfile === 'unified',
      actor.hullModel
    );
    newRig.root.position.copy(pos);
    newRig.root.visible = wasVisible;
    newRig.hullGroup.rotation.y = actor.hullYaw;
    newRig.turretPivot.rotation.y = actor.turretYaw;
    this.scene.add(newRig.root);

    actor.tankDef = newDef;
    actor.rig = newRig;
    // TankBody.ts:122 + Drone.ts:121,140 switching tank class deletes old barrels, animating owned drones/swarms/minions out over 5 ticks
    for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
      const pr = this.projectiles[pi];
      if (
        pr.ownerId === actor.id &&
        (pr.kind === 'drone' || pr.kind === 'necrodrone' || pr.kind === 'swarm' || pr.kind === 'minion')
      ) {
        this.beginProjectileDeletion(pr);
      }
    }
    // TankBody.ts:141-147 clamp stat levels to new tank's stat maxes (refunds bullet points on Smasher branch)
    for (let i = 0; i < actor.stats.length; i++) {
      const cap = newDef.stats[i]?.max ?? 7;
      if (actor.stats[i] > cap) {
        actor.stats[i] = cap;
      }
    }
    const metrics = computeTankMetrics(newDef, actor.stats, actor.level);
    // Barrel.ts:29 ShootCycle starts at pos = reloadTime
    actor.barrelShootPos = newDef.barrels.map((b) => metrics.reloadTicks * b.reload);
    actor.autoTurretShootPos = newRig.autoTurretPivots.map(() => metrics.reloadTicks);
    actor.visibility = 1;
    if (actor.isPlayer) {
      this.syncPlayerSpecialFromLiveInput();
    } else {
      actor.zoomActive = false;
      actor.zoomOffsetX = 0;
      actor.zoomOffsetZ = 0;
      actor.repelActive = false;
    }
    this.syncTankLevelAndMetrics(actor);
    // TankBody.ts:189 send tank.upgradeMessage (10000ms) when upgrading to tanks like Overseer/Predator
    if (actor.isPlayer && newDef.upgradeMessage && this.phase === 'playing') {
      this.pushNotification(newDef.upgradeMessage, '#000000', 10000);
    }
  }

  private createTankActor(
    isPlayer: boolean,
    name: string,
    tankDef: DiepTankDef,
    colorHex: number,
    x: number,
    z: number,
    aiPolicy: TankActor['aiPolicy'],
    team: TeamId = 'none',
    isDominator = false,
    dominatorIndex = -1,
    isMothership = false
  ): TankActor {
    const entityId = this.nextEntityId++;
    const hullModel =
      isPlayer || this.phase === 'title'
        ? this.settings.hullModel
        : pickBotHullModel(entityId);
    const rig = buildTankVisualRig(
      tankDef,
      colorHex,
      undefined,
      this.settings.scaleProfile === 'unified',
      hullModel
    );
    rig.root.position.set(x, 0, z);
    this.scene.add(rig.root);

    const metrics = computeTankMetrics(tankDef, [0, 0, 0, 0, 0, 0, 0, 0], 1);

    const actor: TankActor = {
      id: entityId,
      isPlayer,
      isDominator,
      dominatorIndex,
      isMothership,
      team,
      name,
      tankDef,
      hullModel,
      colorHex,
      x,
      z,
      prevX: x,
      prevZ: z,
      vx: 0,
      vz: 0,
      hullYaw: 0,
      prevHullYaw: 0,
      turretYaw: 0,
      prevTurretYaw: 0,
      hp: tankDef.maxHealth,
      maxHp: tankDef.maxHealth,
      score: 0,
      level: 1,
      stats: [0, 0, 0, 0, 0, 0, 0, 0],
      reloadTicksCache: metrics.reloadTicks,
      lastDamageTick: -1,
      spawnTick: this.tickCount,
      hasSpawnShield: false,
      damageReduction: 1.0,
      absorbtionFactor: metrics.absorbtionFactor,
      pushFactor: DIEP_TANK_PUSH_FACTOR,
      damagePerTick: metrics.bodyDamagePerTick,
      radius: metrics.radius,
      barrelShootPos: tankDef.barrels.map((b) => metrics.reloadTicks * b.reload),
      autoTurretShootPos: rig.autoTurretPivots.map(() => metrics.reloadTicks),
      moveInputX: 0,
      moveInputZ: 0,
      isFiringThisTick: false,
      visibility: 1,
      flashTicks: 0,
      rig,
      aiPolicy,
      aiTimerTicks: Math.round((0.4 + Math.random() * 1.2) * DIEP_TPS),
      aiTargetX: x,
      aiTargetZ: z,
      autoTurretAngle: 0,
      passiveRotation: Math.random() < 0.5 ? PASSIVE_ROTATION_PER_TICK : -PASSIVE_ROTATION_PER_TICK,
      zoomActive: false,
      zoomOffsetX: 0,
      zoomOffsetZ: 0,
      repelActive: false,
      damagedThisTick: new Set(),
      lastDamagerId: null,
      deletingFrame: null,
      deathScale: 1,
      prevDeathScale: 1,
      deathOpacity: 1,
      prevDeathOpacity: 1,
      deathHandled: false,
    };

    this.syncTankLevelAndMetrics(actor);
    actor.hp = actor.maxHp;
    return actor;
  }

  private syncTankLevelAndMetrics(actor: TankActor): void {
    const prevLevel = actor.level;
    const prog = getLevelProgress(actor.score);
    actor.level = actor.isMothership
      ? MOTHERSHIP_LEVEL
      : actor.isDominator
        ? DOMINATOR_LEVEL
        : prog.level;
    const metrics = computeTankMetrics(actor.tankDef, actor.stats, actor.level);
    actor.radius = actor.isDominator
      ? DOMINATOR_RADIUS
      : actor.isArenaCloser
        ? ARENA_CLOSER_RADIUS
        : metrics.radius;
    actor.damagePerTick = actor.isDominator
      ? computeTankTickDamage(actor.tankDef, actor.stats, true)
      : actor.isArenaCloser
        ? ARENA_CLOSER_DAMAGE_PER_TICK
        : metrics.bodyDamagePerTick;
    actor.absorbtionFactor =
      actor.isDominator || actor.isArenaCloser || (actor.isPlayer && this.godMode)
        ? 0
        : metrics.absorbtionFactor;

    // Rescale active barrel/auto-turret cycle positions proportionally when Reload changes (Barrel.ts:193-197)
    if (
      actor.reloadTicksCache > 0 &&
      Math.abs(metrics.reloadTicks - actor.reloadTicksCache) > 1e-4
    ) {
      const ratio = metrics.reloadTicks / actor.reloadTicksCache;
      for (let i = 0; i < actor.barrelShootPos.length; i++) {
        actor.barrelShootPos[i] *= ratio;
      }
      for (let i = 0; i < actor.autoTurretShootPos.length; i++) {
        actor.autoTurretShootPos[i] *= ratio;
      }
    }
    actor.reloadTicksCache = metrics.reloadTicks;

    // Exact GitHub TankBody.ts:239-241 proportional Max Health scaling
    const prevMax = actor.maxHp;
    actor.maxHp = actor.isDominator
      ? DOMINATOR_MAX_HEALTH
      : actor.isMothership
        ? MOTHERSHIP_MAX_HEALTH
        : actor.isArenaCloser
          ? ARENA_CLOSER_MAX_HEALTH
          : metrics.maxHealth;
    actor.hp = scaleHealthOnMaxChange(actor.hp, prevMax, actor.maxHp);

    const visualScale = actor.isDominator
      ? DOMINATOR_RADIUS / 1.45
      : actor.isArenaCloser
        ? ARENA_CLOSER_RADIUS / 1.45
        : actor.radius / 1.45;
    actor.rig.root.scale.setScalar(visualScale);

    if (actor.isPlayer && actor.level > prevLevel && this.phase === 'playing') {
      soundEngine.playLevelUp();
      this.spawnParticles(actor.x, 1.5, actor.z, COLORS.shiny, 12, 8, 0.9);
    }

    if (
      !actor.isPlayer &&
      !actor.isDominator &&
      !actor.isMothership &&
      !actor.isArenaCloser &&
      actor.level > prevLevel
    ) {
      this.maybeUpgradeBot(actor);
    }
  }

  private maybeUpgradeBot(bot: TankActor): void {
    // Spend newly gained stat points according to bot policy
    let available = getAvailableSkillPoints(bot.level, bot.stats);
    const statOrder =
      bot.aiPolicy === 'rammer'
        ? [5, 6, 7, 0]
        : bot.aiPolicy === 'sniper'
          ? [4, 2, 3, 1, 0, 6]
          : [1, 2, 3, 4, 0, 6];
    let guard = 0;
    while (available > 0 && guard < 40) {
      const idx = statOrder[guard % statOrder.length];
      guard++;
      const maxStat = bot.tankDef.stats[idx]?.max ?? 7;
      if (bot.stats[idx] < maxStat) {
        bot.stats[idx]++;
        available--;
      }
    }

    // Organically upgrade bot class along valid Diep upgrade tree at Lv15 / Lv30 / Lv45
    const upg = getAvailableUpgrades(bot.tankDef.id, bot.level, this.mode);
    if (upg.length > 0 && (bot.level >= 45 || bot.tankDef.levelRequirement < (bot.level >= 30 ? 30 : 15))) {
      const pick = upg[Math.floor(Math.random() * upg.length)];
      if (pick && pick.id !== bot.tankDef.id) {
        this.swapTankTurret(bot, pick);
      }
    }
  }

  private getTargetShapeCount(): number {
    return getTargetShapeCountForMode(this.mode, this.arenaHalf);
  }

  private maintainShapes(targetCount: number): void {
    const scoreMult = getShapeScoreMultiplier(this.mode);
    const fullSpan = this.arenaHalf * 2;
    const minClear = 1000 * DIEP_TO_WORLD; // Arena.ts:145-151: 1000 Diep units from tanks/bosses
    const minClearSq = minClear * minClear;
    const avoidList: { x: number; z: number }[] = [];
    if (this.player && this.player.hp > 0) avoidList.push(this.player);
    for (let i = 0; i < this.bots.length; i++) {
      if (this.bots[i].hp > 0) avoidList.push(this.bots[i]);
    }
    if (this.boss && this.boss.hp > 0) avoidList.push(this.boss);

    while (this.shapes.length < targetCount) {
      let x = Math.random() * fullSpan - this.arenaHalf;
      let z = Math.random() * fullSpan - this.arenaHalf;

      // Exact Native/Arena.ts:131-164 findSpawnLocation (20 attempts, clear of maze walls & 1000u from tanks/bosses)
      for (let attempt = 0; attempt < 20; attempt++) {
        let blocked = false;
        for (let m = 0; m < this.mazeBlocks.length; m++) {
          const mb = this.mazeBlocks[m];
          if (Math.abs(x - mb.x) <= mb.w * 0.5 + 1.6 && Math.abs(z - mb.z) <= mb.d * 0.5 + 1.6) {
            blocked = true;
            break;
          }
        }
        if (!blocked) {
          for (let a = 0; a < avoidList.length; a++) {
            const dx = avoidList[a].x - x;
            const dz = avoidList[a].z - z;
            if (dx * dx + dz * dz < minClearSq) {
              blocked = true;
              break;
            }
          }
        }
        if (!blocked) break;
        x = Math.random() * fullSpan - this.arenaHalf;
        z = Math.random() * fullSpan - this.arenaHalf;
      }

      const spec = rollShapeSpec(x, z, this.arenaHalf);

      const clamped = clampCircleAgainstBlocks(
        x,
        z,
        spec.radius,
        spec.kind === 'crasher' ? [] : this.mazeBlocks,
        this.arenaHalf
      );
      x = clamped.x;
      z = clamped.z;

      const mesh = buildShapeMesh(spec.kind, spec.isShiny);
      if (spec.isLargeCrasher) {
        mesh.scale.setScalar(55 / 35);
      }
      mesh.position.set(x, 0, z);
      this.scene.add(mesh);

      const phys = getShapePhysicsData(spec.kind, Boolean(spec.isLargeCrasher));
      const rotY = Math.random() * Math.PI * 2;
      const orbitAngle = Math.random() * Math.PI * 2;

      this.shapes.push({
        id: this.nextEntityId++,
        kind: spec.kind,
        isShiny: spec.isShiny,
        isLargeCrasher: Boolean(spec.isLargeCrasher),
        team: 'neutral',
        x,
        z,
        prevX: x,
        prevZ: z,
        vx: 0,
        vz: 0,
        rotY,
        prevRotY: rotY,
        rotRate: (Math.random() < 0.5 ? -1 : 1) * phys.baseRotation,
        orbitAngle,
        orbitRate: (Math.random() < 0.5 ? -1 : 1) * phys.baseOrbit,
        shapeVelocityPerTick: phys.baseVelocityPerTick,
        targettingSpeedPerTick: phys.targettingSpeedPerTick,
        isTurning: 0,
        targetTurningAngle: 0,
        doIdleRotate: true,
        radius: spec.radius,
        hp: spec.hp,
        maxHp: spec.hp,
        damagePerTick: computeShapeTickDamage(spec.kind),
        minDamageMultiplier: 1.0,
        maxDamageMultiplier: 4.0,
        damageReduction: 1.0,
        absorbtionFactor: phys.absorbtionFactor,
        pushFactor: phys.pushFactor,
        scoreReward: Math.round(spec.baseReward * scoreMult),
        flashTicks: 0,
        lastDamageTick: -1,
        aiTimerTicks: Math.floor(Math.random() * DIEP_TPS),
        aiTargetId: null,
        damagedThisTick: new Set(),
        lastDamagerId: null,
        mesh,
        bodyMesh: mesh.getObjectByName('body') as THREE.Mesh,
        deletingFrame: null,
        deathScale: 1,
        prevDeathScale: 1,
        deathOpacity: 1,
        prevDeathOpacity: 1,
        deathHandled: false,
      });
    }
  }

  private maintainBots(targetCount: number): void {
    const policies: TankActor['aiPolicy'][] = ['farmer', 'hunter', 'sniper', 'rammer'];
    const teams = getTeamsForMode(this.mode);
    const nonDomBots = () =>
      this.bots.filter(
        (b) =>
          !b.isDominator &&
          !b.isMothership &&
          !b.isArenaCloser &&
          b.hp > 0 &&
          b.deletingFrame === null
      );

    while (nonDomBots().length < targetCount) {
      // Pick balanced team in team modes
      let botTeam: TeamId = 'none';
      if (isTeamMode(this.mode)) {
        const counts = new Map<TeamId, number>();
        for (const t of teams) counts.set(t, 0);
        if (this.player && counts.has(this.player.team)) {
          counts.set(this.player.team, (counts.get(this.player.team) ?? 0) + 1);
        }
        for (const b of nonDomBots()) {
          if (counts.has(b.team)) counts.set(b.team, (counts.get(b.team) ?? 0) + 1);
        }
        let bestTeam = teams[0];
        let bestCount = Infinity;
        for (const t of teams) {
          const c = counts.get(t) ?? 0;
          if (c < bestCount) {
            bestCount = c;
            bestTeam = t;
          }
        }
        botTeam = bestTeam;
      }

      const avoidList: { x: number; z: number }[] = [];
      if (this.player) avoidList.push(this.player);
      for (const b of this.bots) avoidList.push(b);
      if (this.boss) avoidList.push(this.boss);
      const spawn = getSpawnPoint(
        this.mode,
        botTeam,
        this.arenaHalf,
        this.mazeBlocks,
        false,
        Math.random,
        avoidList,
        this.teamBases
      );
      const policy = policies[Math.floor(Math.random() * policies.length)];
      const playerLv = this.player?.level ?? 1;
      const botTargetLv = Math.max(
        1,
        Math.min(45, Math.round(playerLv * (0.65 + Math.random() * 0.45)))
      );

      // Pick an eligible Diep tank whose exact TankDefinitions.json levelRequirement <= botTargetLv
      let tankId = 0;
      const candidatePool =
        botTargetLv >= 30
          ? policy === 'rammer'
            ? [9, 23, 36, 38, 51]
            : policy === 'sniper'
              ? [6, 15, 21, 22, 28, 31, 40]
              : policy === 'hunter'
                ? [2, 10, 14, 24, 39, 42, 54, 55]
                : [4, 5, 11, 12, 35, 44, 52]
          : botTargetLv >= 15
            ? policy === 'rammer'
              ? [8, 9, 36]
              : [1, 6, 7, 8, 41]
            : [0];
      const eligiblePool = filterEligibleTankIdsForLevel(candidatePool, botTargetLv, TANK_MAP);
      if (eligiblePool.length > 0) {
        tankId = eligiblePool[Math.floor(Math.random() * eligiblePool.length)];
      }

      const def = TANK_MAP[tankId] ?? TANK_MAP[0];
      const color = botTeam !== 'none' ? TEAM_COLOR_MAP[botTeam] : COLORS.enemyRed;
      const name = BOT_NAMES[Math.floor(Math.random() * BOT_NAMES.length)];

      const bot = this.createTankActor(
        false,
        name,
        def,
        color,
        spawn.x,
        spawn.z,
        policy,
        botTeam
      );
      bot.score = levelToScore(botTargetLv);
      // Camera.ts:222-227 exact available skill points for botTargetLv (0 at Lv1, 33 at Lv45)
      const budget = getAvailableSkillPoints(botTargetLv, bot.stats);
      const priorityOrder =
        policy === 'rammer' ? [0, 5, 6, 7] : [1, 2, 3, 4, 0, 6, 5, 7];
      for (let i = 0; i < budget; i++) {
        let allocated = false;
        for (let tries = 0; tries < priorityOrder.length; tries++) {
          const statPick = priorityOrder[(i + tries) % priorityOrder.length];
          if (bot.stats[statPick] < (def.stats[statPick]?.max ?? 7)) {
            bot.stats[statPick]++;
            allocated = true;
            break;
          }
        }
        if (!allocated) break;
      }
      this.syncTankLevelAndMetrics(bot);
      bot.hp = bot.maxHp;
      this.bots.push(bot);
    }
  }

  private spawnBoss(): void {
    if (this.boss) return;
    const kinds: BossKind[] = [
      'guardian',
      'summoner',
      'fallenBooster',
      'fallenOverlord',
      'defender',
    ];
    const pool = this.lastBossKind ? kinds.filter((k) => k !== this.lastBossKind) : kinds;
    const kind = pool[Math.floor(Math.random() * pool.length)];
    this.lastBossKind = kind;
    this.bossSpawnCooldownTicks = DIEP_BOSS_SPAWN_INTERVAL_TICKS;
    const spec = getBossSpec(kind, this.mode);

    // BossManager.ts:37-40 spawns inside inner half of arena (width = arena.width / 2), clear of tanks within 1000 diep units
    const spawnHalf = this.arenaHalf * 0.5;
    const minTankClear = 1000 * DIEP_TO_WORLD;
    const activeTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));
    let clamped = clampCircleAgainstBlocks(
      (Math.random() * 2 - 1) * spawnHalf,
      (Math.random() * 2 - 1) * spawnHalf,
      4.0,
      this.mazeBlocks,
      this.arenaHalf
    );
    for (let attempt = 0; attempt < 20; attempt++) {
      const candPos = clampCircleAgainstBlocks(
        (Math.random() * 2 - 1) * spawnHalf,
        (Math.random() * 2 - 1) * spawnHalf,
        4.0,
        this.mazeBlocks,
        this.arenaHalf
      );
      const tooClose = activeTanks.some((t) => Math.hypot(t.x - candPos.x, t.z - candPos.z) < minTankClear);
      if (!tooClose) {
        clamped = candPos;
        break;
      }
    }

    const mesh = buildBossMesh(kind);
    mesh.position.set(clamped.x, 0, clamped.z);
    this.scene.add(mesh);

    const bossRadius =
      kind === 'guardian'
        ? 135 * Math.SQRT1_2 * DIEP_TO_WORLD
        : kind === 'defender' || kind === 'summoner'
          ? 150 * Math.SQRT1_2 * DIEP_TO_WORLD
          : 50 * Math.pow(1.01, 74) * DIEP_TO_WORLD;
    const moveDiep =
      kind === 'fallenBooster' ? 1.0 : kind === 'defender' ? 0.2 : 0.5;
    const bossReloadTicks = BOSS_RELOAD_TICKS;

    const bossFadeMats = new Set<THREE.Material>();
    mesh.traverse((obj) => {
      const m = (obj as THREE.Mesh).material;
      if (m && !Array.isArray(m)) bossFadeMats.add(m);
    });

    this.boss = {
      id: this.nextEntityId++,
      kind,
      name: spec.name,
      team:
        kind === 'guardian' || kind === 'defender' || kind === 'summoner'
          ? 'neutral'
          : 'none',
      x: clamped.x,
      z: clamped.z,
      prevX: clamped.x,
      prevZ: clamped.z,
      vx: 0,
      vz: 0,
      rotY: 0,
      prevRotY: 0,
      patrolCorner: getInitialBossPatrolCorner(clamped.x, clamped.z),
      movementSpeedPerTick: moveDiep * DIEP_TO_WORLD,
      passiveRotation:
        (Math.random() < 0.5 ? 1 : -1) *
        PASSIVE_ROTATION_PER_TICK *
        (kind === 'defender' ? 2 : 1),
      radius: bossRadius,
      hp: spec.maxHp,
      maxHp: spec.maxHp,
      damagePerTick: 10,
      minDamageMultiplier: 1.0,
      maxDamageMultiplier: 4.0,
      damageReduction: 1.0,
      absorbtionFactor: DIEP_BOSS_ABSORBTION_FACTOR,
      pushFactor: DIEP_BOSS_PUSH_FACTOR,
      scoreReward: spec.scoreReward,
      reloadTicks: bossReloadTicks,
      barrelShootPos:
        kind === 'defender'
          ? [bossReloadTicks * 5, bossReloadTicks * 5, bossReloadTicks * 5]
          : kind === 'fallenBooster'
            ? (TANK_MAP[23]?.barrels ?? []).map((b) => bossReloadTicks * b.reload)
            : kind === 'guardian'
              ? [bossReloadTicks * 0.36]
              : [0, 1, 2, 3].map(() => bossReloadTicks * 0.36),
      autoTurretShootPos: [bossReloadTicks, bossReloadTicks, bossReloadTicks],
      autoTurretAngles: [0, 0, 0],
      prevAutoTurretAngles: [0, 0, 0],
      autoTurretPassiveRot: [0, 1, 2].map(() =>
        Math.random() < 0.5 ? PASSIVE_ROTATION_PER_TICK : -PASSIVE_ROTATION_PER_TICK
      ),
      flashTicks: 0,
      lastDamageTick: -1,
      damagedThisTick: new Set(),
      lastDamagerId: null,
      mesh,
      fadeMaterials: Array.from(bossFadeMats),
      deletingFrame: null,
      deathScale: 1,
      prevDeathScale: 1,
      deathOpacity: 1,
      prevDeathOpacity: 1,
      deathHandled: false,
    };

    soundEngine.playLevelUp();
    // AbstractBoss.ts:207-212 broadcast boss spawn notification (10000ms)
    this.pushNotification(`The ${getBossDisplayName(kind)} has spawned!`, '#000000', 10000);
    this.pushHudSnapshot();
  }

  private beginProjectileDeletion(p: ProjectileEntity): void {
    p.hp = 0;
    p.deathHandled = true;
    if (p.deletingFrame !== null) return;
    p.deletingFrame = 5;
    for (const child of p.mesh.children) {
      const childMesh = child as THREE.Mesh;
      if (childMesh.material === this.sharedGunmetalMat) {
        childMesh.material = this.sharedGunmetalMat.clone();
      }
    }
  }

  private removeOwnedProjectiles(ownerId: number, animate = true): void {
    for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
      const pr = this.projectiles[pi];
      if (pr.ownerId !== ownerId) continue;
      if (animate) {
        this.beginProjectileDeletion(pr);
      } else {
        this.scene.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        for (const child of pr.mesh.children) {
          const cm = (child as THREE.Mesh).material;
          if (cm && cm !== this.sharedGunmetalMat) (cm as THREE.Material).dispose();
        }
        this.projectiles.splice(pi, 1);
      }
    }
  }

  private pushNotification(
    text: string,
    colorHex = '#000000',
    durationMs = 5000,
    key?: string
  ): void {
    const now = performance.now();
    this.notifications = this.notifications.filter(
      (n) => (n.expiresAtMs < 0 || n.expiresAtMs > now) && (!key || n.key !== key)
    );
    this.notifications.push({
      id: this.nextNotificationId++,
      text,
      colorHex,
      expiresAtMs: durationMs < 0 ? -1 : now + durationMs,
      key,
    });
    if (this.notifications.length > 6) {
      this.notifications.splice(0, this.notifications.length - 6);
    }
  }

  private handleBossDefeated(): void {
    if (!this.boss) return;
    const killer =
      this.boss.lastDamagerId !== null ? this.findTankById(this.boss.lastDamagerId) : null;
    const killerName = killer?.name || 'an unnamed tank';
    // AbstractBoss.ts:166-178 broadcast boss defeat notification (10000ms)
    this.pushNotification(
      `The ${getBossDisplayName(this.boss.kind)} has been defeated by ${killerName}!`,
      '#000000',
      10000
    );
    // TankBody.ts:208 player kill notification
    if (this.player && this.boss.lastDamagerId === this.player.id) {
      this.pushNotification(`You've killed ${this.boss.name || 'an unnamed tank'}`, '#000000', 5000);
    }
    for (const pr of this.projectiles) {
      if (pr.ownerId === this.boss.id && (pr.kind === 'drone' || pr.kind === 'necrodrone')) {
        pr.hp = 0;
      }
    }
    this.spawnParticles(this.boss.x, 2, this.boss.z, 0xfbbf24, 34, 16, 1.8);
    soundEngine.playExplosion(2.0);
    this.boss.flashTicks = 0;
    this.boss.deletingFrame = 5;
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.rafId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.timeoutId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.timeoutId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.timeoutId = window.setTimeout(cb, 80);
      }
    };
    this.timeoutId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const nowMs = performance.now();
    const rawDt = (nowMs - this.lastTickMs) / 1000;
    this.lastTickMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.1);

    if (this.phase === 'title') {
      this.updateTitleShowcase(dt);
    } else if (this.phase === 'playing') {
      this.survivalSeconds += dt;
      this.updatePlayerAimAndTurn(dt);
      this.simAccum = Math.min(this.simAccum + dt, DIEP_TICK_DT * 4);
      while (this.simAccum >= DIEP_TICK_DT) {
        this.simAccum -= DIEP_TICK_DT;
        this.snapshotPrevTransforms();
        this.stepGameTick();
        if (this.phase !== 'playing') break;
      }
      const alpha = this.phase === 'playing' ? Math.min(1, this.simAccum / DIEP_TICK_DT) : 1;
      this.syncVisualState(alpha, dt);
    }

    this.updateParticles(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.phase === 'playing') {
      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.1) {
        this.hudSyncAccum = 0;
        this.pushHudSnapshot();
      }
    }

    this.scheduleNextTick();
  }

  private updateTitleShowcase(dt: number): void {
    // 1. Simulation loop for the 4 mortal level-45 tanks
    this.simAccum = Math.min(this.simAccum + dt, DIEP_TICK_DT * 4);
    while (this.simAccum >= DIEP_TICK_DT) {
      this.simAccum -= DIEP_TICK_DT;
      this.snapshotPrevTransforms();
      this.stepTitleTick();
    }
    const alpha = Math.min(1, this.simAccum / DIEP_TICK_DT);
    this.syncVisualState(alpha, dt);

    // 2. Camera director: switches to different angles every 5s
    this.updateTitleCamera(dt);
  }

  private stepTitleTick(): void {
    this.tickCount += 1;

    // AI inputs for the title arena tanks
    for (const bot of this.bots) {
      if (bot.hp <= 0) continue;
      this.updateBotAI(bot);
    }

    // Step collisions & physics
    this.stepCollisions();
    this.applyPhysicsAll();

    // Restrict title bots within small arena boundaries & step barrels
    const bound = this.arenaHalf - 2.5;
    for (const bot of this.bots) {
      if (bot.hp <= 0) continue;
      if (Math.abs(bot.x) > bound) {
        bot.x = Math.sign(bot.x) * bound;
        bot.vx *= -0.5;
      }
      if (Math.abs(bot.z) > bound) {
        bot.z = Math.sign(bot.z) * bound;
        bot.vz *= -0.5;
      }
      this.stepTankActor(bot);
    }

    this.stepProjectiles();
    this.stepShapes();

    // Handle defeated title tanks cleanly with 5-tick DeletionAnimation and spawn replacement showcase tanks
    for (let bi = this.bots.length - 1; bi >= 0; bi--) {
      const bot = this.bots[bi];
      if (bot.hp > 0 || bot.deathHandled) continue;
      bot.deathHandled = true;
      const killReward = computeKillScoreReward(bot.level);
      if (bot.lastDamagerId !== null && killReward > 0) {
        this.awardScoreToOwner(bot.lastDamagerId, killReward);
      }
      this.spawnParticles(bot.x, 1.2, bot.z, bot.colorHex, 20, 12, 1.25);
      bot.flashTicks = 0;
      bot.hasSpawnShield = false;
      bot.deletingFrame = 5;
    }

    const showcaseColors = [0x00b2e1, 0xf14e54, 0xbf7ff5, 0x00e16e];
    const showcasePolicies: TankActor['aiPolicy'][] = ['hunter', 'sniper', 'rammer', 'farmer'];
    while (this.bots.filter((b) => b.hp > 0 && b.deletingFrame === null).length < 4) {
      const usedColors = new Set(this.bots.map((b) => b.colorHex));
      const color =
        showcaseColors.find((c) => !usedColors.has(c)) ??
        showcaseColors[Math.floor(Math.random() * showcaseColors.length)];
      const policy = showcasePolicies[Math.floor(Math.random() * showcasePolicies.length)];
      const usedDefs = new Set(this.bots.map((b) => b.tankDef.id));
      const edgeSpawn = getTitleEdgeSpawnPoint(this.arenaHalf, this.bots);
      const nextBot = this.spawnTitleShowcaseBot(
        edgeSpawn.x,
        edgeSpawn.z,
        color,
        policy,
        edgeSpawn.yaw,
        usedDefs
      );
      this.bots.push(nextBot);
    }

    this.maintainShapes(20);
  }

  private updateTitleCamera(dt: number): void {
    const titleFov = computeResponsiveFov(55, this.camera.aspect);
    if (Math.abs(this.camera.fov - titleFov) > 0.1) {
      this.camera.fov = titleFov;
      this.camera.updateProjectionMatrix();
    }

    this.titleCameraTimer += dt;
    this.titleOrbitAngle += dt * 0.22;
    if (this.titleCameraTimer >= 5.0) {
      this.titleCameraTimer = 0;
      this.titleShotIndex = (this.titleShotIndex + 1) % 6;
    }

    const t = this.titleCameraTimer;
    let targetX = 0;
    let targetY = 16;
    let targetZ = 30;
    let lookX = 0;
    let lookY = 0.8;
    let lookZ = 0;

    switch (this.titleShotIndex) {
      case 0: {
        // High isometric corner view
        const sway = Math.sin(t * 0.35) * 3;
        targetX = 26 + sway;
        targetY = 22;
        targetZ = 26 - sway;
        lookX = 0;
        lookY = 0.6;
        lookZ = 0;
        break;
      }
      case 1: {
        // Low action sideline tracking shot
        targetX = -23 + Math.cos(t * 0.4) * 3;
        targetY = 8.5;
        targetZ = 12 + Math.sin(t * 0.4) * 3;
        lookX = 1;
        lookY = 1.2;
        lookZ = -1;
        break;
      }
      case 2: {
        // Full rotating orbit camera
        const ang = this.titleOrbitAngle;
        targetX = Math.sin(ang) * 31;
        targetY = 17;
        targetZ = Math.cos(ang) * 31;
        lookX = 0;
        lookY = 0.8;
        lookZ = 0;
        break;
      }
      case 3: {
        // High tactical bird's-eye top-down
        targetX = Math.sin(t * 0.25) * 4;
        targetY = 36;
        targetZ = 12 + Math.cos(t * 0.25) * 3;
        lookX = 0;
        lookY = 0;
        lookZ = 0;
        break;
      }
      case 4: {
        // Low reverse-corner dramatic perspective
        targetX = -24 + Math.sin(t * 0.35) * 3;
        targetY = 9.0;
        targetZ = -22 + Math.cos(t * 0.35) * 3;
        lookX = 0;
        lookY = 1.0;
        lookZ = 0;
        break;
      }
      case 5: {
        // Broad elevated sideline view
        targetX = 29;
        targetY = 15;
        targetZ = Math.sin(t * 0.3) * 8;
        lookX = 0;
        lookY = 0.8;
        lookZ = 0;
        break;
      }
    }

    // 1.5x title camera distance as requested
    const titleDistScale = 1.5;
    targetX *= titleDistScale;
    targetY *= titleDistScale;
    targetZ *= titleDistScale;

    // Smooth camera transition between angles
    const lerpRate = Math.min(1, dt * 4.5);
    this.titleCamPos.lerp(new THREE.Vector3(targetX, targetY, targetZ), lerpRate);
    this.titleCamLookAt.lerp(new THREE.Vector3(lookX, lookY, lookZ), lerpRate);

    this.camera.position.copy(this.titleCamPos);
    this.camera.lookAt(this.titleCamLookAt);
  }

  private updatePlayerAimAndTurn(dt: number): void {
    const p = this.player;
    if (!p) return;

    const turnSpeed = 2.4;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyQ')) {
      this.aimYaw += turnSpeed * dt;
    }
    if (this.keys.has('ArrowRight')) {
      this.aimYaw -= turnSpeed * dt;
    }
    if (this.keys.has('ArrowUp')) {
      this.aimPitch = Math.max(0.05, this.aimPitch - 1.4 * dt);
    }
    if (this.keys.has('ArrowDown')) {
      this.aimPitch = Math.min(1.22, this.aimPitch + 1.4 * dt);
    }

    // Smooth camera rotation when using right aim joystick in 'sync' (Modern) mode
    if (this.aimJoyActive && this.settings.aimCameraMode === 'sync') {
      const dead = 0.08;
      const absX = Math.abs(this.aimJoyX);
      if (absX > dead) {
        const norm = (absX - dead) / (1 - dead);
        const joyTurnSpeed = 2.6;
        this.aimYaw -= Math.sign(this.aimJoyX) * norm * joyTurnSpeed * dt;
      }
    }
  }

  private snapshotPrevTransforms(): void {
    if (this.player) {
      this.player.prevX = this.player.x;
      this.player.prevZ = this.player.z;
      this.player.prevHullYaw = this.player.hullYaw;
      this.player.prevTurretYaw = this.player.turretYaw;
      this.player.prevDeathScale = this.player.deathScale;
      this.player.prevDeathOpacity = this.player.deathOpacity;
    }
    for (const b of this.bots) {
      b.prevX = b.x;
      b.prevZ = b.z;
      b.prevHullYaw = b.hullYaw;
      b.prevTurretYaw = b.turretYaw;
      b.prevDeathScale = b.deathScale;
      b.prevDeathOpacity = b.deathOpacity;
    }
    for (const pr of this.projectiles) {
      pr.prevX = pr.x;
      pr.prevZ = pr.z;
      pr.prevDeathScale = pr.deathScale;
      pr.prevDeathOpacity = pr.deathOpacity;
    }
    for (const s of this.shapes) {
      s.prevX = s.x;
      s.prevZ = s.z;
      s.prevRotY = s.rotY;
      s.prevDeathScale = s.deathScale;
      s.prevDeathOpacity = s.deathOpacity;
    }
    if (this.boss) {
      this.boss.prevX = this.boss.x;
      this.boss.prevZ = this.boss.z;
      this.boss.prevRotY = this.boss.rotY;
      this.boss.prevDeathScale = this.boss.deathScale;
      this.boss.prevDeathOpacity = this.boss.deathOpacity;
    }
  }

  private stepGameTick(): void {
    if (!this.player) return;
    this.tickCount += 1;

    // 1. Sample player inputs & bot AI inputs for this tick
    this.preparePlayerTickInputs();
    for (const bot of this.bots) {
      if (bot.hp > 0) this.updateBotAI(bot);
    }

    // 2. Collision detection & knockback/damage (Manager.ts:tick -> forEachCollisionPair)
    this.stepCollisions();

    // 3. Apply velocity/friction/arena bounds, destroy dead entities, regen & clear damagedThisTick
    this.applyPhysicsAll();

    // 4. Tick surviving entities in Manager.ts order
    if (this.player && this.player.hp > 0) {
      this.stepTankActor(this.player);
    }
    for (const bot of this.bots) {
      if (bot.hp > 0) this.stepTankActor(bot);
    }
    this.stepTeamBaseGuards();
    this.stepProjectiles();
    this.stepShapes();

    // 5. Boss logic & singleplayer respawn timer (3 minutes initially & 3 minutes after defeat, Maze excluded)
    if (this.mode !== 'maze') {
      if (this.boss) {
        this.stepBoss();
      } else {
        this.bossSpawnCooldownTicks -= 1;
        if (this.bossSpawnCooldownTicks <= 0) {
          this.spawnBoss();
        }
      }
    }

    // 6. Gamemode ticks, respawns, & victory/defeat evaluation
    this.stepGamemodeAndLifecycle();
  }

  private preparePlayerTickInputs(): void {
    const p = this.player;
    if (!p) return;

    // Match GitHub's live InputFlags.rightclick evaluation on every tick (TankBody.ts:368, Drone.ts:97)
    this.syncPlayerSpecialFromLiveInput();

    let inputForward = 0;
    let inputRight = 0;
    if (this.keys.has('KeyW')) inputForward += 1;
    if (this.keys.has('KeyS')) inputForward -= 1;
    if (this.keys.has('KeyD')) inputRight += 1;
    if (this.keys.has('KeyA')) inputRight -= 1;

    inputForward -= this.joyY;
    inputRight += this.joyX;

    const mag = Math.hypot(inputForward, inputRight);
    if (mag > 1) {
      inputForward /= mag;
      inputRight /= mag;
    }

    if (mag > 0.04) {
      const fwdX = Math.sin(this.aimYaw);
      const fwdZ = Math.cos(this.aimYaw);
      const rightX = -Math.cos(this.aimYaw);
      const rightZ = Math.sin(this.aimYaw);
      p.moveInputX = fwdX * inputForward + rightX * inputRight;
      p.moveInputZ = fwdZ * inputForward + rightZ * inputRight;
      const desiredHullYaw = Math.atan2(p.moveInputX, p.moveInputZ);
      p.hullYaw = lerpAngle(p.hullYaw, desiredHullYaw, 0.35);
    } else {
      p.moveInputX = 0;
      p.moveInputZ = 0;
    }

    const aimJoyMag = Math.hypot(this.aimJoyX, this.aimJoyY);
    const hasAimJoy = this.aimJoyActive && aimJoyMag > 0.08;
    const camMode = this.settings.aimCameraMode;

    this.playerAutoAimTarget = null;
    if (this.autoSpin) {
      p.turretYaw += 1.4 * DIEP_TICK_DT;
    } else if (this.autoAim && !hasAimJoy) {
      const aimRange = AUTO_AIM_RANGE_DIEP * DIEP_TO_WORLD;
      const metrics = computeTankMetrics(p.tankDef, p.stats, p.level);
      let bestDist = aimRange;
      let targetX: number | null = null;
      let targetZ: number | null = null;
      let targetVx = 0;
      let targetVz = 0;
      for (const t of this.bots) {
        if (t.hp <= 0 || !areHostile(p.team, t.team) || t.visibility <= 0) continue;
        const d = Math.hypot(t.x - p.x, t.z - p.z);
        if (d < bestDist && hasLineOfSight(p.x, p.z, t.x, t.z, this.mazeBlocks)) {
          bestDist = d;
          targetX = t.x;
          targetZ = t.z;
          targetVx = t.vx;
          targetVz = t.vz;
        }
      }
      if (this.boss && this.boss.hp > 0 && areHostile(p.team, this.boss.team)) {
        const d = Math.hypot(this.boss.x - p.x, this.boss.z - p.z);
        if (d < bestDist && hasLineOfSight(p.x, p.z, this.boss.x, this.boss.z, this.mazeBlocks)) {
          bestDist = d;
          targetX = this.boss.x;
          targetZ = this.boss.z;
          targetVx = this.boss.vx;
          targetVz = this.boss.vz;
        }
      }
      if (targetX === null) {
        for (const s of this.shapes) {
          if (s.hp <= 0) continue;
          const d = Math.hypot(s.x - p.x, s.z - p.z);
          if (d < bestDist && hasLineOfSight(p.x, p.z, s.x, s.z, this.mazeBlocks)) {
            bestDist = d;
            targetX = s.x;
            targetZ = s.z;
            targetVx = s.vx;
            targetVz = s.vz;
          }
        }
      }
      if (targetX !== null && targetZ !== null) {
        this.playerAutoAimTarget = { x: targetX, z: targetZ };
        const pred = computeAiAimPrediction(
          p.x,
          p.z,
          targetX,
          targetZ,
          targetVx,
          targetVz,
          metrics.bulletAccelPerTick
        );
        const desiredYaw = Math.atan2(pred.x - p.x, pred.z - p.z);
        p.turretYaw = lerpAngle(p.turretYaw, desiredYaw, 0.7);
      } else {
        p.turretYaw = lerpAngle(p.turretYaw, this.aimYaw, 0.65);
      }
    } else if (hasAimJoy && camMode === 'fixed') {
      const relAngle = Math.atan2(-this.aimJoyX, -this.aimJoyY);
      const targetAimYaw = this.aimYaw + relAngle;
      p.turretYaw = lerpAngle(p.turretYaw, targetAimYaw, 0.85);
    } else if (this.aimJoyActive && camMode === 'sync') {
      // Turret turns simultaneously with the camera (Modern)
      p.turretYaw = lerpAngle(p.turretYaw, this.aimYaw, 0.85);
    } else {
      p.turretYaw = lerpAngle(p.turretYaw, this.aimYaw, 0.65);
    }

    p.isFiringThisTick =
      this.mouseFiring || this.touchFiring || this.keys.has('Space') || this.autoFire;
  }

  private findTankById(id: number): TankActor | null {
    if (this.player && this.player.id === id) return this.player;
    return this.bots.find((b) => b.id === id) ?? null;
  }

  private createProjectileEntity(opts: {
    ownerId: number;
    team: TeamId;
    isPlayerOwned: boolean;
    kind: ProjectileEntity['kind'];
    colorHex: number;
    x: number;
    z: number;
    y: number;
    moveAngle: number;
    radius: number;
    hp: number;
    damagePerTick: number;
    absorbtionFactor: number;
    pushFactor: number;
    baseSpeed: number;
    baseAccel: number;
    lifeTicks: number;
    collisionEndTicks?: number;
    canMoveThroughWalls?: boolean;
    canHitNeutralShapes?: boolean;
    barrelIndex?: number;
    autoTurretIndex?: number;
    baseHomeX?: number;
    baseHomeZ?: number;
    canControl?: boolean;
    spinRate?: number;
    forceSquareMesh?: boolean;
    subShootPos?: number;
    ownerSubStats?: ProjectileEntity['ownerSubStats'];
  }): void {
    const { kind, colorHex, x, z, y, moveAngle, radius } = opts;
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.2,
    });
    const geo = opts.forceSquareMesh
      ? this.necroGeo
      : kind === 'trap'
        ? this.trapGeo
        : kind === 'drone' || kind === 'swarm'
          ? this.droneGeo
          : kind === 'necrodrone'
            ? this.necroGeo
            : kind === 'minion'
              ? this.minionGeo
              : this.bulletGeo;

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(radius);

    const visualAngle = kind === 'trap' ? Math.random() * Math.PI * 2 : moveAngle;
    if ((kind === 'drone' || kind === 'swarm') && !opts.forceSquareMesh) {
      mesh.rotation.x = Math.PI / 2;
      mesh.rotation.z = -moveAngle;
    } else if (kind === 'minion') {
      const mGun = new THREE.Mesh(this.minionBarrelGeo, this.sharedGunmetalMat);
      mGun.rotation.x = Math.PI / 2;
      mGun.position.set(0, 0, 0.95);
      mesh.add(mGun);
      mesh.rotation.y = moveAngle;
    } else if (kind === 'skimmer') {
      const sBarrels = new THREE.Mesh(this.skimmerSideGeo, this.sharedGunmetalMat);
      mesh.add(sBarrels);
      mesh.rotation.y = moveAngle;
    } else if (kind === 'rocket') {
      const thruster = new THREE.Mesh(this.rocketThrusterGeo, this.sharedGunmetalMat);
      thruster.rotation.x = -Math.PI / 2;
      thruster.position.set(0, 0, -0.92);
      mesh.add(thruster);
      mesh.rotation.y = moveAngle;
    } else if (kind === 'trap' || kind === 'necrodrone' || opts.forceSquareMesh) {
      mesh.rotation.y = visualAngle;
    }
    mesh.castShadow = !this.isSoftwareGl;
    this.scene.add(mesh);

    const isDroneLike =
      kind === 'drone' || kind === 'necrodrone' || kind === 'minion';
    const isTrap = kind === 'trap';
    const isSwarm = kind === 'swarm';
    const minDamageMultiplier = isDroneLike || isSwarm ? 1.0 : 0.25;
    const maxDamageMultiplier = kind === 'necrodrone' ? 4.0 : 1.0;

    const launchedOnSpawn = opts.baseSpeed > 0;
    const launchState = launchedOnSpawn
      ? computeInstantLaunchTickState(x, z, moveAngle, opts.baseSpeed, DIEP_FRICTION)
      : { x, z, vx: 0, vz: 0 };

    this.projectiles.push({
      id: this.nextEntityId++,
      ownerId: opts.ownerId,
      team: opts.team,
      isPlayerOwned: opts.isPlayerOwned,
      kind,
      colorHex,
      x: launchState.x,
      z: launchState.z,
      prevX: x,
      prevZ: z,
      vx: launchState.vx,
      vz: launchState.vz,
      moveAngle,
      posAngle: visualAngle,
      radius,
      hp: opts.hp,
      maxHp: opts.hp,
      damagePerTick: opts.damagePerTick,
      minDamageMultiplier,
      maxDamageMultiplier: isTrap || kind === 'bullet' || kind === 'skimmer' || kind === 'rocket' ? 1.0 : maxDamageMultiplier,
      damageReduction: 1.0,
      absorbtionFactor: opts.absorbtionFactor,
      pushFactor: opts.pushFactor,
      baseSpeed: opts.baseSpeed,
      baseAccel: opts.baseAccel,
      spawnTick: this.tickCount,
      lifeTicks: opts.lifeTicks,
      collisionEndTicks: opts.collisionEndTicks ?? 0,
      noOwnTeamCollision: isSwarm || (!isTrap && !isDroneLike),
      onlySameOwnerCollision: isTrap || (isDroneLike && !isSwarm),
      canEscapeArena: isSwarm || !isDroneLike,
      canMoveThroughWalls: Boolean(opts.canMoveThroughWalls),
      canHitNeutralShapes: Boolean(opts.canHitNeutralShapes),
      subShootPos: opts.subShootPos ?? 0,
      mesh,
      spawnX: x,
      spawnZ: z,
      baseY: y,
      launchedOnSpawn,
      barrelIndex: opts.barrelIndex,
      autoTurretIndex: opts.autoTurretIndex,
      baseHomeX: opts.baseHomeX,
      baseHomeZ: opts.baseHomeZ,
      canControl: opts.canControl,
      spinRate: opts.spinRate,
      droneRestCycle: true,
      droneTargetId: null,
      droneTargetKind: null,
      damagedThisTick: new Set(),
      lastDamagerId: null,
      deletingFrame: null,
      deathScale: 1,
      prevDeathScale: 1,
      deathOpacity: 1,
      prevDeathOpacity: 1,
      deathHandled: false,
      ownerSubStats: opts.ownerSubStats,
    });
  }

  private updateBotAI(bot: TankActor): void {
    bot.aiTimerTicks -= 1;
    const metrics = computeTankMetrics(bot.tankDef, bot.stats, bot.level);
    const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));
    const bSpdPerSec = Math.max(12, metrics.bulletAccelPerTick * DIEP_TPS);

    // Arena Closers (Entity/Misc/ArenaCloser.ts): infinite viewRange, hunts all hostile tanks, passive spin when idle
    if (bot.isArenaCloser) {
      let nearestTarget: { x: number; z: number; vx: number; vz: number } | null = null;
      let nearestDist = Infinity;
      for (const t of allTanks) {
        if (t.id === bot.id || t.hp <= 0 || t.isArenaCloser) continue;
        if (!areHostile(bot.team, t.team)) continue;
        const d = Math.hypot(t.x - bot.x, t.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestTarget = t;
        }
      }
      if (this.boss && this.boss.hp > 0 && areHostile(bot.team, this.boss.team)) {
        const d = Math.hypot(this.boss.x - bot.x, this.boss.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestTarget = this.boss;
        }
      }
      if (nearestTarget) {
        const dx = nearestTarget.x - bot.x;
        const dz = nearestTarget.z - bot.z;
        const d = Math.hypot(dx, dz) || 1;
        bot.moveInputX = dx / d;
        bot.moveInputZ = dz / d;
        // ArenaCloser.ts:50,63 + AI.ts:97,257-264: doAimPrediction is false on Arena Closer -> aims directly at target position
        bot.turretYaw = Math.atan2(dx, dz);
        bot.hullYaw = lerpAngle(bot.hullYaw, Math.atan2(dx, dz), 0.28);
        bot.isFiringThisTick = true;
      } else {
        bot.moveInputX = 0;
        bot.moveInputZ = 0;
        bot.turretYaw += bot.passiveRotation;
        bot.isFiringThisTick = false;
      }
      return;
    }

    // Dominators stay anchored on their fortress platforms and engage nearest hostile living entity (Dominator.ts:57-61 + AI.ts:151-198)
    if (bot.isDominator) {
      bot.vx = 0;
      bot.vz = 0;
      bot.moveInputX = 0;
      bot.moveInputZ = 0;
      let nearestTarget: { x: number; z: number; vx: number; vz: number } | null = null;
      let nearestDist = 2000 * DIEP_TO_WORLD;
      for (const t of allTanks) {
        if (t.id === bot.id || t.hp <= 0 || t.isDominator) continue;
        if (!areHostile(bot.team, t.team)) continue;
        const d = Math.hypot(t.x - bot.x, t.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestTarget = t;
        }
      }
      if (this.boss && this.boss.hp > 0 && areHostile(bot.team, this.boss.team)) {
        const d = Math.hypot(this.boss.x - bot.x, this.boss.z - bot.z);
        if (d < nearestDist) {
          nearestDist = d;
          nearestTarget = this.boss;
        }
      }
      if (areHostile(bot.team, 'neutral')) {
        for (const s of this.shapes) {
          if (s.hp <= 0) continue;
          const d = Math.hypot(s.x - bot.x, s.z - bot.z);
          if (d < nearestDist) {
            nearestDist = d;
            nearestTarget = s;
          }
        }
      }
      if (nearestTarget) {
        const b0Speed = bot.tankDef.barrels[0]?.bullet.speed ?? 1;
        const domAimSpeed = metrics.bulletAccelPerTick * b0Speed;
        const pred = computeAiAimPrediction(
          bot.x,
          bot.z,
          nearestTarget.x,
          nearestTarget.z,
          nearestTarget.vx,
          nearestTarget.vz,
          domAimSpeed
        );
        const desiredTurretYaw = Math.atan2(pred.x - bot.x, pred.z - bot.z);
        bot.turretYaw = desiredTurretYaw;
        bot.isFiringThisTick = true;
      } else {
        bot.turretYaw += bot.passiveRotation;
        bot.isFiringThisTick = false;
      }
      return;
    }

    // Mothership AI (Mothership.ts:55,105 + AI.ts:265,278): viewRange=2000, passiveRotation=0.01, engages nearest hostile entity
    if (bot.isMothership) {
      let nearestTarget: { x: number; z: number } | null = null;
      let nearestDist = 2000 * DIEP_TO_WORLD;
      for (const t of allTanks) {
        if (t.id === bot.id || t.hp <= 0) continue;
        if (!areHostile(bot.team, t.team)) continue;
        const dist = Math.hypot(t.x - bot.x, t.z - bot.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestTarget = t;
        }
      }
      if (this.boss && this.boss.hp > 0 && areHostile(bot.team, this.boss.team)) {
        const dist = Math.hypot(this.boss.x - bot.x, this.boss.z - bot.z);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestTarget = this.boss;
        }
      }
      if (areHostile(bot.team, 'neutral')) {
        for (const s of this.shapes) {
          if (s.hp <= 0) continue;
          const dist = Math.hypot(s.x - bot.x, s.z - bot.z);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestTarget = s;
          }
        }
      }
      if (nearestTarget) {
        const aimX = nearestTarget.x;
        const aimZ = nearestTarget.z;
        const dx = aimX - bot.x;
        const dz = aimZ - bot.z;
        const d = Math.hypot(dx, dz) || 1;
        bot.moveInputX = dx / d;
        bot.moveInputZ = dz / d;
        bot.hullYaw = Math.atan2(bot.moveInputX, bot.moveInputZ);
        bot.aiTargetX = aimX;
        bot.aiTargetZ = aimZ;
        bot.turretYaw = Math.atan2(dx, dz);
        bot.isFiringThisTick = true;
      } else {
        bot.moveInputX = 0;
        bot.moveInputZ = 0;
        bot.turretYaw += bot.passiveRotation;
        bot.isFiringThisTick = false;
      }
      return;
    }

    let nearestEnemy: TankActor | null = null;
    let nearestEnemyDist = Infinity;
    for (const t of allTanks) {
      if (t.id === bot.id || t.hp <= 0) continue;
      if (!areHostile(bot.team, t.team)) continue;
      if (t.visibility <= 0) continue;
      if (t.team !== 'none' && this.teamBases.some((b) => b.team === t.team && isPointInBase(t.x, t.z, b))) {
        continue;
      }
      const d = Math.hypot(t.x - bot.x, t.z - bot.z);
      if (d < nearestEnemyDist) {
        nearestEnemyDist = d;
        nearestEnemy = t;
      }
    }

    let nearestShape: ShapeEntity | null = null;
    let nearestShapeDist = Infinity;
    for (const s of this.shapes) {
      const d = Math.hypot(s.x - bot.x, s.z - bot.z);
      if (d < nearestShapeDist) {
        nearestShapeDist = d;
        nearestShape = s;
      }
    }

    let targetX = bot.aiTargetX;
    let targetZ = bot.aiTargetZ;
    let aimX = targetX;
    let aimZ = targetZ;
    let shouldShoot = false;
    let desiredDist = 14;

    let nearestTargetDom: TankActor | null = null;
    let nearestDomDist = Infinity;
    if (this.mode === 'domination') {
      for (const b of this.bots) {
        if (!b.isDominator || b.team === bot.team) continue;
        const d = Math.hypot(b.x - bot.x, b.z - bot.z);
        if (d < nearestDomDist) {
          nearestDomDist = d;
          nearestTargetDom = b;
        }
      }
    }

    let nearestTargetMs: TankActor | null = null;
    let nearestMsDist = Infinity;
    if (this.mode === 'mothership') {
      for (const b of this.bots) {
        if (!b.isMothership || b.team === bot.team) continue;
        const d = Math.hypot(b.x - bot.x, b.z - bot.z);
        if (d < nearestMsDist) {
          nearestMsDist = d;
          nearestTargetMs = b;
        }
      }
    }

    const insideEnemyBase = this.teamBases.some(
      (base) => areHostile(bot.team, base.team) && isPointInBase(bot.x, bot.z, base, 6)
    );
    const bossDist =
      this.boss && this.boss.hp > 0 && areHostile(bot.team, this.boss.team)
        ? Math.hypot(this.boss.x - bot.x, this.boss.z - bot.z)
        : Infinity;

    const botAggroRange = AUTO_AIM_RANGE_DIEP * DIEP_TO_WORLD;

    if (insideEnemyBase) {
      targetX = 0;
      targetZ = 0;
      aimX = 0;
      aimZ = 0;
      desiredDist = 0;
    } else if (
      bot.aiPolicy === 'rammer' &&
      nearestEnemy &&
      !nearestEnemy.isDominator &&
      nearestEnemyDist < botAggroRange
    ) {
      targetX = nearestEnemy.x;
      targetZ = nearestEnemy.z;
      aimX = targetX;
      aimZ = targetZ;
      desiredDist = 0;
      shouldShoot = bot.tankDef.barrels.length > 0;
    } else if (nearestEnemy && nearestEnemyDist < botAggroRange) {
      targetX = nearestEnemy.x;
      targetZ = nearestEnemy.z;
      const leadTicks = Math.min(10, nearestEnemyDist / (bSpdPerSec * DIEP_TICK_DT));
      aimX = nearestEnemy.x + nearestEnemy.vx * leadTicks;
      aimZ = nearestEnemy.z + nearestEnemy.vz * leadTicks;
      desiredDist = nearestEnemy.isDominator ? 20 : bot.aiPolicy === 'sniper' ? 24 : 13;
      shouldShoot = hasLineOfSight(bot.x, bot.z, aimX, aimZ, this.mazeBlocks);
    } else if (this.boss && bossDist < botAggroRange) {
      targetX = this.boss.x;
      targetZ = this.boss.z;
      const leadTicks = Math.min(9, bossDist / (bSpdPerSec * DIEP_TICK_DT));
      aimX = this.boss.x + this.boss.vx * leadTicks;
      aimZ = this.boss.z + this.boss.vz * leadTicks;
      desiredDist = 20;
      shouldShoot = hasLineOfSight(bot.x, bot.z, aimX, aimZ, this.mazeBlocks);
    } else if (nearestTargetDom && nearestDomDist < 120 && nearestShapeDist > 12) {
      targetX = nearestTargetDom.x;
      targetZ = nearestTargetDom.z;
      aimX = targetX;
      aimZ = targetZ;
      desiredDist = 20;
      shouldShoot =
        nearestDomDist < botAggroRange &&
        hasLineOfSight(bot.x, bot.z, aimX, aimZ, this.mazeBlocks);
    } else if (nearestTargetMs && nearestMsDist < 120 && nearestShapeDist > 12) {
      targetX = nearestTargetMs.x;
      targetZ = nearestTargetMs.z;
      aimX = targetX;
      aimZ = targetZ;
      desiredDist = 22;
      shouldShoot =
        nearestMsDist < botAggroRange &&
        hasLineOfSight(bot.x, bot.z, aimX, aimZ, this.mazeBlocks);
    } else if (nearestShape && nearestShapeDist < botAggroRange) {
      targetX = nearestShape.x;
      targetZ = nearestShape.z;
      aimX = targetX;
      aimZ = targetZ;
      desiredDist = 8.5;
      shouldShoot = hasLineOfSight(bot.x, bot.z, aimX, aimZ, this.mazeBlocks);
    } else if (bot.aiTimerTicks <= 0) {
      bot.aiTimerTicks = Math.round((2 + Math.random() * 2.5) * DIEP_TPS);
      bot.aiTargetX = (Math.random() * 2 - 1) * (this.arenaHalf - 22);
      bot.aiTargetZ = (Math.random() * 2 - 1) * (this.arenaHalf - 22);
    }

    if (shouldShoot) {
      bot.aiTargetX = aimX;
      bot.aiTargetZ = aimZ;
    }

    const dx = targetX - bot.x;
    const dz = targetZ - bot.z;
    const dist = Math.hypot(dx, dz) || 1;

    let moveX = 0;
    let moveZ = 0;
    if (dist > desiredDist + 2) {
      moveX = dx / dist;
      moveZ = dz / dist;
    } else if (dist < desiredDist - 2) {
      moveX = -dx / dist;
      moveZ = -dz / dist;
    } else {
      moveX = -dz / dist;
      moveZ = dx / dist;
    }

    if (this.mazeBlocks.length > 0 && (moveX !== 0 || moveZ !== 0)) {
      const probeDist = metrics.radius + 3.4;
      const px = bot.x + moveX * probeDist;
      const pz = bot.z + moveZ * probeDist;
      for (let wi = 0; wi < this.mazeBlocks.length; wi++) {
        const blk = this.mazeBlocks[wi];
        const padW = blk.w * 0.5 + metrics.radius + 0.6;
        const padD = blk.d * 0.5 + metrics.radius + 0.6;
        if (Math.abs(px - blk.x) < padW && Math.abs(pz - blk.z) < padD) {
          const tx1 = -moveZ;
          const tz1 = moveX;
          const dotSide = tx1 * (blk.x - bot.x) + tz1 * (blk.z - bot.z) >= 0 ? -1 : 1;
          moveX = moveX * 0.2 + tx1 * dotSide * 0.98;
          moveZ = moveZ * 0.2 + tz1 * dotSide * 0.98;
          break;
        }
      }
    }

    const moveMag = Math.hypot(moveX, moveZ);
    bot.moveInputX = moveMag > 0.001 ? moveX / Math.max(1, moveMag) : 0;
    bot.moveInputZ = moveMag > 0.001 ? moveZ / Math.max(1, moveMag) : 0;

    if (Math.hypot(bot.vx, bot.vz) > 0.03) {
      bot.hullYaw = lerpAngle(bot.hullYaw, Math.atan2(bot.vx, bot.vz), 0.25);
    }

    const desiredTurretYaw = Math.atan2(aimX - bot.x, aimZ - bot.z);
    bot.turretYaw = lerpAngle(bot.turretYaw, desiredTurretYaw, 0.28);
    bot.isFiringThisTick = shouldShoot;
  }

  private fireActorBarrels(
    actor: TankActor,
    metrics: ReturnType<typeof computeTankMetrics>
  ): boolean {
    const barrels = actor.tankDef.barrels;
    let firedAny = false;

    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      // Barrel.ts:24 exact reloadTime without artificial floor
      const reloadTime = metrics.reloadTicks * b.reload;
      const bKind = b.bullet.type;
      const alwaysShoot = shouldBarrelAutoSpawn(b);
      const barrelDroneCap = getBarrelDroneCap(b);

      if (actor.barrelShootPos[i] === undefined) {
        actor.barrelShootPos[i] = reloadTime;
      }

      if (actor.barrelShootPos[i] >= reloadTime) {
        if (!actor.isFiringThisTick && !alwaysShoot) {
          actor.barrelShootPos[i] = reloadTime;
          continue;
        }
        if (barrelDroneCap !== null) {
          // Drone.ts:76,85-86: droneCount only decrements on final delete() after the 5-tick DeletionAnimation
          const existingForBarrel = this.projectiles.filter(
            (pr) =>
              pr.ownerId === actor.id &&
              pr.kind === bKind &&
              (pr.barrelIndex === undefined || pr.barrelIndex === i)
          ).length;
          if (barrelDroneCap <= 0 || existingForBarrel >= barrelDroneCap) {
            actor.barrelShootPos[i] = reloadTime;
            continue;
          }
        }
      }

      if (actor.barrelShootPos[i] < reloadTime * (1 + b.delay)) {
        actor.barrelShootPos[i] += 1;
        continue;
      }

      actor.barrelShootPos[i] = reloadTime * b.delay + 1;
      firedAny = true;

      const worldAngle = actor.turretYaw + b.angle;
      const dirX = Math.sin(worldAngle);
      const dirZ = Math.cos(worldAngle);
      const latX = Math.cos(worldAngle);
      const latZ = -Math.sin(worldAngle);

      const visualScale = actor.radius / 1.45;
      // Barrel.ts:125,128 + Dominator.ts:65 + ArenaCloser.ts:46 exact tank.scaleFactor
      const diepScaleFactor = actor.isDominator
        ? DOMINATOR_RADIUS / 1.45
        : actor.isArenaCloser
          ? ARENA_CLOSER_SCALE_FACTOR
          : metrics.scaleFactor;
      const kin = computeProjectileTickKinematics(
        actor.stats[StatIndex.BulletSpeed] ?? 0,
        b.bullet.speed || 1,
        bKind,
        b.bullet.scatterRate || 1
      );
      const minionSizeMult = bKind === 'minion' ? 1.2 : 1;
      let bulletRadius: number;
      if (this.settings.scaleProfile === 'proportional') {
        // Proportional: Bullet diameter scaled 1:1 to classic 3D barrel bore width
        const barrel3DWidth = Math.min(1.74, Math.max(0.24, b.width * 0.0185));
        bulletRadius = Math.max(
          0.08,
          barrel3DWidth * 0.48 * visualScale * (b.bullet.sizeRatio || 1) * minionSizeMult
        );
      } else {
        // Unified (Default): Exact global DIEP_TO_WORLD (0.029) & tank.scaleFactor (Barrel.ts:128, Bullet.ts:74)
        bulletRadius =
          (b.width / 2) * DIEP_TO_WORLD * diepScaleFactor * (b.bullet.sizeRatio || 1) * minionSizeMult;
      }

      const slide = actor.rig.barrelSlides[i];
      let spawnX: number;
      let spawnY = 1.88 * visualScale;
      let spawnZ: number;
      if (slide) {
        slide.mesh.position.z = slide.baseZ;
        slide.mesh.updateMatrixWorld(true);
        const forwardOut = slide.muzzleZ;
        _v1.set(0, 0, forwardOut);
        slide.mesh.localToWorld(_v1);
        spawnX = _v1.x;
        spawnY = _v1.y;
        spawnZ = _v1.z;
      } else {
        const reach = Math.max(1.61, b.size * DIEP_TO_WORLD);
        const bLen = reach * visualScale;
        const lateral = b.offset * DIEP_TO_WORLD * visualScale;
        spawnX = actor.x + dirX * bLen + latX * lateral;
        spawnZ = actor.z + dirZ * bLen + latZ * lateral;
      }

      const scatter = computeBulletScatterOffset(b.bullet.scatterRate || 1);
      const shotAngle = worldAngle + scatter;
      const sDirX = Math.sin(shotAngle);
      const sDirZ = Math.cos(shotAngle);

      const lifeTicks = computeProjectileLifeTicks(bKind, b.bullet.lifeLength);
      const collisionEndTicks =
        bKind === 'trap' ? computeTrapCollisionEndTicks(b.bullet.lifeLength) : 0;

      const dmgMult = b.bullet.damage || 1;
      const absFac = b.bullet.absorbtionFactor ?? 1;
      // Drone.ts:69 (inherited by Swarm.ts, NecromancerSquare.ts, Minion.ts): pushFactor = 4
      const pushFactor =
        bKind === 'drone' || bKind === 'necrodrone' || bKind === 'swarm' || bKind === 'minion'
          ? 4
          : computeBulletPushFactor(
              actor.stats[StatIndex.BulletDamage] ?? 0,
              dmgMult,
              absFac
            );

      this.createProjectileEntity({
        ownerId: actor.id,
        team: actor.team,
        isPlayerOwned: actor.isPlayer,
        kind: bKind,
        colorHex: actor.colorHex,
        x: spawnX,
        z: spawnZ,
        y: spawnY,
        moveAngle: shotAngle,
        radius: bulletRadius,
        hp: metrics.bulletHealth * (b.bullet.health || 1),
        damagePerTick: metrics.bulletDamage * dmgMult,
        absorbtionFactor: absFac,
        pushFactor,
        baseSpeed: kin.baseSpeed,
        baseAccel: kin.baseAccel,
        lifeTicks,
        collisionEndTicks,
        canMoveThroughWalls: canTankMoveThroughWalls(actor.tankDef),
        barrelIndex: i,
        canControl: resolveCanControlDrones(b.canControlDrones),
        spinRate: actor.repelActive ? -0.1 : 0.1,
        subShootPos:
          bKind === 'minion'
            ? metrics.reloadTicks
            : bKind === 'skimmer'
              ? metrics.reloadTicks * 0.35
              : bKind === 'rocket'
                ? metrics.reloadTicks * 0.15
                : 0,
        ownerSubStats:
          bKind === 'skimmer' || bKind === 'rocket'
            ? {
                reloadTicks: metrics.reloadTicks,
                bulletSpeedStat: actor.stats[StatIndex.BulletSpeed] ?? 0,
                bulletDamageStat: actor.stats[StatIndex.BulletDamage] ?? 0,
                bulletHealth: metrics.bulletHealth,
                bulletDamage: metrics.bulletDamage,
              }
            : undefined,
      });

      if (slide) {
        slide.recoilOffset = Math.min(0.42, 0.16 + b.recoil * 0.03);
      }
      if (!actor.isDominator) {
        // Barrel.ts:153 -> addVelocity(angle + PI, recoil * 2) * DIEP_TO_WORLD
        const recoil = computeTankRecoilPerTick(b.recoil || 0);
        actor.vx -= sDirX * recoil;
        actor.vz -= sDirZ * recoil;
      }

      const distToPlayer = this.player
        ? Math.hypot(actor.x - this.player.x, actor.z - this.player.z)
        : 999;
      if (actor.isPlayer || distToPlayer < 32) {
        const moveDx = actor.x - actor.prevX;
        const moveDz = actor.z - actor.prevZ;
        this.spawnParticles(spawnX - moveDx, spawnY, spawnZ - moveDz, 0xffd27d, 3, 5, 0.55);
      }
      if (actor.isPlayer) {
        const isHeavy = b.width > 55 || b.recoil >= 6;
        soundEngine.playShoot(b.width / 42, isHeavy);
        if (isHeavy) {
          this.cameraTrauma = Math.min(0.45, this.cameraTrauma + 0.14);
        }
      }
    }

    return firedAny;
  }

  private stepTankActor(actor: TankActor): void {
    const metrics = computeTankMetrics(actor.tankDef, actor.stats, actor.level);

    // Sync world rig so muzzle tip sampling aligns with barrel positions
    actor.rig.root.position.set(actor.x, 0, actor.z);
    actor.rig.hullGroup.rotation.y = actor.hullYaw;
    actor.rig.turretPivot.rotation.y = actor.turretYaw;
    actor.rig.root.updateMatrixWorld(true);

    // Barrel ShootCycle (Barrel.ts)
    this.fireActorBarrels(actor, metrics);

    // Active Auto-Turrets (AutoTurret.ts & Addons.ts)
    if (actor.rig.autoTurretPivots.length > 0) {
      const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));
      const isMultiAuto = actor.rig.autoTurretPivots.length > 1;
      const autoDmgMult = isMultiAuto ? 0.4 : 0.3;
      const rotStep = actor.passiveRotation;
      if (isMultiAuto) {
        // Addons.ts:60 createAutoTurrets always rotates at +AI.PASSIVE_ROTATION (+0.01)
        actor.autoTurretAngle += PASSIVE_ROTATION_PER_TICK;
        if (actor.rig.autoTurretRotator) {
          actor.rig.autoTurretRotator.rotation.y = actor.autoTurretAngle;
        }
      }

      for (let i = 0; i < actor.rig.autoTurretPivots.length; i++) {
        const pivot = actor.rig.autoTurretPivots[i];
        const slide = actor.rig.autoTurretSlides[i];
        const localMountYaw = isMultiAuto ? (i * Math.PI * 2) / actor.rig.autoTurretPivots.length : 0;
        const mountWorldBase = isMultiAuto ? actor.autoTurretAngle : actor.turretYaw;
        const angleOff = mountWorldBase + localMountYaw;
        // Addons.ts:62 ROT_OFFSET = 0.8
        const pivotDist = isMultiAuto ? actor.radius * 0.8 : 0;
        const px = actor.x + Math.sin(angleOff) * pivotDist;
        const pz = actor.z + Math.cos(angleOff) * pivotDist;

        let tx = 0;
        let tz = 0;
        let hasTarget = false;

        const ownerRepelling = actor.repelActive || (actor.isPlayer && this.specialHeld);
        if (isMultiAuto && (actor.isFiringThisTick || ownerRepelling)) {
          const flip = ownerRepelling ? -1 : 1;
          const aimWorldYaw = actor.turretYaw + (flip < 0 ? Math.PI : 0);
          const diff = Math.abs(Math.atan2(Math.sin(aimWorldYaw - angleOff), Math.cos(aimWorldYaw - angleOff)));
          if (diff < Math.PI / 2) {
            tx = px + Math.sin(aimWorldYaw) * 28;
            tz = pz + Math.cos(aimWorldYaw) * 28;
            hasTarget = true;
          }
        }

        if (!hasTarget) {
          // AI.ts:159-200 + Addons.ts:68: closest hostile living entity (tank, boss, or shape) within 1700 diep units
          const autoTurretRange = AUTO_TURRET_VIEW_RANGE_DIEP * DIEP_TO_WORLD;
          const autoAimSpeed = (20 + (actor.stats[StatIndex.BulletSpeed] ?? 0) * 3) * 1.2 * DIEP_TO_WORLD;
          let bestDist = autoTurretRange;
          for (const t of allTanks) {
            if (t.id === actor.id || t.hp <= 0 || !areHostile(actor.team, t.team)) continue;
            if (isMultiAuto) {
              const candAng = Math.atan2(t.x - px, t.z - pz);
              const coneDiff = Math.abs(Math.atan2(Math.sin(candAng - angleOff), Math.cos(candAng - angleOff)));
              if (coneDiff >= Math.PI / 2) continue;
            }
            const d = Math.hypot(t.x - px, t.z - pz);
            if (d < bestDist) {
              bestDist = d;
              const pred = computeAiAimPrediction(px, pz, t.x, t.z, t.vx, t.vz, autoAimSpeed);
              tx = pred.x;
              tz = pred.z;
              hasTarget = true;
            }
          }
          if (this.boss && this.boss.hp > 0 && areHostile(actor.team, this.boss.team)) {
            let bossValid = true;
            if (isMultiAuto) {
              const candAng = Math.atan2(this.boss.x - px, this.boss.z - pz);
              const coneDiff = Math.abs(Math.atan2(Math.sin(candAng - angleOff), Math.cos(candAng - angleOff)));
              if (coneDiff >= Math.PI / 2) bossValid = false;
            }
            if (bossValid) {
              const d = Math.hypot(this.boss.x - px, this.boss.z - pz);
              if (d < bestDist) {
                bestDist = d;
                const pred = computeAiAimPrediction(
                  px,
                  pz,
                  this.boss.x,
                  this.boss.z,
                  this.boss.vx,
                  this.boss.vz,
                  autoAimSpeed
                );
                tx = pred.x;
                tz = pred.z;
                hasTarget = true;
              }
            }
          }
          if (areHostile(actor.team, 'neutral')) {
            for (const s of this.shapes) {
              if (s.hp <= 0) continue;
              if (isMultiAuto) {
                const candAng = Math.atan2(s.x - px, s.z - pz);
                const coneDiff = Math.abs(Math.atan2(Math.sin(candAng - angleOff), Math.cos(candAng - angleOff)));
                if (coneDiff >= Math.PI / 2) continue;
              }
              const d = Math.hypot(s.x - px, s.z - pz);
              if (d < bestDist) {
                bestDist = d;
                const pred = computeAiAimPrediction(px, pz, s.x, s.z, s.vx, s.vz, autoAimSpeed);
                tx = pred.x;
                tz = pred.z;
                hasTarget = true;
              }
            }
          }
        }

        if (actor.autoTurretShootPos[i] === undefined) {
          actor.autoTurretShootPos[i] = metrics.reloadTicks;
        }
        const autoCycle = stepShootCycleTick(
          actor.autoTurretShootPos[i],
          metrics.reloadTicks,
          0.01,
          hasTarget
        );
        actor.autoTurretShootPos[i] = autoCycle.nextPos;

        if (hasTarget) {
          const desiredWorldYaw = Math.atan2(tx - px, tz - pz);
          if (!isMultiAuto) {
            actor.passiveRotation =
              Math.random() < 0.5 ? PASSIVE_ROTATION_PER_TICK : -PASSIVE_ROTATION_PER_TICK;
            actor.autoTurretAngle = desiredWorldYaw;
          }
          const localDesiredYaw = desiredWorldYaw - mountWorldBase;
          // AutoTurret.ts:153,164 snaps directly to target angle
          pivot.rotation.y = localDesiredYaw;

          if (autoCycle.fired) {
            const fireYaw = mountWorldBase + pivot.rotation.y + computeBulletScatterOffset(1);
            const kin = computeProjectileTickKinematics(
              actor.stats[StatIndex.BulletSpeed] ?? 0,
              1.2,
              'bullet',
              1
            );
            const visualScale = actor.radius / 1.45;
            const diepScaleFactor = actor.isDominator ? DOMINATOR_RADIUS / 1.45 : metrics.scaleFactor;
            const bRadius =
              this.settings.scaleProfile === 'proportional'
                ? 0.13 * visualScale
                : (42 * 0.7 * 0.5) * DIEP_TO_WORLD * diepScaleFactor;
            // AutoTurret.ts:23 size: 55
            const fallbackMuzzleDist = 55 * diepScaleFactor * DIEP_TO_WORLD;
            let autoX = px + Math.sin(fireYaw) * fallbackMuzzleDist;
            let autoY = 1.88 * visualScale;
            let autoZ = pz + Math.cos(fireYaw) * fallbackMuzzleDist;
            if (slide) {
              slide.barrel.position.z = slide.baseZ;
              pivot.updateMatrixWorld(true);
              _v1.set(0, 0, slide.baseZ + slide.halfLen);
              pivot.localToWorld(_v1);
              autoX = _v1.x;
              autoY = _v1.y;
              autoZ = _v1.z;
            }
            this.createProjectileEntity({
              ownerId: actor.id,
              team: actor.team,
              isPlayerOwned: actor.isPlayer,
              kind: 'bullet',
              colorHex: actor.colorHex,
              x: autoX,
              z: autoZ,
              y: autoY,
              moveAngle: fireYaw,
              radius: bRadius,
              hp: metrics.bulletHealth,
              damagePerTick: metrics.bulletDamage * autoDmgMult,
              absorbtionFactor: 1,
              pushFactor: computeBulletPushFactor(
                actor.stats[StatIndex.BulletDamage] ?? 0,
                autoDmgMult,
                1
              ),
              baseSpeed: kin.baseSpeed,
              baseAccel: kin.baseAccel,
              lifeTicks: computeProjectileLifeTicks('bullet', 1),
              canMoveThroughWalls: canTankMoveThroughWalls(actor.tankDef),
              autoTurretIndex: i,
            });
            // AutoTurret.ts:27 exact recoil (0.3) applied to parent tank
            if (!actor.isDominator) {
              const autoRecoil = computeTankRecoilPerTick(0.3);
              actor.vx -= Math.sin(fireYaw) * autoRecoil;
              actor.vz -= Math.cos(fireYaw) * autoRecoil;
            }
            if (slide) slide.recoilOffset = 0.18;
          }
        } else {
          // Addons.ts:100 multi-auto turrets face radially outward when idle; AutoTurret.ts:78,159 centered turret rotates passively in world space only while idle
          if (!isMultiAuto) {
            actor.autoTurretAngle += rotStep;
          }
          pivot.rotation.y = isMultiAuto ? localMountYaw : actor.autoTurretAngle - actor.turretYaw;
        }
      }
    }

    // TankBody.ts:380-396 invisibility, spawn shield cancellation, and movement acceleration
    const moveMag = Math.hypot(actor.moveInputX, actor.moveInputZ);
    if (actor.tankDef.flags?.invisibility) {
      if (actor.isFiringThisTick) actor.visibility += actor.tankDef.visibilityRateShooting;
      if (moveMag > 0.01) actor.visibility += actor.tankDef.visibilityRateMoving;
      actor.visibility = Math.max(0, Math.min(1, actor.visibility - actor.tankDef.invisibilityRate));
    } else {
      actor.visibility = 1;
    }

    if (
      actor.hasSpawnShield &&
      (this.tickCount >= actor.spawnTick + DIEP_SPAWN_SHIELD_TICKS ||
        actor.isFiringThisTick ||
        moveMag > 0.01)
    ) {
      actor.hasSpawnShield = false;
      if (!(actor.isPlayer && this.godMode)) {
        actor.damageReduction = 1.0;
      }
    }

    if (!actor.isDominator) {
      const accel = actor.isArenaCloser
        ? ARENA_CLOSER_MOVE_SPEED_PER_TICK
        : metrics.moveAccelPerTick;
      actor.vx += actor.moveInputX * accel;
      actor.vz += actor.moveInputZ * accel;
    }
    actor.moveInputX = 0;
    actor.moveInputZ = 0;

    if (actor.flashTicks > 0) {
      actor.flashTicks -= 1;
    }
  }

  private stepTeamBaseGuards(): void {
    // Exact TeamBase.ts:70-78, Team2.ts:53-54, BaseDrones.ts:32-95:
    // 2TDM: 12 BaseDrones spawners spread along vertical strip, 2 drones each (24 total)
    // 4TDM/Domination: 1 BaseDrones spawner at base center, 12 drones total
    // BaseDrones uses reload: 0 and alwaysShoot: true (spawns immediately from game start up to cap)
    const is2Tdm = this.mode === '2tdm';
    const spawnerCount = is2Tdm ? 12 : 1;
    const maxPerSpawner = is2Tdm ? 2 : 12;

    for (let bi = 0; bi < this.teamBases.length; bi++) {
      const base = this.teamBases[bi];
      const ownerId = -(bi + 1);
      for (let si = 0; si < spawnerCount; si++) {
        let count = 0;
        for (let pi = 0; pi < this.projectiles.length; pi++) {
          const pr = this.projectiles[pi];
          // Drone.ts:76,85-86: keep counting deleting BaseDrones until removed from this.projectiles
          if (pr.ownerId === ownerId && pr.barrelIndex === si) {
            count++;
          }
        }
        if (count >= maxPerSpawner) continue;

        const homeX = base.x;
        const homeZ = is2Tdm ? base.d * ((si + 1) / (spawnerCount + 1)) - base.d * 0.5 : base.z;
        const launchAngle = Math.random() * Math.PI * 2;
        const spawnPos = computeBaseDroneSpawnPosition(homeX, homeZ, launchAngle);
        const kin = computeProjectileTickKinematics(0, 2.7, 'drone', 1); // BaseDrones.ts:50
        this.createProjectileEntity({
          ownerId,
          team: base.team,
          isPlayerOwned: false,
          kind: 'drone',
          colorHex: base.colorHex,
          x: spawnPos.x,
          z: spawnPos.z,
          y: 1.25,
          moveAngle: launchAngle,
          radius: (42 / 2) * DIEP_TO_WORLD, // BaseDrones.ts:36 width: 42, sizeRatio: 1
          hp: 2000, // health: 1000 * 2
          damagePerTick: 7,
          absorbtionFactor: 1,
          pushFactor: 4,
          baseSpeed: kin.baseSpeed,
          baseAccel: kin.baseAccel,
          lifeTicks: Infinity,
          barrelIndex: si,
          baseHomeX: homeX,
          baseHomeZ: homeZ,
        });
      }
    }
  }

  private stepProjectiles(): void {
    const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));

    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.hp <= 0) continue;

      // Trap.ts:42,54 swap collision flags at collisionEndTicks
      if (p.kind === 'trap' && this.tickCount - p.spawnTick >= p.collisionEndTicks) {
        p.onlySameOwnerCollision = false;
        p.noOwnTeamCollision = true;
      }

      let effectiveAccel = p.baseAccel;
      let usePosAngle = false;

      if (p.kind === 'drone' || p.kind === 'necrodrone' || p.kind === 'swarm' || p.kind === 'minion') {
        usePosAngle = p.kind !== 'minion';
        const isBossDrone = Boolean(this.boss && p.ownerId === this.boss.id);
        const owner = p.ownerId > 0 && !isBossDrone ? this.findTankById(p.ownerId) : null;
        if (
          (isBossDrone && (!this.boss || this.boss.hp <= 0)) ||
          (p.ownerId > 0 && !isBossDrone && (!owner || owner.hp <= 0))
        ) {
          this.beginProjectileDeletion(p);
          continue;
        }

        if (p.ownerId < 0) {
          // Exact Drone.ts:55,82-109 + BaseDrones.ts:58 + AI.ts:151-198 (viewRange = 900, owner size = 50)
          const homeBase = this.teamBases[-(p.ownerId + 1)];
          const homeX = p.baseHomeX ?? homeBase?.x ?? 0;
          const homeZ = p.baseHomeZ ?? homeBase?.z ?? 0;
          const viewRange = DRONE_VIEW_RANGE_DIEP * DIEP_TO_WORLD;
          let bestDistSq = viewRange * viewRange;
          let targetX: number | null = null;
          let targetZ: number | null = null;
          for (const t of allTanks) {
            if (t.hp <= 0 || !areHostile(p.team, t.team)) continue;
            if (!isTargetWithinCircularRange(t.x, t.z, homeX, homeZ, viewRange)) continue;
            const dDroneSq = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
            if (dDroneSq < bestDistSq) {
              bestDistSq = dDroneSq;
              targetX = t.x;
              targetZ = t.z;
            }
          }
          if (this.boss && this.boss.hp > 0 && areHostile(p.team, this.boss.team)) {
            if (isTargetWithinCircularRange(this.boss.x, this.boss.z, homeX, homeZ, viewRange)) {
              const dDroneSq = (this.boss.x - p.x) ** 2 + (this.boss.z - p.z) ** 2;
              if (dDroneSq < bestDistSq) {
                bestDistSq = dDroneSq;
                targetX = this.boss.x;
                targetZ = this.boss.z;
              }
            }
          }
          for (const s of this.shapes) {
            if (s.hp <= 0) continue;
            if (!isTargetWithinCircularRange(s.x, s.z, homeX, homeZ, viewRange)) continue;
            const dDroneSq = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
            if (dDroneSq < bestDistSq) {
              bestDistSq = dDroneSq;
              targetX = s.x;
              targetZ = s.z;
            }
          }
          if (targetX !== null && targetZ !== null) {
            p.droneRestCycle = false;
            p.posAngle = Math.atan2(targetX - p.x, targetZ - p.z);
          } else {
            const rest = stepDroneIdleRest(
              p.x,
              p.z,
              homeX,
              homeZ,
              50 * DIEP_TO_WORLD,
              p.baseAccel,
              p.posAngle,
              p.droneRestCycle !== false
            );
            p.posAngle = rest.posAngle;
            effectiveAccel = rest.effectiveAccel;
            p.droneRestCycle = rest.restCycle;
          }
        } else if (isBossDrone && this.boss) {
          // AbstractBoss.ts:129 viewRange=2000 (boss controls drones via leftclick) + Drone.ts:82-109 idle resting cycle
          const bossViewRange = 2000 * DIEP_TO_WORLD;
          let bestDist = bossViewRange;
          let targetX: number | null = null;
          let targetZ: number | null = null;
          for (const t of allTanks) {
            if (t.hp <= 0 || !areHostile(this.boss.team, t.team)) continue;
            const dBoss = Math.hypot(t.x - this.boss.x, t.z - this.boss.z);
            if (dBoss < bestDist) {
              bestDist = dBoss;
              targetX = t.x;
              targetZ = t.z;
            }
          }
          if (this.boss.team === 'none') {
            // Fallen Overlord (team='none') AI targets any non-same-team entity (including neutral shapes) within 2000
            for (const s of this.shapes) {
              if (s.hp <= 0) continue;
              const dBoss = Math.hypot(s.x - this.boss.x, s.z - this.boss.z);
              if (dBoss < bestDist) {
                bestDist = dBoss;
                targetX = s.x;
                targetZ = s.z;
              }
            }
          }
          if (targetX !== null && targetZ !== null) {
            p.droneRestCycle = false;
            p.posAngle = Math.atan2(targetX - p.x, targetZ - p.z);
          } else {
            const rest = stepDroneIdleRest(
              p.x,
              p.z,
              this.boss.x,
              this.boss.z,
              this.boss.radius,
              p.baseAccel,
              p.posAngle,
              p.droneRestCycle !== false
            );
            p.posAngle = rest.posAngle;
            effectiveAccel = rest.effectiveAccel;
            p.droneRestCycle = rest.restCycle;
          }
        } else if (owner && owner.hp > 0) {
          const canControl = p.canControl !== false;
          const hasAimJoy = this.aimJoyActive && Math.hypot(this.aimJoyX, this.aimJoyY) > 0.08;
          const playerAutoAimDrones =
            owner.isPlayer && this.autoAim && !hasAimJoy && !this.autoSpin && !owner.repelActive;
          const usingAI =
            !canControl || playerAutoAimDrones || (!owner.isFiringThisTick && !owner.repelActive);

          let goalX = p.x;
          let goalZ = p.z;
          let idleState = false;

          if (!usingAI) {
            p.droneRestCycle = false;
            p.droneTargetId = null;
            p.droneTargetKind = null;
            if (owner.isPlayer) {
              const playerAimAngle = hasAimJoy ? owner.turretYaw : this.aimYaw;
              const goalDist = computePlayerDroneGoalDistance(this.aimPitch);
              goalX = owner.x + Math.sin(playerAimAngle) * goalDist;
              goalZ = owner.z + Math.cos(playerAimAngle) * goalDist;
            } else {
              goalX = owner.aiTargetX;
              goalZ = owner.aiTargetZ;
            }
            p.posAngle = Math.atan2(goalX - p.x, goalZ - p.z);
            if (canControl && owner.repelActive) {
              p.posAngle += Math.PI;
            }
          } else if (playerAutoAimDrones) {
            p.droneTargetId = null;
            p.droneTargetKind = null;
            if (this.playerAutoAimTarget) {
              p.droneRestCycle = false;
              goalX = this.playerAutoAimTarget.x;
              goalZ = this.playerAutoAimTarget.z;
              p.posAngle = Math.atan2(goalX - p.x, goalZ - p.z);
            } else {
              idleState = true;
              const rest = stepDroneIdleRest(
                p.x,
                p.z,
                owner.x,
                owner.z,
                owner.radius,
                p.baseAccel,
                p.posAngle,
                p.droneRestCycle !== false
              );
              p.posAngle = rest.posAngle;
              effectiveAccel = rest.effectiveAccel;
              p.droneRestCycle = rest.restCycle;
            }
          } else {
            // AI.ts:145,154-196 + Drone.ts:56 (viewRange 900; Swarm 2000)
            // NecromancerSquare.ts:37-38 replaces AI with no owner-range targetFilter
            const viewRange = (p.kind === 'swarm' ? 2000 : 900) * DIEP_TO_WORLD;
            const isNecro = p.kind === 'necrodrone';
            const isInOwnerRange = (tx: number, tz: number, maxR: number) =>
              isNecro
                ? Math.abs(tx - owner.x) <= maxR && Math.abs(tz - owner.z) <= maxR
                : (tx - owner.x) ** 2 + (tz - owner.z) ** 2 <= maxR * maxR;
            const isStickyValid = (tx: number, tz: number) =>
              isNecro
                ? (tx - p.x) ** 2 + (tz - p.z) ** 2 < viewRange * viewRange * 2
                : isStickyDroneTargetValid(tx, tz, owner.x, owner.z, p.x, p.z, viewRange);

            let targetX: number | null = null;
            let targetZ: number | null = null;

            if (p.droneTargetId != null && p.droneTargetKind) {
              if (p.droneTargetKind === 'tank') {
                const prevT = allTanks.find((t) => t.id === p.droneTargetId);
                if (
                  prevT &&
                  prevT.hp > 0 &&
                  areHostile(owner.team, prevT.team) &&
                  isStickyValid(prevT.x, prevT.z)
                ) {
                  targetX = prevT.x;
                  targetZ = prevT.z;
                }
              } else if (p.droneTargetKind === 'boss') {
                if (
                  this.boss &&
                  this.boss.id === p.droneTargetId &&
                  this.boss.hp > 0 &&
                  areHostile(owner.team, this.boss.team) &&
                  isStickyValid(this.boss.x, this.boss.z)
                ) {
                  targetX = this.boss.x;
                  targetZ = this.boss.z;
                }
              } else if (p.droneTargetKind === 'shape') {
                const prevS = this.shapes.find((s) => s.id === p.droneTargetId);
                if (prevS && prevS.hp > 0 && isStickyValid(prevS.x, prevS.z)) {
                  targetX = prevS.x;
                  targetZ = prevS.z;
                }
              }
            }

            if (targetX === null) {
              p.droneTargetId = null;
              p.droneTargetKind = null;
              let bestDistSq = viewRange * viewRange;

              for (const t of allTanks) {
                if (t.id === owner.id || t.hp <= 0 || !areHostile(owner.team, t.team)) continue;
                if (!isInOwnerRange(t.x, t.z, viewRange)) continue;
                const dSq = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  targetX = t.x;
                  targetZ = t.z;
                  p.droneTargetId = t.id;
                  p.droneTargetKind = 'tank';
                }
              }

              if (
                this.boss &&
                this.boss.hp > 0 &&
                areHostile(owner.team, this.boss.team) &&
                isInOwnerRange(this.boss.x, this.boss.z, viewRange)
              ) {
                const dSq = (this.boss.x - p.x) ** 2 + (this.boss.z - p.z) ** 2;
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  targetX = this.boss.x;
                  targetZ = this.boss.z;
                  p.droneTargetId = this.boss.id;
                  p.droneTargetKind = 'boss';
                }
              }

              for (const s of this.shapes) {
                if (s.hp <= 0 || !isInOwnerRange(s.x, s.z, viewRange)) continue;
                const dSq = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
                if (dSq < bestDistSq) {
                  bestDistSq = dSq;
                  targetX = s.x;
                  targetZ = s.z;
                  p.droneTargetId = s.id;
                  p.droneTargetKind = 'shape';
                }
              }
            }

            if (targetX !== null && targetZ !== null) {
              p.droneRestCycle = false;
              goalX = targetX;
              goalZ = targetZ;
              p.posAngle = Math.atan2(goalX - p.x, goalZ - p.z);
            } else {
              // Drone.ts:82-109 MAX_RESTING_RADIUS = (400 * DIEP_TO_WORLD)^2
              idleState = true;
              const rest = stepDroneIdleRest(
                p.x,
                p.z,
                owner.x,
                owner.z,
                owner.radius,
                p.baseAccel,
                p.posAngle,
                p.droneRestCycle !== false
              );
              p.posAngle = rest.posAngle;
              effectiveAccel = rest.effectiveAccel;
              p.droneRestCycle = rest.restCycle;
            }
          }

          // Minion.ts:51,76-89 FOCUS_RADIUS = (800 * DIEP_TO_WORLD)^2
          if (p.kind === 'minion') {
            if (idleState) {
              p.moveAngle = p.posAngle;
              p.subShootPos = stepShootCycleTick(
                p.subShootPos,
                owner.reloadTicksCache,
                0,
                false
              ).nextPos;
            } else {
              const focusSq = (800 * DIEP_TO_WORLD) ** 2;
              const distSq = (goalX - p.x) ** 2 + (goalZ - p.z) ** 2;
              if (distSq < focusSq / 7) {
                p.moveAngle = p.posAngle + Math.PI;
              } else if (distSq < focusSq) {
                p.moveAngle = p.posAngle + Math.PI / 2;
              } else {
                p.moveAngle = p.posAngle;
              }

              const minionCycle = stepShootCycleTick(
                p.subShootPos,
                owner.reloadTicksCache,
                0,
                true
              );
              p.subShootPos = minionCycle.nextPos;
              if (minionCycle.fired) {
                const ownerMetrics = computeTankMetrics(owner.tankDef, owner.stats, owner.level);
                const kin = computeProjectileTickKinematics(
                  owner.stats[StatIndex.BulletSpeed] ?? 0,
                  0.8,
                  'bullet',
                  1
                );
                const fireAng = p.posAngle + computeBulletScatterOffset(1);
                const minionRecoil = computeTankRecoilPerTick(1); // Minion.ts:38 recoil: 1
                p.vx -= Math.sin(fireAng) * minionRecoil;
                p.vz -= Math.cos(fireAng) * minionRecoil;
                const minionMuzzleOffset = computeSubProjectileSpawnOffset(p.radius, 85); // Minion.ts:34,82 size: 85
                this.createProjectileEntity({
                  ownerId: owner.id,
                  team: owner.team,
                  isPlayerOwned: owner.isPlayer,
                  kind: 'bullet',
                  colorHex: p.colorHex,
                  x: p.x + Math.sin(fireAng) * minionMuzzleOffset,
                  z: p.z + Math.cos(fireAng) * minionMuzzleOffset,
                  y: p.mesh.position.y,
                  moveAngle: fireAng,
                  radius: p.radius * (50.4 / 100), // Minion.ts:35,58 width: 50.4 * (size/50) -> size * 0.504
                  hp: ownerMetrics.bulletHealth * 0.4,
                  damagePerTick: ownerMetrics.bulletDamage * 0.4,
                  absorbtionFactor: 1,
                  pushFactor: computeBulletPushFactor(
                    owner.stats[StatIndex.BulletDamage] ?? 0,
                    0.4,
                    1
                  ),
                  baseSpeed: kin.baseSpeed,
                  baseAccel: kin.baseAccel,
                  lifeTicks: computeProjectileLifeTicks('bullet', 1),
                  canMoveThroughWalls: p.canMoveThroughWalls,
                });
              }
            }
          }
        }
      } else if (p.kind === 'skimmer') {
        p.posAngle += p.spinRate ?? 0.1;
        const owner = p.ownerId > 0 ? this.findTankById(p.ownerId) : null;
        const liveMetrics = owner ? computeTankMetrics(owner.tankDef, owner.stats, owner.level) : null;
        const subOwner = resolveSubProjectileOwnerSnapshot(
          owner && liveMetrics
            ? {
                reloadTicks: owner.reloadTicksCache,
                bulletSpeedStat: owner.stats[StatIndex.BulletSpeed] ?? 0,
                bulletDamageStat: owner.stats[StatIndex.BulletDamage] ?? 0,
                bulletHealth: liveMetrics.bulletHealth,
                bulletDamage: liveMetrics.bulletDamage,
              }
            : null,
          p.ownerSubStats
        );
        const sideReload = subOwner.reloadTicks * 0.35;
        const skimmerCycle = stepShootCycleTick(p.subShootPos, sideReload, 0, true);
        p.subShootPos = skimmerCycle.nextPos;
        if (skimmerCycle.fired) {
          const subHp = subOwner.bulletHealth * 0.3;
          const subDmg = subOwner.bulletDamage * 0.6;
          const subLife = computeProjectileLifeTicks('bullet', 0.25);
          for (const side of [0, Math.PI]) {
            const kin = computeProjectileTickKinematics(subOwner.bulletSpeedStat, 1.1, 'bullet', 1);
            const subAngle = p.posAngle + side + computeBulletScatterOffset(1);
            const skimmerMuzzleOffset = computeSubProjectileSpawnOffset(p.radius, 70); // Skimmer.ts:34,79 size: 70
            this.createProjectileEntity({
              ownerId: p.ownerId,
              team: p.team,
              isPlayerOwned: p.isPlayerOwned,
              kind: 'bullet',
              colorHex: p.colorHex,
              x: p.x + Math.sin(subAngle) * skimmerMuzzleOffset,
              z: p.z + Math.cos(subAngle) * skimmerMuzzleOffset,
              y: p.mesh.position.y,
              moveAngle: subAngle,
              radius:
                this.settings.scaleProfile === 'proportional'
                  ? 42 * 0.0185 * 0.48
                  : (42 / 2) * DIEP_TO_WORLD, // Skimmer.ts:35,66 unscaled width: 42
              hp: subHp,
              damagePerTick: subDmg,
              absorbtionFactor: 1,
              pushFactor: computeBulletPushFactor(subOwner.bulletDamageStat, 0.6, 1),
              baseSpeed: kin.baseSpeed,
              baseAccel: kin.baseAccel,
              lifeTicks: subLife,
              canMoveThroughWalls: p.canMoveThroughWalls,
            });
          }
        }
      } else if (p.kind === 'rocket') {
        const owner = p.ownerId > 0 ? this.findTankById(p.ownerId) : null;
        const liveMetrics = owner ? computeTankMetrics(owner.tankDef, owner.stats, owner.level) : null;
        const subOwner = resolveSubProjectileOwnerSnapshot(
          owner && liveMetrics
            ? {
                reloadTicks: owner.reloadTicksCache,
                bulletSpeedStat: owner.stats[StatIndex.BulletSpeed] ?? 0,
                bulletDamageStat: owner.stats[StatIndex.BulletDamage] ?? 0,
                bulletHealth: liveMetrics.bulletHealth,
                bulletDamage: liveMetrics.bulletDamage,
              }
            : null,
          p.ownerSubStats
        );
        if (this.tickCount - p.spawnTick >= subOwner.reloadTicks) {
          const rocketReload = subOwner.reloadTicks * 0.15;
          const rocketCycle = stepShootCycleTick(p.subShootPos, rocketReload, 0, true);
          p.subShootPos = rocketCycle.nextPos;
          if (rocketCycle.fired) {
            const kin = computeProjectileTickKinematics(subOwner.bulletSpeedStat, 1.5, 'bullet', 5);
            const rearAngle = p.posAngle + Math.PI + computeBulletScatterOffset(5);
            const thrust = computeTankRecoilPerTick(3.3);
            p.vx -= Math.sin(rearAngle) * thrust;
            p.vz -= Math.cos(rearAngle) * thrust;
            const rocketMuzzleOffset = computeSubProjectileSpawnOffset(p.radius, 70); // Rocket.ts:34,71 size: 70
            this.createProjectileEntity({
              ownerId: p.ownerId,
              team: p.team,
              isPlayerOwned: p.isPlayerOwned,
              kind: 'bullet',
              colorHex: p.colorHex,
              x: p.x + Math.sin(rearAngle) * rocketMuzzleOffset,
              z: p.z + Math.cos(rearAngle) * rocketMuzzleOffset,
              y: p.mesh.position.y,
              moveAngle: rearAngle,
              radius:
                this.settings.scaleProfile === 'proportional'
                  ? 36 * 0.0185 * 0.48
                  : (36 / 2) * DIEP_TO_WORLD, // Rocket.ts:35,62 unscaled width: 36
              hp: subOwner.bulletHealth * 0.3,
              damagePerTick: subOwner.bulletDamage * 0.6,
              absorbtionFactor: 1,
              pushFactor: computeBulletPushFactor(subOwner.bulletDamageStat, 0.6, 1),
              baseSpeed: kin.baseSpeed,
              baseAccel: kin.baseAccel,
              lifeTicks: computeProjectileLifeTicks('bullet', 0.1),
              canMoveThroughWalls: p.canMoveThroughWalls,
            });
          }
        }
      }

      // Bullet.ts:113-114 exact launch (always movementAngle) & maintainVelocity (usePosAngle ? posAngle : movementAngle)
      // When BulletSpawnMode === 'instant' ('No Wait'), baseSpeed was already applied on spawnTick so skip the spawnTick + 1 burst.
      const driveAngle = resolveProjectileDriveAngle(
        this.tickCount,
        p.spawnTick,
        p.moveAngle,
        p.posAngle,
        usePosAngle
      );
      if (!p.launchedOnSpawn && this.tickCount === p.spawnTick + 1) {
        p.vx += Math.sin(driveAngle) * p.baseSpeed;
        p.vz += Math.cos(driveAngle) * p.baseSpeed;
      } else if (effectiveAccel > 0) {
        p.vx += Math.sin(driveAngle) * effectiveAccel * 0.1;
        p.vz += Math.cos(driveAngle) * effectiveAccel * 0.1;
      }
    }
  }

  private stepShapes(): void {
    const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));
    const crasherViewRange = CRASHER_VIEW_RANGE_DIEP * DIEP_TO_WORLD;

    for (const s of this.shapes) {
      if (s.hp <= 0 || s.deletingFrame !== null) continue;
      if (s.flashTicks > 0) {
        s.flashTicks -= 1;
      }

      if (s.kind === 'crasher') {
        // Crasher.ts:59-61 (_findTargetInterval = tps = 25) + AI.ts:129-198 (sticky target within viewRange * SQRT2)
        const isValidCrasherTank = (t: TankActor): boolean =>
          t.hp > 0 && areHostile(s.team, t.team);

        let target: { id: number; x: number; z: number } | null = null;
        if (s.aiTargetId !== null) {
          if (
            this.boss &&
            this.boss.id === s.aiTargetId &&
            this.boss.hp > 0 &&
            areHostile(s.team, this.boss.team)
          ) {
            target = this.boss;
          } else {
            const existing = allTanks.find((t) => t.id === s.aiTargetId) ?? null;
            if (existing && isValidCrasherTank(existing)) {
              target = existing;
            } else {
              s.aiTargetId = null;
            }
          }
        }

        if (s.aiTimerTicks > 0) {
          s.aiTimerTicks -= 1;
        } else {
          s.aiTimerTicks = DIEP_TPS - 1;
          const keepSticky =
            target !== null &&
            (target.x - s.x) ** 2 + (target.z - s.z) ** 2 < crasherViewRange * crasherViewRange * 2;
          if (!keepSticky) {
            target = null;
            let bestDist = crasherViewRange;
            for (const t of allTanks) {
              if (!isValidCrasherTank(t)) continue;
              const d = Math.hypot(t.x - s.x, t.z - s.z);
              if (d < bestDist) {
                bestDist = d;
                target = t;
              }
            }
            if (this.boss && this.boss.hp > 0 && areHostile(s.team, this.boss.team)) {
              const d = Math.hypot(this.boss.x - s.x, this.boss.z - s.z);
              if (d < bestDist) {
                bestDist = d;
                target = this.boss;
              }
            }
            s.aiTargetId = target ? target.id : null;
          }
        }

        if (target && Math.hypot(target.x - s.x, target.z - s.z) > 0.1) {
          s.doIdleRotate = false;
          s.rotY = Math.atan2(target.x - s.x, target.z - s.z);
          s.vx += Math.sin(s.rotY) * s.targettingSpeedPerTick;
          s.vz += Math.cos(s.rotY) * s.targettingSpeedPerTick;
          continue;
        }
        s.doIdleRotate = true;
      }

      // AbstractShape.ts:94-125 idle rotation, orbit drift, and TURN_TIMEOUT=300 border turn-back
      if (s.doIdleRotate) {
        s.rotY += s.rotRate;
      }

      const startTurnTo = (targetAngle: number) => {
        const diff = Math.abs(
          Math.atan2(Math.sin(s.orbitAngle - targetAngle), Math.cos(s.orbitAngle - targetAngle))
        );
        if (diff < 0.2) return;
        s.targetTurningAngle = targetAngle;
        s.isTurning = SHAPE_TURN_TIMEOUT;
      };

      if (s.isTurning === 0) {
        const borderAngle = computeShapeBorderTurnAngle(s.x, s.z, this.arenaHalf, s.orbitRate);
        if (borderAngle !== null) {
          startTurnTo(borderAngle);
        }
      }

      s.orbitAngle += s.orbitRate + (s.isTurning === SHAPE_TURN_TIMEOUT ? s.orbitRate * 10 : 0);
      if (s.isTurning === SHAPE_TURN_TIMEOUT) {
        const diff = Math.abs(
          Math.atan2(
            Math.sin(s.orbitAngle - s.targetTurningAngle),
            Math.cos(s.orbitAngle - s.targetTurningAngle)
          )
        );
        if (diff < 0.2) {
          s.isTurning -= 1;
        }
      } else if (s.isTurning > 0) {
        s.isTurning -= 1;
      }

      s.vx += Math.sin(s.orbitAngle) * s.shapeVelocityPerTick * 0.1;
      s.vz += Math.cos(s.orbitAngle) * s.shapeVelocityPerTick * 0.1;
    }
  }

  private stepBoss(): void {
    const boss = this.boss;
    if (!boss || boss.hp <= 0 || boss.deletingFrame !== null) return;

    if (boss.flashTicks > 0) {
      boss.flashTicks -= 1;
    }

    const spec = getBossSpec(boss.kind, this.mode);
    const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));
    // Defender.ts:76 body ai.viewRange = 0; Defender MountedTurret AutoTurret viewRange = 1700
    const aggroRange =
      (boss.kind === 'defender' ? AUTO_TURRET_VIEW_RANGE_DIEP : 2000) * DIEP_TO_WORLD;
    let targetEntity: { x: number; z: number; vx: number; vz: number } | null = null;
    let targetDist = aggroRange;

    for (const t of allTanks) {
      if (t.hp <= 0 || !areHostile(boss.team, t.team)) continue;
      const d = Math.hypot(t.x - boss.x, t.z - boss.z);
      if (d < targetDist) {
        targetDist = d;
        targetEntity = t;
      }
    }
    if (boss.team === 'none') {
      // Fallen Booster (team='none') AI also engages neutral shapes within 2000 (AbstractBoss.ts:122,129 + AI.ts:178)
      for (const s of this.shapes) {
        if (s.hp <= 0) continue;
        const d = Math.hypot(s.x - boss.x, s.z - boss.z);
        if (d < targetDist) {
          targetDist = d;
          targetEntity = s;
        }
      }
    }

    // AbstractBoss.ts:20-65 counter-clockwise 4-corner arena patrol (or direct pursuit for Fallen Booster with target)
    let cornerGoal = getBossPatrolCornerCoords(boss.patrolCorner, this.arenaHalf);
    let goalX = cornerGoal.x;
    let goalZ = cornerGoal.z;

    const cornerSwitchDist = 300 * DIEP_TO_WORLD;
    if (Math.hypot(goalX - boss.x, goalZ - boss.z) < cornerSwitchDist) {
      boss.patrolCorner = (boss.patrolCorner + 1) % 4;
      cornerGoal = getBossPatrolCornerCoords(boss.patrolCorner, this.arenaHalf);
      goalX = cornerGoal.x;
      goalZ = cornerGoal.z;
    }

    if (boss.kind === 'fallenBooster' && targetEntity) {
      goalX = targetEntity.x;
      goalZ = targetEntity.z;
    }

    const moveAngle = Math.atan2(goalX - boss.x, goalZ - boss.z);
    boss.vx += Math.sin(moveAngle) * boss.movementSpeedPerTick;
    boss.vz += Math.cos(moveAngle) * boss.movementSpeedPerTick;

    // Guardian.ts:78 faces movement; FallenBooster.ts:51-54 faces target/movement; others spin passively
    if (boss.kind === 'fallenBooster') {
      boss.rotY = targetEntity
        ? Math.atan2(targetEntity.x - boss.x, targetEntity.z - boss.z)
        : moveAngle;
    } else if (boss.kind === 'guardian') {
      boss.rotY = moveAngle;
    } else {
      boss.rotY += boss.passiveRotation;
    }

    // Fire/spawn boss weaponry with exact GitHub Barrel.ShootCycle & Bullet/Trap/Drone stats
    if (boss.kind === 'defender') {
      const trapReload = boss.reloadTicks * 5;
      for (let i = 0; i < 3; i++) {
        const trapCycle = stepShootCycleTick(
          boss.barrelShootPos[i] ?? trapReload,
          trapReload,
          0,
          true
        );
        boss.barrelShootPos[i] = trapCycle.nextPos;
        if (!trapCycle.fired) continue;

        const trapLife = computeProjectileLifeTicks('trap', 8);
        const trapCollEnd = computeTrapCollisionEndTicks(8);
        const kin = computeProjectileTickKinematics(0, 5, 'trap', 1);
        const trapAngle =
          boss.rotY + Math.PI / 3 + i * ((Math.PI * 2) / 3) + computeBulletScatterOffset(1);
        const trapRecoil = computeTankRecoilPerTick(2);
        boss.vx -= Math.sin(trapAngle) * trapRecoil;
        boss.vz -= Math.cos(trapAngle) * trapRecoil;

        const trapSpawnDist = 120 * DIEP_TO_WORLD; // Defender.ts:54 TrapperDefinition.size = 120
        this.createProjectileEntity({
          ownerId: boss.id,
          team: boss.team,
          isPlayerOwned: false,
          kind: 'trap',
          colorHex: 0xffe869, // Defender.ts:59 color: Color.Neutral (0xffe869)
          x: boss.x + Math.sin(trapAngle) * trapSpawnDist,
          z: boss.z + Math.cos(trapAngle) * trapSpawnDist,
          y: 1.88,
          moveAngle: trapAngle,
          radius: (71.4 / 2) * 0.8 * DIEP_TO_WORLD, // Defender.ts:55,63 width: 71.4, sizeRatio: 0.8
          hp: 25, // 2 * 12.5
          damagePerTick: 28, // 7 * 4
          absorbtionFactor: 1,
          pushFactor: computeBulletPushFactor(0, 4, 1), // Defender.ts:65 bullet.damage: 4
          baseSpeed: kin.baseSpeed,
          baseAccel: kin.baseAccel,
          lifeTicks: trapLife,
          collisionEndTicks: trapCollEnd,
        });
      }

      // Defender.ts:90,96-116 3 independent MountedTurret AutoTurret entities at 60 diep units from center, each with its own AI (viewRange 1700) & ShootCycle
      const bulletLife = computeProjectileLifeTicks('bullet', 1);
      const defMountDist = 60 * DIEP_TO_WORLD; // Defender.ts:97,112-113
      const defTurretViewRange = AUTO_TURRET_VIEW_RANGE_DIEP * DIEP_TO_WORLD; // AutoTurret.ts / AI.ts viewRange = 1700
      const defTurretMuzzleDist = 55 * DIEP_TO_WORLD; // AutoTurret.ts:23 size: 55
      const defTurretAimSpeed = 20 * 2.46 * DIEP_TO_WORLD; // Defender.ts:39 + AutoTurret.ts:134
      const defTurretRecoil = computeTankRecoilPerTick(0.3); // AutoTurretDefinition.recoil = 0.3
      for (let i = 0; i < 3; i++) {
        const mountAng = boss.rotY + i * ((Math.PI * 2) / 3);
        const tx = boss.x + Math.sin(mountAng) * defMountDist;
        const tz = boss.z + Math.cos(mountAng) * defMountDist;

        let turretTarget: { x: number; z: number; vx: number; vz: number } | null = null;
        let turretBestDist = defTurretViewRange;
        for (const t of allTanks) {
          if (t.hp <= 0 || !areHostile(boss.team, t.team)) continue;
          const d = Math.hypot(t.x - tx, t.z - tz);
          if (d < turretBestDist) {
            turretBestDist = d;
            turretTarget = t;
          }
        }
        if (
          this.boss &&
          this.boss.id !== boss.id &&
          this.boss.hp > 0 &&
          areHostile(boss.team, this.boss.team)
        ) {
          const d = Math.hypot(this.boss.x - tx, this.boss.z - tz);
          if (d < turretBestDist) {
            turretBestDist = d;
            turretTarget = this.boss;
          }
        }
        for (const s of this.shapes) {
          if (s.hp <= 0 || s.deletingFrame !== null) continue;
          const d = Math.hypot(s.x - tx, s.z - tz);
          if (d < turretBestDist) {
            turretBestDist = d;
            turretTarget = s;
          }
        }

        const defTurretCycle = stepShootCycleTick(
          boss.autoTurretShootPos[i] ?? boss.reloadTicks,
          boss.reloadTicks,
          0.01,
          Boolean(turretTarget)
        );
        boss.autoTurretShootPos[i] = defTurretCycle.nextPos;

        const defPivot = boss.mesh.getObjectByName(`defenderTurret_${i}`);
        boss.prevAutoTurretAngles[i] = boss.autoTurretAngles[i] ?? 0;
        if (turretTarget) {
          const pred = computeAiAimPrediction(
            tx,
            tz,
            turretTarget.x,
            turretTarget.z,
            turretTarget.vx,
            turretTarget.vz,
            defTurretAimSpeed
          );
          const baseAtAngle = Math.atan2(pred.x - tx, pred.z - tz);
          const nextTurret = stepMountedAutoTurretAngle(
            boss.autoTurretAngles[i] ?? 0,
            boss.autoTurretPassiveRot[i] ?? PASSIVE_ROTATION_PER_TICK,
            baseAtAngle
          );
          boss.autoTurretAngles[i] = nextTurret.worldAngle;
          boss.autoTurretPassiveRot[i] = nextTurret.passiveRotation;
          if (defPivot) {
            defPivot.rotation.y = boss.autoTurretAngles[i] - boss.rotY;
          }
          if (defTurretCycle.fired) {
            const atAngle = baseAtAngle + computeBulletScatterOffset(1);
            const kin = computeProjectileTickKinematics(0, 2.46, 'bullet', 1);
            boss.vx -= Math.sin(atAngle) * defTurretRecoil;
            boss.vz -= Math.cos(atAngle) * defTurretRecoil;
            this.createProjectileEntity({
              ownerId: boss.id,
              team: boss.team,
              isPlayerOwned: false,
              kind: 'bullet',
              colorHex: 0xffe869,
              x: tx + Math.sin(atAngle) * defTurretMuzzleDist,
              z: tz + Math.cos(atAngle) * defTurretMuzzleDist,
              y: 2.15,
              moveAngle: atAngle,
              radius: ((42 * 0.7) / 2) * DIEP_TO_WORLD, // Defender.ts:36 AutoTurret width: 29.4, sizeRatio: 1
              hp: 11.5, // 2 * 5.75
              damagePerTick: 8.4, // 7 * 1.2
              absorbtionFactor: 1,
              pushFactor: computeBulletPushFactor(0, 1.2, 1), // Defender.ts:40 bullet.damage: 1.2
              baseSpeed: kin.baseSpeed,
              baseAccel: kin.baseAccel,
              lifeTicks: bulletLife,
              canHitNeutralShapes: true,
            });
          }
        } else {
          const nextTurret = stepMountedAutoTurretAngle(
            boss.autoTurretAngles[i] ?? 0,
            boss.autoTurretPassiveRot[i] ?? PASSIVE_ROTATION_PER_TICK,
            null
          );
          boss.autoTurretAngles[i] = nextTurret.worldAngle;
          boss.autoTurretPassiveRot[i] = nextTurret.passiveRotation;
          if (defPivot) {
            defPivot.rotation.y = boss.autoTurretAngles[i] - boss.rotY;
          }
        }
      }
    } else if (boss.kind === 'fallenBooster') {
      const boosterBarrels = TANK_MAP[23]?.barrels ?? [];
      for (let bi = 0; bi < boosterBarrels.length; bi++) {
        const b = boosterBarrels[bi];
        const reloadTime = boss.reloadTicks * b.reload;
        if (boss.barrelShootPos[bi] === undefined) {
          boss.barrelShootPos[bi] = reloadTime;
        }
        if (boss.barrelShootPos[bi] >= reloadTime && !targetEntity) {
          boss.barrelShootPos[bi] = reloadTime;
          continue;
        }
        if (boss.barrelShootPos[bi] < reloadTime * (1 + b.delay)) {
          boss.barrelShootPos[bi] += 1;
          continue;
        }
        boss.barrelShootPos[bi] = reloadTime * b.delay + 1;

        const kin = computeProjectileTickKinematics(0, 1.7, 'bullet', b.bullet.scatterRate || 1);
        const worldAng = boss.rotY + b.angle;
        const shotAngle = worldAng + computeBulletScatterOffset(b.bullet.scatterRate || 1);
        const dmgMult = b.bullet.damage * 0.8;
        const absFac = b.bullet.absorbtionFactor ?? 1;
        const bulletLife = computeProjectileLifeTicks('bullet', b.bullet.lifeLength);
        const barrelScale = Math.pow(1.01, 74);
        const radius = (b.width / 2) * DIEP_TO_WORLD * barrelScale * (b.bullet.sizeRatio || 1);
        const spawnDist = b.size * barrelScale * DIEP_TO_WORLD;
        const recoil = computeTankRecoilPerTick(b.recoil || 0);
        boss.vx -= Math.sin(shotAngle) * recoil;
        boss.vz -= Math.cos(shotAngle) * recoil;

        this.createProjectileEntity({
          ownerId: boss.id,
          team: boss.team,
          isPlayerOwned: false,
          kind: 'bullet',
          colorHex: COLORS.fallen,
          x: boss.x + Math.sin(shotAngle) * spawnDist,
          z: boss.z + Math.cos(shotAngle) * spawnDist,
          y: 2.1,
          moveAngle: shotAngle,
          radius, // FallenBooster.ts:39-44 exact barrel width * 1.01^74 * sizeRatio
          hp: 12.5, // 2 * 6.25
          damagePerTick: 7 * dmgMult,
          absorbtionFactor: absFac,
          pushFactor: computeBulletPushFactor(0, dmgMult, absFac),
          baseSpeed: kin.baseSpeed,
          baseAccel: kin.baseAccel,
          lifeTicks: bulletLife,
        });
      }
    } else {
      // Guardian (1 rear barrel, 24 drones, life 1.5), Summoner (4 barrels x 7 = 28 square drones), Fallen Overlord (4 barrels x 7 = 28 drones)
      const isGuardian = boss.kind === 'guardian';
      const isSummoner = boss.kind === 'summoner';
      const barrelAngles = isGuardian ? [Math.PI] : [0, Math.PI / 2, Math.PI, Math.PI * 1.5];
      const perBarrelCap = isGuardian ? 24 : 7;
      const droneReload = boss.reloadTicks * 0.36;
      const bulletColor = isGuardian
        ? COLORS.crasher
        : isSummoner
          ? COLORS.necroSquare
          : COLORS.fallen;
      const lifeTicks = computeProjectileLifeTicks('drone', isGuardian ? 1.5 : -1);
      const spawnerDist = isSummoner
        ? 135 * DIEP_TO_WORLD
        : isGuardian
          ? 100 * DIEP_TO_WORLD
          : 70 * Math.pow(1.01, 74) * DIEP_TO_WORLD;

      for (let bi = 0; bi < barrelAngles.length; bi++) {
        if (boss.barrelShootPos[bi] === undefined) {
          boss.barrelShootPos[bi] = droneReload;
        }
        // Drone.ts:76,85-86: keep counting deleting boss drones until removed after DeletionAnimation
        const existingForBarrel = this.projectiles.filter(
          (pr) =>
            pr.ownerId === boss.id &&
            (pr.barrelIndex === undefined || pr.barrelIndex === bi)
        ).length;
        const totalBossDrones = this.projectiles.filter(
          (pr) => pr.ownerId === boss.id
        ).length;

        if (boss.barrelShootPos[bi] >= droneReload) {
          if (existingForBarrel >= perBarrelCap || totalBossDrones >= spec.maxDrones) {
            boss.barrelShootPos[bi] = droneReload;
            continue;
          }
        }
        if (boss.barrelShootPos[bi] < droneReload) {
          boss.barrelShootPos[bi] += 1;
          continue;
        }
        boss.barrelShootPos[bi] = 1;

        const launchAng = boss.rotY + barrelAngles[bi] + computeBulletScatterOffset(1);
        const recoil = computeTankRecoilPerTick(1);
        boss.vx -= Math.sin(launchAng) * recoil;
        boss.vz -= Math.cos(launchAng) * recoil;

        const kin = computeProjectileTickKinematics(0, 1.7, 'drone', 1);
        this.createProjectileEntity({
          ownerId: boss.id,
          team: boss.team,
          isPlayerOwned: false,
          kind: 'drone', // Summoner.ts:39 uses type: "drone" (maxDamageMultiplier=1, square mesh)
          colorHex: bulletColor,
          x: boss.x + Math.sin(launchAng) * spawnerDist,
          z: boss.z + Math.cos(launchAng) * spawnerDist,
          y: 2.1,
          moveAngle: launchAng,
          // Summoner.ts:39 square 55*SQRT1_2, Guardian.ts:34 width 42/2, FallenOverlord.ts:36-42 Overlord width 42 * 0.5 * 1.01^74
          radius: isSummoner
            ? 55 * Math.SQRT1_2 * DIEP_TO_WORLD
            : isGuardian
              ? (42 / 2) * DIEP_TO_WORLD
              : (42 / 2) * 0.5 * Math.pow(1.01, 74) * DIEP_TO_WORLD,
          hp: 25, // 2 * 12.5
          damagePerTick: 3.92, // 7 * 0.56
          absorbtionFactor: 1,
          pushFactor: 4,
          baseSpeed: kin.baseSpeed,
          baseAccel: kin.baseAccel,
          lifeTicks,
          barrelIndex: bi,
          canControl: false,
          forceSquareMesh: isSummoner,
        });
      }
    }
  }

  private recolorActorTeam(actor: TankActor, newTeam: TeamId): void {
    actor.team = newTeam;
    actor.colorHex = TEAM_COLOR_MAP[newTeam];
    for (const m of actor.rig.teamMaterials) {
      m.color.setHex(actor.colorHex);
      if (m.emissiveIntensity > 0.2) {
        m.emissive.setHex(actor.colorHex);
      }
    }
    if (actor.isDominator && actor.dominatorIndex >= 0) {
      const ringMat = this.dominatorRingMats[actor.dominatorIndex];
      if (ringMat) {
        ringMat.color.setHex(actor.colorHex);
      }
    }
  }

  private stepCollisions(): void {
    const allTanks = [this.player, ...this.bots].filter((t): t is TankActor => Boolean(t));

    type CircleBody = {
      id: number;
      kind: 'tank' | 'proj' | 'shape' | 'boss';
      ownerId: number;
      team: TeamId;
      isShape: boolean;
      isDominator: boolean;
      canMoveThroughWalls: boolean;
      noOwnTeamCollision: boolean;
      onlySameOwnerCollision: boolean;
      x: number;
      z: number;
      vx: number;
      vz: number;
      radius: number;
      hp: number;
      damagePerTick: number;
      minDmgMult: number;
      maxDmgMult: number;
      damageReduction: number;
      absorbtionFactor: number;
      pushFactor: number;
      damagedThisTick: Set<number>;
      tankRef?: TankActor;
      projRef?: ProjectileEntity;
      shapeRef?: ShapeEntity;
      bossRef?: BossEntity;
    };

    const bodies: CircleBody[] = [];

    for (const t of allTanks) {
      if (t.hp <= 0 || t.deletingFrame !== null) continue;
      bodies.push({
        id: t.id,
        kind: 'tank',
        ownerId: t.id,
        team: t.team,
        isShape: false,
        isDominator: t.isDominator,
        canMoveThroughWalls: canTankMoveThroughWalls(t.tankDef),
        noOwnTeamCollision: false,
        onlySameOwnerCollision: false,
        x: t.x,
        z: t.z,
        vx: t.vx,
        vz: t.vz,
        radius: t.radius,
        hp: t.hp,
        damagePerTick: t.damagePerTick,
        minDmgMult: 1,
        maxDmgMult: 6,
        damageReduction: t.damageReduction,
        absorbtionFactor: t.absorbtionFactor,
        pushFactor: t.pushFactor,
        damagedThisTick: t.damagedThisTick,
        tankRef: t,
      });
    }

    for (const p of this.projectiles) {
      if (p.hp <= 0 || p.deletingFrame !== null) continue;
      bodies.push({
        id: p.id,
        kind: 'proj',
        ownerId: p.ownerId,
        team: p.team,
        isShape: false,
        isDominator: false,
        canMoveThroughWalls: p.canMoveThroughWalls,
        noOwnTeamCollision: p.noOwnTeamCollision,
        onlySameOwnerCollision: p.onlySameOwnerCollision,
        x: p.x,
        z: p.z,
        vx: p.vx,
        vz: p.vz,
        radius: p.radius,
        hp: p.hp,
        damagePerTick: p.damagePerTick,
        minDmgMult: p.minDamageMultiplier,
        maxDmgMult: p.maxDamageMultiplier,
        damageReduction: p.damageReduction,
        absorbtionFactor: p.absorbtionFactor,
        pushFactor: p.pushFactor,
        damagedThisTick: p.damagedThisTick,
        projRef: p,
      });
    }

    for (const s of this.shapes) {
      if (s.hp <= 0 || s.deletingFrame !== null) continue;
      bodies.push({
        id: s.id,
        kind: 'shape',
        ownerId: s.id,
        team: s.team,
        isShape: true,
        isDominator: false,
        canMoveThroughWalls: s.kind === 'crasher',
        noOwnTeamCollision: false,
        onlySameOwnerCollision: false,
        x: s.x,
        z: s.z,
        vx: s.vx,
        vz: s.vz,
        radius: s.radius,
        hp: s.hp,
        damagePerTick: s.damagePerTick,
        minDmgMult: s.minDamageMultiplier,
        maxDmgMult: s.maxDamageMultiplier,
        damageReduction: s.damageReduction,
        absorbtionFactor: s.absorbtionFactor,
        pushFactor: s.pushFactor,
        damagedThisTick: s.damagedThisTick,
        shapeRef: s,
      });
    }

    if (this.boss && this.boss.hp > 0 && this.boss.deletingFrame === null) {
      const boss = this.boss;
      bodies.push({
        id: boss.id,
        kind: 'boss',
        ownerId: boss.id,
        team: boss.team,
        isShape: false,
        isDominator: false,
        canMoveThroughWalls: false,
        noOwnTeamCollision: false,
        onlySameOwnerCollision: false,
        x: boss.x,
        z: boss.z,
        vx: boss.vx,
        vz: boss.vz,
        radius: boss.radius,
        hp: boss.hp,
        damagePerTick: boss.damagePerTick,
        minDmgMult: boss.minDamageMultiplier,
        maxDmgMult: boss.maxDamageMultiplier,
        damageReduction: boss.damageReduction,
        absorbtionFactor: boss.absorbtionFactor,
        pushFactor: boss.pushFactor,
        damagedThisTick: boss.damagedThisTick,
        bossRef: boss,
      });
    }

    const syncVelocityAndHp = (b: CircleBody, nextHp: number, otherId: number, dealtDamage: boolean) => {
      b.hp = nextHp;
      if (b.tankRef) {
        b.tankRef.vx = b.vx;
        b.tankRef.vz = b.vz;
        b.tankRef.hp = nextHp;
        if (dealtDamage) {
          const firstDamageThisTick = b.tankRef.lastDamageTick !== this.tickCount;
          b.tankRef.lastDamageTick = this.tickCount;
          b.tankRef.lastDamagerId = otherId;
          b.tankRef.flashTicks = 2;
          // TankBody.ts:281-285 reveal invisibility on damage at most once per tick
          if (
            firstDamageThisTick &&
            b.tankRef.damageReduction !== 0 &&
            b.tankRef.tankDef.flags?.invisibility
          ) {
            b.tankRef.visibility = Math.min(1, b.tankRef.visibility + VISIBILITY_RATE_DAMAGE);
          }
          if (b.tankRef.isPlayer) {
            this.cameraTrauma = Math.min(0.65, this.cameraTrauma + 0.14);
          }
        }
      } else if (b.projRef) {
        b.projRef.vx = b.vx;
        b.projRef.vz = b.vz;
        b.projRef.hp = nextHp;
        if (dealtDamage) b.projRef.lastDamagerId = otherId;
      } else if (b.shapeRef) {
        b.shapeRef.vx = b.vx;
        b.shapeRef.vz = b.vz;
        b.shapeRef.hp = nextHp;
        if (dealtDamage) {
          b.shapeRef.flashTicks = 2;
          b.shapeRef.lastDamageTick = this.tickCount;
          b.shapeRef.lastDamagerId = otherId;
        }
      } else if (b.bossRef) {
        b.bossRef.vx = b.vx;
        b.bossRef.vz = b.vz;
        b.bossRef.hp = nextHp;
        if (dealtDamage) {
          b.bossRef.flashTicks = 2;
          b.bossRef.lastDamageTick = this.tickCount;
          b.bossRef.lastDamagerId = otherId;
        }
      }
    };

    const syncVelocityOnly = (b: CircleBody) => {
      if (b.tankRef) {
        b.tankRef.vx = b.vx;
        b.tankRef.vz = b.vz;
      } else if (b.projRef) {
        b.projRef.vx = b.vx;
        b.projRef.vz = b.vz;
      } else if (b.shapeRef) {
        b.shapeRef.vx = b.vx;
        b.shapeRef.vz = b.vz;
      } else if (b.bossRef) {
        b.bossRef.vx = b.vx;
        b.bossRef.vz = b.vz;
      }
    };

    // 1. Pairwise Entity vs Entity collisions using Spatial Hash Grid (mirrors abcxff/diepcustom Physics/HashGrid.ts)
    const invCell = 1 / 14;
    const grid = new Map<number, number[]>();
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const minCx = Math.floor((b.x - b.radius) * invCell);
      const maxCx = Math.floor((b.x + b.radius) * invCell);
      const minCz = Math.floor((b.z - b.radius) * invCell);
      const maxCz = Math.floor((b.z + b.radius) * invCell);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = (cx + 1024) * 2048 + (cz + 1024);
          let bucket = grid.get(key);
          if (!bucket) {
            bucket = [];
            grid.set(key, bucket);
          }
          bucket.push(i);
        }
      }
    }

    const testedPairs = new Set<number>();
    const stride = bodies.length + 1;
    for (const bucket of grid.values()) {
      const len = bucket.length;
      if (len < 2) continue;
      for (let bi = 0; bi < len; bi++) {
        const i = bucket[bi];
        const a = bodies[i];
        for (let bj = bi + 1; bj < len; bj++) {
          const j = bucket[bj];
          const lo = i < j ? i : j;
          const hi = i < j ? j : i;
          const pairKey = lo * stride + hi;
          if (testedPairs.has(pairKey)) continue;
          testedPairs.add(pairKey);

          const b = bodies[j];

          // Ownership & team collision filters (Object.ts:160-176)
          if (a.kind === 'proj' && a.ownerId === b.id) continue;
          if (b.kind === 'proj' && b.ownerId === a.id) continue;
          const hitsNeutralShape =
            (a.kind === 'proj' && Boolean(a.projRef?.canHitNeutralShapes) && b.isShape) ||
            (b.kind === 'proj' && Boolean(b.projRef?.canHitNeutralShapes) && a.isShape);
          if (!hitsNeutralShape && !shouldEntitiesCollide(a, b)) continue;

          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dz * dz;
          if (distSq > minDist * minDist) continue;

          const dist = Math.sqrt(distSq);
          let nx: number;
          let nz: number;
          if (dist < 1e-6) {
            const randAng = Math.random() * Math.PI * 2;
            nx = Math.sin(randAng);
            nz = Math.cos(randAng);
          } else {
            nx = dx / dist;
            nz = dz / dist;
          }

          // Exact Object.ts:286 knockback: kb = receiver.absorbtionFactor * sender.pushFactor * DIEP_TO_WORLD
          const kbA = computeObjectKnockbackPerTick(a.absorbtionFactor, b.pushFactor);
          const kbB = computeObjectKnockbackPerTick(b.absorbtionFactor, a.pushFactor);
          if (!a.isDominator) {
            a.vx -= nx * kbA;
            a.vz -= nz * kbA;
          }
          if (!b.isDominator) {
            b.vx += nx * kbB;
            b.vz += nz * kbB;
          }
          syncVelocityOnly(a);
          syncVelocityOnly(b);

          // Exact Live.ts:70-74 mutual tick damage exchange exclusions
          if (!hitsNeutralShape && !shouldEntitiesExchangeDamage(a, b)) continue;
          if (a.hp <= 0 || b.hp <= 0) continue;
          if (a.damagedThisTick.has(b.id) || b.damagedThisTick.has(a.id)) continue;
          if (
            (a.damagePerTick === 0 && a.pushFactor === 0) ||
            (b.damagePerTick === 0 && b.pushFactor === 0)
          ) {
            continue;
          }

          a.damagedThisTick.add(b.id);
          b.damagedThisTick.add(a.id);

          const common =
            Math.max(a.minDmgMult, b.minDmgMult) * Math.min(a.maxDmgMult, b.maxDmgMult);
          const ex = computeLiveCollisionExchange(
            a.hp,
            a.damagePerTick * common,
            a.damageReduction,
            b.hp,
            b.damagePerTick * common,
            b.damageReduction
          );

          const aAttributionId = b.ownerId;
          const bAttributionId = a.ownerId;
          syncVelocityAndHp(a, ex.nextHpA, aAttributionId, ex.dealtToA > 0);
          syncVelocityAndHp(b, ex.nextHpB, bAttributionId, ex.dealtToB > 0);

          const playerDealtHit =
            ((a.projRef?.isPlayerOwned || a.tankRef?.isPlayer) && ex.dealtToB > 0) ||
            ((b.projRef?.isPlayerOwned || b.tankRef?.isPlayer) && ex.dealtToA > 0);
          if (playerDealtHit) {
            this.hitMarkerCb?.();
            const hitHeavy = a.kind === 'tank' || a.kind === 'boss' || b.kind === 'tank' || b.kind === 'boss';
            soundEngine.playHit(hitHeavy);
          }
        }
      }
    }

    // 2. Entity vs MazeWall & TeamBase collisions (Object.ts:165, 304 + TeamBase.ts)
    for (const b of bodies) {
      if (b.hp <= 0) continue;

      if (!b.canMoveThroughWalls && this.mazeBlocks.length > 0) {
        for (const blk of this.mazeBlocks) {
          const hw = blk.w * 0.5;
          const hd = blk.d * 0.5;
          const closestX = Math.max(blk.x - hw, Math.min(b.x, blk.x + hw));
          const closestZ = Math.max(blk.z - hd, Math.min(b.z, blk.z + hd));
          const ddx = b.x - closestX;
          const ddz = b.z - closestZ;
          if (ddx * ddx + ddz * ddz > b.radius * b.radius) continue;

          // Object.ts:291 only destroys projectiles whose team !== wall.team ('neutral')
          if (b.projRef && b.team !== 'neutral') {
            b.vx = 0;
            b.vz = 0;
            syncVelocityAndHp(b, 0, -1, false);
            break;
          }

          if (!b.isDominator) {
            b.vx *= 0.3;
            b.vz *= 0.3;
            const kb = computeObjectKnockbackPerTick(b.absorbtionFactor, DIEP_WALL_PUSH_FACTOR, true);
            const relX = Math.abs((b.x - blk.x) / Math.max(0.01, hw));
            const relZ = Math.abs((b.z - blk.z) / Math.max(0.01, hd));
            if (relX > relZ) {
              b.vx += (b.x >= blk.x ? 1 : -1) * kb;
            } else {
              b.vz += (b.z >= blk.z ? 1 : -1) * kb;
            }
            syncVelocityOnly(b);
          }
        }
      }

      // Object.ts:178-184 bases do not collide with neutral arena entities (shapes/neutral bosses)
      if (b.team !== 'neutral' && b.hp > 0 && this.teamBases.length > 0) {
        for (const base of this.teamBases) {
          if (!areHostile(b.team, base.team)) continue;
          const hw = base.w * 0.5;
          const hd = base.d * 0.5;
          const closestX = Math.max(base.x - hw, Math.min(b.x, base.x + hw));
          const closestZ = Math.max(base.z - hd, Math.min(b.z, base.z + hd));
          const ddx = b.x - closestX;
          const ddz = b.z - closestZ;
          if (ddx * ddx + ddz * ddz > b.radius * b.radius) continue;

          // Object.ts:288,302 canMoveThroughWalls entities receive 0 knockback from rectangular bases
          if (!b.isDominator && !b.canMoveThroughWalls) {
            const kb = computeObjectKnockbackPerTick(b.absorbtionFactor, DIEP_WALL_PUSH_FACTOR, true);
            const relX = Math.abs((b.x - base.x) / Math.max(0.01, hw));
            const relZ = Math.abs((b.z - base.z) / Math.max(0.01, hd));
            if (relX > relZ) {
              b.vx += (b.x >= base.x ? 1 : -1) * kb;
            } else {
              b.vz += (b.z >= base.z ? 1 : -1) * kb;
            }
          }
          const common = Math.max(1, b.minDmgMult) * Math.min(1, b.maxDmgMult); // TeamBase.ts:55-56
          const dealt = 5 * common * b.damageReduction;
          const nextHp = b.hp - dealt;
          syncVelocityAndHp(b, nextHp <= 0.0001 ? 0 : nextHp, -1, dealt > 0);
        }
      }
    }
  }

  private applyPhysicsAll(): void {
    const stopEpsSq = DIEP_VEL_STOP_EPS * DIEP_VEL_STOP_EPS;

    // 1. Tanks (player + bots): apply velocity, friction, bounds, regen, & bot 5-tick DeletionAnimation
    if (this.player) {
      const p = this.player;
      if (p.hp > 0 && p.deletingFrame === null) {
        if (!p.isDominator) {
          if (p.vx * p.vx + p.vz * p.vz < stopEpsSq) {
            p.vx = 0;
            p.vz = 0;
          }
          p.x += p.vx;
          p.z += p.vz;
          p.vx *= DIEP_FRICTION;
          p.vz *= DIEP_FRICTION;
          if (!p.isArenaCloser) {
            const cl = clampCircleAgainstBlocks(p.x, p.z, p.radius, [], this.arenaHalf, true);
            p.x = cl.x;
            p.z = cl.z;
          }
        }
        if (p.hp < p.maxHp) {
          const regen = computeRegenPerTick(
            p.maxHp,
            p.stats[StatIndex.HealthRegen] ?? 0,
            this.tickCount - p.lastDamageTick
          );
          p.hp = Math.min(p.maxHp, p.hp + regen);
        }
      }
      p.damagedThisTick.clear();
    }

    for (let bi = this.bots.length - 1; bi >= 0; bi--) {
      const b = this.bots[bi];
      if (b.deletingFrame !== null) {
        const next = stepDeletionAnimationTick(
          {
            frame: b.deletingFrame,
            scale: b.deathScale,
            opacity: b.deathOpacity,
            vx: b.vx,
            vz: b.vz,
          },
          getEntityDeathAccelFactor('tank')
        );
        if (next.done) {
          this.scene.remove(b.rig.root);
          this.bots.splice(bi, 1);
          continue;
        }
        b.deletingFrame = next.frame;
        b.deathScale = next.scale;
        b.deathOpacity = next.opacity;
        b.vx = next.vx;
        b.vz = next.vz;
        if (!b.isDominator) {
          if (b.vx * b.vx + b.vz * b.vz < stopEpsSq) {
            b.vx = 0;
            b.vz = 0;
          }
          b.x += b.vx;
          b.z += b.vz;
          b.vx *= DIEP_FRICTION;
          b.vz *= DIEP_FRICTION;
          if (!b.isArenaCloser) {
            const cl = clampCircleAgainstBlocks(b.x, b.z, b.radius, [], this.arenaHalf, true);
            b.x = cl.x;
            b.z = cl.z;
          }
        }
        b.damagedThisTick.clear();
        continue;
      }

      if (b.hp <= 0) {
        b.damagedThisTick.clear();
        continue;
      }
      if (!b.isDominator) {
        if (b.vx * b.vx + b.vz * b.vz < stopEpsSq) {
          b.vx = 0;
          b.vz = 0;
        }
        b.x += b.vx;
        b.z += b.vz;
        b.vx *= DIEP_FRICTION;
        b.vz *= DIEP_FRICTION;
        if (!b.isArenaCloser) {
          const cl = clampCircleAgainstBlocks(b.x, b.z, b.radius, [], this.arenaHalf, true);
          b.x = cl.x;
          b.z = cl.z;
        }
      }
      if (b.hp < b.maxHp) {
        const regen = computeRegenPerTick(
          b.maxHp,
          b.stats[StatIndex.HealthRegen] ?? 0,
          this.tickCount - b.lastDamageTick
        );
        b.hp = Math.min(b.maxHp, b.hp + regen);
      }
      b.damagedThisTick.clear();
    }

    // 2. Projectiles: apply velocity, friction, arena bounds, lifetime culling & 5-tick DeletionAnimation
    for (let pi = this.projectiles.length - 1; pi >= 0; pi--) {
      const p = this.projectiles[pi];
      if (p.deletingFrame !== null) {
        const next = stepDeletionAnimationTick(
          {
            frame: p.deletingFrame,
            scale: p.deathScale,
            opacity: p.deathOpacity,
            vx: p.vx,
            vz: p.vz,
          },
          getEntityDeathAccelFactor(p.kind)
        );
        if (next.done) {
          this.scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          for (const child of p.mesh.children) {
            const cm = (child as THREE.Mesh).material;
            if (cm && cm !== this.sharedGunmetalMat) (cm as THREE.Material).dispose();
          }
          this.projectiles.splice(pi, 1);
          continue;
        }
        p.deletingFrame = next.frame;
        p.deathScale = next.scale;
        p.deathOpacity = next.opacity;
        p.vx = next.vx;
        p.vz = next.vz;
        if (p.vx * p.vx + p.vz * p.vz < stopEpsSq) {
          p.vx = 0;
          p.vz = 0;
        }
        p.x += p.vx;
        p.z += p.vz;
        p.vx *= DIEP_FRICTION;
        p.vz *= DIEP_FRICTION;
        if (!p.canEscapeArena) {
          const cl = clampCircleAgainstBlocks(p.x, p.z, p.radius, [], this.arenaHalf, true);
          p.x = cl.x;
          p.z = cl.z;
        }
        p.damagedThisTick.clear();
        continue;
      }

      if (p.hp > 0) {
        if (p.vx * p.vx + p.vz * p.vz < stopEpsSq) {
          p.vx = 0;
          p.vz = 0;
        }
        p.x += p.vx;
        p.z += p.vz;
        p.vx *= DIEP_FRICTION;
        p.vz *= DIEP_FRICTION;
        if (!p.canEscapeArena) {
          // Object.ts:382-395 keepInArena() only
          const cl = clampCircleAgainstBlocks(p.x, p.z, p.radius, [], this.arenaHalf, true);
          p.x = cl.x;
          p.z = cl.z;
        }
        if (Number.isFinite(p.lifeTicks) && this.tickCount - p.spawnTick >= p.lifeTicks) {
          p.hp = 0;
        }
      }

      p.damagedThisTick.clear();
      if (p.hp <= 0) {
        if (!p.deathHandled) {
          p.deathHandled = true;
          // NecromancerSquare.ts:56 destroying a claimed sunchip awards its shape scoreReward
          if (p.scoreReward && p.scoreReward > 0 && p.lastDamagerId !== null) {
            this.awardScoreToOwner(p.lastDamagerId, p.scoreReward);
          }
        }
        p.deletingFrame = 5;
        for (const child of p.mesh.children) {
          const childMesh = child as THREE.Mesh;
          if (childMesh.material === this.sharedGunmetalMat) {
            childMesh.material = this.sharedGunmetalMat.clone();
          }
        }
      }
    }

    // 3. Shapes: apply velocity, friction, 30s fast regen (Live.ts:144-149), death drops & 5-tick DeletionAnimation
    for (let si = this.shapes.length - 1; si >= 0; si--) {
      const s = this.shapes[si];
      if (s.deletingFrame !== null) {
        const next = stepDeletionAnimationTick(
          {
            frame: s.deletingFrame,
            scale: s.deathScale,
            opacity: s.deathOpacity,
            vx: s.vx,
            vz: s.vz,
          },
          getEntityDeathAccelFactor('shape')
        );
        if (next.done) {
          this.scene.remove(s.mesh);
          s.clonedBodyMat?.dispose();
          s.clonedEdgeMat?.dispose();
          this.shapes.splice(si, 1);
          continue;
        }
        s.deletingFrame = next.frame;
        s.deathScale = next.scale;
        s.deathOpacity = next.opacity;
        s.vx = next.vx;
        s.vz = next.vz;
        if (s.vx * s.vx + s.vz * s.vz < stopEpsSq) {
          s.vx = 0;
          s.vz = 0;
        }
        s.x += s.vx;
        s.z += s.vz;
        s.vx *= DIEP_FRICTION;
        s.vz *= DIEP_FRICTION;
        const cl = clampCircleAgainstBlocks(s.x, s.z, s.radius, [], this.arenaHalf, true);
        s.x = cl.x;
        s.z = cl.z;
        s.damagedThisTick.clear();
        continue;
      }

      if (s.hp > 0) {
        if (s.vx * s.vx + s.vz * s.vz < stopEpsSq) {
          s.vx = 0;
          s.vz = 0;
        }
        s.x += s.vx;
        s.z += s.vz;
        s.vx *= DIEP_FRICTION;
        s.vz *= DIEP_FRICTION;
        // Object.ts:382-395 keepInArena() only; MazeWall knockback runs in stepCollisions
        const cl = clampCircleAgainstBlocks(s.x, s.z, s.radius, [], this.arenaHalf, true);
        s.x = cl.x;
        s.z = cl.z;
        if (s.hp < s.maxHp && this.tickCount - s.lastDamageTick >= DIEP_FAST_REGEN_TICKS) {
          s.hp = Math.min(s.maxHp, s.hp + s.maxHp / 250);
        }
      }

      s.damagedThisTick.clear();
      if (s.hp <= 0) {
        let claimedByNecro = false;
        if (!s.deathHandled) {
          s.deathHandled = true;
          if (s.kind === 'square' && s.lastDamagerId !== null) {
            claimedByNecro = this.tryClaimSquareDrone(
              s.lastDamagerId,
              s.x,
              s.z,
              s.rotY,
              s.scoreReward
            );
          }
          if (s.lastDamagerId !== null) {
            this.awardScoreToOwner(s.lastDamagerId, s.scoreReward);
          }
          this.spawnParticles(
            s.x,
            1.45,
            s.z,
            s.isShiny
              ? COLORS.shiny
              : s.kind === 'pentagon' || s.kind === 'alpha'
                ? COLORS.pentagon
                : s.kind === 'triangle'
                  ? COLORS.triangle
                  : COLORS.square,
            s.kind === 'alpha' ? 24 : 10,
            s.kind === 'alpha' ? 12 : 7,
            s.kind === 'alpha' ? 1.4 : 0.9
          );
          if (this.player && s.lastDamagerId === this.player.id) {
            soundEngine.playExplosion(s.kind === 'alpha' ? 1.4 : 0.75);
          }
        }

        if (claimedByNecro) {
          // TankBody.ts:238-241 claimed Necromancer squares skip expansion & remove on next tick
          s.flashTicks = 0;
          s.deletingFrame = 0;
        } else {
          s.flashTicks = 0;
          s.deletingFrame = 5;
          const baseMat = getShapeBaseMaterial(s.kind, s.isShiny);
          s.clonedBodyMat = baseMat.clone();
          s.clonedBodyMat.transparent = true;
          s.bodyMesh.material = s.clonedBodyMat;
          const edges = s.bodyMesh.children[0] as THREE.LineSegments | undefined;
          if (edges && edges.material && !Array.isArray(edges.material)) {
            s.clonedEdgeMat = (edges.material as THREE.LineBasicMaterial).clone();
            s.clonedEdgeMat.transparent = true;
            edges.material = s.clonedEdgeMat;
          }
          const shadow = s.mesh.children[1];
          if (shadow) shadow.visible = false;
        }
      }
    }

    // 4. Boss: apply velocity, friction, regen, & defeat 5-tick DeletionAnimation
    if (this.boss) {
      const boss = this.boss;
      if (boss.deletingFrame !== null) {
        const next = stepDeletionAnimationTick(
          {
            frame: boss.deletingFrame,
            scale: boss.deathScale,
            opacity: boss.deathOpacity,
            vx: boss.vx,
            vz: boss.vz,
          },
          getEntityDeathAccelFactor('boss')
        );
        if (next.done) {
          this.scene.remove(boss.mesh);
          disposeOwnedObject3D(boss.mesh);
          this.boss = null;
          this.bossSpawnCooldownTicks = DIEP_BOSS_SPAWN_INTERVAL_TICKS;
        } else {
          boss.deletingFrame = next.frame;
          boss.deathScale = next.scale;
          boss.deathOpacity = next.opacity;
          boss.vx = next.vx;
          boss.vz = next.vz;
          if (boss.vx * boss.vx + boss.vz * boss.vz < stopEpsSq) {
            boss.vx = 0;
            boss.vz = 0;
          }
          boss.x += boss.vx;
          boss.z += boss.vz;
          boss.vx *= DIEP_FRICTION;
          boss.vz *= DIEP_FRICTION;
          const cl = clampCircleAgainstBlocks(boss.x, boss.z, boss.radius, [], this.arenaHalf, true);
          boss.x = cl.x;
          boss.z = cl.z;
          boss.damagedThisTick.clear();
        }
      } else if (boss.hp > 0) {
        if (boss.vx * boss.vx + boss.vz * boss.vz < stopEpsSq) {
          boss.vx = 0;
          boss.vz = 0;
        }
        boss.x += boss.vx;
        boss.z += boss.vz;
        boss.vx *= DIEP_FRICTION;
        boss.vz *= DIEP_FRICTION;
        // Object.ts:382-395 keepInArena() only; MazeWall knockback runs in stepCollisions
        const cl = clampCircleAgainstBlocks(boss.x, boss.z, boss.radius, [], this.arenaHalf, true);
        boss.x = cl.x;
        boss.z = cl.z;
        if (boss.hp < boss.maxHp) {
          const bossRegen = computeRegenPerTick(
            boss.maxHp,
            0,
            this.tickCount - boss.lastDamageTick
          );
          boss.hp = Math.min(boss.maxHp, boss.hp + bossRegen);
        }
        boss.damagedThisTick.clear();
      } else {
        if (!boss.deathHandled) {
          boss.deathHandled = true;
          if (boss.lastDamagerId !== null) {
            this.awardScoreToOwner(boss.lastDamagerId, boss.scoreReward);
          }
          this.handleBossDefeated();
        }
        boss.damagedThisTick.clear();
      }
    }
  }

  private beginArenaEnd(
    outcome: 'victory' | 'defeat',
    immediateClose: boolean,
    winnerNotification?: { text: string; colorHex: string }
  ): void {
    if (this.arenaState !== 'open') return;
    this.outcome = outcome;
    // TankBody.ts:338-344 automatically disable player invulnerability once arena is no longer open
    if (this.godMode && this.player) {
      this.godMode = false;
      const normalPhys = resolveTankInvulnerabilityPhysics(this.player.tankDef, false);
      if (!this.player.hasSpawnShield) {
        this.player.damageReduction = normalPhys.damageReduction;
      }
      this.player.absorbtionFactor = normalPhys.absorbtionFactor;
    }
    soundEngine.playLevelUp();
    if (immediateClose) {
      this.closeArena();
    } else {
      this.arenaState = 'over';
      this.arenaCloseTicks = ARENA_OVER_CLOSE_DELAY_TICKS;
      if (winnerNotification) {
        this.pushNotification(
          winnerNotification.text,
          winnerNotification.colorHex,
          -1,
          'arena_winner'
        );
      }
    }
    this.pushHudSnapshot();
  }

  private closeArena(): void {
    if (this.arenaState === 'closing') return;
    this.arenaState = 'closing';
    this.arenaCloseTicks = 0;
    // Arena.ts:352 persistent red notification
    this.pushNotification('Arena closed: No players can join', '#ff0000', -1, 'arena_closed');
    if (this.godMode && this.player) {
      this.godMode = false;
      const normalPhys = resolveTankInvulnerabilityPhysics(this.player.tankDef, false);
      if (!this.player.hasSpawnShield) {
        this.player.damageReduction = normalPhys.damageReduction;
      }
      this.player.absorbtionFactor = normalPhys.absorbtionFactor;
    }
    this.spawnArenaClosers();
    this.pushHudSnapshot();
  }

  private spawnArenaClosers(): void {
    const def = TANK_MAP[ARENA_CLOSER_TANK_ID];
    if (!def) return;
    const invulnPhys = resolveTankInvulnerabilityPhysics(def, true);
    const spawns = computeArenaCloserSpawns(this.arenaHalf);
    for (const sp of spawns) {
      const ac = this.createTankActor(
        false,
        'Arena Closer',
        def,
        TEAM_COLOR_MAP.neutral,
        sp.x,
        sp.z,
        'hunter',
        'neutral'
      );
      ac.isArenaCloser = true;
      ac.stats = [...ARENA_CLOSER_STATS];
      ac.radius = ARENA_CLOSER_RADIUS;
      ac.maxHp = ARENA_CLOSER_MAX_HEALTH;
      ac.hp = ARENA_CLOSER_MAX_HEALTH;
      ac.damagePerTick = ARENA_CLOSER_DAMAGE_PER_TICK;
      // ArenaCloser.ts:64 -> TankBody.ts:255-261 setInvulnerability(true) zeroes both damageReduction and absorbtionFactor
      ac.damageReduction = invulnPhys.damageReduction;
      ac.absorbtionFactor = invulnPhys.absorbtionFactor;
      ac.hasSpawnShield = false;
      ac.turretYaw = sp.yaw;
      ac.prevTurretYaw = sp.yaw;
      ac.hullYaw = sp.yaw;
      ac.prevHullYaw = sp.yaw;
      ac.reloadTicksCache = computeTankMetrics(def, ac.stats, 1).reloadTicks;
      ac.rig.root.scale.setScalar(ARENA_CLOSER_RADIUS / 1.45);
      this.bots.push(ac);
    }
  }

  private stepGamemodeAndLifecycle(): void {
    // Advance 5-second OVER -> CLOSING countdown (Domination/Mothership/Tag)
    if (this.arenaState === 'over') {
      this.arenaCloseTicks -= 1;
      if (this.arenaCloseTicks <= 0) {
        this.closeArena();
      }
    }

    // Tag mode dynamic arena shrink every 15 seconds (Tag.ts)
    if (this.mode === 'tag') {
      this.tagShrinkTicks -= 1;
      if (this.tagShrinkTicks <= 0) {
        this.tagShrinkTicks = 15 * DIEP_TPS;
        const nextHalf = getNextTagArenaHalf(this.arenaHalf, this.initialArenaHalf);
        this.applyDynamicArenaHalf(nextHalf);
      }
    }

    // Survival mode passive XP gain (+0.2/tick for all alive combatants) & dynamic arena shrink (Survival.ts:27,99)
    if (this.mode === 'survival') {
      if (this.player && this.player.hp > 0) {
        this.player.score += 0.2;
        this.syncTankLevelAndMetrics(this.player);
      }
      for (const bot of this.bots) {
        if (!bot.isDominator && !bot.isMothership && !bot.isArenaCloser && bot.hp > 0) {
          bot.score += 0.2;
          this.syncTankLevelAndMetrics(bot);
        }
      }
      if (this.player && this.player.hp > 0) {
        const aliveSurvivalTanks =
          1 +
          this.bots.filter(
            (b) => !b.isDominator && !b.isMothership && !b.isArenaCloser && b.hp > 0
          ).length;
        const nextHalf = getSurvivalArenaHalf(aliveSurvivalTanks, this.initialArenaHalf);
        this.applyDynamicArenaHalf(nextHalf);
      }
    }

    // Handle Dominator capture, Tag conversion, and destroyed bots
    let capturedDominatorChanged = false;
    let tagConverted = false;

    for (let bi = this.bots.length - 1; bi >= 0; bi--) {
      const bot = this.bots[bi];
      if (bot.hp > 0 || bot.deathHandled) continue;

      const killer = bot.lastDamagerId !== null ? this.findTankById(bot.lastDamagerId) : null;

      if (bot.isDominator) {
        const nextDomTeam = getNextDominatorTeam(bot.team, killer?.team);
        if (nextDomTeam === 'neutral') {
          this.recolorActorTeam(bot, 'neutral');
          bot.hp = bot.maxHp;
          bot.lastDamagerId = null;
          this.spawnParticles(bot.x, 1.6, bot.z, TEAM_COLOR_MAP.neutral, 26, 12, 1.35);
          soundEngine.playExplosion(1.1);
          // Dominator.ts:138-143 contested notification (7500ms)
          this.pushNotification(
            `The ${bot.name} is being contested`,
            `#${TEAM_COLOR_MAP.neutral.toString(16).padStart(6, '0')}`,
            7500
          );
        } else {
          this.recolorActorTeam(bot, nextDomTeam);
          bot.hp = bot.maxHp;
          bot.lastDamagerId = null;
          this.spawnParticles(bot.x, 1.6, bot.z, bot.colorHex, 28, 13, 1.4);
          soundEngine.playLevelUp();
          // Dominator.ts:118-123 captured notification (7500ms; Press H omitted since H possession is excluded)
          this.pushNotification(
            `The ${bot.name} is now controlled by ${TEAM_NAME_UPPER[nextDomTeam]}`,
            `#${TEAM_COLOR_MAP[nextDomTeam].toString(16).padStart(6, '0')}`,
            7500
          );
        }
        this.removeOwnedProjectiles(bot.id);
        capturedDominatorChanged = true;
        continue;
      }

      if (bot.isMothership) {
        bot.deathHandled = true;
        const killerTeam =
          killer && killer.team !== 'none' && killer.team !== 'neutral'
            ? killer.team
            : bot.team === 'blue'
              ? 'red'
              : 'blue';
        if (this.player && bot.lastDamagerId === this.player.id) {
          this.pushNotification(`You've killed ${bot.name || 'an unnamed tank'}`, '#000000', 5000);
        }
        // Mothership.ts:76-89 broadcast Mothership destruction while arena is open (persistent -1)
        if (this.arenaState === 'open') {
          const killerIsTeam =
            killer && killer.team !== 'none' && killer.team !== 'neutral';
          const killerLabel = killerIsTeam
            ? TEAM_NAME_UPPER[killer.team]
            : killer?.name || 'an unnamed tank';
          const victimLabel =
            bot.team !== 'none' && bot.team !== 'neutral'
              ? `${TEAM_NAME_UPPER[bot.team]}'s`
              : 'a';
          this.pushNotification(
            `${killerLabel} has destroyed ${victimLabel} Mothership!`,
            killerIsTeam ? `#${TEAM_COLOR_MAP[killer.team].toString(16).padStart(6, '0')}` : '#000000',
            -1
          );
        }
        this.spawnParticles(bot.x, 2.0, bot.z, bot.colorHex, 45, 18, 2.5);
        soundEngine.playExplosion(1.8);
        bot.flashTicks = 0;
        bot.deletingFrame = 5;
        const remainingMotherships = this.bots.filter(
          (b) => b.isMothership && b.hp > 0 && b.deletingFrame === null
        );
        if (remainingMotherships.length <= 1 && this.arenaState === 'open') {
          const winnerTeam = remainingMotherships[0]?.team ?? killerTeam;
          // Mothership.ts:124-129 enters OVER without broadcasting a separate winner message
          this.beginArenaEnd(
            winnerTeam === this.playerTeam ? 'victory' : 'defeat',
            false
          );
        }
        continue;
      }

      const killReward = computeKillScoreReward(bot.level);
      if (bot.lastDamagerId !== null && killReward > 0) {
        this.awardScoreToOwner(bot.lastDamagerId, killReward);
        if (this.player && bot.lastDamagerId === this.player.id) {
          this.kills += 1;
          this.cameraTrauma = Math.min(0.6, this.cameraTrauma + 0.22);
          // TankBody.ts:208 player kill notification
          this.pushNotification(`You've killed ${bot.name || 'an unnamed tank'}`, '#000000', 5000);
        }
      } else if (this.player && bot.lastDamagerId === this.player.id) {
        this.kills += 1;
        this.cameraTrauma = Math.min(0.6, this.cameraTrauma + 0.16);
        this.pushNotification(`You've killed ${bot.name || 'an unnamed tank'}`, '#000000', 5000);
      }
      this.spawnParticles(bot.x, 1.2, bot.z, bot.colorHex, 20, 12, 1.25);
      soundEngine.playExplosion(1.2);

      if (this.mode === 'tag' && this.arenaState === 'open') {
        const newTeam: TeamId =
          killer && killer.team !== 'none' && killer.team !== 'neutral'
            ? killer.team
            : bot.team;
        const didChange = newTeam !== bot.team;
        this.removeOwnedProjectiles(bot.id);
        this.recolorActorTeam(bot, newTeam);
        const respawnLvl = computeRespawnLevel(bot.level);
        bot.score = levelToScore(respawnLvl);
        bot.stats = [0, 0, 0, 0, 0, 0, 0, 0];
        this.swapTankTurret(bot, TANK_MAP[0]);
        this.maybeUpgradeBot(bot);
        const tagBotAvoid: { x: number; z: number }[] = [];
        if (this.player) tagBotAvoid.push(this.player);
        for (const other of this.bots) {
          if (other.id !== bot.id) tagBotAvoid.push(other);
        }
        if (this.boss) tagBotAvoid.push(this.boss);
        const respawn = getSpawnPoint(
          'tag',
          newTeam,
          this.arenaHalf,
          this.mazeBlocks,
          false,
          Math.random,
          tagBotAvoid,
          this.teamBases
        );
        bot.x = respawn.x;
        bot.z = respawn.z;
        bot.prevX = respawn.x;
        bot.prevZ = respawn.z;
        bot.vx = 0;
        bot.vz = 0;
        bot.hp = bot.maxHp;
        bot.spawnTick = this.tickCount;
        bot.hasSpawnShield = true;
        bot.damageReduction = 0;
        bot.lastDamagerId = null;
        bot.rig.root.position.set(bot.x, 0, bot.z);
        if (didChange) tagConverted = true;
      } else {
        bot.deathHandled = true;
        bot.flashTicks = 0;
        bot.hasSpawnShield = false;
        bot.deletingFrame = 5;
      }
    }

    if (capturedDominatorChanged && this.mode === 'domination' && this.arenaState === 'open') {
      const doms = this.bots.filter((b) => b.isDominator);
      if (doms.length === 4) {
        const firstTeam = doms[0].team;
        if (firstTeam !== 'neutral' && doms.every((d) => d.team === firstTeam)) {
          // Domination.ts:143-148 persistent winning team notification
          this.beginArenaEnd(
            firstTeam === this.playerTeam ? 'victory' : 'defeat',
            false,
            {
              text: `${TEAM_NAME_UPPER[firstTeam]} HAS WON THE GAME!`,
              colorHex: `#${TEAM_COLOR_MAP[firstTeam].toString(16).padStart(6, '0')}`,
            }
          );
        }
      }
    }

    const regularBots = this.bots.filter(
      (b) =>
        !b.isDominator &&
        !b.isMothership &&
        !b.isArenaCloser &&
        b.hp > 0 &&
        b.deletingFrame === null
    );

    if (
      tagConverted &&
      this.mode === 'tag' &&
      this.arenaState === 'open' &&
      this.player &&
      regularBots.length > 0
    ) {
      if (regularBots.every((b) => b.team === this.player?.team)) {
        // Tag.ts:178-183 persistent winning team notification
        this.beginArenaEnd('victory', false, {
          text: `${TEAM_NAME_UPPER[this.playerTeam]} HAS WON THE GAME!`,
          colorHex: `#${TEAM_COLOR_MAP[this.playerTeam].toString(16).padStart(6, '0')}`,
        });
      }
    }

    if (
      this.mode === 'survival' &&
      this.arenaState === 'open' &&
      this.player &&
      this.player.hp > 0 &&
      regularBots.length === 0
    ) {
      this.beginArenaEnd('victory', true);
    }

    // Check player defeat / Tag conversion
    if (this.player && this.player.hp <= 0) {
      this.spawnParticles(this.player.x, 1.4, this.player.z, this.player.colorHex, 30, 14, 1.5);
      soundEngine.playExplosion(1.6);

      if (this.mode === 'tag' && this.arenaState === 'open') {
        const killer =
          this.player.lastDamagerId !== null ? this.findTankById(this.player.lastDamagerId) : null;
        const convertedTeam: TeamId =
          killer && killer.team !== 'none' && killer.team !== 'neutral'
            ? killer.team
            : this.playerTeam;
        const didChange = convertedTeam !== this.playerTeam;
        this.removeOwnedProjectiles(this.player.id);
        this.playerTeam = convertedTeam;
        this.recolorActorTeam(this.player, convertedTeam);
        const respawnLvl = computeRespawnLevel(this.player.level);
        this.player.score = levelToScore(respawnLvl);
        this.player.stats = [0, 0, 0, 0, 0, 0, 0, 0];
        this.swapTankTurret(this.player, TANK_MAP[0]);
        const tagPlayerAvoid: { x: number; z: number }[] = [...this.bots];
        if (this.boss) tagPlayerAvoid.push(this.boss);
        const respawn = getSpawnPoint(
          'tag',
          convertedTeam,
          this.arenaHalf,
          this.mazeBlocks,
          true,
          Math.random,
          tagPlayerAvoid,
          this.teamBases
        );
        this.player.x = respawn.x;
        this.player.z = respawn.z;
        this.player.prevX = respawn.x;
        this.player.prevZ = respawn.z;
        this.player.vx = 0;
        this.player.vz = 0;
        this.player.hp = this.player.maxHp;
        this.player.spawnTick = this.tickCount;
        this.player.hasSpawnShield = true;
        this.player.damageReduction = 0;
        this.player.lastDamagerId = null;
        this.player.rig.root.position.set(this.player.x, 0, this.player.z);
        if (regularBots.length > 0 && regularBots.every((b) => b.team === convertedTeam)) {
          // Tag.ts:178-183 persistent winning team notification
          this.beginArenaEnd(didChange ? 'defeat' : 'victory', false, {
            text: `${TEAM_NAME_UPPER[convertedTeam]} HAS WON THE GAME!`,
            colorHex: `#${TEAM_COLOR_MAP[convertedTeam].toString(16).padStart(6, '0')}`,
          });
        }
        this.pushHudSnapshot();
        return;
      }

      if (Math.floor(this.player.score) > this.bestScore) {
        this.bestScore = Math.floor(this.player.score);
        try {
          localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(this.bestScore));
        } catch {
          // Ignore storage errors
        }
      }
      this.pendingRespawnLevel = computeRespawnLevel(this.player.level);
      if (this.arenaState === 'open') {
        this.outcome = 'defeat';
      }
      this.setPhase('gameover');
      return;
    }

    // Maintain shapes & bots (no respawns in Survival/Sandbox or once arena is over/closing)
    this.maintainShapes(this.getTargetShapeCount());
    if (this.arenaState === 'open' && this.mode !== 'survival' && this.mode !== 'sandbox') {
      const targetBots = this.mode === 'tag' ? 11 : 12;
      this.maintainBots(targetBots);
    }
  }

  private applyDynamicArenaHalf(nextHalf: number): void {
    if (nextHalf >= this.arenaHalf) return;
    this.arenaHalf = nextHalf;
    const scaleRatio = this.arenaHalf / this.initialArenaHalf;
    if (this.arenaFloorMesh) {
      this.arenaFloorMesh.scale.set(scaleRatio, scaleRatio, 1);
    }
  }

  private awardScoreToOwner(ownerId: number, amount: number): void {
    const actor = this.findTankById(ownerId);
    if (!actor || actor.isDominator || actor.isMothership || actor.isArenaCloser || amount <= 0) return;
    actor.score += amount;
    this.syncTankLevelAndMetrics(actor);
  }

  private tryClaimSquareDrone(
    ownerId: number,
    x: number,
    z: number,
    squareRotY = 0,
    scoreReward = 10
  ): boolean {
    const actor = this.findTankById(ownerId);
    if (!actor || !actor.tankDef.flags?.canClaimSquares) return false;

    // TankBody.ts:230-234 pick a random eligible necrodrone barrel with < (11 + Reload) drones
    const maxPerBarrel = 11 + (actor.stats[StatIndex.Reload] ?? 0);
    const eligibleBarrelIndices: number[] = [];
    for (let bi = 0; bi < actor.tankDef.barrels.length; bi++) {
      if (actor.tankDef.barrels[bi].bullet.type !== 'necrodrone') continue;
      let countForBarrel = 0;
      for (const p of this.projectiles) {
        // Drone.ts:76,85-86: keep counting deleting NecromancerSquares until removed after DeletionAnimation
        if (
          p.ownerId === actor.id &&
          p.kind === 'necrodrone' &&
          p.barrelIndex === bi
        ) {
          countForBarrel++;
        }
      }
      if (countForBarrel < maxPerBarrel) {
        eligibleBarrelIndices.push(bi);
      }
    }
    if (eligibleBarrelIndices.length === 0) return false;

    const chosenBarrelIdx =
      eligibleBarrelIndices[Math.floor(Math.random() * eligibleBarrelIndices.length)];
    const necroBullet = actor.tankDef.barrels[chosenBarrelIdx]?.bullet;
    const metrics = computeTankMetrics(actor.tankDef, actor.stats, actor.level);
    // NecromancerSquare.ts:61 sunchip inherits exact Square shape size (55 * SQRT1_2 * DIEP_TO_WORLD)
    const bulletRadius = 55 * Math.SQRT1_2 * DIEP_TO_WORLD;
    // NecromancerSquare.ts:43-44 sunchip color uses team color or Color.NecromancerSquare (no shiny color override)
    const droneColor = actor.team === 'none' ? COLORS.necroSquare : actor.colorHex;
    const mat = new THREE.MeshStandardMaterial({
      color: droneColor,
      emissive: droneColor,
      emissiveIntensity: 0.28,
      roughness: 0.3,
      metalness: 0.2,
    });
    const mesh = new THREE.Mesh(this.necroGeo, mat);
    mesh.position.set(x, 1.88 * (actor.radius / 1.45), z);
    mesh.rotation.y = squareRotY;
    mesh.scale.setScalar(bulletRadius);
    mesh.castShadow = !this.isSoftwareGl;
    this.scene.add(mesh);

    // NecromancerSquare.ts:64-66 inherits exact square angle, no shiny 10x HP multiplier
    const bHealth = necroBullet?.health ?? 2;
    const bDamage = necroBullet?.damage ?? 0.42;
    const bSpeed = necroBullet?.speed ?? 0.72;
    const kin = computeProjectileTickKinematics(
      actor.stats[StatIndex.BulletSpeed] ?? 0,
      bSpeed,
      'necrodrone',
      1
    );

    this.projectiles.push({
      id: this.nextEntityId++,
      ownerId: actor.id,
      team: actor.team,
      isPlayerOwned: actor.isPlayer,
      kind: 'necrodrone',
      colorHex: droneColor,
      x,
      z,
      prevX: x,
      prevZ: z,
      vx: 0,
      vz: 0,
      moveAngle: squareRotY,
      posAngle: squareRotY,
      radius: bulletRadius,
      hp: metrics.bulletHealth * bHealth,
      maxHp: metrics.bulletHealth * bHealth,
      damagePerTick: metrics.bulletDamage * bDamage,
      minDamageMultiplier: 1,
      maxDamageMultiplier: 4,
      damageReduction: 1,
      absorbtionFactor: necroBullet?.absorbtionFactor ?? 1,
      pushFactor: 4,
      baseSpeed: 0, // NecromancerSquare.ts:46
      baseAccel: kin.baseAccel,
      spawnTick: this.tickCount,
      lifeTicks: Infinity,
      collisionEndTicks: 0,
      noOwnTeamCollision: false,
      onlySameOwnerCollision: true,
      canEscapeArena: false,
      canMoveThroughWalls: canTankMoveThroughWalls(actor.tankDef),
      subShootPos: 0,
      mesh,
      spawnX: x,
      spawnZ: z,
      baseY: mesh.position.y,
      launchedOnSpawn: false,
      barrelIndex: chosenBarrelIdx,
      canControl: true,
      droneRestCycle: true,
      droneTargetId: null,
      droneTargetKind: null,
      damagedThisTick: new Set(),
      lastDamagerId: null,
      scoreReward,
      deletingFrame: null,
      deathScale: 1,
      prevDeathScale: 1,
      deathOpacity: 1,
      prevDeathOpacity: 1,
      deathHandled: false,
    });
    return true;
  }

  private syncVisualState(alpha: number, dt: number): void {
    const t = Math.max(0, Math.min(1, alpha));
    const allTanks = [this.player, ...this.bots].filter((a): a is TankActor => Boolean(a));

    for (const actor of allTanks) {
      const ix = actor.prevX + (actor.x - actor.prevX) * t;
      const iz = actor.prevZ + (actor.z - actor.prevZ) * t;
      actor.rig.root.position.set(ix, 0, iz);
      actor.rig.hullGroup.rotation.y = lerpAngle(actor.prevHullYaw, actor.hullYaw, t);
      actor.rig.turretPivot.rotation.y = lerpAngle(actor.prevTurretYaw, actor.turretYaw, t);

      for (const slide of actor.rig.barrelSlides) {
        if (slide.recoilOffset > 0) {
          slide.recoilOffset = Math.max(0, slide.recoilOffset - dt * 1.8);
          slide.mesh.position.z = slide.baseZ - slide.recoilOffset;
        }
      }
      for (const slide of actor.rig.autoTurretSlides) {
        if (slide.recoilOffset > 0) {
          slide.recoilOffset = Math.max(0, slide.recoilOffset - dt * 1.6);
          slide.barrel.position.z = slide.baseZ - slide.recoilOffset;
        }
      }

      if (actor.rig.spinRing && actor.rig.spinRingSpeed !== 0) {
        actor.rig.spinRing.rotation.y += dt * actor.rig.spinRingSpeed;
      }
      if (actor.rig.spinRingSecondary && actor.rig.spinRingSecondarySpeed !== 0) {
        actor.rig.spinRingSecondary.rotation.y += dt * actor.rig.spinRingSecondarySpeed;
      }
      const vxSec = actor.vx * DIEP_TPS;
      const vzSec = actor.vz * DIEP_TPS;
      const speedSq = vxSec * vxSec + vzSec * vzSec;
      if (speedSq > 0.04) {
        const fwdX = Math.sin(actor.hullYaw);
        const fwdZ = Math.cos(actor.hullYaw);
        const signedSpeed = vxSec * fwdX + vzSec * fwdZ;
        const hullWorldScale = Math.max(
          0.2,
          actor.rig.root.scale.x * actor.rig.hullGroup.scale.x
        );
        const dsLocal = (signedSpeed * dt) / hullWorldScale;
        if (actor.rig.trackScrollUniform) {
          actor.rig.trackScrollUniform.value =
            (actor.rig.trackScrollUniform.value + dsLocal * actor.rig.trackUVScale) % 1;
        }
        for (const w of actor.rig.wheels) {
          w.mesh.rotation.x += dsLocal / w.radius;
        }
      }

      const interpDeathScale =
        actor.prevDeathScale + (actor.deathScale - actor.prevDeathScale) * t;
      const interpDeathOpacity =
        actor.prevDeathOpacity + (actor.deathOpacity - actor.prevDeathOpacity) * t;
      if (actor.deletingFrame !== null) {
        const baseScale = actor.isDominator
          ? DOMINATOR_RADIUS / 1.45
          : actor.isArenaCloser
            ? ARENA_CLOSER_RADIUS / 1.45
            : actor.radius / 1.45;
        actor.rig.root.scale.setScalar(baseScale * interpDeathScale);
      }

      // Camera.ts:300 other players are completely hidden at opacity === 0; own tank stays faintly visible
      actor.rig.root.visible =
        (actor.isPlayer || actor.visibility > 0) && interpDeathOpacity > 0.001;
      const baseOpacity = actor.isPlayer ? Math.max(0.12, actor.visibility) : actor.visibility;
      const opacity = actor.deletingFrame !== null ? baseOpacity * interpDeathOpacity : baseOpacity;
      for (const fm of actor.rig.fadeMaterials) {
        const wantTransparent = opacity < 0.99;
        if (fm.transparent !== wantTransparent) {
          fm.transparent = wantTransparent;
          fm.needsUpdate = true;
        }
        fm.opacity = opacity;
      }
      if (actor.rig.shadowDisc.material && !Array.isArray(actor.rig.shadowDisc.material)) {
        (actor.rig.shadowDisc.material as THREE.MeshBasicMaterial).opacity =
          0.72 * interpDeathOpacity;
      }

      if (actor.flashTicks > 0 || actor.hasSpawnShield) {
        for (const bm of actor.rig.bodyMaterials) {
          if (actor.flashTicks > 0) {
            bm.emissive.setHex(0xffffff);
            bm.emissiveIntensity = 0.7;
          } else if (actor.hasSpawnShield) {
            bm.emissive.setHex(COLORS.shiny);
            bm.emissiveIntensity = 0.25 + 0.15 * Math.sin(performance.now() * 0.01);
          }
        }
      } else {
        for (const bm of actor.rig.bodyMaterials) {
          if (bm.emissiveIntensity > 0) {
            bm.emissive.setHex(0x000000);
            bm.emissiveIntensity = 0;
          }
        }
      }
    }

    for (const p of this.projectiles) {
      const ixPhys = p.prevX + (p.x - p.prevX) * t;
      const iyPhys = p.baseY;
      const izPhys = p.prevZ + (p.z - p.prevZ) * t;
      let ix = ixPhys;
      let iy = iyPhys;
      let iz = izPhys;

      if (
        p.spawnTick === this.tickCount &&
        p.ownerId > 0 &&
        p.kind !== 'necrodrone' &&
        (p.barrelIndex !== undefined || p.autoTurretIndex !== undefined)
      ) {
        // No Wait launch: starts at the owner's live rendered barrel bore at t=0 and converges
        // directly to the launched physics position at t=1 (zero wait tick, zero sideways strafe lead).
        const owner = this.findTankById(p.ownerId);
        const barrelSlide =
          p.barrelIndex !== undefined ? owner?.rig.barrelSlides[p.barrelIndex] : undefined;
        const autoSlide =
          p.autoTurretIndex !== undefined ? owner?.rig.autoTurretSlides[p.autoTurretIndex] : undefined;
        const slideObj = barrelSlide?.mesh ?? autoSlide?.barrel;
        const tipZ = barrelSlide ? barrelSlide.muzzleZ : autoSlide?.halfLen ?? 0;
        if (owner && slideObj) {
          owner.rig.root.updateMatrixWorld(true);
          _v1.set(0, 0, tipZ);
          slideObj.localToWorld(_v1);
          const blendStart = 1 - t;
          ix = ixPhys + (_v1.x - p.spawnX) * blendStart;
          iy = iyPhys + (_v1.y - p.baseY) * blendStart;
          iz = izPhys + (_v1.z - p.spawnZ) * blendStart;
        }
      }

      p.mesh.position.set(ix, iy, iz);
      if (p.deletingFrame !== null) {
        const interpScale = p.prevDeathScale + (p.deathScale - p.prevDeathScale) * t;
        const interpOpacity = p.prevDeathOpacity + (p.deathOpacity - p.prevDeathOpacity) * t;
        p.mesh.scale.setScalar(p.radius * interpScale);
        p.mesh.visible = interpOpacity > 0.001;
        const mat = p.mesh.material as THREE.MeshStandardMaterial;
        if (!mat.transparent) {
          mat.transparent = true;
          mat.needsUpdate = true;
        }
        mat.opacity = interpOpacity;
        for (const child of p.mesh.children) {
          const cm = (child as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
          if (cm && cm !== this.sharedGunmetalMat) {
            if (!cm.transparent) {
              cm.transparent = true;
              cm.needsUpdate = true;
            }
            cm.opacity = interpOpacity;
          }
        }
      }

      if ((p.kind === 'drone' || p.kind === 'swarm') && p.mesh.geometry === this.droneGeo) {
        p.mesh.rotation.x = Math.PI / 2;
        p.mesh.rotation.z = -p.posAngle;
      } else if (
        p.kind === 'minion' ||
        p.kind === 'skimmer' ||
        p.kind === 'rocket' ||
        p.kind === 'trap' ||
        p.kind === 'necrodrone'
      ) {
        p.mesh.rotation.y = p.posAngle;
      }
    }

    const camX = this.player ? this.player.x : this.camera.position.x;
    const camZ = this.player ? this.player.z : this.camera.position.z;
    const shapeCullDistSq = 235 * 235;
    for (let i = 0; i < this.shapes.length; i++) {
      const s = this.shapes[i];
      const dxC = s.x - camX;
      const dzC = s.z - camZ;
      const isVisible = dxC * dxC + dzC * dzC <= shapeCullDistSq;
      if (s.mesh.visible !== isVisible) {
        s.mesh.visible = isVisible;
      }
      if (!isVisible) continue;

      const ix = s.prevX + (s.x - s.prevX) * t;
      const iz = s.prevZ + (s.z - s.prevZ) * t;
      s.mesh.position.set(ix, 0, iz);
      const ir = lerpAngle(s.prevRotY, s.rotY, t);
      if (s.kind === 'crasher' && !s.doIdleRotate) {
        s.mesh.rotation.y = ir;
      } else {
        s.bodyMesh.rotation.y = ir;
      }
      if (s.deletingFrame !== null) {
        const interpScale = s.prevDeathScale + (s.deathScale - s.prevDeathScale) * t;
        const interpOpacity = s.prevDeathOpacity + (s.deathOpacity - s.prevDeathOpacity) * t;
        const baseShapeScale = s.isLargeCrasher ? 55 / 35 : 1;
        s.mesh.scale.setScalar(baseShapeScale * interpScale);
        s.mesh.visible = interpOpacity > 0.001;
        if (s.clonedBodyMat) s.clonedBodyMat.opacity = interpOpacity;
        if (s.clonedEdgeMat) s.clonedEdgeMat.opacity = 0.45 * interpOpacity;
      } else {
        const wantMat = s.flashTicks > 0 ? SHAPE_FLASH_MATERIAL : getShapeBaseMaterial(s.kind, s.isShiny);
        if (s.bodyMesh.material !== wantMat) {
          s.bodyMesh.material = wantMat;
        }
      }
    }

    if (this.boss) {
      const ix = this.boss.prevX + (this.boss.x - this.boss.prevX) * t;
      const iz = this.boss.prevZ + (this.boss.z - this.boss.prevZ) * t;
      this.boss.mesh.position.set(ix, 0, iz);
      if (this.boss.deletingFrame !== null) {
        const interpScale =
          this.boss.prevDeathScale + (this.boss.deathScale - this.boss.prevDeathScale) * t;
        const interpOpacity =
          this.boss.prevDeathOpacity + (this.boss.deathOpacity - this.boss.prevDeathOpacity) * t;
        this.boss.mesh.scale.setScalar(interpScale);
        this.boss.mesh.visible = interpOpacity > 0.001;
        for (const bm of this.boss.fadeMaterials) {
          if (!bm.transparent) {
            bm.transparent = true;
            bm.needsUpdate = true;
          }
          bm.opacity = interpOpacity;
        }
      }
      const turret = this.boss.mesh.getObjectByName('turret');
      if (turret) {
        turret.rotation.y = lerpAngle(this.boss.prevRotY, this.boss.rotY, t);
        if (this.boss.kind === 'defender') {
          for (let i = 0; i < 3; i++) {
            const defPivot = turret.getObjectByName(`defenderTurret_${i}`);
            if (defPivot) {
              const worldAng = lerpAngle(
                this.boss.prevAutoTurretAngles[i] ?? 0,
                this.boss.autoTurretAngles[i] ?? 0,
                t
              );
              defPivot.rotation.y = worldAng - turret.rotation.y;
            }
          }
        }
      }
    }

    this.updateTpsCamera(dt, t);
  }

  private updateTpsCamera(dt: number, alpha = 1): void {
    const p = this.player;
    if (!p) return;

    const px = p.prevX + (p.x - p.prevX) * alpha;
    const pz = p.prevZ + (p.z - p.prevZ) * alpha;
    const metrics = computeTankMetrics(p.tankDef, p.stats, p.level);
    // Camera.ts:81 FOV = (0.55 * fieldFactor) / 1.01^((level - 1) / 2)
    const fieldZoomMult = 1 / metrics.fieldFactor;
    const levelZoomMult = Math.pow(1.01, (p.level - 1) / 2);

    // TankBody.ts:368-375 Predator right-click shifts camera coordinates by 1500 diep units without changing FOV
    const anchorX = px + (p.zoomActive ? p.zoomOffsetX : 0);
    const anchorZ = pz + (p.zoomActive ? p.zoomOffsetZ : 0);

    const targetFov = computeResponsiveFov(58, this.camera.aspect);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    const fwdX = Math.sin(this.aimYaw);
    const fwdZ = Math.cos(this.aimYaw);

    const camScale = Math.max(0.5, Math.min(2.0, this.settings.cameraDistance || 1));
    const pitchNorm = Math.sin(this.aimPitch);
    const camDist =
      11.8 *
      levelZoomMult *
      fieldZoomMult *
      camScale *
      (1.06 - pitchNorm * 0.28);
    const camHeight =
      (4.7 + pitchNorm * 11.2) *
      (0.7 + 0.3 * fieldZoomMult) *
      (0.55 + 0.45 * camScale);

    let desiredX = anchorX - fwdX * camDist;
    let desiredZ = anchorZ - fwdZ * camDist;
    let desiredY = camHeight;

    if (this.wallMeshes.length > 0 && !p.zoomActive) {
      _v1.set(px, 1.88, pz);
      _v2.set(desiredX - px, desiredY - 1.88, desiredZ - pz);
      const maxLen = _v2.length();
      if (maxLen > 0.1) {
        _v2.divideScalar(maxLen);
        _raycaster.set(_v1, _v2);
        _raycaster.far = maxLen;
        const hits = _raycaster.intersectObjects(this.wallMeshes, false);
        if (hits.length > 0 && hits[0].distance < maxLen) {
          const pullDist = Math.max(2.4, hits[0].distance - 0.6);
          desiredX = px + _v2.x * pullDist;
          desiredY = 1.88 + _v2.y * pullDist;
          desiredZ = pz + _v2.z * pullDist;
        }
      }
    }

    const followRate = 1 - Math.exp(-12 * dt);
    this.camPos.x = THREE.MathUtils.lerp(this.camPos.x, desiredX, followRate);
    this.camPos.y = THREE.MathUtils.lerp(this.camPos.y, desiredY, followRate);
    this.camPos.z = THREE.MathUtils.lerp(this.camPos.z, desiredZ, followRate);

    const lookAhead = 12.5 * fieldZoomMult;
    const targetLookX = anchorX + fwdX * lookAhead;
    const targetLookY = 1.9 - pitchNorm * 2.2;
    const targetLookZ = anchorZ + fwdZ * lookAhead;

    this.camLook.x = THREE.MathUtils.lerp(this.camLook.x, targetLookX, followRate);
    this.camLook.y = THREE.MathUtils.lerp(this.camLook.y, targetLookY, followRate);
    this.camLook.z = THREE.MathUtils.lerp(this.camLook.z, targetLookZ, followRate);

    let shakeX = 0;
    let shakeY = 0;
    if (this.cameraTrauma > 0.001) {
      const mag = this.cameraTrauma * this.cameraTrauma * 0.85;
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camLook);
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const slot = this.particles[i];
      if (!slot.active) continue;
      dirty = true;

      slot.life -= dt;
      if (slot.life <= 0) {
        slot.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }

      slot.vy -= 18 * dt;
      slot.x += slot.vx * dt;
      slot.y = Math.max(0.1, slot.y + slot.vy * dt);
      slot.z += slot.vz * dt;

      const s = slot.scale * (slot.life / slot.maxLife);
      _v1.set(slot.x, slot.y, slot.z);
      _scaleVec.set(s, s, s);
      _mat4.compose(_v1, _quat, _scaleVec);
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, slot.color);
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) {
        this.particleMesh.instanceColor.needsUpdate = true;
      }
    }
  }

  private pushHudSnapshot(): void {
    const p = this.player;
    const prog = p
      ? getLevelProgress(p.score)
      : { level: 1, currentLevelScore: 0, nextLevelScore: 4, progress: 0 };
    const tankDef = p ? p.tankDef : TANK_MAP[0];
    const stats = p ? [...p.stats] : [0, 0, 0, 0, 0, 0, 0, 0];

    const dominators = this.bots
      .filter((b) => b.isDominator)
      .sort((a, b) => a.dominatorIndex - b.dominatorIndex)
      .map((d) => ({
        id: d.dominatorIndex,
        x: d.x,
        z: d.z,
        team: d.team,
        hpRatio: d.maxHp > 0 ? Math.max(0, d.hp / d.maxHp) : 0,
      }));

    const motherships = this.bots
      .filter((b) => b.isMothership && b.hp > 0 && b.deletingFrame === null)
      .map((m) => ({
        team: m.team,
        name: m.name,
        hpRatio: m.maxHp > 0 ? Math.max(0, m.hp / m.maxHp) : 0,
        color: `#${m.colorHex.toString(16).padStart(6, '0')}`,
      }));

    const teamCounts =
      this.mode === 'tag'
        ? getTeamsForMode('tag').map((t) => {
            const count =
              (p && p.team === t && p.hp > 0 ? 1 : 0) +
              this.bots.filter(
                (b) =>
                  !b.isDominator &&
                  !b.isMothership &&
                  !b.isArenaCloser &&
                  b.hp > 0 &&
                  b.deletingFrame === null &&
                  b.team === t
              ).length;
            return {
              team: t,
              label: TEAM_LABEL_EN[t],
              count,
              color: `#${TEAM_COLOR_MAP[t].toString(16).padStart(6, '0')}`,
            };
          })
        : [];

    const scoreFloor = p ? Math.floor(p.score) : 0;
    const currLevelFloor = Math.floor(prog.currentLevelScore);
    const nextLevelFloor = Math.floor(prog.nextLevelScore);
    const levelExp = Math.max(0, scoreFloor - currLevelFloor);
    const levelExpMax = Math.max(1, nextLevelFloor - currLevelFloor);

    this.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      outcome: this.outcome,
      playerName: this.playerName,
      playerTeam: this.playerTeam,
      score: p ? Math.floor(p.score) : 0,
      bestScore: Math.max(this.bestScore, p ? Math.floor(p.score) : 0),
      level: prog.level,
      levelExp,
      levelExpMax,
      levelProgress: prog.progress,
      hp: p ? Math.max(0, Math.round(p.hp)) : 0,
      maxHp: p ? Math.round(p.maxHp) : 50,
      kills: this.kills,
      tankId: tankDef.id,
      tankName: tankDef.name,
      stats,
      statNames: tankDef.stats.map((s) => s.name),
      statMaxes: tankDef.stats.map((s) => s.max),
      skillPoints: getAvailableSkillPoints(prog.level, stats),
      availableUpgrades: getAvailableUpgrades(tankDef.id, prog.level, this.mode),
      autoAim: this.autoAim,
      autoFire: this.autoFire,
      autoSpin: this.autoSpin,
      godMode: this.godMode,
      settings: { ...this.settings },
      bossActive:
        this.boss && this.boss.hp > 0 && this.boss.deletingFrame === null
          ? {
              name: this.boss.name,
              hp: Math.max(0, Math.round(this.boss.hp)),
              maxHp: Math.round(this.boss.maxHp),
            }
          : null,
      dominators,
      motherships,
      teamCounts,
      aliveCount:
        (p && p.hp > 0 ? 1 : 0) +
        this.bots.filter(
          (b) =>
            !b.isDominator &&
            !b.isMothership &&
            !b.isArenaCloser &&
            b.hp > 0 &&
            b.deletingFrame === null
        ).length,
      arenaState: this.arenaState,
      notifications: (() => {
        const now = performance.now();
        this.notifications = this.notifications.filter(
          (n) => n.expiresAtMs < 0 || n.expiresAtMs > now
        );
        return this.notifications.slice();
      })(),
      survivalSeconds: Math.floor(this.survivalSeconds),
      minimapEntities: {
        playerX: p ? p.x : 0,
        playerZ: p ? p.z : 0,
        playerYaw: this.aimYaw,
        playerTeam: this.playerTeam,
        arenaHalf: this.arenaHalf,
        bots: this.bots
          .filter(
            (b) =>
              !b.isDominator &&
              !b.isMothership &&
              b.hp > 0 &&
              b.deletingFrame === null
          )
          .map((b) => ({
            x: b.x,
            z: b.z,
            color: `#${b.colorHex.toString(16).padStart(6, '0')}`,
            visible: b.visibility > 0,
          })),
        boss:
          this.boss && this.boss.hp > 0 && this.boss.deletingFrame === null
            ? { x: this.boss.x, z: this.boss.z }
            : null,
        alphas: this.shapes
          .filter((s) => s.kind === 'alpha' && s.hp > 0 && s.deletingFrame === null)
          .map((s) => ({ x: s.x, z: s.z })),
        blocks: this.mazeBlocks,
        bases: this.teamBases.map((base) => ({
          x: base.x,
          z: base.z,
          w: base.w,
          d: base.d,
          color: `#${base.colorHex.toString(16).padStart(6, '0')}`,
        })),
        dominators: dominators.map((d) => ({
          x: d.x,
          z: d.z,
          team: d.team,
          color: `#${TEAM_COLOR_MAP[d.team].toString(16).padStart(6, '0')}`,
        })),
        motherships: this.bots
          .filter((b) => b.isMothership && b.hp > 0 && b.deletingFrame === null)
          .map((m) => ({
            x: m.x,
            z: m.z,
            team: m.team,
            color: `#${m.colorHex.toString(16).padStart(6, '0')}`,
          })),
      },
    });
  }

  // Event listeners
  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    this.keys.add(e.code);

    if (
      !e.repeat &&
      (this.phase === 'playing' || this.phase === 'paused') &&
      (e.code === 'Escape' || e.code === 'KeyP')
    ) {
      e.preventDefault();
      this.togglePause();
      return;
    }

    if (this.phase === 'playing') {
      if (e.code === 'KeyE' && !e.repeat) {
        this.toggleAutoFire();
        return;
      }
      if (e.code === 'KeyC' && !e.repeat) {
        this.toggleAutoSpin();
        return;
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        if (!e.repeat) {
          soundEngine.unlock();
          this.shiftHeld = true;
          this.syncPlayerSpecialFromLiveInput();
        }
        return;
      }
      // Stat hotkeys 1-8 (Diep.io order: 1=Health Regen ... 8=Movement Speed)
      if (e.code.startsWith('Digit')) {
        const digit = parseInt(e.code.slice(5), 10);
        const statIdx = statHotkeyDigitToIndex(digit);
        if (statIdx !== null) {
          this.upgradeStat(statIdx);
        }
      }

      // Diep.io authentic Sandbox hotkeys
      if (this.mode === 'sandbox' && !e.repeat) {
        if (e.code === 'KeyK') {
          e.preventDefault();
          this.sandboxLevelUp();
          return;
        }
        if (e.code === 'Backslash' || e.code === 'IntlBackslash' || e.key === '\\') {
          e.preventDefault();
          this.sandboxCycleTank(-1);
          return;
        }
        if (e.code === 'Semicolon' || e.key === ';') {
          e.preventDefault();
          this.sandboxToggleGodMode();
          return;
        }
        if (e.code === 'KeyO') {
          e.preventDefault();
          this.sandboxSuicide();
          return;
        }
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.shiftHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      this.syncPlayerSpecialFromLiveInput();
    }
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.mouseFiring = false;
    this.touchFiring = false;
    this.isMouseDragging = false;
    this.shiftHeld = false;
    this.rightMouseHeld = false;
    this.touchSpecialHeld = false;
    this.specialHeld = false;
    this.syncPlayerSpecialFromLiveInput();
    this.joyX = 0;
    this.joyY = 0;
    this.aimJoyX = 0;
    this.aimJoyY = 0;
    this.aimJoyActive = false;
  };

  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  private onCanvasPointerDown = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (this.phase !== 'playing') return;
    soundEngine.unlock();
    if (e.button === 0) {
      this.mouseFiring = true;
      this.isMouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 2) {
      this.rightMouseHeld = true;
      this.syncPlayerSpecialFromLiveInput();
    }
  };

  private onWindowPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0) {
      this.mouseFiring = false;
      this.isMouseDragging = false;
    } else if (e.button === 2) {
      this.rightMouseHeld = false;
      this.syncPlayerSpecialFromLiveInput();
    }
  };

  private onWindowPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (this.phase !== 'playing') return;
    if (document.pointerLockElement === this.renderer.domElement) {
      this.aimYaw -= e.movementX * 0.0038;
      this.aimPitch = Math.max(0.05, Math.min(1.22, this.aimPitch + e.movementY * 0.0048));
    } else if (this.isMouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.aimYaw -= dx * 0.0056;
      this.aimPitch = Math.max(0.05, Math.min(1.22, this.aimPitch + dy * 0.0056));
    }
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (this.phase === 'playing') e.preventDefault();
  };

  private onResize = (): void => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = computeResponsiveFov(58, aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents(): void {
    const canvas = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    window.addEventListener('resize', this.onResize);
    canvas.addEventListener('pointerdown', this.onCanvasPointerDown);
    window.addEventListener('pointerup', this.onWindowPointerUp);
    window.addEventListener('pointermove', this.onWindowPointerMove);
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.timeoutId) clearTimeout(this.timeoutId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onCanvasPointerDown);
    window.removeEventListener('pointerup', this.onWindowPointerUp);
    window.removeEventListener('pointermove', this.onWindowPointerMove);
    canvas.removeEventListener('contextmenu', this.onContextMenu);

    this.clearDynamicEntities();
    while (this.arenaGroup.children.length > 0) {
      const child = this.arenaGroup.children[0];
      this.arenaGroup.remove(child);
      disposeOwnedObject3D(child);
    }
    this.bulletGeo.dispose();
    this.droneGeo.dispose();
    this.trapGeo.dispose();
    this.necroGeo.dispose();
    this.minionGeo.dispose();
    this.minionBarrelGeo.dispose();
    this.skimmerSideGeo.dispose();
    this.rocketThrusterGeo.dispose();
    this.sharedGunmetalMat.dispose();
    this.outerFloorMat?.dispose();
    if (this.particleMesh) {
      this.particleMesh.geometry.dispose();
      const pm = this.particleMesh.material;
      if (Array.isArray(pm)) pm.forEach((m) => m.dispose());
      else pm.dispose();
    }

    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
