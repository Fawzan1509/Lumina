import {
  Activity,
  AlertCircle,
  BatteryCharging,
  Captions,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Info,
  RefreshCw,
  Scale,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  EmbeddedSubtitleTrackInfo,
  MediaCompatibilityReport,
  MediaItem,
  NativeVlcRuntimeInfo,
  WindowsPowerStatus,
} from '../types/media';
import type { BatterySaverPolicy } from '../utils/batterySaver';
import { formatEmbeddedTrackLabel, getSubtitleExtractionGuidance } from '../utils/embeddedSubtitles';
import { formatFileSize } from '../utils/libraryUtils';

interface MediaCompatibilityModalProps {
  open: boolean;
  item: MediaItem | null;
  report: MediaCompatibilityReport;
  runtimeInfo: NativeVlcRuntimeInfo;
  batteryPolicy: BatterySaverPolicy;
  windowsPower: WindowsPowerStatus;
  isElectronDesktop: boolean;
  onClose: () => void;
  onSelectVlcFolder: () => void;
  onRescanVlcRuntime: () => void;
  onSwitchEngine: (mode: 'native-libvlc' | 'html5') => void;
  onCopyProblemReport: () => void;
  onExtractEmbeddedSubtitle?: (track: EmbeddedSubtitleTrackInfo, ordinal: number) => void;
  onSelectEmbeddedSubtitle?: (trackId: number) => void;
  onOpenAiSubtitles?: () => void;
  onOpenSettings: () => void;
}

