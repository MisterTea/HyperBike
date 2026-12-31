import { BIKE_COLORS, BIKE_SKINS, DRIVER_SKINS, PLAYER_BIKE_COLOR, WHEEL_COLORS } from "./assets";
import {
  activateRideBoost,
  addRideBoost,
  consumeRideBoost,
  createRideBoost,
  FULL_METER,
  resetRideBoostJump,
  updateRideBoostJump,
  wrapAngle,
} from "./mechanics";
import {
  ControlInput,
  Particle,
  PoseMap,
  RagdollPart,
  RiderState,
  TrackData,
  Vec2,
  WeatherType,
} from "./types";

// Exact Godot constants from articulated_bike.gd & project.godot
export const SCALE = 0.25;
export const UNITS_PER_METER = 100.0;
export const GRAVITY = 500.0; // project.godot: 2d/default_gravity=500.0
export const WHEEL_RADIUS = (142.0 * SCALE) / 2.0; // 17.75
export const BODY_OFFSET: Vec2 = { x: 0, y: -180 };
export const WHEEL_OFFSETS: [Vec2, Vec2] = [
  { x: -134 * SCALE, y: 83 * SCALE }, // Rear: (-33.5, 20.75)
  { x: 145 * SCALE, y: 80 * SCALE },  // Front: (36.25, 20.0)
];
export const GRID_CHASSIS_Y = 300.0 + BODY_OFFSET.y * SCALE; // 255.0
export const BIKE_DEPTH = 25.0;
export const CHASSIS_MASS = 100.0;
export const WHEEL_MASS = 15.0;
export const CHASSIS_INERTIA = (CHASSIS_MASS * (50 * 50 + 12.5 * 12.5)) / 12.0; // 22135.42
export const WHEEL_INERTIA = 0.5 * WHEEL_MASS * WHEEL_RADIUS * WHEEL_RADIUS; // 2362.97

// Exact OBSTACLE_SHAPES from articulated_bike.gd: [zWidth, convexPolygonVertices]
export const OBSTACLE_SHAPES: Record<string, { zWidth: number; poly: Vec2[] }> = {
  Boulder: {
    zWidth: 100,
    poly: [
      { x: 21, y: -140 },
      { x: 144, y: -131 },
      { x: 165, y: 47 },
      { x: 11, y: 31 },
    ],
  },
  SmallBoulder: {
    zWidth: 100,
    poly: [
      { x: 8, y: -47 },
      { x: 48, y: -41 },
      { x: 54, y: 14 },
      { x: 2, y: 12 },
    ],
  },
  Ramp: {
    zWidth: 100,
    poly: [
      { x: 0, y: 0 },
      { x: 326, y: -120 },
      { x: 326, y: 0 },
    ],
  },
  DoubleRamp: {
    zWidth: 200,
    poly: [
      { x: 0, y: 0 },
      { x: 326, y: -120 },
      { x: 326, y: 0 },
    ],
  },
  LogRamp: {
    zWidth: 500,
    poly: [
      { x: 0, y: 0 },
      { x: 395, y: -140 },
      { x: 395, y: 0 },
    ],
  },
  SteepRamp: {
    zWidth: 100,
    poly: [
      { x: 0, y: 0 },
      { x: 218, y: -162 },
      { x: 218, y: 0 },
    ],
  },
  Roadblock: {
    zWidth: 200,
    poly: [
      { x: 0, y: -84 },
      { x: 30, y: -84 },
      { x: 30, y: -54 },
      { x: 0, y: -54 },
    ],
  },
  Trunks2: {
    zWidth: 500,
    poly: [
      { x: 4, y: -134 },
      { x: 34, y: -134 },
      { x: 34, y: -104 },
      { x: 4, y: -104 },
    ],
  },
};

// Exact original C++ Box2D b2RevoluteJoint ragdoll definitions from HyperBike/src/tankvehicle.cpp (lines 302-450)
export const DRIVER_PARTS: Array<{
  name: string;
  radius: number;
  width: number;
  height: number;
  mass: number;
  parent: string;
  anchorX: number;
  anchorY: number;
  enableLimit: boolean;
  lowerLimit: number;
  upperLimit: number;
}> = [
  { name: "Head", radius: 8.75, width: 17.5, height: 17.5, mass: 7.1, parent: "", anchorX: 0, anchorY: 0, enableLimit: false, lowerLimit: 0, upperLimit: 0 },
  { name: "Chest", radius: 11, width: 53 * SCALE, height: 119 * SCALE, mass: 96.6, parent: "Head", anchorX: 35 * SCALE, anchorY: -47 * SCALE, enableLimit: true, lowerLimit: -Math.PI / 8, upperLimit: Math.PI / 8 },
  { name: "UpperLegLeft", radius: 8, width: 43 * SCALE, height: 109 * SCALE, mass: 10.5, parent: "Chest", anchorX: -28 * SCALE, anchorY: -5 * SCALE, enableLimit: true, lowerLimit: -Math.PI / 4, upperLimit: Math.PI / 2 },
  { name: "UpperLegRight", radius: 8, width: 43 * SCALE, height: 109 * SCALE, mass: 10.5, parent: "Chest", anchorX: -28 * SCALE, anchorY: -5 * SCALE, enableLimit: true, lowerLimit: -Math.PI / 4, upperLimit: Math.PI / 2 },
  { name: "LowerLegLeft", radius: 6, width: 26 * SCALE, height: 102 * SCALE, mass: 4.5, parent: "UpperLegLeft", anchorX: 13 * SCALE, anchorY: -35 * SCALE, enableLimit: true, lowerLimit: 0, upperLimit: (Math.PI * 3) / 4 },
  { name: "LowerLegRight", radius: 6, width: 26 * SCALE, height: 102 * SCALE, mass: 4.5, parent: "UpperLegRight", anchorX: 13 * SCALE, anchorY: -35 * SCALE, enableLimit: true, lowerLimit: 0, upperLimit: (Math.PI * 3) / 4 },
  { name: "FootLeft", radius: 5, width: 47 * SCALE, height: 21 * SCALE, mass: 1.5, parent: "LowerLegLeft", anchorX: -1 * SCALE, anchorY: -10 * SCALE, enableLimit: true, lowerLimit: -Math.PI / 8, upperLimit: Math.PI / 8 },
  { name: "FootRight", radius: 5, width: 47 * SCALE, height: 21 * SCALE, mass: 1.5, parent: "LowerLegRight", anchorX: -1 * SCALE, anchorY: -10 * SCALE, enableLimit: true, lowerLimit: -Math.PI / 8, upperLimit: Math.PI / 8 },
  { name: "UpperArmLeft", radius: 6, width: 32 * SCALE, height: 76 * SCALE, mass: 3.3, parent: "Chest", anchorX: -10 * SCALE, anchorY: -18 * SCALE, enableLimit: false, lowerLimit: 0, upperLimit: 0 },
  { name: "UpperArmRight", radius: 6, width: 32 * SCALE, height: 76 * SCALE, mass: 3.3, parent: "Chest", anchorX: -10 * SCALE, anchorY: -18 * SCALE, enableLimit: false, lowerLimit: 0, upperLimit: 0 },
  { name: "LowerArmLeft", radius: 5, width: 26 * SCALE, height: 91 * SCALE, mass: 2.5, parent: "UpperArmLeft", anchorX: -40 * SCALE, anchorY: 6 * SCALE, enableLimit: true, lowerLimit: 0, upperLimit: Math.PI / 2 },
  { name: "LowerArmRight", radius: 5, width: 26 * SCALE, height: 91 * SCALE, mass: 2.5, parent: "UpperArmRight", anchorX: -40 * SCALE, anchorY: 6 * SCALE, enableLimit: true, lowerLimit: 0, upperLimit: Math.PI / 2 },
];

interface RagdollJointCache {
  parentName: string;
  childName: string;
  invMassA: number;
  invMassB: number;
  invInertiaA: number;
  invInertiaB: number;
  laAx: number; // local anchor in parent A's frame
  laAy: number;
  laBx: number; // local anchor in child B's frame
  laBy: number;
  refAngle: number; // childBaseAngle - parentBaseAngle
  enableLimit: boolean;
  lowerLimit: number;
  upperLimit: number;
}

const ragdollJointsByPose = new WeakMap<PoseMap, RagdollJointCache[]>();

function getRagdollJoints(basePose: PoseMap): RagdollJointCache[] {
  const hit = ragdollJointsByPose.get(basePose);
  if (hit) return hit;

  const byName = new Map(DRIVER_PARTS.map((d) => [d.name, d]));
  const inertiaOf = (d: (typeof DRIVER_PARTS)[number]): number => {
    if (d.name === "Head") return 0.5 * d.mass * d.radius * d.radius * 2.2;
    return ((d.mass * (d.width * d.width + d.height * d.height)) / 12.0) * 2.2;
  };

  const joints: RagdollJointCache[] = [];
  for (const childDef of DRIVER_PARTS) {
    if (!childDef.parent) continue;
    const parentDef = byName.get(childDef.parent);
    if (!parentDef) continue;
    const pOff = getPartLocalOffset(basePose, parentDef.name);
    const cOff = getPartLocalOffset(basePose, childDef.name);

    // Exact C++ tankvehicle.cpp line 501: anchor = childBasePos + anchorShift (world-aligned in base pose)
    const ancX = cOff.ox + childDef.anchorX;
    const ancY = cOff.oy + childDef.anchorY;

    const dAx = ancX - pOff.ox;
    const dAy = ancY - pOff.oy;
    const cosA = Math.cos(-pOff.angle);
    const sinA = Math.sin(-pOff.angle);
    const laAx = dAx * cosA - dAy * sinA;
    const laAy = dAx * sinA + dAy * cosA;

    const dBx = ancX - cOff.ox;
    const dBy = ancY - cOff.oy;
    const cosB = Math.cos(-cOff.angle);
    const sinB = Math.sin(-cOff.angle);
    const laBx = dBx * cosB - dBy * sinB;
    const laBy = dBx * sinB + dBy * cosB;

    joints.push({
      parentName: parentDef.name,
      childName: childDef.name,
      invMassA: 1.0 / parentDef.mass,
      invMassB: 1.0 / childDef.mass,
      invInertiaA: 1.0 / Math.max(10.0, inertiaOf(parentDef)),
      invInertiaB: 1.0 / Math.max(10.0, inertiaOf(childDef)),
      laAx,
      laAy,
      laBx,
      laBy,
      refAngle: wrapAngle(cOff.angle - pOff.angle),
      enableLimit: childDef.enableLimit,
      lowerLimit: childDef.lowerLimit,
      upperLimit: childDef.upperLimit,
    });
  }

  ragdollJointsByPose.set(basePose, joints);
  return joints;
}

export function emptyInput(): ControlInput {
  return {
    gas: false,
    brake: false,
    turbo: false,
    leanBack: false,
    leanFwd: false,
    laneUp: false,
    laneDown: false,
    stunt: false,
  };
}

// Exact game.gd::ground(at_x)
export function groundHeight(track: TrackData, atX: number): number {
  const pts = track.points;
  if (pts.length === 0) return 500;
  if (atX <= pts[0].x) return pts[0].y;
  const last = pts[pts.length - 1];
  if (atX >= last.x) return last.y;
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].x <= atX) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const t = Math.max(0, Math.min(1, (atX - a.x) / Math.max(1, b.x - a.x)));
  return Math.trunc(a.y + (b.y - a.y) * t);
}

