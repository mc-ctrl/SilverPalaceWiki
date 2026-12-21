import type { Locale } from './i18n';

export interface SparrowMailLocalePack {
  subtitle: string;
  searchPlaceholder: string;
  allCategories: string;
  allSources: string;
  sourceAffinity: string;
  sourceCommission: string;
  sourceRecords: string;
  filterRepliesOnly: string;
  filterWaxOnly: string;
  waxSealedBadge: string;
  replyBranchesBadge: string;
  playerReplySingleBadge: string;
  emptyResults: string;
  goToAcquaintances: string;
  backToList: string;
  metaSectionTitle: string;
  triggerLabel: string;
  triggerAffinityText: string;
  triggerCommissionText: string;
  triggerAchieveText: string;
  triggerWorldLevelText: string;
  relatedAcquaintanceLabel: string;
  relatedCommissionLabel: string;
  relatedStepCommissionNote: string;
  relatedItemLabel: string;
  relatedHotelLabel: string;
  readInSparrowMailCta: string;
  commissionMailSectionTitle: string;
  commissionMailHint: string;
  itemMailJumpTitle: string;
  perspectiveLabel: string;
  perspectiveHint: string;
  replyPromptLabel: string;
  playerReplyTag: string;
  charReplyTag: string;
  replyMismatchNote: string;
  noReplyNote: string;
  statTotalLetters: string;
  statFollowUps: string;
  statWaxSealed: string;
}

const ZH: SparrowMailLocalePack = {
  subtitle: '收录白银城全部 36 封实装往来书信（含 19 封同谋 Lv.3 特别来信与 40 封角色回信分支、14 封委托与密会信件及 3 封成就/开局来信）。',
  searchPlaceholder: '搜索书信标题、发件人、关联同谋、委托或编号…',
  allCategories: '全部分类',
  allSources: '全部来源',
  sourceAffinity: '同谋 Lv.3 特别来信',
  sourceCommission: '委托与密会',
  sourceRecords: '成就与开局',
  filterRepliesOnly: '仅看含回信分支',
  filterWaxOnly: '仅看火漆密信',
  waxSealedBadge: '火漆密信',
  replyBranchesBadge: '{n} 条回信分支',
  playerReplySingleBadge: '含侦探回信',
  emptyResults: '未找到匹配的雀鸟邮件。',
  goToAcquaintances: '前往同谋档案',
  backToList: '返回雀鸟邮件',
  metaSectionTitle: '往来档案与跨模块关联',
  triggerLabel: '触发途径',
  triggerAffinityText: '同谋默契达到 Lv.{lv}',
  triggerCommissionText: '推进对应委托任务时送达',
  triggerAchieveText: '达成对应玩法里程碑时送达（火漆封缄）',
  triggerWorldLevelText: '危情等级 Lv.{lv}（初抵白银城开局来信）',
  relatedAcquaintanceLabel: '发件同谋档案',
  relatedCommissionLabel: '关联委托任务',
  relatedStepCommissionNote: '任务步骤中查阅',
  relatedItemLabel: '对应默契回报物品',
  relatedHotelLabel: '前往希尔伯特旅馆',
  readInSparrowMailCta: '在雀鸟邮件中查看',
  commissionMailSectionTitle: '关联雀鸟邮件',
  commissionMailHint: '本委托在接取或推进过程中会收到以下雀鸟邮件，点击可阅读完整信件与回信。',
  itemMailJumpTitle: '在雀鸟邮件中阅读来信全文',
  perspectiveLabel: '主角视角',
  perspectiveHint: '同步切换信件中主角姓名与称谓',
  replyPromptLabel: '选择回信选项',
  playerReplyTag: '侦探回信',
  charReplyTag: '角色回信',
  replyMismatchNote: '注：客户端 P_Letters 配置表将该信 ReplyTemp 误填为通用模板 45，本站已按 Event=8 回信表还原真实双分支。',
  noReplyNote: '此信为单向投递文件，无需回信。',
  statTotalLetters: '实装书信',
  statFollowUps: '角色回信',
  statWaxSealed: '火漆密信',
};

