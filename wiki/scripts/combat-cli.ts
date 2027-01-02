#!/usr/bin/env node
/**
 * Silver Palace Combat Simulator — Unified Node 24 Native TypeScript CLI (P1 + Phase D3)
 *
 * Legacy flag usage (preserved 100%):
 *   node scripts/combat-cli.ts --preset munin-na1-na2 [--frame 22] [--contact first_valid_frame|whiff] [--fps 60] [--mode engine_tick|ideal_60hz] [--json]
 *   node scripts/combat-cli.ts --diff-preset munin-f21-vs-f22
 *   node scripts/combat-cli.ts --scenario path/to/scenario.json [--mc 1000] [--json]
 *
 * Unified subcommands (Phase D3):
 *   node scripts/combat-cli.ts decode <SP1-code|#s=hash|file.json|file.dsl|preset:id>
 *   node scripts/combat-cli.ts replay <input> [--format json|md]
 *   node scripts/combat-cli.ts compact <input> [--mode preserve_damage|shortest_time] [--json]
 *   node scripts/combat-cli.ts rank-loadout <input> --char <charId> [--max-results 10] [--json]
 *   node scripts/combat-cli.ts search <input> [--mode macro|beam] [--strategy standard_cycle|burst_on_stun|offensive_assist] [--quality fast|deep] [--depth 4] [--beam 4] [--json]
 *   node scripts/combat-cli.ts verify-mc <input> [--iterations 200|1000] [--json]
 *   node scripts/combat-cli.ts audit-curated [--file ../WikiOutput/combat/curated_rotations.json] [--json]
 */

import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPresetScenario,
  COMBAT_PRESET_LIST,
  validateScenario,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  auditCuratedRotationsPack,
  buildRotationContributionSummary,
  compactRotationTimings,
  computeSquadInvestmentCost,
  decodeScenarioFromShareCode,
  decodeScenarioFromShareHash,
  diffSimulationRuns,
  encodeScenarioToShareCode,
  extractCandidateEvalMetric,
  extractOptimizerSkillPalette,
  formatInvestmentCostLabel,
  investmentLookupFromPack,
  optimizeRotationBeamSearch,
  parseDslToScenario,
  parseScenarioJson,
  rankCharacterLoadouts,
  runMacroRotationSearch,
  runMonteCarloSimulation,
  runRotationWithMode,
  runSimulation,
  sanitizeScenarioForPublicShare,
  type AffixIrPack,
  type CharacterCombatShard,
  type ClockMode,
  type CombatCore,
  type CombatForwardChainsPack,
  type CombatManifest,
  type CombatScenario,
  type CompactionMode,
  type ContactPolicy,
  type CuratedRotationsPack,
  type DslCatalog,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type MacroSearchQuality,
  type MacroSearchStrategy,
  type SimRunResult,
  type SupportedFps,
} from '../src/combat/index.ts';
import { buildCombatSimEntityCatalog } from '../src/data/combatSimCatalog.ts';
import { loadoutCatalogFromEntityCatalog } from '../src/components/combat-sim/catalogAdapters.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_COMBAT_DIR =
  process.env.COMBAT_PACK_DIR || path.resolve(__dirname, '..', '..', 'WikiOutput', 'combat');

export function loadCombatPackFromDisk(combatDir: string = DEFAULT_COMBAT_DIR): LoadedCombatPack {
  const manifest = JSON.parse(
    readFileSync(path.join(combatDir, 'manifest.json'), 'utf-8'),
  ) as CombatManifest;
  const readShard = <T>(relPath: string, expectedSha: string): T => {
    const raw = readFileSync(path.join(combatDir, relPath));
    const actualSha = crypto.createHash('sha256').update(raw).digest('hex');
    if (actualSha !== expectedSha) {
      throw new Error(`SHA-256 mismatch for ${relPath}: ${actualSha} != ${expectedSha}`);
    }
    return JSON.parse(raw.toString('utf-8')) as T;
  };
  const core = readShard<CombatCore>(manifest.shards.core.path, manifest.shards.core.sha256);
  const affixIr = readShard<AffixIrPack>(
    manifest.shards.affixIr.path,
    manifest.shards.affixIr.sha256,
  );
  const chars: Record<string, CharacterCombatShard> = {};
  for (const [cid, rec] of Object.entries(manifest.shards.chars)) {
    chars[cid] = readShard<CharacterCombatShard>(rec.path, rec.sha256);
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const [eid, rec] of Object.entries(manifest.shards.enemies)) {
    enemies[eid] = readShard<EnemyCombatShard>(rec.path, rec.sha256);
  }
  const forwardChains = manifest.optionalShards?.forwardChains
    ? readShard<CombatForwardChainsPack>(
        manifest.optionalShards.forwardChains.path,
        manifest.optionalShards.forwardChains.sha256,
      )
    : undefined;
  return { manifest, core, affixIr, chars, enemies, ...(forwardChains ? { forwardChains } : {}) };
}

