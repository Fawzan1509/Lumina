import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PACKAGED_CSP_HEADER,
  assertValidIpcSender,
  isAllowedExternalUrl,
  isTrustedAppSenderUrl,
} from './security';

test('isTrustedAppSenderUrl permits packaged file:// and dev localhost:3000 only', () => {
  assert.equal(isTrustedAppSenderUrl('file:///C:/Program%20Files/Lumina/dist/index.html', false), true);
  assert.equal(isTrustedAppSenderUrl('http://127.0.0.1:3000/', true), true);
  assert.equal(isTrustedAppSenderUrl('http://127.0.0.1:3000/', false), false);
  assert.equal(isTrustedAppSenderUrl('https://evil.example.com/', true), false);
  assert.equal(isTrustedAppSenderUrl('javascript:alert(1)', false), false);
});

test('isAllowedExternalUrl restricts external navigation strictly to trusted HTTPS hosts', () => {
  assert.equal(
    isAllowedExternalUrl('https://images.videolan.org/security/sb-vlc3024.html'),
    true
  );
  assert.equal(
    isAllowedExternalUrl('https://www.electronjs.org/docs/latest/tutorial/security/'),
    true
  );
  assert.equal(isAllowedExternalUrl('http://www.videolan.org/'), false);
  assert.equal(isAllowedExternalUrl('https://untrusted.example.org/payload'), false);
  assert.equal(isAllowedExternalUrl('file:///C:/Windows/System32/calc.exe'), false);
});

test('assertValidIpcSender blocks untrusted sender frames', () => {
  assert.doesNotThrow(() =>
    assertValidIpcSender({ url: 'file:///C:/App/index.html' } as never, false)
  );
  assert.throws(() =>
    assertValidIpcSender({ url: 'https://attacker.example/exploit.html' } as never, false)
  );
});

test('PACKAGED_CSP_HEADER disallows unsafe-eval, remote scripts, and object embeds', () => {
  assert.match(PACKAGED_CSP_HEADER, /script-src 'self'/);
  assert.match(PACKAGED_CSP_HEADER, /object-src 'none'/);
  assert.doesNotMatch(PACKAGED_CSP_HEADER, /unsafe-eval/);
});
