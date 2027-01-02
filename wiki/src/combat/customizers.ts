/**
 * Layer 5 character customizer plugin architecture & 4-tier fidelity registry (P0–P4).
 *
 * Isolates character-specific C++ / Blueprint combat logic from the generic skill/affix core:
 * - munin_1001: Special Strafe 10014002 rapid-fire cadence (0.06s preview, 0.15s interval, 6 shots)
 * - gratia_1502: SPAmmoDepotHandler_Gratia_Shield (sub_9C6E09C / sub_9C6E47C / sub_9C6E744 /
 *   sub_9C6E7F8 / sub_9C6EB00 / sub_9C6EB34 / sub_9C6EB68 / sub_9C6EC38 / sub_9C6ED3C) +
 *   GreatSword depots (999 SelfSkill energy, 100 Block counter gauge)
 */

export const FIDELITY_TIER = {
  DataOnlyVerified: 'data_only_verified',
  CustomizerImplemented: 'customizer_implemented',
  CustomizerStubbed: 'customizer_stubbed',
  UnsupportedBpVm: 'unsupported_bp_vm',
} as const;

export type FidelityTier = (typeof FIDELITY_TIER)[keyof typeof FIDELITY_TIER];

function applyDepotDelta(
  cur: number,
  maxVal: number,
  op: string,
  value: number,
  isEnergy: boolean,
): number {
  const amt = isEnergy ? value : value * maxVal;
  if (op === 'Consume' || op === 'ConsumeContinuous') return Math.max(0, cur - amt);
  if (op === 'Regain' || op === 'RegainContinuous') return Math.min(maxVal, cur + amt);
  if (op === 'Set') return Math.max(0, Math.min(maxVal, amt));
  if (op === 'Reset') return 0;
  return cur;
}

const optNum = (p: Readonly<Record<string, unknown>> | undefined, k: string, fb: number): number =>
  typeof p?.[k] === 'number' ? (p[k] as number) : fb;
const optStr = (p: Readonly<Record<string, unknown>> | undefined, k: string, fb: string): string =>
  typeof p?.[k] === 'string' ? (p[k] as string) : fb;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export interface CustomizerHookContext {
  readonly frameCounter: number;
  readonly worldSec: number;
  readonly subStepDt: number;
  /** Internal Float64 lane [worldSec, subStepDt] for zero-boxing fast reads. */
  readonly _f64?: Float64Array;
  /** Internal fast flag: true iff active cast state has StopRecovery depotOps. */
  readonly _hasStopRecovery?: boolean;
  readonly actorId: string;
  readonly activeSkillId: string | null;
  readonly activeStateId: string | null;
  readonly castId: number | null;
  readonly trigger?: string;
  readonly inputReleased?: boolean;
  readonly isFront?: boolean;
  readonly targetId?: string;
  readonly emitCustomizerAttack?: (attackId: number, label: string, targetIdOverride?: string) => void;
  readonly emitDepotEvent?: (depotId: number, kind: 'count' | 'energy', newValue: number) => void;
  readonly emitDepotEventFromF64?: (depotId: number, isEnergy: boolean, buf: Float64Array, index: number) => void;
  readonly emitCustomizerEffect?: (effectId: number, label: string) => void;
  readonly spawnSummon?: (summonId: string, damageIdOverride?: number) => void;
  readonly applyBuff?: (buffId: number, stacks?: number, overrideDurationMs?: number) => void;
  readonly applyBuffToTarget?: (
    targetId: string,
    buffId: number,
    stacks?: number,
    overrideDurationMs?: number,
  ) => void;
  readonly emitTriggerAffix?: (triggerId: number) => void;
  readonly forceSwitchNextAlly?: () => void;
  readonly hasAffix?: (affixId: string) => boolean;
  readonly isDepotStopRecovery?: (depotId: number) => boolean;
  readonly drainSelfHpPercent?: (percent: number, minHp?: number) => number;
  readonly addBlackboardValue?: (key: string, delta: number) => number;
  readonly hasActorTag?: (tagId: number) => boolean;
  readonly addActorTag?: (tagId: number) => void;
  readonly removeActorTag?: (tagId: number) => void;
  readonly getWatchedProperty?: (propName: string, fallback: number) => number;
  readonly requestStateTransition?: (targetState: string) => boolean;
  readonly detonateSummons?: (summonId: string, minAgeSec?: number) => number;
  readonly getTeamStamina?: () => { readonly current: number; readonly max: number };
  readonly modifyTeamStamina?: (delta: number) => number;
  readonly isTaskLayerEnabled?: (layerId: number) => boolean;
  readonly isInTransformation?: () => boolean;
  readonly setTransformationState?: (active: boolean) => void;
  readonly modifyDepot?: (
    depotId: number,
    op: 'Consume' | 'Regain' | 'Set' | 'Reset',
    value: number,
    isEnergy?: boolean,
  ) => number;
}

export interface IncomingEnemyHitInfo {
  readonly warningType: string | null;
  readonly incomingDamage: number;
  readonly activeSkillId: string | null;
}

export interface BlockedIncomingDamageResult {
  readonly blocked: boolean;
  readonly mitigatedDamage: number;
  readonly depotCost: number;
  readonly remainingDepot: number;
  readonly shieldBroken: boolean;
}

export interface ICharacterCustomizer {
  readonly characterId: string;
  readonly pluginId: string;
  readonly fidelity: FidelityTier;
  readonly omittedNotes: readonly string[];
  reset?(): void;
  initFromActor?(maxHp: number): void;
  onMaxHpChanged?(newMaxHp: number): void;
  onSkillCastStart?(ctx: CustomizerHookContext, skillId: string): void;
  onSkillStateEnter?(ctx: CustomizerHookContext, stateId: string): void;
  onSkillCastExit?(ctx: CustomizerHookContext, skillId: string): void;
  /** Optional fast guard to avoid allocating substep context when inactive. */
  needsSubStepTick?(activeSkillId: string): boolean;
  /**
   * Optional exact wake delta (seconds from current substep) for lossless substep skipping.
   * Return `< 0` when no future substep event can occur in `(activeSkillId, activeStateId)`,
   * `0` when every substep must execute, or `> 0` for the exact remaining time until next event.
   */
  getNextSubStepWakeDeltaSec?(activeSkillId: string, activeStateId: string): number;
  onSubStepTick?(ctx: CustomizerHookContext): void;
  /** Optional fast guard to skip per-frame context setup & onFrameTick when idle. */
  hasFrameTickWork?(teamStaminaFull?: boolean): boolean;
  /** True when onFrameTick/onFrameTickFast is a pure no-op whenever actorDt <= 0. */
  readonly frameTickRequiresPositiveDt?: boolean;
  /** Optional zero-Float64-arg per-frame tick reading actorDt from ctx._f64[1]. */
  onFrameTickFast?(ctx: CustomizerHookContext): void;
  /** Optional per-frame tick (runs even while idle, e.g., Gratia shield depot recovery). */
  onFrameTick?(ctx: CustomizerHookContext, actorDt: number): void;
  /** Optional hook run once before getSnapshot() (only when collectTrace=true) to sync watched properties. */
  syncBeforeSnapshot?(ctx: CustomizerHookContext): void;
  onAttackHit?(ctx: CustomizerHookContext, attackId: number): void;
  onDepotChanged?(ctx: CustomizerHookContext, depotId: number, delta: number): void;
  onDepotOperation?(
    depotId: number,
    op: string,
    value: number,
    isEnergy: boolean,
  ): number | undefined;
  onBlockedIncomingDamage?(incomingDamage: number): BlockedIncomingDamageResult;
  onIncomingEnemyHit?(ctx: CustomizerHookContext, info: IncomingEnemyHitInfo): void;
  onClashParry?(ctx: CustomizerHookContext): void;
  onCommandInput?(ctx: CustomizerHookContext, key: string, trigger: string): void;
  /** Optional explicit authorization allowing a specific skillId to start while off-field. */
  canStartSkillOffField?(skillId: string): boolean;
  isShieldAttackReady?(): boolean;
  /** Optional TaskEnableID override (return boolean to override Affix VM default, undefined to fall back). */
  isTaskLayerEnabled?(layerId: number, explicitAffixVal?: boolean): boolean | undefined;
  /** Optional hook fired whenever any party member lands an attack hit (e.g. elemental detonation of resident traps). */
  onAnyActorAttackHit?(
    ctx: CustomizerHookContext,
    attackerId: string,
    attackId: number,
    element: string,
  ): void;
  /** Optional hook fired whenever another party member starts a skill cast (e.g. off-field assist). */
  onAllySkillCastStart?(
    ctx: CustomizerHookContext,
    allyId: string,
    skillId: string,
    skillType: string,
  ): void;
  onDamagePreCalc?(
    ctx: CustomizerHookContext,
    attackId: number,
    hitOverride?: {
      readonly attackerBpDelta: Record<string, number>;
      readonly targetBpDelta: Record<string, number>;
      readonly attackerFlatDelta: Record<string, number>;
      readonly targetFlatDelta: Record<string, number>;
    },
  ): void;
  getSnapshot?(): Readonly<Record<string, unknown>>;
}

export interface CharacterFidelityMeta {
  readonly characterId: string;
  readonly fidelity: FidelityTier;
  readonly customizerClass: string;
  readonly whitelisted: boolean;
  readonly milestone: string;
  readonly customizerPlugin: string | null;
  readonly omittedNotes: readonly string[];
}

export interface Munin1001Params {
  readonly specialStrafeSkillId: string;
  readonly previewIntervalSec: number;
  readonly fireIntervalSec: number;
  readonly maxFireCount: number;
  readonly specialStrafeAttackId: number;
}

const DEFAULT_MUNIN_PARAMS: Munin1001Params = {
  specialStrafeSkillId: '10014002',
  previewIntervalSec: 0.06,
  fireIntervalSec: 0.15,
  maxFireCount: 6,
  specialStrafeAttackId: 1620,
};

/**
 * Layer 5 plugin for Munin (1001):
 * Models Special Strafe rapid-fire cadence (previewIntervalSec=0.06s, fireIntervalSec=0.15s,
 * up to maxFireCount=6 shots) when executing skill 10014002 (munin_chargeshoot).
 */
export function createMunin1001Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const params: Munin1001Params = {
    specialStrafeSkillId:
      typeof rawParams?.specialStrafeSkillId === 'string'
        ? rawParams.specialStrafeSkillId
        : DEFAULT_MUNIN_PARAMS.specialStrafeSkillId,
    previewIntervalSec:
      typeof rawParams?.previewIntervalSec === 'number'
        ? rawParams.previewIntervalSec
        : DEFAULT_MUNIN_PARAMS.previewIntervalSec,
    fireIntervalSec:
      typeof rawParams?.fireIntervalSec === 'number'
        ? rawParams.fireIntervalSec
        : DEFAULT_MUNIN_PARAMS.fireIntervalSec,
    maxFireCount:
      typeof rawParams?.maxFireCount === 'number'
        ? rawParams.maxFireCount
        : DEFAULT_MUNIN_PARAMS.maxFireCount,
    specialStrafeAttackId: DEFAULT_MUNIN_PARAMS.specialStrafeAttackId,
  };

  let strafeActive = false;
  let strafeElapsedSec = 0;
  let shotsFired = 0;
  let nextFireAtSec = params.previewIntervalSec;

  const resetState = (): void => {
    strafeActive = false;
    strafeElapsedSec = 0;
    shotsFired = 0;
    nextFireAtSec = params.previewIntervalSec;
  };

  return {
    characterId: '1001',
    pluginId: 'munin_1001',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === params.specialStrafeSkillId) {
        strafeActive = true;
        strafeElapsedSec = 0;
        shotsFired = 0;
        nextFireAtSec = params.previewIntervalSec;
      } else if (strafeActive) {
        resetState();
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (skillId === params.specialStrafeSkillId) {
        resetState();
      }
    },
    needsSubStepTick(activeSkillId) {
      return strafeActive && activeSkillId === params.specialStrafeSkillId;
    },
    onSubStepTick(ctx) {
      if (!strafeActive || ctx.activeSkillId !== params.specialStrafeSkillId) return;
      strafeElapsedSec += ctx.subStepDt;
      while (shotsFired < params.maxFireCount && strafeElapsedSec >= nextFireAtSec - 1e-6) {
        shotsFired += 1;
        ctx.emitCustomizerAttack?.(
          params.specialStrafeAttackId,
          `munin_special_strafe_shot_${shotsFired}`,
        );
        nextFireAtSec += params.fireIntervalSec;
      }
    },
    getSnapshot() {
      return {
        plugin: 'munin_1001',
        strafeActive,
        shotsFired,
      };
    },
  };
}

export interface Gratia1502Params {
  readonly shieldDepotId: number;
  readonly maxHpToShieldDepotRatio: number;
  readonly wrapCheckValue: number;
  readonly consumeTimeSec: number;
  readonly consumeCountPerTick: number;
  readonly consumeCountPerAttack: number;
  readonly recoveryTimeSec: number;
  readonly recoveryCountPerShot: number;
  readonly shieldCostPerDamagePoint: number;
  readonly damageConvertRatio: number;
  readonly blockSkillIds: readonly string[];
  readonly shieldAttackSkillId: string;
  readonly selfSkillDepotId: number;
  readonly selfSkillDepotMax: number;
  readonly selfSkillAutoRecoverPerSec: number;
  readonly blockCounterDepotId: number;
  readonly blockCounterDepotMax: number;
}

const DEFAULT_GRATIA_PARAMS: Gratia1502Params = {
  shieldDepotId: 202,
  maxHpToShieldDepotRatio: 0.25,
  wrapCheckValue: 1870,
  consumeTimeSec: 0.033,
  consumeCountPerTick: 20,
  consumeCountPerAttack: 1875,
  recoveryTimeSec: 0.033,
  recoveryCountPerShot: 8,
  shieldCostPerDamagePoint: 0.1,
  damageConvertRatio: 0.5,
  blockSkillIds: ['15024001', '15024203'],
  shieldAttackSkillId: '15024002',
  selfSkillDepotId: 999,
  selfSkillDepotMax: 100,
  selfSkillAutoRecoverPerSec: 5,
  blockCounterDepotId: 100,
  blockCounterDepotMax: 100,
};

const TIMER_EPS = 1e-8;

export interface GratiaShieldDepotSnapshot {
  readonly plugin: 'gratia_1502';
  readonly shieldDepotId: number;
  readonly shieldDepotMax: number;
  readonly shieldDepotCurrent: number;
  readonly shieldAttackReady: boolean;
  readonly isBlocking: boolean;
  readonly shieldBrokenCount: number;
  readonly selfSkillEnergy: number;
  readonly blockCounterEnergy: number;
}

/**
 * Layer 5 plugin for Gratia (1502) — verified against SPAmmoDepotHandler_Gratia_Shield:
 * - Init (sub_9C6E09C): max = trunc(MAXHpToShieldDepotRatio * trunc(MAXHP)), starts full.
 * - MAXHP delta listener (sub_9C6E47C): newMax = trunc(ratio * newMaxHp), current += (newMax - oldMax).
 * - Tick (sub_9C6E7F8): while consuming (blocking), deducts 20 every 0.033s; otherwise while recovering,
 *   adds 8 every 0.033s up to max and stops recovery once full.
 * - Blocked hit (sub_9C6E744): current = trunc(current - 0.1 * damage); if < 0 clamps to 0 & flags break.
 * - Shield attack readiness (sub_9C6EB68): max < 1 || current >= WrapCheckValue (1870).
 * - Shield attack consumption (sub_9C6EC38): current = max(0, current - 1875).
 * - GreatSword Depots: 999 (SelfSkill energy, 0..100, +5/s auto-recover) & 100 (Block counter gauge, 0..100).
 */
