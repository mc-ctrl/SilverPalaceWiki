import type { Locale } from './i18n';

export interface ReactorLocalePack {
  tabCatalog: string;
  tabSynergies: string;
  tabSimulator: string;
  disambigLead: string;
  disambigHotelLink: string;
  disambigGuideLink: string;
  searchPlaceholder: string;
  allGemTypes: string;
  allTags: string;
  allSources: string;
  sourcePoiBoss: string;
  sourceCommission: string;
  sourceMainQuest: string;
  standaloneLabel: string;
  synergyLabel: string;
  roleCore: string;
  roleEnhancer: string;
  roleTeamPayoff: string;
  powerRulesTitle: string;
  slotCostHeading: string;
  slotNth: string;
  slotCumulative: string;
  worldLevelCapsTitle: string;
  crisisLevelLabel: string;
  teamLevelReq: string;
  powerCapLabel: string;
  unlockQuestLabel: string;
  noElementLockNote: string;
  officialRuleSummary: string;
  synergyMapTitle: string;
  synergyMapSubtitle: string;
  synergyTryInSim: string;
  hiddenNotesTitle: string;
  hiddenNotesMap: Record<string, string>;
  effectSectionTitle: string;
  sourceSectionTitle: string;
  relatedSynergyTitle: string;
  recommendedCharsTitle: string;
  recommendedCharsEmpty: string;
  uniquePerTeamBadge: string;
  tacticalTriggerBadge: string;
  coordsLabel: string;
  charSectionSubtitle: string;
  charBatch1Label: string;
  charOpenSimulator: string;
  simTitle: string;
  simSubtitle: string;
  simCrisisSelect: string;
  simPowerUsage: string;
  simQuickEquip: string;
  simClearAll: string;
  simCopyLink: string;
  simLinkCopied: string;
  simSlotTitle: string;
  simPickCharacter: string;
  simEmptySlot: string;
  simAddCatalyst: string;
  simRemove: string;
  simEquippedElsewhere: string;
  simOverLimit: string;
  simActiveSynergies: string;
  simNoActiveSynergies: string;
  simActiveEffects: string;
  simNoEffects: string;
  simPickerTitle: string;
  simPickerSearch: string;
  simNeedTeamForQuick: string;
  simNoQuickChanges: string;
  simFullCombo: string;
  simPartialCombo: string;
  simCharPowerUnit: string;
}

