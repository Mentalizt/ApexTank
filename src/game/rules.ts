import { TANK_MAP, DiepTankDef } from './tankDefinitions';

export const COLORS = {
  barrel: 0x999999,
  playerBody: 0x00b2e1,
  enemyRed: 0xf14e54,
  enemyPurple: 0xbf7ff5,
  enemyGreen: 0x00e16e,
  square: 0xffe869,
  triangle: 0xfc7677,
  pentagon: 0x768dfc,
  crasher: 0xf177dd,
  shiny: 0x8aff69,
  necroSquare: 0xfcc376,
  fallen: 0xc0c0c0,
  mazeWall: 0xbbbbbb,
} as const;

export type GameMode =
  | 'ffa'
  | '2tdm'
  | '4tdm'
  | 'domination'
  | 'tag'
  | 'maze'
  | 'sandbox'
  | 'mothership'
  | 'survival';

export type TeamId = 'none' | 'blue' | 'red' | 'purple' | 'green' | 'neutral';

export const TEAM_COLOR_MAP: Record<TeamId, number> = {
  none: COLORS.playerBody,
  blue: 0x00b2e1,
  red: 0xf14e54,
  purple: 0xbf7ff5,
  green: 0x00e16e,
  neutral: 0xffe869,
};

export const TEAM_LABEL_EN: Record<TeamId, string> = {
  none: 'Free for All',
  blue: 'Blue',
  red: 'Red',
  purple: 'Purple',
  green: 'Green',
  neutral: 'Neutral',
};

/** Exact TeamEntity.ts ColorsTeamName uppercase names for GH notifications. */
export const TEAM_NAME_UPPER: Record<TeamId, string> = {
  none: '',
  blue: 'BLUE',
  red: 'RED',
  purple: 'PURPLE',
  green: 'GREEN',
  neutral: 'NEUTRAL',
};

export interface TeamBaseZone {
  team: TeamId;
  x: number;
  z: number;
  w: number;
  d: number;
  colorHex: number;
}

export interface DominatorSpec {
  id: number;
  x: number;
  z: number;
  name?: string;
  prefix?: string;
}

export const enum StatIndex {
  MovementSpeed = 0,
  Reload = 1,
  BulletDamage = 2,
  BulletPenetration = 3,
  BulletSpeed = 4,
  BodyDamage = 5,
  MaxHealth = 6,
  HealthRegen = 7,
}

export const STAT_LABELS_EN = [
  'Movement Speed',
  'Reload',
  'Bullet Damage',
  'Bullet Penetration',
  'Bullet Speed',
  'Body Damage',
  'Max Health',
  'Health Regen',
] as const;

export const STAT_COLORS = [
  '#4ce8c0',
  '#82eb5e',
  '#f05656',
  '#ebaa4b',
  '#56a8f5',
  '#be6df2',
  '#f26dc9',
  '#f5d44b',
] as const;

/**
 * Exact Diep.io / GitHub client visual & hotkey (1-8) order:
 * 1=Health Regen (7), 2=Max Health (6), 3=Body Damage (5), 4=Bullet Speed (4),
 * 5=Bullet Penetration (3), 6=Bullet Damage (2), 7=Reload (1), 8=Movement Speed (0).
 */
export const STAT_DISPLAY_ORDER: readonly StatIndex[] = [
  StatIndex.HealthRegen,
  StatIndex.MaxHealth,
  StatIndex.BodyDamage,
  StatIndex.BulletSpeed,
  StatIndex.BulletPenetration,
  StatIndex.BulletDamage,
  StatIndex.Reload,
  StatIndex.MovementSpeed,
];

export function statHotkeyDigitToIndex(digit: number): StatIndex | null {
  if (!Number.isInteger(digit) || digit < 1 || digit > 8) return null;
  return STAT_DISPLAY_ORDER[digit - 1];
}

const MAX_PLAYER_LEVEL = 45;

// Exact Diep.io level-to-score table ported from diepcustom/src/Const/Enums.ts
const levelToScoreTable: number[] = Array(MAX_PLAYER_LEVEL).fill(0);
for (let i = 1; i < MAX_PLAYER_LEVEL; ++i) {
  levelToScoreTable[i] =
    levelToScoreTable[i - 1] + (40 / 9) * 1.06 ** (i - 1) * Math.min(31, i);
}

export function levelToScore(level: number): number {
  if (level >= MAX_PLAYER_LEVEL) return levelToScoreTable[MAX_PLAYER_LEVEL - 1];
  if (level <= 1) return 0;
  return levelToScoreTable[level - 1];
}

export function scoreToLevel(score: number): number {
  if (score <= 0) return 1;
  for (let i = MAX_PLAYER_LEVEL - 1; i >= 0; --i) {
    if (score >= levelToScoreTable[i]) {
      return i + 1;
    }
  }
  return 1;
}

export function getLevelProgress(score: number): {
  level: number;
  currentLevelScore: number;
  nextLevelScore: number;
  progress: number;
} {
  const level = scoreToLevel(score);
  const currentLevelScore = levelToScore(level);
  if (level >= MAX_PLAYER_LEVEL) {
    return {
      level,
      currentLevelScore,
      nextLevelScore: currentLevelScore,
      progress: 1,
    };
  }
  const nextLevelScore = levelToScore(level + 1);
  const span = Math.max(1, nextLevelScore - currentLevelScore);
  return {
    level,
    currentLevelScore,
    nextLevelScore,
    progress: Math.max(0, Math.min(1, (score - currentLevelScore) / span)),
  };
}

/**
 * Exact stat points formula from diepcustom/src/Native/Camera.ts:
 * if (level <= 0) return 0;
 * if (level <= 28) return level - 1;
 * return Math.floor(level / 3) + 18;
 * Total at Lv45 = Math.floor(45/3) + 18 = 33 points.
 */
function getTotalSkillPointsForLevel(level: number): number {
  const clamped = Math.max(0, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  if (clamped <= 0) return 0;
  if (clamped <= 28) return clamped - 1;
  return Math.floor(clamped / 3) + 18;
}

export function getAvailableSkillPoints(level: number, allocatedStats: number[]): number {
  const total = getTotalSkillPointsForLevel(level);
  const used = allocatedStats.reduce((sum, v) => sum + v, 0);
  return Math.max(0, total - used);
}

export function canAllocateStat(
  tankDef: DiepTankDef,
  level: number,
  allocatedStats: number[],
  statIdx: number
): boolean {
  if (statIdx < 0 || statIdx >= 8) return false;
  const maxForStat = tankDef.stats[statIdx]?.max ?? 7;
  if (allocatedStats[statIdx] >= maxForStat) return false;
  return getAvailableSkillPoints(level, allocatedStats) > 0;
}

export function getAvailableUpgrades(
  currentTankId: number,
  level: number,
  _mode?: GameMode
): DiepTankDef[] {
  const current = TANK_MAP[currentTankId];
  if (!current) return [];
  return current.upgrades
    .map((id) => TANK_MAP[id])
    .filter((t): t is DiepTankDef => Boolean(t && !t.flags.devOnly && level >= t.levelRequirement));
}

export function isTeamMode(mode: GameMode): boolean {
  return mode === '2tdm' || mode === '4tdm' || mode === 'domination' || mode === 'tag' || mode === 'mothership';
}

export function getArenaHalfForMode(mode: GameMode): number {
  // Exact abcxff/diepcustom arena half-sizes (Diep units * DIEP_TO_WORLD):
  // Sandbox.ts:58 -> floor(25 * sqrt(1)) * 100 / 2 = 1250
  // Survival.ts:98 -> floor(25 * sqrt(12)) * 100 / 2 = 4300
  // Maze.ts:41-43 -> 40 * 635 / 2 = 12700
  // Arena.ts:89, Team2.ts:30, Team4.ts:30, Domination.ts:30, Tag.ts:38, Mothership.ts:29 -> 11150
  if (mode === 'sandbox') return 1250 * DIEP_TO_WORLD;
  if (mode === 'survival') return 4300 * DIEP_TO_WORLD;
  if (mode === 'maze') return 12700 * DIEP_TO_WORLD;
  return 11150 * DIEP_TO_WORLD;
}

/**
 * Expands vertical FOV exclusively when aspect < 1 (portrait mode) so the left/right
 * horizontal span stays wide like desktop/square instead of cropping tightly.
 * Landscape mode (aspect >= 1) returns baseFovDeg unchanged.
 */
export function computeResponsiveFov(baseFovDeg: number, aspect: number): number {
  if (!Number.isFinite(aspect) || aspect >= 1) return baseFovDeg;
  const clampedAspect = Math.max(0.45, aspect);
  const refAspect = 0.96;
  if (clampedAspect >= refAspect) return baseFovDeg;
  const baseHalfRad = (baseFovDeg * Math.PI) / 360;
  const targetTanHalfV = Math.tan(baseHalfRad) * (refAspect / clampedAspect);
  return Math.min(104, (Math.atan(targetTanHalfV) * 360) / Math.PI);
}

export function getTeamsForMode(mode: GameMode): TeamId[] {
  if (mode === '2tdm' || mode === 'domination' || mode === 'mothership') return ['blue', 'red'];
  if (mode === '4tdm' || mode === 'tag') return ['blue', 'red', 'purple', 'green'];
  return ['none'];
}

/**
 * Exact abcxff/diepcustom Team2.ts:58 / Team4.ts:80 / Domination.ts:86 / Mothership.ts:96 / Tag.ts:80,97:
 * Initial player team assignment is uniform random across the mode's teams (and 'none' outside team modes).
 */
export function pickInitialPlayerTeam(mode: GameMode, rng: () => number = Math.random): TeamId {
  const teams = getTeamsForMode(mode);
  if (teams.length <= 1) return teams[0] ?? 'none';
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * teams.length);
  return teams[idx] ?? teams[0];
}

export interface DominationCornerFlip {
  blueZSign: 1 | -1;
  redZSign: 1 | -1;
}

/**
 * Exact abcxff/diepcustom Gamemodes/Domination.ts:56-66 random corner assignment:
 * Blue is placed on the left wall (top or bottom randomly); Red on the right wall (top or bottom independently).
 */
export function rollDominationCornerFlip(rng = Math.random): DominationCornerFlip {
  let flipLeft = rng() > 0.5 ? 1 : -1;
  const flipRight = rng() > 0.5 ? -1 : 1;
  const blueZSign = (-flipRight) as 1 | -1; // i=0, side=-1 -> side * flipRight
  flipLeft *= -1;
  const redZSign = flipLeft as 1 | -1; // i=1, side=+1 -> side * flipLeft
  return { blueZSign, redZSign };
}

