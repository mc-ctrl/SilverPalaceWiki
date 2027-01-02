/**
 * Silver Palace Combat Simulator — Rotation Contribution & Ultimate ER% Analytics (Phase A4)
 *
 * Pure zero-DOM erasable TS computed exclusively on the trace path (`collectTrace === true`),
 * keeping Monte Carlo and optimizer hot paths strictly zero-allocation.
 */

import type { CombatScenario, LoadedCombatPack } from './contracts.ts';
import { trunc4 } from './damage.ts';
import { GATE_REJECTION, INCLUSIVE_RESOURCE_EPSILON } from './gates.ts';
import {
  SIM_EVENT_KIND,
  type ResourceLedgerEntry,
  type SimRunResult,
} from './runtime.ts';

export interface ActionContributionSummary {
  readonly skillId: string;
  readonly primarySkillType: string;
  readonly casts: number;
  readonly hits: number;
  readonly critHits: number;
  readonly fieldMs: number;
  readonly normalFieldMs: number;
  readonly totalPopupDamage: number;
  readonly totalRawDamage: number;
  readonly directDamage: number;
  readonly resonanceDamage: number;
  readonly summonDamage: number;
  readonly bonusDamage: number;
  readonly dotDamage: number;
  readonly stunWindowDamage: number;
  readonly normalWindowDamage: number;
  readonly damageSharePct: number;
  readonly stunApplied: number;
  readonly stunSharePct: number;
  readonly resonanceGain: number;
  readonly resonanceSharePct: number;
  readonly dpsOnField: number;
  readonly stunPerSecOnField: number;
  readonly resonancePerSecOnField: number;
}

export interface UltimateEfficiencySummary {
  readonly characterId: string;
  readonly capacity: number;
  readonly ultCost: number;
  readonly openingLiquid: number;
  readonly endingLiquid: number;
  readonly currentErPct: number;
  readonly ultCasts: number;
  readonly hasInsufficientUltRejection: boolean;
  readonly scalableGainRaw: number;
  readonly fixedGainTotal: number;
  /** Minimum panel ER% (>= 100.0, rounded up to 0.1%) for 1 rotation; undefined if ultCasts === 0; null if impossible even at 2000%. */
  readonly minimumSinglePct: number | null | undefined;
  /** Minimum panel ER% (>= 100.0, rounded up to 0.1%) for repeatable loop; undefined if ultCasts === 0; null if impossible even at 2000%. */
  readonly minimumLoopPct: number | null | undefined;
}

export interface ActorContributionSummary {
  readonly characterId: string;
  readonly fieldMs: number;
  readonly fieldSharePct: number;
  readonly normalFieldMs: number;
  readonly casts: number;
  readonly hits: number;
  readonly critHits: number;
  readonly totalPopupDamage: number;
  readonly totalRawDamage: number;
  readonly damageSharePct: number;
  readonly directDamage: number;
  readonly resonanceDamage: number;
  readonly summonDamage: number;
  readonly bonusDamage: number;
  readonly dotDamage: number;
  readonly stunWindowDamage: number;
  readonly normalWindowDamage: number;
  readonly dpsTeam: number;
  readonly dpsOnField: number;
  readonly dpsNormalField: number;
  readonly stunApplied: number;
  readonly stunSharePct: number;
  readonly stunPerSecOnField: number;
  readonly stunPerSecNormalField: number;
  readonly resonanceGain: number;
  readonly resonanceSharePct: number;
  readonly resonanceProcsOwned: number;
  readonly ultimateEfficiency: UltimateEfficiencySummary;
  readonly actions: readonly ActionContributionSummary[];
}

export interface RotationContributionSummary {
  readonly durationMs: number;
  readonly stunWindowMs: number;
  readonly normalWindowMs: number;
  readonly totalPopupDamage: number;
  readonly totalRawDamage: number;
  readonly directDamage: number;
  readonly resonanceDamage: number;
  readonly summonDamage: number;
  readonly bonusDamage: number;
  readonly dotDamage: number;
  readonly stunWindowDamage: number;
  readonly normalWindowDamage: number;
  readonly teamDps: number;
  readonly totalStunApplied: number;
  readonly totalResonanceGain: number;
  readonly actors: readonly ActorContributionSummary[];
}

export interface LiquidSimulationStep {
  readonly worldMs: number;
  readonly kind: 'gain_scalable' | 'gain_fixed' | 'deduct';
  /** Raw liquid before ER multiplier for gains; exact ult cost for deducts. */
  readonly rawAmount: number;
  /** For gain_scalable: dynamic in-combat ER delta (entry.multiplier - baseEff); for gain_fixed: fixed multiplier; for deduct: 1. */
  readonly multOrDelta: number;
}

const MIN_ER_TENTHS = 1000; // 100.0%
const MAX_ER_TENTHS = 20000; // 2000.0%

interface LiquidPassResult {
  readonly ok: boolean;
  readonly endBal: number;
  readonly hitCap: boolean;
}

