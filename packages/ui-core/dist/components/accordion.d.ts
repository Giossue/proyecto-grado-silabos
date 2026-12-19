import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
declare function AccordionRoot({ className, ...props }: AccordionPrimitive.Root.Props): import("react").JSX.Element;
declare namespace AccordionRoot {
    var displayName: string;
}
declare function AccordionItem({ className, ...props }: AccordionPrimitive.Item.Props): import("react").JSX.Element;
declare namespace AccordionItem {
    var displayName: string;
}
declare function AccordionTrigger({ className, children, ...props }: AccordionPrimitive.Trigger.Props): import("react").JSX.Element;
declare namespace AccordionTrigger {
    var displayName: string;
}
declare function AccordionContent({ className, children, ...props }: AccordionPrimitive.Panel.Props): import("react").JSX.Element;
declare namespace AccordionContent {
    var displayName: string;
}
export declare const Accordion: typeof AccordionRoot & {
    Root: typeof AccordionRoot;
    Item: typeof AccordionItem;
    Trigger: typeof AccordionTrigger;
    Content: typeof AccordionContent;
};
export { AccordionRoot, AccordionTrigger, AccordionContent, AccordionItem, };
