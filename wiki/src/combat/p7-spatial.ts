/**
 * P7.2 Independent Research Prototype — 2D/3D Spatial Hitbox Evaluation,
 * Multi-Target Penetration & Trace Protection, Line-of-Sight Occlusion,
 * Knockback Kinematics & AirWall Polygon Wall-Slam.
 *
 * Grounded in ARM64 IDA Pro decompilation of libUnreal_android_1.0.0.so and PC 1.0.0.41 Data:
 * - sub_A30AA80 / sub_A30AE9C: RingTrace keyframe interpolation, +/-10 cm radial band,
 *     cosf((degree >> 1) * 3.1416f / 180.0f) sector check
 * - sub_A303D58 (FieldAttackBlockCheck): line-of-sight occlusion against AirWall/LevelBuilding
 * - sub_A305BE4: multi-hitpoint closest-3D-distance deduplication per actor
 * - sub_A300958: TraceProtectType 0 (Once), 1 (Edge-Trigger Re-Entry), 2 (Per-Target Cooldown)
 * - sub_A356D4C: faction filtering + penetration check against ceil(attr[187] / 10000)
 * - sub_9B7E0AC / sub_9B7B864 / sub_9B7B29C / sub_9B803FC:
 *     Ground Light/Heavy knockback, airborne launch kinematics, BeHit_Impact (state 19),
 *     G_HIT_HitWallAngle (45 deg), WallDamageProtectionInterval (0.5s), HitWallStun (attr 1135)
 * - sub_A2A0810: closed 2D AirWall spline polygon point-in-polygon + segment intersection
 *
 * Pure ESNext TypeScript (erasableSyntaxOnly: true, zero DOM, zero Node builtins).
 */

export interface Vec3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SpatialActor {
  readonly id: string;
  readonly faction: 'player' | 'enemy';
  readonly pos: Vec3;
  readonly capsuleRadiusCm: number;
  readonly capsuleHalfHeightCm: number;
  /** Target super-armor / weight resistance attribute (attr[187], scaled x10000 in engine). */
  readonly penetrationResistRaw?: number;
  readonly weight?: number;
  readonly hitWallStunAttr1135?: number;
}

export interface RingKeyframe {
  readonly progress: number;
  readonly outerRadiusCm: number;
  readonly thicknessCm: number;
  readonly degree: number;
}

export type SpatialShapeDef =
  | {
      readonly kind: 'sphere';
      readonly radiusCm: number;
      readonly offset?: Vec3;
    }
  | {
      readonly kind: 'box';
      readonly halfExtent: Vec3;
      readonly offset?: Vec3;
      readonly yawDeg?: number;
    }
  | {
      readonly kind: 'capsule';
      readonly radiusCm: number;
      readonly halfHeightCm: number;
      readonly offset?: Vec3;
    }
  | {
      readonly kind: 'ring';
      readonly keyframes: readonly RingKeyframe[];
      readonly heightCm: number;
      readonly offset?: Vec3;
    }
  | {
      readonly kind: 'laser';
      readonly rangeCm: number;
      readonly beamRadiusCm: number;
      readonly offset?: Vec3;
    };

export interface WallSegment2D {
  readonly ax: number;
  readonly ay: number;
  readonly bx: number;
  readonly by: number;
  readonly profile: 'AirWall' | 'LevelBuilding' | 'LevelLargeDecoration';
}

export interface FieldAttackSpatialConfig {
  readonly shape: SpatialShapeDef;
  readonly hollowOutShape?: SpatialShapeDef;
  readonly enableBlockCheck?: boolean;
  readonly blockCheckProfiles?: readonly WallSegment2D['profile'][];
  /** TraceProtectType (sub_A300958): 0 = Once, 1 = EdgeReEntry, 2 = PerTargetCooldown */
  readonly traceProtectType: 0 | 1 | 2;
  readonly traceProtectTimeSec?: number;
  /** Per-tick max target hit cap (TickTraceMaxCount). */
  readonly tickTraceMaxCount?: number;
  /** Total hit / penetration cap across entire task window (MaxAttackedCount). */
  readonly maxAttackedCount?: number;
  /** Attacker penetration power compared against ceil(target.attr187 / 10000) per sub_A356D4C. */
  readonly penetrationPower?: number;
  readonly effectTargetType?: 'enemy' | 'ally';
}

