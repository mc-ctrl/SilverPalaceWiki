import type { Locale } from './i18n';

export interface AcquaintanceLocalePack {
  hubSubtitle: string;
  statAcquaintances: string;
  statGifts: string;
  statStrollSpots: string;
  statRendezvous: string;
  statMemoirs: string;
  goToSparrowMail: string;
  tabRoster: string;
  tabGifts: string;
  tabGallery: string;
  tabRules: string;
  rosterSearchPlaceholder: string;
  rosterAllElements: string;
  rosterAllRarities: string;
  rosterFilterExclusive: string;
  rosterFilterRendezvous: string;
  rosterEmpty: string;
  rosterProtagNote: string;
  cardRendezvousBadge: string;
  cardMemoirBadge: string;
  cardMailBadge: string;
  giftViewByGift: string;
  giftViewByChar: string;
  giftSearchPlaceholder: string;
  giftFilterAll: string;
  giftFilterExclusive: string;
  giftFilterR5: string;
  giftFilterR4: string;
  giftFilterUniversal: string;
  giftRecipientsLabel: string;
  giftAllCharsNote: string;
  giftEmpty: string;
  galleryRambleHeading: string;
  galleryRendezvousHeading: string;
  galleryMemoirsHeading: string;
  galleryAllChars: string;
  galleryInviteMailCta: string;
  rulesDailyHeading: string;
  rulesDailySubtitle: string;
  rulesColActivity: string;
  rulesColTarget: string;
  rulesColGain: string;
  rulesColLimit: string;
  rulesTargetSingle: string;
  rulesTargetTeam: string;
  rulesLimitDaily: string;
  rulesLimitNone: string;
  rulesLimitLifetime: string;
  rulesDailyEvents: Record<string, string>;
  rulesAssistantHeading: string;
  rulesAssistantSubtitle: string;
  rulesFloorLabel: string;
  rulesOfficialHeading: string;
  detailBackToHub: string;
  detailViewCombat: string;
  detailAllMailsTitle: string;
  detailCharTaskTitle: string;
  detailCharTaskHint: string;
  detailOpenInSparrowMail: string;
}

const ZH: AcquaintanceLocalePack = {
  hubSubtitle: '集中收录 19 名非主角同谋的默契度养成、27 件礼物双向速查矩阵、9 处银城漫步景点、7 条密会剧情、24 组双主角回忆录 CG 及日常默契度获取规则。',
  statAcquaintances: '同谋名录',
  statGifts: '礼物清单',
  statStrollSpots: '漫步景点',
  statRendezvous: '密会剧情',
  statMemoirs: '回忆录 CG',
  goToSparrowMail: '前往雀鸟邮件',
  tabRoster: '同谋名录',
  tabGifts: '送礼速查矩阵',
  tabGallery: '漫步 · 密会 · 回忆录',
  tabRules: '日常获取与官方规则',
  rosterSearchPlaceholder: '搜索同谋姓名、称号、偏好礼物或编号…',
  rosterAllElements: '全部属性',
  rosterAllRarities: '全部星级',
  rosterFilterExclusive: '含专属限定礼物',
  rosterFilterRendezvous: '含密会剧情',
  rosterEmpty: '未找到匹配的同谋档案。',
  rosterProtagNote: '侦探主角（雾宁 / 海基）不参与同谋与默契度系统；切换页面顶部视角可同步浏览双主角专属回忆录 CG：',
  cardRendezvousBadge: '密会 ×{n}',
  cardMemoirBadge: '回忆录 ×{n}',
  cardMailBadge: '书信 ×{n}',
  giftViewByGift: '按礼物查角色',
  giftViewByChar: '按角色查礼物',
  giftSearchPlaceholder: '搜索礼物名称、同谋姓名或编号…',
  giftFilterAll: '全部礼物',
  giftFilterExclusive: '专属限定 (+1,000)',
  giftFilterR5: '5★ 常规 (+400)',
  giftFilterR4: '4★ 常规 (+200)',
  giftFilterUniversal: '全员通用 (+400)',
  giftRecipientsLabel: '对应同谋',
  giftAllCharsNote: '赠予全部 19 名同谋均可获得 +400 默契度',
  giftEmpty: '未找到匹配的礼物或同谋记录。',
  galleryRambleHeading: '银城漫步景点总览（9 处）',
  galleryRendezvousHeading: '密会剧情一览（7 条）',
  galleryMemoirsHeading: '全员同谋回忆录 CG（24 组）',
  galleryAllChars: '全部同谋',
  galleryInviteMailCta: '查看密会邀请函',
  rulesDailyHeading: '日常活动默契度获取明细',
  rulesDailySubtitle: '通过日常玩法获取的默契度全员共享每日上限 200 点（不含赠礼）。',
  rulesColActivity: '活动 / 互动途径',
  rulesColTarget: '生效范围',
  rulesColGain: '单次默契度',
  rulesColLimit: '次数限制',
  rulesTargetSingle: '对应同谋',
  rulesTargetTeam: '出战全队',
  rulesLimitDaily: '每日 {n} 次',
  rulesLimitNone: '无单类上限',
  rulesLimitLifetime: '累计 {n} 次',
  rulesDailyEvents: {
    invite_visit: '事务所邀请来访（各招待点每日首次）',
    chat: '事务所 / 街区交谈',
    real_estate: '地产经营互动',
    couple_action: '双人互动动作',
    reply_letter: '回复雀鸟邮件',
    case_simulation: '案件模拟',
    dungeon_type: '历练副本（常规养成类）',
    dungeon_specific: '历练指定挑战副本',
    world_battle: '大世界战斗',
  },
  rulesAssistantHeading: '事务所邀请来访招待点位（5 处）',
  rulesAssistantSubtitle: '每日首次将同谋邀请至不同招待点位，各点位均可分别获得 +50 默契度奖励。',
  rulesFloorLabel: '{n}F',
  rulesOfficialHeading: '客户端官方规则说明（5 篇）',
  detailBackToHub: '返回同谋大厅',
  detailViewCombat: '战斗属性与技能详情',
  detailAllMailsTitle: '该同谋的全部雀鸟邮件',
  detailCharTaskTitle: '关联角色任务',
  detailCharTaskHint: '完成该角色专属委托后将自动记入同谋回忆录事件。',
  detailOpenInSparrowMail: '在雀鸟邮件中打开',
};

