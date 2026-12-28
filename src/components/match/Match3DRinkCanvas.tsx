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
  AthletePoseId,
  getAthletePoseBaseSrc,
  getAthletePoseId,
  getRecoloredAthleteUrl,
} from '../card/AthletePortrait';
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
const SLAB_DEPTH = 0.88;
const TOTAL_DURATION_MS = 4800;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp01(t);
const easeOutCubic = (t: number) => {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
};

// Map normalized 2D rink coords (nx in [0..1], ny in [0..1]) into 3D world coords (x, z)
// Matching Match2DRinkCanvas.tsx formation coordinates 1:1.
const NX_TO_X = (nx: number) => (nx - 0.5) * (RINK_W - 1.4);
const NY_TO_Z = (ny: number) => BACK_Z + 0.8 + ny * (RINK_L - 1.4);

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

/** Procedural high-res PBR ice surface with skate grooves, lines, crease, and faceoff circles. */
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

  const grad = ctx.createRadialGradient(W * 0.5, H * 0.4, W * 0.05, W * 0.5, H * 0.5, W * 0.72);
  grad.addColorStop(0, '#eef7ff');
  grad.addColorStop(0.55, '#d4e6f6');
  grad.addColorStop(1, '#9fc0de');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  rctx.fillStyle = '#323232';
  rctx.fillRect(0, 0, W, H);

  const edgeGrad = ctx.createLinearGradient(0, 0, 0, H);
  edgeGrad.addColorStop(0, 'rgba(12, 28, 56, 0.25)');
  edgeGrad.addColorStop(0.14, 'rgba(12, 28, 56, 0.02)');
  edgeGrad.addColorStop(0.88, 'rgba(12, 28, 56, 0.03)');
  edgeGrad.addColorStop(1, 'rgba(8, 22, 48, 0.22)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle deterministic skate scratches
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 280; i++) {
    const sx = rand() * W;
    const sy = H * 0.14 + rand() * H * 0.78;
    const rad = 35 + rand() * 110;
    const a0 = rand() * Math.PI * 2;
    const a1 = a0 + 0.35 + rand() * 0.75;
    ctx.strokeStyle = `rgba(255,255,255,${0.09 + rand() * 0.16})`;
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, a0, a1);
    ctx.stroke();

    rctx.strokeStyle = `rgba(175,175,175,${0.12 + rand() * 0.16})`;
    rctx.lineWidth = 1.2 + rand() * 1.5;
    rctx.beginPath();
    rctx.arc(sx, sy, rad, a0, a1);
    rctx.stroke();
  }

  // Goal line
  const gy = wzToPy(GOAL_Z);
  ctx.fillStyle = 'rgba(218, 41, 56, 0.88)';
  ctx.fillRect(0, gy - 5, W, 10);

  // Blue line with subtle glow
  const by = wzToPy(BLUE_Z);
  ctx.fillStyle = 'rgba(14, 116, 224, 0.94)';
  ctx.fillRect(0, by - 12, W, 24);
  ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.fillRect(0, by - 26, W, 52);

  // Goal crease
  const gx = wxToPx(0);
  const creaseRx = scaleX(1.78);
  const creaseRz = scaleZ(1.48);
  ctx.save();
  ctx.fillStyle = 'rgba(56, 162, 232, 0.44)';
  ctx.strokeStyle = 'rgba(218, 41, 56, 0.9)';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.ellipse(gx, gy, creaseRx, creaseRz, 0, 0, Math.PI, false);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Faceoff circles
  const drawFaceoffCircle = (cxWorld: number, czWorld: number) => {
    const cxp = wxToPx(cxWorld);
    const cyp = wzToPy(czWorld);
    const rx = scaleX(2.15);
    const ry = scaleZ(2.15);

    ctx.save();
    ctx.strokeStyle = 'rgba(218, 41, 56, 0.84)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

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

    ctx.fillStyle = 'rgba(218, 41, 56, 0.92)';
    ctx.beginPath();
    ctx.ellipse(cxp, cyp, scaleX(0.24), scaleZ(0.24), 0, 0, Math.PI * 2);
    ctx.fill();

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

/** Soft radial ground shadow texture for grounded 2.5D athletes. */
function createSoftShadowTexture(bag: DisposableBag): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, 'rgba(3, 10, 24, 0.58)');
  g.addColorStop(0.55, 'rgba(3, 10, 24, 0.24)');
  g.addColorStop(1, 'rgba(3, 10, 24, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = trackTex(bag, new THREE.CanvasTexture(c));
  return tex;
}

