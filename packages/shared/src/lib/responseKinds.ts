import { emptyValue } from './blocks/values';
import { isChoice, numberText, optionTitle, type ChoiceSchema, type NumberSchema, type ValueSchema } from './blocks/types';
import { runtimeOf, type RuntimeCondition } from './conditions';
import { decimalComma } from './decimalComma';
import { isTable, MARK_DISPLAY, requiredCells, tableAnswered, tableCopies, tableLines, tableResponses, responseId, type CellAnswer, type TableCopy } from './responseTable';
import { RESPONSE_NODE, type DocumentNode } from './templateDocument';

export { RESPONSE_NODE };
export const FREE_TEXT_KIND = 'texto';
export const FREE_TEXT_LABEL = 'Texto';
export const SHORT_TEXT_LABEL = 'Respuesta corta';
export const RESPONSE_MAX_OPTIONS = 50;
export const RESPONSE_OPTION_LENGTH = 120;

export const RESPONSE_HELP_LENGTH = 200;

export type ResponseOption = { const: string; title: string };
export type ResponseDisplay = 'lista' | 'desplegable' | typeof MARK_DISPLAY;
export const MARK_LABEL = 'Marcar con X';
export type ResponseSettings = {
    required?: boolean; help?: string; minChoices?: number; maxChoices?: number; display?: ResponseDisplay; format?: boolean;
    scaleMin?: number; scaleMax?: number; minLabel?: string; maxLabel?: string; singleLine?: boolean; decimals?: boolean;
    textRule?: string; textValue?: string; textMessage?: string;
    minEntries?: number; maxEntries?: number; minValue?: number; maxValue?: number; table?: DocumentNode; joinable?: boolean;
};
export type ResponseSettingName = keyof ResponseSettings;
export type ResponseLogic = { id?: string; showIf?: RuntimeCondition };
export type ResponseAttrs = { kind: string; options: ResponseOption[]; value: unknown } & ResponseSettings & ResponseLogic;

export const RESPONSE_DISPLAYS: Array<{ value: ResponseDisplay; label: string }> = [{ value: 'lista', label: 'Lista' }, { value: 'desplegable', label: 'Desplegable' }];

const choice: ChoiceSchema = { type: 'string', oneOf: [] };

export const RESPONSE_TEXT_LENGTH = 3000;

export const clippedText = (text: string, max: number): string => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '');

export const SCALE_KIND = 'escala';
export const DATE_KIND = 'fecha';
export const TIME_KIND = 'hora';
export const NUMBER_KIND = 'numero';
export const LIST_KIND = 'lista';
export const LIST_LABEL = 'Varias respuestas';
export const LIST_MAX_ENTRIES = 100;
export const TABLE_KIND = 'tabla';
export const RESPONSE_SCALE_STARTS = [0, 1];
export const RESPONSE_SCALE_ENDS = { from: 2, to: 10 };
export const RESPONSE_SCALE_LABEL_LENGTH = 40;
const DECIMAL_NUMBER_SCHEMA: NumberSchema = { type: 'number', maximum: 999_999_999_999.99, multipleOf: 0.01 };
const WHOLE_NUMBER_SCHEMA: NumberSchema = { type: 'number', maximum: 999_999_999_999, multipleOf: 1 };

