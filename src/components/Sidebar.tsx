import { memo, useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  BookOpen,
  Columns2,
  Cpu,
  Download,
  Film,
  Headphones,
  HelpCircle,
  ImagePlus,
  ListMusic,
  Monitor,
  Moon,
  Music,
  PanelLeftClose,
  Plus,
  Settings,
  Sun,
  Tag,
  Tv,
  Wifi,
  Wrench,
  X,
} from 'lucide-react';
import type { ActiveSection, LibraryProfile, Playlist, ThemePreference } from '../types/media';
import type { BatterySaverPolicy } from '../utils/batterySaver';

interface SidebarProps {
  activeSection: ActiveSection;
  selectedPlaylistId: string | null;
  playlists: Playlist[];
  movieCount: number;
  tvShowCount?: number;
  musicCount: number;
  spokenCount?: number;
  studyCardCount?: number;
  queueCount: number;
  metadataIssueCount: number;
  isAuditingMetadata: boolean;
  themePreference: ThemePreference;
  batteryPolicy: BatterySaverPolicy;
  isUsingFallbackEngine: boolean;
  mobileOpen: boolean;
  desktopHidden?: boolean;
  profiles?: LibraryProfile[];
  activeProfileId?: string;
  onSelectProfile?: (profileId: string) => void;
  onCloseMobile: () => void;
  onToggleDesktopCollapse?: () => void;
  onSelectSection: (section: ActiveSection) => void;
  onSelectPlaylist: (playlistId: string) => void;
  onCreatePlaylist: () => void;
  onOpenQueue: () => void;
  onOpenMetadataInspector: () => void;
  onOpenLibraryTools?: () => void;
  onOpenOrganization?: () => void;
  onOpenLocalNetwork?: () => void;
  onOpenVideoCompare?: () => void;
  onOpenDiagnostics?: () => void;
  onOpenHomeTheater?: () => void;
  onOpenCompatibility: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts: () => void;
  onChangeTheme: (theme: ThemePreference) => void;
}