const ZH: ReactorLocalePack = {
  tabCatalog: '全部催化剂',
  tabSynergies: '体系图谱与功率规则',
  tabSimulator: '配队功率模拟器',
  disambigLead: '本模块收录常规大世界与副本配队所用的 21 种反应釜催化剂。',
  disambigHotelLink: '前往希尔伯特旅馆局内催化剂（269 种）→',
  disambigGuideLink: '阅读《战斗与数值机制导论》谐振章节 →',
  searchPlaceholder: '搜索催化剂名称、效果、体系、街区或编号…',
  allGemTypes: '全部归类',
  allTags: '全部体系/标签',
  allSources: '全部获取途径',
  sourcePoiBoss: '大世界「对决强敌」',
  sourceCommission: '心境突破委托',
  sourceMainQuest: '主线委托',
  standaloneLabel: '独立触发',
  synergyLabel: '联动体系',
  roleCore: '体系核心',
  roleEnhancer: '机制强化',
  roleTeamPayoff: '全队收益',
  powerRulesTitle: '反应釜功率与危情扩容规则',
  slotCostHeading: '单角色装配槽位消耗（累加制）',
  slotNth: '第 {n} 槽',
  slotCumulative: '装 {n} 枚合计 {sum} 功率',
  worldLevelCapsTitle: '危情等级与全队功率上限',
  crisisLevelLabel: '危情等级',
  teamLevelReq: '需侦探等级',
  powerCapLabel: '全队功率上限',
  unlockQuestLabel: '突破考核委托',
  noElementLockNote:
    'Release 1.0 实证说明：现行 21 枚催化剂均未配置队伍属性硬锁，归类图标仅作流派标识；实际装配仅受全队功率上限、单人上限 3 枚与同队唯一性约束。',
  officialRuleSummary: '官方游戏内说明',
  synergyMapTitle: '5 套催化剂联动体系',
  synergyMapSubtitle: '每套体系由核心触发件、机制增幅件与全队收益件构成，可跨角色自由分配以优化功率。',
  synergyTryInSim: '在模拟器中预装此体系',
  hiddenNotesTitle: '跨体系联动实测注记',
  hiddenNotesMap: {
    shared_insight_doubler:
      '实测跨体系联动：本催化剂与「异火盐」共用同一【识破】状态且叠层速率共享翻倍增益——同角色同时携带「异火矿」时，本催化剂的【识破】获取速率同样翻倍。',
    shared_insight_doubler_provider:
      '实测跨体系联动：本催化剂提供的【识破】叠层翻倍不仅作用于「异火盐」，同角色携带「重黑铅」（化解）或「方铅矿」（闪避）时，其【识破】获取速率同样翻倍。',
  },
  effectSectionTitle: '催化剂效果',
  sourceSectionTitle: '获取途径',
  relatedSynergyTitle: '同体系联动催化剂',
  recommendedCharsTitle: '官方推荐装配角色（第一批次）',
  recommendedCharsEmpty: '该催化剂在官方一键装配中归入第二批次通用候选池。',
  uniquePerTeamBadge: '全队唯一',
  tacticalTriggerBadge: '奇袭技触发',
  coordsLabel: '坐标',
  charSectionSubtitle: '以下为游戏内「一键装配」为该角色配置的第一批次核心反应釜催化剂。',
  charBatch1Label: '第一批次核心推荐',
  charOpenSimulator: '在反应釜模拟器中以此角色组队 →',
  simTitle: '交互式反应釜配队与功率模拟器',
  simSubtitle: '自由编组 4 人小队、配置危情等级与反应釜催化剂，实时校验 1 / 2 / 4 累加功率、同队唯一性与联动体系激活状态。',
  simCrisisSelect: '危情等级',
  simPowerUsage: '当前队伍功率',
  simQuickEquip: '一键官方推荐装配',
  simClearAll: '清空配置',
  simCopyLink: '复制分享链接',
  simLinkCopied: '已复制配队链接',
  simSlotTitle: '编队位 {n}',
  simPickCharacter: '选择角色…',
  simEmptySlot: '未编入角色',
  simAddCatalyst: '+ 装配催化剂',
  simRemove: '移除',
  simEquippedElsewhere: '队友已装',
  simOverLimit: '超出功率上限',
  simActiveSynergies: '体系联动监测',
  simNoActiveSynergies: '装配流血 / 木星 / 引雷 / 灼烧 / 创伤体系催化剂后，此处将实时显示联动完整度。',
  simActiveEffects: '已装配催化剂效果汇总',
  simNoEffects: '尚未装配任何催化剂。请先选择角色，或点击「一键官方推荐装配」。',
  simPickerTitle: '为 {name} 选择第 {slot} 槽催化剂（+{cost} 功率）',
  simPickerSearch: '筛选催化剂…',
  simNeedTeamForQuick: '请至少选择 1 名角色后再使用一键官方推荐装配。',
  simNoQuickChanges: '当前功率上限下已无更多可装入的推荐催化剂。',
  simFullCombo: '完整激活',
  simPartialCombo: '部分激活',
  simCharPowerUnit: '功率',
};

