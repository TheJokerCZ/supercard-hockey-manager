import React, { useMemo, useState } from 'react';
import { Sparkles, Wand2, X } from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  UserClubProfile,
} from '../../types/game';
import { getPlayerById } from '../../data/players';
import {
  calculateLineChemistry,
  getActiveInstanceIds,
  getEffectiveCardStats,
  getLineCards,
} from '../../engine/cardMath';
import { SlotTarget } from '../../store/useGameStore';
import { useDesignTheme } from '../../themes/ThemeContext';
import { HockeyCard } from '../card/HockeyCard';
import { sound } from '../../utils/sound';

interface LineupScreenProps {
  profile: UserClubProfile;
  onAssignSlot: (target: SlotTarget, instanceId: string) => void;
  onAutoOptimize: () => void;
}

type LineTab = 1 | 2 | 3 | 4 | 'G';

const SLOT_LABEL: Record<string, string> = {
  lw: 'LW',
  c: 'C',
  rw: 'RW',
  ld: 'LD',
  rd: 'RD',
  starter: '1. brankář',
  backup: '2. brankář',
};

export const LineupScreen: React.FC<LineupScreenProps> = ({
  profile,
  onAssignSlot,
  onAutoOptimize,
}) => {
  const { themeId } = useDesignTheme();
  const [activeTab, setActiveTab] = useState<LineTab>(1);
  const [pickerTarget, setPickerTarget] = useState<SlotTarget | null>(null);

  const byId = useMemo(
    () => new Map(profile.collection.map((i) => [i.instanceId, i])),
    [profile.collection]
  );
  const activeIds = useMemo(() => getActiveInstanceIds(profile), [profile]);

  const currentLine =
    typeof activeTab === 'number' ? profile.lines[activeTab - 1] : null;

  const lineCards = useMemo(() => {
    if (!currentLine) return [];
    return getLineCards(profile, currentLine);
  }, [profile, currentLine]);

  const chemistry = useMemo(
    () => calculateLineChemistry(lineCards.map((e) => e.template)),
    [lineCards]
  );

  const darkRink =
    themeId === 'pil-broadcast' ||
    themeId === 'slate-command' ||
    themeId === 'ice-bento';

  const renderSlotCard = (
    label: string,
    instanceId: string | null | undefined,
    target: SlotTarget
  ) => {
    const inst = instanceId ? byId.get(instanceId) : undefined;
    const tpl = inst ? getPlayerById(inst.templateId) : undefined;
    const eff = tpl && inst ? getEffectiveCardStats(tpl, inst) : undefined;
    const bonus = tpl ? chemistry.cardBonuses[tpl.id] ?? 0 : 0;
    const isCenterSlot = target.kind === 'LINE' && target.slot === 'c';
    const centerVha = isCenterSlot && eff?.skaterSubStats ? eff.skaterSubStats.vha : null;

    return (
      <div className="flex flex-col items-center gap-1 min-w-0">
        <div className="flex items-center gap-1">
          <span className={`font-mono-num text-[9.5px] font-bold ${darkRink ? 'text-slate-300' : 'text-slate-600'}`}>
            {label}
          </span>
          {centerVha !== null && (
            <span
              className={`rounded px-1 py-[1px] font-mono-num text-[8.5px] font-bold leading-none ${
                centerVha >= 84
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                  : centerVha < 72
                  ? 'bg-amber-500/25 text-amber-300 border border-amber-400/40'
                  : darkRink
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-slate-200 text-slate-700'
              }`}
              title="Hodnocení na vhazování (VHA)"
            >
              VHA {centerVha}
            </span>
          )}
        </div>
        {tpl && inst ? (
          <HockeyCard
            template={tpl}
            instance={inst}
            size="slot"
            chemistryBonus={bonus}
            onClick={() => setPickerTarget(target)}
          />
        ) : (
          <button
            onClick={() => {
              sound.playClick();
              setPickerTarget(target);
            }}
            className={`w-full aspect-[3/3.9] rounded-xl border-2 border-dashed flex flex-col items-center justify-center transition ${
              darkRink
                ? 'border-slate-600 bg-slate-800/40 text-slate-400'
                : 'border-slate-300 bg-white/60 text-slate-500'
            }`}
          >
            <span className="text-lg font-bold leading-none">+</span>
            <span className="text-[9px] font-semibold mt-0.5">Vybrat</span>
          </button>
        )}
      </div>
    );
  };

  const pickerCandidates = useMemo(() => {
    if (!pickerTarget) return [];
    const wantPos =
      pickerTarget.kind === 'GOALIE'
        ? 'G'
        : pickerTarget.slot === 'ld' || pickerTarget.slot === 'rd'
        ? 'D'
        : 'F';

    const list: Array<{
      instance: OwnedCardInstance;
      template: PlayerTemplate;
      ovr: number;
      vha: number;
      tec: number;
      blk: number;
      inUse: boolean;
      naturalMatch: boolean;
    }> = [];

    const wantSlotUpper =
      pickerTarget.kind === 'LINE' ? pickerTarget.slot.toUpperCase() : 'G';

    for (const inst of profile.collection) {
      const tpl = getPlayerById(inst.templateId);
      if (!tpl || tpl.position !== wantPos) continue;
      const eff = getEffectiveCardStats(tpl, inst);
      list.push({
        instance: inst,
        template: tpl,
        ovr: eff.ovr,
        vha: eff.skaterSubStats?.vha ?? 0,
        tec: eff.skaterSubStats?.tec ?? 0,
        blk: eff.skaterSubStats?.blk ?? 0,
        inUse: activeIds.has(inst.instanceId),
        naturalMatch: tpl.slot === wantSlotUpper,
      });
    }

    list.sort((a, b) => {
      if (a.inUse !== b.inUse) return a.inUse ? 1 : -1;
      if (wantSlotUpper === 'C' && a.naturalMatch !== b.naturalMatch) {
        return a.naturalMatch ? -1 : 1;
      }
      return b.ovr - a.ovr;
    });
    return list;
  }, [pickerTarget, profile.collection, activeIds]);

  const pickerTitle = pickerTarget
    ? pickerTarget.kind === 'GOALIE'
      ? `Vybrat: ${SLOT_LABEL[pickerTarget.role]}`
      : `${pickerTarget.lineNumber}. lajna · pozice ${SLOT_LABEL[pickerTarget.slot]}`
    : '';

  return (
    <div className="px-4 py-3.5 space-y-3 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="font-heading text-lg font-bold t-text leading-tight">
            Sestava a formace
          </h1>
          <p className="text-[11px] t-text-muted">
            Ťukni na kartu pro výměnu · <span className="font-mono-num">{activeIds.size}/20</span> hráčů
          </p>
        </div>
        <button
          onClick={() => {
            sound.playWinChime();
            onAutoOptimize();
          }}
          className="t-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
        >
          <Wand2 className="w-3.5 h-3.5" />
          Auto
        </button>
      </div>

      {/* Formation Tabs */}
      <div className="t-panel overflow-hidden">
        <div className="grid grid-cols-5 text-[11px]">
          {([1, 2, 3, 4, 'G'] as LineTab[]).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={String(tab)}
                onClick={() => {
                  sound.playClick();
                  setActiveTab(tab);
                }}
                className={`px-1 py-2.5 whitespace-nowrap truncate transition ${
                  active
                    ? 't-text font-bold border-b-2 border-white'
                    : 't-text-muted font-medium hover:t-text-sec'
                }`}
              >
                {tab === 'G' ? 'Gólmani' : `${tab}. lajna`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chemistry Summary */}
      {typeof activeTab === 'number' && (
        <div className="t-panel px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold t-text-sec">
              <Sparkles className="w-3.5 h-3.5 t-accent-text" />
              Chemie {activeTab}. formace
            </span>
            <span className="font-mono-num text-xs font-bold t-accent-text">
              +{chemistry.totalBonusPoints} b.
            </span>
          </div>
          {chemistry.badges.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {chemistry.badges.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1 rounded-full t-badge-success px-2 py-0.5 text-[10.5px] font-semibold"
                >
                  {b.label} <span className="font-mono-num">+{b.bonus}</span>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-[11px] t-text-muted">
              Zkombinuj 2+ hráče ze stejného klubu, země nebo 3 různé role.
            </p>
          )}
        </div>
      )}

      {/* Tactical Ice Sheet */}
      {typeof activeTab === 'number' && currentLine ? (
        <div className="relative t-rink p-3.5 overflow-hidden">
          <div className="absolute inset-x-0 top-[46%] h-[1.5px] pointer-events-none" style={{ backgroundColor: 'var(--rink-line)' }} />
          <div className="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border pointer-events-none" style={{ borderColor: 'var(--rink-line)' }} />
          <div className="absolute inset-x-10 bottom-2 h-10 rounded-t-full border-t border-x pointer-events-none" style={{ borderColor: 'var(--rink-crease)' }} />

          <div className="relative z-10">
            <p className={`text-center text-[10px] font-semibold mb-2 ${darkRink ? 'text-slate-300' : 'text-slate-600'}`}>
              Útočná trojice
            </p>
            <div className="grid grid-cols-3 gap-2">
              {renderSlotCard('LW', currentLine.lw, { kind: 'LINE', lineNumber: activeTab, slot: 'lw' })}
              <div className="-mt-1.5">
                {renderSlotCard('C', currentLine.c, { kind: 'LINE', lineNumber: activeTab, slot: 'c' })}
              </div>
              {renderSlotCard('RW', currentLine.rw, { kind: 'LINE', lineNumber: activeTab, slot: 'rw' })}
            </div>
          </div>

          {activeTab <= 3 ? (
            <div className="relative z-10 mt-4">
              <p className={`text-center text-[10px] font-semibold mb-2 ${darkRink ? 'text-slate-300' : 'text-slate-600'}`}>
                Obranná dvojice
              </p>
              <div className="grid grid-cols-2 gap-4 max-w-[238px] mx-auto">
                {renderSlotCard('LD', currentLine.ld, { kind: 'LINE', lineNumber: activeTab, slot: 'ld' })}
                {renderSlotCard('RD', currentLine.rd, { kind: 'LINE', lineNumber: activeTab, slot: 'rd' })}
              </div>
            </div>
          ) : (
            <p className={`relative z-10 mt-4 text-center text-[11px] py-2.5 rounded-lg border ${darkRink ? 'bg-slate-900/50 border-slate-700 text-slate-300' : 'bg-white/70 border-slate-200 text-slate-600'}`}>
              4. formace hraje jako čistě útočná lajna (LW · C · RW).
            </p>
          )}
        </div>
      ) : (
        <div className="relative t-rink p-5 overflow-hidden">
          <div className="absolute left-1/2 bottom-0 -translate-x-1/2 w-52 h-24 rounded-t-full border-t-2 border-x-2 pointer-events-none" style={{ borderColor: 'var(--rink-crease)' }} />
          <p className={`relative z-10 text-center text-[11px] font-semibold mb-4 ${darkRink ? 'text-slate-300' : 'text-slate-700'}`}>
            Brankářská dvojice
          </p>
          <div className="relative z-10 grid grid-cols-2 gap-4 max-w-[270px] mx-auto">
            {renderSlotCard('1. jednička', profile.starterGoalieId, { kind: 'GOALIE', role: 'starter' })}
            {renderSlotCard('2. náhradník', profile.backupGoalieId, { kind: 'GOALIE', role: 'backup' })}
          </div>
          <p className={`relative z-10 mt-5 text-center text-[11px] ${darkRink ? 'text-slate-300' : 'text-slate-600'}`}>
            V zápasech a nájezdech můžeš nasadit jedničku i náhradníka.
          </p>
        </div>
      )}

      {/* Bottom Sheet Slot Picker (2-col clean collector grid) */}
      {pickerTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm animate-subtle-pop"
          onClick={() => setPickerTarget(null)}
        >
          <div
            className="t-modal rounded-b-none w-full max-w-[430px] max-h-[80dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]">
              <div>
                <h3 className="font-heading text-sm font-bold t-text">{pickerTitle}</h3>
                <p className="text-[11px] t-text-muted">
                  {pickerCandidates.length} dostupných karet ve sbírce
                </p>
              </div>
              <button onClick={() => setPickerTarget(null)} className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 pb-safe grid grid-cols-2 gap-2.5">
              {pickerCandidates.map(({ instance, template, vha, tec, blk, inUse, naturalMatch }) => (
                <div key={instance.instanceId} className="flex flex-col gap-1">
                  <HockeyCard
                    template={template}
                    instance={instance}
                    size="grid"
                    isInLineup={inUse}
                    onClick={() => {
                      sound.playCardFlip();
                      onAssignSlot(pickerTarget, instance.instanceId);
                      setPickerTarget(null);
                    }}
                  />
                  <div className="flex items-center justify-between px-1 text-[9.5px] font-mono-num">
                    <span className={naturalMatch ? 't-accent-text font-bold' : 't-text-muted'}>
                      Post: {template.slot} ({template.hand})
                    </span>
                    {template.position === 'F' ? (
                      <span className="t-text-muted">
                        VHA <strong className="t-text">{vha}</strong> · TEČ{' '}
                        <strong className="t-text">{tec}</strong>
                      </span>
                    ) : template.position === 'D' ? (
                      <span className="t-text-muted">
                        BLK <strong className="t-text">{blk}</strong>
                      </span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
