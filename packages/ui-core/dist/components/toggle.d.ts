import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { type VariantProps } from "class-variance-authority";
declare const toggleVariants: (props?: ({
    variant?: "default" | "outline" | null | undefined;
    size?: "default" | "sm" | "lg" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function ToggleRoot({ className, variant, size, ...props }: TogglePrimitive.Props & VariantProps<typeof toggleVariants>): import("react").JSX.Element;
declare namespace ToggleRoot {
    var displayName: string;
}
export declare const Toggle: typeof ToggleRoot & {
    Root: typeof ToggleRoot;
};
export { ToggleRoot, toggleVariants };
