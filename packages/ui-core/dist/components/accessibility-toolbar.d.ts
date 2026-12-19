import * as React from "react";
import { DropdownMenu } from "./dropdown-menu.js";
export type AccesibilityToolbarPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";
type ToolbarPosition = {
    position?: AccesibilityToolbarPosition;
};
declare function ToolbarTrigger(): React.JSX.Element;
declare namespace ToolbarTrigger {
    var displayName: string;
}
type ToolbarContentProps = React.ComponentProps<typeof DropdownMenu.Content>;
declare function ToolbarContent({ children, ...props }: ToolbarContentProps): React.JSX.Element;
declare namespace ToolbarContent {
    var displayName: string;
}
declare function AccesibilityToolbarRoot({ position, className, children, }: ToolbarPosition & {
    className?: string;
    children?: React.ReactNode;
}): React.JSX.Element;
declare namespace AccesibilityToolbarRoot {
    var displayName: string;
}
export declare const AccesibilityToolbar: typeof AccesibilityToolbarRoot & {
    Root: typeof AccesibilityToolbarRoot;
    Trigger: typeof ToolbarTrigger;
    Content: typeof ToolbarContent;
};
export { ToolbarContent as AccesibilityToolbarContent, ToolbarTrigger as AccesibilityToolbarTrigger, };
