import type { Locale } from './i18n';

export interface CityAffairsStrings {
  // Overview & shared chrome
  overviewSubtitle: string;
  backToCityAffairs: string;
  totalCrystalsLabel: string;
  totalShotsLabel: string;
  totalExchangeLabel: string;
  totalSalonsLabel: string;
  economyTitle: string;
  pursuitsSectionTitle: string;
  popularitySectionTitle: string;
  popularityProgressNote: string;
  freeTimeRuleTitle: string;
  freeTimeRecover: string;
  freeTimeCap: string;
  freeTimeItemRestore: string;
  freeTimeExchangeRate: string;
  freeTimeCrystalExchange: string;
  boundaryNoticeTitle: string;
  boundaryNoticeBody: string;
  officialRuleSummary: string;
  levelCol: string;
  stepCostCol: string;
  cumCostCol: string;
  rewardsCol: string;
  unlocksCol: string;
  enterSection: string;
  viewDetailBtn: string;
  prevStageLabel: string;
  nextStageLabel: string;
  backToCoffee: string;
  backToEquestrian: string;
  backToScarletGambit: string;
  prereqLabel: string;
  nextUnlockLabel: string;

  // Exchange (Curio Exchange)
  exchangeTitle: string;
  exchangeLead: string;
  filterAll: string;
  filterAllPop: string;
  filterPopGated: string;
  filterAllLimit: string;
  filterForever: string;
  filterUnlimited: string;
  filterTimedOnly: string;
  exchangeSearchPlaceholder: string;
  priceLabel: string;
  limitForeverFmt: string;
  limitUnlimitedLabel: string;
  reqPopLvFmt: string;
  timedWindowLabel: string;
  viewMotiveLink: string;
  viewGiftMatrixLink: string;
  viewJokerLink: string;
  budgetTitle: string;
  budgetHint: string;
  budgetSelectedCount: string;
  budgetTotalCoins: string;
  budgetFreeTimeNeeded: string;
  budgetNaturalDays: string;
  budgetClearBtn: string;
  budgetCopyBtn: string;
  budgetCopiedMsg: string;
  budgetAddBtn: string;

  // Salons (Intel Zone)
  salonsTitle: string;
  salonsLead: string;
  salonPurchaseCost: string;
  salonPassReq: string;
  salonOutputRate: string;
  salonSecCostRate: string;
  salonFreeSecTag: string;
  salonEligibleChars: string;
  salonUnassignedTitle: string;
  salonUnassignedNote: string;
  calcTitle: string;
  calcLead: string;
  calcToggleEstate: string;
  calcCurrentSecLabel: string;
  calcDailySecIncomeLabel: string;
  calcTargetPopLabel: string;
  calcIncludeFreeTime: string;
  calcHourlyCoins: string;
  calcDailyCoins: string;
  calcDailySecBurn: string;
  calcSecWarning: string;
  calcSecHealthy: string;
  calcDaysToTarget: string;
  calcDaysUnit: string;
  calcMaxDailyNote: string;

  // Scarlet Gambit
  sgTitle: string;
  sgLead: string;
  sgTabJokers: string;
  sgTabConsumables: string;
  sgTabDecks: string;
  sgTabSojourn: string;
  sgEditionLabel: string;
  sgQualityAll: string;
  sgQualityFmt: string;
  sgUnlockAll: string;
  sgUnlockDefault: string;
  sgUnlockSojourn: string;
  sgUnlockExchange: string;
  sgSearchPlaceholder: string;
  sgBuyPrice: string;
  sgSellPrice: string;
  sgHandsTitle: string;
  sgHandLevelLabel: string;
  sgChipsCol: string;
  sgMultCol: string;
  sgGrowthCol: string;
  sgHandCol: string;
  sgExampleCol: string;
  sgStageCol: string;
  sgFirstClearCol: string;
  sgSojournExpCol: string;
  sgSojournUnlocksCol: string;
  sgEditionsTitle: string;
  sgBuffsTitle: string;
  sgTarotsTitle: string;
  sgPlanetsTitle: string;
  sgPacksTitle: string;
  sgPackSummaryFmt: string;
  sgSojournTitle: string;
  sgSojournMilestone: string;
  sgDeckLevelsCountFmt: string;
  sgBestPointLabel: string;
  sgHellRoundLabel: string;
  sgRelatedMailLabel: string;
  sgRelatedAchLabel: string;
  sgStoneCardNoIcon: string;
  sgRoundsCol: string;
  sgMaxGoalCol: string;
  sgFateCol: string;
  sgDiscardMinusTag: string;
  sgCrossDeckTitle: string;
  sgModifiersTitle: string;
  sgCurveTitle: string;
  sgCurveNormalZone: string;
  sgCurveHellZone: string;
  sgRoundsTableTitle: string;
  sgRoundCol: string;
  sgGoalPointCol: string;
  sgClueCol: string;
  sgRepeatCol: string;
  sgBpCol: string;
  sgShopTitle: string;
  sgShopSlotsLabel: string;
  sgShopSlotMixedFmt: string;
  sgShopSlotPlanetFmt: string;
  sgShopSlotTarotFmt: string;
  sgShopSlotGuaranteedFmt: string;
  sgShopEditionsLabel: string;
  sgShopFateLabel: string;
  sgFirstRunTitle: string;
  sgFirstShopRoundFmt: string;
  sgPresetDecksSummary: string;
  sgPresetRoundFmt: string;
  sgInitialDiscardsFmt: string;
  sgRoundClueFmt: string;
  sgMaxRepeatFmt: string;

  // Coffeehouse
  coffeeTitle: string;
  coffeeLead: string;
  coffeeStagesTitle: string;
  coffeeNormalTag: string;
  coffeeEndlessTag: string;
  coffeeRankRewardsLabel: string;
  coffeeReplayLabel: string;
  coffeeRecipeTitle: string;
  coffeeBeansTitle: string;
  coffeeAddinsTitle: string;
  coffeeFlavorsTitle: string;
  coffeeGroupFmt: string;
  coffeeGroupMultiTag: string;
  coffeeGroupSingleTag: string;
  coffeeFoamBadge: string;
  coffeeOrdersTitle: string;
  coffeeOrdersLead: string;
  coffeeOrdersSearchPlaceholder: string;
  coffeeBeanAny: string;
  coffeeCupAny: string;
  coffeeCupSmall: string;
  coffeeCupMedium: string;
  coffeeCupLarge: string;
  coffeeShowOrdersBtn: string;
  coffeeTimeLimitFmt: string;
  coffeeInitTimeFmt: string;
  coffeeGrindBadge: string;
  coffeeNoGrindBadge: string;
  coffeeOrderCountFmt: string;
  coffeeStarTitle: string;
  coffeeScoreOverviewTitle: string;
  coffeeBaseScoreSumLabel: string;
  coffeeNormal1xScoreLabel: string;
  coffeeMaxScoreLabel: string;
  coffeeFormulaTitle: string;
  coffeeFormulaBody: string;
  coffeeGrindBody: string;
  coffeeEmptyPushBody: string;
  coffeeUnlocksAddinsTitle: string;
  coffeeUsedIngredientsTitle: string;
  coffeeTimelineTitle: string;
  coffeeSeqCol: string;
  coffeeSpawnTimeCol: string;
  coffeeOrderTextCol: string;
  coffeeOrderLimitCol: string;
  coffeeOrderScoreCol: string;
  coffeeEmptyPushTag: string;
  coffeeEndlessSummaryFmt: string;
  coffeeEndlessCalcTitle: string;
  coffeeEndlessScoreLabel: string;
  coffeeEndlessBoxesLabel: string;
  coffeeEndlessStaminaLabel: string;
  coffeeEndlessCoinsLabel: string;
  coffeeEndlessTiersSummary: string;
  coffeeEndlessPhasesTitle: string;
  coffeePhaseStartFmt: string;
  coffeePhaseMetaFmt: string;
  coffeeBonusSecFmt: string;

  // Equestrian
  eqTitle: string;
  eqLead: string;
  eqTracksTitle: string;
  eqQuestTracksTitle: string;
  eqLapsFmt: string;
  eqRidersTitle: string;
  eqItemsTitle: string;
  eqLapLenLabel: string;
  eqTotalLenLabel: string;
  eqElevDeltaLabel: string;
  eqItemTotalLabel: string;
  eqLeaderPaceLabel: string;
  eqMinTimeLabel: string;
  eqPlaceRewardsTitle: string;
  eqPlaceRewardsHint: string;
  eqGalleryTitle: string;
  eqMapViewNormal: string;
  eqMapViewBg: string;
  eqMapViewReady: string;
  eqMapViewTab: string;
  eqSvgTitle: string;
  eqSvgLegendHint: string;
  eqSvgStartLabel: string;
  eqRidersSectionTitle: string;
  eqPacingLeaderTag: string;
  eqRubberRiderTag: string;
  eqSpeedRangeLabel: string;
  eqRubberWindowLabel: string;
  eqDeltaCol: string;
  eqMultCol: string;
  eqRulesTitle: string;
  eqBannedCharLabel: string;
  eqHurdleRuleLabel: string;
  eqHurdleRuleFmt: string;
  eqSpeedTiersLabel: string;
  eqQuestInfoTitle: string;
  eqQuestRiderLabel: string;
  eqQuestAimLabel: string;
  eqQuestTriggersLabel: string;
  eqItemKey_props: string;
  eqItemKey_speed_up: string;
  eqItemKey_speed_down: string;
  eqItemKey_gate: string;
  eqItemKey_barrier: string;
  eqItemKey_marker: string;
  eqItemKey_finish: string;
  eqItemKey_start: string;
  eqItemKey_low_hurdle: string;
  eqItemKey_high_hurdle: string;
  eqItemDesc_props: string;
  eqItemDesc_speed_up: string;
  eqItemDesc_speed_down: string;
  eqItemDesc_barrier: string;
  eqItemDesc_low_hurdle: string;
  eqItemDesc_high_hurdle: string;
  eqItemDesc_marker: string;
  eqItemDesc_finish: string;

