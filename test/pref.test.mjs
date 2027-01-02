import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PREFS,
  FONT_WEIGHT_OPTIONS,
  PREF_STORAGE_KEY,
  STORAGE_KEY_ANTI_IDLE_RESET,
  getActiveFontWeight,
  getDefaultFontSize,
  getDefaultPrefs,
  normalizeFontWeight,
  parseDefaultPlugins,
  parseDefaultPrefs,
  readValuesWithDefault,
  writeValues,
  updatePrefs,
  updatePref,
} from '../src/js/pref.js';

class MockLocalStorage {
  constructor() {
    this.store = {};
  }
  getItem(key) {
    return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
  }
  setItem(key, value) {
    this.store[key] = String(value);
  }
  removeItem(key) {
    delete this.store[key];
  }
  clear() {
    this.store = {};
  }
}

test('getDefaultPrefs returns default preferences with cloned termSize', () => {
  const prefs = getDefaultPrefs();
  assert.equal(prefs.enableMediaPreviewer, true);
  assert.equal(prefs.fontSize, 24);
  assert.equal(prefs.smoothAnsiArt, true);
  assert.equal(prefs.termSizeMode, 'fixed-term-size');
  assert.deepEqual(prefs.termSize, { cols: 80, rows: 24 });

  // Mutating the returned termSize must not mutate DEFAULT_PREFS
  prefs.termSize.cols = 132;
  assert.equal(DEFAULT_PREFS.termSize.cols, 80);
});

test('readValuesWithDefault returns defaults when localStorage is empty or unavailable', () => {
  const originalWindow = globalThis.window;
  try {
    // 1. window is undefined
    delete globalThis.window;
    assert.deepEqual(readValuesWithDefault(), getDefaultPrefs());

    // 2. window exists but localStorage is empty
    globalThis.window = { localStorage: new MockLocalStorage() };
    assert.deepEqual(readValuesWithDefault(), getDefaultPrefs());
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault merges saved values with defaults', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          fontSize: 28,
          enableMouseBrowsing: true,
          antiIdleTime: 60,
        },
      })
    );

    const prefs = readValuesWithDefault();
    assert.equal(prefs.fontSize, 28);
    assert.equal(prefs.enableMouseBrowsing, true);
    assert.equal(prefs.antiIdleTime, 60);
    // Unchanged keys keep default values
    assert.equal(prefs.enableMediaPreviewer, DEFAULT_PREFS.enableMediaPreviewer);
    assert.deepEqual(prefs.termSize, DEFAULT_PREFS.termSize);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault preserves partial termSize configuration', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          termSize: { cols: 120 },
        },
      })
    );

    const prefs = readValuesWithDefault();
    assert.equal(prefs.termSize.cols, 120);
    assert.equal(prefs.termSize.rows, 24); // default preserved
  } finally {
    globalThis.window = originalWindow;
  }
});


test('readValuesWithDefault migrates legacy max-font-size to fixed-term-size and resets invalid fontSize 999', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    // Case 1: max-font-size with 999 resets to fixed-term-size and default fontSize
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          fontSize: 999,
          maxFontSize: 999,
          termSizeMode: 'max-font-size',
        },
      })
    );
    let prefs = readValuesWithDefault();
    assert.equal(prefs.termSizeMode, 'fixed-term-size');
    assert.equal(prefs.fontSize, 24);
    assert.equal(prefs.maxFontSize, undefined);

    // Case 2: max-font-size always migrates to fixed-term-size cleanly
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          fontSize: 36,
          maxFontSize: 36,
          termSizeMode: 'max-font-size',
        },
      })
    );
    prefs = readValuesWithDefault();
    assert.equal(prefs.termSizeMode, 'fixed-term-size');
    assert.equal(prefs.fontSize, 36);
    assert.equal(prefs.maxFontSize, undefined);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault gracefully recovers from corrupted JSON in localStorage', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    mockStorage.setItem(PREF_STORAGE_KEY, 'invalid-json{{{');
    const prefs = readValuesWithDefault();
    assert.deepEqual(prefs, getDefaultPrefs());
  } finally {
    globalThis.window = originalWindow;
  }
});