const EN: AcquaintanceLocalePack = {
  hubSubtitle: 'Central hub for all 19 Acquaintances: Trust Level progression, 27-gift cross-reference matrix, 9 Silvernia Ramble spots, 7 Rendezvous quests, 24 dual-perspective Memoir CGs, and daily Trust EXP rules.',
  statAcquaintances: 'Acquaintances',
  statGifts: 'Gifts',
  statStrollSpots: 'Ramble Spots',
  statRendezvous: 'Rendezvous',
  statMemoirs: 'Memoir CGs',
  goToSparrowMail: 'Open Sparrow Mail',
  tabRoster: 'Roster',
  tabGifts: 'Gift Matrix',
  tabGallery: 'Ramble · Rendezvous · Memoirs',
  tabRules: 'Daily EXP & Official Rules',
  rosterSearchPlaceholder: 'Search acquaintance name, title, gift, or ID…',
  rosterAllElements: 'All Elements',
  rosterAllRarities: 'All Rarities',
  rosterFilterExclusive: 'Exclusive Gift',
  rosterFilterRendezvous: 'Has Rendezvous',
  rosterEmpty: 'No matching Acquaintances found.',
  rosterProtagNote: 'The detective protagonists (Munin / Hugin) do not have Acquaintance dossiers; use the perspective toggle above to switch dual-protagonist Memoir CGs:',
  cardRendezvousBadge: 'Rendezvous ×{n}',
  cardMemoirBadge: 'Memoirs ×{n}',
  cardMailBadge: 'Letters ×{n}',
  giftViewByGift: 'By Gift',
  giftViewByChar: 'By Acquaintance',
  giftSearchPlaceholder: 'Search gift name, acquaintance, or ID…',
  giftFilterAll: 'All Gifts',
  giftFilterExclusive: 'Exclusive (+1,000)',
  giftFilterR5: '5★ Regular (+400)',
  giftFilterR4: '4★ Regular (+200)',
  giftFilterUniversal: 'Universal (+400)',
  giftRecipientsLabel: 'Best Recipients',
  giftAllCharsNote: 'Grants +400 Trust EXP to any of the 19 Acquaintances',
  giftEmpty: 'No matching gifts or acquaintances found.',
  galleryRambleHeading: 'Silvernia Ramble Locations (9)',
  galleryRendezvousHeading: 'All Rendezvous Quests (7)',
  galleryMemoirsHeading: 'All Memoir CGs (24)',
  galleryAllChars: 'All Acquaintances',
  galleryInviteMailCta: 'Read Invitation Letter',
  rulesDailyHeading: 'Daily Activity Trust EXP Breakdown',
  rulesDailySubtitle: 'Non-gifting daily activities share a combined cap of 200 Trust EXP per day.',
  rulesColActivity: 'Activity / Interaction',
  rulesColTarget: 'Target',
  rulesColGain: 'Trust EXP',
  rulesColLimit: 'Limit',
  rulesTargetSingle: 'Single Character',
  rulesTargetTeam: 'Active Squad',
  rulesLimitDaily: '{n} / day',
  rulesLimitNone: 'No per-type cap',
  rulesLimitLifetime: '{n} total',
  rulesDailyEvents: {
    invite_visit: 'Invite to Office (first visit per spot/day)',
    chat: 'Conversation / Chat',
    real_estate: 'Real Estate Activity',
    couple_action: 'Couple Emote Interaction',
    reply_letter: 'Reply to Sparrow Mail',
    case_simulation: 'Case Simulation',
    dungeon_type: 'Challenge Dungeons (Standard)',
    dungeon_specific: 'Specific Challenge Stages',
    world_battle: 'Overworld Combat',
  },
  rulesAssistantHeading: 'Detective Office Invitation Spots (5)',
  rulesAssistantSubtitle: 'Inviting an Acquaintance to each office spot for the first time each day awards +50 Trust EXP per spot.',
  rulesFloorLabel: '{n}F',
  rulesOfficialHeading: 'Official In-Game Rules (5 Guides)',
  detailBackToHub: 'Back to Acquaintances',
  detailViewCombat: 'Combat Stats & Skills',
  detailAllMailsTitle: 'All Sparrow Mail from This Acquaintance',
  detailCharTaskTitle: 'Character Story Commission',
  detailCharTaskHint: 'Completing this commission records a milestone in Acquaintance Memories.',
  detailOpenInSparrowMail: 'Open in Sparrow Mail',
};

