import React from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronRight,
  Crosshair,
  Eye,
  Link2,
  Sparkles,
  Timer,
  Zap,
} from 'lucide-react';
import { ROLE_SHORT_CS } from '../../types/game';
import { audio } from '../../audio/audioEngine';
import { MatchRosterSlot } from '../../engine/matchEngine';
import { Continuous2DMatchEngine } from '../../engine/sim2d/hockeyAiFsm';
import {
  ActiveContextualSituation,
  EvaluatedContextualOption,
} from '../../engine/sim2d/contextualDecisions';
import { HockeyCard } from '../card/HockeyCard';
import { SituationMiniRinkPreview } from './SituationMiniRinkPreview';

interface TacticalDecisionOverlayProps {
  engine: Continuous2DMatchEngine;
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
  engine,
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
        <div className="flex items-center justify-between font-mono-num text-[9px] sm:text-[9.5px] leading-none">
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
    <div className="pointer-events-auto absolute inset-0 z-30 p-1.5 sm:p-2.5 lg:p-4 flex items-center justify-center bg-slate-950/60 backdrop-blur-[3px] animate-subtle-pop">
      <div className="w-full max-w-[1360px] h-full max-h-[860px] rounded-2xl border border-amber-400/55 bg-slate-950/95 shadow-2xl flex flex-col overflow-hidden">
        {/* Header (shrink-0) */}
        <div className="shrink-0 px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-gradient-to-r from-slate-900 via-slate-900/90 to-slate-950 border-b border-white/10 flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <span
              className={`shrink-0 inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono-num text-[8.5px] sm:text-[9px] font-extrabold ${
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
            <h3 className="font-heading text-xs sm:text-sm font-extrabold text-white truncate">
              {situation.title}
            </h3>
            <span className="shrink-0 rounded bg-slate-800 border border-white/15 px-1.5 py-0.5 font-mono-num text-[8.5px] font-bold text-slate-200">
              {situation.strengthBadge}
            </span>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 rounded bg-rose-500/18 border border-rose-400/40 px-1.5 py-0.5 font-mono-num text-[8.5px] font-bold text-rose-200">
              Silný {situation.opponentInsight.strongStat.code} {situation.opponentInsight.strongStat.val}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded bg-emerald-500/18 border border-emerald-400/40 px-1.5 py-0.5 font-mono-num text-[8.5px] font-bold text-emerald-200">
              <Eye className="w-2.5 h-2.5" />
              Slabý {situation.opponentInsight.weakStat.code} {situation.opponentInsight.weakStat.val}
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

        {/* Body — Full-Viewport Responsive No-Scroll 2-Pane Grid */}
        <div className="flex-1 min-h-0 p-2 sm:p-3 grid grid-cols-1 md:grid-cols-12 max-md:landscape:grid-cols-12 gap-2 sm:gap-3 overflow-hidden">
          {/* LEFT / TOP PANE: Stopped-Ice Mini Window + Scouting + Card Duel Comparison */}
          <div className="md:col-span-5 lg:col-span-6 max-md:landscape:col-span-5 flex flex-col gap-1.5 sm:gap-2 min-h-0 flex-1 overflow-hidden">
            {/* Stopped Situation Mini-Rink Canvas */}
            <div className="flex-1 min-h-[108px] overflow-hidden">
              <SituationMiniRinkPreview
                engine={engine}
                situation={situation}
                selectedOptionId={activeOption.id}
                boostArmed={effectiveBoost}
              />
            </div>

            {/* Compact Scouting Read Strip */}
            <div className="shrink-0 rounded-xl border border-sky-400/30 bg-sky-950/40 px-2.5 py-1.5 text-[9.5px] sm:text-[10.5px] leading-snug">
              <span className="font-bold text-sky-200">
                Čtení hry ({situation.opponentInsight.postureTitle}):{' '}
              </span>
              <span className="text-slate-200">{situation.subtitle}</span>
            </div>

            {/* Duel Card & Attribute Comparison Strip */}
            <div className="shrink-0 rounded-xl border border-white/10 bg-slate-900/85 p-1.5 sm:p-2 grid grid-cols-[auto_1fr_auto] items-center gap-2 sm:gap-2.5">
              {/* User Active Card */}
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <div
                  className={`relative w-[44px] sm:w-[58px] shrink-0 rounded-[8px] cursor-pointer transition ${
                    effectiveBoost ? 'ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.45)]' : ''
                  }`}
                  onClick={() => {
                    audio.playCardFlip();
                    onInspectCard(activeOption.actorSlot);
                  }}
                  title="Klikni pro detail všech atributů karty"
                >
                  <HockeyCard
                    template={activeOption.actorSlot.template}
                    instance={activeOption.actorSlot.instance}
                    chemistryBonus={activeOption.actorSlot.chemistryBonus}
                    size="slot"
                  />
                  <span className="absolute top-0.5 left-0.5 z-20 w-3.5 h-3.5 rounded-full bg-slate-950/85 border border-white/30 text-[8px] text-white flex items-center justify-center">
                    ↻
                  </span>
                </div>
                <div className="hidden lg:block min-w-0">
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
                    <span className="mt-0.5 flex items-center gap-0.5 font-mono-num text-[8px] text-cyan-300 font-bold truncate">
                      <Link2 className="w-2.5 h-2.5 shrink-0" />#{activeOption.targetTeammateSlot.template.number}{' '}
                      {activeOption.targetTeammateSlot.template.lastName}
                    </span>
                  )}
                </div>
              </div>

              {/* Center Contested Attribute Bars */}
              <div className="space-y-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono-num text-[10px] sm:text-[11px] font-extrabold text-amber-300">
                    {displayedUserScore}
                  </span>
                  <span
                    className={`rounded border px-1.5 py-[1px] font-mono-num text-[7.5px] sm:text-[8px] font-extrabold ${tierTone.cls}`}
                  >
                    {tierTone.label}
                  </span>
                  <span className="font-mono-num text-[10px] sm:text-[11px] font-extrabold text-rose-300">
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

                <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5 font-mono-num text-[7.5px] sm:text-[8px]">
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
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                <div className="hidden lg:block text-right min-w-0">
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
                  className="relative w-[44px] sm:w-[58px] shrink-0 rounded-[8px] cursor-pointer"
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
                  <span className="absolute top-0.5 right-0.5 z-20 w-3.5 h-3.5 rounded-full bg-slate-950/85 border border-white/30 text-[8px] text-white flex items-center justify-center">
                    ↻
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT / BOTTOM PANE: 2–3 Full-Width Tactical Options + Action Footer */}
          <div className="md:col-span-7 lg:col-span-6 max-md:landscape:col-span-7 flex flex-col justify-between gap-1.5 sm:gap-2 min-h-0 overflow-hidden">
            {/* Options Stack */}
            <div
              className={`flex-1 min-h-0 grid gap-1.5 sm:gap-2 ${
                situation.options.length === 2 ? 'grid-rows-2' : 'grid-rows-3'
              }`}
            >
              {situation.options.map((opt) => {
                const isSelected = opt.id === activeOption.id;
                const roleBadge = opt.leadsToPhase2
                  ? { label: '🔗 2. fáze', cls: 'bg-cyan-500/22 border border-cyan-400/50 text-cyan-200' }
                  : opt.riskWarning || opt.id.includes('DRIVE') || opt.id.includes('POKE')
                  ? { label: '⚡ Riziko / PP', cls: 'bg-amber-500/20 border border-amber-400/45 text-amber-200' }
                  : situation.roleMode === 'USER_ATTACK'
                  ? { label: '💥 Zakončení', cls: 'bg-sky-500/20 border border-sky-400/45 text-sky-200' }
                  : { label: '🛡️ Obrana', cls: 'bg-slate-800 border border-white/15 text-slate-200' };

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
                    className={`relative rounded-xl border px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-left flex flex-col justify-center gap-0.5 sm:gap-1 min-h-0 overflow-hidden transition-all ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500/16 shadow-[0_0_22px_rgba(251,191,36,0.2)]'
                        : 'border-white/12 bg-slate-900/75 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-[1px] font-mono-num text-[7.5px] sm:text-[8.5px] font-extrabold ${roleBadge.cls}`}
                      >
                        {roleBadge.label}
                      </span>
                      <span className="font-mono-num text-[8px] sm:text-[9px] text-slate-300 truncate">
                        <strong className="text-sky-300">
                          {opt.userStats[0].code} {opt.userStats[0].val} + {opt.userStats[1].code}{' '}
                          {opt.userStats[1].val}
                        </strong>{' '}
                        <span className="text-slate-500">vs</span>{' '}
                        <strong className="text-rose-300">
                          {opt.oppStats[0].code} {opt.oppStats[0].val} + {opt.oppStats[1].code}{' '}
                          {opt.oppStats[1].val}
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`font-heading text-xs sm:text-[14px] font-extrabold leading-tight truncate ${
                          isSelected ? 'text-amber-200' : 'text-white'
                        }`}
                      >
                        {opt.label}
                      </p>
                      {isSelected && (
                        <span className="hidden sm:inline-flex shrink-0 items-center text-[8.5px] font-mono-num font-bold text-amber-300">
                          Klikni znovu →
                        </span>
                      )}
                    </div>

