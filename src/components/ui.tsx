/**
 * Shared accessible UI primitives. Every feature uses these so the app reads as one system.
 * Workshop contract (docs/specs/workshop.md §4): touch targets ≥ 48 px (primary buttons 56 px), 2 px corners on
 * controls and 0 px on sections, no shadows, 2 px functional borders on controls, visible focus, labels on every input.
 * Ember marks only the next action (charcoal label, 2 px charcoal outline); disabled states are solid.
 */
import clsx from 'clsx';
import {
  forwardRef, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
  type HTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { AlertTriangle, Check, Loader2, RefreshCw, X } from 'lucide-react';
import { useT, type Language } from '@/i18n';
import { useKeyboardInset } from '@/lib/chrome';

export { clsx as cx };

/**
 * A text action inside explanatory copy (Why?, Ask coach, Show all…): a real ≥ 44×44 px box, underlined, wrapping onto
 * its own line rather than crowding neighbours.
 */
/**
 * Shell status banners (sync, update, guest import, storage health, demo): an opaque raised band under a 1 px rule with
 * a 3 px semantic left edge and a tone-coloured icon; no translucent wash. It wraps: the message keeps a 12rem basis, so
 * at large text actions and the 48 px dismiss move under it instead of squeezing the text into a narrow column.
 */
export const bannerClass = (tone: 'info' | 'warn' | 'danger' | 'accent' | 'neutral' = 'neutral') =>
  clsx(
    'flex flex-wrap items-center gap-x-3 gap-y-1 bg-surface-2 text-ink border-b border-line border-l-[3px] px-4 py-1 min-h-12 text-[0.875rem] leading-5',
    { info: 'border-l-info', warn: 'border-l-warn', danger: 'border-l-danger', accent: 'border-l-accent', neutral: 'border-l-line-input' }[tone],
  );
/** The banner's message: takes the row while it fits, wraps under/over actions at large text. */
export const BANNER_TEXT = 'flex-1 basis-[12rem] min-w-0 break-words py-2';
export const ACTION_LINK = 'inline-flex items-center gap-1 min-h-12 min-w-12 font-medium underline underline-offset-2 text-left';

/**
 * Invisible touch-target extension, used only by borderless segmented choices inside their padded track (an ::after
 * box is positioned from the padding box, so it would come up short by the border width on a bordered control). Every
 * bordered control is a real ≥ 48 px box instead.
 */
const hit = {
  y4: "relative after:absolute after:inset-x-0 after:-inset-y-1", // borderless 40 px → 48 px tall
  y6: "relative after:absolute after:inset-x-0 after:-inset-y-2", // borderless 32 px → 48 px tall
};

/* --------------------------------------------------------------- Button */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
type Size = 'sm' | 'md' | 'lg';
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  block?: boolean;
}
const variants: Record<Variant, string> = {
  primary: 'ember-fill font-semibold',
  // Neutral fill, primary text, a 2 px functional boundary (no coloured icon wells).
  secondary: 'bg-surface-2 text-ink font-semibold hover:border-ink border-2 border-line-input',
  outline: 'border-2 border-line-input text-ink font-semibold hover:border-ink',
  // Visibly identifiable (semibold label) with a full target, no fill until hovered.
  ghost: 'text-ink font-semibold hover:bg-surface-2',
  // Kit destructive fill: charcoal label in dark, white in light. Pair it with destructive wording.
  danger: 'danger-fill font-semibold',
};
const sizes: Record<Size, string> = {
  // Direction B: the `icon` is 16 px on sm/md buttons and 20 px on the large primary CTA (sized here, not by callers).
  // sm and md are real 48 px boxes (sm only has a smaller label and padding); lg (the primary CTA) is 56 px and grows
  // with a wrapped label. Labels 16/24 Inter 600 (sm 14 px). 2 px corners.
  sm: 'min-h-12 px-3 text-sm rounded-sm gap-1.5 [&>svg]:size-4 [&>svg]:shrink-0',
  md: 'min-h-12 px-4 text-[1rem] leading-6 rounded-sm gap-2 [&>svg]:size-4 [&>svg]:shrink-0',
  lg: 'min-h-14 px-5 py-2 text-[1rem] leading-6 rounded-sm gap-2 [&>svg]:size-5 [&>svg]:shrink-0',
};
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, block, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(
        // A label wraps between words and, only when one word is wider than the space (a long Icelandic word at 200 %
        // text), inside it, so the button never overflows the screen.
        'pressable solid-disabled inline-flex items-center justify-center select-none disabled:pointer-events-none text-center [overflow-wrap:anywhere]',
        variants[variant],
        sizes[size],
        block && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
});