function runLiquidPass(
  startBal: number,
  capacity: number,
  candEff: number,
  steps: readonly LiquidSimulationStep[],
): LiquidPassResult {
  let bal = Math.min(capacity, Math.max(0, Math.round(startBal * 10_000) / 10_000));
  let hitCap = false;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i]!;
    if (st.kind === 'deduct') {
      if (bal + INCLUSIVE_RESOURCE_EPSILON < st.rawAmount) {
        return { ok: false, endBal: bal, hitCap };
      }
      bal = Math.max(0, Math.round((bal - st.rawAmount) * 10_000) / 10_000);
    } else {
      const mult =
        st.kind === 'gain_scalable'
          ? Math.max(0, candEff + st.multOrDelta)
          : st.multOrDelta;
      if (mult <= 0 || st.rawAmount <= 1e-9) continue;
      const scaled = trunc4(st.rawAmount * mult);
      if (scaled <= 1e-9) continue;
      const room = Math.max(0, capacity - bal);
      if (scaled >= room - 1e-9 && room < scaled + 1e-9) {
        if (bal + scaled >= capacity - 1e-9) hitCap = true;
      }
      const applied = Math.min(room, scaled);
      bal = Math.min(capacity, Math.round((bal + applied) * 10_000) / 10_000);
    }
  }
  return { ok: true, endBal: bal, hitCap };
}

function canSustainLiquidSteps(
  opening: number,
  capacity: number,
  candEff: number,
  steps: readonly LiquidSimulationStep[],
  repeat: boolean,
): boolean {
  if (!repeat) {
    return runLiquidPass(opening, capacity, candEff, steps).ok;
  }
  let curBal = Math.min(capacity, Math.max(0, Math.round(opening * 10_000) / 10_000));
  const maxPasses = Math.min(32, steps.length + 3);
  for (let pass = 0; pass < maxPasses; pass++) {
    const res = runLiquidPass(curBal, capacity, candEff, steps);
    if (!res.ok) return false;
    if (res.endBal + INCLUSIVE_RESOURCE_EPSILON >= curBal) return true;
    // Strictly negative net loop without touching capacity cap cannot stabilize
    if (!res.hitCap) return false;
    curBal = res.endBal;
  }
  return false;
}

/**
 * Exact binary-search solver for minimum panel Ultimate Charge Efficiency (Liquid_AbsorbRate)
 * in 0.1% (10 bp) increments over [100.0%, 2000.0%].
 *
 * - Returns `undefined` when `steps` contains zero `deduct` events (character never cast Ultimate).
 * - Returns `null` when even 2000.0% ER cannot satisfy the required ultimate casts.
 * - Otherwise returns the smallest ER% >= 100.0 (rounded up to 0.1%) that passes exact `trunc4`
 *   simulation (single-round or repeatable fixed-point loop).
 */
export function computeMinimumUltimateEfficiency(
  opening: number,
  capacity: number,
  steps: readonly LiquidSimulationStep[],
  repeat: boolean,
): number | null | undefined {
  let hasDeduct = false;
  for (let i = 0; i < steps.length; i++) {
    if (steps[i]!.kind === 'deduct' && steps[i]!.rawAmount > 0) {
      hasDeduct = true;
      break;
    }
  }
  if (!hasDeduct) return undefined;
  if (capacity <= 0) return null;

  // Fast check at base 100.0% ER
  if (canSustainLiquidSteps(opening, capacity, MIN_ER_TENTHS / 1000, steps, repeat)) {
    return MIN_ER_TENTHS / 10;
  }
  // Upper feasibility check at 2000.0% ER
  if (!canSustainLiquidSteps(opening, capacity, MAX_ER_TENTHS / 1000, steps, repeat)) {
    return null;
  }

  let lo = MIN_ER_TENTHS;
  let hi = MAX_ER_TENTHS;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >>> 1;
    if (canSustainLiquidSteps(opening, capacity, mid / 1000, steps, repeat)) {
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return hi / 10;
}

/**
 * Largest-remainder percentage allocator guaranteeing non-empty positive distributions sum to 100.0%.
 */
export function computeSharePercentages(
  values: readonly number[],
  decimals: number = 1,
): number[] {
  const n = values.length;
  if (n === 0) return [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i]!;
    if (Number.isFinite(v) && v > 0) sum += v;
  }
  if (sum <= 0) return new Array<number>(n).fill(0);

  const scale = 10 ** Math.max(0, Math.trunc(decimals));
  const totalUnits = 100 * scale;
  const floors = new Array<number>(n);
  const rems: { idx: number; rem: number; val: number }[] = new Array(n);
  let used = 0;
  for (let i = 0; i < n; i++) {
    const v = Number.isFinite(values[i]!) && values[i]! > 0 ? values[i]! : 0;
    const exact = (v / sum) * totalUnits;
    const fl = Math.floor(exact);
    floors[i] = fl;
    used += fl;
    rems[i] = { idx: i, rem: exact - fl, val: v };
  }
  let left = totalUnits - used;
  if (left > 0) {
    rems.sort((a, b) => b.rem - a.rem || b.val - a.val || a.idx - b.idx);
    for (let i = 0; i < left && i < n; i++) {
      floors[rems[i]!.idx] = floors[rems[i]!.idx]! + 1;
    }
  }
  const out = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    out[i] = floors[i]! / scale;
  }
  return out;
}

