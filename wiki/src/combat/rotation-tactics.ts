import { CONTACT_POLICY, type CombatScenario, type ScenarioCommand } from './contracts.ts';
import { SIM_EVENT_KIND, type SimEvent, type SimRunResult } from './runtime.ts';

export interface BuffGap {
  sourceId: string;
  targetId: string;
  buffId: number;
  appliedMs: number;
  startMs: number;
  endMs: number;
}

// Use the engine's actual expiry/removal, including refreshes, hit stops and pauses.
// An overlapping copy on the same target keeps the window covered.
export function findBuffGaps(events: readonly SimEvent[], endMs: number): BuffGap[] {
  const active = new Map<number, { key: string; sourceId: string; appliedMs: number }>();
  const pending = new Map<string, BuffGap>();
  const gaps: BuffGap[] = [];
  for (const ev of events) {
    const change = ev.buffChange;
    if (!change) continue;
    const key = ev.actorId + '/' + change.buffId;
    if (ev.kind === SIM_EVENT_KIND.BuffAcquired) {
      const gap = pending.get(key);
      if (gap) {
        gaps.push({ ...gap, endMs: ev.worldMs });
        pending.delete(key);
      }
      active.set(change.instanceId, {
        key, sourceId: change.durationSec && change.durationSec > 0 ? change.sourceId ?? '' : '',
        appliedMs: ev.worldMs,
      });
    } else if ((ev.kind === SIM_EVENT_KIND.BuffExpired || ev.kind === SIM_EVENT_KIND.BuffRemoved) &&
               change.stacks === 0) {
      const prior = active.get(change.instanceId);
      active.delete(change.instanceId);
      if (!prior?.sourceId || [...active.values()].some(a => a.key === key)) continue;
      pending.set(key, { sourceId: prior.sourceId, targetId: ev.actorId, buffId: change.buffId,
        appliedMs: prior.appliedMs, startMs: ev.worldMs, endMs });
    }
  }
  return [...gaps, ...pending.values()].filter(g => g.endMs > g.startMs)
    .sort((a,b) => (b.endMs - b.startMs) - (a.endMs - a.startMs) || a.startMs - b.startMs);
}

export function omitCommands(sc: CombatScenario, ids: readonly string[]): CombatScenario {
  const gone = new Set(ids);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of sc.commands) {
      if (c.anchor.type === 'relative' && gone.has(c.anchor.afterCmdId) && !gone.has(c.id)) {
        gone.add(c.id);
        changed = true;
      }
    }
  }
  return { ...sc, commands: sc.commands.filter(c => !gone.has(c.id)) };
}

export type RotationEdit = 'refresh' | 'return' | 'executeEarly' | 'executeLate' | 'moveUlt' | 'trimUlt';
export interface RotationTrial {
  kind: RotationEdit;
  scenario: CombatScenario;
  insertedId?: string;
}