export function getTeamBases(
  mode: GameMode,
  arenaHalf: number,
  dominationFlip?: DominationCornerFlip
): TeamBaseZone[] {
  if (mode === '2tdm') {
    // Team2.ts:31: baseWidth = arenaSize / (3 + 1/3) * 0.6 (= 2007 Diep units at 11150)
    const stripW = (arenaHalf / (3 + 1 / 3)) * 0.6;
    const fullD = arenaHalf * 2;
    return [
      {
        team: 'blue',
        x: -arenaHalf + stripW * 0.5,
        z: 0,
        w: stripW,
        d: fullD,
        colorHex: TEAM_COLOR_MAP.blue,
      },
      {
        team: 'red',
        x: arenaHalf - stripW * 0.5,
        z: 0,
        w: stripW,
        d: fullD,
        colorHex: TEAM_COLOR_MAP.red,
      },
    ];
  }
  if (mode === 'domination') {
    // Domination.ts:31,56-66: baseSize = arenaSize / (3 + 1/3) (= 3345 Diep units at 11150)
    const cornerSize = arenaHalf / (3 + 1 / 3);
    const offset = arenaHalf - cornerSize * 0.5;
    const blueZ = (dominationFlip?.blueZSign ?? -1) * offset;
    const redZ = (dominationFlip?.redZSign ?? 1) * offset;
    return [
      { team: 'blue', x: -offset, z: blueZ, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.blue },
      { team: 'red', x: offset, z: redZ, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.red },
    ];
  }
  if (mode === '4tdm') {
    // Team4.ts:31: baseSize = arenaSize / (3 + 1/3) (= 3345 Diep units at 11150)
    const cornerSize = arenaHalf / (3 + 1 / 3);
    const offset = arenaHalf - cornerSize * 0.5;
    return [
      { team: 'blue', x: -offset, z: -offset, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.blue },
      { team: 'red', x: offset, z: offset, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.red },
      { team: 'purple', x: offset, z: -offset, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.purple },
      { team: 'green', x: -offset, z: offset, w: cornerSize, d: cornerSize, colorHex: TEAM_COLOR_MAP.green },
    ];
  }
  return [];
}

export function getDominatorSpawns(arenaHalf: number): DominatorSpec[] {
  // Exact abcxff/diepcustom Domination.ts:74-81: d = arenaSize / 2.5
  const d = arenaHalf / 2.5;
  return [
    { id: 0, x: -d, z: -d, name: 'NW Dominator', prefix: 'NW ' },
    { id: 1, x: d, z: -d, name: 'NE Dominator', prefix: 'NE ' },
    { id: 2, x: -d, z: d, name: 'SW Dominator', prefix: 'SW ' },
    { id: 3, x: d, z: d, name: 'SE Dominator', prefix: 'SE ' },
  ];
}

export function isPointInBase(x: number, z: number, base: TeamBaseZone, pad = 0): boolean {
  return (
    Math.abs(x - base.x) <= base.w * 0.5 + pad &&
    Math.abs(z - base.z) <= base.d * 0.5 + pad
  );
}

export function getSpawnPoint(
  mode: GameMode,
  team: TeamId,
  arenaHalf: number,
  blocks: MazeBlock[],
  isPlayer: boolean,
  rng = Math.random,
  avoidActors: readonly { x: number; z: number }[] = [],
  basesOverride?: TeamBaseZone[]
): { x: number; z: number } {
  const bases = basesOverride ?? getTeamBases(mode, arenaHalf);
  const teamBase = bases.find((b) => b.team === team);
  if (teamBase) {
    // Team2.ts:74 / Team4.ts:83 / Domination.ts:102 -> getRandomPosition(base)
    const x = teamBase.x + (rng() - 0.5) * teamBase.w;
    const z = teamBase.z + (rng() - 0.5) * teamBase.d;
    return clampCircleAgainstBlocks(x, z, 1.45, blocks, arenaHalf);
  }

  // Exact abcxff/diepcustom Native/Arena.ts:131-179 findSpawnLocation + findPlayerSpawnLocation
  const minClear = 1000 * DIEP_TO_WORLD; // 1000 Diep units
  const minClearSq = minClear * minClear;
  const fullSpan = arenaHalf * 2;
  const isValidLoc = (px: number, pz: number): boolean => {
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (Math.abs(px - b.x) <= b.w * 0.5 + 1.45 && Math.abs(pz - b.z) <= b.d * 0.5 + 1.45) {
        return false;
      }
    }
    return true;
  };

  const findSpawnLocation = (): { x: number; z: number } => {
    let x = rng() * fullSpan - arenaHalf;
    let z = rng() * fullSpan - arenaHalf;
    for (let attempt = 0; attempt < 20; attempt++) {
      if (!isValidLoc(x, z)) {
        x = rng() * fullSpan - arenaHalf;
        z = rng() * fullSpan - arenaHalf;
        continue;
      }
      let tooClose = false;
      for (let i = 0; i < avoidActors.length; i++) {
        const a = avoidActors[i];
        const dx = a.x - x;
        const dz = a.z - z;
        if (dx * dx + dz * dz < minClearSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) {
        x = rng() * fullSpan - arenaHalf;
        z = rng() * fullSpan - arenaHalf;
        continue;
      }
      break;
    }
    return { x, z };
  };

  let pos = findSpawnLocation();
  if (isPlayer) {
    // Arena.ts:166-178: players spawn outside the inner [-arenaHalf/2, arenaHalf/2] center square
    for (let attempt = 0; attempt < 20; attempt++) {
      if (Math.max(pos.x, pos.z) < arenaHalf / 2 && Math.min(pos.x, pos.z) > -arenaHalf / 2) {
        pos = findSpawnLocation();
        continue;
      }
      break;
    }
  }

  return clampCircleAgainstBlocks(pos.x, pos.z, 1.45, blocks, arenaHalf);
}

// Exact abcxff/diepcustom simulation constants (src/config.ts, Entity/Object.ts, Entity/Live.ts, Entity/Tank/TankBody.ts)
export const DIEP_MSPT = 40;
export const DIEP_TPS = 25;
export const DIEP_TICK_DT = DIEP_MSPT / 1000; // 0.04s per game tick
export const DIEP_TO_WORLD = 1.45 / 50; // 0.029 world units per Diep unit (TankBody baseSize 50 -> 1.45)
export const DIEP_ARENA_PADDING = 200 * DIEP_TO_WORLD; // Arena.ts:84 ARENA_PADDING = 200
export const DIEP_FRICTION = 0.9; // Object.ts:282 (-0.1 * velocity.magnitude per tick)
export const DIEP_VEL_STOP_EPS = 0.01 * DIEP_TO_WORLD; // Object.ts:277
export const DIEP_SPAWN_SHIELD_TICKS = 374; // TankBody.ts:386
export const DIEP_FAST_REGEN_TICKS = 15 * DIEP_TPS; // 15s at 25 TPS (singleplayer)
export const DIEP_BOSS_SPAWN_INTERVAL_TICKS = 3 * 60 * DIEP_TPS; // 3 minutes at 25 TPS (singleplayer)
export const DIEP_TANK_PUSH_FACTOR = 8; // FieldGroups.ts:340 default pushFactor
export const DIEP_BOSS_PUSH_FACTOR = 8; // FieldGroups.ts:340 default pushFactor
export const DIEP_BOSS_ABSORBTION_FACTOR = 0.05; // AbstractBoss.ts:124
export const DIEP_WALL_PUSH_FACTOR = 2; // MazeWall.ts:43 & TeamBase.ts:46

export interface ComputedTankMetrics {
  baseSize: number;
  scaleFactor: number;
  radius: number;
  moveAccelPerTick: number;
  moveSpeed: number;
  maxHealth: number;
  regenPerTick: number;
  regenPerSec: number;
  bodyDamagePerTick: number;
  bodyDamagePerSec: number;
  absorbtionFactor: number;
  fieldFactor: number;
  reloadTicks: number;
  reloadInterval: number;
  bulletDamage: number;
  bulletHealth: number;
  bulletAccelPerTick: number;
  bulletSpeed: number;
}

/**
 * Exact stat calculations ported from abcxff/diepcustom:
 * - TankBody.ts (size, speed, maxHealth, regenPerTick, bodyDamage, reloadTime)
 * - Barrel.ts (bulletAccel)
 * - Bullet.ts (bullet damage & health)
 */
export function computeTankMetrics(
  tankDef: DiepTankDef,
  stats: number[],
  level: number
): ComputedTankMetrics {
  const spdStat = stats[StatIndex.MovementSpeed] ?? 0;
  const reloadStat = stats[StatIndex.Reload] ?? 0;
  const dmgStat = stats[StatIndex.BulletDamage] ?? 0;
  const penStat = stats[StatIndex.BulletPenetration] ?? 0;
  const bSpdStat = stats[StatIndex.BulletSpeed] ?? 0;
  const bodyDmgStat = stats[StatIndex.BodyDamage] ?? 0;
  const maxHpStat = stats[StatIndex.MaxHealth] ?? 0;
  const regenStat = stats[StatIndex.HealthRegen] ?? 0;

  // TankBody.ts:154 (respects baseSizeOverride if defined)
  const baseSize =
    tankDef.baseSizeOverride ??
    (tankDef.sides === 4
      ? Math.SQRT2 * 32.5
      : tankDef.sides === 16
        ? Math.SQRT2 * 25
        : 50);

  // Camera.ts:64 / TankBody.ts scaleFactor = Math.pow(1.01, level - 1)
  const clampedLv = Math.max(1, level);
  const scaleFactor = Math.pow(1.01, clampedLv - 1);
  const radius = baseSize * scaleFactor * DIEP_TO_WORLD;

  // TankBody.ts:250-251: movementSpeed in Diep units/tick -> scaled by DIEP_TO_WORLD
  const moveAccelPerTick =
    ((tankDef.speed * 2.55 * Math.pow(1.07, spdStat)) /
      Math.pow(1.015, clampedLv - 1)) *
    DIEP_TO_WORLD;
  // Terminal velocity under 0.9 per-tick friction is 10 * moveAccelPerTick per tick
  const moveSpeed = moveAccelPerTick * 10 * DIEP_TPS;

  // TankBody.ts:237
  const maxHealth =
    tankDef.maxHealth + 2 * (clampedLv - 1) + maxHpStat * 20;

  // TankBody.ts:244 (per tick at 25 TPS)
  const regenPerTick = (maxHealth * 4 * regenStat + maxHealth) / 25000;
  const regenPerSec = regenPerTick * DIEP_TPS;

  // TankBody.ts:234
  const bodyDamagePerTick = bodyDmgStat + 5 + (tankDef.bodyDamage ?? 0);
  const bodyDamagePerSec = bodyDamagePerTick * DIEP_TPS;

  // TankBody.ts:247
  const reloadTicks = 15 * Math.pow(0.914, reloadStat);
  const reloadInterval = reloadTicks * DIEP_TICK_DT;

  // Bullet.ts:83-84
  const bulletDamage = 7 + dmgStat * 3;
  const bulletHealth = 1.5 * penStat + 2;

  // Barrel.ts:199 (base bulletAccel at barrel.speed = 1)
  const bulletAccelPerTick = (20 + bSpdStat * 3) * DIEP_TO_WORLD;
  const bulletSpeed = bulletAccelPerTick * DIEP_TPS;

  return {
    baseSize,
    scaleFactor,
    radius,
    moveAccelPerTick,
    moveSpeed,
    maxHealth,
    regenPerTick,
    regenPerSec,
    bodyDamagePerTick,
    bodyDamagePerSec,
    absorbtionFactor: tankDef.absorbtionFactor ?? 1,
    fieldFactor: tankDef.fieldFactor ?? 1,
    reloadTicks,
    reloadInterval,
    bulletDamage,
    bulletHealth,
    bulletAccelPerTick,
    bulletSpeed,
  };
}

