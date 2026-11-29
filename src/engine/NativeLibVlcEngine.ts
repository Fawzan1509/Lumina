import type {
  EngineCapabilities,
  MediaItem,
  NativeVlcRuntimeInfo,
  PlaybackSnapshot,
} from '../types/media';
import {
  getPlaybackRouteLabel,
  hasBrowserCodecSupportForDirectVideo,
  shouldPreferDirectGpuFastPath,
} from '../utils/playbackRouting';
import { clampVolume } from '../utils/vlcEffects';
import type { Html5PlaybackEngine } from './Html5PlaybackEngine';
import type {
  EnginePowerProfile,
  PlaybackEngine,
  PlaybackListener,
} from './PlaybackEngine';

/**
 * Primary hybrid native desktop playback engine.
 *
 * 1. GPU Direct Fast-Path (Electron desktop):
 *    For Chromium-native hardware-decodable formats (MP4, M4V, WebM, MP3, FLAC,
 *    WAV, OGG, Opus, M4A, AAC), streams directly from a secure loopback Range
 *    server into Chromium's GPU hardware decoder (D3D11VA on Windows) at full
 *    60fps with ~2% CPU, instant byte-range seeking, full Web Audio EQ, video
 *    transparency, and ambient light.
 * 2. Automatic Seamless Fallback to In-Process Native libVLC:
 *    - Immediately used for VLC-only containers (MKV, AVI, MOV, WMV, FLV, TS,
 *      M2TS, WMA, AIFF, ALAC, etc.).
 *    - Automatically takes over if a direct-GPU file hits an unsupported inner
 *      codec (e.g. AC-3 / DTS / HEVC inside MP4), without requiring user action.
 *    - Plays 100% inside Lumina's viewport without ever opening a separate VLC window.
 */
export class NativeLibVlcEngine implements PlaybackEngine {
  readonly id = 'native-libvlc' as const;
  readonly label = 'Embedded Native libVLC';

  private fallbackEngine: Html5PlaybackEngine;
  private listeners = new Set<PlaybackListener>();
  private runtimeInfo: NativeVlcRuntimeInfo = {
    available: false,
    source: 'none',
    runtimeDir: null,
    libvlcPath: null,
    pluginsDir: null,
    version: null,
    hwAccelActiveLabel: 'VLC runtime not detected',
  };
  private powerProfile: EnginePowerProfile = {
    batterySaving: false,
    hardwareAcceleration: true,
    statusIntervalMs: 250,
    maxCanvasFps: 60,
  };
  private usingNativeSession = false;
  private usingDirectGpuSession = false;
  private directGpuMediaDetails: PlaybackSnapshot['mediaDetails'] | undefined;
  private forceLibVlcIds = new Set<string>();
  private blackVideoWatchdog: number | null = null;
  private lastLoadOptions: { startPositionSec: number; autoplay: boolean } = {
    startPositionSec: 0,
    autoplay: true,
  };
  private videoElement: HTMLMediaElement | null = null;
  private currentItem: MediaItem | null = null;
  private unsubFallback: (() => void) | null = null;
  private unsubNativeStatus: (() => void) | null = null;

  private snapshot: PlaybackSnapshot = {
    status: 'idle',
    currentTimeSec: 0,
    durationSec: 0,
    volume: 1.0,
    muted: false,
    playbackRate: 1,
    bufferedFraction: 0,
    errorMessage: null,
    engineLabel: 'Embedded Native libVLC',
  };

