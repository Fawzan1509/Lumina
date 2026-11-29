// Lumina Media Player — smart collections & auto-organize modal
import {
  Accessibility,
  CheckCircle2,
  Eye,
  FolderKanban,
  Headphones,
  Layers,
  Play,
  Plus,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AccessibilityPreferences,
  DeviceAudioProfile,
  DeviceAudioProfileKind,
  LocalCoverCandidate,
  MediaItem,
  SmartCollectionRule,
  SubtitleStyleProfileId,
} from '../types/media';
import {
  buildAutoOrganizeSuggestions,
  evaluateSmartCollection,
  type AutoOrganizeSuggestion,
} from '../utils/organization';

export type OrganizationTabId = 'tags' | 'auto-organize' | 'device-audio' | 'accessibility';

interface OrganizationModalProps {
  open: boolean;
  initialTab?: OrganizationTabId;
  library: MediaItem[];
  coverCandidates: LocalCoverCandidate[];
  customTags: string[];
  smartCollections: SmartCollectionRule[];
  watchedThresholdPct: number;
  activeAudioDeviceKind: DeviceAudioProfileKind;
  autoSwitchAudioProfile: boolean;
  deviceAudioProfiles: Record<DeviceAudioProfileKind, DeviceAudioProfile>;
  accessibility: AccessibilityPreferences;
  onClose: () => void;
  onToggleItemTag: (itemId: string, tag: string) => void;
  onCreateCustomTag: (tag: string) => void;
  onCreateSmartCollection: (rule: Omit<SmartCollectionRule, 'id'>) => void;
  onDeleteSmartCollection: (id: string) => void;
  onPlayCollection: (items: MediaItem[]) => void;
  onApplyAutoOrganize: (approved: AutoOrganizeSuggestion[]) => void;
  onSelectAudioDeviceKind: (kind: DeviceAudioProfileKind) => void;
  onToggleAutoSwitchAudio: (enabled: boolean) => void;
  onSaveCurrentToDeviceProfile: (kind: DeviceAudioProfileKind) => void;
  onUpdateAccessibility: (patch: Partial<AccessibilityPreferences>) => void;
}

