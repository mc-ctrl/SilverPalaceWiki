/**
 * Silver Palace Combat Simulator — URL Hash Share Codec & JSON Draft Validator (P5)
 *
 * Pure zero-DOM erasable TS (works identically in Node 24 & Browser/Worker).
 * Pipeline: CompactScenario -> UTF-8 -> CompressionStream('deflate-raw') -> base64url -> `#s=<payload>`.
 * Enforces strict compressed & decompressed size ceilings and safe JSON parsing.
 */

import { CLOCK_MODE } from './clocks.ts';
import {
  CONTACT_POLICY,
  RNG_MODE,
  validateScenarioStructure,
  type CombatScenario,
  type RosterLoadout,
  type ValidationIssue,
} from './contracts.ts';
import type {
  CharacterEquipmentLoadout,
  MainEquipmentLoadout,
  SubEquipmentSlotLoadout,
} from './attributes.ts';

export const SHARE_HASH_PREFIX = 's=';
export const SHARE_CODE_PREFIX = 'SP1-';
export const SHARE_CODEC_VERSION = 1;
export const MAX_SHARE_ENCODED_CHARS = 48_000;
export const MAX_SHARE_DECOMPRESSED_BYTES = 262_144;

const B64URL_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

const B64URL_LOOKUP = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64URL_ALPHABET.length; i++) {
    table[B64URL_ALPHABET.charCodeAt(i)] = i;
  }
  return table;
})();

export function encodeBase64Url(bytes: Uint8Array): string {
  let out = '';
  const len = bytes.length;
  for (let i = 0; i < len; i += 3) {
    const b0 = bytes[i]!;
    const has1 = i + 1 < len;
    const has2 = i + 2 < len;
    const b1 = has1 ? bytes[i + 1]! : 0;
    const b2 = has2 ? bytes[i + 2]! : 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    out += B64URL_ALPHABET[(triplet >>> 18) & 63]!;
    out += B64URL_ALPHABET[(triplet >>> 12) & 63]!;
    if (has1) out += B64URL_ALPHABET[(triplet >>> 6) & 63]!;
    if (has2) out += B64URL_ALPHABET[triplet & 63]!;
  }
  return out;
}

export function decodeBase64Url(str: string): Uint8Array | null {
  const clean = str.trim();
  if (clean.length === 0 || clean.length % 4 === 1) return null;
  const outLen = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let outPos = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = clean.charCodeAt(i);
    const c1 = clean.charCodeAt(i + 1);
    const has2 = i + 2 < clean.length;
    const has3 = i + 3 < clean.length;
    const c2 = has2 ? clean.charCodeAt(i + 2) : 0;
    const c3 = has3 ? clean.charCodeAt(i + 3) : 0;
    if (c0 >= 128 || c1 >= 128 || (has2 && c2 >= 128) || (has3 && c3 >= 128)) {
      return null;
    }
    const v0 = B64URL_LOOKUP[c0]!;
    const v1 = B64URL_LOOKUP[c1]!;
    const v2 = has2 ? B64URL_LOOKUP[c2]! : 0;
    const v3 = has3 ? B64URL_LOOKUP[c3]! : 0;
    if (v0 < 0 || v1 < 0 || (has2 && v2 < 0) || (has3 && v3 < 0)) {
      return null;
    }
    const triplet = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    out[outPos++] = (triplet >>> 16) & 0xff;
    if (has2) out[outPos++] = (triplet >>> 8) & 0xff;
    if (has3) out[outPos++] = triplet & 0xff;
  }
  return out;
}

function encodeUtf8(text: string): Uint8Array {
  const g = globalThis as unknown as {
    TextEncoder?: new () => { encode(s: string): Uint8Array };
  };
  if (typeof g.TextEncoder === 'function') {
    return new g.TextEncoder().encode(text);
  }
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let cp = text.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < text.length) {
      const lo = text.charCodeAt(++i);
      cp = 0x10000 + (((cp - 0xd800) << 10) | (lo - 0xdc00));
    }
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

function decodeUtf8(bytes: Uint8Array): string {
  const g = globalThis as unknown as {
    TextDecoder?: new (label?: string, opts?: { fatal?: boolean }) => {
      decode(b: Uint8Array): string;
    };
  };
  if (typeof g.TextDecoder === 'function') {
    return new g.TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b0 = bytes[i++]!;
    if (b0 < 0x80) out += String.fromCharCode(b0);
    else if ((b0 & 0xe0) === 0xc0) {
      const b1 = bytes[i++]!;
      out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0) {
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else {
      const b1 = bytes[i++]!;
      const b2 = bytes[i++]!;
      const b3 = bytes[i++]!;
      const cp =
        (((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f)) -
        0x10000;
      out += String.fromCharCode(0xd800 + (cp >> 10), 0xdc00 + (cp & 0x3ff));
    }
  }
  return out;
}

interface MinimalTransformStream {
  readonly readable: {
    getReader(): {
      read(): Promise<{ done: boolean; value?: Uint8Array }>;
      cancel?: () => Promise<void>;
    };
  };
  readonly writable: {
    getWriter(): {
      write(chunk: Uint8Array): Promise<void>;
      close(): Promise<void>;
    };
  };
}

async function runWebCompression(
  input: Uint8Array,
  mode: 'compress' | 'decompress',
  maxOutputBytes: number,
): Promise<Uint8Array> {
  const g = globalThis as unknown as {
    CompressionStream?: new (format: string) => MinimalTransformStream;
    DecompressionStream?: new (format: string) => MinimalTransformStream;
  };
  const Ctor = mode === 'compress' ? g.CompressionStream : g.DecompressionStream;
  if (typeof Ctor !== 'function') {
    throw new Error(`Web Streams ${mode} ('deflate-raw') unavailable in this runtime`);
  }
  const stream = new Ctor('deflate-raw');
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const writePromise = writer
    .write(input)
    .then(() => writer.close())
    .catch((err) => err as Error);

  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        total += value.byteLength;
        if (total > maxOutputBytes) {
          await reader.cancel?.();
          throw new Error(`Payload exceeds maximum size limit (${maxOutputBytes} bytes)`);
        }
        chunks.push(value);
      }
    }
  } catch (err) {
    await reader.cancel?.().catch(() => {});
    await writePromise;
    throw err;
  }
  const writeErr = await writePromise;
  if (writeErr instanceof Error) throw writeErr;

  const out = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    out.set(ch, offset);
    offset += ch.byteLength;
  }
  return out;
}

interface CompactEquipmentWire {
  /** [equipId, refineLevels?, enchants?([enchantId, level][])] */
  readonly m?: readonly unknown[];
  /** Uniform 4-slot 4-piece shorthand: [suitId, level, rarity, refineLevel] */
  readonly u?: readonly [number, number, number, number];
  /** Individual sub slots: [slot, suitId, level, rarity, refineLevel, overrides?([type, val][])][] */
  readonly s?: readonly (readonly unknown[])[];
  /** Custom sub-stats: [type, value][] */
  readonly cs?: readonly (readonly [string, number])[];
}

