import type { Locale } from './i18n';

export interface DungeonLocalePack {
  // Rewards layering (A1 / A2 / A3)
  rewardsTitle: string;
  clientPreviewLabel: string;
  dropTableRefLabel: string;
  dropTableRefNote: string;
  previewOnlyBanner: string;
  previewOnlyShort: string;
  hasDetailShort: string;
  previewOnlyBadge: string;
  dropOnlyBadge: string;
  conflictValuesNote: string;
  rawAuditSummary: string;
  rawAuditInternalHeading: string;
  rawAuditInternalNote: string;
  rawAuditUnresolvedBadge: string;
  rawAuditInternalBoxBadge: string;
  rawAuditZeroHeading: string;
  rawAuditZeroNote: string;
  groupWeightRatioNote: string;
  crossGroupWeightNote: string;
  weightDetailToggle: string;
  weightRowGroupFmt: string; // e.g. '组 {g}'
  weightValueFmt: string; // e.g. '权重 {w}'
  provenanceRowFmt: string; // e.g. 'Drop {drop} · 组 {group} · 行 {row}'

  // Decision metadata (B2)
  vitalityCostLabel: string;
  dangerLevelLabel: string;
  dangerLevelFmt: string; // '危情等级 {n}'
  dangerLevelAtMostFmt: string; // '危情等级 ≤ {n}'
  allDangerLevels: string;
  challengeLimitLabel: string;
  battleTargetLabel: string;
  multiRewardTag: string; // '支持 ×2 奖励'
  repeatSupportTag: string; // '支持再来一次'
  weeklySharedLimitFmt: string; // '每周共享 {n} 次'
  dailySharedLimitFmt: string; // '每日共享 {n} 次'
  prereqLabel: string;

  // Enemies & Spawn Rules (A4 / B1 / B5 / C3)
  spawnRuleFormation: string;
  spawnRuleSequence: string;
  spawnRuleRandom: string;
  spawnRuleUnknown: string;
  spawnParamsToggle: string;
  spawnConfigCountNote: string;
  spawnFirstCountFmt: string;
  spawnSupplementFmt: string;
  spawnUseTimesFmt: string;
  spawnDeviceLabel: string;
  totalWavesFmt: string;
  sameNameInstancesFmt: string;
  uniformResistsSummaryFmt: string;
  uniformResistsExpandLabel: string;
  uniformResistsTemplateNote: string;
  enemyScaleLabel: string;
  enemyScaleDefaultSummary: string;
  enemyScaleExpandLabel: string;
  enemyScaleSourceNoteFmt: string;
  enemyScaleDefaultNote: string;
  techProvenanceToggle: string;
  rosterUnavailableNotice: string;

  // List & Compare & Navigation (B3 / B4 / B5 / C1)
  searchPlaceholder: string;
  resultCountFmt: string; // '命中 {shown} / {total} 个副本'
  noResultsTitle: string;
  noResultsHint: string;
  viewCardsLabel: string;
  viewCompareLabel: string;
  viewToggleAriaLabel: string;
  tierColLabel: string;
  dataStatusColLabel: string;
  groupCountFilteredFmt: string; // '{shown} / {total}'
  inspectPortraitFmt: string; // '查看「{name}」立绘'
  searchHitPreviewTag: string;
  localeLoadErrorRetainedFmt: string; // '切换语言失败，当前仍显示 {lang} 列表数据'
  inGroupTierNavLabel: string;
  backToGroupLabel: string;
  prevTierLabel: string;
  nextTierLabel: string;

  // Cross-module links (C1)
  itemSourcesDetailHeading: string;
  itemSourcesPreviewHeading: string;
  itemSourcesPreviewNote: string;
  itemMixedZeroNote: string;
  suitDungeonSectionTitle: string;
  suitDungeonPreviewDesc: string;
  enemyDungeonSectionTitle: string;
  enemyDungeonGroupDescFmt: string; // '{cat} · {tiers}'
}

const ZH: DungeonLocalePack = {
  rewardsTitle: '奖励',
  clientPreviewLabel: '客户端奖励预览',
  dropTableRefLabel: '掉落表参考',
  dropTableRefNote: '来自历史掉落配置参考，实机结算以游戏内为准',
  previewOnlyBanner: '本关当前仅有客户端奖励预览，缺少掉落表明细，实际数量与概率待核实。',
  previewOnlyShort: '仅预览',
  hasDetailShort: '有表参考',
  previewOnlyBadge: '仅预览',
  dropOnlyBadge: '仅掉落表',
  conflictValuesNote: '预览与掉落表数值存在差异，结算待核实',
  rawAuditSummary: '原始掉落记录与待核查',
  rawAuditInternalHeading: '内部掉落箱与未解析条目',
  rawAuditInternalNote: '以下条目属于内部随机箱（待核查）或未在物品表中收录的编号，不直接等同于特定成品行装或套装的实得概率。',
  rawAuditUnresolvedBadge: '未收录物品编号',
  rawAuditInternalBoxBadge: '内部掉落箱（待核查）',
  rawAuditZeroHeading: '0% 掉落表记录',
  rawAuditZeroNote: '表中概率为 0% 的保留记录，不计入常规有效掉落。',
  groupWeightRatioNote: '同组权重占比',
  crossGroupWeightNote: '跨组权重记录，缺少互斥依据，暂不推算百分比',
  weightDetailToggle: '权重明细',
  weightRowGroupFmt: '组 {g}',
  weightValueFmt: '权重 {w}',
  provenanceRowFmt: 'Drop {drop} · 组 {group} · 行 {row}',

  vitalityCostLabel: '精力',
  dangerLevelLabel: '危情等级',
  dangerLevelFmt: '危情等级 {n}',
  dangerLevelAtMostFmt: '危情等级 ≤ {n}',
  allDangerLevels: '全部危情等级',
  challengeLimitLabel: '挑战限时',
  battleTargetLabel: '战斗目标',
  multiRewardTag: '支持 ×2 奖励',
  repeatSupportTag: '支持再来一次',
  weeklySharedLimitFmt: '每周共享 {n} 次领奖',
  dailySharedLimitFmt: '每日共享 {n} 次领奖',
  prereqLabel: '前置条件',

  spawnRuleFormation: '阵型配置',
  spawnRuleSequence: '序列出场',
  spawnRuleRandom: '随机抽取',
  spawnRuleUnknown: '刷怪配置',
  spawnParamsToggle: '刷怪参数与设备归属',
  spawnConfigCountNote: '以下数量为刷怪设备配置成员数，含首批/补充批次时不等同于整场确定击败总数。',
  spawnFirstCountFmt: '首批 {n}',
  spawnSupplementFmt: '补充 {n}（上限 {max} 次）',
  spawnUseTimesFmt: '使用次数 {n}',
  spawnDeviceLabel: '设备',
  totalWavesFmt: '共 {n} 波',
  sameNameInstancesFmt: '展开 {n} 个配置实例与设备编号',
  uniformResistsSummaryFmt: '七项元素抗性均为 {v}%（模板值）',
  uniformResistsExpandLabel: '展开 7 项抗性明细',
  uniformResistsTemplateNote: '抗性来自怪物固有护甲模板，实战数值可能受关卡词条或机制影响。',
  enemyScaleLabel: '属性倍率',
  enemyScaleDefaultSummary: '六项属性倍率均为 100%（标准倍率）',
  enemyScaleExpandLabel: '展开 6 项倍率明细',
  enemyScaleSourceNoteFmt: '倍率编号 #{id}（基础战斗数值由服务端下发，此处展示关卡属性倍率）',
  enemyScaleDefaultNote: '本场未配置额外属性倍率，按标准 100% 计算（基础战斗数值由服务端下发）。',
  techProvenanceToggle: '技术编号与资料来源',
  rosterUnavailableNotice: '本场战斗的敌人阵容数据暂缺。',

  searchPlaceholder: '搜索副本名、ID、材料、套装或敌人…',
  resultCountFmt: '命中 {shown} / {total} 个副本',
  noResultsTitle: '没有找到匹配的历练副本',
  noResultsHint: '可尝试搜索副本名、副本 ID、预览材料、行装套装名或敌人名称，或点击重置筛选。',
  viewCardsLabel: '卡片视图',
  viewCompareLabel: '六阶对比表',
  viewToggleAriaLabel: '切换卡片视图或六阶对比表',
  tierColLabel: '阶级',
  dataStatusColLabel: '资料状态',
  groupCountFilteredFmt: '{shown} / {total}',
  inspectPortraitFmt: '放大查看「{name}」立绘',
  searchHitPreviewTag: '命中预览',
  localeLoadErrorRetainedFmt: '语言包加载失败，当前仍显示「{lang}」列表数据',
  inGroupTierNavLabel: '同组阶级切换',
  backToGroupLabel: '返回本组',
  prevTierLabel: '上一阶',
  nextTierLabel: '下一阶',

  itemSourcesDetailHeading: '历练掉落表参考',
  itemSourcesPreviewHeading: '历练客户端预览（仅预览）',
  itemSourcesPreviewNote: '以下关卡当前仅在客户端奖励预览中出现本物品（无对应掉落表明细），不作为必得或期望收益依据。',
  itemMixedZeroNote: '含混合来源中的 0% 原始行，不影响上方有效掉落条件。',
  suitDungeonSectionTitle: '关联行装历练（预览）',
  suitDungeonPreviewDesc: '对应行装整顿副本组奖励预览，点击前往对比六阶门槛与体力',
  enemyDungeonSectionTitle: '出现历练',
  enemyDungeonGroupDescFmt: '{cat} · {tiers}',
};

