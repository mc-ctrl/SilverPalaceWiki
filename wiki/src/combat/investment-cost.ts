/**
 * Silver Palace Combat Simulator — Squad Investment Cost (Gold) & Community Shorthand (Phase D1)
 *
 * Pure zero-DOM erasable TS module:
 * - Calculates exact squad investment cost: Total Gold / Limited Gold / Standard Gold
 *   based on character rarity, constellation, banner pool classification (protagonists 1001/1002
 *   and 4★ units = 0 gold; 5★ units = 1 + constellation), and 5★ motive refinement copies.
 * - Generates concise, community-ready rotation shorthand text for pasting into forums/guides.
 */

import type { CombatScenario, LoadedCombatPack } from './contracts.ts';
import type { SimMetrics, SimRunResult } from './runtime.ts';

export type InvestmentPoolKind = 'free' | 'standard' | 'limited';

/** Story protagonists (0 gold cost regardless of rarity/constellation). */
export const FREE_PROTAGONIST_CHAR_IDS: ReadonlySet<string> = new Set(['1001', '1002']);

/** Standard-pool 5★ characters (permanent banner). Other 5★ units count as limited. */
export const STANDARD_FIVE_STAR_CHAR_IDS: ReadonlySet<string> = new Set([
  '1502', // Gratia
  '1503', // RexHero
  '1504', // Rosy
  '1505', // Cynthia II
  '1507', // Morgane
]);

/** Standard-pool 5★ motives (the permanent `1205X001` series). Other 5★ motives count as limited. */
export const STANDARD_FIVE_STAR_MOTIVE_IDS: ReadonlySet<number> = new Set([
  12051001,
  12052001,
  12053001,
  12054001,
  12055001,
  12056001,
]);

export interface MemberInvestmentBreakdown {
  readonly characterId: string;
  readonly charRarity: number;
  readonly charPool: InvestmentPoolKind;
  readonly charGold: number;
  readonly motiveId: number | null;
  readonly motiveRarity: number;
  readonly motivePool: InvestmentPoolKind;
  readonly motiveGold: number;
  readonly totalGold: number;
  readonly limitedGold: number;
  readonly standardGold: number;
}

export interface SquadInvestmentCost {
  readonly totalGold: number;
  readonly limitedGold: number;
  readonly standardGold: number;
  readonly characterGold: number;
  readonly motiveGold: number;
  readonly members: readonly MemberInvestmentBreakdown[];
}

export interface InvestmentLookupSource {
  readonly getCharRarity: (characterId: string) => number;
  readonly getMotiveRarity: (motiveId: number) => number;
}

export function investmentLookupFromPack(pack: LoadedCombatPack): InvestmentLookupSource {
  return {
    getCharRarity: (cid) => pack.chars[cid]?.rarity ?? 4,
    getMotiveRarity: (mid) => pack.core.motives[String(mid)]?.rarity ?? 4,
  };
}

/**
 * Computes deterministic Total / Limited / Standard Gold investment cost for any CombatScenario.
 */
export function computeSquadInvestmentCost(
  scenario: CombatScenario,
  lookup: InvestmentLookupSource,
): SquadInvestmentCost {
  let totalGold = 0;
  let limitedGold = 0;
  let standardGold = 0;
  let characterGold = 0;
  let motiveGold = 0;
  const members: MemberInvestmentBreakdown[] = [];

  for (const m of scenario.roster) {
    const charRarity = lookup.getCharRarity(m.characterId);
    let charPool: InvestmentPoolKind = 'free';
    let charGold = 0;
    if (charRarity >= 5 && !FREE_PROTAGONIST_CHAR_IDS.has(m.characterId)) {
      charPool = STANDARD_FIVE_STAR_CHAR_IDS.has(m.characterId) ? 'standard' : 'limited';
      charGold = 1 + Math.max(0, Math.min(6, Math.trunc(m.constellation ?? 0)));
    }

    const motiveId = m.motive?.motiveId ?? null;
    const motiveRarity = motiveId !== null ? lookup.getMotiveRarity(motiveId) : 0;
    let motivePool: InvestmentPoolKind = 'free';
    let mGold = 0;
    if (motiveId !== null && motiveRarity >= 5) {
      motivePool = STANDARD_FIVE_STAR_MOTIVE_IDS.has(motiveId) ? 'standard' : 'limited';
      mGold = Math.max(1, Math.min(5, Math.trunc(m.motive?.refineLevel ?? 1)));
    }

    const memLimited =
      (charPool === 'limited' ? charGold : 0) + (motivePool === 'limited' ? mGold : 0);
    const memStandard =
      (charPool === 'standard' ? charGold : 0) + (motivePool === 'standard' ? mGold : 0);
    const memTotal = memLimited + memStandard;

    totalGold += memTotal;
    limitedGold += memLimited;
    standardGold += memStandard;
    characterGold += charGold;
    motiveGold += mGold;

    members.push({
      characterId: m.characterId,
      charRarity,
      charPool,
      charGold,
      motiveId,
      motiveRarity,
      motivePool,
      motiveGold: mGold,
      totalGold: memTotal,
      limitedGold: memLimited,
      standardGold: memStandard,
    });
  }

  return {
    totalGold,
    limitedGold,
    standardGold,
    characterGold,
    motiveGold,
    members,
  };
}

