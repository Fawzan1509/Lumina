import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveFullscreenLabel,
  getFullscreenModeLabel,
  resolveFullscreenTrigger,
  resolveVideoPlayerEscape,
} from './fullscreenMode';

test('resolveFullscreenTrigger enters Player fullscreen when preference is player', () => {
  const res = resolveFullscreenTrigger({
    preference: 'player',
    activeFullscreen: 'none',
    isExternalVlc: false,
    supportsWindowFullscreen: true,
  });
  assert.deepEqual(res, { action: 'enter', kind: 'player' });
});

test('resolveFullscreenTrigger enters Window fullscreen in Electron when preference is window', () => {
  const res = resolveFullscreenTrigger({
    preference: 'window',
    activeFullscreen: 'none',
    isExternalVlc: false,
    supportsWindowFullscreen: true,
  });
  assert.deepEqual(res, { action: 'enter', kind: 'window' });
});

test('resolveFullscreenTrigger falls back cleanly to player fullscreen when Window fullscreen is unavailable (browser preview)', () => {
  const res = resolveFullscreenTrigger({
    preference: 'window',
    activeFullscreen: 'none',
    isExternalVlc: false,
    supportsWindowFullscreen: false,
  });
  assert.deepEqual(res, { action: 'enter', kind: 'player' });
});

test('resolveFullscreenTrigger opens chooser prompt when preference is ask', () => {
  const res = resolveFullscreenTrigger({
    preference: 'ask',
    activeFullscreen: 'none',
    isExternalVlc: false,
    supportsWindowFullscreen: true,
  });
  assert.deepEqual(res, { action: 'prompt' });
});

test('resolveFullscreenTrigger exits whichever fullscreen mode is currently active', () => {
  assert.deepEqual(
    resolveFullscreenTrigger({
      preference: 'ask',
      activeFullscreen: 'window',
      isExternalVlc: false,
      supportsWindowFullscreen: true,
    }),
    { action: 'exit', kind: 'window' }
  );

  assert.deepEqual(
    resolveFullscreenTrigger({
      preference: 'window',
      activeFullscreen: 'player',
      isExternalVlc: false,
      supportsWindowFullscreen: true,
    }),
    { action: 'exit', kind: 'player' }
  );
});

test('resolveFullscreenTrigger reports unavailable for external VLC playback', () => {
  const res = resolveFullscreenTrigger({
    preference: 'window',
    activeFullscreen: 'none',
    isExternalVlc: true,
    supportsWindowFullscreen: true,
  });
  assert.equal(res.action, 'unavailable');
});

test('resolveVideoPlayerEscape exits either fullscreen mode before closing player', () => {
  assert.equal(
    resolveVideoPlayerEscape({
      fullscreenChooserOpen: true,
      hasOpenPopover: false,
      activeFullscreen: 'none',
    }),
    'close-chooser'
  );
  assert.equal(
    resolveVideoPlayerEscape({
      fullscreenChooserOpen: false,
      hasOpenPopover: true,
      activeFullscreen: 'window',
    }),
    'close-popover'
  );
  assert.equal(
    resolveVideoPlayerEscape({
      fullscreenChooserOpen: false,
      hasOpenPopover: false,
      activeFullscreen: 'window',
    }),
    'exit-fullscreen'
  );
  assert.equal(
    resolveVideoPlayerEscape({
      fullscreenChooserOpen: false,
      hasOpenPopover: false,
      activeFullscreen: 'player',
    }),
    'exit-fullscreen'
  );
  assert.equal(
    resolveVideoPlayerEscape({
      fullscreenChooserOpen: false,
      hasOpenPopover: false,
      activeFullscreen: 'none',
    }),
    'close-player'
  );
});

test('fullscreen labels are readable', () => {
  assert.equal(getFullscreenModeLabel('player'), 'Player Fullscreen');
  assert.equal(getFullscreenModeLabel('window'), 'Window Fullscreen');
  assert.equal(getFullscreenModeLabel('ask'), 'Ask Every Time');
  assert.equal(getActiveFullscreenLabel('window'), 'Window Fullscreen');
});
