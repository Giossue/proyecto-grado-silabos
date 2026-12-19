import * as React from "react";
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer";
import { type Surface } from "../lib/surface.js";
declare function DrawerRoot({ modal, showSwipeHandle, snapPoints, swipeDirection, ...props }: DrawerPrimitive.Root.Props & {
    showSwipeHandle?: boolean;
}): React.JSX.Element;
declare namespace DrawerRoot {
    var displayName: string;
}
declare function DrawerTrigger({ ...props }: DrawerPrimitive.Trigger.Props): React.JSX.Element;
declare namespace DrawerTrigger {
    var displayName: string;
}
declare function DrawerPortal({ ...props }: DrawerPrimitive.Portal.Props): React.JSX.Element;
declare namespace DrawerPortal {
    var displayName: string;
}
declare function DrawerClose({ ...props }: DrawerPrimitive.Close.Props): React.JSX.Element;
declare namespace DrawerClose {
    var displayName: string;
}
declare function DrawerOverlay({ className, ...props }: DrawerPrimitive.Backdrop.Props): React.JSX.Element;
declare namespace DrawerOverlay {
    var displayName: string;
}
declare function DrawerSwipeHandle({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DrawerSwipeHandle {
    var displayName: string;
}
declare function DrawerContent({ surface, className, children, ...props }: DrawerPrimitive.Popup.Props & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace DrawerContent {
    var displayName: string;
}
declare function DrawerHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DrawerHeader {
    var displayName: string;
}
declare function DrawerFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace DrawerFooter {
    var displayName: string;
}
declare function DrawerTitle({ className, ...props }: DrawerPrimitive.Title.Props): React.JSX.Element;
declare namespace DrawerTitle {
    var displayName: string;
}
declare function DrawerDescription({ className, ...props }: DrawerPrimitive.Description.Props): React.JSX.Element;
declare namespace DrawerDescription {
    var displayName: string;
}
export declare const Drawer: typeof DrawerRoot & {
    Root: typeof DrawerRoot;
    Trigger: typeof DrawerTrigger;
    Portal: typeof DrawerPortal;
    Close: typeof DrawerClose;
    Overlay: typeof DrawerOverlay;
    SwipeHandle: typeof DrawerSwipeHandle;
    Content: typeof DrawerContent;
    Header: typeof DrawerHeader;
    Footer: typeof DrawerFooter;
    Title: typeof DrawerTitle;
    Description: typeof DrawerDescription;
};
export { DrawerRoot, DrawerPortal, DrawerOverlay, DrawerSwipeHandle, DrawerTrigger, DrawerClose, DrawerContent, DrawerHeader, DrawerFooter, DrawerTitle, DrawerDescription, };
