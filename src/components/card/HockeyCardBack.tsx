import React from 'react';
import { Star, Zap } from 'lucide-react';
import { ClubTeam, PlayerTemplate, ROLE_LABEL_CS } from '../../types/game';
import { CardSeriesId } from '../../data/cardSeries';
import { ClubCrest } from '../club/ClubCrest';
import { NationBadge } from '../club/NationBadge';

export interface CardBackPillarBlock {
  code: string;
  label: string;
  pillarVal: number;
  isStandout: boolean;
  peerDelta: number;
  subs: Array<{
    key: string;
    code: string;
    val: number;
    boosted: boolean;
    standoutTier?: 'SIGNATURE' | 'STRONG';
    peerDelta: number;
  }>;
}

interface HockeyCardBackProps {
  template: PlayerTemplate;
  club?: ClubTeam;
  seriesId: CardSeriesId;
  displayOvr: number;
  serial: string;
  level: number;
  isPro: boolean;
  age: number;
  backPillarBlocks: CardBackPillarBlock[];
  size: 'slot' | 'grid' | 'hero';
}

function clampPct(val: number): number {
  return Math.max(14, Math.min(100, Math.round(((val - 40) / 59) * 100)));
}

export const HockeyCardBack: React.FC<HockeyCardBackProps> = ({
  template,
  club,
  seriesId,
  displayOvr,
  serial,
  level,
  isPro,
  age,
  backPillarBlocks,
}) => {
  const primaryColor = club?.primaryColor ?? '#1D4ED8';
  const secondaryColor = club?.secondaryColor ?? '#E2E8F0';
  const handLabel = template.hand === 'R' ? 'P' : 'L';
  const roleSubtitle = `${template.slot} · ${ROLE_LABEL_CS[template.role]} · #${template.number} (${handLabel})`;

  /* =====================================================================
     1. COPPER EDITION (Dark Navy + Brushed Copper Double Frame + Crimson Ribbon)
     Matches "BRONZOVÁ EDICE" reference
     ===================================================================== */
  if (seriesId === 'victory-copper') {
    return (
      <div
        className="absolute inset-0 backface-hidden rotate-y-180 overflow-hidden rounded-[14px] p-[5px] shadow-[0_14px_34px_rgba(0,0,0,0.7)] select-none"
        style={{
          background:
            'linear-gradient(150deg, #E5A973 0%, #8E5122 32%, #D4935E 62%, #6E3B16 100%)',
        }}
      >
        <div
          className="relative w-full h-full rounded-[10px] flex flex-col px-2.5 pt-2.5 pb-2.5 overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 8%, #203752 0%, #122133 48%, #0B1522 100%)',
            boxShadow: 'inset 0 0 0 1px rgba(226, 163, 108, 0.58)',
          }}
        >
          {/* Top-Right Skewed Crimson OVR Ribbon */}
          <div className="absolute top-2.5 right-2.5 z-20 -skew-x-10 bg-gradient-to-r from-[#991B1B] to-[#DC2626] border border-white/85 px-2.5 py-1 shadow-md flex items-baseline gap-1 rounded-[2px]">
            <span className="font-mono-num text-[16px] font-extrabold text-white leading-none">
              {displayOvr}
            </span>
            <span className="font-mono-num text-[7.5px] font-bold text-red-100 leading-none">
              OVR
            </span>
          </div>

          {/* Centered Header */}
          <div className="flex flex-col items-center text-center pb-2 shrink-0">
            {club && (
              <div className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
                <ClubCrest
                  crest={club.crest}
                  primaryColor={primaryColor}
                  secondaryColor={secondaryColor}
                  size={34}
                />
              </div>
            )}
            <p className="font-heading text-[15px] font-extrabold uppercase tracking-[0.06em] text-white leading-tight mt-1 max-w-full truncate px-1">
              {template.fullName}
            </p>
            <p className="font-mono-num text-[9px] font-medium uppercase tracking-[0.07em] text-slate-300/85 leading-none mt-0.5 truncate max-w-full">
              {roleSubtitle}
            </p>
            <span className="font-mono-num text-[10.5px] font-bold tracking-[0.14em] text-[#E6A56E] leading-none mt-1">
              {serial}
            </span>
          </div>

          {/* 2x3 Bold Pillar Grid */}
          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2">
            {backPillarBlocks.map((block) => {
              const elite = block.isStandout;
              return (
                <div
                  key={block.code}
                  className="rounded-[9px] px-2.5 py-1.5 flex flex-col justify-center gap-1.5 min-h-0 border"
                  style={{
                    backgroundColor: elite ? 'rgba(34, 58, 86, 0.94)' : 'rgba(13, 25, 40, 0.86)',
                    borderColor: elite ? 'rgba(251, 191, 36, 0.88)' : 'rgba(204, 140, 88, 0.5)',
                    boxShadow: elite ? 'inset 0 0 14px rgba(251, 191, 36, 0.22)' : 'none',
                  }}
                >
                  <div>
                    <div className="flex items-baseline justify-between leading-none">
                      <span className="font-heading text-[12.5px] font-extrabold tracking-[0.05em] text-white inline-flex items-center gap-1">
                        {block.code}
                        {elite && (
                          <Star className="w-2.5 h-2.5 fill-[#FCD34D] text-[#FCD34D] shrink-0" />
                        )}
                      </span>
                      <span
                        className="font-mono-num text-[15px] font-extrabold leading-none"
                        style={{ color: elite ? '#FDE68A' : '#E3A16B' }}
                      >
                        {block.pillarVal}
                      </span>
                    </div>
                    <div className="mt-1.5 h-[5.5px] w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${clampPct(block.pillarVal)}%`,
                          background: elite
                            ? 'linear-gradient(90deg, #D97706 0%, #FDE68A 100%)'
                            : 'linear-gradient(90deg, #9A5B2A 0%, #ECAE77 100%)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                    {block.subs.map((sub) => {
                      const isSig = sub.standoutTier === 'SIGNATURE';
                      const isStrong = sub.standoutTier === 'STRONG';
                      const isHl = isSig || isStrong;
                      return (
                        <div
                          key={sub.key}
                          className={`flex items-center justify-between leading-none ${
                            isHl
                              ? isSig
                                ? 'rounded px-1 py-[1.5px] bg-amber-400/22 ring-1 ring-amber-300/60'
                                : 'rounded px-1 py-[1.5px] bg-amber-400/12 ring-1 ring-amber-300/35'
                              : 'px-0.5 py-[1.5px]'
                          }`}
                        >
                          <span
                            className={`text-[9.5px] font-semibold ${
                              isHl ? 'text-[#FDE68A]' : 'text-slate-300/80'
                            }`}
                          >
                            {sub.code}
                          </span>
                          <span
                            className={`font-mono-num text-[10.5px] font-extrabold ${
                              isHl
                                ? 'text-[#FEF08A]'
                                : sub.boosted
                                ? 'text-[#F8CC99]'
                                : 'text-white'
                            }`}
                          >
                            {sub.val}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Footer — Centered Copper Pill if no ability, else Split Left Meta + Right Pill */}
          {template.ability ? (
            <div className="mt-2 shrink-0 flex items-center justify-between gap-2 px-0.5">
              <div className="flex items-center gap-1.5 min-w-0 text-slate-100">
                <NationBadge
                  code={template.nation}
                  variant="plain"
                  codeFirst
                  className="text-slate-100 shrink-0"
                />
                <span className="text-white/25 text-[9px]">|</span>
                <span className="font-mono-num text-[9px] font-semibold text-slate-200 whitespace-nowrap">
                  {age} let
                </span>
                <span className="text-white/25 text-[9px]">|</span>
                <span className="font-mono-num text-[9px] font-semibold text-slate-200 whitespace-nowrap">
                  ${template.salaryCapHit.toFixed(1)}M
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#C88856]/22 border border-[#E6A770]/75 px-2 py-1 text-[8.5px] font-bold text-[#F8CC99] whitespace-nowrap shrink-0">
                <Zap className="w-2.5 h-2.5 text-[#F5B97E] shrink-0 fill-[#F5B97E]/30" />
                <span>
                  {template.ability.name} +{template.ability.boost}
                </span>
              </span>
            </div>
          ) : (
            <div className="mt-2 shrink-0 flex justify-center">
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 border"
                style={{
                  backgroundColor: 'rgba(9, 17, 28, 0.9)',
                  borderColor: 'rgba(212, 148, 96, 0.65)',
                }}
              >
                <NationBadge
                  code={template.nation}
                  variant="plain"
                  codeFirst
                  className="text-slate-100 shrink-0"
                />
                <span className="text-white/30 text-[9px]">|</span>
                <span className="font-mono-num text-[9.5px] font-semibold text-slate-100 whitespace-nowrap">
                  {age} let
                </span>
                <span className="text-white/30 text-[9px]">|</span>
                <span className="font-mono-num text-[9.5px] font-semibold text-slate-100 whitespace-nowrap">
                  ${template.salaryCapHit.toFixed(1)}M
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  /* =====================================================================
     2. PRIME AUTHENTICS (Pearl White + Concentric Rings + Navy Diamond OVR)
     Matches "PRIME AUTHENTICS" reference
     ===================================================================== */
  if (seriesId === 'prime-authentics') {
    return (
      <div
        className="absolute inset-0 backface-hidden rotate-y-180 overflow-hidden rounded-[14px] border border-slate-300 shadow-[0_14px_32px_rgba(0,0,0,0.48)] flex flex-col px-2.5 pt-2.5 pb-2.5 select-none"
        style={{ backgroundColor: '#FCFBF8' }}
      >
        {/* Subtle Concentric Radial Rings Behind Top Crest */}
        <svg
          viewBox="0 0 250 350"
          className="absolute inset-0 w-full h-full pointer-events-none"
          aria-hidden="true"
        >
          <g transform="translate(125 68)">
            {Array.from({ length: 13 }).map((_, i) => (
              <circle
                key={i}
                r={18 + i * 10}
                fill="none"
                stroke={primaryColor}
                strokeWidth="3.4"
                opacity={Math.max(0.05, 0.22 - i * 0.013)}
              />
            ))}
          </g>
        </svg>

        {/* Top-Left Rotated Navy Diamond OVR Badge */}
        <div className="absolute top-2.5 left-2.5 z-20 flex items-center justify-center">
          <div className="relative flex items-center justify-center w-[36px] h-[36px]">
            <div className="w-[28px] h-[28px] rotate-45 bg-[#14243B] border-[1.5px] border-white shadow-md rounded-[2px]" />
            <span className="absolute font-mono-num text-[14px] font-extrabold text-white leading-none">
              {displayOvr}
            </span>
          </div>
        </div>

        {/* Centered Header */}
        <div className="relative z-10 flex flex-col items-center text-center pb-2 shrink-0">
          {club && (
            <ClubCrest
              crest={club.crest}
              primaryColor={primaryColor}
              secondaryColor={secondaryColor}
              size={34}
            />
          )}
          <p className="font-heading text-[15px] font-extrabold uppercase tracking-[0.05em] text-[#0F172A] leading-tight mt-1 max-w-full truncate px-7">
            {template.fullName}
          </p>
          <p className="font-mono-num text-[9px] font-medium uppercase tracking-[0.07em] text-slate-600 leading-none mt-0.5 truncate max-w-full">
            {roleSubtitle}
          </p>
          <span
            className="font-mono-num text-[10.5px] font-bold tracking-[0.14em] leading-none mt-1"
            style={{ color: primaryColor }}
          >
            {serial}
          </span>
        </div>

        {/* 2x3 Softly Tinted Translucent Pillar Grid */}
        <div className="relative z-10 flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2">
          {backPillarBlocks.map((block) => {
            const elite = block.isStandout;
            const barColor = elite ? '#0D9488' : primaryColor;
            return (
              <div
                key={block.code}
                className="rounded-[9px] px-2.5 py-1.5 flex flex-col justify-center gap-1.5 min-h-0 border backdrop-blur-[1px]"
                style={{
                  background: elite
                    ? 'linear-gradient(180deg, rgba(13, 148, 136, 0.16) 0%, rgba(13, 148, 136, 0.08) 100%)'
                    : `linear-gradient(180deg, ${primaryColor}14 0%, ${primaryColor}09 100%)`,
                  borderColor: elite ? 'rgba(13, 148, 136, 0.6)' : `${primaryColor}38`,
                }}
              >
                <div>
                  <div className="flex items-baseline justify-between leading-none">
                    <span className="font-heading text-[12.5px] font-extrabold tracking-[0.04em] text-[#0F172A] inline-flex items-center gap-1">
                      {block.code}
                      {elite && (
                        <Star className="w-2.5 h-2.5 fill-[#0D9488] text-[#0D9488] shrink-0" />
                      )}
                    </span>
                    <span
                      className="font-mono-num text-[15px] font-extrabold leading-none"
                      style={{ color: elite ? '#0F766E' : '#0F172A' }}
                    >
                      {block.pillarVal}
                    </span>
                  </div>
                  <div className="mt-1.5 h-[5.5px] w-full rounded-full bg-slate-300/55 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${clampPct(block.pillarVal)}%`,
                        backgroundColor: barColor,
                        opacity: 0.92,
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  {block.subs.map((sub) => {
                    const isSig = sub.standoutTier === 'SIGNATURE';
                    const isStrong = sub.standoutTier === 'STRONG';
                    const isHl = isSig || isStrong;
                    return (
                      <div
                        key={sub.key}
                        className={`flex items-center justify-between leading-none ${
                          isHl
                            ? isSig
                              ? 'rounded px-1 py-[1.5px] bg-teal-600/18 ring-1 ring-teal-600/45'
                              : 'rounded px-1 py-[1.5px] bg-teal-600/10 ring-1 ring-teal-600/25'
                            : 'px-0.5 py-[1.5px]'
                        }`}
                      >
                        <span
                          className={`text-[9.5px] font-semibold ${
                            isHl ? 'text-[#0F766E]' : 'text-slate-600'
                          }`}
                        >
                          {sub.code}
                        </span>
                        <span
                          className={`font-mono-num text-[10.5px] font-extrabold ${
                            isHl
                              ? 'text-[#0F766E]'
                              : sub.boosted
                              ? 'text-amber-700'
                              : 'text-[#0F172A]'
                          }`}
                        >
                          {sub.val}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Clean Unboxed Light Footer (no border-t divider) */}
        <div className="relative z-10 mt-2 shrink-0 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0 text-[#0F172A]">
            <NationBadge
              code={template.nation}
              variant="plain"
              codeFirst
              className="text-[#0F172A] shrink-0"
            />
            <span className="text-slate-300 text-[9px]">|</span>
            <span className="font-mono-num text-[9px] font-semibold text-slate-700 whitespace-nowrap">
              {age} let
            </span>
            <span className="text-slate-300 text-[9px]">|</span>
            <span className="font-mono-num text-[9px] font-semibold text-slate-700 whitespace-nowrap">
              ${template.salaryCapHit.toFixed(1)}M
            </span>
          </div>
          {template.ability && (
            <span
              className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[8.5px] font-bold text-white whitespace-nowrap shrink-0 shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              <Zap className="w-2.5 h-2.5 text-amber-200 shrink-0 fill-amber-200/40" />
              <span>
                {template.ability.name} +{template.ability.boost}
              </span>
            </span>
          )}
        </div>
      </div>
    );
  }

  /* =====================================================================
     3. GOLD ARCH (Pearl Cream + Perforated Dots + Gold Corner Serial + Hollow #)
     Matches "gold arch - zadní strana.jpeg" reference
     ===================================================================== */
  if (seriesId === 'gold-arch') {
    return (
      <div
        className="absolute inset-0 backface-hidden rotate-y-180 overflow-hidden rounded-[14px] border border-[#D4AF37]/70 shadow-[0_14px_34px_rgba(0,0,0,0.58)] flex flex-col px-2.5 pt-2.5 pb-2.5 select-none"
        style={{ backgroundColor: '#FAF7F0' }}
      >
        {/* Subtle Gold Perforated Dot Matrix along corners */}
        <div
          className="absolute inset-0 pointer-events-none opacity-45"
          style={{
            backgroundImage: 'radial-gradient(rgba(199, 162, 62, 0.55) 1px, transparent 1px)',
            backgroundSize: '8px 8px',
            maskImage:
              'radial-gradient(ellipse at 50% 50%, transparent 45%, black 100%)',
            WebkitMaskImage:
              'radial-gradient(ellipse at 50% 50%, transparent 45%, black 100%)',
          }}
        />

        {/* Bottom-left diagonal gold hairlines */}
        <svg
          viewBox="0 0 250 350"
          className="absolute inset-0 w-full h-full pointer-events-none opacity-55"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <line x1="0" y1="255" x2="95" y2="350" stroke="#D4AF37" strokeWidth="1.2" />
          <line x1="0" y1="268" x2="82" y2="350" stroke="#D4AF37" strokeWidth="0.8" />
        </svg>

        {/* Giant Hollow Outlined Jersey Number Top-Right */}
        <div
          className="absolute right-1.5 top-[14px] leading-none pointer-events-none z-0"
          style={{
            fontFamily: 'var(--font-heading)',
            fontWeight: 800,
            fontSize: '78px',
            color: 'transparent',
            WebkitTextStroke: '1.8px rgba(199, 162, 62, 0.55)',
            letterSpacing: '-0.05em',
          }}
        >
          {template.number}
        </div>

        {/* Top-Right Folded Metallic Gold Serial Tab */}
        <div
          className="absolute top-0 right-0 z-20 px-3 py-1 shadow-sm"
          style={{
            background: 'linear-gradient(135deg, #EAD07B 0%, #C7A23E 100%)',
            clipPath: 'polygon(12% 0, 100% 0, 100% 100%, 0 100%)',
          }}
        >
          <span className="font-mono-num text-[9.5px] font-extrabold tracking-[0.08em] text-[#2A1F06] leading-none">
            {serial}
          </span>
        </div>

        {/* Header Row: Dark Gold OVR Box + Crest + Player Name */}
        <div className="relative z-10 flex items-center gap-2 pr-14 shrink-0">
          <div className="shrink-0 rounded-[8px] bg-[#18140C] border-[1.5px] border-[#D4AF37] px-2.5 py-1.5 flex items-baseline gap-1 shadow-sm">
            <span className="font-mono-num text-[19px] font-extrabold text-[#F5D77F] leading-none">
              {displayOvr}
            </span>
            <span className="font-mono-num text-[7px] font-bold text-[#C7A23E] tracking-wider leading-none">
              GOLD
            </span>
          </div>
          {club && (
            <div className="shrink-0">
              <ClubCrest
                crest={club.crest}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
                size={26}
              />
            </div>
          )}
          <div className="min-w-0">
            <p className="font-heading text-[12px] font-extrabold uppercase tracking-[0.03em] text-[#14120B] leading-tight truncate">
              {template.fullName}
            </p>
            <div className="flex items-center gap-1 mt-0.5 min-w-0">
              <span className="font-mono-num text-[7.5px] font-semibold uppercase tracking-[0.05em] text-[#6B5B35] truncate">
                {template.slot} · {ROLE_LABEL_CS[template.role]}
              </span>
              <NationBadge code={template.nation} compact variant="plain" />
            </div>
          </div>
        </div>

        {/* Compact 4-Pill Metadata Row (Exact Czech Labels) */}
        <div className="relative z-10 flex items-center justify-between gap-1 mt-2 mb-2 shrink-0">
          <div className="rounded-[6px] bg-[#F3ECE0]/95 border border-[#D4AF37]/50 py-1 px-1.5 flex items-center justify-center shrink-0">
            <NationBadge
              code={template.nation}
              variant="plain"
              codeFirst
              className="text-[#2A2210] scale-[0.92]"
            />
          </div>
          <div className="rounded-[6px] bg-[#F3ECE0]/95 border border-[#D4AF37]/50 py-1 px-1.5 flex items-center justify-center shrink-0">
            <span className="font-mono-num text-[8px] font-bold text-[#2A2210] whitespace-nowrap">
              {age} let
            </span>
          </div>
          <div className="flex-1 min-w-0 rounded-[6px] bg-[#F3ECE0]/95 border border-[#D4AF37]/50 py-1 px-1 flex items-center justify-center">
            <span className="font-mono-num text-[8px] font-bold text-[#2A2210] whitespace-nowrap">
              Level {level}/{isPro ? 15 : 10}
            </span>
          </div>
          <div className="flex-1 min-w-0 rounded-[6px] bg-[#F3ECE0]/95 border border-[#D4AF37]/50 py-1 px-1 flex items-center justify-center">
            <span className="font-mono-num text-[8px] font-bold text-[#2A2210] whitespace-nowrap">
              Plat ${template.salaryCapHit.toFixed(1)}M
            </span>
          </div>
        </div>

        {/* 2x3 Ivory Pillar Cards with Capsule Mini Bars & Filled Rating Badges */}
        <div className="relative z-10 flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2">
          {backPillarBlocks.map((block) => {
            const elite = block.isStandout;
            return (
              <div
                key={block.code}
                className="rounded-[9px] bg-white/94 px-2 py-1.5 flex flex-col justify-center gap-1.5 min-h-0 shadow-[0_1px_5px_rgba(120,95,30,0.1)] border"
                style={{
                  borderColor: elite ? 'rgba(18, 184, 166, 0.72)' : 'rgba(212, 175, 55, 0.48)',
                }}
              >
                <div className="flex items-start justify-between gap-1">
                  <div className="min-w-0">
                    <span className="font-heading text-[12px] font-extrabold tracking-[0.04em] text-[#14120B] leading-none inline-flex items-center gap-0.5">
                      {block.code}
                      {elite && (
                        <Star className="w-2.5 h-2.5 fill-[#12B8A6] text-[#12B8A6] shrink-0" />
                      )}
                    </span>
                    <span className="block text-[7.5px] text-[#7A6B49] leading-tight truncate mt-0.5">
                      {block.label}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 rounded-[5px] px-2 py-0.5 font-mono-num text-[12px] font-extrabold leading-none shadow-xs ${
                      elite ? 'bg-[#12B8A6] text-white' : 'bg-[#E2BD5A] text-[#1C1606]'
                    }`}
                  >
                    {block.pillarVal}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-x-1 gap-y-1">
                  {block.subs.map((sub) => {
                    const isHl = Boolean(sub.standoutTier);
                    const hi = isHl || sub.boosted;
                    return (
                      <div
                        key={sub.key}
                        className={`flex items-center gap-1 leading-none min-w-0 ${
                          isHl ? 'bg-teal-500/14 rounded px-0.5 py-[1px]' : ''
                        }`}
                      >
                        <span
                          className={`text-[8px] font-bold w-[19px] shrink-0 ${
                            isHl ? 'text-[#0F766E]' : 'text-[#6B5B35]'
                          }`}
                        >
                          {sub.code}
                        </span>
                        <div className="flex-1 h-[4.5px] rounded-full bg-[#EFE9DA] overflow-hidden min-w-[12px]">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${clampPct(sub.val)}%`,
                              backgroundColor: hi ? '#0D9488' : '#D4A843',
                            }}
                          />
                        </div>
                        <span
                          className={`font-mono-num text-[9.5px] font-extrabold w-[14px] text-right shrink-0 ${
                            isHl ? 'text-[#0F766E]' : 'text-[#14120B]'
                          }`}
                        >
                          {sub.val}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer: Hollow Position Code (Left) + Rounded-Rect Ability Pill & Desc (Right) */}
        <div className="relative z-10 mt-2 shrink-0 flex items-end justify-between gap-2">
          <span
            className="font-heading font-extrabold leading-none pointer-events-none shrink-0"
            style={{
              fontSize: '28px',
              color: 'transparent',
              WebkitTextStroke: '1.5px #C7A23E',
            }}
          >
            {template.slot}
          </span>

          {template.ability ? (
            <div className="min-w-0 flex flex-col items-end text-right">
              <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#F5E7BD] border border-[#C7A23E]/85 px-2.5 py-1 text-[8.5px] font-extrabold text-[#2A1F06] max-w-full">
                <Zap className="w-2.5 h-2.5 text-[#B4821A] shrink-0 fill-[#D4A843]/40" />
                <span className="truncate">
                  {template.ability.name} (+{template.ability.boost})
                </span>
              </span>
              <p className="text-[7.5px] text-[#6B5B35] truncate max-w-[215px] leading-tight mt-0.5">
                {template.ability.description}
              </p>
            </div>
          ) : (
            <span className="font-mono-num text-[8px] uppercase tracking-[0.16em] text-[#8E7A48]">
              Gold Arch Edition
            </span>
          )}
        </div>
      </div>
    );
  }

  /* =====================================================================
     4. IMMORTAL PATCH ★ (Obsidian + Gold Curved Side Wings)
     5. AUTHENTIC PATCH  (Black & Brushed Silver Curved Side Wings)
     Matches "MISTROVSKÁ EDICE · PATCH" reference
     ===================================================================== */
  const isImmortal = seriesId === 'master-immortal';
  const accentHex = isImmortal ? '#F5D77F' : '#E2E8F0';
  const subAccentHex = isImmortal ? '#C89B2D' : '#94A3B8';
  const cardBorderHex = isImmortal ? 'rgba(212, 175, 55, 0.52)' : 'rgba(148, 163, 184, 0.48)';
  const outerBorderHex = isImmortal ? '#C89B2D' : '#94A3B8';

  return (
    <div
      className="absolute inset-0 backface-hidden rotate-y-180 overflow-hidden rounded-[14px] shadow-[0_14px_36px_rgba(0,0,0,0.75)] select-none"
      style={{
        background: isImmortal
          ? 'linear-gradient(180deg, #0D0B08 0%, #17130C 50%, #090806 100%)'
          : 'linear-gradient(180deg, #0E121A 0%, #192230 50%, #0B0F16 100%)',
        border: `1.5px solid ${outerBorderHex}`,
      }}
    >
      {/* Clean Symmetrical Double-Curved Side Wings (NO ruler ticks on back face) */}
      <svg
        viewBox="0 0 250 350"
        className="absolute inset-0 w-full h-full pointer-events-none z-0"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`back-wing-${seriesId}`} x1="0" y1="0" x2="1" y2="1">
            {isImmortal ? (
              <>
                <stop offset="0%" stopColor="#1E1910" />
                <stop offset="40%" stopColor="#3B2F18" />
                <stop offset="70%" stopColor="#14110B" />
                <stop offset="100%" stopColor="#2E2412" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#252C36" />
                <stop offset="45%" stopColor="#475569" />
                <stop offset="100%" stopColor="#1A2029" />
              </>
            )}
          </linearGradient>
          <linearGradient id={`back-trim-${seriesId}`} x1="0" y1="0" x2="0" y2="1">
            {isImmortal ? (
              <>
                <stop offset="0%" stopColor="#FCE694" />
                <stop offset="50%" stopColor="#C89B2D" />
                <stop offset="100%" stopColor="#F5D77F" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="50%" stopColor="#94A3B8" />
                <stop offset="100%" stopColor="#E2E8F0" />
              </>
            )}
          </linearGradient>
        </defs>

        {/* Left Clean Curved Ribbon */}
        <path
          d="M0 14 C36 94 36 248 0 338 L0 350 L12 350 C46 250 46 96 12 0 L0 0 Z"
          fill={`url(#back-wing-${seriesId})`}
          stroke={`url(#back-trim-${seriesId})`}
          strokeWidth="1.6"
          opacity="0.78"
        />
        <path
          d="M22 0 C54 96 54 250 22 350"
          fill="none"
          stroke={`url(#back-trim-${seriesId})`}
          strokeWidth="0.9"
          opacity="0.45"
        />

        {/* Right Clean Curved Ribbon */}
        <path
          d="M250 14 C214 94 214 248 250 338 L250 350 L238 350 C204 250 204 96 238 0 L250 0 Z"
          fill={`url(#back-wing-${seriesId})`}
          stroke={`url(#back-trim-${seriesId})`}
          strokeWidth="1.6"
          opacity="0.78"
        />
        <path
          d="M228 0 C196 96 196 250 228 350"
          fill="none"
          stroke={`url(#back-trim-${seriesId})`}
          strokeWidth="0.9"
          opacity="0.45"
        />
      </svg>

      {/* Solid Flush Top-Left Curved Corner OVR Tab */}
      <div
        className="absolute top-0 left-0 z-20 rounded-br-[12px] px-3 py-1.5 flex items-center gap-1 shadow-md"
        style={{
          background: isImmortal
            ? 'linear-gradient(135deg, #D5B25A 0%, #9C792B 100%)'
            : 'linear-gradient(135deg, #E2E8F0 0%, #94A3B8 100%)',
        }}
      >
        {isImmortal && (
          <Star className="w-3 h-3 fill-[#141008] text-[#141008] shrink-0" />
        )}
        <span
          className="font-mono-num text-[15px] font-extrabold leading-none"
          style={{ color: isImmortal ? '#141008' : '#0F172A' }}
        >
          {displayOvr}
        </span>
      </div>

      {/* Content Layer */}
      <div className="relative z-10 w-full h-full flex flex-col px-3 pt-2.5 pb-2.5">
        {/* Centered Header */}
        <div className="flex flex-col items-center text-center pb-2 shrink-0">
          {club && (
            <div className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
              <ClubCrest
                crest={club.crest}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
                size={34}
              />
            </div>
          )}
          <p className="font-heading text-[15px] font-extrabold uppercase tracking-[0.07em] text-white leading-tight mt-1 max-w-full truncate px-5">
            {template.fullName}
          </p>
          <p className="font-mono-num text-[9px] font-medium uppercase tracking-[0.07em] text-slate-300/85 leading-none mt-0.5 truncate max-w-full">
            {roleSubtitle}
          </p>
          <span
            className="font-mono-num text-[10.5px] font-bold tracking-[0.14em] leading-none mt-1"
            style={{ color: accentHex }}
          >
            {serial}
          </span>
        </div>

        {/* 2x3 Bold Pillar Grid with Cyan-Ice Highlight on Standout Pillar */}
        <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-2">
          {backPillarBlocks.map((block) => {
            const elite = block.isStandout;
            return (
              <div
                key={block.code}
                className="rounded-[9px] px-2.5 py-1.5 flex flex-col justify-center gap-1.5 min-h-0 border"
                style={{
                  background: elite
                    ? 'linear-gradient(180deg, rgba(14, 165, 233, 0.24) 0%, rgba(12, 24, 38, 0.95) 100%)'
                    : isImmortal
                    ? 'rgba(16, 13, 9, 0.92)'
                    : 'rgba(14, 20, 30, 0.92)',
                  borderColor: elite ? 'rgba(56, 189, 248, 0.88)' : cardBorderHex,
                  boxShadow: elite ? 'inset 0 0 14px rgba(56, 189, 248, 0.2)' : 'none',
                }}
              >
                <div>
                  <div className="flex items-baseline justify-between leading-none">
                    <span className="font-heading text-[12.5px] font-extrabold tracking-[0.05em] text-white inline-flex items-center gap-1">
                      {block.code}
                      {elite && (
                        <Star className="w-2.5 h-2.5 fill-[#7DD3FC] text-[#7DD3FC] shrink-0" />
                      )}
                    </span>
                    <span
                      className="font-mono-num text-[15px] font-extrabold leading-none"
                      style={{ color: elite ? '#7DD3FC' : accentHex }}
                    >
                      {block.pillarVal}
                    </span>
                  </div>
                  <div className="mt-1.5 h-[5.5px] w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${clampPct(block.pillarVal)}%`,
                        background: elite
                          ? 'linear-gradient(90deg, #0284C7 0%, #67E8F9 100%)'
                          : isImmortal
                          ? 'linear-gradient(90deg, #9A721E 0%, #F8E092 100%)'
                          : 'linear-gradient(90deg, #64748B 0%, #F1F5F9 100%)',
                      }}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                  {block.subs.map((sub) => {
                    const isSig = sub.standoutTier === 'SIGNATURE';
                    const isStrong = sub.standoutTier === 'STRONG';
                    const isHl = isSig || isStrong;
                    return (
                      <div
                        key={sub.key}
                        className={`flex items-center justify-between leading-none ${
                          isHl
                            ? isImmortal
                              ? isSig
                                ? 'rounded px-1 py-[1.5px] bg-amber-400/22 ring-1 ring-amber-300/60'
                                : 'rounded px-1 py-[1.5px] bg-amber-400/14 ring-1 ring-amber-300/35'
                              : isSig
                              ? 'rounded px-1 py-[1.5px] bg-sky-400/24 ring-1 ring-sky-300/60'
                              : 'rounded px-1 py-[1.5px] bg-sky-400/14 ring-1 ring-sky-300/35'
                            : 'px-0.5 py-[1.5px]'
                        }`}
                      >
                        <span
                          className={`text-[9.5px] font-semibold ${
                            isHl
                              ? isImmortal
                                ? 'text-[#FDE68A]'
                                : 'text-sky-200'
                              : 'text-slate-300/80'
                          }`}
                        >
                          {sub.code}
                        </span>
                        <span
                          className={`font-mono-num text-[10.5px] font-extrabold ${
                            isHl
                              ? isImmortal
                                ? 'text-[#FEF08A]'
                                : 'text-sky-100'
                              : sub.boosted
                              ? isImmortal
                                ? 'text-[#F8E092]'
                                : 'text-sky-300'
                              : 'text-white'
                          }`}
                        >
                          {sub.val}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Footer — Un-squeezed Left Meta + Separate Right Ability Pill */}
        <div className="mt-2 shrink-0 flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0 text-slate-100">
            <NationBadge
              code={template.nation}
              variant="plain"
              codeFirst
              className="text-slate-100 shrink-0"
            />
            <span className="text-white/25 text-[9px]">|</span>
            <span className="font-mono-num text-[9px] font-semibold text-slate-200 whitespace-nowrap">
              {age} let
            </span>
            <span className="text-white/25 text-[9px]">|</span>
            <span className="font-mono-num text-[9px] font-semibold text-slate-200 whitespace-nowrap">
              ${template.salaryCapHit.toFixed(1)}M
            </span>
          </div>
          {template.ability && (
            <span
              className="inline-flex items-center gap-1 rounded-[7px] px-2 py-1 text-[8.5px] font-bold whitespace-nowrap shrink-0 border"
              style={{
                backgroundColor: isImmortal
                  ? 'rgba(212, 175, 55, 0.18)'
                  : 'rgba(148, 163, 184, 0.18)',
                borderColor: subAccentHex,
                color: accentHex,
              }}
            >
              <Zap className="w-2.5 h-2.5 shrink-0" style={{ color: accentHex }} />
              <span>
                {template.ability.name} +{template.ability.boost}
              </span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