function compactEquipment(eq: CharacterEquipmentLoadout): CompactEquipmentWire {
  const out: Record<string, unknown> = {};
  if (eq.main) {
    const mTuple: unknown[] = [eq.main.equipId];
    const hasRef = Boolean(eq.main.refineLevels && eq.main.refineLevels.some((v) => v !== 0));
    const hasEnch = Boolean(eq.main.enchants && eq.main.enchants.length > 0);
    if (hasRef || hasEnch) {
      mTuple.push(eq.main.refineLevels ?? []);
    }
    if (hasEnch) {
      mTuple.push(eq.main.enchants!.map((e) => [e.enchantId, e.level]));
    }
    out.m = mTuple;
  }
  if (eq.subs && eq.subs.length > 0) {
    const subs = eq.subs;
    const isUniform4pc =
      subs.length === 4 &&
      subs[0]!.slot === 1 &&
      subs[1]!.slot === 2 &&
      subs[2]!.slot === 3 &&
      subs[3]!.slot === 4 &&
      subs.every(
        (sl) =>
          sl.suitId === subs[0]!.suitId &&
          sl.level === subs[0]!.level &&
          sl.rarity === subs[0]!.rarity &&
          (sl.refineLevel ?? 0) === (subs[0]!.refineLevel ?? 0) &&
          !sl.subAttrOverride,
      );
    if (isUniform4pc) {
      const f = subs[0]!;
      out.u = [f.suitId, f.level, f.rarity, f.refineLevel ?? 0];
    } else {
      out.s = subs.map((sl) => {
        const row: unknown[] = [sl.slot, sl.suitId, sl.level, sl.rarity, sl.refineLevel ?? 0];
        if (sl.subAttrOverride) {
          row.push(
            sl.subAttrOverride.refineId !== undefined
              ? [sl.subAttrOverride.type, sl.subAttrOverride.baseValue, sl.subAttrOverride.refineId]
              : [sl.subAttrOverride.type, sl.subAttrOverride.baseValue],
          );
        }
        return row;
      });
    }
  }
  if (eq.customSubStats && eq.customSubStats.length > 0) {
    out.cs = eq.customSubStats.map((st) => [st.type, st.value]);
  }
  return out as CompactEquipmentWire;
}

function hydrateEquipment(raw: unknown): CharacterEquipmentLoadout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  // Full uncompressed CharacterEquipmentLoadout passthrough
  if ('main' in o || 'subs' in o || 'customSubStats' in o) {
    return raw as CharacterEquipmentLoadout;
  }
  let main: MainEquipmentLoadout | undefined;
  if (Array.isArray(o.m) && typeof o.m[0] === 'number') {
    const refArr = Array.isArray(o.m[1]) ? (o.m[1] as number[]) : undefined;
    const enchArr = Array.isArray(o.m[2])
      ? (o.m[2] as readonly unknown[])
          .filter((item): item is [number, number] => Array.isArray(item) && item.length >= 2)
          .map(([enchantId, level]) => ({ enchantId: Number(enchantId), level: Number(level) }))
      : undefined;
    main = {
      equipId: Number(o.m[0]),
      ...(refArr && refArr.length > 0 ? { refineLevels: refArr } : {}),
      ...(enchArr && enchArr.length > 0 ? { enchants: enchArr } : {}),
    };
  }
  let subs: SubEquipmentSlotLoadout[] | undefined;
  if (Array.isArray(o.u) && o.u.length >= 4) {
    const [suitId, level, rarity, refineLevel] = o.u as [number, number, number, number];
    subs = ([1, 2, 3, 4] as const).map((slot) => ({
      slot,
      suitId: Number(suitId),
      level: Number(level),
      rarity: Number(rarity),
      refineLevel: Number(refineLevel),
    }));
  } else if (Array.isArray(o.s)) {
    subs = [];
    for (const row of o.s) {
      if (!Array.isArray(row) || row.length < 4) continue;
      const slotNum = Number(row[0]);
      if (slotNum !== 1 && slotNum !== 2 && slotNum !== 3 && slotNum !== 4) continue;
      const rawOv = row[5];
      const subAttrOverride =
        Array.isArray(rawOv) && rawOv.length >= 2 && typeof rawOv[0] === 'string'
          ? {
              type: rawOv[0],
              baseValue: Number(rawOv[1]),
              ...(typeof rawOv[2] === 'number' ? { refineId: rawOv[2] } : {}),
            }
          : undefined;
      subs.push({
        slot: slotNum,
        suitId: Number(row[1]),
        level: Number(row[2]),
        rarity: Number(row[3]),
        refineLevel: typeof row[4] === 'number' ? row[4] : 0,
        ...(subAttrOverride ? { subAttrOverride } : {}),
      });
    }
  }
  const customSubStats = Array.isArray(o.cs)
    ? (o.cs as readonly unknown[])
        .filter((it): it is [string, number] => Array.isArray(it) && it.length >= 2)
        .map(([type, value]) => ({ type: String(type), value: Number(value) }))
    : undefined;
  if (!main && (!subs || subs.length === 0) && (!customSubStats || customSubStats.length === 0)) {
    return undefined;
  }
  return {
    ...(main ? { main } : {}),
    ...(subs && subs.length > 0 ? { subs } : {}),
    ...(customSubStats && customSubStats.length > 0 ? { customSubStats } : {}),
  };
}

function pickNumericRecord(raw: unknown): Readonly<Record<string, number>> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeEquipment(eq: CharacterEquipmentLoadout | undefined): CharacterEquipmentLoadout | undefined {
  if (!eq || typeof eq !== 'object' || Array.isArray(eq)) return undefined;
  const main =
    eq.main && typeof eq.main === 'object'
      ? {
          equipId: Number(eq.main.equipId),
          ...(Array.isArray(eq.main.refineLevels) && eq.main.refineLevels.length > 0
            ? { refineLevels: eq.main.refineLevels.map(Number) }
            : {}),
          ...(Array.isArray(eq.main.enchants) && eq.main.enchants.length > 0
            ? {
                enchants: eq.main.enchants.map((e) => ({
                  enchantId: Number(e.enchantId),
                  level: Number(e.level),
                })),
              }
            : {}),
        }
      : undefined;
  const subs =
    Array.isArray(eq.subs) && eq.subs.length > 0
      ? eq.subs.map((sl) => ({
          slot: sl.slot,
          suitId: Number(sl.suitId),
          level: Number(sl.level),
          rarity: Number(sl.rarity),
          ...(sl.refineLevel !== undefined ? { refineLevel: Number(sl.refineLevel) } : {}),
          ...(sl.subAttrOverride
            ? {
                subAttrOverride: {
                  type: String(sl.subAttrOverride.type),
                  baseValue: Number(sl.subAttrOverride.baseValue),
                  ...(sl.subAttrOverride.refineId !== undefined
                    ? { refineId: Number(sl.subAttrOverride.refineId) }
                    : {}),
                },
              }
            : {}),
        }))
      : undefined;
  const customSubStats =
    Array.isArray(eq.customSubStats) && eq.customSubStats.length > 0
      ? eq.customSubStats.map((st) => ({
          type: String(st.type),
          value: Number(st.value),
        }))
      : undefined;
  if (!main && !subs && !customSubStats) return undefined;
  return {
    ...(main ? { main } : {}),
    ...(subs ? { subs } : {}),
    ...(customSubStats ? { customSubStats } : {}),
  };
}

/**
 * B07: Recursively whitelists ONLY public CombatScenario contract fields for sharing/exporting.
 * Strips any extraneous user notes or unknown properties (e.g. `memo`) at root, roster, enemy,
 * extraTargets, commands, switches, enemyScript, initialBuffs, and reactor levels without losing
 * any valid combat calculation field or precision.
 */
