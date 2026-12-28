import React, { useEffect, useId, useRef, useState } from 'react';
import { Star } from 'lucide-react';
import {
  CardRarity,
  OwnedCardInstance,
  PlayerTemplate,
} from '../../types/game';
import { getClubById } from '../../data/clubs';
import {
  CardSeriesId,
  formatSeriesSerial,
  getCardSeriesFromOvr,
} from '../../data/cardSeries';
import {
  GOALIE_PILLAR_DEFINITIONS,
  SKATER_PILLAR_DEFINITIONS,
  getAbilityTargetSubStats,
} from '../../engine/attributeEngine';
import {
  computePlayerStandoutAttributes,
  getCardCollectorMeta,
  getEffectiveCardStats,
} from '../../engine/cardMath';
import { ClubCrest } from '../club/ClubCrest';
import { AthletePortrait } from './AthletePortrait';
import { CardBackPillarBlock, HockeyCardBack } from './HockeyCardBack';
import { CardEffectPreset } from './cardEffects';
import {
  CardBackdropEffects,
  CardSurfaceEffects,
  getCardOuterAuraStyle,
} from './CardEffectOverlay';
import { audio } from '../../audio/audioEngine';

export type HockeyCardSize = 'slot' | 'grid' | 'hero';

interface HockeyCardProps {
  template: PlayerTemplate;
  instance?: Pick<OwnedCardInstance, 'level' | 'isPro'>;
  size?: HockeyCardSize;
  chemistryBonus?: number;
  isFlipped?: boolean;
  interactiveTilt?: boolean;
  allowTapFlip?: boolean;
  effectPreset?: CardEffectPreset;
  autoOrbit?: boolean;
  overrideRarity?: CardRarity;
  overrideOvr?: number;
  seriesOverride?: CardSeriesId;
  duplicateCount?: number;
  isInLineup?: boolean;
  onClick?: () => void;
  className?: string;
}

const POSITION_FULL_EN_CS: Record<string, string> = {
  LW: 'LEVÉ KŘÍDLO',
  C: 'CENTR',
  RW: 'PRAVÉ KŘÍDLO',
  LD: 'LEVÝ OBRÁNCE',
  RD: 'PRAVÝ OBRÁNCE',
  G: 'BRANKÁŘ',
};

/**
 * Woven twill/mesh hockey jersey fabric patch swatch rendered in club colors
 * (used in Authentic Patch & Immortal Patch series).
 */
const FabricPatchSwatch: React.FC<{
  primaryColor: string;
  secondaryColor: string;
  goldBezel?: boolean;
  compact?: boolean;
  glareX?: number;
  glareY?: number;
  enableSheen?: boolean;
}> = ({
  primaryColor,
  secondaryColor,
  goldBezel = false,
  compact = false,
  glareX = 50,
  glareY = 35,
  enableSheen = false,
}) => {
  const stripe =
    secondaryColor.toLowerCase() === primaryColor.toLowerCase() ? '#F8FAFC' : secondaryColor;

  return (
    <div
      className={`relative overflow-hidden rounded-[6px] border-2 shadow-[inset_0_3px_8px_rgba(0,0,0,0.75)] ${
        goldBezel ? 'border-[#D4AF37]' : 'border-[#334155]'
      } ${compact ? 'w-[34px] h-[28px]' : 'w-[70px] h-[58px]'}`}
      style={{ backgroundColor: primaryColor }}
    >
      {/* Diagonal stitched twill stripe */}
      <div
        className="absolute -inset-2 -rotate-24 translate-y-[42%] h-[42%] border-y border-white/60 shadow-sm"
        style={{ backgroundColor: stripe }}
      />
      {/* Realistic woven jersey cloth micro-mesh texture */}
      <div
        className="absolute inset-0 opacity-45 mix-blend-multiply pointer-events-none"
        style={{
          backgroundImage:
            'repeating-linear-gradient(45deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 3px)',
        }}
      />
      {enableSheen && (
        <div
          className="absolute inset-0 pointer-events-none mix-blend-soft-light"
          style={{
            background: `radial-gradient(circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0.18) 45%, transparent 78%)`,
          }}
        />
      )}
      {/* Recessed inner vignette */}
      <div className="absolute inset-0 shadow-[inset_0_0_10px_rgba(0,0,0,0.65)] pointer-events-none" />
    </div>
  );
};

