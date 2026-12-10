const STORAGE_PREFIX = 'bangten:settings:v1:';

export const DEFAULT_SETTINGS = {
  bed: {
    sizingMode: 'grid',
    orientation: 'portrait',
    cols: 3,
    rows: 5,
    cellWidthMm: 60,
    cellHeightMm: 52,
    marginMm: 10,
    gapMm: 4,
    showSquad: true,
    showRole: false,
    showUnit: false,
    nameFontFamily: 'condensed',
    subFontFamily: 'Calibri',
    nameFontSizePt: 18,
    subFontSizePt: 14,
    extraFontSizePt: 11,
    uppercaseName: true,
    autoFitName: true,
    borderStyle: 'double',
    cutGuides: false,
    blankCount: 0,
    fillLastPage: false,
  },
  rack595: {
    sizingMode: 'fixed',
    orientation: 'portrait',
    cols: 3,
    rows: 8,
    cellWidthMm: 50,
    cellHeightMm: 30,
    marginMm: 8,
    gapMm: 3,
    showSquad: false,
    showRole: false,
    showUnit: false,
    nameFontFamily: 'condensed',
    subFontFamily: 'Calibri',
    nameFontSizePt: 14,
    subFontSizePt: 11,
    extraFontSizePt: 10,
    uppercaseName: true,
    autoFitName: true,
    borderStyle: 'double',
    cutGuides: false,
    blankCount: 0,
    fillLastPage: false,
  },
};

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function getDefaults(mode) {
  return { ...(mode === 'rack595' ? DEFAULT_SETTINGS.rack595 : DEFAULT_SETTINGS.bed) };
}

/** Load persisted settings for a tag mode, falling back safely to defaults. */
export function loadModeSettings(mode, storage) {
  const defaults = getDefaults(mode);
  const store = resolveStorage(storage);
  if (!store) return defaults;
  try {
    const raw = store.getItem(`${STORAGE_PREFIX}${mode}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return defaults;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

/** Persist settings for a tag mode into storage. */
export function saveModeSettings(mode, settings, storage) {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(`${STORAGE_PREFIX}${mode}`, JSON.stringify(settings));
  } catch {
    // Ignore quota or restricted storage errors.
  }
}

/** Reset a tag mode back to its default preset. */
export function resetModeSettings(mode, storage) {
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.removeItem(`${STORAGE_PREFIX}${mode}`);
    } catch {
      // Ignore storage errors.
    }
  }
  return getDefaults(mode);
}
