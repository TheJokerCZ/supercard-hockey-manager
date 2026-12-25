import React, { useState } from 'react';
import { Star, Volume2 } from 'lucide-react';
import { CrestArchetype } from '../../types/game';
import { ALL_CREST_OPTIONS, ClubCrest } from '../club/ClubCrest';
import { PlayerKitGraphic } from '../card/PlayerKitGraphic';
import { GOAL_HORN_PRESETS, sound } from '../../utils/sound';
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
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({ onCreateClub }) => {
  const [clubName, setClubName] = useState('HC Polární Vlci');
  const [shortCode, setShortCode] = useState('PVL');
  const [palette, setPalette] = useState(CLUB_PALETTES[0]);
  const [crest, setCrest] = useState<CrestArchetype>('wolf');
  const [jerseyPattern, setJerseyPattern] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [goalHornId, setGoalHornId] = useState('auto');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sound.playPackReveal(true);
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
                    sound.playClick();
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
            <span className="text-[11px] font-medium t-text-muted">Znak klubu</span>
            <div className="mt-1.5 grid grid-cols-4 border border-[var(--border-color)] rounded-2xl overflow-hidden bg-[#050506]">
              {ALL_CREST_OPTIONS.slice(0, 12).map((opt) => {
                const selected = crest === opt.id;
                return (
                  <button
                    type="button"
                    key={opt.id}
                    onClick={() => {
                      sound.playClick();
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

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-[11px] font-medium t-text-muted">Vzor dresu</span>
              <div className="mt-1.5 grid grid-cols-5 gap-1">
                {([1, 2, 3, 4, 5] as const).map((pat) => (
                  <button
                    type="button"
                    key={pat}
                    onClick={() => {
                      sound.playClick();
                      setJerseyPattern(pat);
                    }}
                    className={`py-1.5 font-mono-num text-xs font-semibold ${
                      jerseyPattern === pat ? 't-chip-active' : 't-chip'
                    }`}
                  >
                    {pat}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-[11px] font-medium t-text-muted">Gólová siréna</span>
              <div className="mt-1.5 flex gap-1.5">
                <select
                  value={goalHornId}
                  onChange={(e) => setGoalHornId(e.target.value)}
                  className="flex-1 min-w-0 t-input px-2 py-1.5 text-xs"
                >
                  {GOAL_HORN_PRESETS.slice(0, 7).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => sound.playGoalHorn(shortCode || 'pvl', goalHornId)}
                  className="shrink-0 t-btn-ghost px-2.5 flex items-center justify-center t-accent-text"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="t-nav p-4 pb-safe">
          <button type="submit" className="w-full nhl-cta-pill py-3.5 text-sm">
            Založit klub a otevřít startovní balíček
          </button>
          <p className="mt-1.5 text-center text-[10.5px] t-text-muted">
            20 startovních karet (12 F · 6 D · 2 G) a 600 mincí
          </p>
        </div>
      </form>
    </div>
  );
};
