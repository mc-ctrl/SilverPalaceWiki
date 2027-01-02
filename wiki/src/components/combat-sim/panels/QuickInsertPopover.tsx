/**
 * Silver Palace Combat Simulator — On-Lane Legal Action Quick-Insert Popover (Phase B2)
 *
 * Driven by Worker `PROBE_LEGAL_ACTIONS_AT_MS` (real `gates.ts` + runtime state):
 * - Top section: immediately legal actions (prioritizing earliest relative cancel-frame anchors)
 * - Smart Switch Macro: clicking a background actor lane auto-pairs a legal `switchCommand`
 * - Full-Reactor Chain Switch highlight: 1-click "Switch + Chain Skill" when ready
 * - Collapsible unavailable actions list with exact cooldown / resource / tag reasons
 * - In `opening_cycle` mode: quick button to move Cycle Start split to this timestamp
 */

import { useLayoutEffect, useRef } from 'preact/hooks';
import type { ActionProbeResult, ProbedActionOption } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import {
  formatMissingResourceKind,
  isZhLocale,
  resolveSkillIconPath,
} from '../eventFormatters';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';

export interface QuickInsertRequest {
  readonly x: number;
  readonly y: number;
  readonly worldMs: number;
  readonly characterId: string;
}

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
  readonly request: QuickInsertRequest;
  readonly probe: ActionProbeResult | null;
  readonly loading: boolean;
  readonly onClose: () => void;
}

