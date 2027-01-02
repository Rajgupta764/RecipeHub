import { create } from 'zustand';
import axios from 'axios';
import { api, refreshSession, setAccessToken } from '../../lib/api';

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  role: 'USER' | 'ADMIN';
  emailVerifiedAt: string | null;
  createdAt: string;
}

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface RegisterInput {
  name: string;
  username: string;
  email: string;
  password: string;
}

interface AuthState {
  user: AuthUser | null;
  status: AuthStatus;
  /** Silent session restore: exchanges the refresh cookie for a token on boot. */
  bootstrap: () => Promise<void>;
  login: (emailOrUsername: string, password: string) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  /** Keep the store in sync after profile edits. */
  setUser: (user: AuthUser) => void;
}

/** Boot refresh retries so a restarting dev server, a cold Render API, or a
 *  flaky mobile connection does not log the user out; only a definitive
 *  401/403 means "no session". Transient failures keep retrying with a capped
 *  backoff instead of falling back to anonymous. */
const BOOTSTRAP_BACKOFF_MS = [500, 1_000, 2_000, 4_000, 8_000];
let bootstrapTask: Promise<void> | null = null;

function isDefinitiveAuthError(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const status = err.response?.status;
  return status === 401 || status === 403;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const useAuth = create<AuthState>((set) => {
  /** Never downgrade a session that completed while boot retries were running. */
  const goAnonymous = () => {
    if (useAuth.getState().status === 'authenticated') return;
    setAccessToken(null);
    set({ user: null, status: 'anonymous' });
  };

  return {
    user: null,
    status: 'loading',

    bootstrap: () => {
      if (bootstrapTask) return bootstrapTask;
      bootstrapTask = (async () => {
        for (let attempt = 0; ; attempt += 1) {
          // A login that completed while boot was retrying wins over the boot task.
          if (useAuth.getState().status === 'authenticated') return;
          const outcome = await refreshSession();
          if (outcome === 'unauthorized') {
            goAnonymous();
            return;
          }
          if (outcome === 'ok') {
            try {
              const me = await api.get<AuthUser>('/users/me');
              set({ user: me.data, status: 'authenticated' });
              return;
            } catch (err) {
              if (isDefinitiveAuthError(err)) {
                goAnonymous();
                return;
              }
              // Transient /users/me failure — fall through and retry.
            }
          }
          const delay =
            BOOTSTRAP_BACKOFF_MS[Math.min(attempt, BOOTSTRAP_BACKOFF_MS.length - 1)] ?? 8_000;
          await sleep(delay);
        }
      })().finally(() => {
        bootstrapTask = null;
      });
      return bootstrapTask;
    },

    login: async (emailOrUsername, password) => {
      const res = await api.post<{ accessToken: string; user: AuthUser }>('/auth/login', {
        emailOrUsername,
        password,
      });
      setAccessToken(res.data.accessToken);
      set({ user: res.data.user, status: 'authenticated' });
    },

    register: async (input) => {
      const res = await api.post<{ accessToken: string; user: AuthUser }>('/auth/register', input);
      setAccessToken(res.data.accessToken);
      set({ user: res.data.user, status: 'authenticated' });
    },

    logout: async () => {
      try {
        await api.post('/auth/logout');
      } catch {
        // Clearing the local session matters even if the call fails.
      }
      setAccessToken(null);
      set({ user: null, status: 'anonymous' });
    },

    setUser: (user) => set({ user }),
  };
});

// The API layer announces a definitively rejected refresh cookie; mirror it
// into the store (only from the authenticated state, so a stale event can
// never clobber a login that completed while the refresh was in flight).
if (typeof window !== 'undefined') {
  window.addEventListener('recipehub:session-expired', () => {
    if (useAuth.getState().status !== 'authenticated') return;
    setAccessToken(null);
    useAuth.setState({ user: null, status: 'anonymous' });
  });
}
