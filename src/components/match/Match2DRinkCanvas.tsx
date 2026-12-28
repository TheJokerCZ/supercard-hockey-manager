import React, { useEffect, useRef, useState } from 'react';
import { MatchLineUnit, MatchRosterSlot, MatchTeamSetup } from '../../engine/matchEngine';
import {
  AnimationPlayKind,
  KEY_MOMENT_SCENARIOS,
  MomentRoleContext,
  MomentVisualOutcome,
  TacticalPlayChoiceId,
} from '../../engine/matchMoments';
import { audio } from '../../audio/audioEngine';

export interface Match2DRinkCanvasProps {
  mode: 'PREVIEW' | 'PLAYBACK';
  playKind: AnimationPlayKind;
  userTeam: MatchTeamSetup;
  aiTeam: MatchTeamSetup;
  userLine: MatchLineUnit;
  aiLine: MatchLineUnit;
  activeUserSlot: MatchRosterSlot;
  secondaryUserSlot?: MatchRosterSlot;
  activeOpponentSlot: MatchRosterSlot;
  hasExplicitUserSelection?: boolean;
  playChoiceId?: TacticalPlayChoiceId;
  visualOutcome?: MomentVisualOutcome;
  postSide?: 'LEFT' | 'RIGHT';
  compact?: boolean;
  isPowerPlay?: boolean;
  strengthLabel?: string;
  defGoaliePulled?: boolean;
  hitPost?: boolean;
  faceoffSide?: 'LEFT' | 'RIGHT';
  playSide?: 'LEFT' | 'RIGHT';
  attSkaterCount?: number;
  defSkaterCount?: number;
  userOnIce?: MatchRosterSlot[];
  aiOnIce?: MatchRosterSlot[];
  /** In PLAYBACK mode: did the user win the duel? */
  userWonDuel?: boolean;
  /** In PLAYBACK mode: who scored a goal on this play (if any)? */
  goalScoredBy?: 'HOME' | 'AWAY' | null;
  userGoalHornId?: string;
  /** Mute audio effects (used when running 2D + 3D side-by-side). */
  muted?: boolean;
  /** Optional override for container height Tailwind classes. */
  heightClassName?: string;
  onOutcomeTriggered?: () => void;
  onPlaybackComplete?: () => void;
}

export interface JerseyPalette {
  body: string;
  trim: string;
  helmet: string;
  text: string;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16) || 0;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

