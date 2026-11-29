import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getThemeLabel, resolveTheme } from './themeUtils';

describe('themeUtils', () => {
  it('resolves explicit light and dark preferences regardless of Windows system setting', () => {
    assert.equal(resolveTheme('light', true), 'light');
    assert.equal(resolveTheme('light', false), 'light');
    assert.equal(resolveTheme('dark', false), 'dark');
    assert.equal(resolveTheme('dark', true), 'dark');
  });

  it('follows Windows system preference when set to system', () => {
    assert.equal(resolveTheme('system', true), 'dark');
    assert.equal(resolveTheme('system', false), 'light');
  });

  it('returns clear user-facing labels', () => {
    assert.equal(getThemeLabel('light'), 'Light');
    assert.equal(getThemeLabel('dark'), 'Dark');
    assert.equal(getThemeLabel('system'), 'Follow Windows');
  });
});