export function sanitizeScenarioForPublicShare(scenario: CombatScenario): CombatScenario {
  const roster: RosterLoadout[] = scenario.roster.map((m) => {
    const skillLevels = pickNumericRecord(m.skillLevels) ?? {};
    const extraPctOutBp = pickNumericRecord(m.extraPctOutBp);
    const extraFlatOut = pickNumericRecord(m.extraFlatOut);
    const extraRatesBp = pickNumericRecord(m.extraRatesBp);
    const panelOverrides = pickNumericRecord(m.panelOverrides);
    const equipment = sanitizeEquipment(m.equipment);
    const motive = m.motive
      ? {
          motiveId: Number(m.motive.motiveId),
          level: Number(m.motive.level),
          breakLevel: Number(m.motive.breakLevel),
          refineLevel: Number(m.motive.refineLevel),
        }
      : undefined;
    return {
      characterId: String(m.characterId),
      level: Number(m.level),
      ...(m.breakLevel !== undefined ? { breakLevel: Number(m.breakLevel) } : {}),
      constellation: Number(m.constellation),
      skillLevels,
      ...(m.talentNodes && m.talentNodes.length > 0
        ? { talentNodes: Array.from(new Set(m.talentNodes.map(Number))).sort((a, b) => a - b) }
        : {}),
      ...(m.passiveUnlocked === false ? { passiveUnlocked: false } : {}),
      ...(motive ? { motive } : {}),
      ...(equipment ? { equipment } : {}),
      ...(extraPctOutBp ? { extraPctOutBp } : {}),
      ...(extraFlatOut ? { extraFlatOut } : {}),
      ...(extraRatesBp ? { extraRatesBp } : {}),
      ...(panelOverrides ? { panelOverrides } : {}),
      ...(m.initialTags && m.initialTags.length > 0
        ? { initialTags: m.initialTags.map(Number) }
        : {}),
      ...(m.initialSpace !== undefined ? { initialSpace: String(m.initialSpace) } : {}),
      ...(m.initialPermanentLiquid !== undefined
        ? { initialPermanentLiquid: Number(m.initialPermanentLiquid) }
        : {}),
      ...(m.initialReactorEnergy !== undefined
        ? { initialReactorEnergy: Number(m.initialReactorEnergy) }
        : {}),
      ...(m.affixIds && m.affixIds.length > 0 ? { affixIds: m.affixIds.map(String) } : {}),
      ...(m.disableDefaultAffixes ? { disableDefaultAffixes: true } : {}),
    };
  });

  const e = scenario.enemy;
  const enemy: CombatScenario['enemy'] = {
    enemyId: String(e.enemyId),
    scenarioKey: String(e.scenarioKey),
    level: Number(e.level),
    ...(e.statMode !== undefined ? { statMode: e.statMode } : {}),
    ...(e.atkOverride !== undefined ? { atkOverride: Number(e.atkOverride) } : {}),
    ...(e.defenseOverride !== undefined ? { defenseOverride: Number(e.defenseOverride) } : {}),
    ...(e.maxHp !== undefined ? { maxHp: Number(e.maxHp) } : {}),
    ...(e.elementResOverride !== undefined ? { elementResOverride: Number(e.elementResOverride) } : {}),
    ...(e.resonanceResOverride !== undefined ? { resonanceResOverride: Number(e.resonanceResOverride) } : {}),
    ...(e.normalDmgRedOverride !== undefined ? { normalDmgRedOverride: Number(e.normalDmgRedOverride) } : {}),
    ...(e.maxStunOverride !== undefined ? { maxStunOverride: Number(e.maxStunOverride) } : {}),
    ...(e.stunTimeMsOverride !== undefined ? { stunTimeMsOverride: Number(e.stunTimeMsOverride) } : {}),
    ...(e.tenacityOverride !== undefined ? { tenacityOverride: Number(e.tenacityOverride) } : {}),
    ...(e.initialTeamShield !== undefined ? { initialTeamShield: Number(e.initialTeamShield) } : {}),
    ...(e.initialPersonalShield !== undefined ? { initialPersonalShield: Number(e.initialPersonalShield) } : {}),
    ...(e.lockOneHp !== undefined ? { lockOneHp: Boolean(e.lockOneHp) } : {}),
    ...(e.stunned !== undefined ? { stunned: Boolean(e.stunned) } : {}),
    ...(e.breakDefLoss !== undefined ? { breakDefLoss: Number(e.breakDefLoss) } : {}),
    ...(e.enableAutoAttacks !== undefined ? { enableAutoAttacks: Boolean(e.enableAutoAttacks) } : {}),
    ...(e.autoAttackMoveTagId !== undefined ? { autoAttackMoveTagId: Number(e.autoAttackMoveTagId) } : {}),
    ...(e.autoAttackStartWorldMs !== undefined ? { autoAttackStartWorldMs: Number(e.autoAttackStartWorldMs) } : {}),
    ...(e.counterattackAttr253Bp !== undefined ? { counterattackAttr253Bp: Number(e.counterattackAttr253Bp) } : {}),
    ...(e.abnormalThreshold !== undefined ? { abnormalThreshold: Number(e.abnormalThreshold) } : {}),
    ...(e.enableWeakExtension !== undefined ? { enableWeakExtension: Boolean(e.enableWeakExtension) } : {}),
    ...(e.weakExtensionBudgetMs !== undefined ? { weakExtensionBudgetMs: Number(e.weakExtensionBudgetMs) } : {}),
    ...(e.chainStaticWeaken !== undefined ? { chainStaticWeaken: Boolean(e.chainStaticWeaken) } : {}),
    ...(e.staticWeakenDurationMsOverride !== undefined
      ? { staticWeakenDurationMsOverride: Number(e.staticWeakenDurationMsOverride) }
      : {}),
    ...(e.stunChannelMode !== undefined ? { stunChannelMode: e.stunChannelMode } : {}),
    ...(e.staggerTriggerCountOverride !== undefined
      ? { staggerTriggerCountOverride: Number(e.staggerTriggerCountOverride) }
      : {}),
    ...(e.stunSubRateBpOverride !== undefined ? { stunSubRateBpOverride: Number(e.stunSubRateBpOverride) } : {}),
    ...(e.bleedTypeCoeff !== undefined ? { bleedTypeCoeff: Number(e.bleedTypeCoeff) } : {}),
  };

  const extraTargets =
    scenario.extraTargets && scenario.extraTargets.length > 0
      ? scenario.extraTargets.map((et) => ({
          targetId: String(et.targetId),
          ...(et.label !== undefined ? { label: String(et.label) } : {}),
          ...(et.level !== undefined ? { level: Number(et.level) } : {}),
          ...(et.defenseOverride !== undefined ? { defenseOverride: Number(et.defenseOverride) } : {}),
          ...(et.maxHp !== undefined ? { maxHp: Number(et.maxHp) } : {}),
          ...(et.lockOneHp !== undefined ? { lockOneHp: Boolean(et.lockOneHp) } : {}),
          ...(et.elementResOverride !== undefined ? { elementResOverride: Number(et.elementResOverride) } : {}),
          ...(et.resonanceResOverride !== undefined ? { resonanceResOverride: Number(et.resonanceResOverride) } : {}),
          ...(et.normalDmgRedOverride !== undefined ? { normalDmgRedOverride: Number(et.normalDmgRedOverride) } : {}),
          ...(et.stunned !== undefined ? { stunned: Boolean(et.stunned) } : {}),
          ...(et.breakDefLoss !== undefined ? { breakDefLoss: Number(et.breakDefLoss) } : {}),
          ...(et.maxStun !== undefined ? { maxStun: Number(et.maxStun) } : {}),
          ...(et.stunTimeMs !== undefined ? { stunTimeMs: Number(et.stunTimeMs) } : {}),
          ...(et.abnormalThreshold !== undefined ? { abnormalThreshold: Number(et.abnormalThreshold) } : {}),
          ...(et.enableWeakExtension !== undefined ? { enableWeakExtension: Boolean(et.enableWeakExtension) } : {}),
          ...(et.weakExtensionBudgetMs !== undefined
            ? { weakExtensionBudgetMs: Number(et.weakExtensionBudgetMs) }
            : {}),
          ...(et.chainStaticWeaken !== undefined ? { chainStaticWeaken: Boolean(et.chainStaticWeaken) } : {}),
          ...(et.staticWeakenDurationMsOverride !== undefined
            ? { staticWeakenDurationMsOverride: Number(et.staticWeakenDurationMsOverride) }
            : {}),
          ...(et.stunChannelMode !== undefined ? { stunChannelMode: et.stunChannelMode } : {}),
          ...(et.staggerTriggerCountOverride !== undefined
            ? { staggerTriggerCountOverride: Number(et.staggerTriggerCountOverride) }
            : {}),
          ...(et.stunSubRateBpOverride !== undefined
            ? { stunSubRateBpOverride: Number(et.stunSubRateBpOverride) }
            : {}),
          ...(et.bleedTypeCoeff !== undefined ? { bleedTypeCoeff: Number(et.bleedTypeCoeff) } : {}),
        }))
      : undefined;

  const commands: CombatScenario['commands'] = scenario.commands.map((c) => ({
    id: String(c.id),
    characterId: String(c.characterId),
    ...(c.kind !== undefined ? { kind: c.kind } : {}),
    skillId: String(c.skillId),
    ...(c.trigger !== undefined ? { trigger: c.trigger } : {}),
    anchor:
      c.anchor.type === 'relative'
        ? {
            type: 'relative' as const,
            afterCmdId: String(c.anchor.afterCmdId),
            localFrame: Number(c.anchor.localFrame),
          }
        : {
            type: 'world' as const,
            timeMs: Number(c.anchor.timeMs),
          },
    contactPolicy: c.contactPolicy,
    ...(c.preDefuse !== undefined ? { preDefuse: c.preDefuse } : {}),
    ...(c.distanceCm !== undefined ? { distanceCm: c.distanceCm } : {}),
    ...(c.horizontalDistanceCm !== undefined ? { horizontalDistanceCm: c.horizontalDistanceCm } : {}),
    ...(c.moveSector ? { moveSector: { mode: c.moveSector.mode, index: c.moveSector.index } } : {}),
    ...(c.contactFrame !== undefined ? { contactFrame: Number(c.contactFrame) } : {}),
    ...(c.holdDurationMs !== undefined ? { holdDurationMs: Number(c.holdDurationMs) } : {}),
    ...(c.critHits !== undefined ? { critHits: String(c.critHits) } : {}),
    ...(c.targetId !== undefined ? { targetId: String(c.targetId) } : {}),
    ...(c.targetPolicy !== undefined ? { targetPolicy: c.targetPolicy } : {}),
    ...(c.cleaveCount !== undefined ? { cleaveCount: Number(c.cleaveCount) } : {}),
  }));

  const switchCommands =
    scenario.switchCommands && scenario.switchCommands.length > 0
      ? scenario.switchCommands.map((sw) => ({
          timeMs: Number(sw.timeMs),
          toCharacterId: String(sw.toCharacterId),
          ...(sw.force ? { force: true } : {}),
        }))
      : undefined;

  const enemyScript =
    scenario.enemyScript && scenario.enemyScript.length > 0
      ? scenario.enemyScript.map((es) => ({
          id: String(es.id),
          skillTagId: Number(es.skillTagId),
          startWorldMs: Number(es.startWorldMs),
        }))
      : undefined;

  const initialBuffs =
    scenario.initialBuffs && scenario.initialBuffs.length > 0
      ? scenario.initialBuffs.map((ib) => ({
          targetId: String(ib.targetId),
          sourceId: String(ib.sourceId),
          buffId: Number(ib.buffId),
          ...(ib.level !== undefined ? { level: Number(ib.level) } : {}),
          ...(ib.stacks !== undefined ? { stacks: Number(ib.stacks) } : {}),
          ...(ib.overrideDurationMs !== undefined ? { overrideDurationMs: Number(ib.overrideDurationMs) } : {}),
          ...(ib.defOverride !== undefined ? { defOverride: ib.defOverride } : {}),
        }))
      : undefined;

  const initialTeamResources = pickNumericRecord(scenario.initialTeamResources);
  const initialSharedReactorElements = pickNumericRecord(scenario.initialSharedReactorElements);
  const reactor =
    scenario.reactor &&
    (scenario.reactor.enabled || Object.keys(scenario.reactor.equippedByCharacter ?? {}).length > 0)
      ? {
          enabled: Boolean(scenario.reactor.enabled),
          equippedByCharacter: Object.fromEntries(
            Object.entries(scenario.reactor.equippedByCharacter ?? {}).map(([cid, list]) => [
              String(cid),
              Array.isArray(list) ? list.map(Number) : [],
            ]),
          ),
          ...(scenario.reactor.maxTeamPower !== undefined
            ? { maxTeamPower: Number(scenario.reactor.maxTeamPower) }
            : {}),
        }
      : undefined;

  const envRaw = scenario.environment;
  const environment =
    envRaw &&
    (envRaw.stagePresetId !== undefined ||
      (envRaw.envTeamAtkPctBp !== undefined && envRaw.envTeamAtkPctBp !== 0) ||
      envRaw.initialFullUlt === true ||
      (envRaw.roomAffixId !== undefined && envRaw.roomAffixId !== ''))
      ? {
          ...(envRaw.stagePresetId !== undefined && envRaw.stagePresetId !== ''
            ? { stagePresetId: String(envRaw.stagePresetId) }
            : {}),
          ...(envRaw.envTeamAtkPctBp !== undefined && envRaw.envTeamAtkPctBp !== 0
            ? { envTeamAtkPctBp: Number(envRaw.envTeamAtkPctBp) }
            : {}),
          ...(envRaw.initialFullUlt ? { initialFullUlt: true } : {}),
          ...(envRaw.roomAffixId !== undefined && envRaw.roomAffixId !== ''
            ? { roomAffixId: String(envRaw.roomAffixId) }
            : {}),
        }
      : undefined;

  return {
    schemaVersion: String(scenario.schemaVersion),
    packHash: String(scenario.packHash),
    clockMode: scenario.clockMode,
    fps: scenario.fps,
    rngMode: scenario.rngMode,
    ...(scenario.critPolicy !== undefined ? { critPolicy: scenario.critPolicy } : {}),
    ...(scenario.applyAttackSpeed !== undefined ? { applyAttackSpeed: Boolean(scenario.applyAttackSpeed) } : {}),
    seed: Number(scenario.seed),
    durationMs: Number(scenario.durationMs),
    ...(scenario.allowExperimentalCharacters ? { allowExperimentalCharacters: true } : {}),
    ...(scenario.resourcePolicy !== undefined ? { resourcePolicy: scenario.resourcePolicy } : {}),
    ...(scenario.reactorMode !== undefined ? { reactorMode: scenario.reactorMode } : {}),
    ...(scenario.initialSharedReactorEnergy !== undefined
      ? { initialSharedReactorEnergy: Number(scenario.initialSharedReactorEnergy) }
      : {}),
    ...(initialSharedReactorElements ? { initialSharedReactorElements } : {}),
    ...(initialTeamResources ? { initialTeamResources } : {}),
    ...(scenario.staminaRegenPerSec !== undefined ? { staminaRegenPerSec: Number(scenario.staminaRegenPerSec) } : {}),
    ...(scenario.maxTeamStamina !== undefined ? { maxTeamStamina: Number(scenario.maxTeamStamina) } : {}),
    roster,
    enemy,
    ...(scenario.resonanceOverflowPolicy !== undefined
      ? { resonanceOverflowPolicy: scenario.resonanceOverflowPolicy }
      : {}),
    ...(scenario.resourceSequenceScope !== undefined
      ? { resourceSequenceScope: scenario.resourceSequenceScope }
      : {}),
    ...(scenario.blackIronTickRoutePolicy !== undefined
      ? { blackIronTickRoutePolicy: scenario.blackIronTickRoutePolicy }
      : {}),
    ...(scenario.resonanceScaleRounding !== undefined
      ? { resonanceScaleRounding: scenario.resonanceScaleRounding }
      : {}),
    ...(reactor ? { reactor } : {}),
    ...(environment ? { environment } : {}),
    ...(scenario.rotationMode !== undefined && scenario.rotationMode !== 'single'
      ? { rotationMode: scenario.rotationMode }
      : {}),
    ...(scenario.cycleStartWorldMs !== undefined
      ? { cycleStartWorldMs: Number(scenario.cycleStartWorldMs) }
      : {}),
    ...(scenario.carryPersonalReactorOnRepeat ? { carryPersonalReactorOnRepeat: true } : {}),
    ...(scenario.offensiveAssist ? { offensiveAssist: true } : {}),
    ...(enemyScript ? { enemyScript } : {}),
    ...(extraTargets ? { extraTargets } : {}),
    ...(scenario.summonDefOverrides && Object.keys(scenario.summonDefOverrides).length > 0
      ? { summonDefOverrides: scenario.summonDefOverrides }
      : {}),
    ...(initialBuffs ? { initialBuffs } : {}),
    ...(switchCommands ? { switchCommands } : {}),
    commands,
  };
}