const EN: SparrowMailLocalePack = {
  subtitle: 'Archive of all 36 live Sparrow Mail letters across Silveria, including 19 Acquaintance Lv.3 Special Letters with 40 branching replies, 14 Commission & Rendezvous letters, and 3 Achievement / Opening records.',
  searchPlaceholder: 'Search title, sender, acquaintance, commission, or ID…',
  allCategories: 'All Categories',
  allSources: 'All Triggers',
  sourceAffinity: 'Acquaintance Lv.3',
  sourceCommission: 'Commissions & Rendezvous',
  sourceRecords: 'Achievements & Launch',
  filterRepliesOnly: 'With Replies Only',
  filterWaxOnly: 'Wax-Sealed Only',
  waxSealedBadge: 'Wax-Sealed',
  replyBranchesBadge: '{n} reply branches',
  playerReplySingleBadge: 'Detective Reply',
  emptyResults: 'No matching Sparrow Mail letters found.',
  goToAcquaintances: 'Open Acquaintances',
  backToList: 'Back to Sparrow Mail',
  metaSectionTitle: 'Dispatch Record & Cross-Links',
  triggerLabel: 'Delivery Trigger',
  triggerAffinityText: 'Reach Acquaintance Trust Lv.{lv}',
  triggerCommissionText: 'Delivered while progressing the linked Commission',
  triggerAchieveText: 'Delivered upon completing the associated gameplay milestone (Wax-Sealed)',
  triggerWorldLevelText: 'Threat Level Lv.{lv} (Opening Letter)',
  relatedAcquaintanceLabel: 'Acquaintance Dossier',
  relatedCommissionLabel: 'Linked Commission',
  relatedStepCommissionNote: 'Read during quest step',
  relatedItemLabel: 'Fulfilment Reward Item',
  relatedHotelLabel: "Visit Hilbert's Hotel",
  readInSparrowMailCta: 'Open in Sparrow Mail',
  commissionMailSectionTitle: 'Linked Sparrow Mail',
  commissionMailHint: 'The following Sparrow Mail correspondence is delivered or inspected during this Commission.',
  itemMailJumpTitle: 'Read Full Letter in Sparrow Mail',
  perspectiveLabel: 'Protagonist',
  perspectiveHint: 'Syncs protagonist name & forms of address',
  replyPromptLabel: 'Reply Options',
  playerReplyTag: 'Detective Reply',
  charReplyTag: 'Character Reply',
  replyMismatchNote: 'Note: Client P_Letters misconfigures ReplyTemp=45; real dual reply branches have been restored via Event=8 lookup.',
  noReplyNote: 'One-way dispatch; no reply required.',
  statTotalLetters: 'Live Letters',
  statFollowUps: 'Follow-Up Replies',
  statWaxSealed: 'Wax-Sealed',
};

