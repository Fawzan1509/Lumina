export type ShortcutCategory = 'Playback' | 'Libraries' | 'Video & Effects' | 'Navigation & Help';

export interface ShortcutDefinition {
  id: string;
  category: ShortcutCategory;
  keys: string;
  description: string;
  /** Short key badge shown in menus/tooltips */
  shortKey?: string;
}

export const KEYBOARD_SHORTCUTS: ShortcutDefinition[] = [
  // Playback
  {
    id: 'play-pause',
    category: 'Playback',
    keys: 'Space / K',
    description: 'Play or pause current media',
    shortKey: 'Space',
  },
  {
    id: 'seek-small',
    category: 'Playback',
    keys: 'Left / Right',
    description: 'Seek backward or forward 5 seconds',
  },
  {
    id: 'seek-medium',
    category: 'Playback',
    keys: 'J / L',
    description: 'Seek backward or forward 10 seconds',
  },
  {
    id: 'seek-large',
    category: 'Playback',
    keys: 'Shift + Left / Right',
    description: 'Seek backward or forward 30 seconds',
  },
  {
    id: 'volume',
    category: 'Playback',
    keys: 'Up / Down',
    description: 'Volume up or down (+5% / -5%)',
  },
  {
    id: 'mute',
    category: 'Playback',
    keys: 'M',
    description: 'Mute or unmute audio',
  },
  {
    id: 'speed',
    category: 'Playback',
    keys: '[ / ]',
    description: 'Decrease or increase playback speed',
  },

  // Libraries
  {
    id: 'switch-movies',
    category: 'Libraries',
    keys: '1',
    description: 'Switch to Movies library',
    shortKey: '1',
  },
  {
    id: 'switch-music',
    category: 'Libraries',
    keys: '2',
    description: 'Switch to Music library',
    shortKey: '2',
  },
  {
    id: 'switch-playlists',
    category: 'Libraries',
    keys: '3',
    description: 'Switch to Playlists view',
    shortKey: '3',
  },
  {
    id: 'focus-search',
    category: 'Libraries',
    keys: '/',
    description: 'Focus active library search bar',
  },

  // Video & Effects
  {
    id: 'fullscreen',
    category: 'Video & Effects',
    keys: 'F',
    description: 'Toggle fullscreen (Player or Window mode)',
  },
  {
    id: 'subtitle-delay',
    category: 'Video & Effects',
    keys: 'G / H',
    description: 'Adjust subtitle delay (-0.1s / +0.1s)',
  },
  {
    id: 'ambient-light',
    category: 'Video & Effects',
    keys: 'A',
    description: 'Toggle ambient-light surround glow',
  },

  // Navigation & Help
  {
    id: 'toggle-queue',
    category: 'Navigation & Help',
    keys: 'Q',
    description: 'Toggle Up Next playback queue',
  },
  {
    id: 'open-metadata',
    category: 'Navigation & Help',
    keys: 'B',
    description: 'Open Artwork & Metadata scanner',
  },
  {
    id: 'open-help',
    category: 'Navigation & Help',
    keys: '? / F1',
    description: 'Open Help & Keyboard Shortcuts',
  },
  {
    id: 'escape',
    category: 'Navigation & Help',
    keys: 'Esc',
    description: 'Exit fullscreen, close active dialog, or return to library',
  },
];

export type ShortcutAction =
  | 'escape'
  | 'toggle-help'
  | 'toggle-queue'
  | 'open-metadata'
  | 'switch-movies'
  | 'switch-music'
  | 'switch-playlists'
  | 'focus-search'
  | 'play-pause'
  | 'seek-back-5'
  | 'seek-forward-5'
  | 'seek-back-10'
  | 'seek-forward-10'
  | 'seek-back-30'
  | 'seek-forward-30'
  | 'volume-up'
  | 'volume-down'
  | 'toggle-mute'
  | 'speed-down'
  | 'speed-up'
  | 'subtitle-delay-minus'
  | 'subtitle-delay-plus'
  | 'toggle-ambient'
  | 'toggle-fullscreen'
  | null;

export interface KeyEventLike {
  key: string;
  code?: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

export function resolveShortcutAction(
  e: KeyEventLike,
  context: {
    isInputFocused: boolean;
    hasActiveMedia: boolean;
    videoOverlayOpen: boolean;
  }
): ShortcutAction {
  if (e.key === 'Escape') return 'escape';
  if (context.isInputFocused) return null;

  // Ignore browser/OS accelerator combos except Shift or Alt+1/2/3
  if (e.ctrlKey || e.metaKey) return null;

  if (e.key === '?' || e.key === 'F1' || (e.shiftKey && e.key === '/')) {
    return 'toggle-help';
  }

  const lower = e.key.toLowerCase();

  if (e.key === '1' && (!e.shiftKey || e.altKey)) return 'switch-movies';
  if (e.key === '2' && (!e.shiftKey || e.altKey)) return 'switch-music';
  if (e.key === '3' && (!e.shiftKey || e.altKey)) return 'switch-playlists';
  if (e.key === '/' && !e.shiftKey) return 'focus-search';
  if (lower === 'q') return 'toggle-queue';
  if (lower === 'b') return 'open-metadata';

  if (!context.hasActiveMedia) return null;

  if (e.code === 'Space' || e.key === ' ' || lower === 'k') return 'play-pause';
  if (e.key === 'ArrowRight') return e.shiftKey ? 'seek-forward-30' : 'seek-forward-5';
  if (e.key === 'ArrowLeft') return e.shiftKey ? 'seek-back-30' : 'seek-back-5';
  if (lower === 'l') return 'seek-forward-10';
  if (lower === 'j') return 'seek-back-10';
  if (e.key === 'ArrowUp') return 'volume-up';
  if (e.key === 'ArrowDown') return 'volume-down';
  if (lower === 'm') return 'toggle-mute';
  if (e.key === '[') return 'speed-down';
  if (e.key === ']') return 'speed-up';

  if (context.videoOverlayOpen) {
    if (lower === 'g') return 'subtitle-delay-minus';
    if (lower === 'h') return 'subtitle-delay-plus';
    if (lower === 'a') return 'toggle-ambient';
    if (lower === 'f') return 'toggle-fullscreen';
  }

  return null;
}

export function getShortcutsByCategory(): {
  category: ShortcutCategory;
  items: ShortcutDefinition[];
}[] {
  const order: ShortcutCategory[] = [
    'Playback',
    'Libraries',
    'Video & Effects',
    'Navigation & Help',
  ];
  return order.map((category) => ({
    category,
    items: KEYBOARD_SHORTCUTS.filter((s) => s.category === category),
  }));
}
