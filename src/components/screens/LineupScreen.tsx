import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Eye,
  Flame,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  CaptaincySetup,
  DEFAULT_MATCH_TACTICS,
  MatchTacticsState,
  OwnedCardInstance,
  PlayerTemplate,
  SpecialTeamsSetup,
  TacticalPhysicalMode,
  TacticalRiskMode,
  TacticalRotationMode,
  TacticalShootingMode,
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
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { audio } from '../../audio/audioEngine';

interface LineupScreenProps {
  profile: UserClubProfile;
  onAssignSlot: (target: SlotTarget, instanceId: string) => void;
  onClearSlot: (target: SlotTarget) => void;
  onClearLineup: () => void;
  onUpdateSpecialTeams: (next: SpecialTeamsSetup) => void;
  onUpdateCaptaincy: (next: CaptaincySetup) => void;
  onUpdateTactics: (patch: Partial<MatchTacticsState>) => void;
  onAutoOptimize: () => void;
}

type LineTab = 1 | 2 | 3 | 4 | 'G' | 'SPECIAL' | 'TACTICS';
const LINE_TAB_ORDER: LineTab[] = [1, 2, 3, 4, 'G', 'SPECIAL', 'TACTICS'];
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
  onUpdateTactics,
  onAutoOptimize,
}) => {
  const { themeId } = useDesignTheme();
  const [activeTab, setActiveTab] = useState<LineTab>(1);
  const [specialSubTab, setSpecialSubTab] = useState<SpecialSubTab>('PP');
  const [pickerTarget, setPickerTarget] = useState<SlotTarget | null>(null);
  const [specialPicker, setSpecialPicker] = useState<SpecialPickerTarget | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [inspectState, setInspectState] = useState<{
    source: 'LINEUP' | 'PICKER';
    index: number;
  } | null>(null);
  const tabTouchRef = useRef<{ x: number; y: number } | null>(null);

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
  const tactics: MatchTacticsState = useMemo(
    () => ({ ...DEFAULT_MATCH_TACTICS, ...(profile.tactics ?? {}) }),
    [profile.tactics]
  );

  const currentTabIdx = LINE_TAB_ORDER.indexOf(activeTab);
  const stepTab = (dir: -1 | 1) => {
    const nextIdx = (currentTabIdx + dir + LINE_TAB_ORDER.length) % LINE_TAB_ORDER.length;
    setActiveTab(LINE_TAB_ORDER[nextIdx]);
  };

  const handleRinkTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    tabTouchRef.current = { x: t.clientX, y: t.clientY };
  };
  const handleRinkTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!tabTouchRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - tabTouchRef.current.x;
    const dy = t.clientY - tabTouchRef.current.y;
    tabTouchRef.current = null;
    if (Math.abs(dx) >= 56 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepTab(dx < 0 ? 1 : -1);
    }
  };

  const lineupInspectItems = useMemo<InspectableCardItem[]>(() => {
    const list: InspectableCardItem[] = [];
    const pushIfPresent = (
      instanceId: string | null | undefined,
      target: SlotTarget,
      ctx: string
    ) => {
      if (!instanceId) return;
      const inst = byId.get(instanceId);
      if (!inst) return;
      const tpl = getPlayerById(inst.templateId);
      if (!tpl) return;
      list.push({
        key: `lineup-${ctx}-${inst.instanceId}`,
        template: tpl,
        instance: inst,
        contextLabel: ctx,
        actionLabel: 'Vyměnit hráče na tomto postu',
        onAction: () => {
          setInspectState(null);
          setPickerTarget(target);
        },
      });
    };

    for (const line of profile.lines) {
      const ln = line.lineNumber;
      pushIfPresent(line.lw, { kind: 'LINE', lineNumber: ln, slot: 'lw' }, `${ln}. lajna · LW`);
      pushIfPresent(line.c, { kind: 'LINE', lineNumber: ln, slot: 'c' }, `${ln}. lajna · C`);
      pushIfPresent(line.rw, { kind: 'LINE', lineNumber: ln, slot: 'rw' }, `${ln}. lajna · RW`);
      if (ln <= 3) {
        pushIfPresent(line.ld, { kind: 'LINE', lineNumber: ln, slot: 'ld' }, `${ln}. lajna · LD`);
        pushIfPresent(line.rd, { kind: 'LINE', lineNumber: ln, slot: 'rd' }, `${ln}. lajna · RD`);
      }
    }
    pushIfPresent(profile.starterGoalieId, { kind: 'GOALIE', role: 'starter' }, '1. brankář');
    pushIfPresent(profile.backupGoalieId, { kind: 'GOALIE', role: 'backup' }, '2. brankář');
    return list;
  }, [profile.lines, profile.starterGoalieId, profile.backupGoalieId, byId]);

  const openLineupInspect = (ctx: string, instanceId: string) => {
    const key = `lineup-${ctx}-${instanceId}`;
    const idx = lineupInspectItems.findIndex((i) => i.key === key);
    if (idx >= 0) {
      setInspectState({ source: 'LINEUP', index: idx });
    }
  };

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
    const ctxLabel =
      target.kind === 'GOALIE'
        ? SLOT_LABEL[target.role]
        : `${target.lineNumber}. lajna · ${SLOT_LABEL[target.slot]}`;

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
          {tpl && inst && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPickerTarget(target);
              }}
              className="rounded bg-white/10 hover:bg-white/20 px-1 py-[1px] text-[8px] font-bold t-text inline-flex items-center gap-0.5 transition"
              title="Vyměnit hráče"
              aria-label={`Vyměnit hráče na pozici ${label}`}
            >
              <ArrowLeftRight className="w-2.5 h-2.5" />
            </button>
          )}
        </div>
        {tpl && inst ? (
          <HockeyCard
            template={tpl}
            instance={inst}
            size="slot"
            chemistryBonus={bonus}
            onClick={() => openLineupInspect(ctxLabel, inst.instanceId)}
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
      vyd: number;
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
        vyd: eff.skaterSubStats?.vyd ?? eff.goalieSubStats?.odl ?? 0,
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

  const pickerInspectItems = useMemo<InspectableCardItem[]>(() => {
    return pickerCandidates.map((cand) => ({
      key: `picker-${cand.instance.instanceId}`,
      template: cand.template,
      instance: cand.instance,
      contextLabel: pickerTarget
        ? pickerTarget.kind === 'GOALIE'
          ? `Výběr · ${SLOT_LABEL[pickerTarget.role]}`
          : `${pickerTarget.lineNumber}. lajna · ${SLOT_LABEL[pickerTarget.slot]}`
        : 'Speciální role',
      actionLabel: 'Nasadit na tento post',
      onAction: () => {
        audio.playCardFlip();
        if (pickerTarget) {
          onAssignSlot(pickerTarget, cand.instance.instanceId);
          setPickerTarget(null);
        } else {
          handleAssignSpecial(cand.instance.instanceId);
        }
        setInspectState(null);
      },
    }));
  }, [pickerCandidates, pickerTarget, onAssignSlot]);

  const activeInspectItems =
    inspectState?.source === 'PICKER' ? pickerInspectItems : lineupInspectItems;
  const activeInspectItem =
    inspectState && activeInspectItems[inspectState.index]
      ? activeInspectItems[inspectState.index]
      : null;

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

  // Projected tactical impact bars (0..100) for the Taktika tab
  const tacticalMeters = useMemo(() => {
    const offense = Math.min(
      100,
      Math.max(
        18,
        50 +
          (tactics.risk === 'HIGH_PRESSURE' ? 26 : tactics.risk === 'CAUTIOUS' ? -18 : 0) +
          (tactics.shooting === 'PATIENT_COMBO' ? 10 : tactics.shooting === 'SHOOT_OFTEN' ? 6 : 0) +
          (tactics.rotation === 'STARS_HEAVY' ? 10 : tactics.rotation === 'FOUR_LINES_FRESH' ? -4 : 0)
      )
    );
    const defense = Math.min(
      100,
      Math.max(
        18,
        52 +
          (tactics.risk === 'CAUTIOUS' ? 26 : tactics.risk === 'HIGH_PRESSURE' ? -18 : 0) +
          (tactics.physical === 'DISCIPLINED' ? 10 : tactics.physical === 'HEAVY_HITS' ? 4 : 0) +
          (tactics.rotation === 'FOUR_LINES_FRESH' ? 6 : 0)
      )
    );
    const staminaDrain = Math.min(
      100,
      Math.max(
        18,
        48 +
          (tactics.risk === 'HIGH_PRESSURE' ? 22 : tactics.risk === 'CAUTIOUS' ? -14 : 0) +
          (tactics.physical === 'HEAVY_HITS' ? 14 : tactics.physical === 'DISCIPLINED' ? -6 : 0) +
          (tactics.rotation === 'STARS_HEAVY' ? 16 : tactics.rotation === 'FOUR_LINES_FRESH' ? -16 : 0)
      )
    );
    const penaltyRisk = Math.min(
      100,
      Math.max(
        12,
        42 +
          (tactics.physical === 'HEAVY_HITS' ? 38 : tactics.physical === 'DISCIPLINED' ? -26 : 0) +
          (tactics.risk === 'HIGH_PRESSURE' ? 8 : 0)
      )
    );
    return { offense, defense, staminaDrain, penaltyRisk };
  }, [tactics]);

  return (
    <div className="px-4 py-3.5 space-y-3 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-bold t-text leading-tight">
            Sestava a Taktika
          </h1>
          <p className="text-[11px] t-text-muted truncate">
            <span className="font-mono-num">{activeIds.size}/20</span> hráčů · Ťukni na kartu pro detail a listování ← →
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

      {/* 7 Formation & Tactics Tabs */}
      <div className="t-panel overflow-hidden">
        <div className="grid grid-cols-[1fr_1fr_1fr_1fr_1.1fr_1.15fr_1.45fr] text-[10px]">
          {LINE_TAB_ORDER.map((tab) => {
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
                {tab === 'G'
                  ? 'Gól.'
                  : tab === 'SPECIAL'
                  ? 'Spec.'
                  : tab === 'TACTICS'
                  ? 'Taktika'
                  : `${tab}.L`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Left / Right tab step bar */}
      <div className="flex items-center justify-between gap-2 px-0.5 text-[10px] t-text-muted">
        <button
          type="button"
          onClick={() => stepTab(-1)}
          className="inline-flex items-center gap-0.5 rounded-lg t-btn-ghost px-2 py-1 text-[10px] font-semibold"
          aria-label="Předchozí sekce"
        >
          <ChevronLeft className="w-3 h-3" /> Předchozí
        </button>
        <span className="font-mono-num text-[9.5px]">
          {currentTabIdx + 1}/{LINE_TAB_ORDER.length} · přejeď ← →
        </span>
        <button
          type="button"
          onClick={() => stepTab(1)}
          className="inline-flex items-center gap-0.5 rounded-lg t-btn-ghost px-2 py-1 text-[10px] font-semibold"
          aria-label="Další sekce"
        >
          Další <ChevronRight className="w-3 h-3" />
        </button>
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
        <div
          onTouchStart={handleRinkTouchStart}
          onTouchEnd={handleRinkTouchEnd}
          className="relative t-rink p-3.5 overflow-hidden"
        >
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
        <div
          onTouchStart={handleRinkTouchStart}
          onTouchEnd={handleRinkTouchEnd}
          className="relative t-rink p-5 overflow-hidden"
        >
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
      ) : activeTab === 'TACTICS' ? (
        /* TACTICS TAB — Saved club tactics applied to every match */
        <div
          onTouchStart={handleRinkTouchStart}
          onTouchEnd={handleRinkTouchEnd}
          className="space-y-3"
        >
          {/* Quick Presets */}
          <div className="t-panel p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold t-text">
              <SlidersHorizontal className="w-3.5 h-3.5 t-accent-text" />
              <span>Rychlé taktické předvolby</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  {
                    label: 'Vyvážený',
                    sub: 'Univerzál',
                    preset: {
                      risk: 'BALANCED',
                      shooting: 'MIXED',
                      physical: 'NORMAL',
                      rotation: 'BALANCED_LINES',
                    } as MatchTacticsState,
                  },
                  {
                    label: 'Tlak & kombo',
                    sub: 'Ofenziva',
                    preset: {
                      risk: 'HIGH_PRESSURE',
                      shooting: 'PATIENT_COMBO',
                      physical: 'NORMAL',
                      rotation: 'STARS_HEAVY',
                    } as MatchTacticsState,
                  },
                  {
                    label: 'Beton & hity',
                    sub: 'Defenziva',
                    preset: {
                      risk: 'CAUTIOUS',
                      shooting: 'SHOOT_OFTEN',
                      physical: 'HEAVY_HITS',
                      rotation: 'FOUR_LINES_FRESH',
                    } as MatchTacticsState,
                  },
                ]
              ).map((item) => {
                const isMatch =
                  tactics.risk === item.preset.risk &&
                  tactics.shooting === item.preset.shooting &&
                  tactics.physical === item.preset.physical &&
                  tactics.rotation === item.preset.rotation;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => {
                      audio.playConfirm();
                      onUpdateTactics(item.preset);
                    }}
                    className={`rounded-xl p-2 border text-center transition ${
                      isMatch
                        ? 'border-[var(--accent)] bg-[var(--accent)]/16 t-text'
                        : 'border-[var(--border-color)] t-panel-inset t-text-sec hover:opacity-90'
                    }`}
                  >
                    <span className="block text-[10.5px] font-extrabold leading-tight">
                      {item.label}
                    </span>
                    <span className="block text-[9px] t-text-muted mt-0.5">{item.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 1. Risk & Forecheck */}
          <div className="t-panel p-3 space-y-2">
            <p className="font-heading text-xs font-bold t-text">Herní riziko a forčeking</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['CAUTIOUS', 'Jistota', 'Pevnější obrana, nižší únava'],
                  ['BALANCED', 'Střed', 'Vyvážený styl 5v5'],
                  ['HIGH_PRESSURE', 'Tlak', '+Útok, vyšší spotřeba Staminy'],
                ] as Array<[TacticalRiskMode, string, string]>
              ).map(([val, title, desc]) => {
                const active = tactics.risk === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateTactics({ risk: val })}
                    className={`rounded-xl p-2 border text-left transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/18 t-text'
                        : 'border-[var(--border-color)] t-panel-inset t-text-sec'
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold">{title}</span>
                    <span className="block text-[8.5px] t-text-muted leading-tight mt-0.5">
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Shooting Style */}
          <div className="t-panel p-3 space-y-2">
            <p className="font-heading text-xs font-bold t-text">Ofenzivní styl a střelba</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['SHOOT_OFTEN', 'Pálit', 'Více střel, tečí a dorážek'],
                  ['MIXED', 'Mix', 'Přirozený výběr akcí'],
                  ['PATIENT_COMBO', 'Kombo', 'Více 2-karetních kombinací'],
                ] as Array<[TacticalShootingMode, string, string]>
              ).map(([val, title, desc]) => {
                const active = tactics.shooting === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateTactics({ shooting: val })}
                    className={`rounded-xl p-2 border text-left transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/18 t-text'
                        : 'border-[var(--border-color)] t-panel-inset t-text-sec'
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold">{title}</span>
                    <span className="block text-[8.5px] t-text-muted leading-tight mt-0.5">
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Physicality & Discipline */}
          <div className="t-panel p-3 space-y-2">
            <p className="font-heading text-xs font-bold t-text">Fyzický důraz a disciplína</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['DISCIPLINED', 'Čistě', 'Méně faulů, bonus k vypichování'],
                  ['NORMAL', 'Normál', 'Vyrovnaný důraz a buly'],
                  ['HEAVY_HITS', 'Tvrdě', 'Silné hity, více únavy i TM'],
                ] as Array<[TacticalPhysicalMode, string, string]>
              ).map(([val, title, desc]) => {
                const active = tactics.physical === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateTactics({ physical: val })}
                    className={`rounded-xl p-2 border text-left transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/18 t-text'
                        : 'border-[var(--border-color)] t-panel-inset t-text-sec'
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold">{title}</span>
                    <span className="block text-[8.5px] t-text-muted leading-tight mt-0.5">
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Line Rotation & Stamina Management */}
          <div className="t-panel p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="font-heading text-xs font-bold t-text">Vytížení lajn a Stamina</p>
              <span className="inline-flex items-center gap-0.5 text-[9.5px] font-mono-num text-emerald-400 font-bold">
                <Flame className="w-3 h-3" /> Vliv na únavu
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['STARS_HEAVY', '1.–2. lajna', 'Hvězdy častěji, rychleji se unaví'],
                  ['BALANCED_LINES', 'Střední', 'Standardní rozložení TOI'],
                  ['FOUR_LINES_FRESH', '4 lajny', 'Šetří Staminu pro závěr'],
                ] as Array<[TacticalRotationMode, string, string]>
              ).map(([val, title, desc]) => {
                const active = tactics.rotation === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onUpdateTactics({ rotation: val })}
                    className={`rounded-xl p-2 border text-left transition ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)]/18 t-text'
                        : 'border-[var(--border-color)] t-panel-inset t-text-sec'
                    }`}
                  >
                    <span className="block text-[11px] font-extrabold">{title}</span>
                    <span className="block text-[8.5px] t-text-muted leading-tight mt-0.5">
                      {desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Projected Impact Bars */}
          <div className="t-panel p-3 space-y-2">
            <p className="font-heading text-xs font-bold t-text">Profil nastavení v zápase</p>
            {[
              { label: 'Ofenzivní tlak', val: tacticalMeters.offense, color: '#0ea5e9' },
              { label: 'Pevnost obrany', val: tacticalMeters.defense, color: '#10b981' },
              { label: 'Spotřeba Staminy', val: tacticalMeters.staminaDrain, color: '#f59e0b' },
              { label: 'Riziko vyloučení', val: tacticalMeters.penaltyRisk, color: '#f43f5e' },
            ].map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="t-text-sec font-medium">{m.label}</span>
                  <span className="font-mono-num font-bold t-text">{m.val} %</span>
                </div>
                <div className="h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${m.val}%`, backgroundColor: m.color }}
                  />
                </div>
              </div>
            ))}
            <p className="text-[10px] t-text-muted pt-1 leading-snug">
              Taktika se automaticky přenese do každého živého 2D zápasu i rychlé simulace. Během utkání ji můžeš dál měnit na střídačce.
            </p>
          </div>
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
              {pickerCandidates.map(({ instance, template, vha, tec, unik, blk, vyd, inUse, naturalMatch }, candIdx) => (
                <div key={instance.instanceId} className="flex flex-col gap-1">
                  <div className="relative">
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
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInspectState({ source: 'PICKER', index: candIdx });
                      }}
                      className="absolute bottom-1.5 right-1.5 z-30 w-6 h-6 rounded-md bg-slate-950/80 border border-white/25 text-white flex items-center justify-center hover:bg-slate-900 transition"
                      title="Prohlédnout detail a listovat ← →"
                      aria-label={`Detail karty ${template.fullName}`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between px-1 text-[9px] font-mono-num gap-1">
                    <span className={naturalMatch ? 't-accent-text font-bold' : 't-text-muted'}>
                      {template.slot}({template.hand})
                    </span>
                    {renderConditionPill(instance) ??
                      (template.position === 'F' ? (
                        <span className="t-text-muted truncate">
                          VHA <strong className="t-text">{vha}</strong> · VÝD{' '}
                          <strong className="text-emerald-400">{vyd}</strong> · TEČ{' '}
                          <strong className="t-text">{tec}</strong>
                        </span>
                      ) : template.position === 'D' ? (
                        <span className="t-text-muted truncate">
                          BLK <strong className="t-text">{blk}</strong> · VÝD{' '}
                          <strong className="text-emerald-400">{vyd}</strong> · ÚNI{' '}
                          <strong className="t-text">{unik}</strong>
                        </span>
                      ) : (
                        <span className="t-text-muted">
                          ODL <strong className="text-emerald-400">{vyd}</strong>
                        </span>
                      ))}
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
      {activeInspectItem && inspectState && (
        <CardDetailModal
          template={activeInspectItem.template}
          instance={activeInspectItem.instance}
          items={activeInspectItems}
          currentIndex={inspectState.index}
          onSelectIndex={(nextIdx) =>
            setInspectState((prev) => (prev ? { ...prev, index: nextIdx } : null))
          }
          onClose={() => setInspectState(null)}
        />
      )}
    </div>
  );
};
