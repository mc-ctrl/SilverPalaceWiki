/**
 * Silver Palace Combat Simulator — 21-Character Combo Macro Primitive Library (Phase C1)
 *
 * Pure zero-DOM erasable TS module:
 * - Derives legal combo macros across all 21 playable characters directly from compiled
 *   `CharacterCombatShard` cancel-window graphs and `forward_chains.json` (zero hardcoded
 *   brittle skill tables that drift across game versions).
 * - Covers all 6 tactical roles: `opener`, `burst`, `loop`, `stun`, `execute`, `assist_chain`.
 * - Every macro step uses verified `relative` cancel-frame anchors that execute with 0 rejections
 *   in `strict` mode (`RESOURCE_POLICY.Strict`).
 * - Provides real-time engine preview (`previewComboMacro`) computing both full-duration and
 *   earliest-swap-cancel (coaxial) DPS, effective multiplier/sec, toughness/sec, resonance/sec,
 *   and ultimate liquid/sec.
 * - Also exports data-driven character role classification (`classifyCharacterRoles`) shared
 *   with C2 Macro Search and C3 Roster Solver.
 */

import { CLOCK_MODE } from './clocks.ts';
import {
  CONTACT_POLICY,
  RESOURCE_POLICY,
  RNG_MODE,
  type CharacterActionDef,
  type CharacterActionState,
  type CharacterCombatShard,
  type CombatForwardChainsPack,
  type CombatScenario,
  type LoadedCombatPack,
  type RosterLoadout,
  type ScenarioCommand,
} from './contracts.ts';
import { CRIT_POLICY, DAMAGE_ROUTE } from './damage.ts';
import { extractForwardChainAeSequences } from './offensive-assist.ts';
import { yieldEventLoopSlice } from './optimizer.ts';
import { runSimulation, type SimRunResult } from './runtime.ts';

export type ComboMacroRole = 'opener' | 'burst' | 'loop' | 'stun' | 'execute' | 'assist_chain';

export interface ComboMacroStep {
  readonly skillId: string;
  readonly trigger?: 'Pressed' | 'Released' | 'Hold';
  readonly localFrame: number;
  readonly holdDurationMs?: number;
}

export interface ComboMacroDef {
  readonly id: string;
  readonly characterId: string;
  readonly role: ComboMacroRole;
  readonly source: 'forward_chain' | 'auto_cancel' | 'curated_primitive';
  readonly labelZh: string;
  readonly labelEn: string;
  readonly steps: readonly ComboMacroStep[];
  readonly requiresFullUlt?: boolean;
  readonly requiresStunned?: boolean;
  readonly requiresFullReactor?: boolean;
  readonly requiredTags?: readonly number[];
  readonly swapCancelable: boolean;
  readonly earliestSwapFrame: number | null;
}

export interface ComboMacroPreviewMetrics {
  readonly macroId: string;
  readonly characterId: string;
  readonly role: ComboMacroRole;
  readonly allAccepted: boolean;
  readonly acceptedCount: number;
  readonly stepCount: number;
  /** Full macro completion metrics (staying on-field until last activity finishes). */
  readonly fullDurationSec: number;
  readonly totalDamage: number;
  readonly dps: number;
  readonly totalScale: number;
  readonly scalePerSec: number;
  readonly totalStun: number;
  readonly stunPerSec: number;
  readonly totalResonance: number;
  readonly resonancePerSec: number;
  readonly ultEnergyGain: number;
  readonly ultEnergyPerSec: number;
  readonly reactorEnergyGain: number;
  /** Swap-cancel (coaxial off-field) metrics when switching out at the earliest legal cancel window. */
  readonly canSwapCancel: boolean;
  readonly swapOnFieldSec: number;
  readonly swapDps: number;
  readonly swapScalePerSec: number;
  readonly swapStunPerSec: number;
  readonly swapResonancePerSec: number;
  readonly swapUltEnergyPerSec: number;
}

export interface CharacterRoleProfile {
  readonly characterId: string;
  readonly elementId: number;
  readonly isSustain: boolean;
  readonly hasHeal: boolean;
  readonly hasShield: boolean;
  readonly hasTeamBuff: boolean;
  readonly ultSkillId: string | null;
  readonly chainSkillId: string | null;
  readonly executeSkillId: string | null;
  readonly primarySkillId: string | null;
  readonly basicEntrySkillId: string | null;
  readonly primaryRole: 'dps' | 'breaker' | 'resonance' | 'support' | 'sustain';
  readonly tags: readonly ('dps' | 'breaker' | 'resonance' | 'support' | 'sustain')[];
}

// ── Internal helpers ─────────────────────────────────────────────────────────

const ROLE_LABELS: Readonly<Record<ComboMacroRole, { readonly zh: string; readonly en: string }>> = {
  opener: { zh: '起手铺场连招', en: 'Opener Combo' },
  loop: { zh: '常驻循环连招', en: 'Core Loop Combo' },
  burst: { zh: '绝技爆发连招', en: 'Ultimate Burst' },
  stun: { zh: '高频削韧连招', en: 'Stun / Break Combo' },
  execute: { zh: '破韧处决连招', en: 'Break Execute' },
  assist_chain: { zh: '进攻辅助官方链', en: 'Offensive Assist Chain' },
};

function isExcludedActionSlug(slug: string): boolean {
  const s = slug.toLowerCase();
  return (
    s.includes('rogue') ||
    s.includes('forstory') ||
    s.includes('quest') ||
    s.includes('solo') ||
    s.includes('counter') ||
    s.includes('dodge') ||
    s.includes('step_') ||
    s.includes('block') ||
    s.includes('parry')
  );
}