export interface SpatialHitCandidate {
  readonly actorId: string;
  readonly distanceCm: number;
  readonly hitPoint: Vec3;
}

// ── 1. RingTrace Keyframe Interpolation (sub_A30AE9C) ─────────────────────────

/**
 * Exact piecewise-linear interpolation of RingTrace (outerRadius, thickness, degree)
 * over normalized attack progress t in [0, 1] (defaults to outer=100, thickness=50 when empty).
 */
export function interpolateRingTraceParams(
  keyframes: readonly RingKeyframe[],
  progressT: number,
): { readonly outerRadiusCm: number; readonly innerRadiusCm: number; readonly thicknessCm: number; readonly degree: number } {
  const n = keyframes.length;
  if (n === 0) {
    return { outerRadiusCm: 100, innerRadiusCm: 50, thicknessCm: 50, degree: 360 };
  }
  const t = Math.max(0, Math.min(1, progressT));
  let outer: number;
  let thickness: number;
  let degree: number;

  if (n === 1 || t <= keyframes[0]!.progress) {
    const k = keyframes[0]!;
    outer = k.outerRadiusCm;
    thickness = k.thicknessCm;
    degree = k.degree;
  } else if (t >= keyframes[n - 1]!.progress) {
    const k = keyframes[n - 1]!;
    outer = k.outerRadiusCm;
    thickness = k.thicknessCm;
    degree = k.degree;
  } else {
    let hi = 1;
    while (hi < n - 1 && keyframes[hi]!.progress <= t) hi += 1;
    const k0 = keyframes[hi - 1]!;
    const k1 = keyframes[hi]!;
    const span = k1.progress - k0.progress;
    const alpha = Math.abs(span) > 1e-8 ? (t - k0.progress) / span : 0;
    outer = k0.outerRadiusCm + alpha * (k1.outerRadiusCm - k0.outerRadiusCm);
    thickness = k0.thicknessCm + alpha * (k1.thicknessCm - k0.thicknessCm);
    degree = k0.degree + alpha * (k1.degree - k0.degree);
  }

  const inner = Math.max(0, Math.min(outer, outer - thickness));
  return { outerRadiusCm: outer, innerRadiusCm: inner, thicknessCm: thickness, degree };
}

// ── 2. Shape Overlap & HollowOut Geometry (sub_A30AA80 + Box/Sphere/Capsule/Laser)

function rotateXY(x: number, y: number, cosY: number, sinY: number): readonly [number, number] {
  return [x * cosY - y * sinY, x * sinY + y * cosY];
}

function getWorldOrigin(casterPos: Vec3, casterYawDeg: number, offset?: Vec3): Vec3 {
  if (!offset) return casterPos;
  const rad = (casterYawDeg * Math.PI) / 180;
  const [ox, oy] = rotateXY(offset.x, offset.y, Math.cos(rad), Math.sin(rad));
  return {
    x: casterPos.x + ox,
    y: casterPos.y + oy,
    z: casterPos.z + offset.z,
  };
}

/**
 * Tests whether a target capsule overlaps a spatial attack shape at normalized progress t in [0, 1].
 */
