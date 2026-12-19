import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
declare function CollapsibleRoot({ ...props }: CollapsiblePrimitive.Root.Props): import("react").JSX.Element;
declare namespace CollapsibleRoot {
    var displayName: string;
}
declare function CollapsibleTrigger({ ...props }: CollapsiblePrimitive.Trigger.Props): import("react").JSX.Element;
declare namespace CollapsibleTrigger {
    var displayName: string;
}
declare function CollapsibleContent({ ...props }: CollapsiblePrimitive.Panel.Props): import("react").JSX.Element;
declare namespace CollapsibleContent {
    var displayName: string;
}
export declare const Collapsible: typeof CollapsibleRoot & {
    Root: typeof CollapsibleRoot;
    Trigger: typeof CollapsibleTrigger;
    Content: typeof CollapsibleContent;
};
export { CollapsibleRoot, CollapsibleTrigger, CollapsibleContent };
