import { useCallback, useEffect, useRef, useState } from 'react';
import { UserClubProfile } from '../types/game';
import { auth } from '../services/firebase';
import {
  AuthUserSummary,
  deleteCloudProfile,
  isAdminUser,
  linkGoogleToCurrentUser,
  linkPasswordToCurrentUser,
  loadCloudProfile,
  onAuthChange,
  refreshCurrentAuthUser,
  registerEmailAccount,
  registerWithGoogleAccount,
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
  isHydratingCloud: boolean;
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
  registerGoogle: () => Promise<{
    ok: boolean;
    status: 'OK' | 'NEEDS_PASSWORD_LINK' | 'CANCELLED' | 'ERROR';
    alreadyExisted?: boolean;
    attemptedEmail?: string;
    error?: string;
  }>;
  signInExistingGoogle: () => Promise<{
    ok: boolean;
    status: 'OK' | 'NOT_REGISTERED' | 'NEEDS_PASSWORD_LINK' | 'CANCELLED' | 'ERROR';
    attemptedEmail?: string;
    error?: string;
  }>;
  registerEmail: (
    email: string,
    password: string
  ) => Promise<{
    ok: boolean;
    status: 'OK' | 'EMAIL_IN_USE' | 'ERROR';
    verificationEmailSent?: boolean;
    error?: string;
  }>;
  signInEmail: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; linkedGoogle?: boolean; error?: string }>;
  linkGoogleProvider: () => Promise<{ ok: boolean; error?: string }>;
  linkPasswordProvider: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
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

export function hasClubProgress(p: UserClubProfile | null | undefined): boolean {
  if (!p) return false;
  return (
    (p.wins ?? 0) > 0 ||
    (p.losses ?? 0) > 0 ||
    (p.packsOpened ?? 0) > 0 ||
    (p.testCup10?.gamesPlayed ?? 0) > 0 ||
    Boolean(p.testCup10?.starterBonusClaimed) ||
    (p.collection?.length ?? 0) > 20 ||
    (p.eventHistory?.length ?? 0) > 0 ||
    (p.exhibitionHistory?.length ?? 0) > 0 ||
    (p.collection ?? []).some(
      (c) => (c.level ?? 1) > 1 || (c.xp ?? 0) > 0 || (c.careerStats?.gamesPlayed ?? 0) > 0
    )
  );
}

