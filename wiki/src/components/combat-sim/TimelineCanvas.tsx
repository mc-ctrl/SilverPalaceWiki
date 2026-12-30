/**
 * Silver Palace Combat Simulator — Horological Canvas2D Multi-Track Viewport (P5)
 *
 * Features:
 * - DPR-aware sharp rendering synchronized with Dark Obsidian & Light Vellum tokens
 * - 60 FPS wheel zoom (cursor-anchored) + background drag pan + Fit button
 * - Drag-to-retime command bars (relative local frame or world ms) with Undo commit on pointerup
 * - Keyboard ←/→ (±1f) & Shift+←/→ (±10f) micro-nudging on focused canvas
 * - Draws actor cast bars, hatched cancel windows, hit diamond pips, rejection pins,
 *   coaxial off-field stripes, parent->child Bezier anchor arcs, enemy 30001 yellow warning/hit,
 *   Clock 1 buff spans, and Transferable Float64Array cumulative damage & team shield curves.
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { CombatScenario, TimelineBuffSpan, TimelineCastBar } from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from './store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

interface HitBox {
  readonly cmdId: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly bar: TimelineCastBar;
}

interface BuffHitBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly span: TimelineBuffSpan;
}

const LEFT_GUTTER = 128;
const RULER_H = 30;
const ACTOR_LANE_H = 52;
const SUMMON_LANE_H = 40;
const ENEMY_LANE_H = 44;
const BUFF_MIN_LANE_H = 36;
const BUFF_ROW_STEP = 15;
const CURVE_LANE_H = 88;
const PAD_BOTTOM = 12;

/** Pixel-accurate text truncation with ellipsis (avoids horizontal CJK squishing from fillText maxWidth). */
function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (!text || maxWidth <= 10) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ellipsis = '…';
  const ellipsisW = ctx.measureText(ellipsis).width;
  if (ellipsisW >= maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(text.slice(0, mid)).width + ellipsisW <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? `${text.slice(0, lo)}${ellipsis}` : '';
}

function findArrayPeak(arr: Float64Array, count: number): number {
  let peak = 0;
  const n = Math.min(count, arr.length);
  for (let i = 0; i < n; i++) {
    const v = arr[i]!;
    if (v > peak) peak = v;
  }
  return peak;
}

function findNearestSampleIndex(timeMs: Float64Array, count: number, targetMs: number): number {
  if (count <= 0) return -1;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (timeMs[mid]! < targetMs) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(timeMs[lo - 1]! - targetMs) < Math.abs(timeMs[lo]! - targetMs)) {
    return lo - 1;
  }
  return lo;
}

interface Palette {
  bg: string;
  gutterBg: string;
  laneAlt: string;
  lineSubtle: string;
  lineStrong: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  brass: string;
  brassFill: string;
  silver: string;
  silverFill: string;
  teal: string;
  tealFill: string;
  crimson: string;
  crimsonFill: string;
  amber: string;
  amberFill: string;
  purple: string;
  purpleFill: string;
  selectionRing: string;
}

function getPalette(isLight: boolean): Palette {
  if (isLight) {
    return {
      bg: '#faf8f4',
      gutterBg: '#efeae0',
      laneAlt: 'rgba(142, 106, 44, 0.04)',
      lineSubtle: '#ddd6c9',
      lineStrong: '#c7beb0',
      inkPrimary: '#1c1a17',
      inkSecondary: '#554f46',
      inkMuted: '#7d7569',
      brass: '#8e6a2c',
      brassFill: 'rgba(142, 106, 44, 0.22)',
      silver: '#4e5861',
      silverFill: 'rgba(78, 88, 97, 0.2)',
      teal: '#1f7a80',
      tealFill: 'rgba(31, 122, 128, 0.2)',
      crimson: '#992b2b',
      crimsonFill: 'rgba(153, 43, 43, 0.18)',
      amber: '#a6740e',
      amberFill: 'rgba(182, 130, 18, 0.24)',
      purple: '#6b4996',
      purpleFill: 'rgba(107, 73, 150, 0.18)',
      selectionRing: '#1c1a17',
    };
  }
  return {
    bg: '#141210',
    gutterBg: '#191714',
    laneAlt: 'rgba(199, 162, 98, 0.03)',
    lineSubtle: '#26221d',
    lineStrong: '#3a342c',
    inkPrimary: '#ede8df',
    inkSecondary: '#aba294',
    inkMuted: '#766e63',
    brass: '#c7a262',
    brassFill: 'rgba(199, 162, 98, 0.24)',
    silver: '#c8cdd1',
    silverFill: 'rgba(200, 205, 209, 0.2)',
    teal: '#39b3bc',
    tealFill: 'rgba(44, 150, 158, 0.24)',
    crimson: '#d45757',
    crimsonFill: 'rgba(181, 61, 61, 0.24)',
    amber: '#ecc260',
    amberFill: 'rgba(236, 194, 96, 0.22)',
    purple: '#b894e6',
    purpleFill: 'rgba(184, 148, 230, 0.2)',
    selectionRing: '#f5efe4',
  };
}

