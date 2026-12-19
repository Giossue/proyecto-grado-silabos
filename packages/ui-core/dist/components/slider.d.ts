import * as React from "react";
import { Slider as SliderPrimitive } from "@base-ui/react/slider";
type SliderProps = SliderPrimitive.Root.Props & {
    /**
     * Nombre accesible de cada thumb (son los `input` que recibe el lector de
     * pantalla). Sin esta prop se deriva de `aria-label`: en rangos añade
     * «mínimo» y «máximo».
     */
    getThumbAriaLabel?: (index: number) => string;
    /** Muestra el mínimo y el máximo encima de cada extremo. */
    showLimits?: boolean;
    /** Muestra el valor de cada thumb en una burbuja encima. */
    showValue?: boolean;
    /**
     * Regla bajo el slider. `true` divide el recorrido en 4 tramos con
     * etiqueta; un número fija cuántos tramos. Entre etiquetas dibuja una
     * marca por paso (o subdivisiones si hay demasiados pasos).
     */
    marks?: boolean | number;
    /** Texto antes de cada valor mostrado («$», «Edad »). */
    prefix?: string;
    /** Texto después de cada valor mostrado (« kg», «°»). */
    suffix?: string;
    /**
     * Formato propio de los valores mostrados. Tiene prioridad sobre
     * `prefix`, `suffix` y `format`.
     */
    formatValue?: (value: number) => string;
    /**
     * Opciones con nombre: el slider recorre 0…labels.length - 1 de uno en
     * uno y muestra la etiqueta de cada posición. `onValueChange` sigue
     * entregando números (el índice).
     */
    labels?: readonly string[];
};
declare function Slider({ className, defaultValue, value, min: minProp, max: maxProp, step: stepProp, getThumbAriaLabel, showLimits, showValue, marks, prefix, suffix, formatValue, labels, format, locale, orientation, onValueChange, ...props }: SliderProps): React.JSX.Element;
export { Slider };