// Smooth float ground height for continuous wheel rolling
export function groundHeightSmooth(track: TrackData, atX: number): { y: number; nx: number; ny: number } {
  const pts = track.points;
  if (pts.length < 2) return { y: 500, nx: 0, ny: -1 };
  if (atX <= pts[0].x) return { y: pts[0].y, nx: 0, ny: -1 };
  const last = pts[pts.length - 1];
  if (atX >= last.x) return { y: last.y, nx: 0, ny: -1 };
  let lo = 0;
  let hi = pts.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].x <= atX) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const dx = Math.max(1, b.x - a.x);
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const t = (atX - a.x) / dx;
  return {
    y: a.y + dy * t,
    nx: dy / len, // outward upward normal of (dx, dy) where +y is down: (dy, -dx) / len
    ny: -dx / len,
  };
}

// Exact game.gd::_track_angle(at_x) — O(log N) binary search over Bezier points
export function trackAngle(track: TrackData, atX: number): number {
  const pts = track.points;
  const n = pts.length;
  if (n < 2 || atX < pts[0].x || atX >= pts[n - 1].x) return 0;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].x <= atX) lo = mid;
    else hi = mid;
  }
  const dx = pts[hi].x - pts[lo].x;
  const dy = pts[hi].y - pts[lo].y;
  return Math.atan2(dx, dy) - Math.PI / 2;
}

