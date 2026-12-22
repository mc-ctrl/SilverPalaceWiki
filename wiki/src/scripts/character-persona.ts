/**
 * 角色本性双视图控制器（Track A · Phase 2）：
 * - 服务端默认渲染单份完整六阶对照 DOM（无脚本 / 打印全可读、零重复 ID）
 * - 客户端就绪后默认增强为「逐阶阅读」，支持一键切换「六阶对照」
 * - 桌面中央菱形原画在相邻阶共用同一纹理（如 II/IV/V 共用 245）时保持稳定零闪烁
 * - 支持 #char-persona 与 #char-persona-1..6 深链（初次加载 / 后退 / hashchange 先展开再滚动）
 * - 响应 wiki:langchange 保留当前阶与当前视图，并同步灯箱标题与无障碍标签
 */

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

function getTranslatedCharName(root: HTMLElement): string {
  const fallback = root.dataset.personaCharName || '';
  const lang = window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh';
  if (lang === 'zh') return fallback;
  const keyStr = root.dataset.personaCharKey;
  if (keyStr !== undefined) {
    const pageI18nEl = document.getElementById('page-i18n');
    if (pageI18nEl?.textContent) {
      try {
        const parsed = JSON.parse(pageI18nEl.textContent) as Record<string, Array<string | 0>>;
        const translated = parsed[lang]?.[Number(keyStr)];
        if (typeof translated === 'string' && translated) return translated;
      } catch {
        // ignore parse errors
      }
    }
  }
  return fallback;
}

function buildCaption(root: HTMLElement, itemEl: HTMLElement): string {
  const charName = getTranslatedCharName(root);
  const stageLabel = itemEl.querySelector<HTMLElement>('[data-persona-eyebrow]')?.textContent?.trim() || '';
  const title = itemEl.querySelector<HTMLElement>('[data-persona-title]')?.textContent?.trim() || '';
  return [charName, stageLabel, title].filter(Boolean).join(' · ');
}

