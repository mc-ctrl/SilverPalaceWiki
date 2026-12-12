import { stripRichText } from './richText';
import { LOCALES, type Locale } from './i18n';
import { assetUrl } from './paths';
import { loadWikiJson, textOf, type LocalizedText } from './shared';

export { textOf, type LocalizedText };

export interface ItemSource {
  id: number;
  jump_type_id: number;
  args: number[];
  names: LocalizedText;
}

export interface ItemTypeRow {
  show_type: number;
  item_type: number;
  is_precious: boolean;
  bag_id: number;
  stackable: boolean;
  not_show: boolean;
  names: LocalizedText;
}

export interface Item {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  background_descriptions: LocalizedText;
  icon: string | null;
  hud_icon: string | null;
  rarity: number;
  type: ItemTypeRow;
  auto_use?: boolean;
  use_type?: number;
  params?: number[];
  hold_limit?: number;
  use_limit?: number;
  limit_discard?: number;
  sources: ItemSource[];
}

export interface ItemsData {
  _meta: {
    schema_version: string;
    generated_at: string;
    source_files: string[];
  };
  stats: Record<string, number | string>;
  item_types: ItemTypeRow[];
  items: Item[];
}

export interface IndexData {
  ItemCount?: number;
  [key: string]: number | undefined;
}

const rawItemsData = loadWikiJson<ItemsData>('items.json');

/** 清理：名称（中文）为"作废"的无效物品不加载 */
export const itemsData: ItemsData = {
  ...rawItemsData,
  items: rawItemsData.items.filter((item) => item.names?.zh?.trim() !== '作废'),
};
export const itemById = new Map<number, Item>(itemsData.items.map((item) => [item.id, item]));
export const indexData = loadWikiJson<IndexData>('index.json');

export function itemName(item: Item, lang: Locale): string {
  return stripRichText(textOf(item.names, lang)) || `Item ${item.id}`;
}

export function itemTypeName(item: Item, lang: Locale): string {
  return textOf(item.type?.names, lang) || String(item.type?.item_type ?? '');
}

export function categoryKeyOf(item: Item): string {
  const name = item.type?.names?.zh?.trim();
  return name || `type-${item.type?.item_type ?? 0}`;
}

export interface ItemCategory {
  key: string;
  names: Partial<LocalizedText>;
  count: number;
}

export function buildCategories(items: Item[]): ItemCategory[] {
  const groups = new Map<string, ItemCategory>();
  for (const item of items) {
    const key = categoryKeyOf(item);
    let group = groups.get(key);
    if (!group) {
      group = { key, names: {}, count: 0 };
      groups.set(key, group);
    }
    group.count += 1;
    const names = item.type?.names;
    if (names) {
      for (const lang of LOCALES) {
        if (!group.names[lang] && names[lang]?.trim()) {
          group.names[lang] = names[lang].trim();
        }
      }
    }
  }
  return [...groups.values()].sort((a, b) =>
    String(a.names.zh ?? a.key).localeCompare(String(b.names.zh ?? b.key), 'zh-Hans-CN'),
  );
}

export interface ItemSummary {
  id: number;
  name: string;
  typeName: string;
  typeKey: string;
  rarity: number;
  icon: string | null;
}

export function toSummary(item: Item, lang: Locale): ItemSummary {
  return {
    id: item.id,
    name: itemName(item, lang),
    typeName: itemTypeName(item, lang),
    typeKey: categoryKeyOf(item),
    rarity: item.rarity,
    icon: assetUrl(item.icon) ?? null,
  };
}

export function compareItems(a: Item, b: Item): number {
  return a.id - b.id;
}

export const RARITY_MIN = 1;
export const RARITY_MAX = 5;
