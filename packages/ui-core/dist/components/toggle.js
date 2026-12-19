"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { cva } from "class-variance-authority";
import { cn } from "../lib/utils.js";
const toggleVariants = cva("group/toggle inline-flex items-center justify-center gap-1 rounded-lg text-base font-medium whitespace-nowrap transition-control outline-none hover:bg-muted hover:text-foreground focus-visible:border-(--input-focus) focus-ring disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-pressed:bg-(--toggle-active) aria-pressed:text-(--toggle-active-foreground) aria-pressed:shadow-[inset_0_0_0_1px_var(--toggle-active-border)] aria-pressed:hover:bg-(--toggle-active) aria-pressed:hover:text-(--toggle-active-foreground) data-[state=on]:bg-(--toggle-active) data-[state=on]:text-(--toggle-active-foreground) dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5", {
    variants: {
        variant: {
            default: "bg-transparent",
            outline: "border border-input bg-transparent hover:bg-muted",
        },
        size: {
            default: "h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
            sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
            lg: "h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        },
    },
    defaultVariants: {
        variant: "default",
        size: "default",
    },
});
function ToggleRoot({ className, variant = "default", size = "default", ...props }) {
    return (_jsx(TogglePrimitive, { "data-slot": "toggle", className: cn(toggleVariants({ variant, size, className })), ...props }));
}
ToggleRoot.displayName = "Toggle";
export const Toggle = Object.assign(ToggleRoot, {
    Root: ToggleRoot,
});
export { ToggleRoot, toggleVariants };
