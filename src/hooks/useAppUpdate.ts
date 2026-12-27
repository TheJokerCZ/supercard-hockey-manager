import { useCallback, useEffect, useRef, useState } from 'react';

export interface AppVersionInfo {
  version: string;
  buildId: string;
  builtAt: string;
}

export type AppUpdateCheckResult =
  | 'IDLE'
  | 'UP_TO_DATE'
  | 'UPDATE_AVAILABLE'
  | 'OFFLINE'
  | 'DEV';

export interface AppUpdateState {
  currentVersion: string;
  currentBuildId: string;
  currentBuiltAt: string;
  remoteInfo: AppVersionInfo | null;
  updateAvailable: boolean;
  bannerDismissed: boolean;
  checking: boolean;
  isUpdating: boolean;
  lastCheckedAt: number | null;
  lastCheckResult: AppUpdateCheckResult;
  checkNow: (manual?: boolean) => Promise<AppUpdateCheckResult>;
  applyUpdate: () => Promise<void>;
  dismissBanner: () => void;
}

interface UseAppUpdateOptions {
  beforeReload?: () => Promise<void>;
}

const CHECK_THROTTLE_MS = 30_000;
const INITIAL_CHECK_DELAY_MS = 3_000;
const PERIODIC_CHECK_INTERVAL_MS = 5 * 60 * 1000;

export function useAppUpdate(options: UseAppUpdateOptions = {}): AppUpdateState {
  const { beforeReload } = options;
  const beforeReloadRef = useRef(beforeReload);
  beforeReloadRef.current = beforeReload;

  const currentVersion = __APP_VERSION__;
  const currentBuildId = __APP_BUILD_ID__;
  const currentBuiltAt = __APP_BUILD_TIME__;

  const [remoteInfo, setRemoteInfo] = useState<AppVersionInfo | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [lastCheckResult, setLastCheckResult] = useState<AppUpdateCheckResult>(
    import.meta.env.PROD ? 'IDLE' : 'DEV'
  );

  const lastAutoCheckRef = useRef(0);
  const inFlightRef = useRef(false);
  const isUpdatingRef = useRef(false);

  const checkNow = useCallback(
    async (manual = false): Promise<AppUpdateCheckResult> => {
      if (!import.meta.env.PROD) {
        setLastCheckResult('DEV');
        setLastCheckedAt(Date.now());
        return 'DEV';
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setLastCheckResult('OFFLINE');
        return 'OFFLINE';
      }

      const now = Date.now();
      if (!manual && now - lastAutoCheckRef.current < CHECK_THROTTLE_MS) {
        return updateAvailable ? 'UPDATE_AVAILABLE' : 'UP_TO_DATE';
      }
      if (inFlightRef.current) {
        return updateAvailable ? 'UPDATE_AVAILABLE' : 'UP_TO_DATE';
      }

      lastAutoCheckRef.current = now;
      inFlightRef.current = true;
      setChecking(true);

      let foundUpdate = false;
      let offline = false;

      try {
        const versionCheck = (async () => {
          try {
            const url = `${import.meta.env.BASE_URL}version.json?t=${Date.now()}`;
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) return;
            const data = (await res.json()) as Partial<AppVersionInfo>;
            if (data && typeof data.buildId === 'string' && data.buildId.length > 0) {
              const info: AppVersionInfo = {
                version: typeof data.version === 'string' ? data.version : currentVersion,
                buildId: data.buildId,
                builtAt: typeof data.builtAt === 'string' ? data.builtAt : '',
              };
              setRemoteInfo(info);
              if (info.buildId !== currentBuildId) {
                foundUpdate = true;
              }
            }
          } catch {
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
              offline = true;
            }
          }
        })();

        const swCheck = (async () => {
          if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
          try {
            const reg = await navigator.serviceWorker.getRegistration();
            if (!reg) return;
            await reg.update().catch(() => {});
            if (reg.waiting) {
              foundUpdate = true;
            }
          } catch {
            // Ignore SW update check failures
          }
        })();

        await Promise.all([versionCheck, swCheck]);
      } finally {
        inFlightRef.current = false;
        setChecking(false);
        setLastCheckedAt(Date.now());
      }

      if (foundUpdate) {
        setUpdateAvailable(true);
        setLastCheckResult('UPDATE_AVAILABLE');
        if (manual) {
          setBannerDismissed(false);
        }
        return 'UPDATE_AVAILABLE';
      }

      if (offline) {
        setLastCheckResult('OFFLINE');
        return 'OFFLINE';
      }

      setLastCheckResult('UP_TO_DATE');
      return 'UP_TO_DATE';
    },
    [currentBuildId, currentVersion, updateAvailable]
  );

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const initialTimer = window.setTimeout(() => {
      void checkNow(false);
    }, INITIAL_CHECK_DELAY_MS);

    const intervalId = window.setInterval(() => {
      void checkNow(false);
    }, PERIODIC_CHECK_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkNow(false);
      }
    };

    const onOnline = () => {
      void checkNow(false);
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnline);

    let cleanupSwListener: (() => void) | undefined;
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          if (reg.waiting) {
            setUpdateAvailable(true);
            setLastCheckResult('UPDATE_AVAILABLE');
          }
          const onUpdateFound = () => {
            const installing = reg.installing;
            if (!installing) return;
            const onStateChange = () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
                setLastCheckResult('UPDATE_AVAILABLE');
              }
            };
            installing.addEventListener('statechange', onStateChange);
          };
          reg.addEventListener('updatefound', onUpdateFound);
          cleanupSwListener = () => reg.removeEventListener('updatefound', onUpdateFound);
        })
        .catch(() => {});
    }

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnline);
      cleanupSwListener?.();
    };
  }, [checkNow]);

  const applyUpdate = useCallback(async () => {
    if (isUpdatingRef.current) return;
    isUpdatingRef.current = true;
    setIsUpdating(true);

    try {
      if (beforeReloadRef.current) {
        await beforeReloadRef.current().catch(() => {});
      }

      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          const target = reg?.waiting || reg?.active || navigator.serviceWorker.controller;
          if (target) {
            await new Promise<void>((resolve) => {
              const channel = new MessageChannel();
              const timer = window.setTimeout(resolve, 1200);
              channel.port1.onmessage = () => {
                window.clearTimeout(timer);
                resolve();
              };
              try {
                target.postMessage({ type: 'CLEAR_AND_UPDATE' }, [channel.port2]);
              } catch {
                window.clearTimeout(timer);
                resolve();
              }
            });
          }
        } catch {
          // Ignore SW postMessage failures
        }
      }

      if (typeof window !== 'undefined' && 'caches' in window) {
        try {
          const keys = await window.caches.keys();
          await Promise.all(keys.map((k) => window.caches.delete(k)));
        } catch {
          // Ignore Cache Storage errors
        }
      }
    } finally {
      window.location.reload();
    }
  }, []);

  const dismissBanner = useCallback(() => {
    setBannerDismissed(true);
  }, []);

  return {
    currentVersion,
    currentBuildId,
    currentBuiltAt,
    remoteInfo,
    updateAvailable,
    bannerDismissed,
    checking,
    isUpdating,
    lastCheckedAt,
    lastCheckResult,
    checkNow,
    applyUpdate,
    dismissBanner,
  };
}
