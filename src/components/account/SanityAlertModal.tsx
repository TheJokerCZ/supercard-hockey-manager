import React, { useState } from 'react';
import { Cloud, Loader2, ShieldAlert, Smartphone } from 'lucide-react';
import type { SanityRegressionAlert } from '../../services/safetyGuard';

interface SanityAlertModalProps {
  alert: SanityRegressionAlert;
  onResolve: (choice: 'RESTORE_CLOUD' | 'FORCE_SAVE') => Promise<void>;
}

export const SanityAlertModal: React.FC<SanityAlertModalProps> = ({ alert, onResolve }) => {
  const [busy, setBusy] = useState<'RESTORE_CLOUD' | 'FORCE_SAVE' | null>(null);

  const handlePick = async (choice: 'RESTORE_CLOUD' | 'FORCE_SAVE') => {
    if (choice === 'FORCE_SAVE') {
      const ok = window.confirm(
        'Opravdu chceš přepsat bezpečnou zálohu v cloudu současným stavem z tohoto zařízení?'
      );
      if (!ok) return;
    }
    setBusy(choice);
    await onResolve(choice);
    setBusy(null);
  };

  const base = alert.baselineProfile;
  const cand = alert.candidateProfile;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-subtle-pop">
      <div className="t-modal w-full max-w-[390px] p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <span className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-400 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-heading text-base font-bold t-text leading-tight">
              Ochrana dat pozastavila ukládání
            </h3>
            <p className="text-[11px] t-text-muted mt-0.5 leading-snug">
              Detekovali jsme neočekávaný pokles postupu oproti cloudové záloze. Tvůj klub v cloudu zůstal nedotčený.
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 space-y-1">
          <p className="text-[10.5px] font-bold text-rose-300 uppercase tracking-wide">
            Zjištěné rozdíly
          </p>
          {alert.reasons.map((r, i) => (
            <p key={i} className="text-[11.5px] text-rose-100 leading-snug">
              • {r}
            </p>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="t-panel-inset p-2.5 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-bold text-[#0a9cff]">
              <Cloud className="w-3 h-3" />
              <span>Záloha v cloudu</span>
            </div>
            <p className="text-[11px] font-mono-num t-text">
              {base.collection.length} karet
            </p>
            <p className="text-[11px] font-mono-num t-text-sec">
              {base.wins}V–{base.losses}P
            </p>
            <p className="text-[11px] font-mono-num text-amber-300">
              {base.coins.toLocaleString('cs-CZ')} mincí
            </p>
          </div>
          <div className="t-panel-inset p-2.5 space-y-1">
            <div className="flex items-center gap-1 text-[10.5px] font-bold text-amber-300">
              <Smartphone className="w-3 h-3" />
              <span>V zařízení</span>
            </div>
            <p className="text-[11px] font-mono-num t-text">
              {cand.collection.length} karet
            </p>
            <p className="text-[11px] font-mono-num t-text-sec">
              {cand.wins}V–{cand.losses}P
            </p>
            <p className="text-[11px] font-mono-num text-amber-300">
              {cand.coins.toLocaleString('cs-CZ')} mincí
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePick('RESTORE_CLOUD')}
            className="w-full nhl-cta-pill py-2.5 text-xs flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {busy === 'RESTORE_CLOUD' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Cloud className="w-3.5 h-3.5" />
            )}
            Obnovit neporušený klub z cloudu
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handlePick('FORCE_SAVE')}
            className="w-full t-btn-ghost py-2 text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {busy === 'FORCE_SAVE' && <Loader2 className="w-3 h-3 animate-spin" />}
            Přesto přepsat cloud současným stavem
          </button>
        </div>
      </div>
    </div>
  );
};
