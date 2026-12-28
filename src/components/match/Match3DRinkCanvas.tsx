import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MatchRosterSlot } from '../../engine/matchEngine';
import {
  KEY_MOMENT_SCENARIOS,
  MomentRoleContext,
  MomentVisualOutcome,
} from '../../engine/matchMoments';
import { audio } from '../../audio/audioEngine';
import {
  JerseyPalette,
  Match2DRinkCanvasProps,
  buildFormationSkaters,
  findSkaterIndex,
  resolveMatchJerseys,
} from './Match2DRinkCanvas';

const RINK_W = 14.4;
const RINK_L = 13.4;
const HALF_W = RINK_W / 2;
const BACK_Z = -RINK_L / 2; // -6.7
const FRONT_Z = RINK_L / 2; // +6.7
const CORNER_R = 3.2;
const GOAL_Z = -4.2;
const BLUE_Z = 5.3;
const SLAB_DEPTH = 0.85;
const TOTAL_DURATION_MS = 4800;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
const easeOutCubic = (t: number) => {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
};

interface DisposableBag {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
}

function trackGeo<T extends THREE.BufferGeometry>(bag: DisposableBag, geo: T): T {
  bag.geometries.push(geo);
  return geo;
}

function trackMat<T extends THREE.Material>(bag: DisposableBag, mat: T): T {
  bag.materials.push(mat);
  return mat;
}

function trackTex<T extends THREE.Texture>(bag: DisposableBag, tex: T): T {
  bag.textures.push(tex);
  return tex;
}

function disposeBag(bag: DisposableBag): void {
  for (const g of bag.geometries) g.dispose();
  for (const m of bag.materials) m.dispose();
  for (const t of bag.textures) t.dispose();
  bag.geometries.length = 0;
  bag.materials.length = 0;
  bag.textures.length = 0;
}