export function initCharacterPersona(scope: ParentNode = document): void {
  const roots = scope.querySelectorAll<HTMLElement>('[data-persona-root]');
  for (const root of roots) {
    if (root.dataset.personaBound === '1') continue;
    root.dataset.personaBound = '1';

    const shell = root.querySelector<HTMLElement>('[data-persona-shell]');
    const viewTabsWrap = root.querySelector<HTMLElement>('[data-persona-view-tabs]');
    const viewBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-persona-view-btn]'));
    const navTabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-persona-tab]'));
    const accBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-persona-acc]'));
    const items = Array.from(root.querySelectorAll<HTMLElement>('[data-persona-item]'));
    const artStage = root.querySelector<HTMLElement>('[data-persona-art-stage]');
    const artBtn = root.querySelector<HTMLButtonElement>('[data-persona-art-btn]');
    const artImg = root.querySelector<HTMLImageElement>('[data-persona-art-img]');

    if (!shell || items.length === 0) continue;

    let currentView: 'stepper' | 'grid' = 'stepper';
    let currentPoint = items[0].dataset.personaItem || '1';
    let copyTimer: number | null = null;

    const itemByPoint = new Map<string, HTMLElement>(
      items.map((el) => [el.dataset.personaItem || '', el]),
    );

    const syncCaptionsAndA11y = () => {
      for (const item of items) {
        const pt = item.dataset.personaItem || '';
        const stageLabel = item.querySelector<HTMLElement>('[data-persona-eyebrow]')?.textContent?.trim() || '';
        const title = item.querySelector<HTMLElement>('[data-persona-title]')?.textContent?.trim() || '';
        const accessibleName = [stageLabel, title].filter(Boolean).join(' · ');

        const navBtn = navTabs.find((b) => b.dataset.personaTab === pt);
        if (navBtn && accessibleName) navBtn.setAttribute('aria-label', accessibleName);

        const accBtn = accBtns.find((b) => b.dataset.personaAcc === pt);
        if (accBtn && accessibleName) accBtn.setAttribute('aria-label', accessibleName);

        const mobBtn = item.querySelector<HTMLButtonElement>('[data-persona-mobile-art-btn]');
        if (mobBtn) mobBtn.dataset.lightboxCaption = buildCaption(root, item);
      }

      const activeItem = itemByPoint.get(currentPoint);
      if (artBtn && activeItem) {
        artBtn.dataset.lightboxCaption = buildCaption(root, activeItem);
      }
    };

    const syncDesktopArt = (itemEl: HTMLElement) => {
      const artSrc = itemEl.dataset.artSrc || '';
      const artFull = itemEl.dataset.artFull || artSrc;
      const hasArt = Boolean(artSrc && artStage && artBtn && artImg);

      shell.dataset.hasArt = hasArt ? 'true' : 'false';
      if (!artStage || !artBtn || !artImg) return;

      artStage.hidden = !hasArt;
      if (!hasArt) return;

      artBtn.dataset.lightboxSrc = artSrc;
      artBtn.dataset.lightboxOriginal = artFull;
      artBtn.dataset.lightboxCaption = buildCaption(root, itemEl);

      // 相邻阶共用同一纹理（例如 II / IV / V 共用 245）时保持 <img> 稳定零闪烁
      if (artImg.dataset.artKey !== artSrc) {
        artImg.dataset.artKey = artSrc;
        artImg.src = artSrc;
      }
    };

    const hydrateMobileArt = (itemEl: HTMLElement) => {
      const lazyImg = itemEl.querySelector<HTMLImageElement>('.persona-mobile-art__img[data-src]');
      if (lazyImg?.dataset.src) {
        lazyImg.src = lazyImg.dataset.src;
        lazyImg.removeAttribute('data-src');
      }
    };

    const selectPoint = (point: string) => {
      const targetItem = itemByPoint.get(point);
      if (!targetItem) return;
      currentPoint = point;

      for (const tab of navTabs) {
        const active = tab.dataset.personaTab === point;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.setAttribute('tabindex', active ? '0' : '-1');
      }
      for (const acc of accBtns) {
        const active = acc.dataset.personaAcc === point;
        acc.setAttribute('aria-expanded', String(active));
      }
      for (const item of items) {
        const active = item === targetItem;
        item.classList.toggle('is-active', active);
      }

      hydrateMobileArt(targetItem);
      syncDesktopArt(targetItem);
    };

    const setView = (view: 'stepper' | 'grid') => {
      currentView = view;
      root.dataset.personaView = view;
      for (const btn of viewBtns) {
        const active = btn.dataset.personaViewBtn === view;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    };

    // 视图切换按钮
    for (const btn of viewBtns) {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.personaViewBtn === 'grid' ? 'grid' : 'stepper';
        setView(nextView);
      });
    }

    // 桌面垂直 tablist 点击切换
    for (const tab of navTabs) {
      tab.addEventListener('click', () => {
        const pt = tab.dataset.personaTab;
        if (pt) selectPoint(pt);
      });
    }

    // 手机手风琴按钮点击展开
    for (const acc of accBtns) {
      acc.addEventListener('click', () => {
        const pt = acc.dataset.personaAcc;
        if (pt) selectPoint(pt);
      });
    }

    // 单阶锚点链接点击：写入 hash + 复制链接 + 提示已复制
    root.addEventListener('click', (e) => {
      const copyLink = (e.target as Element | null)?.closest<HTMLAnchorElement>('[data-persona-copy]');
      if (!copyLink) return;
      const pt = copyLink.dataset.personaCopy;
      if (!pt) return;
      e.preventDefault();

      selectPoint(pt);
      const nextHash = `#char-persona-${pt}`;
      if (location.hash !== nextHash) {
        history.pushState(null, '', nextHash);
      }

      const fullUrl = location.href;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(fullUrl).catch(() => {
          // ignore clipboard permission denial
        });
      }

      root.querySelectorAll<HTMLElement>('.persona-anchor-btn.is-copied').forEach((el) => {
        el.classList.remove('is-copied');
      });
      copyLink.classList.add('is-copied');
      if (copyTimer !== null) window.clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyLink.classList.remove('is-copied');
        copyTimer = null;
      }, 1800);
    });

    // 深链路由：#char-persona-1..6 初次加载 / 后退 / hashchange 先展开再滚动
    const syncFromHash = (shouldScroll: boolean) => {
      const match = location.hash.match(/^#char-persona-(\d+)$/);
      if (!match) return;
      const pt = match[1];
      const targetItem = itemByPoint.get(pt);
      if (!targetItem) return;

      selectPoint(pt);
      if (shouldScroll) {
        requestAnimationFrame(() => {
          const isNarrowOrGrid = currentView === 'grid' || shell.clientWidth < 640;
          const scrollTarget = isNarrowOrGrid ? targetItem : root;
          scrollTarget.scrollIntoView({
            behavior: prefersReducedMotion() ? 'auto' : 'smooth',
            block: 'start',
          });
        });
      }
    };

    // 启动渐进增强
    root.dataset.personaEnhanced = 'true';
    if (viewTabsWrap) viewTabsWrap.hidden = false;
    setView('stepper');
    selectPoint(currentPoint);
    syncCaptionsAndA11y();
    syncFromHash(true);

    window.addEventListener('hashchange', () => syncFromHash(true));
    window.addEventListener('popstate', () => syncFromHash(true));
    window.addEventListener('wiki:langchange', () => {
      // 保留当前阶与视图，仅刷新本地化标签与灯箱标题
      queueMicrotask(syncCaptionsAndA11y);
    });
  }
}

initCharacterPersona();
