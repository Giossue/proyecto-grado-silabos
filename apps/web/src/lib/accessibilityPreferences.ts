export const STORAGE_KEY = 'silabos:accesibilidad';
export const MIN_FONT_SCALE = 0.8;
export const MAX_FONT_SCALE = 1.5;
export const DEFAULT_FONT_SCALE = 1.15;
export const FONT_SCALE_STEP = 0.05;
export const THEME_CYCLE = ['default', 'deuteranopia', 'protanopia', 'tritanopia', 'high-contrast'] as const;

export type AccessibilityTheme = (typeof THEME_CYCLE)[number];
export type AccessibilitySettings = {
    fontScale: number;
    theme: AccessibilityTheme;
    readingMode: boolean;
    textSpacing: boolean;
    reduceEffects: boolean;
    speech: boolean;
};

export const DEFAULT_SETTINGS: AccessibilitySettings = {
    fontScale: DEFAULT_FONT_SCALE,
    theme: 'default',
    readingMode: false,
    textSpacing: false,
    reduceEffects: false,
    speech: false,
};

const LEGACY_FONT_SCALES: Record<string, number> = { '100': 1, '115': 1.2, '130': 1.3, '150': 1.5 };

export const clampFontScale = (value: number): number =>
    Math.round(Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, value)) / FONT_SCALE_STEP) / (1 / FONT_SCALE_STEP);

export const parseSettings = (raw: string | null): AccessibilitySettings => {
    let saved: Record<string, unknown> = {};
    try {
        const value: unknown = JSON.parse(raw ?? 'null');
        if (value && typeof value === 'object') saved = value as Record<string, unknown>;
    } catch {
        return DEFAULT_SETTINGS;
    }
    const flag = (key: string, legacyKey?: string): boolean => {
        if (typeof saved[key] === 'boolean') return saved[key];
        return legacyKey !== undefined && saved[legacyKey] === true;
    };
    const legacyTheme: AccessibilityTheme = saved.highContrast === true ? 'high-contrast' : 'default';

    return {
        fontScale: typeof saved.fontScale === 'number' && Number.isFinite(saved.fontScale)
            ? clampFontScale(saved.fontScale)
            : (typeof saved.textSize === 'number' || typeof saved.textSize === 'string') && Object.hasOwn(LEGACY_FONT_SCALES, saved.textSize)
                ? LEGACY_FONT_SCALES[String(saved.textSize)]!
                : DEFAULT_FONT_SCALE,
        theme: THEME_CYCLE.includes(saved.theme as AccessibilityTheme) ? (saved.theme as AccessibilityTheme) : legacyTheme,
        readingMode: flag('readingMode', 'dyslexia'),
        textSpacing: flag('textSpacing', 'dyslexia'),
        reduceEffects: flag('reduceEffects', 'noMotion'),
        speech: flag('speech'),
    };
};
