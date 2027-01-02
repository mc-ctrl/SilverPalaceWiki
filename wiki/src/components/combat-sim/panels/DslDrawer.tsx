/**
 * Silver Palace Combat Simulator — Bidirectional Text DSL Drawer (M3c / B1)
 */

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  dslCatalogFromEntityCatalog,
  parseDslToScenario,
  scenarioToDsl,
  type CombatScenario,
  type DslDiagnostic,
} from '../../../combat/index.ts';
import type { CombatSimEntityCatalog } from '../../../data/combatSimCatalog';
import type { CombatWorkbenchStore } from '../store';

interface Props {
  readonly store: CombatWorkbenchStore;
  readonly catalog: CombatSimEntityCatalog;
}

export function DslDrawer({ store, catalog }: Props) {
  const dslCatalog = useMemo(() => dslCatalogFromEntityCatalog(catalog), [catalog]);
  const [dslText, setDslText] = useState('');
  const [dslDiagnostics, setDslDiagnostics] = useState<readonly DslDiagnostic[]>([]);
  const [dslCopied, setDslCopied] = useState(false);
  const dslEditedScenarioRef = useRef<CombatScenario | null>(null);

  const s = store.strings.value;
  const sc = store.scenario.value;

  useEffect(() => {
    if (!sc) return;
    if (dslEditedScenarioRef.current === sc) return;
    setDslText(scenarioToDsl(sc, dslCatalog));
    setDslDiagnostics([]);
  }, [sc, dslCatalog]);

  if (!sc) return null;

  return (
    <div class="csim-stack csim-dsl-editor" data-testid="dsl-editor-panel">
      <div class="csim-row-between">
        <h3 class="csim-section-label">{s.dslHeading}</h3>
        <div class="csim-row-gap">
          <button
            type="button"
            class="csim-btn csim-btn--xs"
            onClick={() => {
              const formatted = scenarioToDsl(sc, dslCatalog);
              setDslText(formatted);
              setDslDiagnostics([]);
            }}
          >
            {s.dslFormatBtn}
          </button>
          <button
            type="button"
            class="csim-btn csim-btn--brass csim-btn--xs"
            onClick={() => {
              void navigator.clipboard?.writeText?.(dslText);
              setDslCopied(true);
              window.setTimeout(() => setDslCopied(false), 1800);
            }}
          >
            {dslCopied ? s.dslCopied : s.dslCopyBtn}
          </button>
        </div>
      </div>

      <p class="csim-equip-desc">{s.dslHint}</p>

      <div class="csim-row-between">
        <span
          class={`csim-badge ${dslDiagnostics.length === 0 ? 'csim-badge--ok' : 'csim-badge--warn'}`}
          data-testid="dsl-status-badge"
        >
          {dslDiagnostics.length === 0
            ? s.dslStatusOk
            : s.dslStatusErrFmt.replace('{n}', String(dslDiagnostics.length))}
        </span>
      </div>

      <textarea
        class="csim-dsl-textarea csim-mono"
        rows={16}
        spellcheck={false}
        value={dslText}
        data-testid="dsl-textarea"
        onInput={(e) => {
          const nextText = (e.target as HTMLTextAreaElement).value;
          setDslText(nextText);
          const parsed = parseDslToScenario(nextText, sc, dslCatalog);
          setDslDiagnostics(parsed.diagnostics);
          if (parsed.ok) {
            dslEditedScenarioRef.current = parsed.scenario;
            store.updateScenario(() => parsed.scenario);
          }
        }}
      />

      {dslDiagnostics.length > 0 && (
        <ul class="csim-dsl-diag" data-testid="dsl-diagnostics">
          {dslDiagnostics.map((d, i) => (
            <li key={`${d.line}-${d.code}-${i}`} class="csim-mono">
              <strong>{s.dslLinePrefix.replace('{line}', String(d.line))}</strong>{' '}
              <span>[{d.code}]</span> {d.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
