/**
 * Generic Summon / Projectile / Trap Lifecycle Engine & Multi-Target Policy Resolver (M3b).
 *
 * Implements deterministic, data-driven summon entities compiled from DT_SummonedFlyer
 * and DT_SummonedTrap:
 * - Spawn delay (spawnDelaySec), total lifetime (lifeTimeSec), cyclical tick interval (intervalSec), maxHits
 * - Active instance caps (maxActive) with replace_oldest | ignore_new policies
 * - Attribute binding modes: snapshot_on_spawn (frozen AttributeGraph clone) vs live_owner
 * - Independent HitStop isolation (affectedByOwnerHitStop: false runs on World dt, true on Owner Clock 2 dt)
 * - Multi-target resolution: single | aoe_all | cleave_n (1..4 target slots)
 */

import type { AttributeGraph } from './attributes.ts';

export const TARGET_POLICY = {
  Single: 'single',
  AoeAll: 'aoe_all',
  CleaveN: 'cleave_n',
} as const;

export type TargetPolicy = (typeof TARGET_POLICY)[keyof typeof TARGET_POLICY];

export const SUMMON_REPLACE_POLICY = {
  ReplaceOldest: 'replace_oldest',
  IgnoreNew: 'ignore_new',
} as const;

export type SummonReplacePolicy =
  (typeof SUMMON_REPLACE_POLICY)[keyof typeof SUMMON_REPLACE_POLICY];

export const SUMMON_ATTR_MODE = {
  SnapshotOnSpawn: 'snapshot_on_spawn',
  LiveOwner: 'live_owner',
} as const;

export type SummonAttrMode = (typeof SUMMON_ATTR_MODE)[keyof typeof SUMMON_ATTR_MODE];

export interface CoreSummonDef {
  readonly id: string;
  readonly kind: 'flyer' | 'trap';
  readonly spawnDelaySec: number;
  readonly lifeTimeSec: number;
  readonly intervalSec: number;
  readonly maxHits: number;
  readonly maxActive: number;
  readonly replacePolicy: SummonReplacePolicy;
  readonly attrMode: SummonAttrMode;
  readonly affectedByOwnerHitStop: boolean;
  readonly targetPolicy: TargetPolicy;
  readonly cleaveCount?: number;
  readonly damageId?: number;
  readonly onSpawnDamageId?: number;
  readonly onSpawnDelaySec?: number;
  readonly onDespawnDamageId?: number;
  readonly targetBuffId?: number;
  readonly isTraction?: boolean;
  readonly auraBuffId?: number;
}

export interface ActiveSummonEntity {
  readonly instanceId: number;
  readonly summonId: string;
  readonly ownerId: string;
  readonly commandId: string;
  readonly skillId: string;
  readonly castId?: number;
  readonly primaryTargetId: string;
  readonly def: CoreSummonDef;
  readonly damageId: number | null;
  readonly spawnWorldSec: number;
  readonly snapshotAttrs: AttributeGraph | null;
  readonly targetPolicyOverride?: TargetPolicy;
  readonly cleaveCountOverride?: number;
  ageSec: number;
  nextTickAgeSec: number;
  hitsDone: number;
  spawnBurstDone: boolean;
  /** Internal unboxed [ageSec, nextTickAgeSec] Float64Array to avoid per-frame HeapNumber boxing. */
  readonly _f64?: Float64Array;
  /** O(1) lifecycle flag avoiding repeated active.indexOf(ent) scans during tick. */
  _removed?: boolean;
}

export interface SummonStatsSummary {
  readonly totalSpawned: number;
  readonly totalTicks: number;
  readonly totalDespawned: number;
  readonly totalReplaced: number;
  readonly totalIgnored: number;
  readonly peakActive: number;
  readonly activeAtEnd: number;
}

export interface SummonSpawnParams {
  readonly def: CoreSummonDef;
  readonly ownerId: string;
  readonly ownerAttrs: AttributeGraph;
  readonly commandId: string;
  readonly skillId: string;
  readonly castId?: number;
  readonly primaryTargetId: string;
  readonly worldSec: number;
  readonly damageIdOverride?: number;
  readonly targetPolicyOverride?: TargetPolicy;
  readonly cleaveCountOverride?: number;
  readonly onReplaced?: (evicted: ActiveSummonEntity) => void;
}

export interface SummonTickCallbacks {
  readonly onSpawnBurst?: (entity: ActiveSummonEntity) => void;
  readonly onTick: (entity: ActiveSummonEntity, tickIndex: number) => void;
  readonly onDespawn: (
    entity: ActiveSummonEntity,
    reason: 'expired' | 'max_hits' | 'replaced' | 'detonated',
  ) => void;
}

const TIME_EPS = 1e-7;