const ZHTW: SparrowMailLocalePack = {
  ...ZH,
  subtitle: '收錄白銀城全部 36 封實裝往來書信（含 19 封同謀 Lv.3 特別來信與 40 封角色回信分支、14 封委託與密會信件及 3 封成就/開局來信）。',
  searchPlaceholder: '搜尋書信標題、寄件人、關聯同謀、委託或編號…',
  allCategories: '全部分類',
  allSources: '全部來源',
  sourceAffinity: '同謀 Lv.3 特別來信',
  sourceCommission: '委託與密會',
  sourceRecords: '成就與開局',
  filterRepliesOnly: '僅看含回信分支',
  filterWaxOnly: '僅看火漆密信',
  waxSealedBadge: '火漆密信',
  replyBranchesBadge: '{n} 條回信分支',
  playerReplySingleBadge: '含偵探回信',
  emptyResults: '未找到符合的雀鳥信件。',
  goToAcquaintances: '前往同謀檔案',
  backToList: '返回雀鳥信件',
  metaSectionTitle: '往來檔案與跨模組關聯',
  triggerLabel: '觸發途徑',
  triggerAffinityText: '同謀默契達到 Lv.{lv}',
  triggerCommissionText: '推進對應委託任務時送達',
  triggerAchieveText: '達成對應玩法里程碑時送達（火漆封緘）',
  triggerWorldLevelText: '危情等級 Lv.{lv}（初抵白銀城開局來信）',
  relatedAcquaintanceLabel: '寄件同謀檔案',
  relatedCommissionLabel: '關聯委託任務',
  relatedStepCommissionNote: '任務步驟中查閱',
  relatedItemLabel: '對應默契回報物品',
  relatedHotelLabel: '前往希爾伯特旅館',
  readInSparrowMailCta: '在雀鳥信件中查看',
  commissionMailSectionTitle: '關聯雀鳥信件',
  commissionMailHint: '本委託在接取或推進過程中會收到以下雀鳥信件，點擊可閱讀完整信件與回信。',
  itemMailJumpTitle: '在雀鳥信件中閱讀來信全文',
  perspectiveLabel: '主角視角',
  perspectiveHint: '同步切換信件中主角姓名與稱謂',
  replyPromptLabel: '選擇回信選項',
  playerReplyTag: '偵探回信',
  charReplyTag: '角色回信',
  replyMismatchNote: '註：用戶端 P_Letters 設定表將該信 ReplyTemp 誤填為通用模板 45，本站已按 Event=8 回信表還原真實雙分支。',
  noReplyNote: '此信為單向投遞文件，無需回信。',
  statTotalLetters: '實裝書信',
  statFollowUps: '角色回信',
  statWaxSealed: '火漆密信',
};

const JA: SparrowMailLocalePack = {
  ...EN,
  subtitle: '白銀城で実装済みの全 36 通のスパロウ郵便を収録（秘密の盟友 Lv.3 特別書簡 19 通＋返信分岐 40 通、依頼・交流関連 14 通、実績・序章 3 通）。',
  searchPlaceholder: 'タイトル、差出人、盟友、依頼名、IDで検索…',
  allCategories: 'すべての分類',
  allSources: 'すべての入手元',
  sourceAffinity: '秘密の盟友 Lv.3',
  sourceCommission: '依頼・交流',
  sourceRecords: '実績・序章',
  filterRepliesOnly: '返信ありのみ',
  filterWaxOnly: '封蝋の手紙のみ',
  waxSealedBadge: '封蝋の手紙',
  replyBranchesBadge: '返信分岐 {n} 種',
  playerReplySingleBadge: '探偵の返信あり',
  emptyResults: '該当するスパロウ郵便が見つかりません。',
  goToAcquaintances: '秘密の盟友を見る',
  backToList: 'スパロウ郵便へ戻る',
  metaSectionTitle: '関連情報・クロスリンク',
  triggerLabel: '受信条件',
  triggerAffinityText: '絆レベル Lv.{lv} 到達',
  triggerCommissionText: '対応する依頼の進行中に受信',
  triggerAchieveText: '対応コンテンツの実績達成で受信（封蝋）',
  triggerWorldLevelText: '危険度 Lv.{lv}（物語開始時の手紙）',
  relatedAcquaintanceLabel: '差出人の盟友ファイル',
  relatedCommissionLabel: '関連する依頼',
  relatedStepCommissionNote: '任務ステップ内で閲覧',
  relatedItemLabel: '対応お返しアイテム',
  relatedHotelLabel: 'ヒルベルトホテルへ',
  readInSparrowMailCta: 'スパロウ郵便で読む',
  commissionMailSectionTitle: '関連するスパロウ郵便',
  commissionMailHint: 'この依頼の受注・進行中に関連する手紙です。クリックすると全文と返信を確認できます。',
  itemMailJumpTitle: 'スパロウ郵便で手紙の全文を読む',
  perspectiveLabel: '主人公視点',
  perspectiveHint: '本文中の主人公名・呼称を切り替え',
  replyPromptLabel: '返信の選択肢',
  playerReplyTag: '探偵の返信',
  charReplyTag: 'キャラからの返信',
  replyMismatchNote: '注：クライアント P_Letters の ReplyTemp=45 誤設定を Event=8 参照により本来の2分岐へ復元しています。',
  noReplyNote: '返信不要の通達書簡です。',
  statTotalLetters: '収録書簡',
  statFollowUps: 'キャラ返信',
  statWaxSealed: '封蝋書簡',
};

