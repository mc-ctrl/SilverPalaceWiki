/**
 * Silver Palace Combat Simulator — Official Offensive Assist Mode (Phase C1)
 *
 * Pure zero-DOM erasable TS module:
 * - Reads compiled `forward_chains.json` (from all 21 playable character forward-chain tables).
 * - Validates A/E action order in manual/auto rotations against official forward-chain rules
 *   and pinpoints the first discrepancy with concrete suggested skill IDs.
 * - Generates a clean, 100%-legal Offensive Assist baseline scenario (`offensiveAssist: true`,
 *   per-hit 0.96 damage multiplier with `trunc4` precision) for one-click A/B comparison
 *   against manual rotations.
 */

import {
  CONTACT_POLICY,
  type CharacterCombatShard,
  type CharacterForwardChainProfile,
  type CombatForwardChainsPack,
  type CombatScenario,
  type ForwardChainEntry,
  type LoadedCombatPack,
  type ScenarioCommand,
  type ScenarioSwitchCommand,
} from './contracts.ts';
import { OFFENSIVE_ASSIST_DAMAGE_BP, OFFENSIVE_ASSIST_DAMAGE_MULT } from './damage.ts';
import { runSimulation, type SimRunResult } from './runtime.ts';

export { OFFENSIVE_ASSIST_DAMAGE_BP, OFFENSIVE_ASSIST_DAMAGE_MULT };

export type OffensiveAssistMismatchReason =
  | 'not_in_forward_chain'
  | 'out_of_sequence'
  | 'no_forward_chain_profile';

export interface OffensiveAssistMismatch {
  readonly commandId: string;
  readonly commandIndex: number;
  readonly characterId: string;
  readonly actualSkillId: string;
  readonly expectedSkillIds: readonly string[];
  readonly suggestedSkillId: string | null;
  readonly reason: OffensiveAssistMismatchReason;
}

export interface OffensiveAssistAuditReport {
  readonly enabled: boolean;
  readonly hasForwardChains: boolean;
  readonly compliant: boolean;
  readonly checkedCount: number;
  readonly mismatches: readonly OffensiveAssistMismatch[];
  readonly firstMismatch: OffensiveAssistMismatch | null;
}

export interface OffensiveAssistComparison {
  readonly manualDps: number;
  readonly manualDamage: number;
  readonly assistDps: number;
  readonly assistDamage: number;
  readonly deltaDps: number;
  readonly manualOverAssistPct: number;
  readonly manualAudit: OffensiveAssistAuditReport;
  readonly assistAudit: OffensiveAssistAuditReport;
  readonly assistScenario: CombatScenario;
}

function classifySkillSlot(
  shard: CharacterCombatShard | undefined,
  skillId: string,
): 'A' | 'E' | 'Q' | 'Chain' | 'Counter' | 'Execute' | 'Other' {
  if (!shard) return 'Other';
  for (let i = 0; i < shard.actions.length; i++) {
    const act = shard.actions[i]!;
    if (!act.skillIds.includes(skillId)) continue;
    const slug = (act.slug ?? '').toLowerCase();
    const ptype = act.primarySkillType ?? '';
    if (ptype === 'SkillType_Execution' || slug.includes('execution')) return 'Execute';
    if (
      ptype === 'SkillType_CounterAttack' ||
      ptype === 'SkillType_PerfectDodgeAttack' ||
      ptype === 'SkillType_Block' ||
      ptype === 'SkillType_Step' ||
      slug.includes('counterattack') ||
      slug.includes('perfectdodge') ||
      slug.includes('dodgeattack')
    ) {
      return 'Counter';
    }
    if (ptype === 'SkillType_Ultimate' || slug.includes('ultimate')) return 'Q';
    if (ptype === 'SkillType_ChainSkill' || slug.includes('chainskill') || slug.includes('chaininskill')) {
      return 'Chain';
    }
    if (ptype === 'SkillType_Skill' || ptype === 'SkillType_FocusAttack') return 'E';
    if (ptype === 'SkillType_BaseAttack') return 'A';
  }
  for (let i = 0; i < shard.commands.length; i++) {
    const cmd = shard.commands[i]!;
    if (cmd.skillId !== skillId) continue;
    if (cmd.key === 'LK_Key_Q') return 'Q';
    if (cmd.key === 'LK_Key_E') return 'E';
    if (cmd.key === 'LK_Key_Mouse0') return 'A';
  }
  return 'Other';
}

