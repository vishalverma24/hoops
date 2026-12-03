import { useState } from 'react';

type Props = {
  value: string;
  onChange: (v: string) => void;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  placeholder?: string;
  'aria-label'?: string;
};

/** Password field with a Show / Hide button, so people can check what they typed. */
export function PasswordInput({ value, onChange, ...rest }: Props) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        className="input w-full pr-20"
        type={shown ? 'text' : 'password'}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
      <button
        type="button"
        onClick={() => setShown((x) => !x)}
        aria-pressed={shown}
        aria-label={shown ? 'Hide password' : 'Show password'}
        className="absolute right-1 top-1/2 h-9 -translate-y-1/2 rounded-[8px] px-3 text-xs font-bold text-muted hover:bg-raised hover:text-ink"
      >
        {shown ? 'Hide' : 'Show'}
      </button>
    </div>
  );
}