/** Floating crisp number tag sprite above key actors. */
function createBadgeSprite(
  bag: DisposableBag,
  label: string,
  accentHex: string
): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 224;
  c.height = 58;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = 'rgba(4, 12, 26, 0.88)';
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(6, 6, 212, 46, 23);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 25px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 112, 30);

  const tex = trackTex(bag, new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = trackMat(
    bag,
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })
  );
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.75, 0.45, 1);
  sprite.renderOrder = 25;
  return sprite;
}

/** Builds a rounded cutaway hockey zone shape (XY plane, mapped later to XZ). */
function createZoneShape(width: number, length: number, cornerR: number): THREE.Shape {
  const hw = width / 2;
  const hl = length / 2;
  const shape = new THREE.Shape();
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
  pts.push(new THREE.Vector2(-hw, hl));
  pts.push(new THREE.Vector2(-hw, -hl + cornerR));
  pushArc(-hw + cornerR, -hl + cornerR, Math.PI, Math.PI * 1.5, 10);
  pushArc(hw - cornerR, -hl + cornerR, Math.PI * 1.5, Math.PI * 2, 10);
  pts.push(new THREE.Vector2(hw, hl));
  return pts;
}

interface LoadedPoseTex {
  tex: THREE.Texture;
  aspect: number; // width / height
}

/** Loads & caches real recolored athlete portrait textures for Three.js billboards. */
function createAthleteTextureLoader(bag: DisposableBag) {
  const cache = new Map<string, LoadedPoseTex>();
  const pendingCallbacks = new Map<string, Array<(entry: LoadedPoseTex) => void>>();
  let disposed = false;

  const loadPose = (
    poseId: AthletePoseId,
    kit: JerseyPalette,
    onLoaded: (entry: LoadedPoseTex) => void
  ) => {
    const key = `${poseId}|${kit.body.toLowerCase()}|${kit.trim.toLowerCase()}`;
    const existing = cache.get(key);
    if (existing) {
      onLoaded(existing);
      return;
    }

    const waiters = pendingCallbacks.get(key);
    if (waiters) {
      waiters.push(onLoaded);
      return;
    }

    pendingCallbacks.set(key, [onLoaded]);

    const flush = (entry: LoadedPoseTex, isFinal: boolean) => {
      if (disposed) return;
      if (isFinal) {
        cache.set(key, entry);
      }
      const list = pendingCallbacks.get(key);
      if (list) {
        for (const cb of list) cb(entry);
        if (isFinal) pendingCallbacks.delete(key);
      }
    };

    const bindUrl = (url: string, isFinal: boolean) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (disposed) return;
        const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.72;
        const tex = trackTex(bag, new THREE.Texture(img));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = 4;
        tex.needsUpdate = true;
        flush({ tex, aspect }, isFinal);
      };
      img.src = url;
    };

    // Wait directly for the properly recolored team kit so we never flash wrong blue colors
    getRecoloredAthleteUrl(poseId, kit.body, kit.trim)
      .then((url) => {
        if (disposed) return;
        bindUrl(url, true);
      })
      .catch(() => {
        if (disposed) return;
        bindUrl(getAthletePoseBaseSrc(poseId), true);
      });
  };

  return {
    loadPose,
    markDisposed: () => {
      disposed = true;
      pendingCallbacks.clear();
    },
  };
}

interface AthleteBillboard {
  root: THREE.Group;
  billboardPivot: THREE.Group;
  leanGroup: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshBasicMaterial;
  haloGroup: THREE.Group;
  haloMat: THREE.MeshBasicMaterial;
  shadowMesh: THREE.Mesh;
  currentPose: AthletePoseId | null;
  mirror: boolean;
  heightWorld: number;
  baseAspect: number;
  setPose: (poseId: AthletePoseId, mirror: boolean) => void;
  faceCamera: (camPos: THREE.Vector3) => void;
}

