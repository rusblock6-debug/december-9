import { create } from 'zustand';

import type { AuthResponse, LoginPayload } from '../services/api';
import { fetchProfile, login, setAuthToken } from '../services/api';
import type { UserProfile } from '../types/domain';

interface AuthState {
  token: string | null;
  user: UserProfile | null;
  loading: boolean;
  initialized: boolean;
  error?: string;
  login: (payload: LoginPayload) => Promise<AuthResponse>;
  logout: () => void;
  bootstrap: () => Promise<void>;
}

const TOKEN_KEY = 'dashboard_token';

export const useAuthStore = create<AuthState>((set, get) => ({
  token: typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null,
  user: null,
  loading: false,
  initialized: false,
  error: undefined,
  async login(payload: LoginPayload) {
    set({ loading: true, error: undefined });
    try {
      const response = await login(payload);
      localStorage.setItem(TOKEN_KEY, response.accessToken);
      setAuthToken(response.accessToken);
      set({ token: response.accessToken, user: response.user, loading: false });
      return response;
    } catch (error) {
      set({ error: 'Не удалось войти. Проверьте учетные данные.', loading: false });
      throw error;
    }
  },
  logout() {
    localStorage.removeItem(TOKEN_KEY);
    setAuthToken(null);
    set({ token: null, user: null, error: undefined });
  },
  async bootstrap() {
    const { initialized, token, user } = get();
    if (initialized) {
      return;
    }
    if (!token) {
      set({ initialized: true });
      return;
    }
    setAuthToken(token);
    if (user) {
      set({ initialized: true });
      return;
    }
    set({ loading: true });
    try {
      const profile = await fetchProfile();
      set({ user: profile, initialized: true, loading: false });
    } catch (error) {
      localStorage.removeItem(TOKEN_KEY);
      setAuthToken(null);
      set({ token: null, user: null, initialized: true, loading: false });
    }
  },
}));