  private clearBlackVideoWatchdog(): void {
    if (this.blackVideoWatchdog !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.blackVideoWatchdog);
      this.blackVideoWatchdog = null;
    }
  }

  private triggerDirectGpuFailover(resumePos: number): void {
    if (!this.currentItem || !this.runtimeInfo.available) return;
    if (this.forceLibVlcIds.has(this.currentItem.id)) return;
    const failedItem = this.currentItem;
    this.clearBlackVideoWatchdog();
    this.forceLibVlcIds.add(failedItem.id);
    this.usingDirectGpuSession = false;
    void this.loadViaLibVlc(failedItem, resumePos, this.lastLoadOptions.autoplay);
  }

  private checkDirectGpuVideoTrack(fbSnap: PlaybackSnapshot): void {
    if (
      !this.usingDirectGpuSession ||
      !this.currentItem ||
      this.currentItem.kind !== 'video' ||
      !this.runtimeInfo.available ||
      this.forceLibVlcIds.has(this.currentItem.id)
    ) {
      return;
    }

    const el = this.getMediaElement();
    if (!(el instanceof HTMLVideoElement)) return;

    if (el.videoWidth > 0 && el.videoHeight > 0) {
      this.clearBlackVideoWatchdog();
      return;
    }

    // Chromium can decode audio-only for HEVC/H.265/MPEG-4/unsupported H.264 MP4s
    // without firing a MediaError (leaving videoWidth=0 and a pitch-black screen).
    if (
      (fbSnap.status === 'playing' || fbSnap.status === 'paused') &&
      el.readyState >= 1 &&
      this.blackVideoWatchdog === null &&
      typeof window !== 'undefined'
    ) {
      const watchItemId = this.currentItem.id;
      this.blackVideoWatchdog = window.setTimeout(() => {
        this.blackVideoWatchdog = null;
        if (!this.usingDirectGpuSession || this.currentItem?.id !== watchItemId) return;
        const currentEl = this.getMediaElement();
        if (
          currentEl instanceof HTMLVideoElement &&
          (currentEl.videoWidth === 0 || currentEl.videoHeight === 0)
        ) {
          const resumePos = Math.max(currentEl.currentTime || 0, this.lastLoadOptions.startPositionSec);
          this.triggerDirectGpuFailover(resumePos);
        }
      }, 450);
    }
  }

  constructor(fallbackEngine: Html5PlaybackEngine) {
    this.fallbackEngine = fallbackEngine;

    this.unsubFallback = this.fallbackEngine.subscribe((fbSnap) => {
      if (this.usingNativeSession) return;

      // Seamless automatic failover: if a direct-GPU MP4/WebM fails to decode
      // (e.g. AC-3/DTS/HEVC inner codec), transparently hand off to native libVLC!
      if (
        this.usingDirectGpuSession &&
        fbSnap.status === 'error' &&
        this.currentItem &&
        this.runtimeInfo.available &&
        !this.forceLibVlcIds.has(this.currentItem.id)
      ) {
        const resumePos = Math.max(fbSnap.currentTimeSec || 0, this.lastLoadOptions.startPositionSec);
        this.triggerDirectGpuFailover(resumePos);
        return;
      }

      // Also detect silent audio-only decode (videoWidth=0) and fail over to native libVLC
      this.checkDirectGpuVideoTrack(fbSnap);

      const routeLabel = this.usingDirectGpuSession
        ? getPlaybackRouteLabel('direct-gpu')
        : this.runtimeInfo.available
        ? getPlaybackRouteLabel('native-libvlc')
        : getPlaybackRouteLabel('browser-fallback');

      this.update({
        ...fbSnap,
        engineLabel: routeLabel,
        mediaDetails: this.usingDirectGpuSession
          ? this.directGpuMediaDetails ?? fbSnap.mediaDetails
          : fbSnap.mediaDetails,
      });
    });

    if (typeof window !== 'undefined' && window.luminaDesktop?.onLibvlcStatus) {
      this.unsubNativeStatus = window.luminaDesktop.onLibvlcStatus((ev) => {
        if (!this.usingNativeSession) return;
        this.update({
          status: ev.status,
          currentTimeSec: ev.currentTimeSec,
          durationSec: ev.durationSec || this.currentItem?.durationSec || 0,
          volume: ev.volume,
          muted: ev.muted,
          playbackRate: ev.playbackRate,
          errorMessage: ev.errorMessage,
          mediaDetails: ev.mediaDetails,
          engineLabel: getPlaybackRouteLabel('native-libvlc'),
        });
      });
    }
  }

  updateRuntimeInfo(info: NativeVlcRuntimeInfo): void {
    this.runtimeInfo = info;
  }

  setPowerProfile(profile: EnginePowerProfile): void {
    this.powerProfile = profile;
    this.fallbackEngine.setPowerProfile?.(profile);
    if (typeof window !== 'undefined' && window.luminaDesktop?.libvlcSetPowerProfile) {
      void window.luminaDesktop
        .libvlcSetPowerProfile({
          batterySaving: profile.batterySaving,
          hardwareAcceleration: profile.hardwareAcceleration,
          statusIntervalMs: profile.statusIntervalMs,
          maxFps: profile.maxCanvasFps,
        })
        .catch(() => {});
    }
  }

  attachMediaElement(element: HTMLMediaElement | null): void {
    this.videoElement = element;
    this.fallbackEngine.attachMediaElement(element);
  }

  getMediaElement(): HTMLMediaElement | null {
    return this.videoElement ?? this.fallbackEngine.getMediaElement();
  }

  private resolveLocalPathForNative(item: MediaItem): string | null {
    if (item.localFilePath) return item.localFilePath;
    if (
      item.sourceUrl &&
      (item.sourceUrl.startsWith('./samples/') || item.sourceUrl.startsWith('/samples/'))
    ) {
      return item.sourceUrl;
    }
    return null;
  }

  private async loadViaLibVlc(
    item: MediaItem,
    startPositionSec: number,
    autoplay: boolean
  ): Promise<boolean> {
    const bridge = typeof window !== 'undefined' ? window.luminaDesktop : undefined;
    const nativePath = this.resolveLocalPathForNative(item);
    if (!bridge?.libvlcLoad || !this.runtimeInfo.available || !nativePath) {
      return false;
    }

    // Pause fallback element cleanly so there is never duplicate playback
    this.fallbackEngine.pause();
    this.usingDirectGpuSession = false;
    this.usingNativeSession = true;
    this.update({
      status: 'loading',
      currentTimeSec: startPositionSec,
      durationSec: item.durationSec || 0,
      errorMessage: null,
      engineLabel: getPlaybackRouteLabel('native-libvlc'),
    });

    try {
      const res = (await bridge.libvlcLoad({
        filePath: nativePath,
        startPositionSec,
        autoplay,
        hardwareAcceleration: this.powerProfile.hardwareAcceleration,
        batterySaving: this.powerProfile.batterySaving,
        maxFps: this.powerProfile.maxCanvasFps,
      })) as {
        ok: boolean;
        error?: string;
        mediaDetails?: PlaybackSnapshot['mediaDetails'];
        streamUrl?: string | null;
        renderMode?: 'cpp-webgl-i420' | 'mjpeg-stream' | 'audio-only';
      };

      if (!res.ok) {
        this.usingNativeSession = false;
        this.update({
          status: 'error',
          nativeVideoStreamUrl: null,
          nativeVideoRenderMode: null,
          errorMessage:
            res.error ||
            `libVLC could not play "${item.fileName}". Check Media Compatibility for codec details.`,
        });
        return true;
      }

      // Clear any leftover <video> source so fallback HTML5 element never double-plays
      if (this.videoElement) {
        this.videoElement.pause();
        this.videoElement.removeAttribute('src');
        this.videoElement.load();
      }

      const renderMode =
        item.kind === 'video' ? res.renderMode ?? (res.streamUrl ? 'mjpeg-stream' : null) : 'audio-only';
      this.update({
        status: autoplay ? 'playing' : 'paused',
        mediaDetails: res.mediaDetails,
        nativeVideoStreamUrl: item.kind === 'video' ? res.streamUrl ?? null : null,
        nativeVideoRenderMode: renderMode,
        engineLabel:
          renderMode === 'cpp-webgl-i420'
            ? 'Embedded Native libVLC (C++17 + WebGL2 GPU)'
            : getPlaybackRouteLabel('native-libvlc'),
        errorMessage: null,
      });
      return true;
    } catch {
      this.usingNativeSession = false;
      return false;
    }
  }

  async load(item: MediaItem, startPositionSec = 0, autoplay = true): Promise<void> {
    this.clearBlackVideoWatchdog();
    this.currentItem = item;
    this.lastLoadOptions = { startPositionSec, autoplay };
    const bridge = typeof window !== 'undefined' ? window.luminaDesktop : undefined;
    const nativePath = this.resolveLocalPathForNative(item);

    const canPlayProbe =
      typeof document !== 'undefined'
        ? (mime: string) => {
            const probeEl =
              this.videoElement instanceof HTMLVideoElement
                ? this.videoElement
                : document.createElement('video');
            return typeof probeEl.canPlayType === 'function' ? probeEl.canPlayType(mime) : '';
          }
        : undefined;

    const browserDecodesDirectVideo =
      item.kind !== 'video' ||
      !this.runtimeInfo.available ||
      hasBrowserCodecSupportForDirectVideo(nativePath || item.fileName, item.kind, canPlayProbe);

    // Tier 1: Direct GPU Hardware Fast-Path in Electron when Chromium supports the container's codecs
    if (
      bridge?.getDirectMediaUrl &&
      nativePath &&
      browserDecodesDirectVideo &&
      shouldPreferDirectGpuFastPath(
        nativePath || item.fileName,
        item.kind,
        this.forceLibVlcIds.has(item.id)
      )
    ) {
      if (this.usingNativeSession) {
        void bridge.libvlcStop?.().catch(() => {});
        this.usingNativeSession = false;
      }

      try {
        const directRes = await bridge.getDirectMediaUrl(nativePath);
        if (directRes.ok && directRes.url) {
          this.usingDirectGpuSession = true;
          this.directGpuMediaDetails = {
            container: directRes.container || item.codecLabel || 'Native Media',
            videoCodec: item.kind === 'video' ? 'GPU Hardware Decoded' : undefined,
            audioCodec: item.kind === 'audio' ? directRes.container || 'Native Audio' : 'Direct Audio',
            hwAccelLabel: 'Active (Chromium GPU Hardware Direct)',
          };
          this.update({
            nativeVideoStreamUrl: null,
            nativeVideoRenderMode: null,
            engineLabel: getPlaybackRouteLabel('direct-gpu'),
            mediaDetails: this.directGpuMediaDetails,
          });
          await this.fallbackEngine.load(
            { ...item, sourceUrl: directRes.url },
            startPositionSec,
            autoplay
          );
          return;
        }
      } catch {
        this.usingDirectGpuSession = false;
      }
    }

    // Tier 2: In-process Native libVLC (MKV, AVI, MOV, WMV, FLV, TS, WMA, AIFF, or MP4 fallback)
    if (await this.loadViaLibVlc(item, startPositionSec, autoplay)) {
      return;
    }

    // Tier 3: Browser preview / fallback
    this.usingNativeSession = false;
    this.usingDirectGpuSession = false;
    this.directGpuMediaDetails = undefined;
    this.update({ nativeVideoStreamUrl: null });
    await this.fallbackEngine.load(item, startPositionSec, autoplay);
  }

  async play(): Promise<void> {
    if (this.usingNativeSession && window.luminaDesktop?.libvlcPlay) {
      await window.luminaDesktop.libvlcPlay();
      if (this.currentItem?.kind === 'video' && this.videoElement?.src) {
        void this.videoElement.play().catch(() => {});
      }
      this.update({ status: 'playing', errorMessage: null });
      return;
    }
    await this.fallbackEngine.play();
  }

  pause(): void {
    if (this.usingNativeSession && window.luminaDesktop?.libvlcPause) {
      void window.luminaDesktop.libvlcPause();
      if (this.videoElement && !this.videoElement.paused) {
        this.videoElement.pause();
      }
      this.update({ status: 'paused' });
      return;
    }
    this.fallbackEngine.pause();
  }

  stop(): void {
    this.clearBlackVideoWatchdog();
    if (this.usingNativeSession && window.luminaDesktop?.libvlcStop) {
      void window.luminaDesktop.libvlcStop();
      this.usingNativeSession = false;
      if (this.videoElement) {
        this.videoElement.pause();
        this.videoElement.removeAttribute('src');
        this.videoElement.load();
      }
      this.update({
        status: 'idle',
        currentTimeSec: 0,
        durationSec: 0,
        bufferedFraction: 0,
        nativeVideoStreamUrl: null,
        nativeVideoRenderMode: null,
        errorMessage: null,
      });
      return;
    }
    this.usingDirectGpuSession = false;
    this.fallbackEngine.stop();
  }

  seek(positionSec: number): void {
    if (this.usingNativeSession && window.luminaDesktop?.libvlcSeek) {
      void window.luminaDesktop.libvlcSeek(positionSec);
      this.update({ currentTimeSec: Math.max(0, positionSec) });
      return;
    }
    this.fallbackEngine.seek(positionSec);
  }

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    if (this.usingNativeSession && window.luminaDesktop?.libvlcSetVolume) {
      void window.luminaDesktop.libvlcSetVolume(clamped);
      if (this.videoElement) {
        this.videoElement.volume = Math.min(1, clamped);
      }
      this.update({ volume: clamped, muted: clamped === 0 });
      return;
    }
    this.fallbackEngine.setVolume(clamped);
  }

  setMuted(muted: boolean): void {
    if (this.usingNativeSession && window.luminaDesktop?.libvlcSetMuted) {
      void window.luminaDesktop.libvlcSetMuted(muted);
      if (this.videoElement) {
        this.videoElement.muted = muted;
      }
      this.update({ muted });
      return;
    }
    this.fallbackEngine.setMuted(muted);
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.25, Math.min(3, rate));
    if (this.usingNativeSession && window.luminaDesktop?.libvlcSetRate) {
      void window.luminaDesktop.libvlcSetRate(clamped);
      if (this.videoElement) {
        this.videoElement.playbackRate = clamped;
      }
      this.update({ playbackRate: clamped });
      return;
    }
    this.fallbackEngine.setPlaybackRate(clamped);
  }

  setPitchPreservation(enabled: boolean): void {
    this.fallbackEngine.setPitchPreservation(enabled);
    if (window.luminaDesktop?.libvlcSetPitchPreservation) {
      void window.luminaDesktop.libvlcSetPitchPreservation(Boolean(enabled));
    }
  }

  getSnapshot(): PlaybackSnapshot {
    return { ...this.snapshot };
  }

  getCapabilities(): EngineCapabilities {
    const isElectron = typeof window !== 'undefined' && Boolean(window.luminaDesktop);
    return {
      engineId: 'native-libvlc',
      engineLabel: this.usingDirectGpuSession
        ? getPlaybackRouteLabel('direct-gpu')
        : this.runtimeInfo.available
        ? getPlaybackRouteLabel('native-libvlc')
        : getPlaybackRouteLabel('browser-fallback'),
      supportsVideoOpacity: true,
      videoOpacityNote:
        'Composited video layer opacity applies cleanly inside Lumina while controls, subtitles, and chrome stay 100% opaque.',
      supportsAmbientSampling: true,
      supportsExternalSubtitles: true,
      supportsFullscreen: true,
      supportsWindowFullscreen: isElectron,
      isExternalVlc: false,
      vlcRuntimeAvailable: this.runtimeInfo.available,
      vlcRuntimeVersion: this.runtimeInfo.version,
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
    this.clearBlackVideoWatchdog();
    this.unsubFallback?.();
    this.unsubNativeStatus?.();
    this.unsubFallback = null;
    this.unsubNativeStatus = null;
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
