import {
  EmailAuthProvider,
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  linkWithCredential,
  linkWithPopup,
  onIdTokenChanged,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { PROFILE_SCHEMA_VERSION, UserClubProfile } from '../types/game';
import { normalizeProfile } from '../store/useGameStore';
import { auth, db } from './firebase';

export const USERS_COLLECTION = 'users';
const MAX_CLOUD_PROFILE_CHARS = 650_000;

export const ADMIN_EMAILS = ['lacina.ondrej@gmail.com'] as const;

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.trim().toLowerCase() as (typeof ADMIN_EMAILS)[number]);
}

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  displayName: string | null;
  isAnonymous: boolean;
  providerIds: string[];
}

export function toAuthUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

export function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const raw = err instanceof Error ? err.message : String(err);

  switch (code) {
    case 'auth/invalid-email':
      return 'Neplatná e-mailová adresa.';
    case 'auth/weak-password':
      return 'Heslo je příliš krátké (použij alespoň 6 znaků).';
    case 'auth/email-already-in-use':
      return 'Tento e-mail už je zaregistrovaný. Přepni se na „Přihlásit se“.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
      return 'Nesprávný e-mail nebo heslo. Pokud jsi se dříve přihlásil přes Google, použij tlačítko „Pokračovat přes Google“ nebo „Zapomenuté heslo“.';
    case 'auth/provider-already-linked':
      return 'Tento účet je už s touto metodou propojený.';
    case 'auth/credential-already-in-use':
      return 'Tento účet už je propojený s jiným uloženým klubem.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Přihlášení bylo zrušeno.';
    case 'auth/popup-blocked':
      return 'Prohlížeč zablokoval přihlašovací okno. Povol vyskakovací okna a zkus to znovu.';
    case 'auth/unauthorized-domain':
      return 'Tato doména ještě není povolena ve Firebase Auth (Authorized domains).';
    case 'auth/operation-not-allowed':
    case 'auth/admin-restricted-operation':
      return 'Tato metoda přihlášení zatím není ve Firebase projektu aktivována.';
    case 'auth/network-request-failed':
      return 'Chybí připojení k internetu. Zkus to prosím znovu.';
    case 'auth/too-many-requests':
      return 'Příliš mnoho pokusů. Počkej chvíli a zkus to znovu.';
    case 'permission-denied':
      return 'Přístup ke cloudové záloze byl zamítnut (zkontroluj přihlášení a Firestore pravidla).';
    case 'unavailable':
      return 'Cloudová databáze je dočasně nedostupná (zkontroluj připojení).';
    default:
      if (raw.toLowerCase().includes('offline')) {
        return 'Zařízení je offline — postup je uložen lokálně a synchronizuje se po připojení.';
      }
      if (raw.toLowerCase().includes('permission-denied')) {
        return 'Přístup ke cloudové záloze byl zamítnut.';
      }
      return 'Operace se nezdařila. Zkus to prosím za chvíli znovu.';
  }
}

export async function ensureGuestAuth(): Promise<{ user: AuthUserSummary | null; error?: string }> {
  try {
    if (auth.currentUser) {
      return { user: toAuthUserSummary(auth.currentUser) };
    }
    const cred = await signInAnonymously(auth);
    return { user: toAuthUserSummary(cred.user) };
  } catch (err) {
    return { user: null, error: formatAuthError(err) };
  }
}

export async function linkOrSignInGoogle(): Promise<{
  user: AuthUserSummary | null;
  status: 'OK' | 'CREDENTIAL_IN_USE' | 'CANCELLED' | 'ERROR';
  switchedAccount?: boolean;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    if (auth.currentUser?.isAnonymous) {
      const cred = await linkWithPopup(auth.currentUser, provider);
      return { user: toAuthUserSummary(cred.user), status: 'OK', switchedAccount: false };
    }
    const cred = await signInWithPopup(auth, provider);
    return { user: toAuthUserSummary(cred.user), status: 'OK', switchedAccount: true };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/provider-already-linked' && auth.currentUser) {
      await auth.currentUser.reload().catch(() => {});
      return { user: toAuthUserSummary(auth.currentUser), status: 'OK', switchedAccount: false };
    }
    if (code === 'auth/credential-already-in-use') {
      const oauthCred = GoogleAuthProvider.credentialFromError(err as never);
      if (oauthCred) {
        try {
          const signed = await signInWithCredential(auth, oauthCred);
          return { user: toAuthUserSummary(signed.user), status: 'OK', switchedAccount: true };
        } catch (signInErr) {
          return { user: null, status: 'ERROR', error: formatAuthError(signInErr) };
        }
      }
      return { user: null, status: 'CREDENTIAL_IN_USE', error: formatAuthError(err) };
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { user: null, status: 'CANCELLED', error: formatAuthError(err) };
    }
    return { user: null, status: 'ERROR', error: formatAuthError(err) };
  }
}

export async function signInExistingGoogleAccount(): Promise<{
  user: AuthUserSummary | null;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return { user: toAuthUserSummary(cred.user) };
  } catch (err) {
    return { user: null, error: formatAuthError(err) };
  }
}

