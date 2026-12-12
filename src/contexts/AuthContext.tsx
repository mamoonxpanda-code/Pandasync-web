import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import { OWNER_PROFILE, type PlatformConfig, type UserProfile } from '../types';

export type PasscodeMode = 'env' | 'claimed' | 'unclaimed' | null;

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  authError: string | null;
  signingIn: boolean;
  platformConfig: PlatformConfig;
  usageToday: number;
  geminiConfigured: boolean;
  passcodeMode: PasscodeMode;
  adminSessionToken: string | null;
  pdfReadToken: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshUsageFromServer: () => Promise<void>;
  setUsageToday: (count: number) => void;
  updatePreferences: (prefs: { preferredLanguage?: 'english' | 'hinglish'; preferredSemester?: number }) => Promise<void>;
  getIdToken: () => Promise<string | null>;
  setupAdminPasscode: (password: string) => Promise<{ ok: boolean; error?: string }>;
  verifyAdminPasscode: (password: string) => Promise<{ ok: boolean; error?: string }>;
  lockAdminSession: () => void;
  clearAuthError: () => void;
}

const DEFAULT_CONFIG: PlatformConfig = {
  dailyAiLimit: 30,
  geminiModel: 'auto',
  aiEnabled: true,
  sitePrivateMode: true,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(DEFAULT_CONFIG);
  const [usageToday, setUsageToday] = useState(0);
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [passcodeMode, setPasscodeMode] = useState<PasscodeMode>(null);
  // Held strictly in React memory (never localStorage or sessionStorage)
  const [adminSessionToken, setAdminSessionToken] = useState<string | null>(null);
  const [pdfReadToken, setPdfReadToken] = useState<string | null>(null);

  // Sync platform config from Firestore (non-PII platform settings) + server health
  useEffect(() => {
    const configRef = doc(db, 'config', 'platform');
    const unsubscribe = onSnapshot(
      configRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const modelVal =
            data.geminiModel === 'gemini-4-hydrogen' ||
            data.geminiModel === 'gemini-3.5-flash-lite' ||
            data.geminiModel === 'auto'
              ? data.geminiModel
              : 'auto';
          setPlatformConfig({
            dailyAiLimit: typeof data.dailyAiLimit === 'number' ? data.dailyAiLimit : 30,
            geminiModel: modelVal,
            aiEnabled: typeof data.aiEnabled === 'boolean' ? data.aiEnabled : true,
            sitePrivateMode:
              typeof data.sitePrivateMode === 'boolean' ? data.sitePrivateMode : true,
            updatedAt: data.updatedAt ?? null,
          });
        }
      },
      () => {
        // Fallback to server health config
      }
    );

    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setGeminiConfigured(Boolean(data.geminiConfigured));
          if (data.aiConfig) {
            setPlatformConfig((prev) => ({
              ...prev,
              dailyAiLimit: data.aiConfig.dailyAiLimit ?? prev.dailyAiLimit,
              geminiModel: data.aiConfig.geminiModel ?? prev.geminiModel,
              aiEnabled: data.aiConfig.aiEnabled ?? prev.aiEnabled,
              sitePrivateMode:
                typeof data.aiConfig.sitePrivateMode === 'boolean'
                  ? data.aiConfig.sitePrivateMode
                  : prev.sitePrivateMode,
            }));
          }
        }
      })
      .catch(() => {});

    return unsubscribe;
  }, []);

  const refreshUsageFromServer = useCallback(async () => {
    const current = auth.currentUser;
    if (!current) {
      setUsageToday(0);
      setIsAdmin(false);
      setPasscodeMode(null);
      setAdminSessionToken(null);
      setPdfReadToken(null);
      return;
    }
    try {
      const token = await current.getIdToken();
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setIsAdmin(Boolean(data.isAdmin));
        setPasscodeMode(data.passcodeMode ?? null);
        setPdfReadToken(typeof data.pdfReadToken === 'string' ? data.pdfReadToken : null);
        setUsageToday(typeof data.usageToday === 'number' ? data.usageToday : 0);
        setGeminiConfigured(Boolean(data.geminiConfigured));
        if (typeof data.dailyLimit === 'number') {
          setPlatformConfig((prev) => ({
            ...prev,
            dailyAiLimit: data.dailyLimit,
            geminiModel: data.geminiModel || prev.geminiModel,
            aiEnabled: typeof data.aiEnabled === 'boolean' ? data.aiEnabled : prev.aiEnabled,
            sitePrivateMode:
              typeof data.sitePrivateMode === 'boolean'
                ? data.sitePrivateMode
                : prev.sitePrivateMode,
          }));
        }
      }
    } catch {
      const emailMatch =
        current.emailVerified &&
        current.email?.toLowerCase() === OWNER_PROFILE.authorizedEmail.toLowerCase();
      setIsAdmin(Boolean(emailMatch));
    }
  }, []);

  // Auth state listener & user profile bootstrap
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setIsAdmin(false);
        setUsageToday(0);
        setPasscodeMode(null);
        setAdminSessionToken(null);
        setPdfReadToken(null);
        setAuthReady(true);
        return;
      }

      const emailMatch =
        firebaseUser.emailVerified &&
        firebaseUser.email?.toLowerCase() === OWNER_PROFILE.authorizedEmail.toLowerCase();
      setIsAdmin(Boolean(emailMatch));

      const userRef = doc(db, 'users', firebaseUser.uid);
      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else if (firebaseUser.emailVerified && firebaseUser.email) {
          const newProfile = {
            uid: firebaseUser.uid,
            displayName: (firebaseUser.displayName || 'Student').slice(0, 120),
            email: firebaseUser.email.slice(0, 160),
            photoURL: (firebaseUser.photoURL || '').slice(0, 500),
            preferredLanguage: 'english' as const,
            preferredSemester: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          setProfile({
            ...newProfile,
            createdAt: null,
            updatedAt: null,
          });
        }
      } catch (err) {
        console.error('User profile sync error:', err);
      }

      // Ensure config/platform exists with Private Owner-Only mode enabled on first owner sign-in
      if (emailMatch) {
        try {
          const cfgRef = doc(db, 'config', 'platform');
          const cfgSnap = await getDoc(cfgRef);
          if (!cfgSnap.exists() || typeof cfgSnap.data()?.sitePrivateMode !== 'boolean') {
            await setDoc(cfgRef, {
              dailyAiLimit: DEFAULT_CONFIG.dailyAiLimit,
              geminiModel: DEFAULT_CONFIG.geminiModel,
              aiEnabled: DEFAULT_CONFIG.aiEnabled,
              sitePrivateMode: true,
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal
        }
      }

      await refreshUsageFromServer();
      setAuthReady(true);
    });

    return unsubscribe;
  }, [refreshUsageFromServer]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in window was closed before finishing. Try again whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Your browser blocked the sign-in popup. Please allow popups for PandaSync and try again.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error during Google sign-in. Please check your internet connection.');
      } else {
        setAuthError('Could not complete Google Sign-In right now. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setAdminSessionToken(null);
    setPdfReadToken(null);
    await firebaseSignOut(auth);
  }, []);

  const updatePreferences = useCallback(
    async (prefs: { preferredLanguage?: 'english' | 'hinglish'; preferredSemester?: number }) => {
      if (!user) return;
      const userPath = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const nextLang = prefs.preferredLanguage ?? profile?.preferredLanguage ?? 'english';
      const nextSem = prefs.preferredSemester ?? profile?.preferredSemester ?? 1;
      try {
        await updateDoc(userRef, {
          preferredLanguage: nextLang,
          preferredSemester: Math.max(1, Math.min(8, Math.round(nextSem))),
          updatedAt: serverTimestamp(),
        });
        setProfile((prev) =>
          prev ? { ...prev, preferredLanguage: nextLang, preferredSemester: nextSem } : prev
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, userPath);
      }
    },
    [user, profile]
  );

  const getIdToken = useCallback(async () => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  }, []);

  const setupAdminPasscode = useCallback(async (password: string) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please sign in with your owner Google account first.' };
    try {
      const res = await fetch('/api/admin/passcode/setup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Could not set Admin Panel password.' };
      setAdminSessionToken(data.sessionToken || null);
      setPasscodeMode(data.passcodeMode || 'claimed');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while saving Admin Panel password.' };
    }
  }, []);

  const verifyAdminPasscode = useCallback(async (password: string) => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { ok: false, error: 'Please sign in with your owner Google account first.' };
    try {
      const res = await fetch('/api/admin/passcode/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) return { ok: false, error: data.error || 'Incorrect Admin Panel password.' };
      setAdminSessionToken(data.sessionToken || null);
      setPasscodeMode(data.passcodeMode || 'claimed');
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while verifying Admin Panel password.' };
    }
  }, []);

  const lockAdminSession = useCallback(() => {
    setAdminSessionToken(null);
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isAdmin,
        authError,
        signingIn,
        platformConfig,
        usageToday,
        geminiConfigured,
        passcodeMode,
        adminSessionToken,
        pdfReadToken,
        signInWithGoogle,
        signOut,
        refreshUsageFromServer,
        setUsageToday,
        updatePreferences,
        getIdToken,
        setupAdminPasscode,
        verifyAdminPasscode,
        lockAdminSession,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
