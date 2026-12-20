import type { Locale } from './i18n';
import type { CommissionArchiveReason } from './commissionCatalog';

export interface CommissionLocalePack {
  prologueTitle: string;
  chapter1Prefix: string;
  acts: Record<number, string>;
  dialogueOnlyLabel: string;
  milestoneBadge: string;
  unlockFeatureLabel: string;
  huntTargetLabel: string;
  questChainSection: string;
  prevQuestsLabel: string;
  nextQuestsLabel: string;
  relatedStagesLabel: string;
  currentStageBadge: string;
  archiveBadge: string;
  archiveTitle: string;
  archiveReason: Record<CommissionArchiveReason, string>;
  shownCountTpl: string;
}

const ZH: CommissionLocalePack = {
  prologueTitle: '序幕',
  chapter1Prefix: '第一章 · {name}',
  acts: {
    1: '第一幕',
    2: '第二幕',
    3: '第三幕',
    4: '第四幕',
    5: '第五幕',
    6: '第六幕',
  },
  dialogueOnlyLabel: '仅看含剧情',
  milestoneBadge: '声望门槛',
  unlockFeatureLabel: '解锁功能',
  huntTargetLabel: '悬赏目标',
  questChainSection: '任务链与同案阶段',
  prevQuestsLabel: '前置委托',
  nextQuestsLabel: '后续委托',
  relatedStagesLabel: '同案 / 同链阶段',
  currentStageBadge: '当前',
  archiveBadge: '归档档案',
  archiveTitle: '非公开归档委托',
  archiveReason: {
    dev_test:
      '该条目为客户端配置表中残留的开发测试任务，未在正式游戏流程中投放；仅保留直达档案以供数据查考，不纳入公开列表与全站搜索。',
    orphan_legacy:
      '该条目为未被现行主线链路引用的旧版序幕或孤立声望门槛任务，仅保留直达档案以防外部断链，不纳入公开列表与全站搜索。',
    legacy_hunt:
      '该条目属于已从现行悬赏表移除的旧版或孤立通缉令节点，仅保留直达档案以供查考，不纳入公开列表与全站搜索。',
    wrapper_stub:
      '该条目为大世界追踪或场景退场用的技术包装外壳任务（无独立剧情对话），其完整步骤与剧情请直接查阅下方关联的主剧情委托；本页仅作直达归档保留。',
  },
  shownCountTpl: '显示 {shown} / {total} 条委托',
};

const EN: CommissionLocalePack = {
  prologueTitle: 'Prologue',
  chapter1Prefix: 'Chapter 1 · {name}',
  acts: {
    1: 'Act I',
    2: 'Act II',
    3: 'Act III',
    4: 'Act IV',
    5: 'Act V',
    6: 'Act VI',
  },
  dialogueOnlyLabel: 'With Dialogue Only',
  milestoneBadge: 'Reputation Gate',
  unlockFeatureLabel: 'Unlocks Feature',
  huntTargetLabel: 'Hunt Target',
  questChainSection: 'Quest Chain & Related Stages',
  prevQuestsLabel: 'Prerequisite',
  nextQuestsLabel: 'Next Commission',
  relatedStagesLabel: 'Related Stages',
  currentStageBadge: 'Current',
  archiveBadge: 'Archived',
  archiveTitle: 'Archived Commission Entry',
  archiveReason: {
    dev_test:
      'This entry is a residual developer test task in the client tables and is not available in live gameplay. It is archived for reference only and excluded from public lists and site search.',
    orphan_legacy:
      'This entry is an unreferenced legacy prologue or orphaned reputation gate outside the active main-story chain. It is archived for reference only and excluded from public lists and site search.',
    legacy_hunt:
      'This entry belongs to a removed or unreferenced bounty hunt node no longer listed in the active hunt table. It is archived for reference only and excluded from public lists and site search.',
    wrapper_stub:
      'This entry is a technical overworld tracker or exit wrapper without standalone dialogue. Refer to the linked main commission below for full objectives and script; this route is archived to avoid broken links.',
  },
  shownCountTpl: 'Showing {shown} / {total} commissions',
};