/** Procedural ice surface albedo + roughness maps with rink markings and skate grooves. */
function createIceTextures(bag: DisposableBag): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const W = 1024;
  const H = 1024;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = W;
  albedoCanvas.height = H;
  const ctx = albedoCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext('2d')!;

  const wxToPx = (wx: number) => ((wx + HALF_W) / RINK_W) * W;
  const wzToPy = (wz: number) => ((wz - BACK_Z) / RINK_L) * H;
  const scaleX = (len: number) => (len / RINK_W) * W;
  const scaleZ = (len: number) => (len / RINK_L) * H;

  // Base glossy icy gradient
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, W * 0.05, W * 0.5, H * 0.5, W * 0.72);
  grad.addColorStop(0, '#eaf4fc');
  grad.addColorStop(0.55, '#d5e7f6');
  grad.addColorStop(1, '#aac7e0');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Base roughness (lower = glossier clearcoat)
  rctx.fillStyle = '#383838';
  rctx.fillRect(0, 0, W, H);

  // Subtle ambient vignette along edges & behind goal
  const edgeGrad = ctx.createLinearGradient(0, 0, 0, H);
  edgeGrad.addColorStop(0, 'rgba(15, 32, 62, 0.24)');
  edgeGrad.addColorStop(0.14, 'rgba(15, 32, 62, 0.02)');
  edgeGrad.addColorStop(0.88, 'rgba(15, 32, 62, 0.04)');
  edgeGrad.addColorStop(1, 'rgba(8, 22, 48, 0.22)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle skate scratches (deterministic pseudo-random so it stays crisp and consistent)
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i++) {
    const sx = rand() * W;
    const sy = H * 0.14 + rand() * H * 0.78;
    const rad = 35 + rand() * 110;
    const a0 = rand() * Math.PI * 2;
    const a1 = a0 + 0.35 + rand() * 0.75;
    ctx.strokeStyle = `rgba(255,255,255,${0.08 + rand() * 0.14})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, a0, a1);
    ctx.stroke();

    rctx.strokeStyle = `rgba(170,170,170,${0.12 + rand() * 0.16})`;
    rctx.lineWidth = 1.2 + rand() * 1.6;
    rctx.beginPath();
    rctx.arc(sx, sy, rad, a0, a1);
    rctx.stroke();
  }

  // Goal line (crimson red)
  const gy = wzToPy(GOAL_Z);
  ctx.fillStyle = 'rgba(218, 41, 56, 0.86)';
  ctx.fillRect(0, gy - 5, W, 10);

  // Blue line (rich electric hockey blue)
  const by = wzToPy(BLUE_Z);
  ctx.fillStyle = 'rgba(14, 116, 224, 0.92)';
  ctx.fillRect(0, by - 12, W, 24);
  // Subtle glow halo along blue line
  ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.fillRect(0, by - 22, W, 44);

  // Goal crease (semi-circle + slight flat apron)
  const gx = wxToPx(0);
  const creaseRx = scaleX(1.78);
  const creaseRz = scaleZ(1.48);
  ctx.save();
  ctx.fillStyle = 'rgba(56, 162, 232, 0.42)';
  ctx.strokeStyle = 'rgba(218, 41, 56, 0.9)';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.ellipse(gx, gy, creaseRx, creaseRz, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Faceoff circles (left & right)
  const drawFaceoffCircle = (cxWorld: number, czWorld: number) => {
    const cxp = wxToPx(cxWorld);
    const cyp = wzToPy(czWorld);
    const rx = scaleX(2.15);
    const ry = scaleZ(2.15);

    ctx.save();
    ctx.strokeStyle = 'rgba(218, 41, 56, 0.82)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner hash marks
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      for (const hOff of [-0.14, 0.14]) {
        const hx = cxp + side * (rx + 18);
        const hy = cyp + hOff * ry * 2;
        ctx.beginPath();
        ctx.moveTo(hx - side * 14, hy);
        ctx.lineTo(hx + side * 6, hy);
        ctx.stroke();
      }
    }

    // Center dot
    ctx.fillStyle = 'rgba(218, 41, 56, 0.92)';
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, scaleX(0.24), scaleZ(0.24), 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle L-brackets near dot
    ctx.strokeStyle = 'rgba(218, 41, 56, 0.72)';
    ctx.lineWidth = 3.5;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const bx = cxp + sx * scaleX(0.45);
        const bby = cyp + sy * scaleZ(0.32);
        ctx.beginPath();
        ctx.moveTo(bx, bby + sy * 16);
        ctx.lineTo(bx, bby);
        ctx.lineTo(bx + sx * 22, bby);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  drawFaceoffCircle(-3.6, -0.35);
  drawFaceoffCircle(3.6, -0.35);

  // Subtle crease scuffing in roughness map
  rctx.fillStyle = 'rgba(210, 210, 210, 0.35)';
  rctx.beginPath();
  rctx.ellipse(gx, gy + scaleZ(0.55), creaseRx * 1.15, creaseRz * 1.15, 0, 0, Math.PI, false);
  rctx.fill();

  const map = trackTex(bag, new THREE.CanvasTexture(albedoCanvas));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = trackTex(bag, new THREE.CanvasTexture(roughCanvas));
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

/** Procedural crisp jersey texture with shoulder yoke, stripes, and bold player number. */
function createJerseyTexture(
  bag: DisposableBag,
  kit: JerseyPalette,
  numberText: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = kit.body;
  ctx.fillRect(0, 0, 256, 128);

  // Shoulder yoke trim
  ctx.fillStyle = kit.trim;
  ctx.fillRect(0, 0, 256, 22);

  // Waist stripes
  ctx.fillRect(0, 96, 256, 12);
  ctx.fillStyle = kit.text;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, 92, 256, 4);
  ctx.fillRect(0, 108, 256, 4);
  ctx.globalAlpha = 1;

  // Front & back numbers (wrapped around cylinder UVs)
  ctx.fillStyle = kit.text;
  ctx.font = '900 54px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numberText, 64, 58);
  ctx.fillText(numberText, 192, 58);

  const tex = trackTex(bag, new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural cross-hatched hockey net mesh texture. */
function createNetTexture(bag: DisposableBag): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i <= 128; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }
  const tex = trackTex(bag, new THREE.CanvasTexture(c));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Floating crisp number tag sprite above key actors. */
function createBadgeSprite(
  bag: DisposableBag,
  label: string,
  accentHex: string
): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 56;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(6, 14, 30, 0.86)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 180, 44, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 96, 29);

  const tex = trackTex(bag, new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = trackMat(
    bag,
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.48, 0.43, 1);
  sprite.renderOrder = 20;
  return sprite;
}

/** Builds a rounded cutaway hockey zone shape (XY plane, mapped later to XZ). */
function createZoneShape(width: number, length: number, cornerR: number): THREE.Shape {
  const hw = width / 2;
  const hl = length / 2;
  const shape = new THREE.Shape();
  // Note: When rotated -Math.PI/2 around X, shape +Y maps to world -Z (goal end).
  shape.moveTo(-hw, -hl);
  shape.lineTo(hw, -hl);
  shape.lineTo(hw, hl - cornerR);
  shape.quadraticCurveTo(hw, hl, hw - cornerR, hl);
  shape.lineTo(-hw + cornerR, hl);
  shape.quadraticCurveTo(-hw, hl, -hw, hl - cornerR);
  shape.closePath();
  return shape;
}

/** Generates perimeter points along the back end & both side walls (open at front blue line). */
function sampleBoardPerimeter(width: number, length: number, cornerR: number): THREE.Vector2[] {
  const hw = width / 2;
  const hl = length / 2;
  const pts: THREE.Vector2[] = [];

  const pushArc = (cx: number, cz: number, start: number, end: number, steps: number) => {
    for (let i = 0; i <= steps; i++) {
      const a = start + ((end - start) * i) / steps;
      pts.push(new THREE.Vector2(cx + Math.cos(a) * cornerR, cz + Math.sin(a) * cornerR));
    }
  };

  // Start at front-left (open side) -> go to back-left corner -> back wall -> back-right -> front-right
  pts.push(new THREE.Vector2(-hw, hl));
  pts.push(new THREE.Vector2(-hw, -hl + cornerR));
  pushArc(-hw + cornerR, -hl + cornerR, Math.PI, Math.PI * 1.5, 10);
  pushArc(hw - cornerR, -hl + cornerR, Math.PI * 1.5, Math.PI * 2, 10);
  pts.push(new THREE.Vector2(hw, hl));
  return pts;
}

interface SkaterRig {
  root: THREE.Group;
  body: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  stickPivot: THREE.Group;
  haloGroup: THREE.Group;
  haloMat: THREE.MeshBasicMaterial;
}

function createSkaterRig(
  bag: DisposableBag,
  kit: JerseyPalette,
  numberText: string,
  highlightColor: string | null,
  badgeText: string | null
): SkaterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.0;
  root.add(body);

  const jerseyTex = createJerseyTexture(bag, kit, numberText);
  const bodyMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({
      map: jerseyTex,
      roughness: 0.56,
      metalness: 0.08,
    })
  );
  const pantsMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.65, metalness: 0.05 })
  );
  const sockMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: kit.body, roughness: 0.6, metalness: 0.05 })
  );
  const trimMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: kit.trim, roughness: 0.42, metalness: 0.12 })
  );
  const helmetMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: kit.helmet, roughness: 0.25, metalness: 0.25 })
  );
  const skinMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.72, metalness: 0.02 })
  );
  const bladeMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.18, metalness: 0.92 })
  );
  const stickMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.32, metalness: 0.35 })
  );
  const tapeMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8, metalness: 0.0 })
  );
  const visorMat = trackMat(
    bag,
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.48,
      roughness: 0.08,
      metalness: 0.1,
    })
  );

  // Legs with skates & stripes
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.72, 0);

    const thigh = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.11, 0.095, 0.36, 10)), pantsMat);
    thigh.position.set(0, -0.18, 0.03);
    thigh.rotation.x = -0.18;
    thigh.castShadow = true;
    leg.add(thigh);

    const shin = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.092, 0.072, 0.34, 10)), sockMat);
    shin.position.set(0, -0.46, 0.02);
    shin.rotation.x = 0.22;
    shin.castShadow = true;
    leg.add(shin);

    const stripe = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.086, 0.083, 0.07, 10)), trimMat);
    stripe.position.set(0, -0.43, 0.025);
    stripe.rotation.x = 0.22;
    leg.add(stripe);

    const boot = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.11, 0.1, 0.25)), pantsMat);
    boot.position.set(0, -0.64, -0.05);
    boot.castShadow = true;
    leg.add(boot);

    const blade = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.022, 0.035, 0.28)), bladeMat);
    blade.position.set(0, -0.70, -0.05);
    leg.add(blade);

    return leg;
  };

  const leftLeg = makeLeg(-0.14);
  const rightLeg = makeLeg(0.14);
  body.add(leftLeg, rightLeg);

  // Pelvis / pants
  const hips = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.24, 0.22, 0.22, 12)), pantsMat);
  hips.position.set(0, 0.78, 0);
  hips.scale.set(1.08, 1, 0.85);
  hips.castShadow = true;
  body.add(hips);

  // Athletic leaning torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  torsoGroup.rotation.x = -0.18;
  body.add(torsoGroup);

  const torso = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.27, 0.22, 0.56, 14)), bodyMat);
  torso.position.y = 0.26;
  torso.scale.set(1.16, 1, 0.78);
  torso.castShadow = true;
  torsoGroup.add(torso);

  const shoulderPad = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.62, 0.14, 0.34)), trimMat);
  shoulderPad.position.y = 0.48;
  shoulderPad.castShadow = true;
  torsoGroup.add(shoulderPad);

  // Head + Helmet + Visor
  const head = new THREE.Mesh(trackGeo(bag, new THREE.SphereGeometry(0.15, 14, 12)), skinMat);
  head.position.set(0, 0.69, -0.02);
  head.castShadow = true;
  torsoGroup.add(head);

  const helmet = new THREE.Mesh(
    trackGeo(bag, new THREE.SphereGeometry(0.168, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    helmetMat
  );
  helmet.position.set(0, 0.71, -0.01);
  helmet.castShadow = true;
  torsoGroup.add(helmet);

  const visor = new THREE.Mesh(
    trackGeo(bag, new THREE.CylinderGeometry(0.165, 0.165, 0.08, 14, 1, true, Math.PI * 0.7, Math.PI * 0.6)),
    visorMat
  );
  visor.position.set(0, 0.69, -0.02);
  torsoGroup.add(visor);

  // Arms & Gloves
  const addArm = (x: number, rotX: number, rotZ: number) => {
    const arm = new THREE.Group();
    arm.position.set(x, 0.44, -0.02);
    arm.rotation.set(rotX, 0, rotZ);
    const sleeve = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.082, 0.068, 0.44, 10)), sockMat);
    sleeve.position.y = -0.2;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const glove = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.11, 0.13, 0.13)), pantsMat);
    glove.position.y = -0.44;
    arm.add(glove);
    torsoGroup.add(arm);
  };
  addArm(-0.31, -0.78, -0.18);
  addArm(0.31, -0.95, 0.25);

  // Hockey stick pivot
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0.24, 0.18, -0.22);
  torsoGroup.add(stickPivot);

  const shaft = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.036, 0.036, 1.38)), stickMat);
  shaft.position.set(0.04, -0.32, -0.48);
  shaft.rotation.set(0.56, 0.08, 0);
  shaft.castShadow = true;
  stickPivot.add(shaft);

  const stickBlade = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.032, 0.11, 0.34)), tapeMat);
  stickBlade.position.set(0.02, -0.68, -1.04);
  stickBlade.rotation.y = -0.45;
  stickBlade.castShadow = true;
  stickPivot.add(stickBlade);

  // Subtle dark contact shadow disc directly on ice
  const shadowMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: 0x061020,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    })
  );
  const contactShadow = new THREE.Mesh(trackGeo(bag, new THREE.CircleGeometry(0.42, 20)), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.014;
  root.add(contactShadow);

  // Glowing Tactical Aura Ring (active skater / defender)
  const haloGroup = new THREE.Group();
  haloGroup.position.y = 0.024;
  const ringColor = highlightColor ?? '#38bdf8';
  const haloMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: highlightColor ? 0.92 : 0,
      depthWrite: false,
    })
  );
  const outerRing = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.58, 0.72, 36)), haloMat);
  outerRing.rotation.x = -Math.PI / 2;
  haloGroup.add(outerRing);

  const innerFillMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: highlightColor ? 0.18 : 0,
      depthWrite: false,
    })
  );
  const innerFill = new THREE.Mesh(trackGeo(bag, new THREE.CircleGeometry(0.58, 32)), innerFillMat);
  innerFill.rotation.x = -Math.PI / 2;
  haloGroup.add(innerFill);
  haloGroup.visible = Boolean(highlightColor);
  root.add(haloGroup);

  if (badgeText) {
    const badge = createBadgeSprite(bag, badgeText, ringColor);
    badge.position.set(0, 2.08, 0);
    root.add(badge);
  }

  return { root, body, leftLeg, rightLeg, stickPivot, haloGroup, haloMat };
}

interface GoalieRig {
  root: THREE.Group;
  body: THREE.Group;
  leftPad: THREE.Mesh;
  rightPad: THREE.Mesh;
  stickGroup: THREE.Group;
  haloMat: THREE.MeshBasicMaterial;
}

function createGoalieRig(
  bag: DisposableBag,
  kit: JerseyPalette,
  numberText: string,
  accentHex: string
): GoalieRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const padMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42, metalness: 0.06 })
  );
  const padStripeMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: kit.body, roughness: 0.45, metalness: 0.08 })
  );
  const jerseyTex = createJerseyTexture(bag, kit, numberText);
  const jerseyMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ map: jerseyTex, roughness: 0.56, metalness: 0.08 })
  );
  const maskMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.25, metalness: 0.2 })
  );
  const stickMat = trackMat(
    bag,
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4, metalness: 0.15 })
  );

  const buildPad = (xOff: number) => {
    const pad = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.28, 0.72, 0.18)), padMat);
    pad.position.set(xOff, 0.36, 0.08);
    pad.castShadow = true;
    const stripe = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.29, 0.16, 0.19)), padStripeMat);
    stripe.position.set(0, 0.14, 0.01);
    pad.add(stripe);
    return pad;
  };
  const leftPad = buildPad(-0.24);
  const rightPad = buildPad(0.24);
  body.add(leftPad, rightPad);

  const torso = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.35, 0.32, 0.64, 14)), jerseyMat);
  torso.position.set(0, 0.94, 0);
  torso.scale.set(1.22, 1, 0.85);
  torso.castShadow = true;
  body.add(torso);

  const mask = new THREE.Mesh(trackGeo(bag, new THREE.SphereGeometry(0.18, 14, 12)), maskMat);
  mask.position.set(0, 1.44, 0.04);
  mask.scale.set(0.95, 1.08, 1.1);
  mask.castShadow = true;
  body.add(mask);

  // Catcher glove (left) & Blocker (right)
  const catcher = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.22, 0.28, 0.14)), padMat);
  catcher.position.set(-0.54, 0.96, 0.2);
  catcher.rotation.z = 0.25;
  catcher.castShadow = true;
  body.add(catcher);

  const blocker = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.2, 0.32, 0.12)), padStripeMat);
  blocker.position.set(0.52, 0.88, 0.22);
  blocker.castShadow = true;
  body.add(blocker);

  const stickGroup = new THREE.Group();
  stickGroup.position.set(0.45, 0.56, 0.22);
  const paddle = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.1, 0.52, 0.04)), stickMat);
  paddle.position.set(0, -0.34, 0.2);
  paddle.rotation.x = -0.35;
  const gBlade = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.38, 0.14, 0.05)), padMat);
  gBlade.position.set(-0.14, -0.52, 0.36);
  stickGroup.add(paddle, gBlade);
  body.add(stickGroup);

  const shadowMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({ color: 0x061020, transparent: true, opacity: 0.42, depthWrite: false })
  );
  const shadow = new THREE.Mesh(trackGeo(bag, new THREE.CircleGeometry(0.62, 24)), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  const haloMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: accentHex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  const halo = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.76, 0.9, 36)), haloMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.025;
  root.add(halo);

  const badge = createBadgeSprite(bag, `#${numberText} G`, accentHex);
  badge.position.set(0, 1.98, 0);
  root.add(badge);

  return { root, body, leftPad, rightPad, stickGroup, haloMat };
}