function findActionForSkill(
  shard: CharacterCombatShard,
  skillId: string,
): CharacterActionDef | undefined {
  for (let i = 0; i < shard.actions.length; i++) {
    const a = shard.actions[i]!;
    if (a.skillIds.includes(skillId)) return a;
  }
  return undefined;
}

function getEntryState(act: CharacterActionDef | undefined): CharacterActionState | undefined {
  if (!act || act.states.length === 0) return undefined;
  return act.states.find((st) => st.state === act.entryState) ?? act.states[0];
}

function estimateActionScaleAndStun(
  act: CharacterActionDef | undefined,
  pack: LoadedCombatPack,
): { readonly scale: number; readonly stun: number; readonly elem: number; readonly hasHeal: boolean } {
  if (!act) return { scale: 0, stun: 0, elem: 0, hasHeal: false };
  let scale = 0;
  let stun = 0;
  let elem = 0;
  let hasHeal = false;
  const seenAttack = new Set<number>();
  for (const st of act.states) {
    for (const hit of st.attacks ?? []) {
      const aid = hit.damageId;
      if (!aid || aid <= 0) continue;
      const atkDef = pack.core.attacks[String(aid)];
      if (!atkDef) continue;
      if (atkDef.route === DAMAGE_ROUTE.Heal) {
        hasHeal = true;
        continue;
      }
      // Count each attack occurrence in the entry/active states
      scale += atkDef.scaleByLevel?.[0] ?? 0;
      stun += (atkDef.stunHit ?? 0) + (atkDef.stunAilments ?? 0);
      elem += atkDef.elementByLevel?.[0] ?? 0;
      seenAttack.add(aid);
    }
  }
  if (seenAttack.size === 0) {
    for (const aid of act.linkedDamageIds ?? []) {
      const atkDef = pack.core.attacks[String(aid)];
      if (!atkDef) continue;
      if (atkDef.route === DAMAGE_ROUTE.Heal) {
        hasHeal = true;
        continue;
      }
      scale += atkDef.scaleByLevel?.[0] ?? 0;
      stun += (atkDef.stunHit ?? 0) + (atkDef.stunAilments ?? 0);
      elem += atkDef.elementByLevel?.[0] ?? 0;
    }
  }
  return { scale, stun, elem, hasHeal };
}

function isSkillIdleCastable(shard: CharacterCombatShard, skillId: string): boolean {
  const act = findActionForSkill(shard, skillId);
  if (!act || isExcludedActionSlug(act.slug)) return false;
  const cmds = shard.commands.filter((c) => c.skillId === skillId);
  if (cmds.length === 0) return false;
  return cmds.some((c) => {
    const pre = c.preSkills;
    const hasPre = Array.isArray(pre) && pre.length > 0;
    const hasTag = typeof c.needTag === 'number' && c.needTag > 0;
    return !hasPre && !hasTag;
  });
}

function pickPreferredCancelFrame(
  shard: CharacterCombatShard,
  prevSkillId: string,
  nextSkillId: string,
): number {
  const act = findActionForSkill(shard, prevSkillId);
  const entry = getEntryState(act);
  if (!entry) return 24;
  const nextCmdIndices = new Set<number>();
  for (const c of shard.commands) {
    if (c.skillId === nextSkillId) nextCmdIndices.add(c.cmdIndex);
  }
  let best: number | null = null;
  for (const [cmdIdx, _preFlag, ranges] of entry.cancelPairs ?? []) {
    if (!nextCmdIndices.has(cmdIdx)) continue;
    for (const [start] of ranges) {
      if (start > 0 && (best === null || start < best)) {
        best = start;
      }
    }
  }
  if (best !== null) return Math.max(4, best);
  const h = entry.horizon > 0 ? entry.horizon : 36;
  return Math.max(12, Math.min(h, Math.round(h * 0.7)));
}

function computeEarliestSwapFrame(
  shard: CharacterCombatShard,
  lastSkillId: string,
): number | null {
  const act = findActionForSkill(shard, lastSkillId);
  const entry = getEntryState(act);
  if (!entry) return null;
  const horizon = entry.horizon > 0 ? entry.horizon : 40;
  let unSwitchEnd = 0;
  for (const [start, end] of entry.cancelGates?.unSwitchable ?? []) {
    if (start <= 2 && end > unSwitchEnd) {
      unSwitchEnd = end;
    }
  }
  let earliestCoaxial: number | null = null;
  for (const cw of entry.cancelGates?.coaxialWindows ?? []) {
    const sf = cw.startFrame ?? 0;
    if (sf >= unSwitchEnd && sf > 0) {
      if (earliestCoaxial === null || sf < earliestCoaxial) earliestCoaxial = sf;
    }
  }
  let earliestCancel: number | null = null;
  for (const [_cmdIdx, _pre, ranges] of entry.cancelPairs ?? []) {
    for (const [start] of ranges) {
      if (start >= unSwitchEnd && start > 0) {
        if (earliestCancel === null || start < earliestCancel) earliestCancel = start;
      }
    }
  }
  const candidate =
    earliestCoaxial ??
    (unSwitchEnd > 0 && unSwitchEnd < horizon - 3 ? unSwitchEnd : null) ??
    earliestCancel;
  if (candidate === null || candidate >= horizon - 3) return null;
  return Math.max(6, candidate);
}

