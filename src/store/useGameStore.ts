import { useCallback, useEffect, useState } from 'react';
import {
  CrestArchetype,
  LineFormation,
  OwnedCardInstance,
  PlayerTemplate,
  UserClubProfile,
} from '../types/game';
import { PLAYERS, getPlayerById } from '../data/players';
import { getEffectiveCardStats } from '../engine/cardMath';

const STORAGE_KEY = 'iceclash_profile_v1';

function makeInstanceId(templateId: string): string {
  return `inst-${templateId}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface NewClubInput {
  clubName: string;
  shortCode: string;
  primaryColor: string;
  secondaryColor: string;
  crest: CrestArchetype;
  jerseyPattern: 1 | 2 | 3 | 4 | 5;
  goalHornId: string;
}

/**
 * Generates a balanced 20-card Bronze/Silver Starter Roster (12 F, 6 D, 2 G)
 * from baseOvr 75–77 players so collecting upgrades immediately feels rewarding.
 */
function createStarterProfile(input: NewClubInput): UserClubProfile {
  const now = Date.now();
  const starterPool = PLAYERS.filter((p) => p.baseOvr >= 75 && p.baseOvr <= 77);

  const pickByPosition = (pos: 'F' | 'D' | 'G', count: number): PlayerTemplate[] => {
    const pool = shuffle(starterPool.filter((p) => p.position === pos));
    // Give starter a slight mix of OVR 75-77
    return pool.slice(0, count);
  };

  const forwards = pickByPosition('F', 12).sort((a, b) => b.baseOvr - a.baseOvr);
  const defenders = pickByPosition('D', 6).sort((a, b) => b.baseOvr - a.baseOvr);
  const goalies = pickByPosition('G', 2).sort((a, b) => b.baseOvr - a.baseOvr);

  const makeInst = (tpl: PlayerTemplate): OwnedCardInstance => ({
    instanceId: makeInstanceId(tpl.id),
    templateId: tpl.id,
    level: 1,
    xp: 0,
    isPro: false,
    acquiredAt: now,
  });

  const fInsts = forwards.map(makeInst);
  const dInsts = defenders.map(makeInst);
  const gInsts = goalies.map(makeInst);

  const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
    {
      lineNumber: 1,
      lw: fInsts[0]?.instanceId ?? null,
      c: fInsts[1]?.instanceId ?? null,
      rw: fInsts[2]?.instanceId ?? null,
      ld: dInsts[0]?.instanceId ?? null,
      rd: dInsts[1]?.instanceId ?? null,
    },
    {
      lineNumber: 2,
      lw: fInsts[3]?.instanceId ?? null,
      c: fInsts[4]?.instanceId ?? null,
      rw: fInsts[5]?.instanceId ?? null,
      ld: dInsts[2]?.instanceId ?? null,
      rd: dInsts[3]?.instanceId ?? null,
    },
    {
      lineNumber: 3,
      lw: fInsts[6]?.instanceId ?? null,
      c: fInsts[7]?.instanceId ?? null,
      rw: fInsts[8]?.instanceId ?? null,
      ld: dInsts[4]?.instanceId ?? null,
      rd: dInsts[5]?.instanceId ?? null,
    },
    {
      lineNumber: 4,
      lw: fInsts[9]?.instanceId ?? null,
      c: fInsts[10]?.instanceId ?? null,
      rw: fInsts[11]?.instanceId ?? null,
    },
  ];

  return {
    clubName: input.clubName.trim() || 'HC Polární Vlci',
    shortCode: (input.shortCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'PVL'),
    primaryColor: input.primaryColor,
    secondaryColor: input.secondaryColor,
    crest: input.crest,
    jerseyPattern: input.jerseyPattern,
    goalHornId: input.goalHornId,
    coins: 600,
    wins: 0,
    losses: 0,
    packsOpened: 0,
    collection: [...fInsts, ...dInsts, ...gInsts],
    lines,
    starterGoalieId: gInsts[0]?.instanceId ?? null,
    backupGoalieId: gInsts[1]?.instanceId ?? null,
  };
}

function loadProfile(): UserClubProfile | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserClubProfile;
    if (!parsed || !Array.isArray(parsed.collection) || !Array.isArray(parsed.lines)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export type SlotTarget =
  | { kind: 'LINE'; lineNumber: 1 | 2 | 3 | 4; slot: 'lw' | 'c' | 'rw' | 'ld' | 'rd' }
  | { kind: 'GOALIE'; role: 'starter' | 'backup' };

export function useGameStore() {
  const [profile, setProfile] = useState<UserClubProfile | null>(() => loadProfile());

  useEffect(() => {
    try {
      if (profile) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [profile]);

  const createClub = useCallback((input: NewClubInput) => {
    setProfile(createStarterProfile(input));
  }, []);

  const updateClubIdentity = useCallback((patch: Partial<NewClubInput>) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        ...(patch.clubName !== undefined ? { clubName: patch.clubName } : {}),
        ...(patch.shortCode !== undefined
          ? {
              shortCode:
                patch.shortCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || prev.shortCode,
            }
          : {}),
        ...(patch.primaryColor !== undefined ? { primaryColor: patch.primaryColor } : {}),
        ...(patch.secondaryColor !== undefined ? { secondaryColor: patch.secondaryColor } : {}),
        ...(patch.crest !== undefined ? { crest: patch.crest } : {}),
        ...(patch.jerseyPattern !== undefined ? { jerseyPattern: patch.jerseyPattern } : {}),
        ...(patch.goalHornId !== undefined ? { goalHornId: patch.goalHornId } : {}),
      };
    });
  }, []);

  const assignCardToSlot = useCallback((target: SlotTarget, instanceId: string) => {
    setProfile((prev) => {
      if (!prev) return prev;

      // Remove instanceId from any current slot so a card is never duplicated across lines
      const nextLines = prev.lines.map((line) => ({
        ...line,
        lw: line.lw === instanceId ? null : line.lw,
        c: line.c === instanceId ? null : line.c,
        rw: line.rw === instanceId ? null : line.rw,
        ld: line.ld === instanceId ? null : line.ld,
        rd: line.rd === instanceId ? null : line.rd,
      })) as [LineFormation, LineFormation, LineFormation, LineFormation];

      let nextStarter = prev.starterGoalieId === instanceId ? null : prev.starterGoalieId;
      let nextBackup = prev.backupGoalieId === instanceId ? null : prev.backupGoalieId;

      if (target.kind === 'GOALIE') {
        if (target.role === 'starter') nextStarter = instanceId;
        else nextBackup = instanceId;
      } else {
        const idx = target.lineNumber - 1;
        nextLines[idx] = {
          ...nextLines[idx],
          [target.slot]: instanceId,
        };
      }

      return {
        ...prev,
        lines: nextLines,
        starterGoalieId: nextStarter,
        backupGoalieId: nextBackup,
      };
    });
  }, []);

  const autoOptimizeLineup = useCallback(() => {
    setProfile((prev) => {
      if (!prev) return prev;
      const scored = prev.collection
        .map((inst) => {
          const tpl = getPlayerById(inst.templateId);
          if (!tpl) return null;
          return { inst, tpl, ovr: getEffectiveCardStats(tpl, inst).ovr };
        })
        .filter((x): x is { inst: OwnedCardInstance; tpl: PlayerTemplate; ovr: number } => Boolean(x))
        .sort((a, b) => b.ovr - a.ovr);

      const usedTemplates = new Set<string>();
      const pickBest = (pos: 'F' | 'D' | 'G', count: number) => {
        const picked: OwnedCardInstance[] = [];
        // Prefer unique templateIds first
        for (const item of scored) {
          if (picked.length >= count) break;
          if (item.tpl.position === pos && !usedTemplates.has(item.tpl.id)) {
            usedTemplates.add(item.tpl.id);
            picked.push(item.inst);
          }
        }
        // Fallback if player owns duplicates only
        if (picked.length < count) {
          for (const item of scored) {
            if (picked.length >= count) break;
            if (item.tpl.position === pos && !picked.some((p) => p.instanceId === item.inst.instanceId)) {
              picked.push(item.inst);
            }
          }
        }
        return picked;
      };

      const fs = pickBest('F', 12);
      const ds = pickBest('D', 6);
      const gs = pickBest('G', 2);

      const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
        {
          lineNumber: 1,
          lw: fs[0]?.instanceId ?? null,
          c: fs[1]?.instanceId ?? null,
          rw: fs[2]?.instanceId ?? null,
          ld: ds[0]?.instanceId ?? null,
          rd: ds[1]?.instanceId ?? null,
        },
        {
          lineNumber: 2,
          lw: fs[3]?.instanceId ?? null,
          c: fs[4]?.instanceId ?? null,
          rw: fs[5]?.instanceId ?? null,
          ld: ds[2]?.instanceId ?? null,
          rd: ds[3]?.instanceId ?? null,
        },
        {
          lineNumber: 3,
          lw: fs[6]?.instanceId ?? null,
          c: fs[7]?.instanceId ?? null,
          rw: fs[8]?.instanceId ?? null,
          ld: ds[4]?.instanceId ?? null,
          rd: ds[5]?.instanceId ?? null,
        },
        {
          lineNumber: 4,
          lw: fs[9]?.instanceId ?? null,
          c: fs[10]?.instanceId ?? null,
          rw: fs[11]?.instanceId ?? null,
        },
      ];

      return {
        ...prev,
        lines,
        starterGoalieId: gs[0]?.instanceId ?? null,
        backupGoalieId: gs[1]?.instanceId ?? null,
      };
    });
  }, []);

  const openPack = useCallback((templateIds: string[], cost: number): OwnedCardInstance[] => {
    const now = Date.now();
    const newInstances: OwnedCardInstance[] = templateIds.map((tid) => ({
      instanceId: makeInstanceId(tid),
      templateId: tid,
      level: 1,
      xp: 0,
      isPro: false,
      acquiredAt: now,
    }));

    setProfile((prev) => {
      if (!prev || prev.coins < cost) return prev;
      return {
        ...prev,
        coins: prev.coins - cost,
        packsOpened: prev.packsOpened + 1,
        collection: [...newInstances, ...prev.collection],
      };
    });

    return newInstances;
  }, []);

  const addCoins = useCallback((amount: number) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return { ...prev, coins: Math.max(0, prev.coins + amount) };
    });
  }, []);

  const resetClub = useCallback(() => {
    setProfile(null);
  }, []);

  return {
    profile,
    createClub,
    updateClubIdentity,
    assignCardToSlot,
    autoOptimizeLineup,
    openPack,
    addCoins,
    resetClub,
  };
}