function createAthleteBillboard(
  bag: DisposableBag,
  shadowTex: THREE.CanvasTexture,
  loader: ReturnType<typeof createAthleteTextureLoader>,
  kit: JerseyPalette,
  initialPose: AthletePoseId,
  mirror: boolean,
  heightWorld: number,
  highlightColor: string | null,
  badgeText: string | null
): AthleteBillboard {
  const root = new THREE.Group();
  const billboardPivot = new THREE.Group();
  const leanGroup = new THREE.Group();
  root.add(billboardPivot);
  billboardPivot.add(leanGroup);

  // Plane anchored so its bottom edge sits exactly on y = 0 (skates on the ice!)
  const geo = trackGeo(bag, new THREE.PlaneGeometry(1, 1));
  geo.translate(0, 0.5, 0);

  const spriteMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      alphaTest: 0.25,
      side: THREE.DoubleSide,
    })
  );

  const spriteMesh = new THREE.Mesh(geo, spriteMat);
  spriteMesh.position.y = 0.015;
  spriteMesh.visible = false; // Stay hidden until texture is ready (prevents blank white rectangles!)
  spriteMesh.renderOrder = 10;
  leanGroup.add(spriteMesh);

  // Grounded soft shadow disc directly under skates
  const shadowMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  const shadowMesh = new THREE.Mesh(trackGeo(bag, new THREE.PlaneGeometry(1.75, 1.05)), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.014;
  root.add(shadowMesh);

  // Tactical aura ring on ice
  const haloGroup = new THREE.Group();
  haloGroup.position.y = 0.025;
  const ringColor = highlightColor ?? '#22d3ee';
  const haloMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: highlightColor ? 0.94 : 0,
      depthWrite: false,
    })
  );
  const outerRing = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.68, 0.84, 36)), haloMat);
  outerRing.rotation.x = -Math.PI / 2;
  haloGroup.add(outerRing);

  const innerFillMat = trackMat(
    bag,
    new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: highlightColor ? 0.2 : 0,
      depthWrite: false,
    })
  );
  const innerFill = new THREE.Mesh(trackGeo(bag, new THREE.CircleGeometry(0.68, 32)), innerFillMat);
  innerFill.rotation.x = -Math.PI / 2;
  haloGroup.add(innerFill);
  haloGroup.visible = Boolean(highlightColor);
  root.add(haloGroup);

  if (badgeText) {
    const badge = createBadgeSprite(bag, badgeText, ringColor);
    badge.position.set(0, heightWorld + 0.34, 0);
    root.add(badge);
  }

  const rig: AthleteBillboard = {
    root,
    billboardPivot,
    leanGroup,
    spriteMesh,
    spriteMat,
    haloGroup,
    haloMat,
    shadowMesh,
    currentPose: null,
    mirror,
    heightWorld,
    baseAspect: 0.72,
    setPose(poseId, nextMirror) {
      rig.mirror = nextMirror;
      const sx = Math.max(0.4, rig.baseAspect * rig.heightWorld) * (rig.mirror ? -1 : 1);
      rig.spriteMesh.scale.set(sx, rig.heightWorld, 1);
      if (rig.currentPose === poseId) return;
      rig.currentPose = poseId;
      loader.loadPose(poseId, kit, ({ tex, aspect }) => {
        if (rig.currentPose !== poseId) return;
        rig.baseAspect = aspect;
        rig.spriteMat.map = tex;
        rig.spriteMat.needsUpdate = true;
        rig.spriteMesh.visible = true;
        const wScaled = aspect * rig.heightWorld;
        rig.spriteMesh.scale.set(wScaled * (rig.mirror ? -1 : 1), rig.heightWorld, 1);
        rig.shadowMesh.scale.set(Math.max(0.85, wScaled * 0.68), 0.85, 1);
      });
    },
    faceCamera(camPos) {
      // Cylindrical Y-axis billboarding keeps athletes standing vertically upright on the ice
      const dx = camPos.x - root.position.x;
      const dz = camPos.z - root.position.z;
      billboardPivot.rotation.y = Math.atan2(dx, dz);
    },
  };

  rig.setPose(initialPose, mirror);
  return rig;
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
      size: 0.16,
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
        positions[idx * 3] = origin.x + (Math.random() - 0.5) * 0.2;
        positions[idx * 3 + 1] = origin.y + Math.random() * 0.08;
        positions[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.2;
        velocities[idx].set(
          (Math.random() - 0.5) * speed,
          upBias + Math.random() * speed * 0.65,
          (Math.random() - 0.5) * speed
        );
        colors[idx * 3] = tmpColor.r;
        colors[idx * 3 + 1] = tmpColor.g;
        colors[idx * 3 + 2] = tmpColor.b;
        life[idx] = 0.48 + Math.random() * 0.42;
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
    const poseLoader = createAthleteTextureLoader(bag);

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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x040a16);
    scene.fog = new THREE.FogExp2(0x040a16, 0.017);

    // Classic elevated 3/4 isometric cutaway diorama camera (clear sightlines to whole zone + goal)
    const camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.5, 90);
    const previewBasePos = new THREE.Vector3(-9.6, 11.4, 14.4);
    const previewBaseTarget = new THREE.Vector3(0.3, 0.25, -0.4);
    camera.position.copy(previewBasePos);
    camera.lookAt(previewBaseTarget);

    // Arena Lighting
    const hemi = new THREE.HemisphereLight(0xcbe6ff, 0x0b162a, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xf1f7ff, 1.65);
    keyLight.position.set(5, 16, 8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x7cc4ff, 0.72);
    fillLight.position.set(-9, 10, 4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x22d3ee, 0.85);
    rimLight.position.set(0, 6, -13);
    scene.add(rimLight);

    // Dynamic red goal lamp light behind the net
    const goalLight = new THREE.PointLight(0xff1e2d, 0, 14, 1.5);
    goalLight.position.set(0, 2.5, GOAL_Z - 1.35);
    scene.add(goalLight);

    // Overhead volumetric spotlight cones
    const coneMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.045,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    for (const sx of [-4.6, 4.6]) {
      const cone = new THREE.Mesh(trackGeo(bag, new THREE.ConeGeometry(4.6, 12.5, 24, 1, true)), coneMat);
      cone.position.set(sx, 6.8, -1.8);
      cone.rotation.z = sx * -0.025;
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
      new THREE.MeshStandardMaterial({ color: 0x0f1b2e, roughness: 0.45, metalness: 0.42 })
    );
    const slab = new THREE.Mesh(slabGeo, slabMat);
    slab.position.y = -SLAB_DEPTH - 0.09;
    scene.add(slab);

    // Glowing cyan rim around the floating diorama base
    const rimPts = sampleBoardPerimeter(RINK_W + 0.18, RINK_L + 0.18, CORNER_R + 0.09);
    const rimVecs = [
      ...rimPts.map((p) => new THREE.Vector3(p.x, -SLAB_DEPTH + 0.04, p.y)),
      new THREE.Vector3(-HALF_W - 0.09, -SLAB_DEPTH + 0.04, FRONT_Z + 0.09),
    ];
    const rimLineGeo = trackGeo(bag, new THREE.BufferGeometry().setFromPoints(rimVecs));
    const rimLineMat = trackMat(
      bag,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
    );
    scene.add(new THREE.Line(rimLineGeo, rimLineMat));

    // Procedural PBR ice plane
    const { map: iceMap, roughnessMap: iceRoughMap } = createIceTextures(bag);
    const iceShapeGeo = trackGeo(bag, new THREE.ShapeGeometry(zoneShape, 24));
    const posAttr = iceShapeGeo.attributes.position;
    const uvAttr = iceShapeGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      uvAttr.setXY(i, (posAttr.getX(i) + HALF_W) / RINK_W, (posAttr.getY(i) + RINK_L / 2) / RINK_L);
    }
    iceShapeGeo.rotateX(-Math.PI / 2);

    const iceMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        map: iceMap,
        roughnessMap: iceRoughMap,
        roughness: 0.25,
        metalness: 0.05,
        clearcoat: 0.94,
        clearcoatRoughness: 0.1,
      })
    );
    const iceMesh = new THREE.Mesh(iceShapeGeo, iceMat);
    iceMesh.position.y = 0.002;
    scene.add(iceMesh);

    // Subtle glowing blue line neon strip right on the open front edge
    const frontStrip = new THREE.Mesh(
      trackGeo(bag, new THREE.BoxGeometry(RINK_W + 0.1, 0.08, 0.08)),
      trackMat(
        bag,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.78 })
      )
    );
    frontStrip.position.set(0, -0.04, FRONT_Z + 0.06);
    scene.add(frontStrip);

    // Curved dasher boards & acrylic glass (open front cutaway)
    const perim = sampleBoardPerimeter(RINK_W, RINK_L, CORNER_R);
    const kickMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.52 }));
    const boardMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 }));
    const capMat = trackMat(bag, new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32 }));
    const stanchionMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.72 })
    );
    const glassMat = trackMat(
      bag,
      new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        transparent: true,
        opacity: 0.17,
        roughness: 0.08,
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
      addWallBand(p1, p2, 1.42, 1.58, glassMat, 0.04);

      if (i % 3 === 0) {
        const post = new THREE.Mesh(trackGeo(bag, new THREE.BoxGeometry(0.055, 1.46, 0.085)), stanchionMat);
        post.position.set(p1.x, 1.6, p1.y);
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
    const goalHalfW = 1.12;
    const goalH = 1.32;
    const goalDepth = 0.88;

    const addPipe = (x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, r = 0.05) => {
      const v1 = new THREE.Vector3(x1, y1, z1);
      const v2 = new THREE.Vector3(x2, y2, z2);
      const dir = new THREE.Vector3().subVectors(v2, v1);
      const len = dir.length();
      const cyl = new THREE.Mesh(trackGeo(bag, new THREE.CylinderGeometry(r, r, len, 10)), postMat);
      cyl.position.copy(v1).addScaledVector(dir, 0.5);
      cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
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
        opacity: 0.74,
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

    // Physical glowing red goal lamp mounted neatly on top of the back wall directly behind the goal
    const lampBracket = new THREE.Mesh(
      trackGeo(bag, new THREE.BoxGeometry(0.14, 0.42, 0.14)),
      stanchionMat
    );
    lampBracket.position.set(0, 2.38, BACK_Z + 0.08);
    scene.add(lampBracket);

    const lampBase = new THREE.Mesh(
      trackGeo(bag, new THREE.CylinderGeometry(0.16, 0.2, 0.12, 14)),
      stanchionMat
    );
    lampBase.position.set(0, 2.58, BACK_Z + 0.08);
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
    const lampBulb = new THREE.Mesh(trackGeo(bag, new THREE.SphereGeometry(0.18, 16, 12)), lampBulbMat);
    lampBulb.position.set(0, 2.72, BACK_Z + 0.08);
    scene.add(lampBulb);

    // Resolve REAL teams, kits, and players identically to Match2DRinkCanvas.tsx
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

    const rawAttCount = attSkaterCount ?? 5;
    const rawDefCount = defSkaterCount ?? (isPowerPlay ? 4 : 5);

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

    const attCountOnIce = Math.max(1, Math.min(attOrdered.length, rawAttCount));
    const defCountOnIce = Math.max(3, Math.min(defOrdered.length, rawDefCount));

    const actIdx = userAttacksTop
      ? findSkaterIndex(attOrdered, activeUserSlot, 0)
      : findSkaterIndex(attOrdered, activeOpponentSlot, 0);
    const activeAttackerSlot: MatchRosterSlot = attOrdered[actIdx] ?? activeUserSlot;

    // Exact 1:1 formation home positions from Match2DRinkCanvas.tsx lines 714-735
    const attHome: Array<{ x: number; z: number }> = [
      { x: NX_TO_X(0.50), z: NY_TO_Z(0.37) }, // C
      { x: NX_TO_X(0.22), z: NY_TO_Z(0.50) }, // LW
      { x: NX_TO_X(0.78), z: NY_TO_Z(0.50) }, // RW
      { x: NX_TO_X(0.34), z: NY_TO_Z(0.79) }, // LD
      { x: NX_TO_X(0.66), z: NY_TO_Z(0.79) }, // RD
      { x: NX_TO_X(0.50), z: NY_TO_Z(0.64) }, // Extra
    ];
    const defHome: Array<{ x: number; z: number }> = [
      { x: NX_TO_X(0.50), z: NY_TO_Z(0.49) }, // C
      { x: NX_TO_X(0.28), z: NY_TO_Z(0.55) }, // LW
      { x: NX_TO_X(0.72), z: NY_TO_Z(0.55) }, // RW
      { x: NX_TO_X(0.41), z: NY_TO_Z(0.30) }, // LD
      { x: NX_TO_X(0.59), z: NY_TO_Z(0.30) }, // RD
    ];
    if (defCountOnIce === 4) {
      defHome[0] = { x: NX_TO_X(0.41), z: NY_TO_Z(0.52) };
      defHome[1] = { x: NX_TO_X(0.59), z: NY_TO_Z(0.52) };
      defHome[2] = { x: NX_TO_X(0.41), z: NY_TO_Z(0.32) };
      defHome[3] = { x: NX_TO_X(0.59), z: NY_TO_Z(0.32) };
    }

    const shadowTex = createSoftShadowTexture(bag);

    // Preload dynamic shot/save poses so jersey color is 100% ready before switching
    poseLoader.loadPose('skater_sniper', attKit, () => {});
    poseLoader.loadPose('goalie_butterfly', defKit, () => {});

    // Create REAL 2.5D billboards for all skaters on ice in their exact formation
    const attRigs: AthleteBillboard[] = [];
    for (let i = 0; i < attCountOnIce; i++) {
      const slot = attOrdered[i];
      if (!slot) continue;
      const isRusher = i === actIdx;
      const initPose: AthletePoseId = isRusher
        ? 'skater_rush'
        : getAthletePoseId(slot.template);
      const rig = createAthleteBillboard(
        bag,
        shadowTex,
        poseLoader,
        attKit,
        initPose,
        slot.template.hand === 'R',
        isRusher ? 2.15 : 1.9,
        isRusher ? '#22d3ee' : null,
        isRusher ? `#${slot.template.number} ${slot.template.lastName}` : null
      );
      rig.root.position.set(attHome[i].x, 0, attHome[i].z);
      scene.add(rig.root);
      attRigs.push(rig);
    }

    const defRigs: AthleteBillboard[] = [];
    for (let i = 0; i < defCountOnIce; i++) {
      const slot = defOrdered[i];
      if (!slot) continue;
      const initPose: AthletePoseId = i === 0 ? 'skater_defense' : getAthletePoseId(slot.template);
      const rig = createAthleteBillboard(
        bag,
        shadowTex,
        poseLoader,
        defKit,
        initPose,
        slot.template.hand === 'R',
        1.9,
        i === 0 ? '#f43f5e' : null,
        null
      );
      rig.root.position.set(defHome[i].x, 0, defHome[i].z);
      scene.add(rig.root);
      defRigs.push(rig);
    }

    // Real 2.5D Goalie billboard (ready -> butterfly on shot)
    const goalieRig = createAthleteBillboard(
      bag,
      shadowTex,
      poseLoader,
      defKit,
      'goalie_ready',
      false,
      1.86,
      '#f43f5e',
      `#${topNetGoalie.template.number} G`
    );
    goalieRig.root.position.set(0, 0, GOAL_Z + 0.92);
    goalieRig.root.visible = !defGoaliePulled;
    scene.add(goalieRig.root);

    // 3D Puck + glowing trail (scaled up slightly for crisp visibility at diorama distance)
    const puckMat = trackMat(
      bag,
      new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.2, metalness: 0.5 })
    );
    const puckMesh = new THREE.Mesh(
      trackGeo(bag, new THREE.CylinderGeometry(0.21, 0.21, 0.09, 24)),
      puckMat
    );
    puckMesh.renderOrder = 15;
    scene.add(puckMesh);

    const puckRingMat = trackMat(
      bag,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, depthWrite: false })
    );
    const puckGlow = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.23, 0.34, 24)), puckRingMat);
    puckGlow.rotation.x = -Math.PI / 2;
    puckGlow.position.y = 0.04;
    puckMesh.add(puckGlow);

    const TRAIL_COUNT = 16;
    const trailNodes: THREE.Mesh[] = [];
    const trailGeo = trackGeo(bag, new THREE.SphereGeometry(0.09, 8, 8));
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

    // Preview curved neon-cyan dashed 3D trajectory arc from active rusher to net
    const rusherHome = attHome[actIdx] ?? attHome[0];
    const arcCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(rusherHome.x, 0.35, rusherHome.z - 0.35),
      new THREE.Vector3(rusherHome.x * 0.4 + 0.6, 2.35, (rusherHome.z + GOAL_Z) * 0.5),
      new THREE.Vector3(0.42, 0.72, GOAL_Z + 0.08)
    );
    const arcGeo = trackGeo(bag, new THREE.BufferGeometry().setFromPoints(arcCurve.getPoints(48)));
    const arcMat = trackMat(
      bag,
      new THREE.LineDashedMaterial({
        color: 0x38bdf8,
        dashSize: 0.38,
        gapSize: 0.22,
        transparent: true,
        opacity: 0.94,
      })
    );
    const arcLine = new THREE.Line(arcGeo, arcMat);
    arcLine.computeLineDistances();
    arcLine.visible = mode === 'PREVIEW';
    scene.add(arcLine);

    const arcOrb = new THREE.Mesh(
      trackGeo(bag, new THREE.SphereGeometry(0.12, 12, 12)),
      trackMat(bag, new THREE.MeshBasicMaterial({ color: 0xbae6fd }))
    );
    arcOrb.visible = mode === 'PREVIEW';
    scene.add(arcOrb);

    // Impact shockwave ring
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
    const shockRing = new THREE.Mesh(trackGeo(bag, new THREE.RingGeometry(0.3, 0.45, 32)), shockMat);
    shockRing.rotation.x = -Math.PI / 2;
    shockRing.position.y = 0.04;
    shockRing.visible = false;
    scene.add(shockRing);

    const particles = createParticleSystem(bag, 240);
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

      // Camera: dramatic elevated 3/4 isometric diorama angle
      if (mode === 'PREVIEW') {
        const sway = Math.sin(now * 0.0005);
        camera.position.set(
          -9.6 + sway * 1.2,
          11.4 + Math.cos(now * 0.0004) * 0.25,
          14.4 + sway * 0.5
        );
        camera.lookAt(0.3, 0.25, -0.4);
      } else {
        const dolly = easeOutCubic(clamp01(t / 0.88));
        let shakeX = 0;
        let shakeY = 0;
        if (isPostOutcome && t >= 0.78 && t <= 0.86) {
          const mag = (1 - (t - 0.78) / 0.08) * 0.14;
          shakeX = Math.sin(now * 0.09) * mag;
          shakeY = Math.cos(now * 0.11) * mag;
        }
        camera.position.set(
          lerp(-9.6, -5.8, dolly) + shakeX,
          lerp(11.4, 7.6, dolly) + shakeY,
          lerp(14.4, 9.8, dolly)
        );
        camera.lookAt(lerp(0.3, 0.1, dolly), lerp(0.25, 0.5, dolly), lerp(-0.4, -2.2, dolly));
      }

      // Exact BREAKAWAY motion matching Match2DRinkCanvas.tsx lines 996-1034
      const rush = mode === 'PREVIEW' ? 0 : clamp01(t / 0.62);
      const deke = rush > 0.5 ? Math.sin((rush - 0.5) * 12) * 0.92 : 0;

      const attEndX = 0 + deke;
      const attEndZ = GOAL_Z + 2.5;
      const rusherRig = attRigs[actIdx];

      for (let i = 0; i < attRigs.length; i++) {
        const rig = attRigs[i];
        if (!rig) continue;
        if (i === actIdx) {
          const rx = lerp(attHome[i].x, attEndX, rush);
          const rz = lerp(attHome[i].z, attEndZ, rush);
          rig.root.position.set(rx, 0, rz);
          // Switch pose smoothly on shot release!
          if (mode === 'PLAYBACK' && t >= 0.58) {
            rig.setPose('skater_sniper', activeAttackerSlot.template.hand === 'R');
          } else {
            rig.setPose('skater_rush', activeAttackerSlot.template.hand === 'R');
          }
          // Skating lean & subtle bob
          rig.leanGroup.rotation.z =
            mode === 'PREVIEW'
              ? Math.sin(now * 0.002) * 0.02
              : rush > 0.45
              ? -deke * 0.1
              : Math.sin(now * 0.01) * 0.04;
          rig.leanGroup.position.y = mode === 'PLAYBACK' && t < 0.62 ? Math.abs(Math.sin(now * 0.012)) * 0.08 : 0;
        } else {
          // Supporting teammates drift slightly up ice following the breakaway
          const sx = attHome[i].x + Math.sin(now * 0.003 + i) * 0.08;
          const sz = attHome[i].z - rush * 0.9;
          rig.root.position.set(sx, 0, sz);
        }
        rig.faceCamera(camera.position);
      }

      // Chasing defenders matching Match2DRinkCanvas.tsx lines 1013-1019
      for (let i = 0; i < defRigs.length; i++) {
        const rig = defRigs[i];
        if (!rig) continue;
        const targetX = i % 2 === 0 ? NX_TO_X(0.36) : NX_TO_X(0.64);
        const targetZ = NY_TO_Z(0.55) + i * 0.42;
        const dx = lerp(defHome[i].x, targetX, rush * 0.48);
        const dz = lerp(defHome[i].z, targetZ, rush * 0.55);
        rig.root.position.set(dx, 0, dz);
        rig.leanGroup.position.y = mode === 'PLAYBACK' && t < 0.62 ? Math.abs(Math.sin(now * 0.011 + i)) * 0.05 : 0;
        rig.faceCamera(camera.position);
      }

      // Snow spray kicking off rusher skates
      if (mode === 'PLAYBACK' && t < 0.64 && rusherRig) {
        snowAccum += dt;
        if (snowAccum > 0.04) {
          snowAccum = 0;
          tmpVec.set(
            rusherRig.root.position.x + (Math.random() - 0.5) * 0.35,
            0.08,
            rusherRig.root.position.z + 0.18
          );
          particles.spawn(tmpVec, 4, 0xe0f2fe, 1.55, 0.9);
        }
      }

      // Preview arc orb pulse
      if (mode === 'PREVIEW') {
        const orbT = (now * 0.00055) % 1;
        arcCurve.getPointAt(orbT, arcOrb.position);
        if (rusherRig) rusherRig.haloMat.opacity = 0.72 + Math.sin(now * 0.004) * 0.22;
      }

      // Goalie & Puck state
      let gX = lerp(0, deke * 0.4, rush);
      let isButterfly = false;
      const rPos = rusherRig ? rusherRig.root.position : new THREE.Vector3(0, 0, 0);
      let px = rPos.x + (mode === 'PREVIEW' ? 0.12 : deke * 0.18);
      let py = 0.05;
      let pz = rPos.z - 0.62;

      if (mode === 'PLAYBACK' && t > 0.62) {
        const sp = clamp01((t - 0.62) / 0.3);
        const shotStartX = attEndX;
        const shotStartZ = attEndZ - 0.62;
        const shotStartY = 0.1;
        const gDir = -postDir;

        if (attackerScores) {
          isButterfly = !defGoaliePulled;
          gX = lerp(deke * 0.4, gDir * -0.36, sp);
          px = lerp(shotStartX, gDir * 0.72, sp);
          pz = lerp(shotStartZ, GOAL_Z - 0.58, sp);
          py = lerp(shotStartY, 0.98, Math.sin(sp * Math.PI * 0.62));
          if (sp > 0.72) {
            const bulge = Math.sin(((sp - 0.72) / 0.28) * Math.PI) * 0.3;
            netBack.position.z = -goalDepth * 0.86 - bulge;
            puckRingMat.color.setHex(0xfbbf24);
          }
        } else if (isPostOutcome) {
          isButterfly = true;
          gX = lerp(deke * 0.4, -postDir * 0.45, sp);
          const ironX = postDir * goalHalfW;
          const ironY = 0.9;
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
              particles.spawn(tmpVec, 38, 0xfbbf24, 3.8, 1.9);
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
          // GOALIE_SAVE: switch goalie to butterfly save pose!
          isButterfly = true;
          const stopX = Math.max(-0.48, Math.min(0.48, attEndX * 0.28));
          gX = lerp(deke * 0.4, stopX, sp);
          if (sp < 0.6) {
            const p1 = sp / 0.6;
            px = lerp(shotStartX, gX, p1);
            pz = lerp(shotStartZ, GOAL_Z + 1.25, p1);
            py = lerp(shotStartY, 0.32, Math.sin(p1 * Math.PI * 0.5));
          } else {
            const p2 = (sp - 0.6) / 0.4;
            if (!impactSoundPlayed) {
              impactSoundPlayed = true;
              if (!mutedRef.current) audio.playGoalieSave();
              tmpVec.set(gX, 0.28, GOAL_Z + 1.2);
              particles.spawn(tmpVec, 26, 0xbae6fd, 2.5, 1.3);
            }
            shockRing.visible = true;
            shockRing.position.set(gX, 0.05, GOAL_Z + 1.15);
            const sScale = 0.6 + p2 * 3.1;
            shockRing.scale.set(sScale, sScale, 1);
            shockMat.color.setHex(0x38bdf8);
            shockMat.opacity = Math.max(0, 1 - p2);
            px = gX;
            pz = GOAL_Z + 1.25;
            py = 0.16;
          }
        }
      }

      goalieRig.root.position.x = gX;
      goalieRig.heightWorld = isButterfly ? 1.56 : 1.86;
      goalieRig.setPose(isButterfly ? 'goalie_butterfly' : 'goalie_ready', false);
      goalieRig.faceCamera(camera.position);

      // Puck transform & glowing trail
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
          mat.color.setHex(
            attackerScores && t > 0.74
              ? 0xfbbf24
              : isPostOutcome && t > 0.74
              ? 0xf59e0b
              : 0x38bdf8
          );
          mat.opacity = frac * 0.65;
        }
      }

      // Flashing red goal light & celebratory snow/sparks on goal
      if (attackerScores && t > 0.72) {
        const pulse = Math.abs(Math.sin((t - 0.72) * 30));
        goalLight.intensity = 7 + pulse * 19;
        lampBulbMat.emissiveIntensity = 1.4 + pulse * 4.8;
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

      // Audio cues mirrored 1:1 with Match2DRinkCanvas.tsx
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
      poseLoader.markDisposed();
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
        heightClassName ?? (compact ? 'h-[196px] sm:h-[214px]' : 'h-[260px]')
      } rounded-2xl overflow-hidden border border-sky-400/35 bg-[#040a16] shadow-inner select-none`}
    >
      {webglError ? (
        <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-slate-300">
          WebGL 2.5D kontext není v tomto prohlížeči dostupný. Přepni prosím zpět na 2D náhled.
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
          {mode === 'PREVIEW' ? '2.5D DIORAMA NÁHLED' : '2.5D DIORAMA ŽIVĚ'}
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
