import React from 'react';
import { CrestArchetype, Position } from '../../types/game';
import { CLUB_LOGO_MAP, resolveCrestArchetype } from '../club/ClubCrest';

export const JERSEY_DESIGN_LIST: Array<{ id: number; label: string }> = [
  { id: 1, label: 'Kodiak Yoke' },
  { id: 2, label: 'Blade Cross' },
  { id: 3, label: 'Motor Classic' },
  { id: 4, label: 'Puma Band' },
  { id: 5, label: 'National Chest' },
  { id: 6, label: 'Centurion Shield' },
  { id: 7, label: 'Storm Bolt' },
  { id: 8, label: 'Oak Heritage' },
  { id: 9, label: 'Cyclone Swirl' },
  { id: 10, label: 'Cannon Split' },
  { id: 11, label: 'Demon Horns' },
  { id: 12, label: 'Tide Wave' },
  { id: 13, label: 'Marshal Star' },
  { id: 14, label: 'Aviator Wings' },
  { id: 15, label: 'Emperor Sash' },
  { id: 16, label: 'Federal Triple' },
  { id: 17, label: 'Raven Chevron' },
  { id: 18, label: 'Blizzard Peaks' },
  { id: 19, label: 'Comet Trail' },
  { id: 20, label: 'Frontier Arch' },
  { id: 21, label: 'Prowler Claw' },
  { id: 22, label: 'Rhythm Bars' },
  { id: 23, label: 'Mastodon Tusk' },
  { id: 24, label: 'Pilot Stripes' },
  { id: 25, label: 'Mallard V-Hem' },
  { id: 26, label: 'Blaze Flames' },
  { id: 27, label: 'Driller Rig' },
  { id: 28, label: 'Crown Royal' },
  { id: 29, label: 'Mako Fin' },
  { id: 30, label: 'Leviathan Deep' },
  { id: 31, label: 'Orca Gradient' },
  { id: 32, label: 'Paladin Armor' },
];

