import { CoreSprites, getModulatedSprite } from "./assets";
import { FULL_METER } from "./mechanics";
import { UNITS_PER_METER } from "./physics";
import { RiderState } from "./types";

// 7-segment bitmasks: [top, topRight, botRight, bot, botLeft, topLeft, mid]
const SEGMENTS: Record<string, number[]> = {
  "0": [1, 1, 1, 1, 1, 1, 0],
  "1": [0, 1, 1, 0, 0, 0, 0],
  "2": [1, 1, 0, 1, 1, 0, 1],
  "3": [1, 1, 1, 1, 0, 0, 1],
  "4": [0, 1, 1, 0, 0, 1, 1],
  "5": [1, 0, 1, 1, 0, 1, 1],
  "6": [1, 0, 1, 1, 1, 1, 1],
  "7": [1, 1, 1, 0, 0, 0, 0],
  "8": [1, 1, 1, 1, 1, 1, 1],
  "9": [1, 1, 1, 1, 0, 1, 1],
  "-": [0, 0, 0, 0, 0, 0, 1],
  " ": [0, 0, 0, 0, 0, 0, 0],
};

function drawSevenSegChar(
  ctx: CanvasRenderingContext2D,
  ch: string,
  x: number,
  y: number,
  w: number,
  h: number,
  litColor: string,
  ghostAlpha = 0.14
): void {
  const t = Math.max(1.2, w * 0.22);
  const halfH = h * 0.5;

  // Draw faint ghost "8" segments first so the LCD window looks 100% native
  if (ghostAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = ghostAlpha;
    ctx.fillStyle = litColor;
    ctx.fillRect(x + t * 0.5, y, w - t, t);
    ctx.fillRect(x + w - t, y + t * 0.5, t, halfH - t * 0.7);
    ctx.fillRect(x + w - t, y + halfH + t * 0.2, t, halfH - t * 0.7);
    ctx.fillRect(x + t * 0.5, y + h - t, w - t, t);
    ctx.fillRect(x, y + halfH + t * 0.2, t, halfH - t * 0.7);
    ctx.fillRect(x, y + t * 0.5, t, halfH - t * 0.7);
    ctx.fillRect(x + t * 0.5, y + halfH - t * 0.5, w - t, t);
    ctx.restore();
  }

  if (ch === "/") {
    ctx.save();
    ctx.strokeStyle = litColor;
    ctx.lineWidth = Math.max(1.35, w * 0.23);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x + w * 0.85, y + 0.8);
    ctx.lineTo(x + w * 0.15, y + h - 0.8);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const mask = SEGMENTS[ch];
  if (!mask) return;
  ctx.fillStyle = litColor;
  if (mask[0]) ctx.fillRect(x + t * 0.5, y, w - t, t);
  if (mask[1]) ctx.fillRect(x + w - t, y + t * 0.5, t, halfH - t * 0.7);
  if (mask[2]) ctx.fillRect(x + w - t, y + halfH + t * 0.2, t, halfH - t * 0.7);
  if (mask[3]) ctx.fillRect(x + t * 0.5, y + h - t, w - t, t);
  if (mask[4]) ctx.fillRect(x, y + halfH + t * 0.2, t, halfH - t * 0.7);
  if (mask[5]) ctx.fillRect(x, y + t * 0.5, t, halfH - t * 0.7);
  if (mask[6]) ctx.fillRect(x + t * 0.5, y + halfH - t * 0.5, w - t, t);
}

function drawColon(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, color: string): void {
  ctx.fillStyle = color;
  const r = Math.max(1.3, h * 0.12);
  ctx.fillRect(x - r * 0.5, y + h * 0.26, r, r);
  ctx.fillRect(x - r * 0.5, y + h * 0.66, r, r);
}

function formatTimerDigits(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.min(99, Math.floor(s / 60));
  const secs = Math.floor(s % 60);
  const cs = Math.floor((s * 100) % 100);
  return (
    String(mins).padStart(2, "0") +
    String(secs).padStart(2, "0") +
    String(cs).padStart(2, "0")
  );
}

// Exact port of game.gd::_draw_gauge_level() using pie-clipped texture!
function drawGaugeLevel(
  ctx: CanvasRenderingContext2D,
  texture: HTMLImageElement,
  ox: number,
  oy: number,
  cx: number,
  cy: number,
  radius: number,
  fraction: number,
  brightness = 1.0
): void {
  const clamped = Math.max(0, Math.min(1, fraction));
  const sweepDeg = 240.0 * clamped;
  if (sweepDeg < 1.0) return;

  // In Godot: center - Vector2.from_angle(-30deg .. sweep-30deg) * radius
  // -Vector2.from_angle(theta) = Vector2.from_angle(theta + PI) -> starts at 150deg clockwise!
  const startRad = (150.0 * Math.PI) / 180.0;
  const endRad = ((150.0 + sweepDeg) * Math.PI) / 180.0;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ox + cx, oy + cy);
  ctx.arc(ox + cx, oy + cy, radius, startRad, endRad, false);
  ctx.closePath();
  ctx.clip();

  ctx.globalAlpha = Math.max(0.25, Math.min(1.0, brightness));
  ctx.drawImage(texture, ox, oy);
  ctx.restore();
}