// Fast O(log M) binary search on x-sorted track.obstacles
export function lowerBoundObstacleIndex(obstacles: TrackData["obstacles"], minX: number): number {
  let lo = 0;
  let hi = obstacles.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (obstacles[mid].x < minX) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function bikeDepthsOverlap(laneA: number, laneB: number): boolean {
  return Math.abs(laneA - laneB) * 100.0 <= BIKE_DEPTH + 0.0001;
}

export function getPartLocalOffset(pose: PoseMap, partName: string): { ox: number; oy: number; angle: number } {
  const p = pose[partName];
  if (!p) return { ox: 0, oy: 0, angle: 0 };
  return {
    ox: (p.x - BODY_OFFSET.x) * SCALE,
    oy: (p.y - BODY_OFFSET.y) * SCALE,
    angle: p.angle,
  };
}

export function wrapDeltaX(dx: number, loopSpan: number): number {
  if (loopSpan <= 0) return dx;
  const half = loopSpan * 0.5;
  let d = dx % loopSpan;
  if (d > half) d -= loopSpan;
  else if (d < -half) d += loopSpan;
  return d;
}

function hashRand32(x: number): number {
  let h = x | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

// AI pace is strictly slower than human players (0.76 .. 0.89 vs human 1.00) so AI never cheats or exceeds player top speed!
export function getAiSpeedMult(legacyId: number): number {
  return 0.76 + ((legacyId * 17) % 14) * 0.01;
}

export function createRiders(
  activeRiders: number,
  playerSlot: number,
  track: TrackData,
  basePose: PoseMap,
  randomNames: string[],
  humanSlots: Record<number, { peerId: number; name: string }>,
  playerDriverSkin?: number,
  playerBikeSkin?: number,
  appearanceSeed?: number
): RiderState[] {
  const seedBase = appearanceSeed !== undefined ? appearanceSeed : Math.floor(Math.random() * 0x7fffffff);
  const riders: RiderState[] = [];
  const bodyPoseAngle = basePose["Body"]?.angle ?? 0.0169475;
  const backWheelAngle = basePose["BackWheel"]?.angle ?? 0;
  const frontWheelAngle = basePose["FrontWheel"]?.angle ?? 0.0196;
  const totalCols = Math.ceil(activeRiders / 5);
  const usedHumanNames = new Set(
    Object.values(humanSlots).map((h) => h.name.toUpperCase())
  );

  for (let i = 0; i < activeRiders; i++) {
    const human = humanSlots[i];
    const rowFromFront = Math.trunc(i / 5);
    const lane = activeRiders === 1 ? 0 : i % 5;
    // Spaced-out MotoGP/F1 echelon starting grid (195px between rows + 18px diagonal lane stagger):
    // Slot i (0..N-1) maps 1-to-1 to exact Starting Position i+1 (1..N) from Pole (x=600) back to rear grid!
    const rowSpacing = activeRiders <= 20 ? 240 : 195;
    const laneStagger = activeRiders === 1 ? 0 : lane * 18;
    const startX =
      activeRiders === 1
        ? 200
        : 600 - rowFromFront * rowSpacing - laneStagger;
    // Plant directly on the track surface (no dropping out of the sky!)
    const startY = groundHeight(track, startX) - 43.0;
    const legacyId = i + 1;

    // Position-based Turbo Reserve & Recharge Scaling: bikes starting further back get up to 2.5x larger Turbo Reserve + 1.75x faster recharge!
    const backFrac = activeRiders <= 1 ? 0 : i / Math.max(1, activeRiders - 1);
    const maxTurboMeter = Math.round(FULL_METER * (1.0 + backFrac * 1.5)); // 10,000 (#1) .. 25,000 (#100)
    const turboGainMult = +(1.0 + backFrac * 0.75).toFixed(2); // 1.0x (#1) .. 1.75x (#100)
    // Deterministic persistent identity per slot, skipping any name currently used by a human player!
    let aiName = `RIDER ${legacyId}`;
    if (randomNames.length > 0) {
      let idx = (legacyId * 37) % randomNames.length;
      for (let tries = 0; tries < 20; tries++) {
        const cand = randomNames[(idx + tries) % randomNames.length];
        if (!usedHumanNames.has(cand.toUpperCase())) {
          aiName = cand;
          break;
        }
      }
    }

    const isPlayerSlot = i === playerSlot;
    const isHumanRider = Boolean(human) || (activeRiders === 1 && isPlayerSlot);
    const cos = Math.cos(bodyPoseAngle);
    const sin = Math.sin(bodyPoseAngle);

    const w0x = startX + WHEEL_OFFSETS[0].x * cos - WHEEL_OFFSETS[0].y * sin;
    const w0y = startY + WHEEL_OFFSETS[0].x * sin + WHEEL_OFFSETS[0].y * cos;
    const w1x = startX + WHEEL_OFFSETS[1].x * cos - WHEEL_OFFSETS[1].y * sin;
    const w1y = startY + WHEEL_OFFSETS[1].x * sin + WHEEL_OFFSETS[1].y * cos;

    const headOff = getPartLocalOffset(basePose, "Head");
    const headX = startX + headOff.ox * cos - headOff.oy * sin;
    const headY = startY + headOff.ox * sin + headOff.oy * cos;

    riders.push({
      id: i,
      legacyId,
      peerId: human ? human.peerId : 0,
      name: human ? human.name : aiName,
      isHuman: Boolean(human),
      tintColor: isPlayerSlot
        ? PLAYER_BIKE_COLOR
        : BIKE_COLORS[hashRand32(seedBase ^ (legacyId * 0x45d9f3b)) % BIKE_COLORS.length],
      driverSkin:
        isPlayerSlot && playerDriverSkin !== undefined
          ? ((playerDriverSkin % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length
          : hashRand32(seedBase ^ (legacyId * 0x9e3779b9)) % DRIVER_SKINS.length,
      bikeSkin:
        isPlayerSlot && playerBikeSkin !== undefined
          ? ((playerBikeSkin % BIKE_SKINS.length) + BIKE_SKINS.length) % BIKE_SKINS.length
          : hashRand32(seedBase ^ (legacyId * 0x517cc1b7 + 0x27d4eb2d)) % BIKE_SKINS.length,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      angle: bodyPoseAngle,
      angVel: 0,
      wheels: [
        { x: w0x, y: w0y, vx: 0, vy: 0, angle: backWheelAngle, angVel: 0, contact: true, normalX: 0, normalY: -1 },
        { x: w1x, y: w1y, vx: 0, vy: 0, angle: frontWheelAngle, angVel: 0, contact: true, normalX: 0, normalY: -1 },
      ],
      headX,
      headY,
      headContacts: 0,
      lane,
      lanePos: lane,
      laneDelta: 0,
      inputLaneDelta: 0,
      pendingLaneTick: -1,
      pendingLaneDelta: 0,
      throttle: 0,
      jets: 0,
      boosting: false,
      motorSpeedLimit: 50.0,
      speedMult: isHumanRider ? 1.0 : getAiSpeedMult(legacyId),
      accelMult: isHumanRider ? 1.0 : 0.86,
      turboMult: 1.0,
      airMult: 1.0,
      coolMult: isHumanRider ? 1.1 : 1.0,
      draftBonus: 0,
      heat: 0,
      heatEnabled: true,
      overheated: false,
      overheatTimer: 0,
      stuntTick: -1,
      ridingPose: null,
      ragdoll: false,
      ragdollElapsedMs: 0,
      recoveryDelayMs: isHumanRider ? 1550 : 1950 + (legacyId % 10) * 35,
      ragdollParts: {},
      rideBoost: createRideBoost(
        isHumanRider,
        maxTurboMeter,
        turboGainMult,
        isHumanRider
          ? maxTurboMeter
          : backFrac < 0.30
            ? 0
            : Math.round(FULL_METER * 1.35 * ((backFrac - 0.30) / 0.70))
      ),
      grounded: true,
      lap: 0,
      finished: false,
      finishTime: 0,
      rank: i + 1,
      commitBackflip: false,
      stalledTime: 0,
      reverseTimer: 0,
      invulnTimer: 0,
      contactTicks: 0,
      aiTargetLane: lane,
    });
  }

  return riders;
}

export function resetRiderAt(rider: RiderState, atX: number, atY: number, basePose: PoseMap): void {
  const bodyAngle = basePose["Body"]?.angle ?? 0.0169475;
  const cos = Math.cos(bodyAngle);
  const sin = Math.sin(bodyAngle);

  rider.ragdoll = false;
  rider.ragdollElapsedMs = 0;
  rider.ragdollParts = {};
  rider.ridingPose = null;
  rider.stuntTick = -1;
  rider.laneDelta = 0;
  rider.motorSpeedLimit = 50.0;
  rider.heat = 0;
  rider.overheated = false;
  rider.overheatTimer = 0;
  rider.draftBonus = 0;

  rider.x = atX;
  rider.y = atY;
  rider.vx = 0;
  rider.vy = 0;
  rider.angle = bodyAngle;
  rider.angVel = 0;

  for (let i = 0; i < 2; i++) {
    const wx = atX + WHEEL_OFFSETS[i].x * cos - WHEEL_OFFSETS[i].y * sin;
    const wy = atY + WHEEL_OFFSETS[i].x * sin + WHEEL_OFFSETS[i].y * cos;
    rider.wheels[i].x = wx;
    rider.wheels[i].y = wy;
    rider.wheels[i].vx = 0;
    rider.wheels[i].vy = 0;
    rider.wheels[i].angle = 0;
    rider.wheels[i].angVel = 0;
    rider.wheels[i].contact = false;
  }
  syncMountedHead(rider, basePose);
}

export function shiftRiderX(rider: RiderState, dx: number): void {
  rider.x += dx;
  rider.wheels[0].x += dx;
  rider.wheels[1].x += dx;
  rider.headX += dx;
  if (rider.ragdoll) {
    for (const part of Object.values(rider.ragdollParts)) {
      part.x += dx;
    }
  }
}

export function syncMountedHead(rider: RiderState, basePose: PoseMap): void {
  const activePose = rider.ridingPose || basePose;
  const off = getPartLocalOffset(activePose, "Head");
  const cos = Math.cos(rider.angle);
  const sin = Math.sin(rider.angle);
  rider.headX = rider.x + off.ox * cos - off.oy * sin;
  rider.headY = rider.y + off.ox * sin + off.oy * cos;
}

export function bailRider(rider: RiderState, basePose: PoseMap): void {
  if (rider.ragdoll) return;
  rider.ragdoll = true;
  rider.ragdollElapsedMs = 0;
  rider.stuntTick = -1;
  resetRideBoostJump(rider.rideBoost);

  const srcPose = rider.ridingPose || basePose;
  const cos = Math.cos(rider.angle);
  const sin = Math.sin(rider.angle);
  const parts: Record<string, RagdollPart> = {};

  for (const def of DRIVER_PARTS) {
    const off = getPartLocalOffset(srcPose, def.name);
    const px = rider.x + off.ox * cos - off.oy * sin;
    const py = rider.y + off.ox * sin + off.oy * cos;
    // Velocity includes angular contribution r x omega
    const rx = px - rider.x;
    const ry = py - rider.y;
    parts[def.name] = {
      name: def.name,
      x: px,
      y: py,
      vx: rider.vx - rider.angVel * ry,
      vy: rider.vy + rider.angVel * rx,
      angle: rider.angle + off.angle,
      angVel: rider.angVel,
      radius: def.radius,
    };
  }
  rider.ragdollParts = parts;
  rider.ridingPose = null;
}

// Closest point on convex polygon (world-offset by ox, oy) to circle (cx, cy, r)
function collideCircleConvexPoly(
  cx: number,
  cy: number,
  r: number,
  ox: number,
  oy: number,
  poly: Vec2[]
): { hit: boolean; nx: number; ny: number; depth: number } {
  // Broadphase check
  let minSep = -Infinity;
  let sepNx = 0;
  let sepNy = -1;
  const n = poly.length;

  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const len = Math.hypot(ex, ey);
    if (len < 1e-5) continue;
    // Polygon vertices in OBSTACLE_SHAPES are clockwise in screen space (+y down) -> outward normal is (ey, -ex)/len
    // Verify orientation against polygon centroid on first pass:
    let nx = ey / len;
    let ny = -ex / len;
    const next = poly[(i + 2) % n];
    if ((next.x - a.x) * nx + (next.y - a.y) * ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const dist = (cx - (ox + a.x)) * nx + (cy - (oy + a.y)) * ny;
    if (dist > r) {
      return { hit: false, nx: 0, ny: -1, depth: 0 };
    }
    if (dist > minSep) {
      minSep = dist;
      sepNx = nx;
      sepNy = ny;
    }
  }

  // Also check Voronoi vertex regions for rounded corners
  let bestDistSq = Infinity;
  let closestX = cx;
  let closestY = cy;
  for (let i = 0; i < n; i++) {
    const ax = ox + poly[i].x;
    const ay = oy + poly[i].y;
    const bx = ox + poly[(i + 1) % n].x;
    const by = oy + poly[(i + 1) % n].y;
    const abx = bx - ax;
    const aby = by - ay;
    const ab2 = abx * abx + aby * aby;
    const t = ab2 > 1e-5 ? Math.max(0, Math.min(1, ((cx - ax) * abx + (cy - ay) * aby) / ab2)) : 0;
    const qx = ax + abx * t;
    const qy = ay + aby * t;
    const d2 = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      closestX = qx;
      closestY = qy;
    }
  }

  if (minSep < 0) {
    // Center is inside polygon
    return { hit: true, nx: sepNx, ny: sepNy, depth: r - minSep };
  }
  if (bestDistSq >= r * r) {
    return { hit: false, nx: 0, ny: -1, depth: 0 };
  }
  const d = Math.sqrt(bestDistSq);
  if (d < 1e-4) {
    return { hit: true, nx: sepNx, ny: sepNy, depth: r };
  }
  return {
    hit: true,
    nx: (cx - closestX) / d,
    ny: (cy - closestY) / d,
    depth: r - d,
  };
}

function resolveBodyCircleWorld(
  cx: number,
  cy: number,
  vx: number,
  vy: number,
  radius: number,
  riderZ: number,
  track: TrackData,
  bounce: number,
  friction: number
): { x: number; y: number; vx: number; vy: number; hit: boolean; nx: number; ny: number } {
  let x = cx;
  let y = cy;
  let nvx = vx;
  let nvy = vy;
  let hit = false;
  let bestNx = 0;
  let bestNy = -1;

  // 1. Terrain contact
  const g = groundHeightSmooth(track, x);
  // Perpendicular distance to terrain surface line through (x, g.y) with normal (g.nx, g.ny)
  const perpDist = (y - g.y) * (-g.ny); // since point on surface at x is (x, g.y), vector is (0, y - g.y), dot with (g.nx, g.ny) = (y - g.y) * g.ny. Above ground: y < g.y and g.ny < 0 -> dot > 0
  const signedDist = (y - g.y) * g.ny; // > 0 above ground, < 0 below ground
  if (signedDist < radius) {
    const pen = radius - signedDist;
    x += g.nx * pen;
    y += g.ny * pen;
    hit = true;
    bestNx = g.nx;
    bestNy = g.ny;
    const vn = nvx * g.nx + nvy * g.ny;
    if (vn < 0) {
      const tx = -g.ny;
      const ty = g.nx;
      const vt = nvx * tx + nvy * ty;
      const nextVn = -vn * bounce;
      const maxFrictionDv = Math.abs(vn) * friction;
      const nextVt = Math.abs(vt) <= maxFrictionDv ? 0 : vt - Math.sign(vt) * maxFrictionDv;
      nvx = g.nx * nextVn + tx * nextVt;
      nvy = g.ny * nextVn + ty * nextVt;
    }
  }
  void perpDist;

  // 2. Solid obstacle polygon contacts (O(1) spatial bucket lookup instead of scanning all obstacles!)
  const bucketList = track.obstacleBuckets
    ? track.obstacleBuckets.get(Math.floor(x / 512))
    : track.obstacles;
  if (bucketList) {
    for (let i = 0; i < bucketList.length; i++) {
      const obs = bucketList[i];
      if (Math.abs(x - obs.x) > 440) continue;
      const shape = OBSTACLE_SHAPES[obs.type];
      if (!shape) continue;
      const obsZ0 = obs.lane * 100.0;
      const obsZ1 = obsZ0 + shape.zWidth;
      if (riderZ + BIKE_DEPTH * 0.5 < obsZ0 || riderZ - BIKE_DEPTH * 0.5 > obsZ1) continue;

      const oy = groundHeight(track, obs.x);
      const col = collideCircleConvexPoly(x, y, radius, obs.x, oy, shape.poly);
      if (col.hit) {
        x += col.nx * col.depth;
        y += col.ny * col.depth;
        hit = true;
        bestNx = col.nx;
        bestNy = col.ny;
        const vn = nvx * col.nx + nvy * col.ny;
        if (vn < 0) {
          const tx = -col.ny;
          const ty = col.nx;
          const vt = nvx * tx + nvy * ty;
          const nextVn = -vn * bounce;
          const maxFrictionDv = Math.abs(vn) * friction;
          const nextVt = Math.abs(vt) <= maxFrictionDv ? 0 : vt - Math.sign(vt) * maxFrictionDv;
          nvx = col.nx * nextVn + tx * nextVt;
          nvy = col.ny * nextVn + ty * nextVt;
        }
      }
    }
  }

  return { x, y, vx: nvx, vy: nvy, hit, nx: bestNx, ny: bestNy };
}

export function stepArticulatedBike(
  rider: RiderState,
  basePose: PoseMap,
  track: TrackData,
  delta: number,
  tickMs: number,
  substeps = 3
): void {
  if (rider.invulnTimer > 0) {
    rider.invulnTimer = Math.max(0, rider.invulnTimer - delta);
  }
  if (rider.oilSlickTimer && rider.oilSlickTimer > 0) {
    rider.oilSlickTimer = Math.max(0, rider.oilSlickTimer - delta);
  }
  if (rider.boostPadTimer && rider.boostPadTimer > 0) {
    rider.boostPadTimer = Math.max(0, rider.boostPadTimer - delta);
  }
  if (rider.whoopCooldown && rider.whoopCooldown > 0) {
    rider.whoopCooldown = Math.max(0, rider.whoopCooldown - delta);
  }
  const riderZ = rider.lanePos * 100.0 + 50.0;
  const bodyRestAngle = basePose["Body"]?.angle ?? 0.0169475;

  if (!rider.ragdoll && rider.heatEnabled) {
    updateEngineHeat(rider, delta);
  }

  const SUBSTEPS = substeps;
  const dt = delta / SUBSTEPS;

  if (rider.ragdoll) {
    // Step 12-part ragdoll + loose bike chassis & wheels
    for (let s = 0; s < SUBSTEPS; s++) {
      stepLooseBikeAndRagdollSubstep(rider, basePose, track, riderZ, bodyRestAngle, dt);
    }
    rider.headContacts = rider.ragdollParts["Head"] ? (rider.headContacts > 0 ? 1 : 0) : 0;
    if (rider.ragdollElapsedMs >= 0) {
      rider.ragdollElapsedMs += tickMs;
    }
    return;
  }

  // Active mounted articulated bike physics
  const wasAirborneMs = !rider.grounded ? rider.rideBoost.airMs : 0;
  const effectiveThrottle = rider.overheated ? 0 : rider.throttle;
  const padMult = rider.boostPadTimer && rider.boostPadTimer > 0 ? 1.38 : 1.0;
  const motorFactor =
    Math.max(padMult, rider.boosting ? 1.5 * rider.turboMult : 1.0) * (rider.speedMult + rider.draftBonus);
  const motorTarget = rider.motorSpeedLimit * effectiveThrottle * motorFactor; // rad/s (50 -> 887.5 px/s)

  rider.wheels[0].contact = false;
  rider.wheels[1].contact = false;
  let headHitAnything = false;

  for (let s = 0; s < SUBSTEPS; s++) {
    // 1. Gravity
    rider.vy += GRAVITY * dt;
    rider.wheels[0].vy += GRAVITY * dt;
    rider.wheels[1].vy += GRAVITY * dt;

    // 2. Air jets / chassis pitch torque (exact Godot limit & rate: reaches ±PI * airMult smoothly)
    if (rider.jets !== 0 && rider.angVel * rider.jets < Math.PI * rider.airMult) {
      // In Godot: apply_torque(jets * 5 * air_mult * 10000 / delta) -> d(omega) = 2.26 rad/s per 60Hz tick
      const dOmegaPerSec = (5.0 * rider.airMult * 10000.0 * 60.0) / CHASSIS_INERTIA;
      rider.angVel += rider.jets * dOmegaPerSec * dt;
      if (rider.angVel * rider.jets > Math.PI * rider.airMult) {
        rider.angVel = rider.jets * Math.PI * rider.airMult;
      }
    }

    // 3. Integrate velocities -> positions
    rider.x += rider.vx * dt;
    rider.y += rider.vy * dt;
    rider.angle += rider.angVel * dt;

    for (let i = 0; i < 2; i++) {
      rider.wheels[i].x += rider.wheels[i].vx * dt;
      rider.wheels[i].y += rider.wheels[i].vy * dt;
    }

    // 4. Groove joint + coupled axial suspension between chassis and wheels
    solveSuspensionAndGroove(rider, bodyRestAngle, dt);

    // 5. Wheel vs Terrain + Obstacles collision & rear-wheel motor traction
    for (let i = 0; i < 2; i++) {
      const w = rider.wheels[i];
      const col = resolveBodyCircleWorld(w.x, w.y, w.vx, w.vy, WHEEL_RADIUS, riderZ, track, 0.0, 0.04);
      w.x = col.x;
      w.y = col.y;
      w.vx = col.vx;
      w.vy = col.vy;

      if (col.hit) {
        w.contact = true;
        w.normalX = col.nx;
        w.normalY = col.ny;
        // Surface forward tangent
        let tx = -col.ny;
        let ty = col.nx;
        if (tx < 0) {
          tx = -tx;
          ty = -ty;
        }
        const vt = w.vx * tx + w.vy * ty;

        if (i === 0) {
          // Rear wheel motor drive!
          if (effectiveThrottle === 0) {
            // Engine braking
            const brakeDv = -vt * Math.min(1, 2.2 * dt);
            w.vx += tx * brakeDv;
            w.vy += ty * brakeDv;
            w.angVel = (vt + brakeDv) / WHEEL_RADIUS;
          } else {
            const targetSurfaceSpeed = motorTarget * WHEEL_RADIUS;
            const diff = targetSurfaceSpeed - vt;
            if ((effectiveThrottle > 0 && diff > 0) || (effectiveThrottle < 0 && diff < 0)) {
              const slickMult = rider.oilSlickTimer && rider.oilSlickTimer > 0 ? 0.42 : 1.0;
              const maxAccel =
                (effectiveThrottle > 0 ? 1550 : 950) *
                rider.accelMult *
                slickMult *
                (rider.boosting ? 1.45 : 1.0);
              const dv = Math.max(-maxAccel * dt, Math.min(maxAccel * dt, diff));
              w.vx += tx * dv;
              w.vy += ty * dv;
              // Chassis acceleration assist through rear axle + subtle realistic wheelie reaction
              rider.vx += tx * dv * 0.72;
              rider.vy += ty * dv * 0.72;
              const wheelieScale = rider.wheels[1].contact ? 0.055 : 0.015;
              rider.angVel -= (dv * wheelieScale) / WHEEL_RADIUS;
            }
            w.angVel = (w.vx * tx + w.vy * ty) / WHEEL_RADIUS;
          }
        } else {
          // Front wheel rolls freely with ground
          w.angVel = vt / WHEEL_RADIUS;
        }
      }
      w.angle += w.angVel * dt;
    }

    // Re-project groove constraint after ground push so wheels never detach from forks
    solveSuspensionAndGroove(rider, bodyRestAngle, dt);

    // 6. Chassis belly collision check against terrain/obstacles
    const chCol = resolveBodyCircleWorld(rider.x, rider.y, rider.vx, rider.vy, 11.0, riderZ, track, 0.05, 0.45);
    if (chCol.hit) {
      rider.x = chCol.x;
      rider.y = chCol.y;
      rider.vx = chCol.vx;
      rider.vy = chCol.vy;
    }

    // 7. Mounted Head contact check -> triggers ragdoll bail!
    syncMountedHead(rider, basePose);
    const headCol = resolveBodyCircleWorld(rider.headX, rider.headY, rider.vx, rider.vy, 8.75, riderZ, track, 0, 0);
    if (headCol.hit) {
      headHitAnything = true;
      break;
    }
  }

  const justLanded = !rider.grounded && (rider.wheels[0].contact || rider.wheels[1].contact);
  rider.grounded = rider.wheels[0].contact || rider.wheels[1].contact;
  syncMountedHead(rider, basePose);

  // Oil slick playful fishtail pitch wobble while grounded
  if (!headHitAnything && rider.grounded && rider.oilSlickTimer && rider.oilSlickTimer > 0) {
    rider.angVel += Math.sin(rider.oilSlickTimer * 28.0 + rider.id) * 6.5 * delta;
  }

  // Trials / Excitebike Downslope Pump Mechanic: landing cleanly matched to a downhill slope converts gravity into a forward speed surge!
  if (!headHitAnything && justLanded && wasAirborneMs >= 550) {
    const slope = trackAngle(track, rider.x);
    if (slope >= 0.13 && Math.abs(wrapAngle(rider.angle) - slope) < 0.30) {
      const surge = Math.min(210, 95 + slope * 260);
      rider.vx += Math.cos(slope) * surge;
      rider.vy += Math.sin(slope) * surge * 0.5;
      rider.wheels[0].vx = rider.vx;
      rider.wheels[1].vx = rider.vx;
      addRideBoost(rider.rideBoost, 1000);
      rider.boostPadTimer = Math.max(rider.boostPadTimer || 0, 0.45);
    }
  }

  if (headHitAnything) {
    rider.headContacts = 1;
    bailRider(rider, basePose);
  } else {
    rider.headContacts = 0;
  }
}

function solveSuspensionAndGroove(rider: RiderState, bodyRestAngle: number, dt: number): void {
  const relAngle = rider.angle - bodyRestAngle;
  // Chassis down axis & forward axis
  const axX = -Math.sin(relAngle);
  const axY = Math.cos(relAngle);
  const perpX = Math.cos(relAngle);
  const perpY = Math.sin(relAngle);

  const cos = Math.cos(rider.angle);
  const sin = Math.sin(rider.angle);

  for (let i = 0; i < 2; i++) {
    const w = rider.wheels[i];
    const off = WHEEL_OFFSETS[i];
    const mountX = rider.x + off.x * cos - off.y * sin;
    const mountY = rider.y + off.x * sin + off.y * cos;

    const dx = w.x - mountX;
    const dy = w.y - mountY;

    // 1. Lock lateral error (groove axis)
    const latPos = dx * perpX + dy * perpY;
    const rX = mountX - rider.x;
    const rY = mountY - rider.y;
    const mountVx = rider.vx - rider.angVel * rY;
    const mountVy = rider.vy + rider.angVel * rX;
    const latVel = (w.vx - mountVx) * perpX + (w.vy - mountVy) * perpY;

    const invM = 1 / CHASSIS_MASS + 1 / WHEEL_MASS;
    const posCorr = latPos / invM;
    w.x -= perpX * (posCorr / WHEEL_MASS);
    w.y -= perpY * (posCorr / WHEEL_MASS);
    rider.x += perpX * (posCorr / CHASSIS_MASS);
    rider.y += perpY * (posCorr / CHASSIS_MASS);

    const latImp = latVel / invM;
    w.vx -= perpX * (latImp / WHEEL_MASS);
    w.vy -= perpY * (latImp / WHEEL_MASS);
    rider.vx += perpX * (latImp / CHASSIS_MASS);
    rider.vy += perpY * (latImp / CHASSIS_MASS);

    // 2. Axial travel along down axis, clamped to [-10, +10] around mount
    const dx2 = w.x - mountX;
    const dy2 = w.y - mountY;
    let travel = dx2 * axX + dy2 * axY;
    const arm = rX * axY - rY * axX; // r cross axis
    const invEff = 1 / CHASSIS_MASS + 1 / WHEEL_MASS + (arm * arm) / CHASSIS_INERTIA;

    if (travel < -10 || travel > 10) {
      const clamped = Math.max(-10, Math.min(10, travel));
      const err = travel - clamped;
      const corr = err / invEff;
      w.x -= axX * (corr / WHEEL_MASS);
      w.y -= axY * (corr / WHEEL_MASS);
      rider.x += axX * (corr / CHASSIS_MASS);
      rider.y += axY * (corr / CHASSIS_MASS);
      rider.angle += (arm * corr) / CHASSIS_INERTIA;
      travel = clamped;
    }

    // Spring-damper pushing wheel toward +5.0 px extension (exact translation_m = 0.05m in Godot!)
    const relAxVel =
      (w.vx - (rider.vx - rider.angVel * rY)) * axX +
      (w.vy - (rider.vy + rider.angVel * rX)) * axY;
    const targetVel = -14.0 * (travel - 5.0);
    const velErr = targetVel - relAxVel;
    const maxImp = 34000 * dt;
    const imp = Math.max(-maxImp, Math.min(maxImp, (velErr / invEff) * 0.45));

    w.vx += axX * (imp / WHEEL_MASS);
    w.vy += axY * (imp / WHEEL_MASS);
    rider.vx -= axX * (imp / CHASSIS_MASS);
    rider.vy -= axY * (imp / CHASSIS_MASS);
    rider.angVel -= (arm * imp) / CHASSIS_INERTIA;
  }

  // Slight angular damping for stability
  rider.angVel *= Math.pow(0.88, dt);
}

function stepLooseBikeAndRagdollSubstep(
  rider: RiderState,
  basePose: PoseMap,
  track: TrackData,
  riderZ: number,
  bodyRestAngle: number,
  dt: number
): void {
  // Bike tumbles freely
  rider.vy += GRAVITY * dt;
  rider.x += rider.vx * dt;
  rider.y += rider.vy * dt;
  rider.angle += rider.angVel * dt;

  for (let i = 0; i < 2; i++) {
    const w = rider.wheels[i];
    w.vy += GRAVITY * dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    const col = resolveBodyCircleWorld(w.x, w.y, w.vx, w.vy, WHEEL_RADIUS, riderZ, track, 0.25, 0.45);
    w.x = col.x;
    w.y = col.y;
    w.vx = col.vx;
    w.vy = col.vy;
    w.angle += w.angVel * dt;
  }
  solveSuspensionAndGroove(rider, bodyRestAngle, dt);
  const chCol = resolveBodyCircleWorld(rider.x, rider.y, rider.vx, rider.vy, 12, riderZ, track, 0.2, 0.5);
  rider.x = chCol.x;
  rider.y = chCol.y;
  rider.vx = chCol.vx;
  rider.vy = chCol.vy;

  // Step 12 ragdoll parts with bounce = 0.75 (exact Godot _set_driver_material)
  rider.headContacts = 0;
  for (const def of DRIVER_PARTS) {
    const p = rider.ragdollParts[def.name];
    if (!p) continue;
    p.vy += GRAVITY * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.angVel * dt;
    p.angVel *= Math.pow(0.4, dt);
    const col = resolveBodyCircleWorld(p.x, p.y, p.vx, p.vy, p.radius, riderZ, track, 0.65, 0.65);
    p.x = col.x;
    p.y = col.y;
    p.vx = col.vx;
    p.vy = col.vy;
    if (col.hit && def.name === "Head") {
      rider.headContacts += 1;
    }
  }

  // Exact Box2D b2RevoluteJoint solver (velocity + position + angular limits) keeping all 12 limbs pinned like a marionette!
  const joints = getRagdollJoints(basePose);
  const parts = rider.ragdollParts;

  // 1. Iterative velocity-level revolute pin impulses (6 passes)
  for (let iter = 0; iter < 6; iter++) {
    for (let j = 0; j < joints.length; j++) {
      const jt = joints[j];
      const A = parts[jt.parentName];
      const B = parts[jt.childName];
      if (!A || !B) continue;

      const cosA = Math.cos(A.angle);
      const sinA = Math.sin(A.angle);
      const rAx = jt.laAx * cosA - jt.laAy * sinA;
      const rAy = jt.laAx * sinA + jt.laAy * cosA;

      const cosB = Math.cos(B.angle);
      const sinB = Math.sin(B.angle);
      const rBx = jt.laBx * cosB - jt.laBy * sinB;
      const rBy = jt.laBx * sinB + jt.laBy * cosB;

      // Relative velocity at the pinned joint socket
      const vAx = A.vx - A.angVel * rAy;
      const vAy = A.vy + A.angVel * rAx;
      const vBx = B.vx - B.angVel * rBy;
      const vBy = B.vy + B.angVel * rBx;
      const cdotX = vBx - vAx;
      const cdotY = vBy - vAy;

      const k11 = jt.invMassA + jt.invMassB + jt.invInertiaA * rAy * rAy + jt.invInertiaB * rBy * rBy;
      const k12 = -jt.invInertiaA * rAx * rAy - jt.invInertiaB * rBx * rBy;
      const k22 = jt.invMassA + jt.invMassB + jt.invInertiaA * rAx * rAx + jt.invInertiaB * rBx * rBx;
      const det = k11 * k22 - k12 * k12;
      if (Math.abs(det) > 1e-6) {
        const invDet = 1.0 / det;
        const impX = -(k22 * cdotX - k12 * cdotY) * invDet;
        const impY = -(-k12 * cdotX + k11 * cdotY) * invDet;

        A.vx -= jt.invMassA * impX;
        A.vy -= jt.invMassA * impY;
        A.angVel -= jt.invInertiaA * (rAx * impY - rAy * impX);

        B.vx += jt.invMassB * impX;
        B.vy += jt.invMassB * impY;
        B.angVel += jt.invInertiaB * (rBx * impY - rBy * impX);
      }

      // Enforce anatomical joint angle limits (neck, hips, knees, ankles, elbows)
      if (jt.enableLimit) {
        const relAng = wrapAngle(B.angle - A.angle - jt.refAngle);
        const relW = B.angVel - A.angVel;
        if ((relAng <= jt.lowerLimit && relW < 0) || (relAng >= jt.upperLimit && relW > 0)) {
          const wSum = jt.invInertiaA + jt.invInertiaB;
          if (wSum > 1e-6) {
            const angImp = -relW / wSum;
            A.angVel -= jt.invInertiaA * angImp;
            B.angVel += jt.invInertiaB * angImp;
          }
        }
      }
    }
  }

  // 2. Iterative position-level pin & angle-limit projection (6 passes -> 0 separation!)
  for (let iter = 0; iter < 6; iter++) {
    for (let j = 0; j < joints.length; j++) {
      const jt = joints[j];
      const A = parts[jt.parentName];
      const B = parts[jt.childName];
      if (!A || !B) continue;

      // Clamp joint angle into anatomical range first so anchor vectors match
      if (jt.enableLimit) {
        const relAng = wrapAngle(B.angle - A.angle - jt.refAngle);
        let angErr = 0;
        if (relAng < jt.lowerLimit) angErr = relAng - jt.lowerLimit;
        else if (relAng > jt.upperLimit) angErr = relAng - jt.upperLimit;
        if (angErr !== 0) {
          const wSum = jt.invInertiaA + jt.invInertiaB;
          if (wSum > 1e-6) {
            const corr = angErr * 0.75;
            A.angle += corr * (jt.invInertiaA / wSum);
            B.angle -= corr * (jt.invInertiaB / wSum);
          }
        }
      }

      const cosA = Math.cos(A.angle);
      const sinA = Math.sin(A.angle);
      const rAx = jt.laAx * cosA - jt.laAy * sinA;
      const rAy = jt.laAx * sinA + jt.laAy * cosA;

      const cosB = Math.cos(B.angle);
      const sinB = Math.sin(B.angle);
      const rBx = jt.laBx * cosB - jt.laBy * sinB;
      const rBy = jt.laBx * sinB + jt.laBy * cosB;

      const errX = B.x + rBx - (A.x + rAx);
      const errY = B.y + rBy - (A.y + rAy);

      const k11 = jt.invMassA + jt.invMassB + jt.invInertiaA * rAy * rAy + jt.invInertiaB * rBy * rBy;
      const k12 = -jt.invInertiaA * rAx * rAy - jt.invInertiaB * rBx * rBy;
      const k22 = jt.invMassA + jt.invMassB + jt.invInertiaA * rAx * rAx + jt.invInertiaB * rBx * rBx;
      const det = k11 * k22 - k12 * k12;
      if (Math.abs(det) > 1e-6) {
        const invDet = 1.0 / det;
        const pX = -(k22 * errX - k12 * errY) * invDet;
        const pY = -(-k12 * errX + k11 * errY) * invDet;

        A.x -= jt.invMassA * pX;
        A.y -= jt.invMassA * pY;
        A.angle -= jt.invInertiaA * (rAx * pY - rAy * pX);

        B.x += jt.invMassB * pX;
        B.y += jt.invMassB * pY;
        B.angle += jt.invInertiaB * (rBx * pY - rBy * pX);
      }
    }
  }

  // 3. Final exact root-to-leaf socket pin pass so limbs can NEVER visually detach even on 120 MPH impacts!
  for (let j = 0; j < joints.length; j++) {
    const jt = joints[j];
    const A = parts[jt.parentName];
    const B = parts[jt.childName];
    if (!A || !B) continue;
    const cosA = Math.cos(A.angle);
    const sinA = Math.sin(A.angle);
    const ancX = A.x + jt.laAx * cosA - jt.laAy * sinA;
    const ancY = A.y + jt.laAx * sinA + jt.laAy * cosA;
    const cosB = Math.cos(B.angle);
    const sinB = Math.sin(B.angle);
    B.x = ancX - (jt.laBx * cosB - jt.laBy * sinB);
    B.y = ancY - (jt.laBx * sinB + jt.laBy * cosB);
  }
}

function updateEngineHeat(rider: RiderState, delta: number): void {
  const airborne = !rider.wheels[0].contact && !rider.wheels[1].contact;
  if (rider.overheated) {
    rider.overheatTimer -= delta;
    rider.heat = Math.max(0, rider.heat - 42.0 * rider.coolMult * delta);
    if (rider.overheatTimer <= 0 || rider.heat <= 20.0) {
      rider.overheated = false;
      rider.overheatTimer = 0;
    }
    return;
  }
  if (rider.boosting) {
    rider.heat = Math.min(100, rider.heat + (16.5 / Math.max(0.5, rider.coolMult)) * delta);
  } else if (rider.throttle > 0 && !airborne) {
    rider.heat = Math.min(82, rider.heat + (3.0 / Math.max(0.5, rider.coolMult)) * delta);
  } else {
    const cooling = (airborne ? 28.0 : 20.0) * rider.coolMult;
    rider.heat = Math.max(0, rider.heat - cooling * delta);
  }
  if (rider.heat >= 100) {
    rider.overheated = true;
    rider.overheatTimer = 2.0;
  }
}

// Exact port of game.gd::_step_rider_sideways & lane occupancy checks
export function stepRiderSideways(
  rider: RiderState,
  allRiders: RiderState[],
  track: TrackData,
  inputDelta: number,
  delta: number
): void {
  if (inputDelta !== 0) {
    rider.laneDelta = inputDelta > 0 ? 1 : -1;
  }
  if (rider.laneDelta === 0) return;

  const prevPos = rider.lanePos;
  let nextDepth = Math.max(0, Math.min(4, prevPos + rider.laneDelta * 6.0 * delta));
  if (!canMoveSideways(rider, allRiders, track, prevPos, nextDepth)) {
    nextDepth = prevPos;
  } else if (rider.laneDelta > 0) {
    const targetLane = Math.min(4, Math.floor(prevPos + 0.0001) + 1);
    if (nextDepth >= targetLane - 0.0001) {
      nextDepth = targetLane;
      rider.laneDelta = 0;
    }
  } else if (rider.laneDelta < 0) {
    const targetLane = Math.max(0, Math.ceil(prevPos - 0.0001) - 1);
    if (nextDepth <= targetLane + 0.0001) {
      nextDepth = targetLane;
      rider.laneDelta = 0;
    }
  }
  rider.lanePos = nextDepth;
  rider.lane = Math.max(0, Math.min(4, Math.round(nextDepth)));
}

function canMoveSideways(
  rider: RiderState,
  allRiders: RiderState[],
  track: TrackData,
  currentDepth: number,
  targetDepth: number
): boolean {
  if (Math.abs(currentDepth - targetDepth) < 1e-5) return true;
  // Never jam human or midair lane changes on nearby pack traffic (resolveRiderCollisions handles rubs & side-slam takedowns!);
  // only grounded AI riders check laneOccupied so the AI pack stays cleanly distributed across lanes.
  if (
    !rider.isHuman &&
    rider.grounded &&
    rider.invulnTimer <= 0 &&
    laneOccupied(rider, allRiders, rider.x, rider.y, targetDepth, false)
  ) {
    return false;
  }
  if (Math.floor(currentDepth + 0.0001) === Math.floor(targetDepth + 0.0001)) return true;
  return obstacleContactsAt(track, rider.x, rider.y, targetDepth) <= obstacleContactsAt(track, rider.x, rider.y, currentDepth);
}

export function laneOccupied(
  rider: RiderState,
  allRiders: RiderState[],
  atX: number,
  atY: number,
  targetLane: number,
  ignoreHeight: boolean
): boolean {
  for (let i = 0; i < allRiders.length; i++) {
    const other = allRiders[i];
    if (other.id === rider.id) continue;
    if (
      bikeDepthsOverlap(other.lanePos, targetLane) &&
      Math.abs(other.x - atX) <= 74.0 &&
      (ignoreHeight || Math.abs(other.y - atY) <= 58.0)
    ) {
      return true;
    }
  }
  return false;
}

function obstacleContactsAt(track: TrackData, atX: number, atY: number, depth: number): number {
  const probeR = 2.5;
  const z = depth * 100.0 + 50.0;
  let contacts = 0;
  const obsList = track.obstacles;
  for (let i = lowerBoundObstacleIndex(obsList, atX - 420); i < obsList.length; i++) {
    const obs = obsList[i];
    if (obs.x > atX + 420) break;
    const shape = OBSTACLE_SHAPES[obs.type];
    if (!shape) continue;
    const oz0 = obs.lane * 100.0;
    if (z + BIKE_DEPTH * 0.5 < oz0 || z - BIKE_DEPTH * 0.5 > oz0 + shape.zWidth) continue;
    const oy = groundHeight(track, obs.x);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const v of shape.poly) {
      minX = Math.min(minX, obs.x + v.x);
      maxX = Math.max(maxX, obs.x + v.x);
      minY = Math.min(minY, oy + v.y);
      maxY = Math.max(maxY, oy + v.y);
    }
    if (atX + probeR >= minX && atX - probeR <= maxX && atY + probeR >= minY && atY - probeR <= maxY) {
      contacts++;
    }
  }
  return contacts;
}

export interface TriggerEvents {
  onCoolingStrip?: () => void;
  onEnergizerPickup?: (x: number, y: number, z: number) => void;
  onBoostPad?: (x: number, y: number, z: number) => void;
  onWhoopSkim?: (x: number, y: number, z: number) => void;
  onOilSlick?: () => void;
}

export function applySurfaceHazardsAndTriggers(
  rider: RiderState,
  oldX: number,
  track: TrackData,
  onCoolingStrip?: () => void,
  onEnergizerPickup?: (x: number, y: number, z: number) => void,
  extra?: TriggerEvents
): void {
  let inWater = false;
  const bucketList = track.obstacleBuckets
    ? track.obstacleBuckets.get(Math.floor(rider.x / 512))
    : track.obstacles;
  const scanList = bucketList || track.obstacles;

  for (let i = 0; i < scanList.length; i++) {
    const obs = scanList[i];
    if (obs.type === "WaterHazard" && Math.abs(rider.x - obs.x) <= 50 && rider.lane >= obs.lane && rider.lane <= obs.lane + 1) {
      inWater = true;
    } else if (obs.type === "WideWaterHazard" && Math.abs(rider.x - obs.x) <= 50) {
      inWater = true;
    }

    // Continuous 240px Excitebike / Supercross Whoops washboard zone
    if (
      obs.type === "Whoops" &&
      obs.lane === rider.lane &&
      rider.x >= obs.x &&
      rider.x <= obs.x + 240 &&
      rider.grounded &&
      !rider.ragdoll
    ) {
      const ang = wrapAngle(rider.angle);
      const isWheelieSkim = ang < -0.09 || (rider.wheels[0].contact && !rider.wheels[1].contact);
      if (isWheelieSkim) {
        // Skillful wheelie skim across the tops of the whoops!
        rider.vx = Math.min(1380, rider.vx + 8.5);
        rider.wheels[0].vx = rider.vx;
        if (!rider.whoopCooldown || rider.whoopCooldown <= 0) {
          rider.whoopCooldown = 0.85;
          addRideBoost(rider.rideBoost, 750);
          extra?.onWhoopSkim?.(rider.x, rider.y, rider.lanePos * 100 + 50);
        }
      } else {
        // Plowing flat into whoops chatters suspension & scrubs speed
        rider.vx *= 0.965;
        rider.wheels[0].vx *= 0.965;
        rider.wheels[1].vx *= 0.965;
        const phase = Math.sin(((rider.x - obs.x) / 60.0) * Math.PI * 2);
        rider.vy -= Math.max(0, phase) * 26.0;
        rider.angVel += phase * 0.14;
      }
      continue;
    }

    // CoolantGate spans 2 lanes (obs.lane .. obs.lane + 1)
    if (
      obs.type === "CoolantGate" &&
      rider.lane >= obs.lane &&
      rider.lane <= obs.lane + 1 &&
      oldX < obs.x &&
      rider.x >= obs.x &&
      rider.y > groundHeight(track, rider.x) - 190
    ) {
      rider.heat = Math.max(0, rider.heat - 85);
      rider.overheated = false;
      rider.overheatTimer = 0;
      addRideBoost(rider.rideBoost, 1000);
      onCoolingStrip?.();
      continue;
    }

    // Non-polygon single-lane trigger obstacles (Energizer, MudPit, BoostPad, OilSlick)
    if (!OBSTACLE_SHAPES[obs.type] && obs.lane === rider.lane && oldX < obs.x && rider.x >= obs.x && rider.y > groundHeight(track, rider.x) - 140) {
      if (obs.type === "Energizer") {
        addRideBoost(rider.rideBoost, 2500);
        const wasHot = rider.heat > 35;
        rider.heat = Math.max(0, rider.heat - 50);
        if (rider.overheated && rider.heat <= 30) {
          rider.overheated = false;
          rider.overheatTimer = 0;
        }
        onEnergizerPickup?.(obs.x, groundHeight(track, obs.x) - 18, obs.lane * 100 + 50);
        if (wasHot) onCoolingStrip?.();
      } else if (obs.type === "BoostPad") {
        rider.vx = Math.min(1420, Math.max(rider.vx + 340, 980));
        rider.wheels[0].vx = rider.vx;
        rider.wheels[1].vx = rider.vx;
        rider.boostPadTimer = 0.75;
        rider.heat = Math.max(0, rider.heat - 18);
        addRideBoost(rider.rideBoost, 1500);
        extra?.onBoostPad?.(obs.x, groundHeight(track, obs.x) - 10, obs.lane * 100 + 50);
      } else if (obs.type === "MudPit") {
        rider.vx *= 0.72;
        rider.wheels[0].vx *= 0.72;
        rider.wheels[1].vx *= 0.72;
      } else if (obs.type === "OilSlick") {
        rider.oilSlickTimer = 1.15;
        extra?.onOilSlick?.();
      }
    }
  }
  rider.motorSpeedLimit = inWater ? 10.0 : 50.0;
}

// Exact Godot AI controls (_update_ai_controls + smart hazard lane choice)
export function updateAIControls(
  rider: RiderState,
  allRiders: RiderState[],
  track: TrackData,
  basePose: PoseMap,
  tick: number,
  delta: number
): void {
  // Persistent AI controls: reverses & switches lanes around obstacles if blocked instead of self-bailing & respawning!
  if (rider.ragdoll) {
    rider.stalledTime = 0;
    rider.reverseTimer = 0;
    return;
  }

  if (rider.avoidLaneTimer && rider.avoidLaneTimer > 0) {
    rider.avoidLaneTimer = Math.max(0, rider.avoidLaneTimer - delta);
  }

  if (rider.reverseTimer > 0) {
    rider.reverseTimer = Math.max(0, rider.reverseTimer - delta);
    rider.throttle = -1;
    rider.jets = 0;
    const clearLane = pickClearEscapeLane(rider, track, rider.lane);
    rider.aiTargetLane = clearLane;
    rider.avoidLane = rider.lane;
    rider.avoidLaneTimer = 3.0;
    const escapeDir = clearLane > rider.lanePos ? 1 : clearLane < rider.lanePos ? -1 : rider.lane < 2 ? 1 : -1;
    stepRiderSideways(rider, allRiders, track, escapeDir, delta);
    return;
  }

  // Right after a crash recovery (or stall escape), actively steer out of the crashed hazard lane BEFORE gunning full throttle into the same rock!
  if (
    rider.avoidLaneTimer &&
    rider.avoidLaneTimer > 0 &&
    rider.aiTargetLane >= 0 &&
    Math.abs(rider.lanePos - rider.aiTargetLane) > 0.08
  ) {
    const dir = rider.aiTargetLane > rider.lanePos ? 1 : -1;
    stepRiderSideways(rider, allRiders, track, dir, delta);
    rider.throttle = rider.lane === rider.avoidLane ? 0.18 : 1;
    rider.jets = 0;
    return;
  }

  if (rider.vx * rider.vx + rider.vy * rider.vy < UNITS_PER_METER * UNITS_PER_METER) {
    rider.stalledTime += delta;
    if (rider.stalledTime > 0.75) {
      rider.stalledTime = 0;
      rider.reverseTimer = 0.65;
      rider.invulnTimer = Math.max(rider.invulnTimer, 0.85);
      return;
    }
  } else {
    rider.stalledTime = 0;
  }

  // Humanized launch reaction delay off the starting grid (0.17s .. 0.82s) so 99 AI bikes don't launch on frame 0
  const launchDelayTicks = 10 + (rider.legacyId % 14) * 3;
  if (tick < launchDelayTicks && rider.lap === 0 && rider.x < 850) {
    rider.throttle = 0;
    rider.jets = 0;
    return;
  }

  // Occasional conservative boost when grounded & engine is cool (never frame-0 robotic turbo-chaining!)
  if (
    rider.wheels[0].contact &&
    rider.wheels[1].contact &&
    rider.heat < 55 &&
    (tick + rider.id * 19) % 150 === 0
  ) {
    activateRideBoost(rider.rideBoost);
  }

  const slopeDeg = rider.vx < 0 ? Math.trunc((trackAngle(track, rider.x) * 180) / Math.PI) : 0;
  rider.throttle = rider.vx < 0 && slopeDeg > 15 ? -1 : 1;
  rider.jets = 0;
  const ang = wrapAngle(rider.angle);

  if (rider.grounded) {
    rider.commitBackflip = false;
    if (rider.wheels[0].contact && !rider.wheels[1].contact && ang < -0.5) {
      rider.jets = 1;
    }
    // Humanized short-range lane selection (460px lookahead every 24 ticks instead of 1300px X-ray vision)
    if (tick % 24 === rider.id % 24) {
      const scores = [0, 0, 0, 0, 0];
      const preferredLane = rider.id % 5;
      const distracted = (tick + rider.id * 7) % 5 === 0;
      for (let l = 0; l < 5; l++) {
        scores[l] -= Math.abs(l - rider.lanePos) * 0.9;
        if (l === preferredLane && !(rider.avoidLaneTimer && rider.avoidLaneTimer > 0 && l === rider.avoidLane)) {
          scores[l] += 2.0;
        }
        if (rider.avoidLaneTimer && rider.avoidLaneTimer > 0 && l === rider.avoidLane) {
          scores[l] -= 30.0;
        }
      }
      const obsList = track.obstacles;
      for (let i = lowerBoundObstacleIndex(obsList, rider.x - 20); i < obsList.length; i++) {
        const obs = obsList[i];
        const dx = obs.x - rider.x;
        if (dx > 460) break;
        if (obs.type === "Boulder" || obs.type === "SmallBoulder") {
          scores[obs.lane] -= distracted && obs.type === "SmallBoulder" ? 3 : 14;
        } else if (!distracted && (obs.type === "MudPit" || obs.type === "OilSlick")) {
          scores[obs.lane] -= 4;
        } else if (obs.type === "Roadblock" || obs.type === "WaterHazard") {
          for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) scores[l] -= 10;
        } else if (obs.type === "Energizer" || obs.type === "BoostPad") {
          scores[obs.lane] += dx < 320 ? 2.5 : 1.0;
        } else if (obs.type === "CoolantGate" && rider.heat > 55) {
          for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) scores[l] += 5;
        } else if (obs.type === "Ramp" || obs.type === "SteepRamp") {
          scores[obs.lane] += 1.5;
        } else if (obs.type === "DoubleRamp") {
          for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) scores[l] += 1.5;
        }
      }
      let bestL = rider.lane;
      let bestS = -1e9;
      for (let l = 0; l < 5; l++) {
        if (scores[l] > bestS) {
          bestS = scores[l];
          bestL = l;
        }
      }
      const dir = bestL > rider.lane ? 1 : bestL < rider.lane ? -1 : 0;
      stepRiderSideways(rider, allRiders, track, dir, delta);
    } else {
      stepRiderSideways(rider, allRiders, track, 0, delta);
    }
    return;
  }

  // Airborne pitch control: relaxed human-like deadzone and rare stunt flips
  const futureX = rider.x + Math.max(150, rider.vx * 0.72);
  const futureClearance = groundHeight(track, futureX) - (rider.y + 45.0);
  if (
    !rider.commitBackflip &&
    rider.vy < -390.0 &&
    groundHeight(track, rider.x) - (rider.y + 45.0) > 45.0 &&
    futureClearance > 155.0 &&
    rider.id % 14 === 0
  ) {
    rider.commitBackflip = true;
  }
  if (rider.commitBackflip) {
    rider.jets = ang > 0.45 ? 1 : -1;
    if (ang > 0.45) rider.commitBackflip = false;
  } else {
    const landingSlope = Math.max(-0.45, Math.min(0.55, trackAngle(track, rider.x + Math.max(80, rider.vx * 0.28))));
    const pitchErr = ang - landingSlope;
    if (pitchErr > 0.34) {
      rider.jets = -1;
    } else if (pitchErr < -0.34) {
      rider.jets = 1;
    }
  }
}