export function createGratia1502Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const params: Gratia1502Params = {
    shieldDepotId: Math.trunc(numOpt('shieldDepotId', DEFAULT_GRATIA_PARAMS.shieldDepotId)),
    maxHpToShieldDepotRatio: numOpt(
      'maxHpToShieldDepotRatio',
      DEFAULT_GRATIA_PARAMS.maxHpToShieldDepotRatio,
    ),
    wrapCheckValue: Math.trunc(numOpt('wrapCheckValue', DEFAULT_GRATIA_PARAMS.wrapCheckValue)),
    consumeTimeSec: numOpt('consumeTimeSec', DEFAULT_GRATIA_PARAMS.consumeTimeSec),
    consumeCountPerTick: Math.trunc(
      numOpt('consumeCountPerTick', DEFAULT_GRATIA_PARAMS.consumeCountPerTick),
    ),
    consumeCountPerAttack: Math.trunc(
      numOpt('consumeCountPerAttack', DEFAULT_GRATIA_PARAMS.consumeCountPerAttack),
    ),
    recoveryTimeSec: numOpt('recoveryTimeSec', DEFAULT_GRATIA_PARAMS.recoveryTimeSec),
    recoveryCountPerShot: Math.trunc(
      numOpt('recoveryCountPerShot', DEFAULT_GRATIA_PARAMS.recoveryCountPerShot),
    ),
    shieldCostPerDamagePoint: numOpt(
      'shieldCostPerDamagePoint',
      DEFAULT_GRATIA_PARAMS.shieldCostPerDamagePoint,
    ),
    damageConvertRatio: numOpt('damageConvertRatio', DEFAULT_GRATIA_PARAMS.damageConvertRatio),
    blockSkillIds: Array.isArray(rawParams?.blockSkillIds)
      ? (rawParams.blockSkillIds as string[])
      : DEFAULT_GRATIA_PARAMS.blockSkillIds,
    shieldAttackSkillId: strOpt('shieldAttackSkillId', DEFAULT_GRATIA_PARAMS.shieldAttackSkillId),
    selfSkillDepotId: Math.trunc(
      numOpt('selfSkillDepotId', DEFAULT_GRATIA_PARAMS.selfSkillDepotId),
    ),
    selfSkillDepotMax: numOpt('selfSkillDepotMax', DEFAULT_GRATIA_PARAMS.selfSkillDepotMax),
    selfSkillAutoRecoverPerSec: numOpt(
      'selfSkillAutoRecoverPerSec',
      DEFAULT_GRATIA_PARAMS.selfSkillAutoRecoverPerSec,
    ),
    blockCounterDepotId: Math.trunc(
      numOpt('blockCounterDepotId', DEFAULT_GRATIA_PARAMS.blockCounterDepotId),
    ),
    blockCounterDepotMax: numOpt(
      'blockCounterDepotMax',
      DEFAULT_GRATIA_PARAMS.blockCounterDepotMax,
    ),
  };

  const blockSkillSet = new Set(params.blockSkillIds);

  let shieldDepotMax = 0;
  let shieldDepotCurrent = 0;
  let consumeTimerSec = -1.0;
  let recoveryTimerSec = -1.0;
  let isBlocking = false;
  let shieldBrokenCount = 0;
  let selfSkillEnergy = params.selfSkillDepotMax;
  let blockCounterEnergy = 0;

  const resetState = (): void => {
    shieldDepotMax = 0;
    shieldDepotCurrent = 0;
    consumeTimerSec = -1.0;
    recoveryTimerSec = -1.0;
    isBlocking = false;
    shieldBrokenCount = 0;
    selfSkillEnergy = params.selfSkillDepotMax;
    blockCounterEnergy = 0;
  };

  const startRecovery = (): void => {
    // sub_9C6EB00
    if (recoveryTimerSec < TIMER_EPS && shieldDepotCurrent < shieldDepotMax) {
      recoveryTimerSec = params.recoveryTimeSec;
    }
  };

  const stopRecovery = (): void => {
    // sub_9C6EB34
    if (recoveryTimerSec > TIMER_EPS) {
      recoveryTimerSec = -1.0;
    }
  };

  const setConsuming = (active: boolean): void => {
    // sub_9C6ED3C
    consumeTimerSec = active ? params.consumeTimeSec : -1.0;
  };

  const isShieldReady = (): boolean => {
    // sub_9C6EB68
    if (shieldDepotMax < 1) return true;
    return shieldDepotCurrent >= params.wrapCheckValue;
  };

  return {
    characterId: '1502',
    pluginId: 'gratia_1502',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    initFromActor(maxHp: number) {
      // sub_9C6E09C: (int)(float)(ratio * (float)(int)maxHp)
      const intMaxHp = Math.trunc(Math.max(0, maxHp));
      shieldDepotMax = Math.trunc(params.maxHpToShieldDepotRatio * intMaxHp);
      shieldDepotCurrent = shieldDepotMax;
      consumeTimerSec = -1.0;
      recoveryTimerSec = -1.0;
      isBlocking = false;
      shieldBrokenCount = 0;
      selfSkillEnergy = params.selfSkillDepotMax;
      blockCounterEnergy = 0;
    },
    onMaxHpChanged(newMaxHp: number) {
      // sub_9C6E47C: newMax = (int)(ratio * newMaxHp); delta = (int)(newMax - oldMax); current += delta
      const newMax = Math.trunc(params.maxHpToShieldDepotRatio * Math.max(0, newMaxHp));
      const delta = newMax - shieldDepotMax;
      shieldDepotMax = newMax;
      shieldDepotCurrent = Math.max(0, shieldDepotCurrent + delta);
    },
    onSkillCastStart(ctx, skillId) {
      if (blockSkillSet.has(skillId)) {
        isBlocking = true;
        stopRecovery();
        setConsuming(true);
      } else if (skillId === params.shieldAttackSkillId) {
        // sub_9C6EC38: current = max(0, current - ComsumeCountPerAttack)
        shieldDepotCurrent = Math.max(0, shieldDepotCurrent - params.consumeCountPerAttack);
        isBlocking = false;
        setConsuming(false);
        startRecovery();
        ctx.emitDepotEvent?.(params.shieldDepotId, 'count', shieldDepotCurrent);
      } else if (isBlocking) {
        isBlocking = false;
        setConsuming(false);
        startRecovery();
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (blockSkillSet.has(skillId)) {
        isBlocking = false;
        setConsuming(false);
        startRecovery();
      }
    },
    onFrameTick(ctx, actorDt) {
      if (actorDt <= 0) return;

      // GreatSword Depot 999 auto-recovery (+5/s up to 100)
      if (selfSkillEnergy < params.selfSkillDepotMax) {
        selfSkillEnergy = Math.min(
          params.selfSkillDepotMax,
          selfSkillEnergy + params.selfSkillAutoRecoverPerSec * actorDt,
        );
      }

      // sub_9C6EA3C -> auto-start recovery when not consuming & below max
      if (!isBlocking && consumeTimerSec <= TIMER_EPS && shieldDepotCurrent < shieldDepotMax) {
        startRecovery();
      }

      // sub_9C6E7F8: consume timer has priority over recovery timer
      if (consumeTimerSec > TIMER_EPS) {
        consumeTimerSec -= actorDt;
        if (consumeTimerSec < TIMER_EPS) {
          const prev = shieldDepotCurrent;
          shieldDepotCurrent = Math.max(0, shieldDepotCurrent - params.consumeCountPerTick);
          consumeTimerSec = params.consumeTimeSec;
          if (shieldDepotCurrent !== prev) {
            ctx.emitDepotEvent?.(params.shieldDepotId, 'count', shieldDepotCurrent);
          }
        }
      } else if (recoveryTimerSec > TIMER_EPS) {
        recoveryTimerSec -= actorDt;
        if (recoveryTimerSec < TIMER_EPS) {
          const prev = shieldDepotCurrent;
          recoveryTimerSec = params.recoveryTimeSec;
          shieldDepotCurrent += params.recoveryCountPerShot;
          if (shieldDepotCurrent > shieldDepotMax) {
            stopRecovery();
            shieldDepotCurrent = shieldDepotMax;
          }
          if (shieldDepotCurrent !== prev) {
            ctx.emitDepotEvent?.(params.shieldDepotId, 'count', shieldDepotCurrent);
          }
        }
      }
    },
    onDepotOperation(depotId, op, value, isEnergy) {
      if (depotId === params.selfSkillDepotId) {
        selfSkillEnergy = applyDepotDelta(selfSkillEnergy, params.selfSkillDepotMax, op, value, true);
        return selfSkillEnergy;
      }
      if (depotId === params.blockCounterDepotId) {
        blockCounterEnergy = applyDepotDelta(blockCounterEnergy, params.blockCounterDepotMax, op, value, true);
        return blockCounterEnergy;
      }
      if (depotId === params.shieldDepotId && !isEnergy) {
        if (op === 'Consume') {
          shieldDepotCurrent = Math.max(0, shieldDepotCurrent - Math.trunc(value));
        } else if (op === 'Regain') {
          shieldDepotCurrent = Math.min(shieldDepotMax, shieldDepotCurrent + Math.trunc(value));
        }
        return shieldDepotCurrent;
      }
      return undefined;
    },
    onBlockedIncomingDamage(incomingDamage: number): BlockedIncomingDamageResult {
      // sub_9C6E744: current = (int)(current - ShieldCosPerDamagePoint * incomingDamage); if < 0 -> 0 & break!
      const rawAfter = shieldDepotCurrent - params.shieldCostPerDamagePoint * incomingDamage;
      const truncated = Math.trunc(rawAfter);
      let shieldBroken = false;
      const prev = shieldDepotCurrent;
      if (truncated < 0) {
        shieldDepotCurrent = 0;
        shieldBroken = true;
        shieldBrokenCount += 1;
        isBlocking = false;
        setConsuming(false);
        startRecovery();
      } else {
        shieldDepotCurrent = truncated;
      }
      const depotCost = Math.max(0, prev - shieldDepotCurrent);
      // Damage mitigation while blocking (Gratia Block DEF_Damage_Sub_Rate=5000 / DamageConvertRadio=0.5)
      const mitigatedDamage = shieldBroken
        ? incomingDamage
        : incomingDamage * (1 - params.damageConvertRatio);
      return {
        blocked: true,
        mitigatedDamage,
        depotCost,
        remainingDepot: shieldDepotCurrent,
        shieldBroken,
      };
    },
    isShieldAttackReady: isShieldReady,
    getSnapshot(): Readonly<Record<string, unknown>> {
      const snap: GratiaShieldDepotSnapshot = {
        plugin: 'gratia_1502',
        shieldDepotId: params.shieldDepotId,
        shieldDepotMax,
        shieldDepotCurrent,
        shieldAttackReady: isShieldReady(),
        isBlocking,
        shieldBrokenCount,
        selfSkillEnergy: r3(selfSkillEnergy),
        blockCounterEnergy: r3(blockCounterEnergy),
      };
      return snap as unknown as Readonly<Record<string, unknown>>;
    },
  };
}

/**
 * Layer 5 plugin for Hugin (1002) — shares SPCustomizedProcess_Munin rapid-strafe architecture:
 * previewIntervalSec=0.06s, fireIntervalSec=0.15s, maxFireCount=6, skill 10024002 -> attack 1360.
 */
export function createHugin1002Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const params: Munin1001Params = {
    specialStrafeSkillId:
      typeof rawParams?.specialStrafeSkillId === 'string'
        ? rawParams.specialStrafeSkillId
        : '10024002',
    previewIntervalSec:
      typeof rawParams?.previewIntervalSec === 'number' ? rawParams.previewIntervalSec : 0.06,
    fireIntervalSec:
      typeof rawParams?.fireIntervalSec === 'number' ? rawParams.fireIntervalSec : 0.15,
    maxFireCount:
      typeof rawParams?.maxFireCount === 'number' ? rawParams.maxFireCount : 6,
    specialStrafeAttackId:
      typeof rawParams?.specialStrafeAttackId === 'number'
        ? rawParams.specialStrafeAttackId
        : 1360,
  };

  let strafeActive = false;
  let strafeElapsedSec = 0;
  let shotsFired = 0;
  let nextFireAtSec = params.previewIntervalSec;

  const resetState = (): void => {
    strafeActive = false;
    strafeElapsedSec = 0;
    shotsFired = 0;
    nextFireAtSec = params.previewIntervalSec;
  };

  return {
    characterId: '1002',
    pluginId: 'hugin_1002',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === params.specialStrafeSkillId) {
        strafeActive = true;
        strafeElapsedSec = 0;
        shotsFired = 0;
        nextFireAtSec = params.previewIntervalSec;
      } else if (strafeActive) {
        resetState();
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (skillId === params.specialStrafeSkillId) {
        resetState();
      }
    },
    needsSubStepTick(activeSkillId) {
      return strafeActive && activeSkillId === params.specialStrafeSkillId;
    },
    onSubStepTick(ctx) {
      if (!strafeActive || ctx.activeSkillId !== params.specialStrafeSkillId) return;
      strafeElapsedSec += ctx.subStepDt;
      while (shotsFired < params.maxFireCount && strafeElapsedSec >= nextFireAtSec - 1e-6) {
        shotsFired += 1;
        ctx.emitCustomizerAttack?.(
          params.specialStrafeAttackId,
          `hugin_special_strafe_shot_${shotsFired}`,
        );
        nextFireAtSec += params.fireIntervalSec;
      }
    },
    getSnapshot() {
      return {
        plugin: 'hugin_1002',
        strafeActive,
        shotsFired,
      };
    },
  };
}

/**
 * Layer 5 plugin for Firtho (1003) — verified against SPCustomizedProcess_Firtho:
 * - Monitors SawCleaver Depot 100 (max 10): when full, applies Buff 100301 for 6.0s and resets Depot 100 upon expiry.
 * - Self-bleed state machine during BleedDamageSkill (10032011) or ApplyBuffSpecialTag (102):
 *   every 0.2s up to 1.6s (8 ticks), drains 5% current HP (preserving HP > 1.0) and increments
 *   blackboard `FirthoHPTranslateDamageValue` by +1 so Affix 4001/40010 grants team Buff 10514.
 * - On incoming hit during BeHitCheckSkills (10034002 / 10032011): sets BeHitSpecialTag (1000340021)
 *   and immediately settles any remaining bleed ticks if casting 10032011.
 */
