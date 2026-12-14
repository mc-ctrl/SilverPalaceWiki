import type { Locale } from './i18n';
import type { LocalizedText } from './shared';
import {
  renderGuideMarkdown,
  type GuideEdition,
  type RenderedGuideEdition,
} from './guideMarkdown';
import combatGuideManifest from './guide-docs/combat-guide/manifest.json';

export type { GuideEdition, GuideTocEntry, RenderedGuideEdition } from './guideMarkdown';

export interface BilingualText {
  zh: string;
  en: string;
}

export interface GuideSectionMeta {
  id: string;
  code: string;
  title: BilingualText;
}

export interface GuidePartMeta {
  slug: string;
  partNumber: number;
  code: string;
  title: BilingualText;
  lead: BilingualText;
  sections: GuideSectionMeta[];
  figureCount: number;
  readingMinutes: { zh: number; en: number };
}

export interface GuideSeriesMeta {
  slug: string;
  column: string;
  guideVersion: string;
  gameVersion: string;
  updatedAt: string;
  title: BilingualText;
  authors: BilingualText;
  versionNote: BilingualText;
  introLead: BilingualText;
  totalFigures: number;
  parts: GuidePartMeta[];
}

export interface GuideColumnMeta {
  slug: string;
  folio: string;
  icon: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  seriesSlugs: string[];
}

/**
 * 攻略正文语言映射口径：
 * - 简体中文（zh）与繁体中文（zhtw）展示中文版《白银之城》数据机制导论；
 * - 其余 10 种语言展示英文版 Silver Palace Combat Mechanics & Data Guide。
 */
export function guideEditionOf(lang: Locale): GuideEdition {
  return lang === 'zh' || lang === 'zhtw' ? 'zh' : 'en';
}

export function guideText(text: BilingualText, lang: Locale): string {
  return text[guideEditionOf(lang)];
}

export const GUIDE_SERIES: GuideSeriesMeta[] = [combatGuideManifest as GuideSeriesMeta];

export const COMBAT_GUIDE_SERIES: GuideSeriesMeta = GUIDE_SERIES[0];

/**
 * 攻略模块专栏目录（预留扩展位，后续可直接追加配装推荐、配队指南、活动攻略等专栏）。
 */
