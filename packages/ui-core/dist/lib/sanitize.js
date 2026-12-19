/*
 * Saneado de datos que salen de la librería hacia otro intérprete: hojas de
 * cálculo (CSV) y hojas de estilo (<style> de Chart). Funciones puras, sin
 * dependencias, para poder probarlas con `node --test`.
 */
/** Valor de una celda exportable: objetos como JSON, nulos como texto vacío. */
export function toExportValue(value) {
    if (value === null || value === undefined)
        return "";
    if (value instanceof Date || typeof value !== "object")
        return value;
    try {
        return JSON.stringify(value);
    }
    catch {
        return String(value);
    }
}
/** Caracteres con los que Excel, LibreOffice o Sheets empiezan una fórmula. */
const FORMULA_START = /^[=+\-@\t\r]/;
/**
 * Celda CSV segura: un texto que empieza como fórmula lleva delante un
 * apóstrofo para que la hoja de cálculo lo muestre como texto (OWASP CSV
 * Injection). Los números, booleanos y fechas no se tocan, así que un
 * número negativo sigue siendo número.
 */
export function escapeCsvCell(value) {
    const exported = toExportValue(value);
    let text = exported instanceof Date ? exported.toISOString() : String(exported);
    if (typeof exported === "string" && FORMULA_START.test(text))
        text = `'${text}`;
    return /["\n\r;,]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
/** Identificador CSS seguro (claves de ChartConfig, id del gráfico). */
export function isSafeCssIdent(value) {
    return /^[A-Za-z0-9_-]+$/.test(value);
}
/** Deja solo los caracteres válidos de un identificador CSS. */
export function toSafeCssIdent(value) {
    return value.replace(/[^A-Za-z0-9_-]/g, "");
}
/**
 * Valor de color seguro para escribir dentro de un <style>. Rechaza lo que
 * permitiría cerrar la regla o la etiqueta (`;`, `{`, `}`, `<`, `>`),
 * escapes y comentarios CSS. Admite hex, nombres, var(), color-mix(),
 * oklch(), rgb()…
 */
export function isSafeCssColor(value) {
    return value.length <= 200 && !/[;{}<>\\"'`]|\/\*|\*\//.test(value);
}
/** Temas del gráfico: nombre -> selector que lo activa. */
export const CHART_THEMES = { light: "", dark: ".dark" };
/**
 * Hoja de estilo de un gráfico: una variable --color-<clave> por serie y
 * tema. Descarta las claves que no sean identificadores, los colores
 * inseguros y sanea el id, porque el resultado va en un <style> que el
 * servidor emite tal cual. Devuelve "" si no hay colores que escribir.
 */
export function buildChartCss(id, config) {
    const safeId = toSafeCssIdent(id);
    const entries = Object.entries(config).filter(([key, item]) => isSafeCssIdent(key) && (item.theme ?? item.color));
    if (!safeId || !entries.length)
        return "";
    return Object.entries(CHART_THEMES)
        .map(([theme, prefix]) => {
        const lines = entries
            .map(([key, item]) => {
            const color = item.theme?.[theme] ?? item.color;
            return color && isSafeCssColor(color) ? `  --color-${key}: ${color};` : null;
        })
            .filter(Boolean)
            .join("\n");
        return `\n${prefix} [data-chart=${safeId}] {\n${lines}\n}\n`;
    })
        .join("\n");
}