function compactRosterMember(member: RosterLoadout): Record<string, unknown> {
  const out: Record<string, unknown> = { ...member };
  if (member.equipment) {
    delete out.equipment;
    const ceq = compactEquipment(member.equipment);
    if (Object.keys(ceq).length > 0) out.eq = ceq;
  }
  if (member.talentNodes !== undefined) {
    delete out.talentNodes;
    if (member.talentNodes.length > 0) {
      out.tn = Array.from(new Set(member.talentNodes)).sort((a, b) => a - b);
    }
  }
  if (member.passiveUnlocked !== undefined) {
    delete out.passiveUnlocked;
    if (member.passiveUnlocked === false) out.pu = 0;
  }
  if (member.initialPermanentLiquid !== undefined) {
    delete out.initialPermanentLiquid;
    if (member.initialPermanentLiquid !== 0) out.ipl = member.initialPermanentLiquid;
  }
  if (member.initialReactorEnergy !== undefined) {
    delete out.initialReactorEnergy;
    if (member.initialReactorEnergy !== 0) out.ire = member.initialReactorEnergy;
  }
  return out;
}

function hydrateRosterMember(raw: unknown): RosterLoadout | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const hasCompactEq = 'eq' in obj && !('equipment' in obj);
  const hasCompactTn = 'tn' in obj && !('talentNodes' in obj);
  const hasCompactPu = 'pu' in obj && !('passiveUnlocked' in obj);
  const hasCompactIpl = 'ipl' in obj && !('initialPermanentLiquid' in obj);
  const hasCompactIre = 'ire' in obj && !('initialReactorEnergy' in obj);
  if (!hasCompactEq && !hasCompactTn && !hasCompactPu && !hasCompactIpl && !hasCompactIre) {
    return raw as RosterLoadout;
  }
  const rest = { ...obj };
  let eq: CharacterEquipmentLoadout | undefined;
  if (hasCompactEq) {
    eq = hydrateEquipment(rest.eq);
    delete rest.eq;
  }
  let talentNodes: number[] | undefined;
  if (hasCompactTn) {
    if (Array.isArray(rest.tn)) {
      talentNodes = (rest.tn as unknown[]).map((x) => Number(x));
    }
    delete rest.tn;
  }
  let passiveUnlocked: boolean | undefined;
  if (hasCompactPu) {
    passiveUnlocked = Boolean(rest.pu);
    delete rest.pu;
  }
  let initialPermanentLiquid: number | undefined;
  if (hasCompactIpl) {
    initialPermanentLiquid = Number(rest.ipl);
    delete rest.ipl;
  }
  let initialReactorEnergy: number | undefined;
  if (hasCompactIre) {
    initialReactorEnergy = Number(rest.ire);
    delete rest.ire;
  }
  return {
    ...(rest as unknown as RosterLoadout),
    ...(eq ? { equipment: eq } : {}),
    ...(talentNodes && talentNodes.length > 0 ? { talentNodes } : {}),
    ...(passiveUnlocked !== undefined ? { passiveUnlocked } : {}),
    ...(initialPermanentLiquid !== undefined ? { initialPermanentLiquid } : {}),
    ...(initialReactorEnergy !== undefined ? { initialReactorEnergy } : {}),
  };
}

