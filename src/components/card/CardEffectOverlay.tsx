import React from 'react';
import { CardSeriesId } from '../../data/cardSeries';
import { CardEffectPreset } from './cardEffects';

interface CardEffectCommonProps {
  preset: CardEffectPreset;
  seriesId: CardSeriesId;
  primaryColor: string;
  secondaryColor: string;
  gx: number;
  gy: number;
  hasAbility?: boolean;
  isHero?: boolean;
  isSlot?: boolean;
}

const SPARK_DOTS = [
  { x: 14, y: 18, delay: 0.1, dur: 2.8, s: 2.5 },
  { x: 84, y: 16, delay: 0.7, dur: 3.1, s: 2.2 },
  { x: 22, y: 44, delay: 1.4, dur: 2.6, s: 2.0 },
  { x: 78, y: 38, delay: 0.3, dur: 3.4, s: 2.6 },
  { x: 12, y: 74, delay: 1.9, dur: 2.9, s: 2.4 },
  { x: 88, y: 69, delay: 1.1, dur: 2.7, s: 2.2 },
  { x: 32, y: 86, delay: 0.5, dur: 3.2, s: 2.0 },
  { x: 72, y: 84, delay: 2.1, dur: 2.5, s: 2.5 },
];

const MOTES = [
  { x: 18, y: 82, delay: 0.0, dur: 4.4, size: 3.2 },
  { x: 34, y: 68, delay: 0.9, dur: 3.9, size: 2.4 },
  { x: 54, y: 88, delay: 1.7, dur: 4.8, size: 2.8 },
  { x: 74, y: 72, delay: 0.4, dur: 4.1, size: 3.0 },
  { x: 86, y: 58, delay: 2.1, dur: 4.6, size: 2.2 },
  { x: 26, y: 52, delay: 2.6, dur: 5.0, size: 2.0 },
];

function isEliteSeries(seriesId: CardSeriesId): boolean {
  return seriesId === 'authentic-patch' || seriesId === 'master-immortal';
}

function isGoldOrHigher(seriesId: CardSeriesId): boolean {
  return (
    seriesId === 'gold-arch' ||
    seriesId === 'authentic-patch' ||
    seriesId === 'master-immortal'
  );
}

/**
 * Outer aura glow applied on the card wrapper when preset includes arena lighting.
 */
export function getCardOuterAuraStyle(
  preset: CardEffectPreset,
  seriesId: CardSeriesId,
  primaryColor: string,
  hasAbility?: boolean,
  isSlot?: boolean
): React.CSSProperties | undefined {
  if (preset === 'legacy' || preset === 'physical-foil') return undefined;

  if (preset === 'arena-broadcast') {
    const strong = isEliteSeries(seriesId) || hasAbility;
    if (isSlot) {
      return {
        boxShadow: strong
          ? `0 0 10px -2px ${primaryColor}99, 0 4px 12px rgba(0,0,0,0.45)`
          : `0 0 7px -3px ${primaryColor}66`,
      };
    }
    return {
      boxShadow: strong
        ? `0 0 22px -2px ${primaryColor}aa, 0 0 42px -10px ${primaryColor}88, 0 12px 30px rgba(0,0,0,0.65)`
        : `0 0 16px -4px ${primaryColor}77, 0 10px 24px rgba(0,0,0,0.55)`,
    };
  }

  if (preset === 'holo-prism') {
    if (seriesId === 'master-immortal') {
      return {
        boxShadow:
          '0 0 24px -2px rgba(245,196,81,0.55), 0 0 42px -6px rgba(56,189,248,0.45), 0 0 58px -12px rgba(232,121,249,0.45)',
      };
    }
    if (seriesId === 'authentic-patch') {
      return {
        boxShadow:
          '0 0 20px -2px rgba(56,189,248,0.45), 0 0 36px -10px rgba(168,85,247,0.4)',
      };
    }
    return {
      boxShadow: `0 0 14px -4px ${primaryColor}66`,
    };
  }

  // hybrid
  if (seriesId === 'master-immortal') {
    return {
      boxShadow: `0 0 24px -2px rgba(245,196,81,0.55), 0 0 42px -8px ${primaryColor}aa, 0 16px 36px rgba(0,0,0,0.75)`,
    };
  }
  if (seriesId === 'authentic-patch') {
    return {
      boxShadow: `0 0 20px -3px ${primaryColor}88, 0 14px 32px rgba(0,0,0,0.7)`,
    };
  }
  if (seriesId === 'gold-arch') {
    return {
      boxShadow:
        '0 0 16px -4px rgba(212,168,67,0.48), 0 12px 28px rgba(0,0,0,0.58)',
    };
  }
  return undefined;
}

