/**
 * The Hard Earned mark ("02 Added Load"): the H is the dumbbell. The uprights and bar take the theme ink (chalk on
 * dark, charcoal on light) and the two outer plates are always Ember. Drawn inline from the same geometry as the
 * launcher icons (scripts/brand/build-brand.mjs → brandPaths.ts), so it is crisp at any size and follows the theme
 * without a second asset. The lockup sets HARD EARNED as outlined Barlow Semi Condensed 700 paths, not live text.
 * The motto belongs only to brand moments, never under every card.
 */
import clsx from 'clsx';
import { MARK_H, MARK_PLATES, WORDMARK } from './brandPaths';
import { BRAND } from '@/config/brand';
import { useT } from '@/i18n';

const MARK_W = 768;
const MARK_HEIGHT = 400;
const GAP = 112;

function MarkShapes() {
  return (
    <>
      {MARK_H.map(([x, y, w, h], i) => (
        <rect key={`h${i}`} x={x} y={y} width={w} height={h} rx={4} fill="var(--c-text)" data-part="h" />
      ))}
      {MARK_PLATES.map(([x, y, w, h], i) => (
        <rect key={`p${i}`} x={x} y={y} width={w} height={h} rx={4} fill="var(--c-ember)" data-part="plate" />
      ))}
    </>
  );
}

/** The mark alone. `size` is its width in px (height ≈ 0.52 × width). Decorative: the name is always nearby. */
export function BrandMark({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <span className={clsx('inline-flex shrink-0 items-center p-1.5', className)} data-testid="brand-mark">
      <svg
        viewBox={`0 0 ${MARK_W} ${MARK_HEIGHT}`}
        width={size}
        height={(size * MARK_HEIGHT) / MARK_W}
        aria-hidden="true"
        focusable="false"
        className="block"
      >
        <MarkShapes />
      </svg>
    </span>
  );
}

/** Horizontal lockup: mark + HARD EARNED. `height` in px; it is the accessible name of the brand. */
export function BrandLockup({ height = 28, className }: { height?: number; className?: string }) {
  const w = MARK_W + GAP + WORDMARK.width;
  const tx = MARK_W + GAP - WORDMARK.x0 * WORDMARK.scale;
  const ty = (MARK_HEIGHT - 200) / 2;
  return (
    <svg
      viewBox={`0 0 ${w} ${MARK_HEIGHT}`}
      height={height}
      width={(height * w) / MARK_HEIGHT}
      role="img"
      aria-label={BRAND.name}
      className={clsx('block max-w-full h-auto shrink-0', className)}
      data-testid="brand-lockup"
    >
      <MarkShapes />
      <path transform={`translate(${tx} ${ty}) scale(${WORDMARK.scale})`} fill="var(--c-text)" d={WORDMARK.d} />
    </svg>
  );
}

/** Lockup and the primary line. `title` adds a heading (e.g. "Welcome to Hard Earned"). */
export function BrandMoment({ title, size = 56 }: { title?: string; size?: number }) {
  const { t } = useT();
  return (
    <div className="min-w-0">
      <BrandLockup height={Math.round(size / 2)} />
      <div className="text-sm text-muted mt-2">{t('brand.tagline')}</div>
      {title && <div className="font-semibold text-ink mt-1">{title}</div>}
    </div>
  );
}