const EN: DungeonLocalePack = {
  rewardsTitle: 'Rewards',
  clientPreviewLabel: 'Client Reward Preview',
  dropTableRefLabel: 'Drop Table Reference',
  dropTableRefNote: 'From historical drop configuration reference; actual in-game settlement pending verification',
  previewOnlyBanner: 'Only client reward preview data is available for this stage. Exact drop counts and odds are pending verification.',
  previewOnlyShort: 'Preview only',
  hasDetailShort: 'Table ref',
  previewOnlyBadge: 'Preview only',
  dropOnlyBadge: 'Drop table only',
  conflictValuesNote: 'Preview and drop table counts differ; pending in-game verification',
  rawAuditSummary: 'Raw Drop Records & Pending Review',
  rawAuditInternalHeading: 'Internal Drop Boxes & Unresolved IDs',
  rawAuditInternalNote: 'These rows reference internal random boxes (pending review) or IDs missing from the item table, and do not directly represent drop odds for a specific gear piece or suit.',
  rawAuditUnresolvedBadge: 'Unlisted Item ID',
  rawAuditInternalBoxBadge: 'Internal Drop Box (Review)',
  rawAuditZeroHeading: '0% Drop Table Records',
  rawAuditZeroNote: 'Legacy records with 0% odds, excluded from active drops.',
  groupWeightRatioNote: 'Within-group weight share',
  crossGroupWeightNote: 'Cross-group weight rows without mutual-exclusion proof; percentages withheld',
  weightDetailToggle: 'Weight breakdown',
  weightRowGroupFmt: 'Group {g}',
  weightValueFmt: 'Weight {w}',
  provenanceRowFmt: 'Drop {drop} · Group {group} · Row {row}',

  vitalityCostLabel: 'Vitality',
  dangerLevelLabel: 'Crisis Level',
  dangerLevelFmt: 'Crisis Lv.{n}',
  dangerLevelAtMostFmt: 'Crisis Lv. ≤ {n}',
  allDangerLevels: 'All Crisis Levels',
  challengeLimitLabel: 'Time Limit',
  battleTargetLabel: 'Objective',
  multiRewardTag: '×2 Rewards',
  repeatSupportTag: 'Retry Ready',
  weeklySharedLimitFmt: '{n}/wk shared rewards',
  dailySharedLimitFmt: '{n}/day shared rewards',
  prereqLabel: 'Prerequisites',

  spawnRuleFormation: 'Formation',
  spawnRuleSequence: 'Sequence',
  spawnRuleRandom: 'Random Pool',
  spawnRuleUnknown: 'Spawn Config',
  spawnParamsToggle: 'Spawn parameters & devices',
  spawnConfigCountNote: 'Counts reflect configured device members; with initial/supplement batches, they do not guarantee total kills.',
  spawnFirstCountFmt: 'Initial {n}',
  spawnSupplementFmt: 'Reinforce {n} (max {max}×)',
  spawnUseTimesFmt: 'Uses {n}',
  spawnDeviceLabel: 'Device',
  totalWavesFmt: '{n} Waves',
  sameNameInstancesFmt: 'Inspect {n} configured instances & devices',
  uniformResistsSummaryFmt: 'All 7 elemental resistances: {v}% (template)',
  uniformResistsExpandLabel: 'Show 7-element breakdown',
  uniformResistsTemplateNote: 'Resistances come from inherent armor templates and may vary with stage modifiers.',
  enemyScaleLabel: 'Stat Multipliers',
  enemyScaleDefaultSummary: 'All 6 stat multipliers: 100% (standard)',
  enemyScaleExpandLabel: 'Show 6-stat breakdown',
  enemyScaleSourceNoteFmt: 'Scale profile #{id} (base combat stats are server-supplied; stage multipliers shown)',
  enemyScaleDefaultNote: 'No stage-specific stat multiplier override; standard 100% multipliers apply (base stats are server-supplied).',
  techProvenanceToggle: 'Technical IDs & data sources',
  rosterUnavailableNotice: 'Enemy roster data is currently unavailable for this battle.',

  searchPlaceholder: 'Search stage, ID, material, suit, or enemy…',
  resultCountFmt: 'Showing {shown} / {total} stages',
  noResultsTitle: 'No matching stages found',
  noResultsHint: 'Try searching by stage name, ID, preview material, gear suit, or enemy name, or reset filters.',
  viewCardsLabel: 'Cards',
  viewCompareLabel: '6-Tier Compare',
  viewToggleAriaLabel: 'Switch between card view and 6-tier comparison table',
  tierColLabel: 'Tier',
  dataStatusColLabel: 'Data Status',
  groupCountFilteredFmt: '{shown} / {total}',
  inspectPortraitFmt: 'Inspect artwork for {name}',
  searchHitPreviewTag: 'Preview match',
  localeLoadErrorRetainedFmt: 'Failed to switch language; still displaying {lang} list data',
  inGroupTierNavLabel: 'Switch stage tier in group',
  backToGroupLabel: 'Back to group',
  prevTierLabel: 'Previous Tier',
  nextTierLabel: 'Next Tier',

  itemSourcesDetailHeading: 'Dungeon Drop Table Reference',
  itemSourcesPreviewHeading: 'Dungeon Client Preview (Preview Only)',
  itemSourcesPreviewNote: 'Listed only in client reward previews for these stages without matching drop table rows; not guaranteed drops.',
  itemMixedZeroNote: 'Includes 0% raw rows from mixed sources without changing active drop rules above.',
  suitDungeonSectionTitle: 'Related Gear Dungeon (Preview)',
  suitDungeonPreviewDesc: 'Listed in this Gear Calibration group preview; compare Crisis Level and Vitality across tiers I–VI',
  enemyDungeonSectionTitle: 'Appears in Dungeons',
  enemyDungeonGroupDescFmt: '{cat} · {tiers}',
};

