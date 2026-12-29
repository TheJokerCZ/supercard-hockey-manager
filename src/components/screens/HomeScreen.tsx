import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Coins,
  FlaskConical,
  Globe,
  Layers,
  Lock,
  Play,
  Shield,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  AppTab,
  MatchHistoryEntry,
  OwnedCardInstance,
  PlayerTemplate,
  RARITY_META,
  UserClubProfile,
} from '../../types/game';
import { TeamPowerSummary, getEffectiveCardStats } from '../../engine/cardMath';
import { CARD_SERIES_LIST } from '../../data/cardSeries';
import { getClubById } from '../../data/clubs';
import { PLAYERS, getPlayerById } from '../../data/players';
import {
  TEST_CUP_10_CONFIG,
  TestCupRound,
  createEmptyTestCupProgress,
  getNextTestCupRound,
} from '../../data/events';
import { useDesignTheme } from '../../themes/ThemeContext';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { ExhibitionMatchModal } from '../match/ExhibitionMatchModal';
import { MatchCenterModal, MatchCenterTab } from '../match/MatchCenterModal';
import { MatchDetailModal } from '../match/MatchDetailModal';
import type { MatchCompletionPayload } from '../../store/useGameStore';

interface HomeScreenProps {
  profile: UserClubProfile;
  power: TeamPowerSummary;
  isAdmin?: boolean;
  isRegistered?: boolean;
  onRequireAuth?: () => void;
  onNavigate: (tab: AppTab) => void;
  onClaimTestCupStarterBonus: () => void;
  onRecordMatchResult: (payload: MatchCompletionPayload) => void;
}

type HomeShowcaseTab = 'CARDS' | 'SERIES' | 'SEASON';

function getStarMini(entry: MatchHistoryEntry): { name: string; stat: string } | null {
  const star = entry.threeStars?.[0];
  if (star) {
    const shortName = star.fullName.split(' ').slice(-1)[0] ?? star.fullName;
    const stat =
      star.position === 'G'
        ? `${star.saves}/${star.shotsAgainst}`
        : `${star.goals}G ${star.assists}A`;
    return { name: shortName, stat };
  }
  const fallback = entry.threeStarNames?.[0];
  if (fallback) {
    return { name: fallback.split(' ').slice(-1)[0] ?? fallback, stat: 'MVP' };
  }
  return null;
}

function getScoreboardStatus(entry: MatchHistoryEntry): { label: string; dot: string } {
  const label = entry.wentToShootout
    ? 'FIN SN'
    : entry.wentToOvertime
    ? 'FIN PP'
    : 'FIN';
  const dot =
    entry.outcomeType === 'OT_WIN'
      ? '#38bdf8'
      : entry.outcomeType === 'OT_LOSS'
      ? '#f59e0b'
      : entry.won
      ? '#22c55e'
      : '#f43f5e';
  return { label, dot };
}

interface RadialGaugeProps {
  pct: number;
  color: string;
  label: string;
  mainValue: string;
  subValue: string;
}

