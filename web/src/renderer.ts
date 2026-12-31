import {
  BAKED_ANCHOR_X,
  BAKED_ANCHOR_Y,
  BAKED_MOUNT_SCALE,
  BIKE_SKINS,
  BIKE_SPRITE_ORDER,
  CoreSprites,
  DRIVER_SKINS,
  getAtlasRigRegion,
  getBiomeObstacleSprite,
  getLaneObstacleSprite,
  getModulatedSprite,
  getMountedRigCanvas,
  getPrescaledParticleCanvas,
  getPrescaledWheelCanvas,
  getShadowSprite,
  WHEEL_COLORS,
} from "./assets";
import { SkillChain } from "./mechanics";
import { BODY_OFFSET, getPartLocalOffset, groundHeight, SCALE, wrapDeltaX } from "./physics";
import { CheckeredFlagFx, FloatingPopup, LandscapeData, LandscapeLayer, Particle, PoseMap, RiderState, TrackData, Vec2, WeatherType, WreckFx } from "./types";

export const SCREEN_W = 1024.0;
export const SCREEN_H = 768.0;
export const TRACK_LANE_SPAN = 250.0;
export const TRACK_BANK_BOTTOM = 750.0;

// Exact Godot OBSTACLE_VISUALS (game.gd lines 85-97)
const OBSTACLE_VISUALS: Record<
  string,
  { sprites: Array<[string, number]>; ox: number; oy: number }
> = {
  Boulder: { sprites: [["Boulder", 0.0]], ox: 0, oy: 153 },
  SmallBoulder: { sprites: [["SmallBoulder", 0.0]], ox: 0, oy: 30 },
  Ramp: { sprites: [["Ramp", 0.0]], ox: 3, oy: 120 },
  DoubleRamp: { sprites: [["DoubleRamp", 0.0]], ox: 3, oy: 120 },
  LogRamp: { sprites: [["LogRamp", 0.0]], ox: 9, oy: 150 },
  SteepRamp: { sprites: [["SteepRamp", 0.0]], ox: 4, oy: 298 },
  Roadblock: {
    sprites: [
      ["RoadblockBack", 0.0],
      ["RoadblockFront", 200.0],
    ],
    ox: 13,
    oy: 100,
  },
  Trunks1: { sprites: [["Trunks1", 0.0]], ox: 9, oy: 150 },
  Trunks2: { sprites: [["Trunks2", 0.0]], ox: 9, oy: 150 },
  WaterHazard: { sprites: [["Water", 0.0]], ox: 0, oy: 0 },
  WideWaterHazard: { sprites: [["Water", 0.0]], ox: 0, oy: 0 },
  MudPit: { sprites: [["mudpit", 0.0]], ox: 0, oy: 0 },
  OilSlick: { sprites: [["OilSlick", 0.0]], ox: 128, oy: 32 },
};

export interface CameraState {
  x: number;
  y: number;
  bgX: number;
  prevBgX: number;
  zoom: number; // 1.0 .. 2.0 (higher = zoomed out, exact Godot camera_zoom!)
  shakeMag?: number;
  shakeX?: number;
  shakeY?: number;
}

export interface HudState {
  elapsed: number;
  lapSplitTimer: number;
  bestLapTime: number;
  lastLapSplit: number;
  flashbacksRemaining: number;
  draftingActive: boolean;
  skillChain: SkillChain;
  countdownTimer: number;
  nemesisId: number;
  nemesisName: string;
  nemesisAlertTimer: number;
  spectating: boolean;
  roundNumber: number;
  injuryAlpha: number;
  jumpBanner: "" | "Awesome jump!" | "Good jump!" | "Bad jump";
  jumpBannerTime: number;
  comparisonTick: number;
  npeVisible: boolean;
  touchActive?: boolean;
  showTurboFlare: boolean;
  flashbackFxTimer?: number;
  popups?: FloatingPopup[];
  rankDelta?: number;
  rankDeltaTimer?: number;
  bannerText?: string;
  bannerColor?: string;
  bannerTimer?: number;
  crownWins?: number;
  weather?: WeatherType;
  lightningAlpha?: number;
  isPortrait?: boolean;
  hudTopOffset?: number;
  touchBottomHud?: number;
  wreckFxs?: WreckFx[];
  wreckFlashTimer?: number;
  finishCountdown?: number;
  finishBannerRank?: number;
  checkeredFlags?: CheckeredFlagFx[];
}

const patternCache = new WeakMap<HTMLImageElement, CanvasPattern | null>();

interface BakedTrackChunk {
  worldX: number;
  worldY: number;
  worldW: number;
  worldH: number;
  image: CanvasImageSource;
}

const bakedTrackCache = new Map<string, BakedTrackChunk[]>();
const MAX_BAKED_TRACK_CACHE = 2;
const minimapWaveformCache = new Map<string, Float32Array>();

function getMinimapWaveform(track: TrackData, samples: number): Float32Array {
  const totalLaps = Math.max(1, track.laps);
  const key = `${track.id}|${track.length}|${totalLaps}|${samples}`;
  const hit = minimapWaveformCache.get(key);
  if (hit) return hit;
  const arr = new Float32Array(samples + 1);
  for (let s = 0; s <= samples; s++) {
    const frac = s / samples;
    const lapX = ((frac * totalLaps) % 1) * track.length;
    const gy = groundHeight(track, lapX);
    arr[s] = Math.max(0, Math.min(1, (520 - gy) / 720));
  }
  if (minimapWaveformCache.size > 16) {
    const oldest = minimapWaveformCache.keys().next().value;
    if (oldest) minimapWaveformCache.delete(oldest);
  }
  minimapWaveformCache.set(key, arr);
  return arr;
}

function getBakedTrackChunks(track: TrackData, landscape: LandscapeData): BakedTrackChunk[] {
  const key = `${track.id}|${landscape.name}|${track.length}`;
  const hit = bakedTrackCache.get(key);
  if (hit) {
    // Refresh LRU order
    bakedTrackCache.delete(key);
    bakedTrackCache.set(key, hit);
    return hit;
  }

  // Evict oldest baked track & release GPU ImageBitmap VRAM so 56,000px tracks never accumulate memory!
  while (bakedTrackCache.size >= MAX_BAKED_TRACK_CACHE) {
    const oldestKey = bakedTrackCache.keys().next().value;
    if (!oldestKey) break;
    const oldChunks = bakedTrackCache.get(oldestKey);
    bakedTrackCache.delete(oldestKey);
    if (oldChunks) {
      for (const ch of oldChunks) {
        if (typeof ImageBitmap !== "undefined" && ch.image instanceof ImageBitmap) {
          ch.image.close();
        }
      }
    }
  }

  const CHUNK_W = 2048;
  const chunks: BakedTrackChunk[] = [];
  const xStart = track.points[0].x;
  const xEnd = track.length;

  for (let cx0 = xStart; cx0 < xEnd; cx0 += CHUNK_W) {
    const cx1 = Math.min(xEnd, cx0 + CHUNK_W);
    const worldW = Math.max(1, Math.ceil(cx1 - cx0));
    if (worldW <= 1) continue;

    // Collect clipped segments in [cx0, cx1] and find tight top elevation
    const segs: Array<{ lx: number; ly: number; rx: number; ry: number }> = [];
    let minY = 500;
    for (let i = 1; i < track.points.length; i++) {
      const rawL = track.points[i - 1];
      const rawR = track.points[i];
      if (rawR.x <= cx0 || rawL.x >= cx1 || rawR.x <= rawL.x) continue;
      const spanX = rawR.x - rawL.x;
      const lx = Math.max(rawL.x, cx0);
      const rx = Math.min(rawR.x, cx1);
      if (rx <= lx) continue;
      const ly = rawL.y + ((lx - rawL.x) / spanX) * (rawR.y - rawL.y);
      const ry = rawL.y + ((rx - rawL.x) / spanX) * (rawR.y - rawL.y);
      segs.push({ lx, ly, rx, ry });
      minY = Math.min(minY, ly, ry);
    }

    const worldY = Math.floor(minY) - 2;
    const worldH = Math.max(256, Math.ceil(TRACK_BANK_BOTTOM + 2 - worldY));

    const c = document.createElement("canvas");
    c.width = Math.max(256, worldW);
    c.height = worldH;
    const bctx = c.getContext("2d")!;

    const patTop = landscape.trackTop ? bctx.createPattern(landscape.trackTop, "repeat") : null;
    const patSide = landscape.trackSide ? bctx.createPattern(landscape.trackSide, "repeat") : null;
    const tw = landscape.trackTop?.naturalWidth || 512;
    const th = landscape.trackTop?.naturalHeight || 256;
    const sw = landscape.trackSide?.naturalWidth || 512;
    const sh = landscape.trackSide?.naturalHeight || 256;
    const footLocalY = TRACK_BANK_BOTTOM - worldY;

    // Precompute smoothed slope shade across adjacent segments so hill crests have silky lighting instead of harsh vertical creases!
    const rawShades = segs.map((s) => {
      const dx = Math.max(0.01, s.rx - s.lx);
      const dy = s.ry - s.ly;
      return 1.0 - (0.62 * Math.abs(Math.atan2(dx, -dy))) / Math.PI;
    });

    for (let si = 0; si < segs.length; si++) {
      const seg = segs[si];
      const p1x = seg.lx - cx0;
      const p1y = seg.ly - worldY;
      const p2x = seg.rx - cx0;
      const p2y = seg.ry - worldY;
      const near1y = p1y + TRACK_LANE_SPAN;
      const near2y = p2y + TRACK_LANE_SPAN;
      const dx = p2x - p1x;
      if (dx <= 0.01) continue;
      const dy = p2y - p1y;

      const prevShade = rawShades[Math.max(0, si - 1)];
      const nextShade = rawShades[Math.min(segs.length - 1, si + 1)];
      const shade = prevShade * 0.25 + rawShades[si] * 0.5 + nextShade * 0.25;

      if (patTop) {
        const px1 = fposmod((seg.lx / 500.0) * tw, tw);
        const dpx = ((seg.rx - seg.lx) / 500.0) * tw;
        if (dpx > 0.01) {
          const a = dx / dpx;
          const b = dy / dpx;
          const d = TRACK_LANE_SPAN / th;
          const e = p1x - a * px1;
          const f = p1y - b * px1;
          bctx.save();
          bctx.setTransform(a, b, 0, d, e, f);
          bctx.fillStyle = patTop;
          bctx.fillRect(px1, 0, dpx + 0.8, th);
          if (shade < 0.995) {
            bctx.fillStyle = `rgba(12, 8, 4, ${Math.max(0, Math.min(0.62, 1 - shade))})`;
            bctx.fillRect(px1, 0, dpx + 0.8, th);
          }
          bctx.restore();
        }
      }

      // Subtle 5-lane motocross tire-rut guides & top sunlit rim highlight + bottom embankment contact lip
      bctx.save();
      bctx.lineWidth = 1.6;
      bctx.strokeStyle = "rgba(255, 246, 224, 0.24)";
      bctx.beginPath();
      bctx.moveTo(p1x, p1y + 1);
      bctx.lineTo(p2x, p2y + 1);
      bctx.stroke();

      for (let laneDiv = 1; laneDiv <= 4; laneDiv++) {
        const lyOff = (laneDiv / 5) * TRACK_LANE_SPAN;
        bctx.lineWidth = 1.2;
        bctx.strokeStyle = "rgba(0, 0, 0, 0.11)";
        bctx.beginPath();
        bctx.moveTo(p1x, p1y + lyOff);
        bctx.lineTo(p2x, p2y + lyOff);
        bctx.stroke();
        bctx.strokeStyle = "rgba(255, 245, 220, 0.06)";
        bctx.beginPath();
        bctx.moveTo(p1x, p1y + lyOff + 1.5);
        bctx.lineTo(p2x, p2y + lyOff + 1.5);
        bctx.stroke();
      }
      bctx.restore();

      if (patSide && (near1y < footLocalY || near2y < footLocalY)) {
        const u1 = fposmod((seg.lx / 500.0) * sw, sw);
        const du = ((seg.rx - seg.lx) / 500.0) * sw;
        const u2 = u1 + du;
        if (du > 0.01) {
          if (near1y < footLocalY && near2y < footLocalY) {
            drawTexturedTriangle(bctx, patSide, p1x, near1y, u1, 0, p2x, near2y, u2, 0, p1x, footLocalY, u1, sh);
            drawTexturedTriangle(bctx, patSide, p2x, near2y, u2, 0, p2x, footLocalY, u2, sh, p1x, footLocalY, u1, sh);
          } else if (near1y < footLocalY) {
            drawTexturedTriangle(bctx, patSide, p1x, near1y, u1, 0, p2x, near2y, u2, 0, p1x, footLocalY, u1, sh);
          } else {
            drawTexturedTriangle(bctx, patSide, p1x, near1y, u1, 0, p2x, near2y, u2, 0, p2x, footLocalY, u2, sh);
          }

          // Crisp ambient-occlusion lip bevel where the track top meets the hill embankment
          bctx.save();
          bctx.strokeStyle = "rgba(0, 0, 0, 0.32)";
          bctx.lineWidth = 4.5;
          bctx.beginPath();
          bctx.moveTo(p1x, near1y + 1.5);
          bctx.lineTo(p2x, near2y + 1.5);
          bctx.stroke();
          bctx.restore();
        }
      }
    }

    // Bake ONE crisp checkered motorsport Finish Line directly at the actual lap/finish trigger (x = track.length - 800)!
    const finishX = track.length - 800;
    if (finishX >= cx0 - 24 && finishX <= cx1 + 24) {
      const localX = finishX - cx0;
      const gy = groundHeight(track, finishX) - worldY;
      const stripW = 28;
      const rows = 16;
      const cols = 2;
      const cw = stripW / cols;
      const ch = TRACK_LANE_SPAN / rows;
      bctx.save();
      bctx.globalAlpha = 0.82;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          bctx.fillStyle = (r + col) % 2 === 0 ? "#f8fafc" : "#0f172a";
          bctx.fillRect(localX - stripW * 0.5 + col * cw, gy + r * ch, cw, ch);
        }
      }
      bctx.restore();
    }

    const chunk: BakedTrackChunk = {
      worldX: cx0,
      worldY,
      worldW,
      worldH,
      image: c,
    };
    chunks.push(chunk);

    // Promote asynchronously to immutable GPU ImageBitmap
    if (typeof createImageBitmap === "function") {
      createImageBitmap(c)
        .then((bmp) => {
          chunk.image = bmp;
        })
        .catch(() => {});
    }
  }

  bakedTrackCache.set(key, chunks);
  return chunks;
}

function getRepeatPattern(ctx: CanvasRenderingContext2D, img: HTMLImageElement): CanvasPattern | null {
  if (patternCache.has(img)) return patternCache.get(img) ?? null;
  const pat = ctx.createPattern(img, "repeat");
  patternCache.set(img, pat);
  return pat;
}

// Exact algebraic match to Godot's world_to_screen on 1024x768, seamlessly extending to full-bleed logicalW x logicalH!
export function worldToScreen(
  wx: number,
  wy: number,
  wz: number,
  cam: CameraState,
  logicalW: number,
  logicalH: number
): Vec2 {
  const cx = cam.x + SCREEN_W * 0.5 + (cam.shakeX || 0);
  const cy = cam.y + SCREEN_H * 0.5 + (cam.shakeY || 0);
  return {
    x: (wx - cx) / cam.zoom + logicalW * 0.5,
    y: (wy + wz * 0.5 - cy) / cam.zoom + logicalH * 0.5,
  };
}