const ZHTW: DungeonLocalePack = {
  ...ZH,
  rewardsTitle: '獎勵',
  clientPreviewLabel: '用戶端獎勵預覽',
  dropTableRefLabel: '掉落表參考',
  dropTableRefNote: '來自歷史掉落配置參考，實機結算以遊戲內為準',
  previewOnlyBanner: '本關目前僅有用戶端獎勵預覽，缺少掉落表明細，實際數量與機率待核實。',
  previewOnlyShort: '僅預覽',
  hasDetailShort: '有表參考',
  previewOnlyBadge: '僅預覽',
  dropOnlyBadge: '僅掉落表',
  conflictValuesNote: '預覽與掉落表數值存在差異，結算待核實',
  rawAuditSummary: '原始掉落記錄與待核查',
  rawAuditInternalHeading: '內部掉落箱與未解析條目',
  rawAuditInternalNote: '以下條目屬於內部隨機箱（待核查）或未收錄於物品表的編號，不直接等同於特定成品行裝或套裝的實得機率。',
  rawAuditUnresolvedBadge: '未收錄物品編號',
  rawAuditInternalBoxBadge: '內部掉落箱（待核查）',
  rawAuditZeroHeading: '0% 掉落表記錄',
  rawAuditZeroNote: '表中機率為 0% 的保留記錄，不計入常規有效掉落。',
  groupWeightRatioNote: '同組權重佔比',
  crossGroupWeightNote: '跨組權重記錄，缺少互斥依據，暫不推算百分比',
  weightDetailToggle: '權重明細',
  weightRowGroupFmt: '組 {g}',
  weightValueFmt: '權重 {w}',
  provenanceRowFmt: 'Drop {drop} · 組 {group} · 行 {row}',
  vitalityCostLabel: '精力',
  dangerLevelLabel: '危情等級',
  dangerLevelFmt: '危情等級 {n}',
  dangerLevelAtMostFmt: '危情等級 ≤ {n}',
  allDangerLevels: '全部危情等級',
  challengeLimitLabel: '挑戰限時',
  battleTargetLabel: '戰鬥目標',
  multiRewardTag: '支援 ×2 獎勵',
  repeatSupportTag: '支援再來一次',
  weeklySharedLimitFmt: '每週共享 {n} 次領獎',
  dailySharedLimitFmt: '每日共享 {n} 次領獎',
  prereqLabel: '前置條件',
  spawnRuleFormation: '陣型配置',
  spawnRuleSequence: '序列出場',
  spawnRuleRandom: '隨機抽取',
  spawnRuleUnknown: '刷怪配置',
  spawnParamsToggle: '刷怪參數與設備歸屬',
  spawnConfigCountNote: '以下數量為刷怪設備配置成員數，含首批/補充批次時不等同於整場確定擊敗總數。',
  spawnFirstCountFmt: '首批 {n}',
  spawnSupplementFmt: '補充 {n}（上限 {max} 次）',
  spawnUseTimesFmt: '使用次數 {n}',
  spawnDeviceLabel: '設備',
  totalWavesFmt: '共 {n} 波',
  sameNameInstancesFmt: '展開 {n} 個配置實例與設備編號',
  uniformResistsSummaryFmt: '七項元素抗性均為 {v}%（模板值）',
  uniformResistsExpandLabel: '展開 7 項抗性明細',
  uniformResistsTemplateNote: '抗性來自怪物固有護甲模板，實戰數值可能受關卡詞條或機制影響。',
  enemyScaleLabel: '屬性倍率',
  enemyScaleDefaultSummary: '六項屬性倍率均為 100%（標準倍率）',
  enemyScaleExpandLabel: '展開 6 項倍率明細',
  enemyScaleSourceNoteFmt: '倍率編號 #{id}（基礎戰鬥數值由伺服器下發，此處展示關卡屬性倍率）',
  enemyScaleDefaultNote: '本場未配置額外屬性倍率，按標準 100% 計算（基礎戰鬥數值由伺服器下發）。',
  techProvenanceToggle: '技術編號與資料來源',
  rosterUnavailableNotice: '本場戰鬥的敵人陣容資料暫缺。',
  searchPlaceholder: '搜尋副本名、ID、材料、套裝或敵人…',
  resultCountFmt: '命中 {shown} / {total} 個副本',
  noResultsTitle: '沒有找到相符的歷練副本',
  noResultsHint: '可嘗試搜尋副本名、副本 ID、預覽材料、行裝套裝名或敵人名稱，或點擊重設篩選。',
  viewCardsLabel: '卡片檢視',
  viewCompareLabel: '六階對比表',
  viewToggleAriaLabel: '切換卡片檢視或六階對比表',
  tierColLabel: '階級',
  dataStatusColLabel: '資料狀態',
  inspectPortraitFmt: '放大檢視「{name}」立繪',
  searchHitPreviewTag: '命中預覽',
  localeLoadErrorRetainedFmt: '語言包載入失敗，目前仍顯示「{lang}」列表資料',
  inGroupTierNavLabel: '同組階級切換',
  backToGroupLabel: '返回本組',
  prevTierLabel: '上一階',
  nextTierLabel: '下一階',
  itemSourcesDetailHeading: '歷練掉落表參考',
  itemSourcesPreviewHeading: '歷練用戶端預覽（僅預覽）',
  itemSourcesPreviewNote: '以下關卡目前僅在用戶端獎勵預覽中出現本物品（無對應掉落表明細），不作為必得或期望收益依據。',
  itemMixedZeroNote: '含混合來源中的 0% 原始行，不影響上方有效掉落條件。',
  suitDungeonSectionTitle: '關聯行裝歷練（預覽）',
  suitDungeonPreviewDesc: '對應行裝整頓副本組獎勵預覽，點擊前往對比六階門檻與精力',
  enemyDungeonSectionTitle: '出現歷練',
};

