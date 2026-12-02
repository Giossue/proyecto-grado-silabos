import { describe, expect, it } from 'vitest';
import type { DocumentNode } from '../templateDocument';
import { copiedDocuments, copyColumns, copyEntries, documentEntries, documentFilledCount, entriesAt, filledCount, followEntries, linkedDocuments, paddedDocuments, sameCountAsOf, schemaAt, splitLinkId } from './linkedLists';
import type { ValueSchema } from './types';

const text = (extra: Record<string, unknown> = {}): ValueSchema => ({ type: 'string', maxLength: 500, multiline: true, ...extra }) as ValueSchema;
const results: Record<string, ValueSchema> = {
    resultados: { type: 'array', title: 'resultado', minItems: 1, maxItems: 8, initial: 1, items: text(), sameCountAs: 'objetivos_especificos/objetivos' } as ValueSchema,
};
const units: Record<string, ValueSchema> = {
    unidades: {
        type: 'array',
        minItems: 1,
        maxItems: 8,
        initial: 1,
        items: {
            type: 'object',
            properties: {
                nombre: text(),
                resultado: text({ copyFrom: 'resultados_aprendizaje/resultados' }),
                semanas: { type: 'array', minItems: 1, maxItems: 4, initial: 1, items: { type: 'object', properties: { contenidos: text() } } },
            },
        },
    },
};
const goals: Record<string, ValueSchema> = { objetivos: { type: 'array', title: 'objetivo', minItems: 1, maxItems: 8, initial: 1, items: text() } as ValueSchema };
const schemas: Record<string, Record<string, ValueSchema>> = { objetivos_especificos: goals, resultados_aprendizaje: results, unidades: units };
const schemaOf = (kind: string) => schemas[kind] ?? null;

const block = (kind: string, value: Record<string, unknown>): DocumentNode => ({ type: 'doc', content: [{ type: 'documentBlock', attrs: { kind, props: {}, value } }] });
const unitRows = (...cells: string[]) => ({ unidades: cells.map((resultado) => ({ nombre: 'U', resultado, semanas: [{ contenidos: '' }] })) });
const unitCells = (document: DocumentNode): string[] => entriesAt(document.content![0]!.attrs!.value, 'unidades.resultado');