/**
 * Icon-only button: always a real 48×48 px box (`sm` is kept for compatibility and is the same size).
 * The Lucide child is sized automatically (Direction B): `iconSize` md = 20 px (default), lg = 24 px (back chevrons).
 */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; size?: 'sm' | 'md'; iconSize?: 'md' | 'lg' }>(
  function IconButton({ label, className, children, size = 'md', iconSize = 'md', type = 'button', ...rest }, ref) {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={clsx(
          'pressable inline-flex shrink-0 items-center justify-center rounded-sm text-ink hover:bg-surface-2 disabled:text-disabled-ink disabled:hover:bg-transparent',
          'size-12',
          iconSize === 'lg' ? '[&>svg]:size-6' : '[&>svg]:size-5',
          '[&>svg]:shrink-0',
          className,
        )}
        {...rest}
      >
        {children}
      </button>
    );
  },
);

/* ----------------------------------------------------------------- Card */
/**
 * Card variants, Workshop (docs/specs/workshop.md §4). The API is unchanged; the construction is flat: 0 px corners, no
 * shadow, no washes (the old `tint` prop and its aliases were removed in Workshop PR 4).
 *  - plain (default): a flat surface with a 1 px subtle rule.
 *  - grouped: ruled rows; the container is the same flat surface (rows divide themselves).
 *  - hero: an open composition: no fill, a 2 px top rule and vertical rhythm; the heading carries the weight.
 *  - achievement: a flat evidence band (raised surface) with a small accent-ink edge. No gold.
 * A card with onClick gets colour press feedback.
 */
export type CardVariant = 'plain' | 'grouped' | 'hero' | 'achievement';
const CARD_VARIANTS: Record<CardVariant, string> = {
  plain: 'rounded-none bg-surface border border-line',
  grouped: 'rounded-none bg-surface border border-line',
  hero: 'rounded-none border-t-2 border-line-input py-5',
  achievement: 'rounded-none bg-surface-2 border-l-[3px] border-accent px-4 py-4',
};
export function Card({ className, children, as: As = 'div', variant = 'plain', ...rest }: { className?: string; children: ReactNode; as?: 'div' | 'section' | 'article' | 'li'; variant?: CardVariant } & Record<string, unknown>) {
  return (
    <As className={clsx(CARD_VARIANTS[variant], typeof rest.onClick === 'function' && 'pressable cursor-pointer', className)} data-card={variant === 'plain' ? undefined : variant} {...rest}>
      {children}
    </As>
  );
}

/**
 * Section heading. `eyebrow` (default): a short sentence-case label, 14/20 semibold secondary text (Workshop: no
 * all-caps control panel). `heading`: 18/24 Inter semibold, for real section titles; long titles wrap, never shrink.
 */
