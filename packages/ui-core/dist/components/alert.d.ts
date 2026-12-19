import * as React from "react";
import { type VariantProps } from "class-variance-authority";
declare const alertVariants: (props?: ({
    variant?: "default" | "destructive" | "success" | "warning" | "info" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function AlertRoot({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>): React.JSX.Element;
declare namespace AlertRoot {
    var displayName: string;
}
declare function AlertTitle({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertTitle {
    var displayName: string;
}
declare function AlertDescription({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertDescription {
    var displayName: string;
}
declare function AlertAction({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AlertAction {
    var displayName: string;
}
export declare const Alert: typeof AlertRoot & {
    Root: typeof AlertRoot;
    Title: typeof AlertTitle;
    Description: typeof AlertDescription;
    Action: typeof AlertAction;
};
export { AlertRoot, AlertTitle, AlertDescription, AlertAction, };