function buildDslCatalogFromPack(pack: LoadedCombatPack): DslCatalog {
  return {
    characters: Object.entries(pack.chars).map(([characterId, shard]) => {
      const seen = new Set<string>();
      const actionTypeBySlug = new Map(
        shard.actions.map((a) => [a.slug, a.primarySkillType]),
      );
      const skills: { skillId: string; actionSlug: string; primarySkillType?: string }[] = [];
      for (const cmd of shard.commands) {
        if (seen.has(cmd.skillId)) continue;
        seen.add(cmd.skillId);
        skills.push({
          skillId: cmd.skillId,
          actionSlug: cmd.actionSlug,
          primarySkillType: actionTypeBySlug.get(cmd.actionSlug),
        });
      }
      return { characterId, skills };
    }),
    enemies: Object.entries(pack.enemies).map(([enemyId, shard]) => ({
      enemyId,
      moveTagIds: Object.keys(shard.moves).map(Number).filter(Number.isFinite),
    })),
  };
}

/**
 * Decodes any supported CLI input (`SP1-...`, `#s=...`, URL with `#s=...`, `preset:<id>`,
 * JSON file, or rotation DSL file) into a normalized CombatScenario.
 */
async function resolveInputScenario(
  input: string,
  pack: LoadedCombatPack,
  basePreset = 'munin-na1-na2-f22',
): Promise<CombatScenario> {
  const trimmed = input.trim();
  const normalizePack = (sc: CombatScenario): CombatScenario => ({
    ...sc,
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
  });

  if (trimmed.startsWith('preset:')) {
    const pid = trimmed.slice('preset:'.length);
    return buildPresetScenario(pid, pack);
  }
  if (trimmed.startsWith('SP1-')) {
    const decoded = await decodeScenarioFromShareCode(trimmed, pack.manifest.packHash);
    if (!decoded.ok) throw new Error(`Failed to decode SP1 code: ${decoded.message}`);
    return normalizePack(decoded.scenario);
  }
  const hashIdx = trimmed.indexOf('#s=');
  if (hashIdx >= 0 || trimmed.startsWith('s=')) {
    const rawHash = hashIdx >= 0 ? trimmed.slice(hashIdx) : `#${trimmed}`;
    const decoded = await decodeScenarioFromShareHash(rawHash, pack.manifest.packHash);
    if (!decoded.ok) throw new Error(`Failed to decode #s= hash: ${decoded.message}`);
    return normalizePack(decoded.scenario);
  }
  if (existsSync(trimmed)) {
    const content = readFileSync(trimmed, 'utf-8').trim();
    if (content.startsWith('SP1-')) {
      const decoded = await decodeScenarioFromShareCode(content, pack.manifest.packHash);
      if (!decoded.ok) throw new Error(`Failed to decode SP1 file: ${decoded.message}`);
      return normalizePack(decoded.scenario);
    }
    if (content.startsWith('{')) {
      const parsed = parseScenarioJson(content, pack.manifest.packHash);
      if (!parsed.ok) throw new Error(`Invalid scenario JSON: ${parsed.message}`);
      return normalizePack(parsed.scenario);
    }
    // Treat as rotation DSL text anchored on basePreset
    const base = buildPresetScenario(basePreset, pack);
    const dslRes = parseDslToScenario(content, base, buildDslCatalogFromPack(pack));
    if (!dslRes.ok) {
      throw new Error(
        `DSL parse errors:\n${dslRes.diagnostics.map((d) => `  L${d.line} [${d.code}] ${d.message}`).join('\n')}`,
      );
    }
    return normalizePack(dslRes.scenario);
  }
  if (COMBAT_PRESET_LIST.some((p) => p.id === trimmed)) {
    return buildPresetScenario(trimmed, pack);
  }
  throw new Error(`Unrecognized scenario input: ${input}`);
}