const JA: DungeonLocalePack = {
  ...EN,
  rewardsTitle: '報酬',
  clientPreviewLabel: 'クライアント報酬プレビュー',
  dropTableRefLabel: 'ドロップ表参照',
  dropTableRefNote: '過去のドロップ設定参照です。実機での獲得結果はゲーム内基準（確認待ち）',
  previewOnlyBanner: 'このステージはクライアント報酬プレビューのみ確認可能です。実際の個数・確率は確認待ちです。',
  previewOnlyShort: 'プレビューのみ',
  hasDetailShort: '表参照あり',
  previewOnlyBadge: 'プレビューのみ',
  dropOnlyBadge: 'ドロップ表のみ',
  conflictValuesNote: 'プレビューとドロップ表の数値が異なります（確認待ち）',
  rawAuditSummary: '生ドロップ記録・確認待ち項目',
  rawAuditInternalHeading: '内部ドロップ箱・未収録 ID',
  rawAuditInternalNote: '内部ランダム箱（確認待ち）やアイテム表未収録の ID を隔離表示しています。特定装備の実測確率とは直結しません。',
  rawAuditUnresolvedBadge: '未収録アイテム ID',
  rawAuditInternalBoxBadge: '内部箱（確認待ち）',
  rawAuditZeroHeading: '0% ドロップ表記録',
  rawAuditZeroNote: '確率 0% の保持記録です。通常ドロップには含みません。',
  groupWeightRatioNote: '同グループ内重み比',
  crossGroupWeightNote: '複数グループに跨る重み記録のため排他未確認・割合非表示',
  weightDetailToggle: '重み内訳',
  weightRowGroupFmt: 'グループ {g}',
  weightValueFmt: '重み {w}',
  provenanceRowFmt: 'Drop {drop} · Group {group} · Row {row}',
  vitalityCostLabel: 'スタミナ',
  dangerLevelLabel: 'クライシスレベル',
  dangerLevelFmt: 'クライシス Lv.{n}',
  dangerLevelAtMostFmt: 'クライシス Lv.{n} 以下',
  allDangerLevels: '全クライシスレベル',
  challengeLimitLabel: '制限時間',
  battleTargetLabel: '勝利条件',
  multiRewardTag: '報酬×2対応',
  repeatSupportTag: '再挑戦対応',
  weeklySharedLimitFmt: '週{n}回共有報酬',
  dailySharedLimitFmt: '日{n}回共有報酬',
  prereqLabel: '解放条件',
  spawnRuleFormation: '陣形配置',
  spawnRuleSequence: '順次出現',
  spawnRuleRandom: 'ランダム候補',
  spawnRuleUnknown: '出現設定',
  spawnParamsToggle: '出現パラメータ・装置帰属',
  spawnConfigCountNote: '表示数は装置の構成メンバー数であり、増援設定がある場合の総討伐数とは一致しない場合があります。',
  spawnFirstCountFmt: '初期 {n}',
  spawnSupplementFmt: '増援 {n}（最大 {max}回）',
  spawnUseTimesFmt: '使用回数 {n}',
  spawnDeviceLabel: '装置',
  totalWavesFmt: '全 {n} ウェーブ',
  sameNameInstancesFmt: '同名の構成インスタンス {n} 件を展開',
  uniformResistsSummaryFmt: '全7属性耐性 {v}%（テンプレート値）',
  uniformResistsExpandLabel: '7属性耐性を展開',
  uniformResistsTemplateNote: '固有アーマーのテンプレート値です。実戦ではステージ効果で変動する場合があります。',
  enemyScaleLabel: 'ステータス倍率',
  enemyScaleDefaultSummary: '全6項目ステータス倍率 100%（標準）',
  enemyScaleExpandLabel: '6項目倍率を展開',
  enemyScaleSourceNoteFmt: '倍率設定 #{id}（基礎値はサーバー配信のためステージ倍率を表示）',
  enemyScaleDefaultNote: 'この戦闘には個別の倍率補正なし（標準倍率 100%・基礎値はサーバー配信）。',
  techProvenanceToggle: '技術 ID・データ出典',
  rosterUnavailableNotice: 'この戦闘の敵編成データは現在取得できません。',
  searchPlaceholder: 'ステージ名・ID・素材・セット・敵を検索…',
  resultCountFmt: '{shown} / {total} ステージ表示',
  noResultsTitle: '一致するステージが見つかりません',
  noResultsHint: 'ステージ名・ID・プレビュー素材・セット名・敵名で検索するか、フィルターをリセットしてください。',
  viewCardsLabel: 'カード',
  viewCompareLabel: '6段階比較表',
  viewToggleAriaLabel: 'カード表示と6段階比較表を切り替え',
  tierColLabel: '段階',
  dataStatusColLabel: 'データ状態',
  inspectPortraitFmt: '「{name}」のイラストを拡大表示',
  searchHitPreviewTag: 'プレビュー一致',
  localeLoadErrorRetainedFmt: '言語切替に失敗したため「{lang}」一覧を維持しています',
  inGroupTierNavLabel: '同グループ段階切替',
  backToGroupLabel: 'グループへ戻る',
  prevTierLabel: '前の段階',
  nextTierLabel: '次の段階',
  itemSourcesDetailHeading: 'ドロップ表参照ステージ',
  itemSourcesPreviewHeading: '報酬プレビューのみ表示されるステージ',
  itemSourcesPreviewNote: 'クライアント報酬プレビューにのみ掲載されており、ドロップ表明細はありません。確定獲得の根拠にはなりません。',
  itemMixedZeroNote: '混合ソース内の 0% 生記録を含みます（上記の有効条件には影響しません）。',
  suitDungeonSectionTitle: '関連装備ステージ（プレビュー）',
  suitDungeonPreviewDesc: '該当する装備ステージグループの報酬プレビュー。Ⅰ〜Ⅵの条件・スタミナを比較できます',
  enemyDungeonSectionTitle: '出現ステージ',
};

