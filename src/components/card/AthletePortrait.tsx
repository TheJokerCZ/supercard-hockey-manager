import React, { useEffect, useState } from 'react';
import { CrestArchetype, PlayerTemplate } from '../../types/game';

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

import portraitPlrHkd01 from '../../assets/portraits/plr-hkd-01.jpg';
import portraitPlrNfb01 from '../../assets/portraits/plr-nfb-01.jpg';
import portraitPlrFdt01 from '../../assets/portraits/plr-fdt-01.jpg';
import portraitPlrGbs01 from '../../assets/portraits/plr-gbs-01.jpg';

/**
 * Individuální portrétní obličeje hráčů (klíčované podle PlayerTemplate.id).
 * Vykreslují se živě pod helmu a plexisklo přes offscreen canvas pipeline.
 */
export const PLAYER_PORTRAITS: Record<string, string> = {
  'plr-hkd-01': portraitPlrHkd01,
  'plr-nfb-01': portraitPlrNfb01,
  'plr-fdt-01': portraitPlrFdt01,
  'plr-gbs-01': portraitPlrGbs01,
};

type PoseId =
  | 'skater_rush'
  | 'skater_sniper'
  | 'skater_playmaker'
  | 'skater_defense'
  | 'goalie_ready'
  | 'goalie_butterfly';

interface FaceSlotConfig {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotateDeg: number;
  /** Mírné zkosení pro 3/4 pohled doprava (1.0 = čelní pohled) */
  skewX?: number;
  /** Relativní výřez obličeje z 1:1 portrétu (bez uší a vlasů) */
  srcCrop: { x: number; y: number; w: number; h: number };
}

interface PoseConfig {
  id: PoseId;
  baseSrc: string;
  maskSrc: string;
  chestLogo: { cx: number; cy: number; size: number; rotateDeg: number };
  clothLumLo: number;
  clothLumHi: number;
  secLumLo: number;
  secLumHi: number;
  helmLumLo: number;
  helmLumHi: number;
  faceSlot?: FaceSlotConfig;
}

const DEFAULT_HEADSHOT_CROP = { x: 0.345, y: 0.23, w: 0.31, h: 0.37 };

