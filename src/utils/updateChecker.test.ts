// Lumina Media Player — updateChecker unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RECOMMENDED_MIN_VLC_VERSION,
  compareSemver,
  evaluateUpdateStatus,
  extractLatestVlcVersionFromHtml,
  parseSemver,
} from './updateChecker';

test('parseSemver and compareSemver handle VLC and Lumina version strings accurately', () => {
  assert.deepEqual(parseSemver('3.0.24 Vetinari'), { major: 3, minor: 0, patch: 24 });
  assert.deepEqual(parseSemver('v1.0.2'), { major: 1, minor: 0, patch: 2 });
  assert.equal(compareSemver('3.0.21', '3.0.24'), -1);
  assert.equal(compareSemver('3.0.24 Vetinari', '3.0.24'), 0);
  assert.equal(compareSemver('3.0.25', '3.0.24'), 1);
  assert.equal(compareSemver('invalid', '3.0.24'), null);
});

test('extractLatestVlcVersionFromHtml parses VideoLAN release index HTML cleanly', () => {
  const sampleHtml = `
    <html><body>
      <a href="../">../</a>
      <a href="3.0.20/">3.0.20/</a>
      <a href="3.0.21/">3.0.21/</a>
      <a href="3.0.24/">3.0.24/</a>
      <a href="3.0.23/">3.0.23/</a>
    </body></html>
  `;
  assert.equal(extractLatestVlcVersionFromHtml(sampleHtml), '3.0.24');
});

test('evaluateUpdateStatus flags security advisory when VLC runtime is older than 3.0.24', () => {
  const outdated = evaluateUpdateStatus({
    appVersion: '1.0.0',
    runtimeInfo: { available: true, source: 'bundled', version: '3.0.21 Vetinari' },
    latestVlcVersion: RECOMMENDED_MIN_VLC_VERSION,
    online: true,
    checkedAt: 1000,
  });
  assert.equal(outdated.vlcSecurityAdvisory, true);
  assert.equal(outdated.vlcUpdateAvailable, true);
  assert.match(outdated.summary, /Security update recommended/i);

  const patched = evaluateUpdateStatus({
    appVersion: '1.0.0',
    runtimeInfo: { available: true, source: 'bundled', version: '3.0.24 Vetinari' },
    latestVlcVersion: '3.0.24',
    online: true,
    checkedAt: 2000,
  });
  assert.equal(patched.vlcSecurityAdvisory, false);
  assert.equal(patched.vlcUpdateAvailable, false);
  assert.match(patched.summary, /Up to date/i);
});