/**
 * Ambient arena spotlights & motes rendered behind the AthletePortrait.
 */
export const CardBackdropEffects: React.FC<CardEffectCommonProps> = ({
  preset,
  seriesId,
  primaryColor,
  secondaryColor,
  isHero = false,
  isSlot = false,
}) => {
  if (preset === 'legacy' || preset === 'physical-foil') return null;
  if (isSlot && preset === 'arena-broadcast') return null;

  const showArenaBeams =
    preset === 'arena-broadcast' ||
    (preset === 'hybrid' && isEliteSeries(seriesId)) ||
    (preset === 'holo-prism' && seriesId === 'master-immortal');

  const showAmbientGlow =
    preset === 'arena-broadcast' ||
    (preset === 'hybrid' && isGoldOrHigher(seriesId)) ||
    preset === 'holo-prism';

  if (!showArenaBeams && !showAmbientGlow) return null;

  const sec =
    secondaryColor.toLowerCase() === '#111111' ||
    secondaryColor.toLowerCase() === '#000000'
      ? '#FFFFFF'
      : secondaryColor;

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-[5]">
      {showAmbientGlow && (
        <div
          className="absolute inset-0 fx-arena-pulse"
          style={{
            background:
              preset === 'holo-prism'
                ? `radial-gradient(circle at 50% 42%, rgba(56,189,248,0.28) 0%, rgba(232,121,249,0.2) 45%, transparent 74%)`
                : `radial-gradient(circle at 50% 44%, ${primaryColor}58 0%, ${sec}22 46%, transparent 76%)`,
          }}
        />
      )}

      {showArenaBeams && (
        <>
          <div
            className="absolute -top-[28%] left-[-12%] w-[52%] h-[125%] fx-beam-left mix-blend-screen"
            style={{
              background: `linear-gradient(180deg, ${sec}55 0%, ${primaryColor}35 45%, transparent 88%)`,
              clipPath: 'polygon(40% 0%, 62% 0%, 100% 100%, 0% 100%)',
              opacity: preset === 'arena-broadcast' ? 0.55 : 0.42,
            }}
          />
          <div
            className="absolute -top-[28%] right-[-12%] w-[52%] h-[125%] fx-beam-right mix-blend-screen"
            style={{
              background: `linear-gradient(180deg, ${primaryColor}66 0%, ${sec}30 45%, transparent 88%)`,
              clipPath: 'polygon(38% 0%, 60% 0%, 100% 100%, 0% 100%)',
              opacity: preset === 'arena-broadcast' ? 0.5 : 0.38,
            }}
          />
        </>
      )}

      {(isHero || preset === 'arena-broadcast') && isGoldOrHigher(seriesId) && (
        <div className="absolute inset-0">
          {MOTES.map((m, i) => (
            <span
              key={i}
              className="absolute rounded-full fx-mote-rise"
              style={{
                left: `${m.x}%`,
                top: `${m.y}%`,
                width: `${isHero ? m.size : m.size * 0.72}px`,
                height: `${isHero ? m.size : m.size * 0.72}px`,
                backgroundColor:
                  seriesId === 'master-immortal' || seriesId === 'gold-arch'
                    ? '#FDE68A'
                    : sec,
                boxShadow: `0 0 8px ${
                  seriesId === 'master-immortal' ? '#F5C451' : primaryColor
                }`,
                animationDelay: `${m.delay}s`,
                animationDuration: `${m.dur}s`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Surface material / foil / holo / prism / border overlays rendered above card face.
 */
export const CardSurfaceEffects: React.FC<CardEffectCommonProps> = ({
  preset,
  seriesId,
  primaryColor,
  secondaryColor,
  gx,
  gy,
  hasAbility = false,
  isHero = false,
  isSlot = false,
}) => {
  if (preset === 'legacy') return null;

  const angle = Math.round(108 + (gx - 50) * 0.55);
  const posX = `${Math.round(gx)}%`;
  const posY = `${Math.round(gy)}%`;
  const shiftX = Math.round((gx - 50) * 2.1);
  const shiftY = Math.round((gy - 50) * 1.4);

  const sec =
    secondaryColor.toLowerCase() === '#111111' ||
    secondaryColor.toLowerCase() === '#000000'
      ? '#E2E8F0'
      : secondaryColor;

  /* ---------------- A: PHYSICAL FOIL (and base of D: HYBRID) ---------------- */
  const renderPhysicalFoil = (intensity = 1) => {
    if (seriesId === 'victory-copper') {
      return (
        <>
          {/* Brushed copper anisotropic sheen */}
          <div
            className="absolute inset-0 pointer-events-none mix-blend-soft-light z-30"
            style={{
              opacity: 0.75 * intensity,
              background: `linear-gradient(${angle}deg, transparent 18%, rgba(255,212,160,0.48) 44%, rgba(255,245,230,0.72) 50%, rgba(199,124,52,0.45) 56%, transparent 82%)`,
              backgroundSize: '200% 200%',
              backgroundPosition: `${posX} ${posY}`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none fx-foil-sweep-slow mix-blend-overlay z-30"
            style={{
              opacity: 0.35 * intensity,
              background:
                'linear-gradient(112deg, transparent 32%, rgba(255,220,180,0.5) 49%, transparent 66%)',
              backgroundSize: '260% 100%',
            }}
          />
        </>
      );
    }

    if (seriesId === 'prime-authentics') {
      return (
        <>
          {/* UV glossy clear-coat reflection band */}
          <div
            className="absolute inset-0 pointer-events-none mix-blend-overlay z-30"
            style={{
              opacity: 0.65 * intensity,
              background: `linear-gradient(${angle}deg, transparent 22%, rgba(255,255,255,0.22) 39%, rgba(255,255,255,0.82) 48%, rgba(186,230,253,0.48) 54%, transparent 74%)`,
              backgroundSize: '210% 210%',
              backgroundPosition: `${posX} ${posY}`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none fx-foil-sweep-slow mix-blend-screen z-30"
            style={{
              opacity: 0.3 * intensity,
              background:
                'linear-gradient(125deg, transparent 36%, rgba(224,242,254,0.65) 50%, transparent 62%)',
              backgroundSize: '280% 100%',
            }}
          />
        </>
      );
    }

    if (seriesId === 'gold-arch') {
      return (
        <>
          {/* 24K stamped gold foil sheen */}
          <div
            className="absolute inset-0 pointer-events-none mix-blend-color-dodge z-30"
            style={{
              opacity: 0.42 * intensity,
              background: `linear-gradient(${angle}deg, transparent 18%, rgba(253,224,71,0.42) 40%, rgba(255,251,235,0.78) 50%, rgba(217,119,6,0.4) 60%, transparent 82%)`,
              backgroundSize: '210% 210%',
              backgroundPosition: `${posX} ${posY}`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none fx-foil-sweep-gold mix-blend-screen z-30"
            style={{
              opacity: 0.42 * intensity,
              background:
                'linear-gradient(115deg, transparent 28%, rgba(245,215,127,0.42) 45%, rgba(255,255,255,0.72) 50%, transparent 68%)',
              backgroundSize: '250% 100%',
            }}
          />
          {/* Subtle sparkles along perforated edges */}
          <div className="absolute inset-0 pointer-events-none z-30">
            {SPARK_DOTS.slice(0, isHero ? 8 : 5).map((d, i) => (
              <span
                key={i}
                className="absolute rounded-full fx-twinkle"
                style={{
                  left: `${d.x}%`,
                  top: `${d.y}%`,
                  width: `${isHero ? d.s * 1.4 : d.s}px`,
                  height: `${isHero ? d.s * 1.4 : d.s}px`,
                  backgroundColor: '#FFFBEB',
                  boxShadow: '0 0 6px 1px rgba(250,204,21,0.9)',
                  animationDelay: `${d.delay}s`,
                  animationDuration: `${d.dur}s`,
                }}
              />
            ))}
          </div>
        </>
      );
    }

    if (seriesId === 'authentic-patch') {
      return (
        <>
          {/* Brushed titanium wing refractor */}
          <div
            className="absolute inset-0 pointer-events-none mix-blend-overlay z-30"
            style={{
              opacity: 0.72 * intensity,
              background: `linear-gradient(${angle}deg, transparent 14%, rgba(226,232,240,0.46) 36%, rgba(255,255,255,0.85) 50%, rgba(125,211,252,0.42) 60%, transparent 82%)`,
              backgroundSize: '220% 220%',
              backgroundPosition: `${posX} ${posY}`,
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none fx-foil-sweep-med mix-blend-screen z-30"
            style={{
              opacity: 0.34 * intensity,
              background:
                'linear-gradient(122deg, transparent 28%, rgba(203,213,225,0.38) 44%, rgba(255,255,255,0.72) 50%, rgba(56,189,248,0.28) 58%, transparent 74%)',
              backgroundSize: '260% 100%',
            }}
          />
          <div
            className="absolute inset-0 rounded-[12px] pointer-events-none z-40"
            style={{
              boxShadow: 'inset 0 0 0 1px rgba(226,232,240,0.42)',
            }}
          />
        </>
      );
    }

    // master-immortal
    return (
      <>
        {/* Dual Holo-Prism refractor + golden sheen */}
        <div
          className="absolute inset-0 pointer-events-none mix-blend-color-dodge z-30"
          style={{
            opacity: 0.56 * intensity,
            background: `linear-gradient(${angle}deg, transparent 10%, rgba(253,224,71,0.38) 28%, rgba(255,255,255,0.68) 44%, rgba(56,189,248,0.34) 58%, rgba(232,121,249,0.28) 70%, transparent 88%)`,
            backgroundSize: '240% 240%',
            backgroundPosition: `${posX} ${posY}`,
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen z-30 fx-foil-sweep-gold"
          style={{
            opacity: 0.5 * intensity,
            background:
              'linear-gradient(118deg, transparent 20%, rgba(245,215,127,0.38) 40%, rgba(255,255,255,0.62) 50%, rgba(56,189,248,0.28) 62%, transparent 82%)',
            backgroundSize: '260% 100%',
          }}
        />
        {/* Rotating subtle golden foil rim */}
        <div className="fx-gold-border-ring rounded-[12px] z-40" />
        {/* Crisp star sparkles */}
        <div className="absolute inset-0 pointer-events-none z-30">
          {SPARK_DOTS.map((d, i) => (
            <span
              key={i}
              className="absolute rounded-full fx-twinkle"
              style={{
                left: `${d.x}%`,
                top: `${d.y}%`,
                width: `${isHero ? d.s * 1.45 : d.s}px`,
                height: `${isHero ? d.s * 1.45 : d.s}px`,
                backgroundColor: i % 3 === 0 ? '#E0F2FE' : '#FEF3C7',
                boxShadow:
                  i % 3 === 0
                    ? '0 0 8px 1.5px rgba(56,189,248,0.85)'
                    : '0 0 8px 1.5px rgba(245,196,81,0.95)',
                animationDelay: `${d.delay}s`,
                animationDuration: `${d.dur}s`,
              }}
            />
          ))}
        </div>
      </>
    );
  };

  /* ---------------- B: ARENA BROADCAST FX ---------------- */
  if (preset === 'arena-broadcast') {
    const elite = isEliteSeries(seriesId);
    if (isSlot) {
      return (
        <div
          className="absolute inset-0 rounded-[12px] pointer-events-none z-30"
          style={{
            boxShadow: `inset 0 0 ${elite ? '10px' : '7px'} ${primaryColor}66, inset 0 0 0 ${
              elite || hasAbility ? '1.3px' : '0.8px'
            } ${sec}88`,
          }}
        />
      );
    }
    return (
      <>
        {/* Team colored rim vignette */}
        <div
          className="absolute inset-0 rounded-[12px] pointer-events-none z-30"
          style={{
            boxShadow: `inset 0 0 ${elite ? '24px' : '14px'} ${primaryColor}88, inset 0 0 0 ${
              elite || hasAbility ? '1.8px' : '1px'
            } ${sec}99`,
          }}
        />
        {/* Sweeping broadcast flare */}
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen fx-arena-sweep z-30"
          style={{
            background: `linear-gradient(108deg, transparent 30%, ${sec}35 47%, ${primaryColor}55 52%, transparent 70%)`,
            backgroundSize: '260% 100%',
            opacity: elite ? 0.72 : 0.45,
          }}
        />
        {/* Ice frost glints */}
        <div className="absolute inset-0 pointer-events-none z-30">
          {SPARK_DOTS.slice(0, elite ? 8 : 4).map((d, i) => (
            <span
              key={i}
              className="absolute rounded-full fx-twinkle"
              style={{
                left: `${d.x}%`,
                top: `${d.y}%`,
                width: `${isHero ? d.s * 1.4 : d.s}px`,
                height: `${isHero ? d.s * 1.4 : d.s}px`,
                backgroundColor: '#FFFFFF',
                boxShadow: `0 0 8px 2px ${primaryColor}`,
                animationDelay: `${d.delay}s`,
                animationDuration: `${d.dur}s`,
              }}
            />
          ))}
        </div>
        {(elite || hasAbility) && (
          <div
            className="absolute inset-0 rounded-[12px] pointer-events-none fx-energy-rim z-40"
            style={{
              ['--fx-rim-color' as string]: primaryColor,
            }}
          />
        )}
      </>
    );
  }

  /* ---------------- C: HOLOGRAPHIC PRISM MAX ---------------- */
  if (preset === 'holo-prism') {
    const elite = isEliteSeries(seriesId);
    return (
      <>
        {/* Intense rainbow holographic diffraction layer */}
        <div
          className="absolute inset-0 pointer-events-none mix-blend-color-dodge z-30"
          style={{
            opacity: elite ? 0.68 : seriesId === 'gold-arch' ? 0.52 : 0.36,
            backgroundImage:
              'repeating-linear-gradient(125deg, #ff3b30 0%, #ffcc00 12%, #34c759 24%, #00c7be 36%, #007aff 48%, #af52de 60%, #ff2d55 72%, #ff3b30 84%)',
            backgroundSize: '260% 260%',
            backgroundPosition: `${50 + shiftX}% ${50 + shiftY}%`,
          }}
        />
        {/* Diamond holo micro-grid */}
        <div
          className="absolute inset-0 pointer-events-none mix-blend-overlay z-30"
          style={{
            opacity: elite ? 0.45 : 0.28,
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(255,255,255,0.45) 0px, rgba(255,255,255,0.45) 1px, transparent 1px, transparent 7px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.35) 0px, rgba(255,255,255,0.35) 1px, transparent 1px, transparent 7px)',
            backgroundPosition: `${shiftX * 0.25}px ${shiftY * 0.25}px`,
          }}
        />
        {/* Diagonal crisp white prism specular sweep */}
        <div
          className="absolute inset-0 pointer-events-none mix-blend-screen z-30"
          style={{
            opacity: 0.55,
            background: `linear-gradient(${angle}deg, transparent 28%, rgba(255,255,255,0.85) 48%, rgba(165,243,252,0.45) 54%, transparent 72%)`,
            backgroundSize: '220% 220%',
            backgroundPosition: `${posX} ${posY}`,
          }}
        />
        {/* Prismatic rotating conic border for top 2 series */}
        {elite && <div className="fx-prism-border-ring rounded-[12px] z-40" />}
        {/* Vivid star sparkles */}
        <div className="absolute inset-0 pointer-events-none z-30">
          {SPARK_DOTS.slice(0, elite ? 8 : 5).map((d, i) => (
            <span
              key={i}
              className="absolute rounded-full fx-twinkle"
              style={{
                left: `${d.x}%`,
                top: `${d.y}%`,
                width: `${isHero ? d.s * 1.65 : d.s * 1.15}px`,
                height: `${isHero ? d.s * 1.65 : d.s * 1.15}px`,
                backgroundColor: '#FFFFFF',
                boxShadow:
                  i % 2 === 0
                    ? '0 0 10px 2px rgba(56,189,248,0.95)'
                    : '0 0 10px 2px rgba(232,121,249,0.95)',
                animationDelay: `${d.delay}s`,
                animationDuration: `${d.dur * 0.85}s`,
              }}
            />
          ))}
        </div>
      </>
    );
  }

  /* ---------------- D: HYBRID (Physical Foil + Team Arena Glow) ---------------- */
  if (preset === 'hybrid') {
    const elite = isEliteSeries(seriesId);
    return (
      <>
        {renderPhysicalFoil(1)}
        {elite && (
          <div
            className="absolute inset-0 rounded-[12px] pointer-events-none z-30"
            style={{
              boxShadow: `inset 0 0 18px ${primaryColor}55`,
            }}
          />
        )}
        {seriesId === 'gold-arch' && (
          <div
            className="absolute inset-0 rounded-[12px] pointer-events-none z-30"
            style={{
              boxShadow: 'inset 0 0 14px rgba(212,168,67,0.34)',
            }}
          />
        )}
      </>
    );
  }

  // preset === 'physical-foil'
  return renderPhysicalFoil(1);
};