const EN: ReactorLocalePack = {
  tabCatalog: 'All Catalysts',
  tabSynergies: 'Synergies & Power Rules',
  tabSimulator: 'Team Power Simulator',
  disambigLead: 'This module covers the 21 permanent Reactor Catalysts used in standard overworld & dungeon teams.',
  disambigHotelLink: "Looking for Hilbert's Hotel run-only Catalysts (269)? →",
  disambigGuideLink: 'Read Resonance Mechanics in the Combat Guide →',
  searchPlaceholder: 'Search catalyst name, effect, synergy, district, or ID…',
  allGemTypes: 'All Categories',
  allTags: 'All Synergies / Tags',
  allSources: 'All Sources',
  sourcePoiBoss: 'Powerful Adversary POI',
  sourceCommission: 'Mental Breakthrough',
  sourceMainQuest: 'Main Quest',
  standaloneLabel: 'Standalone',
  synergyLabel: 'Synergy',
  roleCore: 'Core Enabler',
  roleEnhancer: 'Enhancer',
  roleTeamPayoff: 'Team Payoff',
  powerRulesTitle: 'Reactor Power & Crisis Level Scaling',
  slotCostHeading: 'Per-Character Slot Cost (Additive)',
  slotNth: 'Slot {n}',
  slotCumulative: '{n} equipped = {sum} Power',
  worldLevelCapsTitle: 'Crisis Level Team Power Caps',
  crisisLevelLabel: 'Crisis Level',
  teamLevelReq: 'Req. Detective Lv.',
  powerCapLabel: 'Team Power Cap',
  unlockQuestLabel: 'Breakthrough Quest',
  noElementLockNote:
    'Release 1.0 verified behavior: None of the 21 active catalysts impose a hard team-element lock. Category icons serve as archetype markers only; equipping is governed solely by Team Power Cap, 3-per-character limit, and 1-per-team uniqueness.',
  officialRuleSummary: 'Official In-Game Rules',
  synergyMapTitle: '5 Catalyst Synergy Archetypes',
  synergyMapSubtitle:
    'Each archetype combines a core trigger, a mechanic enhancer, and a team payoff—distributable across teammates to optimize power efficiency.',
  synergyTryInSim: 'Load in Simulator',
  hiddenNotesTitle: 'Verified Cross-Synergy Notes',
  hiddenNotesMap: {
    shared_insight_doubler:
      'Verified cross-synergy: This catalyst shares the same Anticipation status and stack-doubling bonus with Blaze Salts. Equipping Galmei on the same character also doubles Anticipation stack gain here.',
    shared_insight_doubler_provider:
      'Verified cross-synergy: This catalyst doubles Anticipation gain not only for Blaze Salts, but also for Heavy Black Lead (Parry) and Galena (Dodge) when equipped on the same character.',
  },
  effectSectionTitle: 'Catalyst Effect',
  sourceSectionTitle: 'Acquisition Source',
  relatedSynergyTitle: 'Synergy Companions',
  recommendedCharsTitle: 'Official Recommended Characters (Batch 1)',
  recommendedCharsEmpty: 'Assigned to the Batch 2 general fallback pool in official Quick Equip.',
  uniquePerTeamBadge: 'Unique per Team',
  tacticalTriggerBadge: 'Tactical Assault Trigger',
  coordsLabel: 'Coords',
  charSectionSubtitle: 'Official Batch 1 Reactor Catalysts configured for this character in Quick Equip.',
  charBatch1Label: 'Batch 1 Core Picks',
  charOpenSimulator: 'Build a team with this character in the Reactor Simulator →',
  simTitle: 'Interactive Reactor Team & Power Simulator',
  simSubtitle:
    'Assemble up to 4 characters, select your Crisis Level, and test 1/2/4 additive power budgets, uniqueness rules, and synergy triggers in real time.',
  simCrisisSelect: 'Crisis Level',
  simPowerUsage: 'Team Power',
  simQuickEquip: 'Official Quick Equip',
  simClearAll: 'Clear All',
  simCopyLink: 'Copy Share Link',
  simLinkCopied: 'Build link copied',
  simSlotTitle: 'Slot {n}',
  simPickCharacter: 'Select character…',
  simEmptySlot: 'Empty slot',
  simAddCatalyst: '+ Equip Catalyst',
  simRemove: 'Remove',
  simEquippedElsewhere: 'In use',
  simOverLimit: 'Exceeds Power Cap',
  simActiveSynergies: 'Synergy Tracker',
  simNoActiveSynergies: 'Equip Bleed, Jovian, Thundercall, Scorch, or Trauma catalysts to track active synergies.',
  simActiveEffects: 'Equipped Catalyst Effects',
  simNoEffects: 'No catalysts equipped yet. Pick characters above or click "Official Quick Equip".',
  simPickerTitle: 'Select Slot {slot} Catalyst for {name} (+{cost} Power)',
  simPickerSearch: 'Filter catalysts…',
  simNeedTeamForQuick: 'Select at least 1 character before running Official Quick Equip.',
  simNoQuickChanges: 'No additional recommended catalysts fit within the remaining power cap.',
  simFullCombo: 'Full Synergy',
  simPartialCombo: 'Partial',
  simCharPowerUnit: 'Power',
};