describe('linked lists', () => {
    it('splits a link id into field key and path', () => {
        expect(splitLinkId('resultados_aprendizaje/resultados')).toEqual({ fieldKey: 'resultados_aprendizaje', path: 'resultados' });
        expect(splitLinkId('solo_clave')).toBeNull();
    });

    it('finds the copied columns of a block and the list it must match in count', () => {
        expect(copyColumns(units)).toEqual([{ path: 'unidades.resultado', from: 'resultados_aprendizaje/resultados' }]);
        expect(copyColumns(results)).toEqual([]);
        expect(sameCountAsOf(results.resultados!)).toBe('objetivos_especificos/objetivos');
        expect(sameCountAsOf(units.unidades!)).toBeNull();
    });

    it('reads the entries of a list path in order and counts the filled ones', () => {
        expect(entriesAt({ resultados: ['A', '', 'C'] }, 'resultados')).toEqual(['A', '', 'C']);
        expect(entriesAt(unitRows('R1', 'R2'), 'unidades.resultado')).toEqual(['R1', 'R2']);
        expect(filledCount({ resultados: ['A', ' ', 'C'] }, 'resultados')).toBe(2);
        expect(filledCount({}, 'resultados')).toBe(0);
    });

    it('copies the new source entry into an empty cell', () => {
        const next = copyEntries(unitRows('', ''), 'unidades.resultado', ['', ''], ['Nuevo 1', 'Nuevo 2']);
        expect(entriesAt(next, 'unidades.resultado')).toEqual(['Nuevo 1', 'Nuevo 2']);
    });

    it('copies the new source entry into a cell that still holds the old one', () => {
        const next = copyEntries(unitRows('Viejo 1 ', 'Viejo 2'), 'unidades.resultado', ['Viejo 1', 'Viejo 2'], ['Viejo 1x', 'Viejo 2']);
        expect(entriesAt(next, 'unidades.resultado')).toEqual(['Viejo 1x', 'Viejo 2']);
    });

    it('leaves a cell the teacher changed', () => {
        const before = unitRows('Escrito por el docente');
        const next = copyEntries(before, 'unidades.resultado', ['Viejo'], ['Nuevo']);
        expect(next).toBe(before);
    });

    it('never adds or removes rows', () => {
        const next = copyEntries(unitRows('A'), 'unidades.resultado', ['A', 'B'], ['A2', 'B2', 'C2']);
        expect(entriesAt(next, 'unidades.resultado')).toEqual(['A2']);
        const shrunk = copyEntries(unitRows('A', 'B'), 'unidades.resultado', ['A', 'B'], ['A']);
        expect(entriesAt(shrunk, 'unidades.resultado')).toEqual(['A', '']);
    });

    it('reads the entries of a field document across its blocks', () => {
        expect(documentEntries(block('resultados_aprendizaje', { resultados: ['A', 'B'] }), 'resultados')).toEqual(['A', 'B']);
        expect(documentEntries(null, 'resultados')).toEqual([]);
        expect(documentFilledCount(block('resultados_aprendizaje', { resultados: ['A', '', 'C'] }), 'resultados')).toBe(2);
    });

    it('finds the schema at a link path, through lists', () => {
        expect(schemaAt(results, 'resultados')?.title).toBe('resultado');
        expect(schemaAt(units, 'unidades.resultado')?.type).toBe('string');
        expect(schemaAt(units, 'unidades.falta')).toBeNull();
    });

    it('updates only the fields whose block copies from the changed field', () => {
        const fields = [
            { key: 'resultados_aprendizaje', document: block('resultados_aprendizaje', { resultados: ['A', 'B'] }) },
            { key: 'unidades', document: block('unidades', unitRows('A', 'Editado')) },
            { key: 'otro', document: block('resultados_aprendizaje', { resultados: ['A'] }) },
        ];
        const changed = copiedDocuments(fields, schemaOf, {
            key: 'resultados_aprendizaje',
            before: fields[0]!.document,
            after: block('resultados_aprendizaje', { resultados: ['A nuevo', 'B nuevo'] }),
        });
        expect(changed.map((field) => field.key)).toEqual(['unidades']);
        expect(unitCells(changed[0]!.document)).toEqual(['A nuevo', 'Editado']);
    });

    it('returns nothing when the change does not reach any copied cell', () => {
        const fields = [{ key: 'unidades', document: block('unidades', unitRows('Editado')) }];
        expect(copiedDocuments(fields, schemaOf, { key: 'resultados_aprendizaje', before: null, after: block('resultados_aprendizaje', { resultados: ['X'] }) })).toEqual([]);
        expect(copiedDocuments(fields, schemaOf, { key: 'otro_campo', before: null, after: block('resultados_aprendizaje', { resultados: ['X'] }) })).toEqual([]);
    });

    it('inserts an empty follower entry where the leader gained one', () => {
        expect(followEntries(['R1', 'R2'], ['O1', 'O2'], ['O1', 'O2', ''])).toEqual(['R1', 'R2', '']);
        expect(followEntries(['R1', 'R2'], ['O1', 'O2'], ['O1', '', 'O2'])).toEqual(['R1', '', 'R2']);
    });

    it('removes the follower entry at the index the leader lost', () => {
        expect(followEntries(['R1', 'R2', 'R3'], ['O1', 'O2', 'O3'], ['O1', 'O3'])).toEqual(['R1', 'R3']);
        expect(followEntries(['R1', 'R2', 'R3'], ['O1', 'O2', 'O3'], ['O2', 'O3'])).toEqual(['R2', 'R3']);
    });

    it('pads a shorter follower and keeps extra legacy entries', () => {
        expect(followEntries(['R1'], ['O1', 'O2', 'O3'], ['O1', 'O2', 'O3'])).toEqual(['R1', '', '']);
        expect(followEntries(['R1', 'R2', 'R3'], ['O1'], ['O1', 'O2'])).toEqual(['R1', '', 'R2', 'R3']);
        expect(followEntries(['R1', 'R2', 'R3'], ['O1', 'O2'], ['O1', 'O2'])).toEqual(['R1', 'R2', 'R3']);
    });

    it('resizes the follower field and chains the change into the copied cells', () => {
        const fields = [
            { key: 'objetivos_especificos', document: block('objetivos_especificos', { objetivos: ['O1', 'O2', 'O3'] }) },
            { key: 'resultados_aprendizaje', document: block('resultados_aprendizaje', { resultados: ['R1', 'R2', 'R3'] }) },
            { key: 'unidades', document: block('unidades', unitRows('R1', 'R2', 'R3')) },
        ];
        const changed = linkedDocuments(fields, schemaOf, [
            { key: 'objetivos_especificos', before: fields[0]!.document, after: block('objetivos_especificos', { objetivos: ['O1', 'O3'] }) },
        ]);
        expect(changed.map((field) => field.key)).toEqual(['resultados_aprendizaje', 'unidades']);
        expect(documentEntries(changed[0]!.document, 'resultados')).toEqual(['R1', 'R3']);
        expect(unitCells(changed[1]!.document)).toEqual(['R1', 'R3', '']);
    });

    it('does not resize the follower when the leader only changes its text', () => {
        const fields = [
            { key: 'objetivos_especificos', document: block('objetivos_especificos', { objetivos: ['O1'] }) },
            { key: 'resultados_aprendizaje', document: block('resultados_aprendizaje', { resultados: ['R1'] }) },
        ];
        expect(linkedDocuments(fields, schemaOf, [{ key: 'objetivos_especificos', before: fields[0]!.document, after: block('objetivos_especificos', { objetivos: ['O1 nuevo'] }) }])).toEqual([]);
    });

    it('pads a follower shorter than its leader on load, never trimming text', () => {
        const fields = [
            { key: 'objetivos_especificos', document: block('objetivos_especificos', { objetivos: ['O1', 'O2', 'O3'] }) },
            { key: 'resultados_aprendizaje', document: block('resultados_aprendizaje', { resultados: ['R1'] }) },
            { key: 'unidades', document: block('unidades', unitRows('R1')) },
        ];
        const padded = paddedDocuments(fields, schemaOf);
        expect(padded.map((field) => field.key)).toEqual(['resultados_aprendizaje']);
        expect(documentEntries(padded[0]!.document, 'resultados')).toEqual(['R1', '', '']);
        const longer = [fields[0]!, { key: 'resultados_aprendizaje', document: block('resultados_aprendizaje', { resultados: ['R1', 'R2', 'R3', 'R4'] }) }];
        expect(paddedDocuments(longer, schemaOf)).toEqual([]);
    });
});
