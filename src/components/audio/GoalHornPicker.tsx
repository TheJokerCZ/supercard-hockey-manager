import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Square, Volume2 } from 'lucide-react';
import { Division } from '../../types/game';
import { getClubById } from '../../data/clubs';
import { GOAL_HORNS, getGoalHornById } from '../../audio/goalHorns';
import { audio, useAudioPreferences } from '../../audio/audioEngine';
import { ClubCrest } from '../club/ClubCrest';

const DIV_FILTERS: Array<{ id: 'ALL' | Division; label: string }> = [
  { id: 'ALL', label: 'Vše (32)' },
  { id: 'Atlantic', label: 'Atlantic' },
  { id: 'Boreal', label: 'Boreal' },
  { id: 'Continental', label: 'Continental' },
  { id: 'Pacific', label: 'Pacific' },
];

interface GoalHornPickerProps {
  value: string;
  onChange: (hornId: string) => void;
  defaultOpen?: boolean;
}

export const GoalHornPicker: React.FC<GoalHornPickerProps> = ({
  value,
  onChange,
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [division, setDivision] = useState<'ALL' | Division>('ALL');
  const { prefs, activeHornId } = useAudioPreferences();

  const selected = useMemo(() => getGoalHornById(value), [value]);
  const selectedClub = useMemo(() => getClubById(selected.clubId), [selected.clubId]);

  const filteredHorns = useMemo(() => {
    if (division === 'ALL') return GOAL_HORNS;
    return GOAL_HORNS.filter((h) => h.division === division);
  }, [division]);

  useEffect(() => {
    return () => {
      audio.stopGoalHorn();
    };
  }, []);

  const handleTogglePreview = (hornId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (activeHornId === hornId) {
      audio.stopGoalHorn();
      return;
    }
    audio.playGoalHorn(hornId, { ignoreCategory: true });
  };

  const handleSelect = (hornId: string) => {
    onChange(hornId);
    audio.playGoalHorn(hornId, { ignoreCategory: true });
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 rounded-xl border border-[var(--border-color)] bg-[var(--surface-2)] p-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left"
        >
          {selectedClub ? (
            <ClubCrest
              crest={selectedClub.crest}
              primaryColor={selectedClub.primaryColor}
              secondaryColor={selectedClub.secondaryColor}
              size={30}
            />
          ) : (
            <span
              className="w-[30px] h-[30px] rounded-lg shrink-0"
              style={{ backgroundColor: selected.accent }}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-mono-num text-[10px] font-bold t-accent-text shrink-0">
                {selected.clubCode}
              </span>
              <span className="text-xs font-semibold t-text truncate">
                {selected.hornName}
              </span>
            </div>
            <p className="text-[10px] t-text-muted truncate">
              {selected.clubName} · {selected.character}
            </p>
          </div>
          {open ? (
            <ChevronUp className="w-4 h-4 t-text-muted shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 t-text-muted shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={(e) => handleTogglePreview(selected.id, e)}
          className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center transition ${
            activeHornId === selected.id
              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              : 't-btn-ghost t-accent-text'
          }`}
          title={
            !prefs.masterEnabled
              ? 'Zvuky jsou globálně vypnuté'
              : activeHornId === selected.id
              ? 'Zastavit ukázku'
              : 'Přehrát ukázku sirény'
          }
          aria-label={activeHornId === selected.id ? 'Zastavit sirénu' : 'Přehrát sirénu'}
        >
          {activeHornId === selected.id ? (
            <Square className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>
      </div>

      {!prefs.masterEnabled && open && (
        <p className="text-[10px] text-amber-400 px-1">
          Hlavní zvuk je vypnutý — pro poslech ukázek jej zapni v nastavení klubu.
        </p>
      )}

      {open && (
        <div className="rounded-xl border border-[var(--border-color)] bg-[var(--surface-1)] overflow-hidden">
          <div className="flex gap-1 p-1.5 border-b border-[var(--border-color)] overflow-x-auto">
            {DIV_FILTERS.map((f) => (
              <button
                type="button"
                key={f.id}
                onClick={() => setDivision(f.id)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap transition ${
                  division === f.id ? 't-chip-active' : 't-chip'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="max-h-[248px] overflow-y-auto divide-y divide-[var(--border-color)]">
            {filteredHorns.map((horn) => {
              const club = getClubById(horn.clubId);
              const isSelected = selected.id === horn.id;
              const isPlaying = activeHornId === horn.id;
              return (
                <div
                  key={horn.id}
                  onClick={() => handleSelect(horn.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleSelect(horn.id);
                    }
                  }}
                  className={`flex items-center gap-2 px-2.5 py-2 cursor-pointer transition ${
                    isSelected ? 'bg-[var(--accent)]/12' : 'hover:bg-[var(--surface-2)]'
                  }`}
                >
                  {club ? (
                    <ClubCrest
                      crest={club.crest}
                      primaryColor={club.primaryColor}
                      secondaryColor={club.secondaryColor}
                      size={24}
                    />
                  ) : (
                    <span
                      className="w-6 h-6 rounded-md shrink-0"
                      style={{ backgroundColor: horn.accent }}
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono-num text-[9.5px] font-bold t-text-muted shrink-0">
                        {horn.clubCode}
                      </span>
                      <span className="text-[11.5px] font-semibold t-text truncate">
                        {horn.hornName}
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 t-accent-text shrink-0" />
                      )}
                    </div>
                    <p className="text-[9.5px] t-text-muted truncate">
                      {horn.clubName} · {horn.character}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => handleTogglePreview(horn.id, e)}
                    className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center transition ${
                      isPlaying
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 't-btn-ghost t-accent-text'
                    }`}
                    aria-label={isPlaying ? `Zastavit ${horn.hornName}` : `Přehrát ${horn.hornName}`}
                  >
                    {isPlaying ? (
                      <Square className="w-3 h-3 fill-current" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
