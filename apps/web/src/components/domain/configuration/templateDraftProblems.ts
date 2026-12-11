import { conditionSourceOf, conditionSourcesBefore, STALE_CONDITION } from '@/components/domain/configuration/templateConditionSources';
import type { TemplateSectionPayload } from '@/api/template';
import { conditionOf } from '@/lib/responseConditions';

export type DraftProblem = { target: 'field' | 'section' | 'general'; id?: string; message: string };

export const conditionProblems = (sections: TemplateSectionPayload[]): DraftProblem[] => sections.flatMap((section) => section.fields).flatMap((field): DraftProblem[] => {
    const condition = conditionOf(field.show_if);

    return !condition || conditionSourceOf(condition, conditionSourcesBefore(sections, field.id)) ? [] : [{ target: 'field', id: field.id, message: STALE_CONDITION }];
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
