/**
 * Theme choice UI shared by the first-launch picker and Settings → Appearance.
 * Previews are a miniature Today screen rendered with the theme's real tokens ([data-theme] on the preview element
 * scopes the CSS variables), so they always match the actual themes. They're decorative: the radio's name and
 * description carry the meaning for screen readers.
 */
import clsx from 'clsx';
import { Check, Dumbbell } from 'lucide-react';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { THEME_OPTIONS, type ResolvedTheme, type ThemeChoice } from './theme';
import { useT } from '@/i18n';

export function MiniToday({ theme, large }: { theme: ResolvedTheme; large?: boolean }) {
  const { t } = useT();
  // A miniature Workshop Today: canvas, a ruled open section with the ember Start button (charcoal edge and label),
  // and two facts split by a rule. No washes, shadows or decorative blue/gold (the real tokens, scoped by data-theme).
  return (
    <div data-theme={theme} aria-hidden className={clsx('bg-bg text-ink rounded-sm border border-line overflow-hidden select-none', large ? 'p-3 space-y-2' : 'p-2 space-y-1.5')}>
      <div className={clsx('wordmark leading-none', large ? 'text-base' : 'text-[11px]')}>{t('today.morning')}</div>
      <div className={clsx('border-t-2 border-line-input', large ? 'pt-2' : 'pt-1')}>
        <div className="flex items-center gap-1.5">
          <Dumbbell className={clsx('shrink-0 text-ink', large ? 'size-3.5' : 'size-2')} />
          <div className="min-w-0 flex-1">
            <div className={clsx('font-semibold truncate', large ? 'text-xs' : 'text-[8px]')}>{t('settings.themeSampleFullBody')}</div>
            <div className={clsx('text-muted', large ? 'text-[10px]' : 'hidden')}>{t('settings.themeSampleToday')}</div>
          </div>
        </div>
        <div className={clsx('rounded-[1px] bg-ember text-accent-ink border border-edge font-semibold text-center', large ? 'mt-2 py-1.5 text-[11px]' : 'mt-1 py-0.5 text-[7px]')}>{t('today.startWorkout')}</div>
      </div>
      <div className="grid grid-cols-2 border-t border-line divide-x divide-line">
        <div className={large ? 'pt-1.5 pr-2' : 'pt-1 pr-1'}>
          <div className={clsx('text-muted', large ? 'text-[9px]' : 'text-[6px]')}>{t('aiCard.macro.protein')}</div>
          <div className={clsx('font-bold tabular', large ? 'text-xs' : 'text-[8px]')}>96 g</div>
        </div>
        <div className={large ? 'pt-1.5 pl-2' : 'pt-1 pl-1'}>
          <div className={clsx('text-muted', large ? 'text-[9px]' : 'text-[6px]')}>{t('workout.share.records')}</div>
          <div className={clsx('font-bold tabular', large ? 'text-xs' : 'text-[8px]')}>
            <span className={clsx('inline-block bg-ember align-middle mr-1', large ? 'w-0.5 h-3' : 'w-px h-2')} />
            {t('settings.themeSampleNew')}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Match system: the two themes split diagonally, so it reads as "either". */
function SplitPreview({ large }: { large?: boolean }) {
  return (
    <div className="relative" aria-hidden>
      <MiniToday theme="dark" large={large} />
      <div className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]">
        <MiniToday theme="light" large={large} />
      </div>
    </div>
  );
}

/**
 * Radio group of the three choices with live previews (arrow keys move and select, like native radios).
 * `layout="cards"`: the picker (two big cards plus a smaller "Match my phone" row). `layout="compact"`: Settings.
 */
export function ThemeOptions({
  value, onChange, layout, systemLabel, labelledBy, systemTheme,
}: {
  value: ThemeChoice;
  onChange: (t: ThemeChoice) => void;
  layout: 'cards' | 'compact';
  systemLabel?: string;
  labelledBy?: string;
  /** The phone's current light/dark mode: while Match system is chosen, that theme's card is highlighted. */
  systemTheme?: ResolvedTheme;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const { t } = useT();
  // Plain objects in the current language (THEME_OPTIONS' labels are getters).
  const opts = THEME_OPTIONS.map((o) => ({ value: o.value, label: o.value === 'system' && systemLabel ? systemLabel : o.label, description: o.description }));
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + opts.length) % opts.length;
    onChange(opts[next].value);
    refs.current[next]?.focus();
  };
  const radio = (o: (typeof opts)[number], i: number, className: string, children: ReactNode) => (
    <button
      key={o.value}
      ref={(el) => {
        refs.current[i] = el;
      }}
      type="button"
      role="radio"
      aria-checked={value === o.value}
      aria-label={o.label}
      aria-describedby={`theme-desc-${layout}-${o.value}`}
      tabIndex={value === o.value ? 0 : -1}
      onClick={() => onChange(o.value)}
      onKeyDown={(e) => onKey(e, i)}
      className={clsx(
        // Flat rectangular choice: selected = ink border + selected surface + check (never colour alone); while Match
        // system is chosen, the phone's current theme has a dashed control border.
        'pressable relative text-left rounded-sm border-2 min-h-12 min-w-0 focus-visible:outline-offset-4',
        value === o.value ? 'border-ink bg-accent-soft' : value === 'system' && systemTheme === o.value ? 'border-line-input border-dashed bg-surface' : 'border-line-input bg-surface hover:bg-surface-2',
        className,
      )}
    >
      {children}
      {value === o.value && (
        <span className="absolute top-2 right-2 size-6 rounded-sm bg-ink text-bg flex items-center justify-center" data-testid="theme-check">
          <Check className="size-4" strokeWidth={3} aria-hidden />
        </span>
      )}
    </button>
  );
  const text = (o: (typeof opts)[number]) => (
    <>
      <span className="block font-semibold text-[1rem] leading-6 break-words">{o.label}</span>
      <span id={`theme-desc-${layout}-${o.value}`} className="block text-[0.875rem] leading-5 text-muted break-words">
        {o.description}
      </span>
    </>
  );

  if (layout === 'compact') {
    return (
      <div role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : t('settings.theme')} className="grid grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))] gap-2">
        {opts.map((o, i) =>
          radio(
            o,
            i,
            'p-2 flex flex-col gap-2',
            <>
              {o.value === 'system' ? <SplitPreview /> : <MiniToday theme={o.value} />}
              <span className="block font-semibold text-[0.875rem] leading-5 break-words hyphens-auto">{o.label}</span>
              <span id={`theme-desc-${layout}-${o.value}`} className="sr-only">
                {o.description}
              </span>
            </>,
          ),
        )}
      </div>
    );
  }
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : t('settings.theme')} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
        {opts.slice(0, 2).map((o, i) =>
          radio(
            o,
            i,
            'p-3 flex flex-col gap-3',
            <>
              <MiniToday theme={o.value as ResolvedTheme} large />
              <span>
                {text(o)}
                {value === 'system' && systemTheme === o.value && <span className="mt-1 inline-block rounded-sm bg-surface-2 text-ink border border-line-input text-[0.75rem] leading-4 font-semibold px-2 py-0.5">{t('settings.themePhoneNow')}</span>}
              </span>
            </>,
          ),
        )}
      </div>
      {radio(
        opts[2],
        2,
        'px-4 py-3 flex flex-wrap items-center gap-3',
        <>
          <span className="w-24 shrink-0">
            <SplitPreview />
          </span>
          <span className="min-w-0 flex-1 pr-8">{text(opts[2])}</span>
        </>,
      )}
    </div>
  );
}
