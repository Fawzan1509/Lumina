import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOptimizedVlcTranscodeString,
  extractLowerExtension,
  getDirectMediaMimeType,
  getPlaybackRouteLabel,
  hasBrowserCodecSupportForDirectVideo,
  shouldPreferDirectGpuFastPath,
} from './playbackRouting';

test('extractLowerExtension handles Windows/POSIX paths and query strings', () => {
  assert.equal(extractLowerExtension('C:\\Movies\\Clip.MP4'), '.mp4');
  assert.equal(extractLowerExtension('/home/user/movie.mkv?t=12'), '.mkv');
  assert.equal(extractLowerExtension('noextension'), '');
});

test('shouldPreferDirectGpuFastPath routes native GPU formats to direct fast-path', () => {
  assert.equal(shouldPreferDirectGpuFastPath('C:\\Videos\\sample.mp4', 'video'), true);
  assert.equal(shouldPreferDirectGpuFastPath('clip.webm', 'video'), true);
  assert.equal(shouldPreferDirectGpuFastPath('track.flac', 'audio'), true);
  assert.equal(shouldPreferDirectGpuFastPath('song.mp3', 'audio'), true);
  assert.equal(shouldPreferDirectGpuFastPath('audio.m4a', 'audio'), true);
});

test('shouldPreferDirectGpuFastPath routes VLC-only formats to native libVLC', () => {
  assert.equal(shouldPreferDirectGpuFastPath('movie.mkv', 'video'), false);
  assert.equal(shouldPreferDirectGpuFastPath('clip.avi', 'video'), false);
  assert.equal(shouldPreferDirectGpuFastPath('camera.mov', 'video'), false);
  assert.equal(shouldPreferDirectGpuFastPath('old.wmv', 'video'), false);
  assert.equal(shouldPreferDirectGpuFastPath('legacy.wma', 'audio'), false);
  assert.equal(shouldPreferDirectGpuFastPath('studio.aiff', 'audio'), false);
});

test('shouldPreferDirectGpuFastPath respects forceLibVlc fallback flag', () => {
  assert.equal(shouldPreferDirectGpuFastPath('ac3-inside.mp4', 'video', true), false);
});

test('hasBrowserCodecSupportForDirectVideo routes MP4 away from stock Electron when H.264 is unsupported', () => {
  const stockElectronCanPlay = () => '';
  const chromeCanPlay = (mime: string) => (mime.includes('avc1') ? 'probably' : '');
  assert.equal(hasBrowserCodecSupportForDirectVideo('movie.mp4', 'video', stockElectronCanPlay), false);
  assert.equal(hasBrowserCodecSupportForDirectVideo('movie.m4v', 'video', stockElectronCanPlay), false);
  assert.equal(hasBrowserCodecSupportForDirectVideo('clip.webm', 'video', stockElectronCanPlay), true);
  assert.equal(hasBrowserCodecSupportForDirectVideo('movie.mp4', 'video', chromeCanPlay), true);
  assert.equal(hasBrowserCodecSupportForDirectVideo('song.mp3', 'audio', stockElectronCanPlay), true);
});

test('getDirectMediaMimeType maps common media containers accurately', () => {
  assert.equal(getDirectMediaMimeType('film.mp4'), 'video/mp4');
  assert.equal(getDirectMediaMimeType('clip.webm'), 'video/webm');
  assert.equal(getDirectMediaMimeType('album.flac'), 'audio/flac');
  assert.equal(getDirectMediaMimeType('podcast.mp3'), 'audio/mpeg');
});

test('buildOptimizedVlcTranscodeString enables multi-threading and caps resolution cleanly', () => {
  const normal = buildOptimizedVlcTranscodeString({ batterySaving: false });
  assert.ok(normal.includes('threads=0'));
  assert.ok(normal.includes('fps=30'));
  assert.ok(normal.includes('maxwidth=1600'));

  const eco = buildOptimizedVlcTranscodeString({ batterySaving: true });
  assert.ok(eco.includes('threads=0'));
  assert.ok(eco.includes('fps=20'));
  assert.ok(eco.includes('maxwidth=1280'));
});

test('getPlaybackRouteLabel returns clear labels', () => {
  assert.equal(getPlaybackRouteLabel('direct-gpu'), 'Embedded Native (GPU Direct)');
  assert.equal(getPlaybackRouteLabel('native-libvlc'), 'Embedded Native libVLC');
  assert.equal(
    getPlaybackRouteLabel('browser-fallback'),
    'Embedded Browser Fallback (Limited Formats)'
  );
});
