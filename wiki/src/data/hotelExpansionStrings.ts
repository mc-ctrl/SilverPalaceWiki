import type { Locale } from './i18n';
import type { GemStatus, RelicStatus } from './hotelVisibility';

export interface RelicLocalePack {
  quality: Record<1 | 2 | 3 | 4, string>;
  status: Record<RelicStatus, string>;
  archiveNotice: string;
  subtitle: string;
  sourceLabel: string;
  sourceActiveShop: string;
  sourceNegativeEvent: string;
  negativeBadge: string;
  shopCostLabel: string;
  unlockTalentLabel: string;
  infoSection: string;
  searchPlaceholder: string;
  resultCount: string;
}

export interface GemLocalePack {
  mode: Record<1 | 2 | 3, string>;
  status: Record<GemStatus, string>;
  archiveNotice: {
    unpooled_draft: string;
    legacy_cbt: string;
  };
  subtitle: string;
  infoSection: string;
  shopCostLabel: string;
  poolTiersLabel: string;
  evolutionTargetsLabel: string;
  unlockTalentLabel: string;
  talentUnlockBadge: string;
  allModes: string;
  allTiers: string;
  tierFilterLabel: string;
  searchPlaceholder: string;
  resultCount: string;
}

export interface HotelNewLocalePack {
  // Hub & Submodules
  tiersTitle: string;
  tiersSubtitle: string;
  tiersWingDesc: string;
  eventsTitle: string;
  eventsSubtitle: string;
  eventsWingDesc: string;
  rewardsTitle: string;
  rewardsSubtitle: string;
  rewardsWingDesc: string;
  charactersWingDesc: string;
  blessingsWingDesc: string;
  gemsWingDesc: string;
  relicsWingDesc: string;
  talentsWingDesc: string;
  hubQuickTiersTitle: string;
  hubWorkflowEyebrow: string;
  hubStatsTiers: string;
  hubStatsEvents: string;
  hubStatsEpiphanies: string;
  hubStatsBpLevels: string;
  // Talents
  talentTotalCostLabel: string;
  talentUnlockEntryLabel: string;
  talentFreeResetNote: string;
  talentUnlockRelicsLabel: string;
  // Events
  eventAllScope: string;
  eventCommonScope: string;
  eventFilterHasCost: string;
  eventFilterHasFail: string;
  eventFilterHasBattle: string;
  eventSearchPlaceholder: string;
  eventResultCount: string;
  eventCommonLabel: string;
  eventExclusiveLabel: string;
  eventTutorialNote: string;
  eventServerBoundaryTitle: string;
  eventServerBoundaryBody: string;
  eventModeInteractive: string;
  eventModeFullTree: string;
  eventResetPlaythrough: string;
  eventProtagonistLabel: string;
  eventProtagF: string;
  eventProtagM: string;
  eventBadgeHasCost: string;
  eventBadgeEffectCount: string;
  eventBadgeFailBranch: string;
  eventBadgeBattle: string;
  eventOutcomeSuccess: string;
  eventOutcomeFail: string;
  eventBattleWavesTitle: string;
  eventBattleWavePrefix: string;
  eventBattleLevel: string;
  eventEndOfBranch: string;
  eventContinueBtn: string;
  eventChoicePrompt: string;
  eventSpeakerNarrator: string;
  eventLoadError: string;
  eventNodesCount: string;
  eventOptionsCount: string;
  // Tiers & Drops
  tierModifiersTitle: string;
  tierPlayerBuff: string;
  tierEnemyBuff: string;
  tierFeaturedEnemies: string;
  tierExclusiveEvents: string;
  tierRecommendedTeams: string;
  tierViewTeams: string;
  tierCurrencyLabel: string;
  tierStaminaLabel: string;
  tierGemSlotsLabel: string;
  tierAssistSlotsLabel: string;
  tierUnlockCondLabel: string;
  tierDiffTableTitle: string;
  colDifficulty: string;
  colRecLv: string;
  colMonLv: string;
  colMaxWl: string;
  colSteps: string;
  colExp: string;
  colSeals: string;
  colWeeklyScore: string;
  colFirstClear: string;
  colOptional60: string;
  colChoose2: string;
  doubleBossBadge: string;
  choose2Badge: string;
  variableDropTag: string;
  epiphanyMatrixTitle: string;
  epiphanyMatrixSubtitle: string;
  epiphanySearchPlaceholder: string;
  epiphanyAllTiers: string;
  epiphanyChooseNote: string;
  routesSectionTitle: string;
  routesLegendTitle: string;
  routeTutorialLabel: string;
  route12Label: string;
  route13Label: string;
  routeStepPrefix: string;
  scalingCurveTitle: string;
  scalingCurveSubtitle: string;
  scalingHp: string;
  scalingAtk: string;
  scalingDef: string;
  scalingNote: string;
  // Rewards & Rules
  bpSectionTitle: string;
  bpSubtitle: string;
  bpTotalExp: string;
  bpMaxLevel: string;
  bpLandmarkBadge: string;
  bpExpandAll: string;
  bpCollapseAll: string;
  bpColLevel: string;
  bpColExp: string;
  bpColRewards: string;
  weeklySectionTitle: string;
  weeklySubtitle: string;
  weeklyWlRange: string;
  weeklyWlPlus: string;
  weeklyColScore: string;
  weeklyColRewards: string;
  weeklyTotalLabel: string;
  calcSectionTitle: string;
  calcSubtitle: string;
  calcDiffLabel: string;
  calcWlLabel: string;
  calcCurWeeklyLabel: string;
  calcCurBpLvLabel: string;
  calcCurSealsLabel: string;
  calcWeeklyRuns: string;
  calcBpRuns: string;
  calcTalentRuns: string;
  calcRunsUnit: string;
  calcDoneLabel: string;
  calcWlWarning: string;
  calcSingleRunGain: string;
  economySectionTitle: string;
  econRefreshCosts: string;
  econReviveCosts: string;
  econReviveHp: string;
  econInitState: string;
  econShopShelves: string;
  econShopEarly: string;
  econShopLate: string;
  econMomentumScales: string;
  econExternalShopTitle: string;
  econExternalShopInactive: string;
  rulesSectionTitle: string;
  relatedSectionTitle: string;
  relatedAchievements: string;
  relatedMail: string;
  relatedCommissions: string;
  // Cross-links
  crossEquipHotelTitle: string;
  crossEquipHotelHint: string;
  crossEnemyHotelTitle: string;
  crossEnemyTierRole: string;
  crossEnemyEventRole: string;
  crossItemHotelTitle: string;
  crossAchHotelTitle: string;
}

const RELIC_ZH: RelicLocalePack = {
  quality: { 1: '负面', 2: '稀有', 3: '史诗', 4: '传说' },
  status: {
    active_shop: '现行商店',
    active_negative_event: '事件负面',
    legacy_cbt: '旧版测试归档',
  },
  archiveNotice:
    '该条目为旧版测试时期的遗留纪念品（现行正式服旅馆商店与事件中不可获取），仅保留直达档案以供历史查考，不纳入公开列表与全站搜索。',
  subtitle: '共 {n} 件公开实装纪念品（现行商店 {shop} · 事件负面 {neg}）',
  sourceLabel: '获取途径',
  sourceActiveShop: '旅馆商店',
  sourceNegativeEvent: '随机事件（负面）',
  negativeBadge: '负面效果',
  shopCostLabel: '商店价格',
  unlockTalentLabel: '解锁会员特权',
  infoSection: '纪念品信息',
  searchPlaceholder: '搜索纪念品名称、简述或 ID…',
  resultCount: '共 {shown} / {total} 件纪念品',
};

const RELIC_EN: RelicLocalePack = {
  quality: { 1: 'Negative', 2: 'Rare', 3: 'Epic', 4: 'Legendary' },
  status: {
    active_shop: 'Active Shop',
    active_negative_event: 'Event Negative',
    legacy_cbt: 'Legacy CBT Archive',
  },
  archiveNotice:
    'This Memento is a legacy entry from earlier test builds and is unobtainable in the current Hilbert’s Hotel shop or events. Archived for reference only and excluded from public lists and search.',
  subtitle: '{n} active Mementos ({shop} Shop · {neg} Event Negative)',
  sourceLabel: 'Source',
  sourceActiveShop: 'Hotel Shop',
  sourceNegativeEvent: 'Hotel Event (Negative)',
  negativeBadge: 'Negative',
  shopCostLabel: 'Shop Cost',
  unlockTalentLabel: 'Unlock Privilege',
  infoSection: 'Memento Details',
  searchPlaceholder: 'Search Memento name, summary, or ID…',
  resultCount: '{shown} / {total} Mementos',
};

const RELIC_ZHTW: RelicLocalePack = {
  quality: { 1: '負面', 2: '稀有', 3: '史詩', 4: '傳說' },
  status: {
    active_shop: '現行商店',
    active_negative_event: '事件負面',
    legacy_cbt: '舊版測試歸檔',
  },
  archiveNotice:
    '此條目為舊版測試時期的遺留紀念品（現行正式服旅館商店與事件中無法取得），僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
  subtitle: '共 {n} 件公開實裝紀念品（現行商店 {shop} · 事件負面 {neg}）',
  sourceLabel: '取得途徑',
  sourceActiveShop: '旅館商店',
  sourceNegativeEvent: '隨機事件（負面）',
  negativeBadge: '負面效果',
  shopCostLabel: '商店價格',
  unlockTalentLabel: '解鎖會員特權',
  infoSection: '紀念品資訊',
  searchPlaceholder: '搜尋紀念品名稱、簡述或 ID…',
  resultCount: '共 {shown} / {total} 件紀念品',
};