export function testActorOverlapShape(params: {
  readonly shape: SpatialShapeDef;
  readonly casterPos: Vec3;
  readonly casterYawDeg: number;
  readonly target: SpatialActor;
  readonly progressT: number;
}): { readonly overlaps: boolean; readonly distanceCm: number; readonly hitPoint: Vec3 } {
  const { shape, casterPos, casterYawDeg, target, progressT } = params;
  const origin = getWorldOrigin(casterPos, casterYawDeg, shape.offset);
  const dx = target.pos.x - origin.x;
  const dy = target.pos.y - origin.y;
  const dz = target.pos.z - origin.z;
  const dist3d = Math.hypot(dx, dy, dz);

  switch (shape.kind) {
    case 'sphere': {
      // Nearest point on vertical target capsule segment to sphere center
      const clampedZ = Math.max(
        target.pos.z - target.capsuleHalfHeightCm,
        Math.min(target.pos.z + target.capsuleHalfHeightCm, origin.z),
      );
      const nearestDist = Math.hypot(dx, dy, clampedZ - origin.z);
      const overlaps = nearestDist <= shape.radiusCm + target.capsuleRadiusCm + 1e-5;
      return {
        overlaps,
        distanceCm: Math.max(0, nearestDist - target.capsuleRadiusCm),
        hitPoint: { x: target.pos.x, y: target.pos.y, z: clampedZ },
      };
    }

    case 'box': {
      const totalYaw = ((casterYawDeg + (shape.yawDeg ?? 0)) * Math.PI) / 180;
      const cosY = Math.cos(-totalYaw);
      const sinY = Math.sin(-totalYaw);
      const [lx, ly] = rotateXY(dx, dy, cosY, sinY);
      const clampedX = Math.max(-shape.halfExtent.x, Math.min(shape.halfExtent.x, lx));
      const clampedY = Math.max(-shape.halfExtent.y, Math.min(shape.halfExtent.y, ly));
      const clampedZ = Math.max(-shape.halfExtent.z, Math.min(shape.halfExtent.z, dz));
      const dXY = Math.hypot(lx - clampedX, ly - clampedY);
      const dZ = Math.max(0, Math.abs(dz - clampedZ) - target.capsuleHalfHeightCm);
      const overlaps = dXY <= target.capsuleRadiusCm + 1e-5 && dZ <= 1e-5;
      return { overlaps, distanceCm: dist3d, hitPoint: target.pos };
    }

    case 'capsule': {
      const dXY = Math.hypot(dx, dy);
      const maxZGap = shape.halfHeightCm + target.capsuleHalfHeightCm;
      const dZ = Math.max(0, Math.abs(dz) - maxZGap);
      const overlaps = Math.hypot(Math.max(0, dXY - (shape.radiusCm + target.capsuleRadiusCm)), dZ) <= 1e-5;
      return { overlaps, distanceCm: dXY, hitPoint: target.pos };
    }

    case 'ring': {
      // Exact sub_A30AA80 math: +/-10 cm radial band + exact 3.1416f half-angle cosine!
      const ring = interpolateRingTraceParams(shape.keyframes, progressT);
      if (ring.outerRadiusCm < 1e-8) {
        return { overlaps: false, distanceCm: dist3d, hitPoint: target.pos };
      }
      if (Math.abs(dz) > shape.heightCm * 0.5 + target.capsuleHalfHeightCm + 1e-5) {
        return { overlaps: false, distanceCm: dist3d, hitPoint: target.pos };
      }
      const rXY = Math.hypot(dx, dy);
      if (rXY > ring.outerRadiusCm + 10.0 + target.capsuleRadiusCm) {
        return { overlaps: false, distanceCm: rXY, hitPoint: target.pos };
      }
      const isAnnulus = Math.abs(ring.innerRadiusCm - ring.outerRadiusCm) > 1e-8;
      if (isAnnulus && rXY + target.capsuleRadiusCm < ring.innerRadiusCm - 10.0) {
        return { overlaps: false, distanceCm: rXY, hitPoint: target.pos };
      }
      // Sector check when degree in [2, 719] (exact sub_A30AA80 `(uint)(v13 - 2) <= 0x2CD`)
      const degInt = Math.trunc(ring.degree);
      if (degInt >= 2 && degInt <= 719 && dist3d > 1e-5) {
        const halfDeg = degInt >> 1;
        const cosHalf = Math.fround(Math.cos(Math.fround((halfDeg * 3.1416) / 180.0)));
        const yawRad = (casterYawDeg * Math.PI) / 180;
        const fx = Math.cos(yawRad);
        const fy = Math.sin(yawRad);
        const dot = (dx * fx + dy * fy) / dist3d;
        if (dot < cosHalf - 1e-6) {
          return { overlaps: false, distanceCm: rXY, hitPoint: target.pos };
        }
      }
      return { overlaps: true, distanceCm: rXY, hitPoint: target.pos };
    }

    case 'laser': {
      const yawRad = (casterYawDeg * Math.PI) / 180;
      const fx = Math.cos(yawRad);
      const fy = Math.sin(yawRad);
      const proj = dx * fx + dy * fy;
      if (proj < -target.capsuleRadiusCm || proj > shape.rangeCm + target.capsuleRadiusCm) {
        return { overlaps: false, distanceCm: dist3d, hitPoint: target.pos };
      }
      const clampedProj = Math.max(0, Math.min(shape.rangeCm, proj));
      const px = origin.x + fx * clampedProj;
      const py = origin.y + fy * clampedProj;
      const perpDist = Math.hypot(target.pos.x - px, target.pos.y - py);
      const overlaps =
        perpDist <= shape.beamRadiusCm + target.capsuleRadiusCm + 1e-5 &&
        Math.abs(dz) <= shape.beamRadiusCm + target.capsuleHalfHeightCm + 1e-5;
      return {
        overlaps,
        distanceCm: clampedProj,
        hitPoint: { x: px, y: py, z: origin.z },
      };
    }
  }
}