const KO: DungeonLocalePack = {
  ...EN,
  rewardsTitle: '보상',
  clientPreviewLabel: '클라이언트 보상 미리보기',
  dropTableRefLabel: '드롭 테이블 참고',
  dropTableRefNote: '기존 드롭 설정 참고치이며, 실제 정산은 인게임 기준 확인이 필요합니다',
  previewOnlyBanner: '이 스테이지는 클라이언트 보상 미리보기만 존재하며, 실제 수량과 확률은 확인이 필요합니다.',
  previewOnlyShort: '미리보기만',
  hasDetailShort: '테이블 참고',
  previewOnlyBadge: '미리보기만',
  dropOnlyBadge: '드롭표 전용',
  conflictValuesNote: '미리보기와 드롭 테이블 수치가 다릅니다(확인 필요)',
  rawAuditSummary: '원본 드롭 기록 및 확인 대기',
  rawAuditInternalHeading: '내부 드롭 상자 및 미등록 ID',
  rawAuditInternalNote: '내부 랜덤 상자(확인 대기) 또는 아이템 테이블 미등록 ID로, 특정 장비 완제품의 실제 확률과 직접 대응하지 않습니다.',
  rawAuditUnresolvedBadge: '미등록 아이템 ID',
  rawAuditInternalBoxBadge: '내부 드롭 상자(확인 대기)',
  rawAuditZeroHeading: '0% 드롭 테이블 기록',
  rawAuditZeroNote: '확률이 0%인 보존 기록으로 일반 드롭에서 제외됩니다.',
  groupWeightRatioNote: '동일 그룹 가중치 비율',
  crossGroupWeightNote: '그룹 간 가중치 기록으로 상호배타 근거가 없어 확률을 산출하지 않습니다',
  weightDetailToggle: '가중치 상세',
  weightRowGroupFmt: '그룹 {g}',
  weightValueFmt: '가중치 {w}',
  vitalityCostLabel: '기력',
  dangerLevelLabel: '위기 등급',
  dangerLevelFmt: '위기 등급 {n}',
  dangerLevelAtMostFmt: '위기 등급 ≤ {n}',
  allDangerLevels: '전체 위기 등급',
  challengeLimitLabel: '제한 시간',
  battleTargetLabel: '전투 목표',
  multiRewardTag: '보상 ×2 지원',
  repeatSupportTag: '재도전 지원',
  weeklySharedLimitFmt: '주간 공유 보상 {n}회',
  dailySharedLimitFmt: '일간 공유 보상 {n}회',
  prereqLabel: '선행 조건',
  spawnRuleFormation: '진형 배치',
  spawnRuleSequence: '순차 등장',
  spawnRuleRandom: '무작위 후보',
  spawnRuleUnknown: '소환 설정',
  spawnParamsToggle: '소환 파라미터 및 장치 귀속',
  spawnConfigCountNote: '표시 수는 장치 구성 인원이며, 증원 설정이 있는 경우 총 처치 수와 다를 수 있습니다.',
  spawnFirstCountFmt: '초기 {n}',
  spawnSupplementFmt: '증원 {n}(최대 {max}회)',
  spawnUseTimesFmt: '사용 {n}회',
  spawnDeviceLabel: '장치',
  totalWavesFmt: '총 {n}웨이브',
  sameNameInstancesFmt: '동일 이름 인스턴스 {n}건 펼치기',
  uniformResistsSummaryFmt: '7속성 내성 모두 {v}%(템플릿 값)',
  uniformResistsExpandLabel: '7속성 내성 상세 펼치기',
  uniformResistsTemplateNote: '고유 방어구 템플릿 값이며 실전에서는 스테이지 효과에 따라 달라질 수 있습니다.',
  enemyScaleLabel: '능력치 배율',
  enemyScaleDefaultSummary: '6개 능력치 배율 모두 100%(표준)',
  enemyScaleExpandLabel: '6개 배율 상세 펼치기',
  enemyScaleSourceNoteFmt: '배율 프로필 #{id} (기본 수치는 서버 제공이며 스테이지 배율을 표시)',
  enemyScaleDefaultNote: '이 전투에는 별도 배율 보정이 없어 표준 100% 배율이 적용됩니다(기본 수치는 서버 제공).',
  techProvenanceToggle: '기술 ID 및 데이터 출처',
  rosterUnavailableNotice: '이 전투의 적 편성 데이터를 불러올 수 없습니다.',
  searchPlaceholder: '스테이지, ID, 재료, 세트, 적 검색…',
  resultCountFmt: '{shown} / {total}개 스테이지',
  noResultsTitle: '일치하는 스테이지가 없습니다',
  noResultsHint: '스테이지명, ID, 재료, 세트명 또는 적 이름으로 검색하거나 필터를 초기화하세요.',
  viewCardsLabel: '카드',
  viewCompareLabel: '6단계 비교표',
  viewToggleAriaLabel: '카드 보기와 6단계 비교표 전환',
  tierColLabel: '단계',
  dataStatusColLabel: '데이터 상태',
  inspectPortraitFmt: '{name} 일러스트 크게 보기',
  searchHitPreviewTag: '미리보기 일치',
  localeLoadErrorRetainedFmt: '언어 전환 실패로 현재 {lang} 목록을 유지합니다',
  inGroupTierNavLabel: '그룹 내 단계 전환',
  backToGroupLabel: '그룹으로',
  prevTierLabel: '이전 단계',
  nextTierLabel: '다음 단계',
  itemSourcesDetailHeading: '드롭 테이블 참고 스테이지',
  itemSourcesPreviewHeading: '클라이언트 미리보기 전용 스테이지',
  itemSourcesPreviewNote: '클라이언트 보상 미리보기에서만 확인되며 대응 드롭 테이블 내역이 없습니다.',
  itemMixedZeroNote: '혼합 출처의 0% 원본 행을 포함하며 상단 유효 조건에 영향을 주지 않습니다.',
  suitDungeonSectionTitle: '연관 장비 던전(미리보기)',
  suitDungeonPreviewDesc: '해당 장비 던전 그룹 미리보기에서 Ⅰ–Ⅵ 단계별 위기 등급과 기력을 비교하세요',
  enemyDungeonSectionTitle: '출현 던전',
};

const DE: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Belohnungen',
  clientPreviewLabel: 'Client-Belohnungsvorschau',
  dropTableRefLabel: 'Droptabellen-Referenz',
  dropTableRefNote: 'Aus früherer Drop-Konfiguration als Referenz; tatsächliche Ausschüttung im Spiel noch zu prüfen',
  previewOnlyBanner: 'Für diese Stufe liegt nur die Client-Vorschau vor; genaue Mengen und Chancen stehen noch aus.',
  previewOnlyShort: 'Nur Vorschau',
  hasDetailShort: 'Tabellenref.',
  previewOnlyBadge: 'Nur Vorschau',
  dropOnlyBadge: 'Nur Droptabelle',
  rawAuditSummary: 'Roh-Drop-Einträge & Prüfung',
  vitalityCostLabel: 'Vitalität',
  dangerLevelLabel: 'Krisenstufe',
  dangerLevelFmt: 'Krisenstufe {n}',
  dangerLevelAtMostFmt: 'Krisenstufe ≤ {n}',
  allDangerLevels: 'Alle Krisenstufen',
  challengeLimitLabel: 'Zeitlimit',
  battleTargetLabel: 'Kampfziel',
  multiRewardTag: '×2 Belohnung',
  repeatSupportTag: 'Wiederholbar',
  weeklySharedLimitFmt: '{n}×/Woche geteilt',
  dailySharedLimitFmt: '{n}×/Tag geteilt',
  prereqLabel: 'Voraussetzungen',
  spawnRuleFormation: 'Formation',
  spawnRuleSequence: 'Sequenz',
  spawnRuleRandom: 'Zufallspool',
  totalWavesFmt: '{n} Wellen',
  uniformResistsSummaryFmt: 'Alle 7 Elementarresistenzen: {v} % (Vorlage)',
  uniformResistsExpandLabel: '7 Resistenzen anzeigen',
  enemyScaleLabel: 'Wert-Multiplikatoren',
  enemyScaleDefaultSummary: 'Alle 6 Wert-Multiplikatoren: 100 % (Standard)',
  enemyScaleExpandLabel: '6 Multiplikatoren anzeigen',
  techProvenanceToggle: 'Technische IDs & Quellen',
  searchPlaceholder: 'Stufe, ID, Material, Set oder Gegner suchen…',
  resultCountFmt: '{shown} / {total} Stufen',
  noResultsTitle: 'Keine passenden Stufen gefunden',
  viewCardsLabel: 'Karten',
  viewCompareLabel: '6-Stufen-Vergleich',
  tierColLabel: 'Stufe',
  dataStatusColLabel: 'Datenstatus',
  backToGroupLabel: 'Zur Gruppe',
  prevTierLabel: 'Vorherige Stufe',
  nextTierLabel: 'Nächste Stufe',
  suitDungeonSectionTitle: 'Zugehörige Ausrüstungsprüfung (Vorschau)',
  suitDungeonPreviewDesc: 'In der Vorschau dieser Ausrüstungsprüfung gelistet; Krisenstufe und Vitalität für Stufen I–VI vergleichen',
  enemyDungeonSectionTitle: 'Erscheint in Prüfungen',
};

