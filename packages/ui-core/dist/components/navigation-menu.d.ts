import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu";
declare function NavigationMenuRoot({ align, className, children, ...props }: NavigationMenuPrimitive.Root.Props & Pick<NavigationMenuPrimitive.Positioner.Props, "align">): import("react").JSX.Element;
declare namespace NavigationMenuRoot {
    var displayName: string;
}
declare function NavigationMenuList({ className, ...props }: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.List>): import("react").JSX.Element;
declare namespace NavigationMenuList {
    var displayName: string;
}
declare function NavigationMenuItem({ className, ...props }: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Item>): import("react").JSX.Element;
declare namespace NavigationMenuItem {
    var displayName: string;
}
declare const navigationMenuTriggerStyle: (props?: import("class-variance-authority/types").ClassProp | undefined) => string;
declare function NavigationMenuTrigger({ className, children, ...props }: NavigationMenuPrimitive.Trigger.Props): import("react").JSX.Element;
declare namespace NavigationMenuTrigger {
    var displayName: string;
}
declare function NavigationMenuContent({ className, ...props }: NavigationMenuPrimitive.Content.Props): import("react").JSX.Element;
declare namespace NavigationMenuContent {
    var displayName: string;
}
declare function NavigationMenuPositioner({ className, side, sideOffset, align, alignOffset, ...props }: NavigationMenuPrimitive.Positioner.Props): import("react").JSX.Element;
declare namespace NavigationMenuPositioner {
    var displayName: string;
}
declare function NavigationMenuLink({ className, ...props }: NavigationMenuPrimitive.Link.Props): import("react").JSX.Element;
declare namespace NavigationMenuLink {
    var displayName: string;
}
declare function NavigationMenuIndicator({ className, ...props }: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Icon>): import("react").JSX.Element;
declare namespace NavigationMenuIndicator {
    var displayName: string;
}
export declare const NavigationMenu: typeof NavigationMenuRoot & {
    Root: typeof NavigationMenuRoot;
    Content: typeof NavigationMenuContent;
    Indicator: typeof NavigationMenuIndicator;
    Item: typeof NavigationMenuItem;
    Link: typeof NavigationMenuLink;
    List: typeof NavigationMenuList;
    Trigger: typeof NavigationMenuTrigger;
    Positioner: typeof NavigationMenuPositioner;
};
export { NavigationMenuRoot, NavigationMenuContent, NavigationMenuIndicator, NavigationMenuItem, NavigationMenuLink, NavigationMenuList, NavigationMenuTrigger, navigationMenuTriggerStyle, NavigationMenuPositioner, };