const KO: CommissionLocalePack = {
  prologueTitle: '프롤로그',
  chapter1Prefix: '제1장 · {name}',
  acts: {
    1: '제1막',
    2: '제2막',
    3: '제3막',
    4: '제4막',
    5: '제5막',
    6: '제6막',
  },
  dialogueOnlyLabel: '대사 있는 의뢰만',
  milestoneBadge: '명성 관문',
  unlockFeatureLabel: '기능 해금',
  huntTargetLabel: '현상금 목표',
  questChainSection: '의뢰 연계 및 관련 단계',
  prevQuestsLabel: '선행 의뢰',
  nextQuestsLabel: '후속 의뢰',
  relatedStagesLabel: '같은 사건 / 연계 단계',
  currentStageBadge: '현재',
  archiveBadge: '아카이브',
  archiveTitle: '비공개 아카이브 의뢰',
  archiveReason: {
    dev_test:
      '클라이언트 데이터에 남아 있는 개발 테스트용 임무로 정식 플레이에서는 제공되지 않습니다. 참고용 직통 아카이브로만 유지되며 공개 목록과 통합 검색에서는 제외됩니다.',
    orphan_legacy:
      '현재 메인 스토리 연계에 포함되지 않은 구버전 프롤로그 또는 미연결 명성 관문입니다. 링크 유지를 위해 아카이브로만 보관되며 공개 목록과 검색에서는 제외됩니다.',
    legacy_hunt:
      '현행 현상금 테이블에서 제외된 구버전 또는 미연결 토벌 노드입니다. 참고용 아카이브로만 보관되며 공개 목록과 검색에서는 제외됩니다.',
    wrapper_stub:
      '오버월드 추적 또는 퇴장 처리용 기술 래퍼 임무로 독립 대사가 없습니다. 아래 연결된 본편 의뢰에서 전체 진행과 대사를 확인하세요.',
  },
  shownCountTpl: '표시 중 {shown} / {total}개 의뢰',
};

const ZHTW: CommissionLocalePack = {
  prologueTitle: '序幕',
  chapter1Prefix: '第一章 · {name}',
  acts: {
    1: '第一幕',
    2: '第二幕',
    3: '第三幕',
    4: '第四幕',
    5: '第五幕',
    6: '第六幕',
  },
  dialogueOnlyLabel: '僅看含劇情',
  milestoneBadge: '聲望門檻',
  unlockFeatureLabel: '解鎖功能',
  huntTargetLabel: '懸賞目標',
  questChainSection: '任務鏈與同案階段',
  prevQuestsLabel: '前置委託',
  nextQuestsLabel: '後續委託',
  relatedStagesLabel: '同案 / 同鏈階段',
  currentStageBadge: '當前',
  archiveBadge: '歸檔檔案',
  archiveTitle: '非公開歸檔委託',
  archiveReason: {
    dev_test:
      '該條目為客戶端配置表中殘留的開發測試任務，未於正式遊戲流程中投放；僅保留直達檔案供資料查考，不納入公開列表與全站搜尋。',
    orphan_legacy:
      '該條目為未被現行主線鏈路引用的舊版序幕或孤立聲望門檻任務，僅保留直達檔案以防外部斷鏈，不納入公開列表與全站搜尋。',
    legacy_hunt:
      '該條目屬於已從現行懸賞表移除的舊版或孤立通緝令節點，僅保留直達檔案供查考，不納入公開列表與全站搜尋。',
    wrapper_stub:
      '該條目為大世界追蹤或場景退場用的技術包裝外殼任務（無獨立劇情對話），其完整步驟與劇情請直接查閱下方關聯的主劇情委託；本頁僅作直達歸檔保留。',
  },
  shownCountTpl: '顯示 {shown} / {total} 條委託',
};

const JA: CommissionLocalePack = {
  prologueTitle: 'プロローグ',
  chapter1Prefix: '第1章・{name}',
  acts: {
    1: '第1幕',
    2: '第2幕',
    3: '第3幕',
    4: '第4幕',
    5: '第5幕',
    6: '第6幕',
  },
  dialogueOnlyLabel: 'セリフありのみ',
  milestoneBadge: '名声条件',
  unlockFeatureLabel: '機能解放',
  huntTargetLabel: '懸賞ターゲット',
  questChainSection: '依頼チェーン・関連段階',
  prevQuestsLabel: '前提依頼',
  nextQuestsLabel: '後続依頼',
  relatedStagesLabel: '同一事件・関連段階',
  currentStageBadge: '現在',
  archiveBadge: 'アーカイブ',
  archiveTitle: '非公開アーカイブ依頼',
  archiveReason: {
    dev_test:
      'クライアントデータに残存する開発テスト用タスクであり、本編ではプレイできません。参照用アーカイブとしてのみ保持し、公開一覧とサイト検索から除外しています。',
    orphan_legacy:
      '現行メインストーリーの導線から参照されない旧プロローグまたは孤立した名声条件タスクです。リンク切れ防止のためアーカイブとしてのみ保持しています。',
    legacy_hunt:
      '現行の懸賞テーブルから除外された旧版・孤立ノードです。参照用アーカイブとしてのみ保持し、公開一覧とサイト検索から除外しています。',
    wrapper_stub:
      'フィールド追跡や退出制御用の技術ラッパー任務（独立セリフなし）です。詳細な手順とセリフは下の関連メイン依頼をご覧ください。',
  },
  shownCountTpl: '{shown} / {total} 件の依頼を表示',
};