function getPreferredAeChainSteps(profile: CharacterForwardChainProfile): readonly string[] {
  // Prefer the longest standard combo_chain containing A/E steps; fallback to any non-rogue chain.
  let best: string[] = [];
  for (const ch of profile.chains) {
    if (ch.kind === 'rogue_special' || ch.kind === 'dodge_counter' || ch.kind === 'defuse_counter') {
      continue;
    }
    const ae = ch.steps.filter((s) => s.inputSlot === 'A' || s.inputSlot === 'E').map((s) => s.skillId);
    if (ae.length > best.length) {
      best = ae;
    }
  }
  if (best.length > 0) return best;
  return profile.aeEntrySkillIds.length > 0 ? [profile.aeEntrySkillIds[0]!] : [];
}

function collectTerminalAeSkills(profile: CharacterForwardChainProfile): ReadonlySet<string> {
  const terminals = new Set<string>();
  for (const ch of profile.chains) {
    if (ch.kind === 'rogue_special' || ch.kind === 'dodge_counter' || ch.kind === 'defuse_counter') {
      continue;
    }
    const aeSteps = ch.steps.filter((s) => s.inputSlot === 'A' || s.inputSlot === 'E');
    if (aeSteps.length === 0) continue;
    terminals.add(aeSteps[aeSteps.length - 1]!.skillId);
    for (const st of aeSteps) {
      if (st.switchAfter || st.useUltAfter) {
        terminals.add(st.skillId);
      }
    }
  }
  return terminals;
}

function collectSingleStepEntries(profile: CharacterForwardChainProfile): ReadonlySet<string> {
  const singles = new Set<string>();
  for (const ch of profile.chains) {
    if (ch.kind === 'skill_single' || ch.kind === 'basic_single' || ch.kind === 'special') {
      const aeSteps = ch.steps.filter((s) => s.inputSlot === 'A' || s.inputSlot === 'E');
      if (aeSteps.length === 1) {
        singles.add(aeSteps[0]!.skillId);
      }
    }
  }
  return singles;
}

/**
 * Audits all A/E commands in a CombatScenario against official compiled `DT_CommandForwardChain`
 * rules. Ultimates (Q), ChainSkills (Ambush), Executes, Counters, and Switches act as legal chain
 * boundaries (matching `bUseUltimateAfterCommand` / `bSwitchCharacterAfterCommand`).
 */
