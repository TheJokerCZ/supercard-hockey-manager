import React from 'react';
import { Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import type { AppUpdateState } from '../../hooks/useAppUpdate';

interface UpdateBannerProps {
  appUpdate: AppUpdateState;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({ appUpdate }) => {
  if (!appUpdate.updateAvailable || appUpdate.bannerDismissed) return null;

  const targetLabel = appUpdate.remoteInfo
    ? `v${appUpdate.remoteInfo.version} · ${appUpdate.remoteInfo.buildId.slice(0, 8)}`
    : null;

  return (
    <div className="shrink-0 z-30 px-3 py-2 bg-[#0a9cff]/15 border-b border-[#0a9cff]/35 backdrop-blur-sm flex items-center gap-2.5 animate-subtle-pop">
      <span className="w-7 h-7 rounded-lg bg-[#0a9cff]/25 text-[#38bdf8] flex items-center justify-center shrink-0">
        {appUpdate.isUpdating ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Sparkles className="w-3.5 h-3.5" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] font-bold text-white leading-tight truncate">
          Nová verze hry je připravena
        </p>
        <p className="text-[10px] text-sky-200/85 truncate leading-tight mt-0.5">
          {targetLabel ? `${targetLabel} · ` : ''}Progres zůstane bezpečně uložený
        </p>
      </div>
      <button
        type="button"
        disabled={appUpdate.isUpdating}
        onClick={() => void appUpdate.applyUpdate()}
        className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#0a9cff] hover:bg-[#1aa7ff] text-white px-3 py-1.5 text-[11px] font-bold transition disabled:opacity-60"
      >
        {appUpdate.isUpdating ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin" />
            <span>Aktualizuji…</span>
          </>
        ) : (
          <>
            <RefreshCw className="w-3 h-3" />
            <span>Aktualizovat</span>
          </>
        )}
      </button>
      {!appUpdate.isUpdating && (
        <button
          type="button"
          onClick={appUpdate.dismissBanner}
          className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-sky-200/75 hover:text-white hover:bg-white/10 transition"
          title="Skrýt upozornění"
          aria-label="Skrýt upozornění na aktualizaci"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