const ZHTW: AcquaintanceLocalePack = {
  ...ZH,
  hubSubtitle: '集中收錄 19 名非主角同謀的默契度養成、27 件禮物雙向速查矩陣、9 處銀城漫步景點、7 條密會劇情、24 組雙主角回憶錄 CG 及日常默契度獲取規則。',
  statAcquaintances: '同謀名錄',
  statGifts: '禮物清單',
  statStrollSpots: '漫步景點',
  statRendezvous: '密會劇情',
  statMemoirs: '回憶錄 CG',
  goToSparrowMail: '前往雀鳥信件',
  tabRoster: '同謀名錄',
  tabGifts: '送禮速查矩陣',
  tabGallery: '漫步 · 密會 · 回憶錄',
  tabRules: '日常獲取與官方規則',
  rosterSearchPlaceholder: '搜尋同謀姓名、稱號、偏好禮物或編號…',
  rosterAllElements: '全部屬性',
  rosterAllRarities: '全部星級',
  rosterFilterExclusive: '含專屬限定禮物',
  rosterFilterRendezvous: '含密會劇情',
  rosterEmpty: '未找到符合的同謀檔案。',
  rosterProtagNote: '偵探主角（霧寧 / 海基）不參與同謀與默契度系統；切換頁面頂部視角可同步瀏覽雙主角專屬回憶錄 CG：',
  cardRendezvousBadge: '密會 ×{n}',
  cardMemoirBadge: '回憶錄 ×{n}',
  cardMailBadge: '書信 ×{n}',
  giftViewByGift: '按禮物查角色',
  giftViewByChar: '按角色查禮物',
  giftSearchPlaceholder: '搜尋禮物名稱、同謀姓名或編號…',
  giftFilterAll: '全部禮物',
  giftFilterExclusive: '專屬限定 (+1,000)',
  giftFilterR5: '5★ 常規 (+400)',
  giftFilterR4: '4★ 常規 (+200)',
  giftFilterUniversal: '全員通用 (+400)',
  giftRecipientsLabel: '對應同謀',
  giftAllCharsNote: '贈予全部 19 名同謀均可獲得 +400 默契度',
  giftEmpty: '未找到符合的禮物或同謀記錄。',
  galleryRambleHeading: '銀城漫步景點總覽（9 處）',
  galleryRendezvousHeading: '密會劇情一覽（7 條）',
  galleryMemoirsHeading: '全員同謀回憶錄 CG（24 組）',
  galleryAllChars: '全部同謀',
  galleryInviteMailCta: '查看密會邀請函',
  rulesDailyHeading: '日常活動默契度獲取明細',
  rulesDailySubtitle: '透過日常玩法獲取的默契度全員共享每日上限 200 點（不含贈禮）。',
  rulesColActivity: '活動 / 互動途徑',
  rulesColTarget: '生效範圍',
  rulesColGain: '單次默契度',
  rulesColLimit: '次數限制',
  rulesTargetSingle: '對應同謀',
  rulesTargetTeam: '出戰全隊',
  rulesLimitDaily: '每日 {n} 次',
  rulesLimitNone: '無單類上限',
  rulesLimitLifetime: '累計 {n} 次',
  rulesDailyEvents: {
    invite_visit: '事務所邀請來訪（各招待點每日首次）',
    chat: '事務所 / 街區交談',
    real_estate: '地產經營互動',
    couple_action: '雙人互動動作',
    reply_letter: '回覆雀鳥信件',
    case_simulation: '案件模擬',
    dungeon_type: '歷練副本（常規養成類）',
    dungeon_specific: '歷練指定挑戰副本',
    world_battle: '大世界戰鬥',
  },
  rulesAssistantHeading: '事務所邀請來訪招待點位（5 處）',
  rulesAssistantSubtitle: '每日首次將同謀邀請至不同招待點位，各點位均可分別獲得 +50 默契度獎勵。',
  rulesOfficialHeading: '用戶端官方規則說明（5 篇）',
  detailBackToHub: '返回同謀大廳',
  detailViewCombat: '戰鬥屬性與技能詳情',
  detailAllMailsTitle: '該同謀的全部雀鳥信件',
  detailCharTaskTitle: '關聯角色任務',
  detailCharTaskHint: '完成該角色專屬委託後將自動記入同謀回憶錄事件。',
  detailOpenInSparrowMail: '在雀鳥信件中開啟',
};