test('writeValues serializes values object into localStorage', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    const customValues = { fontSize: 30, lineWrap: 80 };
    const returned = writeValues(customValues);
    assert.equal(returned, customValues);

    const raw = mockStorage.getItem(PREF_STORAGE_KEY);
    assert.ok(raw);
    const parsed = JSON.parse(raw);
    assert.deepEqual(parsed.values, customValues);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('updatePrefs patches existing preferences and preserves other keys', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    writeValues({ fontSize: 20, enableFpsMeter: false });

    const updated = updatePrefs({ enableFpsMeter: true, copyOnSelect: true });
    assert.deepEqual(updated, {
      fontSize: 20,
      enableFpsMeter: true,
      copyOnSelect: true,
    });

    const parsed = JSON.parse(mockStorage.getItem(PREF_STORAGE_KEY));
    assert.deepEqual(parsed.values, {
      fontSize: 20,
      enableFpsMeter: true,
      copyOnSelect: true,
    });
  } finally {
    globalThis.window = originalWindow;
  }
});

test('updatePref patches a single preference key', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    writeValues({ antiIdleTime: 0 });
    updatePref('antiIdleTime', 120);

    const parsed = JSON.parse(mockStorage.getItem(PREF_STORAGE_KEY));
    assert.equal(parsed.values.antiIdleTime, 120);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('enableBell defaults to always and preserves string values', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    // 1. Default value
    const defaultPrefs = readValuesWithDefault();
    assert.equal(defaultPrefs.enableBell, 'always');

    // 2. Explicit string values preserved
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({ values: { enableBell: 'background' } })
    );
    assert.equal(readValuesWithDefault().enableBell, 'background');

    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({ values: { enableBell: 'off' } })
    );
    assert.equal(readValuesWithDefault().enableBell, 'off');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('parseDefaultPlugins parses JSON dictionary and +plugin/-plugin string formats', () => {
  // 1. JSON string format with snake_case IDs and enablePascalCase keys
  assert.deepEqual(
    parseDefaultPlugins('{"easy_reading":true,"mouse_browsing":false,"enableTouchDebugHUD":true}'),
    {
      enableEasyReading: true,
      enableMouseBrowsing: false,
      enableTouchDebugHUD: true,
    }
  );

  // 2. Comma-separated string format (+plugin, -plugin, !plugin, plugin)
  assert.deepEqual(
    parseDefaultPlugins('+easy_reading, -media_previewer, !auto_wrap, fps_meter'),
    {
      enableEasyReading: true,
      enableMediaPreviewer: false,
      enableAutoWrap: false,
      enableFpsMeter: true,
    }
  );

  // 3. Unknown plugin keys are ignored safely
  assert.deepEqual(
    parseDefaultPlugins('{"unknown_plugin":true,"easy_reading":true}'),
    {
      enableEasyReading: true,
    }
  );
});

test('getDefaultPrefs applies process.env.DEFAULT_PLUGINS overrides while preserving user saved prefs', () => {
  const originalEnv = process.env.DEFAULT_PLUGINS;
  const originalWindow = globalThis.window;
  try {
    process.env.DEFAULT_PLUGINS = '{"easy_reading":true,"media_previewer":false,"virtual_keyboard":true}';

    const defaults = getDefaultPrefs();
    assert.equal(defaults.enableEasyReading, true);
    assert.equal(defaults.enableMediaPreviewer, false);
    assert.equal(defaults.enableVirtualKeyboard, true);
    // Unmentioned plugins retain built-in default
    assert.equal(defaults.enableLoginAssist, DEFAULT_PREFS.enableLoginAssist);

    // User's localStorage preferences still override site DEFAULT_PLUGINS
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          enableEasyReading: false,
          enableMediaPreviewer: true,
        },
      })
    );

    const effective = readValuesWithDefault();
    assert.equal(effective.enableEasyReading, false);
    assert.equal(effective.enableMediaPreviewer, true);
    assert.equal(effective.enableVirtualKeyboard, true);
  } finally {
    if (originalEnv === undefined) {
      delete process.env.DEFAULT_PLUGINS;
    } else {
      process.env.DEFAULT_PLUGINS = originalEnv;
    }
    globalThis.window = originalWindow;
  }
});

