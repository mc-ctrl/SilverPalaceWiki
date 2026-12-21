import type { Locale } from './i18n';
import { loadWikiJson, textOf, type LocalizedText } from './shared';

export type ExchangeTabKey = 'materials' | 'gifts' | 'scarlet_gambit' | 'furniture';
export type ExchangeLimitType = 'daily' | 'weekly' | 'monthly' | 'forever' | 'unlimited';
export type SalonBuildKey = 'social' | 'trade' | 'authority' | 'media';
export type PerilousTargetKey = 'werewolf' | 'waxghoul' | 'harpy';

export interface RewardPair {
  item_id: number;
  count: number;
}

export interface OfficialGuide {
  title: LocalizedText;
  body: LocalizedText;
}

export interface PopularityLevel {
  level: number;
  upgrade_cost: number;
  cumulative_cost: number;
  rewards: RewardPair[];
  unlock_exchange_ids: number[];
  unlock_deck_ids: number[];
}

export interface ExchangeTab {
  id: number;
  group_id: number;
  key: ExchangeTabKey;
  names: LocalizedText;
  count: number;
}

export interface ExchangeGood {
  id: number;
  group_id: number;
  tab_key: ExchangeTabKey;
  item_id: number;
  item_num: number;
  cost_item_id: number;
  cost_num: number;
  limit_type: ExchangeLimitType;
  limit_num: number;
  require_popularity_level: number | null;
  start_time: string | null;
  end_time: string | null;
  priority: number;
  motive_id: number | null;
  is_acquaintance_gift: boolean;
  unlocks_joker_id: number | null;
}

export interface SalonEstate {
  house_id: number;
  build_type: number;
  build_key: SalonBuildKey;
  names: LocalizedText;
  descriptions: LocalizedText;
  region_id: number;
  region_names: LocalizedText;
  subregion_id: number;
  subregion_names: LocalizedText;
  price_securities: number;
  pass_item_id: number | null;
  pass_required: number;
  image: string | null;
  slot1_popularity_level: number;
  slot2_popularity_level: number;
  character_ids: number[];
  skill_title: LocalizedText;
  coins_per_min: number;
  securities_cost_per_min: number;
}

export interface SalonCharSkill {
  id: number;
  character_id: number;
  house_id: number;
  build_type: number;
  build_key: SalonBuildKey;
  skill_title: LocalizedText;
  coins_per_min: number;
  securities_cost_per_min: number;
}

export interface PursuitEntry {
  id: number;
  slug: 'scarlet-gambit' | 'coffeehouse' | 'equestrian' | 'perilous';
  order: number;
  titles: LocalizedText;
  descriptions: LocalizedText;
  banner: string | null;
  stamina_cost_min: number;
  recommended_character_ids: number[];
  preview_award_item_ids: number[];
}

export interface BalatroEdition {
  index: number;
  key: 'base' | 'fear' | 'cunning' | 'delight' | 'fervour';
  names: LocalizedText;
  descriptions: LocalizedText;
  value: number | null;
}

export interface BalatroHand {
  id: number;
  type: number;
  priority: number;
  min_cards: number;
  base_score: number;
  base_rate: number;
  growth_score: number;
  growth_rate: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  icon: string | null;
}

export interface BalatroBuff {
  id: number;
  type: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  icon: string | null;
}

export interface BalatroJokerUnlockSource {
  kind: 'default' | 'sojourn' | 'exchange';
  item_id?: number;
  sojourn_level?: number;
  exchange_cost?: number;
  require_popularity_level?: number | null;
}

export interface BalatroJoker {
  id: number;
  type: number;
  quality: number;
  buy_prices: number[];
  sell_prices: number[];
  icon: string | null;
  names: LocalizedText;
  descriptions: LocalizedText;
  unlock_source: BalatroJokerUnlockSource;
}

export interface BalatroTarot {
  id: number;
  type: number;
  use_count: number | null;
  quality: number;
  buy_price: number;
  sell_price: number;
  icon: string | null;
  names: LocalizedText;
  descriptions: LocalizedText;
}

