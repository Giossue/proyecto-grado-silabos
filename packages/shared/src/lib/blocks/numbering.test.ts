import { describe, expect, it } from 'vitest';
import { withSuggestedNumbers } from './numbering';
import type { BlockDefinition, ValueSchema } from './types';
import { emptyValue, settle } from './values';
import { filledText, resolveBlock, toDocument } from './walk';
import type { DocumentNode } from '../templateDocument';

const week: ValueSchema = {
    type: 'object',
    properties: {
        contenidos: { type: 'string', maxLength: 1000, multiline: true },
        semana: { type: 'number', maximum: 52, multipleOf: 1, numbered: true },
        acd_h: { type: 'number', maximum: 999.99, multipleOf: 0.01 },
    },
};
const fields: Record<string, ValueSchema> = {
    unidades: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
        initial: 4,
        items: { type: 'object', properties: { nombre: { type: 'string', maxLength: 1000, multiline: false }, semanas: { type: 'array', minItems: 0, maxItems: 52, initial: 4, items: week } } },
    },
};
const weeks = (rows: Array<Record<string, unknown>>) => ({ nombre: '', semanas: rows });
const numbers = (value: Record<string, unknown>) => (value.unidades as Array<{ semanas: Array<Record<string, unknown>> }>).map((unit) => unit.semanas.map((row) => row.semana));

describe('número sugerido', () => {
    it('una fila sin el número recibe el último número escrito antes, entre unidades, más uno', () => {
        const value = { unidades: [weeks([{ semana: '1' }, { semana: '5' }]), weeks([{}, { contenidos: 'x' }]), weeks([{ semana: '20' }, {}])] };

        expect(numbers(withSuggestedNumbers(fields, value))).toEqual([['1', '5'], ['6', '7'], ['20', '21']]);
    });

    it('un número borrado queda vacío y no cuenta como último número', () => {
        const value = { unidades: [weeks([{ semana: '3' }, { semana: '' }, {}])] };

        expect(numbers(withSuggestedNumbers(fields, value))).toEqual([['3', '', '4']]);
    });

    it('sin números antes, sugiere la cantidad de filas anteriores más uno', () => {
        const value = { unidades: [weeks([{ semana: '' }, { semana: 'x' }]), weeks([{}])] };

        expect(numbers(withSuggestedNumbers(fields, value))).toEqual([['', 'x'], ['3']]);
    });

    it('no cambia los campos numéricos sin «numerar» ni el valor recibido', () => {
        const value = { unidades: [weeks([{ acd_h: '2' }, { semana: '4' }])] };
        const copy = structuredClone(value);

        const result = withSuggestedNumbers(fields, value);

        expect(value).toEqual(copy);
        expect((result.unidades as Array<{ semanas: Array<Record<string, unknown>> }>)[0]!.semanas).toEqual([{ acd_h: '2', semana: '1' }, { semana: '4' }]);
    });

    it('una fila nueva viene sin el número para que reciba la sugerencia; los demás datos siguen vacíos', () => {
        expect(emptyValue(week, {})).toEqual({ contenidos: '', acd_h: '' });
        expect(emptyValue({ type: 'number', maximum: 99, multipleOf: 1 }, {})).toBe('');
        expect(settle(fields, { unidades: [weeks([{ semana: '' }])] }, {})).toEqual({ unidades: [{ nombre: '', semanas: [{ contenidos: undefined, semana: '', acd_h: undefined }] }] });
    });

    it('no sugiere un número mayor que el máximo del campo: deja la celda vacía', () => {
        const small = structuredClone(fields);
        ((small.unidades as unknown as { items: { properties: { semanas: { items: { properties: Record<string, ValueSchema> } } } } }).items.properties.semanas.items.properties.semana as { maximum: number }).maximum = 2;

        expect(numbers(withSuggestedNumbers(small, { unidades: [weeks([{}, {}, {}])] }))).toEqual([['1', '2', '']]);
        expect(numbers(withSuggestedNumbers(small, { unidades: [weeks([{ semana: '' }, { semana: 'x' }, {}])] }))).toEqual([['', 'x', '']]);
    });
});

const cell = (slot: string): DocumentNode => ({ type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'slot', attrs: { value: slot } }] }] });
const block: BlockDefinition = {
    label: 'Unidades',
    props: {},
    rules: [],
    value: fields,
    layout: [{ type: 'group', attrs: { repeat: { value: 'unidades' } }, content: [{ type: 'table', content: [{ type: 'tableRow', attrs: { repeat: { value: 'semanas' } }, content: [cell('contenidos'), cell('semana')] }] }] }] as DocumentNode[],
};
const printed = (value: Record<string, unknown>) => toDocument(resolveBlock(block, {}, value, {})).flatMap((table) => (table.content ?? []).map((row) => (row.content ?? []).map((item) => item.content?.[0]?.content?.[0]?.text ?? '')));

describe('número sugerido en el documento', () => {
    it('al dibujar el bloque, una fila sin el número muestra el sugerido y uno borrado queda vacío', () => {
        expect(printed({ unidades: [weeks([{ contenidos: 'A' }, { contenidos: 'B', semana: '' }]), weeks([{}])] })).toEqual([['A', '1'], ['B', ''], ['', '2']]);
    });

    it('el número de la semana solo no cuenta como texto escrito', () => {
        const filled = (value: Record<string, unknown>) => filledText(resolveBlock(block, {}, value, {}));

        expect(filled({ unidades: [weeks([{}, {}]), weeks([{ semana: '3' }])] })).toBe('');
        expect(filled({ unidades: [weeks([{ contenidos: 'Tema', semana: '1' }])] })).toBe('Tema');
    });
});
