import React from 'react';
import { Position } from '../../types/game';

interface PlayerKitGraphicProps {
  primaryColor: string;
  secondaryColor: string;
  number: number;
  position: Position;
  jerseyPattern?: 1 | 2 | 3 | 4 | 5;
  isPro?: boolean;
  className?: string;
}

function getInkForJersey(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#F8FAFC';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.65 ? '#0F172A' : '#F8FAFC';
}

export const PlayerKitGraphic: React.FC<PlayerKitGraphicProps> = ({
  primaryColor,
  secondaryColor,
  number,
  position,
  jerseyPattern = 1,
  isPro = false,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const clipId = `jclip-${uid}`;
  const numFill = getInkForJersey(primaryColor);
  const numStroke = numFill === '#0F172A' ? '#F8FAFC' : '#0B1220';
  const stripe = secondaryColor.toLowerCase() === primaryColor.toLowerCase() ? '#F8FAFC' : secondaryColor;

  return (
    <svg
      viewBox="0 0 120 120"
      className={`select-none ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M35 28L47 22h26l12 6 20 16-12 20-11-9v45H38V55l-11 9-12-20z" />
        </clipPath>
        <linearGradient id={`shade-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="45%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.38" />
        </linearGradient>
        {isPro && (
          <radialGradient id={`pro-${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FBBF24" stopOpacity="0" />
          </radialGradient>
        )}
      </defs>

      {/* PRO Halo */}
      {isPro && <circle cx="60" cy="60" r="54" fill={`url(#pro-${uid})`} />}

      {/* Subtle position equipment silhouette behind jersey */}
      {position === 'G' ? (
        <g opacity="0.32">
          {/* Goalie mask & glove outline hints */}
          <path d="M92 78c6-1 10 3 10 9s-5 11-11 11h-6V80z" fill={stripe} stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="18" y="76" width="12" height="24" rx="4" fill={stripe} stroke="#FFFFFF" strokeWidth="1.2" />
        </g>
      ) : (
        <g opacity="0.34">
          {/* Diagonal hockey stick */}
          <path d="M96 14L27 103l-11 2 2-6 7 1L92 11z" fill="#E2E8F0" />
        </g>
      )}

      {/* Jersey silhouette with patterns clipped inside */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="10" y="18" width="100" height="86" fill={primaryColor} />

        {/* Pattern variations */}
        {jerseyPattern === 1 && (
          <>
            <path d="M12 20h96v22H12z" fill={stripe} opacity="0.92" />
            <rect x="28" y="84" width="64" height="6" fill={stripe} />
            <rect x="28" y="92" width="64" height="3.5" fill="#F8FAFC" opacity="0.7" />
          </>
        )}
        {jerseyPattern === 2 && (
          <>
            <rect x="26" y="59" width="68" height="10" fill={stripe} opacity="0.88" />
            <rect x="26" y="72" width="68" height="4" fill="#F8FAFC" opacity="0.75" />
            <path d="M16 41l15-13 5 5-15 14zM104 41L89 28l-5 5 15 14z" fill={stripe} />
          </>
        )}
        {jerseyPattern === 3 && (
          <>
            <path d="M22 86l38-36 38 36v12L60 62 22 98z" fill={stripe} opacity="0.9" />
            <rect x="30" y="20" width="60" height="8" fill={stripe} />
          </>
        )}
        {jerseyPattern === 4 && (
          <>
            <path d="M52 20h16v84H52z" fill={stripe} opacity="0.24" />
            <rect x="28" y="82" width="64" height="8" fill={stripe} />
            <path d="M16 32h24v10H16zM80 32h24v10H80z" fill={stripe} />
          </>
        )}
        {jerseyPattern === 5 && (
          <>
            <path d="M14 68L106 34v14L14 82z" fill={stripe} opacity="0.86" />
            <path d="M14 86L106 52v5L14 91z" fill="#F8FAFC" opacity="0.55" />
          </>
        )}

        {/* Sleeves cuff accents */}
        <path d="M14 44l13 20M106 44L93 64" stroke={stripe} strokeWidth="7" opacity="0.9" />

        {/* Subtle 3D cloth shading */}
        <rect x="10" y="18" width="100" height="86" fill={`url(#shade-${uid})`} />
      </g>

      {/* Jersey Outer Stroke */}
      <path
        d="M35 28L47 22h26l12 6 20 16-12 20-11-9v45H38V55l-11 9-12-20z"
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />

      {/* Athletic Collar & Laces */}
      <path
        d="M47 22c4 10 22 10 26 0"
        fill="#0F172A"
        stroke={stripe}
        strokeWidth="2.5"
      />
      <path d="M60 29v10M56.5 32h7M56.5 36h7" stroke="#F8FAFC" strokeWidth="1.4" strokeLinecap="round" opacity="0.85" />

      {/* Center Bold Jersey Number */}
      <text
        x="60"
        y="74"
        textAnchor="middle"
        fontFamily="'Barlow Condensed', sans-serif"
        fontWeight="800"
        fontSize="34"
        letterSpacing="-1"
        fill={numFill}
        stroke={numStroke}
        strokeWidth="2.6"
        paintOrder="stroke fill"
      >
        {number}
      </text>

      {/* Goalie mini mask badge at bottom corner */}
      {position === 'G' && (
        <g transform="translate(82 14)">
          <circle cx="11" cy="11" r="10" fill="#0F172A" stroke="rgba(255,255,255,0.35)" strokeWidth="1.2" />
          <path d="M6 10c0-3 2.2-5 5-5s5 2 5 5l-1 6-4 2-4-2z" fill="#F1F5F9" />
          <path d="M7.5 11.5h7M9 11v4.5M11 10.5v5.5M13 11v4.5" stroke="#0F172A" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
};
