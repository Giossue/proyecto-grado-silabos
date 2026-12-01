import type { DocumentNode } from '@silabos/shared/lib/templateDocument';
import { documentTables } from '@/lib/fieldResponses';

export type TextSegment = { kind: 'text'; nodes: DocumentNode[] };
export type TableSegment = { kind: 'table'; node: DocumentNode; order: number };
export type FieldSegment = TextSegment | TableSegment;

export const LEVEL_FIELD = 'contribucion_perfil';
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

export type LevelColumns = { columns: number[]; labels: string[] };

const LEVELS = [/^alta\b/iu, /^media\b/iu, /^baja\b/iu];

export const levelColumns = (fieldKey: string | null | undefined, table: DocumentNode): LevelColumns | null => {
    if (fieldKey !== LEVEL_FIELD) return null;
    const rows = table.content ?? [];
    const headers = headerRowCount(table);
    const starts = cellColumns(table);
    for (let rowIndex = 0; rowIndex + 1 < headers; rowIndex++) {
        const group = (rows[rowIndex]!.content ?? []).findIndex((cell) => span(cell, 'colspan') === 3);
        if (group < 0) continue;
        const first = starts[rowIndex]![group]!;
        const columns = [first, first + 1, first + 2];
        const below = columns.map((column) => (rows[rowIndex + 1]!.content ?? []).find((cell, index) => starts[rowIndex + 1]![index] === column && span(cell, 'colspan') === 1));
        const labels = below.map((cell) => (cell ? nodeText(cell).trim() : ''));
        if (labels.every((label, index) => LEVELS[index]!.test(label))) return { columns, labels };
    }
    return null;
};

export type RowLevel = { kind: 'none' } | { kind: 'chosen'; index: number } | { kind: 'many' } | { kind: 'text' };

const CHOSEN = /^\s*[xX✓]\s*$/u;

export const levelCells = (table: DocumentNode, rowIndex: number, level: LevelColumns): number[] | null => {
    const row = table.content?.[rowIndex];
    const starts = cellColumns(table)[rowIndex] ?? [];
    const found = level.columns.map((column) => starts.findIndex((start, index) => start === column && row?.content?.[index]?.type === 'tableCell' && span(row.content[index]!, 'colspan') === 1 && span(row.content[index]!, 'rowspan') === 1));
    return found.every((index) => index >= 0) ? found : null;
};

export const rowLevel = (table: DocumentNode, rowIndex: number, level: LevelColumns): RowLevel => {
    const cells = levelCells(table, rowIndex, level);
    if (cells === null) return { kind: 'text' };
    const texts = cells.map((index) => cellText(table.content![rowIndex]!.content![index]!));
    if (texts.some((text) => text === null || (text.trim() !== '' && !CHOSEN.test(text)))) return { kind: 'text' };
    const chosen = texts.flatMap((text, index) => (CHOSEN.test(text!) ? [index] : []));
    if (chosen.length === 0) return { kind: 'none' };
    return chosen.length === 1 ? { kind: 'chosen', index: chosen[0]! } : { kind: 'many' };
};

export const withRowLevel = (table: DocumentNode, rowIndex: number, level: LevelColumns, choice: number | null): DocumentNode => {
    const row = table.content![rowIndex]!;
    const cells = levelCells(table, rowIndex, level) ?? [];
    return {
        ...row,
        content: (row.content ?? []).map((cell, index) => {
            const position = cells.indexOf(index);
            return position < 0 ? cell : withCellText(cell, position === choice ? 'X' : '');
        }),
    };
};
