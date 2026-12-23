import React from 'react';
import { CrestArchetype } from '../../types/game';

interface ClubCrestProps {
  crest: CrestArchetype;
  primaryColor: string;
  secondaryColor: string;
  size?: number;
  className?: string;
}

export const ALL_CREST_OPTIONS: { id: CrestArchetype; label: string }[] = [
  { id: 'wolf', label: 'Vlk' },
  { id: 'bear', label: 'Medvěd' },
  { id: 'shield', label: 'Štít' },
  { id: 'crown', label: 'Koruna' },
  { id: 'flame', label: 'Plamen' },
  { id: 'bolt', label: 'Blesk' },
  { id: 'mountain', label: 'Hora' },
  { id: 'wing', label: 'Křídlo' },
  { id: 'falcon', label: 'Sokol' },
  { id: 'star', label: 'Hvězda' },
  { id: 'blade', label: 'Čepel' },
  { id: 'turbine', label: 'Turbína' },
  { id: 'puma', label: 'Puma' },
  { id: 'fleur', label: 'Lilie' },
  { id: 'husky', label: 'Husky' },
  { id: 'cyclone', label: 'Cyklón' },
  { id: 'anchor', label: 'Kotva' },
  { id: 'hammer', label: 'Kladivo' },
  { id: 'note', label: 'Nota' },
  { id: 'drop', label: 'Kapka' },
  { id: 'fin', label: 'Ploutev' },
  { id: 'trident', label: 'Trojzubec' },
  { id: 'wave', label: 'Vlna' },
];

function getContrastInk(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#F8FAFC';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? '#0F172A' : '#F8FAFC';
}