export interface GaugeLayoutOptions {
  isPortrait?: boolean;
  topOffset?: number;
  wreckPulse?: number;
}

export function renderGaugeAndFlare(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  sprites: CoreSprites,
  rider: RiderState,
  totalLaps: number,
  totalRiders: number,
  raceTime: number,
  lapStartTime: number,
  comparisonTick: number,
  showTurboFlare: boolean,
  isTouch: boolean,
  layout?: GaugeLayoutOptions
): void {
  const isPortrait = Boolean(layout?.isPortrait);
  // Landscape: exact Godot gauge_origin := Vector2(size.x - 273, 50)
  // Portrait: brought down cleanly below #top-bar & minimap, aligned flush with the left Telemetry Card!
  const gx = isPortrait ? logicalW - 198 : logicalW - 273;
  const gy = isPortrait ? (layout?.topOffset ?? 64) + 15 : 50;

  ctx.save();
  ctx.translate(gx, gy);

  // Tight ambient drop shadow matching the visible 184x176 gauge bezel (manometer_1.png is 256x256 with transparent padding!)
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
  ctx.beginPath();
  ctx.roundRect(6, 7, 184, 174, 24);
  ctx.fill();
  ctx.restore();

  // Takedown 100% Turbo instant-refill overcharge halo around the gauge!
  const wreckPulse = Math.max(0, Math.min(1, layout?.wreckPulse ?? 0));
  if (wreckPulse > 0.02) {
    ctx.save();
    const expand = (1 - wreckPulse) * 14;
    ctx.strokeStyle = `rgba(255, 214, 76, ${(wreckPulse * 0.92).toFixed(3)})`;
    ctx.lineWidth = 3.5 + wreckPulse * 3.0;
    ctx.shadowColor = "#4cf2ff";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(6 - expand * 0.5, 7 - expand * 0.5, 184 + expand, 174 + expand, 26);
    ctx.stroke();
    ctx.restore();
  }

  // 1. Base manometer_1.png
  ctx.drawImage(sprites.gauge, 0, 0);

  // 2. Exact BoostLevel.png / BoostLevelWhite.png & SpeedLevel.png arcs!
  const boostActive = rider.rideBoost.active;
  const boostPct = (rider.rideBoost.meter / FULL_METER) * 100.0;
  let boostShade = boostActive ? 1.0 : 0.5;
  if (!boostActive && boostPct >= 100.0) {
    boostShade = 0.5 + 0.5 * Math.sin((comparisonTick * Math.PI * 2) / 30.0);
  }
  const boostTex = boostActive ? sprites.boostActiveLevel : sprites.boostLevel;
  drawGaugeLevel(ctx, boostTex, 44, 71, 52, 52, 52.0, Math.min(1.0, boostPct / 100.0), boostShade);

  // Rear-grid Overdrive Turbo Reserve arc + badge when rider has > 100% turbo capacity charged (up to 250%)!
  if (boostPct > 102.0) {
    const overFrac = Math.min(1.0, (boostPct - 100.0) / 150.0);
    const startRad = (150.0 * Math.PI) / 180.0;
    const endRad = ((150.0 + 240.0 * overFrac) * Math.PI) / 180.0;
    ctx.save();
    ctx.strokeStyle = boostActive ? "#ffffff" : "#4cf2ff";
    ctx.shadowColor = "#ffd24c";
    ctx.shadowBlur = 8;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(96, 123, 47.5, startRad, endRad, false);
    ctx.stroke();

    // Compact Overdrive percentage readout right above the LAP timer window
    ctx.shadowBlur = 0;
    ctx.font = `9px "HyperBike", sans-serif`;
    ctx.fillStyle = "#ffd24c";
    ctx.textAlign = "center";
    ctx.fillText(`⚡${Math.round(boostPct)}%`, 96, 98);
    ctx.restore();
  }

  drawGaugeLevel(
    ctx,
    sprites.speedLevel,
    27,
    57,
    69,
    67,
    68.0,
    Math.abs(rider.vx) / (20.0 * UNITS_PER_METER),
    1.0
  );

  // 3. Clean out the baked bright "88888" / "88:88:88" pixels on manometer_1.png with matched LCD glass tint
  //    so our live 7-segment LAP, POS, LAP TIME, and TOTAL TIME digits have zero ghost-8 overlap!
  ctx.fillStyle = "#87adb6";
  ctx.fillRect(51, 16, 44, 13);   // LAP: 88888 window
  ctx.fillRect(128, 16, 44, 13);  // POS: 88888 window

  ctx.fillStyle = "#62777d";
  ctx.fillRect(62, 121, 66, 13);  // LAP 88:88:88 window

  ctx.fillStyle = "#535f63";
  ctx.fillRect(62, 151, 66, 13);  // TOTAL 88:88:88 window

  const litTop = "#e4ffff";
  const litBot = "#e4ffff";

  // 4. Draw LAP on the 7-segment display (x=53..92, y=17..27)
  const displayLap = Math.min(totalLaps, rider.lap + 1);
  const lapSlots = [53, 61, 70, 78, 87];
  const lapStr = ` ${displayLap}/${totalLaps} `;
  for (let i = 0; i < 5; i++) {
    drawSevenSegChar(ctx, lapStr[i] || " ", lapSlots[i], 17, 5.8, 10.2, litTop, 0.08);
  }

  // 5. Draw POS on the 7-segment display (x=130..169, y=18..27): integer 1..100 (no fraction!)
  const clampedRank = Math.max(1, Math.min(totalRiders, Math.round(rider.rank)));
  const posSlots = [130, 138, 147, 155, 164];
  const posPadded = String(clampedRank).padStart(5, " ");
  for (let i = 0; i < 5; i++) {
    drawSevenSegChar(ctx, posPadded[i], posSlots[i], 17.5, 5.6, 9.8, litTop, 0.08);
  }

  // 6. Draw LAP TIME on the 7-segment display (y=122..133)
  const lapDigits = formatTimerDigits(Math.max(0, raceTime - lapStartTime));
  const timeSlots = [64, 73, 87, 97, 110, 120];
  for (let i = 0; i < 6; i++) {
    drawSevenSegChar(ctx, lapDigits[i], timeSlots[i], 122, 6.2, 11, litBot, 0.09);
  }
  drawColon(ctx, 83.5, 122, 11, litBot);
  drawColon(ctx, 106.5, 122, 11, litBot);

  // 7. Draw TOTAL TIME on the 7-segment display (y=152..163)
  const totalDigits = formatTimerDigits(rider.finished ? rider.finishTime : raceTime);
  for (let i = 0; i < 6; i++) {
    drawSevenSegChar(ctx, totalDigits[i], timeSlots[i], 152, 6.2, 11, litBot, 0.09);
  }
  drawColon(ctx, 83.5, 152, 11, litBot);
  drawColon(ctx, 106.5, 152, 11, litBot);

  // 8. Pop-up Turbo Flare when it's time to use turbo! (Slightly higher on compact screens)
  if (showTurboFlare) {
    drawTurboFlare(ctx, 95, isTouch ? 196 : 206, isTouch, comparisonTick);
  }

  ctx.restore();
}

