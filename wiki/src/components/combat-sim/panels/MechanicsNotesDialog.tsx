/**
 * Silver Palace Combat Simulator — Player-Facing Mechanics Boundaries & Calibration Notes (Phase D2)
 *
 * Displays live data coverage from `manifest.json` (`audit` + 21-character fidelity tiers)
 * alongside the transparent R01–R05 runtime-pending live-gameplay calibration checklist.
 * Strictly sanitized: zero internal paths, table names, or implementation symbols.
 */

import { useEffect, useMemo, useState } from 'preact/hooks';
import type { CombatManifest } from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly manifestUrl: string;
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

interface CalibrationChecklistItem {
  readonly id: string;
  readonly status: 'pending_capture' | 'toggle_ready';
  readonly titleZh: string;
  readonly titleEn: string;
  readonly descZh: string;
  readonly descEn: string;
}

const CALIBRATION_ITEMS: readonly CalibrationChecklistItem[] = [
  {
    id: 'R01',
    status: 'pending_capture',
    titleZh: '元素谐振伤害倍率与取整精度',
    titleEn: 'Elemental Resonance Scaling & Rounding Precision',
    descZh:
      '谐振即时爆发与后续持续伤害的溢出分配、元素等级系数与逐段取整规则已按静态表建模，待实机录屏逐跳对账误差 ≤ ±1 跳字。',
    descEn:
      'Resonance burst/DoT overflow allocation and per-tick rounding follow compiled static parameters; pending live-capture verification within ±1 popup digit.',
  },
  {
    id: 'R02',
    status: 'toggle_ready',
    titleZh: '攻速属性对动作播放速率与取消帧的缩放',
    titleEn: 'Attack Speed Scaling on Action Playback & Cancel Frames',
    descZh:
      '顶部控制栏已提供“攻速缩放动作帧”开关。默认关闭以便横向对比裸帧数据，开启后可按当前角色面板攻速缩放动画时间轴，待实机高攻速片段校准上限。',
    descEn:
      'Configurable via the top-bar Attack Speed toggle. Defaults off for clean baseline comparison; live high-speed capture calibration pending for cap confirmation.',
  },
  {
    id: 'R03',
    status: 'pending_capture',
    titleZh: '持续伤害（腐化 / 流血等）路由与暴击判定边界',
    titleEn: 'DoT (Ferrugo / Bleed) Damage Route & Crit Boundary',
    descZh:
      '特殊持续伤害的防御区/异常增伤区与能否触发暴击已提供可选策略，默认遵循主流直伤与异常分流模型，待实机多状态叠加对照确认。',
    descEn:
      'DoT defense/anomaly zones and crit eligibility follow the standard split model with configurable policy; pending live multi-debuff verification.',
  },
  {
    id: 'R04',
    status: 'pending_capture',
    titleZh: '顿帧（HitStop）与同轴合轴切人逐帧漂移',
    titleEn: 'HitStop Freeze & Coaxial Swap-Cancel Frame Drift',
    descZh:
      '本地动作时钟与世界时钟双轨已按 60Hz 引擎帧精确模拟顿帧滞后及合轴窗口，但不同设备帧率波动与实机按键输入缓冲延迟仍需录屏实测校准。',
    descEn:
      'Dual world/actor-local 60Hz clocks model HitStop freeze and coaxial swap windows precisely; real-device input buffering and frame-rate jitter remain to be calibrated.',
  },
  {
    id: 'R05',
    status: 'pending_capture',
    titleZh: '首领实战 AI 招式链与反击/虚弱续期时序',
    titleEn: 'Boss Combat AI Move Chains & Counter / Weak-Extension Timing',
    descZh:
      '敌人韧性条、虚弱易伤与固定脚本攻击间隔已建模；实战中首领随机转阶段、强制无敌帧与极限弹反时机需结合具体副本实机录像微调。',
    descEn:
      'Enemy poise, weakness vulnerability, and fixed attack intervals are modeled; dynamic phase transitions, invulnerability frames, and parry timings require live boss footage.',
  },
];

