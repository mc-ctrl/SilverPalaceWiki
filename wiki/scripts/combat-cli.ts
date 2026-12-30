#!/usr/bin/env node
/**
 * Silver Palace Combat Simulator — Node 24 Native TypeScript CLI (P1)
 *
 * Usage:
 *   node scripts/combat-cli.ts --preset munin-na1-na2 [--frame 22] [--contact first_valid_frame|whiff] [--fps 60] [--mode engine_tick|ideal_60hz] [--json]
 *   node scripts/combat-cli.ts --preset munin-strafe [--json]
 *   node scripts/combat-cli.ts --diff-preset munin-f21-vs-f22
 *   node scripts/combat-cli.ts --diff-preset munin-whiff-vs-hit
 *   node scripts/combat-cli.ts --scenario path/to/scenario.json [--json]
 */

import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  buildPresetScenario, COMBAT_PRESET_LIST, validateScenario,
  CLOCK_MODE,
  CONTACT_POLICY,
  CRIT_POLICY,
  RNG_MODE,
  diffSimulationRuns,
  runMonteCarloSimulation,
  runSimulation,
  type AffixIrPack,
  type CharacterCombatShard,
  type ClockMode,
  type CombatCore,
  type CombatManifest,
  type CombatScenario,
  type ContactPolicy,
  type EnemyCombatShard,
  type LoadedCombatPack,
  type SimRunResult,
  type SupportedFps,
} from '../src/combat/index.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_COMBAT_DIR = process.env.COMBAT_PACK_DIR || path.resolve(__dirname, '..', '..', 'WikiOutput', 'combat');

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
  const affixIr = readShard<AffixIrPack>(manifest.shards.affixIr.path, manifest.shards.affixIr.sha256);
  const chars: Record<string, CharacterCombatShard> = {};
  for (const [cid, rec] of Object.entries(manifest.shards.chars)) {
    chars[cid] = readShard<CharacterCombatShard>(rec.path, rec.sha256);
  }
  const enemies: Record<string, EnemyCombatShard> = {};
  for (const [eid, rec] of Object.entries(manifest.shards.enemies)) {
    enemies[eid] = readShard<EnemyCombatShard>(rec.path, rec.sha256);
  }
  return { manifest, core, affixIr, chars, enemies };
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
  if (res.teamShieldRemaining > 0 || Object.values(res.playerSurvival).some((p) => p.damageTakenRaw > 0 || p.defuses > 0 || p.perfectDodges > 0 || p.blocks > 0)) {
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

function main(): void {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const pack = loadCombatPackFromDisk(parseArg(args, '--pack-dir') ?? DEFAULT_COMBAT_DIR);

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
      console.log(JSON.stringify({ leftLabel, rightLabel, diff, left: left.metrics, right: right.metrics }, null, 2));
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
      if (!COMBAT_PRESET_LIST.some(p => p.id === preset)) throw new Error('Unknown --preset ' + name);
      scenario = buildPresetScenario(preset, pack, { clockMode, fps });
      if (preset === 'enemy-30001-counter' && args.includes('--enemy-scenario')) {
        scenario = { ...scenario, enemy: { ...scenario.enemy, scenarioKey: parseArg(args, '--enemy-scenario')! }, durationMs: 10000 };
      }
      if (args.includes('--frame') || args.includes('--contact')) {
        scenario = { ...scenario, commands: scenario.commands.map((c, i) => ({
          ...c,
          ...(i === 0 && args.includes('--contact') ? { contactPolicy: contact } : {}),
          ...(c.anchor.type === 'relative' && args.includes('--frame')
            ? { anchor: { ...c.anchor, localFrame: Number(parseArg(args, '--frame')) } } : {}),
        })) };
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
  main();
}
