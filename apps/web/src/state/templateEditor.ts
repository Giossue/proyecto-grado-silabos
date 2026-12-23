import { signal, type ReadonlySignal } from '@/lib/signal';

const documentOpen = signal(false);

export const templateEditorState = {
    documentOpen: documentOpen as ReadonlySignal<boolean>,
    setDocumentOpen(value: boolean): void {
        documentOpen.value = value;
    },
};
