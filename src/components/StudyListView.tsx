// Lumina Media Player — language study cards view
import {
  BookOpen,
  Download,
  Edit3,
  Film,
  Languages,
  Play,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { MediaItem, StudyCard } from '../types/media';
import { formatTime } from '../utils/libraryUtils';
import {
  exportStudyCardsAnkiTsv,
  exportStudyCardsCsv,
  filterStudyCards,
} from '../utils/languageLearning';

interface StudyListViewProps {
  cards: StudyCard[];
  library: MediaItem[];
  onUpdateCard: (cardId: string, patch: Partial<Pick<StudyCard, 'primaryLine' | 'secondaryLine' | 'note'>>) => void;
  onDeleteCard: (cardId: string) => void;
  onJumpToMedia: (mediaItemId: string, timestampSec: number) => void;
  onCreateManualCard: (card: Omit<StudyCard, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onNotify: (msg: string) => void;
}

function triggerLocalTextDownload(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function StudyListView({
  cards,
  library,
  onUpdateCard,
  onDeleteCard,
  onJumpToMedia,
  onCreateManualCard,
  onNotify,
}: StudyListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPrimary, setEditPrimary] = useState('');
  const [editSecondary, setEditSecondary] = useState('');
  const [editNote, setEditNote] = useState('');
  const [addingManual, setAddingManual] = useState(false);
  const [manualTitle, setManualTitle] = useState('Custom Study Note');
  const [manualPrimary, setManualPrimary] = useState('');
  const [manualSecondary, setManualSecondary] = useState('');
  const [manualNote, setManualNote] = useState('');

  const mediaOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cards) {
      if (!map.has(c.mediaItemId)) {
        map.set(c.mediaItemId, c.mediaTitle);
      }
    }
    return Array.from(map.entries());
  }, [cards]);

  const filtered = useMemo(
    () => filterStudyCards(cards, searchQuery, mediaFilter),
    [cards, searchQuery, mediaFilter]
  );

  const libraryMap = useMemo(
    () => new Map(library.map((item) => [item.id, item])),
    [library]
  );

  const startEdit = (card: StudyCard) => {
    setEditingId(card.id);
    setEditPrimary(card.primaryLine);
    setEditSecondary(card.secondaryLine ?? '');
    setEditNote(card.note ?? '');
  };

  const handleSaveEdit = (cardId: string) => {
    onUpdateCard(cardId, {
      primaryLine: editPrimary.trim() || 'Untitled line',
      secondaryLine: editSecondary.trim() || undefined,
      note: editNote.trim() || undefined,
    });
    setEditingId(null);
    onNotify('Updated study card locally.');
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      onNotify('No study cards match the current filter to export.');
      return;
    }
    triggerLocalTextDownload(
      `lumina-study-cards-${new Date().toISOString().slice(0, 10)}.csv`,
      exportStudyCardsCsv(filtered),
      'text/csv;charset=utf-8'
    );
    onNotify(`Exported ${filtered.length} study card${filtered.length === 1 ? '' : 's'} to local CSV.`);
  };

  const handleExportAnki = () => {
    if (filtered.length === 0) {
      onNotify('No study cards match the current filter to export.');
      return;
    }
    triggerLocalTextDownload(
      `lumina-anki-cards-${new Date().toISOString().slice(0, 10)}.tsv`,
      exportStudyCardsAnkiTsv(filtered),
      'text/tab-separated-values;charset=utf-8'
    );
    onNotify(`Exported ${filtered.length} study card${filtered.length === 1 ? '' : 's'} for Anki (.tsv).`);
  };

  const handleExportJson = () => {
    if (filtered.length === 0) {
      onNotify('No study cards match the current filter to export.');
      return;
    }
    triggerLocalTextDownload(
      `lumina-study-cards-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(filtered, null, 2),
      'application/json;charset=utf-8'
    );
    onNotify(`Saved ${filtered.length} study card${filtered.length === 1 ? '' : 's'} as JSON locally.`);
  };

  return (
    <section
      aria-label="Language Study List"
      data-testid="study-list-view"
      className="space-y-6 pb-8"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0071E3]/12 text-[#0071E3] dark:text-[#66B2FF]">
              <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-[22px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7]">
                Study List
              </h1>
              <p className="text-[12.5px] text-neutral-500 dark:text-neutral-400">
                Saved subtitle lines, translations, notes, and frame snapshots for offline language review.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAddingManual((v) => !v)}
            data-testid="study-add-manual-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12.5px] font-medium text-[#1D1D1F] hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-[#F5F5F7] dark:hover:bg-white/[0.14]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Card</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            data-testid="study-export-csv-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3 text-[12.5px] font-medium text-white hover:bg-[#0077ED]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportAnki}
            data-testid="study-export-anki-btn"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12.5px] font-medium text-[#1D1D1F] hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-[#F5F5F7] dark:hover:bg-white/[0.14]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Anki (.tsv)</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-black/[0.06] px-3 text-[12.5px] font-medium text-[#1D1D1F] hover:bg-black/[0.1] dark:bg-white/[0.09] dark:text-[#F5F5F7] dark:hover:bg-white/[0.14]"
          >
            <span>JSON</span>
          </button>
        </div>
      </div>

      {/* Offline privacy pill */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-2.5 text-[12px] text-emerald-800 dark:text-emerald-200">
        <span className="flex items-center gap-2 font-medium">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          Subtitle files, generated text, screenshots, and study cards are stored strictly locally on this device.
        </span>
        <span className="font-mono-tabular opacity-80">
          {cards.length} saved card{cards.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* Optional manual quick-create card form */}
      {addingManual && (
        <div className="rounded-2xl border border-black/[0.08] bg-white p-4 shadow-xs space-y-3 dark:border-white/[0.09] dark:bg-[#18181E]">
          <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Create Local Study Card
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Media title or deck name"
              className="h-9 rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
            />
            <input
              type="text"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Grammar note or meaning (optional)"
              className="h-9 rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="text"
              value={manualPrimary}
              onChange={(e) => setManualPrimary(e.target.value)}
              placeholder="Primary subtitle phrase *"
              className="h-9 rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
            />
            <input
              type="text"
              value={manualSecondary}
              onChange={(e) => setManualSecondary(e.target.value)}
              placeholder="Secondary translation phrase (optional)"
              className="h-9 rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddingManual(false)}
              className="h-8 rounded-lg px-3 text-[12px] text-neutral-600 hover:bg-black/5 dark:text-neutral-300"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!manualPrimary.trim()) return;
                onCreateManualCard({
                  mediaItemId: 'manual',
                  mediaTitle: manualTitle.trim() || 'Custom Study Note',
                  timestampSec: 0,
                  primaryLine: manualPrimary.trim(),
                  secondaryLine: manualSecondary.trim() || undefined,
                  note: manualNote.trim() || undefined,
                });
                setManualPrimary('');
                setManualSecondary('');
                setManualNote('');
                setAddingManual(false);
              }}
              className="h-8 rounded-lg bg-[#0071E3] px-3.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
            >
              Save Card
            </button>
          </div>
        </div>
      )}

      {/* Search + Media Filter Bar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved lines, translations, notes, or titles..."
            aria-label="Search saved study cards"
            data-testid="study-search-input"
            className="h-9.5 w-full rounded-xl border border-black/[0.09] bg-white pl-9 pr-3 text-[13px] text-[#1D1D1F] placeholder:text-neutral-400 focus:border-[#0071E3] focus:outline-none dark:border-white/[0.1] dark:bg-[#18181E] dark:text-[#F5F5F7]"
          />
        </div>
        <select
          aria-label="Filter study cards by media title"
          value={mediaFilter}
          onChange={(e) => setMediaFilter(e.target.value)}
          className="h-9.5 rounded-xl border border-black/[0.09] bg-white px-3 text-[12.5px] text-[#1D1D1F] dark:border-white/[0.1] dark:bg-[#18181E] dark:text-[#F5F5F7]"
        >
          <option value="all">All Media ({cards.length})</option>
          {mediaOptions.map(([id, title]) => (
            <option key={id} value={id}>
              {title}
            </option>
          ))}
        </select>
      </div>

      {/* Cards List */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-white/70 px-6 py-14 text-center dark:border-white/[0.12] dark:bg-[#16161B]">
          <Languages className="h-9 w-9 text-[#0071E3]/70 dark:text-[#66B2FF]" aria-hidden="true" />
          <h2 className="mt-3 font-display text-[16px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            {cards.length === 0 ? 'No Study Cards Saved Yet' : 'No Matching Study Cards'}
          </h2>
          <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            {cards.length === 0
              ? 'Open any video and click Language Study in the top bar. You can display dual subtitles, click any subtitle line to pause/replay it, and save study cards with an optional frame screenshot.'
              : 'Try clearing the search query or selecting All Media.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((card) => {
            const isEditing = editingId === card.id;
            const mediaExists = libraryMap.has(card.mediaItemId);
            return (
              <article
                key={card.id}
                data-testid={`study-card-${card.id}`}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white p-4 shadow-xs dark:border-white/[0.09] dark:bg-[#18181E]"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-[12px] font-semibold text-[#0071E3] dark:text-[#66B2FF]">
                        <Film className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{card.mediaTitle}</span>
                      </p>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-neutral-500 dark:text-neutral-400">
                        Timestamp {formatTime(card.timestampSec)}
                        {card.primaryLanguage ? ` · ${card.primaryLanguage}` : ''}
                        {card.secondaryLanguage ? ` / ${card.secondaryLanguage}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {mediaExists && (
                        <button
                          type="button"
                          onClick={() => onJumpToMedia(card.mediaItemId, card.timestampSec)}
                          data-testid="study-jump-btn"
                          title="Jump to this timestamp in video player"
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0071E3]/10 px-2 text-[11px] font-medium text-[#0071E3] hover:bg-[#0071E3]/20 dark:text-[#66B2FF]"
                        >
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                          <span>Scene</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(card))}
                        aria-label="Edit study card"
                        data-testid="study-edit-btn"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/10 dark:hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCard(card.id)}
                        aria-label="Delete study card"
                        data-testid="study-delete-btn"
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {card.screenshotDataUrl && (
                    <div className="overflow-hidden rounded-xl border border-black/[0.08] bg-black dark:border-white/[0.1]">
                      <img
                        src={card.screenshotDataUrl}
                        alt={`Scene from ${card.mediaTitle} at ${formatTime(card.timestampSec)}`}
                        className="aspect-video w-full object-cover"
                      />
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-2 rounded-xl bg-black/[0.03] p-3 dark:bg-white/[0.04]">
                      <label className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Primary Line
                        <textarea
                          rows={2}
                          value={editPrimary}
                          onChange={(e) => setEditPrimary(e.target.value)}
                          data-testid="study-edit-primary"
                          className="mt-1 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[12.5px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <label className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Secondary Translation
                        <textarea
                          rows={2}
                          value={editSecondary}
                          onChange={(e) => setEditSecondary(e.target.value)}
                          data-testid="study-edit-secondary"
                          className="mt-1 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 py-1.5 text-[12.5px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <label className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                        Study Note
                        <input
                          type="text"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          data-testid="study-edit-note"
                          className="mt-1 h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-[12px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                        />
                      </label>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="h-7 rounded-lg px-2.5 text-[11.5px] text-neutral-600 dark:text-neutral-300"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(card.id)}
                          data-testid="study-edit-save-btn"
                          className="h-7 rounded-lg bg-[#0071E3] px-3 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <p className="text-[14.5px] font-medium leading-snug text-[#1D1D1F] dark:text-white">
                        {card.primaryLine}
                      </p>
                      {card.secondaryLine && (
                        <p className="text-[13px] leading-snug text-neutral-600 dark:text-neutral-300">
                          {card.secondaryLine}
                        </p>
                      )}
                      {card.note && (
                        <p className="rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[12px] text-amber-800 dark:text-amber-200">
                          Note: {card.note}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