const ES: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Recompensas',
  clientPreviewLabel: 'Vista previa del cliente',
  dropTableRefLabel: 'Referencia de tabla de botín',
  dropTableRefNote: 'Referencia de configuración de botín anterior; resultados reales pendientes de verificación',
  previewOnlyBanner: 'Solo hay vista previa del cliente para esta fase; cantidades y probabilidades reales pendientes.',
  previewOnlyShort: 'Solo vista previa',
  hasDetailShort: 'Ref. tabla',
  previewOnlyBadge: 'Solo vista previa',
  dropOnlyBadge: 'Solo tabla',
  rawAuditSummary: 'Registros brutos y revisión',
  vitalityCostLabel: 'Vitalidad',
  dangerLevelLabel: 'Nivel de crisis',
  dangerLevelFmt: 'Nivel de crisis {n}',
  dangerLevelAtMostFmt: 'Nivel de crisis ≤ {n}',
  allDangerLevels: 'Todos los niveles de crisis',
  challengeLimitLabel: 'Tiempo límite',
  battleTargetLabel: 'Objetivo',
  multiRewardTag: 'Recompensa ×2',
  repeatSupportTag: 'Repetir',
  weeklySharedLimitFmt: '{n}/sem. compartidas',
  dailySharedLimitFmt: '{n}/día compartidas',
  prereqLabel: 'Requisitos',
  spawnRuleFormation: 'Formación',
  spawnRuleSequence: 'Secuencia',
  spawnRuleRandom: 'Aleatorio',
  totalWavesFmt: '{n} oleadas',
  uniformResistsSummaryFmt: 'Las 7 resistencias elementales: {v} % (plantilla)',
  uniformResistsExpandLabel: 'Ver desglose de 7 resistencias',
  enemyScaleLabel: 'Multiplicadores',
  enemyScaleDefaultSummary: 'Los 6 multiplicadores: 100 % (estándar)',
  enemyScaleExpandLabel: 'Ver 6 multiplicadores',
  techProvenanceToggle: 'IDs técnicos y fuentes',
  searchPlaceholder: 'Buscar fase, ID, material, conjunto o enemigo…',
  resultCountFmt: '{shown} / {total} fases',
  noResultsTitle: 'No se encontraron fases',
  viewCardsLabel: 'Tarjetas',
  viewCompareLabel: 'Comparar 6 fases',
  tierColLabel: 'Fase',
  dataStatusColLabel: 'Estado de datos',
  backToGroupLabel: 'Volver al grupo',
  prevTierLabel: 'Fase anterior',
  nextTierLabel: 'Fase siguiente',
  suitDungeonSectionTitle: 'Pruebas de equipo asociadas (vista previa)',
  suitDungeonPreviewDesc: 'Incluido en la vista previa de este grupo; compara Nivel de crisis y Vitalidad en las fases I–VI',
  enemyDungeonSectionTitle: 'Aparece en pruebas',
};

const FR: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Récompenses',
  clientPreviewLabel: 'Aperçu client des récompenses',
  dropTableRefLabel: 'Référence table de butin',
  dropTableRefNote: 'Référence issue d’une configuration de butin antérieure ; gains réels en jeu à vérifier',
  previewOnlyBanner: 'Seul l’aperçu client est disponible pour ce niveau ; les quantités et taux réels restent à vérifier.',
  previewOnlyShort: 'Aperçu seul',
  hasDetailShort: 'Réf. table',
  previewOnlyBadge: 'Aperçu seul',
  dropOnlyBadge: 'Table seule',
  rawAuditSummary: 'Entrées brutes et vérification',
  vitalityCostLabel: 'Vitalité',
  dangerLevelLabel: 'Niveau de crise',
  dangerLevelFmt: 'Niveau de crise {n}',
  dangerLevelAtMostFmt: 'Niveau de crise ≤ {n}',
  allDangerLevels: 'Tous les niveaux de crise',
  challengeLimitLabel: 'Temps limite',
  battleTargetLabel: 'Objectif',
  multiRewardTag: 'Récompense ×2',
  repeatSupportTag: 'Rejouer',
  weeklySharedLimitFmt: '{n}/sem. partagées',
  dailySharedLimitFmt: '{n}/j. partagées',
  prereqLabel: 'Prérequis',
  spawnRuleFormation: 'Formation',
  spawnRuleSequence: 'Séquence',
  spawnRuleRandom: 'Aléatoire',
  totalWavesFmt: '{n} vagues',
  uniformResistsSummaryFmt: 'Toutes les 7 résistances : {v} % (modèle)',
  uniformResistsExpandLabel: 'Afficher les 7 résistances',
  enemyScaleLabel: 'Multiplicateurs',
  enemyScaleDefaultSummary: 'Tous les 6 multiplicateurs : 100 % (standard)',
  enemyScaleExpandLabel: 'Afficher les 6 multiplicateurs',
  techProvenanceToggle: 'IDs techniques et sources',
  searchPlaceholder: 'Rechercher niveau, ID, matériau, ensemble ou ennemi…',
  resultCountFmt: '{shown} / {total} niveaux',
  noResultsTitle: 'Aucun niveau correspondant',
  viewCardsLabel: 'Cartes',
  viewCompareLabel: 'Tableau 6 paliers',
  tierColLabel: 'Palier',
  dataStatusColLabel: 'Statut des données',
  backToGroupLabel: 'Retour au groupe',
  prevTierLabel: 'Palier précédent',
  nextTierLabel: 'Palier suivant',
  suitDungeonSectionTitle: 'Épreuve d’équipement liée (aperçu)',
  suitDungeonPreviewDesc: 'Présent dans l’aperçu de ce groupe d’épreuve ; comparez Niveau de crise et Vitalité sur les paliers I–VI',
  enemyDungeonSectionTitle: 'Apparaît dans les épreuves',
};

