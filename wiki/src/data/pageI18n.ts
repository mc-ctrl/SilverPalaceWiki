import type { Locale } from './i18n';
import type { LocalizedText } from './shared';
import { textOf, rawTextOf } from './shared';
import { renderRichText, type RichTextOptions } from './richText';

export type OtherLocale = Exclude<Locale, 'zh'>;

export const OTHER_LOCALES: readonly OtherLocale[] = [
  'en',
  'ko',
  'zhtw',
  'ja',
  'de',
  'es',
  'fr',
  'id',
  'pt',
  'ru',
  'th',
];

export interface TextBinding {
  text: string;
  attrs: Record<string, string>;
}

export interface HtmlBinding {
  html: string;
  attrs: Record<string, string>;
}

/**
 * 构建期单页多语言差量收集器（12 语版）：
 * - 简体中文（zh）直接 SSR 输出到 HTML；
 * - 其余 11 语按内容去重编号，仅当至少 1 种语言与中文不同时入包；
 * - 最终序列化为紧凑列式 JSON 写入 `<script id="page-i18n" type="application/json">` 供客户端按需替换。
 */
export class PageI18nCollector {
  private readonly cols: Record<OtherLocale, Array<string | 0>> = {
    en: [],
    ko: [],
    zhtw: [],
    ja: [],
    de: [],
    es: [],
    fr: [],
    id: [],
    pt: [],
    ru: [],
    th: [],
  };
  private readonly dedup = new Map<string, number>();
  private count = 0;
  private titles: Partial<Record<OtherLocale, string>> | null = null;
  private frozen = false;

  private register(zh: string, others: Record<OtherLocale, string>): number | undefined {
    if (this.frozen) {
      throw new Error('PageI18nCollector: cannot register translation keys after serialize()');
    }
    const diffs: Array<string | 0> = [];
    let anyDiff = false;
    for (const lang of OTHER_LOCALES) {
      const val = others[lang];
      if (val && val !== zh) {
        diffs.push(val);
        anyDiff = true;
      } else {
        diffs.push(0);
      }
    }
    if (!anyDiff) return undefined;

    const sig = diffs.join('\x1f');
    const existing = this.dedup.get(sig);
    if (existing !== undefined) return existing;

    const id = this.count++;
    this.dedup.set(sig, id);
    OTHER_LOCALES.forEach((lang, i) => {
      this.cols[lang].push(diffs[i]);
    });
    return id;
  }

  private collect(fn: (lang: OtherLocale) => string): Record<OtherLocale, string> {
    const out = {} as Record<OtherLocale, string>;
    for (const lang of OTHER_LOCALES) {
      out[lang] = fn(lang);
    }
    return out;
  }

  /** 注册 LocalizedText 纯文本词条，返回可选 key。 */
  key(
    text: Partial<LocalizedText> | null | undefined,
    fallback = '',
  ): number | undefined {
    const zh = textOf(text, 'zh') || fallback;
    return this.register(
      zh,
      this.collect((l) => textOf(text, l) || fallback),
    );
  }

  /** 注册由函数按语言生成的纯文本，返回可选 key。 */
  keyFn(getter: (lang: Locale) => string): number | undefined {
    const zh = getter('zh');
    return this.register(zh, this.collect((l) => getter(l)));
  }

  /** 注册构建期预编译富文本（安全 HTML 片段），返回可选 key。 */
  keyHtml(
    text: Partial<LocalizedText> | null | undefined,
    opts?: RichTextOptions,
  ): number | undefined {
    const read = opts?.gender ? rawTextOf : textOf;
    const zh = renderRichText(read(text, 'zh'), opts);
    return this.register(
      zh,
      this.collect((l) => renderRichText(read(text, l), opts)),
    );
  }

  /** 注册由函数按语言生成的富文本 HTML 片段，返回可选 key。 */
  keyHtmlFn(
    getter: (lang: Locale) => string,
    opts?: RichTextOptions,
  ): number | undefined {
    const zh = renderRichText(getter('zh'), opts);
    return this.register(
      zh,
      this.collect((l) => renderRichText(getter(l), opts)),
    );
  }