function makeMuninNa1Na2Scenario(
  pack: LoadedCombatPack,
  na2Frame: number,
  contactPolicy: ContactPolicy,
  clockMode: ClockMode,
  fps: SupportedFps,
): CombatScenario {
  return {
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
    clockMode,
    fps,
    rngMode: RNG_MODE.Deterministic,
    seed: 20261229,
    durationMs: 3000,
    roster: [{ characterId: '1001', level: 80, constellation: 0, skillLevels: { basic: 1 } }],
    enemy: { enemyId: '30001', scenarioKey: 'default', level: 80, defenseOverride: 1000 },
    commands: [
      {
        id: 'na1',
        characterId: '1001',
        skillId: '10011011',
        anchor: { type: 'world', timeMs: 0 },
        contactPolicy,
      },
      {
        id: 'na2',
        characterId: '1001',
        skillId: '10011021',
        anchor: { type: 'relative', afterCmdId: 'na1', localFrame: na2Frame },
        contactPolicy,
      },
    ],
  };
}

function makeBuff150101DotScenario(
  pack: LoadedCombatPack,
  clockMode: ClockMode,
  fps: SupportedFps,
  immediate: boolean = true,
): CombatScenario {
  return {
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
    clockMode,
    fps,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ForcedNonCrit,
    seed: 20261229,
    durationMs: 5500,
    roster: [
      {
        characterId: '1001',
        level: 80,
        constellation: 0,
        skillLevels: { basic: 1 },
        panelOverrides: { ATK: 2000 },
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
    initialBuffs: [
      {
        targetId: 'enemy:30001',
        sourceId: '1001',
        buffId: 1501,
        level: 1,
        stacks: 1,
        defOverride: { immediate },
      },
    ],
    commands: [],
  };
}

function printHumanSummary(label: string, res: SimRunResult): void {
  console.log(`=== ${label} ===`);
  console.log(
    `status=${res.status} mode=${res.clockMode}@${res.fps}fps fingerprint=${res.fingerprint} ` +
      `events=${res.metrics.totalEvents} accepted=${res.metrics.acceptedCommands} rejected=${res.metrics.rejectedCommands} ` +
      `hits=${res.metrics.totalHits} (crit=${res.metrics.critHits}) popupTotal=${res.metrics.totalPopupDamage} ` +
      `dps=${res.metrics.dps.toFixed(2)} hitStops=${res.metrics.hitStopCount} ` +
      `actorLostMs=${res.metrics.totalActorTimeLostToHitStopMs.toFixed(2)}`,
  );
  for (const panel of Object.values(res.actorPanels)) {
    console.log(
      `  panel[${panel.characterId} Lv.${panel.level}]: ATK=${panel.atkDisplay} (raw ${panel.atkRaw.toFixed(4)}) ` +
        `HP=${panel.maxHpDisplay} DEF=${panel.defDisplay} CR=${(panel.critChanceBp / 100).toFixed(2)}% CD=${(panel.critDamageBp / 100).toFixed(2)}%`,
    );
  }
  for (const [cid, out] of Object.entries(res.commandOutcomes)) {
    console.log(
      `  cmd[${cid}]: ${out.status.toUpperCase()} frame=${out.frame ?? '-'} worldMs=${out.worldMs ?? '-'} ` +
        `localF=${out.actorLocalFrame ?? '-'} reason=${out.reasonCode ?? 'OK'} (${out.detail})`,
    );
  }
  if (res.damageLedger.length > 0) {
    console.log('  damage bill:');
    for (const d of res.damageLedger) {
      const b = d.breakdown;
      console.log(
        `    F${d.frame} (${d.worldMs.toFixed(2)}ms) atk=${d.attackId} [${b.route}] ` +
          `src=${b.sourceValue.toFixed(4)} def=${b.defZone.toFixed(4)} scale=${b.effectiveScale.toFixed(4)} ` +
          `crit=${b.critTriggered ? `${b.critMult.toFixed(2)}x` : 'no'} shield=${b.shieldAbsorbed.toFixed(2)} ` +
          `raw=${b.finalDamageRaw.toFixed(4)} -> popup=${b.popupDamage} hpLoss=${b.actualHpLoss.toFixed(2)}`,
      );
    }
  }
  if (res.buffCoverage.length > 0) {
    console.log('  buff 3-metric coverage:');
    for (const bc of res.buffCoverage) {
      console.log(
        `    [${bc.targetId}] buff=${bc.buffId}: time=${(bc.timeCoverageRatio * 100).toFixed(1)}% (${bc.activeMs.toFixed(1)}ms, avgStacks=${bc.weightedAvgStacks.toFixed(2)}) ` +
          `hit=${(bc.hitCoverageRatio * 100).toFixed(1)}% (${bc.coveredHits}/${bc.qualifiedHits}) ` +
          `dmg=${(bc.damageCoverageRatio * 100).toFixed(1)}% dotTicks=${bc.totalDotTicks}`,
      );
    }
  }
  if (res.enemyState.enemyCastCount > 0 || res.enemyState.counterattack.max > 0) {
    console.log(
      `  enemy[${res.enemyState.enemyId}:${res.enemyState.scenarioKey}] interval=${res.enemyState.attackIntervalSec}s ` +
        `casts=${res.enemyState.enemyCastCount} warnings=${res.enemyState.warningCount} hits=${res.enemyState.enemyHitCount} ` +
        `stun=${res.enemyState.poise.currentStun}/${res.enemyState.poise.maxStun} weak=${res.enemyState.poise.isWeak} ` +
        `counter=${res.enemyState.counterattack.currentValue.toFixed(2)}/${res.enemyState.counterattack.max} (bbFull=${res.enemyState.counterattack.blackboardIsFull})`,
    );
  }
  if (
    res.teamShieldRemaining > 0 ||
    Object.values(res.playerSurvival).some(
      (p) => p.damageTakenRaw > 0 || p.defuses > 0 || p.perfectDodges > 0 || p.blocks > 0,
    )
  ) {
    console.log(`  teamShieldRemaining=${res.teamShieldRemaining.toFixed(2)}`);
    for (const ps of Object.values(res.playerSurvival)) {
      console.log(
        `    player[${ps.characterId}]: HP=${ps.currentHp.toFixed(1)}/${ps.maxHp.toFixed(1)} ` +
          `dmgIn=${ps.damageTakenRaw.toFixed(1)} shieldAbs=${ps.damageAbsorbedByShield.toFixed(1)} ` +
          `hpLoss=${ps.actualHpLoss.toFixed(1)} defuse=${ps.defuses} pDodge=${ps.perfectDodges} block=${ps.blocks}`,
      );
    }
  }
  console.log('  key events:');
  for (const ev of res.events) {
    if (
      ev.kind === 'COMMAND_ACCEPTED' ||
      ev.kind === 'COMMAND_REJECTED' ||
      ev.kind === 'MOVE_CANCEL_ACCEPTED' ||
      ev.kind === 'HIT_CONTACT' ||
      ev.kind === 'HITSTOP_APPLIED' ||
      ev.kind === 'CUSTOMIZER_ATTACK' ||
      ev.kind === 'BONUS_ATTACK_APPLIED' ||
      ev.kind === 'BUFF_ACQUIRED' ||
      ev.kind === 'BUFF_REMOVED' ||
      ev.kind === 'BUFF_EXPIRED' ||
      ev.kind === 'BUFF_DOT_TICK' ||
      ev.kind === 'COAXIAL_TRIGGERED' ||
      ev.kind === 'CHARACTER_SWITCH' ||
      ev.kind === 'SWITCH_REJECTED' ||
      ev.kind === 'TEAM_SHIELD_APPLIED' ||
      ev.kind === 'ENEMY_WARNING_START' ||
      ev.kind === 'ENEMY_HIT_CONTACT' ||
      ev.kind === 'PLAYER_DEFENSE_REACTION' ||
      ev.kind === 'PLAYER_DAMAGE_TAKEN' ||
      ev.kind === 'CAST_EXIT'
    ) {
      console.log(
        `    #${ev.seq} F${ev.frame}.${ev.subStep} world=${ev.worldMs.toFixed(2)}ms combat=${ev.combatMs.toFixed(2)}ms ` +
          `localF=${ev.actorLocalFrame ?? '-'} ${ev.kind} skill=${ev.skillId ?? '-'} atk=${ev.attackId ?? '-'} ` +
          `${ev.reasonCode ?? ev.detail ?? ''}`,
      );
    }
  }
}

function parseArg(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

const SUBCOMMANDS = new Set([
  'decode',
  'replay',
  'compact',
  'rank-loadout',
  'search',
  'verify-mc',
  'audit-curated',
]);

async function runSubcommand(
  subcmd: string,
  rest: string[],
  pack: LoadedCombatPack,
  combatDir: string,
): Promise<void> {
  const asJson = rest.includes('--json');

  if (subcmd === 'decode') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) throw new Error('Usage: combat-cli.ts decode <SP1-code|#s=hash|file|preset>');
    const basePreset = parseArg(rest, '--base') ?? 'munin-na1-na2-f22';
    const sc = await resolveInputScenario(input, pack, basePreset);
    console.log(JSON.stringify(sanitizeScenarioForPublicShare(sc), null, 2));
    return;
  }

  if (subcmd === 'replay') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) throw new Error('Usage: combat-cli.ts replay <input> [--format json|md]');
    const format = parseArg(rest, '--format') ?? (asJson ? 'json' : 'md');
    const sc = await resolveInputScenario(input, pack);
    const { result, modeReport } = runRotationWithMode(sc, pack, { collectTrace: true });
    const contribution =
      result.status === 'ok' ? buildRotationContributionSummary(sc, result, pack) : null;
    const investmentCost = computeSquadInvestmentCost(sc, investmentLookupFromPack(pack));

    if (format === 'json') {
      console.log(
        JSON.stringify(
          {
            status: result.status,
            fingerprint: result.fingerprint,
            clockMode: result.clockMode,
            fps: result.fps,
            metrics: result.metrics,
            investmentCost,
            modeReport,
            contribution,
            actorPanels: result.actorPanels,
            commandOutcomes: result.commandOutcomes,
          },
          null,
          2,
        ),
      );
    } else {
      const lines: string[] = [
        `# Silver Palace Combat Replay Report`,
        ``,
        `- **Status**: \`${result.status}\` | **Clock**: \`${result.clockMode}@${result.fps}fps\` | **Fingerprint**: \`${result.fingerprint}\``,
        `- **Total Damage**: ${result.metrics.totalPopupDamage.toLocaleString()} | **DPS**: ${result.metrics.dps.toFixed(2)} | **Accepted**: ${result.metrics.acceptedCommands}/${sc.commands.length} (Rejected: ${result.metrics.rejectedCommands})`,
        `- **Investment Cost**: ${formatInvestmentCostLabel(investmentCost, 'zh')}`,
      ];
      if (modeReport.cycle) {
        lines.push(
          `- **Repeatable Cycle**: sustainable=\`${modeReport.cycle.sustainable}\` | Repeatable DPS=${modeReport.cycle.repeatableDps.toFixed(2)}`,
        );
      }
      if (modeReport.kill) {
        lines.push(
          `- **Kill Mode**: killed=\`${modeReport.kill.killed}\` | TTK=${modeReport.kill.killCombatMs !== null ? `${(modeReport.kill.killCombatMs / 1000).toFixed(2)}s` : 'N/A'}`,
        );
      }
      if (contribution) {
        lines.push(
          ``,
          `| Actor | Damage | Share% | Field(s) | On-Field DPS | Stun | Min Single ER% | Min Loop ER% |`,
          `|---|---:|---:|---:|---:|---:|---:|---:|`,
        );
        for (const a of contribution.actors) {
          const singleEr =
            a.ultimateEfficiency.minimumSinglePct === undefined
              ? '—'
              : a.ultimateEfficiency.minimumSinglePct === null
                ? '∞'
                : `${a.ultimateEfficiency.minimumSinglePct.toFixed(1)}%`;
          const loopEr =
            a.ultimateEfficiency.minimumLoopPct === undefined
              ? '—'
              : a.ultimateEfficiency.minimumLoopPct === null
                ? '∞'
                : `${a.ultimateEfficiency.minimumLoopPct.toFixed(1)}%`;
          lines.push(
            `| ${a.characterId} | ${a.totalPopupDamage.toLocaleString()} | ${a.damageSharePct.toFixed(1)}% | ${(a.fieldMs / 1000).toFixed(2)} | ${a.dpsOnField.toFixed(1)} | ${a.stunApplied.toFixed(1)} | ${singleEr} | ${loopEr} |`,
          );
        }
      }
      console.log(lines.join('\n'));
    }
    if (result.status !== 'ok') process.exitCode = 1;
    return;
  }

  if (subcmd === 'compact') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) {
      throw new Error('Usage: combat-cli.ts compact <input> [--mode preserve_damage|shortest_time]');
    }
    const modeArg = parseArg(rest, '--mode');
    const mode: CompactionMode = modeArg === 'shortest_time' ? 'shortest_time' : 'preserve_damage';
    const sc = await resolveInputScenario(input, pack);
    const out = compactRotationTimings(sc, pack, { mode });
    if (asJson) {
      console.log(JSON.stringify(out, null, 2));
    } else {
      console.log(
        `Compact (${mode}): framesSaved=${out.totalFramesSaved} switchesCompacted=${out.switchesCompacted} ` +
          `finish=${out.baselineFinishMs.toFixed(0)}ms->${out.optimizedFinishMs.toFixed(0)}ms ` +
          `dmg=${out.baselineDamage}->${out.optimizedDamage} dps=${out.baselineDps.toFixed(2)}->${out.optimizedDps.toFixed(2)} ` +
          `(${out.elapsedMs.toFixed(1)}ms)`,
      );
    }
    return;
  }

  if (subcmd === 'rank-loadout') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) throw new Error('Usage: combat-cli.ts rank-loadout <input> --char <charId>');
    const sc = await resolveInputScenario(input, pack);
    const charId = parseArg(rest, '--char') ?? sc.roster[0]?.characterId;
    if (!charId) throw new Error('Missing --char <charId>');
    const maxResults = Number(parseArg(rest, '--max-results') ?? '5');
    const topN = Number.isFinite(maxResults) && maxResults > 0 ? maxResults : 5;
    const entityCat = buildCombatSimEntityCatalog();
    const rankCat = loadoutCatalogFromEntityCatalog(entityCat, 'zh');
    const res = await rankCharacterLoadouts(
      sc,
      rankCat,
      charId,
      async (batch) =>
        batch.map((cand) =>
          extractCandidateEvalMetric(cand, runSimulation(cand, pack, { collectTrace: false })),
        ),
    );
    if (asJson) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log(
        `Loadout Ranking for char=${charId} (candidates=${res.totalCandidates}, baseline=${res.baselineTeamDamage}, ${res.elapsedMs.toFixed(1)}ms):`,
      );
      for (const cat of ['motive', 'suit', 'main', 'enchant'] as const) {
        const list = res.byCategory[cat] ?? [];
        if (list.length === 0) continue;
        console.log(`  [${cat}]`);
        for (const [idx, e] of list.slice(0, topN).entries()) {
          console.log(
            `    #${idx + 1} ${e.label} -> dmg=${e.teamDamage} (${e.teamDeltaPct >= 0 ? '+' : ''}${e.teamDeltaPct.toFixed(2)}%) dps=${e.teamDps.toFixed(2)}`,
          );
        }
      }
    }
    return;
  }

  if (subcmd === 'search') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) {
      throw new Error(
        'Usage: combat-cli.ts search <input> [--mode macro|beam] [--strategy standard_cycle|burst_on_stun|offensive_assist] [--quality fast|deep]',
      );
    }
    const sc = await resolveInputScenario(input, pack);
    const searchMode = parseArg(rest, '--mode') ?? 'macro';
    if (searchMode === 'beam') {
      const depth = Number(parseArg(rest, '--depth') ?? '4');
      const beamWidth = Number(parseArg(rest, '--beam') ?? '4');
      const palette = extractOptimizerSkillPalette(sc, pack, { onlyDefaultSelected: false });
      const res = await optimizeRotationBeamSearch(sc, pack, {
        depth: Number.isFinite(depth) ? depth : 4,
        beamWidth: Number.isFinite(beamWidth) ? beamWidth : 4,
        palette,
        enabledSkillKeys: palette.filter((p) => p.defaultSelected).map((p) => p.key),
        allowSwitching: sc.roster.length > 1,
      });
      if (asJson) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        console.log(
          `Beam Search (depth=${depth}, beam=${beamWidth}, evals=${res.totalEvaluations}, ${res.elapsedMs.toFixed(1)}ms):`,
        );
        for (const [i, c] of res.topK.entries()) {
          console.log(
            `  #${i + 1} dmg=${c.totalPopupDamage} dps=${c.dps.toFixed(2)} cmds=${c.commands.length} fp=${c.fingerprint}`,
          );
        }
      }
      return;
    }

    const stratRaw = parseArg(rest, '--strategy') ?? 'standard_cycle';
    const strategy: MacroSearchStrategy =
      stratRaw === 'burst_on_stun' || stratRaw === 'offensive_assist'
        ? stratRaw
        : 'standard_cycle';
    const qualRaw = parseArg(rest, '--quality') ?? 'fast';
    const quality: MacroSearchQuality = qualRaw === 'deep' ? 'deep' : 'fast';
    const res = await runMacroRotationSearch(sc, pack, {
      strategy,
      quality,
      forwardChains: pack.forwardChains,
    });
    if (asJson) {
      const bestCode = res.best
        ? await encodeScenarioToShareCode(sanitizeScenarioForPublicShare(res.best.scenario))
        : null;
      console.log(JSON.stringify({ ...res, bestShareCode: bestCode }, null, 2));
    } else {
      console.log(
        `Macro Search (${strategy}/${quality}, evals=${res.totalEvaluations}, ${res.elapsedMs.toFixed(1)}ms):`,
      );
      for (const [i, c] of res.candidates.entries()) {
        console.log(
          `  #${i + 1} [${c.templateLabel}] dps=${c.dps.toFixed(2)} loopDps=${c.repeatableDps.toFixed(2)} ` +
            `cycleOk=${c.cycleSustainable} killed=${c.killed} savedF=${c.framesSavedByCompaction}`,
        );
      }
    }
    return;
  }

  if (subcmd === 'verify-mc') {
    const input = rest.find((a) => !a.startsWith('--'));
    if (!input) throw new Error('Usage: combat-cli.ts verify-mc <input> [--iterations 200|1000]');
    const sc = await resolveInputScenario(input, pack);
    const iters = Number(parseArg(rest, '--iterations') ?? '200');
    if (!Number.isSafeInteger(iters) || iters <= 0) throw new Error('Invalid --iterations');
    const report = validateScenario(sc, pack);
    if (!report.ok) throw new Error(JSON.stringify(report.issues));
    const mc = runMonteCarloSimulation(
      { ...sc, rngMode: RNG_MODE.MonteCarlo1000, critPolicy: CRIT_POLICY.Roll },
      pack,
      iters,
    );
    if (asJson) {
      console.log(JSON.stringify(mc, null, 2));
    } else {
      console.log(`=== Monte Carlo (${mc.iterations} runs, ${mc.elapsedMs.toFixed(2)} ms) ===`);
      console.log(
        `  Damage: min=${mc.minDamage} p5=${mc.p5Damage} median=${mc.medianDamage} ` +
          `mean=${mc.meanDamage.toFixed(2)} p95=${mc.p95Damage} max=${mc.maxDamage}`,
      );
      console.log(
        `  DPS:    p5=${mc.p5Dps.toFixed(2)} median=${mc.medianDps.toFixed(2)} ` +
          `mean=${mc.meanDps.toFixed(2)} p95=${mc.p95Dps.toFixed(2)}`,
      );
    }
    return;
  }

  if (subcmd === 'audit-curated') {
    const curatedFile =
      parseArg(rest, '--file') ?? path.join(combatDir, 'curated_rotations.json');
    const curatedPack = JSON.parse(readFileSync(curatedFile, 'utf-8')) as CuratedRotationsPack;
    const summary = auditCuratedRotationsPack(curatedPack, pack);
    if (asJson) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.log(
        `=== Curated Rotations Audit (${summary.passed}/${summary.total} PASSED) ===`,
      );
      for (const r of summary.results) {
        const tag = r.ok ? 'PASS' : 'FAIL';
        const costStr = `${r.investmentCost.totalGold}G(${r.investmentCost.limitedGold}L/${r.investmentCost.standardGold}S)`;
        const extra =
          r.killed !== null
            ? `killed=${r.killed} ttk=${r.killCombatMs ?? '-'}ms`
            : `cycleOk=${r.cycleSustainable}${r.offensiveAssistCompliant !== null ? ` assistOk=${r.offensiveAssistCompliant}` : ''}`;
        console.log(
          `  [${tag}] ${r.id} | ${costStr} | DPS=${r.dps.toFixed(1)} (loop=${r.repeatableDps.toFixed(1)}) | cmds=${r.acceptedCommands} rej=${r.rejectedCommands} | ${extra}`,
        );
        for (const err of r.errors) {
          console.log(`         ERROR: ${err}`);
        }
      }
    }
    if (!summary.ok) {
      process.exitCode = 1;
    }
    return;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const combatDir = parseArg(args, '--pack-dir') ?? DEFAULT_COMBAT_DIR;
  const pack = loadCombatPackFromDisk(combatDir);

  if (args.length > 0 && SUBCOMMANDS.has(args[0]!)) {
    await runSubcommand(args[0]!, args.slice(1), pack, combatDir);
    return;
  }

  const asJson = args.includes('--json');
  const modeRaw = parseArg(args, '--mode') ?? CLOCK_MODE.EngineTick;
  const clockMode: ClockMode =
    modeRaw === CLOCK_MODE.Ideal60Hz ? CLOCK_MODE.Ideal60Hz : CLOCK_MODE.EngineTick;
  const fpsNum = Number(parseArg(args, '--fps') ?? '60');
  const fps: SupportedFps = fpsNum === 30 || fpsNum === 120 ? fpsNum : 60;
  const contactRaw = parseArg(args, '--contact') ?? CONTACT_POLICY.FirstValidFrame;
  const contact: ContactPolicy =
    contactRaw === CONTACT_POLICY.Whiff
      ? CONTACT_POLICY.Whiff
      : contactRaw === CONTACT_POLICY.ExplicitFrame
        ? CONTACT_POLICY.ExplicitFrame
        : CONTACT_POLICY.FirstValidFrame;

  const diffPreset = parseArg(args, '--diff-preset');
  if (diffPreset) {
    let left: SimRunResult;
    let right: SimRunResult;
    let leftLabel = '';
    let rightLabel = '';
    if (diffPreset === 'munin-f21-vs-f22') {
      leftLabel = 'Munin NA1 -> NA2 @F21';
      rightLabel = 'Munin NA1 -> NA2 @F22';
      left = runSimulation(makeMuninNa1Na2Scenario(pack, 21, contact, clockMode, fps), pack);
      right = runSimulation(makeMuninNa1Na2Scenario(pack, 22, contact, clockMode, fps), pack);
    } else if (diffPreset === 'munin-whiff-vs-hit') {
      leftLabel = 'Munin NA1 -> NA2 @F22 (Whiff)';
      rightLabel = 'Munin NA1 -> NA2 @F22 (FirstValidHit + HitStop)';
      left = runSimulation(
        makeMuninNa1Na2Scenario(pack, 22, CONTACT_POLICY.Whiff, clockMode, fps),
        pack,
      );
      right = runSimulation(
        makeMuninNa1Na2Scenario(pack, 22, CONTACT_POLICY.FirstValidFrame, clockMode, fps),
        pack,
      );
    } else {
      throw new Error(`Unknown --diff-preset: ${diffPreset}`);
    }
    const diff = diffSimulationRuns(left, right);
    if (asJson) {
      console.log(
        JSON.stringify(
          { leftLabel, rightLabel, diff, left: left.metrics, right: right.metrics },
          null,
          2,
        ),
      );
    } else {
      printHumanSummary(leftLabel, left);
      console.log('');
      printHumanSummary(rightLabel, right);
      console.log('\n=== FIRST DIVERGENCE ===');
      console.log(JSON.stringify(diff, null, 2));
    }
    return;
  }

  const scenarioFile = parseArg(args, '--scenario');
  let scenario: CombatScenario;
  let label: string;
  if (scenarioFile) {
    scenario = JSON.parse(readFileSync(scenarioFile, 'utf-8')) as CombatScenario;
    label = `Scenario ${scenarioFile}`;
  } else {
    const name = parseArg(args, '--preset') ?? 'munin-na1-na2';
    const aliases: Record<string, string> = {
      'munin-na1-na2': 'munin-na1-na2-f22',
      'munin-strafe': 'munin-strafe-10014002',
    };
    const preset = aliases[name] ?? name;
    if (name === 'buff-150101-dot') {
      scenario = makeBuff150101DotScenario(pack, clockMode, fps, true);
    } else {
      if (!COMBAT_PRESET_LIST.some((p) => p.id === preset)) {
        throw new Error('Unknown --preset ' + name);
      }
      scenario = buildPresetScenario(preset, pack, { clockMode, fps });
      if (preset === 'enemy-30001-counter' && args.includes('--enemy-scenario')) {
        scenario = {
          ...scenario,
          enemy: { ...scenario.enemy, scenarioKey: parseArg(args, '--enemy-scenario')! },
          durationMs: 10000,
        };
      }
      if (args.includes('--frame') || args.includes('--contact')) {
        scenario = {
          ...scenario,
          commands: scenario.commands.map((c, i) => ({
            ...c,
            ...(i === 0 && args.includes('--contact') ? { contactPolicy: contact } : {}),
            ...(c.anchor.type === 'relative' && args.includes('--frame')
              ? { anchor: { ...c.anchor, localFrame: Number(parseArg(args, '--frame')) } }
              : {}),
          })),
        };
      }
    }
    label = 'Preset ' + preset;
  }

  if (args.includes('--mc')) {
    const iters = Number(parseArg(args, '--mc'));
    if (!Number.isSafeInteger(iters) || iters <= 0) throw new Error('Invalid --mc count');
    const report = validateScenario(scenario, pack);
    if (!report.ok) throw new Error(JSON.stringify(report.issues));
    const mc = runMonteCarloSimulation(scenario, pack, iters);
    if (asJson) {
      console.log(JSON.stringify(mc, null, 2));
    } else {
      console.log(`=== Monte Carlo (${mc.iterations} runs, ${mc.elapsedMs.toFixed(2)} ms) ===`);
      console.log(
        `  Damage: min=${mc.minDamage} p5=${mc.p5Damage} median=${mc.medianDamage} ` +
          `mean=${mc.meanDamage.toFixed(2)} p95=${mc.p95Damage} max=${mc.maxDamage}`,
      );
      console.log(
        `  DPS:    p5=${mc.p5Dps.toFixed(2)} median=${mc.medianDps.toFixed(2)} ` +
          `mean=${mc.meanDps.toFixed(2)} p95=${mc.p95Dps.toFixed(2)}`,
      );
    }
    return;
  }

  const result = runSimulation(scenario, pack);
  if (asJson) {
    console.log(JSON.stringify({ ...result, scenario }, null, 2));
  } else {
    printHumanSummary(label, result);
  }
  if (result.status !== 'ok') {
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main();
}
