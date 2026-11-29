// Lumina Media Player — diagnostics modal
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ClipboardCopy,
  Cpu,
  Download,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DiagnosticErrorEntry,
  NativeVlcRuntimeInfo,
  PlaybackSnapshot,
  WindowsPowerStatus,
} from '../types/media';
import type { BatterySaverPolicy } from '../utils/batterySaver';

interface DiagnosticsModalProps {
  open: boolean;
  appVersion: string;
  hostPlatform: string;
  hostArch: string;
  isElectronDesktop: boolean;
  runtimeInfo: NativeVlcRuntimeInfo;
  snapshot: PlaybackSnapshot;
  batteryPolicy: BatterySaverPolicy;
  windowsPower: WindowsPowerStatus;
  recentErrors: DiagnosticErrorEntry[];
  libraryCount: number;
  queueCount: number;
  onClose: () => void;
  onRescanVlcRuntime: () => Promise<void>;
  onClearErrors: () => void;
  onExportReport: () => void;
  onCopyReport: () => void;
}

export function DiagnosticsModal({
  open,
  appVersion,
  hostPlatform,
  hostArch,
  isElectronDesktop,
  runtimeInfo,
  snapshot,
  batteryPolicy,
  windowsPower,
  recentErrors,
  libraryCount,
  queueCount,
  onClose,
  onRescanVlcRuntime,
  onClearErrors,
  onExportReport,
  onCopyReport,
}: DiagnosticsModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="diagnostics-page-title"
      data-testid="diagnostics-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#18181D]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
              <Activity className="h-5 w-5" />
            </span>
            <div>
              <h2
                id="diagnostics-page-title"
                className="font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                System &amp; Playback Diagnostics
              </h2>
              <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                All telemetry stays strictly on this computer unless you export and share a report.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Diagnostics"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Core Versions & Paths Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
              <p className="text-[11px] font-medium text-neutral-500">App Version &amp; Environment</p>
              <p data-testid="diag-app-version" className="mt-0.5 font-mono-tabular text-[13.5px] font-semibold">
                v{appVersion} · {isElectronDesktop ? 'Electron Desktop' : 'Web Preview'} ({hostArch})
              </p>
              <p className="mt-0.5 text-[11.5px] text-neutral-500">{hostPlatform}</p>
            </div>

            <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-medium text-neutral-500">libVLC Runtime Version</p>
                {runtimeInfo.available ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-amber-600" />
                )}
              </div>
              <p data-testid="diag-vlc-version" className="mt-0.5 font-mono-tabular text-[13.5px] font-semibold">
                {runtimeInfo.available
                  ? `${runtimeInfo.version ?? '3.x'} (${runtimeInfo.source})`
                  : 'Not detected (Fallback active)'}
              </p>
              <p className="mt-0.5 text-[11.5px] text-neutral-500">
                Engine: {snapshot.engineLabel}
              </p>
            </div>

            <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 sm:col-span-2 dark:border-white/[0.08] dark:bg-[#1E1E26]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-neutral-500">Active Runtime Directory</p>
                {isElectronDesktop && (
                  <button
                    type="button"
                    onClick={() => void onRescanVlcRuntime()}
                    className="inline-flex h-6 items-center gap-1 rounded bg-white px-2 text-[11px] font-medium border border-black/10 dark:bg-[#25252E] dark:border-white/10"
                  >
                    <RefreshCw className="h-3 w-3" /> Re-check
                  </button>
                )}
              </div>
              <p
                data-testid="diag-runtime-path"
                className="mt-1 font-mono-tabular text-[12px] break-all text-[#1D1D1F] dark:text-[#F5F5F7]"
              >
                {runtimeInfo.runtimeDir || 'None — using Chromium limited-format playback'}
              </p>
            </div>

            <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
                <Cpu className="h-3.5 w-3.5 text-[#0071E3]" /> Hardware Acceleration
              </p>
              <p data-testid="diag-hw-accel" className="mt-1 text-[13px] font-semibold">
                {runtimeInfo.hwAccelActiveLabel}
              </p>
            </div>

            <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 dark:border-white/[0.08] dark:bg-[#1E1E26]">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
                <HardDrive className="h-3.5 w-3.5 text-[#0071E3]" /> Power, Library &amp; Session
              </p>
              <p className="mt-1 text-[13px] font-semibold">
                Battery Saver: {batteryPolicy.statusLabel}
              </p>
              <p className="text-[11px] text-neutral-500">
                {libraryCount} items indexed · {queueCount} in queue · Power:{' '}
                {windowsPower.supported
                  ? `${windowsPower.batteryPercent ?? 'AC'}% (${windowsPower.onBattery ? 'Battery' : 'Plugged'})`
                  : 'Desktop'}
              </p>
            </div>
          </div>

          {/* Recent Errors Ring Buffer */}
          <div className="rounded-xl border border-black/[0.08] p-4 dark:border-white/[0.09]">
            <div className="flex items-center justify-between">
              <h3 className="text-[13px] font-semibold">
                Recent Errors &amp; Warnings ({recentErrors.length})
              </h3>
              {recentErrors.length > 0 && (
                <button
                  type="button"
                  onClick={onClearErrors}
                  className="inline-flex h-7 items-center gap-1 rounded px-2 text-[11.5px] text-neutral-500 hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
              )}
            </div>

            {recentErrors.length === 0 ? (
              <p className="mt-2.5 flex items-center gap-2 text-[12px] text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-4 w-4" />
                <span>No playback, IPC, or subtitle errors logged in this session.</span>
              </p>
            ) : (
              <div className="mt-3 max-h-48 space-y-2 overflow-y-auto pr-1" data-testid="diag-errors-list">
                {recentErrors.map((err) => (
                  <div
                    key={err.id}
                    className="rounded-lg border border-red-200/70 bg-red-50/55 px-3 py-2 text-[12px] dark:border-red-500/20 dark:bg-red-500/10"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                      <span className="font-mono-tabular uppercase">{err.source}</span>
                      <span>{new Date(err.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="mt-0.5 font-medium text-red-800 dark:text-red-200">
                      {err.message}
                    </p>
                    {err.detail && (
                      <p className="mt-0.5 text-[11px] text-red-700/80 dark:text-red-300/80">
                        {err.detail}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.07] px-6 py-3.5 dark:border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onExportReport}
              data-testid="export-diagnostic-report-btn"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Diagnostic Report</span>
            </button>
            <button
              type="button"
              onClick={onCopyReport}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#24242E] dark:text-white"
            >
              <ClipboardCopy className="h-3.5 w-3.5" />
              <span>Copy Summary</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 items-center rounded-lg bg-[#1D1D1F] px-4 text-[12.5px] font-medium text-white dark:bg-[#F5F5F7] dark:text-[#111114]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