export interface BalatroPlanet {
  id: number;
  type: number;
  quality: number;
  buy_price: number;
  sell_price: number;
  target_hand_id: number | null;
  icon: string | null;
  names: LocalizedText;
  descriptions: LocalizedText;
}

export interface BalatroPack {
  id: number;
  card_id: number;
  draw_count: number;
  pick_count: number;
  price: number;
}

export interface BalatroPveLevel {
  id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  best_point: number;
  hell_start_round: number;
  unlock_level_id: number | null;
  rewards: RewardPair[];
}

export interface BalatroDeck {
  id: number;
  character_id: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  unlock_descriptions: LocalizedText;
  require_popularity_level: number | null;
  prereq_level_id: number | null;
  back_icon: string | null;
  levels: BalatroPveLevel[];
}

export interface BalatroSojournLevel {
  level: number;
  exp_need: number;
  is_milestone: boolean;
  rewards: RewardPair[];
  unlocks_joker_ids: number[];
}

export interface CoffeeStage {
  id: number;
  mode: 'normal' | 'endless';
  names: LocalizedText;
  descriptions: LocalizedText;
  prereq_stage_id: number | null;
  rank_rewards: {
    S: RewardPair[];
    A: RewardPair[];
    B: RewardPair[];
  };
  replay_cost: number;
  replay_coins: number;
  endless_tiers: Array<{ score: number; reward_boxes: number }>;
}

export interface CoffeeBean {
  id: number;
  names: LocalizedText;
  origin_names: LocalizedText;
  icon: string | null;
}

export interface CoffeeAddin {
  id: number;
  group_id: number;
  needs_foam: boolean;
  unlock_stage_id: number | null;
  names: LocalizedText;
  icon: string | null;
}

export interface CoffeeFlavor {
  id: number;
  names: LocalizedText;
}

export interface CoffeeOrder {
  id: number;
  bean_id: number | null;
  addin_ids: number[];
  cup_size: number | null;
  score: number;
  bonus_ms: number;
  descriptions: LocalizedText;
}

export interface EquestrianTrack {
  id: number;
  is_quest_track: boolean;
  laps: number;
  names: LocalizedText;
  descriptions: LocalizedText;
  tips: LocalizedText;
  unlock_tips: LocalizedText;
  map_image: string | null;
  rewards: {
    easy: RewardPair[];
    normal: RewardPair[];
    hard: RewardPair[];
  };
  replay_cost: number;
  replay_coins: number;
  rider_ids: number[];
}

export interface EquestrianRider {
  id: number;
  gameplay_id: number;
  names: LocalizedText;
}

export interface PerilousTarget {
  key: PerilousTargetKey;
  names: LocalizedText;
  descriptions: LocalizedText;
  organization_names: LocalizedText;
  icon: string | null;
  spot_count: number;
  enemy_ids: number[];
}

export interface PerilousSpot {
  id: number;
  target_key: PerilousTargetKey;
  coords: [number, number, number] | null;
  range: number;
  region_id: number | null;
  region_names: LocalizedText;
  subregion_id: number | null;
  subregion_names: LocalizedText;
}

export interface PerilousPersonality {
  id: number;
  risk_tier: number;
  names: LocalizedText;
}

export interface PerilousProfile {
  id: number;
  target_key: PerilousTargetKey;
  organization_names: LocalizedText;
  danger_degree: number;
  personality_ids: number[];
  enemy_ids: number[];
  rewards: RewardPair[];
}

