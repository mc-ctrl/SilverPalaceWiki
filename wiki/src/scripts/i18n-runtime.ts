import type { Locale, Strings } from '../data/i18n';
import { ASSET_MANIFEST, type ListDataKind } from '../generated/asset-manifest';

export const LOCALE_HTML_LANG: Record<Locale, string> = {
  zh: 'zh-CN',
  en: 'en',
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

export const LOCALE_LABELS: Record<Locale, { label: string; short: string }> = {
  zh: { label: '简体中文', short: '中' },
  en: { label: 'English', short: 'EN' },
  ko: { label: '한국어', short: 'KO' },
  zhtw: { label: '繁體中文', short: '繁' },
  ja: { label: '日本語', short: 'JA' },
  de: { label: 'Deutsch', short: 'DE' },
  es: { label: 'Español', short: 'ES' },
  fr: { label: 'Français', short: 'FR' },
  id: { label: 'Bahasa Indonesia', short: 'ID' },
  pt: { label: 'Português', short: 'PT' },
  ru: { label: 'Русский', short: 'RU' },
  th: { label: 'ภาษาไทย', short: 'TH' },
};

type PageI18nPayload = Partial<Record<Exclude<Locale, 'zh'>, Array<string | 0>>> & {
  T?: Partial<Record<Locale, string>>;
};

export interface WikiI18nApi {
  lang: Locale;
  htmlLang: string;
  ui: Partial<Strings>;
  fmt: (tpl: string, vars: Record<string, string | number>) => string;
  setLocale: (lang: Locale, persist?: boolean) => Promise<void>;
  fetchListData: <T = unknown>(kind: ListDataKind, lang?: Locale) => Promise<T>;
  localizeSubtree: (root: ParentNode) => void;
}

declare global {
  interface Window {
    __wikiI18n?: WikiI18nApi;
  }
}

const uiCache = new Map<Locale, Partial<Strings>>();
const listCache = new Map<string, Promise<unknown>>();

const origText = new WeakMap<Element, string>();
const origHtml = new WeakMap<Element, string>();
const origAttrs = new WeakMap<Element, Map<string, string | null>>();
let origDocTitle: string | null = null;
let pagePayload: PageI18nPayload | null | undefined = undefined;
let currentLang: Locale = 'zh';
let currentUi: Partial<Strings> = {};
let hasMutated = false;

export function fmtTemplate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

function isLocale(value: string | null | undefined): value is Locale {
  return Boolean(value && Object.prototype.hasOwnProperty.call(LOCALE_HTML_LANG, value));
}

function getPagePayload(): PageI18nPayload | null {
  if (pagePayload !== undefined) return pagePayload;
  const el = document.getElementById('page-i18n');
  if (!el) {
    pagePayload = null;
    return null;
  }
  try {
    const raw = el.textContent || '';
    pagePayload = raw ? (JSON.parse(raw) as PageI18nPayload) : null;
  } catch {
    pagePayload = null;
  }
  return pagePayload;
}

async function loadUiDict(lang: Locale): Promise<Partial<Strings>> {
  const cached = uiCache.get(lang);
  if (cached) return cached;
  const url = ASSET_MANIFEST.i18n[lang];
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch UI dict: ${url}`);
  const data = (await res.json()) as Partial<Strings>;
  uiCache.set(lang, data);
  return data;
}

export function fetchListData<T = unknown>(kind: ListDataKind, lang?: Locale): Promise<T> {
  const targetLang = lang ?? currentLang;
  const key = `${kind}:${targetLang}`;
  let promise = listCache.get(key);
  if (!promise) {
    const url = ASSET_MANIFEST.data[kind][targetLang];
    promise = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Failed to fetch list data: ${url}`);
      return res.json();
    });
    listCache.set(key, promise);
  }
  return promise as Promise<T>;
}

function saveOrigText(el: Element): string {
  let prev = origText.get(el);
  if (prev === undefined) {
    prev = el.textContent ?? '';
    origText.set(el, prev);
  }
  return prev;
}

function saveOrigHtml(el: Element): string {
  let prev = origHtml.get(el);
  if (prev === undefined) {
    prev = el.innerHTML;
    origHtml.set(el, prev);
  }
  return prev;
}

function saveOrigAttr(el: Element, attr: string): string | null {
  let map = origAttrs.get(el);
  if (!map) {
    map = new Map<string, string | null>();
    origAttrs.set(el, map);
  }
  if (!map.has(attr)) {
    map.set(attr, el.getAttribute(attr));
  }
  return map.get(attr) ?? null;
}

