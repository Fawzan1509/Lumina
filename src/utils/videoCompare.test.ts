// Lumina Media Player — videoCompare unit tests
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCompareDriftCorrection,
  evaluateCompareResourcePolicy,
} from './videoCompare';

test('evaluateCompareResourcePolicy disables dual decoding during Battery Saver and on low-resource hosts', () => {
  const bs = evaluateCompareResourcePolicy({
    batterySaverActive: true,
    hardwareConcurrency: 12,
    deviceMemoryGb: 16,
  });
  assert.equal(bs.allowed, false);
  assert.match(bs.reason || '', /Battery-Saving Mode/i);

  const lowSpec = evaluateCompareResourcePolicy({
    batterySaverActive: false,
    hardwareConcurrency: 2,
    deviceMemoryGb: 2,
  });
  assert.equal(lowSpec.allowed, false);

  const midSpec = evaluateCompareResourcePolicy({
    batterySaverActive: false,
    hardwareConcurrency: 4,
    deviceMemoryGb: 4,
  });
  assert.equal(midSpec.allowed, true);
  assert.equal(midSpec.limitedMode, true);
  assert.equal(midSpec.maxPlaybackRate, 1.25);

  const fullSpec = evaluateCompareResourcePolicy({
    batterySaverActive: false,
    hardwareConcurrency: 8,
    deviceMemoryGb: 16,
  });
  assert.equal(fullSpec.allowed, true);
  assert.equal(fullSpec.limitedMode, false);
});

test('computeCompareDriftCorrection corrects drifted slave video cleanly above threshold', () => {
  assert.equal(computeCompareDriftCorrection(4.0, 4.05, 0.12), null);
  assert.equal(computeCompareDriftCorrection(4.0, 4.35, 0.12), 4.0);
});
