import type { Locale } from './i18n';
import type { LocalizedText } from './shared';
import { characterHref, guidePartHref, guideSeriesHref, moduleHref, motiveHref } from './paths';

export interface SpotlightEntry {
  id: string;
  tag: LocalizedText;
  tone: 'crimson' | 'brass' | 'silver';
  title: LocalizedText;
  summary: LocalizedText;
  href: string;
  artIcon?: string;
}

export interface MechanicsMonograph {
  code: string;
  title: LocalizedText;
  abstract: LocalizedText;
  status: 'archiving' | 'live';
  href?: string;
}

/**
 * 正式服专题 / 近期更新动态位配置（支持全 12 语言）。
 */
export const LAUNCH_SPOTLIGHT: SpotlightEntry[] = [
  {
    id: 'release-1-0-ready',
    tone: 'crimson',
    tag: {
      zh: '1.0 公测版',
      en: 'RELEASE 1.0',
      ko: '1.0 정식판',
      zhtw: '1.0 公測版',
      ja: '1.0 正式版',
      de: 'RELEASE 1.0',
      es: 'VERSIÓN 1.0',
      fr: 'VERSION 1.0',
      id: 'RILIS 1.0',
      pt: 'VERSÃO 1.0',
      ru: 'РЕЛИЗ 1.0',
      th: 'เวอร์ชัน 1.0',
    },
    title: {
      zh: '银城档案室升级 1.0 · 全 12 语数据就绪',
      en: 'Silveria Archive 1.0 · All 12 Languages Ready',
      ko: '실버리아 아카이브 1.0 · 12개 언어 데이터 완비',
      zhtw: '銀城檔案室升級 1.0 · 全 12 語資料就緒',
      ja: '銀城アーカイブ 1.0 刷新・全12言語対応',
      de: 'Silveria-Archiv 1.0 · Alle 12 Sprachen bereit',
      es: 'Archivo Silveria 1.0 · Los 12 idiomas listos',
      fr: 'Archive Silveria 1.0 · 12 langues prêtes',
      id: 'Arsip Silveria 1.0 · 12 Bahasa Siap',
      pt: 'Arquivo Silveria 1.0 · 12 Idiomas Prontos',
      ru: 'Архив Сильверии 1.0 · Все 12 языков готовы',
      th: 'หอจดหมายเหตุ Silveria 1.0 · พร้อมครบ 12 ภาษา',
    },
    summary: {
      zh: '全面适配 Release 1.0：21 名角色、72 件动机、行装 0–5 级精炼与启示附魔池、历练掉落与希尔伯特旅馆全量收录。',
      en: 'Updated for Release 1.0: 21 characters, 72 motives, Lv.0–5 implement refinement, epiphany enchantment pools, dungeon drops, and Hilbert Hotel.',
      ko: 'Release 1.0 완전 대응: 캐릭터 21명, 동기 72종, 장비 0~5 제련 및 깨달음 인챈트 풀, 챌린지 드롭, 힐베르트 호텔 수록.',
      zhtw: '全面適配 Release 1.0：21 名角色、72 件動機、行裝 0–5 級精煉與啟示附魔池、歷練掉落與希爾伯特旅館全量收錄。',
      ja: 'Release 1.0 完全対応：21キャラ・72動機・装備Lv.0〜5精錬・啓示エンチャントプール・チャレンジドロップ・ヒルベルトホテルを網羅。',
      de: 'Bereit für Release 1.0: 21 Charaktere, 72 Motive, Utensilien-Verfeinerung St. 0–5, Epiphanien-Verzauberungspools, Drops & Hilberts Hotel.',
      es: 'Adaptado a la versión 1.0: 21 personajes, 72 motivos, refinamiento Nv.0–5, pools de encantamiento de epifanías, botín y Hotel Hilbert.',
      fr: 'Mis à jour pour la 1.0 : 21 personnages, 72 mobiles, raffinement Niv.0–5, pools d’enchantement d’épiphanies, butin et Hôtel Hilbert.',
      id: 'Diperbarui untuk Rilis 1.0: 21 karakter, 72 motive, refine implement Lv.0–5, pool enchantment epiphany, drop ajang uji, dan Hilbert Hotel.',
      pt: 'Atualizado para a versão 1.0: 21 personagens, 72 motivos, refino Nv.0–5, pools de encantamento de epifanias, drops e Hotel Hilbert.',
      ru: 'Обновлено для релиза 1.0: 21 персонаж, 72 мотива, закалка инсигний ур. 0–5, пулы зачарований озарений, добыча и отель «У Гильберта».',
      th: 'อัปเดตสำหรับเวอร์ชัน 1.0: 21 ตัวละคร, 72 แรงจูงใจ, ขัดเกลาเครื่องมือ Lv.0–5, พูลเสริมพลังบันทึกคดี, ดรอปการฝึกฝน และโรงแรม Hilbert',
    },
    href: moduleHref('equipment'),
  },
  {
    id: 'featured-ashley',
    tone: 'brass',
    tag: {
      zh: '角色焦点 · ★★★★★',
      en: 'CHARACTER · ★★★★★',
      ko: '캐릭터 포커스 · ★★★★★',
      zhtw: '角色焦點 · ★★★★★',
      ja: '注目キャラ · ★★★★★',
      de: 'CHARAKTER · ★★★★★',
      es: 'PERSONAJE · ★★★★★',
      fr: 'PERSONNAGE · ★★★★★',
      id: 'KARAKTER · ★★★★★',
      pt: 'PERSONAGEM · ★★★★★',
      ru: 'ПЕРСОНАЖ · ★★★★★',
      th: 'ตัวละครเด่น · ★★★★★',
    },
    title: {
      zh: '厄什栗 · 属性成长、技能倍率与全套立绘',
      en: 'Ashley · Stats, Skill Multipliers & Full Art',
      ko: '애슐리 · 스탯 성장, 스킬 배율 및 전체 일러스트',
      zhtw: '厄什栗 · 屬性成長、技能倍率與全套立繪',
      ja: 'アシュリー・ステータス成長・スキル倍率・立ち絵',
      de: 'Ashley · Werte, Fähigkeiten & Illustrationen',
      es: 'Ashley · Estadísticas, habilidades y arte',
      fr: 'Ashley · Stats, compétences et illustrations',
      id: 'Ashley · Stat, Multiplier Skill & Ilustrasi',
      pt: 'Ashley · Atributos, habilidades e ilustrações',
      ru: 'Эшли · Параметры, навыки и иллюстрации',
      th: 'Ashley · ค่าสถานะ ตัวคูณสกิล และภาพประกอบ',
    },
    summary: {
      zh: '查看 1–80 级七阶突破数值、全技能等级滑块、本性节点、天赋树与高清大卡面/透明立绘。',
      en: 'Inspect Lv.1–80 attributes across 7 ascension tiers, skill scaling sliders, psyche nodes, talent tree, and high-res art.',
      ko: '1~80레벨 7단계 돌파 수치, 스킬 레벨 슬라이더, 천성 노드, 재능 트리 및 고화질 원화를 확인하세요.',
      zhtw: '檢視 1–80 級七階突破數值、全技能等級滑桿、本性節點、天賦樹與高畫質大卡面/透明立繪。',
      ja: 'Lv.1〜80・7段階突破ステータス、スキル倍率スライダー、心象深度、天賦ツリー、高解像度イラストを収録。',
      de: 'Werte von St. 1–80 über 7 Stufen, Fähigkeits-Skalierung, Psyche-Knoten, Talentbaum und hochauflösende Artworks.',
      es: 'Consulta atributos de Nv.1–80 en 7 ascensions, multiplicadores de habilidades, psique, árbol de talentos y arte HD.',
      fr: 'Consultez les stats Niv.1–80 sur 7 paliers, multiplicateurs de compétences, psyché, arbre de talents et arts HD.',
      id: 'Lihat stat Lv.1–80 lintas 7 tahap ascension, slider level skill, psyche, pohon talent, dan ilustrasi resolusi tinggi.',
      pt: 'Veja atributos Nv.1–80 em 7 graus, escalonamento de habilidades, psique, árvore de talentos e artes em alta resolução.',
      ru: 'Характеристики ур. 1–80, множители навыков, прообраз, древо талантов и иллюстрации в высоком разрешении.',
      th: 'ดูค่าพลัง Lv.1–80 ครบ 7 ขั้น, สไลเดอร์เลเวลสกิล, ธาตุแท้, ผังพรสวรรค์ และภาพประกอบความละเอียดสูง',
    },
    href: characterHref(1501),
    artIcon: '/icons/Team/CharacterHead/icon_character_card_large_1501.png',
  },
  {
    id: 'featured-motive',
    tone: 'silver',
    tag: {
      zh: '动机焦点 · ★★★★★',
      en: 'MOTIVE · ★★★★★',
      ko: '동기 포커스 · ★★★★★',
      zhtw: '動機焦點 · ★★★★★',
      ja: '注目動機 · ★★★★★',
      de: 'MOTIV · ★★★★★',
      es: 'MOTIVO · ★★★★★',
      fr: 'MOBILE · ★★★★★',
      id: 'MOTIVE · ★★★★★',
      pt: 'MOTIVO · ★★★★★',
      ru: 'МОТИВ · ★★★★★',
      th: 'แรงจูงใจเด่น · ★★★★★',
    },
    title: {
      zh: '镜中你我之谜 · 升格成长与共感效果全览',
      en: 'The Doppelganger Mystery · Ascension & Attunement',
      ko: '거울 속 너와 나의 수수께끼 · 승격 성장과 공감 효과',
      zhtw: '鏡中你我之謎 · 升格成長與共感效果全覽',
      ja: '鏡に映る二人の謎・昇格成長と共感効果一覧',
      de: 'Das Rätsel des Doppelgängers · Aufstieg & Einstimmung',
      es: 'El misterio del doble · Ascensión y sintonía',
      fr: 'Le mystère du double · Ascension & résonnement',
      id: 'The Doppelganger Mystery · Ascension & Resonansi',
      pt: 'O Mistério do Sósia · Ascensão e Sintonização',
      ru: 'Тайна двойника · Возвышение и настройка',
      th: 'ปริศนาสองเราในกระจก · การเลื่อนระดับและสั่นพ้อง',
    },
    summary: {
      zh: '完整收录 1–80 级升格边界精确数值、突破材料清单、共感阶数成长与绘图纸原画。',
      en: 'Full Lv.1–80 ascension boundary values, breakthrough material costs, attunement tiers, and blueprint artwork.',
      ko: '1~80레벨 승격 경계 정밀 수치, 돌파 재료, 공감 단계 성장 및 블루프린트 원화를 수록했습니다.',
      zhtw: '完整收錄 1–80 級升格邊界精確數值、突破材料清單、共感階數成長與繪圖紙原畫。',
      ja: 'Lv.1〜80の昇格境界精密値、突破素材、共感段階成長、設計図アートワークを完全収録。',
      de: 'Alle Aufstiegswerte von St. 1–80, Durchbruchsmaterialien, Einstimmungsstufen und Blueprint-Artworks.',
      es: 'Valores exactos de ascensión Nv.1–80, materiales de ruptura, niveles de sintonía y arte técnico.',
      fr: 'Valeurs exactes d’ascension Niv.1–80, matériaux de percée, paliers de résonnement et illustrations.',
      id: 'Nilai batas ascension Lv.1–80 lengkap, biaya material breakthrough, tingkat resonansi, dan artwork blueprint.',
      pt: 'Valores exatos de ascensão Nv.1–80, materiais de avanço, graus de sintonização e arte blueprint.',
      ru: 'Точные значения возвышения ур. 1–80, затраты материалов, ступени настройки и чертежи.',
      th: 'รวมค่าพลังเลื่อนระดับ Lv.1–80 ครบถ้วน วัสดุปลดล็อก ขั้นสั่นพ้อง และภาพอาร์ตเวิร์ก',
    },
    href: motiveHref(12051001),
    artIcon: '/icons/Character/CharacterWeapon_Middle/T_Icon_CharacterWeapon_Middle_12051001.png',
  },
];

