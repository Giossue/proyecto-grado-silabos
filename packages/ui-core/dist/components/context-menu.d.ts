import * as React from "react";
import { ContextMenu as ContextMenuPrimitive } from "@base-ui/react/context-menu";
import { type Surface } from "../lib/surface.js";
declare function ContextMenuRoot({ ...props }: ContextMenuPrimitive.Root.Props): React.JSX.Element;
declare namespace ContextMenuRoot {
    var displayName: string;
}
declare function ContextMenuPortal({ ...props }: ContextMenuPrimitive.Portal.Props): React.JSX.Element;
declare namespace ContextMenuPortal {
    var displayName: string;
}
declare function ContextMenuTrigger({ className, ...props }: ContextMenuPrimitive.Trigger.Props): React.JSX.Element;
declare namespace ContextMenuTrigger {
    var displayName: string;
}
declare function ContextMenuContent({ surface, className, align, alignOffset, side, sideOffset, ...props }: ContextMenuPrimitive.Popup.Props & Pick<ContextMenuPrimitive.Positioner.Props, "align" | "alignOffset" | "side" | "sideOffset"> & {
    surface?: Surface;
}): React.JSX.Element;
declare namespace ContextMenuContent {
    var displayName: string;
}
declare function ContextMenuGroup({ ...props }: ContextMenuPrimitive.Group.Props): React.JSX.Element;
declare namespace ContextMenuGroup {
    var displayName: string;
}
declare function ContextMenuLabel({ className, inset, ...props }: ContextMenuPrimitive.GroupLabel.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace ContextMenuLabel {
    var displayName: string;
}
declare function ContextMenuItem({ className, inset, variant, ...props }: ContextMenuPrimitive.Item.Props & {
    inset?: boolean;
    variant?: "default" | "destructive";
}): React.JSX.Element;
declare namespace ContextMenuItem {
    var displayName: string;
}
declare function ContextMenuSub({ ...props }: ContextMenuPrimitive.SubmenuRoot.Props): React.JSX.Element;
declare namespace ContextMenuSub {
    var displayName: string;
}
declare function ContextMenuSubTrigger({ className, inset, children, ...props }: ContextMenuPrimitive.SubmenuTrigger.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace ContextMenuSubTrigger {
    var displayName: string;
}
declare function ContextMenuSubContent({ ...props }: React.ComponentProps<typeof ContextMenuContent>): React.JSX.Element;
declare namespace ContextMenuSubContent {
    var displayName: string;
}
declare function ContextMenuCheckboxItem({ className, children, checked, inset, ...props }: ContextMenuPrimitive.CheckboxItem.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace ContextMenuCheckboxItem {
    var displayName: string;
}
declare function ContextMenuRadioGroup({ ...props }: ContextMenuPrimitive.RadioGroup.Props): React.JSX.Element;
declare namespace ContextMenuRadioGroup {
    var displayName: string;
}
declare function ContextMenuRadioItem({ className, children, inset, ...props }: ContextMenuPrimitive.RadioItem.Props & {
    inset?: boolean;
}): React.JSX.Element;
declare namespace ContextMenuRadioItem {
    var displayName: string;
}
declare function ContextMenuSeparator({ className, ...props }: ContextMenuPrimitive.Separator.Props): React.JSX.Element;
declare namespace ContextMenuSeparator {
    var displayName: string;
}
declare function ContextMenuShortcut({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace ContextMenuShortcut {
    var displayName: string;
}
export declare const ContextMenu: typeof ContextMenuRoot & {
    Root: typeof ContextMenuRoot;
    Trigger: typeof ContextMenuTrigger;
    Content: typeof ContextMenuContent;
    Item: typeof ContextMenuItem;
    CheckboxItem: typeof ContextMenuCheckboxItem;
    RadioItem: typeof ContextMenuRadioItem;
    RadioGroup: typeof ContextMenuRadioGroup;
    Label: typeof ContextMenuLabel;
    Separator: typeof ContextMenuSeparator;
    Shortcut: typeof ContextMenuShortcut;
    Group: typeof ContextMenuGroup;
    Portal: typeof ContextMenuPortal;
    Sub: typeof ContextMenuSub;
    SubContent: typeof ContextMenuSubContent;
    SubTrigger: typeof ContextMenuSubTrigger;
};
export { ContextMenuRoot, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuCheckboxItem, ContextMenuRadioItem, ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut, ContextMenuGroup, ContextMenuPortal, ContextMenuSub, ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuRadioGroup, };
