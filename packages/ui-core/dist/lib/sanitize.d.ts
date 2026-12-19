/** Valor de una celda exportable: objetos como JSON, nulos como texto vacío. */
export declare function toExportValue(value: unknown): unknown;
/**
 * Celda CSV segura: un texto que empieza como fórmula lleva delante un
 * apóstrofo para que la hoja de cálculo lo muestre como texto (OWASP CSV
 * Injection). Los números, booleanos y fechas no se tocan, así que un
 * número negativo sigue siendo número.
 */
export declare function escapeCsvCell(value: unknown): string;
/** Identificador CSS seguro (claves de ChartConfig, id del gráfico). */
export declare function isSafeCssIdent(value: string): boolean;
/** Deja solo los caracteres válidos de un identificador CSS. */
export declare function toSafeCssIdent(value: string): string;
/**
 * Valor de color seguro para escribir dentro de un <style>. Rechaza lo que
 * permitiría cerrar la regla o la etiqueta (`;`, `{`, `}`, `<`, `>`),
 * escapes y comentarios CSS. Admite hex, nombres, var(), color-mix(),
 * oklch(), rgb()…
 */
export declare function isSafeCssColor(value: string): boolean;
/** Temas del gráfico: nombre -> selector que lo activa. */
export declare const CHART_THEMES: {
    readonly light: "";
    readonly dark: ".dark";
};
type ChartColorConfig = Record<string, {
    color?: string;
    theme?: Partial<Record<keyof typeof CHART_THEMES, string>>;
}>;
/**
 * Hoja de estilo de un gráfico: una variable --color-<clave> por serie y
 * tema. Descarta las claves que no sean identificadores, los colores
 * inseguros y sanea el id, porque el resultado va en un <style> que el
 * servidor emite tal cual. Devuelve "" si no hay colores que escribir.
 */
export declare function buildChartCss(id: string, config: ChartColorConfig): string;
export {};
