import type { Locale } from './i18n';

export interface MemoryVaultLocalePack {
  hallFolio: string;
  hallBooksDesc: string;
  hallGossipDesc: string;
  hallObsDesc: string;
  hallEpiphanyDesc: string;
  hallEpiphanyBadge: string;
  booksSearchPlaceholder: string;
  allFormats: string;
  bookFormats: Record<'book' | 'paper' | 'stone' | 'letter' | 'painting', string>;
  bookOrderLabel: string;
  bookItemRecordLink: string;
  bookBackToList: string;
  bookGenderNote: string;
  gossipSubtitle: string;
  gossipUnlockHintLabel: string;
  obsSubtitle: string;
  obsSearchPlaceholder: string;
  allRegions: string;
  allSubregions: string;
  obsRewardLabel: string;
  obsExpandAll: string;
  obsCollapseAll: string;
  obsEmptyResults: string;
  booksEmptyResults: string;
  readInMemoryVaultMeta: string;
}

const ZH: MemoryVaultLocalePack = {
  hallFolio: 'HALL 0{n}',
  hallBooksDesc: '城中流传的书册、报刊、石碑铭文、信笺与馆藏画作，完整收录全 57 篇典籍正文。',
  hallGossipDesc: '散布于莫戈街与四冠街各大街区的坊间流言、家族秘辛与探听线索。',
  hallObsDesc: '大世界「城区记忆」观察板收录的 109 处街头铭文、告示、画报与时政快讯。',
  hallEpiphanyDesc: '游戏内该展厅暂未开放；站内装备档案已完整收录全部 29 件启示与 58 段附魔续篇。',
  hallEpiphanyBadge: '站内已完整收录',
  booksSearchPlaceholder: '搜索典籍标题、作者、摘录或物品编号…',
  allFormats: '全部载体',
  bookFormats: {
    book: '典籍书册',
    paper: '报刊单页',
    stone: '石碑铭文',
    letter: '信笺公函',
    painting: '馆藏画作',
  },
  bookOrderLabel: '馆藏编号',
  bookItemRecordLink: '查看对应收藏物品',
  bookBackToList: '返回典籍馆藏',
  bookGenderNote: '本文含主角称谓差异，已随顶部「雾宁 / 海基」视角偏好自动适配。',
  gossipSubtitle: '按白银城大区与街区整理的坊间传闻与探听条件。',
  gossipUnlockHintLabel: '探听条件',
  obsSubtitle: '按大区与街区整理的 109 处城区观察志与街头线索记录。',
  obsSearchPlaceholder: '搜索观察志标题、正文或街区…',
  allRegions: '全部大区',
  allSubregions: '全部街区',
  obsRewardLabel: '首次记录奖励',
  obsExpandAll: '展开全部',
  obsCollapseAll: '折叠全部',
  obsEmptyResults: '未找到匹配的城区观察志条目。',
  booksEmptyResults: '未找到匹配的典籍馆藏条目。',
  readInMemoryVaultMeta: '典籍馆藏全文',
};

const EN: MemoryVaultLocalePack = {
  hallFolio: 'HALL 0{n}',
  hallBooksDesc: 'Complete archive of all 57 collectible books, newspapers, stone inscriptions, letters, and curated paintings.',
  hallGossipDesc: 'Street rumors, family whispers, and unlock conditions gathered across Morgue Street and Four Crowns.',
  hallObsDesc: '109 localized City Observation boards, plaques, posters, and breaking bulletins across Silveria.',
  hallEpiphanyDesc: 'Marked "Coming Soon" in-game; all 29 active Epiphanies and 58 Enchant Backstories are already archived under Equipment.',
  hallEpiphanyBadge: 'Archived in Equipment',
  booksSearchPlaceholder: 'Search book title, author, excerpt, or item ID…',
  allFormats: 'All Formats',
  bookFormats: {
    book: 'Book',
    paper: 'Newspaper',
    stone: 'Inscription',
    letter: 'Letter',
    painting: 'Painting',
  },
  bookOrderLabel: 'Archive No.',
  bookItemRecordLink: 'View Collectible Item',
  bookBackToList: 'Back to Classical Curations',
  bookGenderNote: 'This text adapts protagonist titles based on the selected protagonist perspective.',
  gossipSubtitle: 'Street rumors and unlock conditions organized by region and district.',
  gossipUnlockHintLabel: 'Unlock Condition',
  obsSubtitle: '109 City Observation entries organized across 3 regions and 11 districts.',
  obsSearchPlaceholder: 'Search observation title, body, or district…',
  allRegions: 'All Regions',
  allSubregions: 'All Districts',
  obsRewardLabel: 'Discovery Reward',
  obsExpandAll: 'Expand All',
  obsCollapseAll: 'Collapse All',
  obsEmptyResults: 'No matching City Observation entries found.',
  booksEmptyResults: 'No matching Classical Curations found.',
  readInMemoryVaultMeta: 'Full Classical Curation Text',
};

