"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Questionnaire as QuestionnairePrimitive } from "@shadcn/react/questionnaire";
import { cn } from "../lib/utils.js";
import { buttonVariants } from "./button.js";
import { IconCheck } from "@tabler/icons-react";
function QuestionnaireRoot({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Root, { "data-slot": "questionnaire", className: cn("flex w-full min-w-0 flex-col gap-4", className), ...props }));
}
function QuestionnaireProgress({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Progress, { "data-slot": "questionnaire-progress", className: cn("min-h-[1lh] w-fit min-w-[14ch] text-xs font-medium text-muted-foreground tabular-nums", className), ...props }));
}
function QuestionnaireItem({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Item, { "data-slot": "questionnaire-item", className: cn("flex min-w-0 flex-col gap-4 border-0 p-0 outline-none", className), ...props }));
}
function QuestionnaireTitle({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Title, { "data-slot": "questionnaire-title", className: cn("font-heading text-lg leading-snug font-medium text-pretty [&:not(:has(~[data-slot=questionnaire-description]))]:mb-4", className), ...props }));
}
function QuestionnaireDescription({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Description, { "data-slot": "questionnaire-description", className: cn("text-base text-pretty text-muted-foreground", className), ...props }));
}
function QuestionnaireChoices({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Choices, { "data-slot": "questionnaire-choices", className: cn("group/questionnaire-choices grid min-w-0 gap-2", className), ...props }));
}
function QuestionnaireChoice({ children, className, ...props }) {
    return (_jsxs(QuestionnairePrimitive.Choice, { "data-slot": "questionnaire-choice", className: cn("group/questionnaire-choice relative flex min-h-11 cursor-pointer items-start gap-2.5 rounded-lg border border-input bg-transparent px-3 py-2.5 text-start text-base transition-control outline-none select-none hover:bg-muted/50 has-[>input:focus-visible]:border-ring has-[>input:focus-visible]:focus-outline data-invalid:border-destructive dark:bg-input/20 data-checked:border-primary/40 data-checked:bg-muted dark:data-checked:bg-muted", "data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50", className), ...props, children: [_jsx(QuestionnairePrimitive.ChoiceInput, { "data-slot": "questionnaire-choice-input", className: "absolute inset-0 z-10 size-full cursor-pointer opacity-0" }), _jsxs("span", { "aria-hidden": "true", "data-slot": "questionnaire-choice-indicator", className: "pointer-events-none relative flex size-4 shrink-0 translate-y-[--spacing(0.45)] items-center justify-center rounded-sm border border-input bg-control group-has-data-[slot=questionnaire-choice-description]/questionnaire-choice:translate-y-0.5 group-data-[type=radio]/questionnaire-choice:rounded-full group-data-checked/questionnaire-choice:border-primary group-data-checked/questionnaire-choice:bg-primary group-data-checked/questionnaire-choice:text-primary-foreground dark:group-data-checked/questionnaire-choice:bg-primary", children: [_jsx("span", { "data-slot": "questionnaire-choice-indicator-dot", className: "hidden size-2 rounded-full bg-primary-foreground group-data-[type=checkbox]/questionnaire-choice:hidden group-data-checked/questionnaire-choice:block" }), _jsx(IconCheck, { "data-slot": "questionnaire-choice-indicator-check", className: "hidden size-3.5 group-data-[type=radio]/questionnaire-choice:hidden group-data-checked/questionnaire-choice:block" })] }), _jsx(QuestionnairePrimitive.ChoiceLabel, { "data-slot": "questionnaire-choice-label", className: "flex min-w-0 flex-1 flex-col gap-0.5 leading-snug", children: children }), _jsx(QuestionnairePrimitive.ChoiceShortcut, { "data-slot": "questionnaire-choice-shortcut", className: "pointer-events-none ms-auto hidden size-5 shrink-0 translate-y-[--spacing(0.45)] items-center justify-center rounded-md border border-input bg-background font-mono text-[0.625rem] leading-none font-medium text-muted-foreground group-has-data-[slot=questionnaire-choice-description]/questionnaire-choice:translate-y-0.5 group-data-[shortcut]/questionnaire-choice:inline-flex" })] }));
}
function QuestionnaireInput({ className, ...props }) {
    return (_jsx("div", { "data-slot": "questionnaire-input-wrapper", className: "group/questionnaire-input relative w-full min-w-0", children: _jsx(QuestionnairePrimitive.Input, { "data-slot": "questionnaire-input", className: cn("h-8 min-h-11 w-full min-w-0 rounded-lg border border-input bg-control px-2.5 py-1 text-base transition-control outline-none focus-visible:border-ring focus-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 sm:min-h-0 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40", "selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground", className), ...props }) }));
}
function QuestionnaireError({ className, ...props }) {
    return (_jsx(QuestionnairePrimitive.Error, { "data-slot": "questionnaire-error", className: cn("mt-2 text-base text-destructive-text", className), ...props }));
}
function QuestionnaireActions({ className, ...props }) {
    return (_jsx("div", { "data-slot": "questionnaire-actions", className: cn("grid min-h-11 w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 sm:min-h-8", className), ...props }));
}
function QuestionnairePrevious({ children, className, size = "default", variant = "outline", ...props }) {
    return (_jsx(QuestionnairePrimitive.Previous, { "data-slot": "questionnaire-previous", "data-size": size, "data-variant": variant, className: cn(buttonVariants({ size, variant }), "col-start-1 row-start-1 min-h-11 justify-self-start sm:min-h-0", className), ...props, children: children ?? "Previous" }));
}
function QuestionnaireSkip({ children, className, size = "default", variant = "outline", ...props }) {
    return (_jsx(QuestionnairePrimitive.Skip, { "data-slot": "questionnaire-skip", "data-size": size, "data-variant": variant, className: cn(buttonVariants({ size, variant }), "col-start-2 row-start-1 min-h-11 justify-self-end sm:min-h-0", className), ...props, children: children ?? "Skip" }));
}
function QuestionnaireNext({ children, className, size = "default", variant = "default", ...props }) {
    return (_jsx(QuestionnairePrimitive.Next, { "data-slot": "questionnaire-next", "data-size": size, "data-variant": variant, className: cn(buttonVariants({ size, variant }), "col-start-3 row-start-1 min-h-11 justify-self-end sm:min-h-0", className), ...props, children: children ?? "Next" }));
}
function QuestionnaireSubmit({ children, className, size = "default", variant = "default", ...props }) {
    return (_jsx(QuestionnairePrimitive.Submit, { "data-slot": "questionnaire-submit", "data-size": size, "data-variant": variant, className: cn(buttonVariants({ size, variant }), "col-start-3 row-start-1 min-h-11 justify-self-end sm:min-h-0", className), ...props, children: children ?? "Submit" }));
}
QuestionnaireRoot.displayName = "Questionnaire";
QuestionnaireActions.displayName = "Questionnaire.Actions";
QuestionnaireChoice.displayName = "Questionnaire.Choice";
QuestionnaireChoices.displayName = "Questionnaire.Choices";
QuestionnaireDescription.displayName = "Questionnaire.Description";
QuestionnaireError.displayName = "Questionnaire.Error";
QuestionnaireInput.displayName = "Questionnaire.Input";
QuestionnaireItem.displayName = "Questionnaire.Item";
QuestionnaireNext.displayName = "Questionnaire.Next";
QuestionnairePrevious.displayName = "Questionnaire.Previous";
QuestionnaireProgress.displayName = "Questionnaire.Progress";
QuestionnaireSkip.displayName = "Questionnaire.Skip";
QuestionnaireSubmit.displayName = "Questionnaire.Submit";
QuestionnaireTitle.displayName = "Questionnaire.Title";
export const Questionnaire = Object.assign(QuestionnaireRoot, {
    Root: QuestionnaireRoot,
    Actions: QuestionnaireActions,
    Choice: QuestionnaireChoice,
    Choices: QuestionnaireChoices,
    Description: QuestionnaireDescription,
    Error: QuestionnaireError,
    Input: QuestionnaireInput,
    Item: QuestionnaireItem,
    Next: QuestionnaireNext,
    Previous: QuestionnairePrevious,
    Progress: QuestionnaireProgress,
    Skip: QuestionnaireSkip,
    Submit: QuestionnaireSubmit,
    Title: QuestionnaireTitle,
});
export { QuestionnaireRoot, QuestionnaireActions, QuestionnaireChoice, QuestionnaireChoices, QuestionnaireDescription, QuestionnaireError, QuestionnaireInput, QuestionnaireItem, QuestionnaireNext, QuestionnairePrevious, QuestionnaireProgress, QuestionnaireSkip, QuestionnaireSubmit, QuestionnaireTitle, };
