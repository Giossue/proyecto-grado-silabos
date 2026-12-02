import { describe, expect, it } from 'vitest';
import type { BlockDefinition } from './types';
import { filledText, resolveBlock, toDocument } from './walk';
import type { DocumentNode } from '../templateDocument';

const units: BlockDefinition = {
    label: 'Unidades',
    props: {},
    rules: [],
    value: {
        unidades: {
            type: 'array',
            minItems: 1,
            maxItems: 8,
            initial: 2,
            items: {
                type: 'object',
                properties: {
                    nombre: { type: 'string', maxLength: 100, multiline: false },
                    contenidos: { type: 'string', maxLength: 100, multiline: true, help: 'Tema(s):\nSubtemas' },
                },
            },
        },
    },
    layout: [
        {
            type: 'group',
            attrs: { repeat: { value: 'unidades', note: '(Se implementarán tantos cuadros como unidades tenga la asignatura)' } },
            content: [{ type: 'paragraph', content: [{ type: 'slot', attrs: { value: 'nombre' } }, { type: 'slot', attrs: { value: 'contenidos' } }] }],
        },
    ],
};

const value = { unidades: [{ nombre: 'Uno', contenidos: '' }, { nombre: 'Dos', contenidos: 'Tema 2' }] };
const text = (nodes: DocumentNode[]): string[] => nodes.map((node) => (node.content ?? []).map((child) => child.text ?? '').join('|'));

describe('vista de la plantilla', () => {
    it('muestra una sola repetición con la nota de la plantilla y la ayuda en lo vacío', () => {
        const shown = toDocument(resolveBlock(units, {}, value, {}, { template: true }));

        expect(text(shown)).toEqual(['Uno|Tema(s):\nSubtemas', '(Se implementarán tantos cuadros como unidades tenga la asignatura)']);
    });

    it('muestra una repetición vacía con la nota cuando la lista no tiene elementos', () => {
        const shown = toDocument(resolveBlock(units, {}, { unidades: [] }, {}, { template: true }));

        expect(text(shown)).toEqual(['Tema(s):\nSubtemas', '(Se implementarán tantos cuadros como unidades tenga la asignatura)']);
    });

    it('el documento del sílabo repite todo, sin la nota ni la ayuda', () => {
        const resolved = resolveBlock(units, {}, value, {});

        expect(text(toDocument(resolved))).toEqual(['Uno', 'Dos|Tema 2']);
        expect(filledText(resolved)).toBe('Uno Dos Tema 2');
    });
});
