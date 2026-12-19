import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
import { Button } from "./button.js";
import { Input } from "./input.js";
import { Separator } from "./separator.js";
import { TooltipContent } from "./tooltip.js";
type SidebarContextProps = {
    state: "expanded" | "collapsed";
    open: boolean;
    setOpen: (open: boolean) => void;
    openMobile: boolean;
    setOpenMobile: (open: boolean) => void;
    isMobile: boolean;
    toggleSidebar: () => void;
};
declare function useSidebar(): SidebarContextProps;
declare function SidebarProvider({ defaultOpen, open: openProp, onOpenChange: setOpenProp, className, style, children, ...props }: React.ComponentProps<"div"> & {
    defaultOpen?: boolean;
    open?: boolean;
    onOpenChange?: (open: boolean) => void;
}): React.JSX.Element;
declare namespace SidebarProvider {
    var displayName: string;
}
declare function SidebarRoot({ side, variant, collapsible, className, children, dir, ...props }: React.ComponentProps<"div"> & {
    side?: "left" | "right";
    variant?: "sidebar" | "floating" | "inset" | "integrated";
    collapsible?: "offcanvas" | "icon" | "none";
}): React.JSX.Element;
declare namespace SidebarRoot {
    var displayName: string;
}
declare function SidebarTrigger({ className, onClick, ...props }: React.ComponentProps<typeof Button>): React.JSX.Element;
declare namespace SidebarTrigger {
    var displayName: string;
}
declare function SidebarRail({ className, ...props }: React.ComponentProps<"button">): React.JSX.Element;
declare namespace SidebarRail {
    var displayName: string;
}
declare function SidebarInset({ className, ...props }: React.ComponentProps<"main">): React.JSX.Element;
declare namespace SidebarInset {
    var displayName: string;
}
declare function SidebarInput({ className, ...props }: React.ComponentProps<typeof Input>): React.JSX.Element;
declare namespace SidebarInput {
    var displayName: string;
}
declare function SidebarHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SidebarHeader {
    var displayName: string;
}
declare function SidebarFooter({ className, children, ...props }: React.ComponentProps<"div">): React.JSX.Element | null;
declare namespace SidebarFooter {
    var displayName: string;
}
declare function SidebarSeparator({ className, ...props }: React.ComponentProps<typeof Separator>): React.JSX.Element;
declare namespace SidebarSeparator {
    var displayName: string;
}
declare function SidebarContent({ className, ref, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SidebarContent {
    var displayName: string;
}
declare function SidebarGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SidebarGroup {
    var displayName: string;
}
declare function SidebarGroupLabel({ className, render, ...props }: useRender.ComponentProps<"div"> & React.ComponentProps<"div">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace SidebarGroupLabel {
    var displayName: string;
}
declare function SidebarGroupAction({ className, render, ...props }: useRender.ComponentProps<"button"> & React.ComponentProps<"button">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace SidebarGroupAction {
    var displayName: string;
}
declare function SidebarGroupContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SidebarGroupContent {
    var displayName: string;
}
declare function SidebarMenu({ className, ...props }: React.ComponentProps<"ul">): React.JSX.Element;
declare namespace SidebarMenu {
    var displayName: string;
}
declare function SidebarMenuItem({ className, ...props }: React.ComponentProps<"li">): React.JSX.Element;
declare namespace SidebarMenuItem {
    var displayName: string;
}
declare const sidebarMenuButtonVariants: (props?: ({
    variant?: "default" | "outline" | null | undefined;
    size?: "default" | "sm" | "lg" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function SidebarMenuButton({ render, isActive, variant, size, tooltip, className, ...props }: useRender.ComponentProps<"button"> & React.ComponentProps<"button"> & {
    isActive?: boolean;
    tooltip?: string | React.ComponentProps<typeof TooltipContent>;
} & VariantProps<typeof sidebarMenuButtonVariants>): React.JSX.Element;
declare namespace SidebarMenuButton {
    var displayName: string;
}
declare function SidebarMenuAction({ className, render, showOnHover, ...props }: useRender.ComponentProps<"button"> & React.ComponentProps<"button"> & {
    showOnHover?: boolean;
}): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace SidebarMenuAction {
    var displayName: string;
}
declare function SidebarMenuBadge({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace SidebarMenuBadge {
    var displayName: string;
}
declare function SidebarMenuSkeleton({ className, showIcon, ...props }: React.ComponentProps<"div"> & {
    showIcon?: boolean;
}): React.JSX.Element;
declare namespace SidebarMenuSkeleton {
    var displayName: string;
}
declare function SidebarMenuSub({ className, ...props }: React.ComponentProps<"ul">): React.JSX.Element;
declare namespace SidebarMenuSub {
    var displayName: string;
}
declare function SidebarMenuSubItem({ className, ...props }: React.ComponentProps<"li">): React.JSX.Element;
declare namespace SidebarMenuSubItem {
    var displayName: string;
}
declare function SidebarMenuSubButton({ render, size, isActive, className, ...props }: useRender.ComponentProps<"a"> & React.ComponentProps<"a"> & {
    size?: "sm" | "md";
    isActive?: boolean;
}): React.JSX.Element;
declare namespace SidebarMenuSubButton {
    var displayName: string;
}
declare function SidebarMenuCollapsible({ label, icon, tooltip, isActive, open: openProp, defaultOpen, onOpenChange, className, children, ...props }: Omit<React.ComponentProps<typeof SidebarMenuButton>, "children" | "tooltip"> & {
    /** Texto del botón del grupo. */
    label: string;
    /** Icono del botón (visible también con la barra colapsada). */
    icon?: React.ReactNode;
    /** Tooltip con la barra colapsada; por defecto, `label`. */
    tooltip?: React.ComponentProps<typeof SidebarMenuButton>["tooltip"];
    open?: boolean;
    defaultOpen?: boolean;
    onOpenChange?: (open: boolean) => void;
    /** Sidebar.MenuSubItem con sus Sidebar.MenuSubButton. */
    children: React.ReactNode;
}): React.JSX.Element;
declare namespace SidebarMenuCollapsible {
    var displayName: string;
}
export declare const Sidebar: typeof SidebarRoot & {
    Root: typeof SidebarRoot;
    Provider: typeof SidebarProvider;
    Content: typeof SidebarContent;
    Footer: typeof SidebarFooter;
    Group: typeof SidebarGroup;
    GroupAction: typeof SidebarGroupAction;
    GroupContent: typeof SidebarGroupContent;
    GroupLabel: typeof SidebarGroupLabel;
    Header: typeof SidebarHeader;
    Input: typeof SidebarInput;
    Inset: typeof SidebarInset;
    Menu: typeof SidebarMenu;
    MenuAction: typeof SidebarMenuAction;
    MenuBadge: typeof SidebarMenuBadge;
    MenuButton: typeof SidebarMenuButton;
    MenuCollapsible: typeof SidebarMenuCollapsible;
    MenuItem: typeof SidebarMenuItem;
    MenuSkeleton: typeof SidebarMenuSkeleton;
    MenuSub: typeof SidebarMenuSub;
    MenuSubButton: typeof SidebarMenuSubButton;
    MenuSubItem: typeof SidebarMenuSubItem;
    Rail: typeof SidebarRail;
    Separator: typeof SidebarSeparator;
    Trigger: typeof SidebarTrigger;
};
export { SidebarRoot, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupAction, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInput, SidebarInset, SidebarMenu, SidebarMenuAction, SidebarMenuBadge, SidebarMenuButton, SidebarMenuCollapsible, SidebarMenuItem, SidebarMenuSkeleton, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem, SidebarProvider, SidebarRail, SidebarSeparator, SidebarTrigger, useSidebar, };
