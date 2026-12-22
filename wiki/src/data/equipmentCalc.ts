/**
 * 装备模块零依赖纯计算与契约引擎（兼容 Node 24 原生 TS、Astro SSR 与浏览器客户端脚本）：
 * 1. B1 数值展示口径：严格复刻 OutsideAttributeData.lua:329–335 的游戏面板截断公式
 *    （定值 floor 整数，百分比按万分比 floor 截断至 2 位小数）与高精度计算原值格式化；
 * 2. A2 分解返还计算：行装 B*(1+L)、启示 B*(1+L) + ceil(N*10*3000/10000) 同物品 ID 合并；
 * 3. C1 精炼/研读材料与盎司成本计算；
 * 4. B2 统一 URL 参数读写、校验与序列化（lv / r / refine / study，归零清理）；
 * 5. B4 属性 Type 身份筛选与同语种同名消歧（解决日语 HP / 攻撃力 / 防御力 合并碰撞）；
 * 6. C3 共用行装/启示列表摘要构造器（Astro 首屏与 build-static-data.mjs 唯一事实源）。
 */

export type EquipAttrFormat = 'flat' | 'percent';
export type EquipDisplayMode = 'panel' | 'exact';

export const EQUIP_NUM_LOCALES: Readonly<Record<string, string>> = {
  zh: 'zh-CN',
  en: 'en-US',
  ko: 'ko-KR',
  zhtw: 'zh-TW',
  ja: 'ja-JP',
  de: 'de-DE',
  es: 'es-ES',
  fr: 'fr-FR',
  id: 'id-ID',
  pt: 'pt-BR',
  ru: 'ru-RU',
  th: 'th-TH',
};

export function equipNumLocale(lang: string): string {
  return EQUIP_NUM_LOCALES[lang] ?? 'en-US';
}

/**
 * 格式化装备属性数值：
 * - mode = 'panel'（默认，严格对齐客户端 OutsideAttributeData.lua:329–335）：
 *   - flat：向下取整整数（如 325.50 -> 325，57.60 -> 57）
 *   - percent：万分比向下取整后除以 10000，截断至 2 位小数（如 345.6 -> 345 -> 3.45%，而非四舍五入 3.46%）
 * - mode = 'exact'（战斗实际计算原值，不预截断）：
 *   - flat：保留最多 4 位有效小数（如 325.5、57.6、1,764）
 *   - percent：保留 2–4 位有效小数（如 3.456%、14.00%）
 */