/**
 * Exact GitHub Barrel.ts + Bullet.ts + Trap.ts + Drone.ts + NecromancerSquare.ts
 * initial launch speed (applied at spawnTick + 1) and per-tick cruise acceleration
 * (applied via maintainVelocity every subsequent tick), in 3D world units/tick.
 */
export function computeProjectileTickKinematics(
  bulletSpeedStat: number,
  barrelSpeedMult: number,
  kind: string,
  scatterRate = 1,
  rng: () => number = Math.random
): { baseSpeed: number; baseAccel: number } {
  const barrelBulletAccel =
    (20 + Math.max(0, bulletSpeedStat) * 3) * (barrelSpeedMult || 1);
  if (kind === 'trap') {
    // Trap.ts:36-37
    return {
      baseSpeed: (barrelBulletAccel / 2 + 30 - rng() * scatterRate) * DIEP_TO_WORLD,
      baseAccel: 0,
    };
  }
  if (kind === 'necrodrone') {
    // NecromancerSquare.ts:44
    return {
      baseSpeed: 0,
      baseAccel: barrelBulletAccel * DIEP_TO_WORLD,
    };
  }
  if (kind === 'drone' || kind === 'swarm' || kind === 'minion') {
    // Drone.ts:71
    return {
      baseSpeed: ((barrelBulletAccel + 30 - rng() * scatterRate) / 3) * DIEP_TO_WORLD,
      baseAccel: barrelBulletAccel * DIEP_TO_WORLD,
    };
  }
  // Bullet.ts:81-82
  return {
    baseSpeed: (barrelBulletAccel + 30 - rng() * scatterRate) * DIEP_TO_WORLD,
    baseAccel: barrelBulletAccel * DIEP_TO_WORLD,
  };
}

/**
 * Exact GitHub TankBody.ts:239-241 health scaling when Max Health changes:
 * stays full if already full; otherwise scales proportionally instead of granting flat free HP.
 */
export function scaleHealthOnMaxChange(
  hp: number,
  prevMaxHp: number,
  nextMaxHp: number
): number {
  if (prevMaxHp <= 0) return nextMaxHp;
  if (hp >= prevMaxHp - 0.001) return nextMaxHp;
  if (nextMaxHp !== prevMaxHp) {
    return Math.max(0, Math.min(nextMaxHp, hp * (nextMaxHp / prevMaxHp)));
  }
  return hp;
}

/**
 * Exact GitHub TankBody.ts:293 + Live.ts:145-149 health regeneration per tick (40ms):
 * - Passive regen = (maxHealth * 4 * HealthRegen + maxHealth) / 25000
 * - Fast Regen when tick - lastDamageTick >= 750 (30s) = +maxHealth / 250
 */
export function computeRegenPerTick(
  maxHealth: number,
  regenStat: number,
  ticksSinceDamage: number
): number {
  const baseRegen = (maxHealth * 4 * Math.max(0, regenStat) + maxHealth) / 25000;
  const fastRegen = ticksSinceDamage >= DIEP_FAST_REGEN_TICKS ? maxHealth / 250 : 0;
  return baseRegen + fastRegen;
}

export const VISIBILITY_RATE_DAMAGE = 0.2;

export const DOMINATOR_LEVEL = 75;
export const DOMINATOR_MAX_HEALTH = 6000 + 2 * (DOMINATOR_LEVEL - 1); // Dominator.ts:62 + TankBody.ts:286 = 6148
export const DOMINATOR_RADIUS = 160 * DIEP_TO_WORLD; // Dominator.ts:75 (SIZE = 160)
export const MOTHERSHIP_LEVEL = 140;
export const MOTHERSHIP_MAX_HEALTH = 7000; // Mothership.ts:69
export const MOTHERSHIP_STATS = [7, 7, 7, 7, 7, 7, 7, 1] as const; // Mothership.ts:66-67
export const BOSS_RELOAD_TICKS = 15 * Math.pow(0.914, 7); // AbstractBoss.ts:139
export const BOSS_RELOAD_INTERVAL = BOSS_RELOAD_TICKS * DIEP_TICK_DT;
export const PASSIVE_ROTATION_PER_TICK = 0.01; // AI.ts:74 AI.PASSIVE_ROTATION
export const SHAPE_TURN_TIMEOUT = 300; // AbstractShape.ts:32 TURN_TIMEOUT
export const CRASHER_VIEW_RANGE_DIEP = 2000; // Crasher.ts:59
export const DRONE_VIEW_RANGE_DIEP = 900; // Drone.ts:55
export const AUTO_TURRET_VIEW_RANGE_DIEP = 1700; // AI.ts:79 / AutoTurret.ts
export const AUTO_AIM_RANGE_DIEP = 1500; // Player auto-aim, auto-aim drones, and bot detection/attack range
export const AIM_PITCH_MIN = 0.05;
export const AIM_PITCH_MAX = 1.22;
export const PLAYER_DRONE_MIN_GOAL_DIST = 3.0;
export const PLAYER_DRONE_MAX_GOAL_DIST = AUTO_AIM_RANGE_DIEP * DIEP_TO_WORLD;

/**
 * Maps camera vertical pitch (0.05 = looking up toward horizon, 1.22 = looking down near tank)
 * to forward drone/minion goal distance so scrolling/dragging vertically moves drones along the screen.
 */
export function computePlayerDroneGoalDistance(aimPitch: number): number {
  const clamped = Math.max(AIM_PITCH_MIN, Math.min(AIM_PITCH_MAX, aimPitch));
  const t = (AIM_PITCH_MAX - clamped) / (AIM_PITCH_MAX - AIM_PITCH_MIN);
  return (
    PLAYER_DRONE_MIN_GOAL_DIST +
    t * t * (PLAYER_DRONE_MAX_GOAL_DIST - PLAYER_DRONE_MIN_GOAL_DIST)
  );
}

/**
 * Exact projectile lifespan in ticks ported from abcxff/diepcustom:
 * - lifeLength === -1: Infinity (Overseer / Overlord / Necromancer / Summoner / Fallen Overlord drones)
 * - Trap (Trap.ts:43): (600 * lifeLength) >> 3 ticks
 * - Drone / Swarm / Minion / NecromancerSquare (Drone.ts:65 / Swarm.ts:31): 88 * lifeLength ticks
 * - Standard Bullet / Rocket / Skimmer (Bullet.ts:86): 75 * lifeLength ticks
 */
export function computeProjectileLifeTicks(kind: string, lifeLength: number): number {
  if (lifeLength < 0) return Infinity;
  if (kind === 'trap') return (600 * (lifeLength || 8)) >> 3;
  if (
    kind === 'swarm' ||
    kind === 'drone' ||
    kind === 'minion' ||
    kind === 'necrodrone'
  ) {
    return 88 * (lifeLength || 1);
  }
  return 75 * (lifeLength || 1);
}

/**
 * Exact Trap.ts:42 tick count when onlySameOwnerCollision swaps to noOwnTeamCollision.
 */
export function computeTrapCollisionEndTicks(lifeLength: number): number {
  return (75 * (lifeLength || 8)) >> 3;
}

/**
 * Exact Barrel.ts:153 tank recoil impulse per shot in 3D world units/tick:
 * addVelocity(angle + PI, recoil * 2) * DIEP_TO_WORLD
 */
export function computeTankRecoilPerTick(barrelRecoil: number): number {
  return Math.max(0, barrelRecoil) * 2 * DIEP_TO_WORLD;
}

/**
 * Exact Barrel.ts:58-82 ShootCycle.tick() state machine.
 * Checks threshold BEFORE incrementing pos, resets to reloadTime * delay (+1 post-increment),
 * and caps idle pos at reloadTime (preserving delay ticks upon target/input acquisition).
 */
export function stepShootCycleTick(
  pos: number,
  reloadTime: number,
  delay: number,
  shouldFire: boolean
): { nextPos: number; fired: boolean } {
  if (pos >= reloadTime && !shouldFire) {
    return { nextPos: reloadTime, fired: false };
  }
  if (pos >= reloadTime * (1 + delay)) {
    return { nextPos: reloadTime * delay + 1, fired: true };
  }
  return { nextPos: pos + 1, fired: false };
}

/**
 * Exact AI.ts:207-255 perpendicular velocity lead prediction for AutoTurret, Defender, and Dominator.
 * Operates identically in world units/tick (scale-invariant with DIEP_TO_WORLD).
 */
export function computeAiAimPrediction(
  ownerX: number,
  ownerZ: number,
  targetX: number,
  targetZ: number,
  targetVx: number,
  targetVz: number,
  aimSpeedPerTick: number
): { x: number; z: number } {
  const movementSpeed = aimSpeedPerTick * 1.6;
  if (movementSpeed <= 0.001) {
    return { x: targetX, z: targetZ };
  }
  const dx = targetX - ownerX;
  const dz = targetZ - ownerZ;
  const dist = Math.hypot(dx, dz) || 1;
  const perpX = dz / dist;
  const perpZ = -dx / dist;
  const maxPerp = movementSpeed * 0.9;
  const entPerp = Math.max(
    -maxPerp,
    Math.min(maxPerp, perpX * targetVx + perpZ * targetVz)
  );
  const direct = Math.sqrt(movementSpeed * movementSpeed - entPerp * entPerp);
  const offset = ((entPerp / direct) * dist) / 2;
  return {
    x: targetX + offset * perpX,
    z: targetZ + offset * perpZ,
  };
}

