// ============================================================================
// 16-BIT SNES CHIPTUNE AUDIO & SOUND EFFECTS ENGINE (Section 13)
// Synthesizes crisp WebAudio SFX + toggleable chiptune background loops
// for Menu/HQ, Flight, Orbit, Landing, and Newspaper screens.
// ============================================================================

export type MusicTheme = 'none' | 'menu' | 'flight' | 'orbit' | 'landing' | 'newspaper';

const THEME_PATTERNS: Record<Exclude<MusicTheme, 'none'>, { tempoMs: number; notes: number[]; wave: OscillatorType }> = {
  menu: { tempoMs: 280, wave: 'triangle', notes: [261.63, 329.63, 392.0, 523.25, 392.0, 329.63, 293.66, 392.0] },
  flight: { tempoMs: 175, wave: 'square', notes: [196.0, 246.94, 293.66, 392.0, 329.63, 293.66, 246.94, 220.0] },
  orbit: { tempoMs: 420, wave: 'sine', notes: [329.63, 493.88, 587.33, 493.88, 392.0, 493.88, 659.25, 587.33] },
  landing: { tempoMs: 210, wave: 'triangle', notes: [220.0, 261.63, 329.63, 261.63, 196.0, 246.94, 293.66, 246.94] },
  newspaper: { tempoMs: 190, wave: 'square', notes: [392.0, 392.0, 440.0, 392.0, 523.25, 493.88, 392.0, 329.63] },
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private musicEnabled = false;
  private currentTheme: MusicTheme = 'none';
  private musicTimer: number | null = null;
  private musicStep = 0;

  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private boosterGain: GainNode | null = null;
  private rcsGain: GainNode | null = null;
  private noiseStarted = false;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(val: boolean): void {
    this.enabled = val;
    if (!val) {
      this.stopThrust();
      this.stopMusicLoop();
    } else if (this.musicEnabled && this.currentTheme !== 'none') {
      this.startMusicLoop();
    }
  }

  public setMusicEnabled(val: boolean): void {
    this.musicEnabled = val;
    if (val && this.enabled && this.currentTheme !== 'none') {
      this.startMusicLoop();
    } else {
      this.stopMusicLoop();
    }
  }

  public setMusicTheme(theme: MusicTheme): void {
    if (this.currentTheme === theme) return;
    this.currentTheme = theme;
    this.stopMusicLoop();
    if (this.musicEnabled && this.enabled && theme !== 'none') {
      this.startMusicLoop();
    }
  }

  private startMusicLoop(): void {
    this.stopMusicLoop();
    if (this.currentTheme === 'none' || typeof window === 'undefined') return;
    const pat = THEME_PATTERNS[this.currentTheme];
    this.musicStep = 0;
    this.musicTimer = window.setInterval(() => {
      if (!this.enabled || !this.musicEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx || ctx.state !== 'running') return;
      const freq = pat.notes[this.musicStep % pat.notes.length];
      this.musicStep += 1;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = pat.wave;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + pat.tempoMs / 1000 * 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + pat.tempoMs / 1000);
    }, pat.tempoMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureEngineNoise(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.noiseStarted) return;
    this.noiseStarted = true;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.08 * white) / 1.08;
      data[i] = last * 3.2;
    }

    const hissBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const hissData = hissBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) hissData[i] = Math.random() * 2 - 1;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.engineFilter = filter;
    this.engineGain = gain;

    const bSrc = ctx.createBufferSource();
    bSrc.buffer = buffer;
    bSrc.loop = true;
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.value = 480;
    const bGain = ctx.createGain();
    bGain.gain.value = 0;
    bSrc.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(ctx.destination);
    bSrc.start();
    this.boosterGain = bGain;

    const rSrc = ctx.createBufferSource();
    rSrc.buffer = hissBuffer;
    rSrc.loop = true;
    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'highpass';
    rFilter.frequency.value = 2800;
    const rGain = ctx.createGain();
    rGain.gain.value = 0;
    rSrc.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(ctx.destination);
    rSrc.start();
    this.rcsGain = rGain;
  }

  public updateThrust(mainFlame: number, boosterFlame: number, atmPressure: number, rcsIntensity = 0): void {
    if (!this.enabled) {
      this.stopThrust();
      return;
    }
    if (mainFlame <= 0.01 && boosterFlame <= 0.01 && rcsIntensity <= 0.05 && !this.noiseStarted) return;
    this.ensureEngineNoise();
    if (!this.ctx || !this.engineGain || !this.engineFilter || !this.boosterGain || !this.rcsGain) return;

    const now = this.ctx.currentTime;
    const spaceAtten = 0.25 + 0.75 * Math.min(1, atmPressure * 2.5);
    this.engineGain.gain.setTargetAtTime(Math.min(0.19, mainFlame * 0.16 * spaceAtten), now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(110 + 380 * Math.min(1, atmPressure * 2) + mainFlame * 160, now, 0.08);
    this.boosterGain.gain.setTargetAtTime(Math.min(0.16, (boosterFlame > 0 ? 0.14 : 0) * spaceAtten), now, 0.05);
    this.rcsGain.gain.setTargetAtTime(Math.min(0.065, rcsIntensity * 0.06), now, 0.025);
  }

  public stopThrust(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.engineGain) this.engineGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.boosterGain) this.boosterGain.gain.setTargetAtTime(0, now, 0.04);
    if (this.rcsGain) this.rcsGain.gain.setTargetAtTime(0, now, 0.03);
  }

  public playClick(pitch = 640): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(pitch, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.32, ctx.currentTime + 0.045);
    gain.gain.setValueAtTime(0.045, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  }

  public playSnap(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.06);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.085);
  }

  public playDecouple(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playChute(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.25);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [880, 660].forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
    });
  }

  public playOrbitFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const now = ctx.currentTime + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  public playCrash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.62);
  }
}

export const soundEngine = new SoundEngine();
