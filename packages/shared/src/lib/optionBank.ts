import { isText, type ValueSchema } from './blocks/types';
import { RESPONSE_NODE, FREE_TEXT_KIND } from './responseKinds';
import type { DocumentNode } from './templateDocument';

export const INSTITUTIONAL_RESPONSIBLE = 'institucional';
export const OPTION_TEXT_MAX = 1000;
export const OPTION_ENTRY_OPTIONS_MAX = 50;
export const OPTION_NAME_MAX = 120;

export type OptionTarget = { id: string; label: string; group: string };
export type OptionBankEntry = { id: string; options: string[]; targets: string[] };
export type NamedOptionEntry = OptionBankEntry & { name: string | null };
export type OptionTargetField = { key: string; label: string; quien_llena: string; content: unknown };
export type OptionTargetSection = { title: string; fields: OptionTargetField[] };
export type OptionTargetDefinition = { blocks?: Record<string, unknown> };

/**
 * Banco de opciones de la carrera: entradas con varias opciones y los destinos donde el docente escribe texto.
 *
 * Un destino es un id de texto:
 * - Campo de texto libre: la clave del campo (`habilidades_blandas`).
 * - Columna de una tabla de bloque (`documentBlock`): `clave_campo/ruta`, donde `ruta` son los nombres de propiedad
 *   desde la raíz del valor del bloque, sin los índices de las listas, unidos con «.» (`unidades/unidades.semanas.contenidos`).
 *
 * La web calcula el id de la celda enfocada con `optionTargetId(fieldKey, blockColumnPath(path))`, donde `path` es la ruta
 * concreta que usa BlockForm (`['unidades', 0, 'semanas', 2, 'contenidos']` → `unidades.semanas.contenidos`).
 */
export const optionTargetId = (fieldKey: string, path?: string): string => (path === undefined || path === '' ? fieldKey : `${fieldKey}/${path}`);

export const blockColumnPath = (schemaPath: ReadonlyArray<string | number>): string =>
    schemaPath.filter((segment): segment is string => typeof segment === 'string').join('.');

export const optionsForTarget = (bank: readonly Pick<OptionBankEntry, 'options' | 'targets'>[], targetId: string): string[] => [
    ...new Set(bank.filter((entry) => entry.targets.includes(targetId)).flatMap((entry) => entry.options)),
];

const isNode = (value: unknown): value is DocumentNode => typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';

const childrenOf = (node: unknown): DocumentNode[] => (isNode(node) && Array.isArray(node.content) ? node.content.filter(isNode) : []);

const leaves = (node: DocumentNode): DocumentNode[] => {
    const children = childrenOf(node);
    return children.length === 0 ? [node] : children.flatMap(leaves);
};

const writable = (node: DocumentNode): boolean => {
    if (childrenOf(node).length === 0) return node.type !== RESPONSE_NODE && node.type !== 'variable';
    return leaves(node).some((leaf) => leaf.type === 'text' || (leaf.type === RESPONSE_NODE && leaf.attrs?.kind === FREE_TEXT_KIND));
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const blockValue = (block: unknown): Record<string, ValueSchema> => (isRecord(block) && isRecord(block.value) ? (block.value as Record<string, ValueSchema>) : {});

const textColumns = (schema: ValueSchema, path: string[]): Array<{ path: string; title: string }> => {
    if (!isRecord(schema)) return [];
    if (schema.type === 'object') return isRecord(schema.properties) ? Object.entries(schema.properties).flatMap(([key, child]) => textColumns(child, [...path, key])) : [];
    if (schema.type === 'array') return isText(schema.items) ? [{ path: path.join('.'), title: '' }] : textColumns(schema.items, path);
    return isText(schema) ? [{ path: path.join('.'), title: schema.title ?? path[path.length - 1] ?? '' }] : [];
};

const blockKinds = (content: unknown): string[] =>
    childrenOf(content)
        .filter((node) => node.type === 'documentBlock' && typeof node.attrs?.kind === 'string')
        .map((node) => String(node.attrs?.kind));

const hasFreeText = (content: unknown): boolean => {
    const nodes = childrenOf(content);
    if (nodes.length === 0) return true;
    return nodes.some((node) => node.type !== 'documentBlock' && node.type !== 'table' && writable(node));
};

export function optionTargets(definition: OptionTargetDefinition, sections: readonly OptionTargetSection[]): OptionTarget[] {
    const targets: OptionTarget[] = [];
    const seen = new Set<string>();
    const add = (target: OptionTarget): void => {
        if (seen.has(target.id)) return;
        seen.add(target.id);
        targets.push(target);
    };
    for (const section of sections) {
        for (const field of section.fields) {
            if (field.quien_llena === INSTITUTIONAL_RESPONSIBLE || field.key === '') continue;
            const label = field.label.trim() === '' ? section.title : field.label;
            if (hasFreeText(field.content)) add({ id: optionTargetId(field.key), label, group: section.title });
            for (const kind of blockKinds(field.content)) {
                for (const [key, schema] of Object.entries(blockValue(definition.blocks?.[kind]))) {
                    for (const column of textColumns(schema, [key])) add({ id: optionTargetId(field.key, column.path), label: column.title === '' ? label : `${label} — ${column.title}`, group: section.title });
                }
            }
        }
    }
    return targets;
}
