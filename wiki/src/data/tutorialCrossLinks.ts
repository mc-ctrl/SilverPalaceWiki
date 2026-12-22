import type { Locale } from './i18n';
import { UI } from './i18n';
import { CITY_AFFAIRS_STRINGS } from './cityAffairsStrings';
import { HOTEL_NEW_STRINGS } from './hotelExpansionStrings';
import { siteHref } from './paths';

export type TutorialRouteKey =
  | 'abyss'
  | 'reactor'
  | 'equipment'
  | 'motives'
  | 'characters'
  | 'acquaintances'
  | 'sparrow-mail'
  | 'commissions'
  | 'hotel'
  | 'hotel-talents'
  | 'hotel-rewards'
  | 'hotel-events'
  | 'hotel-gems'
  | 'hotel-tiers'
  | 'city-affairs'
  | 'city-affairs-equestrian'
  | 'city-affairs-coffeehouse'
  | 'city-affairs-scarlet-gambit'
  | 'city-affairs-exchange'
  | 'city-affairs-salons'
  | 'combat-guide';

export interface TutorialRouteTarget {
  key: TutorialRouteKey;
  href: string;
  label: (lang: Locale) => string;
}

const ROUTE_TARGETS: Record<TutorialRouteKey, TutorialRouteTarget> = {
  abyss: {
    key: 'abyss',
    href: siteHref('/abyss'),
    label: (l) => UI[l].navAbyss,
  },
  reactor: {
    key: 'reactor',
    href: siteHref('/reactor'),
    label: (l) => UI[l].navReactor,
  },
  equipment: {
    key: 'equipment',
    href: siteHref('/equipment'),
    label: (l) => UI[l].navEquipment,
  },
  motives: {
    key: 'motives',
    href: siteHref('/motives'),
    label: (l) => UI[l].navMotives,
  },
  characters: {
    key: 'characters',
    href: siteHref('/characters'),
    label: (l) => UI[l].navCharacters,
  },
  acquaintances: {
    key: 'acquaintances',
    href: siteHref('/acquaintances'),
    label: (l) => UI[l].navAcquaintances,
  },
  'sparrow-mail': {
    key: 'sparrow-mail',
    href: siteHref('/sparrow-mail'),
    label: (l) => UI[l].navSparrowMail,
  },
  commissions: {
    key: 'commissions',
    href: siteHref('/commissions'),
    label: (l) => UI[l].navCommissions,
  },
  hotel: {
    key: 'hotel',
    href: siteHref('/hotel'),
    label: (l) => UI[l].navHotel,
  },
  'hotel-talents': {
    key: 'hotel-talents',
    href: siteHref('/hotel/talents'),
    label: (l) => `${UI[l].navHotel} · ${UI[l].talentSection}`,
  },
  'hotel-rewards': {
    key: 'hotel-rewards',
    href: siteHref('/hotel/rewards'),
    label: (l) => `${UI[l].navHotel} · ${HOTEL_NEW_STRINGS[l].rewardsTitle}`,
  },
  'hotel-events': {
    key: 'hotel-events',
    href: siteHref('/hotel/events'),
    label: (l) => `${UI[l].navHotel} · ${HOTEL_NEW_STRINGS[l].eventsTitle}`,
  },
  'hotel-gems': {
    key: 'hotel-gems',
    href: siteHref('/hotel/gems'),
    label: (l) => `${UI[l].navHotel} · ${UI[l].gemSection}`,
  },
  'hotel-tiers': {
    key: 'hotel-tiers',
    href: siteHref('/hotel/tiers'),
    label: (l) => `${UI[l].navHotel} · ${HOTEL_NEW_STRINGS[l].tiersTitle}`,
  },
  'city-affairs': {
    key: 'city-affairs',
    href: siteHref('/city-affairs'),
    label: (l) => UI[l].navCityAffairs,
  },
  'city-affairs-equestrian': {
    key: 'city-affairs-equestrian',
    href: siteHref('/city-affairs/equestrian'),
    label: (l) => CITY_AFFAIRS_STRINGS[l].eqTitle,
  },
  'city-affairs-coffeehouse': {
    key: 'city-affairs-coffeehouse',
    href: siteHref('/city-affairs/coffeehouse'),
    label: (l) => CITY_AFFAIRS_STRINGS[l].coffeeTitle,
  },
  'city-affairs-scarlet-gambit': {
    key: 'city-affairs-scarlet-gambit',
    href: siteHref('/city-affairs/scarlet-gambit'),
    label: (l) => CITY_AFFAIRS_STRINGS[l].sgTitle,
  },
  'city-affairs-exchange': {
    key: 'city-affairs-exchange',
    href: siteHref('/city-affairs/exchange'),
    label: (l) => CITY_AFFAIRS_STRINGS[l].exchangeTitle,
  },
  'city-affairs-salons': {
    key: 'city-affairs-salons',
    href: siteHref('/city-affairs/salons'),
    label: (l) => CITY_AFFAIRS_STRINGS[l].salonsTitle,
  },
  'combat-guide': {
    key: 'combat-guide',
    href: siteHref('/guides/mechanics/combat-guide'),
    label: (l) => UI[l].homeMechanicsTitle,
  },
};

