import React from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface InstallAppModalProps {
  isIos: boolean;
  isStandalone: boolean;
  onClose: () => void;
}

export const InstallAppModal: React.FC<InstallAppModalProps> = ({
  isIos,
  isStandalone,
  onClose,
}) => {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-subtle-pop"
      onClick={onClose}
    >
      <div
        className="t-modal w-full max-w-[360px] p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-xl bg-[#0a9cff]/15 border border-[#0a9cff]/35 text-[#0a9cff] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div>
              <h3 className="font-heading text-base font-bold t-text leading-tight">
                Instalace do telefonu
              </h3>
              <p className="text-[11px] t-text-muted mt-0.5">
                Spouštění na celou obrazovku jako aplikace
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg t-btn-ghost flex items-center justify-center shrink-0"
            aria-label="Zavřít"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isStandalone ? (
          <div className="t-panel-inset p-3.5 text-center">
            <p className="text-xs font-bold text-emerald-400">
              Aplikace už je nainstalovaná!
            </p>
            <p className="text-[11px] t-text-muted mt-1">
              Hraješ přímo v samostatném okně bez lišty prohlížeče.
            </p>
          </div>
        ) : isIos ? (
          <div className="space-y-2.5">
            <p className="text-xs t-text-sec leading-relaxed">
              Na iPhonu / iPadu otevři hru v <strong>Safari</strong> a postupuj takto:
            </p>
            <div className="t-panel-inset p-3 space-y-2.5 text-xs t-text">
              <div className="flex items-center gap-2.5">
                <Share className="w-4 h-4 text-[#0a9cff] shrink-0" />
                <span>
                  1. Klepni na tlačítko <strong>Sdílet</strong> ve spodní liště Safari.
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <PlusSquare className="w-4 h-4 text-[#0a9cff] shrink-0" />
                <span>
                  2. Vyber <strong>Přidat na plochu</strong> a potvrď tlačítkem{' '}
                  <strong>Přidat</strong>.
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="text-xs t-text-sec leading-relaxed">
              V Chrome / Edge na Androidu nebo počítači:
            </p>
            <div className="t-panel-inset p-3 space-y-2 text-xs t-text">
              <div className="flex items-center gap-2.5">
                <Download className="w-4 h-4 text-[#0a9cff] shrink-0" />
                <span>
                  1. Otevři menu prohlížeče (<strong>⋮</strong> vpravo nahoře).
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-4 h-4 text-[#0a9cff] shrink-0" />
                <span>
                  2. Klepni na <strong>Nainstalovat aplikaci</strong> nebo{' '}
                  <strong>Přidat na plochu</strong>.
                </span>
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full nhl-cta-pill py-2.5 text-xs"
        >
          Rozumím
        </button>
      </div>
    </div>
  );
};
