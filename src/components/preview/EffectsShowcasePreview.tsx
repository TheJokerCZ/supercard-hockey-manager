import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Layers,
  Package,
  Play,
  RotateCw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PlayerTemplate, Position } from '../../types/game';
import { PLAYERS } from '../../data/players';
import { CLUBS, getClubById } from '../../data/clubs';
import { CARD_SERIES_LIST, CardSeriesId } from '../../data/cardSeries';
import {
  PACK_DEFS,
  PackDef,
  drawSortedPackTemplates,
} from '../../engine/packEngine';
import {
  CARD_EFFECT_PRESETS,
  CardEffectPreset,
} from '../card/cardEffects';
import { HockeyCard } from '../card/HockeyCard';
import { ClubCrest } from '../club/ClubCrest';
import { FoilPackArt } from '../shop/FoilPackArt';
import {
  PackOpeningStage,
  PackRevealCard,
  PackSuspenseMode,
} from '../shop/PackOpeningStage';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

type ShowcaseTab = 'CARDS' | 'PACKS';
type CardsViewMode = 'COMPARE' | 'ALL_SERIES';

const FEATURED_CLUB_IDS = ['hkd', 'fdt', 'gbs', 'ale', 'bsm', 'lsc'];

export const EffectsShowcasePreview: React.FC = () => {
  const { prefs } = useAudioPreferences();
  const [tab, setTab] = useState<ShowcaseTab>('CARDS');
  const [cardsView, setCardsView] = useState<CardsViewMode>('COMPARE');
  const [selectedSeries, setSelectedSeries] =
    useState<CardSeriesId>('master-immortal');
  const [selectedPreset, setSelectedPreset] =
    useState<CardEffectPreset>('legacy');
  const [posSample, setPosSample] = useState<Position>('F');
  const [clubId, setClubId] = useState<string>('fdt');
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [flipped, setFlipped] = useState(false);

  // Pack testing controls
  const [suspenseMode, setSuspenseMode] = useState<PackSuspenseMode>('walkout');
  const [forceSuperstar, setForceSuperstar] = useState(true);
  const [activePackSession, setActivePackSession] = useState<{
    sessionId: number;
    pack: PackDef;
    cards: PackRevealCard[];
  } | null>(null);

  const sampleTemplate = useMemo<PlayerTemplate>(() => {
    const base =
      PLAYERS.find(
        (p) => p.position === posSample && p.clubId === clubId && p.baseOvr >= 80
      ) ??
      PLAYERS.find((p) => p.position === posSample && p.clubId === clubId) ??
      PLAYERS.find((p) => p.position === posSample && p.baseOvr >= 84) ??
      PLAYERS[0];

    // Ensure ability is visible on elite preview so user can see ability glow in preset B
    if (base.ability) {
      return { ...base, clubId };
    }
    const abilitySource =
      PLAYERS.find((p) => p.position === posSample && p.ability)?.ability;
    return {
      ...base,
      clubId,
      ability: abilitySource,
    };
  }, [posSample, clubId]);

  const activeSeriesMeta =
    CARD_SERIES_LIST.find((s) => s.id === selectedSeries) ??
    CARD_SERIES_LIST[4];

  const featuredClubs = useMemo(
    () =>
      FEATURED_CLUB_IDS.map((id) => getClubById(id)).filter((c): c is NonNullable<typeof c> =>
        Boolean(c)
      ),
    []
  );

  const launchPack = (pack: PackDef) => {
    const drawn = drawSortedPackTemplates(pack, { forceSuperstar });
    setActivePackSession({
      sessionId: Date.now() + Math.random(),
      pack,
      cards: drawn.map((tpl) => ({
        template: tpl,
        instance: {
          instanceId: `prev-${tpl.id}-${Date.now()}`,
          templateId: tpl.id,
          level: tpl.baseOvr >= 85 ? 15 : 1,
          xp: 0,
          isPro: tpl.baseOvr >= 85,
          acquiredAt: Date.now(),
        },
      })),
    });
  };

  const soundOn = prefs.masterEnabled;

  return (
    <div
      data-theme="pil-broadcast"
      className="min-h-dvh w-full text-slate-100"
      style={{
        background:
          'radial-gradient(circle at 12% 0%, rgba(56,189,248,0.14), transparent 38%), radial-gradient(circle at 88% 8%, rgba(245,196,81,0.12), transparent 36%), #060911',
      }}
    >
      {/* Top Sticky Showcase Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#060911]/88 backdrop-blur-xl">
        <div className="max-w-[1380px] mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <a
              href="./"
              className="w-9 h-9 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 flex items-center justify-center transition shrink-0"
              title="Zpět do hry"
            >
              <ArrowLeft className="w-4 h-4" />
            </a>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/35 px-2 py-0.5 font-mono-num text-[9.5px] font-bold uppercase tracking-wider text-amber-300">
                  <Sparkles className="w-2.5 h-2.5" /> LIVE NÁHLED FX
                </span>
                <span className="hidden sm:inline font-mono-num text-[10.5px] text-slate-400">
                  ?preview=fx
                </span>
              </div>
              <h1 className="font-heading text-base sm:text-lg font-extrabold leading-tight truncate mt-0.5">
                Efekty karet &amp; otevírání balíčků — Prime Ice League
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Main Tab Switcher */}
            <div className="inline-flex p-1 rounded-full bg-white/8 border border-white/12">
              <button
                type="button"
                onClick={() => setTab('CARDS')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  tab === 'CARDS'
                    ? 'bg-white text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Efekty karet
              </button>
              <button
                type="button"
                onClick={() => setTab('PACKS')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition ${
                  tab === 'PACKS'
                    ? 'bg-white text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Package className="w-3.5 h-3.5" />
                Balíčky &amp; otevírání
              </button>
            </div>

            <button
              type="button"
              onClick={() => audio.toggleMaster()}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                soundOn
                  ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                  : 'bg-white/6 border-white/12 text-slate-400'
              }`}
              title={soundOn ? 'Vypnout zvuk' : 'Zapnout zvuk'}
              aria-label="Přepnout zvuk"
            >
              {soundOn ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1380px] mx-auto px-4 py-6 pb-16 space-y-6">
        {/* ================= TAB 1: CARD EFFECTS ================= */}
        {tab === 'CARDS' && (
          <>
            {/* Controls Bar */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/65 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setCardsView('COMPARE')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      cardsView === 'COMPARE'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Porovnat návrhy 0 / A / B / C / D
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardsView('ALL_SERIES')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      cardsView === 'ALL_SERIES'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Všech 5 sérií s jedním návrhem
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAutoOrbit((v) => !v)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                      autoOrbit
                        ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/6 border-white/15 text-slate-300'
                    }`}
                  >
                    Auto náklon: {autoOrbit ? 'ZAP' : 'VYP'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audio.playCardFlip();
                      setFlipped((v) => !v);
                    }}
                    className="rounded-full px-3 py-1.5 text-xs font-semibold border bg-white/8 border-white/15 hover:bg-white/15 text-white inline-flex items-center gap-1.5 transition"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    {flipped ? 'Přední strana' : 'Otočit karty'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                {/* Series selector (or Preset selector in ALL_SERIES view) */}
                {cardsView === 'COMPARE' ? (
                  <div>
                    <p className="text-[10.5px] font-mono-num uppercase tracking-wider text-slate-400 mb-1.5">
                      Série karty
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CARD_SERIES_LIST.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setSelectedSeries(s.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                            selectedSeries === s.id
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/6 border-white/12 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {s.shortName}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div>
                    <p className="text-[10.5px] font-mono-num uppercase tracking-wider text-slate-400 mb-1.5">
                      Vybraný návrh efektů
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CARD_EFFECT_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPreset(p.id)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                            selectedPreset === p.id
                              ? 'bg-white text-slate-950 border-white'
                              : 'bg-white/6 border-white/12 text-slate-300 hover:border-white/30'
                          }`}
                        >
                          {p.code}: {p.shortName}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Position */}
                <div>
                  <p className="text-[10.5px] font-mono-num uppercase tracking-wider text-slate-400 mb-1.5">
                    Pozice hráče
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['F', 'Útočník'],
                        ['D', 'Obránce'],
                        ['G', 'Brankář'],
                      ] as Array<[Position, string]>
                    ).map(([pos, label]) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setPosSample(pos)}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
                          posSample === pos
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/6 border-white/12 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Club color preview */}
                <div>
                  <p className="text-[10.5px] font-mono-num uppercase tracking-wider text-slate-400 mb-1.5">
                    Barvy klubu (pro auru &amp; dres)
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {featuredClubs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setClubId(c.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-[10.5px] font-bold border transition ${
                          clubId === c.id
                            ? 'bg-white/20 border-white text-white'
                            : 'bg-white/5 border-white/12 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full border border-white/40"
                          style={{ backgroundColor: c.primaryColor }}
                        />
                        {c.code}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* View: Compare all presets side by side */}
            {cardsView === 'COMPARE' ? (
              <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {CARD_EFFECT_PRESETS.map((preset) => (
                  <div
                    key={preset.id}
                    className={`rounded-2xl border p-4 flex flex-col items-center gap-3.5 transition ${
                      preset.recommended
                        ? 'border-amber-400/55 bg-gradient-to-b from-amber-500/10 to-slate-900/80 shadow-[0_0_32px_rgba(245,196,81,0.12)]'
                        : 'border-white/10 bg-slate-900/60'
                    }`}
                  >
                    <div className="w-full flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/12 font-mono-num text-xs font-extrabold text-white">
                            {preset.code}
                          </span>
                          <h2 className="font-heading text-[15px] font-extrabold text-white leading-tight">
                            {preset.name}
                          </h2>
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 leading-snug">
                          {preset.description}
                        </p>
                      </div>
                      {preset.recommended && (
                        <span className="shrink-0 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider">
                          Doporučeno
                        </span>
                      )}
                    </div>

                    <div className="py-2 flex justify-center">
                      <HockeyCard
                        template={sampleTemplate}
                        seriesOverride={selectedSeries}
                        overrideOvr={activeSeriesMeta.sampleOvr}
                        instance={{
                          level: selectedSeries === 'master-immortal' ? 15 : 1,
                          isPro: selectedSeries === 'master-immortal',
                        }}
                        size="hero"
                        effectPreset={preset.id}
                        interactiveTilt
                        autoOrbit={autoOrbit}
                        isFlipped={flipped}
                        onClick={() => {
                          audio.playCardFlip();
                          setFlipped((v) => !v);
                        }}
                      />
                    </div>

                    <div className="w-full flex flex-wrap gap-1.5 pt-1">
                      {preset.highlights.map((h) => (
                        <span
                          key={h}
                          className="rounded-md bg-white/6 border border-white/10 px-2 py-0.5 text-[10px] text-slate-300"
                        >
                          {h}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPreset(preset.id);
                        setCardsView('ALL_SERIES');
                      }}
                      className="w-full mt-auto rounded-xl bg-white/10 hover:bg-white/18 border border-white/15 py-2 text-xs font-bold text-white transition"
                    >
                      Ukázat všech 5 sérií s tímto efektem →
                    </button>
                  </div>
                ))}
              </section>
            ) : (
              /* View: All 5 series with the selected preset */
              <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {CARD_SERIES_LIST.map((series) => (
                  <div
                    key={series.id}
                    className="rounded-2xl border border-white/10 bg-slate-900/65 p-4 flex flex-col items-center gap-3"
                  >
                    <div className="w-full flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: series.accentHex }}
                          />
                          <h3 className="font-heading text-sm font-extrabold text-white">
                            {series.index}. {series.name}
                          </h3>
                        </div>
                        <p className="text-[10.5px] font-mono-num text-slate-400">
                          {series.ovrRangeLabel} · limit /{series.serialMax}
                        </p>
                      </div>
                      <span className="rounded-full bg-white/8 border border-white/12 px-2 py-0.5 text-[10px] font-mono-num text-slate-300">
                        {
                          CARD_EFFECT_PRESETS.find((p) => p.id === selectedPreset)
                            ?.shortName
                        }
                      </span>
                    </div>

                    <div className="py-1.5 flex justify-center">
                      <HockeyCard
                        template={sampleTemplate}
                        seriesOverride={series.id}
                        overrideOvr={series.sampleOvr}
                        instance={{
                          level: series.id === 'master-immortal' ? 15 : 1,
                          isPro: series.id === 'master-immortal',
                        }}
                        size="hero"
                        effectPreset={selectedPreset}
                        interactiveTilt
                        autoOrbit={autoOrbit}
                        isFlipped={flipped}
                        onClick={() => {
                          audio.playCardFlip();
                          setFlipped((v) => !v);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </section>
            )}
          </>
        )}

        {/* ================= TAB 2: PACKS & OPENING ENGINE ================= */}
        {tab === 'PACKS' && (
          <>
            <section className="rounded-2xl border border-white/10 bg-slate-900/65 p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-heading text-lg font-extrabold text-white">
                  Design fóliových balíčků &amp; test otevíracího enginu
                </h2>
                <p className="text-xs text-slate-300">
                  Klikni na libovolný balíček: nejdřív ho <strong>roztrhneš přejetím prstu/myši</strong>, pak se karty odhalí <strong>od nejslabší po nejlepší</strong> a u karty <strong>83+ OVR</strong> poběží <strong>3s Walkout + týmový Goal Horn</strong>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex p-1 rounded-xl bg-black/40 border border-white/10">
                  <button
                    type="button"
                    onClick={() => setSuspenseMode('walkout')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      suspenseMode === 'walkout'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    3s Walkout (nápovědy)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuspenseMode('pure')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      suspenseMode === 'pure'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Čisté 3s napětí
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 rounded-full bg-white/8 border border-white/15 px-3 py-1.5 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceSuperstar}
                    onChange={(e) => setForceSuperstar(e.target.checked)}
                    className="accent-amber-400"
                  />
                  Garantovat 85 OVR Immortal ★
                </label>

                <select
                  value={selectedPreset}
                  onChange={(e) =>
                    setSelectedPreset(e.target.value as CardEffectPreset)
                  }
                  className="rounded-full bg-slate-950 border border-white/20 px-3 py-1.5 text-xs font-semibold text-white outline-none"
                >
                  {CARD_EFFECT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      Efekt karet: {p.code} ({p.shortName})
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {/* 3 Foil Packs Showcase */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {PACK_DEFS.map((pack) => (
                <div
                  key={pack.id}
                  className="rounded-2xl border border-white/10 bg-slate-900/65 p-5 flex flex-col items-center gap-4 hover:border-white/25 transition group"
                >
                  <div className="w-full flex items-start justify-between gap-2">
                    <div>
                      <p
                        className="font-mono-num text-[10px] font-bold uppercase tracking-[0.18em]"
                        style={{ color: pack.pillText }}
                      >
                        {pack.subtitle}
                      </p>
                      <h3 className="font-heading text-lg font-extrabold text-white">
                        {pack.name}
                      </h3>
                    </div>
                    <span
                      className="rounded-full px-2.5 py-0.5 font-mono-num text-[10px] font-bold"
                      style={{
                        backgroundColor: pack.pillBg,
                        color: pack.pillText,
                      }}
                    >
                      {pack.cost} mincí
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => launchPack(pack)}
                    className="py-3 transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-[1.03] cursor-pointer"
                    aria-label={`Otevřít náhled ${pack.name}`}
                  >
                    <FoilPackArt pack={pack} size="stage" interactiveSheen />
                  </button>

                  <p className="text-xs text-slate-300 text-center leading-relaxed">
                    {pack.description}
                  </p>

                  <div className="flex flex-wrap justify-center gap-1.5">
                    {pack.odds.map((o) => (
                      <span
                        key={o.label}
                        className="rounded-md bg-white/6 border border-white/10 px-2 py-0.5 text-[10.5px] font-mono-num text-slate-300"
                      >
                        {o.label}: <strong className="text-white">{o.pct}</strong>
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => launchPack(pack)}
                    className="w-full rounded-full bg-white text-slate-950 font-heading font-extrabold py-2.5 text-sm inline-flex items-center justify-center gap-2 hover:bg-slate-200 transition"
                  >
                    <Play className="w-4 h-4 fill-slate-950" />
                    Otevřít balíček (test zdarma)
                  </button>
                </div>
              ))}
            </section>

            {/* Quick Club Goal Horn Sampler */}
            <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading text-sm font-extrabold text-white flex items-center gap-1.5">
                    <Star className="w-4 h-4 text-amber-300" />
                    Rychlý poslech klubových Goal Hornů (všech 32 existuje v projektu)
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Při finálním odhalení se automaticky přehraje přesně ten horn, z jakého týmu je nejlepší karta.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => audio.stopGoalHorn()}
                  className="rounded-full bg-white/8 hover:bg-white/16 border border-white/15 px-3 py-1 text-[11px] font-semibold text-slate-200"
                >
                  Zastavit
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {CLUBS.slice(0, 12).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => audio.playGoalHorn(c.id, { withCrowd: true })}
                    className="inline-flex items-center gap-2 rounded-full bg-white/6 hover:bg-white/14 border border-white/12 px-2.5 py-1 text-[11px] font-bold transition"
                  >
                    <ClubCrest
                      crest={c.crest}
                      primaryColor={c.primaryColor}
                      secondaryColor={c.secondaryColor}
                      size={18}
                    />
                    <span>{c.name}</span>
                    <Volume2 className="w-3 h-3 text-sky-300" />
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </main>

      {activePackSession && (
        <PackOpeningStage
          key={activePackSession.sessionId}
          pack={activePackSession.pack}
          cards={activePackSession.cards}
          effectPreset={selectedPreset}
          suspenseMode={suspenseMode}
          suspenseDurationSec={3.0}
          goalHornMinOvr={83}
          closeLabel="Zavřít náhled"
          onClose={() => setActivePackSession(null)}
          onOpenAnother={() => launchPack(activePackSession.pack)}
        />
      )}
    </div>
  );
};
