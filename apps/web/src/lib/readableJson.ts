const WIDTH = 120;
const STEP = '  ';

type Entry = [prefix: string, value: unknown];

function entriesOf(value: object): Entry[] {
    return Array.isArray(value)
        ? value.map((item): Entry => ['', item])
        : Object.entries(value)
              .filter(([, item]) => item !== undefined)
              .map(([key, item]): Entry => [`${JSON.stringify(key)}: `, item]);
}

function oneLine(value: unknown): string {
    if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
    const items = entriesOf(value).map(([prefix, item]) => prefix + oneLine(item));
    return Array.isArray(value) ? `[${items.join(', ')}]` : `{${items.join(', ')}}`;
}

function written(value: unknown, indent: string, used: number): string {
    const line = oneLine(value);
    if (value === null || typeof value !== 'object' || used + line.length <= WIDTH) return line;
    const entries = entriesOf(value);
    if (entries.length === 0) return line;
    const inner = indent + STEP;
    const lines = entries.map(([prefix, item], index) => {
        const comma = index < entries.length - 1 ? ',' : '';
        return `${inner}${prefix}${written(item, inner, inner.length + prefix.length + comma.length)}${comma}`;
    });
    const [open, close] = Array.isArray(value) ? ['[', ']'] : ['{', '}'];
    return `${open}\n${lines.join('\n')}\n${indent}${close}`;
}

export function readableJson(value: unknown): string {
    return written(value, '', 0);
}
