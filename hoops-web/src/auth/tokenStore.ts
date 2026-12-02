const KEY = 'hoops-token';

// Access token in memory + sessionStorage. Keep the refresh token in an
// HttpOnly cookie set by the backend in production rather than here.
let memory: string | null = null;

export const tokenStore = {
  get(): string | null {
    if (memory) return memory;
    try {
      memory = sessionStorage.getItem(KEY);
    } catch {
      /* ignore */
    }
    return memory;
  },
  set(token: string) {
    memory = token;
    try {
      sessionStorage.setItem(KEY, token);
    } catch {
      /* ignore */
    }
  },
  clear() {
    memory = null;
    try {
      sessionStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  },
};