function getProviderLabel(user: AuthUserSummary | null): string {
  if (!user || user.isAnonymous) return 'Nepřihlášen';
  const ids = user.providerIds;
  if (ids.includes('google.com') && ids.includes('password')) return 'Google + E-mailový účet';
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
  const [isHydratingCloud, setIsHydratingCloud] = useState(false);
  const [user, setUser] = useState<AuthUserSummary | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('IDLE');
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<CloudConflict | null>(null);
  const [sanityAlert, setSanityAlert] = useState<SanityRegressionAlert | null>(null);

  const profileRef = useRef<UserClubProfile | null>(profile);
  const userRef = useRef<AuthUserSummary | null>(user);
  const pendingConflictRef = useRef<CloudConflict | null>(pendingConflict);
  const sanityAlertRef = useRef<SanityRegressionAlert | null>(sanityAlert);
  const cloudBaselineRef = useRef<{ uid: string; profile: UserClubProfile } | null>(null);
  const bypassSanityOnceRef = useRef(false);
  const skipNextSyncUpdatedAtRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const hydrationSeqRef = useRef(0);
  const activeHydratedUidRef = useRef<string | null>(null);
  const allowAdoptPreviewRef = useRef(false);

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

  const purgeForeignLocalState = useCallback(() => {
    clearSnapshots?.();
    clearRecoverySnapshots();
    try {
      window.localStorage.removeItem('supercard_admin_3d_anim_v1');
    } catch {
      // Ignore storage errors
    }
    replaceProfile(null);
    profileRef.current = null;
  }, [clearSnapshots, replaceProfile]);

  const performSave = useCallback(
    async (uid: string, targetProfile: UserClubProfile, force = false): Promise<boolean> => {
      if (!auth.currentUser || auth.currentUser.isAnonymous || auth.currentUser.uid !== uid) {
        return false;
      }
      if (targetProfile.ownerUid && targetProfile.ownerUid !== uid) {
        return false;
      }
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
      activeUser.isAnonymous ||
      !activeProfile ||
      activeHydratedUidRef.current !== activeUser.uid ||
      activeProfile.ownerUid !== activeUser.uid ||
      pendingConflictRef.current ||
      sanityAlertRef.current
    ) {
      return false;
    }
    return performSave(activeUser.uid, activeProfile);
  }, [clearDebounce, performSave]);

  // Listen to Firebase Auth state changes and strictly isolate + hydrate per UID
  useEffect(() => {
    let active = true;
    const unsub = onAuthChange((nextUser) => {
      if (!active) return;

      hydrationSeqRef.current += 1;
      const seq = hydrationSeqRef.current;
      clearDebounce();
      dirtyRef.current = false;
      activeHydratedUidRef.current = null;
      setPendingConflict(null);
      setSanityAlert(null);

      // Immediately reject and sign out any lingering anonymous session
      if (nextUser?.isAnonymous) {
        setUser(null);
        setAuthReady(true);
        setIsHydratingCloud(false);
        cloudBaselineRef.current = null;
        setSyncStatus('IDLE');
        setSyncError(null);
        if (
          profileRef.current &&
          (profileRef.current.ownerUid || hasClubProgress(profileRef.current))
        ) {
          purgeForeignLocalState();
        }
        void signOutFirebase();
        return;
      }

      if (!nextUser) {
        setUser(null);
        setAuthReady(true);
        setIsHydratingCloud(false);
        cloudBaselineRef.current = null;
        setSyncStatus('IDLE');
        setSyncError(null);
        if (
          profileRef.current &&
          (profileRef.current.ownerUid || hasClubProgress(profileRef.current))
        ) {
          purgeForeignLocalState();
        }
        return;
      }

      // Synchronous foreign-profile purge BEFORE async cloud fetch
      if (
        profileRef.current &&
        ((profileRef.current.ownerUid && profileRef.current.ownerUid !== nextUser.uid) ||
          (!profileRef.current.ownerUid && hasClubProgress(profileRef.current)))
      ) {
        purgeForeignLocalState();
      }

      setUser(nextUser);
      setAuthReady(true);
      setIsHydratingCloud(true);
      setSyncStatus('SYNCING');
      setSyncError(null);

      void (async () => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          if (!active || seq !== hydrationSeqRef.current) return;
          setIsHydratingCloud(false);
          setSyncStatus('OFFLINE');
          setSyncError('Zařízení je offline — zobrazuji lokální klub.');
          if (profileRef.current?.ownerUid === nextUser.uid) {
            activeHydratedUidRef.current = nextUser.uid;
          }
          return;
        }

        const cloud = await loadCloudProfile(nextUser.uid);
        if (
          !active ||
          seq !== hydrationSeqRef.current ||
          !auth.currentUser ||
          auth.currentUser.uid !== nextUser.uid
        ) {
          return;
        }

        if (cloud.error) {
          setIsHydratingCloud(false);
          setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'OFFLINE' : 'ERROR');
          setSyncError(cloud.error);
          if (profileRef.current?.ownerUid === nextUser.uid) {
            activeHydratedUidRef.current = nextUser.uid;
          }
          return;
        }

        const local = profileRef.current;

        if (cloud.exists && cloud.profile) {
          const cloudUpdatedAt = cloud.updatedAtMs || cloud.profile.updatedAt || Date.now();
          const restoredCloud: UserClubProfile = {
            ...cloud.profile,
            ownerUid: nextUser.uid,
            updatedAt: cloudUpdatedAt,
          };
          cloudBaselineRef.current = { uid: nextUser.uid, profile: restoredCloud };
          allowAdoptPreviewRef.current = false;

          if (local && local.ownerUid === nextUser.uid) {
            const localUpdatedAt = local.updatedAt ?? 0;
            if (localUpdatedAt > cloudUpdatedAt + 2000 && hasMeaningfulDifference(local, cloud.profile)) {
              setPendingConflict({
                localProfile: local,
                cloudProfile: restoredCloud,
                cloudUpdatedAtMs: cloudUpdatedAt,
              });
              setSyncStatus('SYNCED');
              setSyncError(null);
            } else if (cloudUpdatedAt > localUpdatedAt + 2000) {
              skipNextSyncUpdatedAtRef.current = restoredCloud.updatedAt ?? null;
              replaceProfile(restoredCloud);
              dirtyRef.current = false;
              setSyncStatus('SYNCED');
              setLastSyncedAt(Date.now());
              setSyncError(null);
            } else if (localUpdatedAt > cloudUpdatedAt + 2000) {
              activeHydratedUidRef.current = nextUser.uid;
              setIsHydratingCloud(false);
              await performSave(nextUser.uid, local);
              return;
            } else {
              dirtyRef.current = false;
              setSyncStatus('SYNCED');
              setLastSyncedAt(Date.now());
              setSyncError(null);
            }
          } else {
            // Discard any 0-progress preview club and load this user's real cloud club
            skipNextSyncUpdatedAtRef.current = restoredCloud.updatedAt ?? null;
            replaceProfile(restoredCloud);
            dirtyRef.current = false;
            setSyncStatus('SYNCED');
            setLastSyncedAt(Date.now());
            setSyncError(null);
          }

          activeHydratedUidRef.current = nextUser.uid;
          setIsHydratingCloud(false);
          return;
        }

        // !cloud.exists
        if (local && local.ownerUid === nextUser.uid) {
          activeHydratedUidRef.current = nextUser.uid;
          setIsHydratingCloud(false);
          await performSave(nextUser.uid, local);
          return;
        }

        if (local && !local.ownerUid && !hasClubProgress(local) && allowAdoptPreviewRef.current) {
          allowAdoptPreviewRef.current = false;
          const adopted: UserClubProfile = {
            ...local,
            ownerUid: nextUser.uid,
            updatedAt: Date.now(),
          };
          skipNextSyncUpdatedAtRef.current = adopted.updatedAt ?? null;
          replaceProfile(adopted);
          activeHydratedUidRef.current = nextUser.uid;
          setIsHydratingCloud(false);
          await performSave(nextUser.uid, adopted);
          return;
        }

        // New permanent account with no club yet -> start cleanly on OnboardingScreen
        allowAdoptPreviewRef.current = false;
        if (local) {
          replaceProfile(null);
          profileRef.current = null;
        }
        cloudBaselineRef.current = null;
        activeHydratedUidRef.current = nextUser.uid;
        setIsHydratingCloud(false);
        setSyncStatus('IDLE');
        setSyncError(null);
      })();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [clearDebounce, performSave, purgeForeignLocalState, replaceProfile]);

  // Debounced auto-save ONLY when hydrated AND local profile strictly belongs to active permanent user
  const profileUpdatedAt = profile?.updatedAt ?? null;
  useEffect(() => {
    const activeUser = userRef.current;
    const activeProfile = profileRef.current;
    if (
      !activeUser ||
      activeUser.isAnonymous ||
      !activeProfile ||
      activeHydratedUidRef.current !== activeUser.uid ||
      activeProfile.ownerUid !== activeUser.uid ||
      pendingConflict ||
      sanityAlert
    ) {
      return;
    }
    if (
      skipNextSyncUpdatedAtRef.current !== null &&
      skipNextSyncUpdatedAtRef.current === activeProfile.updatedAt
    ) {
      skipNextSyncUpdatedAtRef.current = null;
      return;
    }

    dirtyRef.current = true;
    clearDebounce();
    debounceTimerRef.current = window.setTimeout(() => {
      const u = userRef.current;
      const p = profileRef.current;
      if (
        u &&
        !u.isAnonymous &&
        p &&
        activeHydratedUidRef.current === u.uid &&
        p.ownerUid === u.uid &&
        !pendingConflictRef.current &&
        !sanityAlertRef.current
      ) {
        void performSave(u.uid, p);
      }
    }, 1500);

    return clearDebounce;
  }, [profileUpdatedAt, pendingConflict, sanityAlert, clearDebounce, performSave]);

  // Flush pending changes when app goes to background or reconnects
  useEffect(() => {
    const canFlush = () => {
      const u = userRef.current;
      const p = profileRef.current;
      return Boolean(
        dirtyRef.current &&
          u &&
          !u.isAnonymous &&
          p &&
          activeHydratedUidRef.current === u.uid &&
          p.ownerUid === u.uid &&
          !pendingConflictRef.current &&
          !sanityAlertRef.current
      );
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && canFlush() && userRef.current && profileRef.current) {
        clearDebounce();
        void performSave(userRef.current.uid, profileRef.current);
      }
    };
    const onOnline = () => {
      if (canFlush() && userRef.current && profileRef.current) {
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

  const registerGoogle = useCallback(async () => {
    allowAdoptPreviewRef.current = true;
    const res = await registerWithGoogleAccount();
    if (res.status === 'OK' && res.user) {
      return { ok: true, status: 'OK' as const, alreadyExisted: res.alreadyExisted };
    }
    allowAdoptPreviewRef.current = false;
    return {
      ok: false,
      status: res.status,
      attemptedEmail: res.attemptedEmail,
      error: res.error,
    };
  }, []);

  const signInExistingGoogle = useCallback(async () => {
    allowAdoptPreviewRef.current = false;
    const res = await signInExistingGoogleAccount();
    if (res.status === 'OK' && res.user) {
      return { ok: true, status: 'OK' as const };
    }
    return {
      ok: false,
      status: res.status,
      attemptedEmail: res.attemptedEmail,
      error: res.error,
    };
  }, []);

  const registerEmail = useCallback(async (email: string, password: string) => {
    allowAdoptPreviewRef.current = true;
    const res = await registerEmailAccount(email, password);
    if (res.status === 'OK' && res.user) {
      return {
        ok: true,
        status: 'OK' as const,
        verificationEmailSent: res.verificationEmailSent,
      };
    }
    allowAdoptPreviewRef.current = false;
    return { ok: false, status: res.status, error: res.error };
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    allowAdoptPreviewRef.current = false;
    const res = await signInEmailPassword(email, password);
    if (res.user) {
      return { ok: true, linkedGoogle: res.linkedGoogle };
    }
    return { ok: false, error: res.error };
  }, []);

  const linkGoogleProvider = useCallback(async () => {
    const res = await linkGoogleToCurrentUser();
    if (res.user) setUser(res.user);
    return { ok: res.ok, error: res.error };
  }, []);

  const linkPasswordProvider = useCallback(async (newPassword: string) => {
    const res = await linkPasswordToCurrentUser(newPassword);
    if (res.user) setUser(res.user);
    return { ok: res.ok, error: res.error };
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
    hydrationSeqRef.current += 1;
    const activeUser = userRef.current;
    const activeProfile = profileRef.current;
    if (
      activeUser &&
      !activeUser.isAnonymous &&
      activeProfile &&
      activeHydratedUidRef.current === activeUser.uid &&
      activeProfile.ownerUid === activeUser.uid &&
      !pendingConflictRef.current &&
      !sanityAlertRef.current
    ) {
      await performSave(activeUser.uid, activeProfile);
    }

    // Clear all local account-bound state BEFORE signing out of Firebase
    activeHydratedUidRef.current = null;
    allowAdoptPreviewRef.current = false;
    cloudBaselineRef.current = null;
    bypassSanityOnceRef.current = false;
    dirtyRef.current = false;
    setPendingConflict(null);
    setSanityAlert(null);
    setLastSyncedAt(null);
    setSyncStatus('IDLE');
    setSyncError(null);
    setIsHydratingCloud(false);
    purgeForeignLocalState();

    await signOutFirebase();
  }, [clearDebounce, performSave, purgeForeignLocalState]);

  const resetClubWithCloud = useCallback(async () => {
    clearDebounce();
    dirtyRef.current = false;
    cloudBaselineRef.current = null;
    bypassSanityOnceRef.current = false;
    setPendingConflict(null);
    setSanityAlert(null);
    const activeUser = userRef.current;
    if (activeUser && !activeUser.isAnonymous) {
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
      if (!conflict || !activeUser || activeUser.isAnonymous) {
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
      if (!alert || !activeUser || activeUser.isAnonymous) {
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
    isHydratingCloud,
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
    registerGoogle,
    signInExistingGoogle,
    registerEmail,
    signInEmail,
    linkGoogleProvider,
    linkPasswordProvider,
    sendVerificationEmail,
    refreshVerificationStatus,
    resetPassword,
    signOutAndClear,
    resetClubWithCloud,
    resolveConflict,
    resolveSanityAlert,
  };
}
