interface LightboxItem {
  el: HTMLElement;
  src: string;
  original: string;
  caption: string;
}

interface LightboxLabels {
  title: string;
  zoom: string;
  original: string;
  close: string;
  prev: string;
  next: string;
}

interface LightboxElements {
  dialog: HTMLDialogElement;
  imgEl: HTMLImageElement;
  captionEl: HTMLElement;
  counterEl: HTMLElement;
  prevBtn: HTMLButtonElement;
  nextBtn: HTMLButtonElement;
  zoomBtn: HTMLButtonElement;
  origLink: HTMLAnchorElement;
  closeBtn: HTMLButtonElement;
  stageEl: HTMLElement;
}

let els: LightboxElements | null = null;
let items: LightboxItem[] = [];
let current = 0;

function readLabels(): LightboxLabels {
  const ui = window.__wikiI18n?.ui;
  return {
    title: ui?.assetsLabel || '素材',
    zoom: ui?.lightboxZoom || '切换原寸缩放',
    original: ui?.lightboxOriginal || '查看原图',
    close: ui?.lightboxClose || '关闭预览',
    prev: ui?.lightboxPrev || '上一张',
    next: ui?.lightboxNext || '下一张',
  };
}

function render(): void {
  if (!els) return;
  const item = items[current];
  if (!item) return;
  els.dialog.classList.remove('is-zoomed');
  els.imgEl.src = item.src;
  els.imgEl.alt = item.caption || '';
  els.captionEl.textContent = item.caption || '';
  els.captionEl.hidden = !item.caption;
  els.origLink.href = item.original || item.src;
  const multi = items.length > 1;
  els.prevBtn.hidden = !multi;
  els.nextBtn.hidden = !multi;
  els.counterEl.textContent = multi ? `${current + 1} / ${items.length}` : '01 / 01';
}

function step(delta: number): void {
  if (items.length <= 1) return;
  current = (current + delta + items.length) % items.length;
  render();
}

let syncDialogLabels: (() => void) | null = null;

function ensureDialog(): LightboxElements {
  if (els) return els;

  const labels = readLabels();
  const dialog = document.createElement('dialog');
  dialog.id = 'wiki-lightbox';
  dialog.className = 'lightbox';
  dialog.setAttribute('aria-label', labels.title);

  dialog.innerHTML = `
    <div class="lightbox__bar">
      <span id="lightbox-counter" class="lightbox__counter"></span>
      <div class="lightbox__tools">
        <button type="button" id="lightbox-zoom" class="lightbox__btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
          </svg>
          <span class="lightbox__btn-text"></span>
        </button>
        <a id="lightbox-original" class="lightbox__btn" href="#" target="_blank" rel="noopener noreferrer">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
          <span class="lightbox__btn-text"></span>
        </a>
        <button type="button" id="lightbox-close" class="lightbox__btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
    <div id="lightbox-stage" class="lightbox__stage">
      <button type="button" id="lightbox-prev" class="lightbox__nav lightbox__nav--prev" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>
      <img id="lightbox-img" class="lightbox__img" src="" alt="" />
      <button type="button" id="lightbox-next" class="lightbox__nav lightbox__nav--next" hidden>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>
    </div>
    <div id="lightbox-caption" class="lightbox__foot"></div>
  `;

  document.body.appendChild(dialog);

  const zoomBtn = dialog.querySelector<HTMLButtonElement>('#lightbox-zoom')!;
  const origLink = dialog.querySelector<HTMLAnchorElement>('#lightbox-original')!;
  const closeBtn = dialog.querySelector<HTMLButtonElement>('#lightbox-close')!;
  const prevBtn = dialog.querySelector<HTMLButtonElement>('#lightbox-prev')!;
  const nextBtn = dialog.querySelector<HTMLButtonElement>('#lightbox-next')!;
  const imgEl = dialog.querySelector<HTMLImageElement>('#lightbox-img')!;
  const captionEl = dialog.querySelector<HTMLElement>('#lightbox-caption')!;
  const counterEl = dialog.querySelector<HTMLElement>('#lightbox-counter')!;
  const stageEl = dialog.querySelector<HTMLElement>('#lightbox-stage')!;

  const syncLabels = () => {
    const l = readLabels();
    dialog.setAttribute('aria-label', l.title);
    zoomBtn.setAttribute('aria-label', l.zoom);
    zoomBtn.setAttribute('title', l.zoom);
    const zoomText = zoomBtn.querySelector('.lightbox__btn-text');
    if (zoomText) zoomText.textContent = l.zoom;
    const origText = origLink.querySelector('.lightbox__btn-text');
    if (origText) origText.textContent = l.original;
    closeBtn.setAttribute('aria-label', l.close);
    closeBtn.setAttribute('title', l.close);
    prevBtn.setAttribute('aria-label', l.prev);
    nextBtn.setAttribute('aria-label', l.next);
  };
  syncDialogLabels = syncLabels;
  syncLabels();

  prevBtn.addEventListener('click', () => step(-1));
  nextBtn.addEventListener('click', () => step(1));
  zoomBtn.addEventListener('click', () => dialog.classList.toggle('is-zoomed'));
  imgEl.addEventListener('click', () => dialog.classList.toggle('is-zoomed'));
  closeBtn.addEventListener('click', () => dialog.close());
  stageEl.addEventListener('click', (e) => {
    if (e.target === stageEl) dialog.close();
  });

  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      step(-1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      step(1);
    }
  });

  els = {
    dialog,
    imgEl,
    captionEl,
    counterEl,
    prevBtn,
    nextBtn,
    zoomBtn,
    origLink,
    closeBtn,
    stageEl,
  };
  return els;
}

export function openLightboxFrom(trigger: HTMLElement): void {
  const ui = ensureDialog();
  if (syncDialogLabels) syncDialogLabels();
  const group = trigger.dataset.lightboxGroup;
  const nodes = group
    ? Array.from(document.querySelectorAll<HTMLElement>(`[data-lightbox-group="${CSS.escape(group)}"]`))
    : [trigger];
  items = nodes
    .map((el) => {
      const src = el.dataset.lightboxSrc || el.getAttribute('src') || '';
      const original = el.dataset.lightboxOriginal || src;
      const caption = el.dataset.lightboxCaption || el.getAttribute('alt') || '';
      return src ? { el, src, original, caption } : null;
    })
    .filter((entry): entry is LightboxItem => Boolean(entry));
  if (items.length === 0) return;
  current = Math.max(0, items.findIndex((it) => it.el === trigger));
  render();
  if (!ui.dialog.open) ui.dialog.showModal();
}
