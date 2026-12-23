import { describe, expect, it } from 'vitest';
import { RESPONSE_KINDS, TEACHER_LOCKED, TEACHER_OPTIONS, TEMPLATE_ACCEPTED, teacherLockedEmpty, teacherChoiceOf, withTeacherChoice, teacherFillsAllowed, emptyResponse, responseRequired, responseSetting, nextOptionKey, responseAnswered, responseAttrs, responseHasOptions, responseKindOptions, responseLabel, responseLines, responseNeedsOptions, responseSchema, responseSettingNames, keptAnswer, responseAdjustable, sameResponseOptions, responseFormat, emptyAnswer, responseScale, scaleSettingProblem, answerProblem, entriesHint, entriesProblem, responseMany, writtenEntries } from './responseKinds';
import type { DocumentNode } from './templateDocument';

const options = [{ const: 'o1', title: 'Presencial' }, { const: 'o2', title: 'En línea' }];
const node = (kind: string, value: unknown, list = options): DocumentNode => ({ type: 'response', attrs: { kind, options: list, value: value as never } });

describe('Catálogo de tipos de respuesta', () => {
    it('ofrece texto, elegir una, elegir varias, escala lineal, fecha, hora, número, varias respuestas y tabla', () => {
        expect(Object.keys(RESPONSE_KINDS)).toEqual(['texto', 'una', 'varias', 'escala', 'fecha', 'hora', 'numero', 'lista', 'tabla']);
        expect(responseKindOptions.map((kind) => kind.label)).toEqual(['Texto', 'Elegir una', 'Elegir varias', 'Escala lineal', 'Fecha', 'Hora', 'Número', 'Varias respuestas', 'Tabla']);
        expect(responseHasOptions('texto')).toBe(false);
        expect(responseHasOptions('numero')).toBe(false);
        expect(responseHasOptions('una')).toBe(true);
        expect(responseHasOptions('varias')).toBe(true);
        expect(['escala', 'fecha', 'hora'].map(responseHasOptions)).toEqual([false, false, false]);
    });

    it('cada tipo usa el esquema de valores de los bloques', () => {
        expect(responseSchema('texto', [])).toMatchObject({ type: 'string', maxLength: 3000, multiline: true });
        expect(responseSchema('archivo', [])).toBeNull();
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
        expect(responseLabel(responseAttrs(node('texto', '', [])))).toBe('Texto');
        expect(responseLabel(responseAttrs(node('varias', [], [])))).toBe('Elegir varias: sin opciones');
    });

    it('un «Texto libre» guardado con «Caracteres máximos» se lee sin ese límite: queda en 3000', () => {
        const old = responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', maxLength: 200 } });
        expect(old).not.toHaveProperty('maxLength');
        expect(responseSettingNames('texto')).toEqual(['required', 'help', 'format', 'singleLine', 'joinable', 'textRule', 'textValue', 'textMessage']);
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
        expect(responseLabel(responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', required: false } }))).toBe('Texto (opcional)');
    });

    it('«Con formato» se guarda encendido o apagado solo en un «Texto libre»', () => {
        expect(emptyResponse('texto', [], { format: true }).attrs).toEqual({ kind: 'texto', options: [], value: '', format: true });
        expect(emptyResponse('texto', [], { format: false }).attrs).toEqual({ kind: 'texto', options: [], value: '', format: false });
        expect(emptyResponse('una', options, { format: true }).attrs).toEqual({ kind: 'una', options, value: null });
        expect(responseAttrs({ type: 'response', attrs: { kind: 'texto', options: [], value: '', format: 'sí' } })).not.toHaveProperty('format');
    });

    it('sin el ajuste, una plantilla anterior lleva formato solo en un espacio solo, sin condición y obligatorio', () => {
        expect(responseFormat({ format: false }, true)).toBe(false);
        expect(responseFormat({ format: true, required: false }, false)).toBe(true);
        expect(responseFormat({}, true)).toBe(true);
        expect(responseFormat({ required: true }, true)).toBe(true);
        expect(responseFormat({}, false)).toBe(false);
        expect(responseFormat({ required: false }, true)).toBe(false);
        expect(responseFormat({ showIf: { response: 'r_si', options: ['o1'] } }, true)).toBe(false);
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

describe('Escala lineal, fecha y hora', () => {
    const answered = (kind: string, value: unknown, settings: Record<string, unknown> = {}) => responseAttrs({ type: 'response', attrs: { kind, options: [], value: value as never, ...settings } });

    it('empiezan sin contestar: la fecha y la hora vacías, la escala sin número', () => {
        expect(emptyResponse('fecha').attrs).toEqual({ kind: 'fecha', options: [], value: '' });
        expect(emptyResponse('hora').attrs).toEqual({ kind: 'hora', options: [], value: '' });
        expect(emptyResponse('escala').attrs).toEqual({ kind: 'escala', options: [], value: null });
        expect(emptyAnswer('escala')).toBeNull();
        expect(emptyAnswer('fecha')).toBe('');
        expect(emptyAnswer('varias')).toEqual([]);
        expect(['fecha', 'hora', 'escala'].map((kind) => responseAnswered(responseAttrs(emptyResponse(kind))))).toEqual([false, false, false]);
    });

    it('la escala guarda desde, hasta y sus dos etiquetas solo si cambian lo de siempre (de 1 a 5, sin etiquetas)', () => {
        expect(responseSettingNames('escala')).toEqual(['required', 'help', 'scaleMin', 'scaleMax', 'minLabel', 'maxLabel']);
        expect(responseSettingNames('fecha')).toEqual(['required', 'help']);
        expect(emptyResponse('escala', [], { scaleMin: 1, scaleMax: 5, minLabel: '', maxLabel: '' }).attrs).toEqual({ kind: 'escala', options: [], value: null });
        expect(emptyResponse('escala', [], { scaleMin: 0, scaleMax: 10, minLabel: '  Nada  de acuerdo ', maxLabel: 'Muy de acuerdo' }).attrs)
            .toEqual({ kind: 'escala', options: [], value: null, scaleMin: 0, scaleMax: 10, minLabel: 'Nada de acuerdo', maxLabel: 'Muy de acuerdo' });
        expect(emptyResponse('escala', [], { scaleMin: 2, scaleMax: 11, minLabel: 'x'.repeat(41) }).attrs).toEqual({ kind: 'escala', options: [], value: null });
        expect(emptyResponse('fecha', [], { scaleMax: 7, minLabel: 'Nada' }).attrs).toEqual({ kind: 'fecha', options: [], value: '' });
        expect(responseScale(answered('escala', null))).toEqual({ min: 1, max: 5, minLabel: '', maxLabel: '' });
        expect(responseScale(answered('escala', null, { scaleMin: 0, scaleMax: 3, maxLabel: 'Siempre' }))).toEqual({ min: 0, max: 3, minLabel: '', maxLabel: 'Siempre' });
    });

    it('cada ajuste de la escala dice qué está mal', () => {
        expect(scaleSettingProblem('scaleMin', 0)).toBeNull();
        expect(scaleSettingProblem('scaleMin', 2)).toBe('La escala empieza en 0 o en 1.');
        expect(scaleSettingProblem('scaleMax', 10)).toBeNull();
        expect(scaleSettingProblem('scaleMax', 1)).toBe('La escala termina en un número del 2 al 10.');
        expect(scaleSettingProblem('scaleMax', 11)).toBe('La escala termina en un número del 2 al 10.');
        expect(scaleSettingProblem('scaleMax', 4.5)).toBe('La escala termina en un número del 2 al 10.');
        expect(scaleSettingProblem('minLabel', 'x'.repeat(40))).toBeNull();
        expect(scaleSettingProblem('maxLabel', 'x'.repeat(41))).toBe('Escriba cada etiqueta de la escala con hasta 40 caracteres.');
    });

    it('una fecha es un día que existe, escrito AAAA-MM-DD', () => {
        expect(answerProblem('fecha', '2026-12-09')).toBeNull();
        expect(answerProblem('fecha', '2028-02-29')).toBeNull();
        expect(answerProblem('fecha', '2026-02-29')).toBe('Elija una fecha válida en el calendario.');
        expect(answerProblem('fecha', '09/12/2026')).toBe('Elija una fecha válida en el calendario.');
        expect(answerProblem('fecha', 20261209)).toBe('Elija una fecha válida en el calendario.');
    });

    it('una hora va de 00:00 a 23:59, en 24 horas', () => {
        expect(answerProblem('hora', '00:00')).toBeNull();
        expect(answerProblem('hora', '23:59')).toBeNull();
        expect(answerProblem('hora', '24:00')).toBe('Escriba una hora válida, de 00:00 a 23:59.');
        expect(answerProblem('hora', '7:30')).toBe('Escriba una hora válida, de 00:00 a 23:59.');
        expect(answerProblem('hora', '07:30:00')).toBe('Escriba una hora válida, de 00:00 a 23:59.');
    });

    it('una escala es un número entero entre sus extremos', () => {
        expect(answerProblem('escala', 1)).toBeNull();
        expect(answerProblem('escala', 5)).toBeNull();
        expect(answerProblem('escala', 0)).toBe('Elija un número de la escala, de 1 a 5.');
        expect(answerProblem('escala', 0, { scaleMin: 0, scaleMax: 10 })).toBeNull();
        expect(answerProblem('escala', 11, { scaleMin: 0, scaleMax: 10 })).toBe('Elija un número de la escala, de 0 a 10.');
        expect(answerProblem('escala', 2.5)).toBe('Elija un número de la escala, de 1 a 5.');
        expect(answerProblem('escala', '3')).toBe('Elija un número de la escala, de 1 a 5.');
    });

    it('lo vacío no es un error: solo falta si la respuesta es obligatoria', () => {
        expect(['fecha', 'hora'].map((kind) => answerProblem(kind, ''))).toEqual([null, null]);
        expect(answerProblem('escala', null)).toBeNull();
        expect(answerProblem('texto', 'x'.repeat(5000))).toBeNull();
    });

    it('lo contestado se imprime: la fecha dd/mm/aaaa, la hora y el número tal cual', () => {
        expect(responseLines(answered('fecha', '2026-12-09'))).toEqual(['09-12-2026']);
        expect(responseLines(answered('hora', '14:30'))).toEqual(['14:30']);
        expect(responseLines(answered('escala', 4))).toEqual(['4']);
        expect(responseLines(answered('escala', 0, { scaleMin: 0 }))).toEqual(['0']);
        expect(responseLines(answered('fecha', ''))).toEqual([]);
        expect(responseLines(answered('escala', null))).toEqual([]);
        expect(responseLabel(answered('fecha', ''))).toBe('Fecha');
        expect(responseLabel(answered('hora', '', { required: false }))).toBe('Hora (opcional)');
        expect(responseLabel(answered('escala', null, { scaleMin: 0, scaleMax: 10 }))).toBe('Escala lineal: de 0 a 10');
    });
});

describe('Respuesta corta y número', () => {
    const answered = (kind: string, value: unknown, settings: Record<string, unknown> = {}) => responseAttrs({ type: 'response', attrs: { kind, options: [], value: value as never, ...settings } });

    it('una respuesta corta es un texto con «una sola línea»; un párrafo no lo lleva', () => {
        expect(emptyResponse('texto', [], { singleLine: true }).attrs).toEqual({ kind: 'texto', options: [], value: '', singleLine: true });
        expect(emptyResponse('texto', [], { singleLine: false }).attrs).toEqual({ kind: 'texto', options: [], value: '' });
        expect(emptyResponse('una', options, { singleLine: true }).attrs).toEqual({ kind: 'una', options, value: null });
        expect(answered('texto', 'Aula 3', { singleLine: 'sí' })).not.toHaveProperty('singleLine');
    });

    it('una respuesta corta nunca lleva formato: el docente escribe en una línea, sin la cinta', () => {
        expect(responseFormat({ singleLine: true }, true)).toBe(false);
        expect(responseFormat({ singleLine: true, format: true }, true)).toBe(false);
        expect(responseFormat({ singleLine: false }, true)).toBe(true);
    });

    it('una respuesta corta no admite saltos de línea', () => {
        expect(answerProblem('texto', 'Aula 3', { singleLine: true })).toBeNull();
        expect(answerProblem('texto', 'Aula 3\nBloque B', { singleLine: true })).toBe('Escriba la respuesta en una sola línea.');
        expect(answerProblem('texto', 'Aula 3\r\nBloque B', { singleLine: true })).toBe('Escriba la respuesta en una sola línea.');
        expect(answerProblem('texto', 'Aula 3\nBloque B')).toBeNull();
    });

    it('un número empieza sin contestar, y guarda «Con decimales» solo si los lleva', () => {
        expect(RESPONSE_KINDS.numero).toMatchObject({ label: 'Número', schema: { type: 'number', multipleOf: 0.01 } });
        expect(responseSettingNames('numero')).toEqual(['required', 'help', 'decimals', 'minValue', 'maxValue']);
        expect(emptyResponse('numero').attrs).toEqual({ kind: 'numero', options: [], value: null });
        expect(emptyResponse('numero', [], { decimals: false }).attrs).toEqual({ kind: 'numero', options: [], value: null });
        expect(emptyResponse('numero', [], { decimals: true }).attrs).toEqual({ kind: 'numero', options: [], value: null, decimals: true });
        expect(emptyResponse('numero', [], { decimals: 'sí' as never }).attrs).toEqual({ kind: 'numero', options: [], value: null });
        expect(emptyResponse('texto', [], { decimals: true }).attrs).toEqual({ kind: 'texto', options: [], value: '' });
        expect(responseAnswered(answered('numero', null))).toBe(false);
        expect(responseAnswered(answered('numero', 0))).toBe(true);
    });

    it('un número es entero, sin un máximo a la vista', () => {
        for (const fine of [0, 12, 2026, 150000000, null]) expect(answerProblem('numero', fine), String(fine)).toBeNull();
        for (const wrong of [12.5, -1, '12']) expect(answerProblem('numero', wrong), String(wrong)).toBe('Escriba un número entero desde 0.');
    });

    it('un número con decimales lleva hasta 2, sin un máximo a la vista', () => {
        for (const fine of [0, 12.5, 1500.75, 999999999999.99, null]) expect(answerProblem('numero', fine, { decimals: true }), String(fine)).toBeNull();
        for (const wrong of [1.234, -1, '12']) expect(answerProblem('numero', wrong, { decimals: true }), String(wrong)).toBe('Escriba un número desde 0, con hasta 2 decimales.');
        const limits = { minValue: 1, maxValue: 10 };
        for (const fine of [1, 10, null]) expect(answerProblem('numero', fine, limits), String(fine)).toBeNull();
        for (const wrong of [0, 11]) expect(answerProblem('numero', wrong, limits), String(wrong)).toBe('Escriba un número entero del 1 al 10.');
        expect(answerProblem('numero', 11, { maxValue: 10.5, decimals: true })).toBe('Escriba un número hasta 10,5, con hasta 2 decimales.');
        expect(answerProblem('numero', 0, { minValue: 1 })).toBe('Escriba un número entero desde 1.');
        expect(emptyResponse('numero', [], { minValue: 0, maxValue: -3 }).attrs).toEqual({ kind: 'numero', options: [], value: null, minValue: 0 });
    });

    it('lo contestado se imprime: el número con coma decimal', () => {
        expect(responseLines(answered('numero', 12.5, { decimals: true }))).toEqual(['12,5']);
        expect(responseLines(answered('numero', 0))).toEqual(['0']);
        expect(responseLines(answered('numero', null))).toEqual([]);
        expect(responseLines(answered('texto', 'Aula 3', { singleLine: true }))).toEqual(['Aula 3']);
        expect(responseLabel(answered('numero', null))).toBe('Número');
        expect(responseLabel(answered('texto', '', { singleLine: true, required: false }))).toBe('Respuesta corta (opcional)');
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

describe('Varias respuestas', () => {
    it('empieza sin respuestas, no lleva opciones y cada respuesta es un texto', () => {
        expect(emptyResponse('lista').attrs).toEqual({ kind: 'lista', options: [], value: [] });
        expect(responseHasOptions('lista')).toBe(false);
        expect(responseMany('lista')).toBe(false);
        expect(responseMany('varias')).toBe(true);
        expect(responseSchema('lista', [])).toMatchObject({ type: 'array', maxItems: 100, items: { type: 'string', maxLength: 3000 } });
        expect(responseLabel(responseAttrs(emptyResponse('lista')))).toBe('Varias respuestas');
    });

    it('cada respuesta escrita es una línea; las vacías no cuentan', () => {
        expect(writtenEntries([' Diseñar  bases ', '', '   ', 'Consultar\ndatos', 3, null])).toEqual(['Diseñar bases', 'Consultar datos']);
        expect(writtenEntries('texto')).toEqual([]);
        expect(responseLines(responseAttrs(node('lista', ['Diseñar', 'Consultar'], [])))).toEqual(['Diseñar', 'Consultar']);
        expect(responseAnswered(responseAttrs(node('lista', [], [])))).toBe(false);
        expect(responseAnswered(responseAttrs(node('lista', ['Diseñar'], [])))).toBe(true);
    });

    it('el mínimo y el máximo son ajustes suyos, y no de los demás tipos', () => {
        expect(emptyResponse('lista', [], { minEntries: 3, maxEntries: 5 }).attrs).toEqual({ kind: 'lista', options: [], value: [], minEntries: 3, maxEntries: 5 });
        expect(emptyResponse('texto', [], { minEntries: 3 }).attrs).toEqual({ kind: 'texto', options: [], value: '' });
        expect(entriesHint({})).toBe('');
        expect(entriesHint({ minEntries: 3 })).toBe('Escriba al menos 3 respuestas');
        expect(entriesHint({ minEntries: 1 })).toBe('Escriba al menos 1 respuesta');
        expect(entriesHint({ maxEntries: 5 })).toBe('Escriba como máximo 5 respuestas');
        expect(entriesHint({ minEntries: 3, maxEntries: 5 })).toBe('Escriba de 3 a 5 respuestas');
        expect(entriesHint({ minEntries: 4, maxEntries: 4 })).toBe('Escriba 4 respuestas');
    });

    it('avisa si hay menos o más respuestas de las pedidas; sin ninguna, solo lo pide «Obligatoria»', () => {
        expect(entriesProblem([], { minEntries: 2 })).toBeNull();
        expect(entriesProblem(['Uno'], { minEntries: 2 })).toBe('Escriba al menos 2 respuestas.');
        expect(entriesProblem(['Uno', 'Dos', 'Tres'], { maxEntries: 2 })).toBe('Escriba como máximo 2 respuestas.');
        expect(entriesProblem(['Uno', 'Dos'], { minEntries: 2, maxEntries: 2 })).toBeNull();
    });
});
