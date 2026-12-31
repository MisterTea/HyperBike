import * as fs from "node:fs";
import * as path from "node:path";
import { consumeRideBoost, updateRideBoostJump, wrapAngle } from "../src/mechanics";
import {
  applySurfaceHazardsAndTriggers,
  createRiders,
  recoverRider,
  resolveRiderCollisions,
  stepArticulatedBike,
  trackAngle,
  UNITS_PER_METER,
  updateAIControls,
} from "../src/physics";
import {
  buildTrackFromGenome,
  createInitialGenome,
  createRng,
  DifficultyTier,
  getPrefabWidth,
  pickWeightedPrefabIndex,
  PREFAB_LIBRARY,
  serializeTrackToTrk,
  TrackGenome,
} from "../src/trackGen";
import { PoseMap, TrackData } from "../src/types";

const WEB_ROOT = process.cwd();

function loadBasePoseSync(): PoseMap {
  const txt = fs.readFileSync(path.join(WEB_ROOT, "public/assets/driver/base.posang"), "utf8");
  const map: PoseMap = {};
  for (const rawLine of txt.split(/\r?\n/)) {
    const fields = rawLine.trim().split(/\s+/);
    if (fields.length >= 4 && fields[0] !== "FRAME") {
      map[fields[0]] = {
        x: parseFloat(fields[1]) || 0,
        y: parseFloat(fields[2]) || 0,
        angle: parseFloat(fields[3]) || 0,
      };
    }
  }
  return map;
}

function loadNamesSync(): string[] {
  const txt = fs.readFileSync(path.join(WEB_ROOT, "public/assets/data/RandomNames.dat"), "utf8");
  return txt
    .split(/\r?\n/)
    .map((s) => s.trim().split(/\s+/)[0] || "")
    .filter((s) => s.length > 0 && !s.startsWith("__"));
}

export interface SoloMetrics {
  completed: boolean;
  soloLapTimeSec: number;
  avgSpeed: number;
  speedStdDev: number;
  airtimeRatio: number;
  jumpCount: number;
  cleanLandingRate: number;
  downslopePumps: number;
  soloCrashes: number;
  soloStallSec: number;
  energizersHit: number;
  boostPadsHit: number;
  whoopSkims: number;
  coolantFlushes: number;
  laneChanges: number;
}

export interface Pack100Metrics {
  leaderLapSec: number;
  medianLapSec: number;
  iqrSpreadSec: number;
  completionRate100: number;
  totalPackCrashes: number;
  maxChokepointCrashes: number;
  chokepointX: number;
  laneEntropy: number; // 0..1 normalized Shannon entropy across 5 lanes
  overtakesPerRider: number;
}

export interface TrackEvaluation {
  valid: boolean;
  rejectReason: string;
  funScore: number;
  solo: SoloMetrics;
  pack: Pack100Metrics | null;
}

const MAX_SOLO_CRASHES: Record<DifficultyTier, number> = {
  EASY: 1,
  MEDIUM: 2,
  HARD: 3,
  EXTREME: 4,
};

const MAX_CHOKEPOINT_CRASHES: Record<DifficultyTier, number> = {
  EASY: 22,
  MEDIUM: 28,
  HARD: 36,
  EXTREME: 44,
};