export interface CityAffairsData {
  _meta: {
    schema_version: string;
    generated_at: string;
    source_files: string[];
    stats: {
      popularity_levels: number;
      exchange_goods: number;
      exchange_unique_items: number;
      salons: number;
      salon_characters: number;
      balatro_jokers: number;
      balatro_tarots: number;
      balatro_planets: number;
      balatro_hands: number;
      balatro_buffs: number;
      balatro_decks: number;
      balatro_levels: number;
      balatro_sojourn_levels: number;
      coffee_stages: number;
      coffee_orders: number;
      equestrian_tracks: number;
      equestrian_quest_tracks: number;
      equestrian_riders: number;
      perilous_spots: number;
      perilous_profiles: number;
    };
  };
  terms: {
    module_name: LocalizedText;
    pursuits: LocalizedText;
    salons: LocalizedText;
    exchange: LocalizedText;
    popularity: LocalizedText;
    free_time: LocalizedText;
    sojourn: LocalizedText;
    intrigue: LocalizedText;
  };
  config: {
    currency_item_id: number;
    free_time_item_id: number;
    restore_item_id: number;
    restore_item_amount: number;
    recover_interval_sec: number;
    capacity: number;
    initial_value: number;
    hard_limit: number;
    coins_per_free_time: number;
    stamina_exchange: {
      per_buy: number;
      tiers: Array<{ from_count: number; cost: number }>;
    };
    official_guides: {
      overview: OfficialGuide;
      coffee: OfficialGuide;
      equestrian: OfficialGuide;
      scarlet_gambit: OfficialGuide;
    };
  };
  popularity_levels: PopularityLevel[];
  exchange: {
    shop_id: number;
    tabs: ExchangeTab[];
    goods: ExchangeGood[];
  };
  salons: {
    estates: SalonEstate[];
    character_skills: SalonCharSkill[];
    unassigned_playable_character_ids: number[];
  };
  pursuits: {
    entries: PursuitEntry[];
    scarlet_gambit: {
      const: {
        initial_hands: number;
        initial_discards: number;
        hand_limit: number;
        max_joker_slots: number;
        max_consumable_slots: number;
        initial_money: number;
        shop_refresh_cost: number;
        repeat_cost: number;
        repeat_coins: number;
        max_negative: number;
        foil_chips: number;
        holographic_mult: number;
        polychrome_mult: number;
        negative_slot: number;
        battle_pass_id: number;
      };
      editions: BalatroEdition[];
      hands: BalatroHand[];
      buffs: BalatroBuff[];
      jokers: BalatroJoker[];
      tarots: BalatroTarot[];
      planets: BalatroPlanet[];
      packs: BalatroPack[];
      decks: BalatroDeck[];
      sojourn: BalatroSojournLevel[];
      related_mail_id: number;
      related_achievement_ids: number[];
    };
    coffeehouse: {
      stages: CoffeeStage[];
      beans: CoffeeBean[];
      addins: CoffeeAddin[];
      flavors: CoffeeFlavor[];
      orders: CoffeeOrder[];
      related_mail_id: number;
    };
    equestrian: {
      tracks: EquestrianTrack[];
      riders: EquestrianRider[];
      item_types: Array<{ id: number; interacting_object_id: number; buff_id: number }>;
      related_achievement_ids: number[];
    };
    perilous: {
      targets: PerilousTarget[];
      spots: PerilousSpot[];
      personalities: PerilousPersonality[];
      profiles: PerilousProfile[];
    };
  };
}

export const cityAffairsData = loadWikiJson<CityAffairsData>('city_affairs.json');

export const popularityLevels = cityAffairsData.popularity_levels;
export const exchangeTabs = cityAffairsData.exchange.tabs;
export const exchangeGoods = cityAffairsData.exchange.goods;
export const salonEstates = cityAffairsData.salons.estates;
export const salonCharSkills = cityAffairsData.salons.character_skills;
export const salonUnassignedChars = cityAffairsData.salons.unassigned_playable_character_ids;
export const pursuitEntries = cityAffairsData.pursuits.entries;
export const scarletGambit = cityAffairsData.pursuits.scarlet_gambit;
export const coffeehouse = cityAffairsData.pursuits.coffeehouse;
export const equestrian = cityAffairsData.pursuits.equestrian;
export const perilous = cityAffairsData.pursuits.perilous;

// 导航角标计数：4 沙龙 + 71 商品 + 72 知情者 + 18 秘术 + 9 拉格 + 8 咖啡关 + 4 赛道 + 16 高危点位 = 202
export const cityAffairsNavCount =
  salonEstates.length +
  exchangeGoods.length +
  scarletGambit.jokers.length +
  scarletGambit.tarots.length +
  scarletGambit.planets.length +
  coffeehouse.stages.length +
  equestrian.tracks.filter((t) => !t.is_quest_track).length +
  perilous.spots.length;

