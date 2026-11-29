import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getShortcutsByCategory,
  resolveShortcutAction,
} from './keyboardShortcuts';

describe('keyboardShortcuts mapping', () => {
  it('resolves library switching and global navigation shortcuts without active media', () => {
    const ctx = {
      isInputFocused: false,
      hasActiveMedia: false,
      videoOverlayOpen: false,
    };
    assert.equal(resolveShortcutAction({ key: '1' }, ctx), 'switch-movies');
    assert.equal(resolveShortcutAction({ key: '2' }, ctx), 'switch-music');
    assert.equal(resolveShortcutAction({ key: '3' }, ctx), 'switch-playlists');
    assert.equal(resolveShortcutAction({ key: '/' }, ctx), 'focus-search');
    assert.equal(resolveShortcutAction({ key: '?' }, ctx), 'toggle-help');
    assert.equal(resolveShortcutAction({ key: 'F1' }, ctx), 'toggle-help');
    assert.equal(resolveShortcutAction({ key: 'b' }, ctx), 'open-metadata');
    assert.equal(resolveShortcutAction({ key: 'q' }, ctx), 'toggle-queue');
    assert.equal(resolveShortcutAction({ key: ' ', code: 'Space' }, ctx), null);
  });

  it('resolves playback, seeking, volume, and fullscreen shortcuts when media is active', () => {
    const ctx = {
      isInputFocused: false,
      hasActiveMedia: true,
      videoOverlayOpen: true,
    };
    assert.equal(resolveShortcutAction({ key: ' ', code: 'Space' }, ctx), 'play-pause');
    assert.equal(resolveShortcutAction({ key: 'k' }, ctx), 'play-pause');
    assert.equal(resolveShortcutAction({ key: 'ArrowLeft' }, ctx), 'seek-back-5');
    assert.equal(resolveShortcutAction({ key: 'ArrowRight' }, ctx), 'seek-forward-5');
    assert.equal(resolveShortcutAction({ key: 'j' }, ctx), 'seek-back-10');
    assert.equal(resolveShortcutAction({ key: 'l' }, ctx), 'seek-forward-10');
    assert.equal(
      resolveShortcutAction({ key: 'ArrowRight', shiftKey: true }, ctx),
      'seek-forward-30'
    );
    assert.equal(resolveShortcutAction({ key: 'ArrowUp' }, ctx), 'volume-up');
    assert.equal(resolveShortcutAction({ key: 'ArrowDown' }, ctx), 'volume-down');
    assert.equal(resolveShortcutAction({ key: 'm' }, ctx), 'toggle-mute');
    assert.equal(resolveShortcutAction({ key: 'f' }, ctx), 'toggle-fullscreen');
    assert.equal(resolveShortcutAction({ key: 'a' }, ctx), 'toggle-ambient');
  });

  it('ignores non-Escape shortcuts while typing in an input or using Ctrl/Meta', () => {
    const inputCtx = {
      isInputFocused: true,
      hasActiveMedia: true,
      videoOverlayOpen: true,
    };
    assert.equal(resolveShortcutAction({ key: '1' }, inputCtx), null);
    assert.equal(resolveShortcutAction({ key: ' ', code: 'Space' }, inputCtx), null);
    assert.equal(resolveShortcutAction({ key: 'Escape' }, inputCtx), 'escape');

    const normalCtx = {
      isInputFocused: false,
      hasActiveMedia: true,
      videoOverlayOpen: true,
    };
    assert.equal(resolveShortcutAction({ key: '1', ctrlKey: true }, normalCtx), null);
    assert.equal(resolveShortcutAction({ key: 'f', metaKey: true }, normalCtx), null);
  });

  it('groups all four shortcut categories for the Help menu', () => {
    const grouped = getShortcutsByCategory();
    assert.deepEqual(
      grouped.map((g) => g.category),
      ['Playback', 'Libraries', 'Video & Effects', 'Navigation & Help']
    );
    assert.ok(grouped.every((g) => g.items.length >= 3));
  });
});
