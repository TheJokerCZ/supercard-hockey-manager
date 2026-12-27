import React, { useState } from 'react';
import { Coins, Package, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  RARITY_ORDER,
  UserClubProfile,
  getRarityFromOvr,
} from '../../types/game';
import { PLAYERS, getPlayerById } from '../../data/players';
import { HockeyCard } from '../card/HockeyCard';
import { CardDetailModal, InspectableCardItem } from '../card/CardDetailModal';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

interface ShopScreenProps {
  profile: UserClubProfile;
  isAdmin?: boolean;
  onOpenPack: (templateIds: string[], cost: number, packName?: string) => OwnedCardInstance[];
  onAddCoins: (amount: number) => void;
}

interface PackDef {
  id: string;
  name: string;
  tierTag: string;
  cost: number;
  cardsCount: number;
  description: string;
  pillBg: string;
  pillText: string;
  accentHex: string;
  odds: Array<{ label: string; pct: string }>;
  minOvr: number;
  maxOvr: number;
  guaranteedMinOvr: number;
  rollPool: () => Array<{ min: number; max: number; weight: number }>;
}

const PACK_DEFS: PackDef[] = [
  {
    id: 'victory',
    name: 'Copper & Authentics',
    tierTag: 'BASE',
    cost: 100,
    cardsCount: 3,
    description: 'Měděné karty Copper a bílé Rookie/Prime Authentics (75–80 OVR).',
    pillBg: 'rgba(180, 108, 60, 0.20)',
    pillText: '#F1C194',
    accentHex: '#B46C3C',
    odds: [
      { label: 'Copper', pct: '65 %' },
      { label: 'Authentics', pct: '28 %' },
      { label: 'Gold Arch', pct: '7 %' },
    ],
    minOvr: 75,
    maxOvr: 80,
    guaranteedMinOvr: 76,
    rollPool: () => [
      { min: 75, max: 76, weight: 65 },
      { min: 77, max: 78, weight: 28 },
      { min: 79, max: 80, weight: 7 },
    ],
  },
  {
    id: 'gold-edition',
    name: 'Gold Edition Hobby',
    tierTag: '/199',
    cost: 250,
    cardsCount: 3,
    description: 'Garance 79+ OVR, limitované Gold Arch /199 a šance na jersey Patch /50.',
    pillBg: 'rgba(202, 162, 74, 0.22)',
    pillText: '#FDE68A',
    accentHex: '#CAA24A',
    odds: [
      { label: 'Authentics', pct: '30 %' },
      { label: 'Gold Arch', pct: '62 %' },
      { label: 'Game Patch', pct: '8 %' },
    ],
    minOvr: 77,
    maxOvr: 84,
    guaranteedMinOvr: 79,
    rollPool: () => [
      { min: 77, max: 78, weight: 30 },
      { min: 79, max: 80, weight: 42 },
      { min: 81, max: 82, weight: 20 },
      { min: 83, max: 84, weight: 8 },
    ],
  },
  {
    id: 'game-patch',
    name: 'Authentic Patch Box',
    tierTag: 'PATCH /50',
    cost: 500,
    cardsCount: 3,
    description: 'Prémiový box s garancí 82+ OVR, látkovými Patch /50 a Immortal ★ /10.',
    pillBg: 'rgba(56, 189, 248, 0.20)',
    pillText: '#7DD3FC',
    accentHex: '#38BDF8',
    odds: [
      { label: 'Gold Arch', pct: '36 %' },
      { label: 'Game Patch', pct: '44 %' },
      { label: 'Immortal ★', pct: '20 %' },
    ],
    minOvr: 81,
    maxOvr: 85,
    guaranteedMinOvr: 82,
    rollPool: () => [
      { min: 81, max: 82, weight: 36 },
      { min: 83, max: 84, weight: 44 },
      { min: 85, max: 85, weight: 20 },
    ],
  },
];

