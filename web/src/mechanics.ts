import { RideBoostState } from "./types";

export const FULL_METER = 10000;
export const MAX_METER = 25000;

export function wrapAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

export function createRideBoost(
  startFull = false,
  maxMeter = FULL_METER * 1.5,
  gainMult = 1.0,
  initialMeter?: number
): RideBoostState {
  const cap = Math.max(FULL_METER, Math.min(MAX_METER, Math.round(maxMeter)));
  const startVal =
    initialMeter !== undefined
      ? Math.max(0, Math.min(cap, Math.round(initialMeter)))
      : startFull
        ? FULL_METER
        : 0;
  return {
    meter: startVal,
    maxMeter: cap,
    gainMult: Math.max(0.5, gainMult),
    active: false,
    airMs: -1,
    rotationInAir: 0,
    previousAngle: 0,
    previousTickAirborne: false,
    landingOffset: 0,
  };
}

export function addRideBoost(rb: RideBoostState, amount: number): void {
  const cap = rb.maxMeter || MAX_METER;
  const scaled = amount > 0 ? amount * (rb.gainMult || 1.0) : amount;
  rb.meter = Math.max(0, Math.min(cap, Math.floor(rb.meter + scaled)));
}

export function activateRideBoost(rb: RideBoostState): boolean {
  if (rb.meter >= FULL_METER && !rb.active) {
    rb.active = true;
    return true;
  }
  return false;
}

export function resetRideBoostJump(rb: RideBoostState): void {
  rb.airMs = -1;
  rb.rotationInAir = 0;
  rb.previousTickAirborne = false;
  rb.landingOffset = 0;
}

export function updateRideBoostJump(
  rb: RideBoostState,
  tickMs: number,
  rearContact: boolean,
  frontContact: boolean,
  angle: number,
  slope: number
): "" | "Awesome jump!" | "Good jump!" | "Bad jump" {
  if (!rearContact && !frontContact) {
    addRideBoost(rb, Math.floor(tickMs / 4));
    if (rb.airMs >= 0) {
      if (rb.airMs > 0) {
        rb.rotationInAir += wrapAngle(angle - rb.previousAngle);
      }
      rb.airMs += tickMs;
      rb.previousTickAirborne = true;
    }
    rb.previousAngle = angle;
    return "";
  }

  if (rb.previousTickAirborne && rb.airMs >= 1000) {
    rb.landingOffset = Math.max(rb.landingOffset, Math.abs(wrapAngle(angle) - slope));
  }
  rb.previousTickAirborne = false;
  if (!rearContact || !frontContact) {
    rb.previousAngle = angle;
    return "";
  }

  let result: "" | "Awesome jump!" | "Good jump!" | "Bad jump" = "";
  if (rb.airMs >= 0) {
    rb.rotationInAir += wrapAngle(angle - rb.previousAngle);
    if (Math.abs(rb.rotationInAir) >= 1.5 * Math.PI) {
      addRideBoost(rb, 300);
    }
    if (rb.airMs >= 2500 && rb.landingOffset < Math.PI / 4) {
      addRideBoost(rb, 600);
      result = "Awesome jump!";
    } else if (rb.airMs >= 1500 && rb.landingOffset < Math.PI / 4) {
      addRideBoost(rb, 300);
      result = "Good jump!";
    } else if (rb.airMs >= 1000 && rb.landingOffset > Math.PI / 4) {
      result = "Bad jump";
    }
  }
  rb.airMs = 0;
  rb.rotationInAir = 0;
  rb.landingOffset = 0;
  rb.previousAngle = angle;
  return result;
}

export function consumeRideBoost(rb: RideBoostState, tickMs: number): void {
  if (rb.active) {
    rb.meter = Math.max(0, rb.meter - tickMs);
    rb.active = rb.meter > 0;
  }
}

// --- Exact port of SkillChain (skill_chain.gd) ---
export class SkillChain {
  public static readonly CHAIN_TIMEOUT = 3.5;
  public static readonly MAX_MULTIPLIER = 5.0;

  public pendingScore = 0;
  public multiplier = 1.0;
  public totalBanked = 0;
  public highestChain = 0;
  public timer = 0;
  public lastSkillLabel = "";
  public labelTimer = 0;
  public chainBrokenTimer = 0;
  public bonusMultiplier = 1.0;

  private wheelieTime = 0;
  private airSkillCooldown = 0;
  private nearMissCooldown = 0;
  private boostSkillCooldown = 0;

  public resetSession(): void {
    this.pendingScore = 0;
    this.multiplier = 1.0;
    this.totalBanked = 0;
    this.highestChain = 0;
    this.timer = 0;
    this.lastSkillLabel = "";
    this.labelTimer = 0;
    this.chainBrokenTimer = 0;
    this.wheelieTime = 0;
    this.airSkillCooldown = 0;
    this.nearMissCooldown = 0;
    this.boostSkillCooldown = 0;
  }