const JA: AcquaintanceLocalePack = {
  ...EN,
  hubSubtitle: '全 19 名の秘密の盟友の絆育成、27 種プレゼント逆引き表、9 箇所の街の散策、7 件の交流、24 組の両主人公思い出 CG と日常絆獲得ルールを集約。',
  statAcquaintances: '秘密の盟友',
  statGifts: 'プレゼント',
  statStrollSpots: '散策スポット',
  statRendezvous: '交流',
  statMemoirs: '思い出 CG',
  goToSparrowMail: 'スパロウ郵便へ',
  tabRoster: '盟友一覧',
  tabGifts: 'プレゼント逆引き表',
  tabGallery: '散策・交流・思い出',
  tabRules: '日常獲得・公式ルール',
  rosterSearchPlaceholder: '盟友名、称号、好み、IDで検索…',
  rosterAllElements: 'すべての属性',
  rosterAllRarities: 'すべてのレア度',
  rosterFilterExclusive: '専用プレゼントあり',
  rosterFilterRendezvous: '交流ストーリーあり',
  rosterEmpty: '該当する秘密の盟友が見つかりません。',
  rosterProtagNote: '主人公（ムニン / フギン）は秘密の盟友対象外です。上部の視点切替で両主人公の思い出 CG を切り替えられます：',
  cardRendezvousBadge: '交流 ×{n}',
  cardMemoirBadge: '思い出 ×{n}',
  cardMailBadge: '書簡 ×{n}',
  giftViewByGift: 'プレゼントから探す',
  giftViewByChar: '盟友から探す',
  giftSearchPlaceholder: 'プレゼント名・盟友名・IDで検索…',
  giftFilterAll: 'すべて',
  giftFilterExclusive: '専用 (+1,000)',
  giftFilterR5: '★5 通常 (+400)',
  giftFilterR4: '★4 通常 (+200)',
  giftFilterUniversal: '汎用 (+400)',
  giftRecipientsLabel: '対象盟友',
  giftAllCharsNote: '全 19 名の盟友いずれに贈っても +400 絆値獲得',
  galleryRambleHeading: '街の散策スポット一覧（9 箇所）',
  galleryRendezvousHeading: '交流ストーリー一覧（7 件）',
  galleryMemoirsHeading: '全盟友 思い出 CG（24 組）',
  galleryAllChars: 'すべての盟友',
  galleryInviteMailCta: '招待状を読む',
  rulesDailyHeading: '日常コンテンツの絆値獲得一覧',
  rulesDailySubtitle: 'プレゼント以外の日常獲得上限は全盟友共通で 1 日 200 までです。',
  rulesColActivity: 'コンテンツ / 行動',
  rulesColTarget: '対象',
  rulesColGain: '獲得絆値',
  rulesColLimit: '回数制限',
  rulesTargetSingle: '対象盟友',
  rulesTargetTeam: '編成全員',
  rulesLimitDaily: '1 日 {n} 回',
  rulesLimitNone: '個別上限なし',
  rulesLimitLifetime: '累計 {n} 回',
  rulesDailyEvents: {
    invite_visit: '事務所への招待（各スポット初回）',
    chat: '会話・雑談',
    real_estate: '不動産運営',
    couple_action: '触れ合いモーション',
    reply_letter: 'スパロウ郵便への返信',
    case_simulation: '事件シミュレーション',
    dungeon_type: 'チャレンジ（通常育成）',
    dungeon_specific: '特定チャレンジステージ',
    world_battle: 'フィールド戦闘',
  },
  rulesAssistantHeading: '事務所の招待スポット（5 箇所）',
  rulesAssistantSubtitle: '各スポットへ 1 日初めて盟友を招待すると、それぞれ +50 の絆値を獲得できます。',
  rulesOfficialHeading: 'ゲーム内公式ルール説明（5 篇）',
  detailBackToHub: '盟友一覧へ戻る',
  detailViewCombat: '戦闘ステータス・スキル詳細',
  detailAllMailsTitle: 'この盟友からのスパロウ郵便',
  detailCharTaskTitle: '関連キャラストーリー',
  detailCharTaskHint: 'クリアすると秘密の盟友の思い出イベントに記録されます。',
  detailOpenInSparrowMail: 'スパロウ郵便で開く',
};

