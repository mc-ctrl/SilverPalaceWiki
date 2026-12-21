import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST } from '../generated/asset-manifest';

type Gender = 'f' | 'm';
const GENDER_STORAGE_KEY = 'wiki-protagonist-gender';

interface SparrowMailSummaryItem {
  id: number;
  title: string;
  cat: string;
  sender: string;
  snippet: string;
  rel: string;
}

const mailCache = new Map<Locale, Promise<SparrowMailSummaryItem[]>>();

function currentLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function readStoredGender(): Gender {
  try {
    const val = localStorage.getItem(GENDER_STORAGE_KEY);
    if (val === 'm' || val === 'f') return val;
  } catch {
    // ignore storage errors
  }
  return 'f';
}

function saveStoredGender(gender: Gender): void {
  try {
    localStorage.setItem(GENDER_STORAGE_KEY, gender);
  } catch {
    // ignore storage errors
  }
}

function fetchMailList(lang: Locale): Promise<SparrowMailSummaryItem[]> {
  let req = mailCache.get(lang);
  if (!req) {
    const url = ASSET_MANIFEST.data.sparrowMail[lang];
    req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch sparrowMail (${res.status}): ${url}`);
        return res.json() as Promise<SparrowMailSummaryItem[]>;
      })
      .catch((err) => {
        if (mailCache.get(lang) === req) mailCache.delete(lang);
        throw err;
      });
    mailCache.set(lang, req);
  }
  return req;
}

export function initSparrowMailList(): void {
  const searchInput = document.getElementById('sm-search') as HTMLInputElement | null;
  const countEl = document.getElementById('sm-count');
  const emptyEl = document.getElementById('sm-empty');
  const catBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sm-cat]'));
  const srcBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-sm-origin]'));
  const repliesToggle = document.getElementById('sm-filter-replies') as HTMLButtonElement | null;
  const waxToggle = document.getElementById('sm-filter-wax') as HTMLButtonElement | null;
  const cards = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-sm-id]'));

  let activeCat = '';
  let activeSrc = '';
  let onlyReplies = false;
  let onlyWax = false;
  let activeLang: Locale = 'zh';
  let pendingLang: Locale = 'zh';
  let seq = 0;

  const applyFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase();
    let shown = 0;
    for (const card of cards) {
      const okCat = !activeCat || card.dataset.cat === activeCat;
      const okSrc = !activeSrc || card.dataset.origin === activeSrc;
      const okRep = !onlyReplies || card.dataset.hasReplies === '1';
      const okWax = !onlyWax || card.dataset.wax === '1';
      const okQ = !q || (card.dataset.search || '').includes(q);
      const visible = okCat && okSrc && okRep && okWax && okQ;
      card.hidden = !visible;
      if (visible) shown += 1;
    }
    if (countEl) countEl.textContent = `${shown} / ${cards.length}`;
    if (emptyEl) emptyEl.hidden = shown > 0;
  };

  const applyLocale = async (lang: Locale) => {
    if (lang === activeLang && lang === pendingLang) return;
    pendingLang = lang;
    const mySeq = ++seq;
    try {
      const list = await fetchMailList(lang);
      if (mySeq !== seq) return;
      const byId = new Map(list.map((entry) => [String(entry.id), entry]));
      for (const card of cards) {
        const entry = byId.get(card.dataset.smId || '');
        if (!entry) continue;
        const titleEl = card.querySelector<HTMLElement>('[data-sm-title]');
        const catEl = card.querySelector<HTMLElement>('[data-sm-cat-label]');
        const senderEl = card.querySelector<HTMLElement>('[data-sm-sender]');
        const snippetEl = card.querySelector<HTMLElement>('[data-sm-snippet]');
        const relEl = card.querySelector<HTMLElement>('[data-sm-rel]');
        if (titleEl) titleEl.textContent = entry.title;
        if (catEl) catEl.textContent = entry.cat;
        if (senderEl) {
          senderEl.textContent = entry.sender;
          senderEl.hidden = !entry.sender;
        }
        if (snippetEl) snippetEl.textContent = entry.snippet;
        if (relEl && entry.rel) relEl.textContent = entry.rel;
        card.dataset.search = `${entry.id} ${entry.title} ${entry.sender} ${entry.rel} ${entry.snippet}`.toLowerCase();
      }
      activeLang = lang;
      applyFilter();
    } catch (err) {
      console.error('[sparrow-mail] Failed to load locale:', lang, err);
    }
  };

  catBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.smCat || '';
      catBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyFilter();
    });
  });

  srcBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeSrc = btn.dataset.smOrigin || '';
      srcBtns.forEach((b) => {
        const on = b === btn;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyFilter();
    });
  });

  repliesToggle?.addEventListener('click', () => {
    onlyReplies = !onlyReplies;
    repliesToggle.classList.toggle('is-active', onlyReplies);
    repliesToggle.setAttribute('aria-pressed', String(onlyReplies));
    applyFilter();
  });

  waxToggle?.addEventListener('click', () => {
    onlyWax = !onlyWax;
    waxToggle.classList.toggle('is-active', onlyWax);
    waxToggle.setAttribute('aria-pressed', String(onlyWax));
    applyFilter();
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

export function initSparrowMailDetail(): void {
  const root = document.getElementById('sparrow-mail-detail');
  if (!root) return;

  const genderBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-sm-gender]'));
  let currentGender: Gender = readStoredGender();

  const applyGender = (gender: Gender, persist = false) => {
    currentGender = gender;
    if (persist) saveStoredGender(gender);
    for (const btn of genderBtns) {
      const active = btn.dataset.smGender === gender;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    const gvSpans = root.querySelectorAll<HTMLElement>('.dlg-gv');
    for (const span of gvSpans) {
      span.textContent = gender === 'm' ? (span.dataset.m ?? '') : (span.dataset.f ?? '');
    }
  };

  for (const btn of genderBtns) {
    btn.addEventListener('click', () => {
      const g = btn.dataset.smGender;
      if (g === 'f' || g === 'm') applyGender(g, true);
    });
  }
  applyGender(currentGender, false);

  const replyTabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-letter-opt]'));
  const replyPanels = Array.from(root.querySelectorAll<HTMLElement>('[data-letter-panel]'));
  if (replyTabs.length > 0 && replyPanels.length > 0) {
    const activate = (optId: string) => {
      for (const tab of replyTabs) {
        const active = tab.dataset.letterOpt === optId;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      }
      for (const panel of replyPanels) {
        panel.hidden = panel.dataset.letterPanel !== optId;
      }
    };
    replyTabs.forEach((tab, idx) => {
      tab.addEventListener('click', () => {
        if (tab.dataset.letterOpt) activate(tab.dataset.letterOpt);
      });
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const nextIdx = e.key === 'ArrowRight'
          ? (idx + 1) % replyTabs.length
          : (idx - 1 + replyTabs.length) % replyTabs.length;
        const nextTab = replyTabs[nextIdx];
        if (nextTab?.dataset.letterOpt) {
          activate(nextTab.dataset.letterOpt);
          nextTab.focus();
        }
      });
    });
  }

  window.addEventListener('wiki:langchange', () => {
    applyGender(currentGender, false);
  });
}