export function planRotationTrials(
  sc: CombatScenario, sim: SimRunResult, ults: ReadonlyMap<string, string>,
  executes: readonly { characterId: string; executeSkillId: string }[],
  allowReturn: boolean, deep: boolean,
): RotationTrial[] {
  const trials: RotationTrial[] = [];
  const time = (c: ScenarioCommand) => sim.commandOutcomes[c.id]?.worldMs ??
    (c.anchor.type === 'world' ? c.anchor.timeMs : Infinity);
  const commands = [...sc.commands].sort((a,b) => time(a) - time(b));
  const front = (ms: number) => (sc.switchCommands ?? []).filter(sw => sw.timeMs <= ms)
    .at(-1)?.toCharacterId ?? sc.roster[0]!.characterId;
  const insert = (kind: RotationEdit, source: ScenarioCommand, at: number, remove = false) => {
    const t = Math.round(Math.round(at * 60 / 1000) * 1000 / 60);
    if (t < 80 || t > sc.durationMs - 600) return;
    const cid = source.characterId;
    const insertedId = 'trial_' + kind + '_' + source.id;
    const outgoing = front(t);
    const switches = [...(sc.switchCommands ?? [])];
    if (outgoing !== cid) {
      if (switches.some(sw => Math.abs(sw.timeMs - (t - 60)) < 430)) return;
      switches.push({ timeMs: t - 60, toCharacterId: cid });
      const back = t + 850;
      if (back < sc.durationMs && !switches.some(sw => sw.timeMs > t && sw.timeMs <= back + 430))
        switches.push({ timeMs: back, toCharacterId: outgoing });
    }
    const pruned = omitCommands(sc, commands.filter(c => (remove && c.id === source.id) ||
      (time(c) >= t - 60 && time(c) < t + 550)).map(c => c.id));
    const addition: ScenarioCommand = { ...source, id: insertedId, anchor: { type: 'world', timeMs: t } };
    const ordered = [...pruned.commands, addition].sort((a,b) =>
      (a === addition ? t : time(a)) - (b === addition ? t : time(b)));
    trials.push({ kind, insertedId, scenario: { ...pruned, commands: ordered,
      switchCommands: switches.sort((a,b) => a.timeMs - b.timeMs) } });
  };
  const weak = sim.enemyState.poise.firstWeakWorldMs;
  if (weak != null) {
    // Set up the switch before the break, or switch after it. Execution itself
    // must pass the live stunned-target check on both paths.
    for (const hint of executes.slice(0, deep ? 2 : 1)) {
      const cmd = { id: hint.characterId, characterId: hint.characterId, skillId: hint.executeSkillId,
        contactPolicy: CONTACT_POLICY.FirstValidFrame, anchor: { type: 'world' as const, timeMs: 0 } };
      insert('executeEarly', cmd, weak + 34);
      insert('executeLate', cmd, weak + 520);
    }
  }
  const gaps = findBuffGaps(sim.events, sim.metrics.finalWorldMs)
    .filter(g => g.endMs - g.startMs >= 900 && sc.roster.some(m => m.characterId === g.sourceId));
  for (const gap of gaps.sort((a,b) => Number(a.sourceId === a.targetId) - Number(b.sourceId === b.targetId))) {
    const cast = commands.filter(c => c.characterId === gap.sourceId && time(c) <= gap.appliedMs + 1).at(-1);
    if (!cast || cast.skillId === ults.get(cast.characterId)) continue;
    insert('refresh', cast, Math.max(80, gap.startMs - (gap.appliedMs - time(cast))));
    if (trials.some(t => t.kind === 'refresh')) break;
  }
  if (allowReturn) {
    for (const ev of sim.events) {
      if (ev.kind !== SIM_EVENT_KIND.CoaxialTriggered) continue;
      const exit = sim.events.find(e => e.kind === SIM_EVENT_KIND.CastExit && e.castId === ev.castId &&
        e.actorId === ev.actorId && e.worldMs >= ev.worldMs);
      const t = Math.max(ev.worldMs + 600, (exit?.worldMs ?? ev.worldMs + 900) + 80);
      if (front(t) === ev.actorId) continue;
      const next = commands.find(c => c.characterId === ev.actorId && time(c) > t + 500);
      if (!next) continue;
      insert('return', next, t, true);
      if (trials.some(x => x.kind === 'return')) break;
    }
  }
  const ultimate = commands.filter(c => c.skillId === ults.get(c.characterId));
  for (const cmd of ultimate.slice(0, deep ? 2 : 1)) {
    const target = weak != null && Math.abs(weak - time(cmd)) > 800 ? weak + 200 :
      time(cmd) + (time(cmd) < sc.durationMs / 2 ? 1500 : -1500);
    insert('moveUlt', cmd, target, true);
    if (commands.length > 1) trials.push({ kind: 'trimUlt', scenario: omitCommands(sc, [cmd.id]) });
  }
  return trials;
}
