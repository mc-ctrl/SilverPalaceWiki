/**
 * Silver Palace Combat Simulator — Horological Canvas2D Multi-Track Viewport (P5 + Phase B2/B3)
 *
 * Interactive canvas host delegating pure Canvas2D rendering to `timeline/drawTimeline.ts`:
 * - Pinned/scrubbable HUD playhead cursor on top ruler
 * - Draggable `opening_cycle` Cycle Start divider line
 * - Shift+Click & Shift+Drag Marquee multi-select + batch drag (with paired switch movement) + Delete key
 * - On-lane click / right-click QuickInsertPopover backed by live `PROBE_LEGAL_ACTIONS_AT_MS`
 * - Double-click cast bar -> ActionDetailModal aggregated breakdown
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type {
  ActionProbeResult,
  CombatScenario,
  TimelineBuffSpan,
} from '../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../data/combatSimCatalog';
import { isZhLocale } from '../../data/combatSimStrings';
import { withBase } from '../../data/paths';
import { ActionDetailModal } from './panels/ActionDetailModal';
import { QuickInsertPopover, type QuickInsertRequest } from './panels/QuickInsertPopover';
import type { CombatWorkbenchStore } from './store';
import {
  ACTOR_LANE_H,
  BUFF_MIN_LANE_H,
  BUFF_ROW_STEP,
  CURVE_LANE_H,
  ENEMY_LANE_H,
  LEFT_GUTTER,
  PAD_BOTTOM,
  RULER_H,
  SUMMON_LANE_H,
  drawTimelineCanvas,
  findArrayPeak,
  findNearestSampleIndex,
  type ActorLaneRange,
  type BuffHitBox,
  type HitBox,
} from './timeline/drawTimeline';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function TimelineCanvas({ store, catalog }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hitBoxesRef = useRef<HitBox[]>([]);
  const buffHitBoxesRef = useRef<BuffHitBox[]>([]);
  const actorLaneRangesRef = useRef<ActorLaneRange[]>([]);

  const [viewportWidth, setViewportWidth] = useState(820);
  const [viewStartMs, setViewStartMs] = useState(0);
  const [viewSpanMs, setViewSpanMs] = useState(() =>
    Math.max(600, (store.scenario.value?.durationMs ?? 3200) * 1.06),
  );
  const [hoverCrosshairMs, setHoverCrosshairMs] = useState<number | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{ x: number; y: number; text: string } | null>(null);
  const [marqueeRect, setMarqueeRect] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [quickInsertReq, setQuickInsertReq] = useState<QuickInsertRequest | null>(null);
  const [quickInsertProbe, setQuickInsertProbe] = useState<ActionProbeResult | null>(null);
  const [quickInsertLoading, setQuickInsertLoading] = useState(false);
  const [iconTick, setIconTick] = useState(0);
  const iconCacheRef = useRef<Map<string, HTMLImageElement | 'loading' | 'error'>>(new Map());
  const iconRafRef = useRef<number | null>(null);

  const dragRef = useRef<
    | { mode: 'pan'; startX: number; origStartMs: number; didMove: boolean; clickX: number; clickY: number }
    | { mode: 'ruler'; startX: number }
    | { mode: 'cycle_split'; startX: number; origScenario: CombatScenario; origSplitMs: number; didMove: boolean }
    | { mode: 'marquee'; startX: number; startY: number }
    | {
        mode: 'cmd';
        cmdIds: readonly string[];
        startX: number;
        origScenario: CombatScenario;
        origAnchors: Readonly<Record<string, { type: 'world' | 'relative'; val: number }>>;
        pairedSwitchIndices: Readonly<Record<string, number>>;
        didMove: boolean;
      }
    | null
  >(null);

  const s = store.strings.value;
  const sc = store.scenario.value;
  const res = store.runResult.value;
  const selCmdId = store.selectedCommandId.value;
  const selCmdIds = store.selectedCommandIds.value;
  const locale = store.locale.value;
  const isLight = store.theme.value === 'light';
  const showSwitchMarks = store.showSwitchMarkers.value;
  const cursorWorldMs = store.cursorWorldMs.value;
  const cursorPinned = store.cursorPinned.value;

  const durationMs = sc?.durationMs ?? 3200;
  const roster = sc?.roster ?? [];
  const hasSummons = (res?.timeline.summonSpans?.length ?? 0) > 0;
  const isOpeningCycle = sc?.rotationMode === 'opening_cycle';
  const cycleSplitMs = isOpeningCycle
    ? Math.max(0, Math.min(durationMs, sc?.cycleStartWorldMs ?? Math.round(durationMs * 0.4)))
    : null;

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

  const lastDurRef = useRef<number>(durationMs);
  useEffect(() => {
    if (Math.abs(lastDurRef.current - durationMs) > 10) {
      lastDurRef.current = durationMs;
      setViewStartMs(0);
      setViewSpanMs(Math.max(600, durationMs * 1.06));
    }
  }, [durationMs]);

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

  // V4.1: Lightweight non-blocking async icon cache for timeline avatars, enemy icon & skill icons
  const activeIconUrlsKey = useMemo(() => {
    const urls = new Set<string>();
    const charById = new Map(catalog.characters.map((c) => [c.characterId, c]));
    for (const m of sc?.roster ?? []) {
      const ch = charById.get(m.characterId);
      const bust = ch?.hudBust ?? ch?.avatar;
      if (bust) urls.add(bust);
      for (const skUrl of Object.values(ch?.skillIcons ?? {})) {
        if (skUrl) urls.add(skUrl);
      }
    }
    const en = sc ? catalog.enemies.find((e) => e.enemyId === sc.enemy.enemyId) : undefined;
    if (en?.icon) urls.add(en.icon);
    return Array.from(urls).sort().join('|');
  }, [sc?.roster, sc?.enemy.enemyId, catalog]);

  useEffect(() => {
    if (typeof Image === 'undefined' || !activeIconUrlsKey) return;
    const cache = iconCacheRef.current;
    const scheduleRedraw = () => {
      if (iconRafRef.current !== null) return;
      iconRafRef.current = window.requestAnimationFrame(() => {
        iconRafRef.current = null;
        setIconTick((n) => n + 1);
      });
    };
    for (const rel of activeIconUrlsKey.split('|')) {
      if (!rel || cache.has(rel)) continue;
      cache.set(rel, 'loading');
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        cache.set(rel, img.naturalWidth > 0 ? img : 'error');
        scheduleRedraw();
      };
      img.onerror = () => {
        cache.set(rel, 'error');
      };
      img.src = withBase(rel);
    }
    return () => {
      if (iconRafRef.current !== null) {
        window.cancelAnimationFrame(iconRafRef.current);
        iconRafRef.current = null;
      }
    };
  }, [activeIconUrlsKey]);

  const getIconImage = (relPath: string | null | undefined): HTMLImageElement | null => {
    if (!relPath) return null;
    const entry = iconCacheRef.current.get(relPath);
    return entry && entry !== 'loading' && entry !== 'error' ? entry : null;
  };

  const rightSafePad = viewportWidth < 520 ? 18 : 14;
  const plotW = Math.max(120, viewportWidth - LEFT_GUTTER - rightSafePad);
  const msToX = (ms: number): number => LEFT_GUTTER + ((ms - viewStartMs) / viewSpanMs) * plotW;
  const xToMs = (x: number): number =>
    Math.max(0, Math.min(durationMs, viewStartMs + ((x - LEFT_GUTTER) / plotW) * viewSpanMs));
  const dxToMs = (dx: number): number => (dx / plotW) * viewSpanMs;

  const zh = isZhLocale(locale);
  const charName = (cid: string): string =>
    catalog.characters.find((c) => c.characterId === cid)?.names[locale] ?? `#${cid}`;
  const skillShort = (cid: string, skillId: string): string => {
    const entry = catalog.characters.find((c) => c.characterId === cid);
    const opt = entry?.skills.find((sk) => sk.skillId === skillId);
    if (!opt) return skillId;
    const raw = zh ? opt.labels.zh : opt.labels.en;
    return raw.replace(/\s*\([^)]+\)$/, '');
  };
  const buffDisplayText = (buffId: number, maxStacks: number): string => {
    const meta = catalog.buffLabels?.[String(buffId)];
    const base = meta
      ? zh
        ? meta.zh
        : meta.en
      : `#${buffId} ${s.buffCanvasPendingShort}`;
    return maxStacks > 1 ? `${base} ×${maxStacks}` : base;
  };

  const openQuickInsertAt = (x: number, y: number, worldMs: number, characterId: string) => {
    const popX = Math.max(8, Math.min(viewportWidth - 290, x + 8));
    const popY = Math.max(8, Math.min(totalCanvasH - 220, y + 8));
    setQuickInsertReq({ x: popX, y: popY, worldMs, characterId });
    setQuickInsertProbe(null);
    setQuickInsertLoading(true);
    void store.probeLegalActions(worldMs, characterId).then((probe) => {
      setQuickInsertProbe(probe);
      setQuickInsertLoading(false);
    });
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

    const out = drawTimelineCanvas({
      ctx,
      viewportWidth,
      totalCanvasH,
      plotW,
      viewStartMs,
      viewSpanMs,
      durationMs,
      buffLaneH,
      hasSummons,
      packedBuffs: packedBuffs.items,
      sc,
      res,
      catalog,
      s,
      locale,
      isLight,
      selCmdId,
      selCmdIds,
      showSwitchMarks,
      cycleSplitMs,
      cursorWorldMs,
      cursorPinned,
      hoverCrosshairMs,
      marqueeRect,
      charName,
      skillShort,
      buffDisplayText,
      getIconImage,
    });
    hitBoxesRef.current = out.hitBoxes;
    buffHitBoxesRef.current = out.buffHitBoxes;
    actorLaneRangesRef.current = out.actorLaneRanges;

    if (typeof window !== 'undefined') {
      const requestedUrls = activeIconUrlsKey ? activeIconUrlsKey.split('|').filter(Boolean) : [];
      const loadedUrls: string[] = [];
      const failedUrls: string[] = [];
      const pendingUrls: string[] = [];
      for (const rel of requestedUrls) {
        const st = iconCacheRef.current.get(rel);
        if (st === 'error') failedUrls.push(rel);
        else if (st && st !== 'loading') loadedUrls.push(rel);
        else pendingUrls.push(rel);
      }
      const win = window as unknown as { __csimCanvasDiag?: Record<string, unknown> };
      win.__csimCanvasDiag = {
        ...(win.__csimCanvasDiag ?? {}),
        timeline: {
          requestedUrls,
          loadedUrls,
          failedUrls,
          pendingUrls,
          drawnIcons: out.drawnIcons,
          maxTickRightX: Math.round(out.maxTickRightX * 10) / 10,
          rightSafeEdgeX: out.rightSafeEdgeX,
          rightSafePad: out.rightSafePad,
          viewportWidth,
          rulerLabelCount: out.rulerLabelCount,
          theme: isLight ? 'light' : 'dark',
          locale,
        },
      };
    }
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
    selCmdIds,
    locale,
    isLight,
    hoverCrosshairMs,
    cursorWorldMs,
    cursorPinned,
    showSwitchMarks,
    cycleSplitMs,
    marqueeRect,
    iconTick,
  ]);

  const findHitBox = (x: number, y: number): HitBox | null => {
    const list = hitBoxesRef.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i]!;
      if (x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 2 && y <= b.y + b.h + 2) return b;
    }
    return null;
  };

  const findActorLaneAtY = (y: number): string | null => {
    for (const lane of actorLaneRangesRef.current) {
      if (y >= lane.y1 && y < lane.y2) return lane.characterId;
    }
    return null;
  };

  const handlePointerDown = (ev: PointerEvent) => {
    if (ev.button === 2) return;
    const canvas = canvasRef.current;
    if (!canvas || !sc) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    canvas.focus({ preventScroll: true });
    setQuickInsertReq(null);
    canvas.setPointerCapture(ev.pointerId);

    if (x >= LEFT_GUTTER && y <= RULER_H) {
      const tMs = xToMs(x);
      store.cursorWorldMs.value = tMs;
      store.cursorPinned.value = true;
      dragRef.current = { mode: 'ruler', startX: ev.clientX };
      return;
    }

    if (cycleSplitMs !== null && Math.abs(x - msToX(cycleSplitMs)) <= 8 && y > RULER_H) {
      dragRef.current = {
        mode: 'cycle_split',
        startX: ev.clientX,
        origScenario: sc,
        origSplitMs: cycleSplitMs,
        didMove: false,
      };
      return;
    }

    const hit = findHitBox(x, y);
    if (hit) {
      let activeIds: readonly string[];
      if (ev.shiftKey) {
        const prevSet = new Set(selCmdIds.length > 0 ? selCmdIds : selCmdId ? [selCmdId] : []);
        if (prevSet.has(hit.cmdId)) prevSet.delete(hit.cmdId);
        else prevSet.add(hit.cmdId);
        activeIds = Array.from(prevSet);
        store.selectedCommandIds.value = activeIds;
        store.selectedCommandId.value = activeIds[activeIds.length - 1] ?? null;
      } else if (selCmdIds.length > 1 && selCmdIds.includes(hit.cmdId)) {
        activeIds = selCmdIds;
        store.selectedCommandId.value = hit.cmdId;
      } else {
        activeIds = [hit.cmdId];
        store.selectedCommandId.value = hit.cmdId;
        store.selectedCommandIds.value = [hit.cmdId];
      }

      const origAnchors: Record<string, { type: 'world' | 'relative'; val: number }> = {};
      const pairedSwitchIndices: Record<string, number> = {};
      for (const id of activeIds) {
        const c = sc.commands.find((x) => x.id === id);
        if (!c) continue;
        origAnchors[id] = {
          type: c.anchor.type,
          val: c.anchor.type === 'relative' ? c.anchor.localFrame : c.anchor.timeMs,
        };
        if (c.anchor.type === 'world' && sc.switchCommands) {
          const swIdx = sc.switchCommands.findIndex(
            (sw) =>
              sw.toCharacterId === c.characterId &&
              Math.abs(sw.timeMs - (c.anchor as { type: 'world'; timeMs: number }).timeMs) <= 20,
          );
          if (swIdx >= 0) pairedSwitchIndices[id] = swIdx;
        }
      }
      if (Object.keys(origAnchors).length > 0) {
        dragRef.current = {
          mode: 'cmd',
          cmdIds: activeIds,
          startX: ev.clientX,
          origScenario: sc,
          origAnchors,
          pairedSwitchIndices,
          didMove: false,
        };
      }
      return;
    }

    if (ev.shiftKey && x >= LEFT_GUTTER && y > RULER_H) {
      dragRef.current = { mode: 'marquee', startX: x, startY: y };
      setMarqueeRect({ x1: x, y1: y, x2: x, y2: y });
      return;
    }

    if (x >= LEFT_GUTTER) {
      dragRef.current = {
        mode: 'pan',
        startX: ev.clientX,
        origStartMs: viewStartMs,
        didMove: false,
        clickX: x,
        clickY: y,
      };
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
      if (drag.mode === 'ruler') {
        store.cursorWorldMs.value = xToMs(x);
        store.cursorPinned.value = true;
        return;
      }
      if (drag.mode === 'marquee') {
        setMarqueeRect({ x1: drag.startX, y1: drag.startY, x2: x, y2: y });
        return;
      }
      const dx = ev.clientX - drag.startX;
      if (drag.mode === 'cycle_split' && Math.abs(dx) > 2) {
        drag.didMove = true;
        const nextMs = Math.max(0, Math.min(sc.durationMs, Math.round(drag.origSplitMs + dxToMs(dx))));
        store.updateScenario((prev) => ({ ...prev, cycleStartWorldMs: nextMs }), false);
        return;
      }
      if (drag.mode === 'pan') {
        if (Math.abs(dx) > 4) drag.didMove = true;
        if (drag.didMove) {
          const nextStart = Math.max(-200, Math.min(durationMs, drag.origStartMs - dxToMs(dx)));
          setViewStartMs(nextStart);
        }
      } else if (drag.mode === 'cmd' && Math.abs(dx) > 2) {
        drag.didMove = true;
        const deltaMs = dxToMs(dx);
        const fps = 60;
        const moveSet = new Set(drag.cmdIds);
        store.updateScenario((prev) => {
          const nextCmds = prev.commands.map((c) => {
            if (!moveSet.has(c.id)) return c;
            const orig = drag.origAnchors[c.id];
            if (!orig) return c;
            if (c.anchor.type === 'relative' && moveSet.has(c.anchor.afterCmdId)) return c;
            if (orig.type === 'relative' && c.anchor.type === 'relative') {
              const deltaFrames = Math.round((deltaMs / 1000) * fps);
              return { ...c, anchor: { ...c.anchor, localFrame: Math.max(0, orig.val + deltaFrames) } };
            }
            return {
              ...c,
              anchor: {
                type: 'world' as const,
                timeMs: Math.max(0, Math.min(prev.durationMs, Math.round(orig.val + deltaMs))),
              },
            };
          });
          const origSwitches = drag.origScenario.switchCommands;
          let nextSwitches = prev.switchCommands;
          if (origSwitches && Object.keys(drag.pairedSwitchIndices).length > 0) {
            const updatedSw = origSwitches.map((sw) => ({ ...sw }));
            for (const [cid, swIdx] of Object.entries(drag.pairedSwitchIndices)) {
              const orig = drag.origAnchors[cid];
              if (orig && updatedSw[swIdx]) {
                updatedSw[swIdx] = {
                  ...updatedSw[swIdx]!,
                  timeMs: Math.max(0, Math.min(prev.durationMs, Math.round(orig.val + deltaMs))),
                };
              }
            }
            updatedSw.sort((a, b) => a.timeMs - b.timeMs);
            nextSwitches = updatedSw;
          }
          return { ...prev, commands: nextCmds, switchCommands: nextSwitches };
        }, false);
      }
      return;
    }

    if (x >= LEFT_GUTTER) {
      const tMs = xToMs(x);
      setHoverCrosshairMs(tMs);
      if (!cursorPinned) store.cursorWorldMs.value = tMs;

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

      if (res && res.columns.sampleCount > 1 && y >= RULER_H) {
        const cols = res.columns;
        const si = findNearestSampleIndex(cols.timeMs, cols.sampleCount, tMs);
        if (si >= 0) {
          const parts: string[] = [
            `${Math.round(tMs)}ms (F${Math.round((tMs / 1000) * (sc.fps ?? 60))})`,
            `${s.canvasDamageShort} ${Math.round(cols.cumDamage[si]!).toLocaleString()}`,
          ];
          if (cols.teamShield[si]! > 0.5) {
            parts.push(`${s.canvasShieldShort} ${Math.round(cols.teamShield[si]!)}`);
          }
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
    } else if (drag?.mode === 'cycle_split' && drag.didMove) {
      store.commitHistorySnapshot(drag.origScenario);
    } else if (drag?.mode === 'marquee' && marqueeRect) {
      const rx1 = Math.min(marqueeRect.x1, marqueeRect.x2);
      const rx2 = Math.max(marqueeRect.x1, marqueeRect.x2);
      const ry1 = Math.min(marqueeRect.y1, marqueeRect.y2);
      const ry2 = Math.max(marqueeRect.y1, marqueeRect.y2);
      const picked = hitBoxesRef.current
        .filter((b) => b.x + b.w >= rx1 && b.x <= rx2 && b.y + b.h >= ry1 && b.y <= ry2)
        .map((b) => b.cmdId);
      store.selectedCommandIds.value = picked;
      store.selectedCommandId.value = picked[0] ?? null;
      setMarqueeRect(null);
    } else if (drag?.mode === 'pan' && !drag.didMove) {
      const laneCharId = findActorLaneAtY(drag.clickY);
      if (laneCharId) {
        openQuickInsertAt(drag.clickX, drag.clickY, xToMs(drag.clickX), laneCharId);
      }
    }
    dragRef.current = null;
    canvasRef.current?.releasePointerCapture?.(ev.pointerId);
  };

  const handleContextMenu = (ev: MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || !sc) return;
    const rect = canvas.getBoundingClientRect();
    const x = ev.clientX - rect.left;
    const y = ev.clientY - rect.top;
    if (x < LEFT_GUTTER) return;
    const laneCharId = findActorLaneAtY(y) ?? sc.roster[0]?.characterId;
    if (!laneCharId) return;
    ev.preventDefault();
    openQuickInsertAt(x, y, xToMs(x), laneCharId);
  };

  const handleDoubleClick = (ev: MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || !sc) return;
    const rect = canvas.getBoundingClientRect();
    const hit = findHitBox(ev.clientX - rect.left, ev.clientY - rect.top);
    if (hit) {
      setQuickInsertReq(null);
      store.selectedCommandId.value = hit.cmdId;
      void store.openCommandDetail(hit.cmdId);
    }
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
    const activeIds = selCmdIds.length > 0 ? selCmdIds : selCmdId ? [selCmdId] : [];
    if (activeIds.length === 0) return;
    if (ev.key === 'ArrowLeft') {
      ev.preventDefault();
      store.nudgeSelectedCommand(ev.shiftKey ? -10 : -1);
    } else if (ev.key === 'ArrowRight') {
      ev.preventDefault();
      store.nudgeSelectedCommand(ev.shiftKey ? 10 : 1);
    } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
      ev.preventDefault();
      store.deleteCommands(activeIds);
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
          {selCmdIds.length > 1 && (
            <div class="csim-row-gap" data-testid="timeline-multiselect-bar">
              <span class="csim-badge csim-badge--brass">
                {s.multiSelectBadgeFmt.replace('{n}', String(selCmdIds.length))}
              </span>
              <button
                type="button"
                class="csim-btn csim-btn--sm"
                data-testid="timeline-multiselect-delete"
                onClick={() => store.deleteCommands(selCmdIds)}
              >
                {s.multiSelectDeleteBtn}
              </button>
              <button
                type="button"
                class="csim-btn csim-btn--ghost csim-btn--sm"
                onClick={() => {
                  store.selectedCommandIds.value = [];
                }}
              >
                {s.multiSelectClearBtn}
              </button>
            </div>
          )}
          <label class="csim-checkbox">
            <input
              type="checkbox"
              data-testid="timeline-switch-marks-toggle"
              checked={showSwitchMarks}
              onChange={(e) => {
                store.showSwitchMarkers.value = (e.target as HTMLInputElement).checked;
              }}
            />
            <span>{s.timelineSwitchMarksToggle}</span>
          </label>
          <div class="csim-btn-group" role="group" aria-label={s.ariaFrameNudge}>
            <button type="button" class="csim-btn csim-btn--sm" disabled={!selCmdId} onClick={() => store.nudgeSelectedCommand(-10)} data-testid="nudge-minus-10">{s.nudgeMinus10}</button>
            <button type="button" class="csim-btn csim-btn--sm" disabled={!selCmdId} onClick={() => store.nudgeSelectedCommand(-1)} data-testid="nudge-minus-1">{s.nudgeMinus1}</button>
            <button type="button" class="csim-btn csim-btn--sm" disabled={!selCmdId} onClick={() => store.nudgeSelectedCommand(1)} data-testid="nudge-plus-1">{s.nudgePlus1}</button>
            <button type="button" class="csim-btn csim-btn--sm" disabled={!selCmdId} onClick={() => store.nudgeSelectedCommand(10)} data-testid="nudge-plus-10">{s.nudgePlus10}</button>
          </div>
          <div class="csim-btn-group" role="group" aria-label={s.ariaZoomControls}>
            <button type="button" class="csim-btn csim-btn--sm" aria-label={s.zoomOutBtn} title={s.zoomOutBtn} onClick={() => setViewSpanMs((v) => Math.min(Math.max(durationMs * 2, 12000), v * 1.3))}>−</button>
            <button type="button" class="csim-btn csim-btn--sm" onClick={() => { setViewStartMs(0); setViewSpanMs(Math.max(600, durationMs * 1.06)); }}>{s.zoomFitBtn}</button>
            <button type="button" class="csim-btn csim-btn--sm" aria-label={s.zoomInBtn} title={s.zoomInBtn} onClick={() => setViewSpanMs((v) => Math.max(300, v * 0.75))}>+</button>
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
          onContextMenu={handleContextMenu}
          onDblClick={handleDoubleClick}
          onPointerLeave={() => {
            if (!dragRef.current) {
              setHoverCrosshairMs(null);
              setHoverInfo(null);
            }
          }}
          onWheel={handleWheel}
          onKeyDown={handleKeyDown}
        />
        {hoverInfo && !quickInsertReq && (
          <div class="csim-canvas-tooltip" style={{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }}>
            {hoverInfo.text}
          </div>
        )}
        {quickInsertReq && (
          <QuickInsertPopover
            store={store}
            catalog={catalog}
            request={quickInsertReq}
            probe={quickInsertProbe}
            loading={quickInsertLoading}
            onClose={() => setQuickInsertReq(null)}
          />
        )}
      </div>

      {/* Outside-canvas fixed selected-bar summary & full frame readout (C05) */}
      {(() => {
        const selCast = selCmdId ? res?.timeline.casts.find((c) => c.commandId === selCmdId) : undefined;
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
        const activeIdx = hasCols ? findNearestSampleIndex(cols!.timeMs, cols!.sampleCount, activeMs) : -1;
        const curDmg = activeIdx >= 0 ? cols!.cumDamage[activeIdx]! : 0;
        const curShd = activeIdx >= 0 ? cols!.teamShield[activeIdx]! : 0;
        const curEnergy = activeIdx >= 0 ? cols!.energy[activeIdx]! : 0;
        const curStun = activeIdx >= 0 ? cols!.stun[activeIdx]! : 0;
        const curPShd = activeIdx >= 0 ? cols!.personalShield[activeIdx]! : 0;
        const activeFrame = Math.round((activeMs / 1000) * (sc?.fps ?? 60));

        return (
          <div class="csim-canvas-readout-bar">
            <div class="csim-canvas-selected-bar csim-mono" data-testid="canvas-selected-bar-summary" title={selectedBarText}>
              {selectedBarText}
            </div>
            {hasCols && (
              <details class="csim-canvas-frame-readout" data-testid="canvas-frame-readout">
                <summary class="csim-mono">
                  <span>{s.canvasFullReadoutBtn}</span>
                  <span class="csim-badge">{s.canvasIndepScaleTag}</span>
                  <span data-testid="canvas-peak-dmg">DMG {Math.round(peakDmg).toLocaleString()}</span>
                </summary>
                <div class="csim-canvas-frame-readout__grid csim-mono">
                  <span>t = {Math.round(activeMs)}ms (F{activeFrame})</span>
                  <span>{s.legendDamageCurve}: <b>{Math.round(curDmg).toLocaleString()}</b> (↑{Math.round(peakDmg).toLocaleString()})</span>
                  <span>{s.legendShieldCurve}: <b>{Math.round(curShd).toLocaleString()}</b> (↑{Math.round(peakShd).toLocaleString()})</span>
                  <span>{s.legendEnergyCurve}: <b>{curEnergy.toFixed(1)}</b> (↑{peakEnergy.toFixed(1)})</span>
                  <span>{s.legendStunCurve}: <b>{Math.round(curStun)}</b> (↑{Math.round(peakStun)})</span>
                  <span>{s.legendPersonalShield}: <b>{Math.round(curPShd)}</b> (↑{Math.round(peakPShd)})</span>
                </div>
              </details>
            )}
          </div>
        );
      })()}

      <footer class="csim-legend" aria-label={s.ariaTimelineLegend}>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--brass" />{s.legendCast}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--cancel" />{s.legendCancel}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--diamond" />{s.legendHit}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--hitstop" />{s.legendHitStop}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--crimson" />{s.legendReject}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--purple-dashed" />{s.legendCoaxial}</span>
        <span class="csim-legend__item"><i class="csim-swatch csim-swatch--timestop" />{s.legendTimeStop}</span>
        {showSwitchMarks && (
          <>
            <span class="csim-legend__item"><i class="csim-swatch csim-swatch--unswitchable" />{s.legendUnswitchable}</span>
            <span class="csim-legend__item"><i class="csim-swatch csim-swatch--offfield" />{s.legendOffFieldPoint}</span>
          </>
        )}
        {isOpeningCycle && (
          <span class="csim-legend__item"><i class="csim-swatch csim-swatch--cyclesplit" />{s.legendCycleSplit}</span>
        )}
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

      <ActionDetailModal
        store={store}
        catalog={catalog}
        onClose={() => {
          store.commandDetail.value = null;
        }}
      />
    </section>
  );
}