export const RESPONSE_KINDS: Record<string, { label: string; schema: ValueSchema; settings: ResponseSettingName[] }> = {
    texto: { label: FREE_TEXT_LABEL, schema: { type: 'string', maxLength: RESPONSE_TEXT_LENGTH, multiline: true }, settings: ['format', 'singleLine', 'joinable', 'textRule', 'textValue', 'textMessage'] },
    una: { label: 'Elegir una', schema: choice, settings: ['display'] },
    varias: { label: 'Elegir varias', schema: { type: 'array', minItems: 0, maxItems: 100, initial: 0, items: choice }, settings: ['minChoices', 'maxChoices'] },
    [SCALE_KIND]: { label: 'Escala lineal', schema: { type: 'number', maximum: RESPONSE_SCALE_ENDS.to, multipleOf: 1 }, settings: ['scaleMin', 'scaleMax', 'minLabel', 'maxLabel'] },
    [DATE_KIND]: { label: 'Fecha', schema: { type: 'string', maxLength: 10, multiline: false }, settings: [] },
    [TIME_KIND]: { label: 'Hora', schema: { type: 'string', maxLength: 5, multiline: false }, settings: [] },
    [NUMBER_KIND]: { label: 'Número', schema: DECIMAL_NUMBER_SCHEMA, settings: ['decimals', 'minValue', 'maxValue'] },
    [LIST_KIND]: { label: LIST_LABEL, schema: { type: 'array', minItems: 0, maxItems: LIST_MAX_ENTRIES, initial: 0, items: { type: 'string', maxLength: RESPONSE_TEXT_LENGTH, multiline: true } }, settings: ['minEntries', 'maxEntries'] },
    [TABLE_KIND]: { label: 'Tabla', schema: { type: 'object', properties: {} }, settings: ['table'] },
};

export const RESPONSE_SETTING_DEFAULTS: { [name in ResponseSettingName]-?: ResponseSettings[name] | null } = {
    required: true, help: '', minChoices: null, maxChoices: null, display: 'lista', format: null, scaleMin: 1, scaleMax: 5, minLabel: '', maxLabel: '',
    singleLine: false, decimals: false, textRule: '', textValue: '', textMessage: '', minEntries: null, maxEntries: null, minValue: null, maxValue: null, table: null, joinable: false,
};

export const RESPONSE_COMMON_SETTINGS: ResponseSettingName[] = ['required', 'help'];

export const responseSettingNames = (kind: string): ResponseSettingName[] => [...RESPONSE_COMMON_SETTINGS, ...(RESPONSE_KINDS[kind]?.settings ?? [])];

export type TextRule = { id: string; label: string; takes: 'none' | 'text' | 'number' };
export const TEXT_RULES: TextRule[] = [
    { id: 'contiene', label: 'Contiene', takes: 'text' },
    { id: 'no_contiene', label: 'No contiene', takes: 'text' },
    { id: 'correo', label: 'Es un correo electrónico', takes: 'none' },
    { id: 'url', label: 'Es un enlace (URL)', takes: 'none' },
    { id: 'longitud_minima', label: 'Longitud mínima', takes: 'number' },
    { id: 'longitud_maxima', label: 'Longitud máxima', takes: 'number' },
];
export const TEXT_RULE_VALUE_LENGTH = 200;
export const TEXT_RULE_MESSAGE_LENGTH = 120;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK = /^https?:\/\/[^\s/$.?#][^\s]*$/i;

/** What is wrong with the rule itself as the editor and the server see it (a missing or unusable value); null when it is fine or there is no rule. */
export const textRuleProblem = (rule: string | undefined, value: string | undefined): string | null => {
    const found = TEXT_RULES.find((item) => item.id === rule);
    if (!found || found.takes === 'none') return null;
    const text = (value ?? '').trim();
    if (text === '') return found.takes === 'number' ? 'Escriba cuántos caracteres.' : 'Escriba el texto que debe llevar.';
    if (found.takes === 'number' && !(/^\d+$/.test(text) && Number(text) >= 1 && Number(text) <= RESPONSE_TEXT_LENGTH)) return `Escriba un número de caracteres de 1 a ${RESPONSE_TEXT_LENGTH}.`;
    return null;
};

const textRuleMet = (rule: string, expected: string, text: string): boolean => {
    switch (rule) {
        case 'contiene': return text.toLowerCase().includes(expected.toLowerCase());
        case 'no_contiene': return !text.toLowerCase().includes(expected.toLowerCase());
        case 'correo': return EMAIL.test(text);
        case 'url': return LINK.test(text);
        case 'longitud_minima': return text.length >= Number(expected);
        case 'longitud_maxima': return text.length <= Number(expected);
        default: return true;
    }
};

/** The message shown when a short answer breaks its rule: the one the administrator wrote or a default; null when the answer is fine. */
export const textAnswerProblem = (settings: ResponseSettings, value: string): string | null => {
    const { textRule: rule, textValue: expected = '', textMessage: message } = settings;
    if (!rule || value === '' || textRuleProblem(rule, expected) !== null) return null;
    if (textRuleMet(rule, expected.trim(), value)) return null;
    if (message) return message;
    switch (rule) {
        case 'contiene': return `La respuesta debe contener «${expected.trim()}».`;
        case 'no_contiene': return `La respuesta no debe contener «${expected.trim()}».`;
        case 'correo': return 'Escriba un correo electrónico válido.';
        case 'url': return 'Escriba un enlace que empiece con http:// o https://.';
        case 'longitud_minima': return `Escriba al menos ${expected.trim()} caracteres.`;
        case 'longitud_maxima': return `Escriba hasta ${expected.trim()} caracteres.`;
        default: return null;
    }
};

const SCALE_SETTINGS: ResponseSettingName[] = ['scaleMin', 'scaleMax', 'minLabel', 'maxLabel'];
const TEXT_SETTINGS: ResponseSettingName[] = ['help', 'minLabel', 'maxLabel', 'textMessage'];

const wholeNumber = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value);