function buildDefaultMicroLoadout(
  characterId: string,
  shard: CharacterCombatShard,
  opts?: {
    readonly fullUlt?: boolean;
    readonly fullReactor?: boolean;
    readonly requiredTags?: readonly number[];
  },
): RosterLoadout {
  const ultLiquid = opts?.fullUlt
    ? Math.min(shard.permanentLiquidMax, shard.ultimateCostLiquid ?? shard.permanentLiquidMax)
    : 0;
  return {
    characterId,
    level: 80,
    breakLevel: 6,
    constellation: 0,
    skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
    passiveUnlocked: true,
    ...(ultLiquid > 0 ? { initialPermanentLiquid: ultLiquid } : {}),
    ...(opts?.fullReactor ? { initialReactorEnergy: 100 } : {}),
    ...(opts?.requiredTags && opts.requiredTags.length > 0 ? { initialTags: opts.requiredTags } : {}),
  };
}

function buildMicroScenarioFromSteps(
  loadout: RosterLoadout,
  steps: readonly ComboMacroStep[],
  pack: LoadedCombatPack,
  opts?: { readonly stunned?: boolean; readonly durationMs?: number; readonly offensiveAssist?: boolean },
): CombatScenario {
  const enemyId = pack.enemies['custom_dummy']
    ? 'custom_dummy'
    : Object.keys(pack.enemies)[0]!;
  const commands: ScenarioCommand[] = steps.map((st, idx) => ({
    id: `m_${idx}`,
    characterId: loadout.characterId,
    skillId: st.skillId,
    ...(st.trigger ? { trigger: st.trigger } : {}),
    ...(st.holdDurationMs ? { holdDurationMs: st.holdDurationMs } : {}),
    anchor:
      idx === 0
        ? { type: 'world', timeMs: 0 }
        : { type: 'relative', afterCmdId: `m_${idx - 1}`, localFrame: st.localFrame },
    contactPolicy: CONTACT_POLICY.FirstValidFrame,
  }));
  return {
    schemaVersion: pack.manifest.schemaVersion,
    packHash: pack.manifest.packHash,
    clockMode: CLOCK_MODE.EngineTick,
    fps: 60,
    rngMode: RNG_MODE.Deterministic,
    critPolicy: CRIT_POLICY.ExpectedValue,
    seed: 20261229,
    durationMs: opts?.durationMs ?? Math.max(8_000, steps.length * 2_800),
    resourcePolicy: RESOURCE_POLICY.Strict,
    ...(opts?.offensiveAssist ? { offensiveAssist: true } : {}),
    roster: [loadout],
    enemy: {
      enemyId,
      scenarioKey: 'default',
      level: 80,
      defenseOverride: 1000,
      maxHp: 5_000_000,
      lockOneHp: true,
      stunned: Boolean(opts?.stunned),
    },
    commands,
  };
}

/**
 * Verifies a candidate skill sequence against the real engine in strict mode, automatically
 * probing later cancel frames (up to horizon + 12f) if the initial cancel frame is slightly early,
 * and returning the longest strictly legal prefix (>= 1 step).
 */
function verifyAndTrimMacroSteps(
  characterId: string,
  rawSkillIds: readonly string[],
  pack: LoadedCombatPack,
  opts?: {
    readonly fullUlt?: boolean;
    readonly stunned?: boolean;
    readonly fullReactor?: boolean;
    readonly requiredTags?: readonly number[];
  },
): ComboMacroStep[] {
  const shard = pack.chars[characterId];
  if (!shard || rawSkillIds.length === 0) return [];
  const loadout = buildDefaultMicroLoadout(characterId, shard, {
    fullUlt: opts?.fullUlt,
    fullReactor: opts?.fullReactor,
    requiredTags: opts?.requiredTags,
  });

  const accepted: ComboMacroStep[] = [];
  for (let i = 0; i < rawSkillIds.length; i++) {
    const sid = rawSkillIds[i]!;
    if (!findActionForSkill(shard, sid)) break;
    const sidCmds = shard.commands.filter((c) => c.skillId === sid);
    const holdOnly = sidCmds.length > 0 && sidCmds.every((c) => c.trigger === 'Hold');
    const trigger: ComboMacroStep['trigger'] = holdOnly ? 'Hold' : undefined;
    const holdDurationMs = holdOnly ? 400 : undefined;

    if (accepted.length === 0) {
      const trial: ComboMacroStep[] = [{ skillId: sid, trigger, localFrame: 0, holdDurationMs }];
      const sc = buildMicroScenarioFromSteps(loadout, trial, pack, { stunned: opts?.stunned });
      const res = runSimulation(sc, pack, { collectTrace: false });
      if (res.status === 'ok' && res.commandOutcomes['m_0']?.status === 'accepted') {
        accepted.push(trial[0]!);
      } else {
        break;
      }
      continue;
    }

    const prevSid = accepted[accepted.length - 1]!.skillId;
    const prevAct = findActionForSkill(shard, prevSid);
    const prevEntry = getEntryState(prevAct);
    const horizon = prevEntry && prevEntry.horizon > 0 ? prevEntry.horizon : 48;
    const baseFrame = pickPreferredCancelFrame(shard, prevSid, sid);
    const probeFrames = Array.from(
      new Set([
        baseFrame,
        Math.min(horizon, baseFrame + 4),
        Math.min(horizon, baseFrame + 10),
        Math.min(horizon, Math.round(horizon * 0.75)),
        horizon,
        horizon + 15,
      ]),
    ).sort((a, b) => a - b);

    let stepOk: ComboMacroStep | null = null;
    for (const f of probeFrames) {
      const step: ComboMacroStep = { skillId: sid, trigger, localFrame: f, holdDurationMs };
      const trial = [...accepted, step];
      const sc = buildMicroScenarioFromSteps(loadout, trial, pack, { stunned: opts?.stunned });
      const res = runSimulation(sc, pack, { collectTrace: false });
      const targetId = `m_${trial.length - 1}`;
      if (
        res.status === 'ok' &&
        res.metrics.rejectedCommands === 0 &&
        res.commandOutcomes[targetId]?.status === 'accepted'
      ) {
        stepOk = step;
        break;
      }
    }
    if (!stepOk) break;
    accepted.push(stepOk);
  }
  return accepted;
}