const KO: AcquaintanceLocalePack = {
  ...EN,
  hubSubtitle: '19명의 공모 유대 육성, 27종 선물 교차 검색표, 9곳의 실버니아 산책 명소, 7개의 밀회, 24종의 양주인공 회고록 CG 및 일일 유대 획득 규칙을 한곳에 정리했습니다.',
  statAcquaintances: '공모 목록',
  statGifts: '선물 목록',
  statStrollSpots: '산책 명소',
  statRendezvous: '밀회',
  statMemoirs: '회고록 CG',
  goToSparrowMail: '버드 우편으로',
  tabRoster: '공모 목록',
  tabGifts: '선물 매트릭스',
  tabGallery: '산책 · 밀회 · 회고록',
  tabRules: '일일 획득 및 공식 규칙',
  rosterSearchPlaceholder: '공모 이름, 칭호, 선호 선물 또는 ID 검색…',
  rosterAllElements: '전체 속성',
  rosterAllRarities: '전체 등급',
  rosterFilterExclusive: '전용 선물 보유',
  rosterFilterRendezvous: '밀회 보유',
  rosterEmpty: '일치하는 공모가 없습니다.',
  rosterProtagNote: '탐정 주인공(무닌 / 후긴)은 공모 대상이 아닙니다. 상단 시점 전환으로 양주인공 회고록 CG를 전환할 수 있습니다:',
  cardRendezvousBadge: '밀회 ×{n}',
  cardMemoirBadge: '회고록 ×{n}',
  cardMailBadge: '편지 ×{n}',
  giftViewByGift: '선물 기준 조회',
  giftViewByChar: '공모 기준 조회',
  giftSearchPlaceholder: '선물 이름, 공모 이름 또는 ID 검색…',
  giftFilterAll: '전체 선물',
  giftFilterExclusive: '전용 (+1,000)',
  giftFilterR5: '5★ 일반 (+400)',
  giftFilterR4: '4★ 일반 (+200)',
  giftFilterUniversal: '공용 (+400)',
  giftRecipientsLabel: '선호 공모',
  giftAllCharsNote: '19명의 모든 공모에게 선물 시 +400 유대 획득',
  galleryRambleHeading: '실버니아 산책 명소 (9곳)',
  galleryRendezvousHeading: '밀회 목록 (7개)',
  galleryMemoirsHeading: '전체 공모 회고록 CG (24종)',
  galleryAllChars: '전체 공모',
  galleryInviteMailCta: '초대 편지 보기',
  rulesDailyHeading: '일일 활동 유대 획득 표',
  rulesDailySubtitle: '선물 외 일일 활동으로 얻는 유대는 전체 합산 일일 200 상한을 공유합니다.',
  rulesColActivity: '활동 / 상호작용',
  rulesColTarget: '적용 대상',
  rulesColGain: '획득 유대',
  rulesColLimit: '횟수 제한',
  rulesTargetSingle: '해당 공모',
  rulesTargetTeam: '출전 파티',
  rulesLimitDaily: '일일 {n}회',
  rulesLimitNone: '개별 상한 없음',
  rulesLimitLifetime: '누적 {n}회',
  rulesDailyEvents: {
    invite_visit: '사무소 초대(장소별 일일 최초)',
    chat: '대화 / 교류',
    real_estate: '부동산 활동',
    couple_action: '2인 상호작용',
    reply_letter: '버드 우편 답장',
    case_simulation: '사건 시뮬레이션',
    dungeon_type: '챌린지 던전(일반)',
    dungeon_specific: '지정 챌린지 스테이지',
    world_battle: '필드 전투',
  },
  rulesAssistantHeading: '사무소 초대 위치 (5곳)',
  rulesAssistantSubtitle: '매일 처음으로 각 위치에 공모를 초대하면 위치별로 +50 유대를 획득합니다.',
  rulesOfficialHeading: '인게임 공식 규칙 설명 (5편)',
  detailBackToHub: '공모 허브로',
  detailViewCombat: '전투 스탯 및 스킬',
  detailAllMailsTitle: '이 공모의 모든 버드 우편',
  detailCharTaskTitle: '연관 캐릭터 임무',
  detailCharTaskHint: '임무 완료 시 공모 추억 이벤트에 자동 기록됩니다.',
  detailOpenInSparrowMail: '버드 우편에서 열기',
};

