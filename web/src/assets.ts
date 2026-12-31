import { LandscapeData, LandscapeLayer, PoseMap, TrackData, TrackObstacle, Vec2 } from "./types";

// Exact Godot TRACKS order (0..10) + 4 Stochastic-Solver-Certified Flagship Circuits (11..14) across all 4 difficulty tiers!
export const TRACK_LIST: Array<{
  id: string;
  name: string;
  landscape: string;
  laps: number;
  difficulty?: "EASY" | "MEDIUM" | "HARD" | "EXTREME";
}> = [
  { id: "PracticeTrack", name: "Practice Track", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "ExFirst", name: "ExFirst", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "AfraidOfHeights", name: "Afraid Of Heights", landscape: "motocross1", laps: 5, difficulty: "HARD" },
  { id: "LearnEnergizers", name: "Learn Energizers", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "MyTrack", name: "My Track", landscape: "motocross1", laps: 5, difficulty: "MEDIUM" },
  { id: "test", name: "test", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "CoastalRidge", name: "Coastal Ridge", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "CanyonRun", name: "Canyon Run", landscape: "motocross2", laps: 5, difficulty: "MEDIUM" },
  { id: "SkylineStunts", name: "Skyline Stunts", landscape: "motocross3", laps: 5, difficulty: "HARD" },
  { id: "MuddyGauntlet", name: "Muddy Gauntlet", landscape: "motocross2", laps: 5, difficulty: "HARD" },
  { id: "HyperFinale", name: "Hyper Finale", landscape: "motocross3", laps: 5, difficulty: "EXTREME" },
  { id: "BreezeCircuit", name: "Breeze Circuit", landscape: "motocross1", laps: 5, difficulty: "EASY" },
  { id: "RhythmDunes", name: "Rhythm Dunes", landscape: "motocross2", laps: 5, difficulty: "MEDIUM" },
  { id: "ApexSupercross", name: "Apex Supercross", landscape: "motocross3", laps: 5, difficulty: "HARD" },
  { id: "InfernoGauntlet", name: "Inferno Gauntlet", landscape: "motocross3", laps: 5, difficulty: "EXTREME" },
];

// Exact Godot BIKE_COLORS (14 entries) + Trail 250 player tint
export const BIKE_COLORS = [
  "#800000", "#008000", "#000080", "#ff0000", "#00ff00", "#0000ff",
  "#808000", "#008080", "#800080", "#ffff00", "#00ffff", "#ff00ff",
  "#141414", "#ffffff",
];
export const PLAYER_BIKE_COLOR = "#f24040"; // Trail 250 Color(0.95, 0.25, 0.25)

// Exact Godot WHEEL_COLORS indexed by lane 0..4!
export const WHEEL_COLORS = ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff"];

// 6 Swappable Driver Skins (1 Classic + 5 offline FLUX.2-klein-4B Edit skins, identical limb dimensions & pivots!)
export interface DriverSkinMeta {
  id: string;
  name: string;
  badge: string;
}

export const DRIVER_SKINS: DriverSkinMeta[] = [
  { id: "classic", name: "Classic Star", badge: "STAR" },
  { id: "cyber", name: "Neon Cyber", badge: "CYBER" },
  { id: "hazard", name: "Blaze Hazard", badge: "BLAZE" },
  { id: "arctic", name: "Arctic Camo", badge: "ARCTIC" },
  { id: "outlaw", name: "Road Outlaw", badge: "OUTLAW" },
  { id: "legend", name: "Apex Legend", badge: "LEGEND" },
];

// 6 Swappable Motorcycle Skins (1 Classic Trail + 5 offline FLUX.2-klein-4B Edit motorcycles, identical chassis/wheel geometry!)
export const BIKE_SKINS: DriverSkinMeta[] = [
  { id: "trail", name: "Trail 250", badge: "TRAIL" },
  { id: "plasma", name: "Cyber Plasma", badge: "PLASMA" },
  { id: "inferno", name: "Nitro Inferno", badge: "NITRO" },
  { id: "glacier", name: "Glacier Rally", badge: "RALLY" },
  { id: "scrambler", name: "Desert Scrambler", badge: "SCRAM" },
  { id: "apex", name: "Factory Gold", badge: "APEX" },
];

export interface DriverSkinSprites extends DriverSkinMeta {
  parts: Record<string, HTMLImageElement>;
  overlays: Record<string, HTMLImageElement | null>;
}

export interface BikeSkinSprites extends DriverSkinMeta {
  body: HTMLImageElement;
  bodyOverlay: HTMLImageElement | null;
  wheelFront: HTMLImageElement;
  wheelRear: HTMLImageElement;
}

export interface AtlasRegion {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  ax: number;
  ay: number;
}

export interface GpuSpriteAtlas {
  image: CanvasImageSource; // GPU-resident 2048x1536 ImageBitmap
  rigsByColor: Record<string, AtlasRegion>;
  rigsGrid: Array<Array<Record<string, AtlasRegion>>>; // [driverSkin][bikeSkin][colorOrDefault]
  shadowRig: AtlasRegion;
  backWheels: AtlasRegion[]; // default bike 0 x 5 lane colors
  frontWheels: AtlasRegion[]; // default bike 0 x 5 lane colors
  backWheelsByBike: AtlasRegion[][]; // [bikeSkin][laneIdx]
  frontWheelsByBike: AtlasRegion[][]; // [bikeSkin][laneIdx]
  smoke: AtlasRegion;
  dirt: AtlasRegion;
  turboSpark: AtlasRegion;
  waterDrop: AtlasRegion;
  energySpark: AtlasRegion;
  dustPuffs: [AtlasRegion, AtlasRegion, AtlasRegion]; // [coastalGold, canyonRed, stadiumLoam]
  dirtClod: AtlasRegion;
  mudClod: AtlasRegion;
  rainSplash: AtlasRegion;
  windDustCloud: AtlasRegion;
  windMistCloud: AtlasRegion;
  crown: AtlasRegion;
  crownShadow: AtlasRegion;
}

export interface CoreSprites {
  parts: Record<string, HTMLImageElement>;
  overlays: Record<string, HTMLImageElement | null>;
  driverSkins: DriverSkinSprites[];
  bikeSkins: BikeSkinSprites[];
  engineSmoke: HTMLImageElement;
  dirtParticle: HTMLImageElement;
  gauge: HTMLImageElement;
  speedLevel: HTMLImageElement;
  boostLevel: HTMLImageElement;
  boostActiveLevel: HTMLImageElement;
  awesomeJump: HTMLImageElement;
  goodJump: HTMLImageElement;
  badJump: HTMLImageElement;
  injury: HTMLImageElement;
  firstPlace: HTMLImageElement;
  secondPlace: HTMLImageElement;
  thirdPlace: HTMLImageElement;
  raceOver: HTMLImageElement;
  obstacles: Record<string, HTMLImageElement>;
  basePose: PoseMap;
  stuntFrames: PoseMap[];
  atlas?: GpuSpriteAtlas;
}