export function formatEquipAttrValue(
  rawValue: number,
  format: EquipAttrFormat,
  numLocaleTag: string,
  mode: EquipDisplayMode = 'panel',
): string {
  if (!Number.isFinite(rawValue)) return '—';
  if (format === 'percent') {
    if (mode === 'panel') {
      const truncatedPermyriad = Math.floor(rawValue + 1e-9);
      return new Intl.NumberFormat(numLocaleTag, {
        style: 'percent',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(truncatedPermyriad / 10000);
    }
    const cleanPermyriad = Math.round(rawValue * 100) / 100;
    return new Intl.NumberFormat(numLocaleTag, {
      style: 'percent',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4,
    }).format(cleanPermyriad / 10000);
  }

  if (mode === 'panel') {
    return new Intl.NumberFormat(numLocaleTag, {
      maximumFractionDigits: 0,
    }).format(Math.floor(rawValue + 1e-9));
  }
  const cleanFlat = Math.round(rawValue * 10000) / 10000;
  return new Intl.NumberFormat(numLocaleTag, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  }).format(cleanFlat);
}

/** 格式化附记单池条件概率（0..1 -> 本地化两位小数百分比） */
export function formatEquipProbability(probability: number, numLocaleTag: string): string {
  if (!Number.isFinite(probability)) return '—';
  return new Intl.NumberFormat(numLocaleTag, {
    style: 'percent',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(probability);
}

/** 格式化整数金额/数量（盎司、材料数等） */
export function formatEquipInteger(value: number, numLocaleTag: string): string {
  if (!Number.isFinite(value)) return '—';
  return new Intl.NumberFormat(numLocaleTag, { maximumFractionDigits: 0 }).format(Math.trunc(value));
}

/** 副属性按精炼/研读倍率缩放（万分比倍率，保留浮点精度留待格式化阶段按口径截断或展示） */
export function scaleEquipSubAttr(baseValue: number, scalePermyriad: number): number {
  return (baseValue * scalePermyriad) / 10000;
}

// ---------- A2 分解返还纯计算 ----------

export interface DecomposeBaseItem {
  itemId: number;
  count: number;
}

export interface SubDecomposeRow {
  itemId: number;
  base: number;
  growthBonus: number;
  total: number;
}

export interface MainDecomposeRow {
  itemId: number;
  base: number;
  growthBonus: number;
  addendaBonus: number;
  total: number;
}

export interface EnchantRecycleConfig {
  costItemId: number;
  costItemCount: number;
  recycleRate: number;
}

/**
 * 行装分解返还预览（对齐 s_CSM_PDD_EquipmentData.lua:1722–1765）：
 * 每项基础返还 B 乘 (1 + L)，拆分为基础 B 与精炼增量 B * L。
 */
export function computeSubDecompose(
  baseItems: readonly DecomposeBaseItem[],
  refineLevel: number,
): SubDecomposeRow[] {
  const lv = Math.max(0, Math.floor(refineLevel));
  return baseItems.map((item) => {
    const base = Math.max(0, Math.floor(item.count));
    const growthBonus = base * lv;
    return {
      itemId: item.itemId,
      base,
      growthBonus,
      total: base + growthBonus,
    };
  });
}

/**
 * 启示分解返还预览（对齐 s_CSM_PDD_EquipmentData.lua:1722–1765）：
 * 先按 B * (1 + L) 放大基础数量，再将历史累计附记消耗的 recycleRate / 10000（向上取整）
 * 按物品 ID 合并汇总。
 */
export function computeMainDecompose(
  baseItems: readonly DecomposeBaseItem[],
  studyLevel: number,
  addendaCount: number,
  cfg: EnchantRecycleConfig,
): MainDecomposeRow[] {
  const lv = Math.max(0, Math.floor(studyLevel));
  const n = Math.max(0, Math.floor(addendaCount));
  const addendaBonus =
    n > 0 && cfg.costItemCount > 0 && cfg.recycleRate > 0
      ? Math.ceil((n * cfg.costItemCount * cfg.recycleRate) / 10000)
      : 0;

  const rows: MainDecomposeRow[] = [];
  let merged = false;
  for (const item of baseItems) {
    const base = Math.max(0, Math.floor(item.count));
    const growthBonus = base * lv;
    const extra = !merged && item.itemId === cfg.costItemId ? addendaBonus : 0;
    if (item.itemId === cfg.costItemId) merged = true;
    rows.push({
      itemId: item.itemId,
      base,
      growthBonus,
      addendaBonus: extra,
      total: base + growthBonus + extra,
    });
  }
  if (!merged && addendaBonus > 0 && cfg.costItemId > 0) {
    rows.push({
      itemId: cfg.costItemId,
      base: 0,
      growthBonus: 0,
      addendaBonus,
      total: addendaBonus,
    });
  }
  return rows;
}

// ---------- C1 精炼/研读材料与盎司费用 ----------

export interface RefineUpgradeCost {
  unitsNeeded: number;
  totalMoney: number;
}

export function computeRefineUpgradeCost(
  targetLevel: number,
  costMoneyPerUnit: number,
): RefineUpgradeCost {
  const units = Math.max(0, Math.floor(targetLevel));
  return {
    unitsNeeded: units,
    totalMoney: units * Math.max(0, Math.floor(costMoneyPerUnit)),
  };
}

// ---------- B2 统一 URL 参数读写与序列化 ----------

export interface SubEquipQueryState {
  level: number;
  rarity: number;
  refine: number;
}

export interface MainEquipQueryState {
  rarity: number;
  study: number;
}

export function parseSubEquipState(
  search: string | URLSearchParams,
  defaults: SubEquipQueryState,
  valid: {
    levels: ReadonlySet<number>;
    rarities: ReadonlySet<number>;
    refines: ReadonlySet<number>;
    hasVariant: (lv: number, r: number) => boolean;
  },
): SubEquipQueryState {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  let level = defaults.level;
  let rarity = defaults.rarity;
  let refine = defaults.refine;

  const rawLv = params.get('lv');
  const rawR = params.get('r');
  const rawRefine = params.get('refine');

  if (rawLv !== null && rawLv !== '') {
    const n = Number(rawLv);
    if (Number.isInteger(n) && valid.levels.has(n)) level = n;
  }
  if (rawR !== null && rawR !== '') {
    const n = Number(rawR);
    if (Number.isInteger(n) && valid.rarities.has(n)) rarity = n;
  }
  if (rawRefine !== null && rawRefine !== '') {
    const n = Number(rawRefine);
    if (Number.isInteger(n) && valid.refines.has(n)) refine = n;
  }

  if (!valid.hasVariant(level, rarity)) {
    level = defaults.level;
    rarity = defaults.rarity;
  }
  return { level, rarity, refine };
}

export function serializeSubEquipQuery(
  currentSearch: string | URLSearchParams,
  state: SubEquipQueryState,
  defaults: SubEquipQueryState,
): URLSearchParams {
  const next = new URLSearchParams(
    typeof currentSearch === 'string' ? currentSearch : currentSearch.toString(),
  );
  if (state.level === defaults.level && state.rarity === defaults.rarity) {
    next.delete('lv');
    next.delete('r');
  } else {
    next.set('lv', String(state.level));
    next.set('r', String(state.rarity));
  }
  if (state.refine === defaults.refine || state.refine <= 0) {
    next.delete('refine');
  } else {
    next.set('refine', String(state.refine));
  }
  return next;
}

export function parseMainEquipState(
  search: string | URLSearchParams,
  defaults: MainEquipQueryState,
  valid: {
    rarities: ReadonlySet<number>;
    studies: ReadonlySet<number>;
    hasVariant: (r: number) => boolean;
  },
): MainEquipQueryState {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  let rarity = defaults.rarity;
  let study = defaults.study;

  const rawR = params.get('r');
  const rawStudy = params.get('study');

  if (rawR !== null && rawR !== '') {
    const n = Number(rawR);
    if (Number.isInteger(n) && valid.rarities.has(n)) rarity = n;
  }
  if (rawStudy !== null && rawStudy !== '') {
    const n = Number(rawStudy);
    if (Number.isInteger(n) && valid.studies.has(n)) study = n;
  }
  if (!valid.hasVariant(rarity)) {
    rarity = defaults.rarity;
  }
  return { rarity, study };
}

export function serializeMainEquipQuery(
  currentSearch: string | URLSearchParams,
  state: MainEquipQueryState,
  defaults: MainEquipQueryState,
): URLSearchParams {
  const next = new URLSearchParams(
    typeof currentSearch === 'string' ? currentSearch : currentSearch.toString(),
  );
  if (state.rarity === defaults.rarity) {
    next.delete('r');
  } else {
    next.set('r', String(state.rarity));
  }
  if (state.study === defaults.study || state.study <= 0) {
    next.delete('study');
  } else {
    next.set('study', String(state.study));
  }
  return next;
}

// ---------- B4 属性 Type 身份与同语种同名消歧 ----------

export interface AttrFilterOption {
  type: string;
  label: string;
}

export function buildDisambiguatedAttrOptions(
  attrTypes: readonly string[],
  getName: (type: string) => string,
  getFormat: (type: string) => EquipAttrFormat,
  flatSuffix: string,
  percentSuffix: string,
  localeTag: string,
): AttrFilterOption[] {
  const uniqueTypes = Array.from(new Set(attrTypes.filter(Boolean)));
  const nameCounts = new Map<string, number>();
  const baseNames = new Map<string, string>();

  for (const type of uniqueTypes) {
    const name = getName(type) || type;
    baseNames.set(type, name);
    nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);
  }

  return uniqueTypes
    .map((type) => {
      const base = baseNames.get(type) ?? type;
      const duplicated = (nameCounts.get(base) ?? 0) > 1;
      const fmt = getFormat(type);
      const label = duplicated
        ? `${base}${fmt === 'percent' ? percentSuffix : flatSuffix}`
        : base;
      return { type, label };
    })
    .sort((a, b) => a.label.localeCompare(b.label, localeTag) || a.type.localeCompare(b.type, 'en'));
}

// ---------- C3 共用行装/启示列表摘要构造器 ----------

export interface SummaryAttrLike {
  Type: string;
  Name?: Record<string, string | undefined> | null;
  BaseValue?: number;
  Value?: number;
  PreciseValue?: number;
}

export interface SubEquipSummaryInput {
  key: string;
  defaultId: number;
  defaultLevel: number;
  defaultRarity: number;
  name: string;
  slotName: string;
  slot: number;
  suitId: number;
  suitName: string;
  icon: string | null;
  canonicalMainAttrs: readonly SummaryAttrLike[];
  canonicalSubAttrs: readonly SummaryAttrLike[];
  variantIds: number[];
  variants: ReadonlyArray<{
    id: number;
    level: number;
    rarity: number;
    mainAttr?: SummaryAttrLike | null;
    subAttr?: SummaryAttrLike | null;
  }>;
}

export interface SubGroupSummaryData {
  key: string;
  defaultId: number;
  defaultLevel: number;
  defaultRarity: number;
  name: string;
  slotName: string;
  slot: number;
  suitId: number;
  suitName: string;
  icon: string | null;
  mainAttrType: string;
  mainAttrName: string;
  subAttrType: string;
  subAttrName: string;
  attrTypes: string[];
  attrNames: string[];
  variantIds: number[];
  mainByTier: Record<string, { id: number; val: string }>;
  subByRare: Record<string, string>;
}

export function buildSubGroupSummary(
  input: SubEquipSummaryInput,
  getAttrName: (attr: SummaryAttrLike) => string,
  getAttrFormat: (type: string) => EquipAttrFormat,
  numLocaleTag: string,
): SubGroupSummaryData {
  const mainAttr = input.canonicalMainAttrs[0];
  const subAttr = input.canonicalSubAttrs[0];
  const mainAttrType = mainAttr?.Type ?? '';
  const subAttrType = subAttr?.Type ?? '';
  const mainAttrName = mainAttr ? getAttrName(mainAttr) : '';
  const subAttrName = subAttr ? getAttrName(subAttr) : '';

  const attrTypeSet = new Set<string>();
  const attrNameSet = new Set<string>();
  for (const attr of [...input.canonicalMainAttrs, ...input.canonicalSubAttrs]) {
    if (attr.Type) attrTypeSet.add(attr.Type);
    const n = getAttrName(attr);
    if (n) attrNameSet.add(n);
  }

  const mainByTier: Record<string, { id: number; val: string }> = {};
  const subByRare: Record<string, string> = {};

  for (const variant of input.variants) {
    const ma = variant.mainAttr;
    const rawMain = ma ? (ma.PreciseValue ?? ma.Value ?? ma.BaseValue ?? 0) : null;
    mainByTier[`${variant.level}-${variant.rarity}`] = {
      id: variant.id,
      val:
        ma && rawMain != null
          ? formatEquipAttrValue(rawMain, getAttrFormat(ma.Type), numLocaleTag, 'panel')
          : '',
    };

    const rKey = String(variant.rarity);
    if (!(rKey in subByRare)) {
      const sa = variant.subAttr;
      const rawSub = sa ? (sa.PreciseValue ?? sa.Value ?? sa.BaseValue ?? 0) : null;
      if (sa && rawSub != null) {
        subByRare[rKey] = formatEquipAttrValue(
          rawSub,
          getAttrFormat(sa.Type),
          numLocaleTag,
          'panel',
        );
      }
    }
  }

  return {
    key: input.key,
    defaultId: input.defaultId,
    defaultLevel: input.defaultLevel,
    defaultRarity: input.defaultRarity,
    name: input.name,
    slotName: input.slotName,
    slot: input.slot,
    suitId: input.suitId,
    suitName: input.suitName,
    icon: input.icon,
    mainAttrType,
    mainAttrName,
    subAttrType,
    subAttrName,
    attrTypes: Array.from(attrTypeSet),
    attrNames: Array.from(attrNameSet),
    variantIds: input.variantIds,
    mainByTier,
    subByRare,
  };
}

export interface MainEquipSummaryInput {
  key: string;
  defaultId: number;
  defaultRarity: number;
  name: string;
  fullDesc: string;
  icon: string | null;
  canonicalMainAttr?: SummaryAttrLike | null;
  canonicalSubAttrs: readonly SummaryAttrLike[];
  variantIds: number[];
  variants: ReadonlyArray<{
    id: number;
    rarity: number;
    mainAttr?: SummaryAttrLike | null;
    subAttr?: SummaryAttrLike | null;
  }>;
}

export interface MainGroupSummaryData {
  key: string;
  defaultId: number;
  defaultRarity: number;
  name: string;
  descSnippet: string;
  descSearch: string;
  icon: string | null;
  mainAttrType: string;
  mainAttrName: string;
  subAttrType: string;
  subAttrName: string;
  attrTypes: string[];
  attrNames: string[];
  variantIds: number[];
  byRare: Record<string, { id: number; main: string; sub: string }>;
}

export function makeEquipDescSnippet(text: string): string {
  const firstLine = text.replace(/\r\n/g, '\n').split('\n')[0]?.trim() ?? '';
  return firstLine.length > 64 ? `${firstLine.slice(0, 64)}…` : firstLine;
}

export function buildMainGroupSummary(
  input: MainEquipSummaryInput,
  getAttrName: (attr: SummaryAttrLike) => string,
  getAttrFormat: (type: string) => EquipAttrFormat,
  numLocaleTag: string,
): MainGroupSummaryData {
  const mainAttr = input.canonicalMainAttr;
  const subAttr = input.canonicalSubAttrs[0];
  const mainAttrType = mainAttr?.Type ?? '';
  const subAttrType = subAttr?.Type ?? '';
  const mainAttrName = mainAttr ? getAttrName(mainAttr) : '';
  const subAttrName = subAttr ? getAttrName(subAttr) : '';

  const attrTypeSet = new Set<string>();
  const attrNameSet = new Set<string>();
  if (mainAttr?.Type) attrTypeSet.add(mainAttr.Type);
  if (mainAttrName) attrNameSet.add(mainAttrName);
  for (const attr of input.canonicalSubAttrs) {
    if (attr.Type) attrTypeSet.add(attr.Type);
    const n = getAttrName(attr);
    if (n) attrNameSet.add(n);
  }

  const byRare: Record<string, { id: number; main: string; sub: string }> = {};
  for (const variant of input.variants) {
    const ma = variant.mainAttr;
    const sa = variant.subAttr;
    byRare[String(variant.rarity)] = {
      id: variant.id,
      main:
        ma && (ma.Value ?? ma.BaseValue) != null
          ? formatEquipAttrValue(
              ma.Value ?? ma.BaseValue ?? 0,
              getAttrFormat(ma.Type),
              numLocaleTag,
              'panel',
            )
          : '',
      sub:
        sa && (sa.BaseValue ?? sa.Value) != null
          ? formatEquipAttrValue(
              sa.BaseValue ?? sa.Value ?? 0,
              getAttrFormat(sa.Type),
              numLocaleTag,
              'panel',
            )
          : '',
    };
  }

  return {
    key: input.key,
    defaultId: input.defaultId,
    defaultRarity: input.defaultRarity,
    name: input.name,
    descSnippet: makeEquipDescSnippet(input.fullDesc),
    descSearch: input.fullDesc.toLowerCase(),
    icon: input.icon,
    mainAttrType,
    mainAttrName,
    subAttrType,
    subAttrName,
    attrTypes: Array.from(attrTypeSet),
    attrNames: Array.from(attrNameSet),
    variantIds: input.variantIds,
    byRare,
  };
}
