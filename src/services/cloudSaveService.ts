import {
  type ActionCodeSettings,
  EmailAuthProvider,
  GoogleAuthProvider,
  type OAuthCredential,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  getAdditionalUserInfo,
  linkWithCredential,
  linkWithPopup,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  unlink,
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

export function isAdminUser(
  user: Pick<AuthUserSummary, 'email' | 'emailVerified' | 'isAnonymous'> | null | undefined
): boolean {
  if (!user || user.isAnonymous || !user.emailVerified) return false;
  return isAdminEmail(user.email);
}

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  isAnonymous: boolean;
  providerIds: string[];
}

export function toAuthUserSummary(user: User | null): AuthUserSummary | null {
  if (!user) return null;
  return {
    uid: user.uid,
    email: user.email,
    emailVerified: Boolean(user.emailVerified),
    displayName: user.displayName,
    isAnonymous: user.isAnonymous,
    providerIds: user.providerData.map((p) => p.providerId),
  };
}

const FALLBACK_CONTINUE_URL = 'https://hockeystarsclash.web.app';

function getContinueActionSettings(): ActionCodeSettings {
  if (typeof window !== 'undefined') {
    const { protocol, hostname, origin } = window.location;
    const isAuthorizedHost =
      hostname === 'localhost' ||
      hostname.endsWith('.web.app') ||
      hostname.endsWith('.firebaseapp.com') ||
      hostname.endsWith('.github.io');
    if ((protocol === 'https:' || protocol === 'http:') && isAuthorizedHost) {
      return { url: origin };
    }
  }
  return { url: FALLBACK_CONTINUE_URL };
}

function isContinueUriError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/invalid-continue-uri' ||
    code === 'auth/missing-continue-uri'
  );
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
    case 'auth/unauthorized-continue-uri':
    case 'auth/invalid-continue-uri':
      return 'Návratová adresa aplikace není povolena ve Firebase Auth.';
    case 'auth/requires-recent-login':
      return 'Pro tuto akci se prosím nejprve odhlas a znovu přihlas.';
    case 'auth/user-disabled':
      return 'Tento uživatelský účet byl zablokován.';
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

const authListeners = new Set<(user: AuthUserSummary | null) => void>();
let suppressAuthObserverCount = 0;
let pendingGoogleLink: { email: string; credential: OAuthCredential } | null = null;

function notifyAuthListeners(): void {
  const summary = toAuthUserSummary(auth.currentUser);
  for (const cb of authListeners) {
    cb(summary);
  }
}

function isGmailAddress(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return lower.endsWith('@gmail.com') || lower.endsWith('@googlemail.com');
}

function extractErrorEmail(err: unknown): string | undefined {
  const email = (err as { customData?: { email?: unknown } })?.customData?.email;
  return typeof email === 'string' && email.trim() ? email.trim() : undefined;
}

export async function signInExistingGoogleAccount(): Promise<{
  user: AuthUserSummary | null;
  status: 'OK' | 'NOT_REGISTERED' | 'NEEDS_PASSWORD_LINK' | 'CANCELLED' | 'ERROR';
  attemptedEmail?: string;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  suppressAuthObserverCount += 1;
  try {
    const cred = await signInWithPopup(auth, provider);
    const isNew = Boolean(getAdditionalUserInfo(cred)?.isNewUser);
    if (isNew) {
      const attemptedEmail = cred.user.email ?? undefined;
      await deleteUser(cred.user).catch(() => {});
      await signOut(auth).catch(() => {});
      return {
        user: null,
        status: 'NOT_REGISTERED',
        attemptedEmail,
        error: `Účet ${attemptedEmail ?? 'Google'} zatím není zaregistrovaný. Přepnul jsem na záložku „Registrace“ — klikni na „Registrovat přes Google“ pro vytvoření nového účtu.`,
      };
    }
    return { user: toAuthUserSummary(cred.user), status: 'OK' };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { user: null, status: 'CANCELLED', error: formatAuthError(err) };
    }
    if (code === 'auth/account-exists-with-different-credential') {
      const oauthCred = GoogleAuthProvider.credentialFromError(err as never);
      const attemptedEmail = extractErrorEmail(err);
      if (oauthCred && attemptedEmail) {
        pendingGoogleLink = { email: attemptedEmail, credential: oauthCred };
      }
      return {
        user: null,
        status: 'NEEDS_PASSWORD_LINK',
        attemptedEmail,
        error: attemptedEmail
          ? `E-mail ${attemptedEmail} už má účet s heslem. Zadej prosím jednou své heslo níže — přihlásím tě a oba způsoby (heslo i Google) se automaticky propojí do stejného účtu.`
          : 'Tento e-mail už má účet s heslem. Přihlas se jednou e-mailem a heslem a účty se propojí.',
      };
    }
    if (code === 'auth/credential-already-in-use') {
      const oauthCred = GoogleAuthProvider.credentialFromError(err as never);
      if (oauthCred) {
        try {
          const signed = await signInWithCredential(auth, oauthCred);
          return { user: toAuthUserSummary(signed.user), status: 'OK' };
        } catch (signInErr) {
          return { user: null, status: 'ERROR', error: formatAuthError(signInErr) };
        }
      }
    }
    return { user: null, status: 'ERROR', error: formatAuthError(err) };
  } finally {
    suppressAuthObserverCount = Math.max(0, suppressAuthObserverCount - 1);
    notifyAuthListeners();
  }
}

