import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
  Trophy,
  User,
  X,
  Zap,
} from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  POSITION_LABEL_CS,
  ROLE_LABEL_CS,
  createEmptyCareerStats,
  getXpRequiredForNextLevel,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import { getCardCollectorMeta, getEffectiveCardStats } from '../../engine/cardMath';
import {
  AchievementTier,
  evaluatePlayerAchievements,
} from '../../engine/playerAchievements';
import { ClubCrest } from '../club/ClubCrest';
import { NationBadge } from '../club/NationBadge';
import { PlayerCutoutAvatar } from './PlayerCutoutAvatar';

interface PlayerProfileModalProps {
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
  onPrev?: () => void;
  onNext?: () => void;
  positionLabel?: string;
  onClose: () => void;
}

type ProfileTab = 'ACHIEVEMENTS' | 'CAREER' | 'OVERVIEW';

const TIER_STYLES: Record<
  AchievementTier,
  { badge: string; border: string; glow: string; label: string; bar: string }
> = {
  BRONZE: {
    badge: 'bg-amber-900/50 text-amber-300 border-amber-600/50',
    border: 'border-amber-600/45',
    glow: 'bg-amber-500/10',
    label: 'Bronz',
    bar: '#CD7F42',
  },
  SILVER: {
    badge: 'bg-slate-600/50 text-slate-100 border-slate-300/50',
    border: 'border-slate-300/45',
    glow: 'bg-slate-300/10',
    label: 'Stříbro',
    bar: '#CBD5E1',
  },
  GOLD: {
    badge: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/55',
    border: 'border-yellow-400/50',
    glow: 'bg-yellow-400/10',
    label: 'Zlato',
    bar: '#FBBF24',
  },
  LEGEND: {
    badge: 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/60',
    border: 'border-fuchsia-400/55',
    glow: 'bg-fuchsia-500/10',
    label: 'Legenda',
    bar: '#E879F9',
  },
};

function formatAvgToi(totalSec: number, gp: number): string {
  if (gp <= 0) return '—';
  const avg = totalSec / gp;
  const m = Math.floor(avg / 60);
  const s = String(Math.round(avg % 60)).padStart(2, '0');
  return `${m}:${s}`;
}

