/**
 * Third Independent Review — Stage 2 (P1 · B01–B10) Regression Suite
 *
 * Covers every P1 acceptance criterion from Docs/CombatSimulatorThirdIndependentReview.md §3 & §4:
 * - B01: Reachable skill caps by ascension, independent Passive #5 toggle (without disabling
 *        constellation/motive affixes), TALENT_NODE_MISSING_PASSIVE validation, and C6-only
 *        Affix 99 gating on Ashley (1501) & RedRose (1504).
 * - B02: Deep motives 12042004 & 12044008 break (0..6) & refine (1..1) caps across catalog,
 *        runtime, JSON import, and share-link validation, plus same-effect peer annotation
 *        for duplicate 洞若观火之谜 (12041002/12041003).
 * - B03: Break Exploit (击破增势) dynamic breakDefLoss & stunAccumRate progression matching
 *        TheoryCrafting §4.5 (Steps 1–7, stun-decay preservation, breaking-hit pre-hit order,
 *        150% cap, weak-exit reset, per-target independence) + ExecutePreCheck execution hits
 *        (Lorin 10065004 -> 1430/1431).
 * - B05: Enemy statMode ('dummy' vs 'level_growth') exact Bandit 30001 Lv.80 stats & 2370.431
 *        HP loss, effective stat source chips, element resistance override vs shard default,
 *        and accurate 12-enemy (8 Boss / 3 Elite / 1 Normal) + Custom Dummy catalog metadata.
 * - B06 & B07: Store URL hash sync on import/reload, Undo/Redo preset & modified state sync,
 *        recursive whitelist public share/export stripping memo tags at all depths, safe query
 *        string stripping auditMarker while preserving lang, and separate raw backup export.
 * - B08 & B09: Zero engineering-leak verification across all 33 presets' events/warnings,
 *        actionable F21->F22 rejection guidance, multi-target hit attribution (#8/#9/#10,
 *        sourceAttr, targetSummaries), and A/B diff exact 1-based seq (#5) + natural translation.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CLOCK_MODE,
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  CRIT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  SIM_EVENT_KIND,
  buildCompactEventRows,
  buildPresetScenario,
  buildWorkerRunPayload,
  decodeScenarioFromShareHash,
  deriveEnemyGrowthStats,
  diffSimulationRuns,
  encodeScenarioToShareHash,
  getMaxReachableSkillLevelForBreak,
  getValidMotiveBreakLevels,
  getValidMotiveRefineLevels,
  parseScenarioJson,
  runSimulation,
  sanitizeScenarioForPublicShare,
  validateScenario,
  type CombatScenario,
  type CombatShardUrlMap,
  type EventDetailPayload,
  type WorkerRunPayload,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import {
  buildRejectionGuidance,
  formatEventOutcomeHuman,
  formatSimulationWarningHuman,
  formatSourceAttrLabel,
  formatTraceDiffHuman,
  formatValidationIssueHuman,
  type FormatterContext,
} from '../src/components/combat-sim/eventFormatters.ts';
import { createCombatWorkbenchStore } from '../src/components/combat-sim/store.ts';
import type { CombatWorkerPoolClient, PackReadyMeta } from '../src/components/combat-sim/worker-client.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';

const PACK = loadCombatPackFromDisk();
const CATALOG = buildCombatSimEntityCatalog();

function createMockPoolClient(): CombatWorkerPoolClient {
  let nextRunId = 1;
  const resultsByRunId = new Map<number, ReturnType<typeof runSimulation>>();
  const meta: PackReadyMeta = {
    packHash: PACK.manifest.packHash,
    schemaVersion: PACK.manifest.schemaVersion,
    gameBuild: PACK.manifest.gameBuild,
    rulesVersion: PACK.manifest.rulesVersion,
    charIds: Object.keys(PACK.chars),
    enemyIds: Object.keys(PACK.enemies),
    fidelityRegistry: PACK.manifest.fidelityRegistry,
  };
  return {
    getPoolStatus: () => ({
      maxWorkers: 1,
      activeWorkers: 1,
      auxWorkersAlive: 0,
      degradedToSingle: false,
      lastJobWorkerCount: 1,
    }),
    initPack: async () => meta,
    validateScenario: async (scenario: CombatScenario) => {
      const rep = validateScenario(scenario, PACK);
      return { ok: rep.ok, issues: rep.issues };
    },
    run: async (
      scenario: CombatScenario,
      opts?: { readonly compareScenario?: CombatScenario | null; readonly compareLabel?: string },
    ): Promise<WorkerRunPayload> => {
      const runId = nextRunId++;
      const res = runSimulation(scenario, PACK, { collectTrace: true });
      resultsByRunId.set(runId, res);
      let abComparison: WorkerRunPayload['abComparison'] = null;
      if (opts?.compareScenario) {
        const baseRes = runSimulation(opts.compareScenario, PACK, { collectTrace: true });
        const diff = diffSimulationRuns(baseRes, res);
        abComparison = {
          label: opts.compareLabel ?? 'A vs B',
          baselineFingerprint: baseRes.fingerprint,
          baselineMetrics: baseRes.metrics,
          deltaPopupDamage: res.metrics.totalPopupDamage - baseRes.metrics.totalPopupDamage,
          deltaDps: res.metrics.dps - baseRes.metrics.dps,
          deltaHitStops: res.metrics.hitStopCount - baseRes.metrics.hitStopCount,
          diff,
        };
      }
      return buildWorkerRunPayload(
        runId,
        scenario,
        PACK,
        res,
        1,
        null,
        abComparison,
      ).payload;
    },
    getEventDetail: async (runId: number, seq: number): Promise<EventDetailPayload | null> => {
      const res = resultsByRunId.get(runId);
      if (!res) return null;
      const idx = res.events.findIndex((e) => e.seq === seq);
      if (idx < 0) return null;
      const event = res.events[idx]!;
      const damageEntry = res.damageLedger.find((d) => d.eventSeq === seq) ?? null;
      const neighbors = res.events.slice(Math.max(0, idx - 3), Math.min(res.events.length, idx + 4));
      return { runId, event, damageEntry, neighbors };
    },
    cancelActiveJobs: () => {},
    dispose: () => {},
  } as unknown as CombatWorkerPoolClient;
}

test('B01: Reachable skill caps, disjoint affix sources, independent Passive #5 & C6-only Affix 99', () => {
  // 1) Reachable base skill cap per ascension 0..6
  assert.deepEqual(
    [0, 1, 2, 3, 4, 5, 6].map((b) => getMaxReachableSkillLevelForBreak(b)),
    [1, 1, 3, 5, 7, 9, 10],
  );

  // 2) All 21 character shards partition shard.affixIds disjointly & completely
  for (const [cid, shard] of Object.entries(PACK.chars)) {
    const innate = shard.innateAffixIds ?? [];
    const passive = shard.passiveAffixIds ?? [];
    const constIds = (shard.constellationTiers ?? []).flatMap((t) => t.affixIds ?? []);
    const allParts = [...innate, ...passive, ...constIds];
    assert.equal(
      new Set(allParts).size,
      allParts.length,
      `Char ${cid} has overlapping affix sources across innate/passive/constellation`,
    );
    assert.deepEqual(
      [...new Set(allParts)].sort(),
      [...new Set(shard.affixIds)].sort(),
      `Char ${cid} affix sources must exactly cover shard.affixIds`,
    );
  }

  // 3) Munin Lv.1 Break 0 with passiveUnlocked: false suppresses passive 4201 WITHOUT disabling C3/motive
  const muninC3 = buildPresetScenario('munin-c3-510013', PACK);
  const muninWithPassive: CombatScenario = {
    ...muninC3,
    roster: [
      {
        ...muninC3.roster[0]!,
        level: 1,
        breakLevel: 0,
        constellation: 3,
        passiveUnlocked: true,
        motive: { motiveId: 12041002, level: 80, breakLevel: 6, refineLevel: 1 },
      },
    ],
  };
  const muninNoPassive: CombatScenario = {
    ...muninWithPassive,
    roster: [{ ...muninWithPassive.roster[0]!, passiveUnlocked: false }],
  };
  const resWithPassive = runSimulation(muninWithPassive, PACK, { collectTrace: true });
  const resNoPassive = runSimulation(muninNoPassive, PACK, { collectTrace: true });
  assert.ok(
    resWithPassive.events.some((e) => e.kind === SIM_EVENT_KIND.AffixTriggered && e.detail?.includes('affix=4201 ')),
    'Passive 4201 must trigger when passiveUnlocked !== false',
  );
  assert.ok(
    !resNoPassive.events.some((e) => e.kind === SIM_EVENT_KIND.AffixTriggered && e.detail?.includes('affix=4201 ')),
    'Passive 4201 must NOT trigger when passiveUnlocked === false',
  );
  assert.ok(
    resNoPassive.events.some((e) => e.kind === SIM_EVENT_KIND.AffixTriggered && e.detail?.includes('affix=510013')),
    'Constellation C3 affix 510013 must remain active when only Passive #5 is disabled',
  );
  assert.ok(
    resNoPassive.events.some((e) => e.kind === SIM_EVENT_KIND.AffixTriggered && e.detail?.includes('affix=7116')),
    'Motive 12041002 R1 affix 7116 must remain active when only Passive #5 is disabled',
  );

  // 4) Node 10 depends on Passive #5 -> rejected if passiveUnlocked === false
  const badTalent: CombatScenario = {
    ...muninC3,
    roster: [{ ...muninC3.roster[0]!, level: 80, passiveUnlocked: false, talentNodes: [10] }],
  };
  const badRep = validateScenario(badTalent, PACK);
  assert.equal(badRep.ok, false);
  assert.ok(badRep.issues.some((i) => i.code === 'TALENT_NODE_MISSING_PASSIVE'));

  // 5) Ashley (1501) and RedRose (1504): Affix 99 strictly C6-only across C0..C6
  for (const presetId of ['m4c-ashley-1501', 'm4b-redrose-1504'] as const) {
    const baseSc = buildPresetScenario(presetId, PACK);
    for (let c = 0; c <= 6; c++) {
      const sc: CombatScenario = {
        ...baseSc,
        roster: [{ ...baseSc.roster[0]!, constellation: c }],
      };
      const r = runSimulation(sc, PACK, { collectTrace: true });
      const has99 = r.events.some(
        (e) => e.kind === SIM_EVENT_KIND.AffixTriggered && e.detail?.includes('affix=99 '),
      );
      assert.equal(has99, c === 6, `${presetId} at C${c}: expected Affix 99 active=${c === 6}, got ${has99}`);
    }
  }
});

test('B02: Deep motives 12042004 & 12044008 cap intersection across runtime/JSON/share + duplicate peer hint', async () => {
  for (const mid of [12042004, 12044008]) {
    const coreM = PACK.core.motives[String(mid)];
    assert.ok(coreM, `Missing motive ${mid} in core.json`);
    assert.equal(coreM.maxBreakLevel, 6);
    assert.equal(coreM.maxRefineLevel, 1);
    assert.equal(coreM.refineScales.length, 1);
    assert.deepEqual(Object.keys(coreM.affixByRefine ?? {}), ['1']);
  }
  assert.deepEqual([...getValidMotiveBreakLevels(80, 6)], [6]);
  assert.deepEqual([...getValidMotiveBreakLevels(80, 7)], [6, 7]);
  assert.deepEqual([...getValidMotiveRefineLevels(1)], [1]);
  assert.deepEqual([...getValidMotiveRefineLevels(5)], [1, 2, 3, 4, 5]);

  // Lorin with 12042004 at Lv.80 Break 6 Refine 1 -> exact ATK 710.5625
  const lorinBase = buildPresetScenario('m3a-lorin-strafe-dodge', PACK);
  const lorinOk: CombatScenario = {
    ...lorinBase,
    roster: [
      {
        ...lorinBase.roster[0]!,
        panelOverrides: undefined,
        motive: { motiveId: 12042004, level: 80, breakLevel: 6, refineLevel: 1 },
      },
    ],
  };
  const lorinRes = runSimulation(lorinOk, PACK, { collectTrace: true });
  assert.equal(lorinRes.status, 'ok');
  assert.equal(lorinRes.actorPanels['1006']!.atkRaw, 710.5625);

  // Ashley with 12044008 at Lv.80 Break 6 Refine 1 -> exact ATK 907.8075
  const ashleyBase = buildPresetScenario('m4c-ashley-1501', PACK);
  const ashleyOk: CombatScenario = {
    ...ashleyBase,
    roster: [
      {
        ...ashleyBase.roster[0]!,
        panelOverrides: undefined,
        motive: { motiveId: 12044008, level: 80, breakLevel: 6, refineLevel: 1 },
      },
    ],
  };
  const ashleyRes = runSimulation(ashleyOk, PACK, { collectTrace: true });
  assert.equal(ashleyRes.status, 'ok');
  assert.equal(ashleyRes.actorPanels['1501']!.atkRaw, 907.8075);

  // Break 7 and Refine 5 rejected identically by direct validation, JSON import, and share link
  const illegalBreak: CombatScenario = {
    ...lorinOk,
    roster: [{ ...lorinOk.roster[0]!, motive: { motiveId: 12042004, level: 80, breakLevel: 7, refineLevel: 1 } }],
  };
  const illegalRefine: CombatScenario = {
    ...lorinOk,
    roster: [{ ...lorinOk.roster[0]!, motive: { motiveId: 12042004, level: 80, breakLevel: 6, refineLevel: 5 } }],
  };
  for (const [badSc, expectedCode] of [
    [illegalBreak, 'MOTIVE_BREAK_EXCEEDS_MAX'],
    [illegalRefine, 'MOTIVE_REFINE_EXCEEDS_MAX'],
  ] as const) {
    const directRep = validateScenario(badSc, PACK);
    assert.equal(directRep.ok, false);
    assert.ok(directRep.issues.some((i) => i.code === expectedCode));

    const parsed = parseScenarioJson(JSON.stringify(badSc), PACK.manifest.packHash);
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      const jsonRep = validateScenario(parsed.scenario, PACK);
      assert.equal(jsonRep.ok, false);
      assert.ok(jsonRep.issues.some((i) => i.code === expectedCode));
    }

    const hash = await encodeScenarioToShareHash(badSc);
    const decoded = await decodeScenarioFromShareHash(hash, PACK.manifest.packHash);
    assert.equal(decoded.ok, true);
    if (decoded.ok) {
      const shareRep = validateScenario(decoded.scenario, PACK);
      assert.equal(shareRep.ok, false);
      assert.ok(shareRep.issues.some((i) => i.code === expectedCode));
    }
  }

  // Catalog marks duplicate 洞若观火之谜 (12041002 & 12041003) as same-effect peers
  const muninEntry = CATALOG.characters.find((c) => c.characterId === '1001')!;
  const m1002 = muninEntry.motives.find((m) => m.motiveId === 12041002);
  const m1003 = muninEntry.motives.find((m) => m.motiveId === 12041003);
  assert.ok(m1002 && m1003);
  assert.deepEqual([...(m1002.sameEffectPeerIds ?? [])], [12041003]);
  assert.deepEqual([...(m1003.sameEffectPeerIds ?? [])], [12041002]);
});

test('B03: Break Exploit (§4.5 7-step lifecycle, decay retention, cap, weak reset, multi-target & ExecutePreCheck)', () => {
  // Custom stat label uses official 击破增势
  const statOpt = CATALOG.equipment.customStats.find((o) => o.type === 'ATK_Pursue_BreakDEF');
  assert.ok(statOpt);
  assert.equal(statOpt.labelZh, '击破增势 (点)');

  const lorinFullTalentNodes = PACK.chars['1006']!.talentAttrNodes!.map((n) => n.nodeId);
  const mkLorinScenario = (opts: {
    durationMs: number;
    maxStun: number;
    staticWeakenDurationMs?: number;
    breakDefLoss?: number;
    stunned?: boolean;
    talentNodes?: readonly number[];
    extraRatesBp?: Readonly<Record<string, number>>;
    resourcePolicy?: CombatScenario['resourcePolicy'];
    commands: CombatScenario['commands'];
    extraTargets?: CombatScenario['extraTargets'];
  }): CombatScenario => ({
    schemaVersion: PACK.manifest.schemaVersion,
    packHash: PACK.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    durationMs: opts.durationMs,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 1,
    ...(opts.resourcePolicy ? { resourcePolicy: opts.resourcePolicy } : {}),
    roster: [
      {
        characterId: '1006',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
        talentNodes: opts.talentNodes,
        extraRatesBp: opts.extraRatesBp,
        disableDefaultAffixes: true,
        panelOverrides: { ATK: 2000 },
        initialTags: [402],
        initialPermanentLiquid: 120,
      },
    ],
    enemy: {
      enemyId: '30001',
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 950,
      elementResOverride: 0,
      resonanceResOverride: 0,
      normalDmgRedOverride: 0,
      maxStunOverride: opts.maxStun,
      staticWeakenDurationMsOverride: opts.staticWeakenDurationMs ?? 5000,
      abnormalThreshold: 100_000,
      breakDefLoss: opts.breakDefLoss,
      stunned: opts.stunned,
      enableAutoAttacks: false,
    },
    extraTargets: opts.extraTargets,
    commands: opts.commands,
  });

  // Steps 1 + 4: NA1 advances dual mults to 1.00375833; waiting 25s decays stun to 0 while dual mults persist!
  const step1And4 = runSimulation(
    mkLorinScenario({
      durationMs: 25_000,
      maxStun: 8000,
      talentNodes: lorinFullTalentNodes,
      commands: [
        {
          id: 'na1',
          characterId: '1006',
          skillId: '10061011',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  assert.equal(step1And4.status, 'ok');
  assert.equal(step1And4.actorPanels['1006']!.pursueBreakDef, 550);
  assert.equal(step1And4.enemyState.poise.currentStun, 0, 'Stun must decay back to 0 after 25s');
  assert.ok(
    Math.abs((step1And4.targetSummaries[0]!.finalBreakDefLoss ?? 0) - 1.00375833) < 1e-7,
    `Expected breakDefLoss 1.00375833 after NA1 + 25s decay, got ${step1And4.targetSummaries[0]!.finalBreakDefLoss}`,
  );
  assert.ok(
    Math.abs((step1And4.targetSummaries[0]!.finalStunAccumRate ?? 0) - 1.00375833) < 1e-7,
    'stunAccumRate must persist alongside breakDefLoss after stun decay',
  );

  // Steps 5 & 6: Exact §4.5 pure setup (ATK=2000, Break Exploit=550, DEF=950 -> 2853 / 1321):
  // Ult breaks enemy at 128% -> breaking hit settles at 2853/1321 while banking +6.875% -> 134.875%,
  // stunned follow-up Ult settles at 2853/1321 while advancing to 141.750%!
  const step5And6 = runSimulation(
    mkLorinScenario({
      durationMs: 25_000,
      maxStun: 1000,
      staticWeakenDurationMs: 25_000,
      breakDefLoss: 1.28,
      extraRatesBp: { ATK_Pursue_BreakDEF: 250 },
      resourcePolicy: RESOURCE_POLICY.FreeSandbox,
      commands: [
        {
          id: 'ult1',
          characterId: '1006',
          skillId: '10063001',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
        {
          id: 'ult2',
          characterId: '1006',
          skillId: '10063001',
          anchor: { type: 'world', timeMs: 19_000 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  const ultHits = step5And6.damageLedger.filter((d) => d.attackId === 1428);
  assert.equal(ultHits.length, 2, 'Expected both Ults to settle hit 1428');
  assert.equal(ultHits[0]!.breakdown.popupDamage, 2853, 'Breaking Ult must settle with pre-hit state (2853)');
  assert.equal(ultHits[1]!.breakdown.popupDamage, 2853, 'Stunned Normal Ult must still settle at 2853');
  assert.ok(
    Math.abs((step5And6.targetSummaries[0]!.finalBreakDefLoss ?? 0) - 1.4175) < 1e-6,
    `Expected 1.28 + 2*0.06875 = 1.4175, got ${step5And6.targetSummaries[0]!.finalBreakDefLoss}`,
  );
  const thunderGauge = step5And6.resonance.remainingGauges[0]?.gauges['Thunder']?.current;
  assert.equal(thunderGauge, 2642, 'Normal Direct Ults must inject 2 × 1321 = 2642 without stun multiplier');

  // Step 7: Cap at 150% AND reset to 100% on EnemyWeakExit + per-target independence
  const stepCapAndReset = runSimulation(
    mkLorinScenario({
      durationMs: 12_000,
      maxStun: 1000,
      staticWeakenDurationMs: 3000,
      breakDefLoss: 1.48,
      extraTargets: [{ targetId: 'target_2', label: 'Target 2', defenseOverride: 950 }],
      commands: [
        {
          id: 'ult1',
          characterId: '1006',
          skillId: '10063001',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  assert.ok(
    stepCapAndReset.events.some((e) => e.kind === SIM_EVENT_KIND.EnemyWeakExit),
    'Expected EnemyWeakExit to fire within 12s',
  );
  assert.equal(stepCapAndReset.targetSummaries[0]!.finalBreakDefLoss, 1.0, 'breakDefLoss must reset to 1.0 on WeakExit');
  assert.equal(stepCapAndReset.targetSummaries[0]!.finalStunAccumRate, 1.0, 'stunAccumRate must reset to 1.0 on WeakExit');
  assert.equal(stepCapAndReset.targetSummaries[1]!.finalBreakDefLoss, 1.0, 'Unstruck Target 2 remains independent at 1.0');

  // Multi-target independence while Target 1 is still active (before WeakExit)
  const multiIndep = runSimulation(
    mkLorinScenario({
      durationMs: 3000,
      maxStun: 8000,
      extraRatesBp: { ATK_Pursue_BreakDEF: 250 },
      extraTargets: [{ targetId: 'target_2', label: 'Target 2', defenseOverride: 950 }],
      commands: [
        {
          id: 'ult_t1',
          characterId: '1006',
          skillId: '10063001',
          targetId: 'enemy:30001',
          anchor: { type: 'world', timeMs: 0 },
          contactPolicy: CONTACT_POLICY.FirstValidFrame,
        },
      ],
    }),
    PACK,
    { collectTrace: true },
  );
  assert.ok(Math.abs((multiIndep.targetSummaries[0]!.finalBreakDefLoss ?? 0) - 1.06875) < 1e-6);
  assert.equal(multiIndep.targetSummaries[1]!.finalBreakDefLoss, 1.0);

  // Lorin Execution 10065004 (ExecutePreCheck): NA1 breaks enemy -> Execution enters State4 -> State2 -> hits 1430 & 1431
  const runExec = (talentNodes: readonly number[]) =>
    runSimulation(
      mkLorinScenario({
        durationMs: 10_000,
        maxStun: 1,
        staticWeakenDurationMs: 10_000,
        talentNodes,
        commands: [
          {
            id: 'c1',
            characterId: '1006',
            skillId: '10061011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
          {
            id: 'c2',
            characterId: '1006',
            skillId: '10065004',
            anchor: { type: 'world', timeMs: 4100 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      }),
      PACK,
      { collectTrace: true },
    );
  const execBase = runExec([]); // Break Exploit = 300
  const execFull = runExec(lorinFullTalentNodes); // Break Exploit = 550
  const execHitsBase = execBase.damageLedger.filter((d) => d.attackId === 1430 || d.attackId === 1431);
  const execHitsFull = execFull.damageLedger.filter((d) => d.attackId === 1430 || d.attackId === 1431);
  assert.deepEqual(
    execHitsBase.map((d) => d.attackId),
    [1430, 1431],
    'Lorin execution 10065004 must pass ExecutePreCheck and settle Pursuit hits 1430 & 1431',
  );
  assert.ok(
    !execBase.issues.some((i) => i.message.includes('ExecutePreCheck')),
    'Handled ExecutePreCheck should no longer emit a partial-model warning',
  );
  assert.ok(
    execHitsFull[0]!.breakdown.finalDamageRaw > execHitsBase[0]!.breakdown.finalDamageRaw,
    `Higher Break Exploit (550 vs 300) must increase Pursuit execution damage (${execHitsFull[0]!.breakdown.finalDamageRaw} > ${execHitsBase[0]!.breakdown.finalDamageRaw})`,
  );
});

test('B05: Enemy level_growth mode (Bandit 30001 Lv.80 = 34612.2936 / 804.8238 / 1000 & 2370.431 HP loss) + sources', () => {
  const banditShard = PACK.enemies['30001']!;
  assert.equal(banditShard.growthTableId, 101);
  const table101 = PACK.core.enemyGrowthTables?.['101'];
  assert.ok(table101 && table101.length === 120);
  const derived80 = deriveEnemyGrowthStats(banditShard.baseStats, table101, 80);
  assert.ok(derived80);
  assert.equal(derived80.hp, 34612.2936);
  assert.equal(derived80.atk, 804.8238);
  assert.equal(derived80.def, 1000);

  // enemy-30001-counter: dummy (485.971) vs level_growth (2370.431)
  const counterSc = buildPresetScenario('enemy-30001-counter', PACK);
  const dummyRes = runSimulation(counterSc, PACK, { collectTrace: true });
  const growthRes = runSimulation(
    { ...counterSc, enemy: { ...counterSc.enemy, statMode: 'level_growth' } },
    PACK,
    { collectTrace: true },
  );
  assert.equal(dummyRes.playerSurvival['1001']!.actualHpLoss, 485.971);
  assert.equal(growthRes.playerSurvival['1001']!.actualHpLoss, 2370.431);
  assert.equal(dummyRes.enemyEffectiveStats?.atkSource, 'dummy');
  assert.equal(growthRes.enemyEffectiveStats?.atkSource, 'growth');
  assert.equal(growthRes.enemyEffectiveStats?.maxHp, 34612.2936);
  assert.equal(growthRes.enemyEffectiveStats?.atk, 804.8238);

  // Resistance override vs shard default: 200 -> 180 -> 100 + accurate effective source chips
  const muninBase = buildPresetScenario('munin-na1-na2-f22', PACK);
  const res0 = runSimulation(muninBase, PACK, { collectTrace: true });
  const resDefault = runSimulation(
    { ...muninBase, enemy: { ...muninBase.enemy, elementResOverride: undefined } },
    PACK,
    { collectTrace: true },
  );
  const res50 = runSimulation(
    { ...muninBase, enemy: { ...muninBase.enemy, elementResOverride: 0.5 } },
    PACK,
    { collectTrace: true },
  );
  assert.equal(res0.metrics.totalPopupDamage, 200);
  assert.equal(resDefault.metrics.totalPopupDamage, 180);
  assert.equal(res50.metrics.totalPopupDamage, 100);
  assert.equal(res50.enemyEffectiveStats?.elementResistances['Gravity']?.value, 0.5);
  assert.equal(res50.enemyEffectiveStats?.elementResistances['Gravity']?.source, 'override');
  assert.equal(res50.enemyEffectiveStats?.elementResistances['Gravity']?.shardDefault, 0.1);
  assert.equal(resDefault.enemyEffectiveStats?.elementResistances['Gravity']?.value, 0.1);
  assert.equal(resDefault.enemyEffectiveStats?.elementResistances['Gravity']?.source, 'shard');

  // Catalog breakdown: 12 real enemies (8 Boss, 3 Elite, 1 Normal) + 1 Custom Dummy
  const realEnemies = CATALOG.enemies.filter((e) => !e.isCustomDummy);
  assert.equal(realEnemies.length, 12);
  assert.equal(realEnemies.filter((e) => e.isBoss).length, 8);
  assert.equal(realEnemies.filter((e) => !e.isBoss && e.monsterType === 'Elite').length, 3);
  assert.equal(realEnemies.filter((e) => !e.isBoss && e.monsterType !== 'Elite').length, 1);
  assert.ok(!COMBAT_SIM_STRINGS.zh.pageSubtitle.includes('12 Boss'));
  assert.ok(COMBAT_SIM_STRINGS.zh.pageSubtitle.includes('8 首领'));
});

test('B06 & B07: Import/reload/Undo sync, sanitized share/export stripping memo & safe query params', async () => {
  const backing = new Map<string, string>();
  const mockLocalStorage = {
    getItem: (k: string) => backing.get(k) ?? null,
    setItem: (k: string, v: string) => void backing.set(k, v),
    removeItem: (k: string) => void backing.delete(k),
  };
  let copiedClipboard = '';
  const mockLocation = {
    origin: 'https://example.test',
    pathname: '/tools/combat-simulator/',
    search: '?lang=zh&auditMarker=ONLY_TEST',
    hash: '',
  };
  const mockWindow = {
    location: mockLocation,
    history: {
      replaceState(_s: unknown, _t: string, url: string) {
        const hashIdx = url.indexOf('#');
        const qIdx = url.indexOf('?');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
        if (qIdx >= 0) {
          mockLocation.search = hashIdx >= 0 ? url.slice(qIdx, hashIdx) : url.slice(qIdx);
        } else {
          mockLocation.search = '';
        }
      },
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout: () => 0,
    clearTimeout: () => {},
  };
  const mockNavigator = {
    clipboard: {
      writeText: async (text: string) => {
        copiedClipboard = text;
      },
    },
  };
  const prevWin = (globalThis as Record<string, unknown>).window;
  const prevLS = (globalThis as Record<string, unknown>).localStorage;
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  (globalThis as Record<string, unknown>).window = mockWindow;
  (globalThis as Record<string, unknown>).localStorage = mockLocalStorage;
  Object.defineProperty(globalThis, 'navigator', { value: mockNavigator, configurable: true });

  const urls: CombatShardUrlMap = {
    manifest: '/m.json',
    core: '/c.json',
    affixIr: '/a.json',
    chars: {},
    enemies: {},
  };

  try {
    const store = createCombatWorkbenchStore({ poolClientFactory: () => createMockPoolClient() });
    await store.init(urls, CATALOG);
    assert.equal(store.activePresetId.value, 'munin-na1-na2-f22');
    assert.equal(store.isPresetModified.value, false);

    // 1) Switch to munin-synth-1568 -> Undo restores activePresetId back to munin-na1-na2-f22!
    store.selectPreset('munin-synth-1568');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.activePresetId.value, 'munin-synth-1568');
    store.undo();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.activePresetId.value, 'munin-na1-na2-f22');
    assert.equal(store.isPresetModified.value, false);
    store.redo();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.activePresetId.value, 'munin-synth-1568');

    // 2) Modify preset -> marked as modified, then Undo clears modified flag
    store.updateScenario((prev) => ({ ...prev, durationMs: prev.durationMs + 500 }));
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.activePresetId.value, '__custom__');
    assert.equal(store.basePresetId.value, 'munin-synth-1568');
    assert.equal(store.isPresetModified.value, true);
    store.undo();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(store.activePresetId.value, 'munin-synth-1568');
    assert.equal(store.isPresetModified.value, false);

    // 3) Copy share link on ?lang=zh&auditMarker=ONLY_TEST -> strips auditMarker, keeps lang=zh
    await store.copyShareLink();
    assert.ok(copiedClipboard.includes('?lang=zh#s='), `Expected ?lang=zh#s= in ${copiedClipboard}`);
    assert.ok(!copiedClipboard.includes('auditMarker'), 'Share link must strip auditMarker query param');
    assert.ok(mockLocation.hash.startsWith('#s='));

    // 4) Import JSON with 3 memo fields + ATK 3000 -> clears old #s=, computes 299, strips memos from export & share!
    const synthSc = buildPresetScenario('munin-synth-1568', PACK);
    const taggedRaw = JSON.stringify({
      ...synthSc,
      memo: 'ROOT_SECRET_MEMO',
      roster: [{ ...synthSc.roster[0]!, panelOverrides: { ATK: 3000 }, memo: 'ROSTER_MEMO' }],
      enemy: { ...synthSc.enemy, memo: 'ENEMY_SECRET_MEMO' },
      commands: [{ ...synthSc.commands[0]!, memo: 'CMD_SECRET_MEMO' }],
    });
    const okImport = await store.importScenarioJson(taggedRaw);
    assert.equal(okImport, true);
    assert.equal(store.runResult.value?.metrics.totalPopupDamage, 299);
    assert.equal(mockLocation.hash, '', 'Import must clear stale #s= hash so reload cannot revert');

    const exportedPublic = store.exportScenarioJson();
    assert.ok(!exportedPublic.includes('ROOT_SECRET_MEMO'));
    assert.ok(!exportedPublic.includes('ROSTER_MEMO'));
    assert.ok(!exportedPublic.includes('ENEMY_SECRET_MEMO'));
    assert.ok(!exportedPublic.includes('CMD_SECRET_MEMO'));
    assert.ok(store.exportRawBackupJson()?.includes('ROOT_SECRET_MEMO'), 'Separate raw backup retains original file');

    await store.copyShareLink();
    const hashAfterImport = copiedClipboard.slice(copiedClipboard.indexOf('#'));
    const decodedAfter = await decodeScenarioFromShareHash(hashAfterImport, PACK.manifest.packHash);
    assert.equal(decodedAfter.ok, true);
    if (decodedAfter.ok) {
      const decStr = JSON.stringify(decodedAfter.scenario);
      assert.ok(!decStr.includes('SECRET_MEMO'), 'Share link must never carry memo fields');
      assert.equal(decodedAfter.scenario.roster[0]!.panelOverrides?.ATK, 3000);
    }

    // Simulate reload on cleared hash -> restores 299 (NOT old 166!)
    mockLocation.hash = '';
    const storeReloaded = createCombatWorkbenchStore({ poolClientFactory: () => createMockPoolClient() });
    await storeReloaded.init(urls, CATALOG);
    assert.equal(storeReloaded.runResult.value?.metrics.totalPopupDamage, 299);

    // Direct sanitizeScenarioForPublicShare preserves all legitimate parameters
    const cleaned = sanitizeScenarioForPublicShare(JSON.parse(taggedRaw) as CombatScenario);
    assert.equal(cleaned.roster[0]!.panelOverrides?.ATK, 3000);
    assert.ok(!JSON.stringify(cleaned).includes('MEMO'));
  } finally {
    (globalThis as Record<string, unknown>).window = prevWin;
    (globalThis as Record<string, unknown>).localStorage = prevLS;
    if (prevNav) Object.defineProperty(globalThis, 'navigator', prevNav);
  }
});

test('B08 & B09: Zero engineering-token leaks across all 33 presets, F21->F22 jump, multi-target & A/B seq #5', () => {
  const forbiddenUiPatterns = [
    /\bANConfig\w*/i,
    /\batom=\d+/i,
    /\bFcurve_\w+/i,
    /\bidle_cast_allowed\b/i,
    /\bcancel_pair\b/i,
    /\bSusan_ATK1\b/i,
    /\bCachedSkillCommandCheck\b/,
    /\bComplexConditionCheck\b/,
    /\bTaskEnableID\b/i,
    /\bLayer\s*5\b/i,
    /\bWorker\b/,
  ];

  // 1) Check preset labels/summaries & detailEmpty string
  for (const p of COMBAT_PRESET_LIST) {
    for (const text of [p.labelZh, p.labelEn, p.summaryZh, p.summaryEn]) {
      for (const pat of forbiddenUiPatterns) {
        assert.ok(!pat.test(text), `Preset ${p.id} leaked ${pat} in "${text}"`);
      }
    }
  }
  assert.ok(!COMBAT_SIM_STRINGS.zh.detailEmpty.includes('Worker'));
  assert.ok(!COMBAT_SIM_STRINGS.en.detailEmpty.includes('Worker'));

  // 2) Format every event row & every warning across all 33 presets -> zero engineering leaks
  for (const p of COMBAT_PRESET_LIST) {
    const sc = buildPresetScenario(p.id, PACK);
    const res = runSimulation(sc, PACK, { collectTrace: true });
    const rows = buildCompactEventRows(res);
    const ctxZh: FormatterContext = {
      locale: 'zh',
      strings: COMBAT_SIM_STRINGS.zh,
      catalog: CATALOG,
      scenario: sc,
    };
    for (const row of rows) {
      const formatted = formatEventOutcomeHuman(row, ctxZh);
      for (const pat of forbiddenUiPatterns) {
        assert.ok(!pat.test(formatted), `Preset ${p.id} row #${row.seq} leaked ${pat}: "${formatted}"`);
      }
    }
    for (const w of res.issues.filter((i) => i.severity === 'warning')) {
      const { text } = formatSimulationWarningHuman(w, ctxZh);
      for (const pat of forbiddenUiPatterns) {
        assert.ok(!pat.test(text), `Preset ${p.id} warning leaked ${pat}: "${text}"`);
      }
    }
  }

  // 3) F21 rejection guidance suggests exact legal frame F22
  const rejSc = buildPresetScenario('munin-na1-na2-f21-reject', PACK);
  const rejRes = runSimulation(rejSc, PACK, { collectTrace: true });
  const rejPayload = buildWorkerRunPayload(
    1,
    rejSc,
    PACK,
    rejRes,
    1,
    null,
    null,
  ).payload;
  const rejEv = rejRes.events.find((e) => e.kind === SIM_EVENT_KIND.CommandRejected)!;
  const guidance = buildRejectionGuidance(rejEv, {
    locale: 'zh',
    strings: COMBAT_SIM_STRINGS.zh,
    catalog: CATALOG,
    scenario: rejSc,
    timeline: rejPayload.timeline,
  });
  assert.equal(guidance.suggestedLocalFrame, 22);
  assert.ok(guidance.summary.includes('F21') && guidance.summary.includes('F22'));

  // 4) Validation issue human formatter hides raw paths/codes
  const friendlyErr = formatValidationIssueHuman(
    {
      code: 'MOTIVE_REFINE_EXCEEDS_MAX',
      severity: 'error',
      path: 'scenario.roster[0].motive.refineLevel',
      message: 'exceeds max 1',
    },
    { locale: 'zh', strings: COMBAT_SIM_STRINGS.zh, catalog: CATALOG, scenario: rejSc },
  );
  assert.ok(!friendlyErr.includes('scenario.roster[0]') && !friendlyErr.includes('MOTIVE_REFINE_EXCEEDS_MAX'));

  // 5) Multi-target attribution (m3b-multitarget-aoe: #8/#9/#10, sourceAttr, totals 1301/1393/853 = 3547)
  const multiSc = buildPresetScenario('m3b-multitarget-aoe', PACK);
  const multiRes = runSimulation(multiSc, PACK, { collectTrace: true });
  const multiRows = buildCompactEventRows(multiRes);
  const r8 = multiRows.find((r) => r.seq === 8)!;
  const r9 = multiRows.find((r) => r.seq === 9)!;
  const r10 = multiRows.find((r) => r.seq === 10)!;
  assert.deepEqual([r8.targetId, r9.targetId, r10.targetId], ['enemy:30001', 'target_2', 'target_3']);
  assert.deepEqual([r8.attackSource, r9.attackSource, r10.attackSource], ['summon', 'summon', 'summon']);
  assert.equal(r9.sourceAttr, 'Causer_ATK');
  assert.equal(formatSourceAttrLabel(r9.sourceAttr, 'zh'), '攻方攻击力');
  assert.equal(formatSourceAttrLabel('Causer_MAXHP', 'zh'), '攻方生命上限');
  assert.equal(formatSourceAttrLabel('Causer_DEF', 'zh'), '攻方防御力');
  assert.deepEqual(
    multiRes.targetSummaries.map((t) => [t.hitsTaken, t.popupDamageTaken]),
    [
      [36, 1301],
      [36, 1393],
      [34, 853],
    ],
  );
  const multiCtx: FormatterContext = {
    locale: 'zh',
    strings: COMBAT_SIM_STRINGS.zh,
    catalog: CATALOG,
    scenario: multiSc,
  };
  assert.ok(formatEventOutcomeHuman(r9, multiCtx).includes('副目标 2'));
  assert.ok(formatEventOutcomeHuman(r9, multiCtx).includes('召唤命中'));

  // 6) A/B diff on munin-synth-1568: ForcedNonCrit (166) vs ForcedCrit (249) -> exact seq #5 & human translation
  const abA = buildPresetScenario('munin-synth-1568', PACK);
  const abB: CombatScenario = { ...abA, critPolicy: CRIT_POLICY.ForcedCrit };
  const runA = runSimulation(abA, PACK, { collectTrace: true });
  const runB = runSimulation(abB, PACK, { collectTrace: true });
  const diff = diffSimulationRuns(runA, runB);
  assert.equal(diff.equal, false);
  assert.equal(diff.firstDiffLeftSeq, 5, 'First divergence must point to DamageSettled event seq #5 (NOT array index #4)');
  assert.equal(diff.firstDiffRightSeq, 5);
  assert.equal(diff.diffKind, 'ledger');
  assert.equal(diff.diffField, 'critTriggered');
  const diffHuman = formatTraceDiffHuman(diff, {
    locale: 'zh',
    strings: COMBAT_SIM_STRINGS.zh,
    catalog: CATALOG,
    scenario: abB,
  });
  assert.equal(diffHuman.jumpSeq, 5);
  assert.ok(diffHuman.summaryText.includes('#5'));
  assert.ok(diffHuman.summaryText.includes('未暴击变为暴击'));

  // Summary-only diff must NEVER emit "#?"
  const sumDiff = formatTraceDiffHuman(
    {
      equal: false,
      leftFingerprint: 'aaa',
      rightFingerprint: 'aaa',
      firstDiffIndex: null,
      firstDiffLeftSeq: null,
      firstDiffRightSeq: null,
      diffKind: 'summary',
      diffField: 'energyByActor',
      reason: 'summary.energyByActor differs',
      leftEvent: null,
      rightEvent: null,
    },
    { locale: 'zh', strings: COMBAT_SIM_STRINGS.zh, catalog: CATALOG, scenario: abB },
  );
  assert.equal(sumDiff.jumpSeq, null);
  assert.ok(!sumDiff.summaryText.includes('#?'));
});
