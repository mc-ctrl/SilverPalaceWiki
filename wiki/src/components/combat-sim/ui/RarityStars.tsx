/**
 * Silver Palace Combat Simulator — Mineral Rarity Star Strip (Phase V1)
 */

export interface RarityStarsProps {
  readonly rarity?: number | null;
  readonly className?: string;
}

export function RarityStars({ rarity, className = '' }: RarityStarsProps) {
  if (typeof rarity !== 'number' || !Number.isFinite(rarity)) return null;
  const clamped = Math.max(1, Math.min(5, Math.round(rarity)));
  return (
    <span
      class={`csim-rarity-stars csim-rarity-${clamped} ${className}`.trim()}
      aria-label={`${clamped}★`}
    >
      {'★'.repeat(clamped)}
    </span>
  );
}
