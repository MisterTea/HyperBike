// AAA Multi-Layer Procedural Web Audio Engine + Sampled SFX (starts muted by default)

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = true;
  private masterGain: GainNode | null = null;

  // Dual-oscillator motocross engine
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  // Continuous dirt tire noise + turbo turbine jet
  private dirtFilter: BiquadFilterNode | null = null;
  private dirtGain: GainNode | null = null;
  private turboFilter: BiquadFilterNode | null = null;
  private turboGain: GainNode | null = null;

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
      this.masterGain.gain.setTargetAtTime(m ? 0 : 0.72, this.ctx.currentTime, 0.04);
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
    master.gain.value = this.muted ? 0 : 0.72;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.masterGain = master;

    // Reusable 2s white-noise buffer for dirt roost, turbo turbine, splashes, and impacts
    const noiseLen = ctx.sampleRate * 2;
    const nBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const ch = nBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = nBuf;

    // 1. Dual-oscillator motocross engine -> saturation -> dynamic lowpass -> gain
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

    // 3. Continuous turbo afterburner turbine loop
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

    // Preload original WAV SFX
    for (const [key, url] of [
      ["grunt1", "/assets/sound/Grunt1.wav"],
      ["grunt2", "/assets/sound/Grunt2.wav"],
      ["grunt3", "/assets/sound/Grunt3.wav"],
      ["grunt4", "/assets/sound/Grunt4.wav"],
      ["fanfare", "/assets/sound/FanFare.wav"],
      ["lose", "/assets/sound/LoseRace.wav"],
    ]) {
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
          if (decoded) this.sfxBuffers.set(key, decoded);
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

    this.oscPrimary.frequency.setTargetAtTime(rpmFreq, now, 0.035);
    this.oscSub.frequency.setTargetAtTime(rpmFreq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(
      260 + clampedSpd * 720 + (turboActive ? 500 : 0) + (throttle > 0 ? 220 : 0),
      now,
      0.045
    );
    this.engineGain.gain.setTargetAtTime(
      turboActive ? 0.09 : throttle !== 0 ? 0.062 : 0.032,
      now,
      0.05
    );

    if (this.dirtGain && this.dirtFilter) {
      const dirtVol = grounded ? Math.min(0.065, clampedSpd * 0.05) : 0;
      this.dirtGain.gain.setTargetAtTime(dirtVol, now, 0.05);
      this.dirtFilter.frequency.setTargetAtTime(850 + clampedSpd * 1100, now, 0.06);
    }

    if (this.turboGain && this.turboFilter) {
      this.turboGain.gain.setTargetAtTime(turboActive ? 0.095 : 0, now, 0.04);
      this.turboFilter.frequency.setTargetAtTime(turboActive ? 950 + clampedSpd * 900 : 400, now, 0.05);
    }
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
    const now = this.ctx.currentTime;
    // Ignition bass thump + rising turbine whistle
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(860, now + 0.3);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);

    if (this.noiseBuffer) {
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = "bandpass";
      filt.frequency.setValueAtTime(400, now);
      filt.frequency.exponentialRampToValueAtTime(2400, now + 0.28);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      n.connect(filt);
      filt.connect(ng);
      ng.connect(this.masterGain);
      n.start(now);
      n.stop(now + 0.34);
    }
  }

  public playEnergizer(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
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
    const now = this.ctx.currentTime;
    const vol = Math.max(0.04, Math.min(0.24, intensity * 0.2));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.12);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playGoodJump(awesome: boolean): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = awesome ? [523, 659, 784, 1046] : [440, 587];
    notes.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);
      gain.gain.setValueAtTime(0.11, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.24);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.26);
    });
  }

  public playFlashback(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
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

    // 1. Heavy sub-bass kinetic impact slam
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = "triangle";
    sub.frequency.setValueAtTime(155, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.22);
    subG.gain.setValueAtTime(0.24, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.26);

    // 2. Crunchy metallic crash burst
    if (this.noiseBuffer) {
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
      g.gain.setValueAtTime(0.085, now + 0.04 + idx * 0.035);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28 + idx * 0.035);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + 0.04 + idx * 0.035);
      osc.stop(now + 0.3 + idx * 0.035);
    });
  }

  public playCrash(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const idx = 1 + Math.floor(Math.random() * 4);
    const buf = this.sfxBuffers.get(`grunt${idx}`) || this.sfxBuffers.get("grunt1");
    if (buf) {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      gain.gain.value = 0.3;
      src.connect(gain);
      gain.connect(this.masterGain);
      src.start();
    }
    this.playLanding(1.2);
  }

  public playFanfare(podium = true): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const buf = this.sfxBuffers.get(podium ? "fanfare" : "lose") || this.sfxBuffers.get("fanfare");
    if (buf) {
      const src = this.ctx.createBufferSource();
      const gain = this.ctx.createGain();
      src.buffer = buf;
      gain.gain.value = 0.34;
      src.connect(gain);
      gain.connect(this.masterGain);
      src.start();
    } else if (podium) {
      // Bright procedural brass fanfare fallback if WAV buffer hasn't decoded yet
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
