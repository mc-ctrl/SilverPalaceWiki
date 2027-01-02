/**
 * Silver Palace Combat Simulator — Reusable Wiki Specimen Capsule Icon (Phase V1)
 *
 * Reuses Wiki ItemBg rarity plates (`cap-1..5`) and preserves white-silhouette
 * contrast on Light Vellum via `.csim-mono-plate`.
 */

import { useEffect, useState } from 'preact/hooks';
import { withBase } from '../../../data/paths';

export interface EntityIconProps {
  readonly src?: string | null;
  readonly alt?: string;
  readonly size?: number;
  readonly width?: number;
  readonly height?: number;
  readonly rarity?: number | null;
  readonly fit?: 'cover' | 'contain';
  readonly round?: boolean;
  readonly monoPlate?: boolean;
  readonly fallbackText?: string;
  readonly className?: string;
}

export function EntityIcon({
  src,
  alt = '',
  size = 36,
  width,
  height,
  rarity,
  fit = 'cover',
  round = false,
  monoPlate = false,
  fallbackText = '?',
  className = '',
}: EntityIconProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const w = width ?? size;
  const h = height ?? size;
  const clampedRarity =
    typeof rarity === 'number' && Number.isFinite(rarity)
      ? Math.max(1, Math.min(5, Math.round(rarity)))
      : null;

  const classes = [
    'csim-entity-icon',
    clampedRarity ? `cap-${clampedRarity}` : '',
    fit === 'contain' ? 'is-contain' : '',
    round ? 'is-round' : '',
    monoPlate ? 'csim-mono-plate' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const resolvedSrc = src ? withBase(src) : null;
  const glyph = (fallbackText.trim()[0] ?? '?').toUpperCase();

  return (
    <span
      class={classes}
      style={{ width: `${w}px`, height: `${h}px`, fontSize: `${Math.max(11, Math.round(Math.min(w, h) * 0.42))}px` }}
      aria-hidden={alt === '' ? 'true' : undefined}
    >
      {resolvedSrc && !failed ? (
        <img
          src={resolvedSrc}
          alt={alt}
          width={w}
          height={h}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span class="csim-entity-icon__fallback">{glyph}</span>
      )}
    </span>
  );
}