interface TimeSpan {
  readonly startMs: number;
  readonly endMs: number;
}

function overlapDurationMs(startMs: number, endMs: number, spans: readonly TimeSpan[]): number {
  if (endMs <= startMs || spans.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i]!;
    const a = Math.max(startMs, s.startMs);
    const b = Math.min(endMs, s.endMs);
    if (b > a) total += b - a;
  }
  return total;
}

function isWithinSpans(worldMs: number, spans: readonly TimeSpan[]): boolean {
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i]!;
    if (worldMs >= s.startMs - 1e-6 && worldMs <= s.endMs + 1e-6) return true;
  }
  return false;
}

function roundTo(v: number, digits: number): number {
  if (!Number.isFinite(v)) return 0;
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

const SCALABLE_LIQUID_SOURCES: ReadonlySet<ResourceLedgerEntry['source']> = new Set([
  'direct_hit',
  'customizer_hit',
  'summon_hit',
  'bonus_30035_hit',
]);

/**
 * Aggregates a trace-enabled `SimRunResult` into per-team, per-character, and per-action
 * contribution metrics plus exact single-round & repeatable-loop minimum ER% requirements.
 */
export function buildRotationContributionSummary(
  scenario: CombatScenario,
  result: SimRunResult,
  pack: LoadedCombatPack,
): RotationContributionSummary {
  const durationMs = Math.max(1, result.metrics.finalWorldMs || scenario.durationMs);

  // 1. Collect enemy weak/stun spans (primary + any targets, merged into union intervals)
  const rawWeakSpans: TimeSpan[] = [];
  const openWeakByTarget = new Map<string, number>();
  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i]!;
    if (ev.kind === SIM_EVENT_KIND.EnemyWeakEnter) {
      if (!openWeakByTarget.has(ev.actorId)) {
        openWeakByTarget.set(ev.actorId, ev.worldMs);
      }
    } else if (ev.kind === SIM_EVENT_KIND.EnemyWeakExit) {
      const st = openWeakByTarget.get(ev.actorId);
      if (st !== undefined) {
        if (ev.worldMs > st) rawWeakSpans.push({ startMs: st, endMs: ev.worldMs });
        openWeakByTarget.delete(ev.actorId);
      }
    }
  }
  for (const st of openWeakByTarget.values()) {
    if (durationMs > st) rawWeakSpans.push({ startMs: st, endMs: durationMs });
  }
  // Merge overlapping weak spans
  rawWeakSpans.sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  const weakSpans: TimeSpan[] = [];
  for (let i = 0; i < rawWeakSpans.length; i++) {
    const cur = rawWeakSpans[i]!;
    const last = weakSpans[weakSpans.length - 1];
    if (last && cur.startMs <= last.endMs) {
      if (cur.endMs > last.endMs) {
        weakSpans[weakSpans.length - 1] = { startMs: last.startMs, endMs: cur.endMs };
      }
    } else {
      weakSpans.push(cur);
    }
  }

  let stunWindowMs = 0;
  for (let i = 0; i < weakSpans.length; i++) {
    stunWindowMs += weakSpans[i]!.endMs - weakSpans[i]!.startMs;
  }
  const normalWindowMs = Math.max(0, durationMs - stunWindowMs);

  // 2. Build actor on-field spans from CharacterSwitch events
  const fieldSpansByActor = new Map<string, TimeSpan[]>();
  for (const m of scenario.roster) {
    fieldSpansByActor.set(m.characterId, []);
  }
  let curFrontId = scenario.roster[0]?.characterId ?? '';
  let curFrontStartMs = 0;
  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i]!;
    if (ev.kind === SIM_EVENT_KIND.CharacterSwitch && ev.detail) {
      const m = /^(\S+)\s*->\s*(\S+)\s+coaxial=(true|false)/.exec(ev.detail);
      if (m) {
        const fromId = m[1]!;
        const toId = m[2]!;
        if (curFrontId && ev.worldMs > curFrontStartMs) {
          const list = fieldSpansByActor.get(curFrontId) ?? [];
          list.push({ startMs: curFrontStartMs, endMs: ev.worldMs });
          fieldSpansByActor.set(curFrontId, list);
        } else if (!curFrontId && fromId && ev.worldMs > curFrontStartMs) {
          const list = fieldSpansByActor.get(fromId) ?? [];
          list.push({ startMs: curFrontStartMs, endMs: ev.worldMs });
          fieldSpansByActor.set(fromId, list);
        }
        curFrontId = toId;
        curFrontStartMs = ev.worldMs;
      }
    }
  }
  if (curFrontId && durationMs > curFrontStartMs) {
    const list = fieldSpansByActor.get(curFrontId) ?? [];
    list.push({ startMs: curFrontStartMs, endMs: durationMs });
    fieldSpansByActor.set(curFrontId, list);
  }

  // 3. Collect casts & action field durations from CastStart / CoaxialTriggered / CastExit
  interface ActionAccum {
    skillId: string;
    primarySkillType: string;
    casts: number;
    hits: number;
    critHits: number;
    fieldMs: number;
    normalFieldMs: number;
    totalPopupDamage: number;
    totalRawDamage: number;
    directDamage: number;
    resonanceDamage: number;
    summonDamage: number;
    bonusDamage: number;
    dotDamage: number;
    stunWindowDamage: number;
    normalWindowDamage: number;
    stunApplied: number;
    resonanceGain: number;
  }

  const skillTypeByCharSkill = new Map<string, string>();
  const ultExemptByCharSkill = new Map<string, boolean>();
  for (const m of scenario.roster) {
    const shard = pack.chars[m.characterId];
    if (!shard) continue;
    for (let ai = 0; ai < shard.actions.length; ai++) {
      const act = shard.actions[ai]!;
      const isExempt = act.ultimateCostExempt === 'derived_finisher';
      for (let si = 0; si < act.skillIds.length; si++) {
        const key = `${m.characterId}:${act.skillIds[si]!}`;
        skillTypeByCharSkill.set(key, act.primarySkillType);
        if (isExempt) ultExemptByCharSkill.set(key, true);
      }
    }
  }

  const actionsByActor = new Map<string, Map<string, ActionAccum>>();
  const ensureAction = (actorId: string, skillId: string): ActionAccum => {
    let am = actionsByActor.get(actorId);
    if (!am) {
      am = new Map();
      actionsByActor.set(actorId, am);
    }
    let acc = am.get(skillId);
    if (!acc) {
      const key = `${actorId}:${skillId}`;
      const primarySkillType =
        skillTypeByCharSkill.get(key) ??
        (skillId.startsWith('res:')
          ? 'Resonance'
          : skillId.startsWith('buff:')
            ? 'BuffDoT'
            : 'Other');
      acc = {
        skillId,
        primarySkillType,
        casts: 0,
        hits: 0,
        critHits: 0,
        fieldMs: 0,
        normalFieldMs: 0,
        totalPopupDamage: 0,
        totalRawDamage: 0,
        directDamage: 0,
        resonanceDamage: 0,
        summonDamage: 0,
        bonusDamage: 0,
        dotDamage: 0,
        stunWindowDamage: 0,
        normalWindowDamage: 0,
        stunApplied: 0,
        resonanceGain: 0,
      };
      am.set(skillId, acc);
    }
    return acc;
  };

  interface OpenCast {
    readonly actorId: string;
    readonly skillId: string;
    readonly startMs: number;
    offFieldAtMs: number | null;
  }
  const openCasts = new Map<number, OpenCast>();
  const finalizedCasts: { actorId: string; skillId: string; startMs: number; endMs: number }[] = [];
  const virtualUltCastsByActor = new Map<string, number[]>();

  for (let i = 0; i < result.events.length; i++) {
    const ev = result.events[i]!;
    if (ev.kind === SIM_EVENT_KIND.CastStart && ev.castId !== undefined && ev.skillId) {
      const acc = ensureAction(ev.actorId, ev.skillId);
      acc.casts += 1;
      openCasts.set(ev.castId, {
        actorId: ev.actorId,
        skillId: ev.skillId,
        startMs: ev.worldMs,
        offFieldAtMs: null,
      });
      const key = `${ev.actorId}:${ev.skillId}`;
      if (
        skillTypeByCharSkill.get(key) === 'SkillType_Ultimate' &&
        !ultExemptByCharSkill.get(key)
      ) {
        const list = virtualUltCastsByActor.get(ev.actorId) ?? [];
        list.push(ev.worldMs);
        virtualUltCastsByActor.set(ev.actorId, list);
      }
    } else if (ev.kind === SIM_EVENT_KIND.CoaxialTriggered && ev.castId !== undefined) {
      const oc = openCasts.get(ev.castId);
      if (oc && oc.offFieldAtMs === null) {
        oc.offFieldAtMs = ev.worldMs;
      }
    } else if (ev.kind === SIM_EVENT_KIND.CastExit && ev.castId !== undefined) {
      const oc = openCasts.get(ev.castId);
      if (oc) {
        const endMs = oc.offFieldAtMs !== null ? Math.min(oc.offFieldAtMs, ev.worldMs) : ev.worldMs;
        finalizedCasts.push({
          actorId: oc.actorId,
          skillId: oc.skillId,
          startMs: oc.startMs,
          endMs: Math.max(oc.startMs, endMs),
        });
        openCasts.delete(ev.castId);
      }
    }
  }
  for (const oc of openCasts.values()) {
    const endMs = oc.offFieldAtMs !== null ? Math.min(oc.offFieldAtMs, durationMs) : durationMs;
    finalizedCasts.push({
      actorId: oc.actorId,
      skillId: oc.skillId,
      startMs: oc.startMs,
      endMs: Math.max(oc.startMs, endMs),
    });
  }
  for (let i = 0; i < finalizedCasts.length; i++) {
    const c = finalizedCasts[i]!;
    const acc = ensureAction(c.actorId, c.skillId);
    const actorSpans = fieldSpansByActor.get(c.actorId) ?? [];
    const onFieldMs =
      actorSpans.length > 0
        ? overlapDurationMs(c.startMs, c.endMs, actorSpans)
        : Math.max(0, c.endMs - c.startMs);
    // Compute overlap with both actor field & non-stun windows
    let stunPart = 0;
    if (onFieldMs > 0 && weakSpans.length > 0) {
      for (let si = 0; si < actorSpans.length; si++) {
        const fs = actorSpans[si]!;
        const a = Math.max(c.startMs, fs.startMs);
        const b = Math.min(c.endMs, fs.endMs);
        if (b > a) stunPart += overlapDurationMs(a, b, weakSpans);
      }
    }
    acc.fieldMs += onFieldMs;
    acc.normalFieldMs += Math.max(0, onFieldMs - stunPart);
  }

  // 4. Aggregate Damage, Stun, and Resonance from damageLedger
  let teamDirect = 0;
  let teamResonance = 0;
  let teamSummon = 0;
  let teamBonus = 0;
  let teamDot = 0;
  let teamStunWinDmg = 0;
  let teamNormalWinDmg = 0;
  let teamTotalPopup = 0;
  let teamTotalRaw = 0;
  let teamTotalStun = 0;
  let teamTotalResGain = 0;

  for (let i = 0; i < result.damageLedger.length; i++) {
    const d = result.damageLedger[i]!;
    // Exclude heals from damage metrics
    if (d.breakdown.route === 'Heal') continue;
    const acc = ensureAction(d.actorId, d.skillId || 'unknown');
    const popup = d.breakdown.popupDamage;
    const raw = d.breakdown.finalDamageRaw;
    acc.hits += 1;
    if (d.breakdown.critTriggered) acc.critHits += 1;
    acc.totalPopupDamage += popup;
    acc.totalRawDamage += raw;
    teamTotalPopup += popup;
    teamTotalRaw += raw;

    if (d.source === 'direct' || d.source === 'customizer') {
      acc.directDamage += popup;
      teamDirect += popup;
    } else if (d.source === 'resonance_instant' || d.source === 'resonance_dot') {
      acc.resonanceDamage += popup;
      teamResonance += popup;
    } else if (d.source === 'summon') {
      acc.summonDamage += popup;
      teamSummon += popup;
    } else if (d.source === 'bonus_30035') {
      acc.bonusDamage += popup;
      teamBonus += popup;
    } else if (d.source === 'buff_dot') {
      acc.dotDamage += popup;
      teamDot += popup;
    }

    if (isWithinSpans(d.worldMs, weakSpans)) {
      acc.stunWindowDamage += popup;
      teamStunWinDmg += popup;
    } else {
      acc.normalWindowDamage += popup;
      teamNormalWinDmg += popup;
    }

    if (d.stunApplied && d.stunApplied > 0) {
      acc.stunApplied += d.stunApplied;
      teamTotalStun += d.stunApplied;
    }
    if (d.resonanceGain && d.resonanceGain > 0) {
      acc.resonanceGain += d.resonanceGain;
      teamTotalResGain += d.resonanceGain;
    }
  }

  // 5. Build Ultimate ER% summaries per roster actor from resourceLedger
  const ultRejectedActors = new Set<string>();
  for (const outcome of Object.values(result.commandOutcomes)) {
    if (
      outcome.status === 'rejected' &&
      outcome.reasonCode === GATE_REJECTION.UltimateLiquidInsufficient
    ) {
      const cmd = scenario.commands.find((c) => c.id === outcome.commandId);
      if (cmd) ultRejectedActors.add(cmd.characterId);
    }
  }

  const ledger = result.resourceLedger ?? [];
  const buildActorUltEfficiency = (characterId: string): UltimateEfficiencySummary => {
    const member = scenario.roster.find((m) => m.characterId === characterId);
    const shard = pack.chars[characterId];
    const panel = result.actorPanels[characterId];
    const capacity = shard?.permanentLiquidMax ?? 100;
    const ultCost = shard?.ultimateCostLiquid ?? capacity;
    const defaultOpen = scenario.environment?.initialFullUlt
      ? Math.min(capacity, ultCost)
      : 0;
    const openingLiquid = Math.min(
      capacity,
      Math.max(0, member?.initialPermanentLiquid ?? defaultOpen),
    );
    const endingLiquid = result.permanentLiquidByActor?.[characterId] ?? openingLiquid;
    const baseEff = (panel?.liquidAbsorbBp ?? 10_000) / 10_000;
    const currentErPct = roundTo(baseEff * 100, 1);

    const steps: LiquidSimulationStep[] = [];
    let deductCount = 0;
    let scalableGainRaw = 0;
    let fixedGainTotal = 0;

    for (let i = 0; i < ledger.length; i++) {
      const e = ledger[i]!;
      if (e.pool !== 'permanent_liquid' || e.recipientId !== characterId) continue;
      if (e.source === 'cast_deduct') {
        deductCount += 1;
        steps.push({
          worldMs: e.worldMs,
          kind: 'deduct',
          rawAmount: e.rawAmount,
          multOrDelta: 1,
        });
      } else if (SCALABLE_LIQUID_SOURCES.has(e.source) && e.actorId === characterId) {
        scalableGainRaw += e.rawAmount;
        steps.push({
          worldMs: e.worldMs,
          kind: 'gain_scalable',
          rawAmount: e.rawAmount,
          multOrDelta: e.multiplier - baseEff,
        });
      } else {
        fixedGainTotal += trunc4(e.rawAmount * e.multiplier);
        steps.push({
          worldMs: e.worldMs,
          kind: 'gain_fixed',
          rawAmount: e.rawAmount,
          multOrDelta: e.multiplier,
        });
      }
    }

    // In free_sandbox mode, casts did not emit cast_deduct ledger entries; synthesize virtual deducts
    // at accepted ultimate cast timestamps so players can still plan ER% requirements.
    if (deductCount === 0 && result.resourcePolicy === 'free_sandbox') {
      const vTimes = virtualUltCastsByActor.get(characterId) ?? [];
      if (vTimes.length > 0 && ultCost > 0) {
        for (let i = 0; i < vTimes.length; i++) {
          steps.push({
            worldMs: vTimes[i]!,
            kind: 'deduct',
            rawAmount: ultCost,
            multOrDelta: 1,
          });
        }
        deductCount = vTimes.length;
        // Stable sort by worldMs (deducts at exact same timestamp happen before subsequent hits)
        steps.sort((a, b) => a.worldMs - b.worldMs);
      }
    }

    const minimumSinglePct = computeMinimumUltimateEfficiency(openingLiquid, capacity, steps, false);
    const minimumLoopPct = computeMinimumUltimateEfficiency(openingLiquid, capacity, steps, true);

    return {
      characterId,
      capacity,
      ultCost,
      openingLiquid: roundTo(openingLiquid, 4),
      endingLiquid: roundTo(endingLiquid, 4),
      currentErPct,
      ultCasts: deductCount,
      hasInsufficientUltRejection: ultRejectedActors.has(characterId),
      scalableGainRaw: roundTo(scalableGainRaw, 4),
      fixedGainTotal: roundTo(fixedGainTotal, 4),
      minimumSinglePct,
      minimumLoopPct,
    };
  };

  // 6. Assemble per-actor rows (preserving roster order, plus any extra actorId seen in damageLedger)
  const actorOrder: string[] = [];
  const seenActors = new Set<string>();
  for (const m of scenario.roster) {
    if (!seenActors.has(m.characterId)) {
      seenActors.add(m.characterId);
      actorOrder.push(m.characterId);
    }
  }
  for (const aid of actionsByActor.keys()) {
    if (!seenActors.has(aid)) {
      seenActors.add(aid);
      actorOrder.push(aid);
    }
  }

  interface RawActorRow {
    readonly characterId: string;
    readonly fieldMs: number;
    readonly normalFieldMs: number;
    readonly casts: number;
    readonly hits: number;
    readonly critHits: number;
    readonly totalPopupDamage: number;
    readonly totalRawDamage: number;
    readonly directDamage: number;
    readonly resonanceDamage: number;
    readonly summonDamage: number;
    readonly bonusDamage: number;
    readonly dotDamage: number;
    readonly stunWindowDamage: number;
    readonly normalWindowDamage: number;
    readonly stunApplied: number;
    readonly resonanceGain: number;
    readonly resonanceProcsOwned: number;
    readonly ultimateEfficiency: UltimateEfficiencySummary;
    readonly actions: readonly ActionContributionSummary[];
  }

  const rawActors: RawActorRow[] = actorOrder.map((characterId) => {
    const spans = fieldSpansByActor.get(characterId) ?? [];
    let fieldMs = 0;
    let normalFieldMs = 0;
    for (let i = 0; i < spans.length; i++) {
      const s = spans[i]!;
      const len = Math.max(0, s.endMs - s.startMs);
      fieldMs += len;
      normalFieldMs += Math.max(0, len - overlapDurationMs(s.startMs, s.endMs, weakSpans));
    }

    const actMap = actionsByActor.get(characterId);
    const actAccums = actMap
      ? Array.from(actMap.values()).sort(
          (a, b) =>
            b.totalPopupDamage - a.totalPopupDamage ||
            b.stunApplied - a.stunApplied ||
            b.resonanceGain - a.resonanceGain ||
            a.skillId.localeCompare(b.skillId),
        )
      : [];

    let casts = 0;
    let hits = 0;
    let critHits = 0;
    let totalPopupDamage = 0;
    let totalRawDamage = 0;
    let directDamage = 0;
    let resonanceDamage = 0;
    let summonDamage = 0;
    let bonusDamage = 0;
    let dotDamage = 0;
    let stunWindowDamage = 0;
    let normalWindowDamage = 0;
    let stunApplied = 0;
    let resonanceGain = 0;

    for (let i = 0; i < actAccums.length; i++) {
      const a = actAccums[i]!;
      casts += a.casts;
      hits += a.hits;
      critHits += a.critHits;
      totalPopupDamage += a.totalPopupDamage;
      totalRawDamage += a.totalRawDamage;
      directDamage += a.directDamage;
      resonanceDamage += a.resonanceDamage;
      summonDamage += a.summonDamage;
      bonusDamage += a.bonusDamage;
      dotDamage += a.dotDamage;
      stunWindowDamage += a.stunWindowDamage;
      normalWindowDamage += a.normalWindowDamage;
      stunApplied += a.stunApplied;
      resonanceGain += a.resonanceGain;
    }

    const actDmgShares = computeSharePercentages(
      actAccums.map((a) => a.totalPopupDamage),
      1,
    );
    const actStunShares = computeSharePercentages(
      actAccums.map((a) => a.stunApplied),
      1,
    );
    const actResShares = computeSharePercentages(
      actAccums.map((a) => a.resonanceGain),
      1,
    );

    const actions: ActionContributionSummary[] = actAccums.map((a, idx) => {
      const sec = a.fieldMs / 1000;
      return {
        skillId: a.skillId,
        primarySkillType: a.primarySkillType,
        casts: a.casts,
        hits: a.hits,
        critHits: a.critHits,
        fieldMs: roundTo(a.fieldMs, 1),
        normalFieldMs: roundTo(a.normalFieldMs, 1),
        totalPopupDamage: Math.round(a.totalPopupDamage),
        totalRawDamage: roundTo(a.totalRawDamage, 2),
        directDamage: Math.round(a.directDamage),
        resonanceDamage: Math.round(a.resonanceDamage),
        summonDamage: Math.round(a.summonDamage),
        bonusDamage: Math.round(a.bonusDamage),
        dotDamage: Math.round(a.dotDamage),
        stunWindowDamage: Math.round(a.stunWindowDamage),
        normalWindowDamage: Math.round(a.normalWindowDamage),
        damageSharePct: actDmgShares[idx] ?? 0,
        stunApplied: roundTo(a.stunApplied, 2),
        stunSharePct: actStunShares[idx] ?? 0,
        resonanceGain: roundTo(a.resonanceGain, 2),
        resonanceSharePct: actResShares[idx] ?? 0,
        dpsOnField: sec > 1e-6 ? roundTo(a.totalPopupDamage / sec, 2) : 0,
        stunPerSecOnField: sec > 1e-6 ? roundTo(a.stunApplied / sec, 2) : 0,
        resonancePerSecOnField: sec > 1e-6 ? roundTo(a.resonanceGain / sec, 2) : 0,
      };
    });

    return {
      characterId,
      fieldMs: roundTo(fieldMs, 1),
      normalFieldMs: roundTo(normalFieldMs, 1),
      casts,
      hits,
      critHits,
      totalPopupDamage: Math.round(totalPopupDamage),
      totalRawDamage: roundTo(totalRawDamage, 2),
      directDamage: Math.round(directDamage),
      resonanceDamage: Math.round(resonanceDamage),
      summonDamage: Math.round(summonDamage),
      bonusDamage: Math.round(bonusDamage),
      dotDamage: Math.round(dotDamage),
      stunWindowDamage: Math.round(stunWindowDamage),
      normalWindowDamage: Math.round(normalWindowDamage),
      stunApplied: roundTo(stunApplied, 2),
      resonanceGain: roundTo(resonanceGain, 2),
      resonanceProcsOwned: result.resonance.procsByOwner[characterId] ?? 0,
      ultimateEfficiency: buildActorUltEfficiency(characterId),
      actions,
    };
  });

  const actorDmgShares = computeSharePercentages(
    rawActors.map((a) => a.totalPopupDamage),
    1,
  );
  const actorFieldShares = computeSharePercentages(
    rawActors.map((a) => a.fieldMs),
    1,
  );
  const actorStunShares = computeSharePercentages(
    rawActors.map((a) => a.stunApplied),
    1,
  );
  const actorResShares = computeSharePercentages(
    rawActors.map((a) => a.resonanceGain),
    1,
  );

  const durationSec = durationMs / 1000;
  const actors: ActorContributionSummary[] = rawActors.map((a, idx) => {
    const fieldSec = a.fieldMs / 1000;
    const normalSec = a.normalFieldMs / 1000;
    return {
      characterId: a.characterId,
      fieldMs: a.fieldMs,
      fieldSharePct: actorFieldShares[idx] ?? 0,
      normalFieldMs: a.normalFieldMs,
      casts: a.casts,
      hits: a.hits,
      critHits: a.critHits,
      totalPopupDamage: a.totalPopupDamage,
      totalRawDamage: a.totalRawDamage,
      damageSharePct: actorDmgShares[idx] ?? 0,
      directDamage: a.directDamage,
      resonanceDamage: a.resonanceDamage,
      summonDamage: a.summonDamage,
      bonusDamage: a.bonusDamage,
      dotDamage: a.dotDamage,
      stunWindowDamage: a.stunWindowDamage,
      normalWindowDamage: a.normalWindowDamage,
      dpsTeam: durationSec > 1e-6 ? roundTo(a.totalPopupDamage / durationSec, 2) : 0,
      dpsOnField: fieldSec > 1e-6 ? roundTo(a.totalPopupDamage / fieldSec, 2) : 0,
      dpsNormalField: normalSec > 1e-6 ? roundTo(a.normalWindowDamage / normalSec, 2) : 0,
      stunApplied: a.stunApplied,
      stunSharePct: actorStunShares[idx] ?? 0,
      stunPerSecOnField: fieldSec > 1e-6 ? roundTo(a.stunApplied / fieldSec, 2) : 0,
      stunPerSecNormalField: normalSec > 1e-6 ? roundTo(a.stunApplied / normalSec, 2) : 0,
      resonanceGain: a.resonanceGain,
      resonanceSharePct: actorResShares[idx] ?? 0,
      resonanceProcsOwned: a.resonanceProcsOwned,
      ultimateEfficiency: a.ultimateEfficiency,
      actions: a.actions,
    };
  });

  return {
    durationMs: roundTo(durationMs, 1),
    stunWindowMs: roundTo(stunWindowMs, 1),
    normalWindowMs: roundTo(normalWindowMs, 1),
    totalPopupDamage: Math.round(teamTotalPopup),
    totalRawDamage: roundTo(teamTotalRaw, 2),
    directDamage: Math.round(teamDirect),
    resonanceDamage: Math.round(teamResonance),
    summonDamage: Math.round(teamSummon),
    bonusDamage: Math.round(teamBonus),
    dotDamage: Math.round(teamDot),
    stunWindowDamage: Math.round(teamStunWinDmg),
    normalWindowDamage: Math.round(teamNormalWinDmg),
    teamDps: durationSec > 1e-6 ? roundTo(teamTotalPopup / durationSec, 2) : 0,
    totalStunApplied: roundTo(teamTotalStun, 2),
    totalResonanceGain: roundTo(teamTotalResGain, 2),
    actors,
  };
}

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export interface ContributionCsvLabels {
  readonly resolveCharacterName?: (characterId: string) => string;
  readonly resolveSkillName?: (characterId: string, skillId: string) => string;
}