test('parseDefaultPrefs and getDefaultPrefs apply site-specific DEFAULT_PREFS', () => {
  assert.deepEqual(parseDefaultPrefs(''), {});
  assert.deepEqual(parseDefaultPrefs('invalid-json'), {});
  assert.deepEqual(parseDefaultPrefs('{"termSizeMode":"fixed-font-size","fontSize":28}'), {
    termSizeMode: 'fixed-font-size',
    fontSize: 28,
  });

  const originalEnv = process.env.DEFAULT_PREFS;
  try {
    process.env.DEFAULT_PREFS = JSON.stringify({
      termSizeMode: 'fixed-font-size',
      fontSize: 30,
      termSize: { cols: 100 },
    });
    const defaults = getDefaultPrefs();
    assert.equal(defaults.termSizeMode, 'fixed-font-size');
    assert.equal(defaults.fontSize, 30);
    assert.deepEqual(defaults.termSize, { cols: 100, rows: 24 });

    // Legacy max-font-size in DEFAULT_PREFS migrates directly to fixed-term-size
    process.env.DEFAULT_PREFS = JSON.stringify({
      termSizeMode: 'max-font-size',
      maxFontSize: 28,
    });
    const migrated = getDefaultPrefs();
    assert.equal(migrated.termSizeMode, 'fixed-term-size');
    assert.equal(migrated.maxFontSize, undefined);
  } finally {
    if (originalEnv === undefined) {
      delete process.env.DEFAULT_PREFS;
    } else {
      process.env.DEFAULT_PREFS = originalEnv;
    }
  }
});

test('readValuesWithDefault migrates legacy useMouseBrowsing preference key', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          useMouseBrowsing: true,
        },
      })
    );

    const prefs = readValuesWithDefault();
    assert.equal(prefs.enableMouseBrowsing, true);
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault and DEFAULT_PLUGINS migrate legacy enableAutoLogin and auto_login keys', () => {
  const originalWindow = globalThis.window;
  const originalEnv = process.env.DEFAULT_PLUGINS;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          enableAutoLogin: false,
        },
      })
    );

    const prefs = readValuesWithDefault();
    assert.equal(prefs.enableLoginAssist, false, 'readValuesWithDefault must migrate legacy enableAutoLogin to enableLoginAssist');

    // Also test DEFAULT_PLUGINS with legacy "auto_login" ID
    mockStorage.clear();
    process.env.DEFAULT_PLUGINS = '-auto_login';
    const defaults = getDefaultPrefs();
    assert.equal(defaults.enableLoginAssist, false, 'DEFAULT_PLUGINS "-auto_login" must disable enableLoginAssist');
  } finally {
    if (originalEnv === undefined) {
      delete process.env.DEFAULT_PLUGINS;
    } else {
      process.env.DEFAULT_PLUGINS = originalEnv;
    }
    globalThis.window = originalWindow;
  }
});