/**
 * Exact AI.ts:97, Dominator.ts:79, and AutoTurret.ts:94 aim prediction policy:
 * - Defaults to false in AI.ts:97 (Arena Closer, Drones, Minions, Shapes)
 * - Explicitly enabled (doAimPrediction = true) only on Dominator and AutoTurret (including Defender mounted turrets)
 */
export function shouldAiUseAimPrediction(
  actorType: 'arenaCloser' | 'dominator' | 'autoTurret' | 'drone' | 'minion'
): boolean {
  return actorType === 'dominator' || actorType === 'autoTurret';
}

export interface CirclePushResult {
  collided: boolean;
  nx: number;
  nz: number;
  overlap: number;
}

export function resolveCircleCollision(
  ax: number,
  az: number,
  ar: number,
  bx: number,
  bz: number,
  br: number
): CirclePushResult {
  const dx = bx - ax;
  const dz = bz - az;
  const minDist = ar + br;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { collided: false, nx: 0, nz: 0, overlap: 0 };
  }
  const dist = Math.sqrt(distSq);
  if (dist < 1e-5) {
    return { collided: true, nx: 1, nz: 0, overlap: minDist };
  }
  return {
    collided: true,
    nx: dx / dist,
    nz: dz / dist,
    overlap: minDist - dist,
  };
}

/**
 * Diep.io mutual collision damage exchange ported from abcxff/diepcustom Live.ts:77-85.
 * Uses damageReduction (0 when invulnerable/spawn shield/TeamBase) and ensures overkill clamps
 * proportionally via ratio = max(1 - hp1/dF2, 1 - hp2/dF1).
 */
export function computeLiveCollisionExchange(
  hpA: number,
  rawDmgAToB: number,
  reductionA: number,
  hpB: number,
  rawDmgBToA: number,
  reductionB: number
): { nextHpA: number; nextHpB: number; dealtToA: number; dealtToB: number } {
  if (hpA <= 0 || hpB <= 0 || (reductionA === 0 && reductionB === 0)) {
    return {
      nextHpA: Math.max(0, hpA),
      nextHpB: Math.max(0, hpB),
      dealtToA: 0,
      dealtToB: 0,
    };
  }
  const dF1 = rawDmgAToB * reductionB; // damage A emits onto B
  const dF2 = rawDmgBToA * reductionA; // damage B emits onto A
  const capA = dF2 <= 0 ? 1 : hpA / dF2;
  const capB = dF1 <= 0 ? 1 : hpB / dF1;
  const mult = Math.max(0, Math.min(1, capA, capB));
  const dealtToB = dF1 > 0 ? Math.max(0, dF1 * mult) : 0;
  const dealtToA = dF2 > 0 ? Math.max(0, dF2 * mult) : 0;
  const rawNextA = hpA - dealtToA;
  const rawNextB = hpB - dealtToB;
  return {
    nextHpA: rawNextA <= 0.0001 ? 0 : rawNextA,
    nextHpB: rawNextB <= 0.0001 ? 0 : rawNextB,
    dealtToA,
    dealtToB,
  };
}

export type EntityCombatRole =
  | 'bullet'
  | 'trap'
  | 'drone'
  | 'swarm'
  | 'minion'
  | 'necrodrone'
  | 'skimmer'
  | 'rocket'
  | 'shape'
  | 'boss'
  | 'tank';

function getDamageMultiplierBounds(role: EntityCombatRole): { min: number; max: number } {
  switch (role) {
    case 'bullet':
    case 'trap':
    case 'skimmer':
    case 'rocket':
      return { min: 0.25, max: 1 };
    case 'drone':
    case 'swarm':
    case 'minion':
      return { min: 1, max: 1 };
    case 'necrodrone':
    case 'shape':
    case 'boss':
      return { min: 1, max: 4 };
    case 'tank':
      return { min: 1, max: 6 };
  }
}

/**
 * Exact abcxff/diepcustom Live.ts:77-80 common damage multiplier:
 * common = Math.max(a.minDamageMultiplier, b.minDamageMultiplier)
 *        * Math.min(a.maxDamageMultiplier, b.maxDamageMultiplier)
 */
export function computeLiveCommonMultiplier(
  roleA: EntityCombatRole,
  roleB: EntityCombatRole
): number {
  const a = getDamageMultiplierBounds(roleA);
  const b = getDamageMultiplierBounds(roleB);
  return Math.max(a.min, b.min) * Math.min(a.max, b.max);
}

/**
 * Exact shape damagePerTick from abcxff/diepcustom Square/Triangle/Pentagon/Crasher:
 * Square=2, Triangle=2, Crasher=2, Pentagon=3, Alpha Pentagon=5.
 */
export function computeShapeTickDamage(
  kind: 'square' | 'triangle' | 'pentagon' | 'alpha' | 'crasher'
): number {
  if (kind === 'alpha') return 5;
  if (kind === 'pentagon') return 3;
  return 2;
}

/**
 * Exact tank damagePerTick from abcxff/diepcustom TankBody.ts:101 + Dominator.ts:95:
 * Normal tank: 5 + bodyDamageStat + (tankDef.bodyDamage ?? 0); Dominator: fixed 10.
 */
export function computeTankTickDamage(
  tankDef: DiepTankDef,
  stats: number[],
  isDominator = false
): number {
  if (isDominator) return 10;
  return 5 + (stats[StatIndex.BodyDamage] ?? 0) + (tankDef.bodyDamage ?? 0);
}

/**
 * Exact bullet pushFactor from abcxff/diepcustom Bullet.ts:79:
 * ((7 / 3) + bulletDamageStat) * barrelDamageMult * absorbtionFactor
 */
export function computeBulletPushFactor(
  bulletDamageStat: number,
  damageMult = 1,
  absorbtionFactor = 1
): number {
  return ((7 / 3) + Math.max(0, bulletDamageStat)) * (damageMult || 1) * (absorbtionFactor ?? 1);
}

/**
 * Exact kill reward from abcxff/diepcustom Camera.ts:70: levelToScore(victimLevel) capped at Lv45.
 */
export function computeKillScoreReward(victimLevel: number): number {
  return Math.round(levelToScore(Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(victimLevel)))));
}

export type ShapeKind = 'square' | 'triangle' | 'pentagon' | 'alpha' | 'crasher';

export interface ShapePhysicsData {
  pushFactor: number;
  absorbtionFactor: number;
  baseRotation: number;
  baseOrbit: number;
  baseVelocityPerTick: number;
  targettingSpeedPerTick: number;
}

/**
 * Exact shape physics properties from abcxff/diepcustom
 * (AbstractShape.ts, Square.ts, Triangle.ts, Pentagon.ts, Crasher.ts, FieldGroups.ts:339-340):
 */
export function getShapePhysicsData(
  kind: ShapeKind,
  isLarge = false
): ShapePhysicsData {
  switch (kind) {
    case 'alpha':
      return {
        pushFactor: 11,
        absorbtionFactor: 0.05,
        baseRotation: PASSIVE_ROTATION_PER_TICK / 2,
        baseOrbit: 0.0025,
        baseVelocityPerTick: 0.5 * DIEP_TO_WORLD,
        targettingSpeedPerTick: 0,
      };
    case 'pentagon':
      return {
        pushFactor: 11,
        absorbtionFactor: 0.5,
        baseRotation: PASSIVE_ROTATION_PER_TICK / 2,
        baseOrbit: 0.0025,
        baseVelocityPerTick: 0.5 * DIEP_TO_WORLD,
        targettingSpeedPerTick: 0,
      };
    case 'crasher':
      return isLarge
        ? {
            pushFactor: 12,
            absorbtionFactor: 0.1,
            baseRotation: PASSIVE_ROTATION_PER_TICK,
            baseOrbit: 0.005,
            baseVelocityPerTick: 1 * DIEP_TO_WORLD,
            targettingSpeedPerTick: 2.64 * DIEP_TO_WORLD,
          }
        : {
            pushFactor: 8,
            absorbtionFactor: 2.0,
            baseRotation: PASSIVE_ROTATION_PER_TICK,
            baseOrbit: 0.005,
            baseVelocityPerTick: 1 * DIEP_TO_WORLD,
            targettingSpeedPerTick: 2.602 * DIEP_TO_WORLD,
          };
    case 'square':
    case 'triangle':
    default:
      return {
        pushFactor: 8,
        absorbtionFactor: 1.0,
        baseRotation: PASSIVE_ROTATION_PER_TICK,
        baseOrbit: 0.005,
        baseVelocityPerTick: 1 * DIEP_TO_WORLD,
        targettingSpeedPerTick: 0,
      };
  }
}

/**
 * Exact Object.ts:286 knockback per tick in 3D world units/tick:
 * kbMagnitude = receiver.absorbtionFactor * sender.pushFactor * DIEP_TO_WORLD
 */
export function computeObjectKnockbackPerTick(
  receiverAbsorbtion: number,
  senderPush: number,
  againstSolidOrBase = false
): number {
  let kb = receiverAbsorbtion * senderPush * DIEP_TO_WORLD;
  if (againstSolidOrBase) kb /= 0.3;
  return Math.max(0, kb);
}

/**
 * Exact barrel launch scatter from abcxff/diepcustom Barrel.ts:150:
 * (Math.PI / 180) * scatterRate * (rng() - 0.5) * 10
 */
export function computeBulletScatterOffset(
  scatterRate: number,
  rng: () => number = Math.random
): number {
  return (Math.PI / 180) * (scatterRate || 1) * (rng() - 0.5) * 10;
}

/**
 * Exact abcxff/diepcustom Barrel.ts:25 alwaysShoot:
 * (barrel.forceFire) || (barrel.bullet.type === "drone") || (barrel.bullet.type === "minion")
 */
export function shouldBarrelAutoSpawn(barrel: {
  forceFire?: boolean;
  canControlDrones?: boolean;
  bullet: { type: string };
}): boolean {
  return Boolean(
    barrel.forceFire ||
      barrel.bullet.type === 'drone' ||
      barrel.bullet.type === 'minion'
  );
}

/**
 * Exact abcxff/diepcustom Barrel.ts:34 per-barrel droneCount cap:
 * - Necromancer returns 0 (never shoots drones directly from barrels)
 * - Battleship (4294967295) returns null (unlimited per-barrel, uses swarm lifespan)
 * - Overlord (2), Overseer (4), Manager (8), Factory (6), Mothership (2) return exact barrel cap
 */
export function getBarrelDroneCap(barrel: {
  droneCount?: number;
  bullet: { type: string };
}): number | null {
  const bt = barrel.bullet.type;
  if (bt !== 'drone' && bt !== 'necrodrone' && bt !== 'minion') return null;
  if (typeof barrel.droneCount === 'number') {
    if (barrel.droneCount >= 1000) return null;
    return Math.max(0, barrel.droneCount);
  }
  return bt === 'necrodrone' ? 0 : 4;
}

