import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Box,
  CheckCircle2,
  Cloud,
  CloudOff,
  Coins,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Trophy,
  Volume2,
} from 'lucide-react';
import {
  Division,
  MatchHistoryEntry,
  UserClubProfile,
  createEmptyCareerStats,
} from '../../types/game';
import { CLUBS, getClubById } from '../../data/clubs';
import { getPlayerById, getPlayersByClub } from '../../data/players';
import { CARD_SERIES_LIST } from '../../data/cardSeries';
import { useDesignTheme } from '../../themes/ThemeContext';
import { ALL_CREST_OPTIONS, ClubCrest } from '../club/ClubCrest';
import { JERSEY_DESIGN_LIST, PlayerKitGraphic } from '../card/PlayerKitGraphic';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { MatchDetailModal } from '../match/MatchDetailModal';
import { Admin3DCompareModal } from '../match/Admin3DCompareModal';
import { GameRulesModal } from '../rules/GameRulesModal';
import { useAdmin3DPreference } from '../../hooks/useAdmin3DPreference';
import { CLUB_PALETTES } from './OnboardingScreen';
import { GoalHornPicker } from '../audio/GoalHornPicker';
import { AudioSettingsPanel } from '../audio/AudioSettingsPanel';
import { audio, useAudioPreferences } from '../../audio/audioEngine';
import { NewClubInput } from '../../store/useGameStore';
import type { PwaInstallState } from '../../hooks/usePwaInstall';
import type { CloudAccountState } from '../../hooks/useCloudAccount';
import type { AppUpdateState } from '../../hooks/useAppUpdate';

interface ClubScreenProps {
  profile: UserClubProfile;
  pwaInstall?: PwaInstallState;
  appUpdate?: AppUpdateState;
  account?: CloudAccountState;
  onOpenAccount?: () => void;
  onUpdateIdentity: (patch: Partial<NewClubInput>) => void;
  onAddCoins: (amount: number) => void;
  onResetClub: () => void;
}

type ClubSection = 'IDENTITY' | 'STATS' | 'LEAGUE';
type LeaderCategory = 'POINTS' | 'SHOOTERS' | 'PHYSICAL' | 'PIM' | 'FACEOFFS' | 'GOALIES';

const DIVISIONS: Division[] = ['Atlantic', 'Boreal', 'Continental', 'Pacific'];

