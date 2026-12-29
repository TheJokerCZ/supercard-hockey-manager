import React, { useState } from 'react';
import { CheckCircle2, Loader2, LogIn, LogOut, Star, UserPlus } from 'lucide-react';
import { CrestArchetype } from '../../types/game';
import type { CloudAccountState } from '../../hooks/useCloudAccount';
import { ALL_CREST_OPTIONS, ClubCrest } from '../club/ClubCrest';
import { JERSEY_DESIGN_LIST, PlayerKitGraphic } from '../card/PlayerKitGraphic';
import { GoalHornPicker } from '../audio/GoalHornPicker';
import { DEFAULT_GOAL_HORN_ID } from '../../audio/goalHorns';
import { audio } from '../../audio/audioEngine';
import { NewClubInput } from '../../store/useGameStore';

export const CLUB_PALETTES: Array<{ id: string; label: string; primary: string; secondary: string }> = [
  { id: 'royal', label: 'Královská', primary: '#1D4ED8', secondary: '#E2E8F0' },
  { id: 'crimson', label: 'Karmín', primary: '#DC2626', secondary: '#18181B' },
  { id: 'arctic', label: 'Polární', primary: '#0284C7', secondary: '#E2E8F0' },
  { id: 'emerald', label: 'Smaragd', primary: '#059669', secondary: '#F8FAFC' },
  { id: 'gold', label: 'Zlatá', primary: '#B45309', secondary: '#1C1917' },
  { id: 'obsidian', label: 'Obsidián', primary: '#18181B', secondary: '#F59E0B' },
  { id: 'teal', label: 'Laguna', primary: '#0D9488', secondary: '#F97316' },
  { id: 'violet', label: 'Indigo', primary: '#4338CA', secondary: '#E2E8F0' },
  { id: 'burgundy', label: 'Vínová', primary: '#9F1239', secondary: '#FBBF24' },
  { id: 'slate', label: 'Ocel', primary: '#334155', secondary: '#38BDF8' },
];