const DE: CommissionLocalePack = {
  prologueTitle: 'Prolog',
  chapter1Prefix: 'Kapitel 1 · {name}',
  acts: {
    1: 'Akt I',
    2: 'Akt II',
    3: 'Akt III',
    4: 'Akt IV',
    5: 'Akt V',
    6: 'Akt VI',
  },
  dialogueOnlyLabel: 'Nur mit Dialog',
  milestoneBadge: 'Ruf-Hürde',
  unlockFeatureLabel: 'Schaltet frei',
  huntTargetLabel: 'Jagdziel',
  questChainSection: 'Auftragskette & Phasen',
  prevQuestsLabel: 'Voraussetzung',
  nextQuestsLabel: 'Folgeauftrag',
  relatedStagesLabel: 'Zugehörige Phasen',
  currentStageBadge: 'Aktuell',
  archiveBadge: 'Archiviert',
  archiveTitle: 'Archivierter Auftrag',
  archiveReason: {
    dev_test:
      'Dieser Eintrag ist eine interne Testaufgabe aus den Spieldaten und im regulären Spiel nicht verfügbar. Er wird nur als Archivseite vorgehalten und aus öffentlichen Listen sowie der Suche ausgeschlossen.',
    orphan_legacy:
      'Dieser Eintrag ist ein nicht mehr verknüpfter alter Prolog oder eine verwaiste Ruf-Hürde außerhalb der aktiven Hauptgeschichte. Nur als Archivseite erhalten.',
    legacy_hunt:
      'Dieser Eintrag gehört zu einem veralteten oder nicht mehr aktiven Kopfgeld-Knoten und ist nicht in den öffentlichen Listen oder der Suche enthalten.',
    wrapper_stub:
      'Dieser Eintrag ist eine technische Tracker- oder Ausgangs-Hülle ohne eigene Dialoge. Vollständige Schritte und Dialoge findest du im verknüpften Hauptauftrag unten.',
  },
  shownCountTpl: '{shown} / {total} Aufträge angezeigt',
};

const ES: CommissionLocalePack = {
  prologueTitle: 'Prólogo',
  chapter1Prefix: 'Capítulo 1 · {name}',
  acts: {
    1: 'Acto I',
    2: 'Acto II',
    3: 'Acto III',
    4: 'Acto IV',
    5: 'Acto V',
    6: 'Acto VI',
  },
  dialogueOnlyLabel: 'Solo con diálogo',
  milestoneBadge: 'Requisito de reputación',
  unlockFeatureLabel: 'Desbloquea',
  huntTargetLabel: 'Objetivo de caza',
  questChainSection: 'Cadena y fases relacionadas',
  prevQuestsLabel: 'Requisito previo',
  nextQuestsLabel: 'Siguiente encargo',
  relatedStagesLabel: 'Fases relacionadas',
  currentStageBadge: 'Actual',
  archiveBadge: 'Archivado',
  archiveTitle: 'Encargo archivado',
  archiveReason: {
    dev_test:
      'Esta entrada es una tarea de prueba residual del cliente y no está disponible en el juego activo. Se conserva solo como archivo y se excluye de listas públicas y búsqueda.',
    orphan_legacy:
      'Esta entrada es un prólogo antiguo o un hito de reputación huérfano fuera de la cadena principal activa. Se conserva solo como archivo.',
    legacy_hunt:
      'Esta entrada pertenece a un nodo de recompensa antiguo que ya no figura en la tabla activa. Se conserva solo como archivo.',
    wrapper_stub:
      'Esta entrada es un envoltorio técnico de seguimiento o salida sin diálogos propios. Consulta el encargo principal enlazado abajo para ver todos los pasos y diálogos.',
  },
  shownCountTpl: 'Mostrando {shown} / {total} encargos',
};

