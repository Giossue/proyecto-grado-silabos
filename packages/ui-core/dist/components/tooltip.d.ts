import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";
declare function TooltipProvider({ delay, ...props }: TooltipPrimitive.Provider.Props): import("react").JSX.Element;
declare namespace TooltipProvider {
    var displayName: string;
}
declare function TooltipRoot({ ...props }: TooltipPrimitive.Root.Props): import("react").JSX.Element;
declare namespace TooltipRoot {
    var displayName: string;
}
declare function TooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props): import("react").JSX.Element;
declare namespace TooltipTrigger {
    var displayName: string;
}
declare function TooltipContent({ className, side, sideOffset, align, alignOffset, children, ...props }: TooltipPrimitive.Popup.Props & Pick<TooltipPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset">): import("react").JSX.Element;
declare namespace TooltipContent {
    var displayName: string;
}
export declare const Tooltip: typeof TooltipRoot & {
    Root: typeof TooltipRoot;
    Trigger: typeof TooltipTrigger;
    Content: typeof TooltipContent;
    Provider: typeof TooltipProvider;
};
export { TooltipRoot, TooltipTrigger, TooltipContent, TooltipProvider };