const RELIC_JA: RelicLocalePack = {
  quality: { 1: 'ネガティブ', 2: 'レア', 3: 'エピック', 4: 'レジェンド' },
  status: {
    active_shop: '現行ショップ',
    active_negative_event: 'イベント（負面）',
    legacy_cbt: '旧CBTアーカイブ',
  },
  archiveNotice:
    'この記念品は旧テスト版のアーカイブ項目であり、現行のヒルベルトホテルでは入手できません。参照用としてのみ保持され、公開一覧・検索から除外されています。',
  subtitle: '公開記念品 全 {n} 件（現行ショップ {shop}・イベント負面 {neg}）',
  sourceLabel: '入手経路',
  sourceActiveShop: 'ホテルショップ',
  sourceNegativeEvent: 'ランダムイベント（負面）',
  negativeBadge: 'ネガティブ効果',
  shopCostLabel: 'ショップ価格',
  unlockTalentLabel: '解放メンバー特典',
  infoSection: '記念品情報',
  searchPlaceholder: '記念品名・概要・ID で検索…',
  resultCount: '{shown} / {total} 件の記念品',
};

const RELIC_KO: RelicLocalePack = {
  quality: { 1: '부정', 2: '희귀', 3: '에픽', 4: '전설' },
  status: {
    active_shop: '현행 상점',
    active_negative_event: '이벤트 부정',
    legacy_cbt: '구 CBT 아카이브',
  },
  archiveNotice:
    '이 기념품은 구 테스트 버전의 잔존 항목으로 현행 힐베르트 호텔에서 획득할 수 없습니다. 참고용 아카이브로만 유지되며 공개 목록 및 검색에서 제외됩니다.',
  subtitle: '총 {n}개 공개 기념품 (현행 상점 {shop} · 이벤트 부정 {neg})',
  sourceLabel: '획득 경로',
  sourceActiveShop: '호텔 상점',
  sourceNegativeEvent: '랜덤 이벤트 (부정)',
  negativeBadge: '부정 효과',
  shopCostLabel: '상점 가격',
  unlockTalentLabel: '해제 멤버십 특전',
  infoSection: '기념품 정보',
  searchPlaceholder: '기념품 이름, 요약 또는 ID 검색…',
  resultCount: '{shown} / {total}개 기념품',
};

const RELIC_DE: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Negativ', 2: 'Selten', 3: 'Episch', 4: 'Legendär' },
  status: { active_shop: 'Aktiver Shop', active_negative_event: 'Ereignis (Negativ)', legacy_cbt: 'CBT-Archiv' },
  sourceLabel: 'Quelle',
  sourceActiveShop: 'Hotel-Shop',
  sourceNegativeEvent: 'Ereignis (Negativ)',
  negativeBadge: 'Negativ',
  shopCostLabel: 'Shop-Preis',
};

const RELIC_ES: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Negativo', 2: 'Raro', 3: 'Épico', 4: 'Legendario' },
  status: { active_shop: 'Tienda activa', active_negative_event: 'Evento (Negativo)', legacy_cbt: 'Archivo CBT' },
  sourceLabel: 'Fuente',
  sourceActiveShop: 'Tienda del Hotel',
  sourceNegativeEvent: 'Evento (Negativo)',
  negativeBadge: 'Negativo',
  shopCostLabel: 'Precio en tienda',
};

const RELIC_FR: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Négatif', 2: 'Rare', 3: 'Épique', 4: 'Légendaire' },
  status: { active_shop: 'Boutique active', active_negative_event: 'Événement (Négatif)', legacy_cbt: 'Archive CBT' },
  sourceLabel: 'Source',
  sourceActiveShop: 'Boutique de l’hôtel',
  sourceNegativeEvent: 'Événement (Négatif)',
  negativeBadge: 'Négatif',
  shopCostLabel: 'Prix en boutique',
};

const RELIC_ID: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Negatif', 2: 'Langka', 3: 'Epik', 4: 'Legendaris' },
  status: { active_shop: 'Toko Aktif', active_negative_event: 'Event (Negatif)', legacy_cbt: 'Arsip CBT' },
  sourceLabel: 'Sumber',
  sourceActiveShop: 'Toko Hotel',
  sourceNegativeEvent: 'Event (Negatif)',
  negativeBadge: 'Negatif',
  shopCostLabel: 'Harga Toko',
};

const RELIC_PT: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Negativo', 2: 'Raro', 3: 'Épico', 4: 'Lendário' },
  status: { active_shop: 'Loja ativa', active_negative_event: 'Evento (Negativo)', legacy_cbt: 'Arquivo CBT' },
  sourceLabel: 'Fonte',
  sourceActiveShop: 'Loja do Hotel',
  sourceNegativeEvent: 'Evento (Negativo)',
  negativeBadge: 'Negativo',
  shopCostLabel: 'Preço na loja',
};

const RELIC_RU: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'Негативный', 2: 'Редкий', 3: 'Эпический', 4: 'Легендарный' },
  status: { active_shop: 'Активный магазин', active_negative_event: 'Событие (Негатив)', legacy_cbt: 'Архив ЗБТ' },
  sourceLabel: 'Источник',
  sourceActiveShop: 'Магазин отеля',
  sourceNegativeEvent: 'Событие (Негатив)',
  negativeBadge: 'Негативный',
  shopCostLabel: 'Цена в магазине',
};

const RELIC_TH: RelicLocalePack = {
  ...RELIC_EN,
  quality: { 1: 'เชิงลบ', 2: 'หายาก', 3: 'อีปิก', 4: 'ตำนาน' },
  status: { active_shop: 'ร้านค้าปัจจุบัน', active_negative_event: 'อีเวนต์ (เชิงลบ)', legacy_cbt: 'คลัง CBT' },
  sourceLabel: 'แหล่งที่มา',
  sourceActiveShop: 'ร้านค้าโรงแรม',
  sourceNegativeEvent: 'อีเวนต์ (เชิงลบ)',
  negativeBadge: 'ผลเชิงลบ',
  shopCostLabel: 'ราคาในร้านค้า',
};

export const RELIC_STRINGS: Record<Locale, RelicLocalePack> = {
  zh: RELIC_ZH,
  en: RELIC_EN,
  ko: RELIC_KO,
  zhtw: RELIC_ZHTW,
  ja: RELIC_JA,
  de: RELIC_DE,
  es: RELIC_ES,
  fr: RELIC_FR,
  id: RELIC_ID,
  pt: RELIC_PT,
  ru: RELIC_RU,
  th: RELIC_TH,
};

const GEM_ZH: GemLocalePack = {
  mode: { 1: '基础活性剂', 2: '进化活性剂', 3: '未启用类型' },
  status: {
    active_pool: '现行活性剂池',
    unpooled_draft: '未入主池（草稿）',
    legacy_cbt: '旧版测试归档',
  },
  archiveNotice: {
    unpooled_draft:
      '该催化剂当前未编入正式服任何旅馆层级刷新池（属未启用或草稿条目），仅保留直达档案以供查考，不纳入公开列表与全站搜索。',
    legacy_cbt:
      '该催化剂为旧版测试时期（ID < 10000）的遗留条目，现行正式服不可获取，仅保留直达档案以供历史查考，不纳入公开列表与全站搜索。',
  },
  subtitle: '共 {n} 枚公开实装催化剂（基础 {base} · 进化 {evo}）',
  infoSection: '催化剂信息',
  shopCostLabel: '商店价格',
  poolTiersLabel: '出现层级池',
  evolutionTargetsLabel: '可进化目标',
  unlockTalentLabel: '解锁会员特权',
  talentUnlockBadge: '天赋解锁',
  allModes: '全部阶段',
  allTiers: '全部层级',
  tierFilterLabel: '层级池',
  searchPlaceholder: '搜索催化剂名称、简述或 ID…',
  resultCount: '共 {shown} / {total} 枚催化剂',
};

const GEM_EN: GemLocalePack = {
  mode: { 1: 'Base Catalyst', 2: 'Evolved Catalyst', 3: 'Unused Type' },
  status: {
    active_pool: 'Active Pool',
    unpooled_draft: 'Unpooled Draft',
    legacy_cbt: 'Legacy CBT Archive',
  },
  archiveNotice: {
    unpooled_draft:
      'This Catalyst is not included in any active Hilbert’s Hotel tier pool in the current release (unreleased/draft entry). Archived for reference only and excluded from public lists and search.',
    legacy_cbt:
      'This Catalyst is a legacy test-build entry (ID < 10000) and cannot be obtained in the current release. Archived for reference only and excluded from public lists and search.',
  },
  subtitle: '{n} active Catalysts ({base} Base · {evo} Evolved)',
  infoSection: 'Catalyst Details',
  shopCostLabel: 'Shop Cost',
  poolTiersLabel: 'Available Tier Pools',
  evolutionTargetsLabel: 'Evolves Into',
  unlockTalentLabel: 'Unlock Privilege',
  talentUnlockBadge: 'Privilege Unlock',
  allModes: 'All Stages',
  allTiers: 'All Tiers',
  tierFilterLabel: 'Tier Pool',
  searchPlaceholder: 'Search Catalyst name, summary, or ID…',
  resultCount: '{shown} / {total} Catalysts',
};

const GEM_ZHTW: GemLocalePack = {
  mode: { 1: '基礎活性劑', 2: '進化活性劑', 3: '未啟用類型' },
  status: {
    active_pool: '現行活性劑池',
    unpooled_draft: '未入主池（草稿）',
    legacy_cbt: '舊版測試歸檔',
  },
  archiveNotice: {
    unpooled_draft:
      '此催化劑目前未編入正式服任何旅館層級刷新池（屬未啟用或草稿條目），僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
    legacy_cbt:
      '此催化劑為舊版測試時期（ID < 10000）的遺留條目，現行正式服無法取得，僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
  },
  subtitle: '共 {n} 枚公開實裝催化劑（基礎 {base} · 進化 {evo}）',
  infoSection: '催化劑資訊',
  shopCostLabel: '商店價格',
  poolTiersLabel: '出現層級池',
  evolutionTargetsLabel: '可進化目標',
  unlockTalentLabel: '解鎖會員特權',
  talentUnlockBadge: '天賦解鎖',
  allModes: '全部階段',
  allTiers: '全部層級',
  tierFilterLabel: '層級池',
  searchPlaceholder: '搜尋催化劑名稱、簡述或 ID…',
  resultCount: '共 {shown} / {total} 枚催化劑',
};

