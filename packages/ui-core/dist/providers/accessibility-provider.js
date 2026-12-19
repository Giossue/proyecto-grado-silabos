"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from "react";
import { describeBlock, findReadableBlock, isSpeechSupported, SPEAKING_ATTRIBUTE, speakText, stopSpeech, } from "../components/accessibility-speech.js";
import { PREFERENCES_SCRIPT, readStoredPreferences, writeStoredPreferences, } from "./accessibility-storage.js";
export const MIN_FONT_SCALE = 0.8;
export const MAX_FONT_SCALE = 1.5;
/** Atajos globales: Alt + tecla (Shift no se exige: el SO suele reservar Alt+Shift). */
export const ACCESSIBILITY_SHORTCUTS = {
    decreaseText: { key: "ArrowDown", label: "↓", aria: "Alt+ArrowDown" },
    increaseText: { key: "ArrowUp", label: "↑", aria: "Alt+ArrowUp" },
    cycleTheme: { key: "KeyC", label: "C", aria: "Alt+C" },
    toggleReadingMode: { key: "KeyM", label: "M", aria: "Alt+M" },
    toggleTextSpacing: { key: "KeyE", label: "E", aria: "Alt+E" },
    toggleSpeech: { key: "KeyL", label: "L", aria: "Alt+L" },
    toggleReduceEffects: { key: "KeyX", label: "X", aria: "Alt+X" },
    reset: { key: "KeyR", label: "R", aria: "Alt+R" },
    // J tiene relieve táctil en la mayoría de teclados: fácil de ubicar sin ver.
    toggleMenu: { key: "KeyJ", label: "J", aria: "Alt+J" },
};
const SHORTCUT_BY_CODE = Object.fromEntries(Object.entries(ACCESSIBILITY_SHORTCUTS).map(([action, { key }]) => [
    key,
    action,
]));
const THEME_CYCLE = [
    "default",
    "deuteranopia",
    "protanopia",
    "tritanopia",
    "high-contrast",
];
function clampFontScale(fontScale) {
    const bounded = Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, fontScale));
    return Math.round(bounded * 10) / 10;
}
const DEFAULT_PREFERENCES = {
    fontScale: 1,
    theme: "default",
    readingMode: false,
    textSpacing: false,
    speech: false,
    reduceEffects: false,
};
const AccessibilityContext = React.createContext(null);
function isAccessibilityTheme(value) {
    return THEME_CYCLE.includes(value);
}
function readPreferences() {
    try {
        const value = readStoredPreferences();
        if (!value || typeof value !== "object")
            return DEFAULT_PREFERENCES;
        const saved = value;
        const fontScale = Number(saved.fontScale);
        return {
            fontScale: Number.isFinite(fontScale)
                ? Math.min(MAX_FONT_SCALE, Math.max(MIN_FONT_SCALE, fontScale))
                : DEFAULT_PREFERENCES.fontScale,
            theme: isAccessibilityTheme(saved.theme)
                ? saved.theme
                : DEFAULT_PREFERENCES.theme,
            readingMode: typeof saved.readingMode === "boolean"
                ? saved.readingMode
                : DEFAULT_PREFERENCES.readingMode,
            textSpacing: typeof saved.textSpacing === "boolean"
                ? saved.textSpacing
                : DEFAULT_PREFERENCES.textSpacing,
            speech: typeof saved.speech === "boolean"
                ? saved.speech
                : DEFAULT_PREFERENCES.speech,
            reduceEffects: typeof saved.reduceEffects === "boolean"
                ? saved.reduceEffects
                : DEFAULT_PREFERENCES.reduceEffects,
        };
    }
    catch {
        return DEFAULT_PREFERENCES;
    }
}
/*
 * Script en línea que aplica las preferencias guardadas antes de la primera
 * pintura. En el servidor es ejecutable; en el cliente se marca text/plain
 * (React no ejecuta scripts que crea y avisa en desarrollo), como recomienda
 * la guía «Preventing flash before hydration» de Next.js.
 */
