import { describe, expect, it } from 'vitest';
import { appliesToSubject, optionGroupsForTarget, optionsForTarget, optionTargets, withKnownSubjects, withKnownTargets, type OptionTargetSection } from './optionBank';

const doc = (...content: unknown[]) => ({ type: 'doc', content });
const paragraph = (...content: unknown[]) => ({ type: 'paragraph', ...(content.length ? { content } : {}) });
const response = (kind: string, extra: object = {}) => ({ type: 'response', attrs: { kind, options: [], ...extra } });

const sections: OptionTargetSection[] = [
    {
        title: 'Plan',
        fields: [
            { key: 'resumen', label: 'Resumen', quien_llena: 'docente', content: doc(paragraph(response('texto'))) },
            { key: 'sintesis', label: 'Síntesis', quien_llena: 'docente', content: doc(paragraph()) },
            { key: 'tema', label: 'Tema', quien_llena: 'docente', content: doc(paragraph(response('texto', { singleLine: true }))) },
            { key: 'metodos', label: 'Métodos', quien_llena: 'docente', content: doc(paragraph(response('lista'))) },
            { key: 'modalidad', label: 'Modalidad', quien_llena: 'docente', content: doc(paragraph(response('una'))) },
            { key: 'recursos', label: 'Recursos', quien_llena: 'docente', content: doc(paragraph(response('varias'))) },
            { key: 'horas', label: 'Horas', quien_llena: 'docente', content: doc(paragraph(response('numero'))) },
            { key: 'inicio', label: 'Inicio', quien_llena: 'docente', content: doc(paragraph(response('fecha'))) },
            { key: 'unidades', label: 'Unidades', quien_llena: 'docente', content: doc(paragraph(response('tabla'))) },
        ],
    },
    {
        title: 'Evaluación',
        fields: [
            { key: 'escala', label: 'Escala', quien_llena: 'institucional', content: doc(paragraph(response('tabla'))) },
            { key: 'criterios', label: '', quien_llena: 'docente', content: doc(paragraph(response('texto'))) },
        ],
    },
];

describe('banco de opciones', () => {
    it('ofrece solo las preguntas donde el docente escribe: Párrafo, Respuesta corta y Varias respuestas, nunca tablas, celdas ni lo de elegir', () => {
        expect(optionTargets(sections)).toEqual([
            { id: 'resumen', label: 'Resumen', group: 'Plan' },
            { id: 'sintesis', label: 'Síntesis', group: 'Plan' },
            { id: 'tema', label: 'Tema', group: 'Plan' },
            { id: 'metodos', label: 'Métodos', group: 'Plan' },
            { id: 'criterios', label: 'Evaluación', group: 'Evaluación' },
        ]);
    });

    it('da en orden, sin repetir, todas las opciones de los grupos marcados en una pregunta', () => {
        const bank = [
            { id: 'a', options: ['Uno', 'Dos'], targets: ['resumen'] },
            { id: 'b', options: ['Tres', 'Uno'], targets: ['tema', 'resumen'] },
        ];
        expect(optionsForTarget(bank, 'resumen')).toEqual(['Uno', 'Dos', 'Tres']);
        expect(optionsForTarget(bank, 'tema')).toEqual(['Tres', 'Uno']);
        expect(optionsForTarget(bank, 'otro')).toEqual([]);
    });

    it('desmarca las preguntas que ya no están o donde ya no se escribe, sin tocar las opciones', () => {
        const bank = [
            { id: 'a', name: 'Métodos', options: ['Uno'], targets: ['metodos', 'ya_no_esta', 'horas'] },
            { id: 'b', name: null, options: ['Dos'], targets: ['unidades/unidades.semanas.contenidos'] },
        ];
        expect(withKnownTargets(bank, optionTargets(sections))).toEqual([
            { id: 'a', name: 'Métodos', options: ['Uno'], targets: ['metodos'] },
            { id: 'b', name: null, options: ['Dos'], targets: [] },
        ]);
    });
});

describe('para qué materias es un grupo', () => {
    const algebra = { id: 'algebra', cycle: 1 };
    const calidad = { id: 'calidad', cycle: 8 };

    it('sin ciclos ni materias es para todas', () => {
        expect([algebra, calidad, { id: 'suelta', cycle: null }].map((subject) => appliesToSubject({ cycles: [], subjects: [] }, subject))).toEqual([true, true, true]);
    });

    it('con ciclos o materias es para las de esos ciclos y las elegidas', () => {
        const scope = { cycles: [1, 2, 3], subjects: ['calidad'] };
        expect([algebra, calidad, { id: 'redes', cycle: 6 }, { id: 'suelta', cycle: null }].map((subject) => appliesToSubject(scope, subject))).toEqual([true, true, false, false]);
    });

    it('quita las materias que ya no están, sin tocar los ciclos', () => {
        expect(withKnownSubjects([{ id: 'g', cycles: [2], subjects: ['algebra', 'borrada'] }], [{ id: 'algebra' }])).toEqual([{ id: 'g', cycles: [2], subjects: ['algebra'] }]);
    });
});

describe('opciones por grupo', () => {
    const bank = [
        { id: 'a', name: 'Metodologías', options: ['Debate', 'Aula invertida'], targets: ['resumen'] },
        { id: 'b', name: '  ', options: ['Debate', 'Taller'], targets: ['resumen', 'tema'] },
        { id: 'c', name: 'Evaluación', options: ['Rúbrica'], targets: ['tema'] },
        { id: 'd', name: 'Repetido', options: ['Debate'], targets: ['resumen'] },
    ];

    it('devuelve un grupo por entrada del banco, en orden, con su nombre', () => {
        expect(optionGroupsForTarget(bank, 'tema')).toEqual([
            { name: null, options: ['Debate', 'Taller'] },
            { name: 'Evaluación', options: ['Rúbrica'] },
        ]);
    });

    it('no repite una opción ya ofrecida por un grupo anterior y quita los grupos que quedan vacíos', () => {
        expect(optionGroupsForTarget(bank, 'resumen')).toEqual([
            { name: 'Metodologías', options: ['Debate', 'Aula invertida'] },
            { name: null, options: ['Taller'] },
        ]);
    });

    it('ofrece las mismas opciones que la lista plana, sin repetir', () => {
        expect(optionGroupsForTarget(bank, 'resumen').flatMap((group) => group.options)).toEqual(optionsForTarget(bank, 'resumen'));
    });

    it('da una lista vacía para un campo que ningún grupo usa', () => {
        expect(optionGroupsForTarget(bank, 'otro')).toEqual([]);
    });
});