function drawFromPack(pack: PackDef): PlayerTemplate[] {
  const ranges = pack.rollPool();
  const pickByRange = (min: number, max: number, exclude: Set<string>): PlayerTemplate => {
    const candidates = PLAYERS.filter(
      (p) => p.baseOvr >= min && p.baseOvr <= max && !exclude.has(p.id)
    );
    const pool = candidates.length > 0 ? candidates : PLAYERS.filter((p) => p.baseOvr >= pack.minOvr);
    return pool[Math.floor(Math.random() * pool.length)] ?? PLAYERS[0];
  };

  const results: PlayerTemplate[] = [];
  const used = new Set<string>();
  for (let i = 0; i < pack.cardsCount; i++) {
    if (i === pack.cardsCount - 1) {
      const guaranteed = pickByRange(pack.guaranteedMinOvr, pack.maxOvr, used);
      used.add(guaranteed.id);
      results.push(guaranteed);
      continue;
    }
    const totalW = ranges.reduce((s, r) => s + r.weight, 0);
    let roll = Math.random() * totalW;
    let chosen = ranges[0];
    for (const r of ranges) {
      roll -= r.weight;
      if (roll <= 0) {
        chosen = r;
        break;
      }
    }
    const tpl = pickByRange(chosen.min, chosen.max, used);
    used.add(tpl.id);
    results.push(tpl);
  }
  return results;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  profile,
  isAdmin = false,
  onOpenPack,
  onAddCoins,
}) => {
  const { prefs } = useAudioPreferences();
  const packAudioOn = prefs.masterEnabled && prefs.categories.packsAndCards;

  const [revealState, setRevealState] = useState<{
    packName: string;
    cards: Array<{ instance: OwnedCardInstance; template: PlayerTemplate; revealed: boolean }>;
  } | null>(null);
  const [inspectIndex, setInspectIndex] = useState<number | null>(null);

  const handleBuy = (pack: PackDef) => {
    if (profile.coins < pack.cost) {
      audio.playError();
      return;
    }
    audio.playFoilTear();
    const templates = drawFromPack(pack);
    const created = onOpenPack(templates.map((t) => t.id), pack.cost, pack.name);
    const items = created
      .map((inst) => {
        const tpl = getPlayerById(inst.templateId);
        return tpl ? { instance: inst, template: tpl, revealed: false } : null;
      })
      .filter((x): x is { instance: OwnedCardInstance; template: PlayerTemplate; revealed: boolean } => Boolean(x));

    setRevealState({ packName: pack.name, cards: items });
  };

  const revealSingle = (idx: number) => {
    setRevealState((prev) => {
      if (!prev) return prev;
      const target = prev.cards[idx];
      if (!target || target.revealed) return prev;
      audio.playCardReveal(getRarityFromOvr(target.template.baseOvr));
      return { ...prev, cards: prev.cards.map((c, i) => (i === idx ? { ...c, revealed: true } : c)) };
    });
  };

  const revealAll = () => {
    setRevealState((prev) => {
      if (!prev) return prev;
      const highestRarity = prev.cards.reduce(
        (best, c) => {
          const r = getRarityFromOvr(c.template.baseOvr);
          return RARITY_ORDER.indexOf(r) > RARITY_ORDER.indexOf(best) ? r : best;
        },
        getRarityFromOvr(prev.cards[0]?.template.baseOvr ?? 75)
      );
      audio.playCardReveal(highestRarity);
      return { ...prev, cards: prev.cards.map((c) => ({ ...c, revealed: true })) };
    });
  };

  const allRevealed = revealState ? revealState.cards.every((c) => c.revealed) : false;
  const revealedInspectItems: InspectableCardItem[] = revealState
    ? revealState.cards
        .filter((c) => c.revealed)
        .map((c, idx) => ({
          key: c.instance.instanceId,
          template: c.template,
          instance: c.instance,
          contextLabel: `${revealState.packName} · ${idx + 1}`,
        }))
    : [];
  const inspectedPackCard =
    inspectIndex !== null && revealedInspectItems[inspectIndex]
      ? revealedInspectItems[inspectIndex]
      : null;

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-lg font-bold t-text leading-tight">Obchod a balíčky</h1>
          <p className="text-[11px] t-text-muted">Otevírej série karet a rozšiřuj kádr</p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => audio.toggleCategory('packsAndCards')}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition ${
              packAudioOn ? 't-btn-ghost t-accent-text' : 't-btn-ghost t-text-muted opacity-65'
            }`}
            title={
              !prefs.masterEnabled
                ? 'Hlavní zvuk je vypnutý'
                : packAudioOn
                ? 'Vypnout zvuky balíčků a karet'
                : 'Zapnout zvuky balíčků a karet'
            }
            aria-label="Přepnout zvuky balíčků a karet"
          >
            {packAudioOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {isAdmin && (
            <button
              onClick={() => {
                audio.playCoinReward();
                onAddCoins(500);
              }}
              className="rounded-lg t-badge-warn px-2.5 py-1 text-[10.5px] font-semibold font-mono-num"
            >
              +500 (Dev)
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {PACK_DEFS.map((pack) => {
          const canAfford = profile.coins >= pack.cost;
          return (
            <div key={pack.id} className="t-panel overflow-hidden">
              <div className="h-[3px] w-full" style={{ backgroundColor: pack.accentHex }} />
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className="w-11 h-13 rounded-xl border flex flex-col items-center justify-center shrink-0"
                      style={{ borderColor: pack.accentHex, backgroundColor: pack.pillBg, color: pack.pillText }}
                    >
                      <Package className="w-5 h-5" />
                      <span className="font-mono-num text-[9px] font-bold">×{pack.cardsCount}</span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-heading text-[15px] font-bold t-text leading-tight">
                          {pack.name}
                        </h2>
                        <span
                          className="rounded-full px-1.5 py-0.5 font-mono-num text-[9px] font-bold"
                          style={{ backgroundColor: pack.pillBg, color: pack.pillText }}
                        >
                          {pack.tierTag}
                        </span>
                      </div>
                      <p className="text-[11px] t-text-muted mt-0.5 leading-snug">
                        {pack.description}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {pack.odds.map((o) => (
                    <span key={o.label} className="t-panel-inset px-2 py-0.5 text-[10px] font-mono-num t-text-sec">
                      {o.label}: <strong className="t-text">{o.pct}</strong>
                    </span>
                  ))}
                </div>

                <button
                  onClick={() => handleBuy(pack)}
                  disabled={!canAfford}
                  className={`mt-3 w-full py-2.5 px-4 flex items-center justify-center gap-2 text-xs font-semibold ${
                    canAfford ? 't-btn-primary' : 't-chip opacity-50 cursor-not-allowed'
                  }`}
                >
                  <Coins className="w-3.5 h-3.5" />
                  Koupit za {pack.cost} mincí
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {revealState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 animate-subtle-pop">
          <div className="t-modal w-full max-w-[408px] max-h-[88dvh] flex flex-col overflow-hidden p-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-[10px] font-mono-num t-accent-text font-semibold">OTEVŘENÝ BALÍČEK</p>
                <h3 className="font-heading text-lg font-bold t-text leading-tight">
                  {revealState.packName}
                </h3>
              </div>
              {allRevealed && (
                <button onClick={() => setRevealState(null)} className="w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-2 gap-2.5">
              {revealState.cards.map((item, idx) =>
                item.revealed ? (
                  <div key={item.instance.instanceId} className={`animate-pack-burst ${idx === 2 ? 'col-span-2 w-[210px] mx-auto' : ''}`}>
                    <HockeyCard
                      template={item.template}
                      instance={item.instance}
                      size="grid"
                      onClick={() => {
                        const rIdx = revealedInspectItems.findIndex(
                          (x) => x.key === item.instance.instanceId
                        );
                        setInspectIndex(rIdx >= 0 ? rIdx : 0);
                      }}
                    />
                  </div>
                ) : (
                  <button
                    key={item.instance.instanceId}
                    onClick={() => revealSingle(idx)}
                    className={`aspect-[3/4.2] t-panel-inset border-2 border-dashed flex flex-col items-center justify-center hover:opacity-90 transition ${
                      idx === 2 ? 'col-span-2 w-[190px] mx-auto' : 'w-full'
                    }`}
                  >
                    <Sparkles className="w-5 h-5 t-accent-text" />
                    <span className="text-xs font-semibold t-text mt-1.5">Otočit kartu</span>
                  </button>
                )
              )}
            </div>

            <div className="mt-4">
              {!allRevealed ? (
                <button onClick={revealAll} className="w-full t-btn-primary py-2.5 text-sm">
                  Otočit všechny karty
                </button>
              ) : (
                <button
                  onClick={() => {
                    setRevealState(null);
                  }}
                  className="w-full t-btn-primary py-2.5 text-sm"
                >
                  Uložit do sbírky
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {inspectedPackCard && inspectIndex !== null && (
        <CardDetailModal
          template={inspectedPackCard.template}
          instance={inspectedPackCard.instance}
          items={revealedInspectItems}
          currentIndex={inspectIndex}
          onSelectIndex={setInspectIndex}
          onClose={() => setInspectIndex(null)}
        />
      )}
    </div>
  );
};
