import { nodesOfType, type DocumentNode } from '../templateDocument';
import { isText, type ValueSchema } from './types';
import { getAt, setAt } from './values';
import type { Path } from './scope';

export type LinkedField = { key: string; document: DocumentNode | null | undefined };
export type CopyColumn = { path: string; from: string };
type Cell = { path: Path; value: unknown };

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const stringProp = (schema: unknown, name: string): string | null => {
    const found = isRecord(schema) ? schema[name] : undefined;
    return typeof found === 'string' && found.trim() !== '' ? found : null;
};

export const sameCountAsOf = (schema: ValueSchema): string | null => (schema.type === 'array' ? stringProp(schema, 'sameCountAs') : null);

export const copyFromOf = (schema: ValueSchema): string | null => (isText(schema) ? stringProp(schema, 'copyFrom') : null);

export const splitLinkId = (id: string): { fieldKey: string; path: string } | null => {
    const slash = id.indexOf('/');
    if (slash <= 0 || slash === id.length - 1) return null;
    return { fieldKey: id.slice(0, slash), path: id.slice(slash + 1) };
};

export const copyColumns = (fields: Record<string, ValueSchema>): CopyColumn[] => {
    const walk = (schema: ValueSchema, path: string[]): CopyColumn[] => {
        if (schema.type === 'object') return Object.entries(schema.properties).flatMap(([key, child]) => walk(child, [...path, key]));
        if (schema.type === 'array') return walk(schema.items, path);
        const from = copyFromOf(schema);
        return from === null ? [] : [{ path: path.join('.'), from }];
    };
    return Object.entries(fields).flatMap(([key, schema]) => walk(schema, [key]));
};

export const schemaAt = (fields: Record<string, ValueSchema>, path: string): ValueSchema | null => {
    let current: ValueSchema | null = { type: 'object', properties: fields };
    for (const segment of path.split('.')) {
        while (current?.type === 'array') current = current.items;
        if (current?.type !== 'object' || !Object.hasOwn(current.properties, segment)) return null;
        current = current.properties[segment] ?? null;
    }
    return current;
};

const cellsAt = (value: unknown, segments: readonly string[], concrete: Path = []): Cell[] => {
    if (Array.isArray(value)) return value.flatMap((item, index) => cellsAt(item, segments, [...concrete, index]));
    if (segments.length === 0) return [{ path: concrete, value }];
    if (!isRecord(value)) return [];
    const [head, ...rest] = segments;
    return cellsAt(value[head!], rest, [...concrete, head!]);
};

const segmentsOf = (path: string): string[] => path.split('.').filter((segment) => segment !== '');

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

export const entriesAt = (value: unknown, path: string): string[] => cellsAt(value, segmentsOf(path)).map((cell) => asText(cell.value));

export const filledCount = (value: unknown, path: string): number => entriesAt(value, path).filter((entry) => entry.trim() !== '').length;

export const copyEntries = (value: Record<string, unknown>, path: string, before: readonly string[], after: readonly string[]): Record<string, unknown> =>
    cellsAt(value, segmentsOf(path)).reduce<Record<string, unknown>>((current, cell, index) => {
        const text = asText(cell.value);
        const next = after[index] ?? '';
        const untouched = text.trim() === '' || text.trim() === (before[index] ?? '').trim();
        return untouched && text !== next ? (setAt(current, cell.path, next) as Record<string, unknown>) : current;
    }, value);

const blockValue = (node: DocumentNode): Record<string, unknown> => (isRecord(node.attrs?.value) ? node.attrs.value : {});

export const documentEntries = (document: DocumentNode | null | undefined, path: string): string[] =>
    document ? nodesOfType(document, 'documentBlock').flatMap((node) => entriesAt(blockValue(node), path)) : [];

export const documentFilledCount = (document: DocumentNode | null | undefined, path: string): number =>
    documentEntries(document, path).filter((entry) => entry.trim() !== '').length;

const mapBlocks = (node: DocumentNode, change: (block: DocumentNode) => DocumentNode): DocumentNode => {
    if (node.type === 'documentBlock') return change(node);
    if (!node.content) return node;
    const content = node.content.map((child) => mapBlocks(child, change));
    return content.every((child, index) => child === node.content![index]) ? node : { ...node, content };
};

export function copiedDocuments(
    fields: readonly LinkedField[],
    schemaOf: (kind: string) => Record<string, ValueSchema> | null,
    source: { key: string; before: DocumentNode | null | undefined; after: DocumentNode | null | undefined },
): Array<{ key: string; document: DocumentNode }> {
    return fields.flatMap((field) => {
        if (field.key === source.key || !field.document) return [];
        const document = mapBlocks(field.document, (node) => {
            const kind = typeof node.attrs?.kind === 'string' ? node.attrs.kind : '';
            const schema = schemaOf(kind);
            if (!schema) return node;
            const value = copyColumns(schema).reduce((current, column) => {
                const link = splitLinkId(column.from);
                if (!link || link.fieldKey !== source.key) return current;
                return copyEntries(current, column.path, documentEntries(source.before, link.path), documentEntries(source.after, link.path));
            }, blockValue(node));
            return value === blockValue(node) ? node : { ...node, attrs: { ...node.attrs, value } };
        });
        return document === field.document ? [] : [{ key: field.key, document }];
    });
}

