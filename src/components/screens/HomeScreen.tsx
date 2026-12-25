import React, { useMemo, useState } from 'react';
import {
  ChevronRight,
  Layers,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  AppTab,
  OwnedCardInstance,
  PlayerTemplate,
  RARITY_META,
  UserClubProfile,
} from '../../types/game';
import { TeamPowerSummary, getEffectiveCardStats } from '../../engine/cardMath';
import { CARD_SERIES_LIST } from '../../data/cardSeries';
import { PLAYERS, getPlayerById } from '../../data/players';
import { useDesignTheme } from '../../themes/ThemeContext';
import { HockeyCard } from '../card/HockeyCard';
import { CardDetailModal } from '../card/CardDetailModal';
import { ExhibitionMatchModal } from '../match/ExhibitionMatchModal';
import { sound } from '../../utils/sound';

interface HomeScreenProps {
  profile: UserClubProfile;
  power: TeamPowerSummary;
  onNavigate: (tab: AppTab) => void;
  onRecordMatchResult: (won: boolean, coinReward: number) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  profile,
  power,
  onNavigate,
  onRecordMatchResult,
}) => {
  const { openStudio } = useDesignTheme();
  const [inspectCard, setInspectCard] = useState<{
    template: PlayerTemplate;
    instance?: OwnedCardInstance;
  } | null>(null);
  const [showExhibition, setShowExhibition] = useState(false);
  const [phaseNotice, setPhaseNotice] = useState<'SEASON' | null>(null);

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

  const tierMeta = RARITY_META[power.tier];

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      {/* 5 New Physical Card Series Showcase Banner */}
      <button
        onClick={() => {
          sound.playClick();
          openStudio();
        }}
        className="w-full t-panel px-3.5 py-3 flex items-center justify-between gap-2.5 text-left hover:opacity-95 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg t-accent-pill flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="font-heading text-[13.5px] font-bold t-text truncate">
              Katalog 5 nových sérií karet
            </p>
            <p className="text-[11px] t-text-muted truncate">
              Victory · Authentics · Gold Arch · Patch · Immortal ★
            </p>
          </div>
        </div>
        <span className="shrink-0 t-accent-pill rounded-full px-2.5 py-1 text-[10.5px] font-semibold">
          Zobrazit
        </span>
      </button>

      {/* 2x2 Dark Slate Bento KPI Tiles */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="t-panel p-3.5">
          <p className="text-[10.5px] t-text-muted">Síla sestavy</p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-heading text-3xl font-bold t-text leading-none">
              {power.avgOvr}
            </span>
            <span className="font-mono-num text-[10.5px] t-accent-text font-semibold">
              {tierMeta.label}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-[var(--surface-3)] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{ width: `${power.tierProgressPct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
        </div>

        <div className="t-panel p-3.5">
          <p className="text-[10.5px] t-text-muted">Platový prostor</p>
          <p className="font-mono-num text-2xl font-bold t-text mt-1 leading-none">
            ${(power.capLimit - power.capUsed).toFixed(1)}M
          </p>
          <p className="text-[10.5px] t-text-muted mt-2 font-mono-num">
            Využito ${power.capUsed.toFixed(1)}M
          </p>
        </div>

        <div className="t-panel p-3">
          <p className="text-[10.5px] t-text-muted">Chemie formací</p>
          <p className="font-mono-num text-xl font-bold t-accent-text mt-0.5">
            +{power.totalChemistryPoints} b.
          </p>
        </div>

        <div className="t-panel p-3">
          <p className="text-[10.5px] t-text-muted">Sbírka karet</p>
          <p className="font-mono-num text-xl font-bold t-text mt-0.5">
            {profile.collection.length} / {PLAYERS.length}
          </p>
        </div>
      </div>

      {/* Best Cards in Roster (New Physical Designs) */}
      <div className="t-panel p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <p className="font-heading text-sm font-bold t-text">Nejlepší karty v kádru</p>
          <button
            onClick={() => {
              sound.playClick();
              onNavigate('CARDS');
            }}
            className="text-[11px] font-semibold t-accent-text"
          >
            Vše →
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {topCards.slice(0, 2).map((item) => (
            <HockeyCard
              key={item.instance.instanceId}
              template={item.template}
              instance={item.instance}
              size="grid"
              onClick={() => setInspectCard(item)}
            />
          ))}
        </div>
      </div>

      {/* Quick Series Strip Preview (Scrollable All 5 Series!) */}
      <div className="t-panel p-3.5">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <p className="font-heading text-sm font-bold t-text">Série karet v sezóně</p>
            <p className="text-[10.5px] t-text-muted">Posuň do strany nebo ťukni pro detail</p>
          </div>
          <button
            onClick={() => {
              sound.playClick();
              openStudio();
            }}
            className="text-[11px] font-semibold t-accent-text"
          >
            3D náhled →
          </button>
        </div>
        <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {CARD_SERIES_LIST.map((series, idx) => {
            const samplePlayer =
              idx === 3
                ? PLAYERS.find((p) => p.position === 'G' && p.baseOvr >= 84) ?? PLAYERS[0]
                : PLAYERS.find((p) => p.position === 'F' && p.baseOvr >= 84 - idx) ?? PLAYERS[0];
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
      </div>

      {/* Game Modes */}
      <div className="space-y-2">
        <button
          onClick={() => {
            sound.playClick();
            setShowExhibition(true);
          }}
          className="w-full t-panel px-3.5 py-3 flex items-center gap-3 text-left hover:opacity-95 transition border-[var(--accent)]/40"
        >
          <div className="w-9 h-9 rounded-lg t-accent-pill flex items-center justify-center shrink-0">
            <Swords className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-heading text-sm font-bold t-text leading-tight">Exhibiční zápas</p>
              <span className="rounded-full t-badge-success px-2 py-0.5 font-mono-num text-[9.5px] font-bold">
                HRÁT · {profile.wins}V–{profile.losses}P
              </span>
            </div>
            <p className="text-[11px] t-text-muted truncate">
              2D simulace 5v5/5v4, 10 typů situací a souboje tvých karet
            </p>
          </div>
          <ChevronRight className="w-4 h-4 t-accent-text shrink-0" />
        </button>

        <button
          onClick={() => {
            sound.playClick();
            setPhaseNotice('SEASON');
          }}
          className="w-full t-panel px-3.5 py-3 flex items-center gap-3 text-left hover:opacity-95 transition"
        >
          <div className="w-9 h-9 rounded-lg t-badge-warn flex items-center justify-center shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="font-heading text-sm font-bold t-text leading-tight">
                Sezóna Prime Ice League
              </p>
              <span className="font-mono-num text-[9.5px] t-text-muted">Fáze 3</span>
            </div>
            <p className="text-[11px] t-text-muted truncate">
              32 klubů, tabulka divizí a play-off
            </p>
          </div>
          <ChevronRight className="w-4 h-4 t-text-muted shrink-0" />
        </button>
      </div>

      {inspectCard && (
        <CardDetailModal
          template={inspectCard.template}
          instance={inspectCard.instance}
          onClose={() => setInspectCard(null)}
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 animate-subtle-pop"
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
                className="flex-1 t-btn-primary py-2 text-xs"
              >
                Otevřít balíček
              </button>
              <button
                onClick={() => setPhaseNotice(null)}
                className="t-btn-ghost px-4 py-2 text-xs"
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