const RadialGauge: React.FC<RadialGaugeProps> = ({
  pct,
  color,
  label,
  mainValue,
  subValue,
}) => {
  const r = 41;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  const dash = (clamped / 100) * c;

  return (
    <div className="relative flex items-center justify-center w-[108px] h-[108px]">
      <svg width="108" height="108" viewBox="0 0 108 108" className="-rotate-90">
        <circle cx="54" cy="54" r={r} fill="none" stroke="#24272d" strokeWidth="10" />
        <circle
          cx="54"
          cy="54"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${dash.toFixed(1)} ${c.toFixed(1)}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[9.5px] font-bold tracking-wider uppercase" style={{ color }}>
          {label}
        </span>
        <span className="font-mono-num text-[17px] leading-tight font-bold t-text">
          {mainValue}
        </span>
        <span className="font-mono-num text-[9.5px] t-text-muted leading-none mt-0.5">
          {subValue}
        </span>
      </div>
    </div>
  );
};

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  power,
  isAdmin = false,
  isRegistered = false,
  onRequireAuth,
  onNavigate,
  onClaimTestCupStarterBonus,
  onRecordMatchResult,
}) => {
  const { openStudio } = useDesignTheme();
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [showExhibition, setShowExhibition] = useState(false);
  const [activeEventRound, setActiveEventRound] = useState<TestCupRound | null>(null);
  const [matchCenterTab, setMatchCenterTab] = useState<MatchCenterTab | null>(null);
  const [inspectedMatch, setInspectedMatch] = useState<MatchHistoryEntry | null>(null);
  const [phaseNotice, setPhaseNotice] = useState<'SEASON' | null>(null);
  const [showcaseTab, setShowcaseTab] = useState<HomeShowcaseTab>('CARDS');

  const topCards = useMemo(() => {
    return profile.collection
      .map((inst) => {
        const tpl = getPlayerById(inst.templateId);
        if (!tpl) return null;
        const ovr = getEffectiveCardStats(tpl, inst).ovr;
        return { instance: inst, template: tpl, ovr };
      })
      .filter(
        (x): x is { instance: OwnedCardInstance; template: PlayerTemplate; ovr: number } =>
          Boolean(x)
      )
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 4);
  }, [profile.collection]);

  const topInspectItems = useMemo<InspectableCardItem[]>(
    () =>
      topCards.map((item, idx) => ({
        key: item.instance.instanceId,
        template: item.template,
        instance: item.instance,
        contextLabel: `Top ${idx + 1} · Nejlepší karty`,
      })),
    [topCards]
  );
  const inspectedTop =
    inspectIndex !== null && topInspectItems[inspectIndex]
      ? topInspectItems[inspectIndex]
      : null;

  const cup = profile.testCup10 ?? createEmptyTestCupProgress();
  const eventHistory = useMemo(
    () => (profile.eventHistory ?? []).slice(0, 10),
    [profile.eventHistory]
  );
  const exhibitionCount = (profile.exhibitionHistory ?? []).length;
  const nextRound = useMemo(() => getNextTestCupRound(cup), [cup]);
  const nextOpponent = useMemo(
    () => (nextRound ? getClubById(nextRound.clubId) : undefined),
    [nextRound]
  );
  const homeCode = (profile.shortCode || 'PIL').toUpperCase().slice(0, 3);

  const starCard = topCards[0] ?? null;
  const tierMeta = RARITY_META[power.tier];
  const capFree = Math.max(0, power.capLimit - power.capUsed);
  const capUsedPct = power.capLimit > 0 ? (power.capUsed / power.capLimit) * 100 : 0;

  const handleClaimStarterBonus = () => {
    if (!isRegistered) {
      onRequireAuth?.();
      return;
    }
    onClaimTestCupStarterBonus();
  };

  const launchEventRound = (round: TestCupRound) => {
    if (!isRegistered) {
      onRequireAuth?.();
      return;
    }
    if (!cup.starterBonusClaimed) {
      onClaimTestCupStarterBonus();
    }
    setMatchCenterTab(null);
    setActiveEventRound(round);
  };

  const launchExhibitionMatch = () => {
    if (!isRegistered) {
      onRequireAuth?.();
      return;
    }
    setMatchCenterTab(null);
    setActiveEventRound(null);
    setShowExhibition(true);
  };

  return (
    <div className="px-3.5 py-3 space-y-3.5 pb-6">
      {/* Top Broadcast Title Row */}
      <div className="flex items-center justify-between gap-2 px-0.5 pt-0.5">
        <h1 className="font-heading text-[24px] font-extrabold tracking-tight t-text leading-none">
          Přehled
        </h1>
        <span className="shrink-0 rounded-full bg-[#141619] border border-[#24272d] px-2.5 py-1 font-mono-num text-[10.5px] font-semibold t-text-sec">
          ${power.capUsed.toFixed(1)}M / ${power.capLimit.toFixed(0)}M
        </span>
      </div>

      {/* NHL-Style Event Scoreboard (max 10 played TEST CUP 10 matches, 2 side-by-side) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center gap-1 rounded bg-[#0a9cff]/15 border border-[#0a9cff]/35 px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide text-[#0a9cff] shrink-0">
              <Trophy className="w-2.5 h-2.5" />
              {TEST_CUP_10_CONFIG.name}
            </span>
            <span className="font-mono-num text-[10.5px] t-text-muted truncate">
              {cup.gamesPlayed}/10 odehráno
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMatchCenterTab(eventHistory.length > 0 ? 'PLAYED' : 'UPCOMING')}
            className="text-[11px] font-semibold text-[#0a9cff] inline-flex items-center gap-0.5 shrink-0 hover:opacity-85 transition"
          >
            Všechny zápasy
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {eventHistory.length === 0 ? (
          <div className="t-panel p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-heading text-[13px] font-bold t-text leading-tight">
                  Scoreboard {TEST_CUP_10_CONFIG.name}
                </p>
                <p className="text-[11px] t-text-muted mt-0.5 leading-snug">
                  Zde se zobrazí odehrané zápasy eventu (2 vedle sebe, max. 10) s hvězdou a statistikami.
                </p>
              </div>
              <span className="w-9 h-9 rounded-xl bg-[#0a9cff]/12 border border-[#0a9cff]/30 text-[#0a9cff] flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4" />
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMatchCenterTab('UPCOMING')}
                className="nhl-outline-btn py-2 text-[11px]"
              >
                Nejbližší zápasy (10)
              </button>
              <button
                type="button"
                onClick={() => {
                  if (nextRound) launchEventRound(nextRound);
                }}
                className="event-next-round-cta rounded-full py-2 px-2 text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
              >
                {!isRegistered ? (
                  <>
                    <Lock className="w-3 h-3" />
                    Přihlásit & Hrát K1
                  </>
                ) : cup.starterBonusClaimed ? (
                  'Hrát Kolo 1'
                ) : (
                  '+250 mincí & Hrát K1'
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-0.5">
            {eventHistory.map((m) => {
              const opp = getClubById(m.opponentClubId);
              const awayCode = (m.opponentCode || opp?.code || 'OPP').toUpperCase().slice(0, 3);
              const st = getScoreboardStatus(m);
              const star = getStarMini(m);

              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setInspectedMatch(m)}
                  className="w-[calc(50%-5px)] shrink-0 snap-start t-panel p-2.5 text-left hover:border-[#343942] transition active:scale-[0.98] flex flex-col justify-between"
                >
                  {/* Status + Round */}
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="inline-flex items-center gap-1 rounded bg-[#1a1d22] border border-[#2b2f37] px-1.5 py-[2px] font-mono-num text-[8.5px] font-bold t-text leading-none">
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: st.dot }}
                      />
                      {st.label}
                    </span>
                    <span className="font-mono-num text-[9px] font-bold text-[#0a9cff]">
                      {m.roundNumber ? `K${m.roundNumber}` : 'CUP'}
                    </span>
                  </div>

                  {/* Teams (3-letter codes) + SOG + Scores */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ClubCrest
                          crest={profile.crest}
                          primaryColor={profile.primaryColor}
                          secondaryColor={profile.secondaryColor}
                          size={22}
                        />
                        <div className="min-w-0">
                          <p className="font-heading text-[12px] font-extrabold t-text leading-none">
                            {homeCode}
                          </p>
                          <p className="font-mono-num text-[8.5px] t-text-muted leading-none mt-0.5">
                            SOG {m.homeShots}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-[18px] font-extrabold leading-none ${
                          m.homeGoals >= m.awayGoals ? 't-text' : 't-text-muted'
                        }`}
                      >
                        {m.homeGoals}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <ClubCrest
                          crest={opp?.crest ?? 'blades'}
                          primaryColor={opp?.primaryColor ?? '#3b82f6'}
                          secondaryColor={opp?.secondaryColor ?? '#0f172a'}
                          size={22}
                        />
                        <div className="min-w-0">
                          <p className="font-heading text-[12px] font-extrabold t-text-sec leading-none">
                            {awayCode}
                          </p>
                          <p className="font-mono-num text-[8.5px] t-text-muted leading-none mt-0.5">
                            SOG {m.awayShots}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`font-mono-num text-[18px] font-extrabold leading-none ${
                          m.awayGoals >= m.homeGoals ? 't-text' : 't-text-muted'
                        }`}
                      >
                        {m.awayGoals}
                      </span>
                    </div>
                  </div>

                  {/* Star of the Game Micro-box */}
                  {star && (
                    <div className="mt-2 t-panel-inset px-2 py-1 flex items-center justify-between gap-1 text-[9.5px]">
                      <span className="inline-flex items-center gap-1 min-w-0 t-text truncate">
                        <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                        <span className="font-bold truncate">{star.name}</span>
                      </span>
                      <span className="font-mono-num font-bold text-[#0a9cff] shrink-0 text-[9px]">
                        {star.stat}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Broadcast Event Hub Card (TEST CUP 10) */}
      <div className="t-panel p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1a1d22] border border-[#2b2f37] px-2 py-1 text-[10px] font-bold tracking-wider uppercase t-text">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
            {nextRound
              ? `TEST CUP 10 · KOLO ${nextRound.roundNumber}/10 · STD`
              : 'TEST CUP 10 · DOKONČENO'}
          </span>
          <span className="font-mono-num text-[10.5px] font-semibold text-[#0a9cff]">
            {cup.points} b. ({cup.regWins}-{cup.otWins}-{cup.otLosses}-{cup.regLosses})
          </span>
        </div>

        <div className="space-y-2.5 pt-0.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <ClubCrest
                crest={profile.crest}
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                size={34}
              />
              <div className="min-w-0">
                <p className="font-heading text-[15.5px] font-bold t-text truncate leading-tight">
                  {homeCode}{' '}
                  <span className="text-[11px] font-normal t-text-muted">· {profile.clubName}</span>
                </p>
                <p className="text-[11px] t-text-muted font-mono-num leading-tight mt-0.5">
                  {tierMeta.label} · CHEM +{power.totalChemistryPoints}
                </p>
              </div>
            </div>
            <span className="font-mono-num text-[26px] font-extrabold t-text leading-none">
              {power.avgOvr}
            </span>
          </div>

          {nextRound && nextOpponent ? (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClubCrest
                  crest={nextOpponent.crest}
                  primaryColor={nextOpponent.primaryColor}
                  secondaryColor={nextOpponent.secondaryColor}
                  size={34}
                />
                <div className="min-w-0">
                  <p className="font-heading text-[15.5px] font-bold t-text-sec truncate leading-tight">
                    {nextOpponent.code}{' '}
                    <span className="text-[11px] font-normal t-text-muted">
                      · {nextOpponent.fullName}
                    </span>
                  </p>
                  <p className="text-[11px] t-text-muted font-mono-num leading-tight mt-0.5">
                    {nextRound.label} · 60V / 50VPP / 40R / 20P
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-[26px] font-extrabold t-text-muted leading-none">
                {nextRound.targetOvr}
              </span>
            </div>
          ) : (
            <div className="t-panel-inset px-3 py-2.5 text-center">
              <p className="font-heading text-xs font-bold text-emerald-400">
                Odehrál jsi všech 10 zápasů TEST CUP 10!
              </p>
              <p className="text-[10.5px] t-text-muted mt-0.5 font-mono-num">
                Skóre {cup.goalsFor}:{cup.goalsAgainst} · Celkem {cup.points} bodů
              </p>
            </div>
          )}
        </div>

        {/* Starter Bonus Claim Banner */}
        {!cup.starterBonusClaimed && (
          <button
            type="button"
            onClick={handleClaimStarterBonus}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500/18 border border-amber-400/45 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-amber-500/25 transition"
          >
            {isRegistered ? <Coins className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
            {isRegistered
              ? `Vyzvednout startovní bonus +${TEST_CUP_10_CONFIG.starterBonusCoins} mincí`
              : `Přihlásit se a získat +${TEST_CUP_10_CONFIG.starterBonusCoins} mincí`}
          </button>
        )}

        {/* Prominent Hero CTA: Next Event Round */}
        {nextRound && nextOpponent ? (
          <button
            type="button"
            onClick={() => launchEventRound(nextRound)}
            className="event-next-round-cta w-full rounded-2xl p-3 text-left flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
              {isRegistered ? (
                <Swords className="w-5 h-5 text-white" />
              ) : (
                <Lock className="w-5 h-5 text-white" />
              )}
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-sky-100/95 font-mono-num leading-none">
                NEJBLIŽŠÍ KOLO EVENTU · K{nextRound.roundNumber}/10
              </p>
              <p className="font-heading text-[15px] font-extrabold text-white leading-tight mt-0.5 truncate">
                {isRegistered
                  ? `Odehrát ${nextRound.roundNumber}. kolo · vs. ${nextOpponent.code}`
                  : `Přihlásit se a hrát ${nextRound.roundNumber}. kolo`}
              </p>
              <p className="text-[11px] text-sky-50/90 leading-tight mt-0.5 truncate">
                {isRegistered
                  ? `Soupeř ${nextRound.targetOvr} OVR · Až +${TEST_CUP_10_CONFIG.rewards.regWin} mincí${
                      !cup.starterBonusClaimed ? ` (+${TEST_CUP_10_CONFIG.starterBonusCoins} bonus)` : ''
                    }`
                  : 'Pro odehrání kola a odměny se přihlas'}
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-white text-[#0369a1] flex items-center justify-center shrink-0 shadow">
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setMatchCenterTab('LEADERBOARD')}
            className="event-next-round-cta w-full rounded-2xl p-3 text-left flex items-center justify-between gap-3 cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-white/15 border border-white/30 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-white" />
            </span>
            <div className="flex-1 min-w-0">
              <p className="text-[9.5px] font-extrabold uppercase tracking-wider text-sky-100/95 font-mono-num leading-none">
                EVENT DOKONČEN · 10/10
              </p>
              <p className="font-heading text-[15px] font-extrabold text-white leading-tight mt-0.5">
                Zobrazit konečný žebříček
              </p>
            </div>
            <span className="w-9 h-9 rounded-full bg-white text-[#0369a1] flex items-center justify-center shrink-0 shadow">
              <ChevronRight className="w-5 h-5" />
            </span>
          </button>
        )}

        {/* 2 Secondary Event Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setMatchCenterTab('UPCOMING')}
            className="nhl-outline-btn py-2 px-2 text-[11px] inline-flex items-center justify-center gap-1.5"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Rozpis kol ({Math.max(0, 10 - cup.gamesPlayed)} zbývá)</span>
          </button>
          <button
            type="button"
            onClick={() => setMatchCenterTab('LEADERBOARD')}
            className="nhl-outline-btn py-2 px-2 text-[11px] inline-flex items-center justify-center gap-1.5"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Globální žebříček</span>
          </button>
        </div>

        {/* Key Player Highlight Sub-card */}
        {starCard && (
          <div className="pt-0.5">
            <p className="text-[11.5px] font-bold t-text mb-1.5">Klíčová karta kádru</p>
            <button
              onClick={() => {
                setInspectIndex(0);
              }}
              className="w-full t-panel-inset px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:border-[#343942] transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center font-heading text-xs font-extrabold text-white border border-white/20"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, ${profile.primaryColor}, ${profile.secondaryColor})`,
                  }}
                >
                  {starCard.template.firstName[0]}
                  {starCard.template.lastName[0]}
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] leading-tight truncate t-text">
                    <span className="font-bold">{starCard.template.fullName}</span>{' '}
                    <span className="t-text-muted font-mono-num text-[11.5px]">
                      ({starCard.ovr})
                    </span>
                  </p>
                  <p className="text-[11px] t-text-muted truncate mt-0.5">
                    #{starCard.template.number} · {starCard.template.slot} ·{' '}
                    {starCard.template.ability?.name ?? `${starCard.template.nation}`}
                  </p>
                </div>
              </div>
              <span className="w-7 h-7 rounded-full t-panel flex items-center justify-center shrink-0">
                <ChevronRight className="w-4 h-4 t-text-sec" />
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Team Form & Exhibition Test Card */}
      <div className="t-panel overflow-hidden">
        <div
          className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[var(--border-color)]"
          style={{
            background:
              'linear-gradient(125deg, #0b1629 0%, #10151d 55%, #1d170b 100%)',
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <ClubCrest
              crest={profile.crest}
              primaryColor={profile.primaryColor}
              secondaryColor={profile.secondaryColor}
              size={34}
            />
            <div className="min-w-0">
              <p className="text-[9.5px] font-bold uppercase tracking-widest text-[#9aa3b2]">
                Týmová forma · Trénink
              </p>
              <p className="font-heading text-[14.5px] font-extrabold uppercase tracking-tight t-text truncate leading-tight">
                {profile.clubName}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-mono-num text-[14px] font-extrabold t-text leading-none">
              {profile.wins}–{profile.losses}
            </p>
            <p className="font-mono-num text-[9.5px] text-[#0a9cff] mt-1">
              {profile.collection.length}/{PLAYERS.length} karet
            </p>
          </div>
        </div>

        <div className="p-3.5 space-y-2.5">
          <div className="flex items-center justify-around py-1">
            <RadialGauge
              pct={power.avgOvr}
              color={profile.primaryColor || '#f59e0b'}
              label="SÍLA"
              mainValue={String(power.avgOvr)}
              subValue="/ 99 OVR"
            />
            <RadialGauge
              pct={capUsedPct}
              color="#0a9cff"
              label="STROP"
              mainValue={`$${capFree.toFixed(1)}M`}
              subValue="volné"
            />
          </div>

          <button
            onClick={launchExhibitionMatch}
            className="w-full nhl-cta-pill py-3 text-[13px] inline-flex items-center justify-center gap-1.5"
          >
            {isRegistered ? (
              'Hrát exhibiční test'
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                Přihlásit se pro exhibiční test
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMatchCenterTab('EXHIBITION')}
            className="w-full py-1.5 text-[11px] font-semibold t-text-muted hover:t-text inline-flex items-center justify-center gap-1.5 transition"
          >
            <FlaskConical className="w-3.5 h-3.5 text-[#0a9cff]" />
            Historie exhibičních zápasů ({exhibitionCount}/20)
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* White-Underlined Tabbed Roster / Series / Season Card */}
      <div className="t-panel overflow-hidden">
        <div className="grid grid-cols-3 border-b border-[var(--border-color)] text-[12px]">
          {(
            [
              ['CARDS', 'Nejlepší karty'],
              ['SERIES', '5 sérií'],
              ['SEASON', 'Sezóna PIL'],
            ] as Array<[HomeShowcaseTab, string]>
          ).map(([id, label]) => {
            const active = showcaseTab === id;
            return (
              <button
                key={id}
                onClick={() => {
                  setShowcaseTab(id);
                }}
                className={`py-3 text-center transition ${
                  active
                    ? 't-text font-bold border-b-2 border-white'
                    : 't-text-muted font-medium hover:t-text-sec'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div className="p-3.5">
          {showcaseTab === 'CARDS' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                {topCards.slice(0, 4).map((item, idx) => (
                  <HockeyCard
                    key={item.instance.instanceId}
                    template={item.template}
                    instance={item.instance}
                    size="grid"
                    onClick={() => setInspectIndex(idx)}
                  />
                ))}
              </div>
              <button
                onClick={() => {
                  onNavigate('CARDS');
                }}
                className="w-full nhl-outline-btn py-2.5 text-[12.5px]"
              >
                Zobrazit celou sbírku ({profile.collection.length})
              </button>
            </div>
          )}

          {showcaseTab === 'SERIES' && (
            <div className="space-y-3">
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {CARD_SERIES_LIST.map((series, idx) => {
                  const samplePlayer =
                    idx === 3
                      ? PLAYERS.find((p) => p.position === 'G' && p.baseOvr >= 84) ?? PLAYERS[0]
                      : PLAYERS.find((p) => p.position === 'F' && p.baseOvr >= 84 - idx) ??
                        PLAYERS[0];
                  return (
                    <div key={series.id} className="w-[144px] shrink-0 flex flex-col gap-1">
                      <HockeyCard
                        template={samplePlayer}
                        seriesOverride={series.id}
                        overrideOvr={series.sampleOvr}
                        instance={{
                          level: series.id === 'master-immortal' ? 15 : 1,
                          isPro: series.id === 'master-immortal',
                        }}
                        size="grid"
                        onClick={() => openStudio()}
                      />
                      <div className="flex items-center justify-between px-0.5 text-[10px]">
                        <span className="font-semibold t-text truncate">{series.shortName}</span>
                        <span className="font-mono-num t-text-muted">{series.sampleOvr}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <button
                onClick={() => {
                  openStudio();
                }}
                className="w-full nhl-outline-btn py-2.5 text-[12.5px]"
              >
                Otevřít 3D katalog sérií
              </button>
            </div>
          )}

          {showcaseTab === 'SEASON' && (
            <div className="space-y-3">
              <div className="t-panel-inset p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0a9cff]/15 border border-[#0a9cff]/35 text-[#0a9cff] flex items-center justify-center shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-heading text-[14px] font-bold t-text leading-tight">
                    Prime Ice League
                  </p>
                  <p className="text-[11px] t-text-muted mt-0.5">
                    32 originálních klubů · 4 divize · {PLAYERS.length} karet
                  </p>
                </div>
                <button
                  onClick={() => {
                    setPhaseNotice('SEASON');
                  }}
                  className="w-7 h-7 rounded-full bg-[#0a9cff] text-white flex items-center justify-center shrink-0"
                  aria-label="Info o sezóně"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    onNavigate('CLUB');
                  }}
                  className="nhl-outline-btn py-2.5 text-[12px]"
                >
                  Tabulka 32 klubů
                </button>
                <button
                  onClick={() => {
                    setPhaseNotice('SEASON');
                  }}
                  className="nhl-outline-btn py-2.5 text-[12px]"
                >
                  Detail Fáze 3
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {inspectedTop && inspectIndex !== null && (
        <CardDetailModal
          template={inspectedTop.template}
          instance={inspectedTop.instance}
          items={topInspectItems}
          currentIndex={inspectIndex}
          onSelectIndex={setInspectIndex}
          onClose={() => setInspectIndex(null)}
        />
      )}

      {matchCenterTab !== null && (
        <MatchCenterModal
          profile={profile}
          teamOvr={power.avgOvr}
          initialTab={matchCenterTab}
          isRegistered={isRegistered}
          onClaimStarterBonus={handleClaimStarterBonus}
          onStartEventRound={launchEventRound}
          onStartExhibition={launchExhibitionMatch}
          onInspectMatch={(entry) => setInspectedMatch(entry)}
          onClose={() => setMatchCenterTab(null)}
        />
      )}

      {inspectedMatch && (
        <MatchDetailModal
          entry={inspectedMatch}
          profile={profile}
          onClose={() => setInspectedMatch(null)}
        />
      )}

      {(showExhibition || activeEventRound) && (
        <ExhibitionMatchModal
          profile={profile}
          isAdmin={isAdmin}
          eventRound={activeEventRound}
          onRecordResult={onRecordMatchResult}
          onClose={() => {
            setShowExhibition(false);
            setActiveEventRound(null);
          }}
        />
      )}

      {phaseNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-subtle-pop"
          onClick={() => setPhaseNotice(null)}
        >
          <div
            className="t-modal w-full max-w-[340px] p-5 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto w-10 h-10 rounded-xl t-accent-pill flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="mt-3 font-heading text-lg font-bold t-text">
              Sezóna Prime Ice League (Fáze 3)
            </h3>
            <p className="mt-1.5 text-xs t-text-muted leading-relaxed">
              Kompletní ligový kalendář 32 klubů, tabulky 4 divizí a vyřazovací Play-off navážeme na
              nový zápasový engine v dalším kroku.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                onClick={() => {
                  setPhaseNotice(null);
                  onNavigate('SHOP');
                }}
                className="flex-1 nhl-cta-pill py-2.5 text-xs"
              >
                Otevřít balíček
              </button>
              <button
                onClick={() => setPhaseNotice(null)}
                className="nhl-outline-btn px-4 py-2.5 text-xs"
              >
                Zavřít
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
