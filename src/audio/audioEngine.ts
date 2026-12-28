import { useEffect, useState } from 'react';
import { CardRarity } from '../types/game';
import {
  AudioCategory,
  AudioPreferences,
  DEFAULT_AUDIO_PREFERENCES,
} from './types';
import { getGoalHornById } from './goalHorns';

const PREFS_KEY = 'iceclash_audio_v2';

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private prefs: AudioPreferences = this.loadPrefs();
  private listeners = new Set<() => void>();
  private activeHornStoppers: Array<() => void> = [];
  private activeHornId: string | null = null;
  private activeHornTimer: number | null = null;

  private loadPrefs(): AudioPreferences {
    if (typeof window === 'undefined') {
      return {
        ...DEFAULT_AUDIO_PREFERENCES,
        categories: { ...DEFAULT_AUDIO_PREFERENCES.categories },
      };
    }
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) {
        return {
          ...DEFAULT_AUDIO_PREFERENCES,
          categories: { ...DEFAULT_AUDIO_PREFERENCES.categories },
        };
      }
      const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
      return {
        masterEnabled:
          typeof parsed.masterEnabled === 'boolean' ? parsed.masterEnabled : true,
        masterVolume:
          typeof parsed.masterVolume === 'number'
            ? clamp(parsed.masterVolume, 0, 1)
            : DEFAULT_AUDIO_PREFERENCES.masterVolume,
        categories: {
          goalHorns: parsed.categories?.goalHorns !== false,
          matchArena: parsed.categories?.matchArena !== false,
          packsAndCards: parsed.categories?.packsAndCards !== false,
          uiSubtle: parsed.categories?.uiSubtle !== false,
        },
        haptics: parsed.haptics !== false,
      };
    } catch {
      return {
        ...DEFAULT_AUDIO_PREFERENCES,
        categories: { ...DEFAULT_AUDIO_PREFERENCES.categories },
      };
    }
  }

  private persist(): void {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch {
      // Ignore storage errors
    }
  }

  private emit(): void {
    this.listeners.forEach((fn) => fn());
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -12;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.15;

      const masterGain = ctx.createGain();
      masterGain.gain.value = this.prefs.masterEnabled ? this.prefs.masterVolume : 0;

      const reverbNode = ctx.createConvolver();
      reverbNode.buffer = this.createArenaImpulseResponse(ctx, 1.85);

      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.55;

      reverbNode.connect(reverbReturn);
      reverbReturn.connect(masterGain);
      masterGain.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.reverbNode = reverbNode;
      this.noiseBuffer = this.createWhiteNoiseBuffer(ctx, 2.5);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createArenaImpulseResponse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    const earlyTaps = [0.011, 0.023, 0.037, 0.056, 0.079, 0.112];

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / ctx.sampleRate;
        const env = Math.pow(1 - i / length, 2.65);
        const white = Math.random() * 2 - 1;
        // Soft arena wall damping
        lp = lp * 0.58 + white * 0.42;
        data[i] = lp * env * 0.5;
        if (t < 0.004) data[i] *= t / 0.004;
      }
      for (const tap of earlyTaps) {
        const idx = Math.floor((tap + ch * 0.003) * ctx.sampleRate);
        if (idx > 0 && idx < length) {
          data[idx] += (ch === 0 ? 0.35 : 0.28) * Math.exp(-tap * 8);
        }
      }
    }
    return buffer;
  }

  private createSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const buffer = new ArrayBuffer(samples * 4);
    const curve = new Float32Array(buffer);
    const k = Math.max(1, drive);
    const norm = Math.tanh(k);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      curve[i] = Math.tanh(x * k) / norm;
    }
    return curve;
  }

  private canPlay(category: AudioCategory, ignoreCategory = false): boolean {
    if (!this.prefs.masterEnabled || this.prefs.masterVolume <= 0.001) return false;
    return ignoreCategory || this.prefs.categories[category];
  }

  private updateMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.prefs.masterEnabled ? this.prefs.masterVolume : 0;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  // ===== PUBLIC PREFS API =====

  public getPreferences(): AudioPreferences {
    return {
      ...this.prefs,
      categories: { ...this.prefs.categories },
    };
  }

  public getActiveHornId(): string | null {
    return this.activeHornId;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public setMasterEnabled(enabled: boolean): void {
    this.prefs = { ...this.prefs, masterEnabled: enabled };
    if (!enabled) this.stopGoalHorn();
    this.updateMasterGain();
    this.persist();
    this.emit();
  }

  public toggleMaster(): boolean {
    const next = !this.prefs.masterEnabled;
    this.setMasterEnabled(next);
    return next;
  }

  public setMasterVolume(volume: number): void {
    this.prefs = { ...this.prefs, masterVolume: clamp(volume, 0, 1) };
    this.updateMasterGain();
    this.persist();
    this.emit();
  }

  public setCategoryEnabled(category: AudioCategory, enabled: boolean): void {
    this.prefs = {
      ...this.prefs,
      categories: { ...this.prefs.categories, [category]: enabled },
    };
    if (category === 'goalHorns' && !enabled) {
      this.stopGoalHorn();
    }
    this.persist();
    this.emit();
  }

  public toggleCategory(category: AudioCategory): boolean {
    const next = !this.prefs.categories[category];
    this.setCategoryEnabled(category, next);
    return next;
  }

  public setHapticsEnabled(enabled: boolean): void {
    this.prefs = { ...this.prefs, haptics: enabled };
    this.persist();
    this.emit();
  }

  public haptic(pattern: number | number[]): void {
    if (!this.prefs.haptics || typeof navigator === 'undefined') return;
    try {
      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported vibration APIs
    }
  }

  // ===== GOAL HORNS (32 UNIQUE PIL CLUBS) =====

  public stopGoalHorn(): void {
    if (this.activeHornTimer !== null) {
      window.clearTimeout(this.activeHornTimer);
      this.activeHornTimer = null;
    }
    const stoppers = this.activeHornStoppers;
    this.activeHornStoppers = [];
    for (const stop of stoppers) {
      stop();
    }
    if (this.activeHornId !== null) {
      this.activeHornId = null;
      this.emit();
    }
  }

  public playGoalHorn(
    hornId?: string | null,
    opts?: { withCrowd?: boolean; isAway?: boolean; ignoreCategory?: boolean }
  ): void {
    const withCrowd = Boolean(opts?.withCrowd);
    const isAway = Boolean(opts?.isAway);
    const ignoreCategory = Boolean(opts?.ignoreCategory);

    if (withCrowd) {
      this.haptic(isAway ? [40, 30, 50] : [90, 40, 130, 40, 90]);
    } else {
      this.haptic(35);
    }

    if (!this.canPlay('goalHorns', ignoreCategory)) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    this.stopGoalHorn();

    const horn = getGoalHornById(hornId);
    const now = ctx.currentTime + 0.015;
    const hornMasterScale = isAway ? 0.68 : 0.96;

    const hornBus = ctx.createGain();
    hornBus.gain.setValueAtTime(1.0, now);

    const dryGain = ctx.createGain();
    dryGain.gain.value = 1 - horn.reverbWet * 0.45;
    const wetGain = ctx.createGain();
    wetGain.gain.value = horn.reverbWet;

    hornBus.connect(dryGain);
    hornBus.connect(wetGain);
    dryGain.connect(this.masterGain);
    wetGain.connect(this.reverbNode);

    const localNodes: AudioNode[] = [];
    const localSources: Array<OscillatorNode | AudioBufferSourceNode> = [];
    const saturationCurve = this.createSaturationCurve(horn.drive);

    let maxEndOffset = 0;

    horn.blasts.forEach((blast) => {
      const start = now + blast.startSec;
      const end = start + blast.durationSec;
      const scale = (blast.gainScale ?? 1) * hornMasterScale;
      maxEndOffset = Math.max(maxEndOffset, blast.startSec + blast.durationSec);

      const blastGain = ctx.createGain();
      blastGain.gain.setValueAtTime(0.0001, start);
      blastGain.gain.linearRampToValueAtTime(0.28 * scale, start + 0.055);
      blastGain.gain.setValueAtTime(0.26 * scale, Math.max(start + 0.07, end - 0.11));
      blastGain.gain.exponentialRampToValueAtTime(0.0001, end + 0.12);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = horn.resonanceQ;
      filter.frequency.setValueAtTime(Math.min(2800, horn.cutoffHz * 1.35), start);
      filter.frequency.exponentialRampToValueAtTime(horn.cutoffHz, start + 0.14);
      filter.frequency.exponentialRampToValueAtTime(Math.max(260, horn.cutoffHz * 0.72), end + 0.1);

      const shaper = ctx.createWaveShaper();
      shaper.curve = saturationCurve;
      shaper.oversample = '2x';

      shaper.connect(filter);
      filter.connect(blastGain);
      blastGain.connect(hornBus);
      localNodes.push(shaper, filter, blastGain);

      // Vibrato LFO
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = horn.vibratoRateHz;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = horn.vibratoDepthCents;
      lfo.connect(lfoGain);
      lfo.start(start);
      lfo.stop(end + 0.15);
      localSources.push(lfo);

      // Voices
      const voiceGainVal = 0.88 / Math.max(1, horn.frequencies.length);
      horn.frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = horn.waveforms[idx % horn.waveforms.length] ?? 'sawtooth';
        osc.detune.value = horn.detuneCents[idx % horn.detuneCents.length] ?? 0;
        lfoGain.connect(osc.detune);

        osc.frequency.setValueAtTime(freq, start);
        if (blast.pitchBend) {
          osc.frequency.exponentialRampToValueAtTime(
            Math.max(30, freq * (1 + blast.pitchBend)),
            end
          );
        }

        const vGain = ctx.createGain();
        vGain.gain.value = voiceGainVal;
        osc.connect(vGain);
        vGain.connect(shaper);
        osc.start(start);
        osc.stop(end + 0.16);
        localSources.push(osc);
      });

      // Sub-octave weight
      if (horn.subOctaveGain > 0.01) {
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        const subFreq = Math.max(36, horn.frequencies[0] * 0.5);
        sub.frequency.setValueAtTime(subFreq, start);
        if (blast.pitchBend) {
          sub.frequency.exponentialRampToValueAtTime(
            Math.max(30, subFreq * (1 + blast.pitchBend)),
            end
          );
        }
        const subGain = ctx.createGain();
        subGain.gain.value = horn.subOctaveGain * 0.55;
        sub.connect(subGain);
        subGain.connect(blastGain);
        sub.start(start);
        sub.stop(end + 0.16);
        localSources.push(sub);
      }

      // Pressurized air hiss on blast attack
      if (horn.airNoiseGain > 0.005) {
        const air = ctx.createBufferSource();
        air.buffer = this.noiseBuffer!;
        const airFilter = ctx.createBiquadFilter();
        airFilter.type = 'bandpass';
        airFilter.frequency.value = Math.min(4200, horn.cutoffHz * 2.2);
        airFilter.Q.value = 1.4;
        const airGain = ctx.createGain();
        airGain.gain.setValueAtTime(0.0001, start);
        airGain.gain.linearRampToValueAtTime(horn.airNoiseGain * scale, start + 0.03);
        airGain.gain.exponentialRampToValueAtTime(0.0001, Math.min(end, start + 0.24));
        air.connect(airFilter);
        airFilter.connect(airGain);
        airGain.connect(hornBus);
        air.start(start, Math.random() * 1.2);
        air.stop(Math.min(end, start + 0.28));
        localSources.push(air);
      }
    });

    // Optional stadium crowd roar swell
    if (withCrowd) {
      const crowdDur = Math.min(3.2, maxEndOffset + 1.15);
      const crowd = ctx.createBufferSource();
      crowd.buffer = this.noiseBuffer;
      crowd.loop = true;

      const cFilter = ctx.createBiquadFilter();
      cFilter.type = 'bandpass';
      cFilter.frequency.setValueAtTime(480, now);
      cFilter.frequency.linearRampToValueAtTime(980, now + 0.65);
      cFilter.frequency.linearRampToValueAtTime(620, now + crowdDur);
      cFilter.Q.value = 0.65;

      const cGain = ctx.createGain();
      const peak = isAway ? 0.075 : 0.15;
      cGain.gain.setValueAtTime(0.0001, now);
      cGain.gain.linearRampToValueAtTime(peak, now + 0.35);
      cGain.gain.setValueAtTime(peak * 0.85, now + Math.max(0.5, crowdDur * 0.6));
      cGain.gain.exponentialRampToValueAtTime(0.0001, now + crowdDur);

      crowd.connect(cFilter);
      cFilter.connect(cGain);
      cGain.connect(this.reverbNode);
      cGain.connect(this.masterGain);
      crowd.start(now, Math.random());
      crowd.stop(now + crowdDur + 0.05);
      localSources.push(crowd);
      maxEndOffset = Math.max(maxEndOffset, crowdDur);
    }

    let stopped = false;
    const stopNow = () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        hornBus.gain.cancelScheduledValues(t);
        hornBus.gain.setValueAtTime(Math.max(0.0001, hornBus.gain.value), t);
        hornBus.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
      } catch {
        // Ignore teardown errors
      }
      window.setTimeout(() => {
        localSources.forEach((src) => {
          try {
            src.stop();
          } catch {
            // Already stopped
          }
        });
        localNodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // Already disconnected
          }
        });
        try {
          hornBus.disconnect();
          dryGain.disconnect();
          wetGain.disconnect();
        } catch {
          // Ignore
        }
      }, 90);
    };

    this.activeHornStoppers.push(stopNow);
    this.activeHornId = horn.id;
    this.emit();

    this.activeHornTimer = window.setTimeout(() => {
      if (this.activeHornId === horn.id) {
        this.activeHornId = null;
        this.activeHornStoppers = [];
        this.activeHornTimer = null;
        this.emit();
      }
    }, Math.ceil((maxEndOffset + 0.25) * 1000));
  }

  // ===== MATCH & ARENA =====

  public playWhistle(style: 'faceoff' | 'stoppage' = 'faceoff'): void {
    this.haptic(style === 'faceoff' ? [16, 22, 16] : [14, 18]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = style === 'faceoff' ? 0.34 : 0.42;

    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.linearRampToValueAtTime(0.095, now + 0.018);
    bus.gain.setValueAtTime(0.088, now + dur - 0.09);
    bus.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    // Authentic pea-whistle trill AM modulation
    const trillOsc = ctx.createOscillator();
    trillOsc.type = 'sine';
    trillOsc.frequency.value = style === 'faceoff' ? 34 : 28;
    const trillGain = ctx.createGain();
    trillGain.gain.value = 0.32;
    const trillTarget = ctx.createGain();
    trillTarget.gain.value = 0.72;
    trillOsc.connect(trillGain);
    trillGain.connect(trillTarget.gain);
    trillTarget.connect(bus);

    const f1 = ctx.createOscillator();
    f1.type = 'sine';
    f1.frequency.setValueAtTime(2840, now);
    f1.frequency.linearRampToValueAtTime(2740, now + dur);

    const f2 = ctx.createOscillator();
    f2.type = 'sine';
    f2.frequency.setValueAtTime(3115, now);
    f2.frequency.linearRampToValueAtTime(3010, now + dur);

    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuffer;
    const bFilter = ctx.createBiquadFilter();
    bFilter.type = 'bandpass';
    bFilter.frequency.value = 3400;
    bFilter.Q.value = 2.6;
    const bGain = ctx.createGain();
    bGain.gain.value = 0.14;

    f1.connect(trillTarget);
    f2.connect(trillTarget);
    breath.connect(bFilter);
    bFilter.connect(bGain);
    bGain.connect(bus);

    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    bus.connect(this.masterGain);
    bus.connect(wet);
    wet.connect(this.reverbNode);

    trillOsc.start(now);
    f1.start(now);
    f2.start(now);
    breath.start(now);
    trillOsc.stop(now + dur + 0.02);
    f1.stop(now + dur + 0.02);
    f2.stop(now + dur + 0.02);
    breath.stop(now + dur + 0.02);
  }

  public playPeriodBuzzer(): void {
    this.haptic([70, 35, 95]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const dur = 0.95;

    const shaper = ctx.createWaveShaper();
    shaper.curve = this.createSaturationCurve(3.6);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 820;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    gain.gain.setValueAtTime(0.17, now + dur - 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    const wet = ctx.createGain();
    wet.gain.value = 0.45;

    shaper.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    gain.connect(wet);
    wet.connect(this.reverbNode);

    [108, 146, 216].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 1 ? 'square' : 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = (i - 1) * 8;
      const g = ctx.createGain();
      g.gain.value = 0.36;
      osc.connect(g);
      g.connect(shaper);
      osc.start(now);
      osc.stop(now + dur + 0.04);
    });
  }

  public playStickSlap(power: 'wrist' | 'slap' = 'wrist'): void {
    this.haptic(power === 'slap' ? 18 : 10);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const isSlap = power === 'slap';

    // Crisp stick-on-puck crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isSlap ? 1900 : 1450, now);
    bp.frequency.exponentialRampToValueAtTime(680, now + 0.06);
    bp.Q.value = 1.4;

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(isSlap ? 0.24 : 0.14, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + (isSlap ? 0.095 : 0.06));

    // Puck thump body
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(isSlap ? 240 : 190, now);
    body.frequency.exponentialRampToValueAtTime(65, now + 0.055);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(isSlap ? 0.18 : 0.1, now);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    nGain.connect(this.reverbNode);

    body.connect(bGain);
    bGain.connect(this.masterGain);

    noise.start(now, Math.random() * 0.5);
    noise.stop(now + 0.12);
    body.start(now);
    body.stop(now + 0.08);
  }

  public playBoardHit(heavy = false): void {
    this.haptic(heavy ? [40, 20, 55] : [25, 16]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Deep board thud
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(heavy ? 128 : 148, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.24 : 0.16));
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(heavy ? 0.34 : 0.22, now);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.26 : 0.18));

    // Plexiglass rattle
    const rattle = ctx.createBufferSource();
    rattle.buffer = this.noiseBuffer;
    const rf = ctx.createBiquadFilter();
    rf.type = 'bandpass';
    rf.frequency.setValueAtTime(heavy ? 640 : 880, now);
    rf.Q.value = 1.9;
    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(heavy ? 0.18 : 0.11, now);
    rGain.gain.exponentialRampToValueAtTime(0.0001, now + (heavy ? 0.2 : 0.11));

    const wet = ctx.createGain();
    wet.gain.value = 0.35;

    sub.connect(subGain);
    subGain.connect(this.masterGain);
    rattle.connect(rf);
    rf.connect(rGain);
    rGain.connect(this.masterGain);
    rGain.connect(wet);
    wet.connect(this.reverbNode);

    sub.start(now);
    sub.stop(now + 0.28);
    rattle.start(now, Math.random());
    rattle.stop(now + 0.22);
  }

  public playPostPing(): void {
    this.haptic([18, 22, 40]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    wet.connect(this.reverbNode);

    // Tubular steel inharmonic partials
    const partials: Array<{ f: number; g: number; dur: number; type: OscillatorType }> = [
      { f: 1480, g: 0.2, dur: 0.62, type: 'sine' },
      { f: 2610, g: 0.12, dur: 0.48, type: 'triangle' },
      { f: 3890, g: 0.065, dur: 0.34, type: 'sine' },
      { f: 5120, g: 0.032, dur: 0.22, type: 'sine' },
    ];

    partials.forEach(({ f, g, dur, type }) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.992, now + dur);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(g, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(wet);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    });
  }

  public playGoalieSave(): void {
    this.haptic(16);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Leather pad thump
    const pad = ctx.createOscillator();
    pad.type = 'sine';
    pad.frequency.setValueAtTime(220, now);
    pad.frequency.exponentialRampToValueAtTime(78, now + 0.1);
    const pGain = ctx.createGain();
    pGain.gain.setValueAtTime(0.18, now);
    pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    // Muffled puff
    const puff = ctx.createBufferSource();
    puff.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.1, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    pad.connect(pGain);
    pGain.connect(this.masterGain);
    puff.connect(lp);
    lp.connect(nGain);
    nGain.connect(this.masterGain);

    pad.start(now);
    pad.stop(now + 0.13);
    puff.start(now, Math.random());
    puff.stop(now + 0.09);
  }

  public playMatchVictory(): void {
    this.haptic([35, 35, 55, 35, 80]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25];
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    wet.connect(this.reverbNode);

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.085;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const over = ctx.createOscillator();
      over.type = 'sawtooth';
      over.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1600;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);

      const overG = ctx.createGain();
      overG.gain.value = 0.25;

      osc.connect(filter);
      over.connect(overG);
      overG.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(wet);

      osc.start(t);
      over.start(t);
      osc.stop(t + 1.0);
      over.stop(t + 1.0);
    });

    // Short celebratory cheer swell
    const cheer = ctx.createBufferSource();
    cheer.buffer = this.noiseBuffer;
    const cf = ctx.createBiquadFilter();
    cf.type = 'bandpass';
    cf.frequency.value = 820;
    cf.Q.value = 0.8;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, now);
    cg.gain.linearRampToValueAtTime(0.07, now + 0.22);
    cg.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    cheer.connect(cf);
    cf.connect(cg);
    cg.connect(this.reverbNode);
    cheer.start(now);
    cheer.stop(now + 1.55);
  }

  public playMatchDefeat(): void {
    this.haptic([28, 45]);
    if (!this.canPlay('matchArena')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const wet = ctx.createGain();
    wet.gain.value = 0.48;
    wet.connect(this.reverbNode);

    // Subtle soft low resolving minor chord
    [220.0, 261.63, 329.63].forEach((freq, idx) => {
      const t = now + idx * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.linearRampToValueAtTime(freq * 0.96, t + 0.85);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.06, t + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(wet);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  // ===== PACKS & CARDS =====

  public playFoilTear(): void {
    this.haptic([12, 14, 18]);
    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = 0.24;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(4200, now + dur * 0.7);
    bp.frequency.exponentialRampToValueAtTime(2200, now + dur);
    bp.Q.value = 2.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.025);
    gain.gain.linearRampToValueAtTime(0.08, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now, Math.random());
    noise.stop(now + dur + 0.02);
  }

  public playFoilTearTick(progress01: number): void {
    const p = clamp(progress01, 0, 1);
    this.haptic(6);
    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const dur = 0.068;

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const center = 1600 + p * 3000;
    bp.frequency.setValueAtTime(center, now);
    bp.frequency.exponentialRampToValueAtTime(center * 1.18, now + dur);
    bp.Q.value = 2.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.07 + p * 0.055, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(bp);
    bp.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now, Math.random() * 1.8);
    noise.stop(now + dur + 0.015);
  }

  public playSuspenseRiser(durationSec = 3.0): () => void {
    const dur = Math.max(0.4, durationSec);
    // Compute accelerating heartbeat offsets spanning [0, dur - 0.08]
    const beatTimes: number[] = [];
    let cursor = 0;
    let gap = Math.max(0.32, Math.min(0.62, dur * 0.21));
    while (cursor < dur - 0.08) {
      beatTimes.push(cursor);
      const progress = cursor / dur;
      gap = Math.max(0.13, gap * (0.82 - progress * 0.06));
      cursor += gap;
    }

    const hapticPattern: number[] = [];
    beatTimes.forEach((t, idx) => {
      const pulseMs = Math.min(72, Math.round(24 + idx * 6));
      hapticPattern.push(pulseMs);
      if (idx < beatTimes.length - 1) {
        const restMs = Math.max(55, Math.round((beatTimes[idx + 1] - t) * 1000) - pulseMs);
        hapticPattern.push(restMs);
      }
    });
    this.haptic(hapticPattern);

    if (!this.canPlay('packsAndCards')) return () => {};
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) {
      return () => {};
    }

    const now = ctx.currentTime;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(1.0, now);

    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    bus.connect(this.masterGain);
    bus.connect(wet);
    wet.connect(this.reverbNode);

    const sources: Array<OscillatorNode | AudioBufferSourceNode> = [];
    const nodes: AudioNode[] = [bus, wet];

    // 1. Rising harmonic tension tone
    const riser = ctx.createOscillator();
    riser.type = 'sawtooth';
    riser.frequency.setValueAtTime(92, now);
    riser.frequency.exponentialRampToValueAtTime(420, now + dur);

    const riser2 = ctx.createOscillator();
    riser2.type = 'triangle';
    riser2.frequency.setValueAtTime(138.6, now);
    riser2.frequency.exponentialRampToValueAtTime(630, now + dur);

    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'lowpass';
    rFilter.frequency.setValueAtTime(240, now);
    rFilter.frequency.exponentialRampToValueAtTime(2800, now + dur);
    rFilter.Q.value = 3.2;

    const rGain = ctx.createGain();
    rGain.gain.setValueAtTime(0.0001, now);
    rGain.gain.linearRampToValueAtTime(0.06, now + dur * 0.45);
    rGain.gain.exponentialRampToValueAtTime(0.16, now + dur * 0.96);
    rGain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.08);

    riser.connect(rFilter);
    riser2.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(bus);
    riser.start(now);
    riser2.start(now);
    riser.stop(now + dur + 0.12);
    riser2.stop(now + dur + 0.12);
    sources.push(riser, riser2);
    nodes.push(rFilter, rGain);

    // 2. Arena crowd/air whoosh swell
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer;
    air.loop = true;
    const aFilter = ctx.createBiquadFilter();
    aFilter.type = 'bandpass';
    aFilter.frequency.setValueAtTime(320, now);
    aFilter.frequency.exponentialRampToValueAtTime(1950, now + dur);
    aFilter.Q.value = 1.1;
    const aGain = ctx.createGain();
    aGain.gain.setValueAtTime(0.0001, now);
    aGain.gain.linearRampToValueAtTime(0.095, now + dur * 0.95);
    aGain.gain.exponentialRampToValueAtTime(0.0001, now + dur + 0.08);

    air.connect(aFilter);
    aFilter.connect(aGain);
    aGain.connect(bus);
    air.start(now, Math.random());
    air.stop(now + dur + 0.12);
    sources.push(air);
    nodes.push(aFilter, aGain);

    // 3. Accelerating sub-bass heartbeat pulses across full duration
    beatTimes.forEach((offset) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const progress = offset / dur;
      osc.frequency.setValueAtTime(92 + progress * 64, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.17);
      const g = ctx.createGain();
      const peak = 0.12 + progress * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.21);
      sources.push(osc);
      nodes.push(g);
    });

    let stopped = false;
    return () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        bus.gain.cancelScheduledValues(t);
        bus.gain.setValueAtTime(Math.max(0.0001, bus.gain.value), t);
        bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      } catch {
        // Ignore teardown errors
      }
      window.setTimeout(() => {
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // Already stopped
          }
        });
        nodes.forEach((n) => {
          try {
            n.disconnect();
          } catch {
            // Already disconnected
          }
        });
      }, 75);
    };
  }

  public playPackExplosion(tier: 'base' | 'gold' | 'elite'): void {
    this.haptic(
      tier === 'elite'
        ? [80, 35, 110, 35, 85]
        : tier === 'gold'
        ? [60, 30, 80]
        : [45, 25]
    );
    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const wet = ctx.createGain();
    wet.gain.value = tier === 'elite' ? 0.62 : 0.45;
    wet.connect(this.reverbNode);

    // Impact sub-boom
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(tier === 'elite' ? 145 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.42);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(tier === 'elite' ? 0.34 : 0.24, now + 0.012);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    sub.connect(sGain);
    sGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.52);

    // Sparkle burst shimmer chord
    const burst = ctx.createBufferSource();
    burst.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'highpass';
    bp.frequency.setValueAtTime(2200, now);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.linearRampToValueAtTime(tier === 'elite' ? 0.16 : 0.1, now + 0.02);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    burst.connect(bp);
    bp.connect(bGain);
    bGain.connect(this.masterGain);
    bGain.connect(wet);
    burst.start(now, Math.random());
    burst.stop(now + 0.46);

    const freqs =
      tier === 'elite'
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : tier === 'gold'
        ? [440, 554.37, 659.25, 880]
        : [392, 493.88, 587.33];

    freqs.forEach((f, idx) => {
      const t = now + idx * 0.035;
      const osc = ctx.createOscillator();
      osc.type = tier === 'elite' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(tier === 'elite' ? 0.095 : 0.07, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      osc.connect(g);
      g.connect(this.masterGain!);
      g.connect(wet);
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  public playCardFlip(): void {
    this.haptic(8);
    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;

    // Tactile cardstock flick
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(950, now);
    bp.frequency.exponentialRampToValueAtTime(2400, now + 0.065);
    bp.Q.value = 1.6;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.075, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(180, now);
    body.frequency.exponentialRampToValueAtTime(420, now + 0.055);
    const bGain = ctx.createGain();
    bGain.gain.setValueAtTime(0.045, now);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    body.connect(bGain);
    bGain.connect(this.masterGain);

    noise.start(now, Math.random() * 0.4);
    noise.stop(now + 0.09);
    body.start(now);
    body.stop(now + 0.075);
  }

  public playCardReveal(rarity: CardRarity): void {
    if (rarity === 'LEGEND') {
      this.haptic([30, 35, 50, 30, 75]);
    } else if (rarity === 'DIAMOND' || rarity === 'RUBY') {
      this.haptic([24, 32, 48]);
    } else {
      this.haptic(18);
    }

    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const wet = ctx.createGain();
    wet.gain.value = rarity === 'LEGEND' ? 0.58 : rarity === 'DIAMOND' || rarity === 'RUBY' ? 0.48 : 0.28;
    wet.connect(this.reverbNode);

    const noteSets: Record<CardRarity, { notes: number[]; type: OscillatorType; dur: number; g: number; step: number }> = {
      BRONZE: { notes: [392.0, 493.88], type: 'sine', dur: 0.28, g: 0.07, step: 0.055 },
      SILVER: { notes: [440.0, 554.37], type: 'triangle', dur: 0.32, g: 0.08, step: 0.055 },
      GOLD: { notes: [440.0, 554.37, 659.25], type: 'triangle', dur: 0.4, g: 0.095, step: 0.06 },
      EMERALD: { notes: [493.88, 622.25, 739.99], type: 'triangle', dur: 0.45, g: 0.1, step: 0.06 },
      RUBY: { notes: [523.25, 659.25, 783.99, 987.77], type: 'triangle', dur: 0.55, g: 0.11, step: 0.065 },
      DIAMOND: { notes: [587.33, 739.99, 880.0, 1174.66], type: 'triangle', dur: 0.65, g: 0.12, step: 0.065 },
      LEGEND: { notes: [523.25, 659.25, 783.99, 1046.5, 1318.51], type: 'sawtooth', dur: 0.9, g: 0.11, step: 0.07 },
    };

    const cfg = noteSets[rarity];
    cfg.notes.forEach((freq, idx) => {
      const t = now + idx * cfg.step;
      const osc = ctx.createOscillator();
      osc.type = cfg.type;
      osc.frequency.setValueAtTime(freq, t);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = rarity === 'LEGEND' ? 2600 : 3800;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(cfg.g, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + cfg.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(wet);
      osc.start(t);
      osc.stop(t + cfg.dur + 0.03);
    });
  }

  public playComboClash(hasBoost: boolean, highSynergy: boolean): void {
    this.haptic(highSynergy ? [25, 25, 50] : hasBoost ? [20, 22] : 14);
    if (!this.canPlay('packsAndCards')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    const wet = ctx.createGain();
    wet.gain.value = 0.42;
    wet.connect(this.reverbNode);

    const surge = ctx.createOscillator();
    surge.type = 'triangle';
    surge.frequency.setValueAtTime(160, now);
    surge.frequency.exponentialRampToValueAtTime(highSynergy ? 640 : 420, now + 0.22);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(hasBoost ? 0.12 : 0.075, now + 0.03);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    surge.connect(sGain);
    sGain.connect(this.masterGain);
    sGain.connect(wet);
    surge.start(now);
    surge.stop(now + 0.38);

    if (hasBoost || highSynergy) {
      const chord = highSynergy ? [523.25, 659.25, 1046.5] : [440, 659.25];
      chord.forEach((freq, i) => {
        const t = now + 0.1 + i * 0.04;
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.085, t + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        osc.connect(g);
        g.connect(this.masterGain!);
        g.connect(wet);
        osc.start(t);
        osc.stop(t + 0.44);
      });
    }
  }

  // ===== SUBTLE UI =====

  public playConfirm(): void {
    this.haptic(10);
    if (!this.canPlay('uiSubtle')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, now);
    osc.frequency.exponentialRampToValueAtTime(880.0, now + 0.08);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playCoinReward(): void {
    this.haptic([14, 24]);
    if (!this.canPlay('uiSubtle')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain || !this.reverbNode) return;

    const now = ctx.currentTime;
    [987.77, 1318.51].forEach((freq, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.07, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      gain.connect(this.reverbNode!);
      osc.start(t);
      osc.stop(t + 0.32);
    });
  }

  public playError(): void {
    this.haptic([28, 25, 28]);
    if (!this.canPlay('uiSubtle')) return;
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    [0, 0.09].forEach((offset, i) => {
      const t = now + offset;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 175 : 142, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.075, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.085);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.095);
    });
  }
}

export const audio = new AudioEngine();

export function useAudioPreferences(): {
  prefs: AudioPreferences;
  activeHornId: string | null;
} {
  const [state, setState] = useState(() => ({
    prefs: audio.getPreferences(),
    activeHornId: audio.getActiveHornId(),
  }));

  useEffect(() => {
    return audio.subscribe(() => {
      setState({
        prefs: audio.getPreferences(),
        activeHornId: audio.getActiveHornId(),
      });
    });
  }, []);

  return state;
}
