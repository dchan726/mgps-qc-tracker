import { useEffect, useState } from 'react';
import {
  ACTIVE_INSPECTOR_STORAGE_KEY,
  LOCAL_ROLE_STORAGE_KEY,
  SESSION_ACTIVE_STORAGE_KEY,
} from '../config/constants';
import {
  isFirebaseConfigured,
  loginWithRole,
  logoutFirebase,
  subscribeAuthState,
} from '../services/firebase';
import type { UserRole } from '../types/qc';

const loadSavedLocalRole = (): UserRole | null => {
  try {
    const val = sessionStorage.getItem(LOCAL_ROLE_STORAGE_KEY);
    if (val === 'admin' || val === 'qc' || val === 'guest') return val;
  } catch {
    // ignore
  }
  return null;
};

const loadSavedInspector = (): string => {
  try {
    return sessionStorage.getItem(ACTIVE_INSPECTOR_STORAGE_KEY) || '';
  } catch {
    return '';
  }
};

export const useAuth = () => {
  const [role, setRole] = useState<UserRole | null>(() =>
    isFirebaseConfigured ? null : loadSavedLocalRole(),
  );
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(isFirebaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeInspector, setActiveInspector] = useState<string>(loadSavedInspector);

  useEffect(() => {
    if (!isFirebaseConfigured) {
      setIsAuthLoading(false);
      return;
    }

    const unsub = subscribeAuthState((resolvedRole) => {
      // Ensure a brand-new tab / browser window always starts at the login homepage
      // even if a legacy localPersistence Firebase session existed from earlier.
      let hasTabSession = false;
      try {
        hasTabSession = sessionStorage.getItem(SESSION_ACTIVE_STORAGE_KEY) === '1';
      } catch {
        hasTabSession = false;
      }

      if (resolvedRole && !hasTabSession) {
        setRole(null);
        setIsAuthLoading(false);
        void logoutFirebase();
        return;
      }

      setRole(resolvedRole);
      setIsAuthLoading(false);
      if (resolvedRole !== 'qc') {
        setActiveInspector('');
        try {
          sessionStorage.removeItem(ACTIVE_INSPECTOR_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
    });

    return () => unsub();
  }, []);

  const login = async (targetRole: UserRole, password = ''): Promise<boolean> => {
    setAuthError(null);
    setIsSubmitting(true);
    try {
      try {
        sessionStorage.setItem(SESSION_ACTIVE_STORAGE_KEY, '1');
      } catch {
        // ignore
      }

      if (isFirebaseConfigured) {
        await loginWithRole(targetRole, password);
      } else {
        setRole(targetRole);
        try {
          sessionStorage.setItem(LOCAL_ROLE_STORAGE_KEY, targetRole);
        } catch {
          // ignore
        }
      }

      if (targetRole !== 'qc') {
        setActiveInspector('');
        try {
          sessionStorage.removeItem(ACTIVE_INSPECTOR_STORAGE_KEY);
        } catch {
          // ignore
        }
      }
      return true;
    } catch (err) {
      try {
        sessionStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      } catch {
        // ignore
      }
      const msg = err instanceof Error ? err.message : '登入失敗';
      setAuthError(msg);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const logout = async (): Promise<void> => {
    setAuthError(null);
    setActiveInspector('');
    try {
      sessionStorage.removeItem(SESSION_ACTIVE_STORAGE_KEY);
      sessionStorage.removeItem(ACTIVE_INSPECTOR_STORAGE_KEY);
      sessionStorage.removeItem(LOCAL_ROLE_STORAGE_KEY);
    } catch {
      // ignore
    }

    if (isFirebaseConfigured) {
      await logoutFirebase();
    } else {
      setRole(null);
    }
  };

  const selectInspector = (name: string) => {
    const trimmed = name.trim();
    setActiveInspector(trimmed);
    try {
      sessionStorage.setItem(ACTIVE_INSPECTOR_STORAGE_KEY, trimmed);
    } catch {
      // ignore
    }
  };

  const clearInspector = () => {
    setActiveInspector('');
    try {
      sessionStorage.removeItem(ACTIVE_INSPECTOR_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  return {
    role,
    isAuthLoading,
    authError,
    isSubmitting,
    activeInspector,
    clearAuthError: () => setAuthError(null),
    login,
    logout,
    selectInspector,
    clearInspector,
  };
};
