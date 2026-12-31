import { useSyncExternalStore } from 'react';

/** Light or dark. index.html sets <html data-theme> before the page draws; this keeps it in step. */
export type Theme = 'light' | 'dark';

const KEY = 'hoopnation-theme';
const listeners = new Set<() => void>();

function current(): Theme {
  return document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
}

function apply(t: Theme) {
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#F5F6F8' : '#0F1115');
  listeners.forEach((l) => l());
}

/** Saves the choice on this device and switches straight away. */
export function setTheme(t: Theme) {
  try {
    localStorage.setItem(KEY, t);
  } catch {
    /* private mode: still switch for this visit */
  }
  apply(t);
}

// No saved choice yet: follow the device when it changes (e.g. phone switches to dark at night).
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', (e) => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    if (saved !== 'light' && saved !== 'dark') apply(e.matches ? 'light' : 'dark');
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

/** The theme in use, re-rendering when it changes. */
export function useTheme(): [Theme, (t: Theme) => void] {
  const theme = useSyncExternalStore(subscribe, current, () => 'dark' as Theme);
  return [theme, setTheme];
}
