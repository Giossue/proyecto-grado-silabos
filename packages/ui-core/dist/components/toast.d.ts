import * as React from "react";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
declare const toast: import("@base-ui/react").ToastManager<any>;
type ToastPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";
declare function ToastProvider({ ...props }: ToastPrimitive.Provider.Props): React.JSX.Element;
declare namespace ToastProvider {
    var displayName: string;
}
declare function ToastPortal({ ...props }: ToastPrimitive.Portal.Props): React.JSX.Element;
declare namespace ToastPortal {
    var displayName: string;
}
declare function ToastViewport({ className, position, ...props }: ToastPrimitive.Viewport.Props & {
    position?: ToastPosition;
}): React.JSX.Element;
declare namespace ToastViewport {
    var displayName: string;
}
declare function ToastRoot({ className, position, swipeDirection, ...props }: ToastPrimitive.Root.Props & {
    position?: ToastPosition;
}): React.JSX.Element;
declare namespace ToastRoot {
    var displayName: string;
}
declare function ToastContent({ className, ...props }: ToastPrimitive.Content.Props): React.JSX.Element;
declare namespace ToastContent {
    var displayName: string;
}
declare function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props): React.JSX.Element;
declare namespace ToastTitle {
    var displayName: string;
}
declare function ToastDescription({ className, ...props }: ToastPrimitive.Description.Props): React.JSX.Element;
declare namespace ToastDescription {
    var displayName: string;
}
declare function ToastAction({ className, render, ...props }: ToastPrimitive.Action.Props): React.JSX.Element;
declare namespace ToastAction {
    var displayName: string;
}
declare function ToastClose({ className, children, render, ...props }: ToastPrimitive.Close.Props): React.JSX.Element;
declare namespace ToastClose {
    var displayName: string;
}
declare function Toaster({ children, toastManager, position, limit, ...props }: ToastPrimitive.Provider.Props & {
    /** Screen corner or edge where notifications appear. */
    position?: ToastPosition;
    /**
     * Maximum number of notifications visible in the stack. When a new one
     * exceeds the limit, the oldest is hidden until there is room again.
     * @default 3
     */
    limit?: number;
}): React.JSX.Element;
declare namespace Toaster {
    var displayName: string;
}
declare const createToastManager: typeof ToastPrimitive.createToastManager;
declare const useToastManager: typeof ToastPrimitive.useToastManager;
export declare const Toast: typeof ToastRoot & {
    Root: typeof ToastRoot;
    Toaster: typeof Toaster;
    Action: typeof ToastAction;
    Close: typeof ToastClose;
    Content: typeof ToastContent;
    Description: typeof ToastDescription;
    Portal: typeof ToastPortal;
    Provider: typeof ToastProvider;
    Title: typeof ToastTitle;
    Viewport: typeof ToastViewport;
};
export type { ToastPosition };
export { Toaster, ToastRoot, ToastAction, ToastClose, ToastContent, ToastDescription, ToastPortal, ToastProvider, ToastTitle, ToastViewport, createToastManager, toast, useToastManager, };