const GEM_JA: GemLocalePack = {
  mode: { 1: '基礎触媒', 2: '進化触媒', 3: '未使用タイプ' },
  status: {
    active_pool: '現行プール',
    unpooled_draft: '未実装（ドラフト）',
    legacy_cbt: '旧CBTアーカイブ',
  },
  archiveNotice: {
    unpooled_draft:
      'この触媒は現行バージョンのヒルベルトホテル出現プールに含まれていません。参照用アーカイブとしてのみ保持され、公開一覧・検索から除外されています。',
    legacy_cbt:
      'この触媒は旧テスト版（ID < 10000）のアーカイブ項目であり、現行バージョンでは入手できません。公開一覧・検索から除外されています。',
  },
  subtitle: '公開触媒 全 {n} 種（基礎 {base}・進化 {evo}）',
  infoSection: '触媒情報',
  shopCostLabel: 'ショップ価格',
  poolTiersLabel: '出現階層プール',
  evolutionTargetsLabel: '進化先',
  unlockTalentLabel: '解放メンバー特典',
  talentUnlockBadge: '特典解放',
  allModes: '全段階',
  allTiers: '全階層',
  tierFilterLabel: '階層プール',
  searchPlaceholder: '触媒名・概要・ID で検索…',
  resultCount: '{shown} / {total} 種の触媒',
};

const GEM_KO: GemLocalePack = {
  mode: { 1: '기초 촉매제', 2: '진화 촉매제', 3: '미사용 유형' },
  status: {
    active_pool: '현행 풀',
    unpooled_draft: '미출현 (초안)',
    legacy_cbt: '구 CBT 아카이브',
  },
  archiveNotice: {
    unpooled_draft:
      '이 촉매제는 현행 힐베르트 호텔 출현 풀에 포함되지 않은 미사용 항목입니다. 참고용 아카이브로만 유지되며 공개 목록 및 검색에서 제외됩니다.',
    legacy_cbt:
      '이 촉매제는 구 테스트 버전(ID < 10000)의 잔존 항목으로 현행 버전에서 획득할 수 없습니다. 공개 목록 및 검색에서 제외됩니다.',
  },
  subtitle: '총 {n}종 공개 촉매제 (기초 {base} · 진화 {evo})',
  infoSection: '촉매제 정보',
  shopCostLabel: '상점 가격',
  poolTiersLabel: '출현 계층 풀',
  evolutionTargetsLabel: '진화 대상',
  unlockTalentLabel: '해제 멤버십 특전',
  talentUnlockBadge: '특전 해제',
  allModes: '전체 단계',
  allTiers: '전체 계층',
  tierFilterLabel: '계층 풀',
  searchPlaceholder: '촉매제 이름, 요약 또는 ID 검색…',
  resultCount: '{shown} / {total}종 촉매제',
};

const GEM_DE: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Basis-Katalysator', 2: 'Entwickelter Katalysator', 3: 'Ungenutzt' },
  status: { active_pool: 'Aktiver Pool', unpooled_draft: 'Entwurf', legacy_cbt: 'CBT-Archiv' },
  shopCostLabel: 'Shop-Preis',
  poolTiersLabel: 'Ebenen-Pools',
  evolutionTargetsLabel: 'Entwickelt sich zu',
};

const GEM_ES: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Catalizador base', 2: 'Catalizador evolucionado', 3: 'Sin uso' },
  status: { active_pool: 'Pool activo', unpooled_draft: 'Borrador', legacy_cbt: 'Archivo CBT' },
  shopCostLabel: 'Precio',
  poolTiersLabel: 'Niveles disponibles',
  evolutionTargetsLabel: 'Evoluciona a',
};

const GEM_FR: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Catalyseur de base', 2: 'Catalyseur évolué', 3: 'Inutilisé' },
  status: { active_pool: 'Pool actif', unpooled_draft: 'Brouillon', legacy_cbt: 'Archive CBT' },
  shopCostLabel: 'Prix',
  poolTiersLabel: 'Étages disponibles',
  evolutionTargetsLabel: 'Évolue en',
};

const GEM_ID: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Katalis Dasar', 2: 'Katalis Evolusi', 3: 'Tidak Aktif' },
  status: { active_pool: 'Pool Aktif', unpooled_draft: 'Draf', legacy_cbt: 'Arsip CBT' },
  shopCostLabel: 'Harga Toko',
  poolTiersLabel: 'Pool Lantai',
  evolutionTargetsLabel: 'Berevolusi menjadi',
};

const GEM_PT: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Catalisador Base', 2: 'Catalisador Evoluído', 3: 'Não usado' },
  status: { active_pool: 'Pool ativo', unpooled_draft: 'Rascunho', legacy_cbt: 'Arquivo CBT' },
  shopCostLabel: 'Preço',
  poolTiersLabel: 'Andares disponíveis',
  evolutionTargetsLabel: 'Evolui para',
};

const GEM_RU: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'Базовый катализатор', 2: 'Улучшенный катализатор', 3: 'Не используется' },
  status: { active_pool: 'Активный пул', unpooled_draft: 'Черновик', legacy_cbt: 'Архив ЗБТ' },
  shopCostLabel: 'Цена в магазине',
  poolTiersLabel: 'Доступные этажи',
  evolutionTargetsLabel: 'Эволюционирует в',
};

const GEM_TH: GemLocalePack = {
  ...GEM_EN,
  mode: { 1: 'ตัวเร่งพื้นฐาน', 2: 'ตัวเร่งวิวัฒนาการ', 3: 'ไม่ได้ใช้งาน' },
  status: { active_pool: 'พูลปัจจุบัน', unpooled_draft: 'ฉบับร่าง', legacy_cbt: 'คลัง CBT' },
  shopCostLabel: 'ราคาในร้านค้า',
  poolTiersLabel: 'ชั้นที่ปรากฏ',
  evolutionTargetsLabel: 'วิวัฒนาการเป็น',
};

export const GEM_STRINGS: Record<Locale, GemLocalePack> = {
  zh: GEM_ZH,
  en: GEM_EN,
  ko: GEM_KO,
  zhtw: GEM_ZHTW,
  ja: GEM_JA,
  de: GEM_DE,
  es: GEM_ES,
  fr: GEM_FR,
  id: GEM_ID,
  pt: GEM_PT,
  ru: GEM_RU,
  th: GEM_TH,
};

