import * as React from "react";
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { type Surface } from "../lib/surface.js";
import { Button } from "./button.js";
declare function AlertDialogRoot({ ...props }: AlertDialogPrimitive.Root.Props): React.JSX.Element;
declare namespace AlertDialogRoot {
    var displayName: string;
}
declare function AlertDialogTrigger({ ...props }: AlertDialogPrimitive.Trigger.Props): React.JSX.Element;
declare namespace AlertDialogTrigger {
    var displayName: string;
}
declare function AlertDialogContent({ surface, className, size, ...props }: AlertDialogPrimitive.Popup.Props & {
    size?: "default" | "sm";
} & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace AlertDialogContent {
    var displayName: string;
}
declare function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertDialogHeader {
    var displayName: string;
}
declare function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertDialogFooter {
    var displayName: string;
}
declare function AlertDialogMedia({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertDialogMedia {
    var displayName: string;
}
declare function AlertDialogTitle({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Title>): React.JSX.Element;
declare namespace AlertDialogTitle {
    var displayName: string;
}
declare function AlertDialogDescription({ className, ...props }: React.ComponentProps<typeof AlertDialogPrimitive.Description>): React.JSX.Element;
declare namespace AlertDialogDescription {
    var displayName: string;
}
declare function AlertDialogAction({ className, ...props }: React.ComponentProps<typeof Button>): React.JSX.Element;
declare namespace AlertDialogAction {
    var displayName: string;
}
declare function AlertDialogCancel({ className, variant, size, ...props }: AlertDialogPrimitive.Close.Props & Pick<React.ComponentProps<typeof Button>, "variant" | "size">): React.JSX.Element;
declare namespace AlertDialogCancel {
    var displayName: string;
}
export declare const AlertDialog: typeof AlertDialogRoot & {
    Root: typeof AlertDialogRoot;
    Trigger: typeof AlertDialogTrigger;
    Content: typeof AlertDialogContent;
    Header: typeof AlertDialogHeader;
    Footer: typeof AlertDialogFooter;
    Media: typeof AlertDialogMedia;
    Title: typeof AlertDialogTitle;
    Description: typeof AlertDialogDescription;
    Action: typeof AlertDialogAction;
    Cancel: typeof AlertDialogCancel;
};
export { AlertDialogRoot, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogFooter, AlertDialogMedia, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel, };
