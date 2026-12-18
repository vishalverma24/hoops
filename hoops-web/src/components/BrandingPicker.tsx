import { useRef, useState } from 'react';
import { BUILT_IN_LOGOS, bannerFromFile, sponsorFromFile } from '../lib/logos';

export const MAX_SPONSORS = 6;

function useUpload(make: (f: File) => Promise<string>, onDone: (v: string) => void) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      onDone(await make(f));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }
  const field = (label: string) => (
    <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={label}
      onChange={(e) => onFile(e.target.files?.[0])} />
  );
  return { open: () => input.current?.click(), field, error, busy };
}

/** A wide banner across the top of the tournament's page (cropped to 3:1). */
export function BannerPicker({ value, onChange }: { value: string | null | undefined; onChange: (v: string | null) => void }) {
  const up = useUpload(bannerFromFile, onChange);
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-bold text-muted">Banner</span>
      {value ? (
        <div className="flex flex-col gap-2">
          <img src={value} alt="Banner preview" className="aspect-[3/1] w-full rounded-card border border-line object-cover" />
          <div className="flex gap-2">
            <button type="button" className="btn-ghost" onClick={up.open} disabled={up.busy}>Replace</button>
            <button type="button" className="btn-ghost text-live" onClick={() => onChange(null)}>Remove</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={up.open} disabled={up.busy}
          className="flex aspect-[3/1] w-full flex-col items-center justify-center gap-1 rounded-card border border-dashed border-line bg-surface text-sm font-bold text-muted hover:text-ink">
          <span className="text-2xl">+</span>
          {up.busy ? 'Preparing…' : 'Upload a banner'}
        </button>
      )}
      {up.field('Upload a banner')}
      <span className="text-xs text-muted">Wide image across the top of the tournament page, cropped to 3:1 (e.g. 1200 × 400).</span>
      {up.error && <p role="alert" className="text-sm font-semibold text-live">{up.error}</p>}
    </div>
  );
}

/** Sponsor / partner logos shown on the tournament's overview, in order. */
export function SponsorsPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const up = useUpload(sponsorFromFile, (v) => onChange([...value, v].slice(0, MAX_SPONSORS)));
  const full = value.length >= MAX_SPONSORS;
  const addBuiltIn = BUILT_IN_LOGOS.filter((l) => !value.includes(l.path));
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[13px] font-bold text-muted">Sponsors &amp; partners ({value.length}/{MAX_SPONSORS})</span>
      <div className="flex flex-wrap gap-2.5">
        {value.map((src, i) => (
          <div key={`${i}-${src.slice(-16)}`} className="flex flex-col items-center gap-1 rounded-card border border-line bg-surface p-2">
            <img src={src} alt={`Sponsor ${i + 1}`} className="h-16 w-28 object-contain" />
            <button type="button" className="text-xs font-bold text-live" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
          </div>
        ))}
        {!full && (
          <button type="button" onClick={up.open} disabled={up.busy}
            className="flex h-[92px] w-32 flex-col items-center justify-center gap-1 rounded-card border border-dashed border-line bg-surface text-xs font-bold text-muted hover:text-ink">
            <span className="text-2xl">+</span>
            {up.busy ? 'Preparing…' : 'Upload'}
          </button>
        )}
      </div>
      {!full && addBuiltIn.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-muted">Or add:</span>
          {addBuiltIn.map((l) => (
            <button key={l.path} type="button" className="rounded-full border border-line px-2.5 py-1 font-bold hover:border-accent" onClick={() => onChange([...value, l.path])}>
              {l.label}
            </button>
          ))}
        </div>
      )}
      {up.field('Upload a sponsor logo')}
      <span className="text-xs text-muted">Shown on the tournament overview. Logos are kept whole and shrunk to fit; transparent PNGs look best.</span>
      {up.error && <p role="alert" className="text-sm font-semibold text-live">{up.error}</p>}
    </div>
  );
}
