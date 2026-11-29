// Lumina Media Player — library tools modal
import {
  Camera,
  CheckCircle2,
  ClipboardCopy,
  CopyCheck,
  FolderSearch,
  HardDrive,
  Image as ImageIcon,
  Layers,
  QrCode,
  Shield,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { estimateLocalStorageUsageKb } from '../services/localStore';
import type { CinemaScreenshotEntry, MediaItem } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import { buildPlaybackHandoffUri, buildQrMatrix } from '../utils/qrCode';
import { findLibraryDuplicates } from '../utils/smartPlaylists';

export type LibraryToolsTab = 'repair' | 'duplicates' | 'screenshots' | 'handoff' | 'privacy';

interface LibraryToolsModalProps {
  open: boolean;
  initialTab?: LibraryToolsTab;
  library: MediaItem[];
  missingItemIds: string[];
  screenshots: CinemaScreenshotEntry[];
  currentItem: MediaItem | null;
  currentTimeSec: number;
  isElectronDesktop: boolean;
  onClose: () => void;
  onScanMissingFiles: () => Promise<void>;
  onRelinkSingleFile: (item: MediaItem) => void;
  onBatchRelinkPrefix: (oldPrefix: string, newPrefix: string) => void;
  onRemoveDuplicateItems: (idsToRemove: string[]) => void;
  onDeleteScreenshot: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function LibraryToolsModal({
  open,
  initialTab = 'repair',
  library,
  missingItemIds,
  screenshots,
  currentItem,
  currentTimeSec,
  isElectronDesktop,
  onClose,
  onScanMissingFiles,
  onRelinkSingleFile,
  onBatchRelinkPrefix,
  onRemoveDuplicateItems,
  onDeleteScreenshot,
  onNotify,
}: LibraryToolsModalProps) {
  const [tab, setTab] = useState<LibraryToolsTab>(initialTab);
  const [oldPrefix, setOldPrefix] = useState('D:\\');
  const [newPrefix, setNewPrefix] = useState('E:\\');

  const duplicates = useMemo(() => findLibraryDuplicates(library), [library]);
  const missingItems = useMemo(() => {
    const idSet = new Set(missingItemIds);
    return library.filter((i) => idSet.has(i.id) || i.needsRelocate);
  }, [library, missingItemIds]);

  const handoffItem = currentItem ?? library[0] ?? null;
  const handoffUri = useMemo(
    () =>
      handoffItem
        ? buildPlaybackHandoffUri({
            title: handoffItem.title,
            fileName: handoffItem.fileName,
            positionSec: currentItem ? currentTimeSec : handoffItem.resumePositionSec,
          })
        : '',
    [handoffItem, currentItem, currentTimeSec]
  );
  const qrMatrix = useMemo(() => (handoffUri ? buildQrMatrix(handoffUri) : []), [handoffUri]);

  if (!open) return null;

  const storageKb = estimateLocalStorageUsageKb();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lib-tools-title"
      data-testid="library-tools-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#18181D]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Wrench className="h-5 w-5 text-[#0071E3]" />
            <h2 id="lib-tools-title" className="font-display text-[17px] font-semibold">
              Library Tools, Gallery &amp; Privacy
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Library Tools"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-400 hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Pills */}
        <div className="flex flex-wrap gap-1.5 border-b border-black/[0.07] px-6 py-2.5 dark:border-white/[0.08]">
          {(
            [
              { id: 'repair', label: 'Missing-File Repair', icon: FolderSearch, badge: missingItems.length },
              { id: 'duplicates', label: 'Duplicate Finder', icon: Layers, badge: duplicates.length },
              { id: 'screenshots', label: 'Screenshot Gallery', icon: Camera, badge: screenshots.length },
              { id: 'handoff', label: 'Playback Handoff', icon: QrCode },
              { id: 'privacy', label: 'Privacy Dashboard', icon: Shield },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  tab === t.id
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-black/[0.045] text-neutral-700 hover:bg-black/[0.08] dark:bg-white/[0.06] dark:text-neutral-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
                {'badge' in t && typeof t.badge === 'number' && t.badge > 0 && (
                  <span className="rounded-full bg-white/20 px-1.5 text-[10.5px] font-mono-tabular">
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* TAB 1: MISSING-FILE REPAIR */}
          {tab === 'repair' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14px] font-semibold">Missing-File Repair (Drive &amp; Folder Move Fix)</h3>
                  <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                    Relink moved media files without losing watch progress, bookmarks, chapters, or playlists.
                  </p>
                </div>
                {isElectronDesktop && (
                  <button
                    type="button"
                    onClick={() => void onScanMissingFiles()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                  >
                    <HardDrive className="h-3.5 w-3.5" />
                    <span>Check Disk Paths</span>
                  </button>
                )}
              </div>

              {/* Batch Prefix Relink */}
              <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 p-4 dark:border-white/[0.09] dark:bg-[#1E1E26]">
                <p className="text-[12.5px] font-semibold">Batch Remap Drive Letter / Folder Path</p>
                <p className="mt-0.5 text-[11.5px] text-neutral-500">
                  Example: replace old <code className="font-mono-tabular">D:\Movies</code> with <code className="font-mono-tabular">E:\Media\Movies</code>
                </p>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={oldPrefix}
                    onChange={(e) => setOldPrefix(e.target.value)}
                    placeholder="Old folder prefix (e.g. D:\Movies)"
                    className="h-8 flex-1 rounded-lg border border-black/10 bg-white px-2.5 text-[12px] dark:border-white/10 dark:bg-[#25252E]"
                  />
                  <input
                    type="text"
                    value={newPrefix}
                    onChange={(e) => setNewPrefix(e.target.value)}
                    placeholder="New folder prefix (e.g. E:\Movies)"
                    className="h-8 flex-1 rounded-lg border border-black/10 bg-white px-2.5 text-[12px] dark:border-white/10 dark:bg-[#25252E]"
                  />
                  <button
                    type="button"
                    onClick={() => onBatchRelinkPrefix(oldPrefix, newPrefix)}
                    className="h-8 rounded-lg bg-[#0071E3] px-3.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                  >
                    Remap Paths
                  </button>
                </div>
              </div>

              {missingItems.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4 text-[12.5px] text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>All scanned media paths look healthy cleanly.</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {missingItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.08] p-3 dark:border-white/[0.09]"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold">{item.title}</p>
                        <p className="truncate font-mono-tabular text-[11px] text-neutral-500">
                          {item.localFilePath || item.fileName} · Saved resume {formatTime(item.resumePositionSec)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRelinkSingleFile(item)}
                        className="shrink-0 rounded-lg bg-[#0071E3] px-3 py-1.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                      >
                        Relink File
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DUPLICATE FINDER */}
          {tab === 'duplicates' && (
            <div className="space-y-3">
              <p className="text-[13px] text-neutral-500 dark:text-neutral-400">
                Duplicate finder identifies repeated entries inside Lumina. Removing duplicates never touches or deletes real files on disk.
              </p>
              {duplicates.length === 0 ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4 text-[12.5px] text-emerald-700 dark:text-emerald-300">
                  <CopyCheck className="h-4 w-4 shrink-0" />
                  <span>No duplicate library entries detected.</span>
                </div>
              ) : (
                duplicates.map((grp) => (
                  <div
                    key={grp.key}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] p-3.5 dark:border-white/[0.09]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold">{grp.label}</p>
                      <p className="text-[11.5px] text-neutral-500">
                        {grp.items.length} library entries · {grp.items[0].fileName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onRemoveDuplicateItems(grp.items.slice(1).map((x) => x.id))
                      }
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-300 px-3 text-[12px] font-medium text-red-600 hover:bg-red-50 dark:border-red-500/30 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Keep Oldest ({grp.items.length - 1} remove)</span>
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: SCREENSHOT GALLERY */}
          {tab === 'screenshots' && (
            <div>
              {screenshots.length === 0 ? (
                <div className="rounded-xl border border-dashed border-black/[0.12] p-10 text-center text-[13px] text-neutral-500 dark:border-white/[0.12]">
                  <ImageIcon className="mx-auto h-7 w-7 opacity-50" />
                  <p className="mt-2 font-medium">No screenshots saved yet</p>
                  <p className="mt-1 text-[12px]">
                    Click the camera icon inside the video player (even frame-by-frame!) to save frames with title and timestamp here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {screenshots.map((shot) => (
                    <div
                      key={shot.id}
                      className="overflow-hidden rounded-xl border border-black/[0.09] bg-[#F5F5F7]/70 dark:border-white/[0.1] dark:bg-[#1E1E26]"
                    >
                      <img
                        src={shot.dataUrl}
                        alt={`${shot.movieTitle} at ${formatTime(shot.timeSec)}`}
                        className="aspect-video w-full object-cover bg-black"
                      />
                      <div className="flex items-center justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold">{shot.movieTitle}</p>
                          <p className="font-mono-tabular text-[11px] text-neutral-500">
                            Timestamp {formatTime(shot.timeSec)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteScreenshot(shot.id)}
                          aria-label="Delete screenshot"
                          className="rounded-lg p-1.5 text-neutral-400 hover:text-red-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: PLAYBACK HANDOFF */}
          {tab === 'handoff' && (
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
              <div className="shrink-0 rounded-2xl border border-black/[0.08] bg-white p-4 shadow-xs">
                {qrMatrix.length > 0 ? (
                  <svg
                    width={165}
                    height={165}
                    viewBox={`0 0 ${qrMatrix.length} ${qrMatrix.length}`}
                    aria-label="Offline Playback Handoff QR Code"
                  >
                    <rect width={qrMatrix.length} height={qrMatrix.length} fill="#ffffff" />
                    {qrMatrix.map((row, r) =>
                      row.map((cell, c) =>
                        cell ? (
                          <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#111114" />
                        ) : null
                      )
                    )}
                  </svg>
                ) : (
                  <div className="h-40 w-40 flex items-center justify-center text-[12px] text-neutral-400">
                    No media selected
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-2.5">
                <h3 className="text-[15px] font-semibold">Playback Handoff</h3>
                <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
                  Generated completely offline. Scan or copy this timestamp link to continue watching{' '}
                  <strong>{handoffItem?.title ?? 'your video'}</strong> at{' '}
                  <code className="font-mono-tabular">
                    {formatTime(currentItem ? currentTimeSec : handoffItem?.resumePositionSec ?? 0)}
                  </code>{' '}
                  on another Lumina device.
                </p>
                <div className="rounded-lg bg-[#F5F5F7] p-2.5 font-mono-tabular text-[11px] break-all dark:bg-[#22222A]">
                  {handoffUri || 'Play or select any item first'}
                </div>
                {handoffUri && (
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(handoffUri);
                      onNotify('Copied playback handoff URI.');
                    }}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white"
                  >
                    <ClipboardCopy className="h-3.5 w-3.5" />
                    <span>Copy Handoff Link</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: PRIVACY DASHBOARD */}
          {tab === 'privacy' && (
            <div className="space-y-3 text-[12.5px]">
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-4 text-emerald-800 dark:text-emerald-200">
                <p className="font-semibold">100% On-Device Media &amp; History Storage</p>
                <p className="mt-1 opacity-90">
                  Lumina keeps your Movies, Music, watch history, bookmarks, screenshots, AI subtitles, and playlists exclusively on your local PC. Zero analytics, telemetry, or cloud media uploads exist.
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-3 rounded-xl border border-black/[0.08] p-4 dark:border-white/[0.09]">
                <div>
                  <dt className="text-neutral-500">Indexed Media Items</dt>
                  <dd className="font-mono-tabular font-semibold">{library.length}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Local Settings &amp; Index Storage</dt>
                  <dd className="font-mono-tabular font-semibold">{storageKb} KB</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Offline Whisper Transcription</dt>
                  <dd className="font-semibold">Local Only (Zero Cloud API)</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">Optional Network Actions</dt>
                  <dd className="font-semibold">Manual Update &amp; Model Downloads Only</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
