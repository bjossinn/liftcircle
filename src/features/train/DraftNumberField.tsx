import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { clearLocalDraft, formatNumber, parseNumberText, readLocalDraft, saveLocalDraft, useDraftRegistry, type DraftProblem } from './setDraft';

/**
 * Result of committing a value:
 * - true / undefined → handed to the save queue
 * - a string         → rejected by validation (not saved); shown as the field error, the draft stays
 * - false / Promise<false> → the save failed (storage error); the draft stays so nothing typed is lost
 */
export type CommitResult = void | boolean | string | Promise<boolean>;

export interface DraftNumberFieldProps {
  /** The saved value in display units (null = empty). */
  value: number | null;
  onCommit: (v: number | null) => CommitResult;
  ariaLabel?: string;
  label?: ReactNode;
  hint?: ReactNode;
  placeholder?: string;
  decimals?: boolean;
  min?: number;
  max?: number;
  className?: string;
  inputClassName?: string;
  /**
   * The value is a suggestion the person hasn't typed or confirmed (LoggedSet.suggested). It is shown faint and at
   * normal weight (placeholder-like, ≥ 3:1 in both themes) until they type in the field; committing it, even unchanged
   * (Enter or blur after typing), confirms it.
   */
  suggested?: boolean;
  /** Local-draft key (session:set:field). Enables restore after reload/close. */
  draftKey?: string;
  /** Lets the logger flush this set's fields before completing it. */
  setId?: string;
  /** Debounce before the typed value is written (ms). */
  debounceMs?: number;
  onEnter?: () => void;
  /** Validation error from the caller (e.g. after a failed "Done"). */
  error?: string | null;
}

export const DRAFT_DEBOUNCE_MS = 400;

/**
 * Controlled number field for workout logging. The typed text is kept as a draft (never clobbered while
 * focused, no remounts), mirrored to a local draft on every keystroke, saved after a short debounce, and
 * flushed on blur, Enter, unmount (navigation) and whenever the page asks (set completion, page hidden).
 * Unchanged values are never re-written, so a load entered in another unit keeps its exact physical value.
 */
