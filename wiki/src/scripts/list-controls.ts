/**
 * 列表分页、翻页视口复位、焦点管理和网络加载/错误重试的共享控制器。
 * 供 ItemsListPage、EquipmentListPage、CatalystListPage、RelicListPage 共用。
 */

export interface PagerElements {
  prevBtn: HTMLButtonElement;
  nextBtn: HTMLButtonElement;
  pageNums: HTMLElement;
  scrollAnchor?: HTMLElement | null;
}

export function renderPageButtons(
  els: PagerElements,
  currentPage: number,
  totalItems: number,
  perPage: number,
  onSelectPage: (page: number) => void,
): void {
  const pages = Math.max(1, Math.ceil(totalItems / perPage));
  els.prevBtn.disabled = currentPage <= 1;
  els.nextBtn.disabled = currentPage >= pages;
  els.pageNums.textContent = '';

  const wanted = [1, currentPage - 1, currentPage, currentPage + 1, pages]
    .filter((p) => p >= 1 && p <= pages)
    .filter((p, i, arr) => arr.indexOf(p) === i);

  let last = 0;
  for (const page of wanted) {
    if (page - last > 1) {
      const ellipsis = document.createElement('span');
      ellipsis.className = 'page-ellipsis';
      ellipsis.textContent = '…';
      els.pageNums.appendChild(ellipsis);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-btn' + (page === currentPage ? ' active' : '');
    btn.textContent = String(page);
    if (page === currentPage) {
      btn.setAttribute('aria-current', 'page');
    }
    btn.addEventListener('click', () => {
      onSelectPage(page);
    });
    els.pageNums.appendChild(btn);
    last = page;
  }
}

/** 显式翻页后将视口定位到结果栏上方并将焦点移至结果计数区（不打断筛选输入） */
export function scrollToListResults(anchor: HTMLElement | null | undefined): void {
  if (!anchor) return;
  const headerH =
    parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h'), 10) || 68;
  // A pinned toolbar's viewport position no longer marks the start of the results.
  const form = anchor.previousElementSibling;
  const start = form?.matches('form.arch-filter') && getComputedStyle(anchor).position === 'sticky'
    ? form.getBoundingClientRect().bottom + parseFloat(getComputedStyle(anchor).marginTop)
    : anchor.getBoundingClientRect().top;
  const top = Math.max(0, window.scrollY + start - headerH - 12);
  window.scrollTo({ top, behavior: 'instant' as ScrollBehavior });
  if (!anchor.hasAttribute('tabindex')) {
    anchor.setAttribute('tabindex', '-1');
  }
  anchor.focus({ preventScroll: true });
}

export interface ListStatusBanner {
  showLoading: () => void;
  showError: (onRetry: () => void, customMessage?: string) => void;
  clear: () => void;
}

export function createListStatusBanner(el: HTMLElement | null): ListStatusBanner {
  return {
    showLoading() {
      if (!el) return;
      const ui = window.__wikiI18n?.ui;
      el.className = 'list-status-banner list-status-banner--loading';
      el.textContent = ui?.loadingDataLabel || '正在加载数据…';
      el.hidden = false;
    },
    showError(onRetry: () => void, customMessage?: string) {
      if (!el) return;
      const ui = window.__wikiI18n?.ui;
      el.className = 'list-status-banner list-status-banner--error';
      el.textContent = '';
      const msg = document.createElement('span');
      msg.textContent = customMessage || ui?.dataLoadErrorNotice || '更新失败，请重试';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn list-retry-btn';
      btn.textContent = ui?.retryLabel || '重试';
      btn.addEventListener('click', () => {
        onRetry();
      });
      el.append(msg, btn);
      el.hidden = false;
    },
    clear() {
      if (!el) return;
      el.hidden = true;
      el.textContent = '';
    },
  };
}