// Exact Godot BIKE_SPRITES draw order (back-to-front)
export const BIKE_SPRITE_ORDER: string[] = [
  "FootLeft",
  "LowerLegLeft",
  "UpperLegLeft",
  "UpperArmLeft",
  "LowerArmLeft",
  "BackWheel",
  "FrontWheel",
  "Body",
  "Chest",
  "Head",
  "FootRight",
  "LowerLegRight",
  "UpperLegRight",
  "UpperArmRight",
  "LowerArmRight",
];

const imageCache = new Map<string, Promise<HTMLImageElement>>();
const landscapeCache = new Map<string, Promise<LandscapeData>>();
const trackCache = new Map<number, Promise<TrackData>>();
const tintedSpriteCache = new Map<string, HTMLCanvasElement>();
const shadowSpriteCache = new Map<string, HTMLCanvasElement>();
const mountedCompositeCache = new Map<string, HTMLCanvasElement>();
const prescaledWheelCache = new Map<string, HTMLCanvasElement>();
const prescaledParticleCache = new Map<string, HTMLCanvasElement>();

// Native 0.25x pre-baked rig (camera_zoom is 1.0..2.0 so drawn scale 0.25/zoom NEVER exceeds 0.25 -> 1:1 crisp, 9x fewer pixels!)
export const BAKED_MOUNT_SCALE = 0.25;
export const BAKED_MOUNT_W = 112;
export const BAKED_MOUNT_H = 104;
export const BAKED_ANCHOR_X = 56;
export const BAKED_ANCHOR_Y = 64; // chassis (0,0) sits near lower-middle so helmet (-48px) and wheels (+25px) fit tightly!

export function getMountedRigCanvas(
  sprites: CoreSprites,
  tintColor: string,
  shadow: boolean,
  driverIndex = 0,
  bikeIndex = 0
): HTMLCanvasElement {
  const dLen = Math.max(1, sprites.driverSkins.length);
  const bLen = Math.max(1, sprites.bikeSkins.length);
  const safeDrvIdx = ((driverIndex % dLen) + dLen) % dLen;
  const safeBikeIdx = ((bikeIndex % bLen) + bLen) % bLen;
  const usesTint = safeDrvIdx === 0 || safeBikeIdx === 0;
  const effColor = usesTint ? tintColor : "__fullcolor__";
  const key = shadow ? "__shadow_full__" : `${safeDrvIdx}|${safeBikeIdx}|${effColor}`;
  const cached = mountedCompositeCache.get(key);
  if (cached) return cached;

  const skin = sprites.driverSkins[safeDrvIdx];
  const bike = sprites.bikeSkins[safeBikeIdx];
  const c = document.createElement("canvas");
  c.width = BAKED_MOUNT_W;
  c.height = BAKED_MOUNT_H;
  const ctx = c.getContext("2d")!;

  for (const name of BIKE_SPRITE_ORDER) {
    // For the shadow pass, bake BOTH wheels directly into the single shadow sprite (1 blit instead of 3!)
    if (!shadow && (name === "BackWheel" || name === "FrontWheel")) continue;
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

    let ox = 0;
    let oy = 0;
    let ang = 0;
    if (name === "BackWheel") {
      ox = -134 * BAKED_MOUNT_SCALE;
      oy = 88 * BAKED_MOUNT_SCALE;
    } else if (name === "FrontWheel") {
      ox = 145 * BAKED_MOUNT_SCALE;
      oy = 85 * BAKED_MOUNT_SCALE;
    } else if (name !== "Body") {
      const p = sprites.basePose[name];
      if (!p) continue;
      ox = p.x * BAKED_MOUNT_SCALE;
      oy = (p.y - -180) * BAKED_MOUNT_SCALE;
      ang = p.angle;
    }

    ctx.save();
    ctx.translate(BAKED_ANCHOR_X + ox, BAKED_ANCHOR_Y + oy);
    ctx.rotate(ang);
    ctx.scale(BAKED_MOUNT_SCALE, BAKED_MOUNT_SCALE);
    const w = tex.naturalWidth;
    const h = tex.naturalHeight;
    if (shadow) {
      ctx.drawImage(getShadowSprite(tex), -w * 0.5, -h * 0.5);
    } else {
      ctx.drawImage(tex, -w * 0.5, -h * 0.5);
      if (overlay) {
        ctx.drawImage(getModulatedSprite(overlay, tintColor), -w * 0.5, -h * 0.5);
      }
    }
    ctx.restore();
  }

  mountedCompositeCache.set(key, c);
  return c;
}

export function getPrescaledWheelCanvas(tex: HTMLImageElement, wheelTint: string, shadow: boolean): HTMLCanvasElement {
  const key = `${tex.src}|${shadow ? "sh" : wheelTint}`;
  const cached = prescaledWheelCache.get(key);
  if (cached) return cached;
  const w = Math.max(1, Math.round(tex.naturalWidth * BAKED_MOUNT_SCALE));
  const h = Math.max(1, Math.round(tex.naturalHeight * BAKED_MOUNT_SCALE));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const src = shadow ? getShadowSprite(tex) : getModulatedSprite(tex, wheelTint);
  ctx.drawImage(src, 0, 0, w, h);
  prescaledWheelCache.set(key, c);
  return c;
}

export function getPrescaledParticleCanvas(tex: HTMLImageElement, targetSize: number): HTMLCanvasElement {
  const key = `${tex.src}|${targetSize}`;
  const cached = prescaledParticleCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = targetSize;
  c.height = targetSize;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(tex, 0, 0, targetSize, targetSize);
  prescaledParticleCache.set(key, c);
  return c;
}

export function getAtlasRigRegion(
  atlas: GpuSpriteAtlas,
  driverSkin: number,
  bikeSkin: number,
  tintColor: string
): AtlasRegion {
  const dLen = atlas.rigsGrid.length;
  if (dLen === 0) return atlas.rigsByColor[tintColor] || Object.values(atlas.rigsByColor)[0];
  const dIdx = ((driverSkin % dLen) + dLen) % dLen;
  const row = atlas.rigsGrid[dIdx];
  const bLen = row.length;
  const bIdx = ((bikeSkin % bLen) + bLen) % bLen;
  const map = row[bIdx];
  return map[tintColor] || map["__fullcolor__"] || Object.values(map)[0];
}