export function evaluateSoloPlaythrough(track: TrackData, basePose: PoseMap, names: string[]): SoloMetrics {
  const riders = createRiders(1, 0, track, basePose, names, {});
  const r = riders[0];
  // Start at standard front-of-grid x=600
  r.x = 600;
  const finishX = track.length - 800;
  const dt = 1 / 60;
  const maxTicks = 125 * 60; // 125s cap (> 120s max allowed lap)

  let speedSum = 0;
  let speedSqSum = 0;
  let samples = 0;
  let airTicks = 0;
  let jumpCount = 0;
  let goodLandings = 0;
  let badLandings = 0;
  let downslopePumps = 0;
  let crashes = 0;
  let stallTicks = 0;
  let energizersHit = 0;
  let boostPadsHit = 0;
  let whoopSkims = 0;
  let coolantFlushes = 0;
  let laneChanges = 0;
  let lastLane = r.lane;
  let wasRagdoll = false;
  let curAirTicks = 0;

  let tick = 0;
  for (; tick < maxTicks; tick++) {
    const tickMs = tick % 3 === 0 ? 16 : 17;
    const oldX = r.x;
    const prevBoostTimer = r.boostPadTimer || 0;

    updateAIControls(r, riders, track, basePose, tick, dt);
    r.boosting = r.rideBoost.active;
    stepArticulatedBike(r, basePose, track, dt, tickMs, 3);

    if (prevBoostTimer <= 0 && (r.boostPadTimer || 0) >= 0.44 && (r.boostPadTimer || 0) < 0.5) {
      downslopePumps++;
    }

    if (r.ragdoll && !wasRagdoll) {
      crashes++;
    }
    wasRagdoll = r.ragdoll;

    if (r.ragdoll && r.ragdollElapsedMs >= r.recoveryDelayMs) {
      recoverRider(r, riders, track, basePose);
      wasRagdoll = false;
    }

    if (!r.grounded) {
      airTicks++;
      curAirTicks++;
    } else {
      if (curAirTicks >= 18) {
        jumpCount++;
      }
      curAirTicks = 0;
    }

    const slope = r.wheels[0].contact || r.wheels[1].contact ? trackAngle(track, r.x) : 0;
    const landing = updateRideBoostJump(
      r.rideBoost,
      tickMs,
      r.wheels[0].contact,
      r.wheels[1].contact,
      r.angle,
      slope
    );
    if (landing === "Awesome jump!" || landing === "Good jump!") goodLandings++;
    else if (landing === "Bad jump") badLandings++;

    consumeRideBoost(r.rideBoost, tickMs);
    r.boosting = r.rideBoost.active;

    applySurfaceHazardsAndTriggers(
      r,
      oldX,
      track,
      () => {
        coolantFlushes++;
      },
      () => {
        energizersHit++;
      },
      {
        onBoostPad: () => {
          boostPadsHit++;
        },
        onWhoopSkim: () => {
          whoopSkims++;
        },
      }
    );

    if (r.lane !== lastLane) {
      laneChanges++;
      lastLane = r.lane;
    }

    if (tick > 45 && !r.ragdoll && Math.hypot(r.vx, r.vy) < UNITS_PER_METER * 0.8) {
      stallTicks++;
    }

    if (tick % 4 === 0) {
      speedSum += r.vx;
      speedSqSum += r.vx * r.vx;
      samples++;
    }

    if (r.x >= finishX) {
      tick++;
      break;
    }
  }

  const completed = r.x >= finishX;
  const soloLapTimeSec = +(tick * dt).toFixed(2);
  const avgSpeed = samples > 0 ? speedSum / samples : 0;
  const variance = samples > 0 ? Math.max(0, speedSqSum / samples - avgSpeed * avgSpeed) : 0;
  const speedStdDev = Math.sqrt(variance);
  const airtimeRatio = tick > 0 ? airTicks / tick : 0;
  const totalJudged = goodLandings + downslopePumps + badLandings;
  const cleanLandingRate = totalJudged > 0 ? Math.min(1, (goodLandings + downslopePumps) / totalJudged) : 0.85;

  return {
    completed,
    soloLapTimeSec,
    avgSpeed: Math.round(avgSpeed),
    speedStdDev: Math.round(speedStdDev),
    airtimeRatio: +airtimeRatio.toFixed(3),
    jumpCount,
    cleanLandingRate: +cleanLandingRate.toFixed(3),
    downslopePumps,
    soloCrashes: crashes,
    soloStallSec: +(stallTicks * dt).toFixed(2),
    energizersHit,
    boostPadsHit,
    whoopSkims,
    coolantFlushes,
    laneChanges,
  };
}

