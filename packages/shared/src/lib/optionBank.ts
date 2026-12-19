import { FREE_TEXT_KIND, LIST_KIND, RESPONSE_NODE } from './responseKinds';
import type { DocumentNode } from './templateDocument';

export const INSTITUTIONAL_RESPONSIBLE = 'institucional';
export const OPTION_TEXT_MAX = 1000;
export const OPTION_ENTRY_OPTIONS_MAX = 50;
export const OPTION_NAME_MAX = 120;

export type OptionTarget = { id: string; label: string; group: string };
export type OptionBankEntry = { id: string; name?: string | null; options: string[]; targets: string[] };
export type OptionGroup = { name: string | null; options: string[] };
export type OptionScope = { cycles: number[]; subjects: string[] };
export type NamedOptionEntry = OptionBankEntry & OptionScope & { name: string | null };
export type OptionSubject = { id: string; code: string; name: string; cycle: number | null; malla: string };
export type OptionTargetField = { key: string; label: string; quien_llena: string; content: unknown };
export type OptionTargetSection = { title: string; fields: OptionTargetField[] };

const WRITTEN_KINDS: readonly unknown[] = [FREE_TEXT_KIND, LIST_KIND];

export const OPTION_GROUP_FALLBACK = 'Otras opciones';

/** The options for a field, one group per entry of the bank in its order; an option already offered by an earlier group is not offered again, and a group left empty is dropped. */
export const optionGroupsForTarget = (bank: readonly Pick<OptionBankEntry, 'name' | 'options' | 'targets'>[], targetId: string): OptionGroup[] => {
    const offered = new Set<string>();
    return bank
        .filter((entry) => entry.targets.includes(targetId))
        .flatMap((entry) => {
            const options = entry.options.filter((option) => !offered.has(option));
            options.forEach((option) => offered.add(option));
            return options.length === 0 ? [] : [{ name: entry.name?.trim() ? entry.name.trim() : null, options }];
        });
};

export const optionsForTarget = (bank: readonly Pick<OptionBankEntry, 'options' | 'targets'>[], targetId: string): string[] => [
    ...new Set(bank.filter((entry) => entry.targets.includes(targetId)).flatMap((entry) => entry.options)),
];

/** A group with no cycles and no subjects is for every subject; otherwise it is for the subjects in its cycles and the ones chosen by name. */
export const appliesToSubject = (scope: OptionScope, subject: { id: string; cycle: number | null }): boolean =>
    (scope.cycles.length === 0 && scope.subjects.length === 0) || scope.subjects.includes(subject.id) || (subject.cycle !== null && scope.cycles.includes(subject.cycle));

export const withKnownSubjects = <Entry extends OptionScope>(entries: readonly Entry[], subjects: readonly Pick<OptionSubject, 'id'>[]): Entry[] => {
    const known = new Set(subjects.map((subject) => subject.id));
    return entries.map((entry) => ({ ...entry, subjects: entry.subjects.filter((id) => known.has(id)) }));
};

export const withKnownTargets = <Entry extends Pick<OptionBankEntry, 'targets'>>(entries: readonly Entry[], targets: readonly OptionTarget[]): Entry[] => {
    const known = new Set(targets.map((target) => target.id));
    return entries.map((entry) => ({ ...entry, targets: entry.targets.filter((id) => known.has(id)) }));
};

const isNode = (value: unknown): value is DocumentNode => typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string';

const childrenOf = (node: unknown): DocumentNode[] => (isNode(node) && Array.isArray(node.content) ? node.content.filter(isNode) : []);

const leaves = (node: DocumentNode): DocumentNode[] => {
    const children = childrenOf(node);
    return children.length === 0 ? [node] : children.flatMap(leaves);
};

const writable = (node: DocumentNode): boolean => {
    if (childrenOf(node).length === 0) return node.type !== RESPONSE_NODE && node.type !== 'variable';
    return leaves(node).some((leaf) => leaf.type === 'text' || (leaf.type === RESPONSE_NODE && WRITTEN_KINDS.includes(leaf.attrs?.kind)));
};

const hasWriting = (content: unknown): boolean => {
    const nodes = childrenOf(content);
    return nodes.length === 0 || nodes.some((node) => node.type !== 'documentBlock' && node.type !== 'table' && writable(node));
};

export function optionTargets(sections: readonly OptionTargetSection[]): OptionTarget[] {
    const seen = new Set<string>();
    return sections.flatMap((section) =>
        section.fields.flatMap((field) => {
            if (field.quien_llena === INSTITUTIONAL_RESPONSIBLE || field.key === '' || seen.has(field.key) || !hasWriting(field.content)) return [];
            seen.add(field.key);
            return [{ id: field.key, label: field.label.trim() === '' ? section.title : field.label, group: section.title }];
        }),
    );
}
