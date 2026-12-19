"use client";
import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from "react";
import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import { cn } from "../lib/utils.js";
/** Mitad del thumb: con thumbAlignment="edge" el centro del thumb recorre la pista menos este margen. */
const THUMB_HALF = "0.375rem";
function Slider({ className, defaultValue, value, min: minProp, max: maxProp, step: stepProp, getThumbAriaLabel, showLimits = false, showValue = false, marks = false, prefix = "", suffix = "", formatValue, labels, format, locale, orientation = "horizontal", onValueChange, ...props }) {
    const min = labels ? 0 : (minProp ?? 0);
    const max = labels ? Math.max(labels.length - 1, 0) : (maxProp ?? 100);
    const step = labels ? 1 : (stepProp ?? 1);
    // Valor actual para las burbujas, también sin control externo.
    const [uncontrolled, setUncontrolled] = React.useState(defaultValue);
    const current = value ?? uncontrolled;
    const values = Array.isArray(current)
        ? current
        : typeof current === "number"
            ? [current]
            : [min, max];
    const formatter = React.useMemo(() => (format || locale ? new Intl.NumberFormat(locale, format) : null), [format, locale]);
    const display = React.useCallback((v) => {
        if (labels)
            return labels[Math.round(v)] ?? String(v);
        if (formatValue)
            return formatValue(v);
        return `${prefix}${formatter ? formatter.format(v) : v}${suffix}`;
    }, [labels, formatValue, prefix, suffix, formatter]);
    const ariaLabel = props["aria-label"];
    const thumbAriaLabel = getThumbAriaLabel ??
        (ariaLabel
            ? (index) => values.length > 1
                ? `${ariaLabel} ${index === 0 ? "mínimo" : "máximo"}`
                : ariaLabel
            : undefined);
    // Una burbuja cerca de un extremo taparía la etiqueta del límite: se oculta.
    const percents = values.map((v) => (max === min ? 0 : ((v - min) / (max - min)) * 100));
    const hideMin = showValue && percents.some((p) => p < 15);
    const hideMax = showValue && percents.some((p) => p > 85);
    const horizontal = orientation === "horizontal";
    const decorated = horizontal && (showLimits || showValue);
    return (_jsxs(SliderPrimitive.Root, { className: cn("data-horizontal:w-full data-vertical:h-full", className), "data-slot": "slider", defaultValue: defaultValue, value: value, min: min, max: max, step: step, format: format, locale: locale, orientation: orientation, thumbAlignment: "edge", onValueChange: (next, details) => {
            setUncontrolled(next);
            onValueChange?.(next, details);
        }, ...props, children: [decorated && (
            // Banda superior: límites en los extremos; las burbujas de valor caen en la misma banda.
            _jsx("div", { "data-slot": "slider-limits", "aria-hidden": "true", className: "mb-1.5 flex h-5 items-center justify-between text-xs text-muted-foreground tabular-nums", children: showLimits && (_jsxs(_Fragment, { children: [_jsx("span", { className: cn("rounded-sm bg-muted px-1.5 py-0.5 transition-interactive", hideMin && "opacity-0"), children: display(min) }), _jsx("span", { className: cn("rounded-sm bg-muted px-1.5 py-0.5 transition-interactive", hideMax && "opacity-0"), children: display(max) })] })) })), _jsxs(SliderPrimitive.Control, { className: "relative flex w-full touch-none items-center select-none data-disabled:opacity-50 data-vertical:h-full data-vertical:min-h-40 data-vertical:w-auto data-vertical:flex-col", children: [_jsx(SliderPrimitive.Track, { "data-slot": "slider-track", className: "relative grow overflow-hidden rounded-full bg-input select-none data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1", children: _jsx(SliderPrimitive.Indicator, { "data-slot": "slider-range", className: "bg-primary select-none data-horizontal:h-full data-vertical:w-full" }) }), values.map((thumbValue, index) => (_jsx(SliderPrimitive.Thumb, { "data-slot": "slider-thumb", index: index, getAriaLabel: thumbAriaLabel, getAriaValueText: labels || formatValue || prefix || suffix ? (_, v) => display(v) : undefined, className: "relative block size-3 shrink-0 rounded-full border border-ring bg-white ring-ring/50 transition-control select-none after:absolute after:-inset-2 hover:ring-3 focus-ring active:ring-3 disabled:pointer-events-none disabled:opacity-50", children: showValue && horizontal && (_jsx("span", { "data-slot": "slider-value", "aria-hidden": "true", className: "pointer-events-none absolute bottom-full left-1/2 mb-2.5 -translate-x-1/2 rounded-md bg-primary px-1.5 py-0.5 text-xs leading-none font-medium whitespace-nowrap text-primary-foreground tabular-nums after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-4 after:border-transparent after:border-t-primary", children: display(thumbValue) })) }, index)))] }), marks && horizontal ? (_jsx(SliderMarks, { min: min, max: max, step: step, marks: marks, labels: labels, display: display })) : null] }));
}
function SliderMarks({ min, max, step, marks, labels, display, }) {
    const span = max - min;
    if (span <= 0)
        return null;
    // Marcas con etiqueta: cada opción con labels; si no, `marks` tramos iguales.
    const segments = labels ? span : typeof marks === "number" ? Math.max(1, marks) : 4;
    // Cada marca con etiqueta cae en un valor alcanzable (múltiplo del paso).
    const major = Array.from({ length: segments + 1 }, (_, i) => i === segments ? max : min + Math.round((span * i) / segments / step) * step);
    // Marcas menores: una por paso si caben; si no, cinco por tramo.
    const steps = span / step;
    const minor = labels
        ? []
        : steps <= 50
            ? Array.from({ length: Math.floor(steps) + 1 }, (_, i) => min + i * step)
            : Array.from({ length: segments * 5 + 1 }, (_, i) => min + (span * i) / (segments * 5));
    const isMajor = (v) => major.some((m) => Math.abs(m - v) < step / 1000);
    const left = (v) => `${((v - min) / span) * 100}%`;
    return (_jsxs("div", { "data-slot": "slider-marks", "aria-hidden": "true", className: "relative mt-1 h-6 text-xs text-muted-foreground tabular-nums", style: { marginInline: THUMB_HALF }, children: [minor.filter((v) => !isMajor(v)).map((v) => (_jsx("span", { className: "absolute top-0 h-1 w-px -translate-x-1/2 bg-border", style: { left: left(v) } }, `minor-${v}`))), major.map((v, i) => (_jsxs("span", { className: cn("absolute top-0 flex flex-col items-center gap-0.5", i === 0 ? "items-start" : i === major.length - 1 ? "-translate-x-full items-end" : "-translate-x-1/2"), style: { left: left(v) }, children: [_jsx("span", { className: cn("h-1.5 w-px bg-muted-foreground/60", i === 0 ? "self-start" : i === major.length - 1 && "self-end") }), _jsx("span", { className: "whitespace-nowrap leading-none", children: display(Math.round(v * 1000) / 1000) })] }, `major-${v}`)))] }));
}
export { Slider };
