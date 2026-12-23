import React from 'react';
import { PlayerTemplate } from '../../types/game';
import skaterRushImg from '../../assets/athletes/skater_rush.webp';
import skaterSniperImg from '../../assets/athletes/skater_sniper.webp';
import skaterPlaymakerImg from '../../assets/athletes/skater_playmaker.webp';
import skaterDefenseImg from '../../assets/athletes/skater_defense.webp';
import goalieReadyImg from '../../assets/athletes/goalie_ready.webp';
import goalieButterflyImg from '../../assets/athletes/goalie_butterfly.webp';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getAthleteImageSrc(template: PlayerTemplate): string {
  const h = hashStr(template.id);
  if (template.position === 'G') {
    if (template.role === 'REFLEX_G') return goalieButterflyImg;
    if (template.role === 'POSITIONAL_G') return goalieReadyImg;
    return h % 2 === 0 ? goalieReadyImg : goalieButterflyImg;
  }

  if (template.position === 'D') {
    if (template.role === 'OFFENSIVE_D') {
      return h % 2 === 0 ? skaterSniperImg : skaterDefenseImg;
    }
    return h % 3 === 0 ? skaterRushImg : skaterDefenseImg;
  }

  // Forward archetypes
  if (template.role === 'SNIPER') {
    return h % 3 === 0 ? skaterRushImg : skaterSniperImg;
  }
  if (template.role === 'PLAYMAKER') {
    return h % 3 === 0 ? skaterRushImg : skaterPlaymakerImg;
  }
  if (template.role === 'POWER_FORWARD') {
    return h % 2 === 0 ? skaterRushImg : skaterDefenseImg;
  }
  const pool = [skaterRushImg, skaterPlaymakerImg, skaterSniperImg, skaterDefenseImg];
  return pool[h % pool.length];
}

interface AthletePortraitProps {
  template: PlayerTemplate;
  primaryColor?: string;
  className?: string;
  imgClassName?: string;
  dropShadow?: boolean;
}

export const AthletePortrait: React.FC<AthletePortraitProps> = ({
  template,
  className = '',
  imgClassName = '',
  dropShadow = true,
}) => {
  const src = getAthleteImageSrc(template);
  const mirror = template.position !== 'G' && template.hand === 'R';

  return (
    <div className={`relative flex items-end justify-center pointer-events-none select-none ${className}`}>
      <img
        src={src}
        alt={template.fullName}
        draggable={false}
        loading="lazy"
        className={`object-contain max-w-full max-h-full ${
          mirror ? '-scale-x-100' : ''
        } ${
          dropShadow ? 'drop-shadow-[0_10px_14px_rgba(0,0,0,0.48)]' : ''
        } ${imgClassName}`}
      />
    </div>
  );
};