/**
 * Formats a `RotationContributionSummary` into RFC-4180 CSV (Team + Actors + Actions).
 */
export function formatContributionCsv(
  summary: RotationContributionSummary,
  labels?: ContributionCsvLabels,
): string {
  const lines: string[] = [
    [
      'Level',
      'CharacterId',
      'Character',
      'SkillId',
      'Skill',
      'Casts',
      'Hits',
      'FieldSec',
      'NormalFieldSec',
      'TotalDamage',
      'DamageSharePct',
      'DirectDamage',
      'ResonanceDamage',
      'StunWindowDamage',
      'DpsOnField',
      'StunApplied',
      'StunPerSec',
      'ResonanceGain',
      'CurrentErPct',
      'MinErSinglePct',
      'MinErLoopPct',
    ].join(','),
  ];

  lines.push(
    [
      'TEAM',
      '',
      'ALL',
      '',
      '',
      summary.actors.reduce((a, b) => a + b.casts, 0),
      summary.actors.reduce((a, b) => a + b.hits, 0),
      roundTo(summary.durationMs / 1000, 3),
      roundTo(summary.normalWindowMs / 1000, 3),
      summary.totalPopupDamage,
      100,
      summary.directDamage,
      summary.resonanceDamage,
      summary.stunWindowDamage,
      summary.teamDps,
      summary.totalStunApplied,
      summary.normalWindowMs > 0
        ? roundTo((summary.totalStunApplied * 1000) / summary.normalWindowMs, 2)
        : 0,
      summary.totalResonanceGain,
      '',
      '',
      '',
    ]
      .map(csvEscape)
      .join(','),
  );

  for (const actor of summary.actors) {
    const cName = labels?.resolveCharacterName?.(actor.characterId) ?? actor.characterId;
    const ue = actor.ultimateEfficiency;
    lines.push(
      [
        'ACTOR',
        actor.characterId,
        cName,
        '',
        '',
        actor.casts,
        actor.hits,
        roundTo(actor.fieldMs / 1000, 3),
        roundTo(actor.normalFieldMs / 1000, 3),
        actor.totalPopupDamage,
        actor.damageSharePct,
        actor.directDamage,
        actor.resonanceDamage,
        actor.stunWindowDamage,
        actor.dpsOnField,
        actor.stunApplied,
        actor.stunPerSecNormalField,
        actor.resonanceGain,
        ue.currentErPct,
        ue.minimumSinglePct === undefined
          ? ''
          : ue.minimumSinglePct === null
            ? 'IMPOSSIBLE'
            : ue.minimumSinglePct,
        ue.minimumLoopPct === undefined
          ? ''
          : ue.minimumLoopPct === null
            ? 'IMPOSSIBLE'
            : ue.minimumLoopPct,
      ]
        .map(csvEscape)
        .join(','),
    );

    for (const act of actor.actions) {
      const sName = labels?.resolveSkillName?.(actor.characterId, act.skillId) ?? act.skillId;
      lines.push(
        [
          'ACTION',
          actor.characterId,
          cName,
          act.skillId,
          sName,
          act.casts,
          act.hits,
          roundTo(act.fieldMs / 1000, 3),
          roundTo(act.normalFieldMs / 1000, 3),
          act.totalPopupDamage,
          act.damageSharePct,
          act.directDamage,
          act.resonanceDamage,
          act.stunWindowDamage,
          act.dpsOnField,
          act.stunApplied,
          act.stunPerSecOnField,
          act.resonanceGain,
          '',
          '',
          '',
        ]
          .map(csvEscape)
          .join(','),
      );
    }
  }

  return lines.join('\r\n');
}