function lookupPageEntry(payload: PageI18nPayload | null, lang: Locale, id: number): string | null {
  if (!payload || lang === 'zh') return null;
  const val = payload[lang]?.[id];
  return typeof val === 'string' && val.length > 0 ? val : null;
}

export function localizeSubtree(root: ParentNode, lang: Locale = currentLang, ui: Partial<Strings> = currentUi): void {
  const payload = getPagePayload();

  // 1. Static UI text nodes ([data-i18n])
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as keyof Strings | undefined;
    if (!key) return;
    const orig = saveOrigText(el);
    if (lang === 'zh' && Object.keys(ui).length === 0) {
      el.textContent = orig;
      return;
    }
    const rawTpl = ui[key];
    if (typeof rawTpl !== 'string') {
      el.textContent = orig;
      return;
    }
    const varsRaw = el.dataset.i18nVars;
    if (varsRaw) {
      try {
        const vars = JSON.parse(varsRaw) as Record<string, string | number>;
        el.textContent = fmtTemplate(rawTpl, vars);
        return;
      } catch {}
    }
    el.textContent = rawTpl;
  });

  // 2. Static UI attribute bindings ([data-i18n-attr="attr:key,attr2:key2"])
  root.querySelectorAll<HTMLElement>('[data-i18n-attr]').forEach((el) => {
    const spec = el.dataset.i18nAttr;
    if (!spec) return;
    for (const pair of spec.split(',')) {
      const idx = pair.indexOf(':');
      if (idx <= 0) continue;
      const attr = pair.slice(0, idx).trim();
      const key = pair.slice(idx + 1).trim() as keyof Strings;
      const orig = saveOrigAttr(el, attr);
      const val = ui[key];
      if (typeof val === 'string') {
        el.setAttribute(attr, val);
      } else if (orig != null) {
        el.setAttribute(attr, orig);
      }
    }
  });

  // 3. Page entity plain text ([data-t="id"])
  root.querySelectorAll<HTMLElement>('[data-t]').forEach((el) => {
    const id = Number(el.dataset.t);
    if (Number.isNaN(id)) return;
    const orig = saveOrigText(el);
    if (lang === 'zh') {
      el.textContent = orig;
    } else {
      el.textContent = lookupPageEntry(payload, lang, id) ?? orig;
    }
  });

  // 4. Page entity pre-compiled rich text ([data-th="id"])
  root.querySelectorAll<HTMLElement>('[data-th]').forEach((el) => {
    const id = Number(el.dataset.th);
    if (Number.isNaN(id)) return;
    const orig = saveOrigHtml(el);
    if (lang === 'zh') {
      el.innerHTML = orig;
    } else {
      el.innerHTML = lookupPageEntry(payload, lang, id) ?? orig;
    }
  });

  // 5. Page entity localized attributes ([data-ta="attr:id,..."])
  root.querySelectorAll<HTMLElement>('[data-ta]').forEach((el) => {
    const spec = el.dataset.ta;
    if (!spec) return;
    for (const pair of spec.split(',')) {
      const idx = pair.indexOf(':');
      if (idx <= 0) continue;
      const attr = pair.slice(0, idx).trim();
      const id = Number(pair.slice(idx + 1).trim());
      if (Number.isNaN(id)) continue;
      const orig = saveOrigAttr(el, attr);
      if (lang === 'zh') {
        if (orig != null) el.setAttribute(attr, orig);
      } else {
        const next = lookupPageEntry(payload, lang, id);
        if (next != null) el.setAttribute(attr, next);
        else if (orig != null) el.setAttribute(attr, orig);
      }
    }
  });
}

