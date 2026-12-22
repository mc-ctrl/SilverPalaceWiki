/**
 * 站点 base 前缀（与 astro.config.mjs 的 base 一致；独立子域部署 base 为空，
 * 此时 withBase 幂等返回原路径，base 相关逻辑全部退化为直通）。
 */
const BASE_NO_SLASH = import.meta.env.BASE_URL.replace(/\/+$/, '') || '';

/** 给根路径绝对地址加 base，幂等：已带 base / 绝对外链 / 锚点 / mailto / 空 原样返回 */
export function withBase(p: string): string {
  if (!p || BASE_NO_SLASH === '' || /^(https?:|#|mailto:)/.test(p) || p.startsWith(BASE_NO_SLASH)) return p;
  return BASE_NO_SLASH + p;
}

/** 生成灯箱高画质版 `*-full.webp` 的 9 类大立绘/原画/CG 前缀（须与 scripts/copy-icons.mjs 严格一致） */
const FULL_ART_PREFIXES: readonly string[] = [
  '/icons/Character/Bg/',
  '/icons/Character/GachaResultCharacter/',
  '/icons/Character/GachaResultCharacter_New/',
  '/icons/Character/TransparentIllustration/',
  '/icons/Character/CharacterWeapon_Middle/',
  '/icons/Character/GachaResultWeapon_BG/',
  '/icons/AffinityUI/Photo/',
  '/icons/AffinityUI/OutDoor/T_AffinityUI_OutDoor_CG_',
  '/icons/ConstellationArt/',
];

/** 将 /icons/.../*.png|.jpg 路径幂等归一化为统一 WebP 路径。 */
function toWebpIconPath(p: string): string {
  if (!p.startsWith('/icons/')) return p;
  return p.replace(/\.(png|jpe?g)$/i, '.webp');
}

/** 图标路径包装（容忍 null/undefined，供模板直接 `src={assetUrl(icon)}`） */
export function assetUrl(p: string | null | undefined): string | null | undefined {
  return p ? withBase(toWebpIconPath(p)) : p;
}

/** 展示用轻量化 WebP 原画路径（统一归口至 /icons/...webp，与 assetUrl 等价）。 */
export function optArtUrl(p: string | null | undefined): string | null | undefined {
  return assetUrl(p);
}

/** 灯箱「查看原图」高画质 WebP 路径（9 类大立绘/原画映射至 *-full.webp，其余回退至 assetUrl）。 */
export function fullArtUrl(p: string | null | undefined): string | null | undefined {
  if (!p) return p;
  const webp = toWebpIconPath(p);
  if (FULL_ART_PREFIXES.some((prefix) => webp.startsWith(prefix))) {
    return withBase(webp.replace(/\.webp$/i, '-full.webp'));
  }
  return withBase(webp);
}

/** 品牌资源路径（`/brand/...`） */
export function brandUrl(file: string): string {
  return withBase(`/brand/${file.replace(/^\/+/, '')}`);
}

/** 精选场景氛围图路径（`/art/...`） */
export function artUrl(file: string): string {
  return withBase(`/art/${file.replace(/^\/+/, '')}`);
}

/** 单 URL 路由构造器（如 `/items` -> `/items/`，`/` -> `/`）。 */
export function siteHref(rest: string): string {
  const clean = rest.length > 1 ? rest.replace(/\/+$/, '') : '/';
  const normalized = clean === '/' ? '/' : `${clean}/`;
  return withBase(normalized);
}

export function moduleHref(key: string): string {
  return siteHref(key ? `/${key}` : '/');
}

/** 模块对应的图标路径（与主页面标题图标一致），未知模块返回 null */
export function moduleIcon(key: string): string | null {
  const icons: Record<string, string> = {
    characters: '/icons/Title/icon_title_role.png',
    acquaintances: '/icons/Title/icon_title_affinity.png',
    motives: '/icons/sprites/CommonSubModule/CharacterShow/Tab/icon_role_zhuanwu_01.png',
    equipment: '/icons/sprites/CommonSubModule/CharacterShow/Tab/icon_role_nengli_01.png',
    reactor: '/icons/Title/icon_title_gem.png',
    items: '/icons/Title/icon_title_bag.png',
    enemies: '/icons/Title/icon_title_Rewatch.png',
    abyss: '/icons/Title/T_Title_Thought_Experiment.png',
    dungeons: '/icons/Title/icon_title_Experience.png',
    hotel: '/icons/Title/icon_title_HilbertHotel.png',
    achievements: '/icons/Title/icon_title_achievement.png',
    commissions: '/icons/Title/icon_title_commision.png',
    'memory-vault': '/icons/Title/icon_title_MemoryPalace.png',
    'sparrow-mail': '/icons/Title/icon_title_Carrier_Pigeon.png',
    'city-affairs': '/icons/Title/icon_title_IntelligenceCenter.png',
    guides: '/icons/Title/icon_title_tutorial.png',
    tutorials: '/icons/Menu/icon_menu_tutorial.png',
  };
  return icons[key] ? assetUrl(icons[key])! : null;
}

export function itemHref(id: number): string {
  return siteHref(`/items/${id}`);
}

export function equipmentItemHref(
  canonicalId: number,
  opts?: {
    lv?: number | null;
    r?: number | null;
    defaultLevel?: number | null;
    defaultRarity?: number;
  },
): string {
  const base = itemHref(canonicalId);
  const defR = opts?.defaultRarity ?? 5;
  const defLv = opts?.defaultLevel ?? null;
  const isDefault =
    (opts?.lv == null || opts.lv === defLv) && (opts?.r == null || opts.r === defR);
  if (isDefault) return base;
  const params = new URLSearchParams();
  if (opts?.lv != null) params.set('lv', String(opts.lv));
  if (opts?.r != null) params.set('r', String(opts.r));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function equipmentHref(kind: 'sub' | 'main' | 'suit', id: number | string): string {
  return siteHref(`/equipment/${kind}/${id}`);
}

export function subEquipmentHref(
  key: string,
  opts?: { lv?: number | null; r?: number | null },
): string {
  const base = equipmentHref('sub', key);
  const params = new URLSearchParams();
  if (opts?.lv != null) params.set('lv', String(opts.lv));
  if (opts?.r != null) params.set('r', String(opts.r));
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function mainEquipmentHref(
  key: string,
  opts?: { r?: number | null; defaultRarity?: number },
): string {
  const base = equipmentHref('main', key);
  const defR = opts?.defaultRarity ?? 5;
  if (opts?.r != null && opts.r !== defR) {
    return `${base}?r=${opts.r}`;
  }
  return base;
}

export function motiveHref(id: number): string {
  return siteHref(`/motives/${id}`);
}

export function achievementHref(id: number): string {
  return siteHref(`/achievements/${id}`);
}

export function enemyHref(id: number): string {
  return siteHref(`/enemies/${id}`);
}

export function abyssHref(id: number): string {
  return siteHref(`/abyss/${id}`);
}

export function dungeonHref(id: number): string {
  return siteHref(`/dungeons/${id}`);
}

export function dungeonsListHref(opts?: {
  cat?: number | null;
  group?: number | null;
  difficulty?: number | null;
  danger?: number | null;
  view?: 'cards' | 'table' | null;
}): string {
  const base = siteHref('/dungeons');
  if (!opts) return base;
  const params = new URLSearchParams();
  if (opts.cat != null) params.set('cat', String(opts.cat));
  if (opts.group != null) params.set('group', String(opts.group));
  if (opts.difficulty != null) params.set('difficulty', String(opts.difficulty));
  if (opts.danger != null) params.set('danger', String(opts.danger));
  if (opts.view === 'table') params.set('view', 'table');
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function hotelHref(
  kind: 'talents' | 'gems' | 'blessings' | 'relics' | 'events',
  id: string | number,
): string {
  return siteHref(`/hotel/${kind}/${id}`);
}

export function hotelEventHref(id: number | string): string {
  return siteHref(`/hotel/events/${id}`);
}

export function hotelListHref(
  kind: 'tiers' | 'events' | 'characters' | 'blessings' | 'gems' | 'relics' | 'talents' | 'rewards',
): string {
  return siteHref(`/hotel/${kind}`);
}

export function hotelTierAnchorHref(tierId: number): string {
  return `${siteHref('/hotel/tiers')}#tier-${tierId}`;
}

export function hotelRoutesAnchorHref(): string {
  return `${siteHref('/hotel/tiers')}#routes`;
}

export function characterHref(id: number): string {
  return siteHref(`/characters/${id}`);
}

export function characterHilbertHref(id: number): string {
  return `${siteHref(`/characters/${id}`)}#char-hilbert`;
}

export function characterReactorHref(id: number): string {
  return `${siteHref(`/characters/${id}`)}#char-reactor`;
}

export function characterCityAffairsHref(id: number): string {
  return `${siteHref(`/characters/${id}`)}#char-city-affairs`;
}

export type CityAffairsSubSection =
  | 'exchange'
  | 'salons'
  | 'scarlet-gambit'
  | 'coffeehouse'
  | 'equestrian'
  | 'perilous';

export function cityAffairsSubHref(sub: CityAffairsSubSection): string {
  return siteHref(`/city-affairs/${sub}`);
}

export function cityAffairsExchangeTabHref(tab?: 'materials' | 'gifts' | 'scarlet_gambit' | 'furniture'): string {
  const base = siteHref('/city-affairs/exchange');
  return tab ? `${base}#tab-${tab}` : base;
}

export function cityAffairsSalonAnchorHref(houseId: number): string {
  return `${siteHref('/city-affairs/salons')}#salon-${houseId}`;
}

export function cityAffairsJokerAnchorHref(jokerId: number): string {
  return `${siteHref('/city-affairs/scarlet-gambit')}#joker-${jokerId}`;
}

export function cityAffairsDeckAnchorHref(deckId: number): string {
  return `${siteHref('/city-affairs/scarlet-gambit')}#deck-${deckId}`;
}

export function cityAffairsTrackAnchorHref(trackId: number): string {
  return `${siteHref('/city-affairs/equestrian')}#track-${trackId}`;
}

export function cityAffairsCoffeeStageHref(id: number): string {
  return siteHref(`/city-affairs/coffeehouse/${id}`);
}

export function cityAffairsEquestrianTrackHref(id: number): string {
  return siteHref(`/city-affairs/equestrian/${id}`);
}

export function cityAffairsBalatroStageHref(id: number): string {
  return siteHref(`/city-affairs/scarlet-gambit/stages/${id}`);
}

export function cityAffairsTargetAnchorHref(targetKey: string): string {
  return `${siteHref('/city-affairs/perilous')}#target-${targetKey}`;
}

export function reactorHref(id: number): string {
  return siteHref(`/reactor/${id}`);
}

export function memoryVaultListHref(kind: 'books' | 'gossip' | 'observations'): string {
  return siteHref(`/memory-vault/${kind}`);
}

export function memoryVaultBookHref(itemId: number): string {
  return siteHref(`/memory-vault/books/${itemId}`);
}

export function memoryVaultGossipAnchorHref(id: number): string {
  return `${siteHref('/memory-vault/gossip')}#gossip-${id}`;
}

export function memoryVaultObservationAnchorHref(id: number): string {
  return `${siteHref('/memory-vault/observations')}#obs-${id}`;
}

export function commissionHref(id: number): string {
  return siteHref(`/commissions/${id}`);
}

export function acquaintanceHref(id: number): string {
  return siteHref(`/acquaintances/${id}`);
}

export function acquaintanceGiftsHref(id: number): string {
  return `${siteHref(`/acquaintances/${id}`)}#bio-gifts`;
}

export function sparrowMailHref(id: number): string {
  return siteHref(`/sparrow-mail/${id}`);
}

export function tutorialHref(id: number): string {
  return siteHref(`/tutorials/${id}`);
}

export function tutorialStepHref(id: number, stepId: number): string {
  return `${siteHref(`/tutorials/${id}`)}#step-${stepId}`;
}

export function characterSubHref(id: number, kind: 'talents'): string {
  return siteHref(`/characters/${id}/${kind}`);
}

export function guideColumnHref(column: string): string {
  return siteHref(`/guides/${column}`);
}

export function guideSeriesHref(column: string, series: string): string {
  return siteHref(`/guides/${column}/${series}`);
}

export function guidePartHref(column: string, series: string, part: string): string {
  return siteHref(`/guides/${column}/${series}/${part}`);
}

export function changelogHref(): string {
  return siteHref('/changelog');
}

export function changelogVersionAnchorHref(anchor: string): string {
  return `${siteHref('/changelog')}#${anchor}`;
}

export function changelogEntryAnchorHref(id: string): string {
  return `${siteHref('/changelog')}#entry-${id}`;
}
