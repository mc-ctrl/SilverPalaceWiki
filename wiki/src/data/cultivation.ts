/**
 * 角色与动机养成纯计算引擎（零框架依赖，兼容 Node 24 原生 TS 单元测试与客户端复用）：
 * 1. decomposeExpOptimal：基于面额最大公约数缩容的动态规划最优经验书换算（最小溢出 -> 最少件数 -> 大面额优先）
 * 2. computeMotiveDelta：动机「当前（等级, 升格）→ 目标（等级, 升格）」养成差额汇总
 * 3. computeCharacterDelta：角色「当前（等级, 突破）→ 目标（等级, 突破）+ 天赋勾选」养成差额汇总
 */

export interface ExpMaterialItem {
  ID: number;
  Exp: number;
}

export interface ExpDecompositionPart {
  item: ExpMaterialItem;
  count: number;
}

export interface ExpDecompositionResult {
  parts: ExpDecompositionPart[];
  totalExpProvided: number;
  overflow: number;
  itemCount: number;
}

export interface LevelUpCostEntry {
  Level: number;
  MaxExp: number;
  Money: number;
}

export interface CostItemEntry {
  id: number;
  count: number;
}

export interface BreakStepCost {
  fromBreak: number;
  toBreak: number;
  atLevel: number;
  needWorldLevel: number | null;
  items: CostItemEntry[];
  money: number;
}

export interface TalentSkillNodeInput {
  node_id: number;
  node_kind: 'skill';
  init_level: number;
  max_level: number;
  levels: Array<{
    level: number;
    costs: { items: CostItemEntry[]; money: number | null };
  }>;
}

export interface TalentAttrNodeInput {
  node_id: number;
  node_kind: 'attribute';
  costs: { items: CostItemEntry[]; money: number | null };
}

export type TalentNodeInput = TalentSkillNodeInput | TalentAttrNodeInput;

export interface MergedMaterialRow {
  id: number;
  count: number;
  bySource: {
    breakthrough: number;
    talent: number;
  };
}

export interface CultivationDeltaResult {
  valid: boolean;
  expNeeded: number;
  levelMoney: number;
  breakMoney: number;
  talentMoney: number;
  totalMoney: number;
  expConversion: ExpDecompositionResult;
  materials: MergedMaterialRow[];
  breakStepsIncluded: BreakStepCost[];
}

export function scaleMotiveSubAttribute(baseValue: number, scale: number): number {
  return (baseValue * scale) / 10000;
}