export const ClubScreen: React.FC<ClubScreenProps> = ({
  profile,
  pwaInstall,
  appUpdate,
  account,
  onOpenAccount,
  onUpdateIdentity,
  onAddCoins,
  onResetClub,
}) => {
  const { openStudio } = useDesignTheme();
  const [section, setSection] = useState<ClubSection>('IDENTITY');
  const [leaderCat, setLeaderCat] = useState<LeaderCategory>('POINTS');
  const [activeDivision, setActiveDivision] = useState<Division>('Atlantic');
  const { activeHornId } = useAudioPreferences();
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<MatchHistoryEntry | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [compare3DOpen, setCompare3DOpen] = useState(false);
  const admin3D = useAdmin3DPreference(Boolean(account?.isAdmin));

  const divisionClubs = useMemo(() => {
    return CLUBS.filter((c) => c.division === activeDivision)
      .map((club) => {
        const roster = getPlayersByClub(club.id);
        const avgOvr = roster.length
          ? Math.round(roster.reduce((s, p) => s + p.baseOvr, 0) / roster.length)
          : 78;
        return { club, rosterCount: roster.length, avgOvr };
      })
      .sort((a, b) => b.avgOvr - a.avgOvr || b.club.titles - a.club.titles);
  }, [activeDivision]);

  const rosterWithStats = useMemo(() => {
    return profile.collection
      .map((inst) => {
        const tpl = getPlayerById(inst.templateId);
        if (!tpl) return null;
        return {
          inst,
          tpl,
          c: inst.careerStats ?? createEmptyCareerStats(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [profile.collection]);

  const playedSkaters = useMemo(
    () => rosterWithStats.filter((x) => x.tpl.position !== 'G' && x.c.gamesPlayed > 0),
    [rosterWithStats]
  );

  const playedGoalies = useMemo(
    () => rosterWithStats.filter((x) => x.tpl.position === 'G' && x.c.goalieSec > 0),
    [rosterWithStats]
  );

  const leaderboardRows = useMemo(() => {
    switch (leaderCat) {
      case 'POINTS':
        return [...playedSkaters]
          .sort((a, b) => b.c.goals + b.c.assists - (a.c.goals + a.c.assists) || b.c.goals - a.c.goals)
          .slice(0, 12);
      case 'SHOOTERS':
        return [...playedSkaters]
          .sort((a, b) => b.c.shots - a.c.shots || b.c.goals - a.c.goals)
          .slice(0, 12);
      case 'PHYSICAL':
        return [...playedSkaters]
          .sort((a, b) => b.c.hits + b.c.blocks - (a.c.hits + a.c.blocks) || b.c.hits - a.c.hits)
          .slice(0, 12);
      case 'PIM':
        return [...playedSkaters]
          .sort((a, b) => b.c.pim - a.c.pim || b.c.hits - a.c.hits)
          .slice(0, 12);
      case 'FACEOFFS':
        return [...playedSkaters]
          .filter((x) => x.c.faceoffsTaken > 0)
          .sort(
            (a, b) =>
              b.c.faceoffsWon / Math.max(1, b.c.faceoffsTaken) -
                a.c.faceoffsWon / Math.max(1, a.c.faceoffsTaken) ||
              b.c.faceoffsWon - a.c.faceoffsWon
          )
          .slice(0, 12);
      case 'GOALIES':
        return [...playedGoalies].sort(
          (a, b) =>
            b.c.saves / Math.max(1, b.c.shotsAgainst) -
            a.c.saves / Math.max(1, a.c.shotsAgainst)
        );
    }
  }, [leaderCat, playedGoalies, playedSkaters]);

  const totalClubGoals = useMemo(
    () => rosterWithStats.reduce((sum, x) => sum + x.c.goals, 0),
    [rosterWithStats]
  );

  const leaderInspectItems = useMemo<InspectableCardItem[]>(
    () =>
      leaderboardRows.map((row, idx) => ({
        key: row.inst.instanceId,
        template: row.tpl,
        instance: row.inst,
        contextLabel: `#${idx + 1} v tabulce klubu`,
      })),
    [leaderboardRows]
  );
  const inspectedLeader =
    inspectIndex !== null && leaderInspectItems[inspectIndex]
      ? leaderInspectItems[inspectIndex]
      : null;

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      <div className="grid grid-cols-3 border-b border-[var(--border-color)]">
        {(
          [
            ['IDENTITY', 'Můj klub'],
            ['STATS', 'Statistiky'],
            ['LEAGUE', 'Liga PIL'],
          ] as Array<[ClubSection, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => {
              setSection(id);
            }}
            className={`py-2.5 text-[12px] transition ${
              section === id
                ? 't-text font-bold border-b-2 border-white'
                : 't-text-muted font-medium hover:t-text-sec'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'STATS' ? (
        <div className="space-y-3">
          {/* Club Summary Strip */}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="t-panel-inset py-2.5 px-1">
              <p className="text-[9.5px] t-text-muted">Zápasy</p>
              <p className="font-mono-num text-base font-extrabold t-text">
                {profile.wins + profile.losses}
              </p>
            </div>
            <div className="t-panel-inset py-2.5 px-1">
              <p className="text-[9.5px] t-text-muted">Bilance</p>
              <p className="font-mono-num text-base font-extrabold t-accent-text">
                {profile.wins}V–{profile.losses}P
              </p>
            </div>
            <div className="t-panel-inset py-2.5 px-1">
              <p className="text-[9.5px] t-text-muted">Góly celkem</p>
              <p className="font-mono-num text-base font-extrabold t-text">{totalClubGoals}</p>
            </div>
          </div>

          {/* 6 Leaderboard Chips */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['POINTS', 'Bodování'],
                ['SHOOTERS', 'Střelci'],
                ['PHYSICAL', 'Hity & Bloky'],
                ['PIM', 'Tresty (TM)'],
                ['FACEOFFS', 'Buly (Centři)'],
                ['GOALIES', 'Brankáři'],
              ] as Array<[LeaderCategory, string]>
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setLeaderCat(cat);
                }}
                className={`px-2.5 py-1 text-[10.5px] font-semibold ${
                  leaderCat === cat ? 't-chip-active' : 't-chip'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Leaderboard Table */}
          <div className="t-panel overflow-hidden">
            {leaderboardRows.length === 0 ? (
              <div className="py-10 px-4 text-center">
                <Trophy className="w-7 h-7 mx-auto t-text-muted mb-2 opacity-60" />
                <p className="font-heading text-sm font-bold t-text">
                  Zatím nejsou odehrané zápasy
                </p>
                <p className="text-xs t-text-muted mt-1">
                  Jakmile odehraješ první zápas, uloží se zde všechny statistiky kádru!
                </p>
              </div>
            ) : (
              <table className="w-full text-[11px] font-mono-num border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-color)] text-[9.5px] t-text-muted">
                    <th className="text-left pl-3 pr-1 py-2">Hráč</th>
                    <th className="text-center px-1 py-2">Z</th>
                    {leaderCat === 'POINTS' && (
                      <>
                        <th className="text-center px-1 py-2">G</th>
                        <th className="text-center px-1 py-2">A</th>
                        <th className="text-center px-1 py-2 text-[#0a9cff]">B</th>
                        <th className="text-right pr-3 py-2">+/-</th>
                      </>
                    )}
                    {leaderCat === 'SHOOTERS' && (
                      <>
                        <th className="text-center px-1 py-2 text-[#0a9cff]">S</th>
                        <th className="text-center px-1 py-2">S%</th>
                        <th className="text-right pr-3 py-2">Tyč</th>
                      </>
                    )}
                    {leaderCat === 'PHYSICAL' && (
                      <>
                        <th className="text-center px-1 py-2 text-[#0a9cff]">HIT</th>
                        <th className="text-center px-1 py-2">BLK</th>
                        <th className="text-right pr-3 py-2">H/Z</th>
                      </>
                    )}
                    {leaderCat === 'PIM' && (
                      <>
                        <th className="text-center px-1 py-2 text-amber-400">TM</th>
                        <th className="text-center px-1 py-2">TM/Z</th>
                        <th className="text-right pr-3 py-2">Stav</th>
                      </>
                    )}
                    {leaderCat === 'FACEOFFS' && (
                      <>
                        <th className="text-center px-1 py-2">W/T</th>
                        <th className="text-right pr-3 py-2 text-[#0a9cff]">Buly %</th>
                      </>
                    )}
                    {leaderCat === 'GOALIES' && (
                      <>
                        <th className="text-center px-1 py-2">V–P</th>
                        <th className="text-center px-1 py-2">GAA</th>
                        <th className="text-center px-1 py-2 text-[#0a9cff]">SV %</th>
                        <th className="text-right pr-3 py-2">SO</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {leaderboardRows.map(({ inst, tpl, c }, idx) => {
                    const pts = c.goals + c.assists;
                    const sPct = c.shots > 0 ? `${((c.goals / c.shots) * 100).toFixed(0)}%` : '—';
                    const foPct =
                      c.faceoffsTaken > 0
                        ? `${((c.faceoffsWon / c.faceoffsTaken) * 100).toFixed(1)}%`
                        : '—';
                    const gaa =
                      c.goalieSec > 0 ? (c.goalsAgainst / (c.goalieSec / 3600)).toFixed(2) : '—';
                    const svPct =
                      c.shotsAgainst > 0
                        ? `${((c.saves / c.shotsAgainst) * 100).toFixed(1)}%`
                        : '—';
                    const isOut =
                      inst.condition &&
                      inst.condition.status !== 'HEALTHY' &&
                      inst.condition.gamesRemaining > 0;

                    return (
                      <tr
                        key={inst.instanceId}
                        onClick={() => {
                          setInspectIndex(idx);
                        }}
                        className="hover:bg-white/5 cursor-pointer transition"
                      >
                        <td className="pl-3 pr-1 py-2 font-sans min-w-0">
                          <p className="font-bold t-text truncate max-w-[128px]">{tpl.fullName}</p>
                          <p className="text-[9px] t-text-muted font-mono-num">
                            {tpl.slot} · #{tpl.number}
                          </p>
                        </td>
                        <td className="text-center px-1 t-text-sec">{c.gamesPlayed}</td>

                        {leaderCat === 'POINTS' && (
                          <>
                            <td className="text-center px-1 t-text">{c.goals}</td>
                            <td className="text-center px-1 t-text-sec">{c.assists}</td>
                            <td className="text-center px-1 font-extrabold text-[#0a9cff]">{pts}</td>
                            <td
                              className={`text-right pr-3 font-bold ${
                                c.plusMinus > 0
                                  ? 'text-emerald-400'
                                  : c.plusMinus < 0
                                  ? 'text-rose-400'
                                  : 't-text-muted'
                              }`}
                            >
                              {c.plusMinus > 0 ? `+${c.plusMinus}` : c.plusMinus}
                            </td>
                          </>
                        )}
                        {leaderCat === 'SHOOTERS' && (
                          <>
                            <td className="text-center px-1 font-extrabold text-[#0a9cff]">
                              {c.shots}
                            </td>
                            <td className="text-center px-1 t-text-sec">{sPct}</td>
                            <td className="text-right pr-3 t-text-muted">{c.postsHit}</td>
                          </>
                        )}
                        {leaderCat === 'PHYSICAL' && (
                          <>
                            <td className="text-center px-1 font-extrabold text-[#0a9cff]">
                              {c.hits}
                            </td>
                            <td className="text-center px-1 t-text">{c.blocks}</td>
                            <td className="text-right pr-3 t-text-muted">
                              {(c.hits / Math.max(1, c.gamesPlayed)).toFixed(1)}
                            </td>
                          </>
                        )}
                        {leaderCat === 'PIM' && (
                          <>
                            <td className="text-center px-1 font-extrabold text-amber-400">
                              {c.pim}
                            </td>
                            <td className="text-center px-1 t-text-sec">
                              {(c.pim / Math.max(1, c.gamesPlayed)).toFixed(1)}
                            </td>
                            <td className="text-right pr-3 text-[9.5px]">
                              {isOut ? (
                                <span className="text-rose-400 font-bold">
                                  {inst.condition?.status === 'SUSPENDED' ? 'Stop' : 'Zran.'}
                                </span>
                              ) : (
                                <span className="text-emerald-400">OK</span>
                              )}
                            </td>
                          </>
                        )}
                        {leaderCat === 'FACEOFFS' && (
                          <>
                            <td className="text-center px-1 t-text-sec">
                              {c.faceoffsWon}/{c.faceoffsTaken}
                            </td>
                            <td className="text-right pr-3 font-extrabold text-[#0a9cff]">
                              {foPct}
                            </td>
                          </>
                        )}
                        {leaderCat === 'GOALIES' && (
                          <>
                            <td className="text-center px-1 t-text-sec">
                              {c.wins}–{c.losses}
                            </td>
                            <td className="text-center px-1 t-text">{gaa}</td>
                            <td className="text-center px-1 font-extrabold text-[#0a9cff]">
                              {svPct}
                            </td>
                            <td className="text-right pr-3 t-text">{c.shutouts}</td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Event History (TEST CUP 10) */}
          {(profile.eventHistory?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <p className="font-heading text-xs font-bold text-[#0a9cff] px-0.5">
                TEST CUP 10 ({profile.eventHistory!.length}/10)
              </p>
              <div className="space-y-1.5">
                {profile.eventHistory!.map((m) => {
                  const opp = getClubById(m.opponentClubId);
                  const oppName = opp?.name || m.opponentName || m.opponentCode;
                  return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInspectedMatch(m)}
                    className={`w-full text-left t-panel-inset px-3 py-2 flex items-center justify-between gap-2 border-l-2 hover:bg-white/5 transition ${
                      m.won ? 'border-l-emerald-400' : m.outcomeType === 'OT_LOSS' ? 'border-l-amber-400' : 'border-l-rose-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-bold t-text truncate">
                        K{m.roundNumber ?? '—'} · {profile.clubName} vs. {oppName}
                      </p>
                      <p className="font-mono-num text-[9.5px] t-text-muted">
                        SOG {m.homeShots}:{m.awayShots} · ({m.periodGoalsHome[0]}:{m.periodGoalsAway[0]}, {m.periodGoalsHome[1]}:{m.periodGoalsAway[1]}, {m.periodGoalsHome[2]}:{m.periodGoalsAway[2]})
                        {m.wentToOvertime ? (m.wentToShootout ? ' SN' : ' PP') : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-mono-num text-sm font-extrabold ${
                          m.won ? 'text-emerald-400' : m.outcomeType === 'OT_LOSS' ? 'text-amber-300' : 'text-rose-400'
                        }`}
                      >
                        {m.homeGoals}:{m.awayGoals}
                      </span>
                      <span className="block font-mono-num text-[9px] text-amber-300">
                        +{m.coinReward} · +{m.pointsEarned ?? 0}b
                      </span>
                    </div>
                  </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Exhibition Matches History (max 20) */}
          {(profile.exhibitionHistory?.length ?? 0) > 0 && (
            <div className="space-y-1.5">
              <p className="font-heading text-xs font-bold t-text px-0.5">
                Exhibiční zápasy ({profile.exhibitionHistory!.length}/20)
              </p>
              <div className="space-y-1.5">
                {profile.exhibitionHistory!.map((m) => {
                  const opp = getClubById(m.opponentClubId);
                  const oppName = opp?.name || m.opponentName || m.opponentCode;
                  return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setInspectedMatch(m)}
                    className={`w-full text-left t-panel-inset px-3 py-2 flex items-center justify-between gap-2 border-l-2 hover:bg-white/5 transition ${
                      m.won ? 'border-l-emerald-400' : 'border-l-rose-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-heading text-xs font-bold t-text truncate">
                        {profile.clubName} vs. {oppName}
                      </p>
                      <p className="font-mono-num text-[9.5px] t-text-muted">
                        SOG {m.homeShots}:{m.awayShots} · ({m.periodGoalsHome[0]}:{m.periodGoalsAway[0]}, {m.periodGoalsHome[1]}:{m.periodGoalsAway[1]}, {m.periodGoalsHome[2]}:{m.periodGoalsAway[2]})
                        {m.wentToOvertime ? (m.wentToShootout ? ' SN' : ' PP') : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`font-mono-num text-sm font-extrabold ${
                          m.won ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.homeGoals}:{m.awayGoals}
                      </span>
                      <span className="block font-mono-num text-[9px] text-amber-300">
                        +{m.coinReward}
                      </span>
                    </div>
                  </button>
                  );
                })}
              </div>
            </div>
          )}

          {inspectedMatch && (
            <MatchDetailModal
              entry={inspectedMatch}
              profile={profile}
              onClose={() => setInspectedMatch(null)}
            />
          )}
        </div>
      ) : section === 'IDENTITY' ? (
        <>
          {account && onOpenAccount && (
            <button
              type="button"
              onClick={onOpenAccount}
              className="w-full t-panel p-3.5 flex items-center justify-between gap-3 text-left hover:opacity-95 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    account.syncStatus === 'ERROR'
                      ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                      : account.syncStatus === 'OFFLINE'
                      ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                      : account.isPermanentAccount
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                      : 'bg-[#0a9cff]/15 border-[#0a9cff]/35 text-[#0a9cff]'
                  }`}
                >
                  {account.syncStatus === 'ERROR' ? (
                    <AlertTriangle className="w-4 h-4" />
                  ) : account.syncStatus === 'OFFLINE' ? (
                    <CloudOff className="w-4 h-4" />
                  ) : account.isPermanentAccount ? (
                    <ShieldCheck className="w-4 h-4" />
                  ) : (
                    <Cloud className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-[13px] font-bold t-text leading-tight truncate">
                    {account.isPermanentAccount
                      ? `Účet propojen${account.user?.email ? ` · ${account.user.email}` : ''}`
                      : 'Nepřihlášen — přihlas se pro zápasy a balíčky'}
                  </p>
                  <p className="text-[10.5px] t-text-muted truncate mt-0.5">
                    {account.syncStatus === 'SYNCING'
                      ? 'Ukládám postup do cloudu…'
                      : account.syncStatus === 'ERROR'
                      ? account.syncError ?? 'Chyba synchronizace'
                      : account.syncStatus === 'OFFLINE'
                      ? 'Offline — změny se odešlou po připojení'
                      : account.isPermanentAccount
                      ? account.lastSyncedAt
                        ? `Zálohováno ${new Date(account.lastSyncedAt).toLocaleTimeString('cs-CZ', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : 'Automatická cloudová synchronizace'
                      : 'Pro balíčky, zápasy, odměny a cloud zálohu se přihlas nebo registruj'}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  account.isPermanentAccount ? 'text-emerald-400' : 'text-[#0a9cff]'
                }`}
              >
                {account.isPermanentAccount ? 'Spravovat →' : 'Přihlásit →'}
              </span>
            </button>
          )}

          {pwaInstall && (
            <button
              type="button"
              onClick={() => void pwaInstall.triggerInstall()}
              className="w-full t-panel p-3.5 flex items-center justify-between gap-3 text-left hover:opacity-95 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-[#0a9cff]/15 border border-[#0a9cff]/35 text-[#0a9cff] flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-[13px] font-bold t-text leading-tight">
                    {pwaInstall.isStandalone
                      ? 'Aplikace je nainstalovaná'
                      : 'Nainstalovat aplikaci do telefonu'}
                  </p>
                  <p className="text-[10.5px] t-text-muted truncate mt-0.5">
                    {pwaInstall.isStandalone
                      ? 'Běží v režimu celé obrazovky'
                      : 'Přidej si hru na plochu pro rychlé spouštění'}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold text-[#0a9cff] shrink-0">
                {pwaInstall.isStandalone ? 'OK' : 'Instalovat →'}
              </span>
            </button>
          )}

          {appUpdate && (
            <button
              type="button"
              disabled={appUpdate.isUpdating || appUpdate.checking}
              onClick={() => {
                if (appUpdate.updateAvailable) {
                  void appUpdate.applyUpdate();
                } else {
                  void appUpdate.checkNow(true);
                }
              }}
              className={`w-full t-panel p-3.5 flex items-center justify-between gap-3 text-left hover:opacity-95 transition disabled:opacity-75 ${
                appUpdate.updateAvailable ? 'ring-1 ring-[#0a9cff]/55' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    appUpdate.updateAvailable
                      ? 'bg-[#0a9cff]/20 border-[#0a9cff]/45 text-[#38bdf8]'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                  }`}
                >
                  {appUpdate.isUpdating || appUpdate.checking ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : appUpdate.updateAvailable ? (
                    <RefreshCw className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-[13px] font-bold t-text leading-tight truncate">
                    {appUpdate.isUpdating
                      ? 'Aktualizuji aplikaci…'
                      : appUpdate.updateAvailable
                      ? 'Dostupná nová verze hry'
                      : 'Aktualizace aplikace'}
                  </p>
                  <p className="text-[10.5px] t-text-muted truncate mt-0.5 font-mono-num">
                    {appUpdate.updateAvailable
                      ? 'Klepni pro aktualizaci (progres zůstane uložený)'
                      : appUpdate.checking
                      ? 'Kontroluji novou verzi…'
                      : appUpdate.lastCheckResult === 'OFFLINE'
                      ? `v${appUpdate.currentVersion} · ${appUpdate.currentBuildId.slice(0, 8)} · offline`
                      : appUpdate.lastCheckResult === 'DEV'
                      ? `v${appUpdate.currentVersion} · vývojový režim`
                      : appUpdate.lastCheckResult === 'UP_TO_DATE'
                      ? `v${appUpdate.currentVersion} · ${appUpdate.currentBuildId.slice(0, 8)} · aktuální`
                      : `Verze v${appUpdate.currentVersion} · build ${appUpdate.currentBuildId.slice(0, 8)}`}
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold shrink-0 ${
                  appUpdate.updateAvailable ? 'text-[#38bdf8]' : 't-accent-text'
                }`}
              >
                {appUpdate.isUpdating
                  ? '…'
                  : appUpdate.updateAvailable
                  ? 'Aktualizovat →'
                  : appUpdate.checking
                  ? '…'
                  : 'Zkontrolovat →'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setRulesOpen(true)}
            className="w-full t-panel p-3.5 flex items-center justify-between gap-3 text-left hover:opacity-95 transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl t-accent-pill flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="font-heading text-[13px] font-bold t-text leading-tight">
                  Pravidla a herní systém
                </p>
                <p className="text-[10.5px] t-text-muted truncate mt-0.5">
                  Atributy 24+18, chemie, zápasový engine, únavový model, odměny
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold t-accent-text shrink-0">
              Otevřít →
            </span>
          </button>

          <div className="t-panel p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold t-text">
                <Sparkles className="w-3.5 h-3.5 t-accent-text" />
                Sběratelské série karet (5 edic)
              </span>
              <button
                onClick={() => {
                  openStudio();
                }}
                className="text-[11px] font-semibold t-accent-text"
              >
                Katalog →
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {CARD_SERIES_LIST.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    openStudio();
                  }}
                  className="py-1.5 px-1 rounded-lg text-center t-chip transition hover:opacity-90"
                >
                  <span
                    className="block w-5 h-1.5 rounded-full mx-auto mb-1"
                    style={{ backgroundColor: s.accentHex }}
                  />
                  <span className="block text-[8.5px] font-semibold truncate">{s.shortName}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="t-panel p-4 flex items-center justify-center gap-6">
            <ClubCrest
              crest={profile.crest}
              primaryColor={profile.primaryColor}
              secondaryColor={profile.secondaryColor}
              size={68}
            />
            <div className="w-[74px] h-[74px]">
              <PlayerKitGraphic
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                crest={profile.crest}
                number={1}
                position="F"
                jerseyPattern={profile.jerseyPattern}
                className="w-full h-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_84px] gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Název klubu</span>
              <input
                value={profile.clubName}
                onChange={(e) => onUpdateIdentity({ clubName: e.target.value })}
                maxLength={24}
                className="mt-1 w-full t-input px-3 py-2 text-sm font-medium"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Zkratka</span>
              <input
                value={profile.shortCode}
                onChange={(e) => onUpdateIdentity({ shortCode: e.target.value })}
                maxLength={3}
                className="mt-1 w-full t-input px-2 py-2 text-center font-mono-num text-sm font-bold uppercase"
              />
            </label>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">Barvy klubu</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {CLUB_PALETTES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    onUpdateIdentity({ primaryColor: p.primary, secondaryColor: p.secondary });
                  }}
                  className={`rounded-lg p-1 ${profile.primaryColor === p.primary ? 't-accent-pill' : 't-chip'}`}
                >
                  <span className="flex w-full h-5 rounded overflow-hidden ring-1 ring-black/15">
                    <span className="flex-1" style={{ backgroundColor: p.primary }} />
                    <span className="w-2.5" style={{ backgroundColor: p.secondary }} />
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">
              Vzor dresu ({JERSEY_DESIGN_LIST.length})
            </span>
            <div className="mt-1.5 grid grid-cols-4 gap-1.5 max-h-[220px] overflow-y-auto p-1 rounded-2xl border border-[var(--border-color)] bg-[#050506]">
              {JERSEY_DESIGN_LIST.map((d) => {
                const selected = profile.jerseyPattern === d.id;
                return (
                  <button
                    type="button"
                    key={d.id}
                    onClick={() => {
                      onUpdateIdentity({ jerseyPattern: d.id });
                    }}
                    title={d.label}
                    className={`rounded-xl p-1 flex flex-col items-center gap-0.5 transition ${
                      selected ? 't-accent-pill' : 't-chip hover:opacity-90'
                    }`}
                  >
                    <PlayerKitGraphic
                      compact
                      crest={profile.crest}
                      primaryColor={profile.primaryColor}
                      secondaryColor={profile.secondaryColor}
                      jerseyPattern={d.id}
                      className="w-10 h-10"
                    />
                    <span className="font-mono-num text-[9px] font-bold leading-none">
                      #{d.id}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">
              Znak klubu ({ALL_CREST_OPTIONS.length})
            </span>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              {ALL_CREST_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    onUpdateIdentity({ crest: opt.id });
                  }}
                  title={opt.label}
                  className={`rounded-xl p-1.5 flex items-center justify-center ${
                    profile.crest === opt.id ? 't-accent-pill' : 't-chip'
                  }`}
                >
                  <ClubCrest
                    crest={opt.id}
                    primaryColor={profile.primaryColor}
                    secondaryColor={profile.secondaryColor}
                    size={26}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">
              Gólová siréna (32 unikátních sirén PIL)
            </span>
            <div className="mt-1.5">
              <GoalHornPicker
                value={profile.goalHornId}
                onChange={(goalHornId) => onUpdateIdentity({ goalHornId })}
              />
            </div>
          </div>

          <AudioSettingsPanel />

          {account?.isAdmin && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                    <span className="font-heading text-xs font-extrabold text-white truncate">
                      3D Lab — Taktické diorama
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-300/80 mt-0.5 leading-snug">
                    Experimentální 3D animace pro <code className="text-sky-300">BREAKAWAY</code> (jen pro tvůj admin účet).
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-sky-400/50 bg-sky-500/20 px-2 py-0.5 text-[9px] font-mono-num font-extrabold text-sky-200">
                  ADMIN ONLY
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audio.playConfirm();
                    admin3D.toggle();
                  }}
                  className={`rounded-lg border py-2 px-2 text-[11px] font-bold transition flex items-center justify-center gap-1.5 ${
                    admin3D.enabled
                      ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                      : 'bg-slate-900/70 border-white/15 text-slate-200 hover:bg-slate-800/80'
                  }`}
                >
                  <Box className="w-3.5 h-3.5" />
                  3D v zápase: {admin3D.enabled ? 'ZAP' : 'VYP'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audio.playConfirm();
                    setCompare3DOpen(true);
                  }}
                  className="rounded-lg border border-sky-400/50 bg-sky-500/20 hover:bg-sky-500/30 text-sky-100 py-2 px-2 text-[11px] font-bold transition flex items-center justify-center gap-1"
                >
                  Porovnat 2D vs 3D
                </button>
              </div>
            </div>
          )}

          <div className={account?.isAdmin ? 'grid grid-cols-2 gap-2' : 'grid grid-cols-1'}>
            {account?.isAdmin && (
              <button
                onClick={() => {
                  audio.playCoinReward();
                  onAddCoins(500);
                }}
                className="t-badge-warn rounded-lg flex items-center justify-center gap-1.5 py-2 text-xs font-semibold"
              >
                <Coins className="w-3.5 h-3.5" /> +500 (Dev)
              </button>
            )}
            <button
              onClick={() => {
                const msg = account?.user
                  ? 'Opravdu chceš resetovat klub i jeho cloudovou zálohu a začít znovu?'
                  : 'Opravdu chceš resetovat klub a začít znovu?';
                if (window.confirm(msg)) {
                  onResetClub();
                }
              }}
              className="t-btn-ghost flex items-center justify-center gap-1.5 py-2 text-xs"
              style={{ color: 'var(--danger-ink)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset klubu
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-4 border-b border-[var(--border-color)]">
            {DIVISIONS.map((div) => (
              <button
                key={div}
                onClick={() => {
                  setActiveDivision(div);
                }}
                className={`py-2.5 text-[11px] truncate px-1 transition ${
                  activeDivision === div
                    ? 't-text font-bold border-b-2 border-white'
                    : 't-text-muted font-medium hover:t-text-sec'
                }`}
              >
                {div}
              </button>
            ))}
          </div>

          <div className="t-panel overflow-hidden">
            <table className="w-full text-[12px] border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[10.5px]">
                  <th className="text-left pl-3.5 pr-2 py-2.5 font-bold t-text border-r border-[var(--border-color)] w-[148px]">
                    {activeDivision}
                  </th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">ZAL</th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">KARTY</th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">TITULY</th>
                  <th className="text-right pr-3.5 py-2.5 font-extrabold text-[#0a9cff]">OVR ▾</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#16181c]">
                {divisionClubs.map(({ club, rosterCount, avgOvr }, idx) => (
                  <tr
                    key={club.id}
                    className={
                      club.code === profile.shortCode.toUpperCase()
                        ? 'bg-[#0a9cff]/10'
                        : 'hover:bg-[#131519]'
                    }
                  >
                    <td className="pl-3 pr-2 py-2.5 border-r border-[var(--border-color)]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="w-4 text-[10.5px] t-text-muted text-right shrink-0">
                          {idx + 1}
                        </span>
                        <ClubCrest
                          crest={club.crest}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={20}
                        />
                        <PlayerKitGraphic
                          compact
                          crest={club.crest}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          accentColor={club.accentColor}
                          jerseyPattern={club.jerseyPattern}
                          position="F"
                          className="w-6 h-6 shrink-0"
                        />
                        <span className="font-heading font-bold text-[12px] t-text truncate">
                          {club.name}
                        </span>
                      </div>
                    </td>
                    <td className="text-center t-text-sec">{club.foundedYear}</td>
                    <td className="text-center t-text-sec">{rosterCount}</td>
                    <td className="text-center t-text-sec">{club.titles}</td>
                    <td className="text-right pr-3.5 font-extrabold text-[13px] t-text">
                      <div className="inline-flex items-center gap-1.5 justify-end">
                        <span>{avgOvr}</span>
                        <button
                          type="button"
                          onClick={() => {
                            if (activeHornId === club.id) audio.stopGoalHorn();
                            else audio.playGoalHorn(club.id, { ignoreCategory: true });
                          }}
                          className={`w-6 h-6 rounded-md flex items-center justify-center transition ${
                            activeHornId === club.id
                              ? 'bg-rose-500/20 text-rose-300'
                              : 't-btn-ghost t-accent-text'
                          }`}
                          title={`Přehrát sirénu ${club.fullName}`}
                          aria-label={`Přehrát sirénu ${club.fullName}`}
                        >
                          {activeHornId === club.id ? (
                            <Square className="w-2.5 h-2.5 fill-current" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {inspectedLeader && inspectIndex !== null && (
        <CardDetailModal
          template={inspectedLeader.template}
          instance={inspectedLeader.instance}
          items={leaderInspectItems}
          currentIndex={inspectIndex}
          onSelectIndex={setInspectIndex}
          onClose={() => setInspectIndex(null)}
        />
      )}

      {rulesOpen && <GameRulesModal onClose={() => setRulesOpen(false)} />}

      {account?.isAdmin && compare3DOpen && (
        <Admin3DCompareModal
          profile={profile}
          admin3DEnabled={admin3D.enabled}
          onToggleAdmin3D={admin3D.setEnabled}
          onClose={() => setCompare3DOpen(false)}
        />
      )}
    </div>
  );
};
