import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  RotateCcw,
  Scissors,
  Sparkles,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  POSITION_LABEL_CS,
  getRarityFromOvr,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import { getCardSeriesFromOvr, getCardSeriesMeta } from '../../data/cardSeries';
import { getGoalHornById } from '../../audio/goalHorns';
import { audio } from '../../audio/audioEngine';
import { PackDef, getPackExplosionTier } from '../../engine/packEngine';
import { CardEffectPreset } from '../card/cardEffects';
import { HockeyCard } from '../card/HockeyCard';
import { ClubCrest } from '../club/ClubCrest';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { FoilPackArt } from './FoilPackArt';

export type PackSuspenseMode = 'walkout' | 'pure';

export interface PackRevealCard {
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
}

interface PackOpeningStageProps {
  pack: PackDef;
  cards: PackRevealCard[];
  effectPreset: CardEffectPreset;
  suspenseMode: PackSuspenseMode;
  suspenseDurationSec?: number;
  goalHornMinOvr?: number;
  closeLabel?: string;
  openAnotherLabel?: string;
  onClose: () => void;
  onOpenAnother?: () => void;
}

type StagePhase =
  | 'SEALED'
  | 'TEAR_BURST'
  | 'REVEAL_CARD'
  | 'CLIMAX_SUSPENSE'
  | 'CLIMAX_REVEAL'
  | 'SUMMARY';

interface ParticleSpec {
  id: number;
  x: number;
  y: number;
  rot: number;
  size: number;
  color: string;
  delay: number;
  shape: 'rect' | 'circle';
}