/** What is wrong with one setting of a linear scale, in the words the editor and the server show; null when it is fine. */
export const scaleSettingProblem = (name: ResponseSettingName, value: unknown): string | null => {
    if (name === 'scaleMin') return wholeNumber(value) && RESPONSE_SCALE_STARTS.includes(value) ? null : 'La escala empieza en 0 o en 1.';
    if (name === 'scaleMax') {
        return wholeNumber(value) && value >= RESPONSE_SCALE_ENDS.from && value <= RESPONSE_SCALE_ENDS.to ? null : `La escala termina en un número del ${RESPONSE_SCALE_ENDS.from} al ${RESPONSE_SCALE_ENDS.to}.`;
    }
    return typeof value === 'string' && value.length <= RESPONSE_SCALE_LABEL_LENGTH ? null : `Escriba cada etiqueta de la escala con hasta ${RESPONSE_SCALE_LABEL_LENGTH} caracteres.`;
};

/** A limit of a number: from 0, with up to 2 decimals, like the numbers it limits. */
export const numberLimit = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= DECIMAL_NUMBER_SCHEMA.maximum && Number(value.toFixed(2)) === value;

const validSetting = (name: ResponseSettingName, value: unknown): boolean => {
    if (name === 'required' || name === 'format' || name === 'singleLine' || name === 'decimals' || name === 'joinable') return typeof value === 'boolean';
    if (name === 'help') return typeof value === 'string';
    if (name === 'textRule') return typeof value === 'string' && TEXT_RULES.some((rule) => rule.id === value);
    if (name === 'textValue') return typeof value === 'string' && value.length <= TEXT_RULE_VALUE_LENGTH;
    if (name === 'textMessage') return typeof value === 'string' && value.length <= TEXT_RULE_MESSAGE_LENGTH;
    if (name === 'table') return isTable(value);
    if (name === 'display') return value === MARK_DISPLAY || RESPONSE_DISPLAYS.some((display) => display.value === value);
    if (name === 'minValue' || name === 'maxValue') return numberLimit(value);
    if (SCALE_SETTINGS.includes(name)) return scaleSettingProblem(name, value) === null;
    return typeof value === 'number' && Number.isInteger(value) && value >= 1;
};

export const collapsedSetting = (value: string): string => value.replace(/\s+/g, ' ').trim();

export const responseSettings = (kind: string, raw: Record<string, unknown>): ResponseSettings => {
    const settings: Record<string, unknown> = {};
    for (const name of responseSettingNames(kind)) {
        const value = TEXT_SETTINGS.includes(name) && typeof raw[name] === 'string' ? collapsedSetting(raw[name] as string) : raw[name];
        if (value !== null && value !== undefined && validSetting(name, value) && value !== RESPONSE_SETTING_DEFAULTS[name]) settings[name] = value;
    }
    return settings as ResponseSettings;
};

export const responseSetting = <K extends ResponseSettingName>(attrs: ResponseSettings, name: K): ResponseSettings[K] | null =>
    attrs[name] ?? (RESPONSE_SETTING_DEFAULTS[name] as ResponseSettings[K] | null);