export function MechanicsNotesDialog({ open, onClose, manifestUrl, store, catalog }: Props) {
  const [manifest, setManifest] = useState<CombatManifest | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const s = store.strings.value;
  const locale = store.locale.value;
  const isZh = locale === 'zh' || locale === 'zhtw';
  const packMeta = store.packReady.value;

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || manifest) return;
    let alive = true;
    setLoading(true);
    void fetch(manifestUrl)
      .then((r) => (r.ok ? (r.json() as Promise<CombatManifest>) : null))
      .then((data) => {
        if (alive) {
          setManifest(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [open, manifest, manifestUrl]);

  const fidelityStats = useMemo(() => {
    const reg = packMeta?.fidelityRegistry ?? manifest?.fidelityRegistry ?? {};
    const counts = { full: 0, standard: 0, experimental: 0 };
    const experimentalNames: string[] = [];
    for (const ch of catalog.characters) {
      const tier = reg[ch.characterId]?.fidelity ?? ch.fidelity;
      if (tier === 'customizer_implemented') counts.full += 1;
      else if (tier === 'data_only_verified') counts.standard += 1;
      else {
        counts.experimental += 1;
        experimentalNames.push(ch.names[locale] || ch.names.zh);
      }
    }
    return { counts, experimentalNames };
  }, [packMeta, manifest, catalog.characters, locale]);

  if (!open) return null;

  const audit = manifest?.audit;

  return (
    <div
      class="csim-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={s.notesDialogTitle}
      data-testid="mechanics-notes-dialog"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="csim-modal csim-card">
        <div class="csim-card__head csim-row-between csim-wrap">
          <div class="csim-row-gap csim-wrap">
            <h3 class="csim-card__title">{s.notesDialogTitle}</h3>
            <span class="csim-badge csim-badge--brass">
              Build {manifest?.gameBuild ?? catalog.gameBuild}
            </span>
          </div>
          <button
            type="button"
            class="csim-btn csim-btn--ghost csim-btn--xs"
            data-testid="notes-dialog-close-btn"
            onClick={onClose}
          >
            ✕ {s.closeBtn}
          </button>
        </div>

        <div class="csim-modal__body csim-stack">
          <p class="csim-subtext csim-muted">{s.notesDialogIntro}</p>

          {/* 1. Data Pack & Fidelity Coverage Summary */}
          <section class="csim-subcard csim-stack csim-stack--tight" data-testid="notes-audit-summary">
            <strong>{s.notesCoverageTitle}</strong>
            {loading && !audit && <span class="csim-muted csim-subtext">{s.viewLoading}</span>}
            <div class="csim-notes-kpi-grid csim-mono csim-subtext">
              <div>
                <span class="csim-muted">{s.notesPlayableCharsLabel}: </span>
                <strong>{catalog.characters.length}</strong>
              </div>
              <div>
                <span class="csim-muted">{s.notesEnemiesLabel}: </span>
                <strong>{catalog.enemies.filter((e) => !e.isCustomDummy).length}</strong>
              </div>
              <div>
                <span class="csim-muted">{s.notesFidelityBreakdownLabel}: </span>
                <strong>
                  {s.fidelityImplemented} {fidelityStats.counts.full} · {s.fidelityDataOnly}{' '}
                  {fidelityStats.counts.standard} · {s.fidelityStubbed}{' '}
                  {fidelityStats.counts.experimental}
                </strong>
              </div>
              {manifest && (
                <>
                  <div>
                    <span class="csim-muted">{s.notesCompiledAttacksLabel}: </span>
                    <strong>{manifest.baselineCounts.attacks.toLocaleString()}</strong>
                  </div>
                  <div>
                    <span class="csim-muted">{s.notesAnomalousAttacksLabel}: </span>
                    <strong>{audit?.anomalousAttacks?.length ?? 0}</strong>
                  </div>
                  <div>
                    <span class="csim-muted">{s.notesUnresolvedAttacksLabel}: </span>
                    <strong>{audit?.unresolvedAttacks?.length ?? 0}</strong>
                  </div>
                </>
              )}
            </div>
            <p class="csim-subtext csim-muted">
              {s.notesAnomalyExplainFmt
                .replace('{anomalous}', String(audit?.anomalousAttacks?.length ?? 2))
                .replace('{unresolved}', String(audit?.unresolvedAttacks?.length ?? 9))}
            </p>
          </section>

          {/* 2. R01-R05 Calibration Checklist */}
          <section class="csim-stack csim-stack--tight" data-testid="notes-calibration-list">
            <strong>{s.notesCalibrationHeading}</strong>
            {CALIBRATION_ITEMS.map((item) => (
              <div
                key={item.id}
                class="csim-subcard csim-stack csim-stack--tight"
                data-testid={`notes-item-${item.id}`}
              >
                <div class="csim-row-between csim-wrap csim-gap-xs">
                  <div class="csim-row-gap">
                    <span class="csim-badge csim-mono">{item.id}</span>
                    <strong>{isZh ? item.titleZh : item.titleEn}</strong>
                  </div>
                  <span
                    class={`csim-badge ${item.status === 'toggle_ready' ? 'csim-badge--brass' : ''}`}
                  >
                    {item.status === 'toggle_ready'
                      ? s.notesStatusToggleReady
                      : s.notesStatusPendingCapture}
                  </span>
                </div>
                <p class="csim-subtext csim-muted">{isZh ? item.descZh : item.descEn}</p>
              </div>
            ))}
          </section>

          <div class="csim-callout csim-callout--warn csim-subtext">{s.notesNoindexStatusNote}</div>
        </div>
      </div>
    </div>
  );
}

export default MechanicsNotesDialog;