test('getDefaultFontSize and getDefaultPrefs calculate dual orientation defaults (fontSize for landscape, fontSizePortrait for portrait)', () => {
  const originalWindow = globalThis.window;
  const origUA = Object.getOwnPropertyDescriptor(globalThis.navigator, 'userAgent');
  const setUA = (ua) => {
    Object.defineProperty(globalThis.navigator, 'userAgent', {
      value: ua,
      configurable: true,
    });
  };
  try {
    setUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)');

    // 1. Desktop large window (1280x800) -> landscape 24, portrait 19
    globalThis.window = { innerWidth: 1280, innerHeight: 800 };
    assert.equal(getDefaultFontSize(), 24);
    assert.equal(getDefaultFontSize(false), 24);
    assert.equal(getDefaultFontSize(true), 19);
    assert.equal(getDefaultPrefs().fontSize, 24);
    assert.equal(getDefaultPrefs().fontSizePortrait, 19);

    // 2. Mobile portrait screen (390x844) -> current 9, landscape default 16, portrait default 9
    globalThis.window = { innerWidth: 390, innerHeight: 844 };
    assert.equal(getDefaultFontSize(), 9);
    assert.equal(getDefaultPrefs().fontSize, 16);
    assert.equal(getDefaultPrefs().fontSizePortrait, 9);

    // 3. Mobile landscape screen (844x390) -> current 16, landscape default 16, portrait default 9
    globalThis.window = { innerWidth: 844, innerHeight: 390 };
    assert.equal(getDefaultFontSize(), 16);
    assert.equal(getDefaultPrefs().fontSize, 16);
    assert.equal(getDefaultPrefs().fontSizePortrait, 9);

    // 4. Legacy single-fontSize profile migration on mobile screen
    const mockStorage = new MockLocalStorage();
    globalThis.window = { innerWidth: 390, innerHeight: 844, localStorage: mockStorage };
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          fontSize: 24,
        },
      })
    );
    const mobilePrefs = readValuesWithDefault();
    assert.equal(mobilePrefs.fontSize, 16, 'Legacy hardcoded 24 on mobile must migrate landscape fontSize to 16');
    assert.equal(mobilePrefs.fontSizePortrait, 9, 'Legacy profile must populate fontSizePortrait to 9');
  } finally {
    globalThis.window = originalWindow;
    if (origUA) {
      Object.defineProperty(globalThis.navigator, 'userAgent', origUA);
    }
  }
});

test('TermView applyTermSizeMode switches between fontSizePortrait and fontSize when viewport orientation changes', () => {
  const termViewSrc = fs.readFileSync(path.resolve('src/js/term_view.js'), 'utf-8');
  const applyMatch = termViewSrc.match(/applyTermSizeMode\(values, \{ isMobile = false, onResizeTerm \} = \{\}\) \{[\s\S]*?\n  \}/);
  const calcTermMatch = termViewSrc.match(/calcTermSizeFromFont\(fontSizePx\) \{[\s\S]*?\n  \}/);
  assert.ok(applyMatch, 'applyTermSizeMode must exist in TermView');

  let lastResizedFont = null;
  const mockView = {
    buf: {
      cols: 80,
      rows: 24,
      site: { clampTermSize: (cols, rows) => ({ cols, rows }) },
    },
    termWidth: 0,
    termHeight: 0,
    innerBounds: { width: 390, height: 844 },
    lineHeight: 1.0,
    getWindowInnerBounds() {
      return this.innerBounds;
    },
    fixedResize(fontSizePx) {
      lastResizedFont = fontSizePx;
    },
    fontResize() {},
    redraw() {},
    setTransFix() {},
  };

  mockView.calcTermSizeFromFont = new Function(
    'fontSizePx',
    calcTermMatch[0].replace(/^calcTermSizeFromFont\(fontSizePx\)\s*\{/, '').replace(/\}$/, '')
  ).bind(mockView);
  mockView.applyTermSizeMode = new Function(
    'DEFAULT_PREFS',
    `return function ${applyMatch[0]}`
  )(DEFAULT_PREFS).bind(mockView);

  const prefs = {
    termSizeMode: 'fixed-term-size',
    fontSize: 16,
    fontSizePortrait: 10,
  };

  // 1. Portrait viewport (390x844) -> uses fontSizePortrait (10px)
  mockView.innerBounds = { width: 390, height: 844 };
  mockView.applyTermSizeMode(prefs, { isMobile: true });
  assert.equal(lastResizedFont, 10);

  // 2. Rotate to Landscape viewport (844x390) -> resizer switches to fontSize (16px)
  mockView.innerBounds = { width: 844, height: 390 };
  mockView.resizer();
  assert.equal(lastResizedFont, 16);

  // 3. Rotate back to Portrait viewport (390x844) -> resizer switches back to fontSizePortrait (10px)
  mockView.innerBounds = { width: 390, height: 844 };
  mockView.resizer();
  assert.equal(lastResizedFont, 10);
});

