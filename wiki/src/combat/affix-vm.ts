/**
 * Official RPN Affix Virtual Machine (P3).
 *
 * Executes compact RPN IR compiled 1:1 from the game's Affix DSL:
 * - Built-in negative opcodes (-1 .. -19), faithfully preserving '&' == '|' equal
 *   precedence (left-associative) baked into the RPN order by rpn_compiler.py.
 * - Explicit three-state Absent (null) semantics.
 * - Native 5-segment (Condition1..5, Behavior1..5) chain execution.
 * - Isolated per-character Blackboard (Map<charId, Map<key, finite number>>).
 * - Strict separation of 11xxx synchronous immediate damage/crit interceptors
 *   (injecting 31036 ModifyAttributeSnapshot / 30016-30017 ForceCrit into active hit)
 *   and 10xxx event triggers.
 * - Explicit UNIMPLEMENTED_AFFIX_OPCODE warning & branch degradation (never silent).
 * - Recursion depth guard (max 32) and per-frame dispatch guard (max 4,096).
 */

import {
  normalizeAttributeModifier,
  type AttributeGraph,
} from './attributes.ts';
import type { SPBuffSystem } from './buffs.ts';
import type {
  AffixAtomIr,
  AffixIrPack,
  RpnToken,
  ValidationIssue,
} from './contracts.ts';
import type { SplitMix64 } from './math.ts';

export const AFFIX_VM_LIMITS = {
  maxRecursionDepth: 32,
  maxEventsPerFrame: 4096,
} as const;

export type AffixValue =
  | { readonly kind: 'absent' }
  | { readonly kind: 'num'; readonly v: number }
  | { readonly kind: 'str'; readonly v: string }
  | { readonly kind: 'actors'; readonly ids: readonly string[] };

const ABSENT_VAL: AffixValue = Object.freeze({ kind: 'absent' });
const ZERO_VAL: AffixValue = Object.freeze({ kind: 'num', v: 0 });
const ONE_VAL: AffixValue = Object.freeze({ kind: 'num', v: 1 });
const EMPTY_ARGS: readonly AffixValue[] = Object.freeze([]);
const EMPTY_STR_LIST: readonly string[] = Object.freeze([]);
const EMPTY_ACTORS_VAL: AffixValue = Object.freeze({ kind: 'actors', ids: EMPTY_STR_LIST });
const EMPTY_DEPOT_STATE: { readonly count: number; readonly energy: number } = Object.freeze({
  count: 0,
  energy: 0,
});

const INT_NUM_MIN = -10;
const INT_NUM_MAX = 128;
const INT_NUM_CACHE: readonly AffixValue[] = Array.from(
  { length: INT_NUM_MAX - INT_NUM_MIN + 1 },
  (_, idx) => {
    const val = idx + INT_NUM_MIN;
    if (val === 0) return ZERO_VAL;
    if (val === 1) return ONE_VAL;
    return Object.freeze({ kind: 'num' as const, v: val });
  },
);
const STR_VAL_CACHE = new Map<string, AffixValue>();
const SINGLE_ACTOR_VAL_CACHE = new Map<string, { readonly kind: 'actors'; readonly ids: readonly string[] }>();

function numVal(v: number): AffixValue {
  if (!Number.isFinite(v)) return ZERO_VAL;
  if (v === 0) return ZERO_VAL;
  if (v === 1) return ONE_VAL;
  if ((v | 0) === v && v >= INT_NUM_MIN && v <= INT_NUM_MAX) {
    return INT_NUM_CACHE[v - INT_NUM_MIN]!;
  }
  return { kind: 'num', v };
}

function strVal(v: string): AffixValue {
  let cached = STR_VAL_CACHE.get(v);
  if (cached) return cached;
  cached = Object.freeze({ kind: 'str' as const, v });
  if (STR_VAL_CACHE.size < 1024) {
    STR_VAL_CACHE.set(v, cached);
  }
  return cached;
}

function singleActorVal(id: string): { readonly kind: 'actors'; readonly ids: readonly string[] } {
  let cached = SINGLE_ACTOR_VAL_CACHE.get(id);
  if (cached) return cached;
  cached = Object.freeze({ kind: 'actors' as const, ids: Object.freeze([id]) });
  if (SINGLE_ACTOR_VAL_CACHE.size < 256) {
    SINGLE_ACTOR_VAL_CACHE.set(id, cached);
  }
  return cached;
}

function actorsVal(ids: readonly string[]): AffixValue {
  if (ids.length === 0) return EMPTY_ACTORS_VAL;
  if (ids.length === 1) return singleActorVal(ids[0]!);
  return { kind: 'actors', ids };
}

export function asBool(v: AffixValue): boolean {
  if (v.kind === 'absent') return false;
  if (v.kind === 'num') return v.v !== 0 && Number.isFinite(v.v);
  if (v.kind === 'str') return v.v !== '' && v.v !== '0' && v.v.toLowerCase() !== 'false';
  return v.ids.length > 0;
}

export function asNum(v?: AffixValue): number {
  if (!v) return 0;
  if (v.kind === 'num') return v.v;
  if (v.kind === 'str') {
    const parsed = Number(v.v);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (v.kind === 'actors') return v.ids.length;
  return 0;
}

export function asStr(v?: AffixValue): string {
  if (!v) return '';
  if (v.kind === 'str') return v.v;
  if (v.kind === 'num') return String(v.v);
  if (v.kind === 'actors') return v.ids[0] ?? '';
  return '';
}

export function asActors(v?: AffixValue): readonly string[] {
  if (!v) return EMPTY_STR_LIST;
  if (v.kind === 'actors') return v.ids;
  if (v.kind === 'str' && v.v) return singleActorVal(v.v).ids;
  return EMPTY_STR_LIST;
}

/** Normalize official SkillType enum aliases across AttackInfo & Affix tables. */
export function normalizeSkillTypeAlias(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  switch (s) {
    case 'SkillType_BaseAttack':
    case 'SkillType_BasicAttack':
    case 'BasicAttack':
      return 'BasicAttack';
    case 'SkillType_ChargeAttack':
    case 'ChargeAttack':
    case 'SkillType_FocusAttack':
    case 'FocusAttack':
      return 'ChargeAttack';
    case 'SkillType_Skill':
    case 'SelfSkill':
      return 'SelfSkill';
    case 'SkillType_Ultimate':
    case 'Ultimate':
      return 'Ultimate';
    case 'SkillType_ChainSkill':
    case 'ChainSkill':
      return 'ChainSkill';
    case 'SkillType_Dodge':
    case 'Dodge':
      return 'Dodge';
    case 'SkillType_Execution':
    case 'Execution':
      return 'Execution';
    case 'SkillType_Strafe':
    case 'Strafe':
      return 'Strafe';
    default:
      return s;
  }
}

/**
 * Canonical mapping from P_CharacterTable Element_Type (1..7) to Affix OwnerBloodType /
 * SilverCreatureBloodType (opcodes 20013 / 20014):
 * - Element_Type: 1=Fire, 2=Ice, 3=Thunder, 4=Gravity, 5=Radiation, 6=Silver, 7=BlackIron
 * - BloodType:    1=Silver, 2=BlackIron, 3=Fire, 4=Ice, 5=Thunder, 6=Gravity, 7=Radiation
 */
export function elementIdToBloodType(elementId: number | null | undefined): number {
  switch (elementId) {
    case 1:
      return 3; // Fire
    case 2:
      return 4; // Ice
    case 3:
      return 5; // Thunder
    case 4:
      return 6; // Gravity
    case 5:
      return 7; // Radiation
    case 6:
      return 1; // Silver
    case 7:
      return 2; // BlackIron
    default:
      return 0;
  }
}

const NON_PERMYRIAD_ATTRS: ReadonlySet<string> = new Set([
  'ATK',
  'MAXHP',
  'DEF',
  'HP',
  'Level',
  'Stun',
  'MaxStun',
  'Stagger',
  'Tenacity',
  'DEF_Tenacity',
  'ATK_Pursue_BreakDEF',
  'ATK_BasicAttack_Add_Value',
  'ATK_ChargedAttack_Add_Value',
  'ATK_Strafe_Add_Value',
  'ATK_Execution_Add_Value',
  'ATK_Ultimate_Add_Value',
  'ATK_ChainSkill_Add_Value',
  'ATK_SelfSkill_Add_Value',
  'ATK_FinalDamage_Add_Value',
  'DEF_FinalDamage_Sub_Value',
  'ATK_Add',
  'ATK_ADD',
  'MAXHP_Add',
  'MAXHP_ADD',
  'DEF_Add',
  'DEF_ADD',
]);

function valsEqual(a: AffixValue, b: AffixValue): boolean {
  if (a.kind === 'absent' && b.kind === 'absent') return true;
  if (a.kind === 'absent' || b.kind === 'absent') return false;
  if (a.kind === 'num' && b.kind === 'num') {
    return Math.abs(a.v - b.v) <= 1e-6;
  }
  if (a.kind === 'str' && b.kind === 'str') {
    if (a.v === b.v) return true;
    return normalizeSkillTypeAlias(a.v) === normalizeSkillTypeAlias(b.v);
  }
  if (
    (a.kind === 'num' && b.kind === 'str') ||
    (a.kind === 'str' && b.kind === 'num')
  ) {
    const na = asNum(a);
    const nb = asNum(b);
    const s = a.kind === 'str' ? a.v : (b as { readonly v: string }).v;
    if (s.trim() !== '' && Number.isFinite(Number(s))) {
      return Math.abs(na - nb) <= 1e-6;
    }
    return asStr(a) === asStr(b);
  }
  if (a.kind === 'actors' && b.kind === 'actors') {
    return a.ids.length === b.ids.length && a.ids.every((id, idx) => id === b.ids[idx]);
  }
  return asStr(a) === asStr(b);
}

export type AffixEventKind =
  | 'Once'
  | 'DealDamage'
  | 'ReceiveDamage'
  | 'Timer'
  | 'HitTarget'
  | 'WasHit'
  | 'CritHit'
  | 'Parry'
  | 'AcquireBuff'
  | 'BuffExpire'
  | 'BuffRemoved'
  | 'ActiveSkill'
  | 'KillMonster'
  | 'ApplyHeal'
  | 'ApplyStun'
  | 'CloseSkill'
  | 'AbnormalEnterFinalState'
  | 'ReceiveHeal'
  | 'OnPerfectDodge'
  | 'AbnCriticalHit'
  | 'ShieldAdded'
  | 'AttributeChanged'
  | 'BlackboardValueChanged'
  | 'DepotCountChanged'
  | 'StunWeakSwitch'
  | 'AffixTimerReached'
  | 'BeStunned'
  | 'BuffDotSettle'
  | 'CharacterStageChanged'
  | 'ShieldApplied'
  | 'TractionApplied'
  | 'TeamStaminaChanged'
  | 'ClashWindowTriggered'
  | 'DepotEnergyChanged'
  | 'InTransformation'
  | 'OutTransformation'
  | 'CustomTriggerAffix'
  | 'Immediate_DealDamage'
  | 'Immediate_ReceiveDamage'
  | 'Immediate_ReceiveHeal'
  | 'Immediate_CritHit';

export interface ActiveHitSnapshotOverride {
  readonly attackerBpDelta: Record<string, number>;
  readonly targetBpDelta: Record<string, number>;
  readonly attackerFlatDelta: Record<string, number>;
  readonly targetFlatDelta: Record<string, number>;
  forceCrit?: 'crit' | 'non_crit';
  routeOverride?: string;
}

export interface AffixEventContext {
  readonly kind: AffixEventKind;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly skillId?: string;
  readonly skillType?: string;
  readonly damageId?: number;
  readonly damageCalType?: string;
  readonly damageSubType?: string;
  readonly element?: string;
  readonly damageValue?: number;
  readonly healValue?: number;
  readonly shieldValue?: number;
  readonly attackedCount?: number;
  readonly skillAttackCount?: number;
  readonly isCritical?: boolean;
  readonly buffId?: number;
  readonly dotDamageId?: number;
  readonly dotHealId?: number;
  readonly blackboardKey?: string;
  readonly attributeName?: string;
  readonly depotId?: number;
  readonly oldValue?: number;
  readonly newValue?: number;
  readonly timerKey?: string;
  readonly stageValue?: number;
  readonly triggerId?: number;
  readonly hitOverride?: ActiveHitSnapshotOverride;
}

export interface AffixRuntimeHost {
  readonly combatSec: number;
  readonly worldSec: number;
  readonly buffs: SPBuffSystem;
  readonly rng: SplitMix64;
  readonly getTeamRosterIds: () => readonly string[];
  readonly getFrontActorId: () => string;
  readonly getEnemyIds: () => readonly string[];
  readonly getActorAttrs: (actorId: string) => AttributeGraph | null;
  readonly getActorElementId: (actorId: string) => number;
  readonly getSilverCreatureBloodTypes?: () => readonly number[];
  readonly getActorPoise?: (actorId: string) => { readonly currentStun: number; readonly maxStun: number } | null;
  readonly getActorLevel?: (actorId: string) => number;
  readonly getActorSkillLevel: (actorId: string, skillType: string) => number;
  readonly getActorRunningSkillId: (actorId: string) => number;
  readonly getActorRunningSkillType: (actorId: string) => string;
  readonly isActorStunned: (actorId: string) => boolean;
  readonly isActorInTransformation?: (actorId: string) => boolean;
  readonly getActorShieldValue: (actorId: string) => number;
  readonly getActorHp: (actorId: string) => number;
  readonly applyBonusAttack: (
    causerId: string,
    targetId: string,
    attackId: number,
    skillLevel: number,
    dynamicFlatOverride?: number,
    dynamicScaleOverride?: number,
  ) => void;
  readonly applyHeal: (causerId: string, targetId: string, amount: number) => void;
  readonly addShield: (causerId: string, targetId: string, amount: number, isTeam: boolean) => void;
  readonly addEnergy: (actorId: string, amount: number) => void;
  readonly addPermanentLiquid: (actorId: string, amount: number) => void;
  readonly reduceSkillCooldown: (actorId: string, skillOrType: string, amountSec: number) => void;
  readonly modifyScsAttackCooldown?: (
    actorId: string,
    isMultiply: boolean,
    onceOnly: boolean,
    value: number,
  ) => boolean;
  readonly modifySkillCooldownConfig?: (
    actorId: string,
    skillTypeOrId: string,
    mode: number,
    delta: number,
  ) => void;
  readonly removeSkillCooldownConfig?: (
    actorId: string,
    skillTypeOrId: string,
    mode: number,
    delta: number,
  ) => void;
  readonly applyAbnormalControl?: (
    sourceId: string,
    targetId: string,
    controlType: string,
    durationSec: number,
  ) => void;
  readonly applyTimeDilation?: (actorId: string, type: number, durationSec: number) => void;
  readonly onDepotModified?: (
    actorId: string,
    depotId: number,
    opType: number,
    delta: number,
    isSet?: boolean,
  ) => void;
  readonly onTaskLayerChanged?: (actorId: string) => void;
  readonly onAffixEvent?: () => void;
  readonly onAffixTrace?: (entry: AffixTraceEntry) => void;
}

export interface AffixTraceEntry {
  readonly ownerId: string;
  readonly affixId: string;
  readonly atomId: string;
  readonly branchIndex: number;
  readonly eventKind: AffixEventKind;
  readonly detail: string;
}

type CompiledToken =
  | { readonly k: 0; readonly val: AffixValue; readonly isNum: boolean; readonly numVal: number }
  | { readonly k: 1; readonly op: number; readonly arity: number }
  | { readonly k: 2; readonly op: number; readonly arity: number };

interface CompiledBranch {
  readonly cond: readonly CompiledToken[];
  readonly beh: readonly CompiledToken[];
  readonly cdKey: string;
}

function compileRpnTokens(tokens: readonly RpnToken[]): readonly CompiledToken[] {
  const out: CompiledToken[] = new Array<CompiledToken>(tokens.length);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === null) {
      out[i] = { k: 0, val: ABSENT_VAL, isNum: false, numVal: 0 };
    } else if (typeof tok === 'number') {
      const finiteVal = Number.isFinite(tok) ? tok : 0;
      out[i] = {
        k: 0,
        val: Object.freeze({ kind: 'num' as const, v: finiteVal }),
        isNum: true,
        numVal: finiteVal,
      };
    } else if (typeof tok === 'string') {
      out[i] = { k: 0, val: strVal(tok), isNum: false, numVal: 0 };
    } else if (Array.isArray(tok)) {
      const op = typeof tok[0] === 'number' ? tok[0] : Number(tok[0]);
      const arity = tok[1] ?? 0;
      out[i] = op < 0 ? { k: 1, op, arity } : { k: 2, op, arity };
    } else {
      out[i] = { k: 0, val: ABSENT_VAL, isNum: false, numVal: 0 };
    }
  }
  return out;
}

