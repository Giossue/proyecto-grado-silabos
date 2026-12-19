"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { cn } from "../lib/utils.js";
import { surfaceClassName } from "../lib/surface.js";
import { IconCheck, IconChevronUp, IconChevronDown } from "@tabler/icons-react";
function SelectRoot({ ...props }) {
    return _jsx(SelectPrimitive.Root, { ...props });
}
function SelectGroup({ className, ...props }) {
    return (_jsx(SelectPrimitive.Group, { "data-slot": "select-group", className: cn("scroll-my-1 p-1", className), ...props }));
}
function SelectValue({ className, ...props }) {
    return (_jsx(SelectPrimitive.Value, { "data-slot": "select-value", className: cn("flex min-w-0 flex-1 text-left", className), ...props }));
}
function SelectTrigger({ className, size = "default", children, ...props }) {
    return (_jsxs(SelectPrimitive.Trigger, { "data-slot": "select-trigger", "data-size": size, className: cn("flex w-fit items-center justify-between gap-2 rounded-lg border border-input bg-control py-2 pr-2 pl-2.5 text-base whitespace-nowrap outline-none field-states select-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground data-[size=default]:h-8 data-[size=sm]:h-7 data-[size=sm]:text-sm data-[size=sm]:rounded-[min(var(--radius-md),10px)] *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate hover:bg-control-hover dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5", className), ...props, children: [children, _jsx(SelectPrimitive.Icon, { render: _jsx(IconChevronDown, { className: "pointer-events-none size-4.5 text-muted-foreground" }) })] }));
}
function SelectContent({ surface = "glass", className, children, side = "bottom", sideOffset = 4, align = "center", alignOffset = 0, alignItemWithTrigger = false, ...props }) {
    return (_jsx(SelectPrimitive.Portal, { children: _jsx(SelectPrimitive.Positioner, { side: side, sideOffset: sideOffset, align: align, alignOffset: alignOffset, alignItemWithTrigger: alignItemWithTrigger, className: "isolate z-50", children: _jsxs(SelectPrimitive.Popup, { "data-slot": "select-content", "data-surface": surface, "data-align-trigger": alignItemWithTrigger, className: cn("relative isolate z-50 max-h-(--available-height) w-(--anchor-width) min-w-40 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-lg text-popover-foreground duration-(--motion-duration-instant) data-[align-trigger=true]:animate-none data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", surfaceClassName(surface, 2), className), ...props, children: [_jsx(SelectScrollUpButton, {}), _jsx(SelectPrimitive.List, { children: children }), _jsx(SelectScrollDownButton, {})] }) }) }));
}
function SelectLabel({ className, ...props }) {
    return (_jsx(SelectPrimitive.GroupLabel, { "data-slot": "select-label", className: cn("px-1.5 py-1 text-xs text-muted-foreground", className), ...props }));
}
function SelectItem({ className, children, ...props }) {
    return (_jsxs(SelectPrimitive.Item, { "data-slot": "select-item", className: cn("relative flex min-h-8 w-full cursor-default items-center gap-1.5 rounded-md py-1.5 pr-8 pl-2.5 text-base leading-snug outline-hidden select-none focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2", className), ...props, children: [_jsx(SelectPrimitive.ItemText, { className: "flex min-w-0 flex-1 gap-2 break-words whitespace-normal", children: children }), _jsx(SelectPrimitive.ItemIndicator, { render: _jsx("span", { className: "pointer-events-none absolute right-2 flex size-4.5 items-center justify-center" }), children: _jsx(IconCheck, { className: "pointer-events-none" }) })] }));
}
function SelectSeparator({ className, ...props }) {
    return (_jsx(SelectPrimitive.Separator, { "data-slot": "select-separator", className: cn("pointer-events-none -mx-1 my-1 h-px bg-border", className), ...props }));
}
function SelectScrollUpButton({ className, ...props }) {
    return (_jsx(SelectPrimitive.ScrollUpArrow, { "data-slot": "select-scroll-up-button", className: cn("top-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4.5", className), ...props, children: _jsx(IconChevronUp, {}) }));
}
function SelectScrollDownButton({ className, ...props }) {
    return (_jsx(SelectPrimitive.ScrollDownArrow, { "data-slot": "select-scroll-down-button", className: cn("bottom-0 z-10 flex w-full cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4.5", className), ...props, children: _jsx(IconChevronDown, {}) }));
}
SelectRoot.displayName = "Select";
SelectContent.displayName = "Select.Content";
SelectGroup.displayName = "Select.Group";
SelectItem.displayName = "Select.Item";
SelectLabel.displayName = "Select.Label";
SelectScrollDownButton.displayName = "Select.ScrollDownButton";
SelectScrollUpButton.displayName = "Select.ScrollUpButton";
SelectSeparator.displayName = "Select.Separator";
SelectTrigger.displayName = "Select.Trigger";
SelectValue.displayName = "Select.Value";
export const Select = Object.assign(SelectRoot, {
    Root: SelectRoot,
    Content: SelectContent,
    Group: SelectGroup,
    Item: SelectItem,
    Label: SelectLabel,
    ScrollDownButton: SelectScrollDownButton,
    ScrollUpButton: SelectScrollUpButton,
    Separator: SelectSeparator,
    Trigger: SelectTrigger,
    Value: SelectValue,
});
export { SelectRoot, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectScrollDownButton, SelectScrollUpButton, SelectSeparator, SelectTrigger, SelectValue, };