export function validateOffensiveAssistRotation(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): OffensiveAssistAuditReport {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const enabled = Boolean(scenario.offensiveAssist);
  if (!fcPack) {
    return {
      enabled,
      hasForwardChains: false,
      compliant: true,
      checkedCount: 0,
      mismatches: [],
      firstMismatch: null,
    };
  }

  const mismatches: OffensiveAssistMismatch[] = [];
  let checkedCount = 0;

  // Per-character cursor tracking the last A/E skill executed on-field without boundary reset.
  const prevAeSkillByChar = new Map<string, string | null>();
  const switches = scenario.switchCommands ?? [];
  let lastCmdCharId: string | null = scenario.roster[0]?.characterId ?? null;

  // Precompute per-character sets
  const terminalCache = new Map<string, ReadonlySet<string>>();
  const singleEntryCache = new Map<string, ReadonlySet<string>>();

  for (let i = 0; i < scenario.commands.length; i++) {
    const cmd = scenario.commands[i]!;
    if (cmd.kind === 'move') continue;

    // Switching characters resets the previous character's forward-chain cursor.
    if (lastCmdCharId !== null && lastCmdCharId !== cmd.characterId) {
      prevAeSkillByChar.set(lastCmdCharId, null);
      prevAeSkillByChar.set(cmd.characterId, null);
    }
    lastCmdCharId = cmd.characterId;

    // Also reset if an explicit switchCommand occurred at/before a world anchor
    if (cmd.anchor.type === 'world' && switches.length > 0) {
      for (let sIdx = 0; sIdx < switches.length; sIdx++) {
        const sw = switches[sIdx]!;
        if (sw.toCharacterId === cmd.characterId && Math.abs(sw.timeMs - cmd.anchor.timeMs) <= 250) {
          prevAeSkillByChar.set(cmd.characterId, null);
        }
      }
    }

    const shard = pack.chars[cmd.characterId];
    const slot = classifySkillSlot(shard, cmd.skillId);
    // Q, ChainSkill, Execute, Dodge/Defuse counter reset or branch the A/E chain legally.
    if (slot !== 'A' && slot !== 'E') {
      prevAeSkillByChar.set(cmd.characterId, null);
      continue;
    }

    checkedCount += 1;
    const profile = fcPack.characters[cmd.characterId];
    if (!profile) {
      mismatches.push({
        commandId: cmd.id,
        commandIndex: i,
        characterId: cmd.characterId,
        actualSkillId: cmd.skillId,
        expectedSkillIds: [],
        suggestedSkillId: null,
        reason: 'no_forward_chain_profile',
      });
      continue;
    }

    let terminals = terminalCache.get(cmd.characterId);
    if (!terminals) {
      terminals = collectTerminalAeSkills(profile);
      terminalCache.set(cmd.characterId, terminals);
    }
    let singleEntries = singleEntryCache.get(cmd.characterId);
    if (!singleEntries) {
      singleEntries = collectSingleStepEntries(profile);
      singleEntryCache.set(cmd.characterId, singleEntries);
    }

    const allowedSet = new Set(profile.aeAllowedSkillIds);
    const entrySet = new Set(profile.aeEntrySkillIds);
    const prevSid = prevAeSkillByChar.get(cmd.characterId) ?? null;

    if (!allowedSet.has(cmd.skillId)) {
      const expected =
        prevSid && profile.aeTransitions[prevSid]?.length
          ? profile.aeTransitions[prevSid]!
          : profile.aeEntrySkillIds;
      mismatches.push({
        commandId: cmd.id,
        commandIndex: i,
        characterId: cmd.characterId,
        actualSkillId: cmd.skillId,
        expectedSkillIds: expected,
        suggestedSkillId: expected[0] ?? null,
        reason: 'not_in_forward_chain',
      });
      prevAeSkillByChar.set(cmd.characterId, null);
      continue;
    }

    if (prevSid === null) {
      if (!entrySet.has(cmd.skillId)) {
        mismatches.push({
          commandId: cmd.id,
          commandIndex: i,
          characterId: cmd.characterId,
          actualSkillId: cmd.skillId,
          expectedSkillIds: profile.aeEntrySkillIds,
          suggestedSkillId: profile.aeEntrySkillIds[0] ?? null,
          reason: 'out_of_sequence',
        });
        prevAeSkillByChar.set(cmd.characterId, cmd.skillId);
        continue;
      }
      prevAeSkillByChar.set(cmd.characterId, cmd.skillId);
      continue;
    }

    const nextAllowed = profile.aeTransitions[prevSid] ?? [];
    const canRestart = terminals.has(prevSid) || nextAllowed.length === 0;
    const isValidTransition =
      nextAllowed.includes(cmd.skillId) ||
      singleEntries.has(cmd.skillId) ||
      (canRestart && entrySet.has(cmd.skillId));

    if (!isValidTransition) {
      const expected = nextAllowed.length > 0 ? nextAllowed : profile.aeEntrySkillIds;
      mismatches.push({
        commandId: cmd.id,
        commandIndex: i,
        characterId: cmd.characterId,
        actualSkillId: cmd.skillId,
        expectedSkillIds: expected,
        suggestedSkillId: expected[0] ?? null,
        reason: 'out_of_sequence',
      });
    }
    prevAeSkillByChar.set(cmd.characterId, cmd.skillId);
  }

  return {
    enabled,
    hasForwardChains: true,
    compliant: mismatches.length === 0,
    checkedCount,
    mismatches,
    firstMismatch: mismatches[0] ?? null,
  };
}

