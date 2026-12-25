import React, { useEffect, useState } from 'react';
import { Link2, Sparkles, Swords, Zap } from 'lucide-react';
import { HockeyCard } from '../card/HockeyCard';
import { CardOptionEvaluation } from '../../engine/matchMoments';
import { sound } from '../../utils/sound';

interface MatchCardClashOverlayProps {
  evaluation: CardOptionEvaluation;
  secondaryEvaluation?: CardOptionEvaluation;
  scenarioTitle: string;
  usedCardToken: boolean;
  usedSecondaryToken?: boolean;
  comboSynergyBonus?: number;
  comboSynergyLabel?: string | null;
  combinedWinProbPct?: number;
  onClashComplete: () => void;
}

export const MatchCardClashOverlay: React.FC<MatchCardClashOverlayProps> = ({
  evaluation,
  secondaryEvaluation,
  scenarioTitle,
  usedCardToken,
  usedSecondaryToken = false,
  comboSynergyBonus = 0,
  comboSynergyLabel = null,
  combinedWinProbPct,
  onClashComplete,
}) => {
  const [opponentRevealed, setOpponentRevealed] = useState(false);
  const [boostActivated, setBoostActivated] = useState(false);

  const isDual = Boolean(secondaryEvaluation);
  const anyBoost = usedCardToken || usedSecondaryToken;

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      sound.playCardFlip();
      setOpponentRevealed(true);
    }, 450);

    const t2 = window.setTimeout(() => {
      if (anyBoost || comboSynergyBonus > 0) {
        sound.playPackReveal(comboSynergyBonus >= 3);
      }
      setBoostActivated(true);
    }, 980);

    const t3 = window.setTimeout(() => {
      onClashComplete();
    }, isDual ? 2750 : 2300);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [anyBoost, comboSynergyBonus, isDual, onClashComplete]);

  const totalBonus1 =
    evaluation.abilityBoost + evaluation.chemistryBoost + evaluation.spotlightCardBonus;
  const displayPct = combinedWinProbPct ?? evaluation.winProbabilityPct;

  const renderCardBack = (compact = false) => (
    <div
      className="absolute inset-0 rounded-[12px] border-2 border-amber-500/70 bg-gradient-to-br from-slate-900 via-slate-950 to-black flex flex-col items-center justify-center p-2 text-center shadow-2xl overflow-hidden"
      style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
    >
      <div
        className="absolute inset-1.5 rounded-[8px] border border-amber-400/30 pointer-events-none"
        style={{
          backgroundImage: 'radial-gradient(rgba(251,191,36,0.12) 1px, transparent 1px)',
          backgroundSize: '10px 10px',
        }}
      />
      <div
        className={`${compact ? 'w-7 h-7' : 'w-11 h-11'} rounded-full border-2 border-amber-400 bg-amber-500/15 flex items-center justify-center`}
      >
        <Zap className={`${compact ? 'w-3.5 h-3.5' : 'w-5 h-5'} text-amber-300`} />
      </div>
      {!compact && (
        <>
          <p className="mt-2 font-heading text-[10.5px] font-extrabold text-amber-300 tracking-wider uppercase">
            PRIME ICE
          </p>
          <p className="text-[9px] font-mono-num text-slate-400 mt-0.5">KARTA SOUPEŘE</p>
        </>
      )}
    </div>
  );

  // ========== 2v2 DUAL-CARD COMBO CLASH ==========
  if (isDual && secondaryEvaluation) {
    const legs = [
      { ev: evaluation, usedBoost: usedCardToken, label: '1. KROK' },
      { ev: secondaryEvaluation, usedBoost: usedSecondaryToken, label: '2. KROK' },
    ];

    return (
      <div
        className="rounded-2xl border border-amber-400/50 bg-slate-950/95 p-3 space-y-2.5 shadow-2xl animate-subtle-pop select-none cursor-pointer"
        onClick={onClashComplete}
        title="Ťukni pro okamžitý přechod na 2D akci"
      >
        <div className="flex items-center justify-between text-[10.5px] gap-2">
          <span className="inline-flex items-center gap-1 font-heading font-extrabold text-amber-300 uppercase tracking-wide truncate">
            <Swords className="w-3.5 h-3.5 shrink-0" />
            {scenarioTitle}
          </span>
          <span className="font-mono-num text-[9.5px] text-slate-400 shrink-0">
            Přeskočit →
          </span>
        </div>

        {/* Golden Combo Synergy Chain Link Banner */}
        <div className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/45 bg-gradient-to-r from-amber-500/10 via-amber-400/25 to-amber-500/10 px-2.5 py-1 text-[10px]">
          <Link2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="font-heading font-extrabold text-amber-200">
            {comboSynergyBonus > 0
              ? `Zlaté kombo: ${comboSynergyLabel ?? 'Synergie'} (+${comboSynergyBonus})`
              : 'Dvojitý souboj 2 karet'}
          </span>
          <span className="ml-auto font-mono-num font-extrabold text-emerald-300">
            {opponentRevealed ? `${displayPct} %` : '???'}
          </span>
        </div>

        {/* Two stacked 1v1 rows with linked golden border */}
        <div className="relative space-y-2">
          <div
            className={`absolute left-[74px] top-12 bottom-12 w-[3px] rounded-full pointer-events-none transition-opacity duration-500 ${
              boostActivated && comboSynergyBonus > 0
                ? 'opacity-100 bg-gradient-to-b from-amber-300 via-yellow-200 to-amber-300 shadow-[0_0_10px_#fbbf24]'
                : 'opacity-25 bg-slate-600'
            }`}
          />

          {legs.map(({ ev, usedBoost, label }, idx) => (
            <div
              key={idx}
              className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2"
            >
              {/* User Card */}
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`relative w-[66px] shrink-0 rounded-[9px] transition-transform duration-300 ${
                    boostActivated && usedBoost ? 'ring-2 ring-amber-400 scale-[1.03]' : ''
                  }`}
                >
                  <HockeyCard
                    template={ev.slot.template}
                    instance={ev.slot.instance}
                    chemistryBonus={ev.slot.chemistryBonus}
                    size="slot"
                  />
                </div>
                <div className="min-w-0 text-[10px]">
                  <span className="block font-mono-num text-[8.5px] font-bold text-amber-300">
                    {label}
                  </span>
                  <p className="font-heading font-bold text-white truncate">
                    {ev.slot.template.lastName}
                  </p>
                  <p className="font-mono-num text-[9.5px] text-slate-300">
                    {ev.stat1Code}/{ev.stat2Code}
                  </p>
                  <p className="font-mono-num font-extrabold text-sm text-amber-300 leading-tight">
                    {boostActivated ? ev.finalUserScore : ev.baseScore}
                  </p>
                </div>
              </div>

              {/* Center % */}
              <div className="flex flex-col items-center justify-center">
                <span className="font-mono-num text-[9.5px] font-black text-slate-400">VS</span>
                <span className="mt-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-emerald-300">
                  {opponentRevealed ? `${ev.winProbabilityPct}%` : '??'}
                </span>
              </div>

              {/* Opponent 3D Flip Card */}
              <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                <div className="min-w-0 text-[10px]">
                  <span className="block font-mono-num text-[8.5px] font-bold text-rose-300">
                    SOUPEŘ
                  </span>
                  <p className="font-heading font-bold text-white truncate">
                    {opponentRevealed ? ev.opponentSlot.template.lastName : '???'}
                  </p>
                  <p className="font-mono-num text-[9.5px] text-slate-300">
                    {ev.oppStat1Code}/{ev.oppStat2Code}
                  </p>
                  <p className="font-mono-num font-extrabold text-sm text-rose-300 leading-tight">
                    {opponentRevealed ? ev.opponentScore : '??'}
                  </p>
                </div>
                <div
                  className="w-[66px] aspect-[2.5/3.5] shrink-0"
                  style={{ perspective: '900px' }}
                >
                  <div
                    className="relative w-full h-full transition-transform duration-500"
                    style={{
                      transformStyle: 'preserve-3d',
                      transform: opponentRevealed ? 'rotateY(180deg)' : 'rotateY(0deg)',
                    }}
                  >
                    {renderCardBack(true)}
                    <div
                      className="absolute inset-0"
                      style={{
                        backfaceVisibility: 'hidden',
                        WebkitBackfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                      }}
                    >
                      <HockeyCard
                        template={ev.opponentSlot.template}
                        instance={ev.opponentSlot.instance}
                        chemistryBonus={ev.opponentSlot.chemistryBonus}
                        size="slot"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ========== 1v1 SINGLE-CARD CLASH ==========
  const displayedUserScore = boostActivated ? evaluation.finalUserScore : evaluation.baseScore;

  return (
    <div
      className="rounded-2xl border border-amber-400/40 bg-slate-950/95 p-3 space-y-2.5 shadow-2xl animate-subtle-pop select-none cursor-pointer"
      onClick={onClashComplete}
      title="Ťukni pro okamžitý přechod na 2D akci"
    >
      <div className="flex items-center justify-between text-[10.5px]">
        <span className="inline-flex items-center gap-1 font-heading font-extrabold text-amber-300 uppercase tracking-wide">
          <Swords className="w-3.5 h-3.5" />
          {scenarioTitle}
        </span>
        <span className="font-mono-num text-[10px] text-slate-400">
          Ťukni pro přeskočení →
        </span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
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
            {boostActivated && usedCardToken && (
              <div className="absolute inset-x-1 bottom-1.5 z-30 rounded-md bg-slate-950/90 border border-amber-400/80 px-1.5 py-0.5 text-center shadow-lg animate-subtle-pop pointer-events-none">
                <span className="inline-flex items-center gap-0.5 font-mono-num text-[9px] font-extrabold text-amber-300">
                  <Sparkles className="w-2.5 h-2.5" />
                  {evaluation.abilityName ? `${evaluation.abilityName} ` : 'Boost '}
                  +{totalBonus1}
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
                boostActivated && totalBonus1 > 0 ? 'text-amber-300' : 'text-white'
              }`}
            >
              {displayedUserScore}
            </span>
          </div>
        </div>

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
            {opponentRevealed ? `${displayPct} %` : '???'}
          </span>
        </div>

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
              {renderCardBack(false)}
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
