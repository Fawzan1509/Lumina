import type {
  AudioEqualizerState,
  AudioProcessingState,
  EngineCapabilities,
  MediaItem,
  PlaybackSnapshot,
  PlaybackStatus,
} from '../types/media';
import {
  clampVolume,
  dbToLinearGain,
  DEFAULT_AUDIO_PROCESSING,
  DEFAULT_EQUALIZER,
  EQUALIZER_BAND_FREQS,
} from '../utils/vlcEffects';
import type { PlaybackEngine, PlaybackListener } from './PlaybackEngine';

interface AudioGraphNodes {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  monoGain: GainNode;
  preamp: GainNode;
  filters: BiquadFilterNode[];
  compressor: DynamicsCompressorNode;
  panner: StereoPannerNode | null;
  masterGain: GainNode;
  analyser: AnalyserNode;
}

function mapMediaErrorToMessage(error: MediaError | null, item: MediaItem | null): string {
  const title = item ? `"${item.title}"` : 'this media file';
  if (!error) {
    return `Unable to open ${title}. The local file may have been moved or is unavailable.`;
  }
  switch (error.code) {
    case MediaError.MEDIA_ERR_ABORTED:
      return `Playback of ${title} was interrupted before loading completed.`;
    case MediaError.MEDIA_ERR_NETWORK:
      return `A local read error occurred while accessing ${title}.`;
    case MediaError.MEDIA_ERR_DECODE:
      return `${title} could not be decoded by the limited Embedded Browser Fallback. Use Embedded Native libVLC (with the bundled or installed VLC runtime) for MKV, AVI, MOV, or broader codecs.`;
    case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
      return `The Embedded Browser Fallback (Limited Formats) cannot natively decode "${item?.fileName ?? 'this format'}". Enable Embedded Native libVLC in Settings → VLC Runtime to play formats supported by VLC inside Lumina.`;
    default:
      return `Could not play ${title}. Please verify the file is accessible and intact.`;
  }
}

export class Html5PlaybackEngine implements PlaybackEngine {
  readonly id = 'html5' as const;
  readonly label = 'Embedded Browser Fallback (Limited Formats)';

  private element: HTMLMediaElement | null = null;
  private listeners = new Set<PlaybackListener>();
  private currentItem: MediaItem | null = null;
  private pendingStartSec = 0;
  private pendingAutoplay = false;
  private boundCleanup: (() => void) | null = null;
  private batterySavingActive = false;

  private equalizer: AudioEqualizerState = DEFAULT_EQUALIZER;
  private audioProcessing: AudioProcessingState = DEFAULT_AUDIO_PROCESSING;
  private preservesPitch = true;
  private audioCtx: AudioContext | null = null;
  private elementGraphs = new WeakMap<HTMLMediaElement, AudioGraphNodes>();

  private snapshot: PlaybackSnapshot = {
    status: 'idle',
    currentTimeSec: 0,
    durationSec: 0,
    volume: 1.0,
    muted: false,
    playbackRate: 1,
    bufferedFraction: 0,
    errorMessage: null,
    engineLabel: 'Embedded Browser Fallback (Limited Formats)',
  };

  setPowerProfile(profile: { batterySaving: boolean }): void {
    this.batterySavingActive = profile.batterySaving;
    if (
      this.batterySavingActive &&
      this.audioCtx &&
      this.snapshot.status !== 'playing' &&
      this.audioCtx.state === 'running'
    ) {
      void this.audioCtx.suspend().catch(() => {});
    }
  }

  private shouldUseWebAudio(): boolean {
    const wantVisualizer =
      this.audioProcessing.visualizerEnabled && !this.batterySavingActive;
    return (
      this.snapshot.volume > 1.005 ||
      this.equalizer.enabled ||
      Math.abs(this.audioProcessing.balance) > 0.01 ||
      this.audioProcessing.mono ||
      this.audioProcessing.normalization ||
      wantVisualizer
    );
  }

