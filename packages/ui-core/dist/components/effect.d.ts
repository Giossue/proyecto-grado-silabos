import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
declare function EffectSpotlight({ className, render, ...props }: useRender.ComponentProps<"div">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace EffectSpotlight {
    var displayName: string;
}
/** Barrido de brillo al pasar el puntero o enfocar (solo CSS). */
declare function EffectShine({ className, render, ...props }: useRender.ComponentProps<"div">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace EffectShine {
    var displayName: string;
}
type NumberTickerProps = Omit<React.ComponentProps<"span">, "children"> & {
    /** Valor final. */
    value: number;
    /** Valor desde el que cuenta. */
    from?: number;
    /** Duración en milisegundos. */
    duration?: number;
    /** Idioma para el formato (Intl.NumberFormat). */
    locale?: string;
    /** Opciones de formato: decimales, moneda, porcentaje… */
    formatOptions?: Intl.NumberFormatOptions;
};
/**
 * Contador animado. Cuenta una sola vez, cuando entra en pantalla.
 * Los lectores de pantalla leen solo el valor final; con movimiento reducido
 * se muestra el valor final directamente. El servidor renderiza el valor
 * final (visible sin JavaScript); la animación escribe el texto directamente
 * en el DOM, sin re-renderizar React en cada frame.
 */
declare function EffectNumberTicker({ value, from, duration, locale, formatOptions, className, ...props }: NumberTickerProps): React.JSX.Element;
declare namespace EffectNumberTicker {
    var displayName: string;
}
export declare const Effect: {
    Spotlight: typeof EffectSpotlight;
    Shine: typeof EffectShine;
    NumberTicker: typeof EffectNumberTicker;
};
export { EffectSpotlight, EffectShine, EffectNumberTicker };
