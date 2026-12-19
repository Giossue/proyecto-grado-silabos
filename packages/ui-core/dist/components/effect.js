"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "../lib/utils.js";
/*
 * Efectos que responden al usuario. Módulo de cliente: desde un Server
 * Component usa los exports con nombre (EffectSpotlight, EffectShine,
 * EffectNumberTicker); la dot notation (Effect.Spotlight) funciona dentro de
 * componentes de cliente.
 *
 * Todos se apagan con prefers-reduced-motion o «Reducir efectos»
 * (data-a11y-reduce-effects en <html>), y en alto contraste sus colores son
 * transparentes.
 */
function prefersReducedEffects() {
    if (typeof window === "undefined")
        return true;
    return (document.documentElement.getAttribute("data-a11y-reduce-effects") ===
        "true" || window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}
/**
 * Luz radial que sigue al puntero. Solo escribe --spot-x/--spot-y en el
 * elemento (una vez por frame); el CSS (utilidad spotlight) pinta la luz.
 * Usa `render` para aplicarlo a otro componente:
 * `<Effect.Spotlight render={<Card.Root variant="highlight" />}>`.
 */
// Un frame pendiente por elemento: como mucho una escritura de variables por frame.
const pendingFrames = new WeakMap();
function trackPointer(event) {
    const element = event.currentTarget;
    if (event.pointerType === "touch" || pendingFrames.has(element))
        return;
    if (prefersReducedEffects())
        return;
    const { clientX, clientY } = event;
    pendingFrames.set(element, window.requestAnimationFrame(() => {
        pendingFrames.delete(element);
        const rect = element.getBoundingClientRect();
        element.style.setProperty("--spot-x", `${clientX - rect.left}px`);
        element.style.setProperty("--spot-y", `${clientY - rect.top}px`);
    }));
}
function EffectSpotlight({ className, render, ...props }) {
    return useRender({
        defaultTagName: "div",
        props: mergeProps({
            className: cn("spotlight", className),
            onPointerMove: trackPointer,
        }, props),
        render,
        state: { slot: "effect-spotlight" },
    });
}
/** Barrido de brillo al pasar el puntero o enfocar (solo CSS). */
function EffectShine({ className, render, ...props }) {
    return useRender({
        defaultTagName: "div",
        props: mergeProps({ className: cn("shine", className) }, props),
        render,
        state: { slot: "effect-shine" },
    });
}
/**
 * Contador animado. Cuenta una sola vez, cuando entra en pantalla.
 * Los lectores de pantalla leen solo el valor final; con movimiento reducido
 * se muestra el valor final directamente. El servidor renderiza el valor
 * final (visible sin JavaScript); la animación escribe el texto directamente
 * en el DOM, sin re-renderizar React en cada frame.
 */
function EffectNumberTicker({ value, from = 0, duration = 1200, locale = "es-CO", formatOptions, className, ...props }) {
    const rootRef = React.useRef(null);
    const textRef = React.useRef(null);
    const formatter = React.useMemo(() => new Intl.NumberFormat(locale, formatOptions), [formatOptions, locale]);
    // Antes de pintar: si se va a animar, parte de `from`.
    React.useLayoutEffect(() => {
        const root = rootRef.current;
        const text = textRef.current;
        if (!root || !text)
            return;
        const write = (current) => {
            text.textContent = formatter.format(current);
        };
        if (prefersReducedEffects()) {
            write(value);
            return;
        }
        write(from);
        let animation;
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((entry) => entry.isIntersecting))
                return;
            observer.disconnect();
            const start = performance.now();
            const step = (now) => {
                const progress = Math.min(1, (now - start) / duration);
                const eased = 1 - (1 - progress) ** 4;
                write(from + (value - from) * eased);
                if (progress < 1)
                    animation = window.requestAnimationFrame(step);
            };
            animation = window.requestAnimationFrame(step);
        }, { threshold: 0.4 });
        observer.observe(root);
        return () => {
            observer.disconnect();
            if (animation !== undefined)
                window.cancelAnimationFrame(animation);
            write(value);
        };
    }, [duration, formatter, from, value]);
    return (_jsxs("span", { ref: rootRef, "data-slot": "effect-number-ticker", className: cn("inline-block tabular-nums", className), ...props, children: [_jsx("span", { ref: textRef, "aria-hidden": "true", children: formatter.format(value) }), _jsx("span", { className: "sr-only", children: formatter.format(value) })] }));
}
EffectSpotlight.displayName = "Effect.Spotlight";
EffectShine.displayName = "Effect.Shine";
EffectNumberTicker.displayName = "Effect.NumberTicker";
export const Effect = {
    Spotlight: EffectSpotlight,
    Shine: EffectShine,
    NumberTicker: EffectNumberTicker,
};
export { EffectSpotlight, EffectShine, EffectNumberTicker };
