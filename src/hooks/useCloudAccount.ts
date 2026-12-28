import { useCallback, useEffect, useRef, useState } from 'react';
import { UserClubProfile } from '../types/game';
import {
  AuthUserSummary,
  deleteCloudProfile,
  ensureGuestAuth,
  isAdminUser,
  linkOrRegisterEmail,
  linkOrSignInGoogle,
  loadCloudProfile,
  onAuthChange,
  refreshCurrentAuthUser,
  saveCloudProfile,
  sendResetPasswordEmail,
  sendVerificationEmailToCurrentUser,
  signInEmailPassword,
  signInExistingGoogleAccount,
  signOutFirebase,
} from '../services/cloudSaveService';
import { deleteTestCupLeaderboardEntry } from '../services/leaderboardService';
import {
  SanityRegressionAlert,
  clearRecoverySnapshots,
  evaluateProfileRegression,
  saveRecoverySnapshot,
} from '../services/safetyGuard';

export type SyncStatus = 'IDLE' | 'SYNCING' | 'SYNCED' | 'OFFLINE' | 'ERROR';

export interface CloudConflict {
  localProfile: UserClubProfile;
  cloudProfile: UserClubProfile;
  cloudUpdatedAtMs: number;
}

export interface CloudAccountState {
  authReady: boolean;
  user: AuthUserSummary | null;
  isAnonymous: boolean;
  isPermanentAccount: boolean;
  isEmailPasswordUser: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  providerLabel: string;
  syncStatus: SyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  pendingConflict: CloudConflict | null;
  sanityAlert: SanityRegressionAlert | null;
  syncNow: () => Promise<boolean>;
  allowIntentionalOverwrite: () => void;
  connectGoogle: () => Promise<{ ok: boolean; status: 'OK' | 'CREDENTIAL_IN_USE' | 'CANCELLED' | 'ERROR'; error?: string }>;
  signInExistingGoogle: () => Promise<{ ok: boolean; error?: string }>;
  connectEmail: (email: string, password: string) => Promise<{ ok: boolean; status: 'OK' | 'EMAIL_IN_USE' | 'ERROR'; verificationEmailSent?: boolean; error?: string }>;
  signInEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  sendVerificationEmail: () => Promise<{ ok: boolean; alreadyVerified?: boolean; error?: string }>;
  refreshVerificationStatus: () => Promise<{ verified: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  signOutAndClear: () => Promise<void>;
  resetClubWithCloud: () => Promise<void>;
  resolveConflict: (choice: 'USE_CLOUD' | 'USE_LOCAL') => Promise<void>;
  resolveSanityAlert: (choice: 'RESTORE_CLOUD' | 'FORCE_SAVE') => Promise<void>;
}

interface UseCloudAccountOptions {
  profile: UserClubProfile | null;
  replaceProfile: (next: UserClubProfile | null) => void;
  stampOwnerUid: (uid: string) => void;
  resetClub: () => void;
  clearSnapshots?: () => void;
}

function getProviderLabel(user: AuthUserSummary | null): string {
  if (!user) return 'Nepřihlášen';
  if (user.isAnonymous) return 'Host (anonymní účet)';
  const ids = user.providerIds;
  if (ids.includes('google.com')) return 'Google účet';
  if (ids.includes('password')) return 'E-mailový účet';
  return 'Propojený účet';
}

function hasMeaningfulDifference(a: UserClubProfile, b: UserClubProfile): boolean {
  return (
    a.clubName !== b.clubName ||
    a.collection.length !== b.collection.length ||
    a.wins + a.losses !== b.wins + b.losses ||
    a.coins !== b.coins
  );
}

export function useCloudAccount({
  profile,
  replaceProfile,
  stampOwnerUid,
  resetClub,
  clearSnapshots,
}: UseCloudAccountOptions): CloudAccountState {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('IDLE');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<CloudConflict | null>(null);
  const [sanityAlert, setSanityAlert] = useState<SanityRegressionAlert | null>(null);

  const profileRef = useRef<UserClubProfile | null>(profile);
  const userRef = useRef<AuthUserSummary | null>(user);
  const prevUserRef = useRef<AuthUserSummary | null>(null);
  const pendingConflictRef = useRef<CloudConflict | null>(pendingConflict);
  const sanityAlertRef = useRef<SanityRegressionAlert | null>(sanityAlert);
  const cloudBaselineRef = useRef<{ uid: string; profile: UserClubProfile } | null>(null);
  const bypassSanityOnceRef = useRef(false);
  const skipNextSyncUpdatedAtRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const guestRequestedRef = useRef(false);
  const hydratedUidRef = useRef<string | null>(null);

  profileRef.current = profile;
  userRef.current = user;
  pendingConflictRef.current = pendingConflict;
  sanityAlertRef.current = sanityAlert;

  const clearDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const performSave = useCallback(
    async (uid: string, targetProfile: UserClubProfile, force = false): Promise<boolean> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('OFFLINE');
        setSyncError('Zařízení je offline — postup čeká na připojení.');
        return false;
      }

      if (!force && !bypassSanityOnceRef.current && cloudBaselineRef.current?.uid === uid) {
        const regression = evaluateProfileRegression(
          cloudBaselineRef.current.profile,
          targetProfile
        );
        if (regression) {
          setSanityAlert(regression);
          setSyncStatus('ERROR');
          setSyncError(
            'Ochrana dat pozastavila přepsání cloudu (zjištěn pokles karet nebo zápasů).'
          );
          return false;
        }
      }

      bypassSanityOnceRef.current = false;
      setSyncStatus('SYNCING');
      setSyncError(null);
      const res = await saveCloudProfile(uid, targetProfile);
      if (res.ok) {
        cloudBaselineRef.current = { uid, profile: targetProfile };
        setSanityAlert(null);
        dirtyRef.current = false;
        setSyncStatus('SYNCED');
        setLastSyncedAt(Date.now());
        setSyncError(null);
        stampOwnerUid(uid);
        return true;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('OFFLINE');
      } else {
        setSyncStatus('ERROR');
      }
      setSyncError(res.error ?? 'Nepodařilo se uložit do cloudu.');
      return false;
    },
    [stampOwnerUid]
  );

  const allowIntentionalOverwrite = useCallback(() => {
    bypassSanityOnceRef.current = true;
    setSanityAlert(null);
  }, []);

  const syncNow = useCallback(async (): Promise<boolean> => {
    clearDebounce();
    const activeUser = userRef.current;
    const activeProfile = profileRef.current;
    if (
      !activeUser ||
      !activeProfile ||
      pendingConflictRef.current ||
      sanityAlertRef.current
    ) {
      return false;
    }
    return performSave(activeUser.uid, activeProfile);
  }, [clearDebounce, performSave]);

  // Listen to Firebase Auth state changes and hydrate from cloud
  useEffect(() => {
    let active = true;
    const unsub = onAuthChange((nextUser) => {
      if (!active) return;
      const prevUser = prevUserRef.current;
      prevUserRef.current = nextUser;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        hydratedUidRef.current = null;
        setSyncStatus('IDLE');
        setSyncError(null);
        return;
      }

      if (hydratedUidRef.current === nextUser.uid) {
        return;
      }
      hydratedUidRef.current = nextUser.uid;

      void (async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setSyncStatus('OFFLINE');
          setSyncError('Zařízení je offline — zobrazuji lokální klub.');
          return;
        }
        setSyncStatus('SYNCING');
        const cloud = await loadCloudProfile(nextUser.uid);
        if (!active) return;

        if (cloud.error) {
          setSyncStatus('ERROR');
          setSyncError(cloud.error);
          return;
        }

        const local = profileRef.current;

        if (!local && cloud.exists && cloud.profile) {
          const restored: UserClubProfile = {
            ...cloud.profile,
            ownerUid: nextUser.uid,
            updatedAt: cloud.updatedAtMs || cloud.profile.updatedAt || Date.now(),
          };
          cloudBaselineRef.current = { uid: nextUser.uid, profile: restored };
          skipNextSyncUpdatedAtRef.current = restored.updatedAt ?? null;
          replaceProfile(restored);
          dirtyRef.current = false;
          setSyncStatus('SYNCED');
          setLastSyncedAt(Date.now());
          setSyncError(null);
          return;
        }

        if (local && !cloud.exists) {
          const canAdoptLocal =
            !local.ownerUid ||
            local.ownerUid === nextUser.uid ||
            Boolean(prevUser?.isAnonymous && local.ownerUid === prevUser.uid);
          if (!canAdoptLocal) {
            cloudBaselineRef.current = null;
            dirtyRef.current = false;
            clearSnapshots?.();
            clearRecoverySnapshots();
            replaceProfile(null);
            setSyncStatus('IDLE');
            setSyncError(null);
            return;
          }
          await performSave(nextUser.uid, local);
          return;
        }

        if (local && cloud.exists && cloud.profile) {
          const localUpdatedAt = local.updatedAt ?? 0;
          const cloudUpdatedAt = cloud.updatedAtMs || cloud.profile.updatedAt || 0;
          cloudBaselineRef.current = {
            uid: nextUser.uid,
            profile: { ...cloud.profile, ownerUid: nextUser.uid, updatedAt: cloudUpdatedAt },
          };

          if (local.ownerUid === nextUser.uid) {
            if (cloudUpdatedAt > localUpdatedAt + 2000) {
              const restored: UserClubProfile = {
                ...cloud.profile,
                ownerUid: nextUser.uid,
                updatedAt: cloudUpdatedAt,
              };
              skipNextSyncUpdatedAtRef.current = restored.updatedAt ?? null;
              replaceProfile(restored);
              dirtyRef.current = false;
              setSyncStatus('SYNCED');
              setLastSyncedAt(Date.now());
              setSyncError(null);
            } else if (localUpdatedAt > cloudUpdatedAt + 2000) {
              await performSave(nextUser.uid, local);
            } else {
              dirtyRef.current = false;
              setSyncStatus('SYNCED');
              setLastSyncedAt(Date.now());
              setSyncError(null);
            }
            return;
          }

          // Different ownerUid: ask the user explicitly if clubs meaningfully differ
          if (hasMeaningfulDifference(local, cloud.profile)) {
            setPendingConflict({
              localProfile: local,
              cloudProfile: { ...cloud.profile, updatedAt: cloudUpdatedAt },
              cloudUpdatedAtMs: cloudUpdatedAt,
            });
            setSyncStatus('SYNCED');
            setSyncError(null);
          } else {
            const restored: UserClubProfile = {
              ...cloud.profile,
              ownerUid: nextUser.uid,
              updatedAt: cloudUpdatedAt,
            };
            skipNextSyncUpdatedAtRef.current = restored.updatedAt ?? null;
            replaceProfile(restored);
            dirtyRef.current = false;
            setSyncStatus('SYNCED');
            setLastSyncedAt(Date.now());
            setSyncError(null);
          }
          return;
        }

        // Neither local nor cloud profile exists yet
        setSyncStatus('IDLE');
        setSyncError(null);
      })();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [performSave, replaceProfile, clearSnapshots]);

  // Auto-create anonymous guest session when user has a local club so cloud backup works automatically
  useEffect(() => {
    if (!authReady || user || !profile || guestRequestedRef.current) return;
    guestRequestedRef.current = true;
    void (async () => {
      const res = await ensureGuestAuth();
      if (!res.user) {
        guestRequestedRef.current = false;
        if (res.error) {
          setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : 'ERROR');
          setSyncError(res.error);
        }
      }
    })();
  }, [authReady, user, profile]);

  // Debounced auto-save whenever local profile changes
  const profileUpdatedAt = profile?.updatedAt ?? null;
  useEffect(() => {
    if (!user || !profile || pendingConflict || sanityAlert) return;
    if (skipNextSyncUpdatedAtRef.current !== null && skipNextSyncUpdatedAtRef.current === profile.updatedAt) {
      skipNextSyncUpdatedAtRef.current = null;
      return;
    }

    dirtyRef.current = true;
    clearDebounce();
    debounceTimerRef.current = window.setTimeout(() => {
      const activeUser = userRef.current;
      const activeProfile = profileRef.current;
      if (activeUser && activeProfile && !pendingConflictRef.current && !sanityAlertRef.current) {
        void performSave(activeUser.uid, activeProfile);
      }
    }, 1500);

    return clearDebounce;
  }, [user, profileUpdatedAt, pendingConflict, sanityAlert, clearDebounce, performSave]); // eslint-disable-line react-hooks/exhaustive-deps

  // Flush pending changes when app goes to background or reconnects
  useEffect(() => {
    const onVisibilityChange = () => {
      if (
        document.visibilityState === 'hidden' &&
        dirtyRef.current &&
        userRef.current &&
        profileRef.current &&
        !pendingConflictRef.current &&
        !sanityAlertRef.current
      ) {
        clearDebounce();
        void performSave(userRef.current.uid, profileRef.current);
      }
    };
    const onOnline = () => {
      if (
        dirtyRef.current &&
        userRef.current &&
        profileRef.current &&
        !pendingConflictRef.current &&
        !sanityAlertRef.current
      ) {
        void performSave(userRef.current.uid, profileRef.current);
      } else if (syncStatus === 'OFFLINE') {
        setSyncStatus('SYNCED');
        setSyncError(null);
      }
    };
    const onOffline = () => {
      setSyncStatus('OFFLINE');
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [clearDebounce, performSave, syncStatus]);

  const connectGoogle = useCallback(async () => {
    const res = await linkOrSignInGoogle();
    if (res.status === 'OK' && res.user) {
      if (res.switchedAccount) {
        hydratedUidRef.current = null;
        setUser(res.user);
      } else {
        hydratedUidRef.current = res.user.uid;
        setUser(res.user);
        if (profileRef.current) {
          await performSave(res.user.uid, profileRef.current);
        }
      }
      return { ok: true, status: 'OK' as const };
    }
    return { ok: false, status: res.status, error: res.error };
  }, [performSave]);

  const signInExistingGoogle = useCallback(async () => {
    hydratedUidRef.current = null;
    const res = await signInExistingGoogleAccount();
    if (res.user) {
      setUser(res.user);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const connectEmail = useCallback(
    async (email: string, password: string) => {
      const res = await linkOrRegisterEmail(email, password);
      if (res.status === 'OK' && res.user) {
        if (res.switchedAccount) {
          hydratedUidRef.current = null;
          setUser(res.user);
        } else {
          hydratedUidRef.current = res.user.uid;
          setUser(res.user);
          if (profileRef.current) {
            await performSave(res.user.uid, profileRef.current);
          }
        }
        return {
          ok: true,
          status: 'OK' as const,
          verificationEmailSent: res.verificationEmailSent,
        };
      }
      return { ok: false, status: res.status, error: res.error };
    },
    [performSave]
  );

  const signInEmail = useCallback(async (email: string, password: string) => {
    hydratedUidRef.current = null;
    const res = await signInEmailPassword(email, password);
    if (res.user) {
      setUser(res.user);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const sendVerificationEmail = useCallback(async () => {
    const res = await sendVerificationEmailToCurrentUser();
    if (res.alreadyVerified) {
      const refreshed = await refreshCurrentAuthUser();
      if (refreshed.user) setUser(refreshed.user);
    }
    return res;
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    const res = await refreshCurrentAuthUser();
    if (res.user) setUser(res.user);
    return { verified: Boolean(res.user?.emailVerified), error: res.error };
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    return sendResetPasswordEmail(email);
  }, []);

  const signOutAndClear = useCallback(async () => {
    clearDebounce();
    const activeUser = userRef.current;
    const activeProfile = profileRef.current;
    if (
      activeUser &&
      activeProfile &&
      !pendingConflictRef.current &&
      !sanityAlertRef.current
    ) {
      await performSave(activeUser.uid, activeProfile);
    }
    await signOutFirebase();
    clearSnapshots?.();
    clearRecoverySnapshots();
    try {
      window.localStorage.removeItem('supercard_admin_3d_anim_v1');
    } catch {
      // Ignore storage errors
    }
    prevUserRef.current = null;
    guestRequestedRef.current = false;
    hydratedUidRef.current = null;
    cloudBaselineRef.current = null;
    bypassSanityOnceRef.current = false;
    dirtyRef.current = false;
    setPendingConflict(null);
    setSanityAlert(null);
    setLastSyncedAt(null);
    setSyncStatus('IDLE');
    setSyncError(null);
    replaceProfile(null);
  }, [clearDebounce, clearSnapshots, performSave, replaceProfile]);

  const resetClubWithCloud = useCallback(async () => {
    clearDebounce();
    dirtyRef.current = false;
    cloudBaselineRef.current = null;
    bypassSanityOnceRef.current = false;
    setPendingConflict(null);
    setSanityAlert(null);
    const activeUser = userRef.current;
    if (activeUser) {
      await Promise.all([
        deleteCloudProfile(activeUser.uid),
        deleteTestCupLeaderboardEntry(activeUser.uid),
      ]);
    }
    resetClub();
    setSyncStatus('IDLE');
    setLastSyncedAt(null);
  }, [clearDebounce, resetClub]);

  const resolveConflict = useCallback(
    async (choice: 'USE_CLOUD' | 'USE_LOCAL') => {
      const conflict = pendingConflictRef.current;
      const activeUser = userRef.current;
      if (!conflict || !activeUser) {
        setPendingConflict(null);
        return;
      }

      if (choice === 'USE_CLOUD') {
        saveRecoverySnapshot(conflict.localProfile, 'Před načtením jiného klubu z cloudu');
        const restored: UserClubProfile = {
          ...conflict.cloudProfile,
          ownerUid: activeUser.uid,
          updatedAt: conflict.cloudUpdatedAtMs || conflict.cloudProfile.updatedAt || Date.now(),
        };
        cloudBaselineRef.current = { uid: activeUser.uid, profile: restored };
        skipNextSyncUpdatedAtRef.current = restored.updatedAt ?? null;
        replaceProfile(restored);
        dirtyRef.current = false;
        setPendingConflict(null);
        setSanityAlert(null);
        setSyncStatus('SYNCED');
        setLastSyncedAt(Date.now());
        setSyncError(null);
      } else {
        const localFresh: UserClubProfile = {
          ...conflict.localProfile,
          ownerUid: activeUser.uid,
          updatedAt: Date.now(),
        };
        skipNextSyncUpdatedAtRef.current = localFresh.updatedAt ?? null;
        replaceProfile(localFresh);
        setPendingConflict(null);
        setSanityAlert(null);
        await performSave(activeUser.uid, localFresh, true);
      }
    },
    [performSave, replaceProfile]
  );

  const resolveSanityAlert = useCallback(
    async (choice: 'RESTORE_CLOUD' | 'FORCE_SAVE') => {
      const alert = sanityAlertRef.current;
      const activeUser = userRef.current;
      if (!alert || !activeUser) {
        setSanityAlert(null);
        return;
      }

      if (choice === 'RESTORE_CLOUD') {
        saveRecoverySnapshot(alert.candidateProfile, 'Před obnovou z cloudu (Sanity Guard)');
        const restored: UserClubProfile = {
          ...alert.baselineProfile,
          ownerUid: activeUser.uid,
          updatedAt: Date.now(),
        };
        cloudBaselineRef.current = { uid: activeUser.uid, profile: restored };
        skipNextSyncUpdatedAtRef.current = restored.updatedAt ?? null;
        replaceProfile(restored);
        dirtyRef.current = false;
        setSanityAlert(null);
        setSyncStatus('SYNCED');
        setLastSyncedAt(Date.now());
        setSyncError(null);
      } else {
        setSanityAlert(null);
        await performSave(activeUser.uid, alert.candidateProfile, true);
      }
    },
    [performSave, replaceProfile]
  );

  const isAnonymous = Boolean(user?.isAnonymous);
  const isPermanentAccount = Boolean(user && !user.isAnonymous);
  const isEmailPasswordUser = Boolean(
    user && !user.isAnonymous && user.providerIds.includes('password')
  );
  const isEmailVerified = Boolean(
    user &&
      !user.isAnonymous &&
      (user.emailVerified || user.providerIds.includes('google.com'))
  );
  const isAdmin = isAdminUser(user);

  return {
    authReady,
    user,
    isAnonymous,
    isPermanentAccount,
    isEmailPasswordUser,
    isEmailVerified,
    isAdmin,
    providerLabel: getProviderLabel(user),
    syncStatus,
    lastSyncedAt,
    syncError,
    pendingConflict,
    sanityAlert,
    syncNow,
    allowIntentionalOverwrite,
    connectGoogle,
    signInExistingGoogle,
    connectEmail,
    signInEmail,
    sendVerificationEmail,
    refreshVerificationStatus,
    resetPassword,
    signOutAndClear,
    resetClubWithCloud,
    resolveConflict,
    resolveSanityAlert,
  };
}
