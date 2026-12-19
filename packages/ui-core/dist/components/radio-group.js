"use client";
import { jsx as _jsx } from "react/jsx-runtime";
import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cn } from "../lib/utils.js";
function RadioGroupRoot({ className, ...props }) {
    return (_jsx(RadioGroupPrimitive, { "data-slot": "radio-group", className: cn("grid w-full gap-2", className), ...props }));
}
function RadioGroupItem({ className, ...props }) {
    return (_jsx(RadioPrimitive.Root, { "data-slot": "radio-group-item", className: cn("group/radio-group-item peer relative flex aspect-square size-4 shrink-0 rounded-full border border-input bg-control outline-none after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-ring disabled:cursor-not-allowed disabled:opacity-50 data-disabled:cursor-not-allowed data-disabled:opacity-50 in-[label]:data-disabled:opacity-100 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground dark:data-checked:bg-primary", className), ...props, children: _jsx(RadioPrimitive.Indicator, { "data-slot": "radio-group-indicator", className: "flex size-4 items-center justify-center", children: _jsx("span", { className: "absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" }) }) }));
}
RadioGroupRoot.displayName = "RadioGroup";
RadioGroupItem.displayName = "RadioGroup.Item";
export const RadioGroup = Object.assign(RadioGroupRoot, {
    Root: RadioGroupRoot,
    Item: RadioGroupItem,
});
export { RadioGroupRoot, RadioGroupItem };
