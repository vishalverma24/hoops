import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../lib/theme';
import { api, USE_MOCKS } from '../api/client';

/** The bits of Google Identity Services (accounts.google.com/gsi/client) this button uses. */
interface GoogleId {
  initialize(o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: 'popup'; auto_select?: boolean }): void;
  renderButton(el: HTMLElement, o: Record<string, string | number>): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

const SCRIPT = 'https://accounts.google.com/gsi/client';
let scriptLoading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  scriptLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptLoading = null; reject(new Error("Couldn't load Google sign-in")); };
    document.head.appendChild(s);
  });
  return scriptLoading;
}

/**
 * "Continue with Google". Shows nothing until the server says Google sign-in is set up (it hands out the Client ID,
 * so it's configured once, on the server). onCredential gets the ID token Google returns.
 */
export function GoogleSignInButton({ onCredential, disabled }: { onCredential: (credential: string) => void; disabled?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  callback.current = onCredential;
  const [clientId, setClientId] = useState<string | null>(null);
  const [theme] = useTheme();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (USE_MOCKS) return;
    let gone = false;
    api<{ clientId?: string | null }>('/auth/google')
      .then((c) => { if (!gone && c?.clientId) setClientId(c.clientId); })
      .catch(() => { /* server asleep or Google sign-in off: just no button */ });
    return () => { gone = true; };
  }, []);

  useEffect(() => {
    if (!clientId || !box.current) return;
    let gone = false;
    loadScript()
      .then(() => {
        const id = window.google?.accounts.id;
        if (gone || !id || !box.current) return;
        id.initialize({
          client_id: clientId,
          ux_mode: 'popup',
          callback: (r) => { if (r.credential) callback.current?.(r.credential); },
        });
        box.current.innerHTML = '';
        id.renderButton(box.current, {
          type: 'standard', theme: theme === 'light' ? 'outline' : 'filled_black', size: 'large', text: 'continue_with', shape: 'pill',
          logo_alignment: 'center', width: Math.min(box.current.offsetWidth || 320, 400),
        });
      })
      .catch((e: Error) => setError(e.message));
    return () => { gone = true; };
  }, [clientId, theme]);

  if (!clientId) return null;
  return (
    <div className="flex flex-col gap-3">
      <div ref={box} aria-label="Continue with Google" className={disabled ? 'pointer-events-none opacity-60' : ''} style={{ minHeight: 44 }} />
      {error && <p className="text-xs text-muted">{error}</p>}
      <div className="flex items-center gap-3 text-xs font-bold text-muted">
        <span className="h-px flex-1 bg-line" />or with email<span className="h-px flex-1 bg-line" />
      </div>
    </div>
  );
}