export function createFirtho1003Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const beHitCheckSkills = new Set<string>(
    Array.isArray(rawParams?.beHitCheckSkills)
      ? (rawParams.beHitCheckSkills as string[])
      : ['10034002', '10032011'],
  );
  const beHitSpecialTag = Math.trunc(numOpt('beHitSpecialTag', 1000340021));
  const listenedDepotId = Math.trunc(numOpt('listenedDepotId', 100));
  const listenedDepotMax = Math.trunc(numOpt('listenedDepotMax', 10));
  const specialDepotDurationSec = numOpt('specialDepotDurationSec', 6.0);
  const specialDefuseBuffId = Math.trunc(numOpt('specialDefuseBuffId', 100301));
  const applyBuffSpecialTag = Math.trunc(numOpt('applyBuffSpecialTag', 102));
  const bleedDamagePercent = Math.trunc(numOpt('bleedDamagePercent', 5));
  const bleedDurationSec = numOpt('bleedDurationSec', 1.6);
  const bleedTickIntervalSec = numOpt('bleedTickIntervalSec', 0.2);
  const bleedDamageSkillId = strOpt('bleedDamageSkillId', '10032011');
  const blackboardKey = strOpt('blackboardKey', 'FirthoHPTranslateDamageValue');

  let depot100Count = 0;
  let depotWindowActive = false;
  let depotElapsedSec = 0;
  let specialDefuseBuffCount = 0;

  let bleedActive = false;
  let bleedCompleted = false;
  let bleedElapsedSec = 0;
  let bleedTickAccSec = 0;
  let bleedTicksDone = 0;
  let totalBleedTicks = 0;
  let beHitTriggeredCount = 0;

  const resetState = (): void => {
    depot100Count = 0;
    depotWindowActive = false;
    depotElapsedSec = 0;
    specialDefuseBuffCount = 0;
    bleedActive = false;
    bleedCompleted = false;
    bleedElapsedSec = 0;
    bleedTickAccSec = 0;
    bleedTicksDone = 0;
    totalBleedTicks = 0;
    beHitTriggeredCount = 0;
  };

  const executeBleedTicks = (ctx: CustomizerHookContext, count: number): void => {
    if (count <= 0) return;
    // Update blackboard before HP drain so Affix 4001/40010 (10041[@1,HP]) immediately sees
    // the exact tick count and grants matching stacks of team Buff 10514.
    ctx.addBlackboardValue?.(blackboardKey, count);
    for (let i = 0; i < count; i++) {
      ctx.drainSelfHpPercent?.(bleedDamagePercent, 1.0);
    }
    bleedTicksDone += count;
    totalBleedTicks += count;
  };

  return {
    characterId: '1003',
    pluginId: 'firtho_1003',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === bleedDamageSkillId) {
        bleedActive = true;
        bleedCompleted = false;
        bleedElapsedSec = 0;
        bleedTickAccSec = 0;
        bleedTicksDone = 0;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (skillId === bleedDamageSkillId) {
        bleedActive = false;
      }
    },
    onDepotOperation(depotId, op, value) {
      if (depotId !== listenedDepotId) return undefined;
      depot100Count = applyDepotDelta(depot100Count, listenedDepotMax, op, value, true);
      return depot100Count;
    },
    onFrameTick(ctx, actorDt) {
      if (actorDt <= 0) return;

      // 1. Special Depot 100 -> Buff 100301 for 6.0s
      if (depotWindowActive) {
        if (depot100Count >= listenedDepotMax) {
          if (depotElapsedSec > specialDepotDurationSec) {
            depot100Count = 0;
            depotWindowActive = false;
            depotElapsedSec = 0;
            ctx.modifyDepot?.(listenedDepotId, 'Reset', 0, false);
          } else {
            depotElapsedSec += actorDt;
          }
        } else {
          depotWindowActive = false;
          depotElapsedSec = 0;
        }
      } else if (depot100Count >= listenedDepotMax) {
        depotWindowActive = true;
        depotElapsedSec = 0;
        specialDefuseBuffCount += 1;
        ctx.applyBuff?.(specialDefuseBuffId, 1, Math.round(specialDepotDurationSec * 1000));
      }

      // 2. Self-bleed state machine (active on 10032011 or ApplyBuffSpecialTag 102)
      const tagActive = Boolean(ctx.hasActorTag?.(applyBuffSpecialTag));
      if (!bleedActive && !bleedCompleted && tagActive) {
        bleedActive = true;
        bleedElapsedSec = 0;
        bleedTickAccSec = 0;
        bleedTicksDone = 0;
      }
      if (bleedActive && !bleedCompleted) {
        const stillInBleed = ctx.activeSkillId === bleedDamageSkillId || tagActive;
        if (!stillInBleed && bleedElapsedSec + actorDt < bleedDurationSec) {
          bleedActive = false;
          return;
        }
        bleedElapsedSec += actorDt;
        bleedTickAccSec += actorDt;
        const maxTicks = bleedTickIntervalSec > 0 ? Math.trunc(bleedDurationSec / bleedTickIntervalSec) : 0;
        while (
          bleedTickIntervalSec > 0 &&
          bleedTickAccSec > bleedTickIntervalSec - 1e-6 &&
          bleedTicksDone < maxTicks
        ) {
          bleedTickAccSec = Math.max(0, bleedTickAccSec - bleedTickIntervalSec);
          executeBleedTicks(ctx, 1);
        }
        if (bleedElapsedSec > bleedDurationSec + 1e-6 || bleedTicksDone >= maxTicks) {
          bleedActive = false;
          bleedCompleted = true;
        }
      }
    },
    onIncomingEnemyHit(ctx, info) {
      const sid = info.activeSkillId ?? ctx.activeSkillId;
      if (!sid || !beHitCheckSkills.has(sid)) return;
      beHitTriggeredCount += 1;
      ctx.addActorTag?.(beHitSpecialTag);
      if (sid === bleedDamageSkillId && !bleedCompleted && bleedTickIntervalSec > 0) {
        const maxTicks = Math.trunc(bleedDurationSec / bleedTickIntervalSec);
        const remaining = Math.max(0, maxTicks - bleedTicksDone);
        executeBleedTicks(ctx, remaining);
        bleedActive = false;
        bleedCompleted = true;
      }
    },
    getSnapshot() {
      return {
        plugin: 'firtho_1003',
        depot100Count,
        depotWindowActive,
        specialDefuseBuffCount,
        totalBleedTicks,
        beHitTriggeredCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Lorin (1006) — verified against SPCustomizedProcess_Lorin:
 * - Directional dodge GE trigger timer (forward 10063001 @ 0.1s, backward 10063002 @ 0.13333s,
 *   left 10063003 @ 0.1s, right 10063004 @ 0.1s).
 * - StrafeDodge (10066003 / 10066004) incoming-hit handler: emits StrafeSpecialDodgeGameEffectId
 *   (15130101) and refills Gauntlet Depot 10062002 (+10.0 on yellow/red attack warning).
 * - Gauntlet Depot 10062002 (max 60, starts full, +6.0/s auto-recovery).
 */
export function createLorin1006Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);

  const defaultDodgeEffects: Record<string, { effectId: number; triggerTimeSec: number }> = {
    forward: { effectId: 10063001, triggerTimeSec: 0.1 },
    backward: { effectId: 10063002, triggerTimeSec: 0.13333 },
    left: { effectId: 10063003, triggerTimeSec: 0.1 },
    right: { effectId: 10063004, triggerTimeSec: 0.1 },
  };
  const rawDodgeEffects =
    rawParams?.dodgeEffects && typeof rawParams.dodgeEffects === 'object'
      ? (rawParams.dodgeEffects as Record<string, { effectId: number; triggerTimeSec: number }>)
      : defaultDodgeEffects;
  const dirSkillMap: Record<string, string> = {
    '10066024': 'forward',
    '10066021': 'backward',
    '10066022': 'left',
    '10066023': 'right',
  };
  const strafeDodgeSkills = new Set<string>(
    Array.isArray(rawParams?.strafeDodgeSkillIds)
      ? (rawParams.strafeDodgeSkillIds as string[])
      : ['10066003', '10066004'],
  );
  const strafeSpecialDodgeEffectId = Math.trunc(numOpt('strafeSpecialDodgeEffectId', 15130101));
  const deriveDepotIdRed = Math.trunc(numOpt('strafeDodgeDeriveDepotIdRed', 10062002));
  const deriveDepotIdYellow = Math.trunc(numOpt('strafeDodgeDeriveDepotIdYellow', 10062002));
  const deriveValRed = numOpt('strafeDodgeDeriveValueRed', 10.0);
  const deriveValYellow = numOpt('strafeDodgeDeriveValueYellow', 10.0);
  const gauntletDepotId = Math.trunc(numOpt('gauntletDepotId', 10062002));
  const gauntletDepotMax = numOpt('gauntletDepotMax', 60.0);
  const gauntletAutoRecoverPerSec = numOpt('gauntletAutoRecoverPerSec', 6.0);

  let gauntletDepotEnergy = gauntletDepotMax;
  let pendingDodgeDir: string | null = null;
  let dodgeElapsedSec = 0;
  let inStrafeDodge = false;
  let strafeDodgeTriggered = false;
  let directionalGeFiredCount = 0;
  let lastDirectionalGeId = 0;
  let strafeDodgeRefillCount = 0;

  const resetState = (): void => {
    gauntletDepotEnergy = gauntletDepotMax;
    pendingDodgeDir = null;
    dodgeElapsedSec = 0;
    inStrafeDodge = false;
    strafeDodgeTriggered = false;
    directionalGeFiredCount = 0;
    lastDirectionalGeId = 0;
    strafeDodgeRefillCount = 0;
  };

  return {
    characterId: '1006',
    pluginId: 'lorin_1006',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      const dir = dirSkillMap[skillId];
      if (dir) {
        pendingDodgeDir = dir;
        dodgeElapsedSec = 0;
      } else {
        pendingDodgeDir = null;
      }
      if (strafeDodgeSkills.has(skillId)) {
        inStrafeDodge = true;
        strafeDodgeTriggered = false;
      } else {
        inStrafeDodge = false;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (strafeDodgeSkills.has(skillId)) {
        inStrafeDodge = false;
      }
    },
    onDepotOperation(depotId, op, value) {
      if (depotId !== gauntletDepotId) return undefined;
      gauntletDepotEnergy = applyDepotDelta(gauntletDepotEnergy, gauntletDepotMax, op, value, true);
      return gauntletDepotEnergy;
    },
    onFrameTick(ctx, actorDt) {
      if (actorDt <= 0) return;
      if (gauntletDepotEnergy < gauntletDepotMax) {
        gauntletDepotEnergy = Math.min(
          gauntletDepotMax,
          gauntletDepotEnergy + gauntletAutoRecoverPerSec * actorDt,
        );
      }
      if (pendingDodgeDir) {
        const cfg = rawDodgeEffects[pendingDodgeDir];
        dodgeElapsedSec += actorDt;
        if (cfg && dodgeElapsedSec >= cfg.triggerTimeSec - 1e-6) {
          directionalGeFiredCount += 1;
          lastDirectionalGeId = cfg.effectId;
          ctx.emitCustomizerEffect?.(cfg.effectId, `lorin_dodge_ge_${pendingDodgeDir}`);
          pendingDodgeDir = null;
        }
      }
    },
    onIncomingEnemyHit(ctx, info) {
      if (!inStrafeDodge || strafeDodgeTriggered) return;
      strafeDodgeTriggered = true;
      ctx.emitCustomizerEffect?.(strafeSpecialDodgeEffectId, 'lorin_strafe_special_dodge_ge');
      const isYellow = (info.warningType ?? '').toLowerCase().includes('yellow');
      const depotId = isYellow ? deriveDepotIdYellow : deriveDepotIdRed;
      const gain = isYellow ? deriveValYellow : deriveValRed;
      if (depotId === gauntletDepotId) {
        gauntletDepotEnergy = Math.min(gauntletDepotMax, gauntletDepotEnergy + gain);
      }
      ctx.modifyDepot?.(depotId, 'Regain', gain, true);
      strafeDodgeRefillCount += 1;
    },
    getSnapshot() {
      return {
        plugin: 'lorin_1006',
        gauntletDepotEnergy: r3(gauntletDepotEnergy),
        directionalGeFiredCount,
        lastDirectionalGeId,
        strafeDodgeRefillCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Gucia / Guna (1016) — verified against SPCustomizedProcess_Guna:
 * - Monitors CanRegainSpecialTag (10) window & KeepBasicDepotSpecialTag (11) expiry reset.
 * - On matching key press (E / LeftShift / Mouse1 Pressed) while Tag 10 is active:
 *   transfers BasicDepot (101) energy dynamically into RegainDepotB (102, scale=1.0),
 *   adds RegainDepotA (1) fixed value, clears BasicDepot (101), and triggers GE 10161002.
 */
export function createGucia1016Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);

  const regainDepotEffectKey = Math.trunc(numOpt('regainDepotEffectKey', 10161002));
  const canRegainSpecialTag = Math.trunc(numOpt('canRegainSpecialTag', 10));
  const keepBasicDepotSpecialTag = Math.trunc(numOpt('keepBasicDepotSpecialTag', 11));
  const basicDepotId = Math.trunc(numOpt('basicDepotId', 101));
  const basicDepotMax = numOpt('basicDepotMax', 300.0);
  const regainDepotAId = Math.trunc(numOpt('regainDepotAId', 1));
  const regainDepotAMax = numOpt('regainDepotAMax', 300.0);
  const regainDepotAValue = numOpt('regainDepotAValue', 0.0);
  const regainDepotBId = Math.trunc(numOpt('regainDepotBId', 102));
  const regainDepotBMax = numOpt('regainDepotBMax', 300.0);
  const regainDepotBScale = numOpt('regainDepotBScale', 1.0);

  const normalizeKey = (raw: string): string => {
    const s = raw.trim().toLowerCase();
    if (s === 'e' || s === 'lk_key_e' || s === 'skill') return 'e';
    if (s === 'leftshift' || s === 'shift' || s === 'lk_key_leftshift' || s === 'step' || s === 'dodge') {
      return 'leftshift';
    }
    if (s === 'mouse1' || s === 'lk_key_mouse1' || s === 'lmb' || s === 'attack' || s === 'leftmousebutton') {
      return 'mouse1';
    }
    return s;
  };

  const validKeys = new Set<string>(
    (Array.isArray(rawParams?.regainKeys)
      ? (rawParams.regainKeys as string[])
      : ['E', 'LeftShift', 'Mouse1']
    ).map(normalizeKey),
  );

  let basicDepotEnergy = 0;
  let regainDepotAEnergy = 0;
  let regainDepotBEnergy = 0;
  let windowState: 0 | 1 | 2 = 0; // 0=inactive, 1=armed, 2=consumed
  let hadKeepTag = false;
  let transferCount = 0;

  const resetState = (): void => {
    basicDepotEnergy = 0;
    regainDepotAEnergy = 0;
    regainDepotBEnergy = 0;
    windowState = 0;
    hadKeepTag = false;
    transferCount = 0;
  };

  return {
    characterId: '1016',
    pluginId: 'gucia_1016',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onDepotOperation(depotId, op, value) {
      const applyOp = (cur: number, maxVal: number): number => applyDepotDelta(cur, maxVal, op, value, true);
      if (depotId === basicDepotId) {
        basicDepotEnergy = applyOp(basicDepotEnergy, basicDepotMax);
        return basicDepotEnergy;
      }
      if (depotId === regainDepotAId) {
        regainDepotAEnergy = applyOp(regainDepotAEnergy, regainDepotAMax);
        return regainDepotAEnergy;
      }
      if (depotId === regainDepotBId) {
        regainDepotBEnergy = applyOp(regainDepotBEnergy, regainDepotBMax);
        return regainDepotBEnergy;
      }
      return undefined;
    },
    onFrameTick(ctx) {
      const hasCanRegain = Boolean(ctx.hasActorTag?.(canRegainSpecialTag));
      if (hasCanRegain) {
        if (windowState === 0) windowState = 1;
      } else {
        windowState = 0;
      }
      const hasKeep = Boolean(ctx.hasActorTag?.(keepBasicDepotSpecialTag));
      if (hadKeepTag && !hasKeep && basicDepotEnergy > 0) {
        basicDepotEnergy = 0;
        ctx.modifyDepot?.(basicDepotId, 'Reset', 0, true);
      }
      hadKeepTag = hasKeep;
    },
    onCommandInput(ctx, key, trigger) {
      const hasCanRegain = Boolean(ctx.hasActorTag?.(canRegainSpecialTag));
      if (hasCanRegain && windowState === 0) windowState = 1;
      if (windowState !== 1) return;
      if (trigger !== 'Pressed') return;
      if (!validKeys.has(normalizeKey(key))) return;

      const gainA = regainDepotAValue;
      const gainB = basicDepotEnergy * regainDepotBScale;
      windowState = 2;
      if (gainA > 0) {
        regainDepotAEnergy = Math.min(regainDepotAMax, regainDepotAEnergy + gainA);
        ctx.modifyDepot?.(regainDepotAId, 'Set', regainDepotAEnergy, true);
      }
      if (gainB > 0) {
        regainDepotBEnergy = Math.min(regainDepotBMax, regainDepotBEnergy + gainB);
        ctx.modifyDepot?.(regainDepotBId, 'Set', regainDepotBEnergy, true);
      }
      basicDepotEnergy = 0;
      ctx.modifyDepot?.(basicDepotId, 'Reset', 0, true);
      transferCount += 1;
      ctx.emitCustomizerEffect?.(regainDepotEffectKey, 'gucia_regain_depot_ge');
    },
    getSnapshot() {
      return {
        plugin: 'gucia_1016',
        basicDepotEnergy: r3(basicDepotEnergy),
        regainDepotAEnergy: r3(regainDepotAEnergy),
        regainDepotBEnergy: r3(regainDepotBEnergy),
        transferCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Alf (1004) — verified against SPCustomizedProcess_Alf:
 * - Dual weapon depots: 4001 (Main shotgun, max 6, starts full), 4002 (Backup shotgun, max 6,
 *   starts full), and 10044002 (Flamethrower Ultimate energy, max 4, drains 2.0/s while firing).
 * - Hidden C++ damage increase onDepotDamageIncreaseTagID (10044001) or SelfSkill 10042001:
 *   +4000 bp (+40%) when Main depot 4001 >= 5, else +3000 bp (+30%) when Backup depot 4002 > 0
 *   or Main depot 4001 > 0, else +0%.
 * - SelfSkill 10042001 (alf_selfskillnew): fires 7 shotgun pellets (4785 + 6x4786) at F9 (0.15s),
 *   consuming 1 Backup depot 4002 and refilling 1 Main depot 4001.
 */
export function createAlf1004Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const mainDepotId = Math.trunc(numOpt('mainDepotId', 4001));
  const mainDepotMax = Math.trunc(numOpt('mainDepotMax', 6));
  const subDepotId = Math.trunc(numOpt('subDepotId', 4002));
  const subDepotMax = Math.trunc(numOpt('subDepotMax', 6));
  const ultDepotId = Math.trunc(numOpt('ultDepotId', 10044002));
  const ultDepotMax = numOpt('ultDepotMax', 4);
  const timeConsumeEnergyPerSec = numOpt('timeConsumeEnergyPerSec', 2.0);
  const normalDepotDamageIncreaseBp = Math.trunc(numOpt('normalDepotDamageIncreaseBp', 3000));
  const backupDepotDamageIncreaseBp = Math.trunc(numOpt('backupDepotDamageIncreaseBp', 3000));
  const alfNormalDepotDamageIncreaseBp = Math.trunc(
    numOpt('alfNormalDepotDamageIncreaseBp', 4000),
  );
  const depotDamageIncreaseTagId = Math.trunc(numOpt('depotDamageIncreaseTagId', 10044001));
  const fireSpecialTag = Math.trunc(numOpt('fireSpecialTag', 10044002));
  const shotgunSkillId = strOpt('shotgunSkillId', '10042001');
  const pelletIds: readonly number[] = Array.isArray(rawParams?.shotgunPelletAttackIds)
    ? (rawParams.shotgunPelletAttackIds as number[])
    : [4785, 4786, 4786, 4786, 4786, 4786, 4786];

  let mainDepotCount = mainDepotMax;
  let subDepotCount = subDepotMax;
  let ultDepotEnergy = ultDepotMax;
  let shotgunPending = false;
  let shotgunElapsedSec = 0;
  let shotgunPelletsFired = 0;
  let bonus40Count = 0;
  let bonus30Count = 0;
  let flamethrowerDrained = 0;

  const resetState = (): void => {
    mainDepotCount = mainDepotMax;
    subDepotCount = subDepotMax;
    ultDepotEnergy = ultDepotMax;
    shotgunPending = false;
    shotgunElapsedSec = 0;
    shotgunPelletsFired = 0;
    bonus40Count = 0;
    bonus30Count = 0;
    flamethrowerDrained = 0;
  };

  return {
    characterId: '1004',
    pluginId: 'alf_1004',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === shotgunSkillId) {
        shotgunPending = true;
        shotgunElapsedSec = 0;
      } else {
        shotgunPending = false;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (skillId === shotgunSkillId) {
        shotgunPending = false;
      }
    },
    needsSubStepTick(activeSkillId) {
      return shotgunPending && activeSkillId === shotgunSkillId;
    },
    onSubStepTick(ctx) {
      if (!shotgunPending || ctx.activeSkillId !== shotgunSkillId) return;
      shotgunElapsedSec += ctx.subStepDt;
      // State14 pellet burst fires at F9 (0.15s)
      if (shotgunElapsedSec >= 0.15 - 1e-6) {
        shotgunPending = false;
        for (let i = 0; i < pelletIds.length; i++) {
          shotgunPelletsFired += 1;
          ctx.emitCustomizerAttack?.(pelletIds[i]!, `alf_shotgun_pellet_${i + 1}`);
        }
        if (subDepotCount > 0) {
          subDepotCount = Math.max(0, subDepotCount - 1);
          mainDepotCount = Math.min(mainDepotMax, mainDepotCount + 1);
          ctx.modifyDepot?.(subDepotId, 'Set', subDepotCount, false);
          ctx.modifyDepot?.(mainDepotId, 'Set', mainDepotCount, false);
        }
      }
    },
    onFrameTick(ctx, actorDt) {
      if (actorDt <= 0) return;
      const isFlaming = Boolean(ctx.hasActorTag?.(fireSpecialTag));
      if (isFlaming && ultDepotEnergy > 0) {
        const drain = Math.min(ultDepotEnergy, timeConsumeEnergyPerSec * actorDt);
        ultDepotEnergy = Math.max(0, ultDepotEnergy - drain);
        flamethrowerDrained += drain;
        ctx.emitDepotEvent?.(ultDepotId, 'energy', ultDepotEnergy);
      }
    },
    onDepotOperation(depotId, op, value) {
      const applyInt = (cur: number, maxVal: number): number => applyDepotDelta(cur, maxVal, op, value, true);
      if (depotId === mainDepotId) {
        mainDepotCount = applyInt(mainDepotCount, mainDepotMax);
        return mainDepotCount;
      }
      if (depotId === subDepotId) {
        subDepotCount = applyInt(subDepotCount, subDepotMax);
        return subDepotCount;
      }
      if (depotId === ultDepotId) {
        ultDepotEnergy = applyInt(ultDepotEnergy, ultDepotMax);
        return ultDepotEnergy;
      }
      return undefined;
    },
    onDamagePreCalc(ctx, _attackId, hitOverride) {
      if (!hitOverride) return;
      const activeBoost =
        Boolean(ctx.hasActorTag?.(depotDamageIncreaseTagId)) ||
        ctx.activeSkillId === shotgunSkillId;
      if (!activeBoost) return;
      let bonusBp = 0;
      if (mainDepotCount >= 5) {
        bonusBp = alfNormalDepotDamageIncreaseBp;
        bonus40Count += 1;
      } else if (subDepotCount > 0) {
        bonusBp = backupDepotDamageIncreaseBp;
        bonus30Count += 1;
      } else if (mainDepotCount > 0) {
        bonusBp = normalDepotDamageIncreaseBp;
        bonus30Count += 1;
      }
      if (bonusBp > 0) {
        hitOverride.attackerBpDelta['ATK_Damage_Add_Rate'] =
          (hitOverride.attackerBpDelta['ATK_Damage_Add_Rate'] ?? 0) + bonusBp;
      }
    },
    getSnapshot() {
      return {
        plugin: 'alf_1004',
        mainDepotCount: r3(mainDepotCount),
        subDepotCount: r3(subDepotCount),
        ultDepotEnergy: r3(ultDepotEnergy),
        shotgunPelletsFired,
        bonus40Count,
        bonus30Count,
        flamethrowerDrained: r3(flamethrowerDrained),
      };
    },
  };
}

/**
 * Layer 5 plugin for Argos (1007) — verified against SPCustomizedProcess_Argos:
 * - Foam depot 10072001 (max 6.0, starts full); Clash/Parry refills +6.0.
 * - Ultimate 10073001 applies SpecialCommandBuffID 100701 for SwitchDuration (10.0s).
 * - Enhanced E 10074003 (or Tag 10074001) spawns Trap Argos_BuffArea_EnhancedE (damageId=4416).
 * - Incoming hit while SummonedBlockPreSpecialTag (100710301) is active emits GE 1007400104.
 */
export function createArgos1007Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const switchDurationSec = numOpt('switchDurationSec', 10.0);
  const specialCommandBuffId = Math.trunc(numOpt('specialCommandBuffId', 100701));
  const enhancedESummonId = strOpt('enhancedESummonId', 'Argos_BuffArea_EnhancedE');
  const summonSpawnTagId = Math.trunc(numOpt('summonSpawnTagId', 10074001));
  const summonBlockTagId = Math.trunc(numOpt('summonBlockTagId', 100710301));
  const summonBlockSuccessGeId = Math.trunc(numOpt('summonBlockSuccessGeId', 1007400104));
  const clashRegainDepotId = Math.trunc(numOpt('clashRegainDepotId', 10072001));
  const clashRegainDepotEnergy = numOpt('clashRegainDepotEnergy', 6.0);
  const foamDepotMax = numOpt('foamDepotMax', 6.0);
  const ultSkillId = strOpt('ultSkillId', '10073001');
  const enhancedESkillId = strOpt('enhancedESkillId', '10074003');

  let foamDepotEnergy = foamDepotMax;
  let hadSpawnTag = false;
  let ultBuffAppliedCount = 0;
  let enhancedESpawnCount = 0;
  let clashRefillCount = 0;
  let summonBlockSuccessCount = 0;

  const resetState = (): void => {
    foamDepotEnergy = foamDepotMax;
    hadSpawnTag = false;
    ultBuffAppliedCount = 0;
    enhancedESpawnCount = 0;
    clashRefillCount = 0;
    summonBlockSuccessCount = 0;
  };

  return {
    characterId: '1007',
    pluginId: 'argos_1007',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(ctx, skillId) {
      if (skillId === ultSkillId) {
        ultBuffAppliedCount += 1;
        ctx.applyBuff?.(specialCommandBuffId, 1, Math.round(switchDurationSec * 1000));
      } else if (skillId === enhancedESkillId) {
        enhancedESpawnCount += 1;
        ctx.spawnSummon?.(enhancedESummonId);
      }
    },
    onFrameTick(ctx) {
      const hasSpawnTag = Boolean(ctx.hasActorTag?.(summonSpawnTagId));
      if (hasSpawnTag && !hadSpawnTag) {
        enhancedESpawnCount += 1;
        ctx.spawnSummon?.(enhancedESummonId);
      }
      hadSpawnTag = hasSpawnTag;
    },
    onClashParry(ctx) {
      foamDepotEnergy = Math.min(foamDepotMax, foamDepotEnergy + clashRegainDepotEnergy);
      clashRefillCount += 1;
      ctx.modifyDepot?.(clashRegainDepotId, 'Set', foamDepotEnergy, true);
    },
    onIncomingEnemyHit(ctx) {
      if (ctx.hasActorTag?.(summonBlockTagId)) {
        summonBlockSuccessCount += 1;
        ctx.emitCustomizerEffect?.(summonBlockSuccessGeId, 'argos_summon_block_success_ge');
      }
    },
    onDepotOperation(depotId, op, value) {
      if (depotId !== clashRegainDepotId) return undefined;
      if (op === 'Consume') {
        foamDepotEnergy = Math.max(0, foamDepotEnergy - value);
      } else if (op === 'Regain' || op === 'RegainContinuous') {
        foamDepotEnergy = Math.min(foamDepotMax, foamDepotEnergy + value);
      } else if (op === 'Set') {
        foamDepotEnergy = Math.max(0, Math.min(foamDepotMax, value));
      } else if (op === 'Reset') {
        foamDepotEnergy = 0;
      }
      return foamDepotEnergy;
    },
    getSnapshot() {
      return {
        plugin: 'argos_1007',
        foamDepotEnergy: r3(foamDepotEnergy),
        ultBuffAppliedCount,
        enhancedESpawnCount,
        clashRefillCount,
        summonBlockSuccessCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Bentham (1008) — verified against LegBlades depots & Ultimate Enforcer spawners:
 * - Tracks Depots 10084001 (Flow, max 2) & 10082001 (Fund, max 6).
 * - Ultimate 10083001 spawns Bentham_Enforcer01..03 at F6 (0.1s), each ticking damageId=760
 *   every 0.2s from 3.7s..5.0s through the Generic Summon Engine.
 */
export function createBentham1008Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const flowDepotId = Math.trunc(numOpt('flowDepotId', 10084001));
  const flowDepotMax = Math.trunc(numOpt('flowDepotMax', 2));
  const fundDepotId = Math.trunc(numOpt('fundDepotId', 10082001));
  const fundDepotMax = Math.trunc(numOpt('fundDepotMax', 6));
  const ultSkillId = strOpt('ultSkillId', '10083001');
  const ultSpawnSec = numOpt('ultSpawnFrame', 6) / 60;
  const ultSummonIds: readonly string[] = Array.isArray(rawParams?.ultSummonIds)
    ? (rawParams.ultSummonIds as string[])
    : ['Bentham_Enforcer01', 'Bentham_Enforcer02', 'Bentham_Enforcer03'];

  let flowDepotCount = flowDepotMax;
  let fundDepotCount = fundDepotMax;
  let ultSpawnPending = false;
  let ultElapsedSec = 0;
  let enforcerSpawns = 0;

  const resetState = (): void => {
    flowDepotCount = flowDepotMax;
    fundDepotCount = fundDepotMax;
    ultSpawnPending = false;
    ultElapsedSec = 0;
    enforcerSpawns = 0;
  };

  return {
    characterId: '1008',
    pluginId: 'bentham_1008',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === ultSkillId) {
        ultSpawnPending = true;
        ultElapsedSec = 0;
      } else {
        ultSpawnPending = false;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (skillId === ultSkillId) {
        ultSpawnPending = false;
      }
    },
    needsSubStepTick(activeSkillId) {
      return ultSpawnPending && activeSkillId === ultSkillId;
    },
    onSubStepTick(ctx) {
      if (!ultSpawnPending || ctx.activeSkillId !== ultSkillId) return;
      ultElapsedSec += ctx.subStepDt;
      if (ultElapsedSec >= ultSpawnSec - 1e-6) {
        ultSpawnPending = false;
        for (let i = 0; i < ultSummonIds.length; i++) {
          enforcerSpawns += 1;
          ctx.spawnSummon?.(ultSummonIds[i]!);
        }
      }
    },
    onDepotOperation(depotId, op, value) {
      const applyVal = (cur: number, maxVal: number): number => applyDepotDelta(cur, maxVal, op, value, true);
      if (depotId === flowDepotId) {
        flowDepotCount = applyVal(flowDepotCount, flowDepotMax);
        return flowDepotCount;
      }
      if (depotId === fundDepotId) {
        fundDepotCount = applyVal(fundDepotCount, fundDepotMax);
        return fundDepotCount;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'bentham_1008',
        flowDepotCount: r3(flowDepotCount),
        fundDepotCount: r3(fundDepotCount),
        enforcerSpawns,
      };
    },
  };
}

/**
 * Layer 5 plugin for Rex (1503) — verified against SPCustomizedProcess_Rex & SPSCC_RexDog:
 * - Tracks Depots 4001 (Rage, max 2, starts full) & 4002 (Volt, max 1, starts 0).
 * - Ultimate 15033001 deploys 2 coordinated police hounds (houndDurationSec = 8.0s) synced
 *   with rex_ultimate's 11 baton + hound attacks (1738..1747).
 */
export function createRex1503Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const rageDepotId = Math.trunc(numOpt('rageDepotId', 4001));
  const rageDepotMax = Math.trunc(numOpt('rageDepotMax', 2));
  const voltDepotId = Math.trunc(numOpt('voltDepotId', 4002));
  const voltDepotMax = Math.trunc(numOpt('voltDepotMax', 1));
  const ultSkillId = strOpt('ultSkillId', '15033001');
  const houndCount = Math.trunc(numOpt('houndCount', 2));
  const houndDurationSec = numOpt('houndDurationSec', 8.0);

  let rageDepotCount = rageDepotMax;
  let voltDepotCount = 0;
  let activeHoundCount = 0;
  let houndRemainingSec = 0;
  let houndDeployCount = 0;

  const resetState = (): void => {
    rageDepotCount = rageDepotMax;
    voltDepotCount = 0;
    activeHoundCount = 0;
    houndRemainingSec = 0;
    houndDeployCount = 0;
  };

  return {
    characterId: '1503',
    pluginId: 'rex_1503',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(ctx, skillId) {
      if (skillId === ultSkillId) {
        activeHoundCount = houndCount;
        houndRemainingSec = houndDurationSec;
        houndDeployCount += 1;
        ctx.emitCustomizerEffect?.(15033001, 'rex_hounds_deployed');
      }
    },
    onFrameTick(_ctx, actorDt) {
      if (actorDt <= 0 || houndRemainingSec <= 0) return;
      houndRemainingSec = Math.max(0, houndRemainingSec - actorDt);
      if (houndRemainingSec <= 1e-6) {
        activeHoundCount = 0;
      }
    },
    onDepotOperation(depotId, op, value) {
      const applyVal = (cur: number, maxVal: number): number => applyDepotDelta(cur, maxVal, op, value, true);
      if (depotId === rageDepotId) {
        rageDepotCount = applyVal(rageDepotCount, rageDepotMax);
        return rageDepotCount;
      }
      if (depotId === voltDepotId) {
        voltDepotCount = applyVal(voltDepotCount, voltDepotMax);
        return voltDepotCount;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'rex_1503',
        rageDepotCount: r3(rageDepotCount),
        voltDepotCount: r3(voltDepotCount),
        activeHoundCount,
        houndRemainingSec: r3(houndRemainingSec),
        houndDeployCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Grimm (1005):
 * - Manages Intel depot (10054001, max 60, starts full), Camera Battery depot (10054002, max 30 = 3x10),
 *   and Derive depot (10053001, max 10).
 * - Charged Attack (10054001): on firing state (State5/State9), spawns Grimm_Focus_02 (1247) when
 *   enhanced (battery >= 20 or full charge State9) or Grimm_Focus_01 (1245) otherwise.
 * - Off-field Backstage Assist: when off-field with >= 10 battery and an ally casts a Chain Skill,
 *   consumes 10 battery, fires assist attack 1233, and applies collaborative buff 1005002 to the ally.
 */
export function createGrimm1005Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);
  const boolOpt = (k: string, fb: boolean): boolean =>
    typeof rawParams?.[k] === 'boolean' ? (rawParams[k] as boolean) : fb;

  const intelDepotId = Math.trunc(numOpt('intelDepotId', 10054001));
  const intelDepotMax = numOpt('intelDepotMax', 60.0);
  const batteryDepotId = Math.trunc(numOpt('batteryDepotId', 10054002));
  const batteryDepotMax = numOpt('batteryDepotMax', 30.0);
  const deriveDepotId = Math.trunc(numOpt('deriveDepotId', 10053001));
  const deriveDepotMax = numOpt('deriveDepotMax', 10.0);
  const enableBackstageAssist = boolOpt('enableBackstageAssist', true);
  const backstageAssistAttackId = Math.trunc(numOpt('backstageAssistAttackId', 1233));
  const backstageAssistBuffId = Math.trunc(numOpt('backstageAssistBuffId', 1005002));
  const backstageAssistCostEnergy = numOpt('backstageAssistCostEnergy', 10.0);
  const bottleSummonId = strOpt('bottleSummonId', 'Grimm_Focus_01');
  const enhancedBottleSummonId = strOpt('enhancedBottleSummonId', 'Grimm_Focus_02');
  const chargedSkillId = strOpt('chargedSkillId', '10054001');

  let intelDepotEnergy = intelDepotMax;
  let batteryDepotEnergy = 0;
  let deriveDepotEnergy = 0;
  let batteryAtChargeStart = 0;
  let chargedBottleSpawnedThisCast = false;
  let chargedBottlesSpawned = 0;
  let enhancedBottlesSpawned = 0;
  let backstageAssistCount = 0;

  const resetState = (): void => {
    intelDepotEnergy = intelDepotMax;
    batteryDepotEnergy = 0;
    deriveDepotEnergy = 0;
    batteryAtChargeStart = 0;
    chargedBottleSpawnedThisCast = false;
    chargedBottlesSpawned = 0;
    enhancedBottlesSpawned = 0;
    backstageAssistCount = 0;
  };

  const applyDepot = (cur: number, maxVal: number, op: string, val: number): number => {
    if (op === 'Consume' || op === 'ConsumeContinuous') return Math.max(0, cur - val);
    if (op === 'Regain' || op === 'RegainContinuous') return Math.min(maxVal, cur + val);
    if (op === 'Set') return Math.max(0, Math.min(maxVal, val));
    if (op === 'Reset') return 0;
    return cur;
  };

  return {
    characterId: '1005',
    pluginId: 'grimm_1005',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      if (skillId === chargedSkillId) {
        batteryAtChargeStart = batteryDepotEnergy;
        chargedBottleSpawnedThisCast = false;
      }
    },
    onSkillStateEnter(ctx, stateId) {
      if (
        ctx.activeSkillId === chargedSkillId &&
        !chargedBottleSpawnedThisCast &&
        (stateId === 'State5' || stateId === 'State9')
      ) {
        chargedBottleSpawnedThisCast = true;
        const isEnhanced =
          batteryAtChargeStart >= backstageAssistCostEnergy * 2 - 1e-6 || stateId === 'State9';
        chargedBottlesSpawned += 1;
        if (isEnhanced) {
          enhancedBottlesSpawned += 1;
          ctx.spawnSummon?.(enhancedBottleSummonId);
        } else {
          ctx.spawnSummon?.(bottleSummonId);
        }
      }
    },
    onAllySkillCastStart(ctx, allyId, _skillId, skillType) {
      if (!enableBackstageAssist) return;
      if (ctx.isFront || allyId === '1005') return;
      if (skillType !== 'SkillType_ChainSkill' && skillType !== 'ChainSkill') return;
      if (batteryDepotEnergy < backstageAssistCostEnergy - 1e-6) return;
      ctx.modifyDepot?.(batteryDepotId, 'Consume', backstageAssistCostEnergy, true);
      backstageAssistCount += 1;
      ctx.emitCustomizerAttack?.(
        backstageAssistAttackId,
        `grimm_backstage_assist_${backstageAssistCount}`,
      );
      ctx.applyBuffToTarget?.(allyId, backstageAssistBuffId, 1);
    },
    onDepotOperation(depotId, op, value) {
      if (depotId === intelDepotId) {
        intelDepotEnergy = applyDepot(intelDepotEnergy, intelDepotMax, op, value);
        return intelDepotEnergy;
      }
      if (depotId === batteryDepotId) {
        batteryDepotEnergy = applyDepot(batteryDepotEnergy, batteryDepotMax, op, value);
        return batteryDepotEnergy;
      }
      if (depotId === deriveDepotId) {
        deriveDepotEnergy = applyDepot(deriveDepotEnergy, deriveDepotMax, op, value);
        return deriveDepotEnergy;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'grimm_1005',
        intelDepotEnergy: r3(intelDepotEnergy),
        batteryDepotEnergy: r3(batteryDepotEnergy),
        deriveDepotEnergy: r3(deriveDepotEnergy),
        chargedBottlesSpawned,
        enhancedBottlesSpawned,
        backstageAssistCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Cordelia (1011):
 * - Manages Chainsaw RPM depot (100, max 120, starts 0, decays at 5/s when not paused by attack tasks).
 * - Constellation 1 override affix (510111) eliminates idle RPM decay completely.
 * - 3-stage RPM threshold controller (<40 Stage 0, 40..79.99 Stage 1 GE 10110001, >=80 Stage 2 GE 10110002)
 *   dynamically toggling TaskEnableID 101 to unlock extra multi-hit chainsaw strikes (863).
 */
export function createCordelia1011Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const rpmDepotId = Math.trunc(numOpt('rpmDepotId', 100));
  const rpmDepotMax = numOpt('rpmDepotMax', 120.0);
  const rpmDecayPerSec = numOpt('rpmDecayPerSec', 5.0);
  const noDecayOverrideAffixId = strOpt('noDecayOverrideAffixId', '510111');
  const activeTaskLayerId = Math.trunc(numOpt('activeTaskLayerId', 101));
  const stage1MinEnergy = numOpt('stage1MinEnergy', 40.0);
  const stage2MinEnergy = numOpt('stage2MinEnergy', 80.0);

  let rpmDepotEnergy = 0;
  let currentStage: 0 | 1 | 2 = 0;
  let c1NoDecayActive = false;
  let totalRpmDecayed = 0;
  let stage1Entries = 0;
  let stage2Entries = 0;
  let extra863Hits = 0;

  const resetState = (): void => {
    rpmDepotEnergy = 0;
    currentStage = 0;
    c1NoDecayActive = false;
    totalRpmDecayed = 0;
    stage1Entries = 0;
    stage2Entries = 0;
    extra863Hits = 0;
  };

  const computeStage = (val: number): 0 | 1 | 2 => {
    if (val >= stage2MinEnergy - 1e-6) return 2;
    if (val >= stage1MinEnergy - 1e-6) return 1;
    return 0;
  };

  const syncStage = (ctx: CustomizerHookContext): void => {
    const nextStage = computeStage(rpmDepotEnergy);
    if (nextStage !== currentStage) {
      currentStage = nextStage;
      if (nextStage === 1) {
        stage1Entries += 1;
        ctx.emitCustomizerEffect?.(10110001, 'cordelia_rpm_stage_1');
      } else if (nextStage === 2) {
        stage2Entries += 1;
        ctx.emitCustomizerEffect?.(10110002, 'cordelia_rpm_stage_2');
      }
    }
  };

  return {
    characterId: '1011',
    pluginId: 'cordelia_1011',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    isTaskLayerEnabled(layerId) {
      if (layerId === activeTaskLayerId) {
        return rpmDepotEnergy >= stage1MinEnergy - 1e-6;
      }
      return undefined;
    },
    onDepotOperation(depotId, op, value) {
      if (depotId !== rpmDepotId) return undefined;
      rpmDepotEnergy = applyDepotDelta(rpmDepotEnergy, rpmDepotMax, op, value, true);
      return rpmDepotEnergy;
    },
    onFrameTick(ctx, actorDt) {
      c1NoDecayActive = Boolean(ctx.hasAffix?.(noDecayOverrideAffixId));
      syncStage(ctx);
      if (
        !c1NoDecayActive &&
        !ctx.isDepotStopRecovery?.(rpmDepotId) &&
        rpmDepotEnergy > 0 &&
        actorDt > 0
      ) {
        const lost = Math.min(rpmDepotEnergy, rpmDecayPerSec * actorDt);
        rpmDepotEnergy = Math.max(0, rpmDepotEnergy - lost);
        totalRpmDecayed += lost;
        ctx.emitDepotEvent?.(rpmDepotId, 'energy', rpmDepotEnergy);
        syncStage(ctx);
      }
    },
    onAttackHit(_ctx, attackId) {
      if (attackId === 863) {
        extra863Hits += 1;
      }
    },
    getSnapshot() {
      return {
        plugin: 'cordelia_1011',
        rpmDepotEnergy: r3(rpmDepotEnergy),
        currentStage,
        extraHitsUnlocked: rpmDepotEnergy >= stage1MinEnergy - 1e-6,
        c1NoDecayActive,
        totalRpmDecayed: r3(totalRpmDecayed),
        stage1Entries,
        stage2Entries,
        extra863Hits,
      };
    },
  };
}

/**
 * Layer 5 plugin for Morgane (1507):
 * - Manages Thought depot (1, max 150, starts full, auto-recovers 3/s when not suppressed).
 * - Channelled Laser Skill (15074001/02/03): fires 1513 every 0.2s for the first 0.5s then upgrades
 *   to enhanced laser 1514 while Thought > 0, applying 1 stack of Torment (150701) per hit.
 * - Ultimate (15073001): triggers automatic ally swap at frame 286 while Ultimate Tree continues off-field.
 */
export function createMorgane1507Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const thoughtDepotId = Math.trunc(numOpt('thoughtDepotId', 1));
  const thoughtDepotMax = numOpt('thoughtDepotMax', 150.0);
  const thoughtRecoverPerSec = numOpt('thoughtRecoverPerSec', 3.0);
  const laserSkillSet = new Set<string>(
    Array.isArray(rawParams?.laserSkillIds)
      ? (rawParams.laserSkillIds as string[])
      : ['15074001', '15074002', '15074003'],
  );
  const laserIntervalSec = numOpt('laserIntervalSec', 0.2);
  const enhancedLaserDelaySec = numOpt('enhancedLaserDelaySec', 0.5);
  const defaultLaserAttackId = Math.trunc(numOpt('defaultLaserAttackId', 1513));
  const enhancedLaserAttackId = Math.trunc(numOpt('enhancedLaserAttackId', 1514));
  const tormentBuffId = Math.trunc(numOpt('tormentBuffId', 150701));
  const ultSkillId = strOpt('ultSkillId', '15073001');
  const forceSwitchSec = numOpt('forceSwitchFrame', 286) / 60;

  let thoughtDepotEnergy = thoughtDepotMax;
  let laserActive = false;
  let laserElapsedSec = 0;
  let nextLaserTickSec = 0;
  let totalLaserTicks = 0;
  let defaultLaserTicks = 0;
  let enhancedLaserTicks = 0;
  let ultCastElapsedSec = 0;
  let forceSwitchedThisCast = false;
  let forceSwitchCount = 0;

  const resetState = (): void => {
    thoughtDepotEnergy = thoughtDepotMax;
    laserActive = false;
    laserElapsedSec = 0;
    nextLaserTickSec = 0;
    totalLaserTicks = 0;
    defaultLaserTicks = 0;
    enhancedLaserTicks = 0;
    ultCastElapsedSec = 0;
    forceSwitchedThisCast = false;
    forceSwitchCount = 0;
  };

  return {
    characterId: '1507',
    pluginId: 'morgane_1507',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      laserActive = false;
      laserElapsedSec = 0;
      nextLaserTickSec = 0;
      if (skillId === ultSkillId) {
        ultCastElapsedSec = 0;
        forceSwitchedThisCast = false;
      }
    },
    onSkillStateEnter(ctx, stateId) {
      if (ctx.activeSkillId && laserSkillSet.has(ctx.activeSkillId)) {
        if (stateId === 'State2') {
          if (!laserActive) {
            laserActive = true;
            laserElapsedSec = 0;
            nextLaserTickSec = 0;
          }
        } else if (stateId === 'State3') {
          laserActive = false;
        }
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (laserSkillSet.has(skillId)) {
        laserActive = false;
      }
    },
    needsSubStepTick(activeSkillId) {
      return (
        (laserActive && laserSkillSet.has(activeSkillId)) ||
        (activeSkillId === ultSkillId && !forceSwitchedThisCast)
      );
    },
    onSubStepTick(ctx) {
      if (laserActive && ctx.activeSkillId && laserSkillSet.has(ctx.activeSkillId)) {
        if (thoughtDepotEnergy <= 1e-6) {
          laserActive = false;
          return;
        }
        while (thoughtDepotEnergy > 1e-6 && laserElapsedSec >= nextLaserTickSec - 1e-6) {
          const isEnhanced = laserElapsedSec >= enhancedLaserDelaySec - 1e-6;
          const atkId = isEnhanced ? enhancedLaserAttackId : defaultLaserAttackId;
          totalLaserTicks += 1;
          if (isEnhanced) enhancedLaserTicks += 1;
          else defaultLaserTicks += 1;
          ctx.emitCustomizerAttack?.(atkId, `morgane_laser_${totalLaserTicks}`);
          if (ctx.targetId) {
            ctx.applyBuffToTarget?.(ctx.targetId, tormentBuffId, 1);
          }
          nextLaserTickSec += laserIntervalSec;
        }
        laserElapsedSec += ctx.subStepDt;
      } else if (
        ctx.activeSkillId === ultSkillId &&
        ctx.activeStateId === 'State1' &&
        !forceSwitchedThisCast
      ) {
        ultCastElapsedSec += ctx.subStepDt;
        if (ultCastElapsedSec >= forceSwitchSec - 1e-6) {
          forceSwitchedThisCast = true;
          if (ctx.isFront) {
            forceSwitchCount += 1;
            ctx.forceSwitchNextAlly?.();
          }
        }
      }
    },
    onFrameTick(ctx, actorDt) {
      if (
        actorDt > 0 &&
        !ctx.isDepotStopRecovery?.(thoughtDepotId) &&
        thoughtDepotEnergy < thoughtDepotMax
      ) {
        thoughtDepotEnergy = Math.min(
          thoughtDepotMax,
          thoughtDepotEnergy + thoughtRecoverPerSec * actorDt,
        );
      }
    },
    onDepotOperation(depotId, op, value) {
      if (depotId !== thoughtDepotId) return undefined;
      thoughtDepotEnergy = applyDepotDelta(thoughtDepotEnergy, thoughtDepotMax, op, value, true);
      return thoughtDepotEnergy;
    },
    getSnapshot() {
      return {
        plugin: 'morgane_1507',
        thoughtDepotEnergy: r3(thoughtDepotEnergy),
        defaultLaserTicks,
        enhancedLaserTicks,
        forceSwitchCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Tinsley (1509):
 * - Manages Steel Round depot (1, max 3), Clash depot (100), and Custom Ammo state depot (102).
 * - Gun Mode (15094001/11/21/31):
 *   - Pressed (Triple Shot): fires 3x attack 2043 at F0/F16/F43, planting +1 Exploded Nail per hit.
 *   - Hold (Alloy Heavy Shot): fires attack 2042 at F92, triggers affix ID 150901 (Opcode 10037 -> C5 team buff),
 *     and plants +3 Exploded Nails onto the target.
 * - Resident Exploded Nails (cap 20, warning threshold 12): when Ultimate (15093001, attack 2011) hits,
 *   all planted nails on that target detonate sequentially every 0.1s via attack 2012.
 */
export function createTinsley1509Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);

  const ammoDepotId = Math.trunc(numOpt('ammoDepotId', 1));
  const ammoDepotMax = Math.trunc(numOpt('ammoDepotMax', 3));
  const clashDepotId = Math.trunc(numOpt('clashDepotId', 100));
  const customAmmoStateDepotId = Math.trunc(numOpt('customAmmoStateDepotId', 102));
  const gunModeSkillSet = new Set<string>(
    Array.isArray(rawParams?.gunModeSkillIds)
      ? (rawParams.gunModeSkillIds as string[])
      : ['15094001', '15094011', '15094021', '15094031'],
  );
  const tripleShotAttackId = Math.trunc(numOpt('tripleShotAttackId', 2043));
  const tripleShotSecs: readonly number[] = (
    Array.isArray(rawParams?.tripleShotFrames)
      ? (rawParams.tripleShotFrames as number[])
      : [0, 16, 43]
  ).map((f) => f / 60);
  const tripleShotNailCount = Math.trunc(numOpt('tripleShotNailCount', 1));
  const heavyShotAttackId = Math.trunc(numOpt('heavyShotAttackId', 2042));
  const heavyShotSec = numOpt('heavyShotFrame', 92) / 60;
  const heavyShotNailCount = Math.trunc(numOpt('heavyShotNailCount', 3));
  const heavyShotTriggerAffixId = Math.trunc(numOpt('heavyShotTriggerAffixId', 150901));
  const nailAttackId = Math.trunc(numOpt('nailAttackId', 2012));
  const detonationIntervalSec = numOpt('detonationIntervalSec', 0.1);
  const nailMaxCount = Math.trunc(numOpt('nailMaxCount', 20));
  const warningThreshold = Math.trunc(numOpt('warningThreshold', 12));
  const ultDetonateAttackId = Math.trunc(numOpt('ultDetonateAttackId', 2011));

  let ammoDepotCount = 0;
  let clashDepotCount = 0;
  let customAmmoState = 0;
  let gunModeActive = false;
  let gunModeKind: 'triple' | 'heavy' = 'triple';
  let gunElapsedSec = 0;
  let tripleShotCursor = 0;
  let heavyShotFired = false;
  let tripleShotsFired = 0;
  let heavyShotsFired = 0;
  const plantedNailsByTarget = new Map<string, number>();
  const detonationQueue: string[] = [];
  let detonateTimerSec = 0;
  let totalNailsPlanted = 0;
  let nailsDetonated = 0;
  let warningThresholdHits = 0;

  const resetState = (): void => {
    ammoDepotCount = 0;
    clashDepotCount = 0;
    customAmmoState = 0;
    gunModeActive = false;
    gunModeKind = 'triple';
    gunElapsedSec = 0;
    tripleShotCursor = 0;
    heavyShotFired = false;
    tripleShotsFired = 0;
    heavyShotsFired = 0;
    plantedNailsByTarget.clear();
    detonationQueue.length = 0;
    detonateTimerSec = 0;
    totalNailsPlanted = 0;
    nailsDetonated = 0;
    warningThresholdHits = 0;
  };

  const plantNails = (ctx: CustomizerHookContext, count: number): void => {
    const tid = ctx.targetId;
    if (!tid || count <= 0) return;
    const prev = plantedNailsByTarget.get(tid) ?? 0;
    const next = Math.min(nailMaxCount, prev + count);
    const added = Math.max(0, next - prev);
    plantedNailsByTarget.set(tid, next);
    totalNailsPlanted += added;
    if (prev < warningThreshold && next >= warningThreshold) {
      warningThresholdHits += 1;
      ctx.emitCustomizerEffect?.(1509005, 'tinsley_nail_warning_threshold');
    }
  };

  return {
    characterId: '1509',
    pluginId: 'tinsley_1509',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(ctx, skillId) {
      if (gunModeSkillSet.has(skillId)) {
        gunModeActive = true;
        gunModeKind = ctx.trigger === 'Hold' ? 'heavy' : 'triple';
        gunElapsedSec = 0;
        tripleShotCursor = 0;
        heavyShotFired = false;
        if (ammoDepotCount >= 1) {
          ctx.modifyDepot?.(ammoDepotId, 'Consume', 1, false);
        }
      } else {
        gunModeActive = false;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (gunModeSkillSet.has(skillId)) {
        gunModeActive = false;
      }
    },
    needsSubStepTick(activeSkillId) {
      return gunModeActive && gunModeSkillSet.has(activeSkillId);
    },
    onSubStepTick(ctx) {
      if (!gunModeActive || !ctx.activeSkillId || !gunModeSkillSet.has(ctx.activeSkillId)) return;
      if (gunModeKind === 'triple') {
        while (
          tripleShotCursor < tripleShotSecs.length &&
          gunElapsedSec >= tripleShotSecs[tripleShotCursor]! - 1e-6
        ) {
          tripleShotCursor += 1;
          tripleShotsFired += 1;
          ctx.emitCustomizerAttack?.(tripleShotAttackId, `tinsley_triple_shot_${tripleShotsFired}`);
          plantNails(ctx, tripleShotNailCount);
        }
        if (tripleShotCursor >= tripleShotSecs.length) {
          gunModeActive = false;
        }
      } else if (!heavyShotFired && gunElapsedSec >= heavyShotSec - 1e-6) {
        heavyShotFired = true;
        heavyShotsFired += 1;
        gunModeActive = false;
        ctx.emitCustomizerAttack?.(heavyShotAttackId, `tinsley_heavy_shot_${heavyShotsFired}`);
        ctx.emitTriggerAffix?.(heavyShotTriggerAffixId);
        plantNails(ctx, heavyShotNailCount);
      }
      gunElapsedSec += ctx.subStepDt;
    },
    onAttackHit(ctx, attackId) {
      if (attackId === ultDetonateAttackId && ctx.targetId) {
        const planted = plantedNailsByTarget.get(ctx.targetId) ?? 0;
        if (planted > 0) {
          plantedNailsByTarget.set(ctx.targetId, 0);
          const wasEmpty = detonationQueue.length === 0;
          for (let i = 0; i < planted; i++) {
            detonationQueue.push(ctx.targetId);
          }
          if (wasEmpty) {
            detonateTimerSec = detonationIntervalSec;
          }
        }
      }
    },
    onFrameTick(ctx, actorDt) {
      if (detonationQueue.length === 0 || actorDt <= 0) return;
      detonateTimerSec -= actorDt;
      while (detonationQueue.length > 0 && detonateTimerSec <= 1e-6) {
        const tid = detonationQueue.shift()!;
        nailsDetonated += 1;
        ctx.emitCustomizerAttack?.(nailAttackId, `tinsley_nail_detonate_${nailsDetonated}`, tid);
        detonateTimerSec += detonationIntervalSec;
      }
    },
    onDepotOperation(depotId, op, value) {
      const applyInt = (cur: number, maxVal: number): number => applyDepotDelta(cur, maxVal, op, value, true);
      if (depotId === ammoDepotId) {
        ammoDepotCount = applyInt(ammoDepotCount, ammoDepotMax);
        return ammoDepotCount;
      }
      if (depotId === clashDepotId) {
        clashDepotCount = applyInt(clashDepotCount, 1);
        return clashDepotCount;
      }
      if (depotId === customAmmoStateDepotId) {
        customAmmoState = applyInt(customAmmoState, 1);
        return customAmmoState;
      }
      return undefined;
    },
    getSnapshot() {
      let plantedNailsTotal = 0;
      for (const n of plantedNailsByTarget.values()) plantedNailsTotal += n;
      return {
        plugin: 'tinsley_1509',
        ammoDepotCount: r3(ammoDepotCount),
        plantedNailsTotal,
        pendingDetonations: detonationQueue.length,
        totalNailsPlanted,
        nailsDetonated,
        warningThresholdHits,
        tripleShotsFired,
        heavyShotsFired,
      };
    },
  };
}

/**
 * Layer 5 plugin for Feys / Faessy (1014):
 * - Manages Suitcase Depots: 101401 (Languor, max 120, starts full), 101402 (charge, max 3),
 *   and 101403 (Nap Time, max 120, starts 0; flips count 0 <-> 1 at 120 emitting DepotCountChanged 10043).
 * - SelfSkill (1014400101 / 1014400102):
 *   - State1 F30+ activates BeHit stance tag 1014002 (consumes 35 TeamStamina & grants 0.667s guard on hit).
 *   - State1 F41 checks Languor (101401): Tap (Pressed/Released) -> State5 (Tag 101, Attack 1038 every 0.1s),
 *     Hold (or 1014400102) -> State8 (Tag 102, Attack 1039 every 0.039s, continuous drain/charge loop).
 *   - When Nap Time (101403) reaches 120: flips count -> 1 (triggering Team ATK +8%, Team Shield 5114801,
 *     C2 Team ATK +10%, +39.25 Energy, C1 Team HoT 510141) and transitions to State9 (Attack 1066 slam).
 *   - When Languor runs out before Nap Time fills (or after Tap State5 ends): transitions to State3 (Attack 1065).
 * - StaminaFullTag (1): synced continuously with TeamStamina >= max.
 */
export function createFaessy1014Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const languorDepotId = Math.trunc(numOpt('languorDepotId', 101401));
  const languorDepotMax = numOpt('languorDepotMax', 120.0);
  const chargeDepotId = Math.trunc(numOpt('chargeDepotId', 101402));
  const chargeDepotMax = Math.trunc(numOpt('chargeDepotMax', 3));
  const napDepotId = Math.trunc(numOpt('napDepotId', 101403));
  const napDepotMax = numOpt('napDepotMax', 120.0);
  const staminaFullTag = Math.trunc(numOpt('staminaFullTag', 1));
  const beHitTag = Math.trunc(numOpt('beHitTag', 1014002));
  const beHitDurationSec = numOpt('beHitDurationSec', 0.667);
  const beHitStaminaCost = numOpt('beHitStaminaCost', 35.0);
  const tapShotAttackId = Math.trunc(numOpt('tapShotAttackId', 1038));
  const tapShotIntervalSec = numOpt('tapShotIntervalSec', 0.1);
  const rapidShotAttackId = Math.trunc(numOpt('rapidShotAttackId', 1039));
  const rapidShotIntervalSec = numOpt('rapidShotIntervalSec', 0.039);
  const selfAttackSkillSet = new Set<string>(
    Array.isArray(rawParams?.selfAttackSkillIds)
      ? (rawParams.selfAttackSkillIds as string[])
      : ['1014400101', '1014400102'],
  );
  const gpSkillSet = new Set<string>(
    Array.isArray(rawParams?.gpSkillIds)
      ? (rawParams.gpSkillIds as string[])
      : ['1014400201', '1014400202'],
  );
  const dodgeAttackSkillId = strOpt('dodgeAttackSkillId', '1014200101');

  let languorDepotEnergy = languorDepotMax;
  let chargeDepotCount = chargeDepotMax;
  let napDepotEnergy = 0;
  let napCount: 0 | 1 = 0;
  let pendingNapCountEvent: 0 | 1 | null = null;
  let napFullTriggerCount = 0;

  // Unboxed per-frame/substep hot floats: [0]=stateElapsedSec, [1]=tapShotTimerSec, [2]=rapidShotTimerSec, [3]=beHitGuardRemainingSec
  const hotF64 = new Float64Array(4);
  let isHoldCast = false;
  let tag101Active = false;
  let tag102Active = false;
  let beHitStanceActive = false;
  let beHitGuardTriggeredCount = 0;
  let beHitStaminaSpent = 0;
  let tapShot1038Count = 0;
  let rapidShot1039Count = 0;
  let releasePressureTransitions = 0;
  let exitShotTransitions = 0;
  let gpCheckDone = false;
  let staminaFullActive = false;

  const resetState = (): void => {
    languorDepotEnergy = languorDepotMax;
    chargeDepotCount = chargeDepotMax;
    napDepotEnergy = 0;
    napCount = 0;
    pendingNapCountEvent = null;
    napFullTriggerCount = 0;
    isHoldCast = false;
    hotF64[0] = 0;
    hotF64[1] = 0;
    hotF64[2] = 0;
    hotF64[3] = 0;
    tag101Active = false;
    tag102Active = false;
    beHitStanceActive = false;
    beHitGuardTriggeredCount = 0;
    beHitStaminaSpent = 0;
    tapShot1038Count = 0;
    rapidShot1039Count = 0;
    releasePressureTransitions = 0;
    exitShotTransitions = 0;
    gpCheckDone = false;
    staminaFullActive = false;
  };

  const syncNapCountFromEnergy = (): void => {
    if (napCount === 0 && napDepotEnergy >= napDepotMax - 1e-6) {
      napCount = 1;
      pendingNapCountEvent = 1;
      napFullTriggerCount += 1;
    } else if (napCount === 1 && napDepotEnergy < napDepotMax - 1e-6) {
      napCount = 0;
      pendingNapCountEvent = 0;
    }
  };

  const flushNapCountEvent = (ctx: CustomizerHookContext): void => {
    if (pendingNapCountEvent !== null) {
      const evVal = pendingNapCountEvent;
      pendingNapCountEvent = null;
      ctx.emitDepotEvent?.(napDepotId, 'count', evVal);
    }
  };

  const clearShootingTags = (ctx: CustomizerHookContext): void => {
    tag101Active = false;
    tag102Active = false;
    if (beHitStanceActive) {
      beHitStanceActive = false;
      ctx.removeActorTag?.(beHitTag);
    }
  };

  const stepFrameFromCtx = (ctx: CustomizerHookContext, actorDt: number): void => {
    flushNapCountEvent(ctx);
    if (actorDt > 0 && hotF64[3]! > 0) {
      hotF64[3] = Math.max(0, hotF64[3]! - actorDt);
    }
    const stam = ctx.getTeamStamina?.();
    if (stam) {
      const isFull = stam.current >= stam.max - 1e-6;
      if (isFull !== staminaFullActive) {
        staminaFullActive = isFull;
        if (isFull) ctx.addActorTag?.(staminaFullTag);
        else ctx.removeActorTag?.(staminaFullTag);
      }
    }
  };
  const stepFrameFast = (ctx: CustomizerHookContext): void => {
    const actorDt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
    flushNapCountEvent(ctx);
    if (actorDt > 0 && hotF64[3]! > 0) {
      hotF64[3] = Math.max(0, hotF64[3]! - actorDt);
    }
    const stam = ctx.getTeamStamina?.();
    if (stam) {
      const isFull = stam.current >= stam.max - 1e-6;
      if (isFull !== staminaFullActive) {
        staminaFullActive = isFull;
        if (isFull) ctx.addActorTag?.(staminaFullTag);
        else ctx.removeActorTag?.(staminaFullTag);
      }
    }
  };

  return {
    characterId: '1014',
    pluginId: 'faessy_1014',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    reset: resetState,
    onSkillCastStart(ctx, skillId) {
      clearShootingTags(ctx);
      hotF64[0] = 0;
      hotF64[1] = 0;
      hotF64[2] = 0;
      gpCheckDone = false;
      isHoldCast = skillId === '1014400102' || ctx.trigger === 'Hold';
    },
    onSkillStateEnter(ctx, stateId) {
      hotF64[0] = 0;
      if (ctx.activeSkillId && selfAttackSkillSet.has(ctx.activeSkillId)) {
        if (stateId === 'State1') {
          clearShootingTags(ctx);
        } else if (stateId === 'State5') {
          beHitStanceActive = true;
          ctx.addActorTag?.(beHitTag);
          tag101Active = true;
          tag102Active = false;
          hotF64[1] = 0;
        } else if (stateId === 'State8') {
          beHitStanceActive = true;
          ctx.addActorTag?.(beHitTag);
          tag101Active = false;
          if (!tag102Active) {
            tag102Active = true;
            hotF64[2] = 0;
          }
        } else if (stateId === 'State2') {
          tag101Active = false;
          tag102Active = false;
          beHitStanceActive = true;
          ctx.addActorTag?.(beHitTag);
        } else {
          clearShootingTags(ctx);
        }
      }
    },
    onSkillCastExit(ctx, skillId) {
      if (selfAttackSkillSet.has(skillId)) {
        clearShootingTags(ctx);
      }
    },
    needsSubStepTick(activeSkillId) {
      return (
        pendingNapCountEvent !== null ||
        selfAttackSkillSet.has(activeSkillId) ||
        gpSkillSet.has(activeSkillId) ||
        activeSkillId === dodgeAttackSkillId
      );
    },
    getNextSubStepWakeDeltaSec(activeSkillId, activeStateId) {
      if (pendingNapCountEvent !== null) return 0;
      if (selfAttackSkillSet.has(activeSkillId)) {
        if (activeStateId === 'State1') {
          const el = hotF64[0]!;
          if (!beHitStanceActive && el < 30 / 60 - 1e-6) return 30 / 60 - el;
          if (el < 41 / 60 - 1e-6) return 41 / 60 - el;
          return 0;
        }
        if (activeStateId === 'State5' || activeStateId === 'State8' || activeStateId === 'State2') {
          return 0;
        }
        return -1;
      }
      if (gpSkillSet.has(activeSkillId)) {
        if (activeStateId !== 'State2' || gpCheckDone) return -1;
        const rem = 46 / 60 - hotF64[0]!;
        return rem > 1e-6 ? rem : 0;
      }
      if (activeSkillId === dodgeAttackSkillId) {
        if (activeStateId !== 'State3' || gpCheckDone) return -1;
        const rem = 46 / 60 - hotF64[0]!;
        return rem > 1e-6 ? rem : 0;
      }
      return -1;
    },
    onSubStepTick(ctx) {
      flushNapCountEvent(ctx);
      const sid = ctx.activeSkillId;
      const st = ctx.activeStateId;
      if (!sid || !st) return;
      const dt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;

      if (selfAttackSkillSet.has(sid)) {
        if (isHoldCast && ctx.inputReleased) {
          isHoldCast = false;
          if (st === 'State8') {
            exitShotTransitions += 1;
            ctx.requestStateTransition?.('State3');
            return;
          }
        }
        if (st === 'State1') {
          const el = hotF64[0]! + dt;
          hotF64[0] = el;
          if (!beHitStanceActive && el >= 30 / 60 - 1e-6) {
            beHitStanceActive = true;
            ctx.addActorTag?.(beHitTag);
          }
          if (el >= 41 / 60 - 1e-6) {
            if (languorDepotEnergy >= 1.0 - 1e-6) {
              ctx.requestStateTransition?.(isHoldCast ? 'State8' : 'State5');
            } else {
              exitShotTransitions += 1;
              ctx.requestStateTransition?.('State3');
            }
          }
          return;
        }
        if (st === 'State5') {
          if (tag101Active) {
            let tapT = hotF64[1]!;
            const el = hotF64[0]!;
            while (tapT <= 1e-6 && el < 0.5 - 1e-6) {
              tapShot1038Count += 1;
              ctx.emitCustomizerAttack?.(tapShotAttackId, `faessy_tap_shot_${tapShot1038Count}`);
              tapT += tapShotIntervalSec;
            }
            hotF64[1] = tapT - dt;
          }
          hotF64[0] = hotF64[0]! + dt;
          if (napDepotEnergy >= napDepotMax - 1e-6) {
            flushNapCountEvent(ctx);
            releasePressureTransitions += 1;
            ctx.requestStateTransition?.('State9');
          }
          return;
        }
        if (st === 'State8') {
          if (tag102Active) {
            let rapT = hotF64[2]!;
            while (rapT <= 1e-6) {
              rapidShot1039Count += 1;
              ctx.emitCustomizerAttack?.(
                rapidShotAttackId,
                `faessy_rapid_shot_${rapidShot1039Count}`,
              );
              rapT += rapidShotIntervalSec;
            }
            hotF64[2] = rapT - dt;
          }
          hotF64[0] = hotF64[0]! + dt;
          if (napDepotEnergy >= napDepotMax - 1e-6) {
            flushNapCountEvent(ctx);
            releasePressureTransitions += 1;
            ctx.requestStateTransition?.('State9');
            return;
          }
          if (languorDepotEnergy <= 1e-6) {
            exitShotTransitions += 1;
            ctx.requestStateTransition?.('State3');
          }
          return;
        }
        if (st === 'State2') {
          if (napDepotEnergy >= napDepotMax - 1e-6) {
            flushNapCountEvent(ctx);
            releasePressureTransitions += 1;
            ctx.requestStateTransition?.('State9');
          } else {
            exitShotTransitions += 1;
            ctx.requestStateTransition?.('State3');
          }
          return;
        }
      } else if (gpSkillSet.has(sid) && st === 'State2') {
        const el = hotF64[0]! + dt;
        hotF64[0] = el;
        if (!gpCheckDone && el >= 46 / 60 - 1e-6 && napDepotEnergy >= napDepotMax - 1e-6) {
          gpCheckDone = true;
          flushNapCountEvent(ctx);
          releasePressureTransitions += 1;
          ctx.requestStateTransition?.('State3');
        }
      } else if (sid === dodgeAttackSkillId && st === 'State3') {
        const el = hotF64[0]! + dt;
        hotF64[0] = el;
        if (!gpCheckDone && el >= 46 / 60 - 1e-6 && napDepotEnergy >= napDepotMax - 1e-6) {
          gpCheckDone = true;
          flushNapCountEvent(ctx);
          releasePressureTransitions += 1;
          ctx.requestStateTransition?.('State1');
        }
      }
    },
    hasFrameTickWork(teamStaminaFull?: boolean) {
      return (
        pendingNapCountEvent !== null ||
        hotF64[3]! > 0 ||
        (teamStaminaFull !== undefined ? teamStaminaFull !== staminaFullActive : true)
      );
    },
    onFrameTickFast: stepFrameFast,
    onFrameTick: stepFrameFromCtx,
    onIncomingEnemyHit(ctx, info) {
      if (!beHitStanceActive || info.incomingDamage <= 0 || hotF64[3]! > 1e-6) return;
      const stam = ctx.getTeamStamina?.();
      if (!stam || stam.current <= 1e-6) return;
      const cost = Math.min(stam.current, beHitStaminaCost);
      ctx.modifyTeamStamina?.(-cost);
      beHitStaminaSpent += cost;
      hotF64[3] = beHitDurationSec;
      beHitGuardTriggeredCount += 1;
      ctx.emitCustomizerEffect?.(beHitTag, 'faessy_behit_stance_guard');
    },
    onDepotOperation(depotId, op, value, isEnergy) {
      if (depotId === languorDepotId) {
        languorDepotEnergy = applyDepotDelta(languorDepotEnergy, languorDepotMax, op, value, isEnergy);
        return languorDepotEnergy;
      }
      if (depotId === chargeDepotId) {
        chargeDepotCount = applyDepotDelta(chargeDepotCount, chargeDepotMax, op, value, true);
        return chargeDepotCount;
      }
      if (depotId === napDepotId) {
        napDepotEnergy = applyDepotDelta(napDepotEnergy, napDepotMax, op, value, isEnergy);
        syncNapCountFromEnergy();
        return napDepotEnergy;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'faessy_1014',
        languorDepotEnergy: r3(languorDepotEnergy),
        napDepotEnergy: r3(napDepotEnergy),
        napCount,
        napFullTriggerCount,
        tapShot1038Count,
        rapidShot1039Count,
        releasePressureTransitions,
        exitShotTransitions,
        beHitGuardTriggeredCount,
        beHitStaminaSpent: r3(beHitStaminaSpent),
        staminaFullActive,
      };
    },
  };
}

/**
 * Layer 5 plugin for Red Rose / Rosy (1504):
 * - Manages Akimbo Depots: 15042001 (Rose Petals, max 6, starts full), 101 (Vivid Rhythm, max 10,
 *   starts 0, decays 1/s), and 100 (Dodge depot, max 1.5, decays 1/s).
 * - Gates opt-in constellation/rogue TaskEnableIDs (120, 140, 150, 151, 166) so C3 dodge flower (140)
 *   and C4 double Rose Petals (166) activate strictly via Opcode 30022.
 * - SuperSelf (15044002): on hit during AttackSpecialTag 100 window (Attack 1819), reads PropertyWatcher
 *   `AttackFlowerNum` (C0=3, C1=6 via Opcode 30032) and spawns that many RosyFlower traps after a 10-frame delay.
 * - Ultimate (15043001): at UltimateSpecialTag 101 (F175), spawns 8 RosyFlower traps at 0.1s intervals.
 * - Dodge (15046001 / 15046004): on successful dodge, transitions to State4 so C3 (TaskEnableID=140) spawns a RosyFlower.
 * - RosyFlower Detonation: any Fire hit (excluding 1835 itself) immediately detonates armed RosyFlowers
 *   (age >= 0.1s) firing Attack 1835 -> Passive 4701 (10022[1835]); otherwise they explode naturally at 5.1s.
 */
export function createRosy1504Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const petalDepotId = Math.trunc(numOpt('petalDepotId', 15042001));
  const petalDepotMax = numOpt('petalDepotMax', 6.0);
  const rhythmDepotId = Math.trunc(numOpt('rhythmDepotId', 101));
  const rhythmDepotMax = numOpt('rhythmDepotMax', 10.0);
  const rhythmDecayPerSec = numOpt('rhythmDecayPerSec', 1.0);
  const dodgeDepotId = Math.trunc(numOpt('dodgeDepotId', 100));
  const dodgeDepotMax = numOpt('dodgeDepotMax', 1.5);
  const flowerSummonId = strOpt('flowerSummonId', 'RosyFlower');
  const flowerAttackId = Math.trunc(numOpt('flowerAttackId', 1835));
  const attackSpecialTag = Math.trunc(numOpt('attackSpecialTag', 100));
  const baseAttackFlowerNum = Math.trunc(numOpt('baseAttackFlowerNum', 3));
  const attackFlowerDelaySec = numOpt('attackFlowerSpawnDelayFrames', 10) / 60;
  const ultSpecialTag = Math.trunc(numOpt('ultSpecialTag', 101));
  const ultFlowerSpawnIntervalSec = numOpt('ultFlowerSpawnIntervalSec', 0.1);
  const ultFlowerCount = Math.trunc(numOpt('ultFlowerCount', 8));
  const ultTagStartSec = numOpt('ultTagStartFrame', 175) / 60;
  const superSelfSkillId = strOpt('superSelfSkillId', '15044002');
  const superSelfTriggerAttackId = Math.trunc(numOpt('superSelfTriggerAttackId', 1819));
  const ultSkillId = strOpt('ultSkillId', '15043001');
  const dodgeSkillSet = new Set<string>(
    Array.isArray(rawParams?.dodgeSkillIds)
      ? (rawParams.dodgeSkillIds as string[])
      : ['15046001', '15046004'],
  );
  const c3DodgeTaskLayerId = Math.trunc(numOpt('c3DodgeTaskLayerId', 140));
  const optInTaskLayers = new Set<number>(
    Array.isArray(rawParams?.optInTaskLayerIds)
      ? (rawParams.optInTaskLayerIds as number[]).map((x) => Math.trunc(x))
      : [120, 140, 150, 151, 166],
  );

  let petalDepotEnergy = petalDepotMax;
  // Unboxed per-frame/substep hot floats: [0]=rhythmDepotEnergy, [1]=dodgeDepotEnergy, [2]=castElapsedSec, [3]=pendingDelayedFlowerTimerSec, [4]=ultSpawnTimerSec
  const hotF64 = new Float64Array(5);

  let superSelfTag100Active = false;
  let superSelfFlowersQueuedThisCast = false;
  let pendingDelayedFlowerCount = 0;
  let lastAttackFlowerNum = baseAttackFlowerNum;

  let ultFieldTriggeredThisCast = false;
  let ultFlowersRemaining = 0;

  let superSelfFlowersSpawned = 0;
  let ultFlowersSpawned = 0;
  let c3DodgeFlowerTriggers = 0;
  let earlyDetonatedFlowers = 0;
  let total1835Explosions = 0;

  const resetState = (): void => {
    petalDepotEnergy = petalDepotMax;
    hotF64[0] = 0;
    hotF64[1] = 0;
    hotF64[2] = 0;
    hotF64[3] = 0;
    hotF64[4] = 0;
    superSelfTag100Active = false;
    superSelfFlowersQueuedThisCast = false;
    pendingDelayedFlowerCount = 0;
    lastAttackFlowerNum = baseAttackFlowerNum;
    ultFieldTriggeredThisCast = false;
    ultFlowersRemaining = 0;
    superSelfFlowersSpawned = 0;
    ultFlowersSpawned = 0;
    c3DodgeFlowerTriggers = 0;
    earlyDetonatedFlowers = 0;
    total1835Explosions = 0;
  };

  const stepFrameBody = (ctx: CustomizerHookContext, actorDt: number): void => {
    if (actorDt <= 0) return;

    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    // Vivid Rhythm (101) & Dodge (100) auto-consumption (-1.0/s)
    if (hotF64[0]! > 0 && !(hasStop && ctx.isDepotStopRecovery?.(rhythmDepotId))) {
      hotF64[0] = Math.max(0, hotF64[0]! - rhythmDecayPerSec * actorDt);
    }
    if (hotF64[1]! > 0 && !(hasStop && ctx.isDepotStopRecovery?.(dodgeDepotId))) {
      hotF64[1] = Math.max(0, hotF64[1]! - actorDt);
    }

    // SuperSelf delayed flower spawner (10 frames after Attack 1819)
    if (pendingDelayedFlowerCount > 0) {
      const nextDelay = hotF64[3]! - actorDt;
      hotF64[3] = nextDelay;
      if (nextDelay <= 1e-6) {
        const toSpawn = pendingDelayedFlowerCount;
        pendingDelayedFlowerCount = 0;
        hotF64[3] = 0;
        for (let i = 0; i < toSpawn; i++) {
          ctx.spawnSummon?.(flowerSummonId);
          superSelfFlowersSpawned += 1;
        }
      }
    }

    // Ultimate Tag 101 field flower spawner (8 flowers every 0.1s)
    if (ultFlowersRemaining > 0) {
      let uTimer = hotF64[4]!;
      while (ultFlowersRemaining > 0 && uTimer <= 1e-6) {
        ctx.spawnSummon?.(flowerSummonId);
        ultFlowersRemaining -= 1;
        ultFlowersSpawned += 1;
        uTimer += ultFlowerSpawnIntervalSec;
      }
      hotF64[4] = ultFlowersRemaining > 0 ? uTimer - actorDt : uTimer;
    }
  };
  const stepFrameFast = (ctx: CustomizerHookContext): void => {
    const actorDt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
    if (actorDt <= 0) return;

    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    if (hotF64[0]! > 0 && !(hasStop && ctx.isDepotStopRecovery?.(rhythmDepotId))) {
      hotF64[0] = Math.max(0, hotF64[0]! - rhythmDecayPerSec * actorDt);
    }
    if (hotF64[1]! > 0 && !(hasStop && ctx.isDepotStopRecovery?.(dodgeDepotId))) {
      hotF64[1] = Math.max(0, hotF64[1]! - actorDt);
    }

    if (pendingDelayedFlowerCount > 0) {
      const nextDelay = hotF64[3]! - actorDt;
      hotF64[3] = nextDelay;
      if (nextDelay <= 1e-6) {
        const toSpawn = pendingDelayedFlowerCount;
        pendingDelayedFlowerCount = 0;
        hotF64[3] = 0;
        for (let i = 0; i < toSpawn; i++) {
          ctx.spawnSummon?.(flowerSummonId);
          superSelfFlowersSpawned += 1;
        }
      }
    }

    if (ultFlowersRemaining > 0) {
      let uTimer = hotF64[4]!;
      while (ultFlowersRemaining > 0 && uTimer <= 1e-6) {
        ctx.spawnSummon?.(flowerSummonId);
        ultFlowersRemaining -= 1;
        ultFlowersSpawned += 1;
        uTimer += ultFlowerSpawnIntervalSec;
      }
      hotF64[4] = ultFlowersRemaining > 0 ? uTimer - actorDt : uTimer;
    }
  };

  return {
    characterId: '1504',
    pluginId: 'rosy_1504',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    frameTickRequiresPositiveDt: true,
    reset: resetState,
    isTaskLayerEnabled(layerId, explicitAffixVal) {
      if (optInTaskLayers.has(layerId)) {
        return explicitAffixVal ?? false;
      }
      return undefined;
    },
    onSkillCastStart(ctx, skillId) {
      hotF64[2] = 0;
      if (superSelfTag100Active) {
        superSelfTag100Active = false;
        ctx.removeActorTag?.(attackSpecialTag);
      }
      if (skillId === superSelfSkillId) {
        superSelfFlowersQueuedThisCast = false;
      }
      if (skillId === ultSkillId) {
        ultFieldTriggeredThisCast = false;
      }
    },
    onSkillCastExit(ctx, skillId) {
      if (skillId === superSelfSkillId && superSelfTag100Active) {
        superSelfTag100Active = false;
        ctx.removeActorTag?.(attackSpecialTag);
      }
      if (skillId === ultSkillId) {
        ctx.removeActorTag?.(ultSpecialTag);
      }
    },
    needsSubStepTick(activeSkillId) {
      return (
        activeSkillId === superSelfSkillId ||
        (activeSkillId === ultSkillId && !ultFieldTriggeredThisCast)
      );
    },
    getNextSubStepWakeDeltaSec(activeSkillId, activeStateId) {
      const el = hotF64[2]!;
      if (activeSkillId === superSelfSkillId) {
        if (activeStateId !== 'State1') return -1;
        if (!superSelfTag100Active) {
          if (el < 143 / 60 - 1e-6) return 143 / 60 - el;
          return -1;
        }
        // Currently inside [143/60, 154/60]: wake on the frame after 154/60
        if (el <= 154 / 60 + 1e-6) return Math.max(0, 154 / 60 + 2e-6 - el);
        return 0;
      }
      if (activeSkillId === ultSkillId) {
        if (ultFieldTriggeredThisCast || activeStateId !== 'State2') return -1;
        const rem = ultTagStartSec - el;
        return rem > 1e-6 ? rem : 0;
      }
      return -1;
    },
    onSubStepTick(ctx) {
      const el = hotF64[2]! + (ctx._f64 ? ctx._f64[1]! : ctx.subStepDt);
      hotF64[2] = el;
      if (ctx.activeSkillId === superSelfSkillId && ctx.activeStateId === 'State1') {
        const inTagWindow =
          el >= 143 / 60 - 1e-6 && el <= 154 / 60 + 1e-6;
        if (inTagWindow !== superSelfTag100Active) {
          superSelfTag100Active = inTagWindow;
          if (inTagWindow) ctx.addActorTag?.(attackSpecialTag);
          else ctx.removeActorTag?.(attackSpecialTag);
        }
      } else if (ctx.activeSkillId === ultSkillId && ctx.activeStateId === 'State2') {
        if (!ultFieldTriggeredThisCast && el >= ultTagStartSec - 1e-6) {
          ultFieldTriggeredThisCast = true;
          ctx.addActorTag?.(ultSpecialTag);
          ultFlowersRemaining += ultFlowerCount;
          hotF64[4] = 0;
        }
      }
    },
    onAttackHit(ctx, attackId) {
      if (
        ctx.activeSkillId === superSelfSkillId &&
        !superSelfFlowersQueuedThisCast &&
        (superSelfTag100Active || attackId === superSelfTriggerAttackId)
      ) {
        superSelfFlowersQueuedThisCast = true;
        const flowerNum = Math.max(
          1,
          Math.trunc(
            ctx.getWatchedProperty?.('AttackFlowerNum', baseAttackFlowerNum) ??
              baseAttackFlowerNum,
          ),
        );
        lastAttackFlowerNum = flowerNum;
        pendingDelayedFlowerCount += flowerNum;
        hotF64[3] = attackFlowerDelaySec;
      }
    },
    onAnyActorAttackHit(ctx, attackerId, attackId, element) {
      if (attackId === flowerAttackId && attackerId === '1504') {
        total1835Explosions += 1;
        return;
      }
      if (element === 'Fire' && attackId !== flowerAttackId) {
        const detonated = ctx.detonateSummons?.(flowerSummonId, 0.1) ?? 0;
        if (detonated > 0) {
          earlyDetonatedFlowers += detonated;
          total1835Explosions += detonated;
        }
      }
    },
    onIncomingEnemyHit(ctx, info) {
      if (info.incomingDamage !== 0) return;
      const sid = info.activeSkillId ?? ctx.activeSkillId;
      if (!sid || !dodgeSkillSet.has(sid)) return;
      if (ctx.activeStateId === 'State2') {
        if (ctx.isTaskLayerEnabled?.(c3DodgeTaskLayerId)) {
          c3DodgeFlowerTriggers += 1;
        }
        ctx.requestStateTransition?.('State4');
      }
    },
    hasFrameTickWork() {
      return (
        hotF64[0]! > 0 ||
        hotF64[1]! > 0 ||
        pendingDelayedFlowerCount > 0 ||
        ultFlowersRemaining > 0
      );
    },
    syncBeforeSnapshot(ctx) {
      lastAttackFlowerNum = Math.max(
        1,
        Math.trunc(
          ctx.getWatchedProperty?.('AttackFlowerNum', baseAttackFlowerNum) ??
            baseAttackFlowerNum,
        ),
      );
    },
    onFrameTickFast: stepFrameFast,
    onFrameTick: stepFrameBody,
    onDepotOperation(depotId, op, value, isEnergy) {
      if (depotId === petalDepotId) {
        petalDepotEnergy = applyDepotDelta(petalDepotEnergy, petalDepotMax, op, value, isEnergy);
        return petalDepotEnergy;
      }
      if (depotId === rhythmDepotId) {
        hotF64[0] = applyDepotDelta(hotF64[0]!, rhythmDepotMax, op, value, isEnergy);
        return hotF64[0]!;
      }
      if (depotId === dodgeDepotId) {
        hotF64[1] = applyDepotDelta(hotF64[1]!, dodgeDepotMax, op, value, isEnergy);
        return hotF64[1]!;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'rosy_1504',
        petalDepotEnergy: r3(petalDepotEnergy),
        rhythmDepotEnergy: r3(hotF64[0]!),
        attackFlowerNum: lastAttackFlowerNum,
        superSelfFlowersSpawned,
        ultFlowersSpawned,
        c3DodgeFlowerTriggers,
        earlyDetonatedFlowers,
        total1835Explosions,
      };
    },
  };
}

/**
 * Layer 5 plugin for Ashley (1501 / 厄什栗) — M4c:
 * - Tracks 5 weapon depots:
 *   15014101 (Fire of Vengeance, max 80, starts full, +5/s auto-recover)
 *   15014102 (Heat Energy, max 120, starts 0)
 *   15014201 (Flare SelfSkill, max 102, starts full, +12/s base or +23/s when C1 AffixDepotRecoverTrigger active)
 *   3001 (Quenched / FlareMode timer, max 12s, starts 0, -1/s while transformed unless paused)
 *   3002 (Pause-Timer Lock, max 1, set to 1 during 15014102 / 15014201, cleared by 43046 on CloseSkill)
 * - Ultimate 15013001 enters Transformation (fires 10027 -> 150101/150102/C5 1501501/C6 1501601),
 *   pauses timer during F2..F200, and spawns AshleyBurnAll (624) + AshleyFireRing (626) at F180.
 * - Ultimate2 15013002 / 15013003 pauses timer until State2 F142, terminates AshleyBurnAll,
 *   drains 3001 -> 0, and exits Transformation (fires 10028).
 * - Natural timer expiry (3001 -> 0 while lock 3002 == 0) exits Transformation (fires 10028).
 */
export function createAshley1501Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);
  const strListOpt = (k: string, fb: readonly string[]): readonly string[] =>
    Array.isArray(rawParams?.[k]) ? (rawParams[k] as string[]).map(String) : fb;

  const vengeanceDepotId = Math.trunc(numOpt('vengeanceDepotId', 15014101));
  const vengeanceDepotMax = numOpt('vengeanceDepotMax', 80.0);
  const vengeanceRecoverPerSec = numOpt('vengeanceRecoverPerSec', 5.0);
  const heatDepotId = Math.trunc(numOpt('heatDepotId', 15014102));
  const heatDepotMax = numOpt('heatDepotMax', 120.0);
  const flareSkillDepotId = Math.trunc(numOpt('flareSkillDepotId', 15014201));
  const flareSkillDepotMax = numOpt('flareSkillDepotMax', 102.0);
  const flareSkillRecoverPerSec = numOpt('flareSkillRecoverPerSec', 12.0);
  const affixDepotRecoverProp = strOpt('affixDepotRecoverProp', 'AffixDepotRecoverTrigger');
  const affixDepotRecoverSpeed = numOpt('affixDepotRecoverSpeed', 23.0);
  const flareTimerDepotId = Math.trunc(numOpt('flareTimerDepotId', 3001));
  const flareTimerMax = numOpt('flareTimerMax', 12.0);
  const flareTimerConsumePerSec = numOpt('flareTimerConsumePerSec', 1.0);
  const flarePauseLockDepotId = Math.trunc(numOpt('flarePauseLockDepotId', 3002));
  const flarePauseLockMax = numOpt('flarePauseLockMax', 1.0);
  const ultSkillId = strOpt('ultSkillId', '15013001');
  const ultSpawnSec = numOpt('ultSpawnFrame', 180) / 60;
  const ultPauseEndSec = numOpt('ultPauseEndFrame', 200) / 60;
  const ultBurnSummonId = strOpt('ultBurnSummonId', 'AshleyBurnAll');
  const ultFireRingSummonId = strOpt('ultFireRingSummonId', 'AshleyFireRing');
  const ultTerminateSet = new Set(strListOpt('ultTerminateSkillIds', ['15013002', '15013003']));
  const ultTerminateExitSec = numOpt('ultTerminateExitFrame', 142) / 60;
  const pauseLockSkillSet = new Set(strListOpt('pauseLockSkillIds', ['15014102', '15014201']));

  // Unboxed per-frame/substep hot floats: [0]=vengeanceDepotEnergy, [1]=flareSkillDepotEnergy, [2]=flareTimerEnergy, [3]=ultElapsedSec, [4]=ultTermState2ElapsedSec
  const hotF64 = new Float64Array([vengeanceDepotMax, flareSkillDepotMax, 0, 0, 0]);
  let heatDepotEnergy = 0;
  let flarePauseLockEnergy = 0;
  let inTransformationLocal = false;
  let ultSpawnPending = false;
  let ultPauseActive = false;
  let ultTermPending = false;
  let ultTermInState2 = false;
  let ultTermPaused = false;
  let effectiveFlareSkillRecover = flareSkillRecoverPerSec;
  let enterTransformationCount = 0;
  let exitTransformationCount = 0;
  let burnAllSpawnCount = 0;
  let fireRingSpawnCount = 0;

  const resetState = (): void => {
    hotF64[0] = vengeanceDepotMax;
    heatDepotEnergy = 0;
    hotF64[1] = flareSkillDepotMax;
    hotF64[2] = 0;
    hotF64[3] = 0;
    hotF64[4] = 0;
    flarePauseLockEnergy = 0;
    inTransformationLocal = false;
    ultSpawnPending = false;
    ultPauseActive = false;
    ultTermPending = false;
    ultTermInState2 = false;
    ultTermPaused = false;
    effectiveFlareSkillRecover = flareSkillRecoverPerSec;
    enterTransformationCount = 0;
    exitTransformationCount = 0;
    burnAllSpawnCount = 0;
    fireRingSpawnCount = 0;
  };

  const enterTransformation = (ctx: CustomizerHookContext): void => {
    if (!inTransformationLocal) {
      inTransformationLocal = true;
      enterTransformationCount += 1;
      ctx.setTransformationState?.(true);
    }
  };

  const exitTransformation = (ctx: CustomizerHookContext): void => {
    if (inTransformationLocal) {
      inTransformationLocal = false;
      exitTransformationCount += 1;
      ctx.setTransformationState?.(false);
    }
  };

  const stepFrameBody = (ctx: CustomizerHookContext, actorDt: number): void => {
    if (actorDt <= 0) return;

    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    if (
      hotF64[0]! < vengeanceDepotMax &&
      !(hasStop && ctx.isDepotStopRecovery?.(vengeanceDepotId))
    ) {
      hotF64[0] = Math.min(
        vengeanceDepotMax,
        hotF64[0]! + vengeanceRecoverPerSec * actorDt,
      );
    }
    if (
      hotF64[1]! < flareSkillDepotMax &&
      !(hasStop && ctx.isDepotStopRecovery?.(flareSkillDepotId))
    ) {
      const recoverTrig = ctx.getWatchedProperty?.(affixDepotRecoverProp, 0) ?? 0;
      effectiveFlareSkillRecover =
        recoverTrig > 0 ? affixDepotRecoverSpeed : flareSkillRecoverPerSec;
      hotF64[1] = Math.min(
        flareSkillDepotMax,
        hotF64[1]! + effectiveFlareSkillRecover * actorDt,
      );
    }

    if (inTransformationLocal && !ultPauseActive && !ultTermPaused) {
      const prevTimer = hotF64[2]!;
      const nextTimer = Math.max(0, prevTimer - flareTimerConsumePerSec * actorDt);
      hotF64[2] = nextTimer;
      // Emitting 10056 allows 43045 (30048[@1, 2, 3001, 0.2]) to floor timer while 3002 == 1
      if (Math.abs(nextTimer - prevTimer) > 1e-9) {
        if (ctx.emitDepotEventFromF64) {
          ctx.emitDepotEventFromF64(flareTimerDepotId, true, hotF64, 2);
        } else {
          ctx.emitDepotEvent?.(flareTimerDepotId, 'energy', nextTimer);
        }
      }
      if (hotF64[2]! <= 1e-6 && flarePauseLockEnergy < 0.5) {
        exitTransformation(ctx);
      }
    }
  };
  const stepFrameFast = (ctx: CustomizerHookContext): void => {
    const actorDt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
    if (actorDt <= 0) return;

    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    if (
      hotF64[0]! < vengeanceDepotMax &&
      !(hasStop && ctx.isDepotStopRecovery?.(vengeanceDepotId))
    ) {
      hotF64[0] = Math.min(
        vengeanceDepotMax,
        hotF64[0]! + vengeanceRecoverPerSec * actorDt,
      );
    }
    if (
      hotF64[1]! < flareSkillDepotMax &&
      !(hasStop && ctx.isDepotStopRecovery?.(flareSkillDepotId))
    ) {
      const recoverTrig = ctx.getWatchedProperty?.(affixDepotRecoverProp, 0) ?? 0;
      effectiveFlareSkillRecover =
        recoverTrig > 0 ? affixDepotRecoverSpeed : flareSkillRecoverPerSec;
      hotF64[1] = Math.min(
        flareSkillDepotMax,
        hotF64[1]! + effectiveFlareSkillRecover * actorDt,
      );
    }

    if (inTransformationLocal && !ultPauseActive && !ultTermPaused) {
      const prevTimer = hotF64[2]!;
      const nextTimer = Math.max(0, prevTimer - flareTimerConsumePerSec * actorDt);
      hotF64[2] = nextTimer;
      if (Math.abs(nextTimer - prevTimer) > 1e-9) {
        if (ctx.emitDepotEventFromF64) {
          ctx.emitDepotEventFromF64(flareTimerDepotId, true, hotF64, 2);
        } else {
          ctx.emitDepotEvent?.(flareTimerDepotId, 'energy', nextTimer);
        }
      }
      if (hotF64[2]! <= 1e-6 && flarePauseLockEnergy < 0.5) {
        exitTransformation(ctx);
      }
    }
  };

  return {
    characterId: '1501',
    pluginId: 'ashley_1501',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    frameTickRequiresPositiveDt: true,
    reset: resetState,
    onSkillCastStart(ctx, skillId) {
      if (skillId === ultSkillId) {
        hotF64[2] = flareTimerMax;
        ctx.emitDepotEvent?.(flareTimerDepotId, 'energy', flareTimerMax);
        enterTransformation(ctx);
        ultSpawnPending = true;
        hotF64[3] = 0;
        ultPauseActive = true;
      } else if (ultTerminateSet.has(skillId)) {
        ultTermPending = true;
        ultTermInState2 = false;
        hotF64[4] = 0;
        ultTermPaused = true;
      } else if (pauseLockSkillSet.has(skillId)) {
        flarePauseLockEnergy = flarePauseLockMax;
        ctx.emitDepotEvent?.(flarePauseLockDepotId, 'energy', flarePauseLockEnergy);
      }
    },
    onSkillStateEnter(ctx, stateId) {
      if (ctx.activeSkillId && ultTerminateSet.has(ctx.activeSkillId) && stateId === 'State2') {
        ultTermInState2 = true;
        hotF64[4] = 0;
      }
    },
    onSkillCastExit(ctx, skillId) {
      if (skillId === ultSkillId) {
        ultSpawnPending = false;
        ultPauseActive = false;
      } else if (ultTerminateSet.has(skillId)) {
        if (ultTermPending && inTransformationLocal) {
          ctx.detonateSummons?.(ultBurnSummonId, 0);
          hotF64[2] = 0;
          ctx.emitDepotEvent?.(flareTimerDepotId, 'energy', 0);
          exitTransformation(ctx);
        }
        ultTermPending = false;
        ultTermInState2 = false;
        ultTermPaused = false;
      }
    },
    needsSubStepTick(activeSkillId) {
      return (
        ((ultSpawnPending || ultPauseActive) && activeSkillId === ultSkillId) ||
        (ultTermPending && ultTermInState2 && ultTerminateSet.has(activeSkillId))
      );
    },
    getNextSubStepWakeDeltaSec(activeSkillId, _activeStateId) {
      if (activeSkillId === ultSkillId) {
        const uEl = hotF64[3]!;
        if (ultSpawnPending) {
          const rem = ultSpawnSec - uEl;
          return rem > 1e-6 ? rem : 0;
        }
        if (ultPauseActive) {
          const rem = ultPauseEndSec - uEl;
          return rem > 1e-6 ? rem : 0;
        }
        return -1;
      }
      if (ultTermPending && ultTermInState2 && ultTerminateSet.has(activeSkillId)) {
        const rem = ultTerminateExitSec - hotF64[4]!;
        return rem > 1e-6 ? rem : 0;
      }
      return -1;
    },
    onSubStepTick(ctx) {
      const dt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
      if (ctx.activeSkillId === ultSkillId && (ultSpawnPending || ultPauseActive)) {
        const uEl = hotF64[3]! + dt;
        hotF64[3] = uEl;
        if (ultSpawnPending && uEl >= ultSpawnSec - 1e-6) {
          ultSpawnPending = false;
          ctx.spawnSummon?.(ultBurnSummonId);
          burnAllSpawnCount += 1;
          ctx.spawnSummon?.(ultFireRingSummonId);
          fireRingSpawnCount += 1;
        }
        if (ultPauseActive && uEl >= ultPauseEndSec - 1e-6) {
          ultPauseActive = false;
        }
      }
      if (
        ultTermPending &&
        ultTermInState2 &&
        ctx.activeSkillId &&
        ultTerminateSet.has(ctx.activeSkillId)
      ) {
        const tEl = hotF64[4]! + dt;
        hotF64[4] = tEl;
        if (tEl >= ultTerminateExitSec - 1e-6) {
          ultTermPending = false;
          ultTermPaused = false;
          ctx.detonateSummons?.(ultBurnSummonId, 0);
          hotF64[2] = 0;
          ctx.emitDepotEvent?.(flareTimerDepotId, 'energy', 0);
          exitTransformation(ctx);
        }
      }
    },
    hasFrameTickWork() {
      return (
        hotF64[0]! < vengeanceDepotMax ||
        hotF64[1]! < flareSkillDepotMax ||
        (inTransformationLocal && !ultPauseActive && !ultTermPaused)
      );
    },
    syncBeforeSnapshot(ctx) {
      const recoverTrig = ctx.getWatchedProperty?.(affixDepotRecoverProp, 0) ?? 0;
      effectiveFlareSkillRecover =
        recoverTrig > 0 ? affixDepotRecoverSpeed : flareSkillRecoverPerSec;
    },
    onFrameTickFast: stepFrameFast,
    onFrameTick: stepFrameBody,
    onDepotOperation(depotId, op, value, isEnergy) {
      if (depotId === vengeanceDepotId) {
        hotF64[0] = applyDepotDelta(hotF64[0]!, vengeanceDepotMax, op, value, isEnergy);
        return hotF64[0]!;
      }
      if (depotId === heatDepotId) {
        heatDepotEnergy = applyDepotDelta(heatDepotEnergy, heatDepotMax, op, value, isEnergy);
        return heatDepotEnergy;
      }
      if (depotId === flareSkillDepotId) {
        hotF64[1] = applyDepotDelta(hotF64[1]!, flareSkillDepotMax, op, value, isEnergy);
        return hotF64[1]!;
      }
      if (depotId === flareTimerDepotId) {
        hotF64[2] = applyDepotDelta(hotF64[2]!, flareTimerMax, op, value, isEnergy);
        return hotF64[2]!;
      }
      if (depotId === flarePauseLockDepotId) {
        flarePauseLockEnergy = applyDepotDelta(flarePauseLockEnergy, flarePauseLockMax, op, value, isEnergy);
        return flarePauseLockEnergy;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'ashley_1501',
        vengeanceDepotEnergy: r3(hotF64[0]!),
        heatDepotEnergy: r3(heatDepotEnergy),
        flareSkillDepotEnergy: r3(hotF64[1]!),
        flareSkillEffectiveRecoverPerSec: effectiveFlareSkillRecover,
        flareTimerEnergy: r3(hotF64[2]!),
        flarePauseLockEnergy: r3(flarePauseLockEnergy),
        inTransformation: inTransformationLocal,
        enterTransformationCount,
        exitTransformationCount,
        burnAllSpawnCount,
        fireRingSpawnCount,
      };
    },
  };
}

/**
 * Layer 5 plugin for Cynthia II (1505 / 馨西亚二世) — M4c:
 * - Tracks 3 BattleEmptyHand depots: 101 (Candy/Strafe Energy, max 200, +5/s),
 *   106 (Combo/Ball Meter, max 100), 107 (QTE Rhythm Meter, max 100).
 * - Dispatches Cat Field Attacks from SkillPerformanceList:
 *   Attack1 (15051011) F14 -> 920 (Toast), Attack2 (15051021) F18 -> 928 (Donut) & F27 -> 929 (Timbit).
 * - Focus (15051101) throws Cynthia_BottleFlyer (or Cynthia_BottleFlyer_3 at C6), firing 954 + 955
 *   which trigger Passive 4402 (150503 -15% DEF_Damage_Sub_Rate, or C1 1505201 -30%).
 * - Strafe_Normal (15054001) spawns Cynthia_SlingFlyer_Red (966) / Yellow (968) / TriColor (971).
 * - Skill (15052010) & Attack5 (15051051) resolve the ball-rhythm QTE window (15058004) into the
 *   5150 finisher, applying Team Buff 150506 (+12% Extra DMG) & TriggerAffix 150501 (C5 1505501).
 * - Tracks PropertyWatcher EnableAutoPreDefuse (Passive 4401).
 */
export function createCynthia1505Customizer(
  rawParams?: Readonly<Record<string, unknown>>,
): ICharacterCustomizer {
  const numOpt = (k: string, fb: number): number => optNum(rawParams, k, fb);
  const strOpt = (k: string, fb: string): string => optStr(rawParams, k, fb);

  const candyDepotId = Math.trunc(numOpt('candyDepotId', 101));
  const candyDepotMax = numOpt('candyDepotMax', 200.0);
  const candyRecoverPerSec = numOpt('candyRecoverPerSec', 5.0);
  const comboDepotId = Math.trunc(numOpt('comboDepotId', 106));
  const comboDepotMax = numOpt('comboDepotMax', 100.0);
  const rhythmDepotId = Math.trunc(numOpt('rhythmDepotId', 107));
  const rhythmDepotMax = numOpt('rhythmDepotMax', 100.0);
  const bottleSkillId = strOpt('bottleSkillId', '15051101');
  const bottleSummonId = strOpt('bottleSummonId', 'Cynthia_BottleFlyer');
  const bottleEnhancedSummonId = strOpt('bottleEnhancedSummonId', 'Cynthia_BottleFlyer_3');
  const candySkillId = strOpt('candySkillId', '15054001');
  const redFlyerSummonId = strOpt('redFlyerSummonId', 'Cynthia_SlingFlyer_Red');
  const yellowFlyerSummonId = strOpt('yellowFlyerSummonId', 'Cynthia_SlingFlyer_Yellow');
  const triColorFlyerSummonId = strOpt('triColorFlyerSummonId', 'Cynthia_SlingFlyer_TriColor');
  const skillIdMain = strOpt('skillId', '15052010');
  const attack5SkillId = strOpt('attack5SkillId', '15051051');
  const autoPreDefuseProp = strOpt('autoPreDefuseProp', 'EnableAutoPreDefuse');

  interface CatFieldSpec {
    readonly skillId: string;
    readonly attackId: number;
    readonly triggerSec: number;
  }
  const rawCats = Array.isArray(rawParams?.catFieldAttacks)
    ? (rawParams.catFieldAttacks as readonly Record<string, unknown>[])
    : [
        { skillId: '15051011', attackId: 920, triggerFrame: 14 },
        { skillId: '15051021', attackId: 928, triggerFrame: 18 },
        { skillId: '15051021', attackId: 929, triggerFrame: 27 },
      ];
  const catSpecsBySkill = new Map<string, CatFieldSpec[]>();
  for (let i = 0; i < rawCats.length; i++) {
    const c = rawCats[i]!;
    const sk = String(c.skillId ?? '');
    const aid = Math.trunc(Number(c.attackId ?? 0));
    const fr = Number(c.triggerFrame ?? 14);
    if (!sk || aid <= 0) continue;
    let list = catSpecsBySkill.get(sk);
    if (!list) {
      list = [];
      catSpecsBySkill.set(sk, list);
    }
    list.push({ skillId: sk, attackId: aid, triggerSec: fr / 60 });
  }

  // Unboxed per-frame/substep hot floats: [0]=candyDepotEnergy, [1]=catElapsedSec, [2]=focusElapsedSec, [3]=qteStateElapsedSec
  const hotF64 = new Float64Array([candyDepotMax, 0, 0, 0]);
  let comboDepotEnergy = 0;
  let rhythmDepotEnergy = 0;
  let activeCatSkillId: string | null = null;
  let activeCatFullMask = 0;
  let catFiredMask = 0;
  let focusQuickPending = false;
  let qtePendingSkill: string | null = null;
  let qtePendingState: string | null = null;
  let slingColorParity = 0;
  let catFieldAttacksFired = 0;
  let bottlesSpawned = 0;
  let slingFlyersSpawned = 0;
  let qtePerfectCount = 0;
  let autoPreDefuseEnabled = false;
  let autoPreDefuseCount = 0;

  const resetState = (): void => {
    hotF64[0] = candyDepotMax;
    hotF64[1] = 0;
    hotF64[2] = 0;
    hotF64[3] = 0;
    comboDepotEnergy = 0;
    rhythmDepotEnergy = 0;
    activeCatSkillId = null;
    activeCatFullMask = 0;
    catFiredMask = 0;
    focusQuickPending = false;
    qtePendingSkill = null;
    qtePendingState = null;
    slingColorParity = 0;
    catFieldAttacksFired = 0;
    bottlesSpawned = 0;
    slingFlyersSpawned = 0;
    qtePerfectCount = 0;
    autoPreDefuseEnabled = false;
    autoPreDefuseCount = 0;
  };

  const stepFrameBody = (ctx: CustomizerHookContext, actorDt: number): void => {
    if (actorDt <= 0) return;
    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    if (hotF64[0]! < candyDepotMax && !(hasStop && ctx.isDepotStopRecovery?.(candyDepotId))) {
      hotF64[0] = Math.min(candyDepotMax, hotF64[0]! + candyRecoverPerSec * actorDt);
    }
  };
  const stepFrameFast = (ctx: CustomizerHookContext): void => {
    const actorDt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
    if (actorDt <= 0) return;
    const hasStop = ctx._hasStopRecovery !== undefined ? ctx._hasStopRecovery : ctx.activeSkillId !== null;
    if (hotF64[0]! < candyDepotMax && !(hasStop && ctx.isDepotStopRecovery?.(candyDepotId))) {
      hotF64[0] = Math.min(candyDepotMax, hotF64[0]! + candyRecoverPerSec * actorDt);
    }
  };

  return {
    characterId: '1505',
    pluginId: 'cynthia_1505',
    fidelity: FIDELITY_TIER.CustomizerImplemented,
    omittedNotes: [],
    frameTickRequiresPositiveDt: true,
    reset: resetState,
    onSkillCastStart(_ctx, skillId) {
      const catSpecs = catSpecsBySkill.get(skillId);
      activeCatSkillId = catSpecs ? skillId : null;
      activeCatFullMask = catSpecs ? (1 << catSpecs.length) - 1 : 0;
      hotF64[1] = 0;
      catFiredMask = 0;
      focusQuickPending = skillId === bottleSkillId;
      hotF64[2] = 0;
      qtePendingSkill = null;
      qtePendingState = null;
      hotF64[3] = 0;
      if (skillId === attack5SkillId) {
        qtePendingSkill = attack5SkillId;
        qtePendingState = 'State1';
      }
    },
    onSkillStateEnter(ctx, stateId) {
      const sid = ctx.activeSkillId;
      if (sid === bottleSkillId && stateId === 'State3') {
        focusQuickPending = false;
        const useEnhanced = Boolean(ctx.isTaskLayerEnabled?.(515056));
        ctx.spawnSummon?.(useEnhanced ? bottleEnhancedSummonId : bottleSummonId);
        bottlesSpawned += 1;
      } else if (sid === candySkillId && stateId === 'State3') {
        const chosen = slingColorParity % 2 === 0 ? redFlyerSummonId : yellowFlyerSummonId;
        slingColorParity += 1;
        ctx.spawnSummon?.(chosen);
        slingFlyersSpawned += 1;
      } else if (sid === candySkillId && stateId === 'State5') {
        ctx.spawnSummon?.(triColorFlyerSummonId);
        slingFlyersSpawned += 1;
      } else if (sid === skillIdMain && stateId === 'State2') {
        qtePendingSkill = skillIdMain;
        qtePendingState = 'State2';
        hotF64[3] = 0;
      } else if (sid === skillIdMain && stateId !== 'State2') {
        qtePendingSkill = null;
        qtePendingState = null;
      }
    },
    onSkillCastExit(_ctx, skillId) {
      if (activeCatSkillId === skillId) {
        activeCatSkillId = null;
      }
      if (skillId === bottleSkillId) {
        focusQuickPending = false;
      }
      if (qtePendingSkill === skillId) {
        qtePendingSkill = null;
        qtePendingState = null;
      }
    },
    needsSubStepTick(activeSkillId) {
      return (
        (activeCatSkillId === activeSkillId && catFiredMask !== activeCatFullMask) ||
        (focusQuickPending && activeSkillId === bottleSkillId) ||
        (qtePendingSkill !== null && qtePendingSkill === activeSkillId)
      );
    },
    getNextSubStepWakeDeltaSec(activeSkillId, activeStateId) {
      let minRem = Number.POSITIVE_INFINITY;
      if (activeCatSkillId === activeSkillId && catFiredMask !== activeCatFullMask) {
        const specs = catSpecsBySkill.get(activeCatSkillId);
        if (specs) {
          const catEl = hotF64[1]!;
          for (let i = 0; i < specs.length; i++) {
            if ((catFiredMask & (1 << i)) === 0) {
              const rem = specs[i]!.triggerSec - catEl;
              if (rem <= 1e-6) return 0;
              if (rem < minRem) minRem = rem;
            }
          }
        }
      }
      if (focusQuickPending && activeSkillId === bottleSkillId && activeStateId === 'State1') {
        const rem = 0.5 - hotF64[2]!;
        if (rem <= 1e-6) return 0;
        if (rem < minRem) minRem = rem;
      }
      if (
        qtePendingSkill !== null &&
        activeSkillId === qtePendingSkill &&
        activeStateId === qtePendingState
      ) {
        const targetSec = qtePendingSkill === skillIdMain ? 40 / 60 : 75 / 60;
        const rem = targetSec - hotF64[3]!;
        if (rem <= 1e-6) return 0;
        if (rem < minRem) minRem = rem;
      }
      return minRem < Number.POSITIVE_INFINITY ? minRem : -1;
    },
    onSubStepTick(ctx) {
      const dt = ctx._f64 ? ctx._f64[1]! : ctx.subStepDt;
      if (activeCatSkillId && ctx.activeSkillId === activeCatSkillId) {
        const catEl = hotF64[1]! + dt;
        hotF64[1] = catEl;
        const specs = catSpecsBySkill.get(activeCatSkillId);
        if (specs) {
          for (let i = 0; i < specs.length; i++) {
            const bit = 1 << i;
            if ((catFiredMask & bit) === 0 && catEl >= specs[i]!.triggerSec - 1e-6) {
              catFiredMask |= bit;
              catFieldAttacksFired += 1;
              ctx.emitCustomizerAttack?.(specs[i]!.attackId, `cynthia_cat_field_${specs[i]!.attackId}`);
            }
          }
        }
      }
      if (focusQuickPending && ctx.activeSkillId === bottleSkillId && ctx.activeStateId === 'State1') {
        const focEl = hotF64[2]! + dt;
        hotF64[2] = focEl;
        if (focEl >= 0.5 - 1e-6) {
          focusQuickPending = false;
          ctx.requestStateTransition?.('State3');
        }
      }
      if (
        qtePendingSkill !== null &&
        ctx.activeSkillId === qtePendingSkill &&
        ctx.activeStateId === qtePendingState
      ) {
        const qteEl = hotF64[3]! + dt;
        hotF64[3] = qteEl;
        // Resolve rhythm QTE window: Skill State2 F40 -> State4 (5150 + 150506 + C5 1505501);
        // Attack5 State1 F75 -> State5 (5150 + 150506 + C5 1505501) once 938 hit completes at F56
        if (qtePendingSkill === skillIdMain && qteEl >= 40 / 60 - 1e-6) {
          qtePendingSkill = null;
          qtePendingState = null;
          qtePerfectCount += 1;
          ctx.requestStateTransition?.('State4');
        } else if (qtePendingSkill === attack5SkillId && qteEl >= 75 / 60 - 1e-6) {
          qtePendingSkill = null;
          qtePendingState = null;
          qtePerfectCount += 1;
          ctx.requestStateTransition?.('State5');
        }
      }
    },
    onIncomingEnemyHit(ctx, info) {
      autoPreDefuseEnabled = (ctx.getWatchedProperty?.(autoPreDefuseProp, 0) ?? 0) > 0;
      if (autoPreDefuseEnabled && info.incomingDamage > 0) {
        autoPreDefuseCount += 1;
        ctx.emitCustomizerEffect?.(15056301, 'cynthia_auto_pre_defuse');
      }
    },
    hasFrameTickWork() {
      return hotF64[0]! < candyDepotMax;
    },
    syncBeforeSnapshot(ctx) {
      autoPreDefuseEnabled = (ctx.getWatchedProperty?.(autoPreDefuseProp, 0) ?? 0) > 0;
    },
    onFrameTickFast: stepFrameFast,
    onFrameTick: stepFrameBody,
    onDepotOperation(depotId, op, value, isEnergy) {
      if (depotId === candyDepotId) {
        hotF64[0] = applyDepotDelta(hotF64[0]!, candyDepotMax, op, value, isEnergy);
        return hotF64[0]!;
      }
      if (depotId === comboDepotId) {
        comboDepotEnergy = applyDepotDelta(comboDepotEnergy, comboDepotMax, op, value, isEnergy);
        return comboDepotEnergy;
      }
      if (depotId === rhythmDepotId) {
        rhythmDepotEnergy = applyDepotDelta(rhythmDepotEnergy, rhythmDepotMax, op, value, isEnergy);
        return rhythmDepotEnergy;
      }
      return undefined;
    },
    getSnapshot() {
      return {
        plugin: 'cynthia_1505',
        candyDepotEnergy: r3(hotF64[0]!),
        comboDepotEnergy: r3(comboDepotEnergy),
        rhythmDepotEnergy: r3(rhythmDepotEnergy),
        catFieldAttacksFired,
        bottlesSpawned,
        slingFlyersSpawned,
        qtePerfectCount,
        autoPreDefuseEnabled,
        autoPreDefuseCount,
      };
    },
  };
}

export class CustomizerRegistry {
  private readonly plugins: Map<string, ICharacterCustomizer> = new Map();

  register(plugin: ICharacterCustomizer): void {
    this.plugins.set(plugin.characterId, plugin);
  }

  get(characterId: string): ICharacterCustomizer | undefined {
    return this.plugins.get(characterId);
  }

  has(characterId: string): boolean {
    return this.plugins.has(characterId);
  }

  listRegisteredIds(): string[] {
    return Array.from(this.plugins.keys()).sort((a, b) => Number(a) - Number(b));
  }

  resetAll(): void {
    for (const p of this.plugins.values()) {
      p.reset?.();
    }
  }
}

export function createDefaultCustomizerRegistry(
  customizerParamsByChar?: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
): CustomizerRegistry {
  const registry = new CustomizerRegistry();
  registry.register(createMunin1001Customizer(customizerParamsByChar?.['1001']));
  registry.register(createHugin1002Customizer(customizerParamsByChar?.['1002']));
  registry.register(createFirtho1003Customizer(customizerParamsByChar?.['1003']));
  registry.register(createAlf1004Customizer(customizerParamsByChar?.['1004']));
  registry.register(createGrimm1005Customizer(customizerParamsByChar?.['1005']));
  registry.register(createLorin1006Customizer(customizerParamsByChar?.['1006']));
  registry.register(createArgos1007Customizer(customizerParamsByChar?.['1007']));
  registry.register(createBentham1008Customizer(customizerParamsByChar?.['1008']));
  registry.register(createCordelia1011Customizer(customizerParamsByChar?.['1011']));
  registry.register(createFaessy1014Customizer(customizerParamsByChar?.['1014']));
  registry.register(createGucia1016Customizer(customizerParamsByChar?.['1016']));
  registry.register(createAshley1501Customizer(customizerParamsByChar?.['1501']));
  registry.register(createGratia1502Customizer(customizerParamsByChar?.['1502']));
  registry.register(createRex1503Customizer(customizerParamsByChar?.['1503']));
  registry.register(createRosy1504Customizer(customizerParamsByChar?.['1504']));
  registry.register(createCynthia1505Customizer(customizerParamsByChar?.['1505']));
  registry.register(createMorgane1507Customizer(customizerParamsByChar?.['1507']));
  registry.register(createTinsley1509Customizer(customizerParamsByChar?.['1509']));
  return registry;
}