// ── 3. 2D Line Segment Intersection & AirWall BlockCheck (sub_A303D58) ────────

export function segmentsIntersect2D(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): { readonly hit: boolean; readonly t: number; readonly x: number; readonly y: number } {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) <= 1e-8) {
    return { hit: false, t: 1, x: bx, y: by };
  }
  const qpx = cx - ax;
  const qpy = cy - ay;
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { hit: true, t, x: ax + t * rx, y: ay + t * ry };
  }
  return { hit: false, t: 1, x: bx, y: by };
}

/**
 * Mirrors sub_A303D58 (FieldAttackBlockCheck):
 * Returns true if any matching wall segment blocks the line from origin to hitPoint.
 */
export function isBlockedByWalls(
  origin: Vec3,
  hitPoint: Vec3,
  walls: readonly WallSegment2D[],
  profiles?: readonly WallSegment2D['profile'][],
): boolean {
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i]!;
    if (profiles && profiles.length > 0 && !profiles.includes(w.profile)) continue;
    const isect = segmentsIntersect2D(
      origin.x,
      origin.y,
      hitPoint.x,
      hitPoint.y,
      w.ax,
      w.ay,
      w.bx,
      w.by,
    );
    if (isect.hit) return true;
  }
  return false;
}

// ── 4. Multi-Target Penetration & Trace Protection Tracker (sub_A300958) ──────

/**
 * Faithful stateful tracker for a single FieldAttack task window:
 * - TraceProtectType 0 (Once), 1 (EdgeReEntry), 2 (Per-Target Cooldown)
 * - HollowOutShape cutout
 * - FieldAttackBlockCheck wall occlusion
 * - Closest-first sorting + TickTraceMaxCount + MaxAttackedCount (penetration limit)
 * - Faction & attr[187] penetration resistance check (sub_A356D4C)
 */
export class SpatialAttackTracker {
  private readonly cfg: FieldAttackSpatialConfig;
  private readonly hitOnceActors = new Set<string>();
  private prevFrameActors = new Set<string>();
  private readonly lastHitTimeSec = new Map<string, number>();
  private totalHitsDelivered: number = 0;

  constructor(cfg: FieldAttackSpatialConfig) {
    this.cfg = cfg;
  }

  getTotalHitsDelivered(): number {
    return this.totalHitsDelivered;
  }