export async function linkOrRegisterEmail(
  email: string,
  password: string
): Promise<{
  user: AuthUserSummary | null;
  status: 'OK' | 'EMAIL_IN_USE' | 'ERROR';
  switchedAccount?: boolean;
  error?: string;
}> {
  const trimmed = email.trim();
  try {
    if (auth.currentUser?.isAnonymous) {
      const credential = EmailAuthProvider.credential(trimmed, password);
      const cred = await linkWithCredential(auth.currentUser, credential);
      return { user: toAuthUserSummary(cred.user), status: 'OK', switchedAccount: false };
    }
    const cred = await createUserWithEmailAndPassword(auth, trimmed, password);
    return { user: toAuthUserSummary(cred.user), status: 'OK', switchedAccount: false };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/provider-already-linked' && auth.currentUser) {
      await auth.currentUser.reload().catch(() => {});
      return { user: toAuthUserSummary(auth.currentUser), status: 'OK', switchedAccount: false };
    }
    if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
      try {
        const signed = await signInWithEmailAndPassword(auth, trimmed, password);
        return { user: toAuthUserSummary(signed.user), status: 'OK', switchedAccount: true };
      } catch {
        return {
          user: null,
          status: 'EMAIL_IN_USE',
          error:
            'Tento e-mail už je registrovaný. Pokud byl vytvořen přes Google, přihlas se tlačítkem Google; jinak zkontroluj heslo nebo použij „Zapomenuté heslo“.',
        };
      }
    }
    return { user: null, status: 'ERROR', error: formatAuthError(err) };
  }
}

export async function signInEmailPassword(
  email: string,
  password: string
): Promise<{ user: AuthUserSummary | null; error?: string }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return { user: toAuthUserSummary(cred.user) };
  } catch (err) {
    return { user: null, error: formatAuthError(err) };
  }
}

export async function sendResetPasswordEmail(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function onAuthChange(cb: (user: AuthUserSummary | null) => void): () => void {
  return onIdTokenChanged(auth, (u) => cb(toAuthUserSummary(u)));
}

export function prepareCloudProfile(profile: UserClubProfile): UserClubProfile {
  // Recursively strip all undefined keys so Firestore SDK never throws
  const clean = JSON.parse(JSON.stringify(profile)) as UserClubProfile;

  // Avoid duplicating match logs; UI reads eventHistory and exhibitionHistory
  clean.matchHistory = [];
  clean.schemaVersion = PROFILE_SCHEMA_VERSION;
  clean.coins = Math.max(0, Math.round(Number(clean.coins) || 0));
  clean.wins = Math.max(0, Math.round(Number(clean.wins) || 0));
  clean.losses = Math.max(0, Math.round(Number(clean.losses) || 0));
  clean.packsOpened = Math.max(0, Math.round(Number(clean.packsOpened) || 0));
  clean.updatedAt = Math.max(0, Math.round(Number(clean.updatedAt) || Date.now()));
  clean.clubName = (String(clean.clubName ?? '').trim() || 'HC Klub').slice(0, 40);
  clean.shortCode =
    String(clean.shortCode ?? '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3) || 'PIL';

  // Size guard: strip verbose logs from oldest exhibition matches first
  if (JSON.stringify(clean).length > MAX_CLOUD_PROFILE_CHARS && Array.isArray(clean.exhibitionHistory)) {
    for (let i = clean.exhibitionHistory.length - 1; i >= 0; i--) {
      if (JSON.stringify(clean).length <= MAX_CLOUD_PROFILE_CHARS) break;
      const entry = clean.exhibitionHistory[i];
      delete entry.keyEvents;
      delete entry.playerBoxScore;
    }
  }

  if (JSON.stringify(clean).length > MAX_CLOUD_PROFILE_CHARS && Array.isArray(clean.eventHistory)) {
    for (let i = clean.eventHistory.length - 1; i >= 0; i--) {
      if (JSON.stringify(clean).length <= MAX_CLOUD_PROFILE_CHARS) break;
      const entry = clean.eventHistory[i];
      delete entry.keyEvents;
      delete entry.playerBoxScore;
    }
  }

  return clean;
}

export async function saveCloudProfile(
  uid: string,
  profile: UserClubProfile
): Promise<{ ok: boolean; updatedAtMs?: number; error?: string }> {
  const clean = prepareCloudProfile({ ...profile, ownerUid: uid });
  const updatedAtMs = Math.max(0, Math.round(clean.updatedAt ?? Date.now()));

  try {
    await setDoc(doc(db, USERS_COLLECTION, uid), {
      schemaVersion: PROFILE_SCHEMA_VERSION,
      updatedAtMs,
      updatedAt: serverTimestamp(),
      clubName: clean.clubName,
      shortCode: clean.shortCode,
      profile: clean,
    });
    return { ok: true, updatedAtMs };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function loadCloudProfile(uid: string): Promise<{
  exists: boolean;
  profile: UserClubProfile | null;
  updatedAtMs: number;
  error?: string;
}> {
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) {
      return { exists: false, profile: null, updatedAtMs: 0 };
    }
    const data = snap.data() as Record<string, unknown>;
    const normalized = normalizeProfile(data.profile);
    const serverTs = data.updatedAt;
    const rawUpdatedAtMs = Number(data.updatedAtMs);
    const updatedAtMs =
      Number.isFinite(rawUpdatedAtMs) && rawUpdatedAtMs > 0
        ? Math.round(rawUpdatedAtMs)
        : serverTs instanceof Timestamp
        ? serverTs.toMillis()
        : normalized?.updatedAt ?? 0;

    return {
      exists: Boolean(normalized),
      profile: normalized ? { ...normalized, updatedAt: updatedAtMs, ownerUid: uid } : null,
      updatedAtMs,
    };
  } catch (err) {
    return {
      exists: false,
      profile: null,
      updatedAtMs: 0,
      error: formatAuthError(err),
    };
  }
}

export async function deleteCloudProfile(uid: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, uid));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatAuthError(err) };
  }
}
