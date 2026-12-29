import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ChevronRight,
  Coins,
  FlaskConical,
  Globe,
  Lock,
  RefreshCw,
  Star,
  Swords,
  Trophy,
  WifiOff,
  X,
} from 'lucide-react';
import { MatchHistoryEntry, UserClubProfile } from '../../types/game';
import { getClubById } from '../../data/clubs';
import {
  TEST_CUP_10_CONFIG,
  TestCupRound,
  createEmptyTestCupProgress,
  getNextTestCupRound,
  getUpcomingTestCupRounds,
} from '../../data/events';
import {
  GlobalLeaderboardEntry,
  fetchTestCupLeaderboard,
} from '../../services/leaderboardService';
import { ClubCrest } from '../club/ClubCrest';

export type MatchCenterTab = 'UPCOMING' | 'PLAYED' | 'LEADERBOARD' | 'EXHIBITION';

interface MatchCenterModalProps {
  profile: UserClubProfile;
  teamOvr: number;
  initialTab?: MatchCenterTab;
  isRegistered?: boolean;
  onClaimStarterBonus: () => void;
  onStartEventRound: (round: TestCupRound) => void;
  onStartExhibition: () => void;
  onInspectMatch: (entry: MatchHistoryEntry) => void;
  onClose: () => void;
}

function getStarShortLine(entry: MatchHistoryEntry): { name: string; stat: string } | null {
  const s = entry.threeStars?.[0];
  if (s) {
    const lastName = s.fullName.split(' ').slice(-1)[0] ?? s.fullName;
    const stat =
      s.position === 'G'
        ? `${s.saves}/${s.shotsAgainst} zák.`
        : `${s.goals}G ${s.assists}A`;
    return { name: lastName, stat };
  }
  const fallbackName = entry.threeStarNames?.[0];
  if (fallbackName) {
    return { name: fallbackName.split(' ').slice(-1)[0] ?? fallbackName, stat: '1. hvězda' };
  }
  return null;
}

function getShortStatus(entry: MatchHistoryEntry): string {
  if (entry.wentToShootout) return 'FIN SN';
  if (entry.wentToOvertime) return 'FIN PP';
  return 'FIN';
}

function getResultDotColor(entry: MatchHistoryEntry): string {
  if (entry.outcomeType === 'OT_WIN') return '#38bdf8';
  if (entry.outcomeType === 'OT_LOSS') return '#f59e0b';
  if (entry.won) return '#22c55e';
  return '#f43f5e';
}