  tick(params: {
    readonly worldSec: number;
    readonly progressT: number;
    readonly caster: SpatialActor;
    readonly casterYawDeg: number;
    readonly actors: readonly SpatialActor[];
    readonly walls?: readonly WallSegment2D[];
  }): readonly SpatialHitCandidate[] {
    const { worldSec, progressT, caster, casterYawDeg, actors, walls } = params;
    const maxTotal = this.cfg.maxAttackedCount ?? Number.POSITIVE_INFINITY;
    if (this.totalHitsDelivered >= maxTotal) {
      if (this.cfg.traceProtectType === 1) this.prevFrameActors = new Set();
      return [];
    }

    const origin = getWorldOrigin(caster.pos, casterYawDeg, this.cfg.shape.offset);
    const wantAlly = this.cfg.effectTargetType === 'ally';

    // 1. Broad + narrow overlap + hollow-out + LOS occlusion + faction + penetration resistance
    const overlapping: SpatialHitCandidate[] = [];
    for (let i = 0; i < actors.length; i++) {
      const target = actors[i]!;
      if (target.id === caster.id) continue;
      if (wantAlly ? target.faction !== caster.faction : target.faction === caster.faction) continue;

      if (this.cfg.penetrationPower !== undefined && target.penetrationResistRaw !== undefined) {
        // sub_A356D4C: ceil(attr187 / 10000)
        const resistCeil = Math.ceil(target.penetrationResistRaw / 10_000);
        if (this.cfg.penetrationPower <= resistCeil) continue;
      }

      const ov = testActorOverlapShape({
        shape: this.cfg.shape,
        casterPos: caster.pos,
        casterYawDeg,
        target,
        progressT,
      });
      if (!ov.overlaps) continue;

      if (this.cfg.hollowOutShape) {
        const inHole = testActorOverlapShape({
          shape: this.cfg.hollowOutShape,
          casterPos: caster.pos,
          casterYawDeg,
          target,
          progressT,
        });
        if (inHole.overlaps) continue;
      }

      if (this.cfg.enableBlockCheck && walls && walls.length > 0) {
        if (isBlockedByWalls(origin, ov.hitPoint, walls, this.cfg.blockCheckProfiles)) {
          continue;
        }
      }

      overlapping.push({
        actorId: target.id,
        distanceCm: ov.distanceCm,
        hitPoint: ov.hitPoint,
      });
    }

    // Closest-first ordering (mirrors sub_A305BE4)
    overlapping.sort((a, b) => a.distanceCm - b.distanceCm || a.actorId.localeCompare(b.actorId));

    // 2. Apply TraceProtectType (sub_A300958) + TickTraceMaxCount + MaxAttackedCount
    const tickCap =
      this.cfg.tickTraceMaxCount !== undefined && this.cfg.tickTraceMaxCount >= 0
        ? this.cfg.tickTraceMaxCount
        : Number.POSITIVE_INFINITY;
    const accepted: SpatialHitCandidate[] = [];
    const nextPrev = new Set<string>();

    for (let i = 0; i < overlapping.length; i++) {
      const cand = overlapping[i]!;
      nextPrev.add(cand.actorId);

      if (accepted.length >= tickCap || this.totalHitsDelivered >= maxTotal) {
        continue;
      }

      if (this.cfg.traceProtectType === 0) {
        if (this.hitOnceActors.has(cand.actorId)) continue;
        this.hitOnceActors.add(cand.actorId);
        accepted.push(cand);
        this.totalHitsDelivered += 1;
      } else if (this.cfg.traceProtectType === 1) {
        // Edge-trigger: fires ONLY if NOT overlapping on previous tick
        if (this.prevFrameActors.has(cand.actorId)) continue;
        accepted.push(cand);
        this.totalHitsDelivered += 1;
      } else {
        // TraceProtectType === 2: per-target cooldown (TraceProtectTime)
        const protectSec = this.cfg.traceProtectTimeSec ?? 0;
        const last = this.lastHitTimeSec.get(cand.actorId);
        if (protectSec > 1e-8 && last !== undefined && worldSec - last < protectSec - 1e-7) {
          continue;
        }
        this.lastHitTimeSec.set(cand.actorId, worldSec);
        accepted.push(cand);
        this.totalHitsDelivered += 1;
      }
    }

    if (this.cfg.traceProtectType === 1) {
      this.prevFrameActors = nextPrev;
    }

    return accepted;
  }
}