export function OrganizationModal({
  open,
  initialTab = 'tags',
  library,
  coverCandidates,
  customTags,
  smartCollections,
  watchedThresholdPct,
  activeAudioDeviceKind,
  autoSwitchAudioProfile,
  deviceAudioProfiles,
  accessibility,
  onClose,
  onToggleItemTag,
  onCreateCustomTag,
  onCreateSmartCollection,
  onDeleteSmartCollection,
  onPlayCollection,
  onApplyAutoOrganize,
  onSelectAudioDeviceKind,
  onToggleAutoSwitchAudio,
  onSaveCurrentToDeviceProfile,
  onUpdateAccessibility,
}: OrganizationModalProps) {
  const [tab, setTab] = useState<OrganizationTabId>(initialTab);
  const [newTagDraft, setNewTagDraft] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<string>(() => library[0]?.id ?? '');
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleTag, setNewRuleTag] = useState('');
  const [newRuleGenre, setNewRuleGenre] = useState('');
  const [newRuleMinPlay, setNewRuleMinPlay] = useState('');
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    () => smartCollections[0]?.id ?? ''
  );

  const suggestions = useMemo(
    () => buildAutoOrganizeSuggestions(library, coverCandidates),
    [library, coverCandidates]
  );
  const [approvedIds, setApprovedIds] = useState<Record<string, boolean>>({});

  if (!open) return null;

  const targetItem = library.find((i) => i.id === selectedItemId) ?? library[0] ?? null;
  const activeCollection =
    smartCollections.find((r) => r.id === selectedCollectionId) ?? smartCollections[0] ?? null;
  const collectionMatches = activeCollection
    ? evaluateSmartCollection(library, activeCollection, watchedThresholdPct)
    : [];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Organization, Tags, Device Audio & Accessibility"
      data-testid="organization-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-black/[0.09] bg-white shadow-2xl dark:border-white/[0.1] dark:bg-[#17171D]">
        {/* Header + Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-black/[0.08] px-6 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-5 w-5 text-[#0071E3]" aria-hidden="true" />
            <h2 className="font-display text-[17px] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              Organization, Audio Profiles &amp; Accessibility
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close organization modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/5 dark:text-neutral-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-black/[0.07] bg-[#F5F5F7]/70 px-6 py-2.5 dark:border-white/[0.08] dark:bg-[#141419]">
          {[
            { id: 'tags', label: 'Tags & Collections', icon: Tag },
            { id: 'auto-organize', label: `Auto-Organize Preview (${suggestions.length})`, icon: Sparkles },
            { id: 'device-audio', label: 'Device Audio Profiles', icon: Headphones },
            { id: 'accessibility', label: 'Accessibility Mode', icon: Accessibility },
          ].map((entry) => {
            const Icon = entry.icon;
            return (
              <button
                key={entry.id}
                type="button"
                data-testid={`org-tab-${entry.id}`}
                onClick={() => setTab(entry.id as OrganizationTabId)}
                className={`inline-flex h-8.5 items-center gap-1.5 rounded-xl px-3 text-[12px] font-medium transition-colors ${
                  tab === entry.id
                    ? 'bg-[#0071E3] text-white'
                    : 'bg-black/[0.05] text-neutral-700 hover:bg-black/[0.1] dark:bg-white/[0.07] dark:text-neutral-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{entry.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-[12.5px]">
          {/* TAB 1: Custom Tags & Smart Collections */}
          {tab === 'tags' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Left: Local Tag Editor */}
              <div className="space-y-3 rounded-2xl border border-black/[0.08] bg-neutral-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <h3 className="font-display text-[14.5px] font-semibold text-[#1D1D1F] dark:text-white">
                  Local Item Tags
                </h3>
                <select
                  aria-label="Select media item to tag"
                  value={targetItem?.id ?? ''}
                  onChange={(e) => setSelectedItemId(e.target.value)}
                  className="h-9 w-full rounded-xl border border-black/[0.1] bg-white px-3 text-[12.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                >
                  {library.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} ({item.kind})
                    </option>
                  ))}
                </select>

                {targetItem && (
                  <div className="flex flex-wrap gap-1.5">
                    {customTags.map((tag) => {
                      const active = (targetItem.tags ?? []).some(
                        (t) => t.toLowerCase() === tag.toLowerCase()
                      );
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => onToggleItemTag(targetItem.id, tag)}
                          data-testid={`toggle-tag-${tag}`}
                          className={`inline-flex h-7.5 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium transition-colors ${
                            active
                              ? 'bg-[#0071E3] text-white'
                              : 'bg-black/[0.06] text-neutral-700 hover:bg-black/[0.12] dark:bg-white/[0.08] dark:text-neutral-200'
                          }`}
                        >
                          <Tag className="h-3 w-3" />
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newTagDraft}
                    onChange={(e) => setNewTagDraft(e.target.value)}
                    placeholder="Create custom tag (e.g. Chill Night)..."
                    data-testid="new-custom-tag-input"
                    className="h-8.5 flex-1 rounded-xl border border-black/[0.1] bg-white px-3 text-[12px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                  />
                  <button
                    type="button"
                    data-testid="create-custom-tag-btn"
                    onClick={() => {
                      const clean = newTagDraft.trim();
                      if (!clean) return;
                      onCreateCustomTag(clean);
                      if (targetItem) onToggleItemTag(targetItem.id, clean);
                      setNewTagDraft('');
                    }}
                    className="inline-flex h-8.5 items-center gap-1 rounded-xl bg-[#0071E3] px-3 font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Tag</span>
                  </button>
                </div>
              </div>

              {/* Right: Smart Collections */}
              <div className="space-y-3 rounded-2xl border border-black/[0.08] bg-neutral-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-[14.5px] font-semibold text-[#1D1D1F] dark:text-white">
                    Smart Collections
                  </h3>
                  <span className="text-[11px] text-neutral-500">100% Local Rules</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {smartCollections.map((sc) => (
                    <div key={sc.id} className="inline-flex items-center">
                      <button
                        type="button"
                        onClick={() => setSelectedCollectionId(sc.id)}
                        className={`h-7.5 rounded-xl px-2.5 text-[11.5px] font-medium ${
                          activeCollection?.id === sc.id
                            ? 'bg-[#1D1D1F] text-white dark:bg-[#0071E3]'
                            : 'bg-black/[0.06] text-neutral-700 dark:bg-white/[0.08] dark:text-neutral-200'
                        }`}
                      >
                        <Layers className="mr-1 inline h-3 w-3" />
                        {sc.name}
                      </button>
                      {!sc.id.startsWith('sc-') && (
                        <button
                          type="button"
                          onClick={() => onDeleteSmartCollection(sc.id)}
                          aria-label={`Delete collection ${sc.name}`}
                          className="ml-1 text-neutral-400 hover:text-red-500"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {activeCollection && (
                  <div className="rounded-xl border border-black/[0.07] bg-white p-3 space-y-2 dark:border-white/[0.08] dark:bg-[#121216]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#1D1D1F] dark:text-white">
                        {activeCollection.name} ({collectionMatches.length})
                      </span>
                      {collectionMatches.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onPlayCollection(collectionMatches);
                            onClose();
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#0071E3] px-2.5 text-[11px] font-medium text-white"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>Play Collection</span>
                        </button>
                      )}
                    </div>
                    {collectionMatches.length === 0 ? (
                      <p className="text-[11.5px] text-neutral-500">No library items match this collection rule yet.</p>
                    ) : (
                      <ul className="max-h-28 space-y-1 overflow-y-auto text-[11.5px]">
                        {collectionMatches.map((m) => (
                          <li key={m.id} className="truncate text-neutral-600 dark:text-neutral-300">
                            • {m.title}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 border-t border-black/[0.07] pt-3 dark:border-white/[0.08]">
                  <input
                    type="text"
                    value={newRuleName}
                    onChange={(e) => setNewRuleName(e.target.value)}
                    placeholder="Collection name *"
                    className="h-8 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[11.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                  />
                  <input
                    type="text"
                    value={newRuleTag}
                    onChange={(e) => setNewRuleTag(e.target.value)}
                    placeholder="Match tag (optional)"
                    className="h-8 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[11.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                  />
                  <input
                    type="text"
                    value={newRuleGenre}
                    onChange={(e) => setNewRuleGenre(e.target.value)}
                    placeholder="Match genre (optional)"
                    className="h-8 rounded-lg border border-black/[0.1] bg-white px-2.5 text-[11.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      min={0}
                      value={newRuleMinPlay}
                      onChange={(e) => setNewRuleMinPlay(e.target.value)}
                      placeholder="Min plays"
                      className="h-8 w-20 rounded-lg border border-black/[0.1] bg-white px-2 text-[11.5px] dark:border-white/[0.12] dark:bg-[#121216] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newRuleName.trim()) return;
                        onCreateSmartCollection({
                          name: newRuleName.trim(),
                          tag: newRuleTag.trim() || undefined,
                          genre: newRuleGenre.trim() || undefined,
                          minPlayCount: Number(newRuleMinPlay) > 0 ? Number(newRuleMinPlay) : undefined,
                        });
                        setNewRuleName('');
                        setNewRuleTag('');
                        setNewRuleGenre('');
                        setNewRuleMinPlay('');
                      }}
                      className="h-8 flex-1 rounded-lg bg-[#0071E3] px-2 text-[11.5px] font-medium text-white"
                    >
                      Save Rule
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Auto-Organize Preview */}
          {tab === 'auto-organize' && (
            <div data-testid="auto-organize-panel" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] px-4 py-3 text-emerald-800 dark:text-emerald-200">
                <span className="flex items-center gap-2 font-medium">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Nothing changes automatically: review proposed local metadata updates below. Original disk files are never renamed, moved, deleted, or uploaded.
                </span>
                {suggestions.length > 0 && (
                  <button
                    type="button"
                    data-testid="auto-organize-apply-btn"
                    onClick={() => {
                      const chosen = suggestions.filter((s) => approvedIds[s.itemId] ?? true);
                      onApplyAutoOrganize(chosen);
                    }}
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-xl bg-[#0071E3] px-3.5 text-[12px] font-medium text-white hover:bg-[#0077ED]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Apply Approved Suggestions</span>
                  </button>
                )}
              </div>

              {suggestions.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-black/[0.12] px-6 py-10 text-center text-neutral-500">
                  Your library titles, genres, TV episodes, and local artwork already look clean.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {suggestions.map((s) => {
                    const checked = approvedIds[s.itemId] ?? true;
                    return (
                      <label
                        key={s.itemId}
                        className="flex items-start gap-3 rounded-xl border border-black/[0.08] bg-neutral-50/70 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setApprovedIds((prev) => ({ ...prev, [s.itemId]: e.target.checked }))
                          }
                          className="mt-1 h-4 w-4 rounded accent-[#0071E3]"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="truncate font-semibold text-[#1D1D1F] dark:text-white">
                            {s.currentTitle}{' '}
                            <span className="font-normal text-neutral-500">({s.fileName})</span>
                          </p>
                          <ul className="space-y-0.5 text-[11.5px] text-[#0071E3] dark:text-[#66B2FF]">
                            {s.reasons.map((r, i) => (
                              <li key={i}>• {r}</li>
                            ))}
                          </ul>
                        </div>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Audio Profiles per Output Device */}
          {tab === 'device-audio' && (
            <div data-testid="device-audio-panel" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-neutral-50/70 p-4 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div>
                  <p className="font-semibold text-[#1D1D1F] dark:text-white">
                    Automatic Device Profile Switching
                  </p>
                  <p className="text-[11.5px] text-neutral-500">
                    Automatically switches EQ, balance, mono, normalization, and visualizer when speakers, headphones, Bluetooth, or HDMI changes.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoSwitchAudioProfile}
                  aria-label="Toggle automatic audio device switching"
                  data-testid="auto-switch-audio-toggle"
                  onClick={() => onToggleAutoSwitchAudio(!autoSwitchAudioProfile)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    autoSwitchAudioProfile ? 'bg-[#0071E3]' : 'bg-neutral-400/50'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                      autoSwitchAudioProfile ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(['speakers', 'headphones', 'bluetooth', 'hdmi'] as DeviceAudioProfileKind[]).map(
                  (kind) => {
                    const prof = deviceAudioProfiles[kind];
                    const isActive = activeAudioDeviceKind === kind;
                    return (
                      <div
                        key={kind}
                        className={`rounded-2xl border p-4 space-y-2.5 ${
                          isActive
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.06]'
                            : 'border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-[14px] font-semibold text-[#1D1D1F] dark:text-white">
                            {prof.label}
                          </span>
                          {isActive && (
                            <span className="rounded-full bg-[#0071E3] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="font-mono-tabular text-[11.5px] text-neutral-500">
                          Vol {Math.round(prof.volume * 100)}% · EQ {prof.equalizer.preset} ·{' '}
                          {prof.audioProcessing.mono ? 'Mono' : 'Stereo'} ·{' '}
                          {prof.audioProcessing.normalization ? 'Norm On' : 'Norm Off'}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectAudioDeviceKind(kind)}
                            data-testid={`select-device-profile-${kind}`}
                            className="h-8 flex-1 rounded-lg bg-[#0071E3] px-2.5 text-[11.5px] font-medium text-white hover:bg-[#0077ED]"
                          >
                            Use Profile
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveCurrentToDeviceProfile(kind)}
                            className="h-8 rounded-lg bg-black/[0.06] px-2.5 text-[11.5px] hover:bg-black/[0.12] dark:bg-white/[0.08]"
                          >
                            Save Current
                          </button>
                        </div>
                      </div>
                    );
                  }
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Accessibility Mode */}
          {tab === 'accessibility' && (
            <div data-testid="accessibility-panel" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {[
                  {
                    key: 'enabled',
                    title: 'Accessibility Mode Master Switch',
                    desc: 'Enables accessible focus outlines, ARIA announcements, and visual aids.',
                  },
                  {
                    key: 'largeControls',
                    title: 'Larger Controls & Typography',
                    desc: 'Scales buttons, sliders, and list typography for effortless clicking.',
                  },
                  {
                    key: 'highContrast',
                    title: 'Strong High-Contrast Borders',
                    desc: 'Boosts borders around interactive controls, inputs, and buttons.',
                  },
                  {
                    key: 'reducedMotion',
                    title: 'Reduced Motion & Zero Transitions',
                    desc: 'Eliminates UI slides, fades, and zoom motion immediately.',
                  },
                  {
                    key: 'enhancedFocusRings',
                    title: 'High-Visibility Keyboard Focus Rings',
                    desc: 'Shows bright gold keyboard focus borders during Tab/Arrow navigation.',
                  },
                ].map((opt) => {
                  const checked = Boolean(
                    accessibility[opt.key as keyof AccessibilityPreferences]
                  );
                  return (
                    <label
                      key={opt.key}
                      className="flex items-start justify-between gap-3 rounded-xl border border-black/[0.08] bg-neutral-50/70 p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]"
                    >
                      <div>
                        <p className="font-semibold text-[#1D1D1F] dark:text-white">
                          {opt.title}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-neutral-500">{opt.desc}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={checked}
                        data-testid={`a11y-toggle-${opt.key}`}
                        onChange={(e) =>
                          onUpdateAccessibility({ [opt.key]: e.target.checked })
                        }
                        className="mt-1 h-4.5 w-4.5 shrink-0 rounded accent-[#0071E3]"
                      />
                    </label>
                  );
                })}
              </div>

              <div className="rounded-xl border border-black/[0.08] bg-neutral-50/70 p-4 space-y-2.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <p className="flex items-center gap-2 font-semibold text-[#1D1D1F] dark:text-white">
                  <Eye className="h-4 w-4 text-[#0071E3]" />
                  Readable Subtitle Profile (Bright Scenes)
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'default', label: 'Standard Appearance' },
                    { id: 'bright-scene', label: 'Bright-Scene Gold + Dark Backing' },
                    { id: 'high-contrast-box', label: 'High-Contrast Large Box (96%)' },
                  ].map((prof) => (
                    <button
                      key={prof.id}
                      type="button"
                      data-testid={`a11y-sub-profile-${prof.id}`}
                      onClick={() =>
                        onUpdateAccessibility({
                          subtitleProfile: prof.id as SubtitleStyleProfileId,
                        })
                      }
                      className={`h-8.5 rounded-xl px-3 text-[12px] font-medium ${
                        accessibility.subtitleProfile === prof.id
                          ? 'bg-[#0071E3] text-white'
                          : 'bg-black/[0.06] text-neutral-700 dark:bg-white/[0.08] dark:text-neutral-200'
                      }`}
                    >
                      {prof.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
