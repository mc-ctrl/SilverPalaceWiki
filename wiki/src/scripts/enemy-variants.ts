import type { Locale } from '../data/i18n';
import {
  computeVariantViewState,
  type VariantProfileData,
} from '../data/enemyStats';
import type { StatSliderElement, StatSliderPayload } from './stat-slider';

interface EnemyVariantsPayload {
  sliderId: string;
  profiles: VariantProfileData[];
}

const ZH_UI_FALLBACK: Record<string, string> = {
  enemyVariantDefault: '原型默认',
  enemyVariantOverrideFmt: '实例覆写 FA #{fa} · NPC {npcs}',
  enemyVariantPresetLevelFmt: '实例预设等级：{list} · 下方滑块为自由等级模拟',
  enemyStatsPending: '当前版本暂未收录该原型的战斗基础属性，下方保留固有属性、抗性与破韧参数。',
  enemyStatsPendingAttrFmt: '当前版本暂未收录该原型的战斗基础属性（属性号 #{fa}），下方保留固有属性、抗性与破韧参数。',
  enemyBaseStatsSourceNoteFmt: '配置基数（FA #{fa} · 成长组 #{gid}）：生命 {hp} / 攻击 {atk} / 防御 {def}',
  enemyInherentMissingFmt: '当前版本暂未收录该原型的固有属性与护甲配置（固有属性号 #{ia}）。',
  enemyArmorMissingFmt: '当前版本暂未收录护甲配置（Armor #{id}）。',
  tenacityExtremeLabel: '极高',
  tenacityExtremeHint: '常驻韧性 99999：常规破韧力无法打断，需破普通霸体招式或破韧晕眩',
  staggerTriggerCountFmt: '{n} 次',
  staggerTriggerNone: '无',
  resonanceThresholdUnit: '点',
  enemyNormalResNoteFmt: '常规物理抗性 {v}% · Armor #{id}',
  stunRecoverDelayExtreme: '极长（几乎不回退）',
  stunRecoverSpeedInstant: '瞬间清零',
  enemyMonsterSizeFmt: '{n} 级',
  enemyPullImmuneBadge: '免疫默认聚怪牵引',
  enemyHeavyYes: '重型单位',
  enemyHeavyNo: '普通单位',
};

function getLang(): Locale {
  return (window.__wikiI18n?.lang || document.documentElement.dataset.lang || 'zh') as Locale;
}

function getUi(): Record<string, string> {
  const runtimeUi = (window.__wikiI18n?.ui as Record<string, string> | undefined) ?? {};
  return { ...ZH_UI_FALLBACK, ...runtimeUi };
}

