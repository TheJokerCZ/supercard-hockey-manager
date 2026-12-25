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

function arrangeForwardsIntoTrios(
  items: Array<{ inst: OwnedCardInstance; tpl: PlayerTemplate; ovr: number; vha: number }>
): Array<{ lw: string | null; c: string | null; rw: string | null }> {
  const remaining = [...items];

  const popBest = (scoreFn: (x: (typeof items)[number]) => number): string | null => {
    if (remaining.length === 0) return null;
    let bestIdx = 0;
    let bestScore = scoreFn(remaining[0]);
    for (let i = 1; i < remaining.length; i++) {
      const sc = scoreFn(remaining[i]);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return remaining.splice(bestIdx, 1)[0].inst.instanceId;
  };

  // Pick 4 best faceoff/OVR centers first so every line has a true Center on buly
  const centers: Array<string | null> = [];
  for (let l = 0; l < 4; l++) {
    centers.push(
      popBest((x) => x.ovr * 1.0 + x.vha * 0.45 + (x.tpl.slot === 'C' ? 8 : 0))
    );
  }

  const trios: Array<{ lw: string | null; c: string | null; rw: string | null }> = [];
  for (let l = 0; l < 4; l++) {
    const lw = popBest((x) => x.ovr + (x.tpl.slot === 'LW' ? 2.5 : x.tpl.slot === 'RW' ? 0.5 : 0));
    const rw = popBest((x) => x.ovr + (x.tpl.slot === 'RW' ? 2.5 : x.tpl.slot === 'LW' ? 0.5 : 0));
    trios.push({ lw, c: centers[l] ?? null, rw });
  }
  return trios;
}

function arrangeDefendersIntoPairs(
  items: Array<{ inst: OwnedCardInstance; tpl: PlayerTemplate; ovr: number }>
): Array<{ ld: string | null; rd: string | null }> {
  const remaining = [...items];
  const popBest = (preferSlot: 'LD' | 'RD'): string | null => {
    if (remaining.length === 0) return null;
    let bestIdx = 0;
    let bestScore = remaining[0].ovr + (remaining[0].tpl.slot === preferSlot ? 2 : 0);
    for (let i = 1; i < remaining.length; i++) {
      const sc = remaining[i].ovr + (remaining[i].tpl.slot === preferSlot ? 2 : 0);
      if (sc > bestScore) {
        bestScore = sc;
        bestIdx = i;
      }
    }
    return remaining.splice(bestIdx, 1)[0].inst.instanceId;
  };

  const pairs: Array<{ ld: string | null; rd: string | null }> = [];
  for (let p = 0; p < 3; p++) {
    pairs.push({ ld: popBest('LD'), rd: popBest('RD') });
  }
  return pairs;
}

/**
 * Generates a balanced 20-card Bronze/Silver Starter Roster (12 F with at least 4 Centers, 6 D, 2 G)
 * from baseOvr 75–77 players so collecting upgrades immediately feels rewarding.
 */
function createStarterProfile(input: NewClubInput): UserClubProfile {
  const now = Date.now();
  const starterPool = PLAYERS.filter((p) => p.baseOvr >= 75 && p.baseOvr <= 77);

  const centersPool = shuffle(starterPool.filter((p) => p.position === 'F' && p.slot === 'C')).slice(0, 4);
  const centerIds = new Set(centersPool.map((p) => p.id));
  const wingsPool = shuffle(
    starterPool.filter((p) => p.position === 'F' && !centerIds.has(p.id))
  ).slice(0, 8);

  const forwards = [...centersPool, ...wingsPool].sort((a, b) => b.baseOvr - a.baseOvr);
  const defenders = shuffle(starterPool.filter((p) => p.position === 'D'))
    .slice(0, 6)
    .sort((a, b) => b.baseOvr - a.baseOvr);
  const goalies = shuffle(starterPool.filter((p) => p.position === 'G'))
    .slice(0, 2)
    .sort((a, b) => b.baseOvr - a.baseOvr);

  const makeInst = (tpl: PlayerTemplate): OwnedCardInstance => ({
    instanceId: makeInstanceId(tpl.id),
    templateId: tpl.id,
    level: 1,
    xp: 0,
    isPro: false,
    acquiredAt: now,
  });

  const fItems = forwards.map((tpl) => {
    const inst = makeInst(tpl);
    const eff = getEffectiveCardStats(tpl, inst);
    return { inst, tpl, ovr: eff.ovr, vha: eff.skaterSubStats?.vha ?? 65 };
  });
  const dItems = defenders.map((tpl) => {
    const inst = makeInst(tpl);
    return { inst, tpl, ovr: getEffectiveCardStats(tpl, inst).ovr };
  });
  const gInsts = goalies.map(makeInst);

  const trios = arrangeForwardsIntoTrios(fItems);
  const pairs = arrangeDefendersIntoPairs(dItems);

  const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
    { lineNumber: 1, ...trios[0], ...pairs[0] },
    { lineNumber: 2, ...trios[1], ...pairs[1] },
    { lineNumber: 3, ...trios[2], ...pairs[2] },
    { lineNumber: 4, ...trios[3] },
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
    collection: [...fItems.map((x) => x.inst), ...dItems.map((x) => x.inst), ...gInsts],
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
          const eff = getEffectiveCardStats(tpl, inst);
          return {
            inst,
            tpl,
            ovr: eff.ovr,
            vha: eff.skaterSubStats?.vha ?? 60,
          };
        })
        .filter(
          (
            x
          ): x is {
            inst: OwnedCardInstance;
            tpl: PlayerTemplate;
            ovr: number;
            vha: number;
          } => Boolean(x)
        )
        .sort((a, b) => b.ovr - a.ovr);

      const usedTemplates = new Set<string>();
      const pickBestItems = (pos: 'F' | 'D' | 'G', count: number) => {
        const picked: typeof scored = [];
        for (const item of scored) {
          if (picked.length >= count) break;
          if (item.tpl.position === pos && !usedTemplates.has(item.tpl.id)) {
            usedTemplates.add(item.tpl.id);
            picked.push(item);
          }
        }
        if (picked.length < count) {
          for (const item of scored) {
            if (picked.length >= count) break;
            if (
              item.tpl.position === pos &&
              !picked.some((p) => p.inst.instanceId === item.inst.instanceId)
            ) {
              picked.push(item);
            }
          }
        }
        return picked;
      };

      const fs = pickBestItems('F', 12);
      const ds = pickBestItems('D', 6);
      const gs = pickBestItems('G', 2);

      const trios = arrangeForwardsIntoTrios(fs);
      const pairs = arrangeDefendersIntoPairs(ds);

      const lines: [LineFormation, LineFormation, LineFormation, LineFormation] = [
        { lineNumber: 1, ...trios[0], ...pairs[0] },
        { lineNumber: 2, ...trios[1], ...pairs[1] },
        { lineNumber: 3, ...trios[2], ...pairs[2] },
        { lineNumber: 4, ...trios[3] },
      ];

      return {
        ...prev,
        lines,
        starterGoalieId: gs[0]?.inst.instanceId ?? null,
        backupGoalieId: gs[1]?.inst.instanceId ?? null,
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

  const recordMatchResult = useCallback((won: boolean, coinReward: number) => {
    setProfile((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        wins: prev.wins + (won ? 1 : 0),
        losses: prev.losses + (won ? 0 : 1),
        coins: Math.max(0, prev.coins + coinReward),
      };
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
    recordMatchResult,
    resetClub,
  };
}