function syncLangSwitcherUi(lang: Locale): void {
  const meta = LOCALE_LABELS[lang];
  document.querySelectorAll<HTMLDetailsElement>('details[data-lang-menu]').forEach((menu) => {
    const trigger = menu.querySelector<HTMLElement>('.lang-menu__trigger');
    const labelEl = menu.querySelector<HTMLElement>('.lang-menu__label');
    const shortEl = menu.querySelector<HTMLElement>('.lang-menu__short');
    if (trigger) trigger.setAttribute('aria-label', `Language: ${meta.label}`);
    if (labelEl) labelEl.textContent = meta.label;
    if (shortEl) shortEl.textContent = meta.short;
    menu.querySelectorAll<HTMLElement>('[data-switch-lang]').forEach((btn) => {
      const active = btn.dataset.switchLang === lang;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
  });
}

function syncThemeToggleLabels(ui: Partial<Strings>): void {
  const light = document.documentElement.dataset.theme === 'light';
  document.querySelectorAll<HTMLButtonElement>('.theme-toggle').forEach((btn) => {
    if (ui.themeToggleLight) btn.dataset.lightLabel = ui.themeToggleLight;
    if (ui.themeToggleDark) btn.dataset.darkLabel = ui.themeToggleDark;
    const label = (light ? btn.dataset.darkLabel : btn.dataset.lightLabel) || '';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  });
  if (ui.viewGalleryLabel && ui.viewCompactLabel) {
    const groupLabel = `${ui.viewGalleryLabel} / ${ui.viewCompactLabel}`;
    document.querySelectorAll<HTMLElement>('[data-view-toggle]').forEach((el) => {
      el.setAttribute('aria-label', groupLabel);
    });
  }
}

export async function setLocale(lang: Locale, persist = false): Promise<void> {
  if (!isLocale(lang)) return;

  if (origDocTitle === null) {
    origDocTitle = document.title;
  }

  const root = document.documentElement;
  root.dataset.lang = lang;
  root.lang = LOCALE_HTML_LANG[lang];

  if (persist) {
    try {
      localStorage.setItem('wiki-lang', lang);
    } catch {}
    // Strip stale ?lang= query param after manual switch so refreshes respect the new choice
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }

  let ui: Partial<Strings> = {};
  if (lang !== 'zh' || hasMutated) {
    try {
      ui = await loadUiDict(lang);
    } catch (err) {
      console.warn('[wiki-i18n] UI dict load failed:', err);
    }
  } else {
    // Lazily warm zh UI cache in background for dynamic page scripts (filters/sliders/lightbox)
    loadUiDict('zh')
      .then((dict) => {
        if (currentLang === 'zh') {
          currentUi = dict;
          if (window.__wikiI18n) window.__wikiI18n.ui = dict;
        }
      })
      .catch(() => {});
  }

  currentLang = lang;
  currentUi = ui;

  if (lang !== 'zh' || hasMutated) {
    hasMutated = true;
    localizeSubtree(document, lang, ui);
    const payload = getPagePayload();
    if (lang === 'zh') {
      if (origDocTitle !== null) document.title = origDocTitle;
    } else if (payload?.T?.[lang]) {
      const rawTitle = payload.T[lang]!;
      const site = ui.siteTitle;
      document.title =
        site && rawTitle !== site && !rawTitle.endsWith(` · ${site}`)
          ? `${rawTitle} · ${site}`
          : rawTitle;
    }
    syncThemeToggleLabels(ui);
  }

  syncLangSwitcherUi(lang);
  delete root.dataset.i18nPending;

  if (window.__wikiI18n) {
    window.__wikiI18n.lang = lang;
    window.__wikiI18n.htmlLang = LOCALE_HTML_LANG[lang];
    window.__wikiI18n.ui = ui;
  }

  window.dispatchEvent(
    new CustomEvent('wiki:langchange', {
      detail: { lang, htmlLang: LOCALE_HTML_LANG[lang], ui },
    }),
  );
}

export function getCurrentLang(): Locale {
  return currentLang;
}

export function getCurrentUi(): Partial<Strings> {
  return currentUi;
}

export function initI18n(): void {
  const initial = document.documentElement.dataset.lang;
  const detected: Locale = isLocale(initial) ? initial : 'zh';
  currentLang = detected;

  window.__wikiI18n = {
    lang: detected,
    htmlLang: LOCALE_HTML_LANG[detected],
    ui: currentUi,
    fmt: fmtTemplate,
    setLocale,
    fetchListData,
    localizeSubtree: (root: ParentNode) => localizeSubtree(root, currentLang, currentUi),
  };

  // Bind language switcher buttons
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const btn = target?.closest<HTMLElement>('[data-switch-lang]');
    if (!btn) return;
    const next = btn.dataset.switchLang;
    if (!isLocale(next)) return;
    e.preventDefault();
    const menu = btn.closest<HTMLDetailsElement>('details[data-lang-menu]');
    if (menu) menu.removeAttribute('open');
    if (next !== currentLang) {
      setLocale(next, true);
    }
  });

  // Initial hydration (zero-cost no-op for zh; fetches UI dict + applies diff for non-zh)
  void setLocale(detected, false);
}
