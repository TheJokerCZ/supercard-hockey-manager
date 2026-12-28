import { signInAnonymously } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { CrestArchetype, UserClubProfile } from '../types/game';
import { auth, db } from './firebase';

export const LEADERBOARD_COLLECTION = 'testCup10Leaderboard';

export interface GlobalLeaderboardEntry {
  uid: string;
  clubName: string;
  shortCode: string;
  crest: CrestArchetype;
  primaryColor: string;
  secondaryColor: string;
  teamOvr: number;
  gamesPlayed: number;
  regWins: number;
  otWins: number;
  otLosses: number;
  regLosses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  updatedAtMs: number;
}

export interface LeaderboardFetchResult {
  entries: GlobalLeaderboardEntry[];
  myUid: string | null;
  status: 'ONLINE' | 'OFFLINE';
  errorMessage?: string;
}

function formatFirebaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code ?? '';
  if (
    code === 'permission-denied' ||
    raw.includes('Cloud Firestore API has not been used') ||
    raw.includes('permission-denied')
  ) {
    return 'Online žebříček čeká na aktivaci Cloud Firestore / pravidel ve Firebase projektu.';
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
    return 'Anonymní přihlášení ve Firebase Auth zatím není aktivované.';
  }
  if (code === 'unavailable' || raw.toLowerCase().includes('offline')) {
    return 'Nelze se připojit k serveru žebříčku (zkontroluj připojení).';
  }
  return 'Žebříček je dočasně nedostupný — zobrazuji lokální pořadí.';
}

export async function ensureLeaderboardUid(): Promise<{ uid: string | null; error?: string }> {
  try {
    if (auth.currentUser?.uid) {
      return { uid: auth.currentUser.uid };
    }
    const cred = await signInAnonymously(auth);
    return { uid: cred.user.uid };
  } catch (err) {
    return { uid: null, error: formatFirebaseError(err) };
  }
}

