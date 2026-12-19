import * as React from "react";
import { Questionnaire as QuestionnairePrimitive } from "@shadcn/react/questionnaire";
import { type Button } from "./button.js";
declare function QuestionnaireRoot({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Root>): React.JSX.Element;
declare namespace QuestionnaireRoot {
    var displayName: string;
}
declare function QuestionnaireProgress({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Progress>): React.JSX.Element;
declare namespace QuestionnaireProgress {
    var displayName: string;
}
declare function QuestionnaireItem({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Item>): React.JSX.Element;
declare namespace QuestionnaireItem {
    var displayName: string;
}
declare function QuestionnaireTitle({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Title>): React.JSX.Element;
declare namespace QuestionnaireTitle {
    var displayName: string;
}
declare function QuestionnaireDescription({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Description>): React.JSX.Element;
declare namespace QuestionnaireDescription {
    var displayName: string;
}
declare function QuestionnaireChoices({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Choices>): React.JSX.Element;
declare namespace QuestionnaireChoices {
    var displayName: string;
}
declare function QuestionnaireChoice({ children, className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Choice>): React.JSX.Element;
declare namespace QuestionnaireChoice {
    var displayName: string;
}
declare function QuestionnaireInput({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Input>): React.JSX.Element;
declare namespace QuestionnaireInput {
    var displayName: string;
}
declare function QuestionnaireError({ className, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Error>): React.JSX.Element;
declare namespace QuestionnaireError {
    var displayName: string;
}
declare function QuestionnaireActions({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace QuestionnaireActions {
    var displayName: string;
}
declare function QuestionnairePrevious({ children, className, size, variant, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Previous> & Pick<React.ComponentProps<typeof Button>, "size" | "variant">): React.JSX.Element;
declare namespace QuestionnairePrevious {
    var displayName: string;
}
declare function QuestionnaireSkip({ children, className, size, variant, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Skip> & Pick<React.ComponentProps<typeof Button>, "size" | "variant">): React.JSX.Element;
declare namespace QuestionnaireSkip {
    var displayName: string;
}
declare function QuestionnaireNext({ children, className, size, variant, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Next> & Pick<React.ComponentProps<typeof Button>, "size" | "variant">): React.JSX.Element;
declare namespace QuestionnaireNext {
    var displayName: string;
}
declare function QuestionnaireSubmit({ children, className, size, variant, ...props }: React.ComponentProps<typeof QuestionnairePrimitive.Submit> & Pick<React.ComponentProps<typeof Button>, "size" | "variant">): React.JSX.Element;
declare namespace QuestionnaireSubmit {
    var displayName: string;
}
export declare const Questionnaire: typeof QuestionnaireRoot & {
    Root: typeof QuestionnaireRoot;
    Actions: typeof QuestionnaireActions;
    Choice: typeof QuestionnaireChoice;
    Choices: typeof QuestionnaireChoices;
    Description: typeof QuestionnaireDescription;
    Error: typeof QuestionnaireError;
    Input: typeof QuestionnaireInput;
    Item: typeof QuestionnaireItem;
    Next: typeof QuestionnaireNext;
    Previous: typeof QuestionnairePrevious;
    Progress: typeof QuestionnaireProgress;
    Skip: typeof QuestionnaireSkip;
    Submit: typeof QuestionnaireSubmit;
    Title: typeof QuestionnaireTitle;
};
export { QuestionnaireRoot, QuestionnaireActions, QuestionnaireChoice, QuestionnaireChoices, QuestionnaireDescription, QuestionnaireError, QuestionnaireInput, QuestionnaireItem, QuestionnaireNext, QuestionnairePrevious, QuestionnaireProgress, QuestionnaireSkip, QuestionnaireSubmit, QuestionnaireTitle, };
