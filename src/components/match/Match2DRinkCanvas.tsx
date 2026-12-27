import React, { useEffect, useRef, useState } from 'react';
import { MatchLineUnit, MatchRosterSlot, MatchTeamSetup } from '../../engine/matchEngine';
import {
  AnimationPlayKind,
  KEY_MOMENT_SCENARIOS,
  MomentRoleContext,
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
  onOutcomeTriggered?: () => void;
  onPlaybackComplete?: () => void;
}

interface JerseyPalette {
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
function resolveMatchJerseys(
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
    // Road white/ice jersey with bold club-colored shoulders & helmet!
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
 * Sestaví 5 unikátních hráčů v poli z formace tak, aby `primaryActor` byl vždy na indexu 0 (hlavní aktér),
 * a zbývající 4 spoluhráči obsadili podpůrné role bez duplicit!
 */
function orderFiveSkaters(
  line: MatchLineUnit,
  primaryActor?: MatchRosterSlot,
  secondaryActor?: MatchRosterSlot,
  onIceOverride?: MatchRosterSlot[]
): MatchRosterSlot[] {
  const source =
    onIceOverride && onIceOverride.length > 0
      ? onIceOverride
      : [line.lw, line.c, line.rw, line.ld, line.rd];
  const seen = new Set<string>();
  const base: MatchRosterSlot[] = [];
  for (const s of source) {
    if (!s || seen.has(s.template.id)) continue;
    seen.add(s.template.id);
    base.push(s);
  }

  const ordered: MatchRosterSlot[] = [];
  const pushIfNew = (slot?: MatchRosterSlot) => {
    if (!slot || slot.template.position === 'G') return;
    if (ordered.some((s) => s.template.id === slot.template.id)) return;
    ordered.push(slot);
  };
  pushIfNew(primaryActor);
  pushIfNew(secondaryActor);
  for (const s of base) {
    pushIfNew(s);
  }
  return ordered;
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
  onOutcomeTriggered,
  onPlaybackComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [resultOverlay, setResultOverlay] = useState<{
    text: string;
    tone: 'GOAL_USER' | 'GOAL_AI' | 'DEF_WIN' | 'SAVE';
  } | null>(null);

  const outcomeTriggerRef = useRef(onOutcomeTriggered);
  outcomeTriggerRef.current = onOutcomeTriggered;
  const completeCallbackRef = useRef(onPlaybackComplete);
  completeCallbackRef.current = onPlaybackComplete;

  useEffect(() => {
    setResultOverlay(null);
  }, [mode, playKind, activeUserSlot.template.id]);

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

    // Determine who attacks the top net vs who defends the top net
    const userAttacksTop = context === 'USER_ATTACK';
    const attKit = userAttacksTop ? homeKit : awayKit;
    const defKit = userAttacksTop ? awayKit : homeKit;

    const isAttackSkaterCombo =
      userAttacksTop &&
      Boolean(secondaryUserSlot) &&
      secondaryUserSlot?.template.position !== 'G' &&
      (playKind === 'COMBO_PASS_ONETIMER' ||
        playKind === 'COMBO_POINT_TIP' ||
        playKind === 'COMBO_2ON1_RUSH' ||
        playKind === 'COMBO_6V5_SIEGE');

    const attOrdered = userAttacksTop
      ? isAttackSkaterCombo
        ? orderFiveSkaters(userLine, secondaryUserSlot, activeUserSlot, userOnIce)
        : orderFiveSkaters(userLine, activeUserSlot, secondaryUserSlot, userOnIce)
      : orderFiveSkaters(aiLine, activeOpponentSlot, undefined, aiOnIce);

    const defOrdered = userAttacksTop
      ? orderFiveSkaters(aiLine, activeOpponentSlot, undefined, aiOnIce)
      : orderFiveSkaters(userLine, activeUserSlot, secondaryUserSlot, userOnIce);

    const topNetGoalie = userAttacksTop ? aiTeam.goalie : userTeam.goalie;

    // Number of skaters on ice: respect live skater counts when provided (OT 3v3, 3v5, 4v4, 6v5)
    const isOneOnZero = playKind === 'SHOOTOUT_ATTEMPT' || playKind === 'PENALTY_SHOT_LIVE';
    const defCountOnIce = isOneOnZero
      ? 0
      : Math.max(
          3,
          Math.min(
            defOrdered.length,
            defSkaterCount ??
              (isPowerPlay || playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS'
                ? 4
                : 5)
          )
        );

    const desiredAttCount = isOneOnZero
      ? 1
      : attSkaterCount ?? (playKind === 'COMBO_6V5_SIEGE' ? 6 : 5);
    if (desiredAttCount >= 6 && attOrdered.length < 6) {
      const extraCand = userTeam.lines[1]?.lw ?? userLine.rw;
      if (extraCand && !attOrdered.some((s) => s.template.id === extraCand.template.id)) {
        attOrdered.push(extraCand);
      }
    }
    const attCountOnIce = Math.max(1, Math.min(attOrdered.length, desiredAttCount));

    const startTime = performance.now();
    const TOTAL_DURATION_MS = 4800;
    let slapPlayed = false;
    let hitPlayed = false;
    let outcomeTriggered = false;
    let completionScheduled = false;
    let completionTimer: number | null = null;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, rect.width);
      const h = Math.max(210, rect.height);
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

      const pad = 8;
      const rw = w - pad * 2;
      const rh = h - pad * 2;
      const cx = pad + rw * 0.5;
      const goalY = pad + 34;
      const blueY = pad + rh - 30;
      const foY = pad + rh * 0.43;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, pad, rw, rh, [36, 36, 10, 10]);
      ctx.clip();

      // Crisp Ice Surface with stadium lighting sheen
      const iceGrad = ctx.createLinearGradient(0, pad, 0, pad + rh);
      iceGrad.addColorStop(0, '#e5f0fb');
      iceGrad.addColorStop(0.45, '#f8fbff');
      iceGrad.addColorStop(1, '#ddeaf8');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(pad, pad, rw, rh);