export function evaluate100RacerPlaythrough(track: TrackData, basePose: PoseMap, names: string[]): Pack100Metrics {
  const N = 100;
  const riders = createRiders(N, 50, track, basePose, names, {});
  const finishX = track.length - 800;
  const dt = 1 / 60;
  const maxTicks = 135 * 60;

  const finishTimes: number[] = [];
  const finishedMask = new Uint8Array(N);
  const wasRagdoll = new Uint8Array(N);
  const crashBins = new Map<number, number>();
  const laneSamples = [0, 0, 0, 0, 0];

  const prevRanks = new Int16Array(N);
  const order = Array.from({ length: N }, (_, i) => i);
  for (let i = 0; i < N; i++) prevRanks[i] = i + 1;
  let totalOvertakes = 0;
  let totalPackCrashes = 0;
  let leaderTick = -1;

  for (let tick = 0; tick < maxTicks; tick++) {
    const tickMs = tick % 3 === 0 ? 16 : 17;

    for (let i = 0; i < N; i++) {
      if (finishedMask[i]) continue;
      const r = riders[i];
      const oldX = r.x;

      updateAIControls(r, riders, track, basePose, tick, dt);
      r.boosting = r.rideBoost.active;
      stepArticulatedBike(r, basePose, track, dt, tickMs, 2);

      if (r.ragdoll && !wasRagdoll[i]) {
        totalPackCrashes++;
        const bin = Math.floor(r.x / 800);
        crashBins.set(bin, (crashBins.get(bin) || 0) + 1);
      }
      wasRagdoll[i] = r.ragdoll ? 1 : 0;

      if (r.ragdoll && r.ragdollElapsedMs >= r.recoveryDelayMs) {
        recoverRider(r, riders, track, basePose);
        wasRagdoll[i] = 0;
      }

      const slope = r.wheels[0].contact || r.wheels[1].contact ? trackAngle(track, r.x) : 0;
      updateRideBoostJump(r.rideBoost, tickMs, r.wheels[0].contact, r.wheels[1].contact, r.angle, slope);
      consumeRideBoost(r.rideBoost, tickMs);
      r.boosting = r.rideBoost.active;
      applySurfaceHazardsAndTriggers(r, oldX, track);

      if (tick % 12 === 0) {
        laneSamples[Math.max(0, Math.min(4, r.lane))]++;
      }

      if (r.x >= finishX) {
        finishedMask[i] = 1;
        finishTimes.push(+(tick * dt).toFixed(2));
        if (leaderTick < 0) leaderTick = tick;
      }
    }

    resolveRiderCollisions(riders, 0);

    // Sample rank overtakes every 30 ticks (0.5s)
    if (tick % 30 === 0 && tick > 0) {
      order.sort((a, b) => riders[b].x - riders[a].x);
      for (let rankIdx = 0; rankIdx < N; rankIdx++) {
        const rid = order[rankIdx];
        const newRank = rankIdx + 1;
        if (newRank < prevRanks[rid]) {
          totalOvertakes += prevRanks[rid] - newRank;
        }
        prevRanks[rid] = newRank;
      }
    }

    if (finishTimes.length === N) break;
    if (leaderTick > 0 && tick > leaderTick * 1.48) break;
  }

  finishTimes.sort((a, b) => a - b);
  const leaderLapSec = finishTimes[0] ?? 135;
  const medianLapSec = finishTimes[Math.floor(finishTimes.length * 0.5)] ?? 135;
  const p25 = finishTimes[Math.floor(finishTimes.length * 0.25)] ?? leaderLapSec;
  const p75 = finishTimes[Math.floor(finishTimes.length * 0.75)] ?? medianLapSec;
  const iqrSpreadSec = +(p75 - p25).toFixed(2);
  const completionRate100 = +(finishTimes.length / N).toFixed(2);

  let maxChokepointCrashes = 0;
  let chokepointX = 0;
  for (const [bin, cnt] of crashBins.entries()) {
    if (cnt > maxChokepointCrashes) {
      maxChokepointCrashes = cnt;
      chokepointX = bin * 800 + 400;
    }
  }

  const totalLaneSamples = Math.max(1, laneSamples.reduce((a, b) => a + b, 0));
  let entropy = 0;
  for (let l = 0; l < 5; l++) {
    const p = laneSamples[l] / totalLaneSamples;
    if (p > 1e-6) entropy -= p * Math.log2(p);
  }
  const laneEntropy = +(entropy / Math.log2(5)).toFixed(3);
  const overtakesPerRider = +(totalOvertakes / N).toFixed(1);

  return {
    leaderLapSec,
    medianLapSec,
    iqrSpreadSec,
    completionRate100,
    totalPackCrashes,
    maxChokepointCrashes,
    chokepointX,
    laneEntropy,
    overtakesPerRider,
  };
}

