import * as React from "react";
import { type VariantProps } from "class-variance-authority";
declare const cardVariants: (props?: ({
    variant?: "default" | "glass" | "elevated" | "highlight" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function CardRoot({ className, size, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof cardVariants> & {
    size?: "default" | "sm";
}): React.JSX.Element;
declare namespace CardRoot {
    var displayName: string;
}
declare function CardHeader({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardHeader {
    var displayName: string;
}
declare function CardTitle({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardTitle {
    var displayName: string;
}
declare function CardDescription({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardDescription {
    var displayName: string;
}
declare function CardAction({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardAction {
    var displayName: string;
}
declare function CardContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardContent {
    var displayName: string;
}
declare function CardFooter({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace CardFooter {
    var displayName: string;
}
export declare const Card: typeof CardRoot & {
    Root: typeof CardRoot;
    Header: typeof CardHeader;
    Footer: typeof CardFooter;
    Title: typeof CardTitle;
    Action: typeof CardAction;
    Description: typeof CardDescription;
    Content: typeof CardContent;
};
export { cardVariants, CardRoot, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter, };