/**
 * Resolves the deterministic ordered list of target IDs affected by a direct attack or summon tick.
 * Primary target is always placed first when present in `allTargetIds` so `AttackedCount`
 * semantics (0-based pre-hit / 1-based post-hit) remain stable across single & multi-target runs.
 */
export function resolveHitTargets(
  policy: TargetPolicy | undefined,
  primaryTargetId: string,
  allTargetIds: readonly string[],
  cleaveCount?: number,
): readonly string[] {
  if (allTargetIds.length === 0) {
    return [primaryTargetId];
  }
  if (allTargetIds.length === 1) {
    return allTargetIds;
  }
  const effectivePrimary = allTargetIds.includes(primaryTargetId)
    ? primaryTargetId
    : allTargetIds[0]!;

  if (!policy || policy === TARGET_POLICY.Single) {
    return [effectivePrimary];
  }

  // Order with primaryTarget first, then remaining slots in deterministic slot order.
  const ordered: string[] = [effectivePrimary];
  for (let i = 0; i < allTargetIds.length; i++) {
    const tid = allTargetIds[i]!;
    if (tid !== effectivePrimary) {
      ordered.push(tid);
    }
  }

  if (policy === TARGET_POLICY.AoeAll) {
    return ordered;
  }

  // cleave_n
  const limit = Math.max(1, Math.min(ordered.length, Math.trunc(cleaveCount ?? 2)));
  return ordered.slice(0, limit);
}

export class SummonPoolManager {
  private readonly active: ActiveSummonEntity[] = [];
  private readonly tickScratch: ActiveSummonEntity[] = [];
  private nextInstanceId: number = 1;
  private totalSpawned: number = 0;
  private totalTicks: number = 0;
  private totalDespawned: number = 0;
  private totalReplaced: number = 0;
  private totalIgnored: number = 0;
  private peakActive: number = 0;

  reset(): void {
    this.active.length = 0;
    this.tickScratch.length = 0;
    this.nextInstanceId = 1;
    this.totalSpawned = 0;
    this.totalTicks = 0;
    this.totalDespawned = 0;
    this.totalReplaced = 0;
    this.totalIgnored = 0;
    this.peakActive = 0;
  }

  hasActive(): boolean {
    return this.active.length > 0;
  }

  getActiveCount(ownerId?: string, summonId?: string): number {
    if (!ownerId && !summonId) return this.active.length;
    let count = 0;
    for (let i = 0; i < this.active.length; i++) {
      const ent = this.active[i]!;
      if (ownerId && ent.ownerId !== ownerId) continue;
      if (summonId && ent.summonId !== summonId) continue;
      count += 1;
    }
    return count;
  }

  spawn(params: SummonSpawnParams): ActiveSummonEntity | null {
    const { def, ownerId } = params;
    if (def.maxActive > 0) {
      let existingCount = 0;
      let oldestIdx = -1;
      for (let i = 0; i < this.active.length; i++) {
        const ent = this.active[i]!;
        if (ent.ownerId === ownerId && ent.summonId === def.id) {
          if (oldestIdx < 0) oldestIdx = i;
          existingCount += 1;
        }
      }
      if (existingCount >= def.maxActive) {
        if (def.replacePolicy === SUMMON_REPLACE_POLICY.IgnoreNew) {
          this.totalIgnored += 1;
          return null;
        }
        if (oldestIdx >= 0) {
          const evicted = this.active.splice(oldestIdx, 1)[0]!;
          evicted._removed = true;
          this.totalReplaced += 1;
          this.totalDespawned += 1;
          params.onReplaced?.(evicted);
        }
      }
    }

    const initNextTick = Math.max(0, def.spawnDelaySec);
    const f64 = new Float64Array(2);
    f64[1] = initNextTick;
    const entity: ActiveSummonEntity = {
      instanceId: this.nextInstanceId++,
      summonId: def.id,
      ownerId,
      commandId: params.commandId,
      skillId: params.skillId,
      castId: params.castId,
      primaryTargetId: params.primaryTargetId,
      def,
      damageId: params.damageIdOverride ?? def.damageId ?? null,
      spawnWorldSec: params.worldSec,
      snapshotAttrs:
        def.attrMode === SUMMON_ATTR_MODE.SnapshotOnSpawn ? params.ownerAttrs.clone() : null,
      targetPolicyOverride: params.targetPolicyOverride,
      cleaveCountOverride: params.cleaveCountOverride,
      ageSec: 0,
      nextTickAgeSec: initNextTick,
      hitsDone: 0,
      spawnBurstDone: false,
      _f64: f64,
      _removed: false,
    };

    this.active.push(entity);
    this.totalSpawned += 1;
    if (this.active.length > this.peakActive) {
      this.peakActive = this.active.length;
    }
    return entity;
  }