export const responseRequired = (attrs: ResponseSettings): boolean => attrs.required !== false;

export const responseFormat = (attrs: Record<string, unknown>, alone: boolean): boolean => {
    if (attrs.singleLine === true) return false;
    if (typeof attrs.format === 'boolean') return attrs.format;
    return alone && (attrs.showIf ?? null) === null && (attrs.required ?? true) === true;
};

export const responseKindOptions = Object.entries(RESPONSE_KINDS).map(([kind, entry]) => ({ kind, label: entry.label }));

const kindSchema = (kind: string): ValueSchema | null => RESPONSE_KINDS[kind]?.schema ?? null;

export const responseHasOptions = (kind: string): boolean => {
    const schema = kindSchema(kind);
    return isChoice(schema) || (schema?.type === 'array' && isChoice(schema.items));
};

export const responseMany = (kind: string): boolean => kindSchema(kind)?.type === 'array' && responseHasOptions(kind);

export const responseSchema = (kind: string, options: ResponseOption[], settings: ResponseSettings = {}): ValueSchema | null => {
    const schema = kindSchema(kind);
    if (!schema) return null;
    if (isChoice(schema)) return { ...schema, oneOf: options };
    if (schema.type === 'array' && isChoice(schema.items)) return { ...schema, maxItems: settings.maxChoices ?? schema.maxItems, items: { ...schema.items, oneOf: options } };
    return schema;
};

/** The value of an unanswered response: a blank text, no choice, no number. */
export const emptyAnswer = (kind: string): unknown => {
    const schema = kindSchema(kind);
    return schema && schema.type !== 'number' ? emptyValue(schema, {}) : null;
};

const emptyOf = emptyAnswer;

const logicOf = (raw: Record<string, unknown>): ResponseLogic => {
    const logic: ResponseLogic = {};
    if (typeof raw.id === 'string' && raw.id) logic.id = raw.id;
    const showIf = runtimeOf(raw.showIf);
    if (showIf) logic.showIf = showIf;
    return logic;
};

export const emptyResponse = (kind: string, options: ResponseOption[] = [], settings: ResponseSettings = {}, logic: ResponseLogic = {}): DocumentNode => ({
    type: RESPONSE_NODE,
    attrs: { kind, options: responseHasOptions(kind) ? options : [], value: emptyOf(kind) as never, ...responseSettings(kind, settings), ...logicOf(logic) },
});

export const responseAttrs = (node: DocumentNode | null | undefined): ResponseAttrs => {
    const attrs = (node?.attrs ?? {}) as Record<string, unknown>;
    const kind = typeof attrs.kind === 'string' ? attrs.kind : '';
    const options = Array.isArray(attrs.options)
        ? (attrs.options as unknown[]).filter((option): option is ResponseOption => typeof option === 'object' && option !== null
            && typeof (option as ResponseOption).const === 'string' && typeof (option as ResponseOption).title === 'string')
        : [];
    return { kind, options, value: attrs.value === undefined ? emptyOf(kind) : attrs.value, ...responseSettings(kind, attrs), ...logicOf(attrs) };
};

export const responseAnswered = (attrs: ResponseAttrs): boolean =>
    attrs.kind === TABLE_KIND ? tableAnswered(attrs.value) : Array.isArray(attrs.value) ? attrs.value.length > 0 : attrs.value !== null && attrs.value !== undefined && attrs.value !== '';

const cellAttrs = ({ response, answer }: CellAnswer): ResponseAttrs => ({ ...responseAttrs(response), value: answer });

export const missingCells = (copies: TableCopy[], blankCopies = false): CellAnswer[] =>
    requiredCells(copies, blankCopies).filter((cell) => responseRequired(cellAttrs(cell)) && !responseAnswered(cellAttrs(cell)));

export const pendingCells = (attrs: ResponseAttrs, blankCopies = false): ResponseAttrs[] => {
    if (attrs.kind !== TABLE_KIND || !attrs.table || !responseRequired(attrs)) return [];
    return missingCells(tableCopies(attrs.table, attrs.value), blankCopies).map(cellAttrs);
};

export const responseNeedsOptions = (attrs: ResponseAttrs): boolean => responseHasOptions(attrs.kind) && attrs.options.length === 0;

