import React, { useRef, useState } from 'react';
import { Shield, Sparkles, Star } from 'lucide-react';
import { PackDef } from '../../engine/packEngine';

interface FoilPackArtProps {
  pack: PackDef;
  size?: 'card' | 'stage';
  tearProgress?: number; // 0..1
  isTorn?: boolean;
  teaserColor?: string;
  interactiveSheen?: boolean;
  className?: string;
}

const CRIMP_LINE_STYLE: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(90deg, rgba(255,255,255,0.28) 0px, rgba(255,255,255,0.28) 1px, rgba(0,0,0,0.45) 1px, rgba(0,0,0,0.45) 3px, transparent 3px, transparent 5px)',
};

const JAGGED_TOP_CLIP =
  'polygon(0% 0%, 100% 0%, 100% 82%, 94% 98%, 87% 78%, 80% 96%, 72% 76%, 64% 98%, 56% 79%, 48% 95%, 40% 76%, 32% 97%, 24% 80%, 16% 96%, 8% 78%, 0% 94%)';

const JAGGED_BODY_CLIP =
  'polygon(0% 1%, 8% 0%, 16% 2.2%, 24% 0.2%, 32% 2.4%, 40% 0%, 48% 2%, 56% 0.3%, 64% 2.3%, 72% 0%, 80% 2.1%, 87% 0.2%, 94% 2.4%, 100% 0.5%, 100% 100%, 0% 100%)';

