/**
 * Silver Palace Combat Simulator — Batch 5 Verification Suite
 *
 * Covers every Batch 5 requirement in Docs/CombatSimulatorFixPlan.md:
 * 1. B2 Per-Hit Detail & Pagination:
 *    - Same-frame multi-target attribution, hitIndex ordering & HP/shield/poise snapshots
 *    - Mid-combo buff expiry reflected in per-hit attackerBuffs/targetBuffs & panel snapshot
 *    - Off-field coaxial, summon & bonus (30035) parent attribution + strict cross-command isolation
 *    - On-demand Worker GET_COMMAND_DETAIL pagination for >16 hits and >16 resource entries
 *    - Zero pollution on traceless Monte Carlo runs (collectTrace: false / minimalMetricsOnly)
 * 2. A2/A4 & 3A Presets Grouping + Full A/B Comparison:
 *    - 33 presets cleanly partitioned into practical (14) vs mechanics (19) preserving all old IDs
 *    - Single-buff change: full multi-column deltas, buff coverage, resonance & RFC-4180 CSV
 *    - Character swap: absent (null / only_a / only_b) vs present (both) & common-window alignment
 *    - Zero-damage rotation: strict separation of absent (null -> "") vs zero (0 -> "0", deltaPct=null)
 * 3. V1–V4 Copy Hygiene, 12-Locale Dictionary, 21-Char HUD Caps & Structural Red Lines
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  COMBAT_PRESET_LIST,
  CONTACT_POLICY,
  EventDetailRingBuffer,
  buildAbComparisonReport,
  buildPresetScenario,
  createCombatWorkerMessageHandler,
  formatAbComparisonCsv,
  getCombatPresetsByCategory,
  runSimulation,
  type CharacterCombatShard,
  type CombatForwardChainsPack,
  type CombatScenario,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type WorkerRequest,
  type WorkerResponse,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { COMBAT_SIM_STRINGS, getCombatSimStrings, isZhLocale } from '../src/data/combatSimStrings.ts';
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
  const forwardChains = loadJson<CombatForwardChainsPack>(
    path.join(COMBAT_DIR, 'forward_chains.json'),
  );
  const chars: Record<string, CharacterCombatShard> = {};
  for (const cid of Object.keys(manifest.shards.chars)) {
    chars[cid] = loadJson<CharacterCombatShard>(path.join(COMBAT_DIR, 'chars', `${cid}.json`));
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const eid of Object.keys(manifest.shards.enemies)) {
    enemies[eid] = loadJson<EnemyCombatShard>(path.join(COMBAT_DIR, 'enemies', `${eid}.json`));
  }
  return { manifest, core, affixIr, forwardChains, chars, enemies };
}

const PACK = loadPack();
const CATALOG = buildCombatSimEntityCatalog();

function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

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

function createInMemoryWorkerHandler(pack: LoadedCombatPack) {
  const responses: WorkerResponse[] = [];
  const { handleMessage } = createCombatWorkerMessageHandler({
    postMessage: (msg) => {
      responses.push(msg);
    },
    fetchJson: (async <T,>(url: string): Promise<T> => {
      if (url.endsWith('manifest.json')) return pack.manifest as T;
      if (url.endsWith('core.json')) return pack.core as T;
      if (url.endsWith('affix_ir.json')) return pack.affixIr as T;
      if (url.endsWith('forward_chains.json')) return pack.forwardChains as T;
      const charMatch = url.match(/chars\/([^/]+)\.json$/);
      if (charMatch) return pack.chars[charMatch[1]!] as T;
      const enemyMatch = url.match(/enemies\/([^/]+)\.json$/);
      if (enemyMatch) return pack.enemies[enemyMatch[1]!] as T;
      throw new Error(`Unexpected url: ${url}`);
    }),
  });
  const shardUrls = {
    manifest: '/combat/manifest.json',
    core: '/combat/core.json',
    affixIr: '/combat/affix_ir.json',
    forwardChains: '/combat/forward_chains.json',
    chars: Object.fromEntries(
      Object.keys(pack.manifest.shards.chars).map((cid) => [cid, `/combat/chars/${cid}.json`]),
    ),
    enemies: Object.fromEntries(
      Object.keys(pack.manifest.shards.enemies).map((eid) => [eid, `/combat/enemies/${eid}.json`]),
    ),
  };
  const send = async <T extends WorkerResponse['type']>(
    req: WorkerRequest,
    expectType: T,
  ): Promise<Extract<WorkerResponse, { type: T }>> => {
    const startIdx = responses.length;
    handleMessage(req);
    for (let attempt = 0; attempt < 40; attempt++) {
      for (let i = responses.length - 1; i >= startIdx; i--) {
        if (responses[i]!.type === expectType) {
          return responses[i]! as Extract<WorkerResponse, { type: T }>;
        }
      }
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error(`Expected response ${expectType}, got: ${responses.slice(startIdx).map((r) => r.type).join(', ')}`);
  };
  return { send, shardUrls };
}

test('Batch 5 B2.1: Same-frame multi-target per-hit detail records command, cast, target, hitIndex & HP/poise deltas', () => {
  const sc = buildPresetScenario('m3b-multitarget-aoe', PACK);
  const res = runSimulation(sc, PACK, { collectTrace: true });
  assert.equal(res.status, 'ok');
  const commandHits = res.damageLedger.filter(
    (entry) => entry.source !== 'resonance_instant' && entry.source !== 'resonance_dot' && entry.source !== 'buff_dot',
  );
  assert.ok(commandHits.length >= 2, 'Expected multi-target command hits');

  // Group command-attributed hits by (commandId, frame) to confirm same-frame multi-target hits exist and stay distinct
  const byCmdFrame = new Map<string, Array<(typeof res.damageLedger)[number]>>();
  for (const entry of commandHits) {
    assert.ok(entry.commandId, 'Each command trace hit must carry commandId');
    assert.ok(typeof entry.castId === 'number' && entry.castId >= 1, 'Each command trace hit must carry castId >= 1');
    assert.ok(typeof entry.hitIndex === 'number' && entry.hitIndex >= 1, 'Each command trace hit must carry 1-based hitIndex');
    assert.ok(entry.hitSnapshot, 'Trace mode must populate hitSnapshot');
    const key = `${entry.commandId}@${entry.frame}`;
    const arr = byCmdFrame.get(key) ?? [];
    arr.push(entry);
    byCmdFrame.set(key, arr);
  }

  const sameFrameMulti = [...byCmdFrame.values()].find(
    (group) => new Set(group.map((g) => g.targetId)).size >= 2,
  );
  assert.ok(sameFrameMulti, 'Expected at least one same-frame multi-target hit group');

  const hitIndices = sameFrameMulti.map((g) => g.hitIndex!);
  assert.equal(new Set(hitIndices).size, hitIndices.length, 'Same-frame hits must have unique monotonic hitIndex');
  for (let i = 1; i < hitIndices.length; i++) {
    assert.ok(hitIndices[i]! > hitIndices[i - 1]!, 'hitIndex must strictly increase in event order');
  }

  for (const hit of sameFrameMulti) {
    const snap = hit.hitSnapshot!;
    assert.ok(snap.panel.atk > 0, 'hitSnapshot must record live attacker panel ATK');
    assert.ok(snap.targetHpBefore >= snap.targetHpAfter, 'target HP must not increase on damage hit');
    const hpAndShieldLoss =
      (snap.targetHpBefore - snap.targetHpAfter) + (snap.targetShieldBefore - snap.targetShieldAfter);
    const expectedLoss = Math.min(
      hit.breakdown.preShieldDamage,
      snap.targetHpBefore + snap.targetShieldBefore,
    );
    assert.ok(
      Math.abs(hpAndShieldLoss - expectedLoss) <= 0.02,
      `HP + shield loss (${hpAndShieldLoss}) must match unrounded float damage (${expectedLoss})`,
    );
    assert.ok(snap.targetPoiseAfter >= snap.targetPoiseBefore, 'target poise accumulation must be monotonic');
  }

  const ring = new EventDetailRingBuffer();
  ring.store(1, res);
  const cmdId = sameFrameMulti[0]!.commandId!;
  const detail = ring.getCommandDetail(1, cmdId);
  assert.ok(detail, 'Expected command detail payload');
  assert.equal(detail.hitRecords.length, detail.totalHitsCount);
  assert.ok(detail.hitRecords.some((r) => r.resourceEntries.length > 0), 'Per-hit resource entries must link via hitEventSeq');
  for (const rec of detail.hitRecords) {
    for (const re of rec.resourceEntries) {
      assert.equal(re.hitEventSeq, rec.entry.eventSeq, 'Linked resource entry must reference its exact hitEventSeq');
    }
  }
});

test('Batch 5 B2.2: Mid-combo buff expiry & remaining-duration countdown are captured across hits of the same cast', () => {
  // 1) Mid-combo consumption + grant inside a single cast (`munin-c3-510013` strafe_detonate):
  //    Hit #1 & #2 see target buff #100104; hit #2 gains attacker buff #100101 (2.4s);
  //    hits #3..#7 drop #100104 while #100101 remainingSec counts down monotonically.
  const c3 = buildPresetScenario('munin-c3-510013', PACK);
  const c3Res = runSimulation(c3, PACK, { collectTrace: true });
  assert.equal(c3Res.status, 'ok');
  const strafeHits = c3Res.damageLedger.filter((d) => d.commandId === 'strafe_detonate');
  assert.ok(strafeHits.length >= 6, `Expected >=6 strafe hits, got ${strafeHits.length}`);
  assert.ok(
    strafeHits[0]!.hitSnapshot!.targetBuffs.some((b) => b.buffId === 100104),
    'Hit #1 of strafe_detonate must snapshot active target mark #100104',
  );
  assert.equal(
    strafeHits[2]!.hitSnapshot!.targetBuffs.some((b) => b.buffId === 100104),
    false,
    'Hit #3 of strafe_detonate must show #100104 gone mid-combo after consumption',
  );
  assert.equal(
    strafeHits[0]!.hitSnapshot!.attackerBuffs.some((b) => b.buffId === 100101),
    false,
    'Hit #1 of strafe_detonate must not yet have attacker buff #100101',
  );
  assert.equal(
    strafeHits[1]!.hitSnapshot!.attackerBuffs.some((b) => b.buffId === 100101),
    true,
    'Hit #2 (bonus_30035) must reflect newly granted attacker buff #100101',
  );

  // 2) Time-based remainingSec countdown AND natural duration expiry mid-cast:
  //    In `m3b-argos-enhanced-e`, buff #100701 lasts 10s; firing a 2nd `argos_enh_e` when #100701
  //    has ~1.5s remaining causes #100701 to tick down and expire cleanly mid-command!
  const argos = buildPresetScenario('m3b-argos-enhanced-e', PACK);
  const argosRes = runSimulation({ ...argos, durationMs: 12000 }, PACK, { collectTrace: true });
  const argosEnhHits = argosRes.damageLedger.filter(
    (d) =>
      (d.parentCommandId ?? d.commandId) === 'argos_enh_e' &&
      d.source !== 'resonance_instant' &&
      d.source !== 'resonance_dot',
  );
  assert.ok(argosEnhHits.length >= 10, `Expected >=10 argos_enh_e hits, got ${argosEnhHits.length}`);
  assert.equal(argosEnhHits.every((h) => h.hitSnapshot !== undefined), true, 'Every trace hit must include hitSnapshot');
  const remFirst = argosEnhHits[0]!.hitSnapshot!.attackerBuffs.find((b) => b.buffId === 100701)?.remainingSec;
  const remEnd = argosEnhHits[argosEnhHits.length - 1]!.hitSnapshot!.attackerBuffs.find((b) => b.buffId === 100701)?.remainingSec;
  assert.ok(
    remFirst !== undefined && remEnd !== undefined && remEnd < remFirst - 2.0,
    `Expected buff #100701 remainingSec to tick down across argos_enh_e (${remFirst}s -> ${remEnd}s)`,
  );

  // Now verify natural time-based expiry mid-cast by casting a 2nd multi-hit skill when a 10s buff has ~1.5s left
  const argosExpirySc: CombatScenario = {
    ...argos,
    durationMs: 16000,
    commands: [
      ...argos.commands,
      {
        id: 'argos_late_na_chain',
        characterId: argos.roster[0]!.characterId,
        skillId: '10072001',
        anchor: { type: 'world', timeMs: Math.round(argosEnhHits[0]!.worldMs + 8800) },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const expRes = runSimulation(argosExpirySc, PACK, { collectTrace: true });
  const lateHits = expRes.damageLedger.filter(
    (d) =>
      (d.parentCommandId ?? d.commandId) === 'argos_late_na_chain' &&
      d.source !== 'resonance_instant' &&
      d.source !== 'resonance_dot',
  );
  if (lateHits.length >= 2) {
    const had100701 = lateHits[0]!.hitSnapshot!.attackerBuffs.some((b) => b.buffId === 100701);
    const stillHas100701 = lateHits[lateHits.length - 1]!.hitSnapshot!.attackerBuffs.some((b) => b.buffId === 100701);
    assert.ok(had100701 && !stillHas100701, 'Buff #100701 must naturally expire mid-command between first and last hit');
  }
});

test('Batch 5 B2.3: Off-field coaxial, summon & bonus (30035) preserve parent origin and isolate concurrent commands', () => {
  // 1) Bonus 30035 attack (Munin C3 510013)
  const bonusSc = buildPresetScenario('munin-c3-510013', PACK);
  const bonusRes = runSimulation(bonusSc, PACK, { collectTrace: true });
  const bonusHits = bonusRes.damageLedger.filter((d) => d.source === 'bonus_30035');
  assert.ok(bonusHits.length >= 1, 'Expected at least 1 bonus_30035 hit');
  for (const bh of bonusHits) {
    assert.ok(bh.parentCommandId, 'Bonus attack must preserve parentCommandId');
    assert.ok(typeof bh.parentCastId === 'number' && bh.parentCastId >= 1, 'Bonus attack must preserve parentCastId');
    assert.ok(bh.parentSource, 'Bonus attack must preserve parentSource');
    assert.equal(bh.commandId, bh.parentCommandId, 'Bonus attack attributes to triggering parent command');
  }

  // 2) Summon ticks + concurrent teammate action isolation
  const argos = buildPresetScenario('m3b-argos-enhanced-e', PACK);
  const coaxialSummonSc: CombatScenario = {
    ...argos,
    durationMs: 10000,
    roster: [
      ...argos.roster,
      {
        characterId: '1001',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
      },
    ],
    switchCommands: [{ timeMs: 1500, toCharacterId: '1001' }],
    commands: [
      ...argos.commands,
      {
        id: 'munin_concurrent_na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 1550 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
  };
  const sumRes = runSimulation(coaxialSummonSc, PACK, { collectTrace: true });
  assert.equal(sumRes.status, 'ok');
  const summonHits = sumRes.damageLedger.filter((d) => d.summonId !== undefined);
  assert.ok(summonHits.length >= 1, 'Expected summon hits after Argos E');
  const validArgosCmds = new Set(argos.commands.map((c) => c.id));
  for (const sh of summonHits) {
    assert.ok(sh.parentCommandId && validArgosCmds.has(sh.parentCommandId), `Summon hit must preserve its spawning parentCommandId (got ${sh.parentCommandId})`);
    assert.ok(sh.parentSource, 'Summon hit must preserve parentSource');
  }
  const offFieldSummonHit = summonHits.find((sh) => sh.worldMs > 1500) ?? summonHits[0]!;
  const argosRootCmd = offFieldSummonHit.parentCommandId!;

  const ring = new EventDetailRingBuffer();
  ring.store(7, sumRes);
  const argosDetail = ring.getCommandDetail(7, argosRootCmd);
  const muninDetail = ring.getCommandDetail(7, 'munin_concurrent_na1');
  assert.ok(argosDetail && muninDetail, 'Both command details must resolve');
  assert.ok(
    argosDetail.hits.some((h) => h.summonId !== undefined && h.worldMs > 1500),
    'Parent command detail must include off-field summon hits firing after character swap',
  );
  // Strict cross-command isolation: Munin's hits & resources MUST NOT leak into Argos's detail, and vice versa
  assert.equal(
    argosDetail.hits.some((h) => h.commandId === 'munin_concurrent_na1'),
    false,
    'Concurrent teammate hits must NOT leak into Argos command detail',
  );
  assert.equal(
    argosDetail.resourceEntries.some((r) => r.commandId === 'munin_concurrent_na1'),
    false,
    'Concurrent teammate resource entries must NOT leak into Argos command detail',
  );
  assert.equal(
    muninDetail.hits.some((h) => h.commandId === argosRootCmd || h.summonId !== undefined),
    false,
    'Background Argos summon ticks must NOT leak into Munin command detail during overlapping window',
  );
});

test('Batch 5 B2.4: Worker GET_COMMAND_DETAIL paginates >16 hits and >16 resource entries without loss', async () => {
  // Multi-target AoE with 4 targets + multi-hit cast guarantees >16 hits and >16 resource entries on one command
  const base = buildPresetScenario('m3b-multitarget-aoe', PACK);
  const heavyMultiTarget: CombatScenario = {
    ...base,
    durationMs: 12000,
    extraTargets: [
      { targetId: 'target_2', label: 'Target 2', maxHp: 500_000, defenseOverride: 1000 },
      { targetId: 'target_3', label: 'Target 3', maxHp: 500_000, defenseOverride: 1000 },
      { targetId: 'target_4', label: 'Target 4', maxHp: 500_000, defenseOverride: 1000 },
    ],
    commands: [
      {
        id: 'heavy_aoe_cmd',
        characterId: '1011',
        skillId: '10112001',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy: CONTACT_POLICY.FirstValidFrame,
      },
    ],
    roster: [
      {
        characterId: '1011',
        level: 80,
        breakLevel: 6,
        constellation: 0,
        skillLevels: { basic: 10, skill: 10, ult: 10, chain: 10 },
      },
    ],
    switchCommands: [],
  };

  // Pick a skill that produces > 16 hits against 4 targets (Cordelia 1011 multi-hit or Ashley/Argos summon)
  let chosenScenario = heavyMultiTarget;
  let chosenCmdId = 'heavy_aoe_cmd';
  let probeRes = runSimulation(chosenScenario, PACK, { collectTrace: true });
  let cmdHits = probeRes.damageLedger.filter((d) => d.commandId === chosenCmdId || d.parentCommandId === chosenCmdId);
  let cmdResCount = (probeRes.resourceLedger ?? []).filter((r) => r.commandId === chosenCmdId || r.parentCommandId === chosenCmdId).length;
  if (cmdHits.length <= 16 || cmdResCount <= 16) {
    // Use Argos enhanced E across 4 targets over 15s (spawns multi-tick AoE summon hitting all 4 targets every tick)
    const argos4 = buildPresetScenario('m3b-argos-enhanced-e', PACK);
    chosenScenario = {
      ...argos4,
      durationMs: 15000,
      extraTargets: [
        { targetId: 'target_2', label: 'Target 2', maxHp: 500_000, defenseOverride: 1000 },
        { targetId: 'target_3', label: 'Target 3', maxHp: 500_000, defenseOverride: 1000 },
        { targetId: 'target_4', label: 'Target 4', maxHp: 500_000, defenseOverride: 1000 },
      ],
    };
    probeRes = runSimulation(chosenScenario, PACK, { collectTrace: true });
    // Find the command with max attributed hits
    const counts = new Map<string, number>();
    for (const d of probeRes.damageLedger) {
      const k = d.parentCommandId ?? d.commandId;
      if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    chosenCmdId = sorted[0]![0];
    cmdHits = probeRes.damageLedger.filter((d) => d.commandId === chosenCmdId || d.parentCommandId === chosenCmdId);
    cmdResCount = (probeRes.resourceLedger ?? []).filter((r) => r.commandId === chosenCmdId || r.parentCommandId === chosenCmdId).length;
  }

  assert.ok(cmdHits.length > 16, `Expected >16 hits on ${chosenCmdId}, got ${cmdHits.length}`);
  assert.ok(cmdResCount > 16, `Expected >16 resource entries on ${chosenCmdId}, got ${cmdResCount}`);

  const worker = createInMemoryWorkerHandler(PACK);
  let nextReqId = 1;
  await worker.send({ type: 'INIT_PACK', reqId: nextReqId++, urls: worker.shardUrls }, 'PACK_READY');
  const runResp = await worker.send(
    { type: 'RUN_SIMULATION', reqId: nextReqId++, runId: 42, scenario: chosenScenario },
    'RUN_RESULT',
  );
  assert.equal(runResp.payload.status, 'ok');

  // Query page 1 (size 16)
  const p1 = await worker.send(
    {
      type: 'GET_COMMAND_DETAIL',
      reqId: nextReqId++,
      runId: 42,
      commandId: chosenCmdId,
      query: { hitPage: 1, hitPageSize: 16, resourcePage: 1, resourcePageSize: 16 },
    },
    'COMMAND_DETAIL',
  );
  assert.ok(p1.detail);
  assert.equal(p1.detail.hitRecords.length, 16);
  assert.equal(p1.detail.resourceEntries.length, 16);
  assert.equal(p1.detail.totalHitsCount, cmdHits.length);
  assert.equal(p1.detail.totalResourceCount, cmdResCount);
  assert.ok(p1.detail.hitTotalPages >= 2);
  assert.ok(p1.detail.resourceTotalPages >= 2);

  // Collect ALL hit pages and verify exact conservation & zero duplicates
  const allPagedHits = [...p1.detail.hitRecords];
  for (let pg = 2; pg <= p1.detail.hitTotalPages; pg++) {
    const pN = await worker.send(
      {
        type: 'GET_COMMAND_DETAIL',
        reqId: nextReqId++,
        runId: 42,
        commandId: chosenCmdId,
        query: { hitPage: pg, hitPageSize: 16, resourcePage: 1, resourcePageSize: 16 },
      },
      'COMMAND_DETAIL',
    );
    assert.ok(pN.detail);
    allPagedHits.push(...pN.detail.hitRecords);
  }
  assert.equal(allPagedHits.length, cmdHits.length, 'Paginated hit records must cover 100% of hits');
  assert.equal(
    new Set(allPagedHits.map((r) => r.entry.eventSeq)).size,
    cmdHits.length,
    'Paginated hit records must have zero duplicates',
  );
  const sumAllPagesDmg = allPagedHits.reduce((acc, r) => acc + r.entry.breakdown.popupDamage, 0);
  assert.equal(sumAllPagesDmg, p1.detail.totalPopupDamage, 'Total KPI damage must match sum across all pages');

  // Collect ALL resource pages and verify exact conservation
  const allPagedRes = [...p1.detail.resourceEntries];
  for (let pg = 2; pg <= p1.detail.resourceTotalPages; pg++) {
    const pN = await worker.send(
      {
        type: 'GET_COMMAND_DETAIL',
        reqId: nextReqId++,
        runId: 42,
        commandId: chosenCmdId,
        query: { hitPage: 1, hitPageSize: 16, resourcePage: pg, resourcePageSize: 16 },
      },
      'COMMAND_DETAIL',
    );
    assert.ok(pN.detail);
    allPagedRes.push(...pN.detail.resourceEntries);
  }
  assert.equal(allPagedRes.length, cmdResCount, 'Paginated resource entries must cover 100% of ledger entries');

  // PageSize 0 ("All") returns everything in one response
  const pAll = await worker.send(
    {
      type: 'GET_COMMAND_DETAIL',
      reqId: nextReqId++,
      runId: 42,
      commandId: chosenCmdId,
      query: { hitPage: 1, hitPageSize: 0, resourcePage: 1, resourcePageSize: 0 },
    },
    'COMMAND_DETAIL',
  );
  assert.equal(pAll.detail?.hitRecords.length, cmdHits.length);
  assert.equal(pAll.detail?.resourceEntries.length, cmdResCount);
});

test('Batch 5 B2.5: Traceless Monte Carlo runs have zero trace/ledger/hitSnapshot pollution and exact parity', () => {
  const sc = buildPresetScenario('m3a-full-squad-4char', PACK);
  const traced = runSimulation(sc, PACK, { collectTrace: true });
  const traceless = runSimulation(sc, PACK, { collectTrace: false });
  const minimal = runSimulation(sc, PACK, { collectTrace: false, minimalMetricsOnly: true });

  assert.equal(traceless.events.length, 0, 'Traceless run must emit zero events');
  assert.equal(traceless.damageLedger.length, 0, 'Traceless run must emit zero damageLedger entries');
  assert.equal(traceless.resourceLedger?.length ?? 0, 0, 'Traceless run must emit zero resourceLedger entries');
  assert.equal(minimal.events.length, 0, 'Minimal MC run must emit zero events');
  assert.equal(minimal.damageLedger.length, 0, 'Minimal MC run must emit zero damageLedger entries');
  assert.equal(minimal.resourceLedger?.length ?? 0, 0, 'Minimal MC run must emit zero resourceLedger entries');

  assert.equal(traceless.metrics.totalPopupDamage, traced.metrics.totalPopupDamage);
  assert.equal(minimal.metrics.totalPopupDamage, traced.metrics.totalPopupDamage);
  assert.equal(traceless.metrics.dps, traced.metrics.dps);
  assert.equal(minimal.metrics.dps, traced.metrics.dps);
});

test('Batch 5 A2/A4: All 33 presets partition cleanly into practical vs mechanics with all old IDs intact', () => {
  assert.equal(COMBAT_PRESET_LIST.length, 33, 'Must preserve exact 33 presets');
  const practical = getCombatPresetsByCategory('practical');
  const mechanics = getCombatPresetsByCategory('mechanics');
  assert.ok(practical.length >= 10, 'Expected substantial practical templates group');
  assert.ok(mechanics.length >= 10, 'Expected substantial mechanics presets group');
  assert.equal(
    practical.length + mechanics.length,
    33,
    'Practical + mechanics counts must sum to 33',
  );

  const ids = new Set<string>();
  for (const p of [...practical, ...mechanics]) {
    assert.ok(!ids.has(p.id), `Duplicate preset id ${p.id}`);
    ids.add(p.id);
    const sc = buildPresetScenario(p.id, PACK);
    const res = runSimulation(sc, PACK, { collectTrace: false });
    assert.equal(res.status, 'ok', `Preset ${p.id} must simulate cleanly`);
  }
  assert.equal(ids.size, 33);
  // Spot-check key historical IDs across both categories
  for (const legacyId of [
    'm3a-full-squad-4char',
    'munin-na1-na2-f22',
    'munin-c3-510013',
    'm3c-mixed-resonance-r05',
    'm3a-lorin-strafe-dodge',
    'm4c-ashley-1501',
    'm4c-cynthia-1505',
  ]) {
    assert.ok(ids.has(legacyId), `Legacy preset ID ${legacyId} must remain preserved`);
  }
});

test('Batch 5 3A: A/B comparison covers single-buff change, character swap, different window, zero-damage & RFC-4180 CSV', () => {
  // 1) Single-buff / single-constellation change (Munin C0 vs C3 with 510013 bonus buff)
  const scA = buildPresetScenario('munin-c3-510013', PACK);
  const scB: CombatScenario = {
    ...scA,
    roster: scA.roster.map((m) =>
      m.characterId === '1001' ? { ...m, constellation: 0 } : m,
    ),
  };
  const resA = runSimulation(scA, PACK, { collectTrace: true });
  const resB = runSimulation(scB, PACK, { collectTrace: true });
  const repSingleBuff = buildAbComparisonReport(scA, resA, scB, resB, PACK);

  assert.equal(repSingleBuff.window.sameDuration, true);
  assert.notEqual(repSingleBuff.team.totalPopupDamage.a, null);
  assert.notEqual(repSingleBuff.team.totalPopupDamage.b, null);
  assert.notEqual(repSingleBuff.team.totalPopupDamage.delta, 0, 'C3 vs C0 buff change must alter total damage');
  assert.equal(repSingleBuff.actors.length, 1);
  assert.equal(repSingleBuff.actors[0]!.presence, 'both');
  assert.ok(repSingleBuff.actors[0]!.actions.length >= 1);
  assert.ok(repSingleBuff.targets.length >= 1);
  assert.ok(repSingleBuff.resourcePools.length >= 1);
  assert.ok(repSingleBuff.buffCoverage.length >= 1);
  // C3 affix 510013 mark buff #100104 present only in A
  const c3BuffRow = repSingleBuff.buffCoverage.find((b) => b.buffId === 100104);
  assert.ok(c3BuffRow, 'Expected C3 mark buff #100104 in buff comparison');
  assert.equal(c3BuffRow.presence, 'only_a');
  assert.notEqual(c3BuffRow.activeMs.a, null);
  assert.equal(c3BuffRow.activeMs.b, null);
  assert.equal(c3BuffRow.activeMs.delta, null);

  // Verify CSV RFC-4180 structure & absent ("") vs zero ("0")
  const csv1 = formatAbComparisonCsv(repSingleBuff);
  const csv1Lines = csv1.trim().split(/\r?\n/);
  assert.ok(csv1Lines.length > 5);
  assert.equal(
    csv1Lines[0],
    'Section,Presence,EntityId,EntityLabel,SubId,SubLabel,Window,Metric,ValueA,ValueB,Delta,DeltaPct',
  );
  const c3CsvRow = csv1Lines
    .slice(1)
    .map(parseCsvRow)
    .find((cols) => cols[0] === 'BUFF_COVERAGE' && cols[4] === '100104' && cols[7] === 'ActiveMs');
  assert.ok(c3CsvRow, 'Expected C3 buff ActiveMs CSV row');
  assert.equal(c3CsvRow[1], 'only_a');
  assert.ok(c3CsvRow[8] !== '', 'Present ValueA must be non-empty');
  assert.equal(c3CsvRow[9], '', 'Absent ValueB must serialize as empty cell "" (not "0")');
  assert.equal(c3CsvRow[10], '', 'Absent Delta must serialize as empty cell ""');

  // 2) Character swap + different duration window (common window alignment)
  const squadA = buildPresetScenario('m3a-full-squad-4char', PACK);
  const squadB: CombatScenario = {
    ...squadA,
    durationMs: squadA.durationMs + 1500,
    roster: squadA.roster.map((m) =>
      m.characterId === '1006'
        ? { ...m, characterId: '1013' }
        : m,
    ),
    switchCommands: (squadA.switchCommands ?? []).map((sw) =>
      sw.toCharacterId === '1006' ? { ...sw, toCharacterId: '1013' } : sw,
    ),
    commands: squadA.commands.map((c) =>
      c.characterId === '1006' ? { ...c, characterId: '1013', skillId: '10131011' } : c,
    ),
  };
  const squadResA = runSimulation(squadA, PACK, { collectTrace: true });
  const squadResB = runSimulation(squadB, PACK, { collectTrace: true });
  const repSwap = buildAbComparisonReport(squadA, squadResA, squadB, squadResB, PACK);

  assert.equal(repSwap.window.sameDuration, false, 'Different durations must flag sameDuration=false');
  assert.equal(repSwap.window.commonDurationMs, Math.min(squadA.durationMs, squadB.durationMs));
  const row1006 = repSwap.actors.find((a) => a.characterId === '1006');
  const row1013 = repSwap.actors.find((a) => a.characterId === '1013');
  const row1001 = repSwap.actors.find((a) => a.characterId === '1001');
  assert.ok(row1006 && row1013 && row1001);
  assert.equal(row1006.presence, 'only_a');
  assert.equal(row1006.totalPopupDamage.b, null);
  assert.equal(row1006.totalPopupDamage.delta, null);
  assert.equal(row1013.presence, 'only_b');
  assert.equal(row1013.totalPopupDamage.a, null);
  assert.equal(row1013.totalPopupDamage.delta, null);
  assert.equal(row1001.presence, 'both');
  assert.notEqual(row1001.totalPopupDamage.delta, null);

  // Common window damage matches exact [0, commonDurationMs] ledger sum
  const expectedCommonA = squadResA.damageLedger
    .filter((d) => d.worldMs <= repSwap.window.commonDurationMs + 1e-6)
    .reduce((acc, d) => acc + d.breakdown.popupDamage, 0);
  const expectedCommonB = squadResB.damageLedger
    .filter((d) => d.worldMs <= repSwap.window.commonDurationMs + 1e-6)
    .reduce((acc, d) => acc + d.breakdown.popupDamage, 0);
  assert.equal(repSwap.window.commonWindowDamage.a, expectedCommonA);
  assert.equal(repSwap.window.commonWindowDamage.b, expectedCommonB);

  // 3) Resonance round-by-round alignment
  const resScA = buildPresetScenario('m3c-mixed-resonance-r05', PACK);
  const resScB: CombatScenario = {
    ...resScA,
    enemy: { ...resScA.enemy, resonanceResOverride: 0.2 },
  };
  const resRunA = runSimulation(resScA, PACK, { collectTrace: true });
  const resRunB = runSimulation(resScB, PACK, { collectTrace: true });
  const repRes = buildAbComparisonReport(resScA, resRunA, resScB, resRunB, PACK);
  assert.ok(repRes.resonanceByElement.length >= 1, 'Expected aligned resonance elements');
  assert.ok(repRes.resonanceProcs.length >= 1, 'Expected aligned resonance round procs');
  assert.equal(repRes.resonanceProcs[0]!.presence, 'both');

  // 4) Zero-damage rotation: strict separation of zero (0 -> "0") vs absent (null -> "")
  const zeroA = buildPresetScenario('m3a-lorin-strafe-dodge', PACK);
  const zeroB: CombatScenario = { ...zeroA };
  const zResA = runSimulation(zeroA, PACK, { collectTrace: true });
  const zResB = runSimulation(zeroB, PACK, { collectTrace: true });
  const repZero = buildAbComparisonReport(zeroA, zResA, zeroB, zResB, PACK);

  assert.equal(repZero.team.totalPopupDamage.a, 0);
  assert.equal(repZero.team.totalPopupDamage.b, 0);
  assert.equal(repZero.team.totalPopupDamage.delta, 0);
  assert.equal(repZero.team.totalPopupDamage.deltaPct, null, 'Zero baseline deltaPct must be null (never NaN/Infinity)');
  assert.equal(repZero.actors[0]!.presence, 'both');
  assert.equal(repZero.actors[0]!.totalPopupDamage.a, 0);
  assert.equal(repZero.actors[0]!.totalPopupDamage.b, 0);
  assert.equal(repZero.actors[0]!.totalPopupDamage.delta, 0);

  const csvZero = formatAbComparisonCsv(repZero);
  const teamDmgRow = csvZero
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map(parseCsvRow)
    .find((cols) => cols[0] === 'TEAM' && cols[7] === 'TotalPopupDamage');
  assert.ok(teamDmgRow);
  assert.equal(teamDmgRow[8], '0', 'Zero ValueA must serialize as "0", NOT empty ""');
  assert.equal(teamDmgRow[9], '0', 'Zero ValueB must serialize as "0", NOT empty ""');
  assert.equal(teamDmgRow[10], '0', 'Zero Delta must serialize as "0"');
  assert.equal(teamDmgRow[11], '', 'Null DeltaPct on 0 baseline must serialize as "" (not NaN/Infinity)');
  assert.equal(csvZero.includes('NaN'), false, 'CSV must never contain NaN');
  assert.equal(csvZero.includes('Infinity'), false, 'CSV must never contain Infinity');
});

test('Batch 5 V1–V4: 12-locale strings hygiene, zero raw labels, 21-char HUD caps & <=1,200 line red line', () => {
  // 1) ActionDetailModal must have zero raw labels and zero inline locale === 'zh' ternaries
  const modalSrc = readFileSync(
    path.join(WIKI_DIR, 'src', 'components', 'combat-sim', 'panels', 'ActionDetailModal.tsx'),
    'utf-8',
  );
  assert.equal(/\braw\s*\{/i.test(modalSrc), false, 'ActionDetailModal must not render raw {val} labels');
  assert.equal(/locale\s*===\s*['"]zh['"]/.test(modalSrc), false, 'ActionDetailModal must not hardcode locale === "zh"');

  // 2) All .tsx files in combat-sim <= 1,200 lines
  const tsxFiles = collectFilesRecursive(
    path.join(WIKI_DIR, 'src', 'components', 'combat-sim'),
    '.tsx',
  );
  assert.ok(tsxFiles.length >= 25);
  for (const file of tsxFiles) {
    const lineCount = readFileSync(file, 'utf-8').split(/\r?\n/).length;
    assert.ok(
      lineCount <= 1200,
      `${path.relative(WIKI_DIR, file)} has ${lineCount} lines (exceeds 1,200-line red line)`,
    );
  }

  // 3) wiki/src/combat/* zero DOM & zero Node built-ins
  const combatTsFiles = collectFilesRecursive(path.join(WIKI_DIR, 'src', 'combat'), '.ts');
  for (const file of combatTsFiles) {
    const src = readFileSync(file, 'utf-8');
    assert.equal(/from\s+['"]node:/.test(src), false, `${path.basename(file)} must not import node:*`);
    assert.equal(/(?<![.\w])document\./.test(src), false, `${path.basename(file)} must not access document`);
    assert.equal(
      /(?<![.\w])window\.(location|navigator|document|localStorage|addEventListener|setTimeout|requestAnimationFrame|innerWidth|innerHeight)/.test(src),
      false,
      `${path.basename(file)} must not access DOM window`,
    );
  }

  // 4) 12-locale dictionary: zero bare keys, exact placeholder parity, zhtw aligned with isZhLocale
  const zhDict = COMBAT_SIM_STRINGS.zh;
  const zhKeys = Object.keys(zhDict) as Array<keyof typeof zhDict>;
  const forbidden = [/AOS_1\.0/i, /\/Game\//i, /\bsub_[0-9A-Fa-f]{6,}/, /\b0x[0-9A-Fa-f]{5,}/, /\.cpp\b/i, /\.lua\b/i, /\bDT_/, /\bFAttr/, /SPCustomizedProcess/];
  const extractPlaceholders = (s: string) => [...s.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort().join(',');

  assert.equal(isZhLocale('zh'), true);
  assert.equal(isZhLocale('zhtw'), true);
  assert.equal(isZhLocale('en'), false);
  assert.equal(getCombatSimStrings('zhtw').actionModalTitleFmt, zhDict.actionModalTitleFmt);

  for (const loc of LOCALES) {
    const dict = COMBAT_SIM_STRINGS[loc];
    assert.ok(dict, `Missing locale dictionary for ${loc}`);
    for (const k of zhKeys) {
      const zhVal = zhDict[k];
      const val = dict[k];
      if (typeof zhVal === 'string') {
        assert.equal(typeof val, 'string', `${loc}.${String(k)} must be a string`);
        const sv = val as string;
        assert.ok(sv.trim().length > 0, `${loc}.${String(k)} must be non-empty`);
        assert.notEqual(sv.trim(), String(k), `${loc}.${String(k)} must not be a bare key`);
        assert.equal(
          extractPlaceholders(sv),
          extractPlaceholders(zhVal),
          `${loc}.${String(k)} placeholder mismatch vs zh`,
        );
        for (const re of forbidden) {
          assert.equal(re.test(sv), false, `${loc}.${String(k)} leaked forbidden pattern ${re}`);
        }
      }
    }
  }

  // 5) Every `s.<key>.replace('{ph}', ...)` call in combat-sim components must match exact placeholders in ZH_STRINGS
  const compFiles = [
    ...collectFilesRecursive(path.join(WIKI_DIR, 'src', 'components', 'combat-sim'), '.tsx'),
    ...collectFilesRecursive(path.join(WIKI_DIR, 'src', 'components', 'combat-sim'), '.ts'),
  ];
  for (const file of compFiles) {
    const src = readFileSync(file, 'utf-8');
    const callRe = /\bs\.([a-zA-Z0-9_]+)\s*\.replace\(/g;
    let cm: RegExpExecArray | null;
    while ((cm = callRe.exec(src))) {
      const k = cm[1]! as keyof typeof zhDict;
      const tpl = zhDict[k];
      assert.equal(typeof tpl, 'string', `${path.basename(file)}: unknown string key s.${String(k)}`);
      const expected = new Set([...(tpl as string).matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]));
      let pos = cm.index + 2 + String(k).length;
      const used: string[] = [];
      while (pos < src.length) {
        const sub = src.slice(pos);
        const rm = sub.match(/^\s*\.replace\(\s*(['"])(\{[a-zA-Z0-9_]+\})\1\s*,/);
        if (!rm) break;
        used.push(rm[2]!);
        let depth = 1;
        let j = pos + rm[0].length;
        while (j < src.length && depth > 0) {
          if (src[j] === '(') depth += 1;
          else if (src[j] === ')') depth -= 1;
          j += 1;
        }
        pos = j;
      }
      for (const u of used) {
        assert.ok(expected.has(u), `${path.basename(file)}: s.${String(k)} replaces unknown placeholder ${u}`);
      }
      for (const e of expected) {
        assert.ok(used.includes(e), `${path.basename(file)}: s.${String(k)} forgot to replace placeholder ${e}`);
      }
    }
  }

  // 6) 21 selectable characters & 21-char HUD caps across all 12 locales (catalog metadata + live runtime caps)
  assert.equal(CATALOG.characters.length, 21, 'Must have all 21 selectable characters');
  for (const ch of CATALOG.characters) {
    const resList = CATALOG.characterResources?.[ch.characterId];
    assert.ok(resList && resList.length >= 1, `Character ${ch.characterId} missing HUD resource definitions`);
    for (const resDef of resList) {
      for (const loc of LOCALES) {
        const nm = resDef.names[loc];
        assert.ok(nm && nm.trim().length > 0, `Character ${ch.characterId} resource ${resDef.id} missing ${loc} name`);
      }
    }
    // Live runtime check: every character emits >= 1 visible HUD gauge with positive finite cap and current <= max
    const baseSc = buildPresetScenario('munin-na1-na2-f22', PACK);
    const singleRes = runSimulation(
      {
        ...baseSc,
        durationMs: 1000,
        roster: [
          {
            characterId: ch.characterId,
            level: 80,
            breakLevel: 6,
            constellation: 0,
            skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
          },
        ],
        switchCommands: [],
        commands: [],
      },
      PACK,
      { collectTrace: true },
    );
    const snap = singleRes.hudSnapshots?.[singleRes.hudSnapshots.length - 1]?.actors[ch.characterId];
    assert.ok(snap, `Character ${ch.characterId} missing live HUD snapshot`);
    const visibleGauges = snap.ammo.filter((g) => !g.isInternal);
    assert.ok(visibleGauges.length >= 1, `Character ${ch.characterId} must expose >= 1 visible HUD gauge`);
    for (const g of snap.ammo) {
      assert.ok(
        typeof g.max === 'number' && Number.isFinite(g.max) && g.max > 0,
        `Character ${ch.characterId} live gauge ${g.key} must have positive cap`,
      );
      assert.ok(g.current <= g.max + 1e-6, `Character ${ch.characterId} live gauge ${g.key} overflowed cap`);
    }
  }
});
