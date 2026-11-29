import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFiniteRange, validateSafeIpcFilePath } from './security';

test('validateSafeIpcFilePath accepts valid Windows/POSIX paths and blocks unsafe URLs, UNC shares, and control bytes', () => {
  assert.deepEqual(validateSafeIpcFilePath('C:\\Movies\\Demo.mkv'), {
    ok: true,
    value: 'C:\\Movies\\Demo.mkv',
  });
  assert.equal(validateSafeIpcFilePath('https://evil.example/payload.exe').ok, false);
  assert.equal(validateSafeIpcFilePath('file:///etc/passwd').ok, false);
  assert.equal(validateSafeIpcFilePath('\\\\192.168.1.50\\share\\movie.mkv').ok, false);
  assert.equal(validateSafeIpcFilePath('C:\\bad\x00path.mp4').ok, false);
  assert.equal(validateSafeIpcFilePath(12345).ok, false);
  assert.equal(validateSafeIpcFilePath(' '.repeat(5000)).ok, false);
});

test('validateFiniteRange clamps numeric IPC bounds and rejects NaN / non-numbers', () => {
  assert.equal(validateFiniteRange(1.5, 0, 2, 'volume'), 1.5);
  assert.equal(validateFiniteRange(99, 0, 2, 'volume'), 2);
  assert.equal(validateFiniteRange(-5, 0, 2, 'volume'), 0);
  assert.throws(() => validateFiniteRange(Number.NaN, 0, 2, 'volume'));
  assert.throws(() => validateFiniteRange('1.0', 0, 2, 'volume'));
});