// ── Public Role Classifier ───────────────────────────────────────────────────

const roleProfileCache = new Map<string, CharacterRoleProfile>();

export function classifyCharacterRoles(
  characterId: string,
  pack: LoadedCombatPack,
): CharacterRoleProfile {
  const cacheKey = `${pack.manifest.packHash}:${characterId}`;
  const cached = roleProfileCache.get(cacheKey);
  if (cached) return cached;

  const shard = pack.chars[characterId];
  if (!shard) {
    return {
      characterId,
      elementId: 0,
      isSustain: false,
      hasHeal: false,
      hasShield: false,
      hasTeamBuff: false,
      ultSkillId: null,
      chainSkillId: null,
      executeSkillId: null,
      primarySkillId: null,
      basicEntrySkillId: null,
      primaryRole: 'dps',
      tags: ['dps'],
    };
  }

  let hasHeal = false;
  let hasShield = false;
  let hasTeamBuff = false;
  let totalScale = 0;
  let totalStun = 0;
  let totalElem = 0;

  let ultSkillId: string | null = null;
  let chainSkillId: string | null = null;
  let executeSkillId: string | null = null;
  let primarySkillId: string | null = null;
  let basicEntrySkillId: string | null = null;
  let bestSkillScore = -1;

  for (const act of shard.actions) {
    if (act.skillIds.length === 0) continue;
    const sid = act.skillIds[0]!;
    const slug = (act.slug ?? '').toLowerCase();
    const ptype = act.primarySkillType;
    if (isExcludedActionSlug(slug)) continue;

    const est = estimateActionScaleAndStun(act, pack);
    if (est.hasHeal) hasHeal = true;
    totalScale += est.scale;
    totalStun += est.stun;
    totalElem += est.elem;

    if (ptype === 'SkillType_Ultimate' && !ultSkillId) {
      ultSkillId = sid;
    } else if (ptype === 'SkillType_ChainSkill' && !chainSkillId) {
      chainSkillId = sid;
    } else if (ptype === 'SkillType_Execution') {
      const isGround = !slug.includes('air') && (slug.includes('stand') || slug.includes('normal'));
      if (!executeSkillId || isGround) {
        if (!executeSkillId || !findActionForSkill(shard, executeSkillId)?.slug.includes('stand')) {
          executeSkillId = sid;
        }
      }
    } else if (
      (ptype === 'SkillType_Skill' || ptype === 'SkillType_FocusAttack') &&
      isSkillIdleCastable(shard, sid)
    ) {
      const score = est.scale * 10 + est.stun * 0.02 + (est.hasHeal ? 50 : 0);
      if (score > bestSkillScore) {
        bestSkillScore = score;
        primarySkillId = sid;
      }
    } else if (ptype === 'SkillType_BaseAttack' && !basicEntrySkillId && isSkillIdleCastable(shard, sid)) {
      basicEntrySkillId = sid;
    }

    // Check buff applications for shields / team buffs
    for (const st of act.states) {
      for (const bApp of st.tier2Tasks?.modifyBuffs ?? []) {
        const bDef = pack.core.buffs[String(bApp.buffId * 1000 + 1)] ?? pack.core.buffs[String(bApp.buffId)];
        if (!bDef) continue;
        if (bDef.shieldId > 0) hasShield = true;
        if (bDef.dotHealId > 0) hasHeal = true;
        const tType = (bApp.targetType ?? '').toLowerCase();
        if (
          (tType.includes('team') || tType.includes('all')) &&
          (bDef.modifiers?.length ?? 0) > 0
        ) {
          hasTeamBuff = true;
        }
      }
      for (const hit of st.attacks ?? []) {
        for (const maybeBid of [hit.targetBuffId, hit.causerBuffId]) {
          if (!maybeBid || maybeBid <= 0) continue;
          const bDef = pack.core.buffs[String(maybeBid * 1000 + 1)] ?? pack.core.buffs[String(maybeBid)];
          if (!bDef) continue;
          if (bDef.shieldId > 0) hasShield = true;
          if (bDef.dotHealId > 0) hasHeal = true;
        }
      }
    }
  }

  // Also check character affixIds / passive / innate affixes for team shields/heals/buffs
  const allCharAffixes = new Set<string>([
    ...(shard.affixIds ?? []),
    ...(shard.passiveAffixIds ?? []),
    ...(shard.innateAffixIds ?? []),
  ]);
  for (const afxId of allCharAffixes) {
    const atomIds = pack.affixIr.affixes[afxId] ?? [];
    for (const atId of atomIds) {
      const atom = pack.affixIr.atoms[atId];
      if (!atom) continue;
      for (const br of atom.b) {
        const beh = br.beh ?? [];
        for (let t = 0; t < beh.length; t++) {
          const tok = beh[t];
          if (Array.isArray(tok) && tok[0] === 30005 && t > 0) {
            const isAllTeam = beh.some((x) => typeof x === 'string' && x.includes('AllTeam'));
            for (let back = 1; back <= 3 && t - back >= 0; back++) {
              const maybeBid = beh[t - back];
              if (typeof maybeBid !== 'number' || maybeBid < 100) continue;
              const bDef =
                pack.core.buffs[String(maybeBid * 1000 + 1)] ??
                pack.core.buffs[String(maybeBid)];
              if (!bDef) continue;
              if (bDef.shieldId > 0) hasShield = true;
              if (bDef.dotHealId > 0) hasHeal = true;
              if (isAllTeam && (bDef.modifiers?.length ?? 0) > 0) {
                hasTeamBuff = true;
              }
            }
          } else if (Array.isArray(tok) && (tok[0] === 30035 || tok[0] === 30040) && t > 0) {
            const maybeAid = beh[t - 1];
            if (typeof maybeAid === 'number') {
              const aDef = pack.core.attacks[String(maybeAid)];
              if (aDef?.route === DAMAGE_ROUTE.Heal) hasHeal = true;
            }
          }
        }
      }
    }
  }

  const isSustain = hasHeal || hasShield;
  const tags: ('dps' | 'breaker' | 'resonance' | 'support' | 'sustain')[] = [];
  if (isSustain) tags.push('sustain');
  if (hasTeamBuff) tags.push('support');
  if (totalStun >= 4500) tags.push('breaker');
  if (totalElem >= 3500) tags.push('resonance');
  if (totalScale >= 12 || tags.length === 0) tags.push('dps');

  const primaryRole: CharacterRoleProfile['primaryRole'] = isSustain
    ? 'sustain'
    : totalStun >= 6500 && totalStun > totalScale * 250
      ? 'breaker'
      : hasTeamBuff && totalScale < 24
        ? 'support'
        : totalElem >= 4500
          ? 'resonance'
          : 'dps';

  const profile: CharacterRoleProfile = {
    characterId,
    elementId: shard.elementId ?? 0,
    isSustain,
    hasHeal,
    hasShield,
    hasTeamBuff,
    ultSkillId,
    chainSkillId,
    executeSkillId,
    primarySkillId,
    basicEntrySkillId,
    primaryRole,
    tags,
  };
  roleProfileCache.set(cacheKey, profile);
  return profile;
}

