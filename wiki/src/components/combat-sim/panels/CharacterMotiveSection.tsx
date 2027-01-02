/**
 * Silver Palace Combat Simulator — Visual Motive Specimen Section (Phase V3.3)
 *
 * Extracted from CharacterBuildCard.tsx:
 * - Visual motive specimen card with Wiki rarity capsule (`motive.icon`), subtle 16:9 `surface`
 *   banner preview, `RarityStars`, Wiki link, and `EntityPickerModal` trigger button.
 * - Preserves synchronized native `<select>` (`motive-select-{cid}`) & Lv / Break / Refine inputs
 *   for fast keyboard entry and full E2E compatibility.
 */

import { useMemo, useState } from 'preact/hooks';
import {
  clampBreakLevelForLevel,
  getValidMotiveBreakLevels,
  getValidMotiveRefineLevels,
  type RosterLoadout,
} from '../../../combat/index.ts';
import type {
  CombatSimEntityCatalog,
  SimCharacterCatalogEntry,
} from '../../../data/combatSimCatalog';
import type { Locale } from '../../../data/i18n';
import { withBase } from '../../../data/paths';
import type { CombatSimStrings } from '../../../data/combatSimStrings';
import { formatStatValue } from '../catalogAdapters';
import { EntityIcon } from '../ui/EntityIcon';
import {
  EntityPickerModal,
  type EntityPickerFilterGroup,
  type EntityPickerItem,
} from '../ui/EntityPickerModal';
import { RarityStars } from '../ui/RarityStars';

interface Props {
  readonly catalog: CombatSimEntityCatalog;
  readonly entry: SimCharacterCatalogEntry;
  readonly member: RosterLoadout;
  readonly locale: Locale;
  readonly s: CombatSimStrings;
  readonly updateRosterMember: (updater: (prev: RosterLoadout) => RosterLoadout) => void;
}

