import React, { useEffect, useState } from 'react';
import { Check, Link2, Sparkles, Swords, X, Zap } from 'lucide-react';
import { HockeyCard } from '../card/HockeyCard';
import { CardOptionEvaluation, MomentVisualOutcome } from '../../engine/matchMoments';
import { audio } from '../../audio/audioEngine';

type ClashPhase = 'ENTER' | 'COMPARE' | 'IMPACT' | 'VERDICT';

interface MatchCardClashOverlayProps {
  evaluation: CardOptionEvaluation;
  secondaryEvaluation?: CardOptionEvaluation;
  scenarioTitle: string;
  playChoiceLabel?: string;
  userWonDuel: boolean;
  visualOutcome?: MomentVisualOutcome;
  legsWon?: 0 | 1 | 2;
  specialEffectLabel?: string | null;
  usedCardToken: boolean;
  usedSecondaryToken?: boolean;
  comboSynergyBonus?: number;
  comboSynergyLabel?: string | null;
  combinedWinProbPct?: number;
  onClashComplete: () => void;
}

const CrackedIceOverlay: React.FC = () => (
  <svg
    viewBox="0 0 100 140"
    className="absolute inset-0 w-full h-full z-30 pointer-events-none opacity-80"
    preserveAspectRatio="none"
    aria-hidden="true"
  >
    <g stroke="rgba(226,232,240,0.85)" strokeWidth="1.6" fill="none" strokeLinecap="round">
      <path d="M52 54 L28 32 L14 26" />
      <path d="M52 54 L78 24 L92 14" />
      <path d="M52 54 L84 68 L96 86" />
      <path d="M52 54 L36 86 L18 112" />
      <path d="M52 54 L64 98 L72 126" />
      <path d="M28 32 L22 50" />
      <path d="M78 24 L62 12" />
      <path d="M36 86 L52 94" />
    </g>
    <circle cx="52" cy="54" r="3" fill="rgba(248,250,252,0.9)" />
  </svg>
);

const AttributeCompareBar: React.FC<{
  uCode: string;
  uVal: number;
  oCode: string;
  oVal: number;
  revealed: boolean;
}> = ({ uCode, uVal, oCode, oVal, revealed }) => {
  const sum = Math.max(1, uVal + oVal);
  const uPct = revealed ? Math.round((uVal / sum) * 100) : 50;
  const uLeads = uVal > oVal;
  const oLeads = oVal > uVal;

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px] font-mono-num">
        <span className={uLeads ? 'text-emerald-300 font-extrabold' : 'text-slate-200 font-bold'}>
          {uCode} {uVal}
        </span>
        <span className={oLeads ? 'text-rose-300 font-extrabold' : 'text-slate-300 font-bold'}>
          {revealed ? `${oCode} ${oVal}` : `${oCode} ??`}
        </span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-rose-500/35 overflow-hidden flex">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${uPct}%`,
            background: uLeads
              ? 'linear-gradient(90deg, #0ea5e9, #10b981)'
              : 'linear-gradient(90deg, #38bdf8, #64748b)',
          }}
        />
      </div>
    </div>
  );
};