export interface PerfStats {
  bgMs: number;
  trackMs: number;
  shadowMs: number;
  riderMs: number;
  nameMs: number;
  fgHudMs: number;
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  baseScale: number,
  logicalW: number,
  logicalH: number,
  track: TrackData,
  landscape: LandscapeData,
  sprites: CoreSprites,
  riders: RiderState[],
  focusRider: RiderState,
  cam: CameraState,
  particles: Particle[],
  hud: HudState,
  perf?: PerfStats
): void {
  const t0 = perf ? performance.now() : 0;
  // 1. Biome-matched zenith sky backdrop (prevents pale-blue stripes above dark desert sunset or night stadium skies!)
  ctx.fillStyle =
    landscape.name === "motocross2"
      ? "#17163b"
      : landscape.name === "motocross3"
        ? "#070c1a"
        : "#2f7bc4";
  ctx.fillRect(0, 0, logicalW, logicalH);

  if (track.points.length < 2) return;

  const viewW = logicalW * cam.zoom;
  const viewH = logicalH * cam.zoom;
  const viewLeft = cam.x + SCREEN_W * 0.5 - viewW * 0.5;
  const viewRight = viewLeft + viewW;
  const viewTop = cam.y + SCREEN_H * 0.5 - viewH * 0.5;
  const startW = -(viewW - logicalW) * 0.5;
  const camCenterX = (viewLeft + viewRight) * 0.5;
  const loopLen = track.length;

  // 2. Background parallax layers from Landscape.dat (culled strictly to visible screen!)
  drawLandscapeLayers(ctx, landscape.bgLayers, cam, startW, viewW, viewTop, logicalW, logicalH);
  // 2b. AAA Biome Atmospheric Lighting (God-Rays, Depth Haze, Lightning Bolts) + Distant Weather Curtain
  const weather: WeatherType = hud.weather || "dust";
  drawAtmosphericLighting(ctx, landscape.name, cam, logicalW, logicalH, hud.comparisonTick, weather, hud.lightningAlpha || 0);
  if (weather === "rain" || weather === "storm") {
    drawRainCurtainLayer(ctx, cam, logicalW, logicalH, hud.comparisonTick, 0, weather === "storm");
  } else if (weather === "snow") {
    drawSnowCurtainLayer(ctx, cam, logicalW, logicalH, hud.comparisonTick, 0);
  } else if (weather === "fog" && sprites.atlas) {
    drawFogBankLayer(ctx, sprites.atlas, cam, logicalW, logicalH, hud.comparisonTick, true);
  }
  const t1 = perf ? performance.now() : 0;

  // 3. Pre-baked GPU ImageBitmap track chunks (1-2 simple axis-aligned blits instead of 57 skewed pattern+clip passes!)
  const trackChunks = getBakedTrackChunks(track, landscape);
  const trackOffsets = [0];
  if (viewLeft < track.points[0].x + 200) trackOffsets.push(-loopLen);
  if (viewRight > loopLen - 200) trackOffsets.push(loopLen);

  for (const xOff of trackOffsets) {
    for (let i = 0; i < trackChunks.length; i++) {
      const ch = trackChunks[i];
      if (xOff !== 0 && ch.worldX + ch.worldW <= 0) continue;
      const wx = ch.worldX + xOff;
      if (wx + ch.worldW < viewLeft - 32 || wx > viewRight + 32) continue;
      // If xOff !== 0 and chunk straddles x=0, clip left side at x=0 so [-2000..0] isn't double-drawn
      let srcX = 0;
      let drawWorldX = wx;
      let drawWorldW = ch.worldW;
      if (xOff !== 0 && ch.worldX < 0) {
        srcX = -ch.worldX;
        drawWorldX = xOff;
        drawWorldW = ch.worldW - srcX;
      }
      const sp = worldToScreen(drawWorldX, ch.worldY, 0, cam, logicalW, logicalH);
      const dw = drawWorldW / cam.zoom;
      const dh = ch.worldH / cam.zoom;
      ctx.drawImage(ch.image, srcX, 0, drawWorldW, ch.worldH, sp.x, sp.y, dw + 0.6, dh);
    }
  }

  // 3b. Ground-level environmental surface FX (rain puddle splash ripples & wet sheen OR drifting surface dust wisps!)
  drawTrackSurfaceWeatherFx(ctx, track, sprites, cam, viewLeft, viewRight, logicalW, logicalH, hud.comparisonTick, weather);

  // 4. Background / Trailing Exhaust Smoke & Lingering Dust Clouds (behind bikes)
  drawParticles(ctx, particles, sprites, cam, camCenterX, loopLen, logicalW, logicalH, false);
  const t2 = perf ? performance.now() : 0;

  // 5. Mirrored Rider Reflection Shadows on the track (1 single GPU ImageBitmap blit per bike!)
  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    const shiftX = wrapDeltaX(r.x - camCenterX, loopLen) - (r.x - camCenterX);
    const rx = r.x + shiftX;
    if (rx >= viewLeft - 140 && rx <= viewRight + 140) {
      drawRider(ctx, baseScale, r, shiftX, track, sprites, cam, logicalW, logicalH, true, false, hud.comparisonTick);
    }
  }
  ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
  const t3 = perf ? performance.now() : 0;

  // 6. Depth-sort visible obstacles (via O(log M) binary search on sorted X) and riders by Z
  type DrawItem =
    | { z: number; kind: 0; rider: RiderState; shiftX: number }
    | { z: number; kind: 1; obsType: string; obsX: number; drawX: number; obsLane: number; texName: string; ox: number; oy: number }
    | { z: number; kind: 2; obsX: number; drawX: number; obsLane: number }
    | { z: number; kind: 3; obsType: string; obsX: number; drawX: number; obsLane: number };

  const drawables: DrawItem[] = [];

  for (let i = 0; i < track.obstacles.length; i++) {
    const obs = track.obstacles[i];
    const drawX = camCenterX + wrapDeltaX(obs.x - camCenterX, loopLen);
    if (drawX < viewLeft - 450 || drawX > viewRight + 450) continue;
    if (obs.type === "Energizer") {
      drawables.push({ z: obs.lane * 100.0 + 50.0, kind: 2, obsX: obs.x, drawX, obsLane: obs.lane });
    } else if (obs.type === "CoolantGate") {
      // Split into rear & front 2.5D depth passes (just like Roadblock) so bikes ride THROUGH the 3D cryo archway!
      drawables.push({ z: obs.lane * 100.0 + 2.0, kind: 3, obsType: "CoolantGateBack", obsX: obs.x, drawX, obsLane: obs.lane });
      drawables.push({
        z: Math.min(498.0, (obs.lane + 2) * 100.0 - 2.0),
        kind: 3,
        obsType: "CoolantGateFront",
        obsX: obs.x,
        drawX,
        obsLane: obs.lane,
      });
    } else if (obs.type === "BoostPad" || obs.type === "Whoops") {
      drawables.push({ z: obs.lane * 100.0 + 10.0, kind: 3, obsType: obs.type, obsX: obs.x, drawX, obsLane: obs.lane });
    } else {
      const vis = OBSTACLE_VISUALS[obs.type];
      if (vis) {
        for (const [texName, zOff] of vis.sprites) {
          drawables.push({
            z: obs.lane * 100.0 + zOff,
            kind: 1,
            obsType: obs.type,
            obsX: obs.x,
            drawX,
            obsLane: obs.lane,
            texName,
            ox: vis.ox,
            oy: vis.oy,
          });
        }
      }
    }
  }

  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    const shiftX = wrapDeltaX(r.x - camCenterX, loopLen) - (r.x - camCenterX);
    const rx = r.x + shiftX;
    if (rx >= viewLeft - 140 && rx <= viewRight + 140) {
      drawables.push({ z: r.lanePos * 100.0 + 50.0, kind: 0, rider: r, shiftX });
    }
  }

  drawables.sort((a, b) => a.z - b.z);

  for (let i = 0; i < drawables.length; i++) {
    const item = drawables[i];
    if (item.kind === 0) {
      const isFocus = item.rider.id === focusRider.id;
      if (isFocus) {
        ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
        drawPlayerHalo(ctx, item.rider, item.shiftX, track, cam, logicalW, logicalH, hud.comparisonTick, hud.spectating, false);
      }
      drawRider(
        ctx,
        baseScale,
        item.rider,
        item.shiftX,
        track,
        sprites,
        cam,
        logicalW,
        logicalH,
        false,
        isFocus && hud.showTurboFlare,
        hud.comparisonTick
      );
      if (isFocus) {
        ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
        drawPlayerHalo(ctx, item.rider, item.shiftX, track, cam, logicalW, logicalH, hud.comparisonTick, hud.spectating, true);
      }
    } else if (item.kind === 1) {
      ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
      drawObstacleSprite(ctx, track, landscape.name, item.obsType, item.obsX, item.drawX, item.obsLane, item.texName, item.ox, item.oy, sprites, cam, logicalW, logicalH);
    } else if (item.kind === 2) {
      ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
      drawEnergizer(ctx, track, item.obsX, item.drawX, item.obsLane, cam, logicalW, logicalH);
    } else {
      ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
      drawProceduralObstacle(ctx, track, item.obsType, item.obsX, item.drawX, item.obsLane, cam, logicalW, logicalH, hud.comparisonTick);
    }
  }
  ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
  // 6b. Foreground Tire-Roost Dirt Clods, Mud Chunks, Landing Dust Bursts, Water Spray & Additive Sparks (popping visibly off tires!)
  drawParticles(ctx, particles, sprites, cam, camCenterX, loopLen, logicalW, logicalH, true);
  if (hud.wreckFxs && hud.wreckFxs.length > 0) {
    drawWreckShockwaves(ctx, hud.wreckFxs, cam, camCenterX, loopLen, logicalW, logicalH);
  }
  const t4 = perf ? performance.now() : 0;

  // 7. Zero-Overlap Priority Rider Nameplates + World-Space Floating Arcade Popups!
  drawRiderNames(ctx, riders, focusRider, hud.spectating, hud.nemesisId, viewLeft, viewRight, camCenterX, loopLen, cam, logicalW, logicalH);
  if (hud.popups && hud.popups.length > 0) {
    drawFloatingPopups(ctx, hud.popups, cam, camCenterX, loopLen, logicalW, logicalH);
  }
  const t5 = perf ? performance.now() : 0;

  // 8. Foreground parallax layers (grass/fences) + Environmental Weather FX (driving rain streaks, windblown dust gusts, lightning!)
  drawLandscapeLayers(ctx, landscape.fgLayers, cam, startW, viewW, viewTop, logicalW, logicalH);
  drawEnvironmentalWeatherFx(ctx, landscape.name, sprites, cam, logicalW, logicalH, hud.comparisonTick, weather, hud.lightningAlpha || 0);

  // 8b. AAA High-Speed / Turbo Radial Speed Lines, Flashback Chromatic Rewind Pulse & Subtle Broadcast Vignette
  drawSpeedAndFlashbackPostFx(ctx, logicalW, logicalH, focusRider, hud);
  drawBroadcastVignette(ctx, logicalW, logicalH);

  // 9. Injury overlay
  if (hud.injuryAlpha > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, hud.injuryAlpha / 255.0);
    ctx.drawImage(sprites.injury, 0, 0, logicalW, logicalH);
    ctx.restore();
  }

  // 10. Animated Jump Banner (Awesome / Good / Bad Jump)
  if (hud.jumpBannerTime > 0 && hud.jumpBanner) {
    const tex =
      hud.jumpBanner === "Awesome jump!"
        ? sprites.awesomeJump
        : hud.jumpBanner === "Good jump!"
          ? sprites.goodJump
          : sprites.badJump;
    const bannerRot = (Math.sin(hud.comparisonTick / 50.0) * 30.0 * Math.PI) / 180.0;
    const bannerScale = 1.0 + Math.sin(hud.comparisonTick / 100.0) * 0.25;
    const jumpY = hud.isPortrait ? Math.max(175.0, logicalH * 0.36) : 175.0;
    ctx.save();
    ctx.translate(logicalW * 0.5, jumpY);
    ctx.rotate(bannerRot);
    ctx.scale(bannerScale, bannerScale);
    ctx.drawImage(tex, -tex.naturalWidth * 0.5, -tex.naturalHeight * 0.5);
    ctx.restore();
  }

  if (perf) {
    const t6 = performance.now();
    perf.bgMs = t1 - t0;
    perf.trackMs = t2 - t1;
    perf.shadowMs = t3 - t2;
    perf.riderMs = t4 - t3;
    perf.nameMs = t5 - t4;
    perf.fgHudMs = t6 - t5;
  }
}

function fposmod(a: number, b: number): number {
  const r = a % b;
  return r < 0 ? r + b : r;
}

function drawLandscapeLayers(
  ctx: CanvasRenderingContext2D,
  layers: LandscapeLayer[],
  cam: CameraState,
  startW: number,
  viewW: number,
  viewTop: number,
  logicalW: number,
  logicalH: number
): void {
  const endW = startW + viewW;
  const padTiles = Math.trunc(cam.zoom) + 1;
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const xsize = layer.xsize;
    if (xsize <= 0) continue;
    const sy = (layer.ymin - viewTop) / cam.zoom;
    const sh = (layer.ymax - layer.ymin) / cam.zoom;
    if (sy + sh <= 0 || sy >= logicalH) continue;
    const sw = xsize / cam.zoom;
    let xShift = fposmod(-cam.bgX * layer.speedup, xsize) - xsize * padTiles;
    while (xShift < endW) {
      const sx = (xShift - startW) / cam.zoom;
      if (sx + sw > 0 && sx < logicalW) {
        ctx.drawImage(layer.img, sx, sy, sw + 0.75, sh);
      }
      xShift += xsize;
    }
  }
}

function drawTrackSegment(
  ctx: CanvasRenderingContext2D,
  left: Vec2,
  right: Vec2,
  landscape: LandscapeData,
  cam: CameraState,
  logicalW: number,
  logicalH: number
): void {
  const p1 = worldToScreen(left.x, left.y, 0, cam, logicalW, logicalH);
  const p2 = worldToScreen(right.x, right.y, 0, cam, logicalW, logicalH);
  const near1 = worldToScreen(left.x, left.y + TRACK_LANE_SPAN, 0, cam, logicalW, logicalH);
  const near2 = worldToScreen(right.x, right.y + TRACK_LANE_SPAN, 0, cam, logicalW, logicalH);

  const dxScreen = p2.x - p1.x;
  if (dxScreen <= 0.05) return;
  const dyScreen = p2.y - p1.y;
  const spanScreen = near1.y - p1.y;
  // Exact Godot Vector2(p1.y - p2.y, p2.x - p1.x).angle() -> atan2(Y, X) = atan2(p2.x - p1.x, p1.y - p2.y)!
  const shade = 1.0 - (0.75 * Math.abs(Math.atan2(p2.x - p1.x, p1.y - p2.y))) / Math.PI;

  // 1. Track top surface with exact affine UV mapping (uv = x / 500, v = 0..1)
  if (landscape.trackTop) {
    const pat = getRepeatPattern(ctx, landscape.trackTop);
    const tw = landscape.trackTop.naturalWidth || 512;
    const th = landscape.trackTop.naturalHeight || 256;
    const px1 = fposmod((left.x / 500.0) * tw, tw);
    const dpx = ((right.x - left.x) / 500.0) * tw;
    if (pat && dpx > 0.01) {
      const a = dxScreen / dpx;
      const b = dyScreen / dpx;
      const d = spanScreen / th;
      const e = p1.x - a * px1;
      const f = p1.y - b * px1;

      ctx.save();
      ctx.transform(a, b, 0, d, e, f);
      ctx.fillStyle = pat;
      ctx.fillRect(px1, 0, dpx + 0.8, th);
      if (shade < 0.995) {
        ctx.fillStyle = `rgba(0, 0, 0, ${Math.max(0, Math.min(0.75, 1 - shade))})`;
        ctx.fillRect(px1, 0, dpx + 0.8, th);
      }
      ctx.restore();
    }
  }

  // 2. Hill side embankment down to TRACK_BANK_BOTTOM = 750.0
  // Exact 1- or 2-triangle OpenGL UV affine mapping matching Godot's draw_polygon(face, uvs, track_side_tex)!
  const footY = worldToScreen(left.x, TRACK_BANK_BOTTOM, 0, cam, logicalW, logicalH).y;
  if (near1.y >= footY && near2.y >= footY) return;

  if (landscape.trackSide) {
    const patSide = getRepeatPattern(ctx, landscape.trackSide);
    const sw = landscape.trackSide.naturalWidth || 512;
    const sh = landscape.trackSide.naturalHeight || 256;
    const u1 = fposmod((left.x / 500.0) * sw, sw);
    const du = ((right.x - left.x) / 500.0) * sw;
    const u2 = u1 + du;
    if (patSide && du > 0.01) {
      const f1 = { x: near1.x, y: footY };
      const f2 = { x: near2.x, y: footY };
      if (near1.y < footY && near2.y < footY) {
        drawTexturedTriangle(ctx, patSide, near1.x, near1.y, u1, 0, near2.x, near2.y, u2, 0, f1.x, f1.y, u1, sh);
        drawTexturedTriangle(ctx, patSide, near2.x, near2.y, u2, 0, f2.x, f2.y, u2, sh, f1.x, f1.y, u1, sh);
      } else if (near1.y < footY) {
        // Right toe tapers cleanly to a single triangle [near1, near2, f1] (exact Godot!)
        drawTexturedTriangle(ctx, patSide, near1.x, near1.y, u1, 0, near2.x, near2.y, u2, 0, f1.x, f1.y, u1, sh);
      } else {
        // Left toe tapers cleanly to a single triangle [near1, near2, f2] (exact Godot!)
        drawTexturedTriangle(ctx, patSide, near1.x, near1.y, u1, 0, near2.x, near2.y, u2, 0, f2.x, f2.y, u2, sh);
      }
    }
  }
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  pat: CanvasPattern,
  x0: number,
  y0: number,
  u0: number,
  v0: number,
  x1: number,
  y1: number,
  u1: number,
  v1: number,
  x2: number,
  y2: number,
  u2: number,
  v2: number
): void {
  const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (Math.abs(det) < 1e-4) return;
  const invDet = 1.0 / det;

  const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) * invDet;
  const b = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) * invDet;
  const c = ((u1 - u0) * (x2 - x0) - (u2 - u0) * (x1 - x0)) * invDet;
  const d = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) * invDet;
  const e = x0 - a * u0 - c * v0;
  const f = y0 - b * u0 - d * v0;

  ctx.save();
  ctx.beginPath();
  // Slight 0.35px outward nudge along X prevents hairline AA gaps between adjacent triangles
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const nudge = (x: number) => (x <= minX + 0.01 ? x - 0.35 : x >= maxX - 0.01 ? x + 0.35 : x);
  ctx.moveTo(nudge(x0), y0);
  ctx.lineTo(nudge(x1), y1);
  ctx.lineTo(nudge(x2), y2);
  ctx.closePath();
  ctx.clip();

  ctx.transform(a, b, c, d, e, f);
  ctx.fillStyle = pat;
  const minU = Math.min(u0, u1, u2) - 1;
  const minV = Math.min(v0, v1, v2) - 1;
  const maxU = Math.max(u0, u1, u2) + 1;
  const maxV = Math.max(v0, v1, v2) + 1;
  ctx.fillRect(minU, minV, maxU - minU, maxV - minV);
  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  sprites: CoreSprites,
  cam: CameraState,
  camCenterX: number,
  loopLen: number,
  logicalW: number,
  logicalH: number,
  foregroundPass: boolean
): void {
  if (particles.length === 0) return;
  const atlas = sprites.atlas;
  const smokeTex = getPrescaledParticleCanvas(sprites.engineSmoke, 28);
  const dirtTex = getPrescaledParticleCanvas(sprites.dirtParticle, 14);
  const invZoom = 1.0 / cam.zoom;
  const viewMargin = 90;

  // Pass 1: standard alpha particles (smoke, dirt, water splash, finish confetti, billowing dust plumes, dirt clods, mud clods)
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (p.kind === 2 || p.kind === 4) continue;
    const isFg = Boolean(p.fg) || p.kind === 5 || p.kind === 7 || p.kind === 8 || p.kind === 3;
    if (isFg !== foregroundPass) continue;

    const drawX = camCenterX + wrapDeltaX(p.x - camCenterX, loopLen);
    const pos = worldToScreen(drawX, p.y, p.z, cam, logicalW, logicalH);
    if (pos.x < -viewMargin || pos.x > logicalW + viewMargin || pos.y < -viewMargin || pos.y > logicalH + viewMargin) {
      continue;
    }
    const t = Math.max(0, Math.min(1, p.age / p.life));
    const alpha = 1.0 - t;

    if (p.kind === 5) {
      const sz = p.size * invZoom;
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = p.color || "#ffd24c";
      ctx.fillRect(pos.x - sz * 0.5, pos.y - sz * 0.35, sz, sz * 0.65);
      continue;
    }

    if (p.kind === 6 && atlas) {
      // Expanding billowing biome dust cloud (fades in fast, expands 1.0x -> 2.55x, dissolves smoothly)
      const grow = 1.0 + t * 1.55;
      const sz = p.size * grow * invZoom;
      const fadeIn = t < 0.14 ? t / 0.14 : 1.0;
      ctx.globalAlpha = fadeIn * alpha * 0.68;
      const reg = atlas.dustPuffs[p.biome ?? 0] || atlas.dustPuffs[0];
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
      continue;
    }

    if ((p.kind === 7 || p.kind === 8) && atlas) {
      // Chunky 3D dirt clod / mud clod flung from tire knobs
      const sz = p.size * (1.05 - t * 0.25) * invZoom;
      ctx.globalAlpha = Math.min(1, alpha * 1.25) * 0.94;
      const reg = p.kind === 8 ? atlas.mudClod : atlas.dirtClod;
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
      continue;
    }

    const sz = p.size * (p.kind === 0 ? 1.0 + p.age * 1.4 : 1.0) * invZoom;
    ctx.globalAlpha = alpha * (p.kind === 0 ? 0.42 : p.kind === 3 ? 0.88 : 0.82);
    if (atlas) {
      const reg = p.kind === 0 ? atlas.smoke : p.kind === 3 ? atlas.waterDrop : atlas.dirt;
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
    } else {
      ctx.drawImage(p.kind === 0 ? smokeTex : dirtTex, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
    }
  }

  // Pass 2: additive glowing particles (turbo plasma sparks & energizer cyan bursts — foreground pass only)
  if (foregroundPass && atlas) {
    let usedAdditive = false;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.kind !== 2 && p.kind !== 4) continue;
      const drawX = camCenterX + wrapDeltaX(p.x - camCenterX, loopLen);
      const pos = worldToScreen(drawX, p.y, p.z, cam, logicalW, logicalH);
      if (pos.x < -viewMargin || pos.x > logicalW + viewMargin || pos.y < -viewMargin || pos.y > logicalH + viewMargin) {
        continue;
      }
      if (!usedAdditive) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        usedAdditive = true;
      }
      const alpha = Math.max(0, Math.min(1, 1.0 - p.age / p.life));
      const sz = p.size * (1.15 - p.age * 0.5) * invZoom;
      ctx.globalAlpha = alpha * 0.92;
      const reg = p.kind === 2 ? atlas.turboSpark : atlas.energySpark;
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, pos.x - sz * 0.5, pos.y - sz * 0.5, sz, sz);
    }
    if (usedAdditive) ctx.restore();
  }
  ctx.globalAlpha = 1.0;
}