function pickClearEscapeLane(rider: RiderState, track: TrackData, avoidLane = -1): number {
  const penalty = [0, 0, 0, 0, 0];
  if (avoidLane >= 0 && avoidLane < 5) {
    penalty[avoidLane] += 65; // Strongly prefer switching out of the lane where we just crashed/stalled!
  }
  const obsList = track.obstacles;
  for (let i = lowerBoundObstacleIndex(obsList, rider.x - 80); i < obsList.length; i++) {
    const obs = obsList[i];
    const dx = obs.x - rider.x;
    if (dx > 480) break;
    if (obs.type === "Boulder" || obs.type === "SmallBoulder") {
      if (obs.lane >= 0 && obs.lane < 5) penalty[obs.lane] += 120;
    } else if (obs.type === "Roadblock") {
      for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) penalty[l] += 120;
    } else if (obs.type === "WaterHazard") {
      for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) penalty[l] += 28;
    } else if (obs.type === "MudPit" || obs.type === "OilSlick") {
      if (obs.lane >= 0 && obs.lane < 5) penalty[obs.lane] += 22;
    }
  }
  let bestLane = (rider.lane + 1) % 5;
  let bestScore = -1e9;
  for (let l = 0; l < 5; l++) {
    const score = -penalty[l] - Math.abs(l - rider.lanePos) * 2.0;
    if (score > bestScore) {
      bestScore = score;
      bestLane = l;
    }
  }
  return bestLane;
}