interface CompactShareEnvelope {
  readonly v: number;
  readonly sv: string;
  readonly ph: string;
  readonly cm?: CombatScenario['clockMode'];
  readonly fps?: CombatScenario['fps'];
  readonly rm?: CombatScenario['rngMode'];
  readonly asr?: boolean;
  readonly cp?: CombatScenario['critPolicy'];
  readonly seed?: number;
  readonly dur: number;
  readonly exp?: boolean;
  readonly rp?: CombatScenario['resourcePolicy'];
  readonly rtm?: CombatScenario['reactorMode'];
  readonly isre?: number;
  readonly isrel?: CombatScenario['initialSharedReactorElements'];
  readonly itr?: CombatScenario['initialTeamResources'];
  readonly sr?: number;
  readonly ms?: number;
  readonly r: readonly Record<string, unknown>[];
  readonly e: CombatScenario['enemy'];
  readonly ro?: CombatScenario['resonanceOverflowPolicy'];
  readonly rss?: CombatScenario['resourceSequenceScope'];
  readonly bip?: CombatScenario['blackIronTickRoutePolicy'];
  readonly rsr?: CombatScenario['resonanceScaleRounding'];
  readonly rx?: {
    readonly on: 0 | 1;
    readonly eq: Readonly<Record<string, readonly number[]>>;
    readonly mp?: number;
  };
  readonly env?: CombatScenario['environment'];
  readonly rotm?: CombatScenario['rotationMode'];
  readonly csw?: number;
  readonly cpr?: boolean;
  readonly oa?: 1 | boolean;
  readonly es?: CombatScenario['enemyScript'];
  readonly et?: CombatScenario['extraTargets'];
  readonly so?: CombatScenario['summonDefOverrides'];
  readonly ib?: CombatScenario['initialBuffs'];
  readonly sw?: CombatScenario['switchCommands'];
  readonly c: CombatScenario['commands'];
}