const DE: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Zur Spatzenpost',
  tabRoster: 'Verzeichnis',
  tabGifts: 'Geschenk-Matrix',
  tabGallery: 'Spaziergang · Treffen · Erinnerungen',
  tabRules: 'Tagespunkte & Regeln',
  detailBackToHub: 'Zurück zu Verbundenheit',
  detailViewCombat: 'Kampfwerte & Fähigkeiten',
  detailOpenInSparrowMail: 'In Spatzenpost öffnen',
};

const ES: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Ir a Correo Gorrión',
  tabRoster: 'Lista',
  tabGifts: 'Matriz de regalos',
  tabGallery: 'Paseos · Citas · Recuerdos',
  tabRules: 'Puntos diarios y reglas',
  detailBackToHub: 'Volver a Vínculos',
  detailViewCombat: 'Estadísticas y habilidades',
  detailOpenInSparrowMail: 'Abrir en Correo Gorrión',
};

const FR: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Courrier des Passereaux',
  tabRoster: 'Répertoire',
  tabGifts: 'Matrice de cadeaux',
  tabGallery: 'Balades · Rendez-vous · Souvenirs',
  tabRules: 'Gains quotidiens & règles',
  detailBackToHub: 'Retour aux Connaissances',
  detailViewCombat: 'Stats & compétences',
  detailOpenInSparrowMail: 'Ouvrir dans Courrier des Passereaux',
};

const ID: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Buka Sparrow Mail',
  tabRoster: 'Daftar Partner',
  tabGifts: 'Matriks Hadiah',
  tabRules: 'Aturan Harian & Resmi',
  detailBackToHub: 'Kembali ke Partner',
  detailOpenInSparrowMail: 'Buka di Sparrow Mail',
};

const PT: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Abrir Pardal-Correio',
  tabRoster: 'Lista',
  tabGifts: 'Matriz de Presentes',
  tabRules: 'Ganhos Diários e Regras',
  detailBackToHub: 'Voltar para Conhecidos',
  detailOpenInSparrowMail: 'Abrir no Pardal-Correio',
};

const RU: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'Почта «Воробей»',
  tabRoster: 'Компаньоны',
  tabGifts: 'Матрица подарков',
  tabGallery: 'Прогулки · Встречи · Воспоминания',
  tabRules: 'Ежедневный опыт и правила',
  detailBackToHub: 'Назад к Компаньонам',
  detailViewCombat: 'Боевые характеристики и навыки',
  detailOpenInSparrowMail: 'Открыть в Почте «Воробей»',
};

const TH: AcquaintanceLocalePack = {
  ...EN,
  goToSparrowMail: 'ไปรษณีย์ Sparrow',
  tabRoster: 'รายชื่อผู้ร่วมภารกิจ',
  tabGifts: 'ตารางของขวัญ',
  tabRules: 'กติกาและการรับค่ารายวัน',
  detailBackToHub: 'กลับไปหน้าผู้ร่วมภารกิจ',
  detailOpenInSparrowMail: 'เปิดในไปรษณีย์ Sparrow',
};

export const ACQUAINTANCE_STRINGS: Record<Locale, AcquaintanceLocalePack> = {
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