const ZHTW: ReactorLocalePack = {
  ...ZH,
  tabCatalog: '全部催化劑',
  tabSynergies: '體系圖譜與功率規則',
  tabSimulator: '配隊功率模擬器',
  disambigLead: '本模組收錄常規大世界與副本配隊所用的 21 種反應釜催化劑。',
  disambigHotelLink: '前往希爾伯特旅館局內催化劑（269 種）→',
  disambigGuideLink: '閱讀《戰鬥與數值機制導論》諧振章節 →',
  searchPlaceholder: '搜尋催化劑名稱、效果、體系、街區或編號…',
  allGemTypes: '全部歸類',
  allTags: '全部體系/標籤',
  allSources: '全部獲取途徑',
  sourcePoiBoss: '大世界「對決強敵」',
  sourceCommission: '心境突破委託',
  sourceMainQuest: '主線委託',
  standaloneLabel: '獨立觸發',
  synergyLabel: '聯動體系',
  roleCore: '體系核心',
  roleEnhancer: '機制強化',
  roleTeamPayoff: '全隊收益',
  powerRulesTitle: '反應釜功率與危情擴容規則',
  slotCostHeading: '單角色裝配槽位消耗（累加制）',
  slotCumulative: '裝 {n} 枚合計 {sum} 功率',
  worldLevelCapsTitle: '危情等級與全隊功率上限',
  crisisLevelLabel: '危情等級',
  teamLevelReq: '需偵探等級',
  powerCapLabel: '全隊功率上限',
  unlockQuestLabel: '突破考核委託',
  noElementLockNote:
    'Release 1.0 實證說明：現行 21 枚催化劑均未設定隊伍屬性硬鎖，歸類圖示僅作流派標識；實際裝配僅受全隊功率上限、單人上限 3 枚與同隊唯一性約束。',
  officialRuleSummary: '官方遊戲內說明',
  synergyMapTitle: '5 套催化劑聯動體系',
  synergyMapSubtitle: '每套體系由核心觸發件、機制增幅件與全隊收益件構成，可跨角色自由分配以最佳化功率。',
  synergyTryInSim: '在模擬器中預裝此體系',
  hiddenNotesTitle: '跨體系聯動實測註記',
  hiddenNotesMap: {
    shared_insight_doubler:
      '實測跨體系聯動：本催化劑與「異火鹽」共用同一【識破】狀態且疊層速率共享翻倍增益——同角色同時攜帶「異火礦」時，【識破】獲取速率同樣翻倍。',
    shared_insight_doubler_provider:
      '實測跨體系聯動：本催化劑提供的【識破】疊層翻倍不僅作用於「異火鹽」，同角色攜帶「重黑鉛」或「方鉛礦」時，其【識破】獲取速率同樣翻倍。',
  },
  effectSectionTitle: '催化劑效果',
  sourceSectionTitle: '獲取途徑',
  relatedSynergyTitle: '同體系聯動催化劑',
  recommendedCharsTitle: '官方推薦裝配角色（第一批次）',
  recommendedCharsEmpty: '該催化劑在官方一鍵裝配中歸入第二批次通用候選池。',
  uniquePerTeamBadge: '全隊唯一',
  tacticalTriggerBadge: '奇襲技觸發',
  coordsLabel: '座標',
  charSectionSubtitle: '以下為遊戲內「一鍵裝配」為該角色配置的第一批次核心反應釜催化劑。',
  charBatch1Label: '第一批次核心推薦',
  charOpenSimulator: '在反應釜模擬器中以此角色組隊 →',
  simTitle: '互動式反應釜配隊與功率模擬器',
  simSubtitle: '自由編組 4 人小隊、配置危情等級與反應釜催化劑，即時校驗 1 / 2 / 4 累加功率、同隊唯一性與聯動體系啟用狀態。',
  simCrisisSelect: '危情等級',
  simPowerUsage: '當前隊伍功率',
  simQuickEquip: '一鍵官方推薦裝配',
  simClearAll: '清空配置',
  simCopyLink: '複製分享連結',
  simLinkCopied: '已複製配隊連結',
  simSlotTitle: '編隊位 {n}',
  simPickCharacter: '選擇角色…',
  simEmptySlot: '未編入角色',
  simAddCatalyst: '+ 裝配催化劑',
  simRemove: '移除',
  simEquippedElsewhere: '隊友已裝',
  simOverLimit: '超出功率上限',
  simActiveSynergies: '體系聯動監測',
  simNoActiveSynergies: '裝配流血 / 木星 / 引雷 / 灼燒 / 創傷體系催化劑後，此處將即時顯示聯動完整度。',
  simActiveEffects: '已裝配催化劑效果彙總',
  simNoEffects: '尚未裝配任何催化劑。請先選擇角色，或點擊「一鍵官方推薦裝配」。',
  simPickerTitle: '為 {name} 選擇第 {slot} 槽催化劑（+{cost} 功率）',
  simPickerSearch: '篩選催化劑…',
  simNeedTeamForQuick: '請至少選擇 1 名角色後再使用一鍵官方推薦裝配。',
  simNoQuickChanges: '當前功率上限下已無更多可裝入的推薦催化劑。',
  simFullCombo: '完整啟用',
  simPartialCombo: '部分啟用',
  simCharPowerUnit: '功率',
};

