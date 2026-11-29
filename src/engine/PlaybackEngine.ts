import type {
  EngineCapabilities,
  MediaItem,
  PlaybackSnapshot,
} from '../types/media';

export type PlaybackListener = (snapshot: PlaybackSnapshot) => void;

export interface EnginePowerProfile {
  batterySaving: boolean;
  hardwareAcceleration: boolean;
  statusIntervalMs: number;
  maxCanvasFps: number;
}

/**
 * Engine-agnostic playback interface separating UI and library state
 * from native libVLC or embedded browser fallback implementations.
 */
export interface PlaybackEngine {
  readonly id: 'native-libvlc' | 'html5';
  readonly label: string;

  attachMediaElement(element: HTMLMediaElement | null): void;
  getMediaElement(): HTMLMediaElement | null;

  load(item: MediaItem, startPositionSec?: number, autoplay?: boolean): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(positionSec: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setPlaybackRate(rate: number): void;
  setPitchPreservation?(enabled: boolean): void;
  setPowerProfile?(profile: EnginePowerProfile): void;

  getSnapshot(): PlaybackSnapshot;
  getCapabilities(): EngineCapabilities;
  subscribe(listener: PlaybackListener): () => void;
  destroy(): void;
}