export const HockeyCard: React.FC<HockeyCardProps> = ({
  template,
  instance,
  size = 'grid',
  chemistryBonus = 0,
  isFlipped: controlledFlip,
  interactiveTilt = false,
  allowTapFlip = false,
  effectPreset = 'legacy',
  autoOrbit = false,
  overrideRarity,
  overrideOvr,
  seriesOverride,
  duplicateCount = 0,
  isInLineup = false,
  onClick,
  className = '',
}) => {
  const club = getClubById(template.clubId);
  const eff = getEffectiveCardStats(template, instance);
  const displayOvr = overrideOvr ?? eff.ovr;
  const isPro = Boolean(instance?.isPro || overrideRarity === 'LEGEND');
  const seriesId: CardSeriesId =
    seriesOverride ?? getCardSeriesFromOvr(displayOvr, isPro);
  const serial = formatSeriesSerial(template.id, seriesId);

  const effectiveForMeta =
    overrideOvr !== undefined ? { ...eff, ovr: overrideOvr } : eff;
  const collectorMeta = getCardCollectorMeta(template, effectiveForMeta, isPro);

  const [internalFlip, setInternalFlip] = useState(false);
  const isFlipped = controlledFlip !== undefined ? controlledFlip : internalFlip;

  const cardRef = useRef<HTMLDivElement>(null);
  const svgUid = useId().replace(/:/g, '');
  const wingGradId = `wing-${seriesId}-${svgUid}`;
  const trimGradId = `trim-${seriesId}-${svgUid}`;
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35, active: false });
  const pointerActiveRef = useRef(false);

  const maxRx =
    effectPreset === 'holo-prism'
      ? 24
      : effectPreset === 'legacy'
      ? 14
      : 18;
  const maxRy =
    effectPreset === 'holo-prism'
      ? 28
      : effectPreset === 'legacy'
      ? 16
      : 22;

  useEffect(() => {
    if (!autoOrbit) return;
    let raf = 0;
    const phase = (template.number % 17) * 0.41;
    const start = performance.now();

    const tick = (now: number) => {
      if (!pointerActiveRef.current) {
        const t = (now - start) / 1000 + phase;
        const nx = Math.sin(t * 0.92);
        const ny = Math.cos(t * 0.67);
        const rx = -ny * (maxRx * 0.38);
        const ry = nx * (maxRy * 0.42);
        const gx = 50 + nx * 36;
        const gy = 48 + ny * 34;
        setTilt({ rx, ry, gx, gy, active: false });
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [autoOrbit, maxRx, maxRy, template.number]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactiveTilt || !cardRef.current) return;
    pointerActiveRef.current = true;
    const rect = cardRef.current.getBoundingClientRect();
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - py) * maxRx,
      ry: (px - 0.5) * maxRy,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    pointerActiveRef.current = false;
    if (!interactiveTilt) return;
    if (!autoOrbit) {
      setTilt({ rx: 0, ry: 0, gx: 50, gy: 35, active: false });
    } else {
      setTilt((prev) => ({ ...prev, active: false }));
    }
  };

  const handleClick = () => {
    if (allowTapFlip) {
      audio.playCardFlip();
      setInternalFlip((v) => !v);
      return;
    }
    if (onClick) {
      onClick();
    }
  };

  const primaryColor = club?.primaryColor ?? '#1D4ED8';
  const secondaryColor = club?.secondaryColor ?? '#E2E8F0';
  const clubName = club?.name ?? 'Prime';
  const clubFullName = club?.fullName ?? 'Prime Ice League';

  const isHero = size === 'hero';
  const isGrid = size === 'grid';
  const isSlot = size === 'slot';

  const sizeClass = isSlot
    ? 'w-full aspect-[2.5/3.5]'
    : isHero
    ? 'w-[296px] sm:w-[314px] aspect-[2.5/3.5]'
    : 'w-full aspect-[2.5/3.5]';

  const tiltTransform =
    interactiveTilt || autoOrbit
      ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry + (isFlipped ? 180 : 0)}deg)`
      : isFlipped
      ? 'rotateY(180deg)'
      : 'rotateY(0deg)';

  const portraitParallaxStyle: React.CSSProperties | undefined =
    effectPreset !== 'legacy' && isHero
      ? {
          transform: `translate3d(${((tilt.gx - 50) * -0.14).toFixed(2)}px, ${((tilt.gy - 50) * -0.11).toFixed(2)}px, 0) scale(${
            effectPreset === 'holo-prism' ? 1.03 : 1.015
          })`,
          transition: tilt.active ? 'transform 60ms linear' : 'transform 220ms ease-out',
        }
      : undefined;

  const hasAbility = Boolean(template.ability);
  const outerAuraStyle = getCardOuterAuraStyle(
    effectPreset,
    seriesId,
    primaryColor,
    hasAbility,
    isSlot
  );

  const backdropFx = (
    <CardBackdropEffects
      preset={effectPreset}
      seriesId={seriesId}
      primaryColor={primaryColor}
      secondaryColor={secondaryColor}
      gx={tilt.gx}
      gy={tilt.gy}
      hasAbility={hasAbility}
      isHero={isHero}
      isSlot={isSlot}
    />
  );

  const surfaceFx = (
    <CardSurfaceEffects
      preset={effectPreset}
      seriesId={seriesId}
      primaryColor={primaryColor}
      secondaryColor={secondaryColor}
      gx={tilt.gx}
      gy={tilt.gy}
      hasAbility={hasAbility}
      isHero={isHero}
      isSlot={isSlot}
    />
  );

  const boostedSubSet = new Set(getAbilityTargetSubStats(template));
  const standouts = computePlayerStandoutAttributes(template, eff, eff.ovr);

  const backPillarBlocks: CardBackPillarBlock[] =
    template.position === 'G' && eff.goaliePillars && eff.goalieSubStats
      ? GOALIE_PILLAR_DEFINITIONS.map((p) => ({
          code: p.code,
          label: p.label,
          pillarVal: eff.goaliePillars![p.key],
          isStandout: standouts.standoutPillarCodes.has(p.code),
          peerDelta: standouts.pillarDeltas[p.code] ?? 0,
          subs: p.subStats.map((s) => {
            const hl = standouts.standoutSubMap.get(s.key);
            return {
              key: s.key,
              code: s.code,
              val: eff.goalieSubStats![s.key],
              boosted: boostedSubSet.has(s.key),
              standoutTier: hl?.tier,
              peerDelta: standouts.subDeltas[s.key] ?? 0,
            };
          }),
        }))
      : eff.skaterPillars && eff.skaterSubStats
      ? SKATER_PILLAR_DEFINITIONS.map((p) => ({
          code: p.code,
          label: p.label,
          pillarVal: eff.skaterPillars![p.key],
          isStandout: standouts.standoutPillarCodes.has(p.code),
          peerDelta: standouts.pillarDeltas[p.code] ?? 0,
          subs: p.subStats.map((s) => {
            const hl = standouts.standoutSubMap.get(s.key);
            return {
              key: s.key,
              code: s.code,
              val: eff.skaterSubStats![s.key],
              boosted: boostedSubSet.has(s.key),
              standoutTier: hl?.tier,
              peerDelta: standouts.subDeltas[s.key] ?? 0,
            };
          }),
        }))
      : [];

  const glareOverlay =
    effectPreset === 'legacy' && interactiveTilt && tilt.active ? (
      <div
        className="absolute inset-0 pointer-events-none mix-blend-overlay z-40"
        style={{
          background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.6) 0%, transparent 55%)`,
        }}
      />
    ) : null;

  const rosterTag = isInLineup && isGrid ? (
    <span className="rounded bg-emerald-500 text-slate-950 px-1 py-[1px] font-mono-num text-[7px] font-extrabold uppercase leading-none shadow">
      Sestava
    </span>
  ) : duplicateCount > 1 && isGrid ? (
    <span className="rounded bg-amber-400 text-slate-950 px-1 py-[1px] font-mono-num text-[7px] font-extrabold leading-none shadow">
      ×{duplicateCount}
    </span>
  ) : null;

  /* =====================================================================
     5 BRAND-NEW PHYSICAL TRADING CARD SERIES
     ===================================================================== */
  const renderFrontFace = () => {
    /* ---------- 1. COPPER EDITION (Brushed Copper Rail + Hex Crest Bay) ---------- */
    if (seriesId === 'victory-copper') {
      return (
        <div
          className="absolute inset-0 backface-hidden overflow-hidden rounded-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.55)] select-none"
          style={{
            background:
              'linear-gradient(155deg, #C77C34 0%, #8F4F17 34%, #D28B44 65%, #753D0E 100%)',
          }}
        >
          {/* Brushed copper metallic grain */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(255,255,255,0.25) 0px, rgba(255,255,255,0.25) 1px, transparent 1px, transparent 3px)',
            }}
          />
          {backdropFx}
          {glareOverlay}

          {/* Inset Arena Rink Photo Window (offset right & above bottom copper bar) */}
          <div
            className="absolute overflow-hidden border-[1.5px] border-[#1A0D04]"
            style={{
              top: isHero ? '9px' : isGrid ? '6px' : '4px',
              right: isHero ? '9px' : isGrid ? '6px' : '4px',
              left: isHero ? '46px' : isGrid ? '28px' : '18px',
              bottom: isHero ? '44px' : isGrid ? '28px' : '18px',
              borderRadius: '3px',
              background:
                'linear-gradient(180deg, #1E293B 0%, #334155 24%, #EAB308 26%, #FACC15 30%, #DCE8F4 31%, #F1F6FB 68%, #CFE0F0 100%)',
            }}
          >
            {/* Subtle blurred stadium boards & ice glow */}
            <div className="absolute inset-x-0 top-0 h-[28%] bg-gradient-to-b from-slate-900/75 to-slate-800/35" />
            <div className="absolute inset-x-0 top-[30%] h-[3px] bg-amber-400/75" />
            <div className="absolute inset-x-0 bottom-[14%] h-[2px] bg-sky-400/35" />
            {backdropFx}

            {/* Real Photorealistic Athlete Cutout */}
            <div className="absolute inset-x-0 bottom-0 top-[4%] z-10 px-1" style={portraitParallaxStyle}>
              <AthletePortrait
                template={template}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
                accentColor={club?.accentColor}
                crest={club?.crest}
                jerseyPattern={club?.jerseyPattern}
                className="w-full h-full"
              />
            </div>

            {/* Top-Right Victory-Style OVR Ribbon */}
            <div
              className={`absolute top-1.5 right-1.5 z-20 flex flex-col items-end gap-0.5`}
            >
              <div
                className={`-skew-x-10 bg-gradient-to-r from-[#991B1B] to-[#DC2626] border border-white/80 shadow-md flex items-center gap-1 ${
                  isHero ? 'px-2 py-0.5' : isGrid ? 'px-1.5 py-[1px]' : 'px-1 py-0'
                }`}
              >
                <span className={`font-heading font-extrabold text-white leading-none ${isHero ? 'text-[17px]' : isGrid ? 'text-[12px]' : 'text-[10px]'}`}>
                  {displayOvr}
                </span>
                {!isSlot && (
                  <span className={`font-mono-num font-bold text-red-100 leading-none ${isHero ? 'text-[8px]' : 'text-[6px]'}`}>
                    OVR
                  </span>
                )}
              </div>
              {chemistryBonus > 0 && (
                <span className="rounded bg-emerald-500 text-slate-950 px-1 font-mono-num text-[7px] font-extrabold leading-tight">
                  +{chemistryBonus}
                </span>
              )}
              {rosterTag}
            </div>
          </div>

          {/* Left Vertical Copper Rail Accent */}
          <div
            className="absolute inset-y-0 left-0 flex flex-col items-center justify-between pointer-events-none"
            style={{
              width: isHero ? '46px' : isGrid ? '28px' : '18px',
              paddingTop: isHero ? '10px' : '5px',
              paddingBottom: isHero ? '12px' : '5px',
            }}
          >
            {/* Top-Left Position Letter */}
            <span
              className={`font-heading font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-none ${
                isHero ? 'text-[15px]' : isGrid ? 'text-[10px]' : 'text-[8px]'
              }`}
            >
              {template.slot}
            </span>

            {/* Bottom-Left Jersey Number */}
            <span
              className={`font-mono-num font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] leading-none ${
                isHero ? 'text-[15px]' : isGrid ? 'text-[10px]' : 'text-[8px]'
              }`}
            >
              {template.number}
            </span>
          </div>

          {/* Mid-Left Protruding Angled Hexagonal Crest Bay */}
          <div
            className="absolute z-20 flex items-center justify-center border-y-[1.5px] border-r-[1.5px] border-[#1A0D04] shadow-[2px_3px_8px_rgba(0,0,0,0.45)]"
            style={{
              left: 0,
              top: '40%',
              width: isHero ? '62px' : isGrid ? '38px' : '25px',
              height: isHero ? '66px' : isGrid ? '42px' : '28px',
              background: 'linear-gradient(135deg, #D9924A 0%, #9E591B 100%)',
              clipPath: 'polygon(0 0, 74% 0, 100% 50%, 74% 100%, 0 100%)',
            }}
          >
            {club && (
              <div className="pr-1.5">
                <ClubCrest
                  crest={club.crest}
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  size={isHero ? 38 : isGrid ? 23 : 15}
                />
              </div>
            )}
          </div>

          {/* Bottom Engraved Copper Nameplate */}
          <div
            className="absolute bottom-0 right-0 flex flex-col justify-center"
            style={{
              left: isHero ? '58px' : isGrid ? '34px' : '22px',
              height: isHero ? '42px' : isGrid ? '27px' : '18px',
              paddingRight: isHero ? '10px' : '5px',
            }}
          >
            {!isSlot && (
              <p
                className={`font-heading font-semibold uppercase tracking-[0.14em] text-[#281304] leading-none truncate ${
                  isHero ? 'text-[10px]' : 'text-[6.5px]'
                }`}
              >
                {template.firstName}
              </p>
            )}
            <p
              className={`font-heading font-extrabold uppercase tracking-[0.04em] text-[#140902] leading-tight truncate ${
                isHero ? 'text-[19px]' : isGrid ? 'text-[11.5px]' : 'text-[8.5px]'
              }`}
            >
              {template.lastName}
            </p>
          </div>
          {surfaceFx}
        </div>
      );
    }

    /* ---------- 2. PRIME AUTHENTICS (Gloss White + Left Vertical Spine + Concentric Arcs) ---------- */
    if (seriesId === 'prime-authentics') {
      return (
        <div
          className="absolute inset-0 backface-hidden overflow-hidden rounded-[12px] bg-white border border-slate-300 shadow-[0_10px_28px_rgba(0,0,0,0.45)] select-none"
        >
          {/* Left Soft Club-Blue Airbrush Wash */}
          <div
            className="absolute inset-y-0 left-0 w-[30%] pointer-events-none opacity-35"
            style={{
              background: `linear-gradient(90deg, ${primaryColor} 0%, transparent 100%)`,
            }}
          />

          {/* Concentric Metallic Radial Foil Arcs Behind Athlete */}
          <svg
            viewBox="0 0 250 350"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <g transform="translate(132 238)">
              {Array.from({ length: 16 }).map((_, i) => (
                <circle
                  key={i}
                  r={24 + i * 9}
                  fill="none"
                  stroke={i < 9 ? primaryColor : '#94A3B8'}
                  strokeWidth={i < 9 ? '4.2' : '2.2'}
                  opacity={i < 9 ? 0.34 - i * 0.02 : 0.28}
                />
              ))}
            </g>
            {/* Right Curved Club Color Ribbon */}
            <path
              d="M222 80 Q202 200 222 330 L250 330 L250 80 Z"
              fill={primaryColor}
              opacity="0.92"
            />
          </svg>

          {backdropFx}
          {glareOverlay}

          {/* Left Vertical Series Spine ("PRIME AUTHENTICS") */}
          {!isSlot && (
            <div
              className="absolute z-20 flex items-center justify-center"
              style={{
                left: isHero ? '10px' : '5px',
                top: isHero ? '42px' : '24px',
                bottom: isHero ? '44px' : '24px',
                width: isHero ? '22px' : '14px',
              }}
            >
              <div
                className="flex items-center gap-1 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                <span
                  className={`font-heading font-extrabold tracking-[0.06em] text-[#0F172A] leading-none ${
                    isHero ? 'text-[17px]' : 'text-[10px]'
                  }`}
                >
                  PRIME
                </span>
                <span
                  className={`font-heading font-semibold tracking-[0.2em] text-slate-600 leading-none ${
                    isHero ? 'text-[11px]' : 'text-[6.5px]'
                  }`}
                >
                  AUTHENTICS
                </span>
              </div>
            </div>
          )}

          {/* Right Vertical Club Name inside curved ribbon */}
          {isHero && (
            <div
              className="absolute right-[4px] top-[95px] bottom-[68px] z-20 flex items-center justify-center pointer-events-none"
            >
              <span
                className="font-mono-num text-[8px] font-bold uppercase tracking-[0.22em] text-white/95 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {clubFullName}
              </span>
            </div>
          )}

          {/* Top-Right Diamond OVR Emblem */}
          <div
            className={`absolute z-30 flex flex-col items-end gap-0.5 ${
              isHero ? 'top-3 right-3' : isGrid ? 'top-2 right-2' : 'top-1 right-1'
            }`}
          >
            <div className="relative flex items-center justify-center">
              <div
                className={`rotate-45 bg-[#0F172A] border border-slate-400 shadow-md ${
                  isHero ? 'w-[34px] h-[34px]' : isGrid ? 'w-[22px] h-[22px]' : 'w-[17px] h-[17px]'
                }`}
              />
              <span
                className={`absolute font-mono-num font-extrabold text-white leading-none ${
                  isHero ? 'text-[16px]' : isGrid ? 'text-[10.5px]' : 'text-[8.5px]'
                }`}
              >
                {displayOvr}
              </span>
            </div>
            {chemistryBonus > 0 && (
              <span className="rounded bg-emerald-600 text-white px-1 font-mono-num text-[7px] font-bold">
                +{chemistryBonus}
              </span>
            )}
            {rosterTag}
          </div>

          {/* Real Photorealistic Athlete Cutout */}
          <div
            className={`absolute z-10 inset-x-0 ${
              isHero
                ? 'top-[14px] bottom-[34px] pl-6 pr-3'
                : isGrid
                ? 'top-[10px] bottom-[22px] pl-3.5 pr-2'
                : 'top-[6px] bottom-[15px] px-1'
            }`}
            style={portraitParallaxStyle}
          >
            <AthletePortrait
              template={template}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={club?.accentColor}
              crest={club?.crest}
              jerseyPattern={club?.jerseyPattern}
              className="w-full h-full"
            />
          </div>

          {/* Bottom Curved Arch White Nameplate */}
          <div
            className="absolute inset-x-0 bottom-0 z-20 bg-white border-t-[3px] border-[#0F172A] flex flex-col items-center justify-center text-center shadow-[0_-4px_12px_rgba(15,23,42,0.12)]"
            style={{
              height: isHero ? '48px' : isGrid ? '30px' : '21px',
              borderTopLeftRadius: '55% 18px',
              borderTopRightRadius: '55% 18px',
              paddingLeft: '8px',
              paddingRight: '8px',
            }}
          >
            <p
              className={`font-heading uppercase tracking-[0.04em] text-[#0F172A] truncate max-w-full leading-none ${
                isHero ? 'text-[16px]' : isGrid ? 'text-[10px]' : 'text-[8px]'
              }`}
            >
              {!isSlot && <span className="font-normal mr-1">{template.firstName}</span>}
              <strong className="font-extrabold">{template.lastName}</strong>
            </p>
            {!isSlot && (
              <p
                className={`font-mono-num uppercase tracking-[0.18em] text-slate-500 leading-none mt-0.5 truncate max-w-full ${
                  isHero ? 'text-[8.5px]' : 'text-[5.5px]'
                }`}
              >
                {POSITION_FULL_EN_CS[template.slot] ?? template.slot} · #{template.number}
              </p>
            )}
          </div>
          {surfaceFx}
        </div>
      );
    }

    /* ---------- 3. GOLD ARCH (Pearl White & Perforated 24K Gold Foil + Giant Hollow Number + Dark Portal) ---------- */
    if (seriesId === 'gold-arch') {
      return (
        <div
          className="absolute inset-0 backface-hidden overflow-hidden rounded-[12px] shadow-[0_12px_32px_rgba(0,0,0,0.6)] select-none"
          style={{ backgroundColor: '#F3F1EA' }}
        >
          {/* Right 72% Brushed Gold Metallic Foil Field */}
          <div
            className="absolute inset-y-0 right-0 w-[72%]"
            style={{
              background:
                'linear-gradient(160deg, #C7A23E 0%, #9F7A1F 45%, #D5B558 80%, #A98223 100%)',
            }}
          />
          {/* Bottom Pearl Cream Base Band */}
          <div
            className="absolute inset-x-0 bottom-0 bg-[#F3F1EA]"
            style={{ height: isHero ? '56px' : isGrid ? '34px' : '22px' }}
          />
          {/* Fine Gold Perforated Dot Matrix along lower-sides */}
          <div
            className="absolute inset-x-0 bottom-0 pointer-events-none opacity-45"
            style={{
              height: '44%',
              backgroundImage: 'radial-gradient(rgba(255,255,255,0.7) 1px, transparent 1px)',
              backgroundSize: isHero ? '9px 9px' : '6px 6px',
              maskImage: 'linear-gradient(90deg, black 0%, transparent 18%, transparent 82%, black 100%)',
              WebkitMaskImage: 'linear-gradient(90deg, black 0%, transparent 18%, transparent 82%, black 100%)',
            }}
          />
          {backdropFx}
          {glareOverlay}

          {/* Dark Circular / Arch Cutout Portal Behind Player */}
          <div
            className="absolute left-1/2 -translate-x-1/2 rounded-full border-[2px] border-white/85 overflow-hidden shadow-inner"
            style={{
              top: isHero ? '44px' : isGrid ? '24px' : '14px',
              width: isHero ? '218px' : isGrid ? '80%' : '82%',
              height: isHero ? '240px' : isGrid ? '66%' : '66%',
              background:
                'radial-gradient(circle at 50% 44%, #3D331B 0%, #14120B 56%, #050504 100%)',
            }}
          >
            {/* Perforated gold dots inside dark arch */}
            <div
              className="absolute inset-0 opacity-35"
              style={{
                backgroundImage: 'radial-gradient(#D4AF37 1.2px, transparent 1.2px)',
                backgroundSize: isHero ? '12px 12px' : '8px 8px',
              }}
            />
          </div>

          {/* Giant Hollow Outlined Jersey Number Top-Right */}
          <div
            className="absolute z-10 right-1.5 top-0 leading-none pointer-events-none"
            style={{
              fontFamily: 'var(--font-heading)',
              fontWeight: 800,
              fontSize: isHero ? '84px' : isGrid ? '48px' : '30px',
              color: 'transparent',
              WebkitTextStroke: isHero ? '2px rgba(255,255,255,0.82)' : '1.2px rgba(255,255,255,0.82)',
              letterSpacing: '-0.05em',
            }}
          >
            {template.number}
          </div>

          {/* Top-Left Foil Monogram & OVR */}
          <div
            className={`absolute z-30 flex flex-col items-start ${
              isHero ? 'top-2.5 left-2.5' : isGrid ? 'top-1.5 left-1.5' : 'top-1 left-1'
            }`}
          >
            <div
              className={`rounded-md bg-[#18140C] border border-[#DFC066] shadow flex items-baseline gap-1 ${
                isHero ? 'px-2 py-1' : isGrid ? 'px-1.5 py-0.5' : 'px-1 py-0'
              }`}
            >
              <span
                className={`font-mono-num font-extrabold text-[#F5D77F] leading-none ${
                  isHero ? 'text-[19px]' : isGrid ? 'text-[12px]' : 'text-[10px]'
                }`}
              >
                {displayOvr}
              </span>
              {!isSlot && (
                <span className={`font-mono-num font-bold text-[#C7A23E] leading-none ${isHero ? 'text-[7.5px]' : 'text-[5.5px]'}`}>
                  GOLD
                </span>
              )}
            </div>
            {chemistryBonus > 0 && (
              <span className="mt-0.5 rounded bg-emerald-500 text-slate-950 px-1 font-mono-num text-[7px] font-extrabold">
                +{chemistryBonus}
              </span>
            )}
            {rosterTag}
          </div>

          {/* Vertical Recessed Stamped Serial Number on Right Edge */}
          {!isSlot && (
            <div
              className="absolute z-20 right-1.5 top-[36%] bg-[#C7A23E]/90 border border-[#735512] px-0.5 py-1.5 shadow-inner"
            >
              <span
                className={`block font-mono-num font-bold tracking-widest text-[#FFF7D6] leading-none ${
                  isHero ? 'text-[9px]' : 'text-[6px]'
                }`}
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {serial}
              </span>
            </div>
          )}

          {/* Real Photorealistic Athlete Cutout Breaking Out Over Arch */}
          <div
            className={`absolute z-20 inset-x-0 ${
              isHero
                ? 'top-[18px] bottom-[34px] px-4'
                : isGrid
                ? 'top-[12px] bottom-[22px] px-2.5'
                : 'top-[8px] bottom-[15px] px-1'
            }`}
            style={portraitParallaxStyle}
          >
            <AthletePortrait
              template={template}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              accentColor={club?.accentColor}
              crest={club?.crest}
              jerseyPattern={club?.jerseyPattern}
              className="w-full h-full"
            />
          </div>

          {/* Bottom-Left Hollow Position Letter */}
          {!isSlot && (
            <span
              className="absolute z-20 left-2.5 leading-none pointer-events-none font-heading font-extrabold"
              style={{
                bottom: isHero ? '42px' : '26px',
                fontSize: isHero ? '28px' : '16px',
                color: 'transparent',
                WebkitTextStroke: isHero ? '1.5px #B08728' : '1px #B08728',
              }}
            >
              {template.slot}
            </span>
          )}

          {/* Clean Editorial Bottom Footer */}
          <div
            className="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center justify-center text-center px-2"
            style={{ height: isHero ? '48px' : isGrid ? '30px' : '20px' }}
          >
            <p
              className={`font-heading uppercase tracking-[0.06em] text-[#14120B] truncate max-w-full leading-none ${
                isHero ? 'text-[15.5px]' : isGrid ? 'text-[9.5px]' : 'text-[8px]'
              }`}
            >
              {!isSlot && <span className="font-normal mr-1">{template.firstName}</span>}
              <strong className="font-extrabold">{template.lastName}</strong>
            </p>
            {!isSlot && (
              <p
                className={`font-mono-num uppercase tracking-[0.14em] text-[#6B5B35] leading-none mt-0.5 truncate max-w-full ${
                  isHero ? 'text-[8.5px]' : 'text-[5.5px]'
                }`}
              >
                {POSITION_FULL_EN_CS[template.slot] ?? template.slot} · {clubName}
              </p>
            )}
          </div>
          {surfaceFx}
        </div>
      );
    }

    /* ---------- 4. AUTHENTIC PATCH & 5. IMMORTAL PATCH ★ (Brushed Steel/Gold Curved Wings + Real Woven Fabric Patch) ---------- */
    const isImmortal = seriesId === 'master-immortal';
    return (
      <div
        className="absolute inset-0 backface-hidden overflow-hidden rounded-[12px] shadow-[0_14px_36px_rgba(0,0,0,0.7)] select-none"
        style={{
          background: isImmortal
            ? 'linear-gradient(180deg, #090A0F 0%, #171422 50%, #0A090D 100%)'
            : 'linear-gradient(180deg, #11151C 0%, #1F2937 45%, #0F172A 100%)',
        }}
      >
        {/* Subtle Arena Ice & Crowd Bokeh Background */}
        <div
          className="absolute inset-x-[10%] top-[10%] bottom-[26%] opacity-55 pointer-events-none"
          style={{
            background: isImmortal
              ? `radial-gradient(circle at 50% 42%, ${primaryColor}55 0%, rgba(212,175,55,0.22) 45%, #090A0F 85%)`
              : `radial-gradient(circle at 50% 40%, rgba(226,232,240,0.35) 0%, ${primaryColor}35 48%, #0F172A 90%)`,
          }}
        />
        {isImmortal && effectPreset === 'legacy' && (
          <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-55 foil-sheen-legend" />
        )}
        {glareOverlay}

        {/* Real Photorealistic Athlete Cutout (framed cleanly above patch pedestal) */}
        <div
          className={`absolute z-10 inset-x-0 ${
            isHero
              ? 'top-[28px] bottom-[54px] px-4'
              : isGrid
              ? 'top-[18px] bottom-[34px] px-2.5'
              : 'top-[13px] bottom-[22px] px-1'
          }`}
          style={portraitParallaxStyle}
        >
          <AthletePortrait
            template={template}
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            accentColor={club?.accentColor}
            crest={club?.crest}
            jerseyPattern={club?.jerseyPattern}
            className="w-full h-full"
          />
        </div>

        {/* Symmetrical Sweeping Brushed Titanium / 24K Gold Curved Side Wings + Pedestal Arch */}
        <svg
          viewBox="0 0 250 350"
          className="absolute inset-0 w-full h-full z-20 pointer-events-none"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={wingGradId} x1="0" y1="0" x2="1" y2="1">
              {isImmortal ? (
                <>
                  <stop offset="0%" stopColor="#1E1910" />
                  <stop offset="35%" stopColor="#3B2F18" />
                  <stop offset="65%" stopColor="#14110B" />
                  <stop offset="100%" stopColor="#2E2412" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#2B313B" />
                  <stop offset="45%" stopColor="#4B5563" />
                  <stop offset="100%" stopColor="#1F242D" />
                </>
              )}
            </linearGradient>
            <linearGradient id={trimGradId} x1="0" y1="0" x2="0" y2="1">
              {isImmortal ? (
                <>
                  <stop offset="0%" stopColor="#FCE694" />
                  <stop offset="50%" stopColor="#C89B2D" />
                  <stop offset="100%" stopColor="#F5D77F" />
                </>
              ) : (
                <>
                  <stop offset="0%" stopColor="#F1F5F9" />
                  <stop offset="50%" stopColor="#94A3B8" />
                  <stop offset="100%" stopColor="#E2E8F0" />
                </>
              )}
            </linearGradient>
          </defs>

          {/* Outer wing framing mask so player stays cleanly inside the curved wings */}
          <path
            d="M0 32 L20 32 C52 102 52 248 20 350 L0 350 Z"
            fill={isImmortal ? '#090A0F' : '#0E121A'}
          />
          <path
            d="M250 32 L230 32 C198 102 198 248 230 350 L250 350 Z"
            fill={isImmortal ? '#090A0F' : '#0E121A'}
          />

          {/* Left Sweeping Curved Wing */}
          <path
            d="M0 32 C34 105 34 225 0 322 L0 350 L20 350 C52 248 52 102 20 32 Z"
            fill={`url(#${wingGradId})`}
            stroke={`url(#${trimGradId})`}
            strokeWidth="2.2"
          />
          {/* Right Sweeping Curved Wing */}
          <path
            d="M250 32 C216 105 216 225 250 322 L250 350 L230 350 C198 248 198 102 230 32 Z"
            fill={`url(#${wingGradId})`}
            stroke={`url(#${trimGradId})`}
            strokeWidth="2.2"
          />

          {/* Etched metallic ruler tick marks along both wings */}
          <g stroke={`url(#${trimGradId})`} strokeWidth="1.2" opacity="0.65">
            {Array.from({ length: 14 }).map((_, i) => {
              const y = 100 + i * 11;
              return (
                <React.Fragment key={i}>
                  <line x1="2" y1={y} x2="18" y2={y + 2} />
                  <line x1="248" y1={y} x2="232" y2={y + 2} />
                </React.Fragment>
              );
            })}
          </g>

          {/* Center-Bottom Sculpted Patch Pedestal Arch */}
          <path
            d="M28 350 L62 242 Q72 224 92 224 L158 224 Q178 224 188 242 L222 350 Z"
            fill={`url(#${wingGradId})`}
            stroke={`url(#${trimGradId})`}
            strokeWidth="2.6"
          />
        </svg>

        {/* Top Header Bar: Spaced Uppercase Player Name + OVR */}
        <div
          className={`absolute inset-x-0 top-0 z-30 flex items-center justify-between border-b ${
            isImmortal ? 'bg-[#0C0A06]/92 border-[#D4AF37]/50' : 'bg-[#0E1117]/92 border-slate-500/40'
          } ${isHero ? 'h-[34px] px-3' : isGrid ? 'h-[22px] px-2' : 'h-[16px] px-1.5'}`}
        >
          <p
            className={`font-heading font-bold uppercase tracking-[0.12em] truncate ${
              isImmortal ? 'text-[#F8E4A0]' : 'text-white'
            } ${isHero ? 'text-[12px]' : isGrid ? 'text-[8px]' : 'text-[6.5px]'}`}
          >
            {isSlot ? template.lastName : template.fullName}
          </p>
          <div className="shrink-0 flex items-center gap-1 ml-1">
            {isImmortal && !isSlot && (
              <Star className={`fill-[#F5D77F] text-[#F5D77F] ${isHero ? 'w-3 h-3' : 'w-2 h-2'}`} />
            )}
            <span
              className={`font-mono-num font-extrabold leading-none ${
                isImmortal ? 'text-[#F5D77F]' : 'text-sky-300'
              } ${isHero ? 'text-[15px]' : isGrid ? 'text-[10.5px]' : 'text-[9px]'}`}
            >
              {displayOvr}
            </span>
          </div>
        </div>

        {/* Left Vertical Stamped Copper-Gold Serial (e.g. 29/50 or 01/10) */}
        {!isSlot && (
          <div
            className="absolute z-30"
            style={{
              left: isHero ? '38px' : '23px',
              top: isHero ? '48px' : '29px',
            }}
          >
            <span
              className={`block font-mono-num font-bold tracking-widest drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
                isImmortal ? 'text-[#F5D77F]' : 'text-[#E3B867]'
              } ${isHero ? 'text-[10px]' : 'text-[6.5px]'}`}
              style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
            >
              {serial}
            </span>
          </div>
        )}

        {/* Roster/Duplicate badge top-right below header */}
        {(rosterTag || chemistryBonus > 0) && (
          <div className="absolute right-2 top-[26px] z-30 flex flex-col items-end gap-0.5">
            {chemistryBonus > 0 && (
              <span className="rounded bg-emerald-500 text-slate-950 px-1 font-mono-num text-[7px] font-extrabold">
                +{chemistryBonus}
              </span>
            )}
            {rosterTag}
          </div>
        )}

        {/* Center-Bottom Authentic Woven Fabric Patch Window */}
        <div
          className="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center justify-end text-center"
          style={{
            height: isHero ? '122px' : isGrid ? '76px' : '46px',
            paddingBottom: isHero ? '8px' : isGrid ? '4px' : '3px',
          }}
        >
          {!isSlot && (
            <p
              className={`font-mono-num font-bold uppercase tracking-[0.16em] leading-none mb-1 ${
                isImmortal ? 'text-[#F5D77F]' : 'text-slate-200'
              } ${isHero ? 'text-[8.5px]' : 'text-[5.5px]'}`}
            >
              {clubName}
            </p>
          )}

          {/* Real Woven Twill Jersey Swatch */}
          <FabricPatchSwatch
            primaryColor={primaryColor}
            secondaryColor={secondaryColor}
            goldBezel={isImmortal}
            compact={!isHero}
            glareX={tilt.gx}
            glareY={tilt.gy}
            enableSheen={effectPreset !== 'legacy'}
          />

          {isHero ? (
            <div className="mt-1.5 leading-none">
              <p className="text-[7px] font-semibold uppercase tracking-[0.26em] text-slate-300">
                {isImmortal ? 'MISTROVSKÁ EDICE' : 'AUTENTICKÝ DRES'}
              </p>
              <p
                className={`font-heading font-extrabold uppercase tracking-[0.34em] text-[13px] mt-0.5 ${
                  isImmortal ? 'text-[#F5D77F]' : 'text-white'
                }`}
              >
                PATCH
              </p>
            </div>
          ) : (
            <p
              className={`font-heading font-extrabold uppercase tracking-[0.22em] leading-none mt-1 ${
                isImmortal ? 'text-[#F5D77F]' : 'text-white'
              } ${isGrid ? 'text-[8px]' : 'text-[6px]'}`}
            >
              {isSlot ? `${template.slot} · #${template.number}` : 'PATCH'}
            </p>
          )}
        </div>
        {surfaceFx}
      </div>
    );
  };

  /* =====================================================================
     PHYSICAL TRADING CARD BACK FACE (Full 6 Czech Stats + Bio + Ability)
     ===================================================================== */
  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={handleClick}
      style={{ aspectRatio: '5 / 7' }}
      className={`perspective-1000 select-none ${
        onClick || allowTapFlip ? 'cursor-pointer active:scale-[0.98] transition-transform' : ''
      } ${sizeClass} ${className}`}
    >
      <div
        className={`relative w-full h-full transform-style-3d rounded-[12px] transition-transform ${
          tilt.active ? 'duration-75' : autoOrbit ? 'duration-75' : 'duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        style={{
          transform: tiltTransform,
          ...outerAuraStyle,
        }}
      >
        {renderFrontFace()}

        {/* Back Face — Series-Matched Physical Collector Breakdown */}
        <HockeyCardBack
          template={template}
          club={club}
          seriesId={seriesId}
          displayOvr={displayOvr}
          serial={serial}
          level={instance?.level ?? (isPro ? 15 : 1)}
          isPro={isPro}
          age={collectorMeta.age}
          backPillarBlocks={backPillarBlocks}
          size={size}
        />
      </div>
    </div>
  );
};
