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
    return CLUBS.filter((c) => c.division === activeDivision)
      .map((club) => {
        const roster = getPlayersByClub(club.id);
        const avgOvr = roster.length
          ? Math.round(roster.reduce((s, p) => s + p.baseOvr, 0) / roster.length)
          : 78;
        return { club, rosterCount: roster.length, avgOvr };
      })
      .sort((a, b) => b.avgOvr - a.avgOvr || b.club.titles - a.club.titles);
  }, [activeDivision]);

  return (
    <div className="px-4 py-3.5 space-y-3.5 pb-6">
      <div className="grid grid-cols-2 border-b border-[var(--border-color)]">
        <button
          onClick={() => {
            sound.playClick();
            setSection('IDENTITY');
          }}
          className={`py-2.5 text-[12.5px] transition ${
            section === 'IDENTITY'
              ? 't-text font-bold border-b-2 border-white'
              : 't-text-muted font-medium hover:t-text-sec'
          }`}
        >
          Můj klub
        </button>
        <button
          onClick={() => {
            sound.playClick();
            setSection('LEAGUE');
          }}
          className={`py-2.5 text-[12.5px] transition ${
            section === 'LEAGUE'
              ? 't-text font-bold border-b-2 border-white'
              : 't-text-muted font-medium hover:t-text-sec'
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
          <div className="grid grid-cols-4 border-b border-[var(--border-color)]">
            {DIVISIONS.map((div) => (
              <button
                key={div}
                onClick={() => {
                  sound.playClick();
                  setActiveDivision(div);
                }}
                className={`py-2.5 text-[11px] truncate px-1 transition ${
                  activeDivision === div
                    ? 't-text font-bold border-b-2 border-white'
                    : 't-text-muted font-medium hover:t-text-sec'
                }`}
              >
                {div}
              </button>
            ))}
          </div>

          <div className="t-panel overflow-hidden">
            <table className="w-full text-[12px] border-collapse font-mono-num">
              <thead>
                <tr className="border-b border-[var(--border-color)] text-[10.5px]">
                  <th className="text-left pl-3.5 pr-2 py-2.5 font-bold t-text border-r border-[var(--border-color)] w-[132px]">
                    {activeDivision}
                  </th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">ZAL</th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">KARTY</th>
                  <th className="text-center py-2.5 font-semibold t-text-muted">TITULY</th>
                  <th className="text-right pr-3.5 py-2.5 font-extrabold text-[#0a9cff]">OVR ▾</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#16181c]">
                {divisionClubs.map(({ club, rosterCount, avgOvr }, idx) => (
                  <tr
                    key={club.id}
                    className={
                      club.code === profile.shortCode.toUpperCase()
                        ? 'bg-[#0a9cff]/10'
                        : 'hover:bg-[#131519]'
                    }
                  >
                    <td className="pl-3 pr-2 py-2.5 border-r border-[var(--border-color)]">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-4 text-[10.5px] t-text-muted text-right shrink-0">
                          {idx + 1}
                        </span>
                        <ClubCrest
                          crest={club.crest}
                          primaryColor={club.primaryColor}
                          secondaryColor={club.secondaryColor}
                          size={22}
                        />
                        <span className="font-heading font-bold text-[12.5px] t-text truncate">
                          {club.code}
                        </span>
                      </div>
                    </td>
                    <td className="text-center t-text-sec">{club.foundedYear}</td>
                    <td className="text-center t-text-sec">{rosterCount}</td>
                    <td className="text-center t-text-sec">{club.titles}</td>
                    <td className="text-right pr-3.5 font-extrabold text-[13px] t-text">
                      {avgOvr}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
};