const FR: CommissionLocalePack = {
  prologueTitle: 'Prologue',
  chapter1Prefix: 'Chapitre 1 · {name}',
  acts: {
    1: 'Acte I',
    2: 'Acte II',
    3: 'Acte III',
    4: 'Acte IV',
    5: 'Acte V',
    6: 'Acte VI',
  },
  dialogueOnlyLabel: 'Avec dialogues',
  milestoneBadge: 'Seuil de réputation',
  unlockFeatureLabel: 'Débloque',
  huntTargetLabel: 'Cible de prime',
  questChainSection: 'Chaîne et étapes liées',
  prevQuestsLabel: 'Prérequis',
  nextQuestsLabel: 'Mission suivante',
  relatedStagesLabel: 'Étapes associées',
  currentStageBadge: 'Actuel',
  archiveBadge: 'Archivé',
  archiveTitle: 'Mission archivée',
  archiveReason: {
    dev_test:
      'Cette entrée est une tâche de test résiduelle absente du jeu actif. Elle est conservée uniquement en archive et exclue des listes publiques et de la recherche.',
    orphan_legacy:
      'Cette entrée correspond à un ancien prologue ou un palier de réputation orphelin hors de la trame principale active. Conservée uniquement en archive.',
    legacy_hunt:
      'Cette entrée appartient à un nœud de prime retiré de la table active. Conservée uniquement en archive et exclue des listes publiques.',
    wrapper_stub:
      'Cette entrée est une enveloppe technique de suivi sans dialogue propre. Consultez la mission principale liée ci-dessous pour les objectifs et dialogues complets.',
  },
  shownCountTpl: 'Affichage de {shown} / {total} missions',
};

const ID: CommissionLocalePack = {
  prologueTitle: 'Prolog',
  chapter1Prefix: 'Bab 1 · {name}',
  acts: {
    1: 'Babak I',
    2: 'Babak II',
    3: 'Babak III',
    4: 'Babak IV',
    5: 'Babak V',
    6: 'Babak VI',
  },
  dialogueOnlyLabel: 'Hanya berdialog',
  milestoneBadge: 'Batas Reputasi',
  unlockFeatureLabel: 'Membuka Fitur',
  huntTargetLabel: 'Target Buruan',
  questChainSection: 'Rangkaian & Tahap Terkait',
  prevQuestsLabel: 'Prasyarat',
  nextQuestsLabel: 'Komisi Berikutnya',
  relatedStagesLabel: 'Tahap Terkait',
  currentStageBadge: 'Saat ini',
  archiveBadge: 'Diarsipkan',
  archiveTitle: 'Komisi Diarsipkan',
  archiveReason: {
    dev_test:
      'Entri ini adalah tugas uji coba pengembang yang tersisa di data klien dan tidak tersedia di permainan aktif. Disimpan hanya sebagai arsip referensi.',
    orphan_legacy:
      'Entri ini adalah prolog lama atau gerbang reputasi yatim di luar rangkaian cerita utama aktif. Disimpan hanya sebagai arsip.',
    legacy_hunt:
      'Entri ini berasal dari simpul buruan lama yang tidak lagi aktif. Disimpan hanya sebagai arsip referensi dan dikecualikan dari daftar publik.',
    wrapper_stub:
      'Entri ini adalah pembungkus pelacakan teknis tanpa dialog mandiri. Lihat komisi utama tertaut di bawah untuk langkah dan naskah lengkap.',
  },
  shownCountTpl: 'Menampilkan {shown} / {total} komisi',
};

const PT: CommissionLocalePack = {
  prologueTitle: 'Prólogo',
  chapter1Prefix: 'Capítulo 1 · {name}',
  acts: {
    1: 'Ato I',
    2: 'Ato II',
    3: 'Ato III',
    4: 'Ato IV',
    5: 'Ato V',
    6: 'Ato VI',
  },
  dialogueOnlyLabel: 'Apenas com diálogo',
  milestoneBadge: 'Meta de reputação',
  unlockFeatureLabel: 'Desbloqueia',
  huntTargetLabel: 'Alvo de caça',
  questChainSection: 'Cadeia e etapas relacionadas',
  prevQuestsLabel: 'Pré-requisito',
  nextQuestsLabel: 'Próxima missão',
  relatedStagesLabel: 'Etapas relacionadas',
  currentStageBadge: 'Atual',
  archiveBadge: 'Arquivado',
  archiveTitle: 'Missão arquivada',
  archiveReason: {
    dev_test:
      'Esta entrada é uma tarefa de teste residual dos dados do cliente e não está disponível no jogo ativo. Mantida apenas em arquivo para referência.',
    orphan_legacy:
      'Esta entrada é um prólogo antigo ou requisito de reputação órfão fora da linha principal ativa. Mantida apenas em arquivo.',
    legacy_hunt:
      'Esta entrada pertence a um nó de caça removido da tabela ativa. Mantida apenas em arquivo e excluída das listas públicas.',
    wrapper_stub:
      'Esta entrada é um invólucro técnico de rastreamento sem diálogos próprios. Consulte a missão principal vinculada abaixo para ver todos os objetivos e falas.',
  },
  shownCountTpl: 'Exibindo {shown} / {total} missões',
};

