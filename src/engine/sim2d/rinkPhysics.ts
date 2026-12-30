import { MatchRosterSlot } from '../matchEngine';
import {
  getEffectiveGoalieSubAttributes,
  getEffectiveSkaterSubAttributes,
} from '../attributeEngine';

/**
 * Standard NHL/IIHF hybrid 60×30 m coordinate space centered at (0, 0).
 * HOME defends -X (goal at x = -26.0) and attacks +X (goal at x = +26.0).
 * AWAY defends +X (goal at x = +26.0) and attacks -X (goal at x = -26.0).
 */
export const RINK_HALF_LEN = 30.0;
export const RINK_HALF_WID = 15.0;
export const RINK_CORNER_R = 8.5;
export const GOAL_LINE_X = 26.0;
export const BLUE_LINE_X = 8.8;
export const CREASE_RADIUS = 1.9;
export const GOAL_HALF_WIDTH = 1.05;
export const GOAL_DEPTH = 1.25;

export type FaceoffSpotId =
  | 'CENTER'
  | 'HOME_TOP'
  | 'HOME_BOT'
  | 'AWAY_TOP'
  | 'AWAY_BOT'
  | 'NEU_HOME_TOP'
  | 'NEU_HOME_BOT'
  | 'NEU_AWAY_TOP'
  | 'NEU_AWAY_BOT';

export const FACEOFF_SPOTS: Record<FaceoffSpotId, { x: number; y: number }> = {
  CENTER: { x: 0, y: 0 },
  HOME_TOP: { x: -19.5, y: -6.6 },
  HOME_BOT: { x: -19.5, y: 6.6 },
  AWAY_TOP: { x: 19.5, y: -6.6 },
  AWAY_BOT: { x: 19.5, y: 6.6 },
  NEU_HOME_TOP: { x: -6.0, y: -6.6 },
  NEU_HOME_BOT: { x: -6.0, y: 6.6 },
  NEU_AWAY_TOP: { x: 6.0, y: -6.6 },
  NEU_AWAY_BOT: { x: 6.0, y: 6.6 },
};

export const BENCH_DOORS = {
  HOME: { x: -5.8, y: -RINK_HALF_WID + 0.35 },
  AWAY: { x: 5.8, y: -RINK_HALF_WID + 0.35 },
};

export type SkaterRoleOnIce = 'C' | 'LW' | 'RW' | 'LD' | 'RD' | 'EXTRA';

export interface SimSkaterEntity {
  id: string;
  side: 'HOME' | 'AWAY';
  slot: MatchRosterSlot;
  roleOnIce: SkaterRoleOnIce;
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  stickAngle: number;
  targetX: number;
  targetY: number;
  stamina: number;
  /** Seconds left in kneel / knockdown state after diving block or heavy check */
  recoverySec: number;
  /** Seconds left in celebration animation */
  celebrateSec: number;
  /** True when skating to bench door for an on-the-fly line change */
  changingToSlot: MatchRosterSlot | null;
  /** Cooldown before this skater can re-pickup a loose puck they just lost */
  pickupCooldownSec: number;
}

export interface SimGoalieEntity {
  id: string;
  side: 'HOME' | 'AWAY';
  slot: MatchRosterSlot;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetX: number;
  targetY: number;
  facingAngle: number;
  stamina: number;
  butterflySec: number;
  pokeSec: number;
  /**
   * 0..1: measures how far/fast the goalie is currently forced to slide laterally.
   * High after a successful cross-ice pass -> shifts save checks onto PŘES / VYR / ZÁK!
   */
  lateralStress: number;
  /** True when skating off to bench for 6v5 empty net or delayed penalty */
  skatingToBench: boolean;
  isOffIce: boolean;
}

export type PuckFlightKind =
  | 'CARRIED'
  | 'LOOSE'
  | 'PASS'
  | 'SAUCER_PASS'
  | 'SHOT'
  | 'DUMP'
  | 'CLEAR'
  | 'REBOUND';

export interface PuckTrailPoint {
  x: number;
  y: number;
  ageSec: number;
}

