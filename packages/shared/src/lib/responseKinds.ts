import { emptyValue } from './blocks/values';
import { isChoice, optionTitle, type ChoiceSchema, type ValueSchema } from './blocks/types';
import type { DocumentNode } from './templateDocument';

export const RESPONSE_NODE = 'response';
export const FREE_TEXT_KIND = 'texto';
export const FREE_TEXT_LABEL = 'Texto libre';
export const RESPONSE_MAX_OPTIONS = 50;
export const RESPONSE_OPTION_LENGTH = 120;

export const RESPONSE_HELP_LENGTH = 200;

export type ResponseOption = { const: string; title: string };
export type ResponseDisplay = 'lista' | 'desplegable';
export type ResponseSettings = { required?: boolean; help?: string; minChoices?: number; maxChoices?: number; display?: ResponseDisplay };
export type ResponseSettingName = keyof ResponseSettings;
export type ResponseLogic = { id?: string; showIf?: { response: string; options: string[] } };
export type ResponseAttrs = { kind: string; options: ResponseOption[]; value: unknown } & ResponseSettings & ResponseLogic;

export const RESPONSE_DISPLAYS: Array<{ value: ResponseDisplay; label: string }> = [{ value: 'lista', label: 'Lista' }, { value: 'desplegable', label: 'Desplegable' }];

const choice: ChoiceSchema = { type: 'string', oneOf: [] };

export const RESPONSE_TEXT_LENGTH = 3000;

export const RESPONSE_KINDS: Record<string, { label: string; schema: ValueSchema; settings: ResponseSettingName[] }> = {
    texto: { label: FREE_TEXT_LABEL, schema: { type: 'string', maxLength: RESPONSE_TEXT_LENGTH, multiline: true }, settings: [] },
    una: { label: 'Elegir una', schema: choice, settings: ['display'] },
    varias: { label: 'Elegir varias', schema: { type: 'array', minItems: 0, maxItems: 100, initial: 0, items: choice }, settings: ['minChoices', 'maxChoices'] },
};

export const RESPONSE_SETTING_DEFAULTS: { [name in ResponseSettingName]-?: ResponseSettings[name] | null } = {
    required: true, help: '', minChoices: null, maxChoices: null, display: 'lista',
};

export const RESPONSE_COMMON_SETTINGS: ResponseSettingName[] = ['required', 'help'];

export const responseSettingNames = (kind: string): ResponseSettingName[] => [...RESPONSE_COMMON_SETTINGS, ...(RESPONSE_KINDS[kind]?.settings ?? [])];

const validSetting = (name: ResponseSettingName, value: unknown): boolean => {
    if (name === 'required') return typeof value === 'boolean';
    if (name === 'help') return typeof value === 'string';
    if (name === 'display') return RESPONSE_DISPLAYS.some((display) => display.value === value);
    return typeof value === 'number' && Number.isInteger(value) && value >= 1;
};

export const responseSettings = (kind: string, raw: Record<string, unknown>): ResponseSettings => {
    const settings: Record<string, unknown> = {};
    for (const name of responseSettingNames(kind)) {
        const value = name === 'help' && typeof raw[name] === 'string' ? (raw[name] as string).replace(/\s+/g, ' ').trim() : raw[name];
        if (value !== null && value !== undefined && validSetting(name, value) && value !== RESPONSE_SETTING_DEFAULTS[name]) settings[name] = value;
    }
    return settings as ResponseSettings;
};

export const responseSetting = <K extends ResponseSettingName>(attrs: ResponseSettings, name: K): ResponseSettings[K] | null =>
    attrs[name] ?? (RESPONSE_SETTING_DEFAULTS[name] as ResponseSettings[K] | null);

export const responseRequired = (attrs: ResponseSettings): boolean => attrs.required !== false;

export const responseKindOptions = Object.entries(RESPONSE_KINDS).map(([kind, entry]) => ({ kind, label: entry.label }));

const kindSchema = (kind: string): ValueSchema | null => RESPONSE_KINDS[kind]?.schema ?? null;

export const responseHasOptions = (kind: string): boolean => {
    const schema = kindSchema(kind);
    return isChoice(schema) || (schema?.type === 'array' && isChoice(schema.items));
};

export const responseMany = (kind: string): boolean => kindSchema(kind)?.type === 'array';

