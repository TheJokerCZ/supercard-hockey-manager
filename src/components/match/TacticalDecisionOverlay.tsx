import React from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  Crosshair,
  Eye,
  Link2,
  Sparkles,
  Target,
  Timer,
  Zap,
} from 'lucide-react';
import { ROLE_SHORT_CS } from '../../types/game';
import { audio } from '../../audio/audioEngine';
import { MatchRosterSlot } from '../../engine/matchEngine';
import {
  ActiveContextualSituation,
  EvaluatedContextualOption,
} from '../../engine/sim2d/contextualDecisions';
import { HockeyCard } from '../card/HockeyCard';

interface TacticalDecisionOverlayProps {
  situation: ActiveContextualSituation;
  selectedOptionId: string;
  boostArmed: boolean;
  boostTokensLeft: number;
  boostTokensMax: number;
  canUseTimeout: boolean;
  onSelectOption: (optionId: string) => void;
  onToggleBoost: () => void;
  onConfirmOption: (optionId: string, useBoost: boolean) => void;
  onAutoResolve: () => void;
  onUseTimeout: () => void;
  onInspectCard: (slot: MatchRosterSlot) => void;
}

export const TacticalDecisionOverlay: React.FC<TacticalDecisionOverlayProps> = ({
  situation,
  selectedOptionId,
  boostArmed,
  boostTokensLeft,
  boostTokensMax,
  canUseTimeout,
  onSelectOption,
  onToggleBoost,
  onConfirmOption,
  onAutoResolve,
  onUseTimeout,
  onInspectCard,
}) => {
  const activeOption: EvaluatedContextualOption =
    situation.options.find((o) => o.id === selectedOptionId) ?? situation.options[0];

  const effectiveBoost = boostArmed && boostTokensLeft > 0;
  const displayedUserScore =
    activeOption.finalUserScoreNoBoost +
    (effectiveBoost ? activeOption.abilityPotentialBoost : 0);
  const displayedWinProb = effectiveBoost
    ? activeOption.boostedWinProbPct
    : activeOption.winProbPct;

  const scoreDiff = displayedUserScore - activeOption.finalOppScore;
  const tierTone =
    scoreDiff >= 3
      ? { label: 'VÝHODA', cls: 'bg-emerald-500/22 border-emerald-400/55 text-emerald-200' }
      : scoreDiff <= -3
      ? { label: 'TĚŽKÝ SOUBOJ', cls: 'bg-rose-500/22 border-rose-400/55 text-rose-200' }
      : { label: 'VYROVNANÉ', cls: 'bg-amber-500/22 border-amber-400/55 text-amber-200' };

  const renderStatBar = (
    uCode: string,
    uVal: number,
    oCode: string,
    oVal: number
  ) => {
    const total = Math.max(1, uVal + oVal);
    const uPct = Math.round((uVal / total) * 100);
    const uLeads = uVal >= oVal;
    return (
      <div className="space-y-0.5">
        <div className="flex items-center justify-between font-mono-num text-[9.5px] leading-none">
          <span className={uLeads ? 'text-emerald-300 font-extrabold' : 'text-slate-200 font-bold'}>
            {uCode} {uVal}
          </span>
          <span className={!uLeads ? 'text-rose-300 font-extrabold' : 'text-slate-300 font-bold'}>
            {oCode} {oVal}
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-rose-500/30 overflow-hidden flex">
          <div
            className="h-full rounded-full transition-all duration-300"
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

  return (
    <div className="pointer-events-auto w-full max-w-[760px] mx-auto px-2 sm:px-3 pb-1.5 animate-subtle-pop">
      <div className="rounded-2xl border border-amber-400/55 bg-slate-950/88 backdrop-blur-md shadow-[0_-12px_48px_rgba(0,0,0,0.8)] overflow-hidden">
        {/* Top Situation Context & Scouting Header */}
        <div className="px-3 py-1.5 bg-gradient-to-r from-slate-900/95 via-slate-900/80 to-slate-950/95 border-b border-white/10 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[8.5px] font-extrabold ${
                situation.phase === 2
                  ? 'bg-cyan-500/25 border border-cyan-400/60 text-cyan-200'
                  : situation.roleMode === 'USER_ATTACK'
                  ? 'bg-emerald-500/22 border border-emerald-400/50 text-emerald-200'
                  : situation.roleMode === 'USER_GOALIE'
                  ? 'bg-amber-500/25 border border-amber-400/50 text-amber-200'
                  : 'bg-sky-500/22 border border-sky-400/50 text-sky-200'
              }`}
            >
              {situation.phase === 2
                ? '🔗 2. FÁZE AKCE'
                : situation.roleMode === 'USER_ATTACK'
                ? 'ÚTOČNÁ SITUACE'
                : situation.roleMode === 'USER_GOALIE'
                ? 'ZÁKROK BRANKÁŘE'
                : 'OBRANNÉ ČTENÍ'}
            </span>
            <h3 className="font-heading text-xs sm:text-[13px] font-extrabold text-white truncate">
              {situation.title}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-sky-500/15 border border-sky-400/40 px-2 py-0.5 font-mono-num text-[8.5px] text-sky-200">
              <Eye className="w-2.5 h-2.5" />
              Slabina soupeře: <strong>{situation.opponentInsight.weakStat.code} {situation.opponentInsight.weakStat.val}</strong>
            </span>
            {canUseTimeout && (
              <button
                type="button"
                onClick={onUseTimeout}
                className="inline-flex items-center gap-0.5 rounded-full border border-sky-400/45 bg-sky-500/15 hover:bg-sky-500/25 px-2 py-0.5 font-mono-num text-[8.5px] font-bold text-sky-200 transition"
                title="Oddechový čas (+28 % staminy všem formacím)"
              >
                <Timer className="w-2.5 h-2.5" /> TO
              </button>
            )}
          </div>
        </div>

        <div className="p-2.5 space-y-2 max-h-[54dvh] overflow-y-auto">
          {/* Scouting Read Banner */}
          <div className="rounded-xl border border-sky-400/30 bg-sky-950/40 px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5 text-[9.5px]">
            <div className="min-w-0 flex-1">
              <span className="font-bold text-sky-200">
                Čtení hry ({situation.opponentInsight.postureTitle}):{' '}
              </span>
              <span className="text-slate-200">{situation.subtitle}</span>
            </div>
            <div className="flex items-center gap-1 font-mono-num text-[8.5px] shrink-0">
              <span className="rounded bg-rose-500/20 border border-rose-400/45 px-1.5 py-[1px] text-rose-200 font-bold">
                Silný {situation.opponentInsight.strongStat.code} {situation.opponentInsight.strongStat.val}
              </span>
              <span className="rounded bg-emerald-500/20 border border-emerald-400/45 px-1.5 py-[1px] text-emerald-200 font-bold">
                Slabý {situation.opponentInsight.weakStat.code} {situation.opponentInsight.weakStat.val}
              </span>
            </div>
          </div>

          {/* 2-3 Contextual Options Grid */}
          <div
            className={`grid gap-1.5 ${
              situation.options.length === 2 ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'
            }`}
          >
            {situation.options.map((opt) => {
              const isSelected = opt.id === activeOption.id;
              const prob = effectiveBoost ? opt.boostedWinProbPct : opt.winProbPct;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onMouseEnter={() => {
                    if (opt.id !== activeOption.id) onSelectOption(opt.id);
                  }}
                  onClick={() => {
                    audio.playConfirm();
                    if (isSelected) {
                      onConfirmOption(opt.id, effectiveBoost);
                    } else {
                      onSelectOption(opt.id);
                    }
                  }}
                  className={`relative rounded-xl border p-2 text-left transition-all ${
                    isSelected
                      ? 'border-amber-400 bg-amber-500/18 shadow-[0_0_20px_rgba(251,191,36,0.22)]'
                      : 'border-white/12 bg-slate-900/75 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-0.5">
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1 py-[1px] font-mono-num text-[7.5px] font-extrabold ${
                        opt.exploitsWeakness
                          ? 'bg-emerald-500/25 border border-emerald-400/50 text-emerald-200'
                          : opt.leadsToPhase2
                          ? 'bg-cyan-500/22 border border-cyan-400/50 text-cyan-200'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {opt.exploitsWeakness && <Target className="w-2.5 h-2.5" />}
                      {opt.shortTag}
                    </span>
                    <span
                      className={`font-mono-num text-[10.5px] font-extrabold ${
                        prob >= 62
                          ? 'text-emerald-300'
                          : prob >= 45
                          ? 'text-amber-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {prob} %
                    </span>
                  </div>

                  <p
                    className={`font-heading text-[11.5px] font-extrabold leading-tight ${
                      isSelected ? 'text-amber-200' : 'text-white'
                    }`}
                  >
                    {opt.label}
                  </p>

                  <div className="mt-1 flex items-center justify-between gap-1 font-mono-num text-[8.5px]">
                    <span className="text-sky-300 font-bold">
                      {opt.userStats[0].code} {opt.userStats[0].val} + {opt.userStats[1].code}{' '}
                      {opt.userStats[1].val}
                    </span>
                    <span className="text-slate-400">vs</span>
                    <span className="text-rose-300 font-bold">
                      {opt.oppStats[0].code} {opt.oppStats[0].val}
                    </span>
                  </div>

                  <p className="mt-0.5 text-[8.5px] text-slate-300 leading-snug line-clamp-2">
                    {opt.geometryNote}
                    {opt.synergyLabel ? ` · 🔗 ${opt.synergyLabel}` : ''}
                  </p>

                  {opt.riskWarning && (
                    <p className="mt-0.5 inline-flex items-center gap-0.5 text-[8px] font-bold text-rose-300">
                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                      {opt.riskWarning}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Duel Card Comparison Strip */}
          <div className="rounded-xl border border-white/10 bg-slate-900/85 p-2 grid grid-cols-[auto_1fr_auto] items-center gap-2.5">
            {/* User Active Card */}
            <div className="flex items-center gap-2">
              <div
                className={`relative w-[56px] sm:w-[64px] shrink-0 rounded-[8px] cursor-pointer transition ${
                  effectiveBoost ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)]' : ''
                }`}
                onClick={() => {
                  audio.playCardFlip();
                  onInspectCard(activeOption.actorSlot);
                }}
                title="Klikni pro detail všech 24/18 sub-atributů karty"
              >
                <HockeyCard
                  template={activeOption.actorSlot.template}
                  instance={activeOption.actorSlot.instance}
                  chemistryBonus={activeOption.actorSlot.chemistryBonus}
                  size="slot"
                />
                <span className="absolute top-0.5 left-0.5 z-20 w-4 h-4 rounded-full bg-slate-950/85 border border-white/30 text-[9px] text-white flex items-center justify-center">
                  ↻
                </span>
              </div>

              <div className="hidden sm:block min-w-0">
                <span className="font-mono-num text-[8px] text-amber-300 font-bold block">
                  TVŮJ AKTÉR · {activeOption.actorStamina}% STA
                </span>
                <p className="font-heading text-xs font-extrabold text-white truncate max-w-[115px]">
                  #{activeOption.actorSlot.template.number} {activeOption.actorSlot.template.lastName}
                </p>
                <span className="font-mono-num text-[8.5px] text-slate-300">
                  {activeOption.actorSlot.assignedSlot} · {ROLE_SHORT_CS[activeOption.actorSlot.template.role]}
                </span>
                {activeOption.targetTeammateSlot && (
                  <span className="mt-0.5 flex items-center gap-0.5 font-mono-num text-[8px] text-cyan-300 font-bold">
                    <Link2 className="w-2.5 h-2.5" />+ #{activeOption.targetTeammateSlot.template.number}{' '}
                    {activeOption.targetTeammateSlot.template.lastName}
                  </span>
                )}
              </div>
            </div>

            {/* Center Attribute Bars & Modifiers */}
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-num text-[10px] font-extrabold text-amber-300">
                  {displayedUserScore}
                </span>
                <span
                  className={`rounded border px-1.5 py-[1px] font-mono-num text-[8px] font-extrabold ${tierTone.cls}`}
                >
                  {tierTone.label} · {displayedWinProb} %
                </span>
                <span className="font-mono-num text-[10px] font-extrabold text-rose-300">
                  {activeOption.finalOppScore}
                </span>
              </div>

              {renderStatBar(
                activeOption.userStats[0].code,
                activeOption.userStats[0].val,
                activeOption.oppStats[0].code,
                activeOption.oppStats[0].val
              )}
              {renderStatBar(
                activeOption.userStats[1].code,
                activeOption.userStats[1].val,
                activeOption.oppStats[1].code,
                activeOption.oppStats[1].val
              )}

              <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5 font-mono-num text-[8px]">
                {activeOption.asymmetryBonus !== 0 && (
                  <span
                    className={`rounded px-1 py-[1px] font-bold ${
                      activeOption.asymmetryBonus > 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    Čtení {activeOption.asymmetryBonus > 0 ? `+${activeOption.asymmetryBonus}` : activeOption.asymmetryBonus}
                  </span>
                )}
                {activeOption.geometryBonus !== 0 && (
                  <span
                    className={`rounded px-1 py-[1px] font-bold ${
                      activeOption.geometryBonus > 0
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    Pozice {activeOption.geometryBonus > 0 ? `+${activeOption.geometryBonus}` : activeOption.geometryBonus}
                  </span>
                )}
                {activeOption.synergyBonus > 0 && (
                  <span className="rounded px-1 py-[1px] bg-amber-500/20 text-amber-200 font-bold">
                    Synergie +{activeOption.synergyBonus}
                  </span>
                )}
                {effectiveBoost && (
                  <span className="rounded px-1 py-[1px] bg-yellow-400/25 text-yellow-200 font-extrabold">
                    ⚡ {activeOption.abilityName ?? 'Boost'} +{activeOption.abilityPotentialBoost}
                  </span>
                )}
              </div>
            </div>

            {/* Contesting Opponent Card */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right min-w-0">
                <span className="font-mono-num text-[8px] text-rose-300 font-bold block">
                  SOUPEŘ · {activeOption.opponentStamina}% STA
                </span>
                <p className="font-heading text-xs font-extrabold text-white truncate max-w-[115px]">
                  #{activeOption.opponentSlot.template.number} {activeOption.opponentSlot.template.lastName}
                </p>
                <span className="font-mono-num text-[8.5px] text-slate-300">
                  {activeOption.opponentSlot.assignedSlot} · {ROLE_SHORT_CS[activeOption.opponentSlot.template.role]}
                </span>
              </div>

              <div
                className="relative w-[56px] sm:w-[64px] shrink-0 rounded-[8px] cursor-pointer"
                onClick={() => {
                  audio.playCardFlip();
                  onInspectCard(activeOption.opponentSlot);
                }}
                title="Klikni pro detail atributů soupeře"
              >
                <HockeyCard
                  template={activeOption.opponentSlot.template}
                  instance={activeOption.opponentSlot.instance}
                  chemistryBonus={activeOption.opponentSlot.chemistryBonus}
                  size="slot"
                />
                <span className="absolute top-0.5 right-0.5 z-20 w-4 h-4 rounded-full bg-slate-950/85 border border-white/30 text-[9px] text-white flex items-center justify-center">
                  ↻
                </span>
              </div>
            </div>
          </div>

          {/* Action Footer: Boost Toggle + Primary Execute CTA + AI Quick Button */}
          <div className="grid grid-cols-[auto_1fr_auto] items-center gap-1.5 pt-0.5">
            <button
              type="button"
              disabled={boostTokensLeft <= 0}
              onClick={() => {
                audio.playConfirm();
                onToggleBoost();
              }}
              className={`px-2.5 py-2 rounded-xl border font-mono-num text-[10.5px] font-extrabold inline-flex items-center gap-1 transition disabled:opacity-40 disabled:cursor-not-allowed ${
                effectiveBoost
                  ? 'border-amber-300 bg-amber-400 text-slate-950 shadow-[0_0_18px_rgba(251,191,36,0.5)]'
                  : 'border-amber-400/45 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
              }`}
              title="Zapnout Boost token a aktivovat speciální schopnost karty"
            >
              <Zap className="w-3.5 h-3.5" />
              Boost ({boostTokensLeft}/{boostTokensMax})
            </button>

            <button
              type="button"
              onClick={() => {
                audio.playConfirm();
                onConfirmOption(activeOption.id, effectiveBoost);
              }}
              className="t-btn-primary py-2 px-3 rounded-xl font-heading text-xs sm:text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg"
            >
              {effectiveBoost ? (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                Provést: {activeOption.label} ({displayedWinProb} %)
              </span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onAutoResolve}
              className="px-2.5 py-2 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 text-slate-200 font-heading text-[11px] font-bold inline-flex items-center gap-1 transition"
              title="Nechat trenérskou AI vybrat optimální řešení"
            >
              <Bot className="w-3.5 h-3.5 text-sky-300" />
              <span className="hidden sm:inline">AI tah</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