export function evaluateTrack(
  track: TrackData,
  difficulty: DifficultyTier,
  basePose: PoseMap,
  names: string[],
  runFull100 = true
): TrackEvaluation {
  const solo = evaluateSoloPlaythrough(track, basePose, names);

  // HARD SOLO LAP CONSTRAINTS FROM USER SPEC:
  // "If a lap takes more than 2 minutes in the solo race, that track is rejected for being too long.
  //  If a solo lap takes less than 45 seconds, the track is rejected for being too short."
  if (!solo.completed || solo.soloLapTimeSec > 120.0) {
    return { valid: false, rejectReason: `TOO_LONG (${solo.soloLapTimeSec}s > 120s)`, funScore: 15, solo, pack: null };
  }
  if (solo.soloLapTimeSec < 45.0) {
    return { valid: false, rejectReason: `TOO_SHORT (${solo.soloLapTimeSec}s < 45s)`, funScore: 20, solo, pack: null };
  }
  if (solo.soloStallSec > 2.5) {
    return { valid: false, rejectReason: `SOLO_STALLED (${solo.soloStallSec}s)`, funScore: 25, solo, pack: null };
  }
  if (solo.soloCrashes > MAX_SOLO_CRASHES[difficulty]) {
    return {
      valid: false,
      rejectReason: `EXCESS_SOLO_CRASHES (${solo.soloCrashes} > ${MAX_SOLO_CRASHES[difficulty]})`,
      funScore: 30,
      solo,
      pack: null,
    };
  }

  // Solo Fun Subscore (0..60)
  // 1. Pacing & speed modulation (25 pts)
  const timeSweet = solo.soloLapTimeSec >= 50 && solo.soloLapTimeSec <= 96 ? 15 : 11;
  const modScore = Math.max(0, 10 - Math.abs(solo.speedStdDev - 220) / 28);
  // 2. Jump & landing flow (20 pts)
  const jumpCadence = Math.min(10, solo.jumpCount * 0.85);
  const landingFlow = solo.cleanLandingRate * 7 + Math.min(3, solo.downslopePumps * 0.75);
  // 3. Mechanic engagement (15 pts)
  const mechCount =
    solo.energizersHit +
    solo.boostPadsHit * 1.3 +
    solo.whoopSkims * 1.8 +
    solo.coolantFlushes * 1.5 +
    Math.min(8, solo.laneChanges * 0.4);
  const mechScore = Math.min(15, mechCount * 0.75);

  const soloFun = timeSweet + modScore + jumpCadence + landingFlow + mechScore;

  if (!runFull100) {
    return { valid: true, rejectReason: "", funScore: +(soloFun * (100 / 60)).toFixed(1), solo, pack: null };
  }

  const pack = evaluate100RacerPlaythrough(track, basePose, names);

  if (pack.completionRate100 < 0.88) {
    return {
      valid: false,
      rejectReason: `PACK_CHOKEPOINT_DNF (${Math.round(pack.completionRate100 * 100)}% < 88%)`,
      funScore: +(soloFun + 8).toFixed(1),
      solo,
      pack,
    };
  }
  if (pack.maxChokepointCrashes > MAX_CHOKEPOINT_CRASHES[difficulty]) {
    return {
      valid: false,
      rejectReason: `UNFAIR_CRASH_WALL (${pack.maxChokepointCrashes} crashes @ x=${pack.chokepointX})`,
      funScore: +(soloFun + 12).toFixed(1),
      solo,
      pack,
    };
  }
  if (pack.laneEntropy < 0.78) {
    return {
      valid: false,
      rejectReason: `LOW_LANE_DIVERSITY (entropy ${pack.laneEntropy} < 0.78)`,
      funScore: +(soloFun + 14).toFixed(1),
      solo,
      pack,
    };
  }

  // 100-Racer Pack Fun Subscore (0..40)
  const smoothScore =
    pack.completionRate100 * 12 +
    Math.max(0, 8 - (pack.maxChokepointCrashes / MAX_CHOKEPOINT_CRASHES[difficulty]) * 6);
  const entropyScore = Math.min(10, Math.max(0, (pack.laneEntropy - 0.7) / 0.28) * 10);
  const dramaScore = Math.min(10, pack.overtakesPerRider * 0.35);

  const funScore = +Math.min(100, soloFun + smoothScore + entropyScore + dramaScore).toFixed(1);
  return { valid: true, rejectReason: "", funScore, solo, pack };
}

