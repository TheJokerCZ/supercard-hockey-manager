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
  /** Levý okraj viditelného obličeje (blízká tvář u 3/4 pohledu doprava) */
  leftX: number;
  /** Svislá osa nosu / středu obličeje */
  centerX: number;
  /** Pravý okraj viditelného obličeje (vzdálená tvář u 3/4 pohledu doprava) */
  rightX: number;
  /** Horní okraj čela těsně pod kšiltem helmy */
  topY: number;
  /** Spodní okraj brady nad podbradníkem */
  bottomY: number;
  rotateDeg: number;
  /** Svislá pozice spodního okraje čirého plexiskla ve středu obličeje */
  visorBottomY: number;
  /** Zvednutí okraje plexiskla směrem k bočním okrajům (px) */
  visorCurveLift: number;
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
      leftX: 256,
      centerX: 290,
      rightX: 305,
      topY: 46,
      bottomY: 107,
      rotateDeg: 10,
      visorBottomY: 77,
      visorCurveLift: 6,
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
      leftX: 249,
      centerX: 286,
      rightX: 304,
      topY: 56,
      bottomY: 120,
      rotateDeg: 5,
      visorBottomY: 88,
      visorCurveLift: 7,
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
      leftX: 219,
      centerX: 253,
      rightX: 271,
      topY: 48,
      bottomY: 111,
      rotateDeg: 4,
      visorBottomY: 79,
      visorCurveLift: 6,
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
      leftX: 168,
      centerX: 193.5,
      rightX: 219,
      topY: 48,
      bottomY: 111,
      rotateDeg: 0,
      visorBottomY: 79,
      visorCurveLift: 6,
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

      // Composite individual player face inside helmet opening using asymmetric 3/4 cylindrical mapping + crisp visor overlay
      if (portraitImg && pose.faceSlot) {
        const slot = pose.faceSlot;
        const pw = 256;
        const ph = 256;
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = pw;
        srcCanvas.height = ph;
        const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });

        if (sctx) {
          const sx = portraitImg.naturalWidth * slot.srcCrop.x;
          const sy = portraitImg.naturalHeight * slot.srcCrop.y;
          const sw = portraitImg.naturalWidth * slot.srcCrop.w;
          const sh = portraitImg.naturalHeight * slot.srcCrop.h;
          sctx.imageSmoothingEnabled = true;
          sctx.imageSmoothingQuality = 'high';
          sctx.drawImage(portraitImg, sx, sy, sw, sh, 0, 0, pw, ph);
          const pData = sctx.getImageData(0, 0, pw, ph).data;

          const samplePortrait = (uSrc: number, vSrc: number): [number, number, number] => {
            const fx = Math.max(0, Math.min(pw - 1.001, uSrc * (pw - 1)));
            const fy = Math.max(0, Math.min(ph - 1.001, vSrc * (ph - 1)));
            const ix = Math.floor(fx);
            const iy = Math.floor(fy);
            const tx = fx - ix;
            const ty = fy - iy;
            const i00 = (iy * pw + ix) * 4;
            const i10 = i00 + 4;
            const i01 = i00 + pw * 4;
            const i11 = i01 + 4;
            const w00 = (1 - tx) * (1 - ty);
            const w10 = tx * (1 - ty);
            const w01 = (1 - tx) * ty;
            const w11 = tx * ty;
            return [
              pData[i00] * w00 + pData[i10] * w10 + pData[i01] * w01 + pData[i11] * w11,
              pData[i00 + 1] * w00 + pData[i10 + 1] * w10 + pData[i01 + 1] * w01 + pData[i11 + 1] * w11,
              pData[i00 + 2] * w00 + pData[i10 + 2] * w10 + pData[i01 + 2] * w01 + pData[i11 + 2] * w11,
            ];
          };

          const nearW = Math.max(8, slot.centerX - slot.leftX);
          const farW = Math.max(8, slot.rightX - slot.centerX);
          const centerY = (slot.topY + slot.bottomY) * 0.5;
          const ry = Math.max(10, (slot.bottomY - slot.topY) * 0.5);
          const rad = (slot.rotateDeg * Math.PI) / 180;
          const cosA = Math.cos(-rad);
          const sinA = Math.sin(-rad);

          const x0 = Math.max(0, Math.floor(slot.leftX - 8));
          const x1 = Math.min(width - 1, Math.ceil(slot.rightX + 8));
          const y0 = Math.max(0, Math.floor(slot.topY - 4));
          const y1 = Math.min(height - 1, Math.ceil(slot.bottomY + 6));

          // Compute clean bright cheek skin tone from original pose & portrait for gentle lighting match
          let origSumR = 0;
          let origSumG = 0;
          let origSumB = 0;
          let origCount = 0;
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              if (basePixels[idx + 3] < 200) continue;
              if (maskPixels[idx] > 14 || maskPixels[idx + 1] > 14 || maskPixels[idx + 2] > 14) continue;
              const dx = x - slot.centerX;
              const dy = y - centerY;
              const lx = dx * cosA - dy * sinA;
              const ly = dx * sinA + dy * cosA;
              const u = lx < 0 ? lx / nearW : lx / farW;
              const v = ly / ry;
              if (Math.abs(u) > 0.72 || v < 0.05 || v > 0.65) continue;
              const br = basePixels[idx];
              const bg = basePixels[idx + 1];
              const bb = basePixels[idx + 2];
              const ol = 0.299 * br + 0.587 * bg + 0.114 * bb;
              const chroma = Math.max(br, bg, bb) - Math.min(br, bg, bb);
              if (ol > 95 && chroma > 18) {
                origSumR += br;
                origSumG += bg;
                origSumB += bb;
                origCount++;
              }
            }
          }

          let pSumR = 0;
          let pSumG = 0;
          let pSumB = 0;
          let pCount = 0;
          for (let py = Math.floor(ph * 0.42); py < Math.floor(ph * 0.72); py += 4) {
            for (let px = Math.floor(pw * 0.18); px < Math.floor(pw * 0.82); px += 4) {
              const pi = (py * pw + px) * 4;
              const pr0 = pData[pi];
              const pg0 = pData[pi + 1];
              const pb0 = pData[pi + 2];
              const pl = 0.299 * pr0 + 0.587 * pg0 + 0.114 * pb0;
              const pch = Math.max(pr0, pg0, pb0) - Math.min(pr0, pg0, pb0);
              if (pl > 95 && pch > 18) {
                pSumR += pr0;
                pSumG += pg0;
                pSumB += pb0;
                pCount++;
              }
            }
          }

          const gainR =
            origCount > 20 && pCount > 20
              ? Math.min(1.1, Math.max(0.76, origSumR / origCount / (pSumR / pCount)))
              : 0.94;
          const gainG =
            origCount > 20 && pCount > 20
              ? Math.min(1.1, Math.max(0.76, origSumG / origCount / (pSumG / pCount)))
              : 0.92;
          const gainB =
            origCount > 20 && pCount > 20
              ? Math.min(1.1, Math.max(0.76, origSumB / origCount / (pSumB / pCount)))
              : 0.9;
          const toneR = 0.55 + 0.45 * gainR;
          const toneG = 0.55 + 0.45 * gainG;
          const toneB = 0.55 + 0.45 * gainB;

          const isAsymmetric = Math.abs(nearW - farW) > 4;

          // Pass 1: Asymmetric 3/4 cylindrical face replacement (zero inner-face ghost bleed)
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              const origA = basePixels[idx + 3];
              if (origA < 128) continue;

              // Never paint over helmet shell, jersey collar, or stripes
              if (maskPixels[idx] > 14 || maskPixels[idx + 1] > 14 || maskPixels[idx + 2] > 14) {
                continue;
              }

              const dx = x - slot.centerX;
              const dy = y - centerY;
              const lx = dx * cosA - dy * sinA;
              const ly = dx * sinA + dy * cosA;

              const u = lx < 0 ? lx / nearW : lx / farW;
              const v = ly / ry;

              // Anatomical jaw taper on lower face
              const jawWidth = v > 0.3 ? 1 - 0.2 * Math.pow((v - 0.3) / 0.7, 2) : 1;
              const uJaw = u / Math.max(0.48, jawWidth);
              const r = Math.sqrt(uJaw * uJaw + v * v);
              if (r >= 1.0) continue;

              const origR = basePixels[idx];
              const origG = basePixels[idx + 1];
              const origB = basePixels[idx + 2];
              const origLum = 0.299 * origR + 0.587 * origG + 0.114 * origB;
              const chroma = Math.max(origR, origG, origB) - Math.min(origR, origG, origB);

              // Preserve clear plastic visor side-shields / ear brackets only on far outer temple edges
              if (Math.abs(u) > 0.85 && v < 0.22 && chroma < 30 && origLum > 115) {
                continue;
              }

              // Outer edge feather
              const edgeW = clamp01((1 - r) / 0.2);

              // ZERO inner-face bleed-through: only preserve dark helmet brim & chinstrap on outer perimeter
              let perimeterKeep = 1.0;
              if (r >= 0.82 || v >= 0.78 || v <= -0.82) {
                const darkMask = clamp01((origLum - 48) / 38);
                const radialT = clamp01((r - 0.82) / 0.12);
                const chinT = clamp01((v - 0.78) / 0.1);
                const brimT = clamp01((-0.82 - v) / 0.1);
                const borderT = Math.max(radialT, chinT, brimT);
                perimeterKeep = 1 - borderT * (1 - darkMask);
              }

              const w = edgeW * perimeterKeep;
              if (w <= 0.01) continue;

              // Cylindrical portrait sampling (natural foreshortening for face curvature)
              const uSrc = 0.5 + 0.5 * Math.sign(u) * Math.pow(Math.min(1, Math.abs(u)), 0.92);
              const vSrc = 0.5 + 0.5 * Math.max(-1, Math.min(1, v));
              const [sr, sg, sb] = samplePortrait(uSrc, vSrc);

              // Helmet-brim cast shadow on forehead
              const brimShade = v < -0.5 ? 0.6 + ((v + 1.0) / 0.5) * 0.4 : 1.0;
              // Cylindrical 3D side shading (darker far cheek on 3/4 poses)
              const farShade =
                isAsymmetric && u > 0.45 ? 1 - clamp01((u - 0.45) / 0.55) * 0.18 : 1.0;
              const sideShade = 1 - Math.pow(Math.min(1, Math.abs(u)), 2.8) * 0.1;
              // Soft under-chin shadow
              const chinShade = v > 0.78 ? 1 - clamp01((v - 0.78) / 0.22) * 0.15 : 1.0;
              const totalShade = brimShade * farShade * sideShade * chinShade;

              const fr = clamp255(sr * toneR * totalShade);
              const fg = clamp255(sg * toneG * totalShade);
              const fb = clamp255(sb * toneB * totalShade);

              out[idx] = clamp255(out[idx] * (1 - w) + fr * w);
              out[idx + 1] = clamp255(out[idx + 1] * (1 - w) + fg * w);
              out[idx + 2] = clamp255(out[idx + 2] * (1 - w) + fb * w);
            }
          }

          // Pass 2: Crisp translucent polycarbonate hockey visor overlay (sheen + curved lower rim)
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const idx = (y * width + x) * 4;
              if (basePixels[idx + 3] < 128) continue;
              // Do not tint the solid helmet shell above the brim
              if (maskPixels[idx + 2] > 28) continue;

              const dx = x - slot.centerX;
              const dy = y - centerY;
              const lx = dx * cosA - dy * sinA;
              const u = lx < 0 ? lx / nearW : lx / farW;
              if (Math.abs(u) > 1.08) continue;

              const rimY = slot.visorBottomY - slot.visorCurveLift * (u * u);
              const distBelowRim = y - rimY;
              const distRim = Math.abs(distBelowRim);

              // Fade visor edge smoothly at the extreme temple brackets
              const spanFade = clamp01((1.08 - Math.abs(u)) / 0.22);

              if (y <= rimY) {
                const origR = basePixels[idx];
                const origG = basePixels[idx + 1];
                const origB = basePixels[idx + 2];
                const origLum = 0.299 * origR + 0.587 * origG + 0.114 * origB;
                const chroma = Math.max(origR, origG, origB) - Math.min(origR, origG, origB);

                // Preserve real bright polycarbonate reflections from original pose
                const origSpec =
                  clamp01((origLum - 160) / 85) * clamp01((36 - chroma) / 26) * 0.55;

                // Crisp diagonal glass glare streak across upper-side visor shield
                const vVisor = (y - slot.topY) / Math.max(10, slot.visorBottomY - slot.topY);
                if (vVisor < -0.05) continue;
                const diag = u * 0.8 + vVisor * 0.55;
                const streak1 = Math.max(0, 1 - Math.abs(diag - 0.12) / 0.26) * 0.22;
                const streak2 = Math.max(0, 1 - Math.abs(diag + 0.52) / 0.18) * 0.16;
                const sideGloss = clamp01((Math.abs(u) - 0.55) / 0.45) * 0.12;
                const glareA = Math.min(0.45, (streak1 + streak2 + sideGloss + origSpec) * spanFade);

                // Very subtle cool polycarbonate tint + contrast soften
                let r = out[idx] * 0.96 + 4;
                let g = out[idx + 1] * 0.96 + 6;
                let b = out[idx + 2] * 0.97 + 10;

                r = r * (1 - glareA) + 235 * glareA;
                g = g * (1 - glareA) + 244 * glareA;
                b = b * (1 - glareA) + 255 * glareA;

                out[idx] = clamp255(r);
                out[idx + 1] = clamp255(g);
                out[idx + 2] = clamp255(b);
              }

              // Crisp translucent ice-white lower visor rim edge
              if (distRim <= 1.4) {
                const rimA = 0.44 * (1 - distRim / 1.4) * spanFade;
                out[idx] = clamp255(out[idx] * (1 - rimA) + 235 * rimA);
                out[idx + 1] = clamp255(out[idx + 1] * (1 - rimA) + 245 * rimA);
                out[idx + 2] = clamp255(out[idx + 2] * (1 - rimA) + 255 * rimA);
              } else if (distBelowRim > 1.1 && distBelowRim < 2.6) {
                // Subtle dark refraction line right beneath the visor edge
                const refA = 0.13 * (1 - Math.abs(distBelowRim - 1.85) / 0.75) * spanFade;
                out[idx] = clamp255(out[idx] * (1 - refA));
                out[idx + 1] = clamp255(out[idx + 1] * (1 - refA));
                out[idx + 2] = clamp255(out[idx + 2] * (1 - refA));
              }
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