export const responseSchema = (kind: string, options: ResponseOption[], settings: ResponseSettings = {}): ValueSchema | null => {
    const schema = kindSchema(kind);
    if (!schema) return null;
    if (isChoice(schema)) return { ...schema, oneOf: options };
    if (schema.type === 'array' && isChoice(schema.items)) return { ...schema, maxItems: settings.maxChoices ?? schema.maxItems, items: { ...schema.items, oneOf: options } };
    return schema;
};

const emptyOf = (kind: string): unknown => {
    const schema = kindSchema(kind);
    return schema ? emptyValue(schema, {}) : null;
};

const logicOf = (raw: Record<string, unknown>): ResponseLogic => {
    const logic: ResponseLogic = {};
    if (typeof raw.id === 'string' && raw.id) logic.id = raw.id;
    const showIf = raw.showIf as ResponseLogic['showIf'] | undefined;
    if (showIf && typeof showIf.response === 'string' && Array.isArray(showIf.options)) logic.showIf = { response: showIf.response, options: [...showIf.options] };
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
    Array.isArray(attrs.value) ? attrs.value.length > 0 : attrs.value !== null && attrs.value !== undefined && attrs.value !== '';

export const responseNeedsOptions = (attrs: ResponseAttrs): boolean => responseHasOptions(attrs.kind) && attrs.options.length === 0;

export const responseAdjustable = (attrs: ResponseAttrs): boolean => responseHasOptions(attrs.kind) && attrs.options.length > 0;

export const sameResponseOptions = (first: ResponseOption[], second: ResponseOption[]): boolean =>
    first.length === second.length && first.every((option, index) => option.const === second[index]!.const && option.title === second[index]!.title);

export const keptAnswer = (value: unknown, options: ResponseOption[]): unknown => {
    const keys = options.map((option) => option.const);
    if (Array.isArray(value)) return value.filter((chosen) => keys.includes(chosen as string));
    return typeof value === 'string' && keys.includes(value) ? value : null;
};

export const responseLines = (attrs: ResponseAttrs): string[] => {
    if (!responseAnswered(attrs)) return [];
    if (!responseHasOptions(attrs.kind)) return [String(attrs.value)];
    const schema: ChoiceSchema = { type: 'string', oneOf: attrs.options };
    return (Array.isArray(attrs.value) ? attrs.value : [attrs.value]).map((chosen) => optionTitle(schema, chosen)).filter(Boolean);
};

export const responseLabel = (attrs: ResponseAttrs): string => {
    const label = `${RESPONSE_KINDS[attrs.kind]?.label ?? 'Respuesta'}${responseRequired(attrs) ? '' : ' (opcional)'}`;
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

export const TEACHER_OPTIONS_EMPTY = 'Agregue al menos una opción o quite las opciones.';
export const TEACHER_OPTIONS_INVALID = `Escriba hasta ${RESPONSE_MAX_OPTIONS} opciones de hasta ${RESPONSE_OPTION_LENGTH} caracteres.`;
export const TEACHER_OPTIONS_LOCKED = `Con «${TEACHER_CAN_EDIT}» apagado, el campo no lleva opciones.`;
export const TEACHER_LOCKED_EMPTY = `Con «${TEACHER_CAN_EDIT}» apagado, escriba el texto que verá el docente.`;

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

const optionText = (option: unknown): string => (typeof option === 'string' ? option.replace(/\s+/g, ' ').trim() : '');

export const cleanTeacherOptions = ({ kind, options }: TeacherOptions): TeacherOptions => {
    const seen = new Set<string>();
    return {
        kind,
        options: options.map(optionText).filter((option) => {
            const key = option.toLowerCase();
            if (option === '' || seen.has(key)) return false;
            seen.add(key);
            return true;
        }),
    };
};

export const teacherOptionsProblem = (raw: unknown): string | null => {
    if (raw === undefined || raw === null) return null;
    const record = typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const kind = optionKind(record.kind);
    if (kind === null || !Array.isArray(record.options) || record.options.some((option) => typeof option !== 'string')) return TEACHER_OPTIONS_INVALID;
    const { options } = cleanTeacherOptions({ kind, options: record.options as string[] });
    if (options.length === 0) return TEACHER_OPTIONS_EMPTY;
    return options.length > RESPONSE_MAX_OPTIONS || options.some((option) => option.length > RESPONSE_OPTION_LENGTH) ? TEACHER_OPTIONS_INVALID : null;
};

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