const NEW_ZH: HotelNewLocalePack = {
  tiersTitle: '层级与掉落',
  tiersSubtitle: '三大旅馆层级 · 16 档难度参数 · 21 件启示 7 选 2 速查 · 12/13 步路线与步数成长曲线',
  tiersWingDesc: '三大主题层级词条、16 档难度与首通/60 精力激励、21 件启示自选池及 12/13 步路线成长曲线。',
  eventsTitle: '旅馆事件',
  eventsSubtitle: '40 个随机奇遇事件全 12 语分支剧本 · 支持双主角视角切换、交互推演与战斗选项敌波追溯',
  eventsWingDesc: '25 个通用事件与 15 个层级专属剧情奇遇，支持交互推演、全分支剧本与战斗波次查询。',
  rewardsTitle: '奖励与规则',
  rewardsSubtitle: '30 级赛季战令 · 双档每周报酬 · 刷本场次计算器 · 局内经济与 5 篇官方玩法说明',
  rewardsWingDesc: '30 级旅馆战令汇总、每周报酬双档表、刷本场次计算器、商店/复活经济配置与官方规则。',
  charactersWingDesc: '21 名角色旅馆主控补正、协战技独立倍率/召唤物/增益、机制差异审计与官方配队推荐。',
  blessingsWingDesc: '126 张公开实装礼宾卡（96 现行商店 + 30 角色专属），支持品质、流派体系与角色筛选。',
  gemsWingDesc: '78 枚现行主池催化剂（39 基础 + 39 进化），覆盖全元素动势标签、进化链与层级池。',
  relicsWingDesc: '28 件公开实装纪念品（25 现行商店 + 3 事件负面），含局内价格与会员特权解锁。',
  talentsWingDesc: '54 个会员特权天赋节点与依赖树拓扑（满点总计 2,700 旅馆印章，随时免费重置）。',
  hubQuickTiersTitle: '按层级直达',
  hubWorkflowEyebrow: '按攻略动线编排 · 八大馆区索引',
  hubStatsTiers: '主题层级',
  hubStatsEvents: '旅馆事件',
  hubStatsEpiphanies: '自选启示',
  hubStatsBpLevels: '战令等级',
  talentTotalCostLabel: '满点总消耗',
  talentUnlockEntryLabel: '解锁前置',
  talentFreeResetNote: '所有已激活的会员特权均可随时免费重置并全额返还旅馆印章。',
  talentUnlockRelicsLabel: '解锁纪念品',
  eventAllScope: '全部事件',
  eventCommonScope: '通用事件',
  eventFilterHasCost: '含代价',
  eventFilterHasFail: '成败双分支',
  eventFilterHasBattle: '触发战斗',
  eventSearchPlaceholder: '搜索事件名、剧情梗概、角色名或 ID…',
  eventResultCount: '共 {shown} / {total} 个事件',
  eventCommonLabel: '全层级通用',
  eventExclusiveLabel: '层级专属',
  eventTutorialNote: '注：新手教学引导变体（#100）与本事件文本及分支结构完全一致，仅作首局教学调度使用。',
  eventServerBoundaryTitle: '选项数值结算口径说明',
  eventServerBoundaryBody:
    '各选项的具体道具增减数量与成败检定概率由服务端实时结算，暂无公开精确数值；下方仅展示可确认的结构化信号（含代价、含结算效果组数、成败双分支及触发战斗的完整敌波配置）。',
  eventModeInteractive: '交互推演',
  eventModeFullTree: '全分支剧本',
  eventResetPlaythrough: '重新推演',
  eventProtagonistLabel: '主角称谓',
  eventProtagF: '雾宁（女）',
  eventProtagM: '海基（男）',
  eventBadgeHasCost: '含代价',
  eventBadgeEffectCount: '含结算效果 ×{n}',
  eventBadgeFailBranch: '成败双分支',
  eventBadgeBattle: '触发战斗',
  eventOutcomeSuccess: '检定成功分支',
  eventOutcomeFail: '检定失败分支',
  eventBattleWavesTitle: '触发战斗敌波配置',
  eventBattleWavePrefix: '第 {n} 波',
  eventBattleLevel: '基础 Lv.{lv}',
  eventEndOfBranch: '—— 本分支结束 ——',
  eventContinueBtn: '继续阅读',
  eventChoicePrompt: '请选择一个选项继续推演：',
  eventSpeakerNarrator: '旁白',
  eventLoadError: '多语事件文本加载失败，已保留当前语言显示。',
  eventNodesCount: '{n} 个节点',
  eventOptionsCount: '{n} 个选项',
  tierModifiersTitle: '层级战场词条',
  tierPlayerBuff: '我方机制',
  tierEnemyBuff: '敌方强化',
  tierFeaturedEnemies: '代表敌方阵容',
  tierExclusiveEvents: '层级专属奇遇（5 个）',
  tierRecommendedTeams: '官方推荐配队',
  tierViewTeams: '前往角色档案查看详细配队',
  tierCurrencyLabel: '局内货币',
  tierStaminaLabel: '住宿激励精力',
  tierGemSlotsLabel: '催化剂槽位',
  tierAssistSlotsLabel: '协战人数',
  tierUnlockCondLabel: '层级解锁条件',
  tierDiffTableTitle: '难度梯度与奖励表',
  colDifficulty: '难度',
  colRecLv: '推荐等级',
  colMonLv: '怪物等级',
  colMaxWl: '世界等级上限',
  colSteps: '步数',
  colExp: '战令经验',
  colSeals: '旅馆印章',
  colWeeklyScore: '每周积分',
  colFirstClear: '首通奖励',
  colOptional60: '60 精力激励',
  colChoose2: '启示自选',
  doubleBossBadge: '双首领',
  choose2Badge: '7 选 2',
  variableDropTag: '随机产出',
  epiphanyMatrixTitle: '21 件启示 · 三层级 7 选 2 速查矩阵',
  epiphanyMatrixSubtitle: '高难通关消耗 60 精力开启住宿激励时，可从对应层级的 7 件启示中任选 2 件；三层级互不重叠，共 21 件。',
  epiphanySearchPlaceholder: '搜索启示名称或主词条…',
  epiphanyAllTiers: '全部层级',
  epiphanyChooseNote: '高难自选 · 7 选 {n}',
  routesSectionTitle: '局内步数路线与事件图例',
  routesLegendTitle: '官方地图事件图例',
  routeTutorialLabel: '新手引导路线（8 步）',
  route12Label: '常规 12 步路线',
  route13Label: '高难 13 步双首领路线',
  routeStepPrefix: '第 {n} 步',
  scalingCurveTitle: '单局步数敌人属性成长曲线（Step 1 → 13）',
  scalingCurveSubtitle: '第 1 至 13 步敌人基础属性倍率变化；生命倍率跨越 1,620 倍（30% → 48,600%），采用对数纵轴展示。',
  scalingHp: '生命倍率',
  scalingAtk: '攻击倍率',
  scalingDef: '防御倍率',
  scalingNote: '第 5 步为首个精英关，第 12 步为首领关；13 步高难路线在第 13 步追加第二场首领战，HP 倍率跃升至 48,600%。',
  bpSectionTitle: '旅馆战令（30 级赛季奖励）',
  bpSubtitle: '满级共需 {exp} 旅馆经验（每级 100），累计可获得 450 反应釜晶体、260,000 盎司及旅馆限定头像框与名片。',
  bpTotalExp: '满级总经验',
  bpMaxLevel: '最高等级',
  bpLandmarkBadge: '里程碑',
  bpExpandAll: '展开 1–30 级完整表',
  bpCollapseAll: '收起完整等级表',
  bpColLevel: '等级',
  bpColExp: '所需经验',
  bpColRewards: '等级奖励',
  weeklySectionTitle: '每周报酬（双世界等级档位）',
  weeklySubtitle: '每周积分上限 3,000 分，按世界等级分为 1–3 级与 4 级及以上两档奖励。',
  weeklyWlRange: '世界等级 {min}–{max}',
  weeklyWlPlus: '世界等级 {min}+',
  weeklyColScore: '目标积分',
  weeklyColRewards: '档位奖励',
  weeklyTotalLabel: '每周满额合计',
  calcSectionTitle: '刷本场次速算器',
  calcSubtitle: '根据目标难度与当前进度，实时估算拿满每周报酬、打满 30 级战令与点满 54 节点天赋树所需通关场次。',
  calcDiffLabel: '目标难度档位',
  calcWlLabel: '当前世界等级',
  calcCurWeeklyLabel: '本周已获积分',
  calcCurBpLvLabel: '当前战令等级',
  calcCurSealsLabel: '已有/已投入印章',
  calcWeeklyRuns: '拿满每周 3,000 分还需',
  calcBpRuns: '升至 30 级战令还需',
  calcTalentRuns: '点满 2,700 印章天赋树还需',
  calcRunsUnit: '场',
  calcDoneLabel: '已达标',
  calcWlWarning: '注意：当前世界等级（WL {wl}）高于该难度上限（WL {max}），超出上限时该难度无法继续获取常规局外积分与印章！',
  calcSingleRunGain: '单场产出：战令经验 +{exp} · 旅馆印章 +{seals} · 每周积分 +{score}',
  economySectionTitle: '局内经济与战斗基础参数',
  econRefreshCosts: '商店刷新递增费用',
  econReviveCosts: '局内复活递增费用',
  econReviveHp: '复活回复生命比例',
  econInitState: '开局初始状态',
  econShopShelves: '商店货架槽位',
  econShopEarly: '前期商店',
  econShopLate: '后期商店',
  econMomentumScales: '动势基础系数',
  econExternalShopTitle: '局外旅馆凭证商店状态',
  econExternalShopInactive: '当前版本暂未开放（旅馆凭证 #31000005 兑换商店尚未实装）',
  rulesSectionTitle: '官方玩法说明（5 篇原文）',
  relatedSectionTitle: '关联系统与全站索引',
  relatedAchievements: '旅馆相关成就',
  relatedMail: '旅馆雀信',
  relatedCommissions: '旅馆引导委托',
  crossEquipHotelTitle: '希尔伯特旅馆 · 7 选 2 自选获取（5★）',
  crossEquipHotelHint: '通关「{tier}」高难并消耗 60 精力开启住宿激励时，可从该层级 7 件 5★ 启示池中自选 2 件获取（此奖励提供 5★ 规格）。',
  crossEnemyHotelTitle: '希尔伯特旅馆出没位置',
  crossEnemyTierRole: '层级代表敌人',
  crossEnemyEventRole: '事件战斗敌波',
  crossItemHotelTitle: '希尔伯特旅馆用途与出处',
  crossAchHotelTitle: '所属玩法模块 · 希尔伯特旅馆',
};

