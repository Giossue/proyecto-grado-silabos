import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
import { Separator } from "./separator.js";
declare function ItemGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemGroup {
    var displayName: string;
}
declare function ItemSeparator({ className, ...props }: React.ComponentProps<typeof Separator>): React.JSX.Element;
declare namespace ItemSeparator {
    var displayName: string;
}
declare const itemVariants: (props?: ({
    variant?: "default" | "outline" | "muted" | null | undefined;
    size?: "default" | "xs" | "sm" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function ItemRoot({ className, variant, size, render, ...props }: useRender.ComponentProps<"div"> & VariantProps<typeof itemVariants>): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace ItemRoot {
    var displayName: string;
}
declare const itemMediaVariants: (props?: ({
    variant?: "image" | "default" | "icon" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function ItemMedia({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof itemMediaVariants>): React.JSX.Element;
declare namespace ItemMedia {
    var displayName: string;
}
declare function ItemContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemContent {
    var displayName: string;
}
declare function ItemTitle({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemTitle {
    var displayName: string;
}
declare function ItemDescription({ className, ...props }: React.ComponentProps<"p">): React.JSX.Element;
declare namespace ItemDescription {
    var displayName: string;
}
declare function ItemActions({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemActions {
    var displayName: string;
}
declare function ItemHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemHeader {
    var displayName: string;
}
declare function ItemFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace ItemFooter {
    var displayName: string;
}
export declare const Item: typeof ItemRoot & {
    Root: typeof ItemRoot;
    Media: typeof ItemMedia;
    Content: typeof ItemContent;
    Actions: typeof ItemActions;
    Group: typeof ItemGroup;
    Separator: typeof ItemSeparator;
    Title: typeof ItemTitle;
    Description: typeof ItemDescription;
    Header: typeof ItemHeader;
    Footer: typeof ItemFooter;
};
export { ItemRoot, ItemMedia, ItemContent, ItemActions, ItemGroup, ItemSeparator, ItemTitle, ItemDescription, ItemHeader, ItemFooter, };