/**
 * 机制研究专栏精选目录（归属于攻略模块 `/guides/mechanics/`）。
 * 中文（zh / zhtw）显示《白银之城》数据机制导论，其余语言显示 Silver Palace Combat Mechanics & Data Guide。
 */
function bilingualGuideText(zh: string, en: string): LocalizedText {
  return {
    zh,
    zhtw: zh,
    en,
    ko: en,
    ja: en,
    de: en,
    es: en,
    fr: en,
    id: en,
    pt: en,
    ru: en,
    th: en,
  };
}

export const MECHANICS_ARCHIVE: MechanicsMonograph[] = [
  {
    code: 'PART 01',
    status: 'live',
    href: guidePartHref('mechanics', 'combat-guide', 'part-01'),
    title: bilingualGuideText(
      '基础面板、装备成长与锁面板机制',
      'Base Stats, Equipment Growth and Snapshotting',
    ),
    abstract: bilingualGuideText(
      '角色白值、隐藏小数取整、八源面板聚合、防反馈隔离、锁面板（快照）读取顺序与召唤物归属。',
      'Character base stats, hidden decimal rounding, eight stat sources, feedback prevention, snapshotting priority and summons.',
    ),
  },
  {
    code: 'PART 02',
    status: 'live',
    href: guidePartHref('mechanics', 'combat-guide', 'part-02'),
    title: bilingualGuideText(
      '伤害、治疗与护盾结算体系',
      'Damage, Healing and Shield Calculations',
    ),
    abstract: bilingualGuideText(
      '七类伤害与治疗公式、三步结算与四层增伤、防御曲线与忽防、暴击破势稀释、抗性、护盾分摊与锁 1 血。',
      'Seven damage & healing paths, three stages, four damage layers, DEF scaling, CRIT & Break DMG, RES, shields, sharing and 1-HP floors.',
    ),
  },
  {
    code: 'PART 03',
    status: 'live',
    href: guidePartHref('mechanics', 'combat-guide', 'part-03'),
    title: bilingualGuideText(
      '谐振效应与谐振暴击',
      'Resonance Effects and Resonance CRIT',
    ),
    abstract: bilingualGuideText(
      '元素累积与谐振效率、多人灌槽加权快照、谐振暴击触发与倍数分布及七种谐振吞噬收益。',
      'Elemental buildup & Resonance Efficiency, multi-contributor weighted snapshots, Resonance CRIT distributions and all seven effects.',
    ),
  },
  {
    code: 'PART 04–08',
    status: 'live',
    href: guideSeriesHref('mechanics', 'combat-guide'),
    title: bilingualGuideText(
      '受击破韧、索敌牵引、资源循环、旅馆构建与数据附表',
      'Hit Reactions, Targeting, Energy Cycles, Hilbert’s Hotel & Data Tables',
    ),
    abstract: bilingualGuideText(
      '含九级受击打断与击破增势、软硬锁与聚怪牵引、绝技与反应釜循环、希尔伯特旅馆及全核心数据附表。',
      'Covers hit priority & Break Exploit, Lock-On & grouping, Ultimate & Reactor cycles, Hilbert’s Hotel builds and combat data tables.',
    ),
  },
];

export function spotlightText(text: LocalizedText, lang: Locale): string {
  return text[lang]?.trim() || text.zh.trim();
}