export async function syncTestCupLeaderboard(
  profile: UserClubProfile,
  teamOvr: number
): Promise<{ ok: boolean; uid?: string; error?: string }> {
  const cup = profile.testCup10;
  if (!cup || cup.gamesPlayed <= 0) {
    return { ok: false, error: 'Odehráno 0 zápasů v TEST CUP 10.' };
  }

  const authRes = await ensureLeaderboardUid();
  if (!authRes.uid) {
    return { ok: false, error: authRes.error };
  }

  const regWins = Math.min(10, Math.max(0, Math.round(cup.regWins)));
  const otWins = Math.min(10, Math.max(0, Math.round(cup.otWins)));
  const otLosses = Math.min(10, Math.max(0, Math.round(cup.otLosses)));
  const regLosses = Math.min(10, Math.max(0, Math.round(cup.regLosses)));
  const gamesPlayed = regWins + otWins + otLosses + regLosses;
  if (gamesPlayed < 1 || gamesPlayed > 10) {
    return { ok: false, error: 'Neplatný počet odehraných zápasů.' };
  }

  const goalsFor = Math.min(200, Math.max(0, Math.round(cup.goalsFor)));
  const goalsAgainst = Math.min(200, Math.max(0, Math.round(cup.goalsAgainst)));
  const goalDiff = goalsFor - goalsAgainst;
  const points = regWins * 3 + otWins * 2 + otLosses;
  const clubName = (profile.clubName.trim() || 'HC Klub').slice(0, 40);
  const shortCode = (profile.shortCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PIL');
  const crest = String(profile.crest || 'kodiaks').slice(0, 24);
  const primaryColor = (profile.primaryColor || '#0A9CFF').slice(0, 9);
  const secondaryColor = (profile.secondaryColor || '#111827').slice(0, 9);
  const clampedOvr = Math.min(99, Math.max(40, Math.round(teamOvr || 75)));

  try {
    await setDoc(doc(db, LEADERBOARD_COLLECTION, authRes.uid), {
      clubName,
      shortCode,
      crest,
      primaryColor,
      secondaryColor,
      teamOvr: clampedOvr,
      gamesPlayed,
      regWins,
      otWins,
      otLosses,
      regLosses,
      goalsFor,
      goalsAgainst,
      goalDiff,
      points,
      updatedAt: serverTimestamp(),
    });
    return { ok: true, uid: authRes.uid };
  } catch (err) {
    return { ok: false, uid: authRes.uid, error: formatFirebaseError(err) };
  }
}

function mapSnapshotDocs(
  docs: Array<{ id: string; data: () => Record<string, unknown> }>
): GlobalLeaderboardEntry[] {
  return docs.map((d) => {
    const data = d.data();
    const updatedAt = data.updatedAt;
    const updatedAtMs =
      updatedAt instanceof Timestamp
        ? updatedAt.toMillis()
        : typeof updatedAt === 'number'
        ? updatedAt
        : 0;
    const regWins = Number(data.regWins) || 0;
    const otWins = Number(data.otWins) || 0;
    const otLosses = Number(data.otLosses) || 0;
    const regLosses = Number(data.regLosses) || 0;
    const goalsFor = Number(data.goalsFor) || 0;
    const goalsAgainst = Number(data.goalsAgainst) || 0;
    return {
      uid: d.id,
      clubName: String(data.clubName ?? 'HC Klub'),
      shortCode: String(data.shortCode ?? 'PIL').slice(0, 3),
      crest: (String(data.crest ?? 'kodiaks') as CrestArchetype),
      primaryColor: String(data.primaryColor ?? '#0A9CFF'),
      secondaryColor: String(data.secondaryColor ?? '#111827'),
      teamOvr: Number(data.teamOvr) || 75,
      gamesPlayed: Number(data.gamesPlayed) || regWins + otWins + otLosses + regLosses,
      regWins,
      otWins,
      otLosses,
      regLosses,
      goalsFor,
      goalsAgainst,
      goalDiff: Number(data.goalDiff ?? goalsFor - goalsAgainst),
      points: Number(data.points ?? regWins * 3 + otWins * 2 + otLosses),
      updatedAtMs,
    };
  });
}

function sortEntries(entries: GlobalLeaderboardEntry[]): GlobalLeaderboardEntry[] {
  return [...entries].sort(
    (a, b) =>
      b.points - a.points ||
      b.goalDiff - a.goalDiff ||
      b.goalsFor - a.goalsFor ||
      a.gamesPlayed - b.gamesPlayed
  );
}

export async function deleteTestCupLeaderboardEntry(
  uid: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, LEADERBOARD_COLLECTION, uid));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: formatFirebaseError(err) };
  }
}

export async function fetchTestCupLeaderboard(maxRows = 50): Promise<LeaderboardFetchResult> {
  const myUid = auth.currentUser?.uid ?? null;
  const colRef = collection(db, LEADERBOARD_COLLECTION);

  try {
    const q = query(
      colRef,
      orderBy('points', 'desc'),
      orderBy('goalDiff', 'desc'),
      orderBy('goalsFor', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return {
      entries: sortEntries(mapSnapshotDocs(snap.docs)),
      myUid,
      status: 'ONLINE',
    };
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    const raw = err instanceof Error ? err.message : String(err);
    // Fallback if composite index is still building
    if (code === 'failed-precondition' || raw.toLowerCase().includes('index')) {
      try {
        const simpleQ = query(colRef, orderBy('points', 'desc'), limit(maxRows));
        const snap = await getDocs(simpleQ);
        return {
          entries: sortEntries(mapSnapshotDocs(snap.docs)),
          myUid,
          status: 'ONLINE',
        };
      } catch (fallbackErr) {
        return {
          entries: [],
          myUid,
          status: 'OFFLINE',
          errorMessage: formatFirebaseError(fallbackErr),
        };
      }
    }
    return {
      entries: [],
      myUid,
      status: 'OFFLINE',
      errorMessage: formatFirebaseError(err),
    };
  }
}
