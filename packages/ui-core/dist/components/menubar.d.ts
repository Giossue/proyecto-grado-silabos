import * as React from "react";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Menubar as MenubarPrimitive } from "@base-ui/react/menubar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuPortal, DropdownMenuRadioGroup, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "./dropdown-menu.js";
declare function MenubarRoot({ className, ...props }: MenubarPrimitive.Props): React.JSX.Element;
declare namespace MenubarRoot {
    var displayName: string;
}
declare function MenubarMenu({ ...props }: React.ComponentProps<typeof DropdownMenu>): React.JSX.Element;
declare namespace MenubarMenu {
    var displayName: string;
}
declare function MenubarGroup({ ...props }: React.ComponentProps<typeof DropdownMenuGroup>): React.JSX.Element;
declare namespace MenubarGroup {
    var displayName: string;
}
declare function MenubarPortal({ ...props }: React.ComponentProps<typeof DropdownMenuPortal>): React.JSX.Element;
declare namespace MenubarPortal {
    var displayName: string;
}
declare function MenubarTrigger({ className, ...props }: React.ComponentProps<typeof DropdownMenuTrigger>): React.JSX.Element;
declare namespace MenubarTrigger {
    var displayName: string;
}
declare function MenubarContent({ className, align, alignOffset, sideOffset, ...props }: React.ComponentProps<typeof DropdownMenuContent>): React.JSX.Element;
declare namespace MenubarContent {
    var displayName: string;
}
declare function MenubarItem({ className, inset, variant, ...props }: React.ComponentProps<typeof DropdownMenuItem>): React.JSX.Element;
declare namespace MenubarItem {
    var displayName: string;
}
declare function MenubarCheckboxItem({ className, children, checked, inset, ...props }: MenuPrimitive.CheckboxItem.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace MenubarCheckboxItem {
    var displayName: string;
}
declare function MenubarRadioGroup({ ...props }: React.ComponentProps<typeof DropdownMenuRadioGroup>): React.JSX.Element;
declare namespace MenubarRadioGroup {
    var displayName: string;
}
declare function MenubarRadioItem({ className, children, inset, ...props }: MenuPrimitive.RadioItem.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace MenubarRadioItem {
    var displayName: string;
}
declare function MenubarLabel({ className, inset, ...props }: React.ComponentProps<typeof DropdownMenuLabel> & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace MenubarLabel {
    var displayName: string;
}
declare function MenubarSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuSeparator>): React.JSX.Element;
declare namespace MenubarSeparator {
    var displayName: string;
}
declare function MenubarShortcut({ className, ...props }: React.ComponentProps<typeof DropdownMenuShortcut>): React.JSX.Element;
declare namespace MenubarShortcut {
    var displayName: string;
}
declare function MenubarSub({ ...props }: React.ComponentProps<typeof DropdownMenuSub>): React.JSX.Element;
declare namespace MenubarSub {
    var displayName: string;
}
declare function MenubarSubTrigger({ className, inset, ...props }: React.ComponentProps<typeof DropdownMenuSubTrigger> & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace MenubarSubTrigger {
    var displayName: string;
}
declare function MenubarSubContent({ className, ...props }: React.ComponentProps<typeof DropdownMenuSubContent>): React.JSX.Element;
declare namespace MenubarSubContent {
    var displayName: string;
}
export declare const Menubar: typeof MenubarRoot & {
    Root: typeof MenubarRoot;
    Portal: typeof MenubarPortal;
    Menu: typeof MenubarMenu;
    Trigger: typeof MenubarTrigger;
    Content: typeof MenubarContent;
    Group: typeof MenubarGroup;
    Separator: typeof MenubarSeparator;
    Label: typeof MenubarLabel;
    Item: typeof MenubarItem;
    Shortcut: typeof MenubarShortcut;
    CheckboxItem: typeof MenubarCheckboxItem;
    RadioGroup: typeof MenubarRadioGroup;
    RadioItem: typeof MenubarRadioItem;
    Sub: typeof MenubarSub;
    SubTrigger: typeof MenubarSubTrigger;
    SubContent: typeof MenubarSubContent;
};
export { MenubarRoot, MenubarPortal, MenubarMenu, MenubarTrigger, MenubarContent, MenubarGroup, MenubarSeparator, MenubarLabel, MenubarItem, MenubarShortcut, MenubarCheckboxItem, MenubarRadioGroup, MenubarRadioItem, MenubarSub, MenubarSubTrigger, MenubarSubContent, };
