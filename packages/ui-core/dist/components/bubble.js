import { jsx as _jsx } from "react/jsx-runtime";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
function BubbleGroup({ className, ...props }) {
    return (_jsx("div", { "data-slot": "bubble-group", className: cn("flex min-w-0 flex-col gap-2", className), ...props }));
}
const bubbleVariants = cva("group/bubble relative flex w-fit max-w-[80%] min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end data-[variant=ghost]:max-w-full", {
    variants: {
        variant: {
            default: "*:data-[slot=bubble-content]:bg-primary *:data-[slot=bubble-content]:text-primary-foreground [&>[data-slot=bubble-content]:is(button,a):hover]:bg-primary/80",
            secondary: "*:data-[slot=bubble-content]:bg-secondary *:data-[slot=bubble-content]:text-secondary-foreground [&>[data-slot=bubble-content]:is(button,a):hover]:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
            muted: "*:data-[slot=bubble-content]:bg-muted [&>[data-slot=bubble-content]:is(button,a):hover]:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_5%)]",
            tinted: "*:data-[slot=bubble-content]:bg-[color-mix(in_oklab,var(--primary)_10%,var(--background))] *:data-[slot=bubble-content]:text-foreground dark:*:data-[slot=bubble-content]:bg-[color-mix(in_oklab,var(--primary)_18%,var(--background))] [&>[data-slot=bubble-content]:is(button,a):hover]:bg-[color-mix(in_oklab,var(--primary)_16%,var(--background))] dark:[&>[data-slot=bubble-content]:is(button,a):hover]:bg-[color-mix(in_oklab,var(--primary)_26%,var(--background))]",
            outline: "*:data-[slot=bubble-content]:border-border *:data-[slot=bubble-content]:bg-background [&>[data-slot=bubble-content]:is(button,a):hover]:bg-muted [&>[data-slot=bubble-content]:is(button,a):hover]:text-foreground dark:[&>[data-slot=bubble-content]:is(button,a):hover]:bg-input/30",
            ghost: "border-none *:data-[slot=bubble-content]:rounded-none *:data-[slot=bubble-content]:bg-transparent *:data-[slot=bubble-content]:p-0 [&>[data-slot=bubble-content]:is(button,a):hover]:bg-muted [&>[data-slot=bubble-content]:is(button,a):hover]:text-foreground dark:[&>[data-slot=bubble-content]:is(button,a):hover]:bg-muted/50",
            destructive: "*:data-[slot=bubble-content]:bg-destructive/10 *:data-[slot=bubble-content]:text-destructive-text dark:*:data-[slot=bubble-content]:bg-destructive/20 [&>[data-slot=bubble-content]:is(button,a):hover]:bg-destructive/20 dark:[&>[data-slot=bubble-content]:is(button,a):hover]:bg-destructive/30",
        },
    },
    defaultVariants: {
        variant: "default",
    },
});
function BubbleRoot({ variant = "default", align = "start", className, ...props }) {
    return (_jsx("div", { "data-slot": "bubble", "data-variant": variant, "data-align": align, className: cn(bubbleVariants({ variant }), className), ...props }));
}
function BubbleContent({ className, render, ...props }) {
    return useRender({
        defaultTagName: "div",
        props: mergeProps({
            className: cn("w-fit max-w-full min-w-0 overflow-hidden rounded-xl border border-transparent px-3 py-2 text-base leading-relaxed wrap-break-word group-data-[align=end]/bubble:self-end [button]:text-left [button,a]:transition-interactive [button,a]:outline-none [button,a]:focus-visible:border-ring [button,a]:focus-ring", className),
        }, props),
        render,
        state: {
            slot: "bubble-content",
        },
    });
}
const bubbleReactionsVariants = cva("absolute z-10 flex w-fit shrink-0 items-center justify-center gap-1 rounded-full bg-muted px-1.5 py-0.5 text-base ring-3 ring-card has-[button]:p-0", {
    variants: {
        side: {
            top: "top-0 -translate-y-3/4",
            bottom: "bottom-0 translate-y-3/4",
        },
        align: {
            start: "left-3",
            end: "right-3",
        },
    },
    defaultVariants: {
        side: "bottom",
        align: "end",
    },
});
function BubbleReactions({ side = "bottom", align = "end", className, ...props }) {
    return (_jsx("div", { "data-slot": "bubble-reactions", "data-align": align, "data-side": side, className: cn(bubbleReactionsVariants({ side, align }), className), ...props }));
}
BubbleRoot.displayName = "Bubble";
BubbleGroup.displayName = "Bubble.Group";
BubbleContent.displayName = "Bubble.Content";
BubbleReactions.displayName = "Bubble.Reactions";
export const Bubble = Object.assign(BubbleRoot, {
    Root: BubbleRoot,
    Group: BubbleGroup,
    Content: BubbleContent,
    Reactions: BubbleReactions,
});
export { BubbleRoot, BubbleGroup, BubbleContent, BubbleReactions };
