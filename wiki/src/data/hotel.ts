import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';

export { textOf };

export interface RoomType {
  key: string;
  text_id: number;
  names: LocalizedText;
}

export interface TalentNode {
  id: number;
  tree_id: number;
  node_consume: number;
  node_effects: number[];
  names: LocalizedText;
  tier_id: number;
  sort_id: number;
  descriptions: LocalizedText;
  desc_values: string[];
  icon_type: number;
  icon: string | null;
  pre_ids: number[];
  pre_type: number;
  gem_ids: number[];
  bless_ids: number[];
  relic_ids?: number[];
  position: number[];
}

export interface GemLevelParam {
  index: number;
  format: number;
  format_desc: string;
  value: number;
  value_formatted: string;
}

export interface GemTag {
  tag_id: number;
  names: LocalizedText;
}

export interface GemSource {
  gem_id: number;
  name_zh: string;
}

export interface Gem {
  id: number;
  sort_id: number;
  mode_type: number;
  gem_type: number;
  gem_type_info: { name: string; name_en: string; color: string; icon: string };
  level_default: number;
  level_max: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  level_params: Record<string, GemLevelParam[]>;
  icon: string | null;
  tags: GemTag[];
  source_gems: GemSource[];
  mode_type_desc: string;
  mode_type_desc_en: string;
  cost: number[];
  affix_ids: number[];
  pool_groups: number[];
}

export interface Blessing {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  brief_descriptions?: LocalizedText | null;
  desc_values: string[];
  quality: string;
  quality_short: string;
  bless_mode?: number;
  team_limit_type?: number | null;
  team_limit_param?: number[];
  category: string;
  category_index: number;
  tier: string;
  tier_index: number;
  icon: string | null;
  sub_icon: string | null;
}

export interface Relic {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  desc_values: string[];
  quality: number;
  quality_name: string;
  quality_short: string;
  icon: string | null;
}

export interface HotelData {
  display_name: LocalizedText;
  stats: Record<string, number | Record<string, number>>;
  room_types: RoomType[];
  talent_nodes: TalentNode[];
}

export const hotelData = loadWikiJson<HotelData>('hotel.json');

export const roomTypes = [...hotelData.room_types].sort((a, b) =>
  a.key.localeCompare(b.key),
);
export const talentNodes = [...hotelData.talent_nodes].sort((a, b) => a.id - b.id);

export const gemData = loadWikiJson<{
  display_name: LocalizedText;
  mode_groups: Array<{ mode_type: number; items: Gem[] }>;
}>('wpgem.json');

export const gems: Gem[] = [...gemData.mode_groups.flatMap((group) => group.items)].sort(
  (a, b) => a.id - b.id,
);
const gemById = new Map(gems.map((entry) => [entry.id, entry]));

export const blessingData = loadWikiJson<{
  display_name: LocalizedText;
  categories: Array<{ category_index: number; items: Blessing[] }>;
}>('wantedposterbless.json');

export const blessings: Blessing[] = [
  ...blessingData.categories.flatMap((category) => category.items),
].sort((a, b) => a.id - b.id);

export const relicData = loadWikiJson<{
  display_name: LocalizedText;
  all_relics: Relic[];
}>('wantedposterrelic.json');

export const relics: Relic[] = [...relicData.all_relics].sort((a, b) => a.id - b.id);

export function fillParams(text: string, values: string[]): string {
  let result = text;
  values.forEach((value, index) => {
    result = result.replace(new RegExp(`\\{${index}\\}`, 'g'), value);
  });
  return result;
}

export function gemName(gem: Gem, lang: Locale): string {
  return textOf(gem.names, lang) || `Gem ${gem.id}`;
}

export function gemTypeName(gem: Gem, lang: Locale): string {
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  return isZhLike
    ? gem.gem_type_info?.name || ''
    : gem.gem_type_info?.name_en || gem.gem_type_info?.name || '';
}

export function gemDescriptionAtLevel(
  gem: Gem,
  level: number,
  lang: Locale,
): string {
  const base = textOf(gem.descriptions, lang);
  const params = gem.level_params?.[String(level)] ?? [];
  let result = base;
  for (const param of params) {
    result = result.replace(new RegExp(`\\{${param.index - 1}\\}`, 'g'), param.value_formatted);
  }
  return result;
}

export function gemLevels(gem: Gem): number[] {
  const levels: number[] = [];
  for (let level = gem.level_default; level <= gem.level_max; level += 1) levels.push(level);
  return levels;
}

export function gemTags(gem: Gem, lang: Locale): string[] {
  return (gem.tags ?? [])
    .map((tag) => textOf(tag.names, lang))
    .filter(Boolean);
}

export function gemModeName(gem: Gem, lang: Locale): string {
  const isZhLike = lang === 'zh' || lang === 'zhtw';
  return isZhLike
    ? gem.mode_type_desc || ''
    : gem.mode_type_desc_en || gem.mode_type_desc || '';
}

export function sourceGemsOf(gem: Gem): Gem[] {
  const sources = gem.source_gems ?? [];
  return sources
    .map((source) => gemById.get(source.gem_id))
    .filter((entry): entry is Gem => Boolean(entry));
}

export function gemTypeOptions(): Array<{ key: number; name: string; nameEn: string; count: number }> {
  const map = new Map<number, { key: number; name: string; nameEn: string; count: number }>();
  for (const gem of gems) {
    const info = gem.gem_type_info;
    let entry = map.get(gem.gem_type);
    if (!entry) {
      entry = { key: gem.gem_type, name: info?.name || String(gem.gem_type), nameEn: info?.name_en || '', count: 0 };
      map.set(gem.gem_type, entry);
    }
    entry.count += 1;
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function gemModeOptions(): Array<{ key: number; name: string; nameEn: string; count: number }> {
  const map = new Map<number, { key: number; name: string; nameEn: string; count: number }>();
  for (const gem of gems) {
    let entry = map.get(gem.mode_type);
    if (!entry) {
      entry = { key: gem.mode_type, name: gem.mode_type_desc, nameEn: gem.mode_type_desc_en, count: 0 };
      map.set(gem.mode_type, entry);
    }
    entry.count += 1;
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function gemTagOptions(): Array<{ key: number; names: LocalizedText; count: number }> {
  const map = new Map<number, { key: number; names: LocalizedText; count: number }>();
  for (const gem of gems) {
    for (const tag of gem.tags ?? []) {
      let entry = map.get(tag.tag_id);
      if (!entry) {
        entry = { key: tag.tag_id, names: tag.names, count: 0 };
        map.set(tag.tag_id, entry);
      }
      entry.count += 1;
    }
  }
  return [...map.values()].sort((a, b) => a.key - b.key);
}

export function blessingName(blessing: Blessing, lang: Locale): string {
  return textOf(blessing.names, lang) || `Blessing ${blessing.id}`;
}

export function relicName(relic: Relic, lang: Locale): string {
  return textOf(relic.names, lang) || `Relic ${relic.id}`;
}