interface ParticleSystem {
  points: THREE.Points;
  spawn: (origin: THREE.Vector3, count: number, colorHex: number, speed: number, upBias: number) => void;
  update: (dt: number) => void;
}

function createParticleSystem(bag: DisposableBag, maxCount: number): ParticleSystem {
  const positions = new Float32Array(maxCount * 3);
  const colors = new Float32Array(maxCount * 3);
  const velocities: THREE.Vector3[] = [];
  const life = new Float32Array(maxCount);

  for (let i = 0; i < maxCount; i++) {
    positions[i * 3 + 1] = -999;
    velocities.push(new THREE.Vector3());
  }

  const geo = trackGeo(bag, new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = trackMat(
    bag,
    new THREE.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  const points = new THREE.Points(geo, mat);
  let cursor = 0;
  const tmpColor = new THREE.Color();

  return {
    points,
    spawn(origin, count, colorHex, speed, upBias) {
      tmpColor.setHex(colorHex);
      for (let i = 0; i < count; i++) {
        const idx = cursor;
        cursor = (cursor + 1) % maxCount;
        positions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.16;
        positions[idx * 3 + 1] = origin.y + Math.random() * 0.08;
        positions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.16;
        velocities[idx].set(
          (Math.random() - 0.5) * speed,
          upBias + Math.random() * speed * 0.65,
          (Math.random() - 0.5) * speed
        );
        colors[idx * 3] = tmpColor.r;
        colors[idx * 3 + 1] = tmpColor.g;
        colors[idx * 3 + 2] = tmpColor.b;
        life[idx] = 0.45 + Math.random() * 0.4;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    update(dt) {
      let dirty = false;
      for (let i = 0; i < maxCount; i++) {
        if (life[i] <= 0) continue;
        dirty = true;
        life[i] -= dt;
        if (life[i] <= 0) {
          positions[i * 3 + 1] = -999;
          continue;
        }
        velocities[i].y -= 3.8 * dt;
        positions[i * 3] += velocities[i].x * dt;
        positions[i * 3 + 1] = Math.max(0.02, positions[i * 3 + 1] + velocities[i].y * dt);
        positions[i * 3 + 2] += velocities[i].z * dt;
      }
      if (dirty) geo.attributes.position.needsUpdate = true;
    },
  };
}

export const Match3DRinkCanvas: React.FC<Match2DRinkCanvasProps> = ({
  mode,
  playKind,
  userTeam,
  aiTeam,
  userLine,
  aiLine,
  activeUserSlot,
  activeOpponentSlot,
  visualOutcome,
  postSide,
  compact = false,
  isPowerPlay = false,
  strengthLabel,
  defGoaliePulled = false,
  hitPost = false,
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
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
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

  useEffect(() => {
    setResultOverlay(null);
  }, [mode, playKind, visualOutcome, goalScoredBy, hitPost]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bag: DisposableBag = { geometries: [], materials: [], textures: [] };
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    setWebglError(false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040a16);
    scene.fog = new THREE.FogExp2(0x040a16, 0.02);

    const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.5, 90);
    const baseCamPos = new THREE.Vector3(0.4, 9.6, 14.8);
    const baseCamTarget = new THREE.Vector3(0, 0.4, -0.5);
    camera.position.copy(baseCamPos);
    camera.lookAt(baseCamTarget);

    // Arena Lighting
    const hemi = new THREE.HemisphereLight(0xcbe6ff, 0x0b162a, 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf1f7ff, 1.65);
    keyLight.position.set(6, 15, 7);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 36;
    const sc = 9.5;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x8ec5ff, 0.65);
    fillLight.position.set(-7, 10, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.72);
    rimLight.position.set(0, 6, -12);
    scene.add(rimLight);

    // Dynamic red goal lamp light behind the net
    const goalLight = new THREE.PointLight(0xff1e2d, 0, 12, 1.6);
    goalLight.position.set(0, 2.5, GOAL_Z - 1.35);
    scene.add(goalLight);

    // Subtle volumetric spotlight cones overhead
    const coneMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.035,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    for (const sx of [-4.2, 4.2]) {
      const cone = new THREE.Mesh(trackGeo(bag, new THREE.ConeGeometry(4.2, 11, 24, 1, true)), coneMat);
      cone.position.set(sx, 6.2, -1.6);
      cone.rotation.z = sx * -0.03;
      scene.add(cone);
    }

    // Floating cutaway rink slab
    const zoneShape = createZoneShape(RINK_W, RINK_L, CORNER_R);
    const slabGeo = trackGeo(
      bag,
      new THREE.ExtrudeGeometry(zoneShape, {
        depth: SLAB_DEPTH,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.08,
        bevelSegments: 2,
      })
    );
    slabGeo.rotateX(-Math.PI / 2);
    const slabMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x0e1a2f, roughness: 0.52, metalness: 0.35 })
    );
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -SLAB_DEPTH - 0.09;
    slab.receiveShadow = true;
    scene.add(slab);

    // Glowing cyan lower trim around slab
    const trimShapePts = sampleBoardPerimeter(RINK_W + 0.16, RINK_L + 0.16, CORNER_R + 0.08);
    const trimVecs = [
      ...trimShapePts.map((p) => new THREE.Vector3(p.x, -SLAB_DEPTH + 0.04, p.y)),
      new THREE.Vector3(-HALF_W - 0.08, -SLAB_DEPTH + 0.04, FRONT_Z + 0.08),
    ];
    const trimLineGeo = trackGeo(bag, new THREE.BufferGeometry().setFromPoints(trimVecs));
    const trimLineMat = trackMat(
      bag,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
    );
    scene.add(new THREE.Line(trimLineGeo, trimLineMat));

    // Procedural PBR ice plane
    const { map: iceMap, roughnessMap: iceRoughMap } = createIceTextures(bag);
    const iceShapeGeo = trackGeo(bag, new THREE.ShapeGeometry(zoneShape, 24));
    // Re-normalize UVs to [0,1] across [-HALF_W..HALF_W] x [-RINK_L/2..RINK_L/2]
    const posAttr = iceShapeGeo.attributes.position;
    const uvAttr = iceShapeGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const sx = posAttr.getX(i);
      const sy = posAttr.getY(i);
      uvAttr.setXY(i, (sx + HALF_W) / RINK_W, (sy + RINK_L / 2) / RINK_L);
    }
    iceShapeGeo.rotateX(-Math.PI / 2);

    const iceMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        map: iceMap,
        roughnessMap: iceRoughMap,
        roughness: 0.28,
        metalness: 0.04,
        clearcoat: 0.92,
        clearcoatRoughness: 0.12,
      })
    );
    const iceMesh = new THREE.Mesh(iceShapeGeo, iceMat);
    iceMesh.position.y = 0.002;
    iceMesh.receiveShadow = true;
    scene.add(iceMesh);

    // Dasher boards + acrylic glass around back and sides (front stays open cutaway)
    const perim = sampleBoardPerimeter(RINK_W, RINK_L, CORNER_R);
    const kickMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55, metalness: 0.05 })
    );
    const boardMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.05 })
    );
    const capMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.1 })
    );
    const stanchionMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 })
    );
    const glassMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.16,
        roughness: 0.08,
        metalness: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );

    const addWallBand = (
      p1: THREE.Vector2,
      p2: THREE.Vector2,
      h: number,
      yCenter: number,
      mat: THREE.Material,
      thick = 0.14
    ) => {
      const dx = p2.x - p1.x;
      const dz = p2.y - p1.y;
      const len = Math.hypot(dx, dz);
      if (len < 0.01) return;
      const mesh = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(len + 0.02, h, thick)), mat);
      mesh.position.set((p1.x + p2.x) / 2, yCenter, (p1.y + p2.y) / 2);
      mesh.rotation.y = -Math.atan2(dz, dx);
      scene.add(mesh);
    };

    for (let i = 0; i < perim.length - 1; i++) {
      const p1 = perim[i];
      const p2 = perim[i + 1];
      addWallBand(p1, p2, 0.16, 0.08, kickMat, 0.16);
      addWallBand(p1, p2, 0.64, 0.48, boardMat, 0.14);
      addWallBand(p1, p2, 0.07, 0.835, capMat, 0.18);
      addWallBand(p1, p2, 1.38, 1.56, glassMat, 0.04);

      if (i % 3 === 0) {
        const post = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.05, 1.42, 0.08)), stanchionMat);
        post.position.set(p1.x, 1.58, p1.y);
        scene.add(post);
      }
    }

    // 3D Hockey Goal Net
    const goalGroup = new THREE.Group();
    goalGroup.position.set(0, 0, GOAL_Z);
    scene.add(goalGroup);

    const postMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.25, metalness: 0.65 })
    );
    const goalHalfW = 1.08;
    const goalH = 1.24;
    const goalDepth = 0.86;

    const addPipe = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r = 0.048) => {
      const v1 = new THREE.Vector3(x1, y1, z1);
      const v2 = new THREE.Vector3(x2, y2, z2);
      const dir = new THREE.Vector3().subVectors(v2, v1);
      const len = dir.length();
      const cyl = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(r, r, len, 10)), postMat);
      cyl.position.copy(v1).addScaledVector(dir, 0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
      cyl.castShadow = true;
      goalGroup.add(cyl);
    };
    addPipe(-goalHalfW, 0, 0, -goalHalfW, goalH, 0);
    addPipe(goalHalfW, 0, 0, goalHalfW, goalH, 0);
    addPipe(-goalHalfW, goalH, 0, goalHalfW, goalH, 0);
    addPipe(-goalHalfW, goalH, 0, -goalHalfW, goalH, -goalDepth * 0.72, 0.036);
    addPipe(goalHalfW, goalH, 0, goalHalfW, goalH, -goalDepth * 0.72, 0.036);
    addPipe(-goalHalfW, goalH, -goalDepth * 0.72, goalHalfW, goalH, -goalDepth * 0.72, 0.036);
    addPipe(-goalHalfW, 0, 0, -goalHalfW, 0, -goalDepth, 0.038);
    addPipe(goalHalfW, 0, 0, goalHalfW, 0, -goalDepth, 0.038);
    addPipe(-goalHalfW, 0, -goalDepth, goalHalfW, 0, -goalDepth, 0.038);

    const netTex = createNetTexture(bag);
    const netMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        map: netTex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const netBack = new THREE.Mesh(trackGeo(bag, new THREE.PlaneGeometry(goalHalfW * 2, goalH * 1.05)), netMat);
    netBack.position.set(0, goalH * 0.5, -goalDepth * 0.86);
    netBack.rotation.x = 0.22;
    goalGroup.add(netBack);

    const netTop = new THREE.Mesh(trackGeo(bag, new THREE.PlaneGeometry(goalHalfW * 2, goalDepth * 0.76)), netMat);
    netTop.position.set(0, goalH, -goalDepth * 0.36);
    netTop.rotation.x = -Math.PI / 2;
    goalGroup.add(netTop);

    for (const side of [-1, 1]) {
      const netSide = new THREE.Mesh(trackGeo(bag, new THREE.PlaneGeometry(goalDepth * 0.9, goalH)), netMat);
      netSide.position.set(side * goalHalfW, goalH * 0.5, -goalDepth * 0.42);
      netSide.rotation.y = Math.PI / 2;
      goalGroup.add(netSide);
    }

    // Physical glowing red goal lamp behind the glass
    const lampBase = new THREE.Mesh(
      trackGeo(bag, new THREE.CylinderGeometry(0.18, 0.22, 0.14, 14)),
      stanchionMat
    );
    lampBase.position.set(0, 2.38, BACK_Z + 0.1);
    scene.add(lampBase);

    const lampBulbMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({
        color: 0x6b1414,
        emissive: 0xff1122,
        emissiveIntensity: 0.08,
        roughness: 0.2,
      })
    );
    const lampBulb = new THREE.Mesh(trackGeo(bag, new THREE.SphereGeometry(0.2, 16, 12)), lampBulbMat);
    lampBulb.position.set(0, 2.54, BACK_Z + 0.1);
    scene.add(lampBulb);

    // Resolve team kits & players identically to Match2DRinkCanvas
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

    const resolvedOutcome: MomentVisualOutcome =
      visualOutcome ??
      (goalScoredBy === 'HOME'
        ? 'GOAL_HOME'
        : goalScoredBy === 'AWAY'
        ? 'GOAL_AWAY'
        : hitPost
        ? 'POST_HIT'
        : 'GOALIE_SAVE');

    const isPostOutcome = resolvedOutcome === 'POST_HIT';
    const attackerScores =
      mode === 'PLAYBACK' &&
      ((userAttacksTop && resolvedOutcome === 'GOAL_HOME') ||
        (!userAttacksTop && resolvedOutcome === 'GOAL_AWAY'));
    const postDir = (postSide ?? 'RIGHT') === 'LEFT' ? -1 : 1;

    const attOrdered = buildFormationSkaters(
      userAttacksTop ? userLine : aiLine,
      userAttacksTop ? userOnIce : aiOnIce,
      attSkaterCount ?? 3
    );
    const defOrdered = buildFormationSkaters(
      userAttacksTop ? aiLine : userLine,
      userAttacksTop ? aiOnIce : userOnIce,
      defSkaterCount ?? 2
    );

    const primaryActorIdx = userAttacksTop
      ? findSkaterIndex(attOrdered, activeUserSlot, 0)
      : findSkaterIndex(attOrdered, activeOpponentSlot, 0);
    const activeAttackerSlot: MatchRosterSlot =
      attOrdered[primaryActorIdx] ?? activeUserSlot;

    const chaserA: MatchRosterSlot | undefined = defOrdered[0];
    const chaserB: MatchRosterSlot | undefined = defOrdered[1];

    // Primary breakaway skater (always active foreground actor)
    const attackerRig = createSkaterRig(
      bag,
      attKit,
      String(activeAttackerSlot.template.number),
      '#22d3ee',
      `#${activeAttackerSlot.template.number} ${activeAttackerSlot.template.lastName}`
    );
    scene.add(attackerRig.root);

    // Chasing defenders
    const defenderRigs: Array<{ rig: SkaterRig; startX: number; startZ: number; endX: number; endZ: number }> = [];
    const chaserSpecs = [
      { slot: chaserA, sx: -2.4, sz: 4.5, ex: -1.45, ez: 0.9 },
      { slot: chaserB, sx: 2.35, sz: 4.9, ex: 1.55, ez: 1.45 },
    ];
    for (const sp of chaserSpecs) {
      if (!sp.slot) continue;
      const rig = createSkaterRig(
        bag,
        defKit,
        String(sp.slot.template.number),
        sp.slot === chaserA ? '#f43f5e' : null,
        sp.slot === chaserA ? `#${sp.slot.template.number} ${sp.slot.template.lastName}` : null
      );
      scene.add(rig.root);
      defenderRigs.push({
        rig,
        startX: sp.sx,
        startZ: sp.sz,
        endX: sp.ex,
        endZ: sp.ez,
      });
    }

    // Goalie
    const goalieRig = createGoalieRig(
      bag,
      defKit,
      String(topNetGoalie.template.number),
      '#f43f5e'
    );
    goalieRig.root.position.set(0, 0, GOAL_Z + 0.95);
    goalieRig.root.visible = !defGoaliePulled;
    scene.add(goalieRig.root);

    // Puck + glowing trail spheres
    const puckMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.28, metalness: 0.35 })
    );
    const puckMesh = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(0.14, 0.14, 0.065, 20)), puckMat);
    puckMesh.castShadow = true;
    scene.add(puckMesh);

    const puckRingMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, depthWrite: false })
    );
    const puckGlow = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.16, 0.23, 20)), puckRingMat);
    puckGlow.rotation.x = -Math.PI / 2;
    puckGlow.position.y = 0.03;
    puckMesh.add(puckGlow);

    // Puck flight trail beads
    const TRAIL_COUNT = 16;
    const trailNodes: THREE.Mesh[] = [];
    const trailGeo = trackGeo(bag, new THREE.SphereGeometry(0.085, 8, 8));
    for (let i = 0; i < TRAIL_COUNT; i++) {
      const m = trackMat(
        bag,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const node = new THREE.Mesh(trailGeo, m);
      node.position.y = -99;
      scene.add(node);
      trailNodes.push(node);
    }
    const trailHistory: THREE.Vector3[] = [];

    // Preview curved neon-cyan dashed trajectory arc
    const arcCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.35, 0.35, 2.55),
      new THREE.Vector3(0.45, 2.35, -0.8),
      new THREE.Vector3(0.48, 0.72, GOAL_Z + 0.08)
    );
    const arcPts = arcCurve.getPoints(48);
    const arcGeo = trackGeo(bag, new THREE.BufferGeometry().setFromPoints(arcPts));
    const arcMat = trackMat(
      bag,
      new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.36,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.92,
      })
    );
    const arcLine = new THREE.Line(arcGeo, arcMat);
    arcLine.computeLineDistances();
    arcLine.visible = mode === 'PREVIEW';
    scene.add(arcLine);

    const arcOrbMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.95 })
    );
    const arcOrb = new THREE.Mesh(trackGeo(bag, new THREE.SphereGeometry(0.11, 12, 12)), arcOrbMat);
    arcOrb.visible = mode === 'PREVIEW';
    scene.add(arcOrb);

    // Impact shockwave ring on ice/post
    const shockMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const shockRing = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.28, 0.42, 32)), shockMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = 0.04;
    shockRing.visible = false;
    scene.add(shockRing);

    const particles = createParticleSystem(bag, 220);
    scene.add(particles.points);

    const resize = () => {
      const w = Math.max(240, container.clientWidth);
      const h = Math.max(150, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const startTime = performance.now();
    let lastTime = startTime;
    let slapPlayed = false;
    let impactSoundPlayed = false;
    let outcomeTriggered = false;
    let completionScheduled = false;
    let completionTimer: number | null = null;
    let snowAccum = 0;
    let rafId = 0;

    const tmpVec = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const elapsed = now - startTime;
      const t = mode === 'PREVIEW' ? 0 : clamp01(elapsed / TOTAL_DURATION_MS);

      // Camera choreography
      if (mode === 'PREVIEW') {
        const sway = Math.sin(now * 0.00055);
        camera.position.set(sway * 1.15, 9.4 + Math.cos(now * 0.0004) * 0.25, 14.5);
        camera.lookAt(0, 0.35, -0.5);
      } else {
        const dolly = easeOutCubic(clamp01(t / 0.85));
        let shakeX = 0;
        let shakeY = 0;
        if (isPostOutcome && t >= 0.78 && t <= 0.86) {
          const mag = (1 - (t - 0.78) / 0.08) * 0.14;
          shakeX = Math.sin(now * 0.09) * mag;
          shakeY = Math.cos(now * 0.11) * mag;
        }
        camera.position.set(
          lerp(0.6, -1.65, dolly) + shakeX,
          lerp(9.5, 6.2, dolly) + shakeY,
          lerp(14.6, 8.8, dolly)
        );
        camera.lookAt(lerp(0, 0, dolly), lerp(0.35, 0.55, dolly), lerp(-0.3, -2.55, dolly));
      }

      // Attacker motion (matches 2D breakaway timing: t=0 -> 0.62 rush + deke, then shot finish)
      const rush = mode === 'PREVIEW' ? 0 : clamp01(t / 0.62);
      const deke = rush > 0.48 ? Math.sin((rush - 0.48) * 11.5) * 1.05 : 0;
      const attStartX = -0.35;
      const attStartZ = 3.25;
      const attEndX = 0 + deke;
      const attEndZ = GOAL_Z + 3.05; // -1.15

      const attX = lerp(attStartX, attEndX, rush);
      const attZ = lerp(attStartZ, attEndZ, rush);
      attackerRig.root.position.set(attX, 0, attZ);

      // Stride & body lean
      const strideFreq = mode === 'PREVIEW' ? now * 0.0022 : now * 0.014;
      const strideAmp = mode === 'PREVIEW' ? 0.06 : t < 0.64 ? 0.42 : 0.14;
      attackerRig.leftLeg.rotation.x = Math.sin(strideFreq) * strideAmp;
      attackerRig.rightLeg.rotation.x = -Math.sin(strideFreq) * strideAmp;
      const leanZ = mode === 'PREVIEW' ? Math.sin(now * 0.0018) * 0.03 : rush > 0.48 ? -deke * 0.12 : 0;
      attackerRig.body.rotation.z = leanZ;
      attackerRig.root.rotation.y = Math.atan2(deke * 0.25, 1) * 0.4;

      // Stick follow-through on release
      if (mode === 'PLAYBACK' && t > 0.6) {
        const ft = easeOutCubic((t - 0.6) / 0.12);
        attackerRig.stickPivot.rotation.x = lerp(0, -0.45, ft);
        attackerRig.stickPivot.rotation.y = lerp(0, 0.38, ft);
      } else {
        attackerRig.stickPivot.rotation.x = 0;
        attackerRig.stickPivot.rotation.y = Math.sin(now * 0.004) * 0.08;
      }

      // Snow spray during breakaway skating
      if (mode === 'PLAYBACK' && t < 0.64) {
        snowAccum += dt;
        if (snowAccum > 0.045) {
          snowAccum = 0;
          tmpVec.set(attX + (Math.random() - 0.5) * 0.3, 0.06, attZ + 0.22);
          particles.spawn(tmpVec, 3, 0xe0f2fe, 1.45, 0.85);
        }
      }

      // Chasing defenders
      for (let i = 0; i < defenderRigs.length; i++) {
        const d = defenderRigs[i];
        const dx = lerp(d.startX, d.endX, rush * 0.92);
        const dz = lerp(d.startZ, d.endZ, rush * 0.92);
        d.rig.root.position.set(dx, 0, dz);
        const dAmp = mode === 'PREVIEW' ? 0.04 : 0.38;
        d.rig.leftLeg.rotation.x = Math.sin(strideFreq + i * 1.4) * dAmp;
        d.rig.rightLeg.rotation.x = -Math.sin(strideFreq + i * 1.4) * dAmp;
      }

      // Goalie tracking & butterfly save stance
      let gX = lerp(0, deke * 0.36, rush);
      let butterfly = 0;
      let poke = 0;

      // Preview arc animated orb
      if (mode === 'PREVIEW') {
        const orbT = (now * 0.00055) % 1;
        arcCurve.getPointAt(orbT, arcOrb.position);
        const pulse = 0.68 + Math.sin(now * 0.004) * 0.22;
        attackerRig.haloMat.opacity = pulse;
      }

      // Puck & shot finish
      let px = attX + (mode === 'PREVIEW' ? 0.08 : deke * 0.14);
      let py = 0.04;
      let pz = attZ - 0.82;

      if (mode === 'PLAYBACK' && t > 0.62) {
        const sp = clamp01((t - 0.62) / 0.3);
        const shotStartX = attEndX;
        const shotStartZ = attEndZ - 0.82;
        const shotStartY = 0.08;
        const gDir = -postDir;

        if (attackerScores) {
          butterfly = easeOutCubic(clamp01(sp * 1.4));
          gX = lerp(deke * 0.36, gDir * -0.34, sp);
          const targetX = gDir * 0.68;
          const targetY = 0.94;
          const targetZ = GOAL_Z - 0.56;
          px = lerp(shotStartX, targetX, sp);
          pz = lerp(shotStartZ, targetZ, sp);
          py = lerp(shotStartY, targetY, Math.sin(sp * Math.PI * 0.62));
          if (sp > 0.72) {
            const bulge = Math.sin((sp - 0.72) / 0.28 * Math.PI) * 0.28;
            netBack.position.z = -goalDepth * 0.86 - bulge;
            puckRingMat.color.setHex(0xfbbf24);
          }
        } else if (isPostOutcome) {
          butterfly = easeOutCubic(clamp01(sp * 1.3));
          gX = lerp(deke * 0.36, -postDir * 0.42, sp);
          const ironX = postDir * goalHalfW;
          const ironY = 0.86;
          const ironZ = GOAL_Z;
          if (sp < 0.54) {
            const p1 = sp / 0.54;
            px = lerp(shotStartX, ironX, p1);
            pz = lerp(shotStartZ, ironZ, p1);
            py = lerp(shotStartY, ironY, Math.sin(p1 * Math.PI * 0.65));
          } else {
            const p2 = (sp - 0.54) / 0.46;
            if (!impactSoundPlayed) {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playPostPing();
              tmpVec.set(ironX, ironY, ironZ);
              particles.spawn(tmpVec, 34, 0xfbbf24, 3.8, 1.9);
            }
            shockRing.visible = true;
            shockRing.position.set(ironX, 0.06, ironZ + 0.12);
            const sScale = 0.6 + p2 * 3.8;
            shockRing.scale.set(sScale, sScale, 1);
            shockMat.color.setHex(0xf59e0b);
            shockMat.opacity = Math.max(0, 1 - p2);

            px = lerp(ironX, postDir * 4.4, p2);
            pz = lerp(ironZ, GOAL_Z + 3.2, p2);
            py = Math.max(0.05, ironY * (1 - p2 * 0.92));
            puckRingMat.color.setHex(0xf59e0b);
          }
        } else {
          // GOALIE_SAVE: butterfly + forward poke
          butterfly = easeOutCubic(clamp01(sp * 1.65));
          poke = easeOutCubic(clamp01(sp * 1.5));
          const stopX = Math.max(-0.48, Math.min(0.48, attEndX * 0.28));
          gX = lerp(deke * 0.36, stopX, sp);
          if (sp < 0.6) {
            const p1 = sp / 0.6;
            px = lerp(shotStartX, gX, p1);
            pz = lerp(shotStartZ, GOAL_Z + 1.25, p1);
            py = lerp(shotStartY, 0.28, Math.sin(p1 * Math.PI * 0.5));
          } else {
            const p2 = (sp - 0.6) / 0.4;
            if (!impactSoundPlayed) {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playGoalieSave();
              tmpVec.set(gX, 0.24, GOAL_Z + 1.2);
              particles.spawn(tmpVec, 24, 0xbae6fd, 2.5, 1.3);
            }
            shockRing.visible = true;
            shockRing.position.set(gX, 0.05, GOAL_Z + 1.15);
            const sScale = 0.6 + p2 * 3.1;
            shockRing.scale.set(sScale, sScale, 1);
            shockMat.color.setHex(0x38bdf8);
            shockMat.opacity = Math.max(0, 1 - p2);

            px = gX;
            pz = GOAL_Z + 1.25;
            py = 0.14;
          }
        }
      }

      // Apply goalie butterfly animation
      goalieRig.root.position.x = gX;
      goalieRig.body.position.y = lerp(0, -0.22, butterfly);
      goalieRig.leftPad.rotation.z = lerp(0, 1.05, butterfly);
      goalieRig.leftPad.position.set(lerp(-0.24, -0.44, butterfly), lerp(0.36, 0.26, butterfly), 0.1);
      goalieRig.rightPad.rotation.z = lerp(0, -1.05, butterfly);
      goalieRig.rightPad.position.set(lerp(0.24, 0.44, butterfly), lerp(0.36, 0.26, butterfly), 0.1);
      goalieRig.stickGroup.position.z = lerp(0.22, 0.52, poke);

      // Puck transform & trail
      puckMesh.position.set(px, py, pz);
      if (mode === 'PLAYBACK' && t > 0.6) {
        trailHistory.unshift(new THREE.Vector3(px, py, pz));
        if (trailHistory.length > TRAIL_COUNT) trailHistory.pop();
        for (let i = 0; i < TRAIL_COUNT; i++) {
          const p = trailHistory[i];
          const node = trailNodes[i];
          const mat = node.material as THREE.MeshBasicMaterial;
          if (!p) {
            mat.opacity = 0;
            continue;
          }
          node.position.copy(p);
          const frac = 1 - i / TRAIL_COUNT;
          node.scale.setScalar(0.35 + frac * 0.72);
          mat.color.setHex(attackerScores && t > 0.74 ? 0xfbbf24 : isPostOutcome && t > 0.74 ? 0xf59e0b : 0x38bdf8);
          mat.opacity = frac * 0.62;
        }
      }

      // Flashing red goal light & celebratory spray on goal
      if (attackerScores && t > 0.72) {
        const pulse = Math.abs(Math.sin((t - 0.72) * 30));
        goalLight.intensity = 6 + pulse * 18;
        lampBulbMat.emissiveIntensity = 1.2 + pulse * 4.5;
        lampBulbMat.color.setHex(0xff3344);
        if (Math.random() < 0.25) {
          tmpVec.set(gX, 0.35, GOAL_Z + 0.25);
          particles.spawn(tmpVec, 2, 0xfef08a, 2.2, 1.4);
        }
      } else {
        goalLight.intensity = 0;
        lampBulbMat.emissiveIntensity = 0.08;
        lampBulbMat.color.setHex(0x6b1414);
      }

      particles.update(dt);

      // Audio cues mirrored 1:1 with Match2DRinkCanvas
      if (mode === 'PLAYBACK' && t > 0.44 && !slapPlayed) {
        slapPlayed = true;
        if (!mutedRef.current) audio.playStickSlap('wrist');
      }

      if (mode === 'PLAYBACK' && t > 0.74 && !outcomeTriggered) {
        outcomeTriggered = true;
        outcomeTriggerRef.current?.();

        if (resolvedOutcome === 'GOAL_HOME') {
          if (!mutedRef.current) audio.playGoalHorn(userGoalHornId, { withCrowd: true });
          setResultOverlay({
            text: `GÓÓÓL! #${activeAttackerSlot.template.number} ${activeAttackerSlot.template.lastName}!`,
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
            text: 'TYČKA! Zazvonila branková konstrukce!',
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

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (completionTimer !== null) window.clearTimeout(completionTimer);
      disposeBag(bag);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    mode,
    playKind,
    userTeam,
    aiTeam,
    userLine,
    aiLine,
    activeUserSlot.template.id,
    activeOpponentSlot.template.id,
    visualOutcome,
    postSide,
    isPowerPlay,
    defGoaliePulled,
    hitPost,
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
      : isPowerPlay
      ? 'PŘESILOVKA 5v4'
      : 'HRA 5v5');

  return (
    <div
      className={`relative w-full ${
        heightClassName ?? (compact ? 'h-[176px] sm:h-[196px]' : 'h-[236px]')
      } rounded-2xl overflow-hidden border border-sky-400/35 bg-[#040a16] shadow-inner select-none`}
    >
      {webglError ? (
        <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-slate-300">
          WebGL 3D kontext není v tomto prohlížeči dostupný. Přepni prosím zpět na 2D náhled.
        </div>
      ) : (
        <div ref={mountRef} className="w-full h-full" />
      )}

      <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between pointer-events-none">
        <span className="px-2 py-0.5 rounded-md bg-slate-950/85 border border-white/15 text-[9.5px] font-mono-num font-bold text-slate-200">
          {formationTag} · {userLine.lineNumber}. LAJNA
        </span>
        <span
          className={`px-2 py-0.5 rounded-md text-[9.5px] font-mono-num font-extrabold border ${
            mode === 'PREVIEW'
              ? 'bg-sky-500/25 border-sky-400/60 text-sky-200'
              : 'bg-cyan-500/25 border-cyan-300/70 text-cyan-100'
          }`}
        >
          {mode === 'PREVIEW' ? '3D DIORAMA NÁHLED' : '3D DIORAMA ŽIVĚ'}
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

export default Match3DRinkCanvas;