const KO: SparrowMailLocalePack = {
  ...EN,
  subtitle: '실버니아의 실장된 버드 우편 36통 전체 수록(공모 Lv.3 특별 편지 19통 + 답장 분기 40통, 의뢰·밀회 14통, 업적·오프닝 3통).',
  searchPlaceholder: '제목, 발신인, 공모, 의뢰명 또는 ID 검색…',
  allCategories: '전체 분류',
  allSources: '전체 출처',
  sourceAffinity: '공모 Lv.3 특별 편지',
  sourceCommission: '의뢰 및 밀회',
  sourceRecords: '업적 및 시작',
  filterRepliesOnly: '답장 포함만',
  filterWaxOnly: '밀랍 봉인만',
  waxSealedBadge: '밀랍 봉인',
  replyBranchesBadge: '답장 분기 {n}개',
  playerReplySingleBadge: '탐정 답장 포함',
  emptyResults: '일치하는 버드 우편이 없습니다.',
  goToAcquaintances: '공모 도감으로',
  backToList: '버드 우편 목록으로',
  metaSectionTitle: '관련 기록 및 링크',
  triggerLabel: '수신 조건',
  triggerAffinityText: '공모 유대 Lv.{lv} 달성',
  triggerCommissionText: '연결된 의뢰 진행 시 수신',
  triggerAchieveText: '관련 콘텐츠 마일스톤 달성 시 수신(밀랍 봉인)',
  triggerWorldLevelText: '위험 등급 Lv.{lv} (시작 편지)',
  relatedAcquaintanceLabel: '발신 공모 프로필',
  relatedCommissionLabel: '연관 의뢰',
  relatedStepCommissionNote: '임무 단계 중 열람',
  relatedItemLabel: '유대 보답 아이템',
  relatedHotelLabel: '힐베르트 호텔 이동',
  readInSparrowMailCta: '버드 우편에서 보기',
  commissionMailSectionTitle: '연관 버드 우편',
  commissionMailHint: '이 의뢰를 진행하는 동안 수신하거나 확인하는 버드 우편입니다.',
  itemMailJumpTitle: '버드 우편에서 편지 전문 읽기',
  perspectiveLabel: '주인공 시점',
  perspectiveHint: '편지 내 주인공 이름과 호칭 동기화',
  replyPromptLabel: '답장 선택지',
  playerReplyTag: '탐정의 답장',
  charReplyTag: '캐릭터 답장',
  replyMismatchNote: '참고: 클라이언트 P_Letters의 ReplyTemp=45 오류를 Event=8 역참조로 실제 2분기 답장으로 복원했습니다.',
  noReplyNote: '단방향 전달 문서로 답장이 필요하지 않습니다.',
  statTotalLetters: '수록 편지',
  statFollowUps: '캐릭터 답장',
  statWaxSealed: '밀랍 봉인',
};

const DE: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Alle Kategorien',
  allSources: 'Alle Auslöser',
  sourceAffinity: 'Verbundenheit Lv. 3',
  sourceCommission: 'Aufträge & Treffen',
  sourceRecords: 'Erfolge & Auftakt',
  filterRepliesOnly: 'Nur mit Antworten',
  filterWaxOnly: 'Nur Siegelbriefe',
  waxSealedBadge: 'Wachssiegel',
  goToAcquaintances: 'Zu Verbundenheit',
  backToList: 'Zurück zur Spatzenpost',
  readInSparrowMailCta: 'In Spatzenpost öffnen',
  commissionMailSectionTitle: 'Verknüpfte Spatzenpost',
  itemMailJumpTitle: 'Brief in der Spatzenpost lesen',
};

const ES: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Todas las categorías',
  allSources: 'Todos los orígenes',
  sourceAffinity: 'Vínculos Nv. 3',
  sourceCommission: 'Encargos y citas',
  sourceRecords: 'Logros e inicio',
  filterRepliesOnly: 'Solo con respuestas',
  filterWaxOnly: 'Solo lacrados',
  waxSealedBadge: 'Sellado con lacre',
  goToAcquaintances: 'Ir a Vínculos',
  backToList: 'Volver a Correo Gorrión',
  readInSparrowMailCta: 'Abrir en Correo Gorrión',
  commissionMailSectionTitle: 'Correo Gorrión vinculado',
  itemMailJumpTitle: 'Leer carta completa en Correo Gorrión',
};