const POSE_CONFIGS: Record<PoseId, PoseConfig> = {
  skater_sniper: {
    id: 'skater_sniper',
    baseSrc: skaterSniperImg,
    maskSrc: skaterSniperMask,
    chestLogo: { cx: 0.48, cy: 0.315, size: 0.19, rotateDeg: 8 },
    clothLumLo: 16,
    clothLumHi: 87,
    secLumLo: 114,
    secLumHi: 204,
    helmLumLo: 32,
    helmLumHi: 126,
    faceSlot: {
      cx: 283,
      cy: 78,
      rx: 27,
      ry: 33,
      rotateDeg: 10,
      srcCrop: DEFAULT_HEADSHOT_CROP,
    },
  },
  skater_rush: {
    id: 'skater_rush',
    baseSrc: skaterRushImg,
    maskSrc: skaterRushMask,
    chestLogo: { cx: 0.5, cy: 0.35, size: 0.2, rotateDeg: -10 },
    clothLumLo: 15,
    clothLumHi: 93,
    secLumLo: 128,
    secLumHi: 200,
    helmLumLo: 25,
    helmLumHi: 119,
    faceSlot: {
      cx: 279,
      cy: 88,
      rx: 27,
      ry: 34,
      rotateDeg: 6,
      srcCrop: DEFAULT_HEADSHOT_CROP,
    },
  },
  skater_playmaker: {
    id: 'skater_playmaker',
    baseSrc: skaterPlaymakerImg,
    maskSrc: skaterPlaymakerMask,
    chestLogo: { cx: 0.5, cy: 0.33, size: 0.19, rotateDeg: 2 },
    clothLumLo: 13,
    clothLumHi: 86,
    secLumLo: 140,
    secLumHi: 199,
    helmLumLo: 26,
    helmLumHi: 128,
    faceSlot: {
      cx: 249,
      cy: 81,
      rx: 26,
      ry: 32,
      rotateDeg: 4,
      srcCrop: DEFAULT_HEADSHOT_CROP,
    },
  },
  skater_defense: {
    id: 'skater_defense',
    baseSrc: skaterDefenseImg,
    maskSrc: skaterDefenseMask,
    chestLogo: { cx: 0.47, cy: 0.36, size: 0.21, rotateDeg: 0 },
    clothLumLo: 16,
    clothLumHi: 106,
    secLumLo: 141,
    secLumHi: 209,
    helmLumLo: 26,
    helmLumHi: 143,
    faceSlot: {
      cx: 194.5,
      cy: 79.5,
      rx: 26.5,
      ry: 31.5,
      rotateDeg: 0,
      srcCrop: DEFAULT_HEADSHOT_CROP,
    },
  },
  goalie_ready: {
    id: 'goalie_ready',
    baseSrc: goalieReadyImg,
    maskSrc: goalieReadyMask,
    chestLogo: { cx: 0.48, cy: 0.37, size: 0.22, rotateDeg: 0 },
    clothLumLo: 13,
    clothLumHi: 98,
    secLumLo: 121,
    secLumHi: 203,
    helmLumLo: 6,
    helmLumHi: 111,
  },
  goalie_butterfly: {
    id: 'goalie_butterfly',
    baseSrc: goalieButterflyImg,
    maskSrc: goalieButterflyMask,
    chestLogo: { cx: 0.47, cy: 0.41, size: 0.21, rotateDeg: 0 },
    clothLumLo: 17,
    clothLumHi: 87,
    secLumLo: 123,
    secLumHi: 202,
    helmLumLo: 13,
    helmLumHi: 136,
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
  primaryColor?: string,
  secondaryColor?: string,
  portraitSrc?: string
): Promise<string> {
  const hasTint = Boolean(primaryColor && secondaryColor);
  const key = `${pose.id}|${(primaryColor ?? 'orig').toLowerCase()}|${(secondaryColor ?? 'orig').toLowerCase()}|${portraitSrc ?? ''}`;

  const cached = renderedUrlCache.get(key);
  if (cached) return Promise.resolve(cached);

  const inFlight = inFlightRenderCache.get(key);
  if (inFlight) return inFlight;

  const portraitPromise =
    portraitSrc && pose.faceSlot
      ? loadImage(portraitSrc).catch(() => null)
      : Promise.resolve(null);

  const p = Promise.all([getDecodedPose(pose), portraitPromise]).then(
    ([decoded, portraitImg]) => {
      const { width, height, basePixels, maskPixels } = decoded;
      const out = new Uint8ClampedArray(basePixels.length);

      if (hasTint && primaryColor && secondaryColor) {
        const [pr, pg, pb] = parseHexRgb(primaryColor);
        const [sr, sg, sb] = parseHexRgb(secondaryColor);
        const lumLo = pose.clothLumLo;
        const lumSpan = Math.max(15, pose.clothLumHi - lumLo);
        const sLo = pose.secLumLo;
        const sSpan = Math.max(18, pose.secLumHi - sLo);
        const hLo = pose.helmLumLo;
        const hSpan = Math.max(18, pose.helmLumHi - hLo);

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
          const mh = maskPixels[i + 2];

          if (mp <= 6 && ms <= 6 && mh <= 6) {
            out[i] = r;
            out[i + 1] = g;
            out[i + 2] = b;
            out[i + 3] = a;
            continue;
          }

          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          let wp = mp > 6 ? mp / 255 : 0;
          let ws = ms > 6 ? ms / 255 : 0;
          let wh = mh > 6 ? mh / 255 : 0;
          const wt = wp + ws + wh;
          if (wt > 1) {
            wp /= wt;
            ws /= wt;
            wh /= wt;
          }
          const wBase = Math.max(0, 1 - (wp + ws + wh));

          let or = r * wBase;
          let og = g * wBase;
          let ob = b * wBase;

          // Primary jersey/socks/pad panels
          if (wp > 0) {
            const pNorm = Math.min(1.35, Math.max(0, (lum - lumLo) / lumSpan));
            const pShade = 0.4 + 0.72 * pNorm;
            const pHi = clamp01((pNorm - 0.78) / 0.57) * 44;
            or += clamp255(pr * pShade + pHi) * wp;
            og += clamp255(pg * pShade + pHi) * wp;
            ob += clamp255(pb * pShade + pHi) * wp;
          }

          // Secondary yoke/stripes/trim (handles both black #18181B and white #F8FAFC cleanly)
          if (ws > 0) {
            const sNorm = Math.min(1.25, Math.max(0, (lum - sLo) / sSpan));
            const sShade = 0.54 + 0.52 * sNorm;
            const sHi = clamp01((sNorm - 0.8) / 0.45) * 32;
            or += clamp255(sr * sShade + sHi) * ws;
            og += clamp255(sg * sShade + sHi) * ws;
            ob += clamp255(sb * sShade + sHi) * ws;
          }

          // Helmet / goalie mask shell (glossy polycarbonate specular highlight curve)
          if (wh > 0) {
            const hNorm = Math.min(1.4, Math.max(0, (lum - hLo) / hSpan));
            const hShade = 0.34 + 0.78 * hNorm;
            const hSpec = Math.pow(clamp01((hNorm - 0.58) / 0.65), 1.6) * 110;
            or += clamp255(pr * hShade + hSpec) * wh;
            og += clamp255(pg * hShade + hSpec) * wh;
            ob += clamp255(pb * hShade + hSpec) * wh;
          }

          out[i] = clamp255(or);
          out[i + 1] = clamp255(og);
          out[i + 2] = clamp255(ob);
          out[i + 3] = a;
        }
      } else {
        out.set(basePixels);
      }

      // Composite individual player face inside helmet opening (under brim/visor, above chinstrap)
      if (portraitImg && pose.faceSlot) {
        const slot = pose.faceSlot;
        const faceCanvas = document.createElement('canvas');
        faceCanvas.width = width;
        faceCanvas.height = height;
        const fctx = faceCanvas.getContext('2d', { willReadFrequently: true });
        if (fctx) {
          const sx = portraitImg.naturalWidth * slot.srcCrop.x;
          const sy = portraitImg.naturalHeight * slot.srcCrop.y;
          const sw = portraitImg.naturalWidth * slot.srcCrop.w;
          const sh = portraitImg.naturalHeight * slot.srcCrop.h;

          fctx.save();
          fctx.translate(slot.cx, slot.cy);
          if (slot.rotateDeg) {
            fctx.rotate((slot.rotateDeg * Math.PI) / 180);
          }
          if (slot.skewX) {
            fctx.transform(1, 0, slot.skewX, 1, 0, 0);
          }
          fctx.drawImage(
            portraitImg,
            sx,
            sy,
            sw,
            sh,
            -slot.rx,
            -slot.ry,
            slot.rx * 2,
            slot.ry * 2
          );
          fctx.restore();

          const facePixels = fctx.getImageData(0, 0, width, height).data;
          const rad = (slot.rotateDeg * Math.PI) / 180;
          const cosA = Math.cos(-rad);
          const sinA = Math.sin(-rad);

          const x0 = Math.max(0, Math.floor(slot.cx - slot.rx - 4));
          const x1 = Math.min(width - 1, Math.ceil(slot.cx + slot.rx + 4));
          const y0 = Math.max(0, Math.floor(slot.cy - slot.ry - 4));
          const y1 = Math.min(height - 1, Math.ceil(slot.cy + slot.ry + 4));

          // Compute average luminance of original skin vs portrait face for natural studio lighting match
          let origSumR = 0;
          let origSumG = 0;
          let origSumB = 0;
          let origCount = 0;
          let faceSumR = 0;
          let faceSumG = 0;
          let faceSumB = 0;
          let faceCount = 0;
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              if (basePixels[idx + 3] < 180) continue;
              if (
                maskPixels[idx] > 18 ||
                maskPixels[idx + 1] > 18 ||
                maskPixels[idx + 2] > 18
              ) {
                continue;
              }
              const dx = x - slot.cx;
              const dy = y - slot.cy;
              const lx = dx * cosA - dy * sinA;
              const ly = dx * sinA + dy * cosA;
              const d2 = (lx / slot.rx) ** 2 + (ly / slot.ry) ** 2;
              if (d2 >= 0.72) continue;
              const ol =
                0.299 * basePixels[idx] +
                0.587 * basePixels[idx + 1] +
                0.114 * basePixels[idx + 2];
              if (ol > 88) {
                origSumR += basePixels[idx];
                origSumG += basePixels[idx + 1];
                origSumB += basePixels[idx + 2];
                origCount++;
              }
              const fl =
                0.299 * facePixels[idx] +
                0.587 * facePixels[idx + 1] +
                0.114 * facePixels[idx + 2];
              if (facePixels[idx + 3] > 200 && fl > 70) {
                faceSumR += facePixels[idx];
                faceSumG += facePixels[idx + 1];
                faceSumB += facePixels[idx + 2];
                faceCount++;
              }
            }
          }
          const gainR =
            origCount > 30 && faceCount > 30
              ? Math.min(1.12, Math.max(0.78, (origSumR / origCount) / (faceSumR / faceCount)))
              : 0.94;
          const gainG =
            origCount > 30 && faceCount > 30
              ? Math.min(1.12, Math.max(0.78, (origSumG / origCount) / (faceSumG / faceCount)))
              : 0.92;
          const gainB =
            origCount > 30 && faceCount > 30
              ? Math.min(1.12, Math.max(0.78, (origSumB / origCount) / (faceSumB / faceCount)))
              : 0.9;
          // Blend gain gently toward neutral so player's natural skin tone stays recognizable
          const toneR = 0.55 + 0.45 * gainR;
          const toneG = 0.55 + 0.45 * gainG;
          const toneB = 0.55 + 0.45 * gainB;

          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              const origA = basePixels[idx + 3];
              if (origA < 128) continue;

              // Never paint over helmet shell, jersey collar, or stripes
              const mp = maskPixels[idx];
              const ms = maskPixels[idx + 1];
              const mh = maskPixels[idx + 2];
              if (mp > 18 || ms > 18 || mh > 18) continue;

              // Rotate pixel into face ellipse local coords
              const dx = x - slot.cx;
              const dy = y - slot.cy;
              const lx = dx * cosA - dy * sinA;
              const ly = dx * sinA + dy * cosA;
              const nx = lx / slot.rx;
              const ny = ly / slot.ry;
              const distSq = nx * nx + ny * ny;
              if (distSq >= 1) continue;

              const origR = basePixels[idx];
              const origG = basePixels[idx + 1];
              const origB = basePixels[idx + 2];
              const origLum = 0.299 * origR + 0.587 * origG + 0.114 * origB;

              // Preserve dark helmet brim, black chinstrap, and deep side shadows
              const darkPreserve = clamp01((origLum - 62) / 28);
              if (darkPreserve <= 0.01) continue;

              const fa = facePixels[idx + 3] / 255;
              if (fa < 0.05) continue;

              // Soft feathered elliptical mask
              const edgeW = clamp01((1 - distSq) * 2.5);
              const w = edgeW * darkPreserve * fa;
              if (w <= 0.01) continue;

              // Relight face subtly: helmet-brim shadow near top + clear visor sheen across upper band
              const normY = (ny + 1) * 0.5; // 0 = top (brim), 1 = bottom (chin)
              const brimShade = normY < 0.28 ? 0.7 + (normY / 0.28) * 0.3 : 1.0;
              // Soft polycarbonate visor reflection over eyes (normY ~ 0.14..0.46)
              const visorBand =
                normY > 0.12 && normY < 0.46
                  ? Math.max(0, 1 - Math.abs(normY - 0.29) / 0.17) *
                    (0.5 + 0.5 * clamp01(1 - Math.abs(nx - 0.15) * 1.1)) *
                    16
                  : 0;

              // Slight side shadow for depth inside helmet shell
              const sideShade = 1 - Math.pow(Math.abs(nx), 2.4) * 0.2;

              const fr = clamp255(facePixels[idx] * toneR * brimShade * sideShade + visorBand);
              const fg = clamp255(facePixels[idx + 1] * toneG * brimShade * sideShade + visorBand);
              const fb = clamp255(facePixels[idx + 2] * toneB * brimShade * sideShade + visorBand * 1.08);

              out[idx] = clamp255(out[idx] * (1 - w) + fr * w);
              out[idx + 1] = clamp255(out[idx + 1] * (1 - w) + fg * w);
              out[idx + 2] = clamp255(out[idx + 2] * (1 - w) + fb * w);
            }
          }
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return pose.baseSrc;

      ctx.putImageData(new ImageData(out, width, height), 0, 0);

      const dataUrl = canvas.toDataURL('image/webp', 0.92);
      renderedUrlCache.set(key, dataUrl);
      inFlightRenderCache.delete(key);
      return dataUrl;
    }
  ).catch(() => {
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
  className = '',
  imgClassName = '',
  dropShadow = true,
}) => {
  const pose = POSE_CONFIGS[getAthletePoseId(template)];
  const mirror = template.position !== 'G' && template.hand === 'R';
  const portraitSrc = PLAYER_PORTRAITS[template.id];
  const hasClubTint = Boolean(primaryColor && secondaryColor);
  const needsCanvas = hasClubTint || Boolean(portraitSrc && pose.faceSlot);
  const cacheKey = needsCanvas
    ? `${pose.id}|${(primaryColor ?? 'orig').toLowerCase()}|${(secondaryColor ?? 'orig').toLowerCase()}|${portraitSrc ?? ''}`
    : '';

  const [resolvedSrc, setResolvedSrc] = useState<string>(() => {
    if (cacheKey) {
      const hit = renderedUrlCache.get(cacheKey);
      if (hit) return hit;
    }
    return pose.baseSrc;
  });

  useEffect(() => {
    if (!needsCanvas) {
      setResolvedSrc(pose.baseSrc);
      return;
    }

    const hit = renderedUrlCache.get(cacheKey);
    if (hit) {
      setResolvedSrc(hit);
      return;
    }

    let cancelled = false;
    getRecoloredPortraitUrl(pose, primaryColor, secondaryColor, portraitSrc).then(
      (url) => {
        if (!cancelled) setResolvedSrc(url);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [cacheKey, needsCanvas, pose, primaryColor, secondaryColor, portraitSrc]);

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