export async function buildGpuSpriteAtlas(sprites: CoreSprites): Promise<GpuSpriteAtlas> {
  const atlasCanvas = document.createElement("canvas");
  atlasCanvas.width = 2048;
  atlasCanvas.height = 1536;
  const ctx = atlasCanvas.getContext("2d")!;

  const allColors = [...BIKE_COLORS, PLAYER_BIKE_COLOR];
  const dCount = Math.max(1, sprites.driverSkins.length);
  const bCount = Math.max(1, sprites.bikeSkins.length);
  const rigsGrid: Array<Array<Record<string, AtlasRegion>>> = [];
  const colsPerRow = 17; // 17 * 116 = 1972 <= 2048
  let rigSlot = 0;

  for (let dIdx = 0; dIdx < dCount; dIdx++) {
    const bikeRow: Array<Record<string, AtlasRegion>> = [];
    for (let bIdx = 0; bIdx < bCount; bIdx++) {
      const colorMap: Record<string, AtlasRegion> = {};
      const usesTint = dIdx === 0 || bIdx === 0;
      const palette = usesTint ? allColors : ["__fullcolor__"];
      for (const col of palette) {
        const src = getMountedRigCanvas(sprites, col === "__fullcolor__" ? PLAYER_BIKE_COLOR : col, false, dIdx, bIdx);
        const gx = (rigSlot % colsPerRow) * 116;
        const gy = Math.floor(rigSlot / colsPerRow) * 108;
        ctx.drawImage(src, gx, gy);
        colorMap[col] = {
          sx: gx,
          sy: gy,
          sw: BAKED_MOUNT_W,
          sh: BAKED_MOUNT_H,
          ax: BAKED_ANCHOR_X,
          ay: BAKED_ANCHOR_Y,
        };
        rigSlot++;
      }
      bikeRow.push(colorMap);
    }
    rigsGrid.push(bikeRow);
  }
  const rigsByColor = rigsGrid[0]?.[0] || {};

  // Next slot: full bike + wheels + rider shadow (shared across all combinations since limb & chassis proportions match identically!)
  const shSrc = getMountedRigCanvas(sprites, "#000000", true, 0, 0);
  const shX = (rigSlot % colsPerRow) * 116;
  const shY = Math.floor(rigSlot / colsPerRow) * 108;
  ctx.drawImage(shSrc, shX, shY);
  const shadowRig: AtlasRegion = {
    sx: shX,
    sy: shY,
    sw: BAKED_MOUNT_W,
    sh: BAKED_MOUNT_H,
    ax: BAKED_ANCHOR_X,
    ay: BAKED_ANCHOR_Y,
  };

  // Rows below all mounted rigs: all 6 bikes x 5 lane colors x [BackWheel, FrontWheel]
  let wheelRowY = (Math.floor(rigSlot / colsPerRow) + 1) * 108 + 12;
  let wxCursor = 0;
  const backWheelsByBike: AtlasRegion[][] = [];
  const frontWheelsByBike: AtlasRegion[][] = [];

  for (let bIdx = 0; bIdx < bCount; bIdx++) {
    const bike = sprites.bikeSkins[bIdx];
    const bwTex = bike?.wheelRear || sprites.parts["BackWheel"];
    const fwTex = bike?.wheelFront || sprites.parts["FrontWheel"];
    const bwLaneList: AtlasRegion[] = [];
    const fwLaneList: AtlasRegion[] = [];

    for (let lane = 0; lane < 5; lane++) {
      const col = WHEEL_COLORS[lane];
      const bw = getPrescaledWheelCanvas(bwTex, col, false);
      if (wxCursor + bw.width + 48 > atlasCanvas.width) {
        wxCursor = 0;
        wheelRowY += 44;
      }
      ctx.drawImage(bw, wxCursor, wheelRowY);
      bwLaneList.push({
        sx: wxCursor,
        sy: wheelRowY,
        sw: bw.width,
        sh: bw.height,
        ax: bw.width * 0.5,
        ay: bw.height * 0.5,
      });
      wxCursor += bw.width + 4;

      const fw = getPrescaledWheelCanvas(fwTex, col, false);
      if (wxCursor + fw.width + 4 > atlasCanvas.width) {
        wxCursor = 0;
        wheelRowY += 44;
      }
      ctx.drawImage(fw, wxCursor, wheelRowY);
      fwLaneList.push({
        sx: wxCursor,
        sy: wheelRowY,
        sw: fw.width,
        sh: fw.height,
        ax: fw.width * 0.5,
        ay: fw.height * 0.5,
      });
      wxCursor += fw.width + 4;
    }
    backWheelsByBike.push(bwLaneList);
    frontWheelsByBike.push(fwLaneList);
  }
  const backWheels = backWheelsByBike[0] || [];
  const frontWheels = frontWheelsByBike[0] || [];

  // Particles row below wheels
  const auxRowY = wheelRowY + 48;
  wxCursor = 0;
  const sm = getPrescaledParticleCanvas(sprites.engineSmoke, 28);
  ctx.drawImage(sm, wxCursor, auxRowY);
  const smoke: AtlasRegion = { sx: wxCursor, sy: auxRowY, sw: 28, sh: 28, ax: 14, ay: 14 };
  wxCursor += 32;

  const dt = getPrescaledParticleCanvas(sprites.dirtParticle, 14);
  ctx.drawImage(dt, wxCursor, auxRowY);
  const dirt: AtlasRegion = { sx: wxCursor, sy: auxRowY, sw: 14, sh: 14, ax: 7, ay: 7 };
  wxCursor += 20;

  // AAA procedural glow particles baked right into the GPU ImageBitmap atlas (0 extra textures!)
  const drawGlowSprite = (x: number, y: number, sz: number, stops: Array<[number, string]>): AtlasRegion => {
    const cx = x + sz * 0.5;
    const cy = y + sz * 0.5;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, sz * 0.5);
    for (const [off, col] of stops) g.addColorStop(off, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, sz * 0.5, 0, Math.PI * 2);
    ctx.fill();
    return { sx: x, sy: y, sw: sz, sh: sz, ax: sz * 0.5, ay: sz * 0.5 };
  };

  const turboSpark = drawGlowSprite(wxCursor, auxRowY, 28, [
    [0, "rgba(255, 255, 255, 1)"],
    [0.28, "rgba(120, 240, 255, 0.95)"],
    [0.62, "rgba(255, 168, 38, 0.55)"],
    [1, "rgba(255, 100, 10, 0)"],
  ]);
  wxCursor += 32;

  const waterDrop = drawGlowSprite(wxCursor, auxRowY, 20, [
    [0, "rgba(240, 252, 255, 0.95)"],
    [0.45, "rgba(100, 210, 255, 0.78)"],
    [1, "rgba(40, 150, 230, 0)"],
  ]);
  wxCursor += 24;

  const energySpark = drawGlowSprite(wxCursor, auxRowY, 24, [
    [0, "rgba(255, 255, 255, 1)"],
    [0.35, "rgba(97, 243, 228, 0.92)"],
    [1, "rgba(14, 165, 233, 0)"],
  ]);
  wxCursor += 28;

  // Multi-lobed soft billowing dust cloud sprites for all 3 soil biomes (zero per-frame gradient allocations!)
  const drawDustPuffSprite = (x: number, y: number, sz: number, coreRgb: string, edgeRgb: string): AtlasRegion => {
    const lobes = [
      [0.5, 0.54, 0.44],
      [0.36, 0.48, 0.32],
      [0.64, 0.46, 0.33],
      [0.48, 0.36, 0.30],
    ];
    for (const [lx, ly, lr] of lobes) {
      const cx = x + sz * lx;
      const cy = y + sz * ly;
      const r = sz * lr;
      const g = ctx.createRadialGradient(cx - r * 0.15, cy - r * 0.2, 1, cx, cy, r);
      g.addColorStop(0, `rgba(${coreRgb}, 0.62)`);
      g.addColorStop(0.55, `rgba(${edgeRgb}, 0.32)`);
      g.addColorStop(1, `rgba(${edgeRgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return { sx: x, sy: y, sw: sz, sh: sz, ax: sz * 0.5, ay: sz * 0.5 };
  };

  const dustGold = drawDustPuffSprite(wxCursor, auxRowY, 48, "238, 206, 152", "194, 154, 98");
  wxCursor += 52;
  const dustRed = drawDustPuffSprite(wxCursor, auxRowY, 48, "228, 136, 82", "172, 84, 42");
  wxCursor += 52;
  const dustLoam = drawDustPuffSprite(wxCursor, auxRowY, 48, "164, 134, 106", "104, 80, 58");
  wxCursor += 52;

  // Chunky irregular 3D shaded dirt clod & dark wet mud clod sprites
  const drawClodSprite = (x: number, y: number, sz: number, topCol: string, midCol: string, botCol: string): AtlasRegion => {
    const cx = x + sz * 0.5;
    const cy = y + sz * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    const g = ctx.createLinearGradient(-sz * 0.35, -sz * 0.35, sz * 0.35, sz * 0.35);
    g.addColorStop(0, topCol);
    g.addColorStop(0.55, midCol);
    g.addColorStop(1, botCol);
    ctx.fillStyle = g;
    ctx.beginPath();
    const pts = [
      [-0.38, -0.14],
      [-0.18, -0.40],
      [0.22, -0.36],
      [0.42, -0.06],
      [0.30, 0.34],
      [-0.10, 0.40],
      [-0.36, 0.22],
    ];
    pts.forEach(([px, py], i) => {
      if (i === 0) ctx.moveTo(px * sz, py * sz);
      else ctx.lineTo(px * sz, py * sz);
    });
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(18, 10, 4, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    return { sx: x, sy: y, sw: sz, sh: sz, ax: sz * 0.5, ay: sz * 0.5 };
  };

  const dirtClod = drawClodSprite(wxCursor, auxRowY, 18, "#d4a36a", "#8c5a2b", "#472a10");
  wxCursor += 22;
  const mudClod = drawClodSprite(wxCursor, auxRowY, 20, "#6e4726", "#3d2310", "#1c0e05");
  wxCursor += 24;

  // Crisp elliptical ground raindrop splash ripple + upward droplet crown
  const splashW = 36;
  const splashH = 20;
  {
    const cx = wxCursor + splashW * 0.5;
    const cy = auxRowY + splashH * 0.68;
    ctx.save();
    ctx.strokeStyle = "rgba(210, 242, 255, 0.88)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 13, 4.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(140, 215, 255, 0.52)";
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 7.5, 2.2, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Tiny upward splash crown droplets
    ctx.fillStyle = "rgba(235, 250, 255, 0.92)";
    for (const [dx, dy, r] of [[-7, -5, 1.3], [0, -7.5, 1.5], [7, -4.5, 1.3]]) {
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const rainSplash: AtlasRegion = { sx: wxCursor, sy: auxRowY, sw: splashW, sh: splashH, ax: splashW * 0.5, ay: splashH * 0.68 };
  wxCursor += splashW + 8;

  // Wide soft atmospheric wind-dust & storm-mist cloud wisps (128x64) for zero-overhead rolling weather gusts!
  const drawWideWisp = (x: number, y: number, w: number, h: number, rgb: string): AtlasRegion => {
    const blobs = [
      [0.32, 0.54, 0.30],
      [0.52, 0.48, 0.36],
      [0.70, 0.55, 0.28],
    ];
    for (const [bx, by, br] of blobs) {
      const cx = x + w * bx;
      const cy = y + h * by;
      const rx = w * br;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, 0.46);
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      g.addColorStop(0, `rgba(${rgb}, 0.38)`);
      g.addColorStop(0.55, `rgba(${rgb}, 0.16)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return { sx: x, sy: y, sw: w, sh: h, ax: w * 0.5, ay: h * 0.5 };
  };

  const windDustCloud = drawWideWisp(wxCursor, auxRowY, 128, 64, "228, 184, 126");
  wxCursor += 134;
  const windMistCloud = drawWideWisp(wxCursor, auxRowY, 128, 64, "186, 216, 246");
  wxCursor += 134;

  // Hand-inked 5-point Royal Gold Championship Crown (64x52) + ground reflection shadow baked into GPU atlas!
  const drawCrownSprite = (x: number, y: number, shadowOnly: boolean): AtlasRegion => {
    const w = 64;
    const h = 52;
    const cx = x + 32;
    const baseY = y + 43; // bottom anchor sitting snugly atop the rider's helmet dome!
    ctx.save();

    if (shadowOnly) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.196)";
      ctx.beginPath();
      ctx.moveTo(cx - 21, baseY);
      ctx.lineTo(cx - 26, baseY - 25);
      ctx.lineTo(cx - 13, baseY - 14);
      ctx.lineTo(cx, baseY - 32);
      ctx.lineTo(cx + 13, baseY - 14);
      ctx.lineTo(cx + 26, baseY - 25);
      ctx.lineTo(cx + 21, baseY);
      ctx.closePath();
      ctx.fill();
      for (const [px, py] of [[-26, -26], [-13, -15], [0, -33], [13, -15], [26, -26]]) {
        ctx.beginPath();
        ctx.arc(cx + px, baseY + py, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return { sx: x, sy: y, sw: w, sh: h, ax: 32, ay: 43 };
    }

    // 1. Royal crimson velvet inner cap peeking behind the golden spires
    const vg = ctx.createLinearGradient(cx, baseY - 28, cx, baseY - 4);
    vg.addColorStop(0, "#fb7185");
    vg.addColorStop(0.45, "#e11d48");
    vg.addColorStop(1, "#881337");
    ctx.fillStyle = vg;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 12, 19, 13, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // 2. Sculpted 5-point metallic gold crown body with crisp dark ink outline
    const gg = ctx.createLinearGradient(cx - 24, baseY - 32, cx + 22, baseY + 2);
    gg.addColorStop(0, "#fffbeb");
    gg.addColorStop(0.28, "#fde047");
    gg.addColorStop(0.62, "#f59e0b");
    gg.addColorStop(1, "#92400e");
    ctx.fillStyle = gg;
    ctx.strokeStyle = "#1c1004";
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(cx - 21, baseY - 2);
    ctx.lineTo(cx - 26, baseY - 25);
    ctx.lineTo(cx - 16, baseY - 13);
    ctx.lineTo(cx - 9, baseY - 24);
    ctx.lineTo(cx - 4, baseY - 13);
    ctx.lineTo(cx, baseY - 32);
    ctx.lineTo(cx + 4, baseY - 13);
    ctx.lineTo(cx + 9, baseY - 24);
    ctx.lineTo(cx + 16, baseY - 13);
    ctx.lineTo(cx + 26, baseY - 25);
    ctx.lineTo(cx + 21, baseY - 2);
    ctx.quadraticCurveTo(cx, baseY + 3, cx - 21, baseY - 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Embossed golden headband rim
    const bg = ctx.createLinearGradient(cx - 21, baseY - 10, cx + 21, baseY);
    bg.addColorStop(0, "#fef08a");
    bg.addColorStop(0.5, "#eab308");
    bg.addColorStop(1, "#a16207");
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(cx - 21, baseY - 10, 42, 9, 3.5);
    ctx.fill();
    ctx.stroke();

    // 4. Faceted jewels (Sapphire, center Ruby, Emerald) + specular glints
    const gems: Array<[number, string]> = [
      [-12, "#38bdf8"],
      [0, "#ff1e56"],
      [12, "#10b981"],
    ];
    for (const [gx, col] of gems) {
      ctx.fillStyle = col;
      ctx.strokeStyle = "#422006";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx + gx, baseY - 5.5, gx === 0 ? 3.2 : 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(cx + gx - 0.8, baseY - 6.3, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Golden pearl finials atop the 5 spires
    for (const [px, py, pr] of [[-26, -26, 3.0], [-9, -25, 2.5], [0, -33.5, 3.6], [9, -25, 2.5], [26, -26, 3.0]]) {
      ctx.fillStyle = "#fef9c3";
      ctx.strokeStyle = "#1c1004";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx + px, baseY + py, pr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
    return { sx: x, sy: y, sw: w, sh: h, ax: 32, ay: 43 };
  };

  const crown = drawCrownSprite(wxCursor, auxRowY, false);
  wxCursor += 68;
  const crownShadow = drawCrownSprite(wxCursor, auxRowY, true);

  let image: CanvasImageSource = atlasCanvas;
  if (typeof createImageBitmap === "function") {
    try {
      image = await createImageBitmap(atlasCanvas);
    } catch {
      image = atlasCanvas;
    }
  }

  return {
    image,
    rigsByColor,
    rigsGrid,
    shadowRig,
    backWheels,
    frontWheels,
    backWheelsByBike,
    frontWheelsByBike,
    smoke,
    dirt,
    turboSpark,
    waterDrop,
    energySpark,
    dustPuffs: [dustGold, dustRed, dustLoam],
    dirtClod,
    mudClod,
    rainSplash,
    windDustCloud,
    windMistCloud,
    crown,
    crownShadow,
  };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  const cached = imageCache.get(url);
  if (cached) return cached;
  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

async function loadImageOptional(url: string): Promise<HTMLImageElement | null> {
  try {
    return await loadImage(url);
  } catch {
    return null;
  }
}

// Modulates an RGBA sprite by a color (identical to Godot draw_texture(..., modulate))
export function getModulatedSprite(img: HTMLImageElement, color: string): HTMLCanvasElement {
  const key = `${img.src}|${color}`;
  const cached = tintedSpriteCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || img.width || 1;
  c.height = img.naturalHeight || img.height || 1;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(img, 0, 0);
  tintedSpriteCache.set(key, c);
  return c;
}

const biomeObstacleCache = new Map<string, HTMLCanvasElement>();
const laneObstacleCache = new Map<string, HTMLCanvasElement>();

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function adjustLaneTintRgb(hex: string): [number, number, number] {
  const [r, g, b] = parseHexRgb(hex);
  // Lift pure #0000ff (Lane 2 Blue) slightly in R/G so 3D rock crevices & wood grain have the same perceptual clarity as Red/Green/Yellow/Magenta tires
  if (r === 0 && g === 0 && b > 200) {
    return [42, 86, 255];
  }
  return [r, g, b];
}

// Tints track hazards/obstacles with the exact WHEEL_COLORS lane palette (1-lane = solid lane color, 2-lane = top/bottom split across both lanes, 5-lane = natural)
export function getLaneObstacleSprite(
  tex: HTMLImageElement,
  obsType: string,
  texName: string,
  obsLane: number,
  landscapeName: string
): HTMLImageElement | HTMLCanvasElement {
  // Full-track 5-lane obstacles hit every lane equally, so keep natural wood/water look
  if (
    obsType === "LogRamp" ||
    obsType === "Trunks1" ||
    obsType === "Trunks2" ||
    obsType === "WideWaterHazard" ||
    texName === "OilSlick"
  ) {
    return getBiomeObstacleSprite(tex, texName, landscapeName);
  }

  const laneA = Math.max(0, Math.min(4, Math.round(obsLane)));
  const isTwoLaneSplit =
    obsType === "DoubleRamp" ||
    obsType === "WaterHazard" ||
    (obsType === "Roadblock" && texName === "RoadblockBack");
  const effectiveLaneA =
    obsType === "Roadblock" && texName === "RoadblockFront"
      ? Math.min(4, laneA + 1)
      : laneA;
  const effectiveLaneB = isTwoLaneSplit ? Math.min(4, laneA + 1) : effectiveLaneA;

  const key = `${obsType}|${texName}|${effectiveLaneA}|${effectiveLaneB}`;
  const hit = laneObstacleCache.get(key);
  if (hit) return hit;

  const w = tex.naturalWidth || tex.width || 1;
  const h = tex.naturalHeight || tex.height || 1;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(tex, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const [rA, gA, bA] = adjustLaneTintRgb(WHEEL_COLORS[effectiveLaneA]);
  const [rB, gB, bB] = adjustLaneTintRgb(WHEEL_COLORS[effectiveLaneB]);
  const isMud = texName === "mudpit";

  // Find vertical bounding span of opaque pixels so 2-lane split aligns cleanly to the visible sprite body
  let minY = 0;
  let maxY = h - 1;
  if (isTwoLaneSplit) {
    minY = h;
    maxY = 0;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (d[rowOff + x * 4 + 3] > 32) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxY <= minY) {
      minY = 0;
      maxY = h - 1;
    }
  }
  const spanY = Math.max(1, maxY - minY);

  for (let y = 0; y < h; y++) {
    let tr = rA;
    let tg = gA;
    let tb = bA;
    if (isTwoLaneSplit && effectiveLaneA !== effectiveLaneB) {
      const vFrac = (y - minY) / spanY;
      const blend = Math.max(0, Math.min(1, (vFrac - 0.42) / 0.16));
      tr = rA + (rB - rA) * blend;
      tg = gA + (gB - gA) * blend;
      tb = bA + (bB - bA) * blend;
    }
    const rowOff = y * w * 4;
    for (let x = 0; x < w; x++) {
      const idx = rowOff + x * 4;
      const a = d[idx + 3];
      if (a === 0) continue;
      const pr = d[idx];
      const pg = d[idx + 1];
      const pb = d[idx + 2];
      let lum = (0.299 * pr + 0.587 * pg + 0.114 * pb) / 255;

      // Preserve soft black ground drop-shadows baked around the bottom of Boulder/Ramp PNGs
      if (!isMud && a < 238 && lum < 0.13) {
        continue;
      }

      if (isMud) {
        lum = Math.min(1, lum * 2.75);
      }
      const lit = Math.min(1.0, Math.pow(lum, 0.70) * 1.32);
      const spec = Math.max(0, lit - 0.64) * 150;
      d[idx] = Math.min(255, Math.round(lit * tr + spec));
      d[idx + 1] = Math.min(255, Math.round(lit * tg + spec));
      d[idx + 2] = Math.min(255, Math.round(lit * tb + spec));
    }
  }

  ctx.putImageData(imgData, 0, 0);
  laneObstacleCache.set(key, c);
  return c;
}

export function getBiomeObstacleSprite(
  tex: HTMLImageElement,
  texName: string,
  landscapeName: string
): HTMLImageElement | HTMLCanvasElement {
  // Warm terracotta canyon lighting on boulders in motocross2, crisp warm-bronze contrast on ramps in motocross3
  let tint: string | null = null;
  let alpha = 0;
  if (landscapeName === "motocross2" && (texName === "Boulder" || texName === "SmallBoulder")) {
    tint = "#c45b2c";
    alpha = 0.52;
  } else if (landscapeName === "motocross3" && (texName === "LogRamp" || texName === "Ramp" || texName === "DoubleRamp" || texName === "SteepRamp")) {
    tint = "#3b2c26";
    alpha = 0.32;
  }
  if (!tint) return tex;
  const key = `${texName}|${landscapeName}`;
  const hit = biomeObstacleCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = tex.naturalWidth || tex.width || 1;
  c.height = tex.naturalHeight || tex.height || 1;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(tex, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  biomeObstacleCache.set(key, c);
  return c;
}

// Solid black silhouette at alpha = 50/255 (exact Godot RIDER_SHADOW = Color(0, 0, 0, 50/255))
export function getShadowSprite(img: HTMLImageElement): HTMLCanvasElement {
  const key = img.src;
  const cached = shadowSpriteCache.get(key);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth || img.width || 1;
  c.height = img.naturalHeight || img.height || 1;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = "rgba(0, 0, 0, 0.196)";
  ctx.fillRect(0, 0, c.width, c.height);
  shadowSpriteCache.set(key, c);
  return c;
}

function parsePoseText(text: string): PoseMap {
  const map: PoseMap = {};
  for (const rawLine of text.split(/\r?\n/)) {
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

function parseStuntFrames(text: string): PoseMap[] {
  const frames: PoseMap[] = [];
  let cur: PoseMap = {};
  let count = 0;
  for (const rawLine of text.split(/\r?\n/)) {
    const fields = rawLine.trim().split(/\s+/);
    if (fields.length < 4) continue;
    if (fields[0] === "FRAME") {
      if (count > 0) frames.push(cur);
      cur = {};
      count = 0;
    } else {
      cur[fields[0]] = {
        x: parseFloat(fields[1]) || 0,
        y: parseFloat(fields[2]) || 0,
        angle: parseFloat(fields[3]) || 0,
      };
      count++;
    }
  }
  if (count > 0) frames.push(cur);
  return frames;
}

let coreSpritesPromise: Promise<CoreSprites> | null = null;

export function loadCoreSprites(): Promise<CoreSprites> {
  if (coreSpritesPromise) return coreSpritesPromise;
  const obsNames = [
    "Boulder", "SmallBoulder", "Ramp", "DoubleRamp", "LogRamp", "SteepRamp",
    "RoadblockBack", "RoadblockFront", "Trunks1", "Trunks2", "Water", "mudpit", "OilSlick",
  ];

  coreSpritesPromise = (async () => {
    const extraDriverLoads = Promise.all(
      DRIVER_SKINS.slice(1).map(async (meta) => {
        const base = `/assets/drivers/${meta.id}`;
        const [dHead, dBody, dLegUp, dLegDown, dFoot, dArm, dHand] = await Promise.all([
          loadImage(`${base}/driver_head.png`),
          loadImage(`${base}/driver_body.png`),
          loadImage(`${base}/driver_leg_up.png`),
          loadImage(`${base}/driver_leg_down.png`),
          loadImage(`${base}/driver_feet.png`),
          loadImage(`${base}/driver_arm.png`),
          loadImage(`${base}/driver_hand.png`),
        ]);
        const skinParts: Record<string, HTMLImageElement> = {
          FootLeft: dFoot,
          LowerLegLeft: dLegDown,
          UpperLegLeft: dLegUp,
          UpperArmLeft: dArm,
          LowerArmLeft: dHand,
          Chest: dBody,
          Head: dHead,
          FootRight: dFoot,
          LowerLegRight: dLegDown,
          UpperLegRight: dLegUp,
          UpperArmRight: dArm,
          LowerArmRight: dHand,
        };
        return {
          ...meta,
          parts: skinParts,
          overlays: {} as Record<string, HTMLImageElement | null>,
        };
      })
    );

    const extraBikeLoads = Promise.all(
      BIKE_SKINS.slice(1).map(async (meta) => {
        const base = `/assets/bikes/${meta.id}`;
        const [bBody, bFront, bRear] = await Promise.all([
          loadImage(`${base}/moto_body.png`),
          loadImage(`${base}/moto_wheel_front.png`),
          loadImage(`${base}/moto_wheel_rear.png`),
        ]);
        return {
          ...meta,
          body: bBody,
          bodyOverlay: null,
          wheelFront: bFront,
          wheelRear: bRear,
        } as BikeSkinSprites;
      })
    );

    const [
      [
        body, bodyColor, wheelFront, wheelRear,
        head, headColor, rider, riderColor,
        legUp, legDown, foot, arm, hand,
        engineSmoke, dirtParticle,
        gauge, speedLevel, boostLevel, boostActiveLevel,
        awesomeJump, goodJump, badJump, injury,
        firstPlace, secondPlace, thirdPlace, raceOver,
        basePoseText, stuntPoseText,
        ...obsImgs
      ],
      extraDriverSkins,
      extraBikeSkins,
    ] = await Promise.all([
      Promise.all([
        loadImage("/assets/bike/moto_body.png"),
        loadImage("/assets/bike/moto_body_2.png"),
        loadImage("/assets/bike/moto_wheel_front.png"),
        loadImage("/assets/bike/moto_wheel_rear.png"),
        loadImage("/assets/driver/driver_head.png"),
        loadImage("/assets/driver/driver_head_2.png"),
        loadImage("/assets/driver/driver_body.png"),
        loadImage("/assets/driver/driver_body_2.png"),
        loadImage("/assets/driver/driver_leg_up.png"),
        loadImage("/assets/driver/driver_leg_down.png"),
        loadImage("/assets/driver/driver_feet.png"),
        loadImage("/assets/driver/driver_arm.png"),
        loadImage("/assets/driver/driver_hand.png"),
        loadImage("/assets/particles/EngineSmoke.png"),
        loadImage("/assets/particles/Dirt.png"),
        loadImage("/assets/gui/manometer_1.png"),
        loadImage("/assets/gui/SpeedLevel.png"),
        loadImage("/assets/gui/BoostLevel.png"),
        loadImage("/assets/gui/BoostLevelWhite.png"),
        loadImage("/assets/gui/AwesomeJump.png"),
        loadImage("/assets/gui/GoodJump.png"),
        loadImage("/assets/gui/BadJump.png"),
        loadImage("/assets/gui/Injury.png"),
        loadImage("/assets/gui/1st.png"),
        loadImage("/assets/gui/2nd.png"),
        loadImage("/assets/gui/3rd.png"),
        loadImage("/assets/gui/RaceOver.png"),
        fetch("/assets/driver/base.posang").then((r) => r.text()),
        fetch("/assets/driver/stunt.posang").then((r) => r.text()),
        ...obsNames.map((n) => loadImage(`/assets/obstacles/${n}.png`)),
      ]),
      extraDriverLoads,
      extraBikeLoads,
    ]);

    const parts: Record<string, HTMLImageElement> = {
      FootLeft: foot,
      LowerLegLeft: legDown,
      UpperLegLeft: legUp,
      UpperArmLeft: arm,
      LowerArmLeft: hand,
      BackWheel: wheelRear,
      FrontWheel: wheelFront,
      Body: body,
      Chest: rider,
      Head: head,
      FootRight: foot,
      LowerLegRight: legDown,
      UpperLegRight: legUp,
      UpperArmRight: arm,
      LowerArmRight: hand,
    };

    const overlays: Record<string, HTMLImageElement | null> = {
      Body: bodyColor,
      Chest: riderColor,
      Head: headColor,
    };

    const classicSkin: DriverSkinSprites = {
      ...DRIVER_SKINS[0],
      parts,
      overlays: {
        Chest: riderColor,
        Head: headColor,
      },
    };
    const driverSkins: DriverSkinSprites[] = [classicSkin, ...extraDriverSkins];

    const classicBike: BikeSkinSprites = {
      ...BIKE_SKINS[0],
      body,
      bodyOverlay: bodyColor,
      wheelFront,
      wheelRear,
    };
    const bikeSkins: BikeSkinSprites[] = [classicBike, ...extraBikeSkins];

    const obstacles: Record<string, HTMLImageElement> = {};
    obsNames.forEach((n, idx) => {
      obstacles[n] = obsImgs[idx];
    });

    const core: CoreSprites = {
      parts,
      overlays,
      driverSkins,
      bikeSkins,
      engineSmoke,
      dirtParticle,
      gauge,
      speedLevel,
      boostLevel,
      boostActiveLevel,
      awesomeJump,
      goodJump,
      badJump,
      injury,
      firstPlace,
      secondPlace,
      thirdPlace,
      raceOver,
      obstacles,
      basePose: parsePoseText(basePoseText),
      stuntFrames: parseStuntFrames(stuntPoseText),
    };
    core.atlas = await buildGpuSpriteAtlas(core);
    return core;
  })();

  return coreSpritesPromise;
}

export async function loadRandomNames(): Promise<string[]> {
  try {
    const resp = await fetch("/assets/data/RandomNames.dat");
    const text = await resp.text();
    const names = text
      .split(/\r?\n/)
      .map((s) => s.trim().split(/\s+/)[0] || "")
      .filter((s) => s.length > 0 && !s.startsWith("__"));
    if (names.length > 0) return names;
  } catch {
    // Fallback
  }
  return ["BRENT", "CLARENCE", "ROLAND", "JOSHUA", "JIMMIE", "STEWART", "CURTIS", "FLOYD", "CLIFFORD", "ROBERTO"];
}

// Exact port of game.gd::load_track() including 9-point cubic Bezier curve smoothing!
export function loadTrack(trackIndex: number): Promise<TrackData> {
  const idx = ((trackIndex % TRACK_LIST.length) + TRACK_LIST.length) % TRACK_LIST.length;
  const cached = trackCache.get(idx);
  if (cached) return cached;

  const meta = TRACK_LIST[idx];
  const p = (async () => {
    const resp = await fetch(`/tracks/${meta.id}.trk`);
    const raw = await resp.text();
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    let cursor = 0;
    const obstacleCount = parseInt(lines[cursor++] || "0", 10) || 0;
    const obstacles: TrackObstacle[] = [];
    for (let i = 0; i < obstacleCount && cursor < lines.length; i++) {
      const parts = lines[cursor++].split(/\s+/);
      if (parts.length >= 3) {
        obstacles.push({
          type: parts[0],
          x: parseFloat(parts[1]) || 0,
          lane: Math.max(0, Math.min(4, parseInt(parts[2], 10) || 0)),
          hit: false,
        });
      }
    }

    const pointCount = parseInt(lines[cursor++] || "0", 10) || 0;
    const rawPoints: Vec2[] = [];
    for (let i = 0; i < pointCount && cursor < lines.length; i++) {
      const parts = lines[cursor++].split(/\s+/);
      if (parts.length >= 2) {
        rawPoints.push({
          x: parseFloat(parts[0]) || 0,
          y: parseFloat(parts[1]) || 500,
        });
      }
    }
    if (rawPoints.length < 2) {
      rawPoints.push({ x: -3800, y: 500 }, { x: 20000, y: 500 });
    } else if (rawPoints[0].x > -3800) {
      // Extend flat starting runway back to -3800 so all 20 spaced-out 100-rider grid rows sit on smooth level dirt!
      rawPoints.unshift({ x: -3800, y: rawPoints[0].y });
    }

    // Exact 9-sample cubic Bezier smoothing on changing interior segments (game.gd lines 409-422),
    // plus sub-dividing wide elevated segments (y < 500) so track_side_tex hills tile smoothly!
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
        bezierPoints.push(loc);
      }
    }

    const length = bezierPoints[bezierPoints.length - 1].x;

    // Pre-index obstacles into 512-unit spatial buckets (covering [obs.x - 450 .. obs.x + 450]) for O(1) physics lookups!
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
      index: idx,
      id: meta.id,
      name: meta.name,
      difficulty: meta.difficulty,
      laps: meta.laps,
      points: bezierPoints,
      obstacles,
      obstacleBuckets,
      length,
    };
  })();

  trackCache.set(idx, p);
  return p;
}

// Exact port of game.gd::load_landscape()
export function loadLandscape(name: string): Promise<LandscapeData> {
  const cached = landscapeCache.get(name);
  if (cached) return cached;

  const p = (async () => {
    const base = `/assets/landscapes/${name}`;
    const resp = await fetch(`${base}/Landscape.dat`);
    const raw = await resp.text();
    const tokens: string[] = [];
    for (const rawLine of raw.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line === "__FINISHED__") break;
      tokens.push(line);
    }

    const resolveAsset = async (datPath: string): Promise<HTMLImageElement | null> => {
      const normalized = datPath.trim().replace(/\\/g, "/");
      const file = normalized.split("/").pop() || "";
      if (!file) return null;
      const direct = await loadImageOptional(`${base}/${file}`);
      if (direct) return direct;
      const lower = await loadImageOptional(`${base}/${file.toLowerCase()}`);
      if (lower) return lower;
      // Try .jpg <-> .png fallback if case differed
      const stem = file.replace(/\.[^.]+$/, "");
      return (await loadImageOptional(`${base}/${stem}.png`)) || (await loadImageOptional(`${base}/${stem}.jpg`));
    };

    const [hdTrackTop, hdTrackSide, hdSky, hdFgGrass, startingLine, origTrackTop, origTrackSide] = await Promise.all([
      loadImageOptional(`/assets/hd/${name}_track_top.jpg`),
      loadImageOptional(`/assets/hd/${name}_track_side.jpg`),
      loadImageOptional(`/assets/hd/${name}_sky.jpg`),
      name === "motocross1" ? loadImageOptional(`/assets/hd/motocross1_fg_grass.webp`) : Promise.resolve(null),
      loadImageOptional(`${base}/StartingLine.png`),
      tokens[0] ? resolveAsset(tokens[0]) : Promise.resolve(null),
      tokens[1] ? resolveAsset(tokens[1]) : Promise.resolve(null),
    ]);

    const trackTop = hdTrackTop || origTrackTop;
    const trackSide = hdTrackSide || origTrackSide;

    const bgLayers: LandscapeLayer[] = [];
    const fgLayers: LandscapeLayer[] = [];

    let idx = 2;
    while (idx + 3 < tokens.length) {
      const pathToken = tokens[idx];
      const isFg = parseInt(tokens[idx + 1] || "0", 10);
      const speedup = parseFloat(tokens[idx + 2] || "0.5");
      const dims = (tokens[idx + 3] || "0 256").split(/\s+/);
      idx += 4;
      const lowerTok = pathToken.toLowerCase();
      // On motocross2, skip the blurry 2004 low-res mesa cutouts (Layer_6 & Layer_5) so the crisp FLUX.2 Monument Valley sunset sky shines cleanly!
      if (
        name === "motocross2" &&
        hdSky &&
        isFg === 0 &&
        (lowerTok.includes("landscape_layer_6") || lowerTok.includes("landscape_layer_5"))
      ) {
        continue;
      }
      let tex: HTMLImageElement | null = null;
      if (isFg === 0 && lowerTok.includes("background") && hdSky) {
        tex = hdSky;
      } else if (isFg === 1 && lowerTok.includes("landscape_layer_0") && hdFgGrass) {
        tex = hdFgGrass;
      } else {
        tex = await resolveAsset(pathToken);
      }
      if (!tex || dims.length < 2) continue;
      const ymin = parseFloat(dims[0]) || 0;
      let layerH = parseFloat(dims[1]) || 256;
      // On motocross2, extend the Monument Valley sunset backdrop 65px deeper so there is ZERO horizon gap above Mud.jpg!
      if (name === "motocross2" && isFg === 0 && lowerTok.includes("background") && hdSky) {
        layerH = Math.max(layerH, 1090);
      }
      const xsize = tex.naturalWidth * (layerH / Math.max(1, tex.naturalHeight));
      const entry: LandscapeLayer = {
        img: tex,
        speedup,
        ymin,
        ymax: ymin + layerH,
        xsize,
      };
      if (isFg === 0) bgLayers.push(entry);
      else fgLayers.push(entry);
    }

    return { name, trackTop, trackSide, startingLine, bgLayers, fgLayers };
  })();

  landscapeCache.set(name, p);
  return p;
}