export const responseAdjustable = (attrs: ResponseAttrs): boolean => responseHasOptions(attrs.kind) && attrs.options.length > 0;

export const sameResponseOptions = (first: ResponseOption[], second: ResponseOption[]): boolean =>
    first.length === second.length && first.every((option, index) => option.const === second[index]!.const && option.title === second[index]!.title);

export const keptAnswer = (value: unknown, options: ResponseOption[]): unknown => {
    const keys = options.map((option) => option.const);
    if (Array.isArray(value)) return value.filter((chosen) => keys.includes(chosen as string));
    return typeof value === 'string' && keys.includes(value) ? value : null;
};

export type ResponseScale = { min: number; max: number; minLabel: string; maxLabel: string };

export const responseScale = (attrs: ResponseSettings): ResponseScale => ({
    min: responseSetting(attrs, 'scaleMin') ?? 1,
    max: responseSetting(attrs, 'scaleMax') ?? 5,
    minLabel: responseSetting(attrs, 'minLabel') ?? '',
    maxLabel: responseSetting(attrs, 'maxLabel') ?? '',
});

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LINE_BREAK = /[\n\v\f\r\u0085\u2028\u2029]/u;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const realDate = (value: string): boolean => {
    const parts = DATE.exec(value);
    if (!parts) return false;
    const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])];
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

export const responseNumberSchema = (settings: ResponseSettings): NumberSchema => (settings.decimals ? DECIMAL_NUMBER_SCHEMA : WHOLE_NUMBER_SCHEMA);

export { decimalComma };

const numberWritten = (value: unknown, schema: NumberSchema): boolean =>
    typeof value === 'number' && Number.isFinite(value) && numberText(String(value), schema) === String(value) && value <= schema.maximum;

export const numberRange = (low: number | null | undefined, high: number | null | undefined): string => {
    const [min, max] = [low ?? null, high ?? null];
    if (min !== null && max !== null) return ` del ${decimalComma(min)} al ${decimalComma(max)}`;
    if (min !== null) return ` desde ${decimalComma(min)}`;
    return max !== null ? ` hasta ${decimalComma(max)}` : '';
};

/** What is wrong with an answer to a short text, a number, a date, a time or a linear scale; null when it is fine or empty (only «Obligatoria» asks for it). */
export const answerProblem = (kind: string, value: unknown, settings: ResponseSettings = {}): string | null => {
    if (value === null || value === undefined || value === '') return null;
    if (kind === FREE_TEXT_KIND) {
        if (settings.singleLine === true && typeof value === 'string' && LINE_BREAK.test(value)) return 'Escriba la respuesta en una sola línea.';
        return settings.singleLine === true && typeof value === 'string' ? textAnswerProblem(settings, value) : null;
    }
    if (kind === NUMBER_KIND) {
        const { minValue, maxValue } = settings;
        if (numberWritten(value, responseNumberSchema(settings)) && (value as number) >= (minValue ?? 0) && (value as number) <= (maxValue ?? Infinity)) return null;
        const range = numberRange(minValue ?? (maxValue === undefined ? 0 : null), maxValue);
        return settings.decimals ? `Escriba un número${range}, con hasta 2 decimales.` : `Escriba un número entero${range}.`;
    }
    if (kind === DATE_KIND) return typeof value === 'string' && realDate(value) ? null : 'Elija una fecha válida en el calendario.';
    if (kind === TIME_KIND) return typeof value === 'string' && TIME.test(value) ? null : 'Escriba una hora válida, de 00:00 a 23:59.';
    if (kind === SCALE_KIND) {
        const { min, max } = responseScale(settings);
        return wholeNumber(value) && value >= min && value <= max ? null : `Elija un número de la escala, de ${min} a ${max}.`;
    }
    return null;
};

export const WRONG_CELLS = 'Corrija las respuestas señaladas.';

export const wrongCells = (copies: TableCopy[]): CellAnswer[] =>
    copies
        .flatMap(({ lines }) => lines.flatMap((line) => tableResponses(line.row).map((response) => ({ line, response, answer: line.answers[responseId(response)] ?? null }))))
        .filter((cell) => responseProblem(cellAttrs(cell)) !== null);

