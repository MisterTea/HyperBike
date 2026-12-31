export type ActionName =
  | "gas"
  | "brake"
  | "turbo"
  | "leanBack"
  | "leanFwd"
  | "laneUp"
  | "laneDown"
  | "stunt";

export interface ControlInput {
  gas: boolean;
  brake: boolean;
  turbo: boolean;
  leanBack: boolean;
  leanFwd: boolean;
  laneUp: boolean;
  laneDown: boolean;
  stunt: boolean;
  driverSkin?: number;
  bikeSkin?: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface PartPose {
  x: number;
  y: number;
  angle: number;
}

export type PoseMap = Record<string, PartPose>;

export interface TrackObstacle {
  type: string;
  x: number;
  lane: number; // 0..4
  hit: boolean;
}

export interface TrackData {
  index: number;
  id: string;
  name: string;
  difficulty?: "EASY" | "MEDIUM" | "HARD" | "EXTREME";
  laps: number;
  points: Vec2[]; // includes 9-point cubic Bezier subdivisions!
  obstacles: TrackObstacle[];
  obstacleBuckets?: Map<number, TrackObstacle[]>;
  length: number;
}

export interface LandscapeLayer {
  img: HTMLImageElement;
  speedup: number;
  ymin: number;
  ymax: number;
  xsize: number;
}

export interface LandscapeData {
  name: string;
  trackTop: HTMLImageElement | null;
  trackSide: HTMLImageElement | null;
  startingLine: HTMLImageElement | null;
  bgLayers: LandscapeLayer[];
  fgLayers: LandscapeLayer[];
}

export interface RagdollPart {
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  radius: number;
}

export interface WheelBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;
  contact: boolean;
  normalX: number;
  normalY: number;
}

export interface RideBoostState {
  meter: number; // 0..maxMeter (FULL_METER = 10000 activates turbo; rear-grid bikes get up to 25000 maxMeter!)
  maxMeter: number;
  gainMult: number;
  active: boolean;
  airMs: number;
  rotationInAir: number;
  previousAngle: number;
  previousTickAirborne: boolean;
  landingOffset: number;
}

export interface RiderState {
  id: number; // 0-based slot index (0..99)
  legacyId: number; // 1-based rider ID (id + 1)
  peerId: number; // >0 if human, 0 if AI
  name: string;
  isHuman: boolean;
  tintColor: string;
  driverSkin: number; // 0..5 swappable driver appearance (visual-only, identical proportions & physics)
  bikeSkin: number; // 0..5 swappable bike appearance (visual-only, identical proportions & physics)
  hasCrown?: boolean; // true for the active player session holding the most wins on the server!

  // Chassis RigidBody2D state (in exact Godot world units!)
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angVel: number;

  // Front & Rear wheel bodies (0 = rear, 1 = front)
  wheels: [WheelBody, WheelBody];

  // Mounted head world position & contact count
  headX: number;
  headY: number;
  headContacts: number;

  // Lane / Z depth (0.0 .. 4.0, wz = lanePos * 100 + 50)
  lane: number;
  lanePos: number;
  laneDelta: number;
  inputLaneDelta: number;
  pendingLaneTick: number;
  pendingLaneDelta: number;

  // Controls & modifiers
  throttle: number; // -1, 0, +1
  jets: number; // -1, 0, +1
  boosting: boolean;
  motorSpeedLimit: number; // 50 normal, 10 in water
  speedMult: number;
  accelMult: number;
  turboMult: number;
  airMult: number;
  coolMult: number;
  draftBonus: number;

  // Engine heat & surface status timers
  heat: number;
  heatEnabled: boolean;
  overheated: boolean;
  overheatTimer: number;
  oilSlickTimer?: number;
  boostPadTimer?: number;
  whoopCooldown?: number;

  // Stunts & Ragdoll
  stuntTick: number; // -1 when not stunting
  ridingPose: PoseMap | null;
  ragdoll: boolean;
  ragdollElapsedMs: number;
  recoveryDelayMs: number;
  ragdollParts: Record<string, RagdollPart>;

  // Boost & Jump judge
  rideBoost: RideBoostState;

  // Race state
  grounded: boolean;
  lap: number; // 0-based completed laps (0, 1, 2 -> finished at 3)
  finished: boolean;
  finishTime: number;
  rank: number; // 1..N

  // AI state
  commitBackflip: boolean;
  stalledTime: number;
  reverseTimer: number;
  invulnTimer: number;
  contactTicks: number;
  aiTargetLane: number;
  avoidLane?: number;
  avoidLaneTimer?: number;
}

export type WeatherType = "dust" | "rain" | "storm" | "fog" | "snow" | "clear";

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  // 0=EngineSmoke, 1=Dirt, 2=TurboFlame, 3=WaterSplash, 4=EnergySpark, 5=Confetti, 6=DustPlume, 7=DirtClod, 8=MudClod
  kind: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  color?: string;
  biome?: 0 | 1 | 2; // 0=coastal gold, 1=canyon terracotta, 2=stadium dark loam
  fg?: boolean; // true = draw over riders so tire roost clods & fresh dust pop clearly in front of bikes!
}

export interface FloatingPopup {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

export interface WreckFx {
  x: number;
  y: number;
  z: number;
  color: string;
  age: number;
  life: number;
  intense: boolean;
}

export interface CheckeredFlagFx {
  x: number; // 0..1 normalized viewport X so it fills desktop & portrait equally!
  y: number; // 0..1 normalized viewport Y
  vx: number;
  vy: number;
  size: number;
  angle: number;
  angVel: number;
  wavePhase: number;
  waveSpeed: number;
}

export interface NetPlayerInfo {
  id: number;
  name: string;
  spectating: boolean;
  wins?: number;
}

export interface RaceSnapshotRider {
  i: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  lp: number;
  l: number;
  bm: number; // boost meter
  ba: number; // boosting 0/1
  st: number; // stuntTick
  rg: number; // ragdoll 0/1
  wr0: number; // rear wheel angle
  wr1: number; // front wheel angle
  f: number; // finished 0/1
  ds?: number; // swappable driverSkin index
  bs?: number; // swappable bikeSkin index
  cr?: number; // 1 if wearing the server most-wins crown
}
