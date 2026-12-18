import clsx from 'clsx';
import type { Tournament } from '../api/types';
import { tournamentLogo } from '../lib/logos';

/** The tournament's logo, or its short code in a tile when it has none. size: px. */
export function TournamentLogo({ t, size = 80, className }: { t: Pick<Tournament, 'name' | 'logo' | 'shortCode'>; size?: number; className?: string }) {
  const src = tournamentLogo(t);
  const style = { width: size, height: size };
  return src ? (
    <img src={src} alt="" aria-hidden="true" style={style} loading="lazy" decoding="async"
      className={clsx('shrink-0 rounded-full object-cover', className)} />
  ) : (
    <div aria-hidden="true" style={{ ...style, fontSize: Math.round(size / 3.2) }}
      className={clsx('flex shrink-0 items-center justify-center rounded-control bg-accent-soft font-extrabold text-accent', className)}>
      {t.shortCode}
    </div>
  );
}