export const Sidebar = memo(function Sidebar({
  activeSection,
  selectedPlaylistId,
  playlists,
  movieCount,
  tvShowCount = 0,
  musicCount,
  spokenCount = 0,
  studyCardCount = 0,
  metadataIssueCount,
  isAuditingMetadata,
  themePreference,
  batteryPolicy,
  isUsingFallbackEngine,
  mobileOpen,
  desktopHidden = false,
  profiles,
  activeProfileId,
  onSelectProfile,
  onCloseMobile,
  onToggleDesktopCollapse,
  onSelectSection,
  onSelectPlaylist,
  onCreatePlaylist,
  onOpenMetadataInspector,
  onOpenLibraryTools,
  onOpenOrganization,
  onOpenLocalNetwork,
  onOpenVideoCompare,
  onOpenDiagnostics,
  onOpenHomeTheater,
  onOpenCompatibility,
  onOpenSettings,
  onOpenShortcuts,
  onChangeTheme,
}: SidebarProps) {
  const [winInstaller, setWinInstaller] = useState<{
    available: boolean;
    fileName: string;
    sizeBytes: number;
  } | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.luminaDesktop) return;
    let active = true;
    fetch('/api/desktop/installer-info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.available) {
          setWinInstaller(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const navItemClass = (isActive: boolean) =>
    `group flex w-full items-center justify-between rounded-lg px-2.5 py-[7px] text-[13px] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
      isActive
        ? 'bg-black/[0.065] font-semibold text-[#1D1D1F] dark:bg-white/[0.11] dark:text-white'
        : 'font-medium text-[#3A3A3C] hover:bg-black/[0.04] hover:text-[#1D1D1F] dark:text-[#C7C7CC] dark:hover:bg-white/[0.06] dark:hover:text-white'
    }`;

  const iconClass = (isActive: boolean) =>
    `h-[15px] w-[15px] shrink-0 transition-colors ${
      isActive
        ? 'text-[#0071E3] dark:text-[#4EA4FF]'
        : 'text-neutral-500 group-hover:text-[#1D1D1F] dark:text-neutral-400 dark:group-hover:text-white'
    }`;

  const toolTileClass =
    'group flex items-center gap-1.5 rounded-lg border border-transparent px-2 py-2 text-left text-[12px] font-medium text-[#3A3A3C] transition-colors hover:border-black/[0.06] hover:bg-black/[0.04] hover:text-[#1D1D1F] dark:text-[#C7C7CC] dark:hover:border-white/[0.07] dark:hover:bg-white/[0.06] dark:hover:text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]';

  const navContent = (
    <div className="flex h-full flex-col justify-between px-3 py-3.5 select-none">
      {/* Top Scrollable Area: Brand + Library + Playlists + Workspace */}
      <div className="lumina-scroll flex-1 space-y-5 overflow-y-auto pr-0.5">
        {/* Brand Header + Subtle Inline Profile */}
        <div className="flex items-start justify-between gap-2 px-1.5 pt-0.5">
          <div className="min-w-0 flex items-center gap-2.5">
            <span
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1D1D1F] text-white shadow-2xs dark:bg-[#F5F5F7] dark:text-[#111114]"
              aria-hidden="true"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                <path d="M4.5 3.2L12.6 8L4.5 12.8V3.2Z" fill="currentColor" />
              </svg>
            </span>
            <div className="min-w-0">
              <span className="block font-display text-[15px] font-semibold tracking-tight text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                Lumina
              </span>
              {profiles && profiles.length > 0 && onSelectProfile && (
                <select
                  aria-label="Library Profile"
                  value={activeProfileId || 'default'}
                  onChange={(e) => onSelectProfile(e.target.value)}
                  data-testid="library-profile-select"
                  className="-ml-0.5 mt-0.5 max-w-[132px] cursor-pointer truncate rounded bg-transparent text-[11px] font-medium text-neutral-500 hover:text-[#1D1D1F] focus:outline-none dark:text-neutral-400 dark:hover:text-white"
                >
                  {profiles.map((p) => (
                    <option
                      key={p.id}
                      value={p.id}
                      className="bg-white text-[#1D1D1F] dark:bg-[#1C1C22] dark:text-white"
                    >
                      {p.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Collapse button on desktop / Close button on mobile */}
          {onToggleDesktopCollapse && (
            <button
              type="button"
              onClick={onToggleDesktopCollapse}
              aria-label="Collapse sidebar"
              title="Hide sidebar (Focus Mode)"
              className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:text-neutral-500 dark:hover:bg-white/[0.08] dark:hover:text-white lg:flex"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-black/[0.06] dark:text-neutral-400 dark:hover:bg-white/10 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section 1: Core Media Library */}
        <nav aria-label="Media Libraries" className="space-y-0.5">
          <p className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-neutral-400 dark:text-neutral-500">
            Library
          </p>

          <button
            type="button"
            onClick={() => {
              onSelectSection('movies');
              onCloseMobile();
            }}
            aria-current={activeSection === 'movies' ? 'page' : undefined}
            title="Movies library (Shortcut: 1)"
            className={navItemClass(activeSection === 'movies')}
          >
            <span className="flex items-center gap-2.5">
              <Film className={iconClass(activeSection === 'movies')} strokeWidth={1.85} aria-hidden="true" />
              <span>Movies</span>
            </span>
            <span className="font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
              {movieCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('tv-shows');
              onCloseMobile();
            }}
            aria-current={activeSection === 'tv-shows' ? 'page' : undefined}
            data-testid="sidebar-tv-shows-btn"
            title="TV Shows & Episodes"
            className={navItemClass(activeSection === 'tv-shows')}
          >
            <span className="flex items-center gap-2.5">
              <Tv className={iconClass(activeSection === 'tv-shows')} strokeWidth={1.85} aria-hidden="true" />
              <span>TV Shows</span>
            </span>
            {tvShowCount > 0 && (
              <span className="font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
                {tvShowCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('music');
              onCloseMobile();
            }}
            aria-current={activeSection === 'music' ? 'page' : undefined}
            title="Music library (Shortcut: 2)"
            className={navItemClass(activeSection === 'music')}
          >
            <span className="flex items-center gap-2.5">
              <Music className={iconClass(activeSection === 'music')} strokeWidth={1.85} aria-hidden="true" />
              <span>Music</span>
            </span>
            <span className="font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
              {musicCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('spoken');
              onCloseMobile();
            }}
            aria-current={activeSection === 'spoken' ? 'page' : undefined}
            data-testid="sidebar-spoken-btn"
            title="Podcasts & Audiobooks"
            className={navItemClass(activeSection === 'spoken')}
          >
            <span className="flex items-center gap-2.5">
              <Headphones className={iconClass(activeSection === 'spoken')} strokeWidth={1.85} aria-hidden="true" />
              <span>Podcasts &amp; Books</span>
            </span>
            {spokenCount > 0 && (
              <span className="font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
                {spokenCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectSection('study-list');
              onCloseMobile();
            }}
            aria-current={activeSection === 'study-list' ? 'page' : undefined}
            data-testid="sidebar-study-list-btn"
            title="Language Study List"
            className={navItemClass(activeSection === 'study-list')}
          >
            <span className="flex items-center gap-2.5">
              <BookOpen className={iconClass(activeSection === 'study-list')} strokeWidth={1.85} aria-hidden="true" />
              <span>Study List</span>
            </span>
            {studyCardCount > 0 && (
              <span className="font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
                {studyCardCount}
              </span>
            )}
          </button>
        </nav>

        {/* Section 2: Playlists */}
        <div className="space-y-0.5 border-t border-black/[0.06] pt-4 dark:border-white/[0.07]">
          <div className="flex items-center justify-between px-2.5 pb-1">
            <button
              type="button"
              onClick={() => {
                onSelectSection('playlists');
                onCloseMobile();
              }}
              className="text-[10.5px] font-semibold uppercase tracking-[0.07em] text-neutral-400 transition-colors hover:text-[#1D1D1F] dark:text-neutral-500 dark:hover:text-white"
            >
              Playlists
            </button>
            <button
              type="button"
              onClick={onCreatePlaylist}
              aria-label="Add playlist"
              title="Create new playlist"
              className="flex h-5 w-5 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F] dark:text-neutral-500 dark:hover:bg-white/10 dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {playlists.length === 0 ? (
            <p className="px-2.5 py-1 text-[12px] text-neutral-400 dark:text-neutral-500">
              No playlists yet
            </p>
          ) : (
            playlists.map((pl) => {
              const isActive =
                activeSection === 'playlists' && selectedPlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onSelectPlaylist(pl.id);
                    onCloseMobile();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={navItemClass(isActive)}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    {pl.kind === 'movies' ? (
                      <Film className={iconClass(isActive)} strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                      <ListMusic className={iconClass(isActive)} strokeWidth={1.8} aria-hidden="true" />
                    )}
                    <span className="truncate">{pl.name}</span>
                  </span>
                  <span className="ml-2 shrink-0 font-mono-tabular text-[11.5px] text-neutral-400 dark:text-neutral-500">
                    {pl.itemIds.length}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Section 3: Compact 2-Column Workspace Tools */}
        <div className="border-t border-black/[0.06] pt-4 dark:border-white/[0.07]">
          <p className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-neutral-400 dark:text-neutral-500">
            Workspace
          </p>
          <div className="grid grid-cols-2 gap-1">
            {onOpenHomeTheater && (
              <button
                type="button"
                onClick={() => {
                  onOpenHomeTheater();
                  onCloseMobile();
                }}
                data-testid="sidebar-home-theater-btn"
                title="10-foot Home Theater TV layout"
                className={toolTileClass}
              >
                <Monitor className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">TV Mode</span>
              </button>
            )}

            {onOpenVideoCompare && (
              <button
                type="button"
                onClick={() => {
                  onOpenVideoCompare();
                  onCloseMobile();
                }}
                data-testid="sidebar-video-compare-btn"
                title="Compare two local video versions side by side"
                className={toolTileClass}
              >
                <Columns2 className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Compare</span>
              </button>
            )}

            {onOpenLocalNetwork && (
              <button
                type="button"
                onClick={() => {
                  onOpenLocalNetwork();
                  onCloseMobile();
                }}
                data-testid="sidebar-local-network-btn"
                title="Offline Party Queue, Local Remote & Cast to TV"
                className={toolTileClass}
              >
                <Wifi className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Network</span>
              </button>
            )}

            {onOpenOrganization && (
              <button
                type="button"
                onClick={() => {
                  onOpenOrganization();
                  onCloseMobile();
                }}
                data-testid="sidebar-organization-btn"
                title="Tags, Smart Collections, Audio Profiles & Accessibility"
                className={toolTileClass}
              >
                <Tag className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Organize</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onOpenMetadataInspector();
                onCloseMobile();
              }}
              title="Artwork & Metadata Scanner (Shortcut: B)"
              className={`${toolTileClass} justify-between`}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <ImagePlus className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Artwork</span>
              </span>
              <span
                data-testid="metadata-issue-count"
                className={`font-mono-tabular text-[11px] ${
                  metadataIssueCount > 0
                    ? 'font-semibold text-[#0071E3] dark:text-[#66B2FF]'
                    : 'text-neutral-400 dark:text-neutral-500'
                }`}
              >
                {isAuditingMetadata ? '…' : metadataIssueCount > 0 ? metadataIssueCount : ''}
              </span>
            </button>

            {onOpenLibraryTools && (
              <button
                type="button"
                onClick={() => {
                  onOpenLibraryTools();
                  onCloseMobile();
                }}
                title="Missing-File Repair, Duplicates, Screenshots & Privacy"
                data-testid="sidebar-library-tools-btn"
                className={toolTileClass}
              >
                <Wrench className="h-3.5 w-3.5 shrink-0 text-neutral-500 dark:text-neutral-400" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Tools</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Footer: Theme Switcher + Compact Settings & Diagnostics Strip */}
      <div className="mt-3 space-y-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.07]">
        {/* Compact 3-way Theme Segmented Control */}
        <div
          role="group"
          aria-label="Theme mode"
          className="grid grid-cols-3 gap-0.5 rounded-lg bg-black/[0.05] p-0.5 dark:bg-white/[0.06]"
        >
          {(
            [
              { id: 'light', label: 'Light', icon: Sun, aria: 'Light theme' },
              { id: 'dark', label: 'Dark', icon: Moon, aria: 'Dark theme' },
              { id: 'system', label: 'Auto', icon: Monitor, aria: 'Follow Windows theme' },
            ] as const
          ).map((opt) => {
            const Icon = opt.icon;
            const active = themePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeTheme(opt.id)}
                aria-label={opt.aria}
                aria-pressed={active}
                title={opt.aria}
                className={`flex h-7 items-center justify-center gap-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] ${
                  active
                    ? 'bg-white text-[#1D1D1F] shadow-2xs dark:bg-[#2A2A34] dark:text-white'
                    : 'text-neutral-500 hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>

        {/* Single Clean Action Row: Preferences + Diagnostics + Compatibility + Shortcuts */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => {
              onOpenSettings();
              onCloseMobile();
            }}
            className="flex h-8 min-w-0 flex-1 items-center justify-between rounded-lg px-2 text-[12.5px] font-medium text-[#3A3A3C] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-[#D1D1D6] dark:hover:bg-white/[0.07] dark:hover:text-white whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Settings className="h-3.5 w-3.5 shrink-0 opacity-75" strokeWidth={1.8} aria-hidden="true" />
              <span className="truncate">Preferences</span>
            </span>
            {batteryPolicy.isActive && (
              <BatteryCharging
                className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                aria-label={`Battery saving: ${batteryPolicy.statusLabel}`}
              />
            )}
          </button>

          {onOpenDiagnostics && (
            <button
              type="button"
              onClick={() => {
                onOpenDiagnostics();
                onCloseMobile();
              }}
              data-testid="sidebar-diagnostics-btn"
              aria-label="System Diagnostics"
              title="System & Playback Diagnostics"
              className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/[0.07] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
            >
              <Activity className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onOpenCompatibility();
              onCloseMobile();
            }}
            aria-label="Media Compatibility & Runtime"
            title={
              isUsingFallbackEngine
                ? 'Media Compatibility (Browser Fallback active)'
                : 'Media Compatibility & Codecs'
            }
            className="relative flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/[0.07] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <Cpu className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              onOpenShortcuts();
              onCloseMobile();
            }}
            aria-label="Keyboard Shortcuts"
            title="Keyboard Shortcuts (?)"
            className="flex h-8 w-7 shrink-0 items-center justify-center rounded-lg text-neutral-500 transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F] dark:text-neutral-400 dark:hover:bg-white/[0.07] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {winInstaller?.available && (
          <a
            href="/api/desktop/download-installer"
            download={winInstaller.fileName}
            title={`Download ${winInstaller.fileName} (${Math.round(winInstaller.sizeBytes / 1024 / 1024)} MB)`}
            className="flex w-full items-center justify-between gap-2 rounded-lg bg-[#0071E3]/[0.09] px-2.5 py-1.5 text-[12px] font-medium text-[#0066CC] transition-colors hover:bg-[#0071E3]/[0.15] dark:bg-[#0A84FF]/[0.16] dark:text-[#66B2FF] dark:hover:bg-[#0A84FF]/[0.24] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3]"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Download className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="truncate">Windows .exe</span>
            </span>
            <span className="shrink-0 font-mono-tabular text-[10.5px] opacity-80">
              {Math.round(winInstaller.sizeBytes / 1024 / 1024)} MB
            </span>
          </a>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Sleek Persistent Desktop Sidebar (hides cleanly in Focus Mode) */}
      {!desktopHidden && (
        <aside
          aria-label="Primary Navigation"
          data-testid="desktop-sidebar"
          className="hidden h-full w-[248px] shrink-0 border-r border-black/[0.07] bg-[#F5F5F7] dark:border-white/[0.07] dark:bg-[#151519] lg:block"
        >
          {navContent}
        </aside>
      )}

      {/* Compact / Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[248px] border-r border-black/[0.08] bg-[#F5F5F7] shadow-2xl dark:border-white/[0.08] dark:bg-[#151519]">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
});
