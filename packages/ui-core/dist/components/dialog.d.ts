import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { type Surface } from "../lib/surface.js";
declare function DialogRoot({ ...props }: DialogPrimitive.Root.Props): React.JSX.Element;
declare namespace DialogRoot {
    var displayName: string;
}
declare function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props): React.JSX.Element;
declare namespace DialogTrigger {
    var displayName: string;
}
declare function DialogPortal({ ...props }: DialogPrimitive.Portal.Props): React.JSX.Element;
declare namespace DialogPortal {
    var displayName: string;
}
declare function DialogClose({ ...props }: DialogPrimitive.Close.Props): React.JSX.Element;
declare namespace DialogClose {
    var displayName: string;
}
declare function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props): React.JSX.Element;
declare namespace DialogOverlay {
    var displayName: string;
}
declare function DialogContent({ surface, className, children, showCloseButton, ...props }: DialogPrimitive.Popup.Props & {
    showCloseButton?: boolean;
} & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace DialogContent {
    var displayName: string;
}
declare function DialogHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DialogHeader {
    var displayName: string;
}
declare function DialogFooter({ className, showCloseButton, children, ...props }: React.ComponentProps<"div"> & {
    showCloseButton?: boolean;
}): React.JSX.Element;
declare namespace DialogFooter {
    var displayName: string;
}
declare function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props): React.JSX.Element;
declare namespace DialogTitle {
    var displayName: string;
}
declare function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props): React.JSX.Element;
declare namespace DialogDescription {
    var displayName: string;
}
export declare const Dialog: typeof DialogRoot & {
    Root: typeof DialogRoot;
    Trigger: typeof DialogTrigger;
    Close: typeof DialogClose;
    Content: typeof DialogContent;
    Header: typeof DialogHeader;
    Portal: typeof DialogPortal;
    Overlay: typeof DialogOverlay;
    Footer: typeof DialogFooter;
    Title: typeof DialogTitle;
    Description: typeof DialogDescription;
};
export { DialogRoot, DialogTrigger, DialogClose, DialogContent, DialogHeader, DialogOverlay, DialogPortal, DialogFooter, DialogTitle, DialogDescription, };