const FR: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Toutes les catégories',
  allSources: 'Toutes les sources',
  sourceAffinity: 'Connaissances Niv. 3',
  sourceCommission: 'Missions & rendez-vous',
  sourceRecords: 'Succès & ouverture',
  filterRepliesOnly: 'Avec réponses uniquement',
  filterWaxOnly: 'Sceau de cire uniquement',
  waxSealedBadge: 'Sceau de cire',
  goToAcquaintances: 'Voir Connaissances',
  backToList: 'Retour au Courrier des Passereaux',
  readInSparrowMailCta: 'Ouvrir dans Courrier des Passereaux',
  commissionMailSectionTitle: 'Courrier lié',
  itemMailJumpTitle: 'Lire la lettre dans Courrier des Passereaux',
};

const ID: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Semua Kategori',
  allSources: 'Semua Sumber',
  sourceAffinity: 'Partner Lv. 3',
  sourceCommission: 'Komisi & Pertemuan',
  sourceRecords: 'Pencapaian & Pembuka',
  waxSealedBadge: 'Segel Lilin',
  goToAcquaintances: 'Buka Partner',
  backToList: 'Kembali ke Sparrow Mail',
  readInSparrowMailCta: 'Buka di Sparrow Mail',
  commissionMailSectionTitle: 'Sparrow Mail Terkait',
  itemMailJumpTitle: 'Baca Surat di Sparrow Mail',
};

const PT: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Todas as categorias',
  allSources: 'Todas as origens',
  sourceAffinity: 'Conhecidos Nv. 3',
  sourceCommission: 'Comissões e encontros',
  sourceRecords: 'Conquistas e início',
  waxSealedBadge: 'Lacre de cera',
  goToAcquaintances: 'Abrir Conhecidos',
  backToList: 'Voltar ao Pardal-Correio',
  readInSparrowMailCta: 'Abrir no Pardal-Correio',
  commissionMailSectionTitle: 'Pardal-Correio vinculado',
  itemMailJumpTitle: 'Ler carta completa no Pardal-Correio',
};

const RU: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'Все категории',
  allSources: 'Все источники',
  sourceAffinity: 'Компаньоны Ур. 3',
  sourceCommission: 'Поручения и встречи',
  sourceRecords: 'Достижения и начало',
  filterRepliesOnly: 'Только с ответами',
  filterWaxOnly: 'С сургучной печатью',
  waxSealedBadge: 'Сургучная печать',
  goToAcquaintances: 'Перейти к Компаньонам',
  backToList: 'Назад к Почте «Воробей»',
  readInSparrowMailCta: 'Открыть в Почте «Воробей»',
  commissionMailSectionTitle: 'Связанные письма',
  itemMailJumpTitle: 'Читать письмо в Почте «Воробей»',
};

const TH: SparrowMailLocalePack = {
  ...EN,
  allCategories: 'ทุกหมวดหมู่',
  allSources: 'ทุกแหล่งที่มา',
  sourceAffinity: 'ผู้ร่วมภารกิจ Lv. 3',
  sourceCommission: 'คำขอและการนัดพบ',
  sourceRecords: 'ความสำเร็จและเริ่มต้น',
  waxSealedBadge: 'ตราครั่ง',
  goToAcquaintances: 'ไปยังผู้ร่วมภารกิจ',
  backToList: 'กลับไปยังไปรษณีย์ Sparrow',
  readInSparrowMailCta: 'เปิดในไปรษณีย์ Sparrow',
  commissionMailSectionTitle: 'จดหมายที่เกี่ยวข้อง',
  itemMailJumpTitle: 'อ่านจดหมายฉบับเต็มในไปรษณีย์ Sparrow',
};

export const SPARROW_MAIL_STRINGS: Record<Locale, SparrowMailLocalePack> = {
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