// ── Public 21-Character Macro Library Builder ────────────────────────────────

const macroLibraryCache = new Map<string, readonly ComboMacroDef[]>();

function deriveBasicChainSkillIds(shard: CharacterCombatShard): string[] {
  const basics = shard.actions.filter(
    (a) => a.primarySkillType === 'SkillType_BaseAttack' && !isExcludedActionSlug(a.slug) && a.skillIds.length > 0,
  );
  if (basics.length === 0) return [];
  const start =
    basics.find((a) => isSkillIdleCastable(shard, a.skillIds[0]!)) ?? basics[0]!;
  const chain: string[] = [start.skillIds[0]!];
  const visited = new Set<string>(chain);

  for (let depth = 0; depth < 4; depth++) {
    const curSid = chain[chain.length - 1]!;
    const curAct = findActionForSkill(shard, curSid);
    const entry = getEntryState(curAct);
    if (!entry) break;
    // Prefer a basic attack that explicitly lists curSid as a preSkill or is referenced by cancelWindows
    let nextSid: string | null = null;
    for (const cmd of shard.commands) {
      if (visited.has(cmd.skillId)) continue;
      if (cmd.preSkills && cmd.preSkills.includes(curSid)) {
        const candAct = findActionForSkill(shard, cmd.skillId);
        if (candAct && candAct.primarySkillType === 'SkillType_BaseAttack' && !isExcludedActionSlug(candAct.slug)) {
          nextSid = cmd.skillId;
          break;
        }
      }
    }
    if (!nextSid) {
      const cmdByIdx = new Map<number, string>();
      for (const c of shard.commands) cmdByIdx.set(c.cmdIndex, c.skillId);
      for (const [cmdIdx, _pre, ranges] of entry.cancelPairs ?? []) {
        if (ranges.length === 0) continue;
        const s = cmdByIdx.get(cmdIdx);
        if (!s || visited.has(s)) continue;
        const candAct = findActionForSkill(shard, s);
        if (candAct && candAct.primarySkillType === 'SkillType_BaseAttack' && !isExcludedActionSlug(candAct.slug)) {
          nextSid = s;
          break;
        }
      }
    }
    if (!nextSid) break;
    chain.push(nextSid);
    visited.add(nextSid);
  }
  return chain;
}

/**
 * Exports already-verified combo macro libraries from the per-worker memo cache
 * so auxiliary workers can hydrate them in O(1) without redundant probe simulations.
 */
export function exportCachedCharacterMacros(
  characterIds: readonly string[],
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): Readonly<Record<string, readonly ComboMacroDef[]>> {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const fcTag = fcPack ? 'fc1' : 'fc0';
  const out: Record<string, readonly ComboMacroDef[]> = {};
  for (let i = 0; i < characterIds.length; i++) {
    const cid = characterIds[i]!;
    const cacheKey = `${pack.manifest.packHash}:${fcTag}:${cid}`;
    const cached = macroLibraryCache.get(cacheKey);
    if (cached) out[cid] = cached;
  }
  return out;
}

/**
 * Hydrates verified combo macro libraries exported from Primary Worker into this worker's memo cache.
 */
