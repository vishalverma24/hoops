import { useTheme } from '../lib/theme';

/** Header button: switches between the light and dark themes (saved on this device). */
export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  const next = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="flex h-11 w-11 items-center justify-center rounded-control text-muted hover:bg-raised hover:text-ink"
    >
      {theme === 'dark' ? (
        // Sun: tap for light
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" />
        </svg>
      ) : (
        // Moon: tap for dark
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z" />
        </svg>
      )}
    </button>
  );
}

/** The HoopNation ball mark: the navy ball on light backgrounds, the white-ringed one on dark. */
export function BrandMark({ className }: { className?: string }) {
  const [theme] = useTheme();
  return <img src={theme === 'light' ? '/logo-light.svg' : '/logo-dark.svg'} alt="" aria-hidden="true" className={className} />;
}
