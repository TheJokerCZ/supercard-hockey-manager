export interface GoalHornPreset {
  id: string;
  name: string;
  subtitle: string;
  accent: string;
}

export const GOAL_HORN_PRESETS: GoalHornPreset[] = [
  { id: 'auto', name: 'Podle klubu', subtitle: 'Unikátní tón', accent: '#38BDF8' },
  { id: 'horn-1', name: 'Aréna Sever', subtitle: 'Hluboký akord', accent: '#F59E0B' },
  { id: 'horn-2', name: 'Přístavní siréna', subtitle: 'Lodní bas', accent: '#0EA5E9' },
  { id: 'horn-3', name: 'Ocelárna', subtitle: 'Tvrdý kvintakord', accent: '#EF4444' },
  { id: 'horn-4', name: 'Expres 99', subtitle: 'Rychlý nástup', accent: '#F97316' },
  { id: 'horn-5', name: 'Ledová Bouře', subtitle: 'Disonantní tlak', accent: '#8B5CF6' },
  { id: 'horn-6', name: 'Zlatý Zvon', subtitle: 'Vítězná fanfára', accent: '#EAB308' },
  { id: 'horn-7', name: 'Horský Hrom', subtitle: 'Široký echo tón', accent: '#10B981' },
  { id: 'horn-8', name: 'Noční Hlídka', subtitle: 'Mollový tón', accent: '#EC4899' },
  { id: 'horn-9', name: 'Turbína', subtitle: 'Průrazný střed', accent: '#DC2626' },
  { id: 'horn-10', name: 'Maják', subtitle: 'Klasická hala', accent: '#14B8A6' },
  { id: 'horn-11', name: 'Vulkán', subtitle: 'Těžký spodní tón', accent: '#E11D48' },
  { id: 'horn-12', name: 'Finále', subtitle: 'Grandiózní durový', accent: '#6366F1' },
];

const PREFS_KEY = 'iceclash_audio_prefs_v1';

interface AudioPrefs {
  muted: boolean;
  hapticsEnabled: boolean;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private hapticsEnabled = true;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const raw = localStorage.getItem(PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<AudioPrefs>;
          this.muted = Boolean(parsed.muted);
          this.hapticsEnabled = parsed.hapticsEnabled !== false;
        }
      } catch {
        // Ignore storage read errors
      }
    }
  }

  private persist() {
    try {
      const payload: AudioPrefs = {
        muted: this.muted,
        hapticsEnabled: this.hapticsEnabled,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage write errors
    }
  }

  private initCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
    this.persist();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public isHapticsEnabled(): boolean {
    return this.hapticsEnabled;
  }

  public setHapticsEnabled(val: boolean): void {
    this.hapticsEnabled = val;
    this.persist();
  }

  public haptic(pattern: number | number[]): void {
    if (!this.hapticsEnabled || typeof navigator === 'undefined') return;
    try {
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibration APIs
    }
  }

  public playClick(): void {
    this.haptic(8);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  public playCardFlip(): void {
    this.haptic(12);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playFoilTear(intensity = 0.6): void {
    this.haptic([12, 18, 12]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const dur = 0.16;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800 + intensity * 1200;
    filter.Q.value = 1.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09 * intensity, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  public playPackReveal(isHighRarity = false): void {
    this.haptic(isHighRarity ? [20, 40, 60] : [18, 28]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = isHighRarity ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 493.88, 587.33];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = isHighRarity ? 'triangle' : 'sine';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(isHighRarity ? 0.14 : 0.09, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  public playWinChime(): void {
    this.haptic([25, 40, 40]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playError(): void {
    this.haptic([35, 30, 35]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.linearRampToValueAtTime(140, now + 0.16);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playGoalHorn(clubSeed = 'pvl', hornId = 'auto'): void {
    this.haptic([80, 40, 120]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const key = hornId && hornId !== 'auto' ? hornId : clubSeed;
    let seed = 0;
    for (let i = 0; i < key.length; i++) {
      seed = (seed + key.charCodeAt(i) * (i + 3)) % 997;
    }

    const basePitch = 98 + (seed % 78);
    const chords = [
      [1, 1.25, 1.5],
      [1, 1.2, 1.5],
      [1, 1.33, 1.5],
      [1, 1.25, 1.5, 1.87],
      [1, 1.5, 2.0],
      [1, 1.12, 1.5],
    ];
    const chord = chords[seed % chords.length];

    const masterGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 1.25);

    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.16, now + 0.06);
    masterGain.gain.setValueAtTime(0.15, now + 0.95);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 1.35);

    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    chord.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'square';
      const detune = (idx - 1) * 5;
      osc.frequency.setValueAtTime(basePitch * ratio, now);
      osc.detune.setValueAtTime(detune, now);
      const g = ctx.createGain();
      g.gain.value = 1 / chord.length;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + 1.38);
    });
  }

  public playWhistle(): void {
    this.haptic([18, 25, 30]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    [2820, 3160].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 0.96, now + 0.28);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + 0.02);
      gain.gain.setValueAtTime(0.05, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    });
  }

  public playStickSlap(): void {
    this.haptic(14);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const dur = 0.075;
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  public playBoardHit(): void {
    this.haptic([35, 20, 45]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.19);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  public playPostPing(): void {
    this.haptic([16, 20, 35]);
    if (this.muted) return;
    const ctx = this.initCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const freqs: Array<{ f: number; type: OscillatorType; g: number; dur: number }> = [
      { f: 1560, type: 'sine', g: 0.17, dur: 0.48 },
      { f: 2340, type: 'triangle', g: 0.1, dur: 0.34 },
      { f: 3120, type: 'sine', g: 0.05, dur: 0.22 },
    ];

    freqs.forEach(({ f, type, g, dur }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.985, now + dur);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(g, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  }
}

export const sound = new SoundEngine();