interface NewValueGuard {
  readonly op: number;
  readonly threshold: number;
  readonly vsOld: boolean;
}

function passesNewValueGuard(
  nvg: NewValueGuard,
  newVal: number,
  oldVal: number,
): boolean {
  const rhs = nvg.vsOld ? oldVal : nvg.threshold;
  switch (nvg.op) {
    case -11:
      return newVal <= rhs;
    case -10:
      return newVal >= rhs;
    case -8:
      return newVal < rhs;
    case -7:
      return newVal > rhs;
    case -9:
      return Math.abs(newVal - rhs) <= 1e-6;
    default:
      return true;
  }
}

function isCmpOp(op: number): boolean {
  return op === -11 || op === -10 || op === -9 || op === -8 || op === -7;
}

function extractNewValueGuard(atomIr: AffixAtomIr): NewValueGuard | null {
  if (atomIr.b.length !== 1) return null;
  const cond = atomIr.b[0]!.cond;
  if (cond.length < 4) return null;
  if (cond[0] !== 'NewValue') return null;
  const t1 = cond[1];
  if (!Array.isArray(t1) || t1[0] !== 4 || t1[1] !== 1) return null;

  // Exact 5-token: ["NewValue", [4,1], "OldValue", [4,1], [cmpOp, 2]]
  if (cond.length === 5 && cond[2] === 'OldValue') {
    const t3 = cond[3];
    const t4 = cond[4];
    if (
      Array.isArray(t3) &&
      t3[0] === 4 &&
      t3[1] === 1 &&
      Array.isArray(t4) &&
      t4[1] === 2 &&
      typeof t4[0] === 'number' &&
      isCmpOp(t4[0])
    ) {
      return { op: t4[0], threshold: 0, vsOld: true };
    }
    return null;
  }

  // Prefix: ["NewValue", [4,1], C, [cmpOp, 2]]
  const t2 = cond[2];
  const t3 = cond[3];
  if (
    typeof t2 !== 'number' ||
    !Number.isFinite(t2) ||
    !Array.isArray(t3) ||
    t3[1] !== 2 ||
    typeof t3[0] !== 'number' ||
    !isCmpOp(t3[0])
  ) {
    return null;
  }
  const cmpOp = t3[0];
  if (cond.length === 4) {
    return { op: cmpOp, threshold: t2, vsOld: false };
  }

  // Conjunctive form: ["NewValue",[4,1],C,[cmpOp,2], <pure RHS>, [-5,2]]
  const last = cond[cond.length - 1];
  if (!Array.isArray(last) || last[0] !== -5 || last[1] !== 2) return null;
  let stackDepth = 0;
  for (let i = 4; i < cond.length - 1; i++) {
    const tok = cond[i];
    if (Array.isArray(tok)) {
      const op = typeof tok[0] === 'number' ? tok[0] : Number(tok[0]);
      const arity = tok[1] ?? 0;
      if (op >= 30000 || op === 20005) return null;
      stackDepth -= arity;
      if (stackDepth < 0) return null;
      stackDepth += 1;
    } else {
      stackDepth += 1;
    }
  }
  if (stackDepth !== 1) return null;
  return { op: cmpOp, threshold: t2, vsOld: false };
}

interface RegisteredAtom {
  readonly ownerId: string;
  readonly ownerVal: AffixValue;
  readonly affixId: string;
  readonly atomId: string;
  readonly ir: AffixAtomIr;
  readonly compiledTrigger: readonly CompiledToken[];
  readonly compiledBranches: readonly CompiledBranch[];
  readonly listenedEvents: readonly AffixEventKind[];
  /** Lossless O(1) trigger guard: true when the trigger can ONLY match if ev.sourceId === ownerId. */
  readonly ownerSourceOnly: boolean;
  /** Lossless O(1) damageId filter for simple 10018/10021 triggers. */
  readonly requiredDamageIds: ReadonlySet<number> | null;
  /** Lossless O(1) fast-path for simple 10043/10056 depot triggers (bypasses evalTokens completely!). */
  readonly simpleDepotGuard: { readonly kind: 'DepotCountChanged' | 'DepotEnergyChanged'; readonly targetMustBeOwner: boolean; readonly requiredDepotId: number | null } | null;
  /** Lossless O(1) fast-path for simple 10008/10009/10010/10033/10034 buff triggers (bypasses evalTokens!). */
  readonly simpleBuffGuard: {
    readonly kind: 'AcquireBuff' | 'BuffExpire' | 'BuffRemoved';
    readonly checkSourceIsOwner: boolean;
    readonly checkTargetIsOwner: boolean;
    readonly requiredBuffId: number | null;
  } | null;
  /** Lossless O(1) precondition on ev.newValue (e.g. Ashley 43045 NewValue <= 0.2). */
  readonly newValueGuard: NewValueGuard | null;
}

const OWNER_SOURCE_ARG0_OPS: ReadonlySet<number> = new Set([
  10001, 10004, 10006, 10011, 10023, 11001, 11006,
]);

