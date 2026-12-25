import React, { useEffect, useState } from 'react';
import { Sparkles, Swords, Zap } from 'lucide-react';
import { HockeyCard } from '../card/HockeyCard';
import { CardOptionEvaluation } from '../../engine/matchMoments';
import { sound } from '../../utils/sound';

interface MatchCardClashOverlayProps {
  evaluation: CardOptionEvaluation;
  scenarioTitle: string;
  usedCardToken: boolean;
  onClashComplete: () => void;
}

export const MatchCardClashOverlay: React.FC<MatchCardClashOverlayProps> = ({
  evaluation,
  scenarioTitle,
  usedCardToken,
  onClashComplete,
}) => {
  const [opponentRevealed, setOpponentRevealed] = useState(false);
  const [boostActivated, setBoostActivated] = useState(false);

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      sound.playCardFlip();
      setOpponentRevealed(true);
    }, 480);

    const t2 = window.setTimeout(() => {
      if (usedCardToken) {
        sound.playPackReveal(false);
      }
      setBoostActivated(true);
    }, 1020);

    const t3 = window.setTimeout(() => {
      onClashComplete();
    }, 2350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [onClashComplete, usedCardToken]);

  const displayedUserScore = boostActivated ? evaluation.finalUserScore : evaluation.baseScore;
  const totalBonus =
    evaluation.abilityBoost + evaluation.chemistryBoost + evaluation.spotlightCardBonus;

  return (
    <div
      className="rounded-2xl border border-amber-400/40 bg-slate-950/95 p-3 space-y-2.5 shadow-2xl animate-subtle-pop select-none cursor-pointer"
      onClick={onClashComplete}
      title="Ťukni pro okamžitý přechod na 2D akci"
    >
      {/* Top Banner */}
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="inline-flex items-center gap-1 font-heading font-extrabold text-amber-300 uppercase tracking-wide">
          <Swords className="w-3.5 h-3.5" />
          {scenarioTitle}
        </span>
        <span className="font-mono-num text-[10px] text-slate-400">
          Ťukni pro přeskočení →
        </span>
      </div>

      {/* Actual Physical Cards Side-by-Side (2.5 : 3.5) */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* LEFT: USER'S EXACT HOCKEY CARD FROM LINEUP */}
        <div className="flex flex-col items-center gap-1.5 min-w-0">
          <div
            className={`relative w-[124px] sm:w-[134px] rounded-[12px] transition-transform duration-300 ${
              boostActivated && usedCardToken
                ? 'scale-[1.04] ring-2 ring-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)]'
                : ''
            }`}
          >
            <HockeyCard
              template={evaluation.slot.template}
              instance={evaluation.slot.instance}
              chemistryBonus={evaluation.slot.chemistryBonus}
              size="grid"
            />
            {/* Golden Spotlight Ability Surge Overlay */}
            {boostActivated && usedCardToken && (
              <div className="absolute inset-x-1 bottom-1.5 z-30 rounded-md bg-slate-950/90 border border-amber-400/80 px-1.5 py-0.5 text-center shadow-lg animate-subtle-pop pointer-events-none">
                <span className="inline-flex items-center gap-0.5 font-mono-num text-[9px] font-extrabold text-amber-300">
                  <Sparkles className="w-2.5 h-2.5" />
                  {evaluation.abilityName ? `${evaluation.abilityName} ` : 'Karta třetiny '}
                  +{totalBonus}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 border border-white/10 px-2 py-0.5 text-[10.5px]">
            <span className="text-slate-400 font-mono-num">
              {evaluation.stat1Code}/{evaluation.stat2Code}
            </span>
            <span
              className={`font-mono-num font-extrabold text-xs ${
                boostActivated && totalBonus > 0 ? 'text-amber-300' : 'text-white'
              }`}
            >
              {displayedUserScore}
            </span>
          </div>
        </div>

        {/* CENTER: VS + PROBABILITY */}
        <div className="flex flex-col items-center justify-center gap-1.5 px-0.5">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 font-heading font-black text-xs flex items-center justify-center shadow-lg">
            VS
          </div>
          <span
            className={`rounded-full px-2 py-0.5 font-mono-num text-[10px] font-extrabold border transition-all ${
              opponentRevealed
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                : 'bg-slate-900 border-white/15 text-slate-400'
            }`}
          >
            {opponentRevealed ? `${evaluation.winProbabilityPct} %` : '???'}
          </span>
        </div>

        {/* RIGHT: OPPONENT MYSTERY BACK -> 3D FLIP TO REAL HOCKEY CARD */}
        <div className="flex flex-col items-center gap-1.5 min-w-0">
          <div
            className="w-[124px] sm:w-[134px] aspect-[2.5/3.5]"
            style={{ perspective: '1000px' }}
          >
            <div
              className="relative w-full h-full transition-transform duration-600"
              style={{
                transformStyle: 'preserve-3d',
                transform: opponentRevealed ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}
            >
              {/* Face-down Official Prime Ice League Card Back */}
              <div
                className="absolute inset-0 rounded-[12px] border-2 border-amber-500/70 bg-gradient-to-br from-slate-900 via-slate-950 to-black flex flex-col items-center justify-center p-2.5 text-center shadow-2xl overflow-hidden"
                style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
              >
                <div
                  className="absolute inset-2 rounded-[8px] border border-amber-400/30 pointer-events-none"
                  style={{
                    backgroundImage:
                      'radial-gradient(rgba(251,191,36,0.12) 1px, transparent 1px)',
                    backgroundSize: '10px 10px',
                  }}
                />
                <div className="w-11 h-11 rounded-full border-2 border-amber-400 bg-amber-500/15 flex items-center justify-center shadow-inner">
                  <Zap className="w-5 h-5 text-amber-300" />
                </div>
                <p className="mt-2 font-heading text-[10.5px] font-extrabold text-amber-300 tracking-wider uppercase">
                  PRIME ICE
                </p>
                <p className="text-[9px] font-mono-num text-slate-400 mt-0.5">
                  KARTA SOUPEŘE
                </p>
              </div>

              {/* Face-up Opponent Actual HockeyCard */}
              <div
                className="absolute inset-0"
                style={{
                  backfaceVisibility: 'hidden',
                  WebkitBackfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                }}
              >
                <HockeyCard
                  template={evaluation.opponentSlot.template}
                  instance={evaluation.opponentSlot.instance}
                  chemistryBonus={evaluation.opponentSlot.chemistryBonus}
                  size="grid"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 border border-white/10 px-2 py-0.5 text-[10.5px]">
            <span className="text-slate-400 font-mono-num">
              {evaluation.oppStat1Code}/{evaluation.oppStat2Code}
            </span>
            <span className="font-mono-num font-extrabold text-xs text-rose-300">
              {opponentRevealed ? evaluation.opponentScore : '??'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