/**
 * Exact abcxff/diepcustom TankBody.ts:158 + Barrel.ts:171 wall passthrough flag (Arena Closer id=16 or absorbtionFactor === 0).
 */
export function canTankMoveThroughWalls(tankDef: DiepTankDef): boolean {
  return tankDef.absorbtionFactor === 0 || tankDef.id === 16;
}

export interface MazeBlock {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

const MAZE_CELL_EMPTY = 0;
const MAZE_CELL_WALL = 1;
const MAZE_CELL_ACCESSIBLE = 2;
const MAZE_CELL_PLACED_WALL = 3;

/**
 * Exact damocles MazeGenerator ported from abcxff/diepcustom/src/Misc/MazeGenerator.ts + Gamemodes/Maze.ts:
 * - GRID_SIZE = 40, CELL_SIZE = 635 (ARENA_SIZE = 25400 -> arenaHalf = 12700 * DIEP_TO_WORLD)
 * - baseSeedCount = 45, seedCountVariation = 30, turnChance = 0.2, branchChance = 0.2, terminationChance = 0.2
 * - Sprinkles up to 10 isolated single walls clear of other walls
 * - BFS flood-fill from [0, 0] to seal inaccessible enclosed pockets
 * - Greedy rectangle merge into clean 3D MazeBlocks
 */
export function generateMazeWalls(arenaHalfSize: number, seed = 42): MazeBlock[] {
  let s = seed >>> 0;
  const nextRand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };

  const size = 40; // Gamemodes/Maze.ts:41 GRID_SIZE = 40
  const cellSize = (arenaHalfSize * 2) / size; // 635 * DIEP_TO_WORLD at Maze arena size
  const maze = new Uint8Array(size * size);

  const get = (gx: number, gz: number): number => {
    if (gx < 0 || gz < 0 || gx >= size || gz >= size) return MAZE_CELL_EMPTY;
    return maze[gz * size + gx];
  };
  const set = (gx: number, gz: number, val: number): void => {
    if (gx >= 0 && gz >= 0 && gx < size && gz < size) {
      maze[gz * size + gx] = val;
    }
  };
  const isBorder = (gx: number, gz: number): boolean =>
    gx <= 0 || gz <= 0 || gx >= size - 1 || gz >= size - 1;
  const canPlaceWall = (gx: number, gz: number): boolean => !isBorder(gx, gz);

  // Gamemodes/Maze.ts:46-52 exact generator parameters
  const baseSeedCount = 45;
  const seedCountVariation = 30;
  const turnChance = 0.2;
  const branchChance = 0.2;
  const terminationChance = 0.2;

  const seedCount = baseSeedCount + Math.floor((nextRand() - 0.5) * seedCountVariation);
  const maxSeedCount = baseSeedCount + seedCountVariation;
  const seeds: { x: number; z: number }[] = [];

  for (let i = 0; i < 10000 && seeds.length < seedCount; i++) {
    const sx = Math.floor(nextRand() * size - 1);
    const sz = Math.floor(nextRand() * size - 1);
    if (!canPlaceWall(sx, sz)) continue;
    if (seeds.some((a) => Math.abs(sx - a.x) <= 3 && Math.abs(sz - a.z) <= 3)) continue;
    seeds.push({ x: sx, z: sz });
    set(sx, sz, MAZE_CELL_WALL);
  }

  const dirs: readonly [number, number][] = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];

  for (let si = 0; si < seeds.length; si++) {
    const cur = { x: seeds[si].x, z: seeds[si].z };
    let dir = dirs[Math.floor(nextRand() * 4)];
    let termination = 1;

    while (termination >= terminationChance) {
      termination = nextRand();
      cur.x += dir[0];
      cur.z += dir[1];
      if (!canPlaceWall(cur.x, cur.z)) break;
      set(cur.x, cur.z, MAZE_CELL_WALL);

      if (nextRand() <= branchChance) {
        if (seeds.length > maxSeedCount) continue;
        const ortho = dirs.filter((d) => d[0] !== dir[0] && d[1] !== dir[1]);
        const branchDir = ortho[Math.floor(nextRand() * ortho.length)];
        const bx = cur.x + branchDir[0];
        const bz = cur.z + branchDir[1];
        seeds.push({ x: bx, z: bz });
        set(cur.x, cur.z, MAZE_CELL_WALL);
      } else if (nextRand() <= turnChance) {
        const ortho = dirs.filter((d) => d[0] !== dir[0] && d[1] !== dir[1]);
        dir = ortho[Math.floor(nextRand() * ortho.length)];
      }
    }
  }

  // MazeGenerator.ts:132-145 sprinkle up to 10 isolated single walls clear of other walls
  for (let i = 0; i < 10; i++) {
    const sx = Math.floor(nextRand() * size - 1);
    const sz = Math.floor(nextRand() * size - 1);
    if (!canPlaceWall(sx, sz)) continue;
    let nearWall = false;
    for (let dx = -3; dx <= 3 && !nearWall; dx++) {
      for (let dz = -3; dz <= 3; dz++) {
        if (get(sx + dx, sz + dz) === MAZE_CELL_WALL) {
          nearWall = true;
          break;
        }
      }
    }
    if (!nearWall) set(sx, sz, MAZE_CELL_WALL);
  }

  // MazeGenerator.ts:148-183 BFS flood-fill from [0, 0] to seal inaccessible enclosed pockets
  const queue: [number, number][] = [[0, 0]];
  set(0, 0, MAZE_CELL_ACCESSIBLE);
  const visited = new Set<number>([0]);

  for (let head = 0; head < queue.length && head < size * size; head++) {
    const [cx, cz] = queue[head];
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= size || nz >= size) continue;
      if (get(nx, nz) !== MAZE_CELL_EMPTY) continue;
      const key = nz * size + nx;
      if (visited.has(key)) continue;
      visited.add(key);
      set(nx, nz, MAZE_CELL_ACCESSIBLE);
      queue.push([nx, nz]);
    }
  }

  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      const val = get(gx, gz);
      if (val !== MAZE_CELL_WALL && val !== MAZE_CELL_ACCESSIBLE) {
        set(gx, gz, MAZE_CELL_WALL);
      }
    }
  }

  // Greedy rectangle merge (MazeGenerator.ts:185-235)
  const blocks: MazeBlock[] = [];
  for (let gx = 0; gx < size; gx++) {
    for (let gz = 0; gz < size; gz++) {
      if (get(gx, gz) !== MAZE_CELL_WALL) continue;
      let gw = 0;
      while (gx + gw < size && get(gx + gw, gz) === MAZE_CELL_WALL) {
        set(gx + gw, gz, MAZE_CELL_PLACED_WALL);
        gw++;
      }
      if (gw === 0) continue;

      let gh = 1;
      outer: while (gz + gh < size) {
        for (let i = 0; i < gw; i++) {
          if (get(gx + i, gz + gh) !== MAZE_CELL_WALL) break outer;
        }
        for (let i = 0; i < gw; i++) {
          set(gx + i, gz + gh, MAZE_CELL_PLACED_WALL);
        }
        gh++;
      }

      const w = gw * cellSize;
      const d = gh * cellSize;
      const x = -arenaHalfSize + (gx + gw * 0.5) * cellSize;
      const z = -arenaHalfSize + (gz + gh * 0.5) * cellSize;
      blocks.push({ x, z, w, d, h: 5.4 });
    }
  }

  return blocks;
}

export function clampCircleAgainstBlocks(
  x: number,
  z: number,
  r: number,
  blocks: MazeBlock[],
  arenaHalfSize: number,
  paddedArena = false
): { x: number; z: number } {
  // Object.ts:382-395 keepInArena() clamps centers to +/- (arenaHalf + ARENA_PADDING) with no -r subtraction
  const maxBound = paddedArena
    ? arenaHalfSize + DIEP_ARENA_PADDING
    : arenaHalfSize - r;
  let nx = Math.max(-maxBound, Math.min(maxBound, x));
  let nz = Math.max(-maxBound, Math.min(maxBound, z));

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const halfW = b.w * 0.5;
    const halfD = b.d * 0.5;
    const closestX = Math.max(b.x - halfW, Math.min(b.x + halfW, nx));
    const closestZ = Math.max(b.z - halfD, Math.min(b.z + halfD, nz));
    const dx = nx - closestX;
    const dz = nz - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq < r * r) {
      const dist = Math.sqrt(distSq);
      if (dist > 1e-5) {
        const push = r - dist;
        nx += (dx / dist) * push;
        nz += (dz / dist) * push;
      } else {
        const penX = halfW + r - Math.abs(nx - b.x);
        const penZ = halfD + r - Math.abs(nz - b.z);
        if (penX < penZ) {
          nx += nx >= b.x ? penX : -penX;
        } else {
          nz += nz >= b.z ? penZ : -penZ;
        }
      }
    }
  }
  return { x: nx, z: nz };
}

/**
 * Exact shape score multipliers from abcxff/diepcustom Gamemodes:
 * Domination = 2x, Tag / Mothership / Survival = 3x, all other modes = 1x.
 */
export function getShapeScoreMultiplier(mode: GameMode): number {
  if (mode === 'domination') return 2;
  if (mode === 'tag' || mode === 'mothership' || mode === 'survival') return 3;
  return 1;
}

/**
 * Exact target shape count per mode from abcxff/diepcustom:
 * - Sandbox.ts:34 -> Math.floor(playerCount * 12.5) = 12 (for 1 player)
 * - Maze.ts:37 -> 1300
 * - Tag.ts:51-54 & Survival.ts:37-38 -> Math.floor(12.5 * Math.ceil((arenaWidthDiep / 2500) ** 2))
 * - ShapeManager.ts:109 (FFA, 2TDM, 4TDM, Domination, Mothership) -> 1000
 */
export function getTargetShapeCountForMode(mode: GameMode, arenaHalf: number): number {
  if (mode === 'sandbox') return 12;
  if (mode === 'maze') return 1300;
  if (mode === 'tag' || mode === 'survival') {
    const widthDiep = (arenaHalf * 2) / DIEP_TO_WORLD;
    return Math.floor(12.5 * Math.ceil((widthDiep / 2500) ** 2));
  }
  return 1000;
}

export interface RolledShapeSpec {
  kind: 'square' | 'triangle' | 'pentagon' | 'alpha' | 'crasher';
  hp: number;
  radius: number;
  baseReward: number;
  isShiny: boolean;
  isLargeCrasher?: boolean;
}