function extractTriggerFastGuard(tokens: readonly RpnToken[]): {
  readonly ownerSourceOnly: boolean;
  readonly requiredDamageIds: ReadonlySet<number> | null;
  readonly simpleDepotGuard: RegisteredAtom['simpleDepotGuard'];
  readonly simpleBuffGuard: RegisteredAtom['simpleBuffGuard'];
} {
  if (tokens.length === 0) {
    return { ownerSourceOnly: false, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
  }
  const last = tokens[tokens.length - 1];
  if (!Array.isArray(last) || last.length !== 2) {
    return { ownerSourceOnly: false, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
  }
  const op = typeof last[0] === 'number' ? last[0] : Number(last[0]);
  const arity = last[1];
  if ((op === 10008 || op === 10009 || op === 10010 || op === 10033) && tokens.length === arity + 1 && arity >= 1 && arity <= 2) {
    const t0 = tokens[0];
    const targetIsOwner = Array.isArray(t0) && t0[0] === 1 && t0[1] === 0;
    const t1 = arity >= 2 ? tokens[1] : null;
    if ((targetIsOwner || t0 === null) && (t1 === null || typeof t1 === 'number')) {
      const kind: 'AcquireBuff' | 'BuffExpire' | 'BuffRemoved' =
        op === 10008 ? 'AcquireBuff' : op === 10010 ? 'BuffRemoved' : 'BuffExpire';
      return {
        ownerSourceOnly: false,
        requiredDamageIds: null,
        simpleDepotGuard: null,
        simpleBuffGuard: {
          kind,
          checkSourceIsOwner: false,
          checkTargetIsOwner: targetIsOwner,
          requiredBuffId: typeof t1 === 'number' ? Math.trunc(t1) : null,
        },
      };
    }
  }
  if (op === 10034 && tokens.length === arity + 1 && arity >= 1 && arity <= 3) {
    const t0 = tokens[0];
    const srcIsOwner = Array.isArray(t0) && t0[0] === 1 && t0[1] === 0;
    const t1Ok = arity < 2 || !Array.isArray(tokens[1]);
    const t2 = arity >= 3 ? tokens[2] : null;
    if ((srcIsOwner || t0 === null) && t1Ok && (t2 === null || typeof t2 === 'number')) {
      return {
        ownerSourceOnly: false,
        requiredDamageIds: null,
        simpleDepotGuard: null,
        simpleBuffGuard: {
          kind: 'AcquireBuff',
          checkSourceIsOwner: srcIsOwner,
          checkTargetIsOwner: false,
          requiredBuffId: typeof t2 === 'number' ? Math.trunc(t2) : null,
        },
      };
    }
  }
  if ((op === 10043 || op === 10056) && tokens.length === arity + 1 && arity >= 1 && arity <= 3) {
    const t0 = tokens[0];
    const targetMustBeOwner = Array.isArray(t0) && t0[0] === 1 && t0[1] === 0;
    if (targetMustBeOwner || t0 === null) {
      const depotTok = arity >= 3 ? tokens[2] : tokens[1];
      if (depotTok === null || depotTok === undefined || typeof depotTok === 'number') {
        const middleOk = arity < 3 || !Array.isArray(tokens[1]);
        if (middleOk) {
          return {
            ownerSourceOnly: false,
            requiredDamageIds: null,
            simpleDepotGuard: {
              kind: op === 10043 ? 'DepotCountChanged' : 'DepotEnergyChanged',
              targetMustBeOwner,
              requiredDepotId: typeof depotTok === 'number' ? Math.trunc(depotTok) : null,
            },
            simpleBuffGuard: null,
          };
        }
      }
    }
  }
  if (op === 10018 || op === 10021 || op === 10022) {
    if (tokens.length - 1 !== arity) {
      return { ownerSourceOnly: false, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
    }
    const dmgIds = new Set<number>();
    for (let i = 0; i < arity; i++) {
      const t = tokens[i];
      if (typeof t === 'number') {
        dmgIds.add(Math.trunc(t));
      } else if (t !== null) {
        return { ownerSourceOnly: false, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
      }
    }
    return {
      ownerSourceOnly: true,
      requiredDamageIds: dmgIds.size > 0 ? dmgIds : null,
      simpleDepotGuard: null,
      simpleBuffGuard: null,
    };
  }
  if (OWNER_SOURCE_ARG0_OPS.has(op) && arity >= 1 && tokens.length === arity + 1) {
    const first = tokens[0];
    if (Array.isArray(first) && first[0] === 1 && first[1] === 0) {
      let simpleRest = true;
      for (let i = 1; i < arity; i++) {
        if (Array.isArray(tokens[i])) {
          simpleRest = false;
          break;
        }
      }
      if (simpleRest) {
        return { ownerSourceOnly: true, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
      }
    }
  }
  return { ownerSourceOnly: false, requiredDamageIds: null, simpleDepotGuard: null, simpleBuffGuard: null };
}

const TRIGGER_OP_TO_EVENT: Readonly<Record<number, readonly AffixEventKind[]>> = {
  10000: ['Once'],
  10001: ['DealDamage'],
  10002: ['ReceiveDamage'],
  10003: ['Timer'],
  10004: ['HitTarget'],
  10005: ['WasHit'],
  10006: ['CritHit'],
  10007: ['Parry'],
  10008: ['AcquireBuff'],
  10009: ['BuffExpire'],
  10010: ['BuffRemoved'],
  10011: ['ActiveSkill'],
  10012: ['KillMonster'],
  10015: ['ApplyHeal'],
  10016: ['ApplyStun'],
  10018: ['DealDamage'],
  10021: ['DealDamage'],
  10022: ['DealDamage'],
  10023: ['CloseSkill'],
  10024: ['AbnormalEnterFinalState'],
  10030: ['ReceiveHeal'],
  10031: ['OnPerfectDodge'],
  10033: ['BuffExpire'],
  10034: ['AcquireBuff'],
  10037: ['CustomTriggerAffix'],
  10039: ['AbnCriticalHit'],
  10040: ['ShieldAdded'],
  10041: ['AttributeChanged'],
  10042: ['BlackboardValueChanged'],
  10043: ['DepotCountChanged'],
  10044: ['StunWeakSwitch'],
  10045: ['AffixTimerReached'],
  10046: ['BeStunned'],
  10047: ['BuffDotSettle'],
  10049: ['CharacterStageChanged'],
  10051: ['ShieldApplied'],
  10053: ['TractionApplied'],
  10054: ['TeamStaminaChanged'],
  10055: ['ClashWindowTriggered'],
  10056: ['DepotEnergyChanged'],
  10027: ['InTransformation'],
  10028: ['OutTransformation'],
  11001: ['Immediate_DealDamage'],
  11002: ['Immediate_ReceiveDamage'],
  11003: ['Immediate_ReceiveHeal'],
  11006: ['Immediate_CritHit'],
};

function extractListenedEvents(triggerTokens: readonly RpnToken[]): AffixEventKind[] {
  const out = new Set<AffixEventKind>();
  for (let i = 0; i < triggerTokens.length; i++) {
    const tok = triggerTokens[i];
    if (Array.isArray(tok) && tok.length === 2) {
      const op = typeof tok[0] === 'number' ? tok[0] : Number(tok[0]);
      const kinds = Number.isFinite(op) ? TRIGGER_OP_TO_EVENT[op] : undefined;
      if (kinds) {
        for (const k of kinds) out.add(k);
      }
    }
  }
  return Array.from(out);
}

/**
 * Pure standalone RPN evaluator for unit-testing built-in math/logic precedence
 * (including the verified '&' == '|' left-associative quirk) without a full runtime host.
 */
export function evaluatePureRpnExpression(tokens: readonly RpnToken[]): number {
  const stack: AffixValue[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === null) {
      stack.push(ABSENT_VAL);
    } else if (typeof tok === 'number') {
      stack.push(numVal(tok));
    } else if (typeof tok === 'string') {
      stack.push(strVal(tok));
    } else if (Array.isArray(tok)) {
      const [rawOp, arity] = tok;
      const op = typeof rawOp === 'number' ? rawOp : Number(rawOp);
      const args = stack.splice(Math.max(0, stack.length - arity), arity);
      stack.push(evalBuiltinNegOp(op, args));
    }
  }
  return stack.length > 0 ? asNum(stack[stack.length - 1]!) : 0;
}

function evalBuiltinNegOp(
  op: number,
  args: readonly AffixValue[],
  makeNum: (v: number) => AffixValue = numVal,
): AffixValue {
  const a = args[0] ?? ZERO_VAL;
  const b = args[1] ?? ZERO_VAL;
  switch (op) {
    case -1:
      return makeNum(asNum(a) + asNum(b));
    case -2:
      return makeNum(asNum(a) - asNum(b));
    case -3:
      return makeNum(asNum(a) * asNum(b));
    case -4: {
      const denom = asNum(b);
      return denom === 0 ? ZERO_VAL : makeNum(asNum(a) / denom);
    }
    case -5:
      return asBool(a) && asBool(b) ? ONE_VAL : ZERO_VAL;
    case -6:
      return asBool(a) || asBool(b) ? ONE_VAL : ZERO_VAL;
    case -7:
      return asNum(a) > asNum(b) ? ONE_VAL : ZERO_VAL;
    case -8:
      return asNum(a) < asNum(b) ? ONE_VAL : ZERO_VAL;
    case -9:
      return valsEqual(a, b) ? ONE_VAL : ZERO_VAL;
    case -10:
      return asNum(a) >= asNum(b) ? ONE_VAL : ZERO_VAL;
    case -11:
      return asNum(a) <= asNum(b) ? ONE_VAL : ZERO_VAL;
    case -12: {
      let m = Number.POSITIVE_INFINITY;
      for (let i = 0; i < args.length; i++) {
        const v = asNum(args[i]!);
        if (v < m) m = v;
      }
      return makeNum(m);
    }
    case -13: {
      let m = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < args.length; i++) {
        const v = asNum(args[i]!);
        if (v > m) m = v;
      }
      return makeNum(m);
    }
    case -14:
      return asBool(a) ? ZERO_VAL : ONE_VAL;
    case -15:
      return makeNum(-asNum(a));
    case -16:
      return valsEqual(a, b) ? ZERO_VAL : ONE_VAL;
    case -17:
      return makeNum(Math.floor(asNum(a)));
    case -18:
      return makeNum(Math.ceil(asNum(a)));
    case -19:
      return makeNum(Math.round(asNum(a)));
    default:
      return ABSENT_VAL;
  }
}

interface PeriodicTimerEntry {
  readonly atom: RegisteredAtom;
  readonly intervalSec: number;
  nextFireSec: number;
}

interface NamedAffixTimer {
  readonly ownerId: string;
  readonly key: string;
  endCombatSec: number;
}

interface PropertyWatcherState {
  overrideValue?: number;
  overridePriority: number;
  min?: number;
  max?: number;
}

interface CompiledAtomTemplate {
  readonly listenedEvents: readonly AffixEventKind[];
  readonly guard: ReturnType<typeof extractTriggerFastGuard>;
  readonly compiledTrigger: readonly CompiledToken[];
  readonly compiledBranchConds: readonly (readonly CompiledToken[])[];
  readonly compiledBranchBehs: readonly (readonly CompiledToken[])[];
  readonly newValueGuard: NewValueGuard | null;
}

const COMPILED_ATOM_TEMPLATE_CACHE = new WeakMap<AffixAtomIr, CompiledAtomTemplate>();

function getCompiledAtomTemplate(atomIr: AffixAtomIr): CompiledAtomTemplate {
  let tpl = COMPILED_ATOM_TEMPLATE_CACHE.get(atomIr);
  if (tpl) return tpl;
  const listenedEvents = extractListenedEvents(atomIr.t);
  const guard = extractTriggerFastGuard(atomIr.t);
  const compiledTrigger = compileRpnTokens(atomIr.t);
  const nBr = atomIr.b.length;
  const compiledBranchConds: (readonly CompiledToken[])[] = new Array<readonly CompiledToken[]>(nBr);
  const compiledBranchBehs: (readonly CompiledToken[])[] = new Array<readonly CompiledToken[]>(nBr);
  for (let bi = 0; bi < nBr; bi++) {
    const br = atomIr.b[bi]!;
    compiledBranchConds[bi] = compileRpnTokens(br.cond);
    compiledBranchBehs[bi] = compileRpnTokens(br.beh);
  }
  tpl = {
    listenedEvents,
    guard,
    compiledTrigger,
    compiledBranchConds,
    compiledBranchBehs,
    newValueGuard: extractNewValueGuard(atomIr),
  };
  COMPILED_ATOM_TEMPLATE_CACHE.set(atomIr, tpl);
  return tpl;
}

export class AffixVm {
  private readonly ir: AffixIrPack;
  private readonly atomsByEvent: Map<AffixEventKind, RegisteredAtom[]> = new Map();
  private readonly activeAffixesByActor: Map<string, Set<string>> = new Map();
  private readonly blackboards: Map<string, Map<string, number>> = new Map();
  private readonly depots: Map<string, Map<number, { count: number; energy: number; _f64?: Float64Array }>> = new Map();
  private readonly taskLayers: Map<string, Map<number, boolean>> = new Map();
  private readonly propertyWatchers: Map<string, Map<string, PropertyWatcherState>> = new Map();
  private singleWatcherActorId: string | null = null;
  private lastDepotActorId: string = '';
  private lastDepotId: number = -1;
  private lastDepotEntry: { count: number; energy: number; _f64?: Float64Array } | null = null;
  private energyDepotListeners: RegisteredAtom[] | null = null;
  private countDepotListeners: RegisteredAtom[] | null = null;
  private readonly skillTags: Set<string> = new Set();
  private readonly atomCooldownReadySec: Map<string, number> = new Map();
  private readonly periodicTimers: PeriodicTimerEntry[] = [];
  private readonly namedTimers: Map<string, NamedAffixTimer> = new Map();
  private readonly dynamicAttackAdds: Map<string, number> = new Map();
  private readonly dynamicAttackScales: Map<string, number> = new Map();
  private readonly issues: ValidationIssue[] = [];
  private readonly reportedUnimplementedOps: Set<string> = new Set();
  private recursionDepth: number = 0;
  private frameDispatchCount: number = 0;
  private guardAborted: boolean = false;
  private behaviorEvalDepth: number = 0;
  private flushDepth: number = 0;
  private deferredEvents: AffixEventContext[] = [];
  private readonly deferredFreePool: AffixEventContext[][] = [];
  private readonly reusableApplyBuffReq: {
    targetId: string;
    sourceId: string;
    buffId: number;
    count: number;
    overrideDurationMs: number;
    sourceAttrs: AttributeGraph | null;
    targetAttrs: AttributeGraph | null;
    combatSec: number;
  } = {
    targetId: '',
    sourceId: '',
    buffId: 0,
    count: 1,
    overrideDurationMs: 0,
    sourceAttrs: null,
    targetAttrs: null,
    combatSec: 0,
  };
  private evalDepth: number = 0;
  private readonly evalStacks: AffixValue[][] = [];
  private readonly evalTagStacks: Uint8Array[] = [];
  private readonly evalNumStacks: Float64Array[] = [];
  private readonly evalArgBufsByArity: AffixValue[][][] = [];
  private readonly evalNumPools: { kind: 'num'; v: number }[][] = [];
  private readonly evalNumCursors: number[] = [];
  private readonly evalNumMakers: ((v: number) => AffixValue)[] = [];
  private readonly pendingCdHolders: { maxCdMs: number }[] = [];
  private cachedRosterIdsRef: readonly string[] | null = null;
  private cachedRosterActorsVal: AffixValue | null = null;
  private cachedEnemyIdsRef: readonly string[] | null = null;
  private cachedEnemyActorsVal: AffixValue | null = null;
  private readonly cachedTeammatesByOwner: Map<string, AffixValue> = new Map();
  private readonly cachedSingleActorVals: Map<string, AffixValue> = new Map();
  private readonly cachedStrVals: Map<string, AffixValue> = new Map();
  private branchEvalDepth: number = 0;
  private depotNotifyDepth: number = 0;
  private readonly depotEventPool: {
    kind: AffixEventKind;
    sourceId?: string;
    targetId?: string;
    depotId?: number;
    oldValue?: number;
    newValue?: number;
  }[] = [];
  private secondaryEventCursor: number = 0;
  private readonly secondaryEventPool: {
    kind: AffixEventKind;
    sourceId?: string;
    targetId?: string;
    buffId?: number;
    depotId?: number;
    blackboardKey?: string;
    attributeName?: string;
    oldValue?: number;
    newValue?: number;
  }[] = [];
  private readonly namedTimerScratch: [string, NamedAffixTimer][] = [];
  private readonly conditionalAttrState: Map<
    string,
    { readonly targetId: string; readonly attr: string; value: number }[]
  > = new Map();
  private readonly conditionalCdState: Map<
    string,
    { readonly actorId: string; readonly skillTypeOrId: string; readonly mode: number; readonly delta: number }[]
  > = new Map();

  constructor(ir: AffixIrPack) {
    this.ir = ir;
    const preDepth = AFFIX_VM_LIMITS.maxRecursionDepth + 4;
    for (let d = 0; d < preDepth; d++) {
      this.evalStacks[d] = new Array<AffixValue>(32);
      this.evalTagStacks[d] = new Uint8Array(32);
      this.evalNumStacks[d] = new Float64Array(32);
      const arityTable: AffixValue[][] = new Array<AffixValue[]>(9);
      for (let a = 0; a <= 8; a++) {
        arityTable[a] = new Array<AffixValue>(a);
      }
      this.evalArgBufsByArity[d] = arityTable;
      const numPool: { kind: 'num'; v: number }[] = new Array<{ kind: 'num'; v: number }>(16);
      for (let k = 0; k < 16; k++) {
        numPool[k] = { kind: 'num', v: 0 };
      }
      this.evalNumPools[d] = numPool;
      this.evalNumCursors[d] = 0;
      const depthIdx = d;
      this.evalNumMakers[d] = (v: number): AffixValue => this.allocEvalNum(depthIdx, v);
      this.pendingCdHolders[d] = { maxCdMs: -1 };
      this.depotEventPool[d] = { kind: 'DepotEnergyChanged' };
    }
    for (let i = 0; i < 64; i++) {
      this.secondaryEventPool[i] = { kind: 'AcquireBuff' };
    }
  }

  private getSingleActorVal(id: string): AffixValue {
    let v = this.cachedSingleActorVals.get(id);
    if (v === undefined) {
      v = singleActorVal(id);
      this.cachedSingleActorVals.set(id, v);
    }
    return v;
  }

  private getStrVal(s: string): AffixValue {
    let v = this.cachedStrVals.get(s);
    if (v === undefined) {
      v = strVal(s);
      if (this.cachedStrVals.size < 256) {
        this.cachedStrVals.set(s, v);
      }
    }
    return v;
  }

  getIssues(): readonly ValidationIssue[] {
    return this.issues;
  }

  isGuardAborted(): boolean {
    return this.guardAborted;
  }

  beginFrame(): void {
    this.frameDispatchCount = 0;
  }

  /** Reset mutable runtime state while keeping compiled atom subscriptions (for Monte Carlo reuse). */
  resetRunState(): void {
    this.blackboards.clear();
    this.depots.clear();
    this.taskLayers.clear();
    this.propertyWatchers.clear();
    this.singleWatcherActorId = null;
    this.lastDepotActorId = '';
    this.lastDepotId = -1;
    this.lastDepotEntry = null;
    this.skillTags.clear();
    this.atomCooldownReadySec.clear();
    this.namedTimers.clear();
    this.dynamicAttackAdds.clear();
    this.dynamicAttackScales.clear();
    this.conditionalAttrState.clear();
    this.conditionalCdState.clear();
    this.issues.length = 0;
    this.reportedUnimplementedOps.clear();
    this.recursionDepth = 0;
    this.frameDispatchCount = 0;
    this.guardAborted = false;
    this.behaviorEvalDepth = 0;
    this.flushDepth = 0;
    this.deferredEvents.length = 0;
    this.evalDepth = 0;
    this.branchEvalDepth = 0;
    this.depotNotifyDepth = 0;
    this.secondaryEventCursor = 0;
    this.cachedRosterIdsRef = null;
    this.cachedRosterActorsVal = null;
    this.cachedEnemyIdsRef = null;
    this.cachedEnemyActorsVal = null;
    this.cachedTeammatesByOwner.clear();
    for (let i = 0; i < this.periodicTimers.length; i++) {
      const pt = this.periodicTimers[i]!;
      pt.nextFireSec = pt.intervalSec;
    }
  }

  /**
   * Register an Affix ID (and all of its compiled atoms) onto an owning actor.
   */
  registerActorAffix(ownerId: string, affixId: string): void {
    let set = this.activeAffixesByActor.get(ownerId);
    if (!set) {
      set = new Set();
      this.activeAffixesByActor.set(ownerId, set);
    }
    if (set.has(affixId)) return;
    set.add(affixId);

    const atomIds = this.ir.affixes[affixId];
    if (!atomIds) {
      this.issues.push({
        severity: 'warning',
        code: 'MISSING_AFFIX_REF',
        message: `Affix ${affixId} for actor ${ownerId} not found in AffixIR`,
      });
      return;
    }

    for (const atomId of atomIds) {
      const atomIr = this.ir.atoms[atomId];
      if (!atomIr) continue;
      this.registerCustomAtom(ownerId, affixId, atomId, atomIr);
    }
  }

  /** Register a custom/synthetic AffixAtomIr directly (useful for targeted unit tests). */
  registerCustomAtom(
    ownerId: string,
    affixId: string,
    atomId: string,
    atomIr: AffixAtomIr,
  ): void {
    let set = this.activeAffixesByActor.get(ownerId);
    if (!set) {
      set = new Set();
      this.activeAffixesByActor.set(ownerId, set);
    }
    set.add(affixId);

    const tpl = getCompiledAtomTemplate(atomIr);
    const listenedEvents = tpl.listenedEvents;
    const guard = tpl.guard;
    const compiledTrigger = tpl.compiledTrigger;
    const nBr = atomIr.b.length;
    const compiledBranches: CompiledBranch[] = new Array<CompiledBranch>(nBr);
    for (let bi = 0; bi < nBr; bi++) {
      compiledBranches[bi] = {
        cond: tpl.compiledBranchConds[bi]!,
        beh: tpl.compiledBranchBehs[bi]!,
        cdKey: `${ownerId}:${atomId}:${bi}`,
      };
    }
    const reg: RegisteredAtom = {
      ownerId,
      ownerVal: singleActorVal(ownerId),
      affixId,
      atomId,
      ir: atomIr,
      compiledTrigger,
      compiledBranches,
      listenedEvents,
      ownerSourceOnly: guard.ownerSourceOnly,
      requiredDamageIds: guard.requiredDamageIds,
      simpleDepotGuard: guard.simpleDepotGuard,
      simpleBuffGuard: guard.simpleBuffGuard,
      newValueGuard: tpl.newValueGuard,
    };
    for (const kind of listenedEvents) {
      let bucket = this.atomsByEvent.get(kind);
      if (!bucket) {
        bucket = [];
        this.atomsByEvent.set(kind, bucket);
      }
      bucket.push(reg);
      if (kind === 'DepotEnergyChanged') {
        this.energyDepotListeners = bucket;
      } else if (kind === 'DepotCountChanged') {
        this.countDepotListeners = bucket;
      }
      if (kind === 'Timer') {
        const intervalMs = this.extractTimerIntervalMs(atomIr.t);
        if (intervalMs > 0) {
          this.periodicTimers.push({
            atom: reg,
            intervalSec: intervalMs / 1000,
            nextFireSec: intervalMs / 1000,
          });
        }
      }
    }
  }

  private extractTimerIntervalMs(tokens: readonly RpnToken[]): number {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (Array.isArray(t) && t[0] === 10003 && i > 0) {
        const prev = tokens[i - 1];
        if (typeof prev === 'number' && prev > 0) return prev;
      }
    }
    return 0;
  }

  hasActorAffix(actorId: string, affixId: string): boolean {
    return this.activeAffixesByActor.get(actorId)?.has(affixId) ?? false;
  }

  getBlackboardValue(actorId: string, key: string): number {
    return this.blackboards.get(actorId)?.get(key) ?? 0;
  }

  setBlackboardValue(actorId: string, key: string, value: number): void {
    if (!Number.isFinite(value)) return;
    let map = this.blackboards.get(actorId);
    if (!map) {
      map = new Map();
      this.blackboards.set(actorId, map);
    }
    map.set(key, value);
  }

  getBlackboardSnapshot(): Readonly<Record<string, Readonly<Record<string, number>>>> {
    const out: Record<string, Record<string, number>> = {};
    for (const [aid, map] of this.blackboards.entries()) {
      const inner: Record<string, number> = {};
      for (const [k, v] of map.entries()) inner[k] = v;
      out[aid] = inner;
    }
    return out;
  }

  getDepotState(actorId: string, depotId: number): { readonly count: number; readonly energy: number } {
    const st = this.depots.get(actorId)?.get(depotId);
    if (!st) return EMPTY_DEPOT_STATE;
    if (st._f64) {
      st.count = st._f64[0]!;
      st.energy = st._f64[1]!;
    }
    return st;
  }

  getAllDepotStatesSnapshot(): Readonly<
    Record<string, Readonly<Record<number, { readonly count: number; readonly energy: number }>>>
  > {
    const out: Record<string, Record<number, { count: number; energy: number }>> = {};
    for (const [aid, map] of this.depots.entries()) {
      if (map.size === 0) continue;
      const inner: Record<number, { count: number; energy: number }> = {};
      for (const [did, st] of map.entries()) {
        const cnt = st._f64 ? st._f64[0]! : st.count;
        const eng = st._f64 ? st._f64[1]! : st.energy;
        inner[did] = { count: cnt, energy: eng };
      }
      out[aid] = inner;
    }
    return out;
  }

  seedDepotState(actorId: string, depotId: number, count: number, energy: number): void {
    let map = this.depots.get(actorId);
    if (!map) {
      map = new Map();
      this.depots.set(actorId, map);
    }
    const f64 = new Float64Array(2);
    f64[0] = count;
    f64[1] = energy;
    map.set(depotId, { count, energy, _f64: f64 });
  }

  getTaskLayerEnabled(actorId: string, layerId: number): boolean {
    return this.taskLayers.get(actorId)?.get(layerId) ?? false;
  }

  getExplicitTaskLayer(actorId: string, layerId: number): boolean | undefined {
    return this.taskLayers.get(actorId)?.get(layerId);
  }

  /**
   * Read a numeric property watcher value modified by Opcode 30032
   * (SetPropertyWatcherNumericValue), applying override priority and min/max bounds.
   */
  getWatchedPropertyNumber(actorId: string, propName: string, fallback: number): number {
    const pwSize = this.propertyWatchers.size;
    if (pwSize === 0) return fallback;
    if (pwSize === 1 && this.singleWatcherActorId !== actorId) return fallback;
    const st = this.propertyWatchers.get(actorId)?.get(propName);
    if (!st) return fallback;
    let val = st.overrideValue !== undefined ? st.overrideValue : fallback;
    if (st.min !== undefined && val < st.min) val = st.min;
    if (st.max !== undefined && val > st.max) val = st.max;
    return val;
  }

  /**
   * Check whether a skill task's TaskEnableID layer is enabled for an actor:
   * explicit 30022 override wins; otherwise base layers (<1000, e.g. 10) default true,
   * while upgrade/constellation layers (>=1000, e.g. 150201) default false.
   */
  isTaskLayerEnabled(actorId: string, layerId: number | undefined): boolean {
    if (layerId === undefined || layerId <= 0) return true;
    const explicit = this.taskLayers.get(actorId)?.get(layerId);
    if (explicit !== undefined) return explicit;
    return layerId < 1000;
  }

  hasActiveTimers(): boolean {
    return this.periodicTimers.length > 0 || this.namedTimers.size > 0;
  }

  hasListeners(kind: AffixEventKind): boolean {
    const bucket = this.atomsByEvent.get(kind);
    return bucket !== undefined && bucket.length > 0;
  }

  /** Advance Clock 1 periodic (10003) and named (30008 -> 10045) affix timers. */
  tickTimers(host: AffixRuntimeHost): void {
    if (this.periodicTimers.length > 0) {
      for (let i = 0; i < this.periodicTimers.length; i++) {
        const pt = this.periodicTimers[i]!;
        if (host.combatSec >= pt.nextFireSec - 1e-7) {
          pt.nextFireSec = host.combatSec + pt.intervalSec;
          this.executeAtomBranches(pt.atom, { kind: 'Timer', sourceId: pt.atom.ownerId }, host);
        }
      }
    }
    if (this.namedTimers.size > 0) {
      const scratch = this.namedTimerScratch;
      scratch.length = 0;
      for (const entry of this.namedTimers.entries()) {
        scratch.push(entry);
      }
      for (let i = 0; i < scratch.length; i++) {
        const pair = scratch[i]!;
        const mapKey = pair[0];
        const entry = pair[1];
        if (host.combatSec >= entry.endCombatSec - 1e-7) {
          this.namedTimers.delete(mapKey);
          this.dispatchEvent(
            { kind: 'AffixTimerReached', sourceId: entry.ownerId, timerKey: entry.key },
            host,
          );
        }
      }
      scratch.length = 0;
    }
  }

  /**
   * Dispatch either a synchronous 11xxx interceptor or a 10xxx combat event.
   * Respects recursion depth (32) and per-frame dispatch budget (4,096).
   */
  dispatchEvent(ev: AffixEventContext, host: AffixRuntimeHost): void {
    const bucket = this.atomsByEvent.get(ev.kind);
    if (!bucket || bucket.length === 0 || this.guardAborted) return;

    if (this.recursionDepth >= AFFIX_VM_LIMITS.maxRecursionDepth) {
      this.guardAborted = true;
      this.issues.push({
        severity: 'error',
        code: 'GUARD_AFFIX_RECURSION_EXCEEDED',
        message: `Affix trigger recursion exceeded ${AFFIX_VM_LIMITS.maxRecursionDepth} on event ${ev.kind}`,
      });
      return;
    }

    this.recursionDepth += 1;
    try {
      for (let i = 0; i < bucket.length; i++) {
        if (this.guardAborted) break;
        if (this.frameDispatchCount >= AFFIX_VM_LIMITS.maxEventsPerFrame) {
          this.guardAborted = true;
          this.issues.push({
            severity: 'error',
            code: 'GUARD_FRAME_EVENTS_EXCEEDED',
            message: `Affix per-frame dispatch limit (${AFFIX_VM_LIMITS.maxEventsPerFrame}) exceeded`,
          });
          break;
        }
        const atom = bucket[i]!;
        if (atom.ownerSourceOnly && ev.sourceId !== atom.ownerId) continue;
        if (
          atom.requiredDamageIds !== null &&
          (ev.damageId === undefined || !atom.requiredDamageIds.has(ev.damageId))
        ) {
          continue;
        }
        const sdg = atom.simpleDepotGuard;
        const sbg = atom.simpleBuffGuard;
        if (sdg !== null) {
          if (ev.kind !== sdg.kind) continue;
          if (sdg.targetMustBeOwner && ev.targetId !== atom.ownerId) continue;
          if (sdg.requiredDepotId !== null && ev.depotId !== sdg.requiredDepotId) continue;
        } else if (sbg !== null) {
          if (ev.kind !== sbg.kind) continue;
          if (sbg.checkSourceIsOwner && ev.sourceId !== atom.ownerId) continue;
          if (sbg.checkTargetIsOwner && ev.targetId !== atom.ownerId) continue;
          if (sbg.requiredBuffId !== null && ev.buffId !== sbg.requiredBuffId) continue;
        } else {
          if (!this.evalTokensAsBool(atom.compiledTrigger, atom, ev, host, 'trigger', 0)) continue;
        }

        this.frameDispatchCount += 1;
        this.executeAtomBranches(atom, ev, host);
      }
    } finally {
      this.recursionDepth -= 1;
    }
  }

  private executeAtomBranches(
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
  ): void {
    const nvg = atom.newValueGuard;
    if (nvg !== null && !passesNewValueGuard(nvg, ev.newValue ?? 0, ev.oldValue ?? 0)) {
      return;
    }
    const bDepth = this.branchEvalDepth++;
    let cdHolder = this.pendingCdHolders[bDepth];
    if (!cdHolder) {
      cdHolder = { maxCdMs: -1 };
      this.pendingCdHolders[bDepth] = cdHolder;
    }
    try {
      // Support full 1..5 chained (Condition, Behavior) segments!
      for (let bi = 0; bi < atom.compiledBranches.length; bi++) {
        if (this.guardAborted) break;
        const br = atom.compiledBranches[bi]!;
        cdHolder.maxCdMs = -1;
        if (!this.evalTokensAsBool(br.cond, atom, ev, host, 'cond', bi, cdHolder)) {
          // Revert any stateful ConditionalAddAttribute (30002) previously applied by this branch
          if (this.conditionalAttrState.size > 0) {
            const activeCond = this.conditionalAttrState.get(br.cdKey);
            if (activeCond && activeCond.length > 0) {
              for (let ci = 0; ci < activeCond.length; ci++) {
                const entry = activeCond[ci]!;
                if (entry.value !== 0) {
                  this.applyAttributeDelta(entry.targetId, entry.attr, -entry.value, 'in', host);
                }
              }
              this.conditionalAttrState.delete(br.cdKey);
            }
          }
          if (this.conditionalCdState.size > 0) {
            const activeCd = this.conditionalCdState.get(br.cdKey);
            if (activeCd && activeCd.length > 0) {
              for (let ci = 0; ci < activeCd.length; ci++) {
                const entry = activeCd[ci]!;
                host.removeSkillCooldownConfig?.(entry.actorId, entry.skillTypeOrId, entry.mode, entry.delta);
              }
              this.conditionalCdState.delete(br.cdKey);
            }
          }
          // Condition1 gates Condition2..5 chained follow-ups (verified on 41710/41712, 300190, 162530)
          if (bi === 0) break;
          continue;
        }

        const behNum = this.evalBehaviorTokensAsNum(br.beh, atom, ev, host, bi);
        // Commit CDJudgement (20005) once branch fires
        if (cdHolder.maxCdMs >= 0) {
          this.atomCooldownReadySec.set(br.cdKey, host.combatSec + cdHolder.maxCdMs / 1000);
        }
        host.onAffixEvent?.();
        host.onAffixTrace?.({
          ownerId: atom.ownerId,
          affixId: atom.affixId,
          atomId: atom.atomId,
          branchIndex: bi,
          eventKind: ev.kind,
          detail: `result=${behNum}`,
        });
        this.flushDeferredEvents(host);
      }
    } finally {
      this.branchEvalDepth -= 1;
    }
  }

  private evalBehaviorTokensAsNum(
    tokens: readonly CompiledToken[],
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
    branchIndex: number,
  ): number {
    this.behaviorEvalDepth += 1;
    try {
      return this.evalTokensAsNum(tokens, atom, ev, host, 'beh', branchIndex);
    } finally {
      this.behaviorEvalDepth -= 1;
    }
  }

  private acquireSecondaryEvent(
    kind: AffixEventKind,
    sourceId: string | undefined,
    targetId: string | undefined,
  ): {
    kind: AffixEventKind;
    sourceId?: string;
    targetId?: string;
    buffId?: number;
    depotId?: number;
    blackboardKey?: string;
    attributeName?: string;
    oldValue?: number;
    newValue?: number;
  } {
    const idx = this.secondaryEventCursor++;
    let slot = this.secondaryEventPool[idx];
    if (!slot) {
      slot = { kind };
      this.secondaryEventPool[idx] = slot;
    }
    slot.kind = kind;
    slot.sourceId = sourceId;
    slot.targetId = targetId;
    slot.buffId = undefined;
    slot.depotId = undefined;
    slot.blackboardKey = undefined;
    slot.attributeName = undefined;
    slot.oldValue = undefined;
    slot.newValue = undefined;
    return slot;
  }

  private enqueueOrDispatchSecondary(ev: AffixEventContext, host: AffixRuntimeHost): void {
    if (this.behaviorEvalDepth > 0) {
      this.deferredEvents.push(ev);
    } else {
      this.dispatchEvent(ev, host);
    }
  }

  private flushDeferredEvents(host: AffixRuntimeHost): void {
    if (this.behaviorEvalDepth > 0 || this.deferredEvents.length === 0) return;
    this.flushDepth += 1;
    try {
      while (this.deferredEvents.length > 0 && !this.guardAborted) {
        const batch = this.deferredEvents;
        const nextBuf = this.deferredFreePool.pop() ?? [];
        this.deferredEvents = nextBuf;
        const n = batch.length;
        for (let i = 0; i < n && !this.guardAborted; i++) {
          this.dispatchEvent(batch[i]!, host);
        }
        batch.length = 0;
        this.deferredFreePool.push(batch);
      }
    } finally {
      this.flushDepth -= 1;
      if (this.flushDepth === 0 && this.recursionDepth === 0) {
        this.secondaryEventCursor = 0;
      }
    }
  }

  private recordUnimplementedOpcode(op: number, atom: RegisteredAtom): void {
    const key = `${atom.atomId}:${op}`;
    if (this.reportedUnimplementedOps.has(key)) return;
    this.reportedUnimplementedOps.add(key);
    this.issues.push({
      severity: 'warning',
      code: 'UNIMPLEMENTED_AFFIX_OPCODE',
      message: `Affix ${atom.affixId} atom ${atom.atomId} uses unimplemented opcode ${op}; branch conservatively degraded`,
      path: `affix.${atom.affixId}.atom.${atom.atomId}.op.${op}`,
    });
  }

  private allocEvalNum(depth: number, v: number): AffixValue {
    if (!Number.isFinite(v) || v === 0) return ZERO_VAL;
    if (v === 1) return ONE_VAL;
    if ((v | 0) === v && v >= INT_NUM_MIN && v <= INT_NUM_MAX) {
      return INT_NUM_CACHE[v - INT_NUM_MIN]!;
    }
    let pool = this.evalNumPools[depth];
    if (!pool) {
      pool = [];
      this.evalNumPools[depth] = pool;
    }
    const idx = this.evalNumCursors[depth] ?? 0;
    this.evalNumCursors[depth] = idx + 1;
    let slot = pool[idx];
    if (!slot) {
      slot = { kind: 'num', v };
      pool[idx] = slot;
    } else {
      slot.v = v;
    }
    return slot;
  }

  private evalTokensAsBool(
    tokens: readonly CompiledToken[],
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
    phase: 'trigger' | 'cond' | 'beh',
    branchIndex: number,
    pendingCdHolder?: { maxCdMs: number },
  ): boolean {
    const depth = this.evalDepth++;
    try {
      const sp = this.evalTokensUnboxed(depth, tokens, atom, ev, host, phase, branchIndex, pendingCdHolder);
      if (sp <= 0) return false;
      const top = sp - 1;
      if (this.evalTagStacks[depth]![top] === 0) {
        const nv = this.evalNumStacks[depth]![top]!;
        return nv !== 0 && Number.isFinite(nv);
      }
      return asBool(this.evalStacks[depth]![top]!);
    } finally {
      this.evalDepth -= 1;
    }
  }

  private evalTokensAsNum(
    tokens: readonly CompiledToken[],
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
    phase: 'trigger' | 'cond' | 'beh',
    branchIndex: number,
    pendingCdHolder?: { maxCdMs: number },
  ): number {
    const depth = this.evalDepth++;
    try {
      const sp = this.evalTokensUnboxed(depth, tokens, atom, ev, host, phase, branchIndex, pendingCdHolder);
      if (sp <= 0) return 0;
      const top = sp - 1;
      if (this.evalTagStacks[depth]![top] === 0) {
        return this.evalNumStacks[depth]![top]!;
      }
      return asNum(this.evalStacks[depth]![top]!);
    } finally {
      this.evalDepth -= 1;
    }
  }

  /**
   * Unboxed hybrid RPN stack evaluator:
   * - tagStack[i] === 0 => unboxed IEEE-754 double stored in numStack[i] (0 HeapNumbers!)
   * - tagStack[i] === 1 => boxed AffixValue (absent/str/actors) stored in valStack[i]
   * Returns stack pointer `sp` (0 means degraded/empty -> ZERO_VAL).
   */
  private evalTokensUnboxed(
    depth: number,
    tokens: readonly CompiledToken[],
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
    phase: 'trigger' | 'cond' | 'beh',
    branchIndex: number,
    pendingCdHolder?: { maxCdMs: number },
  ): number {
    const valStack = this.evalStacks[depth]!;
    const tagStack = this.evalTagStacks[depth]!;
    const numStack = this.evalNumStacks[depth]!;
    const arityTable = this.evalArgBufsByArity[depth]!;
    const makeNum = this.evalNumMakers[depth]!;
    this.evalNumCursors[depth] = 0;
    let sp = 0;
    let degraded = false;

    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i]!;
      if (tok.k === 0) {
        if (tok.isNum) {
          tagStack[sp] = 0;
          numStack[sp] = tok.numVal;
        } else {
          tagStack[sp] = 1;
          valStack[sp] = tok.val;
        }
        sp += 1;
      } else if (tok.k === 1) {
        const op = tok.op;
        const arity = tok.arity;
        // Fast unboxed path for binary numeric ops (99%+ of RPN evaluations!)
        if (arity === 2 && sp >= 2 && tagStack[sp - 2] === 0 && tagStack[sp - 1] === 0) {
          const a = numStack[sp - 2]!;
          const b = numStack[sp - 1]!;
          let r = 0;
          switch (op) {
            case -1: r = a + b; break;
            case -2: r = a - b; break;
            case -3: r = a * b; break;
            case -4: r = b === 0 ? 0 : a / b; break;
            case -5: r = (a !== 0 && Number.isFinite(a) && b !== 0 && Number.isFinite(b)) ? 1 : 0; break;
            case -6: r = ((a !== 0 && Number.isFinite(a)) || (b !== 0 && Number.isFinite(b))) ? 1 : 0; break;
            case -7: r = a > b ? 1 : 0; break;
            case -8: r = a < b ? 1 : 0; break;
            case -9: r = Math.abs(a - b) <= 1e-6 ? 1 : 0; break;
            case -10: r = a >= b ? 1 : 0; break;
            case -11: r = a <= b ? 1 : 0; break;
            case -12: r = a < b ? a : b; break;
            case -13: r = a > b ? a : b; break;
            case -16: r = Math.abs(a - b) <= 1e-6 ? 0 : 1; break;
            default: r = Number.NaN; break;
          }
          if (!Number.isNaN(r)) {
            numStack[sp - 2] = Number.isFinite(r) ? r : 0;
            sp -= 1;
            continue;
          }
        } else if (arity === 1 && sp >= 1 && tagStack[sp - 1] === 0) {
          const a = numStack[sp - 1]!;
          if (op === -14) {
            numStack[sp - 1] = a !== 0 && Number.isFinite(a) ? 0 : 1;
            continue;
          } else if (op === -15) {
            numStack[sp - 1] = -a;
            continue;
          } else if (op === -17) {
            numStack[sp - 1] = Math.floor(a);
            continue;
          } else if (op === -18) {
            numStack[sp - 1] = Math.ceil(a);
            continue;
          } else if (op === -19) {
            numStack[sp - 1] = Math.round(a);
            continue;
          }
        }
        // Fallback boxed negative op (absent, strings, actors, or variadic min/max)
        let args: readonly AffixValue[];
        if (arity === 0) {
          args = EMPTY_ARGS;
        } else {
          const start = sp > arity ? sp - arity : 0;
          const count = sp - start;
          let argBuf = arityTable[count];
          if (!argBuf) {
            argBuf = new Array<AffixValue>(count);
            arityTable[count] = argBuf;
          }
          for (let k = 0; k < count; k++) {
            const idx = start + k;
            argBuf[k] = tagStack[idx] === 0 ? this.allocEvalNum(depth, numStack[idx]!) : valStack[idx]!;
          }
          sp = start;
          args = argBuf;
        }
        const negRes = evalBuiltinNegOp(op, args, makeNum);
        if (negRes.kind === 'num') {
          tagStack[sp] = 0;
          numStack[sp] = negRes.v;
        } else {
          tagStack[sp] = 1;
          valStack[sp] = negRes;
        }
        sp += 1;
      } else {
        const op = tok.op;
        const arity = tok.arity;
        // Fast unboxed paths for the hottest positive opcodes (eliminates argBuf + allocEvalNum HeapNumbers!)
        if (arity === 0) {
          if (op === 1) {
            tagStack[sp] = 1;
            valStack[sp] = atom.ownerVal;
            sp += 1;
            continue;
          }
          if (op === 2) {
            tagStack[sp] = 1;
            valStack[sp] = ev.sourceId ? this.getSingleActorVal(ev.sourceId) : EMPTY_ACTORS_VAL;
            sp += 1;
            continue;
          }
          if (op === 3) {
            tagStack[sp] = 1;
            valStack[sp] = ev.targetId ? this.getSingleActorVal(ev.targetId) : EMPTY_ACTORS_VAL;
            sp += 1;
            continue;
          }
          if (op === 5) {
            const roster = host.getTeamRosterIds();
            if (this.cachedRosterIdsRef !== roster) {
              this.cachedRosterIdsRef = roster;
              this.cachedRosterActorsVal = actorsVal(roster);
              this.cachedTeammatesByOwner.clear();
            }
            tagStack[sp] = 1;
            valStack[sp] = this.cachedRosterActorsVal!;
            sp += 1;
            continue;
          }
          if (op === 6) {
            tagStack[sp] = 1;
            valStack[sp] = this.getSingleActorVal(host.getFrontActorId());
            sp += 1;
            continue;
          }
          if (op === 16) {
            const enemies = host.getEnemyIds();
            if (this.cachedEnemyIdsRef !== enemies) {
              this.cachedEnemyIdsRef = enemies;
              this.cachedEnemyActorsVal = actorsVal(enemies);
            }
            tagStack[sp] = 1;
            valStack[sp] = this.cachedEnemyActorsVal!;
            sp += 1;
            continue;
          }
        }
        if (op === 4 && arity === 1 && sp >= 1 && tagStack[sp - 1] === 1) {
          const keyVal = valStack[sp - 1]!;
          if (keyVal.kind === 'str') {
            const k = keyVal.v;
            if (k === 'NewValue') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.newValue ?? 0;
              continue;
            } else if (k === 'OldValue') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.oldValue ?? 0;
              continue;
            } else if (k === 'DamageID') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.damageId ?? 0;
              continue;
            } else if (k === 'DamageValue') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.damageValue ?? 0;
              continue;
            } else if (k === 'BuffID') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.buffId ?? 0;
              continue;
            } else if (k === 'DepotID') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.depotId ?? 0;
              continue;
            } else if (k === 'AttackedCount') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.attackedCount ?? 0;
              continue;
            } else if (k === 'SkillAttackCount') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.skillAttackCount ?? 0;
              continue;
            } else if (k === 'IsCritical') {
              tagStack[sp - 1] = 0;
              numStack[sp - 1] = ev.isCritical ? 1 : 0;
              continue;
            }
          }
        }
        if (op === 20011 && arity >= 2 && sp >= arity) {
          const start = sp - arity;
          const aidVal = tagStack[start] === 1 ? valStack[start]! : ABSENT_VAL;
          const aid = aidVal.kind === 'actors' ? (aidVal.ids[0] ?? atom.ownerId) : (aidVal.kind === 'str' && aidVal.v ? aidVal.v : atom.ownerId);
          const depotIdx = arity >= 3 ? start + 2 : start + 1;
          const depotId = Math.trunc(tagStack[depotIdx] === 0 ? numStack[depotIdx]! : asNum(valStack[depotIdx]!));
          let isEnergy = false;
          if (arity >= 4) {
            const fIdx = start + 3;
            isEnergy = tagStack[fIdx] === 1 && valStack[fIdx]!.kind === 'str' && valStack[fIdx]!.v === 'Energy';
          }
          const st = this.getDepotState(aid, depotId);
          sp = start;
          tagStack[sp] = 0;
          numStack[sp] = isEnergy ? st.energy : st.count;
          sp += 1;
          continue;
        }
        if (op === 20003 && arity === 2 && sp >= 2) {
          const start = sp - 2;
          const a0 = tagStack[start] === 1 ? valStack[start]! : ABSENT_VAL;
          const ids = asActors(a0);
          const buffId = Math.trunc(tagStack[start + 1] === 0 ? numStack[start + 1]! : asNum(valStack[start + 1]!));
          let maxStacks = 0;
          for (let j = 0; j < ids.length; j++) {
            const st = host.buffs.getBuffStacks(ids[j]!, buffId);
            if (st > maxStacks) maxStacks = st;
          }
          sp = start;
          tagStack[sp] = 0;
          numStack[sp] = maxStacks;
          sp += 1;
          continue;
        }
        if (op === 7 && arity === 2 && sp >= 2) {
          const start = sp - 2;
          const a0 = tagStack[start] === 1 ? valStack[start]! : ABSENT_VAL;
          const ids = asActors(a0);
          const key = tagStack[start + 1] === 1 ? asStr(valStack[start + 1]!) : String(numStack[start + 1]!);
          const actorId = ids[0] ?? atom.ownerId;
          sp = start;
          tagStack[sp] = 0;
          numStack[sp] = this.getBlackboardValue(actorId, key);
          sp += 1;
          continue;
        }
        if (op === 30048 && arity >= 3 && sp >= arity) {
          const start = sp - arity;
          const a0 = tagStack[start] === 1 ? valStack[start]! : ABSENT_VAL;
          const ids = asActors(a0);
          const depIdx = arity >= 4 ? start + 2 : start + 1;
          const valIdx = arity >= 4 ? start + 3 : start + 2;
          const depotId = Math.trunc(tagStack[depIdx] === 0 ? numStack[depIdx]! : asNum(valStack[depIdx]!));
          const val = tagStack[valIdx] === 0 ? numStack[valIdx]! : asNum(valStack[valIdx]!);
          const emitDepot = this.hasListeners('DepotEnergyChanged');
          for (let j = 0; j < ids.length; j++) {
            const tid = ids[j]!;
            let map = this.depots.get(tid);
            if (!map) {
              map = new Map();
              this.depots.set(tid, map);
            }
            let cur = map.get(depotId);
            if (!cur) {
              cur = { count: 0, energy: 0 };
              map.set(depotId, cur);
            }
            const oldVal = cur._f64 ? cur._f64[1]! : cur.energy;
            cur.energy = val;
            if (cur._f64) cur._f64[1] = val;
            host.onDepotModified?.(tid, depotId, 0, val, true);
            if (emitDepot && Math.abs(val - oldVal) > 1e-9) {
              const secEv = this.acquireSecondaryEvent('DepotEnergyChanged', atom.ownerId, tid);
              secEv.depotId = depotId;
              secEv.oldValue = oldVal;
              secEv.newValue = val;
              this.enqueueOrDispatchSecondary(secEv, host);
            }
          }
          sp = start;
          tagStack[sp] = 0;
          numStack[sp] = 1;
          sp += 1;
          continue;
        }

        let args: readonly AffixValue[];
        if (arity === 0) {
          args = EMPTY_ARGS;
        } else {
          const start = sp > arity ? sp - arity : 0;
          const count = sp - start;
          let argBuf = arityTable[count];
          if (!argBuf) {
            argBuf = new Array<AffixValue>(count);
            arityTable[count] = argBuf;
          }
          for (let k = 0; k < count; k++) {
            const idx = start + k;
            argBuf[k] = tagStack[idx] === 0 ? this.allocEvalNum(depth, numStack[idx]!) : valStack[idx]!;
          }
          sp = start;
          args = argBuf;
        }
        const res = this.evalPositiveOpcode(
          op,
          args,
          atom,
          ev,
          host,
          phase,
          branchIndex,
          pendingCdHolder,
          depth,
        );
        if (res === null) {
          degraded = true;
          this.recordUnimplementedOpcode(op, atom);
          tagStack[sp] = 1;
          valStack[sp] = ABSENT_VAL;
        } else if (res.kind === 'num') {
          tagStack[sp] = 0;
          numStack[sp] = res.v;
        } else {
          tagStack[sp] = 1;
          valStack[sp] = res;
        }
        sp += 1;
      }
    }

    if (degraded && phase !== 'beh') return 0;
    return sp;
  }

  private matchDamageTriggerFilters(
    args: readonly AffixValue[],
    ev: AffixEventContext,
    actorIdToMatch: string | undefined,
  ): AffixValue {
    const actorFilter = args[0] ?? ABSENT_VAL;
    if (actorFilter.kind !== 'absent') {
      const ids = asActors(actorFilter);
      if (!actorIdToMatch || !ids.includes(actorIdToMatch)) return ZERO_VAL;
    }
    const elemFilter = args[1] ?? ABSENT_VAL;
    if (elemFilter.kind !== 'absent') {
      const wantElem = asStr(elemFilter);
      if (wantElem && ev.element !== wantElem) return ZERO_VAL;
    }
    const calFilter = args[2] ?? ABSENT_VAL;
    if (calFilter.kind !== 'absent') {
      const wantCal = asStr(calFilter);
      if (wantCal && ev.damageCalType !== wantCal) return ZERO_VAL;
    }
    const skillIdFilter = args[3] ?? ABSENT_VAL;
    if (skillIdFilter.kind !== 'absent') {
      const wantSid = asStr(skillIdFilter);
      if (wantSid && ev.skillId !== wantSid) return ZERO_VAL;
    }
    const skillTypeFilter = args[4] ?? ABSENT_VAL;
    if (skillTypeFilter.kind !== 'absent') {
      const wantSt = normalizeSkillTypeAlias(asStr(skillTypeFilter));
      const gotSt = normalizeSkillTypeAlias(ev.skillType ?? '');
      if (wantSt && gotSt !== wantSt) return ZERO_VAL;
    }
    const subTypeFilter = args[5] ?? ABSENT_VAL;
    if (subTypeFilter.kind !== 'absent') {
      const wantSub = asStr(subTypeFilter);
      if (wantSub && ev.damageSubType !== wantSub) return ZERO_VAL;
    }
    return ONE_VAL;
  }

  private evalContextKey(key: string, ev: AffixEventContext, depth: number): AffixValue {
    const mk = this.evalNumMakers[depth]!;
    switch (key) {
      case 'DamageID':
        return mk(ev.damageId ?? 0);
      case 'DamageValue':
        return mk(ev.damageValue ?? 0);
      case 'HealValue':
        return mk(ev.healValue ?? 0);
      case 'ShieldValue':
        return mk(ev.shieldValue ?? 0);
      case 'SkillID':
      case 'SkillKey':
        return ev.skillId ? mk(Number(ev.skillId)) : ZERO_VAL;
      case 'SkillType':
        return this.getStrVal(ev.skillType ?? '');
      case 'DamageCalType':
        return this.getStrVal(ev.damageCalType ?? '');
      case 'DamageSubType':
        return this.getStrVal(ev.damageSubType ?? '');
      case 'AttackedCount':
        return mk(ev.attackedCount ?? 0);
      case 'SkillAttackCount':
        return mk(ev.skillAttackCount ?? 0);
      case 'IsCritical':
        return ev.isCritical ? ONE_VAL : ZERO_VAL;
      case 'Source':
      case 'HitCauser':
        return ev.sourceId ? this.getSingleActorVal(ev.sourceId) : EMPTY_ACTORS_VAL;
      case 'Target':
      case 'HitTarget':
        return ev.targetId ? this.getSingleActorVal(ev.targetId) : EMPTY_ACTORS_VAL;
      case 'BuffID':
        return mk(ev.buffId ?? 0);
      case 'Dot_Damage_AttackInfoBGID':
        return mk(ev.dotDamageId ?? 0);
      case 'Dot_Heal_AttackInfoBGID':
        return mk(ev.dotHealId ?? 0);
      case 'AbnElementType':
      case 'ElementType':
      case 'BloodDamageType':
        return this.getStrVal(ev.element ?? '');
      case 'BlackboardKey':
        return this.getStrVal(ev.blackboardKey ?? '');
      case 'AttributeName':
        return this.getStrVal(ev.attributeName ?? '');
      case 'DepotID':
        return mk(ev.depotId ?? 0);
      case 'OldValue':
        return mk(ev.oldValue ?? 0);
      case 'NewValue':
        return mk(ev.newValue ?? 0);
      default:
        return ZERO_VAL;
    }
  }

  private evalPositiveOpcode(
    op: number,
    args: readonly AffixValue[],
    atom: RegisteredAtom,
    ev: AffixEventContext,
    host: AffixRuntimeHost,
    _phase: 'trigger' | 'cond' | 'beh',
    branchIndex: number,
    pendingCdHolder?: { maxCdMs: number },
    depth: number = 0,
  ): AffixValue | null {
    const mk = this.evalNumMakers[depth]!;
    // ── Context & Query Tokens (1..18) ──────────────────────────────────────
    switch (op) {
      case 1: // @1 GetOwner
        return atom.ownerVal;
      case 2: // @2 GetSource
        return ev.sourceId ? this.getSingleActorVal(ev.sourceId) : EMPTY_ACTORS_VAL;
      case 3: // @3 GetTarget
        return ev.targetId ? this.getSingleActorVal(ev.targetId) : EMPTY_ACTORS_VAL;
      case 4: // GetContext(key)
        return this.evalContextKey(asStr(args[0]), ev, depth);
      case 5: {
        // @5 GetAllCharactersInTeam
        const roster = host.getTeamRosterIds();
        if (this.cachedRosterIdsRef !== roster) {
          this.cachedRosterIdsRef = roster;
          this.cachedRosterActorsVal = actorsVal(roster);
          this.cachedTeammatesByOwner.clear();
        }
        return this.cachedRosterActorsVal!;
      }
      case 6: // @6 GetCurrentActiveCharacter
        return this.getSingleActorVal(host.getFrontActorId());
      case 7: {
        // GetBlackboardValue(actors, key)
        const ids = asActors(args[0]);
        const key = asStr(args[1]);
        const actorId = ids[0] ?? atom.ownerId;
        return mk(this.getBlackboardValue(actorId, key));
      }
      case 8: // OutputLog
        return ONE_VAL;
      case 9: {
        // RandomFloat(min, max)
        const lo = asNum(args[0]);
        const hi = asNum(args[1] ?? ONE_VAL);
        return mk(lo + host.rng.nextFloat01() * (hi - lo));
      }
      case 11: {
        // GetAttributeValue(attrName) on owner
        const attr = asStr(args[0]);
        return this.readActorAttrValue(atom.ownerId, attr, host, depth);
      }
      case 12: {
        // GetSkillLevel(skillType)
        const st = asStr(args[0]);
        return mk(host.getActorSkillLevel(atom.ownerId, st));
      }
      case 13: // GetGemLevelParam
        return ZERO_VAL;
      case 14: {
        // GetCharacterByTeamIndex(0-based index: 0..3 verified by 401..404, 48021..48024, 909401..909404)
        const idx = Math.trunc(asNum(args[0]));
        const roster = host.getTeamRosterIds();
        const cid = idx >= 0 && idx < roster.length ? roster[idx] : undefined;
        return cid ? this.getSingleActorVal(cid) : EMPTY_ACTORS_VAL;
      }
      case 15: {
        // GetTeammatesExceptOwner
        const roster = host.getTeamRosterIds();
        if (this.cachedRosterIdsRef !== roster) {
          this.cachedRosterIdsRef = roster;
          this.cachedRosterActorsVal = actorsVal(roster);
          this.cachedTeammatesByOwner.clear();
        }
        let cached = this.cachedTeammatesByOwner.get(atom.ownerId);
        if (!cached) {
          cached = actorsVal(roster.filter((id) => id !== atom.ownerId));
          this.cachedTeammatesByOwner.set(atom.ownerId, cached);
        }
        return cached;
      }
      case 16: {
        // GetMonstersInRange
        const enemies = host.getEnemyIds();
        if (this.cachedEnemyIdsRef !== enemies) {
          this.cachedEnemyIdsRef = enemies;
          this.cachedEnemyActorsVal = actorsVal(enemies);
        }
        return this.cachedEnemyActorsVal!;
      }
      case 17: {
        // GetRunningSkillID(actors)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        return mk(host.getActorRunningSkillId(aid));
      }
      case 18: // GetTeamCharacterCount
        return mk(host.getTeamRosterIds().length);

      // ── 10xxx Event Triggers ──────────────────────────────────────────────
      case 10000: // Once
        return ev.kind === 'Once' ? ONE_VAL : ZERO_VAL;
      case 10001: // DealDamage
        return ev.kind === 'DealDamage'
          ? this.matchDamageTriggerFilters(args, ev, ev.sourceId)
          : ZERO_VAL;
      case 10002: {
        // ReceiveDamage
        if (ev.kind !== 'ReceiveDamage') return ZERO_VAL;
        const ids = asActors(args[0]);
        return ids.length === 0 || (ev.targetId && ids.includes(ev.targetId)) ? ONE_VAL : ZERO_VAL;
      }
      case 10003: // Timer
        return ev.kind === 'Timer' ? ONE_VAL : ZERO_VAL;
      case 10004: // HitTarget
        return ev.kind === 'HitTarget'
          ? this.matchDamageTriggerFilters(args, ev, ev.sourceId)
          : ZERO_VAL;
      case 10005: {
        // WasHit
        if (ev.kind !== 'WasHit') return ZERO_VAL;
        const ids = asActors(args[0]);
        return ids.length === 0 || (ev.targetId && ids.includes(ev.targetId)) ? ONE_VAL : ZERO_VAL;
      }
      case 10006: {
        // CritHit
        if (ev.kind !== 'CritHit') return ZERO_VAL;
        const ids = asActors(args[0]);
        return ids.length === 0 || (ev.sourceId && ids.includes(ev.sourceId)) ? ONE_VAL : ZERO_VAL;
      }
      case 10007: {
        // Parry
        if (ev.kind !== 'Parry') return ZERO_VAL;
        const ids = asActors(args[0]);
        return ids.length === 0 ||
          (ev.sourceId && ids.includes(ev.sourceId)) ||
          (ev.targetId && ids.includes(ev.targetId))
          ? ONE_VAL
          : ZERO_VAL;
      }
      case 10008: {
        // AcquireBuff[buffId1?, buffId2?, ...] — matches owner target & any non-absent buffId arg
        if (ev.kind !== 'AcquireBuff') return ZERO_VAL;
        if (ev.targetId && ev.targetId !== atom.ownerId) return ZERO_VAL;
        let hasFilter = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a.kind !== 'absent') {
            hasFilter = true;
            if (Math.trunc(asNum(a)) === ev.buffId) return ONE_VAL;
          }
        }
        return hasFilter ? ZERO_VAL : ONE_VAL;
      }
      case 10009:
      case 10033: {
        // BuffExpire / OnBuffRemoveByTime[buffId1?, ...]
        if (ev.kind !== 'BuffExpire') return ZERO_VAL;
        if (ev.targetId && ev.targetId !== atom.ownerId) return ZERO_VAL;
        let hasFilter = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a.kind !== 'absent') {
            hasFilter = true;
            if (Math.trunc(asNum(a)) === ev.buffId) return ONE_VAL;
          }
        }
        return hasFilter ? ZERO_VAL : ONE_VAL;
      }
      case 10010: {
        // BuffRemoved[buffId1?, buffId2?, ...] — supports multi-ID triggers like 10010[30511,30512,30513]
        if (ev.kind !== 'BuffRemoved') return ZERO_VAL;
        if (ev.targetId && ev.targetId !== atom.ownerId) return ZERO_VAL;
        let hasFilter = false;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a.kind !== 'absent') {
            hasFilter = true;
            if (Math.trunc(asNum(a)) === ev.buffId) return ONE_VAL;
          }
        }
        return hasFilter ? ZERO_VAL : ONE_VAL;
      }
      case 10011: {
        // ActiveSkill(actors, skillIdOrType?)
        if (ev.kind !== 'ActiveSkill') return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          if (!ev.sourceId || !ids.includes(ev.sourceId)) return ZERO_VAL;
        }
        const filterArg = args[1] ?? ABSENT_VAL;
        if (filterArg.kind !== 'absent') {
          const want = asStr(filterArg);
          if (want) {
            const matchesId = ev.skillId === want;
            const matchesType =
              normalizeSkillTypeAlias(ev.skillType ?? '') === normalizeSkillTypeAlias(want);
            if (!matchesId && !matchesType) return ZERO_VAL;
          }
        }
        return ONE_VAL;
      }
      case 10012:
      case 10015:
      case 10016:
      case 10030:
      case 10031:
      case 10040:
      case 10044:
      case 10046:
      case 10051:
      case 10055: {
        const expected = TRIGGER_OP_TO_EVENT[op]?.[0];
        if (ev.kind !== expected) return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          const actorRef =
            ev.kind === 'ReceiveHeal' || ev.kind === 'BeStunned' || ev.kind === 'StunWeakSwitch'
              ? ev.targetId
              : ev.sourceId ?? ev.targetId;
          if (!actorRef || !ids.includes(actorRef)) return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10039: {
        // AbnCriticalHit[actors, element?]
        if (ev.kind !== 'AbnCriticalHit') return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          const actorRef = ev.sourceId ?? ev.targetId;
          if (!actorRef || !ids.includes(actorRef)) return ZERO_VAL;
        }
        const elemArg = args[1] ?? ABSENT_VAL;
        if (elemArg.kind !== 'absent') {
          const wantElem = asStr(elemArg);
          if (wantElem && ev.element !== wantElem) return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10024: {
        // AbnormalEnterFinalState[actors, element?]
        if (ev.kind !== 'AbnormalEnterFinalState') return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          const actorRef = ev.sourceId ?? ev.targetId;
          if (!actorRef || !ids.includes(actorRef)) return ZERO_VAL;
        }
        const elemArg = args[1] ?? ABSENT_VAL;
        if (elemArg.kind !== 'absent') {
          const wantElem = asStr(elemArg);
          if (wantElem && ev.element !== wantElem) return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10053: {
        // TractionApplied[] (0-arg or optional actor filter; e.g. Susan Affix 6003 / Atom 60030)
        if (ev.kind !== 'TractionApplied') return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          if (!ev.sourceId || !ids.includes(ev.sourceId)) return ZERO_VAL;
        } else if (ev.sourceId && ev.sourceId !== atom.ownerId) {
          return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10027: {
        // InTransformation[] — fired when owner enters Transformation / Quenched state
        if (ev.kind !== 'InTransformation') return ZERO_VAL;
        return !ev.sourceId || ev.sourceId === atom.ownerId ? ONE_VAL : ZERO_VAL;
      }
      case 10028: {
        // OutTransformation[] — fired when owner exits Transformation / Quenched state
        if (ev.kind !== 'OutTransformation') return ZERO_VAL;
        return !ev.sourceId || ev.sourceId === atom.ownerId ? ONE_VAL : ZERO_VAL;
      }
      case 10023: {
        // CloseSkill[actors, skillId?, skillType?, ...]
        if (ev.kind !== 'CloseSkill') return ZERO_VAL;
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          if (!ev.sourceId || !ids.includes(ev.sourceId)) return ZERO_VAL;
        }
        const sidArg = args[1] ?? ABSENT_VAL;
        if (sidArg.kind !== 'absent') {
          const wantSid = asStr(sidArg);
          if (wantSid && ev.skillId !== wantSid) return ZERO_VAL;
        }
        const stArg = args[2] ?? ABSENT_VAL;
        if (stArg.kind !== 'absent') {
          const wantSt = normalizeSkillTypeAlias(asStr(stArg));
          const gotSt = normalizeSkillTypeAlias(ev.skillType ?? '');
          if (wantSt && gotSt !== wantSt) return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10018:
      case 10022: {
        // HitOtherByAttackInfoID / OnSpecificDamageHit[...attackIds] (0 args = any attack dealt by owner)
        if (ev.kind !== 'DealDamage') return ZERO_VAL;
        if (ev.sourceId !== atom.ownerId) return ZERO_VAL;
        if (args.length === 0) return ONE_VAL;
        const dmgId = ev.damageId ?? -1;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a.kind !== 'absent' && Math.trunc(asNum(a)) === dmgId) return ONE_VAL;
        }
        return ZERO_VAL;
      }
      case 10021: {
        // CharacterApplyAttack[attackId?]
        if (ev.kind !== 'DealDamage' || ev.sourceId !== atom.ownerId) return ZERO_VAL;
        const filter = args[0] ?? ABSENT_VAL;
        if (filter.kind !== 'absent' && Math.trunc(asNum(filter)) !== ev.damageId) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10037: {
        // SkillTriggerAffix[...triggerIds] (skill timeline custom affix trigger, e.g. Tinsley C5 150901)
        if (ev.kind !== 'CustomTriggerAffix') return ZERO_VAL;
        if (ev.sourceId !== atom.ownerId) return ZERO_VAL;
        if (args.length === 0) return ONE_VAL;
        const trigId = ev.triggerId ?? -1;
        for (let i = 0; i < args.length; i++) {
          const a = args[i]!;
          if (a.kind !== 'absent' && Math.trunc(asNum(a)) === trigId) return ONE_VAL;
        }
        return ZERO_VAL;
      }
      case 10034: {
        // OnBuffApplyToOther[sourceActors, ?, buffId?]
        if (ev.kind !== 'AcquireBuff') return ZERO_VAL;
        const srcArg = args[0] ?? ABSENT_VAL;
        if (srcArg.kind !== 'absent' && (!ev.sourceId || !asActors(srcArg).includes(ev.sourceId))) {
          return ZERO_VAL;
        }
        const bidArg = args[2] ?? ABSENT_VAL;
        if (bidArg.kind !== 'absent' && Math.trunc(asNum(bidArg)) !== ev.buffId) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10041: {
        // AttributeChanged[actors, attrName?]
        if (ev.kind !== 'AttributeChanged') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        if (a0.kind !== 'absent' && (!ev.targetId || !asActors(a0).includes(ev.targetId))) {
          return ZERO_VAL;
        }
        const a1 = args[1] ?? ABSENT_VAL;
        if (a1.kind !== 'absent' && asStr(a1) !== ev.attributeName) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10042: {
        // BlackboardValueChanged[actors, key?]
        if (ev.kind !== 'BlackboardValueChanged') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        if (a0.kind !== 'absent' && (!ev.targetId || !asActors(a0).includes(ev.targetId))) {
          return ZERO_VAL;
        }
        const a1 = args[1] ?? ABSENT_VAL;
        if (a1.kind !== 'absent' && asStr(a1) !== ev.blackboardKey) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10043:
      case 10056: {
        // DepotCountChanged / DepotEnergyChanged(actors, weaponOrCategory?, depotId)
        const expected = op === 10043 ? 'DepotCountChanged' : 'DepotEnergyChanged';
        if (ev.kind !== expected) return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        if (a0.kind !== 'absent' && (!ev.targetId || !asActors(a0).includes(ev.targetId))) {
          return ZERO_VAL;
        }
        const depotArg = args.length >= 3 ? (args[2] ?? ABSENT_VAL) : (args[1] ?? ABSENT_VAL);
        if (depotArg.kind !== 'absent' && Math.trunc(asNum(depotArg)) !== ev.depotId) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10045: {
        // AffixTimerReached[key?, ...] — scopes to owner and named key or parent affixId
        if (ev.kind !== 'AffixTimerReached') return ZERO_VAL;
        if (ev.sourceId && ev.sourceId !== atom.ownerId) return ZERO_VAL;
        const wantKey = asStr(args[0]) || atom.affixId;
        if (ev.timerKey && ev.timerKey !== wantKey) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10047: {
        // BuffDotSettle[actors, buffId?]
        if (ev.kind !== 'BuffDotSettle') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        if (a0.kind !== 'absent' && (!ev.sourceId || !asActors(a0).includes(ev.sourceId))) {
          return ZERO_VAL;
        }
        const a1 = args[1] ?? ABSENT_VAL;
        if (a1.kind !== 'absent' && Math.trunc(asNum(a1)) !== ev.buffId) return ZERO_VAL;
        return ONE_VAL;
      }
      case 10049: {
        // CharacterStageChanged(actors, stageValue?: 0=off-field, 1=on-field)
        if (ev.kind !== 'CharacterStageChanged') return ZERO_VAL;
        const stageArg = args[1] ?? ABSENT_VAL;
        if (stageArg.kind !== 'absent') {
          const wantStage = Math.trunc(asNum(stageArg));
          if (ev.stageValue !== undefined && ev.stageValue !== wantStage) return ZERO_VAL;
        }
        const actorArg = args[0] ?? ABSENT_VAL;
        if (actorArg.kind !== 'absent') {
          const ids = asActors(actorArg);
          const actorRef = ev.stageValue === 0 ? ev.sourceId : ev.targetId ?? ev.sourceId;
          if (!actorRef || !ids.includes(actorRef)) return ZERO_VAL;
        }
        return ONE_VAL;
      }
      case 10054:
        return ev.kind === 'TeamStaminaChanged' ? ONE_VAL : ZERO_VAL;

      // ── 11xxx Synchronous Immediate Interceptors ──────────────────────────
      case 11001: // Immediate_DealDamage
        return ev.kind === 'Immediate_DealDamage'
          ? this.matchDamageTriggerFilters(args, ev, ev.sourceId)
          : ZERO_VAL;
      case 11002: {
        // Immediate_ReceiveDamage
        if (ev.kind !== 'Immediate_ReceiveDamage') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        return a0.kind === 'absent' || (ev.targetId && asActors(a0).includes(ev.targetId))
          ? ONE_VAL
          : ZERO_VAL;
      }
      case 11003: {
        // Immediate_ReceiveHeal
        if (ev.kind !== 'Immediate_ReceiveHeal') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        return a0.kind === 'absent' || (ev.targetId && asActors(a0).includes(ev.targetId))
          ? ONE_VAL
          : ZERO_VAL;
      }
      case 11006: {
        // Immediate_CritHit
        if (ev.kind !== 'Immediate_CritHit') return ZERO_VAL;
        const a0 = args[0] ?? ABSENT_VAL;
        return a0.kind === 'absent' || (ev.sourceId && asActors(a0).includes(ev.sourceId))
          ? ONE_VAL
          : ZERO_VAL;
      }

      // ── 20xxx Conditions / Queries ────────────────────────────────────────
      case 20001: {
        // GetCurrentAttribute(actors, attrName)
        const ids = asActors(args[0]);
        const attr = asStr(args[1]);
        const actorId = ids[0] ?? atom.ownerId;
        return this.readActorAttrValue(actorId, attr, host, depth);
      }
      case 20003: {
        // HasBuff(actors, buffId) -> stack count
        const ids = asActors(args[0]);
        const buffId = Math.trunc(asNum(args[1]));
        if (ids.length === 0) return ZERO_VAL;
        let maxStacks = 0;
        for (let i = 0; i < ids.length; i++) {
          const st = host.buffs.getBuffStacks(ids[i]!, buffId);
          if (st > maxStacks) maxStacks = st;
        }
        return mk(maxStacks);
      }
      case 20004: {
        // ProbabilityJudgement(prob)
        const raw = asNum(args[0]);
        const p = raw > 1 ? raw / 10_000 : raw;
        if (p <= 0) return ZERO_VAL;
        if (p >= 1) return ONE_VAL;
        return host.rng.nextFloat01() < p ? ONE_VAL : ZERO_VAL;
      }
      case 20005: {
        // CDJudgement(cdMs) — internal cooldown on Clock 1
        const cdMs = asNum(args[0]);
        if (cdMs <= 0) return ONE_VAL;
        const key = atom.compiledBranches[branchIndex]?.cdKey ?? `${atom.ownerId}:${atom.atomId}:${branchIndex}`;
        const readyAt = this.atomCooldownReadySec.get(key) ?? 0;
        if (host.combatSec + 1e-7 < readyAt) {
          return ZERO_VAL;
        }
        if (pendingCdHolder && cdMs > pendingCdHolder.maxCdMs) {
          pendingCdHolder.maxCdMs = cdMs;
        }
        return ONE_VAL;
      }
      case 20006: // GetNearbyMonsterCount
        return mk(host.getEnemyIds().length);
      case 20007: // GetElementSpecialStateLevel
        return ZERO_VAL;
      case 20008: {
        // IsCharacterInFront(actors)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        return aid === host.getFrontActorId() ? ONE_VAL : ZERO_VAL;
      }
      case 20009: {
        // IsCharacterBackground(actors)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        return aid !== host.getFrontActorId() ? ONE_VAL : ZERO_VAL;
      }
      case 20010: {
        // GetAffixTimerRemaining(key?) — unnamed timers are shared across sibling atoms of the same affix
        const key = asStr(args[0]) || atom.affixId;
        const ent = this.namedTimers.get(`${atom.ownerId}:${key}`);
        if (!ent) return ZERO_VAL;
        return mk(Math.max(0, (ent.endCombatSec - host.combatSec) * 1000));
      }
      case 20011: {
        // GetWeaponAmmo(actors, ?, depotId, field?)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        const depotId = Math.trunc(asNum(args[2] ?? args[1] ?? ZERO_VAL));
        const field = asStr(args[3]);
        const st = this.getDepotState(aid, depotId);
        return mk(field === 'Energy' ? st.energy : st.count);
      }
      case 20013: {
        // OwnerBloodType(actors): absent defaults to owner; empty actors list returns 0
        const a0 = args[0] ?? ABSENT_VAL;
        if (a0.kind === 'absent') {
          return mk(host.getActorElementId(atom.ownerId));
        }
        const ids = asActors(a0);
        if (ids.length === 0) return ZERO_VAL;
        return mk(host.getActorElementId(ids[0]!));
      }
      case 20014: {
        // SilverCreatureBloodType(bloodType1?, bloodType2?, ...) — counts active units matching
        // any passed 1-based BloodType enum arg (or total active count when no args passed).
        const bloodTypes = host.getSilverCreatureBloodTypes
          ? host.getSilverCreatureBloodTypes()
          : host.getTeamRosterIds().map((cid) => host.getActorElementId(cid));
        let hasFilter = false;
        for (let i = 0; i < args.length; i++) {
          if (args[i]!.kind !== 'absent') {
            hasFilter = true;
            break;
          }
        }
        if (!hasFilter) {
          return mk(bloodTypes.length);
        }
        let matched = 0;
        for (let i = 0; i < bloodTypes.length; i++) {
          const bt = bloodTypes[i]!;
          for (let j = 0; j < args.length; j++) {
            const a = args[j]!;
            if (a.kind !== 'absent' && Math.trunc(asNum(a)) === bt) {
              matched += 1;
              break;
            }
          }
        }
        return mk(matched);
      }
      case 20015: {
        // TargetSkillGroupID(actors, skillTypeOrId)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        const want = asStr(args[1]);
        const runningType = normalizeSkillTypeAlias(host.getActorRunningSkillType(aid));
        const runningId = String(host.getActorRunningSkillId(aid));
        return runningType === normalizeSkillTypeAlias(want) || runningId === want
          ? ONE_VAL
          : ZERO_VAL;
      }
      case 20018: // GetDist (melee 1D default = 0)
        return ZERO_VAL;
      case 20021: // IsInTransformation[] -> 1 when owner is in Transformation / Quenched state, else 0
        return host.isActorInTransformation?.(atom.ownerId) ? ONE_VAL : ZERO_VAL;
      case 20022: {
        // HasTargetAffix(actors, affixId)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        const wantAffix = asStr(args[1]);
        return this.hasActorAffix(aid, wantAffix) ? ONE_VAL : ZERO_VAL;
      }
      case 20023: {
        // GetShieldValue(actors)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? atom.ownerId;
        return mk(host.getActorShieldValue(aid));
      }
      case 20024: {
        // HasSkillOpenCloseTag(tag)
        const tag = asStr(args[0]);
        return this.skillTags.has(tag) ? ONE_VAL : ZERO_VAL;
      }
      case 20025: {
        // IsStunOrWeak(actors)
        const ids = asActors(args[0]);
        const aid = ids[0] ?? ev.targetId ?? atom.ownerId;
        return host.isActorStunned(aid) ? ONE_VAL : ZERO_VAL;
      }

      // ── 30xxx / 31036 / 38001 Behaviors / Actions ─────────────────────────
      case 30001: {
        // OnceAddAttribute(actors, attr, val)
        const ids = asActors(args[0]);
        const attr = asStr(args[1]);
        const val = asNum(args[2]);
        for (const tid of ids) {
          this.applyAttributeDelta(tid, attr, val, 'in', host);
        }
        return ONE_VAL;
      }
      case 30002: {
        // ConditionalAddAttribute(actors, attr, val, ...)
        const ids = asActors(args[0]);
        const attr = asStr(args[1]);
        const val = asNum(args[2]);
        // Only periodic Timer (10003) branches need stateful idempotent toggle tracking;
        // non-timer branches stay strictly zero-allocation on the hot Monte Carlo path.
        if (ev.kind !== 'Timer') {
          for (let i = 0; i < ids.length; i++) {
            this.applyAttributeDelta(ids[i]!, attr, val, 'in', host);
          }
          return ONE_VAL;
        }
        const br = atom.compiledBranches[branchIndex];
        const cdKey = br ? br.cdKey : `${atom.ownerId}:${atom.affixId}:${atom.atomId}:${branchIndex}`;
        let list = this.conditionalAttrState.get(cdKey);
        if (!list) {
          list = [];
          this.conditionalAttrState.set(cdKey, list);
        }
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          let existing: { readonly targetId: string; readonly attr: string; value: number } | undefined;
          for (let j = 0; j < list.length; j++) {
            const item = list[j]!;
            if (item.targetId === tid && item.attr === attr) {
              existing = item;
              break;
            }
          }
          if (existing) {
            const delta = val - existing.value;
            if (delta !== 0) {
              this.applyAttributeDelta(tid, attr, delta, 'in', host);
              existing.value = val;
            }
          } else {
            list.push({ targetId: tid, attr, value: val });
            if (val !== 0) {
              this.applyAttributeDelta(tid, attr, val, 'in', host);
            }
          }
        }
        return ONE_VAL;
      }
      case 30003: {
        // RestoreHealth(actors, amount)
        const ids = asActors(args[0]);
        const amount = asNum(args[1]);
        for (const tid of ids) host.applyHeal(atom.ownerId, tid, amount);
        return ONE_VAL;
      }
      case 30004: {
        // RestorePermanentLiquid(actors, permyriadAmount) — verified divisor 10000.0
        const ids = asActors(args[0]);
        const amount = Math.trunc(asNum(args[1])) / 10_000;
        for (const tid of ids) host.addPermanentLiquid(tid, amount);
        return ONE_VAL;
      }
      case 30005: {
        // AddBuff(targetActors, buffId, count, overrideDurationMs) — verified sub_A12FB64
        const ids = asActors(args[0]);
        const buffId = Math.trunc(asNum(args[1]));
        const count = Math.trunc(asNum(args[2] ?? ONE_VAL));
        const overrideDurMs = Math.trunc(asNum(args[3]));
        const req = this.reusableApplyBuffReq;
        const srcAttrs = host.getActorAttrs(atom.ownerId);
        const emitAcquire = this.hasListeners('AcquireBuff');
        let ok = false;
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          req.targetId = tid;
          req.sourceId = atom.ownerId;
          req.buffId = buffId;
          req.count = count;
          req.overrideDurationMs = overrideDurMs;
          req.sourceAttrs = srcAttrs;
          req.targetAttrs = host.getActorAttrs(tid);
          req.combatSec = host.combatSec;
          const applied = host.buffs.applyBuff(req);
          if (applied) {
            ok = true;
            if (emitAcquire) {
              const secEv = this.acquireSecondaryEvent('AcquireBuff', atom.ownerId, tid);
              secEv.buffId = buffId;
              this.enqueueOrDispatchSecondary(secEv, host);
            }
          }
        }
        return ok ? ONE_VAL : ZERO_VAL;
      }
      case 30006: {
        // RemoveBuff(targetActors, buffId, count?) — verified sub_A130864 (arity<3 => -1 all)
        const ids = asActors(args[0]);
        const buffId = Math.trunc(asNum(args[1]));
        const removeCount =
          args.length >= 3 && args[2]!.kind !== 'absent'
            ? Math.max(1, Math.trunc(asNum(args[2]!)))
            : -1;
        const emitRemoved = this.hasListeners('BuffRemoved');
        let ok = false;
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          if (host.buffs.removeBuff(tid, buffId, removeCount, host.combatSec, 'removed_by_30006')) {
            ok = true;
            if (emitRemoved) {
              const secEv = this.acquireSecondaryEvent('BuffRemoved', atom.ownerId, tid);
              secEv.buffId = buffId;
              this.enqueueOrDispatchSecondary(secEv, host);
            }
          }
        }
        return ok ? ONE_VAL : ZERO_VAL;
      }
      case 30008: {
        // SetAffixTimer(keyOrMs, durationMs?) — unnamed timers scope to atom.affixId so sibling atoms read them via 20010[]
        let key = atom.affixId;
        let durationMs = 0;
        if (args.length >= 2 && args[0]!.kind === 'str') {
          key = asStr(args[0]!);
          durationMs = asNum(args[1]!);
        } else {
          durationMs = asNum(args[0]);
        }
        if (durationMs > 0) {
          this.namedTimers.set(`${atom.ownerId}:${key}`, {
            ownerId: atom.ownerId,
            key,
            endCombatSec: host.combatSec + durationMs / 1000,
          });
        }
        return ONE_VAL;
      }
      case 30009: {
        // RestoreTemporalValue([actors], amount) — supports 1-arg (owner) or 2-arg (actors, amount)
        if (args.length === 1) {
          host.addEnergy(atom.ownerId, asNum(args[0]!));
        } else {
          const ids = asActors(args[0]);
          const amount = asNum(args[1]);
          for (const tid of ids) host.addEnergy(tid, amount);
        }
        return ONE_VAL;
      }
      case 30011: {
        // SetBlackboardValue(actors, key, value)
        const ids = asActors(args[0]);
        const key = asStr(args[1]);
        const val = asNum(args[2]);
        const emitBb = this.hasListeners('BlackboardValueChanged');
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          this.setBlackboardValue(tid, key, val);
          if (emitBb) {
            const secEv = this.acquireSecondaryEvent('BlackboardValueChanged', atom.ownerId, tid);
            secEv.blackboardKey = key;
            secEv.newValue = val;
            this.enqueueOrDispatchSecondary(secEv, host);
          }
        }
        return ONE_VAL;
      }
      case 30012: {
        // DepotOperation(actors, opType, depotId, ..., delta)
        const ids = asActors(args[0]);
        const opType = Math.trunc(asNum(args[1]));
        const depotId = Math.trunc(asNum(args[2]));
        const delta = asNum(args[args.length - 1] ?? ONE_VAL);
        const evKind = opType === 4 ? 'DepotCountChanged' : 'DepotEnergyChanged';
        const emitDepot = this.hasListeners(evKind);
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          let map = this.depots.get(tid);
          if (!map) {
            map = new Map();
            this.depots.set(tid, map);
          }
          let cur = map.get(depotId);
          if (!cur) {
            cur = { count: 0, energy: 0 };
            map.set(depotId, cur);
          }
          const curCount = cur._f64 ? cur._f64[0]! : cur.count;
          const curEnergy = cur._f64 ? cur._f64[1]! : cur.energy;
          const oldVal = opType === 4 ? curCount : curEnergy;
          if (opType === 4) {
            const nextCount = Math.max(0, curCount + delta);
            cur.count = nextCount;
            if (cur._f64) cur._f64[0] = nextCount;
          } else {
            const nextEnergy = Math.max(0, curEnergy + delta);
            cur.energy = nextEnergy;
            if (cur._f64) cur._f64[1] = nextEnergy;
          }
          host.onDepotModified?.(tid, depotId, opType, delta);
          if (emitDepot) {
            this.dispatchEvent(
              {
                kind: evKind,
                sourceId: atom.ownerId,
                targetId: tid,
                depotId,
                oldValue: oldVal,
                newValue: opType === 4 ? cur.count : cur.energy,
              },
              host,
            );
          }
        }
        return ONE_VAL;
      }
      case 30014:
      case 30015: {
        // Binary-verified (0xa133900 / 0xa1337e0 -> sub_9CD0CD8):
        // 30014 = SCConditionalReduceSkillCD (repeatable), 30015 = SCOnceReduceSkillCD (one-shot).
        // Signature (actors, mode, value): targets owner SPSSCSAIComponent AttackSkillCD (+0x164),
        // mode=0 additive seconds max(0, cd + val), mode=1 multiplicative |cd * val|.
        const arg1 = args[1];
        const skillOrType = asStr(arg1);
        const amount = asNum(args[2]);
        const isNumericMode =
          arg1?.kind === 'num' || skillOrType === '0' || skillOrType === '1';
        if (isNumericMode) {
          const mode = Math.trunc(asNum(arg1));
          if ((mode === 0 || mode === 1) && Number.isFinite(amount)) {
            const applied =
              host.modifyScsAttackCooldown?.(atom.ownerId, mode !== 0, op === 30015, amount) ?? false;
            if (applied) return ONE_VAL;
            const path = `affixes.${atom.affixId}.atoms.${atom.atomId}`;
            if (!this.issues.some((i) => i.code === 'SCS_COMPONENT_ABSENT' && i.path === path)) {
              this.issues.push({
                severity: 'warning',
                code: 'SCS_COMPONENT_ABSENT',
                path,
                message: `Opcode ${op} targets SPSSCSAIComponent (mode=${mode === 0 ? 'add_sec' : 'mul_ratio'} value=${amount}); actor ${atom.ownerId} has no active Silver Creature AI component`,
              });
            }
            return ZERO_VAL;
          }
        }
        // Explicit skillId / ESPSkillType string selector (synthetic or custom rules).
        if (!skillOrType || !(amount > 0) || !Number.isFinite(amount)) {
          const path = `affixes.${atom.affixId}.atoms.${atom.atomId}`;
          if (!this.issues.some((i) => i.code === 'UNSUPPORTED_COOLDOWN_SELECTOR' && i.path === path)) {
            this.issues.push({
              severity: 'warning',
              code: 'UNSUPPORTED_COOLDOWN_SELECTOR',
              path,
              message: `Unsupported cooldown selector=${skillOrType} amount=${amount}`,
            });
          }
          return ZERO_VAL;
        }
        const ids = asActors(args[0]);
        for (const tid of ids) host.reduceSkillCooldown(tid, skillOrType, amount);
        return ONE_VAL;
      }
      case 30016: // ForceHitCriticalSuccess
        if (ev.hitOverride) ev.hitOverride.forceCrit = 'crit';
        return ONE_VAL;
      case 30017: // ForceHitCriticalFailed
        if (ev.hitOverride) ev.hitOverride.forceCrit = 'non_crit';
        return ONE_VAL;
      case 30018: {
        // ModifySkillMaxCD(ESPSkillType, mode=0:flat|1:rate, delta) — sub_A134320 / sub_A134280
        const skillTypeOrId = asStr(args[0]);
        const mode = Math.trunc(asNum(args[1]));
        const delta = asNum(args[2]);
        if (skillTypeOrId && Number.isFinite(delta)) {
          const br = atom.compiledBranches[branchIndex];
          const cdKey = br ? br.cdKey : `${atom.ownerId}:${atom.affixId}:${atom.atomId}:${branchIndex}`;
          const existing = this.conditionalCdState.get(cdKey);
          if (!existing) {
            host.modifySkillCooldownConfig?.(atom.ownerId, skillTypeOrId, mode, delta);
            this.conditionalCdState.set(cdKey, [{ actorId: atom.ownerId, skillTypeOrId, mode, delta }]);
          }
        }
        return ONE_VAL;
      }
      case 30021: {
        // ObtainAttribute(actors, attr, val) -> isolated pool (prevents feedback loops)
        const ids = asActors(args[0]);
        const attr = asStr(args[1]);
        const val = asNum(args[2]);
        for (const tid of ids) {
          this.applyAttributeDelta(tid, attr, val, 'iso', host);
        }
        return ONE_VAL;
      }
      case 30022: {
        // EnableTaskLayer(actors, layerId, enabled)
        const ids = asActors(args[0]);
        const layerId = Math.trunc(asNum(args[1]));
        const enabled = asNum(args[2] ?? ONE_VAL) !== 0;
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          let map = this.taskLayers.get(tid);
          if (!map) {
            map = new Map();
            this.taskLayers.set(tid, map);
          }
          if (map.get(layerId) !== enabled) {
            map.set(layerId, enabled);
            host.onTaskLayerChanged?.(tid);
          }
        }
        return ONE_VAL;
      }
      case 30029: {
        // ChargeUltimateDepot(actors, amount)
        const ids = asActors(args[0]);
        const amount = asNum(args[1]);
        for (const tid of ids) host.addEnergy(tid, amount);
        return ONE_VAL;
      }
      case 30032: {
        // SetPropertyWatcherNumericValue(propName, isOverride, valOrMin, prioOrMax)
        const propName = asStr(args[0]);
        if (!propName) return ZERO_VAL;
        const isOverride = Math.abs(asNum(args[1])) > 1e-8;
        const arg2 = asNum(args[2]);
        const arg3 = asNum(args[3]);
        let actorMap = this.propertyWatchers.get(atom.ownerId);
        if (!actorMap) {
          actorMap = new Map();
          this.propertyWatchers.set(atom.ownerId, actorMap);
          this.singleWatcherActorId = this.propertyWatchers.size === 1 ? atom.ownerId : null;
        }
        let st = actorMap.get(propName);
        if (!st) {
          st = { overridePriority: -Infinity };
          actorMap.set(propName, st);
        }
        if (isOverride) {
          const priority = Math.trunc(arg3);
          if (st.overrideValue === undefined || priority >= st.overridePriority) {
            st.overrideValue = arg2;
            st.overridePriority = priority;
          }
        } else {
          st.min = arg2;
          st.max = arg3;
        }
        return ONE_VAL;
      }
      case 30033: {
        // ChangeSkillOpenCloseTag(enabled, tag)
        const enabled = asNum(args[0]) !== 0;
        const tag = asStr(args[1]);
        if (tag) {
          if (enabled) this.skillTags.add(tag);
          else this.skillTags.delete(tag);
        }
        return ONE_VAL;
      }
      case 30035: {
        // ApplyAttack(causerActors, targetActors, attackId, skillLevel)
        const causers = asActors(args[0]);
        const targets = asActors(args[1]);
        const attackId = Math.trunc(asNum(args[2]));
        const skillLv = Math.max(1, Math.trunc(asNum(args[3] ?? ONE_VAL)));
        const causerId = causers[0] ?? atom.ownerId;
        const dynFlat = this.dynamicAttackAdds.get(`${causerId}:${attackId}`);
        const dynScale = this.dynamicAttackScales.get(`${causerId}:${attackId}`);
        for (const tid of targets) {
          host.applyBonusAttack(causerId, tid, attackId, skillLv, dynFlat, dynScale);
        }
        return targets.length > 0 ? ONE_VAL : ZERO_VAL;
      }
      case 30036: {
        // LockAttribute(actors, attr)
        const ids = asActors(args[0]);
        const attr = asStr(args[1]);
        for (const tid of ids) host.getActorAttrs(tid)?.setLocked(attr, true);
        return ONE_VAL;
      }
      case 30037: {
        // ModifyBuffGrade(actors, buffId, delta)
        const ids = asActors(args[0]);
        const buffId = Math.trunc(asNum(args[1]));
        const delta = Math.trunc(asNum(args[2]));
        for (const tid of ids) host.buffs.modifyBuffStacks(tid, buffId, delta, host.combatSec);
        return ONE_VAL;
      }
      case 30039: {
        // OverrideDamageInfoScalar(actors, field, val)
        const field = asStr(args[1]);
        const val = asStr(args[2]);
        if (field === 'DamageCalType' && ev.hitOverride) {
          ev.hitOverride.routeOverride = val;
        }
        return ONE_VAL;
      }
      case 30040: {
        // OverrideDamageInfoArray(actors, field, ?, attackId, value)
        const ids = asActors(args[0]);
        const field = asStr(args[1]);
        const attackId = Math.trunc(asNum(args[3]));
        const val = asNum(args[4]);
        for (const tid of ids) {
          if (field === 'Lev_DamageAdds') {
            this.dynamicAttackAdds.set(`${tid}:${attackId}`, val);
          } else if (field === 'Lev_DamageScales') {
            this.dynamicAttackScales.set(`${tid}:${attackId}`, val);
          }
        }
        return ONE_VAL;
      }
      case 30046: {
        // ApplyAbnormalControl(controlType, durationSec) — e.g. Bentham Affix 1709 -> ['Freeze', 7]
        const controlType = asStr(args[0]);
        const durationSec = asNum(args[1]);
        const tid = ev.targetId ?? host.getEnemyIds()[0] ?? '';
        if (controlType && durationSec > 0 && tid) {
          host.applyAbnormalControl?.(atom.ownerId, tid, controlType, durationSec);
        }
        return ONE_VAL;
      }
      case 30047: {
        // RestoreHealthByFlow(causerActors, targetActors, attackId)
        const causers = asActors(args[0]);
        const targets = asActors(args[1]);
        const attackId = Math.trunc(asNum(args[2]));
        const causerId = causers[0] ?? atom.ownerId;
        const dynFlat = this.dynamicAttackAdds.get(`${causerId}:${attackId}`);
        for (const tid of targets) {
          host.applyBonusAttack(causerId, tid, attackId, 1, dynFlat, undefined);
        }
        return ONE_VAL;
      }
      case 30048: {
        // SetDepotEnergyValue(actors, weaponIdx, depotId, value) — with 3-arg fallback (actors, depotId, value)
        const ids = asActors(args[0]);
        const depotId = Math.trunc(asNum((args.length >= 4 ? args[2] : args[1]) ?? ZERO_VAL));
        const val = asNum((args.length >= 4 ? args[3] : args[2]) ?? ZERO_VAL);
        const emitDepot = this.hasListeners('DepotEnergyChanged');
        for (let i = 0; i < ids.length; i++) {
          const tid = ids[i]!;
          let map = this.depots.get(tid);
          if (!map) {
            map = new Map();
            this.depots.set(tid, map);
          }
          let cur = map.get(depotId);
          if (!cur) {
            cur = { count: 0, energy: 0 };
            map.set(depotId, cur);
          }
          const oldVal = cur._f64 ? cur._f64[1]! : cur.energy;
          cur.energy = val;
          if (cur._f64) cur._f64[1] = val;
          host.onDepotModified?.(tid, depotId, 0, val, true);
          if (emitDepot && Math.abs(val - oldVal) > 1e-9) {
            const secEv = this.acquireSecondaryEvent('DepotEnergyChanged', atom.ownerId, tid);
            secEv.depotId = depotId;
            secEv.oldValue = oldVal;
            secEv.newValue = val;
            this.enqueueOrDispatchSecondary(secEv, host);
          }
        }
        return ONE_VAL;
      }
      case 30049: {
        // CallAddIndependentShield(causerActors, targetActors, amount)
        const causers = asActors(args[0]);
        const targets = asActors(args[1]);
        const amount = asNum(args[2]);
        const causerId = causers[0] ?? atom.ownerId;
        for (const tid of targets) host.addShield(causerId, tid, amount, false);
        return ONE_VAL;
      }
      case 30050: {
        // CallAddIndependentTeamShield(causerActors, amount)
        const causers = asActors(args[0]);
        const amount = asNum(args[1]);
        const causerId = causers[0] ?? atom.ownerId;
        host.addShield(causerId, atom.ownerId, amount, true);
        return ONE_VAL;
      }
      case 31036: {
        // ModifyAttributeSnapshot(who=0:attacker|1:target, attrName, value) — verified sub_A139D08
        if (!ev.hitOverride) return ZERO_VAL;
        const who = Math.trunc(asNum(args[0]));
        const attr = asStr(args[1]);
        const val = asNum(args[2]);
        if (!attr) return ZERO_VAL;
        const norm = normalizeAttributeModifier(attr, 'in');
        const isFlatCore =
          norm.kind === 'addIn' || norm.kind === 'addIso' || norm.kind === 'addOut';
        const key = isFlatCore ? norm.baseAttr : norm.baseAttr;
        if (who === 0) {
          if (isFlatCore) {
            ev.hitOverride.attackerFlatDelta[key] = (ev.hitOverride.attackerFlatDelta[key] ?? 0) + val;
          } else {
            ev.hitOverride.attackerBpDelta[key] = (ev.hitOverride.attackerBpDelta[key] ?? 0) + val;
          }
        } else {
          if (isFlatCore) {
            ev.hitOverride.targetFlatDelta[key] = (ev.hitOverride.targetFlatDelta[key] ?? 0) + val;
          } else {
            ev.hitOverride.targetBpDelta[key] = (ev.hitOverride.targetBpDelta[key] ?? 0) + val;
          }
        }
        return ONE_VAL;
      }
      case 38001: {
        // ApplyTimeDilation(actors, type, durationMs)
        const ids = asActors(args[0]);
        const tdType = Math.trunc(asNum(args[1]));
        const durMs = asNum(args[2]);
        for (const tid of ids) host.applyTimeDilation?.(tid, tdType, durMs / 1000);
        return ONE_VAL;
      }
      default:
        return null;
    }
  }

  private readActorAttrValue(
    actorId: string,
    attr: string,
    host: AffixRuntimeHost,
    depth: number = 0,
  ): AffixValue {
    const mk = this.evalNumMakers[depth]!;
    if (attr === 'HP') return mk(host.getActorHp(actorId));
    if (attr === 'Level') return mk(host.getActorLevel?.(actorId) ?? 80);
    if (attr === 'Stun') return mk(host.getActorPoise?.(actorId)?.currentStun ?? 0);
    if (attr === 'MaxStun') return mk(host.getActorPoise?.(actorId)?.maxStun ?? 0);
    const g = host.getActorAttrs(actorId);
    if (!g) return ZERO_VAL;
    const norm = normalizeAttributeModifier(attr, 'in');
    const canonical = norm.baseAttr;
    if (canonical === 'ATK' || canonical === 'MAXHP' || canonical === 'DEF') {
      return mk(g.getCombatFloat(canonical));
    }
    const raw = g.getRateBp(canonical);
    if (NON_PERMYRIAD_ATTRS.has(canonical) || NON_PERMYRIAD_ATTRS.has(attr)) {
      return mk(raw);
    }
    return mk(raw / 10_000);
  }

  /** Zero-Float64-arg fast path for per-frame depot updates (unboxed Float64Array storage + multi-listener fast pre-filter). */
  notifyExternalDepotChangeFromF64(
    actorId: string,
    depotId: number,
    isEnergy: boolean,
    buf: Float64Array,
    index: number,
    host: AffixRuntimeHost,
  ): void {
    const newVal = buf[index]!;
    let cur: { count: number; energy: number; _f64?: Float64Array } | undefined;
    if (
      this.lastDepotEntry !== null &&
      this.lastDepotActorId === actorId &&
      this.lastDepotId === depotId
    ) {
      cur = this.lastDepotEntry;
    } else {
      let map = this.depots.get(actorId);
      if (!map) {
        map = new Map();
        this.depots.set(actorId, map);
      }
      cur = map.get(depotId);
      if (!cur) {
        cur = { count: 0, energy: 0, _f64: new Float64Array(2) };
        map.set(depotId, cur);
      } else if (!cur._f64) {
        const f = new Float64Array(2);
        f[0] = cur.count;
        f[1] = cur.energy;
        cur._f64 = f;
      }
      this.lastDepotActorId = actorId;
      this.lastDepotId = depotId;
      this.lastDepotEntry = cur;
    }
    const f64 = cur._f64!;
    const slot = isEnergy ? 1 : 0;
    const oldVal = f64[slot]!;
    f64[slot] = newVal;
    if (Math.abs(newVal - oldVal) <= 1e-9) return;
    const bucket = isEnergy ? this.energyDepotListeners : this.countDepotListeners;
    if (bucket === null || bucket.length === 0) return;
    let anyMatch = false;
    for (let i = 0; i < bucket.length; i++) {
      const atom = bucket[i]!;
      const sdg = atom.simpleDepotGuard;
      if (sdg === null) {
        anyMatch = true;
        break;
      }
      if (sdg.targetMustBeOwner && actorId !== atom.ownerId) continue;
      if (sdg.requiredDepotId !== null && depotId !== sdg.requiredDepotId) continue;
      if (atom.newValueGuard !== null && !passesNewValueGuard(atom.newValueGuard, newVal, oldVal)) {
        continue;
      }
      anyMatch = true;
      break;
    }
    if (!anyMatch) return;
    const evKind = isEnergy ? 'DepotEnergyChanged' : 'DepotCountChanged';
    const d = this.depotNotifyDepth++;
    let evObj = this.depotEventPool[d];
    if (!evObj) {
      evObj = {
        kind: evKind,
        sourceId: actorId,
        targetId: actorId,
        depotId,
        oldValue: oldVal,
        newValue: newVal,
      };
      this.depotEventPool[d] = evObj;
    } else {
      evObj.kind = evKind;
      evObj.sourceId = actorId;
      evObj.targetId = actorId;
      evObj.depotId = depotId;
      evObj.oldValue = oldVal;
      evObj.newValue = newVal;
    }
    try {
      this.dispatchEvent(evObj, host);
    } finally {
      this.depotNotifyDepth -= 1;
    }
  }

  /** External sync helper for runtime/customizer depot mutations (emits 10043/10056 with OldValue/NewValue). */
  notifyExternalDepotChange(
    actorId: string,
    depotId: number,
    isEnergy: boolean,
    newVal: number,
    host: AffixRuntimeHost,
  ): void {
    let cur: { count: number; energy: number; _f64?: Float64Array } | undefined;
    if (
      this.lastDepotEntry !== null &&
      this.lastDepotActorId === actorId &&
      this.lastDepotId === depotId
    ) {
      cur = this.lastDepotEntry;
    } else {
      let map = this.depots.get(actorId);
      if (!map) {
        map = new Map();
        this.depots.set(actorId, map);
      }
      cur = map.get(depotId);
      if (!cur) {
        cur = { count: 0, energy: 0, _f64: new Float64Array(2) };
        map.set(depotId, cur);
      } else if (!cur._f64) {
        const f = new Float64Array(2);
        f[0] = cur.count;
        f[1] = cur.energy;
        cur._f64 = f;
      }
      this.lastDepotActorId = actorId;
      this.lastDepotId = depotId;
      this.lastDepotEntry = cur;
    }
    const f64 = cur._f64!;
    const slot = isEnergy ? 1 : 0;
    const oldVal = f64[slot]!;
    f64[slot] = newVal;
    if (Math.abs(newVal - oldVal) > 1e-9) {
      const bucket = isEnergy ? this.energyDepotListeners : this.countDepotListeners;
      if (bucket === null || bucket.length === 0) return;
      let anyMatch = false;
      for (let i = 0; i < bucket.length; i++) {
        const atom = bucket[i]!;
        const sdg = atom.simpleDepotGuard;
        if (sdg === null) {
          anyMatch = true;
          break;
        }
        if (sdg.targetMustBeOwner && actorId !== atom.ownerId) continue;
        if (sdg.requiredDepotId !== null && depotId !== sdg.requiredDepotId) continue;
        if (atom.newValueGuard !== null && !passesNewValueGuard(atom.newValueGuard, newVal, oldVal)) {
          continue;
        }
        anyMatch = true;
        break;
      }
      if (!anyMatch) return;
      const evKind = isEnergy ? 'DepotEnergyChanged' : 'DepotCountChanged';
      const d = this.depotNotifyDepth++;
      let evObj = this.depotEventPool[d];
      if (!evObj) {
        evObj = {
          kind: evKind,
          sourceId: actorId,
          targetId: actorId,
          depotId,
          oldValue: oldVal,
          newValue: newVal,
        };
        this.depotEventPool[d] = evObj;
      } else {
        evObj.kind = evKind;
        evObj.sourceId = actorId;
        evObj.targetId = actorId;
        evObj.depotId = depotId;
        evObj.oldValue = oldVal;
        evObj.newValue = newVal;
      }
      try {
        this.dispatchEvent(evObj, host);
      } finally {
        this.depotNotifyDepth -= 1;
      }
    }
  }

  /** External helper to update character blackboard and fire 10042 BlackboardValueChanged. */
  setBlackboardValueExternal(
    actorId: string,
    key: string,
    val: number,
    host?: AffixRuntimeHost,
  ): number {
    const prev = this.getBlackboardValue(actorId, key);
    const next = Number.isFinite(val) ? val : 0;
    this.setBlackboardValue(actorId, key, next);
    if (host) {
      this.dispatchEvent(
        {
          kind: 'BlackboardValueChanged',
          sourceId: actorId,
          targetId: actorId,
          blackboardKey: key,
          oldValue: prev,
          newValue: next,
        },
        host,
      );
    }
    return next;
  }

  private applyAttributeDelta(
    actorId: string,
    attr: string,
    val: number,
    poolKind: 'in' | 'iso',
    host: AffixRuntimeHost,
  ): void {
    const g = host.getActorAttrs(actorId);
    if (!g || !Number.isFinite(val) || val === 0) return;
    const norm = normalizeAttributeModifier(attr, poolKind);
    if (norm.kind === 'pctIso') {
      g.addPctIsoBp(norm.baseAttr, val);
    } else if (norm.kind === 'pctIn' || norm.kind === 'pctOut') {
      g.addPctInBp(norm.baseAttr, val);
    } else if (norm.kind === 'addIso') {
      g.addFlatWithBackProp(norm.baseAttr, 'iso', val);
    } else if (norm.kind === 'addIn' || norm.kind === 'addOut') {
      g.addFlatWithBackProp(norm.baseAttr, 'in', val);
    } else {
      g.addDirectRateBp(norm.baseAttr, val);
    }
    if (this.hasListeners('AttributeChanged')) {
      this.dispatchEvent(
        {
          kind: 'AttributeChanged',
          targetId: actorId,
          attributeName: norm.baseAttr,
          newValue: g.getCombatFloat(norm.baseAttr),
        },
        host,
      );
    }
  }
}
