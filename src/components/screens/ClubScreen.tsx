import React, { useMemo, useState } from 'react';
import {
  RotateCcw,
  Volume2,
  VolumeX,
  Vibrate,
  Coins,
  Sparkles,
} from 'lucide-react';
import { Division, UserClubProfile } from '../../types/game';
import { CLUBS } from '../../data/clubs';
import { getPlayersByClub } from '../../data/players';
import { CARD_SERIES_LIST } from '../../data/cardSeries';
import { useDesignTheme } from '../../themes/ThemeContext';
import { ALL_CREST_OPTIONS, ClubCrest } from '../club/ClubCrest';
import { PlayerKitGraphic } from '../card/PlayerKitGraphic';
import { CLUB_PALETTES } from './OnboardingScreen';
import { GOAL_HORN_PRESETS, sound } from '../../utils/sound';
import { NewClubInput } from '../../store/useGameStore';

interface ClubScreenProps {
  profile: UserClubProfile;
  onUpdateIdentity: (patch: Partial<NewClubInput>) => void;
  onAddCoins: (amount: number) => void;
  onResetClub: () => void;
}

const DIVISIONS: Division[] = ['Atlantic', 'Boreal', 'Continental', 'Pacific'];

export const ClubScreen: React.FC<ClubScreenProps> = ({
  profile,
  onUpdateIdentity,
  onAddCoins,
  onResetClub,
}) => {
  const { openStudio } = useDesignTheme();
  const [section, setSection] = useState<'IDENTITY' | 'LEAGUE'>('IDENTITY');
  const [activeDivision, setActiveDivision] = useState<Division>('Atlantic');
  const [muted, setMuted] = useState(sound.isMuted());
  const [haptics, setHaptics] = useState(sound.isHapticsEnabled());

  const divisionClubs = useMemo(() => {
    return CLUBS.filter((c) => c.division === activeDivision).map((club) => {
      const roster = getPlayersByClub(club.id);
      const avgOvr = roster.length
        ? Math.round(roster.reduce((s, p) => s + p.baseOvr, 0) / roster.length)
        : 78;
      return { club, rosterCount: roster.length, avgOvr };
    });
  }, [activeDivision]);

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      <div className="grid grid-cols-2 t-segmented p-0.5">
        <button
          onClick={() => {
            sound.playClick();
            setSection('IDENTITY');
          }}
          className={`rounded-[8px] py-1.5 text-xs font-semibold transition ${
            section === 'IDENTITY' ? 't-btn-primary' : 't-text-muted'
          }`}
        >
          Můj klub
        </button>
        <button
          onClick={() => {
            sound.playClick();
            setSection('LEAGUE');
          }}
          className={`rounded-[8px] py-1.5 text-xs font-semibold transition ${
            section === 'LEAGUE' ? 't-btn-primary' : 't-text-muted'
          }`}
        >
          Liga PIL (32)
        </button>
      </div>

      {section === 'IDENTITY' ? (
        <>
          <div className="t-panel p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold t-text">
                <Sparkles className="w-3.5 h-3.5 t-accent-text" />
                Sběratelské série karet (5 edic)
              </span>
              <button
                onClick={() => {
                  sound.playClick();
                  openStudio();
                }}
                className="text-[11px] font-semibold t-accent-text"
              >
                Katalog →
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {CARD_SERIES_LIST.map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    sound.playClick();
                    openStudio();
                  }}
                  className="py-1.5 px-1 rounded-lg text-center t-chip transition hover:opacity-90"
                >
                  <span
                    className="block w-5 h-1.5 rounded-full mx-auto mb-1"
                    style={{ backgroundColor: s.accentHex }}
                  />
                  <span className="block text-[8.5px] font-semibold truncate">
                    {s.shortName}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="t-panel p-4 flex items-center justify-center gap-6">
            <ClubCrest
              crest={profile.crest}
              primaryColor={profile.primaryColor}
              secondaryColor={profile.secondaryColor}
              size={68}
            />
            <div className="w-[74px] h-[74px]">
              <PlayerKitGraphic
                primaryColor={profile.primaryColor}
                secondaryColor={profile.secondaryColor}
                number={1}
                position="F"
                jerseyPattern={profile.jerseyPattern}
                className="w-full h-full"
              />
            </div>
          </div>

          <div className="grid grid-cols-[1fr_84px] gap-2.5">
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Název klubu</span>
              <input
                value={profile.clubName}
                onChange={(e) => onUpdateIdentity({ clubName: e.target.value })}
                maxLength={24}
                className="mt-1 w-full t-input px-3 py-2 text-sm font-medium"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium t-text-muted">Zkratka</span>
              <input
                value={profile.shortCode}
                onChange={(e) => onUpdateIdentity({ shortCode: e.target.value })}
                maxLength={3}
                className="mt-1 w-full t-input px-2 py-2 text-center font-mono-num text-sm font-bold uppercase"
              />
            </label>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">Barvy klubu</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {CLUB_PALETTES.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    sound.playClick();
                    onUpdateIdentity({ primaryColor: p.primary, secondaryColor: p.secondary });
                  }}
                  className={`rounded-lg p-1 ${profile.primaryColor === p.primary ? 't-accent-pill' : 't-chip'}`}
                >
                  <span className="flex w-full h-5 rounded overflow-hidden ring-1 ring-black/15">
                    <span className="flex-1" style={{ backgroundColor: p.primary }} />
                    <span className="w-2.5" style={{ backgroundColor: p.secondary }} />
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">Vzor dresu</span>
            <div className="mt-1.5 grid grid-cols-5 gap-1.5">
              {([1, 2, 3, 4, 5] as const).map((pat) => (
                <button
                  key={pat}
                  onClick={() => {
                    sound.playClick();
                    onUpdateIdentity({ jerseyPattern: pat });
                  }}
                  className={`py-1.5 font-mono-num text-xs font-semibold ${
                    profile.jerseyPattern === pat ? 't-chip-active' : 't-chip'
                  }`}
                >
                  #{pat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">
              Znak klubu ({ALL_CREST_OPTIONS.length})
            </span>
            <div className="mt-1.5 grid grid-cols-6 gap-1.5">
              {ALL_CREST_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => {
                    sound.playClick();
                    onUpdateIdentity({ crest: opt.id });
                  }}
                  title={opt.label}
                  className={`rounded-xl p-1.5 flex items-center justify-center ${
                    profile.crest === opt.id ? 't-accent-pill' : 't-chip'
                  }`}
                >
                  <ClubCrest
                    crest={opt.id}
                    primaryColor={profile.primaryColor}
                    secondaryColor={profile.secondaryColor}
                    size={26}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="text-[11px] font-medium t-text-muted">Gólová siréna</span>
            <div className="mt-1.5 flex gap-2">
              <select
                value={profile.goalHornId}
                onChange={(e) => onUpdateIdentity({ goalHornId: e.target.value })}
                className="flex-1 t-input px-3 py-2 text-xs font-medium"
              >
                {GOAL_HORN_PRESETS.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} — {h.subtitle}
                  </option>
                ))}
              </select>
              <button
                onClick={() => sound.playGoalHorn(profile.shortCode, profile.goalHornId)}
                className="t-btn-ghost px-3 t-accent-text"
                aria-label="Test sirény"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="t-panel p-3.5 space-y-2">
            <p className="text-[11px] font-semibold t-text">Nastavení</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const next = sound.toggleMute();
                  setMuted(next);
                  if (!next) sound.playClick();
                }}
                className="t-btn-ghost flex items-center justify-center gap-1.5 py-2 text-xs"
              >
                {muted ? <VolumeX className="w-3.5 h-3.5" style={{ color: 'var(--danger-ink)' }} /> : <Volume2 className="w-3.5 h-3.5" style={{ color: 'var(--success-ink)' }} />}
                {muted ? 'Zvuky vyp.' : 'Zvuky zap.'}
              </button>
              <button
                onClick={() => {
                  const next = !haptics;
                  sound.setHapticsEnabled(next);
                  setHaptics(next);
                  if (next) sound.haptic(20);
                }}
                className="t-btn-ghost flex items-center justify-center gap-1.5 py-2 text-xs"
              >
                <Vibrate className="w-3.5 h-3.5" style={{ color: haptics ? 'var(--success-ink)' : 'var(--text-muted)' }} />
                {haptics ? 'Vibrace zap.' : 'Vibrace vyp.'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  sound.playWinChime();
                  onAddCoins(500);
                }}
                className="t-badge-warn rounded-lg flex items-center justify-center gap-1.5 py-2 text-xs font-semibold"
              >
                <Coins className="w-3.5 h-3.5" /> +500 (Dev)
              </button>
              <button
                onClick={() => {
                  if (window.confirm('Opravdu chceš resetovat klub a začít znovu?')) {
                    sound.playClick();
                    onResetClub();
                  }
                }}
                className="t-btn-ghost flex items-center justify-center gap-1.5 py-2 text-xs"
                style={{ color: 'var(--danger-ink)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset klubu
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {DIVISIONS.map((div) => (
              <button
                key={div}
                onClick={() => {
                  sound.playClick();
                  setActiveDivision(div);
                }}
                className={`py-1.5 text-[10.5px] font-semibold truncate px-1 ${
                  activeDivision === div ? 't-chip-active' : 't-chip'
                }`}
              >
                {div}
              </button>
            ))}
          </div>

          <div className="t-panel overflow-hidden divide-y divide-[var(--border-color)]">
            {divisionClubs.map(({ club, rosterCount, avgOvr }) => (
              <div key={club.id} className="px-3.5 py-2.5 flex items-center gap-3">
                <ClubCrest
                  crest={club.crest}
                  primaryColor={club.primaryColor}
                  secondaryColor={club.secondaryColor}
                  size={34}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-heading text-[13.5px] font-bold t-text truncate">
                      {club.fullName}
                    </span>
                    <span className="font-mono-num text-[9.5px] t-text-muted">
                      {club.code}
                    </span>
                  </div>
                  <p className="text-[10.5px] t-text-muted">
                    {club.conference === 'Eastern' ? 'Východní' : 'Západní'} · zal. {club.foundedYear} · {rosterCount} karet
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono-num text-base font-bold t-text leading-none">
                    {avgOvr}
                  </p>
                  <p className="text-[9px] t-text-muted mt-0.5">AVG OVR</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
