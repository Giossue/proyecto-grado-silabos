import type { DocumentNode } from '@silabos/shared/lib/templateDocument';
import { FREE_TEXT_KIND, RESPONSE_NODE, responseAttrs } from '@silabos/shared/lib/responseKinds';

/** A field holding nothing but a «Texto libre» space: only the teacher writes in it. */
export const onlyTeacherWrites = (document: DocumentNode): boolean => {
    const blocks = document.content ?? [];
    const inlines = blocks.flatMap((block) => block.content ?? []);
    return blocks.every((block) => block.type === 'paragraph') && inlines.length === 1
        && inlines[0]!.type === RESPONSE_NODE && responseAttrs(inlines[0]).kind === FREE_TEXT_KIND;
};
