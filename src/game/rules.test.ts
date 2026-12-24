import test from 'node:test';
import assert from 'node:assert/strict';
import {
  levelToScore,
  scoreToLevel,
  getLevelProgress,
  getAvailableSkillPoints,
  canAllocateStat,
  getAvailableUpgrades,
  computeResponsiveFov,
  computeTankMetrics,
  resolveCircleCollision,
  generateMazeWalls,
  clampCircleAgainstBlocks,
  computeLiveCollisionExchange,
  computeProjectileLifeTicks,
  computeProjectileTickKinematics,
  computeTrapCollisionEndTicks,
  computeTankRecoilPerTick,
  computeRegenPerTick,
  computeShapeTickDamage,
  computeTankTickDamage,
  computeLiveCommonMultiplier,
  getShapePhysicsData,
  computeObjectKnockbackPerTick,
  DIEP_FRICTION,
  DIEP_TO_WORLD,
  DIEP_TPS,
  getTeamBases,
  getDominatorSpawns,
  getShapeScoreMultiplier,
  getSpawnPoint,
  getTargetShapeCountForMode,
  getArenaHalfForMode,
  getBossSpec,
  getNextDominatorTeam,
  getNextTagArenaHalf,
  hasLineOfSight,
  isPointInBase,
  rollShapeSpec,
  scaleHealthOnMaxChange,
  STAT_LABELS_EN,
  StatIndex,
  TEAM_COLOR_MAP,
  VISIBILITY_RATE_DAMAGE,
  COLORS,
  shouldEntitiesCollide,
  shouldEntitiesExchangeDamage,
  getEffectiveTeam,
  stepShootCycleTick,
  computeAiAimPrediction,
  stepDroneIdleRest,
  getInitialBossPatrolCorner,
  getBossPatrolCornerCoords,
  PREDATOR_ZOOM_OFFSET_DIEP,
  computeShapeBorderTurnAngle,
  filterEligibleTankIdsForLevel,
  computeSubProjectileSpawnOffset,
} from './rules';
import { DIEP_TANK_DEFINITIONS, TANK_MAP } from './tankDefinitions';
import {
  TANK_HULL_HEIGHT,
  TANK_HULL_LENGTH,
  TANK_HULL_WIDTH,
  TANK_TURRET_HEIGHT,
  TANK_TURRET_MOUNT_Y,
  TANK_TURRET_RADIUS,
} from './tankMeshBuilder';

test('level and score progression matches Diep thresholds', () => {
  assert.equal(scoreToLevel(0), 1);
  assert.equal(scoreToLevel(levelToScore(15) + 0.1), 15);
  assert.equal(scoreToLevel(levelToScore(30) + 0.1), 30);
  assert.equal(scoreToLevel(levelToScore(45) + 1), 45);

  const prog2 = getLevelProgress(12);
  const expCurr = Math.max(0, Math.floor(12) - Math.floor(prog2.currentLevelScore));
  const expMax = Math.max(1, Math.floor(prog2.nextLevelScore) - Math.floor(prog2.currentLevelScore));
  assert.equal(Number.isInteger(expCurr), true);
  assert.equal(Number.isInteger(expMax), true);
  assert.equal(STAT_LABELS_EN.length, 8);
  for (const lbl of STAT_LABELS_EN) {
    assert.ok(lbl.split(' ').length >= 1 && lbl.split(' ').length <= 2);
  }
});

