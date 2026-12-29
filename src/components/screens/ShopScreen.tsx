import React, { useState } from 'react';
import { Coins, Lock, Volume2, VolumeX } from 'lucide-react';
import { OwnedCardInstance, UserClubProfile } from '../../types/game';
import { getPlayerById } from '../../data/players';
import {
  PACK_DEFS,
  PackDef,
  drawSortedPackTemplates,
} from '../../engine/packEngine';
import { FoilPackArt } from '../shop/FoilPackArt';
import { PackOpeningStage, PackRevealCard } from '../shop/PackOpeningStage';
import { audio, useAudioPreferences } from '../../audio/audioEngine';

interface ShopScreenProps {
  profile: UserClubProfile;
  isAdmin?: boolean;
  isRegistered?: boolean;
  onRequireAuth?: () => void;
  onOpenPack: (templateIds: string[], cost: number, packName?: string) => OwnedCardInstance[];
  onAddCoins: (amount: number) => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  profile,
  isAdmin = false,
  isRegistered = false,
  onRequireAuth,
  onOpenPack,
  onAddCoins,
}) => {
  const { prefs } = useAudioPreferences();
  const packAudioOn = prefs.masterEnabled && prefs.categories.packsAndCards;

  const [openingSession, setOpeningSession] = useState<{
    sessionId: number;
    pack: PackDef;
    cards: PackRevealCard[];
  } | null>(null);

  const handleBuy = (pack: PackDef) => {
    if (!isRegistered) {
      onRequireAuth?.();
      return;
    }
    if (profile.coins < pack.cost) {
      audio.playError();
      return;
    }

    const templates = drawSortedPackTemplates(pack);
    const created = onOpenPack(
      templates.map((t) => t.id),
      pack.cost,
      pack.name
    );
    if (created.length === 0) return;

    // Preserve ascending weakest -> strongest order of drawn templates
    const remaining = [...created];
    const items: PackRevealCard[] = [];
    for (const tpl of templates) {
      const matchIdx = remaining.findIndex((inst) => inst.templateId === tpl.id);
      const inst = matchIdx >= 0 ? remaining.splice(matchIdx, 1)[0] : undefined;
      const resolvedTpl = getPlayerById(tpl.id) ?? tpl;
      items.push({ template: resolvedTpl, instance: inst });
    }

    setOpeningSession({
      sessionId: Date.now() + Math.random(),
      pack,
      cards: items,
    });
  };

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-heading text-lg font-bold t-text leading-tight">Obchod a balíčky</h1>
          <p className="text-[11px] t-text-muted">
            Roztrhni balíček přejetím prstu · 83+ OVR Walkout &amp; Goal Horn
          </p>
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

      {!isRegistered && (
        <div className="t-panel p-3.5 border-[#0a9cff]/40 bg-[#0a9cff]/10 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#0a9cff]/20 border border-[#0a9cff]/40 text-[#7dd3fc] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <p className="font-heading text-[13px] font-bold t-text leading-tight">
                Otevírání balíčků vyžaduje účet
              </p>
              <p className="text-[11px] t-text-muted mt-0.5 leading-snug">
                Přihlas se nebo se zdarma registruj, aby se ti karty a mince ukládaly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onRequireAuth?.()}
            className="shrink-0 nhl-cta-pill px-3 py-2 text-[11px]"
          >
            Přihlásit / Registrovat
          </button>
        </div>
      )}

      <div className="space-y-3">
        {PACK_DEFS.map((pack) => {
          const canAfford = profile.coins >= pack.cost;
          const clickable = !isRegistered || canAfford;
          return (
            <div key={pack.id} className="t-panel overflow-hidden group">
              <div className="h-[3px] w-full" style={{ backgroundColor: pack.accentHex }} />
              <div className="p-3.5 sm:p-4">
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleBuy(pack)}
                    disabled={!clickable}
                    className={`shrink-0 transition-transform duration-200 ${
                      clickable ? 'group-hover:-translate-y-0.5 group-hover:scale-[1.03] cursor-pointer' : 'opacity-60 cursor-not-allowed'
                    }`}
                    aria-label={isRegistered ? `Koupit ${pack.name}` : `Přihlásit se pro otevření ${pack.name}`}
                  >
                    <FoilPackArt pack={pack} size="card" interactiveSheen={isRegistered && canAfford} />
                  </button>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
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

                    <div className="flex flex-wrap gap-1">
                      {pack.odds.map((o) => (
                        <span
                          key={o.label}
                          className="t-panel-inset px-1.5 py-0.5 text-[9.5px] font-mono-num t-text-sec"
                        >
                          {o.label}: <strong className="t-text">{o.pct}</strong>
                        </span>
                      ))}
                    </div>

                    <button
                      onClick={() => handleBuy(pack)}
                      disabled={isRegistered && !canAfford}
                      className={`w-full py-2 px-3 flex items-center justify-center gap-1.5 text-xs font-semibold ${
                        !isRegistered
                          ? 'nhl-outline-btn'
                          : canAfford
                          ? 't-btn-primary'
                          : 't-chip opacity-50 cursor-not-allowed'
                      }`}
                    >
                      {!isRegistered ? (
                        <>
                          <Lock className="w-3.5 h-3.5" />
                          Přihlásit se pro otevření ({pack.cost} mincí)
                        </>
                      ) : (
                        <>
                          <Coins className="w-3.5 h-3.5" />
                          Koupit za {pack.cost} mincí
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {openingSession && (
        <PackOpeningStage
          key={openingSession.sessionId}
          pack={openingSession.pack}
          cards={openingSession.cards}
          effectPreset="legacy"
          suspenseMode="walkout"
          suspenseDurationSec={3.0}
          goalHornMinOvr={83}
          closeLabel="Uložit do sbírky"
          openAnotherLabel={`Otevřít další (${openingSession.pack.cost} mincí)`}
          onClose={() => setOpeningSession(null)}
          onOpenAnother={
            profile.coins >= openingSession.pack.cost
              ? () => handleBuy(openingSession.pack)
              : undefined
          }
        />
      )}
    </div>
  );
};
