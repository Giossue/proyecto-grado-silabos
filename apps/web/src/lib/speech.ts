const READABLE_BLOCKS = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'dt', 'dd', 'blockquote', 'figcaption', 'caption', 'th', 'td', 'label', 'legend', 'summary',
    'button', 'a[href]', 'img[alt]', 'input', 'select', 'textarea',
    ...['button', 'link', 'heading', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'switch', 'checkbox', 'radio'].map((role) => `[role='${role}']`),
].join(',');
const SILENT = 'script, style, noscript';
const SPEAKING = 'data-a11y-speaking';
const HOVER_DELAY = 250;

export const isSpeechSupported = (): boolean =>
    typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const findReadableBlock = (target: EventTarget | null): Element | null => {
    if (!(target instanceof Element) || target.closest(SILENT)) return null;
    const semantic = target.closest(READABLE_BLOCKS);
    if (semantic) return semantic;
    for (let element: Element | null = target; element && element !== document.body; element = element.parentElement) {
        if ([...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) return element;
    }

    return null;
};

const visibleText = (element: Element): string => {
    const parts: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => node.parentElement?.closest(`[aria-hidden='true'], ${SILENT}`) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) parts.push(walker.currentNode.textContent ?? '');

    return parts.join(' ');
};

const stateText = (element: Element): string => {
    const checked = element.getAttribute('aria-checked');
    if (checked === 'true') return 'activado';
    if (checked === 'false') return 'desactivado';
    const expanded = element.getAttribute('aria-expanded');
    if (expanded === 'true') return 'expandido';

    return expanded === 'false' ? 'contraído' : '';
};

const describeBlock = (element: Element): string => {
    let text = element.getAttribute('aria-label') ?? '';
    if (!text && element instanceof HTMLImageElement) text = element.alt;
    if (!text && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement)) {
        const label = element.labels?.[0];
        const secret = element.closest('[data-a11y-secret]') !== null || (element instanceof HTMLInputElement && element.type === 'password');
        const value = secret ? '' : element.value;
        text = `${label ? visibleText(label) : ''} ${value || (!secret && 'placeholder' in element ? element.placeholder : '')}`;
    }
    if (!text.trim()) text = visibleText(element);

    return `${text} ${stateText(element)}`.replace(/\s+/g, ' ').trim();
};

const localVoice = (lang: string): SpeechSynthesisVoice | undefined => {
    const prefix = lang.slice(0, 2).toLowerCase();

    return window.speechSynthesis.getVoices().find((voice) => voice.localService && voice.lang.toLowerCase().startsWith(prefix));
};

export const speak = (text: string, onEnd?: () => void): void => {
    if (!isSpeechSupported() || !text) return;
    window.speechSynthesis.cancel();
    const lang = document.documentElement.lang || 'es';
    const voice = localVoice(lang);
    if (!voice) {
        onEnd?.();

        return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.voice = voice;
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();
    window.speechSynthesis.speak(utterance);
};

export const startReading = (): (() => void) => {
    if (isSpeechSupported()) window.speechSynthesis.getVoices?.();
    let current: Element | null = null;
    let timer: number | undefined;
    const clear = (): void => {
        current?.removeAttribute(SPEAKING);
        current = null;
    };
    const read = (block: Element | null): void => {
        if (!block || block === current) return;
        const text = describeBlock(block);
        if (!text) return;
        clear();
        current = block;
        block.setAttribute(SPEAKING, 'true');
        speak(text, () => {
            if (current === block) clear();
        });
    };
    const onPointer = (event: PointerEvent): void => {
        if (event.pointerType === 'touch') return;
        window.clearTimeout(timer);
        const block = findReadableBlock(event.target);
        timer = window.setTimeout(() => read(block), HOVER_DELAY);
    };
    const onFocus = (event: FocusEvent): void => {
        window.clearTimeout(timer);
        read(findReadableBlock(event.target));
    };
    const onSelection = (): void => {
        const text = window.getSelection()?.toString().trim();
        if (!text) return;
        clear();
        speak(text);
    };
    document.addEventListener('pointerover', onPointer);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('mouseup', onSelection);

    return () => {
        window.clearTimeout(timer);
        document.removeEventListener('pointerover', onPointer);
        document.removeEventListener('focusin', onFocus);
        document.removeEventListener('mouseup', onSelection);
        clear();
        if (isSpeechSupported()) window.speechSynthesis.cancel();
    };
};
