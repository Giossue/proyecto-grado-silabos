import * as React from "react";
import { type CookieDomain } from "./accessibility-storage.js";
export type { CookieDomain } from "./accessibility-storage.js";
export type AccessibilityTheme = "default" | "deuteranopia" | "protanopia" | "tritanopia" | "high-contrast";
export type AccessibilityPreferences = {
    fontScale: number;
    theme: AccessibilityTheme;
    /** Fuente legible: sustituye la tipografía por una sans de alta legibilidad. */
    readingMode: boolean;
    /** Texto espaciado: más interlineado y espacio entre letras y palabras. */
    textSpacing: boolean;
    /** Lectura de texto: lee en voz alta el bloque bajo el puntero o con foco. */
    speech: boolean;
    /** Reducir efectos: apaga animaciones, fondos animados y efectos de cursor. */
    reduceEffects: boolean;
};
type AccessibilityContextValue = AccessibilityPreferences & {
    setFontScale: (fontScale: number) => void;
    setTheme: (theme: AccessibilityTheme) => void;
    setReadingMode: (enabled: boolean) => void;
    setTextSpacing: (enabled: boolean) => void;
    setReduceEffects: (enabled: boolean) => void;
    toggleSpeech: () => void;
    /** Registra el menú que abre Alt+J. Devuelve la función para desregistrarlo. */
    registerMenuToggle: (toggle: () => void) => () => void;
    setSpeech: (enabled: boolean) => void;
    resetPreferences: () => void;
    status: string;
    setStatus: (status: string) => void;
};
export declare const MIN_FONT_SCALE = 0.8;
export declare const MAX_FONT_SCALE = 1.5;
export type AccessibilityShortcutAction = "decreaseText" | "increaseText" | "cycleTheme" | "toggleReadingMode" | "toggleTextSpacing" | "toggleSpeech" | "toggleReduceEffects" | "reset" | "toggleMenu";
/** Atajos globales: Alt + tecla (Shift no se exige: el SO suele reservar Alt+Shift). */
export declare const ACCESSIBILITY_SHORTCUTS: Record<AccessibilityShortcutAction, {
    key: string;
    label: string;
    aria: string;
}>;
export type AccesibilityProviderProps = React.PropsWithChildren<{
    /**
     * Dominio de la cookie de preferencias.
     * - "auto" (por defecto): el dominio registrable más amplio (p. ej.
     *   ".unbosque.edu.co"), compartido por todos los sistemas institucionales.
     * - "host": solo el host actual.
     * - Un dominio explícito, p. ej. "unbosque.edu.co".
     */
    cookieDomain?: CookieDomain;
}>;
export declare function AccesibilityProvider({ children, cookieDomain, }: AccesibilityProviderProps): React.JSX.Element;
export declare function useAccesibility(): AccessibilityContextValue;
