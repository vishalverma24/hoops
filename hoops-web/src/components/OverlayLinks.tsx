import { useState } from 'react';
import type { Match } from '../api/types';

/**
 * Links for the live-stream scorebug (PRISM Live Studio / OBS "Web" source): this match, or the court, which follows
 * every game played on it, so it's set once per stream.
 */
export function OverlayLinks({ m }: { m: Match }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState('tl');
  const [scale, setScale] = useState('1');
  const origin = typeof window === 'undefined' ? '' : window.location.origin;
  const opts = (extra: Record<string, string> = {}) => {
    const q = new URLSearchParams(extra);
    if (pos !== 'tl') q.set('pos', pos);
    if (scale !== '1') q.set('scale', scale);
    const s = q.toString();
    return s ? `?${s}` : '';
  };
  const matchUrl = `${origin}/overlay/m/${m.id}${opts()}`;
  const courtUrl = m.court ? `${origin}/overlay/t/${m.tournamentId}${opts({ court: m.court })}` : null;
  return (
    <div className="mx-4 mt-3 rounded-[14px] border border-line bg-surface">
      <button type="button" onClick={() => setOpen((x) => !x)} aria-expanded={open}
        className="flex w-full items-center justify-between px-3.5 py-3 text-left text-sm font-bold">
        <span>📺 Live stream overlay</span>
        <span className="text-xs text-muted">{open ? 'Hide' : 'Show links'}</span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-line px-3.5 pb-3.5 pt-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs font-bold text-muted">
              Position on screen
              <select className="input" value={pos} onChange={(e) => setPos(e.target.value)}>
                <option value="tl">Top left</option>
                <option value="tc">Top centre</option>
                <option value="tr">Top right</option>
                <option value="bl">Bottom left</option>
                <option value="bc">Bottom centre</option>
                <option value="br">Bottom right</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-bold text-muted">
              Size
              <select className="input" value={scale} onChange={(e) => setScale(e.target.value)}>
                <option value="0.75">Small</option>
                <option value="1">Normal</option>
                <option value="1.5">Large</option>
                <option value="2">Extra large</option>
              </select>
            </label>
          </div>
          <LinkRow label="This match" hint="Score, clock, timeouts and team fouls for this game." url={matchUrl} />
          {courtUrl && (
            <LinkRow label={`${m.court} (follows every game)`} hint="Set it once: it switches to each new game on this court by itself." url={courtUrl} />
          )}
          <p className="text-xs text-muted">
            In PRISM Live Studio: add a <b>Web</b> source, paste the link and set its size to the stream's (e.g. 1920 × 1080).
            The background is see-through, so only the scorebug shows over the video. Anyone with the link can view it, like the live score page.
          </p>
        </div>
      )}
    </div>
  );
}

function LinkRow({ label, hint, url }: { label: string; hint: string; url: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      window.prompt('Copy this link', url);
    }
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-bold">{label}</span>
      <span className="text-xs text-muted">{hint}</span>
      <div className="flex items-center gap-2">
        <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="input min-w-0 flex-1 text-xs" aria-label={`${label} overlay link`} />
        <button type="button" onClick={copy} className="btn-primary shrink-0">{copied ? 'Copied' : 'Copy'}</button>
        <a href={url} target="_blank" rel="noreferrer" className="btn-ghost shrink-0">Open</a>
      </div>
    </div>
  );
}