export function recoverRider(
  rider: RiderState,
  _allRiders: RiderState[],
  track: TrackData,
  basePose: PoseMap
): void {
  // Persistent in-place ground remount: NEVER teleport ahead or drop from 245px up in the sky!
  let atX = rider.x;
  const crashedLane = rider.lane;
  let nextLane = crashedLane;

  if (!rider.isHuman) {
    // AI riders ALWAYS pick a clear new lane away from the hazard they crashed on and actively steer into it!
    const targetClearLane = pickClearEscapeLane(rider, track, crashedLane);
    if (obstacleContactsAt(track, atX, groundHeight(track, atX) - 43.0, crashedLane) > 0) {
      if (obstacleContactsAt(track, atX, groundHeight(track, atX) - 43.0, targetClearLane) === 0) {
        nextLane = targetClearLane;
      } else {
        atX -= 85.0;
      }
    } else {
      // Nudge 55px back from the obstacle face if close so the AI smoothly steers around it without clipping it!
      atX -= 45.0;
    }
    rider.aiTargetLane = targetClearLane;
    rider.avoidLane = crashedLane;
    rider.avoidLaneTimer = 3.8;
  } else if (obstacleContactsAt(track, atX, groundHeight(track, atX) - 43.0, nextLane) > 0) {
    // Human rider: pick an adjacent clear lane if physically wedged inside a boulder, otherwise nudge 80px back
    let foundClear = false;
    for (const candidate of [(nextLane + 1) % 5, (nextLane + 4) % 5, (nextLane + 2) % 5]) {
      if (obstacleContactsAt(track, atX, groundHeight(track, atX) - 43.0, candidate) === 0) {
        nextLane = candidate;
        foundClear = true;
        break;
      }
    }
    if (!foundClear) {
      atX -= 80.0;
    }
  }

  rider.lane = nextLane;
  rider.lanePos = nextLane;
  const atY = groundHeight(track, atX) - 43.0;
  resetRiderAt(rider, atX, atY, basePose);
  if (!rider.isHuman && rider.aiTargetLane !== nextLane) {
    rider.laneDelta = rider.aiTargetLane > nextLane ? 1 : -1;
  }
  rider.invulnTimer = 1.45; // Brief ghost pass-through while switching lanes & getting back up to speed
}

