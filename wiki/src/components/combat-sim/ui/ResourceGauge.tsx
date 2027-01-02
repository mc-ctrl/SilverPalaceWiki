/**
 * Silver Palace Combat Simulator — Multi-Mode Exclusive Character Resource Gauge (Phase V1/V2)
 *
 * Supports three player-readable visual forms aligned with in-game mechanics:
 * - `bar`: continuous meter with optional stage threshold ticks (e.g. Chainsaw Speed 40/80)
 * - `pips`: discrete ammo/petals/bubbles/batteries segments (supports partial fill)
 * - `timer`: active transformation / rhythm countdown bar
 * Optional hover tooltip & inline debug subtitle expose raw engine depot values.
 */

import type { SimResourceDisplayMode } from '../../../data/combatSimCatalog';

export interface ResourceGaugeProps {
  readonly label: string;
  readonly current: number;
  readonly max?: number;
  readonly displayMode?: SimResourceDisplayMode;
  readonly unit?: string;
  readonly thresholds?: readonly number[];
  readonly accentColor?: string;
  readonly debugText?: string;
  readonly showDebug?: boolean;
  readonly isInternal?: boolean;
  readonly internalBadge?: string;
  readonly title?: string;
}

function formatGaugeNum(val: number, unit?: string): string {
  const rounded = Math.abs(val - Math.round(val)) < 0.05 ? String(Math.round(val)) : val.toFixed(1);
  return unit ? `${rounded}${unit}` : rounded;
}

export function ResourceGauge({
  label,
  current,
  max,
  displayMode = 'bar',
  unit,
  thresholds,
  accentColor,
  debugText,
  showDebug = false,
  isInternal = false,
  internalBadge,
  title,
}: ResourceGaugeProps) {
  const safeCur = Number.isFinite(current) ? Math.max(0, current) : 0;
  const hasMax = typeof max === 'number' && Number.isFinite(max) && max > 0;
  const pct = hasMax ? Math.max(0, Math.min(100, (safeCur / max!) * 100)) : 0;
  const valText = hasMax
    ? `${formatGaugeNum(safeCur, unit)}/${formatGaugeNum(max!, unit)}`
    : formatGaugeNum(safeCur, unit);
  const styleVar = accentColor ? ({ '--csim-gauge-color': accentColor } as Record<string, string>) : undefined;
  const pipCount = displayMode === 'pips' && hasMax ? Math.max(1, Math.min(12, Math.round(max!))) : 0;

  return (
    <div
      class={`csim-res-gauge ${displayMode === 'timer' ? 'is-timer' : ''} ${isInternal ? 'is-internal' : ''}`.trim()}
      style={styleVar}
      title={title ?? debugText ?? `${label}: ${valText}`}
    >
      <div class="csim-res-gauge__head">
        <span class="csim-res-gauge__name">
          {label}
          {isInternal && internalBadge && (
            <span class="csim-res-gauge__int-tag">{internalBadge}</span>
          )}
        </span>
        <span class="csim-res-gauge__val">{valText}</span>
      </div>

      {displayMode === 'pips' && pipCount > 0 ? (
        <div class="csim-res-gauge__pips" aria-hidden="true">
          {Array.from({ length: pipCount }, (_, idx) => {
            const fillPct = Math.max(0, Math.min(1, safeCur - idx)) * 100;
            return (
              <span key={idx} class="csim-res-gauge__pip">
                {fillPct > 0 && (
                  <span class="csim-res-gauge__pip-fill" style={{ width: `${fillPct}%`, display: 'block' }} />
                )}
              </span>
            );
          })}
        </div>
      ) : hasMax ? (
        <div class="csim-res-gauge__track" aria-hidden="true">
          <div class="csim-res-gauge__fill" style={{ width: `${pct}%` }} />
          {thresholds?.map((th) => {
            const leftPct = (th / max!) * 100;
            if (leftPct <= 0 || leftPct >= 100) return null;
            return (
              <span
                key={th}
                class="csim-res-gauge__tick"
                style={{ left: `${leftPct}%` }}
              />
            );
          })}
        </div>
      ) : null}

      {showDebug && debugText && <span class="csim-res-gauge__debug">{debugText}</span>}
    </div>
  );
}