  private ensureAudioGraph(el: HTMLMediaElement): AudioGraphNodes | null {
    const existing = this.elementGraphs.get(el);
    if (existing) return existing;

    if (typeof window === 'undefined') return null;
    const AudioCtxCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtxCtor) return null;

    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtxCtor();
      }
      const ctx = this.audioCtx;
      const source = ctx.createMediaElementSource(el);
      const monoGain = ctx.createGain();
      const preamp = ctx.createGain();

      const filters: BiquadFilterNode[] = EQUALIZER_BAND_FREQS.map((freq, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.frequency.value = freq;
        filter.Q.value = 1.0;
        if (idx === 0) {
          filter.type = 'lowshelf';
        } else if (idx === EQUALIZER_BAND_FREQS.length - 1) {
          filter.type = 'highshelf';
        } else {
          filter.type = 'peaking';
        }
        filter.gain.value = 0;
        return filter;
      });

      const compressor = ctx.createDynamicsCompressor();
      const panner =
        typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
      const masterGain = ctx.createGain();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;

      // Wire chain: source -> monoGain -> preamp -> eq[0..4] -> compressor -> (panner) -> masterGain -> analyser -> destination
      source.connect(monoGain);
      monoGain.connect(preamp);
      let prev: AudioNode = preamp;
      for (const f of filters) {
        prev.connect(f);
        prev = f;
      }
      prev.connect(compressor);
      if (panner) {
        compressor.connect(panner);
        panner.connect(masterGain);
      } else {
        compressor.connect(masterGain);
      }
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      const graph: AudioGraphNodes = {
        ctx,
        source,
        monoGain,
        preamp,
        filters,
        compressor,
        panner,
        masterGain,
        analyser,
      };
      this.elementGraphs.set(el, graph);
      return graph;
    } catch {
      return null;
    }
  }

  private syncAudioNodes(): void {
    const el = this.element;
    if (!el) return;

    const existingGraph = this.elementGraphs.get(el);
    const graph =
      existingGraph || (this.shouldUseWebAudio() ? this.ensureAudioGraph(el) : null);

    if (!graph) {
      el.volume = Math.min(1, this.snapshot.volume);
      el.muted = this.snapshot.muted;
      return;
    }

    // Keep native element volume at 1.0 and let Web Audio masterGain handle 0%–200% boost cleanly
    el.volume = 1;
    el.muted = this.snapshot.muted;

    // Mono downmix
    if (this.audioProcessing.mono) {
      graph.monoGain.channelCount = 1;
      graph.monoGain.channelCountMode = 'explicit';
    } else {
      graph.monoGain.channelCount = 2;
      graph.monoGain.channelCountMode = 'max';
    }

    // Equalizer preamp & 5 bands
    graph.preamp.gain.value = this.equalizer.enabled
      ? dbToLinearGain(this.equalizer.preampDb)
      : 1;
    graph.filters.forEach((filter, idx) => {
      filter.gain.value = this.equalizer.enabled ? this.equalizer.bands[idx] ?? 0 : 0;
    });

    // Audio Normalization (DynamicsCompressor)
    if (this.audioProcessing.normalization) {
      graph.compressor.threshold.value = -24;
      graph.compressor.knee.value = 18;
      graph.compressor.ratio.value = 6;
      graph.compressor.attack.value = 0.005;
      graph.compressor.release.value = 0.2;
    } else {
      graph.compressor.threshold.value = 0;
      graph.compressor.knee.value = 0;
      graph.compressor.ratio.value = 1;
    }

    // Stereo balance
    if (graph.panner) {
      graph.panner.pan.value = Math.max(-1, Math.min(1, this.audioProcessing.balance));
    }

    // Master Volume (0.0 to 2.0 -> 0% to 200% boost!)
    graph.masterGain.gain.value = this.snapshot.muted ? 0 : this.snapshot.volume;
  }

  private async applyOutputDevice(el: HTMLMediaElement, deviceId: string): Promise<void> {
    const sinkEl = el as HTMLMediaElement & {
      setSinkId?: (id: string) => Promise<void>;
    };
    if (typeof sinkEl.setSinkId !== 'function') return;
    try {
      await sinkEl.setSinkId(deviceId === 'default' ? '' : deviceId);
    } catch {
      // Ignore device permission / unavailable sink errors gracefully
    }
  }

  setEqualizer(eq: AudioEqualizerState): void {
    this.equalizer = {
      ...eq,
      bands: [...eq.bands] as [number, number, number, number, number],
    };
    this.syncAudioNodes();
  }

  setAudioProcessing(proc: AudioProcessingState): void {
    const deviceChanged = proc.outputDeviceId !== this.audioProcessing.outputDeviceId;
    this.audioProcessing = { ...proc };
    this.syncAudioNodes();
    if (deviceChanged && this.element) {
      void this.applyOutputDevice(this.element, proc.outputDeviceId);
    }
  }

  getVisualizerLevels(barCount = 5): number[] {
    const el = this.element;
    if (!el || this.snapshot.status !== 'playing') {
      return new Array<number>(barCount).fill(0.15);
    }
    const graph = this.elementGraphs.get(el);
    if (!graph) {
      return new Array<number>(barCount).fill(0.25);
    }
    const bins = new Uint8Array(graph.analyser.frequencyBinCount);
    graph.analyser.getByteFrequencyData(bins);
    const step = Math.max(1, Math.floor(bins.length / barCount));
    const levels: number[] = [];
    for (let i = 0; i < barCount; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += bins[i * step + j] ?? 0;
      }
      const normalized = sum / (step * 255);
      levels.push(Math.max(0.16, Math.min(1, normalized)));
    }
    return levels;
  }

  attachMediaElement(element: HTMLMediaElement | null): void {
    if (this.element === element) return;
    if (this.boundCleanup) {
      this.boundCleanup();
      this.boundCleanup = null;
    }

    // Pause previously attached element cleanly so audio never bleeds across switches
    if (this.element && element !== this.element) {
      try {
        this.element.pause();
      } catch {
        // Ignore
      }
    }

    this.element = element;
    if (!element) return;

    element.playbackRate = this.snapshot.playbackRate;
    this.syncAudioNodes();
    if (this.audioProcessing.outputDeviceId && this.audioProcessing.outputDeviceId !== 'default') {
      void this.applyOutputDevice(element, this.audioProcessing.outputDeviceId);
    }

    const onLoadStart = () => {
      if (this.currentItem) {
        this.update({ status: 'loading', errorMessage: null });
      }
    };

    const onLoadedMetadata = () => {
      const duration = Number.isFinite(element.duration)
        ? element.duration
        : this.currentItem?.durationSec ?? 0;

      if (this.pendingStartSec > 0 && duration > 0) {
        const clamped = Math.min(this.pendingStartSec, Math.max(0, duration - 1));
        try {
          element.currentTime = clamped;
        } catch {
          // Ignore seek errors before full buffer
        }
        this.pendingStartSec = 0;
      }

      this.update({
        durationSec: duration,
        currentTimeSec: element.currentTime || 0,
      });

      if (this.pendingAutoplay) {
        this.pendingAutoplay = false;
        void this.play();
      }
    };

    const onCanPlay = () => {
      if (this.snapshot.status === 'loading') {
        this.update({
          status: element.paused ? 'paused' : 'playing',
          errorMessage: null,
        });
      }
    };

    const onPlaying = () => {
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      this.update({ status: 'playing', errorMessage: null });
    };

    const onPause = () => {
      if (this.snapshot.status !== 'ended' && this.snapshot.status !== 'error') {
        this.update({ status: 'paused' });
      }
    };

    const onTimeUpdate = () => {
      const duration = Number.isFinite(element.duration)
        ? element.duration
        : this.snapshot.durationSec;
      let bufferedFraction = 0;
      if (duration > 0 && element.buffered.length > 0) {
        bufferedFraction = Math.min(
          1,
          element.buffered.end(element.buffered.length - 1) / duration
        );
      }
      this.update({
        currentTimeSec: element.currentTime || 0,
        durationSec: duration,
        bufferedFraction,
      });
    };

    const onEnded = () => {
      this.update({
        status: 'ended',
        currentTimeSec: this.snapshot.durationSec,
      });
    };

    const onWaiting = () => {
      if (this.currentItem && !element.paused) {
        this.update({ status: 'loading' });
      }
    };

    const onError = () => {
      const msg = mapMediaErrorToMessage(element.error, this.currentItem);
      this.update({
        status: 'error',
        errorMessage: msg,
      });
    };

    element.addEventListener('loadstart', onLoadStart);
    element.addEventListener('loadedmetadata', onLoadedMetadata);
    element.addEventListener('canplay', onCanPlay);
    element.addEventListener('playing', onPlaying);
    element.addEventListener('pause', onPause);
    element.addEventListener('timeupdate', onTimeUpdate);
    element.addEventListener('ended', onEnded);
    element.addEventListener('waiting', onWaiting);
    element.addEventListener('error', onError);

    this.boundCleanup = () => {
      element.removeEventListener('loadstart', onLoadStart);
      element.removeEventListener('loadedmetadata', onLoadedMetadata);
      element.removeEventListener('canplay', onCanPlay);
      element.removeEventListener('playing', onPlaying);
      element.removeEventListener('pause', onPause);
      element.removeEventListener('timeupdate', onTimeUpdate);
      element.removeEventListener('ended', onEnded);
      element.removeEventListener('waiting', onWaiting);
      element.removeEventListener('error', onError);
    };

    // If an item was already queued for load before element mounted, bind it now
    if (this.currentItem?.sourceUrl) {
      this.applySource(this.currentItem, this.pendingStartSec, this.pendingAutoplay);
    }
  }

  getMediaElement(): HTMLMediaElement | null {
    return this.element;
  }

  private applySource(item: MediaItem, startPositionSec: number, autoplay: boolean): void {
    const el = this.element;
    if (!el) return;

    this.pendingStartSec = startPositionSec;
    this.pendingAutoplay = autoplay;

    if (!item.sourceUrl) {
      this.update({
        status: 'error',
        errorMessage: `Local access to "${item.fileName}" expired between browser sessions. Click Relocate File to re-open it locally without moving the original file.`,
      });
      return;
    }

    this.update({
      status: 'loading',
      currentTimeSec: startPositionSec,
      durationSec: item.durationSec || 0,
      bufferedFraction: 0,
      errorMessage: null,
    });

    el.src = item.sourceUrl;
    el.playbackRate = this.snapshot.playbackRate;
    if ('preservesPitch' in el) el.preservesPitch = this.preservesPitch;
    this.syncAudioNodes();
    el.load();
  }

  async load(item: MediaItem, startPositionSec = 0, autoplay = true): Promise<void> {
    this.currentItem = item;
    this.pendingStartSec = startPositionSec;
    this.pendingAutoplay = autoplay;

    if (!item.sourceUrl) {
      this.update({
        status: 'error',
        currentTimeSec: 0,
        durationSec: item.durationSec || 0,
        errorMessage: `Local file access for "${item.fileName}" needs to be re-authorized. Choose Relocate File to play it directly from disk.`,
      });
      return;
    }

    if (this.element) {
      this.applySource(item, startPositionSec, autoplay);
    } else {
      this.update({
        status: 'loading',
        currentTimeSec: startPositionSec,
        durationSec: item.durationSec || 0,
        errorMessage: null,
      });
    }
  }

  async play(): Promise<void> {
    const el = this.element;
    if (!el) return;

    if (this.snapshot.status === 'ended') {
      el.currentTime = 0;
    }

    this.syncAudioNodes();
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      try {
        await this.audioCtx.resume();
      } catch {
        // Ignore resume failure before gesture
      }
    }

    try {
      await el.play();
      this.update({ status: 'playing', errorMessage: null });
    } catch (err: unknown) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError') {
        this.update({
          status: 'paused',
          errorMessage: null,
        });
      } else if (name !== 'AbortError') {
        this.update({
          status: 'error',
          errorMessage: `Playback could not start for "${this.currentItem?.title ?? 'media'}".`,
        });
      }
    }
  }

  pause(): void {
    if (!this.element) return;
    this.element.pause();
    if (this.audioCtx && this.audioCtx.state === 'running') {
      void this.audioCtx.suspend().catch(() => {});
    }
    if (this.snapshot.status === 'playing' || this.snapshot.status === 'loading') {
      this.update({ status: 'paused' });
    }
  }

  stop(): void {
    this.currentItem = null;
    if (this.element) {
      this.element.pause();
      this.element.removeAttribute('src');
      this.element.load();
    }
    if (this.audioCtx && this.audioCtx.state === 'running') {
      void this.audioCtx.suspend().catch(() => {});
    }
    this.update({
      status: 'idle',
      currentTimeSec: 0,
      durationSec: 0,
      bufferedFraction: 0,
      errorMessage: null,
    });
  }

  seek(positionSec: number): void {
    const duration = this.snapshot.durationSec;
    const clamped = Math.max(0, duration > 0 ? Math.min(duration, positionSec) : positionSec);
    if (this.element && Number.isFinite(clamped)) {
      try {
        this.element.currentTime = clamped;
      } catch {
        // Ignore seek while unbuffered
      }
    }
    const nextStatus: PlaybackStatus =
      this.snapshot.status === 'ended' && clamped < duration - 0.5
        ? 'paused'
        : this.snapshot.status;
    this.update({ currentTimeSec: clamped, status: nextStatus });
  }

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    this.snapshot = {
      ...this.snapshot,
      volume: clamped,
      muted: clamped === 0,
    };
    this.syncAudioNodes();
    this.update({
      volume: clamped,
      muted: clamped === 0,
    });
  }

  setMuted(muted: boolean): void {
    this.snapshot = {
      ...this.snapshot,
      muted,
    };
    this.syncAudioNodes();
    this.update({ muted });
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.25, Math.min(3, rate));
    if (this.element) {
      this.element.playbackRate = clamped;
      if ('preservesPitch' in this.element) {
        this.element.preservesPitch = this.preservesPitch;
      }
    }
    this.update({ playbackRate: clamped });
  }

  setPitchPreservation(enabled: boolean): void {
    this.preservesPitch = Boolean(enabled);
    if (this.element && 'preservesPitch' in this.element) {
      this.element.preservesPitch = this.preservesPitch;
    }
  }

  getSnapshot(): PlaybackSnapshot {
    return { ...this.snapshot };
  }

  getCapabilities(): EngineCapabilities {
    const isElectron = typeof window !== 'undefined' && Boolean(window.luminaDesktop);
    return {
      engineId: 'html5',
      engineLabel: this.label,
      supportsVideoOpacity: true,
      videoOpacityNote:
        'Composited video layer opacity is active. Controls, subtitles, and app chrome stay 100% opaque.',
      supportsAmbientSampling: true,
      supportsExternalSubtitles: true,
      supportsFullscreen: true,
      supportsWindowFullscreen: isElectron,
      isExternalVlc: false,
      vlcRuntimeAvailable: false,
      vlcRuntimeVersion: null,
    };
  }

  subscribe(listener: PlaybackListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  destroy(): void {
    if (this.boundCleanup) {
      this.boundCleanup();
      this.boundCleanup = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.listeners.clear();
  }

  private update(patch: Partial<PlaybackSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
