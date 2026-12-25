import React, { useEffect, useState } from 'react';
import { CrestArchetype, PlayerTemplate } from '../../types/game';
import { CLUB_LOGO_MAP, resolveCrestArchetype } from '../club/ClubCrest';

import skaterRushImg from '../../assets/athletes/skater_rush.webp';
import skaterSniperImg from '../../assets/athletes/skater_sniper.webp';
import skaterPlaymakerImg from '../../assets/athletes/skater_playmaker.webp';
import skaterDefenseImg from '../../assets/athletes/skater_defense.webp';
import goalieReadyImg from '../../assets/athletes/goalie_ready.webp';
import goalieButterflyImg from '../../assets/athletes/goalie_butterfly.webp';

import skaterRushMask from '../../assets/athletes/skater_rush_mask.webp';
import skaterSniperMask from '../../assets/athletes/skater_sniper_mask.webp';
import skaterPlaymakerMask from '../../assets/athletes/skater_playmaker_mask.webp';
import skaterDefenseMask from '../../assets/athletes/skater_defense_mask.webp';
import goalieReadyMask from '../../assets/athletes/goalie_ready_mask.webp';
import goalieButterflyMask from '../../assets/athletes/goalie_butterfly_mask.webp';

type PoseId =
  | 'skater_rush'
  | 'skater_sniper'
  | 'skater_playmaker'
  | 'skater_defense'
  | 'goalie_ready'
  | 'goalie_butterfly';

interface PoseConfig {
  id: PoseId;
  baseSrc: string;
  maskSrc: string;
  chestLogo: { cx: number; cy: number; size: number; rotateDeg: number };
  clothLumLo: number;
  clothLumHi: number;
  invertedSecondary?: boolean;
}

const POSE_CONFIGS: Record<PoseId, PoseConfig> = {
  skater_sniper: {
    id: 'skater_sniper',
    baseSrc: skaterSniperImg,
    maskSrc: skaterSniperMask,
    chestLogo: { cx: 0.48, cy: 0.315, size: 0.19, rotateDeg: 8 },
    clothLumLo: 10,
    clothLumHi: 72,
  },
  skater_rush: {
    id: 'skater_rush',
    baseSrc: skaterRushImg,
    maskSrc: skaterRushMask,
    chestLogo: { cx: 0.5, cy: 0.35, size: 0.2, rotateDeg: -10 },
    clothLumLo: 12,
    clothLumHi: 78,
  },
  skater_playmaker: {
    id: 'skater_playmaker',
    baseSrc: skaterPlaymakerImg,
    maskSrc: skaterPlaymakerMask,
    chestLogo: { cx: 0.5, cy: 0.33, size: 0.19, rotateDeg: 2 },
    clothLumLo: 10,
    clothLumHi: 72,
  },
  skater_defense: {
    id: 'skater_defense',
    baseSrc: skaterDefenseImg,
    maskSrc: skaterDefenseMask,
    chestLogo: { cx: 0.47, cy: 0.36, size: 0.21, rotateDeg: 0 },
    clothLumLo: 75,
    clothLumHi: 162,
    invertedSecondary: true,
  },
  goalie_ready: {
    id: 'goalie_ready',
    baseSrc: goalieReadyImg,
    maskSrc: goalieReadyMask,
    chestLogo: { cx: 0.48, cy: 0.37, size: 0.22, rotateDeg: 0 },
    clothLumLo: 16,
    clothLumHi: 86,
  },
  goalie_butterfly: {
    id: 'goalie_butterfly',
    baseSrc: goalieButterflyImg,
    maskSrc: goalieButterflyMask,
    chestLogo: { cx: 0.47, cy: 0.41, size: 0.21, rotateDeg: 0 },
    clothLumLo: 10,
    clothLumHi: 72,
  },
};

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getAthletePoseId(template: PlayerTemplate): PoseId {
  const h = hashStr(template.id);
  if (template.position === 'G') {
    if (template.role === 'REFLEX_G') return 'goalie_butterfly';
    if (template.role === 'POSITIONAL_G') return 'goalie_ready';
    return h % 2 === 0 ? 'goalie_ready' : 'goalie_butterfly';
  }

  if (template.position === 'D') {
    if (template.role === 'OFFENSIVE_D') {
      return h % 2 === 0 ? 'skater_sniper' : 'skater_defense';
    }
    return h % 3 === 0 ? 'skater_rush' : 'skater_defense';
  }

  if (template.role === 'SNIPER') {
    return h % 3 === 0 ? 'skater_rush' : 'skater_sniper';
  }
  if (template.role === 'PLAYMAKER') {
    return h % 3 === 0 ? 'skater_rush' : 'skater_playmaker';
  }
  if (template.role === 'POWER_FORWARD') {
    return h % 2 === 0 ? 'skater_rush' : 'skater_defense';
  }
  const pool: PoseId[] = [
    'skater_rush',
    'skater_playmaker',
    'skater_sniper',
    'skater_defense',
  ];
  return pool[h % pool.length];
}