/**
 * Extracts sanitized primary A/E forward-chain sequences for a character so both
 * Offensive Assist baselines and C2 Macro Search can execute them directly.
 */
export function extractForwardChainAeSequences(
  profile: CharacterForwardChainProfile,
): readonly { readonly chainId: string; readonly kind: ForwardChainEntry['kind']; readonly skillIds: readonly string[] }[] {
  const out: { chainId: string; kind: ForwardChainEntry['kind']; skillIds: string[] }[] = [];
  const seenSig = new Set<string>();
  for (const ch of profile.chains) {
    if (ch.kind === 'rogue_special' || ch.kind === 'dodge_counter' || ch.kind === 'defuse_counter') {
      continue;
    }
    const sids = ch.steps
      .filter((s) => s.inputSlot === 'A' || s.inputSlot === 'E')
      .map((s) => s.skillId);
    if (sids.length === 0) continue;
    const sig = sids.join('>');
    if (seenSig.has(sig)) continue;
    seenSig.add(sig);
    out.push({ chainId: ch.chainId, kind: ch.kind, skillIds: sids });
  }
  return out;
}

function findEarliestCancelFrame(
  shard: CharacterCombatShard | undefined,
  prevSkillId: string,
  nextSkillId: string,
): number {
  if (!shard) return 24;
  const nextCmdIndices = new Set<number>();
  for (const c of shard.commands) {
    if (c.skillId === nextSkillId) nextCmdIndices.add(c.cmdIndex);
  }
  for (const act of shard.actions) {
    if (!act.skillIds.includes(prevSkillId)) continue;
    const entry = act.states.find((st) => st.state === act.entryState) ?? act.states[0];
    if (!entry) continue;
    let bestFrame: number | null = null;
    for (const [cmdIdx, _preFlag, ranges] of entry.cancelPairs ?? []) {
      if (!nextCmdIndices.has(cmdIdx)) continue;
      for (const [start] of ranges) {
        if (start > 0 && (bestFrame === null || start < bestFrame)) {
          bestFrame = start;
        }
      }
    }
    if (bestFrame !== null) return Math.max(4, bestFrame);
    const horizon = entry.horizon > 0 ? entry.horizon : 36;
    return Math.max(12, Math.min(horizon, Math.round(horizon * 0.65)));
  }
  return 24;
}

/**
 * Builds a clean Offensive Assist baseline scenario (`offensiveAssist: true`) from any
 * manual scenario:
 * - If the manual rotation is already ForwardChain-compliant, simply enables `offensiveAssist: true`.
 * - Otherwise, repairs out-of-sequence A/E skills using the character's compiled ForwardChain
 *   entries/transitions while preserving switches, ultimates, ambushes, and duration.
 */
