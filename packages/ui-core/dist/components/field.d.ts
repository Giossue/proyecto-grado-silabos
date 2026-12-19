import { type VariantProps } from "class-variance-authority";
import { Label } from "./label.js";
declare function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">): import("react").JSX.Element;
declare namespace FieldSet {
    var displayName: string;
}
declare function FieldLegend({ className, variant, ...props }: React.ComponentProps<"legend"> & {
    variant?: "legend" | "label";
}): import("react").JSX.Element;
declare namespace FieldLegend {
    var displayName: string;
}
declare function FieldGroup({ className, ...props }: React.ComponentProps<"div">): import("react").JSX.Element;
declare namespace FieldGroup {
    var displayName: string;
}
declare const fieldVariants: (props?: ({
    orientation?: "horizontal" | "vertical" | "responsive" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function FieldRoot({ className, orientation, ...props }: React.ComponentProps<"div"> & VariantProps<typeof fieldVariants>): import("react").JSX.Element;
declare namespace FieldRoot {
    var displayName: string;
}
declare function FieldContent({ className, ...props }: React.ComponentProps<"div">): import("react").JSX.Element;
declare namespace FieldContent {
    var displayName: string;
}
declare function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>): import("react").JSX.Element;
declare namespace FieldLabel {
    var displayName: string;
}
declare function FieldTitle({ className, ...props }: React.ComponentProps<"div">): import("react").JSX.Element;
declare namespace FieldTitle {
    var displayName: string;
}
declare function FieldDescription({ className, ...props }: React.ComponentProps<"p">): import("react").JSX.Element;
declare namespace FieldDescription {
    var displayName: string;
}
declare function FieldSeparator({ children, className, ...props }: React.ComponentProps<"div"> & {
    children?: React.ReactNode;
}): import("react").JSX.Element;
declare namespace FieldSeparator {
    var displayName: string;
}
declare function FieldError({ className, children, errors, ...props }: React.ComponentProps<"div"> & {
    errors?: Array<{
        message?: string;
    } | undefined>;
}): import("react").JSX.Element | null;
declare namespace FieldError {
    var displayName: string;
}
export declare const Field: typeof FieldRoot & {
    Root: typeof FieldRoot;
    Label: typeof FieldLabel;
    Description: typeof FieldDescription;
    Error: typeof FieldError;
    Group: typeof FieldGroup;
    Legend: typeof FieldLegend;
    Separator: typeof FieldSeparator;
    Set: typeof FieldSet;
    Content: typeof FieldContent;
    Title: typeof FieldTitle;
};
export { FieldRoot, FieldLabel, FieldDescription, FieldError, FieldGroup, FieldLegend, FieldSeparator, FieldSet, FieldContent, FieldTitle, };
