import { Keyboard, X } from 'lucide-react';
import { getShortcutsByCategory } from '../utils/keyboardShortcuts';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  if (!open) return null;

  const groups = getShortcutsByCategory();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Help and Keyboard Shortcuts"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#18181E]">
        <div className="flex items-center justify-between border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-4 w-4 text-[#0071E3]" aria-hidden="true" />
            <div>
              <h2 className="font-display text-[16px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                Help & Keyboard Shortcuts
              </h2>
              <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                Quick controls for playback, libraries, subtitles, and effects
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help and shortcuts"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto px-6 py-5 space-y-5">
          {groups.map((group) => (
            <div key={group.category} className="space-y-2">
              <h3 className="text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
                {group.category}
              </h3>
              <div className="divide-y divide-black/[0.05] rounded-xl border border-black/[0.07] dark:divide-white/[0.06] dark:border-white/[0.08]">
                {group.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 px-3.5 py-2.5 text-[13px]"
                  >
                    <span className="text-[#1D1D1F] dark:text-[#E5E5EA]">
                      {item.description}
                    </span>
                    <kbd className="shrink-0 rounded-md border border-black/[0.1] bg-[#F5F5F7] px-2 py-0.5 font-mono-tabular text-[11px] font-medium text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#24242D] dark:text-[#F5F5F7]">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