      // Subtle ice skate scratch arcs
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, foY + 18, rw * 0.34, 0.2, Math.PI - 0.2);
      ctx.stroke();

      // Trapezoid behind goal line
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx - 28, goalY);
      ctx.lineTo(cx - 38, pad);
      ctx.moveTo(cx + 28, goalY);
      ctx.lineTo(cx + 38, pad);
      ctx.stroke();

      // Red Goal Line
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.fillRect(pad, goalY, rw, 2);

      // Blue Line + Neutral zone entry strip at bottom
      ctx.fillStyle = 'rgba(37, 99, 235, 0.76)';
      ctx.fillRect(pad, blueY, rw, 4.5);

      // Neutral zone offside dots below blue line
      [pad + rw * 0.24, pad + rw * 0.76].forEach((dx) => {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.65)';
        ctx.beginPath();
        ctx.arc(dx, blueY + 13, 2.5, 0, Math.PI * 2);
        ctx.fill();
      });

      // Left & Right Offensive Faceoff Circles with Hashmarks & L-lines
      const foR = Math.min(rw * 0.175, 42);
      [pad + rw * 0.23, pad + rw * 0.77].forEach((fx) => {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(fx, foY, foR, 0, Math.PI * 2);
        ctx.stroke();

        // Hashmarks on outer sides of circle
        ctx.beginPath();
        ctx.moveTo(fx - foR - 4, foY - 5);
        ctx.lineTo(fx - foR, foY - 5);
        ctx.moveTo(fx - foR - 4, foY + 5);
        ctx.lineTo(fx - foR, foY + 5);
        ctx.moveTo(fx + foR, foY - 5);
        ctx.lineTo(fx + foR + 4, foY - 5);
        ctx.moveTo(fx + foR, foY + 5);
        ctx.lineTo(fx + foR + 4, foY + 5);
        ctx.stroke();

        // Faceoff Dot
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(fx, foY, 3, 0, Math.PI * 2);
        ctx.fill();
      });

      // High-slot center watermark
      ctx.fillStyle = 'rgba(15, 23, 42, 0.045)';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PRIME ICE LEAGUE', cx, blueY - 8);

      // Blue Goal Crease (6ft NHL semi-circle)
      ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, goalY, 21, 0, Math.PI, false);
      ctx.fill();
      ctx.stroke();

      // Goal Netting & Red Frame
      const netW = 38;
      const netH = 13;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fillRect(cx - netW / 2, goalY - netH, netW, netH);

      // Net mesh grid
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

      // Flashing Red Goal Lamp behind net!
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

      // Rink Boards & Yellow Kickplate Border
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(pad, pad, rw, rh, [36, 36, 10, 10]);
      ctx.stroke();

      return { pad, rw, rh, cx, goalY, blueY, foY };
    };

    const drawSkater = (
      x: number,
      y: number,
      slot: MatchRosterSlot,
      kit: JerseyPalette,
      stickAngle: number,
      opts?: { isStar?: boolean; kneeling?: boolean }
    ) => {
      const isStar = Boolean(opts?.isStar);
      const kneeling = Boolean(opts?.kneeling);

      // Spotlight Halo under selected player on ice
      if (isStar) {
        ctx.save();
        const halo = ctx.createRadialGradient(x, y, 4, x, y, 22);
        halo.addColorStop(0, 'rgba(245, 158, 11, 0.38)');
        halo.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, 15.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Hockey Stick + Curved Blade
      const bx = x + Math.cos(stickAngle) * 16.5;
      const by = y + Math.sin(stickAngle) * 16.5;
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(stickAngle + 1.1) * 4, y + Math.sin(stickAngle + 1.1) * 4);
      ctx.lineTo(bx, by);
      ctx.stroke();

      // Taped blade tip
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(
        bx + Math.cos(stickAngle + 1.35) * 4.5,
        by + Math.sin(stickAngle + 1.35) * 4.5
      );
      ctx.stroke();

      // Ice drop shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y + 8.5, kneeling ? 13 : 9.5, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Skater Shoulders / Jersey Body
      ctx.fillStyle = kit.body;
      ctx.beginPath();
      if (kneeling) {
        ctx.roundRect(x - 12.5, y - 6.5, 25, 13, 6.5);
      } else {
        ctx.arc(x, y, 10, 0, Math.PI * 2);
      }
      ctx.fill();

      // Jersey Shoulder Trim Ring
      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Outer Crisp Edge so white road jerseys pop on white ice
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Jersey Number
      ctx.fillStyle = kit.text;
      ctx.font = '800 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot.template.number), x, y + 0.5);

      // Nameplate Tag for the highlighted card actor
      if (isStar) {
        const label = slot.template.lastName;
        ctx.font = '700 9px sans-serif';
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.beginPath();
        ctx.roundRect(x - tw / 2, y + 12.5, tw, 12.5, 4);
        ctx.fill();
        ctx.fillStyle = '#fde68a';
        ctx.fillText(label, x, y + 19);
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
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(x, y, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Goalie Leg Pads (wide butterfly split vs ready stance)
      const padSpan = butterfly ? 16.5 : 10.5;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = kit.trim === '#FFFFFF' ? kit.body : kit.trim;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(x - padSpan, y - 3, padSpan * 2, 6.5, 2.5);
      ctx.fill();
      ctx.stroke();

      // Goalie Stick / Active Poke-check
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x - 4, y + 3);
      ctx.lineTo(x + (poke > 0 ? 0 : 7), y + 8 + poke * 17);
      ctx.stroke();

      // Goalie Torso
      ctx.fillStyle = kit.body;
      ctx.beginPath();
      ctx.arc(x, y, 9.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = kit.trim;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(15,23,42,0.6)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = kit.text;
      ctx.font = '800 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(slot.template.number), x, y + 0.5);
    };

    const drawImpactRing = (x: number, y: number, color: string, r: number) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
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

      const attackerScores =
        mode === 'PLAYBACK' &&
        ((userAttacksTop && goalScoredBy === 'HOME') ||
          (!userAttacksTop && goalScoredBy === 'AWAY'));

      const lampAlpha =
        attackerScores && t > 0.72 ? Math.abs(Math.sin((t - 0.72) * 30)) * 0.7 : 0;

      const { pad, rw, rh, cx, goalY, foY } = drawRink(w, h, lampAlpha);
      const X = (nx: number) => pad + nx * rw;
      const Y = (ny: number) => pad + ny * rh;
      const side = playSide ?? faceoffSide;
      const isLeft = side === 'LEFT';
      const SX = (nx: number) => X(isLeft ? 1 - nx : nx);
      const SD = (dx: number) => (isLeft ? -dx : dx);

      // Gentle alive breathing sway for all skaters on ice
      const sw = (seed: number, amp = 2.2) => Math.sin(now * 0.004 + seed * 1.7) * amp;
      const cw = (seed: number, amp = 2.0) => Math.cos(now * 0.0036 + seed * 2.1) * amp;

      // Default positions for up to 6 Attackers (attPos[0] = primary attacker actor)
      // and 5 Defenders (defPos[0] = primary defender actor)
      const attPos: Array<{ x: number; y: number; stick: number; kneel?: boolean }> = [
        { x: X(0.32), y: Y(0.54), stick: 0.3 },
        { x: X(0.22), y: Y(0.46), stick: 0.2 },
        { x: X(0.52), y: Y(0.31), stick: -0.5 },
        { x: X(0.76), y: Y(0.48), stick: 2.6 },
        { x: X(0.34), y: Y(0.80), stick: -1.4 },
        { x: X(0.68), y: Y(0.78), stick: -1.6 },
      ];

      const defPos: Array<{ x: number; y: number; stick: number; kneel?: boolean }> = [
        { x: X(0.44), y: Y(0.38), stick: 1.6 },
        { x: X(0.57), y: Y(0.31), stick: 1.8 },
        { x: X(0.43), y: Y(0.29), stick: 1.4 },
        { x: X(0.30), y: Y(0.50), stick: 2.1 },
        { x: X(0.68), y: Y(0.52), stick: 1.1 },
      ];

      let gX = cx;
      let gY = goalY + 12;
      let gButterfly = false;
      let gPoke = 0;
      let pX = cx;
      let pY = Y(0.5);
      let shotTrailFrom: { x: number; y: number } | null = null;

      // =========================================================================
      // CHOREOGRAPHY FOR ALL 11 FULL-FORMATION SCENARIOS
      // =========================================================================
      if (playKind === 'WRIST_SLOT') {
        // 5v5: Passer [1] feeds Actor [0] cutting across high slot; [2] screens crease, [3] RW back-post, [4] Point D!
        const cut = easeOutCubic(Math.min(1, t / 0.52));
        attPos[1] = { x: X(0.18) + sw(1), y: Y(0.58) + cw(1), stick: -0.2 }; // Left boards passer
        attPos[0] = {
          x: lerp(X(0.34), X(0.50), cut) + sw(0, 1.2),
          y: lerp(Y(0.62), Y(0.45), cut),
          stick: t > 0.56 ? -1.55 : 0.35,
        };
        attPos[2] = { x: cx - 8 + sw(2), y: Y(0.28) + cw(2, 1.2), stick: 0.4 }; // Net-front screen
        attPos[3] = { x: X(0.78) + sw(3), y: Y(0.47) + cw(3), stick: 2.5 }; // Right wing threat
        attPos[4] = { x: X(0.62) + sw(4), y: Y(0.81) + cw(4, 1.2), stick: -1.6 }; // Blue-line D

        // All 5 defenders track the play!
        defPos[0] = { x: lerp(X(0.45), X(0.52), cut) + sw(5), y: lerp(Y(0.46), Y(0.39), cut), stick: 1.7 }; // Center chasing slot
        defPos[1] = { x: cx + 7 + sw(6, 1.2), y: Y(0.27), stick: 2.1 }; // Crease RD
        defPos[2] = { x: cx - 15 + sw(7, 1.2), y: Y(0.29), stick: 1.2 }; // Crease LD
        defPos[3] = { x: X(0.27) + sw(8), y: Y(0.53) + cw(8), stick: 2.3 }; // Wing covering boards
        defPos[4] = { x: X(0.69) + sw(9), y: Y(0.54) + cw(9), stick: 1.0 }; // Wing covering point/circle

        if (t < 0.24) {
          const pt = t / 0.24;
          pX = lerp(attPos[1].x + 6, attPos[0].x - 4, pt);
          pY = lerp(attPos[1].y - 3, attPos[0].y + 2, pt);
        } else if (t < 0.56) {
          pX = attPos[0].x + 6;
          pY = attPos[0].y - 7;
        } else {
          const st = Math.min(1, (t - 0.56) / 0.22);
          gButterfly = true;
          gX = attackerScores ? cx + 5 : cx - 4;
          shotTrailFrom = { x: attPos[0].x, y: attPos[0].y - 7 };
          pX = lerp(attPos[0].x + 4, attackerScores ? cx - 12 : gX, st);
          pY = lerp(attPos[0].y - 8, attackerScores ? goalY - 6 : gY + 3, st);
        }
      } else if (playKind === 'ONE_TIMER' || playKind === 'COMBO_PASS_ONETIMER') {
        // 5v4 Power-Play Umbrella (or 5v5): Point [4] -> Passer [1] -> Cross-ice saucer to Circle Actor [0]!
        attPos[4] = { x: cx + sw(4), y: Y(0.81) + cw(4, 1.2), stick: 2.2 }; // Umbrella Point
        attPos[1] = { x: SX(0.21) + sw(1), y: Y(0.47) + cw(1), stick: isLeft ? 2.6 : 0.1 }; // Weak-side circle QB
        attPos[0] = {
          x: lerp(SX(0.80), SX(0.76), Math.min(1, t / 0.5)) + sw(0, 1.2),
          y: lerp(Y(0.50), Y(0.44), Math.min(1, t / 0.5)),
          stick: t > 0.52 ? (isLeft ? -1.3 : -1.85) : isLeft ? 0.3 : 2.6,
        }; // Strong-side circle sniper
        attPos[2] = { x: cx + SD(-3) + sw(2), y: Y(0.27) + cw(2, 1.2), stick: 0.5 }; // Net-front screen
        attPos[3] = { x: cx + SD(-4) + sw(3), y: Y(0.53) + cw(3), stick: -1.5 }; // Slot bumper

        // 4-man PK Box (or 5th defender) shifting across!
        const boxShift = t > 0.24 ? easeOutCubic(Math.min(1, (t - 0.24) / 0.42)) * SD(18) : SD(-6);
        defPos[0] = { x: SX(0.41) + boxShift + sw(5, 1.2), y: Y(0.32), stick: 1.5 };
        defPos[1] = { x: SX(0.57) + boxShift * 0.85 + sw(6, 1.2), y: Y(0.32), stick: 1.6 };
        defPos[2] = { x: SX(0.39) + boxShift + sw(7, 1.2), y: Y(0.53), stick: 2.2 };
        defPos[3] = { x: SX(0.58) + boxShift * 0.9 + sw(8, 1.2), y: Y(0.53), stick: 0.9 };
        defPos[4] = { x: cx + sw(9), y: Y(0.67), stick: -1.5 };

        if (t < 0.2) {
          const pt1 = t / 0.2;
          pX = lerp(attPos[4].x, attPos[1].x + SD(7), pt1);
          pY = lerp(attPos[4].y - 6, attPos[1].y, pt1);
          gX = lerp(cx, cx + SD(-7), pt1);
        } else if (t < 0.5) {
          const pt2 = (t - 0.2) / 0.3;
          pX = lerp(attPos[1].x + SD(7), attPos[0].x + SD(-7), pt2);
          pY = lerp(attPos[1].y, attPos[0].y, pt2);
          gX = lerp(cx + SD(-7), cx + SD(1), pt2);
        } else {
          const st = Math.min(1, (t - 0.5) / 0.22);
          gButterfly = true;
          gX = lerp(cx + SD(1), attackerScores ? cx + SD(4) : cx + SD(10), st);
          shotTrailFrom = { x: attPos[0].x + SD(-6), y: attPos[0].y };
          pX = lerp(attPos[0].x + SD(-6), attackerScores ? cx + SD(12) : gX, st);
          pY = lerp(attPos[0].y - 4, attackerScores ? goalY - 6 : gY + 2, st);
        }
      } else if (playKind === 'POINT_DEFLECTION' || playKind === 'COMBO_POINT_TIP') {
        // 5v5 Full Zone Traffic: D-to-D pass along blue line -> bomb through traffic -> deflection in front of crease!
        const isPointTipCombo = playKind === 'COMBO_POINT_TIP' && Boolean(secondaryUserSlot);
        const actorIsD =
          activeUserSlot.assignedSlot === 'LD' || activeUserSlot.assignedSlot === 'RD';
        const dPasserIdx = 4;
        const dShooterIdx = isPointTipCombo ? 1 : actorIsD ? 0 : 3;
        const tipperIdx = isPointTipCombo ? 0 : actorIsD ? 2 : 0;
        const wing1Idx = isPointTipCombo ? 2 : 1;
        const wing2Idx = isPointTipCombo ? 3 : actorIsD ? 3 : 2;

        attPos[dPasserIdx] = { x: X(0.32) + sw(4), y: Y(0.81), stick: 0.1 };
        attPos[dShooterIdx] = {
          x: X(0.60) + sw(3, 1),
          y: Y(0.80),
          stick: t > 0.3 ? -1.65 : 2.9,
        };
        attPos[tipperIdx] = { x: cx + 2 + sw(0, 1.5), y: Y(0.31), stick: t > 0.52 ? -0.9 : 0.4 };
        attPos[wing1Idx] = { x: X(0.22) + sw(1), y: Y(0.50) + cw(1), stick: 0.3 };
        attPos[wing2Idx] = { x: X(0.79) + sw(2), y: Y(0.52) + cw(2), stick: 2.5 };

        // All 5 defenders: 2 battling at crease, 1 in slot, 2 rushing out to point!
        const rushOut = Math.min(1, t / 0.5) * 18;
        defPos[0] = { x: cx - 8 + sw(5, 1.3), y: Y(0.29), stick: 1.5 };
        defPos[1] = { x: cx + 12 + sw(6, 1.3), y: Y(0.28), stick: 2.0 };
        defPos[2] = { x: cx + 3 + sw(7), y: Y(0.47), stick: 1.6 };
        defPos[3] = { x: X(0.35) + sw(8), y: Y(0.66) + rushOut * 0.4, stick: -1.6 };
        defPos[4] = { x: X(0.58) + sw(9), y: Y(0.64) + rushOut, stick: -1.5 };

        const shooterPt = attPos[dShooterIdx];
        const tipPt = attPos[tipperIdx];

        if (t < 0.26) {
          const pt = t / 0.26;
          pX = lerp(attPos[dPasserIdx].x + 6, shooterPt.x - 5, pt);
          pY = lerp(attPos[dPasserIdx].y, shooterPt.y, pt);
        } else if (t < 0.52) {
          const st1 = (t - 0.26) / 0.26;
          shotTrailFrom = { x: shooterPt.x, y: shooterPt.y - 6 };
          pX = lerp(shooterPt.x, tipPt.x, st1);
          pY = lerp(shooterPt.y - 6, tipPt.y, st1);
        } else {
          const st2 = Math.min(1, (t - 0.52) / 0.22);
          gButterfly = true;
          if (st2 < 0.55) drawImpactRing(tipPt.x, tipPt.y, '#f59e0b', 7 + st2 * 18);
          pX = lerp(tipPt.x, attackerScores ? cx - 12 : cx + 1, st2);
          pY = lerp(tipPt.y, attackerScores ? goalY - 6 : gY + 3, st2);
        }
      } else if (playKind === 'CREASE_REBOUND' || playKind === 'COMBO_6V5_SIEGE') {
        // 5v5 Net-Front Scramble: Initial shot from right point [4], pad kick rebound, all front players crash the crease, Actor [0] buries rebound!
        const crash = easeOutCubic(Math.min(1, Math.max(0, (t - 0.22) / 0.36)));
        const rebSpotX = cx - 15;
        const rebSpotY = goalY + 31;

        attPos[4] = { x: X(0.71) + sw(4), y: Y(0.74), stick: t > 0.1 ? -1.9 : 2.5 }; // Point shooter
        attPos[3] = { x: X(0.32) + sw(3), y: Y(0.78), stick: -1.3 }; // Left point D
        attPos[0] = {
          x: lerp(X(0.28), rebSpotX - 3, crash),
          y: lerp(Y(0.50), rebSpotY + 6, crash),
          stick: t > 0.6 ? -1.3 : -0.4,
        }; // Rebound crasher!
        attPos[1] = { x: lerp(X(0.53), cx + 9, crash) + sw(1, 1), y: lerp(Y(0.36), Y(0.28), crash), stick: -1.7 };
        attPos[2] = { x: X(0.77) + sw(2), y: Y(0.47) + cw(2), stick: 2.5 };

        defPos[0] = { x: lerp(X(0.40), rebSpotX + 8, crash * 0.85), y: lerp(Y(0.33), rebSpotY - 3, crash * 0.85), stick: 1.9 };
        defPos[1] = { x: cx + 14 + sw(6, 1.2), y: Y(0.28), stick: 1.7 };
        defPos[2] = { x: cx + 2 + sw(7), y: Y(0.44), stick: 1.5 };
        defPos[3] = { x: X(0.26) + sw(8), y: Y(0.58), stick: 2.1 };
        defPos[4] = { x: X(0.66) + sw(9), y: Y(0.56), stick: -1.8 };

        if (t < 0.28) {
          const st1 = t / 0.28;
          shotTrailFrom = { x: attPos[4].x, y: attPos[4].y - 6 };
          pX = lerp(attPos[4].x, cx + 4, st1);
          pY = lerp(attPos[4].y - 6, gY + 3, st1);
        } else if (t < 0.58) {
          const rt = (t - 0.28) / 0.3;
          gButterfly = true;
          pX = lerp(cx + 4, rebSpotX, rt);
          pY = lerp(gY + 3, rebSpotY, rt);
        } else {
          const st2 = Math.min(1, (t - 0.58) / 0.2);
          gButterfly = true;
          gX = lerp(cx, attackerScores ? cx + 3 : cx - 10, st2);
          pX = lerp(rebSpotX, attackerScores ? cx - 12 : gX, st2);
          pY = lerp(rebSpotY, attackerScores ? goalY - 6 : gY + 2, st2);
        }
      } else if (playKind === 'BREAKAWAY' || playKind === 'COMBO_2ON1_RUSH') {
        // Full 5v5 Transition Rush: Actor [0] breaks in alone from blue line, 2 defenders sprint hard behind him, remaining teammates & opponents trail across the blue line!
        const rush = Math.min(1, t / 0.66);
        const deke = rush > 0.54 ? Math.sin((rush - 0.54) * 14) * 18 : 0;

        attPos[0] = {
          x: cx + deke,
          y: lerp(Y(0.84), goalY + 28, rush),
          stick: deke >= 0 ? 0.25 : -2.2,
        };
        // Trailing wave of 4 teammates entering across the blue line
        attPos[1] = { x: X(0.24) + sw(1), y: lerp(Y(0.95), Y(0.68), rush), stick: -1.4 };
        attPos[2] = { x: X(0.77) + sw(2), y: lerp(Y(0.96), Y(0.70), rush), stick: -1.7 };
        attPos[3] = { x: X(0.35) + sw(3), y: lerp(Y(0.99), Y(0.86), rush), stick: -1.5 };
        attPos[4] = { x: X(0.65) + sw(4), y: lerp(Y(0.99), Y(0.88), rush), stick: -1.5 };

        // 2 Chasing Defenders in full desperation backcheck + 3 trailing backcheckers!
        defPos[0] = { x: cx - 18, y: lerp(Y(0.91), Y(0.47), rush), stick: -1.3 };
        defPos[1] = { x: cx + 21, y: lerp(Y(0.93), Y(0.50), rush), stick: -1.8 };
        defPos[2] = { x: X(0.20), y: lerp(Y(0.97), Y(0.75), rush), stick: -1.5 };
        defPos[3] = { x: X(0.81), y: lerp(Y(0.97), Y(0.77), rush), stick: -1.6 };
        defPos[4] = { x: cx + 3, y: lerp(Y(0.99), Y(0.83), rush), stick: -1.5 };

        if (t < 0.66) {
          pX = attPos[0].x + deke * 0.35;
          pY = attPos[0].y - 10;
          gX = cx + deke * 0.45;
          if (!attackerScores && t > 0.52) gPoke = (t - 0.52) / 0.14;
        } else {
          const st = Math.min(1, (t - 0.66) / 0.18);
          gButterfly = true;
          if (attackerScores) {
            gX = cx - 8;
            pX = lerp(attPos[0].x, cx + 11, st);
            pY = lerp(attPos[0].y - 10, goalY - 6, st);
          } else {
            gPoke = 1;
            pX = lerp(attPos[0].x, X(0.16), st);
            pY = lerp(attPos[0].y - 10, Y(0.27), st);
          }
        }
      } else if (playKind === 'FACEOFF_PLAY') {
        // Authentic 5v5 Offensive-Zone Circle Faceoff (all 10 skaters lined up properly!)
        const isRight = faceoffSide === 'RIGHT';
        const dotX = isRight ? X(0.77) : X(0.23);
        const sign = isRight ? 1 : -1;
        const move = easeOutCubic(Math.min(1, Math.max(0, (t - 0.18) / 0.45)));

        // If user selected Center, Center wins draw & slides to slot while Wing shoots; otherwise Actor takes the set-play shot!
        const actorIsCenter = activeUserSlot.assignedSlot === 'C';
        const centerIdx = actorIsCenter ? 0 : 1;
        const shooterIdx = actorIsCenter ? 1 : 0;

        attPos[centerIdx] = {
          x: lerp(dotX, dotX - sign * 12, move),
          y: lerp(foY + 11, foY - 6, move),
          stick: -1.6,
        };
        attPos[shooterIdx] = {
          x: lerp(dotX - sign * 24, dotX - sign * 20, move),
          y: foY + 34,
          stick: t > 0.45 ? -1.65 : -0.6,
        };
        attPos[2] = {
          x: lerp(dotX - sign * 42, cx, move),
          y: lerp(foY + 4, Y(0.29), move),
          stick: -1.4,
        }; // Slot wing crashing net for screen!
        attPos[3] = { x: dotX + sign * 28, y: foY + 8, stick: 2.2 }; // Boards wing
        attPos[4] = { x: cx - sign * 35 + sw(4), y: Y(0.81), stick: -1.5 }; // Far blue-line D

        // 5 Defending players around faceoff circle & crease
        defPos[0] = { x: dotX, y: lerp(foY - 11, foY - 4, move), stick: 1.6 }; // Defending C
        defPos[1] = { x: lerp(dotX - sign * 22, dotX - sign * 19, move), y: lerp(foY - 16, foY + 12, move), stick: 1.5 }; // Rusher to shooter!
        defPos[2] = { x: cx + sign * 8, y: Y(0.28), stick: 1.8 }; // Crease D
        defPos[3] = { x: cx - sign * 16, y: Y(0.32), stick: 1.4 }; // Weak-side D
        defPos[4] = { x: dotX + sign * 26, y: foY - 12, stick: 1.9 }; // Boards W

        const shPt = attPos[shooterIdx];
        if (t < 0.18) {
          pX = dotX;
          pY = foY;
        } else if (t < 0.44) {
          const pt = (t - 0.18) / 0.26;
          pX = lerp(dotX, shPt.x, pt);
          pY = lerp(foY, shPt.y - 7, pt);
        } else {
          const st = Math.min(1, (t - 0.44) / 0.24);
          gButterfly = true;
          shotTrailFrom = { x: shPt.x, y: shPt.y - 7 };
          pX = lerp(shPt.x, attackerScores ? cx - sign * 10 : cx, st);
          pY = lerp(shPt.y - 7, attackerScores ? goalY - 6 : gY + 3, st);
        }
      } else if (playKind === 'SHOT_BLOCK') {
        // 5v5 in OUR Defensive Zone: AI 5-man unit sets up point/high-slot slapshot [0], OUR Actor (defPos[0]) steps into lane and drops to knee!
        const slide = easeOutCubic(Math.min(1, t / 0.42));
        attPos[1] = { x: SX(0.22) + sw(1), y: Y(0.55), stick: isLeft ? 2.8 : -0.2 }; // AI passer on weak wing
        attPos[0] = { x: SX(0.58), y: Y(0.71), stick: t > 0.38 ? -1.6 : isLeft ? 0.4 : 2.5 }; // AI cannon shooter
        attPos[2] = { x: cx + SD(-10) + sw(2), y: Y(0.30), stick: 0.4 };
        attPos[3] = { x: SX(0.78) + sw(3), y: Y(0.52), stick: isLeft ? 0.3 : 2.5 };
        attPos[4] = { x: SX(0.33) + sw(4), y: Y(0.80), stick: -1.4 };

        // Our 5 defenders: defPos[0] is our chosen blocker!
        defPos[0] = {
          x: lerp(SX(0.46), SX(0.55), slide),
          y: lerp(Y(0.48), Y(0.45), slide),
          stick: isLeft ? 3.0 : 0.1,
          kneel: t > 0.35,
        };
        defPos[1] = { x: cx + SD(10) + sw(6, 1.2), y: Y(0.28), stick: 1.8 };
        defPos[2] = { x: cx + SD(-14) + sw(7, 1.2), y: Y(0.29), stick: 1.3 };
        defPos[3] = { x: SX(0.29) + sw(8), y: Y(0.52), stick: 2.2 };
        defPos[4] = { x: SX(0.68) + sw(9), y: Y(0.53), stick: 1.0 };

        if (t < 0.22) {
          const pt = t / 0.22;
          pX = lerp(attPos[1].x + SD(6), attPos[0].x + SD(-5), pt);
          pY = lerp(attPos[1].y, attPos[0].y, pt);
        } else if (t < 0.38) {
          pX = attPos[0].x + SD(-2);
          pY = attPos[0].y - 8;
        } else if (userWonDuel) {
          // Blocked cleanly off shin pads to teammate defPos[3]!
          if (t < 0.54) {
            const st = (t - 0.38) / 0.16;
            shotTrailFrom = { x: attPos[0].x, y: attPos[0].y - 8 };
            pX = lerp(attPos[0].x, defPos[0].x, st);
            pY = lerp(attPos[0].y - 8, defPos[0].y + 2, st);
          } else {
            const bt = Math.min(1, (t - 0.54) / 0.3);
            if (!hitPlayed && mode === 'PLAYBACK') {
              hitPlayed = true;
              audio.playBoardHit(false);
            }
            if (bt < 0.55) drawImpactRing(defPos[0].x, defPos[0].y, '#38bdf8', 8 + bt * 22);
            pX = lerp(defPos[0].x, defPos[3].x + SD(-8), bt);
            pY = lerp(defPos[0].y, defPos[3].y + 12, bt);
          }
        } else {
          // Shot slips past the kneeling block toward our net!
          const st = Math.min(1, (t - 0.38) / 0.28);
          gButterfly = true;
          shotTrailFrom = { x: attPos[0].x, y: attPos[0].y - 8 };
          pX = lerp(attPos[0].x, attackerScores ? cx + SD(11) : cx, st);
          pY = lerp(attPos[0].y - 8, attackerScores ? goalY - 6 : gY + 3, st);
        }
      } else if (playKind === 'BOARD_HIT') {
        // 5v5 Forecheck / Defensive Board Crunch: Opponent carrier [0] along side boards gets leveled by our Actor (defPos[0]), teammate scoops loose puck!
        const charge = easeOutCubic(Math.min(1, t / 0.48));
        const boardX = SX(0.88);
        const hitY = Y(0.50);

        attPos[0] = {
          x: boardX + SD(t > 0.48 && userWonDuel ? -1 : -7),
          y: hitY + (t > 0.48 && userWonDuel ? -4 : 0),
          stick: isLeft ? 1.2 : 1.9,
        }; // Opponent puck carrier on boards
        attPos[1] = { x: SX(0.62) + sw(1), y: Y(0.66), stick: -1.6 };
        attPos[2] = { x: SX(0.45) + sw(2), y: Y(0.42), stick: 0.4 };
        attPos[3] = { x: SX(0.24) + sw(3), y: Y(0.54), stick: 0.2 };
        attPos[4] = { x: SX(0.36) + sw(4), y: Y(0.80), stick: -1.4 };

        // Our 5 skaters: defPos[0] delivers the crushing bodycheck!
        defPos[0] = {
          x: lerp(SX(0.62), boardX + SD(-11), charge),
          y: lerp(Y(0.58), hitY + 3, charge),
          stick: isLeft ? -2.8 : -0.3,
        };
        defPos[1] = { x: cx + SD(-10) + sw(6), y: Y(0.30), stick: 1.6 };
        defPos[2] = { x: cx + SD(10) + sw(7), y: Y(0.30), stick: 1.7 };
        defPos[3] = { x: lerp(SX(0.56), SX(0.66), Math.min(1, Math.max(0, (t - 0.4) / 0.35))), y: Y(0.50), stick: 0.5 }; // Support teammate scooping puck!
        defPos[4] = { x: SX(0.30) + sw(9), y: Y(0.48), stick: 1.9 };

        if (t < 0.48) {
          pX = attPos[0].x + SD(-5);
          pY = attPos[0].y + 6;
        } else {
          const pt = Math.min(1, (t - 0.48) / 0.35);
          if (userWonDuel) {
            if (!hitPlayed && mode === 'PLAYBACK') {
              hitPlayed = true;
              audio.playBoardHit(true);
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
            if (pt < 0.55) drawImpactRing(boardX + SD(-4), hitY, '#f59e0b', 9 + pt * 25);
            pX = lerp(boardX + SD(-9), defPos[3].x, pt);
            pY = lerp(hitY, defPos[3].y + 8, pt);
          } else {
            // Opponent slips check and passes to slot shooter attPos[2]!
            if (pt < 0.45) {
              const p1 = pt / 0.45;
              pX = lerp(attPos[0].x + SD(-6), attPos[2].x, p1);
              pY = lerp(attPos[0].y, attPos[2].y, p1);
            } else {
              const p2 = (pt - 0.45) / 0.55;
              gButterfly = true;
              pX = lerp(attPos[2].x, attackerScores ? cx + SD(-10) : cx, p2);
              pY = lerp(attPos[2].y - 6, attackerScores ? goalY - 6 : gY + 3, p2);
            }
          }
        }
      } else if (playKind === 'POKE_DEFENSE' || playKind === 'COMBO_DEFEND_2ON1') {
        // 5v5 Zone-Entry 1-on-1 Deke vs Defensive Gap & Stick Poke-Check!
        const entry = Math.min(1, t / 0.52);
        attPos[0] = {
          x: cx + Math.sin(entry * 7) * 14,
          y: lerp(Y(0.84), Y(0.48), entry),
          stick: -1.4,
        }; // AI star rushing middle
        attPos[1] = { x: X(0.22) + sw(1), y: lerp(Y(0.88), Y(0.54), entry), stick: -1.3 };
        attPos[2] = { x: X(0.79) + sw(2), y: lerp(Y(0.89), Y(0.55), entry), stick: -1.8 };
        attPos[3] = { x: X(0.35) + sw(3), y: Y(0.85), stick: -1.5 };
        attPos[4] = { x: X(0.66) + sw(4), y: Y(0.85), stick: -1.5 };

        // Our 5 defenders skating backward maintaining defensive gap
        defPos[0] = {
          x: lerp(cx - 4, cx + 2, entry),
          y: lerp(Y(0.60), Y(0.38), entry),
          stick: t > 0.46 && userWonDuel ? 1.55 : 1.9,
        };
        defPos[1] = { x: cx + 18 + sw(6, 1), y: lerp(Y(0.56), Y(0.33), entry), stick: 1.7 };
        defPos[2] = { x: X(0.25) + sw(7), y: lerp(Y(0.65), Y(0.45), entry), stick: 1.8 };
        defPos[3] = { x: X(0.75) + sw(8), y: lerp(Y(0.65), Y(0.46), entry), stick: 1.3 };
        defPos[4] = { x: cx - 18 + sw(9), y: lerp(Y(0.72), Y(0.52), entry), stick: 1.5 };

        if (t < 0.5) {
          pX = attPos[0].x + 3;
          pY = attPos[0].y - 9;
        } else if (userWonDuel) {
          const pt = Math.min(1, (t - 0.5) / 0.34);
          if (pt < 0.5) drawImpactRing(defPos[0].x, defPos[0].y + 10, '#10b981', 7 + pt * 18);
          pX = lerp(attPos[0].x, X(0.16), pt);
          pY = lerp(attPos[0].y - 9, Y(0.68), pt);
        } else {
          const st = Math.min(1, (t - 0.5) / 0.25);
          gButterfly = true;
          shotTrailFrom = { x: attPos[0].x, y: attPos[0].y - 9 };
          pX = lerp(attPos[0].x, attackerScores ? cx + 11 : cx, st);
          pY = lerp(attPos[0].y - 9, attackerScores ? goalY - 6 : gY + 3, st);
        }
      } else if (playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS') {
        // 4v5 Penalty Kill! 5 AI attackers in PP umbrella vs OUR 4 PK defenders in box + OUR Goalie making desperate post-to-post save!
        attPos[4] = { x: cx + sw(4), y: Y(0.81), stick: 1.6 };
        attPos[1] = { x: X(0.20) + sw(1), y: Y(0.46), stick: 0.2 }; // Left circle passer
        attPos[0] = { x: X(0.78) + sw(0, 1), y: Y(0.42), stick: t > 0.52 ? -1.9 : 2.6 }; // Back-door AI sniper!
        attPos[2] = { x: cx - 5 + sw(2), y: Y(0.28), stick: 0.4 };
        attPos[3] = { x: cx + 4 + sw(3), y: Y(0.52), stick: -1.5 };

        // Our 4 Penalty Killers in tight diamond/box
        const shift = t > 0.22 ? easeOutCubic(Math.min(1, (t - 0.22) / 0.4)) * 14 : -5;
        defPos[0] = { x: X(0.42) + shift, y: Y(0.32), stick: 1.5 };
        defPos[1] = { x: X(0.58) + shift, y: Y(0.32), stick: 1.7 };
        defPos[2] = { x: X(0.40) + shift, y: Y(0.52), stick: 2.1 };
        defPos[3] = { x: X(0.59) + shift, y: Y(0.52), stick: 1.0 };

        if (t < 0.22) {
          pX = attPos[1].x + 7;
          pY = attPos[1].y;
          gX = cx - 8;
        } else if (t < 0.52) {
          const pt = (t - 0.22) / 0.3;
          pX = lerp(attPos[1].x + 7, attPos[0].x - 7, pt);
          pY = lerp(attPos[1].y, attPos[0].y, pt);
          gX = lerp(cx - 8, cx + 1, pt);
        } else {
          const st = Math.min(1, (t - 0.52) / 0.22);
          gButterfly = true;
          shotTrailFrom = { x: attPos[0].x - 6, y: attPos[0].y };
          if (userWonDuel) {
            // Desperation lateral push right across the crease to rob the one-timer!
            gX = lerp(cx + 1, cx + 11, easeOutCubic(st));
            pX = lerp(attPos[0].x - 6, gX, st);
            pY = lerp(attPos[0].y - 4, gY + 2, st);
            if (st > 0.85) drawImpactRing(gX, gY, '#38bdf8', 15);
          } else {
            gX = lerp(cx + 1, cx + 4, st);
            pX = lerp(attPos[0].x - 6, cx + 12, st);
            pY = lerp(attPos[0].y - 4, goalY - 6, st);
          }
        }
      } else {
        // SHOOTOUT_ATTEMPT / PENALTY_SHOT_LIVE: Official 1-on-0 Penalty Shot
        const rush = Math.min(1, t / 0.64);
        const deke = rush > 0.5 ? Math.sin((rush - 0.5) * 14) * 18 : 0;
        attPos[0] = {
          x: cx + deke,
          y: lerp(Y(0.88), goalY + 28, rush),
          stick: deke >= 0 ? 0.25 : -2.2,
        };
        if (t < 0.64) {
          pX = attPos[0].x + deke * 0.35;
          pY = attPos[0].y - 10;
          gX = cx + deke * 0.45;
          if (!attackerScores && !hitPost && t > 0.52) gPoke = (t - 0.52) / 0.12;
        } else {
          const st = Math.min(1, (t - 0.64) / 0.14);
          gButterfly = true;
          if (attackerScores) {
            gX = cx - 7;
            pX = lerp(attPos[0].x, cx + 11, st);
            pY = lerp(attPos[0].y - 10, goalY - 6, st);
          } else if (hitPost) {
            gX = cx - 5;
            if (t < 0.74) {
              const pt = (t - 0.64) / 0.1;
              pX = lerp(attPos[0].x, cx + 18, pt);
              pY = lerp(attPos[0].y - 10, goalY, pt);
            } else {
              const rt = Math.min(1, (t - 0.74) / 0.2);
              pX = lerp(cx + 18, X(0.84), rt);
              pY = lerp(goalY, Y(0.24), rt);
            }
          } else {
            gPoke = 1;
            pX = lerp(attPos[0].x, X(0.16), st);
            pY = lerp(attPos[0].y - 10, Y(0.27), st);
          }
        }
      }

      // Trigger stick slap sound once at moment of shot in PLAYBACK
      if (mode === 'PLAYBACK' && t > 0.46 && !slapPlayed) {
        slapPlayed = true;
        audio.playStickSlap(
          playKind === 'ONE_TIMER' || playKind === 'POINT_DEFLECTION' ? 'slap' : 'wrist'
        );
      }

      // Trigger Goal Horn / Save Whistle & Banner at climax of PLAYBACK
      if (mode === 'PLAYBACK' && t > 0.75 && !outcomeTriggered) {
        outcomeTriggered = true;
        outcomeTriggerRef.current?.();
        if (goalScoredBy === 'HOME') {
          const scorerSlot =
            isAttackSkaterCombo && secondaryUserSlot ? secondaryUserSlot : activeUserSlot;
          audio.playGoalHorn(userGoalHornId, { withCrowd: true });
          setResultOverlay({
            text: `GÓÓÓL! #${scorerSlot.template.number} ${scorerSlot.template.lastName}!`,
            tone: 'GOAL_USER',
          });
        } else if (goalScoredBy === 'AWAY') {
          audio.playGoalHorn(aiTeam.clubId ?? aiTeam.shortCode, { withCrowd: true, isAway: true });
          setResultOverlay({
            text: `GÓL SOUPEŘE (${aiTeam.shortCode})!`,
            tone: 'GOAL_AI',
          });
        } else if (hitPost && (context === 'USER_ATTACK' || playKind === 'SHOOTOUT_ATTEMPT')) {
          audio.playPostPing();
          setResultOverlay({
            text: `TYČKA! Zazvonila branková konstrukce!`,
            tone: 'SAVE',
          });
        } else if (context !== 'USER_ATTACK' && userWonDuel) {
          if (playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS' || playKind === 'COMBO_DEFEND_2ON1') {
            audio.playGoalieSave();
          } else {
            audio.playConfirm();
          }
          setResultOverlay({
            text:
              playKind === 'COMBO_DEFEND_2ON1' || playKind === 'COMBO_PK_CREASE_CRISIS'
                ? `UBRÁNĚNO (KOMBO)! ${activeUserSlot.template.lastName} & ${userTeam.goalie.template.lastName}!`
                : playKind === 'SHOT_BLOCK'
                ? `ZBLOKOVÁNO! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`
                : playKind === 'BOARD_HIT'
                ? `DRTIVÝ HIT! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`
                : playKind === 'GOALIE_PK_STAND'
                ? `ZÁZRAČNÝ ZÁKROK! ${userTeam.goalie.template.lastName}!`
                : `UBRÁNĚNO! #${activeUserSlot.template.number} ${activeUserSlot.template.lastName}!`,
            tone: 'DEF_WIN',
          });
        } else {
          audio.playGoalieSave();
          setResultOverlay({
            text: `ZÁKROK BRANKÁŘE (${topNetGoalie.template.lastName})!`,
            tone: 'SAVE',
          });
        }
      }

      if (mode === 'PLAYBACK' && t >= 1 && !completionScheduled) {
        completionScheduled = true;
        completionTimer = window.setTimeout(() => {
          completeCallbackRef.current?.();
        }, 1650);
      }

      // Draw Tactical Preview Trajectory Arrows in PREVIEW mode!
      if (mode === 'PREVIEW') {
        if (userAttacksTop) {
          if (playKind === 'ONE_TIMER' || playKind === 'COMBO_PASS_ONETIMER') {
            drawTacticalArrow(attPos[1].x + SD(8), attPos[1].y, attPos[0].x + SD(-8), attPos[0].y, 'rgba(245, 158, 11, 0.85)');
            drawTacticalArrow(attPos[0].x + SD(-4), attPos[0].y - 8, cx + SD(10), goalY + 2, 'rgba(239, 68, 68, 0.85)');
          } else if (playKind === 'POINT_DEFLECTION' || playKind === 'COMBO_POINT_TIP') {
            const isPointTipCombo = playKind === 'COMBO_POINT_TIP' && Boolean(secondaryUserSlot);
            const actorIsD =
              activeUserSlot.assignedSlot === 'LD' || activeUserSlot.assignedSlot === 'RD';
            const sh = attPos[isPointTipCombo ? 1 : actorIsD ? 0 : 3];
            const tp = attPos[isPointTipCombo ? 0 : actorIsD ? 2 : 0];
            drawTacticalArrow(sh.x, sh.y - 10, tp.x, tp.y + 6, 'rgba(245, 158, 11, 0.85)');
            drawTacticalArrow(tp.x, tp.y - 6, cx - 10, goalY + 2, 'rgba(239, 68, 68, 0.85)');
          } else {
            drawTacticalArrow(attPos[0].x, attPos[0].y - 12, cx, goalY + 6, 'rgba(245, 158, 11, 0.85)');
          }
        } else if (playKind === 'GOALIE_PK_STAND' || playKind === 'COMBO_PK_CREASE_CRISIS') {
          drawTacticalArrow(attPos[1].x + 8, attPos[1].y, attPos[0].x - 8, attPos[0].y, 'rgba(239, 68, 68, 0.75)');
          drawTacticalArrow(cx - 8, gY + 4, cx + 11, gY + 4, 'rgba(56, 189, 248, 0.9)');
        } else {
          drawTacticalArrow(defPos[0].x, defPos[0].y, attPos[0].x, attPos[0].y, 'rgba(56, 189, 248, 0.88)');
        }
      }

      // Draw Shot Speed Trail
      if (shotTrailFrom && mode === 'PLAYBACK') {
        ctx.save();
        const trailGrad = ctx.createLinearGradient(shotTrailFrom.x, shotTrailFrom.y, pX, pY);
        trailGrad.addColorStop(0, 'rgba(251, 191, 36, 0)');
        trailGrad.addColorStop(1, attackerScores ? 'rgba(251, 191, 36, 0.85)' : 'rgba(56, 189, 248, 0.8)');
        ctx.strokeStyle = trailGrad;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(shotTrailFrom.x, shotTrailFrom.y);
        ctx.lineTo(pX, pY);
        ctx.stroke();
        ctx.restore();
      }

      // 1. Render Top-Net Goalie (hidden if empty net!)
      if (!defGoaliePulled) {
        drawGoalie(gX, gY, topNetGoalie, defKit, {
          butterfly: gButterfly,
          pokeProgress: gPoke,
          isStar:
            topNetGoalie.template.id === activeUserSlot.template.id ||
            topNetGoalie.template.id === secondaryUserSlot?.template.id,
        });
      }

      if (hitPost && mode === 'PLAYBACK' && t > 0.7 && t < 0.94) {
        drawImpactRing(cx + 19, goalY, '#fbbf24', 7 + (t - 0.7) * 58);
      }

      // 2. Render All Defending Skaters on Ice (4 on PK, 5 on Even Strength)
      for (let i = 0; i < defCountOnIce; i++) {
        const slot = defOrdered[i];
        const pt = defPos[i];
        if (!slot || !pt) continue;
        drawSkater(pt.x, pt.y, slot, defKit, pt.stick, {
          isStar:
            !userAttacksTop &&
            (slot.template.id === activeUserSlot.template.id ||
              slot.template.id === secondaryUserSlot?.template.id),
          kneeling: pt.kneel,
        });
      }

      // 3. Render All Attacking Skaters on Ice (6 on 6v5, 5 on 5v5/5v4, 1 on Shootout)
      for (let i = 0; i < attCountOnIce; i++) {
        const slot = attOrdered[i];
        const pt = attPos[i];
        if (!slot || !pt) continue;
        drawSkater(pt.x, pt.y, slot, attKit, pt.stick, {
          isStar:
            userAttacksTop &&
            (slot.template.id === activeUserSlot.template.id ||
              slot.template.id === secondaryUserSlot?.template.id),
          kneeling: pt.kneel,
        });
      }

      // 4. Render Puck
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(pX, pY, 3.8, 0, Math.PI * 2);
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
    activeUserSlot,
    secondaryUserSlot,
    activeOpponentSlot,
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
      className="relative w-full h-[236px] rounded-2xl overflow-hidden border border-[var(--border-strong)] bg-slate-950 shadow-inner select-none"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Top Formation & Mode Pill */}
      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-slate-950/85 border border-white/15 text-[10px] font-mono-num font-bold text-slate-200">
          {formationTag} · {userLine.lineNumber}. LAJNA
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-mono-num font-extrabold border ${
            mode === 'PREVIEW'
              ? 'bg-amber-500/25 border-amber-400/60 text-amber-200'
              : 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
          }`}
        >
          {mode === 'PREVIEW' ? 'TAKTICKÝ NÁHLED' : '2D AKCE ŽIVĚ'}
        </span>
      </div>

      {/* Outcome Celebration Banner */}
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