export interface SimPuckState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  carrierId: string | null;
  flightKind: PuckFlightKind;
  passTargetId: string | null;
  intendedGoalSide: 'HOME' | 'AWAY' | null;
  flightElapsedSec: number;
  shotOriginX: number;
  shotOriginY: number;
  lastTouchSide: 'HOME' | 'AWAY';
  lastTouchSlot: MatchRosterSlot | null;
  prevAssistSlot: MatchRosterSlot | null;
  prevAssistSide: 'HOME' | 'AWAY' | null;
  secondAssistSlot: MatchRosterSlot | null;
  secondAssistSide: 'HOME' | 'AWAY' | null;
  trail: PuckTrailPoint[];
}

export interface IceScratchMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export interface IceSprayParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeSec: number;
  maxLifeSec: number;
  color: string;
  size: number;
}

export interface ImpactRingEffect {
  x: number;
  y: number;
  color: string;
  ageSec: number;
  maxAgeSec: number;
  maxRadius: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function dist2D(x1: number, y1: number, x2: number, y2: number): number {
  return Math.hypot(x2 - x1, y2 - y1);
}

export function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * clamp(t, 0, 1);
}

/**
 * Keeps a point (skater or puck) inside the rounded 60×30 m boards.
 * If velocity is supplied, reflects off straight walls or corner arcs with restitution.
 */
export function confineToRoundedRink(
  pos: { x: number; y: number; vx?: number; vy?: number },
  margin = 0.45,
  restitution = 0.65
): boolean {
  const maxX = RINK_HALF_LEN - margin;
  const maxY = RINK_HALF_WID - margin;
  const cornerR = Math.max(1.0, RINK_CORNER_R - margin);
  const innerX = maxX - cornerR;
  const innerY = maxY - cornerR;

  let bounced = false;

  if (Math.abs(pos.x) > innerX && Math.abs(pos.y) > innerY) {
    const cx = Math.sign(pos.x) * innerX;
    const cy = Math.sign(pos.y) * innerY;
    const dx = pos.x - cx;
    const dy = pos.y - cy;
    const d = Math.hypot(dx, dy);
    if (d > cornerR && d > 0.0001) {
      const nx = dx / d;
      const ny = dy / d;
      pos.x = cx + nx * cornerR;
      pos.y = cy + ny * cornerR;
      if (pos.vx !== undefined && pos.vy !== undefined) {
        const dot = pos.vx * nx + pos.vy * ny;
        if (dot > 0) {
          pos.vx = (pos.vx - (1 + restitution) * dot * nx) * 0.92;
          pos.vy = (pos.vy - (1 + restitution) * dot * ny) * 0.92;
        }
      }
      bounced = true;
    }
    return bounced;
  }

  if (pos.x > maxX) {
    pos.x = maxX;
    if (pos.vx !== undefined && pos.vx > 0) pos.vx = -pos.vx * restitution;
    bounced = true;
  } else if (pos.x < -maxX) {
    pos.x = -maxX;
    if (pos.vx !== undefined && pos.vx < 0) pos.vx = -pos.vx * restitution;
    bounced = true;
  }

  if (pos.y > maxY) {
    pos.y = maxY;
    if (pos.vy !== undefined && pos.vy > 0) pos.vy = -pos.vy * restitution;
    bounced = true;
  } else if (pos.y < -maxY) {
    pos.y = -maxY;
    if (pos.vy !== undefined && pos.vy < 0) pos.vy = -pos.vy * restitution;
    bounced = true;
  }

  return bounced;
}

/**
 * Prevents skaters and free pucks from passing through the exterior back/sides of the goal cages.
 */