test('skill point allocation respects level budget and stat caps', () => {
  const stats = [0, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(getAvailableSkillPoints(1, stats), 0);
  assert.equal(getAvailableSkillPoints(10, stats), 9);
  assert.equal(getAvailableSkillPoints(45, stats), 33);

  const basicTank = TANK_MAP[0];
  assert.equal(canAllocateStat(basicTank, 2, stats, StatIndex.Reload), true);
  stats[StatIndex.Reload] = 7;
  assert.equal(canAllocateStat(basicTank, 45, stats, StatIndex.Reload), false);
});

test('tank upgrades unlock at required Diep levels', () => {
  assert.equal(getAvailableUpgrades(0, 14, 'ffa').length, 0);
  const lv15Upgrades = getAvailableUpgrades(0, 15, 'ffa');
  assert.ok(lv15Upgrades.some((t) => t.name === 'Twin'));
  assert.ok(lv15Upgrades.some((t) => t.name === 'Sniper'));
  assert.ok(lv15Upgrades.some((t) => t.name === 'Machine Gun'));
  assert.ok(lv15Upgrades.some((t) => t.name === 'Flank Guard'));

  // Test Tier 3 & Tier 4 branches match GitHub
  const twinUpgrades = getAvailableUpgrades(1, 30, 'ffa');
  assert.deepEqual(twinUpgrades.map((t) => t.id).sort(), [3, 4, 13].sort());

  const sniperUpgrades = getAvailableUpgrades(6, 30, 'ffa');
  assert.deepEqual(sniperUpgrades.map((t) => t.id).sort(), [11, 15, 19, 31].sort());

  const smasherUpgrades = getAvailableUpgrades(36, 45, 'ffa');
  assert.deepEqual(smasherUpgrades.map((t) => t.id).sort(), [38, 50, 51].sort());

  const overseerUpgrades = getAvailableUpgrades(11, 45, 'ffa');
  assert.deepEqual(overseerUpgrades.map((t) => t.id).sort(), [12, 17, 26, 33, 48, 52].sort());

  // Client.ts:356-363: Sandbox uses the same upgrade tree & levelRequirement filter (free tank switching is via '\')
  assert.equal(getAvailableUpgrades(0, 1, 'sandbox').length, 0);
  const sandboxLv15 = getAvailableUpgrades(0, 15, 'sandbox');
  assert.equal(sandboxLv15.length, 4);
  assert.ok(sandboxLv15.some((t) => t.name === 'Twin'));

  // Client.ts:344-354: Stat allocation strictly enforces level skill points (no Sandbox bypass)
  assert.equal(canAllocateStat(TANK_MAP[0], 1, [0, 0, 0, 0, 0, 0, 0, 0], StatIndex.Reload), false);
});

test('computeTankMetrics scales speed, reload, health, and fieldFactor properly', () => {
  const basic = TANK_MAP[0];
  const lv45Base = computeTankMetrics(basic, [0, 0, 0, 0, 0, 0, 0, 0], 45);
  const lv45Maxed = computeTankMetrics(basic, [7, 7, 7, 7, 7, 7, 7, 7], 45);
  assert.ok(lv45Maxed.moveSpeed > lv45Base.moveSpeed);
  assert.ok(lv45Maxed.reloadInterval < lv45Base.reloadInterval);
  assert.ok(lv45Maxed.maxHealth > lv45Base.maxHealth);
  assert.ok(lv45Maxed.radius >= lv45Base.radius);

  const sniper = TANK_MAP[6];
  const sniperMetrics = computeTankMetrics(sniper, [0, 0, 0, 0, 0, 0, 0, 0], 15);
  assert.ok(sniperMetrics.fieldFactor < 1);
});

test('circle collision detects overlap and returns normalized push vector', () => {
  const miss = resolveCircleCollision(0, 0, 1, 5, 0, 1);
  assert.equal(miss.collided, false);

  const hit = resolveCircleCollision(0, 0, 1.5, 2, 0, 1.5);
  assert.equal(hit.collided, true);
  assert.equal(Math.round(hit.overlap * 100) / 100, 1);
  assert.equal(hit.nx, 1);
  assert.equal(hit.nz, 0);
});

test('maze generator builds exact 40x40 grid with open border perimeter and merged corridors', () => {
  const mazeHalf = getArenaHalfForMode('maze');
  const walls = generateMazeWalls(mazeHalf, 123);
  assert.ok(walls.length > 0);
  const cellSize = (mazeHalf * 2) / 40;
  assert.ok(Math.abs(cellSize - 635 * DIEP_TO_WORLD) < 1e-6);
  // Every merged block width & depth is an exact integer multiple of cellSize
  for (const w of walls) {
    assert.ok(Math.abs(w.w / cellSize - Math.round(w.w / cellSize)) < 1e-6);
    assert.ok(Math.abs(w.d / cellSize - Math.round(w.d / cellSize)) < 1e-6);
  }
  assert.ok(walls.some((w) => w.w > cellSize * 1.5 || w.d > cellSize * 1.5));
  // Outer 1-cell border perimeter (including [0,0] corner) is always clear of walls
  const cornerPos = mazeHalf - cellSize * 0.5;
  const corner = clampCircleAgainstBlocks(cornerPos, cornerPos, 1.5, walls, mazeHalf);
  assert.equal(corner.x, cornerPos);
  assert.equal(corner.z, cornerPos);
});

test('domination, tag, and maze mode layouts match Diep.io rules', () => {
  const bases2 = getTeamBases('2tdm', 184);
  assert.equal(bases2.length, 2);
  const blueSpawn = getSpawnPoint('2tdm', 'blue', 184, [], true, () => 0.5);
  assert.ok(isPointInBase(blueSpawn.x, blueSpawn.z, bases2[0]));

  const bases4 = getTeamBases('4tdm', 184);
  assert.equal(bases4.length, 4);
  const greenSpawn = getSpawnPoint('4tdm', 'green', 184, [], false, () => 0.5);
  const greenBase = bases4.find((b) => b.team === 'green')!;
  assert.ok(isPointInBase(greenSpawn.x, greenSpawn.z, greenBase));

  // Domination has 2 diagonal corner bases (TL Blue, BR Red) and 4 cardinal Dominators around center
  const domHalf = getArenaHalfForMode('domination');
  const domBases = getTeamBases('domination', domHalf);
  assert.equal(domBases.length, 2);
  assert.equal(domBases[0].team, 'blue');
  assert.equal(domBases[1].team, 'red');
  assert.ok(domBases[0].x < 0 && domBases[0].z < 0);
  assert.ok(domBases[1].x > 0 && domBases[1].z > 0);
  assert.equal(domBases[0].w, domBases[0].d);

  const domSpawns = getDominatorSpawns(domHalf);
  assert.equal(domSpawns.length, 4);
  const domDistances = domSpawns.map((s) => Math.round(Math.hypot(s.x, s.z)));
  assert.equal(new Set(domDistances).size, 1);
  assert.ok(domDistances[0] >= 50);
  // Diagonal NW/NE/SW/SE quadrants (Domination.ts:66-73) and authentic Neutral yellow
  for (const s of domSpawns) {
    assert.equal(Math.abs(s.x), Math.abs(s.z));
  }
  assert.equal(TEAM_COLOR_MAP.neutral, 0xffe869);

  // 4TDM places opposing teams diagonally (Blue TL, Red BR, Purple TR, Green BL)
  const tdm4Bases = getTeamBases('4tdm', getArenaHalfForMode('4tdm'));
  const red4 = tdm4Bases.find((b) => b.team === 'red')!;
  const purple4 = tdm4Bases.find((b) => b.team === 'purple')!;
  assert.ok(red4.x > 0 && red4.z > 0);
  assert.ok(purple4.x > 0 && purple4.z < 0);

  // Tag has no bases and 4 teams
  const tagBases = getTeamBases('tag', getArenaHalfForMode('tag'));
  assert.equal(tagBases.length, 0);

  // Maze uses exact 40x40 grid (635 Diep units per cell) and Color.Box = 0xbbbbbb
  const mazeHalf = getArenaHalfForMode('maze');
  assert.ok(Math.abs(mazeHalf - 12700 * DIEP_TO_WORLD) < 1e-6);
  const mazeWalls = generateMazeWalls(mazeHalf, 77);
  assert.ok(mazeWalls.length > 0);
  assert.equal(COLORS.mazeWall, 0xbbbbbb);

  // Exact abcxff/diepcustom arena half-sizes
  assert.ok(Math.abs(getArenaHalfForMode('sandbox') - 1250 * DIEP_TO_WORLD) < 1e-6);
  assert.ok(Math.abs(getArenaHalfForMode('survival') - 4300 * DIEP_TO_WORLD) < 1e-6);
  assert.ok(Math.abs(getArenaHalfForMode('domination') - 11150 * DIEP_TO_WORLD) < 1e-6);
  assert.ok(Math.abs(getArenaHalfForMode('ffa') - 11150 * DIEP_TO_WORLD) < 1e-6);

  // Arena.ts:166-178: player spawns outside inner [-arenaHalf/2, arenaHalf/2] center square
  let idx = 0;
  const rngSeq = [0.5, 0.5, 0.9, 0.1];
  const ffaHalf = getArenaHalfForMode('ffa');
  const ffaSpawn = getSpawnPoint('ffa', 'none', ffaHalf, [], true, () => rngSeq[idx++ % rngSeq.length]);
  assert.ok(Math.max(Math.abs(ffaSpawn.x), Math.abs(ffaSpawn.z)) >= ffaHalf * 0.5);
});

test('drone barrel definitions have correct canControlDrones flags for controllable vs auto tanks', () => {
  const overlord = Object.values(TANK_MAP).find((t) => t.name === 'Overlord')!;
  assert.ok(overlord);
  assert.equal(overlord.barrels.every((b) => b.canControlDrones === true), true);

  const hybrid = Object.values(TANK_MAP).find((t) => t.name === 'Hybrid')!;
  assert.ok(hybrid);
  const droneBarrel = hybrid.barrels.find((b) => b.bullet.type === 'drone')!;
  assert.ok(droneBarrel);
  assert.equal(droneBarrel.canControlDrones, false);
});

test('computeResponsiveFov widens portrait horizontal view while leaving landscape unchanged', () => {
  assert.equal(computeResponsiveFov(58, 16 / 9), 58);
  assert.equal(computeResponsiveFov(58, 1.0), 58);

  const portraitAspect = 390 / 844;
  const portraitFov = computeResponsiveFov(58, portraitAspect);
  assert.ok(portraitFov > 80 && portraitFov <= 104);

  const horizontalSpanRatio =
    Math.tan((portraitFov * Math.PI) / 360) * portraitAspect /
    (Math.tan((58 * Math.PI) / 360) * portraitAspect);
  assert.ok(horizontalSpanRatio > 1.7);
});

test('computeLiveCollisionExchange applies Diep penetration without overkill ghost damage', () => {
  // High-penetration bullet pierces weak enemy tank and retains remaining HP
  const pierce = computeLiveCollisionExchange(20, 50, 1, 30, 4, 1);
  assert.equal(pierce.nextHpB, 0);
  assert.ok(pierce.nextHpA > 17);

  // Nearly dead high-damage bullet deals proportional remaining damage instead of full 100
  const chip = computeLiveCollisionExchange(0.5, 100, 1, 100, 5, 1);
  assert.equal(chip.nextHpA, 0);
  assert.equal(chip.dealtToB, 10);

  // Spawn shield / God mode (damageReduction = 0) protects A completely while A still damages B
  const shielded = computeLiveCollisionExchange(50, 20, 0, 10, 8, 1);
  assert.equal(shielded.nextHpA, 50);
  assert.equal(shielded.dealtToA, 0);
  assert.equal(shielded.nextHpB, 0);
});

test('lower hull dimensions follow exact requested multiples of turret diameter and height', () => {
  const turretDiameter = TANK_TURRET_RADIUS * 2;
  assert.equal(TANK_HULL_LENGTH, turretDiameter * 2);
  assert.equal(TANK_HULL_WIDTH, turretDiameter * 1.25);
  assert.equal(TANK_HULL_HEIGHT, TANK_TURRET_HEIGHT * 1.5);
  assert.ok(TANK_TURRET_MOUNT_Y > TANK_HULL_HEIGHT);
});

test('polygon zones, XP values, and mode multipliers match abcxff/diepcustom', () => {
  assert.equal(getShapeScoreMultiplier('ffa'), 1);
  assert.equal(getShapeScoreMultiplier('domination'), 2);
  assert.equal(getShapeScoreMultiplier('tag'), 3);
  assert.equal(getTargetShapeCountForMode('sandbox', getArenaHalfForMode('sandbox')), 12);
  assert.equal(getTargetShapeCountForMode('ffa', getArenaHalfForMode('ffa')), 1000);
  assert.equal(getTargetShapeCountForMode('maze', getArenaHalfForMode('maze')), 1300);
  assert.equal(getTargetShapeCountForMode('tag', getArenaHalfForMode('tag')), 1000);
  assert.equal(getTargetShapeCountForMode('survival', getArenaHalfForMode('survival')), 150);

  // Nest spawns Alpha Pentagon (3000/3000) unconditionally at <= 5% (ShapeManager.ts:43) or Pentagon (100/130)
  const alpha = rollShapeSpec(0, 0, 184, () => 0.02);
  assert.equal(alpha.kind, 'alpha');
  assert.equal(alpha.hp, 3000);
  assert.equal(alpha.baseReward, 3000);

  const nestPent = rollShapeSpec(5, -5, 184, () => 0.5);
  assert.equal(nestPent.kind, 'pentagon');
  assert.equal(nestPent.hp, 100);
  assert.equal(nestPent.baseReward, 130);

  // Crasher zone outside Nest spawns Crashers (15 or 25 XP)
  const crasher = rollShapeSpec(25, 0, 184, () => 0.5);
  assert.equal(crasher.kind, 'crasher');
  assert.equal(crasher.baseReward, 15);

  // Outer field ratios: 4% Pentagon, 16% Triangle, 80% Square
  const outerPent = rollShapeSpec(100, 100, 184, () => 0.02);
  assert.equal(outerPent.kind, 'pentagon');
  assert.equal(outerPent.baseReward, 130);

  const outerTri = rollShapeSpec(100, 100, 184, () => 0.12);
  assert.equal(outerTri.kind, 'triangle');
  assert.equal(outerTri.hp, 30);
  assert.equal(outerTri.baseReward, 25);

  const outerSq = rollShapeSpec(100, 100, 184, () => 0.65);
  assert.equal(outerSq.kind, 'square');
  assert.equal(outerSq.hp, 10);
  assert.equal(outerSq.baseReward, 10);
});

test('hasLineOfSight detects Maze walls blocking bot shots', () => {
  const walls = [{ x: 10, z: 0, w: 6, d: 10, h: 5 }];
  assert.equal(hasLineOfSight(0, 0, 20, 0, walls), false);
  assert.equal(hasLineOfSight(0, 12, 20, 12, walls), true);
});

test('all 8 Diep.io stat formulas, projectile speeds, proportional HP scaling, and 30s Fast Regen match GitHub', () => {
  const basic = TANK_MAP[0];
  const m0 = computeTankMetrics(basic, [0, 0, 0, 0, 0, 0, 0, 0], 1);
  const m7 = computeTankMetrics(basic, [7, 7, 7, 7, 7, 7, 7, 7], 1);

  assert.ok(Math.abs(m7.moveSpeed / m0.moveSpeed - Math.pow(1.07, 7)) < 1e-6);
  assert.ok(Math.abs(m7.reloadInterval / m0.reloadInterval - Math.pow(0.914, 7)) < 1e-6);
  assert.equal(m0.bulletDamage, 7);
  assert.equal(m7.bulletDamage, 28);
  assert.equal(m0.bulletHealth, 2);
  assert.equal(m7.bulletHealth, 12.5);
  assert.equal(m0.maxHealth, 50);
  assert.equal(m7.maxHealth, 190);
  assert.ok(Math.abs(m7.bodyDamagePerSec / m0.bodyDamagePerSec - 12 / 5) < 1e-6);

  // Bullet baseAccel matches GitHub (20 + stat*3) => 41 / 20 = 2.05x
  const kin0 = computeProjectileTickKinematics(0, 1, 'bullet', 1, () => 0.5);
  const kin7 = computeProjectileTickKinematics(7, 1, 'bullet', 1, () => 0.5);
  assert.ok(Math.abs(kin7.baseAccel / kin0.baseAccel - 41 / 20) < 1e-6);
  assert.ok(Math.abs(kin0.baseSpeed - (20 + 30 - 0.5) * DIEP_TO_WORLD) < 1e-9);

  // Trap keeps +30 launch kick unmultiplied by barrelSpeed (Trap.ts:36-37)
  const trap0 = computeProjectileTickKinematics(0, 2, 'trap', 1, () => 0);
  const trap7 = computeProjectileTickKinematics(7, 2, 'trap', 1, () => 0);
  assert.ok(Math.abs(trap0.baseSpeed - (20 + 30) * DIEP_TO_WORLD) < 1e-9);
  assert.ok(Math.abs(trap7.baseSpeed - (41 + 30) * DIEP_TO_WORLD) < 1e-9);
  assert.equal(trap0.baseAccel, 0);

  // Proportional Max Health scaling (TankBody.ts:239-241)
  assert.equal(scaleHealthOnMaxChange(50, 50, 70), 70);
  assert.equal(scaleHealthOnMaxChange(25, 50, 70), 35);

  // 15s (375 ticks) out-of-combat Fast Regen per 40ms tick (singleplayer)
  const slowRegenTick = computeRegenPerTick(100, 0, 250);
  const fastRegenTick = computeRegenPerTick(100, 0, 375);
  assert.ok(Math.abs(slowRegenTick * DIEP_TPS - 0.1) < 1e-6);
  assert.ok(Math.abs(fastRegenTick * DIEP_TPS - 10.1) < 1e-6);
});

test('special projectile lifespans, trap swap ticks, recoil, and invisibility reveal rate match abcxff/diepcustom', () => {
  // Invisibility reveal on hit matches TankBody.ts:270 visibilityRateDamage
  assert.equal(VISIBILITY_RATE_DAMAGE, 0.2);

  // Infinite life for drone barrels with lifeLength = -1
  assert.equal(computeProjectileLifeTicks('drone', -1), Infinity);
  assert.equal(computeProjectileLifeTicks('necrodrone', -1), Infinity);

  // Trapper life: (600 * lifeLength) >> 3 ticks; collision swap: (75 * lifeLength) >> 3 ticks
  assert.equal(computeProjectileLifeTicks('trap', 8), 600);
  assert.equal(computeTrapCollisionEndTicks(8), 75);
  assert.equal(computeProjectileLifeTicks('trap', 3.2), 240);

  // Battleship swarm / Guardian drone / Minion / NecromancerSquare life: 88 * lifeLength ticks (Drone.ts:65)
  assert.equal(computeProjectileLifeTicks('swarm', 1), 88);
  assert.equal(computeProjectileLifeTicks('drone', 1.5), 132);
  assert.equal(computeProjectileLifeTicks('minion', 1), 88);
  assert.equal(computeProjectileLifeTicks('necrodrone', 1), 88);

  // Standard bullets & sub-projectiles: 75 * lifeLength ticks
  assert.equal(computeProjectileLifeTicks('bullet', 1), 75);
  assert.equal(computeProjectileLifeTicks('rocket', 1), 75);
  assert.ok(Math.abs(computeProjectileLifeTicks('bullet', 0.25) - 18.75) < 1e-6);
  assert.ok(Math.abs(computeProjectileLifeTicks('bullet', 0.1) - 7.5) < 1e-6);

  // Exact tank recoil impulse per shot: recoil * 2 * DIEP_TO_WORLD
  assert.ok(Math.abs(computeTankRecoilPerTick(10) - 20 * DIEP_TO_WORLD) < 1e-9);
  assert.equal(TANK_MAP[28].name, 'Predator');
  assert.equal(TANK_MAP[28].flags.zoomAbility, true);
});

test('boss specs, Tag arena shrink, and Dominator two-step capture match abcxff/diepcustom', () => {
  const guardian = getBossSpec('guardian', 'ffa');
  assert.equal(guardian.maxHp, 3000);
  assert.equal(guardian.regenPerSec, 3);
  assert.equal(guardian.maxDrones, 24);
  assert.equal(guardian.scoreReward, 30000);

  const summoner = getBossSpec('summoner', '2tdm');
  assert.equal(summoner.maxDrones, 28);
  assert.equal(summoner.scoreReward, 30000);

  const domBoss = getBossSpec('defender', 'domination');
  assert.equal(domBoss.scoreReward, 60000); // 2x multiplier in Domination

  // Tag arena shrink reaches MIN_SIZE (6600 / 22300) in exactly 20 x 15s steps (5 minutes)
  let half = getArenaHalfForMode('tag');
  const initialHalf = half;
  for (let i = 0; i < 20; i++) {
    half = getNextTagArenaHalf(half, initialHalf);
  }
  assert.ok(Math.abs(half - initialHalf * (6600 / 22300)) < 1e-6);

  // Dominator two-step capture: Red -> Neutral -> Blue; non-team killers cannot capture neutral Dominators (Dominator.ts:107-130)
  const contested = getNextDominatorTeam('red', 'blue');
  assert.equal(contested, 'neutral');
  const captured = getNextDominatorTeam(contested, 'blue');
  assert.equal(captured, 'blue');
  assert.equal(getNextDominatorTeam('neutral', 'neutral'), 'neutral');
  assert.equal(getNextDominatorTeam('neutral', 'none'), 'neutral');
  assert.equal(getNextDominatorTeam('neutral', null), 'neutral');
  assert.equal(getNextDominatorTeam('neutral', undefined), 'neutral');
});

test('Live.handleCollision common multipliers, shape/tank tick damage, kill reward, and scatter match GitHub', async () => {
  const {
    computeLiveCommonMultiplier,
    computeShapeTickDamage,
    computeTankTickDamage,
    computeKillScoreReward,
    computeBulletScatterOffset,
  } = await import('./rules');

  // Exact Live.ts:77-80 common multipliers
  assert.equal(computeLiveCommonMultiplier('bullet', 'bullet'), 0.25);
  assert.equal(computeLiveCommonMultiplier('trap', 'bullet'), 0.25);
  assert.equal(computeLiveCommonMultiplier('bullet', 'shape'), 1.0);
  assert.equal(computeLiveCommonMultiplier('drone', 'tank'), 1.0);
  assert.equal(computeLiveCommonMultiplier('necrodrone', 'bullet'), 1.0);
  assert.equal(computeLiveCommonMultiplier('necrodrone', 'shape'), 4.0);
  assert.equal(computeLiveCommonMultiplier('necrodrone', 'tank'), 4.0);
  assert.equal(computeLiveCommonMultiplier('tank', 'shape'), 4.0);
  assert.equal(computeLiveCommonMultiplier('tank', 'boss'), 4.0);
  assert.equal(computeLiveCommonMultiplier('tank', 'tank'), 6.0);

  // Exact shape tick damages: Square/Triangle/Crasher=2, Pentagon=3, Alpha=5
  assert.equal(computeShapeTickDamage('square'), 2);
  assert.equal(computeShapeTickDamage('triangle'), 2);
  assert.equal(computeShapeTickDamage('crasher'), 2);
  assert.equal(computeShapeTickDamage('pentagon'), 3);
  assert.equal(computeShapeTickDamage('alpha'), 5);

  // Exact tank tick damage: 5 + bodyDamage + tankDef.bodyDamage (Spike +2, Dominator fixed 10)
  assert.equal(computeTankTickDamage(TANK_MAP[0], [0, 0, 0, 0, 0, 0, 0, 0]), 5);
  assert.equal(computeTankTickDamage(TANK_MAP[45], [0, 0, 0, 0, 0, 0, 0, 0], true), 10);
  const spike = Object.values(TANK_MAP).find((t) => t.name === 'Spike')!;
  assert.equal(computeTankTickDamage(spike, [0, 0, 0, 0, 0, 7, 0, 0]), 14);
  assert.equal(computeTankTickDamage(spike, [0, 0, 0, 0, 0, 7, 0, 0], true), 10);

  // Exact bullet pushFactor from Bullet.ts:79
  const { computeBulletPushFactor } = await import('./rules');
  assert.ok(Math.abs(computeBulletPushFactor(0, 1, 1) - 7 / 3) < 1e-6);
  assert.ok(computeBulletPushFactor(7, 3, 1) > computeBulletPushFactor(0, 0.275, 0.5) * 20);

  // Exact kill reward from Camera.ts:70
  assert.equal(computeKillScoreReward(1), 0);
  assert.equal(computeKillScoreReward(45), Math.round(levelToScore(45)));

  // Exact Barrel.ts:150 scatter spread (±5 deg * scatterRate)
  assert.equal(computeBulletScatterOffset(1, () => 0.5), 0);
  const maxSpread = computeBulletScatterOffset(1, () => 1);
  assert.ok(Math.abs(maxSpread - Math.PI / 36) < 1e-6);
});

test('Necromancer, Battleship, Overlord, Mothership, and Arena Closer barrel/wall rules match GitHub', async () => {
  const { shouldBarrelAutoSpawn, getBarrelDroneCap, canTankMoveThroughWalls } = await import('./rules');

  const necro = Object.values(TANK_MAP).find((t) => t.name === 'Necromancer')!;
  assert.equal(necro.barrels.length, 2);
  for (const b of necro.barrels) {
    assert.equal(getBarrelDroneCap(b), 0);
    assert.equal(shouldBarrelAutoSpawn(b), false);
  }

  const overlord = Object.values(TANK_MAP).find((t) => t.name === 'Overlord')!;
  assert.equal(overlord.barrels.reduce((s, b) => s + (getBarrelDroneCap(b) ?? 0), 0), 8);

  const mothership = Object.values(TANK_MAP).find((t) => t.name === 'Mothership')!;
  assert.equal(mothership.barrels.reduce((s, b) => s + (getBarrelDroneCap(b) ?? 0), 0), 32);

  // Barrel.ts:25 alwaysShoot = forceFire || type === 'drone' || type === 'minion'
  // Battleship swarm barrels have type === 'swarm' and no forceFire, so none auto-spawn when idle;
  // 2 barrels have canControlDrones: false (AI-guided) and 2 have canControlDrones: true (player-guided)
  const battleship = Object.values(TANK_MAP).find((t) => t.name === 'Battleship')!;
  const aiGuidedSwarms = battleship.barrels.filter((b) => b.canControlDrones === false);
  const controlledSwarms = battleship.barrels.filter((b) => b.canControlDrones === true);
  assert.equal(aiGuidedSwarms.length, 2);
  assert.equal(controlledSwarms.length, 2);
  assert.equal(battleship.barrels.filter((b) => shouldBarrelAutoSpawn(b)).length, 0);
  assert.equal(battleship.barrels.every((b) => getBarrelDroneCap(b) === null), true);

  const arenaCloser = Object.values(TANK_MAP).find((t) => t.name === 'Arena Closer')!;
  assert.equal(canTankMoveThroughWalls(arenaCloser), true);
  assert.equal(canTankMoveThroughWalls(TANK_MAP[0]), false);
});

test('Mothership and Survival mode rules match abcxff/diepcustom src/Gamemodes', async () => {
  const {
    getTeamsForMode,
    getTeamBases,
    getArenaHalfForMode,
    getShapeScoreMultiplier,
    getSurvivalArenaHalf,
  } = await import('./rules');
  const msHalf = getArenaHalfForMode('mothership');
  assert.ok(Math.abs(msHalf - 11150 * DIEP_TO_WORLD) < 1e-6);
  assert.deepEqual(getTeamsForMode('mothership'), ['blue', 'red']);
  assert.equal(getTeamBases('mothership', msHalf).length, 0);
  assert.equal(getShapeScoreMultiplier('mothership'), 3);

  const survHalf = getArenaHalfForMode('survival');
  assert.ok(Math.abs(survHalf - 4300 * DIEP_TO_WORLD) < 1e-6);
  assert.equal(getShapeScoreMultiplier('survival'), 3);
  assert.ok(Math.abs(getSurvivalArenaHalf(12, survHalf) - survHalf) < 1e-6);
  assert.ok(getSurvivalArenaHalf(2, survHalf) < survHalf);

  // Arena.ts:131-178: player spawns outside inner [-arenaHalf/2, arenaHalf/2] & avoids actors within 1000 Diep units
  let seq = 0;
  const seqVals = [0.5, 0.5, 0.05, 0.9];
  const ffaHalf = getArenaHalfForMode('ffa');
  const safePlayerSpawn = getSpawnPoint(
    'ffa',
    'none',
    ffaHalf,
    [],
    true,
    () => seqVals[seq++ % seqVals.length]
  );
  assert.ok(Math.max(Math.abs(safePlayerSpawn.x), Math.abs(safePlayerSpawn.z)) >= ffaHalf * 0.5);
});

test('Entity/Misc & Entity/Boss specs (Dominator, Mothership, Guardian, Defender, BaseDrones) match GitHub', async () => {
  const {
    BOSS_RELOAD_INTERVAL,
    DOMINATOR_LEVEL,
    DOMINATOR_MAX_HEALTH,
    MOTHERSHIP_LEVEL,
    MOTHERSHIP_MAX_HEALTH,
    MOTHERSHIP_STATS,
  } = await import('./rules');

  assert.equal(DOMINATOR_LEVEL, 75);
  assert.equal(DOMINATOR_MAX_HEALTH, 6148);
  assert.equal(MOTHERSHIP_LEVEL, 140);
  assert.equal(MOTHERSHIP_MAX_HEALTH, 7000);
  assert.deepEqual([...MOTHERSHIP_STATS], [7, 7, 7, 7, 7, 7, 7, 1]);

  const msMetrics = computeTankMetrics(TANK_MAP[27], [...MOTHERSHIP_STATS], MOTHERSHIP_LEVEL);
  assert.equal(msMetrics.bulletDamage, 28);
  assert.equal(msMetrics.bulletHealth, 12.5);
  assert.ok(Math.abs(msMetrics.reloadInterval - BOSS_RELOAD_INTERVAL) < 1e-6);

  // Guardian.ts:47 lifeLength 1.5 => 132 ticks; Summoner/FallenOverlord lifeLength -1 => Infinity
  assert.equal(computeProjectileLifeTicks('drone', 1.5), 132);
  assert.equal(computeProjectileLifeTicks('drone', -1), Infinity);

  // Defender Trap speed:5, FallenBooster/Boss drone speed:1.7, BaseDrones speed:2.7
  const trapKin = computeProjectileTickKinematics(0, 5, 'trap', 1, () => 0);
  const bossDroneKin = computeProjectileTickKinematics(0, 1.7, 'drone', 1, () => 0);
  const baseDroneKin = computeProjectileTickKinematics(0, 2.7, 'drone', 1, () => 0);
  assert.ok(Math.abs(trapKin.baseSpeed - 80 * DIEP_TO_WORLD) < 1e-9);
  assert.ok(Math.abs(bossDroneKin.baseAccel - 34 * DIEP_TO_WORLD) < 1e-9);
  assert.ok(Math.abs(baseDroneKin.baseAccel - 54 * DIEP_TO_WORLD) < 1e-9);
});

test('src/Const/Enums and TankDefinitions parity checks', () => {
  assert.equal(DIEP_TANK_DEFINITIONS.length, 54);
  assert.equal(TANK_MAP[37], undefined);
  assert.equal(TANK_MAP[38]?.name, 'Landmine');
  assert.equal(TANK_MAP[53]?.flags.devOnly, true);

  assert.equal(COLORS.barrel, 0x999999);
  assert.equal(COLORS.playerBody, 0x00b2e1);
  assert.equal(COLORS.enemyRed, 0xf14e54);
  assert.equal(COLORS.enemyPurple, 0xbf7ff5);
  assert.equal(COLORS.enemyGreen, 0x00e16e);
  assert.equal(COLORS.square, 0xffe869);
  assert.equal(COLORS.triangle, 0xfc7677);
  assert.equal(COLORS.pentagon, 0x768dfc);
  assert.equal(COLORS.crasher, 0xf177dd);
  assert.equal(COLORS.shiny, 0x8aff69);
  assert.equal(COLORS.necroSquare, 0xfcc376);
  assert.equal(COLORS.fallen, 0xc0c0c0);

  for (const t of DIEP_TANK_DEFINITIONS) {
    assert.equal(t.stats.length, 8);
    for (const st of t.stats) {
      assert.ok(st.name.split(' ').length >= 1 && st.name.split(' ').length <= 2);
    }
  }

  const necro = TANK_MAP[17];
  assert.equal(necro.name, 'Necromancer');
  assert.equal(necro.stats[1].name, 'Drone Count');

  const overlord = TANK_MAP[12];
  assert.equal(overlord.name, 'Overlord');
  assert.equal(overlord.stats[2].name, 'Drone Damage');
  assert.equal(overlord.stats[3].name, 'Drone Health');
  assert.equal(overlord.stats[4].name, 'Drone Speed');
});

test('shape pushFactor/absorbtionFactor knockback and multi-tick Level 1 Tank vs Polygon simulations match GitHub', () => {
  const sq = getShapePhysicsData('square');
  assert.equal(sq.pushFactor, 8);
  assert.equal(sq.absorbtionFactor, 1.0);

  const tri = getShapePhysicsData('triangle');
  assert.equal(tri.pushFactor, 8);
  assert.equal(tri.absorbtionFactor, 1.0);

  const pent = getShapePhysicsData('pentagon');
  assert.equal(pent.pushFactor, 11);
  assert.equal(pent.absorbtionFactor, 0.5);

  const alpha = getShapePhysicsData('alpha');
  assert.equal(alpha.pushFactor, 11);
  assert.equal(alpha.absorbtionFactor, 0.05);

  const crasherSmall = getShapePhysicsData('crasher', false);
  assert.equal(crasherSmall.pushFactor, 8);
  assert.equal(crasherSmall.absorbtionFactor, 2.0);

  const crasherLarge = getShapePhysicsData('crasher', true);
  assert.equal(crasherLarge.pushFactor, 12);
  assert.equal(crasherLarge.absorbtionFactor, 0.1);

  const basicTankDef = TANK_MAP[0];
  const lv1Metrics = computeTankMetrics(basicTankDef, [0, 0, 0, 0, 0, 0, 0, 0], 1);
  assert.equal(lv1Metrics.maxHealth, 50);
  assert.equal(lv1Metrics.absorbtionFactor, 1.0);

  // Exact Object.ts:286 knockback per tick = receiver.absorbtionFactor * sender.pushFactor * DIEP_TO_WORLD
  assert.ok(
    Math.abs(computeObjectKnockbackPerTick(lv1Metrics.absorbtionFactor, sq.pushFactor) - 8 * DIEP_TO_WORLD) < 1e-9
  );
  assert.ok(
    Math.abs(computeObjectKnockbackPerTick(lv1Metrics.absorbtionFactor, pent.pushFactor) - 11 * DIEP_TO_WORLD) < 1e-9
  );
  assert.ok(
    Math.abs(computeObjectKnockbackPerTick(pent.absorbtionFactor, 8) - 4 * DIEP_TO_WORLD) < 1e-9
  );

  // Simulate multi-tick Level 1 Basic Tank ramming straight into Square, Triangle, and Pentagon at 25 TPS
  const simulateRam = (shapeKind: 'square' | 'triangle' | 'pentagon', shapeHp0: number, shapeRad: number) => {
    const phys = getShapePhysicsData(shapeKind);
    const tankDmg = computeTankTickDamage(basicTankDef, [0, 0, 0, 0, 0, 0, 0, 0]);
    const shapeDmg = computeShapeTickDamage(shapeKind);
    const common = computeLiveCommonMultiplier('tank', 'shape');

    let tx = 0;
    let tvx = lv1Metrics.moveAccelPerTick * 9; // cruising at full Lv1 speed toward +X
    let thp = lv1Metrics.maxHealth;
    let sx = lv1Metrics.radius + shapeRad - 0.1;
    let svx = 0;
    let shp = shapeHp0;

    for (let tick = 0; tick < 15 && thp > 0 && shp > 0; tick++) {
      // Object + Live collision if overlapping
      if (Math.abs(sx - tx) <= lv1Metrics.radius + shapeRad) {
        const nx = sx >= tx ? 1 : -1;
        tvx -= nx * computeObjectKnockbackPerTick(lv1Metrics.absorbtionFactor, phys.pushFactor);
        svx += nx * computeObjectKnockbackPerTick(phys.absorbtionFactor, 8);
        const ex = computeLiveCollisionExchange(
          thp,
          tankDmg * common,
          1,
          shp,
          shapeDmg * common,
          1
        );
        thp = ex.nextHpA;
        shp = ex.nextHpB;
      }
      // applyPhysics
      tx += tvx;
      sx += svx;
      tvx *= DIEP_FRICTION;
      svx *= DIEP_FRICTION;
    }
    return { thp, shp, separated: Math.abs(sx - tx) > lv1Metrics.radius + shapeRad || shp <= 0 };
  };

  // Lv1 Tank vs Square (10 HP): Square dies in 1 tick, Tank loses only 4 HP (46 remaining!)
  const vsSquare = simulateRam('square', 10, 55 * Math.SQRT1_2 * DIEP_TO_WORLD);
  assert.equal(vsSquare.shp, 0);
  assert.equal(vsSquare.thp, 46);

  // Lv1 Tank vs Triangle (30 HP): knocks apart cleanly and Tank survives with > 30 HP
  const vsTri = simulateRam('triangle', 30, 55 * Math.SQRT1_2 * DIEP_TO_WORLD);
  assert.equal(vsTri.separated, true);
  assert.ok(vsTri.thp >= 34, `Expected Lv1 tank to survive Triangle collision cleanly, got ${vsTri.thp}`);

  // Lv1 Tank vs Pentagon (100 HP) at full sprint: takes 2-3 ticks (24-36 dmg), knocks back cleanly and survives!
  const vsPent = simulateRam('pentagon', 100, 75 * Math.SQRT1_2 * DIEP_TO_WORLD);
  assert.equal(vsPent.separated, true);
  assert.ok(vsPent.thp >= 14, `Expected Lv1 tank to bounce off Pentagon instead of instant death, got ${vsPent.thp}`);
});

test('remaining Boss, Shape, TeamBase, Survival, and Live.ts death-threshold invariants match GitHub', async () => {
  const {
    AUTO_TURRET_VIEW_RANGE_DIEP,
    CRASHER_VIEW_RANGE_DIEP,
    DRONE_VIEW_RANGE_DIEP,
    PASSIVE_ROTATION_PER_TICK,
    SHAPE_TURN_TIMEOUT,
    computeBulletPushFactor,
    getSurvivalArenaHalf,
  } = await import('./rules');

  // Exact GitHub Entity/AI, AbstractShape, Crasher, and Drone constants
  assert.equal(PASSIVE_ROTATION_PER_TICK, 0.01);
  assert.equal(SHAPE_TURN_TIMEOUT, 300);
  assert.equal(CRASHER_VIEW_RANGE_DIEP, 2000);
  assert.equal(DRONE_VIEW_RANGE_DIEP, 900);
  assert.equal(AUTO_TURRET_VIEW_RANGE_DIEP, 1700);
  assert.equal(getShapePhysicsData('square').baseRotation, 0.01);
  assert.equal(getShapePhysicsData('pentagon').baseRotation, 0.005);

  // Live.ts:94,110 snaps <= 0.0001 HP to 0
  const nearDead = computeLiveCollisionExchange(0.00005, 1, 1, 10, 0, 1);
  assert.equal(nearDead.nextHpA, 0);

  // Summoner uses BulletType "drone" (maxDamageMultiplier=1) while Necromancer uses "necrodrone" (max=4)
  assert.equal(computeLiveCommonMultiplier('drone', 'tank'), 1);
  assert.equal(computeLiveCommonMultiplier('necrodrone', 'tank'), 4);

  // Defender.ts:40,65 exact barrel pushFactors (Trapper damage=4, MountedTurret damage=1.2)
  assert.ok(Math.abs(computeBulletPushFactor(0, 4, 1) - 28 / 3) < 1e-6);
  assert.ok(Math.abs(computeBulletPushFactor(0, 1.2, 1) - 2.8) < 1e-6);

  // FallenBooster references Tank.Booster (id=23) with 5 barrels (1 front + 4 thrusters with delay 0.5)
  assert.equal(TANK_MAP[23]?.name, 'Booster');
  assert.equal(TANK_MAP[23]?.barrels.length, 5);

  // Tag & Survival arena scaling exact GitHub formulas (Tag.ts:38-41,93,210 + Survival.ts:98)
  const initHalf = getArenaHalfForMode('survival');
  assert.equal(getSurvivalArenaHalf(12, initHalf), initHalf);
  const expected6 = initHalf * ((Math.floor(25 * Math.sqrt(6)) * 100) / (Math.floor(25 * Math.sqrt(12)) * 100));
  assert.ok(Math.abs(getSurvivalArenaHalf(6, initHalf) - expected6) < 1e-6);
  assert.ok(Math.abs(getNextTagArenaHalf(initHalf, initHalf) - initHalf * (1 - 785 / 22300)) < 1e-6);
});

test('shouldEntitiesCollide and shouldEntitiesExchangeDamage enforce exact Object.ts and Live.ts rules', () => {
  // 1. FFA: Same owner drones bump into each other (onlySameOwnerCollision = true) but NEVER exchange damage
  const ffaDroneA = {
    id: 101,
    ownerId: 1,
    team: 'none' as const,
    onlySameOwnerCollision: true,
  };
  const ffaDroneB = {
    id: 102,
    ownerId: 1,
    team: 'none' as const,
    onlySameOwnerCollision: true,
  };
  assert.equal(getEffectiveTeam(ffaDroneA), 'owner_1');
  assert.equal(getEffectiveTeam(ffaDroneB), 'owner_1');
  assert.equal(shouldEntitiesCollide(ffaDroneA, ffaDroneB), true);
  assert.equal(shouldEntitiesExchangeDamage(ffaDroneA, ffaDroneB), false);

  // 2. FFA: Drone vs its own Tank: collision is skipped by direct owner check, damage exchange is false
  const ffaTank1 = {
    id: 1,
    ownerId: 1,
    team: 'none' as const,
  };
  assert.equal(shouldEntitiesExchangeDamage(ffaDroneA, ffaTank1), false);

  // 3. FFA: Drones from two different tanks collide and exchange damage
  const ffaDroneOtherTank = {
    id: 201,
    ownerId: 2,
    team: 'none' as const,
    onlySameOwnerCollision: true,
  };
  assert.equal(shouldEntitiesCollide(ffaDroneA, ffaDroneOtherTank), true);
  assert.equal(shouldEntitiesExchangeDamage(ffaDroneA, ffaDroneOtherTank), true);

  // 4. FFA: Two different tanks collide and exchange damage
  const ffaTank2 = {
    id: 2,
    ownerId: 2,
    team: 'none' as const,
  };
  assert.equal(shouldEntitiesCollide(ffaTank1, ffaTank2), true);
  assert.equal(shouldEntitiesExchangeDamage(ffaTank1, ffaTank2), true);

  // 5. Neutral Boss (Guardian / Summoner / Defender) vs Shape:
  // Both have team: 'neutral'. Neither damages the other!
  const neutralBoss = {
    id: 500,
    ownerId: 500,
    team: 'neutral' as const,
  };
  const shape = {
    id: 600,
    ownerId: 600,
    team: 'neutral' as const,
  };
  assert.equal(shouldEntitiesCollide(neutralBoss, shape), true);
  assert.equal(shouldEntitiesExchangeDamage(neutralBoss, shape), false);

  // 6. Guardian drone (onlySameOwnerCollision: true, ownerId: 500, team: 'neutral') vs Shape:
  // Same effective team ('neutral'), different owner, onlySameOwnerCollision is true:
  // Collision does NOT occur (drones pass through neutral shapes), and damage exchange is false!
  const guardianDrone = {
    id: 501,
    ownerId: 500,
    team: 'neutral' as const,
    onlySameOwnerCollision: true,
  };
  assert.equal(shouldEntitiesCollide(guardianDrone, shape), false);
  assert.equal(shouldEntitiesExchangeDamage(guardianDrone, shape), false);

  // 7. Fallen Boss (team: 'none', ownerId: 700) vs Shape (team: 'neutral'):
  // Different effective teams: collides and exchanges damage!
  const fallenBoss = {
    id: 700,
    ownerId: 700,
    team: 'none' as const,
  };
  assert.equal(shouldEntitiesCollide(fallenBoss, shape), true);
  assert.equal(shouldEntitiesExchangeDamage(fallenBoss, shape), true);

  // 8. Team mode: Two teammates (e.g. blue) collide (knockback) but NEVER damage each other
  const blueTankA = {
    id: 10,
    ownerId: 10,
    team: 'blue' as const,
  };
  const blueTankB = {
    id: 11,
    ownerId: 11,
    team: 'blue' as const,
  };
  assert.equal(shouldEntitiesCollide(blueTankA, blueTankB), true);
  assert.equal(shouldEntitiesExchangeDamage(blueTankA, blueTankB), false);

  // 9. Team mode: Teammate bullet (noOwnTeamCollision: true) passes through teammate tank without collision or damage
  const blueBullet = {
    id: 1001,
    ownerId: 10,
    team: 'blue' as const,
    noOwnTeamCollision: true,
  };
  assert.equal(shouldEntitiesCollide(blueBullet, blueTankB), false);
  assert.equal(shouldEntitiesExchangeDamage(blueBullet, blueTankB), false);

  // 10. Opposing teams: Blue tank vs Red tank
  const redTank = {
    id: 20,
    ownerId: 20,
    team: 'red' as const,
  };
  assert.equal(shouldEntitiesCollide(blueTankA, redTank), true);
  assert.equal(shouldEntitiesExchangeDamage(blueTankA, redTank), true);
});

test('GitHub deep-audit parity: regen, BossManager interval, AutoTurret, Necromancer, and sub-barrel radii', async () => {
  const { DIEP_BOSS_SPAWN_INTERVAL_TICKS } = await import('./rules');

  // Singleplayer boss spawning interval = 3 * 60 * tps = 4500 ticks
  assert.equal(DIEP_BOSS_SPAWN_INTERVAL_TICKS, 3 * 60 * DIEP_TPS);

  // TankBody.ts:293 + Live.ts:145-149 slow & 15s fast regen (singleplayer)
  assert.equal(computeRegenPerTick(100, 0, 250), 100 / 25000);
  assert.equal(computeRegenPerTick(3000, 0, 375), 3000 / 25000 + 3000 / 250);

  // AutoTurret.ts:24-27 width = 42 * 0.7 = 29.4, recoil = 0.3
  const autoBulletRadius = (42 * 0.7 * 0.5) * DIEP_TO_WORLD;
  assert.ok(Math.abs(autoBulletRadius - 0.4263) < 1e-6);
  assert.ok(Math.abs(computeTankRecoilPerTick(0.3) - 0.6 * DIEP_TO_WORLD) < 1e-9);

  // NecromancerSquare.ts:61 sunchip inherits Square shape radius (55 * SQRT1_2 * DIEP_TO_WORLD)
  const sunchipRadius = 55 * Math.SQRT1_2 * DIEP_TO_WORLD;
  assert.ok(Math.abs(sunchipRadius - 1.127835316) < 1e-6);

  // Exact GitHub sub-barrel projectile radii (BaseDrones, Defender, FallenOverlord, Skimmer, Rocket)
  assert.ok(Math.abs((42 / 2) * DIEP_TO_WORLD - 0.609) < 1e-6);
  assert.ok(Math.abs((71.4 / 2) * 0.8 * DIEP_TO_WORLD - 0.82824) < 1e-6);
  assert.ok(Math.abs((36 / 2) * DIEP_TO_WORLD - 0.522) < 1e-6);
  // FallenOverlord.ts:36-42 clones Tank.Overlord (id=12) barrels whose width is 42, with sizeRatio 0.5 and 1.01^74 scale
  assert.equal(TANK_MAP[12].barrels[0].width, 42);
  assert.ok(
    Math.abs((42 / 2) * 0.5 * Math.pow(1.01, 74) * DIEP_TO_WORLD - 0.63587568) < 1e-5
  );

  // AbstractBoss.ts:57-61 boss patrol waypoints sit at 3/4 (0.75) of arena half-size
  for (const kind of ['guardian', 'summoner', 'fallenBooster', 'fallenOverlord', 'defender'] as const) {
    assert.equal(getBossSpec(kind, 'ffa').patrolRadiusFactor, 0.75);
  }
});

test('GitHub parity: Barrel scaleFactor for non-circular tanks and FallenBooster thruster lifespan', async () => {
  const { PASSIVE_ROTATION_PER_TICK } = await import('./rules');

  // Factory (sides=4) and Mothership (sides=16) have baseSize != 50, so scaleFactor != radius / 1.45
  const factory = Object.values(TANK_MAP).find((t) => t.name === 'Factory')!;
  const mothership = Object.values(TANK_MAP).find((t) => t.name === 'Mothership')!;
  const factoryMetrics = computeTankMetrics(factory, [0, 0, 0, 0, 0, 0, 0, 0], 45);
  const mothershipMetrics = computeTankMetrics(mothership, [7, 7, 7, 7, 7, 7, 7, 1], 140);

  assert.ok(Math.abs(factoryMetrics.scaleFactor - Math.pow(1.01, 44)) < 1e-9);
  assert.ok(Math.abs(mothershipMetrics.scaleFactor - Math.pow(1.01, 139)) < 1e-9);
  assert.ok(factoryMetrics.radius / 1.45 < factoryMetrics.scaleFactor);
  assert.ok(mothershipMetrics.radius / 1.45 < mothershipMetrics.scaleFactor);

  // FallenBooster inherits Tank.Booster (id=23) barrel lifeLength: front=1, 4 rear thrusters=0.5
  const boosterBarrels = TANK_MAP[23].barrels;
  assert.equal(boosterBarrels.length, 5);
  assert.equal(boosterBarrels[0].bullet.lifeLength, 1);
  assert.equal(computeProjectileLifeTicks('bullet', boosterBarrels[0].bullet.lifeLength), 75);
  for (let i = 1; i < 5; i++) {
    assert.equal(boosterBarrels[i].bullet.lifeLength, 0.5);
    assert.equal(computeProjectileLifeTicks('bullet', boosterBarrels[i].bullet.lifeLength), 37.5);
  }

  // Dominator & Mothership passive rotation matches AI.PASSIVE_ROTATION = 0.01 rad/tick
  assert.equal(PASSIVE_ROTATION_PER_TICK, 0.01);

  // TankBody.ts:311 exact respawnLevel formula
  const { computeRespawnLevel } = await import('./rules');
  assert.equal(computeRespawnLevel(1), 1);
  assert.equal(computeRespawnLevel(2), 1);
  assert.equal(computeRespawnLevel(15), Math.floor(Math.sqrt(15) * 3.2796)); // 12
  assert.equal(computeRespawnLevel(45), Math.floor(Math.sqrt(45) * 3.2796)); // 22
});

test('GitHub parity: Barrel ShootCycle cadence and AI.aimAtTarget perpendicular lead prediction', () => {
  // 1. ShootCycle with delay = 0 at Reload 7 for Skimmer (reload * 0.35 ≈ 2.797 -> fires every 3 ticks)
  const reload7 = 15 * Math.pow(0.914, 7);
  const skimmerReload = reload7 * 0.35;
  let pos = skimmerReload;
  const skimmerFireTicks: number[] = [];
  for (let tick = 1; tick <= 10; tick++) {
    const res = stepShootCycleTick(pos, skimmerReload, 0, true);
    pos = res.nextPos;
    if (res.fired) skimmerFireTicks.push(tick);
  }
  assert.deepEqual(skimmerFireTicks, [1, 4, 7, 10]);

  // 2. ShootCycle with delay = 0 at Reload 7 for Rocket (reload * 0.15 ≈ 1.199 -> fires every 2 ticks)
  const rocketReload = reload7 * 0.15;
  pos = rocketReload;
  const rocketFireTicks: number[] = [];
  for (let tick = 1; tick <= 7; tick++) {
    const res = stepShootCycleTick(pos, rocketReload, 0, true);
    pos = res.nextPos;
    if (res.fired) rocketFireTicks.push(tick);
  }
  assert.deepEqual(rocketFireTicks, [1, 3, 5, 7]);

  // 3. ShootCycle with delay = 0.01 (AutoTurret / Defender): idle caps at reloadTime, preserving 1-tick delay on target acquire
  let autoPos = 15;
  const idleTick = stepShootCycleTick(autoPos, 15, 0.01, false);
  assert.equal(idleTick.fired, false);
  assert.equal(idleTick.nextPos, 15);

  const acquireTick1 = stepShootCycleTick(idleTick.nextPos, 15, 0.01, true);
  assert.equal(acquireTick1.fired, false);
  assert.equal(acquireTick1.nextPos, 16);

  const acquireTick2 = stepShootCycleTick(acquireTick1.nextPos, 15, 0.01, true);
  assert.equal(acquireTick2.fired, true);
  assert.ok(Math.abs(acquireTick2.nextPos - (15 * 0.01 + 1)) < 1e-9);

  // Idle recharge from partial pos increments by 1 per tick until capped at reloadTime
  const recharge = stepShootCycleTick(5, 15, 0, false);
  assert.equal(recharge.fired, false);
  assert.equal(recharge.nextPos, 6);

  // 4. AI.ts:207-255 computeAiAimPrediction exact perpendicular lead formula
  const stationary = computeAiAimPrediction(0, 0, 100, 0, 0, 0, 20);
  assert.deepEqual(stationary, { x: 100, z: 0 });

  const zeroSpeed = computeAiAimPrediction(0, 0, 100, 0, 0, 10, 0);
  assert.deepEqual(zeroSpeed, { x: 100, z: 0 });

  // Target at (100, 0) moving perpendicular in +Z at speed 16; aimSpeed = 20 -> movementSpeed = 32
  // perp = (0, -1), entPerp = -16, direct = sqrt(32^2 - 16^2) = 16*sqrt(3), offset = (-16 / (16*sqrt(3)) * 100) / 2
  // pred.z = 0 + offset * (-1) = +50 / sqrt(3)
  const lead = computeAiAimPrediction(0, 0, 100, 0, 0, 16, 20);
  assert.ok(Math.abs(lead.x - 100) < 1e-9);
  assert.ok(Math.abs(lead.z - 50 / Math.sqrt(3)) < 1e-9);

  // Scale-invariance with DIEP_TO_WORLD
  const leadWorld = computeAiAimPrediction(
    0,
    0,
    100 * DIEP_TO_WORLD,
    0,
    0,
    16 * DIEP_TO_WORLD,
    20 * DIEP_TO_WORLD
  );
  assert.ok(Math.abs(leadWorld.z - lead.z * DIEP_TO_WORLD) < 1e-9);

  // Clamping perpendicular speed at 0.9 * movementSpeed
  const clamped = computeAiAimPrediction(0, 0, 100, 0, 0, 500, 20);
  const expectedClampedZ = ((0.9 / Math.sqrt(1 - 0.81)) * 100) / 2;
  assert.ok(Math.abs(clamped.z - expectedClampedZ) < 1e-9);
});

test('GitHub parity: Drone.ts idle resting cycle and AbstractBoss.ts deterministic patrol corners', () => {
  const ownerR = 50 * DIEP_TO_WORLD;
  const baseAccel = 34 * DIEP_TO_WORLD;
  const maxRestR = 400 * DIEP_TO_WORLD;

  // 1. Inside MAX_RESTING_RADIUS with restCycle already true -> orbits at baseAccel / 6 and advances posAngle
  const resting = stepDroneIdleRest(maxRestR * 0.5, 0, 0, 0, ownerR, baseAccel, 1.0, true);
  assert.equal(resting.restCycle, true);
  assert.ok(Math.abs(resting.effectiveAccel - baseAccel / 6) < 1e-12);
  assert.ok(Math.abs(resting.posAngle - (1.0 + 0.01 + 0.012 * 0.25)) < 1e-12);

  // 2. Far outside MAX_RESTING_RADIUS (> 1) -> returns at full baseAccel, restCycle false
  const far = stepDroneIdleRest(maxRestR * 2, 0, 0, 0, ownerR, baseAccel, 0, true);
  assert.equal(far.restCycle, false);
  assert.ok(Math.abs(far.effectiveAccel - baseAccel) < 1e-12);

  // 3. Approaching owner (unitDist < 0.5, not yet in restCycle) -> slows to baseAccel / 3
  const closeApproach = stepDroneIdleRest(ownerR * 3, 0, 0, 0, ownerR, baseAccel, 0, false);
  assert.ok(Math.abs(closeApproach.effectiveAccel - baseAccel / 3) < 1e-12);

  // 4. Within 2 * ownerRadius of tangential orbit offset -> enters restCycle = true (gx^2 + gz^2 <= 4 * r^2)
  const enterRest = stepDroneIdleRest(ownerR, 0, 0, 0, ownerR, baseAccel, 0, false);
  assert.equal(enterRest.restCycle, true);

  // 5. AbstractBoss.ts:39-49 deterministic quadrant start (0=BR, 1=TR, 2=TL, 3=BL)
  assert.equal(getInitialBossPatrolCorner(10, 10), 0);
  assert.equal(getInitialBossPatrolCorner(10, -10), 1);
  assert.equal(getInitialBossPatrolCorner(-10, -10), 2);
  assert.equal(getInitialBossPatrolCorner(-10, 10), 3);

  // 6. AbstractBoss.ts:20-23, 55-61 counter-clockwise corner waypoints at 0.75 * arenaHalf
  const arenaHalf = 200;
  assert.deepEqual(getBossPatrolCornerCoords(0, arenaHalf), { x: 150, z: 150 });
  assert.deepEqual(getBossPatrolCornerCoords(1, arenaHalf), { x: 150, z: -150 });
  assert.deepEqual(getBossPatrolCornerCoords(2, arenaHalf), { x: -150, z: -150 });
  assert.deepEqual(getBossPatrolCornerCoords(3, arenaHalf), { x: -150, z: 150 });
  assert.deepEqual(getBossPatrolCornerCoords(4, arenaHalf), { x: 150, z: 150 });
});

test('GitHub parity: shape border turn angles, bot tank eligibility, sub-projectile offsets, and Predator zoom', () => {
  // 1. TankBody.ts:371-372 Predator right-click camera offset is exact 1500 diep units
  assert.equal(PREDATOR_ZOOM_OFFSET_DIEP, 1500);

  // 2. AbstractShape.ts:105-118 border turn angles bend strictly inward on all 4 walls for both orbitRate signs
  const arenaHalf = 200;
  const wallProbe = arenaHalf - 450 * DIEP_TO_WORLD; // inside (400..500) outer turn band
  const walls: { name: string; x: number; z: number; inwardX: number; inwardZ: number }[] = [
    { name: 'right', x: wallProbe, z: 0, inwardX: -1, inwardZ: 0 },
    { name: 'left', x: -wallProbe, z: 0, inwardX: 1, inwardZ: 0 },
    { name: 'top', x: 0, z: -wallProbe, inwardX: 0, inwardZ: 1 },
    { name: 'bottom', x: 0, z: wallProbe, inwardX: 0, inwardZ: -1 },
  ];
  for (const w of walls) {
    for (const rate of [0.004, -0.004]) {
      const ang = computeShapeBorderTurnAngle(w.x, w.z, arenaHalf, rate);
      assert.notEqual(ang, null, `${w.name} wall must return a turn angle`);
      // Curvature vector d/dt(sin(a), cos(a)) = rate * (cos(a), -sin(a)) must point strictly inward
      const curvX = rate * Math.cos(ang!);
      const curvZ = -rate * Math.sin(ang!);
      const dotInward = curvX * w.inwardX + curvZ * w.inwardZ;
      assert.ok(dotInward > 0, `${w.name} wall (rate=${rate}) curvature must bend inward, got dot=${dotInward}`);
    }
  }
  // Inside inner 400-unit emergency band -> turns straight to arena center (0, 0)
  const emergency = computeShapeBorderTurnAngle(arenaHalf - 100 * DIEP_TO_WORLD, 0, arenaHalf, 0.004);
  assert.ok(emergency !== null && Math.abs(Math.sin(emergency) + 1) < 1e-9);
  // Center of arena -> null
  assert.equal(computeShapeBorderTurnAngle(0, 0, arenaHalf, 0.004), null);

  // 3. Strict TankDefinitions.json levelRequirement filtering for bot pools (no Lv30/45 tanks at lower levels, no devOnly)
  assert.deepEqual(filterEligibleTankIdsForLevel([8, 9, 36, 53], 15, TANK_MAP), [8]);
  assert.deepEqual(filterEligibleTankIdsForLevel([9, 23, 36, 38, 51, 53], 30, TANK_MAP), [9, 36]);
  assert.deepEqual(filterEligibleTankIdsForLevel([9, 23, 36, 38, 51, 53], 45, TANK_MAP), [9, 23, 36, 38, 51]);

  // 4. Exact sub-projectile muzzle spawn offsets: Minion=85/50, Skimmer=70/50, Rocket=70/50
  assert.ok(Math.abs(computeSubProjectileSpawnOffset(1.0, 85) - 1.7) < 1e-9);
  assert.ok(Math.abs(computeSubProjectileSpawnOffset(1.0, 70) - 1.4) < 1e-9);
  assert.ok(Math.abs(computeSubProjectileSpawnOffset(1.0, 55) - 1.1) < 1e-9);
});

test('Drone sticky target retention enforces owner viewRange and drone viewRange * SQRT2 (Drone.ts:56, AI.ts:145)', async () => {
  const { isStickyDroneTargetValid } = await import('./rules');
  const range = 100;
  // Target inside owner range (80) and inside drone keep range (80 < 141.42) -> kept
  assert.equal(isStickyDroneTargetValid(80, 0, 0, 0, 0, 0, range), true);
  // Target exactly on owner viewRange (100) and drone distance (100 < 141.42) -> kept
  assert.equal(isStickyDroneTargetValid(100, 0, 0, 0, 0, 0, range), true);
  // Target outside owner viewRange (101) even though close to drone (1) -> dropped
  assert.equal(isStickyDroneTargetValid(101, 0, 0, 0, 100, 0, range), false);
  // Target inside owner viewRange (90) but drone is too far (>= 100 * sqrt(2)) -> dropped
  assert.equal(isStickyDroneTargetValid(90, 0, 0, 0, -52, 0, range), false);
  // Target inside owner viewRange (90) and drone is strictly inside 100 * sqrt(2) (140 < 141.42) -> kept
  assert.equal(isStickyDroneTargetValid(90, 0, 0, 0, -50, 0, range), true);
});

test('ARENA_PADDING keepInArena clamping matches Native/Arena.ts:84 and Entity/Object.ts:382-395', async () => {
  const { DIEP_ARENA_PADDING } = await import('./rules');
  assert.ok(Math.abs(DIEP_ARENA_PADDING - 200 * DIEP_TO_WORLD) < 1e-9);
  const half = getArenaHalfForMode('ffa');
  const clamped = clampCircleAgainstBlocks(half + 50, -(half + 50), 2.25, [], half, true);
  assert.ok(Math.abs(clamped.x - (half + DIEP_ARENA_PADDING)) < 1e-9);
  assert.ok(Math.abs(clamped.z - -(half + DIEP_ARENA_PADDING)) < 1e-9);
  // Default unpadded mode continues clamping inside arenaHalf - r (spawn/maze contracts preserved)
  const unpadded = clampCircleAgainstBlocks(half + 50, -(half + 50), 2.25, [], half);
  assert.ok(Math.abs(unpadded.x - (half - 2.25)) < 1e-9);
  assert.ok(Math.abs(unpadded.z - -(half - 2.25)) < 1e-9);
});

test('Domination random corner placement matches abcxff/diepcustom Domination.ts:56-66', async () => {
  const { rollDominationCornerFlip } = await import('./rules');
  const half = getArenaHalfForMode('domination');
  const cases: { vals: [number, number]; blueZ: 1 | -1; redZ: 1 | -1 }[] = [
    // flipLeft = (v0>0.5?1:-1), flipRight = (v1>0.5?-1:1), blueZ = -flipRight, redZ = -flipLeft
    { vals: [0.1, 0.1], blueZ: -1, redZ: 1 },  // flipLeft=-1, flipRight=1  -> blue TL, red BR
    { vals: [0.1, 0.9], blueZ: 1, redZ: 1 },   // flipLeft=-1, flipRight=-1 -> blue BL, red BR
    { vals: [0.9, 0.1], blueZ: -1, redZ: -1 }, // flipLeft=1,  flipRight=1  -> blue TL, red TR
    { vals: [0.9, 0.9], blueZ: 1, redZ: -1 },  // flipLeft=1,  flipRight=-1 -> blue BL, red TR
  ];
  for (const c of cases) {
    let i = 0;
    const flip = rollDominationCornerFlip(() => c.vals[i++]);
    assert.deepEqual(flip, { blueZSign: c.blueZ, redZSign: c.redZ });
    const bases = getTeamBases('domination', half, flip);
    assert.equal(bases.length, 2);
    assert.ok(bases[0].x < 0 && Math.sign(bases[0].z) === c.blueZ);
    assert.ok(bases[1].x > 0 && Math.sign(bases[1].z) === c.redZ);
    const blueSpawn = getSpawnPoint('domination', 'blue', half, [], true, () => 0.5, [], bases);
    const redSpawn = getSpawnPoint('domination', 'red', half, [], false, () => 0.5, [], bases);
    assert.ok(isPointInBase(blueSpawn.x, blueSpawn.z, bases[0]));
    assert.ok(isPointInBase(redSpawn.x, redSpawn.z, bases[1]));
  }
});

test('Defender mounted AutoTurret world-space passive rotation matches AutoTurret.ts:78,132,159', async () => {
  const { stepMountedAutoTurretAngle, PASSIVE_ROTATION_PER_TICK } = await import('./rules');
  // Idle: advances worldAngle by passiveRotation (+0.01) without changing sign
  const idle1 = stepMountedAutoTurretAngle(0, PASSIVE_ROTATION_PER_TICK, null);
  assert.ok(Math.abs(idle1.worldAngle - 0.01) < 1e-12);
  assert.equal(idle1.passiveRotation, PASSIVE_ROTATION_PER_TICK);
  const idle2 = stepMountedAutoTurretAngle(idle1.worldAngle, idle1.passiveRotation, null);
  assert.ok(Math.abs(idle2.worldAngle - 0.02) < 1e-12);
  assert.equal(idle2.passiveRotation, PASSIVE_ROTATION_PER_TICK);

  // Target acquired: snaps to targetWorldAngle and re-rolls passiveRotation sign
  const aimedNeg = stepMountedAutoTurretAngle(idle2.worldAngle, idle2.passiveRotation, 1.25, () => 0.8);
  assert.equal(aimedNeg.worldAngle, 1.25);
  assert.equal(aimedNeg.passiveRotation, -PASSIVE_ROTATION_PER_TICK);

  // Subsequent idle tick rotates in the newly rolled negative world-space direction
  const idleAfter = stepMountedAutoTurretAngle(aimedNeg.worldAngle, aimedNeg.passiveRotation, null);
  assert.ok(Math.abs(idleAfter.worldAngle - (1.25 - 0.01)) < 1e-12);
  assert.equal(idleAfter.passiveRotation, -PASSIVE_ROTATION_PER_TICK);

  // Re-roll back to positive when rng() < 0.5
  const aimedPos = stepMountedAutoTurretAngle(idleAfter.worldAngle, idleAfter.passiveRotation, -0.5, () => 0.2);
  assert.equal(aimedPos.worldAngle, -0.5);
  assert.equal(aimedPos.passiveRotation, PASSIVE_ROTATION_PER_TICK);
});

test('Drone canControl default, baseSizeOverride, Skimmer/Rocket owner stat retention, and Maze seed variance match GitHub', async () => {
  const { resolveCanControlDrones, resolveSubProjectileOwnerSnapshot } = await import('./rules');

  // Drone.ts:57: undefined defaults to false (NOT true)
  assert.equal(resolveCanControlDrones(undefined), false);
  assert.equal(resolveCanControlDrones(false), false);
  assert.equal(resolveCanControlDrones(true), true);

  // Battleship has 2 controllable swarm barrels and 2 autonomous barrels
  const battleship = Object.values(TANK_MAP).find((t) => t.name === 'Battleship')!;
  const controlledCount = battleship.barrels.filter((b) => resolveCanControlDrones(b.canControlDrones)).length;
  assert.equal(controlledCount, 2);
  assert.equal(battleship.barrels.length, 4);

  // TankBody.ts:154 baseSizeOverride takes precedence over default 50
  const baseDef = TANK_MAP[0];
  const overridden = computeTankMetrics({ ...baseDef, baseSizeOverride: 80 }, [0, 0, 0, 0, 0, 0, 0, 0], 1);
  assert.ok(Math.abs(overridden.radius - 80 * DIEP_TO_WORLD) < 1e-9);

  // Skimmer.ts / Rocket.ts retain owner camera/tank stats mid-flight after owner dies
  const cached = {
    reloadTicks: 8.0,
    bulletSpeedStat: 7,
    bulletDamageStat: 7,
    bulletHealth: 12.5,
    bulletDamage: 28,
  };
  const afterOwnerDeath = resolveSubProjectileOwnerSnapshot(null, cached);
  assert.deepEqual(afterOwnerDeath, cached);
  assert.ok(Math.abs(afterOwnerDeath.bulletHealth * 0.3 - 3.75) < 1e-9);
  assert.ok(Math.abs(afterOwnerDeath.bulletDamage * 0.6 - 16.8) < 1e-9);

  // Distinct Maze seeds produce distinct wall layouts (MazeGenerator.ts random layout per match)
  const mazeHalf = getArenaHalfForMode('maze');
  const wallsA = generateMazeWalls(mazeHalf, 77);
  const wallsB = generateMazeWalls(mazeHalf, 123456);
  assert.ok(wallsA.length > 0 && wallsB.length > 0);
  const sigA = wallsA.map((w) => `${w.x.toFixed(1)},${w.z.toFixed(1)},${w.w.toFixed(1)},${w.d.toFixed(1)}`).join('|');
  const sigB = wallsB.map((w) => `${w.x.toFixed(1)},${w.z.toFixed(1)},${w.w.toFixed(1)},${w.d.toFixed(1)}`).join('|');
  assert.notEqual(sigA, sigB);
});

test('Diep.io 1-8 stat hotkey/display order and Arena Closer specs/ring spawn match GitHub', async () => {
  const {
    STAT_DISPLAY_ORDER,
    statHotkeyDigitToIndex,
    ARENA_CLOSER_TANK_ID,
    ARENA_CLOSER_BASE_SIZE,
    ARENA_CLOSER_SCALE_FACTOR,
    ARENA_CLOSER_RADIUS,
    ARENA_CLOSER_MAX_HEALTH,
    ARENA_CLOSER_DAMAGE_PER_TICK,
    ARENA_CLOSER_MOVE_SPEED_PER_TICK,
    ARENA_CLOSER_STATS,
    ARENA_OVER_CLOSE_DELAY_TICKS,
    computeArenaCloserSpawns,
  } = await import('./rules');

  // Official Diep.io 1-8 order: 1=Health Regen (7) ... 8=Movement Speed (0)
  assert.deepEqual([...STAT_DISPLAY_ORDER], [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.equal(statHotkeyDigitToIndex(1), StatIndex.HealthRegen);
  assert.equal(statHotkeyDigitToIndex(2), StatIndex.MaxHealth);
  assert.equal(statHotkeyDigitToIndex(3), StatIndex.BodyDamage);
  assert.equal(statHotkeyDigitToIndex(4), StatIndex.BulletSpeed);
  assert.equal(statHotkeyDigitToIndex(5), StatIndex.BulletPenetration);
  assert.equal(statHotkeyDigitToIndex(6), StatIndex.BulletDamage);
  assert.equal(statHotkeyDigitToIndex(7), StatIndex.Reload);
  assert.equal(statHotkeyDigitToIndex(8), StatIndex.MovementSpeed);
  assert.equal(statHotkeyDigitToIndex(0), null);
  assert.equal(statHotkeyDigitToIndex(9), null);

  // ArenaCloser.ts exact specs
  assert.equal(TANK_MAP[ARENA_CLOSER_TANK_ID].name, 'Arena Closer');
  assert.equal(ARENA_CLOSER_BASE_SIZE, 175);
  assert.equal(ARENA_CLOSER_SCALE_FACTOR, 3.5);
  assert.ok(Math.abs(ARENA_CLOSER_RADIUS - 175 * DIEP_TO_WORLD) < 1e-9);
  assert.equal(ARENA_CLOSER_MAX_HEALTH, 10000);
  assert.equal(ARENA_CLOSER_DAMAGE_PER_TICK, 45);
  assert.ok(Math.abs(ARENA_CLOSER_MOVE_SPEED_PER_TICK - 5 * DIEP_TO_WORLD) < 1e-9);
  assert.deepEqual([...ARENA_CLOSER_STATS], [7, 7, 7, 7, 7, 0, 0, 0]);
  assert.equal(ARENA_OVER_CLOSE_DELAY_TICKS, 125);

  // Native/Arena.ts:358-367 ring spawn formula for Domination (width = 22300 -> floor(sqrt(22300)/10) = 14)
  const domHalf = getArenaHalfForMode('domination');
  const spawns = computeArenaCloserSpawns(domHalf);
  assert.equal(spawns.length, 14);
  const expectedRadius = (22300 * Math.SQRT1_2 + 5000) * DIEP_TO_WORLD;
  for (const sp of spawns) {
    assert.ok(Math.abs(Math.hypot(sp.x, sp.z) - expectedRadius) < 1e-6);
    // Facing inward toward arena origin
    const inwardDot = Math.sin(sp.yaw) * -sp.x + Math.cos(sp.yaw) * -sp.z;
    assert.ok(inwardDot > 0);
  }
});

test('TankBody.ts invulnerability physics, Arena Closer zero-knockback, and God Mode arena-open check match GitHub', async () => {
  const {
    ARENA_CLOSER_TANK_ID,
    canToggleGodMode,
    resolveTankInvulnerabilityPhysics,
  } = await import('./rules');

  const basicDef = TANK_MAP[0];
  const smasherDef = Object.values(TANK_MAP).find((t) => t.name === 'Smasher')!;
  const acDef = TANK_MAP[ARENA_CLOSER_TANK_ID];

  // Invulnerable zeroes both damageReduction and absorbtionFactor (zero damage + zero knockback)
  const acInvuln = resolveTankInvulnerabilityPhysics(acDef, true);
  assert.deepEqual(acInvuln, { damageReduction: 0, absorbtionFactor: 0 });
  assert.equal(computeObjectKnockbackPerTick(acInvuln.absorbtionFactor, 8), 0);

  // Turning invulnerability off restores damageReduction = 1 and tankDef.absorbtionFactor
  assert.deepEqual(resolveTankInvulnerabilityPhysics(basicDef, false), {
    damageReduction: 1,
    absorbtionFactor: basicDef.absorbtionFactor ?? 1,
  });
  assert.deepEqual(resolveTankInvulnerabilityPhysics(smasherDef, false), {
    damageReduction: 1,
    absorbtionFactor: smasherDef.absorbtionFactor,
  });

  // Client.ts:274 & TankBody.ts:339 God Mode is only permitted while arena is open
  assert.equal(canToggleGodMode('open'), true);
  assert.equal(canToggleGodMode('over'), false);
  assert.equal(canToggleGodMode('closing'), false);

  // Arena Closer (neutral) is hostile to Fallen bosses (none) & player teams, friendly to neutral bosses
  const acBody = { id: 901, ownerId: 901, team: 'neutral' as const };
  const fallenBossBody = { id: 902, ownerId: 902, team: 'none' as const };
  const blueTankBody = { id: 903, ownerId: 903, team: 'blue' as const };
  const neutralBossBody = { id: 904, ownerId: 904, team: 'neutral' as const };
  assert.equal(shouldEntitiesExchangeDamage(acBody, fallenBossBody), true);
  assert.equal(shouldEntitiesExchangeDamage(acBody, blueTankBody), true);
  assert.equal(shouldEntitiesExchangeDamage(acBody, neutralBossBody), false);
});

test('Bullet.ts:113 launch-tick angle and Client.ts Sandbox cheat/level-up parity match GitHub', async () => {
  const {
    canUseSandboxCheats,
    computeSandboxLevelUpScore,
    resolveProjectileDriveAngle,
  } = await import('./rules');

  // Bullet.ts:113 on launch tick (spawnTick + 1), always uses barrel moveAngle even if usePosAngle is true
  const launchMove = 0.75;
  const aiPosAngle = 2.4;
  assert.equal(resolveProjectileDriveAngle(11, 10, launchMove, aiPosAngle, true), launchMove);
  assert.equal(resolveProjectileDriveAngle(11, 10, launchMove, aiPosAngle, false), launchMove);

  // Bullet.ts:114 on subsequent cruise ticks, respects usePosAngle
  assert.equal(resolveProjectileDriveAngle(12, 10, launchMove, aiPosAngle, true), aiPosAngle);
  assert.equal(resolveProjectileDriveAngle(12, 10, launchMove, aiPosAngle, false), launchMove);

  // Client.ts ArenaFlags.canUseCheats is strictly Sandbox-only
  assert.equal(canUseSandboxCheats('sandbox'), true);
  assert.equal(canUseSandboxCheats('ffa'), false);
  assert.equal(canUseSandboxCheats('2tdm'), false);
  assert.equal(canUseSandboxCheats('4tdm'), false);
  assert.equal(canUseSandboxCheats('domination'), false);
  assert.equal(canUseSandboxCheats('tag'), false);
  assert.equal(canUseSandboxCheats('maze'), false);
  assert.equal(canUseSandboxCheats('mothership'), false);
  assert.equal(canUseSandboxCheats('survival'), false);

  // Camera.ts:52 exact levelToScore(level + 1) with no +0.1 inflation, resolving cleanly for all 1..45
  for (let lv = 1; lv <= 45; lv++) {
    const nextScore = computeSandboxLevelUpScore(lv);
    const expectedLv = Math.min(45, lv + 1);
    assert.equal(nextScore, levelToScore(expectedLv));
    assert.equal(scoreToLevel(nextScore), expectedLv);
  }
});

test('GitHub parity: Play Again respawnLevel applies on death in open non-Survival arenas (Client.ts:554, TankBody.ts:320)', async () => {
  const { computeRespawnLevel, resolvePlayAgainStartLevel } = await import('./rules');

  const lv45Respawn = computeRespawnLevel(45);
  assert.equal(lv45Respawn, 22);

  // Dying in an open arena (FFA, 2TDM, 4TDM, Domination, Maze, Mothership, Sandbox) carries respawnLevel
  for (const mode of ['ffa', '2tdm', '4tdm', 'domination', 'maze', 'mothership', 'sandbox'] as const) {
    assert.equal(resolvePlayAgainStartLevel(mode, 'open', 'gameover', lv45Respawn), 22);
  }

  // Survival forbids respawning (noJoining) -> always fresh Level 1
  assert.equal(resolvePlayAgainStartLevel('survival', 'open', 'gameover', lv45Respawn), 1);

  // Arena over/closing (e.g., Victory or Arena Closers) -> fresh Level 1
  assert.equal(resolvePlayAgainStartLevel('domination', 'over', 'gameover', lv45Respawn), 1);
  assert.equal(resolvePlayAgainStartLevel('mothership', 'closing', 'gameover', lv45Respawn), 1);

  // Starting from Title or Restarting from Pause -> fresh Level 1
  assert.equal(resolvePlayAgainStartLevel('ffa', 'open', 'title', lv45Respawn), 1);
  assert.equal(resolvePlayAgainStartLevel('ffa', 'open', 'paused', lv45Respawn), 1);
});

test('GitHub parity: AI aim prediction flags match AI.ts:97, Dominator.ts:79, and AutoTurret.ts:94', async () => {
  const { shouldAiUseAimPrediction } = await import('./rules');

  // Dominators and AutoTurrets enable prediction explicitly
  assert.equal(shouldAiUseAimPrediction('dominator'), true);
  assert.equal(shouldAiUseAimPrediction('autoTurret'), true);

  // Arena Closer, Drones, Minions default to false in GitHub AI.ts:97
  assert.equal(shouldAiUseAimPrediction('arenaCloser'), false);
  assert.equal(shouldAiUseAimPrediction('drone'), false);
  assert.equal(shouldAiUseAimPrediction('minion'), false);
});

test('Title showcase spawns playable Lv45 tanks from the arena perimeter edge', async () => {
  const { getTitleShowcaseTankPool, getTitleEdgeSpawnPoint } = await import('./rules');

  const pool = getTitleShowcaseTankPool(DIEP_TANK_DEFINITIONS);
  assert.ok(pool.length >= 25);
  for (const def of pool) {
    assert.equal(def.levelRequirement, 45);
    assert.equal(def.flags.devOnly, false);
    assert.equal(def.name.includes('Dominator'), false);
    assert.equal(def.name.includes('Mothership'), false);
    assert.equal(def.name.includes('Arena Closer'), false);
  }

  const arenaHalf = 30;
  const bound = arenaHalf - 2.5;
  for (let i = 0; i < 16; i++) {
    const sp = getTitleEdgeSpawnPoint(arenaHalf, [
      { x: -bound, z: 0 },
      { x: 0, z: -bound },
    ]);
    const onXEdge = Math.abs(Math.abs(sp.x) - bound) < 1e-9 && Math.abs(sp.z) <= bound + 1e-9;
    const onZEdge = Math.abs(Math.abs(sp.z) - bound) < 1e-9 && Math.abs(sp.x) <= bound + 1e-9;
    assert.ok(onXEdge || onZEdge);
    assert.ok(Math.abs(sp.yaw - Math.atan2(-sp.x, -sp.z)) < 1e-9);
  }
});

test('GitHub parity: random initial team selection, team names, boss altName, upgradeMessages, and keepInArena bounds', async () => {
  const { pickInitialPlayerTeam, TEAM_NAME_UPPER, getBossDisplayName, DIEP_ARENA_PADDING } =
    await import('./rules');

  // Non-team modes stay 'none'
  assert.equal(pickInitialPlayerTeam('ffa', () => 0.9), 'none');
  assert.equal(pickInitialPlayerTeam('maze', () => 0.9), 'none');
  assert.equal(pickInitialPlayerTeam('survival', () => 0.9), 'none');
  assert.equal(pickInitialPlayerTeam('sandbox', () => 0.9), 'none');

  // 2-team modes pick blue or red uniformly
  assert.equal(pickInitialPlayerTeam('2tdm', () => 0.0), 'blue');
  assert.equal(pickInitialPlayerTeam('2tdm', () => 0.99), 'red');
  assert.equal(pickInitialPlayerTeam('domination', () => 0.1), 'blue');
  assert.equal(pickInitialPlayerTeam('domination', () => 0.8), 'red');
  assert.equal(pickInitialPlayerTeam('mothership', () => 0.2), 'blue');
  assert.equal(pickInitialPlayerTeam('mothership', () => 0.7), 'red');

  // 4-team modes pick blue/red/purple/green uniformly
  assert.equal(pickInitialPlayerTeam('4tdm', () => 0.0), 'blue');
  assert.equal(pickInitialPlayerTeam('4tdm', () => 0.3), 'red');
  assert.equal(pickInitialPlayerTeam('4tdm', () => 0.6), 'purple');
  assert.equal(pickInitialPlayerTeam('4tdm', () => 0.9), 'green');
  assert.equal(pickInitialPlayerTeam('tag', () => 0.9), 'green');

  // TeamEntity.ts ColorsTeamName uppercase strings
  assert.equal(TEAM_NAME_UPPER.none, '');
  assert.equal(TEAM_NAME_UPPER.blue, 'BLUE');
  assert.equal(TEAM_NAME_UPPER.red, 'RED');
  assert.equal(TEAM_NAME_UPPER.purple, 'PURPLE');
  assert.equal(TEAM_NAME_UPPER.green, 'GREEN');
  assert.equal(TEAM_NAME_UPPER.neutral, 'NEUTRAL');

  // Guardian.ts:63 altName for notifications
  assert.equal(getBossDisplayName('guardian'), 'Guardian of the Pentagons');
  assert.equal(getBossDisplayName('summoner'), 'Summoner');
  assert.equal(getBossDisplayName('defender'), 'Defender');
  assert.equal(getBossDisplayName('fallenBooster'), 'Fallen Booster');
  assert.equal(getBossDisplayName('fallenOverlord'), 'Fallen Overlord');

  // TankDefinitions.json upgradeMessage strings (Overseer id=11, Predator id=28)
  assert.equal(
    TANK_MAP[11]?.upgradeMessage,
    'Use your left mouse button to control the drones'
  );
  assert.equal(
    TANK_MAP[28]?.upgradeMessage,
    "Use your right mouse button to look further in the direction you're facing"
  );

  // Passing empty blocks leaves interior positions untouched while clamping to +/- (arenaHalf + DIEP_ARENA_PADDING)
  const half = 100;
  const interior = clampCircleAgainstBlocks(12, -34, 1.45, [], half, true);
  assert.equal(interior.x, 12);
  assert.equal(interior.z, -34);
  const outer = clampCircleAgainstBlocks(half + 50, -(half + 50), 1.45, [], half, true);
  assert.equal(outer.x, half + DIEP_ARENA_PADDING);
  assert.equal(outer.z, -(half + DIEP_ARENA_PADDING));
});

test('GitHub parity: BaseDrones uses circular home viewRange check matching Drone.ts:56', async () => {
  const { DRONE_VIEW_RANGE_DIEP, isTargetWithinCircularRange } = await import('./rules');
  const viewRange = DRONE_VIEW_RANGE_DIEP * DIEP_TO_WORLD;

  // Cardinal boundary is inclusive
  assert.equal(isTargetWithinCircularRange(viewRange, 0, 0, 0, viewRange), true);
  assert.equal(isTargetWithinCircularRange(0, -viewRange, 0, 0, viewRange), true);

  // Diagonal corner inside bounding box [±viewRange, ±viewRange] yet outside Euclidean circle is rejected
  const diag = viewRange * 0.8; // sqrt(0.8^2 + 0.8^2) ≈ 1.131 * viewRange > viewRange
  assert.equal(isTargetWithinCircularRange(diag, diag, 0, 0, viewRange), false);

  // Diagonal point inside circle passes
  const diagIn = viewRange * 0.7; // sqrt(0.7^2 + 0.7^2) ≈ 0.990 * viewRange <= viewRange
  assert.equal(isTargetWithinCircularRange(diagIn, diagIn, 0, 0, viewRange), true);
});

test('BossManager spawns every 3 minutes (4500 ticks) when no boss is active', async () => {
  const { shouldSpawnBossOnTick, DIEP_BOSS_SPAWN_INTERVAL_TICKS } = await import('./rules');

  assert.equal(DIEP_BOSS_SPAWN_INTERVAL_TICKS, 4500);
  assert.equal(shouldSpawnBossOnTick(0, false, 'ffa'), false);
  assert.equal(shouldSpawnBossOnTick(1, false, 'ffa'), false);
  assert.equal(shouldSpawnBossOnTick(4499, false, 'ffa'), false);
  assert.equal(shouldSpawnBossOnTick(4500, false, 'ffa'), true);
  assert.equal(shouldSpawnBossOnTick(4500 * 2, false, '2tdm'), true);
  // Already active boss or Maze mode blocks spawn
  assert.equal(shouldSpawnBossOnTick(4500, true, 'ffa'), false);
  assert.equal(shouldSpawnBossOnTick(4500, false, 'maze'), false);
});

test('1500 diep auto-aim range and pitch-controlled player drone goal distance', async () => {
  const {
    AUTO_AIM_RANGE_DIEP,
    AUTO_TURRET_VIEW_RANGE_DIEP,
    DRONE_VIEW_RANGE_DIEP,
    AIM_PITCH_MIN,
    AIM_PITCH_MAX,
    PLAYER_DRONE_MIN_GOAL_DIST,
    PLAYER_DRONE_MAX_GOAL_DIST,
    DIEP_TO_WORLD,
    computePlayerDroneGoalDistance,
  } = await import('./rules');

  assert.equal(AUTO_AIM_RANGE_DIEP, 1500);
  assert.equal(AUTO_TURRET_VIEW_RANGE_DIEP, 1700);
  assert.equal(DRONE_VIEW_RANGE_DIEP, 900);
  assert.equal(PLAYER_DRONE_MAX_GOAL_DIST, 1500 * DIEP_TO_WORLD);

  // Looking up toward horizon pushes drones farthest (1500 diep)
  assert.equal(computePlayerDroneGoalDistance(AIM_PITCH_MIN), PLAYER_DRONE_MAX_GOAL_DIST);
  assert.equal(computePlayerDroneGoalDistance(-5), PLAYER_DRONE_MAX_GOAL_DIST);

  // Looking straight down pulls drones closest to player
  assert.equal(computePlayerDroneGoalDistance(AIM_PITCH_MAX), PLAYER_DRONE_MIN_GOAL_DIST);
  assert.equal(computePlayerDroneGoalDistance(5), PLAYER_DRONE_MIN_GOAL_DIST);

  // Strictly decreases as pitch tilts downward from horizon to ground
  const farDist = computePlayerDroneGoalDistance(0.2);
  const midDist = computePlayerDroneGoalDistance(0.34);
  const closeDist = computePlayerDroneGoalDistance(0.9);
  assert.ok(farDist > midDist && midDist > closeDist);
});

test('No Wait projectile launch advances immediately on tick 0 without first-tick wait', async () => {
  const { computeInstantLaunchTickState, DIEP_FRICTION } = await import('./rules');

  const launched = computeInstantLaunchTickState(10, 20, Math.PI / 2, 1.5);
  assert.ok(Math.abs(launched.x - 11.5) < 1e-9);
  assert.ok(Math.abs(launched.z - 20) < 1e-9);
  assert.ok(Math.abs(launched.vx - 1.5 * DIEP_FRICTION) < 1e-9);
  assert.ok(Math.abs(launched.vz) < 1e-9);

  const stationary = computeInstantLaunchTickState(10, 20, 0, 0);
  assert.deepEqual(stationary, { x: 10, z: 20, vx: 0, vz: 0 });
});

test('GitHub parity: 3-pointed star Trap geometry and 5-tick DeletionAnimation', async () => {
  const {
    computeTrapStarPolygonPoints,
    getEntityDeathAccelFactor,
    stepDeletionAnimationTick,
  } = await import('./rules');

  // Trap 3-pointed concave star polygon (Trap.ts:38, 41)
  const pts = computeTrapStarPolygonPoints(1.15, 0.46);
  assert.equal(pts.length, 6);
  for (let i = 0; i < pts.length; i++) {
    const r = Math.hypot(pts[i].x, pts[i].y);
    const expectedR = i % 2 === 0 ? 1.15 : 0.46;
    assert.ok(Math.abs(r - expectedR) < 1e-9);
    const expectedAngle = (i * Math.PI * 2) / 6;
    const angle = Math.atan2(pts[i].y, pts[i].x);
    assert.ok(Math.abs(Math.atan2(Math.sin(angle - expectedAngle), Math.cos(angle - expectedAngle))) < 1e-9);
  }

  // Exact deathAccelFactor per entity class (Bullet.ts:36, Drone.ts:69, Object.ts:112)
  assert.equal(getEntityDeathAccelFactor('bullet'), 0.5);
  assert.equal(getEntityDeathAccelFactor('trap'), 0.5);
  assert.equal(getEntityDeathAccelFactor('skimmer'), 0.5);
  assert.equal(getEntityDeathAccelFactor('rocket'), 0.5);
  assert.equal(getEntityDeathAccelFactor('drone'), 1.0);
  assert.equal(getEntityDeathAccelFactor('necrodrone'), 1.0);
  assert.equal(getEntityDeathAccelFactor('minion'), 1.0);
  assert.equal(getEntityDeathAccelFactor('swarm'), 1.0);
  assert.equal(getEntityDeathAccelFactor('shape'), 0.9);
  assert.equal(getEntityDeathAccelFactor('tank'), 0.9);
  assert.equal(getEntityDeathAccelFactor('boss'), 0.9);

  // Exact 6-call Object.ts:45-71 DeletionAnimation progression
  let state = { frame: 5, scale: 1, opacity: 1, vx: 8, vz: -4 };
  const expectedOpacities = [4 / 6, 3 / 6, 2 / 6, 1 / 6, 0];
  for (let step = 0; step < 5; step++) {
    const next = stepDeletionAnimationTick(state, 0.5);
    assert.equal(next.done, false);
    assert.equal(next.frame, 4 - step);
    assert.ok(Math.abs(next.opacity - expectedOpacities[step]) < 1e-9);
    assert.ok(Math.abs(next.scale - Math.pow(1.1, step + 1)) < 1e-9);
    assert.ok(Math.abs(next.vx - 8 * Math.pow(0.5, step + 1)) < 1e-9);
    assert.ok(Math.abs(next.vz - -4 * Math.pow(0.5, step + 1)) < 1e-9);
    state = {
      frame: next.frame,
      scale: next.scale,
      opacity: next.opacity,
      vx: next.vx,
      vz: next.vz,
    };
  }
  const finalStep = stepDeletionAnimationTick(state, 0.5);
  assert.equal(finalStep.done, true);
  assert.equal(finalStep.frame, -1);

  // Claimed Necromancer square starts with frame=0 and removes cleanly without scaling/fading
  const claimed = stepDeletionAnimationTick({ frame: 0, scale: 1, opacity: 1, vx: 0, vz: 0 }, 0.9);
  assert.equal(claimed.done, true);
});

test('BaseDrones spawn at exact size: 95 barrel muzzle tip along launchAngle', async () => {
  const { BASE_DRONE_SPAWN_OFFSET, computeBaseDroneSpawnPosition } = await import('./rules');

  assert.ok(Math.abs(BASE_DRONE_SPAWN_OFFSET - 95 * DIEP_TO_WORLD) < 1e-9);

  const forward = computeBaseDroneSpawnPosition(10, -20, 0);
  assert.ok(Math.abs(forward.x - 10) < 1e-9);
  assert.ok(Math.abs(forward.z - (-20 + BASE_DRONE_SPAWN_OFFSET)) < 1e-9);

  const diagAngle = Math.PI / 4;
  const diag = computeBaseDroneSpawnPosition(0, 0, diagAngle);
  assert.ok(Math.abs(Math.hypot(diag.x, diag.z) - BASE_DRONE_SPAWN_OFFSET) < 1e-9);
  assert.ok(Math.abs(diag.x - Math.sin(diagAngle) * BASE_DRONE_SPAWN_OFFSET) < 1e-9);
  assert.ok(Math.abs(diag.z - Math.cos(diagAngle) * BASE_DRONE_SPAWN_OFFSET) < 1e-9);
});

test('all 10 tank hull models are unique and build cleanly with ONLY tracks textured', async () => {
  const THREE = await import('three');
  const {
    TANK_HULL_MODELS,
    DEFAULT_HULL_MODEL,
    isValidHullModelId,
    getHullModelSpec,
    pickBotHullModel,
  } = await import('./hullModels');
  const { buildTankVisualRig } = await import('./tankMeshBuilder');

  assert.equal(TANK_HULL_MODELS.length, 10);
  const uniqueIds = new Set(TANK_HULL_MODELS.map((m) => m.id));
  const uniqueNames = new Set(TANK_HULL_MODELS.map((m) => m.name));
  const uniqueCodes = new Set(TANK_HULL_MODELS.map((m) => m.code));
  assert.equal(uniqueIds.size, 10);
  assert.equal(uniqueNames.size, 10);
  assert.equal(uniqueCodes.size, 10);
  assert.equal(isValidHullModelId(DEFAULT_HULL_MODEL), true);
  assert.equal(isValidHullModelId('unknown_model'), false);
  assert.equal(isValidHullModelId(null), false);

  const botRolls = new Set<string>();
  for (let i = 0; i < 20; i++) {
    botRolls.add(pickBotHullModel(i));
  }
  assert.equal(botRolls.size, 10);

  const basicDef = TANK_MAP[0];
  const expectedAccentHex = TANK_HULL_MODELS[0].defaultAccentHex;
  let baselinePaletteSignature: string | null = null;
  let baselineTrackMap: unknown = null;
  let baselineTrackBumpMap: unknown = null;

  for (const spec of TANK_HULL_MODELS) {
    assert.equal(getHullModelSpec(spec.id).id, spec.id);
    assert.equal(
      spec.defaultAccentHex,
      expectedAccentHex,
      `${spec.id} must use identical defaultAccentHex color (${expectedAccentHex.toString(16)})`
    );
    const rig = buildTankVisualRig(basicDef, 0x00b2e1, undefined, false, spec.id);
    assert.ok(rig.trackScrollUniform, `${spec.id} must expose trackScrollUniform`);
    assert.ok(rig.trackUVScale > 0, `${spec.id} must compute positive trackUVScale`);
    assert.ok(rig.wheels.length >= 6, `${spec.id} should populate animated road/idler/sprocket wheels`);

    // Exactly ONE material in fadeMaterials has track textures (trackMat); all others are strictly untextured.
    const texturedMats = rig.fadeMaterials.filter((mat) => mat.map !== null || mat.bumpMap !== null);
    assert.equal(texturedMats.length, 1, `${spec.id} must have strictly 1 textured material (trackMat only)`);
    const trackMat = texturedMats[0];
    assert.ok(trackMat.map !== null && trackMat.bumpMap !== null, `${spec.id} trackMat must have map and bumpMap`);
    if (baselineTrackMap === null) {
      baselineTrackMap = trackMat.map;
      baselineTrackBumpMap = trackMat.bumpMap;
    } else {
      assert.equal(trackMat.map, baselineTrackMap, `${spec.id} must reuse exact same track albedo texture`);
      assert.equal(trackMat.bumpMap, baselineTrackBumpMap, `${spec.id} must reuse exact same track bump texture`);
    }

    const paletteSignature = rig.fadeMaterials
      .map((mat) => `${mat.color.getHexString()}:${mat.roughness.toFixed(2)}:${mat.metalness.toFixed(2)}:${mat.envMapIntensity.toFixed(2)}`)
      .join('|');
    if (baselinePaletteSignature === null) {
      baselinePaletteSignature = paletteSignature;
    } else {
      assert.equal(
        paletteSignature,
        baselinePaletteSignature,
        `${spec.id} material color/roughness/metalness/envMapIntensity must match baseline identically`
      );
    }

    let hullMeshCount = 0;
    let texturedTracksCount = 0;

    rig.hullGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        hullMeshCount++;
        const mat = obj.material as InstanceType<typeof THREE.MeshStandardMaterial>;
        if (mat === trackMat) {
          texturedTracksCount++;
        } else {
          assert.equal(mat.map, null, `${spec.id} non-track hull material must remain strictly untextured (map)`);
          assert.equal(mat.bumpMap, null, `${spec.id} non-track hull material must remain strictly untextured (bumpMap)`);
        }
      }
    });

    rig.turretPivot.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const mat = obj.material as InstanceType<typeof THREE.MeshStandardMaterial>;
        assert.equal(mat.map, null, `${spec.id} turret/barrel mesh must remain strictly untextured`);
        assert.equal(mat.bumpMap, null, `${spec.id} turret/barrel mesh must remain strictly untextured`);
      }
    });

    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.hullGroup);
    const totalWidth = box.max.x - box.min.x;
    const totalLength = box.max.z - box.min.z;

    assert.ok(hullMeshCount >= 10, `${spec.id} expected rich multi-part hull geometry`);
    assert.ok(texturedTracksCount >= 2, `${spec.id} expected textured caterpillar track belt(s)`);
    assert.ok(box.min.y >= -0.02 && box.min.y <= 0.06, `${spec.id} lower hull minY=${box.min.y} must sit flush at y=0`);
    assert.ok(box.max.y >= 1.36 && box.max.y <= 1.41, `${spec.id} lower hull maxY=${box.max.y} must be ~1.38 under turretPivot.y=1.42`);
    assert.ok(
      totalWidth >= 2.80 && totalWidth <= TANK_HULL_WIDTH + 0.005,
      `${spec.id} width=${totalWidth.toFixed(3)} must fit within TANK_HULL_WIDTH=${TANK_HULL_WIDTH}`
    );
    assert.ok(
      totalLength >= 4.75 && totalLength <= TANK_HULL_LENGTH + 0.005,
      `${spec.id} length=${totalLength.toFixed(3)} must fit within TANK_HULL_LENGTH=${TANK_HULL_LENGTH}`
    );

    // 360-degree Turret Footprint Seating Check:
    // Every point on the r = 1.25 turret perimeter MUST rest solidly on non-track hull armor (never over empty track air).
    const hullArmorMeshes: InstanceType<typeof THREE.Mesh>[] = [];
    rig.hullGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material !== trackMat) {
        hullArmorMeshes.push(obj);
      }
    });
    const raycaster = new THREE.Raycaster();
    for (let aIdx = 0; aIdx < 24; aIdx++) {
      const ang = (aIdx / 24) * Math.PI * 2;
      const rx = Math.cos(ang) * TANK_TURRET_RADIUS;
      const rz = Math.sin(ang) * TANK_TURRET_RADIUS;
      raycaster.set(new THREE.Vector3(rx, 1.415, rz), new THREE.Vector3(0, -1, 0));
      const hits = raycaster.intersectObjects(hullArmorMeshes, false);
      assert.ok(
        hits.length > 0 && hits[0].point.y >= 1.05,
        `${spec.id} turret edge at angle=${Math.round((ang * 180) / Math.PI)}deg (${rx.toFixed(2)}, ${rz.toFixed(2)}) overhangs empty track gap (hitY=${hits[0]?.point.y ?? 'none'})`
      );
    }
  }
});


