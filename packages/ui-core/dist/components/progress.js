"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from "react";
import { Progress as ProgressPrimitive } from "@base-ui/react/progress";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
/** Color de la barra: tokens de estado de la librería. */
const progressIndicatorVariants = cva("h-full transition-layout", {
    variants: {
        variant: {
            default: "bg-primary text-primary-foreground",
            success: "bg-success text-success-foreground",
            warning: "bg-warning text-warning-foreground",
            info: "bg-info text-info-foreground",
            destructive: "bg-destructive text-destructive-foreground",
        },
    },
    defaultVariants: { variant: "default" },
});
/**
 * Alto de la barra. Para un alto propio, sobrescribe el token:
 * `className="[--progress-height:6px]"` o `style={{ "--progress-height": "6px" }}`.
 */
const PROGRESS_SIZES = {
    sm: "[--progress-height:0.125rem]",
    default: "[--progress-height:0.25rem]",
    md: "[--progress-height:0.5rem]",
    lg: "[--progress-height:1rem]",
};
/** Texto sobre la parte llena, del mismo color que la variante. */
const INSIDE_VALUE_COLOR = {
    default: "text-primary-foreground",
    success: "text-success-foreground",
    warning: "text-warning-foreground",
    info: "text-info-foreground",
    destructive: "text-destructive-foreground",
};
const ProgressContext = React.createContext({
    variant: "default",
    striped: false,
    animated: false,
});
function ProgressRoot({ className, children, value, min = 0, max = 100, variant = "default", size = "default", striped = false, animated = false, valueInside = false, ...props }) {
    const percent = value == null || max === min
        ? null
        : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
    return (_jsx(ProgressContext.Provider, { value: { variant, striped: striped || animated, animated }, children: _jsxs(ProgressPrimitive.Root, { value: value, min: min, max: max, "data-slot": "progress", "data-variant": variant, className: cn("flex flex-wrap gap-3", PROGRESS_SIZES[valueInside && size !== "lg" ? "lg" : size], className), ...props, children: [children, _jsxs(ProgressTrack, { children: [_jsx(ProgressIndicator, {}), valueInside && percent != null ? _jsx(ProgressInsideValue, { percent: percent }) : null] })] }) }));
}
/**
 * Porcentaje dentro de la barra. Con poco avance no cabe en la parte llena:
 * se coloca justo después, sobre la pista, con el color de texto normal.
 */
function ProgressInsideValue({ percent }) {
    const { variant } = React.useContext(ProgressContext);
    const fits = percent >= 12;
    return (_jsx("span", { "aria-hidden": "true", "data-slot": "progress-inside-value", className: cn("pointer-events-none absolute inset-y-0 flex items-center text-xs leading-none font-semibold tabular-nums transition-layout", fits ? cn("left-0 justify-end pe-1.5", INSIDE_VALUE_COLOR[variant]) : "ps-1.5 text-foreground"), style: fits ? { width: `${percent}%` } : { left: `${percent}%` }, children: _jsx(ProgressPrimitive.Value, {}) }));
}
function ProgressTrack({ className, ...props }) {
    const { variant } = React.useContext(ProgressContext);
    return (_jsx(ProgressPrimitive.Track, { className: cn("relative flex h-[var(--progress-height,0.25rem)] w-full items-center overflow-x-hidden rounded-full bg-muted", className), "data-slot": "progress-track", "data-variant": variant, ...props }));
}
function ProgressIndicator({ className, ...props }) {
    const { variant, striped, animated } = React.useContext(ProgressContext);
    return (_jsx(ProgressPrimitive.Indicator, { "data-slot": "progress-indicator", className: cn(progressIndicatorVariants({ variant }), striped && "stripes", animated && "animate-stripes", className), ...props }));
}
function ProgressLabel({ className, ...props }) {
    return (_jsx(ProgressPrimitive.Label, { className: cn("text-base font-medium", className), "data-slot": "progress-label", ...props }));
}
function ProgressValue({ className, ...props }) {
    return (_jsx(ProgressPrimitive.Value, { className: cn("ml-auto text-base text-muted-foreground tabular-nums", className), "data-slot": "progress-value", ...props }));
}
ProgressRoot.displayName = "Progress";
ProgressTrack.displayName = "Progress.Track";
ProgressIndicator.displayName = "Progress.Indicator";
ProgressLabel.displayName = "Progress.Label";
ProgressValue.displayName = "Progress.Value";
export const Progress = Object.assign(ProgressRoot, {
    Root: ProgressRoot,
    Track: ProgressTrack,
    Indicator: ProgressIndicator,
    Label: ProgressLabel,
    Value: ProgressValue,
});
export { ProgressRoot, ProgressTrack, ProgressIndicator, ProgressLabel, ProgressValue, progressIndicatorVariants, };