const ID: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Hadiah',
  clientPreviewLabel: 'Pratinjau Hadiah Klien',
  dropTableRefLabel: 'Referensi Tabel Drop',
  dropTableRefNote: 'Referensi konfigurasi drop sebelumnya; hasil aktual di game menunggu verifikasi',
  previewOnlyBanner: 'Hanya pratinjau hadiah klien yang tersedia untuk tahap ini; jumlah dan peluang aktual menunggu verifikasi.',
  previewOnlyShort: 'Pratinjau saja',
  hasDetailShort: 'Ref. tabel',
  previewOnlyBadge: 'Pratinjau saja',
  dropOnlyBadge: 'Tabel drop saja',
  rawAuditSummary: 'Catatan Drop Mentah & Tinjauan',
  vitalityCostLabel: 'Vitalitas',
  dangerLevelLabel: 'Level Krisis',
  dangerLevelFmt: 'Level Krisis {n}',
  dangerLevelAtMostFmt: 'Level Krisis ≤ {n}',
  allDangerLevels: 'Semua Level Krisis',
  challengeLimitLabel: 'Batas Waktu',
  battleTargetLabel: 'Target',
  multiRewardTag: 'Hadiah ×2',
  repeatSupportTag: 'Ulangi',
  weeklySharedLimitFmt: '{n}/minggu bersama',
  dailySharedLimitFmt: '{n}/hari bersama',
  prereqLabel: 'Prasyarat',
  spawnRuleFormation: 'Formasi',
  spawnRuleSequence: 'Berurutan',
  spawnRuleRandom: 'Acak',
  totalWavesFmt: '{n} Gelombang',
  uniformResistsSummaryFmt: 'Semua 7 resistansi elemen: {v}% (templat)',
  uniformResistsExpandLabel: 'Lihat rincian 7 resistansi',
  enemyScaleLabel: 'Pengali Stat',
  enemyScaleDefaultSummary: 'Semua 6 pengali stat: 100% (standar)',
  enemyScaleExpandLabel: 'Lihat 6 pengali stat',
  techProvenanceToggle: 'ID teknis & sumber data',
  searchPlaceholder: 'Cari tahap, ID, material, set, atau musuh…',
  resultCountFmt: '{shown} / {total} tahap',
  noResultsTitle: 'Tidak ada tahap yang cocok',
  viewCardsLabel: 'Kartu',
  viewCompareLabel: 'Bandingkan 6 Tahap',
  tierColLabel: 'Tahap',
  dataStatusColLabel: 'Status Data',
  backToGroupLabel: 'Kembali ke grup',
  prevTierLabel: 'Tahap Sebelumnya',
  nextTierLabel: 'Tahap Berikutnya',
  suitDungeonSectionTitle: 'Dungeon Perlengkapan Terkait (Pratinjau)',
  suitDungeonPreviewDesc: 'Tercantum di pratinjau grup dungeon ini; bandingkan Level Krisis dan Vitalitas untuk tahap I–VI',
  enemyDungeonSectionTitle: 'Muncul di Dungeon',
};

const PT: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Recompensas',
  clientPreviewLabel: 'Prévia de Recompensas do Cliente',
  dropTableRefLabel: 'Referência da Tabela de Drop',
  dropTableRefNote: 'Referência de configuração de drop anterior; resultados reais no jogo aguardando verificação',
  previewOnlyBanner: 'Apenas a prévia do cliente está disponível para esta fase; quantidades e chances reais aguardam verificação.',
  previewOnlyShort: 'Só prévia',
  hasDetailShort: 'Ref. tabela',
  previewOnlyBadge: 'Só prévia',
  dropOnlyBadge: 'Só tabela',
  rawAuditSummary: 'Registros Brutos e Revisão',
  vitalityCostLabel: 'Vitalidade',
  dangerLevelLabel: 'Nível de Crise',
  dangerLevelFmt: 'Nível de Crise {n}',
  dangerLevelAtMostFmt: 'Nível de Crise ≤ {n}',
  allDangerLevels: 'Todos os Níveis de Crise',
  challengeLimitLabel: 'Limite de Tempo',
  battleTargetLabel: 'Objetivo',
  multiRewardTag: 'Recompensa ×2',
  repeatSupportTag: 'Repetir',
  weeklySharedLimitFmt: '{n}/sem. compartilhadas',
  dailySharedLimitFmt: '{n}/dia compartilhadas',
  prereqLabel: 'Pré-requisitos',
  spawnRuleFormation: 'Formação',
  spawnRuleSequence: 'Sequência',
  spawnRuleRandom: 'Aleatório',
  totalWavesFmt: '{n} ondas',
  uniformResistsSummaryFmt: 'Todas as 7 resistências elementais: {v}% (modelo)',
  uniformResistsExpandLabel: 'Expandir 7 resistências',
  enemyScaleLabel: 'Multiplicadores',
  enemyScaleDefaultSummary: 'Todos os 6 multiplicadores: 100% (padrão)',
  enemyScaleExpandLabel: 'Expandir 6 multiplicadores',
  techProvenanceToggle: 'IDs técnicos e fontes',
  searchPlaceholder: 'Buscar fase, ID, material, conjunto ou inimigo…',
  resultCountFmt: '{shown} / {total} fases',
  noResultsTitle: 'Nenhuma fase encontrada',
  viewCardsLabel: 'Cartões',
  viewCompareLabel: 'Comparar 6 Níveis',
  tierColLabel: 'Nível',
  dataStatusColLabel: 'Status dos Dados',
  backToGroupLabel: 'Voltar ao grupo',
  prevTierLabel: 'Nível anterior',
  nextTierLabel: 'Próximo nível',
  suitDungeonSectionTitle: 'Masmorra de Equipamento Relacionada (Prévia)',
  suitDungeonPreviewDesc: 'Listado na prévia deste grupo de masmorra; compare Nível de Crise e Vitalidade nos níveis I–VI',
  enemyDungeonSectionTitle: 'Aparece em Masmorras',
};

const RU: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'Награды',
  clientPreviewLabel: 'Предпросмотр наград клиента',
  dropTableRefLabel: 'Справка по таблице дропа',
  dropTableRefNote: 'Справка по прежней конфигурации дропа; итоговая выдача в игре требует проверки',
  previewOnlyBanner: 'Для этого этапа доступен только предпросмотр клиента; точное количество и шансы требуют проверки.',
  previewOnlyShort: 'Только предпр.',
  hasDetailShort: 'Справка табл.',
  previewOnlyBadge: 'Только предпр.',
  dropOnlyBadge: 'Только таблица',
  rawAuditSummary: 'Исходные записи дропа и проверка',
  vitalityCostLabel: 'Энергия',
  dangerLevelLabel: 'Уровень угрозы',
  dangerLevelFmt: 'Уровень угрозы {n}',
  dangerLevelAtMostFmt: 'Уровень угрозы ≤ {n}',
  allDangerLevels: 'Все уровни угрозы',
  challengeLimitLabel: 'Лимит времени',
  battleTargetLabel: 'Цель боя',
  multiRewardTag: 'Награда ×2',
  repeatSupportTag: 'Повтор',
  weeklySharedLimitFmt: '{n}/нед. общих наград',
  dailySharedLimitFmt: '{n}/день общих наград',
  prereqLabel: 'Условия открытия',
  spawnRuleFormation: 'Построение',
  spawnRuleSequence: 'Последовательно',
  spawnRuleRandom: 'Случайный пул',
  totalWavesFmt: 'Волн: {n}',
  uniformResistsSummaryFmt: 'Все 7 стихийных сопротивлений: {v}% (шаблон)',
  uniformResistsExpandLabel: 'Показать 7 сопротивлений',
  enemyScaleLabel: 'Множители статов',
  enemyScaleDefaultSummary: 'Все 6 множителей статов: 100% (стандарт)',
  enemyScaleExpandLabel: 'Показать 6 множителей',
  techProvenanceToggle: 'Технические ID и источники',
  searchPlaceholder: 'Поиск этапа, ID, материала, набора или врага…',
  resultCountFmt: 'Найдено {shown} / {total} этапов',
  noResultsTitle: 'Подходящие этапы не найдены',
  viewCardsLabel: 'Карточки',
  viewCompareLabel: 'Сравнение I–VI',
  tierColLabel: 'Этап',
  dataStatusColLabel: 'Статус данных',
  backToGroupLabel: 'К группе',
  prevTierLabel: 'Пред. этап',
  nextTierLabel: 'След. этап',
  suitDungeonSectionTitle: 'Связанное испытание снаряжения (предпр.)',
  suitDungeonPreviewDesc: 'Указано в предпросмотре этой группы испытаний; сравните Уровень угрозы и Энергию на этапах I–VI',
  enemyDungeonSectionTitle: 'Встречается в испытаниях',
};