// ── 5. Knockback Kinematics & AirWall Polygon Wall-Slam (sub_9B7E0AC / sub_9B7B29C)

export interface KnockbackCommonSetting {
  readonly groundHitBackLightRate1: number;
  readonly groundHitBackLightRate2: number;
  readonly guaranteedParametersLight: number;
  readonly groundHitBackHeavyRate1: number;
  readonly groundHitBackHeavyRate2: number;
  readonly guaranteedParametersHeavy: number;
  readonly hitWallAngleDeg: number;
  readonly wallDamageProtectionIntervalSec: number;
}

/** Exact PC 1.0.0.41 DT_AttackCommonSetting.json Row 0 constants. */
export const DEFAULT_ATTACK_COMMON_SETTING: KnockbackCommonSetting = {
  groundHitBackLightRate1: 1.0,
  groundHitBackLightRate2: 0.15,
  guaranteedParametersLight: 15.0,
  groundHitBackHeavyRate1: 2.0,
  groundHitBackHeavyRate2: 0.6,
  guaranteedParametersHeavy: 260.0,
  hitWallAngleDeg: 45.0,
  wallDamageProtectionIntervalSec: 0.5,
};

/**
 * Exact Ground Light/Heavy knockback distance formula (sub_9B7E0AC):
 * - Light: max(0, GuaranteedLight + LightRate1 * |hitBack| - LightRate2 * weight)
 * - Heavy: max(0, GuaranteedHeavy + HeavyRate1 * |hitBack| - HeavyRate2 * weight)
 */
export function computeGroundKnockbackDistanceCm(
  hitCategory: 'light' | 'heavy',
  hitBackForce: number,
  targetWeight: number,
  cfg: KnockbackCommonSetting = DEFAULT_ATTACK_COMMON_SETTING,
): number {
  const f = Math.abs(hitBackForce);
  if (hitCategory === 'light') {
    return Math.max(
      0,
      cfg.guaranteedParametersLight +
        cfg.groundHitBackLightRate1 * f -
        cfg.groundHitBackLightRate2 * targetWeight,
    );
  }
  return Math.max(
    0,
    cfg.guaranteedParametersHeavy +
      cfg.groundHitBackHeavyRate1 * f -
      cfg.groundHitBackHeavyRate2 * targetWeight,
  );
}

/**
 * Mirrors sub_A2A0810 even-odd ray-casting point-in-polygon check for closed AirWall arenas.
 */
export function isPointInPolygon2D(
  px: number,
  py: number,
  polygon: readonly (readonly [number, number])[],
): boolean {
  const n = polygon.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0; i < n; i++) {
    const [x1, y1] = polygon[i]!;
    const [x2, y2] = polygon[(i + 1) % n]!;
    const crosses = (y1 > py) !== (y2 > py);
    if (crosses) {
      const xIsect = x1 + ((py - y1) * (x2 - x1)) / (y2 - y1);
      if (px < xIsect) inside = !inside;
    }
  }
  return inside;
}

export interface WallSlamResult {
  readonly startPos: readonly [number, number];
  readonly endPos: readonly [number, number];
  readonly requestedDistanceCm: number;
  readonly actualTravelCm: number;
  readonly collidedWall: boolean;
  readonly wallImpactAngleDeg: number | null;
  /** True iff wall hit passes G_HIT_HitWallAngle <= 45 deg and 0.5s protection cooldown (sub_9B7B29C -> state 19). */
  readonly triggeredBeHitImpactState19: boolean;
  readonly blockedByProtectionCooldown: boolean;
  /** Empirical 1.0.0.41 finding: HitWallStun (1135) is 0 on all monsters and no HP wall-damage row exists. */
  readonly extraWallHpDamage: number;
  readonly extraWallStun: number;
}