function cloneGenome(g: TrackGenome): TrackGenome {
  return {
    seed: g.seed,
    difficulty: g.difficulty,
    sectionIndices: g.sectionIndices.slice(),
    mirrors: g.mirrors.slice(),
    amps: g.amps.slice(),
  };
}

// Mutates genome intelligently based on diagnostic feedback from previous evaluation!
function mutateGenome(
  g: TrackGenome,
  rng: () => number,
  lastEval: TrackEvaluation | null
): TrackGenome {
  const next = cloneGenome(g);
  const n = next.sectionIndices.length;

  // 1. Direct length correction if solo lap was too short (<47s) or too long (>108s)
  if (lastEval && lastEval.solo.soloLapTimeSec < 47.0 && n < 28) {
    const prevDef = PREFAB_LIBRARY[next.sectionIndices[n - 1]];
    next.sectionIndices.push(pickWeightedPrefabIndex(rng, g.difficulty, prevDef, 10));
    next.mirrors.push(rng() < 0.5);
    next.amps.push(0.9 + rng() * 0.2);
    return next;
  }
  if (lastEval && (!lastEval.solo.completed || lastEval.solo.soloLapTimeSec > 108.0) && n > 14) {
    const dropIdx = 1 + Math.floor(rng() * (n - 1));
    next.sectionIndices.splice(dropIdx, 1);
    next.mirrors.splice(dropIdx, 1);
    next.amps.splice(dropIdx, 1);
    return next;
  }

  // 2. Targeted chokepoint mutation if 100-racer simulation found a high-crash slice (repairs both target section and lead-in with smooth flow-friendly sections)!
  if (lastEval?.pack && lastEval.pack.maxChokepointCrashes > MAX_CHOKEPOINT_CRASHES[g.difficulty] * 0.72) {
    const pickSmoothSection = (prevDef: (typeof PREFAB_LIBRARY)[number] | null) => {
      for (let tries = 0; tries < 8; tries++) {
        const cand = pickWeightedPrefabIndex(rng, g.difficulty, prevDef, 28);
        const cDef = PREFAB_LIBRARY[cand];
        if (!cDef.needsEntrySpeed && !cDef.tags.includes("cliff")) return cand;
      }
      return pickWeightedPrefabIndex(rng, g.difficulty, prevDef, 28);
    };
    let cursorX = 2200;
    for (let i = 0; i < n; i++) {
      const w = getPrefabWidth(PREFAB_LIBRARY[next.sectionIndices[i]]);
      if (lastEval.pack.chokepointX >= cursorX - 250 && lastEval.pack.chokepointX <= cursorX + w + 250) {
        const prevDef = i > 0 ? PREFAB_LIBRARY[next.sectionIndices[i - 1]] : null;
        next.sectionIndices[i] = pickSmoothSection(prevDef);
        next.mirrors[i] = !next.mirrors[i];
        next.amps[i] = +Math.max(0.68, Math.min(0.92, next.amps[i] * 0.84)).toFixed(3);
        if (i > 1) {
          const prevPrev = PREFAB_LIBRARY[next.sectionIndices[i - 2]];
          next.sectionIndices[i - 1] = pickSmoothSection(prevPrev);
          next.amps[i - 1] = +Math.max(0.68, Math.min(0.94, next.amps[i - 1] * 0.86)).toFixed(3);
        }
        return next;
      }
      cursorX += w;
    }
  }

  // 3. General stochastic MCMC mutation operators
  const op = rng();
  const idx = 1 + Math.floor(rng() * Math.max(1, n - 1));
  if (op < 0.45) {
    // Replace a section respecting Flow Grammar
    const prevDef = PREFAB_LIBRARY[next.sectionIndices[idx - 1]];
    next.sectionIndices[idx] = pickWeightedPrefabIndex(rng, g.difficulty, prevDef, 10);
    next.mirrors[idx] = rng() < 0.5;
  } else if (op < 0.7) {
    // Flip lane mirroring across 2 sections to boost 5-lane Shannon entropy
    next.mirrors[idx] = !next.mirrors[idx];
    const idx2 = 1 + Math.floor(rng() * Math.max(1, n - 1));
    next.mirrors[idx2] = !next.mirrors[idx2];
  } else if (op < 0.88 && n >= 3 && idx < n - 1) {
    // Swap two adjacent interior sections
    const tmpS = next.sectionIndices[idx];
    next.sectionIndices[idx] = next.sectionIndices[idx + 1];
    next.sectionIndices[idx + 1] = tmpS;
  } else {
    // Perturb hill amplitude to tune jump-to-downslope landing harmony
    next.amps[idx] = +Math.max(0.68, Math.min(1.2, next.amps[idx] * (0.9 + rng() * 0.2))).toFixed(3);
  }
  return next;
}

