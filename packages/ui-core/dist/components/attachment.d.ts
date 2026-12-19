import * as React from "react";
import { useRender } from "@base-ui/react/use-render";
import { type VariantProps } from "class-variance-authority";
import { Button } from "./button.js";
declare const attachmentVariants: (props?: ({
    size?: "default" | "xs" | "sm" | null | undefined;
    orientation?: "horizontal" | "vertical" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function AttachmentRoot({ className, state, size, orientation, ...props }: React.ComponentProps<"div"> & VariantProps<typeof attachmentVariants> & {
    state?: "idle" | "uploading" | "processing" | "error" | "done";
}): React.JSX.Element;
declare namespace AttachmentRoot {
    var displayName: string;
}
declare const attachmentMediaVariants: (props?: ({
    variant?: "image" | "icon" | null | undefined;
} & import("class-variance-authority/types").ClassProp) | undefined) => string;
declare function AttachmentMedia({ className, variant, ...props }: React.ComponentProps<"div"> & VariantProps<typeof attachmentMediaVariants>): React.JSX.Element;
declare namespace AttachmentMedia {
    var displayName: string;
}
declare function AttachmentContent({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AttachmentContent {
    var displayName: string;
}
declare function AttachmentTitle({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace AttachmentTitle {
    var displayName: string;
}
declare function AttachmentDescription({ className, ...props }: React.ComponentProps<"span">): React.JSX.Element;
declare namespace AttachmentDescription {
    var displayName: string;
}
declare function AttachmentActions({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AttachmentActions {
    var displayName: string;
}
declare function AttachmentAction({ className, variant, size, ...props }: React.ComponentProps<typeof Button>): React.JSX.Element;
declare namespace AttachmentAction {
    var displayName: string;
}
declare function AttachmentTrigger({ className, render, type, ...props }: useRender.ComponentProps<"button">): React.ReactElement<unknown, string | React.JSXElementConstructor<any>>;
declare namespace AttachmentTrigger {
    var displayName: string;
}
declare function AttachmentGroup({ className, ...props }: React.ComponentProps<"div">): React.JSX.Element;
declare namespace AttachmentGroup {
    var displayName: string;
}
export declare const Attachment: typeof AttachmentRoot & {
    Root: typeof AttachmentRoot;
    Group: typeof AttachmentGroup;
    Media: typeof AttachmentMedia;
    Content: typeof AttachmentContent;
    Title: typeof AttachmentTitle;
    Description: typeof AttachmentDescription;
    Actions: typeof AttachmentActions;
    Action: typeof AttachmentAction;
    Trigger: typeof AttachmentTrigger;
};
export { AttachmentRoot, attachmentVariants, attachmentMediaVariants, AttachmentGroup, AttachmentMedia, AttachmentContent, AttachmentTitle, AttachmentDescription, AttachmentActions, AttachmentAction, AttachmentTrigger, };