export function hydrateCachedCharacterMacros(
  pack: LoadedCombatPack,
  forwardChainsOverride: CombatForwardChainsPack | undefined,
  entries: Readonly<Record<string, readonly ComboMacroDef[]>>,
): void {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const fcTag = fcPack ? 'fc1' : 'fc0';
  for (const [cid, list] of Object.entries(entries)) {
    const cacheKey = `${pack.manifest.packHash}:${fcTag}:${cid}`;
    if (!macroLibraryCache.has(cacheKey)) {
      macroLibraryCache.set(cacheKey, list);
    }
  }
}

function* buildCharacterComboMacrosGen(
  characterId: string,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): Generator<void, readonly ComboMacroDef[]> {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const cacheKey = `${pack.manifest.packHash}:${fcPack ? 'fc1' : 'fc0'}:${characterId}`;
  const cached = macroLibraryCache.get(cacheKey);
  if (cached) return cached;

  const shard = pack.chars[characterId];
  if (!shard) return [];

  const roleProf = classifyCharacterRoles(characterId, pack);
  const macros: ComboMacroDef[] = [];
  const seenSig = new Set<string>();

  const pushVerified = (
    idSuffix: string,
    role: ComboMacroRole,
    source: ComboMacroDef['source'],
    rawSkillIds: readonly string[],
    opts?: {
      readonly fullUlt?: boolean;
      readonly stunned?: boolean;
      readonly fullReactor?: boolean;
      readonly requiredTags?: readonly number[];
      readonly labelZh?: string;
      readonly labelEn?: string;
    },
  ): void => {
    const steps = verifyAndTrimMacroSteps(characterId, rawSkillIds, pack, opts);
    if (steps.length === 0) return;
    const sig = `${role}:${steps.map((s) => s.skillId).join('>')}`;
    if (seenSig.has(sig)) return;
    seenSig.add(sig);
    const lastSid = steps[steps.length - 1]!.skillId;
    const earliestSwapFrame = computeEarliestSwapFrame(shard, lastSid);
    macros.push({
      id: `${characterId}_${idSuffix}`,
      characterId,
      role,
      source,
      labelZh: opts?.labelZh ?? ROLE_LABELS[role].zh,
      labelEn: opts?.labelEn ?? ROLE_LABELS[role].en,
      steps,
      ...(opts?.fullUlt ? { requiresFullUlt: true } : {}),
      ...(opts?.stunned ? { requiresStunned: true } : {}),
      ...(opts?.fullReactor ? { requiresFullReactor: true } : {}),
      ...(opts?.requiredTags && opts.requiredTags.length > 0 ? { requiredTags: opts.requiredTags } : {}),
      swapCancelable: earliestSwapFrame !== null,
      earliestSwapFrame,
    });
  };

  // 1. Official ForwardChain A/E sequences (`assist_chain`)
  const fcProfile = fcPack?.characters[characterId];
  if (fcProfile) {
    const seqs = extractForwardChainAeSequences(fcProfile);
    // Try longest idle-startable forward chains first (cap to 6 steps per macro for crisp cycling)
    const sortedSeqs = [...seqs].sort((a, b) => b.skillIds.length - a.skillIds.length);
    let addedFc = 0;
    for (const seq of sortedSeqs) {
      if (addedFc >= 2) break;
      const sliced = seq.skillIds.slice(0, 6);
      const before = macros.length;
      pushVerified(`fc_${seq.chainId}`, 'assist_chain', 'forward_chain', sliced, {
        labelZh: addedFc === 0 ? '进攻辅助主连招' : '进攻辅助副连招',
        labelEn: addedFc === 0 ? 'Assist Primary Chain' : 'Assist Alt Chain',
      });
      if (macros.length > before) addedFc += 1;
      yield;
    }
  }

  // 2. Auto-derived basic chain (`loop`) + primary skill opener (`opener`)
  const basicChain = deriveBasicChainSkillIds(shard);
  if (roleProf.primarySkillId) {
    const openerSeq =
      basicChain.length > 0
        ? [roleProf.primarySkillId, ...basicChain.slice(0, 2)]
        : [roleProf.primarySkillId];
    pushVerified('opener_e', 'opener', 'auto_cancel', openerSeq, {
      labelZh: '战技起手连招',
      labelEn: 'Skill Opener',
    });
    yield;
  } else if (basicChain.length > 0) {
    pushVerified('opener_a', 'opener', 'auto_cancel', basicChain.slice(0, 3), {
      labelZh: '普攻起手连招',
      labelEn: 'Basic Opener',
    });
    yield;
  }

  if (basicChain.length >= 2) {
    const loopSeq = roleProf.primarySkillId
      ? [...basicChain.slice(0, 3), roleProf.primarySkillId]
      : basicChain.slice(0, 4);
    pushVerified('loop_core', 'loop', 'auto_cancel', loopSeq, {
      labelZh: '驻场输出循环',
      labelEn: 'On-Field Core Loop',
    });
    yield;
  } else if (roleProf.basicEntrySkillId) {
    pushVerified('loop_basic', 'loop', 'auto_cancel', [roleProf.basicEntrySkillId], {
      labelZh: '基础循环连招',
      labelEn: 'Basic Loop',
    });
    yield;
  }

  // 3. Stun / Break macro: pick highest-stun idle skill + follow-up
  let bestStunSid: string | null = null;
  let bestStunVal = 0;
  for (const act of shard.actions) {
    if (act.skillIds.length === 0 || isExcludedActionSlug(act.slug)) continue;
    if (act.primarySkillType === 'SkillType_Ultimate' || act.primarySkillType === 'SkillType_Execution' || act.primarySkillType === 'SkillType_ChainSkill') {
      continue;
    }
    const sid = act.skillIds[0]!;
    if (!isSkillIdleCastable(shard, sid)) continue;
    const est = estimateActionScaleAndStun(act, pack);
    if (est.stun > bestStunVal) {
      bestStunVal = est.stun;
      bestStunSid = sid;
    }
  }
  if (bestStunSid) {
    const stunSeq =
      basicChain.length > 0 && basicChain[0] !== bestStunSid
        ? [bestStunSid, ...basicChain.slice(0, 2)]
        : [bestStunSid];
    pushVerified('stun_focus', 'stun', 'curated_primitive', stunSeq, {
      labelZh: '高频削韧连段',
      labelEn: 'High-Stun Break Combo',
    });
    yield;
  }

  // 4. Ultimate Burst macro (`burst`)
  if (roleProf.ultSkillId) {
    const burstSeq = roleProf.primarySkillId
      ? [roleProf.ultSkillId, roleProf.primarySkillId]
      : basicChain.length > 0
        ? [roleProf.ultSkillId, basicChain[0]!]
        : [roleProf.ultSkillId];
    pushVerified('burst_ult', 'burst', 'curated_primitive', burstSeq, {
      fullUlt: true,
      labelZh: '绝技爆发连段',
      labelEn: 'Ultimate Burst Combo',
    });
    yield;
  }

  // 5. Break Execute macro (`execute`)
  if (roleProf.executeSkillId) {
    const execCmd = shard.commands.find((c) => c.skillId === roleProf.executeSkillId);
    const needTagVal = execCmd?.needTag;
    const execTags: readonly number[] | undefined =
      typeof needTagVal === 'number' && needTagVal > 0 ? [needTagVal] : undefined;
    pushVerified('execute_break', 'execute', 'curated_primitive', [roleProf.executeSkillId], {
      stunned: true,
      requiredTags: execTags,
      labelZh: '失衡处决爆发',
      labelEn: 'Break Execute Finisher',
    });
    yield;
  }

  // Guarantee at least 1 legal macro for every character
  if (macros.length === 0) {
    for (const act of shard.actions) {
      if (act.skillIds.length === 0 || isExcludedActionSlug(act.slug)) continue;
      const before = macros.length;
      pushVerified('fallback', 'loop', 'auto_cancel', [act.skillIds[0]!]);
      if (macros.length > before) break;
      yield;
    }
  }

  macroLibraryCache.set(cacheKey, macros);
  return macros;
}

