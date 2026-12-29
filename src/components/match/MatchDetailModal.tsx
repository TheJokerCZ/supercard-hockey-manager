import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Star,
  Trophy,
  X,
} from 'lucide-react';
import {
  MatchHistoryEntry,
  SavedMatchEvent,
  UserClubProfile,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import { getPlayerById } from '../../data/players';
import { ClubCrest } from '../club/ClubCrest';
import { PlayerCutoutAvatar } from '../player/PlayerCutoutAvatar';

interface MatchDetailModalProps {
  entry: MatchHistoryEntry;
  profile: UserClubProfile;
  onClose: () => void;
}

type DetailTab = 'EVENTS' | 'STATS' | 'STARS';
type EventFilter = 'IMPORTANT' | 'GOAL' | 'PENALTY';
type PeriodFilter = 'TOTAL' | 0 | 1 | 2 | 3;

function formatToi(sec: number): string {
  const mm = Math.floor(sec / 60);
  const ss = String(Math.round(sec % 60)).padStart(2, '0');
  return `${mm}:${ss}`;
}

function formatDateCs(ts: number): string {
  try {
    return new Date(ts).toLocaleString('cs-CZ', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getStatusLabel(entry: MatchHistoryEntry): string {
  if (entry.wentToShootout) return 'FINÁLE · SN';
  if (entry.wentToOvertime) return 'FINÁLE · PP';
  return 'FINÁLE';
}

function getOutcomeBadge(entry: MatchHistoryEntry): { label: string; cls: string } {
  if (entry.outcomeType === 'REG_WIN') {
    return { label: 'V', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
  }
  if (entry.outcomeType === 'OT_WIN') {
    return { label: entry.wentToShootout ? 'V SN' : 'V PP', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' };
  }
  if (entry.outcomeType === 'OT_LOSS') {
    return { label: entry.wentToShootout ? 'P SN' : 'P PP', cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' };
  }
  if (entry.outcomeType === 'REG_LOSS') {
    return { label: 'P', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
  }
  if (entry.won) {
    return { label: 'V', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' };
  }
  return { label: 'P', cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40' };
}

function getEventCardStyle(ev: SavedMatchEvent): string {
  if (ev.kind === 'GOAL' || ev.kind === 'SHOOTOUT') {
    return ev.teamSide === 'HOME'
      ? 'border-emerald-400/50 bg-emerald-500/12'
      : 'border-rose-400/50 bg-rose-500/12';
  }
  if (ev.kind === 'PENALTY') return 'border-amber-400/45 bg-amber-500/10';
  if (ev.kind === 'POST_HIT') return 'border-yellow-400/40 bg-yellow-500/10';
  if (ev.kind === 'INJURY' || ev.kind === 'GOALIE_CHANGE' || ev.kind === 'TIMEOUT' || ev.kind === 'GOALIE_PULL') {
    return 'border-sky-400/40 bg-sky-500/10';
  }
  if (ev.kind === 'PERIOD_END') return 'border-[var(--border-strong)] bg-[var(--surface-3)]';
  return 'border-[var(--border-color)] bg-[var(--surface-2)]';
}

export const MatchDetailModal: React.FC<MatchDetailModalProps> = ({
  entry,
  profile,
  onClose,
}) => {
  const [tab, setTab] = useState<DetailTab>('EVENTS');
  const [eventFilter, setEventFilter] = useState<EventFilter>('IMPORTANT');
  const [statsPeriod, setStatsPeriod] = useState<PeriodFilter>('TOTAL');
  const [showPlayers, setShowPlayers] = useState(true);
  const [playerSide, setPlayerSide] = useState<'HOME' | 'AWAY'>('HOME');

  const opponentClub = useMemo(() => getClubById(entry.opponentClubId), [entry.opponentClubId]);
  const homeName = profile.clubName || profile.shortCode || 'PIL';
  const awayName = opponentClub?.name || entry.opponentName || entry.opponentCode || 'OPP';
  const outcome = getOutcomeBadge(entry);
  const isEvent = entry.category === 'EVENT' || entry.eventId === 'test-cup-10';

  const filteredEvents = useMemo(() => {
    const list = entry.keyEvents ?? [];
    if (eventFilter === 'GOAL') {
      return list.filter((e) => e.kind === 'GOAL' || e.kind === 'SHOOTOUT');
    }
    if (eventFilter === 'PENALTY') {
      return list.filter((e) => e.kind === 'PENALTY');
    }
    return list;
  }, [entry.keyEvents, eventFilter]);

  const statRows = useMemo(() => {
    const h = entry.homeBoxScore;
    const a = entry.awayBoxScore;
    if (!h || !a) {
      return [
        { label: 'Góly', h: entry.homeGoals, a: entry.awayGoals, hv: entry.homeGoals, av: entry.awayGoals },
        { label: 'Střely na bránu (SOG)', h: entry.homeShots, a: entry.awayShots, hv: entry.homeShots, av: entry.awayShots },
      ];
    }

    if (statsPeriod !== 'TOTAL') {
      return [
        {
          label: 'Branky',
          h: h.periodGoals[statsPeriod],
          a: a.periodGoals[statsPeriod],
          hv: h.periodGoals[statsPeriod],
          av: a.periodGoals[statsPeriod],
        },
        {
          label: 'Střely na bránu',
          h: h.periodShots[statsPeriod],
          a: a.periodShots[statsPeriod],
          hv: h.periodShots[statsPeriod],
          av: a.periodShots[statsPeriod],
        },
        {
          label: 'Vyhraná buly',
          h: h.periodFaceoffsWon[statsPeriod],
          a: a.periodFaceoffsWon[statsPeriod],
          hv: h.periodFaceoffsWon[statsPeriod],
          av: a.periodFaceoffsWon[statsPeriod],
        },
        {
          label: 'Hity',
          h: h.periodHits[statsPeriod],
          a: a.periodHits[statsPeriod],
          hv: h.periodHits[statsPeriod],
          av: a.periodHits[statsPeriod],
        },
        {
          label: 'Bloky',
          h: h.periodBlocks[statsPeriod],
          a: a.periodBlocks[statsPeriod],
          hv: h.periodBlocks[statsPeriod],
          av: a.periodBlocks[statsPeriod],
        },
        {
          label: 'Trestné minuty',
          h: h.periodPIM[statsPeriod],
          a: a.periodPIM[statsPeriod],
          hv: h.periodPIM[statsPeriod],
          av: a.periodPIM[statsPeriod],
        },
      ];
    }

    const hFoPct = Math.round((h.faceoffsWon / Math.max(1, h.faceoffsTotal)) * 100);
    const aFoPct = Math.round((a.faceoffsWon / Math.max(1, a.faceoffsTotal)) * 100);
    return [
      { label: 'Střely na bránu (SOG)', h: h.shots, a: a.shots, hv: h.shots, av: a.shots },
      {
        label: 'Střely mimo / Tyčky',
        h: `${h.shotsWide} (${h.postsHit})`,
        a: `${a.shotsWide} (${a.postsHit})`,
        hv: h.shotsWide,
        av: a.shotsWide,
      },
      {
        label: 'Vhazování (Buly %)',
        h: `${h.faceoffsWon} (${hFoPct}%)`,
        a: `${a.faceoffsWon} (${aFoPct}%)`,
        hv: h.faceoffsWon,
        av: a.faceoffsWon,
      },
      { label: 'Hity', h: h.hits, a: a.hits, hv: h.hits, av: a.hits },
      { label: 'Zblokované střely', h: h.blockedShots, a: a.blockedShots, hv: h.blockedShots, av: a.blockedShots },
      {
        label: 'Přesilovky',
        h: `${h.powerPlayGoals}/${h.powerPlays}`,
        a: `${a.powerPlayGoals}/${a.powerPlays}`,
        hv: h.powerPlayGoals,
        av: a.powerPlayGoals,
      },
      {
        label: 'Góly v oslabení / EN',
        h: `${h.shortHandedGoals} / ${h.emptyNetGoals}`,
        a: `${a.shortHandedGoals} / ${a.emptyNetGoals}`,
        hv: h.shortHandedGoals + h.emptyNetGoals,
        av: a.shortHandedGoals + a.emptyNetGoals,
      },
      { label: 'Trestné minuty (TM)', h: h.penaltyMinutes, a: a.penaltyMinutes, hv: h.penaltyMinutes, av: a.penaltyMinutes },
    ];
  }, [entry, statsPeriod]);

  const skaterRows = useMemo(() => {
    return (entry.playerBoxScore ?? [])
      .filter((p) => p.teamSide === playerSide && p.position !== 'G')
      .sort((a, b) => b.goals + b.assists - (a.goals + a.assists) || b.shots - a.shots);
  }, [entry.playerBoxScore, playerSide]);

  const goalieRows = useMemo(() => {
    return (entry.playerBoxScore ?? []).filter(
      (p) => p.teamSide === playerSide && p.position === 'G'
    );
  }, [entry.playerBoxScore, playerSide]);

  const showOtCol =
    entry.wentToOvertime ||
    entry.wentToShootout ||
    (entry.periodGoalsHome[3] ?? 0) > 0 ||
    (entry.periodGoalsAway[3] ?? 0) > 0;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2.5 sm:p-3 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[428px] max-h-[92dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="px-3.5 py-2.5 border-b border-[var(--border-color)] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span className="rounded-md bg-[#1a1d22] border border-[#2b2f37] px-2 py-0.5 font-mono-num text-[9.5px] font-bold tracking-wider t-text">
              {getStatusLabel(entry)}
            </span>
            <span
              className={`rounded-md border px-1.5 py-0.5 text-[9.5px] font-bold tracking-wide ${
                isEvent
                  ? 'bg-[#0a9cff]/15 border-[#0a9cff]/40 text-[#0a9cff]'
                  : 'bg-white/5 border-white/15 t-text-muted'
              }`}
            >
              {isEvent
                ? `TEST CUP 10${entry.roundNumber ? ` · K${entry.roundNumber}` : ''}`
                : 'EXHIBICE'}
            </span>
            <span className="text-[10px] t-text-muted font-mono-num">
              {formatDateCs(entry.playedAt)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít detail zápasu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hero Scoreboard */}
        <div className="px-3.5 py-3 border-b border-[var(--border-color)] space-y-2.5 shrink-0 bg-[#07080a]/60">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
            {/* Home */}
            <div className="flex items-center gap-2.5 min-w-0">
              <ClubCrest
                crest={profile.crest}
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                size={40}
              />
              <div className="min-w-0">
                <p className="font-heading text-[14px] font-extrabold t-text leading-tight truncate">
                  {homeName}
                </p>
                <p className="font-mono-num text-[10.5px] t-text-muted mt-1">
                  SOG: {entry.homeShots}
                </p>
              </div>
            </div>

            {/* Score */}
            <div className="text-center px-1.5">
              <div className="flex items-center justify-center gap-1.5 font-mono-num text-[28px] font-extrabold leading-none">
                <span className={entry.homeGoals >= entry.awayGoals ? 't-text' : 't-text-muted'}>
                  {entry.homeGoals}
                </span>
                <span className="text-[18px] t-text-muted">:</span>
                <span className={entry.awayGoals >= entry.homeGoals ? 't-text' : 't-text-muted'}>
                  {entry.awayGoals}
                </span>
              </div>
              <span
                className={`mt-1 inline-block rounded border px-1.5 py-[1px] font-mono-num text-[9px] font-bold ${outcome.cls}`}
              >
                {outcome.label}
              </span>
            </div>

            {/* Away */}
            <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
              <div className="min-w-0">
                <p className="font-heading text-[14px] font-extrabold t-text leading-tight truncate">
                  {awayName}
                </p>
                <p className="font-mono-num text-[10.5px] t-text-muted mt-1">
                  SOG: {entry.awayShots}
                </p>
              </div>
              <ClubCrest
                crest={opponentClub?.crest ?? 'blades'}
                primaryColor={opponentClub?.primaryColor ?? '#3b82f6'}
                secondaryColor={opponentClub?.secondaryColor ?? '#0f172a'}
                size={40}
              />
            </div>
          </div>

          {/* Period-by-Period Mini Table */}
          <div className="t-panel-inset overflow-hidden">
            <table className="w-full font-mono-num text-[10.5px] border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[9px] t-text-muted">
                  <th className="text-left pl-2.5 py-1">Tým</th>
                  <th className="text-center px-1.5 py-1">1.</th>
                  <th className="text-center px-1.5 py-1">2.</th>
                  <th className="text-center px-1.5 py-1">3.</th>
                  {showOtCol && (
                    <th className="text-center px-1.5 py-1">
                      {entry.wentToShootout ? 'SN' : 'PP'}
                    </th>
                  )}
                  <th className="text-right pr-2.5 py-1 t-text">CELK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                <tr>
                  <td className="pl-2.5 py-1 font-sans font-bold t-text truncate max-w-[120px]">{homeName}</td>
                  <td className="text-center px-1.5 t-text-sec">{entry.periodGoalsHome[0]}</td>
                  <td className="text-center px-1.5 t-text-sec">{entry.periodGoalsHome[1]}</td>
                  <td className="text-center px-1.5 t-text-sec">{entry.periodGoalsHome[2]}</td>
                  {showOtCol && (
                    <td className="text-center px-1.5 t-text-sec">{entry.periodGoalsHome[3]}</td>
                  )}
                  <td className="text-right pr-2.5 font-extrabold t-text">{entry.homeGoals}</td>
                </tr>
                <tr>
                  <td className="pl-2.5 py-1 font-sans font-bold t-text-sec truncate max-w-[120px]">{awayName}</td>
                  <td className="text-center px-1.5 t-text-muted">{entry.periodGoalsAway[0]}</td>
                  <td className="text-center px-1.5 t-text-muted">{entry.periodGoalsAway[1]}</td>
                  <td className="text-center px-1.5 t-text-muted">{entry.periodGoalsAway[2]}</td>
                  {showOtCol && (
                    <td className="text-center px-1.5 t-text-muted">{entry.periodGoalsAway[3]}</td>
                  )}
                  <td className="text-right pr-2.5 font-extrabold t-text-sec">{entry.awayGoals}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Rewards Strip */}
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-num">
            {entry.coinReward > 0 ? (
              <span className="inline-flex items-center gap-1 text-amber-300 font-bold">
                <Coins className="w-3.5 h-3.5" />+{entry.coinReward} mincí
              </span>
            ) : (
              <span className="t-text-muted font-semibold">Exhibice · bez odměny mincí</span>
            )}
            {isEvent && typeof entry.pointsEarned === 'number' && (
              <span className="inline-flex items-center gap-1 text-[#0a9cff] font-bold">
                <Trophy className="w-3.5 h-3.5" />+{entry.pointsEarned} b. do žebříčku
              </span>
            )}
            <span className="t-text-muted">
              {entry.lengthMode === 'FULL'
                ? 'Plná délka'
                : entry.lengthMode === 'QUICK'
                ? 'Rychlý'
                : 'Standard'}
            </span>
          </div>
        </div>

        {/* 3 Navigation Tabs */}
        <div className="px-3.5 pt-2.5 shrink-0">
          <div className="grid grid-cols-3 p-0.5 t-segmented">
            {(
              [
                ['EVENTS', 'Události'],
                ['STATS', 'Statistiky'],
                ['STARS', '3 hvězdy'],
              ] as Array<[DetailTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-1.5 text-[11px] font-semibold rounded-[7px] transition ${
                  tab === id ? 't-btn-primary' : 't-text-muted'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 min-h-0">
          {tab === 'EVENTS' && (
            <>
              <div className="flex items-center gap-1.5">
                {(
                  [
                    ['IMPORTANT', 'Důležité'],
                    ['GOAL', 'Góly'],
                    ['PENALTY', 'Tresty'],
                  ] as Array<[EventFilter, string]>
                ).map(([f, lbl]) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setEventFilter(f)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold transition ${
                      eventFilter === f ? 't-chip-active' : 't-chip'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {filteredEvents.length === 0 ? (
                <div className="t-panel-inset p-6 text-center">
                  <p className="text-xs font-semibold t-text-sec">
                    {(entry.keyEvents?.length ?? 0) === 0
                      ? 'U staršího zápasu nejsou uložené podrobné události.'
                      : 'Žádné události pro zvolený filtr.'}
                  </p>
                  <p className="text-[10.5px] t-text-muted mt-1">
                    Nově odehrané zápasy ukládají všechny góly, asistence, tresty i klíčové momenty.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded-xl border p-2.5 ${getEventCardStyle(ev)}`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[9.5px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono-num font-extrabold px-1.5 py-0.5 rounded bg-black/35 text-white">
                            {ev.cumTimeStr ?? ev.timeStr}
                          </span>
                          <span className="font-bold t-text">
                            {ev.teamSide === 'HOME' ? homeName : awayName}
                          </span>
                          {ev.strengthBadge && (
                            <span className="rounded bg-slate-800 text-amber-300 px-1.5 py-[1px] font-mono-num text-[8.5px] font-bold">
                              {ev.strengthBadge}
                            </span>
                          )}
                          {ev.isComboMoment && (
                            <span className="rounded bg-fuchsia-500/20 text-fuchsia-200 px-1 py-[1px] font-mono-num text-[8.5px] font-bold">
                              2K
                            </span>
                          )}
                        </div>
                        <span className="font-mono-num font-bold t-text-sec shrink-0">
                          {homeName} {ev.homeScore}:{ev.awayScore} {awayName}
                        </span>
                      </div>
                      <p className="font-heading text-xs font-bold t-text mt-1 leading-snug">
                        {ev.headline}
                      </p>
                      <p className="text-[10.5px] t-text-muted mt-0.5 leading-snug">
                        {ev.detail}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {tab === 'STATS' && (
            <div className="space-y-2.5">
              {entry.homeBoxScore && entry.awayBoxScore && (
                <div className="flex items-center gap-1">
                  {(
                    [
                      ['TOTAL', 'Celkem'],
                      [0, '1. tř.'],
                      [1, '2. tř.'],
                      [2, '3. tř.'],
                      [3, 'PP'],
                    ] as Array<[PeriodFilter, string]>
                  ).map(([p, lbl]) => (
                    <button
                      key={String(p)}
                      type="button"
                      onClick={() => setStatsPeriod(p)}
                      className={`flex-1 py-1 rounded-md text-[9.5px] font-bold ${
                        statsPeriod === p ? 't-chip-active' : 't-chip'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                {statRows.map((row) => {
                  const sum = row.hv + row.av || 1;
                  const pct = row.hv === 0 && row.av === 0 ? 50 : Math.round((row.hv / sum) * 100);
                  return (
                    <div key={row.label} className="t-panel-inset p-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono-num font-bold t-text">{row.h}</span>
                        <span className="text-[10px] t-text-muted">{row.label}</span>
                        <span className="font-mono-num font-bold t-text-sec">{row.a}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${pct}%`, backgroundColor: '#0a9cff' }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {(entry.playerBoxScore?.length ?? 0) > 0 && (
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPlayers((v) => !v)}
                    className="w-full nhl-outline-btn py-2 text-[11px] inline-flex items-center justify-center gap-1"
                  >
                    {showPlayers ? 'Skrýt statistiky hráčů' : 'Zobrazit statistiky hráčů'}
                    {showPlayers ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {showPlayers && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 p-0.5 t-segmented">
                        <button
                          type="button"
                          onClick={() => setPlayerSide('HOME')}
                          className={`py-1 px-2 text-[10.5px] font-bold rounded-[6px] truncate ${
                            playerSide === 'HOME' ? 't-btn-primary' : 't-text-muted'
                          }`}
                        >
                          {homeName}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPlayerSide('AWAY')}
                          className={`py-1 px-2 text-[10.5px] font-bold rounded-[6px] truncate ${
                            playerSide === 'AWAY' ? 't-btn-primary' : 't-text-muted'
                          }`}
                        >
                          {awayName}
                        </button>
                      </div>

                      <div className="t-panel-inset overflow-x-auto">
                        <table className="w-full text-[9.5px] font-mono-num border-collapse">
                          <thead>
                            <tr className="border-b border-[var(--border-color)] text-left t-text-muted">
                              <th className="py-1.5 pl-2.5 pr-1">Hráč</th>
                              <th className="text-center px-1">G</th>
                              <th className="text-center px-1">A</th>
                              <th className="text-center px-1">+/-</th>
                              <th className="text-center px-1">S</th>
                              <th className="text-center px-1">H</th>
                              <th className="text-center px-1">B</th>
                              <th className="text-center px-1">TM</th>
                              <th className="text-right pr-2.5 pl-1">TOI</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/5">
                            {skaterRows.map((p) => (
                              <tr key={`${p.teamSide}-${p.playerId}`}>
                                <td className="py-1.5 pl-2.5 pr-1 font-sans font-semibold t-text truncate max-w-[105px]">
                                  {p.fullName.split(' ').slice(-1)[0]}
                                </td>
                                <td className="text-center px-1 font-bold t-text">{p.goals}</td>
                                <td className="text-center px-1 t-text-sec">{p.assists}</td>
                                <td
                                  className={`text-center px-1 font-bold ${
                                    p.plusMinus > 0
                                      ? 'text-emerald-400'
                                      : p.plusMinus < 0
                                      ? 'text-rose-400'
                                      : 't-text-muted'
                                  }`}
                                >
                                  {p.plusMinus > 0 ? `+${p.plusMinus}` : p.plusMinus}
                                </td>
                                <td className="text-center px-1 t-text-sec">{p.shots}</td>
                                <td className="text-center px-1 t-text-sec">{p.hits}</td>
                                <td className="text-center px-1 t-text-sec">{p.blocks}</td>
                                <td className="text-center px-1 t-text-sec">{p.pim}</td>
                                <td className="text-right pr-2.5 pl-1 t-text-muted">
                                  {formatToi(p.toiSec)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {goalieRows.length > 0 && (
                        <div className="space-y-1.5">
                          {goalieRows.map((g) => {
                            const svPct =
                              g.shotsAgainst > 0
                                ? `${((g.saves / g.shotsAgainst) * 100).toFixed(1)}%`
                                : '—';
                            return (
                              <div
                                key={`${g.teamSide}-${g.playerId}`}
                                className="t-panel-inset px-3 py-2 flex items-center justify-between text-[10.5px] font-mono-num"
                              >
                                <span className="font-sans font-bold t-text truncate">
                                  {g.fullName}{' '}
                                  <span className="font-mono-num text-[9.5px] t-text-muted font-normal">
                                    (G)
                                  </span>
                                </span>
                                <span className="shrink-0">
                                  <strong className="t-accent-text">
                                    {g.saves}/{g.shotsAgainst}
                                  </strong>{' '}
                                  <span className="t-text-muted">· {svPct}</span>
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'STARS' && (
            <div className="space-y-2">
              {entry.threeStars && entry.threeStars.length > 0 ? (
                entry.threeStars.map((star, idx) => {
                  const tpl = getPlayerById(star.playerId);
                  const teamName = star.teamSide === 'HOME' ? homeName : awayName;
                  const initials = star.fullName
                    .split(' ')
                    .map((w) => w[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  return (
                    <div
                      key={`${star.teamSide}-${star.playerId}`}
                      className="t-panel-inset p-3 flex items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          {tpl ? (
                            <PlayerCutoutAvatar template={tpl} size="sm" />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-[#1a1d22] border border-white/15 flex items-center justify-center font-heading text-sm font-extrabold t-text">
                              {initials}
                            </div>
                          )}
                          <span className="absolute -top-1.5 -left-1.5 rounded-full bg-[#0a9cff] text-white font-mono-num text-[9px] font-extrabold px-1.5 py-[1px] border border-black">
                            {idx + 1}★
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="font-heading text-[13px] font-bold t-text truncate">
                            {star.fullName}
                          </p>
                          <p className="text-[10.5px] t-text-muted mt-0.5 truncate">
                            {teamName} · {star.slot}
                          </p>
                        </div>
                      </div>

                      <div className="text-right font-mono-num text-[10.5px] shrink-0">
                        {star.position === 'G' ? (
                          <>
                            <p className="font-bold t-accent-text">
                              {star.saves}/{star.shotsAgainst} zák.
                            </p>
                            <p className="text-[9.5px] t-text-muted">
                              {star.shotsAgainst > 0
                                ? `${((star.saves / star.shotsAgainst) * 100).toFixed(1)}%`
                                : '—'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-bold t-accent-text">
                              {star.goals}G + {star.assists}A
                            </p>
                            <p className="text-[9.5px] t-text-muted">
                              {star.plusMinus > 0 ? `+${star.plusMinus}` : star.plusMinus} · {star.shots} stř · {star.hits} h
                            </p>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : entry.threeStarNames.length > 0 ? (
                entry.threeStarNames.map((name, idx) => (
                  <div
                    key={`${name}-${idx}`}
                    className="t-panel-inset p-3 flex items-center gap-2.5"
                  >
                    <span className="w-8 h-8 rounded-full t-accent-pill flex items-center justify-center font-mono-num text-xs font-extrabold shrink-0">
                      {idx + 1}★
                    </span>
                    <p className="font-heading text-xs font-bold t-text">{name}</p>
                  </div>
                ))
              ) : (
                <div className="t-panel-inset p-6 text-center">
                  <Star className="w-6 h-6 mx-auto t-text-muted mb-2 opacity-60" />
                  <p className="text-xs t-text-muted">Hvězdy zápasu nejsou k dispozici.</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-[var(--border-color)] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full nhl-outline-btn py-2.5 text-xs"
          >
            Zavřít
          </button>
        </div>
      </div>
    </div>
  );
};
