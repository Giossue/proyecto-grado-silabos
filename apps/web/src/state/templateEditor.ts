import { signal, type ReadonlySignal } from '@/lib/signal';

const open = signal(false);
const documentOpen = signal(false);

export const templateEditorState = {
    open: open as ReadonlySignal<boolean>,
    setOpen(value: boolean): void {
        open.value = value;
    },
    documentOpen: documentOpen as ReadonlySignal<boolean>,
    setDocumentOpen(value: boolean): void {
        documentOpen.value = value;
    },
};