test('TermView fontResize scales beyond 24px in fixed-term-size mode on large viewports', () => {
  const termViewSrc = fs.readFileSync(path.resolve('src/js/term_view.js'), 'utf-8');
  const fontResizeMatch = termViewSrc.match(/fontResize\(\) \{[\s\S]*?\n  \}/);
  assert.ok(fontResizeMatch, 'fontResize must exist in TermView');

  let lastResizedFont = null;
  const mockView = {
    buf: { cols: 80, rows: 24 },
    termWidth: 0,
    termHeight: 0,
    innerBounds: { width: 1920, height: 1080 },
    lineHeight: 1.0,
    chw: 12,
    chh: 24,
    fixedResize(fontSizePx) {
      lastResizedFont = fontSizePx;
    },
  };

  mockView.fontResize = new Function(
    fontResizeMatch[0].replace(/^fontResize\(\)\s*\{/, '').replace(/\}$/, '')
  ).bind(mockView);

  mockView.fontResize();
  assert.equal(lastResizedFont, 44, 'fontResize on 1920x1080 must scale to 44px and not be capped at 24px');
});

test('DEFAULT_PREFS and getDefaultPrefs have enableAntiIdle set to true by default', () => {
  assert.equal(DEFAULT_PREFS.enableAntiIdle, true);
  assert.equal(getDefaultPrefs().enableAntiIdle, true);
});