function renderCrestGlyph(crest: CrestArchetype, fg: string, accent: string) {
  switch (crest) {
    case 'bear':
      return (
        <g>
          <circle cx="36" cy="34" r="11" fill={fg} />
          <circle cx="27" cy="26" r="4" fill={fg} />
          <circle cx="45" cy="26" r="4" fill={fg} />
          <path d="M31 36.5h10l-2 5h-6z" fill={accent} opacity="0.9" />
          <circle cx="32.5" cy="32.5" r="1.7" fill={accent} />
          <circle cx="39.5" cy="32.5" r="1.7" fill={accent} />
        </g>
      );
    case 'blade':
      return (
        <g>
          <path d="M22 46L49 19l4 4-23 23h-8z" fill={fg} />
          <path d="M21 21l29 24-4 4-28-23z" fill={accent} opacity="0.85" />
          <circle cx="36" cy="35" r="3.2" fill={fg} stroke={accent} strokeWidth="2" />
        </g>
      );
    case 'turbine':
      return (
        <g>
          <circle cx="36" cy="35" r="12" fill="none" stroke={fg} strokeWidth="3" />
          <path d="M36 21l4 10h-8zM50 35l-10 4v-8zM36 49l-4-10h8zM22 35l10-4v8z" fill={fg} />
          <circle cx="36" cy="35" r="4.5" fill={accent} />
        </g>
      );
    case 'puma':
      return (
        <g>
          <path d="M24 25l8 3 4-4 4 4 8-3-3 14-9 9-9-9z" fill={fg} />
          <path d="M29 33l4.5 2-4.5 1.5zm14 0l-4.5 2 4.5 1.5z" fill={accent} />
          <path d="M33 41l3 3 3-3" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'fleur':
      return (
        <g>
          <path d="M36 18c4 6 5 11 0 18-5-7-4-12 0-18z" fill={fg} />
          <path d="M36 36c-5-8-12-9-14-3 2 5 7 5 14 5 7 0 12 0 14-5-2-6-9-5-14 3z" fill={fg} />
          <rect x="27" y="38" width="18" height="3.5" rx="1.5" fill={accent} />
          <path d="M36 42l-4 7h8z" fill={fg} />
        </g>
      );
    case 'shield':
      return (
        <g>
          <path d="M36 19l12 5v12c0 8-5.5 13-12 16-6.5-3-12-8-12-16V24z" fill={fg} />
          <path d="M36 23v24.5M26.5 34h19" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
        </g>
      );
    case 'bolt':
      return (
        <g>
          <path d="M39 17L24 37h11l-3 15 16-20H37z" fill={fg} />
          <path d="M38 22l-9 13h8" fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
        </g>
      );
    case 'husky':
      return (
        <g>
          <path d="M24 21l6 7h12l6-7 2 14-14 14-14-14z" fill={fg} />
          <path d="M28 31l4 2-4 2zm16 0l-4 2 4 2z" fill={accent} />
          <path d="M36 36l-3 4h6z" fill={accent} />
        </g>
      );
    case 'cyclone':
      return (
        <g>
          <ellipse cx="36" cy="35" rx="14" ry="8" fill="none" stroke={fg} strokeWidth="3.5" transform="rotate(-22 36 35)" />
          <ellipse cx="36" cy="35" rx="8" ry="4.5" fill={accent} transform="rotate(-22 36 35)" />
          <circle cx="36" cy="35" r="2.5" fill={fg} />
        </g>
      );
    case 'star':
      return (
        <path
          d="M36 18l4.9 10.6 11.6 1.4-8.6 8 2.3 11.5L36 43.8l-10.2 5.7L28.1 38l-8.6-8 11.6-1.4z"
          fill={fg}
        />
      );
    case 'flame':
      return (
        <g>
          <path
            d="M36 17c2 6 9 8 10 17 1 7-4 14-10 15-6-1-11-8-10-15 1-5 4-8 6-10 0 4 2 5 4-7z"
            fill={fg}
          />
          <path
            d="M36 31c1.8 4 4.5 5 4.5 9 0 3.2-2 5.5-4.5 6-2.5-.5-4.5-2.8-4.5-6 0-3 2-5.5 4.5-9z"
            fill={accent}
          />
        </g>
      );
    case 'anchor':
      return (
        <g stroke={fg} strokeWidth="3.2" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="36" cy="23" r="3.5" fill={accent} stroke="none" />
          <path d="M36 26.5V47M27 31h18M24 39c0 6 5.5 9.5 12 9.5S48 45 48 39" />
          <path d="M21 40l3-3 3 3M45 40l3-3 3 3" />
        </g>
      );
    case 'crown':
      return (
        <g>
          <path d="M21 41l2-17 7 8 6-11 6 11 7-8 2 17z" fill={fg} />
          <rect x="22" y="43" width="28" height="4" rx="1.5" fill={accent} />
          <circle cx="36" cy="34" r="2.2" fill={accent} />
        </g>
      );
    case 'hammer':
      return (
        <g>
          <rect x="23" y="21" width="26" height="10" rx="2" fill={fg} />
          <rect x="33" y="30" width="6" height="20" rx="1.5" fill={fg} />
          <path d="M26 26h20" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
        </g>
      );
    case 'wing':
      return (
        <g>
          <path d="M20 26c12 0 22-4 32-8-3 8-9 13-18 15 6 0 11-1 15-3-4 8-12 12-23 13l-6 4 2-12z" fill={fg} />
          <path d="M25 32c8-1 14-3 20-6" stroke={accent} strokeWidth="2.2" strokeLinecap="round" />
        </g>
      );
    case 'falcon':
      return (
        <g>
          <path d="M21 26l15-5 15 5-8 6 5 11-12 6-12-6 5-11z" fill={fg} />
          <path d="M36 28l-4 7h8z" fill={accent} />
        </g>
      );
    case 'mountain':
      return (
        <g>
          <path d="M19 45l11-20 6 10 6-15 11 25z" fill={fg} />
          <path d="M39 27l3-7 3.5 8-3-1.5zM27.5 30L30 25l2.8 5-2.6-1z" fill={accent} />
        </g>
      );
    case 'wolf':
      return (
        <g>
          <path d="M23 20l7 7h12l7-7-2 15-11 14-11-14z" fill={fg} />
          <path d="M28 32l4 2.2-4 1zm16 0l-4 2.2 4 1z" fill={accent} />
          <path d="M32 41h8l-4 4z" fill={accent} />
        </g>
      );
    case 'note':
      return (
        <g>
          <path d="M32 23l16-4v21a5 5 0 1 1-3.5-4.8V24l-9 2.2V43a5 5 0 1 1-3.5-4.8z" fill={fg} />
        </g>
      );
    case 'drop':
      return (
        <g>
          <path d="M36 18c6 10 12 16 12 22a12 12 0 0 1-24 0c0-6 6-12 12-22z" fill={fg} />
          <path d="M32 39a5 5 0 0 0 5 5" stroke={accent} strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </g>
      );
    case 'fin':
      return (
        <g>
          <path d="M23 44c2-11 8-20 19-24-3 8-2 15 3 24z" fill={fg} />
          <path d="M20 44h32" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
        </g>
      );
    case 'trident':
      return (
        <g stroke={fg} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M36 19v30" />
          <path d="M25 24v6c0 5 4.5 7.5 11 7.5S47 35 47 30v-6" />
          <path d="M33 22l3-4 3 4" fill={accent} stroke="none" />
          <path d="M22.5 25l2.5-4 2.5 4M44.5 25l2.5-4 2.5 4" />
        </g>
      );
    case 'wave':
      return (
        <g>
          <path d="M19 36c6-12 16-15 24-9 5 4 3 10-3 10-4 0-6-3-4-6 3 0 2 3 0 3-4 0-6-6 2-8-8-2-13 5-19 10z" fill={fg} />
          <path d="M20 43c8-4 14 2 22-2 4-2 7-1 10 1" stroke={accent} strokeWidth="3.2" strokeLinecap="round" fill="none" />
        </g>
      );
  }
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  crest,
  primaryColor,
  secondaryColor,
  size = 40,
  className = '',
}) => {
  const glyphFg = getContrastInk(primaryColor);
  const glyphAccent =
    secondaryColor.toLowerCase() === primaryColor.toLowerCase() ? '#F8FAFC' : secondaryColor;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      className={`shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
      aria-hidden="true"
    >
      {/* Outer Shield Rim */}
      <path
        d="M36 5L62 15v20c0 16-11.2 26.8-26 32C21.2 61.8 10 51 10 35V15L36 5z"
        fill={glyphAccent}
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.5"
      />
      {/* Inner Primary Shield */}
      <path
        d="M36 10L57 18.2V34.5c0 13.4-9.3 22.3-21 26.8C24.3 56.8 15 47.9 15 34.5V18.2L36 10z"
        fill={primaryColor}
      />
      {/* Subtle Top Gloss */}
      <path
        d="M36 10L57 18.2V31C48 25 24 25 15 31V18.2L36 10z"
        fill="rgba(255,255,255,0.12)"
      />
      {/* Custom Vector Emblem */}
      {renderCrestGlyph(crest, glyphFg, glyphAccent)}
    </svg>
  );
};