export function emitLandingDustBurst(
  rider: RiderState,
  particles: Particle[],
  biome: 0 | 1 | 2,
  wetWeather: boolean,
  intensity = 1.0
): void {
  if (particles.length > 680) return;
  const wz = rider.lanePos * 100.0 + 50.0;
  for (let wi = 0; wi < 2; wi++) {
    const w = rider.wheels[wi];
    // Billowing radial landing dust clouds from both tires
    const puffCount = Math.min(4, Math.max(2, Math.round(3 * intensity)));
    for (let k = 0; k < puffCount; k++) {
      const dir = k % 2 === 0 ? -1 : 1;
      particles.push({
        x: w.x + dir * (6 + Math.random() * 12),
        y: w.y + 12.0,
        z: wz,
        vx: rider.vx * 0.22 + dir * (55 + Math.random() * 115) * intensity,
        vy: -(28 + Math.random() * 55) * intensity,
        age: 0,
        life: 0.55 + Math.random() * 0.32,
        size: (20 + Math.random() * 14) * Math.min(1.45, 0.85 + intensity * 0.35),
        kind: 6,
        biome,
        fg: true,
      });
    }
    // Flying dirt / mud clods kicked outward on heavy touchdown
    const clodCount = Math.min(4, Math.max(2, Math.round(3 * intensity)));
    for (let c = 0; c < clodCount; c++) {
      const spread = -0.8 - Math.random() * 1.4;
      const spd = (130 + Math.random() * 170) * intensity;
      particles.push({
        x: w.x + (Math.random() * 14 - 7),
        y: w.y + 10.0,
        z: wz,
        vx: rider.vx * 0.3 + Math.cos(spread) * spd * (wi === 0 ? -1 : 0.6),
        vy: -Math.abs(Math.sin(spread)) * spd - 45,
        age: 0,
        life: 0.45 + Math.random() * 0.25,
        size: 8.5 + Math.random() * 6.5,
        kind: wetWeather ? 8 : 7,
        fg: true,
      });
    }
    if (wetWeather) {
      for (let s = 0; s < 2; s++) {
        particles.push({
          x: w.x,
          y: w.y + 11.0,
          z: wz,
          vx: rider.vx * 0.25 + (Math.random() * 160 - 110),
          vy: -120 - Math.random() * 110,
          age: 0,
          life: 0.38,
          size: 9 + Math.random() * 6,
          kind: 3,
          fg: true,
        });
      }
    }
  }
}

