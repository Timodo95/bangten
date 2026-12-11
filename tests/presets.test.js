import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  loadModeSettings,
  saveModeSettings,
  resetModeSettings,
} from '../src/core/presets.js';

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('provides spec defaults for bed and rack595 modes', () => {
  assert.equal(DEFAULT_SETTINGS.bed.sizingMode, 'fixed');
  assert.equal(DEFAULT_SETTINGS.bed.cellWidthMm, 50);
  assert.equal(DEFAULT_SETTINGS.bed.cellHeightMm, 30);
  assert.equal(DEFAULT_SETTINGS.bed.nameFontSizePt, 18);
  assert.equal(DEFAULT_SETTINGS.bed.subFontSizePt, 14);
  assert.equal(DEFAULT_SETTINGS.bed.showSquad, true);
  assert.equal(DEFAULT_SETTINGS.bed.showRole, false);
  assert.equal(DEFAULT_SETTINGS.bed.showUnit, false);
  assert.equal(DEFAULT_SETTINGS.bed.nameFontFamily, 'condensed');
  assert.equal(DEFAULT_SETTINGS.bed.subFontFamily, 'Calibri');
  assert.equal(DEFAULT_SETTINGS.bed.borderStyle, 'double');

  assert.equal(DEFAULT_SETTINGS.rack595.sizingMode, 'fixed');
  assert.equal(DEFAULT_SETTINGS.rack595.cellWidthMm, 50);
  assert.equal(DEFAULT_SETTINGS.rack595.cellHeightMm, 30);
  assert.equal(DEFAULT_SETTINGS.rack595.nameFontSizePt, 14);
  assert.equal(DEFAULT_SETTINGS.rack595.borderStyle, 'double');
});

test('persists bed and rack595 settings independently', () => {
  const storage = makeMemoryStorage();
  const customBed = { ...DEFAULT_SETTINGS.bed, cols: 2, rows: 4 };
  saveModeSettings('bed', customBed, storage);

  assert.equal(loadModeSettings('bed', storage).cols, 2);
  assert.equal(loadModeSettings('rack595', storage).cellWidthMm, 50);
});

test('merges missing keys and recovers cleanly from corrupt JSON', () => {
  const storage = makeMemoryStorage();
  storage.setItem('bangten:settings:v2:bed', '{bad-json');
  const recovered = loadModeSettings('bed', storage);
  assert.deepEqual(recovered, DEFAULT_SETTINGS.bed);

  storage.setItem('bangten:settings:v2:rack595', JSON.stringify({ cellWidthMm: 60 }));
  const merged = loadModeSettings('rack595', storage);
  assert.equal(merged.cellWidthMm, 60);
  assert.equal(merged.cellHeightMm, 30);
});

test('resetModeSettings restores defaults', () => {
  const storage = makeMemoryStorage();
  saveModeSettings('rack595', { ...DEFAULT_SETTINGS.rack595, cellWidthMm: 60 }, storage);
  const reset = resetModeSettings('rack595', storage);
  assert.equal(reset.cellWidthMm, 50);
  assert.equal(loadModeSettings('rack595', storage).cellWidthMm, 50);
});