export function resolveExteriorGoalCageCollision(pos: {
  x: number;
  y: number;
  vx?: number;
  vy?: number;
}): boolean {
  let hit = false;
  for (const sign of [-1, 1] as const) {
    const frontX = sign * GOAL_LINE_X;
    const backX = sign * (GOAL_LINE_X + GOAL_DEPTH);
    const minX = Math.min(frontX, backX) - 0.25;
    const maxX = Math.max(frontX, backX) + 0.25;
    if (pos.x >= minX && pos.x <= maxX && Math.abs(pos.y) <= GOAL_HALF_WIDTH + 0.35) {
      // Only push out if behind the goal line or hitting side mesh
      const isBehindLine = sign === 1 ? pos.x > GOAL_LINE_X + 0.1 : pos.x < -GOAL_LINE_X - 0.1;
      if (isBehindLine) {
        const outSign = pos.y === 0 ? (Math.random() < 0.5 ? 1 : -1) : Math.sign(pos.y);
        if (Math.abs(pos.y) >= GOAL_HALF_WIDTH - 0.1) {
          pos.y = outSign * (GOAL_HALF_WIDTH + 0.42);
          if (pos.vy !== undefined) pos.vy = -pos.vy * 0.45;
        } else {
          pos.x = sign * (GOAL_LINE_X + GOAL_DEPTH + 0.32);
          pos.y += outSign * 0.04;
          if (pos.vx !== undefined) pos.vx = -pos.vx * 0.45;
        }
        hit = true;
      }
    }
  }
  return hit;
}

/**
 * Checks whether a segment (x1,y1)->(x2,y2) intersects an axis-aligned box.
 */
function segmentIntersectsBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return true;
}

/**
 * Routes skater movement targets cleanly around the exterior goal cages so nobody
 * ever gets trapped skating straight into the back netting.
 */
export function steerAroundGoalCages(
  x: number,
  y: number,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  for (const sign of [-1, 1] as const) {
    const frontX = sign * GOAL_LINE_X;
    const backX = sign * (GOAL_LINE_X + GOAL_DEPTH);
    const minX = Math.min(frontX, backX) - 0.55;
    const maxX = Math.max(frontX, backX) + 0.55;
    const halfY = GOAL_HALF_WIDTH + 0.65;
    const sideSign = y >= 0 ? 1 : -1;

    const isBehindLine = sign * x > GOAL_LINE_X - 0.25;
    const targetingFront = sign * targetX < GOAL_LINE_X + 0.3;

    if (isBehindLine && targetingFront && Math.abs(y) < halfY + 0.3) {
      return {
        x: sign * (GOAL_LINE_X + GOAL_DEPTH + 0.65),
        y: sideSign * (GOAL_HALF_WIDTH + 1.15),
      };
    }

    if (
      segmentIntersectsBox(x, y, targetX, targetY, minX, maxX, -halfY, halfY)
    ) {
      const chooseY =
        Math.abs(y) >= 0.15
          ? sideSign * (GOAL_HALF_WIDTH + 1.15)
          : (targetY >= 0 ? 1 : -1) * (GOAL_HALF_WIDTH + 1.15);
      if (Math.abs(y) < GOAL_HALF_WIDTH + 0.9) {
        return {
          x: sign * (isBehindLine ? GOAL_LINE_X + GOAL_DEPTH + 0.65 : GOAL_LINE_X - 0.6),
          y: chooseY,
        };
      }
      return {
        x: sign * (GOAL_LINE_X - 0.6),
        y: chooseY,
      };
    }
  }
  return { x: targetX, y: targetY };
}

/**
 * Advances a skater toward (targetX, targetY) using their real 24 sub-attributes
 * (RYC = top speed, ZRY = acceleration, AGI = turn responsiveness) and current Stamina.
 */