export function emitMudSplatterBurst(rider: RiderState, particles: Particle[], biome: 0 | 1 | 2): void {
  if (particles.length > 680) return;
  const wz = rider.lanePos * 100.0 + 50.0;
  const rear = rider.wheels[0];
  for (let i = 0; i < 8; i++) {
    particles.push({
      x: rear.x - 6 + (Math.random() * 16 - 8),
      y: rear.y + 10,
      z: wz,
      vx: -Math.abs(rider.vx) * (0.22 + Math.random() * 0.28) - 60 - Math.random() * 90,
      vy: -140 - Math.random() * 175,
      age: 0,
      life: 0.48 + Math.random() * 0.25,
      size: 10 + Math.random() * 7.5,
      kind: 8,
      fg: true,
    });
  }
  for (let i = 0; i < 3; i++) {
    particles.push({
      x: rear.x - 10,
      y: rear.y + 12,
      z: wz,
      vx: -Math.abs(rider.vx) * 0.18 - 40 * i,
      vy: -35 - Math.random() * 40,
      age: 0,
      life: 0.65,
      size: 24 + Math.random() * 10,
      kind: 6,
      biome: 2,
      fg: i === 0,
    });
  }
  void biome;
}

export function emitBikeParticles(
  rider: RiderState,
  particles: Particle[],
  biome: 0 | 1 | 2 = 0,
  weather: WeatherType = "dust",
  isFocus = false
): void {
  if (rider.ragdoll || particles.length > 660) return;
  const wz = rider.lanePos * 100.0 + 50.0;
  const rear = rider.wheels[0];
  const front = rider.wheels[1];
  const cos = Math.cos(rider.angle);
  const sin = Math.sin(rider.angle);
  const exX = rear.x + (-18 * cos - -14 * sin);
  const exY = rear.y + (-18 * sin + -14 * cos);
  const absVx = Math.abs(rider.vx);
  const wet = weather === "rain" || weather === "storm";
  const dustyMult = weather === "dust" ? 1.3 : 1.0;

  // 1. Exhaust smoke / turbo plasma flame sparks
  if (rider.boosting) {
    particles.push({
      x: exX,
      y: exY,
      z: wz,
      vx: -210.0 - absVx * 0.25 + (Math.random() * 50 - 25),
      vy: -15.0 + Math.random() * 30.0,
      age: 0,
      life: 0.28,
      size: 16.0 + Math.random() * 10.0,
      kind: 2,
      fg: true,
    });
  } else {
    particles.push({
      x: exX,
      y: exY,
      z: wz,
      vx: -60.0 - absVx * 0.15 + (Math.random() * 30 - 15),
      vy: -30.0 + Math.random() * 25.0,
      age: 0,
      life: 0.52,
      size: 10.0 + Math.random() * 7.0,
      kind: 0,
    });
  }

  // 2. Driven Rear-Tire Rooster-Tail: Flying Dirt/Mud Clods + Billowing Biome Dust Plumes + Wet Spray!
  if (rear.contact && (absVx > 110.0 || rider.throttle !== 0)) {
    const inWater = rider.motorSpeedLimit < 20.0;
    const speedFactor = Math.min(1.75, Math.max(0.45, absVx / 650.0)) * (rider.boosting ? 1.35 : 1.0);
    const tx = -rear.normalY;
    const ty = rear.normalX;
    const kickBackX = -(tx >= 0 ? tx : -tx);
    const kickBackY = -(tx >= 0 ? ty : -ty);

    if (inWater) {
      // Dramatic water hazard rooster-tail fan
      const dropCount = isFocus ? 3 : 2;
      for (let d = 0; d < dropCount; d++) {
        particles.push({
          x: rear.x - 10.0 + (Math.random() * 10 - 5),
          y: rear.y + 13.0,
          z: wz,
          vx: kickBackX * (120 + absVx * 0.35 + Math.random() * 90),
          vy: -155.0 - speedFactor * 95.0 - Math.random() * 85.0,
          age: 0,
          life: 0.44 + Math.random() * 0.15,
          size: 10.0 + Math.random() * 8.0,
          kind: 3,
          fg: true,
        });
      }
    } else {
      // A) Chunky parabolic DirtClod / MudClod rooster-tail kicked up off the rear knobs!
      const clodCount = isFocus || rider.boosting ? 2 : 1;
      for (let c = 0; c < clodCount; c++) {
        const loft = 125.0 + speedFactor * 115.0 + Math.random() * 75.0;
        particles.push({
          x: rear.x - 12.0 + (Math.random() * 8 - 4),
          y: rear.y + 12.0 + (Math.random() * 4 - 2),
          z: wz,
          vx: kickBackX * (95.0 + absVx * (0.24 + Math.random() * 0.18)) - Math.random() * 55.0,
          vy: kickBackY * (80.0 + absVx * 0.16) - loft,
          age: 0,
          life: 0.44 + Math.random() * 0.24,
          size: (7.5 + Math.random() * 6.5) * Math.min(1.3, 0.8 + speedFactor * 0.3),
          kind: wet ? (c === 0 ? 8 : 1) : 7,
          fg: true,
        });
      }

      // B) Fine Dirt grit spray
      particles.push({
        x: rear.x - 11.0,
        y: rear.y + 13.0,
        z: wz,
        vx: -rider.vx * 0.28 + (Math.random() * 60 - 45),
        vy: -115.0 * speedFactor + Math.random() * 55.0,
        age: 0,
        life: 0.36,
        size: 6.5 + Math.random() * 5.0,
        kind: wet ? 3 : 1,
        fg: true,
      });

      // C) Billowing Biome-Tinted Dust Plume trailing behind the rear tire!
      if (!wet || Math.random() < 0.45) {
        particles.push({
          x: rear.x - 15.0 + (Math.random() * 10 - 5),
          y: rear.y + 11.0,
          z: wz,
          vx: -rider.vx * 0.14 - (35 + Math.random() * 45) * dustyMult,
          vy: -24.0 - Math.random() * 34.0,
          age: 0,
          life: (0.58 + Math.random() * 0.32) * dustyMult,
          size: (17.0 + Math.random() * 11.0) * Math.min(1.4, 0.78 + speedFactor * 0.35) * dustyMult,
          kind: 6,
          biome: wet ? 2 : biome,
          fg: isFocus && Math.random() < 0.5,
        });
      }

      // D) Wet rain-spray mist kicked up off tires when racing in RAIN / STORM!
      if (wet && absVx > 240.0) {
        particles.push({
          x: rear.x - 13.0,
          y: rear.y + 11.0,
          z: wz,
          vx: -rider.vx * 0.32 - 45 - Math.random() * 60,
          vy: -95.0 - Math.random() * 85.0,
          age: 0,
          life: 0.34 + Math.random() * 0.14,
          size: 8.5 + Math.random() * 6.5,
          kind: 3,
          fg: true,
        });
      }
    }
  }

  // 3. Front-Tire Braking Skid Dust / Wet Spray & OilSlick Fishtail Plumes
  if (front.contact && absVx > 200.0 && (rider.throttle < 0 || wet || (rider.oilSlickTimer && rider.oilSlickTimer > 0))) {
    if (rider.throttle < 0 || (rider.oilSlickTimer && rider.oilSlickTimer > 0)) {
      particles.push({
        x: front.x + 4.0,
        y: front.y + 13.0,
        z: wz,
        vx: rider.vx * 0.35 + (Math.random() * 50 - 25),
        vy: -32.0 - Math.random() * 35.0,
        age: 0,
        life: 0.45,
        size: 16.0 + Math.random() * 8.0,
        kind: 6,
        biome,
        fg: true,
      });
    } else if (wet && isFocus) {
      particles.push({
        x: front.x - 4.0,
        y: front.y + 12.0,
        z: wz,
        vx: -rider.vx * 0.22 - 20,
        vy: -65.0 - Math.random() * 45.0,
        age: 0,
        life: 0.28,
        size: 7.0 + Math.random() * 4.0,
        kind: 3,
        fg: true,
      });
    }
  }
}