/**
 * 经逐条正文核实的 34 条教程 → 站内资料模块显式映射（单一事实源，禁止按标题模糊匹配）。
 * - 希尔伯特旅馆 12 条同时挂接对应子页与总览 `/hotel/`；
 * - 城中动向子系统按正文精确归属骑术 / 咖啡馆 / 红藤秘弈 / 内幕交换 / 流动沙龙。
 */
export const TUTORIAL_CROSS_LINK_MAP: ReadonlyArray<{
  tutorialId: number;
  routes: readonly TutorialRouteKey[];
}> = [
  // 假想实验
  { tutorialId: 20020, routes: ['abyss'] },
  // 反应釜与催化剂
  { tutorialId: 200404, routes: ['reactor'] },
  { tutorialId: 200628, routes: ['reactor'] },
  // 装备（行装 & 启示）
  { tutorialId: 200534, routes: ['equipment'] },
  { tutorialId: 200535, routes: ['equipment'] },
  { tutorialId: 200811, routes: ['equipment'] },
  // 动机（含心谜揭示）
  { tutorialId: 200183, routes: ['motives'] },
  { tutorialId: 200184, routes: ['motives'] },
  { tutorialId: 200529, routes: ['motives'] },
  // 角色养成
  { tutorialId: 200181, routes: ['characters'] },
  { tutorialId: 200182, routes: ['characters'] },
  { tutorialId: 200185, routes: ['characters'] },
  // 同谋全 4 条
  { tutorialId: 200627, routes: ['acquaintances'] },
  { tutorialId: 200634, routes: ['acquaintances'] },
  { tutorialId: 200635, routes: ['acquaintances'] },
  { tutorialId: 200638, routes: ['acquaintances'] },
  // 雀鸟邮件
  { tutorialId: 200618, routes: ['sparrow-mail'] },
  // 悬赏令 / 委托
  { tutorialId: 200619, routes: ['commissions'] },
  // 希尔伯特旅馆 12 条（子页优先 + 总览汇总）
  { tutorialId: 200187, routes: ['hotel-talents', 'hotel'] },
  { tutorialId: 200188, routes: ['hotel-rewards', 'hotel'] },
  { tutorialId: 200190, routes: ['hotel'] },
  { tutorialId: 200191, routes: ['hotel'] },
  { tutorialId: 200192, routes: ['hotel'] },
  { tutorialId: 200193, routes: ['hotel-events', 'hotel'] },
  { tutorialId: 200194, routes: ['hotel'] },
  { tutorialId: 200195, routes: ['hotel-gems', 'hotel'] },
  { tutorialId: 200196, routes: ['hotel'] },
  { tutorialId: 200197, routes: ['hotel'] },
  { tutorialId: 200198, routes: ['hotel-tiers', 'hotel'] },
  { tutorialId: 200199, routes: ['hotel-gems', 'hotel'] },
  // 城中动向及 5 个子页
  { tutorialId: 200501, routes: ['city-affairs'] },
  { tutorialId: 200607, routes: ['city-affairs-equestrian'] },
  { tutorialId: 200521, routes: ['city-affairs-coffeehouse'] },
  { tutorialId: 200601, routes: ['city-affairs-scarlet-gambit'] },
  { tutorialId: 200636, routes: ['city-affairs-scarlet-gambit'] },
  { tutorialId: 200602, routes: ['city-affairs-exchange'] },
  { tutorialId: 200711, routes: ['city-affairs-salons'] },
  { tutorialId: 200712, routes: ['city-affairs-salons'] },
  { tutorialId: 200713, routes: ['city-affairs-salons'] },
  { tutorialId: 200916, routes: ['city-affairs-salons'] },
  // 战斗核心机制导论
  { tutorialId: 200625, routes: ['combat-guide'] },
  { tutorialId: 200626, routes: ['combat-guide'] },
];

const routesByTutorial = new Map<number, TutorialRouteTarget[]>();
const tutorialsByRoute = new Map<TutorialRouteKey, number[]>();

for (const item of TUTORIAL_CROSS_LINK_MAP) {
  const targets = item.routes.map((rk) => ROUTE_TARGETS[rk]);
  routesByTutorial.set(item.tutorialId, targets);
  for (const rk of item.routes) {
    const list = tutorialsByRoute.get(rk) ?? [];
    if (!list.includes(item.tutorialId)) list.push(item.tutorialId);
    tutorialsByRoute.set(rk, list);
  }
}

export function getRelatedModulesForTutorial(tutorialId: number): TutorialRouteTarget[] {
  return routesByTutorial.get(tutorialId) ?? [];
}

export function getRelatedTutorialsForRoute(routeKey: TutorialRouteKey): number[] {
  return tutorialsByRoute.get(routeKey) ?? [];
}
