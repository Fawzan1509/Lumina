// Lumina Media Player — first-run onboarding modal
import {
  CheckCircle2,
  Film,
  FolderPlus,
  Music,
  Play,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { NativeVlcRuntimeInfo, ScanProgress } from '../types/media';

interface FirstRunModalProps {
  open: boolean;
  runtimeInfo: NativeVlcRuntimeInfo;
  scanProgress: ScanProgress;
  moviesCount: number;
  musicCount: number;
  lastImportNote: string | null;
  onAddMoviesFolder: () => void;
  onAddMusicFolder: () => void;
  onFinish: () => void;
}

export function FirstRunModal({
  open,
  runtimeInfo,
  scanProgress,
  moviesCount,
  musicCount,
  lastImportNote,
  onAddMoviesFolder,
  onAddMusicFolder,
  onFinish,
}: FirstRunModalProps) {
  if (!open) return null;

  const pct =
    scanProgress.totalCount > 0
      ? Math.min(100, Math.round((scanProgress.scannedCount / scanProgress.totalCount) * 100))
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-run-title"
      data-testid="first-run-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.11] dark:bg-[#18181D]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-black/[0.07] px-6 py-5 dark:border-white/[0.08]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-[#0071E3]/10 px-3 py-1 text-[11.5px] font-semibold text-[#0071E3] dark:text-[#66B2FF]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Welcome to Lumina</span>
            </div>
            <h2
              id="first-run-title"
              className="mt-2.5 font-display text-[22px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]"
            >
              Lumina is ready
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              Choose your Movies or Music folders to scan into your local library. Lumina keeps all files strictly on your PC and never uploads or alters originals.
            </p>
          </div>
          <button
            type="button"
            onClick={onFinish}
            aria-label="Skip welcome setup"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/5 hover:text-[#1D1D1F] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 3-Step Flow */}
        <div className="space-y-4 px-6 py-5">
          {/* Runtime readiness pill */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/75 px-4 py-2.5 text-[12px] dark:border-white/[0.08] dark:bg-[#202028]">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  runtimeInfo.available
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              />
              <span className="truncate font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                {runtimeInfo.available
                  ? `Native libVLC runtime ready (${runtimeInfo.source} · ${runtimeInfo.version ?? 'active'})`
                  : 'Browser Fallback ready (select or install VLC for MKV / AVI / MOV)'}
              </span>
            </div>
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          </div>

          {/* Step 2: Choose Media Folders */}
          <div>
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-neutral-400 dark:text-neutral-500">
              Choose Media Folders
            </p>
            <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onAddMoviesFolder}
                data-testid="first-run-add-movies-folder"
                className="flex flex-col items-start rounded-xl border border-black/[0.09] bg-white p-4 text-left transition-colors hover:border-[#0071E3] hover:bg-[#0071E3]/[0.03] dark:border-white/[0.1] dark:bg-[#1F1F27] dark:hover:border-[#66B2FF]"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0071E3]/10 text-[#0071E3] dark:text-[#66B2FF]">
                    <Film className="h-4 w-4" />
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0071E3] dark:text-[#66B2FF]">
                    <FolderPlus className="h-3.5 w-3.5" />
                    Select Folder
                  </span>
                </div>
                <p className="mt-3 text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Scan Movies Folder
                </p>
                <p className="mt-0.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                  {moviesCount} video{moviesCount === 1 ? '' : 's'} currently in library
                </p>
              </button>

              <button
                type="button"
                onClick={onAddMusicFolder}
                data-testid="first-run-add-music-folder"
                className="flex flex-col items-start rounded-xl border border-black/[0.09] bg-white p-4 text-left transition-colors hover:border-[#0071E3] hover:bg-[#0071E3]/[0.03] dark:border-white/[0.1] dark:bg-[#1F1F27] dark:hover:border-[#66B2FF]"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0071E3]/10 text-[#0071E3] dark:text-[#66B2FF]">
                    <Music className="h-4 w-4" />
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0071E3] dark:text-[#66B2FF]">
                    <FolderPlus className="h-3.5 w-3.5" />
                    Select Folder
                  </span>
                </div>
                <p className="mt-3 text-[13.5px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Scan Music Folder
                </p>
                <p className="mt-0.5 text-[11.5px] text-neutral-500 dark:text-neutral-400">
                  {musicCount} track{musicCount === 1 ? '' : 's'} currently in library
                </p>
              </button>
            </div>
          </div>

          {/* Step 3: Live Scan Progress / Import Result */}
          {scanProgress.active ? (
            <div className="rounded-xl border border-[#0071E3]/25 bg-[#0071E3]/[0.06] p-3.5">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="truncate font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                  Scanning {scanProgress.currentFileName}...
                </span>
                <span className="font-mono-tabular font-semibold text-[#0071E3]">
                  {scanProgress.scannedCount}/{scanProgress.totalCount} ({pct}%)
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.1]">
                <div
                  className="h-full rounded-full bg-[#0071E3] transition-[width] duration-150"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          ) : (
            lastImportNote && (
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-3.5 py-2.5 text-[12px] font-medium text-emerald-700 dark:text-emerald-300">
                {lastImportNote}
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <p className="text-[11.5px] text-neutral-500 dark:text-neutral-400">
            Duplicates are skipped automatically. Sample media stays available anytime.
          </p>
          <button
            type="button"
            onClick={onFinish}
            data-testid="first-run-continue-btn"
            className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED] transition-colors"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Open Library</span>
          </button>
        </div>
      </div>
    </div>
  );
}