// Two-Stage Stochastic Simulated Annealing Track Solver
export function solveTrack(
  seed: number,
  difficulty: DifficultyTier,
  basePose: PoseMap,
  names: string[],
  soloIterations = 12,
  full100Candidates = 3
): { genome: TrackGenome; evaluation: TrackEvaluation; attempts: number } {
  const rng = createRng(seed ^ 0xa5a55a5a);
  let current = createInitialGenome(seed, difficulty);
  let curSoloEval = evaluateTrack(buildTrackFromGenome(current).track, difficulty, basePose, names, false);

  const rankedCandidates: Array<{ genome: TrackGenome; soloScore: number }> = [];
  if (curSoloEval.valid) {
    rankedCandidates.push({ genome: cloneGenome(current), soloScore: curSoloEval.funScore });
  }

  let temp = 6.0;
  for (let step = 0; step < soloIterations; step++) {
    const proposal = mutateGenome(current, rng, curSoloEval);
    const propTrack = buildTrackFromGenome(proposal).track;
    const propSolo = evaluateTrack(propTrack, difficulty, basePose, names, false);

    const curFitness = (curSoloEval.valid ? 100 : 0) + curSoloEval.funScore;
    const propFitness = (propSolo.valid ? 100 : 0) + propSolo.funScore;

    if (propFitness >= curFitness || rng() < Math.exp((propFitness - curFitness) / temp)) {
      current = proposal;
      curSoloEval = propSolo;
    }
    if (propSolo.valid) {
      rankedCandidates.push({ genome: cloneGenome(proposal), soloScore: propSolo.funScore });
    }
    temp *= 0.86;
  }

  // Sort valid solo candidates by solo fun score (deduplicating identical section signatures)
  rankedCandidates.sort((a, b) => b.soloScore - a.soloScore);
  const seen = new Set<string>();
  const finalists: TrackGenome[] = [];
  for (const c of rankedCandidates) {
    const sig = c.genome.sectionIndices.join(",") + "|" + c.genome.mirrors.map(Number).join("");
    if (!seen.has(sig)) {
      seen.add(sig);
      finalists.push(c.genome);
      if (finalists.length >= full100Candidates) break;
    }
  }
  if (finalists.length === 0) finalists.push(current);

  // Stage 2: Full 100-AI-Racer Playthrough Evaluation + Chokepoint Repair if needed!
  let bestGenome = finalists[0];
  let bestEval = evaluateTrack(buildTrackFromGenome(bestGenome).track, difficulty, basePose, names, true);
  let attempts = 1;

  for (let i = 1; i < finalists.length; i++) {
    if (bestEval.valid && bestEval.funScore >= 86) break;
    const g = finalists[i];
    const ev = evaluateTrack(buildTrackFromGenome(g).track, difficulty, basePose, names, true);
    attempts++;
    if ((ev.valid && !bestEval.valid) || (ev.valid === bestEval.valid && ev.funScore > bestEval.funScore)) {
      bestGenome = g;
      bestEval = ev;
    }
  }

  // If 100-racer simulation rejected the top solo candidate (e.g. chokepoint crash wall), hill-climb down chokepoint crashes!
  let repairSteps = 0;
  while (!bestEval.valid && repairSteps < 6) {
    repairSteps++;
    attempts++;
    const repaired = mutateGenome(bestGenome, rng, bestEval);
    const ev = evaluateTrack(buildTrackFromGenome(repaired).track, difficulty, basePose, names, true);
    const fewerCrashes =
      !ev.valid &&
      !bestEval.valid &&
      ev.pack !== null &&
      bestEval.pack !== null &&
      ev.pack.completionRate100 >= 0.88 &&
      ev.pack.laneEntropy >= 0.78 &&
      ev.pack.maxChokepointCrashes < bestEval.pack.maxChokepointCrashes;
    if (
      (ev.valid && !bestEval.valid) ||
      fewerCrashes ||
      (ev.valid === bestEval.valid && !fewerCrashes && ev.funScore > bestEval.funScore &&
        (!ev.pack || !bestEval.pack || ev.pack.maxChokepointCrashes <= bestEval.pack.maxChokepointCrashes))
    ) {
      bestGenome = repaired;
      bestEval = ev;
    }
  }

  return { genome: bestGenome, evaluation: bestEval, attempts };
}

