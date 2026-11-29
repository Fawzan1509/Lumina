import {
  CheckCircle2,
  FileCode2,
  ImagePlus,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  LocalCoverCandidate,
  MediaItem,
  MetadataAuditSummary,
} from '../types/media';
import {
  formatMissingFieldLabel,
  isSafeArtworkUrl,
  parseMetadataSidecar,
} from '../utils/metadataAudit';
import { MediaArtwork } from './MediaArtwork';

interface MetadataInspectorModalProps {
  open: boolean;
  initialItemId: string | null;
  library: MediaItem[];
  auditSummary: MetadataAuditSummary;
  coverCandidates: LocalCoverCandidate[];
  onClose: () => void;
  onRunAudit: () => void;
  onSaveItemMetadata: (
    itemId: string,
    patch: Partial<
      Pick<
        MediaItem,
        'title' | 'artist' | 'album' | 'director' | 'year' | 'genre' | 'artworkUrl'
      >
    >
  ) => void;
}

export function MetadataInspectorModal({
  open,
  initialItemId,
  library,
  auditSummary,
  coverCandidates,
  onClose,
  onRunAudit,
  onSaveItemMetadata,
}: MetadataInspectorModalProps) {
  const [filterMode, setFilterMode] = useState<'issues' | 'all'>('issues');
  const [selectedId, setSelectedId] = useState<string | null>(initialItemId);

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [album, setAlbum] = useState('');
  const [director, setDirector] = useState('');
  const [year, setYear] = useState('');
  const [cropZoom, setCropZoom] = useState(1);
  const [cropOffsetX, setCropOffsetX] = useState(0);
  const [cropOffsetY, setCropOffsetY] = useState(0);
  const [genre, setGenre] = useState('');
  const [artworkUrl, setArtworkUrl] = useState('');
  const [artworkLinkInput, setArtworkLinkInput] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sidecarStatus, setSidecarStatus] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const sidecarInputRef = useRef<HTMLInputElement | null>(null);

  const issueMap = useMemo(() => {
    const map = new Map(auditSummary.issues.map((i) => [i.itemId, i]));
    return map;
  }, [auditSummary.issues]);

  const listItems = useMemo(() => {
    if (filterMode === 'all') return library;
    return library.filter((item) => issueMap.has(item.id));
  }, [filterMode, library, issueMap]);

  // Sync initial item selection when modal opens
  useEffect(() => {
    if (!open) return;
    if (initialItemId) {
      setSelectedId(initialItemId);
      setFilterMode(issueMap.has(initialItemId) ? 'issues' : 'all');
      return;
    }
    if (auditSummary.issues.length > 0) {
      setFilterMode('issues');
      setSelectedId(auditSummary.issues[0].itemId);
    } else {
      setFilterMode('all');
      setSelectedId(library[0]?.id ?? null);
    }
  }, [open, initialItemId, auditSummary.issues, issueMap, library]);

  const selectedItem = useMemo(
    () => library.find((i) => i.id === selectedId) ?? listItems[0] ?? null,
    [library, listItems, selectedId]
  );

  // Populate editor form whenever selectedItem changes
  useEffect(() => {
    if (!selectedItem) return;
    setTitle(selectedItem.title);
    setArtist(selectedItem.artist ?? '');
    setAlbum(selectedItem.album ?? '');
    setDirector(selectedItem.director ?? '');
    setYear(selectedItem.year ? String(selectedItem.year) : '');
    setGenre(selectedItem.genre ?? '');
    setArtworkUrl(selectedItem.artworkUrl ?? '');
    setArtworkLinkInput('');
    setValidationError(null);
    setSidecarStatus(null);
  }, [selectedItem]);

  if (!open) return null;

  const selectedIssue = selectedItem ? issueMap.get(selectedItem.id) : undefined;

  const folderCoverMatches = selectedItem
    ? coverCandidates.filter((c) => {
        if (!selectedItem.folderPath) return false;
        const itemDir = selectedItem.folderPath.toLowerCase();
        const candDir = c.folderPath.toLowerCase();
        return itemDir === candDir || itemDir.startsWith(`${candDir}/`);
      })
    : [];

  const handleLocalImagePicked = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setArtworkUrl(reader.result);
        setValidationError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyLinkUrl = () => {
    const trimmed = artworkLinkInput.trim();
    if (!trimmed) return;
    if (!isSafeArtworkUrl(trimmed)) {
      setValidationError(
        'Enter a valid https:// image link or choose a local image file.'
      );
      return;
    }
    setArtworkUrl(trimmed);
    setArtworkLinkInput('');
    setValidationError(null);
  };

  const handleSidecarFile = async (file: File) => {
    try {
      const content = await file.text();
      const parsed = parseMetadataSidecar(content, file.name);
      if (!parsed) {
        setValidationError(
          `Could not find readable metadata tags in "${file.name}".`
        );
        return;
      }
      if (parsed.title) setTitle(parsed.title);
      if (parsed.artist) setArtist(parsed.artist);
      if (parsed.album) setAlbum(parsed.album);
      if (parsed.director) setDirector(parsed.director);
      if (parsed.year) setYear(String(parsed.year));
      if (parsed.genre) setGenre(parsed.genre);
      if (parsed.artworkUrl) setArtworkUrl(parsed.artworkUrl);
      setValidationError(null);
      setSidecarStatus(`Imported metadata from "${file.name}".`);
    } catch {
      setValidationError(`Could not read "${file.name}".`);
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setValidationError('Title cannot be empty.');
      return;
    }
    const parsedYear = year.trim() ? Number(year.trim()) : undefined;
    if (
      parsedYear !== undefined &&
      (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > 2100)
    ) {
      setValidationError('Year must be a 4-digit year between 1900 and 2100.');
      return;
    }
    if (artworkUrl.trim() && !isSafeArtworkUrl(artworkUrl.trim())) {
      setValidationError('Artwork URL must use https:// or be a local image.');
      return;
    }

    onSaveItemMetadata(selectedItem.id, {
      title: trimmedTitle,
      artist: selectedItem.kind === 'audio' ? artist.trim() || undefined : undefined,
      album: selectedItem.kind === 'audio' ? album.trim() || undefined : undefined,
      director: selectedItem.kind === 'video' ? director.trim() || undefined : undefined,
      year: parsedYear,
      genre: genre.trim() || undefined,
      artworkUrl: artworkUrl.trim() || undefined,
    });
    setValidationError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Artwork and Metadata Inspector"
    >
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#18181E]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.07] px-6 py-4 dark:border-white/[0.08]">
          <div>
            <h2 className="font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Artwork & Metadata
            </h2>
            <p className="mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400">
              {auditSummary.status === 'scanning'
                ? `Background worker scanning ${auditSummary.scannedCount}/${auditSummary.totalCount} items...`
                : auditSummary.issues.length === 0
                ? `All ${library.length} library items have complete artwork and metadata`
                : `${auditSummary.issues.length} ${
                    auditSummary.issues.length === 1 ? 'item needs' : 'items need'
                  } artwork or metadata${
                    auditSummary.autoMatchedArtworkCount > 0
                      ? ` · ${auditSummary.autoMatchedArtworkCount} local covers auto-linked`
                      : ''
                  }`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={auditSummary.status === 'scanning'}
              onClick={onRunAudit}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 disabled:opacity-50 dark:border-white/[0.12] dark:bg-[#23232C] dark:text-[#F5F5F7]"
            >
              {auditSummary.status === 'scanning' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Run Background Scan</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close artwork and metadata inspector"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-black/[0.07] overflow-hidden dark:divide-white/[0.08] md:grid-cols-[270px_minmax(0,1fr)] md:divide-x md:divide-y-0">
          {/* Left Item List */}
          <div className="flex min-h-0 flex-col bg-[#F5F5F7]/50 dark:bg-[#141419]">
            <div className="flex items-center gap-1 border-b border-black/[0.06] p-3 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={() => setFilterMode('issues')}
                aria-pressed={filterMode === 'issues'}
                className={`flex-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  filterMode === 'issues'
                    ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#262630] dark:text-white'
                    : 'text-neutral-500 hover:text-[#1D1D1F] dark:text-neutral-400'
                }`}
              >
                Needs Attention ({auditSummary.issues.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                aria-pressed={filterMode === 'all'}
                className={`flex-1 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-white text-[#1D1D1F] shadow-xs dark:bg-[#262630] dark:text-white'
                    : 'text-neutral-500 hover:text-[#1D1D1F] dark:text-neutral-400'
                }`}
              >
                All ({library.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {listItems.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-2.5 text-[13px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Library looks polished
                  </p>
                  <p className="mt-1 text-[12px] text-neutral-500 dark:text-neutral-400">
                    Every item has artwork and core metadata. Switch to All to edit any item.
                  </p>
                </div>
              ) : (
                listItems.map((item) => {
                  const issue = issueMap.get(item.id);
                  const isSelected = selectedItem?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedId(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors ${
                        isSelected
                          ? 'bg-[#0071E3] text-white'
                          : 'text-[#1D1D1F] hover:bg-black/[0.045] dark:text-[#E5E5EA] dark:hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg">
                        <MediaArtwork
                          src={item.artworkUrl}
                          title={item.title}
                          kind={item.kind}
                          aspect="square"
                          className="h-full w-full"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium">{item.title}</p>
                        <p
                          className={`truncate text-[11px] ${
                            isSelected
                              ? 'text-white/80'
                              : 'text-neutral-500 dark:text-neutral-400'
                          }`}
                        >
                          {issue
                            ? `Missing: ${issue.missingFields
                                .map(formatMissingFieldLabel)
                                .join(' · ')}`
                            : item.kind === 'video'
                            ? `${item.director ?? 'Movie'}${item.year ? ` · ${item.year}` : ''}`
                            : `${item.artist ?? 'Track'}${item.album ? ` · ${item.album}` : ''}`}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Editor Form */}
          <div className="overflow-y-auto p-6">
            {!selectedItem ? (
              <p className="text-[13px] text-neutral-500 dark:text-neutral-400">
                Select a movie or music track on the left to inspect or update its artwork and metadata.
              </p>
            ) : (
              <form onSubmit={handleSave} className="space-y-6">
                {/* Artwork Picker Row */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="w-32 shrink-0 overflow-hidden rounded-xl border border-black/[0.08] dark:border-white/[0.1]">
                    <MediaArtwork
                      src={artworkUrl || undefined}
                      title={title || selectedItem.title}
                      kind={selectedItem.kind}
                      aspect={selectedItem.kind === 'video' ? 'video' : 'square'}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="text-[13px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                        Cover Artwork
                      </p>
                      <p className="text-[12px] text-neutral-500 dark:text-neutral-400">
                        Choose a local image file (never uploaded) or link a trusted HTTPS artwork source.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleLocalImagePicked(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => imageInputRef.current?.click()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                      >
                        <ImagePlus className="h-3.5 w-3.5" />
                        <span>Select Local Image</span>
                      </button>

                      <input
                        ref={sidecarInputRef}
                        type="file"
                        accept=".nfo,.json,.xml"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleSidecarFile(f);
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => sidecarInputRef.current?.click()}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 dark:border-white/[0.12] dark:bg-[#23232C] dark:text-[#F5F5F7]"
                      >
                        <FileCode2 className="h-3.5 w-3.5" />
                        <span>Import .NFO / .JSON</span>
                      </button>

                      {artworkUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setArtworkUrl('');
                            setCropZoom(1);
                            setCropOffsetX(0);
                            setCropOffsetY(0);
                          }}
                          className="h-8 rounded-lg px-2.5 text-[12px] text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
                        >
                          Clear Artwork
                        </button>
                      )}
                    </div>

                    {/* Interactive Manual Artwork Cropper */}
                    {artworkUrl && (
                      <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/70 p-2.5 text-[11px] dark:border-white/[0.09] dark:bg-[#202028] space-y-1.5">
                        <div className="flex items-center justify-between font-medium text-neutral-600 dark:text-neutral-300">
                          <span>Artwork Crop &amp; Framing ({cropZoom.toFixed(1)}×)</span>
                          <button
                            type="button"
                            onClick={() => {
                              const img = new Image();
                              img.crossOrigin = 'anonymous';
                              img.onload = () => {
                                try {
                                  const w = selectedItem.kind === 'video' ? 640 : 480;
                                  const h = selectedItem.kind === 'video' ? 360 : 480;
                                  const c = document.createElement('canvas');
                                  c.width = w;
                                  c.height = h;
                                  const ctx = c.getContext('2d');
                                  if (!ctx) return;
                                  const scale = Math.max(w / img.width, h / img.height) * cropZoom;
                                  const dw = img.width * scale;
                                  const dh = img.height * scale;
                                  const dx = (w - dw) / 2 + (cropOffsetX / 100) * w;
                                  const dy = (h - dh) / 2 + (cropOffsetY / 100) * h;
                                  ctx.drawImage(img, dx, dy, dw, dh);
                                  setArtworkUrl(c.toDataURL('image/jpeg', 0.9));
                                  setCropZoom(1);
                                  setCropOffsetX(0);
                                  setCropOffsetY(0);
                                } catch {
                                  setValidationError('Cross-origin image prevented pixel crop; select a local file to crop.');
                                }
                              };
                              img.src = artworkUrl;
                            }}
                            className="rounded bg-[#0071E3] px-2 py-0.5 text-[10.5px] font-medium text-white"
                          >
                            Apply Crop
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <label className="flex flex-col gap-0.5">
                            Zoom
                            <input
                              type="range"
                              min={1}
                              max={2.4}
                              step={0.1}
                              value={cropZoom}
                              onChange={(e) => setCropZoom(Number(e.target.value))}
                            />
                          </label>
                          <label className="flex flex-col gap-0.5">
                            Pan X
                            <input
                              type="range"
                              min={-40}
                              max={40}
                              step={2}
                              value={cropOffsetX}
                              onChange={(e) => setCropOffsetX(Number(e.target.value))}
                            />
                          </label>
                          <label className="flex flex-col gap-0.5">
                            Pan Y
                            <input
                              type="range"
                              min={-40}
                              max={40}
                              step={2}
                              value={cropOffsetY}
                              onChange={(e) => setCropOffsetY(Number(e.target.value))}
                            />
                          </label>
                        </div>
                      </div>
                    )}

                    {/* Link External HTTPS Cover URL */}
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Link2
                          className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400"
                          aria-hidden="true"
                        />
                        <input
                          type="url"
                          value={artworkLinkInput}
                          onChange={(e) => setArtworkLinkInput(e.target.value)}
                          placeholder="Paste artwork image URL (https://...)"
                          aria-label="Link artwork URL"
                          className="h-8 w-full rounded-lg border border-black/[0.1] bg-white pl-8 pr-3 text-[12px] text-[#1D1D1F] placeholder:text-neutral-400 dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyLinkUrl}
                        disabled={!artworkLinkInput.trim()}
                        className="h-8 rounded-lg border border-black/[0.1] bg-white px-3 text-[12px] font-medium text-[#1D1D1F] hover:bg-neutral-50 disabled:opacity-40 dark:border-white/[0.12] dark:bg-[#23232C] dark:text-[#F5F5F7]"
                      >
                        Apply Link
                      </button>
                    </div>

                    {/* Discovered Local Folder Covers (if any) */}
                    {folderCoverMatches.length > 0 && (
                      <div className="pt-1">
                        <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
                          <Sparkles className="h-3 w-3 text-[#0071E3]" />
                          <span>Found in local folder ({selectedItem.folderPath})</span>
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {folderCoverMatches.map((cand) => (
                            <button
                              key={`${cand.folderPath}/${cand.fileName}`}
                              type="button"
                              onClick={() => setArtworkUrl(cand.url)}
                              className="inline-flex items-center gap-2 rounded-lg border border-black/[0.08] bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#1D1D1F] hover:border-[#0071E3] dark:border-white/[0.1] dark:bg-[#23232C] dark:text-white"
                            >
                              <img
                                src={cand.url}
                                alt={cand.fileName}
                                className="h-5 w-5 rounded object-cover"
                              />
                              <span className="max-w-[140px] truncate">{cand.fileName}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {selectedIssue && (
                  <p className="text-[12px] text-amber-700 dark:text-amber-400">
                    Background worker flagged missing:{' '}
                    {selectedIssue.missingFields.map(formatMissingFieldLabel).join(', ')}.
                  </p>
                )}

                {sidecarStatus && (
                  <p className="text-[12px] text-emerald-600 dark:text-emerald-400">
                    {sidecarStatus}
                  </p>
                )}

                {validationError && (
                  <p role="alert" className="text-[12px] text-red-600 dark:text-red-400">
                    {validationError}
                  </p>
                )}

                {/* Metadata Fields */}
                <div className="grid grid-cols-1 gap-4 border-t border-black/[0.07] pt-5 dark:border-white/[0.08] sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="meta-title"
                      className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                    >
                      Title
                    </label>
                    <input
                      id="meta-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                    />
                  </div>

                  {selectedItem.kind === 'audio' ? (
                    <>
                      <div>
                        <label
                          htmlFor="meta-artist"
                          className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                        >
                          Artist
                        </label>
                        <input
                          id="meta-artist"
                          type="text"
                          value={artist}
                          onChange={(e) => setArtist(e.target.value)}
                          placeholder="e.g. Clara Lindqvist"
                          className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="meta-album"
                          className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                        >
                          Album
                        </label>
                        <input
                          id="meta-album"
                          type="text"
                          value={album}
                          onChange={(e) => setAlbum(e.target.value)}
                          placeholder="e.g. Coastal Drift"
                          className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="meta-director"
                        className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                      >
                        Director
                      </label>
                      <input
                        id="meta-director"
                        type="text"
                        value={director}
                        onChange={(e) => setDirector(e.target.value)}
                        placeholder="e.g. Henrik Solberg"
                        className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="meta-year"
                      className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                    >
                      Year
                    </label>
                    <input
                      id="meta-year"
                      type="number"
                      min={1900}
                      max={2100}
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      placeholder="2026"
                      className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 font-mono-tabular text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="meta-genre"
                      className="block text-[12px] font-medium text-neutral-600 dark:text-neutral-300"
                    >
                      Genre
                    </label>
                    <input
                      id="meta-genre"
                      type="text"
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                      placeholder={selectedItem.kind === 'video' ? 'Documentary' : 'Ambient'}
                      className="mt-1 h-9 w-full rounded-lg border border-black/[0.1] bg-white px-3 text-[13px] text-[#1D1D1F] dark:border-white/[0.12] dark:bg-[#23232C] dark:text-white"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 border-t border-black/[0.07] pt-4 dark:border-white/[0.08]">
                  <p className="truncate text-[11px] text-neutral-400">
                    Source file: {selectedItem.fileName} (read-only)
                  </p>
                  <button
                    type="submit"
                    className="inline-flex h-9 items-center rounded-lg bg-[#0071E3] px-4 text-[13px] font-medium text-white hover:bg-[#0077ED] whitespace-nowrap shrink-0"
                  >
                    Save Metadata
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