interface PlayerKitGraphicProps {
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  crest?: CrestArchetype | string;
  number?: number;
  position?: Position;
  jerseyPattern?: number;
  isPro?: boolean;
  compact?: boolean;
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

function normalizePatternId(pattern?: number): number {
  const n = Math.round(Number(pattern) || 1);
  return ((((n - 1) % 32) + 32) % 32) + 1;
}

function renderPattern(id: number, s: string, a: string) {
  switch (id) {
    case 1: // Kodiak Yoke — classic broad shoulder yoke + twin waist & sleeve stripes
      return (
        <>
          <path d="M12 20h96v21H12z" fill={s} />
          <path d="M12 41h96v2.5H12z" fill={a} opacity="0.9" />
          <rect x="26" y="83" width="68" height="6" fill={s} />
          <rect x="26" y="90" width="68" height="2.8" fill={a} opacity="0.92" />
          <rect x="26" y="94" width="68" height="3" fill={s} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="6.5" />
          <path d="M17 42l12 19M103 42L91 61" stroke={a} strokeWidth="1.8" opacity="0.85" />
        </>
      );
    case 2: // Blade Cross — diagonal crossed saber bands + waist trim
      return (
        <>
          <path d="M15 24l18 0 60 66-14 0z" fill={s} opacity="0.9" />
          <path d="M105 24l-18 0-60 66 14 0z" fill={a} opacity="0.28" />
          <path d="M30 85h60v5H30z" fill={s} />
          <path d="M30 92h60v2.5H30z" fill={a} opacity="0.88" />
          <path d="M15 44l12 19M105 44L93 63" stroke={s} strokeWidth="6" />
        </>
      );
    case 3: // Motor Classic — clean Original-Six solid torso with bold twin lower hoops & elbow bands
      return (
        <>
          <rect x="24" y="80" width="72" height="8" fill={s} />
          <rect x="24" y="91" width="72" height="4" fill={a} opacity="0.85" />
          <rect x="24" y="96" width="72" height="4" fill={s} />
          <path d="M18 39l13 19M102 39L89 58" stroke={s} strokeWidth="8" />
          <path d="M22 36l13 18M98 36L85 54" stroke={a} strokeWidth="2.5" opacity="0.8" />
        </>
      );
    case 4: // Puma Band — wide bold mid-chest horizontal bar + gold/accent pinstripes
      return (
        <>
          <rect x="14" y="54" width="92" height="22" fill={s} />
          <rect x="14" y="51" width="92" height="2.6" fill={a} opacity="0.95" />
          <rect x="14" y="76.5" width="92" height="2.6" fill={a} opacity="0.95" />
          <rect x="30" y="91" width="60" height="5" fill={a} opacity="0.88" />
          <path d="M16 42l12 19M104 42L92 61" stroke={a} strokeWidth="4" />
        </>
      );
    case 5: // National Chest — iconic broad center stripe flanked by twin thin borders
      return (
        <>
          <rect x="12" y="47" width="96" height="26" fill={s} />
          <rect x="12" y="43.5" width="96" height="3.2" fill={a} />
          <rect x="12" y="73.5" width="96" height="3.2" fill={a} />
          <rect x="28" y="88" width="64" height="5" fill={s} />
          <rect x="28" y="84.5" width="64" height="2.6" fill={a} />
          <path d="M16 43l12 19M104 43L92 62" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 6: // Centurion Shield — angled armor shoulder yoke + pointed shield front panel
      return (
        <>
          <path d="M12 20h96v18L60 49 12 38z" fill={s} />
          <path d="M36 96l24-12 24 12v8H36z" fill={s} />
          <path d="M36 92l24-11 24 11" fill="none" stroke={a} strokeWidth="2.5" opacity="0.85" />
          <path d="M14 43l13 20M106 43L93 63" stroke={s} strokeWidth="6" />
          <path d="M19 40l12 19M101 40L89 59" stroke={a} strokeWidth="2" />
        </>
      );
    case 7: // Storm Bolt — jagged lightning bolts down both flanks + bright hem
      return (
        <>
          <path d="M37 40l7 15-6 4 9 18-8 5 9 18H36V40z" fill={s} opacity="0.92" />
          <path d="M83 40l-7 15 6 4-9 18 8 5-9 18h12V40z" fill={s} opacity="0.92" />
          <path d="M39 40l6 15-5 4 8 17" fill="none" stroke={a} strokeWidth="1.6" />
          <path d="M81 40l-6 15 5 4-8 17" fill="none" stroke={a} strokeWidth="1.6" />
          <rect x="28" y="92" width="64" height="4.5" fill={a} opacity="0.9" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
        </>
      );
    case 8: // Oak Heritage — crisp two-band traditional collegiate stripes & thin piping
      return (
        <>
          <rect x="28" y="79" width="64" height="3.2" fill={s} />
          <rect x="28" y="85" width="64" height="6" fill={s} />
          <rect x="28" y="94" width="64" height="3" fill={a} opacity="0.85" />
          <path d="M19 38l13 18M101 38L88 56" stroke={s} strokeWidth="4" />
          <path d="M15 43l13 19M105 43L92 62" stroke={s} strokeWidth="4" />
          <rect x="35" y="21" width="50" height="4" fill={a} opacity="0.45" />
        </>
      );
    case 9: // Cyclone Swirl — sweeping diagonal curved hurricane bands
      return (
        <>
          <path d="M10 34Q60 12 110 36v10Q60 22 10 44z" fill={s} opacity="0.88" />
          <path d="M10 82Q60 66 110 86v14Q60 80 10 96z" fill={s} />
          <path d="M10 78Q60 62 110 82" fill="none" stroke={a} strokeWidth="2.4" opacity="0.85" />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="4" />
        </>
      );
    case 10: // Cannon Split — half-and-half vertical shoulder panels + contrasting center cuff
      return (
        <>
          <path d="M12 20h48v24H12z" fill={s} opacity="0.92" />
          <rect x="60" y="20" width="48" height="24" fill={a} opacity="0.22" />
          <rect x="28" y="82" width="64" height="5" fill={s} />
          <rect x="28" y="89.5" width="64" height="3" fill={a} />
          <rect x="28" y="94.5" width="64" height="4" fill={s} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="6" />
        </>
      );
    case 11: // Demon Horns — pointed red/black twin shoulder spikes & curved bottom hem
      return (
        <>
          <path d="M12 20h36L32 52 12 36zM108 20H72l16 32 20-16z" fill={s} />
          <path d="M24 85Q60 72 96 85v16H24z" fill={s} />
          <path d="M24 82Q60 69 96 82" fill="none" stroke={a} strokeWidth="2.4" />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 12: // Tide Wave — crisp oceanic dual-wave lower trim + orange/accent shoulders
      return (
        <>
          <path d="M12 20h96v17H12z" fill={s} />
          <path d="M12 37h96v2.8H12z" fill={a} />
          <path d="M24 84Q42 75 60 84T96 84v16H24z" fill={s} />
          <path d="M24 80Q42 71 60 80T96 80" fill="none" stroke={a} strokeWidth="3" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
        </>
      );
    case 13: // Marshal Star — sweeping angled diagonal sheriff sash + thick classic sleeve blocks
      return (
        <>
          <path d="M14 73L106 37v16L14 89z" fill={s} opacity="0.92" />
          <path d="M14 69L106 33v3L14 72z" fill={a} />
          <path d="M14 90L106 54v3L14 93z" fill={a} />
          <path d="M18 40l13 19M102 40L89 59" stroke={a} strokeWidth="4.5" />
          <rect x="28" y="93" width="64" height="4" fill={s} />
        </>
      );
    case 14: // Aviator Wings — swept aerodynamic wing-yoke panels across sleeves & chest
      return (
        <>
          <path d="M12 26l26 12-10 18-16-8zM108 26L82 38l10 18 16-8z" fill={s} />
          <path d="M12 22l28 13M108 22L80 35" stroke={a} strokeWidth="2.8" />
          <path d="M32 82h56v5H32z" fill={a} />
          <path d="M32 89h56v11H32z" fill={s} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="4" />
        </>
      );
    case 15: // Emperor Sash — dark royal body with gold chevron shoulders & bold lower block
      return (
        <>
          <path d="M12 20h96v14L60 44 12 34z" fill={s} />
          <path d="M22 86h76v14H22z" fill={s} />
          <path d="M22 82h76v2.8H22z" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="7" />
          <path d="M19 40l12 19M101 40L89 59" stroke={a} strokeWidth="2.2" />
        </>
      );
    case 16: // Federal Triple — patriotic triple-star stripe band across bottom & sleeves
      return (
        <>
          <rect x="26" y="79" width="68" height="4.5" fill={s} />
          <rect x="26" y="85.5" width="68" height="3.5" fill={a} />
          <rect x="26" y="91" width="68" height="7" fill={s} />
          <path d="M12 20h96v15H12z" fill={s} opacity="0.88" />
          <path d="M12 35h96v2.5H12z" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 17: // Raven Chevron — classic triple-bar athletic sleeves + sharp inverted-V waist
      return (
        <>
          <path d="M20 96l40-18 40 18v8H20z" fill={s} />
          <path d="M20 90l40-18 40 18" fill="none" stroke={a} strokeWidth="3" />
          <path d="M18 39l13 18M102 39L89 57" stroke={a} strokeWidth="3" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
        </>
      );
    case 18: // Blizzard Peaks — dramatic jagged alpine mountain range across bottom hem & yoke
      return (
        <>
          <path d="M12 20h96v15l-16 10-16-8-16 10-16-10-16 8-16-10z" fill={s} opacity="0.92" />
          <path d="M24 98l14-20 12 12 10-16 14 16 12-12 10 20z" fill={s} />
          <path d="M24 98l14-20 12 12 10-16 14 16 12-12 10 20" fill="none" stroke={a} strokeWidth="2.4" />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.8" />
        </>
      );
    case 19: // Comet Trail — sweeping slanted gold-and-white comet streak from shoulder to hem
      return (
        <>
          <path d="M12 64L108 26v10L12 74z" fill={s} />
          <path d="M12 76L108 38v4L12 80z" fill={a} />
          <rect x="28" y="88" width="64" height="5" fill={s} />
          <rect x="28" y="94.5" width="64" height="2.6" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5" />
        </>
      );
    case 20: // Frontier Arch — vintage curved dome shoulder yoke + cream/sand trim bands
      return (
        <>
          <path d="M12 20h96v19Q60 54 12 39z" fill={s} />
          <path d="M12 42Q60 57 108 42" fill="none" stroke={a} strokeWidth="3" />
          <rect x="28" y="83" width="64" height="6.5" fill={s} />
          <rect x="28" y="91" width="64" height="4" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="4.5" />
        </>
      );
    case 21: // Prowler Claw — triple sharp claw slash diagonals across shoulder & flank
      return (
        <>
          <path d="M12 22h96v14H12z" fill={s} />
          <path d="M22 44l18 46h6L28 44zM32 42l18 48h5L37 42z" fill={s} opacity="0.88" />
          <path d="M98 44L80 90h-6l18-46z" fill={a} opacity="0.45" />
          <rect x="26" y="90" width="68" height="6" fill={s} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 22: // Rhythm Bars — crisp stacked equalizer-style horizontal waist stripes
      return (
        <>
          <rect x="26" y="74" width="68" height="3.2" fill={a} />
          <rect x="26" y="79" width="68" height="5" fill={s} />
          <rect x="26" y="86" width="68" height="3" fill={a} />
          <rect x="26" y="91" width="68" height="7" fill={s} />
          <path d="M19 37l13 18M101 37L88 55" stroke={s} strokeWidth="4.5" />
          <path d="M15 43l13 19M105 43L92 62" stroke={a} strokeWidth="3" />
        </>
      );
    case 23: // Mastodon Tusk — curved twin tusk arcs framing sides + clean steel waist
      return (
        <>
          <path d="M22 30Q44 58 28 96h12Q56 58 34 30z" fill={s} opacity="0.85" />
          <path d="M98 30Q76 58 92 96H80Q64 58 86 30z" fill={s} opacity="0.85" />
          <rect x="28" y="89" width="64" height="5" fill={a} opacity="0.88" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
        </>
      );
    case 24: // Pilot Stripes — sleek aviation double-pinstripe shoulder & vertical sides
      return (
        <>
          <rect x="33" y="20" width="8" height="84" fill={s} opacity="0.7" />
          <rect x="79" y="20" width="8" height="84" fill={s} opacity="0.7" />
          <rect x="26" y="83" width="68" height="3.5" fill={a} />
          <rect x="26" y="89" width="68" height="6" fill={s} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 25: // Mallard V-Hem — bold emerald/amber double V-chevron across torso bottom
      return (
        <>
          <path d="M16 74l44 26 44-26v10l-44 26-44-26z" fill={s} />
          <path d="M16 68l44 26 44-26" fill="none" stroke={a} strokeWidth="3.2" />
          <rect x="32" y="20" width="56" height="12" fill={s} opacity="0.9" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="6" />
        </>
      );
    case 26: // Blaze Flames — jagged fire-tongue bands rising from the lower hem
      return (
        <>
          <path d="M24 98V82l8 6 8-14 8 11 12-16 12 16 8-11 8 14 8-6v16z" fill={s} />
          <path d="M24 89l8 4 8-10 8 8 12-11 12 11 8-8 8 10 8-4" fill="none" stroke={a} strokeWidth="2" opacity="0.85" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="6" />
        </>
      );
    case 27: // Driller Rig — high-contrast industrial shoulder yoke + stacked orange/white cuffs
      return (
        <>
          <path d="M12 20h96v20H12z" fill={s} />
          <path d="M12 40h96v3.2H12z" fill={a} />
          <rect x="26" y="79" width="68" height="4" fill={a} />
          <rect x="26" y="84.5" width="68" height="7" fill={s} />
          <rect x="26" y="93" width="68" height="4" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="7" />
        </>
      );
    case 28: // Crown Royal — sleek monochrome silver/platinum diagonal chevron cuffs & waist
      return (
        <>
          <path d="M26 78h68v9H26z" fill={s} />
          <path d="M26 89h68v3H26z" fill={a} />
          <path d="M12 31l30 12h36l30-12v6l-30 12H42L12 37z" fill={s} opacity="0.88" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
        </>
      );
    case 29: // Mako Fin — bold dorsal shark-fin diagonal wedges slicing up both flanks
      return (
        <>
          <path d="M24 98V56l20 42zM96 98V56L76 98z" fill={s} opacity="0.92" />
          <path d="M24 52l22 46M96 52L74 98" stroke={a} strokeWidth="2.8" />
          <path d="M12 20h96v13H12z" fill={s} opacity="0.9" />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.5" />
        </>
      );
    case 30: // Leviathan Deep — dark abyssal body with bright cyan racing bars & crimson pinstripe
      return (
        <>
          <rect x="14" y="69" width="92" height="5" fill={s} />
          <rect x="14" y="75.5" width="92" height="2.4" fill={a} />
          <rect x="14" y="80" width="92" height="8" fill={s} opacity="0.85" />
          <path d="M12 20h96v11H12z" fill={s} opacity="0.55" />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="5.5" />
          <path d="M19 41l12 18M101 41L89 59" stroke={a} strokeWidth="2" />
        </>
      );
    case 31: // Orca Gradient — bold emerald chest band over deep navy + bright white crisp trims
      return (
        <>
          <rect x="12" y="45" width="96" height="22" fill={s} opacity="0.95" />
          <rect x="12" y="42" width="96" height="2.8" fill={a} />
          <rect x="12" y="67.5" width="96" height="2.8" fill={a} />
          <rect x="26" y="86" width="68" height="6" fill={s} />
          <rect x="26" y="82.5" width="68" height="2.6" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={a} strokeWidth="3.8" />
        </>
      );
    case 32: // Paladin Armor — knightly gold-trimmed vertical placket + broad red-accented cuffs
    default:
      return (
        <>
          <path d="M12 20h96v16L60 46 12 36z" fill={s} />
          <rect x="55" y="20" width="10" height="80" fill={s} opacity="0.28" />
          <rect x="26" y="84" width="68" height="8" fill={s} />
          <rect x="26" y="81" width="68" height="2.4" fill={a} />
          <rect x="26" y="93" width="68" height="2.4" fill={a} />
          <path d="M14 44l13 20M106 44L93 64" stroke={s} strokeWidth="6.5" />
          <path d="M19 41l12 18M101 41L89 59" stroke={a} strokeWidth="2.2" />
        </>
      );
  }
}

export const PlayerKitGraphic: React.FC<PlayerKitGraphicProps> = ({
  primaryColor,
  secondaryColor,
  accentColor = '#F8FAFC',
  crest,
  number,
  position = 'F',
  jerseyPattern = 1,
  isPro = false,
  compact = false,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const clipId = `jclip-${uid}`;
  const patternId = normalizePatternId(jerseyPattern);
  const numFill = getInkForJersey(primaryColor);
  const numStroke = numFill === '#0F172A' ? '#F8FAFC' : '#0B1220';
  const stripe =
    secondaryColor.toLowerCase() === primaryColor.toLowerCase() ? '#F8FAFC' : secondaryColor;
  const accent =
    accentColor.toLowerCase() === primaryColor.toLowerCase() ? '#F8FAFC' : accentColor;
  const logoSrc = crest ? CLUB_LOGO_MAP[resolveCrestArchetype(crest)] : undefined;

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
          <stop offset="100%" stopColor="#000000" stopOpacity="0.36" />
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

      {/* Subtle position equipment silhouette behind jersey (hidden in compact mode) */}
      {!compact &&
        (position === 'G' ? (
          <g opacity="0.32">
            <path
              d="M92 78c6-1 10 3 10 9s-5 11-11 11h-6V80z"
              fill={stripe}
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
            <rect
              x="18"
              y="76"
              width="12"
              height="24"
              rx="4"
              fill={stripe}
              stroke="#FFFFFF"
              strokeWidth="1.2"
            />
          </g>
        ) : (
          <g opacity="0.34">
            <path d="M96 14L27 103l-11 2 2-6 7 1L92 11z" fill="#E2E8F0" />
          </g>
        ))}

      {/* Jersey silhouette with unique pattern clipped inside */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="10" y="18" width="100" height="86" fill={primaryColor} />
        {renderPattern(patternId, stripe, accent)}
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
      <path
        d="M60 29v10M56.5 32h7M56.5 36h7"
        stroke="#F8FAFC"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.85"
      />

      {/* Center Club Crest OR Jersey Number */}
      {logoSrc ? (
        <>
          <image
            href={logoSrc}
            x={compact ? 42 : 41}
            y={compact ? 46 : 45}
            width={compact ? 36 : 38}
            height={compact ? 36 : 38}
            preserveAspectRatio="xMidYMid meet"
            style={{ filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))' }}
          />
          {number !== undefined && !compact && (
            <g transform="translate(88 86)">
              <circle cx="9" cy="9" r="9" fill="#0F172A" stroke={stripe} strokeWidth="1.4" />
              <text
                x="9"
                y="12.5"
                textAnchor="middle"
                fontFamily="'Barlow Condensed', sans-serif"
                fontWeight="800"
                fontSize="10.5"
                fill="#F8FAFC"
              >
                {number}
              </text>
            </g>
          )}
        </>
      ) : (
        number !== undefined && (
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
        )
      )}

      {/* Goalie mini mask badge at bottom corner */}
      {position === 'G' && !compact && (
        <g transform="translate(82 14)">
          <circle
            cx="11"
            cy="11"
            r="10"
            fill="#0F172A"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="1.2"
          />
          <path d="M6 10c0-3 2.2-5 5-5s5 2 5 5l-1 6-4 2-4-2z" fill="#F1F5F9" />
          <path d="M7.5 11.5h7M9 11v4.5M11 10.5v5.5M13 11v4.5" stroke="#0F172A" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
};