export function formatInvestmentCostLabel(
  cost: SquadInvestmentCost,
  locale: string = 'zh',
): string {
  if (locale === 'zh' || locale === 'zhtw') {
    return `${cost.totalGold}金（限定${cost.limitedGold}/常驻${cost.standardGold}）`;
  }
  return `${cost.totalGold} Gold (${cost.limitedGold} Ltd / ${cost.standardGold} Std)`;
}

export interface ShorthandNameResolver {
  readonly charName: (characterId: string) => string;
  readonly skillShortName: (characterId: string, skillId: string) => string;
  readonly stageOrEnemyName: (scenario: CombatScenario) => string;
}

/**
 * Formats a compact, community-ready rotation shorthand summary (forums / guides / chat).
 * Example:
 *   【白银之城排轴】雾宁/库拉蒂/劳伦/法索 | 假想实验满层 | 48.2s | DPS 19,147 | 4金（限定2/常驻2）
 *   [雾宁] 普攻1·普攻2·战技 → [库拉蒂] 战技·绝技 → ...
 */
export function formatCommunityShorthandText(
  scenario: CombatScenario,
  metrics: Pick<SimMetrics, 'dps' | 'totalPopupDamage' | 'finalCombatMs' | 'finalWorldMs'> | null,
  cost: SquadInvestmentCost,
  names: ShorthandNameResolver,
  opts?: {
    readonly locale?: string;
    readonly shareCode?: string | null;
    readonly mcRangeText?: string | null;
    readonly commandOutcomes?: SimRunResult['commandOutcomes'];
  },
): string {
  const loc = opts?.locale ?? 'zh';
  const isZh = loc === 'zh' || loc === 'zhtw';
  const squadStr = scenario.roster.map((r) => names.charName(r.characterId)).join('/');
  const stageStr = names.stageOrEnemyName(scenario);
  const durSec = ((metrics?.finalCombatMs || scenario.durationMs) / 1000).toFixed(1);
  const dpsStr = metrics ? Math.round(metrics.dps).toLocaleString() : '-';
  const costStr = formatInvestmentCostLabel(cost, loc);
  const oaTag = scenario.offensiveAssist
    ? isZh
      ? ' · 进攻辅助(-4%)'
      : ' · Assist(-4%)'
    : '';
  const modeTag =
    scenario.rotationMode && scenario.rotationMode !== 'single'
      ? ` · ${scenario.rotationMode}`
      : '';

  const header = isZh
    ? `【白银之城排轴】${squadStr} | ${stageStr} | ${durSec}s | DPS ${dpsStr} | ${costStr}${oaTag}${modeTag}`
    : `[Silver Palace Rotation] ${squadStr} | ${stageStr} | ${durSec}s | DPS ${dpsStr} | ${costStr}${oaTag}${modeTag}`;

  // Group consecutive accepted commands by actor into clean arrow segments
  const segments: string[] = [];
  let curCharId: string | null = null;
  let curSkills: string[] = [];
  const flush = () => {
    if (curCharId && curSkills.length > 0) {
      segments.push(`[${names.charName(curCharId)}] ${curSkills.join('·')}`);
    }
    curSkills = [];
  };

  for (const cmd of scenario.commands) {
    if (cmd.kind === 'move') continue;
    if (opts?.commandOutcomes) {
      const oc = opts.commandOutcomes[cmd.id];
      if (oc && oc.status !== 'accepted') continue;
    }
    if (cmd.characterId !== curCharId) {
      flush();
      curCharId = cmd.characterId;
    }
    curSkills.push(names.skillShortName(cmd.characterId, cmd.skillId));
  }
  flush();

  const lines: string[] = [header];
  if (segments.length > 0) {
    lines.push(segments.join(' → '));
  }
  if (opts?.mcRangeText) {
    lines.push(opts.mcRangeText);
  }
  if (opts?.shareCode) {
    lines.push(isZh ? `分享码：${opts.shareCode}` : `Share Code: ${opts.shareCode}`);
  }
  return lines.join('\n');
}
