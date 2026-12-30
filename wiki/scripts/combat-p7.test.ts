/**
 * P7 Independent Research Verification Test Suite:
 * 1. P7.1 Enemy Conditional Skill Selection, First-Wins SkillGroup Resolution,
 *    Sliding-Window Rhythm Budget, Dual-Pool Weighted Roulette (16777000.0f),
 *    Group AI Token Pool Service (3D distSquared cm^2 curve, InView, Repeat Decay, Awkward),
 *    and 2-Tier SPAI StateMachine + StrategyTree RandomStrategy Weight Decay/Restore.
 * 2. P7.2 2D/3D Spatial Hitboxes (Box/Sphere/Capsule/Laser/RingTrace +/-10cm & 3.1416f),
 *    HollowOutShape, FieldAttackBlockCheck wall occlusion, TraceProtectType 0/1/2,
 *    Penetration attr[187], Ground Light/Heavy Knockback & AirWall Polygon Wall-Slam.
 * 3. P7.3 Deterministic Multi-Worker Parallel Pool (100% bit-identical to runtime.ts),
 *    Phase 1 Legal Cancel-Frame Compaction, and Phase 2 Parallel Beam Search Parity.
 *
 * Clean-environment safe: depends ONLY on WikiOutput/combat/ shards and self-contained fixtures.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  RNG_MODE,
  type CharacterCombatShard,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
} from '../src/combat/contracts.ts';
import { CRIT_POLICY } from '../src/combat/damage.ts';
import {
  computeExactSkillSelectionProbabilities,
  evaluateEnemyReleaseRuleV2,
  evaluateUnclampedFloatCurve,
  GroupAITokenService,
  mergeSkillGroupTablesFirstWins,
  selectEnemySkillFromPool,
  selectWeightedEnemySkill,
  SkillRhythmBudgetLimiter,
  SPAIStateMachineRunner,
  StrategyTreeRandomState,
  TOKEN_POOL_TYPE,
  type P7ReleaseRuleDef,
  type TokenMonsterCandidate,
  type TokenPoolConfig,
} from '../src/combat/p7-enemy-ai.ts';
import {
  compactRotationTimings,
  mergeMonteCarloChunks,
  optimizeRotationBeamSearch,
  partitionMonteCarloJobs,
} from '../src/combat/p7-optimizer.ts';
import {
  computeGroundKnockbackDistanceCm,
  DEFAULT_ATTACK_COMMON_SETTING,
  interpolateRingTraceParams,
  isBlockedByWalls,
  isPointInPolygon2D,
  simulateKnockbackAndWallSlam,
  SpatialAttackTracker,
  testActorOverlapShape,
  type SpatialActor,
  type WallSegment2D,
} from '../src/combat/p7-spatial.ts';
import { buildPresetScenario } from '../src/combat/presets.ts';
import { runMonteCarloSimulation } from '../src/combat/runtime.ts';
import { CombatWorkerPool } from './p7-worker-pool.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..', '..');
const COMBAT_DIR = path.join(PROJECT_ROOT, 'WikiOutput', 'combat');

function loadJson<T>(filePath: string): T {
  return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
}

function loadPack(): LoadedCombatPack {
  const manifest = loadJson<LoadedCombatPack['manifest']>(path.join(COMBAT_DIR, 'manifest.json'));
  const core = loadJson<LoadedCombatPack['core']>(path.join(COMBAT_DIR, 'core.json'));
  const affixIr = loadJson<LoadedCombatPack['affixIr']>(path.join(COMBAT_DIR, 'affix_ir.json'));
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(COMBAT_DIR, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(COMBAT_DIR, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, chars, enemies };
}

const PACK = loadPack();

// ── P7.1 Tests: Enemy AI, Release Rules, Dual-Pool Roulette, Tokens & 2-Tier BT

test('P7.1 First-Wins SkillGroup table merge mirrors sub_A1FA18C TMap insertion semantics', () => {
  const merged = mergeSkillGroupTablesFirstWins([
    {
      sourceTable: 'DT_MonsterSkillGroup_TableA',
      skillGroupId: 3000101,
      skillList: [{ skillReleaseId: 1001, skillTagId: 11 }],
      startWarCooldownSec: 1.5,
      groupCooldownSec: 6.0,
      usePublicCooldown: true,
    },
    {
      sourceTable: 'DT_MonsterSkillGroup_TableB',
      skillGroupId: 3000101,
      skillList: [{ skillReleaseId: 9999, skillTagId: 99 }], // Conflicting duplicate -> must be ignored
      startWarCooldownSec: 0,
      groupCooldownSec: 12.0,
      usePublicCooldown: false,
    },
    {
      sourceTable: 'DT_MonsterSkillGroup_TableC',
      skillGroupId: 3000101,
      skillList: [{ skillReleaseId: 1001, skillTagId: 11 }], // Identical duplicate
      startWarCooldownSec: 1.5,
      groupCooldownSec: 6.0,
      usePublicCooldown: true,
    },
    {
      sourceTable: 'DT_MonsterSkillGroup_TableB',
      skillGroupId: 3000102,
      skillList: [{ skillReleaseId: 1002, skillTagId: 12 }],
      startWarCooldownSec: 0,
      groupCooldownSec: 4.0,
      usePublicCooldown: true,
    },
  ]);

  assert.equal(merged.totalRowsProcessed, 4);
  assert.equal(merged.groups.size, 2);
  assert.equal(merged.groups.get(3000101)?.sourceTable, 'DT_MonsterSkillGroup_TableA');
  assert.equal(merged.groups.get(3000101)?.skillList[0]?.skillReleaseId, 1001);
  assert.equal(merged.shadowed.length, 2);
  assert.equal(merged.shadowed[0]?.identicalPayload, false);
  assert.equal(merged.shadowed[0]?.keptTable, 'DT_MonsterSkillGroup_TableA');
  assert.equal(merged.shadowed[0]?.shadowedTable, 'DT_MonsterSkillGroup_TableB');
  assert.equal(merged.shadowed[1]?.identicalPayload, true);
});

test('P7.1 Release Rule V2 mirrors sub_A25C790 8-byte checks, FOV/AliveAI gates & soft weight deltas', () => {
  const rule: P7ReleaseRuleDef = {
    id: 71001,
    baseWeight: 100,
    minReleaseDistanceCm: 100,
    maxReleaseDistanceCm: 600,
    directionSelect: 'Right',
    minReleaseAngleDeg: 0,
    maxReleaseAngleDeg: 60,
    minReleaseHpRatio: 0.2,
    maxReleaseHpRatio: 1.0,
    softMinDistanceCm: 150,
    softMaxDistanceCm: 350,
    distanceWeightDelta: 50,
    softMinAngleDeg: 0,
    softMaxAngleDeg: 30,
    angleWeightDelta: 25,
    softMinHpRatio: 0.4,
    softMaxHpRatio: 0.8,
    hpWeightDelta: 40,
    onlyBeHitState: false,
    outsideFOVForbidden: true,
    checkNumOfAliveAI: true,
    counterFullAndBeHit: false,
    ignoreSkillLoadState: true,
    aliveAIChecks: [{ monsterTypeId: 30001, spawnCount: 2, maxTypeAlive: 4 }],
    requireRegulationLevels: [1, 2],
  };

  // Player at (300, 100) from enemy at (0, 0) facing (+1, 0):
  // centerDist = sqrt(90000+10000)=316.228, d_eff = 316.228 - 40 = 276.228 (inside hard [100,600] & soft [150,350])
  // angle = atan2(100, 300) = 18.435 deg, localY > 0 -> Right (inside hard [0,60] & soft [0,30])
  const passRes = evaluateEnemyReleaseRuleV2(rule, {
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 100],
    playerCollisionRadiusCm: 40,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isBeHitState: false,
    isCounterattackFull: false,
    isOutsidePlayerFOV: false,
    aliveCountByType: { 30001: 2 },
    totalAliveAI: 4,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 2,
  });

  assert.equal(passRes.eligible, true);
  assert.equal(passRes.lateralSide, 'right');
  assert.ok(Math.abs(passRes.effectiveDistanceCm - (Math.hypot(300, 100) - 40)) < 1e-6);
  assert.equal(passRes.softBonuses.distanceMatched, true);
  assert.equal(passRes.softBonuses.angleMatched, true);
  assert.equal(passRes.softBonuses.hpMatched, true);
  assert.equal(passRes.finalWeight, 100 + 50 + 25 + 40);
  assert.equal(passRes.ignoreSkillLoadState, true);

  // Byte 5 (bOutsideFOVForbidden) & Byte 6 (global alive cap dword_EC36484) block eligibility,
  // while soft bonuses ALREADY computed because bytes 0..4 passed!
  const blockedFovAndCap = evaluateEnemyReleaseRuleV2(rule, {
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 100],
    playerCollisionRadiusCm: 40,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isBeHitState: false,
    isCounterattackFull: false,
    isOutsidePlayerFOV: true, // fails byte 5
    aliveCountByType: { 30001: 2 },
    totalAliveAI: 7,
    globalMaxAliveAI: 8, // 7 + 2 = 9 > 8 -> fails byte 6
    combatRegulationLevel: 3, // fails byte 7
  });
  assert.equal(blockedFovAndCap.eligible, false);
  assert.equal(blockedFovAndCap.checks.fovGate, false);
  assert.equal(blockedFovAndCap.checks.aliveAICapGate, false);
  assert.equal(blockedFovAndCap.checks.regulationLevelGate, false);
  assert.equal(blockedFovAndCap.finalWeight, 215);

  // Ignore keys 6/7/10 override bytes 5/6/7 cleanly
  const ignoredPass = evaluateEnemyReleaseRuleV2(rule, {
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, 100],
    playerCollisionRadiusCm: 40,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isBeHitState: false,
    isCounterattackFull: false,
    isOutsidePlayerFOV: true,
    aliveCountByType: { 30001: 4 },
    totalAliveAI: 8,
    globalMaxAliveAI: 8,
    combatRegulationLevel: 99,
    ignoreMask: { outsideFOV: true, aliveAI: true, regulationLevel: true },
  });
  assert.equal(ignoredPass.eligible, true);

  // If byte 1 fails (wrong side: Left), soft bonuses MUST NOT be added (0xA25CF60 guard)
  const wrongSide = evaluateEnemyReleaseRuleV2(rule, {
    enemyPosCm: [0, 0],
    enemyForwardXY: [1, 0],
    playerPosCm: [300, -100], // localY < 0 -> Left
    playerCollisionRadiusCm: 40,
    enemyCurrentHp: 600,
    enemyMaxHp: 1000,
    isBeHitState: false,
    isCounterattackFull: false,
    combatRegulationLevel: 1,
  });
  assert.equal(wrongSide.eligible, false);
  assert.equal(wrongSide.checks.angleAndDirectionHard, false);
  assert.equal(wrongSide.finalWeight, 100);
});

test('P7.1 SkillRhythmBudgetLimiter (sub_A25D5EC) & Dual-Pool Weighted Roulette (sub_A2415A8)', () => {
  // Sliding window (now - 5, now] with budget 2
  const limiter = new SkillRhythmBudgetLimiter({ enabled: true, windowSec: 5.0, maxBudget: 2 });
  assert.equal(limiter.check(1.0, 1).allowed, true);
  limiter.recordCast(1.0, 1);
  assert.equal(limiter.check(3.0, 1).allowed, true);
  limiter.recordCast(3.0, 1);
  assert.equal(limiter.check(4.0, 1).allowed, false);
  assert.equal(limiter.getRejectedCount(), 1);
  // At t=6.0, cutoff=1.0; strict (1.0, 6.0] excludes t=1.0 so recentCount=1 -> allowed again!
  assert.equal(limiter.check(6.0, 1).allowed, true);

  // Single candidate skips RNG completely
  let rngCalls = 0;
  const single = selectWeightedEnemySkill(
    [{ skillGroupId: 10, releaseRuleId: 1, skillTagId: 1, weight: 50 }],
    () => {
      rngCalls += 1;
      return 0;
    },
  );
  assert.equal(single?.skillGroupId, 10);
  assert.equal(rngCalls, 0);

  // Exact candidate-0 0-inclusive bias for equal weights [10, 10]:
  // S = 20, denom = 21 -> candidate 0 owns roll in [0..10] (11 slots), candidate 1 owns [11..20] (10 slots + 216 tail)
  const probs = computeExactSkillSelectionProbabilities([
    { skillGroupId: 1, releaseRuleId: 1, skillTagId: 1, weight: 10 },
    { skillGroupId: 2, releaseRuleId: 2, skillTagId: 2, weight: 10 },
  ]);
  assert.ok(probs[0]!.probability > 0.52 && probs[0]!.probability < 0.525);
  assert.ok(Math.abs(probs[0]!.probability + probs[1]!.probability - 1.0) < 1e-12);

  // Verify dual-pool normal + beHit selection (sub_A2411B0)
  const baseRule: P7ReleaseRuleDef = {
    id: 1,
    baseWeight: 100,
    minReleaseDistanceCm: 0,
    maxReleaseDistanceCm: 1000,
    directionSelect: 'None',
    minReleaseAngleDeg: 0,
    maxReleaseAngleDeg: 180,
    minReleaseHpRatio: 0,
    maxReleaseHpRatio: 1,
    softMinDistanceCm: 0,
    softMaxDistanceCm: 0,
    distanceWeightDelta: 0,
    softMinAngleDeg: 0,
    softMaxAngleDeg: 0,
    angleWeightDelta: 0,
    softMinHpRatio: 0,
    softMaxHpRatio: 0,
    hpWeightDelta: 0,
    onlyBeHitState: false,
    outsideFOVForbidden: false,
    checkNumOfAliveAI: false,
    counterFullAndBeHit: false,
    ignoreSkillLoadState: false,
  };
  const dual = selectEnemySkillFromPool({
    groups: [
      { skillGroupId: 101, skillTagId: 1, cooldownRemainingSec: 0, rule: baseRule },
      {
        skillGroupId: 102,
        skillTagId: 2,
        cooldownRemainingSec: 0,
        rule: { ...baseRule, id: 2, onlyBeHitState: true },
      },
      { skillGroupId: 103, skillTagId: 3, cooldownRemainingSec: 2.0, rule: baseRule }, // on CD
    ],
    context: {
      enemyPosCm: [0, 0],
      playerPosCm: [200, 0],
      playerCollisionRadiusCm: 30,
      enemyCurrentHp: 100,
      enemyMaxHp: 100,
      isBeHitState: true,
      isCounterattackFull: false,
    },
    nextRand24: () => 0,
  });
  assert.equal(dual.eligibleCandidates.length, 2);
  assert.equal(dual.primarySelected?.skillGroupId, 101);
  assert.equal(dual.beHitSelected?.skillGroupId, 102);
});

test('P7.1 GroupAITokenService uses distSquared (cm^2) curve, InView, Repeat Decay & Awkward pool', () => {
  // Real Curve_TokenDisScore_Float endpoints: (0 cm^2 -> 99), (1,000,000 cm^2 [10m] -> 0)
  const distCurve = [
    { t: 0, v: 99, m: 'linear' as const, at: 0, lt: 0 },
    { t: 1_000_000, v: 0, m: 'linear' as const, at: 0, lt: 0 },
  ];
  assert.equal(evaluateUnclampedFloatCurve(distCurve, 0), 99);
  // At 500 cm (5m): distSq = 250,000 -> 74.25 (NOT linear 500/1e6!)
  assert.ok(Math.abs(evaluateUnclampedFloatCurve(distCurve, 250_000) - 74.25) < 1e-6);

  const svc = new GroupAITokenService();
  const attackPool: TokenPoolConfig = {
    poolId: 1,
    poolType: TOKEN_POOL_TYPE.Attack,
    tokenCount: 1,
    priority: 10,
    tokenBlockCdSec: 2.0,
    cdScaleCurve: [
      { t: 1, v: 1.0, m: 'linear', at: 0, lt: 0 },
      { t: 4, v: 0.5, m: 'linear', at: 0, lt: 0 },
    ],
    minIntervalSec: 0.5,
    maxHoldTimeSec: 3.0,
    resendOnInterrupt: true,
    resendCdSec: 0.2,
    distanceScoreCurve: distCurve,
    inViewScoreCurve: [
      { t: 0, v: 0.5, m: 'linear', at: 0, lt: 0 },
      { t: 2, v: 1.0, m: 'linear', at: 0, lt: 0 },
    ],
    hitAllowToken: false,
    hitScoreDelta: 0,
    multiTokenScoreRatio: 0.5,
  };
  const awkwardPool: TokenPoolConfig = {
    poolId: 9,
    poolType: TOKEN_POOL_TYPE.Awkward,
    tokenCount: 1,
    priority: 1,
    tokenBlockCdSec: 1.0,
    minIntervalSec: 0.5,
    maxHoldTimeSec: 2.0,
    resendOnInterrupt: false,
    resendCdSec: 0,
    hitAllowToken: true,
    hitScoreDelta: 0,
    multiTokenScoreRatio: 1.0,
    monitoredTokenPoolIds: [1],
    maxTokenListIdleTimeSec: 3.0,
  };

  svc.registerPool(attackPool);
  svc.registerPool(awkwardPool);
  svc.registerMonster(1001, [1, 9]);
  svc.registerMonster(1002, [1, 9]);

  const m1: TokenMonsterCandidate = {
    monsterUid: 1001,
    monsterType: 'Thug',
    posCm: [500, 0, 0], // distSq = 250,000 -> baseScore = 74.25
    isBeHit: false,
    isOffScreenBlocked: false,
    inScreenDurationSec: 2.0, // inView = 1.0
    activeSpecialStates: [],
    heldTokenPoolId: 0,
    poolIds: [1, 9],
  };
  const m2: TokenMonsterCandidate = {
    monsterUid: 1002,
    monsterType: 'Thug',
    posCm: [1000, 0, 0], // distSq = 1,000,000 -> baseScore = 0
    isBeHit: false,
    isOffScreenBlocked: false,
    inScreenDurationSec: 2.0,
    activeSpecialStates: [],
    heldTokenPoolId: 0,
    poolIds: [1, 9],
  };

  assert.ok(Math.abs(svc.computeBaseScore(attackPool, m1, [0, 0, 0], [1, 0, 0]) - 74.25) < 1e-6);
  assert.equal(svc.computeBaseScore(attackPool, m2, [0, 0, 0], [1, 0, 0]), 0);
  // BeHit disallowed -> returns -1
  assert.equal(svc.computeBaseScore(attackPool, { ...m1, isBeHit: true }, [0, 0, 0], [1, 0, 0]), -1);

  // Grant tick 1: m1 wins pool 1 with truncated score 74
  const g1 = svc.tick({
    dtSec: 0.1,
    worldSec: 0.1,
    playerPosCm: [0, 0, 0],
    camForwardXYZ: [1, 0, 0],
    monsters: [m1, m2],
    nextRand24: () => 0,
  });
  assert.equal(g1.length, 1);
  assert.equal(g1[0]?.poolId, 1);
  assert.equal(g1[0]?.monsterUid, 1001);
  assert.equal(g1[0]?.score, 74);

  // Interrupt-return triggers bResendOnInterrupt & blockCD; advance past blockCD -> repeat holder gets 0.5x decay (74.25 * 0.5 = 37)
  assert.equal(svc.returnToken(1, 1001, true), true);
  const g2 = svc.tick({
    dtSec: 2.0,
    worldSec: 2.1,
    playerPosCm: [0, 0, 0],
    camForwardXYZ: [1, 0, 0],
    monsters: [m1, m2],
    nextRand24: () => 0,
  });
  assert.equal(g2[0]?.monsterUid, 1001);
  assert.equal(g2[0]?.score, 37);

  // Release and keep everyone in BeHit state (blocked on Attack pool 1 since hitAllowToken=false, allowed on Awkward pool 9)
  svc.returnToken(1, 1001, false);
  const beHitM1 = { ...m1, isBeHit: true };
  const beHitM2 = { ...m2, isBeHit: true };
  // Also verify offscreen-blocked monster is strictly denied even with score == 0
  assert.equal(svc.computeInViewMultiplier(attackPool, { ...m2, isOffScreenBlocked: true }), -1.0);
  const gAwk = svc.tick({
    dtSec: 3.1,
    worldSec: 5.2,
    playerPosCm: [0, 0, 0],
    camForwardXYZ: [1, 0, 0],
    monsters: [beHitM1, beHitM2],
    nextRand24: () => 0,
  });
  assert.ok(gAwk.some((e) => e.poolId === 9), 'Awkward pool 9 should fire after monitored pool 1 idles for 3s');
});

test('P7.1 2-Tier SPAIStateMachineRunner & StrategyTreeRandomState decay/restore semantics', () => {
  // sub_A2B7DE4 anti-starvation test: weights [1, 1], decay step 1
  const rs = new StrategyTreeRandomState([1, 1], true, 1);
  const first = rs.pickNextChild(() => 0); // picks 0
  assert.equal(first, 0);
  rs.onChildFinished(0, 'success'); // weights become [0, 1]
  assert.deepEqual(rs.currentWeights, [0, 1]);
  const second = rs.pickNextChild(() => 0); // MUST pick 1, AND immediately restores sibling 0 to baseWeight 1!
  assert.equal(second, 1);
  assert.deepEqual(rs.currentWeights, [1, 1]);
  rs.onChildFinished(1, 'success'); // weights become [1, 0]
  assert.deepEqual(rs.currentWeights, [1, 0]);

  // Lowest-priority-wins FSM transitions (sub_A26D0B0)
  const fsm = new SPAIStateMachineRunner(
    [
      {
        index: 0,
        name: 'Phase1',
        treeTickIntervalSec: 0.5,
        tree: {
          id: 'root',
          type: 'cast_skill',
          skillGroupId: 3000101,
          skillTagId: 101,
          resetCounterattack: false,
        },
        transitions: [
          { priority: 5, targetStateIndex: 2, conditionKey: 'Enrage', expectedBool: true },
          { priority: 1, targetStateIndex: 1, conditionKey: 'Enrage', expectedBool: true }, // Lower priority int wins!
        ],
      },
      {
        index: 1,
        name: 'Phase2PriorityWinner',
        treeTickIntervalSec: 0.5,
        tree: {
          id: 'p2_cast',
          type: 'cast_skill',
          skillGroupId: 3000102,
          skillTagId: 102,
          resetCounterattack: true,
        },
        transitions: [],
      },
      {
        index: 2,
        name: 'Phase2LowerPriority',
        treeTickIntervalSec: 0.5,
        tree: {
          id: 'p3_cast',
          type: 'cast_skill',
          skillGroupId: 3000103,
          skillTagId: 103,
          resetCounterattack: false,
        },
        transitions: [],
      },
    ],
    42,
  );

  fsm.blackboard.bools.Enrage = true;
  fsm.tick(0.5, 0.5);
  assert.equal(fsm.getCurrentStateIndex(), 1, 'Lowest transition priority integer (1 < 5) must win');
  assert.equal(fsm.emittedSkillCasts[0]?.skillGroupId, 3000101);
  fsm.tick(0.5, 1.0);
  assert.equal(fsm.emittedSkillCasts[1]?.skillGroupId, 3000102);
});

// ── P7.2 Tests: Spatial Shapes, RingTrace, BlockCheck, TraceProtect & Wall-Slam

test('P7.2 RingTrace +/-10cm band & 3.1416f sector check match sub_A30AA80/sub_A30AE9C', () => {
  const kfs = [
    { progress: 0, outerRadiusCm: 100, thicknessCm: 40, degree: 120 },
    { progress: 1, outerRadiusCm: 300, thicknessCm: 100, degree: 120 },
  ];
  const mid = interpolateRingTraceParams(kfs, 0.5);
  assert.equal(mid.outerRadiusCm, 200);
  assert.equal(mid.thicknessCm, 70);
  assert.equal(mid.innerRadiusCm, 130);
  assert.equal(mid.degree, 120);

  const ringShape = { kind: 'ring' as const, keyframes: kfs, heightCm: 200 };
  const makeTarget = (x: number, y: number): SpatialActor => ({
    id: 't',
    faction: 'enemy',
    pos: { x, y, z: 0 },
    capsuleRadiusCm: 0,
    capsuleHalfHeightCm: 50,
  });

  // Outer tolerance: 200 + 10 = 210 passes; 210.1 fails
  assert.equal(
    testActorOverlapShape({ shape: ringShape, casterPos: { x: 0, y: 0, z: 0 }, casterYawDeg: 0, target: makeTarget(210, 0), progressT: 0.5 }).overlaps,
    true,
  );
  assert.equal(
    testActorOverlapShape({ shape: ringShape, casterPos: { x: 0, y: 0, z: 0 }, casterYawDeg: 0, target: makeTarget(210.1, 0), progressT: 0.5 }).overlaps,
    false,
  );

  // Inner tolerance: 130 - 10 = 120 passes; 119.9 fails
  assert.equal(
    testActorOverlapShape({ shape: ringShape, casterPos: { x: 0, y: 0, z: 0 }, casterYawDeg: 0, target: makeTarget(120, 0), progressT: 0.5 }).overlaps,
    true,
  );
  assert.equal(
    testActorOverlapShape({ shape: ringShape, casterPos: { x: 0, y: 0, z: 0 }, casterYawDeg: 0, target: makeTarget(119.9, 0), progressT: 0.5 }).overlaps,
    false,
  );

  // Sector 120 deg -> halfAngle = 60 deg: target at 59 deg passes, 61 deg fails
  const r = 170;
  assert.equal(
    testActorOverlapShape({
      shape: ringShape,
      casterPos: { x: 0, y: 0, z: 0 },
      casterYawDeg: 0,
      target: makeTarget(r * Math.cos((59 * Math.PI) / 180), r * Math.sin((59 * Math.PI) / 180)),
      progressT: 0.5,
    }).overlaps,
    true,
  );
  assert.equal(
    testActorOverlapShape({
      shape: ringShape,
      casterPos: { x: 0, y: 0, z: 0 },
      casterYawDeg: 0,
      target: makeTarget(r * Math.cos((61 * Math.PI) / 180), r * Math.sin((61 * Math.PI) / 180)),
      progressT: 0.5,
    }).overlaps,
    false,
  );
});

test('P7.2 SpatialAttackTracker verifies HollowOut, AirWall BlockCheck, TraceProtect 0/1/2 & attr[187]', () => {
  const caster: SpatialActor = {
    id: 'player',
    faction: 'player',
    pos: { x: 0, y: 0, z: 0 },
    capsuleRadiusCm: 40,
    capsuleHalfHeightCm: 90,
  };
  const enemies: SpatialActor[] = [
    { id: 'e_hole', faction: 'enemy', pos: { x: 50, y: 0, z: 0 }, capsuleRadiusCm: 10, capsuleHalfHeightCm: 80 }, // inside hollow cutout
    { id: 'e_close', faction: 'enemy', pos: { x: 180, y: 0, z: 0 }, capsuleRadiusCm: 20, capsuleHalfHeightCm: 80, penetrationResistRaw: 10000 }, // ceil=1
    { id: 'e_far', faction: 'enemy', pos: { x: 260, y: 0, z: 0 }, capsuleRadiusCm: 20, capsuleHalfHeightCm: 80, penetrationResistRaw: 10000 },
    { id: 'e_armored', faction: 'enemy', pos: { x: 210, y: 30, z: 0 }, capsuleRadiusCm: 20, capsuleHalfHeightCm: 80, penetrationResistRaw: 25000 }, // ceil=3 -> immune to power 2
    { id: 'e_walled', faction: 'enemy', pos: { x: 0, y: 200, z: 0 }, capsuleRadiusCm: 20, capsuleHalfHeightCm: 80 }, // occluded by AirWall at y=100
  ];
  const walls: WallSegment2D[] = [
    { ax: -100, ay: 100, bx: 100, by: 100, profile: 'AirWall' },
  ];
  assert.equal(isBlockedByWalls(caster.pos, enemies[4]!.pos, walls, ['AirWall']), true);

  // TraceProtectType = 0 (Once) + HollowOut + BlockCheck + penetrationPower=2 + tickTraceMaxCount=1
  const t0 = new SpatialAttackTracker({
    shape: { kind: 'sphere', radiusCm: 350 },
    hollowOutShape: { kind: 'sphere', radiusCm: 80 },
    enableBlockCheck: true,
    blockCheckProfiles: ['AirWall'],
    traceProtectType: 0,
    tickTraceMaxCount: 1,
    maxAttackedCount: 2,
    penetrationPower: 2,
  });
  const hit1 = t0.tick({ worldSec: 0.0, progressT: 0, caster, casterYawDeg: 0, actors: enemies, walls });
  assert.deepEqual(hit1.map((h) => h.actorId), ['e_close']); // closest valid target (e_hole cut out, e_armored resisted, e_walled blocked)
  const hit2 = t0.tick({ worldSec: 0.1, progressT: 0.5, caster, casterYawDeg: 0, actors: enemies, walls });
  assert.deepEqual(hit2.map((h) => h.actorId), ['e_far']); // e_close protected by Once -> e_far hit next
  const hit3 = t0.tick({ worldSec: 0.2, progressT: 1.0, caster, casterYawDeg: 0, actors: enemies, walls });
  assert.equal(hit3.length, 0); // maxAttackedCount=2 exhausted

  // TraceProtectType = 1 (Edge re-entry)
  const t1 = new SpatialAttackTracker({
    shape: { kind: 'sphere', radiusCm: 200 },
    traceProtectType: 1,
  });
  const singleEnemy: SpatialActor[] = [{ id: 'e1', faction: 'enemy', pos: { x: 100, y: 0, z: 0 }, capsuleRadiusCm: 20, capsuleHalfHeightCm: 80 }];
  assert.equal(t1.tick({ worldSec: 0.0, progressT: 0, caster, casterYawDeg: 0, actors: singleEnemy }).length, 1);
  assert.equal(t1.tick({ worldSec: 0.05, progressT: 0.2, caster, casterYawDeg: 0, actors: singleEnemy }).length, 0); // still inside
  assert.equal(t1.tick({ worldSec: 0.10, progressT: 0.4, caster, casterYawDeg: 0, actors: [{ ...singleEnemy[0]!, pos: { x: 500, y: 0, z: 0 } }] }).length, 0); // exited
  assert.equal(t1.tick({ worldSec: 0.15, progressT: 0.6, caster, casterYawDeg: 0, actors: singleEnemy }).length, 1); // re-entered -> fires again!

  // TraceProtectType = 2 (Per-target cooldown 0.25s)
  const t2 = new SpatialAttackTracker({
    shape: { kind: 'sphere', radiusCm: 200 },
    traceProtectType: 2,
    traceProtectTimeSec: 0.25,
  });
  assert.equal(t2.tick({ worldSec: 0.0, progressT: 0, caster, casterYawDeg: 0, actors: singleEnemy }).length, 1);
  assert.equal(t2.tick({ worldSec: 0.20, progressT: 0.5, caster, casterYawDeg: 0, actors: singleEnemy }).length, 0);
  assert.equal(t2.tick({ worldSec: 0.25, progressT: 0.8, caster, casterYawDeg: 0, actors: singleEnemy }).length, 1);
});

test('P7.2 Ground Knockback (sub_9B7E0AC) & AirWall Polygon Wall-Slam (sub_9B7B29C -> state 19)', () => {
  // Exact DT_AttackCommonSetting Row 0 formulas
  assert.equal(computeGroundKnockbackDistanceCm('light', 100, 100, DEFAULT_ATTACK_COMMON_SETTING), 15 + 100 - 15);
  assert.equal(computeGroundKnockbackDistanceCm('heavy', 200, 100, DEFAULT_ATTACK_COMMON_SETTING), 260 + 400 - 60);

  const arena: readonly (readonly [number, number])[] = [
    [-500, -500],
    [500, -500],
    [500, 500],
    [-500, 500],
  ];
  assert.equal(isPointInPolygon2D(0, 0, arena), true);
  assert.equal(isPointInPolygon2D(600, 0, arena), false);

  // Head-on (0 deg <= 45 deg) into x=500 wall -> clamps at 500 - 40 = 460, triggers BeHit_Impact state 19, 0 extra wall HP damage
  const slam = simulateKnockbackAndWallSlam({
    startPos: [300, 0],
    knockbackDirXY: [1, 0],
    distanceCm: 400,
    targetCapsuleRadiusCm: 40,
    arenaPolygon: arena,
    worldSec: 2.0,
    hitWallStunAttr1135: 0,
  });
  assert.equal(slam.collidedWall, true);
  assert.equal(Math.round(slam.endPos[0]), 460);
  assert.ok(slam.wallImpactAngleDeg !== null && slam.wallImpactAngleDeg < 1e-6);
  assert.equal(slam.triggeredBeHitImpactState19, true);
  assert.equal(slam.extraWallHpDamage, 0);
  assert.equal(slam.extraWallStun, 0);

  // Grazing 60 deg (> 45 deg G_HIT_HitWallAngle) clamps trajectory but does NOT trigger BeHit_Impact state 19
  const graze = simulateKnockbackAndWallSlam({
    startPos: [450, 0],
    knockbackDirXY: [Math.cos((60 * Math.PI) / 180), Math.sin((60 * Math.PI) / 180)],
    distanceCm: 300,
    targetCapsuleRadiusCm: 40,
    arenaPolygon: arena,
    worldSec: 2.0,
  });
  assert.equal(graze.collidedWall, true);
  assert.ok(graze.wallImpactAngleDeg !== null && Math.abs(graze.wallImpactAngleDeg - 60) < 1e-5);
  assert.equal(graze.triggeredBeHitImpactState19, false);

  // WallDamageProtectionInterval = 0.5s suppresses repeat trigger at +0.3s
  const protectedHit = simulateKnockbackAndWallSlam({
    startPos: [300, 0],
    knockbackDirXY: [1, 0],
    distanceCm: 400,
    targetCapsuleRadiusCm: 40,
    arenaPolygon: arena,
    worldSec: 2.3,
    lastWallImpactWorldSec: 2.0,
  });
  assert.equal(protectedHit.blockedByProtectionCooldown, true);
  assert.equal(protectedHit.triggeredBeHitImpactState19, false);
});

// ── P7.3 Tests: Deterministic Parallel Pool & Automatic Rotation Optimizer ────

test('P7.3 Multi-Worker Parallel Monte Carlo matches runtime.ts bit-for-bit across workers', async () => {
  const sc = buildPresetScenario('m4c-cynthia-1505', PACK);
  const N = 40;
  const ref = runMonteCarloSimulation(sc, PACK, N);

  const jobs = partitionMonteCarloJobs(sc.seed, N, 2);
  assert.equal(jobs.length, 2);
  assert.equal(jobs[0]!.count + jobs[1]!.count, N);

  const pool = await CombatWorkerPool.create(2, COMBAT_DIR);
  try {
    const { summary } = await pool.runParallelMonteCarlo(sc, N);
    assert.equal(summary.iterations, ref.iterations);
    assert.equal(summary.meanDamage, ref.meanDamage);
    assert.equal(summary.medianDamage, ref.medianDamage);
    assert.equal(summary.p5Damage, ref.p5Damage);
    assert.equal(summary.p95Damage, ref.p95Damage);
    assert.equal(summary.minDamage, ref.minDamage);
    assert.equal(summary.maxDamage, ref.maxDamage);
    assert.equal(summary.meanDps, ref.meanDps);
    assert.equal(summary.p95Dps, ref.p95Dps);

    // Out-of-order merge invariance check
    const mergedOrderCheck = mergeMonteCarloChunks(
      [
        { chunkIndex: 1, startIndex: 2, damages: new Float64Array([300, 400]), dpsValues: new Float64Array([30, 40]), elapsedMs: 1 },
        { chunkIndex: 0, startIndex: 0, damages: new Float64Array([100, 200]), dpsValues: new Float64Array([10, 20]), elapsedMs: 1 },
      ],
      1,
      2,
    );
    assert.equal(mergedOrderCheck.meanDamage, 250);
    assert.equal(mergedOrderCheck.minDamage, 100);
    assert.equal(mergedOrderCheck.maxDamage, 400);
  } finally {
    await pool.destroy();
  }
});

test('P7.3 Auto-Optimizer: Cancel-Frame Compaction (F45->F22) & Single-vs-Parallel Beam Search Parity', async () => {
  // Phase 1: Padded munin-na1-na2-f22 (+23F on na2) must compact back to exact F22
  const muninBase = buildPresetScenario('munin-na1-na2-f22', PACK);
  const padded: CombatScenario = {
    ...muninBase,
    commands: muninBase.commands.map((c, idx) =>
      idx === 1 && c.anchor.type === 'relative'
        ? { ...c, anchor: { ...c.anchor, localFrame: c.anchor.localFrame + 23 } }
        : c,
    ),
  };
  const comp = compactRotationTimings(padded, PACK);
  const na2Step = comp.steps.find((s) => s.commandId === muninBase.commands[1]!.id);
  assert.ok(na2Step, 'Expected compaction step for na2');
  assert.equal(na2Step.framesSaved, 23);
  assert.deepEqual(na2Step.optimizedAnchor, { type: 'relative', afterCmdId: 'na1', localFrame: 22 });
  assert.ok(comp.optimizedFinishMs < comp.baselineFinishMs);

  // Phase 2: Beam Search single-thread vs W=2 worker pool must yield identical best line & damage
  const beamBase: CombatScenario = {
    ...muninBase,
    durationMs: 8_000,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    commands: [],
  };
  const beamOpts = {
    depth: 3,
    beamWidth: 4,
    objective: 'totalPopupDamage' as const,
    palette: ['10011011', '10011021', '10011031'].map((skillId) => ({
      characterId: '1001',
      skillId,
      candidateRelativeFrames: [22, 32],
    })),
  };

  const single = await optimizeRotationBeamSearch(beamBase, PACK, beamOpts);
  assert.equal(single.best.acceptedCommands, 3);
  assert.equal(single.best.rejectedCommands, 0);
  assert.ok(single.best.totalPopupDamage > 0);
  assert.deepEqual(
    single.best.commands.map((c) => c.skillId),
    ['10011011', '10011021', '10011031'],
  );

  const pool = await CombatWorkerPool.create(2, COMBAT_DIR);
  try {
    const parallel = await optimizeRotationBeamSearch(beamBase, PACK, beamOpts, (scs) =>
      pool.evaluateCandidateBatch(scs),
    );
    assert.equal(parallel.totalEvaluations, single.totalEvaluations);
    assert.equal(parallel.best.totalPopupDamage, single.best.totalPopupDamage);
    assert.deepEqual(parallel.best.commands, single.best.commands);
  } finally {
    await pool.destroy();
  }
});