  // Perilous
  perilousTitle: string;
  perilousLead: string;
  perilousTargetsTitle: string;
  perilousSpotsTitle: string;
  perilousProfilesTitle: string;
  perilousPersonalitiesTitle: string;
  perilousDangerFmt: string;
  perilousRangeFmt: string;
  perilousLinkedEnemies: string;
  perilousSpotsCountFmt: string;
  perilousTargetCol: string;
  perilousRegionCol: string;
  perilousCoordsCol: string;
  perilousRangeCol: string;
  perilousPersonalitiesCol: string;
  perilousRewardsCol: string;
  perilousPatrolLoop: string;
  perilousPatrolShuttle: string;
  perilousSubregionProfilesCol: string;
  perilousDangerAll: string;
  perilousObserveCol: string;
  perilousChestCol: string;
  perilousWavesCol: string;
  perilousTransformedTag: string;
  perilousExtraWavesFmt: string;
  perilousSoloFightTag: string;
  perilousGlobalTemplateTag: string;
  perilousWaveFmt: string;
  perilousEliteTag: string;
  perilousNormalTag: string;
  perilousBarragesTitle: string;
  perilousBarragesLead: string;
  perilousBarrageAll: string;
  perilousBarrageRed: string;
  perilousBarrageWhite: string;
  perilousBarrageSearchPlaceholder: string;
  perilousShowBarragesBtn: string;
  perilousObserveRuleFmt: string;
  replayYieldLabel: string;

  // Cross-module cards (7 existing modules)
  crossCardEyebrow: string;
  crossItemExchangeTitle: string;
  crossItemExchangeMetaFmt: string;
  crossItemCurrencyTitle: string;
  crossItemCurrencyDesc: string;
  crossItemPassTitle: string;
  crossItemPassMetaFmt: string;
  crossItemJokerTitle: string;
  crossItemJokerMetaFmt: string;
  crossItemDecorTitle: string;
  crossItemDecorMetaFmt: string;
  crossCharSectionTitle: string;
  crossCharSalonLabel: string;
  crossCharDeckLabel: string;
  crossCharEqBannedLabel: string;
  crossCharEqBannedDesc: string;
  crossCharEqQuestLabel: string;
  crossCharEqQuestDescFmt: string;
  crossMotiveExchangeTitle: string;
  crossMotiveExchangeDesc: string;
  crossGiftExchangePriceFmt: string;
  crossMailCoffeeTitle: string;
  crossMailCoffeeDesc: string;
  crossMailGambitTitle: string;
  crossMailGambitDesc: string;
  crossEnemyPerilousTitle: string;
  crossEnemyPerilousDesc: string;
  crossEnemyPerilousMetaFmt: string;
  crossAchLinkTitle: string;
}