export function MediaCompatibilityModal({
  open,
  item,
  report,
  runtimeInfo,
  batteryPolicy,
  windowsPower,
  isElectronDesktop,
  onClose,
  onSelectVlcFolder,
  onRescanVlcRuntime,
  onSwitchEngine,
  onCopyProblemReport,
  onExtractEmbeddedSubtitle,
  onSelectEmbeddedSubtitle,
  onOpenAiSubtitles,
  onOpenSettings,
}: MediaCompatibilityModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Media Compatibility & Playback Diagnostics"
      data-testid="media-compatibility-modal"
    >
      <div
        className="fixed inset-0 bg-black/48 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-black/[0.1] bg-white shadow-2xl dark:border-white/[0.11] dark:bg-[#17171D]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
              <Activity className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-[17px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                Media Compatibility
              </h2>
              <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                Plays the formats supported by the bundled or installed VLC runtime.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close media compatibility screen"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Playback Error Banner (when applicable) */}
          {report.errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50/80 p-4 dark:border-red-500/25 dark:bg-red-500/10"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-[13px] font-semibold text-red-800 dark:text-red-300">
                    Playback Error
                  </p>
                  <p className="text-[12.5px] leading-relaxed text-red-700 dark:text-red-200/90">
                    {report.errorMessage}
                  </p>
                  {report.guidance && (
                    <p className="text-[12px] leading-relaxed text-red-700/85 dark:text-red-200/75">
                      {report.guidance}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1.5">
                    {isElectronDesktop && (
                      <button
                        type="button"
                        onClick={onSelectVlcFolder}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        <span>Select VLC Runtime Folder</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSwitchEngine('native-libvlc')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#24242E] dark:text-white"
                    >
                      <span>Use Embedded Native libVLC</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSwitchEngine('html5')}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#24242E] dark:text-white"
                    >
                      <span>Try Embedded Browser Fallback</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Active Media Stream Details */}
          <section aria-label="Detected media specifications">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400 dark:text-neutral-500">
              Detected Media Stream
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Selected File
                </p>
                <p
                  data-testid="compat-filename"
                  className="mt-0.5 truncate font-mono-tabular text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  {item ? item.fileName : 'No active media selected'}
                </p>
                {item?.fileSizeBytes ? (
                  <p className="mt-0.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                    {formatFileSize(item.fileSizeBytes)}
                    {report.resolution ? ` · ${report.resolution}` : ''}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Detected Container
                </p>
                <p
                  data-testid="compat-container"
                  className="mt-0.5 text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  {report.container}
                </p>
                <p className="mt-0.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                  Inspected locally via binary header & runtime probe
                </p>
              </div>

              <div className="rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Video Codec
                </p>
                <p
                  data-testid="compat-video-codec"
                  className="mt-0.5 text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  {report.videoCodec}
                </p>
              </div>

              <div className="rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
                <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                  Audio Codec & Embedded Artwork
                </p>
                <p
                  data-testid="compat-audio-codec"
                  className="mt-0.5 text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                >
                  {report.audioCodec}
                </p>
                {item?.kind === 'audio' && (
                  <p className="mt-0.5 flex items-center gap-1 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                    <ImageIcon className="h-3 w-3" aria-hidden="true" />
                    <span>
                      {report.hasEmbeddedArtwork
                        ? 'Embedded cover artwork extracted'
                        : 'No embedded cover tag detected'}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Engine, Hardware Acceleration & Battery-Saving Status */}
          <section aria-label="Engine and power status" className="space-y-2.5">
            <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400 dark:text-neutral-500">
              Engine, Hardware Decoding & Power
            </h3>

            <div className="rounded-xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.09] dark:bg-[#1B1B22]">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                    <Cpu className="h-3.5 w-3.5 text-[#0071E3]" aria-hidden="true" />
                    <span>Playback Engine</span>
                  </div>
                  <p
                    data-testid="compat-engine"
                    className="text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                  >
                    {report.engineLabel}
                  </p>
                  <p className="text-[11.5px] text-neutral-500 dark:text-neutral-400">
                    {report.runtimeStatus}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#0071E3]" aria-hidden="true" />
                    <span>Hardware Acceleration</span>
                  </div>
                  <p
                    data-testid="compat-hw-accel"
                    className="text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
                  >
                    {report.hardwareAccelerationStatus}
                  </p>
                </div>

                <div className="space-y-1 sm:col-span-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                      <BatteryCharging
                        className={`h-3.5 w-3.5 ${
                          batteryPolicy.isActive
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#0071E3]'
                        }`}
                        aria-hidden="true"
                      />
                      <span>Battery-Saving Status</span>
                    </div>
                    <span
                      data-testid="compat-battery-status"
                      className={`text-[12px] font-semibold ${
                        batteryPolicy.isActive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-neutral-600 dark:text-neutral-300'
                      }`}
                    >
                      {report.batterySavingStatus}
                    </span>
                  </div>
                  <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                    {batteryPolicy.detailLabel}
                    {windowsPower.supported && windowsPower.batteryPercent !== null
                      ? ` · Battery ${windowsPower.batteryPercent}% (${
                          windowsPower.onBattery ? 'On Battery' : 'Plugged In'
                        })`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Embedded Subtitles & Technical File Details */}
          {item && item.kind === 'video' && (
            <section aria-label="Embedded subtitles and details" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400 dark:text-neutral-500">
                  Embedded Subtitle Tracks &amp; Stream Details
                </h3>
                {item.mediaDetails?.hdrFormat && (
                  <span className="rounded-md bg-[#0071E3]/10 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[#0071E3] dark:text-[#66B2FF]">
                    {item.mediaDetails.hdrFormat}
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-white p-4 dark:border-white/[0.09] dark:bg-[#1B1B22] space-y-3">
                {/* Extended Technical Badges */}
                <div className="flex flex-wrap gap-3 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                  <span>Resolution: <strong className="text-[#1D1D1F] dark:text-white">{report.resolution || 'Auto'}</strong></span>
                  <span>FPS: <strong className="text-[#1D1D1F] dark:text-white">{item.mediaDetails?.fps ?? '—'}</strong></span>
                  <span>Bitrate: <strong className="text-[#1D1D1F] dark:text-white">{item.mediaDetails?.bitrateKbps ? `${item.mediaDetails.bitrateKbps} kbps` : '—'}</strong></span>
                  <span>Channels: <strong className="text-[#1D1D1F] dark:text-white">{report.channels ?? 'Stereo / Default'}</strong></span>
                </div>

                {/* Detected Embedded Subtitles List */}
                {item.embeddedSubtitles && item.embeddedSubtitles.length > 0 ? (
                  <div className="space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
                    <p className="text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                      {item.embeddedSubtitles.length} embedded subtitle track{item.embeddedSubtitles.length === 1 ? '' : 's'} detected inside container (preferred over AI generation).
                    </p>
                    {item.embeddedSubtitles.map((tr, idx) => (
                      <div
                        key={`${tr.trackId}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-black/[0.07] bg-[#F5F5F7]/70 px-3 py-2 text-[12px] dark:border-white/[0.08] dark:bg-[#22222A]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-[#1D1D1F] dark:text-white">
                            {formatEmbeddedTrackLabel(tr)}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            {getSubtitleExtractionGuidance(tr)}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {onSelectEmbeddedSubtitle && (
                            <button
                              type="button"
                              onClick={() => onSelectEmbeddedSubtitle(tr.trackId)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-black/10 bg-white px-2.5 text-[11px] font-medium dark:border-white/10 dark:bg-[#2A2A34]"
                            >
                              <Captions className="h-3 w-3" /> Select
                            </button>
                          )}
                          {isElectronDesktop && tr.extractableToText && onExtractEmbeddedSubtitle && (
                            <button
                              type="button"
                              onClick={() => onExtractEmbeddedSubtitle(tr, idx)}
                              data-testid={`compat-extract-sub-${idx}`}
                              className="inline-flex h-7 items-center gap-1 rounded-md bg-[#0071E3] px-2.5 text-[11px] font-medium text-white hover:bg-[#0077ED]"
                            >
                              <Download className="h-3 w-3" /> Extract Subtitle
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3 text-[12px] dark:border-white/[0.07]">
                    <span className="text-neutral-500 dark:text-neutral-400">
                      No embedded subtitle track found inside this container.
                    </span>
                    {onOpenAiSubtitles && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAiSubtitles();
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-[#0071E3]/12 px-2.5 text-[11.5px] font-medium text-[#0071E3] hover:bg-[#0071E3]/20 dark:text-[#66B2FF]"
                      >
                        <Sparkles className="h-3 w-3" /> Generate AI Subtitles (Offline)
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* VLC Runtime Setup & Licensing Summary */}
          <section aria-label="VLC runtime and licensing" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400 dark:text-neutral-500">
                VLC Runtime & Licensing
              </h3>
              <div className="flex items-center gap-2">
                {isElectronDesktop && (
                  <>
                    <button
                      type="button"
                      onClick={onRescanVlcRuntime}
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[11.5px] font-medium text-neutral-700 hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-neutral-200"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Re-scan</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSelectVlcFolder}
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                    >
                      <FolderOpen className="h-3 w-3" />
                      <span>Choose VLC Folder</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-black/[0.07] bg-[#F5F5F7]/70 p-4 text-[12px] leading-relaxed text-neutral-600 dark:border-white/[0.08] dark:bg-[#1E1E26] dark:text-neutral-300 space-y-2">
              <div className="flex items-start gap-2">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0071E3]" aria-hidden="true" />
                <p>
                  <strong>Runtime path:</strong>{' '}
                  <span className="font-mono-tabular">
                    {runtimeInfo.runtimeDir || 'Not detected yet (using Embedded Browser Fallback for supported formats)'}
                  </span>
                </p>
              </div>
              <div className="flex items-start gap-2">
                <Scale className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0071E3]" aria-hidden="true" />
                <p>
                  <strong>Licensing & Replaceability:</strong> Lumina dynamically loads{' '}
                  <code>libvlc</code> (LGPLv2.1+) via <code>koffi</code> (MIT) and supports pointing to any user-installed or replaceable VLC runtime folder. See{' '}
                  <code>THIRD_PARTY_LICENSES.md</code> for LGPLv2.1+ and GPLv2+ plugin notices.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.07] px-6 py-3.5 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onCopyProblemReport}
              data-testid="compat-report-problem-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#22222B] dark:text-white"
            >
              <ClipboardCopy className="h-3.5 w-3.5" />
              <span>Report Playback Problem</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="text-[12.5px] font-medium text-[#0071E3] hover:underline dark:text-[#66B2FF]"
            >
              Preferences & Updates
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-lg bg-[#1D1D1F] px-4 text-[12.5px] font-medium text-white hover:bg-neutral-800 dark:bg-[#F5F5F7] dark:text-[#111114]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
