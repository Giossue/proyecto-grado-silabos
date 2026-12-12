import { toast } from 'sonner';
import { apiBlob, ApiError } from '@/api/client';
import { withoutFinalPeriod } from '@/lib/utils';

const READABLE_BLOCKS = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'dt', 'dd', 'blockquote', 'figcaption', 'caption', 'th', 'td', 'label', 'legend', 'summary',
    'button', 'a[href]', 'img[alt]', 'input', 'select', 'textarea',
    ...['button', 'link', 'heading', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'switch', 'checkbox', 'radio'].map((role) => `[role='${role}']`),
].join(',');
const SILENT = 'script, style, noscript';
const SPEAKING = 'data-a11y-speaking';
const HOVER_DELAY = 250;
const SPEECH_TEXT_MAX = 1000;
const AUDIO_CACHE_SIZE = 100;
const SPEECH_UNAVAILABLE = 'La lectura de texto no está disponible en este momento.';

export const isSpeechSupported = (): boolean =>
    typeof window !== 'undefined' && typeof window.Audio === 'function' && typeof URL.createObjectURL === 'function';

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

const shorten = (text: string): string => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (clean.length <= SPEECH_TEXT_MAX) return clean;
    const cut = clean.slice(0, SPEECH_TEXT_MAX);
    const space = cut.lastIndexOf(' ');

    return space > SPEECH_TEXT_MAX / 2 ? cut.slice(0, space) : cut;
};

const audioCache = new Map<string, string>();
let pending: AbortController | null = null;
let playing: HTMLAudioElement | null = null;

const audioFor = async (text: string, signal: AbortSignal): Promise<string> => {
    const cached = audioCache.get(text);
    if (cached) {
        audioCache.delete(text);
        audioCache.set(text, cached);

        return cached;
    }
    const blob = await apiBlob('/accessibility/speech', {
        method: 'POST',
        headers: { Accept: 'audio/wav', 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal,
    });
    const url = URL.createObjectURL(blob);
    audioCache.set(text, url);
    if (audioCache.size > AUDIO_CACHE_SIZE) {
        const [oldest, oldUrl] = audioCache.entries().next().value as [string, string];
        audioCache.delete(oldest);
        URL.revokeObjectURL(oldUrl);
    }

    return url;
};

export const stopSpeaking = (): void => {
    pending?.abort();
    pending = null;
    if (!playing) return;
    playing.onended = null;
    playing.onerror = null;
    playing.pause();
    playing = null;
};

export const forgetSpeechAudio = (): void => {
    stopSpeaking();
    for (const url of audioCache.values()) URL.revokeObjectURL(url);
    audioCache.clear();
};

const warnUnavailable = (error: unknown): void => {
    if (error instanceof ApiError && error.status === 401) return;
    toast.error(withoutFinalPeriod(SPEECH_UNAVAILABLE), { id: 'speech-unavailable' });
};

export const speak = (text: string, onEnd?: () => void): void => {
    stopSpeaking();
    const phrase = shorten(text);
    if (!isSpeechSupported() || !phrase) {
        onEnd?.();

        return;
    }
    const controller = new AbortController();
    pending = controller;
    audioFor(phrase, controller.signal).then(
        (url) => {
            if (pending !== controller) return;
            pending = null;
            const audio = new Audio(url);
            playing = audio;
            const finish = (): void => {
                if (playing === audio) playing = null;
                onEnd?.();
            };
            audio.onended = finish;
            audio.onerror = finish;
            audio.play().catch(finish);
        },
        (error: unknown) => {
            if (controller.signal.aborted) return;
            if (pending === controller) pending = null;
            onEnd?.();
            warnUnavailable(error);
        },
    );
};

export const startReading = (): (() => void) => {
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
        forgetSpeechAudio();
    };
};
