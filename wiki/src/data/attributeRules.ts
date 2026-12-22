import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';
import { formatStatValue } from './cultivation';

export type AttributeFormat = 'flat' | 'percent';

export interface AttributeRuleEntry {
  enum_id: number;
  base_key: string;
  alias_kind: 'base' | 'add' | 'multi';
  allow_permyriad: boolean;
  format: AttributeFormat;
  precision: number;
  names: LocalizedText;
  icon: string | null;
  name_source: 'outside_display' | 'curated_official' | 'missing';
  used_in: string[];
}

export interface AttributeRulesData {
  _meta: { schema_version: string; generated_at: string };
  stats: {
    rule_count: number;
    flat_count: number;
    percent_count: number;
    curated_name_count?: number;
  };
  strict?: boolean;
  default_format?: AttributeFormat;
  rules: Record<string, AttributeRuleEntry>;
}

export const attributeRulesData = loadWikiJson<AttributeRulesData>('attribute_parse_rules.json');

if (!attributeRulesData?.rules || Object.keys(attributeRulesData.rules).length === 0) {
  throw new Error('[attributeRules] attribute_parse_rules.json is missing rules');
}

const NUM_LOCALES: Record<Locale, string> = {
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

export function numLocale(lang: Locale): string {
  return NUM_LOCALES[lang] ?? 'en-US';
}

export function attributeRuleOf(type: string): AttributeRuleEntry | undefined {
  return attributeRulesData.rules[type];
}

export function attributeFormat(type: string): AttributeFormat {
  const rule = attributeRulesData.rules[type];
  if (rule) return rule.format;
  if (attributeRulesData.default_format) return attributeRulesData.default_format;
  throw new Error(`[attributeRules] Unregistered attribute type: "${type}"`);
}

export function attributeNameOf(type: string, lang: Locale): string {
  const rule = attributeRulesData.rules[type];
  const resolved = rule ? textOf(rule.names, lang) : '';
  if (resolved) return resolved;
  throw new Error(`[attributeRules] Missing localized display name for attribute "${type}" (${lang})`);
}

/**
 * 平值直接展示数字；百分比属性源数据为万分比，转为 .2f% 展示（如 1200 -> 12.00%）。
 * extraDecimals：在默认小数位之上追加的小数位数（行装精确值展示 +1/+2 位用）。
 */
export function formatAttributeValue(
  type: string,
  value: number,
  lang: Locale,
  extraDecimals = 0,
): string {
  if (attributeFormat(type) === 'flat') {
    const opts: Intl.NumberFormatOptions =
      extraDecimals > 0
        ? { minimumFractionDigits: extraDecimals, maximumFractionDigits: extraDecimals }
        : {};
    return new Intl.NumberFormat(numLocale(lang), opts).format(value);
  }
  return new Intl.NumberFormat(numLocale(lang), {
    style: 'percent',
    minimumFractionDigits: 2 + extraDecimals,
    maximumFractionDigits: 2 + extraDecimals,
  }).format(value / 10000);
}

/**
 * 格式化百分比属性（去尾零变体，例如 800 -> 8%、1250 -> 12.5%、1234 -> 12.34%），
 * 适用于本性直接加成等与正文百分比对照的场景。
 */
export function formatAttributeValueCompact(
  type: string,
  value: number,
  lang: Locale,
): string {
  if (attributeFormat(type) === 'flat') {
    return new Intl.NumberFormat(numLocale(lang)).format(value);
  }
  return new Intl.NumberFormat(numLocale(lang), {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value / 10000);
}

/**
 * 格式化主属性数值：
 * - mode = 'panel'：按游戏实机面板口径向下取整（flat -> floor 整数，percent -> 两位小数百分比）
 * - mode = 'exact'：按战斗计算精确原值展示（flat -> 最多 4 位非尾零小数，percent -> 最多 4 位百分比）
 */
export function formatStatNumber(
  value: number,
  format: AttributeFormat,
  lang: Locale,
  mode: 'panel' | 'exact' = 'panel',
): string {
  return formatStatValue(value, format, numLocale(lang), mode);
}
