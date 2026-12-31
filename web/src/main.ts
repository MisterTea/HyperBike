import "./style.css";
import { BIKE_SKINS, CoreSprites, DRIVER_SKINS, loadCoreSprites, loadLandscape, loadRandomNames, loadTrack, TRACK_LIST, WHEEL_COLORS } from "./assets";
import { SoundEngine } from "./audio";
import { renderGaugeAndFlare } from "./gauge";
import {
  activateRideBoost,
  addRideBoost,
  consumeRideBoost,
  FlashbackBuffer,
  FULL_METER,
  SkillChain,
  updateRideBoostJump,
  wrapAngle,
} from "./mechanics";
import { NetplayClient } from "./netplay";
import { ControlsOnboarding } from "./npe";
import {
  applySurfaceHazardsAndTriggers,
  bailRider,
  bikeDepthsOverlap,
  createRiders,
  emitBikeParticles,
  emitLandingDustBurst,
  emitMudSplatterBurst,
  emitWreckBurst,
  emptyInput,
  getAiSpeedMult,
  GRAVITY,
  groundHeight,
  groundHeightSmooth,
  lowerBoundObstacleIndex,
  recoverRider,
  resetRiderAt,
  resolveRiderCollisions,
  shiftRiderX,
  stepArticulatedBike,
  stepRiderSideways,
  syncMountedHead,
  trackAngle,
  updateAIControls,
  WHEEL_OFFSETS,
  wrapDeltaX,
} from "./physics";
import { CameraState, drawEnhancedHud, formatOrdinalPlace, getFinishTierBadge, HudState, PerfStats, renderFrame, SCREEN_H, SCREEN_W } from "./renderer";
import { DifficultyTier, generateProceduralTrack } from "./trackGen";
import {
  ActionName,
  CheckeredFlagFx,
  ControlInput,
  FloatingPopup,
  LandscapeData,
  NetPlayerInfo,
  Particle,
  RaceSnapshotRider,
  RiderState,
  TrackData,
  WeatherType,
  WreckFx,
} from "./types";

const DEFAULT_TRACK_INDEX = 6; // CoastalRidge (matches Godot TRACKS[6])
const LIVE_ROTATION_TRACKS = [6, 11, 7, 12, 8, 13, 9, 14, 10, 1, 2, 4];
const DEFAULT_RIDER_COUNT = 100;
const FIXED_DT = 1 / 60;
const CAM_ZOOM_MIN = 0.54;
const CAM_ZOOM_MAX = 1.06;

