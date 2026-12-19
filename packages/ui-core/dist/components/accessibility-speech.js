/** Elementos que se leen como una unidad completa al pasar el puntero o recibir foco. */
const READABLE_BLOCK_SELECTOR = [
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "li",
    "dt",
    "dd",
    "blockquote",
    "figcaption",
    "caption",
    "th",
    "td",
    "label",
    "legend",
    "summary",
    "button",
    "a[href]",
    "img[alt]",
    "input",
    "select",
    "textarea",
    "[role='button']",
    "[role='link']",
    "[role='heading']",
    "[role='menuitem']",
    "[role='menuitemcheckbox']",
    "[role='menuitemradio']",
    "[role='tab']",
    "[role='option']",
    "[role='switch']",
    "[role='checkbox']",
    "[role='radio']",
].join(",");
const IGNORED_SELECTOR = "[data-a11y-speech-ignore], script, style, noscript";
export const SPEAKING_ATTRIBUTE = "data-a11y-speaking";
export function isSpeechSupported() {
    return (typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        "SpeechSynthesisUtterance" in window);
}
function hasOwnText(element) {
    return Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
}
/**
 * Busca el bloque legible más cercano: primero un elemento semántico
 * (encabezado, párrafo, control...), si no el primer ancestro con texto propio.
 */
export function findReadableBlock(target) {
    if (!(target instanceof Element))
        return null;
    if (target.closest(IGNORED_SELECTOR))
        return null;
    const semantic = target.closest(READABLE_BLOCK_SELECTOR);
    if (semantic)
        return semantic;
    let element = target;
    while (element && element !== document.body) {
        if (hasOwnText(element))
            return element;
        element = element.parentElement;
    }
    return null;
}
/** Texto visible del bloque, sin contenido aria-hidden (atajos, iconos). */
function visibleText(element) {
    const parts = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => node.parentElement?.closest("[aria-hidden='true'], " + IGNORED_SELECTOR)
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode())
        parts.push(walker.currentNode.textContent ?? "");
    return parts.join(" ");
}
function stateText(element) {
    const checked = element.getAttribute("aria-checked");
    if (checked === "true")
        return "activado";
    if (checked === "false")
        return "desactivado";
    const expanded = element.getAttribute("aria-expanded");
    if (expanded === "true")
        return "expandido";
    if (expanded === "false")
        return "contraído";
    return "";
}
export function describeBlock(element) {
    let text = element.getAttribute("aria-label") ?? "";
    if (!text && element instanceof HTMLImageElement)
        text = element.alt;
    if (!text &&
        (element instanceof HTMLInputElement ||
            element instanceof HTMLTextAreaElement ||
            element instanceof HTMLSelectElement)) {
        const label = element.labels?.[0];
        text = [
            label ? visibleText(label) : "",
            element.value ||
                ("placeholder" in element ? element.placeholder : "") ||
                "",
        ].join(" ");
    }
    if (!text)
        text = visibleText(element);
    return [text, stateText(element)].join(" ").replace(/\s+/g, " ").trim();
}
export function speakText(text, onEnd) {
    if (!isSpeechSupported() || !text)
        return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = document.documentElement.lang || navigator.language || "es";
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
    return true;
}
export function stopSpeech() {
    if (isSpeechSupported())
        window.speechSynthesis.cancel();
}