const TH: DungeonLocalePack = {
  ...EN,
  rewardsTitle: 'รางวัล',
  clientPreviewLabel: 'ตัวอย่างรางวัลจากไคลเอนต์',
  dropTableRefLabel: 'อ้างอิงตารางดรอป',
  dropTableRefNote: 'อ้างอิงจากการตั้งค่าดรอปเดิม ผลรับจริงในเกมรอการตรวจสอบ',
  previewOnlyBanner: 'ด่านนี้มีเพียงตัวอย่างรางวัลจากไคลเอนต์ ยังไม่มีรายละเอียดตารางดรอป จำนวนและอัตราจริงรอการตรวจสอบ',
  previewOnlyShort: 'ตัวอย่างเท่านั้น',
  hasDetailShort: 'มีตารางอ้างอิง',
  previewOnlyBadge: 'ตัวอย่างเท่านั้น',
  dropOnlyBadge: 'เฉพาะตารางดรอป',
  rawAuditSummary: 'บันทึกดรอปดิบและรายการรอตรวจสอบ',
  vitalityCostLabel: 'พลังงาน',
  dangerLevelLabel: 'เลเวลวิกฤต',
  dangerLevelFmt: 'เลเวลวิกฤต {n}',
  dangerLevelAtMostFmt: 'เลเวลวิกฤต ≤ {n}',
  allDangerLevels: 'ทุกเลเวลวิกฤต',
  challengeLimitLabel: 'เวลาจำกัด',
  battleTargetLabel: 'เป้าหมายการต่อสู้',
  multiRewardTag: 'รองรับรางวัล ×2',
  repeatSupportTag: 'ท้าทายซ้ำได้',
  weeklySharedLimitFmt: 'รับรางวัลร่วม {n} ครั้ง/สัปดาห์',
  dailySharedLimitFmt: 'รับรางวัลร่วม {n} ครั้ง/วัน',
  prereqLabel: 'เงื่อนไขปลดล็อก',
  spawnRuleFormation: 'รูปแบบจัดทัพ',
  spawnRuleSequence: 'ปรากฏตามลำดับ',
  spawnRuleRandom: 'สุ่มจากพูล',
  totalWavesFmt: 'ทั้งหมด {n} เวฟ',
  uniformResistsSummaryFmt: 'ต้านทานทั้ง 7 ธาตุ {v}% (ค่าแม่แบบ)',
  uniformResistsExpandLabel: 'แสดงรายละเอียด 7 ธาตุ',
  enemyScaleLabel: 'ตัวคูณค่าสถานะ',
  enemyScaleDefaultSummary: 'ตัวคูณทั้ง 6 ค่าสถานะ 100% (มาตรฐาน)',
  enemyScaleExpandLabel: 'แสดงรายละเอียด 6 ตัวคูณ',
  techProvenanceToggle: 'รหัสเทคนิคและแหล่งข้อมูล',
  searchPlaceholder: 'ค้นหาด่าน, ID, วัสดุ, เซต หรือศัตรู…',
  resultCountFmt: 'พบ {shown} / {total} ด่าน',
  noResultsTitle: 'ไม่พบด่านที่ตรงเงื่อนไข',
  viewCardsLabel: 'การ์ด',
  viewCompareLabel: 'เทียบ 6 ระดับ',
  tierColLabel: 'ระดับ',
  dataStatusColLabel: 'สถานะข้อมูล',
  backToGroupLabel: 'กลับไปกลุ่มนี้',
  prevTierLabel: 'ระดับก่อนหน้า',
  nextTierLabel: 'ระดับถัดไป',
  suitDungeonSectionTitle: 'ด่านอุปกรณ์ที่เกี่ยวข้อง (ตัวอย่าง)',
  suitDungeonPreviewDesc: 'อยู่ในตัวอย่างรางวัลของกลุ่มด่านนี้ คลิกเพื่อเทียบเลเวลวิกฤตและพลังงานระดับ I–VI',
  enemyDungeonSectionTitle: 'ปรากฏในด่านฝึกฝน',
};

export const DUNGEON_STRINGS: Record<Locale, DungeonLocalePack> = {
  zh: ZH,
  en: EN,
  ko: KO,
  zhtw: ZHTW,
  ja: JA,
  de: DE,
  es: ES,
  fr: FR,
  id: ID,
  pt: PT,
  ru: RU,
  th: TH,
};

export const LOCALE_BCP47: Record<Locale, string> = {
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

/**
 * 经实证核验的 18 条物品自然语言来源（c/accesspathtable.json）→ 历练副本组 ID 映射。
 * 注意：20304/20305/20306 与 GroupID 存在编号错位（20304→20306、20305→20304、20306→20305），
 * 严禁假定 source.id === groupId；构建期 check-links.mjs 会逐条校验组名一致。
 */
export const ITEM_SOURCE_TO_DUNGEON_GROUP: Readonly<Record<number, number>> = {
  // 潜质探索（7 组）
  10401: 20601, // 燃烧实验
  10402: 20602, // 凝结实验
  10403: 20603, // 电激实验
  10404: 20604, // 重力实验
  10405: 20605, // 辐射实验
  10406: 20606, // 纯化实验
  10407: 20607, // 腐化实验
  // 重案回顾（2 组）
  10408: 20201, // 告别与焚毁
  10409: 20202, // 永恒与瞬息
  // 日常筹备（3 组）
  20101: 20101, // 实战锻炼
  20102: 20102, // 动机分析
  20103: 20103, // 资金筹集
  // 手法积累（6 组；注意 20304–20306 编号错位）
  20301: 20301, // 英雄的道路
  20302: 20302, // 护卫的刚韧
  20303: 20303, // 凶手的执意
  20304: 20306, // 证人的裁决
  20305: 20304, // 亡者的谕示
  20306: 20305, // 救星的援手
};

const numFmtCache = new Map<string, Intl.NumberFormat>();

export function formatLocaleNumber(value: number, lang: Locale, maxFractionDigits = 2): string {
  const bcp = LOCALE_BCP47[lang] || 'en-US';
  const key = `${bcp}:${maxFractionDigits}`;
  let fmt = numFmtCache.get(key);
  if (!fmt) {
    fmt = new Intl.NumberFormat(bcp, { maximumFractionDigits: maxFractionDigits });
    numFmtCache.set(key, fmt);
  }
  return fmt.format(value);
}
