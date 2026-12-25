import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Layers,
  Library,
  Play,
  Shield,
  Swords,
} from 'lucide-react';
import {
  AppTab,
  ClubTeam,
  OwnedCardInstance,
  PlayerTemplate,
  RARITY_META,
  UserClubProfile,
} from '../../types/game';
import { TeamPowerSummary, getEffectiveCardStats } from '../../engine/cardMath';
import { CARD_SERIES_LIST } from '../../data/cardSeries';
import { CLUBS } from '../../data/clubs';
import { PLAYERS, getPlayerById } from '../../data/players';
import { useDesignTheme } from '../../themes/ThemeContext';
import { ClubCrest } from '../club/ClubCrest';
import { HockeyCard } from '../card/HockeyCard';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { ExhibitionMatchModal } from '../match/ExhibitionMatchModal';
import type { MatchCompletionPayload } from '../../store/useGameStore';

interface HomeScreenProps {
  profile: UserClubProfile;
  power: TeamPowerSummary;
  onNavigate: (tab: AppTab) => void;
  onRecordMatchResult: (payload: MatchCompletionPayload) => void;
}

type HomeShowcaseTab = 'CARDS' | 'SERIES' | 'SEASON';

const FEATURED_RIVAL_IDS = ['nfb', 'fdt', 'slv', 'gbs'] as const;

function getClubAvgOvr(clubId: string): number {
  const roster = PLAYERS.filter((p) => p.clubId === clubId);
  if (roster.length === 0) return 78;
  return Math.round(roster.reduce((sum, p) => sum + p.baseOvr, 0) / roster.length);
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
  onNavigate,
  onRecordMatchResult,
}) => {
  const { openStudio } = useDesignTheme();
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);
  const [showExhibition, setShowExhibition] = useState(false);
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

  const rivalClubs = useMemo(() => {
    const mapped = FEATURED_RIVAL_IDS.map((id) => CLUBS.find((c) => c.id === id)).filter(
      (c): c is ClubTeam => Boolean(c)
    );
    const list = mapped.length > 0 ? mapped : CLUBS.slice(0, 4);
    return list.map((club, index) => ({
      club,
      avgOvr: getClubAvgOvr(club.id),
      badge: index === 0 ? 'LIVE' : index === 1 ? 'HRÁT' : '5v5',
    }));
  }, []);

  const primaryRival = rivalClubs[0];
  const starCard = topCards[0] ?? null;
  const tierMeta = RARITY_META[power.tier];
  const capFree = Math.max(0, power.capLimit - power.capUsed);
  const capUsedPct = power.capLimit > 0 ? (power.capUsed / power.capLimit) * 100 : 0;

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

      {/* Horizontal Diagonal Split-Team Matchup Rings */}
      <div className="flex gap-3.5 overflow-x-auto no-scrollbar py-0.5 px-0.5">
        {rivalClubs.map(({ club, badge }, idx) => {
          const isLive = idx === 0;
          return (
            <button
              key={club.id}
              onClick={() => {
                setShowExhibition(true);
              }}
              className="flex flex-col items-center gap-1.5 shrink-0 cursor-pointer group"
            >
              <div
                className="relative w-[62px] h-[62px] rounded-full p-[2.5px] transition-transform group-active:scale-95"
                style={{ backgroundColor: isLive ? '#0a9cff' : '#3a3e45' }}
              >
                <div className="w-full h-full rounded-full relative overflow-hidden bg-white">
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: `${profile.primaryColor}24`,
                      clipPath: 'polygon(0 0, 100% 0, 0 100%)',
                    }}
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: `${club.primaryColor}2c`,
                      clipPath: 'polygon(100% 0, 100% 100%, 0 100%)',
                    }}
                  />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-[74px] h-[1.5px] bg-black/35 -rotate-45" />
                  </div>
                  <div className="absolute top-[5px] left-[5px]">
                    <ClubCrest
                      crest={profile.crest}
                      primaryColor={profile.primaryColor}
                      secondaryColor={profile.secondaryColor}
                      size={22}
                    />
                  </div>
                  <div className="absolute bottom-[5px] right-[5px]">
                    <ClubCrest
                      crest={club.crest}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size={22}
                    />
                  </div>
                </div>
              </div>
              <span
                className="px-2 py-[2px] rounded-full text-[9px] font-bold tracking-wide text-white leading-none"
                style={{ backgroundColor: isLive ? '#0a9cff' : '#1b8bd6' }}
              >
                {badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* Broadcast Matchday Card */}
      <div className="t-panel p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#1a1d22] border border-[#2b2f37] px-2 py-1 text-[10px] font-bold tracking-wider uppercase t-text">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22c55e]" />
            Exhibice · 5v5
          </span>
          <span className="font-mono-num text-[10.5px] font-semibold t-text-muted">
            {profile.wins}V–{profile.losses}P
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
                  {profile.clubName}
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

          {primaryRival && (
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClubCrest
                  crest={primaryRival.club.crest}
                  primaryColor={primaryRival.club.primaryColor}
                  secondaryColor={primaryRival.club.secondaryColor}
                  size={34}
                />
                <div className="min-w-0">
                  <p className="font-heading text-[15.5px] font-bold t-text-sec truncate leading-tight">
                    {primaryRival.club.fullName}
                  </p>
                  <p className="text-[11px] t-text-muted font-mono-num leading-tight mt-0.5">
                    {primaryRival.club.division} · PIL
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-[26px] font-extrabold t-text-muted leading-none">
                {primaryRival.avgOvr}
              </span>
            </div>
          )}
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
              <span className="w-7 h-7 rounded-full bg-[#0a9cff] text-white flex items-center justify-center shrink-0">
                <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
              </span>
            </button>
          </div>
        )}

        {/* 3 Electric-Blue Outline Buttons */}
        <div className="grid grid-cols-3 gap-2 pt-0.5">
          <button
            onClick={() => {
              onNavigate('LINEUP');
            }}
            className="nhl-outline-btn py-2 px-1.5 text-[11.5px] inline-flex items-center justify-center gap-1"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Sestava</span>
          </button>
          <button
            onClick={() => {
              onNavigate('CARDS');
            }}
            className="nhl-outline-btn py-2 px-1.5 text-[11.5px] inline-flex items-center justify-center gap-1"
          >
            <Library className="w-3.5 h-3.5" />
            <span>Karty</span>
          </button>
          <button
            onClick={() => {
              setShowExhibition(true);
            }}
            className="nhl-outline-btn py-2 px-1.5 text-[11.5px] inline-flex items-center justify-center gap-1"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Hrát zápas</span>
          </button>
        </div>
      </div>

      {/* Team Form / Hot Streak Spotlight Card */}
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
                Týmová forma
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

        <div className="p-3.5">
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
            onClick={() => {
              setShowExhibition(true);
            }}
            className="mt-3 w-full nhl-cta-pill py-3 text-[13px]"
          >
            Hrát exhibiční zápas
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

      {showExhibition && (
        <ExhibitionMatchModal
          profile={profile}
          onRecordResult={onRecordMatchResult}
          onClose={() => setShowExhibition(false)}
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
