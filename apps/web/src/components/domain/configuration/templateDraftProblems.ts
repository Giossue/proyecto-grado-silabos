import { conditionProblem, conditionSourcesBefore } from '@/components/domain/configuration/templateConditionSources';
import { cardOf } from '@/components/domain/configuration/templateFormModel';
import type { TemplateField, TemplateSectionPayload } from '@/api/template';
import { conditionOf } from '@/lib/responseConditions';
import { comparesNumbers, numberOf, SYSTEM_RULE_LABELS } from '@silabos/shared/lib/systemRules';

export type DraftProblem = { target: 'field' | 'section' | 'general'; id?: string; message: string };

export const RULE_DATA_MISSING = 'Elija el dato del sistema';
export const RULE_VALUE_MISSING = 'Escriba con qué se compara el dato';
export const RULE_VALUE_NOT_NUMBER = 'Escriba un número para comparar el dato';

const fieldProblem = (field: TemplateField, message: string): DraftProblem => ({ target: 'field', id: field.id, message });

const conditionProblemsOf = (sections: TemplateSectionPayload[], field: TemplateField): DraftProblem[] => {
    const condition = conditionOf(field.show_if);
    const message = condition ? conditionProblem(condition, conditionSourcesBefore(sections, field.id)) : null;

    return message ? [fieldProblem(field, message)] : [];
};

const ruleMessage = (field: TemplateField, numeric: ReadonlySet<string>): string | null => {
    const rule = field.segun;
    const card = rule ? cardOf(field) : null;
    if (!rule || card?.kind !== 'pregunta' || card.question.type.id !== 'opciones') return null;
    if (!rule.dato.trim()) return RULE_DATA_MISSING;
    const numbers = comparesNumbers(rule.regla);
    if (numbers && !numeric.has(rule.dato)) return `«${SYSTEM_RULE_LABELS[rule.regla]}» solo sirve con datos numéricos`;
    if (rule.regla === 'existe') return null;
    if (!rule.valor?.trim()) return RULE_VALUE_MISSING;

    return numbers && numberOf(rule.valor) === null ? RULE_VALUE_NOT_NUMBER : null;
};

export const conditionProblems = (sections: TemplateSectionPayload[]): DraftProblem[] => sections.flatMap((section) => section.fields).flatMap((field) => conditionProblemsOf(sections, field));

export const draftProblems = (sections: TemplateSectionPayload[], numeric: ReadonlySet<string>): DraftProblem[] =>
    sections.flatMap((section) => section.fields).flatMap((field) => {
        const rule = ruleMessage(field, numeric);

        return [...conditionProblemsOf(sections, field), ...(rule ? [fieldProblem(field, rule)] : [])];
    });

export const draftProblemsByTarget = (problems: DraftProblem[]) => {
    const grouped = { general: [] as DraftProblem[], sections: {} as Record<string, DraftProblem[]>, fields: {} as Record<string, DraftProblem[]> };
    for (const problem of problems) {
        if (problem.target === 'general' || !problem.id) grouped.general.push(problem);
        else (grouped[problem.target === 'field' ? 'fields' : 'sections'][problem.id] ??= []).push(problem);
    }

    return grouped;
};

export const problemCount = (count: number): string => (count === 1 ? '1 problema' : `${count} problemas`);
