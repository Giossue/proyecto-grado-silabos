import { jsx as _jsx } from "react/jsx-runtime";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
const alertVariants = cva("group/alert relative grid w-full gap-0.5 rounded-xl border px-2.5 py-2 text-left text-base has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-4.5", {
    variants: {
        variant: {
            default: "bg-card text-card-foreground",
            destructive: "bg-destructive-soft text-destructive-soft-foreground *:data-[slot=alert-description]:text-destructive-soft-foreground *:[svg]:text-current",
            success: "bg-success-soft text-success-soft-foreground *:data-[slot=alert-description]:text-success-soft-foreground *:[svg]:text-current",
            warning: "bg-warning-soft text-warning-soft-foreground *:data-[slot=alert-description]:text-warning-soft-foreground *:[svg]:text-current",
            info: "bg-info-soft text-info-soft-foreground *:data-[slot=alert-description]:text-info-soft-foreground *:[svg]:text-current",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});
function AlertRoot({ className, variant, ...props }) {
    return (_jsx("div", { "data-slot": "alert", role: "alert", className: cn(alertVariants({ variant }), className), ...props }));
}
function AlertTitle({ className, ...props }) {
    return (_jsx("div", { "data-slot": "alert-title", className: cn("font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground", className), ...props }));
}
function AlertDescription({ className, ...props }) {
    return (_jsx("div", { "data-slot": "alert-description", className: cn("text-base text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4", className), ...props }));
}
function AlertAction({ className, ...props }) {
    return (_jsx("div", { "data-slot": "alert-action", className: cn("absolute top-2 right-2", className), ...props }));
}
AlertRoot.displayName = "Alert";
AlertTitle.displayName = "Alert.Title";
AlertDescription.displayName = "Alert.Description";
AlertAction.displayName = "Alert.Action";
export const Alert = Object.assign(AlertRoot, {
    Root: AlertRoot,
    Title: AlertTitle,
    Description: AlertDescription,
    Action: AlertAction,
});
export { AlertRoot, AlertTitle, AlertDescription, AlertAction, };