/**
 * Simulates a 2D knockback trajectory inside a closed AirWall polygon arena,
 * clamping target displacement at the wall and checking the BeHit_Impact (state 19) trigger.
 */
export function simulateKnockbackAndWallSlam(params: {
  readonly startPos: readonly [number, number];
  readonly knockbackDirXY: readonly [number, number];
  readonly distanceCm: number;
  readonly targetCapsuleRadiusCm: number;
  readonly arenaPolygon: readonly (readonly [number, number])[];
  readonly worldSec: number;
  readonly lastWallImpactWorldSec?: number;
  readonly hitWallStunAttr1135?: number;
  readonly setting?: KnockbackCommonSetting;
}): WallSlamResult {
  const cfg = params.setting ?? DEFAULT_ATTACK_COMMON_SETTING;
  const len = Math.hypot(params.knockbackDirXY[0], params.knockbackDirXY[1]) || 1;
  const ux = params.knockbackDirXY[0] / len;
  const uy = params.knockbackDirXY[1] / len;
  const reqDist = Math.max(0, params.distanceCm);
  const rawEndX = params.startPos[0] + ux * reqDist;
  const rawEndY = params.startPos[1] + uy * reqDist;

  const poly = params.arenaPolygon;
  let bestT = 2;
  let hitNormalX = 0;
  let hitNormalY = 0;

  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i]!;
    const [bx, by] = poly[(i + 1) % poly.length]!;
    const isect = segmentsIntersect2D(
      params.startPos[0],
      params.startPos[1],
      rawEndX,
      rawEndY,
      ax,
      ay,
      bx,
      by,
    );
    if (isect.hit && isect.t < bestT) {
      bestT = isect.t;
      const ex = bx - ax;
      const ey = by - ay;
      const eLen = Math.hypot(ex, ey) || 1;
      // Pick the unit normal pointing AGAINST knockback direction (dot(n, u) < 0)
      let nx = -ey / eLen;
      let ny = ex / eLen;
      if (nx * ux + ny * uy > 0) {
        nx = -nx;
        ny = -ny;
      }
      hitNormalX = nx;
      hitNormalY = ny;
    }
  }

  if (bestT > 1) {
    return {
      startPos: params.startPos,
      endPos: [rawEndX, rawEndY],
      requestedDistanceCm: reqDist,
      actualTravelCm: reqDist,
      collidedWall: false,
      wallImpactAngleDeg: null,
      triggeredBeHitImpactState19: false,
      blockedByProtectionCooldown: false,
      extraWallHpDamage: 0,
      extraWallStun: 0,
    };
  }

  const clampedTravel = Math.max(0, reqDist * bestT - params.targetCapsuleRadiusCm);
  const endPos: readonly [number, number] = [
    params.startPos[0] + ux * clampedTravel,
    params.startPos[1] + uy * clampedTravel,
  ];
  // Angle between incoming knockback velocity and inward wall normal (0 deg = head-on, 90 deg = grazing)
  const cosIncidence = Math.max(-1, Math.min(1, -(ux * hitNormalX + uy * hitNormalY)));
  const wallImpactAngleDeg = Math.acos(cosIncidence) * (180 / Math.PI);
  const blockedByProtectionCooldown =
    params.lastWallImpactWorldSec !== undefined &&
    params.worldSec - params.lastWallImpactWorldSec < cfg.wallDamageProtectionIntervalSec - 1e-7;

  const triggeredBeHitImpactState19 =
    wallImpactAngleDeg <= cfg.hitWallAngleDeg + 1e-6 && !blockedByProtectionCooldown;

  return {
    startPos: params.startPos,
    endPos,
    requestedDistanceCm: reqDist,
    actualTravelCm: clampedTravel,
    collidedWall: true,
    wallImpactAngleDeg,
    triggeredBeHitImpactState19,
    blockedByProtectionCooldown,
    extraWallHpDamage: 0,
    extraWallStun: triggeredBeHitImpactState19 ? Math.max(0, params.hitWallStunAttr1135 ?? 0) : 0,
  };
}
