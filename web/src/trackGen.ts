import { TrackData, TrackObstacle, Vec2 } from "./types";

export type DifficultyTier = "EASY" | "MEDIUM" | "HARD" | "EXTREME";

export type PrefabTag =
  | "flow"
  | "air"
  | "rhythm"
  | "whoops"
  | "boost"
  | "cooling"
  | "slalom"
  | "hazard"
  | "cliff";

export interface BuiltPrefab {
  width: number;
  // Relative x in (0..width], absolute y where 500 is flat ground baseline (always ends at y=500!)
  points: Vec2[];
  obstacles: Array<{ type: string; x: number; lane: number }>;
}

export interface PrefabDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  tags: PrefabTag[];
  heatDelta: number; // >0 builds heat, <0 cools heat
  exitSpeed: "slow" | "normal" | "fast";
  needsEntrySpeed?: boolean;
  build: (rng: () => number, amp: number, mirror: boolean) => BuiltPrefab;
}

// Fast deterministic Mulberry32 PRNG
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mLane(lane: number, mirror: boolean, span = 1): number {
  if (!mirror) return Math.max(0, Math.min(5 - span, lane));
  return Math.max(0, Math.min(5 - span, 5 - span - lane));
}

function yAmp(targetY: number, amp: number): number {
  return Math.round(500 + (targetY - 500) * amp);
}

