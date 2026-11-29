import { Loader2 } from 'lucide-react';
import type { ScanProgress } from '../types/media';

interface ScanningBannerProps {
  progress: ScanProgress;
}

export function ScanningBanner({ progress }: ScanningBannerProps) {
  if (!progress.active) return null;
  const pct =
    progress.totalCount > 0
      ? Math.round((progress.scannedCount / progress.totalCount) * 100)
      : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="scanning-banner"
      className="border-b border-black/[0.07] bg-[#F5F5F7] px-6 py-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.08] dark:bg-[#19191E] dark:text-[#E5E5EA]"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#0071E3]" aria-hidden="true" />
          <span className="truncate">
            Scanning local {progress.targetKind === 'video' ? 'movies' : 'music'}:{' '}
            <strong className="font-medium">{progress.currentFileName || 'Reading folder...'}</strong>
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-3 font-mono-tabular text-neutral-500 dark:text-neutral-400">
          {progress.duplicatesSkipped > 0 && (
            <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] dark:bg-white/[0.08]">
              {progress.duplicatesSkipped} duplicate{progress.duplicatesSkipped === 1 ? '' : 's'} skipped
            </span>
          )}
          <span>
            {progress.scannedCount}/{progress.totalCount} ({pct}%)
          </span>
        </div>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-[#0071E3] transition-[width] duration-150"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