export const PackOpeningStage: React.FC<PackOpeningStageProps> = ({
  pack,
  cards,
  effectPreset,
  suspenseMode,
  suspenseDurationSec = 3.0,
  goalHornMinOvr = 83,
  closeLabel = 'Uložit do sbírky',
  openAnotherLabel = 'Otevřít další',
  onClose,
  onOpenAnother,
}) => {
  const [phase, setPhase] = useState<StagePhase>('SEALED');
  const [tearProgress, setTearProgress] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dragSparks, setDragSparks] = useState<
    Array<{ id: number; x: number; y: number }>
  >([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [revealedFlags, setRevealedFlags] = useState<boolean[]>(() =>
    cards.map(() => false)
  );
  const [suspenseProgress, setSuspenseProgress] = useState(0); // 0..1 over 2.0s
  const [explosionKey, setExplosionKey] = useState(0);
  const [arenaShake, setArenaShake] = useState(false);
  const [inspectIdx, setInspectIdx] = useState<number | null>(null);

  const tearZoneRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; startProgress: number } | null>(null);
  const lastTickRef = useRef(0);
  const sparkIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);
  const stopRiserRef = useRef<(() => void) | null>(null);
  const rafRef = useRef<number | null>(null);

  const bestCard = cards[cards.length - 1];
  const bestTriggersClimax = Boolean(
    bestCard && bestCard.template.baseOvr >= goalHornMinOvr
  );
  const bestClub = bestCard ? getClubById(bestCard.template.clubId) : undefined;
  const bestSeriesId = bestCard
    ? getCardSeriesFromOvr(bestCard.template.baseOvr, Boolean(bestCard.instance?.isPro))
    : 'victory-copper';
  const bestSeriesMeta = getCardSeriesMeta(bestSeriesId);
  const bestHorn = bestCard ? getGoalHornById(bestCard.template.clubId) : undefined;

  const activeCard = cards[currentIdx] ?? bestCard;
  const activeClub = activeCard ? getClubById(activeCard.template.clubId) : undefined;
  const activeSeriesId = activeCard
    ? getCardSeriesFromOvr(
        activeCard.template.baseOvr,
        Boolean(activeCard.instance?.isPro)
      )
    : 'victory-copper';
  const activeSeriesMeta = getCardSeriesMeta(activeSeriesId);

  const clearScheduled = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (stopRiserRef.current) {
      stopRiserRef.current();
      stopRiserRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearScheduled();
      audio.stopGoalHorn();
    };
  }, []);

  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  const particles = useMemo<ParticleSpec[]>(() => {
    const c1 = bestClub?.primaryColor ?? pack.accentHex;
    const c2 = bestClub?.secondaryColor ?? '#FFFFFF';
    const palette = [c1, c2, bestSeriesMeta.accentHex, '#FFFFFF', '#FDE68A'];
    return Array.from({ length: 28 }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.25;
      const dist = 95 + Math.random() * 145;
      return {
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 20,
        rot: Math.round((Math.random() - 0.5) * 520),
        size: i % 3 === 0 ? 10 : 7,
        color: palette[i % palette.length],
        delay: Math.random() * 0.08,
        shape: i % 2 === 0 ? 'rect' : 'circle',
      };
    });
  }, [bestClub?.primaryColor, bestClub?.secondaryColor, bestSeriesMeta.accentHex, pack.accentHex, explosionKey]);

  const completeTear = () => {
    if (phase !== 'SEALED') return;
    setTearProgress(1);
    setIsDragging(false);
    dragStartRef.current = null;
    setPhase('TEAR_BURST');
    audio.playFoilTear();
    audio.haptic([18, 25, 32]);

    schedule(() => {
      setCurrentIdx(0);
      setCardFlipped(false);
      if (cards.length === 1 && bestTriggersClimax) {
        startClimaxSuspense();
      } else {
        setPhase('REVEAL_CARD');
      }
    }, 640);
  };

  const emitSpark = (clientX: number, clientY: number) => {
    const rect = tearZoneRef.current?.getBoundingClientRect();
    if (!rect) return;
    const id = sparkIdRef.current++;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    setDragSparks((prev) => [...prev.slice(-10), { id, x, y }]);
    schedule(() => {
      setDragSparks((prev) => prev.filter((s) => s.id !== id));
    }, 360);
  };

  const handleTearPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'SEALED') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, startProgress: tearProgress };
    emitSpark(e.clientX, e.clientY);
  };

  const handleTearPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'SEALED' || !dragStartRef.current || !tearZoneRef.current) return;
    const rect = tearZoneRef.current.getBoundingClientRect();
    const dx = Math.abs(e.clientX - dragStartRef.current.x);
    const nextProgress = Math.max(
      dragStartRef.current.startProgress,
      Math.min(1, dragStartRef.current.startProgress + dx / (rect.width * 0.85))
    );
    setTearProgress(nextProgress);
    emitSpark(e.clientX, e.clientY);

    const now = performance.now();
    if (now - lastTickRef.current > 68) {
      lastTickRef.current = now;
      audio.playFoilTearTick(nextProgress);
    }

    if (nextProgress >= 0.72) {
      completeTear();
    }
  };

  const handleTearPointerUp = () => {
    setIsDragging(false);
    dragStartRef.current = null;
    if (phase === 'SEALED' && tearProgress < 0.72) {
      setTearProgress((p) => (p > 0.3 ? p : 0));
    }
  };

  const startClimaxSuspense = () => {
    clearScheduled();
    setPhase('CLIMAX_SUSPENSE');
    setSuspenseProgress(0);
    setCardFlipped(false);
    const stopRiser = audio.playSuspenseRiser(suspenseDurationSec);
    stopRiserRef.current = stopRiser;

    const start = performance.now();
    const durationMs = suspenseDurationSec * 1000;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      setSuspenseProgress(p);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        stopRiserRef.current = null;
        triggerClimaxExplosion();
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const triggerClimaxExplosion = () => {
    if (!bestCard) return;
    const lastIndex = cards.length - 1;
    setCurrentIdx(lastIndex);
    setRevealedFlags((prev) => prev.map((v, i) => (i === lastIndex ? true : v)));
    setExplosionKey((k) => k + 1);
    setPhase('CLIMAX_REVEAL');
    setCardFlipped(true);
    setArenaShake(true);
    schedule(() => setArenaShake(false), 540);

    audio.playPackExplosion(getPackExplosionTier(bestCard.template.baseOvr));
    audio.playGoalHorn(bestCard.template.clubId, { withCrowd: true });
  };

  const handleRevealCurrentNormal = () => {
    if (cardFlipped || !activeCard) return;
    setCardFlipped(true);
    setRevealedFlags((prev) =>
      prev.map((v, i) => (i === currentIdx ? true : v))
    );
    audio.playCardReveal(getRarityFromOvr(activeCard.template.baseOvr));
  };

  const handleNextCard = () => {
    if (currentIdx >= cards.length - 1) {
      setPhase('SUMMARY');
      return;
    }
    const nextIdx = currentIdx + 1;
    if (nextIdx >= cards.length - 1 && bestTriggersClimax) {
      startClimaxSuspense();
      return;
    }
    setCurrentIdx(nextIdx);
    setCardFlipped(false);
    setPhase('REVEAL_CARD');
  };

  const handleClose = () => {
    clearScheduled();
    audio.stopGoalHorn();
    onClose();
  };

  const replayGoalHorn = () => {
    if (!bestCard) return;
    audio.playGoalHorn(bestCard.template.clubId, { withCrowd: true });
  };

  const walkoutStage =
    suspenseProgress < 0.33 ? 1 : suspenseProgress < 0.67 ? 2 : 3;

  const inspectItems: InspectableCardItem[] = cards.map((c, idx) => ({
    key: c.instance?.instanceId ?? `${c.template.id}-${idx}`,
    template: c.template,
    instance: c.instance,
    contextLabel: `${pack.name} · #${idx + 1}`,
  }));

  const isClimaxLit = phase === 'CLIMAX_REVEAL';
  const isSuspense = phase === 'CLIMAX_SUSPENSE';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col overflow-hidden text-white select-none ${
        arenaShake ? 'fx-arena-shake' : ''
      }`}
      style={{
        background:
          isClimaxLit
            ? `radial-gradient(circle at 50% 42%, ${bestClub?.primaryColor ?? '#dc2626'}44 0%, #05070d 62%, #020307 100%)`
            : isSuspense
            ? `radial-gradient(circle at 50% 45%, ${bestSeriesMeta.accentHex}2a 0%, #04060b 58%, #010204 100%)`
            : 'radial-gradient(circle at 50% 35%, #111c33 0%, #070b14 60%, #020408 100%)',
      }}
    >
      {/* Dual Hockey Arena Goal Lights (Top) during Climax Reveal */}
      {isClimaxLit && (
        <>
          <div className="pointer-events-none absolute top-0 left-[10%] w-[160px] h-[160px] rounded-full bg-red-600/70 blur-[54px] fx-goal-light" />
          <div className="pointer-events-none absolute top-0 right-[10%] w-[160px] h-[160px] rounded-full bg-red-600/70 blur-[54px] fx-goal-light" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[4px] bg-gradient-to-r from-red-500 via-white to-red-500 fx-goal-light" />
        </>
      )}

      {/* Subtle Arena Spotlights */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-45">
        <div
          className="absolute -top-[18%] left-[8%] w-[36%] h-[110%] fx-beam-left mix-blend-screen"
          style={{
            background: `linear-gradient(180deg, ${
              isClimaxLit || isSuspense
                ? bestClub?.primaryColor ?? pack.accentHex
                : pack.accentHex
            }55 0%, transparent 80%)`,
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          }}
        />
        <div
          className="absolute -top-[18%] right-[8%] w-[36%] h-[110%] fx-beam-right mix-blend-screen"
          style={{
            background: `linear-gradient(180deg, ${
              isClimaxLit || isSuspense
                ? bestSeriesMeta.accentHex
                : '#38bdf8'
            }44 0%, transparent 80%)`,
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          }}
        />
      </div>

      {/* Top Bar */}
      <div className="relative z-20 shrink-0 flex items-center justify-between px-4 pt-4 pb-2">
        <div className="min-w-0">
          <p className="font-mono-num text-[10px] font-bold tracking-[0.18em] text-sky-300 uppercase">
            {pack.subtitle}
          </p>
          <h2 className="font-heading text-base font-extrabold leading-tight truncate">
            {pack.name}
          </h2>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center transition"
          aria-label="Zavřít otevírání balíčku"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Reveal Order Progress Strip */}
      {phase !== 'SEALED' && phase !== 'TEAR_BURST' && (
        <div className="relative z-20 shrink-0 flex items-center justify-center gap-2 px-4 py-1.5">
          {cards.map((c, idx) => {
            const isLast = idx === cards.length - 1;
            const done = revealedFlags[idx];
            const isCurr =
              (phase === 'REVEAL_CARD' ||
                phase === 'CLIMAX_SUSPENSE' ||
                phase === 'CLIMAX_REVEAL') &&
              idx === currentIdx;
            const sMeta = getCardSeriesMeta(getCardSeriesFromOvr(c.template.baseOvr));
            return (
              <div
                key={c.instance?.instanceId ?? `${c.template.id}-${idx}`}
                className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-mono-num font-bold border transition ${
                  isCurr
                    ? 'scale-105 bg-white/15 border-white text-white shadow'
                    : done
                    ? 'bg-white/10 border-white/25 text-white/90'
                    : 'bg-black/35 border-white/15 text-white/45'
                }`}
              >
                {isLast ? (
                  <Star className="w-3 h-3 fill-[#F5C451] text-[#F5C451]" />
                ) : null}
                <span>#{idx + 1}</span>
                {done ? (
                  <span style={{ color: sMeta.accentHex }}>
                    {c.template.baseOvr}
                  </span>
                ) : (
                  <span>?</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Main Stage */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-6 overflow-y-auto">
        {/* -------- PHASE 1 & 2: SEALED & TEAR BURST -------- */}
        {(phase === 'SEALED' || phase === 'TEAR_BURST') && (
          <div className="flex flex-col items-center gap-5 max-w-[340px] w-full">
            <div className="text-center space-y-1">
              <p className="font-mono-num text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
                {phase === 'TEAR_BURST'
                  ? 'OTEVÍRÁM BALÍČEK…'
                  : 'PŘEJEĎ PRSTEM A ROZTRHNI'}
              </p>
              <p className="text-xs text-slate-300/85">
                {phase === 'TEAR_BURST'
                  ? 'Karty se odhalí od nejslabší po tu nejlepší!'
                  : `Od nejslabší po nejlepší · Walkout ${suspenseDurationSec}s + Goal Horn (${goalHornMinOvr}+)`}
              </p>
            </div>

            <div
              className={`relative ${
                phase === 'SEALED' && !isDragging ? 'fx-pack-float' : ''
              }`}
            >
              <FoilPackArt
                pack={pack}
                size="stage"
                tearProgress={tearProgress}
                isTorn={phase === 'TEAR_BURST'}
                teaserColor={bestSeriesMeta.accentHex}
                interactiveSheen={!isDragging}
              />

              {/* Dedicated Swipe-to-Tear Overlay Hit Zone */}
              {phase === 'SEALED' && (
                <div
                  ref={tearZoneRef}
                  onPointerDown={handleTearPointerDown}
                  onPointerMove={handleTearPointerMove}
                  onPointerUp={handleTearPointerUp}
                  onPointerCancel={handleTearPointerUp}
                  className="absolute inset-x-[-18px] top-[6%] h-[24%] z-30 cursor-grab active:cursor-grabbing touch-none flex items-center justify-center"
                >
                  {/* Visual glowing hint */}
                  <div
                    className="w-[90%] h-[36px] rounded-full border border-white/45 bg-black/35 backdrop-blur-[2px] flex items-center justify-between px-3 shadow-[0_0_20px_rgba(0,0,0,0.6)] pointer-events-none"
                    style={{
                      opacity: Math.max(0.15, 1 - tearProgress * 1.15),
                    }}
                  >
                    <Scissors className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="flex items-center gap-0.5 text-[10px] font-mono-num font-bold tracking-[0.16em] text-white fx-tear-chevron">
                      <span>ROZTRHNOUT</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                    <span className="font-mono-num text-[10px] font-bold text-amber-300">
                      {Math.round(tearProgress * 100)}%
                    </span>
                  </div>

                  {/* Live sparks trailing finger */}
                  {dragSparks.map((s) => (
                    <span
                      key={s.id}
                      className="pointer-events-none absolute w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_12px_2px_#fde68a] animate-ping"
                      style={{ left: s.x, top: s.y }}
                    />
                  ))}
                </div>
              )}
            </div>

            {phase === 'SEALED' && (
              <div className="flex flex-col items-center gap-2 w-full">
                <div className="w-[210px] h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-75"
                    style={{
                      width: `${Math.round(tearProgress * 100)}%`,
                      backgroundColor: bestSeriesMeta.accentHex,
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={completeTear}
                  className="mt-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-1.5 text-xs font-semibold text-white/90 transition"
                >
                  Rychle roztrhnout
                </button>
              </div>
            )}
          </div>
        )}

        {/* -------- PHASE 3: SEQUENTIAL REVEAL (WEAKEST -> MIDDLE) -------- */}
        {phase === 'REVEAL_CARD' && activeCard && (
          <div className="flex flex-col items-center gap-4 w-full max-w-[340px]">
            <div className="text-center">
              <p className="font-mono-num text-[10.5px] font-bold uppercase tracking-[0.18em] text-slate-300">
                KARTA {currentIdx + 1} Z {cards.length}
              </p>
              <p className="font-heading text-lg font-extrabold text-white">
                {cardFlipped
                  ? `${activeSeriesMeta.name} · ${activeCard.template.baseOvr} OVR`
                  : 'Klepni pro otočení karty'}
              </p>
            </div>

            {!cardFlipped ? (
              <button
                type="button"
                onClick={handleRevealCurrentNormal}
                className="relative w-[274px] sm:w-[292px] aspect-[5/7] rounded-[16px] border-2 border-dashed flex flex-col items-center justify-center gap-3 transition hover:scale-[1.02] active:scale-[0.98] shadow-[0_20px_50px_rgba(0,0,0,0.75)]"
                style={{
                  borderColor: activeSeriesMeta.accentHex,
                  background: `radial-gradient(circle at 50% 42%, ${activeSeriesMeta.accentHex}33 0%, #0f172a 66%, #05070d 100%)`,
                }}
              >
                <div
                  className="w-16 h-16 rounded-full border-2 flex items-center justify-center"
                  style={{ borderColor: activeSeriesMeta.accentHex }}
                >
                  <Sparkles
                    className="w-7 h-7"
                    style={{ color: activeSeriesMeta.accentHex }}
                  />
                </div>
                <span className="font-heading text-base font-extrabold tracking-wide text-white">
                  OTOČIT KARTU
                </span>
                <span
                  className="rounded-full px-3 py-0.5 font-mono-num text-[10px] font-bold uppercase"
                  style={{
                    backgroundColor: `${activeSeriesMeta.accentHex}28`,
                    color: activeSeriesMeta.accentHex,
                  }}
                >
                  {activeSeriesMeta.name}
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center gap-3 animate-pack-burst">
                <HockeyCard
                  template={activeCard.template}
                  instance={activeCard.instance}
                  size="hero"
                  effectPreset={effectPreset}
                  interactiveTilt
                  autoOrbit
                  onClick={() => setInspectIdx(currentIdx)}
                />
                {activeClub && (
                  <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs">
                    <ClubCrest
                      crest={activeClub.crest}
                      primaryColor={activeClub.primaryColor}
                      secondaryColor={activeClub.secondaryColor}
                      size={18}
                    />
                    <span className="font-semibold text-white">
                      {activeCard.template.fullName}
                    </span>
                    <span className="text-slate-300 font-mono-num">
                      {activeClub.code}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div className="w-full pt-1">
              {!cardFlipped ? (
                <button
                  type="button"
                  onClick={handleRevealCurrentNormal}
                  className="w-full rounded-full bg-white text-slate-950 font-heading font-extrabold py-3 text-sm hover:bg-slate-200 transition"
                >
                  Odhalit kartu #{currentIdx + 1}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNextCard}
                  className="w-full rounded-full bg-white text-slate-950 font-heading font-extrabold py-3 text-sm inline-flex items-center justify-center gap-1.5 hover:bg-slate-200 transition"
                >
                  {currentIdx >= cards.length - 1 ? (
                    'Zobrazit celý balíček'
                  ) : currentIdx + 1 >= cards.length - 1 ? (
                    <>
                      <Star className="w-4 h-4 fill-amber-500 text-amber-600" />
                      Další karta (Nejlepší ★)
                    </>
                  ) : (
                    <>
                      Další karta
                      <ChevronRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}

        {/* -------- PHASE 4A: 2.0s SUSPENSE BUILDUP -------- */}
        {phase === 'CLIMAX_SUSPENSE' && bestCard && (
          <div className="flex flex-col items-center gap-5 w-full max-w-[350px]">
            <div className="text-center space-y-1">
              <p className="font-mono-num text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
                NEJLEPŠÍ KARTA BALÍČKU
              </p>
              <p className="font-heading text-xl font-extrabold text-white">
                {suspenseMode === 'walkout'
                  ? walkoutStage === 1
                    ? bestSeriesMeta.name.toUpperCase()
                    : walkoutStage === 2
                    ? `${POSITION_LABEL_CS[bestCard.template.position].toUpperCase()} · ${bestCard.template.nation}`
                    : bestClub?.fullName.toUpperCase() ?? 'CLUB WALKOUT'
                  : 'PŘIPRAV SE…'}
              </p>
            </div>

            <div className="relative flex items-center justify-center">
              {/* Rotating energy ring behind trembling mystery card */}
              <div
                className="pointer-events-none absolute w-[310px] h-[310px] rounded-full fx-suspense-ring blur-[1px]"
                style={{
                  background: `conic-gradient(from 0deg, transparent 0deg, ${
                    walkoutStage >= 3 && suspenseMode === 'walkout'
                      ? bestClub?.primaryColor ?? bestSeriesMeta.accentHex
                      : bestSeriesMeta.accentHex
                  } 95deg, #FFFFFF 135deg, transparent 220deg, ${
                    bestSeriesMeta.accentHex
                  } 310deg, transparent 360deg)`,
                  WebkitMask:
                    'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 calc(100% - 9px))',
                }}
              />

              {/* Radial charge flare */}
              <div
                className="pointer-events-none absolute w-[260px] h-[260px] rounded-full blur-2xl"
                style={{
                  opacity: 0.25 + suspenseProgress * 0.65,
                  background: `radial-gradient(circle, ${
                    walkoutStage >= 3 && suspenseMode === 'walkout'
                      ? bestClub?.primaryColor ?? bestSeriesMeta.accentHex
                      : bestSeriesMeta.accentHex
                  } 0%, transparent 72%)`,
                }}
              />

              {/* Trembling Charged Mystery Card */}
              <div
                className="relative w-[260px] sm:w-[276px] aspect-[5/7] rounded-[16px] border-2 fx-suspense-shake flex flex-col items-center justify-center gap-3 shadow-[0_0_50px_rgba(0,0,0,0.9)] overflow-hidden"
                style={{
                  borderColor:
                    walkoutStage >= 3 && suspenseMode === 'walkout'
                      ? bestClub?.primaryColor ?? '#FDE68A'
                      : bestSeriesMeta.accentHex,
                  background: `radial-gradient(circle at 50% 44%, ${
                    walkoutStage >= 3 && suspenseMode === 'walkout'
                      ? bestClub?.primaryColor ?? bestSeriesMeta.accentHex
                      : bestSeriesMeta.accentHex
                  }44 0%, #0b0f19 64%, #020307 100%)`,
                }}
              >
                {suspenseMode === 'walkout' && walkoutStage === 3 && bestClub ? (
                  <div className="flex flex-col items-center gap-2 animate-subtle-pop">
                    <div className="drop-shadow-[0_0_24px_rgba(255,255,255,0.45)]">
                      <ClubCrest
                        crest={bestClub.crest}
                        primaryColor={bestClub.primaryColor}
                        secondaryColor={bestClub.secondaryColor}
                        size={86}
                      />
                    </div>
                    <p className="font-heading text-lg font-extrabold tracking-wide text-white uppercase">
                      {bestClub.name}
                    </p>
                  </div>
                ) : suspenseMode === 'walkout' && walkoutStage === 2 ? (
                  <div className="flex flex-col items-center gap-2 animate-subtle-pop">
                    <span className="font-heading text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_0_20px_rgba(255,255,255,0.4)]">
                      {bestCard.template.slot}
                    </span>
                    <span className="rounded-full bg-white/15 border border-white/30 px-3 py-0.5 font-mono-num text-xs font-bold tracking-widest">
                      {bestCard.template.nation} · #{bestCard.template.number}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Star
                      className="w-16 h-16 fill-current drop-shadow-[0_0_24px_rgba(253,224,71,0.75)]"
                      style={{ color: bestSeriesMeta.accentHex }}
                    />
                    <span className="font-mono-num text-sm font-extrabold tracking-[0.25em] text-white">
                      {((1 - suspenseProgress) * suspenseDurationSec).toFixed(1)} s
                    </span>
                  </div>
                )}

                {/* Progress bar along bottom of charging card */}
                <div className="absolute inset-x-4 bottom-4 h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.round(suspenseProgress * 100)}%`,
                      background: `linear-gradient(90deg, ${bestSeriesMeta.accentHex}, #FFFFFF)`,
                    }}
                  />
                </div>
              </div>
            </div>

            <p className="font-mono-num text-[11px] text-slate-300/80">
              {suspenseMode === 'walkout'
                ? 'Edice → Pozice → Klub → GOAL HORN!'
                : `Čisté ${suspenseDurationSec}vteřinové napětí před explozí…`}
            </p>
          </div>
        )}

        {/* -------- PHASE 4B: CLIMAX REVEAL + GOAL HORN -------- */}
        {phase === 'CLIMAX_REVEAL' && bestCard && (
          <div className="relative flex flex-col items-center gap-3 w-full max-w-[360px]">
            {/* Shockwave Rings */}
            <div
              key={`sw1-${explosionKey}`}
              className="pointer-events-none absolute top-[44%] left-1/2 w-[200px] h-[200px] rounded-full border-4 fx-pack-shockwave"
              style={{ borderColor: bestClub?.primaryColor ?? '#ef4444' }}
            />
            <div
              key={`sw2-${explosionKey}`}
              className="pointer-events-none absolute top-[44%] left-1/2 w-[200px] h-[200px] rounded-full border-2 fx-pack-shockwave"
              style={{
                borderColor: bestSeriesMeta.accentHex,
                animationDelay: '0.1s',
              }}
            />

            {/* Explosion Particles */}
            <div
              key={`pt-${explosionKey}`}
              className="pointer-events-none absolute top-[44%] left-1/2 w-0 h-0 z-30"
            >
              {particles.map((pt) => (
                <span
                  key={pt.id}
                  className={`absolute fx-particle ${
                    pt.shape === 'circle' ? 'rounded-full' : 'rounded-[2px]'
                  }`}
                  style={{
                    width: `${pt.size}px`,
                    height: `${pt.shape === 'circle' ? pt.size : pt.size * 0.55}px`,
                    backgroundColor: pt.color,
                    boxShadow: `0 0 10px ${pt.color}`,
                    animationDelay: `${pt.delay}s`,
                    ['--px' as string]: `${pt.x}px`,
                    ['--py' as string]: `${pt.y}px`,
                    ['--pr' as string]: `${pt.rot}deg`,
                  }}
                />
              ))}
            </div>

            {/* Goal Horn Club Banner */}
            {bestClub && bestHorn && (
              <div
                className="relative z-20 flex items-center gap-2.5 rounded-full border px-3.5 py-1.5 backdrop-blur-md shadow-xl animate-subtle-pop"
                style={{
                  backgroundColor: 'rgba(6, 10, 18, 0.85)',
                  borderColor: bestClub.primaryColor,
                  boxShadow: `0 0 24px ${bestClub.primaryColor}66`,
                }}
              >
                <ClubCrest
                  crest={bestClub.crest}
                  primaryColor={bestClub.primaryColor}
                  secondaryColor={bestClub.secondaryColor}
                  size={24}
                />
                <div className="leading-tight min-w-0">
                  <p className="font-mono-num text-[9px] font-bold uppercase tracking-[0.16em] text-red-400">
                    GOAL HORN · {bestClub.name}
                  </p>
                  <p className="font-heading text-xs font-extrabold text-white truncate">
                    {bestHorn.hornName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={replayGoalHorn}
                  className="ml-1 w-7 h-7 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center transition"
                  title="Přehrát Goal Horn znovu"
                  aria-label="Přehrát Goal Horn znovu"
                >
                  <Volume2 className="w-3.5 h-3.5 text-amber-300" />
                </button>
              </div>
            )}

            <div className="relative z-20 fx-climax-reveal">
              <HockeyCard
                template={bestCard.template}
                instance={bestCard.instance}
                size="hero"
                effectPreset={effectPreset}
                interactiveTilt
                autoOrbit
                onClick={() => setInspectIdx(cards.length - 1)}
              />
            </div>

            <div className="relative z-20 w-full flex gap-2 pt-1">
              <button
                type="button"
                onClick={startClimaxSuspense}
                className="rounded-full bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-2.5 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {suspenseDurationSec}s znovu
              </button>
              <button
                type="button"
                onClick={() => setPhase('SUMMARY')}
                className="flex-1 rounded-full bg-white text-slate-950 font-heading font-extrabold py-2.5 text-sm hover:bg-slate-200 transition"
              >
                Zobrazit celý balíček
              </button>
            </div>
          </div>
        )}

        {/* -------- PHASE 5: SUMMARY -------- */}
        {phase === 'SUMMARY' && (
          <div className="w-full max-w-[420px] flex flex-col items-center gap-4">
            <div className="text-center">
              <p className="font-mono-num text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                SHRNUTÍ BALÍČKU
              </p>
              <h3 className="font-heading text-xl font-extrabold text-white">
                {pack.name}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 w-full">
              {cards.map((c, idx) => {
                const isBest = idx === cards.length - 1;
                return (
                  <div
                    key={c.instance?.instanceId ?? `${c.template.id}-${idx}`}
                    className={
                      isBest
                        ? 'col-span-2 w-[216px] mx-auto relative'
                        : 'w-full relative'
                    }
                  >
                    {isBest && (
                      <div className="mb-1.5 flex items-center justify-center gap-1 text-[10.5px] font-mono-num font-bold text-amber-300">
                        <Star className="w-3.5 h-3.5 fill-amber-300" />
                        NEJLEPŠÍ KARTA · {c.template.baseOvr} OVR
                      </div>
                    )}
                    <HockeyCard
                      template={c.template}
                      instance={c.instance}
                      size="grid"
                      effectPreset={effectPreset}
                      interactiveTilt
                      autoOrbit={isBest}
                      onClick={() => setInspectIdx(idx)}
                    />
                  </div>
                );
              })}
            </div>

            <div className="w-full flex gap-2 pt-1">
              {onOpenAnother && (
                <button
                  type="button"
                  onClick={() => {
                    clearScheduled();
                    audio.stopGoalHorn();
                    onOpenAnother();
                  }}
                  className="flex-1 rounded-full bg-white text-slate-950 font-heading font-extrabold py-3 text-sm inline-flex items-center justify-center gap-1.5 hover:bg-slate-200 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  {openAnotherLabel}
                </button>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="flex-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 font-heading font-bold py-3 text-sm text-white transition"
              >
                {closeLabel}
              </button>
            </div>
          </div>
        )}
      </div>

      {inspectIdx !== null && inspectItems[inspectIdx] && (
        <CardDetailModal
          template={inspectItems[inspectIdx].template}
          instance={inspectItems[inspectIdx].instance}
          items={inspectItems}
          currentIndex={inspectIdx}
          onSelectIndex={setInspectIdx}
          onClose={() => setInspectIdx(null)}
        />
      )}
    </div>
  );
};