const JA: ReactorLocalePack = {
  ...EN,
  tabCatalog: '触媒一覧',
  tabSynergies: 'シナジーとパワー規則',
  tabSimulator: '編成パワーシミュレーター',
  disambigLead: '通常探索・ダンジョン編成で装備する 21 種のリアクター触媒を収録しています。',
  disambigHotelLink: 'ヒルベルトホテル専用触媒（269 種）を見る →',
  disambigGuideLink: '戦闘メカニズム解説の共振章を読む →',
  searchPlaceholder: '触媒名、効果、シナジー、エリア、ID で検索…',
  allGemTypes: 'すべての分類',
  allTags: 'すべてのタグ',
  allSources: 'すべての入手先',
  sourcePoiBoss: '強敵との対決（POI）',
  sourceCommission: '心境突破依頼',
  sourceMainQuest: 'メイン依頼',
  standaloneLabel: '単体発動',
  synergyLabel: 'シナジー',
  roleCore: 'コア発動',
  roleEnhancer: '強化',
  roleTeamPayoff: '全体恩恵',
  powerRulesTitle: 'リアクターのパワー消費と上限ルール',
  slotCostHeading: 'キャラ別スロット消費（加算式）',
  slotNth: 'スロット {n}',
  slotCumulative: '{n} 個装備で計 {sum} パワー',
  worldLevelCapsTitle: '危険度レベル別チームパワー上限',
  crisisLevelLabel: '危険度レベル',
  teamLevelReq: '必要探偵Lv',
  powerCapLabel: 'チームパワー上限',
  unlockQuestLabel: '突破依頼',
  noElementLockNote:
    'Release 1.0 検証結果：現行の 21 種の触媒には編成属性ロックが設定されていません。分類アイコンはビルド傾向の目印であり、装備条件はチームパワー上限・1人最大3個・チーム内重複不可のみです。',
  officialRuleSummary: 'ゲーム内公式説明',
  synergyMapTitle: '5 つの触媒シナジー体系',
  synergyMapSubtitle:
    '各体系はコア発動・強化・全体恩恵の触媒で構成され、仲間同士で分担してパワー効率を最適化できます。',
  synergyTryInSim: 'シミュレーターに読み込む',
  hiddenNotesTitle: 'クロスシナジー検証メモ',
  hiddenNotesMap: {
    shared_insight_doubler:
      '検証済みクロスシナジー：この触媒は「異火塩」と同一の【見破り】スタックを共有しており、同一キャラに「異火鉱」を併用すると獲得速度も同様に2倍になります。',
    shared_insight_doubler_provider:
      '検証済みクロスシナジー：この触媒による【見破り】獲得量2倍は「異火塩」だけでなく、同一キャラが装備した「重黒鉛」（パリィ）や「方鉛鉱」（回避）にも適用されます。',
  },
  effectSectionTitle: '触媒効果',
  sourceSectionTitle: '入手方法',
  relatedSynergyTitle: '同シナジーの触媒',
  recommendedCharsTitle: '公式おすすめ装備キャラ（第1候補）',
  recommendedCharsEmpty: '公式一括装備では第2候補の汎用枠として扱われます。',
  uniquePerTeamBadge: 'チーム重複不可',
  tacticalTriggerBadge: '奇襲技で発動',
  coordsLabel: '座標',
  charSectionSubtitle: 'ゲーム内「一括装備」でこのキャラに設定されている第1候補のリアクター触媒です。',
  charBatch1Label: '第1候補おすすめ',
  charOpenSimulator: 'このキャラでリアクター編成を試す →',
  simTitle: 'リアクター編成・パワーシミュレーター',
  simSubtitle:
    '最大 4 人のパーティと危険度レベルを設定し、1 / 2 / 4 加算式パワー消費、チーム重複制限、シナジー発動状況をリアルタイムで検証できます。',
  simCrisisSelect: '危険度レベル',
  simPowerUsage: '現在パワー',
  simQuickEquip: '公式おすすめ一括装備',
  simClearAll: 'リセット',
  simCopyLink: '共有リンクをコピー',
  simLinkCopied: 'リンクをコピーしました',
  simSlotTitle: '編成枠 {n}',
  simPickCharacter: 'キャラを選択…',
  simEmptySlot: '未編成',
  simAddCatalyst: '+ 触媒を装備',
  simRemove: '外す',
  simEquippedElsewhere: '他キャラ装備中',
  simOverLimit: 'パワー上限超過',
  simActiveSynergies: 'シナジー発動状況',
  simNoActiveSynergies: '出血・木星・引雷・灼熱・外傷体系の触媒を装備すると、連動状況がここに表示されます。',
  simActiveEffects: '装備中の触媒効果まとめ',
  simNoEffects: 'まだ触媒が装備されていません。キャラを選ぶか「公式おすすめ一括装備」を押してください。',
  simPickerTitle: '{name} のスロット {slot} に触媒を選択（+{cost} パワー）',
  simPickerSearch: '触媒を絞り込む…',
  simNeedTeamForQuick: '公式おすすめ一括装備を使う前に、最低 1 名のキャラを選択してください。',
  simNoQuickChanges: '残りパワー上限内で追加できるおすすめ触媒はありません。',
  simFullCombo: '完全発動',
  simPartialCombo: '一部発動',
  simCharPowerUnit: 'パワー',
};