function compactScenario(scenario: CombatScenario): CompactShareEnvelope {
  const env: Record<string, unknown> = {
    v: SHARE_CODEC_VERSION,
    sv: scenario.schemaVersion,
    ph: scenario.packHash,
    dur: scenario.durationMs,
    r: scenario.roster.map(compactRosterMember),
    e: scenario.enemy,
    c: scenario.commands,
  };
  if (scenario.clockMode !== CLOCK_MODE.EngineTick) env.cm = scenario.clockMode;
  if (scenario.fps !== 60) env.fps = scenario.fps;
  if (scenario.applyAttackSpeed !== undefined) env.asr = scenario.applyAttackSpeed;
  if (scenario.rngMode !== RNG_MODE.Deterministic) env.rm = scenario.rngMode;
  if (scenario.critPolicy) env.cp = scenario.critPolicy;
  if (scenario.seed !== 20261229) env.seed = scenario.seed;
  if (scenario.allowExperimentalCharacters) env.exp = true;
  if (scenario.resourcePolicy && scenario.resourcePolicy !== 'strict') env.rp = scenario.resourcePolicy;
  if (scenario.reactorMode && scenario.reactorMode !== 'personal') env.rtm = scenario.reactorMode;
  if (scenario.initialSharedReactorEnergy !== undefined) env.isre = scenario.initialSharedReactorEnergy;
  if (scenario.initialSharedReactorElements && Object.keys(scenario.initialSharedReactorElements).length > 0) {
    env.isrel = scenario.initialSharedReactorElements;
  }
  if (scenario.initialTeamResources && Object.keys(scenario.initialTeamResources).length > 0) {
    env.itr = scenario.initialTeamResources;
  }
  if (scenario.staminaRegenPerSec) env.sr = scenario.staminaRegenPerSec;
  if (scenario.maxTeamStamina && scenario.maxTeamStamina !== 100) env.ms = scenario.maxTeamStamina;
  if (scenario.resonanceOverflowPolicy && scenario.resonanceOverflowPolicy !== 'trigger_owner') {
    env.ro = scenario.resonanceOverflowPolicy;
  }
  if (scenario.resourceSequenceScope && scenario.resourceSequenceScope !== 'per_task') {
    env.rss = scenario.resourceSequenceScope;
  }
  if (scenario.blackIronTickRoutePolicy && scenario.blackIronTickRoutePolicy !== 'table_default') {
    env.bip = scenario.blackIronTickRoutePolicy;
  }
  if (scenario.resonanceScaleRounding && scenario.resonanceScaleRounding !== 'round4') {
    env.rsr = scenario.resonanceScaleRounding;
  }
  if (
    scenario.reactor &&
    (scenario.reactor.enabled ||
      Object.keys(scenario.reactor.equippedByCharacter).length > 0 ||
      scenario.reactor.maxTeamPower !== undefined)
  ) {
    env.rx = {
      on: scenario.reactor.enabled ? 1 : 0,
      eq: scenario.reactor.equippedByCharacter,
      ...(scenario.reactor.maxTeamPower !== undefined
        ? { mp: scenario.reactor.maxTeamPower }
        : {}),
    };
  }
  if (scenario.environment) {
    const cleanEnv: Record<string, unknown> = {};
    if (scenario.environment.stagePresetId) cleanEnv.stagePresetId = scenario.environment.stagePresetId;
    if (scenario.environment.envTeamAtkPctBp) cleanEnv.envTeamAtkPctBp = scenario.environment.envTeamAtkPctBp;
    if (scenario.environment.initialFullUlt) cleanEnv.initialFullUlt = true;
    if (scenario.environment.roomAffixId) cleanEnv.roomAffixId = scenario.environment.roomAffixId;
    if (Object.keys(cleanEnv).length > 0) env.env = cleanEnv;
  }
  if (scenario.rotationMode && scenario.rotationMode !== 'single') {
    env.rotm = scenario.rotationMode;
  }
  if (scenario.cycleStartWorldMs !== undefined && scenario.cycleStartWorldMs > 0) {
    env.csw = scenario.cycleStartWorldMs;
  }
  if (scenario.carryPersonalReactorOnRepeat) {
    env.cpr = true;
  }
  if (scenario.offensiveAssist) {
    env.oa = 1;
  }
  if (scenario.enemyScript && scenario.enemyScript.length > 0) env.es = scenario.enemyScript;
  if (scenario.extraTargets && scenario.extraTargets.length > 0) env.et = scenario.extraTargets;
  if (scenario.summonDefOverrides && Object.keys(scenario.summonDefOverrides).length > 0) {
    env.so = scenario.summonDefOverrides;
  }
  if (scenario.initialBuffs && scenario.initialBuffs.length > 0) env.ib = scenario.initialBuffs;
  if (scenario.switchCommands && scenario.switchCommands.length > 0) env.sw = scenario.switchCommands;
  return env as unknown as CompactShareEnvelope;
}