  /** 便捷方法：返回 { text: zh, attrs: { 'data-t'?: id } } */
  t(
    text: Partial<LocalizedText> | null | undefined,
    fallback = '',
  ): TextBinding {
    const zh = textOf(text, 'zh') || fallback;
    const id = this.key(text, fallback);
    return { text: zh, attrs: id !== undefined ? { 'data-t': String(id) } : {} };
  }

  /** 便捷方法：按语言函数生成纯文本绑定 { text: zh, attrs } */
  tf(getter: (lang: Locale) => string): TextBinding {
    const zh = getter('zh');
    const id = this.keyFn(getter);
    return { text: zh, attrs: id !== undefined ? { 'data-t': String(id) } : {} };
  }

  /** 便捷方法：返回已编译富文本绑定 { html: zhHtml, attrs: { 'data-th'?: id } } */
  th(
    text: Partial<LocalizedText> | null | undefined,
    opts?: RichTextOptions,
  ): HtmlBinding {
    const read = opts?.gender ? rawTextOf : textOf;
    const zh = renderRichText(read(text, 'zh'), opts);
    const id = this.keyHtml(text, opts);
    return { html: zh, attrs: id !== undefined ? { 'data-th': String(id) } : {} };
  }

  /** 便捷方法：按语言函数生成已编译富文本绑定 */
  thf(
    getter: (lang: Locale) => string,
    opts?: RichTextOptions,
  ): HtmlBinding {
    const zh = renderRichText(getter('zh'), opts);
    const id = this.keyHtmlFn(getter, opts);
    return { html: zh, attrs: id !== undefined ? { 'data-th': String(id) } : {} };
  }

  /** 便捷方法：按语言函数注册调用方已自行编译的安全 HTML（如 renderDialogueRichText 含 .dlg-gv 双视角片段） */
  rawHtmlFn(getter: (lang: Locale) => string): HtmlBinding {
    const zh = getter('zh');
    const id = this.register(zh, this.collect((l) => getter(l)));
    return { html: zh, attrs: id !== undefined ? { 'data-th': String(id) } : {} };
  }

  /**
   * 批量绑定需随语言更新的 HTML 属性（如 title、aria-label、data-name、data-lightbox-caption）。
   */
  bindAttrs(
    map: Record<string, ((lang: Locale) => string) | Partial<LocalizedText> | null | undefined>,
  ): Record<string, string> {
    const out: Record<string, string> = {};
    const bindings: string[] = [];
    for (const [attr, value] of Object.entries(map)) {
      if (typeof value === 'function') {
        const zh = value('zh');
        out[attr] = zh;
        const id = this.keyFn(value);
        if (id !== undefined) bindings.push(`${attr}:${id}`);
      } else {
        const zh = textOf(value, 'zh');
        out[attr] = zh;
        const id = this.key(value);
        if (id !== undefined) bindings.push(`${attr}:${id}`);
      }
    }
    if (bindings.length > 0) {
      out['data-ta'] = bindings.join(',');
    }
    return out;
  }

  /** 记录当前页 `<title>` 的多语言文本。 */
  setTitle(getter: (lang: Locale) => string): string {
    if (this.frozen) {
      throw new Error('PageI18nCollector: cannot setTitle() after serialize()');
    }
    const zh = getter('zh');
    const map: Partial<Record<OtherLocale, string>> = {};
    let hasDiff = false;
    for (const lang of OTHER_LOCALES) {
      const val = getter(lang);
      if (val && val !== zh) {
        map[lang] = val;
        hasDiff = true;
      }
    }
    this.titles = hasDiff ? map : null;
    return zh;
  }

  /** 序列化为紧凑 JSON（若无任何差量则返回 null，不输出 `<script id="page-i18n">`）。序列化后禁止继续注册新键。 */
  serialize(): string | null {
    this.frozen = true;
    if (this.count === 0 && !this.titles) return null;
    const payload: Record<string, unknown> = {};
    for (const lang of OTHER_LOCALES) {
      const arr = this.cols[lang];
      let end = arr.length;
      while (end > 0 && arr[end - 1] === 0) end -= 1;
      if (end > 0) {
        payload[lang] = end === arr.length ? arr : arr.slice(0, end);
      }
    }
    if (this.titles) {
      payload.T = this.titles;
    }
    if (Object.keys(payload).length === 0) return null;
    return JSON.stringify(payload).replace(/</g, '\\u003c');
  }
}
