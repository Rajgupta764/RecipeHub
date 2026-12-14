import { create } from 'zustand';
import { api, setAccessToken } from '../../lib/api';

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  role: 'USER' | 'ADMIN';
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

export const useAuth = create<AuthState>((set) => ({
  user: null,
  status: 'loading',

  bootstrap: async () => {
    try {
      const res = await api.post<{ accessToken: string }>('/auth/refresh');
      setAccessToken(res.data.accessToken);
      const me = await api.get<AuthUser>('/users/me');
      set({ user: me.data, status: 'authenticated' });
    } catch {
      setAccessToken(null);
      set({ user: null, status: 'anonymous' });
    }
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
}));