export async function registerWithGoogleAccount(): Promise<{
  user: AuthUserSummary | null;
  status: 'OK' | 'NEEDS_PASSWORD_LINK' | 'CANCELLED' | 'ERROR';
  alreadyExisted?: boolean;
  attemptedEmail?: string;
  error?: string;
}> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    const isNew = Boolean(getAdditionalUserInfo(cred)?.isNewUser);
    return { user: toAuthUserSummary(cred.user), status: 'OK', alreadyExisted: !isNew };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      return { user: null, status: 'CANCELLED', error: formatAuthError(err) };
    }
    if (code === 'auth/account-exists-with-different-credential') {
      const oauthCred = GoogleAuthProvider.credentialFromError(err as never);
      const attemptedEmail = extractErrorEmail(err);
      if (oauthCred && attemptedEmail) {
        pendingGoogleLink = { email: attemptedEmail, credential: oauthCred };
      }
      return {
        user: null,
        status: 'NEEDS_PASSWORD_LINK',
        attemptedEmail,
        error: attemptedEmail
          ? `E-mail ${attemptedEmail} už má účet s heslem. Přepnul jsem na „Přihlásit se“ — zadej heslo jednou a propojí se s Google.`
          : 'Tento e-mail už má účet s heslem. Přihlas se e-mailem a heslem.',
      };
    }
    if (code === 'auth/credential-already-in-use') {
      const oauthCred = GoogleAuthProvider.credentialFromError(err as never);
      if (oauthCred) {
        try {
          const signed = await signInWithCredential(auth, oauthCred);
          return { user: toAuthUserSummary(signed.user), status: 'OK', alreadyExisted: true };
        } catch (signInErr) {
          return { user: null, status: 'ERROR', error: formatAuthError(signInErr) };
        }
      }
    }
    return { user: null, status: 'ERROR', error: formatAuthError(err) };
  }
}

export async function registerEmailAccount(
  email: string,
  password: string
): Promise<{
  user: AuthUserSummary | null;
  status: 'OK' | 'EMAIL_IN_USE' | 'ERROR';
  verificationEmailSent?: boolean;
  error?: string;
}> {
  const trimmed = email.trim();
  try {
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
    const cred = await createUserWithEmailAndPassword(auth, trimmed, password);
    let verificationEmailSent = false;
    if (!cred.user.emailVerified) {
      const ver = await sendVerificationEmailToCurrentUser();
      verificationEmailSent = ver.ok;
    }
    return {
      user: toAuthUserSummary(cred.user),
      status: 'OK',
      verificationEmailSent,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/email-already-in-use' || code === 'auth/credential-already-in-use') {
      return {
        user: null,
        status: 'EMAIL_IN_USE',
        error:
          'Tento e-mail už je zaregistrovaný. Přepnul jsem na „Přihlásit se“ — zadej své heslo, nebo pokud jsi účet vytvořil přes Google, použij tlačítko „Přihlásit se přes Google“.',
      };
    }
    return { user: null, status: 'ERROR', error: formatAuthError(err) };
  }
}