export const responseProblem = (attrs: ResponseAttrs): string | null => {
    if (attrs.kind !== TABLE_KIND) return answerProblem(attrs.kind, attrs.value, attrs);
    return attrs.table && wrongCells(tableCopies(attrs.table, attrs.value)).length > 0 ? WRONG_CELLS : null;
};

/** An answer as the document prints it: a date as dd/mm/aaaa, a number with a decimal comma, anything else as written. */
export const answerText = (kind: string, value: unknown): string => {
    if (kind === DATE_KIND && typeof value === 'string' && DATE.test(value)) return value.split('-').reverse().join('-');
    return kind === NUMBER_KIND && typeof value === 'number' ? decimalComma(value) : String(value);
};

export const writtenEntries = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string').map(collapsedSetting).filter(Boolean) : [];

const entryCount = (count: number): string => (count === 1 ? '1 respuesta' : `${count} respuestas`);

export const entriesHint = ({ minEntries: min, maxEntries: max }: ResponseSettings): string => {
    if (min && max) return min === max ? `Escriba ${entryCount(min)}` : `Escriba de ${min} a ${max} respuestas`;
    if (min) return `Escriba al menos ${entryCount(min)}`;
    return max ? `Escriba como máximo ${entryCount(max)}` : '';
};

export const entriesProblem = (value: unknown, { minEntries: min, maxEntries: max }: ResponseSettings): string | null => {
    const count = writtenEntries(value).length;
    if (count === 0) return null;
    if (min && count < min) return `Escriba al menos ${entryCount(min)}.`;
    return max && count > max ? `Escriba como máximo ${entryCount(max)}.` : null;
};

export const responseLines = (attrs: ResponseAttrs): string[] => {
    if (!responseAnswered(attrs)) return [];
    if (attrs.kind === LIST_KIND) return writtenEntries(attrs.value);
    if (attrs.kind === TABLE_KIND) return attrs.table ? tableLines(attrs.table, attrs.value, (response) => responseLines(responseAttrs(response)).join(', ')) : [];
    if (!responseHasOptions(attrs.kind)) return [answerText(attrs.kind, attrs.value)];
    const schema: ChoiceSchema = { type: 'string', oneOf: attrs.options };
    return (Array.isArray(attrs.value) ? attrs.value : [attrs.value]).map((chosen) => optionTitle(schema, chosen)).filter(Boolean);
};

export const responseLabel = (attrs: ResponseAttrs): string => {
    if (attrs.display === MARK_DISPLAY) return MARK_LABEL;
    const name = attrs.kind === FREE_TEXT_KIND && attrs.singleLine === true ? SHORT_TEXT_LABEL : RESPONSE_KINDS[attrs.kind]?.label ?? 'Respuesta';
    const label = `${name}${responseRequired(attrs) ? '' : ' (opcional)'}`;
    if (attrs.kind === SCALE_KIND) return `${label}: de ${responseScale(attrs).min} a ${responseScale(attrs).max}`;
    if (!responseHasOptions(attrs.kind)) return label;
    return `${label}: ${attrs.options.length ? attrs.options.map((option) => option.title).join(' · ') : 'sin opciones'}`;
};

export const nextOptionKey = (options: ResponseOption[]): string => {
    let index = options.length + 1;
    while (options.some((option) => option.const === `o${index}`)) index++;
    return `o${index}`;
};

export const withinResponse = (node: DocumentNode | null | undefined): boolean =>
    Boolean(node) && (node!.type === RESPONSE_NODE || (node!.content ?? []).some(withinResponse));

/** What someone typed in a value; blank text and empty rows count as nothing. */
const typedIn = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return Object.values(value).map(typedIn).join('');
    return String(value).replace(/\s+/g, '');
};

const writtenIn = (node: DocumentNode): string => {
    if (node.type === 'text') return typedIn(node.text);
    if (node.type === 'documentBlock') return typedIn(node.attrs?.value);
    return (node.content ?? []).map(writtenIn).join('');
};

export const TEMPLATE_ACCEPTED = 'accepted';

