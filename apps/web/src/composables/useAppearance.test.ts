import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type ChangeListener = (event: MediaQueryListEvent) => void;

const listeners: ChangeListener[] = [];

const mockSystemScheme = (dark: boolean): void => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
        matches: query === '(prefers-color-scheme: dark)' && dark,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn((type: string, listener: ChangeListener) => {
            if (type === 'change' && query === '(prefers-color-scheme: dark)') listeners.push(listener);
        }),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }) as unknown as MediaQueryList);
};

const changeSystemScheme = (dark: boolean): void => {
    listeners.forEach((listener) => listener({ matches: dark } as MediaQueryListEvent));
};

const load = async () => {
    vi.resetModules();

    return import('@/composables/useAppearance');
};

describe('tema visual', () => {
    beforeEach(() => {
        listeners.length = 0;
        localStorage.clear();
        document.documentElement.classList.remove('dark');
    });

    afterEach(() => {
        vi.restoreAllMocks();
        document.documentElement.classList.remove('dark');
    });

    it('sin una elección guardada empieza en claro aunque el sistema esté en oscuro', async () => {
        mockSystemScheme(true);
        const { initializeTheme } = await load();

        initializeTheme();

        expect(document.documentElement.classList.contains('dark')).toBe(false);
        expect(localStorage.getItem('silabos:tema')).toBeNull();
    });

    it('no cambia cuando cambia el tema del sistema', async () => {
        mockSystemScheme(false);
        const { initializeTheme } = await load();
        initializeTheme();

        changeSystemScheme(true);

        expect(document.documentElement.classList.contains('dark')).toBe(false);
    });

    it('la barra del navegador en el celular toma el color de la cabecera de cada tema', async () => {
        mockSystemScheme(false);
        const meta = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color', content: '#051729' }));
        const { updateAppearance } = await load();

        updateAppearance('dark');
        expect(meta.content).toBe('#141414');
        updateAppearance('light');
        expect(meta.content).toBe('#051729');
        meta.remove();
    });

    it('conserva el oscuro que la persona eligió', async () => {
        mockSystemScheme(false);
        localStorage.setItem('silabos:tema', 'dark');
        const { initializeTheme } = await load();

        initializeTheme();

        expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    it('una elección guardada manda sobre el sistema', async () => {
        mockSystemScheme(true);
        localStorage.setItem('silabos:tema', 'light');
        const { initializeTheme, updateAppearance } = await load();

        initializeTheme();
        expect(document.documentElement.classList.contains('dark')).toBe(false);

        updateAppearance('dark');
        changeSystemScheme(false);
        expect(document.documentElement.classList.contains('dark')).toBe(true);
        expect(localStorage.getItem('silabos:tema')).toBe('dark');
    });
});