export function formatStatValue(
  value: number,
  format: 'flat' | 'percent',
  numLocaleTag: string,
  mode: 'panel' | 'exact' = 'panel',
): string {
  if (format === 'percent') {
    return new Intl.NumberFormat(numLocaleTag, {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: mode === 'exact' ? 4 : 2,
    }).format(value / 10000);
  }
  if (mode === 'panel') {
    return new Intl.NumberFormat(numLocaleTag, {
      maximumFractionDigits: 0,
    }).format(Math.floor(value + 1e-9));
  }
  const rounded = Math.round(value * 10000) / 10000;
  return new Intl.NumberFormat(numLocaleTag, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(rounded);
}

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/**
 * 动态规划最优经验材料换算（B2）：
 * - 第一目标：最小化溢出经验（totalProvided - targetExp）
 * - 第二目标：最少材料总件数
 * - 第三目标：优先高面额材料
 * 假定各面额材料库存充足，仅作为整段换算示例。
 */
export function decomposeExpOptimal(
  targetExp: number,
  materials: ExpMaterialItem[],
): ExpDecompositionResult {
  const validMats = [...materials]
    .filter((m) => Number.isFinite(m.Exp) && m.Exp > 0)
    .sort((a, b) => b.Exp - a.Exp);

  if (targetExp <= 0 || validMats.length === 0) {
    return { parts: [], totalExpProvided: 0, overflow: 0, itemCount: 0 };
  }

  let unit = validMats[0].Exp;
  for (let i = 1; i < validMats.length; i++) {
    unit = gcd(unit, validMats[i].Exp);
  }

  const maxMatExp = validMats[0].Exp;
  const scaled = validMats.map((m) => Math.trunc(m.Exp / unit));
  const scaledMax = scaled[0];

  // 对超大目标经验先剥离安全的纯最大面额前缀，保留至少 3 * scaledMax 的尾差交给精确 DP
  const targetUnits = Math.ceil(targetExp / unit);
  const safeTail = scaledMax * 3;
  let prefixMaxCount = 0;
  let remUnits = targetUnits;
  if (remUnits > safeTail) {
    prefixMaxCount = Math.floor((remUnits - safeTail) / scaledMax);
    remUnits -= prefixMaxCount * scaledMax;
  }

  const limit = remUnits + scaledMax;
  const INF = 1e9;
  const dpCount = new Int32Array(limit + 1).fill(INF);
  const dpChoice = new Int16Array(limit + 1).fill(-1);
  dpCount[0] = 0;

  // 按面额降序松弛，相同件数时优先保留先遍历的大面额
  for (let i = 0; i < scaled.length; i++) {
    const w = scaled[i];
    for (let u = w; u <= limit; u++) {
      const prev = dpCount[u - w];
      if (prev + 1 < dpCount[u]) {
        dpCount[u] = prev + 1;
        dpChoice[u] = i;
      }
    }
  }

  // 从 remUnits 起找第一个可达状态：由于单位为 unit，第一个可达 u 即保证最小溢出
  let bestU = -1;
  let bestOverflow = Infinity;
  let bestItems = INF;
  for (let u = remUnits; u <= limit; u++) {
    if (dpCount[u] >= INF) continue;
    const provided = (prefixMaxCount * scaledMax + u) * unit;
    if (provided < targetExp) continue;
    const overflow = provided - targetExp;
    const items = prefixMaxCount + dpCount[u];
    if (overflow < bestOverflow || (overflow === bestOverflow && items < bestItems)) {
      bestOverflow = overflow;
      bestItems = items;
      bestU = u;
      if (overflow < unit) {
        // 已达到 unit 粒度理论下界，后续 u 只会增大溢出
        break;
      }
    }
  }

  if (bestU < 0) {
    // 理论兜底：单用最大面额向上取整
    const c = Math.ceil(targetExp / maxMatExp);
    const provided = c * maxMatExp;
    return {
      parts: [{ item: validMats[0], count: c }],
      totalExpProvided: provided,
      overflow: provided - targetExp,
      itemCount: c,
    };
  }

  const counts = new Int32Array(validMats.length);
  counts[0] = prefixMaxCount;
  let cur = bestU;
  while (cur > 0) {
    const idx = dpChoice[cur];
    if (idx < 0) break;
    counts[idx] += 1;
    cur -= scaled[idx];
  }

  const parts: ExpDecompositionPart[] = [];
  let totalProvided = 0;
  let totalItems = 0;
  for (let i = 0; i < validMats.length; i++) {
    if (counts[i] > 0) {
      parts.push({ item: validMats[i], count: counts[i] });
      totalProvided += counts[i] * validMats[i].Exp;
      totalItems += counts[i];
    }
  }

  return {
    parts,
    totalExpProvided: totalProvided,
    overflow: totalProvided - targetExp,
    itemCount: totalItems,
  };
}

function sumLevelRange(
  levelUpCosts: LevelUpCostEntry[],
  fromLevel: number,
  toLevel: number,
): { exp: number; money: number } {
  if (toLevel <= fromLevel) return { exp: 0, money: 0 };
  const byLv = new Map(levelUpCosts.map((r) => [r.Level, r]));
  let exp = 0;
  let money = 0;
  for (let lv = fromLevel; lv < toLevel; lv++) {
    const row = byLv.get(lv);
    if (!row) continue;
    exp += row.MaxExp;
    money += row.Money;
  }
  return { exp, money };
}

export function computeMotiveDelta(params: {
  fromLevel: number;
  fromBreak: number;
  toLevel: number;
  toBreak: number;
  levelUpCosts: LevelUpCostEntry[];
  breakSteps: BreakStepCost[];
  expMaterials: ExpMaterialItem[];
}): CultivationDeltaResult {
  const { fromLevel, fromBreak, toLevel, toBreak, levelUpCosts, breakSteps, expMaterials } = params;
  const invalid = toLevel < fromLevel || toBreak < fromBreak;
  if (invalid) {
    return {
      valid: false,
      expNeeded: 0,
      levelMoney: 0,
      breakMoney: 0,
      talentMoney: 0,
      totalMoney: 0,
      expConversion: decomposeExpOptimal(0, expMaterials),
      materials: [],
      breakStepsIncluded: [],
    };
  }

  const { exp: expNeeded, money: levelMoney } = sumLevelRange(levelUpCosts, fromLevel, toLevel);
  const includedSteps = breakSteps.filter(
    (step) => step.fromBreak >= fromBreak && step.toBreak <= toBreak,
  );

  let breakMoney = 0;
  const matMap = new Map<number, MergedMaterialRow>();
  for (const step of includedSteps) {
    breakMoney += step.money;
    for (const it of step.items) {
      const existing = matMap.get(it.id) ?? {
        id: it.id,
        count: 0,
        bySource: { breakthrough: 0, talent: 0 },
      };
      existing.count += it.count;
      existing.bySource.breakthrough += it.count;
      matMap.set(it.id, existing);
    }
  }

  return {
    valid: true,
    expNeeded,
    levelMoney,
    breakMoney,
    talentMoney: 0,
    totalMoney: levelMoney + breakMoney,
    expConversion: decomposeExpOptimal(expNeeded, expMaterials),
    materials: [...matMap.values()].sort((a, b) => a.id - b.id),
    breakStepsIncluded: includedSteps,
  };
}

export interface CharacterTalentPlanSelection {
  /** key: node_id -> [fromLevel, toLevel]（技能节点） */
  skillRanges?: Record<number, { from: number; to: number }>;
  /** 选中的属性节点 node_id 列表 */
  checkedAttrNodeIds?: number[];
}

export function computeCharacterDelta(params: {
  fromLevel: number;
  fromBreak: number;
  toLevel: number;
  toBreak: number;
  levelUpCosts: LevelUpCostEntry[];
  breakSteps: BreakStepCost[];
  expMaterials: ExpMaterialItem[];
  talentNodes: TalentNodeInput[];
  talentSelection?: CharacterTalentPlanSelection;
}): CultivationDeltaResult {
  const base = computeMotiveDelta({
    fromLevel: params.fromLevel,
    fromBreak: params.fromBreak,
    toLevel: params.toLevel,
    toBreak: params.toBreak,
    levelUpCosts: params.levelUpCosts,
    breakSteps: params.breakSteps,
    expMaterials: params.expMaterials,
  });
  if (!base.valid) return base;

  const matMap = new Map<number, MergedMaterialRow>(
    base.materials.map((m) => [
      m.id,
      { id: m.id, count: m.count, bySource: { ...m.bySource } },
    ]),
  );

  let talentMoney = 0;
  const sel = params.talentSelection;
  const checkedAttrs = new Set(sel?.checkedAttrNodeIds ?? []);

  for (const node of params.talentNodes) {
    if (node.node_kind === 'attribute') {
      if (!checkedAttrs.has(node.node_id)) continue;
      talentMoney += node.costs.money ?? 0;
      for (const it of node.costs.items) {
        const existing = matMap.get(it.id) ?? {
          id: it.id,
          count: 0,
          bySource: { breakthrough: 0, talent: 0 },
        };
        existing.count += it.count;
        existing.bySource.talent += it.count;
        matMap.set(it.id, existing);
      }
    } else {
      const range = sel?.skillRanges?.[node.node_id];
      if (!range || range.to <= range.from) continue;
      for (const lvRow of node.levels) {
        // node.levels[].level 为升级次数（1..9 / 被动 1），升完后的技能等级为 init_level + level
        const resultingLevel = node.init_level + lvRow.level;
        if (resultingLevel > range.from && resultingLevel <= range.to) {
          talentMoney += lvRow.costs.money ?? 0;
          for (const it of lvRow.costs.items) {
            const existing = matMap.get(it.id) ?? {
              id: it.id,
              count: 0,
              bySource: { breakthrough: 0, talent: 0 },
            };
            existing.count += it.count;
            existing.bySource.talent += it.count;
            matMap.set(it.id, existing);
          }
        }
      }
    }
  }

  return {
    ...base,
    talentMoney,
    totalMoney: base.levelMoney + base.breakMoney + talentMoney,
    materials: [...matMap.values()].sort((a, b) => a.id - b.id),
  };
}
