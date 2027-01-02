/**
 * Silver Palace Combat Simulator — Live Combat HUD Bar (Phase B2 -> Phase V2)
 *
 * Synchronized with the TimelineCanvas playhead cursor via O(log N) lookup
 * across worker-produced `HudKeyframeSnapshot[]`:
 * - Top status strip: Dual-clock cursor readout, Team Stamina micro-meter, Switch CD,
 *   Shared Reactor tier, and optional Raw Scale debug toggle.
 * - Enemy status strip: Enemy icon / custom-dummy reticle badge, HP & Poise meters,
 *   Weak/Executable/Dead badges, and 7-element resonance chips with color icons + bars.
 * - 4-Actor status grid: Character HUD bust (`team_head`), official element badge & accent border,
 *   Ultimate PermanentLiquid & Personal Reactor gauges, all-21-character official exclusive resource
 *   gauges (`bar` / `pips` / `timer`) with raw-scale hover/debug telemetry, and clickable expandable
 *   Buff chip drawers.
 * - Auto-collapses to a sleek 1-line live strip on mobile (<= 768px) to keep canvas above the fold.
 */

import { useEffect, useState } from 'preact/hooks';
import type { HudActorResourceGauge, HudKeyframeSnapshot } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import { withBase } from '../../../data/paths';
import type { CombatWorkbenchStore } from '../store';
import { ElementBadge, resolveCatalogElement } from '../ui/ElementBadge';
import { EntityIcon } from '../ui/EntityIcon';
import { ResourceGauge } from '../ui/ResourceGauge';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

function findSnapshotAtMs(
  snapshots: readonly HudKeyframeSnapshot[],
  targetMs: number,
): HudKeyframeSnapshot | null {
  if (snapshots.length === 0) return null;
  if (targetMs <= snapshots[0]!.worldMs) return snapshots[0]!;
  const last = snapshots[snapshots.length - 1]!;
  if (targetMs >= last.worldMs) return last;
  let lo = 0;
  let hi = snapshots.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (snapshots[mid]!.worldMs <= targetMs) lo = mid;
    else hi = mid;
  }
  return snapshots[lo]!;
}

function formatRawTelemetry(g: HudActorResourceGauge): string | undefined {
  if (g.rawKey === undefined && g.rawCurrent === undefined) return undefined;
  const key = g.rawKey ?? g.key;
  const cur = g.rawCurrent ?? g.current;
  const curStr = Math.abs(cur - Math.round(cur)) < 0.05 ? String(Math.round(cur)) : cur.toFixed(1);
  if (g.rawMax !== undefined) {
    const maxStr =
      Math.abs(g.rawMax - Math.round(g.rawMax)) < 0.05 ? String(Math.round(g.rawMax)) : g.rawMax.toFixed(1);
    return `${key}: ${curStr}/${maxStr}`;
  }
  return `${key}: ${curStr}`;
}

function DummyTargetReticle() {
  return (
    <span class="csim-hud-dummy-badge" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
        <circle cx="12" cy="12" r="8" />
        <circle cx="12" cy="12" r="3.5" />
        <line x1="12" y1="2" x2="12" y2="6" />
        <line x1="12" y1="18" x2="12" y2="22" />
        <line x1="2" y1="12" x2="6" y2="12" />
        <line x1="18" y1="12" x2="22" y2="12" />
      </svg>
    </span>
  );
}

