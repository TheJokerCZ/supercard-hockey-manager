import { useCallback, useEffect, useState } from 'react';
import { AnimationPlayKind } from '../engine/matchMoments';

const STORAGE_KEY = 'supercard_admin_3d_anim_v1';
const CHANGE_EVENT = 'supercard-admin-3d-pref-change';

export const SUPPORTED_3D_PLAY_KINDS: ReadonlySet<AnimationPlayKind> = new Set<AnimationPlayKind>([
  'BREAKAWAY',
]);

export function isPlayKindSupportedIn3D(playKind: AnimationPlayKind): boolean {
  return SUPPORTED_3D_PLAY_KINDS.has(playKind);
}

function readStoredPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredPreference(next: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  try {
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Ignore dispatch errors in restricted environments
  }
}

export interface Admin3DPreferenceState {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  toggle: () => void;
}

export function useAdmin3DPreference(isAdmin: boolean): Admin3DPreferenceState {
  const [storedEnabled, setStoredEnabled] = useState<boolean>(() =>
    isAdmin ? readStoredPreference() : false
  );

  useEffect(() => {
    if (!isAdmin) {
      setStoredEnabled(false);
      return;
    }

    setStoredEnabled(readStoredPreference());

    const handleSync = () => {
      setStoredEnabled(readStoredPreference());
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setStoredEnabled(event.newValue === '1');
      }
    };

    window.addEventListener(CHANGE_EVENT, handleSync);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, handleSync);
      window.removeEventListener('storage', handleStorage);
    };
  }, [isAdmin]);

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!isAdmin) return;
      setStoredEnabled(next);
      writeStoredPreference(next);
    },
    [isAdmin]
  );

  const toggle = useCallback(() => {
    if (!isAdmin) return;
    const next = !readStoredPreference();
    setStoredEnabled(next);
    writeStoredPreference(next);
  }, [isAdmin]);

  return {
    enabled: isAdmin ? storedEnabled : false,
    setEnabled,
    toggle,
  };
}