test('readValuesWithDefault performs one-time reset to enabled when enableAntiIdle was saved as false', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    // Simulating an existing user who previously saved preferences with the old default (enableAntiIdle: false)
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          fontSize: 20,
          enableAntiIdle: false,
          antiIdleTime: 180,
        },
      })
    );

    assert.equal(mockStorage.getItem(STORAGE_KEY_ANTI_IDLE_RESET), null);

    const prefs = readValuesWithDefault();
    assert.equal(prefs.enableAntiIdle, true, 'enableAntiIdle should be reset to true');
    assert.equal(prefs.fontSize, 20, 'other preferences must be preserved');
    assert.equal(prefs.antiIdleTime, 180);

    // Verify stored preference in localStorage was updated
    const saved = JSON.parse(mockStorage.getItem(PREF_STORAGE_KEY));
    assert.equal(saved.values.enableAntiIdle, true, 'stored preference in localStorage must be updated to true');

    // Verify reset flag was recorded
    assert.equal(mockStorage.getItem(STORAGE_KEY_ANTI_IDLE_RESET), '1');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault preserves enableAntiIdle false if one-time reset was already completed', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    // Migration already ran in the past
    mockStorage.setItem(STORAGE_KEY_ANTI_IDLE_RESET, '1');

    // User explicitly disabled anti-idle after reset
    mockStorage.setItem(
      PREF_STORAGE_KEY,
      JSON.stringify({
        values: {
          enableAntiIdle: false,
        },
      })
    );

    const prefs = readValuesWithDefault();
    assert.equal(prefs.enableAntiIdle, false, 'explicitly disabled enableAntiIdle should be preserved post-reset');

    const saved = JSON.parse(mockStorage.getItem(PREF_STORAGE_KEY));
    assert.equal(saved.values.enableAntiIdle, false, 'localStorage must not be altered');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('writeValues and updatePrefs record one-time reset completion flag', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    writeValues({ fontSize: 24, enableAntiIdle: false });
    assert.equal(mockStorage.getItem(STORAGE_KEY_ANTI_IDLE_RESET), '1');

    mockStorage.removeItem(STORAGE_KEY_ANTI_IDLE_RESET);
    updatePrefs({ enableAntiIdle: false });
    assert.equal(mockStorage.getItem(STORAGE_KEY_ANTI_IDLE_RESET), '1');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('readValuesWithDefault keeps saved fonts and only replaces SymMingLiu', () => {
  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    updatePrefs({ fontFace: "MingLiu,SymMingLiu,'PingFang TC',monospace" });
    const before = mockStorage.getItem(PREF_STORAGE_KEY);
    for (let i = 0; i < 2; i++) {
      const prefs = readValuesWithDefault();
      assert.equal(prefs.fontFace, "MingLiu, 'PieTTY TWBBS Symbols', 'PingFang TC', monospace");
      assert.equal(prefs.fontCjk, 'MingLiu');
      assert.equal(prefs.fontSymbol, 'PieTTY TWBBS Symbols');
    }
    assert.equal(mockStorage.getItem(PREF_STORAGE_KEY), before, 'reading must not rewrite saved fonts');

    // SymMingLiu listed first also drew the ASCII, which the symbol font cannot.
    updatePrefs({ fontFace: "SymMingLiu, 'Heiti TC', monospace" });
    assert.equal(readValuesWithDefault().fontAscii, 'PieTTY BBS Mono');

    writeValues({ ...readValuesWithDefault(), fontCjk: 'MingLiu', fontAscii: '', fontSymbol: 'none' });
    const reloaded = readValuesWithDefault();
    assert.equal(reloaded.fontCjk, 'MingLiu');
    assert.equal(reloaded.fontAscii, '');
    assert.equal(reloaded.fontSymbol, 'none');
  } finally {
    globalThis.window = originalWindow;
  }
});

test('getActiveFontWeight uses a separate weight on mobile', () => {
  const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const originalWindow = globalThis.window;
  const setUa = (userAgent) =>
    Object.defineProperty(globalThis, 'navigator', { value: { userAgent }, configurable: true });
  try {
    globalThis.window = { localStorage: new MockLocalStorage() };
    updatePrefs({ fontWeight: 300 });
    setUa('Mozilla/5.0 (Windows NT 10.0)');
    assert.equal(getActiveFontWeight(readValuesWithDefault()), 300);
    setUa('Mozilla/5.0 (iPhone)');
    assert.equal(getActiveFontWeight(readValuesWithDefault()), 400);
    updatePrefs({ fontWeightMobile: 600 });
    assert.equal(getActiveFontWeight(readValuesWithDefault()), 600);
  } finally {
    globalThis.window = originalWindow;
    if (originalNavigator) Object.defineProperty(globalThis, 'navigator', originalNavigator);
    else delete globalThis.navigator;
  }
});

