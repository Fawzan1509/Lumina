import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateVlcCommand,
  validateVlcEndpoint,
  validateVlcInputTarget,
} from './vlcSecurity';

test('validateVlcEndpoint allows only loopback hosts and valid local ports', () => {
  const ok1 = validateVlcEndpoint('127.0.0.1', 8080);
  assert.equal(ok1.ok, true);
  if (ok1.ok) assert.equal(ok1.value.baseUrl, 'http://127.0.0.1:8080');

  const ok2 = validateVlcEndpoint('localhost', 9090);
  assert.equal(ok2.ok, true);

  // SSRF protection: reject external/metadata hosts
  assert.equal(validateVlcEndpoint('169.254.169.254', 80).ok, false);
  assert.equal(validateVlcEndpoint('example.com', 8080).ok, false);
  assert.equal(validateVlcEndpoint('127.0.0.1', 22).ok, false);
});

test('validateVlcCommand enforces strict VLC command allowlist and numeric bounds', () => {
  assert.equal(validateVlcCommand('pl_play').ok, true);
  assert.equal(validateVlcCommand('pl_empty').ok, true);
  assert.equal(validateVlcCommand('seek', '42').ok, true);
  assert.equal(validateVlcCommand('volume', '256').ok, true);
  assert.equal(validateVlcCommand('rate', '1.5').ok, true);

  // Allowlisted local media loading commands
  const playSample = validateVlcCommand('in_play', undefined, '/samples/solstice-lysefjord.mp4');
  assert.equal(playSample.ok, true);
  const playWin = validateVlcCommand('in_play', undefined, 'C:\\Users\\Alice\\Videos\\clip.mkv');
  assert.equal(playWin.ok, true);
  const playToken = validateVlcCommand('in_enqueue', undefined, 'local-token:abcdef1234567890');
  assert.equal(playToken.ok, true);

  // Reject dangerous or invalid commands/values
  assert.equal(validateVlcCommand('in_play', undefined, 'file:///etc/passwd').ok, false);
  assert.equal(validateVlcCommand('in_play', undefined, 'https://evil.example/video.mp4').ok, false);
  assert.equal(validateVlcCommand('in_play', undefined, 'rtsp://10.0.0.1/stream.mp4').ok, false);
  assert.equal(validateVlcCommand('in_play', undefined, '/samples/../secret.mp4').ok, false);
  assert.equal(validateVlcCommand('in_play', undefined, '').ok, false);
  assert.equal(validateVlcCommand('seek', '10; rm -rf /').ok, false);
  assert.equal(validateVlcCommand('volume', '9999').ok, false);
  assert.equal(validateVlcCommand('rate', '25').ok, false);
  assert.equal(validateVlcCommand('shutdown').ok, false);
});

test('validateVlcInputTarget permits local file URIs and rejects remote hosts or control chars', () => {
  assert.equal(validateVlcInputTarget('file:///home/user/music/song.flac').ok, true);
  assert.equal(validateVlcInputTarget('file://evil.host/share/song.mp3').ok, false);
  assert.equal(validateVlcInputTarget('/home/user/song.mp3\n--evil').ok, false);
  assert.equal(validateVlcInputTarget('relative/path/song.mp3').ok, false);
});
