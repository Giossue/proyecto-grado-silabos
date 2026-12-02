import { signal, useSignal } from '@/lib/signal';
import { clampFontScale, DEFAULT_SETTINGS, FONT_SCALE_STEP, parseSettings, STORAGE_KEY, THEME_CYCLE, type AccessibilitySettings, type AccessibilityTheme } from '@/lib/accessibilityPreferences';
import { isSpeechSupported, speak, startReading } from '@/lib/speech';
import { accessibilityAnnouncement, accessibilityPanelOpen } from '@/state/accessibilityPanel';

export type { AccessibilitySettings, AccessibilityTheme };

export const ACCESSIBILITY_SHORTCUTS = {
    decreaseText: { code: 'ArrowDown', label: '↓', aria: 'Alt+ArrowDown' },
    increaseText: { code: 'ArrowUp', label: '↑', aria: 'Alt+ArrowUp' },
    cycleTheme: { code: 'KeyC', label: 'C', aria: 'Alt+C' },
    toggleReadingMode: { code: 'KeyM', label: 'M', aria: 'Alt+M' },
    toggleTextSpacing: { code: 'KeyE', label: 'E', aria: 'Alt+E' },
    toggleReduceEffects: { code: 'KeyX', label: 'X', aria: 'Alt+X' },
    toggleSpeech: { code: 'KeyL', label: 'L', aria: 'Alt+L' },
    reset: { code: 'KeyR', label: 'R', aria: 'Alt+R' },
    toggleMenu: { code: 'KeyJ', label: 'J', aria: 'Alt+J' },
} as const;

export type AccessibilityShortcut = keyof typeof ACCESSIBILITY_SHORTCUTS;

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

let systemReducesMotion = false;

const read = (): AccessibilitySettings => {
    try {
        return parseSettings(localStorage.getItem(STORAGE_KEY));
    } catch {
        return DEFAULT_SETTINGS;
    }
};

const toggleAttribute = (name: string, value: string | null): void => {
    if (value === null) document.documentElement.removeAttribute(name);
    else document.documentElement.setAttribute(name, value);
};

export const applyAccessibility = (settings: AccessibilitySettings): void => {
    document.documentElement.style.setProperty('--font-scale', String(settings.fontScale));
    toggleAttribute('data-a11y-theme', settings.theme === 'default' ? null : settings.theme);
    toggleAttribute('data-a11y-reading-mode', settings.readingMode ? 'true' : null);
    toggleAttribute('data-a11y-text-spacing', settings.textSpacing ? 'true' : null);
    toggleAttribute('data-motion', settings.reduceEffects || systemReducesMotion ? 'none' : 'normal');
};

let stopReading: (() => void) | null = null;

const syncReading = (enabled: boolean): void => {
    if (enabled && !stopReading && isSpeechSupported()) stopReading = startReading();
    if (!enabled && stopReading) {
        stopReading();
        stopReading = null;
    }
};

const settings = signal<AccessibilitySettings>(DEFAULT_SETTINGS);

const setSettings = (value: AccessibilitySettings): void => {
    if (JSON.stringify(value) === JSON.stringify(settings.value)) return;
    settings.value = value;
};

let external = false;
let clearing = false;

const withoutSaving = (apply: () => void): void => {
    external = true;
    try {
        apply();
    } finally {
        external = false;
    }
};

settings.subscribe(() => {
    const value = settings.value;
    applyAccessibility(value);
    syncReading(value.speech);
    if (external || clearing) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { return; }
});

const followSystemMotion = (event: MediaQueryListEvent): void => {
    systemReducesMotion = event.matches;
    applyAccessibility(settings.value);
};

const followOtherTabs = (event: StorageEvent): void => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    withoutSaving(() => { setSettings(read()); });
};

let listening = false;

export function initializeAccessibility(): void {
    if (typeof window === 'undefined') return;
    const motion = window.matchMedia?.(REDUCED_MOTION);
    systemReducesMotion = motion?.matches === true;
    setSettings(read());
    applyAccessibility(settings.value);
    syncReading(settings.value.speech);
    if (listening) return;
    listening = true;
    motion?.addEventListener?.('change', followSystemMotion);
    window.addEventListener('storage', followOtherTabs);
    window.addEventListener('keydown', handleShortcut, true);
}

const update = (patch: Partial<AccessibilitySettings>): void => {
    setSettings({ ...settings.value, ...patch });
};

const changeFontScale = (steps: number): void => {
    update({ fontScale: clampFontScale(settings.value.fontScale + steps * FONT_SCALE_STEP) });
};

const toggleSpeech = (): void => {
    const speech = !settings.value.speech;
    if (speech && !isSpeechSupported()) {
        accessibilityAnnouncement.value = 'Este navegador no admite lectura de texto.';
        return;
    }
    update({ speech });
    accessibilityAnnouncement.value = speech ? 'Lectura de texto activada.' : 'Lectura de texto desactivada.';
    if (speech) speak('Lectura de texto activada');
};

const reset = (): void => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* the defaults still apply */ }
    accessibilityAnnouncement.value = '';
    clearing = true;
    try {
        setSettings(DEFAULT_SETTINGS);
    } finally {
        clearing = false;
    }
};

const shortcutActions: Record<AccessibilityShortcut, () => void> = {
    decreaseText: () => changeFontScale(-1),
    increaseText: () => changeFontScale(1),
    cycleTheme: () => update({ theme: THEME_CYCLE[(THEME_CYCLE.indexOf(settings.value.theme) + 1) % THEME_CYCLE.length] }),
    toggleReadingMode: () => update({ readingMode: !settings.value.readingMode }),
    toggleTextSpacing: () => update({ textSpacing: !settings.value.textSpacing }),
    toggleReduceEffects: () => update({ reduceEffects: !settings.value.reduceEffects }),
    toggleSpeech,
    reset,
    toggleMenu: () => { accessibilityPanelOpen.value = !accessibilityPanelOpen.value; },
};

const REPEATABLE: ReadonlySet<AccessibilityShortcut> = new Set(['decreaseText', 'increaseText']);

function handleShortcut(event: KeyboardEvent): void {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest("input, textarea, select, [contenteditable='true']"))) return;
    const action = (Object.keys(ACCESSIBILITY_SHORTCUTS) as AccessibilityShortcut[]).find((key) => ACCESSIBILITY_SHORTCUTS[key].code === event.code);
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat || REPEATABLE.has(action)) shortcutActions[action]();
}

export const accessibilitySettings = {
    get value(): AccessibilitySettings {
        return settings.value;
    },
    update,
    reset,
};

export function useAccessibility() {
    return { settings: useSignal(settings), update, reset, changeFontScale, toggleSpeech };
}