test('normalizeFontWeight and readValuesWithDefault handle 200/300/400/600 weights', () => {
  assert.deepEqual(FONT_WEIGHT_OPTIONS, [200, 300, 400, 600]);
  assert.equal(DEFAULT_PREFS.fontWeight, 300);
  assert.equal(normalizeFontWeight(200), 200);
  assert.equal(normalizeFontWeight(300), 300);
  assert.equal(normalizeFontWeight('300'), 300);
  assert.equal(normalizeFontWeight(400), 400);
  assert.equal(normalizeFontWeight(600), 600);
  assert.equal(normalizeFontWeight(500), 300);
  assert.equal(normalizeFontWeight(700), 300);
  assert.equal(normalizeFontWeight('bold'), 300);
  assert.equal(normalizeFontWeight(undefined), 300);

  const originalWindow = globalThis.window;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };

    assert.equal(readValuesWithDefault().fontWeight, 300);

    updatePrefs({ fontWeight: 400 });
    assert.equal(readValuesWithDefault().fontWeight, 400);

    updatePrefs({ fontWeight: 999 });
    assert.equal(readValuesWithDefault().fontWeight, 300);

    // Explicit 3-slot fonts persist and sync combined fontFace
    updatePrefs({ fontCjk: 'Heiti TC', fontAscii: 'Menlo', fontSymbol: 'Sarasa TWBBS' });
    const slotted = readValuesWithDefault();
    assert.equal(slotted.fontCjk, 'Heiti TC');
    assert.equal(slotted.fontAscii, 'Menlo');
    assert.equal(slotted.fontSymbol, 'PieTTY TWBBS Symbols');
    assert.equal(slotted.fontFace.includes('Menlo'), true);
    assert.equal(slotted.fontFace.includes('Heiti TC'), true);

    // Legacy explicit SymMingLiu slots fall back to PieTTY BBS Mono
    updatePrefs({ fontAscii: 'SymMingLiu', fontSymbol: 'SymMingLiu' });
    const symFallback = readValuesWithDefault();
    assert.equal(symFallback.fontAscii, 'PieTTY BBS Mono');
    assert.equal(symFallback.fontSymbol, 'PieTTY TWBBS Symbols');
    assert.ok(symFallback.fontFace.includes('PieTTY BBS Mono'));
  } finally {
    globalThis.window = originalWindow;
  }
});

// Issue #66: a ReferenceError in here was swallowed, so saved fonts never reached the view.
test('App.onPrefChange applies every saved font preference to the view', () => {
  const src = fs.readFileSync(new URL('../src/js/app.js', import.meta.url), 'utf-8');
  const body = src.match(/\n  onPrefChange\(name, value\) \{[\s\S]*?\n  \}\n/)?.[0];
  assert.ok(body, 'onPrefChange must exist');
  const errors = [];
  const { onPrefChange } = new Function(
    'getActiveFontWeight',
    'console',
    `return { ${body.trim()} };`
  )((prefs) => prefs.fontWeight, { error: (...args) => errors.push(args) });

  const slots = {};
  const saved = { fontCjk: 'MingLiu', fontAscii: 'Consolas', fontSymbol: 'none' };
  const app = {
    emit() {},
    prefValues: saved,
    view: { setFontSlots: (patch) => Object.assign(slots, patch), redraw() {} },
  };
  for (const [name, value] of Object.entries(saved)) onPrefChange.call(app, name, value);
  assert.deepEqual(errors, []);
  assert.deepEqual(slots, saved);
});

test('readValuesWithDefault shows defaults for fonts this device lacks without rewriting storage', () => {
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  try {
    const mockStorage = new MockLocalStorage();
    globalThis.window = { localStorage: mockStorage };
    // Every font measures the same as the generic fallbacks: nothing is installed.
    globalThis.document = {
      createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 1 }) }) }),
    };
    // The default before 2026-12-30, stored by closing the settings dialog once.
    updatePrefs({ fontFace: "MingLiu,SymMingLiu,'Noto Sans Mono CJK TC','PingFang TC',monospace" });
    const before = mockStorage.getItem(PREF_STORAGE_KEY);
    const prefs = readValuesWithDefault();
    assert.equal(prefs.fontCjk, DEFAULT_PREFS.fontCjk);
    assert.equal(prefs.fontAscii, DEFAULT_PREFS.fontAscii);
    assert.equal(prefs.fontSymbol, DEFAULT_PREFS.fontSymbol);
    assert.ok(prefs.fontFace.startsWith("'PieTTY BBS Mono'"));
    assert.equal(mockStorage.getItem(PREF_STORAGE_KEY), before);
  } finally {
    globalThis.window = originalWindow;
    if (originalDocument === undefined) delete globalThis.document;
    else globalThis.document = originalDocument;
  }
});
