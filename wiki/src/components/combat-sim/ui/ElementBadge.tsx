/**
 * Silver Palace Combat Simulator — Official 7-Element Badge (Phase V1)
 *
 * Single source of truth consuming `catalog.elements` (color icon + 12-locale name)
 * and `--elem-1..7` design tokens.
 */

import type { CombatSimEntityCatalog, SimElementDef } from '../../../data/combatSimCatalog';
import type { Locale } from '../../../data/i18n';
import { withBase } from '../../../data/paths';

export interface ElementBadgeProps {
  readonly elementId?: number | null;
  readonly elementKey?: string | null;
  readonly catalog: CombatSimEntityCatalog;
  readonly locale: Locale;
  readonly iconOnly?: boolean;
  readonly className?: string;
}

export function resolveCatalogElement(
  catalog: CombatSimEntityCatalog,
  elementId?: number | null,
  elementKey?: string | null,
): SimElementDef | undefined {
  const list = catalog.elements;
  if (!list || list.length === 0) return undefined;
  if (typeof elementId === 'number') {
    return list.find((e) => e.id === elementId);
  }
  if (elementKey) {
    const norm = elementKey.trim().toLowerCase();
    return list.find(
      (e) =>
        e.key.toLowerCase() === norm ||
        e.names.zh.trim().toLowerCase() === norm ||
        e.names.en.trim().toLowerCase() === norm,
    );
  }
  return undefined;
}

export function ElementBadge({
  elementId,
  elementKey,
  catalog,
  locale,
  iconOnly = false,
  className = '',
}: ElementBadgeProps) {
  const def = resolveCatalogElement(catalog, elementId, elementKey);
  if (!def) return null;

  const label = def.names[locale] || def.names.en || def.names.zh;
  const iconUrl = def.colorIcon ? withBase(def.colorIcon) : def.icon ? withBase(def.icon) : null;

  return (
    <span
      class={`csim-elem-badge csim-elem-${def.id} ${iconOnly ? 'csim-elem-badge--icon-only' : ''} ${className}`.trim()}
      title={label}
    >
      {iconUrl && (
        <img
          src={iconUrl}
          alt={iconOnly ? label : ''}
          width={14}
          height={14}
          loading="lazy"
          decoding="async"
        />
      )}
      {!iconOnly && <span>{label}</span>}
    </span>
  );
}