  /** Zero-Float64-arg fast tick reading worldDt=stepF64[1] directly without float argument boxing. */
  tickFromF64(
    stepF64: Float64Array,
    callbacks: SummonTickCallbacks,
    ownerDtF64?: Float64Array | null,
    actorIdxById?: ReadonlyMap<string, number> | null,
  ): void {
    const active = this.active;
    const snapshotLen = active.length;
    if (snapshotLen === 0) return;
    const worldDt = stepF64[1]!;

    // Fast path: advance ages directly in-place; only snapshot & dispatch if any summon crosses a due event.
    let anyEventDue = false;
    for (let i = 0; i < snapshotLen; i++) {
      const ent = active[i]!;
      const def = ent.def;
      let dt = worldDt;
      if (def.affectedByOwnerHitStop && ownerDtF64 != null && actorIdxById != null) {
        const idx = actorIdxById.get(ent.ownerId);
        if (idx !== undefined) dt = ownerDtF64[idx]!;
      }
      const f64 = ent._f64!;
      let ageSec = f64[0]!;
      if (dt > 0) {
        ageSec += dt;
        f64[0] = ageSec;
      }
      const lifeSec = def.lifeTimeSec > 0 ? def.lifeTimeSec : 0;
      if (ageSec + TIME_EPS >= lifeSec) {
        anyEventDue = true;
        continue;
      }
      if (!ent.spawnBurstDone && def.onSpawnDamageId !== undefined && def.onSpawnDamageId > 0) {
        const burstDelay = Math.max(0, def.onSpawnDelaySec ?? def.spawnDelaySec);
        if (ageSec + TIME_EPS >= burstDelay) {
          anyEventDue = true;
          continue;
        }
      }
      const maxHits = def.maxHits > 0 ? def.maxHits : 0;
      if (ent.hitsDone < maxHits) {
        const nextTick = f64[1]!;
        if (ageSec + TIME_EPS >= nextTick && nextTick <= lifeSec + 1e-6) {
          anyEventDue = true;
        }
      }
    }
    if (!anyEventDue) return;

    const scratch = this.tickScratch;
    scratch.length = snapshotLen;
    for (let i = 0; i < snapshotLen; i++) {
      scratch[i] = active[i]!;
    }
    for (let i = 0; i < snapshotLen; i++) {
      const ent = scratch[i]!;
      if (ent._removed) continue;
      const f64 = ent._f64!;
      const ageSec = f64[0]!;
      const def = ent.def;

      if (
        !ent.spawnBurstDone &&
        def.onSpawnDamageId !== undefined &&
        def.onSpawnDamageId > 0
      ) {
        const burstDelay = Math.max(0, def.onSpawnDelaySec ?? def.spawnDelaySec);
        if (ageSec + TIME_EPS >= burstDelay) {
          ent.spawnBurstDone = true;
          ent.ageSec = ageSec;
          this.totalTicks += 1;
          callbacks.onSpawnBurst?.(ent);
          if (ent._removed) continue;
        }
      }

      const maxHits = def.maxHits > 0 ? def.maxHits : 0;
      const lifeSec = def.lifeTimeSec > 0 ? def.lifeTimeSec : 0;
      const intervalSec = def.intervalSec;
      if (ent.hitsDone < maxHits && !ent._removed) {
        let nextTick = f64[1]!;
        while (
          ent.hitsDone < maxHits &&
          ageSec + TIME_EPS >= nextTick &&
          nextTick <= lifeSec + 1e-6
        ) {
          ent.hitsDone += 1;
          this.totalTicks += 1;
          ent.ageSec = ageSec;
          ent.nextTickAgeSec = nextTick;
          callbacks.onTick(ent, ent.hitsDone);
          if (ent._removed) break;
          if (intervalSec > 1e-6) {
            nextTick += intervalSec;
            f64[1] = nextTick;
          } else {
            break;
          }
        }
      }

      if (!ent._removed && ageSec + TIME_EPS >= lifeSec) {
        const curIdx = active.indexOf(ent);
        if (curIdx !== -1) {
          active.splice(curIdx, 1);
          ent._removed = true;
          ent.ageSec = ageSec;
          this.totalDespawned += 1;
          callbacks.onDespawn(ent, 'expired');
        }
      }
    }
    scratch.length = 0;
  }