const ZH: CityAffairsStrings = {
  overviewSubtitle: '四大常驻城中事务：知名度等级、万能事务 4 大玩法、流动沙龙古董币转化与内幕交换商店。',
  backToCityAffairs: '← 返回城中动向',
  totalCrystalsLabel: '全线首通与进度晶体',
  totalShotsLabel: '解谜弹 / 演绎弹',
  totalExchangeLabel: '内幕交换商品',
  totalSalonsLabel: '流动沙龙地标',
  economyTitle: '经济与运营板块',
  pursuitsSectionTitle: '万能事务 · 四大常驻玩法',
  popularitySectionTitle: '知名度等级与奖励（Lv.1–10）',
  popularityProgressNote: '提升知名度仅消耗累计赚取的古董币进度计数（满级共需 2,000,000），不扣除背包内的古董币余额。',
  freeTimeRuleTitle: '空闲行程与古董币换算机制',
  freeTimeRecover: '自然恢复：每 24 分钟 1 点（每日 60 点）',
  freeTimeCap: '恢复上限 300 点 · 溢出储存硬顶 1,000 点',
  freeTimeItemRestore: '每份「行程计划表」恢复 {n} 点空闲行程',
  freeTimeExchangeRate: '复刷基准：1 点空闲行程 = 1,000 古董币（咖啡 / 骑术 / 红藤 / 高危宝箱一致）',
  freeTimeCrystalExchange: '晶体补充：60 点/次（前 4 次 60 晶体，第 5 次起 120 晶体）',
  boundaryNoticeTitle: '古董币跨系统延伸说明',
  boundaryNoticeBody: '本模块严格收录客户端「城中动向」本体（4 处流动沙龙与 Shop 302 内幕交换）。古董币另可用于城市地产的 3 处私有房产（对角别院 / 青藤小居 / 望塔公馆）与 6 家大世界家具店，亦可经由主菜单「发报」玩法产出，相关内容将由未来独立模块承接。',
  officialRuleSummary: '展开客户端官方规则说明',
  levelCol: '等级',
  stepCostCol: '本级进度需求',
  cumCostCol: '累计进度',
  rewardsCol: '升级奖励',
  unlocksCol: '同期解锁权益',
  enterSection: '进入专题 →',
  viewDetailBtn: '查看详情 →',
  prevStageLabel: '上一关',
  nextStageLabel: '下一关',
  backToCoffee: '← 返回咖啡工坊',
  backToEquestrian: '← 返回皇家骑术竞技赛',
  backToScarletGambit: '← 返回红藤秘弈',
  prereqLabel: '前置解锁',
  nextUnlockLabel: '后续解锁',

  exchangeTitle: '内幕交换',
  exchangeLead: '消耗古董币兑换反应釜晶体、6 件 5★ 动机、18 件同谋礼物、5 张红藤名柬与互动家具（Shop 302 · 共 71 项）。',
  filterAll: '全部',
  filterAllPop: '全部知名度门槛',
  filterPopGated: '需知名度解锁',
  filterAllLimit: '全部限购',
  filterForever: '永久限购',
  filterUnlimited: '无限购',
  filterTimedOnly: '仅看限时商品',
  exchangeSearchPlaceholder: '搜索商品名、ID 或关联角色/动机…',
  priceLabel: '古董币',
  limitForeverFmt: '永久限购 {n}',
  limitUnlimitedLabel: '不限购',
  reqPopLvFmt: '需知名度 Lv.{n}',
  timedWindowLabel: '限时周期',
  viewMotiveLink: '查看动机详情 →',
  viewGiftMatrixLink: '同谋送礼速查 →',
  viewJokerLink: '查看解锁知情者 →',
  budgetTitle: '兑换预算清单',
  budgetHint: '勾选心仪商品与数量，实时换算古董币总额与对应空闲行程。',
  budgetSelectedCount: '已选商品',
  budgetTotalCoins: '古董币合计',
  budgetFreeTimeNeeded: '折合空闲行程',
  budgetNaturalDays: '纯自然恢复天数',
  budgetClearBtn: '清空清单',
  budgetCopyBtn: '复制清单链接',
  budgetCopiedMsg: '已复制链接',
  budgetAddBtn: '加入预算',

  salonsTitle: '流动沙龙',
  salonsLead: '资助 4 处城市沙龙地标并派遣对应角色经营，定期将房产证券转化为古董币（含 15 名持技能角色）。',
  salonPurchaseCost: '资助购置价',
  salonPassReq: '解锁通行证',
  salonOutputRate: '古董币产出',
  salonSecCostRate: '证券消耗',
  salonFreeSecTag: '0 证券消耗',
  salonEligibleChars: '专属派遣角色',
  salonUnassignedTitle: '当前版本暂未配置沙龙技能的实装角色（6 名）',
  salonUnassignedNote: '以下角色在当前版本暂无专属流动沙龙派遣技能：',
  calcTitle: '流动沙龙日产与证券消耗测算器',
  calcLead: '实时测算古董币产出、房产证券收支与目标知名度所需天数。',
  calcToggleEstate: '启用派遣',
  calcCurrentSecLabel: '目标知名度等级',
  calcDailySecIncomeLabel: '预期每日房产证券净收入',
  calcTargetPopLabel: '目标知名度',
  calcIncludeFreeTime: '计入每日 60 点自然空闲行程（+60,000 币/日）',
  calcHourlyCoins: '每小时古董币',
  calcDailyCoins: '每日古董币总计',
  calcDailySecBurn: '每日证券消耗',
  calcSecWarning: '证券赤字：每日额外需补 {n} 证券，余额不足时高耗沙龙将暂停产币',
  calcSecHealthy: '证券收支充裕，全部已选沙龙可持续满载运转',
  calcDaysToTarget: '距目标知名度预计',
  calcDaysUnit: '天',
  calcMaxDailyNote: '当前版本每处沙龙开放 1 槽位（槽位 2 门槛 Lv.100 暂未开放），四处满编最高 28,800 币/日。',

  sgTitle: '红藤秘弈',
  sgLead: '以 52 张红藤牌与 72 名知情者构筑高分流派的肉鸽计分牌局，首通与红藤漫游合计提供 990 反应釜晶体与 3 演绎弹。',
  sgTabJokers: '知情者图鉴',
  sgTabConsumables: '秘术 · 拉格 · 强化 · 牌型',
  sgTabDecks: '角色牌组与难度',
  sgTabSojourn: '红藤漫游',
  sgEditionLabel: '查看版本价目',
  sgQualityAll: '全部品质',
  sgQualityFmt: '{n} 阶',
  sgUnlockAll: '全部来源',
  sgUnlockDefault: '初始牌池',
  sgUnlockSojourn: '红藤漫游解锁',
  sgUnlockExchange: '内幕交换解锁',
  sgSearchPlaceholder: '搜索知情者名称、效果关键词或 ID…',
  sgBuyPrice: '买入',
  sgSellPrice: '出售',
  sgHandsTitle: '9 种牌型基础分与升级滑块',
  sgHandLevelLabel: '预览牌型等级',
  sgChipsCol: '传闻（筹码）',
  sgMultCol: '可信度（倍率）',
  sgGrowthCol: '每级成长',
  sgHandCol: '牌型与规则',
  sgExampleCol: '牌型示例',
  sgStageCol: '关卡 / 难度',
  sgFirstClearCol: '首通奖励',
  sgSojournExpCol: '窥秘度',
  sgSojournUnlocksCol: '解锁知情者',
  sgEditionsTitle: '4 种特殊版本加成',
  sgBuffsTitle: '8 种牌面印记强化',
  sgTarotsTitle: '18 张秘术牌（火漆印章）',
  sgPlanetsTitle: '9 张拉格汽水（牌型升级）',
  sgPacksTitle: '3 种桌边卡包',
  sgPackSummaryFmt: '抽 {draw} 选 {pick} · 售价 {price} 线索',
  sgSojournTitle: '红藤漫游 · 20 级进度奖励（每级 100 窥秘度）',
  sgSojournMilestone: '里程碑',
  sgDeckLevelsCountFmt: '{n} 个难度关卡',
  sgBestPointLabel: '完美 BP',
  sgHellRoundLabel: '红藤尽头起始回合',
  sgRelatedMailLabel: '关联雀鸟邮件',
  sgRelatedAchLabel: '关联成就',
  sgStoneCardNoIcon: '3D 液银卡面',
  sgRoundsCol: '回合',
  sgMaxGoalCol: '最高目标分',
  sgFateCol: '宿命率',
  sgDiscardMinusTag: '弃牌 -1',
  sgCrossDeckTitle: '同难度跨牌组一键切换',
  sgModifiersTitle: '关卡规则修饰与环境词条',
  sgCurveTitle: '逐回合目标积分曲线（对数刻度）',
  sgCurveNormalZone: '常规回合',
  sgCurveHellZone: '红藤尽头（噩梦递增）',
  sgRoundsTableTitle: '完整逐回合明细表',
  sgRoundCol: '回合',
  sgGoalPointCol: '目标情报价值',
  sgClueCol: '回合线索',
  sgRepeatCol: '累计复刷（古董币）',
  sgBpCol: '累计窥秘度',
  sgShopTitle: '桌边服务商店掉落率与宿命概率',
  sgShopSlotsLabel: '4 槽位抽卡池构成',
  sgShopSlotMixedFmt: '槽位 {idx} · 综合池（知情者 {j}% / 拉格 {p}% / 秘术 {t}%）',
  sgShopSlotPlanetFmt: '槽位 {idx} · 固定拉格汽水池 (100%)',
  sgShopSlotTarotFmt: '槽位 {idx} · 固定秘术牌池 (100%)',
  sgShopSlotGuaranteedFmt: '槽位 {idx} · 首局教学必出槽',
  sgShopEditionsLabel: '知情者 5 版本抽取概率',
  sgShopFateLabel: '宿命（不可卖出/摧毁）概率',
  sgFirstRunTitle: '首次游玩教学专属：R1–R3 必出商店与 R1–R5 固定牌序',
  sgFirstShopRoundFmt: '第 {r} 回合首局商店（Shop {id}）',
  sgPresetDecksSummary: '展开 R1–R5 固定 52 张发牌顺序（各 52 张）',
  sgPresetRoundFmt: '第 {r} 回合牌序（Preset {id}）',
  sgInitialDiscardsFmt: '初始弃牌 {n} 次',
  sgRoundClueFmt: '+{n} 线索/回合',
  sgMaxRepeatFmt: '最高 {n} 次复刷（{coins} 币）',

  coffeeTitle: '咖啡工坊',
  coffeeLead: '协助白果按订单搭配 3 种咖啡豆与 7 种配料，7 关日常营业首通共 350 反应釜晶体，通关解锁峰值营业模式。',
  coffeeStagesTitle: '日常营业与峰值营业关卡（8 关）',
  coffeeNormalTag: '日常营业',
  coffeeEndlessTag: '峰值营业',
  coffeeRankRewardsLabel: 'S / A / B 首通奖励',
  coffeeReplayLabel: '复刷消耗与产币',
  coffeeRecipeTitle: '咖啡豆 · 配料互斥组 · 风味速查',
  coffeeBeansTitle: '3 种香型咖啡豆',
  coffeeAddinsTitle: '7 种配料（同组互斥）',
  coffeeFlavorsTitle: '11 种风味标签',
  coffeeGroupFmt: '互斥组 {n}',
  coffeeGroupMultiTag: '可多选',
  coffeeGroupSingleTag: '同组单选',
  coffeeFoamBadge: '需蒸汽打发',
  coffeeOrdersTitle: '全部顾客订单参考库（132 条）',
  coffeeOrdersLead: '支持按咖啡豆香型、杯型与关键词筛选全部订单文案及制作提示。',
  coffeeOrdersSearchPlaceholder: '搜索订单台词、风味或制作提示…',
  coffeeBeanAny: '全部咖啡豆',
  coffeeCupAny: '全部杯型',
  coffeeCupSmall: '小杯',
  coffeeCupMedium: '中杯',
  coffeeCupLarge: '大杯',
  coffeeShowOrdersBtn: '展开 / 检索 132 条订单',
  coffeeTimeLimitFmt: '限时 {n} 秒',
  coffeeInitTimeFmt: '初始 {n} 秒',
  coffeeGrindBadge: '需研磨萃取',
  coffeeNoGrindBadge: '免研磨',
  coffeeOrderCountFmt: '{n} 单',
  coffeeStarTitle: '三星评星条件',
  coffeeScoreOverviewTitle: '理论得分与计分机制',
  coffeeBaseScoreSumLabel: '订单基础分合计',
  coffeeNormal1xScoreLabel: '1.0× 时效满连击',
  coffeeMaxScoreLabel: '1.2× 极速满连击理论上限',
  coffeeFormulaTitle: '精确计分与研磨窗口',
  coffeeFormulaBody: '单杯得分 = ⌊ 基础分 × 时效倍率 × Fever倍率 ⌋；剩余时间 ≤20%→0.6×、20–70%→1.0×、>70%→1.2×；连对 3 单触发 Fever（1.1× 起步，每连 +0.1×，最高 1.5×）。',
  coffeeGrindBody: '精确目标 2.0s · Great ±0.1s · Good ±0.5s · 速率 1.5×（最长 5.0s）',
  coffeeEmptyPushBody: '场上空单持续 0.5s 自动提前推送下一条允许提前触发的订单',
  coffeeUnlocksAddinsTitle: '本关解锁配料',
  coffeeUsedIngredientsTitle: '本关涉及咖啡豆、配料与杯型',
  coffeeTimelineTitle: '逐单刷单时间轴',
  coffeeSeqCol: '序',
  coffeeSpawnTimeCol: '刷单时刻',
  coffeeOrderTextCol: '顾客点单与配方',
  coffeeOrderLimitCol: '单限时',
  coffeeOrderScoreCol: '基础分',
  coffeeEmptyPushTag: '可空单提前',
  coffeeEndlessSummaryFmt: '每 500 营收 +1 份 · 上限 25,000 分（50 份）',
  coffeeEndlessCalcTitle: '峰值营业 50 档营收换算器',
  coffeeEndlessScoreLabel: '本局结算营收',
  coffeeEndlessBoxesLabel: '可领复刷份数',
  coffeeEndlessStaminaLabel: '消耗空闲行程',
  coffeeEndlessCoinsLabel: '折合古董币',
  coffeeEndlessTiersSummary: '展开完整 50 档营收对照表（500 – 25,000）',
  coffeeEndlessPhasesTitle: '3 阶段动态难度订单池',
  coffeePhaseStartFmt: '第 {n} 单起',
  coffeePhaseMetaFmt: '同屏上限 {max} 单 · 间隔 {sec}s · 池内 {count} 单',
  coffeeBonusSecFmt: '+{sec}s 加时',

  eqTitle: '皇家骑术竞技赛',
  eqLead: '驰骋白银城 4 条常规赛道角逐 1st / 2nd / 3rd 名次首通奖励（共 240 反应釜晶体），复刷每 25 点空闲行程获 25,000 古董币。',
  eqTracksTitle: '4 条常规竞技赛道',
  eqQuestTracksTitle: '2 条剧情任务专属赛道',
  eqLapsFmt: '{n} 圈',
  eqRidersTitle: '专属 AI 陪跑骑手',
  eqItemsTitle: '赛道机关与障碍图鉴',
  eqLapLenLabel: '单圈里程',
  eqTotalLenLabel: '总里程',
  eqElevDeltaLabel: '海拔落差',
  eqItemTotalLabel: '赛道机关数',
  eqLeaderPaceLabel: '领跑 AI 倍率',
  eqMinTimeLabel: '最短有效完赛',
  eqPlaceRewardsTitle: '名次首通奖励（1st / 2nd / 3rd）',
  eqPlaceRewardsHint: '达成更高名次可一次性领取全部低档未领奖励（夺得第 1 名即领全三档 60 反应釜晶体）。',
  eqGalleryTitle: '官方赛道图集（4 视图）',
  eqMapViewNormal: '平面路线图',
  eqMapViewBg: '大屏底图',
  eqMapViewReady: '备战预览图',
  eqMapViewTab: '选关缩略图',
  eqSvgTitle: '赛道矢量平面图与机关分布',
  eqSvgLegendHint: '点击下方图例可高亮对应类型的赛道机关点位',
  eqSvgStartLabel: '起/终点',
  eqRidersSectionTitle: '专属陪跑 AI 骑手与橡皮筋拉锯曲线（3 名）',
  eqPacingLeaderTag: '领跑基准 AI',
  eqRubberRiderTag: '动态拉锯 AI',
  eqSpeedRangeLabel: '速度倍率范围',
  eqRubberWindowLabel: '拉锯生效进度',
  eqDeltaCol: '相对玩家进度差',
  eqMultCol: 'AI 速度倍率',
  eqRulesTitle: '骑术赛场通用规则与机关图鉴',
  eqBannedCharLabel: '禁赛角色',
  eqHurdleRuleLabel: '跨栏跳跃高度判定',
  eqHurdleRuleFmt: '低栏 {low} cm · 高栏 {high} cm · 道具重置 {reset}s',
  eqSpeedTiersLabel: '速度仪表 4 阶速域',
  eqQuestInfoTitle: '任务限定赛道配置',
  eqQuestRiderLabel: '强制出战角色',
  eqQuestAimLabel: '完赛任务目标',
  eqQuestTriggersLabel: '局内剧情触发进度',
  eqItemKey_props: '随机道具箱',
  eqItemKey_speed_up: '加速带',
  eqItemKey_speed_down: '减速泥泞区',
  eqItemKey_gate: '赛道闸门',
  eqItemKey_barrier: '固定路障',
  eqItemKey_marker: '任务路径点',
  eqItemKey_finish: '终点拱门',
  eqItemKey_start: '起跑门',
  eqItemKey_low_hurdle: '低栏跨栏 (215 cm)',
  eqItemKey_high_hurdle: '高栏跨栏 (275 cm)',
  eqItemDesc_props: '拾取获得随机骑术道具（Buff 9001000）',
  eqItemDesc_speed_up: '通过时触发加速增益（Buff 9002000）',
  eqItemDesc_speed_down: '踏入时触发减速减益（Buff 9003000）',
  eqItemDesc_barrier: '不可穿越障碍物，需绕行躲避',
  eqItemDesc_low_hurdle: '需达到 215 cm 跳跃高度跨越',
  eqItemDesc_high_hurdle: '需达到 275 cm 跳跃高度跨越',
  eqItemDesc_marker: '剧情任务赛道路径触发节点',
  eqItemDesc_finish: '单圈计时与最终冲线判定线',

  perilousTitle: '侦破高危人员',
  perilousLead: '追踪潜藏在城内 16 处巡逻点位的凶戾狼人、白热蜡尸与狂啸女妖，消耗空闲行程开启宝箱赢取古董币与突破素材。',
  perilousTargetsTitle: '3 类高危目标档案',
  perilousSpotsTitle: '16 处城内潜藏点位坐标（权威街区）',
  perilousProfilesTitle: '34 组侦破档案、敌方波次与宝箱收益',
  perilousPersonalitiesTitle: '6 种目标性格与风险阶梯',
  perilousDangerFmt: '危险度 Lv.{n}',
  perilousRangeFmt: '巡逻半径 {n}',
  perilousLinkedEnemies: '关联实装敌人',
  perilousSpotsCountFmt: '{n} 处点位',
  perilousTargetCol: '高危目标',
  perilousRegionCol: '区域 / 权威街区',
  perilousCoordsCol: '地图坐标 (X, Y, Z)',
  perilousRangeCol: '巡逻方式与半径',
  perilousPersonalitiesCol: '目标性格',
  perilousRewardsCol: '侦破奖励预览',
  perilousPatrolLoop: '循环巡逻',
  perilousPatrolShuttle: '往返巡逻',
  perilousSubregionProfilesCol: '街区档案',
  perilousDangerAll: '全部危险度',
  perilousObserveCol: '观察轮次 / 红字',
  perilousChestCol: '宝箱（行程 → 币）',
  perilousWavesCol: '现形本体与战场波次',
  perilousTransformedTag: '现形本体',
  perilousExtraWavesFmt: '另有 {n} 波增援',
  perilousSoloFightTag: '单人现形战',
  perilousGlobalTemplateTag: '全局模板',
  perilousWaveFmt: '第 {n} 波',
  perilousEliteTag: '精英',
  perilousNormalTag: '普通',
  perilousBarragesTitle: '观察弹幕词库（157 条）',
  perilousBarragesLead: '追踪观察目标时飘出的全量 157 条客户端观察词条：40 条红字代表异变破绽，117 条白字为常态干扰。',
  perilousBarrageAll: '全部 (157)',
  perilousBarrageRed: '红字破绽 (40)',
  perilousBarrageWhite: '白字常态 (117)',
  perilousBarrageSearchPlaceholder: '搜索观察弹幕文本或编号…',
  perilousShowBarragesBtn: '展开 / 检索 157 条观察弹幕',
  perilousObserveRuleFmt: '每轮 {one}s · 轮间隔 {min}–{max}s · 弹幕最短停留 {show}s',
  replayYieldLabel: '单次复刷换算',

  crossCardEyebrow: '城中动向联动',
  crossItemExchangeTitle: '可在「城中动向 · 内幕交换」兑换',
  crossItemExchangeMetaFmt: '售价 {cost} 古董币 · {limit}{pop}',
  crossItemCurrencyTitle: '「城中动向」核心流通道具',
  crossItemCurrencyDesc: '前往城中动向查看知名度 Lv.1–10 进度奖励、万能事务产币效率与内幕交换商店。',
  crossItemPassTitle: '流动沙龙开业商业通行证',
  crossItemPassMetaFmt: '集齐 {n} 份解锁流动沙龙「{salon}」→',
  crossItemJokerTitle: '红藤秘弈 · 知情者解锁名柬',
  crossItemJokerMetaFmt: '自动解锁知情者「{joker}」加入牌池 →',
  crossItemDecorTitle: '城中动向专属里程碑奖励',
  crossItemDecorMetaFmt: '{source} Lv.{lv} 达成奖励 →',
  crossCharSectionTitle: '城中动向 · 沙龙 / 红藤 / 骑术',
  crossCharSalonLabel: '流动沙龙派遣技能',
  crossCharDeckLabel: '红藤秘弈专属牌组',
  crossCharEqBannedLabel: '皇家骑术 · 禁赛提示',
  crossCharEqBannedDesc: '该角色不可参加皇家骑术竞技赛，点击查看赛场规则与全赛道 →',
  crossCharEqQuestLabel: '皇家骑术 · 任务强制骑手',
  crossCharEqQuestDescFmt: '剧情任务限定赛道「{track}」强制出战角色 →',
  crossMotiveExchangeTitle: '城中动向 · 内幕交换获取',
  crossMotiveExchangeDesc: '知名度 Lv.10 解锁，可在内幕交换以 500,000 古董币永久兑换 1 次 →',
  crossGiftExchangePriceFmt: '内幕交换 {cost} 古董币',
  crossMailCoffeeTitle: '关联玩法：咖啡工坊',
  crossMailCoffeeDesc: '前往城中动向查看咖啡工坊 8 关奖励、配方互斥与 132 条顾客订单 →',
  crossMailGambitTitle: '关联玩法：红藤秘弈',
  crossMailGambitDesc: '前往城中动向查看 72 张知情者图鉴、6 套牌组与 20 级红藤漫游 →',
  crossEnemyPerilousTitle: '城中动向 · 侦破高危人员目标',
  crossEnemyPerilousDesc: '该敌人属于「{target}」高危潜藏档案，查看全城 16 处潜藏点位 →',
  crossEnemyPerilousMetaFmt: '现身 {n} 组侦破档案（{elite} 精英 / {normal} 普通）· 查看全城 16 处潜藏点位 →',
  crossAchLinkTitle: '关联「城中动向」玩法专题',
};

