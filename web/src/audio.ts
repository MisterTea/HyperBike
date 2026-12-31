// AAA Multi-Layer Sampled Freesound CC0 + Procedural Web Audio Engine (starts muted by default)
import { WeatherType } from "./types";

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true;
  private masterGain: GainNode | null = null;

  // Dual-oscillator motocross sub/harmonic bed + real sampled motorcycle engine loop
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private engineSampleSrc: AudioBufferSourceNode | null = null;
  private engineSampleGain: GainNode | null = null;

  // Continuous dirt tire noise + sampled jet turbo afterburner loop
  private dirtFilter: BiquadFilterNode | null = null;
  private dirtGain: GainNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;
  private turboSampleSrc: AudioBufferSourceNode | null = null;
  private turboSampleGain: GainNode | null = null;

  // Continuous weather ambience loops (rain & wind)
  private rainLoopSrc: AudioBufferSourceNode | null = null;
  private rainLoopGain: GainNode | null = null;
  private windLoopSrc: AudioBufferSourceNode | null = null;
  private windLoopGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private lastGear = 1;
  private revBouncePhase = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(m: boolean): void {
    this.muted = m;
    if (!m) {
      this.ensureStarted();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.78, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private createWaveshaperCurve(amount = 18): Float32Array<ArrayBuffer> {
    const samples = 256;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
    }
    return curve;
  }

  private startSampleLoop(
    key: string,
    buf: AudioBuffer,
    initialGain = 0,
    loopStartFrac = 0.06,
    loopEndFrac = 0.94
  ): { src: AudioBufferSourceNode; gain: GainNode } | null {
    if (!this.ctx || !this.masterGain) return null;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // Trim edges slightly so MP3 encoder padding never causes a seam click
    if (buf.duration > 1.2) {
      src.loopStart = buf.duration * loopStartFrac;
      src.loopEnd = buf.duration * loopEndFrac;
    }
    const g = this.ctx.createGain();
    g.gain.value = initialGain;
    src.connect(g);
    g.connect(this.masterGain);
    src.start(0, src.loopStart || 0);
    if (key === "engine_moto") {
      this.engineSampleSrc = src;
      this.engineSampleGain = g;
    } else if (key === "turbo_jet") {
      this.turboSampleSrc = src;
      this.turboSampleGain = g;
    } else if (key === "rain_loop") {
      this.rainLoopSrc = src;
      this.rainLoopGain = g;
    } else if (key === "wind_loop") {
      this.windLoopSrc = src;
      this.windLoopGain = g;
    }
    return { src, gain: g };
  }

  private playBuffer(key: string, volume = 0.35, rate = 1.0, rateJitter = 0.0): boolean {
    if (this.muted || !this.ctx || !this.masterGain) return false;
    const buf = this.sfxBuffers.get(key);
    if (!buf) return false;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buf;
    const jitter = rateJitter > 0 ? (Math.random() * 2 - 1) * rateJitter : 0;
    src.playbackRate.value = Math.max(0.35, Math.min(2.4, rate + jitter));
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.masterGain);
    src.start();
    return true;
  }

  private ensureStarted(): void {
    if (this.ctx) {
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    // Master bus with gentle dynamics compressor
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.14;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.78;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.masterGain = master;

    // Reusable 2s white-noise buffer for dirt roost & fallback textures
    const noiseLen = ctx.sampleRate * 2;
    const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = nBuf;

    // 1. Dual-oscillator motocross sub/harmonic bed -> saturation -> dynamic lowpass -> gain
    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.value = 56;

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.value = 28;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.55;

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createWaveshaperCurve(16);
    shaper.oversample = "2x";

    const engFilter = ctx.createBiquadFilter();
    engFilter.type = "lowpass";
    engFilter.frequency.value = 320;
    engFilter.Q.value = 2.4;

    const engGain = ctx.createGain();
    engGain.gain.value = 0.0;

    osc1.connect(shaper);
    osc2.connect(subGain);
    subGain.connect(shaper);
    shaper.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);

    osc1.start();
    osc2.start();
    this.oscPrimary = osc1;
    this.oscSub = osc2;
    this.engineFilter = engFilter;
    this.engineGain = engGain;

    // 2. Continuous dirt/gravel tire texture loop
    const dirtSrc = ctx.createBufferSource();
    dirtSrc.buffer = nBuf;
    dirtSrc.loop = true;
    const dirtFilt = ctx.createBiquadFilter();
    dirtFilt.type = "bandpass";
    dirtFilt.frequency.value = 1100;
    dirtFilt.Q.value = 1.4;
    const dirtG = ctx.createGain();
    dirtG.gain.value = 0;
    dirtSrc.connect(dirtFilt);
    dirtFilt.connect(dirtG);
    dirtG.connect(master);
    dirtSrc.start();
    this.dirtFilter = dirtFilt;
    this.dirtGain = dirtG;

    // 3. Fallback turbo turbine noise loop (ducked automatically once turbo_jet.mp3 loads)
    const turboSrc = ctx.createBufferSource();
    turboSrc.buffer = nBuf;
    turboSrc.loop = true;
    const turboFilt = ctx.createBiquadFilter();
    turboFilt.type = "bandpass";
    turboFilt.frequency.value = 650;
    turboFilt.Q.value = 2.8;
    const turboG = ctx.createGain();
    turboG.gain.value = 0;
    turboSrc.connect(turboFilt);
    turboFilt.connect(turboG);
    turboG.connect(master);
    turboSrc.start();
    this.turboFilter = turboFilt;
    this.turboGain = turboG;

    // Preload original WAV SFX + curated CC0 Freesound.org HQ MP3 samples
    const soundList: Array<[string, string, boolean?]> = [
      ["grunt1", "/assets/sound/Grunt1.wav"],
      ["grunt2", "/assets/sound/Grunt2.wav"],
      ["grunt3", "/assets/sound/Grunt3.wav"],
      ["grunt4", "/assets/sound/Grunt4.wav"],
      ["fanfare", "/assets/sound/FanFare.wav"],
      ["lose", "/assets/sound/LoseRace.wav"],
      // Freesound.org CC0 (Public Domain) HQ samples
      ["engine_moto", "/assets/sound/freesound/engine_moto.mp3", true],
      ["turbo_jet", "/assets/sound/freesound/turbo_jet.mp3", true],
      ["rain_loop", "/assets/sound/freesound/rain_loop.mp3", true],
      ["wind_loop", "/assets/sound/freesound/wind_loop.mp3", true],
      ["turbo_whoosh", "/assets/sound/freesound/turbo_whoosh.mp3"],
      ["bike_crash", "/assets/sound/freesound/bike_crash.mp3"],
      ["metal_crash", "/assets/sound/freesound/metal_crash.mp3"],
      ["takedown_slam", "/assets/sound/freesound/takedown_slam.mp3"],
      ["landing_thud", "/assets/sound/freesound/landing_thud.mp3"],
      ["energizer", "/assets/sound/freesound/energizer.mp3"],
      ["boost_pad", "/assets/sound/freesound/boost_pad.mp3"],
      ["flashback", "/assets/sound/freesound/flashback.mp3"],
      ["thunder", "/assets/sound/freesound/thunder.mp3"],
      ["crowd_cheer", "/assets/sound/freesound/crowd_cheer.mp3"],
    ];

    for (const [key, url, isLoop] of soundList) {
      fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          if (!decoded) return;
          this.sfxBuffers.set(key, decoded);
          if (isLoop) {
            this.startSampleLoop(key, decoded, 0);
          }
        })
        .catch(() => {});
    }
  }

  public updateEngine(speedRatio: number, turboActive: boolean, grounded: boolean, throttle = 0): void {
    if (this.muted || !this.ctx || !this.oscPrimary || !this.oscSub || !this.engineFilter || !this.engineGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const clampedSpd = Math.max(0, Math.min(1.65, speedRatio));

    // Simulate 5-speed motocross gearbox RPM sweep
    const gear = Math.max(1, Math.min(5, Math.floor(clampedSpd * 3.4) + 1));
    const gearMin = (gear - 1) / 3.4;
    const gearSpan = 1 / 3.4;
    const gearFrac = Math.max(0, Math.min(1.25, (clampedSpd - gearMin) / gearSpan));

    let rpmFreq = 52 + gear * 12 + gearFrac * 78 + (turboActive ? 42 : 0);
    if (!grounded && throttle > 0) {
      // Airborne rev-limiter flutter!
      this.revBouncePhase += 0.35;
      rpmFreq += 26 + Math.sin(this.revBouncePhase) * 10;
    }
    if (gear > this.lastGear && grounded) {
      // Crisp upshift chirp
      this.engineFilter.frequency.setValueAtTime(1400, now);
    }
    this.lastGear = gear;

    const hasMotoSample = Boolean(this.engineSampleSrc && this.engineSampleGain);
    this.oscPrimary.frequency.setTargetAtTime(rpmFreq, now, 0.035);
    this.oscSub.frequency.setTargetAtTime(rpmFreq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(
      260 + clampedSpd * 720 + (turboActive ? 500 : 0) + (throttle > 0 ? 220 : 0),
      now,
      0.045
    );
    // Keep synthetic bed subtle as a low-end punch layer once the real motorcycle sample is active
    const synthScale = hasMotoSample ? 0.38 : 1.0;
    this.engineGain.gain.setTargetAtTime(
      (turboActive ? 0.09 : throttle !== 0 ? 0.062 : 0.032) * synthScale,
      now,
      0.05
    );

    if (this.engineSampleSrc && this.engineSampleGain) {
      const sampleRate = Math.max(0.82, Math.min(2.35, 0.86 + gear * 0.17 + gearFrac * 0.56 + (turboActive ? 0.28 : 0)));
      this.engineSampleSrc.playbackRate.setTargetAtTime(sampleRate, now, 0.045);
      const sampleVol = turboActive ? 0.20 : throttle !== 0 ? 0.16 : 0.075;
      this.engineSampleGain.gain.setTargetAtTime(sampleVol, now, 0.05);
    }

    if (this.dirtGain && this.dirtFilter) {
      const dirtVol = grounded ? Math.min(0.058, clampedSpd * 0.046) : 0;
      this.dirtGain.gain.setTargetAtTime(dirtVol, now, 0.05);
      this.dirtFilter.frequency.setTargetAtTime(850 + clampedSpd * 1100, now, 0.06);
    }

    const hasJetSample = Boolean(this.turboSampleSrc && this.turboSampleGain);
    if (this.turboSampleSrc && this.turboSampleGain) {
      this.turboSampleSrc.playbackRate.setTargetAtTime(0.88 + clampedSpd * 0.42, now, 0.06);
      this.turboSampleGain.gain.setTargetAtTime(turboActive ? 0.24 : 0, now, 0.05);
    }
    if (this.turboGain && this.turboFilter) {
      this.turboGain.gain.setTargetAtTime(turboActive ? (hasJetSample ? 0.025 : 0.095) : 0, now, 0.04);
      this.turboFilter.frequency.setTargetAtTime(turboActive ? 950 + clampedSpd * 900 : 400, now, 0.05);
    }
  }

  public updateWeatherAmbience(weather: WeatherType, speedRatio: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const clampedSpd = Math.max(0, Math.min(1.5, speedRatio));

    if (this.rainLoopGain) {
      const targetRain = weather === "storm" ? 0.22 : weather === "rain" ? 0.13 : 0;
      this.rainLoopGain.gain.setTargetAtTime(targetRain, now, 0.25);
    }
    if (this.windLoopGain && this.windLoopSrc) {
      const baseWind =
        weather === "dust"
          ? 0.16
          : weather === "storm"
            ? 0.12
            : weather === "snow"
              ? 0.10
              : weather === "fog"
                ? 0.045
                : 0.02;
      this.windLoopGain.gain.setTargetAtTime(baseWind + clampedSpd * 0.04, now, 0.25);
      this.windLoopSrc.playbackRate.setTargetAtTime(0.92 + clampedSpd * 0.25, now, 0.15);
    }
  }

  public playThunder(intensity = 1.0): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const vol = Math.max(0.12, Math.min(0.42, 0.30 * intensity));
    this.playBuffer("thunder", vol, 0.94, 0.1);
  }

  public playCountdown(go: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const freqs = go ? [660, 990] : [440];
    const dur = go ? 0.42 : 0.16;
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = go ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(go ? 0.12 : 0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }
  }

  public playTurbo(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const playedSample = this.playBuffer("turbo_whoosh", 0.36, 1.05, 0.06);
    const now = this.ctx.currentTime;
    // Punchy ignition bass thump (always layers cleanly beneath the Freesound whoosh)
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(playedSample ? 52 : 860, now + 0.24);
    gain.gain.setValueAtTime(playedSample ? 0.14 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playEnergizer(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.playBuffer("energizer", 0.34, 1.02, 0.05)) return;
    const now = this.ctx.currentTime;
    [660, 880, 1320].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      g.gain.setValueAtTime(0.1, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.2);
    });
  }

  public playBoostPad(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.playBuffer("boost_pad", 0.34, 1.05, 0.05)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(1180, now + 0.22);
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playLanding(intensity: number): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const vol = Math.max(0.06, Math.min(0.42, intensity * 0.32));
    if (this.playBuffer("landing_thud", vol, 0.92 + Math.min(0.25, intensity * 0.12), 0.08)) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
    g.gain.setValueAtTime(Math.min(0.24, intensity * 0.2), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playGoodJump(awesome: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (awesome) {
      this.playBuffer("energizer", 0.24, 1.18, 0.04);
    }
    const now = this.ctx.currentTime;
    const notes = awesome ? [523, 659, 784, 1046] : [440, 587];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.095, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.26);
    });
  }

  public playFlashback(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (this.playBuffer("flashback", 0.42, 1.0, 0.03)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.26);
    g.gain.setValueAtTime(0.15, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playTakedown(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // 1. Real Freesound heavy kinetic slam + metallic crunch
    const slamOk = this.playBuffer("takedown_slam", 0.42, 1.0, 0.08);
    const metalOk = this.playBuffer("metal_crash", 0.34, 1.06, 0.1);

    // 2. Sub-bass fallback / punch reinforcement
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    subG.gain.setValueAtTime(slamOk ? 0.14 : 0.24, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.26);

    if (!metalOk && this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.setValueAtTime(1450, now);
      filt.frequency.exponentialRampToValueAtTime(420, now + 0.2);
      filt.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      n.connect(filt);
      filt.connect(ng);
      ng.connect(this.masterGain);
      n.start(now);
      n.stop(now + 0.24);
    }

    // 3. Rising 100% Turbo overcharge power-chord chime
    [587, 880, 1175].forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now + 0.04 + idx * 0.035);
      g.gain.setValueAtTime(0.075, now + 0.04 + idx * 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + idx * 0.035);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + 0.04 + idx * 0.035);
      osc.stop(now + 0.3 + idx * 0.035);
    });
  }

  public playCrash(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    // Real Freesound bike crash clatter + rider grunt + dirt thud
    this.playBuffer("bike_crash", 0.36, 1.0, 0.1);
    const idx = 1 + Math.floor(Math.random() * 4);
    this.playBuffer(`grunt${idx}`, 0.28, 1.0, 0.05) || this.playBuffer("grunt1", 0.28);
    this.playLanding(1.1);
  }

  public playFanfare(podium = true): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    if (podium) {
      this.playBuffer("crowd_cheer", 0.34, 1.0, 0.03);
    }
    const played =
      this.playBuffer(podium ? "fanfare" : "lose", 0.34) || this.playBuffer("fanfare", 0.34);
    if (!played && podium) {
      const now = this.ctx.currentTime;
      const notes = [
        [523.25, 0.0, 0.14],
        [659.25, 0.13, 0.14],
        [783.99, 0.26, 0.16],
        [1046.5, 0.42, 0.52],
      ];
      for (const [freq, off, dur] of notes) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now + off);
        g.gain.setValueAtTime(0.11, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + dur);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + off);
        osc.stop(now + off + dur + 0.02);
      }
    }
  }
}
