"use client";
import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar";
import { cn } from "../lib/utils.js";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger, } from "./dropdown-menu.js";
import { IconCheck } from "@tabler/icons-react";
function MenubarRoot({ className, ...props }) {
    return (_jsx(MenubarPrimitive, { "data-slot": "menubar", className: cn("flex h-8 items-center gap-0.5 rounded-lg border p-[3px]", className), ...props }));
}
function MenubarMenu({ ...props }) {
    return _jsx(DropdownMenu, { "data-slot": "menubar-menu", ...props });
}
function MenubarGroup({ ...props }) {
    return _jsx(DropdownMenuGroup, { "data-slot": "menubar-group", ...props });
}
function MenubarPortal({ ...props }) {
    return _jsx(DropdownMenuPortal, { "data-slot": "menubar-portal", ...props });
}
function MenubarTrigger({ className, ...props }) {
    return (_jsx(DropdownMenuTrigger, { "data-slot": "menubar-trigger", className: cn("flex items-center rounded-sm px-1.5 py-[2px] text-base font-medium outline-hidden select-none hover:bg-muted aria-expanded:bg-muted", className), ...props }));
}
function MenubarContent({ className, align = "start", alignOffset = -4, sideOffset = 8, ...props }) {
    return (_jsx(DropdownMenuContent, { "data-slot": "menubar-content", align: align, alignOffset: alignOffset, sideOffset: sideOffset, className: cn("min-w-40 rounded-lg p-1 text-popover-foreground duration-(--motion-duration-instant) data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95", className), ...props }));
}
function MenubarItem({ className, inset, variant = "default", ...props }) {
    return (_jsx(DropdownMenuItem, { "data-slot": "menubar-item", "data-inset": inset, "data-variant": variant, className: cn("group/menubar-item gap-1.5 rounded-md px-1.5 py-1 text-base focus:bg-accent focus:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive-text data-[variant=destructive]:focus:bg-destructive data-[variant=destructive]:focus:text-destructive-foreground data-[variant=destructive]:focus:**:text-destructive-foreground data-disabled:opacity-50 [&_svg:not([class*='size-'])]:size-4.5 data-[variant=destructive]:*:[svg]:text-destructive-text data-[variant=destructive]:focus:*:[svg]:text-destructive-foreground", className), ...props }));
}
function MenubarCheckboxItem({ className, children, checked, inset, ...props }) {
    return (_jsxs(MenuPrimitive.CheckboxItem, { "data-slot": "menubar-checkbox-item", "data-inset": inset, className: cn("relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-1.5 pl-7 text-base outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0", className), checked: checked, ...props, children: [_jsx("span", { className: "pointer-events-none absolute left-1.5 flex size-4.5 items-center justify-center [&_svg:not([class*='size-'])]:size-4.5", children: _jsx(MenuPrimitive.CheckboxItemIndicator, { children: _jsx(IconCheck, {}) }) }), children] }));
}
function MenubarRadioGroup({ ...props }) {
    return _jsx(DropdownMenuRadioGroup, { "data-slot": "menubar-radio-group", ...props });
}
function MenubarRadioItem({ className, children, inset, ...props }) {
    return (_jsxs(MenuPrimitive.RadioItem, { "data-slot": "menubar-radio-item", "data-inset": inset, className: cn("relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-1.5 pl-7 text-base outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5", className), ...props, children: [_jsx("span", { className: "pointer-events-none absolute left-1.5 flex size-4.5 items-center justify-center [&_svg:not([class*='size-'])]:size-4.5", children: _jsx(MenuPrimitive.RadioItemIndicator, { children: _jsx(IconCheck, {}) }) }), children] }));
}
function MenubarLabel({ className, inset, ...props }) {
    return (_jsx(DropdownMenuLabel, { "data-slot": "menubar-label", "data-inset": inset, className: cn("px-1.5 py-1 text-base font-medium data-inset:pl-7", className), ...props }));
}
function MenubarSeparator({ className, ...props }) {
    return (_jsx(DropdownMenuSeparator, { "data-slot": "menubar-separator", className: cn("-mx-1 my-1 h-px bg-border", className), ...props }));
}
function MenubarShortcut({ className, ...props }) {
    return (_jsx(DropdownMenuShortcut, { "data-slot": "menubar-shortcut", className: cn("ml-auto text-xs tracking-widest text-muted-foreground group-focus/menubar-item:text-accent-foreground group-data-[variant=destructive]/menubar-item:text-destructive-text/70 group-focus/menubar-item:group-data-[variant=destructive]/menubar-item:text-destructive-foreground", className), ...props }));
}
function MenubarSub({ ...props }) {
    return _jsx(DropdownMenuSub, { "data-slot": "menubar-sub", ...props });
}
function MenubarSubTrigger({ className, inset, ...props }) {
    return (_jsx(DropdownMenuSubTrigger, { "data-slot": "menubar-sub-trigger", "data-inset": inset, className: cn("gap-1.5 rounded-md px-1.5 py-1 text-base focus:bg-accent focus:text-accent-foreground data-inset:pl-7 data-open:bg-accent data-open:text-accent-foreground [&_svg:not([class*='size-'])]:size-4.5", className), ...props }));
}
function MenubarSubContent({ className, ...props }) {
    return (_jsx(DropdownMenuSubContent, { "data-slot": "menubar-sub-content", className: cn("min-w-36 rounded-lg p-1 text-popover-foreground duration-(--motion-duration-instant) data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95", className), ...props }));
}
MenubarRoot.displayName = "Menubar";
MenubarPortal.displayName = "Menubar.Portal";
MenubarMenu.displayName = "Menubar.Menu";
MenubarTrigger.displayName = "Menubar.Trigger";
MenubarContent.displayName = "Menubar.Content";
MenubarGroup.displayName = "Menubar.Group";
MenubarSeparator.displayName = "Menubar.Separator";
MenubarLabel.displayName = "Menubar.Label";
MenubarItem.displayName = "Menubar.Item";
MenubarShortcut.displayName = "Menubar.Shortcut";
MenubarCheckboxItem.displayName = "Menubar.CheckboxItem";
MenubarRadioGroup.displayName = "Menubar.RadioGroup";
MenubarRadioItem.displayName = "Menubar.RadioItem";
MenubarSub.displayName = "Menubar.Sub";
MenubarSubTrigger.displayName = "Menubar.SubTrigger";
MenubarSubContent.displayName = "Menubar.SubContent";
export const Menubar = Object.assign(MenubarRoot, {
    Root: MenubarRoot,
    Portal: MenubarPortal,
    Menu: MenubarMenu,
    Trigger: MenubarTrigger,
    Content: MenubarContent,
    Group: MenubarGroup,
    Separator: MenubarSeparator,
    Label: MenubarLabel,
    Item: MenubarItem,
    Shortcut: MenubarShortcut,
    CheckboxItem: MenubarCheckboxItem,
    RadioGroup: MenubarRadioGroup,
    RadioItem: MenubarRadioItem,
    Sub: MenubarSub,
    SubTrigger: MenubarSubTrigger,
    SubContent: MenubarSubContent,
});
export { MenubarRoot, MenubarPortal, MenubarMenu, MenubarTrigger, MenubarContent, MenubarGroup, MenubarSeparator, MenubarLabel, MenubarItem, MenubarShortcut, MenubarCheckboxItem, MenubarRadioGroup, MenubarRadioItem, MenubarSub, MenubarSubTrigger, MenubarSubContent, };