const NEW_EN: HotelNewLocalePack = {
  tiersTitle: 'Tiers & Drops',
  tiersSubtitle: '3 Hotel Tiers · 16 Difficulties · 21 Choose-2 Epiphanies Matrix · 12/13-Step Routes & Scaling Curve',
  tiersWingDesc: '3 themed tiers with battle modifiers, 16 difficulty tiers, 21 Choose-2 Epiphanies, routes, and scaling curve.',
  eventsTitle: 'Hotel Events',
  eventsSubtitle: '40 random encounter scripts in 12 languages · Protagonist switcher, interactive playthrough & battle waves',
  eventsWingDesc: '25 common encounters & 15 tier-exclusive stories with interactive playthrough, full branch trees, and battle waves.',
  rewardsTitle: 'Rewards & Rules',
  rewardsSubtitle: '30-Level Battle Pass · Weekly Credit Milestones · Run Calculator · Economy Config & 5 Official Guides',
  rewardsWingDesc: '30-level season pass, 2-tier weekly credits, run-count calculator, economy parameters, and 5 official rules.',
  charactersWingDesc: '21 character Hotel balance overrides, Assist Skill multipliers/summons/buffs, quirks audit & recommended teams.',
  blessingsWingDesc: '126 active Privilege Cards (96 shop + 30 character-exclusive) with quality, archetype & character filters.',
  gemsWingDesc: '78 active pool Catalysts (39 Base + 39 Evolved) with element tags, evolution chains & tier pools.',
  relicsWingDesc: '28 active Mementos (25 shop + 3 event negative) with shop costs and Member Privilege unlocks.',
  talentsWingDesc: '54 Member Privilege talent nodes & dependency tree (2,700 Seals total, free unlimited resets).',
  hubQuickTiersTitle: 'Jump to Tier',
  hubWorkflowEyebrow: 'WORKFLOW INDEX · EIGHT HOTEL WINGS',
  hubStatsTiers: 'Tiers',
  hubStatsEvents: 'Events',
  hubStatsEpiphanies: 'Choose-2 Epiphanies',
  hubStatsBpLevels: 'Pass Levels',
  talentTotalCostLabel: 'Full Tree Cost',
  talentUnlockEntryLabel: 'Prerequisite',
  talentFreeResetNote: 'All activated Member Privileges can be reset at any time for free with a 100% Seal refund.',
  talentUnlockRelicsLabel: 'Unlocks Memento',
  eventAllScope: 'All Events',
  eventCommonScope: 'Common Events',
  eventFilterHasCost: 'Has Cost',
  eventFilterHasFail: 'Success / Fail',
  eventFilterHasBattle: 'Triggers Battle',
  eventSearchPlaceholder: 'Search event title, synopsis, speaker, or ID…',
  eventResultCount: '{shown} / {total} Events',
  eventCommonLabel: 'All Tiers (Common)',
  eventExclusiveLabel: 'Tier Exclusive',
  eventTutorialNote: 'Note: The tutorial variant (#100) shares the exact same script and branches as this event and is only scheduled during the opening tutorial run.',
  eventServerBoundaryTitle: 'Server-Side Outcome Scope',
  eventServerBoundaryBody:
    'Exact item quantities, costs, and check odds for event options are resolved server-side and are not publicly exposed. Below we show all verified structural signals (cost flag, effect count, success/fail branching, and exact enemy waves for combat options).',
  eventModeInteractive: 'Interactive Playthrough',
  eventModeFullTree: 'Full Branch Script',
  eventResetPlaythrough: 'Restart',
  eventProtagonistLabel: 'Protagonist',
  eventProtagF: 'Munin (F)',
  eventProtagM: 'Hugin (M)',
  eventBadgeHasCost: 'Has Cost',
  eventBadgeEffectCount: 'Effects ×{n}',
  eventBadgeFailBranch: 'Success / Fail Branch',
  eventBadgeBattle: 'Triggers Battle',
  eventOutcomeSuccess: 'Success Branch',
  eventOutcomeFail: 'Failure Branch',
  eventBattleWavesTitle: 'Triggered Battle Enemy Waves',
  eventBattleWavePrefix: 'Wave {n}',
  eventBattleLevel: 'Base Lv.{lv}',
  eventEndOfBranch: '— End of Branch —',
  eventContinueBtn: 'Continue',
  eventChoicePrompt: 'Choose an option to proceed:',
  eventSpeakerNarrator: 'Narration',
  eventLoadError: 'Failed to load localized event text; keeping current text.',
  eventNodesCount: '{n} nodes',
  eventOptionsCount: '{n} choices',
  tierModifiersTitle: 'Tier Battlefield Modifiers',
  tierPlayerBuff: 'Ally Mechanic',
  tierEnemyBuff: 'Enemy Enhancement',
  tierFeaturedEnemies: 'Featured Enemies',
  tierExclusiveEvents: 'Tier-Exclusive Events (5)',
  tierRecommendedTeams: 'Recommended Teams',
  tierViewTeams: 'View Detailed Teams in Character Archive',
  tierCurrencyLabel: 'In-Run Currency',
  tierStaminaLabel: 'Bonus Reward Stamina',
  tierGemSlotsLabel: 'Catalyst Slots',
  tierAssistSlotsLabel: 'Assist Slots',
  tierUnlockCondLabel: 'Unlock Condition',
  tierDiffTableTitle: 'Difficulty Tiers & Rewards',
  colDifficulty: 'Diff',
  colRecLv: 'Rec. Lv',
  colMonLv: 'Enemy Lv',
  colMaxWl: 'Max WL',
  colSteps: 'Steps',
  colExp: 'Pass EXP',
  colSeals: 'Seals',
  colWeeklyScore: 'Weekly Pts',
  colFirstClear: 'First Clear',
  colOptional60: '60-Stamina Bonus',
  colChoose2: 'Epiphany Pick',
  doubleBossBadge: '2× Boss',
  choose2Badge: 'Pick 2 / 7',
  variableDropTag: 'Variable',
  epiphanyMatrixTitle: '21 Epiphanies · Cross-Tier Pick-2-of-7 Matrix',
  epiphanyMatrixSubtitle: 'Spending 60 Stamina on high-difficulty clears lets you pick 2 of 7 Epiphanies from that tier’s exclusive pool (21 unique total across 3 tiers).',
  epiphanySearchPlaceholder: 'Search Epiphany name or main stat…',
  epiphanyAllTiers: 'All Tiers',
  epiphanyChooseNote: 'High-Diff Pick {n} of 7',
  routesSectionTitle: 'Run Step Routes & Map Node Legend',
  routesLegendTitle: 'Official Map Node Legend',
  routeTutorialLabel: 'Tutorial Route (8 Steps)',
  route12Label: 'Standard 12-Step Route',
  route13Label: 'High-Diff 13-Step Double-Boss Route',
  routeStepPrefix: 'Step {n}',
  scalingCurveTitle: 'Enemy Stat Scaling by Step (Step 1 → 13)',
  scalingCurveSubtitle: 'Enemy base stat multipliers from Step 1 to Step 13. HP spans 1,620× (30% → 48,600%) and is plotted on a logarithmic Y-axis.',
  scalingHp: 'HP Scale',
  scalingAtk: 'ATK Scale',
  scalingDef: 'DEF Scale',
  scalingNote: 'Step 5 is the first Elite fight and Step 12 is the Boss; 13-step routes add a second Boss at Step 13 where HP jumps to 48,600%.',
  bpSectionTitle: 'Hotel Season Pass (30 Levels)',
  bpSubtitle: 'Requires {exp} Hotel EXP total (100 per level) for 450 Reactor Crystals, 260,000 Ounces, and exclusive frame & profile card.',
  bpTotalExp: 'Total EXP',
  bpMaxLevel: 'Max Level',
  bpLandmarkBadge: 'Milestone',
  bpExpandAll: 'Show All Levels 1–30',
  bpCollapseAll: 'Collapse Level Table',
  bpColLevel: 'Lv.',
  bpColExp: 'EXP Needed',
  bpColRewards: 'Rewards',
  weeklySectionTitle: 'Weekly Rewards (2 World Level Brackets)',
  weeklySubtitle: 'Weekly cap is 3,000 points, split into World Level 1–3 and World Level 4+ reward brackets.',
  weeklyWlRange: 'World Level {min}–{max}',
  weeklyWlPlus: 'World Level {min}+',
  weeklyColScore: 'Target Score',
  weeklyColRewards: 'Rewards',
  weeklyTotalLabel: 'Weekly Total',
  calcSectionTitle: 'Run Count Calculator',
  calcSubtitle: 'Estimate runs needed to cap Weekly Rewards, finish Lv.30 Pass, and max all 54 Privilege nodes.',
  calcDiffLabel: 'Target Difficulty',
  calcWlLabel: 'Current World Level',
  calcCurWeeklyLabel: 'Current Weekly Score',
  calcCurBpLvLabel: 'Current Pass Level',
  calcCurSealsLabel: 'Owned / Spent Seals',
  calcWeeklyRuns: 'Runs to 3,000 Weekly Pts',
  calcBpRuns: 'Runs to Lv.30 Pass',
  calcTalentRuns: 'Runs to 2,700 Seals (Full Tree)',
  calcRunsUnit: 'runs',
  calcDoneLabel: 'Completed',
  calcWlWarning: 'Warning: Your World Level (WL {wl}) exceeds this difficulty’s World Level cap (WL {max}); meta points & seals are capped out here.',
  calcSingleRunGain: 'Per Clear: Pass EXP +{exp} · Seals +{seals} · Weekly Pts +{score}',
  economySectionTitle: 'In-Run Economy & Combat Parameters',
  econRefreshCosts: 'Shop Refresh Escalation',
  econReviveCosts: 'Revive Cost Escalation',
  econReviveHp: 'Revive HP Restore',
  econInitState: 'Run Starting State',
  econShopShelves: 'Shop Shelf Slots',
  econShopEarly: 'Early Shop',
  econShopLate: 'Late Shop',
  econMomentumScales: 'Momentum Base Scales',
  econExternalShopTitle: 'External Voucher Shop Status',
  econExternalShopInactive: 'Not yet active in the current release (Voucher #31000005 exchange shop not yet available)',
  rulesSectionTitle: 'Official Rules & Guides (5 Articles)',
  relatedSectionTitle: 'Related Systems & Cross-Links',
  relatedAchievements: 'Hotel Achievements',
  relatedMail: 'Sparrow Mail',
  relatedCommissions: 'Intro Commissions',
  crossEquipHotelTitle: 'Hilbert’s Hotel · Pick-2-of-7 Drop (5★)',
  crossEquipHotelHint: 'Available as a 5★ variant in {tier} high-difficulty 60-Stamina bonus reward (choose 2 of 7 Epiphanies).',
  crossEnemyHotelTitle: 'Hilbert’s Hotel Appearances',
  crossEnemyTierRole: 'Featured Tier Enemy',
  crossEnemyEventRole: 'Event Combat Wave',
  crossItemHotelTitle: 'Hilbert’s Hotel Usage & Source',
  crossAchHotelTitle: 'Related Mode · Hilbert’s Hotel',
};

