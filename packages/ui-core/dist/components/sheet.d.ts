import * as React from "react";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { type Surface } from "../lib/surface.js";
declare function SheetRoot({ ...props }: SheetPrimitive.Root.Props): React.JSX.Element;
declare namespace SheetRoot {
    var displayName: string;
}
declare function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props): React.JSX.Element;
declare namespace SheetTrigger {
    var displayName: string;
}
declare function SheetClose({ ...props }: SheetPrimitive.Close.Props): React.JSX.Element;
declare namespace SheetClose {
    var displayName: string;
}
declare function SheetPortal({ ...props }: SheetPrimitive.Portal.Props): React.JSX.Element;
declare namespace SheetPortal {
    var displayName: string;
}
declare function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props): React.JSX.Element;
declare namespace SheetOverlay {
    var displayName: string;
}
declare function SheetContent({ surface, className, children, side, showCloseButton, ...props }: SheetPrimitive.Popup.Props & {
    side?: "top" | "right" | "bottom" | "left";
    showCloseButton?: boolean;
} & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace SheetContent {
    var displayName: string;
}
declare function SheetHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SheetHeader {
    var displayName: string;
}
declare function SheetFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SheetFooter {
    var displayName: string;
}
declare function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props): React.JSX.Element;
declare namespace SheetTitle {
    var displayName: string;
}
declare function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props): React.JSX.Element;
declare namespace SheetDescription {
    var displayName: string;
}
export declare const Sheet: typeof SheetRoot & {
    Root: typeof SheetRoot;
    Trigger: typeof SheetTrigger;
    Close: typeof SheetClose;
    Portal: typeof SheetPortal;
    Overlay: typeof SheetOverlay;
    Content: typeof SheetContent;
    Header: typeof SheetHeader;
    Footer: typeof SheetFooter;
    Title: typeof SheetTitle;
    Description: typeof SheetDescription;
};
export { SheetRoot, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetFooter, SheetTitle, SheetDescription, SheetPortal, SheetOverlay, };