const ZHTW: MemoryVaultLocalePack = {
  ...ZH,
  hallBooksDesc: '城中流傳的書冊、報刊、石碑銘文、信箋與館藏畫作，完整收錄全 57 篇典籍正文。',
  hallGossipDesc: '散布於莫戈街與四冠街各大街區的坊間流言、家族秘辛與探聽線索。',
  hallObsDesc: '大世界「城區記憶」觀察板收錄的 109 處街頭銘文、告示、畫報與時政快訊。',
  hallEpiphanyDesc: '遊戲內該展廳暫未開放；站內裝備檔案已完整收錄全部 29 件啟示與 58 段附魔續篇。',
  hallEpiphanyBadge: '站內已完整收錄',
  booksSearchPlaceholder: '搜尋典籍標題、作者、摘錄或物品編號…',
  allFormats: '全部載體',
  bookFormats: {
    book: '典籍書冊',
    paper: '報刊單頁',
    stone: '石碑銘文',
    letter: '信箋公函',
    painting: '館藏畫作',
  },
  bookOrderLabel: '館藏編號',
  bookItemRecordLink: '查看對應收藏物品',
  bookBackToList: '返回典籍館藏',
  bookGenderNote: '本文含主角稱謂差異，已隨頂部「霧寧 / 海基」視角偏好自動適配。',
  gossipSubtitle: '按白銀城大區與街區整理的坊間傳聞與探聽條件。',
  gossipUnlockHintLabel: '探聽條件',
  obsSubtitle: '按大區與街區整理的 109 處城區觀察誌與街頭線索記錄。',
  obsSearchPlaceholder: '搜尋觀察誌標題、正文或街區…',
  allRegions: '全部大區',
  allSubregions: '全部街區',
  obsRewardLabel: '首次記錄獎勵',
  obsExpandAll: '展開全部',
  obsCollapseAll: '折疊全部',
  obsEmptyResults: '未找到符合的城區觀察誌條目。',
  booksEmptyResults: '未找到符合的典籍館藏條目。',
  readInMemoryVaultMeta: '典籍館藏全文',
};

const JA: MemoryVaultLocalePack = {
  ...EN,
  hallBooksDesc: '白銀城各地に伝わる書籍・新聞・石碑・書簡・絵画の全 57 篇を完全収録。',
  hallGossipDesc: 'モルグ通りとフォー・クラウンズ各地区の噂話と解放条件を一覧収録。',
  hallObsDesc: '大世界のエリア観察ボードに記された 109 件の掲示・碑文・号外を収録。',
  hallEpiphanyDesc: 'ゲーム内では準備中ですが、当サイトの装備図鑑に全 29 種の啓示と 58 篇の付魔後日談を収録済みです。',
  hallEpiphanyBadge: '装備図鑑に収録済み',
  booksSearchPlaceholder: 'タイトル、著者、抜粋、アイテムIDで検索…',
  allFormats: 'すべての形式',
  bookFormats: {
    book: '書籍',
    paper: '新聞',
    stone: '石碑',
    letter: '書簡',
    painting: '絵画',
  },
  bookOrderLabel: '蔵書番号',
  bookItemRecordLink: '対応アイテムを見る',
  bookBackToList: '蔵書一覧へ戻る',
  bookGenderNote: 'この本文は選択した主人公の性別に応じて呼称が自動的に切り替わります。',
  gossipSubtitle: 'エリア・地区別の街のうわさ話と解放条件。',
  gossipUnlockHintLabel: '解放条件',
  obsSubtitle: '3 エリア・11 地区にわたる 109 件のエリア観察録。',
  obsSearchPlaceholder: '観察録のタイトル・本文・地区で検索…',
  allRegions: 'すべてのエリア',
  allSubregions: 'すべての地区',
  obsRewardLabel: '初回記録報酬',
  obsExpandAll: 'すべて展開',
  obsCollapseAll: 'すべて折りたたむ',
  obsEmptyResults: '該当するエリア観察録が見つかりません。',
  booksEmptyResults: '該当する蔵書が見つかりません。',
  readInMemoryVaultMeta: '蔵書全文を読む',
};

const KO: MemoryVaultLocalePack = {
  ...EN,
  hallBooksDesc: '도서, 신문, 비문, 서신, 회화 등 총 57편의 기록 보관소 전문을 수록했습니다.',
  hallGossipDesc: '모르그 거리와 사관 거리 각 구역의 소문과 해금 조건을 정리했습니다.',
  hallObsDesc: '도시 곳곳의 관찰 보드에서 수집하는 109건의 구역 관찰록과 거리 기록입니다.',
  hallEpiphanyDesc: '인게임에서는 준비 중이나, 위키 장비 도감에 현행 깨달음 29종과 인챈트 후일담 58편이 이미 수록되어 있습니다.',
  hallEpiphanyBadge: '장비 도감 수록 완료',
  booksSearchPlaceholder: '제목, 저자, 발췌 또는 아이템 ID 검색…',
  allFormats: '전체 형식',
  bookFormats: {
    book: '서적',
    paper: '신문',
    stone: '비문',
    letter: '서신',
    painting: '회화',
  },
  bookOrderLabel: '보관 번호',
  bookItemRecordLink: '관련 아이템 보기',
  bookBackToList: '기록 보관소 목록으로',
  bookGenderNote: '이 문서는 선택한 주인공 성별 설정에 따라 호칭이 자동으로 전환됩니다.',
  gossipSubtitle: '지역 및 구역별 길거리 소문과 해금 조건.',
  gossipUnlockHintLabel: '해금 조건',
  obsSubtitle: '3개 지역, 11개 구역의 109건 구역 관찰록.',
  obsSearchPlaceholder: '관찰록 제목, 본문 또는 구역 검색…',
  allRegions: '전체 지역',
  allSubregions: '전체 구역',
  obsRewardLabel: '최초 기록 보상',
  obsExpandAll: '모두 펼치기',
  obsCollapseAll: '모두 접기',
  obsEmptyResults: '일치하는 구역 관찰록이 없습니다.',
  booksEmptyResults: '일치하는 기록 보관소 항목이 없습니다.',
  readInMemoryVaultMeta: '기록 보관소 전문',
};

export const MEMORY_VAULT_STRINGS: Record<Locale, MemoryVaultLocalePack> = {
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
