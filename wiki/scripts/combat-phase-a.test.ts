/**
 * Phase A (A1–A4) Comprehensive Verification Suite:
 * - A1: Reactor catalyst team uniqueness, power budget (slotCosts=[1,2,4], cap=14), enhancer prereqs & share roundtrip
 * - A2: Compiler-driven practical stage presets (stages.json, 47 stages), environment ATK%, initialFullUlt & 5 Abyss room affixes
 * - A3: Per-source Panel Provenance breakdowns (zero-alloc on MC) & Resource Ledger (incl. cast_deduct)
 * - A4: Per-character/per-action Contribution Summary, largest-remainder share conservation, CSV export & exact ER% binary-search replay proof
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DEFAULT_REACTOR_MAX_TEAM_POWER,
  DEFAULT_REACTOR_SLOT_COSTS,
  GATE_REJECTION,
  RESOURCE_POLICY,
  RNG_MODE,
  buildAutoWearEquipment,
  buildCharacterAttributeGraphWithBreakdown,
  buildPresetScenario,
  buildRotationContributionSummary,
  buildWorkerRunPayload,
  computeMemberReactorPower,
  computeMinimumUltimateEfficiency,
  computeSharePercentages,
  computeTeamReactorPower,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  formatContributionCsv,
  runMonteCarloSimulation,
  runSimulation,
  sanitizeScenarioForPublicShare,
  validateScenario,
  type CharacterCombatShard,
  type CombatScenario,
  type CombatStagesPack,
  type EnemyCombatShard,
  type LoadedCombatPack,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const PROJECT_ROOT = path.resolve(WIKI_DIR, '..');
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
const STAGES_PACK = loadJson<CombatStagesPack>(path.join(COMBAT_DIR, 'stages.json'));
const CATALOG = buildCombatSimEntityCatalog();

test('Phase A1: Reactor slotCosts [1,2,4], team power budget, team uniqueness & enhancer prerequisites', async () => {
  assert.deepEqual(PACK.core.reactor?.slotCosts, [1, 2, 4]);
  assert.equal(PACK.core.reactor?.maxTeamPower, 14);
  assert.equal(PACK.core.reactor?.worldLevelCaps?.length, 7);
  assert.equal(PACK.core.reactor?.prerequisites?.['21501026'], 21501025);
  assert.deepEqual(CATALOG.reactor.slotCosts, [1, 2, 4]);
  assert.equal(CATALOG.reactor.maxTeamPower, 14);
  assert.equal(CATALOG.reactor.prerequisites['21501026'], 21501025);

  assert.equal(computeMemberReactorPower(0, DEFAULT_REACTOR_SLOT_COSTS), 0);
  assert.equal(computeMemberReactorPower(1, DEFAULT_REACTOR_SLOT_COSTS), 1);
  assert.equal(computeMemberReactorPower(2, DEFAULT_REACTOR_SLOT_COSTS), 3);
  assert.equal(computeMemberReactorPower(3, DEFAULT_REACTOR_SLOT_COSTS), 7);
  assert.equal(
    computeTeamReactorPower(
      { '1001': [1, 2, 3], '1502': [4, 5], '1002': [6, 7] },
      ['1001', '1502', '1002'],
    ).totalPower,
    7 + 3 + 3,
  );
  assert.equal(DEFAULT_REACTOR_MAX_TEAM_POWER, 14);

  const base = buildPresetScenario('m3a-full-squad-4char', PACK);

  // 1. Duplicate catalyst across two characters -> REACTOR_DUPLICATE_CATALYST
  const dupScenario: CombatScenario = {
    ...base,
    reactor: {
      enabled: true,
      equippedByCharacter: {
        [base.roster[0]!.characterId]: [21501025],
        [base.roster[1]!.characterId]: [21501025],
      },
    },
  };
  const dupReport = validateScenario(dupScenario, PACK);
  assert.equal(dupReport.ok, true, 'Duplicate catalyst should emit warning, not fatal error');
  assert.ok(
    dupReport.issues.some((i) => i.code === 'REACTOR_DUPLICATE_CATALYST'),
    'Expected REACTOR_DUPLICATE_CATALYST warning',
  );

  // 2. Team power > 14 (3+3+1 = 7+7+1 = 15) -> REACTOR_POWER_EXCEEDED
  const ids = CATALOG.reactor.catalysts.map((c) => c.id);
  const overPowerScenario: CombatScenario = {
    ...base,
    reactor: {
      enabled: true,
      equippedByCharacter: {
        [base.roster[0]!.characterId]: [ids[0]!, ids[1]!, ids[2]!], // 7
        [base.roster[1]!.characterId]: [ids[3]!, ids[4]!, ids[5]!], // 7
        [base.roster[2]!.characterId]: [ids[6]!], // +1 = 15 > 14
      },
    },
  };
  const overReport = validateScenario(overPowerScenario, PACK);
  assert.ok(
    overReport.issues.some((i) => i.code === 'REACTOR_POWER_EXCEEDED'),
    'Expected REACTOR_POWER_EXCEEDED warning for 15 > 14',
  );
  // Unlimited cap (maxTeamPower: 0) clears the power exceeded warning
  const unlimitedReport = validateScenario(
    {
      ...overPowerScenario,
      reactor: { ...overPowerScenario.reactor!, maxTeamPower: 0 },
    },
    PACK,
  );
  assert.equal(
    unlimitedReport.issues.some((i) => i.code === 'REACTOR_POWER_EXCEEDED'),
    false,
    'maxTeamPower=0 should disable power budget warning',
  );

  // 3. Enhancer 21501026 without core 21501025 -> REACTOR_MISSING_PREREQUISITE
  const missingPrereqScenario: CombatScenario = {
    ...base,
    reactor: {
      enabled: true,
      maxTeamPower: 7,
      equippedByCharacter: {
        [base.roster[0]!.characterId]: [21501026],
      },
    },
  };
  const prereqReport = validateScenario(missingPrereqScenario, PACK);
  assert.ok(
    prereqReport.issues.some((i) => i.code === 'REACTOR_MISSING_PREREQUISITE'),
    'Expected REACTOR_MISSING_PREREQUISITE when enhancer lacks core on same character',
  );
  const withCoreReport = validateScenario(
    {
      ...missingPrereqScenario,
      reactor: {
        enabled: true,
        maxTeamPower: 7,
        equippedByCharacter: {
          [base.roster[0]!.characterId]: [21501025, 21501026],
        },
      },
    },
    PACK,
  );
  assert.equal(
    withCoreReport.issues.some((i) => i.code === 'REACTOR_MISSING_PREREQUISITE'),
    false,
    'Core + Enhancer on same character should clear REACTOR_MISSING_PREREQUISITE',
  );

  // 4. Share link roundtrip preserves reactor.maxTeamPower
  const sanitized = sanitizeScenarioForPublicShare(missingPrereqScenario);
  assert.equal(sanitized.reactor?.maxTeamPower, 7);
  const hash = await encodeScenarioToShareHash(missingPrereqScenario);
  assert.ok(hash.startsWith('#s='));
  const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.scenario.reactor?.maxTeamPower, 7);
    assert.deepEqual(decoded.scenario.reactor?.equippedByCharacter, {
      [base.roster[0]!.characterId]: [21501026],
    });
  }
});

test('Phase A2: Practical stage presets (stages.json), envTeamAtkPctBp, initialFullUlt & Abyss room affixes', async () => {
  // Optional shard hash verification & core shard byte cap
  const stageRec = PACK.manifest.optionalShards?.stages;
  assert.ok(stageRec, 'manifest.optionalShards.stages must exist');
  const rawStagesBuf = readFileSync(path.join(COMBAT_DIR, stageRec.path));
  const actualSha = createHash('sha256').update(rawStagesBuf).digest('hex');
  assert.equal(actualSha, stageRec.sha256);
  assert.ok(PACK.manifest.audit.totalShardBytes < 3_500_000);
  assert.equal(STAGES_PACK.stages.length, 47);
  assert.equal(CATALOG.stages?.length, 47);
  assert.equal(CATALOG.roomAffixes?.length, 5);

  const neutralStage = STAGES_PACK.stages.find((s) => s.id === 'hypothetical_exp_max_neutral');
  const buffStage = STAGES_PACK.stages.find((s) => s.id === 'hypothetical_exp_max_buff');
  const dualStage = STAGES_PACK.stages.find((s) => s.id === 'abyss_200601');
  assert.ok(neutralStage && buffStage && dualStage);
  assert.equal(neutralStage.level, 110);
  assert.equal(neutralStage.maxHp, 1091086);
  assert.equal(neutralStage.defense, 1300);
  assert.equal(neutralStage.maxStun, 9000);
  assert.equal(neutralStage.initialFullUlt, true);
  assert.equal(buffStage.envTeamAtkPctBp, 2000);
  assert.equal(dualStage.targetCount, 2);
  assert.equal(dualStage.roomAffixId, '61011');

  // 1. Compare neutral vs +20% ATK stage environment & verify initialFullUlt
  const muninShard = PACK.chars['1001']!;
  const muninNa1SkillId =
    muninShard.actions.find((a) => a.slug === 'munin_attack1')?.skillIds[0] ??
    muninShard.actions[0]!.skillIds[0]!;
  const neutralScenario: CombatScenario = {
    schemaVersion: '1.0.0',
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 2500,
    resourcePolicy: RESOURCE_POLICY.Strict,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
      },
    ],
    enemy: {
      enemyId: neutralStage.primaryEnemyId,
      statMode: 'dummy',
      scenarioKey: 'default',
      level: neutralStage.level,
      maxHp: neutralStage.maxHp,
      atkOverride: neutralStage.atk,
      defenseOverride: neutralStage.defense,
      elementResOverride: neutralStage.elementRes,
      resonanceResOverride: neutralStage.resonanceRes,
      abnormalThreshold: neutralStage.abnormalThreshold,
      maxStunOverride: neutralStage.maxStun,
    },
    environment: {
      stagePresetId: neutralStage.id,
      envTeamAtkPctBp: 0,
      initialFullUlt: true,
    },
    commands: [
      {
        id: 'na1',
        characterId: '1001',
        skillId: muninNa1SkillId,
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };

  const neutralRes = runSimulation(neutralScenario, PACK);
  assert.equal(neutralRes.status, 'ok');
  const expectedInitLiq = Math.min(
    muninShard.permanentLiquidMax,
    muninShard.ultimateCostLiquid ?? muninShard.permanentLiquidMax,
  );
  assert.ok(
    (neutralRes.permanentLiquidByActor?.['1001'] ?? 0) >= expectedInitLiq,
    'initialFullUlt must fill opening permanent liquid to ultimateCostLiquid',
  );
  // Check Lv.80 attacker vs DEF 1300 defZone = trunc4((10*80+200)/(10*80+200+1300)) = trunc4(1000/2300) = 0.4347
  const firstHit = neutralRes.damageLedger.find((d) => d.source === 'direct');
  assert.ok(firstHit, 'Expected at least 1 direct hit');
  assert.ok(
    Math.abs(firstHit.breakdown.defZone - 0.4347) < 1e-4,
    `Expected defZone 0.4347, got ${firstHit.breakdown.defZone}`,
  );

  // +20% ATK environment raises ATK by exactly 20% of base ATK and propagates to MC
  const buffScenario: CombatScenario = {
    ...neutralScenario,
    environment: {
      stagePresetId: buffStage.id,
      envTeamAtkPctBp: 2000,
      initialFullUlt: true,
    },
  };
  const buffRes = runSimulation(buffScenario, PACK);
  assert.equal(buffRes.status, 'ok');
  const neutralAtk = neutralRes.actorPanels['1001']!.atkRaw;
  const buffAtk = buffRes.actorPanels['1001']!.atkRaw;
  assert.ok(buffAtk > neutralAtk * 1.19, `Expected +20% ATK boost: ${neutralAtk} -> ${buffAtk}`);
  assert.ok(buffRes.metrics.totalPopupDamage > neutralRes.metrics.totalPopupDamage);

  const mcBuff = runMonteCarloSimulation(
    { ...buffScenario, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
    PACK,
    20,
  );
  const mcNeutral = runMonteCarloSimulation(
    { ...neutralScenario, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
    PACK,
    20,
  );
  assert.ok(mcBuff.meanDamage > mcNeutral.meanDamage, 'envTeamAtkPctBp must apply in MC batches too');

  // 2. Room affix 61011 (ChainSkill -> Buff 61011 +100% DMG for 20s)
  const chainSkill =
    muninShard.actions.find((a) => a.slug === 'munin_chainskill') ??
    muninShard.actions.find((a) => a.primarySkillType === 'SkillType_ChainSkill');
  assert.ok(chainSkill?.skillIds[0]);
  const room61011Scenario: CombatScenario = {
    ...neutralScenario,
    durationMs: 5500,
    roster: [
      {
        ...neutralScenario.roster[0]!,
        initialReactorEnergy: 100,
        initialTags: [1000],
      },
    ],
    environment: {
      stagePresetId: dualStage.id,
      envTeamAtkPctBp: 0,
      initialFullUlt: true,
      roomAffixId: '61011',
    },
    commands: [
      {
        id: 'chain1',
        characterId: '1001',
        skillId: chainSkill.skillIds[0]!,
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const r61011 = runSimulation(room61011Scenario, PACK);
  assert.equal(r61011.status, 'ok');
  assert.equal(r61011.commandOutcomes['chain1']?.status, 'accepted');
  assert.ok(
    r61011.buffCoverage.some((b) => b.buffId === 61011),
    'Room affix 61011 must grant buff 61011 (+100% DMG) after ChainSkill',
  );
  // Compare with same rotation without roomAffixId -> buff 61011 must boost damage by ~2x!
  const rNoAffix = runSimulation(
    {
      ...room61011Scenario,
      environment: { ...room61011Scenario.environment!, roomAffixId: undefined },
    },
    PACK,
  );
  assert.ok(
    r61011.metrics.totalPopupDamage > rNoAffix.metrics.totalPopupDamage * 1.5,
    `Buff 61011 (+100% DMG) must significantly boost ChainSkill damage (${rNoAffix.metrics.totalPopupDamage} -> ${r61011.metrics.totalPopupDamage})`,
  );

  // 3. Room affix 161013 (10003[500] timer + 30002 ConditionalAddAttribute ATK_Multi +100% when HP>80%)
  // Must stay at EXACTLY +100% ATK across multiple 500ms ticks (never infinitely stacking!)
  const r161013Early = runSimulation(
    {
      ...neutralScenario,
      durationMs: 1800,
      environment: {
        stagePresetId: 'abyss_300701',
        envTeamAtkPctBp: 0,
        initialFullUlt: true,
        roomAffixId: '161013',
      },
      commands: [
        {
          id: 'hit_early',
          characterId: '1001',
          skillId: muninNa1SkillId,
          anchor: { type: 'world', timeMs: 800 }, // after 1-2 timer ticks (0.5s, 1.0s)
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    },
    PACK,
  );
  const r161013Late = runSimulation(
    {
      ...neutralScenario,
      durationMs: 4200,
      environment: {
        stagePresetId: 'abyss_300701',
        envTeamAtkPctBp: 0,
        initialFullUlt: true,
        roomAffixId: '161013',
      },
      commands: [
        {
          id: 'hit_late',
          characterId: '1001',
          skillId: muninNa1SkillId,
          anchor: { type: 'world', timeMs: 3200 }, // after 6 timer ticks (0.5s..3.0s)
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    },
    PACK,
  );
  assert.equal(r161013Early.status, 'ok');
  assert.equal(r161013Late.status, 'ok');
  const earlyDmg = r161013Early.damageLedger.find((d) => d.commandId === 'hit_early');
  const lateDmg = r161013Late.damageLedger.find((d) => d.commandId === 'hit_late');
  assert.ok(earlyDmg && lateDmg, 'Both early and late hits must settle');
  assert.ok(
    earlyDmg.breakdown.sourceValue > neutralAtk * 1.9,
    `Room affix 161013 should grant +100% ATK after 500ms tick (base=${neutralAtk}, got=${earlyDmg.breakdown.sourceValue})`,
  );
  assert.equal(
    lateDmg.breakdown.sourceValue,
    earlyDmg.breakdown.sourceValue,
    `Room affix 161013 must remain identically +100% ATK across 6 timer ticks (early=${earlyDmg.breakdown.sourceValue}, late=${lateDmg.breakdown.sourceValue})`,
  );

  // 4. Share link roundtrip & UNKNOWN_ROOM_AFFIX warning
  const envHash = await encodeScenarioToShareHash(room61011Scenario);
  assert.ok(envHash.startsWith('#s='));
  const envDecoded = await decodeScenarioFromShareHash(envHash, PACK.manifest.packHash);
  assert.equal(envDecoded.ok, true);
  if (envDecoded.ok) {
    assert.equal(envDecoded.scenario.environment?.stagePresetId, dualStage.id);
    assert.equal(envDecoded.scenario.environment?.initialFullUlt, true);
    assert.equal(envDecoded.scenario.environment?.roomAffixId, '61011');
  }
  const badAffixReport = validateScenario(
    {
      ...neutralScenario,
      environment: { roomAffixId: '999999999' },
    },
    PACK,
  );
  assert.ok(badAffixReport.issues.some((i) => i.code === 'UNKNOWN_ROOM_AFFIX'));
});

test('Phase A3: Per-source Panel Provenance sum identity, zero-alloc MC, and Resource Ledger cast_deduct', () => {
  const shard = PACK.chars['1001']!;
  const motiveId = Number(Object.keys(PACK.core.motives)[0]);
  const motiveDef = PACK.core.motives[String(motiveId)]!;
  const eq = buildAutoWearEquipment('1001', PACK.core.equipment);

  const built = buildCharacterAttributeGraphWithBreakdown({
    baseStats: shard.baseStats,
    level: 80,
    breakLevel: 6,
    bounds: PACK.core.attributes,
    charGrowthTable: PACK.core.characterLevelGrowth,
    talentAttrNodes: shard.talentAttrNodes,
    selectedTalentNodes: (shard.talentAttrNodes ?? []).slice(0, 4).map((n) => n.nodeId),
    constellation: 2,
    constellationTiers: shard.constellationTiers,
    motive: {
      def: motiveDef,
      level: 80,
      breakLevel: Math.min(6, motiveDef.maxBreakLevel),
      refineLevel: 1,
      motiveGrowthTable: PACK.core.motiveLevelGrowth,
    },
    equipment: eq,
    coreEquipment: PACK.core.equipment,
    envTeamAtkPctBp: 2000,
  });

  const atkBd = built.breakdowns['ATK'];
  assert.ok(atkBd, 'ATK breakdown must exist');
  assert.equal(atkBd.isCoreScaled, true);
  assert.ok(atkBd.sources.some((s) => s.kind === 'char_base'));
  assert.ok(atkBd.sources.some((s) => s.kind === 'motive_base'));
  assert.ok(atkBd.sources.some((s) => s.kind === 'stage_env' && s.value === 2000));

  const sumBase = atkBd.sources
    .filter((s) => s.pool === 'base')
    .reduce((acc, s) => acc + s.value, 0);
  const sumPct = atkBd.sources
    .filter((s) => s.pool === 'pct')
    .reduce((acc, s) => acc + s.value, 0);
  const sumFlat = atkBd.sources
    .filter((s) => s.pool === 'flat')
    .reduce((acc, s) => acc + s.value, 0);

  assert.ok(Math.abs(sumBase - atkBd.baseFloat) < 1e-3, `Base sum mismatch: ${sumBase} vs ${atkBd.baseFloat}`);
  assert.equal(sumPct, atkBd.totalPctBp, 'Pct sum must equal totalPctBp');
  assert.ok(
    Math.abs(sumFlat - atkBd.totalFlatFloat) < 1e-3,
    `Flat sum mismatch: ${sumFlat} vs ${atkBd.totalFlatFloat}`,
  );

  // Verify rate stat (ATK_CriticalChance) exact sum identity
  const crBd = built.breakdowns['ATK_CriticalChance'];
  assert.ok(crBd);
  assert.equal(crBd.isCoreScaled, false);
  const sumRate = crBd.sources.reduce((acc, s) => acc + s.value, 0);
  assert.equal(sumRate, crBd.rawFixed, 'Rate source sum must equal rawFixed bp');

  // Verify trace vs traceless resourceLedger & breakdowns allocation boundary
  const ultAction = shard.actions.find(
    (a) => a.primarySkillType === 'SkillType_Ultimate' && a.ultimateCostExempt !== 'derived_finisher',
  );
  assert.ok(ultAction?.skillIds[0]);
  const sc: CombatScenario = {
    schemaVersion: '1.0.0',
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 4000,
    resourcePolicy: RESOURCE_POLICY.Strict,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
      },
    ],
    enemy: {
      enemyId: 'custom_dummy',
      statMode: 'dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    environment: { initialFullUlt: true },
    commands: [
      {
        id: 'ult1',
        characterId: '1001',
        skillId: ultAction.skillIds[0]!,
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };

  const traced = runSimulation(sc, PACK, { collectTrace: true });
  assert.equal(traced.status, 'ok');
  assert.ok(traced.actorPanels['1001']?.breakdowns?.['ATK']);
  assert.ok(
    (traced.resourceLedger ?? []).some(
      (e) => e.source === 'cast_deduct' && e.pool === 'permanent_liquid' && e.appliedAmount < 0,
    ),
    'Resource ledger must record cast_deduct entry on Ultimate cast',
  );

  const traceless = runSimulation(sc, PACK, { collectTrace: false, skipValidation: true });
  assert.equal(Object.keys(traceless.actorPanels).length, 0);
  assert.equal(traceless.resourceLedger, undefined);
});

test('Phase A4: Contribution summary conservation, CSV export & exact ER% binary-search replay proof', () => {
  // 1. Largest-remainder share allocation sums to exactly 100.0
  const shares = computeSharePercentages([1, 1, 1], 1);
  assert.equal(
    Math.round(shares.reduce((a, b) => a + b, 0) * 10) / 10,
    100.0,
  );
  assert.deepEqual(shares, [33.4, 33.3, 33.3]);

  // 2. Unit-test computeMinimumUltimateEfficiency for single vs loop fixed-point
  // Capacity 100, opening 100 (initialFullUlt), ult cost 100 at t=0, scalable raw gain 80 after ult:
  // - Single round: already passes at 100.0% ER (opening 100 pays for t=0 ult)
  // - Repeatable loop: must refill 100 from 80 raw -> needs 125.0% ER!
  const syntheticSteps = [
    { worldMs: 0, kind: 'deduct' as const, rawAmount: 100, multOrDelta: 1 },
    { worldMs: 1000, kind: 'gain_scalable' as const, rawAmount: 80, multOrDelta: 0 },
  ];
  assert.equal(computeMinimumUltimateEfficiency(100, 100, syntheticSteps, false), 100.0);
  assert.equal(computeMinimumUltimateEfficiency(100, 100, syntheticSteps, true), 125.0);
  // Zero deducts -> undefined
  assert.equal(
    computeMinimumUltimateEfficiency(0, 100, [{ worldMs: 500, kind: 'gain_scalable', rawAmount: 50, multOrDelta: 0 }], false),
    undefined,
  );
  // Zero scalable gains before impossible deduct -> null
  assert.equal(
    computeMinimumUltimateEfficiency(0, 100, [{ worldMs: 500, kind: 'deduct', rawAmount: 100, multOrDelta: 1 }], false),
    null,
  );

  // 3. Real multi-character rotation contribution & WorkerRunPayload projection
  const squadSc = buildPresetScenario('m3a-full-squad-4char', PACK);
  const squadRes = runSimulation(squadSc, PACK, { collectTrace: true });
  const contrib = buildRotationContributionSummary(squadSc, squadRes, PACK);
  assert.equal(contrib.totalPopupDamage, squadRes.metrics.totalPopupDamage);
  assert.equal(
    contrib.actors.reduce((sum, a) => sum + a.totalPopupDamage, 0),
    contrib.totalPopupDamage,
  );
  assert.equal(
    contrib.stunWindowDamage + contrib.normalWindowDamage,
    contrib.totalPopupDamage,
  );
  const dmgShareSum = Math.round(contrib.actors.reduce((sum, a) => sum + a.damageSharePct, 0) * 10) / 10;
  assert.equal(dmgShareSum, 100.0);
  const fieldShareSum = Math.round(contrib.actors.reduce((sum, a) => sum + a.fieldSharePct, 0) * 10) / 10;
  assert.equal(fieldShareSum, 100.0);

  const csv = formatContributionCsv(contrib);
  assert.ok(csv.includes('TEAM,'));
  assert.ok(csv.includes('ACTOR,'));
  assert.ok(csv.includes('ACTION,'));

  const { payload } = buildWorkerRunPayload(1, squadSc, PACK, squadRes, 1.0);
  assert.ok(payload.contribution);
  assert.equal(payload.contribution.totalPopupDamage, squadRes.metrics.totalPopupDamage);
  assert.ok(Array.isArray(payload.resourceLedger));

  // 4. End-to-End ER% Binary-Search Replay Proof:
  // Munin starts at 0 permanent liquid, fires Rapid Strafe (10014002) which generates hitLiquid,
  // then casts Ultimate at t=2600ms.
  const muninShard = PACK.chars['1001']!;
  const ultAction = muninShard.actions.find(
    (a) => a.primarySkillType === 'SkillType_Ultimate' && a.ultimateCostExempt !== 'derived_finisher',
  );
  assert.ok(ultAction?.skillIds[0]);
  const baseErScenario: CombatScenario = {
    schemaVersion: '1.0.0',
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 4500,
    resourcePolicy: RESOURCE_POLICY.Strict,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        initialPermanentLiquid: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
        panelOverrides: { Liquid_AbsorbRate: 50_000 }, // 500% ER probe run so ult succeeds
      },
    ],
    enemy: {
      enemyId: '30001',
      statMode: 'dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands: [
      {
        id: 'strafe1',
        characterId: '1001',
        skillId: '10014002',
        trigger: 'Hold',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'ult_test',
        characterId: '1001',
        skillId: ultAction.skillIds[0]!,
        anchor: { type: 'world', timeMs: 2600 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };

  const probeRes = runSimulation(baseErScenario, PACK, { collectTrace: true });
  assert.equal(probeRes.status, 'ok');
  assert.equal(probeRes.commandOutcomes['ult_test']?.status, 'accepted', '500% ER probe must accept ult');

  const probeContrib = buildRotationContributionSummary(baseErScenario, probeRes, PACK);
  const ue = probeContrib.actors[0]!.ultimateEfficiency;
  assert.equal(ue.ultCasts, 1);
  assert.ok(
    typeof ue.minimumSinglePct === 'number' && ue.minimumSinglePct > 100.0 && ue.minimumSinglePct <= 500.0,
    `Expected minimumSinglePct in (100, 500], got ${String(ue.minimumSinglePct)}`,
  );

  // Replay at EXACT solved min ER% -> MUST ACCEPT
  const exactPassSc: CombatScenario = {
    ...baseErScenario,
    roster: [
      {
        ...baseErScenario.roster[0]!,
        panelOverrides: { Liquid_AbsorbRate: Math.round(ue.minimumSinglePct! * 100) },
      },
    ],
  };
  const exactPassRes = runSimulation(exactPassSc, PACK, { collectTrace: true });
  assert.equal(
    exactPassRes.commandOutcomes['ult_test']?.status,
    'accepted',
    `Ult MUST be accepted at exact solved ER=${ue.minimumSinglePct}%`,
  );

  // Replay at (solved min ER% - 0.1%) -> MUST REJECT with GATE_ULTIMATE_LIQUID_INSUFFICIENT
  const exactFailSc: CombatScenario = {
    ...baseErScenario,
    roster: [
      {
        ...baseErScenario.roster[0]!,
        panelOverrides: { Liquid_AbsorbRate: Math.round((ue.minimumSinglePct! - 0.1) * 100) },
      },
    ],
  };
  const exactFailRes = runSimulation(exactFailSc, PACK, { collectTrace: true });
  assert.equal(
    exactFailRes.commandOutcomes['ult_test']?.status,
    'rejected',
    `Ult MUST be rejected at solved ER - 0.1% (${(ue.minimumSinglePct! - 0.1).toFixed(1)}%)`,
  );
  assert.equal(
    exactFailRes.commandOutcomes['ult_test']?.reasonCode,
    GATE_REJECTION.UltimateLiquidInsufficient,
  );
});

test('Phase A Hygiene: 12-locale UI string parity and zero forbidden internal terms', () => {
  const zhKeys = Object.keys(COMBAT_SIM_STRINGS.zh).sort();
  const forbidden = /\b(IDA|UWorld|UE5|C_[A-Za-z0-9_]+Table|0x[0-9a-fA-F]{4,}|sub_[0-9A-Fa-f]{5,})\b/;
  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    assert.deepEqual(Object.keys(dict).sort(), zhKeys, `Locale ${loc} missing or extra UI keys`);
    const flat = JSON.stringify(dict);
    assert.equal(forbidden.test(flat), false, `Locale ${loc} leaked forbidden internal term`);
  }
});