export const GUIDE_COLUMNS: GuideColumnMeta[] = [
  {
    slug: 'mechanics',
    folio: 'COLUMN 01',
    icon: '/icons/Title/icon_title_IntelligenceCenter.png',
    title: {
      zh: '机制研究专栏',
      en: 'Mechanics Research',
      ko: '메커니즘 연구 칼럼',
      zhtw: '機制研究專欄',
      ja: '戦闘仕様・検証コラム',
      de: 'Mechanik-Studien',
      es: 'Estudios de mecánicas',
      fr: 'Études de mécaniques',
      id: 'Riset Mekanik',
      pt: 'Estudos de Mecânicas',
      ru: 'Разбор механик',
      th: 'บทความกลไกเกม',
    },
    subtitle: {
      zh: '硬核战斗公式、属性快照、元素谐振、破韧动作、索敌牵引与核心数据附表',
      en: 'Combat formulas, stat snapshots, elemental Resonance, hit priority, targeting, resources, and core tables',
      ko: '전투 공식, 스탯 스냅샷, 속성 공명, 강인도·경직, 타겟팅, 자원 순환 및 핵심 데이터 표',
      zhtw: '硬核戰鬥公式、屬性快照、元素諧振、破韌動作、索敵牽引與核心數據附表',
      ja: 'ダメージ計算式・スナップショット・元素共鳴・靭性・ターゲティング・リソース管理と基礎データ表',
      de: 'Kampfformeln, Stat-Snapshots, Elementarresonanz, Trefferpriorität, Zielerfassung, Ressourcen & Tabellen',
      es: 'Fórmulas de combate, instantáneas de atributos, resonancia elemental, aturdimiento, enfoque y tablas',
      fr: 'Formules de combat, instantanés de stats, résonance élémentaire, posture, ciblage, ressources et tables',
      id: 'Rumus pertarungan, snapshot stat, Resonansi elemen, prioritas hit, targeting, sumber daya & tabel data',
      pt: 'Fórmulas de combate, snapshots de atributos, Ressonância elemental, postura, mira, recursos e tabelas',
      ru: 'Формулы боя, снимки статов, стихийный резонанс, стойкость, наведение, ресурсы и сводные таблицы',
      th: 'สูตรคำนวณดาเมจ สแนปช็อตค่าสถานะ สั่นพ้องธาตุ ทำลายสมดุล การล็อกเป้า ทรัพยากร และตารางข้อมูลหลัก',
    },
    description: {
      zh: '面向配装复算与排轴验证的系统化战斗机制专著。中文读者呈现《白银之城》数据机制导论，其余语言呈现对应英文版专著。',
      en: 'Systematic combat mechanics monographs for build verification and rotation math. Chinese locales display the Chinese edition; all other locales display the English edition.',
      ko: '세팅 검증과 로테이션 계산을 위한 체계적 전투 메커니즘 총서. 중국어는 중문판, 그 외 언어는 영문판 원문을 제공합니다.',
      zhtw: '面向配裝複算與排軸驗證的系統化戰鬥機制專著。中文讀者呈現《白銀之城》數據機制導論，其餘語言呈現對應英文版專著。',
      ja: 'ビルド検証やローテーション計算のための体系的な戦闘仕様モノグラフ。中国語では中文版、その他の言語では英語版を表示します。',
      de: 'Systematische Kampfmechanik-Monografien für Build-Checks und Rotationen. Chinesisch zeigt die chinesische, alle anderen Sprachen die englische Ausgabe.',
      es: 'Monografías sistemáticas de mecánicas de combate para verificar builds y rotaciones. En chino se muestra la edición china y en el resto de idiomas la inglesa.',
      fr: 'Monographies systématiques des mécaniques de combat pour vérifier builds et rotations. Les langues chinoises affichent l’édition chinoise, les autres l’édition anglaise.',
      id: 'Monografi mekanik pertarungan sistematis untuk verifikasi build dan rotasi. Bahasa Mandarin menampilkan edisi Mandarin; bahasa lain menampilkan edisi Inggris.',
      pt: 'Monografias sistemáticas de mecânicas de combate para builds e rotações. Idiomas chineses exibem a edição em chinês; os demais exibem a edição em inglês.',
      ru: 'Систематические монографии по боевым механикам для расчёта билдов и ротаций. Для китайского языка отображается китайская версия, для остальных — английская.',
      th: 'บทความเจาะลึกกลไกการต่อสู้สำหรับตรวจสอบบิลด์และโรเทชัน ภาษาจีนแสดงฉบับภาษาจีน ส่วนภาษาอื่นแสดงฉบับภาษาอังกฤษ',
    },
    seriesSlugs: ['combat-guide'],
  },
];

export const TOTAL_GUIDE_ARTICLES: number = GUIDE_SERIES.reduce(
  (sum, s) => sum + s.parts.length,
  0,
);

export function getGuideColumn(slug: string): GuideColumnMeta | undefined {
  return GUIDE_COLUMNS.find((c) => c.slug === slug);
}

export function getGuideSeries(slug: string): GuideSeriesMeta | undefined {
  return GUIDE_SERIES.find((s) => s.slug === slug);
}

export function getSeriesInColumn(columnSlug: string): GuideSeriesMeta[] {
  return GUIDE_SERIES.filter((s) => s.column === columnSlug);
}

export function getGuidePart(seriesSlug: string, partSlug: string): GuidePartMeta | undefined {
  const series = getGuideSeries(seriesSlug);
  return series?.parts.find((p) => p.slug === partSlug);
}

const rawGuideDocs = import.meta.glob<string>('./guide-docs/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const renderCache = new Map<string, Promise<Record<GuideEdition, RenderedGuideEdition>>>();

export function loadRenderedGuideDoc(
  seriesSlug: string,
  docName: string,
): Promise<Record<GuideEdition, RenderedGuideEdition>> {
  const cacheKey = `${seriesSlug}/${docName}`;
  let promise = renderCache.get(cacheKey);
  if (!promise) {
    promise = (async () => {
      const zhKey = `./guide-docs/${seriesSlug}/zh/${docName}.md`;
      const enKey = `./guide-docs/${seriesSlug}/en/${docName}.md`;
      const zhRaw = rawGuideDocs[zhKey];
      const enRaw = rawGuideDocs[enKey];
      if (!zhRaw || !enRaw) {
        throw new Error(`Missing guide markdown doc: ${zhKey} or ${enKey}`);
      }
      const [zh, en] = await Promise.all([
        renderGuideMarkdown(zhRaw, 'zh'),
        renderGuideMarkdown(enRaw, 'en'),
      ]);
      return { zh, en };
    })();
    renderCache.set(cacheKey, promise);
  }
  return promise;
}
