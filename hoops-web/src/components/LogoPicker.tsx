import clsx from 'clsx';
import { useRef, useState } from 'react';
import { BUILT_IN_LOGOS, logoFromFile } from '../lib/logos';

/**
 * Pick the tournament's logo: one the website ships with, or upload one (shrunk to 256px in the browser first).
 * value: a built-in path or a data URL; null = no logo.
 */
export function LogoPicker({ value, onChange }: { value: string | null | undefined; onChange: (v: string | null) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const uploaded = value?.startsWith('data:') ? value : null;

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      onChange(await logoFromFile(f));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (file.current) file.current.value = '';
    }
  }

  const tile = (selected: boolean) =>
    clsx('flex flex-col items-center gap-1.5 rounded-card border p-2.5 text-xs font-bold', selected ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-surface text-muted hover:text-ink');

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-[13px] font-bold text-muted">Logo</legend>
      <div className="flex flex-wrap gap-2.5">
        {BUILT_IN_LOGOS.map((l) => (
          <button key={l.path} type="button" aria-pressed={value === l.path} className={tile(value === l.path)} onClick={() => onChange(l.path)}>
            <img src={l.path} alt="" className="h-16 w-16 rounded-full object-cover" />
            <span className="max-w-[96px] truncate">{l.label}</span>
          </button>
        ))}
        {uploaded && (
          <button type="button" aria-pressed className={tile(true)}>
            <img src={uploaded} alt="" className="h-16 w-16 rounded-full object-cover" />
            <span>Uploaded</span>
          </button>
        )}
        <button type="button" className={tile(false)} onClick={() => file.current?.click()}>
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-line text-2xl">+</span>
          <span>Upload</span>
        </button>
        <button type="button" aria-pressed={!value} className={tile(!value)} onClick={() => onChange(null)}>
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-raised text-[11px]">None</span>
          <span>No logo</span>
        </button>
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Upload a logo"
        onChange={(e) => onFile(e.target.files?.[0])} />
      <span className="text-xs text-muted">Shown large on the tournament card. Uploads are cropped to a square; a round logo on a plain background looks best.</span>
      {error && <p role="alert" className="text-sm font-semibold text-live">{error}</p>}
    </fieldset>
  );
}