export function QuickInsertPopover({
  store,
  catalog,
  request,
  probe,
  loading,
  onClose,
}: Props) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const locale = store.locale.value;
  const isZh = isZhLocale(locale);
  if (!sc) return null;

  const charEntry = catalog.characters.find((c) => c.characterId === request.characterId);
  const actorName = charEntry?.names[locale] ?? `#${request.characterId}`;

  const skillLabel = (skillId: string): string => {
    const sk = charEntry?.skills.find((x) => x.skillId === skillId);
    if (!sk) return skillId;
    return isZh ? sk.labels.zh : sk.labels.en;
  };

  const formatReason = (opt: ProbedActionOption): string => {
    const parts: string[] = [];
    if (opt.cooldownRemainingSec !== undefined && opt.cooldownRemainingSec > 0) {
      parts.push(s.quickInsertCdFmt.replace('{sec}', opt.cooldownRemainingSec.toFixed(1)));
    }
    if (opt.missingResourceAmount !== undefined && opt.missingResourceAmount > 0) {
      const kindLabel = formatMissingResourceKind(opt.missingResourceKind, locale);
      parts.push(
        `${kindLabel ? `${kindLabel} ` : ''}-${opt.missingResourceAmount.toFixed(1)}`,
      );
    }
    if (parts.length > 0) return parts.join(' · ');
    if (opt.reasonCode && s.reasons[opt.reasonCode]) return s.reasons[opt.reasonCode]!;
    return opt.detail || opt.reasonCode || '';
  };

  const legalActions = probe ? probe.actions.filter((a) => a.legal) : [];
  const unavailableActions = probe ? probe.actions.filter((a) => !a.legal) : [];
  const chainOpt =
    probe?.canChainSwitch && probe.chainSkillId
      ? legalActions.find((a) => a.skillId === probe.chainSkillId) ?? null
      : null;

  const handlePick = (opt: ProbedActionOption, chainSwitch = false) => {
    if (!probe) return;
    store.insertProbedAction(probe, opt, { chainSwitch });
    onClose();
  };

  return (
    <div
      class="csim-popover csim-card"
      role="dialog"
      aria-label={s.quickInsertTitleFmt
        .replace('{actor}', actorName)
        .replace('{ms}', String(Math.round(request.worldMs)))}
      style={{ left: `${request.x}px`, top: `${request.y}px` }}
      data-testid="quick-insert-popover"
      onClick={(e) => e.stopPropagation()}
    >
      <div class="csim-row-between csim-popover__head">
        <span class="csim-actor-cell">
          <EntityIcon
            src={charEntry?.avatar}
            size={22}
            rarity={charEntry?.rarity}
            fallbackText={actorName}
          />
          <strong class="csim-section-label">
            {s.quickInsertTitleFmt
              .replace('{actor}', actorName)
              .replace('{ms}', String(Math.round(request.worldMs)))}
          </strong>
          <ElementBadge
            elementId={charEntry?.elementId}
            catalog={catalog}
            locale={locale}
            iconOnly
          />
        </span>
        <button
          type="button"
          class="csim-btn csim-btn--ghost csim-btn--xs"
          data-testid="quick-insert-close"
          onClick={onClose}
        >
          {s.quickInsertClose}
        </button>
      </div>

      {sc.rotationMode === 'opening_cycle' && (
        <div class="csim-popover__cycle-row">
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            data-testid="quick-insert-set-cycle-start"
            onClick={() => {
              const targetMs = Math.max(0, Math.min(sc.durationMs, Math.round(request.worldMs)));
              store.updateScenario((prev) => ({ ...prev, cycleStartWorldMs: targetMs }), true);
              onClose();
            }}
          >
            {s.cycleSplitSetHereBtn} ({(request.worldMs / 1000).toFixed(2)}s)
          </button>
        </div>
      )}

      {loading && <p class="csim-muted csim-subtext">{s.quickInsertLoading}</p>}

      {!loading && probe && (
        <div class="csim-stack csim-stack--tight csim-popover__body">
          {probe.needsSwitch && (
            <div
              class={`csim-callout ${probe.switchAvailable ? '' : 'csim-callout--warn'} csim-subtext`}
              data-testid="quick-insert-switch-hint"
            >
              {probe.switchAvailable
                ? s.quickInsertAutoSwitchHintFmt.replace('{ms}', String(probe.suggestedSwitchMs))
                : s.quickInsertSwitchBlockedFmt
                    .replace(
                      '{reason}',
                      (probe.switchBlockedReason && s.reasons[probe.switchBlockedReason]) ||
                        probe.switchBlockedReason ||
                        '',
                    )
                    .replace('{ms}', String(probe.suggestedSwitchMs))}
            </div>
          )}

          {chainOpt && (
            <button
              type="button"
              class="csim-btn csim-btn--brass csim-btn--sm csim-popover__chain-btn"
              data-testid="quick-insert-chain-switch-btn"
              onClick={() => handlePick(chainOpt, true)}
            >
              ⚡{' '}
              {s.quickInsertChainSwitchBtnFmt
                .replace('{skill}', skillLabel(chainOpt.skillId))
                .replace('{ms}', String(probe.suggestedSwitchMs))}
            </button>
          )}

          <span class="csim-equip-sublabel">
            {s.quickInsertLegalHeading} ({legalActions.length})
          </span>
          {legalActions.length === 0 ? (
            <p class="csim-muted csim-subtext">{s.quickInsertNoLegal}</p>
          ) : (
            <div class="csim-popover__list" data-testid="quick-insert-legal-list">
              {legalActions.map((opt) => {
                const skIcon = resolveSkillIconPath(charEntry, opt.skillId);
                return (
                  <button
                    key={opt.skillId}
                    type="button"
                    class="csim-popover__item"
                    data-testid={`quick-insert-action-${opt.skillId}`}
                    onClick={() => handlePick(opt, false)}
                  >
                    <span class="csim-actor-cell csim-truncate">
                      {skIcon && (
                        <EntityIcon
                          src={skIcon}
                          size={18}
                          fit="contain"
                          monoPlate
                          fallbackText={skillLabel(opt.skillId)}
                        />
                      )}
                      <span class="csim-truncate">{skillLabel(opt.skillId)}</span>
                    </span>
                    <span class="csim-mono csim-muted csim-subtext">
                      {opt.recommendedAnchor.type === 'relative'
                        ? s.quickInsertCancelSnapFmt.replace(
                            '{frame}',
                            String(opt.recommendedAnchor.localFrame),
                          )
                        : `@${opt.earliestLegalMs}ms`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {unavailableActions.length > 0 && (
            <details class="csim-popover__unavail" data-testid="quick-insert-unavailable-details">
              <summary class="csim-equip-sublabel">
                {s.quickInsertUnavailableHeading.replace('{n}', String(unavailableActions.length))}
              </summary>
              <ul class="csim-popover__unavail-list">
                {unavailableActions.map((opt) => {
                  const skIcon = resolveSkillIconPath(charEntry, opt.skillId);
                  return (
                    <li key={opt.skillId}>
                      <span class="csim-actor-cell csim-truncate">
                        {skIcon && (
                          <EntityIcon
                            src={skIcon}
                            size={16}
                            fit="contain"
                            monoPlate
                            fallbackText={skillLabel(opt.skillId)}
                          />
                        )}
                        <span class="csim-truncate">{skillLabel(opt.skillId)}</span>
                      </span>
                      <span class="csim-muted csim-subtext">{formatReason(opt)}</span>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
