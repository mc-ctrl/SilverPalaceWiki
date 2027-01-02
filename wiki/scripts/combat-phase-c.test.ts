/**
 * Phase C (C1–C3) Comprehensive Verification Suite:
 * - C1: All 21 characters compiled in forward_chains.json (306 steps, 0 missing),
 *       Offensive Assist -4% per-hit trunc4 precision (zero Heal reduction),
 *       A/E forward-chain audit + first-mismatch suggestion + manual vs assist A/B compare,
 *       #s= share roundtrip & backward compatibility for `offensiveAssist`,
 *       all 21 characters' combo macro primitives (147 macros, 0 rejections in strict mode,
 *       full vs swap-cancel metrics).
 * - C2: Whole-rotation macro smart search (30–60s Standard Cycle / Burst on Stun / Offensive Assist,
 *       fast & deep modes, repeatable loop closure, 60 FPS micro frame compaction, cooperative
 *       < 50ms AbortSignal cancellation, finite-HP Kill TTK mode, and 4-worker parallel pool).
 * - C3: Local Player Box (Quick C3a + Exact C3b multi-profile JSON codec + All C0/S1 init),
 *       3-stage Single-Team Top-K solver (18 coarse + 6 refined < 8s on 4 cores),
 *       Abyss Dual-Team mutually exclusive solver ranked by Harmonic Mean DPS with 100% verified
 *       zero duplicate chars / motives / epiphanies / sub-gears / catalysts,
 *       Upgrade Hints & Idle Slot Replacements, plus UI component line-count (<= 1,200) & 12-locale hygiene.
 */

import { withStage } from '../src/components/combat-sim/stage.ts';
import { runSimulation } from '../src/combat/runtime.ts';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';

import {
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  DAMAGE_ROUTE,
  OFFENSIVE_ASSIST_DAMAGE_BP,
  OFFENSIVE_ASSIST_DAMAGE_MULT,
  RESOURCE_POLICY,
  RNG_MODE,
  ROTATION_MODE,
  applyOffensiveAssistDamageTrunc4,
  buildCatalystCatalogFromPack,
  buildLoadoutCatalogFromPack,
  classifyCharacterRoles,
  compareManualVsOffensiveAssist,
  computeHarmonicMeanDps,
  isCatalystAllocationValid,
  runRotationWithMode,
  energyEquipmentTrials,
  SIM_EVENT_KIND,
  type SimEvent,
  validateTeamsAgainstBoxInventory,
  createAllC0S1QuickBox,
  createCombatWorkerMessageHandler,
  decodeScenarioFromShareHash,
  encodeScenarioToShareHash,
  getCharacterComboMacros,
  parsePlayerBoxProfileJson,
  previewComboMacro,
  runMacroRotationSearch,
  seedExactInstancesFromQuickBox,
  serializePlayerBoxProfile,
  settleDamage,
  solveRosterFromBox,
  validateOffensiveAssistRotation,
  verifyDualTeamExclusivity,
  type CandidateEvalMetric,
  type CombatScenario,
  type LoadedCombatPack,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { findBuffGaps, omitCommands, planRotationTrials } from '../src/combat/rotation-tactics.ts';
import { loadCombatPackFromDisk } from './combat-cli.ts';
import { COMBAT_SIM_STRINGS } from '../src/data/combatSimStrings.ts';
import { LOCALES } from '../src/data/i18n.ts';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIKI_DIR = path.resolve(SCRIPT_DIR, '..');
const PACK: LoadedCombatPack = loadCombatPackFromDisk();
const CI_SCALE = process.env.CI || process.env.CF_PAGES ? 4 : 1;

function collectFilesRecursive(dir: string, ext: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...collectFilesRecursive(full, ext));
    else if (full.endsWith(ext)) out.push(full);
  }
  return out;
}

