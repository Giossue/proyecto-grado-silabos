import * as React from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { type Surface } from "../lib/surface.js";
declare function PopoverRoot({ ...props }: PopoverPrimitive.Root.Props): React.JSX.Element;
declare namespace PopoverRoot {
    var displayName: string;
}
declare function PopoverTrigger({ ...props }: PopoverPrimitive.Trigger.Props): React.JSX.Element;
declare namespace PopoverTrigger {
    var displayName: string;
}
declare function PopoverContent({ surface, className, align, alignOffset, side, sideOffset, ...props }: PopoverPrimitive.Popup.Props & Pick<PopoverPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset"> & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace PopoverContent {
    var displayName: string;
}
declare function PopoverHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace PopoverHeader {
    var displayName: string;
}
declare function PopoverTitle({ className, ...props }: PopoverPrimitive.Title.Props): React.JSX.Element;
declare namespace PopoverTitle {
    var displayName: string;
}
declare function PopoverDescription({ className, ...props }: PopoverPrimitive.Description.Props): React.JSX.Element;
declare namespace PopoverDescription {
    var displayName: string;
}
export declare const Popover: typeof PopoverRoot & {
    Root: typeof PopoverRoot;
    Trigger: typeof PopoverTrigger;
    Content: typeof PopoverContent;
    Header: typeof PopoverHeader;
    Title: typeof PopoverTitle;
    Description: typeof PopoverDescription;
};
export { PopoverRoot, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger, };
