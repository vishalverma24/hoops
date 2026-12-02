import clsx from 'clsx';
import { useSearchParams } from 'react-router-dom';
import type { Tournament } from '../api/types';

/**
 * The selected age group, kept in the URL (?group=) so it survives switching tabs and sharing links.
 * required: always one group (tables, brackets). Otherwise null means "all groups".
 */
export function useAgeGroupFilter(t: Tournament, required: boolean): [string | null, (id: string | null) => void] {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get('group');
  const valid = t.ageGroups.some((g) => g.id === fromUrl) ? fromUrl : null;
  const value = valid ?? (required && t.ageGroups.length ? t.ageGroups[0].id : null);
  const set = (id: string | null) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (id) n.set('group', id);
      else n.delete('group');
      return n;
    }, { replace: true });
  return [value, set];
}

/** Pill tabs for a tournament's age groups. Renders nothing when the tournament has none. */
export function AgeGroupTabs({ tournament, value, onChange, allowAll }: {
  tournament: Tournament;
  value: string | null;
  onChange: (id: string | null) => void;
  allowAll?: boolean;
}) {
  if (tournament.ageGroups.length === 0) return null;
  const options = [...(allowAll ? [{ id: null as string | null, name: 'All ages' }] : []), ...tournament.ageGroups];
  return (
    <div role="tablist" aria-label="Age group" className="flex gap-1.5 overflow-x-auto px-5 pt-4">
      {options.map((g) => (
        <button
          key={g.id ?? 'all'}
          role="tab"
          aria-selected={value === g.id}
          onClick={() => onChange(g.id)}
          className={clsx(
            'whitespace-nowrap rounded-full border px-3.5 py-2 text-[13px] font-bold',
            value === g.id ? 'border-accent bg-accent-soft text-accent' : 'border-line text-muted hover:text-ink',
          )}
        >
          {g.name}
        </button>
      ))}
    </div>
  );
}
