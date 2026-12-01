import { describe, expect, it } from 'vitest';
import { RESPONSE_KINDS, RESPONSE_OPTION_LENGTH, TEACHER_LOCKED, TEACHER_OPTIONS, TEACHER_OPTIONS_EMPTY, TEACHER_OPTIONS_INVALID, TEACHER_OPTIONS_LOCKED, TEMPLATE_ACCEPTED, cleanTeacherOptions, teacherLockedEmpty, teacherChoiceOf, teacherOptionsProblem, withTeacherChoice, teacherFillsAllowed, emptyResponse, responseRequired, responseSetting, nextOptionKey, responseAnswered, responseAttrs, responseHasOptions, responseKindOptions, responseLabel, responseLines, responseNeedsOptions, responseSchema, responseSettingNames, keptAnswer, responseAdjustable, sameResponseOptions } from './responseKinds';
import type { DocumentNode } from './templateDocument';

const options = [{ const: 'o1', title: 'Presencial' }, { const: 'o2', title: 'En línea' }];
const node = (kind: string, value: unknown, list = options): DocumentNode => ({ type: 'response', attrs: { kind, options: list, value: value as never } });

describe('Catálogo de tipos de respuesta', () => {
    it('ofrece texto libre, elegir una y elegir varias, sin número, texto corto ni fecha', () => {
        expect(Object.keys(RESPONSE_KINDS)).toEqual(['texto', 'una', 'varias']);
        expect(responseKindOptions.map((kind) => kind.label)).toEqual(['Texto libre', 'Elegir una', 'Elegir varias']);
        expect(responseHasOptions('texto')).toBe(false);
        expect(responseHasOptions('numero')).toBe(false);
        expect(responseHasOptions('una')).toBe(true);
        expect(responseHasOptions('varias')).toBe(true);
    });

    it('cada tipo usa el esquema de valores de los bloques', () => {
        expect(responseSchema('texto', [])).toMatchObject({ type: 'string', maxLength: 3000, multiline: true });
        expect(responseSchema('numero', [])).toBeNull();
        expect(responseSchema('una', options)).toMatchObject({ type: 'string', oneOf: options });
        expect(responseSchema('varias', options)).toMatchObject({ type: 'array', items: { type: 'string', oneOf: options } });
    });

    it('una respuesta nueva empieza sin contestar y avisa si le faltan opciones', () => {
        expect(emptyResponse('texto')).toEqual({ type: 'response', attrs: { kind: 'texto', options: [], value: '' } });
        expect(emptyResponse('una', options).attrs).toEqual({ kind: 'una', options, value: null });
        expect(emptyResponse('varias').attrs).toEqual({ kind: 'varias', options: [], value: [] });
        expect(responseNeedsOptions(responseAttrs(emptyResponse('varias')))).toBe(true);
        expect(responseNeedsOptions(responseAttrs(emptyResponse('texto')))).toBe(false);
        expect(responseAnswered(responseAttrs(emptyResponse('una', options)))).toBe(false);
        expect(nextOptionKey(options)).toBe('o3');
        expect(nextOptionKey([])).toBe('o1');
    });

    it('lo contestado se lee como texto', () => {
        expect(responseLines(responseAttrs(node('texto', '12,5', [])))).toEqual(['12,5']);
        expect(responseLines(responseAttrs(node('una', 'o2')))).toEqual(['En línea']);
        expect(responseLines(responseAttrs(node('varias', ['o2', 'o1'])))).toEqual(['En línea', 'Presencial']);
        expect(responseLines(responseAttrs(node('una', null)))).toEqual([]);
        expect(responseLabel(responseAttrs(node('una', null)))).toBe('Elegir una: Presencial · En línea');
        expect(responseLabel(responseAttrs(node('texto', '', [])))).toBe('Texto libre');
        expect(responseLabel(responseAttrs(node('varias', [], [])))).toBe('Elegir varias: sin opciones');
    });

    it('un «Texto libre» guardado con «Caracteres máximos» se lee sin ese límite: queda en 3000', () => {
        const old = responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', maxLength: 200 } });
        expect(old).not.toHaveProperty('maxLength');
        expect(responseSettingNames('texto')).toEqual(['required', 'help']);
        expect(responseSchema('texto', [], old)).toMatchObject({ maxLength: 3000 });
    });

    it('los ajustes de cada respuesta solo se guardan si cambian lo de siempre', () => {
        expect(emptyResponse('texto', [], { required: true, help: '' }).attrs).toEqual({ kind: 'texto', options: [], value: '' });
        expect(emptyResponse('texto', [], { required: false, help: '  Horario  de atención ', display: 'desplegable' }).attrs)
            .toEqual({ kind: 'texto', options: [], value: '', required: false, help: 'Horario de atención' });
        expect(emptyResponse('una', options, { display: 'desplegable', minChoices: 1 }).attrs).toEqual({ kind: 'una', options, value: null, display: 'desplegable' });
        expect(emptyResponse('varias', options, { minChoices: 1, maxChoices: 2, display: 'lista' }).attrs).toEqual({ kind: 'varias', options, value: [], minChoices: 1, maxChoices: 2 });
        const legacy = responseAttrs(node('una', null));
        expect(responseRequired(legacy)).toBe(true);
        expect(responseSetting(legacy, 'display')).toBe('lista');
        expect(responseSetting(legacy, 'help')).toBe('');
        expect(responseRequired(responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', required: false } }))).toBe(false);
        expect(responseLabel(responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', required: false } }))).toBe('Texto libre (opcional)');
    });

    it('los límites cambian el esquema de la respuesta', () => {
        expect(responseSchema('texto', [])).toMatchObject({ maxLength: 3000 });
        expect(responseSchema('varias', options, { maxChoices: 1 })).toMatchObject({ maxItems: 1 });
        expect(responseSchema('varias', options)).toMatchObject({ maxItems: 100 });
    });

    it('una respuesta de elegir con opciones se ajusta por materia y conserva solo lo elegido que sigue', () => {
        const options = [{ const: 'o1', title: 'Aula' }, { const: 'o2', title: 'Taller' }];
        expect(responseAdjustable(responseAttrs({ type: 'response', attrs: { kind: 'una', options } }))).toBe(true);
        expect(responseAdjustable(responseAttrs({ type: 'response', attrs: { kind: 'una', options: [] } }))).toBe(false);
        expect(responseAdjustable(responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [] } }))).toBe(false);
        expect(sameResponseOptions(options, [...options])).toBe(true);
        expect(sameResponseOptions(options, [options[0]!, { const: 'o2', title: 'Campo' }])).toBe(false);
        expect(keptAnswer('o2', [options[0]!])).toBeNull();
        expect(keptAnswer('o1', options)).toBe('o1');
        expect(keptAnswer(['o1', 'o3'], options)).toEqual(['o1']);
    });
});

describe('«El docente puede editar» y las opciones del campo', () => {
    const doc = (text: string): DocumentNode => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

    it('sin marca, el docente puede editar y no hay opciones', () => {
        expect(teacherChoiceOf(doc('Texto'))).toEqual({ locked: false, options: null });
        expect(teacherChoiceOf(null)).toEqual({ locked: false, options: null });
    });

    it('apagado queda marcado y quita las opciones', () => {
        const options = { kind: 'una' as const, options: ['Taller'] };
        const locked = withTeacherChoice(withTeacherChoice(doc('Texto'), { locked: false, options }), { locked: true, options });
        expect(locked.attrs).toEqual({ [TEACHER_LOCKED]: true });
        expect(teacherChoiceOf(locked)).toEqual({ locked: true, options: null });
    });

    it('encendido guarda las opciones y conserva las otras marcas', () => {
        const options = { kind: 'varias' as const, options: ['Taller', 'Lectura'] };
        const marked = withTeacherChoice({ ...doc('Texto'), attrs: { [TEMPLATE_ACCEPTED]: true } }, { locked: false, options });
        expect(marked.attrs).toEqual({ [TEMPLATE_ACCEPTED]: true, [TEACHER_OPTIONS]: options });
        expect(teacherChoiceOf(marked)).toEqual({ locked: false, options });
        expect(withTeacherChoice(doc('Texto'), { locked: false, options: null })).toEqual(doc('Texto'));
    });

    it('las opciones necesitan un tipo y al menos una opción, y no van con el campo apagado', () => {
        expect(teacherOptionsProblem(undefined)).toBeNull();
        expect(teacherOptionsProblem({ kind: 'una', options: ['  Taller  '] })).toBeNull();
        expect(teacherOptionsProblem({ kind: 'una', options: ['  '] })).toBe(TEACHER_OPTIONS_EMPTY);
        expect(teacherOptionsProblem({ kind: 'texto', options: ['Taller'] })).toBe(TEACHER_OPTIONS_INVALID);
        expect(teacherOptionsProblem({ kind: 'una', options: ['x'.repeat(RESPONSE_OPTION_LENGTH + 1)] })).toBe(TEACHER_OPTIONS_INVALID);
        expect(cleanTeacherOptions({ kind: 'varias', options: [' Taller ', 'taller', 'Lectura  en  grupo'] })).toEqual({ kind: 'varias', options: ['Taller', 'Lectura en grupo'] });
        expect(TEACHER_OPTIONS_LOCKED).toContain('El docente puede editar');
    });
});

describe('«El docente llena esta tabla»', () => {
    const paragraph = (text: string): DocumentNode => (text ? { type: 'paragraph', content: [{ type: 'text', text }] } : { type: 'paragraph' });
    const table = (...cells: string[]): DocumentNode => ({ type: 'doc', content: [{ type: 'table', content: [
        { type: 'tableRow', content: [{ type: 'tableHeader', content: [paragraph('Actividad')] }] },
        ...cells.map((text) => ({ type: 'tableRow', content: [{ type: 'tableCell', content: [paragraph(text)] }] })),
    ] }] });

    it('se admite solo en una tabla sin escribir y con celdas vacías', () => {
        expect(teacherFillsAllowed(table(''), table(''))).toBe(true);
        expect(teacherFillsAllowed(table(''), table('', ''))).toBe(true);
        expect(teacherFillsAllowed(table(''), table('Lectura', ''))).toBe(false);
        expect(teacherFillsAllowed(table('Fijo'), table('Fijo'))).toBe(false);
        expect(teacherFillsAllowed({ type: 'doc', content: [paragraph('')] }, { type: 'doc', content: [paragraph('')] })).toBe(false);
    });

    describe('teacherLockedEmpty', () => {
        const paragraph = (text?: string): DocumentNode => ({ type: 'paragraph', ...(text === undefined ? {} : { content: [{ type: 'text', text }] }) });
        const locked = (...content: DocumentNode[]): DocumentNode => ({ type: 'doc', attrs: { [TEACHER_LOCKED]: true }, content });

        it('solo marca un campo apagado sin texto escrito', () => {
            expect(teacherLockedEmpty(locked(paragraph()))).toBe(true);
            expect(teacherLockedEmpty(locked(paragraph('   ')))).toBe(true);
            expect(teacherLockedEmpty(locked(paragraph('Texto fijo')))).toBe(false);
            expect(teacherLockedEmpty(locked({ type: 'documentBlock', attrs: { kind: 'bibliografia' } }))).toBe(false);
            expect(teacherLockedEmpty({ type: 'doc', content: [paragraph()] })).toBe(false);
            expect(teacherLockedEmpty(null)).toBe(false);
        });
    });
});