function drawForkedLightningBolt(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  tick: number,
  lightningAlpha: number
): void {
  if (lightningAlpha < 0.18) return;
  // Seed changes slowly per flash cluster so the bolt holds its jagged shape during the brief flash
  const seed = Math.floor(tick / 14);
  const h = Math.imul(seed * 2654435761 + 97, 2246822519) >>> 0;
  const startX = logicalW * (0.18 + ((h % 640) / 1000));
  const endY = logicalH * (0.44 + (((h >>> 8) % 180) / 1000));
  const segs = 10;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const pts: Array<{ x: number; y: number }> = [{ x: startX, y: -10 }];
  let cx = startX;
  for (let i = 1; i <= segs; i++) {
    const sh = Math.imul((seed * 31 + i) * 374761393, 668265263) >>> 0;
    const jitter = (((sh % 200) / 100) - 1.0) * 34;
    cx += jitter;
    pts.push({ x: cx, y: (endY * i) / segs });
  }

  // Draw outer cyan-blue electric glow, then crisp white core
  const drawBoltPath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    // 2 jagged fork branches
    for (let b = 0; b < 2; b++) {
      const idx = 3 + b * 3;
      const origin = pts[idx];
      const dir = ((h >>> (16 + b)) & 1) ? 1 : -1;
      ctx.moveTo(origin.x, origin.y);
      ctx.lineTo(origin.x + dir * (28 + b * 14), origin.y + 34);
      ctx.lineTo(origin.x + dir * (54 + b * 18), origin.y + 68);
    }
  };

  drawBoltPath();
  ctx.strokeStyle = `rgba(120, 200, 255, ${(lightningAlpha * 0.55).toFixed(3)})`;
  ctx.lineWidth = 7.5;
  ctx.stroke();

  drawBoltPath();
  ctx.strokeStyle = `rgba(242, 250, 255, ${(lightningAlpha * 0.95).toFixed(3)})`;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();
}

