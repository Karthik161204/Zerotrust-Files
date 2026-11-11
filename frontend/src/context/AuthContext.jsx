import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../services/api.js';
import { DEV_IDENTITY, clearDevEmail } from '../services/devIdentity.js';

const THEME_STORAGE_KEY = 'zerotrustfiles-theme-by-user';
const AuthContext = createContext(null);

const readThemeMap = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) || '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
};

const getSystemTheme = () => (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const resolveTheme = (selectedTheme) => (selectedTheme === 'system' ? getSystemTheme() : selectedTheme);

const getThemeForUser = (email, fallback = 'system') => {
  if (!email) return fallback;
  const normalized = email.toLowerCase();
  const chosen = readThemeMap()[normalized];
  return chosen === 'light' || chosen === 'dark' || chosen === 'system' ? chosen : fallback;
};

const persistThemeForUser = (email, theme) => {
  const safeTheme = theme === 'light' || theme === 'dark' || theme === 'system' ? theme : 'system';
  const map = readThemeMap();
  map[email.toLowerCase()] = safeTheme;
  localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(map));
};

/**
 * Who is signed in comes ONLY from GET /api/me, i.e. the backend's IdentityContext.
 * The frontend never decides identity or access by itself.
 *
 * status: loading | authenticated | unauthenticated | forbidden | error
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, error: null });
  const [themePreference, setThemePreference] = useState('system');
  const { pathname } = useLocation();

  const refresh = useCallback(async () => {
    try {
      const user = await api.me();
      setState({ status: 'authenticated', user, error: null });
      setThemePreference(getThemeForUser(user.email, 'system'));
    } catch (error) {
      const status = error.status === 401 ? 'unauthenticated' : error.status === 403 ? 'forbidden' : 'error';
      setState({ status, user: null, error });
      setThemePreference('system');
    }
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const isAuthenticatedArea = pathname.startsWith('/app') || pathname.startsWith('/admin');
      const effectiveTheme = isAuthenticatedArea ? resolveTheme(themePreference) : 'light';
      document.documentElement.classList.toggle('dark', effectiveTheme === 'dark');
      document.documentElement.style.colorScheme = effectiveTheme === 'dark' ? 'dark' : 'light';
    };

    applyTheme();
    const listener = () => applyTheme();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
    mediaQuery.addListener(listener);
    return () => mediaQuery.removeListener(listener);
  }, [pathname, themePreference]);

  useEffect(() => { refresh(); }, [refresh]);

  const setTheme = useCallback((nextTheme) => {
    const safeTheme = nextTheme === 'light' || nextTheme === 'dark' || nextTheme === 'system' ? nextTheme : 'system';
    setThemePreference(safeTheme);
    if (state.user?.email) {
      persistThemeForUser(state.user.email, safeTheme);
    }
  }, [state.user?.email]);

  const logout = useCallback(() => {
    if (DEV_IDENTITY) {
      clearDevEmail();
      setState({ status: 'unauthenticated', user: null, error: null });
      setThemePreference('system');
      return;
    }
    // CLOUDFLARE ACCESS INTEGRATION POINT: end the Access session.
    window.location.href = import.meta.env.VITE_LOGOUT_URL || '/cdn-cgi/access/logout';
  }, []);

  const value = useMemo(() => ({
    ...state,
    theme: themePreference,
    effectiveTheme: resolveTheme(themePreference),
    setTheme,
    refresh,
    logout,
  }), [state, themePreference, setTheme, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