function hasUnsafeKeys(obj: unknown, depth = 0): boolean {
  if (depth > 16 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    return obj.some((item) => hasUnsafeKeys(item, depth + 1));
  }
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return true;
    if (hasUnsafeKeys((obj as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function hydrateEnvelope(raw: unknown): {
  readonly scenario: CombatScenario | null;
  readonly issues: readonly ValidationIssue[];
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      scenario: null,
      issues: [{ severity: 'error', code: 'INVALID_TYPE', message: 'Root payload must be a JSON object', path: 'scenario' }],
    };
  }
  if (hasUnsafeKeys(raw)) {
    return {
      scenario: null,
      issues: [{ severity: 'error', code: 'UNSAFE_KEYS', message: 'Payload contains forbidden prototype keys', path: 'scenario' }],
    };
  }
  const o = raw as Record<string, unknown>;

  // Branch A: Compact share envelope (`v: 1`)
  let candidate: unknown;
  if (o.v === SHARE_CODEC_VERSION && !('schemaVersion' in o)) {
    if (typeof o.sv !== 'string' || typeof o.ph !== 'string') {
      return {
        scenario: null,
        issues: [{ severity: 'error', code: 'MISSING_FIELD', message: 'Compact envelope missing sv/ph', path: 'scenario' }],
      };
    }
    if (!Array.isArray(o.r) || !o.e || typeof o.e !== 'object' || Array.isArray(o.e) || !Array.isArray(o.c)) {
      return {
        scenario: null,
        issues: [{ severity: 'error', code: 'MISSING_FIELD', message: 'Compact envelope missing r/e/c', path: 'scenario' }],
      };
    }
    const hydratedRoster: RosterLoadout[] = [];
    for (let i = 0; i < o.r.length; i++) {
      const m = hydrateRosterMember(o.r[i]);
      if (!m) {
        return {
          scenario: null,
          issues: [{ severity: 'error', code: 'INVALID_TYPE', message: `Invalid roster entry at index ${i}`, path: `scenario.roster[${i}]` }],
        };
      }
      hydratedRoster.push(m);
    }
    const hydratedCommands: unknown[] = [];
    for (let i = 0; i < o.c.length; i++) {
      const item = o.c[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        hydratedCommands.push(item);
      } else {
        const rec = item as Record<string, unknown>;
        hydratedCommands.push({
          ...rec,
          contactPolicy: rec.contactPolicy ?? CONTACT_POLICY.FirstValidFrame,
        });
      }
    }
    candidate = {
      schemaVersion: o.sv,
      packHash: o.ph,
      clockMode: o.cm ?? CLOCK_MODE.EngineTick,
      fps: o.fps ?? 60,
      ...(o.asr !== undefined ? { applyAttackSpeed: o.asr } : {}),
      rngMode: o.rm ?? RNG_MODE.Deterministic,
      ...(o.cp !== undefined ? { critPolicy: o.cp } : {}),
      seed: o.seed ?? 20261229,
      durationMs: o.dur,
      ...(o.exp ? { allowExperimentalCharacters: true } : {}),
      ...(o.rp !== undefined ? { resourcePolicy: o.rp } : {}),
      ...(o.rtm !== undefined ? { reactorMode: o.rtm } : {}),
      ...(o.isre !== undefined ? { initialSharedReactorEnergy: o.isre } : {}),
      ...(o.isrel !== undefined ? { initialSharedReactorElements: o.isrel } : {}),
      ...(o.itr !== undefined ? { initialTeamResources: o.itr } : {}),
      ...(o.sr !== undefined ? { staminaRegenPerSec: o.sr } : {}),
      ...(o.ms !== undefined ? { maxTeamStamina: o.ms } : {}),
      roster: hydratedRoster,
      enemy: o.e,
      ...(o.ro !== undefined ? { resonanceOverflowPolicy: o.ro } : {}),
      ...(o.rss !== undefined ? { resourceSequenceScope: o.rss } : {}),
      ...(o.bip !== undefined ? { blackIronTickRoutePolicy: o.bip } : {}),
      ...(o.rsr !== undefined ? { resonanceScaleRounding: o.rsr } : {}),
      ...(o.rx && typeof o.rx === 'object' && !Array.isArray(o.rx)
        ? {
            reactor: {
              enabled: Boolean((o.rx as { on?: number }).on),
              equippedByCharacter: (o.rx as { eq?: Record<string, number[]> }).eq ?? {},
              ...(typeof (o.rx as { mp?: unknown }).mp === 'number'
                ? { maxTeamPower: (o.rx as { mp: number }).mp }
                : {}),
            },
          }
        : {}),
      ...(o.env && typeof o.env === 'object' && !Array.isArray(o.env)
        ? { environment: o.env }
        : {}),
      ...(o.rotm !== undefined ? { rotationMode: o.rotm } : {}),
      ...(o.csw !== undefined ? { cycleStartWorldMs: o.csw } : {}),
      ...(o.cpr ? { carryPersonalReactorOnRepeat: true } : {}),
      ...(o.oa ? { offensiveAssist: true } : {}),
      ...(o.es !== undefined ? { enemyScript: o.es } : {}),
      ...(o.et !== undefined ? { extraTargets: o.et } : {}),
      ...(o.so && typeof o.so === 'object' && !Array.isArray(o.so)
        ? { summonDefOverrides: o.so }
        : {}),
      ...(o.ib !== undefined ? { initialBuffs: o.ib } : {}),
      ...(o.sw !== undefined ? { switchCommands: o.sw } : {}),
      commands: hydratedCommands,
    };
  } else {
    // Branch B: Full CombatScenario JSON — MUST pass full structural validation!
    candidate = raw;
  }

  const report = validateScenarioStructure(candidate);
  if (!report.ok) {
    return { scenario: null, issues: report.issues };
  }
  return { scenario: candidate as CombatScenario, issues: report.issues };
}

/**
 * Encodes a CombatScenario into a `#s=<base64url(deflate-raw(json))>` URL hash fragment.
 */
export async function encodeScenarioToShareHash(scenario: CombatScenario): Promise<string> {
  const clean = sanitizeScenarioForPublicShare(scenario);
  const compact = compactScenario(clean);
  const utf8 = encodeUtf8(JSON.stringify(compact));
  if (utf8.byteLength > MAX_SHARE_DECOMPRESSED_BYTES) {
    throw new Error(`Scenario JSON exceeds ${MAX_SHARE_DECOMPRESSED_BYTES} byte share cap`);
  }
  const deflated = await runWebCompression(utf8, 'compress', MAX_SHARE_DECOMPRESSED_BYTES);
  const b64 = encodeBase64Url(deflated);
  if (b64.length > MAX_SHARE_ENCODED_CHARS) {
    throw new Error(`Compressed share payload exceeds ${MAX_SHARE_ENCODED_CHARS} chars`);
  }
  return `#${SHARE_HASH_PREFIX}${b64}`;
}

/**
 * Phase D2: Encodes a CombatScenario into a compact paste-friendly text share code (`SP1-...`),
 * using the exact same deflate-raw + base64url envelope as `#s=` URL hashes.
 */
export async function encodeScenarioToShareCode(scenario: CombatScenario): Promise<string> {
  const hash = await encodeScenarioToShareHash(scenario);
  return `${SHARE_CODE_PREFIX}${hash.slice(1 + SHARE_HASH_PREFIX.length)}`;
}

/**
 * Phase D2: Decodes a compact `SP1-...` text share code, `#s=...` hash, or full URL containing `#s=...`.
 */
export async function decodeScenarioFromShareCode(
  rawInput: string,
  expectedPackHash?: string,
): Promise<ShareDecodeResult> {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY_HASH', message: 'Empty share code' };
  }
  if (trimmed.startsWith(SHARE_CODE_PREFIX)) {
    return decodeScenarioFromShareHash(
      `#${SHARE_HASH_PREFIX}${trimmed.slice(SHARE_CODE_PREFIX.length)}`,
      expectedPackHash,
    );
  }
  const hashIdx = trimmed.indexOf(`#${SHARE_HASH_PREFIX}`);
  if (hashIdx >= 0) {
    return decodeScenarioFromShareHash(trimmed.slice(hashIdx), expectedPackHash);
  }
  return decodeScenarioFromShareHash(trimmed, expectedPackHash);
}

export type ShareDecodeResult =
  | {
      readonly ok: true;
      readonly scenario: CombatScenario;
      readonly packHashMismatch: boolean;
      readonly originalPackHash: string;
    }
  | {
      readonly ok: false;
      readonly errorCode:
        | 'EMPTY_HASH'
        | 'PAYLOAD_TOO_LARGE'
        | 'INVALID_BASE64'
        | 'DECOMPRESS_FAILED'
        | 'INVALID_JSON'
        | 'INVALID_SCHEMA';
      readonly message: string;
      readonly issues?: readonly ValidationIssue[];
    };

/**
 * Safely decodes a `#s=...` hash (or raw base64url payload) into a validated CombatScenario.
 * Never mutates prototypes or executes dynamic code.
 */
export async function decodeScenarioFromShareHash(
  rawHash: string,
  expectedPackHash?: string,
): Promise<ShareDecodeResult> {
  const trimmed = rawHash.trim().replace(/^#/, '');
  if (!trimmed) {
    return { ok: false, errorCode: 'EMPTY_HASH', message: 'Empty share hash' };
  }
  let payload = trimmed;
  if (trimmed.startsWith(SHARE_HASH_PREFIX)) {
    payload = trimmed.slice(SHARE_HASH_PREFIX.length);
  } else {
    // Allow `#foo=1&s=...`
    const parts = trimmed.split('&');
    const found = parts.find((part) => part.startsWith(SHARE_HASH_PREFIX));
    if (found) payload = found.slice(SHARE_HASH_PREFIX.length);
  }
  if (!payload) {
    return { ok: false, errorCode: 'EMPTY_HASH', message: 'Missing s= share payload' };
  }
  if (payload.length > MAX_SHARE_ENCODED_CHARS) {
    return {
      ok: false,
      errorCode: 'PAYLOAD_TOO_LARGE',
      message: `Share link exceeds ${MAX_SHARE_ENCODED_CHARS} character limit`,
    };
  }
  const bytes = decodeBase64Url(payload);
  if (!bytes) {
    return {
      ok: false,
      errorCode: 'INVALID_BASE64',
      message: 'Malformed base64url share payload',
    };
  }

  let inflated: Uint8Array;
  try {
    inflated = await runWebCompression(bytes, 'decompress', MAX_SHARE_DECOMPRESSED_BYTES);
  } catch (err) {
    return {
      ok: false,
      errorCode: 'DECOMPRESS_FAILED',
      message: err instanceof Error ? err.message : 'Failed to decompress share payload',
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeUtf8(inflated));
  } catch {
    return {
      ok: false,
      errorCode: 'INVALID_JSON',
      message: 'Decompressed payload is not valid UTF-8 JSON',
    };
  }

  const hydrated = hydrateEnvelope(parsed);
  if (!hydrated.scenario) {
    const first = hydrated.issues[0];
    return {
      ok: false,
      errorCode: 'INVALID_SCHEMA',
      message: first
        ? `${first.path ? `${first.path}: ` : ''}${first.message}`
        : 'Share payload does not match CombatScenario schema',
      issues: hydrated.issues,
    };
  }
  const scenario = hydrated.scenario;

  const originalPackHash = scenario.packHash;
  const packHashMismatch = Boolean(expectedPackHash && originalPackHash !== expectedPackHash);
  return { ok: true, scenario, packHashMismatch, originalPackHash };
}

/**
 * Safely parses an imported JSON string into a structurally validated CombatScenario.
 */
export function parseScenarioJson(
  rawJson: string,
  expectedPackHash?: string,
): ShareDecodeResult {
  if (rawJson.length > MAX_SHARE_DECOMPRESSED_BYTES) {
    return {
      ok: false,
      errorCode: 'PAYLOAD_TOO_LARGE',
      message: `JSON exceeds ${MAX_SHARE_DECOMPRESSED_BYTES} byte limit`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errorCode: 'INVALID_JSON', message: 'Invalid JSON syntax' };
  }
  const hydrated = hydrateEnvelope(parsed);
  if (!hydrated.scenario) {
    const first = hydrated.issues[0];
    return {
      ok: false,
      errorCode: 'INVALID_SCHEMA',
      message: first
        ? `${first.path ? `${first.path}: ` : ''}${first.message}`
        : 'JSON does not match CombatScenario structure',
      issues: hydrated.issues,
    };
  }
  const scenario = hydrated.scenario;
  const originalPackHash = scenario.packHash;
  const packHashMismatch = Boolean(expectedPackHash && originalPackHash !== expectedPackHash);
  return { ok: true, scenario, packHashMismatch, originalPackHash };
}

// ── Phase D4: Pure URL Deep-Link Query Param Parsing & Hydration ─────────────

export interface CombatDeepLinkParams {
  readonly charId?: string;
  readonly enemyId?: string;
  readonly reactorSpec?: string;
  readonly worldLevel?: number;
  readonly tab?: 'build' | 'timeline' | 'ranking' | 'warehouse';
  readonly anchor?: string;
}

const VALID_TABS = new Set(['build', 'timeline', 'ranking', 'warehouse']);
const REACTOR_CATALYST_PREFIX = 21501000;
const WORLD_LEVEL_CAPS: Readonly<Record<number, number>> = {
  1: 1,
  2: 3,
  3: 7,
  4: 14,
};

/**
 * Parses inbound Wiki deep-link query params (`?char=`, `?enemy=`, `?reactor=`, `?wl=`, `?tab=`, `#macros`).
 * Returns `null` when no deep-link params are present (or when `#s=` share hash takes precedence).
 */
export function parseCombatDeepLinkUrl(
  search: string,
  hash: string = '',
): CombatDeepLinkParams | null {
  if (hash.includes('s=')) return null;
  const cleanSearch = search.startsWith('?') ? search.slice(1) : search;
  const cleanHash = hash.replace(/^#/, '').trim();
  if (!cleanSearch && !cleanHash) return null;

  const params = new URLSearchParams(cleanSearch);
  const charRaw = params.get('char')?.trim();
  const enemyRaw = params.get('enemy')?.trim();
  const reactorRaw = params.get('reactor')?.trim();
  const wlRaw = params.get('wl')?.trim();
  const tabRaw = params.get('tab')?.trim();

  const charId = charRaw && /^\d{3,8}$/.test(charRaw) ? charRaw : undefined;
  const enemyId = enemyRaw && /^[a-zA-Z0-9_-]{2,32}$/.test(enemyRaw) ? enemyRaw : undefined;
  const reactorSpec = reactorRaw && /^[\d,:;]{1,256}$/.test(reactorRaw) ? reactorRaw : undefined;
  const wlNum = wlRaw ? Number(wlRaw) : NaN;
  const worldLevel = Number.isInteger(wlNum) && wlNum >= 1 && wlNum <= 7 ? wlNum : undefined;
  const tab = tabRaw && VALID_TABS.has(tabRaw)
    ? (tabRaw as CombatDeepLinkParams['tab'])
    : undefined;
  const anchor = cleanHash && /^[a-zA-Z0-9_-]{1,32}$/.test(cleanHash) ? cleanHash : undefined;

  if (!charId && !enemyId && !reactorSpec && !tab && !anchor) return null;
  return {
    ...(charId ? { charId } : {}),
    ...(enemyId ? { enemyId } : {}),
    ...(reactorSpec ? { reactorSpec } : {}),
    ...(worldLevel !== undefined ? { worldLevel } : {}),
    ...(tab ? { tab } : {}),
    ...(anchor ? { anchor } : {}),
  };
}

/**
 * Hydrates a base CombatScenario with parsed Wiki deep-link parameters (`?char=`, `?enemy=`, `?reactor=`).
 */
export function applyDeepLinkToScenario(
  baseScenario: CombatScenario,
  params: CombatDeepLinkParams,
  validCharIds: ReadonlySet<string>,
  validEnemyIds: ReadonlySet<string>,
): CombatScenario {
  let next: CombatScenario = baseScenario;

  if (params.reactorSpec) {
    const equippedByCharacter: Record<string, number[]> = {};
    const rosterIds: string[] = [];
    for (const seg of params.reactorSpec.split(';')) {
      const [cidRaw, codesRaw] = seg.split(':');
      const cid = (cidRaw ?? '').trim();
      if (!cid || !validCharIds.has(cid) || rosterIds.includes(cid)) continue;
      if (rosterIds.length >= 4) break;
      rosterIds.push(cid);
      if (codesRaw) {
        const ids = codesRaw
          .split(',')
          .map((c) => Number(c.trim()))
          .filter((n) => Number.isInteger(n) && n > 0 && n < 1000)
          .map((n) => REACTOR_CATALYST_PREFIX + n)
          .slice(0, 3);
        if (ids.length > 0) equippedByCharacter[cid] = ids;
      }
    }
    if (rosterIds.length > 0) {
      const maxTeamPower = WORLD_LEVEL_CAPS[Math.min(4, params.worldLevel ?? 4)] ?? 14;
      next = {
        ...next,
        roster: rosterIds.map((cid) => ({
          characterId: cid,
          level: 80,
          constellation: 0,
          skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
        })),
        reactor: {
          enabled: true,
          equippedByCharacter,
          maxTeamPower,
        },
        switchCommands: undefined,
        commands: [],
      };
    }
  } else if (params.charId && validCharIds.has(params.charId)) {
    const existingIdx = next.roster.findIndex((r) => r.characterId === params.charId);
    if (existingIdx !== 0) {
      const targetMember: RosterLoadout =
        existingIdx > 0
          ? next.roster[existingIdx]!
          : {
              characterId: params.charId,
              level: 80,
              constellation: 0,
              skillLevels: { basic: 1, skill: 1, ult: 1, chain: 1 },
            };
      const others = next.roster.filter((r) => r.characterId !== params.charId).slice(0, 3);
      next = {
        ...next,
        roster: [targetMember, ...others],
        switchCommands: undefined,
        commands: [],
      };
    }
  }

  if (params.enemyId && validEnemyIds.has(params.enemyId)) {
    next = {
      ...next,
      enemy: {
        ...next.enemy,
        enemyId: params.enemyId,
        scenarioKey: 'default',
        statMode: undefined,
        elementResOverride: undefined,
      },
      enemyScript: undefined,
      environment: next.environment
        ? { ...next.environment, stagePresetId: undefined }
        : undefined,
    };
  }

  return next;
}
