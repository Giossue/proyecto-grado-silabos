import type { Path } from './scope';
import type { NumberSchema, ValueSchema } from './types';
import { getAt, setAt } from './values';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

type Numbered = { path: Path; schema: NumberSchema };

const numberedPaths = (schema: ValueSchema, path: Path): Numbered[] => {
    if (schema.type === 'number') return schema.numbered === true ? [{ path, schema }] : [];
    if (schema.type === 'object') return Object.entries(schema.properties).flatMap(([key, field]) => numberedPaths(field, [...path, key]));
    if (schema.type === 'array') return numberedPaths(schema.items, [...path, '*']);
    return [];
};

const places = (value: unknown, path: Path, done: Path = []): Path[] => {
    const at = path.findIndex((segment) => segment === '*');
    if (at < 0) return isRecord(getAt(value, [...done, ...path.slice(0, -1)])) ? [[...done, ...path]] : [];
    const list = getAt(value, [...done, ...path.slice(0, at)]);
    if (!Array.isArray(list)) return [];
    return list.flatMap((_, index) => places(value, path.slice(at + 1), [...done, ...path.slice(0, at), index]));
};

const written = (cell: unknown): number | null => {
    const text = typeof cell === 'number' ? String(cell) : typeof cell === 'string' ? cell.trim() : '';
    return /^\d+$/.test(text) ? Number(text) : null;
};

export const withSuggestedNumbers = (fields: Record<string, ValueSchema>, value: Record<string, unknown>): Record<string, unknown> => {
    let next: unknown = value;
    for (const { path, schema } of numberedPaths({ type: 'object', properties: fields }, [])) {
        let last: number | null = null;
        places(next, path).forEach((place, before) => {
            const cell = getAt(next, place);
            if (cell !== undefined) {
                last = written(cell) ?? last;
                return;
            }
            const suggested = last === null ? before + 1 : last + 1;
            if (suggested > schema.maximum) {
                next = setAt(next, place, '');
                return;
            }
            last = suggested;
            next = setAt(next, place, String(suggested));
        });
    }
    return next as Record<string, unknown>;
};