// ============================================================================
// 24 HANDCRAFTED EXCITEBIKE & TRIALS-INSPIRED PREFAB SECTIONS
// Every prefab starts and returns cleanly to baseline y=500 with tangent runout
// and guarantees >= 2 passable lanes at every X so 100 racers flow competitively!
// ============================================================================
export const PREFAB_LIBRARY: PrefabDef[] = [
  // --- TIER 1: FLOW, BASICS & HIGH-SPEED FUN ---
  {
    id: "rolling_warmup",
    name: "Rolling Warmup",
    tier: 1,
    tags: ["flow", "boost"],
    heatDelta: -5,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2400,
      points: [
        { x: 420, y: yAmp(370, amp) },
        { x: 920, y: 500 },
        { x: 1450, y: yAmp(340, amp) },
        { x: 2020, y: 500 },
        { x: 2400, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 180, lane: mLane(1, mir) },
        { type: "BoostPad", x: 180, lane: mLane(3, mir) },
        { type: "Energizer", x: 1150, lane: mLane(2, mir) },
        { type: "Energizer", x: 2180, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "tabletop_cruiser",
    name: "Excitebike Tabletop D",
    tier: 1,
    tags: ["air", "flow"],
    heatDelta: -10,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2500,
      points: [
        { x: 350, y: 500 },
        { x: 820, y: yAmp(270, amp) },
        { x: 1420, y: yAmp(270, amp) },
        { x: 2050, y: 500 },
        { x: 2500, y: 500 },
      ],
      obstacles: [
        { type: "Energizer", x: 1050, lane: mLane(1, mir) },
        { type: "Energizer", x: 1200, lane: mLane(1, mir) },
        { type: "Energizer", x: 1125, lane: mLane(3, mir) },
        { type: "SmallBoulder", x: 2260, lane: mLane(0, mir) },
      ],
    }),
  },
  {
    id: "chevron_express",
    name: "Chevron Express",
    tier: 1,
    tags: ["boost", "slalom"],
    heatDelta: -12,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2300,
      points: [
        { x: 900, y: 500 },
        { x: 1400, y: yAmp(400, amp) },
        { x: 1920, y: 500 },
        { x: 2300, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 300, lane: mLane(1, mir) },
        { type: "BoostPad", x: 780, lane: mLane(2, mir) },
        { type: "BoostPad", x: 1260, lane: mLane(3, mir) },
        { type: "SmallBoulder", x: 780, lane: mLane(0, mir) },
        { type: "SmallBoulder", x: 1260, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1980, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "coastal_step_down",
    name: "Coastal Step-Down",
    tier: 1,
    tags: ["air", "flow"],
    heatDelta: -8,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2600,
      points: [
        { x: 300, y: 500 },
        { x: 850, y: yAmp(240, amp) },
        { x: 1250, y: yAmp(240, amp) },
        { x: 2050, y: 500 },
        { x: 2600, y: 500 },
      ],
      obstacles: [
        { type: "Ramp", x: 1020, lane: mLane(2, mir) },
        { type: "Energizer", x: 1620, lane: mLane(2, mir) },
        { type: "Energizer", x: 2280, lane: mLane(0, mir) },
        { type: "Energizer", x: 2280, lane: mLane(4, mir) },
      ],
    }),
  },
  {
    id: "mud_slalom_easy",
    name: "Mud Gate Slalom",
    tier: 1,
    tags: ["slalom", "hazard"],
    heatDelta: 8,
    exitSpeed: "normal",
    build: (_rng, _amp, mir) => ({
      width: 2300,
      points: [{ x: 2300, y: 500 }],
      obstacles: [
        { type: "MudPit", x: 480, lane: mLane(0, mir) },
        { type: "MudPit", x: 480, lane: mLane(2, mir) },
        { type: "MudPit", x: 480, lane: mLane(4, mir) },
        { type: "Ramp", x: 960, lane: mLane(2, mir) },
        { type: "MudPit", x: 1380, lane: mLane(1, mir) },
        { type: "MudPit", x: 1380, lane: mLane(3, mir) },
        { type: "BoostPad", x: 1920, lane: mLane(1, mir) },
        { type: "BoostPad", x: 1920, lane: mLane(3, mir) },
      ],
    }),
  },
  {
    id: "cooling_valley",
    name: "Cryo Recovery Valley",
    tier: 1,
    tags: ["cooling", "flow"],
    heatDelta: -45,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2400,
      points: [
        { x: 450, y: yAmp(560, amp) },
        { x: 1050, y: yAmp(560, amp) },
        { x: 1620, y: yAmp(350, amp) },
        { x: 2140, y: 500 },
        { x: 2400, y: 500 },
      ],
      obstacles: [
        { type: "CoolantGate", x: 750, lane: mLane(0, mir, 2) },
        { type: "CoolantGate", x: 750, lane: mLane(3, mir, 2) },
        { type: "BoostPad", x: 1180, lane: mLane(2, mir) },
        { type: "Energizer", x: 2220, lane: mLane(1, mir) },
      ],
    }),
  },

  // --- TIER 2: RHYTHM, WHOOPS & SPLIT-LANE RISK/REWARD ---
  {
    id: "whoop_rhythm_intro",
    name: "Supercross Whoops Intro",
    tier: 2,
    tags: ["whoops", "rhythm"],
    heatDelta: 5,
    exitSpeed: "normal",
    build: (_rng, amp, mir) => ({
      width: 2400,
      points: [
        { x: 1350, y: 500 },
        { x: 1750, y: yAmp(350, amp) },
        { x: 2180, y: 500 },
        { x: 2400, y: 500 },
      ],
      obstacles: [
        { type: "Whoops", x: 360, lane: mLane(1, mir) },
        { type: "Whoops", x: 360, lane: mLane(2, mir) },
        { type: "Whoops", x: 360, lane: mLane(3, mir) },
        { type: "BoostPad", x: 680, lane: mLane(2, mir) },
        { type: "Whoops", x: 880, lane: mLane(1, mir) },
        { type: "Whoops", x: 880, lane: mLane(2, mir) },
        { type: "Whoops", x: 880, lane: mLane(3, mir) },
        { type: "SmallBoulder", x: 620, lane: mLane(0, mir) },
        { type: "Energizer", x: 1320, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "double_double_rhythm",
    name: "Trials Rhythm Doubles",
    tier: 2,
    tags: ["rhythm", "air"],
    heatDelta: -8,
    exitSpeed: "fast",
    needsEntrySpeed: true,
    build: (_rng, amp, mir) => ({
      width: 2800,
      points: [
        { x: 250, y: 500 },
        { x: 580, y: yAmp(290, amp) },
        { x: 1020, y: 500 },
        { x: 1420, y: 500 },
        { x: 1760, y: yAmp(260, amp) },
        { x: 2320, y: 500 },
        { x: 2800, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 140, lane: mLane(1, mir) },
        { type: "BoostPad", x: 140, lane: mLane(3, mir) },
        { type: "Energizer", x: 1220, lane: mLane(2, mir) },
        { type: "Energizer", x: 2520, lane: mLane(1, mir) },
        { type: "Energizer", x: 2520, lane: mLane(3, mir) },
      ],
    }),
  },
  {
    id: "boulder_split_fork",
    name: "Boulder Split Chicane",
    tier: 2,
    tags: ["slalom", "boost"],
    heatDelta: 6,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2500,
      points: [
        { x: 800, y: 500 },
        { x: 1350, y: yAmp(330, amp) },
        { x: 1950, y: 500 },
        { x: 2500, y: 500 },
      ],
      obstacles: [
        { type: "Boulder", x: 520, lane: mLane(0, mir) },
        { type: "Boulder", x: 520, lane: mLane(3, mir) },
        { type: "BoostPad", x: 520, lane: mLane(1, mir) },
        { type: "Boulder", x: 1550, lane: mLane(1, mir) },
        { type: "SmallBoulder", x: 1550, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1550, lane: mLane(2, mir) },
        { type: "Energizer", x: 2220, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "splash_and_dash",
    name: "Lagoon Vault",
    tier: 2,
    tags: ["air", "hazard"],
    heatDelta: -10,
    exitSpeed: "normal",
    needsEntrySpeed: true,
    build: (_rng, _amp, mir) => ({
      width: 2500,
      points: [{ x: 2500, y: 500 }],
      obstacles: [
        { type: "BoostPad", x: 260, lane: mLane(1, mir) },
        { type: "BoostPad", x: 260, lane: mLane(2, mir) },
        { type: "DoubleRamp", x: 580, lane: mLane(1, mir, 2) },
        { type: "Ramp", x: 580, lane: mLane(4, mir) },
        { type: "WaterHazard", x: 1120, lane: mLane(0, mir, 2) },
        { type: "WaterHazard", x: 1120, lane: mLane(3, mir, 2) },
        { type: "Energizer", x: 1850, lane: mLane(2, mir) },
        { type: "Energizer", x: 2000, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "oil_chicane_sprint",
    name: "Slick Switchback",
    tier: 2,
    tags: ["hazard", "slalom"],
    heatDelta: 4,
    exitSpeed: "normal",
    build: (_rng, amp, mir) => ({
      width: 2400,
      points: [
        { x: 1200, y: 500 },
        { x: 1680, y: yAmp(310, amp) },
        { x: 2160, y: 500 },
        { x: 2400, y: 500 },
      ],
      obstacles: [
        { type: "OilSlick", x: 460, lane: mLane(1, mir) },
        { type: "OilSlick", x: 460, lane: mLane(3, mir) },
        { type: "Energizer", x: 460, lane: mLane(2, mir) },
        { type: "OilSlick", x: 960, lane: mLane(0, mir) },
        { type: "OilSlick", x: 960, lane: mLane(2, mir) },
        { type: "OilSlick", x: 960, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1320, lane: mLane(1, mir) },
        { type: "BoostPad", x: 1320, lane: mLane(3, mir) },
      ],
    }),
  },
  {
    id: "turbo_climb_cryo",
    name: "Summit Overheat Loop",
    tier: 2,
    tags: ["cooling", "cliff", "boost"],
    heatDelta: -40,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 2900,
      points: [
        { x: 350, y: 500 },
        { x: 1250, y: yAmp(160, amp) },
        { x: 1750, y: yAmp(160, amp) },
        { x: 2520, y: 500 },
        { x: 2900, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 220, lane: mLane(1, mir) },
        { type: "BoostPad", x: 220, lane: mLane(2, mir) },
        { type: "BoostPad", x: 220, lane: mLane(3, mir) },
        { type: "CoolantGate", x: 1480, lane: mLane(1, mir, 2) },
        { type: "CoolantGate", x: 1480, lane: mLane(3, mir, 2) },
        { type: "Energizer", x: 2680, lane: mLane(2, mir) },
      ],
    }),
  },

  // --- TIER 3: TECHNICAL TRIALS JUMPS, KICKERS & SUPERCROSS ---
  {
    id: "supercross_triple",
    name: "Supercross Kicker Triple",
    tier: 3,
    tags: ["air", "rhythm"],
    heatDelta: -10,
    exitSpeed: "fast",
    needsEntrySpeed: true,
    build: (_rng, amp, mir) => ({
      width: 2900,
      points: [
        { x: 740, y: 500 },
        { x: 1020, y: yAmp(415, amp) },
        { x: 1280, y: 500 },
        { x: 1560, y: yAmp(410, amp) },
        { x: 1840, y: 500 },
        { x: 2140, y: yAmp(290, amp) },
        { x: 2680, y: 500 },
        { x: 2900, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 180, lane: mLane(1, mir) },
        { type: "BoostPad", x: 180, lane: mLane(3, mir) },
        { type: "SteepRamp", x: 420, lane: mLane(1, mir) },
        { type: "SteepRamp", x: 420, lane: mLane(3, mir) },
        { type: "DoubleRamp", x: 420, lane: mLane(2, mir, 2) },
        { type: "Energizer", x: 2740, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "canyon_cliff_drop",
    name: "Mesa Sky Drop",
    tier: 3,
    tags: ["cliff", "air", "cooling"],
    heatDelta: -35,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 3100,
      points: [
        { x: 320, y: 500 },
        { x: 980, y: yAmp(230, amp) },
        { x: 1550, y: yAmp(80, amp) },
        { x: 2050, y: yAmp(80, amp) },
        { x: 2720, y: 500 },
        { x: 3100, y: 500 },
      ],
      obstacles: [
        { type: "Boulder", x: 1220, lane: mLane(0, mir) },
        { type: "CoolantGate", x: 1860, lane: mLane(1, mir, 2) },
        { type: "BoostPad", x: 2850, lane: mLane(1, mir) },
        { type: "BoostPad", x: 2850, lane: mLane(3, mir) },
      ],
    }),
  },
  {
    id: "whoop_gauntlet_5lane",
    name: "5-Lane Washboard Wave",
    tier: 3,
    tags: ["whoops", "air"],
    heatDelta: 5,
    exitSpeed: "fast",
    build: (_rng, _amp, mir) => ({
      width: 2600,
      points: [{ x: 2600, y: 500 }],
      obstacles: [
        { type: "Whoops", x: 320, lane: 0 },
        { type: "Whoops", x: 320, lane: 1 },
        { type: "Whoops", x: 320, lane: 2 },
        { type: "Whoops", x: 320, lane: 3 },
        { type: "Whoops", x: 320, lane: 4 },
        { type: "Whoops", x: 760, lane: mLane(0, mir) },
        { type: "Whoops", x: 760, lane: mLane(2, mir) },
        { type: "Whoops", x: 760, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1220, lane: mLane(1, mir) },
        { type: "BoostPad", x: 1220, lane: mLane(3, mir) },
        { type: "LogRamp", x: 1580, lane: 0 },
        { type: "Energizer", x: 2320, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "needle_thread_boulders",
    name: "Needle Thread Gauntlet",
    tier: 3,
    tags: ["slalom", "hazard"],
    heatDelta: 10,
    exitSpeed: "normal",
    build: (_rng, amp, mir) => ({
      width: 2700,
      points: [
        { x: 900, y: 500 },
        { x: 1450, y: yAmp(320, amp) },
        { x: 2050, y: 500 },
        { x: 2700, y: 500 },
      ],
      obstacles: [
        { type: "Boulder", x: 480, lane: mLane(0, mir) },
        { type: "Boulder", x: 480, lane: mLane(2, mir) },
        { type: "SmallBoulder", x: 480, lane: mLane(4, mir) },
        { type: "Roadblock", x: 1180, lane: mLane(1, mir, 2) },
        { type: "BoostPad", x: 1180, lane: mLane(3, mir) },
        { type: "Boulder", x: 1880, lane: mLane(0, mir) },
        { type: "Boulder", x: 1880, lane: mLane(3, mir) },
        { type: "Energizer", x: 2360, lane: mLane(1, mir) },
        { type: "Energizer", x: 2360, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "step_up_plateau",
    name: "Trials Step-Up Plateau",
    tier: 3,
    tags: ["cliff", "boost", "air"],
    heatDelta: -6,
    exitSpeed: "fast",
    needsEntrySpeed: true,
    build: (_rng, amp, mir) => ({
      width: 2900,
      points: [
        { x: 900, y: 500 },
        { x: 1460, y: yAmp(240, amp) },
        { x: 1980, y: yAmp(240, amp) },
        { x: 2580, y: 500 },
        { x: 2900, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 200, lane: mLane(1, mir) },
        { type: "BoostPad", x: 200, lane: mLane(2, mir) },
        { type: "DoubleRamp", x: 450, lane: mLane(1, mir, 2) },
        { type: "SteepRamp", x: 480, lane: mLane(3, mir) },
        { type: "Energizer", x: 1500, lane: mLane(2, mir) },
        { type: "Energizer", x: 1650, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "mud_and_oil_crossfire",
    name: "Crossfire Air-Bridge",
    tier: 3,
    tags: ["hazard", "air"],
    heatDelta: 6,
    exitSpeed: "normal",
    build: (_rng, _amp, mir) => ({
      width: 2500,
      points: [{ x: 2500, y: 500 }],
      obstacles: [
        { type: "SteepRamp", x: 380, lane: mLane(2, mir) },
        { type: "Ramp", x: 380, lane: mLane(0, mir) },
        { type: "MudPit", x: 820, lane: mLane(1, mir) },
        { type: "OilSlick", x: 820, lane: mLane(3, mir) },
        { type: "MudPit", x: 1080, lane: mLane(2, mir) },
        { type: "OilSlick", x: 1080, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1650, lane: mLane(2, mir) },
        { type: "CoolantGate", x: 2050, lane: mLane(1, mir, 2) },
      ],
    }),
  },
  {
    id: "camelback_ridge",
    name: "Camelback Twin Summit",
    tier: 3,
    tags: ["rhythm", "cliff", "air"],
    heatDelta: -10,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 3000,
      points: [
        { x: 300, y: 500 },
        { x: 820, y: yAmp(210, amp) },
        { x: 1260, y: yAmp(370, amp) },
        { x: 1780, y: yAmp(120, amp) },
        { x: 2580, y: 500 },
        { x: 3000, y: 500 },
      ],
      obstacles: [
        { type: "Energizer", x: 820, lane: mLane(2, mir) },
        { type: "BoostPad", x: 1320, lane: mLane(1, mir) },
        { type: "BoostPad", x: 1320, lane: mLane(3, mir) },
        { type: "Energizer", x: 2740, lane: mLane(1, mir) },
        { type: "Energizer", x: 2740, lane: mLane(3, mir) },
      ],
    }),
  },
  {
    id: "skyline_big_air_park",
    name: "Skyline Stunt Park",
    tier: 3,
    tags: ["air", "boost"],
    heatDelta: -16,
    exitSpeed: "fast",
    needsEntrySpeed: true,
    build: (_rng, amp, mir) => ({
      width: 2800,
      points: [
        { x: 750, y: 500 },
        { x: 1350, y: yAmp(565, amp) },
        { x: 1950, y: yAmp(565, amp) },
        { x: 2450, y: 500 },
        { x: 2800, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 200, lane: mLane(1, mir) },
        { type: "BoostPad", x: 200, lane: mLane(2, mir) },
        { type: "BoostPad", x: 200, lane: mLane(3, mir) },
        { type: "LogRamp", x: 460, lane: 0 },
        { type: "Energizer", x: 2560, lane: mLane(0, mir) },
        { type: "Energizer", x: 2560, lane: mLane(2, mir) },
        { type: "Energizer", x: 2560, lane: mLane(4, mir) },
      ],
    }),
  },

  // --- TIER 4: EXTREME CHAMPIONSHIP GAUNTLETS ---
  {
    id: "dragon_spine_whoops",
    name: "Dragon Spine Whoops",
    tier: 4,
    tags: ["whoops", "cliff", "air"],
    heatDelta: 8,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 3000,
      points: [
        { x: 300, y: 500 },
        { x: 850, y: yAmp(230, amp) },
        { x: 1850, y: yAmp(230, amp) },
        { x: 2550, y: 500 },
        { x: 3000, y: 500 },
      ],
      obstacles: [
        { type: "Whoops", x: 960, lane: mLane(1, mir) },
        { type: "Whoops", x: 960, lane: mLane(2, mir) },
        { type: "Whoops", x: 960, lane: mLane(3, mir) },
        { type: "SmallBoulder", x: 1050, lane: mLane(0, mir) },
        { type: "SmallBoulder", x: 1350, lane: mLane(4, mir) },
        { type: "SteepRamp", x: 1580, lane: mLane(2, mir) },
        { type: "BoostPad", x: 2720, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "hellfire_overdrive",
    name: "Hellfire Overdrive Peak",
    tier: 4,
    tags: ["boost", "cooling", "cliff", "slalom"],
    heatDelta: -30,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 3200,
      points: [
        { x: 400, y: 500 },
        { x: 1450, y: yAmp(40, amp) },
        { x: 1950, y: yAmp(40, amp) },
        { x: 2800, y: 500 },
        { x: 3200, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 220, lane: mLane(1, mir) },
        { type: "BoostPad", x: 220, lane: mLane(3, mir) },
        { type: "Boulder", x: 680, lane: mLane(2, mir) },
        { type: "Boulder", x: 1120, lane: mLane(0, mir) },
        { type: "Boulder", x: 1120, lane: mLane(4, mir) },
        { type: "BoostPad", x: 1120, lane: mLane(2, mir) },
        { type: "CoolantGate", x: 1720, lane: mLane(1, mir, 2) },
        { type: "Energizer", x: 2960, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "abyss_leap",
    name: "Abyss Lagoon Leap",
    tier: 4,
    tags: ["air", "hazard", "rhythm"],
    heatDelta: -12,
    exitSpeed: "fast",
    needsEntrySpeed: true,
    build: (_rng, amp, mir) => ({
      width: 3000,
      points: [
        { x: 820, y: 500 },
        { x: 1180, y: yAmp(545, amp) },
        { x: 1580, y: yAmp(545, amp) },
        { x: 2120, y: yAmp(350, amp) },
        { x: 2680, y: 500 },
        { x: 3000, y: 500 },
      ],
      obstacles: [
        { type: "BoostPad", x: 180, lane: mLane(1, mir) },
        { type: "BoostPad", x: 180, lane: mLane(2, mir) },
        { type: "BoostPad", x: 180, lane: mLane(3, mir) },
        { type: "SteepRamp", x: 480, lane: mLane(1, mir) },
        { type: "SteepRamp", x: 480, lane: mLane(2, mir) },
        { type: "SteepRamp", x: 480, lane: mLane(3, mir) },
        { type: "DoubleRamp", x: 460, lane: mLane(0, mir, 2) },
        { type: "WideWaterHazard", x: 1220, lane: 0 },
        { type: "WideWaterHazard", x: 1420, lane: 0 },
        { type: "OilSlick", x: 1560, lane: mLane(0, mir) },
        { type: "OilSlick", x: 1560, lane: mLane(4, mir) },
        { type: "Energizer", x: 2680, lane: mLane(2, mir) },
      ],
    }),
  },
  {
    id: "grand_finale_gauntlet",
    name: "Championship Climax",
    tier: 4,
    tags: ["slalom", "whoops", "cooling", "air"],
    heatDelta: -25,
    exitSpeed: "fast",
    build: (_rng, amp, mir) => ({
      width: 3100,
      points: [
        { x: 1400, y: 500 },
        { x: 1950, y: yAmp(220, amp) },
        { x: 2680, y: 500 },
        { x: 3100, y: 500 },
      ],
      obstacles: [
        { type: "Boulder", x: 360, lane: mLane(1, mir) },
        { type: "Boulder", x: 360, lane: mLane(3, mir) },
        { type: "Whoops", x: 740, lane: mLane(0, mir) },
        { type: "Whoops", x: 740, lane: mLane(2, mir) },
        { type: "Whoops", x: 740, lane: mLane(4, mir) },
        { type: "CoolantGate", x: 1180, lane: mLane(1, mir, 2) },
        { type: "BoostPad", x: 1320, lane: mLane(2, mir) },
        { type: "LogRamp", x: 1720, lane: 0 },
        { type: "Energizer", x: 2860, lane: mLane(1, mir) },
        { type: "Energizer", x: 2860, lane: mLane(2, mir) },
        { type: "Energizer", x: 2860, lane: mLane(3, mir) },
      ],
    }),
  },
];

// Exact 9-sample cubic Bezier track compiler + 512px spatial obstacle buckets (identical to assets.ts::loadTrack!)
export function compileRawTrackToData(
  index: number,
  id: string,
  name: string,
  difficulty: DifficultyTier,
  laps: number,
  rawPoints: Vec2[],
  rawObstacles: Array<{ type: string; x: number; lane: number }>
): TrackData {
  const obstacles: TrackObstacle[] = rawObstacles
    .map((o) => ({
      type: o.type,
      x: Math.round(o.x),
      lane: Math.max(0, Math.min(4, Math.round(o.lane))),
      hit: false,
    }))
    .sort((a, b) => a.x - b.x);

  const bezierPoints: Vec2[] = [];
  for (let i = 0; i < rawPoints.length; i++) {
    const loc = rawPoints[i];
    if (i > 0 && i < rawPoints.length - 1 && loc.y !== bezierPoints[bezierPoints.length - 1].y) {
      const a = bezierPoints[bezierPoints.length - 1];
      const handle = Math.min((loc.x - a.x) / 4.0, 100.0);
      const bx = a.x + handle;
      const by = a.y;
      const cx = loc.x - handle;
      const cy = loc.y;
      for (let sample = 1; sample <= 9; sample++) {
        const t = sample / 9.0;
        const q = 1.0 - t;
        const vx = q * q * q * a.x + 3 * q * q * t * bx + 3 * q * t * t * cx + t * t * t * loc.x;
        const vy = q * q * q * a.y + 3 * q * q * t * by + 3 * q * t * t * cy + t * t * t * loc.y;
        bezierPoints.push({ x: Math.trunc(vx), y: Math.trunc(vy) });
      }
    } else {
      bezierPoints.push({ x: Math.round(loc.x), y: Math.round(loc.y) });
    }
  }

  const length = bezierPoints[bezierPoints.length - 1].x;
  const obstacleBuckets = new Map<number, TrackObstacle[]>();
  for (const obs of obstacles) {
    const b0 = Math.floor((obs.x - 450) / 512);
    const b1 = Math.floor((obs.x + 450) / 512);
    for (let b = b0; b <= b1; b++) {
      let list = obstacleBuckets.get(b);
      if (!list) {
        list = [];
        obstacleBuckets.set(b, list);
      }
      list.push(obs);
    }
  }

  return {
    index,
    id,
    name,
    difficulty,
    laps,
    points: bezierPoints,
    obstacles,
    obstacleBuckets,
    length,
  };
}

export function serializeTrackToTrk(
  rawPoints: Vec2[],
  rawObstacles: Array<{ type: string; x: number; lane: number }>
): string {
  const lines: string[] = [];
  lines.push(String(rawObstacles.length));
  for (const o of rawObstacles) {
    lines.push(`${o.type} ${Math.round(o.x)} ${Math.max(0, Math.min(4, Math.round(o.lane)))}`);
  }
  lines.push(String(rawPoints.length));
  for (const p of rawPoints) {
    lines.push(`${Math.round(p.x)} ${Math.round(p.y)}`);
  }
  return lines.join("\n") + "\n";
}

export interface TrackGenome {
  seed: number;
  difficulty: DifficultyTier;
  sectionIndices: number[];
  mirrors: boolean[];
  amps: number[];
}

const TIER_WEIGHTS: Record<DifficultyTier, [number, number, number, number]> = {
  EASY: [0.62, 0.34, 0.04, 0.0],
  MEDIUM: [0.22, 0.48, 0.26, 0.04],
  HARD: [0.06, 0.26, 0.48, 0.20],
  EXTREME: [0.02, 0.12, 0.40, 0.46],
};

// Target section counts calibrated so 1 solo lap lands squarely inside [52s, 88s] (well inside [45s, 120s]!)
const TARGET_SECTIONS: Record<DifficultyTier, [number, number]> = {
  EASY: [18, 22],
  MEDIUM: [18, 22],
  HARD: [17, 21],
  EXTREME: [17, 21],
};

const AMP_RANGE: Record<DifficultyTier, [number, number]> = {
  EASY: [0.72, 0.92],
  MEDIUM: [0.85, 1.04],
  HARD: [0.95, 1.12],
  EXTREME: [1.02, 1.18],
};

export function pickWeightedPrefabIndex(
  rng: () => number,
  difficulty: DifficultyTier,
  prevDef: PrefabDef | null,
  accumulatedHeat: number
): number {
  const tw = TIER_WEIGHTS[difficulty];
  const weights: number[] = [];
  let sum = 0;

  for (let i = 0; i < PREFAB_LIBRARY.length; i++) {
    const def = PREFAB_LIBRARY[i];
    let w = tw[def.tier - 1];
    if (w <= 0) {
      weights.push(0);
      continue;
    }
    // Excitebike / Trials Flow Grammar Rules:
    // 1. Never repeat the exact same prefab back-to-back
    if (prevDef && def.id === prevDef.id) w = 0;
    // 2. Never place a high-speed-requiring jump directly after a slow hazard section
    if (prevDef && prevDef.exitSpeed === "slow" && def.needsEntrySpeed) w *= 0.1;
    // 3. Encourage tag variety (alternate vertical air/cliff with ground slalom/whoops/boost)
    if (prevDef && prevDef.tags[0] === def.tags[0]) w *= 0.45;
    // 4. Heat loop: when accumulated heat is high, strongly favor cooling/air recovery sections!
    if (accumulatedHeat > 18 && def.tags.includes("cooling")) w *= 2.8;

    weights.push(w);
    sum += w;
  }

  if (sum <= 0) return Math.floor(rng() * PREFAB_LIBRARY.length);
  let pick = rng() * sum;
  for (let i = 0; i < weights.length; i++) {
    pick -= weights[i];
    if (pick <= 0) return i;
  }
  return weights.length - 1;
}

export function createInitialGenome(seed: number, difficulty: DifficultyTier): TrackGenome {
  const rng = createRng(seed);
  const [minSec, maxSec] = TARGET_SECTIONS[difficulty];
  const count = minSec + Math.floor(rng() * (maxSec - minSec + 1));
  const [minAmp, maxAmp] = AMP_RANGE[difficulty];

  const sectionIndices: number[] = [];
  const mirrors: boolean[] = [];
  const amps: number[] = [];

  let prev: PrefabDef | null = null;
  let heat = 0;
  for (let i = 0; i < count; i++) {
    // First section should always be a smooth flow/boost opener for 100-rider grid launch!
    let idx: number;
    if (i === 0) {
      const openers = [0, 2, 1]; // rolling_warmup, chevron_express, tabletop_cruiser
      idx = openers[Math.floor(rng() * openers.length)];
    } else {
      idx = pickWeightedPrefabIndex(rng, difficulty, prev, heat);
    }
    const def = PREFAB_LIBRARY[idx];
    sectionIndices.push(idx);
    mirrors.push(rng() < 0.5);
    amps.push(+(minAmp + rng() * (maxAmp - minAmp)).toFixed(3));
    heat = Math.max(0, heat + def.heatDelta);
    prev = def;
  }

  return { seed, difficulty, sectionIndices, mirrors, amps };
}

export function buildTrackFromGenome(
  genome: TrackGenome,
  index = 0,
  id = `Gen_${genome.difficulty}_${genome.seed}`,
  name = `Circuit #${genome.seed % 1000}`,
  laps = 5
): {
  track: TrackData;
  rawPoints: Vec2[];
  rawObstacles: Array<{ type: string; x: number; lane: number }>;
} {
  const rng = createRng(genome.seed ^ 0x9e3779b9);
  // Flat 100-rider starting grid (-3800 .. +2200) so all 20 spaced-out columns launch smoothly on flat ground!
  const rawPoints: Vec2[] = [
    { x: -3800, y: 500 },
    { x: 2200, y: 500 },
  ];
  const rawObstacles: Array<{ type: string; x: number; lane: number }> = [];
  let cursorX = 2200;

  for (let i = 0; i < genome.sectionIndices.length; i++) {
    const def = PREFAB_LIBRARY[genome.sectionIndices[i] % PREFAB_LIBRARY.length];
    const built = def.build(rng, genome.amps[i], genome.mirrors[i]);
    for (const pt of built.points) {
      const wx = Math.round(cursorX + pt.x);
      const wy = Math.max(-350, Math.min(580, Math.round(pt.y)));
      if (wx > rawPoints[rawPoints.length - 1].x + 20) {
        rawPoints.push({ x: wx, y: wy });
      }
    }
    for (const obs of built.obstacles) {
      // Apply deterministic per-section cyclic lane shift on single-lane items when safe so rewards span all 5 lanes!
      let lane = obs.lane;
      const isMultiLane = obs.type === "DoubleRamp" || obs.type === "Roadblock" || obs.type === "WaterHazard" || obs.type === "CoolantGate";
      const isFullWidth = obs.type === "LogRamp" || obs.type === "WideWaterHazard" || obs.type === "Trunks2";
      if (!isMultiLane && !isFullWidth && (obs.type === "Energizer" || obs.type === "BoostPad")) {
        lane = (lane + (i * 2 + (genome.mirrors[i] ? 1 : 0))) % 5;
      }
      rawObstacles.push({
        type: obs.type,
        x: Math.round(cursorX + obs.x),
        lane,
      });
    }
    cursorX += built.width;
  }

  // Ensure smooth flat finish & lap-wrap straight (+1800px buffer so x >= length - 800 crosses on flat y=500!)
  if (rawPoints[rawPoints.length - 1].y !== 500) {
    cursorX += 500;
    rawPoints.push({ x: cursorX, y: 500 });
  }
  rawPoints.push({ x: cursorX + 1000, y: 500 });
  rawPoints.push({ x: cursorX + 2000, y: 500 });

  const track = compileRawTrackToData(index, id, name, genome.difficulty, laps, rawPoints, rawObstacles);
  return { track, rawPoints, rawObstacles };
}

const dummyWidthRng = createRng(1);
export function getPrefabWidth(def: PrefabDef): number {
  return def.build(dummyWidthRng, 1.0, false).width;
}

// Fast sub-millisecond browser stochastic search over candidate genomes for live ?gen=... URLs
function scoreGenomeHeuristic(g: TrackGenome): number {
  let score = 0;
  let totalWidth = 4200;
  const unique = new Set<number>();
  const tagCounts: Record<string, number> = {};
  let heat = 0;
  for (let i = 0; i < g.sectionIndices.length; i++) {
    const idx = g.sectionIndices[i];
    const def = PREFAB_LIBRARY[idx];
    totalWidth += getPrefabWidth(def);
    unique.add(idx);
    for (const t of def.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
    if (i > 0) {
      const prev = PREFAB_LIBRARY[g.sectionIndices[i - 1]];
      if (prev.id === def.id) score -= 20;
      if (prev.tags[0] !== def.tags[0]) score += 2.2;
      if (prev.exitSpeed === "fast" && def.needsEntrySpeed) score += 2.5;
      if (prev.exitSpeed === "slow" && def.needsEntrySpeed) score -= 12;
      if (g.mirrors[i] !== g.mirrors[i - 1]) score += 1.2;
    }
    heat = Math.max(0, heat + def.heatDelta);
    if (heat > 30) score -= 4;
  }
  // Estimated solo lap time at ~1020 px/s -> target sweet spot [50s..68s] (well inside [45s..120s])
  const estLapSec = totalWidth / 1020;
  if (estLapSec < 48 || estLapSec > 95) score -= 40;
  else score += 18 - Math.abs(estLapSec - 56) * 0.4;
  score += unique.size * 1.8;
  score += Math.min(5, Object.keys(tagCounts).length) * 2.5;
  return score;
}

export function generateProceduralTrack(seed: number, difficulty: DifficultyTier, index = 0): TrackData {
  let best = createInitialGenome(seed, difficulty);
  let bestScore = scoreGenomeHeuristic(best);
  for (let k = 1; k <= 7; k++) {
    const cand = createInitialGenome(seed + k * 7919, difficulty);
    cand.seed = seed;
    const s = scoreGenomeHeuristic(cand);
    if (s > bestScore) {
      best = cand;
      bestScore = s;
    }
  }
  return buildTrackFromGenome(best, index).track;
}