export function stepSkaterKinematics(
  sk: SimSkaterEntity,
  dt: number,
  isClutch: boolean,
  hasPuck: boolean,
  attDirForBlueLineHold: 1 | -1 | null = null
): { sharpStopSpray: boolean } {
  if (sk.celebrateSec > 0) sk.celebrateSec = Math.max(0, sk.celebrateSec - dt);
  if (sk.pickupCooldownSec > 0) sk.pickupCooldownSec = Math.max(0, sk.pickupCooldownSec - dt);

  if (sk.recoverySec > 0) {
    sk.recoverySec = Math.max(0, sk.recoverySec - dt);
    sk.vx *= Math.pow(0.12, dt);
    sk.vy *= Math.pow(0.12, dt);
    sk.x += sk.vx * dt;
    sk.y += sk.vy * dt;
    confineToRoundedRink(sk, 0.65, 0.25);
    return { sharpStopSpray: false };
  }

  const eff = getEffectiveSkaterSubAttributes(sk.slot.template, sk.slot.instance, {
    assignedSlot: sk.slot.assignedSlot,
    chemistryBonus: sk.slot.chemistryBonus,
    energy: sk.stamina,
    isClutchMoment: isClutch,
  });

  // Top speed 6.5 .. 9.3 m/s; puck carrier skates ~4% slower due to stickhandling
  const topSpeed =
    (6.4 + ((eff.ryc - 50) / 49) * 2.95) * (hasPuck ? 0.96 : 1.0);
  const accel = 11.5 + ((eff.zry - 50) / 49) * 8.5;
  const turnRate = 5.5 + ((eff.agi - 50) / 49) * 5.2;

  const navTarget = steerAroundGoalCages(sk.x, sk.y, sk.targetX, sk.targetY);
  const dx = navTarget.x - sk.x;
  const dy = navTarget.y - sk.y;
  const d = Math.hypot(dx, dy);

  let desiredVx = 0;
  let desiredVy = 0;
  if (d > 0.18) {
    const arriveScale = d < 1.8 ? clamp(d / 1.8, 0.22, 1.0) : 1.0;
    desiredVx = (dx / d) * topSpeed * arriveScale;
    desiredVy = (dy / d) * topSpeed * arriveScale;
  }

  // Authentic blue-line straddling / braking so off-puck skaters don't slide offside by inertia
  if (attDirForBlueLineHold !== null) {
    const relX = sk.x * attDirForBlueLineHold;
    const relVx = sk.vx * attDirForBlueLineHold;
    if (relX > BLUE_LINE_X - 1.35 && relVx > 0) {
      const margin = Math.max(0, BLUE_LINE_X - 0.22 - relX);
      const maxForwardSpd = margin < 0.12 ? 0 : Math.min(topSpeed, margin * 4.5);
      if (desiredVx * attDirForBlueLineHold > maxForwardSpd) {
        desiredVx = attDirForBlueLineHold * maxForwardSpd;
      }
      if (relX > BLUE_LINE_X - 0.95 && relVx > maxForwardSpd) {
        sk.vx = attDirForBlueLineHold * maxForwardSpd;
      }
    }
  }

  const dvx = desiredVx - sk.vx;
  const dvy = desiredVy - sk.vy;
  const dvMag = Math.hypot(dvx, dvy);
  const maxDelta = accel * dt;
  const sharpStopSpray = dvMag > 6.2 && Math.hypot(sk.vx, sk.vy) > 4.8;

  if (dvMag > maxDelta && dvMag > 0.0001) {
    sk.vx += (dvx / dvMag) * maxDelta;
    sk.vy += (dvy / dvMag) * maxDelta;
  } else {
    sk.vx = desiredVx;
    sk.vy = desiredVy;
  }

  sk.x += sk.vx * dt;
  sk.y += sk.vy * dt;

  // Hard clamp at blue line edge if skater started outside while holding the line
  if (attDirForBlueLineHold !== null && sk.x * attDirForBlueLineHold > BLUE_LINE_X - 0.15) {
    sk.x = attDirForBlueLineHold * (BLUE_LINE_X - 0.15);
    if (sk.vx * attDirForBlueLineHold > 0) sk.vx = 0;
  }

  confineToRoundedRink(sk, 0.65, 0.3);
  resolveExteriorGoalCageCollision(sk);

  const speed = Math.hypot(sk.vx, sk.vy);
  if (speed > 0.45) {
    const moveAng = Math.atan2(sk.vy, sk.vx);
    sk.heading = lerpAngle(sk.heading, moveAng, turnRate * dt);
  }
  sk.stickAngle = lerpAngle(sk.stickAngle, sk.heading + 0.28, turnRate * 1.15 * dt);

  return { sharpStopSpray };
}

