import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
const badgeVariants = cva("group/badge inline-flex h-5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium whitespace-nowrap transition-interactive focus-visible:border-ring focus-ring has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 [&>svg]:pointer-events-none [&>svg]:size-3!", {
    variants: {
        variant: {
            default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
            secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
            destructive: "bg-destructive-soft text-destructive-soft-foreground [--focus-ring:var(--destructive-text)] [a]:hover:bg-destructive/20",
            outline: "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
            ghost: "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
            success: "bg-success-soft text-success-soft-foreground [a]:hover:bg-success/20",
            warning: "bg-warning-soft text-warning-soft-foreground [a]:hover:bg-warning/20",
            info: "bg-info-soft text-info-soft-foreground [a]:hover:bg-info/25",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});
function BadgeRoot({ className, variant = "default", render, ...props }) {
    return useRender({
        defaultTagName: "span",
        props: mergeProps({
            className: cn(badgeVariants({ variant }), className),
        }, props),
        render,
        state: {
            slot: "badge",
            variant,
        },
    });
}
BadgeRoot.displayName = "Badge";
export const Badge = Object.assign(BadgeRoot, {
    Root: BadgeRoot,
});
export { BadgeRoot, badgeVariants };