  /**
   * Advances all active summon entities for one frame.
   * Entities with `affectedByOwnerHitStop === false` advance on World dt (immune to owner HitStop);
   * entities with `affectedByOwnerHitStop === true` advance on Owner Clock 2 dt.
   */
  tick(
    worldDt: number,
    ownerDtById: Readonly<Record<string, number>> | null,
    callbacks: SummonTickCallbacks,
    ownerDtF64?: Float64Array | null,
    actorIdxById?: ReadonlyMap<string, number> | null,
  ): void {
    const snapshotLen = this.active.length;
    if (snapshotLen === 0) return;
    const scratch = this.tickScratch;
    scratch.length = snapshotLen;
    for (let i = 0; i < snapshotLen; i++) {
      scratch[i] = this.active[i]!;
    }
    for (let i = 0; i < snapshotLen; i++) {
      const ent = scratch[i]!;
      // Re-entrancy guard: skip if a prior callback in this frame already detonated or evicted `ent`
      if (this.active.indexOf(ent) === -1) continue;
      let dt = worldDt;
      if (ent.def.affectedByOwnerHitStop) {
        if (ownerDtF64 != null && actorIdxById != null) {
          const idx = actorIdxById.get(ent.ownerId);
          if (idx !== undefined) dt = ownerDtF64[idx]!;
        } else if (ownerDtById !== null) {
          dt = ownerDtById[ent.ownerId] ?? worldDt;
        }
      }
      const f64 = ent._f64!;
      let ageSec = f64[0]!;
      if (dt > 0) {
        ageSec += dt;
        f64[0] = ageSec;
      }

      // Fire optional one-shot on-spawn/impact burst (e.g. Cynthia_MoonFlyer 959, BottleFlyer 954, AshleyUltBoomDamage 626)
      const def = ent.def;
      if (
        !ent.spawnBurstDone &&
        def.onSpawnDamageId !== undefined &&
        def.onSpawnDamageId > 0
      ) {
        const burstDelay = Math.max(0, def.onSpawnDelaySec ?? def.spawnDelaySec);
        if (ageSec + TIME_EPS >= burstDelay) {
          ent.spawnBurstDone = true;
          ent.ageSec = ageSec;
          this.totalTicks += 1;
          callbacks.onSpawnBurst?.(ent);
        }
      }

      // Fire any due cyclical or single-shot ticks whose scheduled time has been reached
      const maxHits = def.maxHits > 0 ? def.maxHits : 0;
      const lifeSec = def.lifeTimeSec > 0 ? def.lifeTimeSec : 0;
      const intervalSec = def.intervalSec;
      if (ent.hitsDone < maxHits && this.active.indexOf(ent) !== -1) {
        let nextTick = f64[1]!;
        while (
          ent.hitsDone < maxHits &&
          ageSec + TIME_EPS >= nextTick &&
          nextTick <= lifeSec + 1e-6
        ) {
          ent.hitsDone += 1;
          this.totalTicks += 1;
          ent.ageSec = ageSec;
          ent.nextTickAgeSec = nextTick;
          callbacks.onTick(ent, ent.hitsDone);
          if (this.active.indexOf(ent) === -1) break;
          if (intervalSec > 1e-6) {
            nextTick += intervalSec;
            f64[1] = nextTick;
          } else {
            break;
          }
        }
      }

      if (ageSec + TIME_EPS >= lifeSec) {
        const curIdx = this.active.indexOf(ent);
        if (curIdx !== -1) {
          this.active.splice(curIdx, 1);
          ent._removed = true;
          ent.ageSec = ageSec;
          this.totalDespawned += 1;
          callbacks.onDespawn(ent, 'expired');
        }
      }
    }
    scratch.length = 0;
  }

  /**
   * Immediately detonates and removes all active summons matching `predicate`,
   * invoking `onDespawn(entity, 'detonated')` in spawn order.
   */
  detonateMatching(
    predicate: (entity: ActiveSummonEntity) => boolean,
    onDespawn: (entity: ActiveSummonEntity, reason: 'detonated') => void,
  ): number {
    if (this.active.length === 0) return 0;
    const detonated: ActiveSummonEntity[] = [];
    let writeIdx = 0;
    for (let i = 0; i < this.active.length; i++) {
      const ent = this.active[i]!;
      if (ent._f64) ent.ageSec = ent._f64[0]!;
      if (predicate(ent)) {
        ent._removed = true;
        detonated.push(ent);
      } else {
        this.active[writeIdx++] = ent;
      }
    }
    this.active.length = writeIdx;
    for (let i = 0; i < detonated.length; i++) {
      this.totalDespawned += 1;
      onDespawn(detonated[i]!, 'detonated');
    }
    return detonated.length;
  }

  getStats(): SummonStatsSummary {
    return {
      totalSpawned: this.totalSpawned,
      totalTicks: this.totalTicks,
      totalDespawned: this.totalDespawned,
      totalReplaced: this.totalReplaced,
      totalIgnored: this.totalIgnored,
      peakActive: this.peakActive,
      activeAtEnd: this.active.length,
    };
  }
}