export function DraftNumberField(props: DraftNumberFieldProps) {
  const { value, decimals = true, min, max, draftKey } = props;
  const auto = useId();
  const registry = useDraftRegistry();
  const { t, language } = useT();
  const [text, setTextState] = useState(() => formatNumber(value, language));
  // A parse problem is kept as a message key (shown in the current language); a caller's rejection is its own text.
  const [localProblem, setLocalError] = useState<DraftProblem | string | null>(null);
  const localError = localProblem == null ? null : typeof localProblem === 'string' ? localProblem : t(localProblem.key, localProblem.params);
  const langRef = useRef(language);
  langRef.current = language;
  const textRef = useRef(text);
  const dirty = useRef(false);
  // Set on the first keystroke: from then on the value is the person's own, shown at full strength straight away.
  const [typed, setTyped] = useState(false);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const opts = useRef({ decimals, min, max });
  opts.current = { decimals, min, max };

  const setText = (t: string) => {
    textRef.current = t;
    setTextState(t);
  };

  const flush = useCallback((): string | null => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (!dirty.current) return null;
    const p = parseNumberText(textRef.current, opts.current);
    if (p.kind === 'invalid') {
      setLocalError(p.problem);
      return p.reason;
    }
    const v = p.kind === 'empty' ? null : p.value;
    const key = propsRef.current.draftKey;
    dirty.current = false;
    // An unchanged value is not re-written, except a suggestion typed over with the same number: committing it confirms it.
    if (v === propsRef.current.value && !propsRef.current.suggested) {
      if (key) clearLocalDraft(key);
      setLocalError(null);
      return null;
    }
    const textAtCommit = textRef.current;
    const res = propsRef.current.onCommit(v);
    if (typeof res === 'string') {
      dirty.current = true; // rejected by validation: keep the draft visible and unsaved
      setLocalError(res);
      return res;
    }
    setLocalError(null);
    void Promise.resolve(res).then((ok) => {
      if (ok === false) {
        if (textRef.current === textAtCommit) dirty.current = true; // save failed: keep the draft
        return;
      }
      if (key && !dirty.current) clearLocalDraft(key);
    });
    return null;
  }, []);

  // Follow the saved value unless the user has an unsaved draft (or is typing the same number).
  useEffect(() => {
    if (dirty.current) return;
    const p = parseNumberText(textRef.current, opts.current);
    const same = (p.kind === 'number' && p.value === value) || (p.kind === 'empty' && value == null);
    if (same && focused.current) return;
    if (!same || textRef.current !== formatNumber(value, langRef.current)) setText(formatNumber(value, langRef.current));
  }, [value, language]);

  // Restore a draft left behind by a reload / closed tab, then save it.
  useEffect(() => {
    if (!draftKey) return;
    const d = readLocalDraft(draftKey);
    if (d == null) return;
    const p = parseNumberText(d, opts.current);
    if ((p.kind === 'number' && p.value === propsRef.current.value) || (p.kind === 'empty' && propsRef.current.value == null)) {
      clearLocalDraft(draftKey);
      return;
    }
    setText(d);
    dirty.current = true;
    flush();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Register with the page so it can flush before completion / when hidden; flush on unmount (navigation).
  useEffect(() => {
    const off = registry?.register({ setId: propsRef.current.setId, flush });
    return () => {
      off?.();
      flush();
    };
  }, [registry, flush]);

  const error = localError ?? props.error ?? null;
  const input = (
    <input
      id={auto}
      aria-label={props.ariaLabel}
      inputMode={decimals ? 'decimal' : 'numeric'}
      // Enter saves and closes the keyboard (no field-to-field traversal), so the key says Done.
      enterKeyHint="done"
      autoComplete="off"
      placeholder={props.placeholder}
      aria-invalid={!!error || undefined}
      data-suggested={props.suggested && !typed && value != null ? 'true' : undefined}
      title={error ?? undefined}
      className={clsx(
        // Workshop field: opaque field surface, 2 px functional border, 2 px corners, 48 px tall. Callers may add a type
        // role (.type-set-value) for the logger's 20/24 values.
        'w-full min-h-12 rounded-sm bg-field border-2 border-line-input px-2 text-[1rem] text-ink placeholder:text-faint focus:border-ink aria-[invalid=true]:border-danger tabular text-center',
        props.inputClassName,
        // Suggested (pre-filled, not yet the person's): faint and regular weight, so it never reads as a logged value.
        props.suggested && !typed && value != null && 'text-faint! font-normal!',
        'placeholder:font-normal',
      )}
      value={text}
      onFocus={(e) => {
        focused.current = true;
        e.currentTarget.select();
      }}
      onChange={(e) => {
        const typed = e.currentTarget.value;
        setText(typed);
        setTyped(true);
        dirty.current = true;
        const p = parseNumberText(typed, opts.current);
        setLocalError(p.kind === 'invalid' ? p.problem : null);
        if (propsRef.current.draftKey) saveLocalDraft(propsRef.current.draftKey, typed);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          timer.current = null;
          flush();
        }, propsRef.current.debounceMs ?? DRAFT_DEBOUNCE_MS);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          flush();
          e.currentTarget.blur();
          propsRef.current.onEnter?.();
        }
      }}
      onBlur={() => {
        focused.current = false;
        flush();
        if (!dirty.current) {
          const p = parseNumberText(textRef.current, opts.current);
          if (p.kind === 'number' && p.value === propsRef.current.value) setText(formatNumber(propsRef.current.value, langRef.current));
        }
      }}
    />
  );
  if (!props.label)
    return (
      <div className={props.className}>
        {input}
        {localError && (
          <p role="alert" className="text-[0.75rem] leading-4 text-danger mt-0.5">
            {localError}
          </p>
        )}
      </div>
    );
  return (
    <div className={props.className}>
      <label htmlFor={auto} className="block text-sm font-medium mb-1.5">
        {props.label}
      </label>
      {input}
      {error ? <p className="text-xs text-danger mt-1">{error}</p> : props.hint ? <p className="text-xs text-muted mt-1">{props.hint}</p> : null}
    </div>
  );
}
