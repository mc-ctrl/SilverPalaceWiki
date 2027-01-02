/**
 * Combat Simulator Fix Plan — Phase 1 (Batch 1: Eliminate Wrong Recommendations) Verification Suite
 *
 * Verifies every item in Docs/CombatSimulatorFixPlan.md §第一批 (Items 1–6):
 * 1–2. Warehouse inventory constraints (C3a/b): unified quick/exact inventory, zero catalog fallback,
 *      legacy missing fields vs player-emptied arrays, quantity/instance exclusivity across single &
 *      dual teams, 8-char / 6-epiphany default vs strict vs topped-up-to-8, duplicate IDs, squad sync,
 *      pre-apply validation & single-step Undo, empty-slot zero stat/suit contribution.
 * 3–4. Stage conversion (A2/C3): shared pure function, 1->2 / 2->1 / 1->4 / A<->B swap / reload,
 *      explicit lockOneHp & kill-mode lock rejection, abyss_200601 workbench vs solver vs applied
 *      replay parity (target count, per-target bill, environment), and all 47 stages + source provenance.
 * 5–6. Coaxial switch count & candidate eligibility (C2/C3): independent runtime coaxial counting
 *      propagated through batch metrics & candidates, 1006/1007/1005/1502 40s audit sample, pure normal
 *      switches, broken cycle, ultra-high HP & lockOneHp kill mode, empty candidates, single-feasible-team
 *      dual mode, failure reason preservation, and fixed-score deterministic ordering.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  SIM_EVENT_KIND,
  applyStagePresetToScenario,
  buildAvailableBoxInventory,
  buildCatalystCatalogFromPack,
  buildCharacterAttributeGraphWithBreakdown,
  buildLoadoutCatalogFromPack,
  createAllC0S1QuickBox,
  createCombatWorkerMessageHandler,
  evaluateMacroCandidateEligibility,
  extractCandidateEvalMetric,
  getStageSourceProvenance,
  mergeScenarioIntoBox,
  missingLoadoutSlots,
  parsePlayerBoxProfileJson,
  resolveEquipmentLoadout,
  runMacroRotationSearch,
  runSimulation,
  runRotationWithMode,
  seedExactInstancesFromQuickBox,
  serializePlayerBoxProfile,
  solveRosterFromBox,
  validateScenario,
  validateScenarioAgainstBox,
  validateTeamsAgainstBoxInventory,
  verifyDualTeamExclusivity,
  type CombatScenario,
  type CombatShardUrlMap,
  type CombatStagesPack,
  type LoadedCombatPack,
  type PlayerBoxData,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import { CombatWorkerPoolClient } from '../src/components/combat-sim/worker-pool.ts';
import type { WorkerLike } from '../src/components/combat-sim/worker-client.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const COMBAT_DIR = path.resolve(WIKI_DIR, '..', 'WikiOutput', 'combat');

const PACK: LoadedCombatPack = loadCombatPackFromDisk();
const STAGES_PACK: CombatStagesPack = JSON.parse(
  readFileSync(path.join(COMBAT_DIR, 'stages.json'), 'utf-8'),
) as CombatStagesPack;
const CATALOG = buildCombatSimEntityCatalog();
const LOADOUT_CATALOG = buildLoadoutCatalogFromPack(PACK);
const CATALYST_CATALOG = buildCatalystCatalogFromPack(PACK);

const SHARD_URLS: CombatShardUrlMap = {
  manifest: path.join(COMBAT_DIR, 'manifest.json'),
  core: path.join(COMBAT_DIR, 'core.json'),
  affixIr: path.join(COMBAT_DIR, 'affix_ir.json'),
  forwardChains: path.join(COMBAT_DIR, 'forward_chains.json'),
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

function makeBaseScenario(
  charIds: readonly string[],
  overrides?: Partial<CombatScenario>,
): CombatScenario {
  return {
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ExpectedValue,
    seed: 20261229,
    durationMs: 40_000,
    resourcePolicy: RESOURCE_POLICY.Strict,
    rotationMode: ROTATION_MODE.Repeatable,
    environment: { initialFullUlt: true },
    roster: charIds.map((cid) => ({
      characterId: cid,
      level: 80,
      breakLevel: 6,
      constellation: 0,
      skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
      passiveUnlocked: true,
    })),
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      maxHp: 5_000_000,
      maxStunOverride: 4500,
      lockOneHp: true,
    },
    commands: [],
    ...overrides,
  };
}

function createInProcessWorker(): WorkerLike {
  const listeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  const runtime = createCombatWorkerMessageHandler({
    fetchJson: async <T>(url: string): Promise<T> =>
      JSON.parse(readFileSync(url, 'utf-8')) as T,
    postMessage: (msg) => {
      queueMicrotask(() => {
        for (const fn of [...listeners]) fn({ data: msg });
      });
    },
  });
  return {
    addEventListener(type, cb) {
      if (type === 'message') listeners.push(cb as (ev: { data: WorkerResponse }) => void);
    },
    postMessage(data) {
      runtime.handleMessage(data as WorkerRequest);
    },
    terminate() {
      listeners.length = 0;
    },
  };
}

async function waitForCondition(fn: () => boolean, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fn()) return;
    await new Promise((r) => setTimeout(r, 15));
  }
  throw new Error('Timed out waiting for condition');
}

// ── 1 & 2. Warehouse Inventory Constraints & Shortfall / Contention / Legacy ─

test('Fix Phase 1.1–1.2a: Empty quick box variants (empty suits, empty mains, empty both) never invent gear or Suit 1 / 72205015', async () => {
  const fullQuick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const stage32 = makeBaseScenario([], { durationMs: 32_000 });

  const variants: {
    readonly name: string;
    readonly box: PlayerBoxData;
    readonly expectNoSuits: boolean;
    readonly expectNoMains: boolean;
  }[] = [
    {
      name: 'empty_suits_only',
      box: { ...fullQuick, quickEquip: { ...fullQuick.quickEquip, ownedSuitIds: [] } },
      expectNoSuits: true,
      expectNoMains: false,
    },
    {
      name: 'empty_mains_only',
      box: { ...fullQuick, quickEquip: { ...fullQuick.quickEquip, ownedMainEquipIds: [] } },
      expectNoSuits: false,
      expectNoMains: true,
    },
    {
      name: 'empty_both',
      box: {
        ...fullQuick,
        quickEquip: { ...fullQuick.quickEquip, ownedSuitIds: [], ownedMainEquipIds: [] },
      },
      expectNoSuits: true,
      expectNoMains: true,
    },
  ];

  for (const v of variants) {
    const exactSeeded = seedExactInstancesFromQuickBox(v.box, LOADOUT_CATALOG);
    if (v.expectNoSuits) assert.equal(exactSeeded.exactSubGears.length, 0, `${v.name}: exactSubGears must be 0`);
    if (v.expectNoMains) assert.equal(exactSeeded.exactMainGears.length, 0, `${v.name}: exactMainGears must be 0`);

    // Default mode (allow_empty): audit params 32s, coarse 3, refine 1
    const defaultRes = await solveRosterFromBox(
      {
        mode: 'single_team',
        box: v.box,
        stageA: stage32,
        coarseTeamLimit: 3,
        refineTeamLimit: 1,
        targetDurationMs: 32_000,
        loadoutCatalog: LOADOUT_CATALOG,
        catalystCatalog: CATALYST_CATALOG,
      },
      PACK,
    );
    assert.equal(defaultRes.equipmentPolicy, 'allow_empty');
    assert.equal(defaultRes.coarseCandidateCount, 3, `${v.name}: must respect coarseTeamLimit=3`);
    assert.equal(defaultRes.refinedCount, 1, `${v.name}: must respect refineTeamLimit=1`);
    assert.equal(defaultRes.singleTeams.length, 1, `${v.name}: default mode must return feasible team with empty slots`);

    const team = defaultRes.singleTeams[0]!;
    const boxCheck = validateScenarioAgainstBox(team.scenario, v.box, PACK, {
      requireFullEquipment: false,
      assignedInstances: team.assignedInstances,
    });
    assert.equal(boxCheck.ok, true, `${v.name}: solved team failed box check: ${JSON.stringify(boxCheck.issues)}`);

    for (const member of team.scenario.roster) {
      if (v.expectNoMains) {
        assert.equal(member.equipment?.main, undefined, `${v.name}: ${member.characterId} must not fabricate epiphany (e.g. 72205015)`);
        assert.ok(team.missingSlotsByChar[member.characterId]?.includes('E'));
      }
      if (v.expectNoSuits) {
        assert.equal(member.equipment?.subs?.length ?? 0, 0, `${v.name}: ${member.characterId} must not fabricate Suit 1 or any sub-gear`);
        for (const sl of ['S1', 'S2', 'S3', 'S4'] as const) {
          assert.ok(team.missingSlotsByChar[member.characterId]?.includes(sl));
        }
      }
    }

    // Verify empty slots contribute zero stats & zero suit affixes, and replay matches solved total damage
    const replay = runSimulation(
      { ...team.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ExpectedValue },
      PACK,
      { collectTrace: false },
    );
    assert.equal(replay.metrics.totalPopupDamage, team.totalPopupDamage, `${v.name}: replay damage must match solved damage`);

    if (v.expectNoSuits && v.expectNoMains) {
      const m0 = team.scenario.roster[0]!;
      const shard0 = PACK.chars[m0.characterId]!;
      assert.deepEqual(missingLoadoutSlots(m0), ['E', 'S1', 'S2', 'S3', 'S4']);
      const resolvedUndef = resolveEquipmentLoadout(m0.equipment, PACK.core.equipment);
      const resolvedEmpty = resolveEquipmentLoadout({}, PACK.core.equipment);
      assert.deepEqual(resolvedUndef.activeSuitIds, []);
      assert.deepEqual(resolvedEmpty.activeSuitIds, []);
      assert.deepEqual(resolvedUndef.affixIds, []);
      assert.deepEqual(resolvedEmpty.affixIds, []);
      const withUndef = buildCharacterAttributeGraphWithBreakdown({
        baseStats: shard0.baseStats,
        level: m0.level,
        breakLevel: m0.breakLevel ?? 6,
        charGrowthTable: PACK.core.characterLevelGrowth,
        equipment: m0.equipment,
        coreEquipment: PACK.core.equipment,
      });
      const withEmptyObj = buildCharacterAttributeGraphWithBreakdown({
        baseStats: shard0.baseStats,
        level: m0.level,
        breakLevel: m0.breakLevel ?? 6,
        charGrowthTable: PACK.core.characterLevelGrowth,
        equipment: {},
        coreEquipment: PACK.core.equipment,
      });
      assert.equal(withUndef.graph.getCombatFloat('ATK'), withEmptyObj.graph.getCombatFloat('ATK'));
      assert.equal(withUndef.graph.getCombatFloat('MAXHP'), withEmptyObj.graph.getCombatFloat('MAXHP'));
    }

    // Strict mode: must reject with shortfall and NEVER auto-downgrade
    const strictRes = await solveRosterFromBox(
      {
        mode: 'single_team',
        box: v.box,
        stageA: stage32,
        coarseTeamLimit: 3,
        refineTeamLimit: 1,
        targetDurationMs: 32_000,
        constraints: { requireFullEquipment: true },
        loadoutCatalog: LOADOUT_CATALOG,
        catalystCatalog: CATALYST_CATALOG,
      },
      PACK,
    );
    assert.equal(strictRes.equipmentPolicy, 'require_full');
    assert.equal(strictRes.singleTeams.length, 0, `${v.name}: strict mode must return 0 teams`);
    assert.ok(strictRes.failureReasons.some((r) => r.code === 'STRICT_EQUIPMENT_SHORTFALL'));
    if (v.expectNoMains) assert.ok(strictRes.equipmentShortfall.shortfallBySlot.E >= 4);
    if (v.expectNoSuits) {
      assert.ok(strictRes.equipmentShortfall.shortfallBySlot.S1 >= 4);
      assert.ok(strictRes.equipmentShortfall.shortfallBySlot.S4 >= 4);
    }
  }
});

test('Fix Phase 1.2b: 8 chars with 6 equal epiphanies (default allow_empty >=2 empty slots + replay match; strict shortfall >=2; 8 epiphanies feasible) & contention', async () => {
  const fullQuick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  // Keep exactly 8 owned chars (including sustains 1502 & 1003 so both teams can satisfy sustain if desired)
  const eightChars = ['1001', '1002', '1003', '1004', '1006', '1007', '1014', '1502'];
  const chars8 = Object.fromEntries(
    Object.entries(fullQuick.characters).map(([cid, entry]) => [
      cid,
      { ...entry, owned: eightChars.includes(cid) },
    ]),
  );
  const sampleMainId = LOADOUT_CATALOG.mains.find((m) => m.rarity === 5)?.equipId ?? LOADOUT_CATALOG.mains[0]!.equipId;
  const stage = makeBaseScenario([], { durationMs: 28_000 });

  // Test in BOTH Exact mode AND Quick mode (quantity-deducted)
  for (const mode of ['exact', 'quick'] as const) {
    const baseQuick8: PlayerBoxData = {
      ...fullQuick,
      mode: 'quick',
      characters: chars8,
      quickEquip: {
        ...fullQuick.quickEquip,
        ownedMainEquipIds: [sampleMainId],
        ownedMainEquipCounts: { [String(sampleMainId)]: 6 },
      },
    };
    const box6: PlayerBoxData =
      mode === 'exact' ? seedExactInstancesFromQuickBox(baseQuick8, LOADOUT_CATALOG) : baseQuick8;

    const inv6 = buildAvailableBoxInventory(box6, LOADOUT_CATALOG, CATALYST_CATALOG);
    assert.equal(inv6.mainGears.length, 6, `${mode}: expected exactly 6 epiphanies`);

    // Default mode: dual team succeeds, lists >= 2 empty slots, replay damage matches
    const defRes = await solveRosterFromBox(
      {
        mode: 'abyss_dual_team',
        box: box6,
        stageA: stage,
        stageB: stage,
        coarseTeamLimit: 6,
        refineTeamLimit: 2,
        targetDurationMs: 28_000,
        constraints: { requireSustain: true },
        loadoutCatalog: LOADOUT_CATALOG,
        catalystCatalog: CATALYST_CATALOG,
      },
      PACK,
    );
    assert.equal(defRes.equipmentPolicy, 'allow_empty');
    assert.ok(defRes.dualTeams.length >= 1, `${mode}: default mode must return feasible dual teams with 6/8 epiphanies`);
    const pair = defRes.dualTeams[0]!;
    assert.equal(pair.exclusivityVerified, true);
    assert.equal(verifyDualTeamExclusivity(pair.teamA, pair.teamB).ok, true);
    assert.ok(pair.totalMissingSlots >= 2, `${mode}: expected >=2 missing slots, got ${pair.totalMissingSlots}`);

    const missingE = [...pair.teamA.scenario.roster, ...pair.teamB.scenario.roster].filter(
      (m) => !m.equipment?.main,
    );
    assert.ok(missingE.length >= 2, `${mode}: expected >=2 members without epiphany`);
    const dualVal = validateTeamsAgainstBoxInventory(
      [
        { scenario: pair.teamA.scenario, assignedInstances: pair.teamA.assignedInstances },
        { scenario: pair.teamB.scenario, assignedInstances: pair.teamB.assignedInstances },
      ],
      box6,
      PACK,
      { requireFullEquipment: false },
    );
    assert.equal(dualVal.ok, true, `${mode}: dual team failed box validation: ${JSON.stringify(dualVal.issues)}`);

    // Replay both halves -> damage matches exact solved totalPopupDamage
    const replayA = runSimulation(
      { ...pair.teamA.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ExpectedValue },
      PACK,
    );
    const replayB = runSimulation(
      { ...pair.teamB.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ExpectedValue },
      PACK,
    );
    assert.equal(replayA.metrics.totalPopupDamage, pair.teamA.totalPopupDamage);
    assert.equal(replayB.metrics.totalPopupDamage, pair.teamB.totalPopupDamage);

    // Strict mode: MUST return 0 dual teams and report shortfall E >= 2 (no auto-downgrade!)
    const strict6Res = await solveRosterFromBox(
      {
        mode: 'abyss_dual_team',
        box: box6,
        stageA: stage,
        stageB: stage,
        coarseTeamLimit: 6,
        refineTeamLimit: 2,
        targetDurationMs: 28_000,
        constraints: { requireSustain: true, requireFullEquipment: true },
        loadoutCatalog: LOADOUT_CATALOG,
        catalystCatalog: CATALYST_CATALOG,
      },
      PACK,
    );
    assert.equal(strict6Res.equipmentPolicy, 'require_full');
    assert.equal(strict6Res.dualTeams.length, 0, `${mode}: strict mode must refuse dual teams with only 6 epiphanies`);
    assert.ok(strict6Res.equipmentShortfall.shortfallBySlot.E >= 2, `${mode}: shortfall E must be >= 2`);
    assert.ok(strict6Res.failureReasons.some((r) => r.code === 'STRICT_EQUIPMENT_SHORTFALL'));

    // Top up to 8 epiphanies -> strict mode becomes feasible with 0 missing slots!
    const baseQuick8Full: PlayerBoxData = {
      ...baseQuick8,
      quickEquip: {
        ...baseQuick8.quickEquip,
        ownedMainEquipCounts: { [String(sampleMainId)]: 8 },
      },
    };
    const box8: PlayerBoxData =
      mode === 'exact' ? seedExactInstancesFromQuickBox(baseQuick8Full, LOADOUT_CATALOG) : baseQuick8Full;
    const strict8Res = await solveRosterFromBox(
      {
        mode: 'abyss_dual_team',
        box: box8,
        stageA: stage,
        stageB: stage,
        coarseTeamLimit: 6,
        refineTeamLimit: 2,
        targetDurationMs: 28_000,
        constraints: { requireSustain: true, requireFullEquipment: true },
        loadoutCatalog: LOADOUT_CATALOG,
        catalystCatalog: CATALYST_CATALOG,
      },
      PACK,
    );
    assert.ok(strict8Res.dualTeams.length >= 1, `${mode}: strict mode must recover feasibility with 8 epiphanies`);
    const fullPair = strict8Res.dualTeams[0]!;
    assert.equal(fullPair.totalMissingSlots, 0);
    assert.equal(
      validateTeamsAgainstBoxInventory(
        [
          { scenario: fullPair.teamA.scenario, assignedInstances: fullPair.teamA.assignedInstances },
          { scenario: fullPair.teamB.scenario, assignedInstances: fullPair.teamB.assignedInstances },
        ],
        box8,
        PACK,
        { requireFullEquipment: true },
      ).ok,
      true,
    );
  }

  // Two teams contending for a SINGLE epiphany & SINGLE suit set in Quick mode
  const singleItemBox: PlayerBoxData = {
    ...fullQuick,
    mode: 'quick',
    characters: chars8,
    quickEquip: {
      ...fullQuick.quickEquip,
      ownedSuitIds: [1],
      ownedMainEquipIds: [sampleMainId],
    },
  };
  const contendRes = await solveRosterFromBox(
    {
      mode: 'abyss_dual_team',
      box: singleItemBox,
      stageA: stage,
      stageB: stage,
      coarseTeamLimit: 4,
      refineTeamLimit: 1,
      targetDurationMs: 24_000,
      loadoutCatalog: LOADOUT_CATALOG,
      catalystCatalog: CATALYST_CATALOG,
    },
    PACK,
  );
  assert.ok(contendRes.dualTeams.length >= 1);
  const cp = contendRes.dualTeams[0]!;
  const all8 = [...cp.teamA.scenario.roster, ...cp.teamB.scenario.roster];
  assert.equal(all8.filter((m) => Boolean(m.equipment?.main)).length, 1, 'Only 1 of 8 members may claim the single epiphany');
  assert.equal(all8.filter((m) => (m.equipment?.subs?.length ?? 0) > 0).length, 1, 'Only 1 of 8 members may claim the single suit set');
  assert.equal(verifyDualTeamExclusivity(cp.teamA, cp.teamB).ok, true);
});

test('Fix Phase 1.2c: Duplicate instanceId rejection, legacy save vs explicit clear, squad sync, pre-apply check & single-step Undo', async () => {
  const fullQuick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const exact = seedExactInstancesFromQuickBox(fullQuick, LOADOUT_CATALOG);

  // 1. Duplicate instanceId rejected by JSON parser AND direct solver call
  const dupBox: PlayerBoxData = {
    ...exact,
    exactMainGears: [
      exact.exactMainGears[0]!,
      { ...exact.exactMainGears[1]!, instanceId: exact.exactMainGears[0]!.instanceId },
    ],
  };
  const parsedDup = parsePlayerBoxProfileJson(
    serializePlayerBoxProfile({ id: 'dup', name: 'Dup', updatedAt: '2027-01-02', box: dupBox }),
  );
  assert.equal(parsedDup.ok, false, 'Parser must reject duplicate instanceId');

  const directDupRes = await solveRosterFromBox(
    {
      mode: 'single_team',
      box: dupBox,
      stageA: makeBaseScenario([]),
      coarseTeamLimit: 2,
      refineTeamLimit: 1,
      loadoutCatalog: LOADOUT_CATALOG,
      catalystCatalog: CATALYST_CATALOG,
    },
    PACK,
  );
  assert.equal(directDupRes.singleTeams.length, 0);
  assert.ok(directDupRes.failureReasons.some((r) => r.code === 'DUPLICATE_INSTANCE_ID'));

  // 2. Distinguish legacy omitted fields vs explicit empty arrays
  const legacyRaw = JSON.stringify({
    id: 'legacy_old',
    name: 'Legacy Old',
    box: {
      mode: 'quick',
      characters: fullQuick.characters,
      quickEquip: { ownedSuitIds: [1], suitRarity: 5, suitItemLevel: 15, suitRefineLevel: 3 },
    },
  });
  const parsedLegacy = parsePlayerBoxProfileJson(legacyRaw);
  assert.equal(parsedLegacy.ok, true);
  assert.equal(parsedLegacy.profile?.box.quickEquip.suitItemLevel, 70);
  assert.deepEqual(parsedLegacy.profile?.box.quickEquip.ownedMainEquipIds, []);
  assert.ok(parsedLegacy.legacyMissingFields.includes('quickEquip.ownedMainEquipIds'));
  assert.ok(!parsedLegacy.explicitlyClearedFields.includes('quickEquip.ownedMainEquipIds'));

  const clearedRaw = serializePlayerBoxProfile({
    id: 'explicit_clear',
    name: 'Cleared',
    updatedAt: '2027-01-02 18:00',
    box: {
      ...fullQuick,
      quickEquip: { ...fullQuick.quickEquip, ownedSuitIds: [], ownedMainEquipIds: [] },
    },
  });
  const parsedCleared = parsePlayerBoxProfileJson(clearedRaw);
  assert.equal(parsedCleared.ok, true);
  assert.equal(parsedCleared.legacyMissingFields.length, 0);
  assert.ok(parsedCleared.explicitlyClearedFields.includes('quickEquip.ownedSuitIds'));
  assert.ok(parsedCleared.explicitlyClearedFields.includes('quickEquip.ownedMainEquipIds'));

  // 3. Squad sync (mergeScenarioIntoBox) syncs ONLY equipped items, never invents unequipped gear
  const emptyBox: PlayerBoxData = {
    ...fullQuick,
    characters: {},
    motives: {},
    quickEquip: { ...fullQuick.quickEquip, ownedSuitIds: [], ownedMainEquipIds: [] },
    ownedCatalystIds: [],
  };
  const mainId = LOADOUT_CATALOG.mains[0]!.equipId;
  const motive1001 = PACK.chars['1001']!.motiveIds[0]!;
  const squadSc = makeBaseScenario(['1001'], {
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 1,
        skillLevels: { basic: 8, skill: 8, ult: 8, chain: 8 },
        passiveUnlocked: true,
        motive: { motiveId: motive1001, level: 80, breakLevel: 6, refineLevel: 2 },
        equipment: {
          main: { equipId: mainId, refineLevels: [3, 3, 3] },
          subs: ([1, 2, 3, 4] as const).map((slot) => ({
            slot,
            suitId: 2,
            level: 70,
            rarity: 5,
            refineLevel: 3,
          })),
        },
      },
    ],
  });
  const synced = mergeScenarioIntoBox(emptyBox, squadSc);
  assert.equal(synced.characters['1001']?.owned, true);
  assert.equal(synced.motives[String(motive1001)]?.count, 1);
  assert.deepEqual(synced.quickEquip.ownedMainEquipIds, [mainId]);
  assert.deepEqual(synced.quickEquip.ownedSuitIds, [2]);
  assert.equal(validateScenarioAgainstBox(squadSc, synced, PACK, { requireFullEquipment: true }).ok, true);

  // Syncing a naked squad into empty box invents ZERO gear
  const syncedNaked = mergeScenarioIntoBox(emptyBox, makeBaseScenario(['1001']));
  assert.deepEqual(syncedNaked.quickEquip.ownedMainEquipIds, []);
  assert.deepEqual(syncedNaked.quickEquip.ownedSuitIds, []);

  // 4. Pre-apply inventory check + atomic single-step Undo in Workbench Store
  const store = createCombatWorkbenchStore({
    poolClientFactory: (onStatusChange) =>
      new CombatWorkerPoolClient({
        workerFactory: () => createInProcessWorker(),
        concurrencyEnv: { hardwareConcurrency: 1 },
        onStatusChange,
      }),
  });
  try {
    await store.init(SHARD_URLS, CATALOG);
    await waitForCondition(() => Boolean(store.packReady.value && store.scenario.value && !store.computing.value));
    const beforeScenario = store.scenario.value!;
    const beforePastLen = store.past.value.length;

    const abyss200601 = CATALOG.stages!.find((st) => st.id === 'abyss_200601')!;
    const stageA = applyStagePresetToScenario(beforeScenario, abyss200601, { lockOneHp: false, durationMs: 28_000 });
    const solveOut = await store.runRosterSolver(CATALOG, {
      mode: 'single_team',
      box: fullQuick,
      stageA,
      coarseTeamLimit: 2,
      refineTeamLimit: 1,
      targetDurationMs: 28_000,
    });
    assert.ok(solveOut && solveOut.singleTeams.length >= 1);
    const winningTeam = solveOut.singleTeams[0]!;

    // Mutated box with cleared epiphanies must BLOCK pre-apply!
    const strippedBox: PlayerBoxData = {
      ...fullQuick,
      quickEquip: { ...fullQuick.quickEquip, ownedMainEquipIds: [] },
    };
    const blocked = store.applySolvedTeamScenario(winningTeam, strippedBox, CATALOG, false);
    assert.equal(blocked, false, 'Pre-apply validator must block stale team when box no longer owns its gear');
    assert.equal(store.scenario.value, beforeScenario, 'Blocked apply must leave workbench scenario untouched');

    const lower = { ...fullQuick, quickEquip: { ...fullQuick.quickEquip, suitRefineLevel: 1 } };
    assert.equal(store.applySolvedTeamScenario(winningTeam, lower, CATALOG, false), false);
    assert.equal(store.applySolvedTeamScenario(winningTeam, fullQuick, CATALOG, true), false);

    // Valid box applies full scenario (roster + gear + stage + 2 targets + environment) in 1 Undo step
    const applied = store.applySolvedTeamScenario(winningTeam, fullQuick, CATALOG, false);
    assert.equal(applied, true);
    await waitForCondition(() => !store.computing.value && store.scenario.value !== beforeScenario);
    assert.equal(store.past.value.length, beforePastLen + 1);
    assert.equal(store.scenario.value!.environment?.stagePresetId, 'abyss_200601');
    assert.equal((store.scenario.value!.extraTargets?.length ?? 0) + 1, 2);
    assert.deepEqual(
      store.scenario.value!.roster.map((m) => m.characterId),
      winningTeam.rosterIds,
    );

    assert.deepEqual(store.scenario.value!.roster, winningTeam.scenario.roster);
    assert.deepEqual(store.scenario.value!.reactor, winningTeam.scenario.reactor);
    const replay = store.runResult.value!;
    assert.equal(replay.metrics.totalPopupDamage, winningTeam.totalPopupDamage);
    const fast = runRotationWithMode(winningTeam.scenario, PACK, { collectTrace: false });
    assert.deepEqual(fast.modeReport.cycle, replay.modeReport?.cycle);
    assert.equal(replay.modeReport?.cycle?.sustainable, winningTeam.cycleSustainable);
    assert.equal(replay.modeReport?.cycle?.repeatableDps, winningTeam.repeatableDps);

    // Single-step Undo restores exact previous scenario
    store.undo();
    await waitForCondition(() => !store.computing.value && store.scenario.value === beforeScenario);
    assert.equal(store.scenario.value, beforeScenario);
    assert.equal(store.past.value.length, beforePastLen);
  } finally {
    store.dispose();
  }
});

// ── 3 & 4. Stage Conversion, Transitions, abyss_200601 Parity & All 47 Stages ─

test('Fix Phase 1.3–1.4: Stage transitions (1->2, 2->1, 1->4, A<->B swap, reload), kill lock refusal, abyss_200601 parity & all 47 stages', async () => {
  const stageById = new Map(STAGES_PACK.stages.map((s) => [s.id, s]));
  const st1 = stageById.get('standard_boss_80')!; // 1 target, initialFullUlt=false
  const st2 = stageById.get('abyss_200601')!;     // 2 targets, roomAffixId='61011', hasEnemyMoveShard=false
  const st4 = stageById.get('abyss_300201')!;     // 4 targets, roomAffixId='161013'
  const stBoss = stageById.get('abyss_200701')!;  // 1 target, real enemy 74001
  assert.ok(st1 && st2 && st4 && stBoss);

  // Dirty initial base with stale overrides, enemyScript, opening liquid & out-of-range target command
  const dirtyBase = makeBaseScenario(['1001', '1502'], {
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        initialPermanentLiquid: 42,
        initialReactorEnergy: 77,
      },
      {
        characterId: '1502',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        initialPermanentLiquid: 13,
      },
    ],
    enemy: {
      enemyId: '74001',
      scenarioKey: 'default',
      level: 99,
      maxHp: 123456,
      defenseOverride: 999,
      normalDmgRedOverride: 0.5,
      initialTeamShield: 5000,
      lockOneHp: true,
    },
    enemyScript: [{ id: 'stale_em', skillTagId: 3000101, startWorldMs: 500 }],
    environment: {
      stagePresetId: 'hypothetical_exp_max_buff',
      envTeamAtkPctBp: 2000,
      initialFullUlt: true,
      roomAffixId: '61012',
    },
    commands: [
      {
        id: 'c_primary',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
        targetId: 'target_4',
      },
    ],
  });

  // 1 -> 2 transition (standard_boss_80 -> abyss_200601)
  const s1 = applyStagePresetToScenario(dirtyBase, st1, { lockOneHp: false, durationMs: 30_000 });
  assert.equal(s1.extraTargets, undefined);
  assert.equal(s1.enemyScript, undefined);
  assert.equal(s1.enemy.normalDmgRedOverride, undefined);
  assert.equal(s1.enemy.initialTeamShield, undefined);
  assert.equal(s1.environment?.roomAffixId, undefined);
  assert.equal(s1.environment?.envTeamAtkPctBp, 0);
  assert.equal(s1.environment?.initialFullUlt, false);
  assert.equal(s1.roster[0]?.initialPermanentLiquid, undefined);
  assert.equal(s1.roster[0]?.initialReactorEnergy, undefined);
  assert.equal(s1.commands[0]?.targetId, undefined, 'Stale target_4 command target must be cleared on 1-target stage');

  const s1to2 = applyStagePresetToScenario(s1, st2, { lockOneHp: false, durationMs: 35_000 });
  assert.equal((s1to2.extraTargets?.length ?? 0) + 1, 2);
  assert.equal(s1to2.durationMs, 35_000);
  assert.equal(s1to2.extraTargets![0]!.defenseOverride, st2.defense);
  assert.equal(s1to2.extraTargets![0]!.elementResOverride, st2.elementRes);
  assert.equal(s1to2.extraTargets![0]!.resonanceResOverride, st2.resonanceRes);
  assert.equal(s1to2.extraTargets![0]!.staticWeakenDurationMsOverride, st2.staticWeakenDurationMs);
  assert.equal(s1to2.extraTargets![0]!.level, st2.level);

  // 2 -> 1 transition clears extraTargets and updates roomAffixId cleanly
  const s2to1 = applyStagePresetToScenario(s1to2, stBoss, { lockOneHp: false });
  assert.equal(s2to1.extraTargets, undefined);
  assert.equal(s2to1.enemy.enemyId, '74001');
  assert.equal(s2to1.environment?.stagePresetId, 'abyss_200701');
  assert.equal(s2to1.environment?.roomAffixId, '61011');

  // 1 -> 4 transition creates 3 extra targets (total 4)
  const s1to4 = applyStagePresetToScenario(s2to1, st4, { lockOneHp: true });
  assert.equal((s1to4.extraTargets?.length ?? 0) + 1, 4);
  assert.equal(s1to4.enemy.lockOneHp, true);
  assert.ok(s1to4.extraTargets!.every((et) => et.lockOneHp === true));

  // Kill mode strictly refuses lockOneHp even when lockOneHp: true is requested!
  const sKillRefuse = applyStagePresetToScenario(s1to4, st2, {
    rotationMode: ROTATION_MODE.Kill,
    lockOneHp: true,
  });
  assert.equal(sKillRefuse.enemy.lockOneHp, false);
  assert.ok(sKillRefuse.extraTargets!.every((et) => et.lockOneHp === false));

  // Upper/Lower half independent derivation & swap symmetry (zero cross-contamination)
  const halfA1 = applyStagePresetToScenario(dirtyBase, st2, { lockOneHp: false });
  const halfB1 = applyStagePresetToScenario(dirtyBase, st4, { lockOneHp: false });
  const halfA2 = applyStagePresetToScenario(dirtyBase, st4, { lockOneHp: false });
  const halfB2 = applyStagePresetToScenario(dirtyBase, st2, { lockOneHp: false });
  assert.deepEqual(halfA1, halfB2);
  assert.deepEqual(halfB1, halfA2);

  // Same-stage reload is strictly idempotent
  const reloaded = applyStagePresetToScenario(halfA1, st2, { lockOneHp: false });
  assert.deepEqual(reloaded, halfA1);

  // abyss_200601 Workbench vs Solver vs Applied Replay parity (targetCount, per-target bill, environment)
  const fullQuick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const workbench200601 = applyStagePresetToScenario(makeBaseScenario(['1001', '1002', '1006', '1502']), st2, {
    lockOneHp: false,
    durationMs: 28_000,
  });
  const solver200601 = await solveRosterFromBox(
    {
      mode: 'single_team',
      box: fullQuick,
      stageA: workbench200601,
      coarseTeamLimit: 2,
      refineTeamLimit: 1,
      targetDurationMs: 28_000,
      loadoutCatalog: LOADOUT_CATALOG,
      catalystCatalog: CATALYST_CATALOG,
    },
    PACK,
  );
  assert.ok(solver200601.singleTeams.length >= 1);
  const solvedTeam = solver200601.singleTeams[0]!;
  assert.deepEqual(solvedTeam.scenario.environment, workbench200601.environment);
  assert.equal((solvedTeam.scenario.extraTargets?.length ?? 0) + 1, 2);

  const replaySolved = runSimulation(
    { ...solvedTeam.scenario, rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ExpectedValue },
    PACK,
    { collectTrace: true },
  );
  assert.equal(replaySolved.targetSummaries.length, 2, 'abyss_200601 replay must have exactly 2 target summaries');
  assert.equal(replaySolved.metrics.totalPopupDamage, solvedTeam.totalPopupDamage);
  assert.equal(
    replaySolved.targetSummaries.reduce((sum, t) => sum + t.popupDamageTaken, 0),
    replaySolved.metrics.totalPopupDamage,
  );

  // Exhaustively verify ALL 47 stages & source provenance hints
  assert.equal(STAGES_PACK.stages.length, 47);
  const probeBase = makeBaseScenario(['1001'], {
    durationMs: 4_000,
    commands: [
      {
        id: 'na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  let missingMoveShardCount = 0;
  for (const st of STAGES_PACK.stages) {
    const prov = getStageSourceProvenance(st);
    assert.ok(prov.sourceArchetypeId.length > 0, `Stage ${st.id} must preserve sourceArchetypeId`);
    if (!st.hasEnemyMoveShard) {
      missingMoveShardCount += 1;
      assert.equal(prov.usesDummyMoveShell, true);
      assert.equal(st.primaryEnemyId, 'custom_dummy');
    } else {
      assert.equal(prov.usesDummyMoveShell, false);
      assert.equal(st.primaryEnemyId, st.sourceArchetypeId);
      assert.ok(st.primaryEnemyId in PACK.enemies, `Compiled move shard missing for ${st.id}: ${st.primaryEnemyId}`);
    }
    const built = applyStagePresetToScenario(probeBase, st, { lockOneHp: false });
    const val = validateScenario(built, PACK);
    assert.equal(val.ok, true, `Stage ${st.id} produced invalid scenario: ${JSON.stringify(val.issues)}`);
    const sim = runSimulation(built, PACK, { collectTrace: true });
    assert.equal(sim.status, 'ok', `Stage ${st.id} simulation failed`);
    assert.equal(sim.targetSummaries.length, st.targetCount, `Stage ${st.id} targetSummaries count mismatch`);
  }
  assert.ok(missingMoveShardCount > 0, 'Expected stages using dummy move shell with preserved sourceArchetypeId');
});

// ── 5 & 6. Coaxial Switch Count, Eligibility Gates & Deterministic Ordering ──

test('Fix Phase 1.5–1.6: Coaxial vs normal switches (1006/1007/1005/1502 audit sample), eligibility gates, failure reasons & stable ordering', async () => {
  // 1. Audit sample: 1006, 1007, 1005, 1502 (40s, 60 FPS, ExpectedValue, Strict, initialFullUlt, Repeatable)
  const auditSc = makeBaseScenario(['1006', '1007', '1005', '1502'], {
    durationMs: 40_000,
    rotationMode: ROTATION_MODE.Repeatable,
  });
  const auditRes1 = await runMacroRotationSearch(auditSc, PACK, {
    strategy: 'standard_cycle',
    quality: 'fast',
    targetDurationMs: 40_000,
  });
  assert.ok(auditRes1.best, 'Audit sample must find an eligible best rotation');
  const auditTrace = runSimulation(auditRes1.best.scenario, PACK, { collectTrace: true });
  const traceSwitches = auditTrace.events.filter((e) => e.kind === SIM_EVENT_KIND.CharacterSwitch).length;
  const traceCoaxials = auditTrace.events.filter((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered).length;
  const auditMetric = extractCandidateEvalMetric(auditRes1.best.scenario, auditTrace);

  assert.equal(auditRes1.best.acceptedSwitches, traceSwitches, 'acceptedSwitches must match CharacterSwitch events');
  assert.equal(auditRes1.best.coaxialSwitchCount, traceCoaxials, 'coaxialSwitchCount must match COAXIAL_TRIGGERED events');
  assert.equal(auditMetric.coaxialSwitchCount, traceCoaxials, 'Batch CandidateEvalMetric must propagate coaxialSwitchCount');
  assert.ok(auditRes1.best.coaxialSwitchCount <= auditRes1.best.acceptedSwitches);

  // Deterministic fixed-score & stable-order parity across repeated runs
  const auditRes2 = await runMacroRotationSearch(auditSc, PACK, {
    strategy: 'standard_cycle',
    quality: 'fast',
    targetDurationMs: 40_000,
  });
  assert.deepEqual(
    auditRes1.candidates.map((c) => ({
      id: c.id,
      score: c.score,
      dmg: c.totalPopupDamage,
      fp: c.fingerprint,
      sw: c.acceptedSwitches,
      coax: c.coaxialSwitchCount,
    })),
    auditRes2.candidates.map((c) => ({
      id: c.id,
      score: c.score,
      dmg: c.totalPopupDamage,
      fp: c.fingerprint,
      sw: c.acceptedSwitches,
      coax: c.coaxialSwitchCount,
    })),
    'Identical inputs must produce identical scores, damages, fingerprints, and order',
  );

  // 2. Pure normal switches (zero coaxial triggers)
  const pureSwitchSc = makeBaseScenario(['1006', '1007'], {
    durationMs: 6_000,
    rotationMode: ROTATION_MODE.Single,
    switchCommands: [
      { timeMs: 1_000, toCharacterId: '1007' },
      { timeMs: 3_000, toCharacterId: '1006' },
    ],
    commands: [],
  });
  const pureSim = runSimulation(pureSwitchSc, PACK, { collectTrace: true });
  const pureMetric = extractCandidateEvalMetric(pureSwitchSc, pureSim);
  assert.equal(pureSim.metrics.acceptedSwitches, 2);
  assert.equal(pureSim.metrics.coaxialSwitchCount, 0);
  assert.equal(pureMetric.acceptedSwitches, 2);
  assert.equal(pureMetric.coaxialSwitchCount, 0);
  assert.equal(pureSim.events.filter((e) => e.kind === SIM_EVENT_KIND.CoaxialTriggered).length, 0);

  // 3. Broken cycle eligibility gate: ineligible draft must NEVER become best or enter candidates
  const syntheticBroken = {
    ...auditRes1.best,
    cycleSustainable: false,
    cycleWarningCode: 'GATE_ULTIMATE_LIQUID_INSUFFICIENT',
  };
  const brokenFailures = evaluateMacroCandidateEligibility(syntheticBroken, {
    isKillMode: false,
    enforceRepeatable: true,
    requireOffensiveAssist: false,
  });
  assert.ok(brokenFailures.some((f) => f.code === 'CYCLE_UNSUSTAINABLE'));

  // End-to-end 15s short-cycle search with initialFullUlt & optimizeEnergyLoadout=false:
  // every returned candidate MUST be strictly sustainable (any eager-Ult broken drafts filtered out!)
  const shortCycleRes = await runMacroRotationSearch(
    makeBaseScenario(['1001'], { durationMs: 15_000, rotationMode: ROTATION_MODE.Repeatable }),
    PACK,
    {
      strategy: 'standard_cycle',
      quality: 'fast',
      targetDurationMs: 15_000,
      optimizeEnergyLoadout: false,
      enforceRepeatable: true,
    },
  );
  for (const cand of shortCycleRes.candidates) {
    assert.equal(cand.cycleSustainable, true, `Unsustainable draft ${cand.id} leaked into candidates`);
    assert.equal(cand.isLegal, true);
  }
  if (shortCycleRes.best) {
    assert.equal(shortCycleRes.best.cycleSustainable, true);
  } else {
    assert.ok(shortCycleRes.failureReasons.some((r) => r.code === 'CYCLE_UNSUSTAINABLE'));
  }

  // 4. Ultra-high HP kill mode -> no eligible best/candidates, failureReasons retains TARGET_NOT_KILLED
  const ultraHpKillSc = makeBaseScenario(['1006', '1007', '1005', '1502'], {
    durationMs: 25_000,
    rotationMode: ROTATION_MODE.Kill,
    enemy: {
      enemyId: 'custom_dummy',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      maxHp: 999_999_999,
      lockOneHp: false,
    },
  });
  const ultraHpRes = await runMacroRotationSearch(ultraHpKillSc, PACK, {
    strategy: 'standard_cycle',
    quality: 'fast',
    targetDurationMs: 25_000,
  });
  assert.equal(ultraHpRes.best, null, 'Unkilled ultra-high HP drafts must NEVER be returned as best');
  assert.equal(ultraHpRes.candidates.length, 0);
  assert.ok(ultraHpRes.rejectedDraftCount >= 1);
  assert.ok(ultraHpRes.failureReasons.some((r) => r.code === 'TARGET_NOT_KILLED'));

  // 5. Kill mode with lockOneHp=true -> rejected cleanly with KILL_BLOCKED_BY_LOCK_ONE_HP
  const lockedKillRes = await runMacroRotationSearch(
    { ...ultraHpKillSc, enemy: { ...ultraHpKillSc.enemy, maxHp: 1_000, lockOneHp: true } },
    PACK,
    { strategy: 'standard_cycle', quality: 'fast', targetDurationMs: 25_000 },
  );
  assert.equal(lockedKillRes.best, null);
  assert.equal(lockedKillRes.candidates.length, 0);
  assert.ok(lockedKillRes.failureReasons.some((r) => r.code === 'KILL_BLOCKED_BY_LOCK_ONE_HP'));

  // 6. Empty roster / empty candidates
  const emptyRosterRes = await runMacroRotationSearch(makeBaseScenario([]), PACK);
  assert.equal(emptyRosterRes.best, null);
  assert.equal(emptyRosterRes.candidates.length, 0);
  assert.ok(emptyRosterRes.failureReasons.some((r) => r.code === 'EMPTY_ROSTER'));

  // 7. Dual-team mode when ONLY 1 team is feasible:
  //    (a) 5 owned characters -> insufficient for disjoint Team B
  const fullQuick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const fiveChars = ['1001', '1002', '1006', '1007', '1502'];
  const box5: PlayerBoxData = {
    ...fullQuick,
    characters: Object.fromEntries(
      Object.entries(fullQuick.characters).map(([cid, entry]) => [
        cid,
        { ...entry, owned: fiveChars.includes(cid) },
      ]),
    ),
  };
  const only5Res = await solveRosterFromBox(
    {
      mode: 'abyss_dual_team',
      box: box5,
      stageA: makeBaseScenario([], { durationMs: 24_000 }),
      stageB: makeBaseScenario([], { durationMs: 24_000 }),
      coarseTeamLimit: 4,
      refineTeamLimit: 1,
      targetDurationMs: 24_000,
      loadoutCatalog: LOADOUT_CATALOG,
      catalystCatalog: CATALYST_CATALOG,
    },
    PACK,
  );
  assert.equal(only5Res.dualTeams.length, 0);
  assert.ok(only5Res.failureReasons.some((r) => r.code === 'INSUFFICIENT_OWNED_CHARS_FOR_TEAM_B'));

  //    (b) 8+ owned chars, Stage A achievable, Stage B ultra-high-HP Kill mode -> Team A passes, Team B fails -> dualTeams=[]
  const onlyARes = await solveRosterFromBox(
    {
      mode: 'abyss_dual_team',
      box: fullQuick,
      stageA: makeBaseScenario([], { durationMs: 24_000 }),
      stageB: ultraHpKillSc,
      coarseTeamLimit: 4,
      refineTeamLimit: 1,
      targetDurationMs: 24_000,
      loadoutCatalog: LOADOUT_CATALOG,
      catalystCatalog: CATALYST_CATALOG,
    },
    PACK,
  );
  assert.ok(onlyARes.singleTeams.length >= 1, 'Team A should succeed on Stage A');
  assert.equal(onlyARes.dualTeams.length, 0, 'Ineligible Team B must never produce a dual team entry');
  assert.ok(onlyARes.failureReasons.some((r) => r.code === 'NO_FEASIBLE_TEAM_B'));
});


test('C3 gain: exact spare beats the seed, preserves reservations and replays loop and kill', async () => {
  const quick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const seed = {
    instanceId: 'a', slot: 1 as const, suitId: 1, level: 70, rarity: 5 as const, refineLevel: 5,
  };
  const spare = { ...seed, instanceId: 'z', refineLevel: 0,
    customSubStats: [{ type: 'ATK_FinalDamage_Add_Rate', value: 8000 }] };
  const box = { ...quick, mode: 'exact' as const, exactSubGears: [seed, spare] };
  const stageA = makeBaseScenario(['1001'], { rngMode: RNG_MODE.Deterministic, critPolicy: CRIT_POLICY.ForcedCrit });
  const opts = { mode: 'single_team' as const, stageA, box, constraints: { teamSize: 1, requiredCharIds: ['1001'] },
    coarseTeamLimit: 1, refineTeamLimit: 1, targetDurationMs: 30_000 };
  const solved = await solveRosterFromBox(opts, PACK);
  const best = solved.singleTeams[0]!;
  assert.ok(best, JSON.stringify(solved.failureReasons));
  assert.deepEqual(best.assignedInstances.subGearInstanceIds, ['z']);
  assert.equal(best.scenario.critPolicy, CRIT_POLICY.ExpectedValue);
  const { result, modeReport } = runRotationWithMode(best.scenario, PACK);
  assert.equal(result.metrics.totalPopupDamage, best.totalPopupDamage);
  assert.equal(modeReport.cycle?.sustainable, true);
  assert.equal(modeReport.cycle?.repeatableDps, best.repeatableDps);
  const seedRun = runSimulation({ ...best.scenario, roster: best.scenario.roster.map(r => ({
    ...r, equipment: { subs: [{ slot: seed.slot, suitId: seed.suitId, level: seed.level,
      rarity: seed.rarity, refineLevel: seed.refineLevel }] },
  })) }, PACK);
  assert.ok(best.totalPopupDamage > seedRun.metrics.totalPopupDamage);
  for (const stale of [{ ...spare, instanceId: 'y' }, { ...spare, customSubStats: [] }]) {
    assert.equal(validateScenarioAgainstBox(best.scenario, { ...box, exactSubGears: [seed, stale] },
      PACK, { assignedInstances: best.assignedInstances }).ok, false);
  }
  const kill = await solveRosterFromBox({ ...opts, stageA: { ...stageA, rotationMode: ROTATION_MODE.Kill,
    enemy: { ...stageA.enemy, maxHp: 100, lockOneHp: false } } }, PACK);
  const winner = kill.singleTeams[0]!;
  assert.ok(winner, JSON.stringify(kill.failureReasons));
  const replay = runRotationWithMode(winner.scenario, PACK);
  assert.equal(replay.result.metrics.totalPopupDamage, winner.totalPopupDamage);
  assert.equal(winner.killed, true);
  assert.equal(replay.modeReport.kill?.killed, true);
  assert.equal(replay.modeReport.kill?.killCombatMs, winner.killCombatMs);
});

test('C3 inventory: catalyst power and prerequisites are checked on the actual wearer', () => {
  const quick = createAllC0S1QuickBox(PACK, LOADOUT_CATALOG, CATALYST_CATALOG);
  const [enhancerKey, core] = Object.entries(CATALYST_CATALOG.prerequisites)[0]!;
  const enhancer = Number(enhancerKey);
  const box = { ...quick, ownedCatalystIds: [core, enhancer], reactorMaxTeamPower: 3 };
  const validate = (first: number[], second: number[], power = 3) =>
    validateScenarioAgainstBox(makeBaseScenario(['1001', '1002'], {
      reactor: { enabled: true, equippedByCharacter: { '1001': first, '1002': second } },
    }), { ...box, reactorMaxTeamPower: power }, PACK);
  assert.equal(validate([core, enhancer], []).ok, true);
  assert.ok(validate([core, enhancer], [], 2).issues.some(x => x.code === 'CATALYST_POWER_EXCEEDED'));
  assert.ok(validate([core], [enhancer]).issues.some(x => x.code === 'CATALYST_MISSING_PREREQ'));
  assert.ok(validate([core], [core]).issues.some(x => x.code === 'DUPLICATE_CATALYST'));
  assert.ok(validate([99999999], []).issues.some(x => x.code === 'UNOWNED_CATALYST'));
});
