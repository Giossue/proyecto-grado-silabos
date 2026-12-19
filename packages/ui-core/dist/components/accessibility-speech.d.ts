export declare const SPEAKING_ATTRIBUTE = "data-a11y-speaking";
export declare function isSpeechSupported(): boolean;
/**
 * Busca el bloque legible más cercano: primero un elemento semántico
 * (encabezado, párrafo, control...), si no el primer ancestro con texto propio.
 */
export declare function findReadableBlock(target: EventTarget | null): Element | null;
export declare function describeBlock(element: Element): string;
export declare function speakText(text: string, onEnd?: () => void): boolean;
export declare function stopSpeech(): void;
