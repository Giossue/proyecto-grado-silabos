import { describe, expect, it } from 'vitest';
import type { ValueSchema } from './blocks/types';
import { blockColumnPath, optionsForTarget, optionTargetId, optionTargets, type OptionTargetDefinition, type OptionTargetSection } from './optionBank';

const text = (title: string, multiline = false): ValueSchema => ({ type: 'string', title, maxLength: 1000, multiline });
const hours: ValueSchema = { type: 'number', title: 'ACD', maximum: 99, multipleOf: 1 };
const choice: ValueSchema = { type: 'string', title: 'Nivel', oneOf: [{ const: 'alto', title: 'Alto' }] };

const definition: OptionTargetDefinition = {
    blocks: {
        unidades: {
            value: {
                unidades: {
                    type: 'array', minItems: 1, maxItems: 8, initial: 1,
                    items: {
                        type: 'object',
                        properties: {
                            nombre: text('Nombre de la unidad'),
                            semanas: { type: 'array', minItems: 1, maxItems: 20, initial: 1, items: { type: 'object', properties: { contenidos: text('Contenidos temáticos', true), acd_h: hours } } },
                        },
                    },
                },
            },
        },
        contribucion_perfil: {
            value: { filas: { type: 'array', minItems: 1, maxItems: 10, initial: 1, items: { type: 'object', properties: { resultado: text('Resultado', true), nivel: choice } } } },
        },
        identificacion: {
            value: { disability: { type: 'object', properties: { answer: choice, description: text('Breve descripción', true) } } },
        },
    },
};

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', content });
const block = (kind: string) => ({ type: 'documentBlock', attrs: { kind, props: {}, value: {} } });
const response = (kind: string) => ({ type: 'response', attrs: { kind, options: [] } });

const sections: OptionTargetSection[] = [
    {
        title: '1. Identificación',
        fields: [
            { key: 'asignatura', label: '', quien_llena: 'carrera', content: doc(block('identificacion')) },
            { key: 'nombre_campus', label: 'Campus', quien_llena: 'carrera', content: doc(paragraph(response('una'))) },
            { key: 'correquisitos', label: 'Correquisitos', quien_llena: 'carrera', content: doc(paragraph({ type: 'text', text: 'Ninguno' })) },
            { key: 'formacion', label: 'Formación', quien_llena: 'carrera', content: doc({ type: 'paragraph' }) },
        ],
    },
    { title: '5. Habilidades', fields: [{ key: 'habilidades_blandas', label: 'Habilidades blandas', quien_llena: 'carrera', content: null }] },
    { title: '6. Unidades', fields: [{ key: 'unidades', label: 'Unidades', quien_llena: 'carrera', content: doc(block('unidades')) }] },
    {
        title: '8. Evaluación',
        fields: [
            { key: 'indicadores', label: 'Indicadores', quien_llena: 'institucional', content: doc(paragraph({ type: 'text', text: 'Fijo' })) },
            { key: 'escala', label: 'Escala', quien_llena: 'carrera', content: doc({ type: 'table', content: [] }) },
            { key: 'abierta', label: 'Abierta', quien_llena: 'carrera', content: doc(paragraph(response('texto'))) },
        ],
    },
    { title: '9. Perfil', fields: [{ key: 'contribucion_perfil', label: 'Resultados', quien_llena: 'carrera', content: doc(block('contribucion_perfil'), block('sin_definir')) }] },
];

describe('banco de opciones', () => {
    it('arma el id del destino con la clave del campo y la ruta de la columna', () => {
        expect(optionTargetId('habilidades_blandas')).toBe('habilidades_blandas');
        expect(optionTargetId('unidades', 'unidades.semanas.contenidos')).toBe('unidades/unidades.semanas.contenidos');
        expect(optionTargetId('unidades', '')).toBe('unidades');
    });

    it('convierte la ruta concreta de una celda en la ruta de su columna, sin los índices', () => {
        expect(blockColumnPath(['unidades', 0, 'semanas', 2, 'contenidos'])).toBe('unidades.semanas.contenidos');
        expect(blockColumnPath(['disability', 'description'])).toBe('disability.description');
        expect(optionTargetId('unidades', blockColumnPath(['unidades', 1, 'nombre']))).toBe('unidades/unidades.nombre');
    });

    it('lista los campos de texto libre y las columnas de texto de los bloques, sin lo institucional, lo de elegir, las horas ni las tablas', () => {
        expect(optionTargets(definition, sections)).toEqual([
            { id: 'asignatura/disability.description', label: '1. Identificación — Breve descripción', group: '1. Identificación' },
            { id: 'correquisitos', label: 'Correquisitos', group: '1. Identificación' },
            { id: 'formacion', label: 'Formación', group: '1. Identificación' },
            { id: 'habilidades_blandas', label: 'Habilidades blandas', group: '5. Habilidades' },
            { id: 'unidades/unidades.nombre', label: 'Unidades — Nombre de la unidad', group: '6. Unidades' },
            { id: 'unidades/unidades.semanas.contenidos', label: 'Unidades — Contenidos temáticos', group: '6. Unidades' },
            { id: 'abierta', label: 'Abierta', group: '8. Evaluación' },
            { id: 'contribucion_perfil/filas.resultado', label: 'Resultados — Resultado', group: '9. Perfil' },
        ]);
    });

    it('una lista de entradas de texto es un destino con la ruta de la lista, y su campo deja de ser texto libre', () => {
        const lists: OptionTargetDefinition = {
            blocks: { objetivos_especificos: { value: { objetivos: { type: 'array', minItems: 1, maxItems: 8, initial: 1, items: { type: 'string', maxLength: 1000, multiline: true } } } } },
        };
        const fields: OptionTargetSection[] = [{ title: '3. Objetivos', fields: [{ key: 'objetivos_especificos', label: 'Objetivos específicos', quien_llena: 'carrera', content: doc(block('objetivos_especificos')) }] }];
        expect(optionTargets(lists, fields)).toEqual([{ id: 'objetivos_especificos/objetivos', label: 'Objetivos específicos', group: '3. Objetivos' }]);
        expect(optionTargetId('objetivos_especificos', blockColumnPath(['objetivos', 2]))).toBe('objetivos_especificos/objetivos');
    });

    it('da en orden, sin repetir, todas las opciones de las entradas marcadas en un destino', () => {
        const bank = [
            { id: 'a', options: ['Uno', 'Dos'], targets: ['habilidades_blandas'] },
            { id: 'b', options: ['Tres', 'Uno'], targets: ['unidades/unidades.semanas.contenidos', 'habilidades_blandas'] },
        ];
        expect(optionsForTarget(bank, 'habilidades_blandas')).toEqual(['Uno', 'Dos', 'Tres']);
        expect(optionsForTarget(bank, 'unidades/unidades.semanas.contenidos')).toEqual(['Tres', 'Uno']);
        expect(optionsForTarget(bank, 'otro')).toEqual([]);
    });
});
