import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
declare const markerVariants: (props?: ({
    variant?: "default" | "separator" | "border" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function MarkerRoot({ className, variant, render, ...props }: useRender.ComponentProps<"div"> & VariantProps<typeof markerVariants>): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace MarkerRoot {
    var displayName: string;
}
declare function MarkerIcon({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace MarkerIcon {
    var displayName: string;
}
declare function MarkerContent({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace MarkerContent {
    var displayName: string;
}
export declare const Marker: typeof MarkerRoot & {
    Root: typeof MarkerRoot;
    Icon: typeof MarkerIcon;
    Content: typeof MarkerContent;
};
export { MarkerRoot, MarkerIcon, MarkerContent, markerVariants };