export async function signInEmailPassword(
  email: string,
  password: string
): Promise<{ user: AuthUserSummary | null; linkedGoogle?: boolean; error?: string }> {
  const trimmed = email.trim();
  try {
    const cred = await signInWithEmailAndPassword(auth, trimmed, password);
    if (pendingGoogleLink && pendingGoogleLink.email.toLowerCase() === trimmed.toLowerCase()) {
      const toLink = pendingGoogleLink.credential;
      pendingGoogleLink = null;
      await linkWithCredential(cred.user, toLink).catch(() => {});
      await cred.user.reload().catch(() => {});
      return { user: toAuthUserSummary(auth.currentUser ?? cred.user), linkedGoogle: true };
    }
    return { user: toAuthUserSummary(cred.user) };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return {
        user: null,
        error: isGmailAddress(trimmed)
          ? 'Nesprávný e-mail nebo heslo. Pokud účet ještě nemáš, přepni se na „Registrace“. Pokud jsi se přihlašoval přes Google, klikni na „Přihlásit se přes Google“ výše (otevře stejný účet).'
          : 'Nesprávný e-mail nebo heslo. Pokud účet ještě nemáš, přepni se na „Registrace“, jinak zkontroluj heslo nebo použij „Zapomenuté heslo“.',
      };
    }
    return { user: null, error: formatAuthError(err) };
  }
}

export async function linkGoogleToCurrentUser(): Promise<{
  ok: boolean;
  user?: AuthUserSummary | null;
  error?: string;
}> {
  const current = auth.currentUser;
  if (!current || current.isAnonymous) {
    return { ok: false, error: 'Nejprve se přihlas.' };
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: 'select_account',
    ...(current.email ? { login_hint: current.email } : {}),
  });
  suppressAuthObserverCount += 1;
  try {
    const cred = await linkWithPopup(current, provider);
    const googleEntry = cred.user.providerData.find((p) => p.providerId === 'google.com');
    if (
      googleEntry?.email &&
      current.email &&
      googleEntry.email.trim().toLowerCase() !== current.email.trim().toLowerCase()
    ) {
      await unlink(cred.user, 'google.com').catch(() => {});
      await cred.user.reload().catch(() => {});
      return {
        ok: false,
        user: toAuthUserSummary(auth.currentUser),
        error: `Vybral jsi jiný Google účet (${googleEntry.email}) než je e-mail tvého klubu (${current.email}). Vyber prosím stejný e-mail.`,
      };
    }
    await cred.user.reload().catch(() => {});
    return { ok: true, user: toAuthUserSummary(auth.currentUser) };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/provider-already-linked') {
      await current.reload().catch(() => {});
      return { ok: true, user: toAuthUserSummary(auth.currentUser) };
    }
    if (code === 'auth/credential-already-in-use') {
      return { ok: false, error: 'Tento Google účet je už propojený s jiným klubem.' };
    }
    return { ok: false, error: formatAuthError(err) };
  } finally {
    suppressAuthObserverCount = Math.max(0, suppressAuthObserverCount - 1);
    notifyAuthListeners();
  }
}

