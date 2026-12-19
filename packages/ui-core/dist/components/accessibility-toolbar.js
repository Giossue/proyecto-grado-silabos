"use client";
import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import * as React from "react";
import { IconAccessible, IconLetterSpacing, IconMinus, IconPlus, IconRefresh, IconTypography, IconVolume, IconWandOff, } from "@tabler/icons-react";
import { Button } from "./button.js";
import { DropdownMenu } from "./dropdown-menu.js";
import { Kbd } from "./kbd.js";
import { Tooltip } from "./tooltip.js";
import { cn } from "../lib/utils.js";
import { ACCESSIBILITY_SHORTCUTS, MAX_FONT_SCALE, MIN_FONT_SCALE, useAccesibility, } from "../providers/accessibility-provider.js";
const themeOptions = [
    /* Colores fijos (no de la paleta): la paleta se reasigna con el perfil activo
       y la muestra cambiaría de tono justo cuando se selecciona. */
    { value: "deuteranopia", label: "Deuteranopia", swatch: "oklch(69.6% 0.17 162.48)" },
    { value: "protanopia", label: "Protanopia", swatch: "oklch(64.5% 0.246 16.439)" },
    { value: "tritanopia", label: "Tritanopia", swatch: "oklch(68.5% 0.169 237.323)" },
    { value: "high-contrast", label: "Alto contraste", swatch: "var(--foreground)" },
];
/* pr-8 reserva el espacio del check; data-checked resalta la opción activa. */
const itemClassName = "min-h-10 gap-3 py-2 pr-8 pl-2.5 data-checked:bg-accent/60 data-checked:font-semibold";
/* Teclas con borde: se distinguen también sobre la fila resaltada (bg-accent). */
const kbdClassName = "h-5 border border-border bg-background px-1.5 text-[0.6875rem] text-muted-foreground shadow-[0_1px_0_var(--border)]";
const labelClassName = "flex items-center justify-between pt-1 pb-2 pr-8 pl-2.5 text-[0.6875rem] font-semibold tracking-wide uppercase";
function ShortcutKeys({ action }) {
    return (_jsxs(Kbd.Group, { className: "ml-auto gap-0.5 font-normal tracking-normal normal-case", "aria-hidden": "true", children: [_jsx(Kbd, { className: kbdClassName, children: "Alt" }), _jsx("span", { className: "text-[0.625rem] leading-none text-muted-foreground", children: "+" }), _jsx(Kbd, { className: cn(kbdClassName, "w-6"), children: ACCESSIBILITY_SHORTCUTS[action].label })] }));
}
function ThemeOptions() {
    const { theme, setTheme } = useAccesibility();
    return (_jsxs(DropdownMenu.Group, { children: [_jsxs(DropdownMenu.Label, { className: labelClassName, children: ["Colores", _jsx(ShortcutKeys, { action: "cycleTheme" })] }), themeOptions.map((option) => (_jsxs(DropdownMenu.CheckboxItem, { checked: theme === option.value, onCheckedChange: (checked) => setTheme(checked ? option.value : "default"), "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.cycleTheme.aria, className: cn(itemClassName, "min-h-9 py-1.5"), children: [_jsx("span", { "aria-hidden": "true", className: "size-2.5 rounded-full ring-1 ring-foreground/20 ring-inset", style: { backgroundColor: option.swatch } }), _jsx("span", { className: "flex-1", children: option.label })] }, option.value)))] }));
}
function ToolbarMenu() {
    const { fontScale, readingMode, textSpacing, reduceEffects, speech, setFontScale, setReadingMode, setTextSpacing, setReduceEffects, toggleSpeech, resetPreferences, } = useAccesibility();
    return (_jsxs(_Fragment, { children: [_jsxs(DropdownMenu.Group, { children: [_jsxs(DropdownMenu.Label, { className: labelClassName, children: ["Tama\u00F1o del texto", _jsxs("span", { className: "font-medium tracking-normal normal-case", children: [Math.round(fontScale * 100), "%"] })] }), _jsxs(DropdownMenu.Item, { disabled: fontScale <= MIN_FONT_SCALE, closeOnClick: false, onClick: () => setFontScale(fontScale - 0.1), "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.decreaseText.aria, className: itemClassName, children: [_jsx(IconMinus, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Reducir texto" }), _jsx(ShortcutKeys, { action: "decreaseText" })] }), _jsxs(DropdownMenu.Item, { disabled: fontScale >= MAX_FONT_SCALE, closeOnClick: false, onClick: () => setFontScale(fontScale + 0.1), "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.increaseText.aria, className: itemClassName, children: [_jsx(IconPlus, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Aumentar texto" }), _jsx(ShortcutKeys, { action: "increaseText" })] })] }), _jsx(DropdownMenu.Separator, {}), _jsx(ThemeOptions, {}), _jsx(DropdownMenu.Separator, {}), _jsxs(DropdownMenu.CheckboxItem, { checked: readingMode, onCheckedChange: setReadingMode, "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.toggleReadingMode.aria, className: itemClassName, children: [_jsx(IconTypography, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Fuente legible" }), _jsx(ShortcutKeys, { action: "toggleReadingMode" })] }), _jsxs(DropdownMenu.CheckboxItem, { checked: textSpacing, onCheckedChange: setTextSpacing, "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.toggleTextSpacing.aria, className: itemClassName, children: [_jsx(IconLetterSpacing, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Texto espaciado" }), _jsx(ShortcutKeys, { action: "toggleTextSpacing" })] }), _jsxs(DropdownMenu.CheckboxItem, { checked: reduceEffects, onCheckedChange: setReduceEffects, "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.toggleReduceEffects.aria, className: itemClassName, children: [_jsx(IconWandOff, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Reducir efectos" }), _jsx(ShortcutKeys, { action: "toggleReduceEffects" })] }), _jsxs(DropdownMenu.CheckboxItem, { checked: speech, onCheckedChange: toggleSpeech, "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.toggleSpeech.aria, className: itemClassName, children: [_jsx(IconVolume, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1 font-medium", children: "Lectura de texto" }), _jsx(ShortcutKeys, { action: "toggleSpeech" })] }), _jsx(DropdownMenu.Separator, {}), _jsxs(DropdownMenu.Item, { onClick: resetPreferences, "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.reset.aria, className: itemClassName, children: [_jsx(IconRefresh, { "aria-hidden": "true" }), _jsx("span", { className: "flex-1", children: "Restablecer" }), _jsx(ShortcutKeys, { action: "reset" })] })] }));
}
function ToolbarTrigger() {
    return (_jsxs(Tooltip.Root, { children: [_jsx(Tooltip.Trigger, { render: _jsx(DropdownMenu.Trigger, { render: _jsx(Button, { size: "icon-lg", "aria-label": "Abrir preferencias de accesibilidad", "aria-keyshortcuts": ACCESSIBILITY_SHORTCUTS.toggleMenu.aria, className: "size-12 rounded-full shadow-md [&_svg:not([class*='size-'])]:size-7" }) }), children: _jsx(IconAccessible, { "aria-hidden": "true" }) }), _jsxs(Tooltip.Content, { children: ["Accesibilidad", _jsxs(Kbd.Group, { "aria-hidden": "true", children: [_jsx(Kbd, { children: "Alt" }), _jsx(Kbd, { children: ACCESSIBILITY_SHORTCUTS.toggleMenu.label })] })] })] }));
}
function ToolbarContent({ children, ...props }) {
    return (_jsx(DropdownMenu.Content, { "aria-label": "Preferencias de accesibilidad", className: "max-h-[min(80vh,36rem)] w-84 p-2", ...props, children: children ?? _jsx(ToolbarMenu, {}) }));
}
function positionStyles(position) {
    switch (position) {
        case "top-left":
            return { top: "1rem", left: "1rem" };
        case "top-right":
            return { top: "1rem", right: "1rem" };
        case "bottom-left":
            return { bottom: "1rem", left: "1rem" };
        case "bottom-right":
            return { bottom: "1rem", right: "1rem" };
    }
}
function AccesibilityToolbarRoot({ position = "bottom-right", className, children, }) {
    const { status, registerMenuToggle } = useAccesibility();
    const [open, setOpen] = React.useState(false);
    React.useEffect(() => registerMenuToggle(() => setOpen((current) => !current)), [registerMenuToggle]);
    const opensUp = position.startsWith("bottom-");
    const align = position.endsWith("right") ? "end" : "start";
    return (_jsxs("div", { "data-slot": "accesibility-toolbar", className: cn("fixed z-50", className), style: positionStyles(position), children: [_jsx(DropdownMenu.Root, { open: open, onOpenChange: setOpen, children: children ?? (_jsxs(_Fragment, { children: [_jsx(ToolbarTrigger, {}), _jsx(ToolbarContent, { side: opensUp ? "top" : "bottom", align: align })] })) }), _jsx("span", { className: "sr-only", role: "status", "aria-live": "polite", children: status })] }));
}
AccesibilityToolbarRoot.displayName = "AccesibilityToolbar";
ToolbarTrigger.displayName = "AccesibilityToolbar.Trigger";
ToolbarContent.displayName = "AccesibilityToolbar.Content";
export const AccesibilityToolbar = Object.assign(AccesibilityToolbarRoot, {
    Root: AccesibilityToolbarRoot,
    Trigger: ToolbarTrigger,
    Content: ToolbarContent,
});
export { ToolbarContent as AccesibilityToolbarContent, ToolbarTrigger as AccesibilityToolbarTrigger, };
