import React, { useEffect, useRef } from 'react';
import { audio } from '../../audio/audioEngine';
import {
  BENCH_DOORS,
  BLUE_LINE_X,
  CREASE_RADIUS,
  FACEOFF_SPOTS,
  GOAL_DEPTH,
  GOAL_HALF_WIDTH,
  GOAL_LINE_X,
  RINK_CORNER_R,
  RINK_HALF_LEN,
  RINK_HALF_WID,
  SimGoalieEntity,
  SimSkaterEntity,
  clamp,
} from '../../engine/sim2d/rinkPhysics';
import { Continuous2DMatchEngine, SimAudioCue } from '../../engine/sim2d/hockeyAiFsm';
import { resolveMatchJerseys, JerseyPalette } from './Match2DRinkCanvas';

export interface FullRink2DCanvasProps {
  engine: Continuous2DMatchEngine;
  speedMultiplier: 1 | 2 | 4;
  isPaused: boolean;
  aiAutoLocked: boolean;
  highlightedOptionId: string | null;
  boostArmed: boolean;
  userGoalHornId: string;
  onEngineSync: () => void;
}

interface CameraState {
  x: number;
  y: number;
  zoom: number;
  screenFocusYRatio: number;
}

export const FullRink2DCanvas: React.FC<FullRink2DCanvasProps> = ({
  engine,
  speedMultiplier,
  isPaused,
  aiAutoLocked,
  highlightedOptionId,
  boostArmed,
  userGoalHornId,
  onEngineSync,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const livePropsRef = useRef({
    speedMultiplier,
    isPaused,
    aiAutoLocked,
    highlightedOptionId,
    boostArmed,
    userGoalHornId,
    onEngineSync,
  });
  livePropsRef.current = {
    speedMultiplier,
    isPaused,
    aiAutoLocked,
    highlightedOptionId,
    boostArmed,
    userGoalHornId,
    onEngineSync,
  };

  const cameraRef = useRef<CameraState>({
    x: 0,
    y: 0,
    zoom: 1.04,
    screenFocusYRatio: 0.5,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { homeKit, awayKit } = resolveMatchJerseys(
      engine.homeTeam.primaryColor,
      engine.homeTeam.secondaryColor,
      engine.awayTeam.primaryColor,
      engine.awayTeam.secondaryColor
    );

    let lastTime = performance.now();
    let uiSyncAccumSec = 0;
    let prevPhase = engine.phase;
    let prevSitId = engine.activeSituation?.id ?? null;
    let prevEventCount = engine.events.length;
    let rafId = 0;

    const playAudioCue = (cue: SimAudioCue, hornId: string) => {
      switch (cue.type) {
        case 'WHISTLE':
          audio.playWhistle(cue.style);
          break;
        case 'SLAP':
          audio.playStickSlap(cue.power);
          break;
        case 'HIT':
          audio.playBoardHit(cue.heavy);
          break;
        case 'POST':
          audio.playPostPing();
          break;
        case 'SAVE':
          audio.playGoalieSave();
          break;
        case 'GOAL_HORN':
          audio.playGoalHorn(cue.side === 'HOME' ? hornId : engine.awayTeam.clubId, {
            withCrowd: true,
            isAway: cue.side === 'AWAY',
          });
          break;
        case 'BUZZER':
          audio.playPeriodBuzzer();
          break;
      }
    };

    const drawRoundedRinkPath = (
      c: CanvasRenderingContext2D,
      halfLen: number,
      halfWid: number,
      cornerR: number
    ) => {
      const r = Math.min(cornerR, halfLen, halfWid);
      c.beginPath();
      c.moveTo(-halfLen + r, -halfWid);
      c.lineTo(halfLen - r, -halfWid);
      c.arcTo(halfLen, -halfWid, halfLen, -halfWid + r, r);
      c.lineTo(halfLen, halfWid - r);
      c.arcTo(halfLen, halfWid, halfLen - r, halfWid, r);
      c.lineTo(-halfLen + r, halfWid);
      c.arcTo(-halfLen, halfWid, -halfLen, halfWid - r, r);
      c.lineTo(-halfLen, -halfWid + r);
      c.arcTo(-halfLen, -halfWid, -halfLen + r, -halfWid, r);
      c.closePath();
    };

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const props = livePropsRef.current;

      // 1. Step continuous 2D physics & AI state machine!
      if (!props.isPaused) {
        const simMult =
          engine.phase === 'SITUATION_SLOWMO' ||
          engine.phase === 'SITUATION_EXECUTION' ||
          engine.phase === 'GOAL_CELEBRATION' ||
          engine.phase === 'SHOOTOUT_SKATING'
            ? 1.0
            : engine.phase === 'STOPPAGE_WHISTLE' || engine.phase === 'FACEOFF_SETUP'
            ? Math.min(1.35, props.speedMultiplier)
            : props.speedMultiplier;
        engine.step(rawDt * simMult, props.aiAutoLocked);
      }

      // 2. Drain & trigger spatial arena audio cues
      const cues = engine.drainAudioCues();
      for (const cue of cues) {
        playAudioCue(cue, props.userGoalHornId);
      }

      // 3. Sync React HUD on phase transitions, lead-in completion, new events, or 6 Hz clock/stamina refresh
      uiSyncAccumSec += rawDt;
      const sitId = engine.activeSituation?.id ?? null;
      const leadInDone = engine.phase === 'SITUATION_SLOWMO' && engine.situationLeadInSec <= 0;
      if (
        engine.phase !== prevPhase ||
        sitId !== prevSitId ||
        engine.events.length !== prevEventCount ||
        (leadInDone && uiSyncAccumSec >= 0.04) ||
        uiSyncAccumSec >= 0.16
      ) {
        prevPhase = engine.phase;
        prevSitId = sitId;
        prevEventCount = engine.events.length;
        uiSyncAccumSec = 0;
        props.onEngineSync();
      }

      // 4. Resize canvas & determine responsive orientation
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, rect.width);
      const h = Math.max(220, rect.height);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Portrait screens rotate rink 90° CCW so HOME (-X) is at BOTTOM and attacks UP (+X)!
      const isVertical = h > w * 1.02;

      // 5. Dynamic Broadcast Camera Controller (smooth spring-damper follow + Bullet-Time zoom!)
      const cam = cameraRef.current;
      let targetCamX = clamp(engine.puck.x * 0.42, -13.5, 13.5);
      let targetCamY = clamp(engine.puck.y * 0.28, -4.5, 4.5);
      let targetZoom = isVertical ? 1.08 : 1.06;
      let targetFocusYRatio = 0.5;

      if (engine.phase === 'SITUATION_SLOWMO' && engine.activeSituation && !props.aiAutoLocked) {
        targetCamX = engine.activeSituation.cameraFocus.x;
        targetCamY = engine.activeSituation.cameraFocus.y;
        targetZoom = isVertical
          ? engine.activeSituation.cameraFocus.zoom * 0.92
          : engine.activeSituation.cameraFocus.zoom;
        targetFocusYRatio = 0.5;
      } else if (engine.phase === 'SITUATION_EXECUTION') {
        const netX = engine.puck.x >= 0 ? GOAL_LINE_X : -GOAL_LINE_X;
        targetCamX = clamp((engine.puck.x + netX) * 0.48, -21.5, 21.5);
        targetCamY = clamp(engine.puck.y * 0.45, -6.5, 6.5);
        targetZoom = isVertical ? 1.68 : 1.78;
        targetFocusYRatio = 0.5;
      } else if (engine.phase === 'GOAL_CELEBRATION') {
        targetCamX = clamp(engine.puck.x * 0.65, -20, 20);
        targetCamY = -2.5;
        targetZoom = 1.68;
      } else if (engine.phase === 'STOPPAGE_WHISTLE' || engine.phase === 'FACEOFF_SETUP') {
        const sp = FACEOFF_SPOTS[engine.activeFaceoffSpot];
        targetCamX = clamp(sp.x * 0.58, -16, 16);
        targetCamY = clamp(sp.y * 0.42, -5.5, 5.5);
        targetZoom = 1.20;
      } else if (engine.phase === 'SHOOTOUT_SKATING' || engine.phase === 'SHOOTOUT_READY') {
        targetCamX = clamp(engine.puck.x * 0.72, -19, 19);
        targetCamY = clamp(engine.puck.y * 0.45, -5, 5);
        targetZoom = engine.phase === 'SHOOTOUT_SKATING' ? 1.52 : 1.08;
        targetFocusYRatio = engine.phase === 'SHOOTOUT_READY' ? 0.36 : 0.46;
      } else if (Math.abs(engine.puck.x) > BLUE_LINE_X + 2) {
        targetZoom = isVertical ? 1.15 : 1.14;
      }

      const camLerp =
        engine.phase === 'SITUATION_SLOWMO'
          ? 1 - Math.pow(0.0003, rawDt)
          : 1 - Math.pow(0.0018, rawDt);
      cam.x += (targetCamX - cam.x) * camLerp;
      cam.y += (targetCamY - cam.y) * camLerp;
      cam.zoom += (targetZoom - cam.zoom) * camLerp;
      cam.screenFocusYRatio += (targetFocusYRatio - cam.screenFocusYRatio) * camLerp;

      // Base scale fitting full 60×30 m rink + board margin
      const rinkSpanW = isVertical ? RINK_HALF_WID * 2 + 3.8 : RINK_HALF_LEN * 2 + 4.4;
      const rinkSpanH = isVertical ? RINK_HALF_LEN * 2 + 4.4 : RINK_HALF_WID * 2 + 3.8;
      const basePpm = Math.min(w / rinkSpanW, h / rinkSpanH);
      const ppm = basePpm * cam.zoom;

      const shakeX =
        engine.cameraShake > 0 ? (Math.random() - 0.5) * engine.cameraShake * 14 : 0;
      const shakeY =
        engine.cameraShake > 0 ? (Math.random() - 0.5) * engine.cameraShake * 14 : 0;

      // Clear Arena Background
      const arenaGrad = ctx.createRadialGradient(
        w * 0.5,
        h * cam.screenFocusYRatio,
        40,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.85
      );
      arenaGrad.addColorStop(0, '#0f172a');
      arenaGrad.addColorStop(1, '#030712');
      ctx.fillStyle = arenaGrad;
      ctx.fillRect(0, 0, w, h);

      // Helper to convert World (wx, wy) -> Screen (sx, sy) for upright text labels!
      const worldToScreen = (wx: number, wy: number): { sx: number; sy: number } => {
        const dx = wx - cam.x;
        const dy = wy - cam.y;
        const vx = isVertical ? dy : dx;
        const vy = isVertical ? -dx : dy;
        return {
          sx: w * 0.5 + shakeX + vx * ppm,
          sy: h * cam.screenFocusYRatio + shakeY + vy * ppm,
        };
      };

      // ================= ENTER WORLD CAMERA TRANSFORM =================
      ctx.save();
      ctx.translate(w * 0.5 + shakeX, h * cam.screenFocusYRatio + shakeY);
      ctx.scale(ppm, ppm);
      if (isVertical) {
        ctx.rotate(-Math.PI / 2);
      }
      ctx.translate(-cam.x, -cam.y);

      // A. Outer Board Shadow & Bench Boxes
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
      ctx.shadowBlur = 24;
      drawRoundedRinkPath(ctx, RINK_HALF_LEN + 0.55, RINK_HALF_WID + 0.55, RINK_CORNER_R + 0.55);
      ctx.fillStyle = '#1e293b';
      ctx.fill();
      ctx.restore();

      // Home & Away Bench Visual Strips along y = -RINK_HALF_WID
      ctx.fillStyle = homeKit.body;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(-10.5, -RINK_HALF_WID - 1.05, 8.8, 0.65);
      ctx.fillStyle = awayKit.body;
      ctx.fillRect(1.7, -RINK_HALF_WID - 1.05, 8.8, 0.65);
      ctx.globalAlpha = 1;

      // Penalty boxes along y = +RINK_HALF_WID
      const hPenActive = engine.activePenalties.some((p) => p.side === 'HOME');
      const aPenActive = engine.activePenalties.some((p) => p.side === 'AWAY');
      ctx.fillStyle = hPenActive ? 'rgba(245, 158, 11, 0.55)' : 'rgba(51, 65, 85, 0.45)';
      ctx.fillRect(-4.6, RINK_HALF_WID + 0.42, 3.8, 0.62);
      ctx.fillStyle = aPenActive ? 'rgba(245, 158, 11, 0.55)' : 'rgba(51, 65, 85, 0.45)';
      ctx.fillRect(0.8, RINK_HALF_WID + 0.42, 3.8, 0.62);

      // B. Clipped Ice Sheet & Official Markings
      ctx.save();
      drawRoundedRinkPath(ctx, RINK_HALF_LEN, RINK_HALF_WID, RINK_CORNER_R);
      ctx.clip();

      const iceGrad = ctx.createLinearGradient(-RINK_HALF_LEN, -RINK_HALF_WID, RINK_HALF_LEN, RINK_HALF_WID);
      iceGrad.addColorStop(0, '#d8e8f8');
      iceGrad.addColorStop(0.28, '#eef6fd');
      iceGrad.addColorStop(0.5, '#f8fbff');
      iceGrad.addColorStop(0.72, '#eef6fd');
      iceGrad.addColorStop(1, '#d8e8f8');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(-RINK_HALF_LEN, -RINK_HALF_WID, RINK_HALF_LEN * 2, RINK_HALF_WID * 2);

      // Subtle arena spotlight reflections on ice
      for (const lx of [-17, 0, 17]) {
        const spotGlow = ctx.createRadialGradient(lx, 0, 0.5, lx, 0, 11.5);
        spotGlow.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
        spotGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = spotGlow;
        ctx.beginPath();
        ctx.arc(lx, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Accumulated Skate Scratches on Ice
      ctx.lineWidth = 0.07;
      for (const sc of engine.scratches) {
        ctx.strokeStyle = `rgba(148, 163, 184, ${sc.alpha})`;
        ctx.beginPath();
        ctx.moveTo(sc.x1, sc.y1);
        ctx.lineTo(sc.x2, sc.y2);
        ctx.stroke();
      }

      // Center Ice Club Tinted Crest Circle (4.5 m radius)
      ctx.save();
      ctx.fillStyle = engine.homeTeam.primaryColor;
      ctx.globalAlpha = 0.07;
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#2563eb';
      ctx.lineWidth = 0.14;
      ctx.stroke();
      ctx.restore();

      // Red Goal Lines (±26 m)
      ctx.fillStyle = 'rgba(220, 38, 38, 0.72)';
      ctx.fillRect(-GOAL_LINE_X - 0.06, -RINK_HALF_WID, 0.12, RINK_HALF_WID * 2);
      ctx.fillRect(GOAL_LINE_X - 0.06, -RINK_HALF_WID, 0.12, RINK_HALF_WID * 2);

      // Goalie Trapezoids behind both goal lines
      ctx.strokeStyle = 'rgba(220, 38, 38, 0.42)';
      ctx.lineWidth = 0.09;
      for (const sign of [-1, 1] as const) {
        ctx.beginPath();
        ctx.moveTo(sign * GOAL_LINE_X, -3.4);
        ctx.lineTo(sign * RINK_HALF_LEN, -4.3);
        ctx.moveTo(sign * GOAL_LINE_X, 3.4);
        ctx.lineTo(sign * RINK_HALF_LEN, 4.3);
        ctx.stroke();
      }

      // Solid Blue Lines (±8.8 m)
      ctx.fillStyle = 'rgba(37, 99, 235, 0.76)';
      ctx.fillRect(-BLUE_LINE_X - 0.15, -RINK_HALF_WID, 0.3, RINK_HALF_WID * 2);
      ctx.fillRect(BLUE_LINE_X - 0.15, -RINK_HALF_WID, 0.3, RINK_HALF_WID * 2);

      // Center Red Line (Broadcast Dashed)
      ctx.fillStyle = 'rgba(220, 38, 38, 0.76)';
      ctx.fillRect(-0.14, -RINK_HALF_WID, 0.28, RINK_HALF_WID * 2);
      ctx.fillStyle = '#f8fbff';
      for (let dashY = -13.5; dashY <= 13.5; dashY += 2.2) {
        if (Math.abs(dashY) < 0.8) continue;
        ctx.fillRect(-0.08, dashY, 0.16, 0.75);
      }

      // 4 End-Zone Faceoff Circles + Hashmarks + Dots
      const endSpots = [
        FACEOFF_SPOTS.HOME_TOP,
        FACEOFF_SPOTS.HOME_BOT,
        FACEOFF_SPOTS.AWAY_TOP,
        FACEOFF_SPOTS.AWAY_BOT,
      ];
      for (const sp of endSpots) {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.5)';
        ctx.lineWidth = 0.11;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();

        // Outer hashmarks
        ctx.beginPath();
        for (const hx of [-0.9, 0.9]) {
          ctx.moveTo(sp.x + hx, sp.y - 4.5);
          ctx.lineTo(sp.x + hx, sp.y - 5.1);
          ctx.moveTo(sp.x + hx, sp.y + 4.5);
          ctx.lineTo(sp.x + hx, sp.y + 5.1);
        }
        ctx.stroke();

        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 0.32, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4 Neutral-Zone Dots + Center Dot
      for (const sp of [
        FACEOFF_SPOTS.NEU_HOME_TOP,
        FACEOFF_SPOTS.NEU_HOME_BOT,
        FACEOFF_SPOTS.NEU_AWAY_TOP,
        FACEOFF_SPOTS.NEU_AWAY_BOT,
      ]) {
        ctx.fillStyle = 'rgba(220, 38, 38, 0.75)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.arc(0, 0, 0.32, 0, Math.PI * 2);
      ctx.fill();

      // Both Painted Blue Goal Creases & Goal Cages
      for (const side of ['HOME', 'AWAY'] as const) {
        const sign = side === 'HOME' ? -1 : 1;
        const gx = sign * GOAL_LINE_X;

        // Blue paint crease semicircle toward center ice
        ctx.fillStyle = 'rgba(56, 189, 248, 0.42)';
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.78)';
        ctx.lineWidth = 0.1;
        ctx.beginPath();
        if (side === 'HOME') {
          ctx.arc(gx, 0, CREASE_RADIUS, -Math.PI / 2, Math.PI / 2, false);
        } else {
          ctx.arc(gx, 0, CREASE_RADIUS, Math.PI / 2, -Math.PI / 2, false);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // White Goal Netting + Red Iron Frame behind goal line
        const netMinX = side === 'HOME' ? gx - GOAL_DEPTH : gx;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.fillRect(netMinX, -GOAL_HALF_WIDTH, GOAL_DEPTH, GOAL_HALF_WIDTH * 2);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        for (let nx = netMinX + 0.25; nx < netMinX + GOAL_DEPTH; nx += 0.28) {
          ctx.moveTo(nx, -GOAL_HALF_WIDTH);
          ctx.lineTo(nx, GOAL_HALF_WIDTH);
        }
        for (let ny = -GOAL_HALF_WIDTH + 0.28; ny < GOAL_HALF_WIDTH; ny += 0.28) {
          ctx.moveTo(netMinX, ny);
          ctx.lineTo(netMinX + GOAL_DEPTH, ny);
        }
        ctx.stroke();

        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 0.16;
        ctx.strokeRect(netMinX, -GOAL_HALF_WIDTH, GOAL_DEPTH, GOAL_HALF_WIDTH * 2);

        // Flashing Red Goal Lamp Glow!
        if (engine.goalLampSide === side && engine.goalLampTimerSec > 0) {
          const pulse = 0.35 + Math.abs(Math.sin(now * 0.02)) * 0.55;
          const lamp = ctx.createRadialGradient(
            gx + sign * 0.6,
            0,
            0.2,
            gx + sign * 0.6,
            0,
            6.8
          );
          lamp.addColorStop(0, `rgba(239, 68, 68, ${pulse})`);
          lamp.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = lamp;
          ctx.beginPath();
          ctx.arc(gx + sign * 0.6, 0, 6.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Active Faceoff Spot Broadcast Highlight Ring
      if (engine.phase === 'FACEOFF_SETUP' || engine.faceoffDropAnimSec > 0) {
        const sp = FACEOFF_SPOTS[engine.activeFaceoffSpot];
        const pulse = 0.55 + Math.abs(Math.sin(now * 0.008)) * 0.45;
        const alpha = engine.phase === 'FACEOFF_SETUP' ? pulse : clamp(engine.faceoffDropAnimSec / 0.42, 0, 1);
        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${alpha * 0.9})`;
        ctx.lineWidth = 0.16;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 1.45 + (engine.phase === 'FACEOFF_SETUP' ? (1 - pulse) * 0.35 : 0.8), 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha * 0.5})`;
        ctx.lineWidth = 0.12;
        ctx.setLineDash([0.55, 0.35]);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // C. TACTICAL BULLET-TIME CORRIDORS ON ICE (during SITUATION_SLOWMO)
      if (engine.phase === 'SITUATION_SLOWMO' && engine.activeSituation) {
        const sit = engine.activeSituation;

        // Subtle tactical vignette around the focal play
        ctx.save();
        const vig = ctx.createRadialGradient(
          sit.cameraFocus.x,
          sit.cameraFocus.y,
          4.5,
          sit.cameraFocus.x,
          sit.cameraFocus.y,
          17.5
        );
        vig.addColorStop(0, 'rgba(15, 23, 42, 0)');
        vig.addColorStop(1, 'rgba(2, 6, 23, 0.32)');
        ctx.fillStyle = vig;
        ctx.fillRect(-RINK_HALF_LEN, -RINK_HALF_WID, RINK_HALF_LEN * 2, RINK_HALF_WID * 2);
        ctx.restore();

        const activeOptId =
          props.highlightedOptionId ?? sit.opponentInsight.recommendedOptionId;

        for (const opt of sit.options) {
          const c = opt.corridor;
          const isSelected = opt.id === activeOptId;
          const color =
            c.risk01 > 0.58
              ? isSelected
                ? '#fb7185'
                : 'rgba(251, 113, 133, 0.32)'
              : opt.leadsToPhase2
              ? isSelected
                ? '#38bdf8'
                : 'rgba(56, 189, 248, 0.3)'
              : isSelected
              ? '#fbbf24'
              : 'rgba(251, 191, 36, 0.28)';

          // Defender stick-reach danger zone
          if (isSelected && c.interceptorPos) {
            ctx.save();
            ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.72)';
            ctx.lineWidth = 0.08;
            ctx.setLineDash([0.35, 0.25]);
            ctx.beginPath();
            ctx.arc(
              c.interceptorPos.x,
              c.interceptorPos.y,
              c.interceptorPos.reach,
              0,
              Math.PI * 2
            );
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Net-front screen cone highlight
          if (isSelected && c.screenerPos) {
            ctx.save();
            ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
            ctx.lineWidth = 0.08;
            ctx.beginPath();
            ctx.arc(c.screenerPos.x, c.screenerPos.y, 1.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Animated tactical vector line + arrowhead
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = isSelected ? 0.22 : 0.11;
          ctx.setLineDash(isSelected ? [0.55, 0.32] : [0.35, 0.35]);
          ctx.lineDashOffset = -(now * 0.004);
          ctx.beginPath();
          ctx.moveTo(c.fromX, c.fromY);
          ctx.lineTo(c.toX, c.toY);
          ctx.stroke();
          ctx.setLineDash([]);

          const ang = Math.atan2(c.toY - c.fromY, c.toX - c.fromX);
          const headLen = isSelected ? 0.78 : 0.48;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(c.toX, c.toY);
          ctx.lineTo(
            c.toX - Math.cos(ang - 0.45) * headLen,
            c.toY - Math.sin(ang - 0.45) * headLen
          );
          ctx.lineTo(
            c.toX - Math.cos(ang + 0.45) * headLen,
            c.toY - Math.sin(ang + 0.45) * headLen
          );
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      // D. Impact Shockwave Rings & Ice Spray Particles
      for (const ring of engine.impactRings) {
        const p = clamp(ring.ageSec / ring.maxAgeSec, 0, 1);
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = 1 - p;
        ctx.lineWidth = 0.16;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, 0.35 + ring.maxRadius * p, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const pt of engine.particles) {
        const alpha = 1 - pt.lifeSec / pt.maxLifeSec;
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = clamp(alpha, 0, 1);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.08, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // E. Puck Motion Trail (high-contrast comet streak during SHOT!)
      if (engine.puck.trail.length > 1) {
        const isShotTrail = engine.puck.flightKind === 'SHOT';
        for (let i = 1; i < engine.puck.trail.length; i++) {
          const prev = engine.puck.trail[i - 1];
          const cur = engine.puck.trail[i];
          const frac = i / engine.puck.trail.length;
          const alpha = clamp(1 - cur.ageSec / 0.28, 0, 1);
          if (isShotTrail) {
            ctx.strokeStyle = `rgba(14, 165, 233, ${alpha * 0.55})`;
            ctx.lineWidth = 0.44 * frac;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(cur.x, cur.y);
            ctx.stroke();

            ctx.strokeStyle = `rgba(254, 249, 195, ${alpha * 0.92})`;
            ctx.lineWidth = 0.22 * frac;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(cur.x, cur.y);
            ctx.stroke();
          } else {
            ctx.strokeStyle = `rgba(14, 165, 233, ${alpha * 0.55})`;
            ctx.lineWidth = 0.22 * frac;
            ctx.beginPath();
            ctx.moveTo(prev.x, prev.y);
            ctx.lineTo(cur.x, cur.y);
            ctx.stroke();
          }
        }
      }

      // F. Draw Both Goalies
      const activeSit = engine.activeSituation;
      const activeOpt =
        activeSit?.options.find(
          (o) => o.id === (props.highlightedOptionId ?? activeSit.opponentInsight.recommendedOptionId)
        ) ?? activeSit?.options[0];

      const drawWorldGoalie = (g: SimGoalieEntity, kit: JerseyPalette) => {
        if (g.isOffIce) return;
        const isDuelStar =
          activeSit &&
          (activeSit.primaryActorEntityId === g.id ||
            activeOpt?.opponentSlot.template.id === g.slot.template.id);

        if (isDuelStar) {
          ctx.save();
          ctx.strokeStyle = g.side === 'HOME' ? '#fbbf24' : '#fb7185';
          ctx.lineWidth = 0.14;
          ctx.setLineDash([0.35, 0.22]);
          ctx.beginPath();
          ctx.arc(g.x, g.y, 1.32, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.arc(g.x + 0.08, g.y + 0.14, 0.82, 0, Math.PI * 2);
        ctx.fill();

        // Goalie pads oriented perpendicular to facingAngle
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.facingAngle);
        const padHalf = g.butterflySec > 0 ? 1.05 : 0.72;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = kit.trim === '#FFFFFF' ? kit.body : kit.trim;
        ctx.lineWidth = 0.11;
        ctx.beginPath();
        ctx.roundRect(-0.24, -padHalf, 0.48, padHalf * 2, 0.16);
        ctx.fill();
        ctx.stroke();

        // Goalie stick
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 0.14;
        ctx.beginPath();
        ctx.moveTo(0.15, 0.25);
        ctx.lineTo(0.88 + (g.pokeSec > 0 ? 0.55 : 0), 0.55);
        ctx.stroke();
        ctx.restore();

        // Torso
        ctx.fillStyle = kit.body;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 0.66, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = kit.trim;
        ctx.lineWidth = 0.14;
        ctx.stroke();
      };

      drawWorldGoalie(engine.homeGoalie, homeKit);
      drawWorldGoalie(engine.awayGoalie, awayKit);

      // G. Draw All Skaters on Ice
      const drawWorldSkater = (sk: SimSkaterEntity, kit: JerseyPalette) => {
        const hasPuck = engine.puck.carrierId === sk.id;
        const isPrimaryActor =
          activeOpt?.actorEntityId === sk.id || activeSit?.primaryActorEntityId === sk.id;
        const isTargetPartner = activeOpt?.targetTeammateEntityId === sk.id;
        const isContestingOpp = activeOpt?.opponentEntityId === sk.id;

        if (hasPuck || isPrimaryActor || isTargetPartner || isContestingOpp) {
          ctx.save();
          const haloColor =
            isPrimaryActor && props.boostArmed
              ? '#fde047'
              : isPrimaryActor || hasPuck
              ? sk.side === 'HOME'
                ? '#f59e0b'
                : '#f43f5e'
              : isTargetPartner
              ? '#38bdf8'
              : '#fb7185';
          const halo = ctx.createRadialGradient(sk.x, sk.y, 0.2, sk.x, sk.y, 1.75);
          halo.addColorStop(0, `${haloColor}55`);
          halo.addColorStop(1, `${haloColor}00`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sk.x, sk.y, 1.75, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = haloColor;
          ctx.lineWidth = isPrimaryActor && props.boostArmed ? 0.18 : 0.12;
          if (!hasPuck) ctx.setLineDash([0.32, 0.22]);
          ctx.beginPath();
          ctx.arc(sk.x, sk.y, 1.08, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Stick & Blade
        const bx = sk.x + Math.cos(sk.stickAngle) * 1.24;
        const by = sk.y + Math.sin(sk.stickAngle) * 1.24;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.13;
        ctx.beginPath();
        ctx.moveTo(
          sk.x + Math.cos(sk.stickAngle + 1.1) * 0.32,
          sk.y + Math.sin(sk.stickAngle + 1.1) * 0.32
        );
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = '#020617';
        ctx.lineWidth = 0.17;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.cos(sk.stickAngle + 1.35) * 0.36,
          by + Math.sin(sk.stickAngle + 1.35) * 0.36
        );
        ctx.stroke();

        // Drop shadow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
        ctx.beginPath();
        ctx.arc(sk.x + 0.08, sk.y + 0.14, 0.72, 0, Math.PI * 2);
        ctx.fill();

        // Body disc (or wider capsule when kneeling/knocked down)
        ctx.fillStyle = kit.body;
        ctx.beginPath();
        if (sk.recoverySec > 0) {
          ctx.ellipse(sk.x, sk.y, 0.88, 0.52, sk.heading, 0, Math.PI * 2);
        } else {
          ctx.arc(sk.x, sk.y, 0.68, 0, Math.PI * 2);
        }
        ctx.fill();

        ctx.strokeStyle = kit.trim;
        ctx.lineWidth = 0.15;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.lineWidth = 0.05;
        ctx.stroke();
      };

      for (const sk of engine.awaySkaters) drawWorldSkater(sk, awayKit);
      for (const sk of engine.homeSkaters) drawWorldSkater(sk, homeKit);

      // H. Puck
      if (engine.puck.flightKind === 'SHOT') {
        const pGlow = ctx.createRadialGradient(
          engine.puck.x,
          engine.puck.y,
          0.12,
          engine.puck.x,
          engine.puck.y,
          0.95
        );
        pGlow.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        pGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
        pGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = pGlow;
        ctx.beginPath();
        ctx.arc(engine.puck.x, engine.puck.y, 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(engine.puck.x, engine.puck.y, engine.puck.flightKind === 'SHOT' ? 0.34 : 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = engine.puck.flightKind === 'SHOT' ? '#fef08a' : '#ffffff';
      ctx.lineWidth = engine.puck.flightKind === 'SHOT' ? 0.12 : 0.07;
      ctx.stroke();

      ctx.restore(); // End ice clip

      // Rink Boards Perimeter Stroke (White Kickplate + Navy Dasher Cap)
      drawRoundedRinkPath(ctx, RINK_HALF_LEN, RINK_HALF_WID, RINK_CORNER_R);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.34;
      ctx.stroke();

      // Bench Door Indicators
      for (const [side, door] of [
        ['HOME', BENCH_DOORS.HOME],
        ['AWAY', BENCH_DOORS.AWAY],
      ] as const) {
        ctx.fillStyle = side === 'HOME' ? homeKit.trim : awayKit.trim;
        ctx.fillRect(door.x - 0.9, -RINK_HALF_WID - 0.18, 1.8, 0.24);
      }

      ctx.restore();
      // ================= EXIT WORLD CAMERA TRANSFORM =================

      // 6. Upright Screen-Space Jersey Numbers & Active Player Nameplates!
      const fontPx = clamp(Math.round(ppm * 0.56), 8, 14);
      ctx.font = `800 ${fontPx}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const drawUprightNumberAndLabel = (
        wx: number,
        wy: number,
        num: number,
        lastName: string,
        textColor: string,
        badgeTone: 'ACTOR' | 'PARTNER' | 'OPP' | 'CARRIER' | null
      ) => {
        const { sx, sy } = worldToScreen(wx, wy);
        if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) return;
        ctx.font = `800 ${fontPx}px monospace`;
        ctx.fillStyle = textColor;
        ctx.fillText(String(num), sx, sy + 0.5);

        if (badgeTone) {
          ctx.font = '700 10px sans-serif';
          const tw = ctx.measureText(lastName).width + 10;
          const by = sy + ppm * 0.95;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
          ctx.beginPath();
          ctx.roundRect(sx - tw / 2, by - 7, tw, 14, 4);
          ctx.fill();
          ctx.strokeStyle =
            badgeTone === 'ACTOR'
              ? '#fbbf24'
              : badgeTone === 'PARTNER'
              ? '#38bdf8'
              : badgeTone === 'OPP'
              ? '#fb7185'
              : 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle =
            badgeTone === 'ACTOR'
              ? '#fde68a'
              : badgeTone === 'PARTNER'
              ? '#bae6fd'
              : badgeTone === 'OPP'
              ? '#fecdd3'
              : '#f1f5f9';
          ctx.fillText(lastName, sx, by + 0.5);
        }
      };

      if (!engine.homeGoalie.isOffIce) {
        drawUprightNumberAndLabel(
          engine.homeGoalie.x,
          engine.homeGoalie.y,
          engine.homeGoalie.slot.template.number,
          engine.homeGoalie.slot.template.lastName,
          homeKit.text,
          activeSit?.primaryActorEntityId === engine.homeGoalie.id ? 'ACTOR' : null
        );
      }
      if (!engine.awayGoalie.isOffIce) {
        drawUprightNumberAndLabel(
          engine.awayGoalie.x,
          engine.awayGoalie.y,
          engine.awayGoalie.slot.template.number,
          engine.awayGoalie.slot.template.lastName,
          awayKit.text,
          activeOpt?.opponentSlot.template.id === engine.awayGoalie.slot.template.id && activeSit
            ? 'OPP'
            : null
        );
      }

      for (const sk of engine.awaySkaters) {
        const isOpp = activeOpt?.opponentEntityId === sk.id;
        const isCarrier = engine.puck.carrierId === sk.id;
        drawUprightNumberAndLabel(
          sk.x,
          sk.y,
          sk.slot.template.number,
          sk.slot.template.lastName,
          awayKit.text,
          isOpp ? 'OPP' : isCarrier ? 'CARRIER' : null
        );
      }
      for (const sk of engine.homeSkaters) {
        const isAct =
          activeOpt?.actorEntityId === sk.id || activeSit?.primaryActorEntityId === sk.id;
        const isPart = activeOpt?.targetTeammateEntityId === sk.id;
        const isCarrier = engine.puck.carrierId === sk.id;
        drawUprightNumberAndLabel(
          sk.x,
          sk.y,
          sk.slot.template.number,
          sk.slot.template.lastName,
          homeKit.text,
          isAct ? 'ACTOR' : isPart ? 'PARTNER' : isCarrier ? 'CARRIER' : null
        );
      }

      // 7. Subtle Zone Direction Watermarks at Goal Ends
      const homeEnd = worldToScreen(-GOAL_LINE_X - 1.9, 0);
      const awayEnd = worldToScreen(GOAL_LINE_X + 1.9, 0);
      ctx.font = '800 9.5px monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
      if (homeEnd.sx > 12 && homeEnd.sx < w - 12 && homeEnd.sy > 12 && homeEnd.sy < h - 12) {
        ctx.fillText(engine.homeTeam.shortCode, homeEnd.sx, homeEnd.sy);
      }
      if (awayEnd.sx > 12 && awayEnd.sx < w - 12 && awayEnd.sy > 12 && awayEnd.sy < h - 12) {
        ctx.fillText(engine.awayTeam.shortCode, awayEnd.sx, awayEnd.sy);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [engine]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#030712] select-none">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
