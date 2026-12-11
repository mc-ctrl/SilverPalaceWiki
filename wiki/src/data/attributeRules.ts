import type { Locale } from './i18n';
import { loadWikiJson } from './shared';

export interface AttributeRulesData {
  _meta: { schema_version: string; generated_at: string };
  stats: { rule_count: number; flat_count: number; percent_count: number };
  default_format: 'flat' | 'percent';
  rules: Record<string, { format: 'flat' | 'percent' }>;
}

export const attributeRulesData = loadWikiJson<AttributeRulesData>('attribute_parse_rules.json');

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

export function attributeFormat(type: string): 'flat' | 'percent' {
  return attributeRulesData.rules[type]?.format ?? attributeRulesData.default_format;
}

/** 平值直接展示数字；百分比属性源数据为万分比，转为 .2f% 展示（如 1200 -> 12.00%）。
 *  extraDecimals：在默认小数位之上追加的小数位数（行装精确值展示 +2 位用）。 */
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