interface OnboardingScreenProps {
  onCreateClub: (input: NewClubInput) => void;
  account: CloudAccountState;
  onOpenAccount: (mode: 'SIGNIN' | 'REGISTER') => void;
  isCheckingCloud?: boolean;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onCreateClub,
  account,
  onOpenAccount,
  isCheckingCloud = false,
}) => {
  const [clubName, setClubName] = useState('HC Polární Vlci');
  const [shortCode, setShortCode] = useState('PVL');
  const [palette, setPalette] = useState(CLUB_PALETTES[0]);
  const [crest, setCrest] = useState<CrestArchetype>('kodiaks');
  const [jerseyPattern, setJerseyPattern] = useState<number>(1);
  const [goalHornId, setGoalHornId] = useState(DEFAULT_GOAL_HORN_ID);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    audio.playCardReveal('DIAMOND');
    onCreateClub({
      clubName: clubName.trim() || 'HC Polární Vlci',
      shortCode: shortCode.trim().toUpperCase().slice(0, 3) || 'PVL',
      primaryColor: palette.primary,
      secondaryColor: palette.secondary,
      crest,
      jerseyPattern,
      goalHornId,
    });
  };

  if (isCheckingCloud) {
    return (
      <div className="min-h-dvh w-full flex flex-col items-center justify-center p-4">
        <div className="t-modal w-full max-w-[340px] p-6 text-center space-y-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#0a9cff] mx-auto" />
          <h2 className="font-heading text-base font-bold t-text">Načítám klub z cloudu…</h2>
          <p className="text-xs t-text-muted">Kontroluji přihlášený účet a uložený postup.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh w-full flex flex-col items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="t-app-shell w-full max-w-[430px] h-dvh sm:h-[868px] sm:max-h-[95dvh] sm:rounded-[30px] flex flex-col overflow-hidden"
      >
        <div className="pt-safe px-5 pt-5 pb-4 border-b border-[var(--border-color)] text-center">
          <span className="inline-block rounded-full t-accent-pill px-2.5 py-0.5 text-[10.5px] font-semibold">
            Prime Ice League
          </span>
          <h1 className="mt-1.5 font-heading text-2xl font-bold t-text">
            Založení klubu
          </h1>
          <p className="text-xs t-text-muted mt-0.5">
            Přizpůsob klubovou identitu a otevři první balíček karet
          </p>

          {account.isPermanentAccount ? (
            <div className="mt-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 px-3 py-2 flex items-center justify-between gap-2 text-left">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <p className="text-[11px] font-semibold text-emerald-200 truncate">
                  Přihlášen: {account.user?.email ?? account.providerLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void account.signOutAndClear()}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 px-2 py-1 text-[10px] font-semibold text-white transition"
              >
                <LogOut className="w-3 h-3" />
                Jiný účet / Odhlásit
              </button>
            </div>
          ) : (
            <div className="mt-3 rounded-xl bg-[#0a9cff]/10 border border-[#0a9cff]/30 p-2.5 space-y-2 text-center">
              <p className="text-[10.5px] text-sky-100 leading-snug">
                Pro hraní zápasů, otevírání balíčků a ukládání postupu je vyžadováno přihlášení.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAccount('SIGNIN')}
                  className="nhl-outline-btn py-1.5 text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Přihlásit se
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAccount('REGISTER')}
                  className="nhl-cta-pill py-1.5 text-[11px] inline-flex items-center justify-center gap-1"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Registrovat účet
                </button>
              </div>
            </div>
          )}

          <div className="mt-3.5 flex items-center justify-center gap-5">
            <ClubCrest
              crest={crest}
              primaryColor={palette.primary}
              secondaryColor={palette.secondary}
              size={66}
            />
            <div className="w-[72px] h-[72px]">
              <PlayerKitGraphic
                primaryColor={palette.primary}
                secondaryColor={palette.secondary}
                crest={crest}
                number={10}
                position="F"
                jerseyPattern={jerseyPattern}
                className="w-full h-full"
              />
            </div>
          </div>
          <p className="mt-1.5 font-heading text-sm font-bold t-text">
            {clubName.trim() || 'Nový klub'}{' '}
            <span className="font-mono-num t-text-muted">[{shortCode.trim().toUpperCase().slice(0, 3) || 'PIL'}]</span>
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div className="grid grid-cols-[1fr_88px] gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Název klubu</span>
              <input
                value={clubName}
                onChange={(e) => setClubName(e.target.value)}
                maxLength={24}
                className="mt-1 w-full t-input px-3 py-2 text-sm font-medium"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Zkratka</span>
              <input
                value={shortCode}
                onChange={(e) =>
                  setShortCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))
                }
                maxLength={3}
                className="mt-1 w-full t-input px-2 py-2 text-center font-mono-num text-sm font-bold uppercase"
              />
            </label>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">Klubové barvy</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {CLUB_PALETTES.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => {
                    setPalette(p);
                  }}
                  className={`rounded-lg p-1.5 flex flex-col items-center gap-1 ${
                    palette.id === p.id ? 't-accent-pill' : 't-chip'
                  }`}
                >
                  <span className="flex w-full h-4 rounded overflow-hidden ring-1 ring-black/15">
                    <span className="flex-1" style={{ backgroundColor: p.primary }} />
                    <span className="w-2.5" style={{ backgroundColor: p.secondary }} />
                  </span>
                  <span className="text-[9px] font-medium truncate max-w-full">{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">
              Znak klubu ({ALL_CREST_OPTIONS.length})
            </span>
            <div className="mt-1.5 grid grid-cols-4 border border-[var(--border-color)] rounded-2xl overflow-y-auto max-h-[240px] bg-[#050506]">
              {ALL_CREST_OPTIONS.map((opt) => {
                const selected = crest === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => {
                      setCrest(opt.id);
                    }}
                    className={`relative h-[78px] px-1 flex flex-col items-center justify-center gap-1.5 border-[0.5px] transition ${
                      selected
                        ? 'z-10 bg-[#0d1014]'
                        : 'border-[#1a1c20] hover:bg-[#0c0e11]'
                    }`}
                    style={
                      selected
                        ? { boxShadow: `inset 0 0 0 2px ${palette.primary}` }
                        : undefined
                    }
                    title={opt.label}
                  >
                    {selected && (
                      <span
                        className="nhl-selected-corner"
                        style={{ backgroundColor: palette.primary }}
                      >
                        <Star className="w-2.5 h-2.5 text-white fill-white absolute top-[3px] left-[3px]" />
                      </span>
                    )}
                    <ClubCrest
                      crest={opt.id}
                      primaryColor={palette.primary}
                      secondaryColor={palette.secondary}
                      size={32}
                    />
                    <span
                      className={`text-[9.5px] font-semibold tracking-wide truncate max-w-full ${
                        selected ? 'text-white' : 'text-[#8a8f98]'
                      }`}
                    >
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <span className="text-[11px] font-medium t-text-muted">
                Vzor dresu ({JERSEY_DESIGN_LIST.length})
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5 max-h-[220px] overflow-y-auto p-1 rounded-2xl border border-[var(--border-color)] bg-[#050506]">
                {JERSEY_DESIGN_LIST.map((d) => {
                  const selected = jerseyPattern === d.id;
                  return (
                    <button
                      type="button"
                      key={d.id}
                      onClick={() => setJerseyPattern(d.id)}
                      title={d.label}
                      className={`rounded-xl p-1 flex flex-col items-center gap-0.5 transition ${
                        selected ? 't-accent-pill' : 't-chip hover:opacity-90'
                      }`}
                    >
                      <PlayerKitGraphic
                        compact
                        crest={crest}
                        primaryColor={palette.primary}
                        secondaryColor={palette.secondary}
                        jerseyPattern={d.id}
                        className="w-10 h-10"
                      />
                      <span className="font-mono-num text-[9px] font-bold leading-none">
                        #{d.id}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <span className="text-[11px] font-medium t-text-muted">
                Gólová siréna (vyber z 32 unikátních sirén PIL)
              </span>
              <div className="mt-1.5">
                <GoalHornPicker value={goalHornId} onChange={setGoalHornId} />
              </div>
            </div>
          </div>
        </div>

        <div className="t-nav p-4 pb-safe space-y-2">
          <button type="submit" className="w-full nhl-cta-pill py-3.5 text-sm">
            {account.isPermanentAccount
              ? 'Založit klub a uložit k účtu'
              : 'Založit klub (náhled bez přihlášení)'}
          </button>
          <p className="text-center text-[10.5px] t-text-muted">
            20 startovních karet (12 F · 6 D · 2 G) a 600 mincí
          </p>
          {!account.isPermanentAccount && (
            <button
              type="button"
              onClick={() => onOpenAccount('SIGNIN')}
              className="w-full pt-1 flex items-center justify-center gap-1.5 text-[11.5px] font-semibold t-accent-text hover:underline"
            >
              <LogIn className="w-3.5 h-3.5" />
              Už máš účet? Přihlásit se a obnovit klub
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