// Critically-damped spring (C1-continuous, zero overshoot) for buttery Mario-style camera zoom & pan
function smoothDamp(
  current: number,
  target: number,
  velRef: { v: number },
  smoothTime: number,
  dt: number
): number {
  const st = Math.max(0.0001, smoothTime);
  const omega = 2.0 / st;
  const x = omega * dt;
  const exp = 1.0 / (1.0 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (velRef.v + omega * change) * dt;
  velRef.v = (velRef.v - omega * temp) * exp;
  return target + (change + temp) * exp;
}

interface DeadReckonRider {
  initialized: boolean;
  authX: number;
  authY: number;
  authVx: number;
  authVy: number;
  authAx: number;
  authAngle: number;
  authLanePos: number;
  authLap: number;
  snapTimeMs: number;
}

const KEY_TO_ACTION: Record<string, ActionName> = {
  KeyX: "gas",
  KeyW: "gas",
  KeyZ: "brake",
  ShiftLeft: "brake",
  Space: "turbo",
  ArrowLeft: "leanBack",
  KeyA: "leanBack",
  ArrowRight: "leanFwd",
  KeyD: "leanFwd",
  ArrowUp: "laneUp",
  ArrowDown: "laneDown",
  KeyS: "stunt",
};

export class HyperBikeApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound = new SoundEngine();
  private npe = new ControlsOnboarding();
  private net: NetplayClient;

  public sprites!: CoreSprites;
  public randomNames: string[] = [];
  public track!: TrackData;
  public landscape!: LandscapeData;

  public riders: RiderState[] = [];
  public raceOrder: number[] = [];
  public particles: Particle[] = [];
  public popups: FloatingPopup[] = [];
  public wreckFxs: WreckFx[] = [];
  public checkeredFlags: CheckeredFlagFx[] = [];
  public finishBannerRank = 0;
  private finishCelebrated = false;
  public wreckFlashTimer = 0;
  public wreckCount = 0;
  private multiWreckStreak = 0;
  private multiWreckTimer = 0;
  private lastTrackedRank = 0;
  private rankDelta = 0;
  private rankDeltaTimer = 0;
  public mySlot = 50;
  public spectateSlot = 0;
  public spectating = false;
  public phase: "racing" | "intermission" = "racing";
  public round = 1;
  public elapsed = 0;
  public comparisonTick = 0;
  public countdownTimer = 2.4;
  public launchBonusChecked = false;
  public lapStartTime = 0;
  public bestLapTime = 0;
  public lastLapSplit = 0;
  public lapSplitTimer = 0;
  public skillChain = new SkillChain();
  public flashback = new FlashbackBuffer();
  public draftingActive = false;
  public nemesisId = -1;
  public nemesisName = "";
  public nemesisAlertTimer = 0;
  public injuryAlpha = 0;
  public jumpBanner: "" | "Awesome jump!" | "Good jump!" | "Bad jump" = "";
  public jumpBannerTime = 0;
  public bannerText = "";
  public bannerColor = "#3ce87a";
  public bannerTimer = 0;
  public flashbackFxTimer = 0;
  public intermissionTimer = 0;
  public finishCountdown = -1;
  private roundWinnerSlot = -1;
  private roundWinnerPeerId = 0;
  private offlineSessionWins = 0;
  private lastAnnouncedCrownPeerId = 0;
  private lastCountdownDigit = 4;
  private flipAnnouncedAir = false;

  private localInput: ControlInput = emptyInput();
  private myDriverSkin = 0; // Randomized on join (or URL override), swappable anytime via [V] or #btn-driver!
  private myBikeSkin = 0; // Randomized on join (or URL override), swappable anytime via [B] or #btn-bike!
  public weather: WeatherType = "dust";
  private weatherOverride: WeatherType | null = null;
  private lightningAlpha = 0;
  private nextLightningTimer = 4.5;
  private pendingClientTurbo = false;
  private pendingClientStunt = false;
  private remoteInputs = new Map<number, ControlInput>();
  private peerToSlot = new Map<number, number>();
  private deadReckon = new Map<number, DeadReckonRider>();
  private isTouch = false;
  private npeContainer = document.getElementById("npe-controls")!;

  public cam: CameraState = { x: 0, y: 0, bgX: 0, prevBgX: 0, zoom: 1.0 };
  private camLookFrac = 0; // 0 = centered when stopped, ~0.25 = panned right at top speed (Mario-style)
  private camSpeedSmooth = 0;
  private camZoomVel = { v: 0 };
  private camLookVel = { v: 0 };
  private camXVel = { v: 0 };
  private camYVel = { v: 0 };
  private shakePhase = 0;
  private lastFrameMs = performance.now();
  private accum = 0;
  private netTickAccum = 0;
  private manualStepping = false;
  private autopilot = false;
  private genDifficulty: DifficultyTier | null = null;
  private genSeed = 0;
  private perfFrameCount = 0;
  private perfLastFpsMs = performance.now();
  private perfPhysMs = 0;
  private perfGaugeMs = 0;
  private lastKnownFps = 60;
  private snapCount = 0;
  private perfStats: PerfStats = { bgMs: 0, trackMs: 0, shadowMs: 0, riderMs: 0, nameMs: 0, fgHudMs: 0 };

  // DOM refs
  private topBarEl = document.getElementById("top-bar")!;
  private topBarBottomPx = 38;
  private liveDot = document.querySelector(".live-dot") as HTMLElement;
  private liveText = document.getElementById("live-text")!;
  private nameBtn = document.getElementById("btn-name") as HTMLButtonElement | null;
  private driverBtn = document.getElementById("btn-driver") as HTMLButtonElement;
  private bikeBtn = document.getElementById("btn-bike") as HTMLButtonElement;
  private weatherBtn = document.getElementById("btn-weather") as HTMLButtonElement;
  private fullscreenBtn = document.getElementById("btn-fullscreen") as HTMLButtonElement;
  private shareResultBtn = document.getElementById("btn-share-result") as HTMLButtonElement | null;
  private forceMuted = false;
  private autoUnmuteArmed = true;
  private roomParam: string | undefined = undefined;
  private spectateBanner = document.getElementById("spectate-banner")!;
  private intermissionBanner = document.getElementById("intermission-banner")!;
  private intermissionBadge = document.getElementById("intermission-badge")!;
  private intermissionTitle = document.getElementById("intermission-title")!;
  private intermissionSub = document.getElementById("intermission-sub")!;
  private intermissionBar = document.getElementById("intermission-bar")!;
  private podiumList = document.getElementById("podium-list")!;
  private touchOverlay = document.getElementById("touch-controls")!;

  private pendingNextRace: {
    track: number;
    riderCount: number;
    slots: Record<string, number>;
    players: NetPlayerInfo[];
  } | null = null;

  constructor() {
    this.canvas = document.getElementById("game") as HTMLCanvasElement;
    this.ctx = (this.canvas.getContext("2d", { alpha: false }) ||
      this.canvas.getContext("2d"))!;
    this.isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    this.npe.setTouchMode(this.isTouch);
    document.body.classList.toggle("touch-active", this.isTouch);
    if (this.isTouch) this.touchOverlay.classList.remove("hidden");

    const params = new URLSearchParams(window.location.search);
    const driverParam = (params.get("driver") || "").trim().toLowerCase();
    const bikeParam = (params.get("bike") || "").trim().toLowerCase();
    const pickFromList = (val: string, list: Array<{ id: string; badge: string }>): number | null => {
      if (!val) return null;
      const byId = list.findIndex((s) => s.id === val || s.badge.toLowerCase() === val);
      if (byId >= 0) return byId;
      const asNum = parseInt(val, 10);
      if (Number.isFinite(asNum)) return ((asNum % list.length) + list.length) % list.length;
      return null;
    };
    const explicitDriver = pickFromList(driverParam, DRIVER_SKINS);
    const explicitBike = pickFromList(bikeParam, BIKE_SKINS);
    // Every player (human & AI) starts with a random driver and random bike unless pinned via URL query!
    this.myDriverSkin = explicitDriver !== null ? explicitDriver : Math.floor(Math.random() * DRIVER_SKINS.length);
    this.myBikeSkin = explicitBike !== null ? explicitBike : Math.floor(Math.random() * BIKE_SKINS.length);
    this.syncDriverButtonLabel();
    this.syncBikeButtonLabel();

    const wxParam = (params.get("weather") || "").trim().toLowerCase();
    if (
      wxParam === "rain" ||
      wxParam === "storm" ||
      wxParam === "dust" ||
      wxParam === "fog" ||
      wxParam === "snow" ||
      wxParam === "clear"
    ) {
      this.weatherOverride = wxParam;
      this.weather = wxParam;
    }
    this.syncWeatherButtonLabel();

    const genParam = (params.get("gen") || "").toUpperCase();
    if (genParam === "EASY" || genParam === "MEDIUM" || genParam === "HARD" || genParam === "EXTREME") {
      this.genDifficulty = genParam as DifficultyTier;
      this.genSeed = parseInt(params.get("seed") || "", 10) || Math.floor(1000 + Math.random() * 9000);
    }
    const offlineParam = params.get("offline") === "1" || this.genDifficulty !== null;
    this.autopilot = params.get("autopilot") === "1";
    this.roomParam = (params.get("room") || "").trim() || undefined;
    this.forceMuted = params.get("mute") === "1";
    try {
      if (this.forceMuted || localStorage.getItem("hb_muted") === "1") {
        this.autoUnmuteArmed = false;
      }
    } catch {}
    const ridersParam = parseInt(params.get("riders") || "", 10);
    const hasExplicitRiders = Number.isFinite(ridersParam);
    const configuredRiders = hasExplicitRiders
      ? Math.max(5, Math.min(100, ridersParam))
      : DEFAULT_RIDER_COUNT;
    const resolveRiderCount = (serverCount?: number) =>
      hasExplicitRiders ? configuredRiders : Math.max(DEFAULT_RIDER_COUNT, serverCount || DEFAULT_RIDER_COUNT);
    const trackParam = parseInt(params.get("track") || "", 10);
    const initialTrack = Number.isFinite(trackParam) ? trackParam : DEFAULT_TRACK_INDEX;

    this.net = new NetplayClient({
      onStatus: (text, online) => {
        this.liveText.textContent = text;
        this.liveDot.classList.toggle("offline", !online);
        this.measureLayoutMetrics();
      },
      onJoined: (info) => {
        this.round = info.round;
        this.spectating = info.spectating;
        const rCount = resolveRiderCount(info.riderCount);
        if (info.isHost) {
          // Let RaceRoom authoritatively build fresh slots & broadcast start_race once to all peers (including Host)!
          this.net.sendStartRace(info.track, rCount, {});
        } else {
          this.startRace(info.track, rCount, info.slots, info.players, info.spectating);
        }
      },
      onPeerJoined: () => {
        this.refreshTelemetryDataset();
      },
      onPeerLeft: (peerId) => {
        const slot = this.peerToSlot.get(peerId);
        if (slot !== undefined && this.riders[slot]) {
          const r = this.riders[slot];
          r.isHuman = false;
          r.peerId = 0;
          r.speedMult = getAiSpeedMult(r.legacyId);
          r.accelMult = 0.86;
          r.name = this.randomNames[(r.legacyId * 37) % this.randomNames.length] || `AI ${slot + 1}`;
          this.peerToSlot.delete(peerId);
          this.remoteInputs.delete(peerId);
        }
        this.refreshTelemetryDataset();
      },
      onStartRace: (track, round, riderCount, slots, players) => {
        this.round = round;
        this.spectating = false;
        this.startRace(track, resolveRiderCount(riderCount), slots, players, false);
      },
      onNextRound: (track, round, riderCount, slots, players) => {
        this.round = round;
        this.enterIntermission(track, resolveRiderCount(riderCount), slots, players);
      },
      onHostMigrated: (_hostId, track, round, riderCount, slots, players) => {
        this.round = round;
        this.enterIntermission(track, resolveRiderCount(riderCount), slots, players);
      },
      onRemoteInput: (peerId, input) => {
        const prev = this.remoteInputs.get(peerId);
        // Preserve latched turbo/stunt edges until Host consumes them on the next 60 Hz physics tick!
        this.remoteInputs.set(peerId, {
          ...input,
          turbo: Boolean(input.turbo || prev?.turbo),
          stunt: Boolean(input.stunt || prev?.stunt),
        });
      },
      onSnapshot: (raceTime, snapRiders, finishCountdown) => {
        this.applySnapshot(raceTime, snapRiders, finishCountdown);
      },
      onCrownUpdated: (crownPeerId, crownWins) => {
        this.syncCrownToRiders(crownPeerId, crownWins);
      },
      onPeerRenamed: (peerId, newName) => {
        const slot = this.peerToSlot.get(peerId);
        if (slot !== undefined && this.riders[slot] && newName) {
          this.riders[slot].name = newName;
        }
        if (peerId === this.net.peerId && newName) {
          this.syncNameButtonLabel();
        }
      },
    });

    this.bindUI();
    this.boot(initialTrack, configuredRiders, offlineParam);
  }

  private async boot(initialTrack: number, riderCount: number, offlineOnly: boolean): Promise<void> {
    this.resize();
    window.addEventListener("resize", () => this.resize());
    window.visualViewport?.addEventListener("resize", () => this.resize());

    // Wait for custom font so canvas draw_string matches MegalopolisExtra from frame 1
    if (document.fonts) {
      await document.fonts.ready.catch(() => {});
      this.measureLayoutMetrics();
    }

    const [sprites, names, track] = await Promise.all([
      loadCoreSprites(),
      loadRandomNames(),
      loadTrack(initialTrack),
    ]);
    this.sprites = sprites;
    this.randomNames = names;
    this.track = track;
    this.landscape = await loadLandscape(TRACK_LIST[track.index].landscape);
    let savedName = "";
    try {
      savedName = (localStorage.getItem("hb_player_name") || "").trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, "").slice(0, 14);
    } catch {}
    this.net.myName =
      savedName || (names.length > 0 ? names[Math.floor(Math.random() * names.length)] : "CURTIS");
    this.syncNameButtonLabel();

    const defaultSlot = riderCount === 20 ? 10 : Math.floor(riderCount / 2);

    if (offlineOnly) {
      await this.startRace(
        initialTrack,
        riderCount,
        { "1": defaultSlot },
        [{ id: 1, name: this.net.myName, spectating: false }],
        false
      );
      this.liveText.textContent = `LOCAL · ${riderCount} RIDERS`;
    } else {
      // Connect to live room FIRST (with a 950ms fallback timeout) so online players get the single authoritative persistent 100-rider roster from frame 1 without a double-start reset!
      this.net.connect(this.roomParam);
      const deadline = performance.now() + 950;
      while (this.riders.length === 0 && performance.now() < deadline) {
        await new Promise((r) => setTimeout(r, 40));
      }
      if (this.riders.length === 0) {
        await this.startRace(
          initialTrack,
          riderCount,
          { "1": defaultSlot },
          [{ id: 1, name: this.net.myName, spectating: false }],
          false
        );
      }
    }

    // Background-tab watchdog: if this tab is the multiplayer Host and rAF is throttled because the tab is occluded/hidden,
    // keep stepping physics + snapshots at 1:1 real-time so foreground players never slow down!
    window.setInterval(() => {
      if (this.manualStepping) return;
      const now = performance.now();
      const sinceLast = (now - this.lastFrameMs) / 1000;
      if (sinceLast >= 0.048 && this.net.connected && this.net.isHost) {
        const dt = Math.min(0.25, sinceLast);
        this.lastFrameMs = now;
        this.accum = Math.min(FIXED_DT * 16, this.accum + dt);
        let steps = 0;
        while (this.accum >= FIXED_DT && steps < 15) {
          this.fixedUpdate(FIXED_DT);
          this.accum -= FIXED_DT;
          steps++;
        }
        this.refreshTelemetryDataset();
      }
    }, 40);

    requestAnimationFrame((now) => this.loop(now));
  }

  private getEffectiveDpr(): number {
    const rawDpr = window.devicePixelRatio || 1;
    // Cap internal framebuffer to ~900p equivalent so 9-layer parallax + 100 riders runs at locked 60 FPS even in software webviews
    const maxScale = Math.max(1, 900 / Math.max(1, Math.min(window.innerWidth, window.innerHeight)));
    return Math.min(rawDpr, maxScale, 1.25);
  }

  private resize(): void {
    const dpr = this.getEffectiveDpr();
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.measureLayoutMetrics();
  }

  private measureLayoutMetrics(): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortrait = vh > vw;
    document.body.classList.toggle("portrait-mode", isPortrait);
    if (this.topBarEl) {
      const rect = this.topBarEl.getBoundingClientRect();
      this.topBarBottomPx = Math.max(isPortrait ? 32 : 0, Math.ceil(rect.bottom));
    }
    if (isPortrait) {
      const hudScale = Math.min(vw / 470, vh / 780);
      const topOff = Math.ceil((this.topBarBottomPx + 8) / hudScale);
      const hudBottomPx = Math.round((topOff + 226) * hudScale);
      const specBtnTopPx = Math.round((topOff + 238) * hudScale);
      document.documentElement.style.setProperty("--portrait-hud-bottom", `${hudBottomPx}px`);
      document.documentElement.style.setProperty("--portrait-spectate-btn-top", `${specBtnTopPx}px`);
    } else {
      document.documentElement.style.removeProperty("--portrait-hud-bottom");
      document.documentElement.style.removeProperty("--portrait-spectate-btn-top");
    }
  }

  private getLogicalViewport(): { uiScale: number; logicalW: number; logicalH: number } {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const uiScale = Math.min(vw / SCREEN_W, vh / SCREEN_H);
    return {
      uiScale,
      logicalW: vw / uiScale,
      logicalH: vh / uiScale,
    };
  }

  private getHudViewport(): {
    isPortrait: boolean;
    hudScale: number;
    hudW: number;
    hudH: number;
    topOffset: number;
    touchBottomHud: number;
  } {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const isPortrait = vh > vw;
    if (!isPortrait) {
      const { uiScale, logicalW, logicalH } = this.getLogicalViewport();
      return {
        isPortrait: false,
        hudScale: uiScale,
        hudW: logicalW,
        hudH: logicalH,
        topOffset: 0,
        touchBottomHud: 0,
      };
    }
    // Readable portrait HUD coordinate space: 470 units wide so Telemetry Card (246) + Analog Gauge (184) sit side-by-side cleanly!
    const hudScale = Math.min(vw / 470, vh / 780);
    const hudW = vw / hudScale;
    const hudH = vh / hudScale;
    const topOffset = Math.ceil((this.topBarBottomPx + 8) / hudScale);
    const touchBottomHud = this.isTouch ? Math.ceil(132 / hudScale) : 0;
    return { isPortrait: true, hudScale, hudW, hudH, topOffset, touchBottomHud };
  }

  private syncSlots(slots: Record<string, number>, defaultSlot: number): void {
    this.peerToSlot.clear();
    let foundMine = false;
    for (const [pidStr, slot] of Object.entries(slots)) {
      const pid = Number(pidStr);
      this.peerToSlot.set(pid, slot);
      if (pid === this.net.peerId) {
        this.mySlot = slot;
        foundMine = true;
      }
    }
    if (!foundMine && !this.spectating) {
      this.mySlot = defaultSlot;
    }
  }

  public async startRace(
    trackIdx: number,
    riderCount: number,
    slots: Record<string, number>,
    players: NetPlayerInfo[],
    isSpectating: boolean
  ): Promise<void> {
    const nextTrack = this.genDifficulty
      ? generateProceduralTrack(this.genSeed + this.round - 1, this.genDifficulty, trackIdx)
      : await loadTrack(trackIdx);
    const landName =
      this.genDifficulty === "EASY"
        ? "motocross1"
        : this.genDifficulty === "MEDIUM"
          ? "motocross2"
          : this.genDifficulty
            ? "motocross3"
            : TRACK_LIST[nextTrack.index].landscape;
    const nextLand = await loadLandscape(landName);
    for (const o of nextTrack.obstacles) o.hit = false;

    this.track = nextTrack;
    this.landscape = nextLand;
    this.weather = this.weatherOverride ?? this.pickDynamicWeather(nextTrack, landName, this.round);
    this.lightningAlpha = 0;
    this.nextLightningTimer = 2.8 + Math.random() * 4.0;
    this.syncWeatherButtonLabel();
    this.spectating = isSpectating;
    this.phase = "racing";
    this.elapsed = 0;
    this.comparisonTick = 0;
    this.countdownTimer = 2.4;
    this.lastCountdownDigit = 4;
    this.bannerText = "";
    this.bannerTimer = 0;
    this.flipAnnouncedAir = false;
    this.flashbackFxTimer = 0;
    this.launchBonusChecked = false;
    this.lapStartTime = 0;
    this.bestLapTime = 0;
    this.lastLapSplit = 0;
    this.lapSplitTimer = 0;
    this.finishCountdown = -1;
    this.roundWinnerSlot = -1;
    this.roundWinnerPeerId = 0;
    this.particles = [];
    this.popups = [];
    this.wreckFxs = [];
    this.checkeredFlags = [];
    this.finishBannerRank = 0;
    this.finishCelebrated = false;
    this.deadReckon.clear();
    this.wreckFlashTimer = 0;
    this.wreckCount = 0;
    this.multiWreckStreak = 0;
    this.multiWreckTimer = 0;
    this.lastTrackedRank = 0;
    this.rankDelta = 0;
    this.rankDeltaTimer = 0;
    this.jumpBanner = "";
    this.jumpBannerTime = 0;
    this.injuryAlpha = 0;
    this.nemesisId = -1;
    this.nemesisName = "";
    this.nemesisAlertTimer = 0;
    this.draftingActive = false;
    this.skillChain.resetSession();
    this.flashback.reset(3);

    const activeRiders = Math.max(5, Math.min(100, riderCount));
    const defaultSlot = activeRiders === 20 ? 10 : Math.floor(activeRiders / 2);
    this.syncSlots(slots, defaultSlot);

    const humanSlotMap: Record<number, { peerId: number; name: string }> = {};
    for (const p of players) {
      const slot = slots[String(p.id)];
      if (slot !== undefined && !p.spectating) {
        humanSlotMap[slot] = { peerId: p.id, name: p.name };
      }
    }

    this.riders = createRiders(
      activeRiders,
      this.mySlot,
      this.track,
      this.sprites.basePose,
      this.randomNames,
      humanSlotMap,
      this.myDriverSkin,
      this.myBikeSkin
    );
    this.syncCrownToRiders(this.net.crownPeerId, this.net.crownWins);
    this.raceOrder = Array.from({ length: activeRiders }, (_, idx) => idx);
    this.updateRaceRank();

    this.spectateSlot = 0;
    this.intermissionBanner.classList.add("hidden");
    this.spectateBanner.classList.toggle("hidden", !this.spectating);

    if (this.spectating || this.isTouch) {
      this.npe.hide();
    } else {
      this.npe.show(false);
    }

    const focus = this.getFocusRider();
    const portraitMult = window.innerHeight > window.innerWidth ? 0.62 : 1.0;
    this.cam.zoom = CAM_ZOOM_MIN * portraitMult;
    this.camLookFrac = 0;
    this.camSpeedSmooth = 0;
    this.camZoomVel.v = 0;
    this.camLookVel.v = 0;
    this.camXVel.v = 0;
    this.camYVel.v = 0;
    // Start zoomed-in and centered on the stopped bike at the starting line!
    this.cam.x = focus.x - SCREEN_W * 0.5;
    this.cam.y = focus.y + 45.0 - SCREEN_H * 0.5;
    this.cam.bgX = this.cam.x;
    this.cam.prevBgX = this.cam.x;
    this.refreshTelemetryDataset();
  }

  private enterIntermission(
    nextTrackIdx: number,
    nextRiderCount: number,
    nextSlots: Record<string, number>,
    players: NetPlayerInfo[]
  ): void {
    this.phase = "intermission";
    this.intermissionTimer = 4.0;
    this.spectateBanner.classList.add("hidden");
    this.intermissionBanner.classList.remove("hidden");

    this.skillChain.bank();
    const sorted = this.riders.slice().sort((a, b) => a.rank - b.rank);
    const me = this.riders[this.mySlot];
    if (!this.spectating && me) {
      this.triggerPlayerFinishCelebration(me.rank);
    }
    const nextAssignedSlot =
      nextSlots[String(this.net.peerId)] ??
      (!this.net.connected ? nextSlots["1"] : undefined);
    const nextGridPos =
      nextAssignedSlot !== undefined ? nextAssignedSlot + 1 : me ? me.rank : undefined;
    const tier = !this.spectating && me ? getFinishTierBadge(me.rank) : null;
    this.intermissionBadge.textContent = tier ? tier.label : "CHECKERED FLAG";
    this.intermissionTitle.textContent =
      !this.spectating && me ? `${formatOrdinalPlace(me.rank)} PLACE!` : "RACE COMPLETE";
    const nextMeta = TRACK_LIST[nextTrackIdx % TRACK_LIST.length];
    const gridNote = nextGridPos !== undefined ? ` · Starting #${nextGridPos}` : "";
    this.intermissionSub.textContent = `Next: ${nextMeta.name} (Rd ${this.round})${gridNote} in 4s...`;
    this.intermissionBar.style.width = "100%";

    this.podiumList.innerHTML = "";
    const addRow = (r: RiderState) => {
      const row = document.createElement("div");
      const medalClass = r.rank === 1 ? " gold" : r.rank === 2 ? " silver" : r.rank === 3 ? " bronze" : "";
      const meClass = r.id === this.mySlot && !this.spectating ? " me" : "";
      row.className = "podium-row" + medalClass + meClass;
      const pct = Math.max(0, Math.min(99, Math.round(((r.lap * this.track.length + Math.max(0, r.x)) / Math.max(1, this.track.length * this.track.laps)) * 100)));
      const timeTxt = r.finished ? `${r.finishTime.toFixed(2)}s` : `Lap ${Math.min(this.track.laps, r.lap + 1)} · ${pct}%`;
      const crownIcon = r.hasCrown ? "👑 " : "";
      row.innerHTML = `<span>#${r.rank}  ${crownIcon}${r.name}</span><span>${timeTxt}</span>`;
      this.podiumList.appendChild(row);
    };
    const top5 = sorted.slice(0, 5);
    top5.forEach(addRow);
    if (!this.spectating && me && !top5.some((r) => r.id === me.id)) {
      const div = document.createElement("div");
      div.className = "podium-divider";
      div.textContent = "• • •";
      this.podiumList.appendChild(div);
      addRow(me);
    }

    this.pendingNextRace = { track: nextTrackIdx, riderCount: nextRiderCount, slots: nextSlots, players };
    this.refreshTelemetryDataset();
  }

  private syncCrownToRiders(crownPeerId = this.net.crownPeerId, crownWins = this.net.crownWins): void {
    if (this.riders.length === 0) return;
    let crownedRider: RiderState | null = null;
    for (let i = 0; i < this.riders.length; i++) {
      const r = this.riders[i];
      if (this.net.connected) {
        r.hasCrown = Boolean(r.isHuman && r.peerId > 0 && r.peerId === crownPeerId && crownWins > 0);
      } else {
        r.hasCrown = Boolean(!this.spectating && r.id === this.mySlot && this.offlineSessionWins > 0);
      }
      if (r.hasCrown) crownedRider = r;
    }
    if (this.net.connected && crownPeerId > 0 && crownWins > 0 && crownPeerId !== this.lastAnnouncedCrownPeerId) {
      this.lastAnnouncedCrownPeerId = crownPeerId;
      if (crownedRider) {
        this.spawnPopup(crownedRider, `👑 CHAMPION (${crownWins}W)!`, "#ffd24c");
      }
    } else if (crownPeerId === 0) {
      this.lastAnnouncedCrownPeerId = 0;
    }
    this.refreshTelemetryDataset();
  }

  public getFocusRider(): RiderState {
    if (this.spectating) {
      return this.riders[this.spectateSlot] || this.riders[0];
    }
    return this.riders[this.mySlot] || this.riders[0];
  }

  private spawnPopup(r: RiderState, text: string, color: string): void {
    if (this.popups.length > 8) this.popups.shift();
    this.popups.push({
      x: r.x,
      y: r.y - 68,
      z: r.lanePos * 100 + 50,
      text,
      color,
      age: 0,
      life: 1.15,
    });
  }

  private spawnVictoryCheckeredFlags(): void {
    this.checkeredFlags = [];
    for (let i = 0; i < 30; i++) {
      const fromLeft = i % 2 === 0;
      this.checkeredFlags.push({
        x: fromLeft ? -0.05 - Math.random() * 0.25 : 1.05 + Math.random() * 0.25,
        y: 0.08 + Math.random() * 0.84,
        vx: (fromLeft ? 1 : -1) * (0.14 + Math.random() * 0.22),
        vy: -0.08 + Math.random() * 0.16,
        size: 20 + Math.random() * 18,
        angle: (Math.random() - 0.5) * 0.55,
        angVel: (Math.random() - 0.5) * 1.4,
        wavePhase: Math.random() * Math.PI * 2,
        waveSpeed: 0.16 + Math.random() * 0.14,
      });
    }
  }

  private triggerPlayerFinishCelebration(rank: number): void {
    const clampedRank = Math.max(1, Math.min(this.riders.length, Math.round(rank)));
    this.finishBannerRank = clampedRank;
    if (this.finishCelebrated) return;
    this.finishCelebrated = true;
    const me = this.riders[this.mySlot];
    if (clampedRank === 1) {
      this.sound.playFanfare(true);
      this.spawnVictoryCheckeredFlags();
      if (me) this.spawnFinishConfetti(me);
    } else if (clampedRank <= 3) {
      this.sound.playFanfare(true);
      if (me) this.spawnFinishConfetti(me);
    } else if (clampedRank <= 50) {
      this.sound.playGoodJump(clampedRank <= 10);
    }
  }

  private updateCheckeredFlags(dt: number): void {
    if (this.checkeredFlags.length === 0) return;
    for (let i = 0; i < this.checkeredFlags.length; i++) {
      const f = this.checkeredFlags[i];
      f.x += f.vx * dt;
      f.y += (f.vy + Math.sin(this.comparisonTick * 0.06 + f.wavePhase) * 0.05) * dt;
      f.angle += f.angVel * dt * 0.35;
      if (f.angle > 0.65 || f.angle < -0.65) f.angVel = -f.angVel;
      if (f.vx > 0 && f.x > 1.15) {
        f.x = -0.12;
        f.y = 0.08 + Math.random() * 0.84;
      } else if (f.vx < 0 && f.x < -0.15) {
        f.x = 1.12;
        f.y = 0.08 + Math.random() * 0.84;
      }
      if (f.y < 0.03) {
        f.y = 0.03;
        f.vy = Math.abs(f.vy);
      } else if (f.y > 0.95) {
        f.y = 0.95;
        f.vy = -Math.abs(f.vy);
      }
    }
  }

  private spawnFinishConfetti(r: RiderState): void {
    const colors = ["#ffd24c", "#4cf2ff", "#ff5577", "#3ce87a", "#ffffff"];
    for (let i = 0; i < 42; i++) {
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 160 + Math.random() * 260;
      this.particles.push({
        x: r.x + (Math.random() * 60 - 30),
        y: r.y - 30,
        z: r.lanePos * 100 + 50,
        vx: Math.cos(ang) * spd + r.vx * 0.3,
        vy: Math.sin(ang) * spd - 90,
        age: 0,
        life: 1.4 + Math.random() * 0.7,
        size: 7 + Math.random() * 5,
        kind: 5,
        color: colors[i % colors.length],
      });
    }
  }

  private addCameraShake(mag: number): void {
    this.cam.shakeMag = Math.min(14, Math.max(this.cam.shakeMag || 0, mag));
  }

  private triggerFlashback(): void {
    if (this.spectating || this.phase !== "racing") return;
    const me = this.riders[this.mySlot];
    if (!me || me.finished) return;
    const snap = this.flashback.popRewind();
    if (!snap) return;

    const safeY = Math.min(snap.y, groundHeight(this.track, snap.x) - 44.0);
    resetRiderAt(me, snap.x, safeY, this.sprites.basePose);
    me.vx = Math.max(120, snap.vx);
    me.vy = Math.min(0, snap.vy);
    me.wheels[0].vx = me.vx;
    me.wheels[1].vx = me.vx;
    me.angle = Math.max(-0.35, Math.min(0.35, wrapAngle(snap.angle)));
    me.angVel = 0;
    me.lanePos = snap.lanePos;
    me.lane = Math.max(0, Math.min(4, Math.round(snap.lanePos)));
    me.lap = snap.lap;
    me.rideBoost.meter = snap.boost;
    me.heat = snap.heat;
    me.invulnTimer = 1.25;
    this.injuryAlpha = 0;
    this.flashbackFxTimer = 0.55;
    this.addCameraShake(5);
    this.sound.playFlashback();
    this.skillChain.breakChain();
  }

  private bindUI(): void {
    window.addEventListener("keydown", (e) => {
      if (this.spectating && (e.code === "ArrowRight" || e.code === "Tab")) {
        e.preventDefault();
        this.cycleSpectate(1);
        return;
      }
      if (this.spectating && e.code === "ArrowLeft") {
        e.preventDefault();
        this.cycleSpectate(-1);
        return;
      }
      if (e.code === "KeyF" && !e.repeat) {
        e.preventDefault();
        this.triggerFlashback();
        return;
      }
      if (e.code === "KeyV" && !e.repeat) {
        e.preventDefault();
        this.cycleDriverSkin();
        return;
      }
      if (e.code === "KeyB" && !e.repeat) {
        e.preventDefault();
        this.cycleBikeSkin();
        return;
      }
      if (e.code === "KeyG" && !e.repeat) {
        e.preventDefault();
        this.cycleWeather();
        return;
      }
      if (e.code === "KeyC" && !e.repeat && !this.spectating) {
        const me = this.riders[this.mySlot];
        if (me && !me.ragdoll) bailRider(me, this.sprites.basePose);
        return;
      }
      const action = KEY_TO_ACTION[e.code];
      if (!action) return;
      e.preventDefault();
      this.setAction(action, true);
    });

    window.addEventListener("keyup", (e) => {
      const action = KEY_TO_ACTION[e.code];
      if (!action) return;
      e.preventDefault();
      this.setAction(action, false);
    });

    window.addEventListener("blur", () => {
      this.localInput = emptyInput();
      if (!this.spectating && this.net.connected && !this.net.isHost) {
        this.flushClientInputToHost();
      }
    });

    // Multi-touch controls
    const activePointers = new Map<number, ActionName>();
    this.touchOverlay.querySelectorAll<HTMLButtonElement>(".tbtn[data-action]").forEach((btn) => {
      const action = btn.dataset.action as ActionName;
      btn.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        activePointers.set(e.pointerId, action);
        btn.classList.add("pressed");
        this.setAction(action, true);
      });
      const release = (e: PointerEvent) => {
        if (activePointers.get(e.pointerId) === action) {
          activePointers.delete(e.pointerId);
          btn.classList.remove("pressed");
          this.setAction(action, false);
        }
      };
      btn.addEventListener("pointerup", release);
      btn.addEventListener("pointercancel", release);
    });

    document.getElementById("btn-touch-rew")!.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.triggerFlashback();
    });

    this.driverBtn.addEventListener("click", () => {
      this.cycleDriverSkin();
      this.driverBtn.blur();
    });
    this.bikeBtn.addEventListener("click", () => {
      this.cycleBikeSkin();
      this.bikeBtn.blur();
    });
    this.weatherBtn.addEventListener("click", () => {
      this.cycleWeather();
      this.weatherBtn.blur();
    });

    const btnMute = document.getElementById("btn-mute")!;
    btnMute.addEventListener("click", () => {
      this.autoUnmuteArmed = false;
      const muted = this.sound.toggleMute();
      btnMute.textContent = muted ? "🔇" : "🔊";
      try {
        localStorage.setItem("hb_muted", muted ? "1" : "0");
      } catch {}
    });

    // Auto-unmute on first gameplay keypress/tap so social-media players immediately hear the engine & SFX
    const tryAutoUnmute = (ev: Event) => {
      if (!this.autoUnmuteArmed || this.forceMuted) return;
      const target = ev.target as HTMLElement | null;
      if (target && target.closest("#btn-mute")) return;
      this.autoUnmuteArmed = false;
      if (this.sound.isMuted()) {
        this.sound.setMuted(false);
        btnMute.textContent = "🔊";
      }
    };
    window.addEventListener("keydown", tryAutoUnmute, { passive: true });
    window.addEventListener("pointerdown", tryAutoUnmute, { passive: true });

    if (this.nameBtn) {
      this.nameBtn.addEventListener("click", () => {
        const current = this.net.myName || "RIDER";
        const entered = window.prompt("Enter your rider name (max 14 chars):", current);
        if (entered !== null) {
          const clean = entered.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, "").slice(0, 14);
          if (clean) {
            this.net.sendRename(clean);
            try {
              localStorage.setItem("hb_player_name", clean);
            } catch {}
            const me = this.riders[this.mySlot];
            if (me && !this.spectating) me.name = clean;
            this.syncNameButtonLabel();
          }
        }
        this.nameBtn?.blur();
      });
    }

    if (this.shareResultBtn) {
      this.shareResultBtn.addEventListener("click", async () => {
        const me = this.riders[this.mySlot];
        const rank = Math.max(1, Math.min(this.riders.length || 100, me?.rank || 1));
        const total = this.riders.length || 100;
        const trackName = this.track?.name || "HyperBike";
        const medal = rank === 1 ? "🏆" : rank <= 3 ? "🥇" : "🏁";
        const shareText = `${medal} Finished ${formatOrdinalPlace(rank)} / ${total} on ${trackName} in HyperBike! Play live 100-player motocross: https://hyperbike-game.pages.dev`;
        try {
          if (navigator.share) {
            await navigator.share({ title: "HyperBike", text: shareText, url: "https://hyperbike-game.pages.dev" });
          } else if (navigator.clipboard) {
            await navigator.clipboard.writeText(shareText);
          }
          if (this.shareResultBtn) {
            this.shareResultBtn.textContent = "COPIED TO CLIPBOARD! ✓";
            this.shareResultBtn.classList.add("copied");
            window.setTimeout(() => {
              if (this.shareResultBtn) {
                this.shareResultBtn.textContent = "SHARE RESULT";
                this.shareResultBtn.classList.remove("copied");
              }
            }, 2200);
          }
        } catch {}
      });
    }

    const btnTouch = document.getElementById("btn-touch")!;
    btnTouch.classList.toggle("active", this.isTouch);
    btnTouch.addEventListener("click", () => {
      this.isTouch = !this.isTouch;
      this.touchOverlay.classList.toggle("hidden", !this.isTouch);
      document.body.classList.toggle("touch-active", this.isTouch);
      this.npe.setTouchMode(this.isTouch);
      if (this.isTouch) {
        this.npe.hide();
      } else if (!this.spectating) {
        this.npe.show(false);
      }
      btnTouch.classList.toggle("active", this.isTouch);
      this.measureLayoutMetrics();
      btnTouch.blur();
    });

    if (this.fullscreenBtn) {
      this.fullscreenBtn.addEventListener("click", () => {
        this.toggleFullscreen();
        this.fullscreenBtn.blur();
      });
    }
    const onFullscreenChange = () => {
      this.syncFullscreenButtonState();
      this.resize();
      window.setTimeout(() => this.resize(), 120);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    this.syncFullscreenButtonState();

    const btnHelp = document.getElementById("btn-help")!;
    btnHelp.addEventListener("click", () => {
      this.npe.toggle();
      btnHelp.blur();
    });

    document.getElementById("btn-next-cam")!.addEventListener("click", () => {
      this.cycleSpectate(1);
    });
  }

  private isFullscreenActive(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  private syncFullscreenButtonState(): void {
    if (!this.fullscreenBtn) return;
    const active = this.isFullscreenActive();
    this.fullscreenBtn.classList.toggle("active", active);
    this.fullscreenBtn.title = active ? "Exit Fullscreen" : "Enter Fullscreen";
    this.fullscreenBtn.setAttribute("aria-label", active ? "Exit Fullscreen" : "Enter Fullscreen");
    this.fullscreenBtn.innerHTML = active
      ? `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5V6H2.5M10 2.5V6h3.5M13.5 10H10v3.5M2.5 10H6v3.5" /></svg>`
      : `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>`;
  }

  public toggleFullscreen(): void {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (this.isFullscreenActive()) {
        if (doc.exitFullscreen) {
          doc.exitFullscreen().catch(() => {});
        } else if (doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
      } else {
        if (root.requestFullscreen) {
          root.requestFullscreen({ navigationUI: "hide" }).catch(() => {});
        } else if (root.webkitRequestFullscreen) {
          root.webkitRequestFullscreen();
        } else {
          window.scrollTo(0, 1);
        }
      }
    } catch {
      // Ignore sandbox/webview restrictions gracefully
    }
  }

  private syncDriverButtonLabel(): void {
    const meta = DRIVER_SKINS[((this.myDriverSkin % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length];
    if (this.driverBtn) {
      this.driverBtn.textContent = `RIDER: ${meta.badge}`;
    }
    this.measureLayoutMetrics();
  }

  private syncBikeButtonLabel(): void {
    const meta = BIKE_SKINS[((this.myBikeSkin % BIKE_SKINS.length) + BIKE_SKINS.length) % BIKE_SKINS.length];
    if (this.bikeBtn) {
      this.bikeBtn.textContent = `BIKE: ${meta.badge}`;
    }
    this.measureLayoutMetrics();
  }

  public cycleDriverSkin(nextIndex?: number): void {
    this.myDriverSkin =
      nextIndex !== undefined
        ? ((nextIndex % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length
        : (this.myDriverSkin + 1) % DRIVER_SKINS.length;
    this.syncDriverButtonLabel();
    const me = this.riders[this.mySlot];
    if (me && !this.spectating) {
      me.driverSkin = this.myDriverSkin;
      this.popups = this.popups.filter((p) => !p.text.startsWith("DRIVER: "));
      this.spawnPopup(me, `DRIVER: ${DRIVER_SKINS[this.myDriverSkin].name.toUpperCase()}`, "#4cf2ff");
    }
    if (!this.spectating && this.net.connected && !this.net.isHost) {
      this.flushClientInputToHost();
    }
    this.refreshTelemetryDataset();
  }

  private pickDynamicWeather(track: TrackData, landName: string, roundNum: number): WeatherType {
    const id = track.id;
    if (id === "MuddyGauntlet" || id === "InfernoGauntlet" || id === "HyperFinale") return "storm";
    if (id === "ApexSupercross" || id === "AfraidOfHeights") return roundNum % 2 === 0 ? "fog" : "rain";
    if (id === "SkylineStunts") return "snow";
    if (landName === "motocross2" || id === "RhythmDunes" || id === "CanyonRun") {
      return roundNum % 3 === 0 ? "rain" : "dust";
    }
    if (landName === "motocross3") {
      return roundNum % 3 === 0 ? "fog" : roundNum % 2 === 0 ? "storm" : "rain";
    }
    // Rotate vivid environmental weather across rounds on coastal/procedural tracks
    const cycle: WeatherType[] = ["dust", "rain", "storm", "fog", "snow"];
    return cycle[(Math.max(1, roundNum) + track.index) % cycle.length];
  }

  private getBiomeIndex(): 0 | 1 | 2 {
    const ln = this.landscape?.name || "motocross1";
    return ln === "motocross2" ? 1 : ln === "motocross3" ? 2 : 0;
  }

  private syncWeatherButtonLabel(): void {
    if (!this.weatherBtn) return;
    const icons: Record<WeatherType, string> = {
      dust: "🌪️",
      rain: "🌧️",
      storm: "⛈️",
      fog: "🌫️",
      snow: "❄️",
      clear: "☀️",
    };
    this.weatherBtn.textContent = icons[this.weather] || "🌪️";
    this.weatherBtn.title = `Weather: ${this.weather.toUpperCase()} [G]`;
  }

  public cycleWeather(): void {
    const order: WeatherType[] = ["dust", "rain", "storm", "fog", "snow", "clear"];
    const next = order[(order.indexOf(this.weather) + 1) % order.length];
    this.weather = next;
    this.weatherOverride = next;
    if (next === "storm") {
      this.lightningAlpha = 0.85;
      this.nextLightningTimer = 3.2;
    } else {
      this.lightningAlpha = 0;
    }
    this.syncWeatherButtonLabel();
    const me = this.getFocusRider();
    if (me) {
      this.popups = this.popups.filter((p) => !p.text.startsWith("WEATHER: "));
      const labels: Record<WeatherType, string> = {
        dust: "DUST GUSTS",
        rain: "DRIVING RAIN",
        storm: "THUNDERSTORM",
        fog: "ROLLING FOG",
        snow: "ALPINE SNOW",
        clear: "CLEAR SKIES",
      };
      this.spawnPopup(me, `WEATHER: ${labels[next]}`, "#7dd3fc");
    }
    this.refreshTelemetryDataset();
  }

  private syncNameButtonLabel(): void {
    if (!this.nameBtn) return;
    const label = (this.net?.myName || "RIDER").slice(0, 10);
    this.nameBtn.textContent = `✎ ${label}`;
    this.nameBtn.title = `Rider Name: ${this.net?.myName || "RIDER"} (click to rename)`;
  }

  public cycleBikeSkin(nextIndex?: number): void {
    this.myBikeSkin =
      nextIndex !== undefined
        ? ((nextIndex % BIKE_SKINS.length) + BIKE_SKINS.length) % BIKE_SKINS.length
        : (this.myBikeSkin + 1) % BIKE_SKINS.length;
    this.syncBikeButtonLabel();
    const me = this.riders[this.mySlot];
    if (me && !this.spectating) {
      me.bikeSkin = this.myBikeSkin;
      this.popups = this.popups.filter((p) => !p.text.startsWith("BIKE: "));
      this.spawnPopup(me, `BIKE: ${BIKE_SKINS[this.myBikeSkin].name.toUpperCase()}`, "#ffd24c");
    }
    if (!this.spectating && this.net.connected && !this.net.isHost) {
      this.flushClientInputToHost();
    }
    this.refreshTelemetryDataset();
  }

  private cycleSpectate(dir: number): void {
    if (this.riders.length === 0) return;
    this.spectateSlot = (this.spectateSlot + dir + this.riders.length) % this.riders.length;
  }

  public setAction(action: ActionName, pressed: boolean): void {
    const changed = this.localInput[action] !== pressed;
    this.localInput[action] = pressed;
    if (!this.spectating) {
      this.npe.setActionPressed(action, pressed);
    }

    if (pressed && !this.spectating) {
      if (action === "turbo") this.pendingClientTurbo = true;
      if (action === "stunt") this.pendingClientStunt = true;

      const me = this.riders[this.mySlot];
      if (me) {
        if (action === "turbo") {
          if (activateRideBoost(me.rideBoost)) {
            this.sound.playTurbo();
            this.addCameraShake(5.5);
          }
        } else if (action === "stunt") {
          if (
            this.sprites.stuntFrames.length > 0 &&
            !me.ragdoll &&
            !me.grounded &&
            Math.abs(me.angVel) < 1.25 * Math.PI &&
            Math.abs(wrapAngle(me.angle)) < Math.PI / 4 &&
            me.stuntTick < 0
          ) {
            me.stuntTick = 0;
          }
        }
      }
    }

    // Immediate low-latency input dispatch to Host on any key press/release edge!
    if (changed && !this.spectating && this.net.connected && !this.net.isHost) {
      this.flushClientInputToHost();
    }
  }

  private flushClientInputToHost(): void {
    this.net.sendInputToHost({
      ...this.localInput,
      turbo: this.localInput.turbo || this.pendingClientTurbo,
      stunt: this.localInput.stunt || this.pendingClientStunt,
      driverSkin: this.myDriverSkin,
      bikeSkin: this.myBikeSkin,
    });
    this.pendingClientTurbo = false;
    this.pendingClientStunt = false;
  }

  private loop(nowMs: number): void {
    const tp0 = performance.now();
    const frameDt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    if (!this.manualStepping) {
      this.lastFrameMs = nowMs;
      this.accum = Math.min(FIXED_DT * 5.5, this.accum + frameDt);

      let steps = 0;
      while (this.accum >= FIXED_DT && steps < 5) {
        this.fixedUpdate(FIXED_DT);
        this.accum -= FIXED_DT;
        steps++;
      }
    } else {
      this.lastFrameMs = nowMs;
    }
    this.perfPhysMs = performance.now() - tp0;

    // Sub-tick dead-reckoned visual extrapolation so 60Hz/90Hz/120Hz/144Hz screens render with zero 60Hz cadence judder!
    const subDt =
      this.manualStepping || this.phase !== "racing" || this.countdownTimer > 0
        ? 0
        : Math.max(0, Math.min(FIXED_DT, this.accum));
    if (!this.manualStepping && this.phase === "racing") {
      this.updateCamera(frameDt, subDt);
    }
    this.render(subDt);

    this.perfFrameCount++;
    if (this.perfFrameCount >= 20) {
      const elapsedWall = Math.max(1, performance.now() - this.perfLastFpsMs);
      this.lastKnownFps = Math.round((this.perfFrameCount * 1000) / elapsedWall);
      this.perfFrameCount = 0;
      this.perfLastFpsMs = performance.now();
      this.refreshTelemetryDataset();
    }

    requestAnimationFrame((t) => this.loop(t));
  }

  private refreshTelemetryDataset(): void {
    this.canvas.dataset.perf = JSON.stringify({
      fps: this.lastKnownFps,
      t: +this.elapsed.toFixed(2),
      phys: +this.perfPhysMs.toFixed(2),
      bg: +this.perfStats.bgMs.toFixed(2),
      trk: +this.perfStats.trackMs.toFixed(2),
      shd: +this.perfStats.shadowMs.toFixed(2),
      rdr: +this.perfStats.riderMs.toFixed(2),
      nam: +this.perfStats.nameMs.toFixed(2),
      hud: +this.perfStats.fgHudMs.toFixed(2),
      gge: +this.perfGaugeMs.toFixed(2),
    });
    const myRider = this.riders[this.mySlot];
    // Count unique (driverSkin, bikeSkin) combos across all 100 riders for instant variety verification
    const uniqueCombos = new Set(this.riders.map((r) => `${r.driverSkin}:${r.bikeSkin}`)).size;
    this.canvas.dataset.mp = JSON.stringify({
      peerId: this.net.peerId,
      myName: (!this.spectating && myRider ? myRider.name : this.net.myName) || this.net.myName,
      hostId: this.net.hostId,
      isHost: this.net.isHost,
      connected: this.net.connected,
      players: this.net.players.length,
      rtcOpen: this.net.getOpenRtcCount(),
      round: this.round,
      phase: this.phase,
      track: this.track?.id || "",
      spectating: this.spectating,
      mySlot: this.mySlot,
      driverSkin: myRider?.driverSkin ?? this.myDriverSkin,
      driverId: DRIVER_SKINS[((myRider?.driverSkin ?? this.myDriverSkin) % DRIVER_SKINS.length + DRIVER_SKINS.length) % DRIVER_SKINS.length].id,
      bikeSkin: myRider?.bikeSkin ?? this.myBikeSkin,
      bikeId: BIKE_SKINS[((myRider?.bikeSkin ?? this.myBikeSkin) % BIKE_SKINS.length + BIKE_SKINS.length) % BIKE_SKINS.length].id,
      weather: this.weather,
      particles: this.particles.length,
      crownPeerId: this.net.connected ? this.net.crownPeerId : this.offlineSessionWins > 0 ? 1 : 0,
      crownWins: this.net.connected ? this.net.crownWins : this.offlineSessionWins,
      myHasCrown: Boolean(myRider?.hasCrown),
      uniqueCombos,
      laps: this.track?.laps ?? 5,
      wrecks: this.wreckCount,
      finishCountdown: this.finishCountdown >= 0 ? +this.finishCountdown.toFixed(1) : -1,
      finishBannerRank: this.finishBannerRank,
      checkeredFlags: this.checkeredFlags.length,
      boostMeter: Math.round(myRider?.rideBoost.meter ?? 0),
      maxBoostMeter: Math.round(myRider?.rideBoost.maxMeter ?? FULL_METER),
      rttMs: Math.round(this.net.rttMs),
      rank: myRider?.rank ?? 0,
      lanePos: +(myRider?.lanePos ?? 0).toFixed(2),
      grounded: Boolean(myRider?.grounded),
      x: Math.round(myRider?.x ?? 0),
      lap: myRider?.lap ?? 0,
      riders: this.riders.length,
    });
  }

  public stepManualTicks(ticks: number): void {
    this.manualStepping = true;
    for (let i = 0; i < ticks; i++) {
      this.fixedUpdate(FIXED_DT);
      this.updateCamera(FIXED_DT, 0);
    }
    this.render(0);
  }

  private fixedUpdate(dt: number): void {
    if (!this.track || !this.sprites || this.riders.length === 0) return;

    const isSimAuthority = !this.net.connected || this.net.isHost;

    if (this.phase === "intermission") {
      this.comparisonTick += 1;
      this.updateCheckeredFlags(dt);
      this.intermissionTimer -= dt;
      if (this.pendingNextRace) {
        const nextMeta = TRACK_LIST[this.pendingNextRace.track % TRACK_LIST.length];
        const assignedSlot =
          this.pendingNextRace.slots[String(this.net.peerId)] ??
          (!this.net.connected ? this.pendingNextRace.slots["1"] : undefined);
        const gridNote = assignedSlot !== undefined ? ` · Starting #${assignedSlot + 1}` : "";
        this.intermissionSub.textContent = `Next: ${nextMeta.name} (Rd ${this.round})${gridNote} in ${Math.max(
          0,
          Math.ceil(this.intermissionTimer)
        )}s...`;
        this.intermissionBar.style.width = `${Math.max(0, Math.min(100, (this.intermissionTimer / 4.0) * 100))}%`;
      }
      if (this.intermissionTimer <= 0 && isSimAuthority && this.pendingNextRace) {
        const next = this.pendingNextRace;
        this.pendingNextRace = null;
        if (this.net.connected && this.net.isHost) {
          // RaceRoom promotes all spectators, builds fresh slots for all connected humans, and broadcasts start_race once to everyone!
          this.net.sendStartRace(next.track, next.riderCount, {});
        } else {
          this.startRace(next.track, next.riderCount, next.slots, next.players, false);
        }
      }
      return;
    }

    this.jumpBannerTime = Math.max(0, this.jumpBannerTime - dt);
    this.bannerTimer = Math.max(0, this.bannerTimer - dt);
    this.lapSplitTimer = Math.max(0, this.lapSplitTimer - dt);
    this.nemesisAlertTimer = Math.max(0, this.nemesisAlertTimer - dt);
    this.flashbackFxTimer = Math.max(0, this.flashbackFxTimer - dt);
    this.wreckFlashTimer = Math.max(0, this.wreckFlashTimer - dt);
    this.multiWreckTimer = Math.max(0, this.multiWreckTimer - dt);
    this.rankDeltaTimer = Math.max(0, this.rankDeltaTimer - dt);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      this.popups[i].age += dt;
      if (this.popups[i].age >= this.popups[i].life) this.popups.splice(i, 1);
    }
    for (let i = this.wreckFxs.length - 1; i >= 0; i--) {
      this.wreckFxs[i].age += dt;
      if (this.wreckFxs[i].age >= this.wreckFxs[i].life) this.wreckFxs.splice(i, 1);
    }

    const tickMs = this.comparisonTick % 3 === 0 ? 16 : 17;

    // Countdown 3-2-1 phase (bikes settle on suspension at grid, throttle locked until GO!)
    if (this.countdownTimer > 0) {
      this.countdownTimer = Math.max(0, this.countdownTimer - dt);
      const digit = this.countdownTimer > 1.6 ? 3 : this.countdownTimer > 0.8 ? 2 : this.countdownTimer > 0 ? 1 : 0;
      if (digit < this.lastCountdownDigit) {
        this.lastCountdownDigit = digit;
        this.sound.playCountdown(digit === 0);
      }
      for (let i = 0; i < this.riders.length; i++) {
        this.riders[i].throttle = 0;
        this.riders[i].jets = 0;
        stepArticulatedBike(this.riders[i], this.sprites.basePose, this.track, dt, tickMs, 2);
      }
      if (this.countdownTimer === 0 && !this.launchBonusChecked) {
        this.launchBonusChecked = true;
        this.bannerText = "GO!";
        this.bannerColor = "#3ce87a";
        this.bannerTimer = 0.85;
        const me = this.riders[this.mySlot];
        if (me && !this.spectating && this.localInput.gas) {
          addRideBoost(me.rideBoost, 1500);
          this.skillChain.addSkill("PERFECT LAUNCH", 400, 0.5);
          this.spawnPopup(me, "PERFECT LAUNCH!", "#ffd24c");
        }
      }
      this.updateCamera(dt, 0);
      return;
    }

    this.comparisonTick += 1;
    this.elapsed += dt;
    const focus = this.getFocusRider();

    if (isSimAuthority) {
      for (let i = 0; i < this.riders.length; i++) {
        const r = this.riders[i];
        const oldX = r.x;

        if (r.isHuman && !r.finished) {
          if (this.autopilot && r.id === this.mySlot && !this.spectating) {
            this.driveAutopilot(r);
          }
          let inp: ControlInput;
          if (r.id === this.mySlot && !this.spectating) {
            inp = this.localInput;
            r.driverSkin = this.myDriverSkin;
            r.bikeSkin = this.myBikeSkin;
          } else {
            const rem = this.remoteInputs.get(r.peerId);
            inp = rem || emptyInput();
            if (rem?.driverSkin !== undefined) {
              r.driverSkin = ((rem.driverSkin % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length;
            }
            if (rem?.bikeSkin !== undefined) {
              r.bikeSkin = ((rem.bikeSkin % BIKE_SKINS.length) + BIKE_SKINS.length) % BIKE_SKINS.length;
            }
            if (rem && (rem.turbo || rem.stunt)) {
              // Consume latched single-press edges after reading them on this 60 Hz physics tick
              this.remoteInputs.set(r.peerId, { ...rem, turbo: false, stunt: false });
            }
          }
          r.throttle = (inp.gas ? 1 : 0) - (inp.brake ? 1 : 0);
          r.jets = (inp.leanFwd ? 1 : 0) - (inp.leanBack ? 1 : 0);
          if (inp.turbo) activateRideBoost(r.rideBoost);
          if (
            inp.stunt &&
            r.stuntTick < 0 &&
            !r.ragdoll &&
            !r.grounded &&
            Math.abs(r.angVel) < 1.25 * Math.PI &&
            Math.abs(wrapAngle(r.angle)) < Math.PI / 4
          ) {
            r.stuntTick = 0;
          }
          const laneDir = (inp.laneDown ? 1 : 0) - (inp.laneUp ? 1 : 0);
          // Players can freely change lanes both grounded AND in midair!
          if (!r.ragdoll) {
            stepRiderSideways(r, this.riders, this.track, laneDir, dt);
          }
        } else {
          updateAIControls(r, this.riders, this.track, this.sprites.basePose, this.comparisonTick, dt);
        }

        r.boosting = r.rideBoost.active;
        const wasGrounded = r.grounded;
        const prevAirMs = r.rideBoost.airMs;
        const prevVy = r.vy;
        const prevBoostTimer = r.boostPadTimer || 0;
        const nearCam = r.id === focus.id || Math.abs(wrapDeltaX(r.x - focus.x, this.track.length)) < 900;
        stepArticulatedBike(r, this.sprites.basePose, this.track, dt, tickMs, nearCam ? 3 : 2);
        if (nearCam && !wasGrounded && r.grounded && (prevAirMs >= 220 || prevVy > 150)) {
          const impactScale = Math.min(1.6, Math.max(0.65, prevAirMs / 550 + prevVy / 480));
          emitLandingDustBurst(
            r,
            this.particles,
            this.getBiomeIndex(),
            this.weather === "rain" || this.weather === "storm",
            impactScale
          );
        }
        if (r.id === focus.id && prevBoostTimer <= 0 && (r.boostPadTimer || 0) >= 0.44) {
          this.skillChain.addSkill("DOWNSLOPE PUMP", 250, 0.25);
          this.spawnPopup(r, "DOWNSLOPE PUMP!", "#4cff88");
        }

        // Ragdoll recovery timer
        if (r.ragdoll && r.ragdollElapsedMs >= r.recoveryDelayMs) {
          recoverRider(r, this.riders, this.track, this.sprites.basePose);
        }

        // Stunt & RideBoost jump judging
        if (r.id === focus.id) {
          this.injuryAlpha = Math.max(0, this.injuryAlpha - tickMs);
          if (r.ragdoll && r.headContacts > 0) {
            this.injuryAlpha = Math.min(255, this.injuryAlpha + 50 * r.headContacts);
            this.addCameraShake(9);
            this.sound.playCrash();
          }
        }

        if (r.ragdoll) {
          r.stuntTick = -1;
          r.ridingPose = null;
        } else if (r.stuntTick >= 0) {
          if (r.grounded) {
            bailRider(r, this.sprites.basePose);
          } else {
            const slope = r.wheels[0].contact || r.wheels[1].contact ? trackAngle(this.track, r.x) : 0;
            updateRideBoostJump(r.rideBoost, tickMs, r.wheels[0].contact, r.wheels[1].contact, r.angle, slope);
            r.stuntTick += 1;
            const frameIdx = Math.trunc(r.stuntTick / 1.5);
            if (frameIdx >= this.sprites.stuntFrames.length) {
              r.stuntTick = -1;
              r.ridingPose = null;
              addRideBoost(r.rideBoost, 1500);
              if (r.id === focus.id) {
                this.skillChain.addSkill("STUNT", 500, 0.5);
                this.spawnPopup(r, "STUNT +500!", "#ffd24c");
              }
            } else {
              r.ridingPose = this.sprites.stuntFrames[frameIdx];
            }
          }
        } else {
          const slope = r.wheels[0].contact || r.wheels[1].contact ? trackAngle(this.track, r.x) : 0;
          const landing = updateRideBoostJump(
            r.rideBoost,
            tickMs,
            r.wheels[0].contact,
            r.wheels[1].contact,
            r.angle,
            slope
          );
          if (r.id === focus.id) {
            if (r.grounded) {
              this.flipAnnouncedAir = false;
            } else if (!this.flipAnnouncedAir && Math.abs(r.rideBoost.rotationInAir) >= 1.65 * Math.PI) {
              this.flipAnnouncedAir = true;
              const isBack = r.rideBoost.rotationInAir < 0;
              this.spawnPopup(r, isBack ? "BACKFLIP! +300" : "FRONTFLIP! +300", "#ffd24c");
              this.skillChain.addSkill(isBack ? "BACKFLIP" : "FRONTFLIP", 450, 0.45);
              this.sound.playGoodJump(true);
            }
          }
          if (landing && r.id === focus.id) {
            this.jumpBanner = landing;
            this.jumpBannerTime = 2.0;
            if (landing === "Awesome jump!") {
              this.skillChain.addSkill("AWESOME JUMP", 600, 0.5);
              this.sound.playGoodJump(true);
              this.addCameraShake(3.5);
            } else if (landing === "Good jump!") {
              this.skillChain.addSkill("GOOD JUMP", 350, 0.35);
              this.sound.playGoodJump(false);
              this.addCameraShake(2.5);
            } else {
              this.sound.playCrash();
              this.addCameraShake(7);
            }
          }
        }

        consumeRideBoost(r.rideBoost, tickMs);
        r.boosting = r.rideBoost.active;

        applySurfaceHazardsAndTriggers(
          r,
          oldX,
          this.track,
          () => {
            if (r.id === focus.id) {
              this.skillChain.addSkill("COOLING STRIP", 300, 0.25);
              this.spawnPopup(r, "COOLING!", "#3ce87a");
            }
          },
          (ex, ey, ez) => {
            if (r.id === focus.id) {
              this.sound.playEnergizer();
              this.spawnPopup(r, "+25% TURBO", "#61f3e4");
            }
            if (this.particles.length < 220 && Math.abs(wrapDeltaX(ex - focus.x, this.track.length)) < 900) {
              for (let k = 0; k < 7; k++) {
                const ang = (k / 7) * Math.PI * 2;
                this.particles.push({
                  x: ex,
                  y: ey,
                  z: ez,
                  vx: Math.cos(ang) * 140 + r.vx * 0.25,
                  vy: Math.sin(ang) * 140 - 40,
                  age: 0,
                  life: 0.38,
                  size: 16,
                  kind: 4,
                });
              }
            }
          },
          {
            onBoostPad: (bx, by, bz) => {
              if (r.id === focus.id) {
                this.sound.playBoostPad();
                this.skillChain.addSkill("BOOST ZIPPER", 250, 0.25);
                this.spawnPopup(r, "BOOST PAD!", "#ffd24c");
                this.addCameraShake(3);
              }
              if (this.particles.length < 220 && Math.abs(wrapDeltaX(bx - focus.x, this.track.length)) < 900) {
                for (let k = 0; k < 6; k++) {
                  this.particles.push({
                    x: bx,
                    y: by,
                    z: bz,
                    vx: -180 - Math.random() * 160,
                    vy: -20 + (Math.random() * 40 - 20),
                    age: 0,
                    life: 0.32,
                    size: 18,
                    kind: 2,
                  });
                }
              }
            },
            onWhoopSkim: () => {
              if (nearCam) {
                emitLandingDustBurst(
                  r,
                  this.particles,
                  this.getBiomeIndex(),
                  this.weather === "rain" || this.weather === "storm",
                  0.75
                );
              }
              if (r.id === focus.id) {
                this.skillChain.addSkill("WHOOP SKIM", 300, 0.3);
                this.spawnPopup(r, "WHOOP SKIM! +300", "#4cf2ff");
              }
            },
            onOilSlick: () => {
              if (r.id === focus.id) {
                this.spawnPopup(r, "OIL SLICK!", "#f59e0b");
              }
            },
          }
        );
        // MudPit heavy mud-clod splatter burst when crossing a MudPit near camera
        if (nearCam && Math.abs(r.vx) > 80 && r.grounded && !r.ragdoll) {
          const bList = this.track.obstacleBuckets?.get(Math.floor(r.x / 512));
          if (bList) {
            for (let bi = 0; bi < bList.length; bi++) {
              const mo = bList[bi];
              if (mo.type === "MudPit" && mo.lane === r.lane && oldX < mo.x && r.x >= mo.x) {
                emitMudSplatterBurst(r, this.particles, this.getBiomeIndex());
                break;
              }
            }
          }
        }

        // Lap wrap & finish check (exact Godot x >= length - 800)
        if (r.x >= this.track.length - 800.0) {
          if (r.id === focus.id) {
            const lapDur = this.elapsed - this.lapStartTime;
            this.lapStartTime = this.elapsed;
            if (this.bestLapTime === 0) {
              this.bestLapTime = lapDur;
              this.lastLapSplit = 0;
            } else {
              this.lastLapSplit = lapDur - this.bestLapTime;
              if (lapDur < this.bestLapTime) this.bestLapTime = lapDur;
            }
            this.lapSplitTimer = 3.0;
            for (const o of this.track.obstacles) o.hit = false;
          }
          r.lap += 1;
          shiftRiderX(r, -this.track.length);
          if (r.id === focus.id) {
            this.cam.x -= this.track.length;
            this.cam.prevBgX -= this.track.length;
            if (r.lap < this.track.laps) {
              const isFinal = r.lap + 1 === this.track.laps;
              this.bannerText = isFinal ? "FINAL LAP!" : `LAP ${r.lap + 1} / ${this.track.laps}`;
              this.bannerColor = isFinal ? "#ffd24c" : "#4cf2ff";
              this.bannerTimer = 1.45;
            }
          }
          if (!r.finished && r.lap >= this.track.laps) {
            r.finished = true;
            r.finishTime = this.elapsed;
            // First bike across the finish line wins and starts the 60-second finish window for all remaining bikes!
            if (this.roundWinnerSlot < 0) {
              this.roundWinnerSlot = r.id;
              this.roundWinnerPeerId = r.isHuman ? r.peerId : 0;
              this.finishCountdown = 60.0;
            }
            // Recompute exact finish order immediately so rank is locked to crossing order!
            this.updateRaceRank();
            if (!this.spectating && r.id === this.mySlot) {
              this.triggerPlayerFinishCelebration(r.rank);
            }
          }
        } else if (r.x < -3750.0) {
          r.lap -= 1;
          shiftRiderX(r, this.track.length);
          if (r.id === focus.id) {
            this.cam.x += this.track.length;
            this.cam.prevBgX += this.track.length;
          }
        }
      }

      const wrecks = resolveRiderCollisions(
        this.riders,
        this.track.length,
        this.sprites.basePose,
        this.elapsed,
        this.spectating ? -1 : this.mySlot
      );
      if (wrecks.length > 0) {
        const biome = this.getBiomeIndex();
        for (let wi = 0; wi < wrecks.length; wi++) {
          const w = wrecks[wi];
          // Only show wreck visual effects when one of the two colliding bikes is the local player!
          const isPlayerAttacker = !this.spectating && w.attacker.id === this.mySlot;
          const isPlayerVictim = !this.spectating && w.victim.id === this.mySlot;
          if (!isPlayerAttacker && !isPlayerVictim) continue;

          if (this.wreckFxs.length > 10) this.wreckFxs.shift();
          this.wreckFxs.push({
            x: w.x,
            y: w.y,
            z: w.z,
            color: w.color,
            age: 0,
            life: isPlayerAttacker ? 0.56 : 0.44,
            intense: isPlayerAttacker,
          });
          emitWreckBurst(w.x, w.y, w.z, w.attacker.vx, w.color, this.particles, biome, isPlayerAttacker);

          if (isPlayerAttacker) {
            this.wreckCount += 1;
            this.multiWreckStreak = this.multiWreckTimer > 0 ? this.multiWreckStreak + 1 : 1;
            this.multiWreckTimer = 2.2;
            this.wreckFlashTimer = 0.45;
            this.addCameraShake(8.5);
            this.sound.playTakedown();
            const streakLabel =
              this.multiWreckStreak >= 3
                ? "MEGA WRECK"
                : this.multiWreckStreak === 2
                  ? "DOUBLE WRECK"
                  : "TAKEDOWN";
            this.skillChain.addSkill(streakLabel, 650, 0.5);
            this.spawnPopup(w.attacker, `💥 ${streakLabel}! 100% TURBO!`, "#ffd24c");
          }
        }
      }
      this.updateRaceRank();
      this.updateEnhancedMechanics(dt);

      // End race 60 seconds after 1st place crosses the finish line (or 5.5s after all human racers have finished)
      if (this.finishCountdown >= 0) {
        this.finishCountdown -= dt;
        const activeHumans = this.riders.filter((r) => r.isHuman);
        const allHumansDone = activeHumans.length > 0 && activeHumans.every((r) => r.finished);
        if (allHumansDone && this.finishCountdown > 5.5) {
          this.finishCountdown = 5.5;
        }
        const allRidersDone = this.riders.every((r) => r.finished);
        if (this.finishCountdown <= 0 || allRidersDone) {
          this.finishCountdown = -1;
          // Lock final standings (finished bikes by crossing time, remaining bikes by track position!)
          this.updateRaceRank();
          const meNow = this.riders[this.mySlot];
          if (!this.spectating && meNow) {
            this.triggerPlayerFinishCelebration(meNow.rank);
          }
          // Fallback if race ended before roundWinnerSlot latched: pick current rank 1 rider
          if (this.roundWinnerSlot < 0) {
            const leader = this.riders.find((r) => r.rank === 1);
            if (leader) {
              this.roundWinnerSlot = leader.id;
              this.roundWinnerPeerId = leader.isHuman ? leader.peerId : 0;
            }
          }
          if (this.net.connected && this.net.isHost) {
            const finishPositions: Record<string, number> = {};
            for (const hr of this.riders) {
              if (hr.isHuman && hr.peerId > 0) {
                finishPositions[String(hr.peerId)] = Math.max(
                  1,
                  Math.min(this.riders.length, Math.round(hr.rank))
                );
              }
            }
            this.net.sendRaceEnded(this.roundWinnerPeerId, finishPositions);
          } else {
            if (!this.spectating && this.roundWinnerSlot === this.mySlot) {
              this.offlineSessionWins += 1;
              this.syncCrownToRiders();
            }
            const me = this.riders[this.mySlot];
            const nextMySlot =
              !this.spectating && me
                ? Math.max(0, Math.min(this.riders.length - 1, Math.round(me.rank) - 1))
                : this.mySlot;
            const rotIdx = LIVE_ROTATION_TRACKS.indexOf(this.track.index);
            const nextTrack = LIVE_ROTATION_TRACKS[(rotIdx + 1 + LIVE_ROTATION_TRACKS.length) % LIVE_ROTATION_TRACKS.length];
            this.round += 1;
            this.enterIntermission(
              nextTrack,
              this.riders.length,
              { "1": nextMySlot },
              [{ id: 1, name: this.net.myName, spectating: false, wins: this.offlineSessionWins }]
            );
          }
        }
      }

      // Broadcast 20 Hz snapshots to connected clients
      this.netTickAccum += dt;
      if (this.net.connected && this.net.isHost && this.netTickAccum >= 1 / 20) {
        this.netTickAccum = 0;
        const snap: RaceSnapshotRider[] = this.riders.map((r) => ({
          i: r.id,
          x: Math.round(r.x),
          y: Math.round(r.y),
          vx: Math.round(r.vx),
          vy: Math.round(r.vy),
          a: Math.round(r.angle * 100) / 100,
          lp: Math.round(r.lanePos * 100) / 100,
          l: r.lap,
          bm: r.rideBoost.meter,
          ba: r.rideBoost.active ? 1 : 0,
          st: r.stuntTick,
          rg: r.ragdoll ? 1 : 0,
          wr0: Math.round(r.wheels[0].angle * 100) / 100,
          wr1: Math.round(r.wheels[1].angle * 100) / 100,
          f: r.finished ? 1 : 0,
          ds: r.driverSkin,
          bs: r.bikeSkin,
          cr: r.hasCrown ? 1 : 0,
        }));
        this.net.broadcastSnapshot(this.elapsed, snap, this.finishCountdown);
      }
    } else {
      // Client tab: 30 Hz input dispatch + local player physics prediction + Projective Velocity-Blended (PVB) Dead Reckoning!
      this.netTickAccum += dt;
      if (!this.spectating && this.netTickAccum >= 1 / 30) {
        this.netTickAccum = 0;
        this.flushClientInputToHost();
      }
      this.stepClientDeadReckoning(dt, tickMs);
      this.updateRaceRank();
      this.updateEnhancedMechanics(dt);
    }

    this.updateParticles(dt);
    this.updateCheckeredFlags(dt);
    this.sound.updateEngine(Math.abs(focus.vx) / 865.0, focus.rideBoost.active, focus.grounded, focus.throttle);
    this.sound.updateWeatherAmbience(this.weather, Math.abs(focus.vx) / 865.0);
  }

  private stepClientDeadReckoning(dt: number, tickMs: number): void {
    const nowMs = performance.now();
    const loopLen = this.track.length;
    const oneWayLatencySec = Math.min(0.16, (this.net.rttMs * 0.5) / 1000);

    for (let i = 0; i < this.riders.length; i++) {
      const r = this.riders[i];
      const dr = this.deadReckon.get(r.id);

      // 1. Local non-spectating human player: full local physics prediction (0ms input lag!) + smooth dead-reckoned reconciliation
      if (!this.spectating && r.id === this.mySlot && !r.finished) {
        if (this.autopilot) this.driveAutopilot(r);
        const inp = this.localInput;
        const oldX = r.x;
        r.driverSkin = this.myDriverSkin;
        r.bikeSkin = this.myBikeSkin;
        r.throttle = (inp.gas ? 1 : 0) - (inp.brake ? 1 : 0);
        r.jets = (inp.leanFwd ? 1 : 0) - (inp.leanBack ? 1 : 0);
        if (inp.turbo) activateRideBoost(r.rideBoost);
        if (
          inp.stunt &&
          r.stuntTick < 0 &&
          !r.ragdoll &&
          !r.grounded &&
          Math.abs(r.angVel) < 1.25 * Math.PI &&
          Math.abs(wrapAngle(r.angle)) < Math.PI / 4
        ) {
          r.stuntTick = 0;
        }
        const laneDir = (inp.laneDown ? 1 : 0) - (inp.laneUp ? 1 : 0);
        if (!r.ragdoll) {
          stepRiderSideways(r, this.riders, this.track, laneDir, dt);
        }
        r.boosting = r.rideBoost.active;
        stepArticulatedBike(r, this.sprites.basePose, this.track, dt, tickMs, 3);
        const slope = r.wheels[0].contact || r.wheels[1].contact ? trackAngle(this.track, r.x) : 0;
        updateRideBoostJump(r.rideBoost, tickMs, r.wheels[0].contact, r.wheels[1].contact, r.angle, slope);
        consumeRideBoost(r.rideBoost, tickMs);
        r.boosting = r.rideBoost.active;
        applySurfaceHazardsAndTriggers(r, oldX, this.track);

        if (r.x >= loopLen - 800.0) {
          r.lap += 1;
          shiftRiderX(r, -loopLen);
          this.cam.x -= loopLen;
          this.cam.prevBgX -= loopLen;
        } else if (r.x < -3750.0) {
          r.lap -= 1;
          shiftRiderX(r, loopLen);
          this.cam.x += loopLen;
          this.cam.prevBgX += loopLen;
        }

        // Gentle RTT-compensated dead-reckoned reconciliation (never hard-snaps camera on 20Hz packet boundaries!)
        if (dr && dr.initialized && !r.ragdoll) {
          const snapAge = Math.min(0.14, Math.max(0, (nowMs - dr.snapTimeMs) / 1000));
          const lead = oneWayLatencySec + snapAge;
          const effLead = Math.min(0.10, lead);
          const projHostX = dr.authX + dr.authVx * lead + 0.5 * dr.authAx * effLead * effLead;
          const errX = wrapDeltaX(projHostX - r.x, loopLen);
          if (Math.abs(errX) > 750) {
            r.x = projHostX;
            r.y = dr.authY;
            r.vx = dr.authVx;
            r.vy = dr.authVy;
          } else if (Math.abs(errX) > 22) {
            const corrX = errX * Math.min(1, dt * 3.8);
            shiftRiderX(r, corrX);
            r.vx += (dr.authVx - r.vx) * Math.min(1, dt * 2.8);
          }
        }
        continue;
      }

      // 2. Remote riders (AI & other humans): Projective Velocity-Blended Dead Reckoning with acceleration + terrain contour lock!
      if (dr && dr.initialized) {
        const age = Math.min(0.24, Math.max(0, (nowMs - dr.snapTimeMs) / 1000));
        const effAge = Math.min(0.10, age);
        const predVx = dr.authVx + dr.authAx * effAge;
        const targetX = dr.authX + dr.authVx * age + 0.5 * dr.authAx * effAge * effAge;
        const errX = wrapDeltaX(targetX - r.x, loopLen);

        if (Math.abs(errX) > 1100) {
          r.x = targetX;
          r.y = dr.authY;
          r.vx = predVx;
          r.vy = dr.authVy;
          r.angle = dr.authAngle;
          r.lanePos = dr.authLanePos;
        } else {
          r.vx += (predVx - r.vx) * Math.min(1, dt * 14);
          r.x += (r.vx + errX * 8.5) * dt;
          r.lanePos += (dr.authLanePos - r.lanePos) * Math.min(1, dt * 16);
        }
        r.lane = Math.max(0, Math.min(4, Math.round(r.lanePos)));

        if (r.x >= loopLen - 800.0) {
          r.lap += 1;
          r.x -= loopLen;
          if (r.id === this.spectateSlot && this.spectating) {
            this.cam.x -= loopLen;
            this.cam.prevBgX -= loopLen;
          }
        } else if (r.x < -3750.0) {
          r.lap -= 1;
          r.x += loopLen;
          if (r.id === this.spectateSlot && this.spectating) {
            this.cam.x += loopLen;
            this.cam.prevBgX += loopLen;
          }
        }

        const authGy = groundHeight(this.track, dr.authX) - 43.0;
        const hostGrounded = dr.authY >= authGy - 7.0 && Math.abs(dr.authVy) < 95.0;
        const curGy = groundHeightSmooth(this.track, r.x).y - 43.0;

        if (hostGrounded) {
          r.y += (curGy - r.y) * Math.min(1, dt * 22);
          r.vy = 0;
          r.grounded = true;
          const terrainPitch = trackAngle(this.track, r.x);
          const targetAng = Math.abs(dr.authAngle) > 0.28 ? dr.authAngle : terrainPitch;
          r.angle += wrapAngle(targetAng - r.angle) * Math.min(1, dt * 16);
        } else {
          const targetY = Math.min(curGy, dr.authY + dr.authVy * age + 0.5 * GRAVITY * age * age);
          r.vy += GRAVITY * dt;
          r.y = Math.min(curGy, r.y + (r.vy + (targetY - r.y) * 8.0) * dt);
          r.grounded = r.y >= curGy - 1.0;
          r.angle += wrapAngle(dr.authAngle - r.angle) * Math.min(1, dt * 16);
        }
      } else {
        r.x += r.vx * dt;
        const gy = groundHeightSmooth(this.track, r.x).y - 43.0;
        if (r.y < gy - 4.0 || r.vy < -20.0) {
          r.vy += GRAVITY * dt;
          r.y = Math.min(gy, r.y + r.vy * dt);
          r.grounded = r.y >= gy - 1.0;
        } else {
          r.y += (gy - r.y) * Math.min(1, dt * 18);
          r.grounded = true;
        }
      }

      if (r.ragdoll) {
        stepArticulatedBike(r, this.sprites.basePose, this.track, dt, tickMs, 2);
      } else {
        const cos = Math.cos(r.angle);
        const sin = Math.sin(r.angle);
        for (let wi = 0; wi < 2; wi++) {
          r.wheels[wi].x = r.x + WHEEL_OFFSETS[wi].x * cos - WHEEL_OFFSETS[wi].y * sin;
          r.wheels[wi].y = r.y + WHEEL_OFFSETS[wi].x * sin + WHEEL_OFFSETS[wi].y * cos;
          r.wheels[wi].contact = r.grounded;
          r.wheels[wi].angVel = r.vx / 17.75;
          r.wheels[wi].angle += (r.vx * dt) / 17.75;
        }
        syncMountedHead(r, this.sprites.basePose);
      }
    }
  }

  private updateEnhancedMechanics(delta: number): void {
    const me = this.getFocusRider();
    if (!me) return;

    if (!me.ragdoll) {
      this.flashback.record(this.comparisonTick, {
        x: me.x,
        y: me.y,
        vx: me.vx,
        vy: me.vy,
        angle: me.angle,
        lanePos: me.lanePos,
        lap: me.lap,
        boost: me.rideBoost.meter,
        heat: me.heat,
      });
    }

    this.skillChain.update(
      delta,
      me.wheels[0].contact,
      me.wheels[1].contact,
      me.angle,
      me.vx,
      me.rideBoost.active,
      me.ragdoll
    );

    let inDraft = false;
    for (let i = 0; i < this.riders.length; i++) {
      const rival = this.riders[i];
      if (rival.id === me.id) continue;
      const dx = wrapDeltaX(rival.x - me.x, this.track.length);
      const dlane = Math.abs(rival.lanePos - me.lanePos);
      if (dx > 85.0 && dx < 420.0 && dlane < 0.35 && me.vx > 300.0) {
        inDraft = true;
      }
      if (Math.abs(dx) < 95.0 && dlane > 0.45 && dlane < 1.25 && me.vx > 450.0 && !me.ragdoll) {
        this.skillChain.triggerNearMiss();
      }
      if (Math.abs(dx) < 115.0 && bikeDepthsOverlap(rival.lanePos, me.lanePos)) {
        rival.contactTicks += 1;
        if (this.nemesisId < 0 && rival.contactTicks >= 12) {
          this.nemesisId = rival.legacyId;
          this.nemesisName = rival.name;
          rival.speedMult += 0.06;
          this.nemesisAlertTimer = 3.0;
        }
      }
    }

    this.draftingActive = inDraft;
    if (inDraft) {
      me.draftBonus = Math.min(0.15, me.draftBonus + 0.25 * delta);
      addRideBoost(me.rideBoost, 2);
    } else {
      me.draftBonus = Math.max(0, me.draftBonus - 0.35 * delta);
    }
  }

  private updateParticles(delta: number): void {
    // Update storm lightning flash decay & random thunderhead flashes
    if (this.weather === "storm") {
      this.lightningAlpha = Math.max(0, this.lightningAlpha - delta * 2.8);
      this.nextLightningTimer -= delta;
      if (this.nextLightningTimer <= 0) {
        this.lightningAlpha = 0.65 + Math.random() * 0.35;
        this.sound.playThunder(this.lightningAlpha);
        // Occasional double-flicker lightning
        this.nextLightningTimer = Math.random() < 0.35 ? 0.14 : 3.4 + Math.random() * 5.2;
      }
    } else {
      this.lightningAlpha = 0;
    }

    const windAx =
      this.weather === "dust"
        ? -95.0
        : this.weather === "storm"
          ? -75.0
          : this.weather === "snow"
            ? -48.0
            : this.weather === "fog"
              ? -14.0
              : -22.0;

    // O(1) swap-pop particle update loop (handles 650+ dirt clods, dust plumes, mud chunks & droplets in <0.08ms!)
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += delta;
      if (p.age >= p.life) {
        const last = this.particles.length - 1;
        if (i !== last) this.particles[i] = this.particles[last];
        this.particles.pop();
      } else {
        p.x += p.vx * delta;
        p.y += p.vy * delta;
        if (p.kind === 7 || p.kind === 8) {
          // Ballistic gravity on flying dirt & mud clods
          p.vy += 460.0 * delta;
          p.vx *= 1.0 - 0.85 * delta;
        } else if (p.kind === 1 || p.kind === 3) {
          p.vy += 340.0 * delta;
        } else if (p.kind === 6) {
          // Billowing dust plumes decelerate horizontally, drift in the wind, and waft gently upward
          p.vx += (windAx - p.vx * 1.9) * delta;
          p.vy *= 1.0 - 1.5 * delta;
        } else if (p.kind === 5) {
          p.vy += 180.0 * delta;
        }
      }
    }

    if (this.particles.length > 640) return;
    if (this.comparisonTick % 2 === 0) {
      const centerCamX = this.cam.x + SCREEN_W * 0.5;
      const focus = this.getFocusRider();
      const biome = this.getBiomeIndex();
      if (focus) emitBikeParticles(focus, this.particles, biome, this.weather, true);

      // Sample up to 20 nearby visible riders every 2 ticks so the 100-bike pack kicks up a thrilling rooster-tail storm!
      let emitted = 0;
      const stride = Math.max(1, Math.floor(this.riders.length / 22));
      const offset = (this.comparisonTick / 2) % stride;
      for (let i = offset; i < this.riders.length && emitted < 20; i += stride) {
        const r = this.riders[i];
        if (r.id === focus?.id) continue;
        if (Math.abs(wrapDeltaX(r.x - centerCamX, this.track.length)) < 850.0) {
          emitBikeParticles(r, this.particles, biome, this.weather, false);
          emitted++;
        }
      }
    }
  }

  // Standings order: finished riders locked strictly by finishTime ahead of unfinished riders (ordered by lap + x)
  private updateRaceRank(): void {
    const total = this.raceOrder.length;
    if (total === 0) return;
    const isAhead = (a: RiderState, b: RiderState): boolean => {
      if (a.finished !== b.finished) return a.finished;
      if (a.finished && b.finished) {
        if (a.finishTime !== b.finishTime) return a.finishTime < b.finishTime;
        return a.id < b.id;
      }
      if (a.lap !== b.lap) return a.lap > b.lap;
      return Math.trunc(a.x) > Math.trunc(b.x);
    };
    for (let i = 1; i < total; i++) {
      const riderIdx = this.raceOrder[i];
      const r = this.riders[riderIdx];
      let next = i;
      while (next > 0) {
        const prev = this.riders[this.raceOrder[next - 1]];
        // raceOrder is sorted worst -> best so index total-1 is rank 1
        if (!isAhead(prev, r)) {
          break;
        }
        this.raceOrder[next] = this.raceOrder[next - 1];
        next -= 1;
      }
      this.raceOrder[next] = riderIdx;
    }
    for (let i = 0; i < total; i++) {
      this.riders[this.raceOrder[i]].rank = total - i;
    }
    const focus = this.getFocusRider();
    if (focus && this.elapsed > 0.5) {
      if (this.lastTrackedRank > 0 && focus.rank !== this.lastTrackedRank) {
        const diff = this.lastTrackedRank - focus.rank;
        if (Math.abs(diff) >= 1) {
          this.rankDelta = this.rankDeltaTimer > 0 && Math.sign(this.rankDelta) === Math.sign(diff)
            ? this.rankDelta + diff
            : diff;
          this.rankDeltaTimer = 1.6;
        }
      }
      this.lastTrackedRank = focus.rank;
    }
  }

  // Mario-style dynamic chase camera: smoothly zooms OUT & pans RIGHT as the player speeds up,
  // then smoothly zooms IN & centers on the player when slowing/stopping — plus subtle tactile shake!
  private updateCamera(delta: number, subDt = 0): void {
    const dt = Math.min(0.05, Math.max(0.001, delta));
    const focus = this.getFocusRider();
    if (!focus) return;

    let focusX = focus.x + (focus.ragdoll ? 0 : focus.vx * subDt);
    let focusY = focus.y + (focus.ragdoll ? 0 : focus.vy * subDt) + 45.0;
    const rawForwardSpeed = focus.ragdoll ? 0 : Math.max(0, focus.vx);

    if (focus.ragdoll && focus.ragdollParts["Chest"]) {
      focusX = focus.ragdollParts["Chest"].x;
      focusY = focus.ragdollParts["Chest"].y;
    }

    // Smooth the tracked speed slightly so bumps/jumps never pump the zoom or pan
    const speedBlend = 1.0 - Math.exp(-(rawForwardSpeed > this.camSpeedSmooth ? 4.2 : 2.6) * dt);
    this.camSpeedSmooth += (rawForwardSpeed - this.camSpeedSmooth) * speedBlend;

    // Normalize speed into [0..1] calibrated to actual full-throttle speed (~800 px/s) so full gas gets full pan & zoom-out!
    const speedLin = Math.max(0, Math.min(1, (this.camSpeedSmooth - 40.0) / 760.0));
    const speedEased = speedLin * speedLin * (3.0 - 2.0 * speedLin);
    const turboBonus = !focus.ragdoll && focus.boosting ? 0.14 : 0;

    // 1. Smooth Mario-style zoom: tight close-up when stopped, wide sweeping view at speed / Turbo
    const isPortrait = window.innerHeight > window.innerWidth;
    const portraitMult = isPortrait ? 0.62 : 1.0;
    const targetZoom =
      (CAM_ZOOM_MIN + (CAM_ZOOM_MAX - CAM_ZOOM_MIN) * speedEased + turboBonus * 0.55) * portraitMult;
    const zoomSmoothTime = targetZoom > this.cam.zoom ? 0.48 : 0.68;
    this.cam.zoom = smoothDamp(this.cam.zoom, targetZoom, this.camZoomVel, zoomSmoothTime, dt);

    // 2. Smooth Mario-style horizontal pan:
    //    - Stopped (speedEased = 0): camLookFrac = 0.00 -> bike centered at 50% screen X
    //    - Full speed (speedEased = 1): camLookFrac = 0.32 (landscape) / 0.27 (portrait) -> bike on LEFT side (~18-23% screen X), ~77-82% forward sightline!
    //    - Turbo: pushes slightly further to ~15% screen X
    const maxLookFrac = isPortrait ? 0.27 : 0.32;
    const targetLookFrac = Math.min(maxLookFrac + 0.03, maxLookFrac * speedEased + turboBonus * 0.22);
    const lookSmoothTime = targetLookFrac > this.camLookFrac ? 0.45 : 0.70;
    this.camLookFrac = smoothDamp(this.camLookFrac, targetLookFrac, this.camLookVel, lookSmoothTime, dt);

    const { logicalW } = this.getLogicalViewport();
    const lookAheadWorldX = this.camLookFrac * logicalW * this.cam.zoom;
    // Apply look-ahead directly onto focusX (no velocity-lagging spring on X!) so the bike stays locked on the left side at full speed!
    const targetX = focusX + lookAheadWorldX - SCREEN_W * 0.5;
    const targetY = focusY - SCREEN_H * 0.5 - speedEased * 18.0;

    const diffX = targetX - this.cam.x;
    if (diffX < -this.track.length * 0.5) {
      this.cam.x = targetX;
      this.camXVel.v = 0;
    } else {
      this.cam.bgX += targetX - this.cam.prevBgX;
    }
    this.cam.prevBgX = targetX;

    this.cam.x = targetX;
    this.camXVel.v = 0;

    if (Math.abs(targetY - this.cam.y) > 800.0) {
      this.cam.y = targetY;
      this.camYVel.v = 0;
    } else {
      // Smooth critically-damped vertical follow so jumps & hills feel buttery
      this.cam.y = smoothDamp(this.cam.y, targetY, this.camYVel, 0.20, dt);
    }

    // 3. Slight organic camera shake: subtle continuous speed/dirt/turbo rumble + smooth impulse trauma decay
    this.shakePhase += dt;
    let ambientRumble = 0;
    if (!focus.ragdoll && this.phase === "racing") {
      if (focus.grounded && rawForwardSpeed > 420) {
        ambientRumble += Math.min(1.5, ((rawForwardSpeed - 420) / 880) * 1.5);
      }
      if (focus.boosting) {
        ambientRumble += 1.15;
      }
      if (focus.motorSpeedLimit < 45 || (focus.boostPadTimer || 0) > 0) {
        ambientRumble += 0.9;
      }
    }

    const impulseMag = this.cam.shakeMag || 0;
    if (impulseMag > 0.12) {
      this.cam.shakeMag = impulseMag * Math.pow(0.012, dt);
    } else {
      this.cam.shakeMag = 0;
    }

    const totalShake = ambientRumble + (this.cam.shakeMag || 0);
    if (totalShake > 0.08) {
      const p = this.shakePhase;
      const nx = Math.sin(p * 47.3) * 0.62 + Math.sin(p * 89.1 + 1.3) * 0.38;
      const ny = Math.cos(p * 53.7 + 0.7) * 0.62 + Math.sin(p * 97.3 + 2.1) * 0.38;
      this.cam.shakeX = nx * totalShake;
      this.cam.shakeY = ny * totalShake * 0.85;
    } else {
      this.cam.shakeX = 0;
      this.cam.shakeY = 0;
    }
  }

  private applySnapshot(raceTime: number, snapRiders: RaceSnapshotRider[], finishCountdown = -1): void {
    const nowMs = performance.now();
    this.finishCountdown = finishCountdown;
    const targetElapsed = raceTime + Math.min(0.16, (this.net.rttMs * 0.5) / 1000);
    this.elapsed =
      Math.abs(targetElapsed - this.elapsed) > 0.65
        ? targetElapsed
        : this.elapsed + (targetElapsed - this.elapsed) * 0.25;
    this.countdownTimer = 0;
    const loopLen = this.track ? this.track.length : 19500;

    for (const s of snapRiders) {
      if (!Number.isFinite(s.x) || !Number.isFinite(s.y)) continue;
      const r = this.riders[s.i];
      if (!r) continue;
      const isLocalActivePlayer = !this.spectating && r.id === this.mySlot;

      // Update dead-reckoning kinematic state (position, velocity, estimated acceleration, arrival timestamp)
      let dr = this.deadReckon.get(r.id);
      if (!dr) {
        dr = {
          initialized: false,
          authX: s.x,
          authY: s.y,
          authVx: s.vx,
          authVy: s.vy,
          authAx: 0,
          authAngle: s.a,
          authLanePos: s.lp,
          authLap: s.l,
          snapTimeMs: nowMs,
        };
        this.deadReckon.set(r.id, dr);
      }
      if (dr.initialized) {
        const dtSnap = Math.max(0.025, Math.min(0.25, (nowMs - dr.snapTimeMs) / 1000));
        const rawAx = Math.max(-1600, Math.min(1600, (s.vx - dr.authVx) / dtSnap));
        dr.authAx = dr.authAx * 0.45 + rawAx * 0.55;
      } else {
        // First snapshot after join: initialize pose cleanly
        if (!isLocalActivePlayer) {
          r.x = s.x;
          r.y = s.y;
          r.vx = s.vx;
          r.vy = s.vy;
          r.angle = s.a;
          r.lanePos = s.lp;
          r.lane = Math.max(0, Math.min(4, Math.round(s.lp)));
          r.lap = s.l;
        }
      }
      dr.authX = s.x;
      dr.authY = s.y;
      dr.authVx = s.vx;
      dr.authVy = s.vy;
      dr.authAngle = s.a;
      dr.authLanePos = s.lp;
      dr.authLap = s.l;
      dr.snapTimeMs = nowMs;
      dr.initialized = true;

      if (!isLocalActivePlayer) {
        // Align lap transitions seamlessly via circular modular delta without ever jumping X across the map!
        if (s.l !== r.lap) {
          const modDx = wrapDeltaX(s.x - r.x, loopLen);
          r.lap = s.l;
          r.x = s.x - modDx;
        }
        r.rideBoost.meter = s.bm;
        r.rideBoost.active = s.ba === 1;
        r.boosting = s.ba === 1;
        r.stuntTick = s.st;
        r.ridingPose =
          s.st >= 0 && this.sprites.stuntFrames[Math.trunc(s.st / 1.5)]
            ? this.sprites.stuntFrames[Math.trunc(s.st / 1.5)]
            : null;
      } else {
        // Keep local player's predicted boost active, but accept authoritative bonus refills (e.g. Host takedowns)
        if (s.bm > r.rideBoost.meter + 900) {
          r.rideBoost.meter = Math.min(r.rideBoost.maxMeter, s.bm);
        }
      }

      if (s.rg === 1 && !r.ragdoll) {
        bailRider(r, this.sprites.basePose);
        const me = !this.spectating ? this.riders[this.mySlot] : null;
        if (
          me &&
          r.id !== me.id &&
          !me.ragdoll &&
          bikeDepthsOverlap(r.lanePos, me.lanePos) &&
          Math.abs(wrapDeltaX(r.x - me.x, loopLen)) < 105
        ) {
          const laneCol = WHEEL_COLORS[Math.max(0, Math.min(4, Math.round(r.lanePos)))];
          me.rideBoost.meter = Math.max(me.rideBoost.meter, me.rideBoost.maxMeter || FULL_METER);
          this.wreckCount += 1;
          this.wreckFlashTimer = 0.45;
          this.wreckFxs.push({
            x: r.x,
            y: r.y - 14,
            z: r.lanePos * 100 + 50,
            color: laneCol,
            age: 0,
            life: 0.56,
            intense: true,
          });
          emitWreckBurst(r.x, r.y - 14, r.lanePos * 100 + 50, me.vx, laneCol, this.particles, this.getBiomeIndex(), true);
          this.addCameraShake(8.5);
          this.sound.playTakedown();
          this.skillChain.addSkill("TAKEDOWN", 650, 0.5);
          this.spawnPopup(me, "💥 TAKEDOWN! 100% TURBO!", "#ffd24c");
        }
      } else if (s.rg === 0 && r.ragdoll) {
        resetRiderAt(r, s.x, s.y, this.sprites.basePose);
      }

      if (s.ds !== undefined && !isLocalActivePlayer) {
        r.driverSkin = ((s.ds % DRIVER_SKINS.length) + DRIVER_SKINS.length) % DRIVER_SKINS.length;
      }
      if (s.bs !== undefined && !isLocalActivePlayer) {
        r.bikeSkin = ((s.bs % BIKE_SKINS.length) + BIKE_SKINS.length) % BIKE_SKINS.length;
      }
      if (s.cr !== undefined) {
        r.hasCrown = s.cr === 1;
      }
      const wasFinished = r.finished;
      r.finished = s.f === 1;
      if (!wasFinished && r.finished) {
        r.finishTime = raceTime;
        if (!this.spectating && r.id === this.mySlot) {
          this.updateRaceRank();
          this.triggerPlayerFinishCelebration(r.rank);
        }
      }
    }
    this.snapCount++;
    if (this.snapCount % 4 === 0) {
      if (!this.spectating && this.net.connected && !this.net.isHost) {
        this.flushClientInputToHost();
      }
      this.refreshTelemetryDataset();
    }
  }

  private shouldShowTurboFlare(focus: RiderState): boolean {
    if (this.spectating || this.phase !== "racing" || this.countdownTimer > 0) return false;
    if (focus.ragdoll || focus.finished || focus.overheated || focus.rideBoost.active) return false;
    if (focus.rideBoost.meter < FULL_METER) return false;
    if (!focus.wheels[0].contact || !focus.wheels[1].contact) return false;
    // Check no boulder/roadblock immediately ahead in same lane via O(log M) binary search
    const obsList = this.track.obstacles;
    for (let i = lowerBoundObstacleIndex(obsList, focus.x); i < obsList.length; i++) {
      const obs = obsList[i];
      const dx = obs.x - focus.x;
      if (dx >= 420) break;
      if (dx > 0 && Math.abs(obs.lane - focus.lane) < 0.7) {
        if (obs.type === "Boulder" || obs.type === "Roadblock") return false;
      }
    }
    return true;
  }

  private driveAutopilot(me: RiderState): void {
    // Mirrors Godot/tools/record_playthrough.gd::_drive_tick + Excitebike/Trials BoostPad/Whoops/CoolantGate routing
    this.localInput.gas = true;
    this.localInput.brake = false;
    this.localInput.turbo = false;
    this.localInput.stunt = false;
    if (me.ragdoll) {
      this.localInput.laneUp = false;
      this.localInput.laneDown = false;
      this.localInput.leanBack = false;
      this.localInput.leanFwd = false;
      return;
    }
    if (me.grounded) {
      const scores = [0, 0, 0, 0, 0];
      let inOrNearWhoops = false;
      for (let l = 0; l < 5; l++) scores[l] -= Math.abs(l - me.lanePos) * 0.6;
      const obsList = this.track.obstacles;
      for (let i = lowerBoundObstacleIndex(obsList, me.x - 240); i < obsList.length; i++) {
        const obs = obsList[i];
        const dx = obs.x - me.x;
        if (dx > 950) break;
        if (obs.type === "Whoops" && obs.lane === me.lane && me.x >= obs.x - 110 && me.x <= obs.x + 230) {
          inOrNearWhoops = true;
        }
        if (dx < 100) continue;
        if (obs.type === "Boulder" || obs.type === "SmallBoulder") scores[obs.lane] -= 14;
        else if (obs.type === "Roadblock" || obs.type === "WaterHazard") {
          for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) scores[l] -= 10;
        } else if (obs.type === "MudPit" || obs.type === "OilSlick") scores[obs.lane] -= 6;
        else if ((obs.type === "Energizer" || obs.type === "BoostPad") && !obs.hit) scores[obs.lane] += 7;
        else if (obs.type === "CoolantGate" && me.heat > 40) {
          for (let l = obs.lane; l < Math.min(5, obs.lane + 2); l++) scores[l] += 9;
        } else if (obs.type === "Ramp" || obs.type === "SteepRamp" || obs.type === "DoubleRamp") {
          for (let l = obs.lane; l < Math.min(5, obs.lane + (obs.type === "DoubleRamp" ? 2 : 1)); l++) scores[l] += 3;
        }
      }
      let bestLane = me.lane;
      let bestScore = -1e9;
      for (let l = 0; l < 5; l++) {
        if (scores[l] > bestScore) {
          bestScore = scores[l];
          bestLane = l;
        }
      }
      this.localInput.laneDown = bestLane > me.lane;
      this.localInput.laneUp = bestLane < me.lane;
      if (me.rideBoost.meter >= FULL_METER && !me.rideBoost.active && me.heat < 65 && this.elapsed > 3.0 && me.wheels[0].contact && me.wheels[1].contact) {
        this.localInput.turbo = true;
      }
      const ang = wrapAngle(me.angle);
      this.localInput.leanBack = inOrNearWhoops && ang > -0.22;
      this.localInput.leanFwd = !inOrNearWhoops && me.wheels[0].contact && !me.wheels[1].contact && ang < -0.45;
    } else {
      this.localInput.laneUp = false;
      this.localInput.laneDown = false;
      const slope = Math.max(-0.4, Math.min(0.5, trackAngle(this.track, me.x + Math.max(80, me.vx * 0.25))));
      const ang = wrapAngle(me.angle);
      this.localInput.leanBack = ang - slope > 0.24 && me.angVel > -0.7;
      this.localInput.leanFwd = ang - slope < -0.24 && me.angVel < 0.7;
    }
  }

  public render(subDt = 0): void {
    if (!this.track || !this.landscape || !this.sprites || this.riders.length === 0) return;

    // Temporarily dead-reckon rider visual positions by sub-tick remainder (0..16.6ms) for 120Hz/90Hz smoothness, then restore exact physics state!
    const savedPos: Array<{
      r: RiderState;
      x: number;
      y: number;
      w0x: number;
      w0y: number;
      w0a: number;
      w1x: number;
      w1y: number;
      w1a: number;
      hx: number;
      hy: number;
    }> = [];
    if (subDt > 0.0002) {
      for (let i = 0; i < this.riders.length; i++) {
        const r = this.riders[i];
        if (r.ragdoll) continue;
        savedPos.push({
          r,
          x: r.x,
          y: r.y,
          w0x: r.wheels[0].x,
          w0y: r.wheels[0].y,
          w0a: r.wheels[0].angle,
          w1x: r.wheels[1].x,
          w1y: r.wheels[1].y,
          w1a: r.wheels[1].angle,
          hx: r.headX,
          hy: r.headY,
        });
        const dx = r.vx * subDt;
        const dy = r.grounded ? 0 : r.vy * subDt;
        r.x += dx;
        r.y += dy;
        r.wheels[0].x += dx;
        r.wheels[0].y += dy;
        r.wheels[0].angle += r.wheels[0].angVel * subDt;
        r.wheels[1].x += dx;
        r.wheels[1].y += dy;
        r.wheels[1].angle += r.wheels[1].angVel * subDt;
        r.headX += dx;
        r.headY += dy;
      }
    }

    const dpr = this.getEffectiveDpr();
    const { uiScale, logicalW, logicalH } = this.getLogicalViewport();
    const hudView = this.getHudViewport();
    const baseScale = dpr * uiScale;
    this.ctx.setTransform(baseScale, 0, 0, baseScale, 0, 0);

    const focus = this.getFocusRider();
    const showTurboFlare = this.shouldShowTurboFlare(focus);
    const npeVisible = !this.npeContainer.classList.contains("hidden");

    const hudState: HudState = {
      elapsed: this.elapsed,
      lapSplitTimer: this.lapSplitTimer,
      bestLapTime: this.bestLapTime,
      lastLapSplit: this.lastLapSplit,
      flashbacksRemaining: this.flashback.remaining,
      draftingActive: this.draftingActive,
      skillChain: this.skillChain,
      countdownTimer: this.countdownTimer,
      nemesisId: this.nemesisId,
      nemesisName: this.nemesisName,
      nemesisAlertTimer: this.nemesisAlertTimer,
      spectating: this.spectating,
      roundNumber: this.round,
      injuryAlpha: this.injuryAlpha,
      jumpBanner: this.jumpBanner,
      jumpBannerTime: this.jumpBannerTime,
      comparisonTick: this.comparisonTick,
      npeVisible,
      touchActive: this.isTouch,
      showTurboFlare,
      flashbackFxTimer: this.flashbackFxTimer,
      popups: this.popups,
      rankDelta: this.rankDelta,
      rankDeltaTimer: this.rankDeltaTimer,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
      bannerTimer: this.bannerTimer,
      weather: this.weather,
      lightningAlpha: this.lightningAlpha,
      isPortrait: hudView.isPortrait,
      hudTopOffset: hudView.topOffset,
      touchBottomHud: hudView.touchBottomHud,
      wreckFxs: this.wreckFxs,
      wreckFlashTimer: this.wreckFlashTimer,
      finishCountdown: this.finishCountdown,
      finishBannerRank: this.phase === "racing" ? this.finishBannerRank : 0,
      checkeredFlags: this.checkeredFlags,
    };

    renderFrame(
      this.ctx,
      baseScale,
      logicalW,
      logicalH,
      this.track,
      this.landscape,
      this.sprites,
      this.riders,
      focus,
      this.cam,
      this.particles,
      hudState,
      this.perfStats
    );

    if (savedPos.length > 0) {
      for (let i = 0; i < savedPos.length; i++) {
        const sv = savedPos[i];
        sv.r.x = sv.x;
        sv.r.y = sv.y;
        sv.r.wheels[0].x = sv.w0x;
        sv.r.wheels[0].y = sv.w0y;
        sv.r.wheels[0].angle = sv.w0a;
        sv.r.wheels[1].x = sv.w1x;
        sv.r.wheels[1].y = sv.w1y;
        sv.r.wheels[1].angle = sv.w1a;
        sv.r.headX = sv.hx;
        sv.r.headY = sv.hy;
      }
    }

    const hudBaseScale = dpr * hudView.hudScale;
    this.ctx.setTransform(hudBaseScale, 0, 0, hudBaseScale, 0, 0);
    const th0 = performance.now();
    drawEnhancedHud(
      this.ctx,
      hudView.hudW,
      hudView.hudH,
      this.track,
      this.riders,
      focus,
      hudState
    );
    this.perfStats.fgHudMs += performance.now() - th0;

    const tg0 = performance.now();
    renderGaugeAndFlare(
      this.ctx,
      hudView.hudW,
      this.sprites,
      focus,
      this.track.laps,
      this.riders.length,
      this.elapsed,
      this.lapStartTime,
      this.comparisonTick,
      showTurboFlare,
      this.isTouch,
      {
        isPortrait: hudView.isPortrait,
        topOffset: hudView.topOffset,
        wreckPulse: Math.min(1, this.wreckFlashTimer / 0.42),
      }
    );
    this.perfGaugeMs = performance.now() - tg0;
  }
}

declare global {
  interface Window {
    __hb: HyperBikeApp;
  }
}

window.__hb = new HyperBikeApp();