const KO: ReactorLocalePack = {
  ...EN,
  tabCatalog: '전체 촉매제',
  tabSynergies: '시너지 및 출력 규칙',
  tabSimulator: '파티 출력 시뮬레이터',
  disambigLead: '일반 필드 및 던전 편성에 장착하는 21종의 리액터 촉매제를 수록했습니다.',
  disambigHotelLink: '힐베르트 호텔 전용 촉매제(269종) 보기 →',
  disambigGuideLink: '전투 메커니즘 가이드 공명 편 보기 →',
  searchPlaceholder: '촉매제 이름, 효과, 시너지, 구역 또는 ID 검색…',
  allGemTypes: '전체 분류',
  allTags: '전체 시너지/태그',
  allSources: '전체 획득처',
  sourcePoiBoss: '강적과 대결하기 (POI)',
  sourceCommission: '심경 돌파 의뢰',
  sourceMainQuest: '메인 의뢰',
  standaloneLabel: '단독 발동',
  synergyLabel: '시너지',
  roleCore: '핵심 발동',
  roleEnhancer: '강화',
  roleTeamPayoff: '파티 버프',
  powerRulesTitle: '리액터 출력 규칙 및 상한',
  slotCostHeading: '캐릭터별 슬롯 소모(누적)',
  slotNth: '{n}번 슬롯',
  slotCumulative: '{n}개 장착 = 총 {sum} 출력',
  worldLevelCapsTitle: '위기 등급별 파티 출력 상한',
  crisisLevelLabel: '위기 등급',
  teamLevelReq: '필요 탐정 Lv.',
  powerCapLabel: '출력 상한',
  unlockQuestLabel: '돌파 의뢰',
  noElementLockNote:
    'Release 1.0 검증 기준: 현행 21종 촉매제는 파티 속성 제한이 없습니다. 분류 아이콘은 아키타입 구분용이며, 장착은 파티 출력 상한·캐릭터당 최대 3개·파티 내 중복 불가 규칙만 따릅니다.',
  officialRuleSummary: '공식 인게임 안내',
  synergyMapTitle: '5대 촉매제 시너지 체계',
  synergyMapSubtitle:
    '각 시너지는 핵심 발동·강화·파티 버프 촉매제로 구성되며, 팀원에게 분산 장착해 출력 효율을 높일 수 있습니다.',
  synergyTryInSim: '시뮬레이터에서 불러오기',
  hiddenNotesTitle: '교차 시너지 검증 노트',
  hiddenNotesMap: {
    shared_insight_doubler:
      '교차 시너지 검증: 이 촉매제는 동일한 【간파】 중첩 상태를 공유하므로, 같은 캐릭터가 이화광을 함께 장착하면 중첩 획득 속도도 동일하게 2배가 됩니다.',
    shared_insight_doubler_provider:
      '교차 시너지 검증: 이 촉매제의 【간파】 중첩 2배 효과는 동일 캐릭터가 장착한 패링/회피 기반 촉매제에도 동일하게 적용됩니다.',
  },
  effectSectionTitle: '촉매제 효과',
  sourceSectionTitle: '획득 경로',
  relatedSynergyTitle: '동일 시너지 촉매제',
  recommendedCharsTitle: '공식 추천 장착 캐릭터 (1순위)',
  recommendedCharsEmpty: '공식 추천 일괄 장착에서는 2순위 범용 후보로 분류됩니다.',
  uniquePerTeamBadge: '파티당 1개 제한',
  tacticalTriggerBadge: '기습기 발동',
  coordsLabel: '좌표',
  charSectionSubtitle: '인게임 「추천 일괄 장착」에서 이 캐릭터에 지정된 1순위 핵심 리액터 촉매제입니다.',
  charBatch1Label: '1순위 추천 촉매제',
  charOpenSimulator: '이 캐릭터로 리액터 시뮬레이터 열기 →',
  simTitle: '인터랙티브 리액터 파티 출력 시뮬레이터',
  simSubtitle:
    '최대 4인 파티와 위기 등급을 설정해 1 / 2 / 4 누적 출력, 파티 내 중복 제한 및 시너지 활성화 상태를 실시간으로 검증할 수 있습니다.',
  simCrisisSelect: '위기 등급',
  simPowerUsage: '파티 출력',
  simQuickEquip: '공식 추천 일괄 장착',
  simClearAll: '초기화',
  simCopyLink: '공유 링크 복사',
  simLinkCopied: '링크 복사 완료',
  simSlotTitle: '슬롯 {n}',
  simPickCharacter: '캐릭터 선택…',
  simEmptySlot: '비어 있음',
  simAddCatalyst: '+ 촉매제 장착',
  simRemove: '해제',
  simEquippedElsewhere: '다른 캐릭터 장착 중',
  simOverLimit: '출력 상한 초과',
  simActiveSynergies: '시너지 활성화 현황',
  simNoActiveSynergies: '출혈·목성·인뢰·작열·외상 체계 촉매제를 장착하면 연동 현황이 표시됩니다.',
  simActiveEffects: '장착 촉매제 효과 요약',
  simNoEffects: '장착된 촉매제가 없습니다. 캐릭터를 선택하거나 「공식 추천 일괄 장착」을 눌러주세요.',
  simPickerTitle: '{name}의 {slot}번 슬롯 촉매제 선택 (+{cost} 출력)',
  simPickerSearch: '촉매제 필터…',
  simNeedTeamForQuick: '공식 추천 일괄 장착을 사용하려면 먼저 최소 1명의 캐릭터를 선택하세요.',
  simNoQuickChanges: '남은 출력 한도 내에서 추가로 장착할 수 있는 추천 촉매제가 없습니다.',
  simFullCombo: '완전 활성',
  simPartialCombo: '부분 활성',
  simCharPowerUnit: '출력',
};

export const REACTOR_STRINGS: Record<Locale, ReactorLocalePack> = {
  zh: ZH,
  en: EN,
  ko: KO,
  zhtw: ZHTW,
  ja: JA,
  de: EN,
  es: EN,
  fr: EN,
  id: EN,
  pt: EN,
  ru: EN,
  th: EN,
};