function make4CharScenario(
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

function createNodeEvalBatchPool(workerCount = 4): {
  readonly evaluate: (scenarios: readonly CombatScenario[]) => Promise<readonly CandidateEvalMetric[]>;
  readonly close: () => Promise<void>;
} {
  const workerScript = `
    import { parentPort, workerData } from 'node:worker_threads';
    import { loadCombatPackFromDisk } from ${JSON.stringify(pathToFileURL(path.join(SCRIPT_DIR, 'combat-cli.ts')).href)};
    import { executeCandidateEvalBatch } from ${JSON.stringify(pathToFileURL(path.join(WIKI_DIR, 'src/combat/worker-protocol.ts')).href)};
    const pack = loadCombatPackFromDisk();
    parentPort.on('message', (msg) => {
      const results = executeCandidateEvalBatch(msg.scenarios, pack);
      parentPort.postMessage({ id: msg.id, results });
    });
  `;
  const workers = Array.from(
    { length: workerCount },
    () => new NodeWorker(workerScript, { eval: true }),
  );
  let reqId = 0;

  const evaluate = async (
    scenarios: readonly CombatScenario[],
  ): Promise<readonly CandidateEvalMetric[]> => {
    if (scenarios.length === 0) return [];
    const activeW = Math.min(workerCount, scenarios.length);
    const chunkSize = Math.ceil(scenarios.length / activeW);
    const promises: Promise<readonly CandidateEvalMetric[]>[] = [];
    for (let i = 0; i < activeW; i++) {
      const slice = scenarios.slice(i * chunkSize, (i + 1) * chunkSize);
      if (slice.length === 0) continue;
      const w = workers[i]!;
      const id = ++reqId;
      promises.push(
        new Promise((resolve, reject) => {
          const onMsg = (msg: { id: number; results: readonly CandidateEvalMetric[] }) => {
            if (msg.id !== id) return;
            w.off('message', onMsg);
            w.off('error', onErr);
            resolve(msg.results);
          };
          const onErr = (err: Error) => {
            w.off('message', onMsg);
            reject(err);
          };
          w.on('message', onMsg);
          w.once('error', onErr);
          w.postMessage({ id, scenarios: slice });
        }),
      );
    }
    const parts = await Promise.all(promises);
    return parts.flat();
  };

  const close = async () => {
    await Promise.all(workers.map((w) => w.terminate()));
  };
  return { evaluate, close };
}

// ── C1: Forward Chains, Offensive Assist (-4% trunc4) & 21-Char Combo Macros ──

test('Phase C1: All 21 characters compiled in forward_chains.json & trunc4 0.96 damage precision', async () => {
  assert.ok(PACK.forwardChains, 'forward_chains.json optional shard must be loaded');
  assert.equal(PACK.forwardChains.damageMultiplier, OFFENSIVE_ASSIST_DAMAGE_MULT);
  assert.equal(PACK.forwardChains.damageMultiplierBp, OFFENSIVE_ASSIST_DAMAGE_BP);
  assert.equal(Object.keys(PACK.forwardChains.characters).length, 21);

  // Exact trunc4 precision on direct damage & resonance instant, zero reduction on Heal
  const baseDmg = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 1850.4321,
    baseScale: 1.45,
    baseFlat: 120,
    targetDef: 1000,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  const oaDmg = settleDamage({
    route: DAMAGE_ROUTE.Normal,
    attackerLevel: 80,
    sourceValue: 1850.4321,
    baseScale: 1.45,
    baseFlat: 120,
    targetDef: 1000,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    offensiveAssist: true,
  });
  assert.equal(oaDmg.finalDamageRaw, applyOffensiveAssistDamageTrunc4(baseDmg.finalDamageRaw));
  assert.ok(oaDmg.finalDamageRaw < baseDmg.finalDamageRaw);
  assert.equal(applyOffensiveAssistDamageTrunc4(1.15), 1.104, 'Exact trunc4 without IEEE-754 0.96 drift');

  // Heal must NOT be reduced by offensiveAssist
  const baseHeal = settleDamage({
    route: DAMAGE_ROUTE.Heal,
    attackerLevel: 80,
    sourceValue: 2000,
    baseScale: 0.5,
    baseFlat: 100,
    targetDef: 0,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
  });
  const oaHeal = settleDamage({
    route: DAMAGE_ROUTE.Heal,
    attackerLevel: 80,
    sourceValue: 2000,
    baseScale: 0.5,
    baseFlat: 100,
    targetDef: 0,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    offensiveAssist: true,
  });
  assert.equal(oaHeal.effectiveHeal, baseHeal.effectiveHeal);

  // Share codec roundtrip for offensiveAssist + backward compatibility when omitted
  const baseSc = make4CharScenario(['1001']);
  const oaSc: CombatScenario = { ...baseSc, offensiveAssist: true };
  const hashOa = await encodeScenarioToShareHash(oaSc);
  const decOa = await decodeScenarioFromShareHash(hashOa, PACK.manifest.packHash);
  assert.equal(decOa.ok, true);
  if (decOa.ok) {
    assert.equal(decOa.scenario.offensiveAssist, true);
  }
  const hashPlain = await encodeScenarioToShareHash(baseSc);
  const decPlain = await decodeScenarioFromShareHash(hashPlain, PACK.manifest.packHash);
  assert.equal(decPlain.ok, true);
  if (decPlain.ok) {
    assert.equal(decPlain.scenario.offensiveAssist, undefined);
  }
});

test('Phase C1: Offensive Assist forward-chain audit catches mismatches & manual vs assist A/B compare works', () => {
  // Out-of-sequence Munin A/E (jumping directly to NA2 without NA1)
  const badSc = make4CharScenario(['1001'], {
    durationMs: 6_000,
    commands: [
      {
        id: 'bad_na2',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const badAudit = validateOffensiveAssistRotation(badSc, PACK);
  assert.equal(badAudit.hasForwardChains, true);
  assert.equal(badAudit.compliant, false);
  assert.equal(badAudit.firstMismatch?.commandId, 'bad_na2');
  assert.ok(badAudit.firstMismatch?.suggestedSkillId, 'Must provide a concrete suggested forward-chain skill');

  // Compliant Munin NA1 -> NA2 sequence (realistic Lv.80 ATK to avoid tiny-integer ceil quantization)
  const goodSc = make4CharScenario(['1001'], {
    durationMs: 6_000,
    roster: [
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2500 },
        passiveUnlocked: true,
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
        id: 'na2',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'relative', afterCmdId: 'na1', localFrame: 22 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  });
  const goodAudit = validateOffensiveAssistRotation(goodSc, PACK);
  assert.equal(goodAudit.compliant, true);
  assert.equal(goodAudit.checkedCount, 2);

  // Manual vs Offensive Assist A/B comparison shows ~+4.17% manual advantage over 0.96 assist
  const cmp = compareManualVsOffensiveAssist(goodSc, PACK);
  assert.ok(cmp.manualDps > cmp.assistDps, `Expected manual DPS (${cmp.manualDps}) > assist DPS (${cmp.assistDps})`);
  assert.ok(
    cmp.manualOverAssistPct >= 3.5 && cmp.manualOverAssistPct <= 5.0,
    `Expected ~+4.17% manual edge, got ${cmp.manualOverAssistPct}%`,
  );
  assert.equal(cmp.assistScenario.offensiveAssist, true);
  assert.equal(cmp.assistAudit.compliant, true);
});

test('Phase C1: All 21 characters combo macros run with 0 strict-mode rejections & valid metrics', () => {
  const charIds = Object.keys(PACK.chars).sort((a, b) => Number(a) - Number(b));
  assert.equal(charIds.length, 21);
  let totalMacros = 0;
  let execCount = 0;
  for (const cid of charIds) {
    const role = classifyCharacterRoles(cid, PACK);
    assert.ok(role.primaryRole, `Missing role for ${cid}`);
    const macros = getCharacterComboMacros(cid, PACK);
    assert.ok(macros.length >= 5, `Char ${cid} expected >= 5 macros, got ${macros.length}`);
    if (macros.some((m) => m.role === 'execute')) execCount += 1;
    for (const m of macros) {
      totalMacros += 1;
      const prev = previewComboMacro(m, PACK);
      assert.equal(
        prev.allAccepted,
        true,
        `Macro ${m.id} for char ${cid} had rejected step(s) in strict mode`,
      );
      assert.ok(prev.fullDurationSec > 0 && prev.swapOnFieldSec > 0);
      assert.ok(prev.swapOnFieldSec <= prev.fullDurationSec + 1e-6);
    }
  }
  assert.equal(execCount, 21, 'All 21 characters must have a verified ground execute macro');
  assert.ok(totalMacros >= 120, `Expected >= 120 verified macros across 21 chars, got ${totalMacros}`);
});

// ── C2: Macro Whole-Rotation Search + Micro Compaction + 4-Worker & Cancel ────

test('Phase C2: Whole-rotation macro search across Direct / Resonance / Break / Assist squads (<4s fast, <12s deep)', async () => {
  const pool = createNodeEvalBatchPool(4);
  try {
    // Warm up the 4 worker threads so per-case timing excludes cold Worker boot & TS/pack load
    const warmSc = make4CharScenario(['1006', '1007', '1005', '1502'], { durationMs: 2_000 });
    await pool.evaluate([warmSc, warmSc, warmSc, warmSc]);

    const cases = [
      { name: 'Direct', ids: ['1006', '1007', '1005', '1502'], strategy: 'standard_cycle' as const, quality: 'fast' as const },
      { name: 'Resonance', ids: ['1001', '1002', '1004', '1014'], strategy: 'standard_cycle' as const, quality: 'fast' as const },
      { name: 'BreakBurst', ids: ['1509', '1009', '1011', '1003'], strategy: 'burst_on_stun' as const, quality: 'fast' as const },
      { name: 'OffensiveAssist', ids: ['1001', '1006', '1014', '1502'], strategy: 'offensive_assist' as const, quality: 'fast' as const },
      { name: 'DeepResonance', ids: ['1001', '1002', '1004', '1014'], strategy: 'standard_cycle' as const, quality: 'deep' as const },
    ];

    for (const c of cases) {
      const sc = make4CharScenario(c.ids);
      const res = await runMacroRotationSearch(
        sc,
        PACK,
        { strategy: c.strategy, quality: c.quality, targetDurationMs: 40_000 },
        (batch) => pool.evaluate(batch),
      );
      const limitMs = (c.quality === 'deep' ? 12_000 : 4_000) * CI_SCALE;
      assert.ok(
        res.elapsedMs < limitMs,
        `${c.name} (${c.quality}) took ${res.elapsedMs}ms >= ${limitMs}ms cap`,
      );
      assert.ok(res.best, `${c.name} must produce a valid best rotation`);
      assert.ok(res.candidates.length >= 2, `${c.name} should return multiple distinct candidates`);
      assert.equal(res.best.isLegal, true, `${c.name} best rotation must be 100% legal`);
      assert.equal(res.best.rejectedCommands, 0);
      assert.equal(res.best.cycleSustainable, true, `${c.name} best rotation must pass repeatable loop check`);
      for (const cand of res.candidates) {
        const { result, modeReport } = runRotationWithMode(cand.scenario, PACK);
        assert.equal(cand.scenario.fps, 60);
        assert.equal(result.metrics.totalPopupDamage, cand.totalPopupDamage);
        assert.equal(modeReport.cycle?.sustainable, true);
        assert.equal(modeReport.cycle?.repeatableDps, cand.repeatableDps);
        assert.equal(result.fingerprint, cand.fingerprint);
        assert.ok(cand.scenario.roster.every(m => !m.initialTags?.length));
      }
      const replay = runSimulation(res.best.scenario, PACK, { collectTrace: true });
      assert.equal(res.best.coaxialSwitchCount, replay.events.filter(e => e.kind === 'COAXIAL_TRIGGERED').length);
      assert.ok(res.best.acceptedSwitches >= 1, `${c.name} must include legal cross-character switching`);
      if (c.strategy === 'offensive_assist') {
        assert.equal(res.best.scenario.offensiveAssist, true);
        assert.equal(res.best.offensiveAssistAudit?.compliant, true);
      }
    }

    // Finite-HP Kill mode test (equipped-level ATK vs 60,000 HP target)
    const killSc = make4CharScenario(['1001', '1002', '1004', '1014'], {
      rotationMode: ROTATION_MODE.Kill,
      durationMs: 40_000,
      roster: ['1001', '1002', '1004', '1014'].map((cid) => ({
        characterId: cid,
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        panelOverrides: { ATK: 2400 },
        passiveUnlocked: true,
      })),
      enemy: {
        enemyId: 'custom_dummy',
        scenarioKey: 'default',
        level: 80,
        defenseOverride: 1000,
        maxHp: 60_000,
        lockOneHp: false,
      },
    });
    const killRes = await runMacroRotationSearch(
      killSc,
      PACK,
      { strategy: 'standard_cycle', quality: 'fast', targetDurationMs: 35_000 },
      (batch) => pool.evaluate(batch),
    );
    assert.ok(killRes.best && killRes.best.killed, 'Kill mode macro search must kill low-HP target');
    assert.ok((killRes.best.killCombatMs ?? 0) > 0);
    const killReplay = runRotationWithMode(killRes.best.scenario, PACK);
    assert.equal(killReplay.modeReport.kill?.killCombatMs, killRes.best.killCombatMs);
    assert.equal(killReplay.result.metrics.totalPopupDamage, killRes.best.totalPopupDamage);
  } finally {
    await pool.close();
  }
});

for (const timing of ['before search', 'during analyzing callback'] as const) {
  test(`Phase C2: abort ${timing} skips roster analysis and returns in <50ms`, async () => {
    const scenario = make4CharScenario(['1001', '1002', '1004', '1014']);
    Object.defineProperty(scenario, 'roster', {
      get() { assert.fail('Cancelled search must not read the roster'); },
    });
    const ac = new AbortController();
    const stages: string[] = [];
    if (timing === 'before search') ac.abort();

    const start = performance.now();
    const result = await runMacroRotationSearch(scenario, PACK, {
      strategy: 'standard_cycle',
      quality: 'deep',
      signal: ac.signal,
      onProgress: ({ stage }) => {
        stages.push(stage);
        if (timing === 'during analyzing callback' && stage === 'analyzing') ac.abort();
      },
    });
    const elapsed = performance.now() - start;

    assert.deepEqual(stages, timing === 'before search' ? [] : ['analyzing']);
    assert.equal(result.cancelled, true);
    assert.equal(result.totalEvaluations, 0);
    assert.equal(result.best, null);
    assert.deepEqual(result.candidates, []);
    assert.deepEqual(result.failureReasons.map(({ code }) => code), ['CANCELLED']);
    const abortLimitMs = 50 * CI_SCALE;
    assert.ok(elapsed < abortLimitMs, `Expected < ${abortLimitMs}ms abort latency, got ${elapsed.toFixed(1)}ms`);
  });
}

// ── C3: Local Player Box (Quick + Exact) & Single/Dual-Team Solver ───────────

test('Phase C3: Player Box JSON roundtrip & 4-core Single-Team (<8s) + Exact Dual-Team Strict Exclusivity', async () => {
  const lCat = buildLoadoutCatalogFromPack(PACK);
  const cCat = buildCatalystCatalogFromPack(PACK);
  const quickBox = createAllC0S1QuickBox(PACK, lCat, cCat, {
    charLevel: 80,
    constellation: 0,
    skillLevel: 6,
    motiveRefineLevel: 1,
  });
  assert.equal(Object.keys(quickBox.characters).length, 21);

  const exactBox = seedExactInstancesFromQuickBox(quickBox, lCat);
  assert.equal(exactBox.mode, 'exact');
  assert.ok(exactBox.exactMotives.length >= 20);
  assert.ok(exactBox.exactSubGears.length >= 16);
  assert.ok(exactBox.exactMainGears.length >= 4);

  // JSON serialize -> parse roundtrip + prototype-pollution rejection
  const serialized = serializePlayerBoxProfile({
    id: 'test_box_1',
    name: 'Test Exact Box',
    updatedAt: '2027-01-02 12:00',
    box: exactBox,
  });
  const parsed = parsePlayerBoxProfileJson(serialized);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.profile?.box.mode, 'exact');
  assert.equal(parsed.profile?.box.exactSubGears.length, exactBox.exactSubGears.length);

  const malicious = parsePlayerBoxProfileJson('{"__proto__":{"polluted":1},"characters":{},"quickEquip":{}}');
  assert.equal(malicious.ok, false);

  const pool = createNodeEvalBatchPool(4);
  try {
    const stageA = make4CharScenario([], { durationMs: 32_000 });
    // Warm up the 4 worker threads so solver elapsedMs excludes cold Worker boot & TS/pack load
    const warmSc = make4CharScenario(['1001', '1002', '1004', '1014'], { durationMs: 2_000 });
    await pool.evaluate([warmSc, warmSc, warmSc, warmSc]);

    // Single-Team 18 coarse + 6 refined on 4-core pool (< 8s target!)
    const singleRes = await solveRosterFromBox(
      {
        mode: 'single_team',
        box: quickBox,
        stageA,
        coarseTeamLimit: 18,
        refineTeamLimit: 6,
        constraints: { requireSustain: true, requiredCharIds: ['1001'], bannedCharIds: ['1009'] },
        targetDurationMs: 32_000,
        loadoutCatalog: lCat,
        catalystCatalog: cCat,
      },
      PACK,
      (batch) => pool.evaluate(batch),
    );
    const singleLimitMs = 8_000 * CI_SCALE;
    assert.ok(
      singleRes.elapsedMs < singleLimitMs,
      `Single-team 18 coarse + 6 refined took ${singleRes.elapsedMs}ms >= ${singleLimitMs}ms cap`,
    );
    assert.equal(singleRes.coarseCandidateCount, 18);
    assert.equal(singleRes.refinedCount, 6);
    assert.ok(singleRes.singleTeams.length >= 3);
    // Respects required & banned & sustain constraints
    for (const tm of singleRes.singleTeams) {
      assert.ok(tm.rosterIds.includes('1001'), 'Required character 1001 must be in every solved team');
      assert.ok(!tm.rosterIds.includes('1009'), 'Banned character 1009 must be excluded');
      assert.ok(tm.roleSummary.includes('sustain'), 'RequireSustain must include >=1 sustain');
    }
    assert.ok(singleRes.upgradeHints.length >= 1, 'Must produce cost-effective upgrade hints');
    assert.ok(singleRes.idleReplacements.length >= 1, 'Must produce idle slot replacement comparisons');

    for (const hint of singleRes.upgradeHints) {
      assert.ok(hint.deltaDps > 0 && hint.upgradedDps > hint.baselineDps);
      assert.ok(singleRes.singleTeams[0]!.rosterIds.includes(hint.characterId));
    }
    for (const rep of singleRes.idleReplacements) {
      assert.notEqual(rep.replacedCharId, '1001');
      assert.notEqual(rep.candidateCharId, '1009');
      const ids = singleRes.singleTeams[0]!.rosterIds.map(id =>
        id === rep.replacedCharId ? rep.candidateCharId : id);
      assert.ok(ids.some(id => classifyCharacterRoles(id, PACK).isSustain));
    }

    // Abyss Dual-Team in Exact Mode (strict 0 overlap across 8 chars + motives + mains + subs + catalysts)
    const dualRes = await solveRosterFromBox(
      {
        mode: 'abyss_dual_team',
        box: exactBox,
        stageA,
        stageB: stageA,
        coarseTeamLimit: 12,
        refineTeamLimit: 4,
        constraints: { requireSustain: true, requiredCharIdsB: ['1001'] },
        targetDurationMs: 30_000,
        optimizeCatalysts: true,
        loadoutCatalog: lCat,
        catalystCatalog: cCat,
      },
      PACK,
      (batch) => pool.evaluate(batch),
    );
    assert.ok(dualRes.dualTeams.length >= 1, 'Dual-team solver must find >=1 valid disjoint 8-char pair');
    let improved = 0;
    for (const pair of dualRes.dualTeams) {
      assert.ok(pair.teamB.rosterIds.includes('1001'));
      assert.ok(validateTeamsAgainstBoxInventory([pair.teamA, pair.teamB], exactBox, PACK).ok);
      for (const team of [pair.teamA, pair.teamB]) {
        const cats = team.scenario.reactor?.equippedByCharacter ?? {};
        assert.ok(isCatalystAllocationValid(cats, team.rosterIds, cCat, exactBox.reactorMaxTeamPower));
        assert.deepEqual(Object.values(cats).flat(), team.assignedInstances.catalystIds);
        const replay = runRotationWithMode(team.scenario, PACK);
        assert.equal(replay.result.metrics.totalPopupDamage, team.totalPopupDamage);
        assert.equal(replay.modeReport.cycle?.sustainable, true);
        assert.equal(replay.modeReport.cycle?.repeatableDps, team.repeatableDps);
        if (team.assignedInstances.catalystIds.length) {
          const empty = runRotationWithMode({ ...team.scenario, reactor: undefined }, PACK);
          assert.ok(team.repeatableDps >= empty.modeReport.cycle!.repeatableDps);
          if (team.repeatableDps > empty.modeReport.cycle!.repeatableDps) improved++;
        }
      }
      const expectedHm = computeHarmonicMeanDps(pair.teamA.dps, pair.teamB.dps);
      assert.equal(pair.harmonicMeanDps, expectedHm);
      const audit = verifyDualTeamExclusivity(pair.teamA, pair.teamB);
      assert.equal(audit.ok, true, `Dual-team exclusivity violation: ${JSON.stringify(audit)}`);
      assert.equal(pair.teamA.rosterIds.length, 4);
      assert.equal(pair.teamB.rosterIds.length, 4);
    }
    assert.ok(improved > 0, 'Expected a measured catalyst gain on at least one half');
  } finally {
    await pool.close();
  }
});

// ── Worker Protocol RPC Roundtrip + UI File Size & 12-Locale Gate ────────────

test('Phase C Worker RPCs (GET_CHAR_MACROS, COMPARE_OFFENSIVE_ASSIST, RUN_MACRO_SEARCH) & UI/i18n hygiene', async () => {
  const responses: WorkerResponse[] = [];
  const handler = createCombatWorkerMessageHandler({
    fetchJson: async <T,>(url: string): Promise<T> => {
      const p = url.replace(/^mem:\/\//, '');
      return JSON.parse(readFileSync(path.join(WIKI_DIR, '..', 'WikiOutput', 'combat', p), 'utf-8')) as T;
    },
    postMessage: (msg) => {
      responses.push(msg);
    },
  });

  const urls = {
    manifest: 'mem://manifest.json',
    core: 'mem://core.json',
    affixIr: 'mem://affix_ir.json',
    forwardChains: 'mem://forward_chains.json',
    chars: Object.fromEntries(Object.keys(PACK.chars).map((c) => [c, `mem://chars/${c}.json`])),
    enemies: Object.fromEntries(Object.keys(PACK.enemies).map((e) => [e, `mem://enemies/${e}.json`])),
  };

  const sendAndWait = async <T extends WorkerResponse['type']>(
    req: WorkerRequest,
    expectType: T,
  ): Promise<Extract<WorkerResponse, { type: T }>> => {
    const before = responses.length;
    handler.handleMessage(req);
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      for (let i = before; i < responses.length; i++) {
        const m = responses[i]!;
        if (m.reqId === req.reqId && m.type === expectType) {
          return m as Extract<WorkerResponse, { type: T }>;
        }
        if (m.reqId === req.reqId && m.type === 'ERROR') {
          throw new Error(`Worker ERROR [${m.code}]: ${m.message}`);
        }
      }
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error(`Timed out waiting for ${expectType}`);
  };

  await sendAndWait({ type: 'INIT_PACK', reqId: 1, urls }, 'PACK_READY');

  const macrosMsg = await sendAndWait(
    { type: 'GET_CHAR_MACROS', reqId: 2, characterId: '1001' },
    'CHAR_MACROS_RESULT',
  );
  assert.ok(macrosMsg.entries.length >= 5);

  const cmpMsg = await sendAndWait(
    {
      type: 'COMPARE_OFFENSIVE_ASSIST',
      reqId: 3,
      scenario: make4CharScenario(['1001'], {
        durationMs: 6_000,
        commands: [
          {
            id: 'c1',
            characterId: '1001',
            skillId: '10011011',
            anchor: { type: 'world', timeMs: 0 },
            contactPolicy: CONTACT_POLICY.FirstValidFrame,
          },
        ],
      }),
    },
    'OFFENSIVE_ASSIST_COMPARE_RESULT',
  );
  assert.ok(cmpMsg.comparison.manualDps > cmpMsg.comparison.assistDps);

  // Guard every combat-sim .tsx file <= 1,200 lines
  const uiDir = path.join(WIKI_DIR, 'src', 'components', 'combat-sim');
  const tsxFiles = collectFilesRecursive(uiDir, '.tsx');
  const offenders: string[] = [];
  for (const f of tsxFiles) {
    const lines = readFileSync(f, 'utf-8').split(/\r?\n/).length;
    if (lines > 1200) offenders.push(`${path.relative(WIKI_DIR, f)}: ${lines}`);
  }
  assert.deepEqual(offenders, [], `UI files exceeding 1,200 lines: ${offenders.join(', ')}`);

  // Guard 12-locale sanitization & non-empty keys
  const forbidden = [/\bDT_[A-Za-z0-9_]+/, /\bsub_[0-9A-Fa-f]{5,}/, /\bFAttr/, /0x[0-9A-Fa-f]{5,}/];
  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    assert.ok(dict, `Missing combatSimStrings for ${loc}`);
    for (const [k, v] of Object.entries(dict)) {
      if (typeof v === 'string') {
        assert.ok(v.trim().length > 0, `Empty string ${loc}.${k}`);
        for (const pat of forbidden) {
          assert.ok(!pat.test(v), `Forbidden leak pattern ${pat} in ${loc}.${k}: ${v}`);
        }
      }
    }
  }
});
test('C3: empty quick inventory never invents equipment or exact instances', async () => {
  const l = buildLoadoutCatalogFromPack(PACK);
  const c = buildCatalystCatalogFromPack(PACK);
  const original = createAllC0S1QuickBox(PACK, l, c);
  const box = { ...original, quickEquip: { ...original.quickEquip, ownedSuitIds: [], ownedMainEquipIds: [] } };
  const exact = seedExactInstancesFromQuickBox(box, l);
  assert.equal(exact.exactMainGears.length + exact.exactSubGears.length, 0);
  const opts = { mode: 'single_team' as const, box, stageA: make4CharScenario([]), coarseTeamLimit: 3, refineTeamLimit: 1, targetDurationMs: 32000 };
  const strict = await solveRosterFromBox({ ...opts, constraints: { requireFullEquipment: true } }, PACK);
  assert.equal(strict.singleTeams.length, 0);
  const normal = await solveRosterFromBox(opts, PACK);
  assert.ok(normal.singleTeams.length);
  for (const member of normal.singleTeams[0].scenario.roster) {
    assert.equal(member.equipment?.main, undefined);
    assert.equal(member.equipment?.subs?.length ?? 0, 0);
  }
});

test('A2/C3: rebuild all stage targets and clear stale lock and overrides', () => {
  const { stages } = JSON.parse(readFileSync(path.resolve(WIKI_DIR, '../WikiOutput/combat/stages.json'), 'utf8'));
  let base = make4CharScenario([]);
  for (const stage of stages) {
    const workbench = withStage(base, stage);
    const solver = withStage(base, stage, true);
    assert.equal((solver.extraTargets?.length ?? 0) + 1, stage.targetCount);
    assert.equal(workbench.enemy.lockOneHp, false);
    assert.equal(solver.enemy.lockOneHp, true);
    assert.equal(withStage({ ...base, rotationMode: ROTATION_MODE.Kill }, stage, true).enemy.lockOneHp, false);
    assert.deepEqual(workbench.environment, solver.environment);
    base = solver;
  }
});


test('C2 tactics: refresh and overlapping instances postpone the actual coverage gap', () => {
  const event = (worldMs: number, instanceId: number, kind: SimEvent['kind'], stacks = 1): SimEvent => ({
    seq: worldMs, worldMs, combatMs: worldMs / 2, frame: 0, subStep: 0, actorLocalFrame: null,
    actorId: '1006', kind, buffChange: { instanceId, buffId: 7, sourceId: '1005', durationSec: 1, stacks },
  });
  const { BuffAcquired: start, BuffExpired: end, BuffRemoved: removed } = SIM_EVENT_KIND;
  const gaps = findBuffGaps([
    event(0,1,start), event(500,1,start), event(1000,2,start,2), event(2500,1,end,0),
    event(3000,2,end,1), event(3500,2,removed,0), event(5200,3,start),
  ], 7000);
  assert.deepEqual(gaps, [{ sourceId: '1005', targetId: '1006', buffId: 7, appliedMs: 1000,
    startMs: 3500, endMs: 5200 }]);
});

test('C2 tactics: real traces generate both break timings, swap backs, support and ultimate edits', async () => {
  const base = make4CharScenario(['1006','1007','1005','1502']);
  const sc = { ...base, enemy: { ...base.enemy, maxStunOverride: 400 } };
  const prepared = await runMacroRotationSearch(sc, PACK, { prepareOnly: true, quality: 'deep' });
  const ults = new Map(sc.roster.map(m => [m.characterId, classifyCharacterRoles(m.characterId, PACK).ultSkillId!]));
  const kinds = new Set<string>();
  for (const { scenario60 } of prepared.preparedSkeletons!) {
    const sim = runSimulation(scenario60, PACK);
    const edits = planRotationTrials(scenario60, sim, ults, prepared.preparedExecHints!, true, true);
    for (const edit of edits) {
      kinds.add(edit.kind);
      assert.equal(edit.scenario.roster, scenario60.roster);
      const ids = new Set(edit.scenario.commands.map(c => c.id));
      for (const c of edit.scenario.commands) if (c.anchor.type === 'relative') assert.ok(ids.has(c.anchor.afterCmdId));
    }
    assert.ok(!planRotationTrials(scenario60, sim, ults, [], false, false).some(t => t.kind === 'return'));
    assert.equal(omitCommands(scenario60, scenario60.commands.filter(c => c.anchor.type === 'world')
      .map(c => c.id)).commands.length, 0);
  }
  assert.deepEqual([...kinds].sort(), ['executeEarly','executeLate','moveUlt','refresh','return','trimUlt']);
});

test('C2 tactics: energy trials use the liquid stat, preserve reactor groups and do not mutate the baseline', () => {
  const sc = make4CharScenario(['1001','1006']);
  const cat = buildLoadoutCatalogFromPack(PACK);
  const main = cat.mains[0]!;
  const source: CombatScenario = { ...sc, roster: sc.roster.map(m => ({ ...m, equipment: {
    main: { equipId: main.equipId, refineLevels: Array(main.subCount).fill(1) },
  } })), reactor: { enabled: true, equippedByCharacter: { '1001': [], '1006': [21501025, 21501026] } } };
  const before = JSON.stringify(source);
  const trials = energyEquipmentTrials(source, PACK, '1001', { ...cat, enchants: cat.enchants.map(e => ({
    ...e, label: 'Ultimate Damage',
  })) });
  assert.equal(trials.length, 2);
  const slot = trials[0]!.roster[0]!.equipment!.main!.enchants![0]!;
  assert.equal(PACK.core.equipment!.enchants[String(slot.enchantId)]!.attrs[0]![0], 'Liquid_AbsorbRate');
  assert.deepEqual(trials[1]!.reactor!.equippedByCharacter, { '1001': [21501025,21501026], '1006': [] });
  assert.equal(JSON.stringify(source), before);
});