export function CombatHudBar({ store, catalog }: Props) {
  const [expanded, setExpanded] = useState<boolean>(
    () => (typeof window === 'undefined' ? true : window.innerWidth > 768),
  );
  const [showRawDebug, setShowRawDebug] = useState<boolean>(false);
  const [openBuffActors, setOpenBuffActors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let prevMobile = window.innerWidth <= 768;
    const onResize = () => {
      const nextMobile = window.innerWidth <= 768;
      if (nextMobile !== prevMobile) {
        prevMobile = nextMobile;
        setExpanded(!nextMobile);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const locale = store.locale.value;
  const isZhLike = locale === 'zh' || locale === 'zhtw';
  const cursorMs = store.cursorWorldMs.value;
  const pinned = store.cursorPinned.value;

  if (!sc || !res || res.status !== 'ok' || !res.hudSnapshots || res.hudSnapshots.length === 0) {
    return null;
  }

  const targetMs = cursorMs !== null ? cursorMs : res.metrics.finalWorldMs;
  const snap = findSnapshotAtMs(res.hudSnapshots, targetMs);
  if (!snap) return null;

  const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
  const enemyEntry = catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId);
  const enemyName = enemyEntry?.names[locale] ?? sc.enemy.enemyId;

  const hpPct =
    snap.enemy.maxHp > 0 ? Math.max(0, Math.min(100, (snap.enemy.hp / snap.enemy.maxHp) * 100)) : 0;
  const stunPct =
    snap.enemy.maxStun > 0
      ? Math.max(0, Math.min(100, (snap.enemy.stun / snap.enemy.maxStun) * 100))
      : 0;
  const staminaPct =
    snap.maxTeamStamina > 0
      ? Math.max(0, Math.min(100, (snap.teamStamina / snap.maxTeamStamina) * 100))
      : 0;

  const fallbackElemLabel = (el: string): string => {
    switch (el) {
      case 'Fire': return s.resElemFire;
      case 'Ice': return s.resElemIce;
      case 'Thunder': return s.resElemThunder;
      case 'Gravity': return s.resElemGravity;
      case 'Radiation': return s.resElemRadiation;
      case 'Silver': return s.resElemSilver;
      case 'BlackIron': return s.resElemBlackIron;
      default: return el;
    }
  };

  const toggleActorBuffs = (cid: string) => {
    setOpenBuffActors((prev) => ({ ...prev, [cid]: !prev[cid] }));
  };

  const allResThresholds = new Map<string, number>();
  for (let i = 0; i < res.hudSnapshots.length; i++) {
    const rg = res.hudSnapshots[i]!.enemy.resonanceGauges;
    for (const [el, g] of Object.entries(rg)) {
      if (!allResThresholds.has(el)) allResThresholds.set(el, g.threshold);
    }
  }
  const resEntries: Array<[string, { readonly current: number; readonly threshold: number }]> = [];
  for (const [el, defaultThr] of allResThresholds) {
    resEntries.push([el, snap.enemy.resonanceGauges[el] ?? { current: 0, threshold: defaultThr }]);
  }
  const enemyRarity = enemyEntry?.isBoss ? 5 : enemyEntry?.monsterType === 'Elite' ? 4 : 3;

  return (
    <section
      class={`csim-card csim-hud-bar ${expanded ? '' : 'is-compact'}`}
      aria-label={s.hudHeading}
      data-testid="combat-hud-bar"
    >
      <div class="csim-hud-bar__top">
        <div class="csim-row-gap csim-hud-bar__primary">
          <span class="csim-section-label">{s.hudHeading}</span>
          <span class="csim-badge csim-badge--brass csim-mono" data-testid="hud-cursor-readout">
            {s.hudCursorTimeFmt
              .replace('{world}', (snap.worldMs / 1000).toFixed(2))
              .replace('{combat}', (snap.combatMs / 1000).toFixed(2))}
          </span>
          {pinned && <span class="csim-badge csim-badge--ok">{s.hudCursorPinnedTag}</span>}
          {cursorMs !== null && (
            <button
              type="button"
              class="csim-btn csim-btn--ghost csim-btn--xs"
              data-testid="hud-cursor-reset-btn"
              onClick={() => {
                store.cursorWorldMs.value = null;
                store.cursorPinned.value = false;
              }}
            >
              {s.hudCursorResetBtn}
            </button>
          )}
        </div>
        <div class="csim-row-gap csim-hud-bar__meta csim-mono csim-subtext">
          {!expanded ? (
            <span class="csim-badge csim-truncate">
              {s.hudCompactHpFmt
                .replace('{pct}', hpPct.toFixed(0))
                .replace('{actor}', charById.get(snap.activeCharacterId)?.names[locale] ?? snap.activeCharacterId)}
            </span>
          ) : (
            <>
              <span class="csim-badge csim-hud-stamina-chip" data-testid="hud-team-stamina">
                <span>
                  {s.hudTeamStaminaFmt
                    .replace('{cur}', String(Math.round(snap.teamStamina)))
                    .replace('{max}', String(Math.round(snap.maxTeamStamina)))}
                </span>
                <span class="csim-hud-stamina-track" aria-hidden="true">
                  <span class="csim-hud-stamina-fill" style={{ width: `${staminaPct}%`, display: 'block' }} />
                </span>
              </span>
              <span
                class={`csim-badge ${snap.switchCdRemainingMs > 0 ? 'csim-badge--warn' : 'csim-badge--ok'}`}
                data-testid="hud-switch-cd"
              >
                {snap.switchCdRemainingMs > 0
                  ? s.hudSwitchCdFmt.replace('{ms}', String(snap.switchCdRemainingMs))
                  : s.hudSwitchReady}
              </span>
              {snap.sharedReactorEnergy !== undefined && (
                <span class="csim-badge csim-badge--brass" data-testid="hud-shared-reactor">
                  {s.hudSharedReactorFmt
                    .replace('{val}', snap.sharedReactorEnergy.toFixed(1))
                    .replace('{tier}', String(snap.sharedReactorTier ?? 1))}
                </span>
              )}
              <button
                type="button"
                class={`csim-hud-debug-btn ${showRawDebug ? 'is-active' : ''}`}
                aria-pressed={showRawDebug}
                title={s.hudRawScaleHint}
                data-testid="hud-raw-debug-toggle"
                onClick={() => setShowRawDebug((v) => !v)}
              >
                {s.hudRawScaleToggle}
              </button>
            </>
          )}
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            aria-expanded={expanded}
            data-testid="hud-expand-toggle"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? '▴' : '▾'}
          </button>
        </div>
      </div>

      {expanded && (
        <>
          {/* Enemy Status Strip */}
          <div class="csim-hud-enemy" data-testid="hud-enemy-strip">
            {enemyEntry?.isCustomDummy || !enemyEntry?.icon ? (
              <DummyTargetReticle />
            ) : (
              <EntityIcon
                src={enemyEntry.icon}
                alt={enemyName}
                size={40}
                rarity={enemyRarity}
                fallbackText={enemyName}
              />
            )}
            <div class="csim-hud-enemy__body">
              <div class="csim-hud-enemy__head">
                <strong class="csim-truncate">{enemyName}</strong>
                <div class="csim-row-gap csim-wrap">
                  {snap.enemy.isDead && (
                    <span class="csim-badge csim-badge--crimson">{s.hudEnemyDead}</span>
                  )}
                  {snap.enemy.isWeak && !snap.enemy.isDead && (
                    <span class="csim-badge csim-badge--ok csim-mono">
                      {s.hudEnemyWeakRemainFmt.replace(
                        '{sec}',
                        (snap.enemy.weakRemainingMs / 1000).toFixed(2),
                      )}
                    </span>
                  )}
                  {snap.enemy.canExecute && (
                    <span class="csim-badge csim-badge--brass">{s.hudEnemyExecutable}</span>
                  )}
                </div>
              </div>
              <div class="csim-hud-bars-grid">
                <div class="csim-hud-meter">
                  <div class="csim-hud-meter__label csim-mono">
                    <span>
                      {s.hudEnemyHpFmt
                        .replace('{hp}', snap.enemy.hp.toLocaleString())
                        .replace('{max}', snap.enemy.maxHp.toLocaleString())}
                    </span>
                    <span>{hpPct.toFixed(1)}%</span>
                  </div>
                  <div class="csim-meter-track">
                    <div class="csim-meter-fill csim-meter-fill--hp" style={{ width: `${hpPct}%` }} />
                  </div>
                </div>
                <div class="csim-hud-meter">
                  <div class="csim-hud-meter__label csim-mono">
                    <span>
                      {s.hudEnemyStunFmt
                        .replace('{cur}', String(Math.round(snap.enemy.stun)))
                        .replace('{max}', String(Math.round(snap.enemy.maxStun)))}
                    </span>
                    <span>{stunPct.toFixed(0)}%</span>
                  </div>
                  <div class="csim-meter-track">
                    <div
                      class={`csim-meter-fill ${snap.enemy.isWeak ? 'csim-meter-fill--weak' : 'csim-meter-fill--stun'}`}
                      style={{ width: `${snap.enemy.isWeak ? 100 : stunPct}%` }}
                    />
                  </div>
                </div>
              </div>
              {resEntries.length > 0 && (
                <div class="csim-hud-res-pills csim-mono">
                  {resEntries.map(([el, g]) => {
                    const pct = g.threshold > 0 ? Math.min(100, (g.current / g.threshold) * 100) : 0;
                    const elDef = resolveCatalogElement(catalog, undefined, el);
                    const elName = elDef ? elDef.names[locale] || elDef.names.en || elDef.names.zh : fallbackElemLabel(el);
                    const elIcon = elDef?.colorIcon ? withBase(elDef.colorIcon) : elDef?.icon ? withBase(elDef.icon) : null;
                    const elemCls = elDef ? `csim-elem-${elDef.id}` : '';
                    return (
                      <span
                        key={el}
                        class={`csim-hud-res-chip ${elemCls}`.trim()}
                        title={`${elName} ${Math.round(g.current)}/${g.threshold} (${pct.toFixed(0)}%)`}
                      >
                        <span class="csim-hud-res-chip__top">
                          <span class="csim-hud-res-chip__name">
                            {elIcon && <img src={elIcon} alt="" width={13} height={13} loading="lazy" decoding="async" />}
                            <span>{elName}</span>
                          </span>
                          <span class="csim-hud-res-chip__val">
                            {Math.round(g.current)}/{g.threshold} ({pct.toFixed(0)}%)
                          </span>
                        </span>
                        <span class="csim-hud-res-chip__bar" aria-hidden="true">
                          <span class="csim-hud-res-chip__fill" style={{ width: `${pct}%`, display: 'block' }} />
                        </span>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 4-Actor Status Grid */}
          <div class="csim-hud-actors-grid" data-testid="hud-actors-grid">
            {sc.roster.map((m) => {
              const aSnap = snap.actors[m.characterId];
              if (!aSnap) return null;
              const isFront = snap.activeCharacterId === m.characterId;
              const cEntry = charById.get(m.characterId);
              const charName = cEntry?.names[locale] ?? m.characterId;
              const elemId = cEntry?.elementId;
              const elemAccent = elemId ? `var(--elem-${elemId})` : undefined;
              const ultPct =
                aSnap.ultimateCostLiquid > 0
                  ? Math.min(100, (aSnap.permanentLiquid / aSnap.ultimateCostLiquid) * 100)
                  : 0;
              const ultReady =
                aSnap.ultimateCostLiquid > 0 && aSnap.permanentLiquid >= aSnap.ultimateCostLiquid - 0.01;
              const reactPct = Math.min(100, aSnap.personalReactor);

              const resMetaList = catalog.characterResources?.[m.characterId] ?? [];
              const resMetaById = new Map(resMetaList.map((r) => [r.id, r]));
              const visibleGauges = aSnap.ammo.filter((g) => showRawDebug || !g.isInternal);

              const buffItems =
                aSnap.activeBuffs && aSnap.activeBuffs.length > 0
                  ? aSnap.activeBuffs
                  : aSnap.activeBuffIds.map((bid) => ({ buffId: bid, stacks: 1, remainingSec: -1 }));
              const buffsOpen = Boolean(openBuffActors[m.characterId]);

              return (
                <div
                  key={m.characterId}
                  class={`csim-hud-actor ${elemId ? `csim-elem-${elemId}` : ''} ${isFront ? 'is-front' : ''}`.trim()}
                  data-testid={`hud-actor-${m.characterId}`}
                >
                  <div class="csim-hud-actor__head">
                    <div class="csim-hud-actor__ident">
                      <EntityIcon
                        src={cEntry?.hudBust ?? cEntry?.avatar}
                        alt={charName}
                        size={34}
                        rarity={cEntry?.rarity}
                        fallbackText={charName}
                      />
                      <div class="csim-hud-actor__title">
                        <strong class="csim-truncate">{charName}</strong>
                        {elemId !== undefined && (
                          <ElementBadge elementId={elemId} catalog={catalog} locale={locale} iconOnly />
                        )}
                      </div>
                    </div>
                    <div class="csim-hud-actor__badges">
                      {isFront && <span class="csim-badge csim-badge--brass">{s.hudFrontBadge}</span>}
                      {buffItems.length > 0 && (
                        <button
                          type="button"
                          class="csim-hud-buff-btn"
                          aria-expanded={buffsOpen}
                          title={s.hudBuffExpandTitle}
                          data-testid={`hud-buff-btn-${m.characterId}`}
                          onClick={() => toggleActorBuffs(m.characterId)}
                        >
                          <span>{s.hudBuffCountFmt.replace('{n}', String(buffItems.length))}</span>
                          <span aria-hidden="true">{buffsOpen ? '▴' : '▾'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div class="csim-hud-actor__bars csim-mono">
                    <div class="csim-hud-mini-bar">
                      <div class="csim-hud-mini-bar__head">
                        <span>{s.hudUltLabel}</span>
                        <span class="csim-hud-mini-bar__val">
                          {Math.round(aSnap.permanentLiquid)}/{aSnap.ultimateCostLiquid}
                        </span>
                      </div>
                      <div class="csim-meter-track csim-meter-track--sm">
                        <div
                          class={`csim-meter-fill ${ultReady ? 'csim-meter-fill--ult-ready' : 'csim-meter-fill--ult'}`}
                          style={{ width: `${ultPct}%` }}
                        />
                      </div>
                    </div>
                    {snap.sharedReactorEnergy === undefined && (
                      <div class="csim-hud-mini-bar">
                        <div class="csim-hud-mini-bar__head">
                          <span>{s.hudReactorLabel}</span>
                          <span class="csim-hud-mini-bar__val">{Math.round(aSnap.personalReactor)}/100</span>
                        </div>
                        <div class="csim-meter-track csim-meter-track--sm">
                          <div
                            class={`csim-meter-fill ${aSnap.personalReactor >= 100 ? 'csim-meter-fill--ready' : 'csim-meter-fill--reactor'}`}
                            style={{ width: `${reactPct}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {visibleGauges.length > 0 && (
                    <div class="csim-hud-resources" data-testid={`hud-resources-${m.characterId}`}>
                      {visibleGauges.map((g) => {
                        const meta = resMetaById.get(g.key);
                        const label = meta
                          ? meta.names[locale] || meta.names.en || meta.names.zh
                          : g.key;
                        const mode = g.displayMode ?? meta?.displayMode ?? 'bar';
                        const unit = g.unit ?? meta?.unit;
                        const thresholds = g.thresholds ?? meta?.thresholds;
                        const rawStr = formatRawTelemetry(g);
                        const tooltip = rawStr ? `${label} (${rawStr})` : label;
                        return (
                          <ResourceGauge
                            key={g.key}
                            label={label}
                            current={g.current}
                            max={g.max ?? meta?.displayMax}
                            displayMode={mode}
                            unit={unit}
                            thresholds={thresholds}
                            accentColor={mode === 'timer' ? undefined : elemAccent}
                            debugText={rawStr}
                            showDebug={showRawDebug}
                            isInternal={Boolean(g.isInternal)}
                            internalBadge={s.hudInternalTag}
                            title={tooltip}
                          />
                        );
                      })}
                    </div>
                  )}

                  {buffsOpen && buffItems.length > 0 && (
                    <div class="csim-hud-buff-drawer" data-testid={`hud-buff-drawer-${m.characterId}`}>
                      {buffItems.map((b) => {
                        const lbl = catalog.buffLabels?.[String(b.buffId)];
                        const name = lbl ? (isZhLike ? lbl.zh : lbl.en) : `#${b.buffId}`;
                        const durText =
                          b.remainingSec < 0 ? s.hudBuffPermanent : `${b.remainingSec.toFixed(1)}s`;
                        const stackText = b.stacks > 1 ? `×${b.stacks} ` : '';
                        return (
                          <span
                            key={b.buffId}
                            class="csim-hud-buff-chip"
                            title={`${name} (#${b.buffId}) · ${stackText}${durText}`}
                          >
                            <span class="csim-hud-buff-chip__name">{name}</span>
                            <span class="csim-hud-buff-chip__meta">
                              {stackText}
                              {durText}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