  public addSkill(label: string, points: number, multStep = 0.25): void {
    if (points <= 0) return;
    const pts = Math.round(points * this.bonusMultiplier);
    this.pendingScore += pts;
    this.multiplier = Math.min(SkillChain.MAX_MULTIPLIER, this.multiplier + multStep);
    this.timer = SkillChain.CHAIN_TIMEOUT;
    this.lastSkillLabel = `${label} +${pts}`;
    this.labelTimer = 1.6;
    this.chainBrokenTimer = 0;
  }

  public bank(): number {
    if (this.pendingScore <= 0) {
      this.multiplier = 1.0;
      this.timer = 0;
      return 0;
    }
    const awarded = Math.round(this.pendingScore * this.multiplier);
    this.totalBanked += awarded;
    this.highestChain = Math.max(this.highestChain, awarded);
    this.lastSkillLabel = `BANKED +${awarded}!`;
    this.labelTimer = 1.8;
    this.pendingScore = 0;
    this.multiplier = 1.0;
    this.timer = 0;
    return awarded;
  }

  public breakChain(): void {
    if (this.pendingScore > 0) {
      this.lastSkillLabel = "SKILL CHAIN LOST!";
      this.chainBrokenTimer = 1.8;
      this.labelTimer = 1.8;
    }
    this.pendingScore = 0;
    this.multiplier = 1.0;
    this.timer = 0;
    this.wheelieTime = 0;
  }

  public update(
    delta: number,
    rearContact: boolean,
    frontContact: boolean,
    bodyAngle: number,
    speed: number,
    boosting: boolean,
    ragdoll: boolean
  ): number {
    this.labelTimer = Math.max(0, this.labelTimer - delta);
    this.chainBrokenTimer = Math.max(0, this.chainBrokenTimer - delta);
    this.airSkillCooldown = Math.max(0, this.airSkillCooldown - delta);
    this.nearMissCooldown = Math.max(0, this.nearMissCooldown - delta);
    this.boostSkillCooldown = Math.max(0, this.boostSkillCooldown - delta);

    if (ragdoll) {
      this.breakChain();
      return 0;
    }

    if (rearContact && !frontContact && speed > 220 && wrapAngle(bodyAngle) < -0.22) {
      this.wheelieTime += delta;
      if (this.wheelieTime >= 0.65) {
        this.wheelieTime = 0;
        this.addSkill("WHEELIE", 250, 0.25);
      }
    } else {
      this.wheelieTime = Math.max(0, this.wheelieTime - delta * 2.0);
    }

    if (!rearContact && !frontContact && speed > 150 && this.airSkillCooldown <= 0) {
      this.airSkillCooldown = 0.75;
      this.addSkill("BIG AIR", 200, 0.2);
    }

    if (boosting && speed > 650 && this.boostSkillCooldown <= 0) {
      this.boostSkillCooldown = 1.1;
      this.addSkill("TURBO SURGE", 300, 0.25);
    }

    if (this.pendingScore > 0) {
      this.timer -= delta;
      if (this.timer <= 0) {
        return this.bank();
      }
    }
    return 0;
  }

  public triggerNearMiss(): boolean {
    if (this.nearMissCooldown > 0) return false;
    this.nearMissCooldown = 1.2;
    this.addSkill("NEAR MISS", 350, 0.35);
    return true;
  }
}

// --- Exact port of FlashbackBuffer (flashback.gd) ---
export interface FlashbackSnap {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  lanePos: number;
  lap: number;
  boost: number;
  heat: number;
}

export class FlashbackBuffer {
  private snapshots: FlashbackSnap[] = [];
  public remaining = 3;
  public usedCount = 0;
  private cooldownTicks = 0;

  public reset(maxFlashbacks = 3): void {
    this.snapshots = [];
    this.remaining = Math.max(0, maxFlashbacks);
    this.usedCount = 0;
    this.cooldownTicks = 0;
  }

  public record(tick: number, state: FlashbackSnap): void {
    if (this.cooldownTicks > 0) this.cooldownTicks -= 1;
    if (tick % 6 !== 0) return;
    // Only record safe upright frames so Flashback never respawns the player upside down mid-crash!
    if (Math.abs(wrapAngle(state.angle)) > 0.72) return;
    this.snapshots.push({ ...state });
    if (this.snapshots.length > 60) {
      this.snapshots.shift();
    }
  }

  public canRewind(): boolean {
    return this.remaining > 0 && this.cooldownTicks === 0 && this.snapshots.length >= 3;
  }

  public popRewind(stepsBack = 18): FlashbackSnap | null {
    if (!this.canRewind()) return null;
    this.remaining -= 1;
    this.usedCount += 1;
    this.cooldownTicks = 45;
    const idx = Math.max(0, this.snapshots.length - 1 - stepsBack);
    const chosen = { ...this.snapshots[idx] };
    this.snapshots.length = idx + 1;
    return chosen;
  }
}