export function SectionTitle({ children, action, id, variant = 'eyebrow' }: { children: ReactNode; action?: ReactNode; id?: string; variant?: 'eyebrow' | 'heading' }) {
  return (
    <div className={clsx('flex items-center justify-between gap-3', variant === 'heading' ? 'mt-6 mb-3' : 'mt-6 mb-2')}>
      <h2 id={id} className={variant === 'heading' ? 'type-section min-w-0 break-words' : 'text-[0.875rem] leading-5 font-semibold text-muted min-w-0 break-words'}>
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Badge({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'warn' | 'danger' | 'info'; className?: string }) {
  const tones = {
    neutral: 'bg-surface-2 text-muted',
    accent: 'bg-accent-soft text-accent',
    warn: 'bg-surface-2 text-warn',
    danger: 'bg-surface-2 text-danger',
    info: 'bg-surface-2 text-info',
  };
  // Compact rectangular label (2 px corners), semantic colour on the text only.
  return <span className={clsx('inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-semibold', tones[tone], className)}>{children}</span>;
}

/* ----------------------------------------------------------------- Form */
export function Field({ label, hint, error, children, htmlFor, className }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <div className={clsx('flex flex-col gap-1.5 min-w-0', className)}>
      <label htmlFor={htmlFor} className="text-[0.875rem] leading-5 font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const inputBase =
  'w-full min-h-12 rounded-sm bg-field border-2 border-line-input px-3 text-[1rem] text-ink placeholder:text-faint hover:border-muted focus:border-ink aria-[invalid=true]:border-danger disabled:bg-disabled disabled:text-disabled-ink disabled:border-disabled';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null; suffix?: ReactNode }>(
  function Input({ label, hint, error, suffix, className, id, ...rest }, ref) {
    const auto = useId();
    const iid = id ?? auto;
    const input = (
      <div className="relative">
        <input ref={ref} id={iid} aria-invalid={!!error || undefined} className={clsx(inputBase, suffix && 'pr-12', className)} {...rest} />
        {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted pointer-events-none">{suffix}</span>}
      </div>
    );
    if (!label) return input;
    return (
      <Field label={label} hint={hint} error={error} htmlFor={iid}>
        {input}
      </Field>
    );
  },
);

/** Numeric input that brings up the numeric keypad and accepts comma decimals. */
export function NumberInput({
  value, onChange, label, hint, error, suffix, decimals = true, min, max, step, placeholder, className, id, ariaLabel, onEnter, inputClassName,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  suffix?: ReactNode;
  decimals?: boolean;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  id?: string;
  ariaLabel?: string;
  onEnter?: () => void;
}) {
  const auto = useId();
  const iid = id ?? auto;
  const ref = useRef<HTMLInputElement>(null);
  const { language } = useT();
  // Keep the raw string while typing so "2." or "2," aren't clobbered.
  const raw = useRef<string>(numberInputText(value, language));
  if (ref.current && document.activeElement !== ref.current) raw.current = numberInputText(value, language);
  // The field is uncontrolled, so a language switch does not re-render its text: when it still shows the saved value
  // (unfocused, not edited), rewrite it with the new decimal separator. A draft (focused or edited) is left alone.
  const shownLanguage = useRef(language);
  useEffect(() => {
    const prev = shownLanguage.current;
    if (prev === language) return;
    shownLanguage.current = language;
    const input = ref.current;
    if (!input || document.activeElement === input) return;
    if (input.value === numberInputText(value, prev)) input.value = numberInputText(value, language);
  }, [language, value]);
  const el = (
    <div className={clsx('relative', className)}>
      <input
        ref={ref}
        id={iid}
        aria-label={ariaLabel}
        inputMode={decimals ? 'decimal' : 'numeric'}
        enterKeyHint="done"
        autoComplete="off"
        placeholder={placeholder}
        aria-invalid={!!error || undefined}
        className={clsx(inputBase, 'tabular text-center', suffix && 'pr-10', inputClassName)}
        defaultValue={numberInputText(value, language)}
        key={value == null ? 'empty' : String(value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.currentTarget.blur();
            onEnter?.();
          }
        }}
        onBlur={(e) => {
          const s = e.currentTarget.value.replace(',', '.').trim();
          if (s === '') return onChange(null);
          let n = Number(s);
          if (!isFinite(n)) {
            e.currentTarget.value = numberInputText(value, language);
            return;
          }
          if (!decimals) n = Math.round(n);
          if (min != null) n = Math.max(min, n);
          if (max != null) n = Math.min(max, n);
          if (n !== value) onChange(n);
          else e.currentTarget.value = numberInputText(n, language);
        }}
        data-step={step}
      />
      {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted pointer-events-none">{suffix}</span>}
    </div>
  );
  if (!label) return el;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid}>
      {el}
    </Field>
  );
}

/** The stored number as editable text: Icelandic shows a decimal comma (62,5); the stored value is unchanged. */
function numberInputText(value: number | null | undefined, language: Language): string {
  if (value == null) return '';
  const text = String(value);
  return language === 'is' ? text.replace('.', ',') : text;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null }>(
  function Textarea({ label, hint, error, className, id, ...rest }, ref) {
    const auto = useId();
    const iid = id ?? auto;
    const el = <textarea ref={ref} id={iid} aria-invalid={!!error || undefined} className={clsx(inputBase, 'py-2.5 min-h-24', className)} {...rest} />;
    if (!label) return el;
    return (
      <Field label={label} hint={hint} error={error} htmlFor={iid}>
        {el}
      </Field>
    );
  },
);

/** `className` styles the native control; `fieldClassName` sizes the labelled wrapper (e.g. its flex basis in a row). */
export function Select({ label, hint, error, className, fieldClassName, id, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label?: ReactNode; hint?: ReactNode; error?: string | null; fieldClassName?: string }) {
  const auto = useId();
  const iid = id ?? auto;
  const el = (
    <select id={iid} className={clsx(inputBase, 'appearance-none pr-8', className)} {...rest}>
      {children}
    </select>
  );
  if (!label) return el;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={iid} className={fieldClassName}>
      {el}
    </Field>
  );
}

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    // Text has a rem basis: beside the switch normally; at very large text it takes the line and the switch wraps under it
    // (right-aligned), and long words break rather than overflow.
    <div className="flex flex-wrap items-center justify-between gap-x-4 py-2 min-h-12">
      <div className="flex-1 basis-[10rem] min-w-0 [overflow-wrap:anywhere]">
        <label htmlFor={id} className="text-[1rem] leading-6 text-ink">
          {label}
        </label>
        {description && <p className="text-[0.875rem] leading-5 text-muted mt-0.5">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="group shrink-0 ml-auto inline-flex items-center justify-center h-12 w-14 -mr-1 rounded-sm disabled:cursor-not-allowed"
      >
        {/* A real 48 px box holding the flat rectangular switch; the thumb's position is the non-colour cue. */}
        <span aria-hidden className={clsx('relative block h-7 w-12 rounded-sm transition-colors duration-[120ms] border-2 group-disabled:bg-disabled group-disabled:border-disabled', checked ? 'bg-ember border-edge' : 'bg-surface-2 border-line-input')}>
          <span className={clsx('absolute left-0 top-0.5 size-5 rounded-[1px] transition-transform duration-[120ms]', checked ? 'translate-x-6 bg-accent-ink' : 'translate-x-0.5 bg-ink')} />
        </span>
      </button>
    </div>
  );
}