// CLI Benchmark & Curated Track Exporter
function main(): void {
  const mode = process.argv[2] || "benchmark";
  const basePose = loadBasePoseSync();
  const names = loadNamesSync();
  const tiers: DifficultyTier[] = ["EASY", "MEDIUM", "HARD", "EXTREME"];

  if (mode === "benchmark") {
    const seedsPerTier = Number(process.argv[3] || 8);
    console.log(`\n=== HYPERBIKE STOCHASTIC TRACK GENERATOR BENCHMARK (${seedsPerTier * 4} tracks across 4 tiers) ===`);
    let rawValid = 0;
    let solvedValid = 0;
    let highFunCount = 0;
    let totalTracks = 0;

    for (const tier of tiers) {
      let tierRawValid = 0;
      let tierSolvedValid = 0;
      let tierFunSum = 0;
      const rejectCounts: Record<string, number> = {};

      for (let s = 0; s < seedsPerTier; s++) {
        totalTracks++;
        const seed = 1000 + tiers.indexOf(tier) * 100 + s * 7;

        // 1. Measure raw single-shot generator (without stochastic solver) for comparison
        const rawGenome = createInitialGenome(seed, tier);
        const rawEval = evaluateTrack(buildTrackFromGenome(rawGenome).track, tier, basePose, names, true);
        if (rawEval.valid) {
          rawValid++;
          tierRawValid++;
        }

        // 2. Run Two-Stage Stochastic Solver
        const res = solveTrack(seed, tier, basePose, names, 12, 3);
        const ev = res.evaluation;
        if (ev.valid) {
          solvedValid++;
          tierSolvedValid++;
          tierFunSum += ev.funScore;
          if (ev.funScore >= 78) highFunCount++;
        } else {
          const code = ev.rejectReason.split(" ")[0];
          rejectCounts[code] = (rejectCounts[code] || 0) + 1;
        }
        console.log(
          `  [${tier.padEnd(7)}] seed=${seed} | valid=${String(ev.valid).padEnd(5)} | Fun=${ev.funScore
            .toFixed(1)
            .padStart(5)} | soloLap=${ev.solo.soloLapTimeSec.toFixed(1)}s (crashes=${ev.solo.soloCrashes}, jumps=${
            ev.solo.jumpCount
          }, cleanLand=${Math.round(ev.solo.cleanLandingRate * 100)}%, pumps=${ev.solo.downslopePumps}, skims=${
            ev.solo.whoopSkims
          }) | 100AI: fin=${ ev.pack ? Math.round(ev.pack.completionRate100 * 100) + "%" : "N/A" }, maxBinCrash=${
            ev.pack?.maxChokepointCrashes ?? "-"
          } @x=${ev.pack?.chokepointX ?? "-"}, entropy=${ev.pack?.laneEntropy ?? "-"}, overtakes=${
            ev.pack?.overtakesPerRider ?? "-"
          } ${ev.rejectReason ? "-> REJECT: " + ev.rejectReason : ""}`
        );
      }

      const avgFun = tierSolvedValid > 0 ? (tierFunSum / tierSolvedValid).toFixed(1) : "0.0";
      console.log(
        `>>> ${tier} SUMMARY: Raw Yield=${tierRawValid}/${seedsPerTier} (${Math.round(
          (tierRawValid / seedsPerTier) * 100
        )}%) -> Stochastic Solver Yield=${tierSolvedValid}/${seedsPerTier} (${Math.round(
          (tierSolvedValid / seedsPerTier) * 100
        )}%), Avg FunScore=${avgFun}, Rejects=${JSON.stringify(rejectCounts)}\n`
      );
    }

    console.log(
      `=== OVERALL YIELD: Raw=${rawValid}/${totalTracks} (${Math.round(
        (rawValid / totalTracks) * 100
      )}%) -> Stochastic Solver=${solvedValid}/${totalTracks} (${Math.round(
        (solvedValid / totalTracks) * 100
      )}%), High-Fun (>=78)=${highFunCount}/${totalTracks} (${Math.round((highFunCount / totalTracks) * 100)}%) ===\n`
    );
  } else if (mode === "export") {
    // Solve and export 4 flagship procedural tracks (1 per difficulty tier) into web/public/tracks/!
    const exports: Array<{ tier: DifficultyTier; id: string; name: string; seed: number }> = [
      { tier: "EASY", id: "BreezeCircuit", name: "Breeze Circuit", seed: 2026 },
      { tier: "MEDIUM", id: "RhythmDunes", name: "Rhythm Dunes", seed: 3042 },
      { tier: "HARD", id: "ApexSupercross", name: "Apex Supercross", seed: 4077 },
      { tier: "EXTREME", id: "InfernoGauntlet", name: "Inferno Gauntlet", seed: 5099 },
    ];
    const outDir = path.join(WEB_ROOT, "public/tracks");
    const summary: unknown[] = [];

    for (const item of exports) {
      let best = solveTrack(item.seed, item.tier, basePose, names, 18, 4);
      // Try up to 4 neighbor seeds to pick an absolute 90+ FunScore banger for each flagship slot!
      for (let extra = 1; extra <= 3; extra++) {
        const cand = solveTrack(item.seed + extra * 13, item.tier, basePose, names, 18, 4);
        if (cand.evaluation.valid && (!best.evaluation.valid || cand.evaluation.funScore > best.evaluation.funScore)) {
          best = cand;
        }
      }
      const built = buildTrackFromGenome(best.genome, 0, item.id, item.name, 2);
      const trkText = serializeTrackToTrk(built.rawPoints, built.rawObstacles);
      const outPath = path.join(outDir, `${item.id}.trk`);
      fs.writeFileSync(outPath, trkText, "utf8");
      console.log(
        `Exported ${item.id}.trk [${item.tier}]: length=${built.track.length}px, sections=${
          best.genome.sectionIndices.length
        }, FunScore=${best.evaluation.funScore}, soloLap=${best.evaluation.solo.soloLapTimeSec}s, 100AI completion=${Math.round(
          (best.evaluation.pack?.completionRate100 || 0) * 100
        )}%, laneEntropy=${best.evaluation.pack?.laneEntropy}, overtakes=${best.evaluation.pack?.overtakesPerRider}`
      );
      summary.push({
        ...item,
        length: built.track.length,
        sections: best.genome.sectionIndices.map((idx) => PREFAB_LIBRARY[idx].id),
        evaluation: best.evaluation,
      });
    }
    fs.writeFileSync(
      path.join(WEB_ROOT, "tools/exported_tracks_report.json"),
      JSON.stringify(summary, null, 2),
      "utf8"
    );
  }
}

main();
