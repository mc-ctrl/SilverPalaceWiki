import type { Locale } from './i18n';
import type { LocalizedText } from './shared';
import { characterHref, moduleHref, motiveHref } from './paths';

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
 * 机制研究 / 数值攻略专栏预留目录（Phase 2 接入正式文档）。
 */
export const MECHANICS_ARCHIVE: MechanicsMonograph[] = [
  {
    code: 'DOC 01',
    status: 'archiving',
    title: {
      zh: '伤害乘区与战斗结算公式',
      en: 'Damage Multipliers & Combat Formula',
      ko: '대미지 승산 구간 및 전투 공식',
      zhtw: '傷害乘區與戰鬥結算公式',
      ja: 'ダメージ乗算枠と戦闘計算式',
      de: 'Schadensmultiplikatoren & Kampfformel',
      es: 'Multiplicadores de daño y fórmula de combate',
      fr: 'Multiplicateurs de dégâts et formule de combat',
      id: 'Multiplier Damage & Rumus Pertarungan',
      pt: 'Multiplicadores de Dano e Fórmula de Combate',
      ru: 'Множители урона и формула боя',
      th: 'ตัวคูณดาเมจและสูตรคำนวณการต่อสู้',
    },
    abstract: {
      zh: '倍率、增伤、暴击、防御衰减、元素抗性与削韧机制全乘区解析。',
      en: 'Breakdown of skill multipliers, DMG bonus, crit, defense attenuation, resistance, and toughness break.',
      ko: '배율, 피해 증가, 치명타, 방어 감쇠, 속성 저항 및 강인도 파괴 공식 분석.',
      zhtw: '倍率、增傷、暴擊、防禦衰減、元素抗性與削韌機制全乘區解析。',
      ja: '倍率・ダメージ増加・会心・防御減衰・属性耐性・靭性削りの全計算構造を解説。',
      de: 'Analyse von Fähigkeitsmultiplikatoren, Schadensboni, Krit, Verteidigung, Resistenzen und Zähigkeitsbruch.',
      es: 'Desglose de multiplicadores, bonos de daño, crítico, defensa, resistencias y ruptura de tenacidad.',
      fr: 'Analyse des multiplicateurs, bonus de dégâts, critique, défense, résistances et rupture de ténacité.',
      id: 'Rincian multiplier skill, bonus DMG, crit, mitigasi pertahanan, resistansi, dan pemecahan tenacity.',
      pt: 'Análise de multiplicadores, bônus de dano, crítico, defesa, resistências e quebra de tenacidade.',
      ru: 'Разбор множителей, бонусов урона, крита, защиты, сопротивлений и пробития стойкости.',
      th: 'วิเคราะห์ตัวคูณสกิล โบนัสดาเมจ คริติคอล การหักลบพลังป้องกัน ค่าต้านทาน และการทำลายความทนทาน',
    },
  },
  {
    code: 'DOC 02',
    status: 'archiving',
    title: {
      zh: '角色属性三层 Modifier 聚合架构',
      en: 'Three-Tier Character Attribute Modifiers',
      ko: '캐릭터 스탯 3계층 Modifier 집계 구조',
      zhtw: '角色屬性三層 Modifier 聚合架構',
      ja: 'キャラステータス三層モディファイア構造',
      de: 'Dreistufige Charakter-Attributmodifikatoren',
      es: 'Modificadores de atributos en tres niveles',
      fr: 'Modificateurs d’attributs à trois niveaux',
      id: 'Arsitektur Modifier Atribut 3 Tingkat',
      pt: 'Modificadores de Atributos em Três Camadas',
      ru: 'Трёхуровневая система модификаторов параметров',
      th: 'โครงสร้างตัวปรับแต่งค่าสถานะตัวละคร 3 ระดับ',
    },
    abstract: {
      zh: '基础成长、突破模板、行装与动机面板叠加至战斗注入的完整口径。',
      en: 'How base growth, ascension templates, implements, and motives aggregate into final battle stats.',
      ko: '기초 성장, 돌파 템플릿, 장비 및 동기가 최종 전투 스탯으로 합산되는 방식.',
      zhtw: '基礎成長、突破模板、行裝與動機面板疊加至戰鬥注入的完整口徑。',
      ja: '基礎成長・突破・装備・動機が最終戦闘ステータスへ合算される仕組み。',
      de: 'Wie Basiswachstum, Aufstieg, Utensilien und Motive zu den endgültigen Kampfwerten aggregiert werden.',
      es: 'Cómo se agregan crecimiento base, ascensión, implementos y motivos en las estadísticas finales.',
      fr: 'Comment croissance de base, ascension, outils et mobiles s’agrègent en statistiques de combat.',
      id: 'Cara pertumbuhan dasar, ascension, implement, dan motive digabungkan menjadi stat pertarungan akhir.',
      pt: 'Como crescimento base, ascensão, implementos e motivos se somam nos atributos finais de combate.',
      ru: 'Как базовый рост, возвышение, инсигнии и мотивы складываются в итоговые боевые параметры.',
      th: 'วิธีรวมค่าพื้นฐาน การเลื่อนขั้น เครื่องมือ และแรงจูงใจเข้าสู่ค่าพลังการต่อสู้จริง',
    },
  },
  {
    code: 'DOC 03',
    status: 'archiving',
    title: {
      zh: '元素异常与谐振伤害机制',
      en: 'Elemental Anomaly & Resonance Damage',
      ko: '속성 이상 및 공명 대미지 메커니즘',
      zhtw: '元素異常與諧振傷害機制',
      ja: '属性異常と共鳴ダメージ仕様',
      de: 'Elementaranomalien & Resonanzschaden',
      es: 'Anomalías elementales y daño de resonancia',
      fr: 'Anomalies élémentaires et dégâts de résonance',
      id: 'Anomali Elemen & Mekanisme Damage Resonansi',
      pt: 'Anomalias Elementais e Dano de Ressonância',
      ru: 'Стихийные аномалии и резонансный урон',
      th: 'กลไกสถานะผิดปกติธาตุและดาเมจสั่นพ้อง',
    },
    abstract: {
      zh: '七元素异常触发、反应釜能量管理与谐振预览伤害计算模型。',
      en: 'Triggering the seven elemental anomalies, reactor energy flow, and resonance damage scaling.',
      ko: '7대 속성 이상 발동, 반응로 에너지 관리 및 공명 피해 산출 모델.',
      zhtw: '七元素異常觸發、反應釜能量管理與諧振預覽傷害計算模型。',
      ja: '7属性の異常発動、反応炉エネルギー管理、共鳴ダメージ算出モデル。',
      de: 'Auslösen der sieben Elementaranomalien, Reaktor-Energieverwaltung und Resonanz-Skalierung.',
      es: 'Activación de las siete anomalías elementales, gestión del reactor y cálculo de resonancia.',
      fr: 'Déclenchement des sept anomalies élémentaires, gestion du réacteur et calcul de résonance.',
      id: 'Pemicu tujuh anomali elemen, pengelolaan energi reaktor, dan perhitungan damage resonansi.',
      pt: 'Ativação das sete anomalias elementais, energia do reator e escala de dano de ressonância.',
      ru: 'Срабатывание семи стихийных аномалий, энергия реактора и модель расчёта резонансного урона.',
      th: 'การกระตุ้นสถานะผิดปกติ 7 ธาตุ การจัดการพลังงาน และโมเดลคำนวณดาเมจสั่นพ้อง',
    },
  },
  {
    code: 'DOC 04',
    status: 'archiving',
    title: {
      zh: '动机升格、行装精炼与附魔保底规则',
      en: 'Motive Ascension, Refinement & Enchantment Rules',
      ko: '동기 승격, 장비 제련 및 인챈트 규칙',
      zhtw: '動機升格、行裝精煉與附魔保底規則',
      ja: '動機昇格・装備精錬・エンチャント仕様',
      de: 'Motiv-Aufstieg, Verfeinerung & Verzauberungsregeln',
      es: 'Ascensión de motivos, refinamiento y encantamientos',
      fr: 'Ascension des mobiles, raffinement et enchantements',
      id: 'Ascension Motive, Refinement & Aturan Enchantment',
      pt: 'Ascensão de Motivos, Refino e Regras de Encantamento',
      ru: 'Возвышение мотивов, закалка и правила зачарования',
      th: 'การเลื่อนระดับแรงจูงใจ การขัดเกลา และกฎการเสริมพลัง',
    },
    abstract: {
      zh: '万分比缩放表、行装 0–5 级精炼倍率与启示附魔词条池权重全解析。',
      en: 'Permyriad scaling tables, Lv.0–5 implement refinement curves, and epiphany enchantment pool weights.',
      ko: '만분율 스케일링 표, 장비 0~5단계 제련 배율 및 깨달음 인챈트 풀 가중치 분석.',
      zhtw: '萬分比縮放表、行裝 0–5 級精煉倍率與啟示附魔詞條池權重全解析。',
      ja: '万分率補正テーブル、装備Lv.0〜5精錬倍率、啓示エンチャントプールの確率構造。',
      de: 'Zehntausendstel-Skalierung, St. 0–5 Verfeinerungskurven und Verzauberungspool-Gewichtungen.',
      es: 'Tablas de escala en diezmilésimas, curvas de refinamiento Nv.0–5 y probabilidades de encantamiento.',
      fr: 'Tables d’échelle, courbes de raffinement Niv.0–5 et poids des pools d’enchantement.',
      id: 'Tabel skala permyriad, kurva refinement Lv.0–5, dan bobot peluang pool enchantment.',
      pt: 'Tabelas de escala, curvas de refino Nv.0–5 e probabilidades dos pools de encantamento.',
      ru: 'Таблицы масштабирования, кривые закалки ур. 0–5 и веса пулов зачарований озарений.',
      th: 'ตารางสเกลหมื่นส่วน อัตราขัดเกลา Lv.0–5 และค่าน้ำหนักพูลเสริมพลังบันทึกคดี',
    },
  },
];

export function spotlightText(text: LocalizedText, lang: Locale): string {
  return text[lang]?.trim() || text.zh.trim();
}