export const TEACHER_EDITS = 'teacherEdits';

export const OWN_TEXT = 'ownText';

export const TEACHER_FILLS = 'teacherFills';

export const teacherFillsMarked = (document: DocumentNode | null | undefined): boolean =>
    (document?.attrs as Record<string, unknown> | undefined)?.[TEACHER_FILLS] === true;

const emptyCell = (node: DocumentNode): boolean =>
    (node.type === 'tableCell' && (node.content ?? []).every((child) => child.type === 'paragraph' && !child.content?.length))
    || (node.content ?? []).some(emptyCell);

export const teacherEditsAllowed = (document: DocumentNode | null | undefined): boolean =>
    (document?.attrs as Record<string, unknown> | undefined)?.[TEACHER_EDITS] === true;

export const templateAccepted = (document: DocumentNode | null | undefined): boolean =>
    (document?.attrs as Record<string, unknown> | undefined)?.[TEMPLATE_ACCEPTED] === true;

export const teacherFillsAllowed = (template: DocumentNode, document: DocumentNode): boolean =>
    !withinResponse(document) && emptyCell(document) && writtenIn(document) === writtenIn(template);

export const TEACHER_LOCKED = 'teacherLocked';

export const TEACHER_OPTIONS = 'teacherOptions';

export const TEACHER_CAN_EDIT = 'El docente puede editar';

export type TeacherOptionKind = 'una' | 'varias';
export type TeacherOptions = { kind: TeacherOptionKind; options: string[] };
export type TeacherChoice = { locked: boolean; options: TeacherOptions | null };

export const TEACHER_OPTION_KINDS: Array<{ kind: TeacherOptionKind; label: string }> = [{ kind: 'una', label: 'Elegir una' }, { kind: 'varias', label: 'Elegir varias' }];

export const TEACHER_LOCKED_EMPTY = `Con «${TEACHER_CAN_EDIT}» desactivado, escriba el texto que verá el docente.`;

const writtenText = (node: unknown): boolean => {
    if (typeof node !== 'object' || node === null) return false;
    const record = node as { type?: unknown; text?: unknown; content?: unknown };
    if (record.type === 'text') return typeof record.text === 'string' && record.text.trim() !== '';
    if (record.type === 'documentBlock' || record.type === 'variable') return true;
    return Array.isArray(record.content) && record.content.some(writtenText);
};

export const teacherLockedEmpty = (document: DocumentNode | null | undefined): boolean => teacherLockedMarked(document) && !writtenText(document);

const rootAttrs = (document: DocumentNode | null | undefined): Record<string, unknown> =>
    typeof document?.attrs === 'object' && document.attrs !== null ? (document.attrs as Record<string, unknown>) : {};

const optionKind = (kind: unknown): TeacherOptionKind | null => TEACHER_OPTION_KINDS.find((entry) => entry.kind === kind)?.kind ?? null;

export const teacherLockedMarked = (document: DocumentNode | null | undefined): boolean => rootAttrs(document)[TEACHER_LOCKED] === true;

export const teacherChoiceOf = (document: DocumentNode | null | undefined): TeacherChoice => {
    if (teacherLockedMarked(document)) return { locked: true, options: null };
    const raw = rootAttrs(document)[TEACHER_OPTIONS];
    const record = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
    const kind = optionKind(record.kind);
    if (kind === null) return { locked: false, options: null };
    return { locked: false, options: { kind, options: Array.isArray(record.options) ? record.options.filter((option): option is string => typeof option === 'string') : [] } };
};

export const withTeacherChoice = (document: DocumentNode, choice: TeacherChoice): DocumentNode => {
    const kept = Object.fromEntries(Object.entries(rootAttrs(document)).filter(([name]) => name !== TEACHER_LOCKED && name !== TEACHER_OPTIONS));
    const attrs = { ...kept, ...(choice.locked ? { [TEACHER_LOCKED]: true } : choice.options ? { [TEACHER_OPTIONS]: choice.options } : {}) };
    const { attrs: _previous, ...node } = document;
    void _previous;
    return Object.keys(attrs).length > 0 ? { ...node, attrs } : node;
};