export const FoilPackArt: React.FC<FoilPackArtProps> = ({
  pack,
  size = 'card',
  tearProgress = 0,
  isTorn = false,
  teaserColor,
  interactiveSheen = true,
  className = '',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [sheen, setSheen] = useState({ x: 35, y: 28, active: false });

  const isStage = size === 'stage';
  const clampedTear = Math.max(0, Math.min(1, tearProgress));
  const slitGlowColor = teaserColor ?? pack.accentHex;

  const isGold = pack.id === 'gold-edition';
  const isPatch = pack.id === 'game-patch';

  const bodyBackground = isPatch
    ? 'linear-gradient(155deg, #0b1120 0%, #1c283d 32%, #0f172a 64%, #090d16 100%)'
    : isGold
    ? 'linear-gradient(155deg, #3a2a0b 0%, #8f6b1c 28%, #1e170a 56%, #b88b28 84%, #261b06 100%)'
    : 'linear-gradient(155deg, #3e2412 0%, #9b5924 28%, #1e293b 62%, #6d3a14 100%)';

  const crimpBackground = isPatch
    ? 'linear-gradient(180deg, #94a3b8 0%, #e2e8f0 36%, #475569 78%, #1e293b 100%)'
    : isGold
    ? 'linear-gradient(180deg, #fde68a 0%, #d4a843 38%, #785513 80%, #2a1d06 100%)'
    : 'linear-gradient(180deg, #f3c497 0%, #c77c34 40%, #6e3b14 82%, #2c1606 100%)';

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveSheen || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setSheen({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      active: true,
    });
  };

  const handleLeave = () => {
    setSheen((prev) => ({ ...prev, active: false }));
  };

  const stripHeightPct = 17;
  const peelAngle = clampedTear * -24;
  const peelLiftY = clampedTear * -26;
  const peelSlideX = clampedTear * 34;

  const packContent = (isTopStrip: boolean) => (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: bodyBackground,
      }}
    >
      {/* Vertical metallic foil pillow highlight */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(255,255,255,0.16) 14%, rgba(255,255,255,0.02) 38%, rgba(255,255,255,0.18) 54%, rgba(0,0,0,0.16) 80%, rgba(0,0,0,0.48) 100%)',
        }}
      />

      {/* Series-specific geometric foil artwork */}
      {isGold && (
        <div
          className="absolute inset-0 opacity-30 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(rgba(253,224,71,0.85) 1px, transparent 1px)',
            backgroundSize: isStage ? '11px 11px' : '7px 7px',
          }}
        />
      )}

      {isPatch && (
        <>
          {/* Carbon micro-weave */}
          <div
            className="absolute inset-0 opacity-35 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 2px, transparent 2px, transparent 6px), repeating-linear-gradient(-45deg, rgba(56,189,248,0.08) 0px, rgba(56,189,248,0.08) 2px, transparent 2px, transparent 6px)',
            }}
          />
          {/* Steel wings graphic */}
          <svg
            viewBox="0 0 220 320"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id={`pack-wing-${size}`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#e2e8f0" />
                <stop offset="50%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#f5c451" />
              </linearGradient>
            </defs>
            <path
              d="M0 58 C34 120 34 210 0 272 L18 272 C48 210 48 120 18 58 Z"
              fill={`url(#pack-wing-${size})`}
              opacity="0.72"
            />
            <path
              d="M220 58 C186 120 186 210 220 272 L202 272 C172 210 172 120 202 58 Z"
              fill={`url(#pack-wing-${size})`}
              opacity="0.72"
            />
            {/* Holo diagonal band */}
            <path
              d="M-20 206 L240 120 L240 144 L-20 230 Z"
              fill="rgba(245,196,81,0.18)"
            />
          </svg>
        </>
      )}

      {!isGold && !isPatch && (
        <svg
          viewBox="0 0 220 320"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
          preserveAspectRatio="none"
        >
          <path d="M0 205 L220 112 L220 142 L0 235 Z" fill="#C77C34" opacity="0.55" />
          <path d="M0 238 L220 145 L220 156 L0 249 Z" fill="#FDE68A" opacity="0.35" />
        </svg>
      )}

      {/* Top crimped metallic seal */}
      <div
        className="absolute inset-x-0 top-0 border-b border-black/50"
        style={{
          height: isStage ? '22px' : '12px',
          background: crimpBackground,
        }}
      >
        <div className="absolute inset-0" style={CRIMP_LINE_STYLE} />
      </div>

      {/* Bottom crimped metallic seal */}
      <div
        className="absolute inset-x-0 bottom-0 border-t border-black/50"
        style={{
          height: isStage ? '22px' : '12px',
          background: crimpBackground,
        }}
      >
        <div className="absolute inset-0" style={CRIMP_LINE_STYLE} />
      </div>

      {/* Central brand & edition artwork (skipped on top strip) */}
      {!isTopStrip && (
        <div
          className={`relative z-10 w-full h-full flex flex-col items-center justify-between text-center ${
            isStage ? 'pt-[68px] pb-[34px] px-5' : 'pt-[24px] pb-[18px] px-2.5'
          }`}
        >
          {/* League eyebrow */}
          <div className="flex flex-col items-center gap-1">
            <span
              className={`inline-flex items-center gap-1 rounded-full border border-white/25 bg-black/45 px-2.5 py-0.5 font-mono-num font-bold tracking-[0.18em] text-white/95 uppercase ${
                isStage ? 'text-[9.5px]' : 'text-[6px]'
              }`}
            >
              {isPatch ? (
                <Star className={`${isStage ? 'w-2.5 h-2.5' : 'w-2 h-2'} fill-[#F5C451] text-[#F5C451]`} />
              ) : (
                <Shield className={`${isStage ? 'w-2.5 h-2.5' : 'w-2 h-2'}`} />
              )}
              PRIME ICE LEAGUE
            </span>
          </div>

          {/* Center Hero Seal */}
          <div className="flex flex-col items-center">
            <div
              className={`relative flex items-center justify-center rounded-full border-2 shadow-[0_8px_24px_rgba(0,0,0,0.65)] ${
                isStage ? 'w-[86px] h-[86px] mb-3.5' : 'w-[42px] h-[42px] mb-1.5'
              }`}
              style={{
                borderColor: pack.accentHex,
                background:
                  isPatch
                    ? 'radial-gradient(circle, rgba(56,189,248,0.32) 0%, #0b1120 75%)'
                    : isGold
                    ? 'radial-gradient(circle, rgba(253,224,71,0.36) 0%, #1c1507 75%)'
                    : 'radial-gradient(circle, rgba(241,193,148,0.32) 0%, #1f140d 75%)',
              }}
            >
              <div
                className="absolute inset-1 rounded-full border border-dashed opacity-70"
                style={{ borderColor: isPatch ? '#F5C451' : '#FFFFFF' }}
              />
              {isPatch ? (
                <Sparkles
                  className={`${isStage ? 'w-9 h-9' : 'w-4.5 h-4.5'} text-[#F5C451] drop-shadow`}
                />
              ) : isGold ? (
                <span
                  className={`font-heading font-extrabold text-[#FDE68A] leading-none tracking-tight ${
                    isStage ? 'text-[22px]' : 'text-[10.5px]'
                  }`}
                >
                  24K
                </span>
              ) : (
                <Shield
                  className={`${isStage ? 'w-9 h-9' : 'w-4.5 h-4.5'} text-[#F1C194] drop-shadow`}
                />
              )}
            </div>

            <p
              className={`font-mono-num font-bold uppercase tracking-[0.22em] text-white/75 leading-none ${
                isStage ? 'text-[9.5px] mb-1' : 'text-[5.5px] mb-0.5'
              }`}
            >
              {pack.subtitle}
            </p>
            <h3
              className={`font-heading font-extrabold uppercase tracking-[0.04em] leading-[1.06] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] ${
                isStage ? 'text-[21px] max-w-[190px]' : 'text-[10.5px] max-w-[100px]'
              }`}
            >
              {pack.name}
            </h3>
          </div>

          {/* Bottom metallic foil pill */}
          <div className="flex flex-col items-center gap-1.5">
            <span
              className={`rounded-md border px-2.5 py-0.5 font-mono-num font-extrabold uppercase tracking-[0.12em] shadow ${
                isStage ? 'text-[10.5px]' : 'text-[6.5px]'
              }`}
              style={{
                borderColor: pack.accentHex,
                backgroundColor: 'rgba(9,13,22,0.82)',
                color: isPatch ? '#FDE68A' : pack.pillText,
              }}
            >
              {pack.tierTag} · {pack.cardsCount} KARTY
            </span>
          </div>
        </div>
      )}

      {/* Animated foil shimmer sweep */}
      <div
        className="absolute inset-0 pointer-events-none fx-foil-sweep-med mix-blend-screen"
        style={{
          opacity: isPatch ? 0.52 : isGold ? 0.44 : 0.34,
          background:
            isPatch
              ? 'linear-gradient(118deg, transparent 22%, rgba(56,189,248,0.4) 42%, rgba(255,255,255,0.68) 50%, rgba(245,196,81,0.38) 58%, transparent 78%)'
              : 'linear-gradient(118deg, transparent 24%, rgba(255,244,214,0.35) 44%, rgba(255,255,255,0.65) 50%, transparent 70%)',
          backgroundSize: '260% 100%',
        }}
      />

      {/* Pointer specular glare */}
      {sheen.active && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-overlay"
          style={{
            background: `radial-gradient(circle at ${sheen.x}% ${sheen.y}%, rgba(255,255,255,0.72) 0%, transparent 56%)`,
          }}
        />
      )}

      {/* Side bevel lines */}
      <div className="absolute inset-0 pointer-events-none rounded-[6px] ring-1 ring-inset ring-white/25" />
    </div>
  );

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`relative select-none ${
        isStage
          ? 'w-[238px] sm:w-[258px] aspect-[5/7.3]'
          : 'w-[106px] sm:w-[116px] aspect-[5/7.3]'
      } ${className}`}
      style={{
        filter: isStage
          ? `drop-shadow(0 22px 38px rgba(0,0,0,0.75)) drop-shadow(0 0 28px ${pack.accentHex}44)`
          : `drop-shadow(0 10px 18px rgba(0,0,0,0.55))`,
      }}
    >
      {/* Glowing light leaking out from inside the torn seam */}
      {(clampedTear > 0.02 || isTorn) && (
        <div
          className="absolute inset-x-[6%] pointer-events-none z-10 rounded-full blur-md transition-opacity duration-150"
          style={{
            top: `${stripHeightPct - 5}%`,
            height: isTorn ? '42px' : `${10 + clampedTear * 28}px`,
            opacity: isTorn ? 0.95 : Math.min(1, clampedTear * 1.4),
            background: `radial-gradient(ellipse at 50% 50%, #FFFFFF 0%, ${slitGlowColor} 45%, transparent 80%)`,
          }}
        />
      )}

      {/* Lower main foil pack body */}
      <div
        className="absolute inset-x-0 bottom-0 overflow-hidden rounded-b-[7px]"
        style={{
          top: isTorn || clampedTear > 0.05 ? `${stripHeightPct - 2.2}%` : 0,
          clipPath: isTorn || clampedTear > 0.05 ? JAGGED_BODY_CLIP : undefined,
          borderRadius: isTorn || clampedTear > 0.05 ? '0 0 7px 7px' : '7px',
        }}
      >
        <div
          className="absolute inset-x-0 bottom-0"
          style={{
            top: isTorn || clampedTear > 0.05 ? `-${stripHeightPct + 3}%` : 0,
          }}
        >
          {packContent(false)}
        </div>
      </div>

      {/* Top tearable strip (shown separately once tearing begins, or seamlessly when sealed) */}
      {(isTorn || clampedTear > 0.05) && (
        <div
          className={`absolute inset-x-0 top-0 overflow-hidden rounded-t-[7px] z-20 origin-left ${
            isTorn ? 'fx-strip-fly' : ''
          }`}
          style={{
            height: `${stripHeightPct + 2}%`,
            clipPath: JAGGED_TOP_CLIP,
            transform: isTorn
              ? undefined
              : `translate3d(${peelSlideX}px, ${peelLiftY}px, 0) rotate(${peelAngle}deg)`,
          }}
        >
          <div
            className="absolute inset-x-0 top-0"
            style={{
              height: `${Math.round(10000 / (stripHeightPct + 2))}%`,
            }}
          >
            {packContent(true)}
          </div>
        </div>
      )}

      {/* Subtle perforation tear line indicator */}
      {!isTorn && isStage && (
        <div
          className="absolute inset-x-0 z-30 pointer-events-none flex items-center"
          style={{ top: `${stripHeightPct}%` }}
        >
          <div
            className="w-full h-[2px]"
            style={{
              backgroundImage: `repeating-linear-gradient(90deg, ${slitGlowColor} 0px, ${slitGlowColor} 6px, transparent 6px, transparent 11px)`,
              boxShadow: `0 0 10px ${slitGlowColor}`,
            }}
          />
        </div>
      )}
    </div>
  );
};
