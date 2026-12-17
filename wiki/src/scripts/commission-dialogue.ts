import type { Locale } from '../data/i18n';
import { ASSET_MANIFEST, type OtherLocale } from '../generated/asset-manifest';

interface DialogueChunkPayload {
  p: { f: string; m: string };
  s: Record<string, string>;
  t: Record<string, string>;
}

type Gender = 'f' | 'm';

const GENDER_STORAGE_KEY = 'wiki-protagonist-gender';
const FORMAL_TYPES = new Set(['A', 'B', 'C', 'E1', 'G']);
const AMBIENT_TYPES = new Set(['F']);

const chunkCache = new Map<string, Promise<DialogueChunkPayload>>();

function fetchDialogueChunk(bucket: string, lang: OtherLocale): Promise<DialogueChunkPayload> {
  const key = `${bucket}:${lang}`;
  let promise = chunkCache.get(key);
  if (!promise) {
    const url = ASSET_MANIFEST.dialogues[bucket]?.[lang];
    if (!url) {
      return Promise.reject(new Error(`Missing dialogue chunk manifest for ${key}`));
    }
    const req = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to fetch dialogue chunk (${res.status}): ${url}`);
        return res.json() as Promise<DialogueChunkPayload>;
      })
      .catch((err) => {
        // 绝不缓存失败 Promise，允许网络恢复后重试
        if (chunkCache.get(key) === req) {
          chunkCache.delete(key);
        }
        throw err;
      });
    chunkCache.set(key, req);
    promise = req;
  }
  return promise;
}

function readStoredGender(): Gender {
  try {
    const val = localStorage.getItem(GENDER_STORAGE_KEY);
    if (val === 'm' || val === 'f') return val;
  } catch {}
  return 'f';
}

function saveStoredGender(gender: Gender): void {
  try {
    localStorage.setItem(GENDER_STORAGE_KEY, gender);
  } catch {}
}

function escapeHtmlAttr(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function plainTextFromHtml(html: string, gender: Gender): string {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  tpl.content.querySelectorAll<HTMLElement>('.dlg-gv[data-f][data-m]').forEach((el) => {
    el.textContent = gender === 'm' ? (el.dataset.m ?? '') : (el.dataset.f ?? '');
  });
  return (tpl.content.textContent ?? '').trim();
}

function initCommissionDialogue(): void {
  const section = document.getElementById('commission-dialogue');
  if (!section) return;
  const bucket = section.dataset.dlgBucket;
  if (!bucket) return;

  const searchInput = document.getElementById('dlg-search') as HTMLInputElement | null;
  const speakerSel = document.getElementById('dlg-speaker') as HTMLSelectElement | null;
  const expandBtn = document.getElementById('dlg-expand-all') as HTMLButtonElement | null;
  const collapseBtn = document.getElementById('dlg-collapse-all') as HTMLButtonElement | null;
  const statusEl = document.getElementById('dlg-search-status');
  const emptyEl = document.getElementById('dlg-empty');
  const errorEl = document.getElementById('dlg-load-error');
  const typeBtns = Array.from(section.querySelectorAll<HTMLButtonElement>('[data-dlg-type-filter]'));
  const genderBtns = Array.from(section.querySelectorAll<HTMLButtonElement>('[data-dlg-gender]'));
  const scenes = Array.from(section.querySelectorAll<HTMLDetailsElement>('.dlg-scene'));

  const textNodes = Array.from(section.querySelectorAll<HTMLElement>('[data-dlg-t]'));
  const speakerNodes = Array.from(section.querySelectorAll<HTMLElement>('[data-dlg-s]'));
  const protagNodes = Array.from(section.querySelectorAll<HTMLElement>('[data-dlg-protag]'));
  const speakerOptions = speakerSel
    ? Array.from(speakerSel.querySelectorAll<HTMLOptionElement>('option[data-dlg-s-opt]'))
    : [];

  // 缓存中文 SSR 原始 HTML，切回 zh 零网络开销瞬时还原
  const origHtml = new WeakMap<Element, string>();
  const origOptHtml = new WeakMap<HTMLOptionElement, string>();
  const captureOrig = () => {
    for (const el of [...textNodes, ...speakerNodes, ...protagNodes]) {
      if (!origHtml.has(el)) origHtml.set(el, el.innerHTML);
    }
    for (const opt of speakerOptions) {
      if (!origOptHtml.has(opt)) {
        origOptHtml.set(opt, opt.dataset.dlgRawHtml || opt.textContent || '');
      }
    }
  };
  captureOrig();

  let currentGender: Gender = readStoredGender();
  let activeTypeFilter: 'all' | 'formal' | 'ambient' = 'all';
  let currentSpeakerMap: Record<string, string> | null = null;
  let langReqSeq = 0;
  let autoOpenedBySearch = false;

  const refreshSpeakerOptions = () => {
    for (const opt of speakerOptions) {
      const sid = opt.dataset.dlgSOpt;
      if (!sid) continue;
      const html = currentSpeakerMap?.[sid] ?? origOptHtml.get(opt) ?? opt.textContent ?? '';
      const label = plainTextFromHtml(html, currentGender);
      if (label) opt.textContent = label;
    }
  };

  const applyGender = (gender: Gender, persist = false) => {
    currentGender = gender;
    if (persist) saveStoredGender(gender);
    for (const btn of genderBtns) {
      const active = btn.dataset.dlgGender === gender;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
    section.querySelectorAll<HTMLElement>('.dlg-gv[data-f][data-m]').forEach((el) => {
      el.textContent = gender === 'm' ? (el.dataset.m ?? '') : (el.dataset.f ?? '');
    });
    refreshSpeakerOptions();
  };

  const applyFilters = () => {
    const query = (searchInput?.value ?? '').trim().toLowerCase();
    const selectedSpeaker = speakerSel?.value ?? '';
    let visibleScenes = 0;
    let totalHitLines = 0;
    let hitScenes = 0;

    for (const sc of scenes) {
      const stype = sc.dataset.sceneType ?? '';
      let show = true;
      if (activeTypeFilter === 'formal' && !FORMAL_TYPES.has(stype)) show = false;
      if (activeTypeFilter === 'ambient' && !AMBIENT_TYPES.has(stype)) show = false;

      const lines = Array.from(sc.querySelectorAll<HTMLElement>('[data-dlg-line]'));
      const optHeads = Array.from(sc.querySelectorAll<HTMLElement>('[data-dlg-opt]'));

      // 说话人筛选
      if (show && selectedSpeaker) {
        let hasSpeaker = false;
        for (const line of lines) {
          const isMatch = line.dataset.speaker === selectedSpeaker;
          line.classList.toggle('is-speaker-hit', isMatch);
          if (isMatch) hasSpeaker = true;
        }
        if (!hasSpeaker) show = false;
      } else {
        for (const line of lines) line.classList.remove('is-speaker-hit');
      }

      // 关键词搜索
      let sceneQueryHits = 0;
      if (show && query) {
        for (const line of lines) {
          const hit = (line.textContent ?? '').toLowerCase().includes(query);
          line.classList.toggle('is-search-hit', hit);
          if (hit) sceneQueryHits += 1;
        }
        for (const opt of optHeads) {
          const hit = (opt.textContent ?? '').toLowerCase().includes(query);
          opt.classList.toggle('is-search-hit', hit);
          if (hit) sceneQueryHits += 1;
        }
        if (sceneQueryHits === 0) show = false;
      } else {
        for (const line of lines) line.classList.remove('is-search-hit');
        for (const opt of optHeads) opt.classList.remove('is-search-hit');
      }

      sc.hidden = !show;
      if (show) {
        visibleScenes += 1;
        if (query && sceneQueryHits > 0) {
          hitScenes += 1;
          totalHitLines += sceneQueryHits;
          sc.open = true;
        } else if (!query && autoOpenedBySearch) {
          sc.open = false;
        }
      }
    }

    autoOpenedBySearch = Boolean(query);

    if (emptyEl) {
      emptyEl.hidden = visibleScenes > 0;
    }
    if (statusEl) {
      if (query && hitScenes > 0) {
        const ui = window.__wikiI18n?.ui;
        const tpl = ui?.dlgSearchMatches || '命中 {n} 句 · {sc} 个场景';
        statusEl.textContent = tpl
          .replace('{n}', String(totalHitLines))
          .replace('{sc}', String(hitScenes));
        statusEl.hidden = false;
      } else {
        statusEl.textContent = '';
        statusEl.hidden = true;
      }
    }
  };

  const applyLocale = async (lang: Locale) => {
    const seq = ++langReqSeq;
    if (lang === 'zh') {
      currentSpeakerMap = null;
      for (const el of [...textNodes, ...speakerNodes, ...protagNodes]) {
        const prev = origHtml.get(el);
        if (prev !== undefined) el.innerHTML = prev;
      }
      if (errorEl) errorEl.hidden = true;
      applyGender(currentGender, false);
      applyFilters();
      return;
    }

    try {
      const chunk = await fetchDialogueChunk(bucket, lang);
      // 丢弃过期异步响应，防止快速连续切换语言竞态
      if (seq !== langReqSeq) return;

      currentSpeakerMap = chunk.s;
      for (const el of textNodes) {
        const id = el.dataset.dlgT;
        if (id && chunk.t[id] !== undefined) {
          el.innerHTML = chunk.t[id];
        } else {
          const prev = origHtml.get(el);
          if (prev !== undefined) el.innerHTML = prev;
        }
      }
      for (const el of speakerNodes) {
        const id = el.dataset.dlgS;
        if (id && chunk.s[id] !== undefined) {
          el.innerHTML = chunk.s[id];
        } else {
          const prev = origHtml.get(el);
          if (prev !== undefined) el.innerHTML = prev;
        }
      }
      const fEsc = escapeHtmlAttr(chunk.p.f);
      const mEsc = escapeHtmlAttr(chunk.p.m);
      const protagHtml = `<span class="dlg-gv" data-f="${fEsc}" data-m="${mEsc}">${fEsc}</span>`;
      for (const el of protagNodes) {
        el.innerHTML = protagHtml;
      }
      if (errorEl) errorEl.hidden = true;
      applyGender(currentGender, false);
      applyFilters();
    } catch (err) {
      if (seq !== langReqSeq) return;
      console.warn('[commission-dialogue] chunk load failed:', err);
      if (errorEl) errorEl.hidden = false;
    }
  };

  // Bind controls
  for (const btn of genderBtns) {
    btn.addEventListener('click', () => {
      const g = btn.dataset.dlgGender;
      if (g === 'f' || g === 'm') {
        applyGender(g, true);
        if (searchInput?.value.trim()) applyFilters();
      }
    });
  }

  for (const btn of typeBtns) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.dlgTypeFilter;
      if (next !== 'all' && next !== 'formal' && next !== 'ambient') return;
      activeTypeFilter = next;
      for (const b of typeBtns) {
        const active = b.dataset.dlgTypeFilter === next;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      }
      applyFilters();
    });
  }

  expandBtn?.addEventListener('click', () => {
    autoOpenedBySearch = false;
    for (const sc of scenes) {
      if (!sc.hidden) sc.open = true;
    }
  });

  collapseBtn?.addEventListener('click', () => {
    autoOpenedBySearch = false;
    for (const sc of scenes) {
      sc.open = false;
    }
  });

  speakerSel?.addEventListener('change', applyFilters);
  searchInput?.addEventListener('input', applyFilters);

  window.addEventListener('wiki:langchange', (ev) => {
    const detail = (ev as CustomEvent<{ lang?: Locale }>).detail;
    const nextLang = detail?.lang ?? (document.documentElement.dataset.lang as Locale) ?? 'zh';
    void applyLocale(nextLang);
  });

  // Initial state
  applyGender(currentGender, false);
  const initialLang = (document.documentElement.dataset.lang as Locale | undefined) ?? 'zh';
  if (initialLang && initialLang !== 'zh') {
    void applyLocale(initialLang);
  }
}

initCommissionDialogue();
