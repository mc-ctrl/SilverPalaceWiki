/**
 * Third Independent Review — P0 Remediation Regression Suite (A01, A02, A03).
 *
 * Covers every acceptance criterion from Docs/CombatSimulatorThirdIndependentReview.md §2 & §6:
 * - A01: Attribute talent nodes (252/252 across 21 chars, zero skill nodes, §6 full-tree totals,
 *        prerequisites & level locks, cascade pruning, pool separation, panelOverrides scope,
 *        empty/partial/full parity across panel, single-hit, resonance snapshot, MC precompute,
 *        beam search preview, and JSON / #s= share-link roundtrip without saved subtotals).
 * - A02: Constellation permanent static attributes separated from conditional affixes
 *        (Rex C1/C2/C5/C6 additive Resonance PEN +8%/+15%=+23% without task-layer double-count,
 *        Cynthia II C1/C2 Liquid Absorb +30% & C3/C4 Ultimate DMG +30% Tier 2 multiplier,
 *        plus precompute parity).
 * - A03: Share-link (#s=) entry local draft protection across stale (pack_mismatch),
 *        corrupt (invalid_schema), and same-version differing (share_conflict) drafts across
 *        initial edit, undo/redo, JSON import, normal-URL reload, restore, overwrite & hashchange.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  CRIT_POLICY,
  RNG_MODE,
  buildPrecomputedSimOptions,
  buildPresetScenario,
  collectActiveConstellationPermanentAttrs,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  getCascadeRemovedTalentNodes,
  getUnlockableTalentNodeIds,
  materializeCandidateScenario,
  optimizeRotationBeamSearch,
  parseScenarioJson,
  runMonteCarloSimulation,
  runSimulation,
  summarizeTalentAttrBonuses,
  validateScenario,
  createCombatWorkerMessageHandler,
  type CombatScenario,
  type CombatShardUrlMap,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import {
  createCombatWorkbenchStore,
  type StaleDraftState,
} from '../src/components/combat-sim/store.ts';
import { CombatWorkerPoolClient } from '../src/components/combat-sim/worker-pool.ts';
import type { WorkerLike } from '../src/components/combat-sim/worker-client.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const COMBAT_DIR = path.resolve(__dirname, '..', '..', 'WikiOutput', 'combat');

const PACK = loadCombatPackFromDisk();
const CATALOG = buildCombatSimEntityCatalog();

const SHARD_URLS: CombatShardUrlMap = {
  manifest: path.join(COMBAT_DIR, 'manifest.json'),
  core: path.join(COMBAT_DIR, 'core.json'),
  affixIr: path.join(COMBAT_DIR, 'affix_ir.json'),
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

function createInProcessWorker(): WorkerLike {
  const listeners: ((ev: { data: WorkerResponse }) => void)[] = [];
  const runtime = createCombatWorkerMessageHandler({
    fetchJson: async <T>(url: string): Promise<T> =>
      JSON.parse(readFileSync(url, 'utf-8')) as T,
    postMessage: (msg) => {
      queueMicrotask(() => {
        for (const fn of listeners) fn({ data: msg });
      });
    },
  });
  return {
    addEventListener(type, cb) {
      if (type === 'message') listeners.push(cb as (ev: { data: WorkerResponse }) => void);
    },
    postMessage(req) {
      runtime.handleMessage(req as WorkerRequest);
    },
    terminate() {},
  };
}

// ── A01: Attribute Talents Data Parity (§6 21-Char Table) ────────────────────

test('A01-1: 252/252 attribute talent nodes across all 21 chars match §6 full-tree totals (zero skill nodes)', () => {
  const EXPECTED_FULL_TREE: Readonly<Record<string, Readonly<Record<string, number>>>> = {
    '1001': { ATK_Multi: 800, ATK_GravityDamage_Add_Rate: 1000, ATK_CriticalChance: 720 }, // 雾宁
    '1002': { ATK_Multi: 800, ATK_GravityDamage_Add_Rate: 1000, ATK_CriticalChance: 720 }, // 海基
    '1003': { ATK_Multi: 800, Liquid_AbsorbRate: 1500, ATK_Heal_Add_Rate: 480 }, // 法索
    '1004': { ATK_Multi: 800, ATK_FireDamage_Add_Rate: 1000, ATK_Abn_CriticalChance: 720 }, // 阿芙
    '1005': { MAXHP_Multi: 1400, Liquid_AbsorbRate: 1500 }, // 格林
    '1006': { ATK_Pursue_BreakDEF: 250, ATK_NonBreakDamage: 1400, ATK_ThunderDamage_Add_Rate: 800 }, // 劳伦
    '1007': { MAXHP_Multi: 800, Liquid_AbsorbRate: 1500, DEF_Multi: 600 }, // 尔阁
    '1008': { ATK_Multi: 800, ATK_IceDamage_Add_Rate: 1000, ATK_Abn_CriticalChance: 720 }, // 边沁
    '1009': { ATK_Pursue_BreakDEF: 250, ATK_NonBreakDamage: 1400, ATK_RadiationDamage_Add_Rate: 800 }, // 咯噔队长
    '1010': { ATK_Multi: 800, Liquid_AbsorbRate: 1500, MAXHP_Multi: 600 }, // 蓝舌
    '1011': { ATK_Pursue_BreakDEF: 250, ATK_NonBreakDamage: 1400, ATK_FireDamage_Add_Rate: 800 }, // 考狄莱
    '1013': { ATK_Multi: 1400, Liquid_AbsorbRate: 1500 }, // 梭闪
    '1014': { DEF_Multi: 1400, Liquid_AbsorbRate: 1500 }, // 菲斯
    '1016': { ATK_Multi: 1400, Liquid_AbsorbRate: 1500 }, // 古科
    '1501': { ATK_Multi: 800, ATK_FireDamage_Add_Rate: 1000, ATK_CriticalChance: 720 }, // 厄什栗
    '1502': { MAXHP_Multi: 1400, Liquid_AbsorbRate: 1500 }, // 库拉蒂
    '1503': { ATK_Multi: 800, ATK_ThunderDamage_Add_Rate: 1000, ATK_Abn_CriticalChance: 720 }, // 雷可司
    '1504': { MAXHP_Multi: 800, Liquid_AbsorbRate: 1500, ATK_Multi: 600 }, // 红蔷薇
    '1505': { ATK_Multi: 800, Liquid_AbsorbRate: 1500, MAXHP_Multi: 600 }, // 馨西亚二世
    '1507': { MAXHP_Multi: 800, Liquid_AbsorbRate: 1500, DEF_Multi: 600 }, // 摩戈
    '1509': { ATK_Pursue_BreakDEF: 250, ATK_NonBreakDamage: 1400, ATK_SilverDamage_Add_Rate: 800 }, // 汀思黎
  };

  const EXPECTED_UNLOCK_LEVELS = [1, 10, 20, 30, 40, 50, 55, 60, 65, 70, 75, 80];
  const EXPECTED_PARENTS: Readonly<Record<number, readonly number[]>> = {
    10: [5],
    11: [6],
    12: [7],
    13: [8],
    14: [9],
    15: [10],
    16: [12],
    17: [14],
  };

  const charIds = Object.keys(PACK.chars).sort();
  assert.equal(charIds.length, 21);
  let totalNodes = 0;
  let flatCount = 0;
  let pctCount = 0;

  for (const cid of charIds) {
    const shard = PACK.chars[cid]!;
    const nodes = shard.talentAttrNodes ?? [];
    assert.equal(nodes.length, 12, `Char ${cid} must have exactly 12 attribute talent nodes`);
    totalNodes += nodes.length;
    assert.deepEqual(
      nodes.map((n) => n.nodeId),
      [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
      `Char ${cid} node IDs must be strictly 6..17 (no skill nodes 1..5)`,
    );
    assert.deepEqual(
      nodes.map((n) => n.unlockLevel),
      EXPECTED_UNLOCK_LEVELS,
      `Char ${cid} unlock levels mismatch`,
    );
    for (const n of nodes) {
      assert.deepEqual(
        n.parentIds ?? [],
        EXPECTED_PARENTS[n.nodeId] ?? [],
        `Char ${cid} node #${n.nodeId} parentIds mismatch`,
      );
      if (n.isFlat) flatCount += 1;
      else pctCount += 1;
    }

    const summary = summarizeTalentAttrBonuses(nodes, nodes.map((n) => n.nodeId));
    const gotMap: Record<string, number> = {};
    for (const s of summary) gotMap[s.attr] = s.totalValue;
    assert.deepEqual(gotMap, EXPECTED_FULL_TREE[cid], `Char ${cid} §6 full-tree totals mismatch`);

    // Catalog reuses site names without empty or raw fallback keys
    const catEntry = CATALOG.characters.find((c) => c.characterId === cid);
    assert.ok(catEntry && catEntry.talentAttrNodes.length === 12);
    for (const cn of catEntry.talentAttrNodes) {
      assert.ok(cn.nameZh.length > 0 && cn.nameZh !== cn.attr, `Char ${cid} node #${cn.nodeId} missing zh name`);
      assert.ok(cn.nameEn.length > 0 && cn.nameEn !== cn.attr, `Char ${cid} node #${cn.nodeId} missing en name`);
    }
  }

  assert.equal(totalNodes, 252);
  assert.equal(pctCount, 232);
  assert.equal(flatCount, 20);
});

// ── A01: Prerequisites, Cascade Pruning, Pool Separation & Panel Overrides ───

test('A01-2: Prerequisites, level locks, cascade pruning, pool routing & panelOverrides scope', () => {
  const muninNodes = PACK.chars['1001']!.talentAttrNodes!;
  assert.deepEqual(getUnlockableTalentNodeIds(muninNodes, 1), [6]);
  assert.deepEqual(getUnlockableTalentNodeIds(muninNodes, 39), [6, 7, 8, 9]);
  assert.deepEqual(getUnlockableTalentNodeIds(muninNodes, 50), [6, 7, 8, 9, 10, 11]);
  assert.deepEqual(getUnlockableTalentNodeIds(muninNodes, 75), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.deepEqual(getUnlockableTalentNodeIds(muninNodes, 80), [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  // Passive node 5 disabled blocks #10 and cascades to #15
  assert.deepEqual(
    getUnlockableTalentNodeIds(muninNodes, 80, { passiveUnlocked: false }),
    [6, 7, 8, 9, 11, 12, 13, 14, 16, 17],
  );

  // Cascade uncheck parent #7 removes 7, 12, 16
  const all12 = getUnlockableTalentNodeIds(muninNodes, 80);
  const c7 = getCascadeRemovedTalentNodes(muninNodes, all12, { kind: 'uncheck', nodeId: 7, level: 80 });
  assert.deepEqual(c7.removed, [7, 12, 16]);
  assert.deepEqual(c7.remaining, [6, 8, 9, 10, 11, 13, 14, 15, 17]);

  // Cascade downgrade Lv.80 -> Lv.50 removes 12..17
  const cLv50 = getCascadeRemovedTalentNodes(muninNodes, all12, { kind: 'level', nextLevel: 50 });
  assert.deepEqual(cLv50.removed, [12, 13, 14, 15, 16, 17]);
  assert.deepEqual(cLv50.remaining, [6, 7, 8, 9, 10, 11]);

  // Validator rejects level-locked, missing-parent, unknown, and duplicate talent nodes
  const base = buildPresetScenario('munin-na1-na2-f22', PACK);
  const rMissingParent = validateScenario(
    { ...base, roster: [{ ...base.roster[0]!, talentNodes: [16] }] },
    PACK,
  );
  assert.equal(rMissingParent.ok, false);
  assert.ok(rMissingParent.issues.some((i) => i.code === 'TALENT_NODE_MISSING_PARENT'));

  const rLockedLv = validateScenario(
    { ...base, roster: [{ ...base.roster[0]!, level: 70, breakLevel: 6, talentNodes: [7, 12, 16] }] },
    PACK,
  );
  assert.equal(rLockedLv.ok, false);
  assert.ok(rLockedLv.issues.some((i) => i.code === 'TALENT_NODE_LOCKED_LEVEL'));

  const rUnknown = validateScenario(
    { ...base, roster: [{ ...base.roster[0]!, talentNodes: [5] }] },
    PACK,
  );
  assert.equal(rUnknown.ok, false);
  assert.ok(rUnknown.issues.some((i) => i.code === 'UNKNOWN_TALENT_NODE'));

  const rDup = validateScenario(
    { ...base, roster: [{ ...base.roster[0]!, talentNodes: [6, 6] }] },
    PACK,
  );
  assert.equal(rDup.ok, false);
  assert.ok(rDup.issues.some((i) => i.code === 'DUPLICATE_TALENT_NODE'));

  // Pool separation:
  // 1) Alf (1004) ATK_Abn_CriticalChance (+720) must NOT alter normal ATK_CriticalChance (500)
  const alfSc = buildPresetScenario('m3b-alf-shotgun', PACK);
  const alfFull = runSimulation(
    {
      ...alfSc,
      roster: [{ ...alfSc.roster[0]!, talentNodes: getUnlockableTalentNodeIds(PACK.chars['1004']!.talentAttrNodes!, 80) }],
    },
    PACK,
  );
  assert.equal(alfFull.status, 'ok');
  assert.equal(alfFull.actorPanels['1004']!.critChanceBp, 500, 'Resonance crit talent must not alter normal crit');
  assert.equal(alfFull.actorPanels['1004']!.resCritRateBp, 1220, 'Resonance crit talent must raise ATK_Abn_CriticalChance to 12.2%');

  // 2) Lorin (1006) flat ATK_Pursue_BreakDEF (+250) adds to base 100 -> 350 points
  const lorinSc = buildPresetScenario('m3a-lorin-strafe-dodge', PACK);
  const lorinEmpty = runSimulation(lorinSc, PACK);
  const lorinFull = runSimulation(
    {
      ...lorinSc,
      roster: [{ ...lorinSc.roster[0]!, talentNodes: getUnlockableTalentNodeIds(PACK.chars['1006']!.talentAttrNodes!, 80) }],
    },
    PACK,
  );
  assert.equal(lorinEmpty.actorPanels['1006']!.pursueBreakDef, 300);
  assert.equal(lorinFull.actorPanels['1006']!.pursueBreakDef, 550);
  assert.equal(lorinFull.actorPanels['1006']!.nonBreakBp, 1400);
  assert.equal(lorinFull.actorPanels['1006']!.elemDmgBp, 800);

  // 3) panelOverrides replaces ONLY filled final stats while preserving non-overridden talent stats
  const overridden = runSimulation(
    {
      ...base,
      roster: [{ ...base.roster[0]!, talentNodes: all12, panelOverrides: { ATK: 2000 } }],
    },
    PACK,
  );
  assert.equal(overridden.actorPanels['1001']!.atkRaw, 2000);
  assert.equal(overridden.actorPanels['1001']!.elemDmgBp, 1000, 'Non-overridden Gravity DMG% talent still applies');
  assert.equal(overridden.actorPanels['1001']!.critChanceBp, 1220, 'Non-overridden CRIT Rate talent still applies');
});

// ── A01: Empty / Partial / Full End-to-End Matrix ────────────────────────────

test('A01-3: Empty/partial/full tree parity across panel, single-hit, resonance, MC precompute, beam search & JSON/share roundtrip', async () => {
  const muninNodes = PACK.chars['1001']!.talentAttrNodes!;
  const all12 = getUnlockableTalentNodeIds(muninNodes, 80);
  const partial5 = [6, 7, 8, 9, 10];

  // 1. Default Munin baseline (legacy/golden preserved at 0/12 -> 200) vs partial (216) vs full (239)
  const scEmpty = buildPresetScenario('munin-na1-na2-f22', PACK);
  const scPartial: CombatScenario = {
    ...scEmpty,
    roster: [{ ...scEmpty.roster[0]!, talentNodes: partial5 }],
  };
  const scFull: CombatScenario = {
    ...scEmpty,
    roster: [{ ...scEmpty.roster[0]!, talentNodes: all12 }],
  };

  const rEmpty = runSimulation(scEmpty, PACK);
  const rPartial = runSimulation(scPartial, PACK);
  const rFull = runSimulation(scFull, PACK);

  assert.equal(rEmpty.actorPanels['1001']!.atkRaw, 535);
  assert.equal(rEmpty.actorPanels['1001']!.elemDmgBp, 0);
  assert.equal(rEmpty.actorPanels['1001']!.critChanceBp, 500);
  assert.equal(rEmpty.actorPanels['1001']!.talentNodesSelected, 0);
  assert.equal(rEmpty.actorPanels['1001']!.talentNodesTotal, 12);
  assert.deepEqual(rEmpty.damageLedger.map((d) => d.breakdown.popupDamage), [54, 34, 34, 78]);
  assert.equal(rEmpty.metrics.totalPopupDamage, 200);

  assert.equal(rPartial.actorPanels['1001']!.atkRaw, 577.8);
  assert.equal(rPartial.actorPanels['1001']!.elemDmgBp, 0);
  assert.equal(rPartial.actorPanels['1001']!.critChanceBp, 500);
  assert.equal(rPartial.actorPanels['1001']!.talentNodesSelected, 5);
  assert.equal(rPartial.metrics.totalPopupDamage, 216);

  assert.equal(rFull.actorPanels['1001']!.atkRaw, 577.8);
  assert.equal(rFull.actorPanels['1001']!.elemDmgBp, 1000);
  assert.equal(rFull.actorPanels['1001']!.critChanceBp, 1220);
  assert.equal(rFull.actorPanels['1001']!.talentNodesSelected, 12);
  assert.deepEqual(rFull.damageLedger.map((d) => d.breakdown.popupDamage), [64, 41, 41, 93]);
  assert.equal(rFull.metrics.totalPopupDamage, 239);

  // 2. Single-hit check (munin-synth-1568 without ATK panel override)
  const singleBase = buildPresetScenario('munin-synth-1568', PACK);
  const singleNoOv: CombatScenario = {
    ...singleBase,
    roster: [{ ...singleBase.roster[0]!, panelOverrides: undefined }],
  };
  const singleFull: CombatScenario = {
    ...singleNoOv,
    roster: [{ ...singleNoOv.roster[0]!, talentNodes: all12 }],
  };
  const rSingleEmpty = runSimulation(singleNoOv, PACK);
  const rSingleFull = runSimulation(singleFull, PACK);
  assert.equal(rSingleEmpty.metrics.totalPopupDamage, 54);
  assert.equal(rSingleFull.metrics.totalPopupDamage, 64);

  // 3. Resonance snapshot check (m3c-mixed-resonance-r05 with Munin ATK override cleared + full tree)
  const resBase = buildPresetScenario('m3c-mixed-resonance-r05', PACK);
  const resNoOv: CombatScenario = {
    ...resBase,
    roster: [
      { ...resBase.roster[0]!, panelOverrides: undefined },
      resBase.roster[1]!,
    ],
  };
  const resFull: CombatScenario = {
    ...resNoOv,
    roster: [
      { ...resNoOv.roster[0]!, talentNodes: all12 },
      resNoOv.roster[1]!,
    ],
  };
  const rrEmpty = runSimulation(resNoOv, PACK);
  const rrFull = runSimulation(resFull, PACK);
  assert.ok(rrFull.resonance.procs.length > 0);
  assert.ok(
    rrFull.resonance.procs[0]!.blended.atk > rrEmpty.resonance.procs[0]!.blended.atk,
    'Resonance blended ATK must reflect Munin attribute talent nodes',
  );
  assert.ok(
    rrFull.resonance.procs[0]!.blended.dmgAddRatio > rrEmpty.resonance.procs[0]!.blended.dmgAddRatio,
    'Resonance blended Gravity DMG% must reflect Munin attribute talent nodes',
  );

  // 4. Monte Carlo precompute parity (buildPrecomputedSimOptions vs direct runSimulation)
  const scFullRoll: CombatScenario = {
    ...scFull,
    rngMode: RNG_MODE.MonteCarlo1000,
    critPolicy: CRIT_POLICY.Roll,
  };
  const preOpts = buildPrecomputedSimOptions(scFullRoll, PACK);
  const directRoll = runSimulation(scFullRoll, PACK, { collectTrace: false, seedOverride: 42 });
  const preRoll = runSimulation(scFullRoll, PACK, { ...preOpts, seedOverride: 42 });
  assert.equal(preRoll.metrics.totalPopupDamage, directRoll.metrics.totalPopupDamage);
  assert.equal(preRoll.fingerprint, directRoll.fingerprint);

  const mcEmpty = runMonteCarloSimulation(
    { ...scEmpty, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
    PACK,
    200,
  );
  const mcFull = runMonteCarloSimulation(scFullRoll, PACK, 200);
  assert.ok(
    mcFull.meanDamage > mcEmpty.meanDamage * 1.18,
    `Full tree MC mean (${mcFull.meanDamage}) must exceed empty tree (${mcEmpty.meanDamage}) with ATK + Gravity + CRIT`,
  );

  // 5. Beam Search optimizer uses precomputed talent nodes & replays 1:1 identically
  const optEmpty = await optimizeRotationBeamSearch(scEmpty, PACK, {
    depth: 3,
    beamWidth: 3,
    objective: 'totalPopupDamage',
    allowSwitching: false,
    afterCommandId: null,
    maxEvaluations: 120,
  });
  const optFull = await optimizeRotationBeamSearch(scFull, PACK, {
    depth: 3,
    beamWidth: 3,
    objective: 'totalPopupDamage',
    allowSwitching: false,
    afterCommandId: null,
    maxEvaluations: 120,
  });
  assert.ok(optFull.topK.length > 0 && optEmpty.topK.length > 0);
  assert.ok(
    optFull.topK[0]!.totalPopupDamage > optEmpty.topK[0]!.totalPopupDamage,
    `Beam search top-1 with full tree (${optFull.topK[0]!.totalPopupDamage}) must beat empty tree (${optEmpty.topK[0]!.totalPopupDamage})`,
  );
  const topScenario = materializeCandidateScenario(scFull, optFull.topK[0]!);
  assert.deepEqual(topScenario.roster[0]!.talentNodes, all12);
  const replayTop = runSimulation(topScenario, PACK, { critPolicyOverride: CRIT_POLICY.ExpectedValue });
  assert.equal(replayTop.metrics.totalPopupDamage, optFull.topK[0]!.totalPopupDamage);

  // 6. JSON & #s= share-link roundtrip across empty / partial / full (no saved subtotals)
  for (const [label, sc] of [
    ['empty', scEmpty],
    ['partial', scPartial],
    ['full', scFull],
  ] as const) {
    const rawJson = JSON.stringify(sc);
    assert.ok(!rawJson.includes('talentSummary') && !rawJson.includes('talentSubtotal'));
    const parsed = parseScenarioJson(rawJson, PACK.manifest.packHash);
    assert.equal(parsed.ok, true, `${label} JSON parse failed`);
    if (!parsed.ok) continue;
    const hash = await encodeScenarioToShareHash(sc);
    const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
    assert.equal(decoded.ok, true, `${label} share decode failed`);
    if (!decoded.ok) continue;
    assert.deepEqual(decoded.scenario.roster[0]!.talentNodes, sc.roster[0]!.talentNodes);
    const rOrig = runSimulation(sc, PACK);
    const rRound = runSimulation(decoded.scenario, PACK);
    assert.equal(rRound.fingerprint, rOrig.fingerprint, `${label} share roundtrip fingerprint mismatch`);
    assert.equal(rRound.metrics.totalPopupDamage, rOrig.metrics.totalPopupDamage);
  }
});

// ── A02: Constellation Permanent Attributes vs Conditional Affixes ───────────

test('A02: Constellation permanent attributes (Rex C2/C6 Resonance PEN & Cynthia C2 Liquid / C4 Ult DMG) + precompute parity', () => {
  // 1. Audit all 21 shards: exactly 2 chars / 4 permanent attributes
  const allPerm: Array<{ cid: string; tier: number; attr: string; value: number }> = [];
  for (const [cid, shard] of Object.entries(PACK.chars)) {
    for (const entry of collectActiveConstellationPermanentAttrs(shard.constellationTiers, 6)) {
      allPerm.push({ cid, tier: entry.tier, attr: entry.attr, value: entry.value });
    }
  }
  assert.deepEqual(allPerm, [
    { cid: '1503', tier: 2, attr: 'ATK_ElementDamage_Spec', value: 800 },
    { cid: '1503', tier: 6, attr: 'ATK_ElementDamage_Spec', value: 1500 },
    { cid: '1505', tier: 2, attr: 'Liquid_AbsorbRate', value: 3000 },
    { cid: '1505', tier: 4, attr: 'ATK_UltimateDamage_Add_Rate', value: 3000 },
  ]);

  // 2. Rex (1503) C1 / C2 / C5 / C6 resonance PEN & total popup verification
  const runRex = (tier: number) => {
    const sc = buildPresetScenario('m3b-rex-hounds', PACK);
    const mod: CombatScenario = {
      ...sc,
      roster: [{ ...sc.roster[0]!, constellation: tier }],
      enemy: { ...sc.enemy, abnormalThreshold: 100, resonanceResOverride: 0.4 },
    };
    const r = runSimulation(mod, PACK, { collectTrace: true });
    const pre = runSimulation(mod, PACK, buildPrecomputedSimOptions(mod, PACK));
    assert.equal(pre.metrics.totalPopupDamage, r.metrics.totalPopupDamage, `Rex C${tier} precompute mismatch`);
    return r;
  };

  const rexC1 = runRex(1);
  const rexC2 = runRex(2);
  const rexC5 = runRex(5);
  const rexC6 = runRex(6);

  assert.equal(rexC1.actorPanels['1503']!.resPenBp, 0);
  assert.equal(rexC1.resonance.procs[0]!.blended.resPenRatio, 0);
  assert.equal(rexC1.metrics.totalPopupDamage, 5360);
  assert.equal(rexC1.actorPanels['1503']!.constellationPermanentAttrs?.length, 0);

  assert.equal(rexC2.actorPanels['1503']!.resPenBp, 800);
  assert.equal(rexC2.resonance.procs[0]!.blended.resPenRatio, 0.08);
  assert.equal(rexC2.metrics.totalPopupDamage, 5586);
  assert.equal(rexC2.actorPanels['1503']!.constellationPermanentAttrs?.length, 1);

  assert.equal(rexC5.actorPanels['1503']!.resPenBp, 800);
  assert.equal(rexC5.resonance.procs[0]!.blended.resPenRatio, 0.08);

  assert.equal(rexC6.actorPanels['1503']!.resPenBp, 2300, 'Rex C6 must sum C2 (+800) + C6 (+1500) = 2300 bp');
  assert.equal(rexC6.resonance.procs[0]!.blended.resPenRatio, 0.23);
  // B06: Uniform 4-decimal resonance scale rounding (Silver 1.560525 -> 1.5605 per Guide Table 3.2) yields 6152;
  // raw unrounded policy preserves legacy 6153.
  assert.equal(rexC6.metrics.totalPopupDamage, 6152);
  const rexC6Raw = runSimulation(
    {
      ...buildPresetScenario('m3b-rex-hounds', PACK),
      resonanceScaleRounding: 'raw',
      roster: [{ ...buildPresetScenario('m3b-rex-hounds', PACK).roster[0]!, constellation: 6 }],
      enemy: { ...buildPresetScenario('m3b-rex-hounds', PACK).enemy, abnormalThreshold: 100, resonanceResOverride: 0.4 },
    },
    PACK,
  );
  assert.equal(rexC6Raw.metrics.totalPopupDamage, 6153);
  assert.equal(rexC6.actorPanels['1503']!.constellationPermanentAttrs?.length, 2);

  // 3. Cynthia II (1505) C1 / C2 / C3 / C4 / C5 / C6 verification
  const runCynthia = (tier: number, initialPermanentLiquid?: number) => {
    const sc = buildPresetScenario('m4c-cynthia-1505', PACK);
    const mod: CombatScenario = {
      ...sc,
      roster: [
        {
          ...sc.roster[0]!,
          constellation: tier,
          ...(initialPermanentLiquid !== undefined ? { initialPermanentLiquid } : {}),
        },
      ],
    };
    const r = runSimulation(mod, PACK, { collectTrace: true });
    const pre = runSimulation(mod, PACK, buildPrecomputedSimOptions(mod, PACK));
    assert.equal(pre.metrics.totalPopupDamage, r.metrics.totalPopupDamage, `Cynthia C${tier} precompute mismatch`);
    return r;
  };

  // Start from 0 permanent liquid to observe exact Bottle + NA1..NA5 charging rate (C1 100% vs C2/C6 130%)
  const cynC1Charge = runCynthia(1, 0);
  const cynC2Charge = runCynthia(2, 0);
  const cynC6Charge = runCynthia(6, 0);
  const cynC3 = runCynthia(3);
  const cynC4 = runCynthia(4);
  const cynC6 = runCynthia(6);

  // C1 -> C2: Liquid_AbsorbRate 100% -> 130%, permanent liquid 14.9518 -> 19.4372 (incl. B02 summon & B03 bonus 916 handoff)
  assert.equal(cynC1Charge.actorPanels['1505']!.liquidAbsorbBp, 10_000);
  assert.equal(cynC1Charge.permanentLiquidByActor?.['1505'], 14.9518);
  assert.equal(cynC2Charge.actorPanels['1505']!.liquidAbsorbBp, 13_000);
  assert.equal(cynC2Charge.permanentLiquidByActor?.['1505'], 19.4372);

  // C3 -> C4: ATK_UltimateDamage_Add_Rate 0 -> 3000 bp, attack 960 tier2Mult 1.3 -> 1.6, popup 169 -> 208, total 28595 -> 29036 (+441)
  assert.equal(cynC3.actorPanels['1505']!.ultDmgBp, 0);
  assert.equal(cynC3.metrics.totalPopupDamage, 28595);
  const hit960C3 = cynC3.damageLedger.find((d) => d.attackId === 960)!;
  assert.ok(Math.abs(hit960C3.breakdown.tier2Mult - 1.3) < 1e-6);
  assert.equal(hit960C3.breakdown.popupDamage, 169);

  assert.equal(cynC4.actorPanels['1505']!.ultDmgBp, 3000);
  assert.equal(cynC4.metrics.totalPopupDamage, 29036);
  const hit960C4 = cynC4.damageLedger.find((d) => d.attackId === 960)!;
  assert.ok(Math.abs(hit960C4.breakdown.tier2Mult - 1.6) < 1e-6, `Expected C4 tier2Mult=1.6, got ${hit960C4.breakdown.tier2Mult}`);
  assert.equal(hit960C4.breakdown.popupDamage, 208);

  // C6 retains both C2 + C4 permanent attributes (post-Ult MoonFlyer summon hands off 4.5058 liquid under B02)
  assert.equal(cynC6.actorPanels['1505']!.liquidAbsorbBp, 13_000);
  assert.equal(cynC6.actorPanels['1505']!.ultDmgBp, 3000);
  assert.equal(cynC6Charge.permanentLiquidByActor?.['1505'], 19.4372);
  assert.equal(cynC6.permanentLiquidByActor?.['1505'], 4.5058);
  assert.equal(cynC6.metrics.totalPopupDamage, 29888);
});

// ── A03: Share-Link Entry Draft Protection (Stale, Corrupt, Same-Version) ────

test('A03: Valid #s= share link protects stale, corrupt & same-version differing local drafts across edit, undo, import & reload', async () => {
  const backing = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => {
      backing.set(k, v);
    },
    removeItem: (k: string) => {
      backing.delete(k);
    },
    clear: () => backing.clear(),
    key: (i: number) => Array.from(backing.keys())[i] ?? null,
    get length() {
      return backing.size;
    },
  };

  let mockHash = '';
  const hashListeners = new Set<() => void>();
  const mockWindow = {
    location: {
      origin: 'http://localhost',
      pathname: '/tools/combat-simulator/',
      search: '',
      get hash() {
        return mockHash;
      },
      set hash(v: string) {
        mockHash = v;
      },
    },
    history: {
      replaceState(_s: unknown, _t: string, url: string) {
        const idx = url.indexOf('#');
        mockHash = idx >= 0 ? url.slice(idx) : '';
      },
    },
    addEventListener(type: string, fn: () => void) {
      if (type === 'hashchange') hashListeners.add(fn);
    },
    removeEventListener(type: string, fn: () => void) {
      if (type === 'hashchange') hashListeners.delete(fn);
    },
    setTimeout,
    clearTimeout,
  };

  const g = globalThis as unknown as { localStorage?: Storage; window?: unknown };
  const prevStorage = g.localStorage;
  const prevWindow = g.window;
  g.localStorage = mockLocalStorage as unknown as Storage;
  g.window = mockWindow;

  const makeStore = () =>
    createCombatWorkbenchStore({
      poolClientFactory: (onStatusChange) =>
        new CombatWorkerPoolClient({
          maxWorkers: 1,
          workerFactory: createInProcessWorker,
          onStatusChange,
        }),
    });

  const sharedSc = buildPresetScenario('munin-na1-na2-f22', PACK);
  const sharedHash = await encodeScenarioToShareHash(sharedSc);
  const altDraftSc = buildPresetScenario('m4b-feys-1014', PACK);
  const importSc = buildPresetScenario('munin-synth-1568', PACK);

  try {
    // Case 1: Valid #s= overlaid on STALE packHash draft ('a'.repeat(64))
    const staleRaw = JSON.stringify({ ...altDraftSc, packHash: 'a'.repeat(64) });
    backing.set('sp-combat-sim-draft-v1', staleRaw);
    mockHash = sharedHash;

    const s1 = makeStore();
    await s1.init(SHARD_URLS, CATALOG);
    assert.ok(s1.staleDraftState.value !== null, 'Stale draft must be detected even when opening valid #s=');
    assert.equal(s1.staleDraftState.value.reason, 'pack_mismatch');
    assert.equal(s1.staleDraftState.value.openedFromShare, true);
    assert.equal(s1.staleDraftState.value.bannerVisible, true);
    assert.equal(s1.activePresetId.value, 'munin-na1-na2-f22', 'Shared link displays temporarily');

    // First edit (RNG toggle), undo, redo, JSON import, and keepStaleDraft + edit must NEVER overwrite localStorage!
    s1.updateScenario((prev) => ({ ...prev, critPolicy: CRIT_POLICY.ForcedCrit }));
    s1.undo();
    s1.redo();
    assert.equal(await s1.importScenarioJson(JSON.stringify(importSc)), true);
    s1.keepStaleDraft();
    s1.updateScenario((prev) => ({ ...prev, durationMs: 4500 }));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(
      backing.get('sp-combat-sim-draft-v1'),
      staleRaw,
      'Valid #s= + edits/undo/import must NEVER overwrite stale draft in localStorage',
    );
    s1.dispose();

    // Reload normal URL (no hash) -> stale draft still recoverable byte-for-byte
    mockHash = '';
    const s1Reload = makeStore();
    await s1Reload.init(SHARD_URLS, CATALOG);
    assert.equal(s1Reload.staleDraftState.value?.reason, 'pack_mismatch');
    assert.equal(s1Reload.exportStaleDraftRaw(), staleRaw);
    s1Reload.dispose();

    // Case 2: Valid #s= overlaid on CORRUPT local draft
    const corruptRaw = '{corrupt-draft-json!!!';
    backing.set('sp-combat-sim-draft-v1', corruptRaw);
    mockHash = sharedHash;

    const s2 = makeStore();
    await s2.init(SHARD_URLS, CATALOG);
    assert.equal(s2.staleDraftState.value?.reason, 'invalid_schema');
    assert.equal(s2.staleDraftState.value?.openedFromShare, true);
    assert.equal(s2.staleDraftState.value?.bannerVisible, true);
    s2.updateScenario((prev) => ({ ...prev, critPolicy: CRIT_POLICY.ForcedCrit }));
    s2.undo();
    assert.equal(await s2.importScenarioJson(JSON.stringify(importSc)), true);
    assert.equal(backing.get('sp-combat-sim-draft-v1'), corruptRaw);
    assert.equal(s2.exportStaleDraftRaw(), corruptRaw);
    s2.dispose();

    // Case 3: Valid #s= overlaid on SAME-VERSION DIFFERENT-CONTENT draft
    const sameVerRaw = JSON.stringify(altDraftSc);
    backing.set('sp-combat-sim-draft-v1', sameVerRaw);
    mockHash = sharedHash;

    const s3 = makeStore();
    await s3.init(SHARD_URLS, CATALOG);
    assert.equal(s3.staleDraftState.value?.reason, 'share_conflict');
    assert.equal(s3.staleDraftState.value?.openedFromShare, true);
    assert.equal(s3.staleDraftState.value?.bannerVisible, true);
    assert.equal(s3.activePresetId.value, 'munin-na1-na2-f22');

    // Edit, undo, import -> original same-version draft stays byte-for-byte untouched!
    s3.updateScenario((prev) => ({ ...prev, critPolicy: CRIT_POLICY.ForcedCrit }));
    s3.undo();
    assert.equal(await s3.importScenarioJson(JSON.stringify(importSc)), true);
    assert.equal(backing.get('sp-combat-sim-draft-v1'), sameVerRaw);

    // Explicit restore recovers original draft, clears #s= hash, and unlocks storage
    assert.equal(await s3.restoreProtectedDraft(), true);
    assert.equal(s3.staleDraftState.value, null);
    assert.equal(s3.activePresetId.value, 'm4b-feys-1014');
    assert.equal(mockHash, '', 'Restoring protected draft must clear #s= hash');
    s3.dispose();

    // Case 4: Same-version differing draft -> explicit overwrite saves current & resumes auto-save
    backing.set('sp-combat-sim-draft-v1', sameVerRaw);
    mockHash = sharedHash;
    const s4 = makeStore();
    await s4.init(SHARD_URLS, CATALOG);
    assert.equal(s4.staleDraftState.value?.reason, 'share_conflict');
    s4.overwriteProtectedDraftWithCurrent();
    assert.equal(s4.staleDraftState.value, null);
    assert.equal(backing.get('sp-combat-sim-draft-v1'), JSON.stringify(s4.scenario.value));
    s4.dispose();

    // Case 5: Same-version IDENTICAL draft -> no false conflict warning
    backing.set('sp-combat-sim-draft-v1', JSON.stringify(sharedSc));
    mockHash = sharedHash;
    const s5 = makeStore();
    await s5.init(SHARD_URLS, CATALOG);
    assert.equal(s5.staleDraftState.value, null);
    s5.dispose();

    // Case 6: In-tab hashchange to another #s= protects current local draft
    backing.set('sp-combat-sim-draft-v1', sameVerRaw);
    mockHash = '';
    const s6 = makeStore();
    await s6.init(SHARD_URLS, CATALOG);
    assert.equal(s6.staleDraftState.value, null);
    assert.equal(s6.activePresetId.value, 'm4b-feys-1014');
    mockHash = sharedHash;
    for (const fn of hashListeners) fn();
    await new Promise((r) => setTimeout(r, 80));
    const s6Protected = s6.staleDraftState.value as StaleDraftState | null;
    assert.equal(s6Protected?.reason, 'share_conflict');
    assert.equal(backing.get('sp-combat-sim-draft-v1'), sameVerRaw);
    s6.dispose();
  } finally {
    g.localStorage = prevStorage;
    g.window = prevWindow;
  }
});