export const PlayerProfileModal: React.FC<PlayerProfileModalProps> = ({
  template,
  instance,
  onPrev,
  onNext,
  positionLabel,
  onClose,
}) => {
  const [tab, setTab] = useState<ProfileTab>('ACHIEVEMENTS');

  useEffect(() => {
    if (!onPrev && !onNext) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && onNext) {
        e.preventDefault();
        onNext();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onPrev, onNext, onClose]);

  const club = getClubById(template.clubId);
  const primary = club?.primaryColor ?? '#1D4ED8';
  const secondary = club?.secondaryColor ?? '#0F172A';
  const activeInstance: Pick<OwnedCardInstance, 'level' | 'isPro'> = instance ?? {
    level: 1,
    isPro: false,
  };
  const eff = getEffectiveCardStats(template, activeInstance);
  const collectorMeta = getCardCollectorMeta(template, eff, activeInstance.isPro);
  const career = instance?.careerStats ?? createEmptyCareerStats();
  const cond = instance?.condition ?? { status: 'HEALTHY' as const, gamesRemaining: 0 };
  const xpNext = instance ? getXpRequiredForNextLevel(instance.level) : 55;
  const xpPct = instance
    ? Math.min(100, Math.round((instance.xp / Math.max(1, xpNext)) * 100))
    : 0;

  const achievements = useMemo(
    () => evaluatePlayerAchievements(template, career, instance),
    [template, career, instance]
  );
  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements]
  );

  const points = career.goals + career.assists;
  const shootPct =
    career.shots > 0 ? `${((career.goals / career.shots) * 100).toFixed(1)} %` : '—';
  const foPct =
    career.faceoffsTaken > 0
      ? `${((career.faceoffsWon / career.faceoffsTaken) * 100).toFixed(1)} %`
      : '—';
  const duelPct =
    career.duelsPlayed > 0
      ? `${Math.round((career.duelsWon / career.duelsPlayed) * 100)} %`
      : '—';
  const gaa =
    career.goalieSec > 0
      ? (career.goalsAgainst / (career.goalieSec / 3600)).toFixed(2)
      : '—';
  const svPct =
    career.shotsAgainst > 0
      ? `${((career.saves / career.shotsAgainst) * 100).toFixed(1)} %`
      : '—';
  const soPct =
    career.shootoutShotsAgainst > 0
      ? `${Math.round((career.shootoutSaves / career.shootoutShotsAgainst) * 100)} %`
      : '—';

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3.5 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[410px] max-h-[92dvh] overflow-y-auto relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Club-colored hero header with cutout portrait */}
        <div
          className="relative px-4 pt-4 pb-3 overflow-hidden"
          style={{
            background: `linear-gradient(155deg, ${primary}66 0%, ${secondary}DD 60%, rgba(9,13,22,0.98) 100%)`,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-lg bg-slate-950/60 hover:bg-slate-900/90 border border-white/15 text-white flex items-center justify-center transition"
            aria-label="Zavřít profil hráče"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-end gap-3.5 pr-7">
            <PlayerCutoutAvatar
              template={template}
              size="hero"
              showClubBg={false}
              className="rounded-xl shrink-0"
            />
            <div className="min-w-0 flex-1 pb-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {club && <ClubCrest crest={club.crest} size={18} />}
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-white/85 truncate">
                  {club?.fullName ?? 'Prime Ice League'}
                </span>
              </div>

              <h2 className="font-heading text-xl font-extrabold leading-tight text-white mt-1 truncate">
                {template.fullName}
              </h2>

              <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                <NationBadge code={template.nation} />
                <span className="rounded bg-slate-950/65 border border-white/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-white">
                  #{template.number}
                </span>
                <span className="rounded bg-slate-950/65 border border-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {template.slot}
                </span>
                <span
                  className="rounded px-1.5 py-0.5 font-mono-num text-[10px] font-extrabold text-slate-950"
                  style={{ backgroundColor: primary === '#111111' ? '#F59E0B' : primary }}
                >
                  OVR {eff.ovr}
                </span>
              </div>

              <p className="text-[10.5px] text-white/75 mt-1.5 leading-snug">
                {POSITION_LABEL_CS[template.position]} · {ROLE_LABEL_CS[template.role]} ·{' '}
                {collectorMeta.age} let
              </p>

              <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                {activeInstance.isPro && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400/25 border border-amber-300/60 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-200">
                    <Sparkles className="w-2.5 h-2.5" /> PRO ★
                  </span>
                )}
                <span className="rounded-full bg-slate-950/60 border border-white/15 px-2 py-0.5 text-[9.5px] font-bold text-slate-100">
                  {unlockedCount}/{achievements.length} úspěchů
                </span>
                {instance && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                      cond.status === 'HEALTHY'
                        ? 'bg-emerald-500/25 text-emerald-200'
                        : cond.status === 'SHAKEN'
                        ? 'bg-amber-500/25 text-amber-200'
                        : 'bg-rose-500/25 text-rose-200'
                    }`}
                  >
                    {cond.status === 'HEALTHY'
                      ? 'Zdravý'
                      : cond.status === 'SHAKEN'
                      ? 'Lehký šrám'
                      : cond.status === 'SUSPENDED'
                      ? `Stopka ${cond.gamesRemaining} z.`
                      : `Zraněn ${cond.gamesRemaining} z.`}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3">
          {(onPrev || onNext) && (
            <div className="flex items-center justify-between gap-2 rounded-xl t-panel-inset px-2 py-1.5">
              <button
                type="button"
                onClick={onPrev}
                disabled={!onPrev}
                className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center disabled:opacity-40"
                aria-label="Předchozí hráč"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-mono-num text-[11px] font-bold t-text">
                {positionLabel ?? 'Přepínání hráčů'}
              </span>
              <button
                type="button"
                onClick={onNext}
                disabled={!onNext}
                className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center disabled:opacity-40"
                aria-label="Další hráč"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Quick career highlight strip */}
          <div className="grid grid-cols-4 gap-1.5 text-center">
            {template.position === 'G' ? (
              <>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Zápasy</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.gamesPlayed}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">V–P</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.wins}–{career.losses}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">SV %</p>
                  <p className="font-mono-num text-sm font-extrabold t-accent-text mt-1">
                    {svPct}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Nuly</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.shutouts}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Zápasy</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.gamesPlayed}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Góly</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.goals}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Asist.</p>
                  <p className="font-mono-num text-sm font-extrabold t-text mt-1">
                    {career.assists}
                  </p>
                </div>
                <div className="t-panel-inset py-2 px-1">
                  <p className="text-[9px] t-text-muted leading-none">Body</p>
                  <p className="font-mono-num text-sm font-extrabold t-accent-text mt-1">
                    {points}
                  </p>
                </div>
              </>
            )}
          </div>

          {/* Tabs */}
          <div className="grid grid-cols-3 p-0.5 t-segmented">
            <button
              type="button"
              onClick={() => setTab('ACHIEVEMENTS')}
              className={`py-1.5 text-[11px] font-bold rounded-[7px] inline-flex items-center justify-center gap-1 transition ${
                tab === 'ACHIEVEMENTS' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              <Trophy className="w-3 h-3" /> Úspěchy
            </button>
            <button
              type="button"
              onClick={() => setTab('CAREER')}
              className={`py-1.5 text-[11px] font-bold rounded-[7px] inline-flex items-center justify-center gap-1 transition ${
                tab === 'CAREER' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              <BarChart3 className="w-3 h-3" /> Kariéra
            </button>
            <button
              type="button"
              onClick={() => setTab('OVERVIEW')}
              className={`py-1.5 text-[11px] font-bold rounded-[7px] inline-flex items-center justify-center gap-1 transition ${
                tab === 'OVERVIEW' ? 't-btn-primary' : 't-text-muted'
              }`}
            >
              <User className="w-3 h-3" /> Přehled
            </button>
          </div>

          {/* Tab 1: Achievements */}
          {tab === 'ACHIEVEMENTS' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5 text-[11px]">
                <span className="font-bold t-text inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 t-accent-text" />
                  Kariérní milníky a trofeje
                </span>
                <span className="font-mono-num t-text-muted">
                  Odemčeno {unlockedCount} / {achievements.length}
                </span>
              </div>

              <div className="space-y-1.5">
                {achievements.map((a) => {
                  const st = TIER_STYLES[a.tier];
                  return (
                    <div
                      key={a.id}
                      className={`rounded-xl border p-2.5 transition ${
                        a.unlocked
                          ? `${st.border} ${st.glow}`
                          : 'border-[var(--border-color)] bg-[var(--surface-2)]/60 opacity-85'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {a.unlocked ? (
                              <Trophy className="w-3.5 h-3.5 shrink-0" style={{ color: st.bar }} />
                            ) : (
                              <Lock className="w-3 h-3 shrink-0 t-text-muted" />
                            )}
                            <span className="text-xs font-bold t-text truncate">
                              {a.title}
                            </span>
                            <span
                              className={`rounded-full border px-1.5 py-[1px] text-[9px] font-bold leading-none ${st.badge}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <p className="text-[10.5px] t-text-muted mt-0.5 leading-snug">
                            {a.description}
                          </p>
                        </div>
                        <span className="font-mono-num text-[11px] font-bold t-text shrink-0">
                          {Math.min(a.current, a.target)}/{a.target}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${a.progressPct}%`,
                            backgroundColor: st.bar,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tab 2: Full Career Stats */}
          {tab === 'CAREER' && (
            <div className="space-y-2.5">
              {!instance && (
                <div className="t-panel-inset px-3 py-2 text-[11px] t-text-muted">
                  Tento hráč zatím není ve tvém klubu. Jakmile kartu získáš, budou se zde
                  ukládat veškeré jeho kariérní statistiky.
                </div>
              )}

              {template.position === 'G' ? (
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  {[
                    ['Zápasy', String(career.gamesPlayed)],
                    ['V – P', `${career.wins}–${career.losses}`],
                    ['Minuty', `${Math.round(career.goalieSec / 60)}`],
                    ['GAA (Ø OG)', gaa],
                    ['SV %', svPct],
                    ['Čistá konta', String(career.shutouts)],
                    ['Zákroky', `${career.saves}/${career.shotsAgainst}`],
                    ['Dorážky', String(career.reboundSaves)],
                    ['Nájezdy %', soPct],
                    ['Duely karet', duelPct],
                    ['Hvězdy ★', String(career.starsCount)],
                  ].map(([label, val]) => (
                    <div key={label} className="t-panel-inset py-2 px-1">
                      <p className="text-[9px] t-text-muted leading-none">{label}</p>
                      <p className="font-mono-num text-xs font-extrabold t-text mt-1">{val}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  {[
                    ['Zápasy', String(career.gamesPlayed)],
                    ['Body (G+A)', `${points} (${career.goals}+${career.assists})`],
                    ['+/-', career.plusMinus > 0 ? `+${career.plusMinus}` : String(career.plusMinus)],
                    ['Střely (S %)', `${career.shots} (${shootPct})`],
                    ['Tyčky / Mimo', `${career.postsHit} / ${career.shotsWide}`],
                    ['PPG/SHG/GWG', `${career.ppGoals}/${career.shGoals}/${career.gwGoals}`],
                    ['Hity (HIT)', String(career.hits)],
                    ['Bloky (BLK)', String(career.blocks)],
                    ['Tresty (TM)', String(career.pim)],
                    ['Buly (W/T)', `${career.faceoffsWon}/${career.faceoffsTaken}`],
                    ['Úsp. buly', foPct],
                    ['Ø TOI', formatAvgToi(career.toiSec, career.gamesPlayed)],
                    ['Duely karet', `${career.duelsWon}/${career.duelsPlayed} (${duelPct})`],
                    ['Hvězdy ★', String(career.starsCount)],
                    ['B/Z', career.gamesPlayed > 0 ? (points / career.gamesPlayed).toFixed(2) : '—'],
                  ].map(([label, val]) => (
                    <div key={label} className="t-panel-inset py-2 px-1">
                      <p className="text-[9px] t-text-muted leading-none">{label}</p>
                      <p className="font-mono-num text-[11px] font-extrabold t-text mt-1">{val}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Overview / Bio / Ratings */}
          {tab === 'OVERVIEW' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5 text-xs">
                <div className="t-panel-inset p-2.5">
                  <p className="text-[9.5px] t-text-muted">Držení hole</p>
                  <p className="font-bold t-text mt-0.5">
                    {template.hand === 'R' ? 'Pravá (R)' : 'Levá (L)'}
                  </p>
                </div>
                <div className="t-panel-inset p-2.5">
                  <p className="text-[9.5px] t-text-muted">Platový strop</p>
                  <p className="font-mono-num font-bold t-text mt-0.5">
                    ${template.salaryCapHit.toFixed(1)} M
                  </p>
                </div>
                <div className="t-panel-inset p-2.5">
                  <p className="text-[9.5px] t-text-muted">Výchozí formace</p>
                  <p className="font-mono-num font-bold t-text mt-0.5">
                    {template.position === 'G' ? 'Brankoviště' : `${template.defaultLine}. lajna`}
                  </p>
                </div>
                <div className="t-panel-inset p-2.5">
                  <p className="text-[9.5px] t-text-muted">ID hráče</p>
                  <p className="font-mono-num text-[11px] font-bold t-text mt-0.5">
                    {template.id}
                  </p>
                </div>
              </div>

              <div className="t-panel-inset overflow-hidden">
                <div className="grid grid-cols-6 divide-x divide-[var(--border-color)] text-center">
                  {collectorMeta.sixStats.map((s) => (
                    <div key={s.code} className="py-2 px-0.5">
                      <span className="block text-[9px] t-text-muted font-semibold leading-none">
                        {s.code}
                      </span>
                      <span
                        className={`block font-mono-num text-sm mt-0.5 leading-none ${
                          s.isBest ? 'font-extrabold t-accent-text' : 'font-semibold t-text'
                        }`}
                      >
                        {s.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {template.ability && (
                <div className="flex items-center gap-2 rounded-xl t-badge-warn px-3 py-2">
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-none">
                      {template.ability.name} (+{template.ability.boost})
                    </p>
                    <p className="text-[10.5px] opacity-90 leading-snug mt-0.5">
                      {template.ability.description}
                    </p>
                  </div>
                </div>
              )}

              {instance && (
                <div className="t-panel-inset p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold t-text">
                      <Activity className="w-3.5 h-3.5 t-accent-text" />
                      Progres karty
                    </span>
                    <span className="font-mono-num text-[11px] t-text-sec">
                      Lv. {instance.level}/{eff.maxLevel} · {instance.xp}/{xpNext} XP
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--surface-3)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${xpPct}%`, backgroundColor: 'var(--accent)' }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