const RU: CommissionLocalePack = {
  prologueTitle: 'Пролог',
  chapter1Prefix: 'Глава 1 · {name}',
  acts: {
    1: 'Акт I',
    2: 'Акт II',
    3: 'Акт III',
    4: 'Акт IV',
    5: 'Акт V',
    6: 'Акт VI',
  },
  dialogueOnlyLabel: 'Только с диалогом',
  milestoneBadge: 'Порог репутации',
  unlockFeatureLabel: 'Открывает',
  huntTargetLabel: 'Цель охоты',
  questChainSection: 'Цепочка и связанные этапы',
  prevQuestsLabel: 'Предыдущие',
  nextQuestsLabel: 'Следующие',
  relatedStagesLabel: 'Связанные этапы',
  currentStageBadge: 'Текущий',
  archiveBadge: 'В архиве',
  archiveTitle: 'Архивная запись поручения',
  archiveReason: {
    dev_test:
      'Эта запись — тестовое задание разработчиков, оставшееся в таблицах клиента и недоступное в игре. Сохранено только как архив и исключено из списков и поиска.',
    orphan_legacy:
      'Эта запись — устаревший пролог или несвязанный порог репутации вне активной сюжетной цепочки. Сохранено только как архив.',
    legacy_hunt:
      'Эта запись относится к устаревшему узлу охоты, удалённому из актуальной таблицы. Сохранено только как архив и исключено из общих списков.',
    wrapper_stub:
      'Эта запись — техническая обёртка отслеживания без собственных диалогов. Полные этапы и реплики смотрите в связанном основном поручении ниже.',
  },
  shownCountTpl: 'Показано {shown} / {total} поручений',
};

const TH: CommissionLocalePack = {
  prologueTitle: 'บทนำ',
  chapter1Prefix: 'บทที่ 1 · {name}',
  acts: {
    1: 'องก์ที่ 1',
    2: 'องก์ที่ 2',
    3: 'องก์ที่ 3',
    4: 'องก์ที่ 4',
    5: 'องก์ที่ 5',
    6: 'องก์ที่ 6',
  },
  dialogueOnlyLabel: 'เฉพาะที่มีบทสนทนา',
  milestoneBadge: 'เงื่อนไขชื่อเสียง',
  unlockFeatureLabel: 'ปลดล็อกฟีเจอร์',
  huntTargetLabel: 'เป้าหมายล่าค่าหัว',
  questChainSection: 'ห่วงโซ่ภารกิจและช่วงที่เกี่ยวข้อง',
  prevQuestsLabel: 'ภารกิจก่อนหน้า',
  nextQuestsLabel: 'ภารกิจถัดไป',
  relatedStagesLabel: 'ช่วงที่เกี่ยวข้อง',
  currentStageBadge: 'ปัจจุบัน',
  archiveBadge: 'เก็บถาวร',
  archiveTitle: 'ภารกิจที่เก็บถาวร',
  archiveReason: {
    dev_test:
      'รายการนี้เป็นภารกิจทดสอบสำหรับนักพัฒนาที่หลงเหลือในตารางข้อมูล ไม่ได้เปิดให้เล่นจริง จึงเก็บไว้เป็นหน้าอ้างอิงเท่านั้นและตัดออกจากรายการสาธารณะและระบบค้นหา',
    orphan_legacy:
      'รายการนี้เป็นบทนำรุ่นเก่าหรือเงื่อนไขชื่อเสียงที่ไม่ได้เชื่อมกับเนื้อเรื่องหลักปัจจุบัน จึงเก็บไว้เป็นหน้าอ้างอิงเท่านั้น',
    legacy_hunt:
      'รายการนี้เป็นโหนดล่าค่าหัวรุ่นเก่าที่ถูกนำออกจากตารางปัจจุบันแล้ว จึงเก็บไว้เป็นหน้าอ้างอิงเท่านั้น',
    wrapper_stub:
      'รายการนี้เป็นภารกิจตัวครอบทางเทคนิคสำหรับติดตามแผนที่ซึ่งไม่มีบทสนทนาแยก กรุณาดูรายละเอียดและบทสนทนาเต็มจากภารกิจหลักที่เชื่อมโยงด้านล่าง',
  },
  shownCountTpl: 'แสดง {shown} / {total} คำขอ',
};

export const COMMISSION_STRINGS: Record<Locale, CommissionLocalePack> = {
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