export async function linkPasswordToCurrentUser(newPassword: string): Promise<{
  ok: boolean;
  user?: AuthUserSummary | null;
  error?: string;
}> {
  const current = auth.currentUser;
  if (!current || current.isAnonymous || !current.email) {
    return { ok: false, error: 'Nejprve se přihlas.' };
  }
  if (newPassword.length < 6) {
    return { ok: false, error: 'Heslo musí mít alespoň 6 znaků.' };
  }
  try {
    await linkWithCredential(current, EmailAuthProvider.credential(current.email, newPassword));
    await current.reload().catch(() => {});
    return { ok: true, user: toAuthUserSummary(auth.currentUser) };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/provider-already-linked') {
      await current.reload().catch(() => {});
      return { ok: true, user: toAuthUserSummary(auth.currentUser) };
    }
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function sendVerificationEmailToCurrentUser(): Promise<{
  ok: boolean;
  alreadyVerified?: boolean;
  error?: string;
}> {
  const current = auth.currentUser;
  if (!current || current.isAnonymous || !current.email) {
    return { ok: false, error: 'Nejprve se přihlas e-mailovým účtem.' };
  }

  await current.reload().catch(() => {});
  if (current.emailVerified) {
    await current.getIdToken(true).catch(() => {});
    return { ok: true, alreadyVerified: true };
  }

  auth.languageCode = 'cs';
  try {
    await sendEmailVerification(current, getContinueActionSettings());
    return { ok: true };
  } catch (err) {
    if (isContinueUriError(err)) {
      try {
        await sendEmailVerification(current);
        return { ok: true };
      } catch (fallbackErr) {
        return { ok: false, error: formatAuthError(fallbackErr) };
      }
    }
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function refreshCurrentAuthUser(): Promise<{
  user: AuthUserSummary | null;
  error?: string;
}> {
  const current = auth.currentUser;
  if (!current) {
    return { user: null };
  }
  try {
    await current.reload();
    await current.getIdToken(true);
    return { user: toAuthUserSummary(auth.currentUser) };
  } catch (err) {
    return { user: toAuthUserSummary(auth.currentUser), error: formatAuthError(err) };
  }
}

export async function sendResetPasswordEmail(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const trimmed = email.trim();
  if (!trimmed) {
    return { ok: false, error: 'Zadej prosím e-mailovou adresu.' };
  }
  auth.languageCode = 'cs';
  try {
    await sendPasswordResetEmail(auth, trimmed, getContinueActionSettings());
    return { ok: true };
  } catch (err) {
    if (isContinueUriError(err)) {
      try {
        await sendPasswordResetEmail(auth, trimmed);
        return { ok: true };
      } catch (fallbackErr) {
        return { ok: false, error: formatAuthError(fallbackErr) };
      }
    }
    return { ok: false, error: formatAuthError(err) };
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function onAuthChange(cb: (user: AuthUserSummary | null) => void): () => void {
  authListeners.add(cb);
  const unsub = onIdTokenChanged(auth, (u) => {
    if (suppressAuthObserverCount > 0) return;
    cb(toAuthUserSummary(u));
  });
  return () => {
    authListeners.delete(cb);
    unsub();
  };
}

const ALLOWED_PROFILE_KEYS = new Set<string>([
  'schemaVersion',
  'updatedAt',
  'ownerUid',
  'clubName',
  'shortCode',
  'primaryColor',
  'secondaryColor',
  'crest',
  'jerseyPattern',
  'goalHornId',
  'coins',
  'wins',
  'losses',
  'packsOpened',
  'collection',
  'lines',
  'starterGoalieId',
  'backupGoalieId',
  'specialTeams',
  'captaincy',
  'tactics',
  'matchHistory',
  'eventHistory',
  'exhibitionHistory',
  'testCup10',
  'economyLedger',
]);

export function prepareCloudProfile(profile: UserClubProfile): UserClubProfile {
  // Recursively strip all undefined keys so Firestore SDK never throws
  const raw = JSON.parse(JSON.stringify(profile)) as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_PROFILE_KEYS.has(key)) {
      delete raw[key];
    }
  }
  const clean = raw as unknown as UserClubProfile;

  // Avoid duplicating match logs; UI reads eventHistory and exhibitionHistory
  clean.matchHistory = [];
  clean.schemaVersion = PROFILE_SCHEMA_VERSION;
  clean.coins = Math.min(100_000_000, Math.max(0, Math.round(Number(clean.coins) || 0)));
  clean.wins = Math.min(1_000_000, Math.max(0, Math.round(Number(clean.wins) || 0)));
  clean.losses = Math.min(1_000_000, Math.max(0, Math.round(Number(clean.losses) || 0)));
  clean.packsOpened = Math.max(0, Math.round(Number(clean.packsOpened) || 0));
  clean.updatedAt = Math.max(0, Math.round(Number(clean.updatedAt) || Date.now()));
  clean.collection = Array.isArray(clean.collection) ? clean.collection.slice(0, 1000) : [];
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
