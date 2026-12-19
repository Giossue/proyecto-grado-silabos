import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
import { Separator } from "./separator.js";
declare const buttonGroupVariants: (props?: ({
    orientation?: "horizontal" | "vertical" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function ButtonGroupRoot({ className, orientation, ...props }: React.ComponentProps<"div"> & VariantProps<typeof buttonGroupVariants>): import("react").JSX.Element;
declare namespace ButtonGroupRoot {
    var displayName: string;
}
declare function ButtonGroupText({ className, render, ...props }: useRender.ComponentProps<"div">): import("react").ReactElement<unknown, string | import("react").JSXElementConstructor<any>>;
declare namespace ButtonGroupText {
    var displayName: string;
}
declare function ButtonGroupSeparator({ className, orientation, ...props }: React.ComponentProps<typeof Separator>): import("react").JSX.Element;
declare namespace ButtonGroupSeparator {
    var displayName: string;
}
export declare const ButtonGroup: typeof ButtonGroupRoot & {
    Root: typeof ButtonGroupRoot;
    Text: typeof ButtonGroupText;
    Separator: typeof ButtonGroupSeparator;
};
export { ButtonGroupRoot, ButtonGroupSeparator, ButtonGroupText, buttonGroupVariants, };
