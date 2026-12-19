import { PreviewCard as PreviewCardPrimitive } from "@base-ui/react/preview-card";
import { type Surface } from "../lib/surface.js";
declare function HoverCardRoot({ ...props }: PreviewCardPrimitive.Root.Props): import("react").JSX.Element;
declare namespace HoverCardRoot {
    var displayName: string;
}
declare function HoverCardTrigger({ ...props }: PreviewCardPrimitive.Trigger.Props): import("react").JSX.Element;
declare namespace HoverCardTrigger {
    var displayName: string;
}
declare function HoverCardContent({ surface, className, side, sideOffset, align, alignOffset, ...props }: PreviewCardPrimitive.Popup.Props & Pick<PreviewCardPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset"> & {
    surface?: Surface;
}): import("react").JSX.Element;
declare namespace HoverCardContent {
    var displayName: string;
}
export declare const HoverCard: typeof HoverCardRoot & {
    Root: typeof HoverCardRoot;
    Trigger: typeof HoverCardTrigger;
    Content: typeof HoverCardContent;
};
export { HoverCardRoot, HoverCardTrigger, HoverCardContent };