function PreferencesScript() {
    return (_jsx("script", { type: typeof window === "undefined" ? "text/javascript" : "text/plain", suppressHydrationWarning: true, dangerouslySetInnerHTML: { __html: PREFERENCES_SCRIPT } }));
}
export function AccesibilityProvider({ children, cookieDomain = "auto", }) {
    const [preferences, setPreferences] = React.useState(DEFAULT_PREFERENCES);
    const [hydrated, setHydrated] = React.useState(false);
    const [status, setStatus] = React.useState("");
    React.useEffect(() => {
        setPreferences(readPreferences());
        setHydrated(true);
    }, []);
    React.useEffect(() => {
        const root = document.documentElement;
        const originalFontScale = root.style.getPropertyValue("--font-scale");
        const originalFontScalePriority = root.style.getPropertyPriority("--font-scale");
        const originalTheme = root.getAttribute("data-a11y-theme");
        const originalReadingMode = root.getAttribute("data-a11y-reading-mode");
        const originalTextSpacing = root.getAttribute("data-a11y-text-spacing");
        const originalReduceEffects = root.getAttribute("data-a11y-reduce-effects");
        return () => {
            if (originalFontScale) {
                root.style.setProperty("--font-scale", originalFontScale, originalFontScalePriority);
            }
            else {
                root.style.removeProperty("--font-scale");
            }
            if (originalTheme === null)
                root.removeAttribute("data-a11y-theme");
            else
                root.setAttribute("data-a11y-theme", originalTheme);
            if (originalReadingMode === null)
                root.removeAttribute("data-a11y-reading-mode");
            else
                root.setAttribute("data-a11y-reading-mode", originalReadingMode);
            if (originalTextSpacing === null)
                root.removeAttribute("data-a11y-text-spacing");
            else
                root.setAttribute("data-a11y-text-spacing", originalTextSpacing);
            if (originalReduceEffects === null)
                root.removeAttribute("data-a11y-reduce-effects");
            else
                root.setAttribute("data-a11y-reduce-effects", originalReduceEffects);
        };
    }, []);
    React.useEffect(() => {
        // Hasta leer las preferencias guardadas no se toca <html>: el script en
        // línea ya las aplicó y escribir los valores por defecto causaría un parpadeo.
        if (!hydrated)
            return;
        const root = document.documentElement;
        root.style.setProperty("--font-scale", String(preferences.fontScale));
        if (preferences.theme === "default") {
            root.removeAttribute("data-a11y-theme");
        }
        else {
            root.setAttribute("data-a11y-theme", preferences.theme);
        }
        if (preferences.readingMode) {
            root.setAttribute("data-a11y-reading-mode", "true");
        }
        else {
            root.removeAttribute("data-a11y-reading-mode");
        }
        if (preferences.textSpacing) {
            root.setAttribute("data-a11y-text-spacing", "true");
        }
        else {
            root.removeAttribute("data-a11y-text-spacing");
        }
        if (preferences.reduceEffects) {
            root.setAttribute("data-a11y-reduce-effects", "true");
        }
        else {
            root.removeAttribute("data-a11y-reduce-effects");
        }
    }, [hydrated, preferences]);
    React.useEffect(() => {
        if (!hydrated)
            return;
        writeStoredPreferences(preferences, cookieDomain);
    }, [cookieDomain, hydrated, preferences]);
    const setFontScale = React.useCallback((fontScale) => {
        setPreferences((current) => ({
            ...current,
            fontScale: clampFontScale(fontScale),
        }));
    }, []);
    const setTheme = React.useCallback((theme) => {
        setPreferences((current) => ({ ...current, theme }));
    }, []);
    const setReadingMode = React.useCallback((readingMode) => {
        setPreferences((current) => ({ ...current, readingMode }));
    }, []);
    const setTextSpacing = React.useCallback((textSpacing) => {
        setPreferences((current) => ({ ...current, textSpacing }));
    }, []);
    const setReduceEffects = React.useCallback((reduceEffects) => {
        setPreferences((current) => ({ ...current, reduceEffects }));
    }, []);
    const setSpeech = React.useCallback((speech) => {
        if (speech && !isSpeechSupported()) {
            setStatus("Este navegador no admite lectura de texto.");
            return;
        }
        setPreferences((current) => ({ ...current, speech }));
    }, []);
    // Anuncia el cambio solo cuando lo provoca el usuario, no al hidratar.
    const announceSpeechRef = React.useRef(false);
    const toggleSpeech = React.useCallback(() => {
        announceSpeechRef.current = true;
        setPreferences((current) => ({ ...current, speech: !current.speech }));
    }, []);
    React.useEffect(() => {
        if (!hydrated)
            return;
        const announce = announceSpeechRef.current;
        announceSpeechRef.current = false;
        if (!preferences.speech) {
            stopSpeech();
            if (announce)
                setStatus("Lectura de texto desactivada.");
            return;
        }
        if (announce) {
            setStatus("Lectura de texto activada.");
            speakText("Lectura de texto activada");
        }
        let current = null;
        let hoverTimer;
        const clearHighlight = () => {
            current?.removeAttribute(SPEAKING_ATTRIBUTE);
            current = null;
        };
        const read = (block) => {
            if (!block || block === current)
                return;
            const text = describeBlock(block);
            if (!text)
                return;
            clearHighlight();
            current = block;
            block.setAttribute(SPEAKING_ATTRIBUTE, "true");
            speakText(text, () => {
                // cancel() dispara onend/onerror del enunciado anterior: solo limpia el actual.
                if (current === block)
                    clearHighlight();
            });
        };
        const handlePointerOver = (event) => {
            if (event.pointerType === "touch")
                return;
            window.clearTimeout(hoverTimer);
            const block = findReadableBlock(event.target);
            // Pequeña espera: evita leer cada bloque que el puntero cruza de paso.
            hoverTimer = window.setTimeout(() => read(block), 250);
        };
        const handleFocusIn = (event) => {
            window.clearTimeout(hoverTimer);
            read(findReadableBlock(event.target));
        };
        const handleSelection = () => {
            const text = window.getSelection()?.toString().trim();
            if (!text)
                return;
            clearHighlight();
            speakText(text);
        };
        document.addEventListener("pointerover", handlePointerOver);
        document.addEventListener("focusin", handleFocusIn);
        document.addEventListener("mouseup", handleSelection);
        return () => {
            window.clearTimeout(hoverTimer);
            document.removeEventListener("pointerover", handlePointerOver);
            document.removeEventListener("focusin", handleFocusIn);
            document.removeEventListener("mouseup", handleSelection);
            clearHighlight();
            stopSpeech();
        };
    }, [hydrated, preferences.speech]);
    // Solo el primer toolbar montado responde a Alt+J (evita abrir varios menús).
    const menuTogglesRef = React.useRef([]);
    const registerMenuToggle = React.useCallback((toggle) => {
        menuTogglesRef.current.push(toggle);
        return () => {
            menuTogglesRef.current = menuTogglesRef.current.filter((item) => item !== toggle);
        };
    }, []);
    const resetPreferences = React.useCallback(() => {
        setPreferences(DEFAULT_PREFERENCES);
        setStatus("");
    }, []);
    React.useEffect(() => {
        const handleShortcut = (event) => {
            if (!event.altKey || event.ctrlKey || event.metaKey) {
                return;
            }
            const target = event.target;
            if (target instanceof HTMLElement &&
                (target.isContentEditable ||
                    target.closest("input, textarea, select, [contenteditable='true']"))) {
                return;
            }
            // event.code evita que Option (macOS) o AltGr alteren la tecla recibida.
            const action = SHORTCUT_BY_CODE[event.code];
            if (!action)
                return;
            event.preventDefault();
            event.stopPropagation();
            switch (action) {
                case "decreaseText":
                case "increaseText":
                    setPreferences((current) => ({
                        ...current,
                        fontScale: clampFontScale(current.fontScale + (action === "increaseText" ? 0.1 : -0.1)),
                    }));
                    break;
                case "cycleTheme":
                    setPreferences((current) => ({
                        ...current,
                        theme: THEME_CYCLE[(THEME_CYCLE.indexOf(current.theme) + 1) % THEME_CYCLE.length] ?? "default",
                    }));
                    break;
                case "toggleReadingMode":
                    setPreferences((current) => ({
                        ...current,
                        readingMode: !current.readingMode,
                    }));
                    break;
                case "toggleTextSpacing":
                    setPreferences((current) => ({
                        ...current,
                        textSpacing: !current.textSpacing,
                    }));
                    break;
                case "toggleSpeech":
                    if (!event.repeat)
                        toggleSpeech();
                    break;
                case "toggleReduceEffects":
                    if (!event.repeat) {
                        setPreferences((current) => ({
                            ...current,
                            reduceEffects: !current.reduceEffects,
                        }));
                    }
                    break;
                case "reset":
                    resetPreferences();
                    break;
                case "toggleMenu":
                    if (!event.repeat)
                        menuTogglesRef.current[0]?.();
                    break;
            }
        };
        // Fase de captura: el menú abierto no puede consumir el evento antes.
        window.addEventListener("keydown", handleShortcut, true);
        return () => window.removeEventListener("keydown", handleShortcut, true);
    }, [resetPreferences, toggleSpeech]);
    const value = React.useMemo(() => ({
        ...preferences,
        setFontScale,
        setTheme,
        setReadingMode,
        setTextSpacing,
        setReduceEffects,
        setSpeech,
        toggleSpeech,
        registerMenuToggle,
        resetPreferences,
        status,
        setStatus,
    }), [
        preferences,
        registerMenuToggle,
        resetPreferences,
        setFontScale,
        setReadingMode,
        setReduceEffects,
        setSpeech,
        setTextSpacing,
        setTheme,
        toggleSpeech,
        status,
    ]);
    return (_jsxs(AccessibilityContext.Provider, { value: value, children: [_jsx(PreferencesScript, {}), children] }));
}
export function useAccesibility() {
    const context = React.useContext(AccessibilityContext);
    if (!context) {
        throw new Error("useAccesibility debe usarse dentro de <AccesibilityProvider>");
    }
    return context;
}
