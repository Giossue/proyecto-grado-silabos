import * as React from "react";
import { type VariantProps } from "class-variance-authority";
import { Button } from "./button.js";
declare function InputGroupRoot({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace InputGroupRoot {
    var displayName: string;
}
declare const inputGroupAddonVariants: (props?: ({
    align?: "inline-end" | "inline-start" | "block-start" | "block-end" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function InputGroupAddon({ className, align, ...props }: React.ComponentProps<"div"> & VariantProps<typeof inputGroupAddonVariants>): React.JSX.Element;
declare namespace InputGroupAddon {
    var displayName: string;
}
declare const inputGroupButtonVariants: (props?: ({
    size?: "xs" | "sm" | "icon-xs" | "icon-sm" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function InputGroupButton({ className, type, variant, size, ...props }: Omit<React.ComponentProps<typeof Button>, "size" | "type"> & VariantProps<typeof inputGroupButtonVariants> & {
    type?: "button" | "submit" | "reset";
}): React.JSX.Element;
declare namespace InputGroupButton {
    var displayName: string;
}
declare function InputGroupText({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace InputGroupText {
    var displayName: string;
}
declare function InputGroupInput({ className, ...props }: React.ComponentProps<"input">): React.JSX.Element;
declare namespace InputGroupInput {
    var displayName: string;
}
declare function InputGroupTextarea({ className, ...props }: React.ComponentProps<"textarea">): React.JSX.Element;
declare namespace InputGroupTextarea {
    var displayName: string;
}
export declare const InputGroup: typeof InputGroupRoot & {
    Root: typeof InputGroupRoot;
    Addon: typeof InputGroupAddon;
    Button: typeof InputGroupButton;
    Text: typeof InputGroupText;
    Input: typeof InputGroupInput;
    Textarea: typeof InputGroupTextarea;
};
export { InputGroupRoot, InputGroupAddon, InputGroupButton, InputGroupText, InputGroupInput, InputGroupTextarea, };