/**
 * Soft separation pass so skaters don't stack on identical pixels.
 */
export function resolveSkaterSeparations(skaters: SimSkaterEntity[]): void {
  const minDist = 1.08;
  for (let i = 0; i < skaters.length; i++) {
    for (let j = i + 1; j < skaters.length; j++) {
      const a = skaters[i];
      const b = skaters[j];
      if (a.changingToSlot || b.changingToSlot) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.001 && d < minDist) {
        const push = (minDist - d) * 0.42;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
}

/**
 * Updates goalie crease positioning, angle tracking, depth (HLO) and lateralStress (PŘES).
 */
export function stepGoalieKinematics(
  g: SimGoalieEntity,
  puck: SimPuckState,
  dt: number,
  isClutch: boolean
): void {
  if (g.butterflySec > 0) g.butterflySec = Math.max(0, g.butterflySec - dt);
  if (g.pokeSec > 0) g.pokeSec = Math.max(0, g.pokeSec - dt);

  if (g.isOffIce) return;

  const bench = BENCH_DOORS[g.side];
  if (g.skatingToBench) {
    const dx = bench.x - g.x;
    const dy = bench.y - g.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.85) {
      g.isOffIce = true;
      g.vx = 0;
      g.vy = 0;
      return;
    }
    const spd = 6.2;
    g.vx = (dx / d) * spd;
    g.vy = (dy / d) * spd;
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.facingAngle = Math.atan2(dy, dx);
    return;
  }

  const eff = getEffectiveGoalieSubAttributes(g.slot.template, g.slot.instance, {
    assignedSlot: 'G',
    energy: g.stamina,
    isClutchMoment: isClutch,
  });

  const netX = g.side === 'HOME' ? -GOAL_LINE_X : GOAL_LINE_X;
  const inwardDir = g.side === 'HOME' ? 1 : -1;

  // Goalie depth (HLO): higher HLO challenges slightly further out toward top of crease when puck is far
  const distToPuck = dist2D(netX, 0, puck.x, puck.y);
  const challengeDepth =
    distToPuck < 22
      ? clamp(0.55 + ((eff.hlo - 50) / 49) * 0.85 * clamp(distToPuck / 12, 0.35, 1.05), 0.45, 1.65)
      : 0.55;

  const angToPuck = Math.atan2(puck.y, puck.x - netX);
  const rawTx = netX + Math.cos(angToPuck) * challengeDepth;
  const rawTy = clamp(Math.sin(angToPuck) * challengeDepth * 1.12, -1.25, 1.25);

  // Ensure goalie stays in front of goal line
  g.targetX =
    g.side === 'HOME'
      ? Math.max(netX + 0.32, Math.min(netX + 1.8, rawTx))
      : Math.min(netX - 0.32, Math.max(netX - 1.8, rawTx));
  g.targetY = rawTy;

  const slideSpeed = 3.8 + ((eff.pres - 50) / 49) * 3.4;
  const dx = g.targetX - g.x;
  const dy = g.targetY - g.y;
  const d = Math.hypot(dx, dy);

  if (d > 0.03) {
    const step = Math.min(d, slideSpeed * dt);
    g.vx = (dx / d) * (step / Math.max(0.001, dt));
    g.vy = (dy / d) * (step / Math.max(0.001, dt));
    g.x += (dx / d) * step;
    g.y += (dy / d) * step;
  } else {
    g.vx = 0;
    g.vy = 0;
  }

  // Lateral stress rises when goalie has a large lateral gap or is sliding fast side-to-side
  const instantLateralNeed = clamp(Math.abs(dy) / 1.15 + Math.abs(g.vy) / 5.5, 0, 1);
  if (instantLateralNeed > g.lateralStress) {
    g.lateralStress = clamp(lerpScalar(g.lateralStress, instantLateralNeed, dt * 7.5), 0, 1);
  } else {
    g.lateralStress = Math.max(0, g.lateralStress - dt * 1.15);
  }

  g.facingAngle =
    distToPuck < 30 ? angToPuck : inwardDir > 0 ? 0 : Math.PI;
}

function lerpScalar(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Spatial Pass Corridor Analysis — evaluates actual 2D defender positions & stick reach
 * along the line [from -> to].
 */
export interface PassCorridorEvaluation {
  distanceMeters: number;
  interceptor: SimSkaterEntity | null;
  interceptorPerpDist: number;
  /** 0 (completely wide open) .. 1 (stick directly blocking the lane) */
  laneRisk01: number;
  /** Additive duel modifier in [-9 .. +8] derived from real on-ice spacing */
  geometryBonus: number;
  laneStatus: 'OPEN' | 'CONTESTED' | 'TIGHT';
}

export function evaluatePassCorridor(
  from: { x: number; y: number },
  to: { x: number; y: number },
  opponents: SimSkaterEntity[],
  isSaucer = false
): PassCorridorEvaluation {
  const segX = to.x - from.x;
  const segY = to.y - from.y;
  const lenSq = segX * segX + segY * segY;
  const len = Math.sqrt(Math.max(0.0001, lenSq));

  let closest: SimSkaterEntity | null = null;
  let minEffectiveGap = 999;
  let bestPerpDist = 999;

  for (const opp of opponents) {
    if (opp.changingToSlot || opp.recoverySec > 0) continue;
    const t = clamp(((opp.x - from.x) * segX + (opp.y - from.y) * segY) / lenSq, 0.08, 0.94);
    const projX = from.x + segX * t;
    const projY = from.y + segY * t;
    const perpDist = dist2D(opp.x, opp.y, projX, projY);

    const eff = getEffectiveSkaterSubAttributes(opp.slot.template, opp.slot.instance, {
      energy: opp.stamina,
    });
    const stickReach = 1.15 + ((eff.vyp + eff.poz - 100) / 98) * 0.65;
    const effectiveGap = perpDist - stickReach * (isSaucer ? 0.68 : 1.0);

    if (effectiveGap < minEffectiveGap) {
      minEffectiveGap = effectiveGap;
      closest = opp;
      bestPerpDist = perpDist;
    }
  }

  const rawRisk = closest ? clamp(1 - (minEffectiveGap + 0.85) / 2.65, 0.06, 0.92) : 0.08;
  const distPenalty = len > 15 ? clamp((len - 15) * 0.018, 0, 0.16) : 0;
  const laneRisk01 = clamp(rawRisk + distPenalty, 0.06, 0.94);
  const geometryBonus = Math.round((0.46 - laneRisk01) * 17);
  const laneStatus: PassCorridorEvaluation['laneStatus'] =
    laneRisk01 < 0.34 ? 'OPEN' : laneRisk01 < 0.62 ? 'CONTESTED' : 'TIGHT';

  return {
    distanceMeters: Math.round(len * 10) / 10,
    interceptor: closest,
    interceptorPerpDist: Math.round(bestPerpDist * 10) / 10,
    laneRisk01,
    geometryBonus: clamp(geometryBonus, -9, 8),
    laneStatus,
  };
}

/**
 * Spatial Shot Cone & Screen Analysis — checks distance, shooting angle,
 * defender in blocking lane, teammate screening the goalie, and goalie displacement.
 */
export interface ShotGeometryEvaluation {
  distanceMeters: number;
  /** 1.0 = prime central slot, 0.25 = sharp corner angle */
  angleQuality01: number;
  blocker: SimSkaterEntity | null;
  blockRisk01: number;
  screener: SimSkaterEntity | null;
  isGoalieScreened: boolean;
  /** 0..1: how displaced / sliding the goalie currently is relative to the shot line */
  goalieDisplacement01: number;
  geometryBonus: number;
}

export function evaluateShotGeometry(
  shooterPos: { x: number; y: number },
  targetGoalSide: 'HOME' | 'AWAY',
  teammates: SimSkaterEntity[],
  opponents: SimSkaterEntity[],
  goalie: SimGoalieEntity,
  shooterId?: string
): ShotGeometryEvaluation {
  const netX = targetGoalSide === 'HOME' ? -GOAL_LINE_X : GOAL_LINE_X;
  const netY = 0;
  const dx = netX - shooterPos.x;
  const dy = netY - shooterPos.y;
  const lenSq = dx * dx + dy * dy;
  const dist = Math.sqrt(Math.max(0.0001, lenSq));

  // Angle quality: central slot within 35 deg = 1.0; extreme boards > 70 deg drops sharply
  const absAngle = Math.atan2(Math.abs(shooterPos.y), Math.max(0.4, Math.abs(netX - shooterPos.x)));
  const angleQuality01 = clamp(1.12 - (absAngle / (Math.PI * 0.48)) * 0.85, 0.2, 1.0);

  // Check opponents in blocking lane (primarily first 65% of shot path)
  let blocker: SimSkaterEntity | null = null;
  let minBlockGap = 999;
  for (const opp of opponents) {
    if (opp.changingToSlot || opp.recoverySec > 0) continue;
    const t = ((opp.x - shooterPos.x) * dx + (opp.y - shooterPos.y) * dy) / lenSq;
    if (t < 0.08 || t > 0.82) continue;
    const projX = shooterPos.x + dx * t;
    const projY = shooterPos.y + dy * t;
    const perp = dist2D(opp.x, opp.y, projX, projY);
    if (perp < minBlockGap) {
      minBlockGap = perp;
      blocker = opp;
    }
  }
  const blockRisk01 = blocker && minBlockGap < 1.85 ? clamp(1 - minBlockGap / 1.95, 0.08, 0.88) : 0.05;

  // Check teammates screening within 5.5 m of the net inside vision cone
  let screener: SimSkaterEntity | null = null;
  let bestScreenDist = 999;
  for (const tm of teammates) {
    if (tm.id === shooterId || tm.changingToSlot) continue;
    const distFromNet = dist2D(tm.x, tm.y, netX, netY);
    if (distFromNet > 5.6 || distFromNet >= dist - 1.0) continue;
    const t = clamp(((tm.x - shooterPos.x) * dx + (tm.y - shooterPos.y) * dy) / lenSq, 0.2, 0.96);
    const projX = shooterPos.x + dx * t;
    const projY = shooterPos.y + dy * t;
    const perp = dist2D(tm.x, tm.y, projX, projY);
    if (perp < 1.55 && perp < bestScreenDist) {
      bestScreenDist = perp;
      screener = tm;
    }
  }

  // Goalie displacement relative to ideal angle bisector + lateralStress
  let goalieDisplacement01 = 0;
  if (!goalie.isOffIce && !goalie.skatingToBench) {
    const idealAng = Math.atan2(shooterPos.y - netY, shooterPos.x - netX);
    const idealGx = netX + Math.cos(idealAng) * 1.0;
    const idealGy = netY + Math.sin(idealAng) * 0.95;
    const posErr = dist2D(goalie.x, goalie.y, idealGx, idealGy);
    goalieDisplacement01 = clamp(posErr / 1.55 * 0.65 + goalie.lateralStress * 0.55, 0, 1);
  } else {
    goalieDisplacement01 = 1.0;
  }

  const distFactor = dist < 8.5 ? 3 : dist < 13.5 ? 1 : dist > 18 ? -2 : 0;
  const angleFactor = Math.round((angleQuality01 - 0.58) * 8);
  const openWindowBonus = Math.round(goalieDisplacement01 * 5);
  const blockPenalty = Math.round(blockRisk01 * 4);
  const geometryBonus = clamp(distFactor + angleFactor + openWindowBonus - blockPenalty, -8, 9);

  return {
    distanceMeters: Math.round(dist * 10) / 10,
    angleQuality01,
    blocker: blockRisk01 >= 0.16 ? blocker : null,
    blockRisk01,
    screener,
    isGoalieScreened: Boolean(screener),
    goalieDisplacement01,
    geometryBonus,
  };
}
