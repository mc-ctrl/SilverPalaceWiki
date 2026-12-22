import type { Locale } from '../data/i18n';
import { CHARACTER_MOTIVE_STRINGS } from '../data/characterMotiveStrings';
import {
  computeCharacterDelta,
  computeMotiveDelta,
  type BreakStepCost,
  type CharacterTalentPlanSelection,
  type ExpMaterialItem,
  type LevelUpCostEntry,
  type TalentNodeInput,
} from '../data/cultivation';

interface PlannerTierRange {
  tier: number;
  minLevel: number;
  maxLevel: number;
}

interface PlannerItemMeta {
  id: number;
  rarity: number;
  icon: string | null;
  href: string;
  names: Record<string, string> | null;
}

interface PlannerPayload {
  id: string;
  mode: 'character' | 'motive';
  tierRanges: PlannerTierRange[];
  levelUpCosts: LevelUpCostEntry[];
  breakSteps: BreakStepCost[];
  expMaterials: ExpMaterialItem[];
  talentNodes: TalentNodeInput[];
  items: Record<string, PlannerItemMeta>;
}

const NUM_LOCALES: Record<string, string> = {
  zh: 'zh-CN',
  en: 'en-US',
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

function currentLang(): Locale {
  return (window.__wikiI18n?.lang || (document.documentElement.dataset.lang as Locale) || 'zh');
}

function itemLabel(meta: PlannerItemMeta | undefined, lang: Locale): string {
  if (!meta) return '';
  return meta.names?.[lang]?.trim() || meta.names?.zh?.trim() || meta.names?.en?.trim() || `#${meta.id}`;
}

function createItemChip(
  meta: PlannerItemMeta | undefined,
  count: number,
  lang: Locale,
  numFmt: Intl.NumberFormat,
  subTag?: string,
): HTMLElement {
  const a = document.createElement('a');
  a.className = 'item-link';
  a.href = meta?.href || '#';
  if (meta?.icon) {
    const img = document.createElement('img');
    img.className = 'item-link-icon';
    img.src = meta.icon;
    img.alt = '';
    img.loading = 'lazy';
    a.appendChild(img);
  }
  const nameSpan = document.createElement('span');
  nameSpan.className = 'item-link-name';
  nameSpan.textContent = itemLabel(meta, lang);
  a.appendChild(nameSpan);

  const cntSpan = document.createElement('span');
  cntSpan.className = 'item-link-count';
  cntSpan.textContent = `×${numFmt.format(count)}`;
  a.appendChild(cntSpan);

  if (subTag) {
    const subSpan = document.createElement('span');
    subSpan.className = 'planner-chip-sub';
    subSpan.textContent = subTag;
    a.appendChild(subSpan);
  }
  return a;
}

function initCultivationPlanners(): void {
  const roots = document.querySelectorAll<HTMLElement>('[data-cultivation-planner]');
  for (const root of roots) {
    if (root.dataset.plannerBound === '1') continue;
    root.dataset.plannerBound = '1';

    const payloadEl = root.querySelector<HTMLScriptElement>('[data-planner-payload]');
    if (!payloadEl) continue;
    let payload: PlannerPayload | null = null;
    try {
      payload = JSON.parse(payloadEl.textContent || 'null') as PlannerPayload | null;
    } catch {
      continue;
    }
    if (!payload || payload.tierRanges.length === 0) continue;

    const tierMap = new Map(payload.tierRanges.map((tr) => [tr.tier, tr]));
    const firstTier = payload.tierRanges[0];
    const lastTier = payload.tierRanges[payload.tierRanges.length - 1];

    const fromTierEl = root.querySelector<HTMLSelectElement>('[data-planner-from-tier]');
    const fromLvEl = root.querySelector<HTMLInputElement>('[data-planner-from-level]');
    const toTierEl = root.querySelector<HTMLSelectElement>('[data-planner-to-tier]');
    const toLvEl = root.querySelector<HTMLInputElement>('[data-planner-to-level]');
    const errorEl = root.querySelector<HTMLElement>('[data-planner-error]');
    const resultsEl = root.querySelector<HTMLElement>('[data-planner-results]');
    const expMatsEl = root.querySelector<HTMLElement>('[data-planner-exp-mats]');
    const expOverflowEl = root.querySelector<HTMLElement>('[data-planner-exp-overflow]');
    const materialsEl = root.querySelector<HTMLElement>('[data-planner-materials]');
    if (!fromTierEl || !fromLvEl || !toTierEl || !toLvEl || !errorEl || !resultsEl) continue;

    const clampLevelToTier = (tierEl: HTMLSelectElement, lvEl: HTMLInputElement) => {
      const range = tierMap.get(Number(tierEl.value));
      if (!range) return;
      lvEl.min = String(range.minLevel);
      lvEl.max = String(range.maxLevel);
      let lv = Number(lvEl.value);
      if (!Number.isFinite(lv) || lv < range.minLevel) lv = range.minLevel;
      else if (lv > range.maxLevel) lv = range.maxLevel;
      lvEl.value = String(lv);
    };

    const collectTalentSelection = (): CharacterTalentPlanSelection => {
      const skillRanges: Record<number, { from: number; to: number }> = {};
      const skillRows = root.querySelectorAll<HTMLElement>('[data-skill-node-id]');
      for (const row of skillRows) {
        const nid = Number(row.dataset.skillNodeId);
        const fromSel = row.querySelector<HTMLSelectElement>('[data-skill-from]');
        const toSel = row.querySelector<HTMLSelectElement>('[data-skill-to]');
        if (fromSel && toSel) {
          let f = Number(fromSel.value);
          let t = Number(toSel.value);
          if (t < f) {
            t = f;
            toSel.value = String(t);
          }
          skillRanges[nid] = { from: f, to: t };
        }
      }
      const checkedAttrNodeIds: number[] = [];
      const attrChecks = root.querySelectorAll<HTMLInputElement>('[data-attr-node-id]');
      for (const cb of attrChecks) {
        if (cb.checked) checkedAttrNodeIds.push(Number(cb.dataset.attrNodeId));
      }
      return { skillRanges, checkedAttrNodeIds };
    };

    const render = () => {
      const lang = currentLang();
      const cm = CHARACTER_MOTIVE_STRINGS[lang] ?? CHARACTER_MOTIVE_STRINGS.en;
      const ui = (window.__wikiI18n?.ui || {}) as Record<string, string>;
      const numFmt = new Intl.NumberFormat(NUM_LOCALES[lang] || 'en-US');

      const fromBreak = Number(fromTierEl.value);
      const fromLevel = Number(fromLvEl.value);
      const toBreak = Number(toTierEl.value);
      const toLevel = Number(toLvEl.value);

      const res =
        payload!.mode === 'character'
          ? computeCharacterDelta({
              fromLevel,
              fromBreak,
              toLevel,
              toBreak,
              levelUpCosts: payload!.levelUpCosts,
              breakSteps: payload!.breakSteps,
              expMaterials: payload!.expMaterials,
              talentNodes: payload!.talentNodes,
              talentSelection: collectTalentSelection(),
            })
          : computeMotiveDelta({
              fromLevel,
              fromBreak,
              toLevel,
              toBreak,
              levelUpCosts: payload!.levelUpCosts,
              breakSteps: payload!.breakSteps,
              expMaterials: payload!.expMaterials,
            });

      if (!res.valid) {
        errorEl.textContent = cm.plannerInvalidRange;
        errorEl.hidden = false;
        resultsEl.hidden = true;
        return;
      }
      errorEl.hidden = true;
      resultsEl.hidden = false;

      const setOut = (key: string, val: number) => {
        const el = root.querySelector<HTMLElement>(`[data-planner-out="${key}"]`);
        if (el) el.textContent = numFmt.format(val);
      };
      setOut('exp', res.expNeeded);
      setOut('levelMoney', res.levelMoney);
      setOut('breakMoney', res.breakMoney);
      setOut('talentMoney', res.talentMoney);
      setOut('totalMoney', res.totalMoney);

      if (expMatsEl) {
        expMatsEl.replaceChildren();
        if (res.expConversion.parts.length === 0) {
          const empty = document.createElement('span');
          empty.className = 'planner-note';
          empty.textContent = '—';
          expMatsEl.appendChild(empty);
        } else {
          for (const part of res.expConversion.parts) {
            expMatsEl.appendChild(
              createItemChip(payload!.items[String(part.item.ID)], part.count, lang, numFmt),
            );
          }
        }
      }

      if (expOverflowEl) {
        const ovLabel = ui.overflowExpLabel || '溢出经验';
        expOverflowEl.textContent =
          res.expConversion.overflow > 0
            ? `${ovLabel}：${numFmt.format(res.expConversion.overflow)} · ${cm.conversionExampleNote}`
            : cm.conversionExampleNote;
      }

      if (materialsEl) {
        materialsEl.replaceChildren();
        if (res.materials.length === 0) {
          const empty = document.createElement('span');
          empty.className = 'planner-note';
          empty.textContent = cm.plannerNoMaterialsNeeded;
          materialsEl.appendChild(empty);
        } else {
          for (const mat of res.materials) {
            const parts: string[] = [];
            if (payload!.mode === 'character' && mat.bySource.breakthrough > 0 && mat.bySource.talent > 0) {
              parts.push(`${cm.plannerSourceBreakShort} ${numFmt.format(mat.bySource.breakthrough)}`);
              parts.push(`${cm.plannerSourceTalentShort} ${numFmt.format(mat.bySource.talent)}`);
            }
            materialsEl.appendChild(
              createItemChip(
                payload!.items[String(mat.id)],
                mat.count,
                lang,
                numFmt,
                parts.length > 0 ? `(${parts.join(' + ')})` : undefined,
              ),
            );
          }
        }
      }
    };

    fromTierEl.addEventListener('change', () => {
      clampLevelToTier(fromTierEl, fromLvEl);
      render();
    });
    toTierEl.addEventListener('change', () => {
      clampLevelToTier(toTierEl, toLvEl);
      render();
    });
    fromLvEl.addEventListener('change', () => {
      clampLevelToTier(fromTierEl, fromLvEl);
      render();
    });
    toLvEl.addEventListener('change', () => {
      clampLevelToTier(toTierEl, toLvEl);
      render();
    });

    root.querySelectorAll<HTMLButtonElement>('[data-planner-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.plannerPreset === 'max') {
          fromTierEl.value = String(firstTier.tier);
          clampLevelToTier(fromTierEl, fromLvEl);
          fromLvEl.value = String(firstTier.minLevel);
          toTierEl.value = String(lastTier.tier);
          clampLevelToTier(toTierEl, toLvEl);
          toLvEl.value = String(lastTier.maxLevel);
        } else {
          fromTierEl.value = String(firstTier.tier);
          clampLevelToTier(fromTierEl, fromLvEl);
          fromLvEl.value = String(firstTier.minLevel);
          toTierEl.value = String(firstTier.tier);
          clampLevelToTier(toTierEl, toLvEl);
          toLvEl.value = String(firstTier.minLevel);
          root.querySelectorAll<HTMLInputElement>('[data-attr-node-id]').forEach((cb) => {
            cb.checked = false;
          });
          root.querySelectorAll<HTMLElement>('[data-skill-node-id]').forEach((row) => {
            const f = row.querySelector<HTMLSelectElement>('[data-skill-from]');
            const t = row.querySelector<HTMLSelectElement>('[data-skill-to]');
            if (f && t && f.options.length > 0) {
              f.value = f.options[0].value;
              t.value = f.options[0].value;
            }
          });
        }
        render();
      });
    });

    root.querySelectorAll<HTMLButtonElement>('[data-planner-talents]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const all = btn.dataset.plannerTalents === 'all';
        root.querySelectorAll<HTMLInputElement>('[data-attr-node-id]').forEach((cb) => {
          cb.checked = all;
        });
        root.querySelectorAll<HTMLElement>('[data-skill-node-id]').forEach((row) => {
          const f = row.querySelector<HTMLSelectElement>('[data-skill-from]');
          const t = row.querySelector<HTMLSelectElement>('[data-skill-to]');
          if (f && t && f.options.length > 0) {
            f.value = f.options[0].value;
            t.value = all ? t.options[t.options.length - 1].value : t.options[0].value;
          }
        });
        render();
      });
    });

    root.querySelectorAll<HTMLSelectElement>('[data-skill-from], [data-skill-to]').forEach((sel) => {
      sel.addEventListener('change', render);
    });
    root.querySelectorAll<HTMLInputElement>('[data-attr-node-id]').forEach((cb) => {
      cb.addEventListener('change', render);
    });

    window.addEventListener('wiki:langchange', render);
    render();
  }
}

initCultivationPlanners();
