import React, { useEffect, useRef } from 'react';
import {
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
import { Continuous2DMatchEngine } from '../../engine/sim2d/hockeyAiFsm';
import { ActiveContextualSituation } from '../../engine/sim2d/contextualDecisions';
import { JerseyPalette, resolveMatchJerseys } from './Match2DRinkCanvas';

interface SituationMiniRinkPreviewProps {
  engine: Continuous2DMatchEngine;
  situation: ActiveContextualSituation;
  selectedOptionId: string;
  boostArmed: boolean;
}

export const SituationMiniRinkPreview: React.FC<SituationMiniRinkPreviewProps> = ({
  engine,
  situation,
  selectedOptionId,
  boostArmed,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { homeKit, awayKit } = resolveMatchJerseys(
      engine.homeTeam.primaryColor,
      engine.homeTeam.secondaryColor,
      engine.awayTeam.primaryColor,
      engine.awayTeam.secondaryColor
    );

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

    const render = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(160, rect.width);
      const h = Math.max(96, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const activeOpt =
        situation.options.find((o) => o.id === selectedOptionId) ?? situation.options[0];

      // Compute tight bounding box covering cameraFocus + option vector + net context
      const c = activeOpt.corridor;
      const isHomeAttacking = situation.roleMode === 'USER_ATTACK';
      const netX = isHomeAttacking ? GOAL_LINE_X : -GOAL_LINE_X;

      let minX = Math.min(situation.cameraFocus.x - 10, c.fromX - 4, c.toX - 4, netX - 2.5);
      let maxX = Math.max(situation.cameraFocus.x + 10, c.fromX + 4, c.toX + 4, netX + 2.5);
      let minY = Math.min(situation.cameraFocus.y - 8, c.fromY - 4, c.toY - 4, -7.5);
      let maxY = Math.max(situation.cameraFocus.y + 8, c.fromY + 4, c.toY + 4, 7.5);

      // Clamp to sensible ice span so markings stay rich and readable
      const spanX = clamp(maxX - minX, 18, 36);
      const spanY = clamp(maxY - minY, 13, 26);
      const cx = (minX + maxX) * 0.5;
      const cy = (minY + maxY) * 0.5;
      const ppm = Math.min(w / (spanX + 2.4), h / (spanY + 2.4));

      // Clear background
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
      bg.addColorStop(0, '#0f172a');
      bg.addColorStop(1, '#020617');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const worldToScreen = (wx: number, wy: number) => ({
        sx: w * 0.5 + (wx - cx) * ppm,
        sy: h * 0.5 + (wy - cy) * ppm,
      });

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.scale(ppm, ppm);
      ctx.translate(-cx, -cy);

      // Ice Sheet clipped to rounded rink
      ctx.save();
      drawRoundedRinkPath(ctx, RINK_HALF_LEN, RINK_HALF_WID, RINK_CORNER_R);
      ctx.clip();

      const iceGrad = ctx.createLinearGradient(-RINK_HALF_LEN, -RINK_HALF_WID, RINK_HALF_LEN, RINK_HALF_WID);
      iceGrad.addColorStop(0, '#d8e8f8');
      iceGrad.addColorStop(0.5, '#f8fbff');
      iceGrad.addColorStop(1, '#d8e8f8');
      ctx.fillStyle = iceGrad;
      ctx.fillRect(-RINK_HALF_LEN, -RINK_HALF_WID, RINK_HALF_LEN * 2, RINK_HALF_WID * 2);

      // Red Goal Lines
      ctx.fillStyle = 'rgba(220, 38, 38, 0.76)';
      ctx.fillRect(-GOAL_LINE_X - 0.06, -RINK_HALF_WID, 0.12, RINK_HALF_WID * 2);
      ctx.fillRect(GOAL_LINE_X - 0.06, -RINK_HALF_WID, 0.12, RINK_HALF_WID * 2);

      // Blue Lines
      ctx.fillStyle = 'rgba(37, 99, 235, 0.78)';
      ctx.fillRect(-BLUE_LINE_X - 0.15, -RINK_HALF_WID, 0.3, RINK_HALF_WID * 2);
      ctx.fillRect(BLUE_LINE_X - 0.15, -RINK_HALF_WID, 0.3, RINK_HALF_WID * 2);

      // Center Red Line
      ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
      ctx.fillRect(-0.1, -RINK_HALF_WID, 0.2, RINK_HALF_WID * 2);

      // End-Zone Faceoff Circles
      for (const sp of [
        FACEOFF_SPOTS.HOME_TOP,
        FACEOFF_SPOTS.HOME_BOT,
        FACEOFF_SPOTS.AWAY_TOP,
        FACEOFF_SPOTS.AWAY_BOT,
      ]) {
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
        ctx.lineWidth = 0.1;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Goal Creases & Nets
      for (const side of ['HOME', 'AWAY'] as const) {
        const sign = side === 'HOME' ? -1 : 1;
        const gx = sign * GOAL_LINE_X;

        ctx.fillStyle = 'rgba(56, 189, 248, 0.44)';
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

        const netMinX = side === 'HOME' ? gx - GOAL_DEPTH : gx;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fillRect(netMinX, -GOAL_HALF_WIDTH, GOAL_DEPTH, GOAL_HALF_WIDTH * 2);
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 0.15;
        ctx.strokeRect(netMinX, -GOAL_HALF_WIDTH, GOAL_DEPTH, GOAL_HALF_WIDTH * 2);
      }

      // Option Corridors (faded unselected + highlighted active option)
      for (const opt of situation.options) {
        const cor = opt.corridor;
        const isSel = opt.id === activeOpt.id;
        const color =
          cor.risk01 > 0.58
            ? isSel
              ? '#fb7185'
              : 'rgba(251, 113, 133, 0.28)'
            : opt.leadsToPhase2
            ? isSel
              ? '#0284c7'
              : 'rgba(56, 189, 248, 0.28)'
            : isSel
            ? '#d97706'
            : 'rgba(245, 158, 11, 0.24)';

        if (isSel && cor.interceptorPos) {
          ctx.save();
          ctx.fillStyle = 'rgba(244, 63, 94, 0.18)';
          ctx.strokeStyle = 'rgba(225, 29, 72, 0.8)';
          ctx.lineWidth = 0.09;
          ctx.setLineDash([0.3, 0.2]);
          ctx.beginPath();
          ctx.arc(cor.interceptorPos.x, cor.interceptorPos.y, cor.interceptorPos.reach, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        if (isSel && cor.screenerPos) {
          ctx.save();
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.85)';
          ctx.lineWidth = 0.09;
          ctx.beginPath();
          ctx.arc(cor.screenerPos.x, cor.screenerPos.y, 1.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = isSel ? 0.24 : 0.11;
        ctx.setLineDash(isSel ? [0.5, 0.28] : [0.3, 0.3]);
        ctx.beginPath();
        ctx.moveTo(cor.fromX, cor.fromY);
        ctx.lineTo(cor.toX, cor.toY);
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(cor.toY - cor.fromY, cor.toX - cor.fromX);
        const headLen = isSel ? 0.85 : 0.45;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(cor.toX, cor.toY);
        ctx.lineTo(cor.toX - Math.cos(ang - 0.45) * headLen, cor.toY - Math.sin(ang - 0.45) * headLen);
        ctx.lineTo(cor.toX - Math.cos(ang + 0.45) * headLen, cor.toY - Math.sin(ang + 0.45) * headLen);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Draw Goalies
      const drawGoalie = (g: SimGoalieEntity, kit: JerseyPalette) => {
        if (g.isOffIce) return;
        const isDuelStar =
          situation.primaryActorEntityId === g.id ||
          activeOpt.opponentSlot.template.id === g.slot.template.id;
        if (isDuelStar) {
          ctx.save();
          ctx.strokeStyle = g.side === 'HOME' ? '#f59e0b' : '#f43f5e';
          ctx.lineWidth = 0.16;
          ctx.setLineDash([0.32, 0.2]);
          ctx.beginPath();
          ctx.arc(g.x, g.y, 1.35, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.facingAngle);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = kit.trim === '#FFFFFF' ? kit.body : kit.trim;
        ctx.lineWidth = 0.11;
        ctx.beginPath();
        ctx.roundRect(-0.24, -0.78, 0.48, 1.56, 0.16);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = kit.body;
        ctx.beginPath();
        ctx.arc(g.x, g.y, 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = kit.trim;
        ctx.lineWidth = 0.14;
        ctx.stroke();
      };
      drawGoalie(engine.homeGoalie, homeKit);
      drawGoalie(engine.awayGoalie, awayKit);

      // Draw Skaters
      const drawSkater = (sk: SimSkaterEntity, kit: JerseyPalette) => {
        const isActor =
          activeOpt.actorEntityId === sk.id || situation.primaryActorEntityId === sk.id;
        const isPartner = activeOpt.targetTeammateEntityId === sk.id;
        const isOpp = activeOpt.opponentEntityId === sk.id;
        const hasPuck = engine.puck.carrierId === sk.id;

        if (isActor || isPartner || isOpp || hasPuck) {
          ctx.save();
          const halo = isActor
            ? boostArmed
              ? '#fde047'
              : '#f59e0b'
            : isPartner
            ? '#0ea5e9'
            : '#f43f5e';
          ctx.strokeStyle = halo;
          ctx.lineWidth = isActor && boostArmed ? 0.22 : 0.14;
          ctx.beginPath();
          ctx.arc(sk.x, sk.y, 1.12, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Stick
        const bx = sk.x + Math.cos(sk.stickAngle) * 1.24;
        const by = sk.y + Math.sin(sk.stickAngle) * 1.24;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.13;
        ctx.beginPath();
        ctx.moveTo(sk.x, sk.y);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.fillStyle = kit.body;
        ctx.beginPath();
        ctx.arc(sk.x, sk.y, 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = kit.trim;
        ctx.lineWidth = 0.15;
        ctx.stroke();
      };
      for (const sk of engine.awaySkaters) drawSkater(sk, awayKit);
      for (const sk of engine.homeSkaters) drawSkater(sk, homeKit);

      // Puck
      ctx.fillStyle = '#020617';
      ctx.beginPath();
      ctx.arc(engine.puck.x, engine.puck.y, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 0.08;
      ctx.stroke();

      ctx.restore(); // end ice clip

      // Rink Boards stroke
      drawRoundedRinkPath(ctx, RINK_HALF_LEN, RINK_HALF_WID, RINK_CORNER_R);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 0.34;
      ctx.stroke();

      ctx.restore(); // end world transform

      // Upright jersey numbers & key last-name pills
      const fontPx = clamp(Math.round(ppm * 0.56), 8, 13);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const drawLabel = (
        wx: number,
        wy: number,
        num: number,
        name: string,
        textColor: string,
        tone: 'ACTOR' | 'PARTNER' | 'OPP' | null
      ) => {
        const { sx, sy } = worldToScreen(wx, wy);
        if (sx < -24 || sx > w + 24 || sy < -24 || sy > h + 24) return;
        ctx.font = `800 ${fontPx}px monospace`;
        ctx.fillStyle = textColor;
        ctx.fillText(String(num), sx, sy + 0.5);

        if (tone) {
          ctx.font = '700 9.5px sans-serif';
          const tw = ctx.measureText(name).width + 8;
          const by = sy + ppm * 1.05;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.9)';
          ctx.beginPath();
          ctx.roundRect(sx - tw / 2, by - 6.5, tw, 13, 3.5);
          ctx.fill();
          ctx.strokeStyle =
            tone === 'ACTOR' ? '#fbbf24' : tone === 'PARTNER' ? '#38bdf8' : '#fb7185';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle =
            tone === 'ACTOR' ? '#fde68a' : tone === 'PARTNER' ? '#bae6fd' : '#fecdd3';
          ctx.fillText(name, sx, by + 0.5);
        }
      };

      if (!engine.homeGoalie.isOffIce) {
        drawLabel(
          engine.homeGoalie.x,
          engine.homeGoalie.y,
          engine.homeGoalie.slot.template.number,
          engine.homeGoalie.slot.template.lastName,
          homeKit.text,
          situation.primaryActorEntityId === engine.homeGoalie.id ? 'ACTOR' : null
        );
      }
      if (!engine.awayGoalie.isOffIce) {
        drawLabel(
          engine.awayGoalie.x,
          engine.awayGoalie.y,
          engine.awayGoalie.slot.template.number,
          engine.awayGoalie.slot.template.lastName,
          awayKit.text,
          activeOpt.opponentSlot.template.id === engine.awayGoalie.slot.template.id ? 'OPP' : null
        );
      }
      for (const sk of engine.awaySkaters) {
        drawLabel(
          sk.x,
          sk.y,
          sk.slot.template.number,
          sk.slot.template.lastName,
          awayKit.text,
          activeOpt.opponentEntityId === sk.id ? 'OPP' : null
        );
      }
      for (const sk of engine.homeSkaters) {
        const isAct =
          activeOpt.actorEntityId === sk.id || situation.primaryActorEntityId === sk.id;
        const isPart = activeOpt.targetTeammateEntityId === sk.id;
        drawLabel(
          sk.x,
          sk.y,
          sk.slot.template.number,
          sk.slot.template.lastName,
          homeKit.text,
          isAct ? 'ACTOR' : isPart ? 'PARTNER' : null
        );
      }
    };

    render();
    const ro = new ResizeObserver(() => render());
    ro.observe(container);
    return () => ro.disconnect();
  }, [engine, situation, selectedOptionId, boostArmed]);

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full min-h-[108px] rounded-xl border border-sky-400/35 bg-slate-950 overflow-hidden select-none"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      <div className="pointer-events-none absolute top-1.5 left-1.5 rounded-md bg-slate-950/88 border border-amber-400/50 px-1.5 py-0.5 font-mono-num text-[8.5px] font-extrabold text-amber-200 tracking-wide">
        ZASTAVENÁ SITUACE NA LEDĚ · {situation.strengthBadge}
      </div>
      <div className="pointer-events-none absolute bottom-1.5 right-1.5 rounded-md bg-slate-950/82 border border-white/12 px-1.5 py-0.5 text-[8px] font-semibold text-slate-200 flex items-center gap-1.5">
        <span className="inline-flex items-center gap-0.5">
          <span className="w-2 h-2 rounded-full bg-amber-400 inline-block" /> Aktér
        </span>
        <span className="inline-flex items-center gap-0.5">
          <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> Spoluhráč
        </span>
        <span className="inline-flex items-center gap-0.5">
          <span className="w-2 h-2 rounded-full bg-rose-400 inline-block" /> Soupeř
        </span>
      </div>
    </div>
  );
};