function drawAtmosphericLighting(
  ctx: CanvasRenderingContext2D,
  landscapeName: string,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  weather: WeatherType = "dust",
  lightningAlpha = 0
): void {
  // 1. Weather-driven sky atmosphere & storm cloud canopy grading
  if (weather === "rain" || weather === "storm") {
    ctx.save();
    const skyGrad = ctx.createLinearGradient(0, 0, 0, logicalH * 0.78);
    if (weather === "storm") {
      skyGrad.addColorStop(0, "rgba(6, 12, 26, 0.58)");
      skyGrad.addColorStop(0.55, "rgba(12, 22, 40, 0.36)");
      skyGrad.addColorStop(1, "rgba(18, 30, 50, 0.08)");
    } else {
      skyGrad.addColorStop(0, "rgba(12, 22, 40, 0.34)");
      skyGrad.addColorStop(0.6, "rgba(18, 32, 54, 0.20)");
      skyGrad.addColorStop(1, "rgba(24, 38, 60, 0.04)");
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.78);

    if (lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(215, 238, 255, ${(lightningAlpha * 0.42).toFixed(3)})`;
      ctx.fillRect(0, 0, logicalW, logicalH);
      drawForkedLightningBolt(ctx, logicalW, logicalH, tick, lightningAlpha);
    }
    ctx.restore();
  } else if (weather === "fog") {
    ctx.save();
    const fogSky = ctx.createLinearGradient(0, 0, 0, logicalH * 0.8);
    fogSky.addColorStop(0, "rgba(176, 198, 214, 0.26)");
    fogSky.addColorStop(0.6, "rgba(206, 222, 232, 0.34)");
    fogSky.addColorStop(1, "rgba(218, 230, 238, 0.08)");
    ctx.fillStyle = fogSky;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.8);
    ctx.restore();
  } else if (weather === "snow") {
    ctx.save();
    const snowSky = ctx.createLinearGradient(0, 0, 0, logicalH * 0.76);
    snowSky.addColorStop(0, "rgba(130, 172, 215, 0.22)");
    snowSky.addColorStop(0.65, "rgba(196, 222, 245, 0.16)");
    snowSky.addColorStop(1, "rgba(210, 232, 250, 0.03)");
    ctx.fillStyle = snowSky;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.76);
    ctx.restore();
  } else if (weather === "dust") {
    ctx.save();
    const dustSky = ctx.createLinearGradient(0, 0, 0, logicalH * 0.78);
    dustSky.addColorStop(0, "rgba(180, 118, 56, 0.10)");
    dustSky.addColorStop(0.6, "rgba(218, 152, 82, 0.18)");
    dustSky.addColorStop(1, "rgba(232, 174, 104, 0.05)");
    ctx.fillStyle = dustSky;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.78);
    ctx.restore();
  }

  // 2. Biome sun halo + Volumetric Diagonal God-Rays / Floodlight Cones
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const sunDim =
    weather === "storm"
      ? 0.25
      : weather === "rain"
        ? 0.44
        : weather === "fog"
          ? 0.38
          : weather === "snow"
            ? 0.58
            : weather === "clear"
              ? 1.15
              : 0.92;
  const rayParallax = fposmod(-cam.bgX * 0.045, logicalW * 0.35);

  if (landscapeName === "motocross1") {
    // Warm Mediterranean sun halo + breathing diagonal volumetric sunbeams
    const sunX = logicalW * 0.78;
    const sunY = logicalH * 0.14;
    const rg = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, logicalW * 0.38);
    rg.addColorStop(0, `rgba(255, 250, 225, ${(0.28 * sunDim).toFixed(3)})`);
    rg.addColorStop(0.35, `rgba(255, 232, 175, ${(0.12 * sunDim).toFixed(3)})`);
    rg.addColorStop(1, "rgba(255, 220, 150, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.68);

    if (sunDim > 0.35) {
      for (let i = 0; i < 4; i++) {
        const pulse = 0.72 + 0.28 * Math.sin(tick * 0.015 + i * 1.7);
        const topX = sunX - 110 + i * 85 + (rayParallax - logicalW * 0.175) * 0.25;
        const spread = 52 + (i % 2) * 28;
        const rayGrad = ctx.createLinearGradient(topX, 0, topX - 240, logicalH * 0.72);
        rayGrad.addColorStop(0, `rgba(255, 246, 206, ${(0.11 * sunDim * pulse).toFixed(3)})`);
        rayGrad.addColorStop(0.55, `rgba(255, 232, 176, ${(0.045 * sunDim * pulse).toFixed(3)})`);
        rayGrad.addColorStop(1, "rgba(255, 220, 150, 0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(topX - spread * 0.35, 0);
        ctx.lineTo(topX + spread * 0.35, 0);
        ctx.lineTo(topX - 190 + spread * 1.45, logicalH * 0.72);
        ctx.lineTo(topX - 190 - spread * 1.15, logicalH * 0.72);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (landscapeName === "motocross2") {
    // Golden-hour canyon sunset glow + warm low-angle god-rays
    const sunX = logicalW * 0.66;
    const sunY = logicalH * 0.24;
    const rg = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, logicalW * 0.44);
    rg.addColorStop(0, `rgba(255, 200, 110, ${(0.30 * sunDim).toFixed(3)})`);
    rg.addColorStop(0.4, `rgba(255, 128, 48, ${(0.13 * sunDim).toFixed(3)})`);
    rg.addColorStop(1, "rgba(255, 90, 20, 0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, logicalW, logicalH * 0.74);

    if (sunDim > 0.32) {
      for (let i = 0; i < 4; i++) {
        const pulse = 0.74 + 0.26 * Math.sin(tick * 0.013 + i * 2.1);
        const topX = sunX - 130 + i * 95 + (rayParallax - logicalW * 0.175) * 0.22;
        const spread = 56 + (i % 2) * 32;
        const rayGrad = ctx.createLinearGradient(topX, sunY * 0.2, topX - 270, logicalH * 0.75);
        rayGrad.addColorStop(0, `rgba(255, 198, 118, ${(0.12 * sunDim * pulse).toFixed(3)})`);
        rayGrad.addColorStop(0.55, `rgba(255, 138, 64, ${(0.05 * sunDim * pulse).toFixed(3)})`);
        rayGrad.addColorStop(1, "rgba(255, 100, 30, 0)");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(topX - spread * 0.3, 0);
        ctx.lineTo(topX + spread * 0.3, 0);
        ctx.lineTo(topX - 220 + spread * 1.6, logicalH * 0.75);
        ctx.lineTo(topX - 220 - spread * 1.2, logicalH * 0.75);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else {
    // Night Supercross stadium volumetric floodlight cones + suspended mist glow
    const sway = Math.sin(tick * 0.012) * 35;
    const coneBoost = weather === "fog" || weather === "rain" || weather === "storm" ? 1.35 : 1.0;
    for (let i = 0; i < 3; i++) {
      const bx = logicalW * (0.2 + i * 0.3);
      const grad = ctx.createLinearGradient(bx, 0, bx + sway * (i === 1 ? -1 : 1), logicalH * 0.66);
      grad.addColorStop(0, `rgba(185, 228, 255, ${(0.18 * coneBoost).toFixed(3)})`);
      grad.addColorStop(0.6, `rgba(120, 190, 255, ${(0.065 * coneBoost).toFixed(3)})`);
      grad.addColorStop(1, "rgba(120, 190, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(bx - 18, 0);
      ctx.lineTo(bx + 18, 0);
      ctx.lineTo(bx + 165 + sway * (i === 1 ? -1 : 1), logicalH * 0.66);
      ctx.lineTo(bx - 165 + sway * (i === 1 ? -1 : 1), logicalH * 0.66);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Atmospheric Horizon Depth Haze Band (aerial perspective separating distant scenery from the track)
  ctx.save();
  const hazeTop = logicalH * 0.30;
  const hazeH = logicalH * 0.44;
  const hazeGrad = ctx.createLinearGradient(0, hazeTop, 0, hazeTop + hazeH);
  let hazeRgb = "214, 232, 248";
  let hazePeak = 0.14;
  if (weather === "fog") {
    hazeRgb = "212, 226, 236";
    hazePeak = 0.36;
  } else if (weather === "storm") {
    hazeRgb = "62, 86, 118";
    hazePeak = 0.24;
  } else if (weather === "rain") {
    hazeRgb = "108, 138, 168";
    hazePeak = 0.20;
  } else if (weather === "snow") {
    hazeRgb = "216, 234, 252";
    hazePeak = 0.24;
  } else if (landscapeName === "motocross2") {
    hazeRgb = "255, 174, 112";
    hazePeak = weather === "dust" ? 0.26 : 0.18;
  } else if (landscapeName === "motocross3") {
    hazeRgb = "64, 118, 186";
    hazePeak = 0.18;
  } else if (weather === "dust") {
    hazeRgb = "242, 212, 164";
    hazePeak = 0.22;
  }
  hazeGrad.addColorStop(0, `rgba(${hazeRgb}, 0)`);
  hazeGrad.addColorStop(0.52, `rgba(${hazeRgb}, ${hazePeak.toFixed(3)})`);
  hazeGrad.addColorStop(1, `rgba(${hazeRgb}, 0)`);
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(0, hazeTop, logicalW, hazeH);
  ctx.restore();
}

function drawSpeedAndFlashbackPostFx(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  focusRider: RiderState,
  hud: HudState
): void {
  const spd = Math.abs(focusRider.vx);
  const boostIntensity = focusRider.boosting ? 1.0 : Math.max(0, Math.min(0.55, (spd - 1020) / 500));
  if (boostIntensity > 0.08 && !focusRider.ragdoll) {
    ctx.save();
    const cx = logicalW * 0.5;
    const cy = logicalH * 0.5;
    const outerR = Math.hypot(cx, cy) * 1.04;
    const innerR = Math.max(logicalW, logicalH) * 0.44;
    const numLines = 16;
    const phase = (hud.comparisonTick * 0.31) % 1;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    for (let i = 0; i < numLines; i++) {
      const ang = (i / numLines) * Math.PI * 2 + phase * 0.28;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      const r0 = innerR + ((i * 23 + hud.comparisonTick * 5) % 19) * 3.5;
      const x0 = cx + cos * r0;
      const y0 = cy + sin * r0;
      const x1 = cx + cos * outerR;
      const y1 = cy + sin * outerR;
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(125, 240, 255, 0)");
      g.addColorStop(
        1,
        focusRider.boosting
          ? `rgba(125, 240, 255, ${0.32 * boostIntensity})`
          : `rgba(255, 255, 255, ${0.2 * boostIntensity})`
      );
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Takedown Wreck kinetic golden-cyan screen-edge overcharge flash!
  const wf = hud.wreckFlashTimer || 0;
  if (wf > 0) {
    const a = Math.min(1, wf / 0.35);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const cx = logicalW * 0.5;
    const cy = logicalH * 0.5;
    const outerR = Math.hypot(cx, cy);
    const rg = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
    rg.addColorStop(0, "rgba(255, 220, 90, 0)");
    rg.addColorStop(0.72, `rgba(76, 242, 255, ${(0.18 * a).toFixed(3)})`);
    rg.addColorStop(1, `rgba(255, 196, 46, ${(0.42 * a).toFixed(3)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, logicalW, logicalH);
    ctx.restore();
  }

  // Flashback cinematic rewind pulse
  const fb = hud.flashbackFxTimer || 0;
  if (fb > 0) {
    const a = Math.min(1, fb / 0.45);
    ctx.save();
    ctx.fillStyle = `rgba(56, 210, 255, ${0.18 * a})`;
    ctx.fillRect(0, 0, logicalW, logicalH);
    ctx.fillStyle = `rgba(15, 23, 42, ${0.78 * a})`;
    ctx.beginPath();
    ctx.roundRect(logicalW * 0.5 - 110, 128, 220, 40, 999);
    ctx.fill();
    ctx.strokeStyle = `rgba(76, 242, 255, ${0.9 * a})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `18px "HyperBike", sans-serif`;
    ctx.fillStyle = `rgba(224, 252, 255, ${a})`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("◀◀  FLASHBACK", logicalW * 0.5, 149);
    ctx.restore();
  }
}

let cachedVigGrad: CanvasGradient | null = null;
let cachedVigW = 0;
let cachedVigH = 0;

function drawBroadcastVignette(ctx: CanvasRenderingContext2D, logicalW: number, logicalH: number): void {
  if (!cachedVigGrad || cachedVigW !== logicalW || cachedVigH !== logicalH) {
    const cx = logicalW * 0.5;
    const cy = logicalH * 0.5;
    const outerR = Math.hypot(cx, cy);
    const g = ctx.createRadialGradient(cx, cy, outerR * 0.62, cx, cy, outerR);
    g.addColorStop(0, "rgba(0, 0, 0, 0)");
    g.addColorStop(1, "rgba(4, 8, 18, 0.22)");
    cachedVigGrad = g;
    cachedVigW = logicalW;
    cachedVigH = logicalH;
  }
  ctx.fillStyle = cachedVigGrad;
  ctx.fillRect(0, 0, logicalW, logicalH);
}

function laneHexWithAlpha(hex: string, alpha: number): string {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16) || 0;
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  const b = n & 255;
  if (r === 0 && g === 0 && b > 200) {
    r = 56;
    g = 112;
  }
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawObstacleSprite(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  landscapeName: string,
  obsType: string,
  obsX: number,
  drawX: number,
  obsLane: number,
  texName: string,
  ox: number,
  oy: number,
  sprites: CoreSprites,
  cam: CameraState,
  logicalW: number,
  logicalH: number
): void {
  const rawTex = sprites.obstacles[texName];
  if (!rawTex) return;
  const laneIdx = Math.max(0, Math.min(4, Math.round(obsLane)));
  const laneCol = WHEEL_COLORS[laneIdx];
  const tex = getLaneObstacleSprite(rawTex, obsType, texName, laneIdx, landscapeName);
  const p = worldToScreen(drawX, groundHeight(track, obsX), obsLane * 100.0, cam, logicalW, logicalH);
  const s = 1.0 / cam.zoom;
  const w = rawTex.naturalWidth || 64;
  const h = rawTex.naturalHeight || 64;

  // Ground-contact ambient occlusion shadow beneath solid obstacles so they feel physically planted in the dirt!
  if (texName !== "Water" && texName !== "mudpit" && texName !== "OilSlick") {
    ctx.save();
    ctx.fillStyle = "rgba(10, 6, 3, 0.34)";
    ctx.beginPath();
    ctx.ellipse(p.x + (w * 0.46 - ox) * s, p.y + (h - oy - 12) * s, w * 0.46 * s, Math.max(8, 16 * s), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(s, s);
  if (texName === "mudpit") {
    // Organic wet-mud rim blend + lane-colored mud texture & rim highlight!
    ctx.fillStyle = laneHexWithAlpha(laneCol, 0.42);
    ctx.beginPath();
    ctx.ellipse(w * 0.5 - ox, h * 0.5 - oy, w * 0.58, h * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(w * 0.5 - ox, h * 0.5 - oy, w * 0.5, h * 0.46, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(tex, -ox, -oy);
    ctx.restore();
    ctx.strokeStyle = laneHexWithAlpha(laneCol, 0.78);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(w * 0.5 - ox, h * 0.5 - oy, w * 0.5, h * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.drawImage(tex, -ox, -oy);
  }
  if (texName === "OilSlick") {
    // Vivid lane-colored oil sheen + rim over the dark oil puddle so the exact hazard lane matches the bike's tire tint!
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, 98);
    g.addColorStop(0, laneHexWithAlpha(laneCol, 0.68));
    g.addColorStop(0.65, laneHexWithAlpha(laneCol, 0.46));
    g.addColorStop(1, laneHexWithAlpha(laneCol, 0.0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 98, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = laneHexWithAlpha(laneCol, 0.82);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 88, 14, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProceduralObstacle(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  obsType: string,
  obsX: number,
  drawX: number,
  obsLane: number,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number
): void {
  const s = 1.0 / cam.zoom;
  const wz = obsLane * 100.0 + 50.0;

  const laneIdx = Math.max(0, Math.min(4, Math.round(obsLane)));
  const laneCol = WHEEL_COLORS[laneIdx];

  if (obsType === "BoostPad") {
    // Slope-aligned glowing Excitebike/Trials triple-chevron overdrive pad with lane-colored outer frame!
    const p0 = worldToScreen(drawX - 55, groundHeight(track, obsX - 55), wz, cam, logicalW, logicalH);
    const p1 = worldToScreen(drawX + 55, groundHeight(track, obsX + 55), wz, cam, logicalW, logicalH);
    const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const cx = (p0.x + p1.x) * 0.5;
    const cy = (p0.y + p1.y) * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.scale(s, s);

    ctx.fillStyle = "rgba(10, 18, 32, 0.86)";
    ctx.beginPath();
    ctx.roundRect(-56, -15, 112, 30, 6);
    ctx.fill();
    ctx.strokeStyle = laneHexWithAlpha(laneCol, 0.95);
    ctx.lineWidth = 2.8;
    ctx.stroke();

    const phase = Math.floor(tick / 5) % 3;
    for (let c = 0; c < 3; c++) {
      const xOff = -32 + c * 28;
      const active = c === phase;
      ctx.strokeStyle = active ? "#ffffff" : c === (phase + 2) % 3 ? "#ffd24c" : "#38bdf8";
      ctx.lineWidth = active ? 4.5 : 3.4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(xOff - 8, -9);
      ctx.lineTo(xOff + 6, 0);
      ctx.lineTo(xOff - 8, 9);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (obsType === "Whoops") {
    // 4 sculpted Supercross rhythm washboard rollers along 240px tinted with the lane's tire color!
    ctx.save();
    for (let w = 0; w < 4; w++) {
      const wx = obsX + 30 + w * 60;
      const dx = drawX + 30 + w * 60;
      const sp = worldToScreen(dx, groundHeight(track, wx), wz, cam, logicalW, logicalH);
      const rw = 27 * s;
      const rh = 13 * s;
      // Dark trough shadow
      ctx.fillStyle = "rgba(18, 10, 4, 0.44)";
      ctx.beginPath();
      ctx.ellipse(sp.x + 5 * s, sp.y + 2 * s, rw, rh * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lane-colored sculpted mound crest
      const mg = ctx.createLinearGradient(sp.x, sp.y - rh, sp.x, sp.y + rh * 0.5);
      mg.addColorStop(0, "#ffffff");
      mg.addColorStop(0.24, laneHexWithAlpha(laneCol, 0.96));
      mg.addColorStop(0.75, laneHexWithAlpha(laneCol, 0.72));
      mg.addColorStop(1, "rgba(28, 18, 10, 0.90)");
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y - 3 * s, rw * 0.92, rh * 0.78, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(sp.x + rw * 0.92, sp.y + 3 * s);
      ctx.lineTo(sp.x - rw * 0.92, sp.y + 3 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (obsType === "CoolantGateBack" || obsType === "CoolantGateFront") {
    // True 3/4-perspective 2.5D split-depth cryo-mist archway spanning 2 lanes (bikes ride right through the portal!)
    const gyBack = groundHeight(track, obsX - 20);
    const gyFront = groundHeight(track, obsX + 20);
    const backP = worldToScreen(drawX - 20, gyBack, obsLane * 100.0 + 8.0, cam, logicalW, logicalH);
    const frontP = worldToScreen(drawX + 20, gyFront, Math.min(492, (obsLane + 2) * 100.0 - 8.0), cam, logicalW, logicalH);
    const archH = 92 * s;
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.15);

    ctx.save();
    if (obsType === "CoolantGateBack") {
      // Glowing cryo frost threshold strip painted across the 2 lanes on the ground
      ctx.strokeStyle = `rgba(56, 224, 255, ${0.42 + 0.18 * pulse})`;
      ctx.lineWidth = Math.max(4, 14 * s);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(backP.x, backP.y);
      ctx.lineTo(frontP.x, frontP.y);
      ctx.stroke();

      // Rear pylon AO base shadow + metallic cryo tower
      ctx.fillStyle = "rgba(8, 14, 26, 0.45)";
      ctx.beginPath();
      ctx.ellipse(backP.x, backP.y + 2 * s, 11 * s, 5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(3, 8.5 * s);
      ctx.beginPath();
      ctx.moveTo(backP.x, backP.y);
      ctx.lineTo(backP.x, backP.y - archH);
      ctx.stroke();

      ctx.strokeStyle = laneHexWithAlpha(laneCol, 0.92);
      ctx.lineWidth = Math.max(2, 5.0 * s);
      ctx.stroke();

      ctx.fillStyle = laneHexWithAlpha(laneCol, 0.95);
      ctx.beginPath();
      ctx.ellipse(backP.x, backP.y, 7 * s, 3.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const frontLaneCol = WHEEL_COLORS[Math.min(4, laneIdx + 1)];
      // Translucent shimmering 3/4 cryo-mist curtain between rear and front pylons
      const cg = ctx.createLinearGradient(backP.x, backP.y - archH, frontP.x, frontP.y);
      cg.addColorStop(0, `rgba(125, 249, 255, ${0.30 + 0.14 * pulse})`);
      cg.addColorStop(0.5, `rgba(56, 189, 248, ${0.24 + 0.12 * pulse})`);
      cg.addColorStop(1, "rgba(14, 165, 233, 0.08)");
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(backP.x, backP.y);
      ctx.lineTo(backP.x, backP.y - archH);
      ctx.lineTo(frontP.x, frontP.y - archH);
      ctx.lineTo(frontP.x, frontP.y);
      ctx.closePath();
      ctx.fill();

      // Overhead angled cryo-truss bridge + glowing cyan nozzle core
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = Math.max(4, 11 * s);
      ctx.beginPath();
      ctx.moveTo(backP.x, backP.y - archH);
      ctx.lineTo(frontP.x, frontP.y - archH);
      ctx.lineTo(frontP.x, frontP.y);
      ctx.stroke();

      ctx.strokeStyle = "#e0f2fe";
      ctx.lineWidth = Math.max(2.4, 6.2 * s);
      ctx.stroke();

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = Math.max(1.4, 2.8 * s);
      ctx.beginPath();
      ctx.moveTo(backP.x, backP.y - archH);
      ctx.lineTo(frontP.x, frontP.y - archH);
      ctx.stroke();

      // Front pylon lane-colored stripe & base cap
      ctx.strokeStyle = laneHexWithAlpha(frontLaneCol, 0.95);
      ctx.lineWidth = Math.max(2.2, 4.8 * s);
      ctx.beginPath();
      ctx.moveTo(frontP.x, frontP.y - archH);
      ctx.lineTo(frontP.x, frontP.y);
      ctx.stroke();

      ctx.fillStyle = laneHexWithAlpha(frontLaneCol, 0.98);
      ctx.beginPath();
      ctx.ellipse(frontP.x, frontP.y, 7.5 * s, 3.8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawWreckShockwaves(
  ctx: CanvasRenderingContext2D,
  wreckFxs: WreckFx[],
  cam: CameraState,
  camCenterX: number,
  loopLen: number,
  logicalW: number,
  logicalH: number
): void {
  const invZoom = 1.0 / cam.zoom;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  for (let i = 0; i < wreckFxs.length; i++) {
    const fx = wreckFxs[i];
    const t = Math.max(0, Math.min(1, fx.age / fx.life));
    const drawX = camCenterX + wrapDeltaX(fx.x - camCenterX, loopLen);
    const sp = worldToScreen(drawX, fx.y, fx.z, cam, logicalW, logicalH);
    if (sp.x < -160 || sp.x > logicalW + 160 || sp.y < -160 || sp.y > logicalH + 160) continue;

    const easeOut = 1 - Math.pow(1 - t, 2.4);
    const fade = 1 - t;
    const sizeMult = (fx.intense ? 1.0 : 0.68) * invZoom;

    // 1. Arcade jagged 10-point kinetic impact starburst flash on initial hit (first ~160ms)
    if (t < 0.34) {
      const st = t / 0.34;
      const starR = (26 + st * 44) * sizeMult;
      ctx.save();
      ctx.translate(sp.x, sp.y);
      ctx.rotate(fx.x * 0.01);
      ctx.globalAlpha = (1 - st) * 0.95;

      ctx.fillStyle = "#ffd24c";
      ctx.beginPath();
      const spikes = 10;
      for (let k = 0; k < spikes * 2; k++) {
        const ang = (k / (spikes * 2)) * Math.PI * 2;
        const rad = k % 2 === 0 ? starR * (k % 4 === 0 ? 1.22 : 0.92) : starR * 0.36;
        if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(0, 0, starR * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Outer golden-orange sonic boom ring
    const outerR = (16 + easeOut * 124) * sizeMult;
    ctx.globalAlpha = fade * 0.9;
    ctx.strokeStyle = "#ffb703";
    ctx.lineWidth = Math.max(1.2, (6.5 - easeOut * 5.0) * sizeMult);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, outerR, 0, Math.PI * 2);
    ctx.stroke();

    // 3. Inner electric-cyan 100%-Turbo energy siphon ring
    const innerR = (10 + easeOut * 88) * sizeMult;
    ctx.globalAlpha = fade * 0.85;
    ctx.strokeStyle = "#4cf2ff";
    ctx.lineWidth = Math.max(1.0, (4.5 - easeOut * 3.2) * sizeMult);
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, innerR, 0, Math.PI * 2);
    ctx.stroke();

    // 4. High-velocity radial kinetic slash streaks
    ctx.globalAlpha = fade * 0.88;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1.2, 2.4 * sizeMult);
    ctx.lineCap = "round";
    ctx.beginPath();
    for (let s = 0; s < 10; s++) {
      const ang = (s / 10) * Math.PI * 2 + 0.18;
      const r0 = (20 + easeOut * 62) * sizeMult;
      const r1 = r0 + (18 + (s % 3) * 10) * (1 - t * 0.5) * sizeMult;
      ctx.moveTo(sp.x + Math.cos(ang) * r0, sp.y + Math.sin(ang) * r0);
      ctx.lineTo(sp.x + Math.cos(ang) * r1, sp.y + Math.sin(ang) * r1);
    }
    ctx.stroke();
  }

  ctx.restore();
}

function drawFloatingPopups(
  ctx: CanvasRenderingContext2D,
  popups: FloatingPopup[],
  cam: CameraState,
  camCenterX: number,
  loopLen: number,
  logicalW: number,
  logicalH: number
): void {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (let i = 0; i < popups.length; i++) {
    const pop = popups[i];
    const t = Math.max(0, Math.min(1, pop.age / pop.life));
    const alpha = t < 0.2 ? t / 0.2 : 1.0 - (t - 0.2) / 0.8;
    const drawX = camCenterX + wrapDeltaX(pop.x - camCenterX, loopLen);
    const sp = worldToScreen(drawX, pop.y - t * 62.0, pop.z, cam, logicalW, logicalH);
    const scale = 1.0 + (t < 0.15 ? (0.15 - t) * 1.4 : 0);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.translate(sp.x, sp.y);
    ctx.scale(scale, scale);
    ctx.font = `16px "HyperBike", sans-serif`;
    ctx.lineWidth = 3.6;
    ctx.strokeStyle = "rgba(8, 14, 24, 0.88)";
    ctx.strokeText(pop.text, 0, 0);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

// Single-path batched parallax rain curtain (0=distant sky rain, 1=midground rain, 2=close camera bokeh rain)
function drawRainCurtainLayer(
  ctx: CanvasRenderingContext2D,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  layer: 0 | 1 | 2,
  isStorm: boolean
): void {
  const counts = isStorm ? [75, 110, 48] : [52, 82, 34];
  const speeds = isStorm ? [18, 28, 42] : [14, 22, 34];
  const lengths = isStorm ? [20, 34, 54] : [16, 26, 42];
  const widths = [1.0, 1.35, 2.0];
  const alphas = isStorm ? [0.22, 0.36, 0.44] : [0.16, 0.28, 0.34];
  const windSlant = (isStorm ? -0.34 : -0.22); // wind blowing rain diagonally across the track

  const n = counts[layer];
  const spd = speeds[layer];
  const len = lengths[layer];
  const dx = len * windSlant;
  const parallax = layer === 0 ? 0.35 : layer === 1 ? 0.75 : 1.18;

  ctx.save();
  ctx.strokeStyle = layer === 2 ? `rgba(218, 242, 255, ${alphas[layer]})` : `rgba(182, 222, 252, ${alphas[layer]})`;
  ctx.lineWidth = widths[layer];
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h1 = ((i * 73856093) >>> 0) % 10000;
    const h2 = ((i * 19349663 + 12345) >>> 0) % 10000;
    const phaseY = h2 + tick * spd * (0.9 + (i % 5) * 0.06);
    const sy = fposmod(phaseY, logicalH + len * 2) - len;
    const driftX = phaseY * windSlant;
    const sx = fposmod(h1 * 0.37 - cam.bgX * parallax + driftX, logicalW + 80) - 40;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dx, sy + len);
  }
  ctx.stroke();
  ctx.restore();
}

// Single-path batched parallax snow curtain (0=distant tiny flakes, 1=mid fluttering flakes, 2=close soft bokeh flakes)
function drawSnowCurtainLayer(
  ctx: CanvasRenderingContext2D,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  layer: 0 | 1 | 2
): void {
  const counts = [68, 56, 26];
  const fallSpeeds = [1.4, 2.5, 4.1];
  const windSpeeds = [-1.1, -2.2, -3.6];
  const radii = [1.4, 2.3, 4.0];
  const alphas = [0.42, 0.68, 0.50];
  const parallax = layer === 0 ? 0.25 : layer === 1 ? 0.65 : 1.15;

  const n = counts[layer];
  const fy = fallSpeeds[layer];
  const wx = windSpeeds[layer];
  const baseR = radii[layer];

  ctx.save();
  ctx.fillStyle = `rgba(240, 248, 255, ${alphas[layer]})`;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const h1 = ((i * 73856093) >>> 0) % 10000;
    const h2 = ((i * 19349663 + 4242) >>> 0) % 10000;
    const sway = Math.sin(tick * 0.032 + i * 1.37) * (8 + layer * 6);
    const sy = fposmod(h2 * 0.21 + tick * fy * (0.85 + (i % 5) * 0.07), logicalH + 30) - 15;
    const sx = fposmod(h1 * 0.37 - cam.bgX * parallax + tick * wx + sway, logicalW + 40) - 20;
    const r = baseR * (0.75 + (i % 4) * 0.16);
    ctx.moveTo(sx + r, sy);
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}

// Rolling translucent mist / fog banks (background valley layer or foreground camera-skimming layer)
function drawFogBankLayer(
  ctx: CanvasRenderingContext2D,
  atlas: NonNullable<CoreSprites["atlas"]>,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  isBackground: boolean
): void {
  const reg = atlas.windMistCloud;
  ctx.save();
  const count = isBackground ? 8 : 9;
  for (let i = 0; i < count; i++) {
    const seed = i * 173.9 + (isBackground ? 11.3 : 97.1);
    const dw = (isBackground ? 380 : 340) + (i % 3) * 120;
    const dh = dw * 0.44;
    const speed = isBackground ? 0.45 + (i % 3) * 0.2 : 1.15 + (i % 3) * 0.45;
    const parallax = isBackground ? 0.18 + (i % 3) * 0.08 : 0.55 + (i % 3) * 0.22;
    const sx = fposmod(seed * 37.3 - cam.bgX * parallax - tick * speed, logicalW + dw) - dw * 0.5;
    const sy = isBackground
      ? logicalH * (0.34 + (i % 4) * 0.10) + Math.sin(tick * 0.012 + i) * 12
      : logicalH * (0.48 + (i % 4) * 0.13) + Math.cos(tick * 0.016 + i) * 16;
    ctx.globalAlpha = isBackground ? 0.30 : 0.24;
    ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, sx - dw * 0.5, sy - dh * 0.5, dw, dh);
  }
  ctx.restore();
}

// Subtle camera-lens raindrop beads near top & side viewport edges during RAIN / STORM
function drawLensRaindrops(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  tick: number,
  isStorm: boolean
): void {
  const count = isStorm ? 14 : 8;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const period = 160 + (i % 5) * 45;
    const phase = (tick + i * 53) % period;
    const life = phase / period;
    const cycle = Math.floor((tick + i * 53) / period);
    const h = Math.imul((i * 19349663) ^ (cycle * 83492791), 2654435761) >>> 0;
    // Place drops near viewport edges so the center gameplay stays crystal clear
    const edgeBand = i % 3;
    const x =
      edgeBand === 0
        ? (h % Math.max(40, Math.floor(logicalW * 0.18)))
        : edgeBand === 1
          ? logicalW - (h % Math.max(40, Math.floor(logicalW * 0.18)))
          : logicalW * 0.15 + (h % Math.max(40, Math.floor(logicalW * 0.70)));
    const baseY =
      edgeBand === 2
        ? (h >>> 10) % Math.max(30, Math.floor(logicalH * 0.22))
        : (h >>> 10) % Math.max(40, Math.floor(logicalH * 0.78));
    const slideY = baseY + life * life * (isStorm ? 46 : 26);
    const r = (isStorm ? 3.2 : 2.6) + (i % 3) * 1.1;
    const alpha = Math.sin(life * Math.PI) * (isStorm ? 0.34 : 0.24);
    if (alpha < 0.02) continue;

    ctx.fillStyle = `rgba(210, 236, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(x, slideY, r * 0.85, r * 1.25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlight dot on each droplet
    ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 1.35).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x - r * 0.25, slideY - r * 0.35, r * 0.28, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Subtle cinematic atmospheric edge vignette tuned per weather & biome
function drawAtmosphericVignette(
  ctx: CanvasRenderingContext2D,
  landscapeName: string,
  logicalW: number,
  logicalH: number,
  weather: WeatherType
): void {
  const cx = logicalW * 0.5;
  const cy = logicalH * 0.5;
  const innerR = Math.min(logicalW, logicalH) * 0.42;
  const outerR = Math.hypot(cx, cy) * 1.05;
  let edgeColor = "rgba(8, 12, 22, 0.22)";
  if (weather === "storm") edgeColor = "rgba(4, 10, 24, 0.44)";
  else if (weather === "rain") edgeColor = "rgba(8, 16, 32, 0.32)";
  else if (weather === "fog") edgeColor = "rgba(182, 202, 216, 0.28)";
  else if (weather === "snow") edgeColor = "rgba(180, 214, 245, 0.24)";
  else if (weather === "dust") edgeColor = landscapeName === "motocross2" ? "rgba(82, 34, 10, 0.28)" : "rgba(64, 44, 20, 0.22)";
  else if (landscapeName === "motocross3") edgeColor = "rgba(4, 8, 20, 0.34)";

  ctx.save();
  const vig = ctx.createRadialGradient(cx, cy, innerR, cx, cy, outerR);
  vig.addColorStop(0, "rgba(0, 0, 0, 0)");
  vig.addColorStop(1, edgeColor);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, logicalW, logicalH);
  ctx.restore();
}

// Ground-level track weather FX: raindrop puddle splash ripples, low-drifting track dust, ground fog, or blowing snow!
function drawTrackSurfaceWeatherFx(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  sprites: CoreSprites,
  cam: CameraState,
  viewLeft: number,
  viewRight: number,
  logicalW: number,
  logicalH: number,
  tick: number,
  weather: WeatherType
): void {
  const atlas = sprites.atlas;
  if (!atlas) return;
  const invZoom = 1.0 / cam.zoom;

  if (weather === "rain" || weather === "storm") {
    const isStorm = weather === "storm";
    const splashCount = isStorm ? 46 : 30;
    const span = Math.max(800, viewRight - viewLeft);
    const cell = 170;
    const baseBucket = Math.floor(viewLeft / cell);
    const numBuckets = Math.min(splashCount, Math.ceil(span / cell) + 2);
    const reg = atlas.rainSplash;

    ctx.save();
    for (let b = 0; b < numBuckets * 2; b++) {
      const worldSlot = baseBucket + Math.floor(b * 0.5);
      const sub = b & 1;
      const hash = Math.imul(worldSlot * 374761393 + sub * 668265263, 1274126177) >>> 0;
      const period = 18 + (hash % 14);
      const localTick = (tick + (hash % 97)) % period;
      if (localTick > 11) continue; // brief crisp splash burst, then new spot next cycle
      const cycleIdx = Math.floor((tick + (hash % 97)) / period);
      const h2 = Math.imul(hash ^ (cycleIdx * 2246822519), 3266489917) >>> 0;

      const wx = worldSlot * cell + (h2 % cell);
      if (wx < viewLeft - 40 || wx > viewRight + 40) continue;
      const wz = ((h2 >>> 8) % 460) + 20;
      const gy = groundHeight(track, wx);
      const sp = worldToScreen(wx, gy, wz, cam, logicalW, logicalH);
      if (sp.x < -30 || sp.x > logicalW + 30 || sp.y < -30 || sp.y > logicalH + 30) continue;

      const frac = localTick / 11.0;
      const scale = (0.55 + frac * 0.85) * invZoom;
      ctx.globalAlpha = (1.0 - frac) * (isStorm ? 0.84 : 0.66);
      const dw = reg.sw * scale;
      const dh = reg.sh * scale;
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, sp.x - dw * 0.5, sp.y - dh * 0.68, dw, dh);
    }
    ctx.restore();
  } else if (weather === "dust" || weather === "fog" || weather === "snow") {
    // Low-skimming sunlit dust ribbons, ground-hugging fog wisps, or blowing snow spindrift!
    const reg = weather === "dust" ? atlas.windDustCloud : atlas.windMistCloud;
    const span = Math.max(900, viewRight - viewLeft);
    const step = weather === "fog" ? 280 : 320;
    const firstSlot = Math.floor((viewLeft - 200) / step);
    const count = Math.min(11, Math.ceil((span + 400) / step));
    ctx.save();
    for (let i = 0; i < count; i++) {
      const slot = firstSlot + i;
      const h = Math.imul(slot * 2654435761, 2246822519) >>> 0;
      const driftSpd = weather === "fog" ? 0.9 + (h % 3) * 0.25 : 2.6 + (h % 4) * 0.55;
      const drift = (tick * driftSpd) % step;
      const wx = slot * step + drift;
      const wz = (h % 420) + 40;
      const gy = groundHeight(track, wx) - 10 - ((h >>> 7) % 18);
      const sp = worldToScreen(wx, gy, wz, cam, logicalW, logicalH);
      const dw = (weather === "fog" ? 230 + (h % 90) : 170 + (h % 70)) * invZoom;
      const dh = dw * 0.42;
      ctx.globalAlpha =
        weather === "fog"
          ? 0.28 + 0.08 * Math.sin(tick * 0.025 + slot)
          : weather === "snow"
            ? 0.18 + 0.08 * Math.sin(tick * 0.035 + slot)
            : 0.26 + 0.10 * Math.sin(tick * 0.04 + slot);
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, sp.x - dw * 0.5, sp.y - dh * 0.5, dw, dh);
    }
    ctx.restore();
  }
}

// Foreground atmospheric weather FX: rain/storm + lens drops, rolling fog, swirling snow, dust gusts, bokeh motes & vignette!
function drawEnvironmentalWeatherFx(
  ctx: CanvasRenderingContext2D,
  landscapeName: string,
  sprites: CoreSprites,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  weather: WeatherType,
  lightningAlpha: number
): void {
  const atlas = sprites.atlas;

  if (weather === "rain" || weather === "storm") {
    const isStorm = weather === "storm";
    // Mid-ground + close-camera driving rain streaks
    drawRainCurtainLayer(ctx, cam, logicalW, logicalH, tick, 1, isStorm);
    drawRainCurtainLayer(ctx, cam, logicalW, logicalH, tick, 2, isStorm);

    // Rolling storm mist wisps near ground & horizon
    if (atlas) {
      const reg = atlas.windMistCloud;
      ctx.save();
      const mistCount = isStorm ? 8 : 5;
      for (let i = 0; i < mistCount; i++) {
        const seed = i * 197.3;
        const dw = 280 + (i % 3) * 90;
        const dh = dw * 0.46;
        const sx = fposmod(seed * 31.7 - cam.bgX * (0.45 + (i % 3) * 0.22) - tick * (2.2 + (i % 4) * 0.8), logicalW + dw) - dw * 0.5;
        const sy = logicalH * (0.42 + (i % 4) * 0.12) + Math.sin(tick * 0.02 + i) * 16;
        ctx.globalAlpha = isStorm ? 0.28 : 0.18;
        ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, sx - dw * 0.5, sy - dh * 0.5, dw, dh);
      }
      ctx.restore();
    }

    // Subtle glistening lens raindrops near viewport edges
    drawLensRaindrops(ctx, logicalW, logicalH, tick, isStorm);

    if (lightningAlpha > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(225, 244, 255, ${(lightningAlpha * 0.24).toFixed(3)})`;
      ctx.fillRect(0, 0, logicalW, logicalH);
      ctx.restore();
    }
    drawAtmosphericVignette(ctx, landscapeName, logicalW, logicalH, weather);
    return;
  }

  if (weather === "snow") {
    drawSnowCurtainLayer(ctx, cam, logicalW, logicalH, tick, 1);
    drawSnowCurtainLayer(ctx, cam, logicalW, logicalH, tick, 2);
    drawAtmosphericVignette(ctx, landscapeName, logicalW, logicalH, weather);
    return;
  }

  if (weather === "fog") {
    if (atlas) {
      drawFogBankLayer(ctx, atlas, cam, logicalW, logicalH, tick, false);
    }
    drawAtmosphericVignette(ctx, landscapeName, logicalW, logicalH, weather);
    return;
  }

  // DUST or CLEAR atmospheric motes & windblown dust gusts
  if (weather === "dust" && atlas) {
    const reg = atlas.windDustCloud;
    ctx.save();
    for (let i = 0; i < 8; i++) {
      const seed = i * 151.7;
      const dw = 270 + (i % 3) * 95;
      const dh = dw * 0.46;
      const sx = fposmod(seed * 29.1 - cam.bgX * (0.55 + (i % 3) * 0.25) - tick * (3.6 + (i % 3) * 1.1), logicalW + dw) - dw * 0.5;
      const sy = logicalH * (0.36 + (i % 4) * 0.13) + Math.sin(tick * 0.025 + seed) * 18;
      ctx.globalAlpha = landscapeName === "motocross2" ? 0.36 : 0.26;
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, sx - dw * 0.5, sy - dh * 0.5, dw, dh);
    }
    ctx.restore();
  }

  ctx.save();
  const col =
    landscapeName === "motocross1"
      ? "rgba(255, 242, 200, 0.50)"
      : landscapeName === "motocross2"
        ? "rgba(255, 186, 120, 0.54)"
        : "rgba(180, 230, 255, 0.40)";
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.35;
  ctx.lineCap = "round";
  const t = tick * 0.016;
  const moteCount = weather === "dust" ? 48 : 28;
  ctx.beginPath();
  for (let i = 0; i < moteCount; i++) {
    const seed = i * 97.31;
    const windSpeed = weather === "dust" ? 5.4 + (i % 4) * 1.6 : 0.65;
    const px = fposmod(seed * 19.7 - cam.bgX * (0.3 + (i % 4) * 0.15) - tick * windSpeed + Math.sin(t + seed) * 18, logicalW);
    const py = fposmod(seed * 13.1 + Math.cos(t * 0.9 + seed) * 18 + (weather === "dust" ? tick * 0.45 : 0), logicalH * 0.86);
    if (weather === "dust") {
      // Wind-whipped airborne sand/dust streaks
      const streak = 6 + (i % 4) * 3.8;
      ctx.moveTo(px, py);
      ctx.lineTo(px + streak, py - 1.2);
    } else {
      const r = 1.4 + (i % 3) * 0.9;
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
  }
  if (weather === "dust") ctx.stroke();
  else ctx.fill();
  ctx.restore();

  drawAtmosphericVignette(ctx, landscapeName, logicalW, logicalH, weather);
}

function drawEnergizer(
  ctx: CanvasRenderingContext2D,
  track: TrackData,
  obsX: number,
  drawX: number,
  obsLane: number,
  cam: CameraState,
  logicalW: number,
  logicalH: number
): void {
  const p = worldToScreen(drawX, groundHeight(track, obsX), obsLane * 100.0 + 50.0, cam, logicalW, logicalH);
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008 + obsX * 0.01);
  const r = (14.5 + pulse * 2.0) / cam.zoom;
  const cy = p.y - (18.0 + pulse * 3.0) / cam.zoom;
  ctx.save();
  // Soft holographic cyan aura
  const haloR = r * 2.1;
  const rg = ctx.createRadialGradient(p.x, cy, r * 0.3, p.x, cy, haloR);
  rg.addColorStop(0, "rgba(130, 255, 245, 0.72)");
  rg.addColorStop(0.55, "rgba(56, 224, 255, 0.25)");
  rg.addColorStop(1, "rgba(14, 165, 233, 0)");
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(p.x, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#61f3e4";
  ctx.beginPath();
  ctx.arc(p.x, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const eLaneCol = WHEEL_COLORS[Math.max(0, Math.min(4, Math.round(obsLane)))];
  ctx.strokeStyle = laneHexWithAlpha(eLaneCol, 0.95);
  ctx.lineWidth = Math.max(1.8, 2.8 / cam.zoom);
  ctx.stroke();

  const fsize = Math.max(10, Math.trunc(18.0 / cam.zoom));
  ctx.font = `bold ${fsize}px "HyperBike", sans-serif`;
  ctx.fillStyle = "#042f2e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("+", p.x, cy + 0.5);
  ctx.restore();
}

// "This is you" indicator: pulsing ground ring + soft glow behind the bike (back pass), bobbing YOU arrow above the head (front pass)
function drawPlayerHalo(
  ctx: CanvasRenderingContext2D,
  r: RiderState,
  shiftX: number,
  track: TrackData,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  tick: number,
  spectating: boolean,
  frontPass: boolean
): void {
  const wz = r.lanePos * 100.0 + 50.0;
  const chest = r.ragdoll ? r.ragdollParts["Chest"] : undefined;
  const bx = (chest ? chest.x : r.x) + shiftX;
  const by = chest ? chest.y : r.y;
  const headY = r.ragdoll && r.ragdollParts["Head"] ? r.ragdollParts["Head"].y : r.headY;
  const z = cam.zoom;
  const pulse = 0.5 + 0.5 * Math.sin(tick * 0.12);
  const main = spectating ? "rgba(255, 255, 255," : "rgba(97, 243, 228,";
  const accent = spectating ? "rgba(220, 230, 245," : "rgba(255, 210, 76,";

  ctx.save();
  if (!frontPass) {
    // 1. Soft additive aura behind the bike
    const c = worldToScreen(bx, by - 8, wz, cam, logicalW, logicalH);
    const auraR = (74 + pulse * 10) / z;
    ctx.globalCompositeOperation = "lighter";
    const rg = ctx.createRadialGradient(c.x, c.y, auraR * 0.15, c.x, c.y, auraR);
    rg.addColorStop(0, `${main} ${(0.34 + pulse * 0.1).toFixed(3)})`);
    rg.addColorStop(0.55, `${main} 0.12)`);
    rg.addColorStop(1, `${main} 0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(c.x, c.y, auraR, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";

    // 2. Pulsing ground ring under the tires (stays on the dirt during jumps so you can see your landing spot)
    const g = worldToScreen(bx, groundHeight(track, bx - shiftX) - 1.0, wz, cam, logicalW, logicalH);
    const alt = Math.max(0, groundHeight(track, bx - shiftX) - (by + 38.0));
    const ringA = Math.max(0.35, 1.0 - alt * 0.002);
    const rx = (58 + pulse * 6) / z;
    const ry = (14 + pulse * 1.5) / z;
    ctx.lineWidth = Math.max(2.5, 6 / z);
    ctx.strokeStyle = `${main} ${(0.95 * ringA).toFixed(3)})`;
    ctx.shadowColor = spectating ? "#ffffff" : "#61f3e4";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, 2 / z);
    ctx.strokeStyle = `${accent} ${(0.7 * ringA).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(g.x, g.y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // 3. Bobbing "YOU" arrow above the nameplate
    const bob = Math.sin(tick * 0.15) * 5;
    const a = worldToScreen(bx, headY - 96 - (r.hasCrown ? 14 : 0), wz, cam, logicalW, logicalH);
    const s = Math.max(0.85, 1.0 / z);
    const ax = a.x;
    const ay = a.y + bob * s;
    ctx.translate(ax, ay);
    ctx.scale(s, s);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-13, -10);
    ctx.lineTo(13, -10);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fillStyle = spectating ? "#e2e8f0" : "#61f3e4";
    ctx.strokeStyle = "rgba(8, 14, 24, 0.9)";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
    ctx.font = `13px "HyperBike", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.lineWidth = 3.5;
    const label = spectating ? "WATCHING" : "YOU";
    ctx.strokeText(label, 0, -15);
    ctx.fillStyle = spectating ? "#ffffff" : "#ffd24c";
    ctx.fillText(label, 0, -15);
  }
  ctx.restore();
}