function tpl(str: string | undefined, vars: Record<string, string | number>, fallback = ''): string {
  let out = str || fallback;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{${k}}`, String(v));
  }
  return out;
}

function initEnemyVariants(): void {
  const select = document.querySelector<HTMLSelectElement>('[data-enemy-variant-select]');
  const dataEl = document.getElementById('enemy-variants-data');
  if (!select || !dataEl) return;

  let payload: EnemyVariantsPayload | null = null;
  try {
    payload = JSON.parse(dataEl.textContent || 'null') as EnemyVariantsPayload | null;
  } catch {
    return;
  }
  if (!payload || !Array.isArray(payload.profiles) || payload.profiles.length === 0) return;

  const profileByKey = new Map(payload.profiles.map((prof) => [prof.key, prof]));
  const sliderRoot = document.querySelector<StatSliderElement>(
    `[data-stat-slider][data-id="${CSS.escape(payload.sliderId)}"]`,
  );
  const sliderWrap = document.querySelector<HTMLElement>('[data-enemy-slider-wrap]');
  const missingWrap = document.querySelector<HTMLElement>('[data-enemy-missing-wrap]');
  const missingText = document.querySelector<HTMLElement>('[data-enemy-missing-text]');
  const presetEl = document.querySelector<HTMLElement>('[data-enemy-variant-preset]');
  const baseNoteEl = document.querySelector<HTMLElement>('[data-enemy-base-note]');
  const combatParamsSection = document.querySelector<HTMLElement>('[data-enemy-combat-params]');

  // Hero mechanism badges
  const pullHeroBadge = document.querySelector<HTMLElement>('[data-enemy-pull-hero-badge]');
  const unStunHeroBadge = document.querySelector<HTMLElement>('[data-enemy-unstun-hero-badge]');
  const unStunHeroVal = document.querySelector<HTMLElement>('[data-enemy-unstun-hero-val]');
  const execHeroBadge = document.querySelector<HTMLElement>('[data-enemy-exec-hero-badge]');

  // Static combat param cells
  const tenacityCell = document.querySelector<HTMLElement>('[data-combat-tenacity]');
  const tenacityHint = document.querySelector<HTMLElement>('[data-combat-tenacity-hint]');
  const maxStunCell = document.querySelector<HTMLElement>('[data-combat-maxstun]');
  const staggerCntCell = document.querySelector<HTMLElement>('[data-combat-stagger-cnt]');
  const staggerRow = document.querySelector<HTMLElement>('[data-combat-stagger-row]');
  const staggerCell = document.querySelector<HTMLElement>('[data-combat-stagger]');
  const resResCell = document.querySelector<HTMLElement>('[data-combat-res-res]');
  const resThrCell = document.querySelector<HTMLElement>('[data-combat-res-thr]');

  // Armor & inherent wrappers and cells
  const resistMissingEl = document.querySelector<HTMLElement>('[data-enemy-resist-missing]');
  const resistContentEl = document.querySelector<HTMLElement>('[data-enemy-resist-content]');
  const resistTileEls = Array.from(document.querySelectorAll<HTMLElement>('[data-resist-elem]'));
  const knownElemKeys = resistTileEls
    .map((el) => el.dataset.resistElem || '')
    .filter(Boolean);
  const normalResNoteEl = document.querySelector<HTMLElement>('[data-enemy-normal-res-note]');

  const inherentMissingEl = document.querySelector<HTMLElement>('[data-enemy-inherent-missing]');
  const inherentContentEls = document.querySelectorAll<HTMLElement>('[data-enemy-inherent-content]');
  const weakenDurationCell = document.querySelector<HTMLElement>('[data-inherent-weaken-duration]');
  const stunTimeCell = document.querySelector<HTMLElement>('[data-inherent-stun-time]');
  const stunDelayCell = document.querySelector<HTMLElement>('[data-inherent-stun-delay]');
  const stunSpeedCell = document.querySelector<HTMLElement>('[data-inherent-stun-speed]');
  const sizeCell = document.querySelector<HTMLElement>('[data-inherent-size]');
  const pullBadge = document.querySelector<HTMLElement>('[data-inherent-pull-badge]');
  const heavyCell = document.querySelector<HTMLElement>('[data-inherent-heavy]');
  const unStunCell = document.querySelector<HTMLElement>('[data-inherent-unstun-dr]');
  const pursuitCell = document.querySelector<HTMLElement>('[data-inherent-pursuit]');
  const execRow = document.querySelector<HTMLElement>('[data-enemy-exec-row]');

  const updateOptionLabels = () => {
    const ui = getUi();
    for (const opt of Array.from(select.options)) {
      const prof = profileByKey.get(opt.value);
      if (!prof) continue;
      if (prof.isDefault) {
        const base = ui.enemyVariantDefault || '原型默认';
        opt.textContent = prof.fightAttributeId != null ? `${base} (FA #${prof.fightAttributeId})` : base;
      } else {
        opt.textContent = tpl(
          ui.enemyVariantOverrideFmt,
          {
            fa: prof.fightAttributeId ?? '—',
            npcs: prof.npcIds.join(', '),
          },
          `FA #${prof.fightAttributeId ?? '—'} · NPC ${prof.npcIds.join(', ')}`,
        );
      }
    }
  };

  const renderProfile = (prof: VariantProfileData, updateSlider: boolean) => {
    const lang = getLang();
    const ui = getUi();
    const view = computeVariantViewState(prof, lang, ui, knownElemKeys);

    // 1. Preset level note
    if (presetEl) {
      presetEl.textContent = view.presetText ?? '';
      presetEl.hidden = !view.presetText;
    }

    // 2. Toggle slider vs missing notice
    if (sliderWrap) sliderWrap.hidden = !view.showSlider;
    if (missingWrap) missingWrap.hidden = !view.showMissingStats;
    if (missingText && view.showMissingStats) {
      missingText.textContent = view.missingStatsText;
    }

    // 3. Refresh slider data (preserving current level & precision mode)
    if (updateSlider && sliderRoot && view.showSlider) {
      const sliderPayload: StatSliderPayload = {
        levels: prof.sliderLevels,
        tiers: null,
        tierValues: null,
        formats: ['flat', 'flat', 'flat'],
        numeric: true,
      };
      if (typeof sliderRoot.__updateStatSlider === 'function') {
        sliderRoot.__updateStatSlider(sliderPayload);
      } else {
        sliderRoot.dispatchEvent(new CustomEvent('wiki:slider-update', { detail: sliderPayload }));
      }
    }

    // 4. Base stats source note
    if (baseNoteEl) {
      baseNoteEl.textContent = view.baseNoteText ?? '';
    }

    // 5. Static combat parameters card
    if (combatParamsSection) {
      combatParamsSection.hidden = !view.showCombatParams;
    }
    if (tenacityCell) {
      tenacityCell.textContent = view.tenacityText;
      tenacityCell.classList.toggle('enemy-val--highlight', view.tenacityExtreme);
      if (view.tenacityTitle) {
        tenacityCell.title = view.tenacityTitle;
      } else {
        tenacityCell.removeAttribute('title');
      }
    }
    if (tenacityHint) {
      tenacityHint.textContent = view.tenacityExtreme ? ui.tenacityExtremeHint || '' : '';
      tenacityHint.hidden = !view.tenacityExtreme;
    }
    if (maxStunCell) maxStunCell.textContent = view.maxStunText;
    if (staggerCntCell) staggerCntCell.textContent = view.staggerTriggerText;
    if (staggerRow && staggerCell) {
      staggerRow.hidden = !view.showStaggerRow;
      staggerCell.textContent = view.staggerText;
    }
    if (resResCell) resResCell.textContent = view.resonanceResText;
    if (resThrCell) resThrCell.textContent = view.resonanceThresholdText;

    // 6. Hero badges (pull immune / unstunned DR / execute switch closed)
    if (pullHeroBadge) pullHeroBadge.hidden = !view.showPullImmune;
    if (unStunHeroBadge) unStunHeroBadge.hidden = !view.hasUnStunDr;
    if (unStunHeroVal) unStunHeroVal.textContent = view.unStunDrText;
    if (execHeroBadge) execHeroBadge.hidden = !view.showExecClosed;

    // 7. Armor resistances & missing fallback (always clear stale tiles when missing)
    const hideResistContent = view.inherentMissing || view.armorMissing;
    if (resistMissingEl) {
      resistMissingEl.textContent = view.resistMissingText ?? '';
      resistMissingEl.hidden = !hideResistContent;
    }
    if (resistContentEl) resistContentEl.hidden = hideResistContent;
    for (const tileVal of resistTileEls) {
      const elemKey = tileVal.dataset.resistElem || '';
      tileVal.textContent = view.resistancesByElem[elemKey] ?? '—';
    }
    if (normalResNoteEl) {
      normalResNoteEl.textContent = view.normalResNoteText ?? '';
      normalResNoteEl.hidden = !view.normalResNoteText;
    }

    // 8. Inherent & Stun section (including execute switch closed row & missing fallback)
    if (inherentMissingEl) {
      inherentMissingEl.textContent = view.inherentMissingText ?? '';
      inherentMissingEl.hidden = !view.inherentMissing;
    }
    for (const el of inherentContentEls) el.hidden = view.inherentMissing;
    if (weakenDurationCell) weakenDurationCell.textContent = view.weakenDurationText;
    if (stunTimeCell) stunTimeCell.textContent = view.stunTimeText;
    if (stunDelayCell) {
      stunDelayCell.textContent = view.stunDelayText;
      stunDelayCell.classList.toggle('enemy-val--highlight', view.stunDelayExtreme);
      if (view.stunDelayTitle) {
        stunDelayCell.title = view.stunDelayTitle;
      } else {
        stunDelayCell.removeAttribute('title');
      }
    }
    if (stunSpeedCell) {
      stunSpeedCell.textContent = view.stunSpeedText;
      stunSpeedCell.classList.toggle('enemy-val--highlight', view.stunSpeedAbnormal);
      if (view.stunSpeedTitle) {
        stunSpeedCell.title = view.stunSpeedTitle;
      } else {
        stunSpeedCell.removeAttribute('title');
      }
    }
    if (sizeCell) sizeCell.textContent = view.sizeText;
    if (pullBadge) pullBadge.hidden = !view.showPullImmune;
    if (heavyCell) heavyCell.textContent = view.heavyText;
    if (unStunCell) {
      unStunCell.textContent = view.unStunDrText;
      unStunCell.classList.toggle('enemy-val--highlight', view.hasUnStunDr);
    }
    if (pursuitCell) pursuitCell.textContent = view.pursuitText;
    if (execRow) execRow.hidden = !view.showExecClosed;
  };

  select.addEventListener('change', () => {
    const prof = profileByKey.get(select.value);
    if (prof) renderProfile(prof, true);
  });

  window.addEventListener('wiki:langchange', () => {
    updateOptionLabels();
    const prof = profileByKey.get(select.value);
    if (prof) renderProfile(prof, false);
  });

  const initLang = getLang();
  if (initLang !== 'zh' || select.value !== 'default') {
    updateOptionLabels();
    const initialProf = profileByKey.get(select.value);
    if (initialProf) renderProfile(initialProf, select.value !== 'default');
  }
}

if (typeof document !== 'undefined') {
  initEnemyVariants();
}