const NEW_ZHTW: HotelNewLocalePack = {
  ...NEW_ZH,
  tiersTitle: '層級與掉落',
  tiersSubtitle: '三大旅館層級 · 16 檔難度參數 · 21 件啟示 7 選 2 速查 · 12/13 步路線與步數成長曲線',
  tiersWingDesc: '三大主題層級詞條、16 檔難度與首通/60 精力激勵、21 件啟示自選池及 12/13 步路線成長曲線。',
  eventsTitle: '旅館事件',
  eventsSubtitle: '40 個隨機奇遇事件全 12 語分支劇本 · 支援雙主角視角切換、互動推演與戰鬥選項敵波追溯',
  eventsWingDesc: '25 個通用事件與 15 個層級專屬劇情奇遇，支援互動推演、全分支劇本與戰鬥波次查詢。',
  rewardsTitle: '獎勵與規則',
  rewardsSubtitle: '30 級賽季戰令 · 雙檔每週報酬 · 刷本場次計算機 · 局內經濟與 5 篇官方玩法說明',
  rewardsWingDesc: '30 級旅館戰令匯總、每週報酬雙檔表、刷本場次計算機、商店/復活經濟配置與官方規則。',
  charactersWingDesc: '21 名角色旅館主控補正、協戰技獨立倍率/召喚物/增益、機制差異稽核與官方配隊推薦。',
  blessingsWingDesc: '126 張公開實裝禮賓卡（96 現行商店 + 30 角色專屬），支援品質、流派體系與角色篩選。',
  gemsWingDesc: '78 枚現行主池催化劑（39 基礎 + 39 進化），涵蓋全元素動勢標籤、進化鏈與層級池。',
  relicsWingDesc: '28 件公開實裝紀念品（25 現行商店 + 3 事件負面），含局內價格與會員特權解鎖。',
  talentsWingDesc: '54 個會員特權天賦節點與依賴樹拓撲（滿點總計 2,700 旅館印章，隨時免費重置）。',
  hubQuickTiersTitle: '按層級直達',
  hubWorkflowEyebrow: '按攻略動線編排 · 八大館區索引',
  hubStatsTiers: '主題層級',
  hubStatsEvents: '旅館事件',
  hubStatsEpiphanies: '自選啟示',
  hubStatsBpLevels: '戰令等級',
  talentTotalCostLabel: '滿點總消耗',
  talentUnlockEntryLabel: '解鎖前置',
  talentFreeResetNote: '所有已啟用的會員特權均可隨時免費重置並全額返還旅館印章。',
  talentUnlockRelicsLabel: '解鎖紀念品',
  eventAllScope: '全部事件',
  eventCommonScope: '通用事件',
  eventFilterHasCost: '含代價',
  eventFilterHasFail: '成敗雙分支',
  eventFilterHasBattle: '觸發戰鬥',
  eventSearchPlaceholder: '搜尋事件名、劇情梗概、角色名或 ID…',
  eventResultCount: '共 {shown} / {total} 個事件',
  eventCommonLabel: '全層級通用',
  eventExclusiveLabel: '層級專屬',
  eventTutorialNote: '註：新手教學引導變體（#100）與本事件文本及分支結構完全一致，僅作首局教學調度使用。',
  eventServerBoundaryTitle: '選項數值結算口徑說明',
  eventServerBoundaryBody:
    '各選項的具體道具增減數量與成敗檢定機率由伺服器即時結算，暫無公開精確數值；下方僅展示可確認的結構化訊號（含代價、含結算效果組數、成敗雙分支及觸發戰鬥的完整敵波配置）。',
  eventModeInteractive: '互動推演',
  eventModeFullTree: '全分支劇本',
  eventResetPlaythrough: '重新推演',
  eventProtagonistLabel: '主角稱謂',
  eventProtagF: '霧寧（女）',
  eventProtagM: '海基（男）',
  eventBadgeHasCost: '含代價',
  eventBadgeEffectCount: '含結算效果 ×{n}',
  eventBadgeFailBranch: '成敗雙分支',
  eventBadgeBattle: '觸發戰鬥',
  eventOutcomeSuccess: '檢定成功分支',
  eventOutcomeFail: '檢定失敗分支',
  eventBattleWavesTitle: '觸發戰鬥敵波配置',
  eventBattleWavePrefix: '第 {n} 波',
  eventBattleLevel: '基礎 Lv.{lv}',
  eventEndOfBranch: '—— 本分支結束 ——',
  eventContinueBtn: '繼續閱讀',
  eventChoicePrompt: '請選擇一個選項繼續推演：',
  eventSpeakerNarrator: '旁白',
  eventLoadError: '多語事件文本載入失敗，已保留目前語言顯示。',
  eventNodesCount: '{n} 個節點',
  eventOptionsCount: '{n} 個選項',
  tierModifiersTitle: '層級戰場詞條',
  tierPlayerBuff: '我方機制',
  tierEnemyBuff: '敵方強化',
  tierFeaturedEnemies: '代表敵方陣容',
  tierExclusiveEvents: '層級專屬奇遇（5 個）',
  tierRecommendedTeams: '官方推薦配隊',
  tierViewTeams: '前往角色檔案查看詳細配隊',
  tierCurrencyLabel: '局內貨幣',
  tierStaminaLabel: '住宿激勵精力',
  tierGemSlotsLabel: '催化劑槽位',
  tierAssistSlotsLabel: '協戰人數',
  tierUnlockCondLabel: '層級解鎖條件',
  tierDiffTableTitle: '難度梯度與獎勵表',
  colDifficulty: '難度',
  colRecLv: '推薦等級',
  colMonLv: '怪物等級',
  colMaxWl: '世界等級上限',
  colSteps: '步數',
  colExp: '戰令經驗',
  colSeals: '旅館印章',
  colWeeklyScore: '每週積分',
  colFirstClear: '首通獎勵',
  colOptional60: '60 精力激勵',
  colChoose2: '啟示自選',
  doubleBossBadge: '雙首領',
  choose2Badge: '7 選 2',
  variableDropTag: '隨機產出',
  epiphanyMatrixTitle: '21 件啟示 · 三層級 7 選 2 速查矩陣',
  epiphanyMatrixSubtitle: '高難通關消耗 60 精力開啟住宿激勵時，可從對應層級的 7 件啟示中任選 2 件；三層級互不重疊，共 21 件。',
  epiphanySearchPlaceholder: '搜尋啟示名稱或主詞條…',
  epiphanyAllTiers: '全部層級',
  epiphanyChooseNote: '高難自選 · 7 選 {n}',
  routesSectionTitle: '局內步數路線與事件圖例',
  routesLegendTitle: '官方地圖事件圖例',
  routeTutorialLabel: '新手引導路線（8 步）',
  route12Label: '常規 12 步路線',
  route13Label: '高難 13 步雙首領路線',
  routeStepPrefix: '第 {n} 步',
  scalingCurveTitle: '單局步數敵人屬性成長曲線（Step 1 → 13）',
  scalingCurveSubtitle: '第 1 至 13 步敵人基礎屬性倍率變化；生命倍率跨越 1,620 倍（30% → 48,600%），採用對數縱軸展示。',
  scalingHp: '生命倍率',
  scalingAtk: '攻擊倍率',
  scalingDef: '防禦倍率',
  scalingNote: '第 5 步為首個菁英關，第 12 步為首領關；13 步高難路線在第 13 步追加第二場首領戰，HP 倍率躍升至 48,600%。',
  bpSectionTitle: '旅館戰令（30 級賽季獎勵）',
  bpSubtitle: '滿級共需 {exp} 旅館經驗（每級 100），累計可獲得 450 反應釜晶體、260,000 盎司及旅館限定頭像框與名片。',
  bpTotalExp: '滿級總經驗',
  bpMaxLevel: '最高等級',
  bpLandmarkBadge: '里程碑',
  bpExpandAll: '展開 1–30 級完整表',
  bpCollapseAll: '收合完整等級表',
  bpColLevel: '等級',
  bpColExp: '所需經驗',
  bpColRewards: '等級獎勵',
  weeklySectionTitle: '每週報酬（雙世界等級檔位）',
  weeklySubtitle: '每週積分上限 3,000 分，按世界等級分為 1–3 級與 4 級及以上兩檔獎勵。',
  weeklyWlRange: '世界等級 {min}–{max}',
  weeklyWlPlus: '世界等級 {min}+',
  weeklyColScore: '目標積分',
  weeklyColRewards: '檔位獎勵',
  weeklyTotalLabel: '每週滿額合計',
  calcSectionTitle: '刷本場次速算器',
  calcSubtitle: '依目標難度與目前進度，即時估算拿滿每週報酬、打滿 30 級戰令與點滿 54 節點天賦樹所需通關場次。',
  calcDiffLabel: '目標難度檔位',
  calcWlLabel: '目前世界等級',
  calcCurWeeklyLabel: '本週已獲積分',
  calcCurBpLvLabel: '目前戰令等級',
  calcCurSealsLabel: '已有/已投入印章',
  calcWeeklyRuns: '拿滿每週 3,000 分還需',
  calcBpRuns: '升至 30 級戰令還需',
  calcTalentRuns: '點滿 2,700 印章天賦樹還需',
  calcRunsUnit: '場',
  calcDoneLabel: '已達標',
  calcWlWarning: '注意：目前世界等級（WL {wl}）高於該難度上限（WL {max}），超出上限時該難度無法繼續取得常規局外積分與印章！',
  calcSingleRunGain: '單場產出：戰令經驗 +{exp} · 旅館印章 +{seals} · 每週積分 +{score}',
  economySectionTitle: '局內經濟與戰鬥基礎參數',
  econRefreshCosts: '商店刷新遞增費用',
  econReviveCosts: '局內復活遞增費用',
  econReviveHp: '復活回復生命比例',
  econInitState: '開局初始狀態',
  econShopShelves: '商店貨架槽位',
  econShopEarly: '前期商店',
  econShopLate: '後期商店',
  econMomentumScales: '動勢基礎係數',
  econExternalShopTitle: '局外旅館憑證商店狀態',
  econExternalShopInactive: '目前版本暫未開放（旅館憑證 #31000005 兌換商店尚未實裝）',
  rulesSectionTitle: '官方玩法說明（5 篇原文）',
  relatedSectionTitle: '關聯系統與全站索引',
  relatedAchievements: '旅館相關成就',
  relatedMail: '旅館雀信',
  relatedCommissions: '旅館引導委託',
  crossEquipHotelTitle: '希爾伯特旅館 · 7 選 2 自選取得（5★）',
  crossEquipHotelHint: '通關「{tier}」高難並消耗 60 精力開啟住宿激勵時，可從該層級 7 件 5★ 啟示池中自選 2 件取得（此獎勵提供 5★ 規格）。',
  crossEnemyHotelTitle: '希爾伯特旅館出沒位置',
  crossEnemyTierRole: '層級代表敵人',
  crossEnemyEventRole: '事件戰鬥敵波',
  crossItemHotelTitle: '希爾伯特旅館用途與出處',
  crossAchHotelTitle: '所屬玩法模組 · 希爾伯特旅館',
};