export interface WreckEvent {
  attacker: RiderState;
  victim: RiderState;
  x: number;
  y: number;
  z: number;
  color: string;
}

export function emitWreckBurst(
  wx: number,
  wy: number,
  wz: number,
  attackerVx: number,
  laneColor: string,
  particles: Particle[],
  biome: 0 | 1 | 2,
  intense: boolean
): void {
  if (particles.length > 740) return;

  // 1. Additive fiery orange-white impact sparks exploding radially
  const fireCount = intense ? 22 : 9;
  for (let i = 0; i < fireCount; i++) {
    const ang = (i / fireCount) * Math.PI * 2 + (Math.random() * 0.35 - 0.175);
    const spd = (intense ? 180 : 120) + Math.random() * 240;
    particles.push({
      x: wx + (Math.random() * 18 - 9),
      y: wy + (Math.random() * 16 - 8),
      z: wz,
      vx: Math.cos(ang) * spd + attackerVx * 0.25,
      vy: Math.sin(ang) * spd - 65,
      age: 0,
      life: 0.34 + Math.random() * 0.22,
      size: (intense ? 18 : 13) + Math.random() * 10,
      kind: 2,
      fg: true,
    });
  }

  // 2. Electric-cyan 100% Turbo Siphon energy sparks
  const energyCount = intense ? 14 : 6;
  for (let i = 0; i < energyCount; i++) {
    const ang = (i / energyCount) * Math.PI * 2 + 0.2;
    const spd = 150 + Math.random() * 210;
    particles.push({
      x: wx,
      y: wy - 6,
      z: wz,
      vx: Math.cos(ang) * spd + attackerVx * 0.3,
      vy: Math.sin(ang) * spd - 75,
      age: 0,
      life: 0.40 + Math.random() * 0.18,
      size: (intense ? 19 : 13) + Math.random() * 8,
      kind: 4,
      fg: true,
    });
  }

  // 3. Flying metallic & lane-colored bike shards + dirt clods
  const shardColors = [laneColor, "#ffd24c", "#f8fafc", "#ff5533", "#4cf2ff"];
  const shardCount = intense ? 14 : 6;
  for (let i = 0; i < shardCount; i++) {
    const ang = -Math.PI * 0.92 + Math.random() * Math.PI * 0.84;
    const spd = 170 + Math.random() * 260;
    particles.push({
      x: wx + (Math.random() * 20 - 10),
      y: wy,
      z: wz,
      vx: Math.cos(ang) * spd + attackerVx * 0.28,
      vy: Math.sin(ang) * spd - 110,
      age: 0,
      life: 0.58 + Math.random() * 0.32,
      size: (intense ? 9.5 : 7.5) + Math.random() * 5.5,
      kind: i % 3 === 0 ? 7 : 5,
      color: shardColors[i % shardColors.length],
      fg: true,
    });
  }

  // 4. Billowing impact dust shockwave clouds
  const cloudCount = intense ? 4 : 2;
  for (let i = 0; i < cloudCount; i++) {
    const dir = i % 2 === 0 ? -1 : 1;
    particles.push({
      x: wx + dir * (10 + i * 6),
      y: wy + 12,
      z: wz,
      vx: attackerVx * 0.2 + dir * (70 + Math.random() * 90),
      vy: -35 - Math.random() * 55,
      age: 0,
      life: 0.62 + Math.random() * 0.25,
      size: (intense ? 28 : 20) + Math.random() * 12,
      kind: 6,
      biome,
      fg: true,
    });
  }
}

export function resolveRiderCollisions(
  riders: RiderState[],
  loopSpan = 0,
  basePose?: PoseMap,
  raceTime = 0,
  playerSlot = -1
): WreckEvent[] {
  // Fast 128-unit spatial hash grid on circular loop -> O(N) instead of O(N^2) 4,950 pairs!
  const cellSize = 128;
  const grid = new Map<number, RiderState[]>();
  const numCells = loopSpan > 0 ? Math.max(1, Math.ceil(loopSpan / cellSize)) : 0;
  const wrecks: WreckEvent[] = [];

  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    if (r.ragdoll || r.invulnTimer > 0) continue;
    let cell = Math.floor(r.x / cellSize);
    if (numCells > 0) cell = ((cell % numCells) + numCells) % numCells;
    let bucket = grid.get(cell);
    if (!bucket) {
      bucket = [];
      grid.set(cell, bucket);
    }
    bucket.push(r);
  }

  for (const [cell, bucket] of grid.entries()) {
    const nextCell = numCells > 0 ? (cell + 1) % numCells : cell + 1;
    const neighborBucket = grid.get(nextCell);

    for (let i = 0; i < bucket.length; i++) {
      const a = bucket[i];
      if (a.ragdoll) continue;
      // Pairs inside same cell
      for (let j = i + 1; j < bucket.length; j++) {
        if (!bucket[j].ragdoll) {
          collideRiderPair(a, bucket[j], loopSpan, basePose, raceTime, playerSlot, wrecks);
          if (a.ragdoll) break;
        }
      }
      // Pairs with adjacent forward cell
      if (!a.ragdoll && neighborBucket && nextCell !== cell) {
        for (let j = 0; j < neighborBucket.length; j++) {
          if (!neighborBucket[j].ragdoll) {
            collideRiderPair(a, neighborBucket[j], loopSpan, basePose, raceTime, playerSlot, wrecks);
            if (a.ragdoll) break;
          }
        }
      }
    }
  }
  return wrecks;
}

function canAttackerWreckVictim(
  atk: RiderState,
  vic: RiderState,
  dxToVic: number,
  closingSpeed: number,
  playerSlot: number
): boolean {
  if (atk.ragdoll || vic.ragdoll || atk.finished || vic.finished) return false;
  const atkIsHuman = atk.isHuman || atk.id === playerSlot;
  const vicIsHuman = vic.isHuman || vic.id === playerSlot;

  // Never let slow AI jostling cheaply wreck a human player unless hit by an extreme boosting slam
  if (!atkIsHuman && vicIsHuman) {
    return atk.boosting && !vic.boosting && atk.vx - vic.vx > 340 && closingSpeed > 320;
  }

  // Human player ramming, rear-clipping, jump-slamming, boost-plowing, or side-checking an AI rider!
  if (atkIsHuman && !vicIsHuman) {
    if (atk.boosting && atk.vx > 240) return true;
    if (dxToVic >= -18 && atk.vx - vic.vx >= 45 && atk.vx > 210) return true;
    if (atk.y < vic.y - 13 && atk.vy - vic.vy > 55) return true;
    if (atk.laneDelta !== 0 && Math.abs(atk.vx) > 250 && atk.vx >= vic.vx - 60) return true;
    if (closingSpeed > 95 && atk.vx >= vic.vx) return true;
    return false;
  }

  // Human-vs-Human or AI-vs-AI takedown (requires clear speed/boost/aerial superiority)
  if (atk.boosting && !vic.boosting && atk.vx - vic.vx > 80) return true;
  if (dxToVic > 0 && atk.vx - vic.vx > 185 && closingSpeed > 150) return true;
  if (atk.y < vic.y - 18 && atk.vy - vic.vy > 130) return true;
  return false;
}

function applyWreckTakedown(
  atk: RiderState,
  vic: RiderState,
  dxToVic: number,
  basePose: PoseMap,
  wrecks: WreckEvent[]
): void {
  const preAtkVx = atk.vx;
  bailRider(vic, basePose);

  // Launch victim's tumbling bike & intact ragdoll marionette coherently into the air!
  const fwdSign = dxToVic >= 0 ? 1 : -0.45;
  vic.vy -= 145;
  vic.vx += fwdSign * 85;
  vic.angVel += fwdSign * 7.5;
  const chest = vic.ragdollParts["Chest"];
  const comX = chest ? chest.x : vic.x;
  const comY = chest ? chest.y : vic.y;
  const launchVx = fwdSign * 125;
  const launchVy = -225;
  const launchSpin = fwdSign * (6.5 + Math.random() * 4.5);
  for (const part of Object.values(vic.ragdollParts)) {
    const rx = part.x - comX;
    const ry = part.y - comY;
    part.vx += launchVx - launchSpin * ry;
    part.vy += launchVy + launchSpin * rx;
    part.angVel += launchSpin;
  }

  // Attacker plows cleanly through with minimal momentum loss!
  atk.vx = Math.max(preAtkVx * 0.96, vic.vx * 0.85, 260);
  atk.wheels[0].vx = atk.vx;
  atk.wheels[1].vx = atk.vx;

  // Instantly fill attacker's entire Turbo capacity to 100% FULL (including rear-grid Overdrive Reserve!)
  atk.rideBoost.meter = Math.max(atk.rideBoost.meter, atk.rideBoost.maxMeter || FULL_METER);
  atk.heat = Math.max(0, atk.heat - 28);
  atk.overheated = false;
  atk.overheatTimer = 0;

  const laneIdx = Math.max(0, Math.min(4, Math.round(vic.lanePos)));
  wrecks.push({
    attacker: atk,
    victim: vic,
    x: vic.x,
    y: vic.y - 14,
    z: vic.lanePos * 100 + 50,
    color: WHEEL_COLORS[laneIdx],
  });
}

function collideRiderPair(
  a: RiderState,
  b: RiderState,
  loopSpan: number,
  basePose?: PoseMap,
  raceTime = 0,
  playerSlot = -1,
  wrecks?: WreckEvent[]
): void {
  if (!bikeDepthsOverlap(a.lanePos, b.lanePos)) return;
  const dx = loopSpan > 0 ? wrapDeltaX(b.x - a.x, loopSpan) : b.x - a.x;
  if (Math.abs(dx) > 82) return;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = 56;
  if (dist < minDist && dist > 1e-3) {
    const nx = dx / dist;
    const ny = dy / dist;
    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    const closingSpeed = Math.max(0, -vn);

    // Check for Takedown Wreck after brief 0.75s grid-launch grace window!
    if (basePose && wrecks && raceTime >= 0.75) {
      if (canAttackerWreckVictim(a, b, dx, closingSpeed, playerSlot)) {
        applyWreckTakedown(a, b, dx, basePose, wrecks);
        return;
      }
      if (canAttackerWreckVictim(b, a, -dx, closingSpeed, playerSlot)) {
        applyWreckTakedown(b, a, -dx, basePose, wrecks);
        return;
      }
    }

    const pen = (minDist - dist) * 0.5;
    a.x -= nx * pen;
    a.y -= ny * pen;
    b.x += nx * pen;
    b.y += ny * pen;
    a.wheels[0].x -= nx * pen;
    a.wheels[1].x -= nx * pen;
    b.wheels[0].x += nx * pen;
    b.wheels[1].x += nx * pen;

    if (vn < 0) {
      const imp = vn * 0.55;
      a.vx += nx * imp;
      a.vy += ny * imp;
      b.vx -= nx * imp;
      b.vy -= ny * imp;
    }
  }
}

export { updateRideBoostJump, consumeRideBoost };