export function buildOffensiveAssistBaselineScenario(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): CombatScenario {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const audit = validateOffensiveAssistRotation(scenario, pack, fcPack);
  if (!fcPack || (audit.compliant && scenario.commands.length > 0)) {
    return {
      ...scenario,
      offensiveAssist: true,
    };
  }

  // Repair non-compliant A/E commands in place by tracking per-character chain progression
  const repaired: ScenarioCommand[] = [];
  const switches: ScenarioSwitchCommand[] = [...(scenario.switchCommands ?? [])];
  const cursorByChar = new Map<string, number>();
  let prevCharId: string | null = scenario.roster[0]?.characterId ?? null;

  for (let i = 0; i < scenario.commands.length; i++) {
    const cmd = scenario.commands[i]!;
    if (cmd.characterId !== prevCharId) {
      if (prevCharId) cursorByChar.set(prevCharId, 0);
      cursorByChar.set(cmd.characterId, 0);
      prevCharId = cmd.characterId;
    }
    if (cmd.kind === 'move') {
      repaired.push(cmd);
      continue;
    }
    const shard = pack.chars[cmd.characterId];
    const slot = classifySkillSlot(shard, cmd.skillId);
    const profile = fcPack.characters[cmd.characterId];
    if ((slot !== 'A' && slot !== 'E') || !profile) {
      cursorByChar.set(cmd.characterId, 0);
      repaired.push(cmd);
      continue;
    }

    const mismatch = audit.mismatches.find((m) => m.commandId === cmd.id);
    if (!mismatch) {
      repaired.push(cmd);
      continue;
    }

    const preferredChain = getPreferredAeChainSteps(profile);
    const curPos = cursorByChar.get(cmd.characterId) ?? 0;
    const replacementSid =
      mismatch.suggestedSkillId ??
      (preferredChain.length > 0 ? preferredChain[curPos % preferredChain.length]! : cmd.skillId);
    cursorByChar.set(cmd.characterId, curPos + 1);

    let nextAnchor = cmd.anchor;
    if (cmd.anchor.type === 'relative' && repaired.length > 0) {
      const parentId = cmd.anchor.afterCmdId;
      const parent = repaired.find((c) => c.id === parentId);
      if (parent && parent.characterId === cmd.characterId) {
        const minF = findEarliestCancelFrame(shard, parent.skillId, replacementSid);
        if (cmd.anchor.localFrame < minF) {
          nextAnchor = {
            type: 'relative',
            afterCmdId: parent.id,
            localFrame: minF,
          };
        }
      }
    }

    repaired.push({
      ...cmd,
      skillId: replacementSid,
      anchor: nextAnchor,
      contactPolicy: cmd.contactPolicy ?? CONTACT_POLICY.FirstValidFrame,
    });
  }

  return {
    ...scenario,
    offensiveAssist: true,
    ...(switches.length > 0 ? { switchCommands: switches } : {}),
    commands: repaired,
  };
}

/**
 * Runs a deterministic A/B comparison between the current manual rotation (`offensiveAssist: false`)
 * and its official Offensive Assist baseline (`offensiveAssist: true`, 0.96 per-hit damage).
 */
export function compareManualVsOffensiveAssist(
  scenario: CombatScenario,
  pack: LoadedCombatPack,
  forwardChainsOverride?: CombatForwardChainsPack,
): OffensiveAssistComparison {
  const fcPack = forwardChainsOverride ?? pack.forwardChains;
  const manualScenario: CombatScenario = { ...scenario, offensiveAssist: false };
  const assistScenario = buildOffensiveAssistBaselineScenario(manualScenario, pack, fcPack);

  const manualAudit = validateOffensiveAssistRotation(manualScenario, pack, fcPack);
  const assistAudit = validateOffensiveAssistRotation(assistScenario, pack, fcPack);

  const manualRes: SimRunResult = runSimulation(manualScenario, pack, { collectTrace: false });
  const assistRes: SimRunResult = runSimulation(assistScenario, pack, { collectTrace: false });

  const manualDps = manualRes.status === 'ok' ? manualRes.metrics.dps : 0;
  const manualDamage = manualRes.status === 'ok' ? manualRes.metrics.totalPopupDamage : 0;
  const assistDps = assistRes.status === 'ok' ? assistRes.metrics.dps : 0;
  const assistDamage = assistRes.status === 'ok' ? assistRes.metrics.totalPopupDamage : 0;
  const deltaDps = manualDps - assistDps;
  const manualOverAssistPct =
    assistDps > 0 ? Math.round(((manualDps - assistDps) / assistDps) * 10_000) / 100 : 0;

  return {
    manualDps,
    manualDamage,
    assistDps,
    assistDamage,
    deltaDps,
    manualOverAssistPct,
    manualAudit,
    assistAudit,
    assistScenario,
  };
}