const EN: CityAffairsStrings = {
  overviewSubtitle: 'Four core city systems: Popularity levels, 4 Recreational Pursuits, Intel Zone salons, and Curio Exchange.',
  backToCityAffairs: '← Back to City Affairs',
  totalCrystalsLabel: 'Total First-Clear & Track Crystals',
  totalShotsLabel: 'Deduction / Deduction+ Shots',
  totalExchangeLabel: 'Curio Exchange Listings',
  totalSalonsLabel: 'Intel Zone Landmarks',
  economyTitle: 'Economy & Operations',
  pursuitsSectionTitle: 'Recreational Pursuits · 4 Modes',
  popularitySectionTitle: 'Popularity Levels & Rewards (Lv.1–10)',
  popularityProgressNote: 'Leveling Popularity consumes earned Antique Coin progress (2,000,000 cumulative for Lv.10) without spending your inventory coin balance.',
  freeTimeRuleTitle: 'Free Time & Antique Coin Conversion',
  freeTimeRecover: 'Regeneration: 1 per 24 min (60/day)',
  freeTimeCap: 'Natural cap 300 · Overflow hard cap 1,000',
  freeTimeItemRestore: 'Each Time Itinerary restores {n} Free Time',
  freeTimeExchangeRate: 'Standard yield: 1 Free Time = 1,000 Antique Coins across all 4 pursuits (incl. Perilous chests)',
  freeTimeCrystalExchange: 'Crystal refill: 60 Free Time/buy (60 Crystals ×4, then 120)',
  boundaryNoticeTitle: 'Cross-System Antique Coin Scope',
  boundaryNoticeBody: 'This module covers City Affairs proper (4 Intel Zones & Shop 302 Curio Exchange). Antique Coins are also spent on 3 Private Properties & 6 furniture stores and earned from Publish, reserved for future dedicated modules.',
  officialRuleSummary: 'Official In-Game Rules',
  levelCol: 'Level',
  stepCostCol: 'Step Progress',
  cumCostCol: 'Cumulative',
  rewardsCol: 'Level Rewards',
  unlocksCol: 'Unlocks',
  enterSection: 'Open Guide →',
  viewDetailBtn: 'View Details →',
  prevStageLabel: 'Previous',
  nextStageLabel: 'Next',
  backToCoffee: '← Back to Coffeehouse',
  backToEquestrian: '← Back to Equestrian',
  backToScarletGambit: '← Back to Scarlet Gambit',
  prereqLabel: 'Prerequisite',
  nextUnlockLabel: 'Next Stage',

  exchangeTitle: 'Curio Exchange',
  exchangeLead: 'Spend Antique Coins on Reactor Crystals, 6 five-star Motives, 18 Acquaintance Gifts, 5 Scarlet Gambit cards, and furniture (Shop 302 · 71 items).',
  filterAll: 'All',
  filterAllPop: 'Any Popularity',
  filterPopGated: 'Popularity Gated',
  filterAllLimit: 'All Limits',
  filterForever: 'Permanent Limit',
  filterUnlimited: 'Unlimited',
  filterTimedOnly: 'Time-Limited Only',
  exchangeSearchPlaceholder: 'Search item name, ID, or motive/gift…',
  priceLabel: 'Antique Coins',
  limitForeverFmt: 'Limit {n}',
  limitUnlimitedLabel: 'Unlimited',
  reqPopLvFmt: 'Popularity Lv.{n}',
  timedWindowLabel: 'Window',
  viewMotiveLink: 'View Motive →',
  viewGiftMatrixLink: 'Gift Matrix →',
  viewJokerLink: 'View Informant →',
  budgetTitle: 'Exchange Budget Checklist',
  budgetHint: 'Pick target items & quantities to total Antique Coins and Free Time needed.',
  budgetSelectedCount: 'Selected',
  budgetTotalCoins: 'Total Antique Coins',
  budgetFreeTimeNeeded: 'Free Time Needed',
  budgetNaturalDays: 'Natural Regen Days',
  budgetClearBtn: 'Clear',
  budgetCopyBtn: 'Copy Share URL',
  budgetCopiedMsg: 'Copied!',
  budgetAddBtn: 'Add to Budget',

  salonsTitle: 'Intel Zone',
  salonsLead: 'Sponsor 4 landmark salons and assign eligible characters to convert Property Securities into Antique Coins (15 characters with skills).',
  salonPurchaseCost: 'Purchase Price',
  salonPassReq: 'Commercial Pass',
  salonOutputRate: 'Coin Output',
  salonSecCostRate: 'Security Cost',
  salonFreeSecTag: '0 Securities',
  salonEligibleChars: 'Eligible Characters',
  salonUnassignedTitle: 'Playable Characters Without Salon Skills (6)',
  salonUnassignedNote: 'These playable characters currently have no Intel Zone dispatch skill:',
  calcTitle: 'Intel Zone Output & Security Estimator',
  calcLead: 'Simulates Antique Coin output, Property Security burn, and Popularity leveling days.',
  calcToggleEstate: 'Assign',
  calcCurrentSecLabel: 'Target Popularity Level',
  calcDailySecIncomeLabel: 'Expected Daily Security Income',
  calcTargetPopLabel: 'Target Popularity',
  calcIncludeFreeTime: 'Include 60 daily natural Free Time (+60,000 coins/day)',
  calcHourlyCoins: 'Coins / Hour',
  calcDailyCoins: 'Total Coins / Day',
  calcDailySecBurn: 'Securities Burn / Day',
  calcSecWarning: 'Security deficit: need {n} more/day or high-cost salons pause.',
  calcSecHealthy: 'Security income covers all active salons continuously.',
  calcDaysToTarget: 'Est. Days to Target',
  calcDaysUnit: 'days',
  calcMaxDailyNote: 'Currently 1 dispatch slot per salon (Slot 2 at Lv.100); max 28,800 coins/day across all 4 salons.',

  sgTitle: 'Scarlet Gambit',
  sgLead: 'Roguelike deck-scoring mode featuring 72 Informants, 18 Tarots, 9 Lagers, 6 Character Decks, 23 Stages, and 20 Scarlet Sojourn levels (990 Crystals).',
  sgTabJokers: 'Informants (72)',
  sgTabConsumables: 'Tarots · Lagers · Buffs · Hands',
  sgTabDecks: 'Decks & Stages',
  sgTabSojourn: 'Scarlet Sojourn',
  sgEditionLabel: 'Edition Prices',
  sgQualityAll: 'All Tiers',
  sgQualityFmt: 'Tier {n}',
  sgUnlockAll: 'All Sources',
  sgUnlockDefault: 'Default Pool',
  sgUnlockSojourn: 'Sojourn Unlock',
  sgUnlockExchange: 'Curio Exchange',
  sgSearchPlaceholder: 'Search informant name, effect, or ID…',
  sgBuyPrice: 'Buy',
  sgSellPrice: 'Sell',
  sgHandsTitle: '9 Poker Hands & Level Slider',
  sgHandLevelLabel: 'Preview Hand Level',
  sgChipsCol: 'Chips',
  sgMultCol: 'Integrity (Mult)',
  sgGrowthCol: 'Per Level',
  sgHandCol: 'Hand & Rules',
  sgExampleCol: 'Example',
  sgStageCol: 'Stage / Difficulty',
  sgFirstClearCol: 'First-Clear Rewards',
  sgSojournExpCol: 'Intrigue',
  sgSojournUnlocksCol: 'Unlocked Informants',
  sgEditionsTitle: '4 Special Editions',
  sgBuffsTitle: '8 Card Enhancements',
  sgTarotsTitle: '18 Tarot Cards',
  sgPlanetsTitle: '9 Lager Cards (Hand Upgrades)',
  sgPacksTitle: '3 Card Packs',
  sgPackSummaryFmt: 'Draw {draw}, Pick {pick} · {price} Leads',
  sgSojournTitle: 'Scarlet Sojourn · 20 Levels (100 Intrigue/Lv)',
  sgSojournMilestone: 'Milestone',
  sgDeckLevelsCountFmt: '{n} Stages',
  sgBestPointLabel: 'Perfect BP',
  sgHellRoundLabel: 'Endless Start Round',
  sgRelatedMailLabel: 'Related Sparrow Mail',
  sgRelatedAchLabel: 'Related Achievements',
  sgStoneCardNoIcon: '3D Liquid-Silver Surface',
  sgRoundsCol: 'Rounds',
  sgMaxGoalCol: 'Peak Goal',
  sgFateCol: 'Fate %',
  sgDiscardMinusTag: 'Discard -1',
  sgCrossDeckTitle: 'Same Tier Across Character Decks',
  sgModifiersTitle: 'Stage Modifiers & Rules',
  sgCurveTitle: 'Per-Round Target Score Curve (Log Scale)',
  sgCurveNormalZone: 'Standard Rounds',
  sgCurveHellZone: 'Scarlet Finale (Endless)',
  sgRoundsTableTitle: 'Complete Round Breakdown',
  sgRoundCol: 'Round',
  sgGoalPointCol: 'Target Score',
  sgClueCol: 'Leads',
  sgRepeatCol: 'Cum. Replay (Coins)',
  sgBpCol: 'Cum. Intrigue',
  sgShopTitle: 'Tableside Shop Rates & Fate Odds',
  sgShopSlotsLabel: '4 Shop Slot Pools',
  sgShopSlotMixedFmt: 'Slot {idx} · Mixed (Informant {j}% / Lager {p}% / Tarot {t}%)',
  sgShopSlotPlanetFmt: 'Slot {idx} · Dedicated Lager Pool (100%)',
  sgShopSlotTarotFmt: 'Slot {idx} · Dedicated Tarot Pool (100%)',
  sgShopSlotGuaranteedFmt: 'Slot {idx} · First-Run Guaranteed',
  sgShopEditionsLabel: 'Informant Edition Drop Rates',
  sgShopFateLabel: 'Fate (Unsellable/Indestructible) Rate',
  sgFirstRunTitle: 'First-Run Tutorial: Guaranteed Shops (R1–R3) & Preset Decks (R1–R5)',
  sgFirstShopRoundFmt: 'Round {r} First-Run Shop (Shop {id})',
  sgPresetDecksSummary: 'Expand R1–R5 Preset 52-Card Deal Order',
  sgPresetRoundFmt: 'Round {r} Deal Order (Preset {id})',
  sgInitialDiscardsFmt: '{n} Initial Discards',
  sgRoundClueFmt: '+{n} Leads/Rd',
  sgMaxRepeatFmt: 'Up to {n} claims ({coins} Coins)',

  coffeeTitle: 'Coffeehouse',
  coffeeLead: 'Match customer orders with 3 bean aromas and 7 add-ins across 7 daily stages (350 Crystals) plus Peak Hours endless mode.',
  coffeeStagesTitle: 'Daily & Peak Hours Stages (8)',
  coffeeNormalTag: 'Daily Shift',
  coffeeEndlessTag: 'Peak Hours',
  coffeeRankRewardsLabel: 'S / A / B First-Clear Rewards',
  coffeeReplayLabel: 'Replay Cost & Coins',
  coffeeRecipeTitle: 'Beans, Exclusive Add-In Groups & Flavors',
  coffeeBeansTitle: '3 Coffee Beans',
  coffeeAddinsTitle: '7 Add-Ins (Mutually Exclusive Groups)',
  coffeeFlavorsTitle: '11 Flavor Tags',
  coffeeGroupFmt: 'Group {n}',
  coffeeGroupMultiTag: 'Multi-Select',
  coffeeGroupSingleTag: 'Single Choice',
  coffeeFoamBadge: 'Steam Foam',
  coffeeOrdersTitle: 'Customer Order Archive (132)',
  coffeeOrdersLead: 'Filter all 132 customer orders by bean aroma, cup size, or keywords.',
  coffeeOrdersSearchPlaceholder: 'Search order text or tips…',
  coffeeBeanAny: 'All Beans',
  coffeeCupAny: 'All Cups',
  coffeeCupSmall: 'Small',
  coffeeCupMedium: 'Medium',
  coffeeCupLarge: 'Large',
  coffeeShowOrdersBtn: 'Expand / Search 132 Orders',
  coffeeTimeLimitFmt: '{n}s Limit',
  coffeeInitTimeFmt: 'Initial {n}s',
  coffeeGrindBadge: 'Grind Required',
  coffeeNoGrindBadge: 'No Grind',
  coffeeOrderCountFmt: '{n} Orders',
  coffeeStarTitle: '3-Star Objectives',
  coffeeScoreOverviewTitle: 'Theoretical Score & Mechanics',
  coffeeBaseScoreSumLabel: 'Base Score Sum',
  coffeeNormal1xScoreLabel: '1.0× Time + Full Fever',
  coffeeMaxScoreLabel: '1.2× Speed + Full Fever Max',
  coffeeFormulaTitle: 'Scoring Formula & Grind Window',
  coffeeFormulaBody: 'Order Score = floor(Base × TimeMult × FeverMult). Remaining time ≤20%→0.6×, 20–70%→1.0×, >70%→1.2×. Fever starts at 3 streak (1.1×, +0.1×/streak, max 1.5×).',
  coffeeGrindBody: 'Exact 2.0s · Great ±0.1s · Good ±0.5s · Speed 1.5× (Max 5.0s)',
  coffeeEmptyPushBody: 'When queue is empty for 0.5s, auto-pushes next eligible order immediately',
  coffeeUnlocksAddinsTitle: 'Add-Ins Unlocked Here',
  coffeeUsedIngredientsTitle: 'Beans, Add-Ins & Cup Sizes Appearing Here',
  coffeeTimelineTitle: 'Order Spawn Timeline',
  coffeeSeqCol: '#',
  coffeeSpawnTimeCol: 'Spawn',
  coffeeOrderTextCol: 'Customer Order & Recipe',
  coffeeOrderLimitCol: 'Limit',
  coffeeOrderScoreCol: 'Base',
  coffeeEmptyPushTag: 'Early Push',
  coffeeEndlessSummaryFmt: '+1 box / 500 pts · Max 25,000 (50 boxes)',
  coffeeEndlessCalcTitle: 'Peak Hours 50-Tier Revenue Calculator',
  coffeeEndlessScoreLabel: 'Target Session Revenue',
  coffeeEndlessBoxesLabel: 'Reward Boxes',
  coffeeEndlessStaminaLabel: 'Free Time Cost',
  coffeeEndlessCoinsLabel: 'Antique Coins',
  coffeeEndlessTiersSummary: 'Expand Full 50-Tier Table (500 – 25,000)',
  coffeeEndlessPhasesTitle: '3-Phase Dynamic Order Pools',
  coffeePhaseStartFmt: 'From Order #{n}',
  coffeePhaseMetaFmt: 'Max {max} active · Every {sec}s · {count} orders in pool',
  coffeeBonusSecFmt: '+{sec}s Bonus',

  eqTitle: 'Royal Equestrian Tournament',
  eqLead: 'Race across 4 standard city tracks for 1st / 2nd / 3rd Place rewards (240 Crystals) and replay for 25,000 Antique Coins per 25 Free Time.',
  eqTracksTitle: '4 Standard Tracks',
  eqQuestTracksTitle: '2 Quest-Only Tracks',
  eqLapsFmt: '{n} Lap(s)',
  eqRidersTitle: 'Dedicated AI Riders',
  eqItemsTitle: 'Track Objects & Obstacles Legend',
  eqLapLenLabel: 'Lap Length',
  eqTotalLenLabel: 'Total Length',
  eqElevDeltaLabel: 'Elevation Δ',
  eqItemTotalLabel: 'Track Objects',
  eqLeaderPaceLabel: 'Pacing AI Mult',
  eqMinTimeLabel: 'Min Valid Time',
  eqPlaceRewardsTitle: 'Placement Rewards (1st / 2nd / 3rd)',
  eqPlaceRewardsHint: 'Finishing higher automatically grants all unclaimed lower-place tiers (1st place claims all 60 Crystals at once).',
  eqGalleryTitle: 'Official Track Maps (4 Views)',
  eqMapViewNormal: 'Route Map',
  eqMapViewBg: 'Full Map',
  eqMapViewReady: 'Ready Preview',
  eqMapViewTab: 'Tab Thumb',
  eqSvgTitle: 'Vector Track Layout & Object Map',
  eqSvgLegendHint: 'Click any legend item below to highlight markers on the track',
  eqSvgStartLabel: 'START / FINISH',
  eqRidersSectionTitle: 'Dedicated AI Riders & Rubber-Banding (3)',
  eqPacingLeaderTag: 'Pacing Leader',
  eqRubberRiderTag: 'Dynamic Rubber',
  eqSpeedRangeLabel: 'Speed Mult Range',
  eqRubberWindowLabel: 'Rubber Window',
  eqDeltaCol: 'Progress Δ vs Player',
  eqMultCol: 'AI Speed Mult',
  eqRulesTitle: 'General Race Rules & Object Legend',
  eqBannedCharLabel: 'Banned Character',
  eqHurdleRuleLabel: 'Hurdle Clearance Height',
  eqHurdleRuleFmt: 'Low {low} cm · High {high} cm · Pickup Reset {reset}s',
  eqSpeedTiersLabel: 'Speedometer 4 Tiers',
  eqQuestInfoTitle: 'Quest-Only Track Settings',
  eqQuestRiderLabel: 'Mandatory Rider',
  eqQuestAimLabel: 'Objective',
  eqQuestTriggersLabel: 'In-Race Scenario Triggers',
  eqItemKey_props: 'Random Item Box',
  eqItemKey_speed_up: 'Speed Boost Pad',
  eqItemKey_speed_down: 'Slowdown Zone',
  eqItemKey_gate: 'Track Gate',
  eqItemKey_barrier: 'Static Barrier',
  eqItemKey_marker: 'Quest Waypoint',
  eqItemKey_finish: 'Finish Arch',
  eqItemKey_start: 'Start Gate',
  eqItemKey_low_hurdle: 'Low Hurdle (215 cm)',
  eqItemKey_high_hurdle: 'High Hurdle (275 cm)',
  eqItemDesc_props: 'Grants a random race item (Buff 9001000)',
  eqItemDesc_speed_up: 'Triggers speed boost on pass (Buff 9002000)',
  eqItemDesc_speed_down: 'Applies slowdown debuff on entry (Buff 9003000)',
  eqItemDesc_barrier: 'Impassable obstacle; steer around',
  eqItemDesc_low_hurdle: 'Requires ≥215 cm jump clearance',
  eqItemDesc_high_hurdle: 'Requires ≥275 cm jump clearance',
  eqItemDesc_marker: 'Quest track progression trigger',
  eqItemDesc_finish: 'Lap & finish line checkpoint',

  perilousTitle: 'Uncover the Perilous Personage',
  perilousLead: 'Track Feral Werewolves, Incandescent Waxghouls, and Shrieking Harpies across 16 city patrol spots and claim chests for Antique Coins.',
  perilousTargetsTitle: '3 Perilous Target Types',
  perilousSpotsTitle: '16 Patrol Locations & Authoritative Districts',
  perilousProfilesTitle: '34 Encounter Profiles, Battle Waves & Chests',
  perilousPersonalitiesTitle: '6 Target Personalities',
  perilousDangerFmt: 'Danger Lv.{n}',
  perilousRangeFmt: 'Radius {n}',
  perilousLinkedEnemies: 'Linked Enemies',
  perilousSpotsCountFmt: '{n} Spots',
  perilousTargetCol: 'Target',
  perilousRegionCol: 'Region / District',
  perilousCoordsCol: 'Coords (X, Y, Z)',
  perilousRangeCol: 'Patrol & Radius',
  perilousPersonalitiesCol: 'Personalities',
  perilousRewardsCol: 'Reward Preview',
  perilousPatrolLoop: 'Loop',
  perilousPatrolShuttle: 'Shuttle',
  perilousSubregionProfilesCol: 'District Profiles',
  perilousDangerAll: 'All Danger Levels',
  perilousObserveCol: 'Observe / Red',
  perilousChestCol: 'Chest (Free Time → Coins)',
  perilousWavesCol: 'True Form & Battle Waves',
  perilousTransformedTag: 'True Form',
  perilousExtraWavesFmt: '+{n} Reinforce Wave(s)',
  perilousSoloFightTag: 'Solo Encounter',
  perilousGlobalTemplateTag: 'Global Template',
  perilousWaveFmt: 'Wave {n}',
  perilousEliteTag: 'Elite',
  perilousNormalTag: 'Normal',
  perilousBarragesTitle: 'Observation Barrage Lexicon (157)',
  perilousBarragesLead: 'All 157 in-game observation lines shown while tailing suspects: 40 red anomaly tells and 117 white normal decoys.',
  perilousBarrageAll: 'All (157)',
  perilousBarrageRed: 'Red Anomaly (40)',
  perilousBarrageWhite: 'White Normal (117)',
  perilousBarrageSearchPlaceholder: 'Search observation lines or ID…',
  perilousShowBarragesBtn: 'Expand / Search 157 Observation Lines',
  perilousObserveRuleFmt: 'Turn {one}s · Gap {min}–{max}s · Min Display {show}s',
  replayYieldLabel: 'Replay Yield',

  crossCardEyebrow: 'City Affairs Link',
  crossItemExchangeTitle: 'Available in Curio Exchange',
  crossItemExchangeMetaFmt: '{cost} Antique Coins · {limit}{pop}',
  crossItemCurrencyTitle: 'Core City Affairs Currency / Resource',
  crossItemCurrencyDesc: 'Explore Popularity Lv.1–10 rewards, Recreational Pursuits yields, and Curio Exchange.',
  crossItemPassTitle: 'Intel Zone Commercial Pass',
  crossItemPassMetaFmt: 'Collect {n} to unlock Intel Zone "{salon}" →',
  crossItemJokerTitle: 'Scarlet Gambit Informant Unlock Card',
  crossItemJokerMetaFmt: 'Unlocks Informant "{joker}" in Scarlet Gambit →',
  crossItemDecorTitle: 'City Affairs Milestone Reward',
  crossItemDecorMetaFmt: '{source} Lv.{lv} reward →',
  crossCharSectionTitle: 'City Affairs · Salons / Gambit / Equestrian',
  crossCharSalonLabel: 'Intel Zone Dispatch Skill',
  crossCharDeckLabel: 'Scarlet Gambit Signature Deck',
  crossCharEqBannedLabel: 'Equestrian · Banned Character',
  crossCharEqBannedDesc: 'Restricted from Royal Equestrian Tournament — view rules & tracks →',
  crossCharEqQuestLabel: 'Equestrian · Quest Mandatory Rider',
  crossCharEqQuestDescFmt: 'Mandatory rider in quest track "{track}" →',
  crossMotiveExchangeTitle: 'Curio Exchange Source',
  crossMotiveExchangeDesc: 'Unlocked at Popularity Lv.10 · 500,000 Antique Coins (Limit 1) →',
  crossGiftExchangePriceFmt: 'Curio Exchange: {cost} Coins',
  crossMailCoffeeTitle: 'Related Mode: Coffeehouse',
  crossMailCoffeeDesc: 'View all 8 stages, bean/add-in groups, and 132 orders in City Affairs →',
  crossMailGambitTitle: 'Related Mode: Scarlet Gambit',
  crossMailGambitDesc: 'View 72 Informants, 6 Character Decks, and 20 Sojourn levels in City Affairs →',
  crossEnemyPerilousTitle: 'City Affairs · Perilous Target',
  crossEnemyPerilousDesc: 'Appears under "{target}" encounters — view all 16 city patrol spots →',
  crossEnemyPerilousMetaFmt: 'Appears in {n} encounter profiles ({elite} Elite / {normal} Normal) — view all 16 spots →',
  crossAchLinkTitle: 'Related City Affairs Mode',
};