export const MatchCenterModal: React.FC<MatchCenterModalProps> = ({
  profile,
  teamOvr,
  initialTab = 'UPCOMING',
  isRegistered = false,
  onClaimStarterBonus,
  onStartEventRound,
  onStartExhibition,
  onInspectMatch,
  onClose,
}) => {
  const [tab, setTab] = useState<MatchCenterTab>(initialTab);
  const [lbLoading, setLbLoading] = useState(false);
  const [lbStatus, setLbStatus] = useState<'ONLINE' | 'OFFLINE' | null>(null);
  const [lbError, setLbError] = useState<string | null>(null);
  const [lbEntries, setLbEntries] = useState<GlobalLeaderboardEntry[]>([]);
  const [lbMyUid, setLbMyUid] = useState<string | null>(null);

  const cup = profile.testCup10 ?? createEmptyTestCupProgress();
  const upcomingRounds = useMemo(() => getUpcomingTestCupRounds(cup), [cup]);
  const nextRound = useMemo(() => getNextTestCupRound(cup), [cup]);
  const eventHistory = profile.eventHistory ?? [];
  const exhibitionHistory = profile.exhibitionHistory ?? [];
  const homeCode = (profile.shortCode || 'PIL').toUpperCase().slice(0, 3);

  const loadLeaderboard = useCallback(async () => {
    setLbLoading(true);
    setLbError(null);
    const res = await fetchTestCupLeaderboard(50);
    setLbStatus(res.status);
    setLbMyUid(res.myUid);
    if (res.status === 'ONLINE') {
      setLbEntries(res.entries);
    } else {
      setLbError(res.errorMessage ?? 'Nepodařilo se načíst žebříček.');
      // Show player's own local entry when offline so the view is still informative
      if (cup.gamesPlayed > 0) {
        setLbEntries([
          {
            uid: 'local-me',
            clubName: profile.clubName,
            shortCode: homeCode,
            crest: profile.crest,
            primaryColor: profile.primaryColor,
            secondaryColor: profile.secondaryColor,
            teamOvr,
            gamesPlayed: cup.gamesPlayed,
            regWins: cup.regWins,
            otWins: cup.otWins,
            otLosses: cup.otLosses,
            regLosses: cup.regLosses,
            goalsFor: cup.goalsFor,
            goalsAgainst: cup.goalsAgainst,
            goalDiff: cup.goalsFor - cup.goalsAgainst,
            points: cup.points,
            updatedAtMs: Date.now(),
          },
        ]);
      } else {
        setLbEntries([]);
      }
    }
    setLbLoading(false);
  }, [cup, homeCode, profile.clubName, profile.crest, profile.primaryColor, profile.secondaryColor, teamOvr]);

  useEffect(() => {
    if (tab === 'LEADERBOARD') {
      void loadLeaderboard();
    }
  }, [tab, loadLeaderboard]);

  const renderMatchCard = (entry: MatchHistoryEntry) => {
    const opp = getClubById(entry.opponentClubId);
    const awayCode = (entry.opponentCode || opp?.code || 'OPP').toUpperCase().slice(0, 3);
    const star = getStarShortLine(entry);
    const isEv = entry.category === 'EVENT' || entry.eventId === 'test-cup-10';

    return (
      <button
        key={entry.id}
        type="button"
        onClick={() => onInspectMatch(entry)}
        className="w-full t-panel p-3 text-left hover:border-[#343942] transition active:scale-[0.99]"
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded bg-[#1a1d22] border border-[#2b2f37] px-1.5 py-0.5 font-mono-num text-[9px] font-bold t-text">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: getResultDotColor(entry) }}
              />
              {getShortStatus(entry)}
            </span>
            {isEv && entry.roundNumber && (
              <span className="rounded bg-[#0a9cff]/15 border border-[#0a9cff]/35 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-[#0a9cff]">
                KOLO {entry.roundNumber}/10
              </span>
            )}
            {!isEv && (
              <span className="rounded bg-white/5 border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold t-text-muted">
                TEST
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 font-mono-num text-[9.5px]">
            {entry.coinReward > 0 && (
              <span className="text-amber-300 font-bold">+{entry.coinReward}</span>
            )}
            {isEv && typeof entry.pointsEarned === 'number' && (
              <span className="text-[#0a9cff] font-bold">+{entry.pointsEarned} b.</span>
            )}
            <ChevronRight className="w-3.5 h-3.5 t-text-muted" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClubCrest
                crest={profile.crest}
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                size={24}
              />
              <span className="font-heading text-[13.5px] font-bold t-text">{homeCode}</span>
              <span className="font-mono-num text-[10px] t-text-muted">SOG {entry.homeShots}</span>
            </div>
            <span
              className={`font-mono-num text-[19px] font-extrabold leading-none ${
                entry.homeGoals >= entry.awayGoals ? 't-text' : 't-text-muted'
              }`}
            >
              {entry.homeGoals}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClubCrest
                crest={opp?.crest ?? 'blades'}
                primaryColor={opp?.primaryColor ?? '#3b82f6'}
                secondaryColor={opp?.secondaryColor ?? '#0f172a'}
                size={24}
              />
              <span className="font-heading text-[13.5px] font-bold t-text-sec">{awayCode}</span>
              <span className="font-mono-num text-[10px] t-text-muted">SOG {entry.awayShots}</span>
            </div>
            <span
              className={`font-mono-num text-[19px] font-extrabold leading-none ${
                entry.awayGoals >= entry.homeGoals ? 't-text' : 't-text-muted'
              }`}
            >
              {entry.awayGoals}
            </span>
          </div>
        </div>

        {star && (
          <div className="mt-2 t-panel-inset px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10.5px]">
            <span className="inline-flex items-center gap-1.5 min-w-0 t-text truncate">
              <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
              <strong className="truncate">{star.name}</strong>
            </span>
            <span className="font-mono-num font-bold text-[#0a9cff] shrink-0">{star.stat}</span>
          </div>
        )}
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-3 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[428px] max-h-[92dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#0a9cff]/15 border border-[#0a9cff]/35 text-[#0a9cff] flex items-center justify-center shrink-0">
              <Trophy className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-heading text-sm font-bold t-text leading-none truncate">
                Zápasové centrum
              </h2>
              <p className="text-[10px] t-text-muted mt-0.5 truncate">
                {TEST_CUP_10_CONFIG.name} · Rozpis, výsledky & žebříček
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Tabs */}
        <div className="px-3 pt-2.5 shrink-0">
          <div className="grid grid-cols-4 p-0.5 t-segmented">
            {(
              [
                ['UPCOMING', 'Nejbližší'],
                ['PLAYED', `Odehrané (${eventHistory.length})`],
                ['LEADERBOARD', 'Žebříček'],
                ['EXHIBITION', `Test (${exhibitionHistory.length})`],
              ] as Array<[MatchCenterTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-1.5 px-1 text-[10px] font-semibold rounded-[7px] transition truncate ${
                  tab === id ? 't-btn-primary' : 't-text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 min-h-0">
          {tab === 'UPCOMING' && (
            <>
              {/* TEST CUP 10 Progress Banner */}
              <div className="t-panel p-3 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 rounded bg-[#0a9cff]/15 border border-[#0a9cff]/35 px-1.5 py-0.5 text-[9.5px] font-bold text-[#0a9cff]">
                      EVENT · STANDARD
                    </span>
                    <h3 className="font-heading text-[15px] font-extrabold t-text mt-1 leading-tight">
                      {TEST_CUP_10_CONFIG.name}
                    </h3>
                    <p className="text-[10.5px] t-text-muted mt-0.5">
                      Odměny: 60 V · 50 VPP · 40 Remíza/PPP · 20 P
                    </p>
                  </div>
                  <div className="text-right shrink-0 font-mono-num">
                    <p className="text-[17px] font-extrabold text-[#0a9cff] leading-none">
                      {cup.points} b.
                    </p>
                    <p className="text-[10px] t-text-muted mt-1">
                      {cup.gamesPlayed}/10 odehráno
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-center font-mono-num text-[10px]">
                  <div className="t-panel-inset py-1.5">
                    <span className="t-text-muted block text-[8.5px]">V (3b)</span>
                    <strong className="text-emerald-400">{cup.regWins}</strong>
                  </div>
                  <div className="t-panel-inset py-1.5">
                    <span className="t-text-muted block text-[8.5px]">V PP (2b)</span>
                    <strong className="text-sky-400">{cup.otWins}</strong>
                  </div>
                  <div className="t-panel-inset py-1.5">
                    <span className="t-text-muted block text-[8.5px]">P PP (1b)</span>
                    <strong className="text-amber-400">{cup.otLosses}</strong>
                  </div>
                  <div className="t-panel-inset py-1.5">
                    <span className="t-text-muted block text-[8.5px]">P (0b)</span>
                    <strong className="text-rose-400">{cup.regLosses}</strong>
                  </div>
                </div>

                {!cup.starterBonusClaimed && (
                  <button
                    type="button"
                    onClick={onClaimStarterBonus}
                    className="w-full py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 hover:bg-amber-500/30 transition"
                  >
                    <Coins className="w-4 h-4" />
                    Vyzvednout startovní bonus +{TEST_CUP_10_CONFIG.starterBonusCoins} mincí
                  </button>
                )}
              </div>

              {upcomingRounds.length === 0 ? (
                <div className="t-panel p-5 text-center space-y-2.5">
                  <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
                  <p className="font-heading text-base font-extrabold t-text">
                    TEST CUP 10 dokončen!
                  </p>
                  <p className="text-xs t-text-muted">
                    Skóre {cup.goalsFor}:{cup.goalsAgainst} · Celkem {cup.points} bodů v globálním žebříčku.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('LEADERBOARD')}
                    className="nhl-cta-pill px-5 py-2.5 text-xs"
                  >
                    Zobrazit globální žebříček
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] font-bold t-text px-0.5">
                    Nejbližší zápasy ({upcomingRounds.length})
                  </p>
                  {upcomingRounds.map((round) => {
                    const opp = getClubById(round.clubId);
                    const isNext = nextRound?.roundNumber === round.roundNumber;
                    return (
                      <div
                        key={round.roundNumber}
                        className={`t-panel p-3 space-y-2.5 ${
                          isNext
                            ? 'border-[#0a9cff] ring-1 ring-[#0a9cff]/45'
                            : 'opacity-80'
                        }`}
                      >
                        {isNext && (
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#0a9cff]/20 border border-[#0a9cff]/45 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[#7dd3fc]">
                              NEJBLIŽŠÍ KOLO K ODEHRÁNÍ
                            </span>
                            <span className="font-mono-num text-[10px] font-bold text-amber-300">
                              Až +{TEST_CUP_10_CONFIG.rewards.regWin} mincí
                            </span>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="flex flex-col items-center shrink-0 w-9">
                              <span className="font-mono-num text-[10px] font-extrabold text-[#0a9cff]">
                                K{round.roundNumber}
                              </span>
                              <span className="text-[8.5px] t-text-muted font-mono-num">
                                OVR {round.targetOvr}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 min-w-0">
                              <ClubCrest
                                crest={profile.crest}
                                primaryColor={profile.primaryColor}
                                secondaryColor={profile.secondaryColor}
                                size={26}
                              />
                              <span className="font-mono-num text-[11px] font-bold t-text">
                                {homeCode}
                              </span>
                              <span className="text-[9.5px] t-text-muted">vs</span>
                              <ClubCrest
                                crest={opp?.crest ?? 'blades'}
                                primaryColor={opp?.primaryColor ?? '#3b82f6'}
                                secondaryColor={opp?.secondaryColor ?? '#0f172a'}
                                size={26}
                              />
                              <div className="min-w-0">
                                <p className="font-mono-num text-[11.5px] font-bold t-text leading-tight">
                                  {opp?.code ?? 'OPP'}
                                </p>
                                <p className="text-[9.5px] t-text-muted truncate leading-tight">
                                  {round.label}
                                </p>
                              </div>
                            </div>
                          </div>

                          {!isNext && (
                            <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-white/5 border border-white/10 px-2 py-1 text-[9.5px] font-semibold t-text-muted">
                              <Lock className="w-2.5 h-2.5" />
                              Po K{round.roundNumber - 1}
                            </span>
                          )}
                        </div>

                        {isNext && (
                          <button
                            type="button"
                            onClick={() => onStartEventRound(round)}
                            className="event-next-round-cta w-full rounded-xl py-2.5 px-3 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            {isRegistered ? (
                              <>
                                <Swords className="w-3.5 h-3.5" />
                                Odehrát {round.roundNumber}. kolo · vs. {opp?.code ?? 'OPP'} (OVR {round.targetOvr})
                              </>
                            ) : (
                              <>
                                <Lock className="w-3.5 h-3.5" />
                                Přihlásit se a odehrát {round.roundNumber}. kolo
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === 'PLAYED' && (
            <div className="space-y-2.5">
              {eventHistory.length === 0 ? (
                <div className="t-panel p-6 text-center space-y-2.5">
                  <Trophy className="w-7 h-7 mx-auto t-text-muted opacity-60" />
                  <p className="font-heading text-sm font-bold t-text">
                    Zatím žádný odehraný zápas v TEST CUP 10
                  </p>
                  <p className="text-xs t-text-muted">
                    Začni 1. kolem a tvoje zápasy se hned objeví tady i ve scoreboardu v Přehledu.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (nextRound) onStartEventRound(nextRound);
                    }}
                    className="nhl-cta-pill px-4 py-2 text-xs"
                  >
                    Hrát 1. kolo
                  </button>
                </div>
              ) : (
                eventHistory.map(renderMatchCard)
              )}
            </div>
          )}

          {tab === 'LEADERBOARD' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold">
                  {lbStatus === 'ONLINE' ? (
                    <>
                      <Globe className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Online · Globální žebříček</span>
                    </>
                  ) : lbStatus === 'OFFLINE' ? (
                    <>
                      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                      <span className="text-amber-400">Lokální náhled</span>
                    </>
                  ) : (
                    <span className="t-text-muted">Načítání…</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void loadLeaderboard()}
                  disabled={lbLoading}
                  className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#0a9cff] disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${lbLoading ? 'animate-spin' : ''}`} />
                  Obnovit
                </button>
              </div>

              {lbError && (
                <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[10.5px] text-amber-200 leading-snug">
                  {lbError}
                </div>
              )}

              <div className="t-panel overflow-hidden">
                {lbLoading && lbEntries.length === 0 ? (
                  <p className="py-8 text-center text-xs t-text-muted">Načítám pořadí…</p>
                ) : lbEntries.length === 0 ? (
                  <div className="py-8 px-4 text-center space-y-2">
                    <Globe className="w-7 h-7 mx-auto t-text-muted opacity-60" />
                    <p className="font-heading text-sm font-bold t-text">
                      Žebříček zatím čeká na první zápasy
                    </p>
                    <p className="text-[11px] t-text-muted">
                      Odehraješ-li první zápas TEST CUP 10, automaticky se sem zapíšeš.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-[10.5px] font-mono-num border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--border-color)] text-[9px] t-text-muted">
                        <th className="text-left pl-2.5 pr-1 py-2">#</th>
                        <th className="text-left px-1 py-2">Klub</th>
                        <th className="text-center px-1 py-2">Z</th>
                        <th className="text-center px-1 py-2">V-VP-PP-P</th>
                        <th className="text-center px-1 py-2">Skóre</th>
                        <th className="text-right pr-2.5 pl-1 py-2 text-[#0a9cff]">B</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {lbEntries.map((row, idx) => {
                        const isMe =
                          row.uid === 'local-me' || (lbMyUid !== null && row.uid === lbMyUid);
                        return (
                          <tr
                            key={row.uid}
                            className={isMe ? 'bg-[#0a9cff]/12' : 'hover:bg-white/5'}
                          >
                            <td className="pl-2.5 pr-1 py-2 font-bold t-text-muted">{idx + 1}.</td>
                            <td className="px-1 py-2 font-sans">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <ClubCrest
                                  crest={row.crest}
                                  primaryColor={row.primaryColor}
                                  secondaryColor={row.secondaryColor}
                                  size={20}
                                />
                                <div className="min-w-0">
                                  <p className="font-mono-num font-extrabold text-[11px] t-text leading-none">
                                    {row.shortCode}
                                    {isMe && (
                                      <span className="ml-1 text-[8.5px] text-[#0a9cff]">TY</span>
                                    )}
                                  </p>
                                  <p className="text-[9px] t-text-muted truncate max-w-[96px] mt-0.5">
                                    {row.clubName}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="text-center px-1 t-text-sec">{row.gamesPlayed}/10</td>
                            <td className="text-center px-1 t-text-sec">
                              {row.regWins}-{row.otWins}-{row.otLosses}-{row.regLosses}
                            </td>
                            <td className="text-center px-1 t-text-muted">
                              {row.goalsFor}:{row.goalsAgainst}
                            </td>
                            <td className="text-right pr-2.5 pl-1 font-extrabold text-[#0a9cff] text-[12px]">
                              {row.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === 'EXHIBITION' && (
            <div className="space-y-2.5">
              <div className="t-panel-inset p-3 flex items-start gap-2.5">
                <FlaskConical className="w-4 h-4 text-[#0a9cff] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] font-bold t-text leading-tight">
                    Testovací exhibiční zápasy ({exhibitionHistory.length}/20)
                  </p>
                  <p className="text-[10px] t-text-muted mt-0.5 leading-snug">
                    Slouží k vyzkoušení enginu a sestavy (bez odměny mincí). Ukládá se posledních
                    20 zápasů odděleně od TEST CUP 10 a nepočítají se do globálního žebříčku.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onStartExhibition}
                className="w-full nhl-outline-btn py-2.5 text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Swords className="w-3.5 h-3.5" />
                Spustit exhibiční test
              </button>

              {exhibitionHistory.length === 0 ? (
                <div className="t-panel p-6 text-center">
                  <p className="text-xs t-text-muted">
                    Zatím nemáš žádné odehrané exhibiční zápasy.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">{exhibitionHistory.map(renderMatchCard)}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