// 首页总条目增量（排除与 items.json 重叠的 71 内幕交换行，避免重复统计）
export const cityAffairsUniqueEntries =
  salonEstates.length +
  scarletGambit.jokers.length +
  scarletGambit.tarots.length +
  scarletGambit.planets.length +
  scarletGambit.decks.length +
  coffeehouse.stages.length +
  equestrian.tracks.filter((t) => !t.is_quest_track).length +
  perilous.spots.length;

// 跨模块高速查询索引
export const exchangeById = new Map<number, ExchangeGood>(exchangeGoods.map((g) => [g.id, g]));
export const exchangeByItemId = new Map<number, ExchangeGood[]>();
for (const g of exchangeGoods) {
  const list = exchangeByItemId.get(g.item_id) ?? [];
  list.push(g);
  exchangeByItemId.set(g.item_id, list);
}

export const salonByHouseId = new Map<number, SalonEstate>(
  salonEstates.map((s) => [s.house_id, s]),
);
export const salonByPassItemId = new Map<number, SalonEstate>();
for (const s of salonEstates) {
  if (s.pass_item_id != null) salonByPassItemId.set(s.pass_item_id, s);
}

export const salonSkillByCharacterId = new Map<number, SalonCharSkill>(
  salonCharSkills.map((s) => [s.character_id, s]),
);

export const balatroDeckById = new Map<number, BalatroDeck>(
  scarletGambit.decks.map((d) => [d.id, d]),
);
export const balatroDeckByCharacterId = new Map<number, BalatroDeck>(
  scarletGambit.decks.map((d) => [d.character_id, d]),
);
export const balatroJokerById = new Map<number, BalatroJoker>(
  scarletGambit.jokers.map((j) => [j.id, j]),
);
export const balatroJokerByUnlockItemId = new Map<number, BalatroJoker>();
for (const j of scarletGambit.jokers) {
  if (j.unlock_source.item_id != null) {
    balatroJokerByUnlockItemId.set(j.unlock_source.item_id, j);
  }
}

export const balatroHandById = new Map<number, BalatroHand>(
  scarletGambit.hands.map((h) => [h.id, h]),
);

// 知名度专属装饰与红藤漫游专属称号 -> 关联锚点
export const popularityDecorItemMap = new Map<number, { level: number; kind: 'popularity' | 'sojourn' }>([
  [22240006, { level: 5, kind: 'popularity' }],
  [22220005, { level: 8, kind: 'popularity' }],
  [22210026, { level: 10, kind: 'popularity' }],
  [22230001, { level: 20, kind: 'sojourn' }],
]);

export const perilousTargetByKey = new Map<PerilousTargetKey, PerilousTarget>(
  perilous.targets.map((t) => [t.key, t]),
);

export const perilousTargetByEnemyId = new Map<number, PerilousTarget>();
for (const t of perilous.targets) {
  for (const eid of t.enemy_ids) {
    if (!perilousTargetByEnemyId.has(eid)) {
      perilousTargetByEnemyId.set(eid, t);
    }
  }
}

export const cityAffairsAchievementMap = new Map<
  number,
  { slug: 'scarlet-gambit' | 'equestrian'; entryId: number }
>([
  ...scarletGambit.related_achievement_ids.map(
    (id) => [id, { slug: 'scarlet-gambit' as const, entryId: 1 }] as const,
  ),
  ...equestrian.related_achievement_ids.map(
    (id) => [id, { slug: 'equestrian' as const, entryId: 3 }] as const,
  ),
]);

export const pursuitEntryBySlug = new Map<PursuitEntry['slug'], PursuitEntry>(
  pursuitEntries.map((e) => [e.slug, e]),
);

export function caText(loc: LocalizedText | null | undefined, lang: Locale): string {
  return textOf(loc ?? undefined, lang);
}