/**
 * Returns the strict-mode-verified combo macro library for a given character (all 21 playable
 * characters supported). Results are deterministically memoized per `(packHash, characterId)`.
 */
export function getCharacterComboMacros(
  characterId: string,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): readonly ComboMacroDef[] {
  const gen = buildCharacterComboMacrosGen(characterId, pack, forwardChainsOverride);
  let next = gen.next();
  while (!next.done) next = gen.next();
  return next.value;
}

/**
 * Cooperative async variant of `getCharacterComboMacros` that yields between macro
 * verifications so cold-cache analysis responds to `CANCEL_JOB` in `< 20 ms`.
 */
export async function getCharacterComboMacrosAsync(
  characterId: string,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
  isCancelled?: () => boolean,
): Promise<readonly ComboMacroDef[]> {
  const gen = buildCharacterComboMacrosGen(characterId, pack, forwardChainsOverride);
  let slice = performance.now();
  for (;;) {
    if (isCancelled?.()) return [];
    const next = gen.next();
    if (next.done) return next.value;
    if (performance.now() - slice >= 3) {
      await yieldEventLoopSlice();
      slice = performance.now();
    }
  }
}

// ── Real-Time Engine Macro Preview (Full vs Swap-Cancel) ─────────────────────

function computeMacroTotalScale(
  macro: ComboMacroDef,
  shard: CharacterCombatShard,
  pack: LoadedCombatPack,
): number {
  let sum = 0;
  for (const st of macro.steps) {
    const act = findActionForSkill(shard, st.skillId);
    sum += estimateActionScaleAndStun(act, pack).scale;
  }
  return Math.round(sum * 1000) / 1000;
}

/**
 * Evaluates a ComboMacroDef using the real combat engine on a standard Lv.80 target
 * (or caller-provided loadout), reporting both full completion and earliest swap-cancel
 * efficiency (DPS, multiplier/s, toughness/s, resonance/s, ultimate liquid/s).
 */