const ZHTW: CityAffairsStrings = {
  ...ZH,
  overviewSubtitle: '四大常駐城中事務：知名度等級、萬能事務 4 大玩法、流動沙龍古董幣轉化與內幕交換商店。',
  backToCityAffairs: '← 返回城中動向',
  totalCrystalsLabel: '全線首通與進度晶體',
  totalShotsLabel: '解謎彈 / 演繹彈',
  totalExchangeLabel: '內幕交換商品',
  totalSalonsLabel: '流動沙龍地標',
  economyTitle: '經濟與營運板塊',
  pursuitsSectionTitle: '萬能事務 · 四大常駐玩法',
  popularitySectionTitle: '知名度等級與獎勵（Lv.1–10）',
  popularityProgressNote: '提升知名度僅消耗累計賺取的古董幣進度計數（滿級共需 2,000,000），不扣除背包內的古董幣餘額。',
  freeTimeRuleTitle: '空閒行程與古董幣換算機制',
  freeTimeRecover: '自然恢復：每 24 分鐘 1 點（每日 60 點）',
  freeTimeCap: '恢復上限 300 點 · 溢出儲存硬頂 1,000 點',
  freeTimeItemRestore: '每份「行程計劃表」恢復 {n} 點空閒行程',
  freeTimeExchangeRate: '複刷基準：1 點空閒行程 = 1,000 古董幣（咖啡 / 騎術 / 紅藤 / 高危寶箱一致）',
  freeTimeCrystalExchange: '晶體補充：60 點/次（前 4 次 60 晶體，第 5 次起 120 晶體）',
  boundaryNoticeTitle: '古董幣跨系統延伸說明',
  boundaryNoticeBody: '本模組嚴格收錄客戶端「城中動向」本體（4 處流動沙龍與 Shop 302 內幕交換）。古董幣另可用於城市地產的 3 處私有房產與 6 家大世界家具店，亦可經由主選單「發報」產出。',
  officialRuleSummary: '展開客戶端官方規則說明',
  stepCostCol: '本級進度需求',
  cumCostCol: '累計進度',
  rewardsCol: '升級獎勵',
  unlocksCol: '同期解鎖權益',
  enterSection: '進入專題 →',
  viewDetailBtn: '查看詳情 →',
  prevStageLabel: '上一關',
  nextStageLabel: '下一關',
  backToCoffee: '← 返回咖啡工坊',
  backToEquestrian: '← 返回皇家騎術競技賽',
  backToScarletGambit: '← 返回紅藤秘弈',
  prereqLabel: '前置解鎖',
  nextUnlockLabel: '後續解鎖',
  exchangeTitle: '內幕交換',
  exchangeLead: '消耗古董幣兌換反應釜晶體、6 件 5★ 動機、18 件同謀禮物、5 張紅藤名柬與互動家具（Shop 302 · 共 71 項）。',
  filterAllPop: '全部知名度門檻',
  filterPopGated: '需知名度解鎖',
  filterAllLimit: '全部限購',
  filterForever: '永久限購',
  filterUnlimited: '無限購',
  filterTimedOnly: '僅看限時商品',
  exchangeSearchPlaceholder: '搜尋商品名、ID 或關聯角色/動機…',
  limitForeverFmt: '永久限購 {n}',
  limitUnlimitedLabel: '不限購',
  reqPopLvFmt: '需知名度 Lv.{n}',
  timedWindowLabel: '限時週期',
  viewMotiveLink: '查看動機詳情 →',
  viewGiftMatrixLink: '同謀送禮速查 →',
  viewJokerLink: '查看解鎖知情者 →',
  budgetTitle: '兌換預算清單',
  budgetHint: '勾選心儀商品與數量，即時換算古董幣總額與對應空閒行程。',
  budgetSelectedCount: '已選商品',
  budgetTotalCoins: '古董幣合計',
  budgetFreeTimeNeeded: '折合空閒行程',
  budgetNaturalDays: '純自然恢復天數',
  budgetClearBtn: '清空清單',
  budgetCopyBtn: '複製清單連結',
  budgetCopiedMsg: '已複製連結',
  budgetAddBtn: '加入預算',
  salonsTitle: '流動沙龍',
  salonsLead: '資助 4 處城市沙龍地標並派遣對應角色經營，定期將房產證券轉化為古董幣（含 15 名持技能角色）。',
  salonPurchaseCost: '資助購置價',
  salonPassReq: '解鎖通行證',
  salonOutputRate: '古董幣產出',
  salonSecCostRate: '證券消耗',
  salonFreeSecTag: '0 證券消耗',
  salonEligibleChars: '專屬派遣角色',
  salonUnassignedTitle: '目前版本暫未配置沙龍技能的實裝角色（6 名）',
  salonUnassignedNote: '以下角色在目前版本暫無專屬流動沙龍派遣技能：',
  calcTitle: '流動沙龍日產與證券消耗測算器',
  calcLead: '即時測算古董幣產出、房產證券收支與目標知名度所需天數。',
  calcToggleEstate: '啟用派遣',
  calcCurrentSecLabel: '目標知名度等級',
  calcDailySecIncomeLabel: '預期每日房產證券淨收入',
  calcTargetPopLabel: '目標知名度',
  calcIncludeFreeTime: '計入每日 60 點自然空閒行程（+60,000 幣/日）',
  calcHourlyCoins: '每小時古董幣',
  calcDailyCoins: '每日古董幣總計',
  calcDailySecBurn: '每日證券消耗',
  calcSecWarning: '證券赤字：每日額外需補 {n} 證券，餘額不足時高耗沙龍將暫停產幣',
  calcSecHealthy: '證券收支充裕，全部已選沙龍可持續滿載運轉',
  calcDaysToTarget: '距目標知名度預計',
  calcMaxDailyNote: '目前版本每處沙龍開放 1 槽位（槽位 2 門檻 Lv.100 暫未開放），四處滿編最高 28,800 幣/日。',
  sgTitle: '紅藤秘弈',
  sgLead: '以 52 張紅藤牌與 72 名知情者構築高分流派的肉鴿計分牌局，首通與紅藤漫遊合計提供 990 反應釜晶體與 3 演繹彈。',
  sgTabJokers: '知情者圖鑑',
  sgTabConsumables: '秘術 · 拉格 · 強化 · 牌型',
  sgTabDecks: '角色牌組與難度',
  sgTabSojourn: '紅藤漫遊',
  sgEditionLabel: '查看版本價目',
  sgQualityAll: '全部品質',
  sgQualityFmt: '{n} 階',
  sgUnlockAll: '全部來源',
  sgUnlockDefault: '初始牌池',
  sgUnlockSojourn: '紅藤漫遊解鎖',
  sgUnlockExchange: '內幕交換解鎖',
  sgSearchPlaceholder: '搜尋知情者名稱、效果關鍵字或 ID…',
  sgBuyPrice: '買入',
  sgHandsTitle: '9 種牌型基礎分與升級滑桿',
  sgHandLevelLabel: '預覽牌型等級',
  sgChipsCol: '傳聞（籌碼）',
  sgMultCol: '可信度（倍率）',
  sgGrowthCol: '每級成長',
  sgHandCol: '牌型與規則',
  sgExampleCol: '牌型示例',
  sgStageCol: '關卡 / 難度',
  sgFirstClearCol: '首通獎勵',
  sgSojournExpCol: '窺秘度',
  sgSojournUnlocksCol: '解鎖知情者',
  sgEditionsTitle: '4 種特殊版本加成',
  sgBuffsTitle: '8 種牌面印記強化',
  sgTarotsTitle: '18 張秘術牌（火漆印章）',
  sgPlanetsTitle: '9 張拉格汽水（牌型升級）',
  sgPacksTitle: '3 種桌邊卡包',
  sgPackSummaryFmt: '抽 {draw} 選 {pick} · 售價 {price} 線索',
  sgSojournTitle: '紅藤漫遊 · 20 級進度獎勵（每級 100 窺秘度）',
  sgDeckLevelsCountFmt: '{n} 個難度關卡',
  sgHellRoundLabel: '紅藤盡頭起始回合',
  sgRelatedMailLabel: '關聯雀鳥信件',
  sgRelatedAchLabel: '關聯成就',
  sgStoneCardNoIcon: '3D 液銀卡面',
  coffeeStagesTitle: '日常營業與峰值營業關卡（8 關）',
  coffeeNormalTag: '日常營業',
  coffeeEndlessTag: '峰值營業',
  coffeeRankRewardsLabel: 'S / A / B 首通獎勵',
  coffeeReplayLabel: '複刷消耗與產幣',
  coffeeRecipeTitle: '咖啡豆 · 配料互斥組 · 風味速查',
  coffeeBeansTitle: '3 種香型咖啡豆',
  coffeeAddinsTitle: '7 種配料（同組互斥）',
  coffeeFlavorsTitle: '11 種風味標籤',
  coffeeGroupFmt: '互斥組 {n}',
  coffeeFoamBadge: '需蒸汽打發',
  coffeeOrdersTitle: '全部顧客訂單參考庫（132 條）',
  coffeeOrdersLead: '支援按咖啡豆香型、杯型與關鍵字篩選全部訂單文案及製作提示。',
  coffeeOrdersSearchPlaceholder: '搜尋訂單台詞、風味或製作提示…',
  coffeeShowOrdersBtn: '展開 / 檢索 132 條訂單',
  eqTitle: '皇家騎術競技賽',
  eqLead: '馳騁白銀城 4 條常規賽道角逐 1st / 2nd / 3rd 名次首通獎勵（共 240 反應釜晶體），複刷每 25 點空閒行程獲 25,000 古董幣。',
  eqTracksTitle: '4 條常規競技賽道',
  eqQuestTracksTitle: '2 條劇情任務專屬賽道',
  eqRidersTitle: '專屬 AI 陪跑騎手',
  eqItemsTitle: '賽道機關與障礙圖鑑',
  eqPlaceRewardsTitle: '名次首通獎勵（1st / 2nd / 3rd）',
  eqPlaceRewardsHint: '達成更高名次可一次性領取全部低檔未領獎勵（奪得第 1 名即領全三檔 60 反應釜晶體）。',
  eqGalleryTitle: '官方賽道圖集（4 視圖）',
  eqSvgTitle: '賽道向量平面圖與機關分布',
  eqSvgLegendHint: '點擊下方圖例可高亮對應類型的賽道機關點位',
  eqRidersSectionTitle: '專屬陪跑 AI 騎手與橡皮筋拉鋸曲線（3 名）',
  eqRulesTitle: '騎術賽場通用規則與機關圖鑑',
  eqQuestInfoTitle: '任務限定賽道配置',
  sgCrossDeckTitle: '同難度跨牌組一鍵切換',
  sgModifiersTitle: '關卡規則修飾與環境詞條',
  sgCurveTitle: '逐回合目標積分曲線（對數刻度）',
  sgRoundsTableTitle: '完整逐回合明細表',
  sgShopTitle: '桌邊服務商店掉落率與宿命機率',
  sgFirstRunTitle: '首次遊玩教學專屬：R1–R3 必出商店與 R1–R5 固定牌序',
  coffeeStarTitle: '三星評星條件',
  coffeeScoreOverviewTitle: '理論得分與計分機制',
  coffeeTimelineTitle: '逐單刷單時間軸',
  coffeeEndlessCalcTitle: '峰值營業 50 檔營收換算器',
  coffeeEndlessPhasesTitle: '3 階段動態難度訂單池',
  perilousTitle: '偵破高危人員',
  perilousLead: '追蹤潛藏在城內 16 處巡邏點位的凶戾狼人、白熱蠟屍與狂嘯女妖，消耗空閒行程開啟寶箱贏取古董幣與突破素材。',
  perilousTargetsTitle: '3 類高危目標檔案',
  perilousSpotsTitle: '16 處城內潛藏點位座標（權威街區）',
  perilousProfilesTitle: '34 組偵破檔案、敵方波次與寶箱收益',
  perilousPersonalitiesTitle: '6 種目標性格與風險階梯',
  perilousDangerFmt: '危險度 Lv.{n}',
  perilousRangeFmt: '巡邏半徑 {n}',
  perilousLinkedEnemies: '關聯實裝敵人',
  perilousSpotsCountFmt: '{n} 處點位',
  perilousTargetCol: '高危目標',
  perilousRegionCol: '區域 / 權威街區',
  perilousCoordsCol: '地圖座標 (X, Y, Z)',
  perilousRangeCol: '巡邏方式與半徑',
  perilousPersonalitiesCol: '目標性格',
  perilousRewardsCol: '偵破獎勵預覽',
  perilousBarragesTitle: '觀察彈幕詞庫（157 條）',
  perilousBarragesLead: '追蹤觀察目標時飄出的全量 157 條客戶端觀察詞條：40 條紅字代表異變破綻，117 條白字為常態干擾。',
  perilousShowBarragesBtn: '展開 / 檢索 157 條觀察彈幕',
  replayYieldLabel: '單次複刷換算',
  crossCardEyebrow: '城中動向聯動',
  crossItemExchangeTitle: '可在「城中動向 · 內幕交換」兌換',
  crossItemExchangeMetaFmt: '售價 {cost} 古董幣 · {limit}{pop}',
  crossItemCurrencyTitle: '「城中動向」核心流通道具',
  crossItemCurrencyDesc: '前往城中動向查看知名度 Lv.1–10 進度獎勵、萬能事務產幣效率與內幕交換商店。',
  crossItemPassTitle: '流動沙龍開業商業通行證',
  crossItemPassMetaFmt: '集齊 {n} 份解鎖流動沙龍「{salon}」→',
  crossItemJokerTitle: '紅藤秘弈 · 知情者解鎖名柬',
  crossItemJokerMetaFmt: '自動解鎖知情者「{joker}」加入牌池 →',
  crossItemDecorTitle: '城中動向專屬里程碑獎勵',
  crossItemDecorMetaFmt: '{source} Lv.{lv} 達成獎勵 →',
  crossCharSectionTitle: '城中動向 · 沙龍 / 紅藤 / 騎術',
  crossCharSalonLabel: '流動沙龍派遣技能',
  crossCharDeckLabel: '紅藤秘弈專屬牌組',
  crossCharEqBannedLabel: '皇家騎術 · 禁賽提示',
  crossCharEqBannedDesc: '該角色不可參加皇家騎術競技賽，點擊查看賽場規則與全賽道 →',
  crossCharEqQuestLabel: '皇家騎術 · 任務強制騎手',
  crossCharEqQuestDescFmt: '劇情任務限定賽道「{track}」強制出戰角色 →',
  crossMotiveExchangeTitle: '城中動向 · 內幕交換獲取',
  crossMotiveExchangeDesc: '知名度 Lv.10 解鎖，可在內幕交換以 500,000 古董幣永久兌換 1 次 →',
  crossGiftExchangePriceFmt: '內幕交換 {cost} 古董幣',
  crossMailCoffeeTitle: '關聯玩法：咖啡工坊',
  crossMailCoffeeDesc: '前往城中動向查看咖啡工坊 8 關獎勵、配方互斥與 132 條顧客訂單 →',
  crossMailGambitTitle: '關聯玩法：紅藤秘弈',
  crossMailGambitDesc: '前往城中動向查看 72 張知情者圖鑑、6 套牌組與 20 級紅藤漫游 →',
  crossEnemyPerilousTitle: '城中動向 · 偵破高危人員目標',
  crossEnemyPerilousDesc: '該敵人屬於「{target}」高危潛藏檔案，查看全城 16 處潛藏點位 →',
  crossEnemyPerilousMetaFmt: '現身 {n} 組偵破檔案（{elite} 精英 / {normal} 普通）· 查看全城 16 處潛藏點位 →',
  crossAchLinkTitle: '關聯「城中動向」玩法專題',
};

