import { useEffect, useRef, useState } from 'react';
import { dmyToIso, isoToDmy } from '../lib/scoring';

type Props = {
  /** YYYY-MM-DD, or '' when empty. */
  value: string;
  onChange: (iso: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  className?: string;
  'aria-label'?: string;
  title?: string;
};

/**
 * Date field that always reads dd/mm/yyyy, whatever the browser's language (the built-in date box shows
 * mm/dd/yyyy on some computers). Type the date, or pick it with the calendar button.
 */
export function DateInput({ value, onChange, min, max, required, disabled, id, className, title, ...aria }: Props) {
  const [text, setText] = useState(isoToDmy(value));
  const textRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  // Follow changes from outside (picker, form reset), without fighting what's being typed.
  useEffect(() => {
    if ((dmyToIso(text) ?? '') !== value) setText(isoToDmy(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Browser-native validation messages for half-typed or out-of-range dates.
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const iso = dmyToIso(text);
    let msg = '';
    if (text && !iso) msg = 'Enter the date as dd/mm/yyyy';
    else if (iso && min && iso < min) msg = `Date must be on or after ${isoToDmy(min)}`;
    else if (iso && max && iso > max) msg = `Date must be on or before ${isoToDmy(max)}`;
    el.setCustomValidity(msg);
  }, [text, min, max]);

  function type(raw: string) {
    // Keep digits, add the slashes as you type: 06122026 → 06/12/2026.
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    const t = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean).join('/');
    setText(t);
    onChange(dmyToIso(t) ?? '');
  }

  return (
    <div className="relative">
      <input
        ref={textRef}
        id={id}
        className={`input w-full pr-11 ${className ?? ''}`}
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        required={required}
        disabled={disabled}
        title={title}
        value={text}
        onChange={(e) => type(e.target.value)}
        {...aria}
      />
      <button
        type="button"
        disabled={disabled}
        aria-label="Pick a date"
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[8px] text-muted hover:bg-raised hover:text-ink"
        onClick={() => {
          const el = pickerRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
          if (el?.showPicker) el.showPicker();
          else el?.focus();
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
      </button>
      {/* Hidden native picker, only used for its calendar. */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-1 h-px w-9 opacity-0"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