const NEW_JA: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: '階層とドロップ',
  tiersSubtitle: '3つのホテル階層・16難易度・21種啓示の7選2一覧・12/13ステップ経路と成長曲線',
  tiersWingDesc: '3テーマ階層のバフ/デバフ、16難易度と報酬、21種啓示の選択プール、経路と敵成長曲線。',
  eventsTitle: 'ホテルイベント',
  eventsSubtitle: '全40種のランダムイベント12言語分岐スクリプト・主人公切替・対話シミュレーション・戦闘敵構成',
  eventsWingDesc: '汎用25種＋階層専用15種のランダムイベント。対話シミュレーションと全分岐・戦闘波次を収録。',
  rewardsTitle: '報酬とルール',
  rewardsSubtitle: '30段階シーズンパス・週間報酬2区分・周回数計算機・局内経済と公式ルール5篇',
  rewardsWingDesc: '30段階シーズンパス、週間報酬2区分、周回数計算機、ショップ/蘇生コストと公式説明5篇。',
  charactersWingDesc: '21キャラのホテル専用補正、協戦スキル倍率・召喚物・バフ、挙動差異と公式おすすめ編成。',
  blessingsWingDesc: '公開VIPカード全126枚（ショップ96＋キャラ専用30）。品質・流派・キャラ別フィルタ対応。',
  gemsWingDesc: '現行プール触媒全78種（基礎39＋進化39）。元素タグ・進化ルート・階層プール対応。',
  relicsWingDesc: '公開記念品全28種（ショップ25＋イベント負面3）。ショップ価格・特典解放を掲載。',
  talentsWingDesc: 'メンバー特典ツリー全54ノード（全解放にホテル印章2,700個・いつでも無料リセット可）。',
  hubQuickTiersTitle: '階層へ直接移動',
  hubWorkflowEyebrow: '攻略導線別インデックス · 8ウィング',
  hubStatsTiers: 'テーマ階層',
  hubStatsEvents: 'イベント',
  hubStatsEpiphanies: '選択啓示',
  hubStatsBpLevels: 'パス段階',
  talentTotalCostLabel: '全解放合計コスト',
  talentUnlockEntryLabel: '解放条件',
  talentFreeResetNote: '解放済みのメンバー特典はいつでも無料でリセットでき、印章は全額返還されます。',
  talentUnlockRelicsLabel: '解放される記念品',
  eventAllScope: 'すべて',
  eventCommonScope: '汎用イベント',
  eventFilterHasCost: 'コストあり',
  eventFilterHasFail: '成否分岐',
  eventFilterHasBattle: '戦闘発生',
  eventSearchPlaceholder: 'イベント名・あらすじ・登場人物・ID で検索…',
  eventResultCount: '{shown} / {total} 件のイベント',
  eventCommonLabel: '全階層共通',
  eventExclusiveLabel: '階層専用',
  eventTutorialNote: '注：チュートリアル版（#100）は本イベントと同一テキスト・分岐構成です。',
  eventServerBoundaryTitle: '選択肢の数値判定について',
  eventServerBoundaryBody:
    '各選択肢の具体的な増減量や成否確率はサーバー側で判定されるため、正確な数値は公開されていません。下表では確認可能な構造化シグナル（コスト有無、効果数、成否分岐、戦闘敵波次）のみを表示しています。',
  eventModeInteractive: '対話シミュレート',
  eventModeFullTree: '全分岐スクリプト',
  eventResetPlaythrough: '最初から再生',
  eventProtagonistLabel: '主人公呼称',
  eventProtagF: 'ムニン（女）',
  eventProtagM: 'フギン（男）',
  eventBadgeHasCost: 'コストあり',
  eventBadgeEffectCount: '効果 ×{n}',
  eventBadgeFailBranch: '成否分岐',
  eventBadgeBattle: '戦闘発生',
  eventOutcomeSuccess: '成功ルート',
  eventOutcomeFail: '失敗ルート',
  eventBattleWavesTitle: '発生する戦闘ウェーブ',
  eventBattleWavePrefix: 'Wave {n}',
  eventBattleLevel: '基礎 Lv.{lv}',
  eventEndOfBranch: '— この分岐は終了 —',
  eventContinueBtn: '次へ進む',
  eventChoicePrompt: '選択肢を選んで進行：',
  eventSpeakerNarrator: 'ナレーション',
  tierModifiersTitle: '階層戦場効果',
  tierPlayerBuff: '味方ギミック',
  tierEnemyBuff: '敵強化',
  tierFeaturedEnemies: '主な登場敵',
  tierExclusiveEvents: '階層専用イベント（5件）',
  tierRecommendedTeams: '公式おすすめ編成',
  tierViewTeams: 'キャラアーカイブで詳細編成を見る',
  tierDiffTableTitle: '難易度一覧と報酬',
  colDifficulty: '難易度',
  colRecLv: '推奨Lv',
  colMonLv: '敵Lv',
  colMaxWl: '最大世界Lv',
  colSteps: 'ステップ',
  colExp: 'パスEXP',
  colSeals: '印章',
  colWeeklyScore: '週間Pt',
  colFirstClear: '初回報酬',
  colOptional60: 'スタミナ60報酬',
  colChoose2: '啓示選択',
  doubleBossBadge: 'ボス2連戦',
  choose2Badge: '7選2',
  variableDropTag: '変動',
  epiphanyMatrixTitle: '21種啓示・3階層 7選2 速見表',
  epiphanyAllTiers: '全階層',
  routesSectionTitle: 'ステップ経路とマップアイコン凡例',
  routesLegendTitle: '公式マップノード凡例',
  scalingCurveTitle: 'ステップ別敵ステータス倍率曲線（Step 1 → 13）',
  bpSectionTitle: 'ホテルシーズンパス（全30段階）',
  weeklySectionTitle: '週間報酬（世界レベル2区分）',
  calcSectionTitle: '周回数計算機',
  calcRunsUnit: '周',
  calcDoneLabel: '達成済み',
  economySectionTitle: '局内経済・基礎パラメータ',
  rulesSectionTitle: '公式遊び方説明（全5篇）',
  relatedSectionTitle: '関連システム',
  relatedAchievements: '関連実績',
  relatedMail: '関連伝書鳩',
  relatedCommissions: '関連依頼',
  crossEquipHotelTitle: 'ヒルベルトホテル・7選2選択ドロップ（★5）',
  crossEquipHotelHint: '「{tier}」高難度クリア後にスタミナ60報酬を開放すると、★5啓示7種プールから2種を選択獲得できます（★5仕様を提供）。',
  crossEnemyHotelTitle: 'ヒルベルトホテル出現箇所',
  crossItemHotelTitle: 'ヒルベルトホテル用途・入手先',
  crossAchHotelTitle: '関連コンテンツ・ヒルベルトホテル',
};

