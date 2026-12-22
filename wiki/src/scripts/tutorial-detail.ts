/**
 * 教程百科详情页阅读器控制器：
 * - 单页 SSR 输出全部步骤（无脚本/打印完整顺读），JS 增强为分步切换
 * - 支持 /tutorials/{id}/#step-{stepId} 初次打开、前进后退与 hashchange 定位
 * - 图页切步时按需加载原配图（复用全局 Lightbox），视频页完全不残留上一页图像
 * - 13 个三端差异页支持统一三档「键鼠 / 手柄 / 触屏」切换并持久化至 localStorage
 * - 响应 wiki:langchange 保留当前页码与设备选择并同步灯箱标题
 */

const DEVICE_STORAGE_KEY = 'sp-tutorial-input-device';
type InputDevice = 'keyboard' | 'gamepad' | 'touch';

function isInputDevice(v: string | null | undefined): v is InputDevice {
  return v === 'keyboard' || v === 'gamepad' || v === 'touch';
}

function readSavedDevice(): InputDevice {
  try {
    const saved = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (isInputDevice(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'keyboard';
}

function saveDevice(device: InputDevice): void {
  try {
    localStorage.setItem(DEVICE_STORAGE_KEY, device);
  } catch {
    // ignore storage errors
  }
}

function getTranslatedEntryTitle(reader: HTMLElement): string {
  const fallback = reader.dataset.entryTitleZh || '';
  const lang = window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh';
  if (lang === 'zh') return fallback;
  const keyStr = reader.dataset.entryTitleKey;
  if (keyStr !== undefined) {
    const pageI18nEl = document.getElementById('page-i18n');
    if (pageI18nEl?.textContent) {
      try {
        const parsed = JSON.parse(pageI18nEl.textContent) as Record<string, Array<string | 0>>;
        const val = parsed[lang]?.[Number(keyStr)];
        if (typeof val === 'string' && val) return val;
      } catch {
        // ignore
      }
    }
  }
  return fallback;
}

export function initTutorialDetail(scope: ParentNode = document): void {
  const reader = scope.querySelector<HTMLElement>('[data-tut-reader]');
  if (!reader || reader.dataset.tutBound === '1') return;
  reader.dataset.tutBound = '1';

  const stepEls = Array.from(reader.querySelectorAll<HTMLElement>('[data-tut-step]'));
  const stepBtns = Array.from(reader.querySelectorAll<HTMLButtonElement>('[data-tut-step-btn]'));
  const pagerEl = reader.querySelector<HTMLElement>('[data-tut-step-pager]');
  const prevBtn = reader.querySelector<HTMLButtonElement>('[data-tut-prev]');
  const nextBtn = reader.querySelector<HTMLButtonElement>('[data-tut-next]');
  const prevNameEl = reader.querySelector<HTMLElement>('[data-tut-prev-name]');
  const nextNameEl = reader.querySelector<HTMLElement>('[data-tut-next-name]');

  if (stepEls.length === 0) return;

  let currentIdx = 0;
  let currentDevice: InputDevice = readSavedDevice();

  const stepIdxById = new Map<string, number>(
    stepEls.map((el, idx) => [el.dataset.tutStep || '', idx]),
  );

  const syncCaptionsAndPagerNames = () => {
    const entryTitle = getTranslatedEntryTitle(reader);
    const total = stepEls.length;
    stepEls.forEach((stepEl, idx) => {
      const lbBtn = stepEl.querySelector<HTMLButtonElement>('[data-tut-lightbox-btn]');
      if (lbBtn) {
        const stTitle = stepEl.querySelector<HTMLElement>('[data-tut-step-title]')?.textContent?.trim() || '';
        lbBtn.dataset.lightboxCaption = `${entryTitle} · ${stTitle} (${idx + 1}/${total})`;
      }
    });

    if (prevNameEl) {
      prevNameEl.textContent =
        currentIdx > 0
          ? stepEls[currentIdx - 1].querySelector<HTMLElement>('[data-tut-step-title]')?.textContent?.trim() || ''
          : '';
    }
    if (nextNameEl) {
      nextNameEl.textContent =
        currentIdx < total - 1
          ? stepEls[currentIdx + 1].querySelector<HTMLElement>('[data-tut-step-title]')?.textContent?.trim() || ''
          : '';
    }
  };

  const applyDevice = (device: InputDevice, persist: boolean) => {
    currentDevice = device;
    if (persist) saveDevice(device);

    reader.querySelectorAll<HTMLElement>('[data-tut-device-switch]').forEach((sw) => {
      sw.querySelectorAll<HTMLButtonElement>('[data-tut-device-btn]').forEach((btn) => {
        const on = btn.dataset.tutDeviceBtn === device;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', String(on));
      });
    });

    reader.querySelectorAll<HTMLElement>('[data-tut-device-pane]').forEach((pane) => {
      pane.hidden = pane.dataset.tutDevicePane !== device;
    });
  };

  const activateStep = (idx: number, pushHistory: boolean) => {
    const clamped = Math.max(0, Math.min(stepEls.length - 1, idx));
    currentIdx = clamped;
    const targetStep = stepEls[clamped];
    const stepId = targetStep.dataset.tutStep || '';

    stepEls.forEach((el, i) => {
      el.classList.toggle('is-active', i === clamped);
    });
    stepBtns.forEach((btn, i) => {
      const on = i === clamped;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
      btn.setAttribute('tabindex', on ? '0' : '-1');
    });

    if (prevBtn) prevBtn.disabled = clamped <= 0;
    if (nextBtn) nextBtn.disabled = clamped >= stepEls.length - 1;

    syncCaptionsAndPagerNames();

    if (pushHistory && stepId) {
      const nextHash = `#step-${stepId}`;
      if (location.hash !== nextHash) {
        history.pushState(null, '', nextHash);
      }
    }
  };

  const syncFromHash = () => {
    const m = location.hash.match(/^#step-(\d+)$/);
    if (!m) {
      activateStep(0, false);
      return;
    }
    const idx = stepIdxById.get(m[1]);
    if (idx !== undefined) {
      activateStep(idx, false);
    }
  };

  stepBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.tutIdx);
      if (!Number.isNaN(idx)) activateStep(idx, true);
    });
  });

  prevBtn?.addEventListener('click', () => {
    if (currentIdx > 0) activateStep(currentIdx - 1, true);
  });

  nextBtn?.addEventListener('click', () => {
    if (currentIdx < stepEls.length - 1) activateStep(currentIdx + 1, true);
  });

  reader.addEventListener('click', (e) => {
    const devBtn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-tut-device-btn]');
    if (!devBtn) return;
    const nextDev = devBtn.dataset.tutDeviceBtn;
    if (isInputDevice(nextDev)) {
      applyDevice(nextDev, true);
    }
  });

  // 启用渐进增强
  reader.dataset.tutEnhanced = 'true';
  if (pagerEl && stepEls.length > 1) pagerEl.hidden = false;
  applyDevice(currentDevice, false);
  syncFromHash();

  window.addEventListener('hashchange', syncFromHash);
  window.addEventListener('popstate', syncFromHash);
  window.addEventListener('wiki:langchange', () => {
    queueMicrotask(syncCaptionsAndPagerNames);
  });
}

initTutorialDetail();
