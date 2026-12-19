"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { cn } from "../lib/utils.js";
import { Button } from "./button.js";
import { IconX, IconCircleCheck, IconInfoCircle, IconAlertTriangle, IconAlertOctagon, IconLoader } from "@tabler/icons-react";
const toast = ToastPrimitive.createToastManager();
const VIEWPORT_POSITION_CLASSES = {
    "top-left": "top-4 sm:right-auto sm:left-4 sm:mx-0",
    "top-center": "top-4",
    "top-right": "top-4 sm:right-4 sm:left-auto sm:mx-0",
    "bottom-left": "bottom-4 sm:right-auto sm:left-4 sm:mx-0",
    "bottom-center": "bottom-4",
    "bottom-right": "bottom-4 sm:right-4 sm:left-auto sm:mx-0",
};
// Swipe away from the screen edge the toast is attached to.
const SWIPE_DIRECTIONS = {
    "top-left": ["up", "left"],
    "top-center": "up",
    "top-right": ["up", "right"],
    "bottom-left": ["down", "left"],
    "bottom-center": "down",
    "bottom-right": ["down", "right"],
};
function ToastProvider({ ...props }) {
    return _jsx(ToastPrimitive.Provider, { ...props });
}
function ToastPortal({ ...props }) {
    return _jsx(ToastPrimitive.Portal, { "data-slot": "toast-portal", ...props });
}
function ToastViewport({ className, position = "bottom-right", ...props }) {
    return (_jsx(ToastPrimitive.Viewport, { "data-slot": "toast-viewport", "data-position": position, className: cn("pointer-events-none fixed inset-x-4 z-50 mx-auto w-auto max-w-sm outline-none sm:w-full", VIEWPORT_POSITION_CLASSES[position], className), ...props }));
}
function ToastRoot({ className, position = "bottom-right", swipeDirection = SWIPE_DIRECTIONS[position], ...props }) {
    return (_jsx(ToastPrimitive.Root, { "data-slot": "toast", "data-position": position, swipeDirection: swipeDirection, className: cn("group/toast pointer-events-auto absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom data-[position^=top]:top-0 data-[position^=top]:bottom-auto data-[position^=top]:origin-top rounded-xl border bg-popover text-popover-foreground shadow-elevation-3 will-change-transform outline-none select-none focus-visible:border-ring focus-ring", 
        // Colores de texto secundario y hover del botón cerrar (neutro por defecto)
        "[--toast-description-color:var(--muted-foreground)] [--toast-close-hover-bg:var(--muted)]", 
        // Variantes de color: fondo sólido, texto foreground del tipo
        "data-[type=success]:border-success data-[type=success]:bg-success data-[type=success]:text-success-foreground", "data-[type=warning]:border-warning data-[type=warning]:bg-warning data-[type=warning]:text-warning-foreground", "data-[type=info]:border-info data-[type=info]:bg-info data-[type=info]:text-info-foreground", "data-[type=error]:border-destructive data-[type=error]:bg-destructive data-[type=error]:text-destructive-foreground", 
        // Sobre fondo sólido, descripción y cerrar derivan del color del texto
        "data-[type]:not-data-[type=loading]:[--toast-description-color:color-mix(in_oklab,currentColor_85%,transparent)] data-[type]:not-data-[type=loading]:[--toast-close-hover-bg:color-mix(in_oklab,currentColor_15%,transparent)]", 
        // Animaciones y dimensiones en stacking
        "[--toast-direction:-1] data-[position^=top]:[--toast-direction:1]", "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-direction)*(var(--toast-offset-y)+var(--toast-index)*var(--gap))+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]", "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)+var(--toast-direction)*(var(--toast-index)*var(--peek)+var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_var(--motion-duration-slower)_var(--motion-ease-emphasized),opacity_var(--motion-duration-slower),height_var(--motion-duration-fast)]", "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-[''] data-[position^=top]:after:top-auto data-[position^=top]:after:bottom-full", "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]", "data-limited:opacity-0 data-starting-style:[transform:translateY(calc(var(--toast-direction)*-150%))]", "[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(calc(var(--toast-direction)*-150%))]", "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]", "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]", "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]", "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]", "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]", "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]", "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]", "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]", className), ...props }));
}
function ToastContent({ className, ...props }) {
    return (_jsx(ToastPrimitive.Content, { "data-slot": "toast-content", className: cn("flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-(--motion-duration-slow) ease-emphasized data-behind:opacity-0 data-expanded:opacity-100", className), ...props }));
}
function ToastTitle({ className, ...props }) {
    return (_jsx(ToastPrimitive.Title, { "data-slot": "toast-title", className: cn("text-base font-semibold", className), ...props }));
}
function ToastDescription({ className, ...props }) {
    return (_jsx(ToastPrimitive.Description, { "data-slot": "toast-description", className: cn("text-base text-(--toast-description-color)", className), ...props }));
}
function ToastAction({ className, render = _jsx(Button, { variant: "outline", size: "sm" }), ...props }) {
    return (_jsx(ToastPrimitive.Action, { "data-slot": "toast-action", render: render, className: cn("shrink-0", className), ...props }));
}
function ToastClose({ className, children, render = _jsx(Button, { variant: "ghost", size: "icon-sm" }), ...props }) {
    return (_jsx(ToastPrimitive.Close, { "data-slot": "toast-close", "aria-label": "Close toast", render: render, className: cn("relative shrink-0 text-(--toast-description-color) after:absolute after:-inset-2 after:content-[''] hover:bg-(--toast-close-hover-bg) hover:text-inherit", className), ...props, children: children ?? (_jsx(IconX, { "aria-hidden": "true" })) }));
}
function ToastIcon({ type }) {
    let icon = null;
    if (type === "success") {
        icon = (_jsx(IconCircleCheck, { "aria-hidden": "true" }));
    }
    if (type === "info") {
        icon = (_jsx(IconInfoCircle, { "aria-hidden": "true" }));
    }
    if (type === "warning") {
        icon = (_jsx(IconAlertTriangle, { "aria-hidden": "true" }));
    }
    if (type === "error") {
        icon = (_jsx(IconAlertOctagon, { "aria-hidden": "true" }));
    }
    if (type === "loading") {
        icon = (_jsx(IconLoader, { className: "animate-spin", "data-motion": "essential", "aria-hidden": "true" }));
    }
    if (!icon) {
        return null;
    }
    return (_jsx("span", { "data-slot": "toast-icon", className: "shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4.5", children: icon }));
}
function ToastList({ position }) {
    const { toasts } = ToastPrimitive.useToastManager();
    return toasts.map((toastItem) => (_jsx(Toast, { toast: toastItem, position: position, children: _jsxs(ToastContent, { children: [_jsx(ToastIcon, { type: toastItem.type }), _jsxs("div", { className: "flex min-w-0 flex-1 flex-col gap-1", children: [_jsx(ToastTitle, {}), _jsx(ToastDescription, {})] }), _jsx(ToastAction, {}), _jsx(ToastClose, {})] }) }, toastItem.id)));
}
function Toaster({ children, toastManager = toast, position = "bottom-right", limit = 3, ...props }) {
    return (_jsxs(ToastProvider, { toastManager: toastManager, limit: limit, ...props, children: [children, _jsx(ToastPortal, { children: _jsx(ToastViewport, { position: position, children: _jsx(ToastList, { position: position }) }) })] }));
}
const createToastManager = ToastPrimitive.createToastManager;
const useToastManager = ToastPrimitive.useToastManager;
ToastRoot.displayName = "Toast";
Toaster.displayName = "Toast.Toaster";
ToastAction.displayName = "Toast.Action";
ToastClose.displayName = "Toast.Close";
ToastContent.displayName = "Toast.Content";
ToastDescription.displayName = "Toast.Description";
ToastPortal.displayName = "Toast.Portal";
ToastProvider.displayName = "Toast.Provider";
ToastTitle.displayName = "Toast.Title";
ToastViewport.displayName = "Toast.Viewport";
export const Toast = Object.assign(ToastRoot, {
    Root: ToastRoot,
    Toaster: Toaster,
    Action: ToastAction,
    Close: ToastClose,
    Content: ToastContent,
    Description: ToastDescription,
    Portal: ToastPortal,
    Provider: ToastProvider,
    Title: ToastTitle,
    Viewport: ToastViewport,
});
export { Toaster, ToastRoot, ToastAction, ToastClose, ToastContent, ToastDescription, ToastPortal, ToastProvider, ToastTitle, ToastViewport, createToastManager, toast, useToastManager, };