const JA: CityAffairsStrings = {
  ...EN,
  overviewSubtitle: '知名度レベル、万能事務 4 モード、移動サロン、情報交換ショップ（Shop 302）を網羅。',
  backToCityAffairs: '← 街の動向へ戻る',
  economyTitle: '経済・運営セクション',
  pursuitsSectionTitle: '万能事務 · 4 つの常設コンテンツ',
  popularitySectionTitle: '知名度レベル報酬（Lv.1–10）',
  officialRuleSummary: '公式ルール説明を開く',
  enterSection: '詳細を見る →',
  exchangeTitle: '情報交換',
  salonsTitle: '移動サロン',
  sgTitle: '紅藤の秘弈',
  coffeeTitle: 'コーヒー工房',
  eqTitle: '王立馬術競技会',
  perilousTitle: '高危険人物の摘発',
  budgetTitle: '交換予算リスト',
  calcTitle: '移動サロン収益・証券シミュレーター',
  crossCardEyebrow: '街の動向 連携',
  crossCharSectionTitle: '街の動向 · 移動サロン & 紅藤デッキ',
  crossMotiveExchangeTitle: '街の動向 · 情報交換で入手',
  crossMotiveExchangeDesc: '知名度 Lv.10 解放・アンティークコイン 500,000 で 1 回交換可能 →',
  crossGiftExchangePriceFmt: '情報交換 {cost} コイン',
};

