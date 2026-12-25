import { Division } from '../types/game';

export type AudioCategory = 'goalHorns' | 'matchArena' | 'packsAndCards' | 'uiSubtle';

export interface AudioPreferences {
  masterEnabled: boolean;
  masterVolume: number; // 0..1
  categories: Record<AudioCategory, boolean>;
  haptics: boolean;
}

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = {
  masterEnabled: true,
  masterVolume: 0.85,
  categories: {
    goalHorns: true,
    matchArena: true,
    packsAndCards: true,
    uiSubtle: true,
  },
  haptics: true,
};

export type GoalHornTimbre =
  | 'FOGHORN'
  | 'TRAIN_CHIME'
  | 'KAHLENBERG_BRASS'
  | 'AIR_SIREN'
  | 'STADIUM_HORN'
  | 'SUB_BLAST'
  | 'DIESEL_HORN'
  | 'WAR_HORN';

export interface GoalHornBlast {
  startSec: number;
  durationSec: number;
  pitchBend?: number;
  gainScale?: number;
}

export interface GoalHornDefinition {
  id: string;
  clubId: string;
  clubCode: string;
  clubName: string;
  division: Division;
  accent: string;
  hornName: string;
  character: string;
  timbre: GoalHornTimbre;
  frequencies: number[];
  detuneCents: number[];
  waveforms: OscillatorType[];
  subOctaveGain: number;
  drive: number;
  cutoffHz: number;
  resonanceQ: number;
  airNoiseGain: number;
  vibratoRateHz: number;
  vibratoDepthCents: number;
  reverbWet: number;
  blasts: GoalHornBlast[];
}