export function CharacterMotiveSection({
  catalog,
  entry,
  member,
  locale,
  s,
  updateRosterMember,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const isZhLike = locale === 'zh' || locale === 'zhtw';

  const identityById = useMemo(
    () => new Map((catalog.identities ?? []).map((idDef) => [idDef.id, idDef])),
    [catalog.identities],
  );

  const curMotiveOpt = entry.motives.find((mv) => mv.motiveId === member.motive?.motiveId);
  const curMaxBreak = curMotiveOpt?.maxBreakLevel ?? 7;
  const curMaxRefine = curMotiveOpt?.maxRefineLevel ?? 5;
  const validMotiveBreaks = member.motive
    ? getValidMotiveBreakLevels(member.motive.level, curMaxBreak)
    : [];
  const validMotiveRefines = getValidMotiveRefineLevels(curMaxRefine);
  const curEffBreak = member.motive
    ? clampBreakLevelForLevel(member.motive.level, member.motive.breakLevel, 'motive', curMaxBreak)
    : 0;
  const curEffRefine = member.motive
    ? Math.min(curMaxRefine, Math.max(1, Math.trunc(member.motive.refineLevel)))
    : 1;
  const curRefineEffect =
    curMotiveOpt?.effectsByRefine?.[String(curEffRefine)] ??
    curMotiveOpt?.effectsByRefine?.['1'];
  const curRefineScaleBp =
    curMotiveOpt?.refineScales?.[curEffRefine - 1] ?? curMotiveOpt?.refineScales?.[0] ?? 10_000;

  const selectMotiveId = (nextId: number | null) => {
    updateRosterMember((m) => {
      if (!nextId) return { ...m, motive: undefined };
      const nextOpt = entry.motives.find((mv) => mv.motiveId === nextId);
      const nextMaxBreak = nextOpt?.maxBreakLevel ?? 7;
      const nextMaxRefine = nextOpt?.maxRefineLevel ?? 5;
      const nextLv = m.motive?.level ?? 80;
      const nextBreak = clampBreakLevelForLevel(
        nextLv,
        m.motive?.breakLevel ?? Math.min(6, nextMaxBreak),
        'motive',
        nextMaxBreak,
      );
      const nextRefine = Math.min(nextMaxRefine, Math.max(1, Math.trunc(m.motive?.refineLevel ?? 1)));
      return {
        ...m,
        motive: {
          motiveId: nextId,
          level: nextLv,
          breakLevel: nextBreak,
          refineLevel: nextRefine,
        },
      };
    });
  };

  const pickerItems: EntityPickerItem[] = useMemo(
    () =>
      entry.motives.map((mv) => {
        const idDef = typeof mv.identityId === 'number' ? identityById.get(mv.identityId) : undefined;
        const subText = mv.subAttrs
          .map((sa) => `${isZhLike ? sa.nameZh : sa.nameEn} ${formatStatValue(sa.value, sa.isFlat)}`)
          .join(' · ');
        return {
          id: String(mv.motiveId),
          name: mv.names[locale],
          subtitle: `ATK ${mv.baseAtk}${subText ? ` · ${subText}` : ''}`,
          icon: mv.icon,
          rarity: mv.rarity,
          fit: 'contain',
          badge: idDef?.names[locale],
          searchText: `${mv.names.zh} ${mv.names.en}`,
          filterTags: {
            rarity: String(mv.rarity),
            ...(mv.identityId !== undefined ? { identity: String(mv.identityId) } : {}),
          },
        };
      }),
    [entry.motives, identityById, isZhLike, locale],
  );

  const pickerFilters: EntityPickerFilterGroup[] = useMemo(
    () => [
      {
        key: 'rarity',
        allLabel: s.plazaFilterAll,
        options: [
          { value: '5', label: '5★' },
          { value: '4', label: '4★' },
          { value: '3', label: '3★' },
        ],
      },
    ],
    [s.plazaFilterAll],
  );

  const motiveNameSeen = new Map<string, number>();

  return (
    <div class="csim-motive-box csim-stack csim-stack--tight">
      <div class="csim-row-between csim-wrap">
        <span class="csim-section-label">{s.motiveLabel}</span>
        <div class="csim-row-gap">
          <button
            type="button"
            class="csim-btn csim-btn--brass csim-btn--xs"
            data-testid={`motive-picker-btn-${member.characterId}`}
            onClick={() => setPickerOpen(true)}
          >
            {s.pickerOpenBtn}
          </button>
          {member.motive && (
            <a
              class="csim-wiki-link"
              href={withBase(`/motives/${member.motive.motiveId}/`)}
              target="_blank"
              rel="noopener"
              data-testid={`motive-wiki-link-${member.characterId}`}
            >
              {s.wikiDetailLinkLabel} ↗
            </a>
          )}
        </div>
      </div>

      {/* Visual Motive Specimen Card + Compact Synchronized Select */}
      <div class="csim-entity-showcase">
        <EntityIcon
          src={curMotiveOpt?.icon}
          alt={curMotiveOpt?.names[locale] ?? s.motiveNone}
          size={42}
          rarity={curMotiveOpt?.rarity}
          fit="contain"
          fallbackText={curMotiveOpt?.names[locale] ?? '—'}
        />
        <div class="csim-entity-showcase__body">
          <div class="csim-row-between csim-gap-xs">
            <select
              class="csim-select csim-entity-showcase__select"
              aria-label={s.motiveLabel}
              data-testid={`motive-select-${member.characterId}`}
              value={member.motive?.motiveId ?? ''}
              onChange={(e) => {
                const raw = (e.target as HTMLSelectElement).value;
                selectMotiveId(raw ? Number(raw) : null);
              }}
            >
              <option value="">{s.motiveNone}</option>
              {entry.motives.map((mv) => {
                const nm = mv.names[locale];
                const idxNum = (motiveNameSeen.get(nm) ?? 0) + 1;
                motiveNameSeen.set(nm, idxNum);
                const sameEffectSuffix =
                  mv.sameEffectPeerIds && mv.sameEffectPeerIds.length > 0 && idxNum > 1
                    ? s.motiveSameEffectSuffix
                    : '';
                return (
                  <option key={mv.motiveId} value={mv.motiveId}>
                    {mv.rarity}★ {nm}
                    {sameEffectSuffix}
                  </option>
                );
              })}
            </select>
          </div>
          {curMotiveOpt && (
            <div class="csim-row-between csim-gap-xs">
              <RarityStars rarity={curMotiveOpt.rarity} />
              <span class="csim-mono csim-subtext csim-muted">
                Lv.{member.motive?.level ?? 80} · R{curEffRefine}
              </span>
            </div>
          )}
        </div>
        {curMotiveOpt?.surface && (
          <img
            class="csim-motive-surface-thumb"
            src={withBase(curMotiveOpt.surface)}
            alt=""
            width={68}
            height={38}
            loading="lazy"
            decoding="async"
          />
        )}
      </div>

      {member.motive && (
        <>
          <div class="csim-field-grid csim-field-grid--3">
            <label class="csim-field">
              <span>{s.motiveLvLabel}</span>
              <input
                type="number"
                min={1}
                max={80}
                data-testid={`motive-level-${member.characterId}`}
                value={member.motive.level}
                onInput={(e) => {
                  const v = Math.max(
                    1,
                    Math.min(80, Math.trunc(Number((e.target as HTMLInputElement).value)) || 1),
                  );
                  updateRosterMember((m) => ({
                    ...m,
                    motive: m.motive
                      ? {
                          ...m.motive,
                          level: v,
                          breakLevel: clampBreakLevelForLevel(
                            v,
                            m.motive.breakLevel,
                            'motive',
                            curMaxBreak,
                          ),
                        }
                      : undefined,
                  }));
                }}
              />
            </label>
            <label class="csim-field">
              <span>{s.motiveBreakLabel}</span>
              <select
                data-testid={`motive-break-${member.characterId}`}
                value={curEffBreak}
                onChange={(e) => {
                  const b = Number((e.target as HTMLSelectElement).value);
                  updateRosterMember((m) => ({
                    ...m,
                    motive: m.motive
                      ? {
                          ...m.motive,
                          breakLevel: clampBreakLevelForLevel(
                            m.motive.level,
                            b,
                            'motive',
                            curMaxBreak,
                          ),
                        }
                      : undefined,
                  }));
                }}
              >
                {validMotiveBreaks.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label class="csim-field">
              <span>{s.motiveRefineLabel}</span>
              <select
                data-testid={`motive-refine-${member.characterId}`}
                value={curEffRefine}
                onChange={(e) => {
                  const v = Math.max(
                    1,
                    Math.min(
                      curMaxRefine,
                      Math.trunc(Number((e.target as HTMLSelectElement).value)) || 1,
                    ),
                  );
                  updateRosterMember((m) => ({
                    ...m,
                    motive: m.motive ? { ...m.motive, refineLevel: v } : undefined,
                  }));
                }}
              >
                {validMotiveRefines.map((rf) => (
                  <option key={rf} value={rf}>
                    R{rf}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {curMotiveOpt && (
            <div class="csim-motive-detail" data-testid={`motive-detail-${member.characterId}`}>
              <div class="csim-row-between">
                <span class="csim-mono csim-subtext">
                  {s.exportStatAtkShort} {curMotiveOpt.baseAtk} · {s.attrMaxHp} {curMotiveOpt.baseMaxHp}
                  {curMotiveOpt.subAttrs.map((sa) => {
                    const scaled = Math.trunc((sa.value * curRefineScaleBp) / 10_000);
                    return ` · ${isZhLike ? sa.nameZh : sa.nameEn} ${formatStatValue(scaled, sa.isFlat)}`;
                  })}
                </span>
                <span
                  class={`csim-badge ${member.disableDefaultAffixes ? 'csim-badge--warn' : 'csim-badge--ok'}`}
                >
                  {member.disableDefaultAffixes ? s.motiveEffectDisabled : s.motiveEffectActive}
                </span>
              </div>
              {(curMaxBreak < 7 || curMaxRefine < 5) && (
                <p class="csim-subtext csim-muted">
                  {s.motiveCapNoteFmt
                    .replace('{maxBreak}', String(curMaxBreak))
                    .replace('{maxRefine}', String(curMaxRefine))}
                </p>
              )}
              {curRefineEffect && (
                <p class="csim-equip-desc">
                  <b>
                    {s.motiveRefineLabelFmt
                      .replace('{name}', isZhLike ? curRefineEffect.nameZh : curRefineEffect.nameEn)
                      .replace('{r}', String(curEffRefine))}
                  </b>
                  {isZhLike ? curRefineEffect.descZh : curRefineEffect.descEn}
                </p>
              )}
              {curMotiveOpt.sameEffectPeerIds && curMotiveOpt.sameEffectPeerIds.length > 0 && (
                <p class="csim-subtext csim-muted">{s.motiveSameEffectHint}</p>
              )}
              <details class="csim-tech-details">
                <summary class="csim-subtext csim-muted">{s.motiveDetailsToggle}</summary>
                <span class="csim-mono csim-subtext csim-muted">
                  {s.motiveMetaLineFmt
                    .replace('{id}', String(curMotiveOpt.motiveId))
                    .replace('{maxBreak}', String(curMaxBreak))
                    .replace('{maxRefine}', String(curMaxRefine))}
                </span>
              </details>
            </div>
          )}
        </>
      )}

      <EntityPickerModal
        open={pickerOpen}
        title={s.motiveLabel}
        items={pickerItems}
        selectedId={member.motive ? String(member.motive.motiveId) : null}
        filters={pickerFilters}
        searchPlaceholder={s.boxSearchPlaceholder}
        closeLabel={s.closeBtn}
        allowNoneLabel={s.motiveNone}
        testId={`motive-picker-${member.characterId}`}
        onSelect={(id) => selectMotiveId(id ? Number(id) : null)}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