function drawTurboFlare(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  isTouch: boolean,
  tick: number
): void {
  const t = tick / 60.0;
  const pulse = 0.5 + 0.5 * Math.sin(t * 10);
  const y = cy + Math.sin(t * 7) * 3.5;

  ctx.save();
  ctx.translate(cx, y);

  // Radiating golden/cyan flare burst
  const glowR = 50 + pulse * 18;
  const rg = ctx.createRadialGradient(0, 0, 3, 0, 0, glowR);
  rg.addColorStop(0, "rgba(255, 252, 210, 0.92)");
  rg.addColorStop(0.35, "rgba(76, 242, 255, 0.72)");
  rg.addColorStop(0.72, "rgba(14, 165, 233, 0.25)");
  rg.addColorStop(1, "rgba(14, 165, 233, 0)");
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(0, 0, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Horizontal lens-flare streak
  const streakW = 86 + pulse * 24;
  const sg = ctx.createLinearGradient(-streakW, 0, streakW, 0);
  sg.addColorStop(0, "rgba(76, 242, 255, 0)");
  sg.addColorStop(0.5, "rgba(255, 255, 255, 0.9)");
  sg.addColorStop(1, "rgba(76, 242, 255, 0)");
  ctx.fillStyle = sg;
  ctx.fillRect(-streakW, -2.5, streakW * 2, 5);

  const label = isTouch ? "TURBO READY! [TAP]" : "TURBO READY! [SPACE]";
  ctx.font = `13px "HyperBike", sans-serif`;
  const tw = ctx.measureText(label).width + 20;
  const ph = 26;
  const s = 1 + pulse * 0.06;
  ctx.scale(s, s);

  const bg = ctx.createLinearGradient(-tw * 0.5, -ph * 0.5, tw * 0.5, ph * 0.5);
  bg.addColorStop(0, "#0284c7");
  bg.addColorStop(0.55, "#06b6d4");
  bg.addColorStop(1, "#f59e0b");
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(-tw * 0.5, -ph * 0.5, tw, ph, 999);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 0, 1);

  ctx.restore();
}
