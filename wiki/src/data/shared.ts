import { readFileSync } from 'node:fs';
import { resolveInlineText } from './richText';
import type { Locale } from './i18n';

export type LocalizedText = Record<Locale, string>;

const jsonCache = new Map<string, unknown>();

/**
 * 单例缓存读取 WikiOutput/*.json，避免同一 JSON（如 characters.json）
 * 被多个数据模块重复 readFileSync + JSON.parse。
 */
export function loadWikiJson<T>(filename: string): T {
  if (!jsonCache.has(filename)) {
    const url = new URL(`../../../WikiOutput/${filename}`, import.meta.url);
    jsonCache.set(filename, JSON.parse(readFileSync(url, 'utf-8')));
  }
  return jsonCache.get(filename) as T;
}

/** 读取指定语言本地化文本，缺失或空白时回退英文再回退简体中文。 */
export function textOf(
  text: Partial<LocalizedText> | null | undefined,
  lang: Locale,
): string {
  if (!text) return '';
  return resolveInlineText(text[lang]?.trim() || text.zh?.trim() || text.en?.trim() || '');
}

/** 读取指定语言原始本地化文本（保留 <Gender>/<PlayerName> 供双视角对话渲染器解析）。 */
export function rawTextOf(
  text: Partial<LocalizedText> | null | undefined,
  lang: Locale,
): string {
  if (!text) return '';
  return text[lang]?.trim() || text.zh?.trim() || text.en?.trim() || '';
}

/** 将 UE 游戏内图标资产路径规范化为 /icons/...png 相对路径（已规范则幂等直通）。 */
export function normalizeUeIcon(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith('/icons/')) return path;
  let normalized = path.replace('/Game/', '');
  if (normalized.startsWith('UI/Common/Atlas/Icon/')) {
    normalized = normalized.slice('UI/Common/Atlas/Icon/'.length);
  }
  normalized = normalized.split('.')[0] + '.png';
  return '/icons/' + normalized;
}