export function TimelineCanvas({ store, catalog }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitBoxesRef = useRef<HitBox[]>([]);
  const buffHitBoxesRef = useRef<BuffHitBox[]>([]);

  const [viewportWidth, setViewportWidth] = useState(820);
  const [viewStartMs, setViewStartMs] = useState(0);
  const [viewSpanMs, setViewSpanMs] = useState(3400);
  const [hoverCrosshairMs, setHoverCrosshairMs] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; text: string } | null>(null);

  const dragRef = useRef<
    | {
        mode: 'pan';
        startX: number;
        origStartMs: number;
      }
    | {
        mode: 'cmd';
        cmdId: string;
        startX: number;
        origScenario: CombatScenario;
        origAnchorVal: number;
        anchorType: 'world' | 'relative';
        didMove: boolean;
      }
    | null
  >(null);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const selCmdId = store.selectedCommandId.value;
  const locale = store.locale.value;
  const isLight = store.theme.value === 'light';

  const durationMs = sc?.durationMs ?? 3200;
  const roster = sc?.roster ?? [];
  const hasSummons = (res?.timeline.summonSpans?.length ?? 0) > 0;

  // Greedy multi-row interval packing for Clock-1 Buff spans (eliminates overlapping bars)
  const packedBuffs = useMemo(() => {
    const spans = res?.timeline.buffSpans ?? [];
    if (spans.length === 0) {
      return { items: [] as { span: TimelineBuffSpan; row: number }[], rowCount: 1 };
    }
    const sorted = [...spans].sort((a, b) => a.startMs - b.startMs || b.endMs - a.endMs);
    const rowEnds: number[] = [];
    const items: { span: TimelineBuffSpan; row: number }[] = [];
    const MAX_ROWS = 8;
    for (const span of sorted) {
      let row = -1;
      for (let r = 0; r < rowEnds.length; r++) {
        if (span.startMs >= rowEnds[r]! - 0.5) {
          row = r;
          break;
        }
      }
      if (row === -1) {
        if (rowEnds.length < MAX_ROWS) {
          row = rowEnds.length;
          rowEnds.push(span.endMs);
        } else {
          // Place on row that finishes earliest
          let best = 0;
          for (let r = 1; r < rowEnds.length; r++) {
            if (rowEnds[r]! < rowEnds[best]!) best = r;
          }
          row = best;
          rowEnds[row] = Math.max(rowEnds[row]!, span.endMs);
        }
      } else {
        rowEnds[row] = span.endMs;
      }
      items.push({ span, row });
    }
    return { items, rowCount: Math.max(1, rowEnds.length) };
  }, [res?.timeline.buffSpans]);

  const buffLaneH = Math.max(BUFF_MIN_LANE_H, 12 + packedBuffs.rowCount * BUFF_ROW_STEP);
  const totalCanvasH =
    RULER_H +
    Math.max(1, roster.length) * ACTOR_LANE_H +
    (hasSummons ? SUMMON_LANE_H : 0) +
    ENEMY_LANE_H +
    buffLaneH +
    CURVE_LANE_H +
    PAD_BOTTOM;

  // Auto-fit span when preset / duration changes drastically
  const lastDurRef = useRef<number>(durationMs);
  useEffect(() => {
    if (Math.abs(lastDurRef.current - durationMs) > 10) {
      lastDurRef.current = durationMs;
      setViewStartMs(0);
      setViewSpanMs(Math.max(600, durationMs * 1.06));
    }
  }, [durationMs]);

  // Measure container width with ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 820);
      if (w > 200) setViewportWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotW = Math.max(120, viewportWidth - LEFT_GUTTER - 12);
  const msToX = (ms: number): number => LEFT_GUTTER + ((ms - viewStartMs) / viewSpanMs) * plotW;
  const dxToMs = (dx: number): number => (dx / plotW) * viewSpanMs;

  const charName = (cid: string): string => {
    const entry = catalog.characters.find((c) => c.characterId === cid);
    return entry?.names[locale] ?? `#${cid}`;
  };
  const skillShort = (cid: string, skillId: string): string => {
    const entry = catalog.characters.find((c) => c.characterId === cid);
    const opt = entry?.skills.find((sk) => sk.skillId === skillId);
    if (!opt) return skillId;
    const raw = locale === 'zh' ? opt.labels.zh : opt.labels.en;
    return raw.replace(/\s*\([^)]+\)$/, '');
  };
  const buffDisplayText = (buffId: number, maxStacks: number): string => {
    const meta = catalog.buffLabels?.[String(buffId)];
    const base = meta
      ? locale === 'zh'
        ? meta.zh
        : meta.en
      : `#${buffId} ${s.buffCanvasPendingShort}`;
    return maxStacks > 1 ? `${base} ×${maxStacks}` : base;
  };

  // Render Canvas2D
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    canvas.width = Math.floor(viewportWidth * dpr);
    canvas.height = Math.floor(totalCanvasH * dpr);
    canvas.style.width = `${viewportWidth}px`;
    canvas.style.height = `${totalCanvasH}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pal = getPalette(isLight);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, viewportWidth, totalCanvasH);

    // Gutter background
    ctx.fillStyle = pal.gutterBg;
    ctx.fillRect(0, 0, LEFT_GUTTER, totalCanvasH);

    // Compute ruler tick spacing
    const targetTicks = Math.max(4, Math.floor(plotW / 95));
    const rawStep = viewSpanMs / targetTicks;
    const niceSteps = [50, 100, 200, 250, 500, 1000, 2000, 5000, 10000];
    const majorStepMs = niceSteps.find((st) => st >= rawStep) ?? 10000;
    const minorStepMs = majorStepMs / 5;
    const fps = sc?.fps ?? 60;

    // Grid lines & Ruler ticks
    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT_GUTTER, 0, plotW + 12, totalCanvasH);
    ctx.clip();

    const firstMinor = Math.floor(viewStartMs / minorStepMs) * minorStepMs;
    for (let t = firstMinor; t <= viewStartMs + viewSpanMs + minorStepMs; t += minorStepMs) {
      if (t < 0) continue;
      const x = Math.round(msToX(t)) + 0.5;
      const isMajor = Math.abs(t % majorStepMs) < 0.01 || Math.abs((t % majorStepMs) - majorStepMs) < 0.01;
      ctx.strokeStyle = isMajor ? pal.lineStrong : pal.lineSubtle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, isMajor ? 0 : RULER_H - 6);
      ctx.lineTo(x, totalCanvasH);
      ctx.stroke();

      if (isMajor) {
        const frameNum = Math.round((t / 1000) * fps);
        ctx.fillStyle = pal.inkSecondary;
        ctx.font = '500 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillText(`${(t / 1000).toFixed(t % 1000 === 0 ? 1 : 2)}s`, x + 4, 12);
        ctx.fillStyle = pal.inkMuted;
        ctx.font = '400 9px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillText(`F${frameNum}`, x + 4, 24);
      }
    }

    // Duration boundary line
    const durX = Math.round(msToX(durationMs)) + 0.5;
    ctx.strokeStyle = pal.brass;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(durX, RULER_H);
    ctx.lineTo(durX, totalCanvasH);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Horizontal lane dividers & labels
    let yCursor = RULER_H;
    const actorLaneY = new Map<string, number>();

    const drawLaneHeader = (
      label: string,
      sub: string,
      y: number,
      h: number,
      alt: boolean,
      accentColor?: string,
    ) => {
      if (alt) {
        ctx.fillStyle = pal.laneAlt;
        ctx.fillRect(LEFT_GUTTER, y, plotW + 12, h);
      }
      if (accentColor) {
        ctx.fillStyle = accentColor;
        ctx.fillRect(0, y + 4, 3, Math.max(8, h - 8));
      }
      ctx.strokeStyle = pal.lineSubtle;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(viewportWidth, y + 0.5);
      ctx.stroke();

      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '600 11px "Inter Variable", system-ui, sans-serif';
      ctx.fillText(truncateCanvasText(ctx, label, LEFT_GUTTER - 18), 10, y + 19);
      if (sub) {
        ctx.fillStyle = pal.inkMuted;
        ctx.font = '400 10px "IBM Plex Mono", ui-monospace, monospace';
        ctx.fillText(truncateCanvasText(ctx, sub, LEFT_GUTTER - 18), 10, y + 34);
      }
    };

    const slotColors = [
      { stroke: pal.brass, fill: pal.brassFill },
      { stroke: pal.silver, fill: pal.silverFill },
      { stroke: pal.teal, fill: pal.tealFill },
      { stroke: pal.purple, fill: pal.purpleFill },
    ] as const;
    const actorColorById = new Map<string, { stroke: string; fill: string }>();

    const rosterToDraw = roster.length > 0 ? roster : [{ characterId: '1001', level: 80, constellation: 0, skillLevels: {} }];
    rosterToDraw.forEach((m, idx) => {
      const col = slotColors[idx % slotColors.length]!;
      actorColorById.set(m.characterId, col);
      actorLaneY.set(m.characterId, yCursor);
      drawLaneHeader(
        charName(m.characterId),
        `C${m.constellation} · Lv.${m.level}`,
        yCursor,
        ACTOR_LANE_H,
        idx % 2 === 1,
        col.stroke,
      );
      yCursor += ACTOR_LANE_H;
    });

    const summonY = hasSummons ? yCursor : -1;
    if (hasSummons) {
      drawLaneHeader(
        s.laneSummons,
        `${res?.summonStats?.totalSpawned ?? 0} × ${res?.summonStats?.totalTicks ?? 0}`,
        summonY,
        SUMMON_LANE_H,
        true,
      );
      yCursor += SUMMON_LANE_H;
    }

    const enemyY = yCursor;
    const slotCount = 1 + (sc?.extraTargets?.length ?? 0);
    const activeEnemyEntry = sc
      ? catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId)
      : undefined;
    const enemyLaneTitle = activeEnemyEntry?.names[locale] ?? s.laneEnemy;
    drawLaneHeader(
      slotCount > 1 ? `${enemyLaneTitle} (×${slotCount})` : enemyLaneTitle,
      sc?.enemy.scenarioKey ?? 'default',
      enemyY,
      ENEMY_LANE_H,
      false,
    );
    yCursor += ENEMY_LANE_H;

    const buffY = yCursor;
    drawLaneHeader(s.laneBuffs, s.laneBuffsSub, buffY, buffLaneH, true);
    yCursor += buffLaneH;

    const curveY = yCursor;
    drawLaneHeader(s.laneTelemetry, s.laneTelemetrySub, curveY, CURVE_LANE_H, false);

    // Gutter separator rule
    ctx.strokeStyle = pal.lineStrong;
    ctx.beginPath();
    ctx.moveTo(LEFT_GUTTER + 0.5, 0);
    ctx.lineTo(LEFT_GUTTER + 0.5, totalCanvasH);
    ctx.stroke();

    // Ruler bottom hairline
    ctx.beginPath();
    ctx.moveTo(0, RULER_H + 0.5);
    ctx.lineTo(viewportWidth, RULER_H + 0.5);
    ctx.stroke();

    const boxes: HitBox[] = [];
    const bBoxes: BuffHitBox[] = [];
    if (!res) {
      hitBoxesRef.current = boxes;
      buffHitBoxesRef.current = bBoxes;
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(LEFT_GUTTER + 1, RULER_H, plotW + 10, totalCanvasH - RULER_H);
    ctx.clip();

    const timeline = res.timeline;

    // 1. Switch cutlines across actor lanes
    for (const sw of timeline.switches) {
      const sx = Math.round(msToX(sw.worldMs)) + 0.5;
      ctx.strokeStyle = sw.rejected ? pal.crimson : sw.coaxial ? pal.silver : pal.brass;
      ctx.lineWidth = sw.rejected ? 1.5 : 1.25;
      ctx.setLineDash(sw.coaxial ? [5, 3] : [2, 2]);
      ctx.beginPath();
      ctx.moveTo(sx, RULER_H);
      ctx.lineTo(sx, enemyY);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Actor Command & Cast Bars
    const barAnchorPoint = new Map<string, { x: number; y: number }>();
    for (const bar of timeline.casts) {
      const laneY = actorLaneY.get(bar.characterId);
      if (laneY === undefined) continue;
      const x1 = msToX(bar.startMs);
      const x2 = msToX(bar.endMs);
      const barW = Math.max(14, x2 - x1);
      const barY = laneY + 10;
      const barH = ACTOR_LANE_H - 20;
      barAnchorPoint.set(bar.commandId, { x: x1, y: barY + barH / 2 });
      boxes.push({ cmdId: bar.commandId, x: x1, y: barY, w: barW, h: barH, bar });

      const isRejected = bar.status === 'rejected' || bar.status === 'skipped_parent_failed';
      const isSelected = bar.commandId === selCmdId;
      const actorCol = actorColorById.get(bar.characterId) ?? slotColors[0];

      // Main fill
      ctx.fillStyle = isRejected ? pal.crimsonFill : actorCol.fill;
      ctx.fillRect(x1, barY, barW, barH);

      // Cancel window band (bottom strip)
      for (const window of bar.cancelWindows) {
        const cx1 = Math.max(x1, msToX(window.startMs));
        const cx2 = Math.min(x1 + barW, msToX(window.endMs));
        if (cx2 > cx1 + 1) {
          ctx.fillStyle = pal.tealFill;
          ctx.fillRect(cx1, barY + barH - 7, cx2 - cx1, 7);
          ctx.fillStyle = pal.teal;
          ctx.fillRect(cx1, barY + barH - 2, cx2 - cx1, 2);
        }
      }

      // Coaxial / off-field continuation band (top strip)
      if (!isRejected && bar.coaxialStartMs !== null && bar.coaxialEndMs !== null) {
        const ox1 = Math.max(x1, msToX(bar.coaxialStartMs));
        const ox2 = Math.min(x1 + barW, msToX(bar.coaxialEndMs));
        if (ox2 > ox1 + 1) {
          ctx.fillStyle = pal.purpleFill;
          ctx.fillRect(ox1, barY, ox2 - ox1, 5);
        }
      }
      if (!isRejected && bar.offFieldAfterMs !== null) {
        const fx = Math.max(x1, msToX(bar.offFieldAfterMs));
        if (x1 + barW > fx + 2) {
          ctx.strokeStyle = pal.purple;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 2]);
          ctx.strokeRect(fx, barY + 1, x1 + barW - fx, barH - 2);
          ctx.setLineDash([]);
        }
      }

      // HitStop windows
      for (const hs of bar.hitStopWindows) {
        const hx1 = msToX(hs.startMs);
        const hx2 = msToX(hs.endMs);
        ctx.fillStyle = pal.amberFill;
        ctx.fillRect(hx1, barY, Math.max(3, hx2 - hx1), barH);
      }

      // Outer border
      ctx.strokeStyle = isSelected
        ? pal.selectionRing
        : isRejected
          ? pal.crimson
          : actorCol.stroke;
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(x1 + 0.5, barY + 0.5, barW - 1, barH - 1);

      // Left handle indicator (draggable edge)
      ctx.fillStyle = isRejected ? pal.crimson : actorCol.stroke;
      ctx.fillRect(x1, barY, 3, barH);

      // Label inside bar (pixel-truncated to prevent CJK squishing)
      const label = `${skillShort(bar.characterId, bar.skillId)}${
        bar.anchorType === 'relative' ? ` [F${bar.anchorValue}]` : ''
      }`;
      ctx.fillStyle = isRejected ? pal.crimson : pal.inkPrimary;
      ctx.font = '600 10.5px "Inter Variable", system-ui, sans-serif';
      if (barW > 30) {
        const clipped = truncateCanvasText(ctx, label, barW - 10);
        if (clipped) ctx.fillText(clipped, x1 + 6, barY + 14);
      }
      if (isRejected && bar.reasonCode && barW > 24) {
        ctx.fillStyle = pal.crimson;
        ctx.font = '500 9px "IBM Plex Mono", ui-monospace, monospace';
        const reasonClip = truncateCanvasText(ctx, `✕ ${bar.reasonCode.replace(/^GATE_/, '')}`, barW - 10);
        if (reasonClip) ctx.fillText(reasonClip, x1 + 6, barY + 25);
      }

      // Hit contact diamond pips
      for (const hMs of bar.hitWorldMs) {
        const hx = msToX(hMs);
        const hy = barY + barH / 2;
        ctx.fillStyle = pal.amber;
        ctx.beginPath();
        ctx.moveTo(hx, hy - 5);
        ctx.lineTo(hx + 4.5, hy);
        ctx.lineTo(hx, hy + 5);
        ctx.lineTo(hx - 4.5, hy);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2b. Relative Anchor Bezier Connectors (parent -> child)
    for (const bar of timeline.casts) {
      if (bar.anchorType !== 'relative' || !bar.parentCommandId) continue;
      const pPt = barAnchorPoint.get(bar.parentCommandId);
      const cPt = barAnchorPoint.get(bar.commandId);
      if (!pPt || !cPt) continue;
      ctx.strokeStyle = bar.status === 'rejected' ? pal.crimson : pal.teal;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const topY = Math.min(pPt.y, cPt.y) - 18;
      ctx.moveTo(pPt.x + 2, pPt.y - 12);
      ctx.bezierCurveTo(pPt.x + 2, topY, cPt.x, topY, cPt.x, cPt.y - 12);
      ctx.stroke();
    }

    // 2c. Summon / Projectile / Trap Sub-Track (M3b)
    if (hasSummons && summonY >= 0 && timeline.summonSpans) {
      const visibleSummons = timeline.summonSpans.filter(span => span.endMs >= viewStartMs && span.startMs <= viewStartMs + viewSpanMs);
      visibleSummons.forEach((sp, idx) => {
        const sx1 = msToX(sp.startMs);
        const sx2 = msToX(sp.endMs);
        const sw = Math.max(8, sx2 - sx1);
        const rowY = summonY + 5 + (idx % 2) * 16;
        const barH = 13;
        ctx.fillStyle = sp.kind === 'trap' ? pal.tealFill : pal.brassFill;
        ctx.fillRect(sx1, rowY, sw, barH);
        ctx.strokeStyle = sp.kind === 'trap' ? pal.teal : pal.brass;
        ctx.lineWidth = 0.9;
        ctx.strokeRect(sx1 + 0.5, rowY + 0.5, sw - 1, barH - 1);
        if (sw > 44) {
          ctx.fillStyle = pal.inkPrimary;
          ctx.font = '400 8.5px "IBM Plex Mono", ui-monospace, monospace';
          const spClip = truncateCanvasText(ctx, sp.summonId, sw - 6);
          if (spClip) ctx.fillText(spClip, sx1 + 3, rowY + 9.5);
        }
        for (const tMs of sp.tickWorldMs) {
          const tx = msToX(tMs);
          const ty = rowY + barH / 2;
          ctx.fillStyle = pal.teal;
          ctx.beginPath();
          ctx.moveTo(tx, ty - 3.5);
          ctx.lineTo(tx + 3.5, ty);
          ctx.lineTo(tx, ty + 3.5);
          ctx.lineTo(tx - 3.5, ty);
          ctx.closePath();
          ctx.fill();
        }
      });
    }

    // 3. Enemy 30001 Lane (Cast + Yellow Warning F66..F106 + Crimson Hit F101 + Weak Spans)
    for (const ws of timeline.weakSpans) {
      const wx1 = msToX(ws.startMs);
      const wx2 = msToX(ws.endMs);
      ctx.fillStyle = pal.tealFill;
      ctx.fillRect(wx1, enemyY + 3, Math.max(4, wx2 - wx1), ENEMY_LANE_H - 6);
    }
    for (const eb of timeline.enemyBars) {
      const ex1 = msToX(eb.startMs);
      const ex2 = msToX(eb.endMs);
      const ey = enemyY + 10;
      const eh = ENEMY_LANE_H - 20;
      ctx.fillStyle = pal.crimsonFill;
      ctx.fillRect(ex1, ey, Math.max(12, ex2 - ex1), eh);
      ctx.strokeStyle = pal.crimson;
      ctx.lineWidth = 1;
      ctx.strokeRect(ex1 + 0.5, ey + 0.5, Math.max(12, ex2 - ex1) - 1, eh - 1);

      // Yellow warning lead bar (F66..F106)
      if (eb.warningStartMs !== null && eb.warningEndMs !== null) {
        const wy1 = msToX(eb.warningStartMs);
        const wy2 = msToX(eb.warningEndMs);
        ctx.fillStyle = pal.amberFill;
        ctx.fillRect(wy1, ey + 2, Math.max(4, wy2 - wy1), eh - 4);
        ctx.strokeStyle = pal.amber;
        ctx.strokeRect(wy1 + 0.5, ey + 2.5, Math.max(4, wy2 - wy1) - 1, eh - 5);
      }

      // Enemy impact spike (F101)
      for (const hMs of eb.hitWorldMs) {
        const hx = msToX(hMs);
        ctx.strokeStyle = pal.crimson;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hx, enemyY + 4);
        ctx.lineTo(hx, enemyY + ENEMY_LANE_H - 4);
        ctx.stroke();
        ctx.fillStyle = pal.crimson;
        ctx.beginPath();
        ctx.arc(hx, ey + eh / 2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = pal.inkPrimary;
      ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, monospace';
      const ebClip = truncateCanvasText(ctx, eb.skillTagId, Math.max(10, ex2 - ex1 - 6));
      if (ebClip) ctx.fillText(ebClip, ex1 + 4, ey + 15);
    }

    // 3b. Multiplayer Resonance Proc Pins on Enemy Lane (M3c)
    for (const rm of timeline.resonanceMarkers ?? []) {
      const rx = msToX(rm.worldMs);
      const ry = enemyY + 9;
      ctx.strokeStyle = pal.teal;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rx, enemyY + 2);
      ctx.lineTo(rx, enemyY + ENEMY_LANE_H - 2);
      ctx.stroke();

      ctx.fillStyle = pal.amber;
      ctx.beginPath();
      ctx.moveTo(rx, ry - 5);
      ctx.lineTo(rx + 5, ry);
      ctx.lineTo(rx, ry + 5);
      ctx.lineTo(rx - 5, ry);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = pal.teal;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = pal.teal;
      ctx.font = '600 8.5px "IBM Plex Mono", ui-monospace, monospace';
      ctx.fillText(rm.element.slice(0, 3).toUpperCase(), rx + 6, ry + 3);
    }

    // 4. Buff Spans (Clock 1 — greedy multi-row packed, human-readable labels)
    for (const { span: bs, row } of packedBuffs.items) {
      if (bs.endMs < viewStartMs || bs.startMs > viewStartMs + viewSpanMs) continue;
      const bx1 = msToX(bs.startMs);
      const bx2 = msToX(bs.endMs);
      const bw = Math.max(6, bx2 - bx1);
      const rowY = buffY + 6 + row * BUFF_ROW_STEP;
      ctx.fillStyle = pal.purpleFill;
      ctx.fillRect(bx1, rowY, bw, 12);
      ctx.strokeStyle = pal.purple;
      ctx.lineWidth = 0.85;
      ctx.strokeRect(bx1 + 0.5, rowY + 0.5, bw - 1, 11);
      bBoxes.push({ x: bx1, y: rowY, w: bw, h: 12, span: bs });
      if (bw > 28) {
        ctx.fillStyle = pal.inkPrimary;
        ctx.font = '500 9px "Inter Variable", system-ui, sans-serif';
        const txt = truncateCanvasText(ctx, buffDisplayText(bs.buffId, bs.maxStacks), bw - 6);
        if (txt) ctx.fillText(txt, bx1 + 3, rowY + 9);
      }
    }

    // 5. Telemetry Curves (Cumulative Damage, Team Shield, Energy, Stun, Personal Shield)
    // C05: Display true peak values (DMG 0 on zero-damage runs); clamp division denominator separately to >= 1.
    const cols = res.columns;
    if (cols.sampleCount > 1) {
      const rawMaxDmg = findArrayPeak(cols.cumDamage, cols.sampleCount);
      const maxDmgScale = Math.max(1, rawMaxDmg);
      const rawMaxShield = findArrayPeak(cols.teamShield, cols.sampleCount);
      const maxShieldScale = Math.max(1, rawMaxShield);
      const maxEnergy = findArrayPeak(cols.energy, cols.sampleCount);
      const maxStun = findArrayPeak(cols.stun, cols.sampleCount);
      const maxPShield = findArrayPeak(cols.personalShield, cols.sampleCount);

      const headerY = curveY + 13;
      const cTop = curveY + 23;
      const cBot = curveY + CURVE_LANE_H - 8;
      const cSpan = Math.max(12, cBot - cTop);

      // Dedicated telemetry peak header strip (separated cleanly from curve baseline)
      let hdrX = LEFT_GUTTER + 6;
      const drawHeaderTag = (text: string, color: string) => {
        ctx.font = '500 9.5px "IBM Plex Mono", ui-monospace, monospace';
        const w = ctx.measureText(text).width;
        if (hdrX + w > viewportWidth - 6) return;
        ctx.fillStyle = color;
        ctx.fillText(text, hdrX, headerY);
        hdrX += w + 10;
      };
      drawHeaderTag(`[${s.canvasIndepScaleTag}]`, pal.inkMuted);
      drawHeaderTag(`DMG ${Math.round(rawMaxDmg).toLocaleString()}`, pal.brass);
      if (rawMaxShield > 1.5) drawHeaderTag(`SHD ${Math.round(rawMaxShield).toLocaleString()}`, pal.silver);
      if (maxEnergy > 0) {
        drawHeaderTag(`${s.legendEnergyCurve} ↑${maxEnergy.toFixed(1)}`, pal.amber);
      }
      if (maxStun > 0) {
        drawHeaderTag(`${s.legendStunCurve} ↑${Math.round(maxStun)}`, pal.crimson);
      }
      if (maxPShield > 0) {
        drawHeaderTag(`${s.legendPersonalShield} ↑${Math.round(maxPShield)}`, pal.teal);
      }

      // Cumulative damage area + stroke (brass)
      ctx.beginPath();
      for (let i = 0; i < cols.sampleCount; i++) {
        const px = msToX(cols.timeMs[i]!);
        const py = cBot - (cols.cumDamage[i]! / maxDmgScale) * cSpan;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = pal.brass;
      ctx.lineWidth = 1.75;
      ctx.stroke();
      ctx.lineTo(msToX(cols.timeMs[cols.sampleCount - 1]!), cBot);
      ctx.lineTo(msToX(cols.timeMs[0]!), cBot);
      ctx.closePath();
      ctx.fillStyle = pal.brassFill;
      ctx.fill();

      // Team shield stroke (silver dashed)
      if (rawMaxShield > 1.5) {
        ctx.beginPath();
        for (let i = 0; i < cols.sampleCount; i++) {
          const px = msToX(cols.timeMs[i]!);
          const py = cBot - (cols.teamShield[i]! / maxShieldScale) * cSpan;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = pal.silver;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 2]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const auxSeries = [
        [cols.energy, maxEnergy, pal.amber],
        [cols.stun, maxStun, pal.crimson],
        [cols.personalShield, maxPShield, pal.teal],
      ] as const;
      for (const [points, peak, color] of auxSeries) {
        if (peak <= 0) continue;
        ctx.beginPath();
        for (let i = 0; i < cols.sampleCount; i++) {
          const px = msToX(cols.timeMs[i]!);
          const py = cBot - (points[i]! / peak) * cSpan;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }

    // 6. Interactive Vertical Hover Crosshair
    if (hoverCrosshairMs !== null) {
      const cx = Math.round(msToX(hoverCrosshairMs)) + 0.5;
      if (cx >= LEFT_GUTTER && cx <= viewportWidth) {
        ctx.strokeStyle = pal.brass;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, RULER_H);
        ctx.lineTo(cx, totalCanvasH - PAD_BOTTOM);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    ctx.restore();
    hitBoxesRef.current = boxes;
    buffHitBoxesRef.current = bBoxes;
  }, [
    viewportWidth,
    totalCanvasH,
    buffLaneH,
    packedBuffs,
    viewStartMs,
    viewSpanMs,
    sc,
    res,
    selCmdId,
    locale,
    isLight,
    hoverCrosshairMs,
  ]);

  const findHitBox = (x: number, y: number): HitBox | null => {
    const list = hitBoxesRef.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]!;
      if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 2 && y <= b.y + b.h + 2) {
        return b;
      }
    }
    return null;
  };

  const handlePointerDown = (ev: PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || !sc) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    canvas.focus();
    canvas.setPointerCapture(ev.pointerId);

    const hit = findHitBox(x, y);
    if (hit) {
      store.selectedCommandId.value = hit.cmdId;
      const cmd = sc.commands.find((c) => c.id === hit.cmdId);
      if (cmd) {
        dragRef.current = {
          mode: 'cmd',
          cmdId: hit.cmdId,
          startX: ev.clientX,
          origScenario: sc,
          origAnchorVal: cmd.anchor.type === 'relative' ? cmd.anchor.localFrame : cmd.anchor.timeMs,
          anchorType: cmd.anchor.type,
          didMove: false,
        };
      }
    } else if (x >= LEFT_GUTTER) {
      dragRef.current = { mode: 'pan', startX: ev.clientX, origStartMs: viewStartMs };
    }
  };

  const handlePointerMove = (ev: PointerEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || !sc) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;

    const drag = dragRef.current;
    if (drag) {
      const dx = ev.clientX - drag.startX;
      if (drag.mode === 'pan') {
        const nextStart = Math.max(-200, Math.min(durationMs, drag.origStartMs - dxToMs(dx)));
        setViewStartMs(nextStart);
      } else if (drag.mode === 'cmd' && Math.abs(dx) > 2) {
        drag.didMove = true;
        const deltaMs = dxToMs(dx);
        const fps = 60; // action data clock
        store.updateScenario((prev) => ({
          ...prev,
          commands: prev.commands.map((c) => {
            if (c.id !== drag.cmdId) return c;
            if (drag.anchorType === 'relative' && c.anchor.type === 'relative') {
              const deltaFrames = Math.round((deltaMs / 1000) * fps);
              return {
                ...c,
                anchor: {
                  ...c.anchor,
                  localFrame: Math.max(0, drag.origAnchorVal + deltaFrames),
                },
              };
            }
            return {
              ...c,
              anchor: {
                type: 'world',
                timeMs: Math.max(0, Math.min(prev.durationMs, Math.round(drag.origAnchorVal + deltaMs))),
              },
            };
          }),
        }), false);
      }
      return;
    }

    if (x >= LEFT_GUTTER) {
      const tMs = Math.max(0, Math.min(durationMs, viewStartMs + ((x - LEFT_GUTTER) / plotW) * viewSpanMs));
      setHoverCrosshairMs(tMs);

      const hit = findHitBox(x, y);
      if (hit) {
        const reason = hit.bar.reasonCode ? ` · ${s.reasons[hit.bar.reasonCode] ?? hit.bar.reasonCode}` : '';
        const anchorStr =
          hit.bar.anchorType === 'relative'
            ? `F${hit.bar.anchorValue} (${hit.bar.parentCommandId})`
            : `${Math.round(hit.bar.startMs)}ms`;
        setHoverInfo({
          x: Math.min(viewportWidth - 260, Math.max(8, x + 12)),
          y: Math.max(8, y - 34),
          text: `${skillShort(hit.bar.characterId, hit.bar.skillId)} · ${anchorStr} · ${Math.round(hit.bar.startMs)}–${Math.round(hit.bar.endMs)}ms${reason}`,
        });
        return;
      }

      // Check buff bar hover
      const bList = buffHitBoxesRef.current;
      for (let i = bList.length - 1; i >= 0; i--) {
        const bb = bList[i]!;
        if (x >= bb.x - 2 && x <= bb.x + bb.w + 2 && y >= bb.y - 2 && y <= bb.y + bb.h + 2) {
          setHoverInfo({
            x: Math.min(viewportWidth - 260, Math.max(8, x + 12)),
            y: Math.max(8, y - 34),
            text: `#${bb.span.buffId} ${buffDisplayText(bb.span.buffId, bb.span.maxStacks)} · ${Math.round(bb.span.startMs)}–${Math.round(bb.span.endMs)}ms`,
          });
          return;
        }
      }

      // Telemetry crosshair readout
      if (res && res.columns.sampleCount > 1 && y >= RULER_H) {
        const cols = res.columns;
        const si = findNearestSampleIndex(cols.timeMs, cols.sampleCount, tMs);
        if (si >= 0) {
          const parts: string[] = [
            `${Math.round(tMs)}ms (F${Math.round((tMs / 1000) * (sc.fps ?? 60))})`,
            `DMG ${Math.round(cols.cumDamage[si]!).toLocaleString()}`,
          ];
          if (cols.teamShield[si]! > 0.5) parts.push(`SHD ${Math.round(cols.teamShield[si]!)}`);
          if (cols.energy[si]! > 0.05) parts.push(`${s.legendEnergyCurve} ${cols.energy[si]!.toFixed(1)}`);
          if (cols.stun[si]! > 0.5) parts.push(`${s.legendStunCurve} ${Math.round(cols.stun[si]!)}`);
          if (cols.personalShield[si]! > 0.5) {
            parts.push(`${s.legendPersonalShield} ${Math.round(cols.personalShield[si]!)}`);
          }
          setHoverInfo({
            x: Math.min(viewportWidth - 280, Math.max(8, x + 12)),
            y: Math.max(8, y - 32),
            text: parts.join(' · '),
          });
          return;
        }
      }
      setHoverInfo(null);
    } else {
      setHoverCrosshairMs(null);
      setHoverInfo(null);
    }
  };

  const handlePointerUp = (ev: PointerEvent) => {
    const drag = dragRef.current;
    if (drag?.mode === 'cmd' && drag.didMove) {
      store.commitHistorySnapshot(drag.origScenario);
    }
    dragRef.current = null;
    canvasRef.current?.releasePointerCapture?.(ev.pointerId);
  };

  const handleWheel = (ev: WheelEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    ev.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, (x - LEFT_GUTTER) / plotW));
    const pivotMs = viewStartMs + ratio * viewSpanMs;
    const factor = ev.deltaY > 0 ? 1.18 : 0.85;
    const nextSpan = Math.max(300, Math.min(Math.max(durationMs * 2, 12_000), viewSpanMs * factor));
    const nextStart = Math.max(-200, pivotMs - ratio * nextSpan);
    setViewSpanMs(nextSpan);
    setViewStartMs(nextStart);
  };

  const handleKeyDown = (ev: KeyboardEvent) => {
    if (!store.selectedCommandId.value) return;
    if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      store.nudgeSelectedCommand(ev.shiftKey ? -10 : -1);
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      store.nudgeSelectedCommand(ev.shiftKey ? 10 : 1);
    }
  };

  return (
    <section class="csim-card csim-timeline-card" aria-label={s.timelineTitle}>
      <header class="csim-card__head csim-timeline-head">
        <div class="csim-timeline-head__title">
          <h2 class="csim-card__title">{s.timelineTitle}</h2>
          <span class="csim-hint">{s.keyboardHint}</span>
        </div>
        <div class="csim-timeline-tools">
          <div class="csim-btn-group" role="group" aria-label="Frame nudge">
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              disabled={!selCmdId}
              onClick={() => store.nudgeSelectedCommand(-10)}
              data-testid="nudge-minus-10"
            >
              {s.nudgeMinus10}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              disabled={!selCmdId}
              onClick={() => store.nudgeSelectedCommand(-1)}
              data-testid="nudge-minus-1"
            >
              {s.nudgeMinus1}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              disabled={!selCmdId}
              onClick={() => store.nudgeSelectedCommand(1)}
              data-testid="nudge-plus-1"
            >
              {s.nudgePlus1}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              disabled={!selCmdId}
              onClick={() => store.nudgeSelectedCommand(10)}
              data-testid="nudge-plus-10"
            >
              {s.nudgePlus10}
            </button>
          </div>
          <div class="csim-btn-group" role="group" aria-label="Zoom">
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              aria-label={s.zoomOutBtn}
              title={s.zoomOutBtn}
              onClick={() => setViewSpanMs((v) => Math.min(Math.max(durationMs * 2, 12000), v * 1.3))}
            >
              −
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              onClick={() => {
                setViewStartMs(0);
                setViewSpanMs(Math.max(600, durationMs * 1.06));
              }}
            >
              {s.zoomFitBtn}
            </button>
            <button
              type="button"
              class="csim-btn csim-btn--sm"
              aria-label={s.zoomInBtn}
              title={s.zoomInBtn}
              onClick={() => setViewSpanMs((v) => Math.max(300, v * 0.75))}
            >
              +
            </button>
          </div>
        </div>
      </header>

      <div class="csim-canvas-wrap" ref={containerRef}>
        <canvas
          ref={canvasRef}
          class="csim-canvas"
          tabIndex={0}
          role="application"
          aria-label={s.timelineTitle}
          data-testid="combat-timeline-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            if (!dragRef.current) {
              setHoverCrosshairMs(null);
              setHoverInfo(null);
            }
          }}
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
        />
        {hoverInfo && (
          <div
            class="csim-canvas-tooltip"
            style={{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }}
          >
            {hoverInfo.text}
          </div>
        )}
      </div>

      {/* C05: Outside-canvas fixed selected-bar summary (touch-friendly) & expandable full frame readout */}
      {(() => {
        const selCast = selCmdId
          ? res?.timeline.casts.find((c) => c.commandId === selCmdId)
          : undefined;
        const selectedBarText = (() => {
          if (!selCast) return s.canvasSelectedBarEmpty;
          const fps = sc?.fps ?? 60;
          const wins = selCast.cancelWindows
            .map((w) => {
              if (typeof w.rangeStart === 'number') {
                const endFrame = Math.max(
                  w.rangeStart,
                  Math.round(((w.endMs - selCast.startMs) * fps) / 1000),
                );
                return `F${w.rangeStart}–F${endFrame}`;
              }
              return `${Math.round(w.startMs)}–${Math.round(w.endMs)}ms`;
            })
            .slice(0, 3);
          const cancelStr =
            wins.length > 0
              ? s.canvasCancelWindowFmt.replace('{windows}', wins.join(', '))
              : s.canvasNoCancelWindow;
          return s.canvasSelectedBarFmt
            .replace('{actor}', charName(selCast.characterId))
            .replace('{skill}', skillShort(selCast.characterId, selCast.skillId))
            .replace('{start}', String(Math.round(selCast.startMs)))
            .replace('{end}', String(Math.round(selCast.endMs)))
            .replace('{cancel}', cancelStr);
        })();
        const cols = res?.columns;
        const hasCols = Boolean(cols && cols.sampleCount > 0);
        const peakDmg = hasCols ? findArrayPeak(cols!.cumDamage, cols!.sampleCount) : 0;
        const peakShd = hasCols ? findArrayPeak(cols!.teamShield, cols!.sampleCount) : 0;
        const peakEnergy = hasCols ? findArrayPeak(cols!.energy, cols!.sampleCount) : 0;
        const peakStun = hasCols ? findArrayPeak(cols!.stun, cols!.sampleCount) : 0;
        const peakPShd = hasCols ? findArrayPeak(cols!.personalShield, cols!.sampleCount) : 0;
        const activeMs =
          hoverCrosshairMs !== null
            ? hoverCrosshairMs
            : hasCols
              ? cols!.timeMs[cols!.sampleCount - 1]!
              : 0;
        const activeIdx = hasCols
          ? findNearestSampleIndex(cols!.timeMs, cols!.sampleCount, activeMs)
          : -1;
        const curDmg = activeIdx >= 0 ? cols!.cumDamage[activeIdx]! : 0;
        const curShd = activeIdx >= 0 ? cols!.teamShield[activeIdx]! : 0;
        const curEnergy = activeIdx >= 0 ? cols!.energy[activeIdx]! : 0;
        const curStun = activeIdx >= 0 ? cols!.stun[activeIdx]! : 0;
        const curPShd = activeIdx >= 0 ? cols!.personalShield[activeIdx]! : 0;
        const activeFrame = Math.round((activeMs / 1000) * (sc?.fps ?? 60));

        return (
          <div class="csim-canvas-readout-bar">
            <div
              class="csim-canvas-selected-bar csim-mono"
              data-testid="canvas-selected-bar-summary"
              title={selectedBarText}
            >
              {selectedBarText}
            </div>
            {hasCols && (
              <details class="csim-canvas-frame-readout" data-testid="canvas-frame-readout">
                <summary class="csim-mono">
                  <span>{s.canvasFullReadoutBtn}</span>
                  <span class="csim-badge">{s.canvasIndepScaleTag}</span>
                  <span data-testid="canvas-peak-dmg">
                    DMG {Math.round(peakDmg).toLocaleString()}
                  </span>
                </summary>
                <div class="csim-canvas-frame-readout__grid csim-mono">
                  <span>
                    t = {Math.round(activeMs)}ms (F{activeFrame})
                  </span>
                  <span>
                    {s.legendDamageCurve}: <b>{Math.round(curDmg).toLocaleString()}</b> (↑
                    {Math.round(peakDmg).toLocaleString()})
                  </span>
                  <span>
                    {s.legendShieldCurve}: <b>{Math.round(curShd).toLocaleString()}</b> (↑
                    {Math.round(peakShd).toLocaleString()})
                  </span>
                  <span>
                    {s.legendEnergyCurve}: <b>{curEnergy.toFixed(1)}</b> (↑{peakEnergy.toFixed(1)})
                  </span>
                  <span>
                    {s.legendStunCurve}: <b>{Math.round(curStun)}</b> (↑{Math.round(peakStun)})
                  </span>
                  <span>
                    {s.legendPersonalShield}: <b>{Math.round(curPShd)}</b> (↑{Math.round(peakPShd)})
                  </span>
                </div>
              </details>
            )}
          </div>
        );
      })()}

      <footer class="csim-legend" aria-label="Timeline legend">
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--brass" />{s.legendCast}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--cancel" />{s.legendCancel}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--diamond" />{s.legendHit}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--hitstop" />{s.legendHitStop}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--crimson" />{s.legendReject}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--purple-dashed" />{s.legendCoaxial}</span>
        {hasSummons && (
          <span class="csim-legend__item"><i class="csim-swatch csim-swatch--summon" />{s.legendSummon}</span>
        )}
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--resonance" />{s.legendResonance}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--warn" />{s.legendEnemyWarn}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--line-brass" />{s.legendDamageCurve}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--line-silver" />{s.legendShieldCurve}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--line-amber" />{s.legendEnergyCurve}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--line-crimson" />{s.legendStunCurve}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--line-teal" />{s.legendPersonalShield}</span>
      </footer>
    </section>
  );
}