                    <p className="text-[9px] sm:text-[10.5px] text-slate-300 leading-snug line-clamp-1 sm:line-clamp-2">
                      {opt.geometryNote}
                      {opt.synergyLabel ? ` · 🔗 ${opt.synergyLabel}` : ''}
                      {opt.description ? ` — ${opt.description}` : ''}
                    </p>

                    {opt.riskWarning && (
                      <p className="inline-flex items-center gap-1 text-[8px] sm:text-[9px] font-bold text-rose-300 truncate">
                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        {opt.riskWarning}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Action Footer (shrink-0) */}
            <div className="shrink-0 grid grid-cols-[auto_1fr_auto] items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={boostTokensLeft <= 0}
                onClick={() => {
                  audio.playConfirm();
                  onToggleBoost();
                }}
                className={`px-2.5 sm:px-3.5 py-2 sm:py-2.5 rounded-xl border font-mono-num text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 transition disabled:opacity-40 disabled:cursor-not-allowed ${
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
                className="t-btn-primary py-2 sm:py-2.5 px-3 rounded-xl font-heading text-xs sm:text-[13.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg min-w-0"
              >
                {effectiveBoost ? (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">Provést: {activeOption.label}</span>
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onAutoResolve}
                className="px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 text-slate-200 font-heading text-[10.5px] sm:text-[11.5px] font-bold inline-flex items-center gap-1 transition"
                title="Nechat trenérskou AI vybrat optimální řešení"
              >
                <Bot className="w-3.5 h-3.5 text-sky-300" />
                <span className="hidden sm:inline">AI tah</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