/**
 * Segmented single choice (radio group semantics). `scroll`: labels that can't fit scroll horizontally instead of
 * shrinking; each choice is then a real 44 px tall box (an invisible extension would be clipped by the scroller).
 */
/**
 * Single choice. `scroll`: one row that scrolls sideways. `wrap` (Workshop PR 2; PR 3): real 48 px options (at least 3rem wide) of equal
 * width on one row while their labels fit (basis 3rem, min-width fit-content), wrapping onto more rows at large text
 * instead of overflowing the screen; a single word wider than the row may break as a last resort.
 */
export function Segmented<T extends string | number>({ value, onChange, options, label, className, size = 'md', scroll, wrap }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label: string; className?: string; size?: 'sm' | 'md'; scroll?: boolean; wrap?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={clsx('flex p-1 rounded-sm bg-surface-2 border border-line gap-1', scroll && 'overflow-x-auto overscroll-x-contain', wrap && 'flex-wrap', className)}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'flex-1 rounded-sm px-2 font-medium transition-colors duration-[120ms]',
            // Workshop PR 4: at 175–200 % text the labels wrap inside their segment instead of pushing the row off screen.
            !scroll && 'min-w-0 break-words hyphens-auto',
            scroll ? 'min-h-12 text-sm shrink-0 whitespace-nowrap px-3' : wrap ? 'min-h-12 text-sm basis-12 min-w-fit [overflow-wrap:anywhere]' : size === 'md' ? `min-h-10 text-sm ${hit.y4}` : `min-h-8 text-xs ${hit.y6}`,
            // Selected: the selected surface plus a 2 px ink boundary and a heavier label (never colour alone; Workshop PR 4).
            o.value === value ? 'bg-accent-soft text-ink font-semibold shadow-[inset_0_0_0_2px_var(--c-text)]' : 'text-muted hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Multi-select chips (checkbox semantics). */
export function ChipGroup<T extends string | number>({ values, onChange, options, label, single }: { values: T[]; onChange: (v: T[]) => void; options: { value: T; label: ReactNode }[]; label: string; single?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = values.includes(o.value);
        return (
          <button
            key={String(o.value)}
            type="button"
            role={single ? 'radio' : 'checkbox'}
            aria-checked={on}
            onClick={() => onChange(single ? [o.value] : on ? values.filter((v) => v !== o.value) : [...values, o.value])}
            className={clsx(
              'pressable min-h-12 max-w-full px-3.5 rounded-sm border-2 text-[0.875rem] leading-5 inline-flex items-center gap-1.5 text-left',
              // Workshop: selected = ink edge, soft fill and a check (never colour alone).
              on ? 'bg-accent-soft border-ink text-ink font-semibold' : 'border-line-input text-ink hover:bg-surface-2',
            )}
          >
            {on && <Check className="size-4 text-ink shrink-0" strokeWidth={3} aria-hidden />}
            {/* Long (Icelandic) compound words wrap inside the chip at 175–200 % text instead of widening the page. */}
            <span className="min-w-0 break-words hyphens-auto py-1">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* --------------------------------------------------------------- States */
export function Spinner({ label }: { label?: string }) {
  const { t } = useT();
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label ?? t('common.loading')}…</span>
    </div>
  );
}

/** `illustration` (src/components/illustrations.tsx) replaces the small icon tile with a friendly drawing. */
export function EmptyState({ icon, illustration, title, body, action }: { icon?: ReactNode; illustration?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center px-6 py-10 gap-3">
      {illustration ? <div className="w-36 max-w-[60%]">{illustration}</div> : icon && <div className="size-12 rounded-sm bg-surface-2 flex items-center justify-center text-muted">{icon}</div>}
      <h3 className="text-lg font-bold">{title}</h3>
      {body && <p className="text-sm text-muted max-w-xs">{body}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title?: string; message?: string; onRetry?: () => void }) {
  const { t } = useT();
  return (
    <div role="alert" className="flex flex-col items-center text-center px-6 py-8 gap-3">
      <AlertTriangle className="size-6 text-danger" aria-hidden />
      <h3 className="text-base font-semibold">{title ?? t('common.error')}</h3>
      {message && <p className="text-sm text-muted max-w-xs">{message}</p>}
      {onRetry && (
        <Button onClick={onRetry} icon={<RefreshCw className="size-4" />}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

export function Notice({ tone = 'info', children, className }: { tone?: 'info' | 'warn' | 'danger' | 'accent'; children: ReactNode; className?: string }) {
  // Neutral, opaque surface; the tone is a short semantic edge (Workshop: no translucent washes).
  const t = { info: 'border-l-line-input', warn: 'border-l-warn', danger: 'border-l-danger', accent: 'border-l-success' };
  return <div className={clsx('rounded-sm bg-surface-2 text-ink border border-line border-l-[3px] px-3.5 py-3 text-sm [overflow-wrap:anywhere]', t[tone], className)}>{children}</div>;
}

/* ---------------------------------------------------------------- Sheet */
const SHEET_CLOSE_MS = 200;

/**
 * Bottom sheet on phones / centered dialog on larger screens, built on <dialog>
 * for native focus trapping, Escape handling and focus return on close.
 */
/** `dismissible={false}` locks the sheet while an irreversible action runs: Escape, a backdrop tap and the close button do
 *  nothing (the close button is disabled), so the person can't leave the action half-done behind a closed sheet. */
export function Sheet({ open, onClose, title, children, footer, wide, dismissible = true }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean; dismissible?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const kb = useKeyboardInset(open);
  const { t: tr } = useT();
  // Ignore insets too small to be a keyboard (browser toolbars collapsing etc.).
  const inset = kb > 80 ? kb : 0;
  // Keep the content for the closing slide-down (styles.css → dialog.sheet), then unmount it.
  const [mounted, setMounted] = useState(open);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (open) {
      setMounted(true);
      return;
    }
    const t = setTimeout(() => setMounted(false), SHEET_CLOSE_MS);
    return () => clearTimeout(t);
  }, [open]);
  const maxH = inset ? `calc(92dvh - ${inset}px)` : undefined;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === ref.current) onClose();
      }}
      style={inset ? { marginBottom: inset, maxHeight: maxH } : undefined}
      className={clsx(
        'sheet m-0 mt-auto sm:m-auto w-full max-w-none sm:max-w-lg bg-surface text-ink border border-line p-0',
        'rounded-t-sm sm:rounded-sm max-h-[92dvh]',
        wide && 'sm:max-w-2xl',
      )}
    >
      {(open || mounted) && (
        <div className="flex flex-col max-h-[92dvh]" style={maxH ? { maxHeight: maxH } : undefined}>
          {/* The title has a 12rem basis: beside the close button normally; at very large text (or a long Icelandic title) it
              takes the full line and wraps at word boundaries, and the close button moves under it at the right, instead of
              squeezing the title until words break mid-word. */}
          <div className="flex flex-wrap items-center gap-2 pl-5 pr-2 pt-3 pb-2">
            <h2 id={titleId} className="type-sheet flex-1 basis-[12rem] min-w-0 break-words">
              {title}
            </h2>
            <IconButton label={tr('common.close')} onClick={onClose} disabled={!dismissible} className="shrink-0 ml-auto">
              <X className="size-5" />
            </IconButton>
          </div>
          <div
            className={clsx('px-5 overflow-y-auto overscroll-contain', footer ? 'pb-4' : 'pb-[max(1rem,env(safe-area-inset-bottom))]')}
            onFocus={(e) => {
              // Keep the focused field visible above the keyboard once it has opened.
              const t = e.target as HTMLElement;
              if (t.matches?.('input, textarea, select, [contenteditable="true"]')) setTimeout(() => t.scrollIntoView?.({ block: 'nearest' }), 350);
            }}
          >
            {children}
          </div>
          {footer && <div className="px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-line flex flex-wrap gap-2 justify-end">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger, onConfirm, onCancel, busy, children }: { open: boolean; title: string; body?: ReactNode; confirmLabel?: string; cancelLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void; busy?: boolean; children?: ReactNode }) {
  const { t } = useT();
  // A destructive confirmation opens on the safe choice: Enter or Space on arrival keeps things as they are.
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open || !danger) return;
    const id = requestAnimationFrame(() => cancelRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open, danger]);
  // While the confirmed action runs (busy), nothing can dismiss the dialog: Cancel, the close button, Escape and the
  // backdrop are inert until it settles, so a cancel can't leave the action running behind a closed dialog.
  const cancel = () => {
    if (!busy) onCancel();
  };
  return (
    <Sheet
      open={open}
      onClose={cancel}
      dismissible={!busy}
      title={title}
      footer={
        <>
          <Button ref={cancelRef} variant="ghost" onClick={cancel} disabled={busy} data-safe-default={danger || undefined}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel ?? t('common.confirm')}
          </Button>
        </>
      }
    >
      {body && <div className="text-sm text-muted">{body}</div>}
      {children}
    </Sheet>
  );
}

/* --------------------------------------------------------------- Layout */
export function Page({ title, back, actions, children, className }: { title?: ReactNode; back?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={clsx('mx-auto w-full max-w-2xl px-4 pb-6', className)}>
      {(title || actions || back) && (
        // Wraps at large text (Workshop PR 3): the title keeps a 9rem basis, so beside a 48 px back button and header
        // actions it moves to its own line instead of breaking mid-word ("Æf/ing/ar" at 200 %).
        <header className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 pb-2 min-h-14">
          {back}
          {title && <h1 className="type-page flex-1 basis-[9rem] min-w-0 break-words">{title}</h1>}
          {actions && <div className="flex items-center gap-1 ml-auto">{actions}</div>}
        </header>
      )}
      {children}
    </div>
  );
}

export function ListRow({ title, subtitle, left, right, onClick, href, className }: { title: ReactNode; subtitle?: ReactNode; left?: ReactNode; right?: ReactNode; onClick?: () => void; href?: string; className?: string }) {
  const inner = (
    <>
      {left && <div className="shrink-0">{left}</div>}
      <div className="min-w-0 flex-1 text-left">
        <div className="text-[1rem] leading-6 font-medium break-words">{title}</div>
        {subtitle && <div className="text-[0.875rem] leading-5 text-muted break-words mt-0.5">{subtitle}</div>}
      </div>
      {right && <div className="shrink-0 text-muted">{right}</div>}
    </>
  );
  // An open row: rules come from the container (divide-y); 64 px when it shows a title and metadata. Names and details
  // wrap (Workshop lists: secondary details sit below the name, never cut off).
  const cls = clsx('flex items-center gap-3 w-full px-4 py-3 hover:bg-surface-2 transition-colors', subtitle ? 'min-h-16' : 'min-h-14', (href || onClick) && 'pressable', className);
  if (href)
    return (
      <a href={href} className={cls}>
        {inner}
      </a>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    );
  return <div className={cls}>{inner}</div>;
}

/**
 * A group of settings/account rows (Workshop "grouped rows"): an opaque band that runs to the page edges (it cancels the
 * 16 px page gutter), closed by 1 px rules above and below, with a rule between rows. Rows supply their own padding
 * (ListRow, or `px-4` around Toggles/fields). No card border, corners or shadow.
 */
export function RowGroup({ children, className, ...rest }: { children: ReactNode; className?: string } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={clsx('-mx-4 bg-surface border-y border-line divide-y divide-line', className)} data-flat="group" {...rest}>
      {children}
    </div>
  );
}
export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    // A factual metric: 14/20 label, 20/24 tabular value; both wrap at larger text instead of overflowing their column.
    <div className="flex flex-col min-w-0" data-stat>
      <span className="text-[0.875rem] leading-5 text-muted break-words">{label}</span>
      <span className="text-[1.25rem] leading-6 font-semibold tabular break-words">{value}</span>
      {sub && <span className="text-[0.875rem] leading-5 text-muted break-words">{sub}</span>}
    </div>
  );
}

export function ProgressBar({ value, max, label, tone = 'accent' }: { value: number; max: number; label: string; tone?: 'accent' | 'warn' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} className="h-2 bg-surface-2 overflow-hidden">
      <div className={clsx('h-full transition-[width] duration-200', tone === 'accent' ? 'bg-ember' : 'bg-warn')} style={{ width: `${pct}%` }} />
    </div>
  );
}
