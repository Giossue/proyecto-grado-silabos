import * as React from "react";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { type VariantProps } from "class-variance-authority";
import { toggleVariants } from "./toggle.js";
declare function ToggleGroupRoot({ className, variant, size, spacing, orientation, children, ...props }: ToggleGroupPrimitive.Props & VariantProps<typeof toggleVariants> & {
    spacing?: number;
    orientation?: "horizontal" | "vertical";
}): React.JSX.Element;
declare namespace ToggleGroupRoot {
    var displayName: string;
}
declare function ToggleGroupItem({ className, children, variant, size, ...props }: TogglePrimitive.Props & VariantProps<typeof toggleVariants>): React.JSX.Element;
declare namespace ToggleGroupItem {
    var displayName: string;
}
export declare const ToggleGroup: typeof ToggleGroupRoot & {
    Root: typeof ToggleGroupRoot;
    Item: typeof ToggleGroupItem;
};
export { ToggleGroupRoot, ToggleGroupItem };
