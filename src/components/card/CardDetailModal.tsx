import React, { useState } from 'react';
import { Check, RotateCw, Star, X, Zap } from 'lucide-react';
import {
  OwnedCardInstance,
  PlayerTemplate,
  POSITION_LABEL_CS,
  ROLE_LABEL_CS,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import {
  formatSeriesSerial,
  getCardSeriesFromOvr,
  getCardSeriesMeta,
} from '../../data/cardSeries';
import { getCardCollectorMeta, getEffectiveCardStats } from '../../engine/cardMath';
import { HockeyCard } from './HockeyCard';
import { sound } from '../../utils/sound';

interface CardDetailModalProps {
  template: PlayerTemplate;
  instance?: OwnedCardInstance;
  allowProPreview?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}

export const CardDetailModal: React.FC<CardDetailModalProps> = ({
  template,
  instance,
  allowProPreview = true,
  actionLabel,
  onAction,
  onClose,
}) => {
  const [previewPro, setPreviewPro] = useState(false);
  const [flipped, setFlipped] = useState(false);

  const club = getClubById(template.clubId);
  const activeInstance: Pick<OwnedCardInstance, 'level' | 'isPro'> = previewPro
    ? { level: 15, isPro: true }
    : instance ?? { level: 1, isPro: false };
  const eff = getEffectiveCardStats(template, activeInstance);
  const seriesId = getCardSeriesFromOvr(eff.ovr, activeInstance.isPro);
  const seriesMeta = getCardSeriesMeta(seriesId);
  const serial = formatSeriesSerial(template.id, seriesId);
  const collectorMeta = getCardCollectorMeta(template, eff, activeInstance.isPro);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-subtle-pop"
      onClick={() => {
        sound.playClick();
        onClose();
      }}
    >
      <div
        className="t-modal w-full max-w-[368px] max-h-[92dvh] overflow-y-auto p-4 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={() => {
            sound.playClick();
            onClose();
          }}
          className="absolute top-3.5 right-3.5 w-8 h-8 rounded-lg t-btn-ghost flex items-center justify-center"
          aria-label="Zavřít"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Top Series & Meta Line */}
        <div className="pr-10 mb-3">
          <div className="flex items-center gap-2">
            <span
              className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold text-slate-950"
              style={{ backgroundColor: seriesMeta.accentHex }}
            >
              {seriesMeta.name}
            </span>
            <span className="font-mono-num text-[11px] t-text-muted">{serial}</span>
          </div>
          <p className="text-[11px] t-text-muted mt-1">
            {POSITION_LABEL_CS[template.position]} · {ROLE_LABEL_CS[template.role]} · {club?.fullName}
          </p>
        </div>

        {/* Hero Physical Card */}
        <div className="flex flex-col items-center">
          <HockeyCard
            template={template}
            instance={activeInstance}
            size="hero"
            interactiveTilt
            isFlipped={flipped}
            onClick={() => {
              sound.playCardFlip();
              setFlipped((v) => !v);
            }}
          />

          <div className="mt-3 flex items-center gap-2 w-full">
            <button
              onClick={() => {
                sound.playCardFlip();
                setFlipped((v) => !v);
              }}
              className="flex-1 t-btn-ghost flex items-center justify-center gap-1.5 py-2 px-3 text-xs"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {flipped ? 'Přední strana' : 'Otočit kartu'}
            </button>

            {allowProPreview && (
              <button
                onClick={() => {
                  sound.playClick();
                  setPreviewPro((v) => !v);
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-[10px] transition ${
                  previewPro ? 't-btn-primary' : 't-btn-ghost'
                }`}
              >
                {previewPro ? <Check className="w-3.5 h-3.5" /> : <Star className="w-3.5 h-3.5" />}
                {previewPro ? 'Immortal PRO ★' : 'Náhled PRO ★'}
              </button>
            )}
          </div>
        </div>

        {/* 6 Czech Stats Strip right under the card */}
        <div className="mt-3 t-panel-inset overflow-hidden">
          <div className="grid grid-cols-6 divide-x divide-[var(--border-color)] text-center py-2">
            {collectorMeta.sixStats.map((s) => (
              <div key={s.code}>
                <span className="block text-[9px] t-text-muted font-medium leading-none">
                  {s.code}
                </span>
                <span
                  className={`block font-mono-num text-sm mt-0.5 leading-none ${
                    s.isBest ? 'font-extrabold t-accent-text' : 'font-semibold t-text'
                  }`}
                >
                  {s.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Compact Contract Row */}
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9.5px] t-text-muted">Věk</p>
            <p className="font-mono-num text-xs font-bold t-text">{collectorMeta.age} let</p>
          </div>
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9.5px] t-text-muted">Level</p>
            <p className="font-mono-num text-xs font-bold t-accent-text">
              {activeInstance.level}/{eff.maxLevel}
            </p>
          </div>
          <div className="t-panel-inset py-1.5 px-1">
            <p className="text-[9.5px] t-text-muted">Plat</p>
            <p className="font-mono-num text-xs font-bold t-text">
              ${template.salaryCapHit.toFixed(1)}M
            </p>
          </div>
        </div>

        {template.ability && (
          <div className="mt-2.5 flex items-center gap-2 rounded-xl t-badge-warn px-3 py-2">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-semibold leading-none">{template.ability.name}</p>
              <p className="text-[10.5px] opacity-90 leading-snug mt-0.5">
                {template.ability.description}
              </p>
            </div>
          </div>
        )}

        {actionLabel && onAction && (
          <button
            onClick={() => {
              sound.playClick();
              onAction();
            }}
            className="mt-3 w-full t-btn-primary py-2.5 text-sm"
          >
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
};
