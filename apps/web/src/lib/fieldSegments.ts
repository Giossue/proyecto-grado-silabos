import type { DocumentNode } from '@silabos/shared/lib/templateDocument';
import { documentTables } from '@/lib/fieldResponses';

export type TextSegment = { kind: 'text'; nodes: DocumentNode[] };
export type TableSegment = { kind: 'table'; node: DocumentNode; order: number };
export type FieldSegment = TextSegment | TableSegment;

export const MAX_TABLE_ROWS = 100;

export const hasTopTables = (document: DocumentNode | null | undefined): boolean => (document?.content ?? []).some((node) => node.type === 'table');

export const emptyText = (nodes: DocumentNode[]): boolean => nodes.every((node) => node.type === 'paragraph' && (node.content ?? []).length === 0);

export function fieldSegments(document: DocumentNode): FieldSegment[] {
    const segments: FieldSegment[] = [];
    let text: DocumentNode[] | null = null;
    let order = 0;
    for (const node of document.content ?? []) {
        if (node.type === 'table') {
            if (text !== null) segments.push({ kind: 'text', nodes: text });
            text = null;
            segments.push({ kind: 'table', node, order: order++ });
            continue;
        }
        order += documentTables(node).length;
        (text ??= []).push(node);
    }
    if (text !== null) segments.push({ kind: 'text', nodes: text });
    return segments;
}

export const joinSegments = (document: DocumentNode, segments: FieldSegment[]): DocumentNode => ({
    ...document,
    content: segments.flatMap((segment) => (segment.kind === 'table' ? [segment.node] : segment.nodes)),
});

const lineText = (node: DocumentNode): string => (node.content ?? []).map((part) => (part.type === 'hardBreak' ? '\n' : (part.text ?? ''))).join('');

const plainInline = (node: DocumentNode): boolean => node.type === 'hardBreak' || (node.type === 'text' && (node.marks ?? []).length === 0);

export const cellText = (cell: DocumentNode): string | null => {
    const paragraphs = cell.content ?? [];
    if (!paragraphs.every((node) => node.type === 'paragraph' && (node.content ?? []).every(plainInline))) return null;
    return paragraphs.map(lineText).join('\n');
};

export const withCellText = (cell: DocumentNode, text: string): DocumentNode => {
    const attrs = cell.content?.[0]?.attrs;
    return {
        ...cell,
        content: text.split('\n').map((line) => ({ type: 'paragraph', ...(attrs ? { attrs } : {}), ...(line ? { content: [{ type: 'text', text: line }] } : {}) })),
    };
};

export const isHeaderRow = (row: DocumentNode): boolean => Boolean(row.content?.length) && row.content!.every((cell) => cell.type === 'tableHeader');

export const headerRowCount = (table: DocumentNode): number => {
    const rows = table.content ?? [];
    const first = rows.findIndex((row) => !isHeaderRow(row));
    return first < 0 ? rows.length : first;
};

const span = (cell: DocumentNode, name: 'colspan' | 'rowspan'): number => Math.max(1, Number(cell.attrs?.[name] ?? 1) || 1);

export const cellColumns = (table: DocumentNode): number[][] => {
    const taken: Set<number>[] = [];
    return (table.content ?? []).map((row, rowIndex) => {
        let column = 0;
        return (row.content ?? []).map((cell) => {
            while (taken[rowIndex]?.has(column)) column++;
            const start = column;
            for (let down = 0; down < span(cell, 'rowspan'); down++) {
                const line = (taken[rowIndex + down] ??= new Set());
                for (let across = 0; across < span(cell, 'colspan'); across++) line.add(start + across);
            }
            column += span(cell, 'colspan');
            return start;
        });
    });
};

export const nodeText = (node: DocumentNode): string => (node.type === 'text' ? (node.text ?? '') : (node.content ?? []).map(nodeText).join(' '));

export const columnNames = (table: DocumentNode): string[] => {
    const headers = headerRowCount(table);
    const starts = cellColumns(table);
    const names: string[] = [];
    (table.content ?? []).slice(0, headers).forEach((row, rowIndex) => {
        (row.content ?? []).forEach((cell, cellIndex) => {
            for (let across = 0; across < span(cell, 'colspan'); across++) names[starts[rowIndex]![cellIndex]! + across] = nodeText(cell).trim();
        });
    });
    return Array.from(names, (name) => name ?? '');
};