export const MatchCardClashOverlay: React.FC<MatchCardClashOverlayProps> = ({
  evaluation,
  secondaryEvaluation,
  scenarioTitle,
  playChoiceLabel,
  userWonDuel,
  visualOutcome,
  legsWon,
  specialEffectLabel = null,
  usedCardToken,
  usedSecondaryToken = false,
  comboSynergyBonus = 0,
  comboSynergyLabel = null,
  onClashComplete,
}) => {
  const [phase, setPhase] = useState<ClashPhase>('ENTER');
  const [animatedScore1, setAnimatedScore1] = useState(evaluation.baseScore);
  const [animatedScore2, setAnimatedScore2] = useState(secondaryEvaluation?.baseScore ?? 0);

  const isDual = Boolean(secondaryEvaluation);
  const anyBoost = usedCardToken || usedSecondaryToken;

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      audio.playCardFlip();
      setPhase('COMPARE');
    }, 450);

    const t2 = window.setTimeout(() => {
      audio.playComboClash(anyBoost || comboSynergyBonus > 0, comboSynergyBonus >= 3);
      audio.playStickSlap('slap');
      setPhase('IMPACT');
    }, 1400);

    const t3 = window.setTimeout(() => {
      if (userWonDuel) {
        audio.playConfirm();
      } else if (visualOutcome === 'POST_HIT') {
        audio.playPostPing();
      } else if (
        visualOutcome === 'SKATER_BLOCK' ||
        visualOutcome === 'BOARD_HIT' ||
        visualOutcome === 'PENALTY_FOUL'
      ) {
        audio.playBoardHit(visualOutcome === 'BOARD_HIT');
      } else {
        audio.playGoalieSave();
      }
      setPhase('VERDICT');
    }, 1950);

    const t4 = window.setTimeout(() => {
      onClashComplete();
    }, isDual ? 3700 : 3200);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
    };
  }, [anyBoost, comboSynergyBonus, isDual, onClashComplete, userWonDuel, visualOutcome]);

  // Smooth score count-up from baseScore to finalUserScore during COMPARE phase
  useEffect(() => {
    if (phase !== 'COMPARE' && phase !== 'IMPACT' && phase !== 'VERDICT') return;
    if (phase === 'IMPACT' || phase === 'VERDICT') {
      setAnimatedScore1(evaluation.finalUserScore);
      if (secondaryEvaluation) setAnimatedScore2(secondaryEvaluation.finalUserScore);
      return;
    }

    const start1 = evaluation.baseScore;
    const end1 = evaluation.finalUserScore;
    const start2 = secondaryEvaluation?.baseScore ?? 0;
    const end2 = secondaryEvaluation?.finalUserScore ?? 0;
    const steps = 10;
    let step = 0;

    const timer = window.setInterval(() => {
      step += 1;
      const ratio = step / steps;
      setAnimatedScore1(Math.round(start1 + (end1 - start1) * ratio));
      if (secondaryEvaluation) {
        setAnimatedScore2(Math.round(start2 + (end2 - start2) * ratio));
      }
      if (step >= steps) window.clearInterval(timer);
    }, 55);

    return () => window.clearInterval(timer);
  }, [evaluation.baseScore, evaluation.finalUserScore, phase, secondaryEvaluation]);

  const opponentRevealed = phase !== 'ENTER';
  const showImpact = phase === 'IMPACT';
  const showVerdict = phase === 'VERDICT';

  const renderModifierChips = (ev: CardOptionEvaluation) => {
    const chips: Array<{ label: string; cls: string }> = [];
    if (ev.chemistryBoost > 0) {
      chips.push({
        label: `+${ev.chemistryBoost} Chemie`,
        cls: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300',
      });
    }
    if (ev.abilityBoost > 0) {
      chips.push({
        label: `★ ${ev.abilityName ?? 'Schopnost'} +${ev.abilityBoost}`,
        cls: 'bg-amber-500/20 border-amber-400/60 text-amber-200',
      });
    }
    if (ev.spotlightCardBonus > 0) {
      chips.push({
        label: `⚡ Boost +${ev.spotlightCardBonus}`,
        cls: 'bg-yellow-400/20 border-yellow-300/60 text-yellow-200',
      });
    }
    if (ev.tacticalBonus !== 0) {
      chips.push({
        label: `Taktika ${ev.tacticalBonus > 0 ? `+${ev.tacticalBonus}` : ev.tacticalBonus}`,
        cls:
          ev.tacticalBonus > 0
            ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
            : 'bg-rose-500/20 border-rose-400/50 text-rose-300',
      });
    }
    if (ev.momentumBonus !== 0) {
      chips.push({
        label: `Tlak ${ev.momentumBonus > 0 ? `+${ev.momentumBonus}` : ev.momentumBonus}`,
        cls:
          ev.momentumBonus > 0
            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
            : 'bg-rose-500/20 border-rose-400/50 text-rose-300',
      });
    }
    if (ev.fatigueDelta < 0) {
      chips.push({
        label: `Únava ${ev.fatigueDelta}`,
        cls: 'bg-orange-500/20 border-orange-400/50 text-orange-300',
      });
    }
    if (ev.overloadPenalty < 0) {
      chips.push({
        label: `Přetížení ${ev.overloadPenalty}`,
        cls: 'bg-rose-600/25 border-rose-400/60 text-rose-200',
      });
    }
    if (ev.mismatchPenalty < 0) {
      chips.push({
        label: `Obehrán ${ev.mismatchPenalty}`,
        cls: 'bg-rose-600/25 border-rose-400/60 text-rose-200',
      });
    }
    if (chips.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
        {chips.map((c, idx) => (
          <span
            key={idx}
            className={`rounded-full border px-1.5 py-[2px] font-mono-num text-[9px] font-bold leading-none animate-subtle-pop ${c.cls}`}
          >
            {c.label}
          </span>
        ))}
      </div>
    );
  };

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
      { ev: evaluation, usedBoost: usedCardToken, score: animatedScore1, label: '1. KROK' },
      {
        ev: secondaryEvaluation,
        usedBoost: usedSecondaryToken,
        score: animatedScore2,
        label: '2. KROK',
      },
    ];

    return (
      <div
        className="rounded-2xl border border-amber-400/50 bg-slate-950/95 p-3 space-y-2.5 shadow-2xl animate-subtle-pop select-none cursor-pointer"
        onClick={onClashComplete}
        title="Ťukni pro okamžitý přechod na 2D akci"
      >
        <div className="flex items-center justify-between text-[10.5px] gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 font-heading font-extrabold text-amber-300 uppercase tracking-wide truncate max-w-full">
              <Swords className="w-3.5 h-3.5 shrink-0" />
              {scenarioTitle}
            </span>
            {playChoiceLabel && (
              <span className="block font-mono-num text-[9px] text-sky-300 truncate">
                Styl: {playChoiceLabel}
              </span>
            )}
          </div>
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
          {showVerdict && legsWon !== undefined && (
            <span
              className={`ml-auto font-mono-num font-extrabold ${
                userWonDuel ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {legsWon}/2 {userWonDuel ? '✓' : '✕'}
            </span>
          )}
        </div>

        {/* Two stacked 1v1 rows with linked golden border & clash lunges */}
        <div className="relative space-y-2">
          <div
            className={`absolute left-[74px] top-12 bottom-12 w-[3px] rounded-full pointer-events-none transition-opacity duration-500 ${
              opponentRevealed && comboSynergyBonus > 0
                ? 'opacity-100 bg-gradient-to-b from-amber-300 via-yellow-200 to-amber-300 shadow-[0_0_12px_#fbbf24]'
                : 'opacity-25 bg-slate-600'
            }`}
          />

          {legs.map(({ ev, usedBoost, score, label }, idx) => (
            <div
              key={idx}
              className={`relative rounded-xl border p-2 transition-all duration-300 ${
                showVerdict
                  ? userWonDuel
                    ? 'border-emerald-400/50 bg-emerald-950/35'
                    : 'border-rose-400/45 bg-rose-950/30'
                  : 'border-white/10 bg-slate-900/70'
              }`}
            >
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                {/* User Card */}
                <div
                  className={`flex items-center gap-2 min-w-0 transition-all duration-300 ${
                    showImpact ? 'animate-clash-left' : ''
                  } ${showVerdict && !userWonDuel ? 'animate-clash-loser opacity-70 grayscale-[35%]' : ''}`}
                >
                  <div
                    className={`relative w-[64px] shrink-0 rounded-[9px] overflow-hidden transition-all duration-300 ${
                      showVerdict && userWonDuel
                        ? 'ring-2 ring-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.5)] scale-[1.03]'
                        : opponentRevealed && usedBoost
                        ? 'ring-2 ring-amber-400'
                        : ''
                    }`}
                  >
                    <HockeyCard
                      template={ev.slot.template}
                      instance={ev.slot.instance}
                      chemistryBonus={ev.slot.chemistryBonus}
                      size="slot"
                    />
                    {showVerdict && !userWonDuel && <CrackedIceOverlay />}
                  </div>
                  <div className="min-w-0 text-[9.5px]">
                    <span className="block font-mono-num text-[8px] font-bold text-amber-300">
                      {label}
                    </span>
                    <p className="font-heading font-bold text-white truncate">
                      {ev.slot.template.lastName}
                    </p>
                    <p className="font-mono-num text-[9px] text-sky-300 truncate">
                      {ev.stat1Code} {ev.stat1Val} · {ev.stat2Code} {ev.stat2Val}
                    </p>
                    <p className="font-mono-num font-extrabold text-sm text-amber-300 leading-tight">
                      {opponentRevealed ? score : ev.baseScore}
                    </p>
                  </div>
                </div>

                {/* Center VS + Shockwave */}
                <div className="relative flex flex-col items-center justify-center w-9">
                  {showImpact && (
                    <div className="absolute w-10 h-10 rounded-full border-2 border-amber-300 bg-amber-300/25 pointer-events-none animate-clash-shockwave" />
                  )}
                  <span className="font-mono-num text-[9.5px] font-black text-slate-300">VS</span>
                  {showVerdict && (
                    <span
                      className={`mt-0.5 rounded-full p-0.5 ${
                        userWonDuel
                          ? 'bg-emerald-500/25 text-emerald-300'
                          : 'bg-rose-500/25 text-rose-300'
                      }`}
                    >
                      {userWonDuel ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                    </span>
                  )}
                </div>

                {/* Opponent 3D Flip Card */}
                <div
                  className={`flex items-center justify-end gap-2 min-w-0 text-right transition-all duration-300 ${
                    showImpact ? 'animate-clash-right' : ''
                  } ${showVerdict && userWonDuel ? 'animate-clash-loser opacity-70 grayscale-[35%]' : ''}`}
                >
                  <div className="min-w-0 text-[9.5px]">
                    <span className="block font-mono-num text-[8px] font-bold text-rose-300">
                      SOUPEŘ
                    </span>
                    <p className="font-heading font-bold text-white truncate">
                      {opponentRevealed ? ev.opponentSlot.template.lastName : '???'}
                    </p>
                    <p className="font-mono-num text-[9px] text-rose-200 truncate">
                      {opponentRevealed
                        ? `${ev.oppStat1Code} ${ev.oppStat1Val} · ${ev.oppStat2Code} ${ev.oppStat2Val}`
                        : `${ev.oppStat1Code} · ${ev.oppStat2Code}`}
                    </p>
                    <p className="font-mono-num font-extrabold text-sm text-rose-300 leading-tight">
                      {opponentRevealed ? ev.opponentScore : '??'}
                    </p>
                  </div>
                  <div
                    className="w-[64px] aspect-[2.5/3.5] shrink-0 relative rounded-[9px]"
                    style={{ perspective: '900px' }}
                  >
                    <div
                      className={`relative w-full h-full transition-transform duration-500 ${
                        showVerdict && !userWonDuel
                          ? 'ring-2 ring-rose-400 rounded-[9px] shadow-[0_0_16px_rgba(244,63,94,0.5)]'
                          : ''
                      }`}
                      style={{
                        transformStyle: 'preserve-3d',
                        transform: opponentRevealed ? 'rotateY(180deg)' : 'rotateY(0deg)',
                      }}
                    >
                      {renderCardBack(true)}
                      <div
                        className="absolute inset-0 overflow-hidden rounded-[9px]"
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
                        {showVerdict && userWonDuel && <CrackedIceOverlay />}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Verdict & Special Tactical Effect Banner */}
        {showVerdict && (
          <div className="space-y-1.5 animate-subtle-pop">
            <div
              className={`rounded-xl border px-3 py-1.5 text-center font-heading text-xs font-extrabold tracking-wide ${
                userWonDuel
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-rose-400/60 bg-rose-500/20 text-rose-200'
              }`}
            >
              {userWonDuel
                ? `✓ KOMBO ${legsWon ?? 2}/2 — VÝHRA SOUBOJE!`
                : `✕ KOMBO ${legsWon ?? 0}/2 — SOUPEŘ ODOLAL`}
            </div>
            {specialEffectLabel && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-center font-mono-num text-[10px] font-bold text-amber-200">
                {specialEffectLabel}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ========== 1v1 SINGLE-CARD 4-STAGE CLASH ==========
  const displayedUserScore = opponentRevealed ? animatedScore1 : evaluation.baseScore;

  return (
    <div
      className="rounded-2xl border border-amber-400/40 bg-slate-950/95 p-3 space-y-2.5 shadow-2xl animate-subtle-pop select-none cursor-pointer"
      onClick={onClashComplete}
      title="Ťukni pro okamžitý přechod na 2D akci"
    >
      {/* Header */}
      <div className="flex items-center justify-between text-[10.5px] gap-2">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1 font-heading font-extrabold text-amber-300 uppercase tracking-wide truncate max-w-full">
            <Swords className="w-3.5 h-3.5 shrink-0" />
            {scenarioTitle}
          </span>
          {playChoiceLabel && (
            <span className="block font-mono-num text-[9px] text-sky-300 truncate">
              Taktika: {playChoiceLabel}
            </span>
          )}
        </div>
        <span className="font-mono-num text-[10px] text-slate-400 shrink-0">
          Přeskočit →
        </span>
      </div>

      {/* Cards Row */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        {/* User Card */}
        <div
          className={`flex flex-col items-center gap-1.5 min-w-0 transition-all duration-300 ${
            showImpact ? 'animate-clash-left' : ''
          } ${showVerdict && !userWonDuel ? 'animate-clash-loser opacity-70 grayscale-[35%]' : ''}`}
        >
          <div
            className={`relative w-[124px] sm:w-[134px] rounded-[12px] overflow-hidden transition-all duration-300 ${
              showVerdict && userWonDuel
                ? 'scale-[1.05] ring-2 ring-emerald-400 shadow-[0_0_26px_rgba(16,185,129,0.55)]'
                : opponentRevealed && usedCardToken
                ? 'scale-[1.03] ring-2 ring-amber-400 shadow-[0_0_22px_rgba(251,191,36,0.45)]'
                : ''
            }`}
          >
            <HockeyCard
              template={evaluation.slot.template}
              instance={evaluation.slot.instance}
              chemistryBonus={evaluation.slot.chemistryBonus}
              size="grid"
            />
            {showVerdict && userWonDuel && (
              <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-55 foil-sheen-legend z-20" />
            )}
            {showVerdict && !userWonDuel && <CrackedIceOverlay />}
            {opponentRevealed && usedCardToken && !showVerdict && (
              <div className="absolute inset-x-1 bottom-1.5 z-30 rounded-md bg-slate-950/90 border border-amber-400/80 px-1.5 py-0.5 text-center shadow-lg animate-subtle-pop pointer-events-none">
                <span className="inline-flex items-center gap-0.5 font-mono-num text-[9px] font-extrabold text-amber-300">
                  <Sparkles className="w-2.5 h-2.5" />
                  {evaluation.abilityName ? `${evaluation.abilityName} ` : 'Boost '}
                  +{evaluation.abilityBoost + evaluation.spotlightCardBonus}
                </span>
              </div>
            )}
            {showVerdict && (
              <div
                className={`absolute inset-x-1 bottom-1.5 z-30 rounded-md border px-1.5 py-0.5 text-center shadow-lg animate-subtle-pop pointer-events-none ${
                  userWonDuel
                    ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                    : 'bg-rose-950/90 border-rose-400 text-rose-200'
                }`}
              >
                <span className="font-mono-num text-[8.5px] font-extrabold tracking-wide">
                  {userWonDuel ? '✓ VÍTĚZ SOUBOJE' : '✕ PŘETLAČEN'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 border border-white/10 px-2.5 py-0.5 text-[10.5px]">
            <span className="text-slate-400 font-mono-num">SKÓRE</span>
            <span
              className={`font-mono-num font-extrabold text-sm ${
                showVerdict
                  ? userWonDuel
                    ? 'text-emerald-300'
                    : 'text-rose-300'
                  : opponentRevealed && evaluation.finalUserScore > evaluation.baseScore
                  ? 'text-amber-300'
                  : 'text-white'
              }`}
            >
              {displayedUserScore}
            </span>
          </div>
        </div>

        {/* Center VS Badge + Shockwave */}
        <div className="relative flex flex-col items-center justify-center gap-1.5 px-0.5">
          {showImpact && (
            <div className="absolute w-14 h-14 rounded-full border-4 border-amber-300 bg-amber-300/25 pointer-events-none animate-clash-shockwave" />
          )}
          <div
            className={`relative z-10 w-9 h-9 rounded-full font-heading font-black text-xs flex items-center justify-center shadow-lg transition-all duration-300 ${
              showVerdict
                ? userWonDuel
                  ? 'bg-emerald-400 text-slate-950 scale-110'
                  : 'bg-rose-500 text-white scale-110'
                : 'bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950'
            }`}
          >
            {showVerdict ? (userWonDuel ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />) : 'VS'}
          </div>
        </div>

        {/* Opponent 3D Flip Card */}
        <div
          className={`flex flex-col items-center gap-1.5 min-w-0 transition-all duration-300 ${
            showImpact ? 'animate-clash-right' : ''
          } ${showVerdict && userWonDuel ? 'animate-clash-loser opacity-70 grayscale-[35%]' : ''}`}
        >
          <div
            className="w-[124px] sm:w-[134px] aspect-[2.5/3.5]"
            style={{ perspective: '1000px' }}
          >
            <div
              className={`relative w-full h-full transition-transform duration-500 rounded-[12px] ${
                showVerdict && !userWonDuel
                  ? 'scale-[1.05] ring-2 ring-rose-400 shadow-[0_0_24px_rgba(244,63,94,0.5)]'
                  : ''
              }`}
              style={{
                transformStyle: 'preserve-3d',
                transform: opponentRevealed ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}
            >
              {renderCardBack(false)}
              <div
                className="absolute inset-0 overflow-hidden rounded-[12px]"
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
                {showVerdict && userWonDuel && <CrackedIceOverlay />}
                {showVerdict && (
                  <div
                    className={`absolute inset-x-1 bottom-1.5 z-30 rounded-md border px-1.5 py-0.5 text-center shadow-lg animate-subtle-pop pointer-events-none ${
                      !userWonDuel
                        ? 'bg-rose-950/90 border-rose-400 text-rose-200'
                        : 'bg-slate-950/90 border-slate-500 text-slate-300'
                    }`}
                  >
                    <span className="font-mono-num text-[8.5px] font-extrabold tracking-wide">
                      {!userWonDuel ? '✓ VÍTĚZ SOUBOJE' : '✕ PŘETLAČEN'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900 border border-white/10 px-2.5 py-0.5 text-[10.5px]">
            <span className="text-slate-400 font-mono-num">SKÓRE</span>
            <span className="font-mono-num font-extrabold text-sm text-rose-300">
              {opponentRevealed ? evaluation.opponentScore : '??'}
            </span>
          </div>
        </div>
      </div>

      {/* Head-to-Head Attribute Bars + Modifier Chips */}
      <div className="rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 space-y-2">
        <AttributeCompareBar
          uCode={evaluation.stat1Code}
          uVal={evaluation.stat1Val}
          oCode={evaluation.oppStat1Code}
          oVal={evaluation.oppStat1Val}
          revealed={opponentRevealed}
        />
        <AttributeCompareBar
          uCode={evaluation.stat2Code}
          uVal={evaluation.stat2Val}
          oCode={evaluation.oppStat2Code}
          oVal={evaluation.oppStat2Val}
          revealed={opponentRevealed}
        />
        {opponentRevealed && renderModifierChips(evaluation)}
      </div>

      {/* Special Effect Banner on Verdict */}
      {showVerdict && specialEffectLabel && (
        <div className="rounded-xl border border-amber-400/60 bg-amber-500/20 px-3 py-1.5 text-center font-mono-num text-[10.5px] font-bold text-amber-200 animate-subtle-pop">
          {specialEffectLabel}
        </div>
      )}
    </div>
  );
};