/**
 * Exact polygon zone & stat rules from abcxff/diepcustom ShapeManager + Square/Triangle/Pentagon/Crasher:
 * - Pentagon Nest (|x|,|z| < arenaHalf / 10): 95% Pentagon (100 HP / 130 XP), 5% Alpha Pentagon (3000 HP / 3000 XP)
 * - Crasher Zone (|x|,|z| < arenaHalf / 5 outside Nest): 80% Small Crasher (10 HP / 15 XP), 20% Large Crasher (30 HP / 25 XP)
 * - Outer Fields: 4% Pentagon (100/130), 16% Triangle (30/25), 80% Square (10/10)
 * - Shiny chance: 1 / 1,000,000 (10x HP, 100x XP)
 */
export function rollShapeSpec(
  x: number,
  z: number,
  arenaHalf: number,
  rng = Math.random
): RolledShapeSpec {
  const maxAbs = Math.max(Math.abs(x), Math.abs(z));
  const inNest = maxAbs < arenaHalf / 10;
  const inCrasherZone = !inNest && maxAbs < arenaHalf / 5;

  let kind: RolledShapeSpec['kind'] = 'square';
  let hp = 10;
  let radius = 55 * Math.SQRT1_2 * DIEP_TO_WORLD;
  let baseReward = 10;
  let isLargeCrasher = false;

  if (inNest) {
    // ShapeManager.ts:43 unconditional 5% Alpha Pentagon roll in Pentagon Nest
    if (rng() <= 0.05) {
      kind = 'alpha';
      hp = 3000;
      radius = 200 * Math.SQRT1_2 * DIEP_TO_WORLD;
      baseReward = 3000;
    } else {
      kind = 'pentagon';
      hp = 100;
      radius = 75 * Math.SQRT1_2 * DIEP_TO_WORLD;
      baseReward = 130;
    }
  } else if (inCrasherZone) {
    kind = 'crasher';
    isLargeCrasher = rng() < 0.2;
    hp = isLargeCrasher ? 30 : 10;
    radius = (isLargeCrasher ? 55 : 35) * Math.SQRT1_2 * DIEP_TO_WORLD;
    baseReward = isLargeCrasher ? 25 : 15;
  } else {
    const r = rng();
    if (r < 0.04) {
      kind = 'pentagon';
      hp = 100;
      radius = 75 * Math.SQRT1_2 * DIEP_TO_WORLD;
      baseReward = 130;
    } else if (r < 0.20) {
      kind = 'triangle';
      hp = 30;
      radius = 55 * Math.SQRT1_2 * DIEP_TO_WORLD;
      baseReward = 25;
    } else {
      kind = 'square';
      hp = 10;
      radius = 55 * Math.SQRT1_2 * DIEP_TO_WORLD;
      baseReward = 10;
    }
  }

  const isShiny = kind !== 'alpha' && kind !== 'crasher' && rng() < 1 / 1_000_000;
  if (isShiny) {
    hp *= 10;
    baseReward *= 100;
  }

  return { kind, hp, radius, baseReward, isShiny, isLargeCrasher };
}

/**
 * Checks whether segment (ax, az) -> (bx, bz) has unobstructed line of sight past all MazeBlocks.
 */
export function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  blocks: MazeBlock[]
): boolean {
  if (blocks.length === 0) return true;
  const dx = bx - ax;
  const dz = bz - az;
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const minX = blk.x - blk.w * 0.5;
    const maxX = blk.x + blk.w * 0.5;
    const minZ = blk.z - blk.d * 0.5;
    const maxZ = blk.z + blk.d * 0.5;

    let tmin = 0;
    let tmax = 1;
    if (Math.abs(dx) < 1e-6) {
      if (ax < minX || ax > maxX) continue;
    } else {
      let t1 = (minX - ax) / dx;
      let t2 = (maxX - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-6) {
      if (az < minZ || az > maxZ) continue;
    } else {
      let t1 = (minZ - az) / dz;
      let t2 = (maxZ - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmin <= tmax && tmax >= 0 && tmin <= 1) {
      return false;
    }
  }
  return true;
}

export type AuditBossKind =
  | 'guardian'
  | 'summoner'
  | 'fallenBooster'
  | 'fallenOverlord'
  | 'defender';

export interface BossSpec {
  name: string;
  maxHp: number;
  regenPerSec: number;
  scoreReward: number;
  maxDrones: number;
  patrolRadiusFactor: number;
}

/**
 * Exact boss parameters from abcxff/diepcustom (AbstractBoss.ts, Guardian.ts, Summoner.ts, FallenOverlord.ts, FallenBooster.ts, Defender.ts).
 */
export function getBossSpec(kind: AuditBossKind, mode: GameMode): BossSpec {
  const maxHp = 3000;
  const regenPerSec = maxHp / 1000; // maxHealth / 25000 per tick * 25 tps
  const scoreReward = 30000 * getShapeScoreMultiplier(mode);
  if (kind === 'guardian') {
    return {
      name: 'Guardian',
      maxHp,
      regenPerSec,
      scoreReward,
      maxDrones: 24,
      patrolRadiusFactor: 0.75,
    };
  }
  if (kind === 'summoner') {
    return {
      name: 'Summoner',
      maxHp,
      regenPerSec,
      scoreReward,
      maxDrones: 28,
      patrolRadiusFactor: 0.75,
    };
  }
  if (kind === 'fallenOverlord') {
    return {
      name: 'Fallen Overlord',
      maxHp,
      regenPerSec,
      scoreReward,
      maxDrones: 28,
      patrolRadiusFactor: 0.75,
    };
  }
  if (kind === 'fallenBooster') {
    return {
      name: 'Fallen Booster',
      maxHp,
      regenPerSec,
      scoreReward,
      maxDrones: 0,
      patrolRadiusFactor: 0.75,
    };
  }
  return {
    name: 'Defender',
    maxHp,
    regenPerSec,
    scoreReward,
    maxDrones: 0,
    patrolRadiusFactor: 0.75,
  };
}

/**
 * Exact abcxff/diepcustom AbstractBoss.ts:174,210 & Guardian.ts:63 notification display name
 * (Guardian uses altName = 'Guardian of the Pentagons').
 */
export function getBossDisplayName(kind: AuditBossKind): string {
  if (kind === 'guardian') return 'Guardian of the Pentagons';
  return getBossSpec(kind, 'ffa').name;
}

/**
 * Exact respawn level formula from abcxff/diepcustom TankBody.ts:311:
 * Math.min(Math.max(level - 1, 1), Math.floor(Math.sqrt(level) * 3.2796))
 */
export function computeRespawnLevel(level: number): number {
  const clamped = Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(level)));
  return Math.min(Math.max(clamped - 1, 1), Math.floor(Math.sqrt(clamped) * 3.2796));
}

/**
 * Tag mode progressive arena shrink tuned for singleplayer:
 * Arena width starts at ARENA_SIZE * 2 (22300) and shrinks every 15s by 785
 * (20 steps = 300s = 5 minutes) down to MIN_SIZE (6600).
 */
export function getNextTagArenaHalf(currentHalf: number, initialHalf: number): number {
  const minHalf = initialHalf * (6600 / 22300);
  if (currentHalf <= minHalf) return minHalf;
  const step = initialHalf * (785 / 22300);
  return Math.max(minHalf, currentHalf - step);
}

/**
 * Survival mode dynamic arena scaling from abcxff/diepcustom Gamemodes/Survival.ts:98:
 * arenaSize = Math.floor(25 * Math.sqrt(Math.max(playerCount, 1))) * 100
 */
export function getSurvivalArenaHalf(aliveCount: number, initialHalf: number): number {
  const currHalf = Math.floor(25 * Math.sqrt(Math.max(1, aliveCount))) * 100 * 0.5 * DIEP_TO_WORLD;
  return Math.min(initialHalf, currHalf);
}

/**
 * Domination two-step capture rule from abcxff/diepcustom Entity/Misc/Dominator.ts:
 * Team-owned Dominator becomes neutral first; neutral Dominator becomes killer's team.
 */
export function getNextDominatorTeam(
  currentTeam: TeamId,
  killerTeam: TeamId | null | undefined
): TeamId {
  if (currentTeam !== 'neutral') {
    return 'neutral';
  }
  if (killerTeam && killerTeam !== 'neutral' && killerTeam !== 'none') {
    return killerTeam;
  }
  return 'neutral';
}

export interface CollisionRelationEntity {
  id: number;
  ownerId: number;
  team: TeamId;
  noOwnTeamCollision?: boolean;
  onlySameOwnerCollision?: boolean;
}

/**
 * Exact team mapping from abcxff/diepcustom (Entity/Object.ts + Entity/Live.ts).
 * In team modes: team is 'blue' | 'red' | 'purple' | 'green' | 'neutral'.
 * In FFA: each tank and its spawned projectiles/drones share a unique team ID (owner_ID).
 */
export function getEffectiveTeam(entity: { team: TeamId; ownerId: number }): string {
  if (entity.team !== 'none') return entity.team;
  return `owner_${entity.ownerId}`;
}

/**
 * Exact Object.ts:160-176 team and owner collision rules:
 * - If relationsA.team === relationsB.team:
 *     - If either has noOwnTeamCollision: return false (no collision)
 *     - If relationsA.owner !== relationsB.owner:
 *         - If either has onlySameOwnerCollision: return false (no collision)
 */
