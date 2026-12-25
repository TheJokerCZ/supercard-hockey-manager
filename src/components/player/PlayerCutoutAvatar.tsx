import React from 'react';
import { PlayerTemplate } from '../../types/game';
import { getClubById } from '../../data/clubs';
import { getPlayerPortraitUrl } from '../../data/playerPortraits';

export type PlayerCutoutSize = 'sm' | 'md' | 'lg' | 'hero';

interface PlayerCutoutAvatarProps {
  template: PlayerTemplate;
  size?: PlayerCutoutSize;
  showClubBg?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<PlayerCutoutSize, { box: string; initials: string; num: string }> = {
  sm: { box: 'w-12 h-12 rounded-xl', initials: 'text-sm', num: 'text-[8px]' },
  md: { box: 'w-16 h-16 rounded-2xl', initials: 'text-lg', num: 'text-[9px]' },
  lg: { box: 'w-24 h-24 rounded-2xl', initials: 'text-2xl', num: 'text-[10px]' },
  hero: { box: 'w-36 h-36 sm:w-40 sm:h-40 rounded-2xl', initials: 'text-4xl', num: 'text-xs' },
};

export const PlayerCutoutAvatar: React.FC<PlayerCutoutAvatarProps> = ({
  template,
  size = 'md',
  showClubBg = true,
  className = '',
}) => {
  const club = getClubById(template.clubId);
  const portraitUrl = getPlayerPortraitUrl(template.id);
  const primary = club?.primaryColor ?? '#1D4ED8';
  const secondary = club?.secondaryColor ?? '#0F172A';
  const s = SIZE_CLASSES[size];

  const initials = `${template.firstName.charAt(0)}${template.lastName.charAt(0)}`.toUpperCase();

  const bgStyle: React.CSSProperties = showClubBg
    ? {
        background: `radial-gradient(circle at 50% 25%, ${primary}55 0%, ${secondary}CC 72%, #090D16 100%)`,
        borderColor: `${primary}88`,
      }
    : {};

  return (
    <div
      className={`relative shrink-0 overflow-hidden select-none flex items-end justify-center ${
        showClubBg ? 'border shadow-lg' : ''
      } ${s.box} ${className}`}
      style={bgStyle}
    >
      {portraitUrl ? (
        <img
          src={portraitUrl}
          alt={template.fullName}
          draggable={false}
          className="w-full h-full object-contain object-bottom drop-shadow-[0_6px_12px_rgba(0,0,0,0.55)]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center relative">
          {/* Minimal silhouette backdrop while player portrait is pending */}
          <div
            className="w-[52%] h-[34%] rounded-full opacity-25 mb-0.5"
            style={{ backgroundColor: '#F8FAFC' }}
          />
          <div
            className="w-[82%] h-[34%] rounded-t-[50%] opacity-25"
            style={{ backgroundColor: '#F8FAFC' }}
          />
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className={`font-heading font-extrabold tracking-tight text-white/95 drop-shadow ${s.initials}`}>
              {initials}
            </span>
            <span className={`font-mono-num font-bold text-white/75 leading-none mt-0.5 ${s.num}`}>
              #{template.number}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
