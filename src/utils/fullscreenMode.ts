import type {
  ActiveFullscreenKind,
  FullscreenModePreference,
} from '../types/media';

export type FullscreenTriggerOutcome =
  | { action: 'exit'; kind: ActiveFullscreenKind }
  | { action: 'enter'; kind: 'player' | 'window' }
  | { action: 'prompt' }
  | { action: 'unavailable'; reason: string };

/**
 * Resolves what happens when the user triggers fullscreen (via F key,
 * fullscreen button, or double-clicking the video surface).
 */
export function resolveFullscreenTrigger(params: {
  preference: FullscreenModePreference;
  activeFullscreen: ActiveFullscreenKind;
  isExternalVlc: boolean;
  supportsWindowFullscreen: boolean;
}): FullscreenTriggerOutcome {
  const { preference, activeFullscreen, isExternalVlc, supportsWindowFullscreen } = params;

  if (isExternalVlc) {
    return {
      action: 'unavailable',
      reason: 'External VLC controls its own fullscreen window.',
    };
  }

  if (activeFullscreen !== 'none') {
    return { action: 'exit', kind: activeFullscreen };
  }

  if (preference === 'ask') {
    return { action: 'prompt' };
  }

  if (preference === 'window') {
    // In Electron desktop, use BrowserWindow.setFullScreen(true).
    // In standalone web preview without Electron window control, fall back gracefully to player fullscreen.
    return {
      action: 'enter',
      kind: supportsWindowFullscreen ? 'window' : 'player',
    };
  }

  return { action: 'enter', kind: 'player' };
}

/**
 * Determines what Escape should do inside the video player stage:
 * 1. If the "Ask every time" fullscreen chooser is open -> close the chooser.
 * 2. If any popover is open -> close the popover.
 * 3. If in Player Fullscreen or Window Fullscreen -> exit fullscreen cleanly without closing the player.
 * 4. Otherwise -> close the video player overlay back to the library.
 */
export function resolveVideoPlayerEscape(params: {
  fullscreenChooserOpen: boolean;
  hasOpenPopover: boolean;
  activeFullscreen: ActiveFullscreenKind;
}): 'close-chooser' | 'close-popover' | 'exit-fullscreen' | 'close-player' {
  if (params.fullscreenChooserOpen) return 'close-chooser';
  if (params.hasOpenPopover) return 'close-popover';
  if (params.activeFullscreen !== 'none') return 'exit-fullscreen';
  return 'close-player';
}

export function getFullscreenModeLabel(mode: FullscreenModePreference): string {
  switch (mode) {
    case 'window':
      return 'Window Fullscreen';
    case 'ask':
      return 'Ask Every Time';
    default:
      return 'Player Fullscreen';
  }
}

export function getActiveFullscreenLabel(kind: ActiveFullscreenKind): string {
  switch (kind) {
    case 'window':
      return 'Window Fullscreen';
    case 'player':
      return 'Player Fullscreen';
    default:
      return 'Windowed';
  }
}