export function previewComboMacro(
  macro: ComboMacroDef,
  pack: LoadedCombatPack,
  opts?: {
    readonly loadout?: RosterLoadout;
    readonly offensiveAssist?: boolean;
  },
): ComboMacroPreviewMetrics {
  const shard = pack.chars[macro.characterId];
  const baseLoadout =
    opts?.loadout ??
    (shard
      ? buildDefaultMicroLoadout(macro.characterId, shard, {
          fullUlt: macro.requiresFullUlt,
          fullReactor: macro.requiresFullReactor,
        })
      : {
          characterId: macro.characterId,
          level: 80,
          constellation: 0,
          skillLevels: { basic: 6, skill: 6, ult: 6, chain: 6 },
        });
  // Ensure macro preconditions are satisfied during isolated preview
  const mergedTags =
    macro.requiredTags && macro.requiredTags.length > 0
      ? Array.from(new Set([...(baseLoadout.initialTags ?? []), ...macro.requiredTags]))
      : baseLoadout.initialTags;
  const loadout: RosterLoadout = {
    ...baseLoadout,
    ...(macro.requiresFullUlt && shard
      ? {
          initialPermanentLiquid: Math.max(
            baseLoadout.initialPermanentLiquid ?? 0,
            Math.min(shard.permanentLiquidMax, shard.ultimateCostLiquid ?? shard.permanentLiquidMax),
          ),
        }
      : {}),
    ...(macro.requiresFullReactor
      ? { initialReactorEnergy: Math.max(baseLoadout.initialReactorEnergy ?? 0, 100) }
      : {}),
    ...(mergedTags && mergedTags.length > 0 ? { initialTags: mergedTags } : {}),
  };

  const scenario = buildMicroScenarioFromSteps(loadout, macro.steps, pack, {
    stunned: macro.requiresStunned,
    offensiveAssist: opts?.offensiveAssist,
  });
  const res: SimRunResult = runSimulation(scenario, pack, { collectTrace: true });

  const totalScale = shard ? computeMacroTotalScale(macro, shard, pack) : 0;
  const totalDamage = res.status === 'ok' ? res.metrics.totalPopupDamage : 0;
  const totalStun = res.status === 'ok' ? res.enemyState.poise.totalStunAdded ?? res.enemyState.poise.currentStun : 0;

  let totalResonance = 0;
  if (res.status === 'ok') {
    for (const tg of res.resonance.remainingGauges ?? []) {
      for (const g of Object.values(tg.gauges ?? {})) {
        totalResonance += g.current;
      }
      totalResonance += res.resonance.totalProcs * (tg.threshold || 1000);
    }
    if ((res.resonance.remainingGauges?.length ?? 0) === 0 && res.resonance.totalProcs > 0) {
      totalResonance += res.resonance.totalProcs * 1000;
    }
  }

  let ultEnergyGain = 0;
  let reactorEnergyGain = 0;
  if (res.status === 'ok' && res.resourceLedger) {
    for (const entry of res.resourceLedger) {
      if (entry.recipientId !== macro.characterId) continue;
      if (entry.pool === 'permanent_liquid' && entry.appliedAmount > 0) {
        ultEnergyGain += entry.appliedAmount;
      } else if (entry.pool === 'reactor_personal' && entry.appliedAmount > 0) {
        reactorEnergyGain += entry.appliedAmount;
      }
    }
  }

  const lastActivityMs =
    res.status === 'ok' && (res.metrics.lastActivityWorldMs ?? 0) > 0
      ? res.metrics.lastActivityWorldMs!
      : Math.max(500, macro.steps.length * 700);
  const fullDurationSec = Math.max(0.25, Math.round(lastActivityMs) / 1000);

  // Compute earliest swap-cancel on-field duration (start of last step + earliestSwapFrame)
  const lastStepId = `m_${macro.steps.length - 1}`;
  const lastOutcome = res.commandOutcomes[lastStepId];
  const lastStartMs = lastOutcome?.worldMs ?? Math.max(0, lastActivityMs - 400);
  const canSwapCancel = macro.swapCancelable && macro.earliestSwapFrame !== null;
  const rawSwapMs = canSwapCancel
    ? lastStartMs + (macro.earliestSwapFrame! / 60) * 1000
    : lastActivityMs;
  const swapOnFieldSec = Math.max(0.25, Math.min(fullDurationSec, Math.round(rawSwapMs) / 1000));

  const r2 = (v: number) => Math.round(v * 100) / 100;
  const r3 = (v: number) => Math.round(v * 1000) / 1000;

  return {
    macroId: macro.id,
    characterId: macro.characterId,
    role: macro.role,
    allAccepted:
      res.status === 'ok' &&
      res.metrics.acceptedCommands === macro.steps.length &&
      res.metrics.rejectedCommands === 0,
    acceptedCount: res.metrics.acceptedCommands,
    stepCount: macro.steps.length,
    fullDurationSec: r3(fullDurationSec),
    totalDamage,
    dps: r2(totalDamage / fullDurationSec),
    totalScale: r3(totalScale),
    scalePerSec: r3(totalScale / fullDurationSec),
    totalStun: r2(totalStun),
    stunPerSec: r2(totalStun / fullDurationSec),
    totalResonance: r2(totalResonance),
    resonancePerSec: r2(totalResonance / fullDurationSec),
    ultEnergyGain: r2(ultEnergyGain),
    ultEnergyPerSec: r2(ultEnergyGain / fullDurationSec),
    reactorEnergyGain: r2(reactorEnergyGain),
    canSwapCancel,
    swapOnFieldSec: r3(swapOnFieldSec),
    swapDps: r2(totalDamage / swapOnFieldSec),
    swapScalePerSec: r3(totalScale / swapOnFieldSec),
    swapStunPerSec: r2(totalStun / swapOnFieldSec),
    swapResonancePerSec: r2(totalResonance / swapOnFieldSec),
    swapUltEnergyPerSec: r2(ultEnergyGain / swapOnFieldSec),
  };
}

export function previewAllCharacterMacros(
  characterId: string,
  pack: LoadedCombatPack,
  opts?: {
    readonly loadout?: RosterLoadout;
    readonly offensiveAssist?: boolean;
    readonly forwardChains?: CombatForwardChainsPack;
  },
): readonly { readonly macro: ComboMacroDef; readonly preview: ComboMacroPreviewMetrics }[] {
  const macros = getCharacterComboMacros(characterId, pack, opts?.forwardChains);
  return macros.map((macro) => ({
    macro,
    preview: previewComboMacro(macro, pack, {
      loadout: opts?.loadout,
      offensiveAssist: opts?.offensiveAssist,
    }),
  }));
}
