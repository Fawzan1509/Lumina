import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BATTERY_SAVER_PREFS,
  DEFAULT_WINDOWS_POWER_STATUS,
  resolveBatterySaverPolicy,
  setBatterySaverControlMode,
  toggleBatterySaverQuick,
} from './batterySaver';
import type { BatterySaverPreferences, WindowsPowerStatus } from '../types/media';

test('manual mode off ignores Windows battery saver activation', () => {
  const prefs: BatterySaverPreferences = {
    ...DEFAULT_BATTERY_SAVER_PREFS,
    controlMode: 'manual',
    manualEnabled: false,
  };
  const winOn: WindowsPowerStatus = {
    supported: true,
    onBattery: true,
    batterySaverActive: true,
    batteryPercent: 18,
    source: 'win32-power-status',
    lastUpdatedAt: Date.now(),
  };

  const policy = resolveBatterySaverPolicy(prefs, winOn);
  assert.equal(policy.isActive, false);
  assert.equal(policy.statusLabel, 'Off');
  assert.equal(policy.effectiveState, 'off');
  assert.equal(policy.suspendAmbientLight, false);
  assert.equal(policy.suspendVisualizer, false);
  assert.equal(policy.playbackStatusIntervalMs, 250);
});

test('manual mode on activates power optimizations even when plugged into AC', () => {
  const prefs: BatterySaverPreferences = {
    ...DEFAULT_BATTERY_SAVER_PREFS,
    controlMode: 'manual',
    manualEnabled: true,
  };
  const winAc: WindowsPowerStatus = {
    supported: true,
    onBattery: false,
    batterySaverActive: false,
    batteryPercent: 100,
    source: 'win32-power-status',
    lastUpdatedAt: Date.now(),
  };

  const policy = resolveBatterySaverPolicy(prefs, winAc);
  assert.equal(policy.isActive, true);
  assert.equal(policy.statusLabel, 'On');
  assert.equal(policy.effectiveState, 'on');
  assert.equal(policy.suspendAmbientLight, true);
  assert.equal(policy.suspendVisualizer, true);
  assert.equal(policy.reduceUiAnimations, true);
  assert.equal(policy.pauseBackgroundMetadataScan, true);
  assert.equal(policy.preferHardwareAcceleration, true);
  assert.equal(policy.playbackStatusIntervalMs, 1000);
  assert.equal(policy.maxCanvasFps, 30);
});

test('follow-windows mode enables battery saving when Windows battery saver turns on and restores previous state when turned off', () => {
  const basePrefs: BatterySaverPreferences = {
    ...DEFAULT_BATTERY_SAVER_PREFS,
    controlMode: 'follow-windows',
    manualEnabled: false,
    previousManualEnabled: false,
  };

  const winOff: WindowsPowerStatus = {
    supported: true,
    onBattery: true,
    batterySaverActive: false,
    batteryPercent: 62,
    source: 'win32-power-status',
    lastUpdatedAt: Date.now(),
  };
  const winOn: WindowsPowerStatus = {
    ...winOff,
    batterySaverActive: true,
    batteryPercent: 19,
  };

  // Before Windows battery saver activates
  const before = resolveBatterySaverPolicy(basePrefs, winOff);
  assert.equal(before.isActive, false);
  assert.equal(before.statusLabel, 'Following Windows battery saver');
  assert.equal(before.effectiveState, 'following-windows-standby');

  // While Windows battery saver is active
  const during = resolveBatterySaverPolicy(basePrefs, winOn);
  assert.equal(during.isActive, true);
  assert.equal(during.statusLabel, 'Following Windows battery saver');
  assert.equal(during.effectiveState, 'following-windows-active');
  assert.equal(during.suspendAmbientLight, true);
  assert.equal(during.suspendVisualizer, true);

  // After Windows battery saver turns off -> restores prior off state
  const after = resolveBatterySaverPolicy(basePrefs, winOff);
  assert.equal(after.isActive, false);
  assert.equal(after.effectiveState, 'following-windows-standby');
  assert.equal(after.suspendAmbientLight, false);
});

test('quick toggle switches cleanly into explicit manual mode', () => {
  const winOn: WindowsPowerStatus = {
    ...DEFAULT_WINDOWS_POWER_STATUS,
    supported: true,
    onBattery: true,
    batterySaverActive: true,
  };
  const followPrefs: BatterySaverPreferences = {
    ...DEFAULT_BATTERY_SAVER_PREFS,
    controlMode: 'follow-windows',
    manualEnabled: false,
  };

  // Currently active because Windows battery saver is on -> quick toggle turns it manually OFF
  const toggled = toggleBatterySaverQuick(followPrefs, winOn);
  assert.equal(toggled.controlMode, 'manual');
  assert.equal(toggled.manualEnabled, false);

  const policy = resolveBatterySaverPolicy(toggled, winOn);
  assert.equal(policy.isActive, false);
  assert.equal(policy.statusLabel, 'Off');

  // Switching back to follow-windows resumes following Windows
  const backToFollow = setBatterySaverControlMode(toggled, 'follow-windows');
  assert.equal(backToFollow.controlMode, 'follow-windows');
  assert.equal(resolveBatterySaverPolicy(backToFollow, winOn).isActive, true);
});
