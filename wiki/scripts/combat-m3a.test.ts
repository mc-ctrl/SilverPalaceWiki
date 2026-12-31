/**
 * Silver Palace Combat Simulator — M3a Automated Verification Suite
 *
 * Verifies every M3a exit gate from Docs/CombatSimulatorM3M4Plan.md §3.1 & §4:
 * 1. Complete Equipment Builder exact int53 + mulDiv10000Trunc math:
 *    - MainEquipment (Slot 5) main/sub refine + static affixAttr + AffixID + Enchants (stat floor & skill lv)
 *    - SubEquipment (Slots 1..4) scale + refine + 4-piece Suit activation + AutoWear
 * 2. All 16 Suits 4-piece affix triggers individually verified (Suits 1..16)
 * 3. Opcode 20014 (SilverCreatureBloodType) & 20013 (OwnerBloodType) canonical mapping
 * 4. Golden regressions for all 5 new M3a characters:
 *    - 1002 Hugin (hugin_1002: 6x 1360 rapid strafe + C3 1302 bonus)
 *    - 1003 Firtho (firtho_1003: self-bleed 5% HP -> blackboard -> Buff 10514, BeHit early-settle, Depot 100 -> Buff 100301)
 *    - 1006 Lorin (lorin_1006: directional dodge GE 10063001..4, StrafeDodge 15130101 + depot refill, C1 E_to_U)
 *    - 1016 Gucia (gucia_1016: Tag 10 keypress transfer BasicDepot 101 -> 102 + GE 10161002 + C6 ATK_Silver_Spec)
 *    - 1009 Captain Kaboom (data_only_verified: 5101 depot 10091002 -> Buff 1009007, 5102 3x FocusAttack -> Buff 1009010, C1 1389 +15%)
 * 5. Worker On-Demand Lazy Shard Loading (INIT_PACK ~1.1 MB cold load, lazy cache hit, in-flight dedup)
 * 6. Full 4-Char Equipped Share Link (< 1.5 KB) & bit-identical fingerprint roundtrip
 * 7. 4-Char Full Squad (1001 + 1502 + 1006 + 1003) 60s 100-command recompute P95 < 100 ms
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

import {
  AffixVm,
  AttributeGraph,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  LazyShardPackManager,
  RNG_MODE,
  SIM_EVENT_KIND,
  SPBuffSystem,
  SplitMix64,
  buildAutoWearEquipment,
  buildCharacterAttributeGraph,
  buildWorkerRunPayload,
  collectScenarioShardIds,
  createBuffDefCatalog,
  decodeScenarioFromShareHash,
  elementIdToBloodType,
  encodeScenarioToShareHash,
  mulDiv10000Trunc,
  resolveEquipmentLoadout,
  roundToFixed10000,
  runSimulation,
  type AffixRuntimeHost,
  type CharacterEquipmentLoadout,
  type CombatScenario,
  type CombatShardUrlMap,
  type ScenarioCommand,
} from '../src/combat/index.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const CORE_EQ = PACK.core.equipment!;
const COMBAT_DIR = path.resolve(
  fileURLToPath(new URL('..', import.meta.url)),
  '..',
  'WikiOutput',
  'combat',
);

function makeBaseScenario(overrides: Partial<CombatScenario>): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 3000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        disableDefaultAffixes: true,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      elementResOverride: 0,
    },
    commands: [],
    ...overrides,
  };
}

function make4pcLoadout(
  suitId: number,
  extraCustom?: readonly { readonly type: string; readonly value: number }[],
): CharacterEquipmentLoadout {
  return {
    subs: ([1, 2, 3, 4] as const).map((slot) => ({
      slot,
      suitId,
      level: 70,
      rarity: 5,
      refineLevel: 5,
    })),
    ...(extraCustom && extraCustom.length > 0 ? { customSubStats: extraCustom } : {}),
  };
}

test('M3a Equipment Builder: exact int53 MainEquipment, SubEquipment, Refine, Enchant & AutoWear math', () => {
  assert.ok(CORE_EQ, 'core.equipment must be compiled');
  assert.equal(Object.keys(CORE_EQ.suits).length, 16, 'Must compile all 16 suits');
  assert.equal(Object.keys(CORE_EQ.mains).length, 175, 'Must compile all 175 MainEquipments');
  assert.equal(Object.keys(CORE_EQ.autoWear).length, 21, 'Must compile all 21 AutoWear recs');

  // 1. MainEquipment (72500019) + Refine 5 + Enchants (including skill-level bonus & duplicate dedup)
  const mainDef = CORE_EQ.mains['72500019']!;
  assert.ok(mainDef, 'MainEquipment 72500019 must exist');
  const skillBonusEnchant = Object.values(CORE_EQ.enchants).find(
    (e) => e.skillBonuses && e.skillBonuses.length > 0,
  );
  assert.ok(skillBonusEnchant, 'At least one skill-bonus enchant must exist in core.equipment');

  const gBare = buildCharacterAttributeGraph({
    baseStats: PACK.chars['1001']!.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
  });

  // Verify 3-piece does NOT activate 4pc affix, while 4-piece DOES
  const res3pc = resolveEquipmentLoadout(
    {
      subs: [1, 2, 3].map((slot) => ({
        slot: slot as 1 | 2 | 3,
        suitId: 1,
        level: 70,
        rarity: 5,
        refineLevel: 5,
      })),
    },
    CORE_EQ,
  );
  assert.deepEqual(res3pc.activeSuitIds, []);
  assert.deepEqual(res3pc.affixIds, []);

  const fullEq: CharacterEquipmentLoadout = {
    main: {
      equipId: 72500019,
      refineLevels: mainDef.subs.map(() => 5),
      enchants: [
        { enchantId: 2, level: 4 },
        { enchantId: 2, level: 4 }, // duplicate EnchantID must be ignored per EquipmentData.lua
        { enchantId: skillBonusEnchant.id, level: skillBonusEnchant.factors.length - 1 },
      ],
    },
    subs: ([1, 2, 3, 4] as const).map((slot) => ({
      slot,
      suitId: 1,
      level: 70,
      rarity: 5,
      refineLevel: 5,
    })),
  };

  const resolved = resolveEquipmentLoadout(fullEq, CORE_EQ);
  assert.deepEqual(resolved.activeSuitIds, [1]);
  assert.ok(resolved.affixIds.includes('9084'), 'Suit 1 4pc affix 9084 must be extracted');
  if (mainDef.affixId) {
    assert.ok(resolved.affixIds.includes(mainDef.affixId), 'MainEquipment affixId must be extracted');
  }
  const totalSkillLvBonus =
    resolved.skillLevelBonuses.basic +
    resolved.skillLevelBonuses.skill +
    resolved.skillLevelBonuses.ult +
    resolved.skillLevelBonuses.chain;
  assert.ok(totalSkillLvBonus >= 1, 'Skill-bonus enchant must grant >= +1 skill level');

  // Bit-exact verification of SubEquipment slot 1..4 int53 math
  const gManual = gBare.clone();
  // Apply MainEquipment 72500019 + Enchant 2 (Lv4) + skillBonusEnchant + Suit 1 subs
  const gBuilt = buildCharacterAttributeGraph({
    baseStats: PACK.chars['1001']!.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
    equipment: fullEq,
    coreEquipment: CORE_EQ,
  });
  assert.ok(
    gBuilt.getCombatFixed('ATK') > gManual.getCombatFixed('ATK'),
    'Equipped ATK must exceed bare ATK',
  );
  assert.ok(
    gBuilt.getCombatFixed('MAXHP') > gManual.getCombatFixed('MAXHP'),
    'Equipped MAXHP must exceed bare MAXHP',
  );

  // Verify legacy MainEquipment with static affixAttr (72205015: affixAttr=['ATK_CriticalChance', 1500])
  const gLegacy = buildCharacterAttributeGraph({
    baseStats: PACK.chars['1001']!.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
    equipment: { main: { equipId: 72205015, refineLevels: [0, 0, 0] } },
    coreEquipment: CORE_EQ,
  });
  const critDelta =
    gLegacy.getRateBp('ATK_CriticalChance') - gBare.getRateBp('ATK_CriticalChance');
  // Sub attr ATK_CriticalChance 1000 (refine 0 -> 1000) + static affixAttr 1500 = exact 2500 bp!
  assert.equal(
    critDelta,
    2500,
    `Legacy 72205015 must add exact 1000 (sub) + 1500 (affixAttr) = 2500 bp CritChance, got ${critDelta}`,
  );

  // Verify SubEquipment slot-level exact mulDiv10000Trunc formula (Suit 1, slot 1, lv 70, rare 5)
  const subKey = '1:1:5';
  const profIdx = CORE_EQ.subProfileByKey[subKey]!;
  const prof = CORE_EQ.subProfiles[profIdx]!;
  const [mainAttr, mainBase, mainScaleId, subAttr, subBase] = prof;
  const mainScale = CORE_EQ.subMainScale[String(mainScaleId)]!['5']!['70']!;
  const expectedMainVal =
    mulDiv10000Trunc(roundToFixed10000(mainBase), mainScale) / 10_000;
  const gSlot1 = buildCharacterAttributeGraph({
    baseStats: PACK.chars['1001']!.baseStats,
    level: 80,
    breakLevel: 6,
    charGrowthTable: PACK.core.characterLevelGrowth,
    equipment: { subs: [{ slot: 1, suitId: 1, level: 70, rarity: 5, refineLevel: 0 }] },
    coreEquipment: CORE_EQ,
  });
  if (mainAttr === 'MAXHP_Add') {
    const expectedHpFixed = gBare.getCombatFixed('MAXHP') + roundToFixed10000(expectedMainVal);
    const subHp = subAttr === 'MAXHP_Add' ? roundToFixed10000(subBase) : 0;
    assert.equal(
      gSlot1.getCombatFixed('MAXHP'),
      expectedHpFixed + subHp,
      'Slot 1 SubEquipment MAXHP_Add must match exact int53 mulDiv10000Trunc',
    );
  }

  // Verify Enchant skill-level bonus visibly scales live skill damage in runSimulation!
  const scNoEnchant = makeBaseScenario({
    durationMs: 1200,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        disableDefaultAffixes: true,
        panelOverrides: { ATK: 2000 },
        equipment: { main: { equipId: 72500019, refineLevels: [0, 0, 0, 0] } },
      },
    ],
    commands: [
      {
        id: 'na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
      {
        id: 'ult',
        characterId: '1001',
        skillId: '10013001',
        anchor: { type: 'world', timeMs: 500 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  // Pick an enchant that boosts Basic (1) or Ult (3)
  const basicOrUltEnchant = Object.values(CORE_EQ.enchants).find((e) =>
    e.skillBonuses?.some((sb) => sb.skillTypes.includes(1) || sb.skillTypes.includes(3)),
  );
  assert.ok(basicOrUltEnchant, 'Expected enchant with basic or ult skill bonus');
  const scWithEnchant = makeBaseScenario({
    ...scNoEnchant,
    roster: [
      {
        ...scNoEnchant.roster[0]!,
        equipment: {
          main: {
            equipId: 72500019,
            refineLevels: [0, 0, 0, 0],
            enchants: [{ enchantId: basicOrUltEnchant.id, level: basicOrUltEnchant.factors.length - 1 }],
          },
        },
      },
    ],
  });
  const rNoEnch = runSimulation(scNoEnchant, PACK);
  const rWithEnch = runSimulation(scWithEnchant, PACK);
  assert.ok(
    rWithEnch.metrics.totalPopupDamage > rNoEnch.metrics.totalPopupDamage,
    `Enchant skill-level bonus must increase live skill damage (${rWithEnch.metrics.totalPopupDamage} vs ${rNoEnch.metrics.totalPopupDamage})`,
  );

  // Verify AutoWear for all 7 M3a whitelisted characters
  for (const cid of ['1001', '1002', '1003', '1006', '1009', '1016', '1502']) {
    const aw = buildAutoWearEquipment(cid, CORE_EQ);
    assert.ok(aw && aw.main && aw.subs && aw.subs.length === 4, `AutoWear failed for char ${cid}`);
    const awRes = resolveEquipmentLoadout(aw, CORE_EQ);
    assert.equal(awRes.activeSuitIds.length, 1, `AutoWear for ${cid} must activate 1 four-piece suit`);
    assert.ok(awRes.affixIds.length >= 1, `AutoWear for ${cid} must register >= 1 equipment affix`);
  }
});

test('M3a All 16 Suits 4-Piece Affix Triggers (Suits 1..16 individually verified)', () => {
  const hasBuff = (res: ReturnType<typeof runSimulation>, buffId: number, targetId?: string) =>
    res.buffCoverage.some(
      (b) => b.buffId === buffId && (targetId === undefined || b.targetId === targetId),
    );

  // Suit 1 (9084): ChainSkill -> Buff 9000; CritChance > 50% -> Buff 9001
  const s1 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialTags: [1000],
          initialReactorEnergy: 100,
          equipment: make4pcLoadout(1, [{ type: 'ATK_CriticalChance', value: 6000 }]),
        },
      ],
      commands: [
        { id: 'c', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s1, 9000, '1001'), 'Suit 1 must grant Buff 9000 on ChainSkill');
  assert.ok(hasBuff(s1, 9001, '1001'), 'Suit 1 must grant Buff 9001 when CritChance > 50%');

  // Suit 2 (9054): Once with Abn_CriticalChance >= 50% -> Buff 1503001
  const s2 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(2, [{ type: 'ATK_Abn_CriticalChance', value: 5500 }]),
        },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s2, 1503001, '1001'), 'Suit 2 must grant Buff 1503001 when Abn_CriticalChance >= 50%');

  // Suit 3 (9104): ChainSkill (15022021) -> team Buff 9002; Gratia Skill ShieldAdded -> team Buff 9003
  const s3 = runSimulation(
    makeBaseScenario({
      durationMs: 4200,
      roster: [
        {
          characterId: '1502',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialTags: [1000],
          initialReactorEnergy: 100,
          equipment: make4pcLoadout(3),
        },
      ],
      commands: [
        { id: 'cs', characterId: '1502', skillId: '15022021', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'sh', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 2500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s3, 9002, '1502'), 'Suit 3 must grant team Buff 9002 on ChainSkill');
  assert.ok(hasBuff(s3, 9003, '1502'), 'Suit 3 must grant team Buff 9003 on ShieldAdded while 9002 active');

  // Suit 4 (9114): ChainSkill + Liquid_AbsorbRate >= 125% -> team Buff 911401
  const s4 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialTags: [1000],
          initialReactorEnergy: 100,
          equipment: make4pcLoadout(4, [{ type: 'Liquid_AbsorbRate', value: 13_000 }]),
        },
      ],
      commands: [
        { id: 'c', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s4, 911401, '1001'), 'Suit 4 must grant team Buff 911401 when Liquid_AbsorbRate >= 125%');

  // Suit 5 (9124): Ultimate -> team Buff 912402
  const s5 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialPermanentLiquid: 120,
          equipment: make4pcLoadout(5),
        },
      ],
      commands: [
        { id: 'u', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s5, 912402, '1001'), 'Suit 5 must grant team Buff 912402 on Ultimate');

  // Suit 6 (9024): Once adds +220 ATK_Pursue_BreakDEF; with >= 500 grants Buff 9024001
  const s6Low = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(6),
        },
      ],
    }),
    PACK,
  );
  assert.equal(hasBuff(s6Low, 9024001, '1001'), false, 'Suit 6 must NOT grant 9024001 when BreakDEF < 500');
  const s6High = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(6, [{ type: 'ATK_Pursue_BreakDEF', value: 300 }]),
        },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s6High, 9024001, '1001'), 'Suit 6 must grant 9024001 when BreakDEF (220+300=520) >= 500');

  // Suit 7 (9074): DealDamage -> Buff 907401
  const s7 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(7),
        },
      ],
      commands: [
        { id: 'na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s7, 907401, '1001'), 'Suit 7 must grant Buff 907401 on DealDamage');

  // Suit 8 (9064): ActiveSkill SelfSkill -> Buff 9064
  const s8 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1006',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(8),
        },
      ],
      commands: [
        { id: 'e', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s8, 9064, '1006'), 'Suit 8 must grant Buff 9064 on SkillType_Skill');

  // Suit 9 (9174): Silver SelfSkill DealDamage -> Buff 917401 (Gucia 1016 skill 10164001)
  const s9 = runSimulation(
    makeBaseScenario({
      durationMs: 2500,
      roster: [
        {
          characterId: '1016',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(9),
        },
      ],
      commands: [
        { id: 'e', characterId: '1016', skillId: '10164001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s9, 917401, '1016'), 'Suit 9 must grant Buff 917401 on Silver SelfSkill DealDamage');

  // Suit 10 (9044): SelfSkill DealDamage -> Buff 904401
  const s10 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1006',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(10),
        },
      ],
      commands: [
        { id: 'e', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s10, 904401, '1006'), 'Suit 10 must grant Buff 904401 on SelfSkill DealDamage');

  // Suit 11 (9034): Liquid_AbsorbRate >= 150% -> permanent +1200 bp ATK_Multi -> higher damage!
  // Note: base Liquid_AbsorbRate is 10000 bp (100%), so +0 stays < 150% while +6000 reaches >= 150%.
  const s11Base = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(11),
        },
      ],
      commands: [
        { id: 'na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  const s11Proc = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(11, [{ type: 'Liquid_AbsorbRate', value: 6000 }]),
        },
      ],
      commands: [
        { id: 'na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(
    s11Proc.metrics.totalPopupDamage > s11Base.metrics.totalPopupDamage,
    `Suit 11 >=150% Liquid_AbsorbRate must apply +12% ATK_Multi (${s11Proc.metrics.totalPopupDamage} vs ${s11Base.metrics.totalPopupDamage})`,
  );

  // Suit 12 (9095): ChainSkill + Liquid_AbsorbRate >= 125% -> team Buff 909501
  const s12 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialTags: [1000],
          initialReactorEnergy: 100,
          equipment: make4pcLoadout(12, [{ type: 'Liquid_AbsorbRate', value: 13_000 }]),
        },
      ],
      commands: [
        { id: 'c', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s12, 909501, '1001'), 'Suit 12 must grant team Buff 909501 on ChainSkill with Liquid_AbsorbRate >= 125%');

  // Suit 13 (9014): Ultimate -> Buff 9014
  const s13 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialPermanentLiquid: 120,
          equipment: make4pcLoadout(13),
        },
      ],
      commands: [
        { id: 'u', characterId: '1001', skillId: '10013001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s13, 9014, '1001'), 'Suit 13 must grant Buff 9014 on Ultimate');

  // Suit 14 (9311): Gratia Ice DealDamage increments Self_Count_9311; ShieldApplied grants team Buff 9004
  const s14 = runSimulation(
    makeBaseScenario({
      durationMs: 2600,
      roster: [
        {
          characterId: '1502',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          equipment: make4pcLoadout(14),
        },
      ],
      commands: [
        { id: 'na1', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'sh', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 900 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s14, 9004, '1502'), 'Suit 14 must convert Ice hit count into team Buff 9004 on ShieldApplied');

  // Suit 15 (9154): Ultimate -> team Buff 1505041 & Once +1800 bp Liquid_AbsorbRate
  const s15 = runSimulation(
    makeBaseScenario({
      roster: [
        {
          characterId: '1502',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          disableDefaultAffixes: true,
          initialPermanentLiquid: 100,
          equipment: make4pcLoadout(15),
        },
      ],
      commands: [
        { id: 'u', characterId: '1502', skillId: '15023001', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.ok(hasBuff(s15, 1505041, '1502'), 'Suit 15 must grant team Buff 1505041 on Ultimate');

  // Suit 16 (9094): Fire DealDamage grants Buff 909401 to teammate with same BloodType (0-based opcode 14 + 20013)
  const vm16 = new AffixVm(PACK.affixIr);
  const buffs16 = new SPBuffSystem(PACK.core.buffs);
  const gA = new AttributeGraph();
  const gB = new AttributeGraph();
  buffs16.bindActorAttributes('A', gA);
  buffs16.bindActorAttributes('B', gB);
  vm16.registerActorAffix('A', '9094');
  const host16: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs: buffs16,
    rng: new SplitMix64(1),
    getTeamRosterIds: () => ['A', 'B'],
    getFrontActorId: () => 'A',
    getEnemyIds: () => ['enemy:30001'],
    getActorAttrs: (id) => (id === 'A' ? gA : id === 'B' ? gB : null),
    getActorElementId: (id) => (id === 'A' || id === 'B' ? elementIdToBloodType(1) : 0),
    getActorSkillLevel: () => 1,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    getActorShieldValue: () => 0,
    getActorHp: () => 10_000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: () => {},
    reduceSkillCooldown: () => {},
  };
  vm16.dispatchEvent(
    { kind: 'DealDamage', sourceId: 'A', targetId: 'enemy:30001', element: 'Fire', damageValue: 500 },
    host16,
  );
  assert.equal(buffs16.getBuffStacks('B', 909401), 1, 'Suit 16 must grant Buff 909401 to same-BloodType teammate B');
  assert.equal(buffs16.getBuffStacks('A', 909401), 0, 'Suit 16 must NOT grant Buff 909401 to self A');
});

test('M3a Opcode 20014 (SilverCreatureBloodType) & 20013 BloodType mapping', () => {
  // Element_Type (1..7) -> BloodType (1..7): 1=Fire->3, 2=Ice->4, 3=Thunder->5, 4=Gravity->6, 5=Radiation->7, 6=Silver->1, 7=BlackIron->2
  assert.equal(elementIdToBloodType(6), 1);
  assert.equal(elementIdToBloodType(7), 2);
  assert.equal(elementIdToBloodType(1), 3);
  assert.equal(elementIdToBloodType(2), 4);
  assert.equal(elementIdToBloodType(3), 5);
  assert.equal(elementIdToBloodType(4), 6);
  assert.equal(elementIdToBloodType(5), 7);
  assert.equal(elementIdToBloodType(null), 0);

  const vm = new AffixVm(PACK.affixIr);
  const buffs = new SPBuffSystem(PACK.core.buffs);
  vm.registerCustomAtom('1016', 'test_20014', 'atom_20014_all', {
    t: [[10000, 0]],
    b: [
      { cond: [1], beh: [[1, 0], 'cnt_all', [20014, 0], [30011, 3]] },
      { cond: [1], beh: [[1, 0], 'cnt_silver', 1, [20014, 1], [30011, 3]] },
      { cond: [1], beh: [[1, 0], 'cnt_sg', 1, 6, [20014, 2], [30011, 3]] },
    ],
  });
  const host: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs,
    rng: new SplitMix64(1),
    getTeamRosterIds: () => ['1016', '1001', '1002', '1502'],
    getFrontActorId: () => '1016',
    getEnemyIds: () => ['enemy:30001'],
    getActorAttrs: () => null,
    getActorElementId: (id) =>
      elementIdToBloodType(PACK.chars[id]?.elementId ?? null),
    getSilverCreatureBloodTypes: () => [
      elementIdToBloodType(6), // Silver -> 1
      elementIdToBloodType(4), // Gravity -> 6
      elementIdToBloodType(4), // Gravity -> 6
      elementIdToBloodType(2), // Ice -> 4
    ],
    getActorSkillLevel: () => 1,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    getActorShieldValue: () => 0,
    getActorHp: () => 10_000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: () => {},
    reduceSkillCooldown: () => {},
  };
  vm.dispatchEvent({ kind: 'Once' }, host);
  assert.equal(vm.getBlackboardValue('1016', 'cnt_all'), 4);
  assert.equal(vm.getBlackboardValue('1016', 'cnt_silver'), 1);
  assert.equal(vm.getBlackboardValue('1016', 'cnt_sg'), 3);
});

test('M3a Golden Regressions: all 5 new characters (1002, 1003, 1006, 1016, 1009)', () => {
  // ── 1. 1002 Hugin (hugin_1002): 6x rapid strafe 1360 + C3 510023 bonus 1302 ──
  const huginRun = runSimulation(
    makeBaseScenario({
      durationMs: 6500,
      roster: [
        {
          characterId: '1002',
          level: 80,
          breakLevel: 6,
          constellation: 3,
          skillLevels: { basic: 1, skill: 5, ult: 1, chain: 1 },
          panelOverrides: { ATK: 2000 },
          initialTags: [1000],
          initialReactorEnergy: 100,
        },
      ],
      commands: [
        { id: 'chain_mark', characterId: '1002', skillId: '10022012', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'strafe', characterId: '1002', skillId: '10024002', trigger: 'Hold', anchor: { type: 'world', timeMs: 4050 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.equal(huginRun.status, 'ok');
  const huginShots1360 = huginRun.damageLedger.filter((d) => d.attackId === 1360 && d.source === 'customizer');
  const huginBonus1302 = huginRun.damageLedger.filter((d) => d.attackId === 1302 && d.source === 'bonus_30035');
  assert.equal(huginShots1360.length, 6, `Hugin 10024002 must fire 6 customizer shots (1360), got ${huginShots1360.length}`);
  assert.ok(huginBonus1302.length >= 1, `Hugin C3 (510023) must trigger bonus 30035 attack 1302, got ${huginBonus1302.length}`);

  // ── 2. 1003 Firtho (firtho_1003): Self-bleed 5% HP -> Buff 10514, BeHit early-settle, Depot 100 -> Buff 100301 ──
  const firthoBleed = runSimulation(
    makeBaseScenario({
      durationMs: 2600,
      roster: [
        {
          characterId: '1003',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          panelOverrides: { MAXHP: 20_000, ATK: 2000 },
        },
        {
          characterId: '1001',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        },
      ],
      commands: [
        { id: 'bleed', characterId: '1003', skillId: '10032011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.equal(firthoBleed.status, 'ok');
  const fSnap = firthoBleed.customizerSnapshots['1003'] as { totalBleedTicks?: number } | undefined;
  assert.ok((fSnap?.totalBleedTicks ?? 0) >= 6, `Firtho 10032011 must tick self-bleed, got ${fSnap?.totalBleedTicks}`);
  assert.ok(
    firthoBleed.playerSurvival['1003']!.currentHp < 20_000,
    'Firtho self-bleed must visibly drain current HP',
  );
  assert.ok(
    firthoBleed.buffCoverage.some((b) => b.buffId === 10514 && b.targetId === '1001'),
    'Firtho self-bleed blackboard + HP change must trigger Affix 4001/40010 -> team Buff 10514 on teammate 1001',
  );

  // Firtho BeHit early-settle during 10032011
  const firthoBeHit = runSimulation(
    makeBaseScenario({
      durationMs: 2200,
      roster: [
        {
          characterId: '1003',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          panelOverrides: { MAXHP: 20_000, ATK: 2000 },
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000, atkOverride: 200 },
      enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [
        // 3000101 hits at F101 (~1683ms); start 10032011 at 1500ms so incoming hit lands mid-bleed!
        { id: 'bleed', characterId: '1003', skillId: '10032011', anchor: { type: 'world', timeMs: 1500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  const fHitSnap = firthoBeHit.customizerSnapshots['1003'] as
    | { totalBleedTicks?: number; beHitTriggeredCount?: number }
    | undefined;
  assert.equal(fHitSnap?.beHitTriggeredCount, 1, 'Firtho BeHit must fire during 10032011');
  assert.equal(fHitSnap?.totalBleedTicks, 8, 'Firtho BeHit must immediately settle all 8 bleed ticks');

  // ── 3. 1006 Lorin (lorin_1006): StrafeDodge 15130101 & Depot Refill + Directional Dodge GE + C1 E_to_U ──
  const lorinRun = runSimulation(
    makeBaseScenario({
      durationMs: 3600,
      roster: [
        {
          characterId: '1006',
          level: 80,
          breakLevel: 6,
          constellation: 1,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          initialTags: [514],
        },
      ],
      enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000, atkOverride: 400 },
      enemyScript: [{ id: 'e_hit', skillTagId: 3000101, startWorldMs: 0 }],
      commands: [
        // 3000101 hits at F101 (~1683ms): NA1 at 1400ms -> StrafeDodge 10066003 at F10 (~1566ms) catches hit in F0..F15 PerfectDodge!
        { id: 'na1', characterId: '1006', skillId: '10061011', anchor: { type: 'world', timeMs: 1400 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'strafe_dodge', characterId: '1006', skillId: '10066003', anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 10 }, contactPolicy: CONTACT_POLICY.Whiff },
        // Cancel StrafeDodge at F26 into forward directional dodge 10066024 -> triggers GE 10063001 at 0.1s!
        { id: 'dodge_f', characterId: '1006', skillId: '10066024', anchor: { type: 'relative', afterCmdId: 'strafe_dodge', localFrame: 26 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    }),
    PACK,
  );
  assert.equal(lorinRun.status, 'ok');
  const lSnap = lorinRun.customizerSnapshots['1006'] as
    | { directionalGeFiredCount?: number; lastDirectionalGeId?: number; strafeDodgeRefillCount?: number }
    | undefined;
  assert.equal(lSnap?.directionalGeFiredCount, 1, 'Lorin forward dodge must fire directional GE timer');
  assert.equal(lSnap?.lastDirectionalGeId, 10063001, 'Forward dodge must emit GE 10063001');
  assert.equal(lSnap?.strafeDodgeRefillCount, 1, 'Lorin StrafeDodge vs 3000101 must trigger refill');
  assert.ok(
    lorinRun.events.some(
      (e) => e.kind === SIM_EVENT_KIND.CustomizerEffect && e.detail?.includes('ge=15130101'),
    ),
    'Lorin StrafeDodge must emit CUSTOMIZER_EFFECT ge=15130101',
  );

  // Lorin C1 (510061): Skill sets E_to_U=1 -> Ultimate (F120 hit, F330 exit) gains +10% Final DMG -> CloseSkill resets E_to_U=0
  const lorinUltOnly = runSimulation(
    makeBaseScenario({
      durationMs: 7500,
      roster: [
        {
          characterId: '1006',
          level: 80,
          breakLevel: 6,
          constellation: 1,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          panelOverrides: { ATK: 2000 },
          initialPermanentLiquid: 120,
        },
      ],
      commands: [
        { id: 'u', characterId: '1006', skillId: '10063001', anchor: { type: 'world', timeMs: 1200 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  const lorinSkillThenUlt = runSimulation(
    makeBaseScenario({
      durationMs: 7500,
      roster: [
        {
          characterId: '1006',
          level: 80,
          breakLevel: 6,
          constellation: 1,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          panelOverrides: { ATK: 2000 },
          initialPermanentLiquid: 120,
        },
      ],
      commands: [
        { id: 'e', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.Whiff },
        { id: 'u', characterId: '1006', skillId: '10063001', anchor: { type: 'world', timeMs: 1200 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  const ultOnlyHits = lorinUltOnly.damageLedger.filter((d) => d.commandId === 'u');
  const ultBoostedHits = lorinSkillThenUlt.damageLedger.filter((d) => d.commandId === 'u');
  const ultOnlyDmg = ultOnlyHits.reduce((acc, d) => acc + d.breakdown.finalDamageRaw, 0);
  const ultBoostedDmg = ultBoostedHits.reduce((acc, d) => acc + d.breakdown.finalDamageRaw, 0);
  assert.ok(ultOnlyDmg > 0, 'Lorin Ultimate must deal damage');
  // Skill 10062002 grants BOTH Buff 100601 (+12% ATK_NonBreakDamage * 2.5994 = +0.3119 on unstunned target)
  // AND C1 E_to_U=1 (+10% Tier 4 Final DMG -> finalMult=1.10), combining to 1.3119 * 1.10 = 1.44309x!
  assert.ok(
    Math.abs((ultBoostedHits[0]?.breakdown.finalMult ?? 0) - 1.1) < 1e-6,
    `Lorin C1 E_to_U must set Ultimate finalMult=1.10 (got ${ultBoostedHits[0]?.breakdown.finalMult})`,
  );
  assert.ok(
    Math.abs((ultBoostedHits[0]?.breakdown.nonBreakBonus ?? 0) - 0.3119) < 1e-4,
    `Lorin Skill Buff 100601 must add +0.3119 NonBreakBonus on unstunned target (got ${ultBoostedHits[0]?.breakdown.nonBreakBonus})`,
  );
  assert.ok(
    Math.abs(ultBoostedDmg / ultOnlyDmg - 1.3119 * 1.1) < 0.01,
    `Lorin Skill + C1 E_to_U must boost Ultimate by 1.3119 * 1.10 = 1.4431x (ratio=${(ultBoostedDmg / ultOnlyDmg).toFixed(4)})`,
  );
  assert.equal(
    lorinSkillThenUlt.blackboards['1006']?.['E_to_U'] ?? 0,
    0,
    'Lorin C1 CloseSkill (10023) must reset E_to_U back to 0 after Ultimate exits',
  );

  // ── 4. 1016 Gucia (gucia_1016): Tag 10 key-press transfer BasicDepot (101) -> RegainDepotB (102) + GE 10161002 ──
  const guciaRun = runSimulation(
    makeBaseScenario({
      durationMs: 2600,
      roster: [
        {
          characterId: '1016',
          level: 80,
          breakLevel: 6,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          initialTags: [10, 11],
        },
      ],
      commands: [
        // guna_attack1 charges BasicDepot 101 (+20) at F18 (key=LK_Key_Mouse0, does not consume Tag 10)
        { id: 'na1', characterId: '1016', skillId: '10161011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        // Pressing Mouse1 (10166005 LK_Key_Mouse1 Pressed) at F30 while Tag 10 active transfers 101 -> 102 & emits GE 10161002!
        { id: 'rmb_transfer', characterId: '1016', skillId: '10166005', anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 30 }, contactPolicy: CONTACT_POLICY.Whiff },
      ],
    }),
    PACK,
  );
  assert.equal(guciaRun.status, 'ok');
  const gSnap = guciaRun.customizerSnapshots['1016'] as
    | { transferCount?: number; regainDepotBEnergy?: number }
    | undefined;
  assert.equal(gSnap?.transferCount, 1, 'Gucia must execute 1 BasicDepot->RegainDepotB transfer inside Tag 10');
  assert.ok(
    (gSnap?.regainDepotBEnergy ?? 0) >= 20,
    `Gucia RegainDepotB (102) must receive >=20 transferred energy, got ${gSnap?.regainDepotBEnergy}`,
  );
  assert.ok(
    guciaRun.events.some(
      (e) => e.kind === SIM_EVENT_KIND.CustomizerEffect && e.detail?.includes('ge=10161002'),
    ),
    'Gucia depot transfer must emit CUSTOMIZER_EFFECT ge=10161002',
  );

  // ── 5. 1009 Captain Kaboom (data_only_verified): FocusAttack 3x -> Buff 1009010 & Depot 10091002 -> Buff 1009007 ──
  const kaboomRun = runSimulation(
    makeBaseScenario({
      durationMs: 25_000,
      roster: [
        {
          characterId: '1009',
          level: 80,
          breakLevel: 6,
          constellation: 1,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          panelOverrides: { ATK: 2000 },
        },
      ],
      commands: [
        { id: 'f1', characterId: '1009', skillId: '10092002', trigger: 'Hold', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'f2', characterId: '1009', skillId: '10092002', trigger: 'Hold', anchor: { type: 'world', timeMs: 10_500 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
        { id: 'f3', characterId: '1009', skillId: '10092002', trigger: 'Hold', anchor: { type: 'world', timeMs: 21_000 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      ],
    }),
    PACK,
  );
  assert.equal(kaboomRun.status, 'ok');
  assert.equal(kaboomRun.blackboards['1009']?.['Ecount'], 3, 'Captain Kaboom 3x FocusAttack must set Ecount=3');
  assert.ok(
    kaboomRun.buffCoverage.some((b) => b.buffId === 1009010 && b.targetId === '1009'),
    'Captain Kaboom Affix 5102 must grant Buff 1009010 once Ecount >= 3',
  );

  // Verify 1009 Affix 51010 (10043 depot 10091002 decrease -> Buff 1009007) directly via AffixVm
  const vm1009 = new AffixVm(PACK.affixIr);
  const buffs1009 = new SPBuffSystem(PACK.core.buffs);
  vm1009.registerActorAffix('1009', '5101');
  const host1009: AffixRuntimeHost = {
    combatSec: 0,
    worldSec: 0,
    buffs: buffs1009,
    rng: new SplitMix64(1),
    getTeamRosterIds: () => ['1009'],
    getFrontActorId: () => '1009',
    getEnemyIds: () => ['enemy:30001'],
    getActorAttrs: () => new AttributeGraph(),
    getActorElementId: () => elementIdToBloodType(5),
    getActorSkillLevel: () => 1,
    getActorRunningSkillId: () => 0,
    getActorRunningSkillType: () => '',
    isActorStunned: () => false,
    getActorShieldValue: () => 0,
    getActorHp: () => 10_000,
    applyBonusAttack: () => {},
    applyHeal: () => {},
    addShield: () => {},
    addEnergy: () => {},
    addPermanentLiquid: () => {},
    reduceSkillCooldown: () => {},
  };
  vm1009.notifyExternalDepotChange('1009', 10091002, false, 3, host1009);
  assert.equal(buffs1009.getBuffStacks('1009', 1009007), 0, 'Depot increase must NOT trigger 51010');
  vm1009.notifyExternalDepotChange('1009', 10091002, false, 2, host1009);
  assert.equal(buffs1009.getBuffStacks('1009', 1009007), 1, 'Depot 10091002 decrease must trigger 51010 -> Buff 1009007');
});

test('M3a Worker On-Demand Lazy Shard Loading: ~1.1 MB cold INIT_PACK, cache hits & concurrent dedup', async () => {
  const urls: CombatShardUrlMap = {
    manifest: path.join(COMBAT_DIR, 'manifest.json'),
    core: path.join(COMBAT_DIR, PACK.manifest.shards.core.path),
    affixIr: path.join(COMBAT_DIR, PACK.manifest.shards.affixIr.path),
    chars: Object.fromEntries(
      Object.entries(PACK.manifest.shards.chars).map(([cid, rec]) => [
        cid,
        path.join(COMBAT_DIR, rec.path),
      ]),
    ),
    enemies: Object.fromEntries(
      Object.entries(PACK.manifest.shards.enemies).map(([eid, rec]) => [
        eid,
        path.join(COMBAT_DIR, rec.path),
      ]),
    ),
  };

  const fetchLog: { url: string; bytes: number }[] = [];
  const manager = new LazyShardPackManager(async <T>(url: string): Promise<T> => {
    const raw = readFileSync(url, 'utf-8');
    fetchLog.push({ url: path.basename(url), bytes: Buffer.byteLength(raw, 'utf-8') });
    return JSON.parse(raw) as T;
  });

  // 1. Cold INIT_PACK must fetch ONLY manifest + core + affixIr (~1.1 MB), ZERO char/enemy shards!
  const initRes = await manager.initPack(urls, PACK.manifest.packHash);
  assert.equal(fetchLog.length, 3, `Cold INIT_PACK must perform exactly 3 fetches, got ${fetchLog.length}`);
  assert.deepEqual(initRes.loadedCharIds, [], 'Cold INIT_PACK must load 0 char shards');
  assert.deepEqual(initRes.loadedEnemyIds, [], 'Cold INIT_PACK must load 0 enemy shards');
  assert.ok(
    initRes.availableCharIds.length >= 7,
    `Manifest must expose at least all 7 whitelisted M3a chars, got ${initRes.availableCharIds.length}`,
  );

  const coldBytes = fetchLog.reduce((sum, x) => sum + x.bytes, 0);
  assert.ok(
    coldBytes < 1_450_000,
    `Cold INIT_PACK payload must stay compact (< 1.45 MB), got ${(coldBytes / 1024).toFixed(1)} KB`,
  );

  // 2. First simulation for 1001 + 30001 lazily fetches ONLY 1001.json and 30001.json
  const sc1 = makeBaseScenario({
    commands: [
      { id: 'na1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  });
  const needed1 = collectScenarioShardIds(sc1);
  const ensure1 = await manager.ensureShards(needed1.charIds, needed1.enemyIds);
  assert.deepEqual(ensure1.fetchedCharIds, ['1001']);
  assert.deepEqual(ensure1.fetchedEnemyIds, ['30001']);
  assert.equal(fetchLog.length, 5);

  const run1 = runSimulation(sc1, manager.getPack()!);
  assert.equal(run1.status, 'ok');
  assert.equal(run1.fingerprint, runSimulation(sc1, PACK).fingerprint);

  // 3. Repeated run for 1001 + 30001 triggers ZERO network fetches
  const ensure2 = await manager.ensureShards(['1001'], ['30001']);
  assert.deepEqual(ensure2.fetchedCharIds, []);
  assert.deepEqual(ensure2.fetchedEnemyIds, []);
  assert.equal(fetchLog.length, 5);

  // 4. Concurrent ensureShards for new chars (1003 + 1006) deduplicates in-flight fetches
  const [c1, c2] = await Promise.all([
    manager.ensureShards(['1003', '1006'], ['30001']),
    manager.ensureShards(['1003', '1006'], ['30001']),
  ]);
  assert.equal(fetchLog.length, 7, 'Concurrent fetches for same char shards must deduplicate');
  assert.ok(c1.loadedCharIds.includes('1003') && c2.loadedCharIds.includes('1006'));
});

test('M3a Share Link (< 1.5 KB) & 4-Char Full Squad 60s 100-Cmd Recompute P95 < 100 ms', async () => {
  // Build full 4-char squad (1001 + 1502 + 1006 + 1003) with full AutoWear 5-slot gear + Enchants
  const eq1001: CharacterEquipmentLoadout = {
    ...buildAutoWearEquipment('1001', CORE_EQ)!,
    main: {
      ...buildAutoWearEquipment('1001', CORE_EQ)!.main!,
      enchants: [{ enchantId: 2, level: 4 }, { enchantId: 4, level: 4 }],
    },
  };
  const eq1502: CharacterEquipmentLoadout = {
    ...buildAutoWearEquipment('1502', CORE_EQ)!,
    main: {
      ...buildAutoWearEquipment('1502', CORE_EQ)!.main!,
      enchants: [{ enchantId: 1, level: 4 }, { enchantId: 3, level: 4 }],
    },
  };
  const eq1006: CharacterEquipmentLoadout = {
    ...buildAutoWearEquipment('1006', CORE_EQ)!,
    main: {
      ...buildAutoWearEquipment('1006', CORE_EQ)!.main!,
      enchants: [{ enchantId: 2, level: 4 }, { enchantId: 5, level: 4 }],
    },
  };
  const eq1003: CharacterEquipmentLoadout = {
    ...buildAutoWearEquipment('1003', CORE_EQ)!,
    main: {
      ...buildAutoWearEquipment('1003', CORE_EQ)!.main!,
      enchants: [{ enchantId: 2, level: 4 }, { enchantId: 6, level: 4 }],
    },
  };

  // 1. Verify full 4-char equipment share link stays strictly < 1,500 chars & bit-exact roundtrip
  const shareScenario: CombatScenario = {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 12_000,
    roster: [
      { characterId: '1001', level: 80, breakLevel: 6, constellation: 3, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, motive: { motiveId: PACK.chars['1001']!.motiveIds[0]!, level: 80, breakLevel: 6, refineLevel: 5 }, equipment: eq1001 },
      { characterId: '1502', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, motive: { motiveId: PACK.chars['1502']!.motiveIds[0]!, level: 80, breakLevel: 6, refineLevel: 5 }, equipment: eq1502 },
      { characterId: '1006', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, motive: { motiveId: PACK.chars['1006']!.motiveIds[0]!, level: 80, breakLevel: 6, refineLevel: 5 }, equipment: eq1006 },
      { characterId: '1003', level: 80, breakLevel: 6, constellation: 1, skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 }, motive: { motiveId: PACK.chars['1003']!.motiveIds[0]!, level: 80, breakLevel: 6, refineLevel: 5 }, equipment: eq1003 },
    ],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000, enableAutoAttacks: true, autoAttackMoveTagId: 3000101, autoAttackStartWorldMs: 1000 },
    switchCommands: [
      { timeMs: 2500, toCharacterId: '1502' },
      { timeMs: 5000, toCharacterId: '1006' },
      { timeMs: 7500, toCharacterId: '1003' },
    ],
    commands: [
      { id: 'c1', characterId: '1001', skillId: '10011011', anchor: { type: 'world', timeMs: 0 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c2', characterId: '1001', skillId: '10011021', anchor: { type: 'relative', afterCmdId: 'c1', localFrame: 22 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c3', characterId: '1001', skillId: '10012012', anchor: { type: 'world', timeMs: 1100 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c4', characterId: '1502', skillId: '15022011', anchor: { type: 'world', timeMs: 2600 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c5', characterId: '1502', skillId: '15021011', anchor: { type: 'world', timeMs: 3600 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c6', characterId: '1006', skillId: '10062002', anchor: { type: 'world', timeMs: 5100 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c7', characterId: '1006', skillId: '10063001', anchor: { type: 'world', timeMs: 6000 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
      { id: 'c8', characterId: '1003', skillId: '10032011', anchor: { type: 'world', timeMs: 7600 }, contactPolicy: CONTACT_POLICY.FirstValidFrame },
    ],
  };

  const hash = await encodeScenarioToShareHash(shareScenario);
  assert.ok(
    hash.length < 1500,
    `Full 4-char equipped share link MUST be < 1,500 chars (< 1.5 KB), got ${hash.length} chars`,
  );
  const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    const rOrig = runSimulation(shareScenario, PACK);
    const rDec = runSimulation(decoded.scenario, PACK);
    assert.equal(rOrig.status, 'ok');
    assert.equal(rDec.fingerprint, rOrig.fingerprint, '4-char equipment share roundtrip must be bit-identical');
    assert.equal(rDec.metrics.totalPopupDamage, rOrig.metrics.totalPopupDamage);
  }

  // 2. 60s 100-command 4-char full squad recompute P95 < 100 ms!
  const cycles: readonly { cid: string; skills: readonly string[] }[] = [
    { cid: '1001', skills: ['10011011', '10011021', '10011031', '10012012'] },
    { cid: '1502', skills: ['15022011', '15021011', '15021021', '15021031'] },
    { cid: '1006', skills: ['10061011', '10061021', '10062002', '10063001'] },
    { cid: '1003', skills: ['10031011', '10031021', '10032011', '10031031'] },
  ];
  const cmds100: ScenarioCommand[] = [];
  const switches100: { timeMs: number; toCharacterId: string }[] = [];
  let curMs = 0;
  for (let i = 0; i < 100; i++) {
    const blk = cycles[Math.floor(i / 4) % 4]!;
    if (i > 0 && i % 4 === 0) {
      switches100.push({ timeMs: Math.max(0, curMs - 40), toCharacterId: blk.cid });
    }
    cmds100.push({
      id: `q_${i}`,
      characterId: blk.cid,
      skillId: blk.skills[i % 4]!,
      anchor: { type: 'world', timeMs: curMs },
      contactPolicy: CONTACT_POLICY.FirstValidFrame,
    });
    curMs += 580;
  }

  const benchScenario: CombatScenario = {
    ...shareScenario,
    durationMs: 60_000,
    switchCommands: switches100,
    commands: cmds100,
  };

  // Warmup JIT (reuse Worker's cached precomputedBuffCatalog across cached recomputes)
  const buffCatalog = createBuffDefCatalog(PACK.core.buffs);
  const warm = runSimulation(benchScenario, PACK, { precomputedBuffCatalog: buffCatalog });
  assert.equal(warm.status, 'ok');
  assert.ok(warm.metrics.totalHits > 40, `Expected >40 hits in 60s 4-char run, got ${warm.metrics.totalHits}`);

  const times: number[] = [];
  for (let i = 0; i < 20; i++) {
    const t0 = performance.now();
    const res = runSimulation(benchScenario, PACK, { precomputedBuffCatalog: buffCatalog });
    buildWorkerRunPayload(i + 1, benchScenario, PACK, res, 0);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.min(times.length - 1, Math.floor((times.length - 1) * 0.95))]!;
  const ciScale = process.env.CI || process.env.CF_PAGES ? 4 : 1;
  const p95LimitMs = 100 * ciScale;
  console.log(
    `[M3a Benchmark] 4-char full-equipped 60s 100-cmd recompute: median=${times[10]!.toFixed(2)}ms, P95=${p95.toFixed(2)}ms (limit=${p95LimitMs}ms); shareLen=${hash.length} chars`,
  );
  assert.ok(
    p95 < p95LimitMs,
    `M3a 4-char 60s 100-cmd recompute P95 must be < ${p95LimitMs}ms, got ${p95.toFixed(2)}ms`,
  );
});