// Exact port of game.gd::_draw_rider() (all 15 parts + overlays + lane wheel colors + mirrored reflection shadow!)
function drawRider(
  ctx: CanvasRenderingContext2D,
  baseScale: number,
  r: RiderState,
  shiftX: number,
  track: TrackData,
  sprites: CoreSprites,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  shadow: boolean,
  showTurboFlare: boolean,
  tick: number
): void {
  const artScale = SCALE / cam.zoom;
  const scaleX = artScale;
  const scaleY = shadow ? -artScale : artScale;
  const wz = r.lanePos * 100.0 + 50.0;
  const laneIdx = Math.max(0, Math.min(4, Math.trunc(wz / 100.0)));
  const wheelTint = WHEEL_COLORS[laneIdx];

  const activePose: PoseMap = r.ridingPose || sprites.basePose;
  const cos = Math.cos(r.angle);
  const sin = Math.sin(r.angle);
  const riderRefY = r.y - BODY_OFFSET.y * SCALE; // r.y + 45.0

  if (!shadow && !r.ragdoll && (r.boosting || showTurboFlare)) {
    ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
    const rearPos = worldToScreen(r.wheels[0].x + shiftX, r.wheels[0].y, wz, cam, logicalW, logicalH);
    if (r.boosting) {
      // Blazing blue-white-gold exhaust afterburner jet flame!
      const flick = 0.8 + 0.4 * Math.sin(tick * 0.75 + r.id);
      const flameLen = (44 * flick) / cam.zoom;
      const flameW = (11 * flick) / cam.zoom;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(rearPos.x - 6 / cam.zoom, rearPos.y - 9 / cam.zoom);
      ctx.rotate(r.angle);
      const fg = ctx.createLinearGradient(0, 0, -flameLen, 0);
      fg.addColorStop(0, "rgba(255, 255, 255, 0.96)");
      fg.addColorStop(0.32, "rgba(96, 238, 255, 0.88)");
      fg.addColorStop(0.72, "rgba(255, 168, 38, 0.55)");
      fg.addColorStop(1, "rgba(255, 80, 10, 0)");
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(0, -flameW * 0.55);
      ctx.lineTo(-flameLen, 0);
      ctx.lineTo(0, flameW * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (showTurboFlare) {
      const pulse = 0.5 + 0.5 * Math.sin(tick * 0.22);
      const rg = ctx.createRadialGradient(rearPos.x, rearPos.y - 6 / cam.zoom, 2, rearPos.x, rearPos.y - 6 / cam.zoom, (24 + pulse * 14) / cam.zoom);
      rg.addColorStop(0, `rgba(140, 252, 255, ${0.55 + 0.3 * pulse})`);
      rg.addColorStop(1, "rgba(56, 224, 255, 0)");
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(rearPos.x, rearPos.y - 6 / cam.zoom, (24 + pulse * 14) / cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // GPU ImageBitmap Atlas fast path (zero <256x256 CPU-canvas uploads, zero getTransform() DOMMatrix allocations!)
  const atlas = sprites.atlas;
  if (!r.ragdoll && !r.ridingPose && atlas) {
    const drawScale = (SCALE / BAKED_MOUNT_SCALE / cam.zoom) * baseScale;
    const m = baseScale;

    if (shadow) {
      // Grounded dark elliptical contact shadow directly beneath the tires (shrinks & softens with jump altitude!)
      const gY = groundHeight(track, r.x);
      const alt = Math.max(0, gY - (r.y + 38.0));
      const contactAlpha = Math.max(0, 0.36 - alt * 0.0014);
      if (contactAlpha > 0.03) {
        const csp = worldToScreen(r.x + shiftX, gY - 2.0, wz, cam, logicalW, logicalH);
        const rx = Math.max(12, (46 - alt * 0.08) / cam.zoom);
        const ry = Math.max(3, (9 - alt * 0.015) / cam.zoom);
        ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
        ctx.fillStyle = `rgba(8, 5, 2, ${contactAlpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(csp.x, csp.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const reg = atlas.shadowRig;
      const bx = r.x + shiftX;
      const by = gY - (r.y - riderRefY) - 15.0;
      const brot = -r.angle;
      const bsp = worldToScreen(bx, by, wz, cam, logicalW, logicalH);
      const cr = Math.cos(brot) * drawScale;
      const sr = Math.sin(brot) * drawScale;
      ctx.setTransform(cr, sr, sr, -cr, bsp.x * m, bsp.y * m);
      ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, -reg.ax, -reg.ay, reg.sw, reg.sh);
      if (r.hasCrown) {
        drawHeadAttachedCrown(ctx, baseScale, r, shiftX, track, sprites, cam, logicalW, logicalH, true, tick);
      }
      return;
    }

    const bCount = atlas.backWheelsByBike ? atlas.backWheelsByBike.length : 0;
    const bIdx = bCount > 0 ? (((r.bikeSkin || 0) % bCount) + bCount) % bCount : 0;

    for (let wi = 0; wi < 2; wi++) {
      const wBody = r.wheels[wi];
      const wReg =
        bCount > 0
          ? wi === 0
            ? atlas.backWheelsByBike[bIdx][laneIdx]
            : atlas.frontWheelsByBike[bIdx][laneIdx]
          : wi === 0
            ? atlas.backWheels[laneIdx]
            : atlas.frontWheels[laneIdx];
      const wsp = worldToScreen(wBody.x + shiftX, wBody.y, wz, cam, logicalW, logicalH);
      const cw = Math.cos(wBody.angle) * drawScale;
      const sw = Math.sin(wBody.angle) * drawScale;
      ctx.setTransform(cw, sw, -sw, cw, wsp.x * m, wsp.y * m);
      ctx.drawImage(atlas.image, wReg.sx, wReg.sy, wReg.sw, wReg.sh, -wReg.ax, -wReg.ay, wReg.sw, wReg.sh);
    }

    const rigReg = getAtlasRigRegion(atlas, r.driverSkin || 0, bIdx, r.tintColor);
    const bsp = worldToScreen(r.x + shiftX, r.y, wz, cam, logicalW, logicalH);
    const cb = Math.cos(r.angle) * drawScale;
    const sb = Math.sin(r.angle) * drawScale;
    ctx.setTransform(cb, sb, -sb, cb, bsp.x * m, bsp.y * m);
    ctx.drawImage(atlas.image, rigReg.sx, rigReg.sy, rigReg.sw, rigReg.sh, -rigReg.ax, -rigReg.ay, rigReg.sw, rigReg.sh);
    if (r.hasCrown) {
      drawHeadAttachedCrown(ctx, baseScale, r, shiftX, track, sprites, cam, logicalW, logicalH, false, tick);
    }
    return;
  }

  ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
  const skin =
    sprites.driverSkins && sprites.driverSkins.length > 0
      ? sprites.driverSkins[((r.driverSkin || 0) % sprites.driverSkins.length + sprites.driverSkins.length) % sprites.driverSkins.length]
      : null;
  const bike =
    sprites.bikeSkins && sprites.bikeSkins.length > 0
      ? sprites.bikeSkins[((r.bikeSkin || 0) % sprites.bikeSkins.length + sprites.bikeSkins.length) % sprites.bikeSkins.length]
      : null;

  for (let i = 0; i < BIKE_SPRITE_ORDER.length; i++) {
    const name = BIKE_SPRITE_ORDER[i];
    let tex: HTMLImageElement | undefined;
    let overlay: HTMLImageElement | null = null;
    if (name === "Body") {
      tex = bike?.body || sprites.parts["Body"];
      overlay = bike ? bike.bodyOverlay : sprites.overlays["Body"] || null;
    } else if (name === "BackWheel") {
      tex = bike?.wheelRear || sprites.parts["BackWheel"];
    } else if (name === "FrontWheel") {
      tex = bike?.wheelFront || sprites.parts["FrontWheel"];
    } else {
      tex = skin?.parts[name] || sprites.parts[name];
      overlay = skin ? skin.overlays[name] || null : sprites.overlays[name] || null;
    }
    if (!tex) continue;

    let rawCx: number;
    let cy: number;
    let rot: number;

    if (name === "Body") {
      rawCx = r.x;
      cy = r.y;
      rot = r.angle;
    } else if (name === "BackWheel") {
      rawCx = r.wheels[0].x;
      cy = r.wheels[0].y;
      rot = r.wheels[0].angle;
    } else if (name === "FrontWheel") {
      rawCx = r.wheels[1].x;
      cy = r.wheels[1].y;
      rot = r.wheels[1].angle;
    } else if (r.ragdoll && r.ragdollParts[name]) {
      const rp = r.ragdollParts[name];
      rawCx = rp.x;
      cy = rp.y;
      rot = rp.angle;
    } else {
      const off = getPartLocalOffset(activePose, name);
      rawCx = r.x + off.ox * cos - off.oy * sin;
      cy = r.y + off.ox * sin + off.oy * cos;
      rot = r.angle + off.angle;
    }

    if (shadow) {
      cy = groundHeight(track, rawCx) - (cy - riderRefY) - 15.0;
      rot = -rot;
    }

    const sp = worldToScreen(rawCx + shiftX, cy, wz, cam, logicalW, logicalH);
    const w = tex.naturalWidth;
    const h = tex.naturalHeight;

    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(rot);
    ctx.scale(scaleX, scaleY);

    if (shadow) {
      const shCanvas = getShadowSprite(tex);
      ctx.drawImage(shCanvas, -w * 0.5, -h * 0.5);
    } else if (name === "BackWheel" || name === "FrontWheel") {
      const tintedWheel = getModulatedSprite(tex, wheelTint);
      ctx.drawImage(tintedWheel, -w * 0.5, -h * 0.5);
    } else {
      ctx.drawImage(tex, -w * 0.5, -h * 0.5);
      if (overlay) {
        const tintedOverlay = getModulatedSprite(overlay, r.tintColor);
        ctx.drawImage(tintedOverlay, -w * 0.5, -h * 0.5);
      }
    }

    ctx.restore();
  }

  if (r.hasCrown) {
    drawHeadAttachedCrown(ctx, baseScale, r, shiftX, track, sprites, cam, logicalW, logicalH, shadow, tick);
  }
}

// Rigidly attaches the Server Champion Crown to the rider's Head across normal riding, mid-air stunts, and 12-part ragdolls!
function drawHeadAttachedCrown(
  ctx: CanvasRenderingContext2D,
  baseScale: number,
  r: RiderState,
  shiftX: number,
  track: TrackData,
  sprites: CoreSprites,
  cam: CameraState,
  logicalW: number,
  logicalH: number,
  shadow: boolean,
  tick: number
): void {
  const atlas = sprites.atlas;
  if (!atlas) return;
  const wz = r.lanePos * 100.0 + 50.0;
  const riderRefY = r.y - BODY_OFFSET.y * SCALE;

  let headWorldX: number;
  let headWorldY: number;
  let headRot: number;

  if (r.ragdoll && r.ragdollParts["Head"]) {
    const hp = r.ragdollParts["Head"];
    headWorldX = hp.x;
    headWorldY = hp.y;
    headRot = hp.angle;
  } else {
    const activePose: PoseMap = r.ridingPose || sprites.basePose;
    const off = getPartLocalOffset(activePose, "Head");
    const cosB = Math.cos(r.angle);
    const sinB = Math.sin(r.angle);
    headWorldX = r.x + off.ox * cosB - off.oy * sinB;
    headWorldY = r.y + off.ox * sinB + off.oy * cosB;
    headRot = r.angle + off.angle;
  }

  // Top dome crest of driver_head.png (72x63) in Head-local world units (-6.5 * SCALE, -25.5 * SCALE)
  const localMountX = -6.5 * SCALE;
  const localMountY = -25.5 * SCALE;
  const cosH = Math.cos(headRot);
  const sinH = Math.sin(headRot);
  const crownWorldX = headWorldX + localMountX * cosH - localMountY * sinH;
  let crownWorldY = headWorldY + localMountX * sinH + localMountY * cosH;
  let crownRot = headRot - 0.24; // aligns headband flush with the helmet shell dome

  if (shadow) {
    crownWorldY = groundHeight(track, crownWorldX) - (crownWorldY - riderRefY) - 15.0;
    crownRot = -crownRot;
  }

  const sp = worldToScreen(crownWorldX + shiftX, crownWorldY, wz, cam, logicalW, logicalH);
  const cScale = (SCALE * 1.16) / cam.zoom;
  const reg = shadow ? atlas.crownShadow : atlas.crown;

  ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);
  ctx.save();
  ctx.translate(sp.x, sp.y);

  if (!shadow) {
    // Subtle regal golden aura behind the champion's crown
    const pulse = 0.5 + 0.5 * Math.sin(tick * 0.12);
    const glowR = (17 + pulse * 4) / cam.zoom;
    const rg = ctx.createRadialGradient(0, -6 / cam.zoom, 1, 0, -6 / cam.zoom, glowR);
    rg.addColorStop(0, "rgba(255, 232, 110, 0.46)");
    rg.addColorStop(0.6, "rgba(251, 191, 36, 0.18)");
    rg.addColorStop(1, "rgba(251, 191, 36, 0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, -6 / cam.zoom, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.rotate(crownRot);
  ctx.scale(cScale, shadow ? -cScale : cScale);
  ctx.drawImage(atlas.image, reg.sx, reg.sy, reg.sw, reg.sh, -reg.ax, -reg.ay, reg.sw, reg.sh);

  // Twinkling 4-point star sparkle on the crown's center spire
  if (!shadow) {
    const twinkle = Math.max(0, Math.sin(tick * 0.16 + r.id) - 0.35) / 0.65;
    if (twinkle > 0.04) {
      ctx.save();
      ctx.translate(0, -34);
      ctx.scale(twinkle, twinkle);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(0, -7.5);
      ctx.lineTo(1.8, -1.8);
      ctx.lineTo(7.5, 0);
      ctx.lineTo(1.8, 1.8);
      ctx.lineTo(0, 7.5);
      ctx.lineTo(-1.8, 1.8);
      ctx.lineTo(-7.5, 0);
      ctx.lineTo(-1.8, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

// Single 1024x1024 GPU-accelerated atlas canvas (>= 256x256 so Chromium keeps it in GPU VRAM!)
const NP_COLS = 6;
const NP_ROWS = 42;
const NP_SLOT_W = 170;
const NP_SLOT_H = 24;
let npAtlasCanvas: HTMLCanvasElement | null = null;
let npAtlasCtx: CanvasRenderingContext2D | null = null;
let npNextSlot = 0;
const nameplateAtlasMap = new Map<string, { sx: number; sy: number; sw: number; sh: number }>();

function getAtlasNameplate(label: string, color: string): { canvas: HTMLCanvasElement; sx: number; sy: number; sw: number; sh: number } {
  if (!npAtlasCanvas || !npAtlasCtx) {
    npAtlasCanvas = document.createElement("canvas");
    npAtlasCanvas.width = 1024;
    npAtlasCanvas.height = 1024;
    npAtlasCtx = npAtlasCanvas.getContext("2d")!;
  }

  const key = `${label}|${color}`;
  const hit = nameplateAtlasMap.get(key);
  if (hit) return { canvas: npAtlasCanvas, ...hit };

  if (npNextSlot >= NP_COLS * NP_ROWS) {
    npNextSlot = 0;
    nameplateAtlasMap.clear();
    npAtlasCtx.clearRect(0, 0, 1024, 1024);
  }

  const slot = npNextSlot++;
  const sx = (slot % NP_COLS) * NP_SLOT_W;
  const sy = Math.floor(slot / NP_COLS) * NP_SLOT_H;

  const fontSpec = `14px "HyperBike", sans-serif`;
  npAtlasCtx.font = fontSpec;
  const tw = Math.min(NP_SLOT_W - 2, Math.max(18, Math.ceil(npAtlasCtx.measureText(label).width) + 12));
  const th = 22;

  npAtlasCtx.clearRect(sx, sy, NP_SLOT_W, NP_SLOT_H);
  npAtlasCtx.textAlign = "center";
  npAtlasCtx.textBaseline = "alphabetic";
  const cx = sx + tw * 0.5;
  const cy = sy + 16;

  // Crisp dark outline + subtle shadow baked into GPU atlas so every nameplate pops even over bright sand or white banners!
  npAtlasCtx.lineJoin = "round";
  npAtlasCtx.lineWidth = 3.2;
  npAtlasCtx.strokeStyle = "rgba(8, 14, 24, 0.85)";
  npAtlasCtx.strokeText(label, cx, cy);
  npAtlasCtx.fillStyle = color;
  npAtlasCtx.fillText(label, cx, cy);

  const entry = { sx, sy, sw: tw, sh: th };
  nameplateAtlasMap.set(key, entry);
  return { canvas: npAtlasCanvas, ...entry };
}

function drawRiderNames(
  ctx: CanvasRenderingContext2D,
  riders: RiderState[],
  focusRider: RiderState,
  spectating: boolean,
  nemesisId: number,
  viewLeft: number,
  viewRight: number,
  camCenterX: number,
  loopLen: number,
  cam: CameraState,
  logicalW: number,
  logicalH: number
): void {
  const scale = Math.max(10 / 14, 1.0 / cam.zoom);

  // Collect visible candidates & sort by priority (focus rider -> nemesis -> top rank -> nearest to focus)
  const candidates: Array<{ r: RiderState; sx: number; sy: number; isFocus: boolean; isNemesis: boolean; prio: number }> = [];
  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    const shiftX = wrapDeltaX(r.x - camCenterX, loopLen) - (r.x - camCenterX);
    const drawRx = r.x + shiftX;
    if (drawRx < viewLeft - 140 || drawRx > viewRight + 140) continue;

    const isFocus = r.id === focusRider.id;
    const isNemesis = r.legacyId === nemesisId;
    const headX = (r.ragdoll && r.ragdollParts["Head"] ? r.ragdollParts["Head"].x : r.headX) + shiftX;
    const headY = r.ragdoll && r.ragdollParts["Head"] ? r.ragdollParts["Head"].y : r.headY;
    // Lift nameplate slightly higher when rider wears the Server Champion Crown so crown & nameplate never touch!
    const crownLift = r.hasCrown ? 14.0 : 0.0;
    const p = worldToScreen(headX, headY - 50.0 - crownLift, r.lanePos * 100.0 + 50.0, cam, logicalW, logicalH);
    const dist = Math.abs(wrapDeltaX(r.x - focusRider.x, loopLen));
    const prio = isFocus ? -1e9 : r.hasCrown ? -2e6 : isNemesis ? -1e6 : r.rank <= 5 ? -10000 + r.rank : dist;
    candidates.push({ r, sx: p.x, sy: p.y, isFocus, isNemesis, prio });
  }
  candidates.sort((a, b) => a.prio - b.prio);

  // Lightweight screen-space AABB de-overlapper so 100 clustered bikes NEVER merge into unreadable white ribbons!
  const placed: Array<{ x0: number; y0: number; x1: number; y1: number }> = [];
  const maxLabels = 24;

  for (let i = 0; i < candidates.length && placed.length < maxLabels; i++) {
    const c = candidates[i];
    const crownPrefix = c.r.hasCrown ? "👑 " : "";
    const label = `${crownPrefix}${c.r.rank} - ${c.r.name}${c.isNemesis && !spectating ? " [NEMESIS]" : ""}`;
    const col =
      c.isNemesis && !spectating
        ? "#ff5566"
        : c.r.hasCrown
          ? "#ffd24c"
          : c.isFocus && !spectating
            ? "#61f3e4"
            : "#ffffff";
    const np = getAtlasNameplate(label, col);
    const dw = np.sw * scale;
    const dh = np.sh * scale;
    let drawY = c.sy - 16 * scale;

    if (!c.isFocus) {
      let overlaps = (yy: number) => {
        const x0 = c.sx - dw * 0.5 - 4;
        const x1 = c.sx + dw * 0.5 + 4;
        const y0 = yy - 2;
        const y1 = yy + dh + 2;
        for (let j = 0; j < placed.length; j++) {
          const b = placed[j];
          if (x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0) return true;
        }
        return false;
      };
      if (overlaps(drawY)) {
        if (!overlaps(drawY - dh - 3)) {
          drawY -= dh + 3;
        } else {
          continue;
        }
      }
    }

    if (c.isFocus && !spectating) {
      // Crisp dark-glass pill behind your own rider's random name so you NEVER lose sight of yourself in a 100-bike pack!
      const px = c.sx - dw * 0.5 - 6;
      const py = drawY - 1;
      const pw = dw + 12;
      const ph = dh + 2;
      ctx.save();
      ctx.fillStyle = "rgba(8, 16, 28, 0.72)";
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 999);
      ctx.fill();
      ctx.strokeStyle = "rgba(97, 243, 228, 0.75)";
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }

    ctx.drawImage(np.canvas, np.sx, np.sy, np.sw, np.sh, c.sx - dw * 0.5, drawY, dw, dh);
    placed.push({ x0: c.sx - dw * 0.5 - 4, y0: drawY - 2, x1: c.sx + dw * 0.5 + 4, y1: drawY + dh + 2 });
  }
}

// AAA Broadcast Motorsport HUD (minimap with elevation preview, frosted telemetry card, Skill Chain, Countdown, Nemesis)
export function drawEnhancedHud(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  track: TrackData,
  riders: RiderState[],
  focusRider: RiderState,
  hud: HudState
): void {
  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const isPortrait = Boolean(hud.isPortrait);
  const topOff = isPortrait ? (hud.hudTopOffset ?? 64) : 0;

  // 1. Track progress minimap bar with cached track elevation waveform + finish flag marker
  const barW = isPortrait
    ? Math.max(180, logicalW - 20)
    : Math.min(355, Math.max(160, logicalW - 770));
  const barH = isPortrait ? 16 : 18;
  const barX = isPortrait ? 10 : Math.max(266, (logicalW - barW) * 0.5 - 116);
  const barY = isPortrait ? topOff : 13;
  ctx.fillStyle = "rgba(10, 16, 28, 0.76)";
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 9);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 197, 255, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Subtle single-lap terrain elevation silhouette repeated across the minimap so hills/cliffs are readable at a glance!
  if (track.points.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(barX + 2, barY + 2, barW - 4, barH - 4, 6);
    ctx.clip();
    const samples = 48;
    const wave = getMinimapWaveform(track, samples);
    ctx.fillStyle = "rgba(125, 211, 252, 0.16)";
    ctx.beginPath();
    ctx.moveTo(barX + 2, barY + barH);
    for (let s = 0; s <= samples; s++) {
      const frac = s / samples;
      ctx.lineTo(barX + 2 + frac * (barW - 4), barY + barH - 3 - wave[s] * (barH - 6));
    }
    ctx.lineTo(barX + barW - 2, barY + barH);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Lap divider ticks at 1/3 and 2/3 across the 3-lap minimap
  if (track.laps > 1) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    for (let lapTick = 1; lapTick < track.laps; lapTick++) {
      const tx = barX + (lapTick / track.laps) * barW;
      ctx.fillRect(tx, barY + 2, 1.2, barH - 4);
    }
  }

  // Checkered finish strip on right end of minimap
  ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
  ctx.fillRect(barX + barW - 7, barY + 4, 2, 5);
  ctx.fillRect(barX + barW - 5, barY + 9, 2, 5);

  const totalRaceDist = Math.max(1, track.length * track.laps);
  for (let i = 0; i < riders.length; i++) {
    const r = riders[i];
    if (r.id === focusRider.id) continue;
    const dist = r.finished ? totalRaceDist : r.lap * track.length + r.x;
    const frac = Math.max(0.01, Math.min(0.985, dist / totalRaceDist));
    const isNem = !hud.spectating && r.legacyId === hud.nemesisId;
    const isLeader = r.rank === 1;
    ctx.fillStyle = isNem
      ? "rgba(242, 38, 51, 1)"
      : isLeader
        ? "#ffd24c"
        : "rgba(220, 232, 248, 0.72)";
    ctx.beginPath();
    ctx.arc(barX + frac * barW, barY + barH * 0.5, isNem || isLeader ? 3.8 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const fDist = focusRider.finished ? totalRaceDist : focusRider.lap * track.length + focusRider.x;
  const pFrac = Math.max(0.01, Math.min(0.985, fDist / totalRaceDist));
  ctx.fillStyle = "#4cf2ff";
  ctx.beginPath();
  ctx.arc(barX + pFrac * barW, barY + barH * 0.5, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 2. Top-left AAA Broadcast Telemetry Card (brought down cleanly below #top-bar & minimap in portrait!)
  const cardX = isPortrait ? 10 : 14;
  const cardY = isPortrait ? topOff + 22 : 14;
  const cardW = 246;
  const cardH = hud.draftingActive ? 124 : 106;
  ctx.fillStyle = "rgba(10, 16, 28, 0.80)";
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.25)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Cyan/red motorsport accent stripe on left edge
  ctx.fillStyle = focusRider.overheated ? "#ff4444" : focusRider.boosting ? "#4cf2ff" : "#38bdf8";
  ctx.beginPath();
  ctx.roundRect(cardX + 1, cardY + 8, 3.5, cardH - 16, 2);
  ctx.fill();

  // Live MPH readout on right (measured first so track title never overlaps it!)
  const mph = Math.round(Math.abs(focusRider.vx) * 0.088);
  const mphTxt = `${mph} MPH`;
  ctx.font = `12px "HyperBike", sans-serif`;
  const mphW = ctx.measureText(mphTxt).width;
  ctx.textAlign = "right";
  ctx.fillStyle = focusRider.boosting ? "#4cf2ff" : "#f8fafc";
  ctx.fillText(mphTxt, cardX + cardW - 10, cardY + 18);
  ctx.textAlign = "left";

  // Track Name + Difficulty / Round badge fitted strictly to the left of MPH
  ctx.font = `11px "HyperBike", sans-serif`;
  ctx.fillStyle = "#7dd3fc";
  const diffSuffix = track.difficulty ? ` [${track.difficulty}]` : ` · RD ${hud.roundNumber}`;
  const maxTitleW = Math.max(90, cardW - 30 - mphW);
  let rawBase = track.name.toUpperCase();
  let headerTxt = `${rawBase}${diffSuffix}`;
  while (rawBase.length > 5 && ctx.measureText(headerTxt).width > maxTitleW) {
    rawBase = rawBase.slice(0, -1).trimEnd();
    headerTxt = `${rawBase}…${diffSuffix}`;
  }
  ctx.fillText(headerTxt, cardX + 12, cardY + 18, maxTitleW);

  const mins = Math.floor(hud.elapsed / 60);
  const secs = (hud.elapsed % 60).toFixed(2).padStart(5, "0");
  ctx.font = `18px "HyperBike", sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(`TIME  ${String(mins).padStart(2, "0")}:${secs}`, cardX + 12, cardY + 39);

  // Transient position overtake delta badge (▲ +3 / ▼ -2)
  if (hud.rankDeltaTimer && hud.rankDeltaTimer > 0 && hud.rankDelta && hud.rankDelta !== 0) {
    const gained = hud.rankDelta > 0;
    ctx.save();
    ctx.globalAlpha = Math.min(1, hud.rankDeltaTimer / 0.5);
    ctx.textAlign = "right";
    ctx.font = `13px "HyperBike", sans-serif`;
    ctx.fillStyle = gained ? "#4cff88" : "#ff6b6b";
    ctx.fillText(`${gained ? "▲ +" : "▼ "}${hud.rankDelta}`, cardX + cardW - 10, cardY + 38);
    ctx.restore();
  }

  if (hud.lapSplitTimer > 0 && hud.bestLapTime > 0) {
    const sign = hud.lastLapSplit >= 0 ? "+" : "";
    ctx.font = `13px "HyperBike", sans-serif`;
    ctx.fillStyle = hud.lastLapSplit <= 0 ? "#4cff88" : "#ff6666";
    ctx.fillText(`LAP SPLIT  ${sign}${hud.lastLapSplit.toFixed(2)}s`, cardX + 12, cardY + 57);
  } else {
    const skinMeta = DRIVER_SKINS[((focusRider.driverSkin || 0) % DRIVER_SKINS.length + DRIVER_SKINS.length) % DRIVER_SKINS.length];
    const bikeMeta = BIKE_SKINS[((focusRider.bikeSkin || 0) % BIKE_SKINS.length + BIKE_SKINS.length) % BIKE_SKINS.length];
    const crownTag = focusRider.hasCrown ? `👑 ` : "";
    ctx.font = `12px "HyperBike", sans-serif`;
    ctx.fillStyle = focusRider.hasCrown ? "#ffd24c" : "#cbd5e1";
    ctx.fillText(`${crownTag}${focusRider.name}`, cardX + 12, cardY + 57);
    ctx.textAlign = "right";
    ctx.font = `10px "HyperBike", sans-serif`;
    ctx.fillStyle = "#93c5fd";
    ctx.fillText(`${skinMeta.badge} · ${bikeMeta.badge}`, cardX + cardW - 10, cardY + 57);
    ctx.textAlign = "left";
  }

  // Engine Heat thermal bar (shifted to x=104 so OVERHEAT! never overlaps!)
  const heatPulse = focusRider.overheated ? 0.5 + 0.5 * Math.sin(hud.comparisonTick * 0.35) : 1;
  ctx.font = `11px "HyperBike", sans-serif`;
  ctx.fillStyle = focusRider.overheated ? `rgba(255, 72, 72, ${0.65 + 0.35 * heatPulse})` : "#94a3b8";
  ctx.fillText(focusRider.overheated ? "OVERHEAT!" : "HEAT", cardX + 12, cardY + 76);

  const heatBarX = cardX + 90;
  ctx.fillStyle = "rgba(30, 41, 59, 0.95)";
  ctx.beginPath();
  ctx.roundRect(heatBarX, cardY + 66, 118, 11, 5);
  ctx.fill();
  const heatFrac = Math.max(0, Math.min(1, focusRider.heat / 100.0));
  if (heatFrac > 0.01) {
    ctx.fillStyle = heatFrac < 0.55 ? "#3ce87a" : heatFrac < 0.85 ? "#ffae2b" : "#ff3b3b";
    ctx.beginPath();
    ctx.roundRect(heatBarX, cardY + 66, Math.max(6, 118 * heatFrac), 11, 5);
    ctx.fill();
  }

  // Flashback pips (● ● ●)
  ctx.font = `12px "HyperBike", sans-serif`;
  ctx.fillStyle = hud.flashbacksRemaining > 0 ? "#c8e8ff" : "#64748b";
  ctx.fillText(hud.touchActive ? "REW: FLASHBACK" : "F: FLASHBACK", cardX + 12, cardY + 95);
  for (let p = 0; p < 3; p++) {
    ctx.fillStyle = p < hud.flashbacksRemaining ? "#4cf2ff" : "rgba(100, 116, 139, 0.45)";
    ctx.beginPath();
    ctx.arc(cardX + 140 + p * 14, cardY + 91, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (hud.draftingActive) {
    ctx.fillStyle = "#61f3e4";
    ctx.font = `12px "HyperBike", sans-serif`;
    ctx.fillText("⚡ SLIPSTREAM DRAFT!", cardX + 12, cardY + 115);
  }

  // 3. Forza Horizon Skill Chain HUD (never overlaps NPE bar or mobile touch pads!)
  const sc = hud.skillChain;
  if (sc.pendingScore > 0 || sc.labelTimer > 0) {
    const scW = isPortrait ? Math.min(280, logicalW - 28) : 320;
    const scH = isPortrait ? 58 : 66;
    const scX = logicalW * 0.5 - scW * 0.5;
    const scY = isPortrait
      ? logicalH - (hud.touchBottomHud || (hud.touchActive ? 172 : 18)) - scH - 8
      : logicalH - (hud.npeVisible && !hud.touchActive ? 210 : 94);
    ctx.fillStyle = "rgba(10, 16, 30, 0.84)";
    ctx.beginPath();
    ctx.roundRect(scX, scY, scW, scH, 10);
    ctx.fill();
    ctx.strokeStyle = sc.chainBrokenTimer > 0 ? "rgba(255, 85, 85, 0.65)" : "rgba(255, 210, 76, 0.42)";
    ctx.lineWidth = 1.25;
    ctx.stroke();

    if (sc.pendingScore > 0) {
      ctx.font = `${isPortrait ? 20 : 24}px "HyperBike", sans-serif`;
      ctx.fillStyle = "#ffd24c";
      ctx.fillText(`${sc.pendingScore}  x ${sc.multiplier.toFixed(2)}`, scX + 14, scY + (isPortrait ? 26 : 30));

      const tFrac = Math.max(0, Math.min(1, sc.timer / SkillChain.CHAIN_TIMEOUT));
      const barSpan = scW - 28;
      ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
      ctx.fillRect(scX + 14, scY + scH - 11, barSpan, 4);
      ctx.fillStyle = "#4cf2ff";
      ctx.fillRect(scX + 14, scY + scH - 11, barSpan * tFrac, 4);
    }
    if (sc.labelTimer > 0) {
      ctx.font = `${isPortrait ? 12.5 : 14}px "HyperBike", sans-serif`;
      ctx.fillStyle = sc.chainBrokenTimer > 0 ? "#ff6666" : "#f1f5f9";
      ctx.fillText(sc.lastSkillLabel, scX + 14, scY + (isPortrait ? 43 : 49));
    }
  }

  // 3b. Live Air-Time telemetry pill when soaring in Big Air!
  if (!focusRider.ragdoll && !focusRider.grounded && focusRider.rideBoost.airMs >= 450) {
    const airSec = (focusRider.rideBoost.airMs / 1000).toFixed(1);
    const pillW = 104;
    const pillX = isPortrait ? cardX + (cardW - pillW) * 0.5 : logicalW * 0.5 - pillW * 0.5;
    const pillY = isPortrait ? cardY + cardH + 8 : 44;
    ctx.fillStyle = "rgba(10, 18, 34, 0.78)";
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, 24, 999);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 210, 76, 0.65)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.font = `12px "HyperBike", sans-serif`;
    ctx.fillStyle = "#ffd24c";
    ctx.textAlign = "center";
    ctx.fillText(`AIR  ${airSec}s`, pillX + pillW * 0.5, pillY + 16);
    ctx.textAlign = "left";
  }

  // 4. Countdown 3 - 2 - 1 box OR animated GO! / LAP 2 / FINAL LAP! banner
  if (hud.countdownTimer > 0) {
    const txt = hud.countdownTimer > 1.6 ? "3" : hud.countdownTimer > 0.8 ? "2" : "1";
    const boxY = isPortrait
      ? Math.max(topOff + 258, logicalH * 0.36)
      : hud.touchActive && hud.npeVisible
        ? 268
        : 214;
    ctx.fillStyle = "rgba(10, 16, 28, 0.82)";
    ctx.beginPath();
    ctx.roundRect(logicalW * 0.5 - 64, boxY, 128, 112, 16);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 221, 51, 0.65)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `72px "HyperBike", sans-serif`;
    ctx.fillStyle = "#ffdd33";
    ctx.textAlign = "center";
    ctx.fillText(txt, logicalW * 0.5, boxY + 80);
    ctx.textAlign = "left";
  } else if (hud.bannerTimer && hud.bannerTimer > 0 && hud.bannerText) {
    const alpha = Math.min(1, hud.bannerTimer / 0.35);
    const scale = 1.0 + Math.max(0, (hud.bannerTimer - 0.55) * 0.5);
    const bannerY = isPortrait ? Math.max(topOff + 286, logicalH * 0.41) : 210;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(logicalW * 0.5, bannerY);
    ctx.scale(scale, scale);
    ctx.font = `${isPortrait ? 44 : 54}px "HyperBike", sans-serif`;
    ctx.textAlign = "center";
    ctx.lineJoin = "round";
    ctx.lineWidth = 7;
    ctx.strokeStyle = "rgba(8, 14, 24, 0.85)";
    ctx.strokeText(hud.bannerText, 0, 0);
    ctx.fillStyle = hud.bannerColor || "#3ce87a";
    ctx.fillText(hud.bannerText, 0, 0);
    ctx.restore();
  }

  // 5. Upgraded Metallic Nemesis Alert Callout (hidden while spectating; docked cleanly under left Telemetry Card in portrait so it never touches TURBO READY flare!)
  if (!hud.spectating && hud.nemesisAlertTimer > 0) {
    const a = Math.min(1, hud.nemesisAlertTimer / 0.45);
    const nemW = isPortrait ? cardW : Math.min(352, logicalW - 24);
    const nemH = isPortrait ? 30 : 36;
    const nemX = isPortrait ? cardX : logicalW * 0.5 - nemW * 0.5;
    const nemY = isPortrait ? cardY + cardH + 8 : 52;
    ctx.save();
    ctx.globalAlpha = a;
    const ng = ctx.createLinearGradient(nemX, nemY, nemX + nemW, nemY + nemH);
    ng.addColorStop(0, "rgba(120, 12, 24, 0.92)");
    ng.addColorStop(0.5, "rgba(175, 18, 34, 0.94)");
    ng.addColorStop(1, "rgba(120, 12, 24, 0.92)");
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.roundRect(nemX, nemY, nemW, nemH, 999);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 120, 110, 0.78)";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.font = `${isPortrait ? 12.5 : 16}px "HyperBike", sans-serif`;
    ctx.fillStyle = "#fff1f2";
    ctx.textAlign = "center";
    ctx.fillText(`⚠  NEMESIS: ${hud.nemesisName}`, nemX + nemW * 0.5, nemY + (isPortrait ? 20 : 24), nemW - 18);
    ctx.restore();
  }

  // 6. Spectating Banner
  if (hud.spectating) {
    const specW = isPortrait ? Math.min(600, logicalW - 20) : 600;
    const specY = isPortrait ? topOff + 200 : 44;
    const specH = isPortrait ? 30 : 40;
    ctx.fillStyle = "rgba(14, 42, 78, 0.9)";
    ctx.beginPath();
    ctx.roundRect(logicalW * 0.5 - specW * 0.5, specY, specW, specH, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(97, 243, 228, 0.5)";
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.font = `${isPortrait ? 12 : 15}px "HyperBike", sans-serif`;
    ctx.fillStyle = "#61f3e4";
    ctx.textAlign = "center";
    const specTxt = isPortrait
      ? `SPECTATING ROUND ${hud.roundNumber}  ·  JOINING NEXT RACE`
      : `SPECTATING ROUND ${hud.roundNumber}  |  JOINING NEXT RACE  |  [Left/Right: Cam]`;
    ctx.fillText(specTxt, logicalW * 0.5, specY + (isPortrait ? 20 : 26), specW - 18);
    ctx.textAlign = "left";
  }

  // 7. Flying Checkered Flags across the entire screen on 1st Place Victory!
  if (hud.checkeredFlags && hud.checkeredFlags.length > 0) {
    drawFlyingCheckeredFlags(ctx, hud.checkeredFlags, logicalW, logicalH, hud.comparisonTick);
  }

  // 8. 60-Second Finish Countdown Pill once 1st place crosses the finish line
  if (hud.finishCountdown !== undefined && hud.finishCountdown >= 0) {
    const secsLeft = Math.max(0, Math.ceil(hud.finishCountdown));
    const urgent = secsLeft <= 10;
    const pillW = isPortrait ? Math.min(260, logicalW - 28) : 290;
    const pillH = isPortrait ? 30 : 34;
    const pillX = logicalW * 0.5 - pillW * 0.5;
    const pillY = isPortrait ? topOff + 202 : hud.spectating ? 92 : 46;
    ctx.save();
    ctx.fillStyle = urgent ? "rgba(145, 18, 28, 0.92)" : "rgba(10, 20, 38, 0.90)";
    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 999);
    ctx.fill();
    ctx.strokeStyle = urgent ? "#ff6b6b" : "#ffd24c";
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.font = `${isPortrait ? 12.5 : 14.5}px "HyperBike", sans-serif`;
    ctx.fillStyle = urgent ? "#fff1f2" : "#ffd24c";
    ctx.textAlign = "center";
    ctx.fillText(`🏁  RACE ENDS IN ${secsLeft}s`, logicalW * 0.5, pillY + (isPortrait ? 20 : 22));
    ctx.restore();
  }

  // 9. Universal Finish Placement Banner (shows exact place for 1st..100th + TOP 50/25/10/5/3! callout)
  if (!hud.spectating && hud.finishBannerRank && hud.finishBannerRank >= 1) {
    drawFinishPlacementBanner(ctx, logicalW, logicalH, hud.finishBannerRank, isPortrait, topOff, hud.comparisonTick);
  }

  ctx.restore();
}

export function formatOrdinalPlace(rank: number): string {
  const n = Math.max(1, Math.round(rank));
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}ST`;
  if (mod10 === 2) return `${n}ND`;
  if (mod10 === 3) return `${n}RD`;
  return `${n}TH`;
}

export function getFinishTierBadge(rank: number): { label: string; color: string; glow: string } | null {
  if (rank === 1) return { label: "🏆 1ST PLACE WINNER! · TOP 3!", color: "#ffd24c", glow: "rgba(255, 210, 76, 0.55)" };
  if (rank <= 3) return { label: "★ TOP 3! ★", color: "#ffd24c", glow: "rgba(255, 210, 76, 0.5)" };
  if (rank <= 5) return { label: "★ TOP 5! ★", color: "#4cf2ff", glow: "rgba(76, 242, 255, 0.45)" };
  if (rank <= 10) return { label: "★ TOP 10! ★", color: "#38bdf8", glow: "rgba(56, 189, 248, 0.45)" };
  if (rank <= 25) return { label: "★ TOP 25! ★", color: "#3ce87a", glow: "rgba(60, 232, 122, 0.42)" };
  if (rank <= 50) return { label: "★ TOP 50! ★", color: "#a3e635", glow: "rgba(163, 230, 53, 0.38)" };
  return null;
}

function drawFinishPlacementBanner(
  ctx: CanvasRenderingContext2D,
  logicalW: number,
  logicalH: number,
  rank: number,
  isPortrait: boolean,
  topOff: number,
  tick: number
): void {
  const tier = getFinishTierBadge(rank);
  const ord = formatOrdinalPlace(rank);
  const pulse = 1.0 + Math.sin(tick * 0.12) * 0.025;
  const bw = isPortrait ? Math.min(340, logicalW - 24) : 410;
  const bh = tier ? (isPortrait ? 104 : 118) : isPortrait ? 76 : 86;
  const cx = logicalW * 0.5;
  const cy = isPortrait ? Math.max(topOff + 298, logicalH * 0.42) : 185;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, pulse);

  const borderCol = tier ? tier.color : "#94a3b8";
  const bg = ctx.createLinearGradient(-bw * 0.5, -bh * 0.5, bw * 0.5, bh * 0.5);
  bg.addColorStop(0, "rgba(10, 16, 30, 0.93)");
  bg.addColorStop(0.5, rank === 1 ? "rgba(42, 30, 8, 0.95)" : "rgba(16, 26, 46, 0.94)");
  bg.addColorStop(1, "rgba(10, 16, 30, 0.93)");

  ctx.fillStyle = bg;
  ctx.shadowColor = tier ? tier.glow : "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = rank === 1 ? 26 : 16;
  ctx.beginPath();
  ctx.roundRect(-bw * 0.5, -bh * 0.5, bw, bh, 16);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = rank === 1 ? 2.8 : 2.0;
  ctx.stroke();

  // Top checkered accent bar
  ctx.font = `${isPortrait ? 11 : 12.5}px "HyperBike", sans-serif`;
  ctx.fillStyle = "#93c5fd";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("🏁  RACE FINISHED", 0, -bh * 0.5 + (isPortrait ? 20 : 23));

  // Main giant placement headline (always shown for every place 1st..100th!)
  ctx.font = `${isPortrait ? 34 : 42}px "HyperBike", sans-serif`;
  ctx.lineJoin = "round";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(8, 12, 22, 0.9)";
  const placeTxt = `${ord} PLACE!`;
  const placeY = tier ? (isPortrait ? 6 : 8) : isPortrait ? 18 : 22;
  ctx.strokeText(placeTxt, 0, placeY);
  ctx.fillStyle = rank === 1 ? "#ffd24c" : "#ffffff";
  ctx.fillText(placeTxt, 0, placeY);

  // Tier callout badge (TOP 50! / TOP 25! / TOP 10! / TOP 5! / TOP 3!)
  if (tier) {
    ctx.font = `${isPortrait ? 15 : 18}px "HyperBike", sans-serif`;
    const tw = Math.min(bw - 28, ctx.measureText(tier.label).width + 26);
    const py = isPortrait ? 20 : 24;
    const ph = isPortrait ? 24 : 28;
    ctx.fillStyle = "rgba(8, 14, 26, 0.72)";
    ctx.beginPath();
    ctx.roundRect(-tw * 0.5, py, tw, ph, 999);
    ctx.fill();
    ctx.strokeStyle = tier.color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = tier.color;
    ctx.textBaseline = "middle";
    ctx.fillText(tier.label, 0, py + ph * 0.5 + 1, tw - 14);
  }

  ctx.restore();
}

function drawFlyingCheckeredFlags(
  ctx: CanvasRenderingContext2D,
  flags: CheckeredFlagFx[],
  logicalW: number,
  logicalH: number,
  tick: number
): void {
  ctx.save();
  const cols = 4;
  const rows = 3;
  for (let i = 0; i < flags.length; i++) {
    const f = flags[i];
    const sx = f.x * logicalW;
    const sy = f.y * logicalH;
    const fw = f.size * 1.45;
    const fh = f.size;
    const cw = fw / cols;
    const ch = fh / rows;
    const wave = f.wavePhase + tick * f.waveSpeed;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(f.angle);

    // Metallic gold flagpole
    ctx.strokeStyle = "#ffd24c";
    ctx.lineWidth = Math.max(2, f.size * 0.11);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-fw * 0.5, -fh * 0.55);
    ctx.lineTo(-fw * 0.5, fh * 0.85);
    ctx.stroke();

    // Waving 4x3 checkered cloth grid
    for (let c = 0; c < cols; c++) {
      const x0 = -fw * 0.5 + c * cw;
      const x1 = x0 + cw;
      const wy0 = Math.sin(wave + c * 0.85) * (f.size * 0.14) * (c / cols);
      const wy1 = Math.sin(wave + (c + 1) * 0.85) * (f.size * 0.14) * ((c + 1) / cols);
      for (let r = 0; r < rows; r++) {
        const y0 = -fh * 0.5 + r * ch;
        const y1 = y0 + ch;
        ctx.fillStyle = (r + c) % 2 === 0 ? "#ffffff" : "#0f172a";
        ctx.beginPath();
        ctx.moveTo(x0, y0 + wy0);
        ctx.lineTo(x1, y0 + wy1);
        ctx.lineTo(x1, y1 + wy1);
        ctx.lineTo(x0, y1 + wy0);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Crisp flag border outline
    ctx.strokeStyle = "rgba(255, 210, 76, 0.72)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-fw * 0.5, -fh * 0.5);
    for (let c = 1; c <= cols; c++) {
      const wy = Math.sin(wave + c * 0.85) * (f.size * 0.14) * (c / cols);
      ctx.lineTo(-fw * 0.5 + c * cw, -fh * 0.5 + wy);
    }
    const wyEnd = Math.sin(wave + cols * 0.85) * (f.size * 0.14);
    ctx.lineTo(fw * 0.5, fh * 0.5 + wyEnd);
    for (let c = cols - 1; c >= 0; c--) {
      const wy = Math.sin(wave + c * 0.85) * (f.size * 0.14) * (c / cols);
      ctx.lineTo(-fw * 0.5 + c * cw, fh * 0.5 + wy);
    }
    ctx.closePath();
    ctx.stroke();

    ctx.restore();
  }
  ctx.restore();
}