export function shouldEntitiesCollide(
  a: CollisionRelationEntity,
  b: CollisionRelationEntity
): boolean {
  if (a.id === b.id) return false;
  const teamA = getEffectiveTeam(a);
  const teamB = getEffectiveTeam(b);

  if (teamA === teamB) {
    if (a.noOwnTeamCollision || b.noOwnTeamCollision) {
      return false;
    }
    if (a.ownerId !== b.ownerId) {
      if (a.onlySameOwnerCollision || b.onlySameOwnerCollision) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Exact Live.ts:70 mutual collision damage exchange exclusion:
 * if (entity1.relationsData.values.team && entity1.relationsData.values.team === entity2.relationsData.values.team) return;
 * Entities on the same effective team (including same owner in FFA, or neutral vs neutral) skip damage.
 */
export function shouldEntitiesExchangeDamage(
  a: { team: TeamId; ownerId: number },
  b: { team: TeamId; ownerId: number }
): boolean {
  const teamA = getEffectiveTeam(a);
  const teamB = getEffectiveTeam(b);
  return teamA !== teamB;
}

/**
 * Exact Drone.ts:82-109 idle resting cycle around owner (Tank, Boss, or BaseDrones spawner).
 * MAX_RESTING_RADIUS = (400 * DIEP_TO_WORLD)^2.
 */
export function stepDroneIdleRest(
  droneX: number,
  droneZ: number,
  ownerX: number,
  ownerZ: number,
  ownerRadius: number,
  baseAccel: number,
  prevPosAngle: number,
  prevRestCycle: boolean
): { posAngle: number; effectiveAccel: number; restCycle: boolean } {
  const maxRestRadiusSq = (400 * DIEP_TO_WORLD) ** 2;
  const dxOwner = droneX - ownerX;
  const dzOwner = droneZ - ownerZ;
  const unitDist = (dxOwner * dxOwner + dzOwner * dzOwner) / maxRestRadiusSq;

  if (unitDist <= 1 && prevRestCycle) {
    return {
      posAngle: prevPosAngle + 0.01 + 0.012 * unitDist,
      effectiveAccel: baseAccel / 6,
      restCycle: true,
    };
  }

  const offset = Math.atan2(dzOwner, dxOwner) + Math.PI / 2;
  const gx = ownerX + Math.cos(offset) * ownerRadius * 1.2 - droneX;
  const gz = ownerZ + Math.sin(offset) * ownerRadius * 1.2 - droneZ;
  return {
    posAngle: Math.atan2(gx, gz),
    effectiveAccel: unitDist < 0.5 ? baseAccel / 3 : baseAccel,
    restCycle: gx * gx + gz * gz <= 4 * ownerRadius * ownerRadius,
  };
}

/**
 * Exact AbstractBoss.ts:39-49 deterministic initial patrol corner based on spawn quadrant:
 * BottomRight = 0, TopRight = 1, TopLeft = 2, BottomLeft = 3.
 */
export function getInitialBossPatrolCorner(x: number, z: number): 0 | 1 | 2 | 3 {
  if (x >= 0 && z >= 0) return 0;
  if (x <= 0 && z >= 0) return 3;
  if (x <= 0 && z <= 0) return 2;
  return 1;
}

/**
 * Exact AbstractBoss.ts:20-23, 55-61 counter-clockwise corner waypoint at 3/4 of arena half-size:
 * 0: (+0.75, +0.75) -> 1: (+0.75, -0.75) -> 2: (-0.75, -0.75) -> 3: (-0.75, +0.75).
 */
export function getBossPatrolCornerCoords(
  corner: number,
  arenaHalf: number
): { x: number; z: number } {
  const c = 0.75 * arenaHalf;
  const idx = ((corner % 4) + 4) % 4;
  if (idx === 0) return { x: c, z: c };
  if (idx === 1) return { x: c, z: -c };
  if (idx === 2) return { x: -c, z: -c };
  return { x: -c, z: c };
}

/**
 * Exact TankBody.ts:371-372 Predator right-click camera offset in Diep units.
 */
export const PREDATOR_ZOOM_OFFSET_DIEP = 1500;

/**
 * Exact AbstractShape.ts:105-118 border turn-back angle mapped to our (vx = sin(a), vz = cos(a)) basis.
 * Within 400 Diep units of any wall, turns directly toward arena center (0, 0).
 * Between 400 and 500 Diep units of a wall, turns tangent to the wall in the direction whose
 * curvature d/dt(sin(a), cos(a)) = orbitRate * (cos(a), -sin(a)) bends inward away from the wall.
 * Returns null if outside the border turn zone.
 */
export function computeShapeBorderTurnAngle(
  x: number,
  z: number,
  arenaHalf: number,
  orbitRate: number
): number | null {
  const innerPad = 400 * DIEP_TO_WORLD;
  const outerPad = 500 * DIEP_TO_WORLD;
  if (Math.abs(x) > arenaHalf - innerPad || Math.abs(z) > arenaHalf - innerPad) {
    return Math.atan2(-x, -z);
  }
  if (x > arenaHalf - outerPad) {
    return orbitRate > 0 ? Math.PI : 0;
  }
  if (x < -arenaHalf + outerPad) {
    return orbitRate > 0 ? 0 : Math.PI;
  }
  if (z < -arenaHalf + outerPad) {
    return orbitRate > 0 ? -Math.PI / 2 : Math.PI / 2;
  }
  if (z > arenaHalf - outerPad) {
    return orbitRate > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  return null;
}

/**
 * Filters a candidate tank ID pool so only non-devOnly classes whose exact
 * TankDefinitions.json `levelRequirement` is satisfied by `level` can be picked.
 */
export function filterEligibleTankIdsForLevel(
  pool: readonly number[],
  level: number,
  tankMap: Readonly<Record<number, DiepTankDef | undefined>>
): number[] {
  return pool.filter((id) => {
    const def = tankMap[id];
    return Boolean(def && !def.flags.devOnly && def.levelRequirement <= level);
  });
}

/**
 * Exact Barrel.ts:144 / Minion.ts:34,82 / Skimmer.ts:34,79 / Rocket.ts:34,71 sub-projectile
 * muzzle spawn distance: parentRadius * (barrelSizeDiep / 50).
 */
export function computeSubProjectileSpawnOffset(
  parentRadius: number,
  barrelSizeDiep: number
): number {
  return parentRadius * (barrelSizeDiep / 50);
}

/**
 * Exact Drone.ts:56 targetFilter + AI.ts:145 sticky target retention check:
 * target must remain within viewRange of the owner AND strictly within
 * viewRange * Math.SQRT2 of the drone itself.
 */
export function isStickyDroneTargetValid(
  targetX: number,
  targetZ: number,
  ownerX: number,
  ownerZ: number,
  droneX: number,
  droneZ: number,
  viewRange: number
): boolean {
  const rangeSq = viewRange * viewRange;
  const ownerDistSq = (targetX - ownerX) ** 2 + (targetZ - ownerZ) ** 2;
  const droneDistSq = (targetX - droneX) ** 2 + (targetZ - droneZ) ** 2;
  return ownerDistSq <= rangeSq && droneDistSq < rangeSq * 2;
}

/**
 * Exact Drone.ts:56 / BaseDrones circular home-range targetFilter:
 * `(target.x - home.x)^2 + (target.y - home.y)^2 <= viewRange^2`.
 */
export function isTargetWithinCircularRange(
  targetX: number,
  targetZ: number,
  centerX: number,
  centerZ: number,
  viewRange: number
): boolean {
  const dx = targetX - centerX;
  const dz = targetZ - centerZ;
  return dx * dx + dz * dz <= viewRange * viewRange;
}

/**
 * Exact Defender.ts:96-116 + AutoTurret.ts:78,132,159 mounted AutoTurret rotation step:
 * - Has PositionFlags.absoluteRotation (world-space angle).
 * - While targeting: snaps to targetWorldAngle and re-rolls passiveRotation to ±PASSIVE_ROTATION_PER_TICK.
 * - While idle: advances worldAngle by passiveRotation per tick.
 */
export function stepMountedAutoTurretAngle(
  currentWorldAngle: number,
  passiveRotation: number,
  targetWorldAngle: number | null,
  rng = Math.random
): { worldAngle: number; passiveRotation: number } {
  if (targetWorldAngle !== null) {
    return {
      worldAngle: targetWorldAngle,
      passiveRotation: rng() < 0.5 ? PASSIVE_ROTATION_PER_TICK : -PASSIVE_ROTATION_PER_TICK,
    };
  }
  return {
    worldAngle: currentWorldAngle + passiveRotation,
    passiveRotation,
  };
}

/**
 * Exact Drone.ts:57 player-control flag resolution:
 * `typeof barrelDef.canControlDrones === 'boolean' && barrelDef.canControlDrones`
 * (undefined defaults to false, NOT true).
 */
export function resolveCanControlDrones(canControlDrones?: boolean): boolean {
  return typeof canControlDrones === 'boolean' && canControlDrones;
}

export interface SubProjectileOwnerStats {
  reloadTicks: number;
  bulletSpeedStat: number;
  bulletDamageStat: number;
  bulletHealth: number;
  bulletDamage: number;
}

/**
 * Exact Skimmer.ts:83-120 & Rocket.ts:73-96 stat retention:
 * Uses live owner stats when alive, otherwise preserves the launch-time owner camera/tank stats
 * so mid-flight sub-projectiles still use `bulletHealth * 0.3` and `bulletDamage * 0.6`.
 */
export function resolveSubProjectileOwnerSnapshot(
  liveOwner: SubProjectileOwnerStats | null,
  cachedOwner: SubProjectileOwnerStats | undefined
): SubProjectileOwnerStats {
  if (liveOwner) return liveOwner;
  if (cachedOwner) return cachedOwner;
  return {
    reloadTicks: 15,
    bulletSpeedStat: 0,
    bulletDamageStat: 0,
    bulletHealth: 2,
    bulletDamage: 7,
  };
}

/**
 * Exact Entity/Misc/ArenaCloser.ts & Native/Arena.ts:350-367 Arena Closer constants & spawn ring.
 */
export const ARENA_CLOSER_TANK_ID = 16;
export const ARENA_CLOSER_BASE_SIZE = 175;
export const ARENA_CLOSER_SCALE_FACTOR = ARENA_CLOSER_BASE_SIZE / 50; // 3.5 (ArenaCloser.ts:46)
export const ARENA_CLOSER_RADIUS = ARENA_CLOSER_BASE_SIZE * DIEP_TO_WORLD;
export const ARENA_CLOSER_MAX_HEALTH = 10000; // ArenaCloser.ts:69
export const ARENA_CLOSER_DAMAGE_PER_TICK = 45; // ArenaCloser.ts:70
export const ARENA_CLOSER_MOVE_SPEED_PER_TICK = 5 * DIEP_TO_WORLD; // ArenaCloser.ts:68
export const ARENA_CLOSER_STATS: readonly number[] = [7, 7, 7, 7, 7, 0, 0, 0]; // ArenaCloser.ts:61 (i < Stat.BodyDamage)
export const ARENA_OVER_CLOSE_DELAY_TICKS = 5 * DIEP_TPS; // Domination/Mothership/Tag 5000ms close delay

export interface ArenaCloserSpawn {
  x: number;
  z: number;
  yaw: number;
}

/**
 * Exact Native/Arena.ts:358-367 Arena Closer ring spawn calculation:
 * acCount = Math.floor(Math.sqrt(width) / 10)
 * radius = width * Math.SQRT1_2 + 5000 (in Diep units, scaled by DIEP_TO_WORLD)
 */
export function computeArenaCloserSpawns(arenaHalfWorld: number): ArenaCloserSpawn[] {
  const widthDiep = (arenaHalfWorld / DIEP_TO_WORLD) * 2;
  const acCount = Math.max(1, Math.floor(Math.sqrt(widthDiep) / 10));
  const radiusWorld = (widthDiep * Math.SQRT1_2 + 5000) * DIEP_TO_WORLD;
  const spawns: ArenaCloserSpawn[] = [];
  for (let i = 0; i < acCount; i++) {
    const angle = (i / acCount) * Math.PI * 2;
    const x = Math.cos(angle) * radiusWorld;
    const z = Math.sin(angle) * radiusWorld;
    spawns.push({
      x,
      z,
      yaw: Math.atan2(-x, -z),
    });
  }
  return spawns;
}

/**
 * Exact TankBody.ts:255-261 setInvulnerability physics resolution (used by ArenaCloser & God Mode):
 * - Invulnerable: damageReduction = 0.0 and absorbtionFactor = 0.0 (zero damage & zero knockback)
 * - Normal: damageReduction = 1.0 and absorbtionFactor = tankDef.absorbtionFactor ?? 1
 */
export function resolveTankInvulnerabilityPhysics(
  tankDef: Pick<DiepTankDef, 'absorbtionFactor'>,
  invulnerable: boolean
): { damageReduction: number; absorbtionFactor: number } {
  if (invulnerable) {
    return { damageReduction: 0, absorbtionFactor: 0 };
  }
  return {
    damageReduction: 1,
    absorbtionFactor: tankDef.absorbtionFactor ?? 1,
  };
}

/**
 * Exact Client.ts:274 & TankBody.ts:339 God Mode availability check:
 * God Mode is only permitted while the arena is open (auto-disables when arena closes).
 */
export function canToggleGodMode(arenaState: 'open' | 'over' | 'closing'): boolean {
  return arenaState === 'open';
}

/**
 * Exact Bullet.ts:113-114 projectile drive angle resolution:
 * - On launch tick (tickCount === spawnTick + 1): always uses barrel launch `moveAngle`.
 * - On subsequent ticks: uses `posAngle` if `usePosAngle` is true (Drone/Swarm/NecromancerSquare), else `moveAngle`.
 */
export function resolveProjectileDriveAngle(
  tickCount: number,
  spawnTick: number,
  moveAngle: number,
  posAngle: number,
  usePosAngle: boolean
): number {
  if (tickCount === spawnTick + 1) {
    return moveAngle;
  }
  return usePosAngle ? posAngle : moveAngle;
}

/**
 * Exact Client.ts:274-335 ArenaFlags.canUseCheats check: Sandbox cheats are only permitted in Sandbox mode.
 */
export function canUseSandboxCheats(mode: GameMode): boolean {
  return mode === 'sandbox';
}

/**
 * Exact Client.ts:323 & Camera.ts:52 Sandbox K level-up score:
 * advances to exact `levelToScore(min(45, currentLevel + 1))` with no artificial score padding.
 */
export function computeSandboxLevelUpScore(currentLevel: number): number {
  const nextLevel = Math.min(MAX_PLAYER_LEVEL, Math.max(1, Math.floor(currentLevel)) + 1);
  return levelToScore(nextLevel);
}

/**
 * Exact GitHub Client.ts:554, TankBody.ts:320, and Survival.ts:127 respawn level resolution:
 * - After dying in an open arena (except Survival where noJoining forbids respawns),
 *   respawning continues at `savedRespawnLevel` (`computeRespawnLevel(prevLevel)`).
 * - Starting from title/pause, switching modes, or after arena end/closing starts fresh at Level 1.
 */
export function resolvePlayAgainStartLevel(
  mode: GameMode,
  arenaState: 'open' | 'over' | 'closing',
  prevPhase: 'title' | 'playing' | 'paused' | 'gameover',
  savedRespawnLevel: number
): number {
  if (prevPhase !== 'gameover' || arenaState !== 'open' || mode === 'survival') {
    return 1;
  }
  return Math.max(1, Math.min(MAX_PLAYER_LEVEL, Math.floor(savedRespawnLevel)));
}

/**
 * Returns playable Level-45 tank definitions for the title screen showcase
 * (excludes devOnly tanks and special mode bosses/closers).
 */
export function getTitleShowcaseTankPool(
  tankDefinitions: readonly DiepTankDef[]
): DiepTankDef[] {
  return tankDefinitions.filter(
    (d) =>
      !d.flags.devOnly &&
      d.levelRequirement === 45 &&
      !d.name.includes('Dominator') &&
      !d.name.includes('Mothership') &&
      !d.name.includes('Arena Closer')
  );
}

/**
 * Picks a spawn point along the playable perimeter edge of the title showcase arena
 * facing inward toward (0, 0), preferring edge locations farthest from active tanks.
 */
export function getTitleEdgeSpawnPoint(
  arenaHalf: number,
  avoidPositions: readonly { x: number; z: number }[] = [],
  rng: () => number = Math.random
): { x: number; z: number; yaw: number } {
  const bound = Math.max(4, arenaHalf - 2.5);
  let bestX = -bound;
  let bestZ = 0;
  let bestClearanceSq = -1;

  const sampleCount = avoidPositions.length > 0 ? 8 : 1;
  for (let i = 0; i < sampleCount; i++) {
    const side = Math.floor(rng() * 4);
    const along = (rng() * 2 - 1) * bound;
    let x = 0;
    let z = 0;
    if (side === 0) {
      x = -bound;
      z = along;
    } else if (side === 1) {
      x = bound;
      z = along;
    } else if (side === 2) {
      x = along;
      z = -bound;
    } else {
      x = along;
      z = bound;
    }

    if (avoidPositions.length === 0) {
      bestX = x;
      bestZ = z;
      break;
    }

    let minDistSq = Infinity;
    for (const a of avoidPositions) {
      const dx = x - a.x;
      const dz = z - a.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) minDistSq = dSq;
    }
    if (minDistSq > bestClearanceSq) {
      bestClearanceSq = minDistSq;
      bestX = x;
      bestZ = z;
    }
  }

  return {
    x: bestX,
    z: bestZ,
    yaw: Math.atan2(-bestX, -bestZ),
  };
}

/**
 * Boss spawn check tuned for singleplayer:
 * spawns every DIEP_BOSS_SPAWN_INTERVAL_TICKS (3 minutes at 25 TPS) when no boss is active
 * and the current mode enables bosses (all modes except Maze).
 */
export function shouldSpawnBossOnTick(
  tick: number,
  hasBoss: boolean,
  mode: GameMode
): boolean {
  if (mode === 'maze' || hasBoss) return false;
  return tick >= 1 && tick % DIEP_BOSS_SPAWN_INTERVAL_TICKS === 0;
}

/**
 * Standard "No Wait" projectile launch state:
 * bypasses Bullet.ts:113's spawn-tick wait so projectiles launch forward by baseSpeed immediately on tick 0.
 */
export function computeInstantLaunchTickState(
  x: number,
  z: number,
  moveAngle: number,
  baseSpeed: number,
  friction = DIEP_FRICTION
): { x: number; z: number; vx: number; vz: number } {
  if (baseSpeed <= 0) {
    return { x, z, vx: 0, vz: 0 };
  }
  const vx = Math.sin(moveAngle) * baseSpeed;
  const vz = Math.cos(moveAngle) * baseSpeed;
  return {
    x: x + vx,
    z: z + vz,
    vx: vx * friction,
    vz: vz * friction,
  };
}

/**
 * Computes 2D polygon vertices for Diep's 3-pointed concave star Trap shape
 * (`Trap.ts:38, 41`: `sides = 3`, `StyleFlags.isStar`).
 */
export function computeTrapStarPolygonPoints(
  outerRadius = 1.15,
  innerRadius = 0.46
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const totalVertices = 6;
  for (let i = 0; i < totalVertices; i++) {
    const angle = (i * Math.PI * 2) / totalVertices;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    points.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
    });
  }
  return points;
}

export type DeletionEntityType =
  | 'bullet'
  | 'trap'
  | 'skimmer'
  | 'rocket'
  | 'drone'
  | 'necrodrone'
  | 'minion'
  | 'swarm'
  | 'shape'
  | 'tank'
  | 'boss';

/**
 * Exact abcxff/diepcustom `deathAccelFactor` per entity class:
 * - Bullet / Trap / Skimmer / Rocket (`Bullet.ts:36`): 0.5
 * - Drone / NecromancerSquare / Minion / Swarm (`Drone.ts:69`): 1.0
 * - Shape / Tank / Boss (`Object.ts:112`): 0.9
 */
export function getEntityDeathAccelFactor(entityType: DeletionEntityType): number {
  switch (entityType) {
    case 'bullet':
    case 'trap':
    case 'skimmer':
    case 'rocket':
      return 0.5;
    case 'drone':
    case 'necrodrone':
    case 'minion':
    case 'swarm':
      return 1.0;
    case 'shape':
    case 'tank':
    case 'boss':
      return 0.9;
  }
}

export interface DeletionAnimationState {
  frame: number;
  scale: number;
  opacity: number;
  vx: number;
  vz: number;
}

/**
 * Exact abcxff/diepcustom `Object.ts:45-71` DeletionAnimation.tick() state transition:
 * - Starts with frame = 5
 * - Frame 5 sets opacity = 1 - 1/6 and falls through to default -> opacity = 4/6, scale *= 1.1, vel *= deathAccelFactor, frame = 4
 * - Frames 4..1 step opacity down by 1/6, scale *= 1.1, vel *= deathAccelFactor
 * - Frame 0 signals entity removal (`done: true`).
 */
export function stepDeletionAnimationTick(
  state: DeletionAnimationState,
  deathAccelFactor: number
): { done: boolean; frame: number; scale: number; opacity: number; vx: number; vz: number } {
  if (state.frame <= 0) {
    return {
      done: true,
      frame: -1,
      scale: state.scale,
      opacity: 0,
      vx: state.vx,
      vz: state.vz,
    };
  }
  let opacity = state.opacity;
  if (state.frame === 5) {
    opacity = 1 - 1 / 6;
  }
  opacity -= 1 / 6;
  if (opacity < 1e-9) opacity = 0;
  return {
    done: false,
    frame: state.frame - 1,
    scale: state.scale * 1.1,
    opacity,
    vx: state.vx * deathAccelFactor,
    vz: state.vz * deathAccelFactor,
  };
}

export const BASE_DRONE_SPAWN_OFFSET = 95 * DIEP_TO_WORLD; // BaseDrones.ts:35 size: 95

/**
 * Spawns BaseDrones at the exact barrel muzzle tip (size: 95 Diep units) along launchAngle,
 * matching normal projectile muzzle spawn behavior.
 */
export function computeBaseDroneSpawnPosition(
  homeX: number,
  homeZ: number,
  launchAngle: number
): { x: number; z: number } {
  return {
    x: homeX + Math.sin(launchAngle) * BASE_DRONE_SPAWN_OFFSET,
    z: homeZ + Math.cos(launchAngle) * BASE_DRONE_SPAWN_OFFSET,
  };
}

