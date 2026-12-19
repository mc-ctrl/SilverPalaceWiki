import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

interface BookListSummaryItem {
  id: number;
  fmt: string;
  title: string;
  author: string;
  snippet: string;
}

const booksCache = new Map<Locale, Promise<BookListSummaryItem[]>>();

function currentLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function fetchBooksList(lang: Locale): Promise<BookListSummaryItem[]> {
  let req = booksCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.memoryVaultBooks[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch memoryVaultBooks (${res.status}): ${url}`);
        return res.json() as Promise<BookListSummaryItem[]>;
      })
      .catch((err) => {
        if (booksCache.get(lang) === req) booksCache.delete(lang);
        throw err;
      });
    booksCache.set(lang, req);
  }
  return req;
}

export function initMemoryVaultBooksList(): void {
  const searchInput = document.getElementById('mv-books-q') as HTMLInputElement | null;
  const countEl = document.getElementById('mv-books-count');
  const emptyEl = document.getElementById('mv-books-empty');
  const fmtBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mv-format]'));
  const cards = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-book-id]'));

  let activeFormat = '';
  let activeLang: Locale = 'zh';
  let seq = 0;

  const applyFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    let shown = 0;
    for (const card of cards) {
      const okFmt = !activeFormat || card.dataset.format === activeFormat;
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okFmt && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (countEl) countEl.textContent = `${shown} / ${cards.length}`;
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang) return;
    const mySeq = ++seq;
    try {
      const list = await fetchBooksList(lang);
      if (mySeq !== seq) return;
      const byId = new Map(list.map((b) => [String(b.id), b]));
      for (const card of cards) {
        const entry = byId.get(card.dataset.bookId || '');
        if (!entry) continue;
        const titleEl = card.querySelector<HTMLElement>('[data-book-title]');
        const fmtEl = card.querySelector<HTMLElement>('[data-book-fmt]');
        const authorEl = card.querySelector<HTMLElement>('[data-book-author]');
        const snippetEl = card.querySelector<HTMLElement>('[data-book-snippet]');
        if (titleEl) titleEl.textContent = entry.title;
        if (fmtEl) fmtEl.textContent = entry.fmt;
        if (authorEl) {
          authorEl.textContent = entry.author;
          authorEl.hidden = !entry.author;
        }
        if (snippetEl) snippetEl.textContent = entry.snippet;
        card.dataset.search = `${entry.id} ${entry.title} ${entry.author} ${entry.snippet}`.toLowerCase();
      }
      activeLang = lang;
      applyFilter();
    } catch (err) {
      console.error('[memory-vault-books] Failed to load locale:', lang, err);
    }
  };

  fmtBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFormat = btn.dataset.mvFormat || '';
      fmtBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      applyFilter();
    });
  });

  searchInput?.addEventListener('input', applyFilter);

  const initLang = currentLang();
  if (initLang !== 'zh') {
    void applyLocale(initLang);
  }
  window.addEventListener('wiki:langchange', () => {
    void applyLocale(currentLang());
  });
}