const NEW_KO: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: '계층 및 드롭',
  tiersSubtitle: '3개 호텔 계층 · 16단계 난이도 · 21종 계시 7택2 표 · 12/13단계 경로 및 성장 곡선',
  tiersWingDesc: '3개 테마 계층 규칙, 16개 난이도 보상, 21종 계시 선택 풀, 단계별 경로와 적 성장 곡선.',
  eventsTitle: '호텔 이벤트',
  eventsSubtitle: '랜덤 이벤트 40종 12개 언어 분기 스크립트 · 주인공 전환 · 대화 시뮬레이션 · 전투 웨이브 추적',
  eventsWingDesc: '공용 25종과 계층 전용 15종 이벤트. 대화 시뮬레이션, 전체 분기 및 전투 웨이브 제공.',
  rewardsTitle: '보상 및 규칙',
  rewardsSubtitle: '30레벨 시즌 패스 · 주간 보상 2구간 · 클리어 횟수 계산기 · 경제 설정 및 공식 규칙 5편',
  rewardsWingDesc: '30레벨 시즌 패스, 주간 보상 2구간, 클리어 계산기, 상점/부활 비용 및 공식 규칙.',
  charactersWingDesc: '21명 캐릭터 호텔 보정, 협공 스킬 배율/소환물/버프, 메커니즘 감사 및 공식 추천 파티.',
  blessingsWingDesc: '공개 컨시어지 카드 126장(상점 96 + 캐릭터 전용 30). 품질·유파·캐릭터 필터 지원.',
  gemsWingDesc: '현행 풀 촉매제 78종(기초 39 + 진화 39). 원소 태그, 진화 경로 및 계층 풀 지원.',
  relicsWingDesc: '공개 기념품 28종(상점 25 + 이벤트 부정 3). 상점 가격 및 멤버십 특전 해제 정보.',
  talentsWingDesc: '멤버십 특전 노드 54개 트리(총 2,700 인장 필요, 언제든 무료 초기화 가능).',
  hubQuickTiersTitle: '계층 바로가기',
  hubWorkflowEyebrow: '공략 동선별 8대 구역 색인',
  hubStatsTiers: '테마 계층',
  hubStatsEvents: '이벤트',
  hubStatsEpiphanies: '선택 계시',
  hubStatsBpLevels: '패스 레벨',
  talentTotalCostLabel: '전체 해제 비용',
  talentUnlockEntryLabel: '해제 조건',
  talentFreeResetNote: '활성화된 모든 멤버십 특전은 언제든 무료로 초기화하고 인장을 전액 돌려받을 수 있습니다.',
  talentUnlockRelicsLabel: '해제 기념품',
  eventAllScope: '전체 이벤트',
  eventCommonScope: '공용 이벤트',
  eventFilterHasCost: '대가 있음',
  eventFilterHasFail: '성패 분기',
  eventFilterHasBattle: '전투 발생',
  eventSearchPlaceholder: '이벤트 이름, 줄거리, 화자 또는 ID 검색…',
  eventResultCount: '{shown} / {total}개 이벤트',
  eventCommonLabel: '전 계층 공용',
  eventExclusiveLabel: '계층 전용',
  eventModeInteractive: '대화 시뮬레이션',
  eventModeFullTree: '전체 분기 스크립트',
  eventResetPlaythrough: '처음부터',
  eventProtagonistLabel: '주인공 호칭',
  eventProtagF: '무닌 (여)',
  eventProtagM: '후긴 (남)',
  eventBadgeHasCost: '대가 있음',
  eventBadgeEffectCount: '효과 ×{n}',
  eventBadgeFailBranch: '성패 분기',
  eventBadgeBattle: '전투 발생',
  eventOutcomeSuccess: '성공 분기',
  eventOutcomeFail: '실패 분기',
  eventBattleWavesTitle: '발생 전투 웨이브',
  eventContinueBtn: '계속 읽기',
  tierModifiersTitle: '계층 전장 효과',
  tierFeaturedEnemies: '대표 적 구성',
  tierExclusiveEvents: '계층 전용 이벤트 (5종)',
  tierRecommendedTeams: '추천 파티',
  tierDiffTableTitle: '난이도 및 보상표',
  epiphanyMatrixTitle: '21종 계시 · 3계층 7택2 일람',
  routesSectionTitle: '단계별 경로 및 맵 범례',
  scalingCurveTitle: '단계별 적 능력치 성장 곡선 (Step 1 → 13)',
  bpSectionTitle: '호텔 시즌 패스 (30레벨)',
  weeklySectionTitle: '주간 보상 (세계 레벨 2구간)',
  calcSectionTitle: '클리어 횟수 계산기',
  calcRunsUnit: '회',
  calcDoneLabel: '달성 완료',
  economySectionTitle: '내부 경제 및 전투 기초 수치',
  rulesSectionTitle: '공식 규칙 안내 (5편)',
  relatedSectionTitle: '연관 시스템',
  relatedAchievements: '관련 업적',
  relatedMail: '관련 전서구',
  relatedCommissions: '관련 의뢰',
  crossEquipHotelTitle: '힐베르트 호텔 · 7택2 선택 획득 (5★)',
  crossEquipHotelHint: '「{tier}」 고난도 클리어 후 기력 60 보상을 개방하면 해당 계층의 5★ 깨달음 7종 중 2종을 선택 획득할 수 있습니다(5★ 사양 제공).',
  crossEnemyHotelTitle: '힐베르트 호텔 출현 위치',
  crossItemHotelTitle: '힐베르트 호텔 용도 및 출처',
  crossAchHotelTitle: '소속 콘텐츠 · 힐베르트 호텔',
};

const NEW_DE: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Ebenen & Beute',
  eventsTitle: 'Hotel-Ereignisse',
  rewardsTitle: 'Belohnungen & Regeln',
  hubQuickTiersTitle: 'Direkt zur Ebene',
  eventAllScope: 'Alle Ereignisse',
  eventCommonScope: 'Allgemein',
  eventModeInteractive: 'Interaktiv',
  eventModeFullTree: 'Vollständiges Skript',
  bpSectionTitle: 'Hotel-Saisonpass (30 Stufen)',
  weeklySectionTitle: 'Wöchentliche Belohnungen',
  calcSectionTitle: 'Durchlauf-Rechner',
  rulesSectionTitle: 'Offizielle Regeln (5 Artikel)',
  crossEquipHotelTitle: 'Hilberts Hotel · 2-aus-7-Auswahl (5★)',
  crossEquipHotelHint: 'Als 5★-Variante in der 60-Vitalität-Bonusbelohnung von „{tier}“ verfügbar (2 von 7 Epiphanien frei wählbar).',
};

const NEW_ES: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Niveles y botín',
  eventsTitle: 'Eventos del Hotel',
  rewardsTitle: 'Recompensas y reglas',
  hubQuickTiersTitle: 'Ir al nivel',
  eventAllScope: 'Todos',
  eventCommonScope: 'Comunes',
  eventModeInteractive: 'Interactivo',
  eventModeFullTree: 'Guion completo',
  bpSectionTitle: 'Pase del Hotel (30 niveles)',
  weeklySectionTitle: 'Recompensas semanales',
  calcSectionTitle: 'Calculadora de partidas',
  rulesSectionTitle: 'Reglas oficiales (5 artículos)',
  crossEquipHotelTitle: 'Hotel de Hilbert · Selección 2 de 7 (5★)',
  crossEquipHotelHint: 'Disponible como variante 5★ en la recompensa de 60 vitalidad de «{tier}» (elige 2 de 7 epifanías).',
};

const NEW_FR: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Étages & Butin',
  eventsTitle: 'Événements de l’hôtel',
  rewardsTitle: 'Récompenses & Règles',
  hubQuickTiersTitle: 'Aller à l’étage',
  eventAllScope: 'Tous',
  eventCommonScope: 'Communs',
  eventModeInteractive: 'Interactif',
  eventModeFullTree: 'Script complet',
  bpSectionTitle: 'Passe de l’hôtel (30 niveaux)',
  weeklySectionTitle: 'Récompenses hebdomadaires',
  calcSectionTitle: 'Calculateur de parties',
  rulesSectionTitle: 'Règles officielles (5 articles)',
  crossEquipHotelTitle: 'Hôtel de Hilbert · Choix 2 parmi 7 (5★)',
  crossEquipHotelHint: 'Disponible en variante 5★ dans le bonus de 60 vitalité de « {tier} » (2 épiphanies au choix parmi 7).',
};

const NEW_ID: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Lantai & Drop',
  eventsTitle: 'Event Hotel',
  rewardsTitle: 'Hadiah & Aturan',
  hubQuickTiersTitle: 'Pilih Lantai',
  eventAllScope: 'Semua Event',
  eventCommonScope: 'Umum',
  bpSectionTitle: 'Hotel Season Pass (30 Level)',
  weeklySectionTitle: 'Hadiah Mingguan',
  calcSectionTitle: 'Kalkulator Run',
  rulesSectionTitle: 'Aturan Resmi (5 Artikel)',
  crossEquipHotelTitle: 'Hotel Hilbert · Pilih 2 dari 7 (5★)',
  crossEquipHotelHint: 'Tersedia sebagai varian 5★ pada bonus 60 Stamina kesulitan tinggi «{tier}» (pilih 2 dari 7 Epiphany).',
};

const NEW_PT: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Andares e Recompensas',
  eventsTitle: 'Eventos do Hotel',
  rewardsTitle: 'Recompensas e Regras',
  hubQuickTiersTitle: 'Ir para o Andar',
  eventAllScope: 'Todos',
  eventCommonScope: 'Comuns',
  bpSectionTitle: 'Passe do Hotel (30 níveis)',
  weeklySectionTitle: 'Recompensas Semanais',
  calcSectionTitle: 'Calculadora de Partidas',
  rulesSectionTitle: 'Regras Oficiais (5 artigos)',
  crossEquipHotelTitle: 'Hotel de Hilbert · Escolha 2 de 7 (5★)',
  crossEquipHotelHint: 'Disponível como variante 5★ no bônus de 60 vitalidade de «{tier}» (escolha 2 de 7 epifanias).',
};

const NEW_RU: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'Этажи и награды',
  eventsTitle: 'События отеля',
  rewardsTitle: 'Награды и правила',
  hubQuickTiersTitle: 'Перейти к этажу',
  eventAllScope: 'Все события',
  eventCommonScope: 'Общие',
  eventModeInteractive: 'Интерактивный режим',
  eventModeFullTree: 'Полный сценарий',
  bpSectionTitle: 'Сезонный пропуск отеля (30 ур.)',
  weeklySectionTitle: 'Еженедельные награды',
  calcSectionTitle: 'Калькулятор забегов',
  rulesSectionTitle: 'Официальные правила (5 статей)',
  crossEquipHotelTitle: 'Отель Гильберта · Выбор 2 из 7 (5★)',
  crossEquipHotelHint: 'Доступно в варианте 5★ в бонусной награде за 60 энергии этажа «{tier}» (выбор 2 озарений из 7).',
};

const NEW_TH: HotelNewLocalePack = {
  ...NEW_EN,
  tiersTitle: 'ชั้นและของรางวัล',
  eventsTitle: 'อีเวนต์โรงแรม',
  rewardsTitle: 'รางวัลและกติกา',
  hubQuickTiersTitle: 'ไปยังชั้น',
  eventAllScope: 'ทั้งหมด',
  eventCommonScope: 'ทั่วไป',
  bpSectionTitle: 'แบทเทิลพาสโรงแรม (30 เลเวล)',
  weeklySectionTitle: 'รางวัลรายสัปดาห์',
  calcSectionTitle: 'เครื่องคำนวณจำนวนรอบ',
  rulesSectionTitle: 'กติกาอย่างเป็นทางการ (5 บทความ)',
  crossEquipHotelTitle: 'โรงแรมฮิลแบร์ต · เลือก 2 จาก 7 (5★)',
  crossEquipHotelHint: 'รับระดับ 5★ ได้จากรางวัลโบนัส 60 พลังงานระดับยากของชั้น 「{tier}」 (เลือก 2 จาก 7 บันทึกคดี)',
};

export const HOTEL_NEW_STRINGS: Record<Locale, HotelNewLocalePack> = {
  zh: NEW_ZH,
  en: NEW_EN,
  ko: NEW_KO,
  zhtw: NEW_ZHTW,
  ja: NEW_JA,
  de: NEW_DE,
  es: NEW_ES,
  fr: NEW_FR,
  id: NEW_ID,
  pt: NEW_PT,
  ru: NEW_RU,
  th: NEW_TH,
};
