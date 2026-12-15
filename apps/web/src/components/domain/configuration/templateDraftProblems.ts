import { conditionProblem, conditionSourcesBefore } from '@/components/domain/configuration/templateConditionSources';
import type { TemplateField, TemplateSectionPayload } from '@/api/template';
import { conditionOf } from '@/lib/responseConditions';

export type DraftProblem = { target: 'field' | 'section' | 'general'; id?: string; message: string };

const fieldProblem = (field: TemplateField, message: string): DraftProblem => ({ target: 'field', id: field.id, message });

const conditionProblemsOf = (sections: TemplateSectionPayload[], field: TemplateField): DraftProblem[] => {
    const condition = conditionOf(field.show_if);
    const message = condition ? conditionProblem(condition, conditionSourcesBefore(sections, field.id)) : null;

    return message ? [fieldProblem(field, message)] : [];
};

export const conditionProblems = (sections: TemplateSectionPayload[]): DraftProblem[] => sections.flatMap((section) => section.fields).flatMap((field) => conditionProblemsOf(sections, field));

export const draftProblems = (sections: TemplateSectionPayload[]): DraftProblem[] => sections.flatMap((section) => section.fields).flatMap((field) => conditionProblemsOf(sections, field));

export const draftProblemsByTarget = (problems: DraftProblem[]) => {
    const grouped = { general: [] as DraftProblem[], sections: {} as Record<string, DraftProblem[]>, fields: {} as Record<string, DraftProblem[]> };
    for (const problem of problems) {
        if (problem.target === 'general' || !problem.id) grouped.general.push(problem);
        else (grouped[problem.target === 'field' ? 'fields' : 'sections'][problem.id] ??= []).push(problem);
    }

    return grouped;
};

export const problemCount = (count: number): string => (count === 1 ? '1 problema' : `${count} problemas`);