const KO: CityAffairsStrings = {
  ...EN,
  overviewSubtitle: '인지도 레벨, 만능 사무 4대 콘텐츠, 순회 살롱 및 내부 정보 교환 상점(Shop 302) 총정리.',
  backToCityAffairs: '← 도시 동향으로 돌아가기',
  economyTitle: '경제 및 운영',
  pursuitsSectionTitle: '만능 사무 · 4대 상시 콘텐츠',
  popularitySectionTitle: '인지도 레벨 보상 (Lv.1–10)',
  officialRuleSummary: '공식 규칙 안내 보기',
  enterSection: '바로가기 →',
  exchangeTitle: '내부 정보 교환',
  salonsTitle: '순회 살롱',
  budgetTitle: '교환 예산 계산기',
  calcTitle: '순회 살롱 수익·증권 계산기',
  crossCardEyebrow: '도시 동향 연동',
  crossCharSectionTitle: '도시 동향 · 순회 살롱 & 덱',
  crossMotiveExchangeTitle: '도시 동향 · 내부 정보 교환 획득',
  crossGiftExchangePriceFmt: '내부 정보 교환 {cost} 코인',
};

export const CITY_AFFAIRS_STRINGS: Record<Locale, CityAffairsStrings> = {
  zh: ZH,
  en: EN,
  ko: KO,
  zhtw: ZHTW,
  ja: JA,
  de: {
    ...EN,
    backToCityAffairs: '← Zurück zu Geschehen',
    exchangeTitle: 'Kuriositätentausch',
    salonsTitle: 'Info-Salon',
    crossCardEyebrow: 'Geschehen',
  },
  es: {
    ...EN,
    backToCityAffairs: '← Volver a Asuntos urbanos',
    exchangeTitle: 'Intercambio de piezas de colección',
    salonsTitle: 'Zona de información',
    crossCardEyebrow: 'Asuntos urbanos',
  },
  fr: {
    ...EN,
    backToCityAffairs: '← Retour aux Affaires urbaines',
    exchangeTitle: 'Bourse aux curiosités',
    salonsTitle: 'Zone de renseignement',
    crossCardEyebrow: 'Affaires urbaines',
  },
  id: {
    ...EN,
    backToCityAffairs: '← Kembali ke Kabar Kota',
    exchangeTitle: 'Pertukaran Barang Unik',
    salonsTitle: 'Zona Intel',
    crossCardEyebrow: 'Kabar Kota',
  },
  pt: {
    ...EN,
    backToCityAffairs: '← Voltar para Assuntos da Cidade',
    exchangeTitle: 'Troca de Artefatos',
    salonsTitle: 'Zona de Inteligência',
    crossCardEyebrow: 'Assuntos da Cidade',
  },
  ru: {
    ...EN,
    backToCityAffairs: '← Назад к «Пульс города»',
    exchangeTitle: 'Обмен редкостей',
    salonsTitle: 'Информационная зона',
    crossCardEyebrow: 'Пульс города',
  },
  th: {
    ...EN,
    backToCityAffairs: '← กลับไปที่ความเคลื่อนไหวในเมือง',
    exchangeTitle: 'แลกเปลี่ยนข่าววงใน',
    salonsTitle: 'โซนข่าวกรอง',
    crossCardEyebrow: 'ความเคลื่อนไหวในเมือง',
  },
};
