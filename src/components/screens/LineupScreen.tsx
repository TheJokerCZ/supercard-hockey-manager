import React, { useMemo, useState } from 'react';
import { Shield, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import {
  CaptaincySetup,
  OwnedCardInstance,
  PlayerTemplate,
  SpecialTeamsSetup,
  UserClubProfile,
} from '../../types/game';
import { getPlayerById } from '../../data/players';
import {
  calculateLineChemistry,
  getActiveInstanceIds,
  getEffectiveCardStats,
  getLineCards,
} from '../../engine/cardMath';
import { SlotTarget, buildAutoSpecialTeamsAndCaptaincy } from '../../store/useGameStore';
import { useDesignTheme } from '../../themes/ThemeContext';
import { HockeyCard } from '../card/HockeyCard';
import { audio } from '../../audio/audioEngine';

interface LineupScreenProps {
  profile: UserClubProfile;
  onAssignSlot: (target: SlotTarget, instanceId: string) => void;
  onClearSlot: (target: SlotTarget) => void;
  onClearLineup: () => void;
  onUpdateSpecialTeams: (next: SpecialTeamsSetup) => void;
  onUpdateCaptaincy: (next: CaptaincySetup) => void;
  onAutoOptimize: () => void;
}

type LineTab = 1 | 2 | 3 | 4 | 'G' | 'SPECIAL';
type SpecialSubTab = 'PP' | 'PK' | 'OT_SO' | 'CAP';

type SpecialPickerTarget =
  | { kind: 'PP'; unit: 'pp1' | 'pp2'; slot: 'f1' | 'f2' | 'f3' | 'f4' | 'd1'; pos: 'F' | 'D' }
  | { kind: 'PK'; unit: 'pk1' | 'pk2'; slot: 'f1' | 'f2' | 'd1' | 'd2'; pos: 'F' | 'D' }
  | { kind: 'OT'; unit: 'ot1' | 'ot2'; slot: 'f1' | 'f2' | 'd1'; pos: 'F' | 'D' }
  | { kind: 'SO'; index: number }
  | { kind: 'CAP'; role: 'captainId' | 'alternate1Id' | 'alternate2Id' };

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
  onClearSlot,
  onClearLineup,
  onUpdateSpecialTeams,
  onUpdateCaptaincy,
  onAutoOptimize,
}) => {
  const { themeId } = useDesignTheme();
  const [activeTab, setActiveTab] = useState<LineTab>(1);
  const [specialSubTab, setSpecialSubTab] = useState<SpecialSubTab>('PP');
  const [pickerTarget, setPickerTarget] = useState<SlotTarget | null>(null);
  const [specialPicker, setSpecialPicker] = useState<SpecialPickerTarget | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const byId = useMemo(
    () => new Map(profile.collection.map((i) => [i.instanceId, i])),
    [profile.collection]
  );
  const activeIds = useMemo(() => getActiveInstanceIds(profile), [profile]);

  const fallbackSpecial = useMemo(
    () => buildAutoSpecialTeamsAndCaptaincy(profile.collection, profile.lines),
    [profile.collection, profile.lines]
  );
  const specialTeams = profile.specialTeams ?? fallbackSpecial.specialTeams;
  const captaincy = profile.captaincy ?? fallbackSpecial.captaincy;

  const currentLine = typeof activeTab === 'number' ? profile.lines[activeTab - 1] : null;
  const lineCards = useMemo(
    () => (currentLine ? getLineCards(profile, currentLine) : []),
    [profile, currentLine]
  );
  const chemistry = useMemo(
    () => calculateLineChemistry(lineCards.map((e) => e.template)),
    [lineCards]
  );

  const darkRink =
    themeId === 'pil-broadcast' ||
    themeId === 'slate-command' ||
    themeId === 'ice-bento';

  const getCapBadge = (instId: string | null | undefined): 'C' | 'A' | null => {
    if (!instId) return null;
    if (captaincy.captainId === instId) return 'C';
    if (captaincy.alternate1Id === instId || captaincy.alternate2Id === instId) return 'A';
    return null;
  };

  const renderConditionPill = (inst: OwnedCardInstance | undefined) => {
    if (!inst?.condition || inst.condition.status === 'HEALTHY' || inst.condition.gamesRemaining <= 0) {
      return null;
    }
    const { status, gamesRemaining } = inst.condition;
    return (
      <span
        className={`rounded px-1 py-[1px] font-mono-num text-[8px] font-extrabold leading-none ${
          status === 'SHAKEN'
            ? 'bg-amber-500/30 text-amber-200 border border-amber-400/50'
            : 'bg-rose-600/35 text-rose-200 border border-rose-400/60'
        }`}
      >
        {status === 'SUSPENDED' ? `STOP ${gamesRemaining}z` : status === 'SHAKEN' ? 'ŠRÁM' : `ZRAN. ${gamesRemaining}z`}
      </span>
    );
  };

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
    const cap = getCapBadge(instanceId);

    return (
      <div className="flex flex-col items-center gap-1 min-w-0">
        <div className="flex items-center gap-1 flex-wrap justify-center">
          <span
            className={`font-mono-num text-[9.5px] font-bold ${
              darkRink ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            {label}
          </span>
          {cap && (
            <span className="rounded bg-amber-400 text-slate-950 px-1 py-[1px] font-mono-num text-[8.5px] font-black leading-none">
              {cap}
            </span>
          )}
          {centerVha !== null && (
            <span
              className={`rounded px-1 py-[1px] font-mono-num text-[8px] font-bold leading-none ${
                centerVha >= 84
                  ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              VHA {centerVha}
            </span>
          )}
          {renderConditionPill(inst)}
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

  const renderSpecialMiniSlot = (
    label: string,
    instanceId: string | null,
    target: SpecialPickerTarget
  ) => {
    const inst = instanceId ? byId.get(instanceId) : undefined;
    const tpl = inst ? getPlayerById(inst.templateId) : undefined;
    const eff = tpl && inst ? getEffectiveCardStats(tpl, inst) : undefined;

    return (
      <button
        type="button"
        onClick={() => {
          setSpecialPicker(target);
        }}
        className="t-panel-inset p-2 rounded-xl text-left flex items-center justify-between gap-2 hover:border-[var(--accent)] transition w-full"
      >
        <div className="min-w-0">
          <span className="block font-mono-num text-[9px] font-bold t-accent-text">{label}</span>
          <span className="block font-heading text-xs font-bold t-text truncate">
            {tpl ? `#${tpl.number} ${tpl.lastName}` : '— Vybrat —'}
          </span>
        </div>
        {eff && (
          <span className="font-mono-num text-xs font-extrabold t-text-sec shrink-0">
            {eff.ovr}
          </span>
        )}
      </button>
    );
  };

  const pickerCandidates = useMemo(() => {
    const wantPos = pickerTarget
      ? pickerTarget.kind === 'GOALIE'
        ? 'G'
        : pickerTarget.slot === 'ld' || pickerTarget.slot === 'rd'
        ? 'D'
        : 'F'
      : specialPicker
      ? specialPicker.kind === 'PP' || specialPicker.kind === 'PK' || specialPicker.kind === 'OT'
        ? specialPicker.pos
        : 'ANY'
      : null;

    if (!wantPos) return [];

    const list: Array<{
      instance: OwnedCardInstance;
      template: PlayerTemplate;
      ovr: number;
      vha: number;
      tec: number;
      unik: number;
      blk: number;
      inUse: boolean;
      naturalMatch: boolean;
    }> = [];

    const wantSlotUpper =
      pickerTarget && pickerTarget.kind === 'LINE' ? pickerTarget.slot.toUpperCase() : 'G';

    for (const inst of profile.collection) {
      const tpl = getPlayerById(inst.templateId);
      if (!tpl) continue;
      if (wantPos === 'ANY' ? tpl.position === 'G' : tpl.position !== wantPos) continue;
      const eff = getEffectiveCardStats(tpl, inst);
      list.push({
        instance: inst,
        template: tpl,
        ovr: eff.ovr,
        vha: eff.skaterSubStats?.vha ?? 0,
        tec: eff.skaterSubStats?.tec ?? 0,
        unik: eff.skaterSubStats?.unik ?? 0,
        blk: eff.skaterSubStats?.blk ?? 0,
        inUse: activeIds.has(inst.instanceId),
        naturalMatch: tpl.slot === wantSlotUpper,
      });
    }

    list.sort((a, b) => {
      if (pickerTarget && a.inUse !== b.inUse) return a.inUse ? 1 : -1;
      if (wantSlotUpper === 'C' && a.naturalMatch !== b.naturalMatch) return a.naturalMatch ? -1 : 1;
      return b.ovr - a.ovr;
    });
    return list;
  }, [pickerTarget, specialPicker, profile.collection, activeIds]);

  const handleAssignSpecial = (instanceId: string | null) => {
    if (!specialPicker) return;
    if (specialPicker.kind === 'PP') {
      onUpdateSpecialTeams({
        ...specialTeams,
        [specialPicker.unit]: {
          ...specialTeams[specialPicker.unit],
          [specialPicker.slot]: instanceId,
        },
      });
    } else if (specialPicker.kind === 'PK') {
      onUpdateSpecialTeams({
        ...specialTeams,
        [specialPicker.unit]: {
          ...specialTeams[specialPicker.unit],
          [specialPicker.slot]: instanceId,
        },
      });
    } else if (specialPicker.kind === 'OT') {
      onUpdateSpecialTeams({
        ...specialTeams,
        [specialPicker.unit]: {
          ...specialTeams[specialPicker.unit],
          [specialPicker.slot]: instanceId,
        },
      });
    } else if (specialPicker.kind === 'SO') {
      const nextOrder = [...specialTeams.shootoutOrder] as SpecialTeamsSetup['shootoutOrder'];
      nextOrder[specialPicker.index] = instanceId;
      onUpdateSpecialTeams({ ...specialTeams, shootoutOrder: nextOrder });
    } else if (specialPicker.kind === 'CAP') {
      onUpdateCaptaincy({ ...captaincy, [specialPicker.role]: instanceId });
    }
    setSpecialPicker(null);
  };

  const currentPickerAssignedId: string | null = pickerTarget
    ? pickerTarget.kind === 'GOALIE'
      ? pickerTarget.role === 'starter'
        ? profile.starterGoalieId
        : profile.backupGoalieId
      : profile.lines[pickerTarget.lineNumber - 1]?.[pickerTarget.slot] ?? null
    : specialPicker
    ? specialPicker.kind === 'PP'
      ? specialTeams[specialPicker.unit][specialPicker.slot]
      : specialPicker.kind === 'PK'
      ? specialTeams[specialPicker.unit][specialPicker.slot]
      : specialPicker.kind === 'OT'
      ? specialTeams[specialPicker.unit][specialPicker.slot]
      : specialPicker.kind === 'SO'
      ? specialTeams.shootoutOrder[specialPicker.index]
      : captaincy[specialPicker.role]
    : null;

  return (
    <div className="px-4 py-3.5 space-y-3 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-bold t-text leading-tight">
            Sestava & formace
          </h1>
          <p className="text-[11px] t-text-muted truncate">
            <span className="font-mono-num">{activeIds.size}/20</span> hráčů · Auto vyplní i PP/PK/C/A
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="t-btn-ghost inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-rose-400 border border-rose-500/35 hover:bg-rose-500/10"
            title="Vyčistit celou sestavu na 0/20"
          >
            <Trash2 className="w-3.5 h-3.5" /> Vyčistit
          </button>
          <button
            onClick={() => {
              audio.playConfirm();
              onAutoOptimize();
            }}
            className="t-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <Wand2 className="w-3.5 h-3.5" /> Auto
          </button>
        </div>
      </div>

      {/* 6 Formation Tabs */}
      <div className="t-panel overflow-hidden">
        <div className="grid grid-cols-6 text-[10px]">
          {([1, 2, 3, 4, 'G', 'SPECIAL'] as LineTab[]).map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={String(tab)}
                onClick={() => {
                  setActiveTab(tab);
                }}
                className={`px-0.5 py-2.5 whitespace-nowrap truncate transition ${
                  active
                    ? 't-text font-bold border-b-2 border-white'
                    : 't-text-muted font-medium hover:t-text-sec'
                }`}
              >
                {tab === 'G' ? 'Gól.' : tab === 'SPECIAL' ? 'Spec.' : `${tab}.L`}
              </button>
            );
          })}
        </div>
      </div>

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
      ) : activeTab === 'G' ? (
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
            V živém zápase lze kdykoli přepnout z jedničky na náhradníka přes Střídačku!
          </p>
        </div>
      ) : (
        /* SPECIAL TEAMS & CAPTAINCY TAB */
        <div className="space-y-3">
          <div className="grid grid-cols-4 p-0.5 t-segmented text-[10px]">
            {(
              [
                ['PP', 'PP1/PP2'],
                ['PK', 'PK1/PK2'],
                ['OT_SO', '3v3 & SN'],
                ['CAP', 'C / A'],
              ] as Array<[SpecialSubTab, string]>
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSpecialSubTab(id);
                }}
                className={`py-1.5 rounded-[7px] font-bold transition ${
                  specialSubTab === id ? 't-btn-primary' : 't-text-muted'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {specialSubTab === 'PP' && (
            <div className="space-y-2.5">
              {(['pp1', 'pp2'] as const).map((unit, idx) => (
                <div key={unit} className="t-panel p-3 space-y-2">
                  <p className="font-heading text-xs font-bold t-text">
                    {idx + 1}. Přesilová formace (5 na 4)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {renderSpecialMiniSlot('Útočník 1', specialTeams[unit].f1, { kind: 'PP', unit, slot: 'f1', pos: 'F' })}
                    {renderSpecialMiniSlot('Útočník 2', specialTeams[unit].f2, { kind: 'PP', unit, slot: 'f2', pos: 'F' })}
                    {renderSpecialMiniSlot('Útočník 3', specialTeams[unit].f3, { kind: 'PP', unit, slot: 'f3', pos: 'F' })}
                    {renderSpecialMiniSlot('Útočník 4', specialTeams[unit].f4, { kind: 'PP', unit, slot: 'f4', pos: 'F' })}
                  </div>
                  {renderSpecialMiniSlot('Bek na modré (QB)', specialTeams[unit].d1, { kind: 'PP', unit, slot: 'd1', pos: 'D' })}
                </div>
              ))}
            </div>
          )}

          {specialSubTab === 'PK' && (
            <div className="space-y-2.5">
              {(['pk1', 'pk2'] as const).map((unit, idx) => (
                <div key={unit} className="t-panel p-3 space-y-2">
                  <p className="font-heading text-xs font-bold t-text">
                    {idx + 1}. Oslabení (4 na 5)
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {renderSpecialMiniSlot('Útočník 1', specialTeams[unit].f1, { kind: 'PK', unit, slot: 'f1', pos: 'F' })}
                    {renderSpecialMiniSlot('Útočník 2', specialTeams[unit].f2, { kind: 'PK', unit, slot: 'f2', pos: 'F' })}
                    {renderSpecialMiniSlot('Obránce 1', specialTeams[unit].d1, { kind: 'PK', unit, slot: 'd1', pos: 'D' })}
                    {renderSpecialMiniSlot('Obránce 2', specialTeams[unit].d2, { kind: 'PK', unit, slot: 'd2', pos: 'D' })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {specialSubTab === 'OT_SO' && (
            <div className="space-y-2.5">
              {(['ot1', 'ot2'] as const).map((unit, idx) => (
                <div key={unit} className="t-panel p-3 space-y-2">
                  <p className="font-heading text-xs font-bold t-text">
                    {idx + 1}. Trojice pro prodloužení 3v3
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {renderSpecialMiniSlot('Ú1', specialTeams[unit].f1, { kind: 'OT', unit, slot: 'f1', pos: 'F' })}
                    {renderSpecialMiniSlot('Ú2', specialTeams[unit].f2, { kind: 'OT', unit, slot: 'f2', pos: 'F' })}
                    {renderSpecialMiniSlot('O1', specialTeams[unit].d1, { kind: 'OT', unit, slot: 'd1', pos: 'D' })}
                  </div>
                </div>
              ))}

              <div className="t-panel p-3 space-y-2">
                <p className="font-heading text-xs font-bold t-text">
                  Pořadí samostatných nájezdů (1.–5.)
                </p>
                <div className="space-y-1.5">
                  {specialTeams.shootoutOrder.map((id, i) =>
                    renderSpecialMiniSlot(`${i + 1}. exekutor`, id, { kind: 'SO', index: i })
                  )}
                </div>
              </div>
            </div>
          )}

          {specialSubTab === 'CAP' && (
            <div className="t-panel p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold t-text">
                <Shield className="w-4 h-4 t-accent-text" />
                <span>Lídři kabiny (C dostává +2, A dostává +1 do soubojů!)</span>
              </div>
              {renderSpecialMiniSlot('Kapitán (C)', captaincy.captainId, { kind: 'CAP', role: 'captainId' })}
              {renderSpecialMiniSlot('Asistent 1 (A)', captaincy.alternate1Id, { kind: 'CAP', role: 'alternate1Id' })}
              {renderSpecialMiniSlot('Asistent 2 (A)', captaincy.alternate2Id, { kind: 'CAP', role: 'alternate2Id' })}
            </div>
          )}
        </div>
      )}

      {/* Bottom Sheet Slot Picker (Shared for Lines & Special Teams) */}
      {(pickerTarget || specialPicker) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 backdrop-blur-sm animate-subtle-pop"
          onClick={() => {
            setPickerTarget(null);
            setSpecialPicker(null);
          }}
        >
          <div
            className="t-modal rounded-b-none w-full max-w-[430px] max-h-[80dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border-color)]">
              <div>
                <h3 className="font-heading text-sm font-bold t-text">
                  {pickerTarget
                    ? pickerTarget.kind === 'GOALIE'
                      ? `Vybrat: ${SLOT_LABEL[pickerTarget.role]}`
                      : `${pickerTarget.lineNumber}. lajna · ${SLOT_LABEL[pickerTarget.slot]}`
                    : 'Vybrat hráče do speciální role'}
                </h3>
                <p className="text-[11px] t-text-muted">
                  {pickerCandidates.length} dostupných karet
                </p>
              </div>
              <button
                onClick={() => {
                  setPickerTarget(null);
                  setSpecialPicker(null);
                }}
                className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {currentPickerAssignedId && (
              <div className="px-3 pt-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (pickerTarget) {
                      onClearSlot(pickerTarget);
                      setPickerTarget(null);
                    } else {
                      handleAssignSpecial(null);
                    }
                  }}
                  className="w-full py-2 px-3 rounded-xl border border-rose-500/40 bg-rose-500/12 text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-rose-500/20 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Odebrat hráče z tohoto postu
                </button>
              </div>
            )}
            <div className="flex-1 overflow-y-auto p-3 pb-safe grid grid-cols-2 gap-2.5">
              {pickerCandidates.map(({ instance, template, vha, tec, unik, blk, inUse, naturalMatch }) => (
                <div key={instance.instanceId} className="flex flex-col gap-1">
                  <HockeyCard
                    template={template}
                    instance={instance}
                    size="grid"
                    isInLineup={Boolean(pickerTarget) && inUse}
                    onClick={() => {
                      audio.playCardFlip();
                      if (pickerTarget) {
                        onAssignSlot(pickerTarget, instance.instanceId);
                        setPickerTarget(null);
                      } else {
                        handleAssignSpecial(instance.instanceId);
                      }
                    }}
                  />
                  <div className="flex items-center justify-between px-1 text-[9px] font-mono-num">
                    <span className={naturalMatch ? 't-accent-text font-bold' : 't-text-muted'}>
                      {template.slot} ({template.hand})
                    </span>
                    {renderConditionPill(instance) ??
                      (template.position === 'F' ? (
                        <span className="t-text-muted">
                          VHA <strong className="t-text">{vha}</strong> · TEČ{' '}
                          <strong className="t-text">{tec}</strong> · ÚNI{' '}
                          <strong className="t-text">{unik}</strong>
                        </span>
                      ) : template.position === 'D' ? (
                        <span className="t-text-muted">
                          BLK <strong className="t-text">{blk}</strong> · ÚNI{' '}
                          <strong className="t-text">{unik}</strong>
                        </span>
                      ) : null)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Complete Lineup Clear */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 animate-subtle-pop"
          onClick={() => setConfirmClearOpen(false)}
        >
          <div
            className="t-modal w-full max-w-[340px] p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 flex items-center justify-center shrink-0">
                <Trash2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-heading text-sm font-bold t-text">
                  Vyčistit celou sestavu?
                </h3>
                <p className="text-[11px] t-text-muted mt-1 leading-relaxed">
                  Všech 20 slotů (lajny 1–4, oba brankáři), přesilovky, oslabení, 3v3, pořadí nájezdů i kapitáni (C/A) budou nastaveny na prázdné (<span className="font-mono-num">0/20</span>). Karty ve sbírce zůstanou zachovány.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="t-btn-ghost py-2 text-xs font-semibold"
              >
                Zrušit
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearLineup();
                  audio.playConfirm();
                  setConfirmClearOpen(false);
                }}
                className="py-2 rounded-[10px] bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition"
              >
                Ano, vyčistit (0/20)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