export function getAthleteImageSrc(template: PlayerTemplate): string {
  return POSE_CONFIGS[getAthletePoseId(template)].baseSrc;
}

/* =====================================================================
   Cached Offscreen Canvas Recolor Pipeline
   ===================================================================== */

interface DecodedPose {
  width: number;
  height: number;
  basePixels: Uint8ClampedArray;
  maskPixels: Uint8ClampedArray;
}

const imageLoadCache = new Map<string, Promise<HTMLImageElement>>();
const poseDataCache = new Map<PoseId, Promise<DecodedPose>>();
const renderedUrlCache = new Map<string, string>();
const inFlightRenderCache = new Map<string, Promise<string>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  const existing = imageLoadCache.get(src);
  if (existing) return existing;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
  imageLoadCache.set(src, p);
  return p;
}

function getDecodedPose(pose: PoseConfig): Promise<DecodedPose> {
  const existing = poseDataCache.get(pose.id);
  if (existing) return existing;

  const p = Promise.all([loadImage(pose.baseSrc), loadImage(pose.maskSrc)]).then(
    ([baseImg, maskImg]) => {
      const width = baseImg.naturalWidth;
      const height = baseImg.naturalHeight;
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('2D canvas unavailable');

      ctx.drawImage(baseImg, 0, 0, width, height);
      const basePixels = new Uint8ClampedArray(
        ctx.getImageData(0, 0, width, height).data
      );

      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(maskImg, 0, 0, width, height);
      const maskPixels = new Uint8ClampedArray(
        ctx.getImageData(0, 0, width, height).data
      );

      return { width, height, basePixels, maskPixels };
    }
  );

  poseDataCache.set(pose.id, p);
  return p;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [29, 78, 216];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

function getRecoloredPortraitUrl(
  pose: PoseConfig,
  primaryColor: string,
  secondaryColor: string,
  crest?: CrestArchetype | string,
  mirror = false
): Promise<string> {
  const resolvedCrest = crest ? resolveCrestArchetype(crest) : '';
  const key = `${pose.id}|${primaryColor.toLowerCase()}|${secondaryColor.toLowerCase()}|${resolvedCrest}|${mirror ? 'M' : 'N'}`;

  const cached = renderedUrlCache.get(key);
  if (cached) return Promise.resolve(cached);

  const inFlight = inFlightRenderCache.get(key);
  if (inFlight) return inFlight;

  const logoSrc = resolvedCrest ? CLUB_LOGO_MAP[resolvedCrest as CrestArchetype] : null;
  const p = Promise.all([
    getDecodedPose(pose),
    logoSrc ? loadImage(logoSrc) : Promise.resolve(null),
  ]).then(([decoded, logoImg]) => {
    const { width, height, basePixels, maskPixels } = decoded;
    const out = new Uint8ClampedArray(basePixels.length);
    const [pr, pg, pb] = parseHexRgb(primaryColor);
    const [sr, sg, sb] = parseHexRgb(secondaryColor);
    const lumLo = pose.clothLumLo;
    const lumSpan = Math.max(15, pose.clothLumHi - lumLo);
    const sLo = pose.invertedSecondary ? 10 : 95;
    const sSpan = pose.invertedSecondary ? 70 : 115;

    for (let i = 0; i < basePixels.length; i += 4) {
      const a = basePixels[i + 3];
      if (a === 0) {
        out[i + 3] = 0;
        continue;
      }

      const r = basePixels[i];
      const g = basePixels[i + 1];
      const b = basePixels[i + 2];
      const mp = maskPixels[i];
      const ms = maskPixels[i + 1];

      if (mp <= 6 && ms <= 6) {
        out[i] = r;
        out[i + 1] = g;
        out[i + 2] = b;
        out[i + 3] = a;
        continue;
      }

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      let or = r;
      let og = g;
      let ob = b;

      if (mp > 6) {
        const wp = mp / 255;
        const pNorm = Math.min(1.35, Math.max(0, (lum - lumLo) / lumSpan));
        const pShade = 0.42 + 0.72 * pNorm;
        const hi = clamp01((pNorm - 0.85) / 0.5) * 48;
        const tr = clamp255(pr * pShade + hi);
        const tg = clamp255(pg * pShade + hi);
        const tb = clamp255(pb * pShade + hi);
        or = or * (1 - wp) + tr * wp;
        og = og * (1 - wp) + tg * wp;
        ob = ob * (1 - wp) + tb * wp;
      }

      if (ms > 6) {
        const ws = ms / 255;
        const sNorm = Math.min(1.25, Math.max(0, (lum - sLo) / sSpan));
        const sShade = 0.55 + 0.58 * sNorm;
        const tr = clamp255(sr * sShade);
        const tg = clamp255(sg * sShade);
        const tb = clamp255(sb * sShade);
        or = or * (1 - ws) + tr * ws;
        og = og * (1 - ws) + tg * ws;
        ob = ob * (1 - ws) + tb * ws;
      }

      out[i] = or;
      out[i + 1] = og;
      out[i + 2] = ob;
      out[i + 3] = a;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return pose.baseSrc;

    ctx.putImageData(new ImageData(out, width, height), 0, 0);

    if (logoImg) {
      const { cx, cy, size, rotateDeg } = pose.chestLogo;
      const drawSize = Math.round(width * size);
      ctx.save();
      ctx.translate(cx * width, cy * height);
      // Pre-flip logo when CSS mirrors the athlete so the emblem always reads correctly
      if (mirror) ctx.scale(-1, 1);
      if (rotateDeg !== 0) {
        ctx.rotate(((mirror ? rotateDeg : -rotateDeg) * Math.PI) / 180);
      }
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 4;
      ctx.drawImage(logoImg, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();
    }

    const dataUrl = canvas.toDataURL('image/webp', 0.9);
    renderedUrlCache.set(key, dataUrl);
    inFlightRenderCache.delete(key);
    return dataUrl;
  }).catch(() => {
    inFlightRenderCache.delete(key);
    return pose.baseSrc;
  });

  inFlightRenderCache.set(key, p);
  return p;
}

interface AthletePortraitProps {
  template: PlayerTemplate;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  crest?: CrestArchetype | string;
  jerseyPattern?: number;
  className?: string;
  imgClassName?: string;
  dropShadow?: boolean;
}

export const AthletePortrait: React.FC<AthletePortraitProps> = ({
  template,
  primaryColor,
  secondaryColor,
  crest,
  className = '',
  imgClassName = '',
  dropShadow = true,
}) => {
  const pose = POSE_CONFIGS[getAthletePoseId(template)];
  const mirror = template.position !== 'G' && template.hand === 'R';
  const hasClubTint = Boolean(primaryColor && secondaryColor);
  const resolvedCrest = crest ? resolveCrestArchetype(crest) : '';
  const cacheKey = hasClubTint
    ? `${pose.id}|${primaryColor!.toLowerCase()}|${secondaryColor!.toLowerCase()}|${resolvedCrest}|${mirror ? 'M' : 'N'}`
    : '';

  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (cacheKey) {
      const hit = renderedUrlCache.get(cacheKey);
      if (hit) return hit;
    }
    return pose.baseSrc;
  });

  useEffect(() => {
    if (!hasClubTint || !primaryColor || !secondaryColor) {
      setResolvedSrc(pose.baseSrc);
      return;
    }

    const hit = renderedUrlCache.get(cacheKey);
    if (hit) {
      setResolvedSrc(hit);
      return;
    }

    let cancelled = false;
    getRecoloredPortraitUrl(pose, primaryColor, secondaryColor, crest, mirror).then(
      (url) => {
        if (!cancelled) setResolvedSrc(url);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [cacheKey, crest, hasClubTint, mirror, pose, primaryColor, secondaryColor]);

  return (
    <div
      className={`relative flex items-end justify-center pointer-events-none select-none ${className}`}
    >
      <img
        src={resolvedSrc}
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