function colorDistance(h1: string, h2: string): number {
  const a = hexToRgb(h1);
  const b = hexToRgb(h2);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

/**
 * Zajistí perfektní kontrast dresů na ledě: domácí hrají v klubové primární barvě,
 * hosté v kontrastní sadě (světlý venkovní dres s klubovými rameny, pokud by barvy splývaly).
 */
export function resolveMatchJerseys(
  homePrimary: string,
  homeSecondary: string,
  awayPrimary: string,
  awaySecondary: string
): { homeKit: JerseyPalette; awayKit: JerseyPalette } {
  const hLum = luminance(homePrimary);
  const homeKit: JerseyPalette = {
    body: homePrimary,
    trim: colorDistance(homePrimary, homeSecondary) > 45 ? homeSecondary : '#FFFFFF',
    helmet: homePrimary,
    text: hLum > 0.64 ? '#0F172A' : '#FFFFFF',
  };

  const dist = colorDistance(homePrimary, awayPrimary);
  if (dist < 115) {
    const roadBody = hLum > 0.65 ? '#0F172A' : '#F8FAFC';
    const roadText = hLum > 0.65 ? '#F8FAFC' : '#0F172A';
    return {
      homeKit,
      awayKit: {
        body: roadBody,
        trim: awayPrimary,
        helmet: awayPrimary,
        text: roadText,
      },
    };
  }

  const aLum = luminance(awayPrimary);
  return {
    homeKit,
    awayKit: {
      body: awayPrimary,
      trim: colorDistance(awayPrimary, awaySecondary) > 45 ? awaySecondary : '#FFFFFF',
      helmet: awayPrimary,
      text: aLum > 0.64 ? '#0F172A' : '#FFFFFF',
    },
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);

/**
 * Deterministic formation order — NEVER reordered by activeUserSlot / secondaryUserSlot!
 * Slot indices (even strength 5v5):
 *   0 = C (center), 1 = LW (left wing), 2 = RW (right wing), 3 = LD (left D), 4 = RD (right D), 5 = EXTRA (6v5)
 * That way clicking cards in PREVIEW NEVER teleports any player on the ice!
 */
export function buildFormationSkaters(
  line: MatchLineUnit,
  onIceOverride: MatchRosterSlot[] | undefined,
  desiredCount: number
): MatchRosterSlot[] {
  const source =
    onIceOverride && onIceOverride.length > 0
      ? onIceOverride
      : [line.c, line.lw, line.rw, line.ld, line.rd];

  const unique: MatchRosterSlot[] = [];
  const seen = new Set<string>();
  for (const s of source) {
    if (!s || s.template.position === 'G' || seen.has(s.template.id)) continue;
    seen.add(s.template.id);
    unique.push(s);
  }

  const pickNext = (predicate: (s: MatchRosterSlot) => boolean): MatchRosterSlot | null => {
    const idx = unique.findIndex(predicate);
    if (idx < 0) return null;
    return unique.splice(idx, 1)[0];
  };

  const ordered: MatchRosterSlot[] = [];
  const pushSlot = (s: MatchRosterSlot | null) => {
    if (s) ordered.push(s);
  };

  // Fixed hockey formation order: C, LW, RW, LD, RD, then extras
  pushSlot(pickNext((s) => s.assignedSlot === 'C'));
  pushSlot(pickNext((s) => s.assignedSlot === 'LW'));
  pushSlot(pickNext((s) => s.assignedSlot === 'RW'));
  pushSlot(pickNext((s) => s.assignedSlot === 'LD'));
  pushSlot(pickNext((s) => s.assignedSlot === 'RD'));

  // Any remaining PP/PK/OT/6v5 players stay deterministically ordered by slot/id
  unique.sort((a, b) => {
    const posRank = (s: MatchRosterSlot) => (s.template.position === 'F' ? 0 : 1);
    return posRank(a) - posRank(b) || a.template.number - b.template.number;
  });
  for (const rem of unique) {
    ordered.push(rem);
  }

  return ordered.slice(0, Math.max(1, desiredCount));
}

export function findSkaterIndex(
  list: MatchRosterSlot[],
  slot: MatchRosterSlot | undefined,
  fallback = 0
): number {
  if (!slot) return fallback;
  const idx = list.findIndex((s) => s.template.id === slot.template.id);
  return idx >= 0 ? idx : fallback;
}

export const Match2DRinkCanvas: React.FC<Match2DRinkCanvasProps> = ({
  mode,
  playKind,
  userTeam,
  aiTeam,
  userLine,
  aiLine,
  activeUserSlot,
  secondaryUserSlot,
  activeOpponentSlot,
  hasExplicitUserSelection = true,
  playChoiceId,
  visualOutcome,
  postSide,
  compact = false,
  isPowerPlay = false,
  strengthLabel,
  defGoaliePulled = false,
  hitPost = false,
  faceoffSide = 'RIGHT',
  playSide,
  attSkaterCount,
  defSkaterCount,
  userOnIce,
  aiOnIce,
  userWonDuel = true,
  goalScoredBy = null,
  userGoalHornId = 'auto',
  muted = false,
  heightClassName,
  onOutcomeTriggered,
  onPlaybackComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [resultOverlay, setResultOverlay] = useState<{
    text: string;
    tone: 'GOAL_USER' | 'GOAL_AI' | 'DEF_WIN' | 'SAVE' | 'POST';
  } | null>(null);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const outcomeTriggerRef = useRef(onOutcomeTriggered);
  outcomeTriggerRef.current = onOutcomeTriggered;
  const completeCallbackRef = useRef(onPlaybackComplete);
  completeCallbackRef.current = onPlaybackComplete;

  // Keep live selected player refs for PREVIEW so clicking cards updates halo & arrows without resetting animation
  const previewSelectionRef = useRef({
    activeUserSlot,
    secondaryUserSlot,
    hasExplicitUserSelection,
    playChoiceId,
  });
  previewSelectionRef.current = {
    activeUserSlot,
    secondaryUserSlot,
    hasExplicitUserSelection,
    playChoiceId,
  };

  useEffect(() => {
    setResultOverlay(null);
  }, [mode, playKind, visualOutcome, goalScoredBy, hitPost]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { homeKit, awayKit } = resolveMatchJerseys(
      userTeam.primaryColor,
      userTeam.secondaryColor,
      aiTeam.primaryColor,
      aiTeam.secondaryColor
    );

    const context: MomentRoleContext =
      playKind === 'SHOOTOUT_ATTEMPT'
        ? activeUserSlot.template.position === 'G'
          ? 'USER_GOALIE'
          : 'USER_ATTACK'
        : KEY_MOMENT_SCENARIOS[playKind].context;

    const userAttacksTop = context === 'USER_ATTACK';
    const attKit = userAttacksTop ? homeKit : awayKit;
    const defKit = userAttacksTop ? awayKit : homeKit;
    const topNetGoalie = userAttacksTop ? aiTeam.goalie : userTeam.goalie;

    // Resolve single unified visual outcome so animation, sound, and banner NEVER disagree
    const resolvedOutcome: MomentVisualOutcome =
      visualOutcome ??
      (goalScoredBy === 'HOME'
        ? 'GOAL_HOME'
        : goalScoredBy === 'AWAY'
        ? 'GOAL_AWAY'
        : hitPost && (userAttacksTop || playKind === 'SHOOTOUT_ATTEMPT')
        ? 'POST_HIT'
        : !userAttacksTop && userWonDuel
        ? playKind === 'SHOT_BLOCK'
          ? 'SKATER_BLOCK'
          : playKind === 'BOARD_HIT'
          ? 'BOARD_HIT'
          : playKind === 'POKE_DEFENSE'
          ? 'POKE_CHECK'
          : 'GOALIE_SAVE'
        : 'GOALIE_SAVE');

    const isPostOutcome = resolvedOutcome === 'POST_HIT';
    const attackerScores =
      mode === 'PLAYBACK' &&
      ((userAttacksTop && resolvedOutcome === 'GOAL_HOME') ||
        (!userAttacksTop && resolvedOutcome === 'GOAL_AWAY'));
    const postDir = (postSide ?? 'RIGHT') === 'LEFT' ? -1 : 1;

    const isOneOnZero = playKind === 'SHOOTOUT_ATTEMPT' || playKind === 'PENALTY_SHOT_LIVE';
    const rawDefCount = isOneOnZero
      ? 0
      : defSkaterCount ??
        (isPowerPlay || playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS'
          ? 4
          : 5);
    const rawAttCount = isOneOnZero
      ? 1
      : attSkaterCount ?? (playKind === 'COMBO_6V5_SIEGE' ? 6 : 5);

    const attOrdered = buildFormationSkaters(
      userAttacksTop ? userLine : aiLine,
      userAttacksTop ? userOnIce : aiOnIce,
      rawAttCount
    );
    const defOrdered = buildFormationSkaters(
      userAttacksTop ? aiLine : userLine,
      userAttacksTop ? aiOnIce : userOnIce,
      rawDefCount
    );

    if (rawAttCount >= 6 && attOrdered.length < 6) {
      const extraCand = (userAttacksTop ? userTeam : aiTeam).lines[1]?.lw;
      if (extraCand && !attOrdered.some((s) => s.template.id === extraCand.template.id)) {
        attOrdered.push(extraCand);
      }
    }

    const attCountOnIce = Math.max(1, Math.min(attOrdered.length, rawAttCount));
    const defCountOnIce = isOneOnZero ? 0 : Math.max(3, Math.min(defOrdered.length, rawDefCount));

    const startTime = performance.now();
    const TOTAL_DURATION_MS = 4800;
    let slapPlayed = false;
    let impactSoundPlayed = false;
    let outcomeTriggered = false;
    let completionScheduled = false;
    let completionTimer: number | null = null;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, rect.width);
      const h = Math.max(168, rect.height);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const drawRink = (w: number, h: number, lampAlpha: number) => {
      ctx.fillStyle = '#070c17';
      ctx.fillRect(0, 0, w, h);

      const pad = 7;
      const rw = w - pad * 2;
      const rh = h - pad * 2;
      const cx = pad + rw * 0.5;
      const goalY = pad + (compact ? 26 : 34);
      const blueY = pad + rh - (compact ? 22 : 30);
      const foY = pad + rh * 0.44;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, pad, rw, rh, [34, 34, 10, 10]);
      ctx.clip();

      const iceGrad = ctx.createLinearGradient(0, pad, 0, pad + rh);
      iceGrad.addColorStop(0, '#e5f0fb');
      iceGrad.addColorStop(0.45, '#f8fbff');
      iceGrad.addColorStop(1, '#ddeaf8');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(pad, pad, rw, rh);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, foY + 18, rw * 0.34, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // Trapezoid behind goal line
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.4)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(cx - 28, goalY);
      ctx.lineTo(cx - 38, pad);
      ctx.moveTo(cx + 28, goalY);
      ctx.lineTo(cx + 38, pad);
      ctx.stroke();

      // Red Goal Line
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.fillRect(pad, goalY, rw, 2);

      // Blue Line
      ctx.fillStyle = 'rgba(37, 99, 235, 0.76)';
      ctx.fillRect(pad, blueY, rw, 4);

      // Neutral zone dots
      [pad + rw * 0.24, pad + rw * 0.76].forEach((dx) => {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.65)';
        ctx.beginPath();
        ctx.arc(dx, blueY + 11, 2.3, 0, Math.PI * 2);
        ctx.fill();
      });

      // Offensive Faceoff Circles
      const foR = Math.min(rw * 0.165, rh * 0.185, 40);
      [pad + rw * 0.23, pad + rw * 0.77].forEach((fx) => {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(fx, foY, foR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(fx - foR - 4, foY - 4);
        ctx.lineTo(fx - foR, foY - 4);
        ctx.moveTo(fx - foR - 4, foY + 4);
        ctx.lineTo(fx - foR, foY + 4);
        ctx.moveTo(fx + foR, foY - 4);
        ctx.lineTo(fx + foR + 4, foY - 4);
        ctx.moveTo(fx + foR, foY + 4);
        ctx.lineTo(fx + foR + 4, foY + 4);
        ctx.stroke();

        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(fx, foY, 2.8, 0, Math.PI * 2);
        ctx.fill();
      });

      // Watermark
      ctx.fillStyle = 'rgba(15, 23, 42, 0.045)';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRIME ICE LEAGUE', cx, blueY - 7);

      // Goal Crease
      ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, goalY, 20, 0, Math.PI, false);
      ctx.fill();
      ctx.stroke();

      // Goal Netting & Red Frame (posts sit cleanly at cx - 19 and cx + 19!)
      const netW = 38;
      const netH = 12;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillRect(cx - netW / 2, goalY - netH, netW, netH);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.48)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      for (let nx = cx - netW / 2 + 4; nx < cx + netW / 2; nx += 4) {
        ctx.moveTo(nx, goalY - netH);
        ctx.lineTo(nx, goalY);
      }
      for (let ny = goalY - netH + 4; ny < goalY; ny += 4) {
        ctx.moveTo(cx - netW / 2, ny);
        ctx.lineTo(cx + netW / 2, ny);
      }
      ctx.stroke();

      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.4;
      ctx.strokeRect(cx - netW / 2, goalY - netH, netW, netH);

      // Goal Lamp ONLY on actual goals
      if (lampAlpha > 0) {
        const glow = ctx.createRadialGradient(cx, goalY - 6, 3, cx, goalY - 6, 95);
        glow.addColorStop(0, `rgba(239, 68, 68, ${lampAlpha})`);
        glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, goalY - 6, 95, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(pad, pad, rw, rh, [34, 34, 10, 10]);
      ctx.stroke();

      return { pad, rw, rh, cx, goalY, blueY, foY };
    };

    const drawSkater = (
      x: number,
      y: number,
      slot: MatchRosterSlot,
      kit: JerseyPalette,
      stickAngle: number,
      opts?: { isStar?: boolean; kneeling?: boolean; labelPrefix?: string }
    ) => {
      const isStar = Boolean(opts?.isStar);
      const kneeling = Boolean(opts?.kneeling);

      if (isStar) {
        ctx.save();
        const halo = ctx.createRadialGradient(x, y, 4, x, y, 22);
        halo.addColorStop(0, 'rgba(245, 158, 11, 0.44)');
        halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Stick + Blade
      const bx = x + Math.cos(stickAngle) * 16;
      const by = y + Math.sin(stickAngle) * 16;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(stickAngle + 1.1) * 4, y + Math.sin(stickAngle + 1.1) * 4);
      ctx.lineTo(bx, by);
      ctx.stroke();

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(
        bx + Math.cos(stickAngle + 1.35) * 4.5,
        by + Math.sin(stickAngle + 1.35) * 4.5
      );
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y + 8, kneeling ? 12.5 : 9, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = kit.body;
      ctx.beginPath();
      if (kneeling) {
        ctx.roundRect(x - 12.5, y - 6, 25, 12, 6);
      } else {
        ctx.arc(x, y, 9.6, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = kit.text;
      ctx.font = '800 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot.template.number), x, y + 0.5);

      if (isStar) {
        const label = `${opts?.labelPrefix ?? ''}${slot.template.lastName}`;
        ctx.font = '700 8.5px sans-serif';
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.beginPath();
        ctx.roundRect(x - tw / 2, y + 11.5, tw, 11.5, 3.5);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.fillText(label, x, y + 17.5);
      }
    };

    const drawGoalie = (
      x: number,
      y: number,
      slot: MatchRosterSlot,
      kit: JerseyPalette,
      opts?: { butterfly?: boolean; pokeProgress?: number; isStar?: boolean }
    ) => {
      const butterfly = Boolean(opts?.butterfly);
      const poke = opts?.pokeProgress ?? 0;
      const isStar = Boolean(opts?.isStar);

      if (isStar) {
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, 17, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const padSpan = butterfly ? 15.5 : 10;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = kit.trim === '#FFFFFF' ? kit.body : kit.trim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(x - padSpan, y - 3, padSpan * 2, 6, 2.5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 3);
      ctx.lineTo(x + (poke > 0 ? 0 : 7), y + 8 + poke * 15);
      ctx.stroke();

      ctx.fillStyle = kit.body;
      ctx.beginPath();
      ctx.arc(x, y, 9.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15,23,42,0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = kit.text;
      ctx.font = '800 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot.template.number), x, y + 0.5);
    };

    const drawImpactRing = (x: number, y: number, color: string, r: number) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, r), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const drawTacticalArrow = (x1: number, y1: number, x2: number, y2: number, color: string) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - Math.cos(ang - 0.45) * 7, y2 - Math.sin(ang - 0.45) * 7);
      ctx.lineTo(x2 - Math.cos(ang + 0.45) * 7, y2 - Math.sin(ang + 0.45) * 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const frame = (now: number) => {
      const { w, h } = resize();
      const elapsed = now - startTime;
      const t = mode === 'PREVIEW' ? 0 : Math.min(1, elapsed / TOTAL_DURATION_MS);

      const sel = previewSelectionRef.current;
      const curPrimary = mode === 'PREVIEW' ? sel.activeUserSlot : activeUserSlot;
      const curSecondary = mode === 'PREVIEW' ? sel.secondaryUserSlot : secondaryUserSlot;
      const showStarHighlight = mode === 'PLAYBACK' || sel.hasExplicitUserSelection;

      const userPrimaryIdx = userAttacksTop
        ? findSkaterIndex(attOrdered, curPrimary, 0)
        : findSkaterIndex(defOrdered, curPrimary, 0);
      const userSecondaryIdx =
        curSecondary && curSecondary.template.position !== 'G'
          ? userAttacksTop
            ? findSkaterIndex(attOrdered, curSecondary, -1)
            : findSkaterIndex(defOrdered, curSecondary, -1)
          : -1;
      const oppPrimaryIdx = userAttacksTop
        ? findSkaterIndex(defOrdered, activeOpponentSlot, 0)
        : findSkaterIndex(attOrdered, activeOpponentSlot, 0);

      const lampAlpha =
        attackerScores && t > 0.72 ? Math.abs(Math.sin((t - 0.72) * 30)) * 0.7 : 0;

      const { pad, rw, rh, cx, goalY, foY } = drawRink(w, h, lampAlpha);
      const X = (nx: number) => pad + nx * rw;
      const Y = (ny: number) => pad + ny * rh;
      const side = playSide ?? faceoffSide;
      const isLeft = side === 'LEFT';
      const SX = (nx: number) => X(isLeft ? 1 - nx : nx);
      const SD = (dx: number) => (isLeft ? -dx : dx);

      const sw = (seed: number, amp = 1.6) => Math.sin(now * 0.004 + seed * 1.7) * amp;
      const cw = (seed: number, amp = 1.4) => Math.cos(now * 0.0036 + seed * 2.1) * amp;

      // Fixed Formation Home Positions (NEVER rearranged when user clicks different cards!)
      // Slot indices: 0 = C, 1 = LW, 2 = RW, 3 = LD, 4 = RD, 5 = Extra(6v5)
      const attHome: Array<{ x: number; y: number; stick: number }> = [
        { x: X(0.50), y: Y(0.37), stick: -1.4 }, // C - high slot / crease
        { x: X(0.22), y: Y(0.50), stick: 0.2 }, // LW - left circle
        { x: X(0.78), y: Y(0.50), stick: 2.7 }, // RW - right circle
        { x: X(0.34), y: Y(0.79), stick: -1.4 }, // LD - left point
        { x: X(0.66), y: Y(0.79), stick: -1.7 }, // RD - right point
        { x: X(0.50), y: Y(0.64), stick: -1.5 }, // 6th extra attacker
      ];

      const defHome: Array<{ x: number; y: number; stick: number }> = [
        { x: X(0.50), y: Y(0.49), stick: 1.6 }, // C - slot coverage
        { x: X(0.28), y: Y(0.55), stick: 2.1 }, // LW - left wing/point
        { x: X(0.72), y: Y(0.55), stick: 1.0 }, // RW - right wing/point
        { x: X(0.41), y: Y(0.30), stick: 1.3 }, // LD - left crease
        { x: X(0.59), y: Y(0.30), stick: 1.9 }, // RD - right crease
      ];

      // Special 4-man PK box home positions when defending 4v5
      if (defCountOnIce === 4) {
        defHome[0] = { x: X(0.41), y: Y(0.52), stick: 2.1 };
        defHome[1] = { x: X(0.59), y: Y(0.52), stick: 1.0 };
        defHome[2] = { x: X(0.41), y: Y(0.32), stick: 1.4 };
        defHome[3] = { x: X(0.59), y: Y(0.32), stick: 1.8 };
      }

      const attPos: Array<{ x: number; y: number; stick: number; kneel?: boolean }> = attHome.map(
        (p, i) => ({ x: p.x + sw(i), y: p.y + cw(i), stick: p.stick })
      );
      const defPos: Array<{ x: number; y: number; stick: number; kneel?: boolean }> = defHome.map(
        (p, i) => ({ x: p.x + sw(i + 6), y: p.y + cw(i + 6), stick: p.stick })
      );

      let gX = cx;
      let gY = goalY + 11;
      let gButterfly = false;
      let gPoke = 0;
      let pX = cx;
      let pY = Y(0.5);
      let shotTrailFrom: { x: number; y: number } | null = null;
      let postRingActive = false;
      let saveRingActive = false;

      /**
       * Unified shot finish helper — guarantees 100% visual agreement between
       * GOAL_HOME / GOAL_AWAY, POST_HIT, GOALIE_SAVE, and SKATER_BLOCK across ALL 17 play types!
       */
      const applyShotFinish = (
        fromX: number,
        fromY: number,
        shotProgress: number,
        opts?: { goalSideDir?: number; blockerIdx?: number; pokeOnSave?: boolean }
      ) => {
        const sp = Math.max(0, Math.min(1, shotProgress));
        shotTrailFrom = { x: fromX, y: fromY };
        const postX = cx + postDir * 19;
        const postY = goalY;

        if (attackerScores) {
          gButterfly = !defGoaliePulled;
          const gDir = opts?.goalSideDir ?? -postDir;
          if (!defGoaliePulled) gX = lerp(cx, cx + gDir * -6, sp);
          pX = lerp(fromX, cx + gDir * 11, sp);
          pY = lerp(fromY, goalY - 6, sp);
        } else if (isPostOutcome) {
          // Goalie is beat laterally on the wrong side -> puck rings cleanly off the exposed iron post!
          gButterfly = true;
          gX = lerp(cx, cx - postDir * 9, sp);
          if (sp < 0.56) {
            const p1 = sp / 0.56;
            pX = lerp(fromX, postX, p1);
            pY = lerp(fromY, postY, p1);
          } else {
            const p2 = (sp - 0.56) / 0.44;
            postRingActive = true;
            if (!impactSoundPlayed && mode === 'PLAYBACK') {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playPostPing();
            }
            pX = lerp(postX, cx + postDir * rw * 0.34, p2);
            pY = lerp(postY, Y(0.28), p2);
          }
        } else if (resolvedOutcome === 'SKATER_BLOCK' && opts?.blockerIdx !== undefined && opts.blockerIdx >= 0) {
          const blk = defPos[opts.blockerIdx] ?? defPos[0];
          if (sp < 0.5) {
            const p1 = sp / 0.5;
            pX = lerp(fromX, blk.x, p1);
            pY = lerp(fromY, blk.y + 2, p1);
          } else {
            const p2 = (sp - 0.5) / 0.5;
            if (!impactSoundPlayed && mode === 'PLAYBACK') {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playBoardHit(false);
            }
            drawImpactRing(blk.x, blk.y, '#38bdf8', 7 + p2 * 20);
            pX = lerp(blk.x, SX(0.18), p2);
            pY = lerp(blk.y, Y(0.36), p2);
          }
        } else {
          // GOALIE_SAVE: goalie squares up, drops into butterfly, and holds/freezes puck cleanly!
          // NEVER flashes a post ring and NEVER ricochets to the corner boards.
          gButterfly = true;
          const stopX = Math.max(cx - 10, Math.min(cx + 10, fromX > cx ? cx + 3 : cx - 3));
          gX = lerp(cx, stopX, Math.min(1, sp * 1.4));
          if (opts?.pokeOnSave) {
            gPoke = Math.min(1, sp * 1.5);
          }
          if (sp < 0.62) {
            const p1 = sp / 0.62;
            pX = lerp(fromX, gX, p1);
            pY = lerp(fromY, opts?.pokeOnSave ? gY + 8 : gY + 2, p1);
          } else {
            saveRingActive = true;
            if (!impactSoundPlayed && mode === 'PLAYBACK') {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playGoalieSave();
            }
            pX = gX;
            pY = opts?.pokeOnSave ? gY + 8 : gY + 2;
          }
        }
      };

      const actIdx = userAttacksTop ? userPrimaryIdx : oppPrimaryIdx;
      const secIdx = userAttacksTop ? userSecondaryIdx : -1;

      // =========================================================================
      // CHOREOGRAPHY — Selected player ALWAYS skates from his own formation post!
      // =========================================================================
      if (playKind === 'WRIST_SLOT') {
        const shooterIdx = actIdx;
        const passerIdx = attOrdered.findIndex((_, i) => i !== shooterIdx && i !== secIdx);
        const safePasser = passerIdx >= 0 ? passerIdx : 0;
        const cut = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.52));

        attPos[shooterIdx] = {
          x: lerp(attHome[shooterIdx].x, cx + SD(2), cut),
          y: lerp(attHome[shooterIdx].y, Y(0.45), cut),
          stick: t > 0.56 ? -1.55 : attHome[shooterIdx].stick,
        };
        if (defCountOnIce > 0) {
          defPos[0] = {
            x: lerp(defHome[0].x, cx + SD(4), cut * 0.7),
            y: lerp(defHome[0].y, Y(0.39), cut * 0.7),
            stick: 1.7,
          };
        }

        if (t < 0.24) {
          const pt = t / 0.24;
          pX = lerp(attPos[safePasser].x, attPos[shooterIdx].x, pt);
          pY = lerp(attPos[safePasser].y, attPos[shooterIdx].y, pt);
        } else if (t < 0.56) {
          pX = attPos[shooterIdx].x + SD(4);
          pY = attPos[shooterIdx].y - 7;
        } else {
          applyShotFinish(attPos[shooterIdx].x, attPos[shooterIdx].y - 7, (t - 0.56) / 0.34);
        }
      } else if (playKind === 'ONE_TIMER' || playKind === 'COMBO_PASS_ONETIMER') {
        const isDualCombo = playKind === 'COMBO_PASS_ONETIMER' && secIdx >= 0;
        const shooterIdx = isDualCombo ? secIdx : actIdx;
        const passerIdx = isDualCombo
          ? actIdx
          : attOrdered.findIndex((_, i) => i !== shooterIdx);
        const safePasser = passerIdx >= 0 ? passerIdx : 1;

        const slide = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.48));
        attPos[shooterIdx] = {
          x: lerp(attHome[shooterIdx].x, SX(0.74), slide),
          y: lerp(attHome[shooterIdx].y, Y(0.44), slide),
          stick: t > 0.52 ? (isLeft ? -1.3 : -1.85) : attHome[shooterIdx].stick,
        };
        attPos[safePasser] = {
          x: lerp(attHome[safePasser].x, SX(0.24), slide * 0.6),
          y: lerp(attHome[safePasser].y, Y(0.49), slide * 0.6),
          stick: isLeft ? 2.6 : 0.1,
        };

        const boxShift = t > 0.2 ? easeOutCubic(Math.min(1, (t - 0.2) / 0.42)) * SD(12) : 0;
        for (let i = 0; i < defCountOnIce; i++) {
          defPos[i].x = defHome[i].x + boxShift * 0.75;
        }

        if (t < 0.22) {
          pX = attPos[safePasser].x + SD(6);
          pY = attPos[safePasser].y;
        } else if (t < 0.52) {
          const pt = (t - 0.22) / 0.3;
          pX = lerp(attPos[safePasser].x + SD(6), attPos[shooterIdx].x + SD(-6), pt);
          pY = lerp(attPos[safePasser].y, attPos[shooterIdx].y, pt);
          gX = lerp(cx + SD(-6), cx + SD(1), pt);
        } else {
          applyShotFinish(
            attPos[shooterIdx].x + SD(-6),
            attPos[shooterIdx].y - 3,
            (t - 0.52) / 0.36
          );
        }
      } else if (playKind === 'POINT_DEFLECTION' || playKind === 'COMBO_POINT_TIP') {
        const isDualCombo = playKind === 'COMBO_POINT_TIP' && secIdx >= 0;
        const pointIdx = isDualCombo
          ? actIdx
          : attOrdered.findIndex((s) => s.template.position === 'D') >= 0 &&
            attOrdered[actIdx]?.template.position !== 'D'
          ? attOrdered.findIndex((s) => s.template.position === 'D')
          : actIdx;
        const tipperIdx = isDualCombo
          ? secIdx
          : actIdx !== pointIdx
          ? actIdx
          : 0;
        const move = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.46));

        attPos[pointIdx] = {
          x: lerp(attHome[pointIdx].x, SX(0.58), move),
          y: lerp(attHome[pointIdx].y, Y(0.79), move),
          stick: t > 0.28 ? -1.6 : attHome[pointIdx].stick,
        };
        attPos[tipperIdx] = {
          x: lerp(attHome[tipperIdx].x, cx + SD(2), move),
          y: lerp(attHome[tipperIdx].y, Y(0.31), move),
          stick: t > 0.5 ? -0.9 : 0.4,
        };

        if (t < 0.28) {
          pX = attPos[pointIdx].x;
          pY = attPos[pointIdx].y - 6;
        } else if (t < 0.52) {
          const st1 = (t - 0.28) / 0.24;
          shotTrailFrom = { x: attPos[pointIdx].x, y: attPos[pointIdx].y - 6 };
          pX = lerp(attPos[pointIdx].x, attPos[tipperIdx].x, st1);
          pY = lerp(attPos[pointIdx].y - 6, attPos[tipperIdx].y, st1);
        } else {
          // Subtle deflection ring (sky-blue so it's never confused with a gold post ping!)
          if (t < 0.63) {
            drawImpactRing(
              attPos[tipperIdx].x,
              attPos[tipperIdx].y,
              'rgba(56, 189, 248, 0.7)',
              6 + ((t - 0.52) / 0.11) * 12
            );
          }
          applyShotFinish(attPos[tipperIdx].x, attPos[tipperIdx].y, (t - 0.52) / 0.36);
        }
      } else if (playKind === 'CREASE_REBOUND' || playKind === 'COMBO_6V5_SIEGE') {
        const isDualCombo = playKind === 'COMBO_6V5_SIEGE' && secIdx >= 0;
        const crasherIdx = isDualCombo ? secIdx : actIdx;
        const pointIdx = isDualCombo
          ? actIdx
          : attOrdered.findIndex((_, i) => i !== crasherIdx && attOrdered[i]?.template.position === 'D');
        const safePoint = pointIdx >= 0 ? pointIdx : Math.min(attCountOnIce - 1, 3);
        const crash = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, Math.max(0, (t - 0.18) / 0.38)));
        const rebSpotX = cx + SD(-12);
        const rebSpotY = goalY + 29;

        attPos[crasherIdx] = {
          x: lerp(attHome[crasherIdx].x, rebSpotX, crash),
          y: lerp(attHome[crasherIdx].y, rebSpotY + 6, crash),
          stick: t > 0.58 ? -1.3 : -0.4,
        };

        if (t < 0.28) {
          const st1 = t / 0.28;
          shotTrailFrom = { x: attPos[safePoint].x, y: attPos[safePoint].y - 6 };
          pX = lerp(attPos[safePoint].x, cx, st1);
          pY = lerp(attPos[safePoint].y - 6, gY + 3, st1);
        } else if (t < 0.56) {
          const rt = (t - 0.28) / 0.28;
          gButterfly = !defGoaliePulled;
          pX = lerp(cx, rebSpotX, rt);
          pY = lerp(gY + 3, rebSpotY, rt);
        } else {
          applyShotFinish(rebSpotX, rebSpotY, (t - 0.56) / 0.34, {
            blockerIdx: resolvedOutcome === 'SKATER_BLOCK' ? 0 : undefined,
          });
        }
      } else if (playKind === 'BREAKAWAY' || playKind === 'COMBO_2ON1_RUSH') {
        const isDualCombo = playKind === 'COMBO_2ON1_RUSH' && secIdx >= 0;
        const rusherIdx = isDualCombo ? secIdx : actIdx;
        const helperIdx = isDualCombo ? actIdx : -1;
        const rush = mode === 'PREVIEW' ? 0 : Math.min(1, t / 0.62);
        const deke = rush > 0.5 ? Math.sin((rush - 0.5) * 12) * 14 : 0;

        attPos[rusherIdx] = {
          x: lerp(attHome[rusherIdx].x, cx + deke, rush),
          y: lerp(attHome[rusherIdx].y, goalY + 29, rush),
          stick: deke >= 0 ? 0.25 : -2.2,
        };
        if (helperIdx >= 0 && helperIdx !== rusherIdx) {
          attPos[helperIdx] = {
            x: lerp(attHome[helperIdx].x, cx - SD(36), rush),
            y: lerp(attHome[helperIdx].y, Y(0.45), rush),
            stick: -1.4,
          };
        }
        // Chasing defenders
        for (let i = 0; i < defCountOnIce; i++) {
          defPos[i] = {
            x: lerp(defHome[i].x, cx + (i % 2 === 0 ? -24 : 24), rush * 0.4),
            y: lerp(defHome[i].y, Y(0.55) + i * 10, rush * 0.5),
            stick: -1.5,
          };
        }

        if (helperIdx >= 0 && helperIdx !== rusherIdx && t < 0.34) {
          const pt = t / 0.34;
          pX = lerp(attPos[helperIdx].x, attPos[rusherIdx].x, pt);
          pY = lerp(attPos[helperIdx].y, attPos[rusherIdx].y - 6, pt);
        } else if (t < 0.62) {
          pX = attPos[rusherIdx].x + deke * 0.25;
          pY = attPos[rusherIdx].y - 9;
          gX = cx + deke * 0.4;
        } else {
          applyShotFinish(attPos[rusherIdx].x, attPos[rusherIdx].y - 9, (t - 0.62) / 0.3, {
            pokeOnSave: true,
          });
        }
      } else if (playKind === 'FACEOFF_PLAY') {
        const isRight = faceoffSide === 'RIGHT';
        const dotX = isRight ? X(0.77) : X(0.23);
        const sign = isRight ? 1 : -1;
        const move = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, Math.max(0, (t - 0.16) / 0.42)));
        const actorIdx = actIdx;
        const centerIdx = Math.max(0, attOrdered.findIndex((s) => s.assignedSlot === 'C'));

        if (mode === 'PLAYBACK') {
          attPos[centerIdx] = {
            x: lerp(dotX, dotX - sign * 14, move),
            y: lerp(foY + 10, foY - 6, move),
            stick: -1.6,
          };
          if (actorIdx !== centerIdx) {
            attPos[actorIdx] = {
              x: lerp(attHome[actorIdx].x, dotX - sign * 22, move),
              y: lerp(attHome[actorIdx].y, foY + 30, move),
              stick: t > 0.44 ? -1.65 : -0.6,
            };
          }
          if (defCountOnIce > 0) {
            defPos[0] = { x: dotX, y: lerp(foY - 11, foY - 2, move), stick: 1.6 };
          }
        }

        const shooterPt = attPos[actorIdx];
        if (t < 0.18) {
          pX = dotX;
          pY = foY;
        } else if (t < 0.44) {
          const pt = (t - 0.18) / 0.26;
          pX = lerp(dotX, shooterPt.x, pt);
          pY = lerp(foY, shooterPt.y - 7, pt);
        } else {
          applyShotFinish(shooterPt.x, shooterPt.y - 7, (t - 0.44) / 0.36);
        }
      } else if (playKind === 'SHOT_BLOCK') {
        // OUR CHOSEN BLOCKER (defPos[userPrimaryIdx]) skates smoothly from his REAL formation spot into the exact shooting lane!
        const aiShooterIdx = oppPrimaryIdx;
        const blockerIdx = userPrimaryIdx;
        const shooterTargetX = SX(0.56);
        const shooterTargetY = Y(0.72);

        // Compute the exact shooting-lane block point (~44% from net to shooter)
        const laneBlockX = lerp(cx, shooterTargetX, 0.48);
        const laneBlockY = lerp(goalY + 6, shooterTargetY, 0.48);

        const move = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.40));
        attPos[aiShooterIdx] = {
          x: lerp(attHome[aiShooterIdx].x, shooterTargetX, move * 0.65),
          y: lerp(attHome[aiShooterIdx].y, shooterTargetY, move * 0.65),
          stick: t > 0.38 ? -1.6 : attHome[aiShooterIdx].stick,
        };

        // ONLY the chosen blocker skates into the shooting lane & drops to kneel!
        if (defPos[blockerIdx]) {
          defPos[blockerIdx] = {
            x: lerp(defHome[blockerIdx].x, laneBlockX, move),
            y: lerp(defHome[blockerIdx].y, laneBlockY, move),
            stick: isLeft ? 3.0 : 0.1,
            kneel: mode === 'PLAYBACK' && t > 0.34,
          };
        }

        if (t < 0.38) {
          pX = attPos[aiShooterIdx].x + SD(-2);
          pY = attPos[aiShooterIdx].y - 8;
        } else if (resolvedOutcome === 'SKATER_BLOCK' && defPos[blockerIdx]) {
          const blk = defPos[blockerIdx];
          if (t < 0.56) {
            const st = (t - 0.38) / 0.18;
            shotTrailFrom = { x: attPos[aiShooterIdx].x, y: attPos[aiShooterIdx].y - 8 };
            pX = lerp(attPos[aiShooterIdx].x, blk.x, st);
            pY = lerp(attPos[aiShooterIdx].y - 8, blk.y + 2, st);
          } else {
            const bt = Math.min(1, (t - 0.56) / 0.3);
            if (!impactSoundPlayed && mode === 'PLAYBACK') {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playBoardHit(false);
            }
            if (bt < 0.55) drawImpactRing(blk.x, blk.y, '#38bdf8', 7 + bt * 22);
            pX = lerp(blk.x, SX(0.22), bt);
            pY = lerp(blk.y, Y(0.46), bt);
          }
        } else if (resolvedOutcome === 'BOARD_HIT' && defPos[blockerIdx]) {
          const target = attPos[aiShooterIdx];
          const ht = Math.min(1, (t - 0.38) / 0.32);
          defPos[blockerIdx].x = lerp(laneBlockX, target.x, ht);
          defPos[blockerIdx].y = lerp(laneBlockY, target.y - 4, ht);
          defPos[blockerIdx].kneel = false;
          if (!impactSoundPlayed && mode === 'PLAYBACK') {
            impactSoundPlayed = true;
            if (!mutedRef.current) audio.playBoardHit(true);
          }
          if (ht < 0.65) drawImpactRing(target.x, target.y, '#f59e0b', 8 + ht * 20);
          pX = lerp(target.x, SX(0.2), ht);
          pY = lerp(target.y, Y(0.55), ht);
        } else if (resolvedOutcome === 'POKE_CHECK' && defPos[blockerIdx]) {
          const pt = Math.min(1, (t - 0.38) / 0.3);
          if (pt < 0.5) drawImpactRing(defPos[blockerIdx].x, defPos[blockerIdx].y, '#10b981', 7 + pt * 18);
          pX = lerp(attPos[aiShooterIdx].x, SX(0.18), pt);
          pY = lerp(attPos[aiShooterIdx].y - 8, Y(0.66), pt);
        } else if (resolvedOutcome === 'PENALTY_FOUL' && defPos[blockerIdx]) {
          const ft = Math.min(1, (t - 0.38) / 0.3);
          drawImpactRing(defPos[blockerIdx].x, defPos[blockerIdx].y, '#f59e0b', 8 + ft * 16);
          pX = lerp(attPos[aiShooterIdx].x, SX(0.76), ft);
          pY = lerp(attPos[aiShooterIdx].y, Y(0.68), ft);
        } else {
          // Shot slipped past blocker -> goalie save or goal away!
          applyShotFinish(attPos[aiShooterIdx].x, attPos[aiShooterIdx].y - 8, (t - 0.38) / 0.38);
        }
      } else if (playKind === 'BOARD_HIT') {
        const aiCarrierIdx = oppPrimaryIdx;
        const hitterIdx = userPrimaryIdx;
        const boardX = SX(0.88);
        const hitY = Y(0.52);
        const charge = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.48));

        attPos[aiCarrierIdx] = {
          x: lerp(attHome[aiCarrierIdx].x, boardX + SD(-5), charge),
          y: lerp(attHome[aiCarrierIdx].y, hitY, charge),
          stick: isLeft ? 1.2 : 1.9,
        };
        if (defPos[hitterIdx]) {
          defPos[hitterIdx] = {
            x: lerp(defHome[hitterIdx].x, boardX + SD(-12), charge),
            y: lerp(defHome[hitterIdx].y, hitY + 3, charge),
            stick: isLeft ? -2.8 : -0.3,
          };
        }

        if (t < 0.48) {
          pX = attPos[aiCarrierIdx].x + SD(-4);
          pY = attPos[aiCarrierIdx].y + 5;
        } else if (resolvedOutcome === 'BOARD_HIT' || resolvedOutcome === 'SKATER_BLOCK' || resolvedOutcome === 'POKE_CHECK') {
          const pt = Math.min(1, (t - 0.48) / 0.34);
          if (!impactSoundPlayed && mode === 'PLAYBACK') {
            impactSoundPlayed = true;
            if (!mutedRef.current) audio.playBoardHit(resolvedOutcome === 'BOARD_HIT');
            if (resolvedOutcome === 'BOARD_HIT') {
              wrapRef.current?.animate(
                [
                  { transform: 'translate(0,0)' },
                  { transform: 'translate(-4px, 2px)' },
                  { transform: 'translate(4px, -2px)' },
                  { transform: 'translate(0,0)' },
                ],
                { duration: 240 }
              );
            }
          }
          if (pt < 0.55) {
            drawImpactRing(
              boardX + SD(-4),
              hitY,
              resolvedOutcome === 'BOARD_HIT' ? '#f59e0b' : '#38bdf8',
              8 + pt * 22
            );
          }
          pX = lerp(boardX + SD(-8), SX(0.55), pt);
          pY = lerp(hitY, Y(0.62), pt);
        } else if (resolvedOutcome === 'PENALTY_FOUL') {
          const pt = Math.min(1, (t - 0.48) / 0.32);
          drawImpactRing(boardX + SD(-6), hitY, '#f59e0b', 8 + pt * 18);
          pX = lerp(boardX + SD(-6), SX(0.75), pt);
          pY = lerp(hitY, Y(0.68), pt);
        } else {
          // Opponent escaped check and fired a shot
          applyShotFinish(attPos[aiCarrierIdx].x, attPos[aiCarrierIdx].y, (t - 0.48) / 0.36);
        }
      } else if (playKind === 'POKE_DEFENSE' || playKind === 'COMBO_DEFEND_2ON1') {
        const aiRusherIdx = oppPrimaryIdx;
        const defenderIdx = userPrimaryIdx;
        const entry = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.5));

        attPos[aiRusherIdx] = {
          x: lerp(attHome[aiRusherIdx].x, cx + Math.sin(entry * 6) * 12, entry),
          y: lerp(attHome[aiRusherIdx].y, Y(0.47), entry),
          stick: -1.4,
        };
        if (defPos[defenderIdx]) {
          defPos[defenderIdx] = {
            x: lerp(defHome[defenderIdx].x, cx + 2, entry),
            y: lerp(defHome[defenderIdx].y, Y(0.37), entry),
            stick: t > 0.46 && userWonDuel ? 1.55 : 1.9,
          };
        }

        if (t < 0.5) {
          pX = attPos[aiRusherIdx].x + 3;
          pY = attPos[aiRusherIdx].y - 8;
        } else if (resolvedOutcome === 'POKE_CHECK' || resolvedOutcome === 'SKATER_BLOCK' || resolvedOutcome === 'BOARD_HIT') {
          const pt = Math.min(1, (t - 0.5) / 0.34);
          if (!impactSoundPlayed && mode === 'PLAYBACK') {
            impactSoundPlayed = true;
            if (!mutedRef.current) audio.playBoardHit(resolvedOutcome === 'BOARD_HIT');
          }
          if (pt < 0.5) {
            drawImpactRing(
              defPos[defenderIdx].x,
              defPos[defenderIdx].y + 8,
              resolvedOutcome === 'POKE_CHECK' ? '#10b981' : resolvedOutcome === 'BOARD_HIT' ? '#f59e0b' : '#38bdf8',
              7 + pt * 18
            );
          }
          pX = lerp(attPos[aiRusherIdx].x, X(0.16), pt);
          pY = lerp(attPos[aiRusherIdx].y - 8, Y(0.68), pt);
        } else if (resolvedOutcome === 'PENALTY_FOUL') {
          const pt = Math.min(1, (t - 0.5) / 0.32);
          drawImpactRing(defPos[defenderIdx].x, defPos[defenderIdx].y + 6, '#f59e0b', 8 + pt * 16);
          pX = lerp(attPos[aiRusherIdx].x, X(0.75), pt);
          pY = lerp(attPos[aiRusherIdx].y - 8, Y(0.62), pt);
        } else {
          applyShotFinish(attPos[aiRusherIdx].x, attPos[aiRusherIdx].y - 8, (t - 0.5) / 0.34);
        }
      } else if (playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS') {
        const aiShooterIdx = oppPrimaryIdx;
        const aiPasserIdx = attOrdered.findIndex((_, i) => i !== aiShooterIdx);
        const safePasser = aiPasserIdx >= 0 ? aiPasserIdx : 1;
        const cleanerIdx = userPrimaryIdx;
        const move = mode === 'PREVIEW' ? 0 : easeOutCubic(Math.min(1, t / 0.42));

        attPos[aiShooterIdx] = {
          x: lerp(attHome[aiShooterIdx].x, X(0.76), move),
          y: lerp(attHome[aiShooterIdx].y, Y(0.42), move),
          stick: t > 0.52 ? -1.9 : 2.6,
        };
        if (playKind === 'COMBO_PK_CREASE_CRISIS' && defPos[cleanerIdx]) {
          defPos[cleanerIdx] = {
            x: lerp(defHome[cleanerIdx].x, cx + 6, move),
            y: lerp(defHome[cleanerIdx].y, Y(0.31), move),
            stick: 1.6,
          };
        }

        if (t < 0.22) {
          pX = attPos[safePasser].x + 6;
          pY = attPos[safePasser].y;
          gX = cx - 7;
        } else if (t < 0.52) {
          const pt = (t - 0.22) / 0.3;
          pX = lerp(attPos[safePasser].x + 6, attPos[aiShooterIdx].x - 6, pt);
          pY = lerp(attPos[safePasser].y, attPos[aiShooterIdx].y, pt);
          gX = lerp(cx - 7, cx + 1, pt);
        } else {
          applyShotFinish(attPos[aiShooterIdx].x - 6, attPos[aiShooterIdx].y - 3, (t - 0.52) / 0.34);
        }
      } else {
        // SHOOTOUT_ATTEMPT / PENALTY_SHOT_LIVE: Official 1-on-0
        const rush = mode === 'PREVIEW' ? 0 : Math.min(1, t / 0.62);
        const deke = rush > 0.5 ? Math.sin((rush - 0.5) * 14) * 16 : 0;
        attPos[0] = {
          x: cx + deke,
          y: lerp(Y(0.86), goalY + 28, rush),
          stick: deke >= 0 ? 0.25 : -2.2,
        };
        if (t < 0.62) {
          pX = attPos[0].x + deke * 0.3;
          pY = attPos[0].y - 10;
          gX = cx + deke * 0.45;
        } else {
          applyShotFinish(attPos[0].x, attPos[0].y - 10, (t - 0.62) / 0.3, {
            pokeOnSave: !attackerScores && !isPostOutcome,
          });
        }
      }

      // Stick slap audio on release
      if (mode === 'PLAYBACK' && t > 0.44 && !slapPlayed) {
        slapPlayed = true;
        if (!mutedRef.current) {
          audio.playStickSlap(
            playKind === 'ONE_TIMER' || playKind === 'POINT_DEFLECTION' ? 'slap' : 'wrist'
          );
        }
      }

      // Outcome Trigger Banner & Audio (100% synced with resolvedOutcome!)
      if (mode === 'PLAYBACK' && t > 0.74 && !outcomeTriggered) {
        outcomeTriggered = true;
        outcomeTriggerRef.current?.();
        const scorerActor =
          secIdx >= 0 && userAttacksTop ? attOrdered[secIdx] ?? activeUserSlot : activeUserSlot;

        if (resolvedOutcome === 'GOAL_HOME') {
          if (!mutedRef.current) audio.playGoalHorn(userGoalHornId, { withCrowd: true });
          setResultOverlay({
            text: `GÓÓÓL! #${scorerActor.template.number} ${scorerActor.template.lastName}!`,
            tone: 'GOAL_USER',
          });
        } else if (resolvedOutcome === 'GOAL_AWAY') {
          if (!mutedRef.current) {
            audio.playGoalHorn(aiTeam.clubId ?? aiTeam.shortCode, { withCrowd: true, isAway: true });
          }
          setResultOverlay({
            text: `GÓL SOUPEŘE (${aiTeam.shortCode})!`,
            tone: 'GOAL_AI',
          });
        } else if (resolvedOutcome === 'POST_HIT') {
          if (!impactSoundPlayed) {
            impactSoundPlayed = true;
            if (!mutedRef.current) audio.playPostPing();
          }
          setResultOverlay({
            text: `TYČKA! Zazvonila branková konstrukce!`,
            tone: 'POST',
          });
        } else if (resolvedOutcome === 'SKATER_BLOCK') {
          setResultOverlay({
            text: defGoaliePulled
              ? `ZBLOKOVÁNO PŘED PRÁZDNOU!`
              : `ZBLOKOVÁNO! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`,
            tone: 'DEF_WIN',
          });
        } else if (resolvedOutcome === 'BOARD_HIT') {
          setResultOverlay({
            text: `DRTIVÝ HIT! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`,
            tone: 'DEF_WIN',
          });
        } else if (resolvedOutcome === 'POKE_CHECK') {
          if (!mutedRef.current) audio.playConfirm();
          setResultOverlay({
            text: `VYPÍCHNUTO! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`,
            tone: 'DEF_WIN',
          });
        } else if (resolvedOutcome === 'PENALTY_FOUL') {
          if (!mutedRef.current) audio.playWhistle('stoppage');
          setResultOverlay({
            text: `FAUL! 2 min oslabení (${activeUserSlot.template.lastName})`,
            tone: 'POST',
          });
        } else {
          if (!impactSoundPlayed) {
            impactSoundPlayed = true;
            if (!mutedRef.current) audio.playGoalieSave();
          }
          setResultOverlay({
            text:
              !userAttacksTop && userWonDuel
                ? `ZÁKROK! ${userTeam.goalie.template.lastName} podržel tým!`
                : `ZÁKROK BRANKÁŘE (${topNetGoalie.template.lastName})!`,
            tone: !userAttacksTop && userWonDuel ? 'DEF_WIN' : 'SAVE',
          });
        }
      }

      if (mode === 'PLAYBACK' && t >= 1 && !completionScheduled) {
        completionScheduled = true;
        completionTimer = window.setTimeout(() => {
          completeCallbackRef.current?.();
        }, 1600);
      }

      // Draw Tactical Preview Arrows (from SELECTED player's real formation position!)
      if (mode === 'PREVIEW') {
        if (userAttacksTop) {
          const pFrom = attPos[userPrimaryIdx];
          if (showStarHighlight && pFrom) {
            if (curSecondary && userSecondaryIdx >= 0 && attPos[userSecondaryIdx]) {
              const pSec = attPos[userSecondaryIdx];
              drawTacticalArrow(pFrom.x, pFrom.y, pSec.x, pSec.y, 'rgba(245, 158, 11, 0.88)');
              drawTacticalArrow(pSec.x, pSec.y - 6, cx, goalY + 4, 'rgba(239, 68, 68, 0.88)');
            } else {
              drawTacticalArrow(pFrom.x, pFrom.y - 6, cx, goalY + 4, 'rgba(245, 158, 11, 0.88)');
            }
          } else {
            drawTacticalArrow(cx, Y(0.55), cx, goalY + 6, 'rgba(245, 158, 11, 0.5)');
          }
        } else if (playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS') {
          const aiSh = attPos[oppPrimaryIdx] ?? attPos[0];
          drawTacticalArrow(aiSh.x, aiSh.y, cx, goalY + 8, 'rgba(239, 68, 68, 0.72)');
          if (showStarHighlight && defPos[userPrimaryIdx] && playKind === 'COMBO_PK_CREASE_CRISIS') {
            drawTacticalArrow(defPos[userPrimaryIdx].x, defPos[userPrimaryIdx].y, cx + 6, Y(0.31), 'rgba(56, 189, 248, 0.9)');
          }
        } else if (showStarHighlight && defPos[userPrimaryIdx]) {
          const myDef = defPos[userPrimaryIdx];
          const aiSh = attPos[oppPrimaryIdx] ?? attPos[0];
          if (playKind === 'SHOT_BLOCK') {
            // Red arrow showing AI shot vector, blue arrow showing SELECTED player skating into the lane!
            const targetX = lerp(cx, SX(0.56), 0.48);
            const targetY = lerp(goalY + 6, Y(0.72), 0.48);
            drawTacticalArrow(aiSh.x, aiSh.y, cx, goalY + 8, 'rgba(239, 68, 68, 0.55)');
            drawTacticalArrow(myDef.x, myDef.y, targetX, targetY, 'rgba(56, 189, 248, 0.95)');
          } else {
            drawTacticalArrow(myDef.x, myDef.y, aiSh.x, aiSh.y, 'rgba(56, 189, 248, 0.92)');
          }
        } else {
          const aiSh = attPos[oppPrimaryIdx] ?? attPos[0];
          drawTacticalArrow(aiSh.x, aiSh.y, cx, goalY + 8, 'rgba(239, 68, 68, 0.55)');
        }
      }

      // Shot Speed Trail
      if (shotTrailFrom && mode === 'PLAYBACK') {
        ctx.save();
        const trailGrad = ctx.createLinearGradient(shotTrailFrom.x, shotTrailFrom.y, pX, pY);
        trailGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
        trailGrad.addColorStop(
          1,
          attackerScores
            ? 'rgba(251, 191, 36, 0.85)'
            : isPostOutcome
            ? 'rgba(251, 191, 36, 0.9)'
            : 'rgba(56, 189, 248, 0.8)'
        );
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(shotTrailFrom.x, shotTrailFrom.y);
        ctx.lineTo(pX, pY);
        ctx.stroke();
        ctx.restore();
      }

      // 1. Top-Net Goalie (hidden if empty net!)
      if (!defGoaliePulled) {
        const goalieIsStar =
          showStarHighlight &&
          (topNetGoalie.template.id === curPrimary.template.id ||
            topNetGoalie.template.id === curSecondary?.template.id);
        drawGoalie(gX, gY, topNetGoalie, defKit, {
          butterfly: gButterfly,
          pokeProgress: gPoke,
          isStar: goalieIsStar,
        });
      }

      // Crisp Outcome Rings — NEVER mix post ring with save ring!
      if (postRingActive && mode === 'PLAYBACK') {
        drawImpactRing(cx + postDir * 19, goalY, '#fbbf24', 9 + Math.sin(elapsed * 0.025) * 4);
      } else if (saveRingActive && mode === 'PLAYBACK') {
        drawImpactRing(gX, gY + 2, '#38bdf8', 13);
      }

      // 2. Defending Skaters
      for (let i = 0; i < defCountOnIce; i++) {
        const slot = defOrdered[i];
        const pt = defPos[i];
        if (!slot || !pt) continue;
        const isStar =
          showStarHighlight &&
          !userAttacksTop &&
          (slot.template.id === curPrimary.template.id ||
            slot.template.id === curSecondary?.template.id);
        drawSkater(pt.x, pt.y, slot, defKit, pt.stick, {
          isStar,
          kneeling: pt.kneel,
        });
      }

      // 3. Attacking Skaters
      for (let i = 0; i < attCountOnIce; i++) {
        const slot = attOrdered[i];
        const pt = attPos[i];
        if (!slot || !pt) continue;
        const isPrimary = slot.template.id === curPrimary.template.id;
        const isSecondary = slot.template.id === curSecondary?.template.id;
        const isStar = showStarHighlight && userAttacksTop && (isPrimary || isSecondary);
        drawSkater(pt.x, pt.y, slot, attKit, pt.stick, {
          isStar,
          kneeling: pt.kneel,
          labelPrefix: curSecondary ? (isPrimary ? '1.' : '2.') : '',
        });
      }

      // 4. Puck
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(pX, pY, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      if (completionTimer !== null) window.clearTimeout(completionTimer);
    };
  }, [
    mode,
    playKind,
    userTeam,
    aiTeam,
    userLine,
    aiLine,
    activeOpponentSlot,
    visualOutcome,
    postSide,
    compact,
    isPowerPlay,
    defGoaliePulled,
    hitPost,
    faceoffSide,
    playSide,
    attSkaterCount,
    defSkaterCount,
    userOnIce,
    aiOnIce,
    userWonDuel,
    goalScoredBy,
    userGoalHornId,
    // In PLAYBACK keep actor deps active; in PREVIEW previewSelectionRef prevents teleport/reset!
    mode === 'PLAYBACK' ? activeUserSlot.template.id : '',
    mode === 'PLAYBACK' ? secondaryUserSlot?.template.id ?? '' : '',
    mode === 'PLAYBACK' ? playChoiceId ?? '' : '',
  ]);

  const formationTag =
    strengthLabel ??
    (playKind === 'SHOOTOUT_ATTEMPT' || playKind === 'PENALTY_SHOT_LIVE'
      ? 'NÁJEZD 1v0'
      : playKind === 'COMBO_6V5_SIEGE'
      ? 'ZÁMEK 6v5'
      : playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS'
      ? 'OSLABENÍ 4v5'
      : isPowerPlay
      ? 'PŘESILOVKA 5v4'
      : 'HRA 5v5');

  return (
    <div
      ref={wrapRef}
      className={`relative w-full ${
        heightClassName ?? (compact ? 'h-[176px] sm:h-[196px]' : 'h-[236px]')
      } rounded-2xl overflow-hidden border border-[var(--border-strong)] bg-slate-950 shadow-inner select-none`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-slate-950/85 border border-white/15 text-[9.5px] font-mono-num font-bold text-slate-200">
          {formationTag} · {userLine.lineNumber}. LAJNA
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[9.5px] font-mono-num font-extrabold border ${
            mode === 'PREVIEW'
              ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
              : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
          }`}
        >
          {mode === 'PREVIEW' ? 'TAKTICKÝ NÁHLED' : '2D AKCE ŽIVĚ'}
        </span>
      </div>

      {resultOverlay && (
        <div className="absolute inset-x-3 bottom-2.5 flex justify-center pointer-events-none animate-subtle-pop">
          <div
            className={`px-3.5 py-1.5 rounded-xl border-2 font-heading text-xs font-extrabold tracking-wide shadow-2xl text-center ${
              resultOverlay.tone === 'GOAL_USER'
                ? 'bg-amber-400 border-yellow-200 text-slate-950'
                : resultOverlay.tone === 'GOAL_AI'
                ? 'bg-rose-600 border-rose-300 text-white'
                : resultOverlay.tone === 'DEF_WIN'
                ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                : resultOverlay.tone === 'POST'
                ? 'bg-amber-500 border-yellow-200 text-slate-950'
                : 'bg-slate-900/95 border-sky-400 text-sky-200'
            }`}
          >
            {resultOverlay.text}
          </div>
        </div>
      )}
    </div>
  );
};
