import React, { useState } from 'react';
import { Cloud, GitMerge, Loader2, Smartphone } from 'lucide-react';
import type { UserClubProfile } from '../../types/game';
import type { CloudConflict } from '../../hooks/useCloudAccount';

interface CloudConflictModalProps {
  conflict: CloudConflict;
  onResolve: (choice: 'USE_CLOUD' | 'USE_LOCAL') => Promise<void>;
}

function formatDateTime(ts?: number): string {
  if (!ts) return 'neznámý čas';
  return new Date(ts).toLocaleString('cs-CZ', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const ProfileSummaryCard: React.FC<{
  title: string;
  icon: React.ReactNode;
  accentClass: string;
  profile: UserClubProfile;
  updatedAt?: number;
}> = ({ title, icon, accentClass, profile, updatedAt }) => (
  <div className="t-panel-inset p-3 space-y-1.5">
    <div className={`flex items-center gap-1.5 text-[11px] font-bold ${accentClass}`}>
      {icon}
      <span>{title}</span>
    </div>
    <p className="font-heading text-sm font-bold t-text truncate">
      {profile.clubName}{' '}
      <span className="font-mono-num t-text-muted text-xs">[{profile.shortCode}]</span>
    </p>
    <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono-num pt-0.5">
      <div>
        <span className="block t-text-muted text-[9.5px]">Karty</span>
        <span className="font-bold t-text">{profile.collection.length}</span>
      </div>
      <div>
        <span className="block t-text-muted text-[9.5px]">Bilance</span>
        <span className="font-bold t-text">
          {profile.wins}V–{profile.losses}P
        </span>
      </div>
      <div>
        <span className="block t-text-muted text-[9.5px]">Mince</span>
        <span className="font-bold text-amber-300">{profile.coins.toLocaleString('cs-CZ')}</span>
      </div>
    </div>
    <p className="text-[10px] t-text-muted pt-0.5">
      Naposledy uloženo: {formatDateTime(updatedAt ?? profile.updatedAt)}
    </p>
  </div>
);

export const CloudConflictModal: React.FC<CloudConflictModalProps> = ({ conflict, onResolve }) => {
  const [busy, setBusy] = useState<'USE_CLOUD' | 'USE_LOCAL' | null>(null);

  const handlePick = async (choice: 'USE_CLOUD' | 'USE_LOCAL') => {
    setBusy(choice);
    await onResolve(choice);
    setBusy(null);
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-subtle-pop">
      <div className="t-modal w-full max-w-[380px] p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <span className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shrink-0">
            <GitMerge className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-heading text-base font-bold t-text leading-tight">
              Nalezeny dva uložené kluby
            </h3>
            <p className="text-[11px] t-text-muted mt-0.5 leading-snug">
              Vyber, který postup chceš zachovat a synchronizovat s tímto účtem.
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          <ProfileSummaryCard
            title="Klub v cloudu"
            icon={<Cloud className="w-3.5 h-3.5" />}
            accentClass="text-[#0a9cff]"
            profile={conflict.cloudProfile}
            updatedAt={conflict.cloudUpdatedAtMs}
          />
          <ProfileSummaryCard
            title="Klub v tomto zařízení"
            icon={<Smartphone className="w-3.5 h-3.5" />}
            accentClass="text-emerald-400"
            profile={conflict.localProfile}
            updatedAt={conflict.localProfile.updatedAt}
          />
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePick('USE_CLOUD')}
            className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {busy === 'USE_CLOUD' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Cloud className="w-3.5 h-3.5" />
            )}
            Načíst klub z cloudu
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePick('USE_LOCAL')}
            className="w-full t-chip py-2.5 text-xs font-semibold rounded-full flex items-center justify-center gap-2 hover:opacity-90 transition disabled:opacity-60"
          >
            {busy === 'USE_LOCAL' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Smartphone className="w-3.5 h-3.5" />
            )}
            Ponechat klub z tohoto zařízení
          </button>
        </div>
      </div>
    </div>
  );
};