export type DocumentChange = { key: string; before: DocumentNode | null | undefined; after: DocumentNode | null | undefined };
type FollowerList = { path: string[]; link: string };

/**
 * Keeps a follower list as long as its leader: an entry the leader gained becomes an empty entry at the same
 * position, an entry the leader lost removes the follower entry at that index. The changed index is the first
 * one where the old and new leader differ. A shorter follower is padded; extra (legacy) entries are kept.
 */
export const followEntries = (follower: readonly unknown[], before: readonly string[], after: readonly string[]): unknown[] => {
    const padded = [...follower, ...Array.from({ length: Math.max(0, before.length - follower.length) }, () => '')];
    let at = 0;
    while (at < Math.min(before.length, after.length) && before[at] === after[at]) at += 1;
    const delta = after.length - before.length;
    const moved = delta > 0
        ? [...padded.slice(0, at), ...Array.from({ length: delta }, () => ''), ...padded.slice(at)]
        : [...padded.slice(0, at), ...padded.slice(at - delta)];
    return [...moved, ...Array.from({ length: Math.max(0, after.length - moved.length) }, () => '')];
};

const followerLists = (fields: Record<string, ValueSchema>): FollowerList[] => {
    const walk = (schema: ValueSchema, path: string[]): FollowerList[] => {
        if (schema.type === 'object') return Object.entries(schema.properties).flatMap(([key, child]) => walk(child, [...path, key]));
        const link = sameCountAsOf(schema);
        return link === null ? [] : [{ path, link }];
    };
    return Object.entries(fields).flatMap(([key, schema]) => walk(schema, [key]));
};

const sameList = (left: readonly unknown[], right: readonly unknown[]): boolean => left.length === right.length && left.every((item, index) => item === right[index]);

const followedDocuments = (
    fields: readonly LinkedField[],
    schemaOf: (kind: string) => Record<string, ValueSchema> | null,
    leaderKey: string,
    leader: (path: string) => { before: string[]; after: string[] },
): Array<{ key: string; document: DocumentNode }> =>
    fields.flatMap((field) => {
        if (field.key === leaderKey || !field.document) return [];
        const document = mapBlocks(field.document, (node) => {
            const schema = schemaOf(typeof node.attrs?.kind === 'string' ? node.attrs.kind : '');
            if (!schema) return node;
            const value = followerLists(schema).reduce((current, list) => {
                const link = splitLinkId(list.link);
                if (!link || link.fieldKey !== leaderKey) return current;
                const { before, after } = leader(link.path);
                const stored = getAt(current, list.path);
                const own = Array.isArray(stored) ? stored : [];
                const next = followEntries(own, before, after);
                return sameList(own, next) ? current : (setAt(current, list.path, next) as Record<string, unknown>);
            }, blockValue(node));
            return value === blockValue(node) ? node : { ...node, attrs: { ...node.attrs, value } };
        });
        return document === field.document ? [] : [{ key: field.key, document }];
    });

/**
 * Every other field a change reaches: lists that keep the same count as the changed one, and cells copied from
 * it. A resized list is itself a change, so its copies follow (objectives → results → units).
 */
export function linkedDocuments(
    fields: readonly LinkedField[],
    schemaOf: (kind: string) => Record<string, ValueSchema> | null,
    changes: readonly DocumentChange[],
): Array<{ key: string; document: DocumentNode }> {
    const current = new Map<string, DocumentNode | null | undefined>(fields.map((field) => [field.key, field.document]));
    const reached = new Map<string, DocumentNode>();
    for (const change of changes) current.set(change.key, change.after);
    const queue = [...changes];
    for (let step = 0; queue.length > 0 && step < 32; step += 1) {
        const change = queue.shift()!;
        const entries = (path: string) => {
            const after = documentEntries(change.after, path);
            return { before: change.before ? documentEntries(change.before, path) : after, after };
        };
        const reach = (derived: Array<{ key: string; document: DocumentNode }>): void => {
            for (const next of derived) {
                queue.push({ key: next.key, before: current.get(next.key), after: next.document });
                current.set(next.key, next.document);
                reached.set(next.key, next.document);
            }
        };
        const view = () => [...current].map(([key, document]) => ({ key, document }));
        reach(followedDocuments(view(), schemaOf, change.key, entries));
        reach(copiedDocuments(view(), schemaOf, change));
    }
    const initial = new Set(changes.map((change) => change.key));
    return [...reached].filter(([key]) => !initial.has(key)).map(([key, document]) => ({ key, document }));
}

/** On load, pads every follower list shorter than its leader with empty entries (never trims), with its copies. */
export function paddedDocuments(
    fields: readonly LinkedField[],
    schemaOf: (kind: string) => Record<string, ValueSchema> | null,
): Array<{ key: string; document: DocumentNode }> {
    const padded = fields.flatMap((leader) =>
        followedDocuments(fields, schemaOf, leader.key, (path) => {
            const entries = documentEntries(leader.document, path);
            return { before: entries, after: entries };
        }),
    );
    if (padded.length === 0) return [];
    const changes = padded.map((change) => ({ key: change.key, before: fields.find((field) => field.key === change.key)?.document, after: change.document }));
    const copies = linkedDocuments(fields, schemaOf, changes);
    return [...padded, ...copies];
}

